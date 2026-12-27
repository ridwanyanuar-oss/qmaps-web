// =========================================================================
// QMAPS MODULE: CUST DETAIL INQUIRY (#tab-database) — STANDALONE qmaps-server (34 KOLOM)
// File: qmaps/js/cust-detail-inquiry.js
// =========================================================================
(function () {
  if (window.__QMAPS_CUST_INQUIRY_LOADED__) return;
  window.__QMAPS_CUST_INQUIRY_LOADED__ = true;

  const API_URL = '/api/cust_detail';
  const SALES_API_URL = '/api/sales_detail';
  const SALES_L3M_SUMMARY_URL = '/api/sales_detail/l3m_summary';
  const SYNC_URL = '/api/sync/cust_detail';
  const SYNC_TOKEN = 'QMAPS_SYNC_2027';
  const ACTION_PASSWORD = '20210005';

  // 34 Kolom persis sesuai file Cust_Detail.xlsx (A s/d AH)
  const CUST_DETAIL_HEADERS = [
    'Amo', 'Ws. Name', 'Region', 'City', 'MD Region', 'MD Area',
    'Customer', 'Company', 'Repre.', 'MDM BP No.', 'Address', 'Phone',
    'Ch', 'Cycle', 'Kpp Status', 'Package', 'Prov', 'Kab',
    'Kec', 'Kel', 'Latlong', 'Leader Name', 'SR Nik', 'SR Name',
    'RTW', 'Profile', 'Virtual OTP', 'Salesman OTP', 'OTP Status',
    'Ktp', 'Nik Ktp', 'Trigger_WA', 'OTP_Kirim', 'OTP_Balasan'
  ];

  // Kolom tampilan tabel depan:
  // No (sticky) | Loc | Downline | Freq / Vol | ... (Latlong di-hide)
  const DISPLAY_HEADERS = [
    'Loc',
    'Downline',
    'Freq / Vol',
    ...CUST_DETAIL_HEADERS.filter(h => normHeader(h) !== 'LATLONG')
  ];

  // Pemetaan header -> key objek JSON dari qmaps-server
  const HEADER_TO_KEY = {
    'Amo': 'amo',
    'Ws. Name': 'ws_name',
    'Region': 'region',
    'City': 'city',
    'MD Region': 'md_region',
    'MD Area': 'md_area',
    'Customer': 'customer',
    'Company': 'company',
    'Repre.': 'repre',
    'MDM BP No.': 'mdm_bp_no',
    'Address': 'address',
    'Phone': 'phone',
    'Ch': 'ch',
    'Cycle': 'cycle',
    'Kpp Status': 'kpp_status',
    'Package': 'package',
    'Prov': 'prov',
    'Kab': 'kab',
    'Kec': 'kec',
    'Kel': 'kel',
    'Latlong': 'latlong',
    'Leader Name': 'leader_name',
    'SR Nik': 'sr_nik',
    'SR Name': 'sr_name',
    'RTW': 'rtw',
    'Profile': 'profile',
    'Virtual OTP': 'virtual_otp',
    'Salesman OTP': 'salesman_otp',
    'OTP Status': 'otp_status',
    'Ktp': 'ktp',
    'Nik Ktp': 'nik_ktp',
    'Trigger_WA': 'trigger_wa',
    'OTP_Kirim': 'otp_kirim',
    'OTP_Balasan': 'otp_balasan'
  };

  // Konfigurasi semua 8 filter dropdown checklist searchable
  const MULTI_FILTER_IDS = [
    'dbFilterAmo',
    'dbFilterWh',
    'dbFilterRegion',
    'dbFilterChannel',
    'dbFilterCustId',
    'dbFilterName',
    'dbFilterKpp',
    'dbFilterLeader'
  ];
  const MAX_VISIBLE_OPTIONS = 150;
  const multiFilterOptions = {};  // id -> [{ key, label }]
  const multiFilterSelected = {}; // id -> Set<string>
  MULTI_FILTER_IDS.forEach(id => {
    multiFilterOptions[id] = [];
    multiFilterSelected[id] = new Set();
  });

  let dbAllRows = [];
  let dbFilteredRows = [];
  let downlineMap = new Map();   // Reverse index: parentCode8 -> [childRow, ...]
  let salesStatsMap = new Map(); // custCode8 -> { avgFreqL3m, avgVolL3m, totalDatesL3m, totalVolL3m }
  let l3mWindowLabel = '';
  let salesStatsLoaded = false;
  let dbHasQueried = false;
  const DB_BATCH_LIMIT = 10000;
  let dbVisibleLimit = DB_BATCH_LIMIT;
  const DB_ROW_HEIGHT = 23;

  // State modal edit
  let editingRowRef = null;
  let editingOriginalData = {};
  let editingHasChanges = false;

  // State konfirmasi password
  let pwdModalCallback = null;

  // State floating profile card
  let activeProfileIdx = null;

  // State Network Topology & Geospatial Graph (Leaflet Split-View)
  let downlineLeafletMap = null;
  let downlineMapLayerGroup = null;
  let downlineMarkerMap = new Map(); // cust8 -> Leaflet marker
  let currentDownlineParent = null;
  let lastDownlineBounds = null;
  let isHierarchySidebarOpen = true;

  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normHeader(h) {
    return String(h || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  // Normalisasi kode Customer ke 8 digit angka
  function extractCust8(val) {
    const s = String(val || '').trim();
    if (!s) return '';
    const m8 = s.match(/(?<!\d)(\d{8})(?!\d)/);
    if (m8) return m8[1];
    const digits = s.replace(/\D/g, '');
    if (digits.length >= 5 && digits.length <= 8) {
      return digits.padStart(8, '0');
    }
    return '';
  }

  // Format Freq: dibulatkan ke bilangan bulat
  function formatFreqNum(num) {
    const n = Number(num) || 0;
    if (n <= 0) return '0';
    return Math.round(n).toLocaleString('id-ID');
  }

  // Format Vol: selalu 2 angka desimal di belakang koma
  function formatVolNum(num) {
    const n = Number(num) || 0;
    if (n <= 0) return '0,00';
    return n.toLocaleString('id-ID', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  // Rumus Haversine: jarak lurus (km) antara dua koordinat GPS
  function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatDistanceLabel(km) {
    if (!Number.isFinite(km) || km < 0) return 'No GPS';
    if (km < 1) return `${Math.round(km * 1000).toLocaleString('id-ID')} m`;
    return `${km.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
  }

  function formatAreaKm2(km2) {
    if (!Number.isFinite(km2) || km2 <= 0) return '0 km²';
    if (km2 < 10) return `${km2.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km²`;
    return `${Math.round(km2).toLocaleString('id-ID')} km²`;
  }

  // Kurva Bézier kuadratik tipis untuk Linkage Vector seperti jaring lengkung
  function buildCurvedLatLngs(p1, p2, curvature = 0.22, segments = 16) {
    const lat1 = p1.lat, lng1 = p1.lng;
    const lat2 = p2.lat, lng2 = p2.lng;
    const dLat = lat2 - lat1;
    const dLng = lng2 - lng1;
    const dist = Math.sqrt(dLat * dLat + dLng * dLng);
    if (dist < 0.0001) return [[lat1, lng1], [lat2, lng2]];

    // Titik tengah digeser tegak lurus agar melengkung halus
    const midLat = (lat1 + lat2) / 2;
    const midLng = (lng1 + lng2) / 2;
    const perpLat = -dLng;
    const perpLng = dLat;
    // Arah lengkung ditentukan deterministik agar membentuk jaring yang rapi
    const sign = ((Math.round((lat2 + lng2) * 10000) % 2) === 0) ? 1 : -1;
    const ctrlLat = midLat + perpLat * curvature * sign;
    const ctrlLng = midLng + perpLng * curvature * sign;

    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const omt = 1 - t;
      const lat = omt * omt * lat1 + 2 * omt * t * ctrlLat + t * t * lat2;
      const lng = omt * omt * lng1 + 2 * omt * t * ctrlLng + t * t * lng2;
      pts.push([lat, lng]);
    }
    return pts;
  }

  // Hitung total radius & estimasi luas area coverage downline terhadap induk
  function computeNetworkCoverage(rootRow) {
    const rootCoords = parseLatlongCoords(rootRow?.latlong);
    const visited = new Set();
    let totalNodes = 0;
    let geolocatedNodes = 0;
    let maxDistKm = 0;
    let sumDistKm = 0;

    const walk = (row, depth) => {
      const key = row.__cust8 || extractCust8(row.customer) || String(row.company || '');
      if (visited.has(key) || depth > 3) return;
      visited.add(key);

      const children = getRowDownlines(row);
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        const cKey = child.__cust8 || extractCust8(child.customer) || String(child.company || '');
        if (visited.has(cKey)) continue;
        totalNodes++;
        const cCoords = parseLatlongCoords(child.latlong);
        if (rootCoords && cCoords) {
          geolocatedNodes++;
          const d = haversineKm(rootCoords.lat, rootCoords.lng, cCoords.lat, cCoords.lng);
          if (d > maxDistKm) maxDistKm = d;
          sumDistKm += d;
        }
        walk(child, depth + 1);
      }
    };

    walk(rootRow, 0);
    const areaKm2 = Math.PI * maxDistKm * maxDistKm;
    const avgDistKm = geolocatedNodes > 0 ? sumDistKm / geolocatedNodes : 0;
    return { totalNodes, geolocatedNodes, maxDistKm, avgDistKm, areaKm2 };
  }

  function getColWidth(colName) {
    const k = normHeader(colName);
    if (k === 'LOC') return 36;
    if (k === 'DOWNLINE') return 64;
    if (k === 'FREQVOL') return 86;
    if (k === 'ADDRESS') return 165;
    if (k === 'COMPANY') return 120;
    if (k === 'RTW') return 115;
    if (k === 'WSNAME' || k === 'LEADERNAME' || k === 'SRNAME' || k === 'REPRE') return 96;
    if (k === 'PROV' || k === 'KAB' || k === 'KEC' || k === 'KEL') return 84;
    if (k === 'PHONE' || k === 'NIKKTP') return 88;
    if (k === 'CYCLE') return 76;
    if (k === 'CUSTOMER' || k === 'MDMBPNO') return 74;
    if (k === 'PROFILE' || k === 'KTP') return 58;
    if (k === 'REGION' || k === 'CITY' || k === 'MDREGION' || k === 'MDAREA' || k === 'CH') return 52;
    if (k === 'AMO') return 72;
    if (k === 'KPPSTATUS' || k === 'OTPSTATUS' || k === 'PACKAGE') return 64;
    return 72;
  }

  function isWsChannel(row) {
    const ch = String(row?.ch || '').trim().toUpperCase();
    return ch === 'WS' || ch.includes('WHOLESALE') || /\bWS\b/.test(ch);
  }

  function extractRtwParentCodes(rtwVal, selfCode8 = '') {
    const raw = String(rtwVal || '').trim();
    if (!raw || raw === '-' || raw === '0' || /^null|none|nan$/i.test(raw)) return [];
    const matches = raw.match(/(?<!\d)\d{8}(?!\d)/g) || [];
    const seen = new Set();
    const out = [];
    for (let i = 0; i < matches.length; i++) {
      const code8 = matches[i];
      if (selfCode8 && code8 === selfCode8) continue;
      if (seen.has(code8)) continue;
      seen.add(code8);
      out.push(code8);
    }
    return out;
  }

  function buildDownlineReverseIndex() {
    downlineMap = new Map();
    for (let i = 0; i < dbAllRows.length; i++) {
      const childRow = dbAllRows[i];
      const selfCode8 = extractCust8(childRow.customer);
      childRow.__cust8 = selfCode8;
      const parentCodes = extractRtwParentCodes(childRow.rtw, selfCode8);
      for (let j = 0; j < parentCodes.length; j++) {
        const pCode = parentCodes[j];
        let list = downlineMap.get(pCode);
        if (!list) {
          list = [];
          downlineMap.set(pCode, list);
        }
        list.push(childRow);
      }
    }
  }

  function getRowDownlines(row) {
    if (!row) return [];
    const c8 = row.__cust8 || extractCust8(row.customer);
    if (!c8) return [];
    return downlineMap.get(c8) || [];
  }

  function getCustomerSalesStats(row) {
    if (!row) return { avgFreqL3m: 0, avgVolL3m: 0, totalDatesL3m: 0, totalVolL3m: 0 };
    const c8 = row.__cust8 || extractCust8(row.customer);
    if (c8) {
      const st = salesStatsMap.get(c8);
      if (st) return st;
    }
    const bp8 = extractCust8(row.mdm_bp_no);
    if (bp8) {
      const st = salesStatsMap.get(bp8);
      if (st) return st;
    }
    return { avgFreqL3m: 0, avgVolL3m: 0, totalDatesL3m: 0, totalVolL3m: 0 };
  }

  function parseNumeric(val) {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    const s = String(val || '').trim();
    if (!s) return 0;
    const cleaned = s.replace(/[^0-9.,-]/g, '');
    if (!cleaned) return 0;
    if (cleaned.includes(',') && cleaned.includes('.')) {
      const normalized = cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(/,/g, '');
      const n = parseFloat(normalized);
      return Number.isFinite(n) ? n : 0;
    }
    const dotParts = cleaned.split('.');
    if (dotParts.length > 2) {
      const n = parseFloat(cleaned.replace(/\./g, ''));
      return Number.isFinite(n) ? n : 0;
    }
    const n = parseFloat(cleaned.replace(/,/g, ''));
    return Number.isFinite(n) ? n : 0;
  }

  function normalizeDateYmd(val) {
    if (!val) return '';
    if (val instanceof Date && !isNaN(val.getTime())) {
      return `${val.getFullYear()}-${String(val.getMonth() + 1).padStart(2, '0')}-${String(val.getDate()).padStart(2, '0')}`;
    }
    const s = String(val).trim();
    const first = s.length > 10 ? s.split(/[ T]/)[0] : s;
    let m = first.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = first.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    const parsed = Date.parse(s);
    if (!isNaN(parsed)) {
      const dt = new Date(parsed);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    }
    return '';
  }

  function detectKey(sampleObj, candidates) {
    if (!sampleObj || typeof sampleObj !== 'object') return '';
    for (let i = 0; i < candidates.length; i++) {
      if (sampleObj[candidates[i]] !== undefined) return candidates[i];
    }
    const normSet = new Set(candidates.map(normHeader));
    const keys = Object.keys(sampleObj);
    for (let i = 0; i < keys.length; i++) {
      if (normSet.has(normHeader(keys[i]))) return keys[i];
    }
    return '';
  }

  function indexL3mSummaryRows(rows, windowLabel = '') {
    salesStatsMap = new Map();
    l3mWindowLabel = windowLabel || '';
    if (!Array.isArray(rows) || !rows.length) return false;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r) continue;
      const c8 = extractCust8(r.customer_code ?? r.customer ?? r.cust_code ?? '');
      if (!c8) continue;
      const totalDatesL3m = Number(r.total_dates_l3m ?? r.freq ?? 0) || 0;
      const totalVolL3m = Number(r.total_vol_l3m ?? r.vol ?? 0) || 0;

      const existing = salesStatsMap.get(c8);
      if (!existing) {
        salesStatsMap.set(c8, {
          totalDatesL3m,
          totalVolL3m,
          avgFreqL3m: totalDatesL3m / 3,
          avgVolL3m: totalVolL3m / 3
        });
      } else {
        existing.totalDatesL3m += totalDatesL3m;
        existing.totalVolL3m += totalVolL3m;
        existing.avgFreqL3m = existing.totalDatesL3m / 3;
        existing.avgVolL3m = existing.totalVolL3m / 3;
      }
    }
    salesStatsLoaded = true;
    return salesStatsMap.size > 0;
  }

  function indexSalesDetailRows(rows) {
    salesStatsMap = new Map();
    l3mWindowLabel = '';
    if (!Array.isArray(rows) || !rows.length) return;

    const sample = rows[0];
    const custKey = detectKey(sample, ['customer_code', 'Customer Code', 'customer', 'Customer', 'CUSTOMER', 'cust_code', 'cust_id', 'mdm_bp_no']);
    const dateKey = detectKey(sample, ['sales_date', 'Sales Date', 'SALES_DATE', 'transaction_date', 'Transaction Date', 'tgl_transaksi', 'date', 'Date']);
    const bioKey = detectKey(sample, ['BIO', 'bio', 'Bio', 'sales_vol', 'Sales Vol', 'vol', 'Vol', 'qty', 'Qty']);

    if (!custKey) return;

    const len = rows.length;
    const c8Arr = new Array(len);
    const ymdArr = new Array(len);
    const ymArr = new Array(len);
    const bioArr = new Float64Array(len);
    let maxYm = '';
    let validCount = 0;

    for (let i = 0; i < len; i++) {
      const r = rows[i];
      if (!r) continue;
      const c8 = extractCust8(r[custKey]);
      if (!c8) continue;

      const ymd = dateKey ? normalizeDateYmd(r[dateKey]) : '';
      const ym = ymd ? ymd.slice(0, 7) : '';
      if (ym && ym > maxYm) maxYm = ym;

      c8Arr[validCount] = c8;
      ymdArr[validCount] = ymd;
      ymArr[validCount] = ym;
      bioArr[validCount] = bioKey ? parseNumeric(r[bioKey]) : 0;
      validCount++;
    }

    if (validCount === 0) return;

    let l3mMonths = null;
    if (maxYm) {
      const parts = maxYm.split('-');
      const yy = Number(parts[0]);
      const mm = Number(parts[1]);
      l3mMonths = new Set();
      const labels = [];
      for (let i = 2; i >= 0; i--) {
        const dt = new Date(yy, (mm - 1) - i, 1);
        const ymKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        l3mMonths.add(ymKey);
        labels.push(ymKey);
      }
      l3mWindowLabel = `${labels[0]} s/d ${labels[2]}`;
    }

    const tempMap = new Map();
    for (let i = 0; i < validCount; i++) {
      const ym = ymArr[i];
      if (l3mMonths && ym && !l3mMonths.has(ym)) continue;

      const c8 = c8Arr[i];
      let entry = tempMap.get(c8);
      if (!entry) {
        entry = { dates: new Set(), totalVol: 0 };
        tempMap.set(c8, entry);
      }
      const ymd = ymdArr[i];
      if (ymd) entry.dates.add(ymd);
      entry.totalVol += bioArr[i];
    }

    tempMap.forEach((entry, c8) => {
      const totalDatesL3m = entry.dates.size;
      const totalVolL3m = entry.totalVol;
      salesStatsMap.set(c8, {
        totalDatesL3m,
        totalVolL3m,
        avgFreqL3m: totalDatesL3m / 3,
        avgVolL3m: totalVolL3m / 3
      });
    });
    salesStatsLoaded = true;
  }

  function applyMetricsToAllRows() {
    for (let i = 0; i < dbAllRows.length; i++) {
      const r = dbAllRows[i];
      const dls = getRowDownlines(r);
      const st = getCustomerSalesStats(r);
      r.__downlineCount = dls.length;
      r.__avgFreqL3m = st.avgFreqL3m || 0;
      r.__avgVolL3m = st.avgVolL3m || 0;
      r.__totalDatesL3m = st.totalDatesL3m || 0;
      r.__totalVolL3m = st.totalVolL3m || 0;
      r.__isWs = isWsChannel(r);
    }
  }

  function updateL3mBadge() {
    const badge = document.getElementById('dbL3mBadge');
    if (!badge) return;
    if (l3mWindowLabel) {
      badge.textContent = `L3M: ${l3mWindowLabel} • Downline ↓ • WS Vol ↓ • Non-WS Freq ↓`;
    } else if (salesStatsLoaded && salesStatsMap.size === 0) {
      badge.textContent = 'L3M F/V belum tersedia • Downline ↓';
    } else {
      badge.textContent = 'Urutan: Downline ↓ • Syncing L3M Metrics...';
    }
  }

  async function loadSalesDetailStatsBackground() {
    try {
      const sumResp = await fetch(`${SALES_L3M_SUMMARY_URL}?_t=${Date.now()}`, { cache: 'no-store' });
      if (sumResp.ok) {
        const sumJson = await sumResp.json();
        const sumRows = Array.isArray(sumJson?.rows) ? sumJson.rows : [];
        if (sumJson?.success !== false && sumRows.length > 0) {
          indexL3mSummaryRows(sumRows, sumJson.windowLabel || '');
          applyMetricsToAllRows();
          updateL3mBadge();
          if (dbHasQueried) window.filterCustomerDatabase(false);
          if (currentDownlineParent) refreshOpenDownlineModal();
          return;
        }
      }
    } catch (_) {}

    const memCandidates = [
      window.salesDetailRows,
      window.sdAllRows,
      window.allSalesRows,
      window.salesDetailData,
      window.__QMAPS_SALES_DETAIL_ROWS__
    ];
    for (const arr of memCandidates) {
      if (Array.isArray(arr) && arr.length > 0) {
        indexSalesDetailRows(arr);
        applyMetricsToAllRows();
        updateL3mBadge();
        if (dbHasQueried) window.filterCustomerDatabase(false);
        if (currentDownlineParent) refreshOpenDownlineModal();
        return;
      }
    }

    try {
      const resp = await fetch(`${SALES_API_URL}?_t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) {
        salesStatsLoaded = true;
        updateL3mBadge();
        return;
      }
      const json = await resp.json();
      const rows = Array.isArray(json?.rows)
        ? json.rows
        : (Array.isArray(json?.data) ? json.data : (Array.isArray(json) ? json : []));
      if (rows.length > 0) {
        window.__QMAPS_SALES_DETAIL_ROWS__ = rows;
        indexSalesDetailRows(rows);
      } else {
        salesStatsLoaded = true;
      }
      applyMetricsToAllRows();
      updateL3mBadge();
      if (dbHasQueried) window.filterCustomerDatabase(false);
      if (currentDownlineParent) refreshOpenDownlineModal();
    } catch (_) {
      salesStatsLoaded = true;
      updateL3mBadge();
    }
  }

  function sortCustomerRows(rows) {
    rows.sort((a, b) => {
      const dlDiff = (b.__downlineCount || 0) - (a.__downlineCount || 0);
      if (dlDiff !== 0) return dlDiff;

      if (a.__isWs && b.__isWs) {
        const vDiff = (b.__avgVolL3m || 0) - (a.__avgVolL3m || 0);
        if (vDiff !== 0) return vDiff;
      } else if (!a.__isWs && !b.__isWs) {
        const fDiff = (b.__avgFreqL3m || 0) - (a.__avgFreqL3m || 0);
        if (fDiff !== 0) return fDiff;
      } else {
        const vDiff = (b.__avgVolL3m || 0) - (a.__avgVolL3m || 0);
        if (vDiff !== 0) return vDiff;
        const fDiff = (b.__avgFreqL3m || 0) - (a.__avgFreqL3m || 0);
        if (fDiff !== 0) return fDiff;
      }

      return String(a.company || '').localeCompare(String(b.company || ''), 'id');
    });
  }

  function parseLatlongCoords(rawVal) {
    const s = String(rawVal || '').trim();
    if (!s || s === '-') return null;
    const m = s.match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/);
    if (!m) return null;
    const lat = parseFloat(m[1]);
    const lng = parseFloat(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat, lng };
  }

  function buildMapsEmbedUrl(rawVal) {
    const coords = parseLatlongCoords(rawVal);
    if (coords) {
      return `https://maps.google.com/maps?q=${encodeURIComponent(`${coords.lat},${coords.lng}`)}&z=16&output=embed`;
    }
    const s = String(rawVal || '').trim();
    if (/^https?:\/\//i.test(s)) {
      return s.includes('output=embed') ? s : '';
    }
    return '';
  }

  function cleanImageUrl(rawVal) {
    const s = String(rawVal || '').trim();
    if (!s || !/^https?:\/\//i.test(s)) return '';
    if (/appsheet\.com/i.test(s)) {
      try {
        const u = new URL(s);
        u.searchParams.delete('signature');
        u.searchParams.delete('appVersion');
        return u.toString();
      } catch (_) {
        return s.replace(/[&?](signature|appVersion)=[^&]*/gi, '').replace(/\?&/, '?').replace(/\?$/, '');
      }
    }
    return s;
  }

  function get3dLocationIconSvg(sizeClass = 'w-4.5 h-4.5', idSuffix = 'tbl') {
    const pGold = `qmapsPinGold_${idSuffix}`;
    const pHole = `qmapsPinHole_${idSuffix}`;
    const mBase = `qmapsMapBase_${idSuffix}`;
    return `
      <svg class="${sizeClass} drop-shadow-[0_1px_1px_rgba(0,0,0,0.28)]" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="${pGold}" x1="18" y1="6" x2="46" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#FFF07A"/>
            <stop offset="45%" stop-color="#F6BE23"/>
            <stop offset="100%" stop-color="#B87405"/>
          </linearGradient>
          <radialGradient id="${pHole}" cx="42%" cy="38%" r="60%">
            <stop offset="0%" stop-color="#8A6542"/>
            <stop offset="65%" stop-color="#4A2E14"/>
            <stop offset="100%" stop-color="#291708"/>
          </radialGradient>
          <linearGradient id="${mBase}" x1="8" y1="36" x2="56" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#A6DA47"/>
            <stop offset="60%" stop-color="#6BB52D"/>
            <stop offset="100%" stop-color="#C89E4A"/>
          </linearGradient>
        </defs>
        <path d="M10 47.5 L30.5 59 Q32.5 60 34.5 59 L54 47.5 Q56 46.2 54 44.5 L34.5 34 Q32.5 33 30.5 34 L10 44.5 Q8 46.2 10 47.5 Z" fill="#9CA3AF" stroke="#6B7280" stroke-width="1.5"/>
        <path d="M11 45.2 L30.5 55.8 Q32 56.6 33.5 55.8 L53 45.2 Q54.5 44.2 53 43.2 L33.5 32.8 Q32 32 30.5 32.8 L11 43.2 Q9.5 44.2 11 45.2 Z" fill="url(#${mBase})" stroke="#E5E7EB" stroke-width="1.8"/>
        <path d="M17 42.2 L47 48.2 M25 36.2 L39 52.8 M16 47.8 L48 39.2" stroke="#F5E6B8" stroke-width="2.1" stroke-linecap="round"/>
        <path d="M32 45 C32 45 19 31.8 19 20.5 C19 13 24.8 7 32 7 C39.2 7 45 13 45 20.5 C45 31.8 32 45 32 45 Z" fill="url(#${pGold})" stroke="#9C6002" stroke-width="1.4"/>
        <path d="M24 17.5 C24.5 13.5 27.6 10.6 31.5 10.2" stroke="#FFFFFF" stroke-opacity="0.7" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="32" cy="20.5" r="6.8" fill="url(#${pHole})" stroke="#C78812" stroke-width="1.2"/>
      </svg>
    `;
  }

  // Ikon Mercusuar Pemancar tinggi untuk Root / Primary Hub di Leaflet
  function getPrimaryBeaconDivIcon() {
    return window.L.divIcon({
      className: 'qmaps-beacon-icon',
      html: `
        <div style="position:relative;width:36px;height:52px;display:flex;align-items:flex-end;justify-content:center;pointer-events:auto;">
          <style>
            @keyframes qmapsBeaconPulse {
              0% { transform: scale(0.45); opacity: 0.9; }
              100% { transform: scale(2.15); opacity: 0; }
            }
          </style>
          <span style="position:absolute;top:2px;left:50%;width:22px;height:22px;margin-left:-11px;border-radius:999px;border:2px solid #F59E0B;animation:qmapsBeaconPulse 2s ease-out infinite;"></span>
          <span style="position:absolute;top:2px;left:50%;width:22px;height:22px;margin-left:-11px;border-radius:999px;border:1.5px solid #FBBF24;animation:qmapsBeaconPulse 2s ease-out 0.9s infinite;"></span>
          <svg width="34" height="50" viewBox="0 0 34 50" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 2px 3px rgba(15,23,42,0.45));">
            <!-- Antena & gelombang atas -->
            <path d="M9.5 11.5 C12.5 7 21.5 7 24.5 11.5" stroke="#D97706" stroke-width="1.6" stroke-linecap="round"/>
            <path d="M6 8.5 C10.5 2.5 23.5 2.5 28 8.5" stroke="#F59E0B" stroke-width="1.2" stroke-linecap="round" opacity="0.75"/>
            <!-- Menara mercusuar / pemancar tinggi -->
            <path d="M14 14 L20 14 L24.5 46 L9.5 46 Z" fill="#1E293B" stroke="#F59E0B" stroke-width="1.4" stroke-linejoin="round"/>
            <!-- Garis silang rangka pemancar -->
            <path d="M13 22 L21.5 22 M12 30 L22.5 30 M10.8 38 L23.5 38" stroke="#FBBF24" stroke-width="1.2"/>
            <path d="M14 14 L22.5 30 M20 14 L11.5 30 M12.2 30 L24 46 M21.8 30 L10 46" stroke="#94A3B8" stroke-width="0.9" opacity="0.8"/>
            <!-- Lampu / pemancar puncak -->
            <circle cx="17" cy="12" r="4.2" fill="#FEF08A" stroke="#D97706" stroke-width="1.8"/>
            <circle cx="17" cy="12" r="1.8" fill="#FFFFFF"/>
            <!-- Pondasi bawah -->
            <rect x="6" y="45" width="22" height="4" rx="2" fill="#D97706" stroke="#78350F" stroke-width="1.1"/>
          </svg>
        </div>
      `,
      iconSize: [36, 52],
      iconAnchor: [18, 49],
      popupAnchor: [0, -46]
    });
  }

  function getInitials(name) {
    const clean = String(name || '').trim().replace(/^\[.*?\]\s*/, '');
    if (!clean) return 'CS';
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  // =========================================================================
  // LOADER LEAFLET UNTUK GEOSPATIAL NETWORK GRAPH (IN-APP)
  // =========================================================================
  function ensureLeafletLoaded() {
    if (typeof window.L !== 'undefined' && typeof window.L.map === 'function') {
      return Promise.resolve(true);
    }
    if (!document.getElementById('qmaps-leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'qmaps-leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }
    return new Promise((resolve) => {
      if (document.getElementById('qmaps-leaflet-js')) {
        const check = setInterval(() => {
          if (typeof window.L !== 'undefined') { clearInterval(check); resolve(true); }
        }, 60);
        setTimeout(() => { clearInterval(check); resolve(typeof window.L !== 'undefined'); }, 5000);
        return;
      }
      const script = document.createElement('script');
      script.id = 'qmaps-leaflet-js';
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
    });
  }

  // =========================================================================
  // FULL-SCREEN SPLIT VIEW: NETWORK TOPOLOGY & GEOSPATIAL GRAPH
  // Kiri: Hierarchy Tree (collapsible) | Kanan: Geospatial Graph
  // =========================================================================
  function ensureDownlineModal() {
    if (document.getElementById('dbDownlineModal')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="dbDownlineModal"
        class="hidden fixed inset-0 z-[100025] bg-slate-950 font-sans">
        <div class="w-screen h-screen flex flex-col bg-white overflow-hidden text-slate-800">
          <!-- Top Bar -->
          <div class="px-4 py-2 bg-gradient-to-r from-[#0F172A] via-[#1E3A5F] to-[#0F172A] text-white flex items-center justify-between gap-3 shrink-0 border-b border-slate-700">
            <div class="flex items-center gap-2.5 min-w-0">
              <button type="button" id="dbDlSidebarToggleBtn" onclick="window.toggleHierarchySidebar()"
                title="Swap / Sembunyikan Panel Hierarchy"
                class="px-2 py-1 rounded bg-white/10 hover:bg-white/20 border border-white/20 text-[10px] font-bold text-sky-100 flex items-center gap-1 cursor-pointer shrink-0 transition-colors">
                <span>◫</span>
                <span id="dbDlSidebarToggleLabel">Hide Tree</span>
              </button>
              <div class="min-w-0">
                <div id="dbDownlineModalTitle" class="font-extrabold text-[12px] tracking-wide truncate">Network Topology & Geospatial Graph</div>
                <div id="dbDownlineModalSub" class="text-[9.5px] text-sky-200/90 font-mono truncate"></div>
              </div>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <span id="dbDlCoveragePill" class="hidden sm:inline-flex px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-mono font-bold"></span>
              <span id="dbDlSummaryBadge" class="hidden lg:inline-flex px-2.5 py-1 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-100 text-[10px] font-mono font-bold"></span>
              <span id="dbDlL3mPill" class="hidden xl:inline-flex px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-mono font-bold"></span>
              <button type="button" onclick="window.closeCustDetailDownlineModal()" title="Tutup (Esc)"
                class="w-7 h-7 rounded-md bg-white/10 hover:bg-rose-600 border border-white/20 text-white text-xs flex items-center justify-center cursor-pointer transition-colors">✕</button>
            </div>
          </div>

          <!-- Split Frame: Left Hierarchy Tree | Right Dominant Geospatial Graph -->
          <div class="flex-1 flex min-h-0 overflow-hidden bg-slate-100">
            <!-- Left Panel: Hierarchy Tree Sidebar -->
            <aside id="dbDlTreeSidebar"
              class="w-[340px] lg:w-[380px] xl:w-[410px] max-w-[46vw] shrink-0 h-full flex flex-col bg-slate-50 border-r border-slate-300 shadow-md z-10 transition-all">
              <div class="px-3 py-2 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                <div class="flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full bg-amber-500"></span>
                  <span class="text-[10.5px] font-extrabold text-[#1E3A5F] uppercase tracking-wider">Hierarchy Tree</span>
                </div>
                <span class="text-[9.5px] text-slate-400 font-semibold">Klik node → fokus peta</span>
              </div>
              <div id="dbDlTreePane" class="flex-1 overflow-y-auto p-2.5 space-y-1.5"></div>
            </aside>

            <!-- Right Panel: Dominant Geospatial Network Map -->
            <section id="dbDlMapPane" class="flex-1 min-w-0 h-full relative bg-slate-200">
              <div id="dbDlLeafletMap" class="w-full h-full"></div>

              <div class="absolute top-3 left-3 z-[500] px-2.5 py-1 rounded-md bg-slate-900/80 backdrop-blur-xs text-white text-[9.5px] font-bold tracking-wider uppercase shadow">
                Geospatial Network Graph
              </div>

              <button type="button" onclick="window.fitDownlineMapBounds()"
                class="absolute top-3 right-3 z-[500] px-2.5 py-1 rounded-md bg-white/95 hover:bg-sky-50 border border-slate-300 shadow text-[10px] font-bold text-slate-700 cursor-pointer transition-colors">
                Fit All Nodes
              </button>

              <div class="absolute bottom-3 left-3 z-[500] px-3 py-1.5 rounded-md bg-white/95 backdrop-blur-xs border border-slate-300 shadow text-[9.5px] font-bold text-slate-700 flex flex-wrap items-center gap-3">
                <span class="flex items-center gap-1.5"><span class="w-2.5 h-3.5 bg-slate-800 border border-amber-500 rounded-t-sm inline-block"></span>Primary Hub (Beacon)</span>
                <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-blue-600 border border-blue-900 inline-block"></span>Downline Node</span>
                <span class="flex items-center gap-1.5"><span class="w-5 border-t border-amber-600 inline-block"></span>Curved Linkage Thread</span>
              </div>
            </section>
          </div>
        </div>
      </div>
    `);
  }

  window.toggleHierarchySidebar = function () {
    isHierarchySidebarOpen = !isHierarchySidebarOpen;
    const sidebar = document.getElementById('dbDlTreeSidebar');
    const lbl = document.getElementById('dbDlSidebarToggleLabel');
    if (sidebar) sidebar.classList.toggle('hidden', !isHierarchySidebarOpen);
    if (lbl) lbl.textContent = isHierarchySidebarOpen ? 'Hide Tree' : 'Show Tree';
    setTimeout(() => {
      if (downlineLeafletMap) downlineLeafletMap.invalidateSize();
    }, 100);
  };

  window.focusDownlineNodeOnMap = function (cust8) {
    if (!downlineLeafletMap || !cust8) return;
    const marker = downlineMarkerMap.get(cust8);
    if (!marker) return;
    const ll = marker.getLatLng();
    downlineLeafletMap.flyTo(ll, Math.max(downlineLeafletMap.getZoom(), 14), { duration: 0.45 });
    marker.openPopup();
  };

  window.closeCustDetailDownlineModal = function () {
    const modal = document.getElementById('dbDownlineModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
    currentDownlineParent = null;
  };

  function buildDownlineTreeHtml(row, rootCoords, covStats, depth = 0, visited = new Set()) {
    const key = row.__cust8 || extractCust8(row.customer) || String(row.company || '');
    if (visited.has(key) || depth > 3) return '';
    visited.add(key);

    const children = getRowDownlines(row);
    const st = getCustomerSalesStats(row);
    const isRoot = depth === 0;
    const nodeCoords = parseLatlongCoords(row.latlong);
    const hasGps = Boolean(nodeCoords);

    let distBadgeText = 'ROOT';
    if (!isRoot) {
      if (rootCoords && nodeCoords) {
        const distKm = haversineKm(rootCoords.lat, rootCoords.lng, nodeCoords.lat, nodeCoords.lng);
        distBadgeText = formatDistanceLabel(distKm);
      } else {
        distBadgeText = 'No GPS';
      }
    }

    const rootCoverageHtml = isRoot && covStats
      ? `
        <div class="mt-1.5 grid grid-cols-2 gap-1.5 text-[9px] font-mono">
          <div class="rounded bg-amber-100/80 border border-amber-300 px-2 py-1 text-amber-900">
            <div class="text-[8px] font-sans font-bold uppercase text-amber-700">Max Radius</div>
            <div class="font-extrabold">${formatDistanceLabel(covStats.maxDistKm)}</div>
          </div>
          <div class="rounded bg-sky-50 border border-sky-200 px-2 py-1 text-sky-900">
            <div class="text-[8px] font-sans font-bold uppercase text-sky-700">Total Coverage</div>
            <div class="font-extrabold">${formatAreaKm2(covStats.areaKm2)}</div>
          </div>
        </div>
      `
      : '';

    let html = `
      <div class="${isRoot ? '' : 'ml-3.5 pl-2.5 border-l-2 border-amber-400/70 relative mt-1.5'}">
        ${isRoot ? '' : '<span class="absolute left-0 top-3.5 w-2.5 h-0.5 bg-amber-400/70"></span>'}
        <div onclick="window.focusDownlineNodeOnMap('${esc(key)}')"
          title="${hasGps ? 'Klik untuk fokus ke titik ini pada Geospatial Graph' : 'Node tidak memiliki koordinat GPS'}"
          class="rounded-lg border ${isRoot ? 'border-amber-400 bg-amber-50/90' : 'border-slate-200 bg-white hover:border-blue-400 hover:bg-sky-50/50'} px-2.5 py-2 shadow-2xs cursor-pointer transition-colors">
          <div class="flex items-start justify-between gap-1.5">
            <div class="min-w-0">
              <div class="flex items-center gap-1 flex-wrap">
                <span class="px-1.5 py-[1px] rounded text-[8.5px] font-extrabold font-mono tracking-wide ${isRoot ? 'bg-amber-500 text-white' : 'bg-blue-600 text-white'}">${esc(distBadgeText)}</span>
                <span class="font-extrabold text-[10.5px] text-slate-800 truncate">${esc(row.company || '-')}</span>
              </div>
              <div class="text-[9.5px] font-mono text-slate-500 mt-0.5 truncate">
                ${esc(row.customer || '-')} • ${esc(row.ch || '-')} • ${esc(row.city || '-')}
              </div>
            </div>
            <span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[8.5px] font-extrabold shrink-0">${children.length} N</span>
          </div>
          ${rootCoverageHtml}
          <div class="mt-1.5 flex items-center justify-between gap-1.5 text-[9px] font-mono">
            <span class="px-1.5 py-[1px] rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold">F/V: ${formatFreqNum(st.avgFreqL3m)} / ${formatVolNum(st.avgVolL3m)}</span>
            <span class="text-slate-400 truncate">${esc(row.phone || '')}</span>
          </div>
        </div>
    `;

    if (children.length > 0) {
      const cap = Math.min(children.length, 150);
      for (let i = 0; i < cap; i++) {
        html += buildDownlineTreeHtml(children[i], rootCoords, null, depth + 1, new Set(visited));
      }
      if (children.length > cap) {
        html += `<div class="ml-3.5 mt-1.5 px-2.5 py-1 rounded bg-slate-100 text-slate-500 text-[9.5px] italic">+${children.length - cap} node lainnya dirender pada peta kanan.</div>`;
      }
    } else if (isRoot) {
      html += `<div class="mt-2 p-3 rounded-lg border border-dashed border-slate-300 bg-white text-center text-slate-400 text-[10.5px]">Belum ada node lain yang kolom RTW-nya terhubung ke <b>${esc(row.customer || '-')}</b>.</div>`;
    }

    html += `</div>`;
    return html;
  }

  window.fitDownlineMapBounds = function () {
    if (downlineLeafletMap && lastDownlineBounds && lastDownlineBounds.length > 0) {
      try {
        downlineLeafletMap.fitBounds(lastDownlineBounds, { padding: [45, 45], maxZoom: 16 });
      } catch (_) {}
    }
  };

  async function renderDownlineMap(rootRow, covStats) {
    const mapContainer = document.getElementById('dbDlLeafletMap');
    if (!mapContainer) return;

    const ok = await ensureLeafletLoaded();
    if (!ok) {
      mapContainer.innerHTML = `<div class="w-full h-full flex items-center justify-center text-rose-600 font-bold text-xs p-4">Gagal memuat library peta Leaflet. Periksa koneksi internet Anda.</div>`;
      return;
    }

    if (!downlineLeafletMap) {
      downlineLeafletMap = window.L.map('dbDlLeafletMap', { zoomControl: true }).setView([-2.5, 115.5], 8);
      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      }).addTo(downlineLeafletMap);
      downlineMapLayerGroup = window.L.layerGroup().addTo(downlineLeafletMap);
    }

    downlineMapLayerGroup.clearLayers();
    downlineMarkerMap = new Map();
    const bounds = [];
    const rootCoords = parseLatlongCoords(rootRow.latlong);

    // Lingkaran radius coverage tipis di sekitar Root Primary Hub
    if (rootCoords && covStats && covStats.maxDistKm > 0) {
      window.L.circle([rootCoords.lat, rootCoords.lng], {
        radius: covStats.maxDistKm * 1000,
        color: '#D97706',
        weight: 0.9,
        dashArray: '4,6',
        fillColor: '#FBBF24',
        fillOpacity: 0.05,
        interactive: false
      }).addTo(downlineMapLayerGroup);
    }

    const drawNodeRecursive = (row, depth = 0, visited = new Set()) => {
      const key = row.__cust8 || extractCust8(row.customer) || String(row.company || '');
      if (visited.has(key) || depth > 3) return;
      visited.add(key);

      const parentCoords = parseLatlongCoords(row.latlong);
      if (parentCoords) {
        bounds.push([parentCoords.lat, parentCoords.lng]);
        const st = getCustomerSalesStats(row);

        let marker;
        if (depth === 0) {
          marker = window.L.marker([parentCoords.lat, parentCoords.lng], {
            icon: getPrimaryBeaconDivIcon(),
            zIndexOffset: 1000
          }).addTo(downlineMapLayerGroup);

          marker.bindPopup(`
            <div style="font-size:11px;line-height:1.4;">
              <b>📡 PRIMARY HUB (ROOT)</b><br/>
              <b>${esc(row.company || '-')}</b> (${esc(row.customer || '-')})<br/>
              <span>Channel: ${esc(row.ch || '-')} • F/V L3M: <b>${formatFreqNum(st.avgFreqL3m)} / ${formatVolNum(st.avgVolL3m)}</b></span><br/>
              <span>Coverage: <b>${formatDistanceLabel(covStats?.maxDistKm || 0)}</b> (≈ <b>${formatAreaKm2(covStats?.areaKm2 || 0)}</b>)</span><br/>
              <span style="color:#64748b;font-size:10px;">${esc(row.address || '')}</span>
            </div>
          `);
        } else {
          const distFromRoot = rootCoords
            ? haversineKm(rootCoords.lat, rootCoords.lng, parentCoords.lat, parentCoords.lng)
            : NaN;
          marker = window.L.circleMarker([parentCoords.lat, parentCoords.lng], {
            radius: 3.2,
            fillColor: '#2563EB',
            color: '#1E3A8A',
            weight: 1.1,
            fillOpacity: 0.9
          }).addTo(downlineMapLayerGroup);

          marker.bindPopup(`
            <div style="font-size:11px;line-height:1.4;">
              <b>● DOWNLINE NODE</b> • <b>${formatDistanceLabel(distFromRoot)}</b> dari induk<br/>
              <b>${esc(row.company || '-')}</b> (${esc(row.customer || '-')})<br/>
              <span>Channel: ${esc(row.ch || '-')} • F/V L3M: <b>${formatFreqNum(st.avgFreqL3m)} / ${formatVolNum(st.avgVolL3m)}</b></span><br/>
              <span style="color:#64748b;font-size:10px;">${esc(row.address || '')}</span>
            </div>
          `);
        }

        downlineMarkerMap.set(key, marker);
      }

      const children = getRowDownlines(row);
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        const childCoords = parseLatlongCoords(child.latlong);
        if (parentCoords && childCoords) {
          const curvedPts = buildCurvedLatLngs(parentCoords, childCoords, depth === 0 ? 0.18 : 0.24, 16);
          window.L.polyline(curvedPts, {
            color: depth === 0 ? '#D97706' : '#0284C7',
            weight: depth === 0 ? 0.95 : 0.75,
            opacity: depth === 0 ? 0.65 : 0.55,
            smoothFactor: 1.2,
            interactive: false
          }).addTo(downlineMapLayerGroup);
        }
        drawNodeRecursive(child, depth + 1, new Set(visited));
      }
    };

    drawNodeRecursive(rootRow, 0, new Set());
    lastDownlineBounds = bounds;

    setTimeout(() => {
      downlineLeafletMap.invalidateSize();
      if (bounds.length > 0) {
        downlineLeafletMap.fitBounds(bounds, { padding: [45, 45], maxZoom: 16 });
      }
    }, 120);
  }

  function refreshOpenDownlineModal() {
    if (!currentDownlineParent) return;
    const row = currentDownlineParent;
    const rootCoords = parseLatlongCoords(row.latlong);
    const covStats = computeNetworkCoverage(row);

    const covEl = document.getElementById('dbDlCoveragePill');
    const badgeEl = document.getElementById('dbDlSummaryBadge');
    const l3mEl = document.getElementById('dbDlL3mPill');
    const treePane = document.getElementById('dbDlTreePane');

    if (covEl) covEl.textContent = `Coverage: ${formatDistanceLabel(covStats.maxDistKm)} • ${formatAreaKm2(covStats.areaKm2)}`;
    if (badgeEl) badgeEl.textContent = `${covStats.totalNodes} Nodes • ${covStats.geolocatedNodes} GPS`;
    if (l3mEl) l3mEl.textContent = l3mWindowLabel ? `L3M: ${l3mWindowLabel}` : 'L3M: Syncing...';
    if (treePane) treePane.innerHTML = buildDownlineTreeHtml(row, rootCoords, covStats, 0, new Set());
    renderDownlineMap(row, covStats);
  }

  window.openCustDetailDownlineModal = function (filteredIdx, _ignoredTab = 'split', event = null) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    window.closeCustDetailProfileCard();
    const row = dbFilteredRows[filteredIdx];
    if (!row) return;

    ensureDownlineModal();
    currentDownlineParent = row;
    isHierarchySidebarOpen = true;

    const sidebar = document.getElementById('dbDlTreeSidebar');
    const lbl = document.getElementById('dbDlSidebarToggleLabel');
    if (sidebar) sidebar.classList.remove('hidden');
    if (lbl) lbl.textContent = 'Hide Tree';

    const titleEl = document.getElementById('dbDownlineModalTitle');
    const subEl = document.getElementById('dbDownlineModalSub');
    if (titleEl) titleEl.textContent = `Network Topology & Geospatial Graph — ${row.company || '-'} (${row.customer || '-'})`;
    if (subEl) subEl.textContent = `${row.ws_name || '-'} • ${row.region || '-'} • Channel: ${row.ch || '-'}`;

    const modal = document.getElementById('dbDownlineModal');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }

    refreshOpenDownlineModal();
  };

  // =========================================================================
  // IN-APP MEDIA VIEWER (PREVIEW FOTO & PETA LANGSUNG DI DALAM Q-MAPS)
  // =========================================================================
  function ensureInAppMediaModal() {
    if (document.getElementById('dbInAppMediaModal')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="dbInAppMediaModal"
        onclick="window.closeCustDetailMediaModal()"
        class="hidden fixed inset-0 z-[100020] bg-slate-950/70 backdrop-blur-[2px] items-center justify-center p-4 font-sans">
        <div onclick="event.stopPropagation()"
          class="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-xl bg-white border border-slate-300 shadow-2xl overflow-hidden text-slate-800">
          <div class="px-4 py-2.5 bg-[#1E3A5F] text-white flex items-center justify-between gap-2 shrink-0">
            <div class="flex items-center gap-2 min-w-0">
              <span id="dbMediaModalIcon" class="text-sm shrink-0">🖼️</span>
              <span id="dbMediaModalTitle" class="font-extrabold text-xs truncate">Preview</span>
            </div>
            <button type="button" onclick="window.closeCustDetailMediaModal()" title="Tutup"
              class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs flex items-center justify-center cursor-pointer shrink-0 transition-colors">✕</button>
          </div>
          <div id="dbMediaModalBody" class="flex-1 min-h-[260px] bg-slate-100 flex items-center justify-center overflow-auto p-3"></div>
          <div id="dbMediaModalFooter" class="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[10.5px] text-slate-600 shrink-0"></div>
        </div>
      </div>
    `);
  }

  window.closeCustDetailMediaModal = function () {
    const modal = document.getElementById('dbInAppMediaModal');
    const body = document.getElementById('dbMediaModalBody');
    if (body) body.innerHTML = '';
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  window.openCustDetailImageModal = function (url, title = 'Foto Customer', event = null) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    const cleanUrl = cleanImageUrl(url);
    if (!cleanUrl) return;

    ensureInAppMediaModal();
    const modal = document.getElementById('dbInAppMediaModal');
    const iconEl = document.getElementById('dbMediaModalIcon');
    const titleEl = document.getElementById('dbMediaModalTitle');
    const bodyEl = document.getElementById('dbMediaModalBody');
    const footerEl = document.getElementById('dbMediaModalFooter');

    if (iconEl) iconEl.textContent = '🖼️';
    if (titleEl) titleEl.textContent = title || 'Foto Customer';
    if (bodyEl) {
      bodyEl.innerHTML = `
        <img src="${esc(cleanUrl)}" alt="${esc(title)}"
          class="max-w-full max-h-[70vh] rounded-lg shadow-md object-contain bg-white"
          onerror="this.parentElement.innerHTML='<div class=\\'p-6 text-center text-rose-600 font-bold text-xs\\'>Foto tidak dapat dimuat.<br/><span class=\\'text-[10px] font-normal text-slate-500\\'>Pastikan link Google Drive sudah di-share (Anyone with the link) dan URL valid.</span></div>';" />
      `;
    }
    if (footerEl) {
      footerEl.innerHTML = `
        <span class="truncate font-mono text-[9.5px] text-slate-400" title="${esc(cleanUrl)}">${esc(cleanUrl)}</span>
        <button type="button" onclick="window.closeCustDetailMediaModal()" class="px-3 py-1 rounded bg-[#24415E] hover:bg-blue-700 text-white font-bold text-[10px] cursor-pointer shrink-0">Tutup</button>
      `;
    }

    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
  };

  window.openCustDetailMapModal = function (latlongVal, title = 'Lokasi Customer', event = null) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    const embedUrl = buildMapsEmbedUrl(latlongVal);
    if (!embedUrl) {
      if (typeof showToast === 'function') showToast('Koordinat lokasi tidak valid untuk ditampilkan di peta.', 'warning');
      return;
    }

    ensureInAppMediaModal();
    const modal = document.getElementById('dbInAppMediaModal');
    const iconEl = document.getElementById('dbMediaModalIcon');
    const titleEl = document.getElementById('dbMediaModalTitle');
    const bodyEl = document.getElementById('dbMediaModalBody');
    const footerEl = document.getElementById('dbMediaModalFooter');

    if (iconEl) iconEl.textContent = '📍';
    if (titleEl) titleEl.textContent = title || 'Lokasi Customer';
    if (bodyEl) {
      bodyEl.innerHTML = `
        <iframe src="${esc(embedUrl)}"
          class="w-full h-[65vh] min-h-[340px] rounded-lg border border-slate-300 bg-white"
          loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
      `;
    }
    if (footerEl) {
      footerEl.innerHTML = `
        <span class="font-mono text-[10px] font-bold text-slate-600">Koordinat: ${esc(latlongVal)}</span>
        <button type="button" onclick="window.closeCustDetailMediaModal()" class="px-3 py-1 rounded bg-[#24415E] hover:bg-blue-700 text-white font-bold text-[10px] cursor-pointer shrink-0">Tutup</button>
      `;
    }

    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
  };

  // =========================================================================
  // FLOATING PROFILE CARD (MENGAMBANG SEPERTI KOMENTAR SAAT KLIK 1x ROW)
  // =========================================================================
  function ensureFloatingProfileCard() {
    if (document.getElementById('dbFloatingProfileCard')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="dbFloatingProfileCard"
        onclick="event.stopPropagation()"
        ondblclick="event.stopPropagation()"
        class="hidden fixed z-[99990] w-[335px] max-w-[calc(100vw-20px)] rounded-xl bg-white border border-slate-300 shadow-[0_14px_38px_rgba(15,23,42,0.24)] overflow-hidden font-sans text-slate-800">
      </div>
    `);
  }

  window.closeCustDetailProfileCard = function () {
    activeProfileIdx = null;
    const card = document.getElementById('dbFloatingProfileCard');
    if (card) card.classList.add('hidden');
    document.querySelectorAll('#customerDatabaseTableBody tr[data-db-active="1"]').forEach(tr => {
      tr.removeAttribute('data-db-active');
      tr.classList.remove('bg-[#DBEAFE]');
    });
  };

  window.showCustDetailProfileCard = function (filteredIdx, event) {
    if (event) event.stopPropagation();
    const row = dbFilteredRows[filteredIdx];
    if (!row) return;

    ensureFloatingProfileCard();
    const card = document.getElementById('dbFloatingProfileCard');
    if (!card) return;

    if (activeProfileIdx === filteredIdx && !card.classList.contains('hidden')) {
      window.closeCustDetailProfileCard();
      return;
    }

    document.querySelectorAll('#customerDatabaseTableBody tr[data-db-active="1"]').forEach(tr => {
      tr.removeAttribute('data-db-active');
      tr.classList.remove('bg-[#DBEAFE]');
    });
    const clickedTr = event?.currentTarget;
    if (clickedTr) {
      clickedTr.setAttribute('data-db-active', '1');
      clickedTr.classList.add('bg-[#DBEAFE]');
    }
    activeProfileIdx = filteredIdx;

    const company = String(row.company || '-').trim();
    const customer = String(row.customer || '-').trim();
    const repre = String(row.repre || '-').trim();
    const phone = String(row.phone || '-').trim();
    const amo = String(row.amo || '-').trim();
    const wsName = String(row.ws_name || '-').trim();
    const region = String(row.region || '-').trim();
    const city = String(row.city || '-').trim();
    const ch = String(row.ch || '-').trim();
    const cycle = String(row.cycle || '-').trim();
    const kpp = String(row.kpp_status || '-').trim();
    const address = String(row.address || '-').trim();
    const prov = String(row.prov || '').trim();
    const kab = String(row.kab || '').trim();
    const kec = String(row.kec || '').trim();
    const kel = String(row.kel || '').trim();
    const leader = String(row.leader_name || '-').trim();
    const srName = String(row.sr_name || '-').trim();
    const srNik = String(row.sr_nik || '').trim();
    const otpStatus = String(row.otp_status || '-').trim();
    const latlong = String(row.latlong || '').trim();
    const profileRaw = String(row.profile || '').trim();
    const dlCount = row.__downlineCount || 0;
    const avgFreq = row.__avgFreqL3m || 0;
    const avgVol = row.__avgVolL3m || 0;

    const profileUrl = cleanImageUrl(profileRaw);
    const hasProfileUrl = Boolean(profileUrl);
    const hasMaps = Boolean(buildMapsEmbedUrl(latlong));
    const fullArea = [kel, kec, kab, prov].filter(Boolean).join(', ');
    const otpBadgeCls = /verified/i.test(otpStatus)
      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
      : 'bg-slate-100 text-slate-600 border-slate-300';

    const avatarHtml = hasProfileUrl
      ? `<button type="button" data-img-url="${esc(profileUrl)}" data-img-title="${esc(company)}"
           onclick="window.openCustDetailImageModal(this.dataset.imgUrl, this.dataset.imgTitle, event)"
           title="Lihat foto profil"
           class="block w-11 h-11 rounded-full overflow-hidden border-2 border-white/80 shadow-sm shrink-0 bg-slate-200 cursor-pointer hover:scale-105 transition-transform">
           <img src="${esc(profileUrl)}" alt="${esc(company)}" class="w-full h-full object-cover" onerror="this.style.display='none';this.parentElement.innerHTML='<div class=\\'w-full h-full flex items-center justify-center bg-sky-700 text-white font-extrabold text-xs\\'>${esc(getInitials(company))}</div>';" />
         </button>`
      : `<div class="w-11 h-11 rounded-full bg-gradient-to-br from-sky-400 to-blue-700 border-2 border-white/80 shadow-sm flex items-center justify-center text-white font-extrabold text-xs shrink-0">${esc(getInitials(company))}</div>`;

    const locActionHtml = hasMaps
      ? `<button type="button" data-latlong="${esc(latlong)}" data-map-title="${esc(company)}"
           onclick="window.openCustDetailMapModal(this.dataset.latlong, this.dataset.mapTitle, event)"
           title="Lihat peta lokasi di aplikasi"
           class="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-[10px] cursor-pointer transition-colors shrink-0">
           ${get3dLocationIconSvg('w-4 h-4', 'card')}
           <span>Maps</span>
         </button>`
      : `<span class="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-400 text-[10px] shrink-0">No GPS</span>`;

    card.innerHTML = `
      <div class="px-3 py-2.5 bg-gradient-to-r from-[#1E3A5F] to-[#2B547E] text-white flex items-center gap-2.5">
        ${avatarHtml}
        <div class="min-w-0 flex-1">
          <div class="font-extrabold text-[11.5px] leading-tight truncate" title="${esc(company)}">${esc(company)}</div>
          <div class="flex items-center gap-1.5 mt-0.5 text-[10px] text-sky-100 font-mono">
            <span>${esc(customer)}</span>
            <span class="px-1.5 py-[1px] rounded-full border text-[9px] font-sans font-bold ${otpBadgeCls}">${esc(otpStatus || '-')}</span>
          </div>
        </div>
        <button type="button" onclick="window.closeCustDetailProfileCard()" title="Tutup"
          class="w-5 h-5 rounded-full bg-white/15 hover:bg-rose-500 text-white text-[10px] flex items-center justify-center cursor-pointer shrink-0 transition-colors">✕</button>
      </div>

      <div class="p-3 space-y-2 text-[10.5px]">
        <div class="flex flex-wrap items-center gap-1 text-[9.5px] font-bold">
          <span class="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">${esc(ch)}</span>
          <span class="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">${esc(cycle)}</span>
          <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-300">${esc(kpp)}</span>
          <span class="px-1.5 py-0.5 rounded bg-orange-50 text-orange-800 border border-orange-300">${dlCount} Nodes</span>
        </div>

        <div class="grid grid-cols-2 gap-1.5 text-[9.5px]">
          <div class="rounded bg-indigo-50 border border-indigo-200 px-2 py-1">
            <div class="text-indigo-700 font-semibold">Avg Freq / Mo (L3M)</div>
            <div class="font-extrabold font-mono text-indigo-900">${formatFreqNum(avgFreq)}x</div>
          </div>
          <div class="rounded bg-emerald-50 border border-emerald-200 px-2 py-1">
            <div class="text-emerald-700 font-semibold">Avg Bio Vol / Mo (L3M)</div>
            <div class="font-extrabold font-mono text-emerald-900">${formatVolNum(avgVol)}</div>
          </div>
        </div>

        <div class="grid grid-cols-[72px_1fr] gap-y-1 gap-x-2 leading-snug">
          <span class="text-slate-400 font-semibold">Pemilik</span>
          <span class="text-slate-800 font-semibold truncate" title="${esc(repre)}">${esc(repre)}</span>

          <span class="text-slate-400 font-semibold">Telepon</span>
          <span class="text-slate-800 font-mono">${esc(phone)}</span>

          <span class="text-slate-400 font-semibold">Area</span>
          <span class="text-slate-700 truncate" title="${esc(`${amo} / ${wsName} / ${region} ${city}`)}">${esc(wsName)} • ${esc(region)} (${esc(city)})</span>

          <span class="text-slate-400 font-semibold">Leader</span>
          <span class="text-slate-700 truncate" title="${esc(leader)}">${esc(leader)}</span>

          <span class="text-slate-400 font-semibold">Salesman</span>
          <span class="text-slate-700 truncate" title="${esc(`${srName} ${srNik}`)}">${esc(srName)}${srNik ? ` (${esc(srNik)})` : ''}</span>

          <span class="text-slate-400 font-semibold">Alamat</span>
          <span class="text-slate-600 line-clamp-2 break-words" title="${esc(address)}">${esc(address)}${fullArea ? `<br/><span class="text-[9.5px] text-slate-400">${esc(fullArea)}</span>` : ''}</span>
        </div>

        <div class="pt-2 border-t border-slate-200 flex items-center justify-between gap-1.5">
          <div class="flex items-center gap-1.5 min-w-0">
            ${locActionHtml}
            <button type="button" onclick="window.openCustDetailDownlineModal(${filteredIdx}, 'split', event)"
              class="px-2 py-1 rounded-md bg-amber-500 hover:bg-amber-600 text-white font-bold text-[10px] cursor-pointer shrink-0 transition-colors">
              Topology (${dlCount})
            </button>
          </div>
          <button type="button" onclick="window.closeCustDetailProfileCard(); window.openCustDetailEditModal(${filteredIdx});"
            class="px-2.5 py-1 rounded-md bg-[#24415E] hover:bg-blue-700 text-white font-bold text-[10px] cursor-pointer shrink-0 transition-colors">
            Edit
          </button>
        </div>
      </div>
    `;

    card.classList.remove('hidden');

    const cardW = card.offsetWidth || 335;
    const cardH = card.offsetHeight || 320;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 12;

    let left = (event ? event.clientX : vw / 2) + 14;
    let top = (event ? event.clientY : vh / 2) + 10;

    if (left + cardW > vw - pad) left = Math.max(pad, (event ? event.clientX : vw) - cardW - 14);
    if (top + cardH > vh - pad) top = Math.max(pad, vh - cardH - pad);

    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  };

  // =========================================================================
  // KOMPONEN SEARCHABLE MULTI-SELECT CHECKLIST DROPDOWN
  // =========================================================================
  function buildMultiFilterHtml(id, placeholder = 'Cari / ketik manual...') {
    return `
      <div class="relative w-full" data-ms-wrap="${id}">
        <button type="button" id="${id}_btn" onclick="window.toggleCustDetailMultiDropdown('${id}', event)"
          class="w-full px-1.5 py-0.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-xs text-slate-700 text-left flex items-center justify-between gap-1 cursor-pointer focus:outline-none focus:border-blue-500">
          <span id="${id}_label" class="truncate text-[10.5px]">ALL</span>
          <span class="text-[9px] text-slate-400 shrink-0">▼</span>
        </button>
        <div id="${id}_panel" class="hidden absolute left-0 right-0 top-full mt-0.5 z-40 bg-white border border-slate-300 rounded-xs shadow-lg min-w-[200px]">
          <div class="p-1.5 border-b border-slate-200 bg-slate-50">
            <input type="text" id="${id}_search" oninput="window.renderCustDetailMultiOptions('${id}')" placeholder="${esc(placeholder)}"
              class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px] text-slate-700 focus:outline-none focus:border-blue-500" />
            <div class="flex items-center justify-between mt-1 px-0.5 text-[9.5px] font-bold">
              <button type="button" onclick="window.setAllCustDetailMultiOptions('${id}', true)" class="text-blue-600 hover:underline cursor-pointer">Pilih Semua</button>
              <button type="button" onclick="window.setAllCustDetailMultiOptions('${id}', false)" class="text-rose-600 hover:underline cursor-pointer">Reset (ALL)</button>
            </div>
          </div>
          <div id="${id}_list" class="max-h-48 overflow-y-auto py-1 text-[10px] divide-y divide-slate-100"></div>
        </div>
      </div>
    `;
  }

  function closeAllMultiDropdowns(exceptId = '') {
    MULTI_FILTER_IDS.forEach(id => {
      if (id === exceptId) return;
      const panel = document.getElementById(`${id}_panel`);
      if (panel) panel.classList.add('hidden');
    });
  }

  function updateMultiFilterLabel(id) {
    const labelEl = document.getElementById(`${id}_label`);
    if (!labelEl) return;
    const sel = multiFilterSelected[id];
    const opts = multiFilterOptions[id] || [];
    if (!sel || sel.size === 0) {
      labelEl.textContent = 'ALL';
      labelEl.className = 'truncate text-[10.5px] text-slate-700';
      return;
    }
    if (sel.size === 1) {
      const onlyKey = [...sel][0];
      const found = opts.find(o => o.key === onlyKey);
      labelEl.textContent = found ? found.label : onlyKey;
      labelEl.className = 'truncate text-[10.5px] font-bold text-blue-700';
      return;
    }
    labelEl.textContent = `${sel.size} dipilih`;
    labelEl.className = 'truncate text-[10.5px] font-bold text-blue-700';
  }

  window.toggleCustDetailMultiDropdown = function (id, event) {
    if (event) event.stopPropagation();
    const panel = document.getElementById(`${id}_panel`);
    if (!panel) return;
    const isOpening = panel.classList.contains('hidden');
    closeAllMultiDropdowns(id);
    window.closeCustDetailProfileCard();
    panel.classList.toggle('hidden', !isOpening);
    if (isOpening) {
      window.renderCustDetailMultiOptions(id);
      const searchEl = document.getElementById(`${id}_search`);
      if (searchEl) setTimeout(() => searchEl.focus(), 30);
    }
  };

  window.renderCustDetailMultiOptions = function (id) {
    const listEl = document.getElementById(`${id}_list`);
    if (!listEl) return;
    const searchVal = (document.getElementById(`${id}_search`)?.value || '').trim().toUpperCase();
    const opts = multiFilterOptions[id] || [];
    const sel = multiFilterSelected[id];

    const filtered = searchVal
      ? opts.filter(o => o.label.toUpperCase().includes(searchVal) || o.key.includes(searchVal))
      : opts;

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="px-2.5 py-2 text-center text-slate-400">Tidak ditemukan</div>`;
      return;
    }

    const visibleItems = filtered.slice(0, MAX_VISIBLE_OPTIONS);
    let html = visibleItems.map(o => {
      const checked = sel.has(o.key) ? 'checked' : '';
      return `
        <label class="flex items-center gap-2 px-2 py-1 hover:bg-sky-50 cursor-pointer select-none">
          <input type="checkbox" ${checked} data-ms-id="${esc(id)}" data-ms-key="${esc(o.key)}"
            onchange="window.toggleCustDetailMultiItem(this.dataset.msId, this.dataset.msKey, this.checked)"
            class="w-3 h-3 rounded-xs border-slate-300 text-blue-600 cursor-pointer shrink-0" />
          <span class="truncate text-slate-700" title="${esc(o.label)}">${esc(o.label)}</span>
        </label>
      `;
    }).join('');

    if (filtered.length > MAX_VISIBLE_OPTIONS) {
      html += `<div class="px-2.5 py-1.5 text-center text-[9.5px] text-slate-500 bg-slate-50">Menampilkan ${MAX_VISIBLE_OPTIONS} dari ${filtered.length.toLocaleString('id-ID')} item. Ketik untuk mempersempit pencarian.</div>`;
    }
    listEl.innerHTML = html;
  };

  window.toggleCustDetailMultiItem = function (id, key, isChecked) {
    const sel = multiFilterSelected[id];
    if (!sel) return;
    if (isChecked) sel.add(key);
    else sel.delete(key);
    updateMultiFilterLabel(id);
    window.filterCustomerDatabase(true);
  };

  window.setAllCustDetailMultiOptions = function (id, selectAllVisible) {
    const sel = multiFilterSelected[id];
    if (!sel) return;
    if (!selectAllVisible) {
      sel.clear();
    } else {
      const searchVal = (document.getElementById(`${id}_search`)?.value || '').trim().toUpperCase();
      const opts = multiFilterOptions[id] || [];
      opts.forEach(o => {
        if (!searchVal || o.label.toUpperCase().includes(searchVal) || o.key.includes(searchVal)) {
          sel.add(o.key);
        }
      });
    }
    updateMultiFilterLabel(id);
    window.renderCustDetailMultiOptions(id);
    window.filterCustomerDatabase(true);
  };

  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-ms-wrap]')) {
      closeAllMultiDropdowns('');
    }
    if (!e.target.closest('#dbFloatingProfileCard') && !e.target.closest('#customerDatabaseTableBody tr')) {
      window.closeCustDetailProfileCard();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      window.closeCustDetailDownlineModal();
      window.closeCustDetailMediaModal();
      window.closeCustDetailProfileCard();
      closeAllMultiDropdowns('');
    }
  });

  // =========================================================================
  // MODAL KONFIRMASI PASSWORD (UPLOAD & SAVE)
  // =========================================================================
  function ensurePwdConfirmModal() {
    if (document.getElementById('dbAuthPwdModal')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="dbAuthPwdModal" class="hidden fixed inset-0 z-[100030] bg-slate-950/65 backdrop-blur-[2px] items-center justify-center p-4 font-sans">
        <div class="w-full max-w-xs rounded-xl bg-white border border-slate-300 shadow-2xl overflow-hidden text-slate-800">
          <div class="px-4 py-2.5 bg-[#24415E] text-white flex items-center justify-between">
            <div class="flex items-center gap-1.5 font-extrabold text-xs">
              <span>🔒</span>
              <span id="dbAuthPwdTitle">Konfirmasi Password</span>
            </div>
            <button type="button" onclick="window.closeCustDetailPwdModal()" class="w-5 h-5 rounded bg-white/15 hover:bg-rose-500 text-white text-[10px] flex items-center justify-center cursor-pointer">✕</button>
          </div>
          <form onsubmit="window.submitCustDetailPwdModal(event)" class="p-4 space-y-2.5 text-xs">
            <p id="dbAuthPwdDesc" class="text-[11px] text-slate-600 leading-snug">Masukkan password otorisasi untuk melanjutkan.</p>
            <input type="password" id="dbAuthPwdInput" placeholder="Masukkan password..." autocomplete="off"
              class="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white focus:bg-[#FFFBEB] focus:border-blue-500 text-[11.5px] font-mono focus:outline-none" />
            <div id="dbAuthPwdError" class="hidden text-[10px] font-bold text-rose-600">Password salah! Akses ditolak.</div>
            <div class="pt-1.5 flex items-center justify-end gap-2">
              <button type="button" onclick="window.closeCustDetailPwdModal()"
                class="px-3 py-1 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10.5px] cursor-pointer">
                Cancel
              </button>
              <button type="submit"
                class="px-3.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-[10.5px] cursor-pointer shadow-xs">
                Confirm
              </button>
            </div>
          </form>
        </div>
      </div>
    `);
  }

  function requestActionPassword(titleText, descText, onSuccess) {
    ensurePwdConfirmModal();
    pwdModalCallback = typeof onSuccess === 'function' ? onSuccess : null;

    const titleEl = document.getElementById('dbAuthPwdTitle');
    const descEl = document.getElementById('dbAuthPwdDesc');
    const inputEl = document.getElementById('dbAuthPwdInput');
    const errEl = document.getElementById('dbAuthPwdError');
    const modal = document.getElementById('dbAuthPwdModal');

    if (titleEl) titleEl.textContent = titleText || 'Konfirmasi Password';
    if (descEl) descEl.textContent = descText || 'Masukkan password otorisasi untuk melanjutkan.';
    if (inputEl) inputEl.value = '';
    if (errEl) errEl.classList.add('hidden');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
    if (inputEl) setTimeout(() => inputEl.focus(), 50);
  }

  window.closeCustDetailPwdModal = function () {
    pwdModalCallback = null;
    const modal = document.getElementById('dbAuthPwdModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  window.submitCustDetailPwdModal = function (event) {
    if (event) event.preventDefault();
    const inputEl = document.getElementById('dbAuthPwdInput');
    const errEl = document.getElementById('dbAuthPwdError');
    const entered = String(inputEl?.value ?? '').trim();

    if (entered !== ACTION_PASSWORD) {
      if (errEl) errEl.classList.remove('hidden');
      if (inputEl) {
        inputEl.select();
        inputEl.focus();
      }
      return;
    }

    const cb = pwdModalCallback;
    window.closeCustDetailPwdModal();
    if (typeof cb === 'function') cb();
  };

  window.triggerCustDetailUploadWithAuth = function () {
    window.closeCustDetailProfileCard();
    requestActionPassword(
      'Konfirmasi Password Upload',
      'Masukkan password untuk mengunggah file Excel ke Cust Detail Inquiry.',
      () => {
        const inp = document.getElementById('dbUploadExcelInput');
        if (inp) inp.click();
      }
    );
  };

  // =========================================================================
  // HELPER GLOBAL (KOMPATIBILITAS DENGAN MODUL LAIN)
  // =========================================================================
  window.getActiveDbHeaders = function () {
    return CUST_DETAIL_HEADERS;
  };

  window.getColIdxByName = function (headers, colName) {
    const target = String(colName || '').trim().toUpperCase();
    return (headers || []).findIndex(h => String(h || '').trim().toUpperCase() === target);
  };

  window.getDbCellValue = function (o, colName, cIdx) {
    if (!o || typeof o !== 'object') return '';
    const mappedKey = HEADER_TO_KEY[colName];
    if (mappedKey && o[mappedKey] !== undefined && o[mappedKey] !== null) {
      return String(o[mappedKey]);
    }
    if (o[colName] !== undefined && o[colName] !== null) {
      return String(o[colName]);
    }
    const raw = Array.isArray(o.rawRow) ? o.rawRow : [];
    if (cIdx >= 0 && raw[cIdx] !== undefined && raw[cIdx] !== null) {
      return String(raw[cIdx]);
    }
    return '';
  };

  window.populateDbSelect = function (selectId, values) {
    const isUpper = /REGION/i.test(selectId);
    const uniqueMap = new Map();
    (values || []).forEach(v => {
      const clean = String(v || '').trim();
      if (!clean || clean === '-' || clean === '0') return;
      const key = clean.toUpperCase();
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, isUpper ? key : clean);
      }
    });

    const entries = [...uniqueMap.entries()]
      .sort((a, b) => a[1].localeCompare(b[1], 'id', { sensitivity: 'base' }))
      .map(([key, label]) => ({ key, label }));

    if (multiFilterOptions[selectId] !== undefined) {
      multiFilterOptions[selectId] = entries;
      const validKeys = new Set(entries.map(e => e.key));
      for (const k of [...multiFilterSelected[selectId]]) {
        if (!validKeys.has(k)) multiFilterSelected[selectId].delete(k);
      }
      updateMultiFilterLabel(selectId);
      const panel = document.getElementById(`${selectId}_panel`);
      if (panel && !panel.classList.contains('hidden')) {
        window.renderCustDetailMultiOptions(selectId);
      }
      return;
    }

    const sel = document.getElementById(selectId);
    if (!sel) return;
    const currentVal = (sel.value || 'ALL').toUpperCase();
    sel.innerHTML = '<option value="ALL">ALL</option>' +
      entries.map(e => `<option value="${esc(e.key)}">${esc(e.label)}</option>`).join('');
    if (entries.some(e => e.key === currentVal)) sel.value = currentVal;
  };

  // =========================================================================
  // INJECT UI #tab-database
  // =========================================================================
  function injectCustDetailSection() {
    if (document.getElementById('tab-database')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const sec = document.createElement('section');
    sec.id = 'tab-database';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">🗄️ Customer Detail Inquiry (qmaps-server)</span>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" id="dbInquiryBtn" onclick="runCustomerDatabaseInquiry()"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span id="dbInquiryLabel">Inquiry</span>
          </button>
          <input type="file" id="dbUploadExcelInput" accept=".xlsx,.xls,.csv" class="hidden" onchange="handleCustDetailExcelUpload(this)" />
          <button type="button" id="dbUploadBtn" onclick="window.triggerCustDetailUploadWithAuth()"
            class="px-2.5 py-1 bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Upload
          </button>
          <button type="button" onclick="exportCustomerDatabaseCsv()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <div class="bg-[#F1F5F9] border border-slate-300 rounded-xs p-2 grid grid-cols-1 md:grid-cols-4 gap-x-4 gap-y-1.5 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">AMO</label>${buildMultiFilterHtml('dbFilterAmo', 'Cari AMO...')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">REGION</label>${buildMultiFilterHtml('dbFilterRegion', 'Cari Region...')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">CUSTOMER</label>${buildMultiFilterHtml('dbFilterCustId', 'Cari Customer ID...')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">KPP STATUS</label>${buildMultiFilterHtml('dbFilterKpp', 'Cari KPP Status...')}</div>

        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">WS. NAME</label>${buildMultiFilterHtml('dbFilterWh', 'Cari WS. Name...')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">CH</label>${buildMultiFilterHtml('dbFilterChannel', 'Cari CH...')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">COMPANY</label>${buildMultiFilterHtml('dbFilterName', 'Cari Nama Toko...')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">LEADER NAME</label>${buildMultiFilterHtml('dbFilterLeader', 'Cari Leader Name...')}</div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Sales Customer MNT.</span>
          <span id="dbShowingLabel" class="ml-2 font-semibold text-slate-600">(0 / 0 rows loaded)</span>
          <span id="dbL3mBadge" class="ml-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[9.5px] font-bold">Urutan: Downline ↓ • WS Vol L3M ↓ • Non-WS Freq L3M ↓</span>
        </div>
        <div class="flex items-center gap-2 ml-auto">
          <span class="text-[10px] font-semibold text-slate-500">* Klik 1x: Profile • Klik 2x: Edit.</span>
          <span class="text-[10px] font-semibold text-blue-700">※ Data is retrieved upto 10,000 rows.</span>
          <button type="button" id="dbAddInquiryBtn" disabled onclick="loadMoreCustomerDatabase()" class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0">Additional Inquiry</button>
        </div>
      </div>

      <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="dbLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/90 backdrop-blur-[2px] flex-col items-center justify-center gap-2.5 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span id="dbLoadingText" class="text-[11px] font-extrabold text-[#2B547E]">Retrieving Database...</span>
          <div class="w-56 space-y-1 text-center">
            <div class="flex items-center justify-between text-[10px] font-mono font-extrabold">
              <span id="dbLoadingRowCounter" class="text-slate-700">0 / 0 rows</span>
              <span id="dbLoadingPercentText" class="text-[#0284C7]">0%</span>
            </div>
            <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden border border-slate-300/70">
              <div id="dbLoadingProgressBar" class="h-full bg-gradient-to-r from-[#0284C7] to-[#22C55E]" style="width:0%;"></div>
            </div>
          </div>
        </div>
        <div id="dbScrollContainer" onscroll="if(typeof closeCustDetailProfileCard==='function') closeCustDetailProfileCard(); if(typeof renderCustomerDatabaseTable==='function') renderCustomerDatabaseTable();" class="w-full h-full overflow-x-scroll overflow-y-scroll">
          <table id="customerDatabaseTable" class="table-fixed border-collapse text-[10px] whitespace-nowrap">
            <thead id="customerDatabaseTableHead" class="sticky top-0 z-20 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="customerDatabaseTableBody" class="divide-y divide-slate-200 text-slate-700">
              <tr><td class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data dari <b>qmaps-server</b>...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
    mainEl.appendChild(sec);
  }

  // =========================================================================
  // MODAL EDIT CUSTOMER (DOUBLE CLICK BARIS) + SAVE ABU-ABU -> BIRU + LOADING BAR
  // =========================================================================
  function ensureCustEditModal() {
    if (document.getElementById('dbEditModal')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="dbEditModal" class="hidden fixed inset-0 z-[100000] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4 font-sans">
        <div class="relative w-full max-w-4xl max-h-[88vh] flex flex-col rounded-xl bg-white border border-slate-300 shadow-2xl overflow-hidden text-slate-800">
          <div id="dbEditLoadingOverlay" class="hidden absolute inset-0 z-40 bg-white/90 backdrop-blur-[2px] flex-col items-center justify-center gap-3 px-6">
            <div class="w-9 h-9 rounded-full border-4 border-blue-200 border-t-blue-600 animate-spin"></div>
            <div id="dbEditLoadingText" class="text-[11.5px] font-extrabold text-[#2B547E]">Menyimpan perubahan ke qmaps-server...</div>
            <div class="w-64 h-2 bg-slate-200 rounded-full overflow-hidden border border-slate-300/70">
              <div id="dbEditLoadingBar" class="h-full bg-gradient-to-r from-blue-500 to-sky-400 transition-all duration-300" style="width:35%;"></div>
            </div>
          </div>

          <div class="px-4 py-2.5 bg-[#24415E] text-white flex items-center justify-between shrink-0">
            <div class="flex items-center gap-2 font-extrabold text-xs">
              <span>✏️</span>
              <span id="dbEditModalTitle">Edit Customer Detail</span>
            </div>
            <button type="button" onclick="window.closeCustDetailEditModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs flex items-center justify-center cursor-pointer transition-colors">✕</button>
          </div>

          <form id="dbEditForm" onsubmit="window.saveCustDetailEdit(event)" class="flex flex-col flex-1 min-h-0">
            <div id="dbEditFieldsWrap" class="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-3.5 gap-y-2.5 text-[11px]"></div>

            <div class="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <span id="dbEditStatusHint" class="text-[10px] font-semibold text-slate-400">Belum ada perubahan data.</span>
              <div class="flex items-center gap-2">
                <button type="button" id="dbEditCancelBtn" onclick="window.closeCustDetailEditModal()"
                  class="px-3.5 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer transition-colors">
                  Cancel
                </button>
                <button type="submit" id="dbEditSaveBtn" disabled
                  class="px-4 py-1.5 rounded bg-slate-300 text-slate-500 border border-slate-300 font-extrabold text-[11px] cursor-not-allowed transition-colors shadow-xs">
                  Save
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    `);
  }

  function setEditSaveButtonState(hasChanges) {
    editingHasChanges = hasChanges;
    const saveBtn = document.getElementById('dbEditSaveBtn');
    const hint = document.getElementById('dbEditStatusHint');
    if (saveBtn) {
      saveBtn.disabled = !hasChanges;
      if (hasChanges) {
        saveBtn.className = 'px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white border border-blue-700 font-extrabold text-[11px] cursor-pointer transition-colors shadow-xs';
      } else {
        saveBtn.className = 'px-4 py-1.5 rounded bg-slate-300 text-slate-500 border border-slate-300 font-extrabold text-[11px] cursor-not-allowed transition-colors shadow-xs';
      }
    }
    if (hint) {
      hint.textContent = hasChanges ? 'Ada perubahan yang belum disimpan.' : 'Belum ada perubahan data.';
      hint.className = hasChanges
        ? 'text-[10px] font-bold text-blue-600'
        : 'text-[10px] font-semibold text-slate-400';
    }
  }

  function setEditLoading(isLoading, text = '', pct = 0) {
    const overlay = document.getElementById('dbEditLoadingOverlay');
    const label = document.getElementById('dbEditLoadingText');
    const bar = document.getElementById('dbEditLoadingBar');
    const cancelBtn = document.getElementById('dbEditCancelBtn');
    const saveBtn = document.getElementById('dbEditSaveBtn');

    if (overlay) {
      overlay.classList.toggle('hidden', !isLoading);
      overlay.classList.toggle('flex', isLoading);
    }
    if (label && text) label.textContent = text;
    if (bar && pct > 0) bar.style.width = `${Math.min(100, pct)}%`;
    if (cancelBtn) cancelBtn.disabled = isLoading;
    if (saveBtn && isLoading) saveBtn.disabled = true;
  }

  function checkEditFormDirty() {
    const form = document.getElementById('dbEditForm');
    if (!form) return;
    let changed = false;
    form.querySelectorAll('[data-edit-key]').forEach(el => {
      const k = el.getAttribute('data-edit-key');
      const curVal = String(el.value ?? '').trim();
      const origVal = String(editingOriginalData[k] ?? '').trim();
      if (curVal !== origVal) changed = true;
    });
    setEditSaveButtonState(changed);
  }

  window.openCustDetailEditModal = function (filteredIdx) {
    window.closeCustDetailProfileCard();
    const row = dbFilteredRows[filteredIdx];
    if (!row) return;

    ensureCustEditModal();
    editingRowRef = row;
    editingOriginalData = {};

    const titleEl = document.getElementById('dbEditModalTitle');
    if (titleEl) {
      titleEl.textContent = `Edit Customer Detail — ${row.customer || ''} ${row.company ? `(${row.company})` : ''}`;
    }

    const wrap = document.getElementById('dbEditFieldsWrap');
    if (wrap) {
      wrap.innerHTML = CUST_DETAIL_HEADERS.map((h, idx) => {
        const key = HEADER_TO_KEY[h];
        const val = window.getDbCellValue(row, h, idx);
        editingOriginalData[key] = String(val ?? '').trim();
        const isWide = normHeader(h) === 'ADDRESS' || normHeader(h) === 'RTW';
        return `
          <div class="${isWide ? 'sm:col-span-2' : ''}">
            <label class="block text-[10px] font-bold text-slate-600 mb-0.5">${esc(h)}</label>
            <input type="text" data-edit-key="${esc(key)}" value="${esc(val)}"
              class="w-full px-2 py-1 rounded border border-slate-300 bg-white focus:bg-[#FFFBEB] focus:border-blue-500 text-[10.5px] text-slate-800 focus:outline-none transition-colors" />
          </div>
        `;
      }).join('');

      wrap.querySelectorAll('[data-edit-key]').forEach(el => {
        el.addEventListener('input', checkEditFormDirty);
        el.addEventListener('change', checkEditFormDirty);
      });
    }

    setEditLoading(false);
    setEditSaveButtonState(false);

    const modal = document.getElementById('dbEditModal');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
  };

  window.closeCustDetailEditModal = function () {
    editingRowRef = null;
    editingOriginalData = {};
    editingHasChanges = false;
    setEditLoading(false);
    const modal = document.getElementById('dbEditModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  async function executeCustDetailEditSave() {
    if (!editingRowRef || !editingHasChanges) return;

    const rowId = editingRowRef.id;
    if (!rowId) {
      if (typeof showToast === 'function') showToast('ID baris tidak ditemukan. Klik Inquiry ulang.', 'error');
      return;
    }

    const form = document.getElementById('dbEditForm');
    const payload = {};
    form.querySelectorAll('[data-edit-key]').forEach(el => {
      const k = el.getAttribute('data-edit-key');
      payload[k] = String(el.value ?? '').trim();
    });

    setEditLoading(true, 'Menyimpan perubahan ke qmaps-server...', 40);

    try {
      const resp = await fetch(`${API_URL}/${encodeURIComponent(rowId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SYNC_TOKEN}`
        },
        body: JSON.stringify(payload)
      });

      setEditLoading(true, 'Memperbarui tampilan tabel...', 80);

      const res = await resp.json().catch(() => ({}));
      if (!resp.ok || res.success === false) {
        throw new Error(res.message || res.error || `HTTP ${resp.status}`);
      }

      Object.assign(editingRowRef, payload);
      buildDownlineReverseIndex();
      applyMetricsToAllRows();
      window.refreshDbFilterDropdowns();
      window.filterCustomerDatabase(false);

      setEditLoading(true, 'Data berhasil diperbarui!', 100);
      await new Promise(r => setTimeout(r, 250));

      window.closeCustDetailEditModal();
      if (typeof showToast === 'function') {
        showToast(`Data customer ${payload.customer || ''} berhasil diperbarui!`, 'success');
      }
    } catch (err) {
      console.error('[CUST DETAIL EDIT]', err);
      setEditLoading(false);
      setEditSaveButtonState(true);
      if (typeof showToast === 'function') {
        showToast('Gagal menyimpan perubahan: ' + err.message, 'error');
      }
    }
  }

  window.saveCustDetailEdit = function (event) {
    if (event) event.preventDefault();
    if (!editingRowRef || !editingHasChanges) return;

    requestActionPassword(
      'Konfirmasi Password Save',
      'Masukkan password untuk menyimpan perubahan data customer.',
      () => {
        executeCustDetailEditSave();
      }
    );
  };

  // =========================================================================
  // PROGRESS BAR & STATE
  // =========================================================================
  function updateDbLoadingProgress(currentRows, totalRows, statusText = '') {
    const counterEl = document.getElementById('dbLoadingRowCounter');
    const pctEl = document.getElementById('dbLoadingPercentText');
    const barEl = document.getElementById('dbLoadingProgressBar');
    const labelEl = document.getElementById('dbLoadingText');

    const safeTotal = Math.max(1, Number(totalRows) || DB_BATCH_LIMIT);
    const safeCurrent = Math.min(safeTotal, Math.max(0, Number(currentRows) || 0));
    const pct = Math.min(100, Math.max(0, Math.round((safeCurrent / safeTotal) * 100)));

    if (labelEl && statusText) labelEl.textContent = statusText;
    if (counterEl) counterEl.textContent = `${safeCurrent.toLocaleString('id-ID')} / ${safeTotal.toLocaleString('id-ID')} rows`;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (barEl) barEl.style.width = `${pct}%`;
  }

  function setDbInquiryState(isSearching) {
    const btn = document.getElementById('dbInquiryBtn');
    const addBtn = document.getElementById('dbAddInquiryBtn');
    const label = document.getElementById('dbInquiryLabel');
    const overlay = document.getElementById('dbLoadingOverlay');

    if (btn) {
      btn.disabled = isSearching;
      btn.classList.toggle('bg-[#DC2626]', isSearching);
      btn.classList.toggle('text-[#FACC15]', isSearching);
      btn.classList.toggle('border-red-800', isSearching);
      btn.classList.toggle('bg-[#4A5568]', !isSearching);
      btn.classList.toggle('hover:bg-slate-700', !isSearching);
      btn.classList.toggle('text-white', !isSearching);
      btn.classList.toggle('border-slate-500', !isSearching);
    }
    if (addBtn && isSearching) addBtn.disabled = true;
    if (label) {
      label.classList.toggle('text-[#FACC15]', isSearching);
      label.classList.toggle('text-white', !isSearching);
    }
    if (overlay) {
      overlay.classList.toggle('hidden', !isSearching);
      overlay.classList.toggle('flex', isSearching);
    }
  }

  function updateDbAddInquiryButtonState() {
    const total = dbFilteredRows.length;
    const loaded = Math.min(total, dbVisibleLimit);
    const showingEl = document.getElementById('dbShowingLabel');
    const addBtn = document.getElementById('dbAddInquiryBtn');

    if (showingEl) {
      showingEl.textContent = `(${loaded.toLocaleString('id-ID')} / ${total.toLocaleString('id-ID')} rows loaded)`;
    }
    if (!addBtn) return;

    if (loaded < total) {
      const nextBatch = Math.min(DB_BATCH_LIMIT, total - loaded);
      addBtn.disabled = false;
      addBtn.textContent = `Additional Inquiry (+${nextBatch.toLocaleString('id-ID')})`;
      addBtn.className = 'px-2.5 py-0.5 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-600 text-[10px] font-bold rounded-xs cursor-pointer transition-colors shrink-0 shadow-2xs';
    } else {
      addBtn.disabled = true;
      addBtn.textContent = 'Additional Inquiry';
      addBtn.className = 'px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0';
    }
  }

  window.loadMoreCustomerDatabase = async function () {
    window.closeCustDetailProfileCard();
    const total = dbFilteredRows.length;
    if (dbVisibleLimit >= total) return;

    const prevLoaded = dbVisibleLimit;
    const targetLimit = Math.min(total, dbVisibleLimit + DB_BATCH_LIMIT);
    const STEP_CHUNK = 2000;

    setDbInquiryState(true);
    updateDbLoadingProgress(prevLoaded, targetLimit, 'Memuat Baris Tambahan...');

    try {
      while (dbVisibleLimit < targetLimit) {
        await new Promise(r => requestAnimationFrame(() => setTimeout(r, 35)));
        dbVisibleLimit = Math.min(targetLimit, dbVisibleLimit + STEP_CHUNK);
        window.renderCustomerDatabaseTable();
        updateDbAddInquiryButtonState();
        updateDbLoadingProgress(dbVisibleLimit, targetLimit, `Menampilkan ${dbVisibleLimit.toLocaleString('id-ID')} rows...`);
      }
      updateDbLoadingProgress(dbVisibleLimit, targetLimit, 'Selesai!');
      await new Promise(r => setTimeout(r, 120));
      if (typeof showToast === 'function') {
        showToast(`Menampilkan ${dbVisibleLimit.toLocaleString('id-ID')} dari ${total.toLocaleString('id-ID')} baris (+${(dbVisibleLimit - prevLoaded).toLocaleString('id-ID')} rows).`, 'info');
      }
    } finally {
      setDbInquiryState(false);
    }
  };

  window.refreshDbFilterDropdowns = function () {
    window.populateDbSelect('dbFilterAmo', dbAllRows.map(o => o.amo));
    window.populateDbSelect('dbFilterWh', dbAllRows.map(o => o.ws_name));
    window.populateDbSelect('dbFilterRegion', dbAllRows.map(o => o.region));
    window.populateDbSelect('dbFilterChannel', dbAllRows.map(o => o.ch));
    window.populateDbSelect('dbFilterCustId', dbAllRows.map(o => o.customer));
    window.populateDbSelect('dbFilterName', dbAllRows.map(o => o.company));
    window.populateDbSelect('dbFilterLeader', dbAllRows.map(o => o.leader_name));
    window.populateDbSelect('dbFilterKpp', dbAllRows.map(o => o.kpp_status));
  };

  window.openCustomerDatabase = function () {
    injectCustDetailSection();
    window.closeCustDetailProfileCard();
    if (typeof window.closeOrgTableModule === 'function') window.closeOrgTableModule();
    if (typeof window.closeOrgChartModule === 'function') window.closeOrgChartModule();

    ['tab-mymenu-viewer', 'tab-salesdetail', 'tab-salesreport', 'tab-depstock', 'tab-distdetail', 'tab-product-mnt'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
    ['utama', 'customer', 'laporan', 'profile'].forEach(t => {
      const el = document.getElementById(`tab-${t}`);
      if (el) el.classList.add('hidden');
    });

    const dbSection = document.getElementById('tab-database');
    if (dbSection) { dbSection.classList.remove('hidden'); dbSection.classList.add('flex'); }

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) breadcrumb.textContent = '[SMSAA002M1] Customers Information MNT. > Customer Detail Inquiry.';

    const totalWidth = 34 + DISPLAY_HEADERS.reduce((sum, h) => sum + getColWidth(h), 0);
    const tbl = document.getElementById('customerDatabaseTable');
    if (tbl) tbl.style.width = `${totalWidth}px`;

    const thead = document.getElementById('customerDatabaseTableHead');
    if (thead) {
      thead.innerHTML = `
        <tr>
          <th style="width:34px;min-width:34px;max-width:34px;" class="border-r border-slate-300 px-1 py-1 text-center text-[9.5px] leading-tight sticky left-0 top-0 z-30 bg-[#CBD5E1]">No</th>
          ${DISPLAY_HEADERS.map(h => {
            const w = getColWidth(h);
            const label = h === 'Freq / Vol' ? 'Freq / Vol\n(Avg L3M)' : h;
            return `<th style="width:${w}px;min-width:${w}px;max-width:${w}px;" class="border-r border-slate-300 px-1 py-1 text-center text-[9.5px] whitespace-normal break-words leading-tight align-middle bg-[#D9E2EC]" title="${esc(label)}">${esc(label).replace(/\n/g, '<br/>')}</th>`;
          }).join('')}
        </tr>
      `;
    }

    dbHasQueried = false;
    dbFilteredRows = [];
    dbVisibleLimit = DB_BATCH_LIMIT;
    setDbInquiryState(false);
    updateDbAddInquiryButtonState();

    const tbody = document.getElementById('customerDatabaseTableBody');
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="${DISPLAY_HEADERS.length + 1}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data dari <b>qmaps-server</b> (atau <b>Upload</b> untuk mengunggah Cust_Detail.xlsx)...</td></tr>`;
    }
  };

  // =========================================================================
  // INQUIRY CEPAT: TAMPILKAN cust_detail DULU, L3M SUMMARY DI BACKGROUND
  // =========================================================================
  window.runCustomerDatabaseInquiry = async function () {
    window.closeCustDetailProfileCard();
    setDbInquiryState(true);
    updateDbLoadingProgress(0, DB_BATCH_LIMIT, 'Menghubungi qmaps-server...');

    try {
      const custResp = await fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' });
      if (!custResp.ok) throw new Error(`HTTP ${custResp.status}`);
      const json = await custResp.json();
      if (!json || json.success === false) {
        throw new Error(json?.message || json?.error || 'Gagal memuat data.');
      }

      dbAllRows = Array.isArray(json.rows) ? json.rows : [];
      buildDownlineReverseIndex();
      applyMetricsToAllRows();
      window.refreshDbFilterDropdowns();

      dbHasQueried = true;
      dbVisibleLimit = DB_BATCH_LIMIT;
      window.filterCustomerDatabase(true);

      const totalCount = dbFilteredRows.length;
      const targetBatch = Math.min(totalCount, DB_BATCH_LIMIT);
      updateDbLoadingProgress(targetBatch, Math.max(1, targetBatch), 'Selesai!');
      await new Promise(r => setTimeout(r, 80));

      if (typeof showToast === 'function') {
        if (totalCount === 0) {
          showToast('Data cust_detail di qmaps-server masih kosong. Klik "Upload" untuk mengunggah Cust_Detail.xlsx.', 'info');
        } else {
          showToast(`Total ${totalCount.toLocaleString('id-ID')} baris berhasil ditampilkan.`, 'success');
        }
      }

      updateL3mBadge();
      loadSalesDetailStatsBackground();
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal memuat Customer Detail Inquiry: ' + err.message, 'error');
    } finally {
      setDbInquiryState(false);
    }
  };

  // =========================================================================
  // UPLOAD EXCEL (Cust_Detail.xlsx) LANGSUNG KE qmaps-server (/api/sync/cust_detail)
  // =========================================================================
  async function ensureXlsxLoaded() {
    if (typeof XLSX !== 'undefined') return true;
    if (typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }
    return typeof XLSX !== 'undefined';
  }

  window.handleCustDetailExcelUpload = async function (inputEl) {
    const file = inputEl?.files?.[0];
    if (!file) return;
    inputEl.value = '';

    setDbInquiryState(true);
    updateDbLoadingProgress(0, 100, `Membaca file ${file.name}...`);

    try {
      const okXlsx = await ensureXlsxLoaded();
      if (!okXlsx) throw new Error('Library SheetJS (XLSX) belum tersedia.');

      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheetName = wb.SheetNames[0];
      const ws = wb.Sheets[sheetName];
      const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '', raw: false });

      if (!rawRows.length) {
        throw new Error('File Excel kosong atau tidak memiliki baris data.');
      }

      const CHUNK_SIZE = 500;
      const total = rawRows.length;
      let sent = 0;

      for (let i = 0; i < total; i += CHUNK_SIZE) {
        const chunk = rawRows.slice(i, i + CHUNK_SIZE);
        const resp = await fetch(SYNC_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${SYNC_TOKEN}`
          },
          body: JSON.stringify({
            replace_all: i === 0,
            rows: chunk
          })
        });
        const res = await resp.json().catch(() => ({}));
        if (!resp.ok || res.success === false) {
          throw new Error(res.message || res.error || `HTTP ${resp.status}`);
        }
        sent += chunk.length;
        updateDbLoadingProgress(sent, total, `Mengunggah ke qmaps-server (${sent.toLocaleString('id-ID')}/${total.toLocaleString('id-ID')})...`);
      }

      if (typeof showToast === 'function') {
        showToast(`Berhasil mengunggah ${sent.toLocaleString('id-ID')} baris dari ${file.name} ke qmaps-server!`, 'success');
      }
      await window.runCustomerDatabaseInquiry();
    } catch (err) {
      console.error('[CUST DETAIL UPLOAD]', err);
      if (typeof showToast === 'function') showToast('Gagal upload Excel: ' + err.message, 'error');
    } finally {
      setDbInquiryState(false);
    }
  };

  // =========================================================================
  // FILTER MULTI-CHECKLIST, SORTING & VIRTUAL SCROLL RENDER
  // =========================================================================
  window.filterCustomerDatabase = function (resetPage = false) {
    if (!dbHasQueried) return;
    window.closeCustDetailProfileCard();
    if (resetPage) dbVisibleLimit = DB_BATCH_LIMIT;

    const sAmo = multiFilterSelected['dbFilterAmo'];
    const sWh = multiFilterSelected['dbFilterWh'];
    const sReg = multiFilterSelected['dbFilterRegion'];
    const sChn = multiFilterSelected['dbFilterChannel'];
    const sCust = multiFilterSelected['dbFilterCustId'];
    const sComp = multiFilterSelected['dbFilterName'];
    const sKpp = multiFilterSelected['dbFilterKpp'];
    const sLeader = multiFilterSelected['dbFilterLeader'];

    dbFilteredRows = dbAllRows.filter(o => {
      const vAmo = String(o.amo || '').trim().toUpperCase();
      const vWh = String(o.ws_name || '').trim().toUpperCase();
      const vReg = String(o.region || '').trim().toUpperCase();
      const vChn = String(o.ch || '').trim().toUpperCase();
      const vCust = String(o.customer || '').trim().toUpperCase();
      const vComp = String(o.company || '').trim().toUpperCase();
      const vKpp = String(o.kpp_status || '').trim().toUpperCase();
      const vLeader = String(o.leader_name || '').trim().toUpperCase();

      if (sAmo.size > 0 && !sAmo.has(vAmo)) return false;
      if (sWh.size > 0 && !sWh.has(vWh)) return false;
      if (sReg.size > 0 && !sReg.has(vReg)) return false;
      if (sChn.size > 0 && !sChn.has(vChn)) return false;
      if (sCust.size > 0 && !sCust.has(vCust)) return false;
      if (sComp.size > 0 && !sComp.has(vComp)) return false;
      if (sKpp.size > 0 && !sKpp.has(vKpp)) return false;
      if (sLeader.size > 0 && !sLeader.has(vLeader)) return false;
      return true;
    });

    sortCustomerRows(dbFilteredRows);

    if (resetPage) {
      const sb = document.getElementById('dbScrollContainer');
      if (sb) sb.scrollTop = 0;
    }

    updateDbAddInquiryButtonState();
    window.renderCustomerDatabaseTable();
  };

  window.renderCustomerDatabaseTable = function () {
    const tbody = document.getElementById('customerDatabaseTableBody');
    const scrollBox = document.getElementById('dbScrollContainer');
    if (!tbody) return;

    const colCount = DISPLAY_HEADERS.length + 1;
    const pageItems = dbFilteredRows.slice(0, dbVisibleLimit);
    const total = pageItems.length;

    updateDbAddInquiryButtonState();

    if (total === 0) {
      tbody.innerHTML = `<tr><td colspan="${colCount}" class="py-8 text-center text-slate-400">Tidak ada data customer yang cocok dengan filter.</td></tr>`;
      return;
    }

    const scrollTop = scrollBox ? scrollBox.scrollTop : 0;
    const viewHeight = scrollBox ? (scrollBox.clientHeight || 440) : 440;
    const buffer = 10;

    const firstVisible = Math.max(0, Math.floor(scrollTop / DB_ROW_HEIGHT) - buffer);
    const visibleCount = Math.ceil(viewHeight / DB_ROW_HEIGHT) + (buffer * 2);
    const lastVisible = Math.min(total, firstVisible + visibleCount);

    const topPad = firstVisible * DB_ROW_HEIGHT;
    const bottomPad = Math.max(0, (total - lastVisible) * DB_ROW_HEIGHT);

    let html = '';
    if (topPad > 0) html += `<tr style="height:${topPad}px;"><td colspan="${colCount}" style="padding:0;border:0;"></td></tr>`;

    for (let i = firstVisible; i < lastVisible; i++) {
      const o = pageItems[i];
      const rowTitle = `${String(o.company || o.customer || 'Customer').trim()}`;
      let cells = '';
      for (let cIdx = 0; cIdx < DISPLAY_HEADERS.length; cIdx++) {
        const h = DISPLAY_HEADERS[cIdx];
        const w = getColWidth(h);

        if (h === 'Loc') {
          const ll = String(o.latlong || '').trim();
          const hasMaps = Boolean(buildMapsEmbedUrl(ll));
          const locContent = hasMaps
            ? `<button type="button" data-latlong="${esc(ll)}" data-map-title="${esc(rowTitle)}"
                onclick="window.openCustDetailMapModal(this.dataset.latlong, this.dataset.mapTitle, event)"
                ondblclick="event.stopPropagation()"
                title="Lihat peta lokasi (${esc(ll)})"
                class="inline-flex items-center justify-center w-5 h-5 rounded-xs hover:scale-110 transition-transform cursor-pointer">
                ${get3dLocationIconSvg('w-4.5 h-4.5', 'tbl')}
              </button>`
            : `<span class="text-slate-300 text-[9px]">-</span>`;
          cells += `<td style="width:${w}px;min-width:${w}px;max-width:${w}px;" class="border-r border-slate-200 px-0.5 py-0.5 text-center">${locContent}</td>`;
          continue;
        }

        if (h === 'Downline') {
          const dlCount = o.__downlineCount || 0;
          const content = dlCount > 0
            ? `<button type="button" onclick="window.openCustDetailDownlineModal(${i}, 'split', event)" ondblclick="event.stopPropagation()"
                title="Buka Network Topology & Geospatial Graph"
                class="px-1.5 py-0.5 rounded bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-900 font-extrabold text-[9.5px] cursor-pointer transition-colors leading-none">
                ${dlCount}
              </button>`
            : `<span class="text-slate-300 text-[9.5px]">0</span>`;
          cells += `<td style="width:${w}px;min-width:${w}px;max-width:${w}px;" class="border-r border-slate-200 px-1 py-0.5 text-center">${content}</td>`;
          continue;
        }

        if (h === 'Freq / Vol') {
          const fAvg = o.__avgFreqL3m || 0;
          const vAvg = o.__avgVolL3m || 0;
          const label = (fAvg > 0 || vAvg > 0)
            ? `${formatFreqNum(fAvg)} / ${formatVolNum(vAvg)}`
            : '-';
          const tip = `Avg/Bln L3M — Freq: ${formatFreqNum(fAvg)} (${o.__totalDatesL3m || 0} tgl) | Bio Vol: ${formatVolNum(vAvg)} (${formatVolNum(o.__totalVolL3m || 0)} total)`;
          cells += `<td style="width:${w}px;min-width:${w}px;max-width:${w}px;" class="border-r border-slate-200 px-1.5 py-0.5 text-center font-mono font-bold ${(fAvg > 0 || vAvg > 0) ? 'text-indigo-700' : 'text-slate-300'} truncate" title="${esc(tip)}">${esc(label)}</td>`;
          continue;
        }

        const val = window.getDbCellValue(o, h, CUST_DETAIL_HEADERS.indexOf(h));
        const isUrl = /^https?:\/\//i.test(val.trim());

        let content;
        if (isUrl) {
          const cleanUrl = cleanImageUrl(val);
          const mediaTitle = `${h} — ${rowTitle}`;
          content = `<button type="button" data-img-url="${esc(cleanUrl)}" data-img-title="${esc(mediaTitle)}"
            onclick="window.openCustDetailImageModal(this.dataset.imgUrl, this.dataset.imgTitle, event)"
            ondblclick="event.stopPropagation()"
            class="text-blue-600 underline cursor-pointer hover:text-blue-800">Lihat</button>`;
        } else {
          content = esc(val || '-');
        }

        cells += `<td style="width:${w}px;min-width:${w}px;max-width:${w}px;" class="border-r border-slate-200 px-1.5 py-0.5 truncate" title="${esc(val || '-')}">${content}</td>`;
      }
      const isActive = activeProfileIdx === i;
      html += `
        <tr style="height:${DB_ROW_HEIGHT}px;" ${isActive ? 'data-db-active="1"' : ''}
          onclick="window.showCustDetailProfileCard(${i}, event)"
          ondblclick="window.openCustDetailEditModal(${i})"
          title="Klik 1x: lihat Profile • Klik 2x: edit data"
          class="${isActive ? 'bg-[#DBEAFE]' : 'hover:bg-[#EBF4FF]'} cursor-pointer select-none">
          <td style="width:34px;min-width:34px;max-width:34px;" class="border-r border-slate-200 px-1 py-0.5 text-center sticky left-0 z-10 bg-[#F1F5F9] font-bold text-slate-600">${i + 1}</td>
          ${cells}
        </tr>
      `;
    }

    if (bottomPad > 0) html += `<tr style="height:${bottomPad}px;"><td colspan="${colCount}" style="padding:0;border:0;"></td></tr>`;
    tbody.innerHTML = html;
  };

  // =========================================================================
  // EXPORT EXCEL
  // =========================================================================
  window.exportCustomerDatabaseCsv = async function () {
    if (!dbFilteredRows || !dbFilteredRows.length) {
      if (typeof showToast === 'function') showToast('Tidak ada data untuk di-download. Klik Inquiry terlebih dahulu.', 'warning');
      return;
    }
    const countEl = document.getElementById('dbExcelConfirmCount');
    if (countEl) {
      countEl.textContent = `Total data yang akan di-download: ${dbFilteredRows.length} entries`;
      document.getElementById('dbExcelConfirmModal')?.classList.remove('hidden');
      return;
    }
    await window.confirmDbExcelDownload();
  };

  window.closeDbExcelConfirm = function () {
    document.getElementById('dbExcelConfirmModal')?.classList.add('hidden');
  };

  window.confirmDbExcelDownload = async function () {
    window.closeDbExcelConfirm();
    if (!dbFilteredRows.length) return;
    const okXlsx = await ensureXlsxLoaded();
    if (!okXlsx) return;

    const headers = window.getActiveDbHeaders();
    const sheetData = [
      ['No', 'Downline', 'Freq Avg L3M', 'Vol (Bio) Avg L3M', ...headers],
      ...dbFilteredRows.map((o, i) => [
        i + 1,
        o.__downlineCount || 0,
        Math.round(o.__avgFreqL3m || 0),
        Number((o.__avgVolL3m || 0).toFixed(2)),
        ...headers.map((h, cIdx) => window.getDbCellValue(o, h, cIdx))
      ])
    ];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Cust_Detail');
    XLSX.writeFile(wb, `Cust_Detail_${new Date().toISOString().slice(0, 10)}.xlsx`);
    if (typeof showToast === 'function') {
      showToast(`File Excel (${dbFilteredRows.length.toLocaleString('id-ID')} rows) berhasil di-download!`, 'success');
    }
  };

  window.isDbTabActiveAndQueried = function () {
    const dbTab = document.getElementById('tab-database');
    return Boolean(dbTab && !dbTab.classList.contains('hidden') && dbHasQueried);
  };

  window.mountCustDetailInquiryView = async function () {
    injectCustDetailSection();
    window.openCustomerDatabase();
  };
})();