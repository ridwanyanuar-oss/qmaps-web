// =========================================================================
// QMAPS MODULE: PRODUCT MNT. (MAPPING BRAND + STATUS EDITOR)
// File: qmaps/js/product-mnt-view.js
// =========================================================================
(function () {
  window.__QMAPS_PRODUCT_MNT_LOADED__ = true;

  // Path utama (relatif dari index.html / GitHub Pages)
  const LOCAL_JSON_URL = 'data/mapping-brand.json';
  // Opsional: isi dengan URL raw GitHub jika data diambil lintas repo/domain
  const GITHUB_RAW_FALLBACK_URL = '';
  const LOCAL_DRAFT_KEY = 'qmaps_product_mnt_draft_v1';

  const DEFAULT_COLUMNS = ['Prod. Code', 'Prod. Name', 'Pack/ Box', 'Stick', 'FACTORY', 'FAM'];
  const PROD_STATUS_OPTIONS = ['Existing', 'NPL'];
  const BRAND_STATUS_OPTIONS = ['Active', 'Non Active'];

  let rows = [];
  let baseColumns = [...DEFAULT_COLUMNS];
  let isSectionMounted = false;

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

  function normalizePayload(raw) {
    let list = [];
    if (Array.isArray(raw)) {
      list = raw;
    } else if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.records)) list = raw.records;
      else if (Array.isArray(raw.data)) list = raw.data;
      else if (Array.isArray(raw.items)) list = raw.items;
      else {
        // Jika formatnya objek { "10002438A0": { brand, sticks, factory, fam }, ... }
        list = Object.entries(raw).map(([code, meta]) => ({
          'Prod. Code': code,
          'Prod. Name': meta.brand ?? meta['Prod. Name'] ?? '',
          'Pack/ Box': meta.pack_box ?? meta['Pack/ Box'] ?? '',
          'Stick': meta.sticks ?? meta.Stick ?? '',
          'FACTORY': meta.factory ?? meta.FACTORY ?? '',
          'FAM': meta.fam ?? meta.FAM ?? '',
          'Prod. Status': meta['Prod. Status'] ?? meta.prod_status ?? 'Existing',
          'Brand Status': meta['Brand Status'] ?? meta.brand_status ?? 'Active'
        }));
      }
    }

    const detectedCols = new Set();
    list.forEach(item => {
      if (item && typeof item === 'object') {
        Object.keys(item).forEach(k => {
          if (k !== 'Prod. Status' && k !== 'Brand Status') {
            detectedCols.add(k);
          }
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
      normalized['Prod. Status'] = PROD_STATUS_OPTIONS.includes(ps) ? ps : 'Existing';
      normalized['Brand Status'] = BRAND_STATUS_OPTIONS.includes(bs) ? bs : 'Active';
      return normalized;
    });
  }

  function saveDraftLocal() {
    try {
      localStorage.setItem(LOCAL_DRAFT_KEY, JSON.stringify({
        columns: baseColumns,
        rows,
        updatedAt: Date.now()
      }));
    } catch (_) {}
  }

  function updateCountLabel(shownCount) {
    const el = document.getElementById('prodMntCountLabel');
    if (el) el.textContent = `(${shownCount} / ${rows.length} rows loaded)`;
  }

  function getFilteredIndices() {
    const q = (document.getElementById('prodMntSearchInput')?.value || '').trim().toLowerCase();
    const psFilter = document.getElementById('prodMntFilterProdStatus')?.value || 'ALL';
    const bsFilter = document.getElementById('prodMntFilterBrandStatus')?.value || 'ALL';

    const indices = [];
    rows.forEach((row, idx) => {
      if (psFilter !== 'ALL' && row['Prod. Status'] !== psFilter) return;
      if (bsFilter !== 'ALL' && row['Brand Status'] !== bsFilter) return;
      if (q) {
        const hay = Object.values(row).join(' ').toLowerCase();
        if (!hay.includes(q)) return;
      }
      indices.push(idx);
    });
    return indices;
  }

  function renderTable() {
    const thead = document.getElementById('prodMntThead');
    const tbody = document.getElementById('prodMntTbody');
    if (!thead || !tbody) return;

    // Header
    const headCells = [
      '<th class="px-2 py-1.5 border border-slate-300 text-center w-10">No</th>',
      ...baseColumns.map(col => `<th class="px-2 py-1.5 border border-slate-300 text-left">${escapeHtml(col)}</th>`),
      '<th class="px-2 py-1.5 border border-slate-300 text-center w-32 bg-amber-100 text-amber-950">Prod. Status</th>',
      '<th class="px-2 py-1.5 border border-slate-300 text-center w-32 bg-emerald-100 text-emerald-950">Brand Status</th>'
    ];
    thead.innerHTML = `<tr>${headCells.join('')}</tr>`;

    const visibleIndices = getFilteredIndices();
    updateCountLabel(visibleIndices.length);

    if (visibleIndices.length === 0) {
      const totalCols = baseColumns.length + 3;
      tbody.innerHTML = `
        <tr>
          <td colspan="${totalCols}" class="py-8 text-center text-slate-400 text-[11px]">
            Belum ada data yang sesuai filter.
          </td>
        </tr>`;
      return;
    }

    const bodyHtml = visibleIndices.map((rowIdx, displayIdx) => {
      const row = rows[rowIdx];
      const dataCells = baseColumns.map(col => `
        <td class="border border-slate-200 px-1 py-0.5">
          <input
            type="text"
            value="${escapeHtml(row[col])}"
            data-row-idx="${rowIdx}"
            data-col-key="${escapeHtml(col)}"
            onchange="window.updateProductMntCell(${rowIdx}, '${escapeHtml(col).replace(/'/g, "\\'")}', this.value)"
            class="w-full min-w-[90px] px-1.5 py-0.5 text-[10.5px] bg-transparent hover:bg-sky-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-sky-400 rounded-xs" />
        </td>
      `).join('');

      const prodStatusOpts = PROD_STATUS_OPTIONS.map(opt =>
        `<option value="${opt}" ${row['Prod. Status'] === opt ? 'selected' : ''}>${opt}</option>`
      ).join('');

      const brandStatusOpts = BRAND_STATUS_OPTIONS.map(opt =>
        `<option value="${opt}" ${row['Brand Status'] === opt ? 'selected' : ''}>${opt}</option>`
      ).join('');

      const prodSelectClass = row['Prod. Status'] === 'NPL'
        ? 'bg-amber-100 text-amber-900 border-amber-300'
        : 'bg-white text-slate-800 border-slate-300';

      const brandSelectClass = row['Brand Status'] === 'Non Active'
        ? 'bg-rose-100 text-rose-800 border-rose-300'
        : 'bg-emerald-50 text-emerald-800 border-emerald-300';

      return `
        <tr class="hover:bg-slate-50">
          <td class="border border-slate-200 px-2 py-1 text-center text-slate-500 font-mono text-[10px]">${displayIdx + 1}</td>
          ${dataCells}
          <td class="border border-slate-200 px-1 py-0.5 text-center">
            <select
              onchange="window.updateProductMntCell(${rowIdx}, 'Prod. Status', this.value, true)"
              class="w-full px-1.5 py-0.5 rounded-xs border text-[10.5px] font-bold cursor-pointer focus:outline-none ${prodSelectClass}">
              ${prodStatusOpts}
            </select>
          </td>
          <td class="border border-slate-200 px-1 py-0.5 text-center">
            <select
              onchange="window.updateProductMntCell(${rowIdx}, 'Brand Status', this.value, true)"
              class="w-full px-1.5 py-0.5 rounded-xs border text-[10.5px] font-bold cursor-pointer focus:outline-none ${brandSelectClass}">
              ${brandStatusOpts}
            </select>
          </td>
        </tr>`;
    }).join('');

    tbody.innerHTML = bodyHtml;
  }

  window.updateProductMntCell = function (rowIdx, colKey, value, rerender = false) {
    if (!rows[rowIdx]) return;
    rows[rowIdx][colKey] = value;
    saveDraftLocal();
    if (rerender) renderTable();
  };

  window.addProductMntRow = function () {
    const newRow = {};
    baseColumns.forEach(col => { newRow[col] = ''; });
    newRow['Prod. Status'] = 'Existing';
    newRow['Brand Status'] = 'Active';

    // Letakkan baris baru di paling atas agar langsung terlihat & mudah diisi
    rows.unshift(newRow);
    saveDraftLocal();

    // Reset filter agar baris baru pasti tampak
    const searchEl = document.getElementById('prodMntSearchInput');
    if (searchEl) searchEl.value = '';
    const psEl = document.getElementById('prodMntFilterProdStatus');
    if (psEl) psEl.value = 'ALL';
    const bsEl = document.getElementById('prodMntFilterBrandStatus');
    if (bsEl) bsEl.value = 'ALL';

    renderTable();
    notify('Baris brand baru ditambahkan di paling atas.', 'success');

    // Fokus ke input pertama pada baris baru
    const firstInput = document.querySelector('#prodMntTbody tr:first-child input');
    if (firstInput) firstInput.focus();
  };

  window.filterProductMntRows = function () {
    renderTable();
  };

  window.exportProductMntJson = function () {
    const blob = new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mapping-brand.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify('File mapping-brand.json berhasil diunduh.', 'success');
  };

  window.loadProductMntData = async function (forceRemote = false) {
    const tbody = document.getElementById('prodMntTbody');
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="${baseColumns.length + 3}" class="py-8 text-center text-slate-500 text-[11px]">Memuat data mapping-brand.json...</td></tr>`;
    }

    if (!forceRemote) {
      try {
        const draft = JSON.parse(localStorage.getItem(LOCAL_DRAFT_KEY) || 'null');
        if (draft && Array.isArray(draft.rows) && draft.rows.length > 0) {
          baseColumns = Array.isArray(draft.columns) && draft.columns.length > 0 ? draft.columns : [...DEFAULT_COLUMNS];
          rows = draft.rows;
          renderTable();
          return;
        }
      } catch (_) {}
    }

    const candidates = [LOCAL_JSON_URL, GITHUB_RAW_FALLBACK_URL].filter(Boolean);
    for (const url of candidates) {
      try {
        const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) continue;
        const json = await res.json();
        rows = normalizePayload(json);
        saveDraftLocal();
        renderTable();
        notify(`Berhasil memuat ${rows.length} baris dari ${url}`, 'success');
        return;
      } catch (_) {}
    }

    notify('Gagal memuat qmaps/data/mapping-brand.json. Pastikan file ada & bisa diakses.', 'warning');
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

    const sectionHtml = `
      <section id="tab-product-mnt" class="hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]">
        <!-- Toolbar Atas -->
        <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2">
            <span class="text-[11px] font-extrabold text-[#2B547E]">▸ Product MNT.</span>
            <span id="prodMntCountLabel" class="text-[10px] font-semibold text-slate-600">(0 / 0 rows loaded)</span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" onclick="window.addProductMntRow()" class="px-2.5 py-1 bg-amber-400 hover:bg-amber-500 text-slate-950 text-[10px] font-extrabold rounded-xs cursor-pointer shadow-xs">
              + Add_Row
            </button>
            <button type="button" onclick="window.loadProductMntData(true)" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white text-[10px] font-bold rounded-xs cursor-pointer">
              🔄 Sync GitHub
            </button>
            <button type="button" onclick="window.exportProductMntJson()" class="px-2.5 py-1 bg-[#2B547E] hover:bg-sky-900 text-white text-[10px] font-bold rounded-xs cursor-pointer">
              💾 Export JSON
            </button>
            <button type="button" onclick="window.closeProductMntView()" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer">
              Close
            </button>
          </div>
        </div>

        <!-- Bar Filter -->
        <div class="bg-[#F1F5F9] border border-slate-300 rounded-xs p-2 grid grid-cols-1 md:grid-cols-3 gap-2 text-[10.5px] shrink-0">
          <div class="flex items-center gap-1.5">
            <label class="w-16 text-right font-semibold">Search</label>
            <input id="prodMntSearchInput" type="text" oninput="window.filterProductMntRows()" placeholder="Cari Prod. Code, Brand, FAM..." class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs focus:outline-none focus:border-sky-500" />
          </div>
          <div class="flex items-center gap-1.5">
            <label class="w-24 text-right font-semibold">Prod. Status</label>
            <select id="prodMntFilterProdStatus" onchange="window.filterProductMntRows()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold">
              <option value="ALL">ALL</option>
              <option value="Existing">Existing</option>
              <option value="NPL">NPL</option>
            </select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="w-24 text-right font-semibold">Brand Status</label>
            <select id="prodMntFilterBrandStatus" onchange="window.filterProductMntRows()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold">
              <option value="ALL">ALL</option>
              <option value="Active">Active</option>
              <option value="Non Active">Non Active</option>
            </select>
          </div>
        </div>

        <!-- Tabel Utama -->
        <div class="relative w-full flex-1 min-h-[300px] bg-white border border-slate-400 rounded-xs overflow-hidden">
          <div class="w-full h-full overflow-x-auto overflow-y-auto">
            <table class="w-full border-collapse text-[10.5px] whitespace-nowrap">
              <thead id="prodMntThead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300"></thead>
              <tbody id="prodMntTbody" class="divide-y divide-slate-200 text-slate-700"></tbody>
            </table>
          </div>
        </div>
      </section>
    `;

    mainEl.insertAdjacentHTML('beforeend', sectionHtml);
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

    await window.loadProductMntData(false);
  };
})();
