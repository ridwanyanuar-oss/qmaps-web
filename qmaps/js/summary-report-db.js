// =========================================================================
// QMAPS MODULE: REPORT MNT. -> SUMMARY REPORT (DB) [SUPER DATA ANALYSIS]
// File: qmaps/js/summary-report-db.js
// Integrasi Penuh 5 Modul: Cust Detail + Dep Stock + CM EC + Sales Detail + Distribution
// Master Leveling: Org System Proper Case (Amo -> WH -> Channel -> Region -> Salesman)
// =========================================================================
(function () {
  window.__QMAPS_SUMMARY_REPORT_DB_LOADED__ = true;

  const CM_EC_SHEET_ID = '1wMgdwW63cDbhqZV17sx8HM4UiHIYX2hKFhJQl_FwxlY';
  const ROUTING_SHEET_ID = '1UMqNSufnXldksa_9_Gk47iaF7MSQNBdtg_UUCDUqlSI';
  const FALLBACK_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycby7kJHM3ngpVleVvgnS5AkjrMggV77jJAYVzBDyd1K4qph5jEVZyS48j7DxG1ssXGMO/exec';

  const ALLOWED_WH_LIST = ['Banjarmasin_Wh', 'Batulicin_Wh', 'Hulu Sungai_Wh'];
  const ALLOWED_CH_LIST = ['WS', 'NON WS'];

  const dbState = {
    hasQueried: false,
    manifestMonths: [],
    orgUsers: [],
    orgByRegion: {},
    orgByNik: {},
    orgByName: {},
    salesRegionWhFallback: {},
    salesCache: {},
    masterOutlets: [],
    cmEcRows: [],
    depStockRows: [],
    analysisResult: null
  };

  // =========================================================================
  // 1. HELPER NORMALISASI PROPER CASE (ORG SYSTEM), FIELD LOOSE & TANGGAL
  // =========================================================================
  function toTitleCase(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/\b[a-z]/g, ch => ch.toUpperCase())
      .trim();
  }

  function isExcludedKa(whRaw) {
    const c = String(whRaw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    return c === 'KA' || c === 'KAWH';
  }

  function formatProperWh(whRaw) {
    const raw = String(whRaw || '').trim();
    if (!raw || raw === '-') return '';
    const upper = raw.toUpperCase();
    if (upper.startsWith('AMO ') || upper.startsWith('AMO_')) return '';
    const compact = upper.replace(/[^A-Z0-9]/g, '');
    if (compact.includes('BANJARMASIN')) return 'Banjarmasin_Wh';
    if (compact.includes('BATULICIN')) return 'Batulicin_Wh';
    if (compact.includes('HULUSUNGAI')) return 'Hulu Sungai_Wh';
    return '';
  }

  function formatProperAmo(amoRaw) {
    const raw = String(amoRaw || '').trim();
    if (!raw || raw === '-') return 'Banjarmasin';
    return toTitleCase(raw);
  }

  function normalizeChGroup(chRaw) {
    const clean = String(chRaw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    return (clean === 'WS' || clean.includes('WHOLESALER')) ? 'WS' : 'NON WS';
  }

  function compareWhOrder(a, b) {
    const iA = ALLOWED_WH_LIST.indexOf(a);
    const iB = ALLOWED_WH_LIST.indexOf(b);
    return (iA === -1 ? 99 : iA) - (iB === -1 ? 99 : iB);
  }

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

  function parseNum(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    const s = String(val ?? '').trim();
    if (!s) return 0;
    const cleaned = /,\d{1,4}$/.test(s) && !s.includes('.') ? s.replace(',', '.') : s.replace(/,/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  }

  function normalizeCodeKey(codeRaw) {
    const s = String(codeRaw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
    if (!s) return '';
    return /^\d+$/.test(s) ? String(Number(s)) : s;
  }

  function parseAnyDate(raw, hintYm = '') {
    const s = String(raw || '').trim();
    if (!s) return { iso: hintYm ? `${hintYm}-01` : '', ym: hintYm };

    const gviz = s.match(/^Date\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})\)/i);
    if (gviz) {
      const y = gviz[1];
      const m = String(Number(gviz[2]) + 1).padStart(2, '0');
      const d = String(Number(gviz[3])).padStart(2, '0');
      return { iso: `${y}-${m}-${d}`, ym: `${y}-${m}` };
    }

    const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (iso) {
      const y = iso[1];
      const m = iso[2].padStart(2, '0');
      const d = iso[3].padStart(2, '0');
      return { iso: `${y}-${m}-${d}`, ym: `${y}-${m}` };
    }

    const slash = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (slash) {
      const p1 = Number(slash[1]);
      const p2 = Number(slash[2]);
      const y = slash[3];
      const hintM = hintYm ? Number(hintYm.slice(5, 7)) : 0;
      let m = p1;
      let d = p2;
      if (p1 > 12) { d = p1; m = p2; }
      else if (hintM && p2 === hintM && p1 !== hintM) { d = p1; m = p2; }
      return { iso: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, ym: `${y}-${String(m).padStart(2, '0')}` };
    }

    return { iso: '', ym: hintYm };
  }

  function countWorkingDaysMonToSat(year, month1Based, upToDay = null) {
    const daysInMonth = new Date(year, month1Based, 0).getDate();
    const limit = upToDay !== null ? Math.min(daysInMonth, Math.max(1, upToDay)) : daysInMonth;
    let wd = 0;
    for (let d = 1; d <= limit; d++) {
      if (new Date(year, month1Based - 1, d).getDay() !== 0) wd++;
    }
    return { wd, daysInMonth };
  }

  // =========================================================================
  // 2. LOADER MASTER ORG SYSTEM (PROPER CASE: AMO -> WH -> REGION -> SALESMAN)
  // =========================================================================
  async function loadMasterOrgSystem() {
    if (dbState.orgUsers.length > 0 && Object.keys(dbState.orgByRegion).length > 0) return;

    const register = (nikRaw, regRaw, whRaw, amoRaw, nameRaw, posRaw) => {
      let nik = String(nikRaw || '').trim();
      let reg = String(regRaw || '').trim().toUpperCase();
      if (nik && reg && !/^\d+$/.test(nik) && /^\d+$/.test(reg)) {
        const tmp = nik; nik = reg; reg = tmp.toUpperCase();
      }

      if (isExcludedKa(whRaw)) {
        if (reg && reg !== '-') dbState.orgByRegion[reg] = { isKa: true };
        if (nik && nik !== '-') dbState.orgByNik[nik] = { isKa: true };
        return;
      }

      const wh = formatProperWh(whRaw);
      if (!wh) return;
      const amo = formatProperAmo(amoRaw);
      const name = toTitleCase(nameRaw || '-');
      const pos = toTitleCase(posRaw || 'Salesman');

      const entry = { amo, wh, region: reg || '-', nik: nik || '-', name, position: pos, isKa: false };
      dbState.orgUsers.push(entry);
      if (reg && reg !== '-' && reg !== 'REGION') dbState.orgByRegion[reg] = entry;
      if (nik && nik !== '-' && nik !== 'NIK') {
        dbState.orgByNik[nik] = entry;
        if (/^\d+$/.test(nik)) dbState.orgByNik[String(Number(nik))] = entry;
      }
      const nameUp = name.toUpperCase();
      if (nameUp && nameUp !== '-' && !nameUp.includes('BACKUP') && !nameUp.includes('VACANT')) {
        dbState.orgByName[nameUp] = entry;
      }
    };

    // Sumber 1: Google Sheet Org System (Tab: Lvl)
    try {
      const gvizUrl = `https://docs.google.com/spreadsheets/d/${ROUTING_SHEET_ID}/gviz/tq?tqx=out:json&sheet=Lvl&headers=1&_t=${Date.now()}`;
      const res = await fetch(gvizUrl, { cache: 'no-store' });
      if (res.ok) {
        const txt = await res.text();
        const m = txt.match(/google\.visualization\.Query\.setResponse\(([\s\S]+?)\);?\s*$/);
        if (m) {
          const table = JSON.parse(m[1])?.table || {};
          const cols = (table.cols || []).map(c => String(c.label || '').trim().toUpperCase());
          const rows = table.rows || [];

          const idxAmo = cols.findIndex(h => h === 'AMO');
          const idxWh = cols.findIndex(h => h === 'WH' || h === 'WAREHOUSE');
          const idxPos = cols.findIndex(h => h === 'POSITION' || h === 'JABATAN' || h === 'LVL');
          const idxReg = cols.findIndex(h => h === 'REGION' || h === 'REG');
          const idxNik = cols.findIndex(h => h === 'NIK' || h === 'NIK SR' || h === 'NIK_SR');
          const idxName = cols.findIndex(h => h === 'NAME SR' || h === 'NAME' || h === 'NAMA SR');

          rows.forEach(r => {
            const c = r.c || [];
            const v = (idx, def) => {
              const i = idx !== -1 ? idx : def;
              return (i >= 0 && c[i]) ? String(c[i].f ?? c[i].v ?? '').trim() : '';
            };
            register(v(idxNik, 4), v(idxReg, 3), v(idxWh, 1), v(idxAmo, 0), v(idxName, 5), v(idxPos, 2));
          });
        }
      }
    } catch (_) {}

    // Sumber 2: D1 /api/org-structure
    if (Object.keys(dbState.orgByRegion).length === 0) {
      try {
        const res = await fetch('https://ktng.asia/api/org-structure');
        const json = await res.json();
        const list = Array.isArray(json) ? json : (json?.users || json?.rows || json?.data || []);
        list.forEach(u => register(u.nik, u.region, u.wh, u.amo, u.name_sr || u.name, u.position || u.jabatan));
      } catch (_) {}
    }
  }

  // =========================================================================
  // 3. LOADER 5 PILAR DATA (CUST DETAIL, DEP STOCK, CM EC, SALES, DISTRIBUTION)
  // =========================================================================
  async function loadCustDetailMaster() {
    if (dbState.masterOutlets.length > 0) return dbState.masterOutlets;

    let rawList = [];
    for (const url of [
      'https://ktng.asia/api/customers?limit=15000&includeRaw=1&all=1',
      'https://ktng.asia/api/customers?limit=10000&includeRaw=1&all=1'
    ]) {
      try {
        const res = await fetch(url);
        const json = await res.json();
        const arr = Array.isArray(json) ? json : (json?.customers || json?.rows || json?.data || []);
        if (arr.length > 0) {
          rawList = arr;
          break;
        }
      } catch (_) {}
    }

    if (rawList.length === 0 && typeof state !== 'undefined' && Array.isArray(state.outlets)) {
      rawList = state.outlets;
    }

    dbState.masterOutlets = rawList.map((c, idx) => {
      let rawObj = {};
      if (c && typeof c.raw === 'string') { try { rawObj = JSON.parse(c.raw); } catch (_) {} }
      else if (c && typeof c.raw === 'object' && c.raw !== null) rawObj = c.raw;
      const m = { ...rawObj, ...c };

      const rawWh = getFieldLoose(m, ['wh', 'Wh', 'WH', 'ws_name', 'Ws. Name', 'warehouse', 'amo', 'AMO'], '');
      if (isExcludedKa(rawWh)) return null;

      const reg = String(getFieldLoose(m, ['region', 'Region', 'REGION', 'reg', 'area'], '-')).trim().toUpperCase();
      const org = dbState.orgByRegion[reg];
      if (org && org.isKa) return null;

      const salesFbWh = dbState.salesRegionWhFallback[reg];
      const wh = formatProperWh(rawWh) || (org ? org.wh : '') || salesFbWh || '';
      if (!wh) return null;

      const code = normalizeCodeKey(getFieldLoose(m, ['cust_code', 'customer_code', 'Customer Code', 'CUST_CODE', 'code', 'id'], '')) || `CUST_${idx}`;
      const name = toTitleCase(getFieldLoose(m, ['cust_name', 'customer_name', 'Customer Name', 'name', 'outlet_name'], '-'));
      const ch = normalizeChGroup(getFieldLoose(m, ['ch', 'CH', 'channel', 'Channel', 'outlet_type'], 'NON WS'));
      const statusRaw = String(getFieldLoose(m, ['status', 'Status', 'active_status'], 'ACTIVE')).toUpperCase();

      return {
        wh,
        amo: org ? org.amo : 'Banjarmasin',
        region: reg || '-',
        ch,
        custCode: code,
        custName: name,
        isInactiveMaster: statusRaw.includes('NON') || statusRaw.includes('INACTIVE') || statusRaw.includes('CLOSE')
      };
    }).filter(Boolean);

    return dbState.masterOutlets;
  }

  async function loadDepStockData() {
    if (dbState.depStockRows.length > 0) return dbState.depStockRows;

    let rawStock = [];
    // 1. Cek jika modul Dep. Stock Status sudah memiliki data di memori
    if (typeof window.__DEP_STOCK_CACHE__ === 'object' && Array.isArray(window.__DEP_STOCK_CACHE__.rows) && window.__DEP_STOCK_CACHE__.rows.length > 0) {
      rawStock = window.__DEP_STOCK_CACHE__.rows;
    }

    // 2. Cek endpoint D1 / JSON lokal
    if (rawStock.length === 0) {
      for (const url of [
        'https://ktng.asia/api/dep-stock',
        'https://ktng.asia/api/stock',
        'data/dep_stock.json',
        './data/dep_stock.json',
        '/qmaps/data/dep_stock.json'
      ]) {
        try {
          const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}_t=${Date.now()}`);
          if (!res.ok) continue;
          const json = await res.json();
          const list = Array.isArray(json) ? json : (json.records || json.rows || json.stock || json.data || []);
          if (list.length > 0) {
            rawStock = list;
            break;
          }
        } catch (_) {}
      }
    }

    // 3. Cek Google Apps Script (?action=getDepStock)
    if (rawStock.length === 0) {
      try {
        const apiUrl = (typeof state !== 'undefined' && state.customApiUrl) ? state.customApiUrl : FALLBACK_APPS_SCRIPT_URL;
        const res = await fetch(`${apiUrl}?action=getDepStock&_t=${Date.now()}`);
        const json = await res.json();
        const list = Array.isArray(json) ? json : (json.records || json.rows || json.stock || json.data || []);
        if (list.length > 0) rawStock = list;
      } catch (_) {}
    }

    dbState.depStockRows = rawStock.map(item => {
      const rawWh = getFieldLoose(item, ['wh', 'Wh', 'WH', 'warehouse', 'Ws. Name', 'depo', 'Depo', 'location'], '');
      if (isExcludedKa(rawWh)) return null;
      const wh = formatProperWh(rawWh);
      if (!wh) return null;

      const brand = String(getFieldLoose(item, ['brand', 'Brand', 'sku', 'SKU', 'item_name', 'product'], '-')).trim();
      const factory = String(getFieldLoose(item, ['factory', 'FACTORY', 'principal'], 'TSPM')).trim().toUpperCase();
      const pack = parseNum(getFieldLoose(item, ['qty_pack', 'stock_pack', 'pack', 'Pack', 'qty', 'Qty', 'closing_stock', 'ending_stock', 'saldo_akhir'], 0));
      const bio = parseNum(getFieldLoose(item, ['bio', 'stock_bio', 'Bio'], 0)) || (pack * 0.0016);

      return { wh, brand, factory, pack, bio };
    }).filter(x => x && (x.pack > 0 || x.bio > 0));

    return dbState.depStockRows;
  }

  async function loadCmEcData() {
    if (dbState.cmEcRows.length > 0) return dbState.cmEcRows;
    try {
      const gvizUrl = `https://docs.google.com/spreadsheets/d/${CM_EC_SHEET_ID}/gviz/tq?tqx=out:json&sheet=Sheet1&headers=1&_t=${Date.now()}`;
      const res = await fetch(gvizUrl, { cache: 'no-store' });
      const txt = await res.text();
      const m = txt.match(/google\.visualization\.Query\.setResponse\(([\s\S]+?)\);?\s*$/);
      if (m) {
        const rows = JSON.parse(m[1])?.table?.rows || [];
        dbState.cmEcRows = rows.map(r => {
          const c = r.c || [];
          const val = (i) => c[i]?.f ?? c[i]?.v ?? '';
          const dt = parseAnyDate(val(0));
          const reg = String(val(3) || '').trim().toUpperCase();
          const nik = String(val(4) || '').trim();
          const empNameRaw = String(val(5) || '').trim();
          const empUp = empNameRaw.toUpperCase();

          const org = dbState.orgByNik[nik]
            || dbState.orgByRegion[reg]
            || (!empUp.includes('BACKUP') ? dbState.orgByName[empUp] : null);

          if (org && org.isKa) return null;
          const wh = (org && org.wh) ? org.wh : (dbState.salesRegionWhFallback[reg] || '');
          if (!wh || !ALLOWED_WH_LIST.includes(wh)) return null;

          return {
            iso: dt.iso,
            ym: dt.ym,
            amo: org ? org.amo : formatProperAmo(val(2)),
            wh,
            region: reg || '-',
            nik: nik || '-',
            empName: toTitleCase(empNameRaw || '-'),
            ch: normalizeChGroup(val(14) || val(13)),
            tetap: parseNum(val(6)),
            cm: parseNum(val(11)),
            ec: parseNum(val(12)),
            volPack: parseNum(val(16)),
            salesPrice: parseNum(val(17))
          };
        }).filter(Boolean);
      }
    } catch (_) {}
    return dbState.cmEcRows;
  }

  async function loadSalesManifestAndMonth(ym) {
    if (dbState.manifestMonths.length === 0) {
      for (const u of ['data/sales_manifest.json', './data/sales_manifest.json', '/qmaps/data/sales_manifest.json']) {
        try {
          const res = await fetch(`${u}?_t=${Date.now()}`, { cache: 'no-store' });
          if (res.ok) {
            const txt = await res.text();
            const matches = txt.match(/20\d{2}-(?:0[1-9]|1[0-2])/g);
            if (matches && matches.length > 0) {
              dbState.manifestMonths = Array.from(new Set(matches)).sort();
              break;
            }
          }
        } catch (_) {}
      }
      if (dbState.manifestMonths.length === 0) dbState.manifestMonths = ['2026-12'];
    }
    if (!ym) return [];
    if (dbState.salesCache[ym]) return dbState.salesCache[ym];

    const headersFallback = ['Ws. Name', 'CH', 'Region', 'Sales Date', 'Customer Code', 'Customer Name', 'Brand', 'Sales Qty.', 'Sales Price', 'Bio', 'FACTORY', 'FAM'];
    for (const u of [`data/sales_${ym}.json`, `./data/sales_${ym}.json`, `/qmaps/data/sales_${ym}.json`]) {
      try {
        const res = await fetch(u);
        if (!res.ok) continue;
        const json = await res.json();
        const headers = Array.isArray(json.headers) ? json.headers : headersFallback;
        const rawArr = Array.isArray(json) ? json : (json.records || json.rows || json.data || []);
        const parsed = rawArr.map(item => {
          let obj = item;
          if (Array.isArray(item)) {
            obj = {};
            for (let h = 0; h < headers.length; h++) obj[headers[h]] = item[h];
          }
          const rawWh = obj['Ws. Name'] || obj['Wh'];
          if (isExcludedKa(rawWh)) return null;
          const wh = formatProperWh(rawWh);
          if (!wh) return null;

          const reg = String(obj['Region'] || '-').trim().toUpperCase();
          if (reg && reg !== '-' && !dbState.salesRegionWhFallback[reg]) {
            dbState.salesRegionWhFallback[reg] = wh;
          }

          const dt = parseAnyDate(obj['Sales Date'], ym);
          return {
            wh,
            ch: normalizeChGroup(obj['CH']),
            region: reg,
            iso: dt.iso,
            ym: dt.ym || ym,
            custCode: normalizeCodeKey(obj['Customer Code']),
            custName: toTitleCase(obj['Customer Name'] || '-'),
            brand: String(obj['Brand'] || '-').trim(),
            factory: String(obj['FACTORY'] || 'TSPM').trim().toUpperCase(),
            fam: String(obj['FAM'] || '-').trim().toUpperCase(),
            qty: parseNum(obj['Sales Qty.']),
            price: parseNum(obj['Sales Price']),
            bio: parseNum(obj['Bio'])
          };
        }).filter(Boolean);
        dbState.salesCache[ym] = parsed;
        return parsed;
      } catch (_) {}
    }
    dbState.salesCache[ym] = [];
    return [];
  }

  // =========================================================================
  // 4. SUPER DATA ANALYSIS ENGINE (5 PILAR + CHANNEL + REGION + SALESMAN + SKU)
  // =========================================================================
  function createWhChannelBucket(label, wh, ch, rowType) {
    return {
      label,
      wh,
      ch,
      rowType,
      masterOutlets: new Set(),
      activeOutlets: new Set(),
      tspmOutlets: new Set(),
      histBio: 0,
      currBio: 0,
      currPack: 0,
      currAmt: 0,
      tspmBio: 0,
      partnerBio: 0,
      tetap: 0,
      cm: 0,
      ec: 0,
      cmVolPack: 0,
      stockPack: 0,
      stockBio: 0
    };
  }

  function runSuperSynthesisEngine(params) {
    const { targetYm, prevYm, whFilter, chFilter, currentSales, prevSales, cmEcRows, masterOutlets, depStockRows } = params;

    const filterRow = (r) => {
      if (whFilter !== 'ALL' && r.wh !== whFilter) return false;
      if (chFilter !== 'ALL' && r.ch !== chFilter) return false;
      return true;
    };

    const curS = currentSales.filter(filterRow);
    const prvS = prevSales.filter(filterRow);
    const curCm = cmEcRows.filter(r => r.ym === targetYm && filterRow(r));
    const mOut = masterOutlets.filter(filterRow);
    const dStk = depStockRows.filter(r => (whFilter === 'ALL' || r.wh === whFilter));

    const whListToUse = whFilter === 'ALL' ? ALLOWED_WH_LIST : [whFilter];
    const chListToUse = chFilter === 'ALL' ? ALLOWED_CH_LIST : [chFilter];

    const whTree = {};
    whListToUse.forEach(w => {
      whTree[w] = {
        main: createWhChannelBucket(w, w, 'ALL', 'WH'),
        byCh: {
          'WS': createWhChannelBucket('WS', w, 'WS', 'WH_CH'),
          'NON WS': createWhChannelBucket('NON WS', w, 'NON WS', 'WH_CH')
        }
      };
    });

    const grandTree = {
      main: createWhChannelBucket('★ TOTAL AMO', 'ALL', 'ALL', 'GRAND'),
      byCh: {
        'WS': createWhChannelBucket('Total WS', 'ALL', 'WS', 'GRAND_CH'),
        'NON WS': createWhChannelBucket('Total NON WS', 'ALL', 'NON WS', 'GRAND_CH')
      }
    };

    const regionAcc = {};
    const salesmanAcc = {};
    const brandAcc = {};
    const prevBrandBio = {};

    const ensureRegion = (wh, reg, ch) => {
      const k = `${wh}||${reg}||${ch}`;
      if (!regionAcc[k]) {
        const org = dbState.orgByRegion[reg];
        regionAcc[k] = {
          wh,
          region: reg,
          ch,
          srName: org ? org.name : '-',
          masterOutlets: new Set(),
          activeOutlets: new Set(),
          histBio: 0,
          currBio: 0,
          currPack: 0,
          tetap: 0,
          cm: 0,
          ec: 0,
          cmVolPack: 0
        };
      }
      return regionAcc[k];
    };

    const ensureSalesman = (wh, reg, nik, empName) => {
      const k = `${wh}||${reg}||${nik}`;
      if (!salesmanAcc[k]) {
        salesmanAcc[k] = {
          wh,
          region: reg,
          nik,
          empName,
          tetap: 0,
          cm: 0,
          ec: 0,
          volPack: 0,
          salesPrice: 0,
          days: 0
        };
      }
      return salesmanAcc[k];
    };

    // 1. Master Customer Inquiry
    mOut.forEach(o => {
      if (whTree[o.wh]) {
        whTree[o.wh].main.masterOutlets.add(o.custCode);
        whTree[o.wh].byCh[o.ch].masterOutlets.add(o.custCode);
      }
      grandTree.main.masterOutlets.add(o.custCode);
      grandTree.byCh[o.ch].masterOutlets.add(o.custCode);
      if (o.region && o.region !== '-') {
        ensureRegion(o.wh, o.region, o.ch).masterOutlets.add(o.custCode);
      }
    });

    // 2. Historical Sales (Bulan Sebelumnya)
    prvS.forEach(s => {
      if (whTree[s.wh]) {
        whTree[s.wh].main.histBio += s.bio;
        whTree[s.wh].byCh[s.ch].histBio += s.bio;
      }
      grandTree.main.histBio += s.bio;
      grandTree.byCh[s.ch].histBio += s.bio;
      if (s.region && s.region !== '-') {
        ensureRegion(s.wh, s.region, s.ch).histBio += s.bio;
      }
      if (s.brand && s.brand !== '-') {
        prevBrandBio[s.brand] = (prevBrandBio[s.brand] || 0) + s.bio;
      }
    });

    // 3. Current Sales & Distribution
    curS.forEach(s => {
      const isPartner = s.factory.includes('PARTNER');
      const applySale = (bkt) => {
        bkt.currBio += s.bio;
        bkt.currPack += s.qty;
        bkt.currAmt += s.price;
        if (isPartner) bkt.partnerBio += s.bio;
        else bkt.tspmBio += s.bio;
        if (s.custCode) {
          bkt.activeOutlets.add(s.custCode);
          if (!isPartner) bkt.tspmOutlets.add(s.custCode);
        }
      };

      if (whTree[s.wh]) {
        applySale(whTree[s.wh].main);
        applySale(whTree[s.wh].byCh[s.ch]);
      }
      applySale(grandTree.main);
      applySale(grandTree.byCh[s.ch]);

      if (s.region && s.region !== '-') {
        const rg = ensureRegion(s.wh, s.region, s.ch);
        rg.currBio += s.bio;
        rg.currPack += s.qty;
        if (s.custCode) rg.activeOutlets.add(s.custCode);
      }

      if (s.brand && s.brand !== '-') {
        if (!brandAcc[s.brand]) {
          brandAcc[s.brand] = {
            brand: s.brand,
            factory: s.factory,
            fam: s.fam,
            isNpl: !prevBrandBio[s.brand],
            currBio: 0,
            currPack: 0,
            outlets: new Set(),
            stockPack: 0
          };
        }
        brandAcc[s.brand].currBio += s.bio;
        brandAcc[s.brand].currPack += s.qty;
        if (s.custCode) brandAcc[s.brand].outlets.add(s.custCode);
      }
    });

    // 4. CM EC Report
    curCm.forEach(c => {
      const applyCm = (bkt) => {
        bkt.tetap += c.tetap;
        bkt.cm += c.cm;
        bkt.ec += c.ec;
        bkt.cmVolPack += c.volPack;
      };
      if (whTree[c.wh]) {
        applyCm(whTree[c.wh].main);
        applyCm(whTree[c.wh].byCh[c.ch]);
      }
      applyCm(grandTree.main);
      applyCm(grandTree.byCh[c.ch]);

      if (c.region && c.region !== '-') {
        const rg = ensureRegion(c.wh, c.region, c.ch);
        rg.tetap += c.tetap;
        rg.cm += c.cm;
        rg.ec += c.ec;
        rg.cmVolPack += c.volPack;
      }

      const sm = ensureSalesman(c.wh, c.region, c.nik, c.empName);
      sm.tetap += c.tetap;
      sm.cm += c.cm;
      sm.ec += c.ec;
      sm.volPack += c.volPack;
      sm.salesPrice += c.salesPrice;
      sm.days += 1;
    });

    // 5. Dep. Stock Status
    dStk.forEach(st => {
      if (whTree[st.wh]) {
        whTree[st.wh].main.stockPack += st.pack;
        whTree[st.wh].main.stockBio += st.bio;
      }
      grandTree.main.stockPack += st.pack;
      grandTree.main.stockBio += st.bio;

      if (st.brand && st.brand !== '-') {
        if (!brandAcc[st.brand]) {
          brandAcc[st.brand] = {
            brand: st.brand,
            factory: st.factory,
            fam: '-',
            isNpl: false,
            currBio: 0,
            currPack: 0,
            outlets: new Set(),
            stockPack: 0
          };
        }
        brandAcc[st.brand].stockPack += st.pack;
      }
    });

    // Hitung Hari Kerja Senin-Sabtu untuk Predictive EOM
    const [yr, mo] = targetYm.split('-').map(Number);
    const maxIso = curS.reduce((mx, r) => (r.iso > mx ? r.iso : mx), `${targetYm}-01`);
    const curDay = Number(maxIso.slice(8, 10)) || 15;
    const { wd: totalWd } = countWorkingDaysMonToSat(yr, mo, null);
    const { wd: elapsedWd } = countWorkingDaysMonToSat(yr, mo, curDay);
    const safeElapsedWd = Math.max(1, elapsedWd);

    const finalizeBucket = (b) => {
      const mCnt = b.masterOutlets.size;
      const aCnt = b.activeOutlets.size;
      const denom = Math.max(mCnt, aCnt, 1);
      const activePct = (aCnt / denom) * 100;
      const pctCm = b.tetap > 0 ? (b.cm / b.tetap) * 100 : 0;
      const pctEc = b.cm > 0 ? (b.ec / b.cm) * 100 : 0;
      const dropsize = b.ec > 0 ? (b.cmVolPack / b.ec) : (aCnt > 0 ? b.currPack / aCnt : 0);
      const predEomBio = elapsedWd >= totalWd ? b.currBio : ((b.currBio / safeElapsedWd) * totalWd);
      const momGrowthPct = b.histBio > 0 ? ((predEomBio - b.histBio) / b.histBio) * 100 : 0;
      const avgDailyPack = b.currPack / safeElapsedWd;
      const doiDays = avgDailyPack > 0 ? (b.stockPack / avgDailyPack) : 0;

      return {
        ...b,
        masterCnt: mCnt,
        activeCnt: aCnt,
        activePct,
        pctCm,
        pctEc,
        dropsize,
        predEomBio,
        momGrowthPct,
        doiDays
      };
    };

    const flatTrajectoryRows = [];
    const whOnlySummaries = [];
    whListToUse.forEach(w => {
      const mainFinal = finalizeBucket(whTree[w].main);
      whOnlySummaries.push(mainFinal);
      flatTrajectoryRows.push(mainFinal);
      chListToUse.forEach(ch => {
        const subFinal = finalizeBucket(whTree[w].byCh[ch]);
        subFinal.csvLabel = `${w} - ${ch}`;
        flatTrajectoryRows.push(subFinal);
      });
    });

    const grandFinal = finalizeBucket(grandTree.main);
    flatTrajectoryRows.push(grandFinal);
    chListToUse.forEach(ch => {
      const subFinal = finalizeBucket(grandTree.byCh[ch]);
      subFinal.csvLabel = `TOTAL AMO - ${ch}`;
      flatTrajectoryRows.push(subFinal);
    });

    // Rincian Level Region
    const regionRows = Object.values(regionAcc)
      .map(r => {
        const mCnt = r.masterOutlets.size;
        const aCnt = r.activeOutlets.size;
        const denom = Math.max(mCnt, aCnt, 1);
        const activePct = (aCnt / denom) * 100;
        const pctEc = r.cm > 0 ? (r.ec / r.cm) * 100 : 0;
        const dropsize = r.ec > 0 ? (r.cmVolPack / r.ec) : 0;
        const predBio = elapsedWd >= totalWd ? r.currBio : ((r.currBio / safeElapsedWd) * totalWd);
        return { ...r, masterCnt: mCnt, activeCnt: aCnt, activePct, pctEc, dropsize, predBio };
      })
      .sort((a, b) => compareWhOrder(a.wh, b.wh) || b.currBio - a.currBio);

    // Rincian Level Salesman
    const salesmanRows = Object.values(salesmanAcc)
      .map(s => {
        const pctCm = s.tetap > 0 ? (s.cm / s.tetap) * 100 : 0;
        const pctEc = s.cm > 0 ? (s.ec / s.cm) * 100 : 0;
        const dropsize = s.ec > 0 ? (s.volPack / s.ec) : 0;
        return { ...s, pctCm, pctEc, dropsize };
      })
      .sort((a, b) => b.volPack - a.volPack);

    // Rincian Brand & Dep. Stock
    const totalMasterAll = Math.max(grandFinal.masterCnt, grandFinal.activeCnt, 1);
    const brandRows = Object.values(brandAcc)
      .map(b => {
        const histBio = prevBrandBio[b.brand] || 0;
        const predBio = elapsedWd >= totalWd ? b.currBio : ((b.currBio / safeElapsedWd) * totalWd);
        const distPct = (b.outlets.size / totalMasterAll) * 100;
        const avgDailyPack = b.currPack / safeElapsedWd;
        const doiDays = avgDailyPack > 0 ? (b.stockPack / avgDailyPack) : 0;
        return {
          ...b,
          outletCnt: b.outlets.size,
          distPct,
          histBio,
          predBio,
          doiDays
        };
      })
      .sort((a, b) => (a.isNpl === b.isNpl ? b.currBio - a.currBio : (a.isNpl ? -1 : 1)));

    // Risk Mitigation & Opportunity Analysis
    const risks = [];
    const opportunities = [];

    whOnlySummaries.forEach(w => {
      if (w.stockPack > 0 && w.doiDays < 7) {
        risks.push({
          level: 'CRITICAL',
          area: w.wh,
          pillar: 'Dep. Stock',
          issue: `Ketahanan stok (DOI) ${w.wh} hanya ${w.doiDays.toFixed(1)} hari (${Math.round(w.stockPack).toLocaleString('id-ID')} Pack).`,
          mitigation: `Segera terbitkan DO / mutasi stok ke ${w.wh} sebelum terjadi Out-of-Stock.`
        });
      }
      if (w.pctEc > 0 && w.pctEc < 82) {
        risks.push({
          level: 'HIGH',
          area: w.wh,
          pillar: 'CM EC Report',
          issue: `Strike Rate (%EC) ${w.wh} berada di ${w.pctEc.toFixed(1)}% (CM ${w.cm.toLocaleString('id-ID')} vs EC ${w.ec.toLocaleString('id-ID')}).`,
          mitigation: `Lakukan coaching rute pada SR dengan %EC < 75% dan fokus konversi kunjungan CM menjadi order.`
        });
      }
      if (w.masterCnt > 0 && w.activePct < 65) {
        risks.push({
          level: 'MEDIUM',
          area: w.wh,
          pillar: 'Cust & Distribution',
          issue: `Outlet Active ${w.wh} baru ${w.activePct.toFixed(1)}% (${w.masterCnt - w.activeCnt} outlet belum order).`,
          mitigation: `Distribusikan daftar outlet pasif per Region untuk kunjungan reaktivasi minggu ini.`
        });
      }
      if (w.histBio > 0 && w.momGrowthPct < -5) {
        risks.push({
          level: 'HIGH',
          area: w.wh,
          pillar: 'Sales Trajectory',
          issue: `Proyeksi EOM ${w.wh} (${w.predEomBio.toFixed(1)} Bio) berpotensi turun ${Math.abs(w.momGrowthPct).toFixed(1)}% vs ${prevYm} (${w.histBio.toFixed(1)} Bio).`,
          mitigation: `Kejar gap ${(w.histBio - w.predEomBio).toFixed(1)} Bio pada sisa ${Math.max(0, totalWd - elapsedWd)} hari kerja melalui dorongan order WS.`
        });
      }
    });

    const lowEcSalesmen = salesmanRows.filter(s => s.cm >= 50 && s.pctEc < 70).slice(0, 3);
    if (lowEcSalesmen.length > 0) {
      risks.push({
        level: 'MEDIUM',
        area: 'Field Force (SR)',
        pillar: 'CM EC Productivity',
        issue: `${lowEcSalesmen.length} SR memiliki konversi EC rendah: ${lowEcSalesmen.map(s => `${s.empName} [${s.region}] (${s.pctEc.toFixed(1)}%)`).join(', ')}.`,
        mitigation: `Lakukan joint-visit supervisor pada rute SR tersebut untuk mengecek ketersediaan stok & harga jual outlet.`
      });
    }

    const nplBrands = brandRows.filter(b => b.isNpl);
    if (nplBrands.length > 0) {
      opportunities.push({
        area: 'All Warehouse',
        pillar: 'Distribution (NPL)',
        potential: `Terdapat ${nplBrands.length} brand baru NPL (${nplBrands.map(b => `${b.brand}: dist ${b.distPct.toFixed(1)}%`).join(', ')}) dengan ruang ekspansi outlet luas.`,
        actionPlan: `Wajibkan penawaran SKU NPL pada setiap EC di ${whListToUse.join(', ')} untuk mengejar distribusi > 50%.`
      });
    }

    const sortedDrop = [...whOnlySummaries].sort((a, b) => b.dropsize - a.dropsize);
    if (sortedDrop.length >= 2 && sortedDrop[0].dropsize > sortedDrop[sortedDrop.length - 1].dropsize) {
      const topW = sortedDrop[0];
      const botW = sortedDrop[sortedDrop.length - 1];
      opportunities.push({
        area: botW.wh,
        pillar: 'Dropsize & Volume',
        potential: `Dropsize ${botW.wh} (${botW.dropsize.toFixed(1)} Pack) masih di bawah ${topW.wh} (${topW.dropsize.toFixed(1)} Pack).`,
        actionPlan: `Terapkan paket bundling SKU fast-moving di ${botW.wh} untuk menaikkan rata-rata volume per transaksi.`
      });
    }

    const tspmShare = grandFinal.currBio > 0 ? (grandFinal.tspmBio / grandFinal.currBio) * 100 : 0;
    opportunities.push({
      area: 'Amo Banjarmasin',
      pillar: 'Portfolio & Channel Mix',
      potential: `Kontribusi TSPM mencapai ${tspmShare.toFixed(1)}% (${grandFinal.tspmBio.toFixed(2)} Bio) vs Partner ${(100 - tspmShare).toFixed(1)}% (${grandFinal.partnerBio.toFixed(2)} Bio).`,
      actionPlan: `Kunci stok & kredit limit outlet WS utama sembari menjaga pemerataan distribusi ritel NON WS.`
    });

    return {
      targetYm,
      prevYm,
      elapsedWd,
      totalWd,
      flatTrajectoryRows,
      whOnlySummaries,
      grandFinal,
      regionRows,
      salesmanRows,
      brandRows,
      risks,
      opportunities
    };
  }

  // =========================================================================
  // 5. INJECT WORKSPACE UI (SUPER DETAIL MULTI-TABEL + SUB-TAB NAVIGASI)
  // =========================================================================
  function injectSummaryReportDbSection() {
    if (document.getElementById('tab-summarydb')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const section = document.createElement('section');
    section.id = 'tab-summarydb';
    section.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2 gap-1.5 bg-[#F1F5F9]';
    section.innerHTML = `
      <!-- Header Toolbar -->
      <div class="bg-[#0F294A] text-white border border-slate-700 rounded-xs px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0 shadow-xs">
        <div class="flex items-center gap-2">
          <span class="px-2 py-0.5 bg-amber-400 text-slate-950 font-black text-[10px] rounded-xs uppercase">SUPER DATA ANALYSIS</span>
          <span class="text-[12px] font-extrabold tracking-wide">Summary Report (DB) • 5-Module Integrated Intelligence</span>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" id="sumDbInquiryBtn" onclick="runSummaryReportDbAnalysis()"
            class="px-3 py-1 bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-[10.5px] rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs">
            <span>🔍</span><span id="sumDbInquiryLabel">Run Super Analysis</span>
          </button>
          <button type="button" onclick="exportSummaryDbReportCsv()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-800 text-[10.5px] font-bold rounded-xs cursor-pointer">
            Excel
          </button>
          <button type="button" onclick="switchTab('utama')"
            class="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white text-[10.5px] font-bold rounded-xs cursor-pointer">
            Close
          </button>
        </div>
      </div>

      <!-- Filter Bar Master Leveling (Org System Proper Case) -->
      <div class="bg-white border border-slate-300 rounded-xs p-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5">
          <label class="w-16 text-right font-bold text-slate-700 shrink-0">Periode</label>
          <select id="sumDbFilterMonth" class="w-full px-2 py-1 bg-[#FFF9DB] border border-amber-400 rounded-xs font-extrabold text-slate-800"></select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-16 text-right font-bold text-slate-700 shrink-0">WH (Org)</label>
          <select id="sumDbFilterWh" class="w-full px-2 py-1 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800">
            <option value="ALL">ALL (3 Warehouse)</option>
            <option value="Banjarmasin_Wh">Banjarmasin_Wh</option>
            <option value="Batulicin_Wh">Batulicin_Wh</option>
            <option value="Hulu Sungai_Wh">Hulu Sungai_Wh</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-16 text-right font-bold text-slate-700 shrink-0">Channel</label>
          <select id="sumDbFilterCh" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800">
            <option value="ALL">ALL (WS &amp; NON WS)</option>
            <option value="WS">WS</option>
            <option value="NON WS">NON WS</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-16 text-right font-bold text-slate-700 shrink-0">Org Level</label>
          <input type="text" readonly value="Amo Banjarmasin • Proper Case" class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs font-semibold text-slate-600" />
        </div>
      </div>

      <!-- Prompt Awal Sebelum Run Analysis -->
      <div id="sumDbPromptBox" class="flex-1 bg-white border border-dashed border-slate-400 rounded-xs flex flex-col items-center justify-center gap-2 p-6 text-center text-slate-600">
        <span class="text-[13px] font-extrabold text-[#0F294A]">🧠 Master Data Science Engine Siap Dijalankan</span>
        <span class="text-[11px] max-w-xl">Pilih <b>Periode</b>, <b>WH</b>, dan <b>Channel</b> di atas lalu klik <b>Run Super Analysis</b> untuk menampilkan analisis lengkap <b>Historical → Current → Predictive</b>, rincian per <b>WH / Channel / Region / Salesman / Brand &amp; Stock</b>, serta <b>Mitigasi Risiko &amp; Take Decision Plan</b>.</span>
      </div>

      <!-- Kontainer Hasil Super Analysis -->
      <div id="sumDbContentWrap" class="hidden flex-1 flex-col min-h-0 overflow-hidden gap-1.5">
        <!-- 5 Pilar Scorecard -->
        <div id="sumDbFivePillarsGrid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-1.5 shrink-0"></div>

        <!-- Tab Navigasi Detail Analisis -->
        <div class="bg-white border border-slate-300 rounded-xs px-2 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0 text-[10.5px]">
          <div class="flex flex-wrap items-center gap-1">
            <button type="button" data-sumdb-tab="exec" onclick="switchSumDbSubTab('exec')"
              class="sumdb-tab-btn px-2.5 py-1 rounded-xs font-extrabold bg-[#1E3A5F] text-white cursor-pointer">
              1. Executive WH &amp; Ch + Decision
            </button>
            <button type="button" data-sumdb-tab="region" onclick="switchSumDbSubTab('region')"
              class="sumdb-tab-btn px-2.5 py-1 rounded-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer">
              2. Region &amp; Outlet Detail
            </button>
            <button type="button" data-sumdb-tab="salesman" onclick="switchSumDbSubTab('salesman')"
              class="sumdb-tab-btn px-2.5 py-1 rounded-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer">
              3. Salesman CM EC Productivity
            </button>
            <button type="button" data-sumdb-tab="brand" onclick="switchSumDbSubTab('brand')"
              class="sumdb-tab-btn px-2.5 py-1 rounded-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer">
              4. Brand, Distribution &amp; Dep. Stock
            </button>
          </div>
          <span id="sumDbWdBadge" class="text-[10px] font-mono font-extrabold text-[#1E3A5F]">Working Days: -</span>
        </div>

        <!-- PANEL 1: EXECUTIVE WH + CH + RISK & DECISION -->
        <div id="sumDbPanel_exec" class="sumdb-panel flex-1 overflow-y-auto space-y-2 pr-0.5">
          <div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs">
            <div class="bg-[#1E3A5F] text-white px-2.5 py-1 text-[10.5px] font-extrabold">
              INTEGRATED TRAJECTORY PER WH &amp; CHANNEL (WS / NON WS): HISTORICAL • CURRENT • PREDICTIVE EOM
            </div>
            <div class="w-full overflow-x-auto lg:overflow-x-hidden">
              <table class="w-full table-fixed border-collapse text-[10px]">
                <thead class="bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">
                  <tr>
                    <th style="width:14%;" class="px-1.5 py-1 border-r border-slate-300 text-left">WH / Channel</th>
                    <th style="width:8%;" class="px-1 py-1 border-r border-slate-300 text-right">Master Cust</th>
                    <th style="width:7.5%;" class="px-1 py-1 border-r border-slate-300 text-right">% Active</th>
                    <th style="width:7.5%;" class="px-1 py-1 border-r border-slate-300 text-right">% CM</th>
                    <th style="width:7.5%;" class="px-1 py-1 border-r border-slate-300 text-right">% EC</th>
                    <th style="width:7.5%;" class="px-1 py-1 border-r border-slate-300 text-right">Dropsize</th>
                    <th style="width:8.5%;" class="px-1 py-1 border-r border-slate-300 text-right">Stock (Pack)</th>
                    <th style="width:6.5%;" class="px-1 py-1 border-r border-slate-300 text-right">DOI</th>
                    <th style="width:10%;" class="px-1 py-1 border-r border-slate-300 text-right">Historical Bio</th>
                    <th style="width:10%;" class="px-1 py-1 border-r border-slate-300 text-right">Current Bio</th>
                    <th style="width:13%;" class="px-1.5 py-1 text-right bg-[#1E3A5F] text-amber-300">Predictive EOM</th>
                  </tr>
                </thead>
                <tbody id="sumDbTrajectoryBody" class="divide-y divide-slate-200 text-slate-800"></tbody>
              </table>
            </div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-2">
            <div class="bg-white border border-rose-300 rounded-xs overflow-hidden shadow-2xs flex flex-col">
              <div class="bg-rose-800 text-white px-2.5 py-1 text-[10.5px] font-extrabold flex items-center justify-between">
                <span>EARLY WARNING &amp; RISK MITIGATION MATRIX</span>
                <span id="sumDbRiskCount" class="px-1.5 py-0.2 bg-rose-950 rounded-xs text-[9.5px]">0 Temuan</span>
              </div>
              <div id="sumDbRiskList" class="p-2 space-y-1.5 text-[10.5px] flex-1"></div>
            </div>

            <div class="bg-white border border-emerald-300 rounded-xs overflow-hidden shadow-2xs flex flex-col">
              <div class="bg-emerald-800 text-white px-2.5 py-1 text-[10.5px] font-extrabold flex items-center justify-between">
                <span>OPPORTUNITY ANALYSIS, EVALUATION &amp; TAKE DECISION PLAN</span>
                <span class="px-1.5 py-0.2 bg-emerald-950 rounded-xs text-[9.5px]">Action Plan</span>
              </div>
              <div id="sumDbOppList" class="p-2 space-y-1.5 text-[10.5px] flex-1"></div>
            </div>
          </div>
        </div>

        <!-- PANEL 2: REGION & OUTLET DETAIL -->
        <div id="sumDbPanel_region" class="sumdb-panel hidden flex-1 bg-white border border-slate-300 rounded-xs overflow-hidden flex-col">
          <div class="bg-[#1E3A5F] text-white px-2.5 py-1 text-[10.5px] font-extrabold shrink-0">
            BREAKDOWN PER WAREHOUSE • REGION • CHANNEL (ORG SYSTEM PROPER LEVELING)
          </div>
          <div class="flex-1 overflow-y-auto overflow-x-auto lg:overflow-x-hidden">
            <table class="w-full table-fixed border-collapse text-[10px]">
              <thead class="sticky top-0 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">
                <tr>
                  <th style="width:12%;" class="px-1.5 py-1 border-r border-slate-300 text-left">Warehouse</th>
                  <th style="width:6%;" class="px-1 py-1 border-r border-slate-300 text-center">Region</th>
                  <th style="width:7%;" class="px-1 py-1 border-r border-slate-300 text-center">Channel</th>
                  <th style="width:16%;" class="px-1.5 py-1 border-r border-slate-300 text-left">Salesman (Org)</th>
                  <th style="width:8%;" class="px-1 py-1 border-r border-slate-300 text-right">Master Cust</th>
                  <th style="width:8%;" class="px-1 py-1 border-r border-slate-300 text-right">Active Cust</th>
                  <th style="width:7%;" class="px-1 py-1 border-r border-slate-300 text-right">% Active</th>
                  <th style="width:7%;" class="px-1 py-1 border-r border-slate-300 text-right">% EC</th>
                  <th style="width:7%;" class="px-1 py-1 border-r border-slate-300 text-right">Dropsize</th>
                  <th style="width:11%;" class="px-1 py-1 border-r border-slate-300 text-right">Historical Bio</th>
                  <th style="width:11%;" class="px-1.5 py-1 text-right">Current / Pred Bio</th>
                </tr>
              </thead>
              <tbody id="sumDbRegionBody" class="divide-y divide-slate-200 text-slate-800"></tbody>
            </table>
          </div>
        </div>

        <!-- PANEL 3: SALESMAN CM EC PRODUCTIVITY -->
        <div id="sumDbPanel_salesman" class="sumdb-panel hidden flex-1 bg-white border border-slate-300 rounded-xs overflow-hidden flex-col">
          <div class="bg-[#1E3A5F] text-white px-2.5 py-1 text-[10.5px] font-extrabold shrink-0">
            EVALUASI PRODUKTIVITAS SALESMAN (CM EC REPORT + ORG SYSTEM)
          </div>
          <div class="flex-1 overflow-y-auto overflow-x-auto lg:overflow-x-hidden">
            <table class="w-full table-fixed border-collapse text-[10px]">
              <thead class="sticky top-0 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">
                <tr>
                  <th style="width:12%;" class="px-1.5 py-1 border-r border-slate-300 text-left">Warehouse</th>
                  <th style="width:6%;" class="px-1 py-1 border-r border-slate-300 text-center">Region</th>
                  <th style="width:9%;" class="px-1 py-1 border-r border-slate-300 text-center">NIK</th>
                  <th style="width:19%;" class="px-1.5 py-1 border-r border-slate-300 text-left">Employee Name</th>
                  <th style="width:8%;" class="px-1 py-1 border-r border-slate-300 text-right">Outlet Tetap</th>
                  <th style="width:8%;" class="px-1 py-1 border-r border-slate-300 text-right">CM Total</th>
                  <th style="width:7%;" class="px-1 py-1 border-r border-slate-300 text-right">% CM</th>
                  <th style="width:8%;" class="px-1 py-1 border-r border-slate-300 text-right">EC Total</th>
                  <th style="width:7%;" class="px-1 py-1 border-r border-slate-300 text-right">% EC</th>
                  <th style="width:8%;" class="px-1 py-1 border-r border-slate-300 text-right">Vol Pack</th>
                  <th style="width:8%;" class="px-1.5 py-1 text-right">Dropsize</th>
                </tr>
              </thead>
              <tbody id="sumDbSalesmanBody" class="divide-y divide-slate-200 text-slate-800"></tbody>
            </table>
          </div>
        </div>

        <!-- PANEL 4: BRAND, DISTRIBUTION & DEP. STOCK -->
        <div id="sumDbPanel_brand" class="sumdb-panel hidden flex-1 bg-white border border-slate-300 rounded-xs overflow-hidden flex-col">
          <div class="bg-[#1E3A5F] text-white px-2.5 py-1 text-[10.5px] font-extrabold shrink-0">
            BRAND PERFORMANCE, DISTRIBUTION COVERAGE &amp; DEP. STOCK DOI
          </div>
          <div class="flex-1 overflow-y-auto overflow-x-auto lg:overflow-x-hidden">
            <table class="w-full table-fixed border-collapse text-[10px]">
              <thead class="sticky top-0 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">
                <tr>
                  <th style="width:22%;" class="px-1.5 py-1 border-r border-slate-300 text-left">Brand / SKU</th>
                  <th style="width:8%;" class="px-1 py-1 border-r border-slate-300 text-center">Status</th>
                  <th style="width:9%;" class="px-1 py-1 border-r border-slate-300 text-center">Factory</th>
                  <th style="width:9%;" class="px-1 py-1 border-r border-slate-300 text-right">Active Outlet</th>
                  <th style="width:8%;" class="px-1 py-1 border-r border-slate-300 text-right">% Dist</th>
                  <th style="width:9%;" class="px-1 py-1 border-r border-slate-300 text-right">Sales (Pack)</th>
                  <th style="width:9%;" class="px-1 py-1 border-r border-slate-300 text-right">Stock (Pack)</th>
                  <th style="width:7%;" class="px-1 py-1 border-r border-slate-300 text-right">DOI</th>
                  <th style="width:9%;" class="px-1 py-1 border-r border-slate-300 text-right">Hist. Bio</th>
                  <th style="width:10%;" class="px-1.5 py-1 text-right">Curr / Pred Bio</th>
                </tr>
              </thead>
              <tbody id="sumDbBrandBody" class="divide-y divide-slate-200 text-slate-800"></tbody>
            </table>
          </div>
        </div>
      </div>
    `;
    mainEl.appendChild(section);
  }

  window.switchSumDbSubTab = function (tabKey) {
    document.querySelectorAll('.sumdb-panel').forEach(p => {
      p.classList.add('hidden');
      p.classList.remove('flex');
    });
    const target = document.getElementById(`sumDbPanel_${tabKey}`);
    if (target) {
      target.classList.remove('hidden');
      if (tabKey !== 'exec') target.classList.add('flex');
    }

    document.querySelectorAll('.sumdb-tab-btn').forEach(btn => {
      const isMatch = btn.getAttribute('data-sumdb-tab') === tabKey;
      btn.className = isMatch
        ? 'sumdb-tab-btn px-2.5 py-1 rounded-xs font-extrabold bg-[#1E3A5F] text-white cursor-pointer'
        : 'sumdb-tab-btn px-2.5 py-1 rounded-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer';
    });
  };

  function renderSuperAnalysisDashboard(res) {
    const {
      targetYm, prevYm, elapsedWd, totalWd,
      flatTrajectoryRows, grandFinal, regionRows, salesmanRows, brandRows,
      risks, opportunities
    } = res;

    document.getElementById('sumDbWdBadge').textContent = `Periode: ${targetYm} vs ${prevYm} • Hari Kerja: ${elapsedWd}/${totalWd}`;

    // 1. 5 Pilar Scorecard
    const cards = [
      {
        title: '1. CUST DETAIL INQUIRY',
        main: `${grandFinal.masterCnt.toLocaleString('id-ID')} Master`,
        sub: `Active: ${grandFinal.activeCnt.toLocaleString('id-ID')} (${grandFinal.activePct.toFixed(1)}%)`,
        border: 'border-sky-500',
        accent: 'text-sky-700'
      },
      {
        title: '2. DEP. STOCK STATUS',
        main: `${Math.round(grandFinal.stockPack).toLocaleString('id-ID')} Pack`,
        sub: grandFinal.stockPack > 0 ? `Ketahanan Stok (DOI): ${grandFinal.doiDays.toFixed(1)} Hari` : 'Data stok depo belum terisi di API',
        border: grandFinal.stockPack > 0 && grandFinal.doiDays < 7 ? 'border-rose-500' : 'border-indigo-500',
        accent: grandFinal.stockPack > 0 && grandFinal.doiDays < 7 ? 'text-rose-700' : 'text-indigo-700'
      },
      {
        title: '3. CM EC REPORT',
        main: `EC/CM: ${grandFinal.pctEc.toFixed(1)}%`,
        sub: `CM: ${grandFinal.pctCm.toFixed(1)}% • Dropsize: ${grandFinal.dropsize.toFixed(1)} Pk`,
        border: 'border-amber-500',
        accent: 'text-amber-700'
      },
      {
        title: '4. SALES DETAIL (CURRENT)',
        main: `${grandFinal.currBio.toFixed(2)} Bio`,
        sub: `TSPM: ${grandFinal.tspmBio.toFixed(2)} | Partner: ${grandFinal.partnerBio.toFixed(2)}`,
        border: 'border-emerald-500',
        accent: 'text-emerald-700'
      },
      {
        title: '5. PREDICTIVE EOM',
        main: `${grandFinal.predEomBio.toFixed(2)} Bio`,
        sub: `vs ${prevYm} (${grandFinal.histBio.toFixed(2)} Bio): ${grandFinal.momGrowthPct >= 0 ? '+' : ''}${grandFinal.momGrowthPct.toFixed(1)}%`,
        border: 'border-slate-800',
        accent: grandFinal.momGrowthPct >= 0 ? 'text-emerald-700' : 'text-rose-700'
      }
    ];

    document.getElementById('sumDbFivePillarsGrid').innerHTML = cards.map(c => `
      <div class="bg-white border-l-4 ${c.border} border border-slate-300 rounded-xs p-2 shadow-2xs">
        <div class="text-[9.5px] font-extrabold text-slate-500 uppercase">${c.title}</div>
        <div class="text-[15.5px] font-black ${c.accent} mt-0.5">${c.main}</div>
        <div class="text-[10px] font-semibold text-slate-600 mt-0.5 truncate" title="${c.sub}">${c.sub}</div>
      </div>
    `).join('');

    // 2. Tabel Trajectory WH + CH (WS / NON WS) + TOTAL AMO
    document.getElementById('sumDbTrajectoryBody').innerHTML = flatTrajectoryRows.map(r => {
      const isGrand = r.rowType === 'GRAND';
      const isGrandCh = r.rowType === 'GRAND_CH';
      const isWhCh = r.rowType === 'WH_CH';

      const rowCls = isGrand
        ? 'bg-[#0F294A] text-white font-extrabold border-t-2 border-amber-400'
        : (isGrandCh
          ? 'bg-[#163660] text-slate-100 font-semibold'
          : (isWhCh
            ? 'bg-white hover:bg-blue-50/50 text-slate-700 font-semibold'
            : 'bg-[#E6F0FA] hover:bg-sky-100/80 text-[#1E3A5F] font-extrabold border-t border-slate-300'));

      const borderCls = (isGrand || isGrandCh) ? 'border-slate-600' : 'border-slate-300';
      let labelHtml = r.label;
      let labelCls = `px-1.5 py-1 border-r ${borderCls} text-left`;
      if (isGrand) {
        labelCls += ' text-amber-300';
      } else if (isGrandCh || isWhCh) {
        labelCls = `pl-4 pr-1.5 py-1 border-r ${borderCls} text-left`;
        const bCls = isGrandCh ? 'bg-sky-400/20 text-sky-200 border-sky-400/40' : 'bg-slate-100 text-slate-700 border-slate-300';
        labelHtml = `<span class="px-1.5 py-0.2 rounded-xs border text-[9px] font-bold ${bCls}">${r.label}</span>`;
      }

      const stockDisplay = (isWhCh || isGrandCh) ? '-' : Math.round(r.stockPack).toLocaleString('id-ID');
      const doiDisplay = (!isWhCh && !isGrandCh && r.stockPack > 0) ? `${r.doiDays.toFixed(1)}d` : '-';
      const predCls = isGrand ? 'text-amber-300 bg-[#173863]' : (isGrandCh ? 'text-amber-200' : 'bg-sky-50/80 font-extrabold');

      return `
        <tr class="${rowCls}">
          <td class="${labelCls}">${labelHtml}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${r.masterCnt.toLocaleString('id-ID')}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right">${r.activePct.toFixed(1)}%</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right">${r.pctCm.toFixed(1)}%</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right">${r.pctEc.toFixed(1)}%</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${r.dropsize.toFixed(1)}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${stockDisplay}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${doiDisplay}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${r.histBio.toFixed(2)}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${r.currBio.toFixed(2)}</td>
          <td class="px-1.5 py-1 text-right font-mono ${predCls}">${r.predEomBio.toFixed(2)}</td>
        </tr>
      `;
    }).join('');

    // 3. Risk & Opportunity
    document.getElementById('sumDbRiskCount').textContent = `${risks.length} Temuan`;
    document.getElementById('sumDbRiskList').innerHTML = risks.length > 0
      ? risks.map(rk => `
          <div class="border border-rose-200 bg-rose-50/60 rounded-xs p-2 space-y-0.5">
            <div class="flex items-center justify-between">
              <span class="font-extrabold text-rose-900">${rk.area} • ${rk.pillar}</span>
              <span class="px-1.5 py-0.2 bg-rose-600 text-white font-extrabold text-[9px] rounded-xs">${rk.level}</span>
            </div>
            <div class="text-slate-800 font-semibold">${rk.issue}</div>
            <div class="text-rose-900 font-bold">🛡️ Mitigasi: ${rk.mitigation}</div>
          </div>
        `).join('')
      : `<div class="p-4 text-center text-emerald-700 font-bold">Seluruh indikator berada pada batas aman.</div>`;

    document.getElementById('sumDbOppList').innerHTML = opportunities.map((op, i) => `
      <div class="border border-emerald-200 bg-emerald-50/50 rounded-xs p-2 space-y-0.5">
        <div class="flex items-center justify-between">
          <span class="font-extrabold text-emerald-900">#${i + 1} ${op.area} • ${op.pillar}</span>
          <span class="px-1.5 py-0.2 bg-emerald-700 text-white font-extrabold text-[9px] rounded-xs">DECISION PLAN</span>
        </div>
        <div class="text-slate-800 font-semibold">${op.potential}</div>
        <div class="text-emerald-950 font-bold">🎯 Take Decision: ${op.actionPlan}</div>
      </div>
    `).join('');

    // 4. Panel 2: Region & Outlet Detail
    document.getElementById('sumDbRegionBody').innerHTML = regionRows.map((r, i) => `
      <tr class="${i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-blue-50/60">
        <td class="px-1.5 py-1 border-r border-slate-200 font-bold text-slate-900">${r.wh}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-center font-bold">${r.region}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-center font-semibold">${r.ch}</td>
        <td class="px-1.5 py-1 border-r border-slate-200 truncate">${r.srName}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${r.masterCnt.toLocaleString('id-ID')}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${r.activeCnt.toLocaleString('id-ID')}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-bold">${r.activePct.toFixed(1)}%</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-bold">${r.pctEc.toFixed(1)}%</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${r.dropsize.toFixed(1)}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${r.histBio.toFixed(2)}</td>
        <td class="px-1.5 py-1 text-right font-mono font-bold text-[#1E3A5F]">${r.currBio.toFixed(2)} / ${r.predBio.toFixed(2)}</td>
      </tr>
    `).join('');

    // 5. Panel 3: Salesman CM EC Productivity
    document.getElementById('sumDbSalesmanBody').innerHTML = salesmanRows.map((s, i) => `
      <tr class="${i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-blue-50/60">
        <td class="px-1.5 py-1 border-r border-slate-200 font-bold text-slate-900">${s.wh}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-center font-bold">${s.region}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-center font-mono">${s.nik}</td>
        <td class="px-1.5 py-1 border-r border-slate-200 font-semibold truncate">${s.empName}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${Math.round(s.tetap).toLocaleString('id-ID')}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${Math.round(s.cm).toLocaleString('id-ID')}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-bold">${s.pctCm.toFixed(1)}%</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${Math.round(s.ec).toLocaleString('id-ID')}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-bold ${s.pctEc >= 85 ? 'text-emerald-700' : (s.pctEc >= 70 ? 'text-amber-700' : 'text-rose-600')}">${s.pctEc.toFixed(1)}%</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono font-bold">${Math.round(s.volPack).toLocaleString('id-ID')}</td>
        <td class="px-1.5 py-1 text-right font-mono">${s.dropsize.toFixed(1)}</td>
      </tr>
    `).join('');

    // 6. Panel 4: Brand, Distribution & Dep. Stock
    document.getElementById('sumDbBrandBody').innerHTML = brandRows.map((b, i) => `
      <tr class="${i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-blue-50/60">
        <td class="px-1.5 py-1 border-r border-slate-200 font-bold text-slate-900 truncate">${b.brand}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-center">
          <span class="px-1.5 py-0.2 rounded-xs text-[8.5px] font-extrabold ${b.isNpl ? 'bg-amber-200 text-amber-950' : 'bg-slate-200 text-slate-700'}">${b.isNpl ? 'NPL' : 'Existing'}</span>
        </td>
        <td class="px-1 py-1 border-r border-slate-200 text-center font-semibold">${b.factory}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${b.outletCnt.toLocaleString('id-ID')}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-bold text-sky-700">${b.distPct.toFixed(1)}%</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${Math.round(b.currPack).toLocaleString('id-ID')}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${Math.round(b.stockPack).toLocaleString('id-ID')}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${b.stockPack > 0 ? b.doiDays.toFixed(1) + 'd' : '-'}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${b.histBio.toFixed(2)}</td>
        <td class="px-1.5 py-1 text-right font-mono font-bold text-[#1E3A5F]">${b.currBio.toFixed(2)} / ${b.predBio.toFixed(2)}</td>
      </tr>
    `).join('');
  }

  // =========================================================================
  // 6. EKSEKUSI ANALISIS, EXPORT EXCEL & MOUNT VIEW
  // =========================================================================
  window.runSummaryReportDbAnalysis = async function () {
    injectSummaryReportDbSection();

    const btn = document.getElementById('sumDbInquiryBtn');
    const lbl = document.getElementById('sumDbInquiryLabel');
    if (btn) btn.disabled = true;
    if (lbl) lbl.textContent = 'Analyzing 5 Modules...';

    try {
      await loadMasterOrgSystem();
      await loadSalesManifestAndMonth('');

      const monthSel = document.getElementById('sumDbFilterMonth');
      const targetYm = monthSel?.value || dbState.manifestMonths[dbState.manifestMonths.length - 1] || '2026-12';
      const [y, m] = targetYm.split('-').map(Number);
      const prevYm = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;

      // Muat Sales terlebih dahulu agar fallback Region -> WH terisi sebelum CM EC & Cust Detail diproses
      const [currentSales, prevSales] = await Promise.all([
        loadSalesManifestAndMonth(targetYm),
        loadSalesManifestAndMonth(prevYm)
      ]);

      const [cmEcRows, masterOutlets, depStockRows] = await Promise.all([
        loadCmEcData(),
        loadCustDetailMaster(),
        loadDepStockData()
      ]);

      const whFilter = document.getElementById('sumDbFilterWh')?.value || 'ALL';
      const chFilter = document.getElementById('sumDbFilterCh')?.value || 'ALL';

      const result = runSuperSynthesisEngine({
        targetYm,
        prevYm,
        whFilter,
        chFilter,
        currentSales,
        prevSales,
        cmEcRows,
        masterOutlets,
        depStockRows
      });

      dbState.analysisResult = result;
      dbState.hasQueried = true;

      document.getElementById('sumDbPromptBox')?.classList.add('hidden');
      const contentWrap = document.getElementById('sumDbContentWrap');
      if (contentWrap) {
        contentWrap.classList.remove('hidden');
        contentWrap.classList.add('flex');
      }

      renderSuperAnalysisDashboard(result);
      window.switchSumDbSubTab('exec');
    } catch (err) {
      if (typeof showToast === 'function') {
        showToast('Gagal menjalankan Super Data Analysis: ' + err.message, 'error');
      }
    } finally {
      if (btn) btn.disabled = false;
      if (lbl) lbl.textContent = 'Run Super Analysis';
    }
  };

  window.exportSummaryDbReportCsv = function () {
    if (!dbState.hasQueried || !dbState.analysisResult) {
      if (typeof showToast === 'function') showToast('Klik Run Super Analysis terlebih dahulu.', 'warning');
      return;
    }
    const { flatTrajectoryRows, regionRows, salesmanRows, brandRows, risks, opportunities } = dbState.analysisResult;

    const lines = [
      '=== 1. EXECUTIVE SUMMARY BY WH & CHANNEL ===',
      ['WH / Channel', 'Master Cust', '% Active', '% CM', '% EC', 'Dropsize', 'Stock Pack', 'DOI Days', 'Historical Bio', 'Current Bio', 'Predictive EOM Bio'].join(','),
      ...flatTrajectoryRows.map(r => [
        `"${r.csvLabel || r.label}"`,
        r.masterCnt,
        `"${r.activePct.toFixed(1)}%"`,
        `"${r.pctCm.toFixed(1)}%"`,
        `"${r.pctEc.toFixed(1)}%"`,
        r.dropsize.toFixed(1),
        Math.round(r.stockPack),
        r.doiDays.toFixed(1),
        r.histBio.toFixed(2),
        r.currBio.toFixed(2),
        r.predEomBio.toFixed(2)
      ].join(',')),
      '',
      '=== 2. RISK & MITIGATION ===',
      ...risks.map(rk => `"${rk.area} - ${rk.pillar}","${rk.issue}","${rk.mitigation}"`),
      '',
      '=== 3. OPPORTUNITY & TAKE DECISION ===',
      ...opportunities.map(op => `"${op.area} - ${op.pillar}","${op.potential}","${op.actionPlan}"`),
      '',
      '=== 4. REGION DETAIL ===',
      ['Warehouse', 'Region', 'Channel', 'Salesman', 'Master Cust', 'Active Cust', '% Active', '% EC', 'Dropsize', 'Hist Bio', 'Curr Bio', 'Pred Bio'].join(','),
      ...regionRows.map(r => [`"${r.wh}"`, `"${r.region}"`, `"${r.ch}"`, `"${r.srName}"`, r.masterCnt, r.activeCnt, `"${r.activePct.toFixed(1)}%"`, `"${r.pctEc.toFixed(1)}%"`, r.dropsize.toFixed(1), r.histBio.toFixed(2), r.currBio.toFixed(2), r.predBio.toFixed(2)].join(',')),
      '',
      '=== 5. SALESMAN PRODUCTIVITY ===',
      ['Warehouse', 'Region', 'NIK', 'Employee Name', 'Outlet Tetap', 'CM', '% CM', 'EC', '% EC', 'Vol Pack', 'Dropsize'].join(','),
      ...salesmanRows.map(s => [`"${s.wh}"`, `"${s.region}"`, `"${s.nik}"`, `"${s.empName}"`, Math.round(s.tetap), Math.round(s.cm), `"${s.pctCm.toFixed(1)}%"`, Math.round(s.ec), `"${s.pctEc.toFixed(1)}%"`, Math.round(s.volPack), s.dropsize.toFixed(1)].join(',')),
      '',
      '=== 6. BRAND & DEP STOCK ===',
      ['Brand', 'Status', 'Factory', 'Active Outlet', '% Dist', 'Sales Pack', 'Stock Pack', 'DOI', 'Hist Bio', 'Curr Bio', 'Pred Bio'].join(','),
      ...brandRows.map(b => [`"${b.brand}"`, b.isNpl ? 'NPL' : 'Existing', `"${b.factory}"`, b.outletCnt, `"${b.distPct.toFixed(1)}%"`, Math.round(b.currPack), Math.round(b.stockPack), b.doiDays.toFixed(1), b.histBio.toFixed(2), b.currBio.toFixed(2), b.predBio.toFixed(2)].join(','))
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Super_Data_Analysis_${dbState.analysisResult.targetYm}.csv`;
    a.click();
  };

  window.mountSummaryReportDbView = async function () {
    injectSummaryReportDbSection();

    const mainEl = document.querySelector('#appShell main');
    if (mainEl) {
      mainEl.classList.remove('overflow-y-auto');
      mainEl.classList.add('overflow-hidden', 'relative');
    }

    document.querySelectorAll('#appShell main > section').forEach(sec => {
      sec.classList.add('hidden');
      sec.classList.remove('flex');
    });

    const sec = document.getElementById('tab-summarydb');
    if (sec) {
      sec.classList.remove('hidden');
      sec.classList.add('flex');
    }

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) {
      breadcrumb.textContent = 'Report MNT. > Summary Report (DB) • Super Data Analysis';
    }

    await loadSalesManifestAndMonth('');
    const monthSel = document.getElementById('sumDbFilterMonth');
    if (monthSel && dbState.manifestMonths.length > 0) {
      const reversed = [...dbState.manifestMonths].reverse();
      monthSel.innerHTML = reversed.map(ym => `<option value="${ym}">${ym}</option>`).join('');
    }
  };

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button, a, [data-sidebar-leaf]');
    if (!btn) return;
    const label = (btn.textContent || '').replace(/\s+/g, ' ').trim();
    if (/^Summary\s*Report\s*\(DB\)$/i.test(label)) {
      e.preventDefault();
      window.mountSummaryReportDbView();
    }
  }, true);
})();
