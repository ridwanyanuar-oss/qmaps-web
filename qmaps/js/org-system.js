(function() {
  if (window.__QMAPS_ORG_SYSTEM_LOADED__) return;
  window.__QMAPS_ORG_SYSTEM_LOADED__ = true;

  const SHEET_IDS = [
    '1UMqNSufnXldksa_9_Gk47iaF7MSQNBdtg_UUCDUqISI',
    '1UMqNSufnXIdksa_9_Gk47iaF7MSQNBdtg_UUCDUqISI',
    '1UMqNSufnXldksa_9_Gk47iaF7MSQNBdtg_UUCDUqlSI'
  ];
  const LVL_GID = '517037410';
  const PERM_STORAGE_KEY = 'qmaps_user_permissions_v1';

  let orgTblRaw = [];
  let orgTblFiltered = [];
  let orgChartScale = 1;
  let orgChartPan = { x: 0, y: 0 };
  let isPanning = false;
  let panStart = { x: 0, y: 0 };
  const collapsedNodes = new Set();

  const ORG_TBL_COLS = [
    { label: 'Amo', keys: ['amo', 'Amo', 'A'] },
    { label: 'Wh', keys: ['wh', 'Wh', 'B'] },
    { label: 'Chanel', keys: ['ch', 'CH', 'chanel', 'channel', 'M'] },
    { label: 'Nik Leader', keys: ['nik_leader', 'Nik Leader', 'nikLeader', 'G'] },
    { label: 'Leader', keys: ['leader', 'Leader', 'H'] },
    { label: 'Region', keys: ['region', 'Region', 'D'] },
    { label: 'Nik Sr', keys: ['nik', 'Nik', 'E'] },
    { label: 'Name Sr', keys: ['name', 'Name', 'name_sr', 'F'] },
    { label: 'Position', keys: ['position', 'Position', 'C'] },
    { label: 'Nik Driver', keys: ['nik_driver', 'Nik Driver', 'nikDriver', 'I'] },
    { label: 'Driver', keys: ['driver', 'Driver', 'J'] },
    { label: 'In-Out', keys: ['in_out', 'IN-OUT', 'inOut', 'K'] },
    { label: 'Unit', keys: ['unit', 'UNIT', 'L'] },
    { label: 'Sr Whatsapp', keys: ['whatsapp', 'Whatsapp', 'sr_whatsapp', 'O'] },
    { label: 'Login Date', keys: ['login_date', 'Login Date', 'loginDate', 'W'] },
    { label: 'Device Registration', keys: ['device_registration', 'Device Registration', 'deviceRegistration', 'X'] },
    { label: 'Login Location', keys: ['login_location', 'Login Location', 'loginLocation', 'Y'] },
    { label: 'Profile', keys: ['profile_url', 'Profile', 'profileUrl', 'N'] }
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

  // =========================================================================
  // 1. HELPER SVG BINGKAI ROSETTE BERKELOPAK (SCALLOPED SEAL BADGE)
  // =========================================================================
  function buildScallopedPolygonPoints(cx, cy, rOuter, rInner, lobes = 12) {
    const pts = [];
    const totalSteps = lobes * 8;
    for (let i = 0; i < totalSteps; i++) {
      const angle = (i / totalSteps) * Math.PI * 2;
      const wave = (Math.cos(angle * lobes) + 1) / 2;
      const r = rInner + (rOuter - rInner) * Math.pow(wave, 0.72);
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
    }
    return pts.join(' ');
  }

  const ROSETTE_OUTER_PTS = buildScallopedPolygonPoints(60, 60, 56, 48.5, 12);
  const ROSETTE_MID_PTS = buildScallopedPolygonPoints(60, 60, 48.5, 42.5, 12);

  // =========================================================================
  // 2. CSS ROSETTE TREE, PAIRED SALESMAN + DRIVER & 4D FLOATING VIEWPORT
  // =========================================================================
  function ensureOrgChartStyles() {
    if (document.getElementById('qmapsOrgTreeStyles')) return;
    const st = document.createElement('style');
    st.id = 'qmapsOrgTreeStyles';
    st.textContent = `
      @keyframes qorgFloat4D {
        0%, 100% { transform: translateY(0px) translateZ(0px); }
        50% { transform: translateY(-4px) translateZ(14px); }
      }

      .qorg-4d-viewport {
        position: relative;
        width: 100%;
        height: 100%;
        min-height: 460px;
        overflow: hidden;
        background: radial-gradient(circle at 50% 20%, #F8FAFC 0%, #E2E8F0 55%, #CBD5E1 100%);
        perspective: 1400px;
        cursor: grab;
        user-select: none;
        touch-action: none;
      }
      .qorg-4d-viewport:active {
        cursor: grabbing;
      }
      .qorg-corner-curve {
        position: absolute;
        top: 0;
        left: 0;
        width: 230px;
        height: 118px;
        background: linear-gradient(135deg, #27486B 0%, #37618D 100%);
        border-bottom-right-radius: 210px 110px;
        box-shadow: 0 8px 20px rgba(15, 23, 42, 0.18), inset -3px -3px 0 rgba(255, 255, 255, 0.65);
        pointer-events: none;
        z-index: 5;
      }

      .qorg-tree {
        position: absolute;
        top: 0;
        left: 0;
        display: inline-block;
        padding: 14px 24px 28px 24px;
        transform-origin: 0 0;
        transform-style: preserve-3d;
        will-change: transform;
      }
      .qorg-tree ul {
        padding-top: 28px;
        position: relative;
        display: flex;
        justify-content: center;
        align-items: flex-start;
        gap: 14px;
        margin: 0;
        padding-left: 0;
      }
      .qorg-tree li {
        text-align: center;
        list-style-type: none;
        position: relative;
        padding: 28px 3px 0 3px;
      }
      .qorg-tree > ul > li {
        padding-top: 0;
      }
      .qorg-tree > ul > li::before,
      .qorg-tree > ul > li::after {
        display: none;
      }
      .qorg-tree li::before, .qorg-tree li::after {
        content: '';
        position: absolute;
        top: 0;
        right: 50%;
        border-top: 3px solid #FFFFFF;
        width: 50%;
        height: 28px;
        filter: drop-shadow(0 1px 2px rgba(15, 23, 42, 0.18));
      }
      .qorg-tree li::after {
        right: auto;
        left: 50%;
        border-left: 3px solid #FFFFFF;
      }
      .qorg-tree li:only-child::after, .qorg-tree li:only-child::before {
        display: none;
      }
      .qorg-tree li:only-child {
        padding-top: 0;
      }
      .qorg-tree li:first-child::before, .qorg-tree li:last-child::after {
        border: 0 none;
      }
      .qorg-tree li:last-child::before {
        border-right: 3px solid #FFFFFF;
        border-radius: 0 8px 0 0;
      }
      .qorg-tree li:first-child::after {
        border-radius: 8px 0 0 0;
      }
      .qorg-tree ul ul::before {
        content: '';
        position: absolute;
        top: 0;
        left: 50%;
        border-left: 3px solid #FFFFFF;
        width: 0;
        height: 28px;
        filter: drop-shadow(0 1px 2px rgba(15, 23, 42, 0.18));
      }

      .qorg-rosette-node {
        position: relative;
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        width: 172px;
        cursor: pointer;
        user-select: none;
        animation: qorgFloat4D 4.8s ease-in-out infinite;
        transition: transform 0.22s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .qorg-rosette-node:hover {
        animation-play-state: paused;
        transform: translateY(-5px) scale(1.06);
        z-index: 30;
      }
      .qorg-joint-dot {
        position: absolute;
        top: -7px;
        left: 50%;
        transform: translateX(-50%);
        width: 10px;
        height: 10px;
        border-radius: 9999px;
        background: #DCE4EE;
        border: 2.5px solid #FFFFFF;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.28);
        z-index: 4;
      }
      .qorg-tree > ul > li > .qorg-rosette-node > .qorg-joint-dot,
      .qorg-leaf-stack .qorg-joint-dot {
        display: none;
      }

      .qorg-pill-badge {
        margin-top: 5px;
        padding: 4px 16px;
        border-radius: 9999px;
        font-size: 11.5px;
        font-weight: 800;
        letter-spacing: 0.02em;
        box-shadow: 0 4px 10px rgba(15, 23, 42, 0.20);
        max-width: 168px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      /* Container Tim Vertikal di Bawah Leader (Salesman + Driver Berdampingan) */
      .qorg-leaf-stack-wrap {
        position: relative;
        padding-top: 28px;
        display: flex;
        justify-content: center;
      }
      .qorg-leaf-stack-wrap::before {
        content: '';
        position: absolute;
        top: 0;
        left: 50%;
        border-left: 3px solid #FFFFFF;
        height: 28px;
        filter: drop-shadow(0 1px 2px rgba(15, 23, 42, 0.18));
      }
      .qorg-leaf-stack {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 10px;
        background: rgba(255, 255, 255, 0.55);
        backdrop-filter: blur(4px);
        border: 2px solid rgba(255, 255, 255, 0.92);
        border-radius: 16px;
        box-shadow: 0 8px 22px rgba(15, 23, 42, 0.10);
      }
      .qorg-sr-driver-pair {
        display: flex;
        align-items: flex-start;
        justify-content: center;
        gap: 4px;
        padding: 6px;
        border-radius: 12px;
        background: rgba(241, 245, 249, 0.72);
        border: 1px solid rgba(203, 213, 225, 0.8);
      }
      .qorg-pair-link {
        width: 24px;
        height: 3px;
        background: #FFFFFF;
        margin-top: 42px;
        border-radius: 999px;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.2);
        position: relative;
        flex-shrink: 0;
      }
      .qorg-pair-link::after {
        content: '';
        position: absolute;
        top: -3px;
        left: 50%;
        transform: translateX(-50%);
        width: 9px;
        height: 9px;
        border-radius: 9999px;
        background: #38BDF8;
        border: 2px solid #FFFFFF;
      }
    `;
    document.head.appendChild(st);
  }

  function ensureOrgEditModalInjected() {
    if (document.getElementById('orgEditModal')) return;
    const modalHtml = `
      <div id="orgEditModal" class="hidden fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4">
        <div class="bg-white border border-slate-400 rounded-xs shadow-xl w-full max-w-2xl overflow-hidden text-[11px]">
          <div class="bg-[#2B547E] text-white px-3.5 py-2 font-bold flex items-center justify-between">
            <span id="orgEditModalTitle">✏️ Edit Data Organization Structure (Sheet Lvl &amp; D1)</span>
            <button type="button" onclick="closeOrgEditModal()" class="text-white/80 hover:text-white font-bold cursor-pointer">✕</button>
          </div>
          <form id="orgEditForm" onsubmit="saveOrgRowEdit(event)" class="p-3.5 space-y-2.5 max-h-[78vh] overflow-y-auto bg-[#F8FAFC]">
            <input type="hidden" id="editOrgOriginalNik" />
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div><label class="block font-bold text-slate-600 mb-0.5">NIK SR (Key)</label><input type="text" id="editOrgNik" required class="w-full px-2 py-1 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Name Sr</label><input type="text" id="editOrgNameSr" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Amo</label><input type="text" id="editOrgAmo" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Wh</label><input type="text" id="editOrgWh" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Channel (CH)</label><select id="editOrgChanel" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="">-</option><option value="WS">WS</option><option value="RT">RT</option><option value="MO">MO</option><option value="ADMIN">ADMIN</option><option value="MARKETING">MARKETING</option></select></div>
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

  function isFieldStaffRow(row) {
    const pos = readColVal(row, ['position', 'Position']).toUpperCase();
    return pos === 'SR' || pos.startsWith('SR-') || pos.startsWith('SR ') || pos === 'MD';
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

  // =========================================================================
  // 3. FETCH DATA LANGSUNG DARI GOOGLE SHEET TAB "Lvl" (gid=517037410)
  // =========================================================================
  function normalizeGvizCell(cell) {
    if (!cell) return '';
    if (cell.f !== undefined && cell.f !== null && String(cell.f).trim() !== '') {
      return String(cell.f).trim();
    }
    if (cell.v === undefined || cell.v === null) return '';
    return String(cell.v).trim();
  }

  function colIndexToLetter(idx) {
    let n = idx + 1;
    let s = '';
    while (n > 0) {
      const mod = (n - 1) % 26;
      s = String.fromCharCode(65 + mod) + s;
      n = Math.floor((n - mod) / 26);
    }
    return s;
  }

  async function tryFetchGvizUrl(gvizUrl) {
    const res = await fetch(gvizUrl, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const jsonMatch = text.match(/google\.visualization\.Query\.setResponse\(([\s\S]+?)\);?\s*$/);
    if (!jsonMatch) throw new Error('Akses Sheet belum Anyone with the link (Viewer)');

    const payload = JSON.parse(jsonMatch[1]);
    if (payload.status === 'error') {
      throw new Error((payload.errors && payload.errors[0]?.detailed_message) || 'GViz error');
    }

    const table = payload.table || {};
    const cols = table.cols || [];
    const rows = table.rows || [];

    const mapped = [];
    for (let i = 0; i < rows.length; i++) {
      const cells = rows[i].c || [];
      const rowObj = {};
      for (let cIdx = 0; cIdx < Math.max(cols.length, cells.length); cIdx++) {
        const val = normalizeGvizCell(cells[cIdx]);
        const letter = (cols[cIdx] && cols[cIdx].id) ? String(cols[cIdx].id).trim() : colIndexToLetter(cIdx);
        const label = (cols[cIdx] && cols[cIdx].label) ? String(cols[cIdx].label).trim() : '';
        if (letter) rowObj[letter] = val;
        if (label) rowObj[label] = val;
      }

      const nik = readColVal(rowObj, ['Nik', 'nik', 'E']);
      const name = readColVal(rowObj, ['Name', 'name', 'name_sr', 'F']);
      const pos = readColVal(rowObj, ['Position', 'position', 'C']);

      if ((!nik && !name) || nik.toUpperCase() === 'NIK' || name.toUpperCase() === 'NAME') continue;

      mapped.push({
        amo: readColVal(rowObj, ['Amo', 'amo', 'A']),
        wh: readColVal(rowObj, ['Wh', 'wh', 'B']),
        position: pos,
        region: readColVal(rowObj, ['Region', 'region', 'D']),
        nik,
        name_sr: name,
        name,
        nik_leader: readColVal(rowObj, ['Nik Leader', 'nik_leader', 'nikLeader', 'G']),
        leader: readColVal(rowObj, ['Leader', 'leader', 'H']),
        nik_driver: readColVal(rowObj, ['Nik Driver', 'nik_driver', 'nikDriver', 'I']),
        driver: readColVal(rowObj, ['Driver', 'driver', 'J']),
        in_out: readColVal(rowObj, ['IN-OUT', 'in_out', 'inOut', 'K']),
        unit: readColVal(rowObj, ['UNIT', 'unit', 'L']),
        chanel: readColVal(rowObj, ['CH', 'ch', 'chanel', 'channel', 'M']),
        profile_url: readColVal(rowObj, ['Profile', 'profile_url', 'profileUrl', 'N']),
        sr_whatsapp: readColVal(rowObj, ['Whatsapp', 'whatsapp', 'sr_whatsapp', 'O']),
        login_date: readColVal(rowObj, ['Login Date', 'login_date', 'W']),
        device_registration: readColVal(rowObj, ['Device Registration', 'device_registration', 'X']),
        login_location: readColVal(rowObj, ['Login Location', 'login_location', 'Y'])
      });
    }
    return mapped;
  }

  async function fetchFromGoogleSheetLvl() {
    let lastErr = null;
    for (const sid of SHEET_IDS) {
      const candidates = [
        `https://docs.google.com/spreadsheets/d/${sid}/gviz/tq?tqx=out:json&sheet=Lvl&headers=1&_t=${Date.now()}`,
        `https://docs.google.com/spreadsheets/d/${sid}/gviz/tq?tqx=out:json&gid=${LVL_GID}&headers=1&_t=${Date.now()}`
      ];
      for (const url of candidates) {
        try {
          const rows = await tryFetchGvizUrl(url);
          if (rows && rows.length > 0) return rows;
        } catch (err) {
          lastErr = err;
        }
      }
    }
    throw lastErr || new Error('Sheet Lvl tidak dapat dibaca');
  }

  async function fetchOrgStructureUsers(forceRefresh = false) {
    if (!forceRefresh && orgTblRaw.length > 0) return orgTblRaw;

    let rawRows = [];
    let sourceLabel = 'Google Sheet (Lvl)';
    let sheetErrMsg = '';

    try {
      rawRows = await fetchFromGoogleSheetLvl();
    } catch (err) {
      sheetErrMsg = err?.message || 'Gagal akses Sheet Lvl';
      rawRows = [];
    }

    if (rawRows.length === 0 && typeof callAppsScript === 'function') {
      try {
        const gsRes = await callAppsScript({ action: 'getOrgStructure' });
        if (gsRes && Array.isArray(gsRes.users)) {
          rawRows = gsRes.users;
          sourceLabel = 'Apps Script (Lvl)';
        }
      } catch (_) {}
    }

    if (rawRows.length === 0) {
      const resp = await fetch(`https://ktng.asia/api/org-structure?_t=${Date.now()}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      rawRows = Array.isArray(json.users) ? json.users : [];
      sourceLabel = sheetErrMsg ? `Cloudflare D1 (Sheet: ${sheetErrMsg})` : 'Cloudflare D1';
    }

    const savedPerms = loadSavedPerms();
    orgTblRaw = rawRows.map(row => {
      const item = { ...row };
      if (!readColVal(item, ['chanel', 'channel', 'ch', 'CH'])) {
        const pos = readColVal(item, ['position', 'Position']).toUpperCase();
        if (pos.includes('-')) item.chanel = pos.split('-')[1] || '';
      }
      const nik = readColVal(item, ['nik', 'Nik']);
      const def = getDefaultPermsForPos(readColVal(item, ['position', 'Position']));
      item._perms = savedPerms[nik] ? { ...def, ...savedPerms[nik] } : def;
      item._sourceLabel = sourceLabel;
      return item;
    });

    return orgTblRaw;
  }

  // =========================================================================
  // 4. POHON ROSETTE BERKELOPAK + DRIVER DISAMPING SALESMAN + FIT TO FRAME
  // =========================================================================
  function getRosetteTheme(posRaw) {
    const p = String(posRaw || '').toUpperCase().trim();
    if (p.includes('AREA MANAGER')) {
      return {
        outerGradStart: '#FBBF24',
        outerGradEnd: '#F97316',
        midColor: '#FDBA74',
        pillBg: 'linear-gradient(90deg, #FACC15 0%, #FB923C 100%)',
        pillText: '#1E293B',
        showStars: true,
        badgeSize: 112
      };
    }
    if (p === 'HOD' || p.startsWith('SPV') || p.includes('CHIEF ADMIN') || p === 'FMS') {
      return {
        outerGradStart: '#27486B',
        outerGradEnd: '#3B6591',
        midColor: '#6488AE',
        pillBg: '#27486B',
        pillText: '#FFFFFF',
        showStars: false,
        badgeSize: 98
      };
    }
    if (p === 'DRIVER') {
      return {
        outerGradStart: '#0284C7',
        outerGradEnd: '#0369A1',
        midColor: '#7DD3FC',
        pillBg: '#0284C7',
        pillText: '#FFFFFF',
        showStars: false,
        badgeSize: 80
      };
    }
    if (p === 'MD' || p.startsWith('ADMIN')) {
      return {
        outerGradStart: '#0F766E',
        outerGradEnd: '#115E59',
        midColor: '#5EEAD4',
        pillBg: '#0F766E',
        pillText: '#FFFFFF',
        showStars: false,
        badgeSize: 88
      };
    }
    return {
      outerGradStart: '#334155',
      outerGradEnd: '#475569',
      midColor: '#94A3B8',
      pillBg: '#334155',
      pillText: '#FFFFFF',
      showStars: false,
      badgeSize: 88
    };
  }

  function buildOrgHierarchyTree(users) {
    const nodeMap = new Map();
    const nameToNikMap = new Map();
    let areaManagerNik = '';

    users.forEach(u => {
      const nik = readColVal(u, ['nik', 'Nik']);
      if (!nik) return;
      const name = readColVal(u, ['name_sr', 'name', 'Name']) || nik;
      const position = readColVal(u, ['position', 'Position']) || '-';
      if (position.toUpperCase().includes('AREA MANAGER')) {
        areaManagerNik = nik;
      }
      const node = {
        nik,
        nikLeader: readColVal(u, ['nik_leader', 'Nik Leader', 'nikLeader']),
        leaderName: readColVal(u, ['leader', 'Leader']),
        name,
        position,
        amo: readColVal(u, ['amo', 'Amo']),
        wh: readColVal(u, ['wh', 'Wh']),
        chanel: readColVal(u, ['chanel', 'channel', 'ch', 'CH']),
        region: readColVal(u, ['region', 'Region']),
        unit: readColVal(u, ['unit', 'UNIT']),
        nikDriver: readColVal(u, ['nik_driver', 'Nik Driver', 'nikDriver']),
        driver: readColVal(u, ['driver', 'Driver']),
        profileUrl: readColVal(u, ['profile_url', 'Profile', 'profileUrl']),
        raw: u,
        children: []
      };
      nodeMap.set(nik, node);
      nameToNikMap.set(name.toUpperCase(), nik);
    });

    const roots = [];
    nodeMap.forEach(node => {
      const posUp = node.position.toUpperCase();
      let parentNik = '';

      // 1. Jika FMS memiliki Nik Leader ke dirinya sendiri, tempatkan di bawah Area Manager (sejajar Chief Admin)
      if (posUp === 'FMS' && (!node.nikLeader || node.nikLeader === node.nik) && areaManagerNik) {
        parentNik = areaManagerNik;
      } else {
        // 2. Cocokkan nama Leader terlebih dahulu agar kasus seperti KHUSUYUDI USMAN (NIK 20210768) tidak salah masuk ke 20180694
        const byNameNik = node.leaderName ? (nameToNikMap.get(node.leaderName.toUpperCase()) || '') : '';
        if (byNameNik && byNameNik !== node.nik) {
          parentNik = byNameNik;
        } else if (node.nikLeader && node.nikLeader !== node.nik && nodeMap.has(node.nikLeader)) {
          parentNik = node.nikLeader;
        }
      }

      if (parentNik && parentNik !== node.nik && nodeMap.has(parentNik)) {
        nodeMap.get(parentNik).children.push(node);
      } else {
        roots.push(node);
      }
    });

    const sortNodes = (arr) => {
      arr.sort((a, b) => {
        const rDiff = getOrgTableSortRank(a.raw) - getOrgTableSortRank(b.raw);
        if (rDiff !== 0) return rDiff;
        const regDiff = (a.region || '').localeCompare(b.region || '');
        if (regDiff !== 0) return regDiff;
        return a.name.localeCompare(b.name);
      });
      arr.forEach(n => sortNodes(n.children));
    };
    sortNodes(roots);
    return roots;
  }

  function buildRosetteNodeMarkup(node, toggleBtnHtml = '', animDelaySec = 0, isDriverCard = false) {
    const theme = getRosetteTheme(isDriverCard ? 'DRIVER' : node.position);
    const escNik = (node.parentNikForEdit || node.nik).replace(/'/g, "\\'");
    const uid = `ros_${String(node.nik).replace(/[^a-zA-Z0-9]/g, '')}_${Math.floor(Math.random() * 100000)}`;
    const hasPhoto = !isDriverCard && /^https?:\/\//i.test(node.profileUrl);

    const avatarSvgContent = hasPhoto
      ? `<image href="${node.profileUrl}" x="24" y="24" width="72" height="72" preserveAspectRatio="xMidYMid slice" clip-path="url(#clip_${uid})" />`
      : `
        <g clip-path="url(#clip_${uid})">
          <circle cx="60" cy="60" r="36" fill="#E2E8F0" />
          <circle cx="60" cy="49" r="14" fill="url(#sil_${uid})" />
          <path d="M33,94 C33,74 45,67 60,67 C75,67 87,74 87,94 Z" fill="url(#sil_${uid})" />
        </g>
      `;

    const starsSvg = theme.showStars
      ? `
        <g transform="translate(60, 88)">
          <polygon points="-15,0 -13.5,3.5 -9.8,3.8 -12.6,6.2 -11.8,9.8 -15,7.9 -18.2,9.8 -17.4,6.2 -20.2,3.8 -16.5,3.5" fill="#FDE047" stroke="#EA580C" stroke-width="0.6"/>
          <polygon points="0,-2 1.8,2.2 6.2,2.5 2.8,5.4 3.8,9.8 0,7.5 -3.8,9.8 -2.8,5.4 -6.2,2.5 -1.8,2.2" fill="#FDE047" stroke="#EA580C" stroke-width="0.6"/>
          <polygon points="15,0 16.5,3.5 20.2,3.8 17.4,6.2 18.2,9.8 15,7.9 11.8,9.8 12.6,6.2 9.8,3.8 13.5,3.5" fill="#FDE047" stroke="#EA580C" stroke-width="0.6"/>
        </g>
      `
      : '';

    const subMeta = isDriverCard
      ? [node.unit || 'DRIVER', node.nik && node.nik !== '-' ? node.nik : ''].filter(Boolean).join(' • ')
      : [node.region, node.wh ? node.wh.replace(/_WH$/i, '') : '', node.unit].filter(Boolean).join(' • ');

    const cardWidth = isDriverCard ? 148 : 172;

    return `
      <div ondblclick="if(!window.__qorgWasDragged) openOrgEditModal('${escNik}')"
        title="${node.name} (${isDriverCard ? 'DRIVER' : node.position}) • NIK: ${node.nik} • Klik 2x untuk Edit"
        class="qorg-rosette-node"
        style="width:${cardWidth}px;animation-delay:${animDelaySec.toFixed(2)}s;">
        <span class="qorg-joint-dot"></span>

        <svg viewBox="0 0 120 120" style="width:${theme.badgeSize}px;height:${theme.badgeSize}px;filter:drop-shadow(0 6px 12px rgba(15,23,42,0.22));overflow:visible;">
          <defs>
            <linearGradient id="grad_${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="${theme.outerGradStart}" />
              <stop offset="100%" stop-color="${theme.outerGradEnd}" />
            </linearGradient>
            <linearGradient id="sil_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#94A3B8" />
              <stop offset="100%" stop-color="#CBD5E1" />
            </linearGradient>
            <clipPath id="clip_${uid}">
              <circle cx="60" cy="60" r="35" />
            </clipPath>
          </defs>

          <polygon points="${ROSETTE_OUTER_PTS}" fill="url(#grad_${uid})" stroke="#FFFFFF" stroke-width="1.5" />
          <polygon points="${ROSETTE_MID_PTS}" fill="${theme.midColor}" opacity="0.55" />
          <circle cx="60" cy="60" r="38" fill="#FFFFFF" />
          ${avatarSvgContent}
          ${starsSvg}
        </svg>

        <div class="qorg-pill-badge" style="background:${theme.pillBg};color:${theme.pillText};max-width:${cardWidth - 4}px;">
          ${isDriverCard ? 'DRIVER' : node.position}
        </div>

        <div style="margin-top:4px;font-size:12px;font-weight:800;color:#0F172A;max-width:${cardWidth - 4}px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 0 rgba(255,255,255,0.85);">
          ${node.name}
        </div>
        <div style="font-size:10px;font-weight:700;color:#334155;max-width:${cardWidth - 4}px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
          ${subMeta || node.nik}
        </div>
        ${toggleBtnHtml ? `<div style="margin-top:5px;">${toggleBtnHtml}</div>` : ''}
      </div>
    `;
  }

  function buildSalesmanWithOptionalDriverHtml(node, animDelaySec = 0) {
    const srMarkup = buildRosetteNodeMarkup(node, '', animDelaySec, false);
    const driverName = String(node.driver || '').trim();
    if (!driverName || driverName === '-' || driverName === '0') {
      return srMarkup;
    }

    const driverNode = {
      nik: node.nikDriver || '-',
      parentNikForEdit: node.nik,
      name: driverName,
      position: 'DRIVER',
      unit: node.unit || 'VAN'
    };
    const driverMarkup = buildRosetteNodeMarkup(driverNode, '', animDelaySec + 0.25, true);

    return `
      <div class="qorg-sr-driver-pair">
        ${srMarkup}
        <div class="qorg-pair-link" title="Driver untuk ${node.name}"></div>
        ${driverMarkup}
      </div>
    `;
  }

  function renderOrgNodeHtml(node, depthIdx = 0) {
    const hasChildren = node.children && node.children.length > 0;
    const isCollapsed = collapsedNodes.has(node.nik);
    const escNik = node.nik.replace(/'/g, "\\'");

    const toggleBtnHtml = hasChildren
      ? `<button type="button" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); toggleOrgChartNode('${escNik}')"
           style="padding:2px 10px;border-radius:9999px;background:#FFFFFF;border:1.5px solid #64748B;font-size:9.5px;font-weight:800;color:#1E3A5F;box-shadow:0 2px 5px rgba(0,0,0,0.12);cursor:pointer;">
           ${isCollapsed ? `+ Expand (${node.children.length})` : `− Hide (${node.children.length})`}
         </button>`
      : '';

    let childrenHtml = '';
    if (hasChildren && !isCollapsed) {
      const allChildrenAreLeaves = node.children.every(ch => !ch.children || ch.children.length === 0);
      if (allChildrenAreLeaves) {
        childrenHtml = `
          <div class="qorg-leaf-stack-wrap">
            <div class="qorg-leaf-stack">
              ${node.children.map((ch, idx) => buildSalesmanWithOptionalDriverHtml(ch, (idx % 6) * 0.3)).join('')}
            </div>
          </div>
        `;
      } else {
        childrenHtml = `<ul>${node.children.map((ch, idx) => renderOrgNodeHtml(ch, depthIdx + idx + 1)).join('')}</ul>`;
      }
    }

    return `
      <li>
        ${buildRosetteNodeMarkup(node, toggleBtnHtml, (depthIdx % 5) * 0.35, false)}
        ${childrenHtml}
      </li>
    `;
  }

  function applyOrgChartTransform(smooth = false) {
    const stage = document.getElementById('qorgTreeStage');
    if (stage) {
      stage.style.transition = smooth ? 'transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)' : 'none';
      stage.style.transformOrigin = '0 0';
      stage.style.transform = `translate3d(${orgChartPan.x}px, ${orgChartPan.y}px, 0) scale(${orgChartScale})`;
    }
    const zoomLbl = document.getElementById('qorgZoomBadge');
    if (zoomLbl) zoomLbl.textContent = `${Math.round(orgChartScale * 100)}%`;
  }

  function attachViewportDragAndZoomHandlers() {
    const vp = document.getElementById('qorgViewportWrap');
    if (!vp || vp.dataset.dragBound === '1') return;
    vp.dataset.dragBound = '1';

    vp.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      isPanning = true;
      window.__qorgWasDragged = false;
      panStart = { x: e.clientX - orgChartPan.x, y: e.clientY - orgChartPan.y };
      vp.style.cursor = 'grabbing';
    });

    window.addEventListener('mousemove', (e) => {
      if (!isPanning) return;
      const dx = e.clientX - panStart.x - orgChartPan.x;
      const dy = e.clientY - panStart.y - orgChartPan.y;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        window.__qorgWasDragged = true;
      }
      orgChartPan.x = e.clientX - panStart.x;
      orgChartPan.y = e.clientY - panStart.y;
      applyOrgChartTransform(false);
    });

    window.addEventListener('mouseup', () => {
      if (!isPanning) return;
      isPanning = false;
      const curVp = document.getElementById('qorgViewportWrap');
      if (curVp) curVp.style.cursor = 'grab';
      setTimeout(() => { window.__qorgWasDragged = false; }, 120);
    });

    vp.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1 || e.target.closest('button')) return;
      isPanning = true;
      panStart = { x: e.touches[0].clientX - orgChartPan.x, y: e.touches[0].clientY - orgChartPan.y };
    }, { passive: true });

    vp.addEventListener('touchmove', (e) => {
      if (!isPanning || e.touches.length !== 1) return;
      orgChartPan.x = e.touches[0].clientX - panStart.x;
      orgChartPan.y = e.touches[0].clientY - panStart.y;
      applyOrgChartTransform(false);
    }, { passive: true });

    vp.addEventListener('touchend', () => {
      isPanning = false;
    });

    vp.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = vp.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const delta = e.deltaY < 0 ? 0.08 : -0.08;
      const nextScale = Math.min(1.8, Math.max(0.32, Number((orgChartScale + delta).toFixed(2))));
      if (nextScale === orgChartScale) return;

      const ratio = nextScale / orgChartScale;
      orgChartPan.x = mouseX - (mouseX - orgChartPan.x) * ratio;
      orgChartPan.y = mouseY - (mouseY - orgChartPan.y) * ratio;
      orgChartScale = nextScale;
      applyOrgChartTransform(false);
    }, { passive: false });
  }

  function bindOrgHeaderButtons() {
    const sec = document.getElementById('tab-org-chart');
    if (!sec) return;
    sec.querySelectorAll('button').forEach(btn => {
      const txt = btn.textContent.trim().toLowerCase();
      if (txt.includes('expand')) {
        btn.onclick = (e) => { e.preventDefault(); window.expandAllOrgNodes(); };
      } else if (txt.includes('collapse')) {
        btn.onclick = (e) => { e.preventDefault(); window.collapseAllOrgNodes(); };
      } else if (txt.includes('full')) {
        btn.onclick = (e) => { e.preventDefault(); window.toggleOrgFullScreen(); };
      } else if (txt === 'close') {
        btn.onclick = (e) => { e.preventDefault(); window.closeOrgChartModule(); if (typeof switchTab === 'function') switchTab('utama'); };
      }
    });
  }

  function getOrgChartHostContainer() {
    const sec = document.getElementById('tab-org-chart');
    if (!sec) return null;
    let host = document.getElementById('orgChartCanvas') ||
               document.getElementById('orgChartContainer') ||
               document.getElementById('orgChartViewport') ||
               sec.querySelector('.overflow-auto, .overflow-hidden.bg-white, .flex-1.bg-white');
    if (!host && sec.children.length >= 2) {
      host = sec.children[1];
    }
    return host;
  }

  window.loadAndRenderOrgChart = async function(forceRefresh = false, autoFit = true) {
    ensureOrgChartStyles();
    bindOrgHeaderButtons();
    const host = getOrgChartHostContainer();
    if (!host) return;

    if (forceRefresh || orgTblRaw.length === 0) {
      host.innerHTML = `
        <div class="qorg-4d-viewport" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#27486B;">
          <div class="qorg-corner-curve"></div>
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#27486B] animate-spin"></div>
          <div style="font-size:12px;font-weight:800;letter-spacing:0.04em;">MEMUAT STRUKTUR ORGANISASI...</div>
        </div>
      `;
    }

    try {
      const users = await fetchOrgStructureUsers(forceRefresh);
      const roots = buildOrgHierarchyTree(users);
      const srcTag = users[0]?._sourceLabel || 'Sheet Lvl';

      if (roots.length === 0) {
        host.innerHTML = `<div class="qorg-4d-viewport" style="display:flex;align-items:center;justify-content:center;color:#64748B;font-size:11px;font-weight:700;">Data struktur organisasi di tab Lvl kosong.</div>`;
        return;
      }

      const isFs = Boolean(document.fullscreenElement);

      host.innerHTML = `
        <div id="qorgViewportWrap" class="qorg-4d-viewport">
          <div class="qorg-corner-curve"></div>
          <div style="position:absolute;top:15px;left:20px;z-index:10;color:#FFFFFF;pointer-events:none;line-height:1.05;">
            <div style="font-size:18px;font-weight:900;letter-spacing:-0.02em;">Q-MAPS</div>
            <div style="font-size:11px;font-weight:700;opacity:0.9;">organization</div>
            <div style="font-size:8px;opacity:0.75;margin-top:2px;">by KTNG AMO</div>
          </div>

          <div onmousedown="event.stopPropagation()" style="position:absolute;top:12px;right:14px;z-index:40;display:flex;flex-wrap:wrap;align-items:center;gap:6px;background:rgba(255,255,255,0.94);backdrop-filter:blur(6px);border:1px solid #CBD5E1;border-radius:9999px;padding:4px 12px;box-shadow:0 4px 14px rgba(15,23,42,0.12);font-size:10.5px;color:#1E293B;">
            <span style="padding:1px 8px;border-radius:9999px;background:#DCFCE7;border:1px solid #86EFAC;color:#166534;font-weight:800;font-size:9.5px;">${srcTag}</span>
            <span>Personil: <b style="color:#27486B;">${users.length}</b></span>
            <span style="color:#CBD5E1;">|</span>
            <button type="button" onclick="zoomOrgChart(-0.12)" style="padding:1px 8px;background:#F1F5F9;border:1px solid #CBD5E1;border-radius:9999px;color:#1E293B;font-weight:800;cursor:pointer;">−</button>
            <span id="qorgZoomBadge" style="font-family:monospace;font-weight:800;color:#27486B;width:40px;text-align:center;">100%</span>
            <button type="button" onclick="zoomOrgChart(0.12)" style="padding:1px 8px;background:#F1F5F9;border:1px solid #CBD5E1;border-radius:9999px;color:#1E293B;font-weight:800;cursor:pointer;">+</button>
            <button type="button" onclick="fitOrgChartToFrame(true)" style="padding:2px 10px;background:#27486B;border:none;border-radius:9999px;color:#FFF;font-weight:800;cursor:pointer;">Fit To Frame</button>
            <button type="button" onclick="expandAllOrgNodes()" style="padding:2px 10px;background:#0D9488;border:none;border-radius:9999px;color:#FFF;font-weight:800;cursor:pointer;">Expand All</button>
            <button type="button" onclick="collapseAllOrgNodes()" style="padding:2px 10px;background:#D97706;border:none;border-radius:9999px;color:#FFF;font-weight:800;cursor:pointer;">Collapse</button>
            <button type="button" onclick="loadAndRenderOrgChart(true, true)" style="padding:2px 10px;background:#0284C7;border:none;border-radius:9999px;color:#FFF;font-weight:800;cursor:pointer;">↻ Sync Sheet</button>
            <button type="button" onclick="toggleOrgFullScreen()" style="padding:2px 10px;background:#334155;border:none;border-radius:9999px;color:#FFF;font-weight:800;cursor:pointer;">${isFs ? 'Exit Fullscreen' : 'Fullscreen'}</button>
          </div>

          <div style="position:absolute;bottom:8px;right:12px;z-index:30;padding:3px 10px;border-radius:9999px;background:rgba(255,255,255,0.88);border:1px solid #CBD5E1;font-size:9.5px;color:#475569;pointer-events:none;">
            🖱️ Tarik kanvas untuk geser • Scroll untuk Zoom • Klik 2x lencana untuk Edit
          </div>

          <div id="qorgTreeStage" class="qorg-tree">
            <ul>${roots.map((r, i) => renderOrgNodeHtml(r, i)).join('')}</ul>
          </div>
        </div>
      `;

      attachViewportDragAndZoomHandlers();

      if (autoFit) {
        requestAnimationFrame(() => window.fitOrgChartToFrame(false));
      } else {
        applyOrgChartTransform(false);
      }
    } catch (err) {
      host.innerHTML = `<div class="qorg-4d-viewport" style="display:flex;align-items:center;justify-content:center;color:#E11D48;font-size:11px;font-weight:700;">Gagal memuat bagan organisasi: ${err.message}</div>`;
    }
  };

  window.toggleOrgChartNode = function(nik) {
    if (collapsedNodes.has(nik)) collapsedNodes.delete(nik);
    else collapsedNodes.add(nik);
    window.loadAndRenderOrgChart(false, false);
  };

  window.expandAllOrgNodes = function() {
    collapsedNodes.clear();
    window.loadAndRenderOrgChart(false, true);
  };

  window.collapseAllOrgNodes = function() {
    orgTblRaw.forEach(u => {
      const pos = readColVal(u, ['position', 'Position']).toUpperCase();
      const nik = readColVal(u, ['nik', 'Nik']);
      if (nik && (pos === 'HOD' || pos.startsWith('SPV') || pos === 'FMS' || pos === 'CHIEF ADMIN')) {
        collapsedNodes.add(nik);
      }
    });
    window.loadAndRenderOrgChart(false, true);
  };

  window.zoomOrgChart = function(delta) {
    const vp = document.getElementById('qorgViewportWrap');
    const nextScale = Math.min(1.8, Math.max(0.32, Number((orgChartScale + delta).toFixed(2))));
    if (vp) {
      const cx = vp.clientWidth / 2;
      const cy = vp.clientHeight / 2;
      const ratio = nextScale / orgChartScale;
      orgChartPan.x = cx - (cx - orgChartPan.x) * ratio;
      orgChartPan.y = cy - (cy - orgChartPan.y) * ratio;
    }
    orgChartScale = nextScale;
    applyOrgChartTransform(true);
  };

  window.fitOrgChartToFrame = function(smooth = true) {
    const vp = document.getElementById('qorgViewportWrap');
    const stage = document.getElementById('qorgTreeStage');
    if (!vp || !stage) return;

    const treeW = stage.offsetWidth || stage.scrollWidth || 1;
    const treeH = stage.offsetHeight || stage.scrollHeight || 1;
    const vpW = vp.clientWidth || 1000;
    const vpH = vp.clientHeight || 560;

    const padX = 24;
    const padTop = 52;
    const padBottom = 22;
    const availW = Math.max(200, vpW - padX);
    const availH = Math.max(200, vpH - padTop - padBottom);

    const scaleX = availW / treeW;
    const scaleY = availH / treeH;
    orgChartScale = Math.min(1.15, Math.max(0.38, Number(Math.min(scaleX, scaleY).toFixed(3))));

    const scaledW = treeW * orgChartScale;
    const scaledH = treeH * orgChartScale;
    orgChartPan.x = Math.round((vpW - scaledW) / 2);
    orgChartPan.y = Math.round(padTop + Math.max(0, (availH - scaledH) / 2));

    applyOrgChartTransform(smooth);
  };

  window.toggleOrgFullScreen = function() {
    const sec = document.getElementById('tab-org-chart') || document.getElementById('qorgViewportWrap');
    if (!sec) return;
    if (!document.fullscreenElement) {
      sec.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  document.addEventListener('fullscreenchange', () => {
    if (document.getElementById('qorgViewportWrap')) {
      setTimeout(() => window.fitOrgChartToFrame(true), 120);
    }
  });

  window.addEventListener('resize', () => {
    if (document.getElementById('tab-org-chart')?.classList.contains('flex')) {
      window.fitOrgChartToFrame(false);
    }
  });

  // =========================================================================
  // 5. PERMISSIONS & MODULE NAVIGATION
  // =========================================================================
  window.toggleOrgAccessPerm = function(nik, field, val) {
    const item = orgTblRaw.find(u => readColVal(u, ['nik', 'Nik']) === String(nik));
    if (!item || !item._perms) return;
    item._perms[field] = val;
    if (field === 'status') window.filterOrgTableRows();
    if (field === 'scope' && typeof renderSrPointsOnMap === 'function') renderSrPointsOnMap();
  };

  window.saveOrgAccessPermissions = async function() {
    const map = {};
    orgTblRaw.forEach(u => {
      const nik = readColVal(u, ['nik', 'Nik']);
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
        if (typeof showToast === 'function') showToast('Hak akses & status akun tersimpan!', 'success');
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
    ensureOrgEditModalInjected();
    window.closeOrgTableModule();
    ['tab-mymenu-viewer', 'tab-database', 'tab-salesdetail', 'tab-salesreport', 'tab-depstock', 'tab-distdetail'].forEach(id => {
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

    window.loadAndRenderOrgChart(true, true);
  };

  window.closeOrgTableModule = function() {
    const sec = document.getElementById('tab-org-table');
    if (sec) { sec.classList.add('hidden'); sec.classList.remove('flex'); }
  };

  window.openUserManagementModule = function() {
    ensureOrgEditModalInjected();
    window.closeOrgChartModule();
    ['tab-mymenu-viewer', 'tab-database', 'tab-salesdetail', 'tab-salesreport', 'tab-depstock', 'tab-distdetail'].forEach(id => {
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

  // =========================================================================
  // 6. USER MANAGEMENT TABLE ([SYSMA002M1])
  // =========================================================================
  window.runOrgTableInquiry = async function(notify = true) {
    const tbody = document.getElementById('orgTblBody');
    const btn = document.getElementById('orgTblInquiryBtn');
    const totalColsCount = ORG_TBL_COLS.length + ACCESS_COLS.length + 1;
    if (btn) btn.disabled = true;

    if (tbody && orgTblRaw.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${totalColsCount}" class="py-10 text-center text-blue-600 font-bold">Memuat data dari Google Sheet Lvl...</td></tr>`;
    }

    try {
      await fetchOrgStructureUsers(true);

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

      fillOrgFilterSelect('orgTblFilterAmo', orgTblRaw.map(u => readColVal(u, ['amo', 'Amo'])));
      fillOrgFilterSelect('orgTblFilterWh', orgTblRaw.map(u => readColVal(u, ['wh', 'Wh'])));

      const chSelect = document.getElementById('orgTblFilterChanel');
      if (chSelect) {
        const prevCh = chSelect.value || 'ALL';
        const chValues = [...new Set(['WS', 'RT', 'MO', ...orgTblRaw.map(u => readColVal(u, ['chanel', 'channel', 'ch', 'CH']).toUpperCase()).filter(Boolean)])];
        chSelect.innerHTML = `<option value="ALL">ALL</option>` + chValues.map(v => `<option value="${v}">${v}</option>`).join('');
        if (['ALL', ...chValues].includes(prevCh)) chSelect.value = prevCh;
      }

      const fieldRows = orgTblRaw.filter(isFieldStaffRow);
      fillOrgFilterSelect('orgTblFilterRegion', fieldRows.map(u => readColVal(u, ['region', 'Region'])));
      fillOrgFilterSelect('orgTblFilterLeader', orgTblRaw.map(u => readColVal(u, ['leader', 'Leader'])));
      fillOrgFilterSelect('orgTblFilterName', fieldRows.map(u => readColVal(u, ['name_sr', 'name', 'Name'])));
      fillOrgFilterSelect('orgTblFilterInOut', orgTblRaw.map(u => readColVal(u, ['in_out', 'IN-OUT', 'inOut'])));
      fillOrgFilterSelect('orgTblFilterUnit', ['VAN', 'MOTOR']);

      window.filterOrgTableRows();
      if (notify && typeof showToast === 'function') {
        const src = orgTblRaw[0]?._sourceLabel || 'Sheet Lvl';
        showToast(`Data ${src} diperbarui (${orgTblFiltered.length} baris).`, 'success');
      }
    } catch (err) {
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="${totalColsCount}" class="py-8 text-center text-rose-600 font-semibold">Gagal mengambil data: ${err.message}</td></tr>`;
      }
      if (typeof showToast === 'function') showToast('Error: ' + err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  function getOrgTableSortRank(row) {
    const pos = readColVal(row, ['position', 'Position']).toUpperCase().replace(/\s+/g, ' ').trim();
    const wh  = readColVal(row, ['wh', 'Wh']).toUpperCase().replace(/\s+/g, ' ').trim();
    const amo = readColVal(row, ['amo', 'Amo']).toUpperCase().replace(/\s+/g, ' ').trim();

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

    if (pos === 'MD') return 50;
    if (pos === 'SPV-WS' && wh.includes('BANJARMASIN')) return 101;
    if (pos === 'SPV-RT' && wh.includes('BANJARMASIN')) return 102;
    if (pos === 'HOD' && wh.includes('BATULICIN')) return 103;
    if (pos === 'HOD' && (wh.includes('HULU SUNGAI') || wh.includes('HULUSUNGAI'))) return 104;
    if (pos === 'SPV-RT' && (wh.includes('HULU SUNGAI') || wh.includes('HULUSUNGAI'))) return 105;
    if (pos.startsWith('SPV')) return 106;
    if (pos === 'HOD') return 107;
    if (pos === 'AREA MANAGER' && amo.includes('BANJARMASIN')) return 108;
    if (pos === 'AREA MANAGER') return 109;
    if (pos === 'FMS') return 110;
    if (pos === 'CHIEF ADMIN') return 111;
    if (pos.startsWith('ADMIN')) return 112;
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
        if (fAmo !== 'ALL' && readColVal(u, ['amo', 'Amo']).toUpperCase() !== fAmo) return false;
        if (fWh !== 'ALL' && readColVal(u, ['wh', 'Wh']).toUpperCase() !== fWh) return false;
        if (fCh !== 'ALL' && readColVal(u, ['chanel', 'channel', 'ch', 'CH']).toUpperCase() !== fCh) return false;
        if (fReg !== 'ALL' && (!isFieldStaffRow(u) || readColVal(u, ['region', 'Region']).toUpperCase() !== fReg)) return false;
        if (fLeader !== 'ALL' && readColVal(u, ['leader', 'Leader']).toUpperCase() !== fLeader) return false;
        if (fName !== 'ALL' && (!isFieldStaffRow(u) || readColVal(u, ['name_sr', 'name', 'Name']).toUpperCase() !== fName)) return false;
        if (fInOut !== 'ALL' && readColVal(u, ['in_out', 'IN-OUT', 'inOut']).toUpperCase() !== fInOut) return false;
        if (fUnit !== 'ALL' && readColVal(u, ['unit', 'UNIT']).toUpperCase() !== fUnit) return false;
        return true;
      })
      .sort((a, b) => {
        const rankDiff = getOrgTableSortRank(a) - getOrgTableSortRank(b);
        if (rankDiff !== 0) return rankDiff;
        const regDiff = readColVal(a, ['region', 'Region']).toUpperCase().localeCompare(readColVal(b, ['region', 'Region']).toUpperCase());
        if (regDiff !== 0) return regDiff;
        return readColVal(a, ['name_sr', 'name', 'Name']).toUpperCase().localeCompare(readColVal(b, ['name_sr', 'name', 'Name']).toUpperCase());
      });

    const lbl = document.getElementById('orgTblShowingLabel');
    const src = orgTblRaw[0]?._sourceLabel || '';
    if (lbl) {
      lbl.textContent = `(${orgTblFiltered.length} / ${orgTblRaw.length} rows loaded${src ? ' • ' + src : ''})`;
    }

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

      const nikKey = readColVal(row, ['nik', 'Nik']).replace(/'/g, "\\'");
      const p = row._perms || getDefaultPermsForPos(readColVal(row, ['position', 'Position']));
      const isAct = p.status === 'ACTIVE';
      const curScope = String(p.scope || getDefaultPermsForPos(readColVal(row, ['position', 'Position'])).scope).toUpperCase();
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
        const p = row._perms || getDefaultPermsForPos(readColVal(row, ['position', 'Position']));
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
    if (titleEl) titleEl.textContent = '➕ Tambah User Baru Organization Structure (Sheet Lvl & D1)';
    document.getElementById('orgEditModal').classList.remove('hidden');
  };

  window.openOrgEditModal = function(nik) {
    ensureOrgEditModalInjected();
    const row = orgTblRaw.find(u => readColVal(u, ['nik', 'Nik']) === String(nik));
    if (!row) return;

    const titleEl = document.getElementById('orgEditModalTitle');
    if (titleEl) titleEl.textContent = '✏️ Edit Data Organization Structure (Sheet Lvl & D1)';

    document.getElementById('editOrgOriginalNik').value = readColVal(row, ['nik', 'Nik']);
    document.getElementById('editOrgNik').value = readColVal(row, ['nik', 'Nik']);
    document.getElementById('editOrgNameSr').value = readColVal(row, ['name_sr', 'name', 'Name']);
    document.getElementById('editOrgAmo').value = readColVal(row, ['amo', 'Amo']);
    document.getElementById('editOrgWh').value = readColVal(row, ['wh', 'Wh']);
    document.getElementById('editOrgChanel').value = readColVal(row, ['chanel', 'channel', 'ch', 'CH']).toUpperCase();
    document.getElementById('editOrgPosition').value = readColVal(row, ['position', 'Position']);
    document.getElementById('editOrgRegion').value = readColVal(row, ['region', 'Region']);
    document.getElementById('editOrgUnit').value = readColVal(row, ['unit', 'UNIT']).toUpperCase();
    document.getElementById('editOrgNikLeader').value = readColVal(row, ['nik_leader', 'Nik Leader', 'nikLeader']);
    document.getElementById('editOrgLeader').value = readColVal(row, ['leader', 'Leader']);
    document.getElementById('editOrgNikDriver').value = readColVal(row, ['nik_driver', 'Nik Driver', 'nikDriver']);
    document.getElementById('editOrgDriver').value = readColVal(row, ['driver', 'Driver']);
    document.getElementById('editOrgInOut').value = readColVal(row, ['in_out', 'IN-OUT', 'inOut']).toUpperCase() || '';
    document.getElementById('editOrgWhatsapp').value = readColVal(row, ['sr_whatsapp', 'whatsapp', 'Whatsapp']);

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
      if (typeof callAppsScript === 'function') {
        await callAppsScript({ action: gsAction, data: JSON.stringify(payload) }).catch(() => {});
      }

      await fetch(d1Endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(() => {});

      window.closeOrgEditModal();
      await window.runOrgTableInquiry(false);
      if (document.getElementById('tab-org-chart')?.classList.contains('flex')) {
        await window.loadAndRenderOrgChart(true, false);
      }
      if (typeof showToast === 'function') {
        showToast(isNewUser ? 'User baru ditambahkan!' : 'Data diperbarui!', 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast('Error: ' + err.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan'; }
    }
  };
})();
