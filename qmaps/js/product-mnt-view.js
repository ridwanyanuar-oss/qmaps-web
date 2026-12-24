// =========================================================================
// QMAPS MODULE: PRODUCT MNT. (POPUP ADD/EDIT + AUTO SAVE & AUTO SYNC GITHUB)
// File: qmaps/js/product-mnt-view.js
// =========================================================================
(function () {
  window.__QMAPS_PRODUCT_MNT_LOADED__ = true;

  // Path utama (relatif dari index.html / GitHub Pages)
  const LOCAL_JSON_URL = 'data/mapping-brand.json';
  const GITHUB_RAW_FALLBACK_URL = '';
  const LOCAL_DRAFT_KEY = 'qmaps_product_mnt_draft_v1';
  const GH_CONFIG_KEY = 'qmaps_github_config';

  const DEFAULT_COLUMNS = ['Prod. Code', 'Prod. Name', 'Pack/ Box', 'Stick', 'FACTORY', 'FAM'];
  const PROD_STATUS_OPTIONS = ['Existing', 'NPL'];
  const BRAND_STATUS_OPTIONS = ['Active', 'Non Active'];
  const BRAND_FOCUS_OPTIONS = ['HIGH', 'MEDIUM', 'LOW'];

  let rows = [];
  let baseColumns = [...DEFAULT_COLUMNS];
  let isSectionMounted = false;
  let autoSyncTimer = null;
  let editingRowIndex = null;
  let hasUnsyncedChanges = false;

  function getDisplayHeader(col) {
    const key = String(col || '').trim().toUpperCase();
    if (key === 'FACTORY') return 'Proper Factory';
    if (key === 'FAM') return 'Brand Fam';
    return col;
  }

  function notify(msg, type = 'info') {
    if (typeof window.showToast === 'function') window.showToast(msg, type);
    else console.log(`[PRODUCT MNT ${type}]`, msg);
  }

  function escapeHtml(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function setSyncBadge(text, cls) {
    const el = document.getElementById('prodMntSyncBadge');
    if (!el) return;
    el.textContent = text;
    el.className = `text-[9.5px] font-bold px-2 py-0.5 rounded-full border ${cls}`;
  }

  function getGithubConfig() {
    if (window.QMAPS_GITHUB_CONFIG && window.QMAPS_GITHUB_CONFIG.token) {
      return window.QMAPS_GITHUB_CONFIG;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(GH_CONFIG_KEY) || 'null');
      if (saved && saved.owner && saved.repo && saved.token) return saved;
    } catch (_) {}
    try {
      const token = localStorage.getItem('qmaps_gh_token') || localStorage.getItem('github_token') || '';
      const owner = localStorage.getItem('qmaps_gh_owner') || '';
      const repo = localStorage.getItem('qmaps_gh_repo') || '';
      const branch = localStorage.getItem('qmaps_gh_branch') || 'main';
      if (token && owner && repo) {
        return { owner, repo, branch, token, path: 'qmaps/data/mapping-brand.json' };
      }
    } catch (_) {}
    return null;
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function saveDraftLocal(dirty = false) {
    if (dirty) hasUnsyncedChanges = true;
    try {
      localStorage.setItem(LOCAL_DRAFT_KEY, JSON.stringify({
        columns: baseColumns,
        rows,
        dirty: hasUnsyncedChanges,
        updatedAt: Date.now()
      }));
    } catch (_) {}
  }

  async function pushToGithubAuto(commitReason = 'Auto update mapping-brand.json') {
    const cfg = getGithubConfig();
    if (!cfg || !cfg.owner || !cfg.repo || !cfg.token) {
      saveDraftLocal(true);
      setSyncBadge('● Tersimpan Lokal (Klik ⚙ untuk GitHub)', 'bg-amber-50 text-amber-800 border-amber-300');
      return false;
    }

    const path = (cfg.path || 'qmaps/data/mapping-brand.json').replace(/^\/+/, '');
    const branch = cfg.branch || 'main';
    const apiUrl = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${path}`;
    const headers = {
      'Authorization': `Bearer ${cfg.token}`,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };

    try {
      setSyncBadge('⟳ Auto-Saving GitHub...', 'bg-sky-50 text-sky-700 border-sky-300');

      let sha = null;
      const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers, cache: 'no-store' });
      if (getRes.ok) {
        const meta = await getRes.json();
        sha = meta?.sha || null;
      }

      const contentStr = JSON.stringify(rows, null, 2);
      const body = {
        message: `${commitReason} (${rows.length} rows)`,
        content: utf8ToBase64(contentStr),
        branch
      };
      if (sha) body.sha = sha;

      const putRes = await fetch(apiUrl, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      if (!putRes.ok) {
        throw new Error(`HTTP ${putRes.status}`);
      }

      hasUnsyncedChanges = false;
      saveDraftLocal(false);
      setSyncBadge('✓ Synced GitHub', 'bg-emerald-50 text-emerald-700 border-emerald-300');
      notify('Perubahan otomatis tersimpan permanen ke GitHub.', 'success');
      return true;
    } catch (err) {
      console.warn('[PRODUCT MNT AUTO-SYNC]', err);
      saveDraftLocal(true);
      setSyncBadge('! Gagal Push GitHub (Draft Aman)', 'bg-rose-50 text-rose-700 border-rose-300');
      return false;
    }
  }

  function scheduleAutoSync(reason) {
    saveDraftLocal(true);
    if (autoSyncTimer) clearTimeout(autoSyncTimer);
    setSyncBadge('⟳ Menyimpan...', 'bg-sky-50 text-sky-700 border-sky-300');
    autoSyncTimer = setTimeout(() => {
      pushToGithubAuto(reason);
    }, 500);
  }

  // =========================================================================
  // MODAL SETUP SEKALI PAKAI: KONFIGURASI GITHUB AUTO-SYNC
  // =========================================================================
  function ensureGithubConfigModal() {
    if (document.getElementById('prodMntGhModal')) return;
    const html = `
      <div id="prodMntGhModal" class="hidden fixed inset-0 z-[100010] bg-slate-950/60 backdrop-blur-xs items-center justify-center p-4 font-sans">
        <div class="w-full max-w-sm rounded-xl bg-white border border-slate-300 shadow-2xl overflow-hidden text-slate-800">
          <div class="px-4 py-2.5 bg-[#24415E] text-white flex items-center justify-between">
            <span class="font-extrabold text-xs">⚙ Auto-Sync GitHub Setup</span>
            <button type="button" onclick="window.closeProductMntGhModal()" class="w-5 h-5 rounded bg-white/15 hover:bg-rose-500 text-white text-[10px] flex items-center justify-center cursor-pointer">✕</button>
          </div>
          <form onsubmit="window.saveProductMntGhConfig(event)" class="p-4 space-y-2.5 text-[11px]">
            <p class="text-[10px] text-slate-500">Isi sekali saja agar semua editan <strong>Product MNT</strong> otomatis tersimpan permanen ke GitHub.</p>
            <div>
              <label class="block font-bold mb-0.5">GitHub Owner / Username</label>
              <input id="pmGhOwner" required placeholder="contoh: ridwanyanu" class="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-[#FFFBEB] focus:bg-white focus:outline-none focus:border-sky-500" />
            </div>
            <div>
              <label class="block font-bold mb-0.5">Nama Repository</label>
              <input id="pmGhRepo" required placeholder="contoh: qmaps" class="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-[#FFFBEB] focus:bg-white focus:outline-none focus:border-sky-500" />
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block font-bold mb-0.5">Branch</label>
                <input id="pmGhBranch" value="main" class="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-[#FFFBEB] focus:bg-white focus:outline-none focus:border-sky-500" />
              </div>
              <div>
                <label class="block font-bold mb-0.5">File Path</label>
                <input id="pmGhPath" value="qmaps/data/mapping-brand.json" class="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-[#FFFBEB] focus:bg-white focus:outline-none focus:border-sky-500" />
              </div>
            </div>
            <div>
              <label class="block font-bold mb-0.5">Fine-Grained Token (Contents: R/W)</label>
              <input id="pmGhToken" type="password" required placeholder="github_pat_..." class="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-[#FFFBEB] focus:bg-white focus:outline-none focus:border-sky-500 font-mono" />
            </div>
            <div class="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
              <button type="button" onclick="window.closeProductMntGhModal()" class="px-3 py-1.5 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer">Cancel</button>
              <button type="submit" class="px-4 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer">💾 Save &amp; Sync</button>
            </div>
          </form>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', html);
  }

  window.openProductMntGhModal = function () {
    ensureGithubConfigModal();
    const cfg = getGithubConfig() || {};
    document.getElementById('pmGhOwner').value = cfg.owner || '';
    document.getElementById('pmGhRepo').value = cfg.repo || '';
    document.getElementById('pmGhBranch').value = cfg.branch || 'main';
    document.getElementById('pmGhPath').value = cfg.path || 'qmaps/data/mapping-brand.json';
    document.getElementById('pmGhToken').value = cfg.token || '';

    const modal = document.getElementById('prodMntGhModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  };

  window.closeProductMntGhModal = function () {
    const modal = document.getElementById('prodMntGhModal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  };

  window.saveProductMntGhConfig = async function (event) {
    event.preventDefault();
    const cfg = {
      owner: document.getElementById('pmGhOwner').value.trim(),
      repo: document.getElementById('pmGhRepo').value.trim(),
      branch: document.getElementById('pmGhBranch').value.trim() || 'main',
      path: document.getElementById('pmGhPath').value.trim() || 'qmaps/data/mapping-brand.json',
      token: document.getElementById('pmGhToken').value.trim()
    };
    localStorage.setItem(GH_CONFIG_KEY, JSON.stringify(cfg));
    window.closeProductMntGhModal();
    await pushToGithubAuto('Auto-sync mapping-brand.json setelah setup');
  };

  function normalizePayload(raw) {
    let list = [];
    if (Array.isArray(raw)) {
      list = raw;
    } else if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.records)) list = raw.records;
      else if (Array.isArray(raw.data)) list = raw.data;
      else if (Array.isArray(raw.items)) list = raw.items;
      else {
        list = Object.entries(raw).map(([code, meta]) => ({
          'Prod. Code': code,
          'Prod. Name': meta.brand ?? meta['Prod. Name'] ?? '',
          'Pack/ Box': meta.pack_box ?? meta['Pack/ Box'] ?? '',
          'Stick': meta.sticks ?? meta.Stick ?? '',
          'FACTORY': meta.factory ?? meta.FACTORY ?? '',
          'FAM': meta.fam ?? meta.FAM ?? '',
          'Prod. Status': meta['Prod. Status'] ?? meta.prod_status ?? 'Existing',
          'Brand Status': meta['Brand Status'] ?? meta.brand_status ?? 'Active',
          'Brand Focus': meta['Brand Focus'] ?? meta.brand_focus ?? 'MEDIUM'
        }));
      }
    }

    const reservedCols = new Set(['Prod. Status', 'Brand Status', 'Brand Focus']);
    const detectedCols = new Set();
    list.forEach(item => {
      if (item && typeof item === 'object') {
        Object.keys(item).forEach(k => {
          if (!reservedCols.has(k)) detectedCols.add(k);
        });
      }
    });

    baseColumns = detectedCols.size > 0 ? Array.from(detectedCols) : [...DEFAULT_COLUMNS];

    return list.map(item => {
      const normalized = {};
      baseColumns.forEach(col => {
        normalized[col] = item?.[col] ?? '';
      });
      const ps = item?.['Prod. Status'] ?? 'Existing';
      const bs = item?.['Brand Status'] ?? 'Active';
      const bf = String(item?.['Brand Focus'] ?? 'MEDIUM').trim().toUpperCase();
      normalized['Prod. Status'] = PROD_STATUS_OPTIONS.includes(ps) ? ps : 'Existing';
      normalized['Brand Status'] = BRAND_STATUS_OPTIONS.includes(bs) ? bs : 'Active';
      normalized['Brand Focus'] = BRAND_FOCUS_OPTIONS.includes(bf) ? bf : 'MEDIUM';
      return normalized;
    });
  }

  function updateCountLabel(shownCount) {
    const el = document.getElementById('prodMntCountLabel');
    if (el) el.textContent = `(${shownCount} / ${rows.length} rows loaded)`;
  }

  function getFilteredIndices() {
    const q = (document.getElementById('prodMntSearchInput')?.value || '').trim().toLowerCase();
    const psFilter = document.getElementById('prodMntFilterProdStatus')?.value || 'ALL';
    const bsFilter = document.getElementById('prodMntFilterBrandStatus')?.value || 'ALL';
    const bfFilter = document.getElementById('prodMntFilterBrandFocus')?.value || 'ALL';

    const indices = [];
    rows.forEach((row, idx) => {
      if (psFilter !== 'ALL' && row['Prod. Status'] !== psFilter) return;
      if (bsFilter !== 'ALL' && row['Brand Status'] !== bsFilter) return;
      if (bfFilter !== 'ALL' && row['Brand Focus'] !== bfFilter) return;
      if (q) {
        const hay = Object.values(row).join(' ').toLowerCase();
        if (!hay.includes(q)) return;
      }
      indices.push(idx);
    });
    return indices;
  }

  function getColumnStyle(col) {
    const key = String(col || '').toLowerCase().replace(/\s+/g, '');

    if (key.includes('prod.name') || key.includes('brand')) {
      const maxLen = Math.max(24, ...rows.map(r => String(r[col] ?? '').trim().length));
      const px = Math.min(460, Math.max(220, maxLen * 7.2 + 24));
      return {
        thClass: 'px-2 py-1.5 border border-slate-300 text-left',
        tdClass: 'border border-slate-200 px-2 py-1 text-left text-[10.5px]',
        tdStyle: `width:${Math.round(px)}px; min-width:${Math.round(px)}px;`
      };
    }
    if (key.includes('pack/box') || key.includes('pack')) {
      return {
        thClass: 'px-1.5 py-1.5 border border-slate-300 text-center w-[72px]',
        tdClass: 'border border-slate-200 px-1.5 py-1 text-center text-[10.5px]',
        tdStyle: 'width:72px; min-width:68px; max-width:78px;'
      };
    }
    if (key === 'stick' || key.includes('sticks')) {
      return {
        thClass: 'px-1.5 py-1.5 border border-slate-300 text-center w-[54px]',
        tdClass: 'border border-slate-200 px-1.5 py-1 text-center text-[10.5px]',
        tdStyle: 'width:54px; min-width:50px; max-width:60px;'
      };
    }
    if (key === 'factory' || key === 'properfactory') {
      return {
        thClass: 'px-1.5 py-1.5 border border-slate-300 text-center w-[104px]',
        tdClass: 'border border-slate-200 px-1.5 py-1 text-center text-[10.5px]',
        tdStyle: 'width:104px; min-width:96px; max-width:112px;'
      };
    }
    if (key === 'fam' || key === 'brandfam') {
      return {
        thClass: 'px-1.5 py-1.5 border border-slate-300 text-left w-[112px]',
        tdClass: 'border border-slate-200 px-1.5 py-1 text-left text-[10.5px]',
        tdStyle: 'width:112px; min-width:104px; max-width:124px;'
      };
    }
    if (key.includes('prod.code')) {
      return {
        thClass: 'px-2 py-1.5 border border-slate-300 text-left w-[110px]',
        tdClass: 'border border-slate-200 px-2 py-1 text-left text-[10.5px] font-mono',
        tdStyle: 'width:110px; min-width:104px; max-width:116px;'
      };
    }
    return {
      thClass: 'px-2 py-1.5 border border-slate-300 text-left',
      tdClass: 'border border-slate-200 px-2 py-1 text-left text-[10.5px]',
      tdStyle: 'min-width:90px;'
    };
  }

  function renderTable() {
    const thead = document.getElementById('prodMntThead');
    const tbody = document.getElementById('prodMntTbody');
    if (!thead || !tbody) return;

    const colStyles = {};
    baseColumns.forEach(col => { colStyles[col] = getColumnStyle(col); });

    const headCells = [
      '<th class="px-1.5 py-1.5 border border-slate-300 text-center w-10">No</th>',
      ...baseColumns.map(col => {
        const st = colStyles[col];
        return `<th style="${st.tdStyle}" class="${st.thClass}">${escapeHtml(getDisplayHeader(col))}</th>`;
      }),
      '<th class="px-2 py-1.5 border border-slate-300 text-center w-[108px] bg-amber-100 text-amber-950">Prod. Status</th>',
      '<th class="px-2 py-1.5 border border-slate-300 text-center w-[112px] bg-emerald-100 text-emerald-950">Brand Status</th>',
      '<th class="px-2 py-1.5 border border-slate-300 text-center w-[104px] bg-sky-100 text-sky-950">Brand Focus</th>'
    ];
    thead.innerHTML = `<tr>${headCells.join('')}</tr>`;

    const visibleIndices = getFilteredIndices();
    updateCountLabel(visibleIndices.length);

    if (visibleIndices.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${baseColumns.length + 4}" class="py-8 text-center text-slate-400 text-[11px]">Belum ada data yang sesuai filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = visibleIndices.map((rowIdx, displayIdx) => {
      const row = rows[rowIdx];
      const dataCells = baseColumns.map(col => {
        const st = colStyles[col];
        return `<td style="${st.tdStyle}" class="${st.tdClass}">${escapeHtml(row[col])}</td>`;
      }).join('');

      const prodStatusOpts = PROD_STATUS_OPTIONS.map(opt =>
        `<option value="${opt}" ${row['Prod. Status'] === opt ? 'selected' : ''}>${opt}</option>`
      ).join('');
      const brandStatusOpts = BRAND_STATUS_OPTIONS.map(opt =>
        `<option value="${opt}" ${row['Brand Status'] === opt ? 'selected' : ''}>${opt}</option>`
      ).join('');
      const brandFocusOpts = BRAND_FOCUS_OPTIONS.map(opt =>
        `<option value="${opt}" ${row['Brand Focus'] === opt ? 'selected' : ''}>${opt}</option>`
      ).join('');

      const prodSelectClass = row['Prod. Status'] === 'NPL'
        ? 'bg-amber-100 text-amber-900 border-amber-300'
        : 'bg-white text-slate-800 border-slate-300';
      const brandSelectClass = row['Brand Status'] === 'Non Active'
        ? 'bg-rose-100 text-rose-800 border-rose-300'
        : 'bg-emerald-50 text-emerald-800 border-emerald-300';
      const focusSelectClass = row['Brand Focus'] === 'HIGH'
        ? 'bg-rose-100 text-rose-800 border-rose-300'
        : row['Brand Focus'] === 'LOW'
          ? 'bg-slate-100 text-slate-700 border-slate-300'
          : 'bg-amber-50 text-amber-800 border-amber-300';

      return `
        <tr ondblclick="window.openProductMntEditModal(${rowIdx})" title="Klik 2x untuk edit baris ini" class="hover:bg-sky-50/70 cursor-pointer select-none transition-colors">
          <td class="border border-slate-200 px-1.5 py-1 text-center text-slate-500 font-mono text-[10px]">${displayIdx + 1}</td>
          ${dataCells}
          <td class="border border-slate-200 px-1 py-0.5 text-center w-[108px]" ondblclick="event.stopPropagation()">
            <select onchange="window.updateProductMntCell(${rowIdx}, 'Prod. Status', this.value, true)" class="w-full px-1.5 py-0.5 rounded-xs border text-[10.5px] font-bold cursor-pointer focus:outline-none ${prodSelectClass}">${prodStatusOpts}</select>
          </td>
          <td class="border border-slate-200 px-1 py-0.5 text-center w-[112px]" ondblclick="event.stopPropagation()">
            <select onchange="window.updateProductMntCell(${rowIdx}, 'Brand Status', this.value, true)" class="w-full px-1.5 py-0.5 rounded-xs border text-[10.5px] font-bold cursor-pointer focus:outline-none ${brandSelectClass}">${brandStatusOpts}</select>
          </td>
          <td class="border border-slate-200 px-1 py-0.5 text-center w-[104px]" ondblclick="event.stopPropagation()">
            <select onchange="window.updateProductMntCell(${rowIdx}, 'Brand Focus', this.value, true)" class="w-full px-1.5 py-0.5 rounded-xs border text-[10.5px] font-bold cursor-pointer focus:outline-none ${focusSelectClass}">${brandFocusOpts}</select>
          </td>
        </tr>`;
    }).join('');
  }

  window.updateProductMntCell = function (rowIdx, colKey, value, rerender = false) {
    if (!rows[rowIdx]) return;
    rows[rowIdx][colKey] = value;
    if (rerender) renderTable();
    scheduleAutoSync(`Update ${colKey} pada ${rows[rowIdx]['Prod. Code'] || 'brand'}`);
  };

  // =========================================================================
  // POPUP FORM ADD_ROW & EDIT ROW
  // =========================================================================
  function ensureRowModal() {
    if (document.getElementById('prodMntAddModal')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="prodMntAddModal" class="hidden fixed inset-0 z-[100000] bg-slate-950/60 backdrop-blur-xs items-center justify-center p-4 font-sans">
        <div class="w-full max-w-md rounded-xl bg-white border border-slate-300 shadow-2xl overflow-hidden text-slate-800">
          <div class="px-4 py-2.5 bg-[#24415E] text-white flex items-center justify-between">
            <div class="flex items-center gap-1.5 font-extrabold text-xs">
              <span id="prodMntModalIcon">➕</span>
              <span id="prodMntModalTitle">Add New Brand — Product MNT.</span>
            </div>
            <button type="button" onclick="window.closeProductMntAddModal()" class="w-5 h-5 rounded bg-white/15 hover:bg-rose-500 text-white text-[10px] flex items-center justify-center cursor-pointer">✕</button>
          </div>
          <form id="prodMntAddForm" onsubmit="window.saveProductMntRowForm(event)" class="p-4 space-y-2.5 text-xs">
            <div id="prodMntAddFieldsWrap" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"></div>
            <div class="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
              <button type="button" onclick="window.closeProductMntAddModal()" class="px-3 py-1.5 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] cursor-pointer">Cancel</button>
              <button type="submit" class="px-4 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] cursor-pointer shadow-xs">💾 Save</button>
            </div>
          </form>
        </div>
      </div>
    `);
  }

  function openRowModalWithData(mode, rowIdx = null) {
    ensureRowModal();
    editingRowIndex = (mode === 'edit' && rowIdx !== null && rows[rowIdx]) ? rowIdx : null;
    const currentData = editingRowIndex !== null ? rows[editingRowIndex] : null;

    document.getElementById('prodMntModalTitle').textContent =
      editingRowIndex !== null ? 'Edit Brand — Product MNT.' : 'Add New Brand — Product MNT.';
    document.getElementById('prodMntModalIcon').textContent = editingRowIndex !== null ? '✏️' : '➕';

    const wrap = document.getElementById('prodMntAddFieldsWrap');
    const dynamicInputs = baseColumns.map((col, idx) => {
      const displayLabel = getDisplayHeader(col);
      const isWide = col.toLowerCase().includes('name') || col.toLowerCase().includes('brand');
      const isNum = col.toLowerCase().includes('pack') || col.toLowerCase().includes('stick');
      const val = currentData ? (currentData[col] ?? '') : '';
      return `
        <div class="${isWide ? 'sm:col-span-2' : ''}">
          <label class="block text-[10.5px] font-bold text-slate-700 mb-0.5">${escapeHtml(displayLabel)}${idx === 0 || isWide ? ' <span class="text-rose-500">*</span>' : ''}</label>
          <input type="${isNum ? 'number' : 'text'}" name="${escapeHtml(col)}" data-add-col="${escapeHtml(col)}" value="${escapeHtml(val)}" ${idx === 0 || isWide ? 'required' : ''} placeholder="Isi ${escapeHtml(displayLabel)}..." class="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-[#FFFBEB] text-[11px] focus:outline-none focus:border-sky-500 focus:bg-white" />
        </div>`;
    }).join('');

    const curProdStatus = currentData ? (currentData['Prod. Status'] ?? 'Existing') : 'Existing';
    const curBrandStatus = currentData ? (currentData['Brand Status'] ?? 'Active') : 'Active';
    const curBrandFocus = currentData ? (currentData['Brand Focus'] ?? 'MEDIUM') : 'MEDIUM';

    wrap.innerHTML = dynamicInputs + `
      <div>
        <label class="block text-[10.5px] font-bold text-slate-700 mb-0.5">Prod. Status</label>
        <select name="Prod. Status" data-add-col="Prod. Status" class="w-full px-2 py-1.5 rounded border border-amber-300 bg-amber-50 text-[11px] font-bold text-amber-900">
          ${PROD_STATUS_OPTIONS.map(opt => `<option value="${opt}" ${curProdStatus === opt ? 'selected' : ''}>${opt}</option>`).join('')}
        </select>
      </div>
      <div>
        <label class="block text-[10.5px] font-bold text-slate-700 mb-0.5">Brand Status</label>
        <select name="Brand Status" data-add-col="Brand Status" class="w-full px-2 py-1.5 rounded border border-emerald-300 bg-emerald-50 text-[11px] font-bold text-emerald-900">
          ${BRAND_STATUS_OPTIONS.map(opt => `<option value="${opt}" ${curBrandStatus === opt ? 'selected' : ''}>${opt}</option>`).join('')}
        </select>
      </div>
      <div class="sm:col-span-2">
        <label class="block text-[10.5px] font-bold text-slate-700 mb-0.5">Brand Focus</label>
        <select name="Brand Focus" data-add-col="Brand Focus" class="w-full px-2 py-1.5 rounded border border-sky-300 bg-sky-50 text-[11px] font-bold text-sky-900">
          ${BRAND_FOCUS_OPTIONS.map(opt => `<option value="${opt}" ${curBrandFocus === opt ? 'selected' : ''}>${opt}</option>`).join('')}
        </select>
      </div>`;

    const modal = document.getElementById('prodMntAddModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    const firstInput = modal.querySelector('input');
    if (firstInput) setTimeout(() => firstInput.focus(), 50);
  }

  window.openProductMntAddModal = () => openRowModalWithData('add', null);
  window.openProductMntEditModal = (rowIdx) => openRowModalWithData('edit', rowIdx);
  window.closeProductMntAddModal = () => {
    editingRowIndex = null;
    const modal = document.getElementById('prodMntAddModal');
    if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
  };

  window.saveProductMntRowForm = function (event) {
    if (event) event.preventDefault();
    const form = document.getElementById('prodMntAddForm');
    if (!form) return;

    const formData = {};
    form.querySelectorAll('[data-add-col]').forEach(el => {
      formData[el.getAttribute('data-add-col')] = String(el.value ?? '').trim();
    });

    const prodCode = formData['Prod. Code'] || '';
    const isDuplicate = rows.some((r, idx) => {
      if (editingRowIndex !== null && idx === editingRowIndex) return false;
      return prodCode && String(r['Prod. Code'] || '').trim().toUpperCase() === prodCode.toUpperCase();
    });
    if (isDuplicate) {
      notify(`Prod. Code "${prodCode}" sudah ada di tabel.`, 'warning');
      return;
    }

    if (editingRowIndex !== null && rows[editingRowIndex]) {
      rows[editingRowIndex] = formData;
      window.closeProductMntAddModal();
      renderTable();
      scheduleAutoSync(`Edit brand ${prodCode || formData['Prod. Name'] || ''}`);
      notify('Perubahan brand berhasil disimpan!', 'success');
    } else {
      rows.unshift(formData);
      window.closeProductMntAddModal();
      document.getElementById('prodMntSearchInput').value = '';
      document.getElementById('prodMntFilterProdStatus').value = 'ALL';
      document.getElementById('prodMntFilterBrandStatus').value = 'ALL';
      document.getElementById('prodMntFilterBrandFocus').value = 'ALL';
      renderTable();
      scheduleAutoSync(`Add brand ${prodCode || formData['Prod. Name'] || 'baru'}`);
      notify('Brand baru berhasil disimpan!', 'success');
    }
  };

  window.addProductMntRow = window.openProductMntAddModal;
  window.saveProductMntAddRow = window.saveProductMntRowForm;
  window.filterProductMntRows = renderTable;

  // =========================================================================
  // EXPORT KE EXCEL (.xlsx)
  // =========================================================================
  function ensureXlsxLibrary() {
    if (window.XLSX && window.XLSX.utils) return Promise.resolve(true);
    return new Promise((resolve) => {
      const existing = document.querySelector('script[data-qmaps-xlsx="1"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(!!window.XLSX));
        existing.addEventListener('error', () => resolve(false));
        return;
      }
      const s = document.createElement('script');
      s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
      s.dataset.qmapsXlsx = '1';
      s.onload = () => resolve(!!window.XLSX);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  window.exportProductMntExcel = async function () {
    const visibleIndices = getFilteredIndices();
    const exportRows = visibleIndices.map((rowIdx, i) => {
      const src = rows[rowIdx];
      const out = { No: i + 1 };
      baseColumns.forEach(col => { out[getDisplayHeader(col)] = src[col] ?? ''; });
      out['Prod. Status'] = src['Prod. Status'] ?? 'Existing';
      out['Brand Status'] = src['Brand Status'] ?? 'Active';
      out['Brand Focus'] = src['Brand Focus'] ?? 'MEDIUM';
      return out;
    });
    if (exportRows.length === 0) {
      notify('Tidak ada data untuk diunduh ke Excel.', 'warning');
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const hasXlsx = await ensureXlsxLibrary();
    if (hasXlsx && window.XLSX) {
      const ws = window.XLSX.utils.json_to_sheet(exportRows);
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, ws, 'Product MNT');
      window.XLSX.writeFile(wb, `Product_MNT_${today}.xlsx`);
      notify(`File Product_MNT_${today}.xlsx berhasil diunduh.`, 'success');
      return;
    }

    const headers = Object.keys(exportRows[0]);
    const csvLines = [
      headers.map(h => `"${String(h).replace(/"/g, '""')}"`).join(','),
      ...exportRows.map(r => headers.map(h => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Product_MNT_${today}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // =========================================================================
  // LOAD DATA: PRIORITASKAN DRAFT LOKAL YANG BELUM TERSYNC AGAR TIDAK HILANG
  // =========================================================================
  window.loadProductMntData = async function () {
    const tbody = document.getElementById('prodMntTbody');
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="${baseColumns.length + 4}" class="py-8 text-center text-slate-500 text-[11px]">Memuat data...</td></tr>`;
    }

    const ghCfg = getGithubConfig();
    let localDraft = null;
    try {
      const parsed = JSON.parse(localStorage.getItem(LOCAL_DRAFT_KEY) || 'null');
      if (parsed && Array.isArray(parsed.rows) && parsed.rows.length > 0) localDraft = parsed;
    } catch (_) {}

    // Jika ada editan lokal yang belum sempat ter-push ke GitHub, pertahankan & langsung auto-push
    if (localDraft && localDraft.dirty) {
      baseColumns = Array.isArray(localDraft.columns) && localDraft.columns.length > 0 ? localDraft.columns : [...DEFAULT_COLUMNS];
      rows = localDraft.rows;
      hasUnsyncedChanges = true;
      renderTable();
      if (ghCfg) {
        await pushToGithubAuto('Auto-sync draft lokal mapping-brand.json');
      } else {
        setSyncBadge('● Tersimpan Lokal (Klik ⚙ untuk GitHub)', 'bg-amber-50 text-amber-800 border-amber-300');
      }
      return;
    }

    // Jika tidak ada draft tertunda, ambil data terbaru dari GitHub
    const candidates = [LOCAL_JSON_URL, GITHUB_RAW_FALLBACK_URL].filter(Boolean);
    for (const url of candidates) {
      try {
        const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) continue;
        const json = await res.json();
        rows = normalizePayload(json);
        hasUnsyncedChanges = false;
        saveDraftLocal(false);
        renderTable();
        setSyncBadge(
          ghCfg ? '✓ Auto-Synced GitHub' : '● Ready (Klik ⚙ untuk Auto-GitHub)',
          ghCfg ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'bg-amber-50 text-amber-800 border-amber-300'
        );
        return;
      } catch (_) {}
    }

    if (localDraft) {
      baseColumns = Array.isArray(localDraft.columns) && localDraft.columns.length > 0 ? localDraft.columns : [...DEFAULT_COLUMNS];
      rows = localDraft.rows;
      renderTable();
      setSyncBadge('● Offline Draft', 'bg-amber-50 text-amber-800 border-amber-300');
      return;
    }

    setSyncBadge('! Gagal Muat Data', 'bg-rose-50 text-rose-700 border-rose-300');
    notify('Gagal memuat qmaps/data/mapping-brand.json.', 'warning');
    renderTable();
  };

  window.closeProductMntView = function () {
    const sec = document.getElementById('tab-product-mnt');
    if (sec) {
      sec.classList.add('hidden');
      sec.classList.remove('flex');
    }
    if (typeof window.switchTab === 'function') window.switchTab('utama');
  };

  function ensureSectionDom() {
    if (isSectionMounted && document.getElementById('tab-product-mnt')) return;
    const mainEl = document.querySelector('#appShell main');
    if (!mainEl) return;

    mainEl.insertAdjacentHTML('beforeend', `
      <section id="tab-product-mnt" class="hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]">
        <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2">
            <span class="text-[11px] font-extrabold text-[#2B547E]">▸ Product MNT.</span>
            <span id="prodMntCountLabel" class="text-[10px] font-semibold text-slate-600">(0 / 0 rows loaded)</span>
            <span id="prodMntSyncBadge" class="text-[9.5px] font-bold px-2 py-0.5 rounded-full border bg-amber-50 text-amber-800 border-amber-300">● Ready</span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" onclick="window.openProductMntGhModal()" title="Pengaturan Auto-Sync GitHub (Sekali saja)" class="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[10px] font-bold rounded-xs cursor-pointer">
              ⚙
            </button>
            <button type="button" onclick="window.openProductMntAddModal()" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
              + Add_Row
            </button>
            <button type="button" onclick="window.exportProductMntExcel()" class="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-bold rounded-xs cursor-pointer">
              Excel
            </button>
            <button type="button" onclick="window.closeProductMntView()" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer">
              Close
            </button>
          </div>
        </div>

        <div class="bg-[#F1F5F9] border border-slate-300 rounded-xs p-2 grid grid-cols-1 md:grid-cols-4 gap-2 text-[10.5px] shrink-0">
          <div class="flex items-center gap-1.5">
            <label class="w-14 text-right font-semibold">Search</label>
            <input id="prodMntSearchInput" type="text" oninput="window.filterProductMntRows()" placeholder="Cari Prod. Code, Brand, Brand Fam..." class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs focus:outline-none focus:border-sky-500" />
          </div>
          <div class="flex items-center gap-1.5">
            <label class="w-20 text-right font-semibold">Prod. Status</label>
            <select id="prodMntFilterProdStatus" onchange="window.filterProductMntRows()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold">
              <option value="ALL">ALL</option>
              <option value="Existing">Existing</option>
              <option value="NPL">NPL</option>
            </select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="w-22 text-right font-semibold">Brand Status</label>
            <select id="prodMntFilterBrandStatus" onchange="window.filterProductMntRows()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold">
              <option value="ALL">ALL</option>
              <option value="Active">Active</option>
              <option value="Non Active">Non Active</option>
            </select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="w-20 text-right font-semibold">Brand Focus</label>
            <select id="prodMntFilterBrandFocus" onchange="window.filterProductMntRows()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold">
              <option value="ALL">ALL</option>
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="LOW">LOW</option>
            </select>
          </div>
        </div>

        <div class="text-[10px] text-slate-500 px-1 shrink-0">
          * Klik 2 kali pada baris untuk mengedit data di popup form. Dropdown <strong>Prod. Status</strong>, <strong>Brand Status</strong> &amp; <strong>Brand Focus</strong> otomatis tersimpan.
        </div>

        <div class="relative w-full flex-1 min-h-[300px] bg-white border border-slate-400 rounded-xs overflow-hidden">
          <div class="w-full h-full overflow-x-auto overflow-y-auto">
            <table class="border-collapse text-[10.5px] whitespace-nowrap min-w-full">
              <thead id="prodMntThead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300"></thead>
              <tbody id="prodMntTbody" class="divide-y divide-slate-200 text-slate-700"></tbody>
            </table>
          </div>
        </div>
      </section>
    `);
    isSectionMounted = true;
  }

  window.mountProductMntView = async function () {
    ensureSectionDom();
    const mainEl = document.querySelector('#appShell main');
    if (mainEl) {
      mainEl.classList.remove('overflow-y-auto');
      mainEl.classList.add('overflow-hidden');
    }
    const sec = document.getElementById('tab-product-mnt');
    if (sec) {
      sec.classList.remove('hidden');
      sec.classList.add('flex');
    }
    if (typeof window.setSafeText === 'function') {
      window.setSafeText('gnisBreadcrumbTitle', '[RMUM20105A] Dep. Sales MNT. > Product MNT');
    }
    await window.loadProductMntData();
  };
})();