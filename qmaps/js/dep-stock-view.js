// =========================================================================
// QMAPS MODULE: DEP. SALES MNT. -> DEP. STOCK STATUS (COMPLETE + MUTATION FILTER)
// File: qmaps/js/dep-stock-view.js
// Data Source: qmaps/data/dep_stock.json & qmaps/data/sales_YYYY-MM.json
// =========================================================================
(function () {
  window.__QMAPS_DEP_STOCK_VIEW_LOADED__ = true;

  const ROW_HEIGHT_PX = 30;

  const dsState = {
    rawRecords: [],
    allAccessibleEnriched: [],
    filteredRecords: [],
    runRateMap: {},          // Key: "WH||BRAND" -> { avgBioPerWd, avgPackPerWd, mtdBio, elapsedWd }
    runRatePeriodLabel: '-',
    intelligence: null,
    hasQueried: false,
    isAssistantOpen: false,
    vScrollRaf: null,
    lastVRange: { start: -1, end: -1, total: -1 },
    multiFilters: {
      wh: new Set(),
      brand: new Set(),
      pc: new Set(), // '2026', '2027'
      mutation: ''   // '', 'HAS_MUTATION', 'IN', 'OUT', 'NONE'
    },
    optionsCache: {
      wh: [],
      brand: [],
      pc: ['2026', '2027']
    }
  };

  const DEFAULT_HEADERS = [
    'Wh',
    'Stock Date',
    'Brand',
    'Stock Pack PC 2026',
    'Stock Pack PC 2027',
    'Total Stock Pack',
    'Bio PC 2026',
    'Bio PC 2027',
    'Total Bio'
  ];

  const SALES_FALLBACK_HEADERS = [
    'Ws. Name', 'CH', 'Region', 'Sales Date', 'Customer Code',
    'Customer Name', 'Brand', 'Sales Qty.', 'Sales Price', 'Bio',
    'FACTORY', 'FAM'
  ];

  // =========================================================================
  // 1. HELPER NORMALISASI FIELD, URUTAN WAREHOUSE BAKU & ANGKA
  // =========================================================================
  function getFieldLoose(obj, candidates, fallback = '') {
    if (!obj || typeof obj !== 'object') return fallback;
    for (let i = 0; i < candidates.length; i++) {
      const k = candidates[i];
      if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
    }
    const normTargets = candidates.map(c => c.toLowerCase().replace(/[^a-z0-9]/g, ''));
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const nk = keys[i].toLowerCase().replace(/[^a-z0-9]/g, '');
      if (normTargets.includes(nk) && obj[keys[i]] !== undefined && obj[keys[i]] !== null && obj[keys[i]] !== '') {
        return obj[keys[i]];
      }
    }
    return fallback;
  }

  function normalizeWhKey(whRaw) {
    return String(whRaw || '')
      .toUpperCase()
      .replace(/^AMO[\s_-]+/i, '')
      .replace(/[_\s-]+WH$/i, '')
      .replace(/[^A-Z0-9]/g, '')
      .trim();
  }

  function isExcludedKaWarehouse(whRaw) {
    const norm = normalizeWhKey(whRaw);
    return norm === 'KA' || norm === 'KAWH';
  }

  // Urutan Wajib Warehouse: 1. Banjarmasin_WH -> 2. Batulicin_WH -> 3. Hulu Sungai_WH -> 4. KA_WH
  function getWarehouseSortRank(whRaw) {
    const norm = normalizeWhKey(whRaw);
    if (norm.includes('BANJARMASIN')) return 1;
    if (norm.includes('BATULICIN')) return 2;
    if (norm.includes('HULUSUNGAI')) return 3;
    if (norm === 'KA' || norm.startsWith('KA')) return 4;
    return 99;
  }

  function compareWarehousesByPriority(whA, whB) {
    const rA = getWarehouseSortRank(whA);
    const rB = getWarehouseSortRank(whB);
    if (rA !== rB) return rA - rB;
    return String(whA || '').localeCompare(String(whB || ''));
  }

  function normalizeBrandKey(brdRaw) {
    return String(brdRaw || '')
      .toUpperCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseNumericSafe(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    const str = String(val ?? '').trim();
    if (!str) return 0;
    const cleaned = /,\d{1,4}$/.test(str) && !str.includes('.')
      ? str.replace(',', '.')
      : str.replace(/,/g, '');
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : 0;
  }

  function formatDateDisplay(raw) {
    if (raw && typeof raw === 'object') {
      raw = getFieldLoose(raw, ['Stock Date', 'stock_date', 'Date'], '');
    }
    const s = String(raw || '').trim();
    if (!s) return '-';
    const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      return `${isoMatch[3].padStart(2, '0')}/${isoMatch[2].padStart(2, '0')}/${isoMatch[1]}`;
    }
    return s;
  }

  function normalizeStockRow(raw, headersRef = DEFAULT_HEADERS) {
    if (!raw) return null;
    let src = raw;
    if (Array.isArray(raw)) {
      src = {};
      for (let i = 0; i < headersRef.length; i++) {
        src[headersRef[i]] = raw[i];
      }
    }

    const whVal = String(getFieldLoose(src, ['Wh', 'Ws. Name', 'Warehouse', 'WH'], '-')).trim();
    const dtVal = getFieldLoose(src, ['Stock Date', 'Date', 'Sales Date'], '-');
    const brdVal = String(getFieldLoose(src, ['Brand', 'SKU', 'Product'], '-')).trim();

    const p26 = parseNumericSafe(getFieldLoose(src, ['Stock Pack PC 2026', 'Pack PC 2026'], 0));
    const p27 = parseNumericSafe(getFieldLoose(src, ['Stock Pack PC 2027', 'Pack PC 2027'], 0));
    const rawTotPack = parseNumericSafe(getFieldLoose(src, ['Total Stock Pack', 'Total Pack'], 0));
    const totPack = rawTotPack > 0 ? rawTotPack : (p26 + p27);

    const b26 = parseNumericSafe(getFieldLoose(src, ['Bio PC 2026'], 0));
    const b27 = parseNumericSafe(getFieldLoose(src, ['Bio PC 2027'], 0));
    const rawTotBio = parseNumericSafe(getFieldLoose(src, ['Total Bio', 'Total_Bio', 'Bio'], 0));
    const totBio = rawTotBio > 0 ? rawTotBio : (b26 + b27);

    return {
      'Wh': whVal,
      'Stock Date': dtVal,
      'Brand': brdVal,
      'Stock Pack PC 2026': p26,
      'Stock Pack PC 2027': p27,
      'Total Stock Pack': totPack,
      'Bio PC 2026': b26,
      'Bio PC 2027': b27,
      'Total Bio': totBio
    };
  }

  // =========================================================================
  // 2. ROLE-BASED ACCESS CONTROL (WH LOCK) & WORKING DAY HELPER
  // =========================================================================
  function getUserWarehouseAccess() {
    const u = (typeof state !== 'undefined' && state.currentUser) ? state.currentUser : {};
    const pos = String(u.position || '').toUpperCase().trim();
    const isTopMgr = ['AREA MANAGER', 'CHIEF ADMIN', 'FMS'].includes(pos);
    const assignedWh = String(u.wh || '').trim();
    return {
      isTopMgr,
      assignedWh: assignedWh && assignedWh !== '-' ? assignedWh : '',
      position: pos
    };
  }

  function countWorkingDaysMonToSat(year, month1Based, upToDay = null) {
    const daysInMonth = new Date(year, month1Based, 0).getDate();
    const limitDay = upToDay !== null ? Math.min(daysInMonth, Math.max(1, upToDay)) : daysInMonth;
    let wdCount = 0;
    for (let d = 1; d <= limitDay; d++) {
      const dow = new Date(year, month1Based - 1, d).getDay();
      if (dow !== 0) wdCount++;
    }
    return { wdCount, daysInMonth };
  }

  // =========================================================================
  // 3. DEFINISI KOLOM SUPER-RAPAT (FIT-IN-FRAME + RECOMMENDATION MUTATION WRAP)
  // =========================================================================
  const ALL_STOCK_COLUMNS = [
    { key: 'Wh', label: 'Wh', width: '94px', align: 'left', type: 'text', pcTag: 'BASE' },
    { key: 'Stock Date', label: 'Stock Date', width: '66px', align: 'center', type: 'date', pcTag: 'BASE' },
    { key: 'Brand', label: 'Brand', width: '142px', align: 'left', type: 'text', pcTag: 'BASE' },
    { key: 'Stock Pack PC 2026', label: 'Pack PC 2026', width: '66px', align: 'right', type: 'int', pcTag: '2026' },
    { key: 'Stock Pack PC 2027', label: 'Pack PC 2027', width: '66px', align: 'right', type: 'int', pcTag: '2027' },
    { key: 'Total Stock Pack', label: 'Total Pack', width: '66px', align: 'right', type: 'int', pcTag: 'TOTAL' },
    { key: 'Bio PC 2026', label: 'Bio PC 2026', width: '58px', align: 'right', type: 'bio', pcTag: '2026' },
    { key: 'Bio PC 2027', label: 'Bio PC 2027', width: '58px', align: 'right', type: 'bio', pcTag: '2027' },
    { key: 'Total Bio', label: 'Total Bio', width: '58px', align: 'right', type: 'bio', pcTag: 'TOTAL' },
    { key: '_avgBioWd', label: 'Avg Bio/WD', width: '60px', align: 'right', type: 'bio', pcTag: 'BASE' },
    { key: '_coverWd', label: 'Stock Cover (WD)', width: '94px', align: 'center', type: 'cover', pcTag: 'BASE' },
    { key: '_mutationPlan', label: 'Recommendation Mutation', width: '152px', align: 'left', type: 'mutation', wrap: true, pcTag: 'BASE' }
  ];

  function getActiveColumns() {
    const selPc = dsState.multiFilters.pc;
    const has2026 = selPc.has('2026');
    const has2027 = selPc.has('2027');

    if (has2026 && !has2027) {
      return ALL_STOCK_COLUMNS.filter(c => c.pcTag === 'BASE' || c.pcTag === '2026');
    }
    if (has2027 && !has2026) {
      return ALL_STOCK_COLUMNS.filter(c => c.pcTag === 'BASE' || c.pcTag === '2027');
    }
    return ALL_STOCK_COLUMNS;
  }

  // Urutan Brand dari Fast Moving -> Slow Moving untuk Filter Dropdown
  function sortBrandsByFastMoving(brandList) {
    const brandBioRate = {};
    const brandPackRate = {};
    const brandStockBio = {};

    Object.keys(dsState.runRateMap || {}).forEach(k => {
      const [whKey, brdKey] = k.split('||');
      if (!brdKey || isExcludedKaWarehouse(whKey)) return;
      const rr = dsState.runRateMap[k] || {};
      brandBioRate[brdKey] = (brandBioRate[brdKey] || 0) + (Number(rr.avgBioPerWd) || 0);
      brandPackRate[brdKey] = (brandPackRate[brdKey] || 0) + (Number(rr.avgPackPerWd) || 0);
    });

    (dsState.rawRecords || []).forEach(r => {
      if (isExcludedKaWarehouse(r['Wh'])) return;
      const brdKey = normalizeBrandKey(r['Brand']);
      brandStockBio[brdKey] = (brandStockBio[brdKey] || 0) + (Number(r['Total Bio']) || 0);
    });

    return [...brandList].sort((a, b) => {
      const kA = normalizeBrandKey(a);
      const kB = normalizeBrandKey(b);
      const bioDiff = (brandBioRate[kB] || 0) - (brandBioRate[kA] || 0);
      if (Math.abs(bioDiff) > 0.0001) return bioDiff;

      const packDiff = (brandPackRate[kB] || 0) - (brandPackRate[kA] || 0);
      if (Math.abs(packDiff) > 0.01) return packDiff;

      const stkDiff = (brandStockBio[kB] || 0) - (brandStockBio[kA] || 0);
      if (Math.abs(stkDiff) > 0.01) return stkDiff;

      return String(a).localeCompare(String(b));
    });
  }

  // Enrich & Urutkan Tabel:
  // 1. Warehouse: Banjarmasin_WH -> Batulicin_WH -> Hulu Sungai_WH -> KA_WH
  // 2. Product: Fast Moving (Avg Bio/WD tertinggi) -> Slow Moving (terendah)
  function enrichAndSortStockRecords(records) {
    const selPc = dsState.multiFilters.pc;
    const only2026 = selPc.has('2026') && !selPc.has('2027');
    const only2027 = selPc.has('2027') && !selPc.has('2026');

    const enriched = records.map(r => {
      const whKey = normalizeWhKey(r['Wh']);
      const brdKey = normalizeBrandKey(r['Brand']);
      const rr = dsState.runRateMap[`${whKey}||${brdKey}`] || { avgBioPerWd: 0, avgPackPerWd: 0 };

      const b26 = Number(r['Bio PC 2026']) || 0;
      const b27 = Number(r['Bio PC 2027']) || 0;
      const totBio = (Number(r['Total Bio']) || 0) > 0 ? Number(r['Total Bio']) : (b26 + b27);

      const p26 = Number(r['Stock Pack PC 2026']) || 0;
      const p27 = Number(r['Stock Pack PC 2027']) || 0;
      const totPack = (Number(r['Total Stock Pack']) || 0) > 0 ? Number(r['Total Stock Pack']) : (p26 + p27);

      const activeBio = only2026 ? b26 : (only2027 ? b27 : totBio);
      const activePack = only2026 ? p26 : (only2027 ? p27 : totPack);
      const packPerBioRatio = activeBio > 0 ? (activePack / activeBio) : 500;

      const avgBioWd = rr.avgBioPerWd || 0;
      const avgPackWd = rr.avgPackPerWd || 0;
      const coverDays = avgBioWd > 0 ? (activeBio / avgBioWd) : (activeBio > 0 ? 999 : 0);

      let riskStatus = 'SAFE';
      if (activeBio <= 0) riskStatus = 'EMPTY';
      else if (avgBioWd <= 0) riskStatus = 'NO SALES';
      else if (coverDays <= 3) riskStatus = 'CRITICAL';
      else if (coverDays <= 7) riskStatus = 'LOW';
      else if (coverDays >= 18) riskStatus = 'OVERSTOCK';

      return {
        ...r,
        'Total Bio': totBio,
        'Total Stock Pack': totPack,
        _activeBio: activeBio,
        _activePack: activePack,
        _packPerBioRatio: packPerBioRatio,
        _avgBioWd: avgBioWd,
        _avgPackWd: avgPackWd,
        _coverDays: coverDays,
        _riskStatus: riskStatus,
        _mutationEntries: []
      };
    });

    enriched.sort((a, b) => {
      const whDiff = compareWarehousesByPriority(a['Wh'], b['Wh']);
      if (whDiff !== 0) return whDiff;

      if (Math.abs(b._avgBioWd - a._avgBioWd) > 0.0001) {
        return b._avgBioWd - a._avgBioWd;
      }
      if (Math.abs(b._avgPackWd - a._avgPackWd) > 0.01) {
        return b._avgPackWd - a._avgPackWd;
      }
      return b._activeBio - a._activeBio;
    });

    return enriched;
  }

  function formatCoverBadgeHtml(row) {
    const st = row._riskStatus;
    const d = row._coverDays;
    if (st === 'EMPTY') {
      return `<span class="px-1 py-0.5 rounded-xs bg-rose-100 text-rose-700 border border-rose-300 font-extrabold text-[8.5px]">0,0 WD (HABIS)</span>`;
    }
    if (st === 'CRITICAL') {
      return `<span class="px-1 py-0.5 rounded-xs bg-rose-600 text-white font-extrabold text-[8.5px]">${d.toFixed(1).replace('.', ',')} WD (CRIT)</span>`;
    }
    if (st === 'LOW') {
      return `<span class="px-1 py-0.5 rounded-xs bg-amber-100 text-amber-800 border border-amber-400 font-extrabold text-[8.5px]">${d.toFixed(1).replace('.', ',')} WD (LOW)</span>`;
    }
    if (st === 'NO SALES') {
      return `<span class="px-1 py-0.5 rounded-xs bg-slate-100 text-slate-600 border border-slate-300 font-semibold text-[8.5px]">No Sales</span>`;
    }
    if (st === 'OVERSTOCK') {
      const disp = d > 99 ? '>99 WD' : `${d.toFixed(1).replace('.', ',')} WD`;
      return `<span class="px-1 py-0.5 rounded-xs bg-indigo-50 text-indigo-700 border border-indigo-300 font-bold text-[8.5px]">${disp} (OVER)</span>`;
    }
    const disp = d > 99 ? '>99 WD' : `${d.toFixed(1).replace('.', ',')} WD`;
    return `<span class="px-1 py-0.5 rounded-xs bg-emerald-50 text-emerald-700 border border-emerald-300 font-bold text-[8.5px]">${disp} (SAFE)</span>`;
  }

  function formatMutationPlainText(row) {
    if (isExcludedKaWarehouse(row['Wh'])) return '-';
    const entries = row._mutationEntries || [];
    if (entries.length === 0) return '-';
    return entries.map(e => {
      const sign = e.dir === 'OUT' ? '-' : '+';
      const prep = e.dir === 'OUT' ? 'to' : 'from';
      return `${sign}${e.bio.toFixed(2).replace('.', ',')} Bio ${prep} ${e.targetWh}`;
    }).join(' | ');
  }

  function formatMutationBadgeHtml(row) {
    if (isExcludedKaWarehouse(row['Wh'])) {
      return `<span class="text-slate-400 text-[9px]">-</span>`;
    }
    const entries = row._mutationEntries || [];
    if (entries.length === 0) {
      return `<span class="text-slate-400 text-[9px]">-</span>`;
    }
    return entries.map(e => {
      if (e.dir === 'OUT') {
        return `<div class="text-[8.5px] leading-tight font-extrabold text-amber-800">-${e.bio.toFixed(2).replace('.', ',')} Bio to <span class="underline">${e.targetWh}</span></div>`;
      }
      return `<div class="text-[8.5px] leading-tight font-extrabold text-emerald-700">+${e.bio.toFixed(2).replace('.', ',')} Bio from <span class="underline">${e.targetWh}</span></div>`;
    }).join('');
  }

  function formatCellDisplay(col, row) {
    if (col.type === 'cover') return formatCoverBadgeHtml(row);
    if (col.type === 'mutation') return formatMutationBadgeHtml(row);
    const raw = row[col.key];
    if (col.type === 'date') return formatDateDisplay(raw);
    if (col.type === 'int') {
      const n = Number(raw) || 0;
      return Math.round(n).toLocaleString('id-ID');
    }
    if (col.type === 'bio') {
      const n = Number(raw) || 0;
      return n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    return raw !== undefined && raw !== null && raw !== '' ? String(raw) : '-';
  }

  // =========================================================================
  // 4. ENGINE ANALISIS MUTASI STOK ANTAR-WH & FOKUS SALESMAN / FIFO (NON-KA_WH)
  // =========================================================================
  function computeStockIntelligence(allRows, filteredRows) {
    const validAllRows = (allRows && allRows.length > 0 ? allRows : filteredRows)
      .filter(r => !isExcludedKaWarehouse(r['Wh']));
    const validFilteredRows = (filteredRows || [])
      .filter(r => !isExcludedKaWarehouse(r['Wh']));

    const byBrand = {};
    validAllRows.forEach(r => {
      const bKey = normalizeBrandKey(r['Brand']);
      if (!byBrand[bKey]) byBrand[bKey] = [];
      byBrand[bKey].push(r);
    });

    const mutations = [];
    const rowMutationMap = {};
    const pushRowMut = (whRaw, brandRaw, entry) => {
      const k = `${normalizeWhKey(whRaw)}||${normalizeBrandKey(brandRaw)}`;
      if (!rowMutationMap[k]) rowMutationMap[k] = [];
      rowMutationMap[k].push(entry);
    };

    Object.keys(byBrand).forEach(bKey => {
      const items = byBrand[bKey];
      const deficits = items
        .filter(x => x._avgBioWd > 0 && x._coverDays <= 7)
        .map(x => {
          const targetBio = x._avgBioWd * 10;
          const neededBio = Math.max(0.05, targetBio - x._activeBio);
          return { row: x, neededBio };
        })
        .sort((a, b) => a.row._coverDays - b.row._coverDays);

      const donors = items
        .filter(x => (x._avgBioWd > 0 && x._coverDays > 14) || (x._avgBioWd <= 0 && x._activeBio >= 0.5))
        .map(x => {
          const safeKeepBio = x._avgBioWd > 0 ? (x._avgBioWd * 11) : 0;
          const excessBio = Math.max(0, x._activeBio - safeKeepBio);
          return { row: x, excessBio };
        })
        .filter(d => d.excessBio >= 0.05)
        .sort((a, b) => b.excessBio - a.excessBio);

      deficits.forEach(def => {
        if (def.neededBio <= 0.01) return;
        for (let i = 0; i < donors.length; i++) {
          const don = donors[i];
          if (don.excessBio <= 0.05) continue;
          if (normalizeWhKey(don.row['Wh']) === normalizeWhKey(def.row['Wh'])) continue;

          const transferBio = Math.min(def.neededBio, don.excessBio);
          if (transferBio < 0.05) continue;

          const estPack = Math.round(transferBio * (don.row._packPerBioRatio || 500));
          mutations.push({
            brand: def.row['Brand'],
            fromWh: don.row['Wh'],
            fromCover: don.row._avgBioWd > 0 ? `${don.row._coverDays.toFixed(1)} WD` : 'Idle Stock',
            toWh: def.row['Wh'],
            toCover: `${def.row._coverDays.toFixed(1)} WD`,
            toStatus: def.row._riskStatus,
            transferBio,
            transferPack: estPack,
            urgencyScore: (10 - Math.min(10, def.row._coverDays)) * (def.row._avgBioWd || 0.1)
          });

          pushRowMut(don.row['Wh'], def.row['Brand'], {
            dir: 'OUT',
            bio: transferBio,
            pack: estPack,
            targetWh: def.row['Wh']
          });
          pushRowMut(def.row['Wh'], def.row['Brand'], {
            dir: 'IN',
            bio: transferBio,
            pack: estPack,
            targetWh: don.row['Wh']
          });

          don.excessBio -= transferBio;
          def.neededBio -= transferBio;
          if (def.neededBio <= 0.05) break;
        }
      });
    });

    mutations.sort((a, b) => b.urgencyScore - a.urgencyScore);

    [allRows, filteredRows].forEach(arr => {
      if (!Array.isArray(arr)) return;
      arr.forEach(r => {
        if (isExcludedKaWarehouse(r['Wh'])) {
          r._mutationEntries = [];
        } else {
          const k = `${normalizeWhKey(r['Wh'])}||${normalizeBrandKey(r['Brand'])}`;
          r._mutationEntries = rowMutationMap[k] || [];
        }
      });
    });

    const slowFifoAlerts = validFilteredRows
      .filter(r => r._activeBio > 0 && (r._avgBioWd <= 0 || r._coverDays >= 18))
      .map(r => {
        const isZeroSell = r._avgBioWd <= 0;
        const actionTag = isZeroSell
          ? 'ZERO SELL-OUT • Fokus Penjualan Salesman & FIFO'
          : `OVERSTOCK (${r._coverDays.toFixed(0)} WD) • Percepat Sell-Out & FIFO`;
        const severityScore = isZeroSell ? (r._activeBio * 100) : (r._activeBio * (r._coverDays / 10));
        return {
          wh: r['Wh'],
          brand: r['Brand'],
          activeBio: r._activeBio,
          activePack: r._activePack,
          avgBioWd: r._avgBioWd,
          coverDays: r._coverDays,
          isZeroSell,
          actionTag,
          severityScore
        };
      })
      .sort((a, b) => {
        const whDiff = compareWarehousesByPriority(a.wh, b.wh);
        if (whDiff !== 0) return whDiff;
        return b.severityScore - a.severityScore;
      });

    return { mutations, slowFifoAlerts };
  }

  // Helper Filter Recommendation Mutation
  function matchesMutationFilter(row) {
    const mode = dsState.multiFilters.mutation || '';
    if (!mode) return true;
    const entries = isExcludedKaWarehouse(row['Wh']) ? [] : (row._mutationEntries || []);
    if (mode === 'HAS_MUTATION') return entries.length > 0;
    if (mode === 'IN') return entries.some(e => e.dir === 'IN');
    if (mode === 'OUT') return entries.some(e => e.dir === 'OUT');
    if (mode === 'NONE') return entries.length === 0;
    return true;
  }

  function applyAllFiltersAndRefreshView() {
    const access = getUserWarehouseAccess();
    const selWh = dsState.multiFilters.wh;
    const selBrand = dsState.multiFilters.brand;

    const baseEnriched = enrichAndSortStockRecords(dsState.rawRecords.filter(r => {
      const rowWh = String(r['Wh'] || '').trim();
      if (!access.isTopMgr && access.assignedWh && normalizeWhKey(rowWh) !== normalizeWhKey(access.assignedWh)) {
        return false;
      }
      return true;
    }));

    // Hitung intelligence lintas WH dulu agar status +/- mutasi terpasang pada setiap baris
    computeStockIntelligence(baseEnriched, baseEnriched);

    const matched = baseEnriched.filter(r => {
      const rowWh = String(r['Wh'] || '').trim();
      if (selWh.size > 0 && !selWh.has(rowWh)) return false;
      if (selBrand.size > 0 && !selBrand.has(String(r['Brand'] || '').trim())) return false;
      if (!matchesMutationFilter(r)) return false;
      return true;
    });

    dsState.allAccessibleEnriched = baseEnriched;
    dsState.filteredRecords = matched;
    dsState.intelligence = computeStockIntelligence(baseEnriched, matched);
  }

  // =========================================================================
  // 5. INJECT FOLDER MENU "Dep. Sales MNT." -> "Dep. Stock Status" (TREE)
  // =========================================================================
  function replaceExactTextNode(rootEl, targetRegex, replacementText) {
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      if (targetRegex.test(node.nodeValue.trim())) {
        node.nodeValue = node.nodeValue.replace(targetRegex, replacementText);
        return true;
      }
    }
    return false;
  }

  function injectDepSalesSidebarMenu() {
    if (document.getElementById('qmapsMenuDepSalesWrap')) return true;

    const searchRoot = document.getElementById('leftSidebarSelectPanel') || document.getElementById('appShell') || document.body;
    const allNodes = Array.from(searchRoot.querySelectorAll('*'));

    const custFolderTextEl = allNodes.find(el => {
      if (el.children.length > 0) return false;
      return /^Customer\s*Data\s*MNT\.$/i.test((el.textContent || '').trim());
    });

    if (!custFolderTextEl) return false;

    const customerDataLi = custFolderTextEl.closest('li');
    if (!customerDataLi || !customerDataLi.parentElement) return false;

    const clonedFolderLi = customerDataLi.cloneNode(true);
    clonedFolderLi.id = 'qmapsMenuDepSalesWrap';

    const headerRow = clonedFolderLi.firstElementChild;
    const subUl = clonedFolderLi.querySelector('ul');
    if (headerRow && subUl) {
      subUl.id = 'qmapsDepSalesSubList';
      subUl.classList.remove('hidden');

      const iconSpan = headerRow.querySelector('[id]');
      if (iconSpan) {
        iconSpan.id = 'qmapsDepSalesIcon';
        iconSpan.textContent = '−';
      }
      headerRow.setAttribute('onclick', "toggleSidebarMenuGroup('qmapsDepSalesSubList', 'qmapsDepSalesIcon', this)");
      replaceExactTextNode(headerRow, /Customer\s*Data\s*MNT\./i, 'Dep. Sales MNT.');
    }

    if (subUl) {
      while (subUl.children.length > 1) {
        subUl.removeChild(subUl.lastElementChild);
      }
      const leafBtn = subUl.querySelector('[data-sidebar-leaf], button, a') || subUl.firstElementChild;
      if (leafBtn) {
        leafBtn.id = 'qmapsSubMenuDepStockBtn';
        leafBtn.setAttribute('data-sidebar-leaf', 'dep-stock');
        leafBtn.classList.remove('is-active', 'bg-sky-100', 'text-[#0284C7]');
        leafBtn.setAttribute('onclick', 'selectSidebarLeaf(this); openDepStockStatusView();');
        replaceExactTextNode(leafBtn, /Cust\s*Detail\s*Inquiry/i, 'Dep. Stock Status');
      }
    }

    customerDataLi.insertAdjacentElement('afterend', clonedFolderLi);
    return true;
  }

  function startSidebarMenuWatcher() {
    if (injectDepSalesSidebarMenu()) return;

    const observer = new MutationObserver(() => {
      if (injectDepSalesSidebarMenu()) {
        observer.disconnect();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    let attempts = 0;
    const pollTimer = setInterval(() => {
      attempts += 1;
      if (injectDepSalesSidebarMenu() || attempts >= 35) {
        clearInterval(pollTimer);
        observer.disconnect();
      }
    }, 300);
  }

  // =========================================================================
  // 6. KOMPONEN MULTI-SELECT CHECKLIST DROPDOWN (WH, BRAND, PITA CUKAI / PC)
  // =========================================================================
  function buildMultiSelectHtml(filterKey, label, isHighlight = false) {
    const bgCls = isHighlight ? 'bg-[#FFF9DB] border-amber-400 font-bold' : 'bg-white border-slate-300';
    return `
      <div class="flex items-center gap-1.5 relative" data-ds-ms-wrap="${filterKey}">
        <label class="w-20 text-right font-semibold text-slate-700 shrink-0 truncate" title="${label}">${label}</label>
        <div class="relative w-full min-w-0">
          <button type="button" id="dsMsBtn_${filterKey}" onclick="toggleDsMultiDropdown('${filterKey}', event)"
            class="w-full px-2 py-1 ${bgCls} border rounded-xs text-left text-slate-800 flex items-center justify-between gap-1 cursor-pointer truncate">
            <span id="dsMsLabel_${filterKey}" class="truncate">ALL</span>
            <span id="dsMsArrow_${filterKey}" class="text-[8px] text-slate-500 shrink-0">▾</span>
          </button>

          <div id="dsMsPanel_${filterKey}" onclick="event.stopPropagation()"
            class="hidden absolute left-0 mt-0.5 w-60 max-h-64 bg-white border border-slate-400 rounded-xs shadow-xl z-50 flex-col overflow-hidden text-[10px]">
            <div class="p-1.5 bg-[#E9EEF4] border-b border-slate-300 space-y-1">
              <input type="text" id="dsMsSearch_${filterKey}" oninput="renderDsMultiOptions('${filterKey}')"
                placeholder="Cari ${label}..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px] focus:outline-none focus:border-blue-500" />
              <div class="flex items-center justify-between gap-1 text-[9.5px] font-bold">
                <button type="button" onclick="selectAllDsMulti('${filterKey}', true)" class="px-1.5 py-0.5 bg-[#3A5F85] text-white rounded-xs cursor-pointer">Select All</button>
                <button type="button" onclick="selectAllDsMulti('${filterKey}', false)" class="px-1.5 py-0.5 bg-white border border-slate-300 text-slate-700 rounded-xs cursor-pointer">Clear (ALL)</button>
              </div>
            </div>
            <div id="dsMsList_${filterKey}" class="flex-1 overflow-y-auto p-1 space-y-0.5 max-h-44"></div>
          </div>
        </div>
      </div>
    `;
  }

  function applyRoleWarehouseLockUi() {
    const access = getUserWarehouseAccess();
    const whBtn = document.getElementById('dsMsBtn_wh');
    const whLbl = document.getElementById('dsMsLabel_wh');
    const whArrow = document.getElementById('dsMsArrow_wh');

    if (!access.isTopMgr && access.assignedWh) {
      dsState.multiFilters.wh.clear();
      dsState.multiFilters.wh.add(access.assignedWh);
      if (whBtn) {
        whBtn.disabled = true;
        whBtn.className = 'w-full px-2 py-1 bg-slate-200 border border-slate-300 rounded-xs text-left text-slate-700 font-extrabold flex items-center justify-between gap-1 cursor-not-allowed truncate';
        whBtn.title = `Terkunci otomatis sesuai gudang penugasan (${access.position}: ${access.assignedWh})`;
      }
      if (whLbl) whLbl.textContent = `🔒 ${access.assignedWh}`;
      if (whArrow) whArrow.textContent = '';
    } else {
      if (whBtn) {
        whBtn.disabled = false;
        whBtn.className = 'w-full px-2 py-1 bg-[#FFF9DB] border border-amber-400 font-bold rounded-xs text-left text-slate-800 flex items-center justify-between gap-1 cursor-pointer truncate';
        whBtn.title = '';
      }
      if (whArrow) whArrow.textContent = '▾';
      updateDsMultiButtonLabel('wh');
    }
  }

  window.toggleDsMultiDropdown = function (filterKey, e) {
    if (e) e.stopPropagation();
    if (filterKey === 'wh') {
      const access = getUserWarehouseAccess();
      if (!access.isTopMgr && access.assignedWh) return;
    }

    const targetPanel = document.getElementById(`dsMsPanel_${filterKey}`);
    const willOpen = targetPanel && targetPanel.classList.contains('hidden');

    document.querySelectorAll('[id^="dsMsPanel_"]').forEach(p => {
      p.classList.add('hidden');
      p.classList.remove('flex');
    });

    if (willOpen && targetPanel) {
      targetPanel.classList.remove('hidden');
      targetPanel.classList.add('flex');
      window.renderDsMultiOptions(filterKey);
      setTimeout(() => document.getElementById(`dsMsSearch_${filterKey}`)?.focus(), 40);
    }
  };

  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-ds-ms-wrap]')) {
      document.querySelectorAll('[id^="dsMsPanel_"]').forEach(p => {
        p.classList.add('hidden');
        p.classList.remove('flex');
      });
    }
  });

  function updateDsMultiButtonLabel(filterKey) {
    const lblEl = document.getElementById(`dsMsLabel_${filterKey}`);
    if (!lblEl) return;
    const selected = Array.from(dsState.multiFilters[filterKey] || []);
    if (selected.length === 0) {
      lblEl.textContent = 'ALL';
    } else if (selected.length === 1) {
      lblEl.textContent = filterKey === 'pc' ? `PC ${selected[0]}` : selected[0];
    } else {
      lblEl.textContent = filterKey === 'pc'
        ? 'ALL (PC 2026 & 2027)'
        : `${selected.length} dipilih (${selected[0]}...)`;
    }
  }

  window.toggleDsMultiOption = function (filterKey, val, checked) {
    const set = dsState.multiFilters[filterKey];
    if (!set) return;
    if (checked) set.add(val);
    else set.delete(val);
    updateDsMultiButtonLabel(filterKey);

    if (filterKey === 'pc' && dsState.hasQueried) {
      applyAllFiltersAndRefreshView();
      renderDepStockTableHeader();
      renderVirtualTableWindow(true);
      updateSummaryBadge();
    }
  };

  window.selectAllDsMulti = function (filterKey, selectAll) {
    if (filterKey === 'wh') {
      const access = getUserWarehouseAccess();
      if (!access.isTopMgr && access.assignedWh) return;
    }
    const set = dsState.multiFilters[filterKey];
    if (!set) return;
    set.clear();
    if (selectAll) {
      (dsState.optionsCache[filterKey] || []).forEach(v => set.add(v));
    }
    updateDsMultiButtonLabel(filterKey);
    window.renderDsMultiOptions(filterKey);

    if (filterKey === 'pc' && dsState.hasQueried) {
      applyAllFiltersAndRefreshView();
      renderDepStockTableHeader();
      renderVirtualTableWindow(true);
      updateSummaryBadge();
    }
  };

  window.onDsMutationFilterChanged = function (val) {
    dsState.multiFilters.mutation = String(val || '').trim();
    if (dsState.hasQueried) {
      applyAllFiltersAndRefreshView();
      setStockAssistantPlayEnabled(dsState.filteredRecords.length > 0);
      const scrollWrap = document.getElementById('dsTableScrollWrap');
      if (scrollWrap) scrollWrap.scrollTop = 0;
      renderVirtualTableWindow(true);
      updateSummaryBadge();
    }
  };

  window.renderDsMultiOptions = function (filterKey) {
    const listEl = document.getElementById(`dsMsList_${filterKey}`);
    if (!listEl) return;
    const q = (document.getElementById(`dsMsSearch_${filterKey}`)?.value || '').trim().toLowerCase();

    let sourceOpts = dsState.optionsCache[filterKey] || [];
    if (filterKey === 'brand' && dsState.multiFilters.wh.size > 0) {
      const selectedWhKeys = new Set(Array.from(dsState.multiFilters.wh).map(normalizeWhKey));
      const whBrandRate = {};
      Object.keys(dsState.runRateMap || {}).forEach(k => {
        const [wKey, bKey] = k.split('||');
        if (selectedWhKeys.has(wKey)) {
          whBrandRate[bKey] = (whBrandRate[bKey] || 0) + (Number(dsState.runRateMap[k]?.avgBioPerWd) || 0);
        }
      });
      sourceOpts = [...sourceOpts].sort((a, b) => {
        const diff = (whBrandRate[normalizeBrandKey(b)] || 0) - (whBrandRate[normalizeBrandKey(a)] || 0);
        return Math.abs(diff) > 0.0001 ? diff : 0;
      });
    }

    const opts = sourceOpts.filter(v => !q || v.toLowerCase().includes(q));
    const selectedSet = dsState.multiFilters[filterKey] || new Set();

    if (opts.length === 0) {
      listEl.innerHTML = `<div class="py-2 text-center text-slate-400">Tidak ada opsi tersedia</div>`;
      return;
    }

    listEl.innerHTML = opts.map(v => {
      const checkedAttr = selectedSet.has(v) ? 'checked' : '';
      const escapedVal = v.replace(/"/g, '&quot;');
      const dispLabel = filterKey === 'pc' ? `PC ${escapedVal}` : escapedVal;
      return `
        <label class="flex items-center gap-1.5 px-1.5 py-1 rounded-xs hover:bg-blue-50 cursor-pointer select-none">
          <input type="checkbox" ${checkedAttr} onchange="toggleDsMultiOption('${filterKey}', this.value, this.checked)" value="${escapedVal}" class="rounded-xs accent-[#3A5F85]" />
          <span class="truncate text-slate-700 font-semibold" title="${dispLabel}">${dispLabel}</span>
        </label>
      `;
    }).join('');
  };

  // =========================================================================
  // 7. ANALYTICAL ASSISTANT HOLOGRAM & EXPORT DASHBOARD PNG UNTUK SHARE WA
  // =========================================================================
  function setStockAssistantPlayEnabled(enabled) {
    const btn = document.getElementById('dsAssistantPlayBtn');
    if (!btn) return;
    const ok = Boolean(enabled);
    btn.disabled = !ok;
    btn.className = ok
      ? 'px-2.5 py-0.5 bg-gradient-to-r from-[#2B547E] to-[#0284C7] hover:opacity-95 text-white border border-sky-700 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-pointer shrink-0 shadow-2xs'
      : 'px-2.5 py-0.5 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-not-allowed shrink-0';
  }

  function ensureStockAssistantOverlay() {
    if (document.getElementById('dsStockHoloOverlay')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;
    if (mainEl) mainEl.classList.add('relative');

    mainEl.insertAdjacentHTML('beforeend', `
      <div id="dsStockHoloOverlay" style="display:none; background: radial-gradient(ellipse 80% 35% at 50% 100%, rgba(56, 189, 248, 0.25) 0%, rgba(6, 14, 28, 0.90) 100%); backdrop-filter: blur(3px);"
        class="absolute inset-0 z-50 flex-col justify-between p-2.5 text-slate-100 overflow-hidden">
        <!-- Top Bar -->
        <div class="bg-slate-950/90 border border-cyan-400/45 rounded-xl px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2">
            <span class="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-300/60 text-cyan-200 font-extrabold text-[9.5px] tracking-widest uppercase">
              STOCK INTELLIGENCE
            </span>
            <span class="text-[12.5px] font-extrabold text-white uppercase">ANALYTICAL ASSISTANT • DEP. STOCK STATUS</span>
            <span id="dsHoloScopePill" class="px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-200 font-semibold text-[9.5px]">Scope: ALL (Non-KA_WH)</span>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="startStockVoiceNarration()"
              class="px-2.5 py-1 bg-gradient-to-r from-cyan-500 to-blue-600 text-white border border-cyan-300 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer">
              <span>▶</span><span>Replay Voice</span>
            </button>
            <button type="button" onclick="stopStockVoiceNarration()"
              class="px-2.5 py-1 bg-rose-600/90 text-white border border-rose-400 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-pointer">
              <span>⏹</span><span>Stop</span>
            </button>
            <button type="button" id="dsShareWaImgBtn" onclick="shareStockDashboardImageToWa()"
              class="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-300/70 text-[10px] font-extrabold rounded-full flex items-center gap-1.5 cursor-pointer shadow-sm">
              <span>🖼️</span><span id="dsShareWaImgLabel">Share WA (Image)</span>
            </button>
            <button type="button" onclick="closeDepStockAssistantOverlay()"
              class="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white border border-rose-400 text-[10px] font-extrabold rounded-full cursor-pointer">
              ✕ BACK
            </button>
          </div>
        </div>

        <!-- 4 KPI Stok -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-2 my-1.5 shrink-0">
          <div class="bg-slate-950/85 border border-cyan-400/40 rounded-xl px-3 py-2">
            <div class="text-[9.5px] font-bold text-cyan-200 uppercase">TOTAL STOCK BIO</div>
            <div id="dsHoloBioVal" class="text-[19px] font-extrabold text-white mt-0.5">0,00</div>
            <div id="dsHoloBioSub" class="text-[9.5px] text-emerald-300 font-semibold">PC 2026 &amp; PC 2027 (Non-KA_WH)</div>
          </div>
          <div class="bg-slate-950/85 border border-sky-400/40 rounded-xl px-3 py-2">
            <div class="text-[9.5px] font-bold text-sky-200 uppercase">TOTAL STOCK PACK</div>
            <div id="dsHoloPackVal" class="text-[19px] font-extrabold text-sky-300 mt-0.5">0</div>
            <div id="dsHoloSkuSub" class="text-[9.5px] text-slate-300 font-semibold">0 SKU Aktif</div>
          </div>
          <div class="bg-slate-950/85 border border-amber-400/40 rounded-xl px-3 py-2">
            <div class="text-[9.5px] font-bold text-amber-200 uppercase">REKOMENDASI MUTASI WH</div>
            <div id="dsHoloMutCountVal" class="text-[19px] font-extrabold text-amber-300 mt-0.5">0 Rute</div>
            <div id="dsHoloMutSub" class="text-[9.5px] text-slate-300 font-semibold truncate">Transfer Overstock ke Low/Minus</div>
          </div>
          <div class="bg-slate-950/85 border border-rose-400/45 rounded-xl px-3 py-2">
            <div class="text-[9.5px] font-bold text-rose-300 uppercase">FOKUS SALESMAN &amp; FIFO</div>
            <div id="dsHoloFifoCountVal" class="text-[19px] font-extrabold text-rose-400 mt-0.5">0 SKU</div>
            <div id="dsHoloFifoSub" class="text-[9.5px] text-rose-200 font-semibold truncate">Slow Moving / Stock Lama</div>
          </div>
        </div>

        <!-- 3 Kolom Sejajar Fit-In-Frame -->
        <div class="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2 min-h-0 overflow-hidden">
          <div class="lg:col-span-4 bg-slate-950/85 border border-cyan-400/40 rounded-xl p-2.5 flex flex-col min-h-0 overflow-hidden">
            <div class="flex items-center justify-between pb-1 border-b border-cyan-400/25 shrink-0">
              <span class="text-[10.5px] font-extrabold text-cyan-200 uppercase">1. STOCK PER WAREHOUSE</span>
              <span class="text-[9px] text-cyan-300 font-semibold">Non-KA_WH</span>
            </div>
            <div id="dsHoloWhListBox" class="flex-1 overflow-y-auto space-y-1.5 mt-1.5 pr-1 text-[10.5px]"></div>
          </div>

          <div class="lg:col-span-4 bg-slate-950/85 border border-amber-400/40 rounded-xl p-2.5 flex flex-col min-h-0 overflow-hidden">
            <div class="flex items-center justify-between pb-1 border-b border-amber-400/25 shrink-0">
              <span class="text-[10.5px] font-extrabold text-amber-300 uppercase">2. REKOMENDASI MUTASI ANTAR WH</span>
              <span id="dsHoloRunRateTag" class="text-[9px] font-bold text-cyan-200">Basis: Avg/WD</span>
            </div>
            <div id="dsHoloMutationListBox" class="flex-1 overflow-y-auto space-y-1.5 mt-1.5 pr-1 text-[10px]"></div>
          </div>

          <div class="lg:col-span-4 bg-slate-950/85 border border-rose-400/40 rounded-xl p-2.5 flex flex-col min-h-0 overflow-hidden">
            <div class="flex items-center justify-between pb-1 border-b border-rose-400/25 shrink-0">
              <span class="text-[10.5px] font-extrabold text-rose-300 uppercase">3. FOKUS SALESMAN &amp; FIFO (SLOW)</span>
              <span class="text-[9px] font-bold text-rose-200">Aging / Weak Sell-Out</span>
            </div>
            <div id="dsHoloFifoListBox" class="flex-1 overflow-y-auto space-y-1.5 mt-1.5 pr-1 text-[10px]"></div>
          </div>
        </div>
      </div>
    `);
  }

  function renderStockAssistantPanels() {
    ensureStockAssistantOverlay();
    const rows = dsState.filteredRecords.filter(r => !isExcludedKaWarehouse(r['Wh']));
    const intel = dsState.intelligence || computeStockIntelligence(dsState.allAccessibleEnriched, rows);
    const selPc = dsState.multiFilters.pc;
    const only2026 = selPc.has('2026') && !selPc.has('2027');
    const only2027 = selPc.has('2027') && !selPc.has('2026');

    let totBio = 0;
    let totPack = 0;
    const whMap = {};

    rows.forEach(r => {
      const b26 = Number(r['Bio PC 2026']) || 0;
      const b27 = Number(r['Bio PC 2027']) || 0;
      const p26 = Number(r['Stock Pack PC 2026']) || 0;
      const p27 = Number(r['Stock Pack PC 2027']) || 0;

      const rowBio = only2026 ? b26 : (only2027 ? b27 : (Number(r['Total Bio']) || (b26 + b27)));
      const rowPack = only2026 ? p26 : (only2027 ? p27 : (Number(r['Total Stock Pack']) || (p26 + p27)));

      totBio += rowBio;
      totPack += rowPack;

      const w = String(r['Wh'] || '-').trim();
      if (!whMap[w]) whMap[w] = { name: w, bio: 0, pack: 0, bio26: 0, bio27: 0, topFastBrand: r['Brand'], topFastRate: r._avgBioWd };
      whMap[w].bio += rowBio;
      whMap[w].pack += rowPack;
      whMap[w].bio26 += b26;
      whMap[w].bio27 += b27;
      if (r._avgBioWd > whMap[w].topFastRate) {
        whMap[w].topFastRate = r._avgBioWd;
        whMap[w].topFastBrand = r['Brand'];
      }
    });

    const pcScopeLabel = only2026 ? 'PC 2026 Only (Non-KA_WH)' : (only2027 ? 'PC 2027 Only (Non-KA_WH)' : 'PC 2026 & 2027 (Non-KA_WH)');
    document.getElementById('dsHoloScopePill').textContent = `Scope: ${pcScopeLabel}`;
    document.getElementById('dsHoloBioVal').textContent = `${totBio.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bio`;
    document.getElementById('dsHoloBioSub').textContent = pcScopeLabel;
    document.getElementById('dsHoloPackVal').textContent = `${Math.round(totPack).toLocaleString('id-ID')} Pack`;
    document.getElementById('dsHoloSkuSub').textContent = `${rows.length} Baris SKU • ${Object.keys(whMap).length} Gudang Aktif`;

    document.getElementById('dsHoloMutCountVal').textContent = `${intel.mutations.length} Rute Mutasi`;
    document.getElementById('dsHoloMutSub').textContent = intel.mutations.length > 0
      ? `Prioritas: ${intel.mutations[0].brand} (${intel.mutations[0].fromWh} → ${intel.mutations[0].toWh})`
      : 'Distribusi stok antar gudang seimbang';

    document.getElementById('dsHoloFifoCountVal').textContent = `${intel.slowFifoAlerts.length} Item`;
    document.getElementById('dsHoloFifoSub').textContent = intel.slowFifoAlerts.length > 0
      ? `Terbesar: ${intel.slowFifoAlerts[0].brand} (${intel.slowFifoAlerts[0].wh})`
      : 'Semua SKU bergerak aktif';

    document.getElementById('dsHoloRunRateTag').textContent = `${dsState.runRatePeriodLabel}`;

    const whList = Object.values(whMap).sort((a, b) => compareWarehousesByPriority(a.name, b.name));
    const safeTotBio = totBio || 1;
    document.getElementById('dsHoloWhListBox').innerHTML = whList.map((w, i) => {
      const share = (w.bio / safeTotBio) * 100;
      return `
        <div class="bg-slate-900/85 border border-cyan-500/25 rounded-lg p-2">
          <div class="flex items-center justify-between font-extrabold">
            <span class="text-white">#${i + 1} ${w.name}</span>
            <span class="text-amber-300">${w.bio.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bio (${share.toFixed(1)}%)</span>
          </div>
          <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden my-1">
            <div class="h-full bg-gradient-to-r from-cyan-400 to-amber-300" style="width:${Math.min(100, share).toFixed(1)}%"></div>
          </div>
          <div class="flex items-center justify-between text-[9.5px] text-slate-300">
            <span>Pack: <b class="text-white">${Math.round(w.pack).toLocaleString('id-ID')}</b></span>
            <span>PC26: <b class="text-cyan-300">${w.bio26.toFixed(2)}</b> • PC27: <b class="text-amber-300">${w.bio27.toFixed(2)}</b></span>
          </div>
          <div class="text-[9px] text-emerald-300 mt-0.5 truncate">
            ⚡ Fast Moving: <b>${w.topFastBrand}</b> (${w.topFastRate.toFixed(2)} Bio/WD)
          </div>
        </div>
      `;
    }).join('');

    const mutBox = document.getElementById('dsHoloMutationListBox');
    if (mutBox) {
      mutBox.innerHTML = intel.mutations.length > 0
        ? intel.mutations.map(m => `
            <div class="bg-slate-900/85 border border-amber-500/35 rounded-lg p-2 space-y-1">
              <div class="flex items-center justify-between gap-1">
                <span class="font-extrabold text-white truncate">${m.brand}</span>
                <span class="px-1.5 py-0.5 rounded-xs bg-amber-500/20 border border-amber-400/50 text-amber-200 font-extrabold text-[9px] shrink-0">
                  Mutasi ${m.transferBio.toFixed(2)} Bio (~${m.transferPack.toLocaleString('id-ID')} Pk)
                </span>
              </div>
              <div class="flex items-center justify-between text-[9.5px]">
                <span class="text-cyan-300 font-bold">Dari: ${m.fromWh} (${m.fromCover})</span>
                <span class="text-rose-300 font-bold">Ke: ${m.toWh} (${m.toCover})</span>
              </div>
            </div>
          `).join('')
        : `<div class="text-slate-300 text-center py-6">Tidak ada kebutuhan mutasi mendesak antar warehouse.</div>`;
    }

    const fifoBox = document.getElementById('dsHoloFifoListBox');
    if (fifoBox) {
      fifoBox.innerHTML = intel.slowFifoAlerts.length > 0
        ? intel.slowFifoAlerts.map(s => `
            <div class="bg-slate-900/85 border border-rose-500/30 rounded-lg p-2">
              <div class="flex items-center justify-between gap-1">
                <span class="font-extrabold text-white truncate">${s.brand}</span>
                <span class="text-amber-300 font-extrabold shrink-0">${s.activeBio.toFixed(2)} Bio</span>
              </div>
              <div class="flex items-center justify-between text-[9.5px] text-slate-300 mt-0.5">
                <span class="font-bold text-cyan-200">${s.wh}</span>
                <span>Avg: ${s.avgBioWd.toFixed(2)} Bio/WD</span>
              </div>
              <div class="mt-1 px-1.5 py-0.5 rounded-xs ${s.isZeroSell ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40' : 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/40'} font-bold text-[9px]">
                ${s.actionTag}
              </div>
            </div>
          `).join('')
        : `<div class="text-emerald-300 text-center py-6">Seluruh produk memiliki perputaran sell-out yang sehat.</div>`;
    }
  }

  window.startStockVoiceNarration = function () {
    window.stopStockVoiceNarration();
    const rows = dsState.filteredRecords.filter(r => !isExcludedKaWarehouse(r['Wh']));
    if (!('speechSynthesis' in window) || !rows.length) return;

    const intel = dsState.intelligence || computeStockIntelligence(dsState.allAccessibleEnriched, rows);
    const totBio = rows.reduce((a, b) => a + b._activeBio, 0);

    let text = `Analisis status stok gudang operasional Banjarmasin, Batulicin, dan Hulu Sungai menunjukkan total ketersediaan ${totBio.toFixed(2).replace('.', ',')} bio. `;

    if (intel.mutations.length > 0) {
      const topMut = intel.mutations[0];
      text += `Untuk penyeimbangan stok antar gudang, direkomendasikan mutasi ${topMut.brand} sebanyak ${topMut.transferBio.toFixed(2).replace('.', ',')} bio dari ${topMut.fromWh} menuju ${topMut.toWh} yang ketahanan stoknya tinggal ${topMut.toCover.replace('.', ',')}. `;
    }

    if (intel.slowFifoAlerts.length > 0) {
      const topSlow = intel.slowFifoAlerts[0];
      text += `Sementara untuk pengawasan stok lama dan F I F O, produk ${topSlow.brand} di ${topSlow.wh} dengan stok ${topSlow.activeBio.toFixed(2).replace('.', ',')} bio perlu menjadi fokus penjualan tim salesman karena sell out masih lemah.`;
    } else {
      text += `Seluruh produk bergerak aktif dan ketahanan stok dalam kondisi aman.`;
    }

    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'id-ID';
    u.rate = 1.1;
    const voices = window.speechSynthesis.getVoices();
    const idVoice = voices.find(v => /id[-_]ID/i.test(v.lang));
    if (idVoice) u.voice = idVoice;
    window.speechSynthesis.speak(u);
  };

  window.stopStockVoiceNarration = function () {
    try { window.speechSynthesis?.cancel(); } catch (_) {}
  };

  window.openDepStockAssistantOverlay = function () {
    if (!dsState.hasQueried || !dsState.filteredRecords.length) return;
    renderStockAssistantPanels();
    const el = document.getElementById('dsStockHoloOverlay');
    if (el) {
      el.classList.remove('hidden');
      el.style.display = 'flex';
    }
    dsState.isAssistantOpen = true;
    window.startStockVoiceNarration();
  };

  window.closeDepStockAssistantOverlay = function () {
    window.stopStockVoiceNarration();
    const el = document.getElementById('dsStockHoloOverlay');
    if (el) {
      el.classList.add('hidden');
      el.style.display = 'none';
    }
    dsState.isAssistantOpen = false;
  };

  // =========================================================================
  // GENERATOR GAMBAR PNG DASHBOARD ANALYTICAL ASSISTANT -> SHARE WHATSAPP
  // =========================================================================
  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function fitCanvasText(ctx, text, maxWidth) {
    const str = String(text || '');
    if (ctx.measureText(str).width <= maxWidth) return str;
    let trimmed = str;
    while (trimmed.length > 3 && ctx.measureText(trimmed + '…').width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    return trimmed + '…';
  }

  async function renderStockDashboardToPngBlob() {
    const rows = dsState.filteredRecords.filter(r => !isExcludedKaWarehouse(r['Wh']));
    const intel = dsState.intelligence || computeStockIntelligence(dsState.allAccessibleEnriched, rows);
    const selPc = dsState.multiFilters.pc;
    const only2026 = selPc.has('2026') && !selPc.has('2027');
    const only2027 = selPc.has('2027') && !selPc.has('2026');

    let totBio = 0;
    let totPack = 0;
    let latestDate = '-';
    const whMap = {};

    rows.forEach(r => {
      const dStr = formatDateDisplay(r['Stock Date']);
      if (dStr !== '-' && latestDate === '-') latestDate = dStr;

      const b26 = Number(r['Bio PC 2026']) || 0;
      const b27 = Number(r['Bio PC 2027']) || 0;
      const p26 = Number(r['Stock Pack PC 2026']) || 0;
      const p27 = Number(r['Stock Pack PC 2027']) || 0;

      const rowBio = only2026 ? b26 : (only2027 ? b27 : (Number(r['Total Bio']) || (b26 + b27)));
      const rowPack = only2026 ? p26 : (only2027 ? p27 : (Number(r['Total Stock Pack']) || (p26 + p27)));

      totBio += rowBio;
      totPack += rowPack;

      const w = String(r['Wh'] || '-').trim();
      if (!whMap[w]) {
        whMap[w] = { name: w, bio: 0, pack: 0, bio26: 0, bio27: 0, topFastBrand: r['Brand'], topFastRate: r._avgBioWd };
      }
      whMap[w].bio += rowBio;
      whMap[w].pack += rowPack;
      whMap[w].bio26 += b26;
      whMap[w].bio27 += b27;
      if (r._avgBioWd > whMap[w].topFastRate) {
        whMap[w].topFastRate = r._avgBioWd;
        whMap[w].topFastBrand = r['Brand'];
      }
    });

    const whList = Object.values(whMap).sort((a, b) => compareWarehousesByPriority(a.name, b.name));
    const safeTotBio = totBio || 1;
    const pcScopeLabel = only2026 ? 'PC 2026 Only (Non-KA_WH)' : (only2027 ? 'PC 2027 Only (Non-KA_WH)' : 'PC 2026 & 2027 (Non-KA_WH)');

    const W = 1600;
    const H = 900;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#071122');
    bgGrad.addColorStop(1, '#0b1c36');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const radGrad = ctx.createRadialGradient(W / 2, H, 40, W / 2, H, 760);
    radGrad.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
    radGrad.addColorStop(1, 'rgba(6, 14, 28, 0)');
    ctx.fillStyle = radGrad;
    ctx.fillRect(0, 0, W, H);

    drawRoundedRect(ctx, 24, 20, W - 48, 56, 14);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.stroke();

    drawRoundedRect(ctx, 40, 33, 185, 30, 15);
    ctx.fillStyle = 'rgba(6, 182, 212, 0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.65)';
    ctx.stroke();
    ctx.fillStyle = '#a5f3fc';
    ctx.font = '800 12px "Segoe UI", Arial, sans-serif';
    ctx.fillText('STOCK INTELLIGENCE', 56, 52);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 19px "Segoe UI", Arial, sans-serif';
    ctx.fillText('ANALYTICAL ASSISTANT • DEP. STOCK STATUS', 240, 55);

    drawRoundedRect(ctx, 705, 34, 235, 28, 14);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.20)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
    ctx.stroke();
    ctx.fillStyle = '#bae6fd';
    ctx.font = '600 12px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`Scope: ${pcScopeLabel}`, 720, 52);

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '700 13px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Stock Date: ${latestDate} • Q-MAPS`, W - 44, 53);
    ctx.textAlign = 'left';

    const kpiY = 92;
    const kpiH = 104;
    const kpiGap = 16;
    const kpiW = (W - 48 - kpiGap * 3) / 4;

    const kpis = [
      {
        title: 'TOTAL STOCK BIO',
        val: `${totBio.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bio`,
        sub: pcScopeLabel,
        border: 'rgba(34, 211, 238, 0.45)',
        titleClr: '#a5f3fc',
        valClr: '#ffffff',
        subClr: '#6ee7b7'
      },
      {
        title: 'TOTAL STOCK PACK',
        val: `${Math.round(totPack).toLocaleString('id-ID')} Pack`,
        sub: `${rows.length} Baris SKU • ${whList.length} Gudang Aktif`,
        border: 'rgba(56, 189, 248, 0.45)',
        titleClr: '#bae6fd',
        valClr: '#7dd3fc',
        subClr: '#cbd5e1'
      },
      {
        title: 'REKOMENDASI MUTASI WH',
        val: `${intel.mutations.length} Rute Mutasi`,
        sub: intel.mutations.length > 0
          ? `Prioritas: ${intel.mutations[0].brand} (${intel.mutations[0].fromWh} → ${intel.mutations[0].toWh})`
          : 'Distribusi stok antar gudang seimbang',
        border: 'rgba(251, 191, 36, 0.45)',
        titleClr: '#fde68a',
        valClr: '#fcd34d',
        subClr: '#cbd5e1'
      },
      {
        title: 'FOKUS SALESMAN & FIFO',
        val: `${intel.slowFifoAlerts.length} Item`,
        sub: intel.slowFifoAlerts.length > 0
          ? `Terbesar: ${intel.slowFifoAlerts[0].brand} (${intel.slowFifoAlerts[0].wh})`
          : 'Semua SKU bergerak aktif',
        border: 'rgba(251, 113, 133, 0.5)',
        titleClr: '#fda4af',
        valClr: '#fb7185',
        subClr: '#fecdd3'
      }
    ];

    kpis.forEach((k, idx) => {
      const kx = 24 + idx * (kpiW + kpiGap);
      drawRoundedRect(ctx, kx, kpiY, kpiW, kpiH, 14);
      ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = k.border;
      ctx.stroke();

      ctx.fillStyle = k.titleClr;
      ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
      ctx.fillText(k.title, kx + 18, kpiY + 28);

      ctx.fillStyle = k.valClr;
      ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
      ctx.fillText(k.val, kx + 18, kpiY + 64);

      ctx.fillStyle = k.subClr;
      ctx.font = '600 12px "Segoe UI", Arial, sans-serif';
      ctx.fillText(fitCanvasText(ctx, k.sub, kpiW - 36), kx + 18, kpiY + 88);
    });

    const colY = 212;
    const colH = H - colY - 22;
    const colGap = 16;
    const colW = (W - 48 - colGap * 2) / 3;

    const c1X = 24;
    drawRoundedRect(ctx, c1X, colY, colW, colH, 14);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.42)';
    ctx.stroke();

    ctx.fillStyle = '#a5f3fc';
    ctx.font = '800 13.5px "Segoe UI", Arial, sans-serif';
    ctx.fillText('1. STOCK PER WAREHOUSE', c1X + 18, colY + 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#67e8f9';
    ctx.font = '600 11.5px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Non-KA_WH', c1X + colW - 18, colY + 28);
    ctx.textAlign = 'left';

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
    ctx.beginPath();
    ctx.moveTo(c1X + 16, colY + 40);
    ctx.lineTo(c1X + colW - 16, colY + 40);
    ctx.stroke();

    whList.forEach((w, i) => {
      const cardY = colY + 52 + i * 116;
      const share = (w.bio / safeTotBio) * 100;
      drawRoundedRect(ctx, c1X + 16, cardY, colW - 32, 104, 10);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.3)';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`#${i + 1} ${w.name}`, c1X + 30, cardY + 25);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#fcd34d';
      ctx.fillText(`${w.bio.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bio (${share.toFixed(1)}%)`, c1X + colW - 30, cardY + 25);
      ctx.textAlign = 'left';

      drawRoundedRect(ctx, c1X + 30, cardY + 36, colW - 60, 8, 4);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      const fillW = Math.max(8, ((colW - 60) * Math.min(100, share)) / 100);
      drawRoundedRect(ctx, c1X + 30, cardY + 36, fillW, 8, 4);
      const pGrad = ctx.createLinearGradient(c1X + 30, 0, c1X + 30 + fillW, 0);
      pGrad.addColorStop(0, '#22d3ee');
      pGrad.addColorStop(1, '#fcd34d');
      ctx.fillStyle = pGrad;
      ctx.fill();

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 12px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`Pack: ${Math.round(w.pack).toLocaleString('id-ID')}`, c1X + 30, cardY + 64);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#67e8f9';
      ctx.fillText(`PC26: ${w.bio26.toFixed(2)} • PC27: ${w.bio27.toFixed(2)}`, c1X + colW - 30, cardY + 64);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#6ee7b7';
      ctx.font = '700 11.5px "Segoe UI", Arial, sans-serif';
      ctx.fillText(fitCanvasText(ctx, `⚡ Fast Moving: ${w.topFastBrand} (${w.topFastRate.toFixed(2)} Bio/WD)`, colW - 60), c1X + 30, cardY + 86);
    });

    const c2X = c1X + colW + colGap;
    drawRoundedRect(ctx, c2X, colY, colW, colH, 14);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
    ctx.stroke();

    ctx.fillStyle = '#fcd34d';
    ctx.font = '800 13.5px "Segoe UI", Arial, sans-serif';
    ctx.fillText('2. REKOMENDASI MUTASI ANTAR WH', c2X + 18, colY + 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#a5f3fc';
    ctx.font = '700 11.5px "Segoe UI", Arial, sans-serif';
    ctx.fillText(dsState.runRatePeriodLabel, c2X + colW - 18, colY + 28);
    ctx.textAlign = 'left';

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.25)';
    ctx.beginPath();
    ctx.moveTo(c2X + 16, colY + 40);
    ctx.lineTo(c2X + colW - 16, colY + 40);
    ctx.stroke();

    const maxMutItems = Math.min(7, intel.mutations.length);
    if (maxMutItems === 0) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 13px "Segoe UI", Arial, sans-serif';
      ctx.fillText('Tidak ada kebutuhan mutasi mendesak antar WH.', c2X + 24, colY + 80);
    } else {
      for (let i = 0; i < maxMutItems; i++) {
        const m = intel.mutations[i];
        const cardY = colY + 50 + i * 86;
        drawRoundedRect(ctx, c2X + 16, cardY, colW - 32, 76, 10);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 13.5px "Segoe UI", Arial, sans-serif';
        ctx.fillText(fitCanvasText(ctx, m.brand, colW - 235), c2X + 28, cardY + 26);

        const badgeTxt = `Mutasi ${m.transferBio.toFixed(2)} Bio (~${m.transferPack.toLocaleString('id-ID')} Pk)`;
        const badgeW = 195;
        drawRoundedRect(ctx, c2X + colW - 28 - badgeW, cardY + 10, badgeW, 24, 5);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.stroke();
        ctx.fillStyle = '#fde68a';
        ctx.font = '800 11px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(badgeTxt, c2X + colW - 36, cardY + 26);
        ctx.textAlign = 'left';

        ctx.fillStyle = '#67e8f9';
        ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
        ctx.fillText(`Dari: ${m.fromWh} (${m.fromCover})`, c2X + 28, cardY + 56);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#fda4af';
        ctx.fillText(`Ke: ${m.toWh} (${m.toCover})`, c2X + colW - 28, cardY + 56);
        ctx.textAlign = 'left';
      }
    }

    const c3X = c2X + colW + colGap;
    drawRoundedRect(ctx, c3X, colY, colW, colH, 14);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.42)';
    ctx.stroke();

    ctx.fillStyle = '#fda4af';
    ctx.font = '800 13.5px "Segoe UI", Arial, sans-serif';
    ctx.fillText('3. FOKUS SALESMAN & FIFO (SLOW)', c3X + 18, colY + 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fecdd3';
    ctx.font = '700 11.5px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Aging / Weak Sell-Out', c3X + colW - 18, colY + 28);
    ctx.textAlign = 'left';

    ctx.strokeStyle = 'rgba(251, 113, 133, 0.25)';
    ctx.beginPath();
    ctx.moveTo(c3X + 16, colY + 40);
    ctx.lineTo(c3X + colW - 16, colY + 40);
    ctx.stroke();

    const maxFifoItems = Math.min(6, intel.slowFifoAlerts.length);
    if (maxFifoItems === 0) {
      ctx.fillStyle = '#6ee7b7';
      ctx.font = '600 13px "Segoe UI", Arial, sans-serif';
      ctx.fillText('Seluruh produk memiliki perputaran sell-out sehat.', c3X + 24, colY + 80);
    } else {
      for (let i = 0; i < maxFifoItems; i++) {
        const s = intel.slowFifoAlerts[i];
        const cardY = colY + 50 + i * 101;
        drawRoundedRect(ctx, c3X + 16, cardY, colW - 32, 90, 10);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.32)';
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 13.5px "Segoe UI", Arial, sans-serif';
        ctx.fillText(fitCanvasText(ctx, s.brand, colW - 140), c3X + 28, cardY + 24);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#fcd34d';
        ctx.fillText(`${s.activeBio.toFixed(2)} Bio`, c3X + colW - 28, cardY + 24);
        ctx.textAlign = 'left';

        ctx.fillStyle = '#a5f3fc';
        ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
        ctx.fillText(s.wh, c3X + 28, cardY + 46);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '600 11.5px "Segoe UI", Arial, sans-serif';
        ctx.fillText(`Avg: ${s.avgBioWd.toFixed(2)} Bio/WD`, c3X + colW - 28, cardY + 46);
        ctx.textAlign = 'left';

        drawRoundedRect(ctx, c3X + 28, cardY + 56, colW - 56, 23, 5);
        ctx.fillStyle = s.isZeroSell ? 'rgba(244, 63, 94, 0.24)' : 'rgba(99, 102, 241, 0.24)';
        ctx.fill();
        ctx.strokeStyle = s.isZeroSell ? 'rgba(251, 113, 133, 0.45)' : 'rgba(129, 140, 248, 0.45)';
        ctx.stroke();
        ctx.fillStyle = s.isZeroSell ? '#fecdd3' : '#c7d2fe';
        ctx.font = '700 11px "Segoe UI", Arial, sans-serif';
        ctx.fillText(fitCanvasText(ctx, s.actionTag, colW - 72), c3X + 36, cardY + 71);
      }
    }

    return new Promise(resolve => canvas.toBlob(blob => resolve(blob), 'image/png'));
  }

  window.shareStockDashboardImageToWa = async function () {
    const rows = dsState.filteredRecords.filter(r => !isExcludedKaWarehouse(r['Wh']));
    if (!rows.length) return;

    const btn = document.getElementById('dsShareWaImgBtn');
    const lbl = document.getElementById('dsShareWaImgLabel');
    if (btn) btn.disabled = true;
    if (lbl) lbl.textContent = 'Rendering PNG...';

    try {
      const blob = await renderStockDashboardToPngBlob();
      if (!blob) return;

      const fileName = `Dep_Stock_Intelligence_${new Date().toISOString().slice(0, 10)}.png`;
      const file = new File([blob], fileName, { type: 'image/png' });
      const caption = 'Analytical Assistant • Dep. Stock Status (Non-KA_WH)';

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: 'Dep. Stock Status',
            text: caption
          });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }

      let copiedToClipboard = false;
      try {
        if (navigator.clipboard && window.ClipboardItem) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          copiedToClipboard = true;
        }
      } catch (_) {}

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      if (typeof showToast === 'function') {
        showToast(
          copiedToClipboard
            ? 'Gambar tersalin! Tekan Ctrl+V di WhatsApp Web untuk mengirim.'
            : 'Gambar dashboard terunduh! Silakan lampirkan di WhatsApp.',
          'success'
        );
      }

      window.open(`https://wa.me/?text=${encodeURIComponent(caption)}`, '_blank', 'noopener,noreferrer');
    } finally {
      if (btn) btn.disabled = false;
      if (lbl) lbl.textContent = 'Share WA (Image)';
    }
  };

  // =========================================================================
  // 8. INJECT TAMPILAN WORKSPACE: DEP. STOCK STATUS (4 FILTER SEJAJAR)
  // =========================================================================
  function injectDepStockSection() {
    if (document.getElementById('tab-depstock')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const section = document.createElement('section');
    section.id = 'tab-depstock';
    section.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-1.5 bg-[#F8FAFC]';
    section.innerHTML = `
      <!-- Action Toolbar Atas -->
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-1.5">
          <span class="text-[11px] font-extrabold text-[#2B547E]">📦 Dep. Stock Status</span>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" id="dsInquiryBtn" onclick="runDepStockInquiry()"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span id="dsInquiryLabel">Inquiry</span>
          </button>
          <button type="button" onclick="exportDepStockCsv()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="resetDepStockViewState(); switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <!-- Filter Box: Wh | Brand | Pita Cukai / PC | Recommendation Mutation (Paling Akhir) -->
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-2.5 gap-y-1.5 text-[10.5px] shrink-0">
        ${buildMultiSelectHtml('wh', 'Wh', true)}
        ${buildMultiSelectHtml('brand', 'Brand', false)}
        ${buildMultiSelectHtml('pc', 'Pita Cukai / PC', true)}
        <div class="flex items-center gap-1.5">
          <label class="w-24 text-right font-semibold text-slate-700 shrink-0 truncate" title="Recommendation Mutation">Rec. Mutation</label>
          <select id="dsMutationFilterSelect" onchange="onDsMutationFilterChanged(this.value)"
            class="w-full px-2 py-1 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800 cursor-pointer focus:outline-none">
            <option value="">ALL</option>
            <option value="HAS_MUTATION">Ada Mutasi (+ / -)</option>
            <option value="IN">Mutasi Masuk (+ In)</option>
            <option value="OUT">Mutasi Keluar (- Out)</option>
            <option value="NONE">Tanpa Mutasi (-)</option>
          </select>
        </div>
      </div>

      <!-- Baris Polos Trigger ANALYTICAL ASSISTANT -->
      <div class="bg-white border border-slate-300 rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 min-w-0">
          <button type="button" id="dsAssistantPlayBtn" disabled onclick="openDepStockAssistantOverlay()"
            title="Klik Inquiry terlebih dahulu untuk mengaktifkan Analytical Assistant"
            class="px-2.5 py-0.5 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-not-allowed shrink-0">
            <span>▼</span>
            <span>PLAY</span>
          </button>
          <span class="text-[11px] font-black tracking-wide text-slate-800 uppercase truncate">
            ANALYTICAL ASSISTANT (MUTASI ANTAR WH, STOCK COVER &amp; FIFO • NON-KA_WH)
          </span>
        </div>

        <div id="dsSummaryPill" class="px-2.5 py-0.5 bg-slate-50 border border-slate-200 rounded-sm font-mono font-bold text-[10px] text-slate-700 shrink-0">
          Stock Date: - • Total Pack: 0 • Total Bio: 0,00
        </div>
      </div>

      <!-- Header Bar -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Dep. Stock Status</span>
          <span id="dsShowingLabel" class="ml-1.5 font-semibold text-slate-600">(0 rows loaded)</span>
        </div>
        <span id="dsRunRateBasisInfo" class="text-[10px] font-semibold text-blue-700">
          ※ Urutan: Banjarmasin_WH → Batulicin_WH → Hulu Sungai_WH → KA_WH (Fast ke Slow Moving)
        </span>
      </div>

      <!-- Frame Tabel Utama -->
      <div class="relative w-full flex-1 min-h-[220px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="dsLoadingOverlay" style="display: none;" class="hidden absolute inset-0 z-30 bg-white/95 flex-col items-center justify-center gap-2 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span class="text-[11px] font-extrabold text-[#2B547E]">Loading Dep. Stock Status &amp; Analyzing Stock Movement...</span>
        </div>

        <div id="dsTableScrollWrap" onscroll="onDsVirtualTableScroll()" class="w-full h-full overflow-x-auto overflow-y-auto">
          <table class="w-full table-fixed border-collapse text-[10px]">
            <thead id="dsTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="dsTableBody" class="divide-y divide-slate-200 text-slate-700">
              <tr>
                <td colspan="${ALL_STOCK_COLUMNS.length}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data stok...</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
    mainEl.appendChild(section);
    renderDepStockTableHeader();
  }

  function renderDepStockTableHeader() {
    const thead = document.getElementById('dsTableHead');
    if (!thead) return;
    const cols = getActiveColumns();
    thead.innerHTML = `<tr>${cols.map(col =>
      `<th style="width:${col.width};min-width:${col.width};text-align:${col.align};" class="px-1 py-1.5 border-r border-slate-300 whitespace-normal leading-tight">${col.label}</th>`
    ).join('')}</tr>`;
  }

  // =========================================================================
  // 9. VIRTUAL SCROLL TABLE ENGINE
  // =========================================================================
  function buildStockRowHtml(r, idx, cols) {
    const rowBg = (r._riskStatus === 'CRITICAL' || r._riskStatus === 'EMPTY')
      ? 'bg-rose-50/55'
      : (r._riskStatus === 'OVERSTOCK' ? 'bg-indigo-50/40' : (idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'));
    let cells = '';
    for (let c = 0; c < cols.length; c++) {
      const col = cols[c];
      const val = formatCellDisplay(col, r);
      const boldCls = col.key.startsWith('Total') ? 'font-bold text-slate-900' : '';
      const wrapCls = col.wrap ? 'whitespace-normal break-words leading-tight' : 'truncate whitespace-nowrap';
      cells += `<td style="width:${col.width};min-width:${col.width};text-align:${col.align};height:${ROW_HEIGHT_PX}px;" class="px-1 py-0.5 border-r border-slate-200 ${wrapCls} ${boldCls}">${val}</td>`;
    }
    return `<tr style="height:${ROW_HEIGHT_PX}px;" class="${rowBg} hover:bg-blue-50/70">${cells}</tr>`;
  }

  function renderVirtualTableWindow(forceReset = false) {
    const tbody = document.getElementById('dsTableBody');
    const scrollWrap = document.getElementById('dsTableScrollWrap');
    if (!tbody || !scrollWrap) return;

    const cols = getActiveColumns();
    const total = dsState.filteredRecords.length;

    if (total <= 0) {
      dsState.lastVRange = { start: -1, end: -1, total: 0 };
      tbody.innerHTML = !dsState.hasQueried
        ? `<tr><td colspan="${cols.length}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data stok...</td></tr>`
        : `<tr><td colspan="${cols.length}" class="py-10 text-center text-slate-400 font-semibold">Tidak ada data stok sesuai filter yang dipilih.</td></tr>`;
      return;
    }

    const scrollTop = scrollWrap.scrollTop || 0;
    const viewportH = scrollWrap.clientHeight || 420;
    const bufferRows = 12;

    const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT_PX) - bufferRows);
    const endIdx = Math.min(total, Math.ceil((scrollTop + viewportH) / ROW_HEIGHT_PX) + bufferRows);

    if (!forceReset &&
        dsState.lastVRange.start === startIdx &&
        dsState.lastVRange.end === endIdx &&
        dsState.lastVRange.total === total) {
      return;
    }

    dsState.lastVRange = { start: startIdx, end: endIdx, total };

    const topPadPx = startIdx * ROW_HEIGHT_PX;
    const bottomPadPx = (total - endIdx) * ROW_HEIGHT_PX;

    let html = '';
    if (topPadPx > 0) {
      html += `<tr style="height:${topPadPx}px;"><td colspan="${cols.length}" style="padding:0;border:none;"></td></tr>`;
    }
    for (let i = startIdx; i < endIdx; i++) {
      html += buildStockRowHtml(dsState.filteredRecords[i], i, cols);
    }
    if (bottomPadPx > 0) {
      html += `<tr style="height:${bottomPadPx}px;"><td colspan="${cols.length}" style="padding:0;border:none;"></td></tr>`;
    }

    tbody.innerHTML = html;
  }

  window.onDsVirtualTableScroll = function () {
    if (dsState.vScrollRaf) return;
    dsState.vScrollRaf = requestAnimationFrame(() => {
      dsState.vScrollRaf = null;
      renderVirtualTableWindow(false);
    });
  };

  function updateSummaryBadge() {
    const showingEl = document.getElementById('dsShowingLabel');
    const summaryEl = document.getElementById('dsSummaryPill');
    const rows = dsState.filteredRecords;

    if (showingEl) {
      showingEl.textContent = `(${rows.length.toLocaleString('id-ID')} rows loaded)`;
    }

    const selPc = dsState.multiFilters.pc;
    const only2026 = selPc.has('2026') && !selPc.has('2027');
    const only2027 = selPc.has('2027') && !selPc.has('2026');

    let sumPack = 0;
    let sumBio = 0;
    let latestDate = '-';

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const dStr = formatDateDisplay(r['Stock Date']);
      if (dStr !== '-' && latestDate === '-') latestDate = dStr;

      if (only2026) {
        sumPack += Number(r['Stock Pack PC 2026']) || 0;
        sumBio += Number(r['Bio PC 2026']) || 0;
      } else if (only2027) {
        sumPack += Number(r['Stock Pack PC 2027']) || 0;
        sumBio += Number(r['Bio PC 2027']) || 0;
      } else {
        sumPack += Number(r['Total Stock Pack']) || 0;
        sumBio += Number(r['Total Bio']) || 0;
      }
    }

    const pcTag = only2026 ? 'PC 2026' : (only2027 ? 'PC 2027' : 'ALL PC');
    if (summaryEl) {
      summaryEl.textContent = `Stock Date: ${latestDate} • [${pcTag}] Total Pack: ${Math.round(sumPack).toLocaleString('id-ID')} • Total Bio: ${sumBio.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
  }

  // =========================================================================
  // 10. FETCH dep_stock.json & HITUNG RUN-RATE PENJUALAN BULAN TERBARU
  // =========================================================================
  async function loadLatestSalesRunRateMap() {
    if (Object.keys(dsState.runRateMap).length > 0) return dsState.runRateMap;

    try {
      const candidateMonths = [];

      for (const u of ['data/sales_manifest.json', './data/sales_manifest.json', '/qmaps/data/sales_manifest.json']) {
        try {
          const res = await fetch(`${u}?_t=${Date.now()}`, { cache: 'no-store' });
          if (res.ok) {
            const rawText = await res.text();
            const matches = rawText.match(/20\d{2}-(?:0[1-9]|1[0-2])/g);
            if (matches && matches.length > 0) {
              Array.from(new Set(matches)).sort().reverse().forEach(m => candidateMonths.push(m));
              break;
            }
          }
        } catch (_) {}
      }

      const now = new Date();
      for (let offset = 0; offset <= 2; offset++) {
        const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        if (!candidateMonths.includes(ym)) candidateMonths.push(ym);
      }

      for (const ym of candidateMonths) {
        let loadedJson = null;
        for (const u of [`data/sales_${ym}.json`, `./data/sales_${ym}.json`, `/qmaps/data/sales_${ym}.json`]) {
          try {
            const res = await fetch(`${u}?_t=${Date.now()}`, { cache: 'no-store' });
            if (res.ok) {
              loadedJson = await res.json();
              break;
            }
          } catch (_) {}
        }

        if (!loadedJson) continue;

        const headers = Array.isArray(loadedJson.headers) ? loadedJson.headers : SALES_FALLBACK_HEADERS;
        const rows = Array.isArray(loadedJson)
          ? loadedJson
          : (loadedJson.records || loadedJson.rows || loadedJson.data || []);

        if (!Array.isArray(rows) || rows.length === 0) continue;

        const acc = {};
        let maxDay = 1;

        for (let i = 0; i < rows.length; i++) {
          let r = rows[i];
          if (Array.isArray(r)) {
            const mapped = {};
            for (let h = 0; h < headers.length; h++) mapped[headers[h]] = r[h];
            r = mapped;
          }

          const wh = getFieldLoose(r, ['Ws. Name', 'Wh', 'Warehouse', 'WH'], '');
          const brd = getFieldLoose(r, ['Brand', 'SKU', 'Product'], '');
          const bio = parseNumericSafe(getFieldLoose(r, ['Bio', 'Total Bio'], 0));
          const qty = parseNumericSafe(getFieldLoose(r, ['Sales Qty.', 'Qty'], 0));
          const dtRaw = String(getFieldLoose(r, ['Sales Date', 'Date'], '')).trim();

          const dMatchIso = dtRaw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
          const dMatchSlash = dtRaw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
          if (dMatchIso) {
            const dNum = Number(dMatchIso[3]);
            if (dNum > maxDay) maxDay = dNum;
          } else if (dMatchSlash) {
            const p1 = Number(dMatchSlash[1]);
            const p2 = Number(dMatchSlash[2]);
            const dNum = p1 > 12 ? p1 : p2;
            if (dNum > maxDay) maxDay = dNum;
          }

          if (wh && brd) {
            const key = `${normalizeWhKey(wh)}||${normalizeBrandKey(brd)}`;
            if (!acc[key]) acc[key] = { bio: 0, pack: 0 };
            acc[key].bio += bio;
            acc[key].pack += qty;
          }
        }

        const [yrNum, moNum] = ym.split('-').map(Number);
        const { wdCount } = countWorkingDaysMonToSat(yrNum, moNum, maxDay);
        const safeWd = Math.max(1, wdCount);

        Object.keys(acc).forEach(k => {
          dsState.runRateMap[k] = {
            avgBioPerWd: acc[k].bio / safeWd,
            avgPackPerWd: acc[k].pack / safeWd,
            mtdBio: acc[k].bio,
            elapsedWd: safeWd
          };
        });

        dsState.runRatePeriodLabel = `${ym} (${safeWd} WD)`;
        break;
      }
    } catch (_) {}

    return dsState.runRateMap;
  }

  async function loadDepStockJson(forceRefresh = false) {
    if (!forceRefresh && dsState.rawRecords.length > 0) return dsState.rawRecords;

    await loadLatestSalesRunRateMap();

    const urls = ['data/dep_stock.json', './data/dep_stock.json', '/qmaps/data/dep_stock.json'];
    let parsedRows = [];

    for (const u of urls) {
      try {
        const res = await fetch(`${u}?_t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          const headersRef = Array.isArray(json.headers) ? json.headers : DEFAULT_HEADERS;
          const rawArr = Array.isArray(json)
            ? json
            : (Array.isArray(json.records) ? json.records : (Array.isArray(json.rows) ? json.rows : (Array.isArray(json.data) ? json.data : [])));
          parsedRows = rawArr.map(item => normalizeStockRow(item, headersRef)).filter(Boolean);
          break;
        }
      } catch (_) {}
    }

    dsState.rawRecords = parsedRows;

    const access = getUserWarehouseAccess();
    const whSet = new Set();
    const brandSet = new Set();
    parsedRows.forEach(r => {
      const w = String(r['Wh'] || '').trim();
      const b = String(r['Brand'] || '').trim();
      if (w && w !== '-') {
        if (access.isTopMgr || !access.assignedWh || normalizeWhKey(w) === normalizeWhKey(access.assignedWh)) {
          whSet.add(w);
        }
      }
      if (b && b !== '-') brandSet.add(b);
    });

    dsState.optionsCache.wh = Array.from(whSet).sort(compareWarehousesByPriority);
    dsState.optionsCache.brand = sortBrandsByFastMoving(Array.from(brandSet));
    return parsedRows;
  }

  window.runDepStockInquiry = async function () {
    injectDepStockSection();
    applyRoleWarehouseLockUi();

    const overlay = document.getElementById('dsLoadingOverlay');
    const inqBtn = document.getElementById('dsInquiryBtn');
    const inqLbl = document.getElementById('dsInquiryLabel');

    if (overlay) { overlay.classList.remove('hidden'); overlay.style.display = 'flex'; }
    if (inqBtn) inqBtn.disabled = true;
    if (inqLbl) inqLbl.textContent = 'Retrieving...';

    try {
      await Promise.all([
        loadDepStockJson(true),
        loadLatestSalesRunRateMap()
      ]);

      dsState.hasQueried = true;
      applyAllFiltersAndRefreshView();

      const basisEl = document.getElementById('dsRunRateBasisInfo');
      if (basisEl && dsState.runRatePeriodLabel !== '-') {
        basisEl.textContent = `※ Basis: ${dsState.runRatePeriodLabel} • Urutan: Banjarmasin_WH → Batulicin_WH → Hulu Sungai_WH → KA_WH (Fast → Slow Moving)`;
      }

      setStockAssistantPlayEnabled(dsState.filteredRecords.length > 0);
      renderDepStockTableHeader();
      const scrollWrap = document.getElementById('dsTableScrollWrap');
      if (scrollWrap) scrollWrap.scrollTop = 0;
      renderVirtualTableWindow(true);
      updateSummaryBadge();
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal memuat dep_stock.json: ' + err.message, 'error');
    } finally {
      if (overlay) { overlay.classList.add('hidden'); overlay.style.display = 'none'; }
      if (inqBtn) inqBtn.disabled = false;
      if (inqLbl) inqLbl.textContent = 'Inquiry';
    }
  };

  window.resetDepStockViewState = function () {
    window.closeDepStockAssistantOverlay();
    dsState.allAccessibleEnriched = [];
    dsState.filteredRecords = [];
    dsState.intelligence = null;
    dsState.hasQueried = false;
    dsState.lastVRange = { start: -1, end: -1, total: -1 };
    dsState.multiFilters.mutation = '';
    setStockAssistantPlayEnabled(false);

    ['wh', 'brand', 'pc'].forEach(k => {
      dsState.multiFilters[k].clear();
      updateDsMultiButtonLabel(k);
    });

    const mutSel = document.getElementById('dsMutationFilterSelect');
    if (mutSel) mutSel.value = '';

    applyRoleWarehouseLockUi();
    renderDepStockTableHeader();
    renderVirtualTableWindow(true);
    updateSummaryBadge();
  };

  window.exportDepStockCsv = function () {
    if (!dsState.hasQueried || !dsState.filteredRecords.length) {
      if (typeof showToast === 'function') showToast('Klik Inquiry terlebih dahulu sebelum export Excel.', 'warning');
      return;
    }
    const cols = getActiveColumns();
    const headers = cols.map(c => c.label);
    const lines = [
      headers.join(','),
      ...dsState.filteredRecords.map(row =>
        cols.map(col => {
          if (col.type === 'cover') {
            return `"${row._riskStatus === 'NO SALES' ? 'No Sales' : row._coverDays.toFixed(1) + ' WD (' + row._riskStatus + ')'}"`;
          }
          if (col.type === 'mutation') {
            return `"${formatMutationPlainText(row).replace(/"/g, '""')}"`;
          }
          return `"${String(formatCellDisplay(col, row)).replace(/"/g, '""')}"`;
        }).join(',')
      )
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Dep_Stock_Status_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  window.openDepStockStatusView = async function () {
    injectDepStockSection();

    const mainEl = document.querySelector('#appShell main');
    if (mainEl) {
      mainEl.classList.remove('overflow-y-auto');
      mainEl.classList.add('overflow-hidden', 'relative');
    }

    ['utama', 'profile', 'salesreport'].forEach(t => {
      const el = document.getElementById(`tab-${t}`);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
    ['tab-mymenu-viewer', 'tab-database', 'tab-salesdetail', 'tab-distdetail', 'tab-org-chart', 'tab-org-table'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });

    const sec = document.getElementById('tab-depstock');
    if (sec) {
      sec.classList.remove('hidden');
      sec.classList.add('flex');
    }

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) {
      breadcrumb.textContent = 'Dep. Sales MNT. > Dep. Stock Status';
    }

    window.resetDepStockViewState();
    await loadDepStockJson(true);
  };

  // =========================================================================
  // 11. AUTO-CLOSE TAB SAAT PINDAH KE MENU LAIN
  // =========================================================================
  function closeDepStockTabSilently() {
    window.closeDepStockAssistantOverlay();
    const sec = document.getElementById('tab-depstock');
    if (sec && !sec.classList.contains('hidden')) {
      sec.classList.add('hidden');
      sec.classList.remove('flex');
    }
    const subBtn = document.getElementById('qmapsSubMenuDepStockBtn');
    if (subBtn) {
      subBtn.classList.remove('bg-sky-100', 'text-[#0284C7]');
    }
  }

  function installAutoCloseHooks() {
    if (window.__DEP_STOCK_AUTOCLOSE_INSTALLED__) return;
    window.__DEP_STOCK_AUTOCLOSE_INSTALLED__ = true;

    if (typeof window.switchTab === 'function') {
      const origSwitchTab = window.switchTab;
      window.switchTab = function (tabName, ...args) {
        if (tabName !== 'depstock') closeDepStockTabSilently();
        return origSwitchTab.apply(this, [tabName, ...args]);
      };
    }

    if (typeof window.hideAllWorkspaceSections === 'function') {
      const origHideAll = window.hideAllWorkspaceSections;
      window.hideAllWorkspaceSections = function (...args) {
        closeDepStockTabSilently();
        return origHideAll.apply(this, args);
      };
    }

    document.addEventListener('click', (e) => {
      const clickedNav = e.target.closest('[data-sidebar-leaf], [onclick*="switchTab"], [onclick*="openSalesmanSalesDetailView"], [onclick*="openDistributionDetailView"], [onclick*="openOrgChartModule"], [onclick*="openUserManagementModule"]');
      if (clickedNav && !clickedNav.closest('#qmapsMenuDepSalesWrap')) {
        closeDepStockTabSilently();
      }
    }, true);
  }

  installAutoCloseHooks();
  const _origOpenDepStock = window.openDepStockStatusView;
  window.openDepStockStatusView = async function (...args) {
    installAutoCloseHooks();
    if (typeof window.hideAllWorkspaceSections === 'function') {
      window.hideAllWorkspaceSections();
    }
    const subBtn = document.getElementById('qmapsSubMenuDepStockBtn');
    if (subBtn) subBtn.classList.add('bg-sky-100', 'text-[#0284C7]');
    return _origOpenDepStock.apply(this, args);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startSidebarMenuWatcher);
  } else {
    startSidebarMenuWatcher();
  }
})();
