// =========================================================================
// QMAPS MODULE: REPORT MNT. -> SUMMARY REPORT (DB) [SUPER DATA ANALYSIS]
// File: qmaps/js/summary-report-db.js
// Filter: WH | CH | Factory | Brand FAM | Brand | Start Date | End Date
// Integrasi 5 Modul: Cust Detail + Dep Stock + CM EC + Sales Detail + Distribution
// =========================================================================
(function () {
  window.__QMAPS_SUMMARY_REPORT_DB_LOADED__ = true;

  const DEP_STOCK_SHEET_ID = '10AK6UVfbOCtUwTrOtx81B29RytGv0T06OQAlJ2VSStw';
  const DEP_STOCK_TAB_NAME = 'depstokstatus';
  const CM_EC_SHEET_ID = '1wMgdwW63cDbhqZV17sx8HM4UiHIYX2hKFhJQl_FwxlY';
  const ROUTING_SHEET_ID = '1UMqNSufnXldksa_9_Gk47iaF7MSQNBdtg_UUCDUqlSI';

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
    brandMetaLookup: {}, // { brandKey: { brand, factory, fam } }
    salesCache: {},
    masterOutlets: [],
    cmEcRows: [],
    depStockRows: [],
    latestStockDate: '-',
    allKnownBrands: [],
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

  function normalizeBrandKey(brdRaw) {
    return String(brdRaw || '').toUpperCase().replace(/\s+/g, ' ').trim();
  }

  function inferFactoryFromBrand(brandRaw, factoryRaw = '') {
    const f = String(factoryRaw || '').trim().toUpperCase();
    if (f && f !== '-' && f !== 'OTHER') {
      return f.includes('PARTNER') ? 'PARTNER' : 'TSPM';
    }
    const b = String(brandRaw || '').toUpperCase();
    if (b.includes('WIN') || b.includes('CLIMAX')) return 'PARTNER';
    return 'TSPM';
  }

  function inferFamFromBrand(brandRaw, famRaw = '') {
    const fm = String(famRaw || '').trim().toUpperCase();
    if (fm && fm !== '-' && fm !== 'OTHER') return fm;
    const b = String(brandRaw || '').toUpperCase();
    if (b.includes('ESSE')) return 'ESSE FAM';
    if (b.includes('WIN')) return 'WIN FAM';
    if (b.includes('CLIMAX')) return 'CLIMAX FAM';
    if (b.includes('JUARA')) return 'JUARA';
    return 'OTHER';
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
    if (!s) return { disp: '-', iso: hintYm ? `${hintYm}-01` : '', ym: hintYm };

    const gviz = s.match(/^Date\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})\)/i);
    if (gviz) {
      const y = gviz[1];
      const m = String(Number(gviz[2]) + 1).padStart(2, '0');
      const d = String(Number(gviz[3])).padStart(2, '0');
      return { disp: `${d}/${m}/${y}`, iso: `${y}-${m}-${d}`, ym: `${y}-${m}` };
    }

    const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (iso) {
      const y = iso[1];
      const m = iso[2].padStart(2, '0');
      const d = iso[3].padStart(2, '0');
      return { disp: `${d}/${m}/${y}`, iso: `${y}-${m}-${d}`, ym: `${y}-${m}` };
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
      const dd = String(d).padStart(2, '0');
      const mm = String(m).padStart(2, '0');
      return { disp: `${dd}/${mm}/${y}`, iso: `${y}-${mm}-${dd}`, ym: `${y}-${mm}` };
    }

    return { disp: s, iso: '', ym: hintYm };
  }

  function shiftDateIsoPrevMonth(isoStr) {
    if (!isoStr || isoStr.length < 10) return isoStr;
    const [y, m, d] = isoStr.split('-').map(Number);
    const prevY = m === 1 ? y - 1 : y;
    const prevM = m === 1 ? 12 : m - 1;
    const maxDay = new Date(prevY, prevM, 0).getDate();
    const safeD = Math.min(d, maxDay);
    return `${prevY}-${String(prevM).padStart(2, '0')}-${String(safeD).padStart(2, '0')}`;
  }

  function getMonthKeysInRange(startIso, endIso) {
    const sYm = startIso.slice(0, 7);
    const eYm = endIso.slice(0, 7);
    const [sY, sM] = sYm.split('-').map(Number);
    const [eY, eM] = eYm.split('-').map(Number);
    const list = [];
    let y = sY;
    let m = sM;
    while (y < eY || (y === eY && m <= eM)) {
      list.push(`${y}-${String(m).padStart(2, '0')}`);
      m++;
      if (m > 12) { m = 1; y++; }
      if (list.length > 36) break;
    }
    return list;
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

  function countWorkingDaysBetweenIso(startIso, endIso) {
    const s = new Date(`${startIso}T00:00:00`);
    const e = new Date(`${endIso}T00:00:00`);
    if (!Number.isFinite(s.getTime()) || !Number.isFinite(e.getTime()) || e < s) return 1;
    let wd = 0;
    const cur = new Date(s);
    while (cur <= e) {
      if (cur.getDay() !== 0) wd++;
      cur.setDate(cur.getDate() + 1);
    }
    return Math.max(1, wd);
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
  // 3. LOADER 5 PILAR DATA & POPULATE FILTER (FACTORY, BRAND FAM, BRAND)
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

      return {
        wh,
        amo: org ? org.amo : 'Banjarmasin',
        region: reg || '-',
        ch,
        custCode: code,
        custName: name
      };
    }).filter(Boolean);

    return dbState.masterOutlets;
  }

  async function loadDepStockData(forceRefresh = false) {
    if (!forceRefresh && dbState.depStockRows.length > 0) return dbState.depStockRows;

    const defaultHeaders = [
      'Wh', 'Stock Date', 'Brand',
      'Stock Pack PC 2026', 'Stock Pack PC 2027', 'Total Stock Pack',
      'Bio PC 2026', 'Bio PC 2027', 'Total Stock Bio'
    ];

    try {
      const gvizUrl = `https://docs.google.com/spreadsheets/d/${DEP_STOCK_SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(DEP_STOCK_TAB_NAME)}&headers=1&_t=${Date.now()}`;
      const res = await fetch(gvizUrl, { cache: 'no-store' });
      if (res.ok) {
        const txt = await res.text();
        const match = txt.match(/google\.visualization\.Query\.setResponse\(([\s\S]+?)\);?\s*$/);
        if (match) {
          const parsed = JSON.parse(match[1]);
          const table = parsed.table || {};
          const cols = table.cols || [];
          const rows = table.rows || [];
          const headersRef = cols.map((c, idx) => String(c.label || '').trim() || defaultHeaders[idx] || `Col_${idx}`);

          const list = [];
          let latestDt = '-';

          for (let i = 0; i < rows.length; i++) {
            const cells = rows[i].c || [];
            const obj = {};
            for (let j = 0; j < headersRef.length; j++) {
              const cell = cells[j];
              if (!cell) { obj[headersRef[j]] = ''; continue; }
              if (j === 1) obj[headersRef[j]] = cell.f || cell.v || '';
              else if (typeof cell.v === 'number') obj[headersRef[j]] = cell.v;
              else obj[headersRef[j]] = cell.f ?? cell.v ?? '';
            }

            const rawWh = String(getFieldLoose(obj, ['Wh', 'Ws. Name', 'Warehouse', 'WH'], '')).trim();
            if (!rawWh || rawWh.toUpperCase() === 'WH' || isExcludedKa(rawWh)) continue;

            const wh = formatProperWh(rawWh);
            if (!wh) continue;

            const dtParsed = parseAnyDate(getFieldLoose(obj, ['Stock Date', 'Date'], ''));
            if (dtParsed.disp !== '-' && latestDt === '-') latestDt = dtParsed.disp;

            const brand = String(getFieldLoose(obj, ['Brand', 'SKU', 'Product'], '-')).trim();
            const brandKey = normalizeBrandKey(brand);
            const meta = dbState.brandMetaLookup[brandKey] || {};
            const factory = meta.factory || inferFactoryFromBrand(brand);
            const fam = meta.fam || inferFamFromBrand(brand);

            const pack26 = parseNum(getFieldLoose(obj, ['Stock Pack PC 2026', 'Pack PC 2026'], 0));
            const pack27 = parseNum(getFieldLoose(obj, ['Stock Pack PC 2027', 'Pack PC 2027'], 0));
            const rawTotPack = parseNum(getFieldLoose(obj, ['Total Stock Pack', 'Total Pack'], 0));
            const totPack = rawTotPack > 0 ? rawTotPack : (pack26 + pack27);

            const bio26 = parseNum(getFieldLoose(obj, ['Bio PC 2026'], 0));
            const bio27 = parseNum(getFieldLoose(obj, ['Bio PC 2027'], 0));
            const rawTotBio = parseNum(getFieldLoose(obj, ['Total Stock Bio', 'Total Bio', 'Bio'], 0));
            const totBio = rawTotBio > 0 ? rawTotBio : (bio26 + bio27);

            list.push({
              wh,
              stockDate: dtParsed.disp,
              brand,
              brandKey,
              factory,
              fam,
              pack26,
              pack27,
              pack: totPack,
              bio26,
              bio27,
              bio: totBio
            });
          }

          dbState.depStockRows = list;
          dbState.latestStockDate = latestDt;
        }
      }
    } catch (_) {}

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
          const brandName = String(obj['Brand'] || '-').trim();
          const brandKey = normalizeBrandKey(brandName);
          const factory = inferFactoryFromBrand(brandName, obj['FACTORY']);
          const fam = inferFamFromBrand(brandName, obj['FAM']);

          if (brandKey && brandName !== '-') {
            dbState.brandMetaLookup[brandKey] = { brand: brandName, factory, fam };
          }

          return {
            wh,
            ch: normalizeChGroup(obj['CH']),
            region: reg,
            iso: dt.iso,
            ym: dt.ym || ym,
            custCode: normalizeCodeKey(obj['Customer Code']),
            custName: toTitleCase(obj['Customer Name'] || '-'),
            brand: brandName,
            brandKey,
            factory,
            fam,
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

  function populateSumDbProductDropdowns(salesRows, stockRows) {
    const brandMap = {};
    const factorySet = new Set(['TSPM', 'PARTNER']);
    const famSet = new Set();

    (salesRows || []).forEach(r => {
      if (r.factory && r.factory !== '-') factorySet.add(r.factory);
      if (r.fam && r.fam !== '-') famSet.add(r.fam);
      if (r.brand && r.brand !== '-' && !brandMap[r.brandKey]) {
        brandMap[r.brandKey] = { key: r.brandKey, label: r.brand, factory: r.factory, fam: r.fam };
      }
    });

    (stockRows || []).forEach(s => {
      const meta = dbState.brandMetaLookup[s.brandKey] || {};
      const fac = meta.factory || s.factory || inferFactoryFromBrand(s.brand);
      const fm = meta.fam || s.fam || inferFamFromBrand(s.brand);
      s.factory = fac;
      s.fam = fm;
      if (fac && fac !== '-') factorySet.add(fac);
      if (fm && fm !== '-') famSet.add(fm);
      if (s.brand && s.brand !== '-' && !brandMap[s.brandKey]) {
        brandMap[s.brandKey] = { key: s.brandKey, label: s.brand, factory: fac, fam: fm };
      }
    });

    dbState.allKnownBrands = Object.values(brandMap).sort((a, b) => a.label.localeCompare(b.label));

    const facSel = document.getElementById('sumDbFilterFactory');
    if (facSel) {
      const curFac = facSel.value;
      const facList = Array.from(factorySet).sort((a, b) => (a === 'TSPM' ? -1 : (b === 'TSPM' ? 1 : a.localeCompare(b))));
      facSel.innerHTML = `<option value="ALL">ALL (TSPM &amp; PARTNER)</option>` +
        facList.map(f => `<option value="${f}">${f}</option>`).join('');
      if (facList.includes(curFac)) facSel.value = curFac;
    }

    const famSel = document.getElementById('sumDbFilterFam');
    if (famSel) {
      const curFam = famSel.value;
      const famOrder = ['ESSE FAM', 'WIN FAM', 'CLIMAX FAM', 'JUARA'];
      const famList = Array.from(famSet).sort((a, b) => {
        const ia = famOrder.indexOf(a);
        const ib = famOrder.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
      });
      famSel.innerHTML = `<option value="ALL">ALL (Semua FAM)</option>` +
        famList.map(fm => `<option value="${fm}">${fm}</option>`).join('');
      if (famList.includes(curFam)) famSel.value = curFam;
    }

    refreshCascadingBrandDropdown();
  }

  function refreshCascadingBrandDropdown() {
    const facVal = document.getElementById('sumDbFilterFactory')?.value || 'ALL';
    const famVal = document.getElementById('sumDbFilterFam')?.value || 'ALL';
    const brdSel = document.getElementById('sumDbFilterBrand');
    if (!brdSel) return;

    const curBrd = brdSel.value;
    const filteredBrands = dbState.allKnownBrands.filter(b => {
      if (facVal !== 'ALL' && b.factory !== facVal) return false;
      if (famVal !== 'ALL' && b.fam !== famVal) return false;
      return true;
    });

    brdSel.innerHTML = `<option value="ALL">ALL (Semua Brand)</option>` +
      filteredBrands.map(b => `<option value="${b.key}">${b.label}</option>`).join('');
    if (filteredBrands.some(b => b.key === curBrd)) {
      brdSel.value = curBrd;
    } else {
      brdSel.value = 'ALL';
    }
  }

  window.onSumDbProductFilterChanged = function () {
    refreshCascadingBrandDropdown();
  };

  // =========================================================================
  // 4. SUPER DATA ANALYSIS ENGINE (START/END DATE + WH + CH + FACTORY + FAM + BRAND)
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
      stockPack26: 0,
      stockPack27: 0,
      stockPack: 0,
      stockBio26: 0,
      stockBio27: 0,
      stockBio: 0
    };
  }

  function runSuperSynthesisEngine(params) {
    const {
      startIso, endIso, prevStartIso, prevEndIso,
      whFilter, chFilter, factoryFilter, famFilter, brandFilterKey, brandFilterLabel,
      currentSalesPool, prevSalesPool, cmEcRows, masterOutlets, depStockRows
    } = params;

    const filterBase = (r) => {
      if (whFilter !== 'ALL' && r.wh !== whFilter) return false;
      if (chFilter !== 'ALL' && r.ch !== chFilter) return false;
      return true;
    };

    const filterProduct = (r) => {
      if (factoryFilter !== 'ALL' && r.factory !== factoryFilter) return false;
      if (famFilter !== 'ALL' && r.fam !== famFilter) return false;
      if (brandFilterKey !== 'ALL' && r.brandKey !== brandFilterKey) return false;
      return true;
    };

    const filterSales = (r, fromIso, toIso) => {
      if (!filterBase(r)) return false;
      if (!filterProduct(r)) return false;
      if (fromIso && r.iso && r.iso < fromIso) return false;
      if (toIso && r.iso && r.iso > toIso) return false;
      return true;
    };

    const curS = currentSalesPool.filter(r => filterSales(r, startIso, endIso));
    const prvS = prevSalesPool.filter(r => filterSales(r, prevStartIso, prevEndIso));
    const curCm = cmEcRows.filter(r => {
      if (!filterBase(r)) return false;
      if (startIso && r.iso && r.iso < startIso) return false;
      if (endIso && r.iso && r.iso > endIso) return false;
      return true;
    });
    const mOut = masterOutlets.filter(filterBase);
    const dStk = depStockRows.filter(r => {
      if (whFilter !== 'ALL' && r.wh !== whFilter) return false;
      if (!filterProduct(r)) return false;
      return true;
    });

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
    const whBrandStockMatrix = {};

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

    const ensureBrand = (bKey, bLabel, factory = 'TSPM', fam = 'OTHER') => {
      if (!brandAcc[bKey]) {
        brandAcc[bKey] = {
          brandKey: bKey,
          brand: bLabel,
          factory,
          fam,
          isNpl: !prevBrandBio[bKey],
          currBio: 0,
          currPack: 0,
          outlets: new Set(),
          stockPack26: 0,
          stockPack27: 0,
          stockPack: 0,
          stockBio: 0
        };
      }
      return brandAcc[bKey];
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

    // 2. Historical Sales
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
      if (s.brandKey) {
        prevBrandBio[s.brandKey] = (prevBrandBio[s.brandKey] || 0) + s.bio;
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

      if (s.brandKey) {
        const br = ensureBrand(s.brandKey, s.brand, s.factory, s.fam);
        br.currBio += s.bio;
        br.currPack += s.qty;
        if (s.custCode) br.outlets.add(s.custCode);

        const wbKey = `${s.wh}||${s.brandKey}`;
        if (!whBrandStockMatrix[wbKey]) {
          whBrandStockMatrix[wbKey] = { wh: s.wh, brand: s.brand, brandKey: s.brandKey, currBio: 0, currPack: 0, stockBio: 0, stockPack: 0 };
        }
        whBrandStockMatrix[wbKey].currBio += s.bio;
        whBrandStockMatrix[wbKey].currPack += s.qty;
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

    // 5. Dep. Stock Status (PC 2026, PC 2027, Total Pack & Bio)
    dStk.forEach(st => {
      if (whTree[st.wh]) {
        whTree[st.wh].main.stockPack26 += st.pack26;
        whTree[st.wh].main.stockPack27 += st.pack27;
        whTree[st.wh].main.stockPack += st.pack;
        whTree[st.wh].main.stockBio26 += st.bio26;
        whTree[st.wh].main.stockBio27 += st.bio27;
        whTree[st.wh].main.stockBio += st.bio;
      }
      grandTree.main.stockPack26 += st.pack26;
      grandTree.main.stockPack27 += st.pack27;
      grandTree.main.stockPack += st.pack;
      grandTree.main.stockBio26 += st.bio26;
      grandTree.main.stockBio27 += st.bio27;
      grandTree.main.stockBio += st.bio;

      if (st.brandKey) {
        const br = ensureBrand(st.brandKey, st.brand, st.factory, st.fam);
        br.stockPack26 += st.pack26;
        br.stockPack27 += st.pack27;
        br.stockPack += st.pack;
        br.stockBio += st.bio;

        const wbKey = `${st.wh}||${st.brandKey}`;
        if (!whBrandStockMatrix[wbKey]) {
          whBrandStockMatrix[wbKey] = { wh: st.wh, brand: st.brand, brandKey: st.brandKey, currBio: 0, currPack: 0, stockBio: 0, stockPack: 0 };
        }
        whBrandStockMatrix[wbKey].stockBio += st.bio;
        whBrandStockMatrix[wbKey].stockPack += st.pack;
      }
    });

    const elapsedWd = countWorkingDaysBetweenIso(startIso, endIso);
    const [endY, endM, endD] = endIso.split('-').map(Number);
    const { wd: totalWd } = countWorkingDaysMonToSat(endY, endM, null);
    const { wd: endMtdWd } = countWorkingDaysMonToSat(endY, endM, endD);
    const remainingWdInMonth = Math.max(0, totalWd - endMtdWd);

    const finalizeBucket = (b) => {
      const mCnt = b.masterOutlets.size;
      const aCnt = b.activeOutlets.size;
      const denom = Math.max(mCnt, aCnt, 1);
      const activePct = (aCnt / denom) * 100;
      const pctCm = b.tetap > 0 ? (b.cm / b.tetap) * 100 : 0;
      const pctEc = b.cm > 0 ? (b.ec / b.cm) * 100 : 0;
      const dropsize = b.ec > 0 ? (b.cmVolPack / b.ec) : (aCnt > 0 ? b.currPack / aCnt : 0);

      const avgDailyBio = b.currBio / elapsedWd;
      const predEomBio = remainingWdInMonth === 0 ? b.currBio : (b.currBio + avgDailyBio * remainingWdInMonth);
      const momGrowthPct = b.histBio > 0 ? ((b.currBio - b.histBio) / b.histBio) * 100 : 0;
      const avgDailyPack = b.currPack / elapsedWd;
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

    const regionRows = Object.values(regionAcc)
      .map(r => {
        const mCnt = r.masterOutlets.size;
        const aCnt = r.activeOutlets.size;
        const denom = Math.max(mCnt, aCnt, 1);
        const activePct = (aCnt / denom) * 100;
        const pctEc = r.cm > 0 ? (r.ec / r.cm) * 100 : 0;
        const dropsize = r.ec > 0 ? (r.cmVolPack / r.ec) : 0;
        const predBio = r.currBio + ((r.currBio / elapsedWd) * remainingWdInMonth);
        return { ...r, masterCnt: mCnt, activeCnt: aCnt, activePct, pctEc, dropsize, predBio };
      })
      .sort((a, b) => compareWhOrder(a.wh, b.wh) || b.currBio - a.currBio);

    const salesmanRows = Object.values(salesmanAcc)
      .map(s => {
        const pctCm = s.tetap > 0 ? (s.cm / s.tetap) * 100 : 0;
        const pctEc = s.cm > 0 ? (s.ec / s.cm) * 100 : 0;
        const dropsize = s.ec > 0 ? (s.volPack / s.ec) : 0;
        return { ...s, pctCm, pctEc, dropsize };
      })
      .sort((a, b) => b.volPack - a.volPack);

    const totalMasterAll = Math.max(grandFinal.masterCnt, grandFinal.activeCnt, 1);
    const brandRows = Object.values(brandAcc)
      .map(b => {
        const histBio = prevBrandBio[b.brandKey] || 0;
        const predBio = b.currBio + ((b.currBio / elapsedWd) * remainingWdInMonth);
        const distPct = (b.outlets.size / totalMasterAll) * 100;
        const avgDailyPack = b.currPack / elapsedWd;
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

    const brandGroups = {};
    Object.values(whBrandStockMatrix).forEach(item => {
      if (!brandGroups[item.brandKey]) brandGroups[item.brandKey] = [];
      const avgDailyPack = item.currPack / elapsedWd;
      const coverWd = avgDailyPack > 0 ? (item.stockPack / avgDailyPack) : (item.stockPack > 0 ? 99 : 0);
      brandGroups[item.brandKey].push({ ...item, avgDailyPack, coverWd });
    });

    const mutationRecommendations = [];
    Object.values(brandGroups).forEach(items => {
      const deficits = items.filter(x => x.avgDailyPack > 0 && x.coverWd <= 7).sort((a, b) => a.coverWd - b.coverWd);
      const donors = items.filter(x => x.coverWd >= 14 && x.stockPack > 0).sort((a, b) => b.coverWd - a.coverWd);
      deficits.forEach(def => {
        const don = donors.find(d => d.wh !== def.wh);
        if (don) {
          const neededPack = Math.round(Math.max(50, (def.avgDailyPack * 10) - def.stockPack));
          const movablePack = Math.min(neededPack, Math.round(don.stockPack * 0.4));
          if (movablePack >= 50) {
            mutationRecommendations.push({
              brand: def.brand,
              fromWh: don.wh,
              fromCover: don.coverWd >= 99 ? 'Slow/Idle' : `${don.coverWd.toFixed(1)} WD`,
              toWh: def.wh,
              toCover: `${def.coverWd.toFixed(1)} WD`,
              pack: movablePack
            });
          }
        }
      });
    });

    const risks = [];
    const opportunities = [];

    whOnlySummaries.forEach(w => {
      if (w.stockPack > 0 && w.doiDays < 7) {
        risks.push({
          level: 'CRITICAL',
          area: w.wh,
          pillar: 'Dep. Stock Status',
          issue: `Ketahanan stok (DOI) ${w.wh} hanya ${w.doiDays.toFixed(1)} hari (${Math.round(w.stockPack).toLocaleString('id-ID')} Pack | ${w.stockBio.toFixed(2)} Bio).`,
          mitigation: `Segera terbitkan DO / mutasi stok masuk ke ${w.wh} sebelum terjadi Out-of-Stock.`
        });
      }
      if (w.pctEc > 0 && w.pctEc < 82) {
        risks.push({
          level: 'HIGH',
          area: w.wh,
          pillar: 'CM EC Report',
          issue: `Strike Rate (%EC) ${w.wh} berada di ${w.pctEc.toFixed(1)}% (CM ${w.cm.toLocaleString('id-ID')} vs EC ${w.ec.toLocaleString('id-ID')}).`,
          mitigation: `Lakukan coaching rute pada SR dengan %EC < 75% untuk mengonversi kunjungan CM menjadi order.`
        });
      }
      if (w.masterCnt > 0 && w.activePct < 65) {
        risks.push({
          level: 'MEDIUM',
          area: w.wh,
          pillar: 'Cust & Distribution',
          issue: `Outlet Active ${w.wh} baru ${w.activePct.toFixed(1)}% (${(w.masterCnt - w.activeCnt).toLocaleString('id-ID')} outlet dormant).`,
          mitigation: `Distribusikan daftar outlet pasif per Region untuk kunjungan reaktivasi minggu ini.`
        });
      }
      if (w.histBio > 0 && w.momGrowthPct < -5) {
        risks.push({
          level: 'HIGH',
          area: w.wh,
          pillar: 'Sales Trajectory',
          issue: `Volume ${w.wh} periode ini (${w.currBio.toFixed(1)} Bio) turun ${Math.abs(w.momGrowthPct).toFixed(1)}% dibanding periode sama bulan lalu (${w.histBio.toFixed(1)} Bio).`,
          mitigation: `Kejar selisih ${(w.histBio - w.currBio).toFixed(1)} Bio melalui akselerasi order outlet WS & fokus kunjungan.`
        });
      }
    });

    if (mutationRecommendations.length > 0) {
      const topM = mutationRecommendations[0];
      risks.push({
        level: 'HIGH',
        area: `${topM.fromWh} → ${topM.toWh}`,
        pillar: 'Stock Imbalance',
        issue: `Ketimpangan stok SKU ${topM.brand}: ${topM.toWh} kritis (${topM.toCover}), sedangkan ${topM.fromWh} berlebih (${topM.fromCover}).`,
        mitigation: `Eksekusi mutasi antar-gudang ${topM.brand} sebanyak ~${topM.pack.toLocaleString('id-ID')} Pack dari ${topM.fromWh} ke ${topM.toWh}.`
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

    const scopeParts = [];
    if (factoryFilter !== 'ALL') scopeParts.push(`Factory: ${factoryFilter}`);
    if (famFilter !== 'ALL') scopeParts.push(`FAM: ${famFilter}`);
    if (brandFilterKey !== 'ALL') scopeParts.push(`Brand: ${brandFilterLabel}`);
    const scopeTitle = scopeParts.length > 0 ? scopeParts.join(' • ') : 'Amo Banjarmasin';

    const tspmShare = grandFinal.currBio > 0 ? (grandFinal.tspmBio / grandFinal.currBio) * 100 : 0;
    opportunities.push({
      area: scopeTitle,
      pillar: 'Portfolio & Channel Mix',
      potential: `Kontribusi TSPM mencapai ${tspmShare.toFixed(1)}% (${grandFinal.tspmBio.toFixed(2)} Bio) vs Partner ${(100 - tspmShare).toFixed(1)}% (${grandFinal.partnerBio.toFixed(2)} Bio).`,
      actionPlan: `Kunci stok PC 2026/2027 & limit kredit outlet WS utama sembari menjaga pemerataan distribusi ritel NON WS.`
    });

    return {
      startIso,
      endIso,
      prevStartIso,
      prevEndIso,
      factoryFilter,
      famFilter,
      brandFilterLabel,
      elapsedWd,
      remainingWdInMonth,
      totalWd,
      flatTrajectoryRows,
      whOnlySummaries,
      grandFinal,
      regionRows,
      salesmanRows,
      brandRows,
      mutationRecommendations,
      risks,
      opportunities
    };
  }

  // =========================================================================
  // 5. INJECT WORKSPACE UI (FILTER: WH | CH | FACTORY | BRAND FAM | BRAND | START & END DATE)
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
          <button type="button" onclick="resetSummaryReportDbState(); switchTab('utama')"
            class="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white text-[10.5px] font-bold rounded-xs cursor-pointer">
            Close
          </button>
        </div>
      </div>

      <!-- Filter Bar 2 Baris:
           Baris 1: WH | CH | Start Date | End Date
           Baris 2: Factory | Brand FAM | Brand | Org Level -->
      <div class="bg-white border border-slate-300 rounded-xs p-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-2.5 gap-y-1.5 text-[10.5px] shrink-0">
        <!-- BARIS 1 -->
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-bold text-slate-700 shrink-0">WH</label>
          <select id="sumDbFilterWh" class="w-full px-2 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800">
            <option value="ALL">ALL (3 WH)</option>
            <option value="Banjarmasin_Wh">Banjarmasin_Wh</option>
            <option value="Batulicin_Wh">Batulicin_Wh</option>
            <option value="Hulu Sungai_Wh">Hulu Sungai_Wh</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-bold text-slate-700 shrink-0">CH</label>
          <select id="sumDbFilterCh" class="w-full px-2 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800">
            <option value="ALL">ALL (WS &amp; NON WS)</option>
            <option value="WS">WS</option>
            <option value="NON WS">NON WS</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-bold text-slate-700 shrink-0">Start Date</label>
          <input type="date" id="sumDbFilterStartDate" onchange="onSumDbDateChanged()"
            class="w-full px-2 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800" />
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-bold text-slate-700 shrink-0">End Date</label>
          <input type="date" id="sumDbFilterEndDate" onchange="onSumDbDateChanged()"
            class="w-full px-2 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800" />
        </div>

        <!-- BARIS 2 -->
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-bold text-slate-700 shrink-0">Factory</label>
          <select id="sumDbFilterFactory" onchange="onSumDbProductFilterChanged()"
            class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800">
            <option value="ALL">ALL (TSPM &amp; PARTNER)</option>
            <option value="TSPM">TSPM</option>
            <option value="PARTNER">PARTNER</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-bold text-slate-700 shrink-0">Brand FAM</label>
          <select id="sumDbFilterFam" onchange="onSumDbProductFilterChanged()"
            class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800">
            <option value="ALL">ALL (Semua FAM)</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-bold text-slate-700 shrink-0">Brand</label>
          <select id="sumDbFilterBrand" class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800">
            <option value="ALL">ALL (Semua Brand)</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-bold text-slate-700 shrink-0">Org Level</label>
          <input type="text" readonly value="Amo Banjarmasin • Proper Case"
            class="w-full px-2 py-0.5 bg-slate-100 border border-slate-300 rounded-xs font-semibold text-slate-600" />
        </div>
      </div>

      <!-- Prompt Awal Sebelum Run Analysis -->
      <div id="sumDbPromptBox" class="flex-1 bg-white border border-dashed border-slate-400 rounded-xs flex flex-col items-center justify-center gap-2 p-6 text-center text-slate-600">
        <span class="text-[13px] font-extrabold text-[#0F294A]">📅 Filter Periode Wajib Dipilih</span>
        <span class="text-[11px] max-w-xl">Silakan tentukan <b>Start Date / End Date</b> terlebih dahulu (opsional pilih <b>WH</b>, <b>CH</b>, <b>Factory</b>, <b>Brand FAM</b>, atau <b>Brand</b>), lalu klik <b>Run Super Analysis</b> untuk menampilkan analisis lengkap 5 modul.</span>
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
          <span id="sumDbWdBadge" class="text-[10px] font-mono font-extrabold text-[#1E3A5F]">Periode: -</span>
        </div>

        <!-- PANEL 1: EXECUTIVE WH + CH + RISK & DECISION -->
        <div id="sumDbPanel_exec" class="sumdb-panel flex-1 overflow-y-auto space-y-2 pr-0.5">
          <div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs">
            <div class="bg-[#1E3A5F] text-white px-2.5 py-1 text-[10.5px] font-extrabold flex items-center justify-between">
              <span id="sumDbTableTitleTag">INTEGRATED TRAJECTORY PER WH &amp; CHANNEL (WS / NON WS): HISTORICAL • CURRENT • PREDICTIVE EOM</span>
              <span id="sumDbStockDateTag" class="text-amber-300 font-mono text-[10px]">Stock Date: -</span>
            </div>
            <div class="w-full overflow-x-auto lg:overflow-x-hidden">
              <table class="w-full table-fixed border-collapse text-[10px]">
                <thead class="bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">
                  <tr>
                    <th style="width:13%;" class="px-1.5 py-1 border-r border-slate-300 text-left">WH / Channel</th>
                    <th style="width:7.5%;" class="px-1 py-1 border-r border-slate-300 text-right">Master Cust</th>
                    <th style="width:7%;" class="px-1 py-1 border-r border-slate-300 text-right">% Active</th>
                    <th style="width:7%;" class="px-1 py-1 border-r border-slate-300 text-right">% CM</th>
                    <th style="width:7%;" class="px-1 py-1 border-r border-slate-300 text-right">% EC</th>
                    <th style="width:7%;" class="px-1 py-1 border-r border-slate-300 text-right">Dropsize</th>
                    <th style="width:9.5%;" class="px-1 py-1 border-r border-slate-300 text-right">Stock (Pack)</th>
                    <th style="width:7%;" class="px-1 py-1 border-r border-slate-300 text-right">Stock Bio</th>
                    <th style="width:6%;" class="px-1 py-1 border-r border-slate-300 text-right">DOI</th>
                    <th style="width:9.5%;" class="px-1 py-1 border-r border-slate-300 text-right">Historical Bio</th>
                    <th style="width:9.5%;" class="px-1 py-1 border-r border-slate-300 text-right">Current Bio</th>
                    <th style="width:10%;" class="px-1.5 py-1 text-right bg-[#1E3A5F] text-amber-300">Predictive EOM</th>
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

        <!-- PANEL 4: BRAND, DISTRIBUTION & DEP. STOCK (PC 2026 & PC 2027) -->
        <div id="sumDbPanel_brand" class="sumdb-panel hidden flex-1 bg-white border border-slate-300 rounded-xs overflow-hidden flex-col">
          <div class="bg-[#1E3A5F] text-white px-2.5 py-1 text-[10.5px] font-extrabold shrink-0">
            BRAND PERFORMANCE, DISTRIBUTION COVERAGE &amp; DEP. STOCK (PC 2026 • PC 2027 • DOI)
          </div>
          <div class="flex-1 overflow-y-auto overflow-x-auto lg:overflow-x-hidden">
            <table class="w-full table-fixed border-collapse text-[10px]">
              <thead class="sticky top-0 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">
                <tr>
                  <th style="width:18%;" class="px-1.5 py-1 border-r border-slate-300 text-left">Brand / SKU</th>
                  <th style="width:6%;" class="px-1 py-1 border-r border-slate-300 text-center">Status</th>
                  <th style="width:7%;" class="px-1 py-1 border-r border-slate-300 text-center">Factory</th>
                  <th style="width:8%;" class="px-1 py-1 border-r border-slate-300 text-center">Brand FAM</th>
                  <th style="width:6.5%;" class="px-1 py-1 border-r border-slate-300 text-right">% Dist</th>
                  <th style="width:7.5%;" class="px-1 py-1 border-r border-slate-300 text-right">Sales (Pk)</th>
                  <th style="width:7.5%;" class="px-1 py-1 border-r border-slate-300 text-right">Stock PC26</th>
                  <th style="width:7.5%;" class="px-1 py-1 border-r border-slate-300 text-right">Stock PC27</th>
                  <th style="width:8%;" class="px-1 py-1 border-r border-slate-300 text-right">Total Stock</th>
                  <th style="width:6%;" class="px-1 py-1 border-r border-slate-300 text-right">DOI</th>
                  <th style="width:8.5%;" class="px-1 py-1 border-r border-slate-300 text-right">Hist. Bio</th>
                  <th style="width:9.5%;" class="px-1.5 py-1 text-right">Curr / Pred Bio</th>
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

  window.onSumDbDateChanged = async function () {
    const rawS = (document.getElementById('sumDbFilterStartDate')?.value || '').trim();
    const rawE = (document.getElementById('sumDbFilterEndDate')?.value || '').trim();
    const sIso = rawS || rawE;
    const eIso = rawE || rawS;
    if (!sIso || !eIso) return;

    const mKeys = getMonthKeysInRange(sIso, eIso);
    const chunks = await Promise.all(mKeys.map(ym => loadSalesManifestAndMonth(ym)));
    populateSumDbProductDropdowns(chunks.flat(), dbState.depStockRows);
  };

  function renderSuperAnalysisDashboard(res) {
    const {
      startIso, endIso, prevStartIso, prevEndIso, factoryFilter, famFilter, brandFilterLabel,
      elapsedWd,
      flatTrajectoryRows, grandFinal, regionRows, salesmanRows, brandRows,
      risks, opportunities
    } = res;

    const tags = [];
    if (factoryFilter !== 'ALL') tags.push(`Factory: ${factoryFilter}`);
    if (famFilter !== 'ALL') tags.push(`FAM: ${famFilter}`);
    if (brandFilterLabel !== 'ALL') tags.push(`Brand: ${brandFilterLabel}`);
    const tagSuffix = tags.length > 0 ? ` • ${tags.join(' | ')}` : '';

    document.getElementById('sumDbWdBadge').textContent = `${startIso} s/d ${endIso} (${elapsedWd} WD) vs ${prevStartIso} s/d ${prevEndIso}${tagSuffix}`;
    document.getElementById('sumDbStockDateTag').textContent = `Stock Date: ${dbState.latestStockDate} (PC 2026 & PC 2027)`;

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
        sub: `${grandFinal.stockBio.toFixed(2)} Bio (PC26: ${Math.round(grandFinal.stockPack26).toLocaleString('id-ID')} | PC27: ${Math.round(grandFinal.stockPack27).toLocaleString('id-ID')}) • DOI ${grandFinal.doiDays.toFixed(1)}d`,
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
        sub: `vs Prev (${grandFinal.histBio.toFixed(2)} Bio): ${grandFinal.momGrowthPct >= 0 ? '+' : ''}${grandFinal.momGrowthPct.toFixed(1)}%`,
        border: 'border-slate-800',
        accent: grandFinal.momGrowthPct >= 0 ? 'text-emerald-700' : 'text-rose-700'
      }
    ];

    document.getElementById('sumDbFivePillarsGrid').innerHTML = cards.map(c => `
      <div class="bg-white border-l-4 ${c.border} border border-slate-300 rounded-xs p-2 shadow-2xs">
        <div class="text-[9.5px] font-extrabold text-slate-500 uppercase">${c.title}</div>
        <div class="text-[15.5px] font-black ${c.accent} mt-0.5">${c.main}</div>
        <div class="text-[9.5px] font-semibold text-slate-600 mt-0.5 truncate" title="${c.sub}">${c.sub}</div>
      </div>
    `).join('');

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

      const stockPackDisplay = (isWhCh || isGrandCh) ? '-' : Math.round(r.stockPack).toLocaleString('id-ID');
      const stockBioDisplay = (isWhCh || isGrandCh) ? '-' : r.stockBio.toFixed(2);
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
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${stockPackDisplay}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${stockBioDisplay}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${doiDisplay}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${r.histBio.toFixed(2)}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${r.currBio.toFixed(2)}</td>
          <td class="px-1.5 py-1 text-right font-mono ${predCls}">${r.predEomBio.toFixed(2)}</td>
        </tr>
      `;
    }).join('');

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

    document.getElementById('sumDbBrandBody').innerHTML = brandRows.map((b, i) => `
      <tr class="${i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-blue-50/60">
        <td class="px-1.5 py-1 border-r border-slate-200 font-bold text-slate-900 truncate">${b.brand}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-center">
          <span class="px-1.5 py-0.2 rounded-xs text-[8.5px] font-extrabold ${b.isNpl ? 'bg-amber-200 text-amber-950' : 'bg-slate-200 text-slate-700'}">${b.isNpl ? 'NPL' : 'Existing'}</span>
        </td>
        <td class="px-1 py-1 border-r border-slate-200 text-center font-semibold">${b.factory}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-center font-semibold text-slate-600 truncate">${b.fam}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-bold text-sky-700">${b.distPct.toFixed(1)}%</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${Math.round(b.currPack).toLocaleString('id-ID')}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${Math.round(b.stockPack26).toLocaleString('id-ID')}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${Math.round(b.stockPack27).toLocaleString('id-ID')}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono font-bold">${Math.round(b.stockPack).toLocaleString('id-ID')}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono ${b.stockPack > 0 && b.doiDays < 7 ? 'text-rose-600 font-extrabold' : ''}">${b.stockPack > 0 ? b.doiDays.toFixed(1) + 'd' : '-'}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${b.histBio.toFixed(2)}</td>
        <td class="px-1.5 py-1 text-right font-mono font-bold text-[#1E3A5F]">${b.currBio.toFixed(2)} / ${b.predBio.toFixed(2)}</td>
      </tr>
    `).join('');
  }

  // =========================================================================
  // 6. EKSEKUSI ANALISIS (START & END DATE), EXPORT EXCEL & MOUNT VIEW
  // =========================================================================
  window.runSummaryReportDbAnalysis = async function () {
    injectSummaryReportDbSection();

    const rawStart = (document.getElementById('sumDbFilterStartDate')?.value || '').trim();
    const rawEnd = (document.getElementById('sumDbFilterEndDate')?.value || '').trim();

    if (!rawStart && !rawEnd) {
      if (typeof showToast === 'function') {
        showToast('Pilih Start Date dan End Date terlebih dahulu!', 'warning');
      }
      return;
    }

    const startIso = rawStart || rawEnd;
    const endIso = rawEnd || rawStart;
    const prevStartIso = shiftDateIsoPrevMonth(startIso);
    const prevEndIso = shiftDateIsoPrevMonth(endIso);

    const btn = document.getElementById('sumDbInquiryBtn');
    const lbl = document.getElementById('sumDbInquiryLabel');
    if (btn) btn.disabled = true;
    if (lbl) lbl.textContent = 'Analyzing 5 Modules...';

    try {
      await loadMasterOrgSystem();
      await loadSalesManifestAndMonth('');

      const currMonthKeys = getMonthKeysInRange(startIso, endIso);
      const prevMonthKeys = getMonthKeysInRange(prevStartIso, prevEndIso);

      const [currChunks, prevChunks] = await Promise.all([
        Promise.all(currMonthKeys.map(ym => loadSalesManifestAndMonth(ym))),
        Promise.all(prevMonthKeys.map(ym => loadSalesManifestAndMonth(ym)))
      ]);

      const currentSalesPool = currChunks.flat();
      const prevSalesPool = prevChunks.flat();

      const [cmEcRows, masterOutlets, depStockRows] = await Promise.all([
        loadCmEcData(),
        loadCustDetailMaster(),
        loadDepStockData(true)
      ]);

      populateSumDbProductDropdowns([...currentSalesPool, ...prevSalesPool], depStockRows);

      const whFilter = document.getElementById('sumDbFilterWh')?.value || 'ALL';
      const chFilter = document.getElementById('sumDbFilterCh')?.value || 'ALL';
      const factoryFilter = document.getElementById('sumDbFilterFactory')?.value || 'ALL';
      const famFilter = document.getElementById('sumDbFilterFam')?.value || 'ALL';
      const brandSel = document.getElementById('sumDbFilterBrand');
      const brandFilterKey = brandSel?.value || 'ALL';
      const brandFilterLabel = brandFilterKey === 'ALL'
        ? 'ALL'
        : (brandSel?.options[brandSel.selectedIndex]?.text || brandFilterKey);

      const result = runSuperSynthesisEngine({
        startIso,
        endIso,
        prevStartIso,
        prevEndIso,
        whFilter,
        chFilter,
        factoryFilter,
        famFilter,
        brandFilterKey,
        brandFilterLabel,
        currentSalesPool,
        prevSalesPool,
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

  window.resetSummaryReportDbState = function () {
    dbState.hasQueried = false;
    dbState.analysisResult = null;

    ['sumDbFilterWh', 'sumDbFilterCh', 'sumDbFilterFactory', 'sumDbFilterFam', 'sumDbFilterBrand'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = 'ALL';
    });
    ['sumDbFilterStartDate', 'sumDbFilterEndDate'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });

    refreshCascadingBrandDropdown();

    const contentWrap = document.getElementById('sumDbContentWrap');
    if (contentWrap) {
      contentWrap.classList.add('hidden');
      contentWrap.classList.remove('flex');
    }
    document.getElementById('sumDbPromptBox')?.classList.remove('hidden');
  };

  window.exportSummaryDbReportCsv = function () {
    if (!dbState.hasQueried || !dbState.analysisResult) {
      if (typeof showToast === 'function') showToast('Klik Run Super Analysis terlebih dahulu.', 'warning');
      return;
    }
    const { startIso, endIso, flatTrajectoryRows, regionRows, salesmanRows, brandRows, risks, opportunities } = dbState.analysisResult;

    const lines = [
      `=== 1. EXECUTIVE SUMMARY (${startIso} s/d ${endIso}) ===`,
      ['WH / Channel', 'Master Cust', '% Active', '% CM', '% EC', 'Dropsize', 'Stock Pack', 'Stock Bio', 'DOI Days', 'Historical Bio', 'Current Bio', 'Predictive EOM Bio'].join(','),
      ...flatTrajectoryRows.map(r => [
        `"${r.csvLabel || r.label}"`,
        r.masterCnt,
        `"${r.activePct.toFixed(1)}%"`,
        `"${r.pctCm.toFixed(1)}%"`,
        `"${r.pctEc.toFixed(1)}%"`,
        r.dropsize.toFixed(1),
        Math.round(r.stockPack),
        r.stockBio.toFixed(2),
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
      '=== 6. BRAND & DEP STOCK (PC 2026 & PC 2027) ===',
      ['Brand', 'Status', 'Factory', 'Brand FAM', '% Dist', 'Sales Pack', 'Stock PC 2026', 'Stock PC 2027', 'Total Stock Pack', 'DOI', 'Hist Bio', 'Curr Bio', 'Pred Bio'].join(','),
      ...brandRows.map(b => [`"${b.brand}"`, b.isNpl ? 'NPL' : 'Existing', `"${b.factory}"`, `"${b.fam}"`, `"${b.distPct.toFixed(1)}%"`, Math.round(b.currPack), Math.round(b.stockPack26), Math.round(b.stockPack27), Math.round(b.stockPack), b.doiDays.toFixed(1), b.histBio.toFixed(2), b.currBio.toFixed(2), b.predBio.toFixed(2)].join(','))
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Super_Data_Analysis_${startIso}_to_${endIso}.csv`;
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

    window.resetSummaryReportDbState();

    // Muat daftar Factory, Brand FAM & Brand dari bulan terbaru & stok depo di latar belakang
    await loadSalesManifestAndMonth('');
    const latestYm = dbState.manifestMonths[dbState.manifestMonths.length - 1] || '2026-12';
    const [latestSales, depStock] = await Promise.all([
      loadSalesManifestAndMonth(latestYm),
      loadDepStockData(false)
    ]);
    populateSumDbProductDropdowns(latestSales, depStock);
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
