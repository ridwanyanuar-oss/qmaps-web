// =========================================================================
// QMAPS MODULE: CUST DETAIL INQUIRY (#tab-database) — STANDALONE qmaps-server (34 KOLOM)
// File: qmaps/js/cust-detail-inquiry.js
// =========================================================================
(function () {
  if (window.__QMAPS_CUST_INQUIRY_LOADED__) return;
  window.__QMAPS_CUST_INQUIRY_LOADED__ = true;

  const API_URL = '/api/cust_detail', SALES_API_URL = '/api/sales_detail', SALES_L3M_SUMMARY_URL = '/api/sales_detail/l3m_summary';
  const R2_ARCHIVES_URL = '/api/sales_detail/archives', R2_ARCHIVE_ITEM_URL = '/api/sales_detail/archive/';
  const SYNC_URL = '/api/sync/cust_detail', SYNC_TOKEN = 'QMAPS_SYNC_2027', ACTION_PASSWORD = '20210005';
  const DB_BATCH_LIMIT = 10000, DB_ROW_HEIGHT = 23, MAX_VISIBLE_OPTIONS = 150;

  const CUST_DETAIL_HEADERS = ['Amo','Ws. Name','Region','City','MD Region','MD Area','Customer','Company','Repre.','MDM BP No.','Address','Phone','Ch','Cycle','Kpp Status','Package','Prov','Kab','Kec','Kel','Latlong','Leader Name','SR Nik','SR Name','RTW','Profile','Virtual OTP','Salesman OTP','OTP Status','Ktp','Nik Ktp','Trigger_WA','OTP_Kirim','OTP_Balasan'];
  const normHeader = h => String(h || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const DISPLAY_HEADERS = ['Loc','Downline','Freq / Vol',...CUST_DETAIL_HEADERS.filter(h => normHeader(h) !== 'LATLONG')];
  const HEADER_TO_KEY = { 'Amo':'amo','Ws. Name':'ws_name','Region':'region','City':'city','MD Region':'md_region','MD Area':'md_area','Customer':'customer','Company':'company','Repre.':'repre','MDM BP No.':'mdm_bp_no','Address':'address','Phone':'phone','Ch':'ch','Cycle':'cycle','Kpp Status':'kpp_status','Package':'package','Prov':'prov','Kab':'kab','Kec':'kec','Kel':'kel','Latlong':'latlong','Leader Name':'leader_name','SR Nik':'sr_nik','SR Name':'sr_name','RTW':'rtw','Profile':'profile','Virtual OTP':'virtual_otp','Salesman OTP':'salesman_otp','OTP Status':'otp_status','Ktp':'ktp','Nik Ktp':'nik_ktp','Trigger_WA':'trigger_wa','OTP_Kirim':'otp_kirim','OTP_Balasan':'otp_balasan' };
  const MULTI_FILTER_IDS = ['dbFilterAmo','dbFilterWh','dbFilterRegion','dbFilterChannel','dbFilterCustId','dbFilterName','dbFilterKpp','dbFilterLeader'];
  const multiFilterOptions = {}, multiFilterSelected = {};
  MULTI_FILTER_IDS.forEach(id => { multiFilterOptions[id] = []; multiFilterSelected[id] = new Set(); });

  let dbAllRows = [], dbFilteredRows = [], downlineMap = new Map(), salesStatsMap = new Map(), l3mWindowLabel = '', salesStatsLoaded = false, dbHasQueried = false, dbVisibleLimit = DB_BATCH_LIMIT;
  let editingRowRef = null, editingOriginalData = {}, editingHasChanges = false, pwdModalCallback = null, activeProfileIdx = null;
  let downlineLeafletMap = null, downlineMapLayerGroup = null, downlineMarkerMap = new Map(), currentDownlineParent = null, lastDownlineBounds = null, isHierarchySidebarOpen = true;

  const esc = v => String(v ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const getCurrentYmWita = () => { const d = new Date(Date.now() + 8 * 3600 * 1000); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
  const extractCust8 = val => { const s = String(val || '').trim(); if (!s) return ''; const m = s.match(/(?<!\d)(\d{8})(?!\d)/); if (m) return m[1]; const d = s.replace(/\D/g, ''); return d.length >= 5 && d.length <= 8 ? d.padStart(8, '0') : ''; };
  const formatFreqNum = n => { const v = Number(n) || 0; return v <= 0 ? '0' : Math.round(v).toLocaleString('id-ID'); };
  const formatVolNum = n => { const v = Number(n) || 0; return v <= 0 ? '0,00' : v.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  const haversineKm = (a1, o1, a2, o2) => { const R = 6371, r = x => x * Math.PI / 180, da = r(a2 - a1), do1 = r(o2 - o1), a = Math.sin(da / 2) ** 2 + Math.cos(r(a1)) * Math.cos(r(a2)) * Math.sin(do1 / 2) ** 2; return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); };
  const formatDistanceLabel = km => (!Number.isFinite(km) || km < 0) ? 'No GPS' : km < 1 ? `${Math.round(km * 1000).toLocaleString('id-ID')} m` : `${km.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
  const formatAreaKm2 = k => (!Number.isFinite(k) || k <= 0) ? '0 km²' : k < 10 ? `${k.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km²` : `${Math.round(k).toLocaleString('id-ID')} km²`;
  const getInitials = n => { const p = String(n || '').trim().replace(/^\[.*?\]\s*/, '').split(/\s+/).filter(Boolean); return !p.length ? 'CS' : p.length === 1 ? p[0].slice(0, 2).toUpperCase() : (p[0][0] + p[1][0]).toUpperCase(); };
  const isWsChannel = r => { const c = String(r?.ch || '').trim().toUpperCase(); return c === 'WS' || c.includes('WHOLESALE') || /\bWS\b/.test(c); };
  const getColWidth = col => { const k = normHeader(col); return k === 'LOC' ? 36 : k === 'DOWNLINE' ? 64 : k === 'FREQVOL' ? 86 : k === 'ADDRESS' ? 165 : k === 'COMPANY' ? 120 : k === 'RTW' ? 115 : ['WSNAME','LEADERNAME','SRNAME','REPRE'].includes(k) ? 96 : ['PROV','KAB','KEC','KEL'].includes(k) ? 84 : ['PHONE','NIKKTP'].includes(k) ? 88 : k === 'CYCLE' ? 76 : ['CUSTOMER','MDMBPNO'].includes(k) ? 74 : ['PROFILE','KTP'].includes(k) ? 58 : ['REGION','CITY','MDREGION','MDAREA','CH'].includes(k) ? 52 : ['KPPSTATUS','OTPSTATUS','PACKAGE'].includes(k) ? 64 : 72; };

  function ensureEmptyStateStyles() {
    if (document.getElementById('qmaps-db-plane-style')) return;
    const st = document.createElement('style');
    st.id = 'qmaps-db-plane-style';
    st.textContent = `
      .qms-sky-stage { perspective: 700px; }
      @keyframes qmsPlaneFly3D {
        0%, 100% { transform: translate3d(-12px, 4px, 18px) rotateX(10deg) rotateY(-8deg) rotateZ(-4deg); }
        50%      { transform: translate3d(14px, -10px, 34px) rotateX(-6deg) rotateY(10deg) rotateZ(3deg); }
      }
      @keyframes qmsPlaneShadow {
        0%, 100% { transform: scaleX(0.95); opacity: 0.22; }
        50%      { transform: scaleX(0.75); opacity: 0.12; }
      }
      @keyframes qmsCloudDriftBack {
        0%   { transform: translateX(180px); opacity: 0; }
        15%  { opacity: 0.72; }
        85%  { opacity: 0.72; }
        100% { transform: translateX(-180px); opacity: 0; }
      }
      @keyframes qmsCloudDriftFront {
        0%   { transform: translateX(200px); opacity: 0; }
        15%  { opacity: 0.92; }
        85%  { opacity: 0.92; }
        100% { transform: translateX(-200px); opacity: 0; }
      }
      @keyframes qmsContrail {
        0%, 100% { transform: scaleX(0.85); opacity: 0.45; }
        50%      { transform: scaleX(1.15); opacity: 0.85; }
      }
      .qms-plane-3d { animation: qmsPlaneFly3D 4.2s ease-in-out infinite; transform-style: preserve-3d; }
      .qms-plane-shadow { animation: qmsPlaneShadow 4.2s ease-in-out infinite; }
      .qms-cloud-b1 { animation: qmsCloudDriftBack 9s linear infinite; }
      .qms-cloud-b2 { animation: qmsCloudDriftBack 11.5s linear -4.5s infinite; }
      .qms-cloud-f1 { animation: qmsCloudDriftFront 6.8s linear -1.8s infinite; }
      .qms-cloud-f2 { animation: qmsCloudDriftFront 8.2s linear -5.2s infinite; }
      .qms-contrail { animation: qmsContrail 2.1s ease-in-out infinite; transform-origin: right center; }
    `;
    document.head.appendChild(st);
  }

  function buildEmptyStatePlaneHtml() {
    return `
      <div id="dbEmptyStateOverlay" class="absolute inset-x-0 top-[30px] bottom-0 z-10 flex flex-col items-center justify-center bg-gradient-to-b from-sky-50/60 via-white to-slate-50/70 pointer-events-none select-none overflow-hidden px-4">
        <div class="qms-sky-stage relative w-[320px] h-[150px] flex items-center justify-center overflow-hidden">
          <!-- Awan lapisan belakang (jauh) -->
          <svg class="qms-cloud-b1 absolute top-4 left-1/2 -ml-10 w-24 h-12 text-sky-200/80" viewBox="0 0 120 60" fill="currentColor">
            <path d="M25 50h70a16 16 0 0 0 2-32 24 24 0 0 0-46-6 18 18 0 0 0-26 38z"/>
          </svg>
          <svg class="qms-cloud-b2 absolute top-14 left-1/2 -ml-14 w-28 h-14 text-slate-200/85" viewBox="0 0 120 60" fill="currentColor">
            <path d="M22 50h74a15 15 0 0 0 3-30 22 22 0 0 0-42-8 17 17 0 0 0-35 38z"/>
          </svg>

          <!-- Bayangan lembut pesawat -->
          <div class="qms-plane-shadow absolute bottom-6 w-24 h-2.5 rounded-full bg-sky-900/20 blur-[3px]"></div>

          <!-- Pesawat 3D terbang di sela-sela awan -->
          <div class="qms-plane-3d relative z-20 flex items-center">
            <span class="qms-contrail -mr-3 w-14 h-[2px] rounded-full bg-gradient-to-l from-white via-sky-200 to-transparent"></span>
            <svg width="118" height="62" viewBox="0 0 140 72" fill="none" xmlns="http://www.w3.org/2000/svg" class="drop-shadow-[0_10px_10px_rgba(30,58,95,0.22)]">
              <defs>
                <linearGradient id="qmsBodyGrad" x1="18" y1="22" x2="128" y2="44" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stop-color="#FFFFFF"/>
                  <stop offset="55%" stop-color="#E2E8F0"/>
                  <stop offset="100%" stop-color="#94A3B8"/>
                </linearGradient>
                <linearGradient id="qmsWingGrad" x1="46" y1="30" x2="90" y2="62" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stop-color="#0284C7"/>
                  <stop offset="100%" stop-color="#1E3A5F"/>
                </linearGradient>
                <linearGradient id="qmsTailGrad" x1="10" y1="10" x2="36" y2="34" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stop-color="#38BDF8"/>
                  <stop offset="100%" stop-color="#1E3A5F"/>
                </linearGradient>
              </defs>
              <!-- Sayap belakang (jauh) -->
              <path d="M58 31 L76 16 L88 18 L74 31 Z" fill="#0F4C81" opacity="0.85"/>
              <!-- Ekor vertikal -->
              <path d="M18 31 L10 10 L23 11 L37 31 Z" fill="url(#qmsTailGrad)"/>
              <path d="M12 16 L24 17 L28 24 L15 23 Z" fill="#FBBF24" opacity="0.9"/>
              <!-- Badan pesawat -->
              <path d="M18 34 C18 29 24 27 36 27 L102 27 C118 27 130 31 131 35 C131 38 119 42 100 42 L34 42 C23 42 18 39 18 34 Z" fill="url(#qmsBodyGrad)" stroke="#CBD5E1" stroke-width="0.8"/>
              <!-- Garis aksen & jendela -->
              <path d="M30 35.5 L118 35.5" stroke="#0284C7" stroke-width="1.4" opacity="0.85"/>
              <path d="M106 30 L118 31 C122 31.6 124 33 124 34 L106 34 Z" fill="#0F172A" opacity="0.82"/>
              <g fill="#1E3A5F" opacity="0.65">
                <circle cx="48" cy="31.5" r="1.4"/><circle cx="56" cy="31.5" r="1.4"/><circle cx="64" cy="31.5" r="1.4"/>
                <circle cx="72" cy="31.5" r="1.4"/><circle cx="80" cy="31.5" r="1.4"/><circle cx="88" cy="31.5" r="1.4"/>
                <circle cx="96" cy="31.5" r="1.4"/>
              </g>
              <!-- Sayap depan utama (dekat/3D) -->
              <path d="M56 36 L82 36 L58 60 L44 58 Z" fill="url(#qmsWingGrad)"/>
              <path d="M56 36 L82 36 L68 49 L49 47 Z" fill="#38BDF8" opacity="0.35"/>
              <!-- Turbin mesin -->
              <ellipse cx="66" cy="44" rx="8" ry="3.6" fill="#334155"/>
              <ellipse cx="73" cy="44" rx="2.4" ry="3.2" fill="#94A3B8"/>
            </svg>
          </div>

          <!-- Awan lapisan depan (dekat, melintas di depan/bawah pesawat) -->
          <svg class="qms-cloud-f1 absolute bottom-3 left-1/2 -ml-16 w-32 h-14 text-white drop-shadow-[0_2px_4px_rgba(148,163,184,0.35)] z-30" viewBox="0 0 140 60" fill="currentColor">
            <path d="M24 52h92a17 17 0 0 0 4-33 25 25 0 0 0-48-7 20 20 0 0 0-48 40z"/>
          </svg>
          <svg class="qms-cloud-f2 absolute top-20 left-1/2 -ml-8 w-24 h-11 text-white/95 drop-shadow-[0_2px_3px_rgba(148,163,184,0.28)] z-30" viewBox="0 0 120 52" fill="currentColor">
            <path d="M20 44h80a13 13 0 0 0 2-26 20 20 0 0 0-38-5 15 15 0 0 0-44 31z"/>
          </svg>
        </div>

        <div class="mt-1 text-center space-y-1">
          <div class="text-[12px] font-semibold text-slate-600">
            Klik tombol <b class="text-[#2B547E]">Inquiry</b> untuk menampilkan data dari <b class="text-[#2B547E]">qmaps-server</b>...
          </div>
          <div class="text-[10px] text-slate-400">
            Atau klik <b>Upload</b> untuk mengunggah Cust_Detail.xlsx
          </div>
        </div>
      </div>
    `;
  }

  const toggleEmptyState = show => {
    const ov = document.getElementById('dbEmptyStateOverlay');
    if (ov) ov.classList.toggle('hidden', !show);
  };

  function buildCurvedLatLngs(p1, p2, cv = 0.22, seg = 16) {
    const dl = p2.lat - p1.lat, dg = p2.lng - p1.lng; if (Math.hypot(dl, dg) < 0.0001) return [[p1.lat, p1.lng], [p2.lat, p2.lng]];
    const sign = (Math.round((p2.lat + p2.lng) * 10000) % 2) === 0 ? 1 : -1, cl = (p1.lat + p2.lat) / 2 - dg * cv * sign, cg = (p1.lng + p2.lng) / 2 + dl * cv * sign, pts = [];
    for (let i = 0; i <= seg; i++) { const t = i / seg, o = 1 - t; pts.push([o * o * p1.lat + 2 * o * t * cl + t * t * p2.lat, o * o * p1.lng + 2 * o * t * cg + t * t * p2.lng]); }
    return pts;
  }

  function extractRtwParentCodes(rtw, self8 = '') {
    const raw = String(rtw || '').trim(); if (!raw || raw === '-' || raw === '0' || /^null|none|nan$/i.test(raw)) return [];
    const seen = new Set(), out = []; (raw.match(/(?<!\d)\d{8}(?!\d)/g) || []).forEach(c => { if (c !== self8 && !seen.has(c)) { seen.add(c); out.push(c); } });
    return out;
  }
  function buildDownlineReverseIndex() {
    downlineMap = new Map();
    dbAllRows.forEach(r => { r.__cust8 = extractCust8(r.customer); extractRtwParentCodes(r.rtw, r.__cust8).forEach(p => { if (!downlineMap.has(p)) downlineMap.set(p, []); downlineMap.get(p).push(r); }); });
  }
  const getRowDownlines = r => (!r ? [] : downlineMap.get(r.__cust8 || extractCust8(r.customer)) || []);
  const getCustomerSalesStats = r => { if (!r) return { avgFreqL3m: 0, avgVolL3m: 0, totalDatesL3m: 0, totalVolL3m: 0 }; const c8 = r.__cust8 || extractCust8(r.customer); return (c8 && salesStatsMap.get(c8)) || (extractCust8(r.mdm_bp_no) && salesStatsMap.get(extractCust8(r.mdm_bp_no))) || { avgFreqL3m: 0, avgVolL3m: 0, totalDatesL3m: 0, totalVolL3m: 0 }; };

  function parseNumeric(val) {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    const c = String(val || '').trim().replace(/[^0-9.,-]/g, ''); if (!c) return 0;
    const n = parseFloat(c.includes(',') && c.includes('.') ? (c.lastIndexOf(',') > c.lastIndexOf('.') ? c.replace(/\./g, '').replace(',', '.') : c.replace(/,/g, '')) : c.split('.').length > 2 ? c.replace(/\./g, '') : c.replace(/,/g, ''));
    return Number.isFinite(n) ? n : 0;
  }
  function normalizeDateYmd(val) {
    if (!val) return ''; if (val instanceof Date && !isNaN(val.getTime())) return `${val.getFullYear()}-${String(val.getMonth() + 1).padStart(2, '0')}-${String(val.getDate()).padStart(2, '0')}`;
    const f = String(val).trim().split(/[ T]/)[0]; let m = f.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = f.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    const p = Date.parse(val); if (!isNaN(p)) { const dt = new Date(p); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`; }
    return '';
  }

  function indexL3mSummaryRows(rows, label = '') {
    salesStatsMap = new Map(); l3mWindowLabel = label || '';
    (rows || []).forEach(r => {
      const c8 = extractCust8(r?.customer_code ?? r?.customer ?? r?.cust_code ?? ''); if (!c8) return;
      const d = Number(r.total_dates_l3m ?? r.freq ?? 0) || 0, v = Number(r.total_vol_l3m ?? r.vol ?? 0) || 0;
      const ex = salesStatsMap.get(c8);
      if (!ex) salesStatsMap.set(c8, { totalDatesL3m: d, totalVolL3m: v, avgFreqL3m: d / 3, avgVolL3m: v / 3 });
      else { ex.totalDatesL3m += d; ex.totalVolL3m += v; ex.avgFreqL3m = ex.totalDatesL3m / 3; ex.avgVolL3m = ex.totalVolL3m / 3; }
    });
    salesStatsLoaded = true; return salesStatsMap.size > 0;
  }

  async function loadStickMap() {
    const map = {}, ingest = raw => {
      const arr = Array.isArray(raw) ? raw : (raw?.rows || raw?.data || raw?.records || raw?.items || null);
      if (Array.isArray(arr)) arr.forEach(p => { const k = String(p?.['Prod. Code'] || p?.prod_code || '').trim().toUpperCase(); if (k) map[k] = Number(String(p?.['Stick'] ?? p?.stick ?? p?.sticks ?? '0').replace(/,/g, '').trim()) || 0; });
      else if (raw && typeof raw === 'object') Object.entries(raw).forEach(([k, m]) => { if (m && typeof m === 'object' && !Array.isArray(m)) map[k.toUpperCase()] = Number(String(m.sticks ?? m['Stick'] ?? m.stick ?? '0').replace(/,/g, '').trim()) || 0; });
    };
    try { const r = await fetch('/api/product_detail'); if (r.ok) ingest(await r.json()); } catch (_) {}
    if (!Object.keys(map).length) try { const f = await fetch('/data/mapping-brand.json'); if (f.ok) ingest(await f.json()); } catch (_) {}
    return map;
  }

  async function computeL3mFromR2() {
    const curYm = getCurrentYmWita(), arRes = await fetch(R2_ARCHIVES_URL);
    if (!arRes.ok) return false;
    const files = (await arRes.json())?.files || [];
    const closed = files.map(f => String(f.ym || '').trim()).filter(ym => /^\d{4}-\d{2}$/.test(ym) && ym < curYm).sort();
    if (!closed.length) return false;
    const l3mMonths = closed.slice(-3);
    const stickMap = await loadStickMap();
    const tmp = new Map();
    const payloads = await Promise.all(l3mMonths.map(async ym => {
      try { const r = await fetch(`${R2_ARCHIVE_ITEM_URL}${encodeURIComponent(ym)}`); if (!r.ok) return []; const j = await r.json(); return Array.isArray(j?.rows) ? j.rows : (Array.isArray(j) ? j : []); } catch (_) { return []; }
    }));
    payloads.forEach(rows => rows.forEach(r => {
      const c8 = extractCust8(r.customer_code ?? r['Customer Code'] ?? ''); if (!c8) return;
      let e = tmp.get(c8); if (!e) { e = { dates: new Set(), vol: 0 }; tmp.set(c8, e); }
      const ymd = normalizeDateYmd(r.sales_date ?? r['Sales Date'] ?? ''); if (ymd) e.dates.add(ymd);
      const qty = parseNumeric(r.sales_qty ?? r['Sales Qty.'] ?? 0);
      const bio = r.BIO !== undefined ? parseNumeric(r.BIO) : r.Bio !== undefined ? parseNumeric(r.Bio) : ((qty * (stickMap[String(r.prod_code ?? r['Prod. Code'] ?? '').trim().toUpperCase()] || 0)) / 10000);
      e.vol += bio;
    }));
    if (!tmp.size) return false;
    salesStatsMap = new Map();
    tmp.forEach((v, c8) => salesStatsMap.set(c8, { totalDatesL3m: v.dates.size, totalVolL3m: v.vol, avgFreqL3m: v.dates.size / l3mMonths.length, avgVolL3m: v.vol / l3mMonths.length }));
    l3mWindowLabel = `${l3mMonths[0]} s/d ${l3mMonths[l3mMonths.length - 1]}`;
    salesStatsLoaded = true;
    return true;
  }

  function applyMetricsToAllRows() {
    dbAllRows.forEach(r => {
      const st = getCustomerSalesStats(r);
      r.__downlineCount = getRowDownlines(r).length;
      r.__avgFreqL3m = st.avgFreqL3m || 0; r.__avgVolL3m = st.avgVolL3m || 0;
      r.__totalDatesL3m = st.totalDatesL3m || 0; r.__totalVolL3m = st.totalVolL3m || 0;
      r.__isWs = isWsChannel(r);
    });
  }
  function updateL3mBadge() {
    const b = document.getElementById('dbL3mBadge'); if (!b) return;
    b.textContent = l3mWindowLabel ? `L3M: ${l3mWindowLabel} • Downline ↓ • WS Vol ↓ • Non-WS Freq ↓` : (salesStatsLoaded && !salesStatsMap.size ? 'L3M F/V belum tersedia • Downline ↓' : 'Urutan: Downline ↓ • Syncing L3M Metrics...');
  }

  async function loadSalesDetailStatsBackground() {
    const curYm = getCurrentYmWita(), done = () => { applyMetricsToAllRows(); updateL3mBadge(); if (dbHasQueried) window.filterCustomerDatabase(false); if (currentDownlineParent) refreshOpenDownlineModal(); };
    try {
      const sumResp = await fetch(`${SALES_L3M_SUMMARY_URL}?_t=${Date.now()}`, { cache: 'no-store' });
      if (sumResp.ok) {
        const sj = await sumResp.json(), sRows = Array.isArray(sj?.rows) ? sj.rows : [], sMonths = Array.isArray(sj?.l3mMonths) ? sj.l3mMonths : [];
        const isClosedValid = sMonths.length > 0 && sMonths.every(m => m < curYm);
        if (sj?.success !== false && sRows.length >= 50 && isClosedValid) { indexL3mSummaryRows(sRows, sj.windowLabel || ''); return done(); }
      }
    } catch (_) {}
    try { if (await computeL3mFromR2()) return done(); } catch (_) {}
    try {
      const sumResp = await fetch(`${SALES_L3M_SUMMARY_URL}?_t=${Date.now()}`, { cache: 'no-store' });
      if (sumResp.ok) { const sj = await sumResp.json(); if (sj?.rows?.length) { indexL3mSummaryRows(sj.rows, sj.windowLabel || ''); return done(); } }
    } catch (_) {}
    salesStatsLoaded = true; updateL3mBadge();
  }

  function sortCustomerRows(rows) {
    rows.sort((a, b) => {
      const d = (b.__downlineCount || 0) - (a.__downlineCount || 0); if (d !== 0) return d;
      if (a.__isWs && b.__isWs) { const v = (b.__avgVolL3m || 0) - (a.__avgVolL3m || 0); if (v !== 0) return v; }
      else if (!a.__isWs && !b.__isWs) { const f = (b.__avgFreqL3m || 0) - (a.__avgFreqL3m || 0); if (f !== 0) return f; }
      else { const v = (b.__avgVolL3m || 0) - (a.__avgVolL3m || 0); if (v !== 0) return v; const f = (b.__avgFreqL3m || 0) - (a.__avgFreqL3m || 0); if (f !== 0) return f; }
      return String(a.company || '').localeCompare(String(b.company || ''), 'id');
    });
  }

  const parseLatlongCoords = raw => { const m = String(raw || '').trim().match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/); if (!m) return null; const lat = +m[1], lng = +m[2]; return (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) ? { lat, lng } : null; };
  const buildMapsEmbedUrl = raw => { const c = parseLatlongCoords(raw); return c ? `https://maps.google.com/maps?q=${encodeURIComponent(`${c.lat},${c.lng}`)}&z=16&output=embed` : (/^https?:\/\//i.test(String(raw || '')) && String(raw).includes('output=embed') ? String(raw) : ''); };
  const cleanImageUrl = raw => { const s = String(raw || '').trim(); if (!s || !/^https?:\/\//i.test(s)) return ''; if (/appsheet\.com/i.test(s)) try { const u = new URL(s); u.searchParams.delete('signature'); u.searchParams.delete('appVersion'); return u.toString(); } catch (_) { return s.replace(/[&?](signature|appVersion)=[^&]*/gi, '').replace(/\?&/, '?').replace(/\?$/, ''); } return s; };
  const get3dLocationIconSvg = (sz = 'w-4.5 h-4.5', id = 'tbl') => `<svg class="${sz} drop-shadow-[0_1px_1px_rgba(0,0,0,0.28)]" viewBox="0 0 64 64" fill="none"><defs><linearGradient id="pg_${id}" x1="18" y1="6" x2="46" y2="44" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFF07A"/><stop offset="45%" stop-color="#F6BE23"/><stop offset="100%" stop-color="#B87405"/></linearGradient><radialGradient id="ph_${id}" cx="42%" cy="38%" r="60%"><stop offset="0%" stop-color="#8A6542"/><stop offset="100%" stop-color="#291708"/></radialGradient><linearGradient id="mb_${id}" x1="8" y1="36" x2="56" y2="56" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#A6DA47"/><stop offset="60%" stop-color="#6BB52D"/><stop offset="100%" stop-color="#C89E4A"/></linearGradient></defs><path d="M10 47.5L30.5 59Q32.5 60 34.5 59L54 47.5Q56 46.2 54 44.5L34.5 34Q32.5 33 30.5 34L10 44.5Q8 46.2 10 47.5Z" fill="#9CA3AF" stroke="#6B7280" stroke-width="1.5"/><path d="M11 45.2L30.5 55.8Q32 56.6 33.5 55.8L53 45.2Q54.5 44.2 53 43.2L33.5 32.8Q32 32 30.5 32.8L11 43.2Q9.5 44.2 11 45.2Z" fill="url(#mb_${id})" stroke="#E5E7EB" stroke-width="1.8"/><path d="M32 45C32 45 19 31.8 19 20.5C19 13 24.8 7 32 7C39.2 7 45 13 45 20.5C45 31.8 32 45 32 45Z" fill="url(#pg_${id})" stroke="#9C6002" stroke-width="1.4"/><circle cx="32" cy="20.5" r="6.8" fill="url(#ph_${id})" stroke="#C78812" stroke-width="1.2"/></svg>`;
  const getPrimaryBeaconDivIcon = () => window.L.divIcon({ className: 'qmaps-beacon-icon', html: `<div style="position:relative;width:36px;height:52px;display:flex;align-items:flex-end;justify-content:center;"><style>@keyframes qmbp{0%{transform:scale(.45);opacity:.9}100%{transform:scale(2.15);opacity:0}}</style><span style="position:absolute;top:2px;left:50%;width:22px;height:22px;margin-left:-11px;border-radius:999px;border:2px solid #F59E0B;animation:qmbp 2s ease-out infinite;"></span><svg width="34" height="50" viewBox="0 0 34 50" fill="none"><path d="M14 14L20 14L24.5 46L9.5 46Z" fill="#1E293B" stroke="#F59E0B" stroke-width="1.4"/><path d="M13 22L21.5 22M12 30L22.5 30M10.8 38L23.5 38" stroke="#FBBF24" stroke-width="1.2"/><circle cx="17" cy="12" r="4.2" fill="#FEF08A" stroke="#D97706" stroke-width="1.8"/><rect x="6" y="45" width="22" height="4" rx="2" fill="#D97706" stroke="#78350F"/></svg></div>`, iconSize: [36, 52], iconAnchor: [18, 49], popupAnchor: [0, -46] });

  function computeNetworkCoverage(rootRow) {
    const rc = parseLatlongCoords(rootRow?.latlong), vis = new Set(); let totalNodes = 0, geolocatedNodes = 0, maxDistKm = 0, sumDistKm = 0;
    const walk = (r, d) => { const k = r.__cust8 || extractCust8(r.customer) || String(r.company || ''); if (vis.has(k) || d > 3) return; vis.add(k); getRowDownlines(r).forEach(ch => { const ck = ch.__cust8 || extractCust8(ch.customer) || String(ch.company || ''); if (vis.has(ck)) return; totalNodes++; const cc = parseLatlongCoords(ch.latlong); if (rc && cc) { geolocatedNodes++; const dk = haversineKm(rc.lat, rc.lng, cc.lat, cc.lng); if (dk > maxDistKm) maxDistKm = dk; sumDistKm += dk; } walk(ch, d + 1); }); };
    walk(rootRow, 0); return { totalNodes, geolocatedNodes, maxDistKm, avgDistKm: geolocatedNodes ? sumDistKm / geolocatedNodes : 0, areaKm2: Math.PI * maxDistKm * maxDistKm };
  }

  function ensureLeafletLoaded() {
    if (typeof window.L !== 'undefined' && typeof window.L.map === 'function') return Promise.resolve(true);
    if (!document.getElementById('qmaps-leaflet-css')) { const l = document.createElement('link'); l.id = 'qmaps-leaflet-css'; l.rel = 'stylesheet'; l.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(l); }
    return new Promise(res => {
      if (document.getElementById('qmaps-leaflet-js')) { const t = setInterval(() => { if (typeof window.L !== 'undefined') { clearInterval(t); res(true); } }, 60); setTimeout(() => { clearInterval(t); res(typeof window.L !== 'undefined'); }, 5000); return; }
      const s = document.createElement('script'); s.id = 'qmaps-leaflet-js'; s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s);
    });
  }

  function ensureDownlineModal() {
    if (document.getElementById('dbDownlineModal')) return;
    document.body.insertAdjacentHTML('beforeend', `<div id="dbDownlineModal" class="hidden fixed inset-0 z-[100025] bg-slate-950 font-sans"><div class="w-screen h-screen flex flex-col bg-white overflow-hidden text-slate-800">
      <div class="px-4 py-2 bg-gradient-to-r from-[#0F172A] via-[#1E3A5F] to-[#0F172A] text-white flex items-center justify-between gap-3 shrink-0 border-b border-slate-700">
        <div class="flex items-center gap-2.5 min-w-0">
          <button type="button" onclick="window.toggleHierarchySidebar()" class="px-2 py-1 rounded bg-white/10 hover:bg-white/20 border border-white/20 text-[10px] font-bold text-sky-100 flex items-center gap-1 cursor-pointer shrink-0"><span>◫</span><span id="dbDlSidebarToggleLabel">Hide Tree</span></button>
          <div class="min-w-0"><div id="dbDownlineModalTitle" class="font-extrabold text-[12px] truncate">Network Topology & Geospatial Graph</div><div id="dbDownlineModalSub" class="text-[9.5px] text-sky-200/90 font-mono truncate"></div></div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span id="dbDlCoveragePill" class="hidden sm:inline-flex px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-mono font-bold"></span>
          <span id="dbDlSummaryBadge" class="hidden lg:inline-flex px-2.5 py-1 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-100 text-[10px] font-mono font-bold"></span>
          <span id="dbDlL3mPill" class="hidden xl:inline-flex px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-mono font-bold"></span>
          <button type="button" onclick="window.closeCustDetailDownlineModal()" class="w-7 h-7 rounded-md bg-white/10 hover:bg-rose-600 border border-white/20 text-white text-xs cursor-pointer">✕</button>
        </div>
      </div>
      <div class="flex-1 flex min-h-0 overflow-hidden bg-slate-100">
        <aside id="dbDlTreeSidebar" class="w-[340px] lg:w-[380px] xl:w-[410px] max-w-[46vw] shrink-0 h-full flex flex-col bg-slate-50 border-r border-slate-300 shadow-md z-10">
          <div class="px-3 py-2 bg-white border-b border-slate-200 flex items-center justify-between shrink-0"><div class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-amber-500"></span><span class="text-[10.5px] font-extrabold text-[#1E3A5F] uppercase tracking-wider">Hierarchy Tree</span></div><span class="text-[9.5px] text-slate-400 font-semibold">Klik node → fokus peta</span></div>
          <div id="dbDlTreePane" class="flex-1 overflow-y-auto p-2.5 space-y-1.5"></div>
        </aside>
        <section class="flex-1 min-w-0 h-full relative bg-slate-200">
          <div id="dbDlLeafletMap" class="w-full h-full"></div>
          <div class="absolute top-3 left-3 z-[500] px-2.5 py-1 rounded-md bg-slate-900/80 text-white text-[9.5px] font-bold uppercase shadow">Geospatial Network Graph</div>
          <button type="button" onclick="window.fitDownlineMapBounds()" class="absolute top-3 right-3 z-[500] px-2.5 py-1 rounded-md bg-white/95 hover:bg-sky-50 border border-slate-300 shadow text-[10px] font-bold text-slate-700 cursor-pointer">Fit All Nodes</button>
        </section>
      </div>
    </div></div>`);
  }

  window.toggleHierarchySidebar = () => { isHierarchySidebarOpen = !isHierarchySidebarOpen; document.getElementById('dbDlTreeSidebar')?.classList.toggle('hidden', !isHierarchySidebarOpen); const l = document.getElementById('dbDlSidebarToggleLabel'); if (l) l.textContent = isHierarchySidebarOpen ? 'Hide Tree' : 'Show Tree'; setTimeout(() => downlineLeafletMap?.invalidateSize(), 100); };
  window.focusDownlineNodeOnMap = c8 => { const m = downlineLeafletMap && c8 && downlineMarkerMap.get(c8); if (m) { downlineLeafletMap.flyTo(m.getLatLng(), Math.max(downlineLeafletMap.getZoom(), 14), { duration: 0.45 }); m.openPopup(); } };
  window.closeCustDetailDownlineModal = () => { const m = document.getElementById('dbDownlineModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } currentDownlineParent = null; };
  window.fitDownlineMapBounds = () => { if (downlineLeafletMap && lastDownlineBounds?.length) try { downlineLeafletMap.fitBounds(lastDownlineBounds, { padding: [45, 45], maxZoom: 16 }); } catch (_) {} };

  function buildDownlineTreeHtml(row, rc, cov, depth = 0, vis = new Set()) {
    const k = row.__cust8 || extractCust8(row.customer) || String(row.company || ''); if (vis.has(k) || depth > 3) return ''; vis.add(k);
    const ch = getRowDownlines(row), st = getCustomerSalesStats(row), isR = depth === 0, nc = parseLatlongCoords(row.latlong);
    const dBadge = isR ? 'ROOT' : (rc && nc ? formatDistanceLabel(haversineKm(rc.lat, rc.lng, nc.lat, nc.lng)) : 'No GPS');
    const rCov = isR && cov ? `<div class="mt-1.5 grid grid-cols-2 gap-1.5 text-[9px] font-mono"><div class="rounded bg-amber-100/80 border border-amber-300 px-2 py-1 text-amber-900"><div class="text-[8px] font-sans font-bold uppercase text-amber-700">Max Radius</div><div class="font-extrabold">${formatDistanceLabel(cov.maxDistKm)}</div></div><div class="rounded bg-sky-50 border border-sky-200 px-2 py-1 text-sky-900"><div class="text-[8px] font-sans font-bold uppercase text-sky-700">Coverage</div><div class="font-extrabold">${formatAreaKm2(cov.areaKm2)}</div></div></div>` : '';
    let html = `<div class="${isR ? '' : 'ml-3.5 pl-2.5 border-l-2 border-amber-400/70 relative mt-1.5'}">${isR ? '' : '<span class="absolute left-0 top-3.5 w-2.5 h-0.5 bg-amber-400/70"></span>'}
      <div onclick="window.focusDownlineNodeOnMap('${esc(k)}')" class="rounded-lg border ${isR ? 'border-amber-400 bg-amber-50/90' : 'border-slate-200 bg-white hover:border-blue-400 hover:bg-sky-50/50'} px-2.5 py-2 shadow-2xs cursor-pointer">
        <div class="flex items-start justify-between gap-1.5"><div class="min-w-0"><div class="flex items-center gap-1"><span class="px-1.5 py-[1px] rounded text-[8.5px] font-extrabold font-mono ${isR ? 'bg-amber-500 text-white' : 'bg-blue-600 text-white'}">${esc(dBadge)}</span><span class="font-extrabold text-[10.5px] text-slate-800 truncate">${esc(row.company || '-')}</span></div><div class="text-[9.5px] font-mono text-slate-500 mt-0.5 truncate">${esc(row.customer || '-')} • ${esc(row.ch || '-')} • ${esc(row.city || '-')}</div></div><span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[8.5px] font-extrabold shrink-0">${ch.length} N</span></div>${rCov}
        <div class="mt-1.5 flex items-center justify-between gap-1.5 text-[9px] font-mono"><span class="px-1.5 py-[1px] rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold">F/V: ${formatFreqNum(st.avgFreqL3m)} / ${formatVolNum(st.avgVolL3m)}</span><span class="text-slate-400 truncate">${esc(row.phone || '')}</span></div>
      </div>`;
    if (ch.length) { const cap = Math.min(ch.length, 150); for (let i = 0; i < cap; i++) html += buildDownlineTreeHtml(ch[i], rc, null, depth + 1, new Set(vis)); if (ch.length > cap) html += `<div class="ml-3.5 mt-1.5 px-2.5 py-1 rounded bg-slate-100 text-slate-500 text-[9.5px] italic">+${ch.length - cap} node lainnya di peta.</div>`; }
    else if (isR) html += `<div class="mt-2 p-3 rounded-lg border border-dashed border-slate-300 bg-white text-center text-slate-400 text-[10.5px]">Belum ada downline terhubung ke <b>${esc(row.customer || '-')}</b>.</div>`;
    return html + '</div>';
  }

  async function renderDownlineMap(rootRow, cov) {
    const mc = document.getElementById('dbDlLeafletMap'); if (!mc) return;
    if (!(await ensureLeafletLoaded())) { mc.innerHTML = '<div class="w-full h-full flex items-center justify-center text-rose-600 font-bold text-xs p-4">Gagal memuat peta Leaflet.</div>'; return; }
    if (!downlineLeafletMap) { downlineLeafletMap = window.L.map('dbDlLeafletMap', { zoomControl: true }).setView([-2.5, 115.5], 8); window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(downlineLeafletMap); downlineMapLayerGroup = window.L.layerGroup().addTo(downlineLeafletMap); }
    downlineMapLayerGroup.clearLayers(); downlineMarkerMap = new Map(); const bounds = [], rc = parseLatlongCoords(rootRow.latlong);
    if (rc && cov?.maxDistKm > 0) window.L.circle([rc.lat, rc.lng], { radius: cov.maxDistKm * 1000, color: '#D97706', weight: 0.9, dashArray: '4,6', fillColor: '#FBBF24', fillOpacity: 0.05, interactive: false }).addTo(downlineMapLayerGroup);
    const draw = (r, d = 0, vis = new Set()) => {
      const k = r.__cust8 || extractCust8(r.customer) || String(r.company || ''); if (vis.has(k) || d > 3) return; vis.add(k);
      const pc = parseLatlongCoords(r.latlong);
      if (pc) {
        bounds.push([pc.lat, pc.lng]); const st = getCustomerSalesStats(r);
        const mk = d === 0 ? window.L.marker([pc.lat, pc.lng], { icon: getPrimaryBeaconDivIcon(), zIndexOffset: 1000 }) : window.L.circleMarker([pc.lat, pc.lng], { radius: 3.2, fillColor: '#2563EB', color: '#1E3A8A', weight: 1.1, fillOpacity: 0.9 });
        mk.addTo(downlineMapLayerGroup).bindPopup(`<div style="font-size:11px;line-height:1.4;"><b>${d === 0 ? '📡 PRIMARY HUB' : '● DOWNLINE NODE'}</b><br/><b>${esc(r.company || '-')}</b> (${esc(r.customer || '-')})<br/>F/V L3M: <b>${formatFreqNum(st.avgFreqL3m)} / ${formatVolNum(st.avgVolL3m)}</b><br/><span style="color:#64748b;font-size:10px;">${esc(r.address || '')}</span></div>`);
        downlineMarkerMap.set(k, mk);
      }
      getRowDownlines(r).forEach(ch => { const cc = parseLatlongCoords(ch.latlong); if (pc && cc) window.L.polyline(buildCurvedLatLngs(pc, cc, d === 0 ? 0.18 : 0.24, 16), { color: d === 0 ? '#D97706' : '#0284C7', weight: d === 0 ? 0.95 : 0.75, opacity: d === 0 ? 0.65 : 0.55, interactive: false }).addTo(downlineMapLayerGroup); draw(ch, d + 1, new Set(vis)); });
    };
    draw(rootRow, 0, new Set()); lastDownlineBounds = bounds;
    setTimeout(() => { downlineLeafletMap.invalidateSize(); if (bounds.length) downlineLeafletMap.fitBounds(bounds, { padding: [45, 45], maxZoom: 16 }); }, 120);
  }

  function refreshOpenDownlineModal() {
    if (!currentDownlineParent) return; const r = currentDownlineParent, rc = parseLatlongCoords(r.latlong), cov = computeNetworkCoverage(r);
    const ce = document.getElementById('dbDlCoveragePill'), be = document.getElementById('dbDlSummaryBadge'), le = document.getElementById('dbDlL3mPill'), tp = document.getElementById('dbDlTreePane');
    if (ce) ce.textContent = `Coverage: ${formatDistanceLabel(cov.maxDistKm)} • ${formatAreaKm2(cov.areaKm2)}`;
    if (be) be.textContent = `${cov.totalNodes} Nodes • ${cov.geolocatedNodes} GPS`;
    if (le) le.textContent = l3mWindowLabel ? `L3M: ${l3mWindowLabel}` : 'L3M: Syncing...';
    if (tp) tp.innerHTML = buildDownlineTreeHtml(r, rc, cov, 0, new Set()); renderDownlineMap(r, cov);
  }

  window.openCustDetailDownlineModal = (idx, _t = 'split', ev = null) => {
    ev?.preventDefault(); ev?.stopPropagation(); window.closeCustDetailProfileCard();
    const row = dbFilteredRows[idx]; if (!row) return; ensureDownlineModal(); currentDownlineParent = row; isHierarchySidebarOpen = true;
    document.getElementById('dbDlTreeSidebar')?.classList.remove('hidden'); const l = document.getElementById('dbDlSidebarToggleLabel'); if (l) l.textContent = 'Hide Tree';
    const te = document.getElementById('dbDownlineModalTitle'), se = document.getElementById('dbDownlineModalSub'), m = document.getElementById('dbDownlineModal');
    if (te) te.textContent = `Network Topology & Geospatial Graph — ${row.company || '-'} (${row.customer || '-'})`;
    if (se) se.textContent = `${row.ws_name || '-'} • ${row.region || '-'} • Channel: ${row.ch || '-'}`;
    if (m) { m.classList.remove('hidden'); m.classList.add('flex'); } refreshOpenDownlineModal();
  };

  function ensureInAppMediaModal() {
    if (document.getElementById('dbInAppMediaModal')) return;
    document.body.insertAdjacentHTML('beforeend', `<div id="dbInAppMediaModal" onclick="window.closeCustDetailMediaModal()" class="hidden fixed inset-0 z-[100020] bg-slate-950/70 backdrop-blur-[2px] items-center justify-center p-4 font-sans"><div onclick="event.stopPropagation()" class="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-xl bg-white border border-slate-300 shadow-2xl overflow-hidden text-slate-800"><div class="px-4 py-2.5 bg-[#1E3A5F] text-white flex items-center justify-between gap-2 shrink-0"><div class="flex items-center gap-2 min-w-0"><span id="dbMediaModalIcon" class="text-sm shrink-0">🖼️</span><span id="dbMediaModalTitle" class="font-extrabold text-xs truncate">Preview</span></div><button type="button" onclick="window.closeCustDetailMediaModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs cursor-pointer">✕</button></div><div id="dbMediaModalBody" class="flex-1 min-h-[260px] bg-slate-100 flex items-center justify-center overflow-auto p-3"></div><div id="dbMediaModalFooter" class="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[10.5px] text-slate-600 shrink-0"></div></div></div>`);
  }
  window.closeCustDetailMediaModal = () => { const m = document.getElementById('dbInAppMediaModal'), b = document.getElementById('dbMediaModalBody'); if (b) b.innerHTML = ''; if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } };
  window.openCustDetailImageModal = (url, title = 'Foto Customer', ev = null) => {
    ev?.preventDefault(); ev?.stopPropagation(); const c = cleanImageUrl(url); if (!c) return; ensureInAppMediaModal();
    document.getElementById('dbMediaModalIcon').textContent = '🖼️'; document.getElementById('dbMediaModalTitle').textContent = title;
    document.getElementById('dbMediaModalBody').innerHTML = `<img src="${esc(c)}" alt="${esc(title)}" class="max-w-full max-h-[70vh] rounded-lg shadow-md object-contain bg-white" onerror="this.parentElement.innerHTML='<div class=\\'p-6 text-center text-rose-600 font-bold text-xs\\'>Foto tidak dapat dimuat.</div>';" />`;
    document.getElementById('dbMediaModalFooter').innerHTML = `<span class="truncate font-mono text-[9.5px] text-slate-400">${esc(c)}</span><button type="button" onclick="window.closeCustDetailMediaModal()" class="px-3 py-1 rounded bg-[#24415E] text-white font-bold text-[10px] cursor-pointer">Tutup</button>`;
    const m = document.getElementById('dbInAppMediaModal'); m.classList.remove('hidden'); m.classList.add('flex');
  };
  window.openCustDetailMapModal = (ll, title = 'Lokasi Customer', ev = null) => {
    ev?.preventDefault(); ev?.stopPropagation(); const em = buildMapsEmbedUrl(ll); if (!em) return typeof showToast === 'function' && showToast('Koordinat lokasi tidak valid.', 'warning'); ensureInAppMediaModal();
    document.getElementById('dbMediaModalIcon').textContent = '📍'; document.getElementById('dbMediaModalTitle').textContent = title;
    document.getElementById('dbMediaModalBody').innerHTML = `<iframe src="${esc(em)}" class="w-full h-[65vh] min-h-[340px] rounded-lg border border-slate-300 bg-white" loading="lazy" allowfullscreen></iframe>`;
    document.getElementById('dbMediaModalFooter').innerHTML = `<span class="font-mono text-[10px] font-bold text-slate-600">Koordinat: ${esc(ll)}</span><button type="button" onclick="window.closeCustDetailMediaModal()" class="px-3 py-1 rounded bg-[#24415E] text-white font-bold text-[10px] cursor-pointer">Tutup</button>`;
    const m = document.getElementById('dbInAppMediaModal'); m.classList.remove('hidden'); m.classList.add('flex');
  };

  function ensureFloatingProfileCard() { if (!document.getElementById('dbFloatingProfileCard')) document.body.insertAdjacentHTML('beforeend', `<div id="dbFloatingProfileCard" onclick="event.stopPropagation()" ondblclick="event.stopPropagation()" class="hidden fixed z-[99990] w-[335px] max-w-[calc(100vw-20px)] rounded-xl bg-white border border-slate-300 shadow-[0_14px_38px_rgba(15,23,42,0.24)] overflow-hidden font-sans text-slate-800"></div>`); }
  window.closeCustDetailProfileCard = () => { activeProfileIdx = null; document.getElementById('dbFloatingProfileCard')?.classList.add('hidden'); document.querySelectorAll('#customerDatabaseTableBody tr[data-db-active="1"]').forEach(t => { t.removeAttribute('data-db-active'); t.classList.remove('bg-[#DBEAFE]'); }); };
  window.showCustDetailProfileCard = (idx, ev) => {
    ev?.stopPropagation(); const row = dbFilteredRows[idx]; if (!row) return; ensureFloatingProfileCard(); const card = document.getElementById('dbFloatingProfileCard');
    if (activeProfileIdx === idx && !card.classList.contains('hidden')) return window.closeCustDetailProfileCard();
    document.querySelectorAll('#customerDatabaseTableBody tr[data-db-active="1"]').forEach(t => { t.removeAttribute('data-db-active'); t.classList.remove('bg-[#DBEAFE]'); });
    ev?.currentTarget?.setAttribute('data-db-active', '1'); ev?.currentTarget?.classList.add('bg-[#DBEAFE]'); activeProfileIdx = idx;
    const company = String(row.company || '-').trim(), pUrl = cleanImageUrl(row.profile), hasMaps = Boolean(buildMapsEmbedUrl(row.latlong)), dl = row.__downlineCount || 0;
    const av = pUrl ? `<button type="button" data-img-url="${esc(pUrl)}" data-img-title="${esc(company)}" onclick="window.openCustDetailImageModal(this.dataset.imgUrl,this.dataset.imgTitle,event)" class="w-11 h-11 rounded-full overflow-hidden border-2 border-white/80 shrink-0 cursor-pointer"><img src="${esc(pUrl)}" class="w-full h-full object-cover" /></button>` : `<div class="w-11 h-11 rounded-full bg-gradient-to-br from-sky-400 to-blue-700 border-2 border-white/80 flex items-center justify-center text-white font-extrabold text-xs shrink-0">${esc(getInitials(company))}</div>`;
    const locBtn = hasMaps ? `<button type="button" data-latlong="${esc(row.latlong)}" data-map-title="${esc(company)}" onclick="window.openCustDetailMapModal(this.dataset.latlong,this.dataset.mapTitle,event)" class="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-[10px] cursor-pointer">${get3dLocationIconSvg('w-4 h-4','card')}<span>Maps</span></button>` : `<span class="px-2 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-400 text-[10px]">No GPS</span>`;
    card.innerHTML = `<div class="px-3 py-2.5 bg-gradient-to-r from-[#1E3A5F] to-[#2B547E] text-white flex items-center gap-2.5">${av}<div class="min-w-0 flex-1"><div class="font-extrabold text-[11.5px] truncate">${esc(company)}</div><div class="text-[10px] text-sky-100 font-mono">${esc(row.customer || '-')} • ${esc(row.otp_status || '-')}</div></div><button type="button" onclick="window.closeCustDetailProfileCard()" class="w-5 h-5 rounded-full bg-white/15 hover:bg-rose-500 text-white text-[10px] cursor-pointer">✕</button></div>
      <div class="p-3 space-y-2 text-[10.5px]">
        <div class="flex flex-wrap gap-1 text-[9.5px] font-bold"><span class="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">${esc(row.ch || '-')}</span><span class="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">${esc(row.cycle || '-')}</span><span class="px-1.5 py-0.5 rounded bg-orange-50 text-orange-800 border border-orange-300">${dl} Nodes</span></div>
        <div class="grid grid-cols-2 gap-1.5 text-[9.5px]"><div class="rounded bg-indigo-50 border border-indigo-200 px-2 py-1"><div class="text-indigo-700 font-semibold">Avg Freq / Mo (L3M)</div><div class="font-extrabold font-mono text-indigo-900">${formatFreqNum(row.__avgFreqL3m)}x</div></div><div class="rounded bg-emerald-50 border border-emerald-200 px-2 py-1"><div class="text-emerald-700 font-semibold">Avg Bio Vol / Mo (L3M)</div><div class="font-extrabold font-mono text-emerald-900">${formatVolNum(row.__avgVolL3m)}</div></div></div>
        <div class="grid grid-cols-[68px_1fr] gap-y-1 gap-x-2"><span class="text-slate-400 font-semibold">Pemilik</span><span class="font-semibold truncate">${esc(row.repre || '-')}</span><span class="text-slate-400 font-semibold">Telepon</span><span class="font-mono">${esc(row.phone || '-')}</span><span class="text-slate-400 font-semibold">Area</span><span class="truncate">${esc(`${row.ws_name || '-'} • ${row.region || '-'}`)}</span><span class="text-slate-400 font-semibold">Alamat</span><span class="text-slate-600 line-clamp-2">${esc(row.address || '-')}</span></div>
        <div class="pt-2 border-t border-slate-200 flex items-center justify-between gap-1.5"><div class="flex items-center gap-1.5">${locBtn}<button type="button" onclick="window.openCustDetailDownlineModal(${idx},'split',event)" class="px-2 py-1 rounded-md bg-amber-500 hover:bg-amber-600 text-white font-bold text-[10px] cursor-pointer">Topology (${dl})</button></div><button type="button" onclick="window.closeCustDetailProfileCard();window.openCustDetailEditModal(${idx});" class="px-2.5 py-1 rounded-md bg-[#24415E] text-white font-bold text-[10px] cursor-pointer">Edit</button></div>
      </div>`;
    card.classList.remove('hidden');
    const cw = card.offsetWidth || 335, ch = card.offsetHeight || 300;
    card.style.left = `${(ev?.clientX || window.innerWidth / 2) + 14 + cw > window.innerWidth - 12 ? Math.max(12, (ev?.clientX || window.innerWidth) - cw - 14) : (ev?.clientX || window.innerWidth / 2) + 14}px`;
    card.style.top = `${Math.min(Math.max(12, (ev?.clientY || window.innerHeight / 2) + 10), Math.max(12, window.innerHeight - ch - 12))}px`;
  };

  const buildMultiFilterHtml = (id, ph) => `<div class="relative w-full" data-ms-wrap="${id}"><button type="button" id="${id}_btn" onclick="window.toggleCustDetailMultiDropdown('${id}',event)" class="w-full px-1.5 py-0.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-xs text-slate-700 text-left flex items-center justify-between gap-1 cursor-pointer"><span id="${id}_label" class="truncate text-[10.5px]">ALL</span><span class="text-[9px] text-slate-400">▼</span></button><div id="${id}_panel" class="hidden absolute left-0 right-0 top-full mt-0.5 z-40 bg-white border border-slate-300 rounded-xs shadow-lg min-w-[200px]"><div class="p-1.5 border-b border-slate-200 bg-slate-50"><input type="text" id="${id}_search" oninput="window.renderCustDetailMultiOptions('${id}')" placeholder="${esc(ph)}" class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px]" /><div class="flex justify-between mt-1 px-0.5 text-[9.5px] font-bold"><button type="button" onclick="window.setAllCustDetailMultiOptions('${id}',true)" class="text-blue-600 cursor-pointer">Pilih Semua</button><button type="button" onclick="window.setAllCustDetailMultiOptions('${id}',false)" class="text-rose-600 cursor-pointer">Reset (ALL)</button></div></div><div id="${id}_list" class="max-h-48 overflow-y-auto py-1 text-[10px] divide-y divide-slate-100"></div></div></div>`;
  const closeAllMultiDropdowns = (ex = '') => MULTI_FILTER_IDS.forEach(id => { if (id !== ex) document.getElementById(`${id}_panel`)?.classList.add('hidden'); });
  const updateMultiFilterLabel = id => { const el = document.getElementById(`${id}_label`); if (!el) return; const sel = multiFilterSelected[id]; if (!sel?.size) { el.textContent = 'ALL'; el.className = 'truncate text-[10.5px] text-slate-700'; } else if (sel.size === 1) { const k = [...sel][0], f = (multiFilterOptions[id] || []).find(o => o.key === k); el.textContent = f ? f.label : k; el.className = 'truncate text-[10.5px] font-bold text-blue-700'; } else { el.textContent = `${sel.size} dipilih`; el.className = 'truncate text-[10.5px] font-bold text-blue-700'; } };
  window.toggleCustDetailMultiDropdown = (id, ev) => { ev?.stopPropagation(); const p = document.getElementById(`${id}_panel`); if (!p) return; const open = p.classList.contains('hidden'); closeAllMultiDropdowns(id); window.closeCustDetailProfileCard(); p.classList.toggle('hidden', !open); if (open) { window.renderCustDetailMultiOptions(id); setTimeout(() => document.getElementById(`${id}_search`)?.focus(), 30); } };
  window.renderCustDetailMultiOptions = id => {
    const le = document.getElementById(`${id}_list`); if (!le) return; const q = (document.getElementById(`${id}_search`)?.value || '').trim().toUpperCase(), sel = multiFilterSelected[id];
    const fil = (multiFilterOptions[id] || []).filter(o => !q || o.label.toUpperCase().includes(q) || o.key.includes(q));
    if (!fil.length) { le.innerHTML = '<div class="px-2.5 py-2 text-center text-slate-400">Tidak ditemukan</div>'; return; }
    le.innerHTML = fil.slice(0, MAX_VISIBLE_OPTIONS).map(o => `<label class="flex items-center gap-2 px-2 py-1 hover:bg-sky-50 cursor-pointer"><input type="checkbox" ${sel.has(o.key)?'checked':''} data-ms-id="${esc(id)}" data-ms-key="${esc(o.key)}" onchange="window.toggleCustDetailMultiItem(this.dataset.msId,this.dataset.msKey,this.checked)" class="w-3 h-3" /><span class="truncate">${esc(o.label)}</span></label>`).join('') + (fil.length > MAX_VISIBLE_OPTIONS ? `<div class="px-2 py-1 text-center text-[9.5px] text-slate-500 bg-slate-50">${MAX_VISIBLE_OPTIONS}/${fil.length} item</div>` : '');
  };
  window.toggleCustDetailMultiItem = (id, k, c) => { const s = multiFilterSelected[id]; if (s) { c ? s.add(k) : s.delete(k); updateMultiFilterLabel(id); window.filterCustomerDatabase(true); } };
  window.setAllCustDetailMultiOptions = (id, all) => { const s = multiFilterSelected[id]; if (!s) return; if (!all) s.clear(); else { const q = (document.getElementById(`${id}_search`)?.value || '').trim().toUpperCase(); (multiFilterOptions[id] || []).forEach(o => { if (!q || o.label.toUpperCase().includes(q) || o.key.includes(q)) s.add(o.key); }); } updateMultiFilterLabel(id); window.renderCustDetailMultiOptions(id); window.filterCustomerDatabase(true); };
  document.addEventListener('click', e => { if (!e.target.closest('[data-ms-wrap]')) closeAllMultiDropdowns(); if (!e.target.closest('#dbFloatingProfileCard') && !e.target.closest('#customerDatabaseTableBody tr')) window.closeCustDetailProfileCard(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { window.closeCustDetailDownlineModal(); window.closeCustDetailMediaModal(); window.closeCustDetailProfileCard(); closeAllMultiDropdowns(); } });

  function ensurePwdConfirmModal() {
    if (document.getElementById('dbAuthPwdModal')) return;
    document.body.insertAdjacentHTML('beforeend', `<div id="dbAuthPwdModal" class="hidden fixed inset-0 z-[100030] bg-slate-950/65 items-center justify-center p-4 font-sans"><div class="w-full max-w-xs rounded-xl bg-white border border-slate-300 shadow-2xl overflow-hidden text-slate-800"><div class="px-4 py-2.5 bg-[#24415E] text-white flex justify-between"><span class="font-extrabold text-xs" id="dbAuthPwdTitle">🔒 Konfirmasi Password</span><button type="button" onclick="window.closeCustDetailPwdModal()" class="w-5 h-5 rounded bg-white/15 hover:bg-rose-500 text-white text-[10px] cursor-pointer">✕</button></div><form onsubmit="window.submitCustDetailPwdModal(event)" class="p-4 space-y-2.5 text-xs"><p id="dbAuthPwdDesc" class="text-[11px] text-slate-600">Masukkan password otorisasi.</p><input type="password" id="dbAuthPwdInput" placeholder="Masukkan password..." autocomplete="off" class="w-full px-2.5 py-1.5 rounded border border-slate-300 font-mono text-[11.5px]" /><div id="dbAuthPwdError" class="hidden text-[10px] font-bold text-rose-600">Password salah!</div><div class="pt-1.5 flex justify-end gap-2"><button type="button" onclick="window.closeCustDetailPwdModal()" class="px-3 py-1 rounded border bg-slate-100 text-[10.5px] font-bold cursor-pointer">Cancel</button><button type="submit" class="px-3.5 py-1 rounded bg-blue-600 text-white text-[10.5px] font-extrabold cursor-pointer">Confirm</button></div></form></div></div>`);
  }
  function requestActionPassword(t, d, cb) { ensurePwdConfirmModal(); pwdModalCallback = cb; document.getElementById('dbAuthPwdTitle').textContent = t; document.getElementById('dbAuthPwdDesc').textContent = d; const inp = document.getElementById('dbAuthPwdInput'); inp.value = ''; document.getElementById('dbAuthPwdError').classList.add('hidden'); const m = document.getElementById('dbAuthPwdModal'); m.classList.remove('hidden'); m.classList.add('flex'); setTimeout(() => inp.focus(), 50); }
  window.closeCustDetailPwdModal = () => { pwdModalCallback = null; const m = document.getElementById('dbAuthPwdModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } };
  window.submitCustDetailPwdModal = e => { e?.preventDefault(); const inp = document.getElementById('dbAuthPwdInput'); if (String(inp?.value || '').trim() !== ACTION_PASSWORD) { document.getElementById('dbAuthPwdError')?.classList.remove('hidden'); inp?.select(); return; } const cb = pwdModalCallback; window.closeCustDetailPwdModal(); cb?.(); };
  window.triggerCustDetailUploadWithAuth = () => { window.closeCustDetailProfileCard(); requestActionPassword('🔒 Konfirmasi Upload', 'Masukkan password untuk mengunggah Excel.', () => document.getElementById('dbUploadExcelInput')?.click()); };

  window.getActiveDbHeaders = () => CUST_DETAIL_HEADERS;
  window.getColIdxByName = (hs, n) => (hs || []).findIndex(h => String(h || '').trim().toUpperCase() === String(n || '').trim().toUpperCase());
  window.getDbCellValue = (o, col, cIdx) => { if (!o) return ''; const k = HEADER_TO_KEY[col]; if (k && o[k] != null) return String(o[k]); if (o[col] != null) return String(o[col]); return (Array.isArray(o.rawRow) && cIdx >= 0 && o.rawRow[cIdx] != null) ? String(o.rawRow[cIdx]) : ''; };
  window.populateDbSelect = (id, vals) => {
    const isU = /REGION/i.test(id), um = new Map(); (vals || []).forEach(v => { const c = String(v || '').trim(); if (c && c !== '-' && c !== '0') { const k = c.toUpperCase(); if (!um.has(k)) um.set(k, isU ? k : c); } });
    const entries = [...um.entries()].sort((a, b) => a[1].localeCompare(b[1], 'id', { sensitivity: 'base' })).map(([key, label]) => ({ key, label }));
    if (multiFilterOptions[id] !== undefined) { multiFilterOptions[id] = entries; const vk = new Set(entries.map(e => e.key)); [...multiFilterSelected[id]].forEach(k => { if (!vk.has(k)) multiFilterSelected[id].delete(k); }); updateMultiFilterLabel(id); if (!document.getElementById(`${id}_panel`)?.classList.contains('hidden')) window.renderCustDetailMultiOptions(id); return; }
    const sel = document.getElementById(id); if (!sel) return; const cur = (sel.value || 'ALL').toUpperCase(); sel.innerHTML = '<option value="ALL">ALL</option>' + entries.map(e => `<option value="${esc(e.key)}">${esc(e.label)}</option>`).join(''); if (entries.some(e => e.key === cur)) sel.value = cur;
  };

  function injectCustDetailSection() {
    if (document.getElementById('tab-database')) return;
    ensureEmptyStateStyles();
    const sec = document.createElement('section'); sec.id = 'tab-database'; sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">🗄️ Customer Detail Inquiry (qmaps-server)</span>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" id="dbInquiryBtn" onclick="runCustomerDatabaseInquiry()" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs"><span id="dbInquiryLabel">Inquiry</span></button>
          <input type="file" id="dbUploadExcelInput" accept=".xlsx,.xls,.csv" class="hidden" onchange="handleCustDetailExcelUpload(this)" />
          <button type="button" id="dbUploadBtn" onclick="window.triggerCustDetailUploadWithAuth()" class="px-2.5 py-1 bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Upload</button>
          <button type="button" onclick="exportCustomerDatabaseCsv()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Excel</button>
          <button type="button" onclick="switchTab('utama')" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Close</button>
        </div>
      </div>
      <div class="bg-[#F1F5F9] border border-slate-300 rounded-xs p-2 grid grid-cols-1 md:grid-cols-4 gap-x-4 gap-y-1.5 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">AMO</label>${buildMultiFilterHtml('dbFilterAmo','Cari AMO...')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">REGION</label>${buildMultiFilterHtml('dbFilterRegion','Cari Region...')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">CUSTOMER</label>${buildMultiFilterHtml('dbFilterCustId','Cari Customer ID...')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">KPP STATUS</label>${buildMultiFilterHtml('dbFilterKpp','Cari KPP Status...')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">WS. NAME</label>${buildMultiFilterHtml('dbFilterWh','Cari WS. Name...')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">CH</label>${buildMultiFilterHtml('dbFilterChannel','Cari CH...')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">COMPANY</label>${buildMultiFilterHtml('dbFilterName','Cari Nama Toko...')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">LEADER NAME</label>${buildMultiFilterHtml('dbFilterLeader','Cari Leader Name...')}</div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]"><span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span><span>Sales Customer MNT.</span><span id="dbShowingLabel" class="ml-2 font-semibold text-slate-600">(0 / 0 rows loaded)</span><span id="dbL3mBadge" class="ml-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[9.5px] font-bold">Urutan: Downline ↓ • WS Vol L3M ↓ • Non-WS Freq L3M ↓</span></div>
        <div class="flex items-center gap-2 ml-auto"><span class="text-[10px] font-semibold text-slate-500">* Klik 1x: Profile • Klik 2x: Edit.</span><span class="text-[10px] font-semibold text-blue-700">※ Data is retrieved upto 10,000 rows.</span><button type="button" id="dbAddInquiryBtn" disabled onclick="loadMoreCustomerDatabase()" class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed shrink-0">Additional Inquiry</button></div>
      </div>
      <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="dbLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/90 backdrop-blur-[2px] flex-col items-center justify-center gap-2.5 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div><span id="dbLoadingText" class="text-[11px] font-extrabold text-[#2B547E]">Retrieving Database...</span>
          <div class="w-56 space-y-1 text-center"><div class="flex justify-between text-[10px] font-mono font-extrabold"><span id="dbLoadingRowCounter" class="text-slate-700">0 / 0 rows</span><span id="dbLoadingPercentText" class="text-[#0284C7]">0%</span></div><div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden"><div id="dbLoadingProgressBar" class="h-full bg-gradient-to-r from-[#0284C7] to-[#22C55E]" style="width:0%;"></div></div></div>
        </div>
        ${buildEmptyStatePlaneHtml()}
        <div id="dbScrollContainer" onscroll="window.closeCustDetailProfileCard();window.renderCustomerDatabaseTable();" class="w-full h-full overflow-x-scroll overflow-y-scroll"><table id="customerDatabaseTable" class="table-fixed border-collapse text-[10px] whitespace-nowrap"><thead id="customerDatabaseTableHead" class="sticky top-0 z-20 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead><tbody id="customerDatabaseTableBody" class="divide-y divide-slate-200 text-slate-700"></tbody></table></div>
      </div>`;
    (document.querySelector('#appShell main') || document.body).appendChild(sec);
  }

  function ensureCustEditModal() {
    if (document.getElementById('dbEditModal')) return;
    document.body.insertAdjacentHTML('beforeend', `<div id="dbEditModal" class="hidden fixed inset-0 z-[100000] bg-slate-950/60 items-center justify-center p-4 font-sans"><div class="relative w-full max-w-4xl max-h-[88vh] flex flex-col rounded-xl bg-white border border-slate-300 shadow-2xl overflow-hidden text-slate-800">
      <div id="dbEditLoadingOverlay" class="hidden absolute inset-0 z-40 bg-white/90 flex-col items-center justify-center gap-3 px-6"><div class="w-9 h-9 rounded-full border-4 border-blue-200 border-t-blue-600 animate-spin"></div><div id="dbEditLoadingText" class="text-[11.5px] font-extrabold text-[#2B547E]">Menyimpan...</div><div class="w-64 h-2 bg-slate-200 rounded-full overflow-hidden"><div id="dbEditLoadingBar" class="h-full bg-blue-500" style="width:35%;"></div></div></div>
      <div class="px-4 py-2.5 bg-[#24415E] text-white flex justify-between shrink-0"><span id="dbEditModalTitle" class="font-extrabold text-xs">✏️ Edit Customer Detail</span><button type="button" onclick="window.closeCustDetailEditModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs cursor-pointer">✕</button></div>
      <form id="dbEditForm" onsubmit="window.saveCustDetailEdit(event)" class="flex flex-col flex-1 min-h-0"><div id="dbEditFieldsWrap" class="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-3.5 gap-y-2.5 text-[11px]"></div>
      <div class="px-4 py-2.5 bg-slate-50 border-t flex justify-between shrink-0"><span id="dbEditStatusHint" class="text-[10px] font-semibold text-slate-400">Belum ada perubahan data.</span><div class="flex gap-2"><button type="button" id="dbEditCancelBtn" onclick="window.closeCustDetailEditModal()" class="px-3.5 py-1.5 rounded border bg-white font-bold text-[11px] cursor-pointer">Cancel</button><button type="submit" id="dbEditSaveBtn" disabled class="px-4 py-1.5 rounded bg-slate-300 text-slate-500 font-extrabold text-[11px] cursor-not-allowed">Save</button></div></div></form>
    </div></div>`);
  }
  const setEditSaveState = chg => { editingHasChanges = chg; const b = document.getElementById('dbEditSaveBtn'), h = document.getElementById('dbEditStatusHint'); if (b) { b.disabled = !chg; b.className = chg ? 'px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-[11px] cursor-pointer' : 'px-4 py-1.5 rounded bg-slate-300 text-slate-500 font-extrabold text-[11px] cursor-not-allowed'; } if (h) { h.textContent = chg ? 'Ada perubahan yang belum disimpan.' : 'Belum ada perubahan data.'; h.className = chg ? 'text-[10px] font-bold text-blue-600' : 'text-[10px] font-semibold text-slate-400'; } };
  const setEditLoading = (on, txt = '', pct = 0) => { const o = document.getElementById('dbEditLoadingOverlay'); if (o) { o.classList.toggle('hidden', !on); o.classList.toggle('flex', on); } if (txt) document.getElementById('dbEditLoadingText').textContent = txt; if (pct) document.getElementById('dbEditLoadingBar').style.width = `${pct}%`; };
  window.openCustDetailEditModal = idx => {
    window.closeCustDetailProfileCard(); const row = dbFilteredRows[idx]; if (!row) return; ensureCustEditModal(); editingRowRef = row; editingOriginalData = {};
    document.getElementById('dbEditModalTitle').textContent = `✏️ Edit Customer — ${row.customer || ''} (${row.company || ''})`;
    const w = document.getElementById('dbEditFieldsWrap');
    w.innerHTML = CUST_DETAIL_HEADERS.map((h, i) => { const k = HEADER_TO_KEY[h], v = window.getDbCellValue(row, h, i); editingOriginalData[k] = String(v).trim(); return `<div class="${['ADDRESS','RTW'].includes(normHeader(h)) ? 'sm:col-span-2' : ''}"><label class="block text-[10px] font-bold text-slate-600 mb-0.5">${esc(h)}</label><input type="text" data-edit-key="${esc(k)}" value="${esc(v)}" class="w-full px-2 py-1 rounded border border-slate-300 text-[10.5px]" /></div>`; }).join('');
    w.querySelectorAll('[data-edit-key]').forEach(el => el.addEventListener('input', () => setEditSaveState([...document.querySelectorAll('#dbEditForm [data-edit-key]')].some(x => String(x.value).trim() !== String(editingOriginalData[x.getAttribute('data-edit-key')] || '').trim()))));
    setEditLoading(false); setEditSaveState(false); const m = document.getElementById('dbEditModal'); m.classList.remove('hidden'); m.classList.add('flex');
  };
  window.closeCustDetailEditModal = () => { editingRowRef = null; editingOriginalData = {}; editingHasChanges = false; setEditLoading(false); const m = document.getElementById('dbEditModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } };
  window.saveCustDetailEdit = ev => {
    ev?.preventDefault(); if (!editingRowRef || !editingHasChanges) return;
    requestActionPassword('🔒 Konfirmasi Save', 'Masukkan password untuk menyimpan perubahan.', async () => {
      if (!editingRowRef?.id) return typeof showToast === 'function' && showToast('ID baris tidak ditemukan.', 'error');
      const payload = {}; document.querySelectorAll('#dbEditForm [data-edit-key]').forEach(el => { payload[el.getAttribute('data-edit-key')] = String(el.value || '').trim(); });
      setEditLoading(true, 'Menyimpan ke qmaps-server...', 45);
      try {
        const resp = await fetch(`${API_URL}/${encodeURIComponent(editingRowRef.id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SYNC_TOKEN}` }, body: JSON.stringify(payload) });
        const res = await resp.json().catch(() => ({})); if (!resp.ok || res.success === false) throw new Error(res.message || `HTTP ${resp.status}`);
        Object.assign(editingRowRef, payload); buildDownlineReverseIndex(); applyMetricsToAllRows(); window.refreshDbFilterDropdowns(); window.filterCustomerDatabase(false);
        setEditLoading(true, 'Berhasil disimpan!', 100); await new Promise(r => setTimeout(r, 200)); window.closeCustDetailEditModal();
        typeof showToast === 'function' && showToast(`Customer ${payload.customer || ''} diperbarui!`, 'success');
      } catch (err) { setEditLoading(false); setEditSaveState(true); typeof showToast === 'function' && showToast('Gagal menyimpan: ' + err.message, 'error'); }
    });
  };

  const updateDbLoadingProgress = (cur, tot, txt = '') => { const st = Math.max(1, +tot || DB_BATCH_LIMIT), sc = Math.min(st, Math.max(0, +cur || 0)), pct = Math.round((sc / st) * 100); if (txt) document.getElementById('dbLoadingText').textContent = txt; const ce = document.getElementById('dbLoadingRowCounter'), pe = document.getElementById('dbLoadingPercentText'), be = document.getElementById('dbLoadingProgressBar'); if (ce) ce.textContent = `${sc.toLocaleString('id-ID')} / ${st.toLocaleString('id-ID')} rows`; if (pe) pe.textContent = `${pct}%`; if (be) be.style.width = `${pct}%`; };
  const setDbInquiryState = on => { const b = document.getElementById('dbInquiryBtn'), o = document.getElementById('dbLoadingOverlay'); if (b) b.disabled = on; if (o) { o.classList.toggle('hidden', !on); o.classList.toggle('flex', on); } };
  const updateDbAddInquiryButtonState = () => {
    const tot = dbFilteredRows.length, ld = Math.min(tot, dbVisibleLimit), se = document.getElementById('dbShowingLabel'), ab = document.getElementById('dbAddInquiryBtn');
    if (se) se.textContent = `(${ld.toLocaleString('id-ID')} / ${tot.toLocaleString('id-ID')} rows loaded)`;
    if (ab) { const rem = tot - ld; ab.disabled = rem <= 0; ab.textContent = rem > 0 ? `Additional Inquiry (+${Math.min(DB_BATCH_LIMIT, rem).toLocaleString('id-ID')})` : 'Additional Inquiry'; ab.className = rem > 0 ? 'px-2.5 py-0.5 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-600 text-[10px] font-bold rounded-xs cursor-pointer shrink-0' : 'px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed shrink-0'; }
  };

  window.loadMoreCustomerDatabase = async () => { window.closeCustDetailProfileCard(); if (dbVisibleLimit >= dbFilteredRows.length) return; dbVisibleLimit = Math.min(dbFilteredRows.length, dbVisibleLimit + DB_BATCH_LIMIT); window.renderCustomerDatabaseTable(); updateDbAddInquiryButtonState(); };
  window.refreshDbFilterDropdowns = () => { window.populateDbSelect('dbFilterAmo', dbAllRows.map(o => o.amo)); window.populateDbSelect('dbFilterWh', dbAllRows.map(o => o.ws_name)); window.populateDbSelect('dbFilterRegion', dbAllRows.map(o => o.region)); window.populateDbSelect('dbFilterChannel', dbAllRows.map(o => o.ch)); window.populateDbSelect('dbFilterCustId', dbAllRows.map(o => o.customer)); window.populateDbSelect('dbFilterName', dbAllRows.map(o => o.company)); window.populateDbSelect('dbFilterLeader', dbAllRows.map(o => o.leader_name)); window.populateDbSelect('dbFilterKpp', dbAllRows.map(o => o.kpp_status)); };

  window.openCustomerDatabase = () => {
    injectCustDetailSection(); window.closeCustDetailProfileCard(); window.closeOrgTableModule?.(); window.closeOrgChartModule?.();
    ['tab-mymenu-viewer','tab-salesdetail','tab-salesreport','tab-depstock','tab-distdetail','tab-product-mnt'].forEach(id => { const el = document.getElementById(id); if (el) { el.classList.add('hidden'); el.classList.remove('flex'); } });
    ['utama','customer','laporan','profile'].forEach(t => document.getElementById(`tab-${t}`)?.classList.add('hidden'));
    const db = document.getElementById('tab-database'); if (db) { db.classList.remove('hidden'); db.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = '[SMSAA002M1] Customers Information MNT. > Customer Detail Inquiry.';
    const tbl = document.getElementById('customerDatabaseTable'); if (tbl) tbl.style.width = `${34 + DISPLAY_HEADERS.reduce((s, h) => s + getColWidth(h), 0)}px`;
    const th = document.getElementById('customerDatabaseTableHead'); if (th) th.innerHTML = `<tr><th style="width:34px;min-width:34px;" class="border-r border-slate-300 px-1 py-1 text-center text-[9.5px] sticky left-0 top-0 z-30 bg-[#CBD5E1]">No</th>${DISPLAY_HEADERS.map(h => `<th style="width:${getColWidth(h)}px;min-width:${getColWidth(h)}px;" class="border-r border-slate-300 px-1 py-1 text-center text-[9.5px] whitespace-normal leading-tight bg-[#D9E2EC]">${h === 'Freq / Vol' ? 'Freq / Vol<br/>(Avg L3M)' : esc(h)}</th>`).join('')}</tr>`;
    const tb = document.getElementById('customerDatabaseTableBody'); if (tb) tb.innerHTML = '';
    dbHasQueried = false; dbFilteredRows = []; dbVisibleLimit = DB_BATCH_LIMIT; setDbInquiryState(false); updateDbAddInquiryButtonState();
    toggleEmptyState(true);
  };

  window.runCustomerDatabaseInquiry = async () => {
    window.closeCustDetailProfileCard(); toggleEmptyState(false); setDbInquiryState(true); updateDbLoadingProgress(0, DB_BATCH_LIMIT, 'Menghubungi qmaps-server...');
    try {
      const r = await fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json(); if (!j || j.success === false) throw new Error(j?.message || 'Gagal memuat data.');
      dbAllRows = Array.isArray(j.rows) ? j.rows : []; buildDownlineReverseIndex(); applyMetricsToAllRows(); window.refreshDbFilterDropdowns();
      dbHasQueried = true; dbVisibleLimit = DB_BATCH_LIMIT; window.filterCustomerDatabase(true);
      updateDbLoadingProgress(Math.min(dbFilteredRows.length, DB_BATCH_LIMIT), Math.max(1, Math.min(dbFilteredRows.length, DB_BATCH_LIMIT)), 'Selesai!');
      typeof showToast === 'function' && showToast(`Total ${dbFilteredRows.length.toLocaleString('id-ID')} baris berhasil ditampilkan.`, 'success');
      updateL3mBadge(); loadSalesDetailStatsBackground();
    } catch (err) { if (!dbHasQueried) toggleEmptyState(true); typeof showToast === 'function' && showToast('Gagal memuat Customer Detail Inquiry: ' + err.message, 'error'); }
    finally { setDbInquiryState(false); }
  };

  async function ensureXlsxLoaded() { if (typeof XLSX !== 'undefined') return true; await window.loadExternalScriptOnce?.('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js'); return typeof XLSX !== 'undefined'; }
  window.handleCustDetailExcelUpload = async inputEl => {
    const file = inputEl?.files?.[0]; if (!file) return; inputEl.value = ''; toggleEmptyState(false); setDbInquiryState(true); updateDbLoadingProgress(0, 100, `Membaca ${file.name}...`);
    try {
      if (!(await ensureXlsxLoaded())) throw new Error('Library XLSX belum tersedia.');
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }), rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
      if (!rawRows.length) throw new Error('File Excel kosong.');
      for (let i = 0; i < rawRows.length; i += 500) {
        const chunk = rawRows.slice(i, i + 500), resp = await fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SYNC_TOKEN}` }, body: JSON.stringify({ replace_all: i === 0, rows: chunk }) });
        const res = await resp.json().catch(() => ({})); if (!resp.ok || res.success === false) throw new Error(res.message || `HTTP ${resp.status}`);
        updateDbLoadingProgress(i + chunk.length, rawRows.length, 'Mengunggah ke qmaps-server...');
      }
      typeof showToast === 'function' && showToast(`Berhasil unggah ${rawRows.length.toLocaleString('id-ID')} baris!`, 'success');
      await window.runCustomerDatabaseInquiry();
    } catch (err) { if (!dbHasQueried) toggleEmptyState(true); typeof showToast === 'function' && showToast('Gagal upload Excel: ' + err.message, 'error'); }
    finally { setDbInquiryState(false); }
  };

  window.filterCustomerDatabase = (resetPage = false) => {
    if (!dbHasQueried) return; window.closeCustDetailProfileCard(); if (resetPage) dbVisibleLimit = DB_BATCH_LIMIT;
    const hit = (id, v) => !multiFilterSelected[id].size || multiFilterSelected[id].has(String(v || '').trim().toUpperCase());
    dbFilteredRows = dbAllRows.filter(o => hit('dbFilterAmo', o.amo) && hit('dbFilterWh', o.ws_name) && hit('dbFilterRegion', o.region) && hit('dbFilterChannel', o.ch) && hit('dbFilterCustId', o.customer) && hit('dbFilterName', o.company) && hit('dbFilterKpp', o.kpp_status) && hit('dbFilterLeader', o.leader_name));
    sortCustomerRows(dbFilteredRows); if (resetPage) { const sb = document.getElementById('dbScrollContainer'); if (sb) sb.scrollTop = 0; }
    updateDbAddInquiryButtonState(); window.renderCustomerDatabaseTable();
  };

  window.renderCustomerDatabaseTable = () => {
    const tbody = document.getElementById('customerDatabaseTableBody'), sb = document.getElementById('dbScrollContainer'); if (!tbody) return;
    const colCount = DISPLAY_HEADERS.length + 1, items = dbFilteredRows.slice(0, dbVisibleLimit), total = items.length; updateDbAddInquiryButtonState();
    toggleEmptyState(!dbHasQueried);
    if (!total) { tbody.innerHTML = dbHasQueried ? `<tr><td colspan="${colCount}" class="py-8 text-center text-slate-400">Tidak ada data customer yang cocok dengan filter.</td></tr>` : ''; return; }
    const fv = Math.max(0, Math.floor((sb?.scrollTop || 0) / DB_ROW_HEIGHT) - 10), lv = Math.min(total, fv + Math.ceil((sb?.clientHeight || 440) / DB_ROW_HEIGHT) + 20);
    let html = fv > 0 ? `<tr style="height:${fv * DB_ROW_HEIGHT}px;"><td colspan="${colCount}" style="padding:0;border:0;"></td></tr>` : '';
    for (let i = fv; i < lv; i++) {
      const o = items[i], rt = String(o.company || o.customer || 'Customer').trim(), cells = DISPLAY_HEADERS.map(h => {
        const w = getColWidth(h);
        if (h === 'Loc') return `<td style="width:${w}px;min-width:${w}px;" class="border-r border-slate-200 px-0.5 py-0.5 text-center">${buildMapsEmbedUrl(o.latlong) ? `<button type="button" data-latlong="${esc(o.latlong)}" data-map-title="${esc(rt)}" onclick="window.openCustDetailMapModal(this.dataset.latlong,this.dataset.mapTitle,event)" ondblclick="event.stopPropagation()" class="w-5 h-5 inline-flex items-center justify-center cursor-pointer">${get3dLocationIconSvg('w-4.5 h-4.5','tbl')}</button>` : '<span class="text-slate-300 text-[9px]">-</span>'}</td>`;
        if (h === 'Downline') return `<td style="width:${w}px;min-width:${w}px;" class="border-r border-slate-200 px-1 py-0.5 text-center">${(o.__downlineCount || 0) > 0 ? `<button type="button" onclick="window.openCustDetailDownlineModal(${i},'split',event)" ondblclick="event.stopPropagation()" class="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 font-extrabold text-[9.5px] cursor-pointer leading-none">${o.__downlineCount}</button>` : '<span class="text-slate-300 text-[9.5px]">0</span>'}</td>`;
        if (h === 'Freq / Vol') { const f = o.__avgFreqL3m || 0, v = o.__avgVolL3m || 0, has = f > 0 || v > 0; return `<td style="width:${w}px;min-width:${w}px;" class="border-r border-slate-200 px-1.5 py-0.5 text-center font-mono font-bold ${has ? 'text-indigo-700' : 'text-slate-300'} truncate" title="Avg/Bln L3M — Freq: ${formatFreqNum(f)} (${o.__totalDatesL3m || 0} tgl) | Vol: ${formatVolNum(v)} (${formatVolNum(o.__totalVolL3m)} total)">${has ? `${formatFreqNum(f)} / ${formatVolNum(v)}` : '-'}</td>`; }
        const val = window.getDbCellValue(o, h, CUST_DETAIL_HEADERS.indexOf(h));
        return `<td style="width:${w}px;min-width:${w}px;" class="border-r border-slate-200 px-1.5 py-0.5 truncate" title="${esc(val || '-')}">${/^https?:\/\//i.test(val.trim()) ? `<button type="button" data-img-url="${esc(cleanImageUrl(val))}" data-img-title="${esc(h + ' — ' + rt)}" onclick="window.openCustDetailImageModal(this.dataset.imgUrl,this.dataset.imgTitle,event)" ondblclick="event.stopPropagation()" class="text-blue-600 underline cursor-pointer">Lihat</button>` : esc(val || '-')}</td>`;
      }).join('');
      html += `<tr style="height:${DB_ROW_HEIGHT}px;" ${activeProfileIdx === i ? 'data-db-active="1"' : ''} onclick="window.showCustDetailProfileCard(${i},event)" ondblclick="window.openCustDetailEditModal(${i})" class="${activeProfileIdx === i ? 'bg-[#DBEAFE]' : 'hover:bg-[#EBF4FF]'} cursor-pointer select-none"><td style="width:34px;min-width:34px;" class="border-r border-slate-200 px-1 py-0.5 text-center sticky left-0 z-10 bg-[#F1F5F9] font-bold text-slate-600">${i + 1}</td>${cells}</tr>`;
    }
    if (lv < total) html += `<tr style="height:${(total - lv) * DB_ROW_HEIGHT}px;"><td colspan="${colCount}" style="padding:0;border:0;"></td></tr>`;
    tbody.innerHTML = html;
  };

  window.exportCustomerDatabaseCsv = async () => {
    if (!dbFilteredRows.length) return typeof showToast === 'function' && showToast('Klik Inquiry terlebih dahulu.', 'warning');
    const ce = document.getElementById('dbExcelConfirmCount'); if (ce) { ce.textContent = `Total data yang akan di-download: ${dbFilteredRows.length} entries`; return document.getElementById('dbExcelConfirmModal')?.classList.remove('hidden'); }
    await window.confirmDbExcelDownload();
  };
  window.closeDbExcelConfirm = () => document.getElementById('dbExcelConfirmModal')?.classList.add('hidden');
  window.confirmDbExcelDownload = async () => {
    window.closeDbExcelConfirm(); if (!dbFilteredRows.length || !(await ensureXlsxLoaded())) return;
    const hs = window.getActiveDbHeaders(), ws = XLSX.utils.aoa_to_sheet([['No','Downline','Freq Avg L3M','Vol (Bio) Avg L3M',...hs], ...dbFilteredRows.map((o, i) => [i + 1, o.__downlineCount || 0, Math.round(o.__avgFreqL3m || 0), Number((o.__avgVolL3m || 0).toFixed(2)), ...hs.map((h, ci) => window.getDbCellValue(o, h, ci))])]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Cust_Detail'); XLSX.writeFile(wb, `Cust_Detail_${new Date().toISOString().slice(0, 10)}.xlsx`);
    typeof showToast === 'function' && showToast(`File Excel (${dbFilteredRows.length.toLocaleString('id-ID')} rows) berhasil di-download!`, 'success');
  };
  window.isDbTabActiveAndQueried = () => Boolean(document.getElementById('tab-database') && !document.getElementById('tab-database').classList.contains('hidden') && dbHasQueried);
  window.mountCustDetailInquiryView = async () => { injectCustDetailSection(); window.openCustomerDatabase(); };
})();