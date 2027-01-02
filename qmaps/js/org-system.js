// =========================================================================
// QMAPS MODULE: CORE ORG SYSTEM & USER MANAGEMENT (SLIM + EMAIL + DELETE)
// Styles -> js/org-system-styles.js | Org Chart -> js/org-chart-view.js
// =========================================================================
(function () {
  if (window.__QMAPS_ORG_SYSTEM_LOADED__) return;
  window.__QMAPS_ORG_SYSTEM_LOADED__ = true;

  const PERM_STORAGE_KEY = 'qmaps_user_permissions_v1', ADMIN_AUTH_TOKEN = 'QMAPS_SYNC_2027', ORG_ASSETS_VER = '202612230520';
  let orgTblRaw = [], orgTblFiltered = [], hasUnsavedAccessChanges = false;

  const ORG_TBL_COLS = [
    { label: 'Amo', keys: ['amo','Amo','A'], width: 78, freeze: true },
    { label: 'Wh', keys: ['wh','Wh','B'], width: 98, freeze: true },
    { label: 'Chanel', keys: ['ch','CH','chanel','channel','M'], width: 48, freeze: true },
    { label: 'Direct Id', keys: ['nik_leader','Nik Leader','nikLeader','G'], width: 72, freeze: true },
    { label: 'Direct Structure', keys: ['leader','Leader','H'], width: 112, freeze: true },
    { label: 'Region', keys: ['region','Region','D'], width: 58, freeze: true, freezeEnd: true },
    { label: 'User Id', keys: ['nik','Nik','E'], width: 72 },
    { label: 'User Name', keys: ['name','Name','name_sr','F'], width: 132 },
    { label: 'Position', keys: ['position','Position','C'], width: 92 },
    { label: 'In-Out', keys: ['in_out','IN-OUT','inOut','K'], width: 56 },
    { label: 'Unit', keys: ['unit','UNIT','L'], width: 56 },
    { label: 'Contact', keys: ['whatsapp','Whatsapp','sr_whatsapp','O'], width: 98 },
    { label: 'Email', keys: ['email','Email','EMAIL'], width: 155 },
    { label: 'Login Date', keys: ['login_date','Login Date','loginDate','W'], width: 88 },
    { label: 'UUID', keys: ['device_registration','Device Registration','deviceRegistration','X'], width: 118 },
    { label: 'Login Location', keys: ['login_location','Login Location','loginLocation','Y'], width: 118 },
    { label: 'Profile', keys: ['profile_url','Profile','profileUrl','N'], width: 72 },
    { label: 'Face_Descriptor', keys: ['face_descriptor','Face_Descriptor','Face Descriptor','faceDescriptor'], width: 145 }
  ];
  const NO_PROPER_COLS = new Set(['Email','Profile','Face_Descriptor','Login Date','UUID','Login Location','Contact','Direct Id','User Id']);

  async function ensureOrgSubModules() {
    if (typeof window.loadExternalScriptOnce === 'function') {
      await Promise.all([
        window.loadExternalScriptOnce(`js/org-system-styles.js?v=202612301459${ORG_ASSETS_VER}`),
        window.loadExternalScriptOnce(`js/org-chart-view.js?v=202612301459${ORG_ASSETS_VER}`)
      ]);
    }
    window.ensureOrgChartStyles?.();
  }

  const LEGACY_LEAF_TO_PERM = {
    utama: { key: 'map', label: 'Live Map', width: 78 }, database: { key: 'cust', label: 'Cust Inquiry', width: 88 },
    salesdetail: { key: 'prog', label: 'Program View', width: 92 }, 'cctv-bardi': { key: 'cctv', label: 'Live CCTV', width: 78 },
    'org-table': { key: 'sysMgr', label: 'System Mgr', width: 84 }, 'user-mgmt': { key: 'sysMgr', label: 'System Mgr', width: 84 }
  };

  function getDynamicMenuAccessCols() {
    const cols = [], seen = new Set();
    document.querySelectorAll('#leftTreeMenuSidebar [data-sidebar-leaf]').forEach(btn => {
      const leaf = String(btn.getAttribute('data-sidebar-leaf') || '').trim();
      if (!leaf || leaf === 'system-arch' || leaf === 'profile') return;
      const leg = LEGACY_LEAF_TO_PERM[leaf], key = leg ? leg.key : `menu_${leaf.replace(/[^a-zA-Z0-9_]/g, '_')}`;
      if (seen.has(key)) return; seen.add(key);
      const label = leg ? leg.label : (((btn.querySelector('span:last-child')?.dataset?.origLabel) || btn.textContent || leaf).replace(/[≡📹🎮◈]/g, '').trim());
      cols.push({ type: 'perm', key, leafKey: leaf, label, width: leg ? leg.width : Math.min(132, Math.max(82, label.length * 7 + 22)) });
    });
    const body = cols.length ? cols : [
      { type: 'perm', key: 'map', leafKey: 'utama', label: 'Live Map', width: 78 },
      { type: 'perm', key: 'cust', leafKey: 'database', label: 'Cust Inquiry', width: 88 },
      { type: 'perm', key: 'prog', leafKey: 'salesdetail', label: 'Program View', width: 92 },
      { type: 'perm', key: 'cctv', leafKey: 'cctv-bardi', label: 'Live CCTV', width: 78 },
      { type: 'perm', key: 'sysMgr', leafKey: 'org-table', label: 'System Mgr', width: 84 }
    ];
    return [{ type: 'scope', key: 'scope', label: 'Scope Data', width: 105 }, ...body, { type: 'status', key: 'status', label: 'Account Status', width: 108 }];
  }

  const getDefaultPermVal = (k, pos) => {
    const p = String(pos || '').toUpperCase().trim(), top = ['AREA MANAGER','CHIEF ADMIN','FMS'].includes(p), ldr = top || p === 'HOD' || p.startsWith('SPV');
    return k === 'sysMgr' ? top : ((k === 'cctv' || k === 'menu_workforcesim') ? ldr : true);
  };
  const getDefaultPermsForPos = (pos) => {
    const p = String(pos || '').toUpperCase().trim(), top = ['AREA MANAGER','CHIEF ADMIN','FMS'].includes(p), ldr = top || p === 'HOD' || p.startsWith('SPV');
    const perms = { scope: top ? 'ALL REGION' : (p === 'HOD' ? 'WH SCOPE' : (ldr ? 'TEAM REG' : 'OWN REG')), map: true, cust: true, prog: true, cctv: ldr, sysMgr: top, status: 'ACTIVE' };
    getDynamicMenuAccessCols().forEach(c => { if (c.type === 'perm' && perms[c.key] === undefined) perms[c.key] = getDefaultPermVal(c.key, p); });
    return perms;
  };
  const loadSavedPerms = () => { try { return JSON.parse(localStorage.getItem(PERM_STORAGE_KEY) || '{}'); } catch (_) { return {}; } };
  const readColVal = (row, keys) => { for (const k of keys) { const v = row?.[k]; if (v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '-') return String(v).trim(); } return ''; };
  const formatProperText = (v) => { const s = String(v || '').trim(); return (!s || s === '-' || s === '0') ? s : s.toLowerCase().replace(/(^|[\s_\-\/(])([a-z])/g, (_, sep, ch) => sep + ch.toUpperCase()); };
  const isFieldStaffRow = (r) => { const p = readColVal(r, ['position','Position']).toUpperCase(); return p === 'SR' || p.startsWith('SR-') || p.startsWith('SR ') || p === 'MD'; };

  function recalcFreezeOffsets(rows) {
    const reg = ORG_TBL_COLS.find(c => c.label === 'Region');
    if (reg && rows.length) { let m = 6; rows.forEach(r => { const v = readColVal(r, reg.keys); if (v.length > m) m = v.length; }); reg.width = Math.min(220, Math.max(58, Math.ceil(m * 6.2) + 14)); }
    let cur = 32; ORG_TBL_COLS.forEach(c => { if (c.freeze) { c.left = cur; cur += c.width; } });
  }

  function isAppDarkThemeActive() {
    try {
      if (String(localStorage.getItem('qmaps_theme_mode') || '').toLowerCase() === 'dark') return true;
      if (document.body?.classList.contains('qmaps-dark') || document.body?.classList.contains('dark')) return true;
      if (/dark/i.test(document.getElementById('quickThemeLabel')?.textContent || '')) return true;
    } catch (_) {}
    return false;
  }

  function syncOrgChartThemeMode() {
    const m = isAppDarkThemeActive() ? 'dark' : 'light';
    ['qorgGlassShellRoot','tab-org-chart','tab-org-table','orgEditModal'].forEach(id => document.getElementById(id)?.setAttribute('data-qorg-theme', m));
    setSaveAccessDirty(hasUnsavedAccessChanges);
  }

  const playOrgWakeupSound = (force = false) => window.playPortalWakeupSound?.(force);
  window.playOrgWakeupSound = playOrgWakeupSound;

  function setSaveAccessDirty(isDirty, isSaving = false) {
    hasUnsavedAccessChanges = Boolean(isDirty);
    const isDark = isAppDarkThemeActive();
    document.querySelectorAll('button').forEach(btn => {
      if (!(btn.getAttribute('onclick') || '').toLowerCase().includes('saveorgaccesspermissions') && !(btn.textContent || '').toLowerCase().includes('save access')) return;
      if (isSaving || !hasUnsavedAccessChanges) {
        btn.disabled = true; btn.style.backgroundColor = isDark ? '#1E293B' : '#CBD5E1'; btn.style.borderColor = isDark ? '#334155' : '#CBD5E1'; btn.style.color = '#64748B'; btn.style.cursor = 'not-allowed';
      } else {
        btn.disabled = false; btn.style.backgroundColor = '#2B547E'; btn.style.borderColor = '#2B547E'; btn.style.color = '#FFFFFF'; btn.style.cursor = 'pointer';
      }
    });
  }
  window.setSaveAccessDirty = setSaveAccessDirty;

  window.applyCurrentUserAccessControls = function (userArg) {
    let u = userArg || (typeof state !== 'undefined' ? state.currentUser : null);
    if (!u) { try { u = JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null'); } catch (_) {} }
    const userPerms = loadSavedPerms()[String(u?.nik || '').trim()]; if (!userPerms) return true;
    document.querySelectorAll('#leftTreeMenuSidebar [data-sidebar-leaf]').forEach(btn => {
      const leaf = String(btn.getAttribute('data-sidebar-leaf') || '').trim();
      if (!leaf || leaf === 'system-arch' || leaf === 'profile') return;
      const key = LEGACY_LEAF_TO_PERM[leaf]?.key || `menu_${leaf.replace(/[^a-zA-Z0-9_]/g, '_')}`;
      if (userPerms[key] === false) (btn.closest('li') || btn).classList.add('hidden');
    });
    return true;
  };

  function getOrgTableSortRank(row) {
    const pos = readColVal(row, ['position','Position']).toUpperCase().replace(/\s+/g, ' ').trim();
    const wh = readColVal(row, ['wh','Wh']).toUpperCase().trim(), amo = readColVal(row, ['amo','Amo']).toUpperCase().trim();
    if (pos === 'SR' || pos.startsWith('SR-') || pos.startsWith('SR ')) {
      const wr = wh.includes('BANJARMASIN') ? 1 : (wh.includes('BATULICIN') ? 2 : ((wh.includes('HULU SUNGAI') || wh.includes('HULUSUNGAI')) ? 3 : 9));
      const pr = pos === 'SR-WS' ? 1 : (pos === 'SR-RT' ? 2 : (pos === 'SR-MO' ? 3 : 9));
      return wr * 10 + pr;
    }
    if (pos === 'MD') return 50;
    if (pos === 'SPV-WS' && wh.includes('BANJARMASIN')) return 101;
    if (pos === 'SPV-RT' && wh.includes('BANJARMASIN')) return 102;
    if (pos === 'HOD' && wh.includes('BATULICIN')) return 103;
    if (pos === 'HOD' && (wh.includes('HULU SUNGAI') || wh.includes('HULUSUNGAI'))) return 104;
    if (pos === 'SPV-RT' && (wh.includes('HULU SUNGAI') || wh.includes('HULUSUNGAI'))) return 105;
    return pos.startsWith('SPV') ? 106 : (pos === 'HOD' ? 107 : (pos === 'AREA MANAGER' ? (amo.includes('BANJARMASIN') ? 108 : 109) : (pos === 'FMS' ? 110 : (pos === 'CHIEF ADMIN' ? 111 : (pos.startsWith('ADMIN') ? 112 : 199)))));
  }

  window.__QMAPS_ORG_API__ = { readColVal, getSortRank: getOrgTableSortRank, syncTheme: syncOrgChartThemeMode, playSound: playOrgWakeupSound };

  async function fetchOrgStructureUsers(force = false) {
    if (!force && orgTblRaw.length) return orgTblRaw;
    const res = await fetch(`https://ktng.asia/api/org-structure?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    let savedPerms = loadSavedPerms();
    if (json.permissions && typeof json.permissions === 'object') { savedPerms = { ...savedPerms, ...json.permissions }; try { localStorage.setItem(PERM_STORAGE_KEY, JSON.stringify(savedPerms)); } catch (_) {} }
    orgTblRaw = (Array.isArray(json.users) ? json.users : []).map(r => {
      const item = { ...r, _sourceLabel: 'Cloudflare D1' }, pos = readColVal(item, ['position','Position']).toUpperCase();
      if (!readColVal(item, ['chanel','channel','ch','CH']) && pos.includes('-')) item.chanel = pos.split('-')[1] || '';
      const def = getDefaultPermsForPos(pos), nik = readColVal(item, ['nik','Nik']);
      item._perms = savedPerms[nik] ? { ...def, ...savedPerms[nik] } : def;
      return item;
    });
    return orgTblRaw;
  }

  function fillFilter(id, vals) {
    const sel = document.getElementById(id); if (!sel) return;
    const prev = (sel.value || 'ALL').toUpperCase(), isUp = id === 'orgTblFilterRegion', map = new Map();
    vals.forEach(v => { const c = String(v || '').trim(); if (c && c !== '-' && c !== '0') map.set(c.toUpperCase(), isUp ? c.toUpperCase() : formatProperText(c)); });
    sel.innerHTML = '<option value="ALL">ALL</option>' + [...map.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
  }

  function canEditOrg() {
    let u = typeof state !== 'undefined' ? state.currentUser : null;
    if (!u) { try { u = JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null'); } catch (_) {} }
    return ['AREA MANAGER','CHIEF ADMIN','FMS'].includes(String(u?.position || '').toUpperCase().trim());
  }

  function ensureEditModal() {
    if (!canEditOrg() || document.getElementById('orgEditModal')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="orgEditModal" data-qorg-theme="${isAppDarkThemeActive() ? 'dark' : 'light'}" class="hidden fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
        <div class="bg-white border border-slate-400 rounded-xs shadow-xl w-full max-w-3xl overflow-hidden text-[11px]">
          <div class="bg-[#2B547E] text-white px-3.5 py-2 font-bold flex items-center justify-between"><span id="orgEditModalTitle">✏️ Edit Data Organization Structure</span><button type="button" onclick="closeOrgEditModal()" class="text-white/80 hover:text-white font-bold cursor-pointer">✕</button></div>
          <form id="orgEditForm" onsubmit="saveOrgRowEdit(event)" class="p-3.5 space-y-2.5 max-h-[82vh] overflow-y-auto bg-[#F8FAFC]">
            <input type="hidden" id="editOrgOriginalNik"/>
            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              <div><label class="block font-bold mb-0.5">User Id (Key)</label><input type="text" id="editOrgNik" required class="w-full px-2 py-1 bg-[#FFF9DB] border rounded-xs font-bold"/></div>
              <div><label class="block font-bold mb-0.5">User Name</label><input type="text" id="editOrgNameSr" class="w-full px-2 py-1 border rounded-xs"/></div>
              <div><label class="block font-bold mb-0.5">Position</label><input type="text" id="editOrgPosition" class="w-full px-2 py-1 border rounded-xs"/></div>
              <div><label class="block font-bold mb-0.5">Amo</label><input type="text" id="editOrgAmo" class="w-full px-2 py-1 border rounded-xs"/></div>
              <div><label class="block font-bold mb-0.5">Wh</label><input type="text" id="editOrgWh" class="w-full px-2 py-1 border rounded-xs"/></div>
              <div><label class="block font-bold mb-0.5">Channel</label><select id="editOrgChanel" class="w-full px-2 py-1 border rounded-xs"><option value="">-</option><option value="WS">WS</option><option value="RT">RT</option><option value="MO">MO</option><option value="ADMIN">ADMIN</option><option value="MARKETING">MARKETING</option></select></div>
              <div><label class="block font-bold mb-0.5">Region</label><input type="text" id="editOrgRegion" class="w-full px-2 py-1 border rounded-xs"/></div>
              <div><label class="block font-bold mb-0.5">Unit</label><select id="editOrgUnit" class="w-full px-2 py-1 border rounded-xs"><option value="">-</option><option value="VAN">VAN</option><option value="MOTOR">MOTOR</option></select></div>
              <div><label class="block font-bold mb-0.5">In-Out</label><select id="editOrgInOut" class="w-full px-2 py-1 border rounded-xs"><option value="">-</option><option value="INNER">INNER</option><option value="OUTER">OUTER</option></select></div>
              <div><label class="block font-bold mb-0.5">Direct Id</label><input type="text" id="editOrgNikLeader" class="w-full px-2 py-1 border rounded-xs"/></div>
              <div><label class="block font-bold mb-0.5">Direct Structure</label><input type="text" id="editOrgLeader" class="w-full px-2 py-1 border rounded-xs"/></div>
              <div><label class="block font-bold mb-0.5">Contact</label><input type="text" id="editOrgWhatsapp" class="w-full px-2 py-1 border rounded-xs"/></div>
              <div><label class="block font-bold mb-0.5">Email</label><input type="email" id="editOrgEmail" placeholder="nama@perusahaan.com" class="w-full px-2 py-1 border rounded-xs"/></div>
              <div><label class="block font-bold mb-0.5">Login Date</label><input type="text" id="editOrgLoginDate" class="w-full px-2 py-1 border rounded-xs"/></div>
              <div><label class="block font-bold mb-0.5">UUID</label><input type="text" id="editOrgDeviceReg" class="w-full px-2 py-1 border rounded-xs font-mono text-[10px]"/></div>
              <div><label class="block font-bold mb-0.5">Login Location</label><input type="text" id="editOrgLoginLocation" class="w-full px-2 py-1 border rounded-xs font-mono text-[10px]"/></div>
              <div><label class="block font-bold mb-0.5">Profile (URL)</label><input type="text" id="editOrgProfileUrl" class="w-full px-2 py-1 border rounded-xs"/></div>
              <div class="sm:col-span-2"><label class="block font-bold mb-0.5">Face_Descriptor</label><input type="text" id="editOrgFaceDescriptor" class="w-full px-2 py-1 border rounded-xs font-mono text-[10px]"/></div>
            </div>
            <div id="editOrgAccessContainer"></div>
            <div class="pt-2 border-t flex items-center justify-between gap-2">
              <button type="button" id="deleteOrgRowBtn" onclick="deleteOrgRow()" style="background:#DC2626;color:#FFFFFF;" class="hidden px-3.5 py-1.5 hover:bg-rose-700 font-bold rounded-xs cursor-pointer">Delete</button>
              <div class="flex items-center gap-2 ml-auto"><button type="button" onclick="closeOrgEditModal()" class="px-3.5 py-1.5 bg-white border rounded-xs font-bold cursor-pointer">Batal</button><button type="submit" id="saveOrgEditBtn" class="px-4 py-1.5 bg-[#2B547E] text-white font-bold rounded-xs cursor-pointer">💾 Simpan</button></div>
            </div>
          </form>
        </div>
      </div>`);
  }

  function renderEditAccess(perms, pos) {
    const c = document.getElementById('editOrgAccessContainer'); if (!c) return;
    const p = perms || getDefaultPermsForPos(pos || ''), curScope = String(p.scope || getDefaultPermsForPos(pos || '').scope).toUpperCase(), isAct = (p.status || 'ACTIVE') === 'ACTIVE';
    const cbs = getDynamicMenuAccessCols().filter(x => x.type === 'perm').map(col => `<label class="qorg-perm-chip flex items-center gap-1.5 px-2 py-1 rounded-xs bg-white border cursor-pointer"><input type="checkbox" data-edit-perm-key="${col.key}" ${(p[col.key] !== undefined ? p[col.key] : getDefaultPermVal(col.key, pos)) ? 'checked' : ''} class="accent-[#2B547E]"/><span class="truncate text-[10px] font-semibold">${col.label}</span></label>`).join('');
    c.innerHTML = `<div class="pt-2 border-t space-y-2"><div class="text-[10.5px] font-extrabold text-[#2B547E]">🔐 Scope & Hak Akses Menu</div><div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"><div><label class="block font-bold mb-0.5">Scope Data</label><select id="editOrgScope" class="w-full px-2 py-1 border rounded-xs font-semibold">${['ALL REGION','AMO SCOPE','WH SCOPE','TEAM REG','OWN REG'].map(o => `<option value="${o}" ${curScope === o ? 'selected' : ''}>${o}</option>`).join('')}</select></div><div><label class="block font-bold mb-0.5">Account Status</label><select id="editOrgStatus" class="w-full px-2 py-1 border rounded-xs font-extrabold"><option value="ACTIVE" ${isAct ? 'selected' : ''}>ACTIVE</option><option value="SUSPENDED" ${!isAct ? 'selected' : ''}>SUSPENDED</option></select></div></div><div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">${cbs}</div></div>`;
  }

  window.loadAndRenderOrgChart = async function (force = false) {
    await ensureOrgSubModules(); syncOrgChartThemeMode();
    const sec = document.getElementById('tab-org-chart'); if (!sec) return;
    const host = document.getElementById('orgChartCanvas') || document.getElementById('orgChartContainer') || sec.querySelector('.overflow-auto, .overflow-hidden.bg-white, .flex-1.bg-white') || sec.children[1];
    if (!host) return;
    if (orgTblRaw.length) {
      window.renderOrgChartDeck?.(host, orgTblRaw, isAppDarkThemeActive() ? 'dark' : 'light');
      if (force) fetchOrgStructureUsers(true).then(u => { if (u.length && sec.classList.contains('flex')) window.renderOrgChartDeck?.(host, u, isAppDarkThemeActive() ? 'dark' : 'light'); }).catch(() => {});
      return;
    }
    try { window.renderOrgChartDeck?.(host, await fetchOrgStructureUsers(true), isAppDarkThemeActive() ? 'dark' : 'light'); playOrgWakeupSound(); }
    catch (err) { host.innerHTML = `<div style="padding:32px;text-align:center;color:#F43F5E;font-weight:700;">Gagal memuat Structure: ${err.message}</div>`; }
  };

  window.openOrgChartModule = async function () {
    await ensureOrgSubModules(); ensureEditModal(); window.closeOrgTableModule(false);
    document.querySelectorAll('#appShell main > section').forEach(s => { s.classList.add('hidden'); s.classList.remove('flex'); });
    const sec = document.getElementById('tab-org-chart'); if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = '[SYSMA001M1] System Manager > Organization Structure & Reporting Line.';
    window.resetOrgDeckState?.(); syncOrgChartThemeMode(); playOrgWakeupSound();
    window.loadAndRenderOrgChart(true);
  };
  window.closeOrgChartModule = () => { window.pauseOrgDeck?.(); document.getElementById('tab-org-chart')?.classList.add('hidden'); document.getElementById('tab-org-chart')?.classList.remove('flex'); };
  window.syncOrgChartSheet = async () => { window.stopOrgTeamAutoplay?.(true, true); playOrgWakeupSound(); await fetchOrgStructureUsers(true); window.loadAndRenderOrgChart(false); };

  window.openUserManagementModule = async function () {
    window.pauseOrgDeck?.(); await ensureOrgSubModules(); ensureEditModal(); window.closeOrgChartModule();
    document.querySelectorAll('#appShell main > section').forEach(s => { s.classList.add('hidden'); s.classList.remove('flex'); });
    const sec = document.getElementById('tab-org-table'); if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = '[SYSMA002M1] System Manager > User Management & Access Control.';
    syncOrgChartThemeMode(); setSaveAccessDirty(false); playOrgWakeupSound(); window.runOrgTableInquiry(false);
  };
  window.closeOrgTableModule = (withSound = true) => { if (withSound) playOrgWakeupSound(); const sec = document.getElementById('tab-org-table'); if (sec) { sec.classList.add('hidden'); sec.classList.remove('flex'); } };

  window.runOrgTableInquiry = async function (notify = true, resetDirty = true) {
    if (notify) playOrgWakeupSound(); if (resetDirty) setSaveAccessDirty(false);
    await ensureOrgSubModules();
    const accessCols = getDynamicMenuAccessCols(), tbody = document.getElementById('orgTblBody'), btn = document.getElementById('orgTblInquiryBtn');
    if (btn) btn.disabled = true;
    try {
      await fetchOrgStructureUsers(true); recalcFreezeOffsets(orgTblRaw);
      const tbl = document.getElementById('orgTblGrid');
      if (tbl) tbl.style.width = `${32 + ORG_TBL_COLS.reduce((s, c) => s + c.width, 0) + accessCols.reduce((s, c) => s + c.width, 0)}px`;
      const thead = document.getElementById('orgTblHead');
      if (thead) thead.innerHTML = `<tr><th style="width:32px;left:0;" class="qorg-freeze-th border-r text-center bg-[#CBD5E1]">No</th>${ORG_TBL_COLS.map(c => `<th style="width:${c.width}px;${c.freeze ? `left:${c.left}px;` : ''}" class="${c.freeze ? `qorg-freeze-th${c.freezeEnd ? ' qorg-freeze-end' : ''}` : ''} border-r text-center truncate">${c.label}</th>`).join('')}${accessCols.map(c => `<th style="width:${c.width}px;" class="qorg-access-th border-r text-center bg-[#C7D8EA] truncate">${c.label}</th>`).join('')}</tr>`;
      fillFilter('orgTblFilterAmo', orgTblRaw.map(u => readColVal(u, ['amo','Amo'])));
      fillFilter('orgTblFilterWh', orgTblRaw.map(u => readColVal(u, ['wh','Wh'])));
      fillFilter('orgTblFilterChanel', ['WS','RT','MO', ...orgTblRaw.map(u => readColVal(u, ['chanel','channel','ch','CH']).toUpperCase())]);
      const field = orgTblRaw.filter(isFieldStaffRow);
      fillFilter('orgTblFilterRegion', field.map(u => readColVal(u, ['region','Region'])));
      fillFilter('orgTblFilterLeader', orgTblRaw.map(u => readColVal(u, ['leader','Leader'])));
      fillFilter('orgTblFilterName', field.map(u => readColVal(u, ['name_sr','name','Name'])));
      fillFilter('orgTblFilterInOut', orgTblRaw.map(u => readColVal(u, ['in_out','IN-OUT','inOut'])));
      fillFilter('orgTblFilterUnit', ['VAN','MOTOR']);
      window.filterOrgTableRows(false); syncOrgChartThemeMode();
      if (notify && typeof showToast === 'function') showToast(`Data Cloudflare D1 diperbarui (${orgTblFiltered.length} baris).`, 'success');
    } catch (err) {
      if (tbody) tbody.innerHTML = `<tr><td colspan="${ORG_TBL_COLS.length + accessCols.length + 1}" class="py-8 text-center text-rose-600 font-semibold">Gagal mengambil data: ${err.message}</td></tr>`;
    } finally { if (btn) btn.disabled = false; }
  };

  window.filterOrgTableRows = function (withSound = true) {
    if (withSound) playOrgWakeupSound();
    const accessCols = getDynamicMenuAccessCols(), gv = (id) => (document.getElementById(id)?.value || 'ALL').toUpperCase();
    const [fA, fW, fC, fR, fL, fN, fI, fU] = ['orgTblFilterAmo','orgTblFilterWh','orgTblFilterChanel','orgTblFilterRegion','orgTblFilterLeader','orgTblFilterName','orgTblFilterInOut','orgTblFilterUnit'].map(gv);
    orgTblFiltered = orgTblRaw.filter(u =>
      (fA === 'ALL' || readColVal(u, ['amo','Amo']).toUpperCase() === fA) &&
      (fW === 'ALL' || readColVal(u, ['wh','Wh']).toUpperCase() === fW) &&
      (fC === 'ALL' || readColVal(u, ['chanel','channel','ch','CH']).toUpperCase() === fC) &&
      (fR === 'ALL' || (isFieldStaffRow(u) && readColVal(u, ['region','Region']).toUpperCase() === fR)) &&
      (fL === 'ALL' || readColVal(u, ['leader','Leader']).toUpperCase() === fL) &&
      (fN === 'ALL' || (isFieldStaffRow(u) && readColVal(u, ['name_sr','name','Name']).toUpperCase() === fN)) &&
      (fI === 'ALL' || readColVal(u, ['in_out','IN-OUT','inOut']).toUpperCase() === fI) &&
      (fU === 'ALL' || readColVal(u, ['unit','UNIT']).toUpperCase() === fU)
    ).sort((a, b) => getOrgTableSortRank(a) - getOrgTableSortRank(b) || readColVal(a, ['region','Region']).localeCompare(readColVal(b, ['region','Region'])) || readColVal(a, ['name_sr','name','Name']).localeCompare(readColVal(b, ['name_sr','name','Name'])));

    const lbl = document.getElementById('orgTblShowingLabel'); if (lbl) lbl.textContent = `(${orgTblFiltered.length} / ${orgTblRaw.length} rows loaded • Cloudflare D1)`;
    const tbody = document.getElementById('orgTblBody'); if (!tbody) return;
    const opts = ['ALL REGION','AMO SCOPE','WH SCOPE','TEAM REG','OWN REG'];
    tbody.innerHTML = !orgTblFiltered.length ? `<tr><td colspan="${ORG_TBL_COLS.length + accessCols.length + 1}" class="py-8 text-center text-slate-400">Tidak ada data yang cocok dengan filter.</td></tr>` : orgTblFiltered.map((row, idx) => {
      const nikKey = readColVal(row, ['nik','Nik']).replace(/'/g, "\\'"), posVal = readColVal(row, ['position','Position']), p = row._perms || getDefaultPermsForPos(posVal), isAct = p.status === 'ACTIVE', cs = String(p.scope || getDefaultPermsForPos(posVal).scope).toUpperCase();
      const cells = ORG_TBL_COLS.map((c, ci) => {
        const rv = readColVal(row, c.keys), isLink = c.label === 'Profile' && /^https?:\/\//i.test(rv);
        const v = (rv && !isLink && !NO_PROPER_COLS.has(c.label)) ? (c.label === 'Region' ? rv.toUpperCase() : formatProperText(rv)) : rv;
        return `<td style="width:${c.width}px;${c.freeze ? `left:${c.left}px;` : ''}" class="${c.freeze ? `qorg-freeze-td${c.freezeEnd ? ' qorg-freeze-end' : ''}` : ''} border-r truncate ${ci < 3 ? 'qorg-col-highlight bg-[#E6F4EA] font-semibold' : ''}${c.label === 'Face_Descriptor' ? ' font-mono text-[9px]' : ''}">${isLink ? `<a href="${rv}" target="_blank" onclick="event.stopPropagation()" class="text-blue-600 underline font-semibold">Lihat Foto</a>` : (v || '-')}</td>`;
      }).join('');
      const acc = accessCols.map(c => c.type === 'scope'
        ? `<td style="width:${c.width}px;" ondblclick="event.stopPropagation()" class="border-r text-center"><select onchange="toggleOrgAccessPerm('${nikKey}','scope',this.value)" class="qorg-scope-select w-full px-1 py-0.5 rounded-xs bg-sky-50 border text-[9px] font-bold">${opts.map(o => `<option value="${o}" ${cs === o ? 'selected' : ''}>${o}</option>`).join('')}</select></td>`
        : (c.type === 'status'
          ? `<td style="width:${c.width}px;" ondblclick="event.stopPropagation()" class="border-r text-center"><select onchange="toggleOrgAccessPerm('${nikKey}','status',this.value)" class="${isAct ? 'qorg-status-active bg-emerald-50 text-emerald-700' : 'qorg-status-suspended bg-rose-50 text-rose-700'} px-1.5 py-0.5 rounded-xs border text-[9px] font-extrabold"><option value="ACTIVE" ${isAct ? 'selected' : ''}>ACTIVE</option><option value="SUSPENDED" ${!isAct ? 'selected' : ''}>SUSPENDED</option></select></td>`
          : `<td style="width:${c.width}px;" ondblclick="event.stopPropagation()" class="border-r text-center"><input type="checkbox" ${(p[c.key] !== undefined ? p[c.key] : getDefaultPermVal(c.key, posVal)) ? 'checked' : ''} onchange="toggleOrgAccessPerm('${nikKey}','${c.key}',this.checked)" class="cursor-pointer accent-[#2B547E]"/></td>`)
      ).join('');
      return `<tr ondblclick="openOrgEditModal('${nikKey}')" class="hover:bg-[#EBF4FF] cursor-pointer select-none"><td style="width:32px;left:0;" class="qorg-freeze-td border-r text-center font-bold">${idx + 1}</td>${cells}${acc}</tr>`;
    }).join('');
  };

  window.toggleOrgAccessPerm = (nik, field, val) => {
    playOrgWakeupSound(); const item = orgTblRaw.find(u => readColVal(u, ['nik','Nik']) === String(nik)); if (!item?._perms) return;
    if (item._perms[field] !== val) { item._perms[field] = val; setSaveAccessDirty(true); }
    if (field === 'status') window.filterOrgTableRows(false);
  };

  window.saveOrgAccessPermissions = async () => {
    playOrgWakeupSound(); if (!hasUnsavedAccessChanges) return setSaveAccessDirty(false);
    setSaveAccessDirty(true, true);
    const map = {}; orgTblRaw.forEach(u => { const n = readColVal(u, ['nik','Nik']); if (n && u._perms) map[n] = u._perms; });
    try { localStorage.setItem(PERM_STORAGE_KEY, JSON.stringify(map)); } catch (_) {}
    window.applyCurrentUserAccessControls();
    try {
      await fetch('https://ktng.asia/api/org-structure/permissions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN_AUTH_TOKEN}` }, body: JSON.stringify({ permissions: map }) });
      if (typeof showToast === 'function') showToast('Hak akses & status akun tersimpan!', 'success');
    } catch (_) {}
    setSaveAccessDirty(false);
  };

  window.exportOrgTableExcel = async () => {
    playOrgWakeupSound(); if (!orgTblFiltered.length) return;
    if (typeof XLSX === 'undefined') await window.loadExternalScriptOnce?.('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    const accessCols = getDynamicMenuAccessCols();
    const data = [['No', ...ORG_TBL_COLS.map(c => c.label), ...accessCols.map(c => c.label)], ...orgTblFiltered.map((r, i) => {
      const pos = readColVal(r, ['position','Position']), p = r._perms || getDefaultPermsForPos(pos);
      return [i + 1, ...ORG_TBL_COLS.map(c => readColVal(r, c.keys)), ...accessCols.map(c => c.type === 'scope' ? (p.scope || '') : (c.type === 'status' ? (p.status || 'ACTIVE') : ((p[c.key] !== undefined ? p[c.key] : getDefaultPermVal(c.key, pos)) ? 'YES' : 'NO')))];
    })];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), 'Organization_Structure');
    XLSX.writeFile(wb, `Organization_Structure_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  window.openOrgAddModal = () => { if (!canEditOrg()) return; window.stopOrgTeamAutoplay?.(true, true); ensureEditModal(); syncOrgChartThemeMode(); document.getElementById('orgEditForm')?.reset(); document.getElementById('editOrgOriginalNik').value = ''; document.getElementById('orgEditModalTitle').textContent = '➕ Tambah User Baru'; document.getElementById('deleteOrgRowBtn')?.classList.add('hidden'); renderEditAccess(null, ''); document.getElementById('orgEditModal').classList.remove('hidden'); };
  window.openOrgEditModal = (nik) => {
    if (!canEditOrg()) return; window.stopOrgTeamAutoplay?.(true, true); ensureEditModal(); syncOrgChartThemeMode();
    const r = orgTblRaw.find(u => readColVal(u, ['nik','Nik']) === String(nik)); if (!r) return;
    document.getElementById('orgEditModalTitle').textContent = '✏️ Edit Data Organization Structure';
    const sv = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
    const n = readColVal(r, ['nik','Nik']), pos = readColVal(r, ['position','Position']);
    sv('editOrgOriginalNik', n); sv('editOrgNik', n); sv('editOrgNameSr', readColVal(r, ['name_sr','name','Name'])); sv('editOrgAmo', readColVal(r, ['amo','Amo'])); sv('editOrgWh', readColVal(r, ['wh','Wh'])); sv('editOrgChanel', readColVal(r, ['chanel','channel','ch','CH']).toUpperCase()); sv('editOrgPosition', pos); sv('editOrgRegion', readColVal(r, ['region','Region'])); sv('editOrgUnit', readColVal(r, ['unit','UNIT']).toUpperCase()); sv('editOrgNikLeader', readColVal(r, ['nik_leader','Nik Leader','nikLeader'])); sv('editOrgLeader', readColVal(r, ['leader','Leader'])); sv('editOrgInOut', readColVal(r, ['in_out','IN-OUT','inOut']).toUpperCase()); sv('editOrgWhatsapp', readColVal(r, ['sr_whatsapp','whatsapp','Whatsapp'])); sv('editOrgEmail', readColVal(r, ['email','Email','EMAIL'])); sv('editOrgLoginDate', readColVal(r, ['login_date','Login Date','loginDate'])); sv('editOrgDeviceReg', readColVal(r, ['device_registration','Device Registration','deviceRegistration'])); sv('editOrgLoginLocation', readColVal(r, ['login_location','Login Location','loginLocation'])); sv('editOrgProfileUrl', readColVal(r, ['profile_url','Profile','profileUrl'])); sv('editOrgFaceDescriptor', readColVal(r, ['face_descriptor','Face_Descriptor','Face Descriptor','faceDescriptor']));
    document.getElementById('deleteOrgRowBtn')?.classList.remove('hidden');
    renderEditAccess(r._perms, pos); document.getElementById('orgEditModal').classList.remove('hidden');
  };
  window.closeOrgEditModal = () => { document.getElementById('orgEditModal')?.classList.add('hidden'); window.scheduleOrgIdleResume?.(); };

  window.deleteOrgRow = async () => {
    if (!canEditOrg()) return;
    const nik = (document.getElementById('editOrgOriginalNik')?.value || '').trim();
    if (!nik || !confirm(`Hapus baris user dengan User Id "${nik}" secara permanen?`)) return;
    const btn = document.getElementById('deleteOrgRowBtn'); if (btn) { btn.disabled = true; btn.textContent = 'Menghapus...'; }
    try {
      const r = await fetch('https://ktng.asia/api/org-structure/delete', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN_AUTH_TOKEN}` }, body: JSON.stringify({ nik, originalNik: nik }) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const savedPerms = loadSavedPerms(); delete savedPerms[nik];
      try { localStorage.setItem(PERM_STORAGE_KEY, JSON.stringify(savedPerms)); } catch (_) {}
      await fetch('https://ktng.asia/api/org-structure/permissions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN_AUTH_TOKEN}` }, body: JSON.stringify({ permissions: savedPerms }) }).catch(() => {});
      window.closeOrgEditModal(); await window.runOrgTableInquiry(false, false); setSaveAccessDirty(false);
      if (typeof showToast === 'function') showToast(`User "${nik}" berhasil dihapus dari D1!`, 'success');
    } catch (err) { if (typeof showToast === 'function') showToast('Gagal menghapus: ' + err.message, 'error'); }
    finally { if (btn) { btn.disabled = false; btn.textContent = 'Delete'; } }
  };

  window.saveOrgRowEdit = async (e) => {
    e.preventDefault(); if (!canEditOrg()) return;
    const btn = document.getElementById('saveOrgEditBtn'); if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
    const gv = (id) => (document.getElementById(id)?.value || '').trim();
    const payload = { originalNik: gv('editOrgOriginalNik'), nik: gv('editOrgNik'), name_sr: gv('editOrgNameSr'), amo: gv('editOrgAmo'), wh: gv('editOrgWh'), chanel: gv('editOrgChanel'), position: gv('editOrgPosition'), region: gv('editOrgRegion'), unit: gv('editOrgUnit'), nik_leader: gv('editOrgNikLeader'), leader: gv('editOrgLeader'), in_out: gv('editOrgInOut'), sr_whatsapp: gv('editOrgWhatsapp'), email: gv('editOrgEmail').toLowerCase(), login_date: gv('editOrgLoginDate'), device_registration: gv('editOrgDeviceReg'), login_location: gv('editOrgLoginLocation'), profile_url: gv('editOrgProfileUrl'), face_descriptor: gv('editOrgFaceDescriptor') };
    const updatedPerms = { scope: gv('editOrgScope') || 'OWN REG', status: gv('editOrgStatus') || 'ACTIVE' };
    document.querySelectorAll('#editOrgAccessContainer [data-edit-perm-key]').forEach(cb => { updatedPerms[cb.dataset.editPermKey] = Boolean(cb.checked); });
    const isNew = !payload.originalNik;
    try {
      const savedPerms = loadSavedPerms(); if (payload.nik) { savedPerms[payload.nik] = { ...(savedPerms[payload.nik] || {}), ...updatedPerms }; localStorage.setItem(PERM_STORAGE_KEY, JSON.stringify(savedPerms)); }
      const r = await fetch(`https://ktng.asia/api/org-structure/${isNew ? 'add' : 'update'}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN_AUTH_TOKEN}` }, body: JSON.stringify(payload) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      if (payload.face_descriptor) await fetch('https://ktng.asia/api/users/face', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN_AUTH_TOKEN}` }, body: JSON.stringify({ nik: payload.nik, face_descriptor: payload.face_descriptor, profileUrl: payload.profile_url || null }) }).catch(() => {});
      await fetch('https://ktng.asia/api/org-structure/permissions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN_AUTH_TOKEN}` }, body: JSON.stringify({ permissions: savedPerms }) }).catch(() => {});
      window.applyCurrentUserAccessControls(); window.closeOrgEditModal(); await window.runOrgTableInquiry(false, false); setSaveAccessDirty(false);
      if (typeof showToast === 'function') showToast(isNew ? 'User baru ditambahkan ke D1!' : 'Data & hak akses diperbarui di D1!', 'success');
    } catch (err) { if (typeof showToast === 'function') showToast('Error: ' + err.message, 'error'); }
    finally { if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan'; } }
  };

  if (!window.__QMAPS_ORG_THEME_WATCHER__) {
    window.__QMAPS_ORG_THEME_WATCHER__ = true;
    document.addEventListener('click', (e) => { if (e.target?.closest?.('#quickThemeSwitchBtn')) setTimeout(syncOrgChartThemeMode, 30); }, true);
    window.addEventListener('storage', (e) => { if (e.key === 'qmaps_theme_mode') syncOrgChartThemeMode(); });
  }
  syncOrgChartThemeMode(); setSaveAccessDirty(false);
})();