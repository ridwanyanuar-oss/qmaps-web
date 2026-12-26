// =========================================================================
// QMAPS MODULE: PRODUCT MNT. (qmaps-server REAL-TIME MULTI-USER)
// File: qmaps/js/product-mnt-view.js
// =========================================================================
(function () {
  window.__QMAPS_PRODUCT_MNT_LOADED__ = true;

  const API_BASE = '/api/product_detail';
  const SALES_API_BASE = '/api/sales_detail';
  const SALES_BATCH_LIMIT = 5000;
  const SALES_MAX_PAGES = 20; // maks 100.000 baris agar tetap ringan

  const DEFAULT_COLUMNS = ['Prod. Code', 'Prod. Name', 'Pack/ Box', 'Stick', 'FACTORY', 'FAM'];
  const PROD_STATUS_OPTIONS = ['Existing', 'NPL'];
  const BRAND_STATUS_OPTIONS = ['Active', 'Non Active'];
  const BRAND_FOCUS_OPTIONS = ['HIGH', 'MEDIUM', 'LOW'];
  const BIO_YEARS = ['2025', '2026', '2027'];

  const FOCUS_RANK = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  const PROD_STATUS_RANK = { NPL: 0, EXISTING: 1 };

  let rows = [];
  let baseColumns = [...DEFAULT_COLUMNS];
  let isSectionMounted = false;
  let editingRowIndex = null;

  // Map SUMIFS Bio dari Sales Detail View: key -> { '2025': n, '2026': n, '2027': n }
  let bioByCode = new Map();
  let bioByName = new Map();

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

  function normKey(val) {
    return String(val || '').trim().toUpperCase();
  }

  function normHeader(h) {
    return String(h || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function toNum(v) {
    if (v === undefined || v === null || v === '') return 0;
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    let s = String(v).trim().replace(/\s+/g, '');
    if (!s || s === '-') return 0;
    // Handle format Indonesia (1.234,56) vs US (1,234.56)
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma > lastDot) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (lastComma >= 0 && lastDot >= 0 && lastDot > lastComma) {
      s = s.replace(/,/g, '');
    } else if (lastComma >= 0 && lastDot < 0) {
      // Jika hanya ada koma dan diikuti 3 digit, anggap pemisah ribuan; selain itu desimal
      s = /,\d{3}$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
  }

  function fmtBio(v) {
    const n = Number(v) || 0;
    if (n === 0) return '-';
    return n.toLocaleString('id-ID', { maximumFractionDigits: 2 });
  }

  function setSyncBadge(text, cls) {
    const el = document.getElementById('prodMntSyncBadge');
    if (!el) return;
    el.textContent = text;
    el.className = `text-[9.5px] font-bold px-2 py-0.5 rounded-full border ${cls}`;
  }

  function setBioBadge(text, cls, title = '') {
    const el = document.getElementById('prodMntBioBadge');
    if (!el) return;
    el.textContent = text;
    el.title = title || text;
    el.className = `text-[9.5px] font-bold px-2 py-0.5 rounded-full border ${cls}`;
  }

  function extractYear(rawDate) {
    const s = String(rawDate || '').trim();
    if (!s) return '';
    const iso = s.match(/^(\d{4})[-/]/);
    if (iso) return iso[1];
    const dmy = s.match(/^\d{1,2}[-/]\d{1,2}[-/](\d{4})/);
    if (dmy) return dmy[1];
    const anyYear = s.match(/\b(202[0-9])\b/);
    return anyYear ? anyYear[1] : '';
  }

  function getRowBio(rowObj, year) {
    const codeKey = normKey(rowObj?.['Prod. Code']);
    if (codeKey && bioByCode.has(codeKey)) {
      return Number(bioByCode.get(codeKey)[year]) || 0;
    }
    const nameKey = normKey(rowObj?.['Prod. Name']);
    if (nameKey && bioByName.has(nameKey)) {
      return Number(bioByName.get(nameKey)[year]) || 0;
    }
    return 0;
  }

  // Ambil & agregasi SUMIFS Bio dari Sales Detail View (/api/sales_detail)
  async function loadSalesDetailBioMap() {
    bioByCode = new Map();
    bioByName = new Map();
    setBioBadge('⟳ Memuat Bio...', 'bg-sky-50 text-sky-700 border-sky-300');

    const addBio = (map, key, year, val) => {
      if (!key || !BIO_YEARS.includes(year)) return;
      if (!map.has(key)) map.set(key, { '2025': 0, '2026': 0, '2027': 0 });
      map.get(key)[year] += val;
    };

    try {
      let offset = 0;
      let page = 0;
      let hasMore = true;
      let totalAggregated = 0;
      let headers = [];
      let isObjectRows = false;
      let codeIdx = -1;
      let nameIdx = -1;
      let dateIdx = -1;
      let yearIdx = -1;
      let bioIdx = -1;
      let codeKeyName = '';
      let nameKeyName = '';
      let dateKeyName = '';
      let yearKeyName = '';
      let bioKeyName = '';

      const resolveFieldNames = (list) => {
        const find = (cands, partialFn) => {
          let found = list.find(h => cands.includes(normHeader(h)));
          if (!found && partialFn) found = list.find(h => partialFn(normHeader(h)));
          return found || '';
        };
        return {
          code: find(['PRODCODE', 'PRODUCTCODE', 'KODEPRODUK', 'CODE', 'SKU', 'ITEMCODE', 'PRODID'], k => k.includes('PRODCODE') || k.includes('SKU')),
          name: find(['PRODNAME', 'PRODUCTNAME', 'BRAND', 'BRANDNAME', 'NAMAPRODUK', 'ITEMNAME'], k => k.includes('PRODNAME') || k.includes('BRANDNAME')),
          date: find(['DATE', 'TANGGAL', 'SALESDATE', 'ORDERDATE', 'INVOICEDATE', 'TRXDATE', 'TIMESTAMP'], k => k.includes('DATE') || k.includes('TANGGAL')),
          year: find(['YEAR', 'TAHUN', 'YR', 'THN'], null),
          bio: find(['BIO', 'QTYBIO', 'BIOQTY', 'TOTALBIO', 'SUMBIO', 'NETBIO'], k => k.includes('BIO') && !k.includes('BIODATA'))
        };
      };

      while (hasMore && page < SALES_MAX_PAGES) {
        const url = `${SALES_API_BASE}?dateFrom=2025-01-01&dateTo=2027-12-31&offset=${offset}&limit=${SALES_BATCH_LIMIT}&_t=${Date.now()}`;
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) {
          setBioBadge(`! Bio HTTP ${res.status}`, 'bg-rose-50 text-rose-700 border-rose-300', `Endpoint ${SALES_API_BASE} mengembalikan HTTP ${res.status}`);
          console.warn('[PRODUCT MNT] Gagal fetch sales_detail:', res.status, url);
          return;
        }
        const json = await res.json();
        const rawList = Array.isArray(json?.rows)
          ? json.rows
          : (Array.isArray(json?.data) ? json.data : (Array.isArray(json?.records) ? json.records : []));

        if (rawList.length === 0) break;

        if (page === 0) {
          isObjectRows = !Array.isArray(rawList[0]) && typeof rawList[0] === 'object' && rawList[0] !== null;
          headers = isObjectRows
            ? Object.keys(rawList[0])
            : (Array.isArray(json?.headers) ? json.headers : []);

          const resolved = resolveFieldNames(headers);
          codeKeyName = resolved.code;
          nameKeyName = resolved.name;
          dateKeyName = resolved.date;
          yearKeyName = resolved.year;
          bioKeyName = resolved.bio;

          codeIdx = headers.indexOf(codeKeyName);
          nameIdx = headers.indexOf(nameKeyName);
          dateIdx = headers.indexOf(dateKeyName);
          yearIdx = headers.indexOf(yearKeyName);
          bioIdx = headers.indexOf(bioKeyName);

          if (!bioKeyName || (!isObjectRows && bioIdx < 0)) {
            console.warn('[PRODUCT MNT] Kolom Bio tidak ditemukan. Headers tersedia:', headers);
            setBioBadge('! Kolom Bio tdk ketemu', 'bg-amber-50 text-amber-800 border-amber-300', `Headers: ${headers.join(', ')}`);
            return;
          }
        }

        for (const r of rawList) {
          const rawYr = isObjectRows
            ? (yearKeyName ? r[yearKeyName] : '')
            : (yearIdx >= 0 ? r[yearIdx] : '');
          const rawDt = isObjectRows
            ? (dateKeyName ? r[dateKeyName] : '')
            : (dateIdx >= 0 ? r[dateIdx] : '');
          const yr = rawYr ? String(rawYr).trim().slice(0, 4) : extractYear(rawDt);
          if (!BIO_YEARS.includes(yr)) continue;

          const bioVal = toNum(isObjectRows ? r[bioKeyName] : r[bioIdx]);
          if (bioVal === 0) continue;

          const pCode = normKey(isObjectRows ? (codeKeyName ? r[codeKeyName] : '') : (codeIdx >= 0 ? r[codeIdx] : ''));
          const pName = normKey(isObjectRows ? (nameKeyName ? r[nameKeyName] : '') : (nameIdx >= 0 ? r[nameIdx] : ''));

          if (pCode) addBio(bioByCode, pCode, yr, bioVal);
          if (pName) addBio(bioByName, pName, yr, bioVal);
          totalAggregated++;
        }

        offset += rawList.length;
        page++;
        hasMore = Boolean(json?.hasMore) || (rawList.length >= SALES_BATCH_LIMIT && !('hasMore' in (json || {})));
      }

      if (totalAggregated > 0) {
        setBioBadge(`✓ Bio: ${totalAggregated.toLocaleString('id-ID')} rows`, 'bg-indigo-50 text-indigo-700 border-indigo-300', `Kolom: ${bioKeyName} | Code: ${codeKeyName || '-'} | Name: ${nameKeyName || '-'}`);
      } else {
        setBioBadge('! Bio: 0 rows cocok', 'bg-amber-50 text-amber-800 border-amber-300', `Headers: ${headers.join(', ')}`);
      }
    } catch (err) {
      console.warn('[PRODUCT MNT] Gagal memuat SUMIFS Bio dari Sales Detail View (qmaps-server):', err);
      setBioBadge('! Gagal Muat Bio', 'bg-rose-50 text-rose-700 border-rose-300', err.message);
    }
  }

  function normalizePayload(raw) {
    let list = [];
    if (Array.isArray(raw)) {
      list = raw;
    } else if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.records)) list = raw.records;
      else if (Array.isArray(raw.data)) list = raw.data;
      else if (Array.isArray(raw.items)) list = raw.items;
    }

    const reservedCols = new Set(['Prod. Status', 'Brand Status', 'Brand Focus', '2025', '2026', '2027']);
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

  // =========================================================================
  // qmaps-server API HELPERS
  // =========================================================================
  async function apiCreateProduct(rowObj) {
    setSyncBadge('⟳ Menyimpan ke qmaps-server...', 'bg-sky-50 text-sky-700 border-sky-300');
    try {
      const res = await fetch(API_BASE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rowObj)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setSyncBadge('✓ Synced qmaps-server (Real-Time)', 'bg-emerald-50 text-emerald-700 border-emerald-300');
      return true;
    } catch (err) {
      console.error('[PRODUCT MNT POST]', err);
      setSyncBadge('! Gagal Simpan qmaps-server', 'bg-rose-50 text-rose-700 border-rose-300');
      notify(`Gagal menyimpan brand baru ke qmaps-server: ${err.message}`, 'warning');
      return false;
    }
  }

  async function apiUpdateProduct(prodCode, rowObj) {
    setSyncBadge('⟳ Menyimpan ke qmaps-server...', 'bg-sky-50 text-sky-700 border-sky-300');
    try {
      const res = await fetch(`${API_BASE}/${encodeURIComponent(prodCode)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rowObj)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setSyncBadge('✓ Synced qmaps-server (Real-Time)', 'bg-emerald-50 text-emerald-700 border-emerald-300');
      return true;
    } catch (err) {
      console.error('[PRODUCT MNT PUT]', err);
      setSyncBadge('! Gagal Update qmaps-server', 'bg-rose-50 text-rose-700 border-rose-300');
      notify(`Gagal update ke qmaps-server: ${err.message}`, 'warning');
      return false;
    }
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

    // Sort: Brand Focus (HIGH -> MEDIUM -> LOW) -> Product Status (NPL dulu) -> Bio terbaru (2027 -> 2026 -> 2025 desc) -> Nama A-Z
    indices.sort((idxA, idxB) => {
      const a = rows[idxA];
      const b = rows[idxB];

      const bfA = FOCUS_RANK[normKey(a['Brand Focus'])] ?? 99;
      const bfB = FOCUS_RANK[normKey(b['Brand Focus'])] ?? 99;
      if (bfA !== bfB) return bfA - bfB;

      const psA = PROD_STATUS_RANK[normKey(a['Prod. Status'])] ?? 99;
      const psB = PROD_STATUS_RANK[normKey(b['Prod. Status'])] ?? 99;
      if (psA !== psB) return psA - psB;

      const bio2027Diff = getRowBio(b, '2027') - getRowBio(a, '2027');
      if (bio2027Diff !== 0) return bio2027Diff;

      const bio2026Diff = getRowBio(b, '2026') - getRowBio(a, '2026');
      if (bio2026Diff !== 0) return bio2026Diff;

      const bio2025Diff = getRowBio(b, '2025') - getRowBio(a, '2025');
      if (bio2025Diff !== 0) return bio2025Diff;

      return String(a['Prod. Name'] || '').localeCompare(String(b['Prod. Name'] || ''), 'id', { sensitivity: 'base' });
    });

    return indices;
  }

  // Lebar kolom ringkas berbasis persentase/px agar semua kolom termasuk 2025 | 2026 | 2027 muat di 1 layar
  function getColumnStyle(col) {
    const key = String(col || '').toLowerCase().replace(/\s+/g, '');

    if (key.includes('prod.code')) {
      return {
        thClass: 'px-1 py-1.5 border border-slate-300 text-left whitespace-normal leading-tight',
        tdClass: 'border border-slate-200 px-1 py-1 text-left text-[10px] font-mono truncate',
        tdStyle: 'width:9%;'
      };
    }
    if (key.includes('prod.name') || key.includes('brand')) {
      return {
        thClass: 'px-1.5 py-1.5 border border-slate-300 text-left whitespace-normal leading-tight',
        tdClass: 'border border-slate-200 px-1.5 py-1 text-left text-[10px] truncate',
        tdStyle: 'width:21%;'
      };
    }
    if (key.includes('pack/box') || key.includes('pack')) {
      return {
        thClass: 'px-1 py-1.5 border border-slate-300 text-center whitespace-normal leading-tight',
        tdClass: 'border border-slate-200 px-1 py-1 text-center text-[10px]',
        tdStyle: 'width:5%;'
      };
    }
    if (key === 'stick' || key.includes('sticks')) {
      return {
        thClass: 'px-1 py-1.5 border border-slate-300 text-center whitespace-normal leading-tight',
        tdClass: 'border border-slate-200 px-1 py-1 text-center text-[10px]',
        tdStyle: 'width:4.5%;'
      };
    }
    if (key === 'factory' || key === 'properfactory') {
      return {
        thClass: 'px-1 py-1.5 border border-slate-300 text-center whitespace-normal leading-tight',
        tdClass: 'border border-slate-200 px-1 py-1 text-center text-[10px] truncate',
        tdStyle: 'width:7.5%;'
      };
    }
    if (key === 'fam' || key === 'brandfam') {
      return {
        thClass: 'px-1 py-1.5 border border-slate-300 text-left whitespace-normal leading-tight',
        tdClass: 'border border-slate-200 px-1 py-1 text-left text-[10px] truncate',
        tdStyle: 'width:8.5%;'
      };
    }
    return {
      thClass: 'px-1 py-1.5 border border-slate-300 text-left whitespace-normal leading-tight',
      tdClass: 'border border-slate-200 px-1 py-1 text-left text-[10px] truncate',
      tdStyle: 'width:7%;'
    };
  }

  function renderTable() {
    const thead = document.getElementById('prodMntThead');
    const tbody = document.getElementById('prodMntTbody');
    if (!thead || !tbody) return;

    const colStyles = {};
    baseColumns.forEach(col => { colStyles[col] = getColumnStyle(col); });

    const headCells = [
      '<th style="width:3.5%;" class="px-1 py-1.5 border border-slate-300 text-center">No</th>',
      ...baseColumns.map(col => {
        const st = colStyles[col];
        return `<th style="${st.tdStyle}" class="${st.thClass}">${escapeHtml(getDisplayHeader(col))}</th>`;
      }),
      '<th style="width:8.5%;" class="px-1 py-1.5 border border-slate-300 text-center bg-amber-100 text-amber-950 whitespace-normal leading-tight">Prod. Status</th>',
      '<th style="width:9%;" class="px-1 py-1.5 border border-slate-300 text-center bg-emerald-100 text-emerald-950 whitespace-normal leading-tight">Brand Status</th>',
      '<th style="width:8%;" class="px-1 py-1.5 border border-slate-300 text-center bg-sky-100 text-sky-950 whitespace-normal leading-tight">Brand Focus</th>',
      ...BIO_YEARS.map(yr =>
        `<th style="width:5.5%;" class="px-1 py-1.5 border border-slate-300 text-right bg-indigo-100 text-indigo-950" title="SUMIFS Bio ${yr} dari Sales Detail View">${yr}</th>`
      )
    ];
    thead.innerHTML = `<tr>${headCells.join('')}</tr>`;

    const visibleIndices = getFilteredIndices();
    updateCountLabel(visibleIndices.length);

    if (visibleIndices.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${baseColumns.length + 7}" class="py-8 text-center text-slate-400 text-[11px]">Belum ada data yang sesuai filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = visibleIndices.map((rowIdx, displayIdx) => {
      const row = rows[rowIdx];
      const dataCells = baseColumns.map(col => {
        const st = colStyles[col];
        const val = row[col] ?? '';
        return `<td style="${st.tdStyle}" class="${st.tdClass}" title="${escapeHtml(val)}">${escapeHtml(val)}</td>`;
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

      const bioCells = BIO_YEARS.map(yr => {
        const val = getRowBio(row, yr);
        return `<td class="border border-slate-200 px-1 py-1 text-right text-[10px] font-mono tabular-nums truncate ${val > 0 ? 'text-slate-800 font-semibold' : 'text-slate-400'}" title="${yr}: ${fmtBio(val)}">${fmtBio(val)}</td>`;
      }).join('');

      return `
        <tr ondblclick="window.openProductMntEditModal(${rowIdx})" title="Klik 2x untuk edit baris ini" class="hover:bg-sky-50/70 cursor-pointer select-none transition-colors">
          <td class="border border-slate-200 px-1 py-1 text-center text-slate-500 font-mono text-[9.5px]">${displayIdx + 1}</td>
          ${dataCells}
          <td class="border border-slate-200 px-0.5 py-0.5 text-center" ondblclick="event.stopPropagation()">
            <select onchange="window.updateProductMntCell(${rowIdx}, 'Prod. Status', this.value, true)" class="w-full px-1 py-0.5 rounded-xs border text-[9.5px] font-bold cursor-pointer focus:outline-none ${prodSelectClass}">${prodStatusOpts}</select>
          </td>
          <td class="border border-slate-200 px-0.5 py-0.5 text-center" ondblclick="event.stopPropagation()">
            <select onchange="window.updateProductMntCell(${rowIdx}, 'Brand Status', this.value, true)" class="w-full px-1 py-0.5 rounded-xs border text-[9.5px] font-bold cursor-pointer focus:outline-none ${brandSelectClass}">${brandStatusOpts}</select>
          </td>
          <td class="border border-slate-200 px-0.5 py-0.5 text-center" ondblclick="event.stopPropagation()">
            <select onchange="window.updateProductMntCell(${rowIdx}, 'Brand Focus', this.value, true)" class="w-full px-1 py-0.5 rounded-xs border text-[9.5px] font-bold cursor-pointer focus:outline-none ${focusSelectClass}">${brandFocusOpts}</select>
          </td>
          ${bioCells}
        </tr>`;
    }).join('');
  }

  window.updateProductMntCell = async function (rowIdx, colKey, value, rerender = false) {
    if (!rows[rowIdx]) return;
    const prevValue = rows[rowIdx][colKey];
    rows[rowIdx][colKey] = value;
    if (rerender) renderTable();

    const prodCode = String(rows[rowIdx]['Prod. Code'] || '').trim();
    if (!prodCode) return;

    const ok = await apiUpdateProduct(prodCode, rows[rowIdx]);
    if (!ok) {
      rows[rowIdx][colKey] = prevValue;
      renderTable();
    } else {
      notify(`${prodCode}: ${colKey} → ${value} tersimpan di qmaps-server.`, 'success');
    }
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
              <button type="submit" id="prodMntSaveBtn" class="px-4 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] cursor-pointer shadow-xs">💾 Save</button>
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
      const isPkLocked = editingRowIndex !== null && idx === 0;
      const val = currentData ? (currentData[col] ?? '') : '';
      return `
        <div class="${isWide ? 'sm:col-span-2' : ''}">
          <label class="block text-[10.5px] font-bold text-slate-700 mb-0.5">${escapeHtml(displayLabel)}${idx === 0 || isWide ? ' <span class="text-rose-500">*</span>' : ''}</label>
          <input type="${isNum ? 'number' : 'text'}" name="${escapeHtml(col)}" data-add-col="${escapeHtml(col)}" value="${escapeHtml(val)}" ${idx === 0 || isWide ? 'required' : ''} ${isPkLocked ? 'readonly title="Prod. Code tidak dapat diubah saat edit"' : ''} placeholder="Isi ${escapeHtml(displayLabel)}..." class="w-full px-2.5 py-1.5 rounded border border-slate-300 ${isPkLocked ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-[#FFFBEB] focus:bg-white'} text-[11px] focus:outline-none focus:border-sky-500" />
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
    const firstInput = modal.querySelector('input:not([readonly])');
    if (firstInput) setTimeout(() => firstInput.focus(), 50);
  }

  window.openProductMntAddModal = () => openRowModalWithData('add', null);
  window.openProductMntEditModal = (rowIdx) => openRowModalWithData('edit', rowIdx);
  window.closeProductMntAddModal = () => {
    editingRowIndex = null;
    const modal = document.getElementById('prodMntAddModal');
    if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
  };

  window.saveProductMntRowForm = async function (event) {
    if (event) event.preventDefault();
    const form = document.getElementById('prodMntAddForm');
    const saveBtn = document.getElementById('prodMntSaveBtn');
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

    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Menyimpan...';
    }

    let ok = false;
    if (editingRowIndex !== null && rows[editingRowIndex]) {
      const targetCode = String(rows[editingRowIndex]['Prod. Code'] || prodCode).trim();
      ok = await apiUpdateProduct(targetCode, formData);
      if (ok) {
        rows[editingRowIndex] = formData;
        window.closeProductMntAddModal();
        renderTable();
        notify('Perubahan brand tersimpan permanen di qmaps-server!', 'success');
      }
    } else {
      ok = await apiCreateProduct(formData);
      if (ok) {
        rows.push(formData);
        window.closeProductMntAddModal();
        document.getElementById('prodMntSearchInput').value = '';
        document.getElementById('prodMntFilterProdStatus').value = 'ALL';
        document.getElementById('prodMntFilterBrandStatus').value = 'ALL';
        document.getElementById('prodMntFilterBrandFocus').value = 'ALL';
        renderTable();
        notify('Brand baru tersimpan permanen di qmaps-server!', 'success');
      }
    }

    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = '💾 Save';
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
      BIO_YEARS.forEach(yr => { out[yr] = getRowBio(src, yr); });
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
  // LOAD DATA LANGSUNG DARI qmaps-server (/api/product_detail + /api/sales_detail)
  // =========================================================================
  window.loadProductMntData = async function () {
    const tbody = document.getElementById('prodMntTbody');
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="${baseColumns.length + 7}" class="py-8 text-center text-slate-500 text-[11px]">Memuat data dari qmaps-server...</td></tr>`;
    }
    setSyncBadge('⟳ Memuat qmaps-server...', 'bg-sky-50 text-sky-700 border-sky-300');

    try {
      const [res] = await Promise.all([
        fetch(`${API_BASE}?t=${Date.now()}`, { cache: 'no-store' }),
        loadSalesDetailBioMap()
      ]);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      rows = normalizePayload(json);
      renderTable();
      setSyncBadge('✓ Synced qmaps-server (Real-Time)', 'bg-emerald-50 text-emerald-700 border-emerald-300');
    } catch (err) {
      console.error('[PRODUCT MNT LOAD]', err);
      setSyncBadge('! Gagal Muat qmaps-server', 'bg-rose-50 text-rose-700 border-rose-300');
      notify(`Gagal memuat data dari qmaps-server: ${err.message}`, 'warning');
      renderTable();
    }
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
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[11px] font-extrabold text-[#2B547E]">▸ Product MNT.</span>
            <span id="prodMntCountLabel" class="text-[10px] font-semibold text-slate-600">(0 / 0 rows loaded)</span>
            <span id="prodMntSyncBadge" class="text-[9.5px] font-bold px-2 py-0.5 rounded-full border bg-sky-50 text-sky-700 border-sky-300">● Connecting qmaps-server...</span>
            <span id="prodMntBioBadge" class="text-[9.5px] font-bold px-2 py-0.5 rounded-full border bg-slate-50 text-slate-600 border-slate-300">● Bio: -</span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" onclick="window.loadProductMntData()" title="Muat ulang data terbaru dari qmaps-server" class="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[10px] font-bold rounded-xs cursor-pointer">
              ⟳ Refresh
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
          * Klik 2 kali pada baris untuk mengedit data di popup form. Semua perubahan langsung tersimpan permanen ke <strong>qmaps-server</strong> dan berlaku real-time untuk semua user.
        </div>

        <div class="relative w-full flex-1 min-h-[300px] bg-white border border-slate-400 rounded-xs overflow-hidden">
          <div class="w-full h-full overflow-x-auto overflow-y-auto">
            <table class="w-full table-fixed border-collapse text-[10px]">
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