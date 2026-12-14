(function() {
  if (window.__QMAPS_ORG_SYSTEM_LOADED__) return;
  window.__QMAPS_ORG_SYSTEM_LOADED__ = true;

  const SHEET_ID = '1UMqNSufnXIdksa_9_Gk47iaF7MSQNBdtg_UUCDUqlSI';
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
    { label: 'Amo', keys: ['amo', 'Amo'] },
    { label: 'Wh', keys: ['wh', 'Wh'] },
    { label: 'Chanel', keys: ['ch', 'CH', 'chanel', 'channel'] },
    { label: 'Nik Leader', keys: ['nik_leader', 'Nik Leader', 'nikLeader'] },
    { label: 'Leader', keys: ['leader', 'Leader'] },
    { label: 'Region', keys: ['region', 'Region'] },
    { label: 'Nik Sr', keys: ['nik', 'Nik'] },
    { label: 'Name Sr', keys: ['name', 'Name', 'name_sr'] },
    { label: 'Position', keys: ['position', 'Position'] },
    { label: 'Nik Driver', keys: ['nik_driver', 'Nik Driver', 'nikDriver'] },
    { label: 'Driver', keys: ['driver', 'Driver'] },
    { label: 'In-Out', keys: ['in_out', 'IN-OUT', 'inOut'] },
    { label: 'Unit', keys: ['unit', 'UNIT'] },
    { label: 'Sr Whatsapp', keys: ['whatsapp', 'Whatsapp', 'sr_whatsapp'] },
    { label: 'Login Date', keys: ['login_date', 'Login Date', 'loginDate'] },
    { label: 'Device Registration', keys: ['device_registration', 'Device Registration', 'deviceRegistration'] },
    { label: 'Login Location', keys: ['login_location', 'Login Location', 'loginLocation'] },
    { label: 'Profile', keys: ['profile_url', 'Profile', 'profileUrl'] }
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
  // 1. CSS 4D ANIMATE, FLOATING CARDS & ENERGY REPORTING LINE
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
      @keyframes qorgPulseFlow {
        0% { background-position: 0% 0%; opacity: 0.55; }
        50% { opacity: 1; }
        100% { background-position: 0% 200%; opacity: 0.55; }
      }
      @keyframes qorgGridDrift {
        0% { background-position: 0 0; }
        100% { background-position: 40px 40px; }
      }

      .qorg-4d-viewport {
        position: relative;
        width: 100%;
        height: 100%;
        min-height: 420px;
        overflow: hidden;
        background:
          radial-gradient(ellipse 85% 60% at 50% 15%, rgba(14, 116, 144, 0.34) 0%, rgba(15, 23, 42, 0.92) 60%, #050B16 100%);
        perspective: 1400px;
        cursor: grab;
        user-select: none;
        touch-action: none;
      }
      .qorg-4d-viewport:active {
        cursor: grabbing;
      }
      .qorg-4d-grid-bg {
        position: absolute;
        inset: 0;
        background-image:
          linear-gradient(to right, rgba(56, 189, 248, 0.07) 1px, transparent 1px),
          linear-gradient(to bottom, rgba(56, 189, 248, 0.07) 1px, transparent 1px);
        background-size: 40px 40px;
        animation: qorgGridDrift 18s linear infinite;
        pointer-events: none;
      }

      .qorg-tree {
        position: absolute;
        top: 0;
        left: 0;
        display: inline-block;
        padding: 16px 24px 32px 24px;
        transform-origin: 0 0;
        transform-style: preserve-3d;
        will-change: transform;
      }
      .qorg-tree ul {
        padding-top: 22px;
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
        padding: 22px 4px 0 4px;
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
        border-top: 2px solid rgba(56, 189, 248, 0.65);
        width: 50%;
        height: 22px;
        box-shadow: 0 -2px 8px rgba(56, 189, 248, 0.22);
      }
      .qorg-tree li::after {
        right: auto;
        left: 50%;
        border-left: 2px solid rgba(56, 189, 248, 0.65);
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
        border-right: 2px solid rgba(56, 189, 248, 0.65);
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
        width: 2px;
        height: 22px;
        background: linear-gradient(180deg, #38BDF8, #34D399, #38BDF8);
        background-size: 100% 200%;
        animation: qorgPulseFlow 2.2s linear infinite;
        box-shadow: 0 0 8px rgba(56, 189, 248, 0.75);
      }

      .qorg-card-4d {
        display: inline-block;
        width: 206px;
        background: linear-gradient(165deg, rgba(15, 31, 56, 0.94) 0%, rgba(9, 20, 38, 0.97) 100%);
        border-radius: 10px;
        box-shadow:
          0 10px 24px rgba(2, 6, 23, 0.55),
          0 0 0 1px rgba(125, 211, 252, 0.18),
          inset 0 1px 0 rgba(255, 255, 255, 0.18);
        text-align: left;
        overflow: hidden;
        cursor: pointer;
        user-select: none;
        animation: qorgFloat4D 4.6s ease-in-out infinite;
        transition: transform 0.22s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.22s ease;
      }
      .qorg-card-4d:hover {
        animation-play-state: paused;
        transform: translateY(-6px) scale(1.035) rotateX(3deg);
        box-shadow:
          0 18px 34px rgba(2, 6, 23, 0.75),
          0 0 20px rgba(56, 189, 248, 0.48),
          inset 0 1px 0 rgba(255, 255, 255, 0.35);
        z-index: 30;
      }

      .qorg-leaf-grid-wrap {
        position: relative;
        padding-top: 22px;
        display: flex;
        justify-content: center;
      }
      .qorg-leaf-grid-wrap::before {
        content: '';
        position: absolute;
        top: 0;
        left: 50%;
        width: 2px;
        height: 22px;
        background: linear-gradient(180deg, #38BDF8, #34D399, #38BDF8);
        background-size: 100% 200%;
        animation: qorgPulseFlow 2.2s linear infinite;
        box-shadow: 0 0 8px rgba(56, 189, 248, 0.75);
      }
      .qorg-leaf-grid {
        display: grid;
        grid-template-columns: repeat(2, 206px);
        gap: 10px;
        padding: 10px;
        background: rgba(15, 31, 56, 0.52);
        border: 1px solid rgba(56, 189, 248, 0.32);
        border-radius: 12px;
        box-shadow: inset 0 0 20px rgba(14, 116, 144, 0.22);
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
  // 2. FETCH DATA LANGSUNG DARI GOOGLE SHEET TAB "Lvl" (gid=517037410)
  // =========================================================================
  function normalizeGvizCell(cell) {
    if (!cell) return '';
    if (cell.f !== undefined && cell.f !== null && String(cell.f).trim() !== '') {
      return String(cell.f).trim();
    }
    if (cell.v === undefined || cell.v === null) return '';
    return String(cell.v).trim();
  }

  async function fetchFromGoogleSheetLvl() {
    const gvizUrl = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&gid=${LVL_GID}&_t=${Date.now()}`;
    const res = await fetch(gvizUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const jsonMatch = text.match(/google\.visualization\.Query\.setResponse\(([\s\S]+?)\);?\s*$/);
    if (!jsonMatch) throw new Error('Sheet Lvl belum dibuka akses Anyone with the link (Viewer)');

    const payload = JSON.parse(jsonMatch[1]);
    const table = payload.table || {};
    const cols = (table.cols || []).map(c => String(c.label || c.id || '').trim());
    const rows = table.rows || [];

    const mapped = [];
    for (let i = 0; i < rows.length; i++) {
      const cells = rows[i].c || [];
      const rowObj = {};
      for (let cIdx = 0; cIdx < cols.length; cIdx++) {
        const colName = cols[cIdx];
        if (!colName) continue;
        rowObj[colName] = normalizeGvizCell(cells[cIdx]);
      }

      const nik = readColVal(rowObj, ['Nik', 'nik']);
      const name = readColVal(rowObj, ['Name', 'name', 'name_sr']);
      if (!nik && !name) continue;

      mapped.push({
        amo: readColVal(rowObj, ['Amo', 'amo']),
        wh: readColVal(rowObj, ['Wh', 'wh']),
        position: readColVal(rowObj, ['Position', 'position']),
        region: readColVal(rowObj, ['Region', 'region']),
        nik,
        name_sr: name,
        name,
        nik_leader: readColVal(rowObj, ['Nik Leader', 'nik_leader', 'nikLeader']),
        leader: readColVal(rowObj, ['Leader', 'leader']),
        nik_driver: readColVal(rowObj, ['Nik Driver', 'nik_driver', 'nikDriver']),
        driver: readColVal(rowObj, ['Driver', 'driver']),
        in_out: readColVal(rowObj, ['IN-OUT', 'in_out', 'inOut']),
        unit: readColVal(rowObj, ['UNIT', 'unit']),
        chanel: readColVal(rowObj, ['CH', 'ch', 'chanel', 'channel']),
        profile_url: readColVal(rowObj, ['Profile', 'profile_url', 'profileUrl']),
        sr_whatsapp: readColVal(rowObj, ['Whatsapp', 'whatsapp', 'sr_whatsapp']),
        login_date: readColVal(rowObj, ['Login Date', 'login_date']),
        device_registration: readColVal(rowObj, ['Device Registration', 'device_registration']),
        login_location: readColVal(rowObj, ['Login Location', 'login_location'])
      });
    }
    return mapped;
  }

  async function fetchOrgStructureUsers(forceRefresh = false) {
    if (!forceRefresh && orgTblRaw.length > 0) return orgTblRaw;

    let rawRows = [];
    let sourceLabel = 'Google Sheet (Lvl)';

    // Prioritas 1: Ambil langsung dari Google Sheets tab "Lvl" (gid=517037410)
    try {
      rawRows = await fetchFromGoogleSheetLvl();
    } catch (_) {
      rawRows = [];
    }

    // Prioritas 2: Fallback ke Apps Script jika sheet private
    if (rawRows.length === 0 && typeof callAppsScript === 'function') {
      try {
        const gsRes = await callAppsScript({ action: 'getOrgStructure' });
        if (gsRes && Array.isArray(gsRes.users)) {
          rawRows = gsRes.users;
          sourceLabel = 'Apps Script (Lvl)';
        }
      } catch (_) {}
    }

    // Prioritas 3: Fallback ke Cloudflare D1 API
    if (rawRows.length === 0) {
      const resp = await fetch(`https://ktng.asia/api/org-structure?_t=${Date.now()}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      rawRows = Array.isArray(json.users) ? json.users : [];
      sourceLabel = 'Cloudflare D1';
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
  // 3. POHON STRUKTUR ORGANISASI 4D ANIMATE & DRAGGABLE ([SYSMA001M1])
  // =========================================================================
  function getPosition4DTheme(posRaw) {
    const p = String(posRaw || '').toUpperCase().trim();
    if (p.includes('AREA MANAGER')) {
      return {
        headerGrad: 'linear-gradient(135deg, #0284C7 0%, #1E3A8A 100%)',
        border: 'rgba(56, 189, 248, 0.85)',
        glow: 'rgba(56, 189, 248, 0.35)',
        pillBg: 'rgba(56, 189, 248, 0.18)',
        pillText: '#7DD3FC'
      };
    }
    if (p.includes('CHIEF ADMIN') || p === 'FMS') {
      return {
        headerGrad: 'linear-gradient(135deg, #0D9488 0%, #115E59 100%)',
        border: 'rgba(45, 212, 191, 0.78)',
        glow: 'rgba(45, 212, 191, 0.30)',
        pillBg: 'rgba(45, 212, 191, 0.18)',
        pillText: '#5EEAD4'
      };
    }
    if (p.startsWith('ADMIN')) {
      return {
        headerGrad: 'linear-gradient(135deg, #7C3AED 0%, #4C1D95 100%)',
        border: 'rgba(167, 139, 250, 0.75)',
        glow: 'rgba(167, 139, 250, 0.28)',
        pillBg: 'rgba(167, 139, 250, 0.18)',
        pillText: '#DDD6FE'
      };
    }
    if (p === 'HOD') {
      return {
        headerGrad: 'linear-gradient(135deg, #D97706 0%, #92400E 100%)',
        border: 'rgba(251, 191, 36, 0.82)',
        glow: 'rgba(251, 191, 36, 0.32)',
        pillBg: 'rgba(251, 191, 36, 0.18)',
        pillText: '#FDE68A'
      };
    }
    if (p.startsWith('SPV')) {
      return {
        headerGrad: 'linear-gradient(135deg, #2563EB 0%, #1E40AF 100%)',
        border: 'rgba(96, 165, 250, 0.78)',
        glow: 'rgba(96, 165, 250, 0.28)',
        pillBg: 'rgba(96, 165, 250, 0.18)',
        pillText: '#93C5FD'
      };
    }
    if (p === 'MD') {
      return {
        headerGrad: 'linear-gradient(135deg, #EA580C 0%, #9A3412 100%)',
        border: 'rgba(251, 146, 60, 0.75)',
        glow: 'rgba(251, 146, 60, 0.28)',
        pillBg: 'rgba(251, 146, 60, 0.18)',
        pillText: '#FED7AA'
      };
    }
    return {
      headerGrad: 'linear-gradient(135deg, #334155 0%, #1E293B 100%)',
      border: 'rgba(148, 163, 184, 0.55)',
      glow: 'rgba(148, 163, 184, 0.20)',
      pillBg: 'rgba(148, 163, 184, 0.16)',
      pillText: '#CBD5E1'
    };
  }

  function buildOrgHierarchyTree(users) {
    const nodeMap = new Map();
    const nameToNikMap = new Map();

    users.forEach(u => {
      const nik = readColVal(u, ['nik', 'Nik']);
      if (!nik) return;
      const name = readColVal(u, ['name_sr', 'name', 'Name']) || nik;
      const node = {
        nik,
        nikLeader: readColVal(u, ['nik_leader', 'Nik Leader', 'nikLeader']),
        leaderName: readColVal(u, ['leader', 'Leader']),
        name,
        position: readColVal(u, ['position', 'Position']) || '-',
        amo: readColVal(u, ['amo', 'Amo']),
        wh: readColVal(u, ['wh', 'Wh']),
        chanel: readColVal(u, ['chanel', 'channel', 'ch', 'CH']),
        region: readColVal(u, ['region', 'Region']),
        unit: readColVal(u, ['unit', 'UNIT']),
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
      let parentNik = node.nikLeader;
      if ((!parentNik || !nodeMap.has(parentNik)) && node.leaderName) {
        parentNik = nameToNikMap.get(node.leaderName.toUpperCase()) || '';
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

  function buildCardMarkup(node, toggleBtnHtml = '', animDelaySec = 0) {
    const theme = getPosition4DTheme(node.position);
    const escNik = node.nik.replace(/'/g, "\\'");
    const avatarHtml = /^https?:\/\//i.test(node.profileUrl)
      ? `<img src="${node.profileUrl}" alt="${node.name}" referrerpolicy="no-referrer" style="width:32px;height:32px;border-radius:9999px;object-fit:cover;border:1.5px solid rgba(255,255,255,0.85);flex-shrink:0;" />`
      : `<div style="width:32px;height:32px;border-radius:9999px;background:rgba(255,255,255,0.20);border:1px solid rgba(255,255,255,0.45);color:#FFF;font-weight:800;font-size:11px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${(node.name || 'U').slice(0, 2).toUpperCase()}</div>`;

    const metaTags = [node.wh, node.region, node.chanel, node.unit].filter(Boolean);

    return `
      <div ondblclick="if(!window.__qorgWasDragged) openOrgEditModal('${escNik}')"
        title="Tarik untuk menggeser • Klik 2x untuk edit ${node.name}"
        class="qorg-card-4d"
        style="border: 1.5px solid ${theme.border}; box-shadow: 0 10px 22px rgba(2,6,23,0.55), 0 0 14px ${theme.glow}; animation-delay: ${animDelaySec.toFixed(2)}s;">
        <div style="background:${theme.headerGrad};color:#FFFFFF;padding:6px 9px;display:flex;align-items:center;gap:8px;border-bottom:1px solid rgba(255,255,255,0.16);">
          ${avatarHtml}
          <div style="min-width:0;flex:1;">
            <div style="font-size:8.5px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:#E0F2FE;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${node.position}</div>
            <div style="font-size:11px;font-weight:800;line-height:1.25;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${node.name}</div>
          </div>
        </div>
        <div style="padding:6px 9px;font-size:9.5px;color:#E2E8F0;">
          <div style="display:flex;align-items:center;justify-content:space-between;font-family:monospace;color:#94A3B8;margin-bottom:4px;">
            <span>NIK: <b style="color:#FFFFFF;">${node.nik}</b></span>
            ${node.amo ? `<span style="font-weight:700;color:#38BDF8;max-width:90px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${node.amo}</span>` : ''}
          </div>
          ${metaTags.length > 0 ? `<div style="display:flex;flex-wrap:wrap;gap:3px;margin-bottom:4px;">${metaTags.map(t => `<span style="padding:1px 5px;border-radius:4px;font-weight:700;font-size:8.5px;background:${theme.pillBg};color:${theme.pillText};border:1px solid rgba(255,255,255,0.08);">${t}</span>`).join('')}</div>` : ''}
          ${node.driver ? `<div style="font-size:9px;color:#CBD5E1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">🚚 Driver: <b style="color:#FDE68A;">${node.driver}</b></div>` : ''}
          ${toggleBtnHtml ? `<div style="text-align:center;padding-top:5px;">${toggleBtnHtml}</div>` : ''}
        </div>
      </div>
    `;
  }

  function renderOrgNodeHtml(node, depthIdx = 0) {
    const hasChildren = node.children && node.children.length > 0;
    const isCollapsed = collapsedNodes.has(node.nik);
    const escNik = node.nik.replace(/'/g, "\\'");

    const toggleBtnHtml = hasChildren
      ? `<button type="button" onmousedown="event.stopPropagation()" onclick="event.stopPropagation(); toggleOrgChartNode('${escNik}')"
           style="padding:2px 9px;border-radius:9999px;background:rgba(56,189,248,0.18);border:1px solid rgba(56,189,248,0.55);font-size:9px;font-weight:800;color:#7DD3FC;cursor:pointer;">
           ${isCollapsed ? `+ Expand (${node.children.length})` : `− Collapse (${node.children.length})`}
         </button>`
      : '';

    let childrenHtml = '';
    if (hasChildren && !isCollapsed) {
      const allChildrenAreLeaves = node.children.every(ch => !ch.children || ch.children.length === 0);
      if (allChildrenAreLeaves && node.children.length >= 2) {
        childrenHtml = `
          <div class="qorg-leaf-grid-wrap">
            <div class="qorg-leaf-grid">
              ${node.children.map((ch, idx) => buildCardMarkup(ch, '', (idx % 6) * 0.35)).join('')}
            </div>
          </div>
        `;
      } else {
        childrenHtml = `<ul>${node.children.map((ch, idx) => renderOrgNodeHtml(ch, depthIdx + idx + 1)).join('')}</ul>`;
      }
    }

    return `
      <li>
        ${buildCardMarkup(node, toggleBtnHtml, (depthIdx % 5) * 0.4)}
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
      const nextScale = Math.min(1.6, Math.max(0.32, Number((orgChartScale + delta).toFixed(2))));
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
        <div class="qorg-4d-viewport" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#7DD3FC;">
          <div class="qorg-4d-grid-bg"></div>
          <div class="w-10 h-10 rounded-full border-4 border-sky-400/30 border-t-cyan-300 animate-spin"></div>
          <div style="font-size:11.5px;font-weight:800;letter-spacing:0.04em;">MEMUAT DATA SHEET Lvl (4D ORG TREE)...</div>
        </div>
      `;
    }

    try {
      const users = await fetchOrgStructureUsers(forceRefresh);
      const roots = buildOrgHierarchyTree(users);
      const srcTag = users[0]?._sourceLabel || 'Sheet Lvl';

      if (roots.length === 0) {
        host.innerHTML = `<div class="qorg-4d-viewport" style="display:flex;align-items:center;justify-content:center;color:#94A3B8;font-size:11px;font-weight:700;">Data struktur organisasi di tab Lvl kosong.</div>`;
        return;
      }

      const isFs = Boolean(document.fullscreenElement);

      host.innerHTML = `
        <div id="qorgViewportWrap" class="qorg-4d-viewport">
          <div class="qorg-4d-grid-bg"></div>

          <!-- Floating HUD Controls -->
          <div onmousedown="event.stopPropagation()" style="position:absolute;top:10px;left:12px;z-index:40;display:flex;flex-wrap:wrap;align-items:center;gap:6px;background:rgba(7,17,32,0.88);backdrop-filter:blur(6px);border:1px solid rgba(56,189,248,0.45);border-radius:9999px;padding:4px 12px;box-shadow:0 4px 16px rgba(0,0,0,0.45);font-size:10px;color:#E0F2FE;">
            <span style="font-weight:800;color:#38BDF8;letter-spacing:0.04em;">🌐 4D ORG TREE</span>
            <span style="padding:1px 6px;border-radius:9999px;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.45);color:#6EE7B7;font-weight:700;font-size:9px;">${srcTag}</span>
            <span>Personil: <b style="color:#FFFFFF;">${users.length}</b></span>
            <span style="color:rgba(148,163,184,0.4);">|</span>
            <button type="button" onclick="zoomOrgChart(-0.12)" style="padding:1px 7px;background:rgba(30,41,59,0.9);border:1px solid rgba(56,189,248,0.4);border-radius:9999px;color:#FFF;font-weight:800;cursor:pointer;">−</button>
            <span id="qorgZoomBadge" style="font-family:monospace;font-weight:800;color:#7DD3FC;width:38px;text-align:center;">100%</span>
            <button type="button" onclick="zoomOrgChart(0.12)" style="padding:1px 7px;background:rgba(30,41,59,0.9);border:1px solid rgba(56,189,248,0.4);border-radius:9999px;color:#FFF;font-weight:800;cursor:pointer;">+</button>
            <button type="button" onclick="fitOrgChartToFrame(true)" style="padding:2px 9px;background:linear-gradient(90deg,#0284C7,#2563EB);border:1px solid #7DD3FC;border-radius:9999px;color:#FFF;font-weight:800;cursor:pointer;">Pas di Layar</button>
            <button type="button" onclick="expandAllOrgNodes()" style="padding:2px 9px;background:rgba(16,185,129,0.22);border:1px solid rgba(52,211,153,0.55);border-radius:9999px;color:#6EE7B7;font-weight:800;cursor:pointer;">Expand All</button>
            <button type="button" onclick="collapseAllOrgNodes()" style="padding:2px 9px;background:rgba(245,158,11,0.22);border:1px solid rgba(251,191,36,0.55);border-radius:9999px;color:#FDE68A;font-weight:800;cursor:pointer;">Collapse</button>
            <button type="button" onclick="loadAndRenderOrgChart(true, true)" style="padding:2px 9px;background:rgba(14,165,233,0.22);border:1px solid rgba(56,189,248,0.55);border-radius:9999px;color:#7DD3FC;font-weight:800;cursor:pointer;">↻ Sync Sheet</button>
            <button type="button" onclick="toggleOrgFullScreen()" style="padding:2px 9px;background:rgba(99,102,241,0.28);border:1px solid rgba(129,140,248,0.6);border-radius:9999px;color:#C7D2FE;font-weight:800;cursor:pointer;">${isFs ? 'Exit Fullscreen' : 'Fullscreen'}</button>
          </div>

          <div style="position:absolute;bottom:8px;right:12px;z-index:30;padding:3px 10px;border-radius:9999px;background:rgba(7,17,32,0.75);border:1px solid rgba(56,189,248,0.25);font-size:9.5px;color:#94A3B8;pointer-events:none;">
            🖱️ Tarik kanvas untuk geser • Scroll untuk Zoom • Klik 2x kartu untuk Edit
          </div>

          <!-- Draggable 4D Stage -->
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
      host.innerHTML = `<div class="qorg-4d-viewport" style="display:flex;align-items:center;justify-content:center;color:#FDA4AF;font-size:11px;font-weight:700;">Gagal memuat bagan organisasi: ${err.message}</div>`;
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
    const nextScale = Math.min(1.6, Math.max(0.32, Number((orgChartScale + delta).toFixed(2))));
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

    const padX = 32;
    const padTop = 48;
    const padBottom = 28;
    const availW = Math.max(200, vpW - padX);
    const availH = Math.max(200, vpH - padTop - padBottom);

    const scaleX = availW / treeW;
    const scaleY = availH / treeH;
    orgChartScale = Math.min(1.05, Math.max(0.32, Number(Math.min(scaleX, scaleY).toFixed(3))));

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
  // 4. PERMISSIONS & MODULE NAVIGATION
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

    window.loadAndRenderOrgChart(false, true);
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
  // 5. USER MANAGEMENT TABLE ([SYSMA002M1])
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
