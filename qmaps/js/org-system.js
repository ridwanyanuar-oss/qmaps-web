(function() {
  if (window.__QMAPS_ORG_SYSTEM_LOADED__) return;
  window.__QMAPS_ORG_SYSTEM_LOADED__ = true;

  let orgTblRaw = [];
  let orgTblFiltered = [];
  let orgChartScale = 1;
  let orgChartPan = { x: 0, y: 0 };
  const collapsedNodes = new Set();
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

  // =========================================================================
  // CSS & MODAL INJECTION
  // =========================================================================
  function ensureOrgChartStyles() {
    if (document.getElementById('qmapsOrgTreeStyles')) return;
    const st = document.createElement('style');
    st.id = 'qmapsOrgTreeStyles';
    st.textContent = `
      .qorg-tree ul {
        padding-top: 18px;
        position: relative;
        display: flex;
        justify-content: center;
        gap: 10px;
      }
      .qorg-tree li {
        text-align: center;
        list-style-type: none;
        position: relative;
        padding: 18px 4px 0 4px;
      }
      .qorg-tree li::before, .qorg-tree li::after {
        content: '';
        position: absolute;
        top: 0;
        right: 50%;
        border-top: 2px solid #94A3B8;
        width: 50%;
        height: 18px;
      }
      .qorg-tree li::after {
        right: auto;
        left: 50%;
        border-left: 2px solid #94A3B8;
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
        border-right: 2px solid #94A3B8;
        border-radius: 0 5px 0 0;
      }
      .qorg-tree li:first-child::after {
        border-radius: 5px 0 0 0;
      }
      .qorg-tree ul ul::before {
        content: '';
        position: absolute;
        top: 0;
        left: 50%;
        border-left: 2px solid #94A3B8;
        width: 0;
        height: 18px;
      }
    `;
    document.head.appendChild(st);
  }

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

  // =========================================================================
  // FETCH SHARED DATA DARI CLOUDFLARE D1
  // =========================================================================
  async function fetchOrgStructureUsers(forceRefresh = false) {
    if (!forceRefresh && orgTblRaw.length > 0) return orgTblRaw;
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
    return orgTblRaw;
  }

  // =========================================================================
  // ORG CHART & REPORTING LINE ENGINE ([SYSMA001M1])
  // =========================================================================
  function getPositionBadgeStyle(posRaw) {
    const p = String(posRaw || '').toUpperCase().trim();
    if (p.includes('AREA MANAGER')) return { header: 'bg-[#1E3A8A] text-white', border: 'border-blue-700', pill: 'bg-blue-100 text-blue-800' };
    if (p.includes('CHIEF ADMIN') || p === 'FMS') return { header: 'bg-[#0F766E] text-white', border: 'border-teal-700', pill: 'bg-teal-100 text-teal-800' };
    if (p === 'HOD') return { header: 'bg-[#B45309] text-white', border: 'border-amber-700', pill: 'bg-amber-100 text-amber-800' };
    if (p.startsWith('SPV')) return { header: 'bg-[#0369A1] text-white', border: 'border-sky-700', pill: 'bg-sky-100 text-sky-800' };
    return { header: 'bg-[#334155] text-white', border: 'border-slate-400', pill: 'bg-slate-100 text-slate-700' };
  }

  function buildOrgHierarchyTree(users) {
    const nodeMap = new Map();
    users.forEach(u => {
      const nik = readColVal(u, ['nik']);
      if (!nik) return;
      nodeMap.set(nik, {
        nik,
        nikLeader: readColVal(u, ['nik_leader', 'nikLeader']),
        name: readColVal(u, ['name_sr', 'name']) || nik,
        position: readColVal(u, ['position']) || '-',
        amo: readColVal(u, ['amo']),
        wh: readColVal(u, ['wh']),
        chanel: readColVal(u, ['chanel', 'channel']),
        region: readColVal(u, ['region']),
        unit: readColVal(u, ['unit']),
        driver: readColVal(u, ['driver']),
        profileUrl: readColVal(u, ['profile_url', 'profileUrl']),
        raw: u,
        children: []
      });
    });

    const roots = [];
    nodeMap.forEach(node => {
      if (node.nikLeader && node.nikLeader !== node.nik && nodeMap.has(node.nikLeader)) {
        nodeMap.get(node.nikLeader).children.push(node);
      } else {
        roots.push(node);
      }
    });

    const sortNodes = (arr) => {
      arr.sort((a, b) => {
        const rDiff = getOrgTableSortRank(a.raw) - getOrgTableSortRank(b.raw);
        if (rDiff !== 0) return rDiff;
        return a.name.localeCompare(b.name);
      });
      arr.forEach(n => sortNodes(n.children));
    };
    sortNodes(roots);
    return roots;
  }

  function renderOrgNodeHtml(node) {
    const style = getPositionBadgeStyle(node.position);
    const hasChildren = node.children && node.children.length > 0;
    const isCollapsed = collapsedNodes.has(node.nik);
    const escNik = node.nik.replace(/'/g, "\\'");

    const avatarHtml = /^https?:\/\//i.test(node.profileUrl)
      ? `<img src="${node.profileUrl}" alt="${node.name}" class="w-8 h-8 rounded-full object-cover border border-white/80 shrink-0" />`
      : `<div class="w-8 h-8 rounded-full bg-white/20 text-white font-extrabold text-[11px] flex items-center justify-center shrink-0">${(node.name || 'U').slice(0, 2).toUpperCase()}</div>`;

    const metaTags = [node.wh, node.region, node.chanel, node.unit].filter(Boolean);

    const childrenHtml = (hasChildren && !isCollapsed)
      ? `<ul>${node.children.map(ch => renderOrgNodeHtml(ch)).join('')}</ul>`
      : '';

    const toggleBtnHtml = hasChildren
      ? `<button type="button" onclick="event.stopPropagation(); toggleOrgChartNode('${escNik}')"
           class="mt-1 px-2 py-0.5 rounded-full bg-slate-100 hover:bg-sky-100 border border-slate-300 text-[9px] font-extrabold text-slate-700 cursor-pointer">
           ${isCollapsed ? `+ Expand (${node.children.length})` : `− Hide (${node.children.length})`}
         </button>`
      : '';

    return `
      <li>
        <div ondblclick="openOrgEditModal('${escNik}')" title="Klik 2x untuk edit data ${node.name}"
          class="inline-block w-48 bg-white border-2 ${style.border} rounded-md shadow-sm hover:shadow-md transition-shadow text-left overflow-hidden cursor-pointer select-none">
          <div class="${style.header} px-2.5 py-1.5 flex items-center gap-2">
            ${avatarHtml}
            <div class="min-w-0 flex-1">
              <div class="text-[9px] font-extrabold uppercase tracking-wider opacity-90 truncate">${node.position}</div>
              <div class="text-[11px] font-extrabold leading-tight truncate">${node.name}</div>
            </div>
          </div>
          <div class="px-2.5 py-1.5 bg-white text-[9.5px] space-y-1">
            <div class="flex items-center justify-between text-slate-500 font-mono">
              <span>NIK: <b class="text-slate-800">${node.nik}</b></span>
              ${node.amo ? `<span class="font-bold text-[#2B547E] truncate max-w-[85px]">${node.amo}</span>` : ''}
            </div>
            ${metaTags.length > 0 ? `<div class="flex flex-wrap gap-1">${metaTags.map(t => `<span class="px-1.5 py-0.2 rounded-xs font-bold text-[8.5px] ${style.pill}">${t}</span>`).join('')}</div>` : ''}
            ${node.driver ? `<div class="text-[9px] text-slate-600 truncate">🚚 Driver: <b>${node.driver}</b></div>` : ''}
            ${toggleBtnHtml ? `<div class="text-center pt-0.5">${toggleBtnHtml}</div>` : ''}
          </div>
        </div>
        ${childrenHtml}
      </li>
    `;
  }

  function applyOrgChartTransform() {
    const stage = document.getElementById('qorgTreeStage');
    if (stage) {
      stage.style.transform = `translate(${orgChartPan.x}px, ${orgChartPan.y}px) scale(${orgChartScale})`;
      stage.style.transformOrigin = 'top center';
    }
    const zoomLbl = document.getElementById('qorgZoomBadge');
    if (zoomLbl) zoomLbl.textContent = `${Math.round(orgChartScale * 100)}%`;
  }

  function getOrgChartHostContainer() {
    const sec = document.getElementById('tab-org-chart');
    if (!sec) return null;
    // Cari elemen kanvas yang ada di index.html atau gunakan child kedua di bawah toolbar
    let host = document.getElementById('orgChartCanvas') ||
               document.getElementById('orgChartContainer') ||
               document.getElementById('orgChartViewport') ||
               sec.querySelector('.overflow-auto, .overflow-hidden.bg-white, .flex-1.bg-white');
    if (!host && sec.children.length >= 2) {
      host = sec.children[1];
    }
    return host;
  }

  window.loadAndRenderOrgChart = async function(forceRefresh = false) {
    ensureOrgChartStyles();
    const host = getOrgChartHostContainer();
    if (!host) return;

    host.innerHTML = `
      <div class="w-full h-full min-h-[360px] flex flex-col items-center justify-center gap-2 text-[#2B547E]">
        <div class="w-8 h-8 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
        <div class="text-[11px] font-bold">Memuat Struktur Organisasi & Reporting Line...</div>
      </div>
    `;

    try {
      const users = await fetchOrgStructureUsers(forceRefresh);
      const roots = buildOrgHierarchyTree(users);

      if (roots.length === 0) {
        host.innerHTML = `<div class="w-full h-full min-h-[320px] flex items-center justify-center text-slate-400 text-[11px] font-semibold">Data struktur organisasi kosong.</div>`;
        return;
      }

      host.innerHTML = `
        <div id="qorgViewportWrap" class="relative w-full h-full min-h-[380px] overflow-auto bg-[#F8FAFC] p-4 select-none cursor-grab">
          <div class="sticky top-0 left-0 z-20 inline-flex items-center gap-1.5 bg-white/95 border border-slate-300 rounded-xs px-2 py-1 shadow-xs text-[10px] mb-2">
            <span class="font-bold text-slate-600">Total Personil: <b class="text-[#2B547E]">${users.length}</b></span>
            <span class="text-slate-300">|</span>
            <button type="button" onclick="zoomOrgChart(-0.1)" class="px-1.5 py-0.2 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xs font-extrabold cursor-pointer">−</button>
            <span id="qorgZoomBadge" class="font-mono font-bold text-slate-700 w-10 text-center">100%</span>
            <button type="button" onclick="zoomOrgChart(0.1)" class="px-1.5 py-0.2 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xs font-extrabold cursor-pointer">+</button>
            <button type="button" onclick="fitOrgChartToFrame()" class="px-2 py-0.2 bg-[#2B547E] text-white rounded-xs font-bold cursor-pointer">Reset View</button>
          </div>
          <div id="qorgTreeStage" class="qorg-tree inline-block min-w-full transition-transform duration-150">
            <ul>${roots.map(r => renderOrgNodeHtml(r)).join('')}</ul>
          </div>
        </div>
      `;

      // Hubungkan tombol header di index.html jika belum memiliki handler
      const sec = document.getElementById('tab-org-chart');
      if (sec) {
        sec.querySelectorAll('button').forEach(btn => {
          const txt = btn.textContent.trim().toLowerCase();
          if (txt === 'expand all' && !btn.onclick) btn.onclick = window.expandAllOrgNodes;
          else if (txt === 'collapse' && !btn.onclick) btn.onclick = window.collapseAllOrgNodes;
          else if (txt.includes('full screen') && !btn.onclick) btn.onclick = window.toggleOrgFullScreen;
        });
      }

      applyOrgChartTransform();
    } catch (err) {
      host.innerHTML = `<div class="w-full h-full min-h-[320px] flex items-center justify-center text-rose-600 text-[11px] font-bold">Gagal memuat bagan organisasi: ${err.message}</div>`;
    }
  };

  window.toggleOrgChartNode = function(nik) {
    if (collapsedNodes.has(nik)) collapsedNodes.delete(nik);
    else collapsedNodes.add(nik);
    window.loadAndRenderOrgChart(false);
  };

  window.expandAllOrgNodes = function() {
    collapsedNodes.clear();
    window.loadAndRenderOrgChart(false);
  };

  window.collapseAllOrgNodes = function() {
    orgTblRaw.forEach(u => {
      const pos = readColVal(u, ['position']).toUpperCase();
      const nik = readColVal(u, ['nik']);
      if (nik && (pos === 'HOD' || pos.startsWith('SPV'))) {
        collapsedNodes.add(nik);
      }
    });
    window.loadAndRenderOrgChart(false);
  };

  window.zoomOrgChart = function(delta) {
    orgChartScale = Math.min(1.6, Math.max(0.35, Number((orgChartScale + delta).toFixed(2))));
    applyOrgChartTransform();
  };

  window.fitOrgChartToFrame = function() {
    orgChartPan = { x: 0, y: 0 };
    const vp = document.getElementById('qorgViewportWrap');
    const stage = document.getElementById('qorgTreeStage');
    if (vp && stage && stage.scrollWidth > 0 && vp.clientWidth > 0) {
      const ratio = vp.clientWidth / stage.scrollWidth;
      orgChartScale = ratio < 1 ? Math.max(0.45, Number(ratio.toFixed(2))) : 1;
    } else {
      orgChartScale = 1;
    }
    applyOrgChartTransform();
  };

  window.toggleOrgFullScreen = function() {
    const sec = document.getElementById('tab-org-chart');
    if (!sec) return;
    if (!document.fullscreenElement) {
      sec.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // =========================================================================
  // PERMISSIONS & MODULE NAVIGATION
  // =========================================================================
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

    window.loadAndRenderOrgChart(false);
    setTimeout(window.fitOrgChartToFrame, 120);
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
  // USER MANAGEMENT TABLE ([SYSMA002M1])
  // =========================================================================
  window.runOrgTableInquiry = async function(notify = true) {
    const tbody = document.getElementById('orgTblBody');
    const btn = document.getElementById('orgTblInquiryBtn');
    const totalColsCount = ORG_TBL_COLS.length + ACCESS_COLS.length + 1;
    if (btn) btn.disabled = true;

    if (tbody && orgTblRaw.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${totalColsCount}" class="py-10 text-center text-blue-600 font-bold">Memuat data cepat dari Cloudflare D1...</td></tr>`;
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
      if (document.getElementById('tab-org-chart')?.classList.contains('flex')) {
        await window.loadAndRenderOrgChart(false);
      }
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
