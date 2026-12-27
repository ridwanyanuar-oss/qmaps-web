// =========================================================================
// QMAPS MODULE: REROUTE PROJECT (COPY DARI CUST DETAIL + CRUD D1 + EXCEL)
// File: qmaps/js/reroute-project.js
// =========================================================================
(function () {
  if (window.__QMAPS_REROUTE_PROJECT_LOADED__) return;
  window.__QMAPS_REROUTE_PROJECT_LOADED__ = true;

  const CUST_API_URL = '/api/cust_detail';
  const PROJECT_API_URL = '/api/reroute_projects';
  const SYNC_TOKEN = 'QMAPS_SYNC_2027';

  const FILTER_DEFS = [
    { id: 'rrFilterAmo', label: 'AMO', key: 'amo', placeholder: 'Cari AMO...' },
    { id: 'rrFilterWh', label: 'WH', key: 'ws_name', placeholder: 'Cari WH...' },
    { id: 'rrFilterCh', label: 'CH', key: 'ch', placeholder: 'Cari CH...' },
    { id: 'rrFilterLeader', label: 'LEADER', key: 'leader_name', placeholder: 'Cari Leader...' },
    { id: 'rrFilterRegion', label: 'REGION', key: 'region', placeholder: 'Cari Region...' }
  ];

  const EDITABLE_COLS = [
    { key: 'ws_name', label: 'WH', width: '95px' },
    { key: 'ch', label: 'CH', width: '50px' },
    { key: 'region', label: 'Region', width: '58px' },
    { key: 'cycle', label: 'Cycle', width: '105px' },
    { key: 'leader_name', label: 'Leader', width: '110px' },
    { key: 'sr_nik', label: 'SR NIK', width: '78px' },
    { key: 'sr_name', label: 'SR Name', width: '110px' },
    { key: 'kpp_status', label: 'KPP', width: '68px' }
  ];

  const MAX_VISIBLE_OPTS = 150;
  const filterOptions = {};
  const filterSelected = {};
  FILTER_DEFS.forEach(f => {
    filterOptions[f.id] = [];
    filterSelected[f.id] = new Set();
  });

  let custAllRows = [];
  let custMatchedRows = [];
  let projectList = [];
  let activeProject = null; // { id, project_name, notes, rows: [] }
  let isDirtyProject = false;
  let checkedRowIndices = new Set();

  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtNum(n) {
    return (Number(n) || 0).toLocaleString('id-ID');
  }

  function getCurrentUserLabel() {
    try {
      const u = window.state?.currentUser || JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null');
      return u ? `${u.name || u.nik || ''}` : '';
    } catch (_) {
      return '';
    }
  }

  // =========================================================================
  // DROPDOWN LIST CHECKLIST SEARCHABLE
  // =========================================================================
  function buildMultiSelectHtml(def) {
    return `
      <div class="relative w-full" data-rr-ms="${def.id}">
        <button type="button" onclick="window.toggleRrMultiDropdown('${def.id}', event)"
          class="w-full px-2 py-1 bg-white hover:bg-slate-50 border border-slate-300 rounded-xs text-[10px] text-left flex items-center justify-between gap-1 cursor-pointer focus:outline-none focus:border-blue-500">
          <span id="${def.id}_label" class="truncate text-slate-700">ALL</span>
          <span class="text-[8px] text-slate-400 shrink-0">▼</span>
        </button>
        <div id="${def.id}_panel" class="hidden absolute left-0 right-0 top-full mt-0.5 z-50 bg-white border border-slate-300 rounded-xs shadow-xl min-w-[190px]">
          <div class="p-1.5 bg-slate-50 border-b border-slate-200">
            <input type="text" id="${def.id}_search" oninput="window.renderRrMultiOptions('${def.id}')"
              placeholder="${esc(def.placeholder)}"
              class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px] focus:outline-none focus:border-blue-500" />
            <div class="flex items-center justify-between mt-1 px-0.5 text-[9px] font-bold">
              <button type="button" onclick="window.setAllRrMultiOptions('${def.id}', true)" class="text-blue-600 hover:underline cursor-pointer">Pilih Semua</button>
              <button type="button" onclick="window.setAllRrMultiOptions('${def.id}', false)" class="text-rose-600 hover:underline cursor-pointer">Reset (ALL)</button>
            </div>
          </div>
          <div id="${def.id}_list" class="max-h-44 overflow-y-auto py-1 text-[10px] divide-y divide-slate-100"></div>
        </div>
      </div>
    `;
  }

  function closeAllRrDropdowns(exceptId = '') {
    FILTER_DEFS.forEach(f => {
      if (f.id === exceptId) return;
      document.getElementById(`${f.id}_panel`)?.classList.add('hidden');
    });
  }

  function updateRrMultiLabel(id) {
    const lbl = document.getElementById(`${id}_label`);
    if (!lbl) return;
    const sel = filterSelected[id];
    if (!sel || sel.size === 0) {
      lbl.textContent = 'ALL';
      lbl.className = 'truncate text-slate-700';
    } else if (sel.size === 1) {
      lbl.textContent = [...sel][0];
      lbl.className = 'truncate font-bold text-blue-700';
    } else {
      lbl.textContent = `${sel.size} dipilih`;
      lbl.className = 'truncate font-bold text-blue-700';
    }
  }

  window.toggleRrMultiDropdown = function (id, event) {
    if (event) event.stopPropagation();
    const panel = document.getElementById(`${id}_panel`);
    if (!panel) return;
    const willOpen = panel.classList.contains('hidden');
    closeAllRrDropdowns(id);
    panel.classList.toggle('hidden', !willOpen);
    if (willOpen) {
      window.renderRrMultiOptions(id);
      setTimeout(() => document.getElementById(`${id}_search`)?.focus(), 30);
    }
  };

  window.renderRrMultiOptions = function (id) {
    const listEl = document.getElementById(`${id}_list`);
    if (!listEl) return;
    const q = (document.getElementById(`${id}_search`)?.value || '').trim().toUpperCase();
    const opts = filterOptions[id] || [];
    const sel = filterSelected[id];
    const filtered = q ? opts.filter(v => v.toUpperCase().includes(q)) : opts;

    if (!filtered.length) {
      listEl.innerHTML = `<div class="px-2 py-2 text-center text-slate-400">Tidak ditemukan</div>`;
      return;
    }

    const slice = filtered.slice(0, MAX_VISIBLE_OPTS);
    let html = slice.map(v => {
      const checked = sel.has(v) ? 'checked' : '';
      return `
        <label class="flex items-center gap-2 px-2 py-1 hover:bg-sky-50 cursor-pointer select-none">
          <input type="checkbox" ${checked} data-rr-id="${esc(id)}" data-rr-val="${esc(v)}"
            onchange="window.toggleRrMultiItem(this.dataset.rrId, this.dataset.rrVal, this.checked)"
            class="w-3 h-3 rounded-xs border-slate-300 text-blue-600 cursor-pointer shrink-0" />
          <span class="truncate text-slate-700" title="${esc(v)}">${esc(v)}</span>
        </label>
      `;
    }).join('');
    if (filtered.length > MAX_VISIBLE_OPTS) {
      html += `<div class="px-2 py-1 text-center text-[9px] text-slate-500 bg-slate-50">Menampilkan ${MAX_VISIBLE_OPTS} dari ${filtered.length}. Ketik untuk mempersempit.</div>`;
    }
    listEl.innerHTML = html;
  };

  window.toggleRrMultiItem = function (id, val, checked) {
    if (checked) filterSelected[id].add(val);
    else filterSelected[id].delete(val);
    updateRrMultiLabel(id);
    applyCopyFilter();
  };

  window.setAllRrMultiOptions = function (id, selectAll) {
    const sel = filterSelected[id];
    if (!selectAll) {
      sel.clear();
    } else {
      const q = (document.getElementById(`${id}_search`)?.value || '').trim().toUpperCase();
      (filterOptions[id] || []).forEach(v => {
        if (!q || v.toUpperCase().includes(q)) sel.add(v);
      });
    }
    updateRrMultiLabel(id);
    window.renderRrMultiOptions(id);
    applyCopyFilter();
  };

  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-rr-ms]')) closeAllRrDropdowns('');
  });

  function populateFilterOptions() {
    FILTER_DEFS.forEach(def => {
      const uniq = new Set();
      custAllRows.forEach(r => {
        const val = String(r[def.key] || '').trim().toUpperCase();
        if (val && val !== '-') uniq.add(val);
      });
      filterOptions[def.id] = [...uniq].sort((a, b) => a.localeCompare(b, 'id'));
      updateRrMultiLabel(def.id);
    });
  }

  function applyCopyFilter() {
    custMatchedRows = custAllRows.filter(r => {
      for (const def of FILTER_DEFS) {
        const sel = filterSelected[def.id];
        if (sel.size > 0) {
          const val = String(r[def.key] || '').trim().toUpperCase();
          if (!sel.has(val)) return false;
        }
      }
      return true;
    });

    const cntEl = document.getElementById('rrCopyPreviewCount');
    if (cntEl) cntEl.textContent = `${fmtNum(custMatchedRows.length)} / ${fmtNum(custAllRows.length)} outlet terpilih`;
    const copyBtn = document.getElementById('rrCopyCreateBtn');
    if (copyBtn) copyBtn.disabled = custMatchedRows.length === 0;
  }

  // Generate nama project otomatis yang dijamin unik
  window.generateAutoProjectName = function () {
    const whSel = [...filterSelected['rrFilterWh']];
    const regSel = [...filterSelected['rrFilterRegion']];
    const tag = regSel.length === 1 ? regSel[0] : (whSel.length === 1 ? whSel[0].replace(/_WH$/i, '') : 'ALL');
    const now = new Date();
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const existingUpper = new Set(projectList.map(p => String(p.project_name || '').trim().toUpperCase()));

    let seq = 1;
    let candidate = '';
    do {
      candidate = `REROUTE_${tag}_${ymd}_${String(seq).padStart(2, '0')}`;
      seq++;
    } while (existingUpper.has(candidate.toUpperCase()));

    const inp = document.getElementById('rrNewProjectName');
    if (inp) inp.value = candidate;
    return candidate;
  };

  // =========================================================================
  // INJECT UI #tab-reroute
  // =========================================================================
  function injectSection() {
    if (document.getElementById('tab-reroute')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const sec = document.createElement('section');
    sec.id = 'tab-reroute';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <!-- Header -->
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-2">
          <span class="text-[11px] font-extrabold text-[#2B547E]">🧭 Reroute Project (Copy from Cust Detail Inquiry)</span>
          <span id="rrStatusBadge" class="px-2 py-0.5 rounded bg-white border border-slate-300 text-[9.5px] font-bold text-slate-600">Siap</span>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" onclick="window.refreshRerouteModule()"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white text-[10px] font-bold rounded-xs cursor-pointer">
            ↻ Refresh
          </button>
          <button type="button" onclick="switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer">
            Close
          </button>
        </div>
      </div>

      <!-- VIEW 1: FILTERING CHOICE + COPY DATA + LIST PROJECT -->
      <div id="rrHomeView" class="flex-1 flex flex-col gap-2 min-h-0 overflow-hidden">
        <!-- Filtering Choice Card -->
        <div class="bg-white border border-slate-300 rounded-xs p-2.5 shadow-2xs shrink-0 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[10.5px] font-extrabold text-[#1E3A5F] uppercase tracking-wide">1. Filtering Choice — Pilih Data dari Cust Detail Inquiry</span>
            <span id="rrCopyPreviewCount" class="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800 text-[10px] font-mono font-bold">0 / 0 outlet terpilih</span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2 text-[10px]">
            ${FILTER_DEFS.map(def => `
              <div>
                <label class="block font-bold text-slate-600 mb-0.5">${def.label}</label>
                ${buildMultiSelectHtml(def)}
              </div>
            `).join('')}
          </div>

          <div class="pt-2 border-t border-slate-200 flex flex-wrap items-end gap-2">
            <div class="flex-1 min-w-[200px]">
              <label class="block text-[9.5px] font-bold text-slate-600 mb-0.5">Nama Project (unik, tidak boleh sama dengan List Project)</label>
              <div class="flex items-center gap-1">
                <input type="text" id="rrNewProjectName" placeholder="Contoh: REROUTE_BJM_20261227_01"
                  class="flex-1 px-2 py-1 border border-slate-300 rounded-xs text-[10.5px] font-bold text-slate-800 focus:outline-none focus:border-blue-500" />
                <button type="button" onclick="window.generateAutoProjectName()"
                  class="px-2 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xs text-[10px] font-bold text-slate-700 cursor-pointer">
                  Auto Nama
                </button>
              </div>
            </div>
            <div class="flex-1 min-w-[180px]">
              <label class="block text-[9.5px] font-bold text-slate-600 mb-0.5">Catatan (Opsional)</label>
              <input type="text" id="rrNewProjectNotes" placeholder="Keterangan reroute..."
                class="w-full px-2 py-1 border border-slate-300 rounded-xs text-[10.5px] focus:outline-none focus:border-blue-500" />
            </div>
            <button type="button" id="rrCopyCreateBtn" onclick="window.copyDataForRerouteProject()"
              class="px-3.5 py-1.5 bg-[#0F766E] hover:bg-teal-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-extrabold text-[10.5px] rounded-xs cursor-pointer shadow-xs shrink-0">
              📋 Copy Data for Reroute Project
            </button>
          </div>
        </div>

        <!-- Saved Project List -->
        <div class="flex-1 flex flex-col min-h-0 bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs">
          <div class="px-2.5 py-1.5 bg-[#D9E2EC] border-b border-slate-300 flex items-center justify-between gap-2 shrink-0">
            <span class="text-[10.5px] font-extrabold text-[#1E3A5F]">2. List Project Tersimpan (Cloudflare D1)</span>
            <input type="text" id="rrProjectSearch" oninput="window.renderRerouteProjectList()" placeholder="Cari nama project..."
              class="w-48 px-2 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px] focus:outline-none focus:border-blue-500" />
          </div>
          <div class="flex-1 overflow-auto">
            <table class="w-full border-collapse text-[10px] whitespace-nowrap">
              <thead class="sticky top-0 bg-slate-100 text-slate-700 font-bold border-b border-slate-300">
                <tr>
                  <th class="border-r border-slate-200 px-2 py-1.5 text-center w-10">No</th>
                  <th class="border-r border-slate-200 px-2 py-1.5 text-left">Nama Project</th>
                  <th class="border-r border-slate-200 px-2 py-1.5 text-center w-20">Jumlah Outlet</th>
                  <th class="border-r border-slate-200 px-2 py-1.5 text-left">Catatan</th>
                  <th class="border-r border-slate-200 px-2 py-1.5 text-center w-32">Terakhir Update</th>
                  <th class="px-2 py-1.5 text-center w-56">Aksi</th>
                </tr>
              </thead>
              <tbody id="rrProjectListBody" class="divide-y divide-slate-200">
                <tr><td colspan="6" class="py-8 text-center text-slate-400">Memuat daftar project...</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- VIEW 2: EDITOR DETAIL PROJECT -->
      <div id="rrEditorView" class="hidden flex-1 flex-col gap-2 min-h-0 overflow-hidden">
        <div class="bg-white border border-slate-300 rounded-xs p-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2 flex-wrap flex-1 min-w-[260px]">
            <button type="button" onclick="window.backToRerouteList()"
              class="px-2 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xs text-[10px] font-bold text-slate-700 cursor-pointer">
              ← List Project
            </button>
            <input type="text" id="rrEditProjectName" oninput="window.markRerouteDirty()"
              class="px-2 py-1 border border-slate-300 rounded-xs text-[11px] font-extrabold text-[#1E3A5F] w-60 focus:outline-none focus:border-blue-500" />
            <input type="text" id="rrEditProjectNotes" oninput="window.markRerouteDirty()" placeholder="Catatan project..."
              class="px-2 py-1 border border-slate-300 rounded-xs text-[10px] flex-1 min-w-[140px] focus:outline-none focus:border-blue-500" />
            <span id="rrEditorRowCount" class="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800 text-[9.5px] font-mono font-bold">0 rows</span>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" id="rrSaveProjectBtn" onclick="window.saveActiveRerouteProject()"
              class="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-extrabold rounded-xs cursor-pointer">
              💾 Save Project
            </button>
            <button type="button" onclick="window.downloadActiveRerouteExcel()"
              class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded-xs cursor-pointer">
              ⬇ Download Excel
            </button>
            <button type="button" onclick="window.deleteActiveRerouteProject()"
              class="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold rounded-xs cursor-pointer">
              🗑 Delete
            </button>
          </div>
        </div>

        <!-- Bulk Assign Bar -->
        <div class="bg-[#F1F5F9] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center gap-2 text-[10px] shrink-0">
          <span class="font-bold text-slate-700">Bulk Edit (<span id="rrCheckedCount">0</span> baris dicentang):</span>
          <select id="rrBulkField" class="px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px]">
            <option value="region">Region</option>
            <option value="cycle">Cycle</option>
            <option value="ws_name">WH</option>
            <option value="leader_name">Leader</option>
            <option value="sr_name">SR Name</option>
            <option value="sr_nik">SR NIK</option>
            <option value="ch">CH</option>
          </select>
          <input type="text" id="rrBulkValue" placeholder="Nilai baru..."
            class="w-36 px-2 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px]" />
          <button type="button" onclick="window.applyRerouteBulkEdit()"
            class="px-2.5 py-0.5 bg-[#334155] hover:bg-slate-800 text-white font-bold rounded-xs cursor-pointer">
            Terapkan
          </button>
          <button type="button" onclick="window.removeCheckedRerouteRows()"
            class="px-2.5 py-0.5 bg-white hover:bg-rose-50 text-rose-600 border border-rose-300 font-bold rounded-xs cursor-pointer">
            Hapus Baris Tercentang
          </button>
        </div>

        <!-- Tabel Editor -->
        <div class="flex-1 overflow-auto bg-white border border-slate-400 rounded-xs">
          <table class="w-full border-collapse text-[10px] whitespace-nowrap">
            <thead class="sticky top-0 z-10 bg-[#1E3A5F] text-white font-bold">
              <tr>
                <th class="border border-slate-500 px-1.5 py-1 text-center w-8">
                  <input type="checkbox" id="rrCheckAll" onchange="window.toggleAllRerouteRows(this.checked)" class="w-3 h-3 cursor-pointer" />
                </th>
                <th class="border border-slate-500 px-1.5 py-1 text-center w-9">No</th>
                <th class="border border-slate-500 px-2 py-1 text-left w-24">Customer</th>
                <th class="border border-slate-500 px-2 py-1 text-left w-40">Company</th>
                ${EDITABLE_COLS.map(c => `<th class="border border-slate-500 px-1.5 py-1 text-center" style="min-width:${c.width};">${c.label}</th>`).join('')}
              </tr>
            </thead>
            <tbody id="rrEditorTableBody" class="divide-y divide-slate-200"></tbody>
          </table>
        </div>
      </div>
    `;
    mainEl.appendChild(sec);
  }

  // =========================================================================
  // RENDER LIST PROJECT
  // =========================================================================
  window.renderRerouteProjectList = function () {
    const tbody = document.getElementById('rrProjectListBody');
    if (!tbody) return;
    const q = (document.getElementById('rrProjectSearch')?.value || '').trim().toUpperCase();
    const list = q
      ? projectList.filter(p => String(p.project_name || '').toUpperCase().includes(q) || String(p.notes || '').toUpperCase().includes(q))
      : projectList;

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-slate-400">Belum ada project tersimpan. Pilih filter di atas lalu klik <b>Copy Data for Reroute Project</b>.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((p, idx) => `
      <tr class="hover:bg-sky-50">
        <td class="border-r border-slate-200 px-2 py-1 text-center font-mono text-slate-500">${idx + 1}</td>
        <td class="border-r border-slate-200 px-2 py-1 font-extrabold text-[#1E3A5F]">${esc(p.project_name)}</td>
        <td class="border-r border-slate-200 px-2 py-1 text-center font-mono font-bold text-blue-700">${fmtNum(p.row_count)}</td>
        <td class="border-r border-slate-200 px-2 py-1 text-slate-600 truncate max-w-[240px]" title="${esc(p.notes || '')}">${esc(p.notes || '-')}</td>
        <td class="border-r border-slate-200 px-2 py-1 text-center font-mono text-[9.5px] text-slate-500">${esc(p.updated_at || '-')}</td>
        <td class="px-2 py-1 text-center space-x-1">
          <button type="button" onclick="window.openRerouteProjectById(${p.id})"
            class="px-2 py-0.5 rounded-xs bg-blue-600 hover:bg-blue-700 text-white text-[9.5px] font-bold cursor-pointer">Open / Edit</button>
          <button type="button" onclick="window.downloadRerouteProjectById(${p.id})"
            class="px-2 py-0.5 rounded-xs bg-emerald-600 hover:bg-emerald-700 text-white text-[9.5px] font-bold cursor-pointer">Excel</button>
          <button type="button" onclick="window.deleteRerouteProjectById(${p.id}, '${esc(p.project_name)}')"
            class="px-2 py-0.5 rounded-xs bg-rose-600 hover:bg-rose-700 text-white text-[9.5px] font-bold cursor-pointer">Delete</button>
        </td>
      </tr>
    `).join('');
  };

  // =========================================================================
  // COPY DATA & SIMPAN PROJECT BARU KE D1
  // =========================================================================
  window.copyDataForRerouteProject = async function () {
    if (!custMatchedRows.length) {
      if (typeof showToast === 'function') showToast('Tidak ada data outlet yang sesuai filter.', 'warning');
      return;
    }

    let name = (document.getElementById('rrNewProjectName')?.value || '').trim();
    if (!name) name = window.generateAutoProjectName();

    const dup = projectList.some(p => String(p.project_name || '').trim().toUpperCase() === name.toUpperCase());
    if (dup) {
      if (typeof showToast === 'function') showToast(`Nama Project "${name}" sudah ada! Gunakan nama berbeda.`, 'error');
      document.getElementById('rrNewProjectName')?.focus();
      return;
    }

    const notes = (document.getElementById('rrNewProjectNotes')?.value || '').trim();
    const filters = {};
    FILTER_DEFS.forEach(d => { filters[d.key] = [...filterSelected[d.id]]; });

    // Salin snapshot data outlet
    const copiedRows = custMatchedRows.map(r => ({
      amo: r.amo || '',
      ws_name: r.ws_name || '',
      region: r.region || '',
      city: r.city || '',
      customer: r.customer || '',
      company: r.company || '',
      address: r.address || '',
      phone: r.phone || '',
      ch: r.ch || '',
      cycle: r.cycle || '',
      kpp_status: r.kpp_status || '',
      latlong: r.latlong || '',
      leader_name: r.leader_name || '',
      sr_nik: r.sr_nik || '',
      sr_name: r.sr_name || '',
      rtw: r.rtw || ''
    }));

    const btn = document.getElementById('rrCopyCreateBtn');
    if (btn) btn.disabled = true;

    try {
      const resp = await fetch(PROJECT_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SYNC_TOKEN}`
        },
        body: JSON.stringify({
          project_name: name,
          filters,
          notes,
          rows: copiedRows,
          created_by: getCurrentUserLabel()
        })
      });
      const res = await resp.json().catch(() => ({}));
      if (!resp.ok || res.success === false) {
        throw new Error(res.message || `HTTP ${resp.status}`);
      }

      document.getElementById('rrNewProjectName').value = '';
      document.getElementById('rrNewProjectNotes').value = '';
      if (typeof showToast === 'function') showToast(`Project "${name}" (${fmtNum(copiedRows.length)} outlet) berhasil dibuat!`, 'success');
      await loadProjectList();
      if (res.id) await window.openRerouteProjectById(res.id);
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal membuat project: ' + err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  // =========================================================================
  // OPEN / EDIT / SAVE / DELETE / DOWNLOAD PROJECT
  // =========================================================================
  function showEditorView(show) {
    document.getElementById('rrHomeView')?.classList.toggle('hidden', show);
    document.getElementById('rrEditorView')?.classList.toggle('hidden', !show);
    document.getElementById('rrEditorView')?.classList.toggle('flex', show);
  }

  window.backToRerouteList = function () {
    if (isDirtyProject && !confirm('Ada perubahan yang belum disimpan. Yakin kembali ke List Project?')) return;
    activeProject = null;
    isDirtyProject = false;
    checkedRowIndices.clear();
    showEditorView(false);
    loadProjectList();
  };

  window.markRerouteDirty = function () {
    isDirtyProject = true;
    const btn = document.getElementById('rrSaveProjectBtn');
    if (btn) btn.className = 'px-3 py-1 bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-extrabold rounded-xs cursor-pointer';
  };

  function clearDirty() {
    isDirtyProject = false;
    const btn = document.getElementById('rrSaveProjectBtn');
    if (btn) btn.className = 'px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-extrabold rounded-xs cursor-pointer';
  }

  window.openRerouteProjectById = async function (id) {
    try {
      const resp = await fetch(`${PROJECT_API_URL}/${id}?_t=${Date.now()}`, { cache: 'no-store' });
      const res = await resp.json().catch(() => ({}));
      if (!resp.ok || !res.project) throw new Error(res.message || `HTTP ${resp.status}`);

      activeProject = res.project;
      checkedRowIndices.clear();
      document.getElementById('rrEditProjectName').value = activeProject.project_name || '';
      document.getElementById('rrEditProjectNotes').value = activeProject.notes || '';
      clearDirty();
      showEditorView(true);
      renderEditorTable();
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal membuka project: ' + err.message, 'error');
    }
  };

  function renderEditorTable() {
    const tbody = document.getElementById('rrEditorTableBody');
    const cntEl = document.getElementById('rrEditorRowCount');
    const chkCnt = document.getElementById('rrCheckedCount');
    if (!tbody || !activeProject) return;

    const rows = activeProject.rows || [];
    if (cntEl) cntEl.textContent = `${fmtNum(rows.length)} rows`;
    if (chkCnt) chkCnt.textContent = fmtNum(checkedRowIndices.size);

    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="${4 + EDITABLE_COLS.length}" class="py-8 text-center text-slate-400">Tidak ada baris outlet di project ini.</td></tr>`;
      return;
    }

    tbody.innerHTML = rows.map((r, idx) => `
      <tr class="hover:bg-sky-50">
        <td class="border-r border-slate-200 px-1.5 py-0.5 text-center">
          <input type="checkbox" ${checkedRowIndices.has(idx) ? 'checked' : ''}
            onchange="window.toggleRerouteRowCheck(${idx}, this.checked)" class="w-3 h-3 cursor-pointer" />
        </td>
        <td class="border-r border-slate-200 px-1.5 py-0.5 text-center font-mono text-slate-500">${idx + 1}</td>
        <td class="border-r border-slate-200 px-2 py-0.5 font-mono text-slate-700">${esc(r.customer || '')}</td>
        <td class="border-r border-slate-200 px-2 py-0.5 font-semibold text-slate-800 truncate max-w-[180px]" title="${esc(r.company || '')}">${esc(r.company || '')}</td>
        ${EDITABLE_COLS.map(c => `
          <td class="border-r border-slate-200 p-0">
            <input type="text" value="${esc(r[c.key] || '')}"
              onchange="window.updateRerouteCell(${idx}, '${c.key}', this.value)"
              class="w-full px-1.5 py-0.5 text-[10px] bg-transparent focus:bg-[#FFFBEB] focus:outline-none border-0" />
          </td>
        `).join('')}
      </tr>
    `).join('');
  }

  window.updateRerouteCell = function (rowIdx, key, val) {
    if (!activeProject || !activeProject.rows[rowIdx]) return;
    activeProject.rows[rowIdx][key] = String(val || '').trim();
    window.markRerouteDirty();
  };

  window.toggleRerouteRowCheck = function (idx, checked) {
    if (checked) checkedRowIndices.add(idx);
    else checkedRowIndices.delete(idx);
    const el = document.getElementById('rrCheckedCount');
    if (el) el.textContent = fmtNum(checkedRowIndices.size);
  };

  window.toggleAllRerouteRows = function (checked) {
    checkedRowIndices.clear();
    if (checked && activeProject) {
      activeProject.rows.forEach((_, idx) => checkedRowIndices.add(idx));
    }
    renderEditorTable();
  };

  window.applyRerouteBulkEdit = function () {
    if (!activeProject || checkedRowIndices.size === 0) {
      if (typeof showToast === 'function') showToast('Centang minimal 1 baris dulu.', 'warning');
      return;
    }
    const field = document.getElementById('rrBulkField')?.value;
    const val = (document.getElementById('rrBulkValue')?.value || '').trim();
    if (!field) return;

    checkedRowIndices.forEach(idx => {
      if (activeProject.rows[idx]) activeProject.rows[idx][field] = val;
    });
    window.markRerouteDirty();
    renderEditorTable();
    if (typeof showToast === 'function') showToast(`${checkedRowIndices.size} baris diperbarui. Klik Save Project untuk menyimpan.`, 'info');
  };

  window.removeCheckedRerouteRows = function () {
    if (!activeProject || checkedRowIndices.size === 0) return;
    if (!confirm(`Hapus ${checkedRowIndices.size} baris outlet dari project ini?`)) return;
    activeProject.rows = activeProject.rows.filter((_, idx) => !checkedRowIndices.has(idx));
    checkedRowIndices.clear();
    window.markRerouteDirty();
    renderEditorTable();
  };

  window.saveActiveRerouteProject = async function () {
    if (!activeProject) return;
    const newName = (document.getElementById('rrEditProjectName')?.value || '').trim();
    const newNotes = (document.getElementById('rrEditProjectNotes')?.value || '').trim();
    if (!newName) {
      if (typeof showToast === 'function') showToast('Nama Project wajib diisi.', 'warning');
      return;
    }

    try {
      const resp = await fetch(`${PROJECT_API_URL}/${activeProject.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SYNC_TOKEN}`
        },
        body: JSON.stringify({
          project_name: newName,
          notes: newNotes,
          rows: activeProject.rows
        })
      });
      const res = await resp.json().catch(() => ({}));
      if (!resp.ok || res.success === false) {
        throw new Error(res.message || `HTTP ${resp.status}`);
      }
      activeProject.project_name = newName;
      activeProject.notes = newNotes;
      clearDirty();
      if (typeof showToast === 'function') showToast(`Project "${newName}" berhasil disimpan ke Cloudflare D1!`, 'success');
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal menyimpan project: ' + err.message, 'error');
    }
  };

  window.deleteRerouteProjectById = async function (id, name) {
    if (!confirm(`Hapus permanen project "${name}" dari Cloudflare D1?`)) return;
    try {
      const resp = await fetch(`${PROJECT_API_URL}/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${SYNC_TOKEN}` }
      });
      const res = await resp.json().catch(() => ({}));
      if (!resp.ok || res.success === false) throw new Error(res.message || `HTTP ${resp.status}`);
      if (typeof showToast === 'function') showToast(`Project "${name}" telah dihapus.`, 'success');
      if (activeProject && activeProject.id === id) {
        activeProject = null;
        isDirtyProject = false;
        showEditorView(false);
      }
      await loadProjectList();
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal menghapus project: ' + err.message, 'error');
    }
  };

  window.deleteActiveRerouteProject = function () {
    if (!activeProject) return;
    window.deleteRerouteProjectById(activeProject.id, activeProject.project_name);
  };

  async function ensureXlsxLoaded() {
    if (typeof XLSX !== 'undefined') return true;
    if (typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }
    return typeof XLSX !== 'undefined';
  }

  function exportRowsToExcel(projectName, rows) {
    const headers = [
      'No', 'Amo', 'Ws. Name', 'Region', 'City', 'Customer', 'Company', 'Address',
      'Phone', 'Ch', 'Cycle', 'Kpp Status', 'Latlong', 'Leader Name', 'SR Nik', 'SR Name', 'RTW'
    ];
    const aoa = [headers];
    (rows || []).forEach((r, idx) => {
      aoa.push([
        idx + 1, r.amo || '', r.ws_name || '', r.region || '', r.city || '',
        r.customer || '', r.company || '', r.address || '', r.phone || '',
        r.ch || '', r.cycle || '', r.kpp_status || '', r.latlong || '',
        r.leader_name || '', r.sr_nik || '', r.sr_name || '', r.rtw || ''
      ]);
    });
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Reroute_Project');
    const safeFile = String(projectName || 'Reroute_Project').replace(/[^a-zA-Z0-9_-]/g, '_');
    XLSX.writeFile(wb, `${safeFile}.xlsx`);
  }

  window.downloadActiveRerouteExcel = async function () {
    if (!activeProject) return;
    const ok = await ensureXlsxLoaded();
    if (!ok) {
      if (typeof showToast === 'function') showToast('Library Excel (XLSX) belum tersedia.', 'warning');
      return;
    }
    exportRowsToExcel(activeProject.project_name, activeProject.rows);
  };

  window.downloadRerouteProjectById = async function (id) {
    try {
      const ok = await ensureXlsxLoaded();
      if (!ok) throw new Error('Library Excel (XLSX) belum tersedia.');
      const resp = await fetch(`${PROJECT_API_URL}/${id}?_t=${Date.now()}`, { cache: 'no-store' });
      const res = await resp.json().catch(() => ({}));
      if (!resp.ok || !res.project) throw new Error(res.message || `HTTP ${resp.status}`);
      exportRowsToExcel(res.project.project_name, res.project.rows);
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal download Excel: ' + err.message, 'error');
    }
  };

  // =========================================================================
  // LOAD DATA & BUKA TAB
  // =========================================================================
  async function loadProjectList() {
    try {
      const resp = await fetch(`${PROJECT_API_URL}?_t=${Date.now()}`, { cache: 'no-store' });
      const json = await resp.json().catch(() => ({}));
      projectList = Array.isArray(json?.projects) ? json.projects : [];
      window.renderRerouteProjectList();
    } catch (_) {
      projectList = [];
      window.renderRerouteProjectList();
    }
  }

  window.refreshRerouteModule = async function () {
    const badge = document.getElementById('rrStatusBadge');
    if (badge) badge.textContent = 'Loading...';
    try {
      const [custResp] = await Promise.all([
        fetch(`${CUST_API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        loadProjectList()
      ]);
      if (!custResp.ok) throw new Error(`HTTP ${custResp.status}`);
      const json = await custResp.json();
      custAllRows = Array.isArray(json?.rows) ? json.rows : [];
      populateFilterOptions();
      applyCopyFilter();
      if (badge) badge.textContent = `${fmtNum(custAllRows.length)} Outlet • ${projectList.length} Project`;
    } catch (err) {
      if (badge) badge.textContent = 'Gagal memuat';
      if (typeof showToast === 'function') showToast('Gagal memuat Reroute Project: ' + err.message, 'error');
    }
  };

  window.openRerouteProject = function () {
    injectSection();
    if (typeof window.closeOrgTableModule === 'function') window.closeOrgTableModule();
    if (typeof window.closeOrgChartModule === 'function') window.closeOrgChartModule();

    ['tab-database', 'tab-oplan', 'tab-mymenu-viewer', 'tab-salesdetail', 'tab-salesreport', 'tab-depstock', 'tab-distdetail', 'tab-product-mnt'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
    ['utama', 'customer', 'laporan', 'profile'].forEach(t => {
      const el = document.getElementById(`tab-${t}`);
      if (el) el.classList.add('hidden');
    });

    const sec = document.getElementById('tab-reroute');
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }

    const bc = document.getElementById('gnisBreadcrumbTitle');
    if (bc) bc.textContent = '[SMSAA002M3] Customer Data MNT. > Reroute Project.';

    showEditorView(false);
    window.refreshRerouteModule();
  };
})();