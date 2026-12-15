// =========================================================================
// QMAPS MODULE: REPORT MNT. -> SUMMARY REPORT (DB) [SUPER DATA ANALYSIS]
// File: qmaps/js/summary-report-db.js
// Integrasi 5 Pilar: Cust Detail + Dep Stock + CM EC + Sales Detail + Distribution
// Master Leveling: Org System (Proper Case: Banjarmasin_Wh, Batulicin_Wh, Hulu Sungai_Wh)
// =========================================================================
(function () {
  window.__QMAPS_SUMMARY_REPORT_DB_LOADED__ = true;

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
    salesCache: {},
    masterOutlets: [],
    cmEcRows: [],
    depStockRows: [],
    analysisResult: null
  };

  // =========================================================================
  // 1. HELPER NORMALISASI PROPER CASE (ORG SYSTEM), TANGGAL & ANGKA
  // =========================================================================
  function toTitleCase(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/\b[a-z]/g, ch => ch.toUpperCase())
      .trim();
  }

  function formatProperWh(whRaw) {
    const compact = String(whRaw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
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
  // 2. LOADER MASTER ORG SYSTEM (PROPER LEVELING) & 5 SUMBER DATA
  // =========================================================================
  async function loadMasterOrgSystem() {
    if (dbState.orgUsers.length > 0) return;

    const register = (nikRaw, regRaw, whRaw, amoRaw, nameRaw, posRaw) => {
      const wh = formatProperWh(whRaw);
      if (!wh) return;
      const amo = formatProperAmo(amoRaw);
      const reg = String(regRaw || '').trim().toUpperCase();
      const nik = String(nikRaw || '').trim();
      const name = toTitleCase(nameRaw || '-');
      const pos = toTitleCase(posRaw || 'Salesman');

      const entry = { amo, wh, region: reg, nik, name, position: pos };
      dbState.orgUsers.push(entry);
      if (reg && reg !== '-') dbState.orgByRegion[reg] = entry;
      if (nik && nik !== '-') {
        dbState.orgByNik[nik] = entry;
        if (/^\d+$/.test(nik)) dbState.orgByNik[String(Number(nik))] = entry;
      }
    };

    try {
      const res = await fetch('https://ktng.asia/api/org-structure');
      const json = await res.json();
      const list = Array.isArray(json) ? json : (json?.users || json?.rows || []);
      list.forEach(u => register(u.nik, u.region, u.wh, u.amo, u.name_sr || u.name, u.position || u.jabatan));
    } catch (_) {}

    if (dbState.orgUsers.length === 0) {
      try {
        const gvizUrl = `https://docs.google.com/spreadsheets/d/${ROUTING_SHEET_ID}/gviz/tq?tqx=out:json&sheet=Lvl&headers=1&_t=${Date.now()}`;
        const res = await fetch(gvizUrl, { cache: 'no-store' });
        const txt = await res.text();
        const m = txt.match(/google\.visualization\.Query\.setResponse\(([\s\S]+?)\);?\s*$/);
        if (m) {
          const rows = JSON.parse(m[1])?.table?.rows || [];
          rows.forEach(r => {
            const c = r.c || [];
            const v = (i) => String(c[i]?.f ?? c[i]?.v ?? '').trim();
            register(v(4), v(3), v(1), v(0), v(5), v(2));
          });
        }
      } catch (_) {}
    }
  }

  async function loadCustDetailMaster() {
    if (dbState.masterOutlets.length > 0) return dbState.masterOutlets;
    try {
      const res = await fetch('https://ktng.asia/api/customers?limit=15000&includeRaw=1&all=1');
      const json = await res.json();
      const rawList = json?.customers || [];
      dbState.masterOutlets = rawList.map((c, idx) => {
        let rawObj = {};
        if (typeof c.raw === 'string') { try { rawObj = JSON.parse(c.raw); } catch (_) {} }
        else if (c.raw && typeof c.raw === 'object') rawObj = c.raw;
        const m = { ...rawObj, ...c };
        const reg = String(m.region || m.Region || '-').trim().toUpperCase();
        const org = dbState.orgByRegion[reg];
        const wh = formatProperWh(m.wh || m.Wh || m.ws_name || (org ? org.wh : ''));
        if (!wh) return null;
        return {
          wh,
          amo: org ? org.amo : 'Banjarmasin',
          region: reg,
          ch: normalizeChGroup(m.ch || m.CH || m.channel || 'NON WS'),
          custCode: normalizeCodeKey(m.cust_code || m.customer_code || m.code) || `C_${idx}`
        };
      }).filter(Boolean);
    } catch (_) {}
    return dbState.masterOutlets;
  }

  async function loadDepStockData() {
    if (dbState.depStockRows.length > 0) return dbState.depStockRows;
    for (const url of ['https://ktng.asia/api/dep-stock', 'data/dep_stock.json', './data/dep_stock.json']) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const json = await res.json();
        const list = Array.isArray(json) ? json : (json.records || json.rows || json.stock || json.data || []);
        if (list.length > 0) {
          dbState.depStockRows = list.map(item => {
            const wh = formatProperWh(item.wh || item.Wh || item.warehouse || item['Ws. Name'] || '');
            if (!wh) return null;
            const pack = parseNum(item.qty_pack || item.stock_pack || item.pack || item.qty || item['Stock Pack'] || 0);
            const bio = parseNum(item.bio || item.stock_bio || item.Bio || (pack * 0.0016));
            return {
              wh,
              brand: String(item.brand || item.Brand || item.sku || '-').trim(),
              factory: String(item.factory || item.FACTORY || 'TSPM').trim().toUpperCase(),
              pack,
              bio
            };
          }).filter(Boolean);
          break;
        }
      } catch (_) {}
    }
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
          const org = dbState.orgByNik[nik] || dbState.orgByRegion[reg];
          const wh = org ? org.wh : formatProperWh(val(2));
          if (!wh) return null;
          return {
            iso: dt.iso,
            ym: dt.ym,
            amo: org ? org.amo : formatProperAmo(val(2)),
            wh,
            region: reg || '-',
            nik: nik || '-',
            empName: toTitleCase(val(5) || '-'),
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
          const wh = formatProperWh(obj['Ws. Name'] || obj['Wh']);
          if (!wh) return null;
          const dt = parseAnyDate(obj['Sales Date'], ym);
          return {
            wh,
            ch: normalizeChGroup(obj['CH']),
            region: String(obj['Region'] || '-').trim().toUpperCase(),
            iso: dt.iso,
            ym: dt.ym || ym,
            custCode: normalizeCodeKey(obj['Customer Code']),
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
  // 3. SUPER DATA ANALYSIS ENGINE (HISTORICAL -> CURRENT -> PREDICTIVE -> RISK & OPPORTUNITY)
  // =========================================================================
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

    // Agregasi per Warehouse (Proper Case)
    const whMap = {};
    const ensureWh = (wh) => {
      if (!whMap[wh]) {
        whMap[wh] = {
          wh,
          masterOutlets: new Set(),
          activeOutlets: new Set(),
          tspmOutlets: new Set(),
          histBio: 0,
          currBio: 0,
          currPack: 0,
          currAmt: 0,
          tspmBio: 0,
          partnerBio: 0,
          activeDays: new Set(),
          tetap: 0,
          cm: 0,
          ec: 0,
          cmVolPack: 0,
          stockPack: 0,
          stockBio: 0
        };
      }
      return whMap[wh];
    };

    ALLOWED_WH_LIST.forEach(w => {
      if (whFilter === 'ALL' || whFilter === w) ensureWh(w);
    });

    mOut.forEach(o => ensureWh(o.wh).masterOutlets.add(o.custCode));

    prvS.forEach(s => {
      const b = ensureWh(s.wh);
      b.histBio += s.bio;
    });

    const brandFirstSeenYm = {};
    prvS.forEach(s => { if (s.brand && !brandFirstSeenYm[s.brand]) brandFirstSeenYm[s.brand] = prevYm; });

    const brandCurrStats = {};
    curS.forEach(s => {
      const b = ensureWh(s.wh);
      b.currBio += s.bio;
      b.currPack += s.qty;
      b.currAmt += s.price;
      if (s.factory.includes('PARTNER')) b.partnerBio += s.bio;
      else b.tspmBio += s.bio;
      if (s.custCode) {
        b.activeOutlets.add(s.custCode);
        if (!s.factory.includes('PARTNER')) b.tspmOutlets.add(s.custCode);
      }
      if (s.iso) b.activeDays.add(s.iso);

      if (s.brand && s.brand !== '-') {
        if (!brandCurrStats[s.brand]) {
          brandCurrStats[s.brand] = {
            brand: s.brand,
            factory: s.factory,
            bio: 0,
            pack: 0,
            outlets: new Set(),
            isNpl: !brandFirstSeenYm[s.brand]
          };
        }
        brandCurrStats[s.brand].bio += s.bio;
        brandCurrStats[s.brand].pack += s.qty;
        if (s.custCode) brandCurrStats[s.brand].outlets.add(s.custCode);
      }
    });

    curCm.forEach(c => {
      const b = ensureWh(c.wh);
      b.tetap += c.tetap;
      b.cm += c.cm;
      b.ec += c.ec;
      b.cmVolPack += c.volPack;
    });

    dStk.forEach(st => {
      const b = ensureWh(st.wh);
      b.stockPack += st.pack;
      b.stockBio += st.bio;
    });

    // Hitung EOM Projection berbasis Hari Kerja Senin-Sabtu
    const [yr, mo] = targetYm.split('-').map(Number);
    const maxIso = curS.reduce((mx, r) => (r.iso > mx ? r.iso : mx), `${targetYm}-01`);
    const curDay = Number(maxIso.slice(8, 10)) || 15;
    const { wd: totalWd } = countWorkingDaysMonToSat(yr, mo, null);
    const { wd: elapsedWd } = countWorkingDaysMonToSat(yr, mo, curDay);
    const safeElapsedWd = Math.max(1, elapsedWd);

    const whRows = Object.values(whMap)
      .sort((a, b) => compareWhOrder(a.wh, b.wh))
      .map(w => {
        const masterCnt = Math.max(w.masterOutlets.size, w.activeOutlets.size, 1);
        const activePct = (w.activeOutlets.size / masterCnt) * 100;
        const tspmActivePct = (w.tspmOutlets.size / masterCnt) * 100;
        const pctCm = w.tetap > 0 ? (w.cm / w.tetap) * 100 : 0;
        const pctEc = w.cm > 0 ? (w.ec / w.cm) * 100 : 0;
        const dropsize = w.ec > 0 ? (w.cmVolPack / w.ec) : (w.activeOutlets.size > 0 ? w.currPack / w.activeOutlets.size : 0);

        const avgDailyBio = w.currBio / safeElapsedWd;
        const avgDailyPack = w.currPack / safeElapsedWd;
        const predEomBio = elapsedWd >= totalWd ? w.currBio : (avgDailyBio * totalWd);
        const momGrowthPct = w.histBio > 0 ? ((predEomBio - w.histBio) / w.histBio) * 100 : 0;
        const doiDays = avgDailyPack > 0 ? (w.stockPack / avgDailyPack) : (w.stockPack > 0 ? 30 : 0);

        return {
          ...w,
          masterCnt: w.masterOutlets.size,
          activeCnt: w.activeOutlets.size,
          activePct,
          tspmActivePct,
          pctCm,
          pctEc,
          dropsize,
          avgDailyBio,
          predEomBio,
          momGrowthPct,
          doiDays
        };
      });

    // Agregat Total AMO
    const tot = whRows.reduce((acc, w) => {
      acc.masterCnt += w.masterCnt;
      acc.activeCnt += w.activeCnt;
      acc.histBio += w.histBio;
      acc.currBio += w.currBio;
      acc.currPack += w.currPack;
      acc.tspmBio += w.tspmBio;
      acc.partnerBio += w.partnerBio;
      acc.tetap += w.tetap;
      acc.cm += w.cm;
      acc.ec += w.ec;
      acc.cmVolPack += w.cmVolPack;
      acc.stockPack += w.stockPack;
      acc.stockBio += w.stockBio;
      acc.predEomBio += w.predEomBio;
      return acc;
    }, {
      wh: '★ TOTAL AMO',
      masterCnt: 0, activeCnt: 0, histBio: 0, currBio: 0, currPack: 0,
      tspmBio: 0, partnerBio: 0, tetap: 0, cm: 0, ec: 0, cmVolPack: 0,
      stockPack: 0, stockBio: 0, predEomBio: 0
    });

    tot.activePct = tot.masterCnt > 0 ? (tot.activeCnt / tot.masterCnt) * 100 : 0;
    tot.pctCm = tot.tetap > 0 ? (tot.cm / tot.tetap) * 100 : 0;
    tot.pctEc = tot.cm > 0 ? (tot.ec / tot.cm) * 100 : 0;
    tot.dropsize = tot.ec > 0 ? (tot.cmVolPack / tot.ec) : 0;
    tot.momGrowthPct = tot.histBio > 0 ? ((tot.predEomBio - tot.histBio) / tot.histBio) * 100 : 0;
    const totAvgDailyPack = tot.currPack / safeElapsedWd;
    tot.doiDays = totAvgDailyPack > 0 ? (tot.stockPack / totAvgDailyPack) : 0;

    // Identifikasi Risiko & Peluang Otomatis untuk Pengambilan Keputusan
    const risks = [];
    const opportunities = [];

    whRows.forEach(w => {
      if (w.stockPack > 0 && w.doiDays < 7) {
        risks.push({
          level: 'CRITICAL',
          area: w.wh,
          pillar: 'Dep. Stock',
          issue: `Stok menipis (DOI ${w.doiDays.toFixed(1)} hari, sisa ${Math.round(w.stockPack).toLocaleString('id-ID')} Pack).`,
          mitigation: `Segera lakukan DO/transfer stok tambahan ke ${w.wh} sebelum terjadi Out-of-Stock (OOS).`
        });
      }
      if (w.pctEc > 0 && w.pctEc < 80) {
        risks.push({
          level: 'HIGH',
          area: w.wh,
          pillar: 'CM EC Report',
          issue: `Strike Rate (%EC) rendah di ${w.pctEc.toFixed(1)}% (CM ${w.cm.toLocaleString('id-ID')} vs EC ${w.ec.toLocaleString('id-ID')}).`,
          mitigation: `Audit kunjungan SR pada outlet CM tanpa transaksi & evaluasi program promo order.`
        });
      }
      if (w.activePct < 65 && w.masterCnt > 0) {
        risks.push({
          level: 'MEDIUM',
          area: w.wh,
          pillar: 'Cust & Distribution',
          issue: `Outlet Active baru ${w.activePct.toFixed(1)}% (${w.masterCnt - w.activeCnt} outlet dormant).`,
          mitigation: `Jadwalkan reaktivasi outlet pasif pada rute minggu berjalan.`
        });
      }
      if (w.momGrowthPct < -5 && w.histBio > 0) {
        risks.push({
          level: 'HIGH',
          area: w.wh,
          pillar: 'Sales Trajectory',
          issue: `Proyeksi EOM ${w.wh} (${w.predEomBio.toFixed(1)} Bio) turun ${Math.abs(w.momGrowthPct).toFixed(1)}% vs bulan lalu.`,
          mitigation: `Kejar selisih ${(w.histBio - w.predEomBio).toFixed(1)} Bio di sisa ${Math.max(0, totalWd - elapsedWd)} hari kerja melalui fokus WS.`
        });
      }
    });

    // Opportunity Analysis
    const nplList = Object.values(brandCurrStats).filter(b => b.isNpl).sort((a, b) => b.bio - a.bio);
    if (nplList.length > 0) {
      const topNpl = nplList[0];
      const nplCov = tot.masterCnt > 0 ? (topNpl.outlets.size / tot.masterCnt) * 100 : 0;
      opportunities.push({
        area: 'All Warehouse',
        pillar: 'Distribution (NPL)',
        potential: `Ekspansi brand baru ${topNpl.brand} (penetrasi saat ini ${nplCov.toFixed(1)}% dari ${tot.masterCnt.toLocaleString('id-ID')} outlet).`,
        actionPlan: `Wajibkan penawaran ${topNpl.brand} pada setiap EC di ${ALLOWED_WH_LIST.join(', ')} untuk mendongkrak distribusi > 50%.`
      });
    }

    const bestDropWh = [...whRows].sort((a, b) => b.dropsize - a.dropsize)[0];
    const lowDropWh = [...whRows].sort((a, b) => a.dropsize - b.dropsize)[0];
    if (bestDropWh && lowDropWh && bestDropWh.wh !== lowDropWh.wh) {
      opportunities.push({
        area: lowDropWh.wh,
        pillar: 'Sales & Dropsize',
        potential: `Dropsize ${lowDropWh.wh} (${lowDropWh.dropsize.toFixed(1)} Pack) tertinggal jauh dari ${bestDropWh.wh} (${bestDropWh.dropsize.toFixed(1)} Pack).`,
        actionPlan: `Terapkan paket bundling SKU fast-moving di ${lowDropWh.wh} untuk menaikkan rata-rata order per EC.`
      });
    }

    const tspmShare = tot.currBio > 0 ? (tot.tspmBio / tot.currBio) * 100 : 0;
    opportunities.push({
      area: 'Amo Banjarmasin',
      pillar: 'Portfolio Mix',
      potential: `Kontribusi TSPM mencapai ${tspmShare.toFixed(1)}% (${tot.tspmBio.toFixed(2)} Bio) vs Partner ${(100 - tspmShare).toFixed(1)}%.`,
      actionPlan: `Pertahankan dominasi margin TSPM sambil mengunci outlet WS utama di ${tot.wh}.`
    });

    return {
      targetYm,
      prevYm,
      elapsedWd,
      totalWd,
      whRows,
      tot,
      risks,
      opportunities
    };
  }

  // =========================================================================
  // 4. INJECT WORKSPACE UI: SUPER DATA ANALYSIS
  // =========================================================================
  function injectSummaryReportDbSection() {
    if (document.getElementById('tab-summarydb')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const section = document.createElement('section');
    section.id = 'tab-summarydb';
    section.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F1F5F9]';
    section.innerHTML = `
      <!-- Header Toolbar -->
      <div class="bg-[#0F294A] text-white border border-slate-700 rounded-xs px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0 shadow-xs">
        <div class="flex items-center gap-2">
          <span class="px-2 py-0.5 bg-amber-400 text-slate-950 font-black text-[10px] rounded-xs uppercase">SUPER DATA ANALYSIS</span>
          <span class="text-[12px] font-extrabold tracking-wide">Executive Summary Report (DB) • 5-Module Integrated Intelligence</span>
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
          <label class="w-20 text-right font-bold text-slate-700 shrink-0">Periode</label>
          <select id="sumDbFilterMonth" class="w-full px-2 py-1 bg-[#FFF9DB] border border-amber-400 rounded-xs font-extrabold text-slate-800"></select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-bold text-slate-700 shrink-0">WH (Org)</label>
          <select id="sumDbFilterWh" class="w-full px-2 py-1 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800">
            <option value="ALL">ALL (3 Warehouse)</option>
            <option value="Banjarmasin_Wh">Banjarmasin_Wh</option>
            <option value="Batulicin_Wh">Batulicin_Wh</option>
            <option value="Hulu Sungai_Wh">Hulu Sungai_Wh</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-bold text-slate-700 shrink-0">Channel</label>
          <select id="sumDbFilterCh" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800">
            <option value="ALL">ALL (WS &amp; NON WS)</option>
            <option value="WS">WS</option>
            <option value="NON WS">NON WS</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-bold text-slate-700 shrink-0">Org Level</label>
          <input type="text" readonly value="Amo Banjarmasin • Proper Case" class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs font-semibold text-slate-600" />
        </div>
      </div>

      <!-- Prompt Awal Sebelum Run Analysis -->
      <div id="sumDbPromptBox" class="flex-1 bg-white border border-dashed border-slate-400 rounded-xs flex flex-col items-center justify-center gap-2 p-6 text-center text-slate-600">
        <span class="text-[13px] font-extrabold text-[#0F294A]">🧠 Master Data Science Engine Siap Dijalankan</span>
        <span class="text-[11px] max-w-xl">Pilih <b>Periode</b>, <b>WH</b>, dan <b>Channel</b> di atas lalu klik <b>Run Super Analysis</b> untuk menggabungkan 5 data (Cust Detail, Dep Stock, CM EC, Sales Detail, &amp; Distribution) menjadi analisis <b>Historical → Current → Predictive</b> serta <b>Mitigasi Risiko &amp; Take Decision</b>.</span>
      </div>

      <!-- Kontainer Hasil Super Analysis -->
      <div id="sumDbContentWrap" class="hidden flex-1 overflow-y-auto space-y-2.5 pr-0.5">
        <!-- 5 Pilar Scorecard -->
        <div id="sumDbFivePillarsGrid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2"></div>

        <!-- Tabel 1: Historical vs Current vs Predictive Trajectory per WH (Proper Case) -->
        <div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs">
          <div class="bg-[#1E3A5F] text-white px-3 py-1.5 flex items-center justify-between text-[11px] font-extrabold">
            <span>1. INTEGRATED TRAJECTORY: HISTORICAL • CURRENT POSITION • PREDICTIVE EOM (BY ORG WH)</span>
            <span id="sumDbWdBadge" class="text-[10px] font-mono text-amber-300">Working Days: -</span>
          </div>
          <div class="w-full overflow-x-auto">
            <table class="w-full table-fixed border-collapse text-[10.5px]">
              <thead class="bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">
                <tr>
                  <th style="width:13%;" class="px-2 py-1.5 border-r border-slate-300 text-left">Warehouse (Proper)</th>
                  <th style="width:8%;" class="px-1.5 py-1.5 border-r border-slate-300 text-right">Master Cust</th>
                  <th style="width:8%;" class="px-1.5 py-1.5 border-r border-slate-300 text-right">% Active</th>
                  <th style="width:8%;" class="px-1.5 py-1.5 border-r border-slate-300 text-right">% CM</th>
                  <th style="width:8%;" class="px-1.5 py-1.5 border-r border-slate-300 text-right">% EC</th>
                  <th style="width:8%;" class="px-1.5 py-1.5 border-r border-slate-300 text-right">Dropsize</th>
                  <th style="width:9%;" class="px-1.5 py-1.5 border-r border-slate-300 text-right">Stock (Pack)</th>
                  <th style="width:7%;" class="px-1.5 py-1.5 border-r border-slate-300 text-right">DOI (Hari)</th>
                  <th style="width:10%;" class="px-1.5 py-1.5 border-r border-slate-300 text-right">Historical Bio</th>
                  <th style="width:10%;" class="px-1.5 py-1.5 border-r border-slate-300 text-right">Current Bio</th>
                  <th style="width:11%;" class="px-1.5 py-1.5 text-right bg-[#1E3A5F] text-amber-300">Predictive EOM</th>
                </tr>
              </thead>
              <tbody id="sumDbTrajectoryBody" class="divide-y divide-slate-200 text-slate-800"></tbody>
            </table>
          </div>
        </div>

        <!-- Grid 2 Kolom: Mitigasi Risiko & Opportunity / Take Decision -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          <!-- Mitigasi Risiko -->
          <div class="bg-white border border-rose-300 rounded-xs overflow-hidden shadow-2xs flex flex-col">
            <div class="bg-rose-800 text-white px-3 py-1.5 text-[11px] font-extrabold flex items-center justify-between">
              <span>2. EARLY WARNING &amp; RISK MITIGATION MATRIX</span>
              <span id="sumDbRiskCount" class="px-1.5 py-0.2 bg-rose-950 rounded-xs text-[9.5px]">0 Risks</span>
            </div>
            <div id="sumDbRiskList" class="p-2.5 space-y-2 text-[10.5px] flex-1"></div>
          </div>

          <!-- Opportunity & Take Decision Plan -->
          <div class="bg-white border border-emerald-300 rounded-xs overflow-hidden shadow-2xs flex flex-col">
            <div class="bg-emerald-800 text-white px-3 py-1.5 text-[11px] font-extrabold flex items-center justify-between">
              <span>3. OPPORTUNITY ANALYSIS, EVALUATION &amp; TAKE DECISION PLAN</span>
              <span class="px-1.5 py-0.2 bg-emerald-950 rounded-xs text-[9.5px]">Executive Action</span>
            </div>
            <div id="sumDbOppList" class="p-2.5 space-y-2 text-[10.5px] flex-1"></div>
          </div>
        </div>
      </div>
    `;
    mainEl.appendChild(section);
  }

  function renderSuperAnalysisDashboard(res) {
    const { targetYm, prevYm, elapsedWd, totalWd, whRows, tot, risks, opportunities } = res;

    document.getElementById('sumDbWdBadge').textContent = `Periode: ${targetYm} vs ${prevYm} • Working Days: ${elapsedWd}/${totalWd} Hari`;

    // 1. Render 5 Pilar Scorecard
    const cards = [
      {
        title: '1. CUST DETAIL INQUIRY',
        main: `${tot.masterCnt.toLocaleString('id-ID')} Outlet`,
        sub: `Active: ${tot.activeCnt.toLocaleString('id-ID')} (${tot.activePct.toFixed(1)}%)`,
        border: 'border-sky-400',
        accent: 'text-sky-700'
      },
      {
        title: '2. DEP. STOCK STATUS',
        main: `${Math.round(tot.stockPack).toLocaleString('id-ID')} Pack`,
        sub: `Estimasi Ketahanan (DOI): ${tot.doiDays.toFixed(1)} Hari`,
        border: tot.doiDays > 0 && tot.doiDays < 7 ? 'border-rose-500' : 'border-indigo-400',
        accent: tot.doiDays > 0 && tot.doiDays < 7 ? 'text-rose-700' : 'text-indigo-700'
      },
      {
        title: '3. CM EC REPORT',
        main: `EC/CM: ${tot.pctEc.toFixed(1)}%`,
        sub: `CM: ${tot.pctCm.toFixed(1)}% • Dropsize: ${tot.dropsize.toFixed(1)} Pk`,
        border: 'border-amber-400',
        accent: 'text-amber-700'
      },
      {
        title: '4. SALES DETAIL (CURRENT)',
        main: `${tot.currBio.toFixed(2)} Bio`,
        sub: `TSPM: ${tot.tspmBio.toFixed(2)} | Partner: ${tot.partnerBio.toFixed(2)}`,
        border: 'border-emerald-400',
        accent: 'text-emerald-700'
      },
      {
        title: '5. PREDICTIVE EOM',
        main: `${tot.predEomBio.toFixed(2)} Bio`,
        sub: `vs ${prevYm} (${tot.histBio.toFixed(2)} Bio): ${tot.momGrowthPct >= 0 ? '+' : ''}${tot.momGrowthPct.toFixed(1)}%`,
        border: 'border-slate-700',
        accent: tot.momGrowthPct >= 0 ? 'text-emerald-700' : 'text-rose-700'
      }
    ];

    document.getElementById('sumDbFivePillarsGrid').innerHTML = cards.map(c => `
      <div class="bg-white border-l-4 ${c.border} border border-slate-300 rounded-xs p-2.5 shadow-2xs">
        <div class="text-[9.5px] font-extrabold text-slate-500 uppercase">${c.title}</div>
        <div class="text-[16px] font-black ${c.accent} mt-0.5">${c.main}</div>
        <div class="text-[10px] font-semibold text-slate-600 mt-0.5">${c.sub}</div>
      </div>
    `).join('');

    // 2. Render Tabel Trajectory per WH + Total AMO
    const allRows = [...whRows, tot];
    document.getElementById('sumDbTrajectoryBody').innerHTML = allRows.map(r => {
      const isGrand = r.wh === '★ TOTAL AMO';
      const rowCls = isGrand
        ? 'bg-[#0F294A] text-white font-extrabold border-t-2 border-amber-400'
        : 'bg-white hover:bg-blue-50/60 text-slate-800 font-semibold';
      const doiCls = r.stockPack > 0 && r.doiDays < 7
        ? (isGrand ? 'text-rose-300 font-extrabold' : 'text-rose-600 font-extrabold')
        : '';
      const predCls = isGrand
        ? 'text-amber-300 bg-[#173863]'
        : 'text-[#1E3A5F] bg-sky-50 font-extrabold';

      return `
        <tr class="${rowCls}">
          <td class="px-2 py-1.5 border-r border-slate-300 text-left font-bold ${isGrand ? 'text-amber-300' : 'text-[#1E3A5F]'}">${r.wh}</td>
          <td class="px-1.5 py-1.5 border-r border-slate-300 text-right font-mono">${r.masterCnt.toLocaleString('id-ID')}</td>
          <td class="px-1.5 py-1.5 border-r border-slate-300 text-right">${r.activePct.toFixed(1)}%</td>
          <td class="px-1.5 py-1.5 border-r border-slate-300 text-right">${r.pctCm.toFixed(1)}%</td>
          <td class="px-1.5 py-1.5 border-r border-slate-300 text-right">${r.pctEc.toFixed(1)}%</td>
          <td class="px-1.5 py-1.5 border-r border-slate-300 text-right font-mono">${r.dropsize.toFixed(1)}</td>
          <td class="px-1.5 py-1.5 border-r border-slate-300 text-right font-mono">${Math.round(r.stockPack).toLocaleString('id-ID')}</td>
          <td class="px-1.5 py-1.5 border-r border-slate-300 text-right font-mono ${doiCls}">${r.stockPack > 0 ? r.doiDays.toFixed(1) + 'd' : '-'}</td>
          <td class="px-1.5 py-1.5 border-r border-slate-300 text-right font-mono">${r.histBio.toFixed(2)}</td>
          <td class="px-1.5 py-1.5 border-r border-slate-300 text-right font-mono">${r.currBio.toFixed(2)}</td>
          <td class="px-1.5 py-1.5 text-right font-mono ${predCls}">${r.predEomBio.toFixed(2)}</td>
        </tr>
      `;
    }).join('');

    // 3. Render Mitigasi Risiko
    document.getElementById('sumDbRiskCount').textContent = `${risks.length} Temuan`;
    document.getElementById('sumDbRiskList').innerHTML = risks.length > 0
      ? risks.map(rk => `
          <div class="border border-rose-200 bg-rose-50/60 rounded-xs p-2 space-y-1">
            <div class="flex items-center justify-between">
              <span class="font-extrabold text-rose-900">${rk.area} • ${rk.pillar}</span>
              <span class="px-1.5 py-0.2 bg-rose-600 text-white font-extrabold text-[9px] rounded-xs">${rk.level}</span>
            </div>
            <div class="text-slate-800 font-semibold">${rk.issue}</div>
            <div class="text-rose-900 font-bold">🛡️ Mitigasi: ${rk.mitigation}</div>
          </div>
        `).join('')
      : `<div class="p-4 text-center text-emerald-700 font-bold">Seluruh indikator utama berada pada batas aman.</div>`;

    // 4. Render Opportunity & Decision Plan
    document.getElementById('sumDbOppList').innerHTML = opportunities.map((op, i) => `
      <div class="border border-emerald-200 bg-emerald-50/50 rounded-xs p-2 space-y-1">
        <div class="flex items-center justify-between">
          <span class="font-extrabold text-emerald-900">#${i + 1} ${op.area} • ${op.pillar}</span>
          <span class="px-1.5 py-0.2 bg-emerald-700 text-white font-extrabold text-[9px] rounded-xs">DECISION PLAN</span>
        </div>
        <div class="text-slate-800 font-semibold">${op.potential}</div>
        <div class="text-emerald-950 font-bold">🎯 Take Decision: ${op.actionPlan}</div>
      </div>
    `).join('');
  }

  // =========================================================================
  // 5. EKSEKUSI ANALISIS, EXPORT EXCEL & MOUNT VIEW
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

      const [currentSales, prevSales, cmEcRows, masterOutlets, depStockRows] = await Promise.all([
        loadSalesManifestAndMonth(targetYm),
        loadSalesManifestAndMonth(prevYm),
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
      document.getElementById('sumDbContentWrap')?.classList.remove('hidden');

      renderSuperAnalysisDashboard(result);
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
    const { whRows, tot, risks, opportunities } = dbState.analysisResult;
    const headers = ['Warehouse', 'Master Cust', '% Active', '% CM', '% EC', 'Dropsize', 'Stock Pack', 'DOI Days', 'Historical Bio', 'Current Bio', 'Predictive EOM Bio'];
    const lines = [
      headers.join(','),
      ...[...whRows, tot].map(r => [
        `"${r.wh}"`,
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
      'RISK & MITIGATION',
      ...risks.map(rk => `"${rk.area} - ${rk.pillar}","${rk.issue}","${rk.mitigation}"`),
      '',
      'OPPORTUNITY & TAKE DECISION',
      ...opportunities.map(op => `"${op.area} - ${op.pillar}","${op.potential}","${op.actionPlan}"`)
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

  // Auto-bind jika user mengklik tombol menu "Summary Report (DB)" di sidebar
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
