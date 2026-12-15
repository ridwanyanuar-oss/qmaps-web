// =========================================================================
// QMAPS MODULE: REPORT MNT. -> SUMMARY REPORT (DB) [SUPER DATA ANALYSIS]
// File: qmaps/js/summary-report-db.js
// Framework: 4C Sequential (Coverage, Compliance, Contribution, Channel)
//            + Visual 2x2 SWOT Matrix + 2x2 Eisenhower Matrix + Adaptive PDCA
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
    brandMetaLookup: {},
    salesCache: {},
    masterOutlets: [],
    cmEcRows: [],
    depStockRows: [],
    latestStockDate: '-',
    allKnownBrands: [],
    analysisResult: null
  };

  // =========================================================================
  // 1. HELPER NORMALISASI PROPER CASE, FORMATTER ANGKA & TANGGAL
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

  function fmtBio(val) {
    const n = Number(val) || 0;
    return n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtInt(val) {
    return Math.round(Number(val) || 0).toLocaleString('id-ID');
  }

  function fmtPct(val) {
    const n = Number(val) || 0;
    return `${n.toFixed(1).replace('.', ',')}%`;
  }

  function fmtSignedPct(val) {
    const n = Number(val) || 0;
    return `${n >= 0 ? '+' : ''}${n.toFixed(1).replace('.', ',')}%`;
  }

  function fmtShortDate(iso) {
    if (!iso || iso.length < 10) return iso || '-';
    return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  }

  function fmtFullDate(iso) {
    if (!iso || iso.length < 10) return iso || '-';
    return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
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
  // 2. LOADER MASTER ORG SYSTEM & 5 SUMBER DATA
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
  // 3. SUPER DATA ANALYSIS ENGINE: 4C + SWOT + EISENHOWER + ADAPTIVE PDCA
  // =========================================================================
  function createWhChannelBucket(label, wh, ch, rowType) {
    return {
      label,
      wh,
      ch,
      rowType,
      masterOutlets: new Set(),
      activeOutlets: new Set(),
      histBio: 0,
      currBio: 0,
      currPack: 0,
      currAmt: 0,
      trxCount: 0,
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

    const dailyTotalMap = {};
    const dailyByWhMap = {
      'Banjarmasin_Wh': {},
      'Batulicin_Wh': {},
      'Hulu Sungai_Wh': {}
    };
    const famBioMap = {};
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
          wh, region: reg, ch,
          srName: org ? org.name : '-',
          masterOutlets: new Set(),
          activeOutlets: new Set(),
          histBio: 0, currBio: 0, currPack: 0,
          tetap: 0, cm: 0, ec: 0, cmVolPack: 0
        };
      }
      return regionAcc[k];
    };

    const ensureSalesman = (wh, reg, nik, empName) => {
      const k = `${wh}||${reg}||${nik}`;
      if (!salesmanAcc[k]) {
        salesmanAcc[k] = {
          wh, region: reg, nik, empName,
          tetap: 0, cm: 0, ec: 0, volPack: 0, salesPrice: 0, days: 0
        };
      }
      return salesmanAcc[k];
    };

    const ensureBrand = (bKey, bLabel, factory = 'TSPM', fam = 'OTHER') => {
      if (!brandAcc[bKey]) {
        brandAcc[bKey] = {
          brandKey: bKey, brand: bLabel, factory, fam,
          isNpl: !prevBrandBio[bKey],
          histBio: 0, currBio: 0, currPack: 0,
          outlets: new Set(),
          stockPack26: 0, stockPack27: 0, stockPack: 0, stockBio: 0
        };
      }
      return brandAcc[bKey];
    };

    // 1. Master Customer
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

    // 3. Current Sales & Daily Trend
    curS.forEach(s => {
      const isPartner = s.factory.includes('PARTNER');
      const applySale = (bkt) => {
        bkt.currBio += s.bio;
        bkt.currPack += s.qty;
        bkt.currAmt += s.price;
        bkt.trxCount += 1;
        if (isPartner) bkt.partnerBio += s.bio;
        else bkt.tspmBio += s.bio;
        if (s.custCode) bkt.activeOutlets.add(s.custCode);
      };

      if (whTree[s.wh]) {
        applySale(whTree[s.wh].main);
        applySale(whTree[s.wh].byCh[s.ch]);
      }
      applySale(grandTree.main);
      applySale(grandTree.byCh[s.ch]);

      if (s.iso) {
        dailyTotalMap[s.iso] = (dailyTotalMap[s.iso] || 0) + s.bio;
        if (dailyByWhMap[s.wh]) {
          dailyByWhMap[s.wh][s.iso] = (dailyByWhMap[s.wh][s.iso] || 0) + s.bio;
        }
      }

      const fmKey = s.fam || 'OTHER';
      if (!famBioMap[fmKey]) famBioMap[fmKey] = { fam: fmKey, factory: s.factory, bio: 0, pack: 0 };
      famBioMap[fmKey].bio += s.bio;
      famBioMap[fmKey].pack += s.qty;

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

    // 5. Dep. Stock Status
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
      const hasHist = b.histBio > 0;
      const momGrowthPct = hasHist ? ((b.currBio - b.histBio) / b.histBio) * 100 : null;
      const avgDailyPack = b.currPack / elapsedWd;
      const hasStock = b.stockPack > 0;
      const doiDays = (hasStock && avgDailyPack > 0) ? (b.stockPack / avgDailyPack) : null;

      return {
        ...b,
        masterCnt: mCnt,
        activeCnt: aCnt,
        activePct,
        hasCmEc: b.cm > 0 || b.tetap > 0,
        pctCm,
        pctEc,
        dropsize,
        avgDailyBio,
        predEomBio,
        hasHist,
        momGrowthPct,
        hasStock,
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

    const sortedDates = Object.keys(dailyTotalMap).sort();
    const dailySeries = sortedDates.map(d => ({
      iso: d,
      label: fmtShortDate(d),
      total: dailyTotalMap[d] || 0,
      'Banjarmasin_Wh': dailyByWhMap['Banjarmasin_Wh'][d] || 0,
      'Batulicin_Wh': dailyByWhMap['Batulicin_Wh'][d] || 0,
      'Hulu Sungai_Wh': dailyByWhMap['Hulu Sungai_Wh'][d] || 0
    }));

    let peakDay = null;
    let lowestDay = null;
    let dodPct = null;
    if (dailySeries.length > 0) {
      peakDay = [...dailySeries].sort((a, b) => b.total - a.total)[0];
      const nonZeroDays = dailySeries.filter(x => x.total > 0);
      lowestDay = (nonZeroDays.length > 0 ? nonZeroDays : dailySeries).sort((a, b) => a.total - b.total)[0];
      if (dailySeries.length >= 2) {
        const last = dailySeries[dailySeries.length - 1].total;
        const prev = dailySeries[dailySeries.length - 2].total;
        if (prev > 0) dodPct = ((last - prev) / prev) * 100;
      }
    }

    const famBreakdown = Object.values(famBioMap)
      .filter(f => f.bio > 0)
      .sort((a, b) => b.bio - a.bio);

    const regionRows = Object.values(regionAcc)
      .map(r => {
        const mCnt = r.masterOutlets.size;
        const aCnt = r.activeOutlets.size;
        const denom = Math.max(mCnt, aCnt, 1);
        const activePct = (aCnt / denom) * 100;
        const pctEc = r.cm > 0 ? (r.ec / r.cm) * 100 : null;
        const dropsize = r.ec > 0 ? (r.cmVolPack / r.ec) : (aCnt > 0 ? r.currPack / aCnt : 0);
        const predBio = r.currBio + ((r.currBio / elapsedWd) * remainingWdInMonth);
        return { ...r, masterCnt: mCnt, activeCnt: aCnt, activePct, pctEc, dropsize, predBio };
      })
      .filter(r => r.currBio > 0 || r.histBio > 0 || r.masterCnt > 0)
      .sort((a, b) => compareWhOrder(a.wh, b.wh) || b.currBio - a.currBio);

    const salesmanRows = Object.values(salesmanAcc)
      .map(s => {
        const pctCm = s.tetap > 0 ? (s.cm / s.tetap) * 100 : 0;
        const pctEc = s.cm > 0 ? (s.ec / s.cm) * 100 : 0;
        const dropsize = s.ec > 0 ? (s.volPack / s.ec) : 0;
        return { ...s, pctCm, pctEc, dropsize };
      })
      .filter(s => s.cm > 0 || s.volPack > 0)
      .sort((a, b) => b.volPack - a.volPack);

    const totalMasterAll = Math.max(grandFinal.masterCnt, grandFinal.activeCnt, 1);
    const brandRows = Object.values(brandAcc)
      .map(b => {
        const histBio = prevBrandBio[b.brandKey] || 0;
        const predBio = b.currBio + ((b.currBio / elapsedWd) * remainingWdInMonth);
        const distPct = (b.outlets.size / totalMasterAll) * 100;
        const avgDailyPack = b.currPack / elapsedWd;
        const doiDays = (b.stockPack > 0 && avgDailyPack > 0) ? (b.stockPack / avgDailyPack) : null;
        return {
          ...b,
          outletCnt: b.outlets.size,
          distPct,
          histBio,
          predBio,
          doiDays
        };
      })
      .filter(b => b.currBio > 0 || b.histBio > 0 || b.stockPack > 0)
      .sort((a, b) => (a.isNpl === b.isNpl ? b.currBio - a.currBio : (a.isNpl ? -1 : 1)));

    // =========================================================================
    // A. PRINSIP BERURUT 4C (1. COVERAGE -> 2. COMPLIANCE -> 3. CONTRIBUTION -> 4. CHANNEL)
    // =========================================================================
    const scopeLabels = [];
    if (whFilter !== 'ALL') scopeLabels.push(`WH ${whFilter}`);
    if (chFilter !== 'ALL') scopeLabels.push(`Channel ${chFilter}`);
    if (factoryFilter !== 'ALL') scopeLabels.push(`Factory ${factoryFilter}`);
    if (famFilter !== 'ALL') scopeLabels.push(`Brand FAM ${famFilter}`);
    if (brandFilterKey !== 'ALL') scopeLabels.push(`SKU ${brandFilterLabel}`);
    const activeScopeText = scopeLabels.length > 0 ? scopeLabels.join(' • ') : 'Seluruh AMO Banjarmasin (3 WH • WS & NON WS)';

    const topBrandObj = [...brandRows].sort((a, b) => b.currBio - a.currBio)[0] || null;
    const nplList = brandRows.filter(b => b.isNpl && b.currBio > 0);
    const dormantCnt = Math.max(0, grandFinal.masterCnt - grandFinal.activeCnt);

    // C1: COVERAGE
    const c1Headline = grandFinal.masterCnt > 0
      ? `${fmtPct(grandFinal.activePct)} Outlet Active (${fmtInt(grandFinal.activeCnt)} / ${fmtInt(grandFinal.masterCnt)})`
      : `${fmtInt(grandFinal.activeCnt)} Outlet Bertransaksi`;
    const c1Detail = grandFinal.masterCnt > 0
      ? `Tersisa <b>${fmtInt(dormantCnt)} outlet pasif</b> yang belum order.${topBrandObj ? ` Penetrasi tertinggi dipegang <b>${topBrandObj.brand}</b> (${fmtPct(topBrandObj.distPct)}).` : ''}${nplList.length > 0 ? ` SKU baru NPL (<b>${nplList[0].brand}</b>) baru menjangkau <b>${fmtPct(nplList[0].distPct)}</b> outlet.` : ''}`
      : `Seluruh transaksi tercatat dari <b>${fmtInt(grandFinal.activeCnt)} outlet aktif</b> pada cakupan ${activeScopeText}.`;

    // C2: COMPLIANCE
    const c2Headline = grandFinal.hasCmEc
      ? `CM ${fmtPct(grandFinal.pctCm)} • EC/CM ${fmtPct(grandFinal.pctEc)}`
      : (grandFinal.hasStock ? `Stock ${fmtInt(grandFinal.stockPack)} Pack` : `${fmtInt(grandFinal.trxCount)} Transaksi`);
    const c2Parts = [];
    if (grandFinal.hasCmEc) {
      c2Parts.push(`Kepatuhan kunjungan <b>${fmtPct(grandFinal.pctCm)}</b> (${fmtInt(grandFinal.cm)} CM) menghasilkan konversi order <b>${fmtPct(grandFinal.pctEc)}</b> (${fmtInt(grandFinal.ec)} EC)`);
    }
    if (grandFinal.hasStock) {
      c2Parts.push(`stok depo siap jual <b>${fmtInt(grandFinal.stockPack)} Pack</b> (PC26: ${fmtInt(grandFinal.stockPack26)} | PC27: ${fmtInt(grandFinal.stockPack27)})${grandFinal.doiDays !== null ? ` dengan ketahanan <b>DOI ${grandFinal.doiDays.toFixed(1).replace('.', ',')} hari</b>` : ''}`);
    }
    const c2Detail = c2Parts.length > 0 ? `${c2Parts.join(', serta ')}.` : `Eksekusi order berjalan stabil pada ${fmtInt(grandFinal.trxCount)} faktur.`;

    // C3: CONTRIBUTION
    const c3Headline = `${fmtBio(grandFinal.currBio)} Bio → EOM ${fmtBio(grandFinal.predEomBio)} Bio`;
    const histCompareText = grandFinal.hasHist
      ? ` dibanding periode lalu <b>${fmtBio(grandFinal.histBio)} Bio</b> (<b>${fmtSignedPct(grandFinal.momGrowthPct)}</b>)`
      : ` sebagai basis ekspansi baru`;
    const c3Detail = `Realisasi <b>${fmtBio(grandFinal.currBio)} Bio</b> (<b>${fmtInt(grandFinal.currPack)} Pack</b> | Dropsize <b>${grandFinal.dropsize.toFixed(1).replace('.', ',')} Pk</b>)${histCompareText}. Laju <b>${fmtBio(grandFinal.avgDailyBio)} Bio/WD</b> (${elapsedWd} WD) memproyeksikan tutup bulan <b>${fmtBio(grandFinal.predEomBio)} Bio</b>.`;

    // C4: CHANNEL
    let c4Headline = '';
    let c4Detail = '';
    if (chFilter === 'ALL' && grandFinal.currBio > 0) {
      const wsBio = grandTree.byCh['WS'].currBio;
      const nonWsBio = grandTree.byCh['NON WS'].currBio;
      const wsPct = (wsBio / grandFinal.currBio) * 100;
      c4Headline = `WS ${fmtPct(wsPct)} • NON WS ${fmtPct(100 - wsPct)}`;
      c4Detail = `Saluran grosir <b>WS</b> menyumbang <b>${fmtBio(wsBio)} Bio</b> (${fmtPct(wsPct)}) dan ritel <b>NON WS</b> sebesar <b>${fmtBio(nonWsBio)} Bio</b> (${fmtPct(100 - wsPct)}).`;
    } else {
      c4Headline = chFilter !== 'ALL' ? `Fokus Channel ${chFilter}` : 'Portofolio Produk';
      const topFam = famBreakdown[0];
      c4Detail = topFam
        ? `Pada segmen <b>${chFilter !== 'ALL' ? chFilter : activeScopeText}</b>, kontributor utama berasal dari <b>${topFam.fam}</b> sebesar <b>${fmtBio(topFam.bio)} Bio</b> (${fmtPct((topFam.bio / (grandFinal.currBio || 1)) * 100)}).`
        : `Distribusi terfokus pada cakupan ${activeScopeText}.`;
    }

    const fourCCards = [
      { code: '1. COVERAGE', subtitle: 'Jangkauan Outlet & SKU', headline: c1Headline, detail: c1Detail, badgeBg: 'bg-sky-700', border: 'border-sky-400' },
      { code: '2. COMPLIANCE', subtitle: 'Kepatuhan Rute & Stok', headline: c2Headline, detail: c2Detail, badgeBg: 'bg-amber-600', border: 'border-amber-400' },
      { code: '3. CONTRIBUTION', subtitle: 'Volume, Margin & EOM', headline: c3Headline, detail: c3Detail, badgeBg: 'bg-emerald-700', border: 'border-emerald-400' },
      { code: '4. CHANNEL', subtitle: 'Struktur WS vs NON WS', headline: c4Headline, detail: c4Detail, badgeBg: 'bg-indigo-700', border: 'border-indigo-400' }
    ];

    // =========================================================================
    // B. MUTASI STOK ANTAR WH (UNTUK RISIKO & EISENHOWER)
    // =========================================================================
    const mutationList = [];
    if (whFilter === 'ALL' && grandFinal.hasStock) {
      const brandGroups = {};
      Object.values(whBrandStockMatrix).forEach(item => {
        if (!brandGroups[item.brandKey]) brandGroups[item.brandKey] = [];
        const avgDailyPack = item.currPack / elapsedWd;
        const coverWd = avgDailyPack > 0 ? (item.stockPack / avgDailyPack) : (item.stockPack > 0 ? 99 : 0);
        brandGroups[item.brandKey].push({ ...item, avgDailyPack, coverWd });
      });

      Object.values(brandGroups).forEach(items => {
        const deficits = items.filter(x => x.avgDailyPack > 0 && x.coverWd <= 7).sort((a, b) => a.coverWd - b.coverWd);
        const donors = items.filter(x => x.coverWd >= 14 && x.stockPack > 0).sort((a, b) => b.coverWd - a.coverWd);
        deficits.forEach(def => {
          const don = donors.find(d => d.wh !== def.wh);
          if (don) {
            const movablePack = Math.min(Math.round(Math.max(50, (def.avgDailyPack * 10) - def.stockPack)), Math.round(don.stockPack * 0.4));
            if (movablePack >= 50) {
              mutationList.push({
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
    }

    // =========================================================================
    // C. VISUAL 2x2 SWOT MATRIX (SIMPLE & EASY TO DIGEST: SALESMAN TO GM)
    // =========================================================================
    const swot = {
      S: [], // Strengths
      W: [], // Weaknesses
      O: [], // Opportunities
      T: []  // Threats
    };

    // Strengths
    if (whFilter === 'ALL' && whOnlySummaries.length > 0) {
      const topW = [...whOnlySummaries].sort((a, b) => b.currBio - a.currBio)[0];
      if (topW && topW.currBio > 0) {
        swot.S.push(`<b>${topW.wh}</b> menjadi motor utama dengan <b>${fmtBio(topW.currBio)} Bio</b> (${fmtPct((topW.currBio / (grandFinal.currBio || 1)) * 100)} share).`);
      }
    } else if (regionRows.length > 0) {
      swot.S.push(`<b>Region ${regionRows[0].region} (${regionRows[0].srName})</b> memimpin performa dengan <b>${fmtBio(regionRows[0].currBio)} Bio</b>.`);
    }
    if (grandFinal.hasCmEc && grandFinal.pctEc >= 80) {
      swot.S.push(`Konversi order lapangan kuat (<b>%EC ${fmtPct(grandFinal.pctEc)}</b> & <b>%CM ${fmtPct(grandFinal.pctCm)}</b>).`);
    }
    if (topBrandObj) {
      swot.S.push(`Produk unggulan <b>${topBrandObj.brand}</b> mendominasi <b>${fmtBio(topBrandObj.currBio)} Bio</b> (${fmtInt(topBrandObj.outletCnt)} outlet).`);
    }

    // Weaknesses
    const lowEcWhs = whOnlySummaries.filter(w => w.hasCmEc && w.pctEc < 82);
    if (lowEcWhs.length > 0) {
      swot.W.push(`Strike rate rendah di <b>${lowEcWhs.map(w => `${w.wh} (${fmtPct(w.pctEc)})`).join(', ')}</b>.`);
    }
    if (whFilter === 'ALL' && whOnlySummaries.length >= 2) {
      const sortedDrop = [...whOnlySummaries].filter(w => w.dropsize > 0).sort((a, b) => a.dropsize - b.dropsize);
      if (sortedDrop.length >= 2 && sortedDrop[0].dropsize < sortedDrop[sortedDrop.length - 1].dropsize) {
        swot.W.push(`Dropsize <b>${sortedDrop[0].wh}</b> (${sortedDrop[0].dropsize.toFixed(1)} Pk) tertinggal jauh dari <b>${sortedDrop[sortedDrop.length - 1].wh}</b> (${sortedDrop[sortedDrop.length - 1].dropsize.toFixed(1)} Pk).`);
      }
    }
    if (grandFinal.masterCnt > 0 && dormantCnt > 0) {
      swot.W.push(`Masih ada <b>${fmtInt(dormantCnt)} outlet dormant</b> (${fmtPct(100 - grandFinal.activePct)}) belum transaksi.`);
    }
    if (swot.W.length === 0) {
      swot.W.push(`Pemerataan SKU pendamping masih terpusat pada 1–2 brand utama.`);
    }

    // Opportunities
    if (nplList.length > 0) {
      swot.O.push(`Ruang ekspansi <b>${nplList.length} SKU baru NPL</b> (${nplList[0].brand}: baru <b>${fmtPct(nplList[0].distPct)}</b> outlet).`);
    }
    if (chFilter === 'ALL' && grandFinal.currBio > 0) {
      const nonWsPct = ((grandTree.byCh['NON WS'].currBio) / grandFinal.currBio) * 100;
      swot.O.push(`Peningkatan penetrasi ritel <b>NON WS</b> (saat ini <b>${fmtPct(nonWsPct)}</b>) melalui paket bundling.`);
    }
    if (remainingWdInMonth > 0) {
      swot.O.push(`Masih tersedia <b>${remainingWdInMonth} hari kerja efektif</b> untuk mengejar akselerasi closing EOM <b>${fmtBio(grandFinal.predEomBio)} Bio</b>.`);
    }

    // Threats
    const lowDoiWhs = whOnlySummaries.filter(w => w.hasStock && w.doiDays !== null && w.doiDays < 7);
    if (lowDoiWhs.length > 0) {
      swot.T.push(`Risiko Out-of-Stock (DOI &lt; 7 hari) di <b>${lowDoiWhs.map(w => `${w.wh} (${w.doiDays.toFixed(1)}d)`).join(', ')}</b>.`);
    }
    const minusWhs = whOnlySummaries.filter(w => w.hasHist && w.momGrowthPct !== null && w.momGrowthPct < -5);
    if (minusWhs.length > 0) {
      swot.T.push(`Penurunan volume vs bulan lalu di <b>${minusWhs.map(w => `${w.wh} (${fmtSignedPct(w.momGrowthPct)})`).join(', ')}</b>.`);
    }
    if (mutationList.length > 0) {
      swot.T.push(`Ketimpangan stok <b>${mutationList[0].brand}</b> (${mutationList[0].toWh} tipis vs ${mutationList[0].fromWh} berlebih).`);
    }
    if (swot.T.length === 0) {
      swot.T.push(`Potensi perlambatan order menjelang akhir pekan jika frekuensi kunjungan WS tidak dikawal.`);
    }

    // =========================================================================
    // D. VISUAL 2x2 EISENHOWER MATRIX (PRIORITAS KEPUTUSAN)
    // =========================================================================
    const eisenhower = {
      q1_do: [],       // Urgent & Important
      q2_schedule: [], // Important, Not Urgent
      q3_delegate: [], // Urgent, Not Important (Rutin Lapangan)
      q4_monitor: []   // Not Urgent, Not Important
    };

    if (lowDoiWhs.length > 0) {
      eisenhower.q1_do.push(`Terbitkan DO / suplai stok darurat ke <b>${lowDoiWhs.map(w => w.wh).join(', ')}</b> (DOI &lt; 7 hari).`);
    }
    if (mutationList.length > 0) {
      const m0 = mutationList[0];
      eisenhower.q1_do.push(`Mutasikan <b>${m0.brand}</b> (~${fmtInt(m0.pack)} Pk) dari <b>${m0.fromWh}</b> ke <b>${m0.toWh}</b>.`);
    }
    if (minusWhs.length > 0) {
      eisenhower.q1_do.push(`Kejar gap volume <b>${minusWhs[0].wh}</b> (${fmtBio(Math.max(0, minusWhs[0].histBio - minusWhs[0].currBio))} Bio) via order WS hari ini.`);
    }
    if (eisenhower.q1_do.length === 0) {
      eisenhower.q1_do.push(`Kawal pencapaian harian minimal <b>${fmtBio(grandFinal.avgDailyBio)} Bio/WD</b> selama sisa <b>${remainingWdInMonth} WD</b>.`);
    }

    if (nplList.length > 0) {
      eisenhower.q2_schedule.push(`Jadwalkan wajib tawar SKU NPL (<b>${nplList[0].brand}</b>) di seluruh rute minggu depan (target dist &gt; 50%).`);
    }
    if (dormantCnt > 0) {
      eisenhower.q2_schedule.push(`Susun jadwal reaktivasi <b>${fmtInt(dormantCnt)} outlet dormant</b> pada rute kunjungan reguler.`);
    }
    eisenhower.q2_schedule.push(`Terapkan paket bundling SKU fast-moving untuk menaikkan Dropsize dari <b>${grandFinal.dropsize.toFixed(1)} Pk</b>.`);

    const lowEcSrs = salesmanRows.filter(s => s.cm >= 30 && s.pctEc < 75).slice(0, 2);
    if (lowEcSrs.length > 0) {
      eisenhower.q3_delegate.push(`Supervisor/TL wajib dampingi (joint-visit) SR dengan %EC rendah: <b>${lowEcSrs.map(s => `${s.empName} [${s.region}]`).join(', ')}</b>.`);
    } else {
      eisenhower.q3_delegate.push(`Delegasikan pengecekan harian rasio CM-to-EC kepada Team Leader setiap sore sebelum closing.`);
    }
    eisenhower.q3_delegate.push(`Admin Gudang cek rotasi FIFO pita cukai <b>PC 2026</b> sebelum pengeluaran <b>PC 2027</b>.`);

    const zeroSellBrands = brandRows.filter(b => b.currPack === 0 && b.stockPack > 0).slice(0, 2);
    if (zeroSellBrands.length > 0) {
      eisenhower.q4_monitor.push(`Evaluasi stok mengendap tanpa transaksi: <b>${zeroSellBrands.map(b => b.brand).join(', ')}</b>.`);
    }
    eisenhower.q4_monitor.push(`Kurangi kunjungan dummy berulang pada outlet tanpa potensi order agar waktu SR efektif.`);

    // =========================================================================
    // E. ADAPTIVE SITUATION LEARNING (SIMPLE PDCA LOOP)
    // =========================================================================
    const targetEomRef = grandFinal.hasHist ? Math.max(grandFinal.histBio, grandFinal.predEomBio) : grandFinal.predEomBio;
    const gapToTarget = Math.max(0, targetEomRef - grandFinal.currBio);
    const reqDailyBio = remainingWdInMonth > 0 ? (gapToTarget / remainingWdInMonth) : 0;

    const pdca = [
      {
        letter: 'P',
        title: 'PLAN (Target & Fokus)',
        color: 'bg-sky-700',
        border: 'border-sky-300',
        text: remainingWdInMonth > 0
          ? `Kunci target closing <b>${fmtBio(targetEomRef)} Bio</b>. Kebutuhan laju harian sisa <b>${remainingWdInMonth} WD</b> adalah <b>${fmtBio(reqDailyBio)} Bio/WD</b>.`
          : `Periode bulan penuh selesai dengan realisasi <b>${fmtBio(grandFinal.currBio)} Bio</b>; tetapkan baseline bulan depan +10%.`
      },
      {
        letter: 'D',
        title: 'DO (Eksekusi Tim)',
        color: 'bg-amber-600',
        border: 'border-amber-300',
        text: `Fokuskan order besar pada saluran <b>WS</b> (${whFilter === 'ALL' ? 'terutama Banjarmasin_Wh & Hulu Sungai_Wh' : whFilter}) dan wajib tawar <b>${topBrandObj ? topBrandObj.brand : 'SKU unggulan'}</b> di setiap kunjungan.`
      },
      {
        letter: 'C',
        title: 'CHECK (Kontrol Harian)',
        color: 'bg-emerald-700',
        border: 'border-emerald-300',
        text: `Pantau 3 angka kunci setiap hari: <b>%EC &ge; 85%</b>, <b>DOI Stok &ge; 7 hari</b>, dan pencapaian harian minimal <b>${fmtBio(grandFinal.avgDailyBio)} Bio/WD</b>.`
      },
      {
        letter: 'A',
        title: 'ACT (Adaptasi Cepat)',
        color: 'bg-indigo-700',
        border: 'border-indigo-300',
        text: lowDoiWhs.length > 0
          ? `Segera geser stok dari gudang surplus ke <b>${lowDoiWhs[0].wh}</b> dan alihkan fokus SR ke outlet aktif ber-dropsize tinggi.`
          : `Jika run-rate harian di bawah target, segera aktifkan program bundling WS & reaktivasi outlet dormant pada rute terdekat.`
      }
    ];

    return {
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
      activeScopeText,
      elapsedWd,
      remainingWdInMonth,
      totalWd,
      dailySeries,
      peakDay,
      lowestDay,
      dodPct,
      famBreakdown,
      fourCCards,
      swot,
      eisenhower,
      pdca,
      flatTrajectoryRows,
      whOnlySummaries,
      grandFinal,
      regionRows,
      salesmanRows,
      brandRows
    };
  }

  // =========================================================================
  // 4. SVG VISUAL CHART RENDERERS (DONUT, HORIZONTAL BAR & DAILY TREND LINE)
  // =========================================================================
  function buildDonutChartSvg(res) {
    const { whFilter, factoryFilter, grandFinal, whOnlySummaries, famBreakdown } = res;
    const total = grandFinal.currBio || 0;
    if (total <= 0) {
      return `<div class="h-32 flex items-center justify-center text-slate-400 text-[10px]">Tidak ada volume pada filter ini</div>`;
    }

    let slices = [];
    let chartTitle = 'KOMPOSISI FACTORY';
    if (factoryFilter === 'ALL' && grandFinal.tspmBio > 0 && grandFinal.partnerBio > 0) {
      chartTitle = 'FACTORY SHARE (TSPM vs PARTNER)';
      slices = [
        { label: 'TSPM', val: grandFinal.tspmBio, color: '#0284C7' },
        { label: 'PARTNER', val: grandFinal.partnerBio, color: '#F59E0B' }
      ];
    } else if (whFilter === 'ALL' && whOnlySummaries.filter(w => w.currBio > 0).length > 1) {
      chartTitle = 'WAREHOUSE SHARE (BIO)';
      const palette = ['#0284C7', '#10B981', '#F59E0B'];
      slices = whOnlySummaries
        .filter(w => w.currBio > 0)
        .map((w, i) => ({ label: w.wh.replace('_Wh', ''), val: w.currBio, color: palette[i % palette.length] }));
    } else {
      chartTitle = 'BRAND FAMILY SHARE (BIO)';
      const palette = ['#0284C7', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899'];
      slices = famBreakdown.slice(0, 5).map((f, i) => ({ label: f.fam, val: f.bio, color: palette[i % palette.length] }));
    }

    const r = 34;
    const circ = 2 * Math.PI * r;
    let offset = 0;
    const circlesHtml = slices.map(s => {
      const pct = s.val / total;
      const dash = pct * circ;
      const html = `<circle cx="46" cy="46" r="${r}" fill="transparent" stroke="${s.color}" stroke-width="13" stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" />`;
      offset += dash;
      return html;
    }).join('');

    const legendHtml = slices.map(s => {
      const pct = (s.val / total) * 100;
      return `
        <div class="flex items-center justify-between gap-2 text-[9.5px]">
          <span class="flex items-center gap-1.5 font-bold text-slate-700 truncate">
            <span class="w-2.5 h-2.5 rounded-xs shrink-0" style="background:${s.color};"></span>
            <span class="truncate">${s.label}</span>
          </span>
          <span class="font-mono font-extrabold text-slate-900 shrink-0">${fmtBio(s.val)} (${fmtPct(pct)})</span>
        </div>
      `;
    }).join('');

    return `
      <div class="text-[9.5px] font-extrabold text-[#1E3A5F] uppercase mb-1.5">${chartTitle}</div>
      <div class="flex items-center gap-3">
        <svg viewBox="0 0 92 92" class="w-24 h-24 shrink-0 -rotate-90">
          <circle cx="46" cy="46" r="${r}" fill="transparent" stroke="#E2E8F0" stroke-width="13" />
          ${circlesHtml}
        </svg>
        <div class="flex-1 space-y-1.5 min-w-0">
          <div class="text-[11px] font-black text-slate-900 border-b border-slate-200 pb-0.5">Total: ${fmtBio(total)} Bio</div>
          ${legendHtml}
        </div>
      </div>
    `;
  }

  function buildHorizontalBarsHtml(res) {
    const { chFilter, grandFinal, famBreakdown, whOnlySummaries, whFilter } = res;
    const total = grandFinal.currBio || 1;
    const sections = [];

    if (chFilter === 'ALL' && grandFinal.currBio > 0) {
      const chItems = ALLOWED_CH_LIST.map(ch => ({
        label: ch,
        bio: grandFinal.byCh[ch]?.currBio || 0,
        color: ch === 'WS' ? 'bg-sky-500' : 'bg-amber-500'
      })).filter(x => x.bio > 0);

      if (chItems.length > 0) {
        sections.push(`
          <div>
            <div class="text-[9.5px] font-extrabold text-[#1E3A5F] uppercase mb-1">CHANNEL CONTRIBUTION (WS vs NON WS)</div>
            <div class="space-y-1">
              ${chItems.map(c => {
                const pct = (c.bio / total) * 100;
                return `
                  <div class="space-y-0.5">
                    <div class="flex justify-between text-[9.5px] font-bold">
                      <span>${c.label}</span>
                      <span class="font-mono">${fmtBio(c.bio)} Bio (${fmtPct(pct)})</span>
                    </div>
                    <div class="w-full h-2 bg-slate-200 rounded-xs overflow-hidden">
                      <div class="h-full ${c.color}" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `);
      }
    }

    if (famBreakdown.length > 0) {
      sections.push(`
        <div>
          <div class="text-[9.5px] font-extrabold text-[#1E3A5F] uppercase mb-1">VOLUME &amp; SHARE BY BRAND FAMILY</div>
          <div class="space-y-1">
            ${famBreakdown.slice(0, 5).map(f => {
              const pct = (f.bio / total) * 100;
              const barColor = f.factory === 'PARTNER' ? 'bg-amber-500' : 'bg-emerald-600';
              return `
                <div class="space-y-0.5">
                  <div class="flex justify-between text-[9.5px] font-bold">
                    <span class="truncate">${f.fam} <span class="text-[8.5px] text-slate-500">(${f.factory})</span></span>
                    <span class="font-mono shrink-0">${fmtBio(f.bio)} Bio (${fmtPct(pct)})</span>
                  </div>
                  <div class="w-full h-2 bg-slate-200 rounded-xs overflow-hidden">
                    <div class="h-full ${barColor}" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `);
    }

    if (whFilter === 'ALL' && whOnlySummaries.length > 0) {
      sections.push(`
        <div>
          <div class="text-[9.5px] font-extrabold text-[#1E3A5F] uppercase mb-1">RANKING WAREHOUSE (PROPER CASE)</div>
          <div class="space-y-1">
            ${[...whOnlySummaries].sort((a, b) => b.currBio - a.currBio).map((w, idx) => {
              const pct = (w.currBio / total) * 100;
              return `
                <div class="flex items-center justify-between text-[9.5px] font-bold bg-slate-50 px-1.5 py-0.5 rounded-xs border border-slate-200">
                  <span>#${idx + 1} ${w.wh}</span>
                  <span class="font-mono text-[#1E3A5F]">${fmtBio(w.currBio)} Bio (${fmtPct(pct)})</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `);
    }

    return sections.join('<div class="my-2 border-t border-slate-200"></div>');
  }

  function buildDailyTrendChartHtml(res) {
    const { dailySeries, peakDay, lowestDay, dodPct, grandFinal, whFilter, whOnlySummaries } = res;
    if (!dailySeries || dailySeries.length === 0) {
      return `<div class="h-44 flex items-center justify-center text-slate-400 text-[10.5px]">Tidak ada transaksi harian pada rentang tanggal yang dipilih.</div>`;
    }

    const renderSingleSparkline = (title, seriesKey, accentHex, fillRgba, subShareText) => {
      const vals = dailySeries.map(d => d[seriesKey] || 0);
      const maxVal = Math.max(...vals, 0.01);
      const W = 620;
      const H = 68;
      const padX = 18;
      const padTop = 14;
      const padBot = 16;
      const plotW = W - padX * 2;
      const plotH = H - padTop - padBot;

      const pts = dailySeries.map((d, idx) => {
        const x = dailySeries.length === 1 ? W / 2 : padX + (idx / (dailySeries.length - 1)) * plotW;
        const y = padTop + plotH - ((d[seriesKey] || 0) / maxVal) * plotH;
        return { x, y, val: d[seriesKey] || 0, label: d.label };
      });

      const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
      const areaPath = pts.length > 1
        ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
        : '';

      const stepLabel = dailySeries.length > 16 ? Math.ceil(dailySeries.length / 12) : 1;
      const dotsAndLabels = pts.map((p, idx) => {
        const showText = idx % stepLabel === 0 || idx === pts.length - 1;
        return `
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.8" fill="${accentHex}" stroke="#0F172A" stroke-width="1" />
          ${showText ? `<text x="${p.x.toFixed(1)}" y="${Math.max(9, p.y - 4).toFixed(1)}" text-anchor="middle" fill="#F8FAFC" font-size="7.5" font-weight="700">${p.val.toFixed(1)}</text>` : ''}
          ${showText ? `<text x="${p.x.toFixed(1)}" y="${H - 3}" text-anchor="middle" fill="#94A3B8" font-size="7">${p.label}</text>` : ''}
        `;
      }).join('');

      const seriesSum = vals.reduce((a, b) => a + b, 0);

      return `
        <div class="bg-[#0F1E36] border border-slate-700 rounded-xs p-2 flex flex-col sm:flex-row items-center gap-2">
          <div class="w-full sm:w-32 shrink-0">
            <div class="text-[10px] font-extrabold text-white truncate">${title}</div>
            <div class="text-[13px] font-black text-amber-300 font-mono">${fmtBio(seriesSum)} Bio</div>
            <div class="text-[9px] text-sky-300 font-semibold">${subShareText}</div>
          </div>
          <div class="flex-1 w-full min-w-0">
            <svg viewBox="0 0 ${W} ${H}" class="w-full h-16 overflow-visible">
              ${areaPath ? `<path d="${areaPath}" fill="${fillRgba}" />` : ''}
              ${pts.length > 1 ? `<path d="${linePath}" fill="none" stroke="${accentHex}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />` : ''}
              ${dotsAndLabels}
            </svg>
          </div>
        </div>
      `;
    };

    const tracks = [];
    if (whFilter === 'ALL') {
      const safeTot = grandFinal.currBio || 1;
      whOnlySummaries.forEach(w => {
        const share = (w.currBio / safeTot) * 100;
        tracks.push(renderSingleSparkline(w.wh, w.wh, '#38BDF8', 'rgba(56,189,248,0.16)', `Share: ${fmtPct(share)}`));
      });
    }
    tracks.push(renderSingleSparkline(
      whFilter === 'ALL' ? '★ TOTAL AMO' : `★ ${whFilter}`,
      'total',
      '#FBBF24',
      'rgba(251,191,36,0.20)',
      'Share: 100,0%'
    ));

    return `
      <div class="flex flex-wrap items-center justify-between gap-2 mb-1.5">
        <span class="text-[10px] font-extrabold text-[#1E3A5F] uppercase">DAILY VOLUME TREND (${dailySeries.length} HARI AKTIF)</span>
        <div class="flex flex-wrap items-center gap-1.5 text-[9.5px] font-mono font-bold">
          ${dodPct !== null ? `<span class="px-1.5 py-0.5 rounded-xs ${dodPct >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">DoD: ${fmtSignedPct(dodPct)}</span>` : ''}
          ${peakDay ? `<span class="px-1.5 py-0.5 rounded-xs bg-sky-100 text-sky-900">Peak (${peakDay.label}): ${fmtBio(peakDay.total)} Bio</span>` : ''}
          ${lowestDay ? `<span class="px-1.5 py-0.5 rounded-xs bg-amber-100 text-amber-900">Lowest (${lowestDay.label}): ${fmtBio(lowestDay.total)} Bio</span>` : ''}
          <span class="px-1.5 py-0.5 rounded-xs bg-slate-200 text-slate-800">Avg/WD: ${fmtBio(grandFinal.avgDailyBio)} Bio</span>
        </div>
      </div>
      <div class="space-y-1.5">${tracks.join('')}</div>
    `;
  }

  // =========================================================================
  // 5. INJECT WORKSPACE UI & RENDER DASHBOARD (4C + SWOT + EISENHOWER + PDCA)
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
          <span class="text-[12px] font-extrabold tracking-wide">Summary Report (DB) • 4C + SWOT + Eisenhower + Adaptive PDCA</span>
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
        <span class="text-[11px] max-w-xl">Silakan tentukan <b>Start Date / End Date</b> terlebih dahulu (opsional pilih <b>WH</b>, <b>CH</b>, <b>Factory</b>, <b>Brand FAM</b>, atau <b>Brand</b>), lalu klik <b>Run Super Analysis</b> untuk menampilkan Visual Chart, Analisis Berurutan <b>4C</b>, <b>SWOT Matrix</b>, <b>Eisenhower Matrix</b>, dan <b>Adaptive PDCA</b>.</span>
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
              1. Visual Chart, 4C, SWOT &amp; Eisenhower PDCA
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

        <!-- PANEL 1: VISUAL CHARTS + 4C SEQUENTIAL + SWOT 2x2 + EISENHOWER 2x2 + PDCA + TRAJECTORY -->
        <div id="sumDbPanel_exec" class="sumdb-panel flex-1 overflow-y-auto space-y-2.5 pr-0.5">
          <!-- BAGIAN A: VISUAL CHART ANALYSIS -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-2">
            <div class="lg:col-span-4 bg-white border border-slate-300 rounded-xs p-2.5 shadow-2xs flex flex-col justify-between space-y-2">
              <div id="sumDbDonutBox"></div>
              <div class="border-t border-slate-200 pt-2" id="sumDbBarsBox"></div>
            </div>
            <div class="lg:col-span-8 bg-white border border-slate-300 rounded-xs p-2.5 shadow-2xs flex flex-col justify-between" id="sumDbDailyTrendBox"></div>
          </div>

          <!-- BAGIAN B: ANALISIS BERURUT 4C (COVERAGE -> COMPLIANCE -> CONTRIBUTION -> CHANNEL) -->
          <div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs">
            <div class="bg-[#0F294A] text-white px-2.5 py-1 text-[10.5px] font-extrabold flex items-center justify-between">
              <span>SEQUENTIAL 4C ANALYSIS (1. COVERAGE → 2. COMPLIANCE → 3. CONTRIBUTION → 4. CHANNEL)</span>
              <span id="sumDbScopeBadge" class="text-amber-300 text-[10px]">Scope: ALL</span>
            </div>
            <div id="sumDbFourCGrid" class="p-2 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 text-[10.5px]"></div>
          </div>

          <!-- BAGIAN C: VISUAL 2x2 SWOT MATRIX & VISUAL 2x2 EISENHOWER MATRIX -->
          <div class="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
            <!-- VISUAL 2x2 SWOT MATRIX -->
            <div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs flex flex-col">
              <div class="bg-[#1E3A5F] text-white px-2.5 py-1 text-[10.5px] font-extrabold flex items-center justify-between">
                <span>VISUAL SWOT MATRIX (SIMPLE DIAGNOSTIC)</span>
                <span class="text-sky-200 text-[9.5px]">Salesman → GM View</span>
              </div>
              <div id="sumDbSwotMatrix" class="p-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] flex-1"></div>
            </div>

            <!-- VISUAL 2x2 EISENHOWER MATRIX -->
            <div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs flex flex-col">
              <div class="bg-[#1E3A5F] text-white px-2.5 py-1 text-[10.5px] font-extrabold flex items-center justify-between">
                <span>VISUAL EISENHOWER DECISION MATRIX (ACTION PRIORITY)</span>
                <span class="text-amber-300 text-[9.5px]">Urgent vs Important</span>
              </div>
              <div id="sumDbEisenhowerMatrix" class="p-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] flex-1"></div>
            </div>
          </div>

          <!-- BAGIAN D: ADAPTIVE SITUATION LEARNING (SIMPLE PDCA LOOP) -->
          <div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs">
            <div class="bg-[#0F294A] text-white px-2.5 py-1 text-[10.5px] font-extrabold flex items-center justify-between">
              <span>ADAPTIVE SITUATION LEARNING • SIMPLE PDCA EXECUTION LOOP (PLAN → DO → CHECK → ACT)</span>
              <span class="text-emerald-300 text-[9.5px]">Field &amp; Management Alignment</span>
            </div>
            <div id="sumDbPdcaGrid" class="p-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[10.5px]"></div>
          </div>

          <!-- BAGIAN E: TABEL TRAJECTORY PER WH & CHANNEL -->
          <div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs">
            <div class="bg-[#1E3A5F] text-white px-2.5 py-1 text-[10.5px] font-extrabold flex items-center justify-between">
              <span>INTEGRATED TRAJECTORY PER WH &amp; CHANNEL (WS / NON WS): HISTORICAL • CURRENT • PREDICTIVE EOM</span>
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
      startIso, endIso, prevStartIso, prevEndIso, activeScopeText,
      elapsedWd, fourCCards, swot, eisenhower, pdca,
      flatTrajectoryRows, grandFinal, regionRows, salesmanRows, brandRows
    } = res;

    document.getElementById('sumDbWdBadge').textContent = `${fmtFullDate(startIso)} - ${fmtFullDate(endIso)} (${elapsedWd} WD) vs ${fmtFullDate(prevStartIso)} - ${fmtFullDate(prevEndIso)}`;
    document.getElementById('sumDbScopeBadge').textContent = `Filter: ${activeScopeText}`;
    document.getElementById('sumDbStockDateTag').textContent = `Stock Date: ${dbState.latestStockDate} (PC 2026 & PC 2027)`;

    // 1. 5 Pilar Scorecard
    const cards = [
      {
        title: '1. CUST DETAIL INQUIRY',
        main: grandFinal.masterCnt > 0 ? `${fmtInt(grandFinal.masterCnt)} Master` : `${fmtInt(grandFinal.activeCnt)} Active`,
        sub: grandFinal.masterCnt > 0
          ? `Active: ${fmtInt(grandFinal.activeCnt)} (${fmtPct(grandFinal.activePct)})`
          : `Outlet bertransaksi pada periode ini`,
        border: 'border-sky-500',
        accent: 'text-sky-700'
      },
      {
        title: '2. DEP. STOCK STATUS',
        main: grandFinal.hasStock ? `${fmtInt(grandFinal.stockPack)} Pack` : 'Tidak Ada Stok',
        sub: grandFinal.hasStock
          ? `${fmtBio(grandFinal.stockBio)} Bio (PC26: ${fmtInt(grandFinal.stockPack26)} | PC27: ${fmtInt(grandFinal.stockPack27)})${grandFinal.doiDays !== null ? ' • DOI ' + grandFinal.doiDays.toFixed(1) + 'd' : ''}`
          : 'Tidak tercatat saldo stok pada filter ini',
        border: grandFinal.hasStock && grandFinal.doiDays !== null && grandFinal.doiDays < 7 ? 'border-rose-500' : 'border-indigo-500',
        accent: grandFinal.hasStock && grandFinal.doiDays !== null && grandFinal.doiDays < 7 ? 'text-rose-700' : 'text-indigo-700'
      },
      {
        title: '3. CM EC REPORT',
        main: grandFinal.hasCmEc ? `EC/CM: ${fmtPct(grandFinal.pctEc)}` : `${fmtInt(grandFinal.trxCount)} Trx`,
        sub: grandFinal.hasCmEc
          ? `CM: ${fmtPct(grandFinal.pctCm)} • Dropsize: ${grandFinal.dropsize.toFixed(1)} Pk`
          : `Dropsize: ${grandFinal.dropsize.toFixed(1)} Pk/Outlet`,
        border: 'border-amber-500',
        accent: 'text-amber-700'
      },
      {
        title: '4. SALES DETAIL (CURRENT)',
        main: `${fmtBio(grandFinal.currBio)} Bio`,
        sub: `${fmtInt(grandFinal.currPack)} Pack • Rp ${fmtInt(grandFinal.currAmt)}`,
        border: 'border-emerald-500',
        accent: 'text-emerald-700'
      },
      {
        title: '5. PREDICTIVE EOM',
        main: `${fmtBio(grandFinal.predEomBio)} Bio`,
        sub: grandFinal.hasHist
          ? `vs Prev (${fmtBio(grandFinal.histBio)} Bio): ${fmtSignedPct(grandFinal.momGrowthPct)}`
          : `Run-rate: ${fmtBio(grandFinal.avgDailyBio)} Bio/WD`,
        border: 'border-slate-800',
        accent: (grandFinal.momGrowthPct === null || grandFinal.momGrowthPct >= 0) ? 'text-emerald-700' : 'text-rose-700'
      }
    ];

    document.getElementById('sumDbFivePillarsGrid').innerHTML = cards.map(c => `
      <div class="bg-white border-l-4 ${c.border} border border-slate-300 rounded-xs p-2 shadow-2xs">
        <div class="text-[9.5px] font-extrabold text-slate-500 uppercase">${c.title}</div>
        <div class="text-[15.5px] font-black ${c.accent} mt-0.5">${c.main}</div>
        <div class="text-[9.5px] font-semibold text-slate-600 mt-0.5 truncate" title="${c.sub}">${c.sub}</div>
      </div>
    `).join('');

    // 2. Render Visual Charts
    document.getElementById('sumDbDonutBox').innerHTML = buildDonutChartSvg(res);
    document.getElementById('sumDbBarsBox').innerHTML = buildHorizontalBarsHtml(res);
    document.getElementById('sumDbDailyTrendBox').innerHTML = buildDailyTrendChartHtml(res);

    // 3. Render 4C Sequential Analysis
    document.getElementById('sumDbFourCGrid').innerHTML = fourCCards.map(c => `
      <div class="border-t-4 ${c.border} bg-slate-50 border border-slate-200 rounded-xs p-2.5 flex flex-col justify-between space-y-1.5">
        <div>
          <div class="flex items-center justify-between gap-1">
            <span class="px-1.5 py-0.5 ${c.badgeBg} text-white font-black text-[9.5px] rounded-xs">${c.code}</span>
            <span class="text-[9px] font-bold text-slate-500">${c.subtitle}</span>
          </div>
          <div class="text-[12.5px] font-black text-slate-900 mt-1.5">${c.headline}</div>
        </div>
        <div class="text-[10px] text-slate-700 leading-relaxed">${c.detail}</div>
      </div>
    `).join('');

    // 4. Render Visual 2x2 SWOT Matrix
    const renderQuadrant = (badge, title, headerBg, cardBg, borderCls, items) => `
      <div class="${cardBg} border ${borderCls} rounded-xs p-2 flex flex-col space-y-1">
        <div class="flex items-center gap-1.5">
          <span class="w-5 h-5 rounded-xs ${headerBg} text-white font-black text-[10px] flex items-center justify-center shrink-0">${badge}</span>
          <span class="font-extrabold text-[10px] text-slate-900 uppercase">${title}</span>
        </div>
        <ul class="space-y-1 pl-1 text-[9.5px] text-slate-800 leading-snug">
          ${items.map(it => `<li class="flex items-start gap-1"><span class="font-bold text-slate-500">•</span><span>${it}</span></li>`).join('')}
        </ul>
      </div>
    `;

    document.getElementById('sumDbSwotMatrix').innerHTML = [
      renderQuadrant('S', 'STRENGTHS (KEKUATAN)', 'bg-emerald-700', 'bg-emerald-50/70', 'border-emerald-300', swot.S),
      renderQuadrant('W', 'WEAKNESSES (KELEMAHAN)', 'bg-amber-600', 'bg-amber-50/70', 'border-amber-300', swot.W),
      renderQuadrant('O', 'OPPORTUNITIES (PELUANG)', 'bg-sky-700', 'bg-sky-50/70', 'border-sky-300', swot.O),
      renderQuadrant('T', 'THREATS (ANCAMAN)', 'bg-rose-700', 'bg-rose-50/70', 'border-rose-300', swot.T)
    ].join('');

    // 5. Render Visual 2x2 Eisenhower Matrix
    document.getElementById('sumDbEisenhowerMatrix').innerHTML = [
      renderQuadrant('Q1', 'DO FIRST (MENDESAK & PENTING)', 'bg-rose-700', 'bg-rose-50/70', 'border-rose-300', eisenhower.q1_do),
      renderQuadrant('Q2', 'SCHEDULE (PENTING • RENCANAKAN)', 'bg-sky-700', 'bg-sky-50/70', 'border-sky-300', eisenhower.q2_schedule),
      renderQuadrant('Q3', 'DELEGATE (KAWAL RUTIN SUPERVISOR)', 'bg-amber-600', 'bg-amber-50/70', 'border-amber-300', eisenhower.q3_delegate),
      renderQuadrant('Q4', 'MONITOR / ELIMINATE (EFISIENSI)', 'bg-slate-600', 'bg-slate-100', 'border-slate-300', eisenhower.q4_monitor)
    ].join('');

    // 6. Render Adaptive Situation Learning (PDCA Loop)
    document.getElementById('sumDbPdcaGrid').innerHTML = pdca.map(p => `
      <div class="bg-white border ${p.border} rounded-xs p-2.5 flex flex-col space-y-1 shadow-2xs">
        <div class="flex items-center gap-2">
          <span class="w-6 h-6 rounded-full ${p.color} text-white font-black text-[11px] flex items-center justify-center shrink-0">${p.letter}</span>
          <span class="font-extrabold text-[10.5px] text-slate-900">${p.title}</span>
        </div>
        <div class="text-[10px] text-slate-700 leading-relaxed pt-0.5">${p.text}</div>
      </div>
    `).join('');

    // 7. Render Tabel Trajectory WH + CH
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

      const stockPackDisplay = (isWhCh || isGrandCh || !r.hasStock) ? '-' : fmtInt(r.stockPack);
      const stockBioDisplay = (isWhCh || isGrandCh || !r.hasStock) ? '-' : fmtBio(r.stockBio);
      const doiDisplay = (!isWhCh && !isGrandCh && r.doiDays !== null) ? `${r.doiDays.toFixed(1)}d` : '-';
      const histDisplay = r.hasHist ? fmtBio(r.histBio) : '-';
      const cmDisplay = r.hasCmEc ? fmtPct(r.pctCm) : '-';
      const ecDisplay = r.hasCmEc ? fmtPct(r.pctEc) : '-';
      const predCls = isGrand ? 'text-amber-300 bg-[#173863]' : (isGrandCh ? 'text-amber-200' : 'bg-sky-50/80 font-extrabold');

      return `
        <tr class="${rowCls}">
          <td class="${labelCls}">${labelHtml}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${r.masterCnt > 0 ? fmtInt(r.masterCnt) : '-'}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right">${r.masterCnt > 0 ? fmtPct(r.activePct) : '-'}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right">${cmDisplay}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right">${ecDisplay}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${r.dropsize > 0 ? r.dropsize.toFixed(1) : '-'}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${stockPackDisplay}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${stockBioDisplay}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${doiDisplay}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${histDisplay}</td>
          <td class="px-1 py-1 border-r ${borderCls} text-right font-mono">${fmtBio(r.currBio)}</td>
          <td class="px-1.5 py-1 text-right font-mono ${predCls}">${fmtBio(r.predEomBio)}</td>
        </tr>
      `;
    }).join('');

    // 8. Sub-Tabs (Region, Salesman, Brand)
    document.getElementById('sumDbRegionBody').innerHTML = regionRows.map((r, i) => `
      <tr class="${i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-blue-50/60">
        <td class="px-1.5 py-1 border-r border-slate-200 font-bold text-slate-900">${r.wh}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-center font-bold">${r.region}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-center font-semibold">${r.ch}</td>
        <td class="px-1.5 py-1 border-r border-slate-200 truncate">${r.srName}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${r.masterCnt > 0 ? fmtInt(r.masterCnt) : '-'}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${fmtInt(r.activeCnt)}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-bold">${r.masterCnt > 0 ? fmtPct(r.activePct) : '-'}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-bold">${r.pctEc !== null ? fmtPct(r.pctEc) : '-'}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${r.dropsize > 0 ? r.dropsize.toFixed(1) : '-'}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${r.histBio > 0 ? fmtBio(r.histBio) : '-'}</td>
        <td class="px-1.5 py-1 text-right font-mono font-bold text-[#1E3A5F]">${fmtBio(r.currBio)} / ${fmtBio(r.predBio)}</td>
      </tr>
    `).join('');

    document.getElementById('sumDbSalesmanBody').innerHTML = salesmanRows.map((s, i) => `
      <tr class="${i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-blue-50/60">
        <td class="px-1.5 py-1 border-r border-slate-200 font-bold text-slate-900">${s.wh}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-center font-bold">${s.region}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-center font-mono">${s.nik}</td>
        <td class="px-1.5 py-1 border-r border-slate-200 font-semibold truncate">${s.empName}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${fmtInt(s.tetap)}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${fmtInt(s.cm)}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-bold">${fmtPct(s.pctCm)}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${fmtInt(s.ec)}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-bold ${s.pctEc >= 85 ? 'text-emerald-700' : (s.pctEc >= 70 ? 'text-amber-700' : 'text-rose-600')}">${fmtPct(s.pctEc)}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono font-bold">${fmtInt(s.volPack)}</td>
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
        <td class="px-1 py-1 border-r border-slate-200 text-right font-bold text-sky-700">${fmtPct(b.distPct)}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${fmtInt(b.currPack)}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${b.stockPack26 > 0 ? fmtInt(b.stockPack26) : '-'}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${b.stockPack27 > 0 ? fmtInt(b.stockPack27) : '-'}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono font-bold">${b.stockPack > 0 ? fmtInt(b.stockPack) : '-'}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono ${b.doiDays !== null && b.doiDays < 7 ? 'text-rose-600 font-extrabold' : ''}">${b.doiDays !== null ? b.doiDays.toFixed(1) + 'd' : '-'}</td>
        <td class="px-1 py-1 border-r border-slate-200 text-right font-mono">${b.histBio > 0 ? fmtBio(b.histBio) : '-'}</td>
        <td class="px-1.5 py-1 text-right font-mono font-bold text-[#1E3A5F]">${fmtBio(b.currBio)} / ${fmtBio(b.predBio)}</td>
      </tr>
    `).join('');
  }

  // =========================================================================
  // 6. EKSEKUSI ANALISIS, EXPORT EXCEL & MOUNT VIEW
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
    const {
      startIso, endIso, fourCCards, swot, eisenhower, pdca,
      flatTrajectoryRows, regionRows, salesmanRows, brandRows
    } = dbState.analysisResult;

    const stripHtml = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/&ge;/g, '>=').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

    const lines = [
      `=== 1. SEQUENTIAL 4C ANALYSIS (${startIso} s/d ${endIso}) ===`,
      ...fourCCards.map(c => `"${c.code}","${c.headline}","${stripHtml(c.detail)}"`),
      '',
      '=== 2. SWOT MATRIX ===',
      ...swot.S.map(x => `"STRENGTHS","${stripHtml(x)}"`),
      ...swot.W.map(x => `"WEAKNESSES","${stripHtml(x)}"`),
      ...swot.O.map(x => `"OPPORTUNITIES","${stripHtml(x)}"`),
      ...swot.T.map(x => `"THREATS","${stripHtml(x)}"`),
      '',
      '=== 3. EISENHOWER DECISION MATRIX ===',
      ...eisenhower.q1_do.map(x => `"Q1 - DO FIRST","${stripHtml(x)}"`),
      ...eisenhower.q2_schedule.map(x => `"Q2 - SCHEDULE","${stripHtml(x)}"`),
      ...eisenhower.q3_delegate.map(x => `"Q3 - DELEGATE","${stripHtml(x)}"`),
      ...eisenhower.q4_monitor.map(x => `"Q4 - MONITOR","${stripHtml(x)}"`),
      '',
      '=== 4. ADAPTIVE PDCA LOOP ===',
      ...pdca.map(p => `"${p.title}","${stripHtml(p.text)}"`),
      '',
      '=== 5. EXECUTIVE SUMMARY BY WH & CHANNEL ===',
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
        r.doiDays !== null ? r.doiDays.toFixed(1) : '-',
        r.histBio.toFixed(2),
        r.currBio.toFixed(2),
        r.predEomBio.toFixed(2)
      ].join(',')),
      '',
      '=== 6. REGION DETAIL ===',
      ['Warehouse', 'Region', 'Channel', 'Salesman', 'Master Cust', 'Active Cust', '% Active', '% EC', 'Dropsize', 'Hist Bio', 'Curr Bio', 'Pred Bio'].join(','),
      ...regionRows.map(r => [`"${r.wh}"`, `"${r.region}"`, `"${r.ch}"`, `"${r.srName}"`, r.masterCnt, r.activeCnt, `"${r.activePct.toFixed(1)}%"`, r.pctEc !== null ? `"${r.pctEc.toFixed(1)}%"` : '-', r.dropsize.toFixed(1), r.histBio.toFixed(2), r.currBio.toFixed(2), r.predBio.toFixed(2)].join(',')),
      '',
      '=== 7. SALESMAN PRODUCTIVITY ===',
      ['Warehouse', 'Region', 'NIK', 'Employee Name', 'Outlet Tetap', 'CM', '% CM', 'EC', '% EC', 'Vol Pack', 'Dropsize'].join(','),
      ...salesmanRows.map(s => [`"${s.wh}"`, `"${s.region}"`, `"${s.nik}"`, `"${s.empName}"`, Math.round(s.tetap), Math.round(s.cm), `"${s.pctCm.toFixed(1)}%"`, Math.round(s.ec), `"${s.pctEc.toFixed(1)}%"`, Math.round(s.volPack), s.dropsize.toFixed(1)].join(',')),
      '',
      '=== 8. BRAND & DEP STOCK (PC 2026 & PC 2027) ===',
      ['Brand', 'Status', 'Factory', 'Brand FAM', '% Dist', 'Sales Pack', 'Stock PC 2026', 'Stock PC 2027', 'Total Stock Pack', 'DOI', 'Hist Bio', 'Curr Bio', 'Pred Bio'].join(','),
      ...brandRows.map(b => [`"${b.brand}"`, b.isNpl ? 'NPL' : 'Existing', `"${b.factory}"`, `"${b.fam}"`, `"${b.distPct.toFixed(1)}%"`, Math.round(b.currPack), Math.round(b.stockPack26), Math.round(b.stockPack27), Math.round(b.stockPack), b.doiDays !== null ? b.doiDays.toFixed(1) : '-', b.histBio.toFixed(2), b.currBio.toFixed(2), b.predBio.toFixed(2)].join(','))
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Super_Data_Analysis_4C_SWOT_PDCA_${startIso}_to_${endIso}.csv`;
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
