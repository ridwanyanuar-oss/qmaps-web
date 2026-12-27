// =========================================================================
// QMAPS MODULE: OPERATIONAL PLAN — SUMMARY COVERAGE & COVERAGE MAPS
// File: qmaps/js/operational-plan.js
// =========================================================================
(function () {
  if (window.__QMAPS_OPERATIONAL_PLAN_LOADED__) return;
  window.__QMAPS_OPERATIONAL_PLAN_LOADED__ = true;

  const API_URL = '/api/cust_detail';
  const ORG_API_URL = '/api/org-structure';
  const TARGETS_API_URL = '/api/oplan_targets';
  const SYNC_TOKEN = 'QMAPS_SYNC_2027';
  const STORAGE_KEY = 'qmaps_oplan_targets_v1';

  const CYCLE_GANJIL = [
    { key: 'SENIN GANJIL', label: 'Sen\nGj', fullLabel: 'Senin Ganjil', group: 'ganjil' },
    { key: 'SELASA GANJIL', label: 'Sel\nGj', fullLabel: 'Selasa Ganjil', group: 'ganjil' },
    { key: 'RABU GANJIL', label: 'Rab\nGj', fullLabel: 'Rabu Ganjil', group: 'ganjil' },
    { key: 'KAMIS GANJIL', label: 'Kam\nGj', fullLabel: 'Kamis Ganjil', group: 'ganjil' },
    { key: 'JUMAT GANJIL', label: 'Jum\nGj', fullLabel: 'Jumat Ganjil', group: 'ganjil' },
    { key: 'SABTU GANJIL', label: 'Sab\nGj', fullLabel: 'Sabtu Ganjil', group: 'ganjil' }
  ];

  const CYCLE_GENAP = [
    { key: 'SENIN GENAP', label: 'Sen\nGn', fullLabel: 'Senin Genap', group: 'genap' },
    { key: 'SELASA GENAP', label: 'Sel\nGn', fullLabel: 'Selasa Genap', group: 'genap' },
    { key: 'RABU GENAP', label: 'Rab\nGn', fullLabel: 'Rabu Genap', group: 'genap' },
    { key: 'KAMIS GENAP', label: 'Kam\nGn', fullLabel: 'Kamis Genap', group: 'genap' },
    { key: 'JUMAT GENAP', label: 'Jum\nGn', fullLabel: 'Jumat Genap', group: 'genap' },
    { key: 'SABTU GENAP', label: 'Sab\nGn', fullLabel: 'Sabtu Genap', group: 'genap' }
  ];

  const CYCLE_COLS = [...CYCLE_GANJIL, ...CYCLE_GENAP];
  const TOTAL_TABLE_COLS = 28; // 25 kolom data + 3 kolom spacer tipis (0.6%)

  // Palet warna kontras tinggi (dipakai berurutan berdasarkan index unik agar tidak bentrok)
  const PALETTE_WH = [
    '#2563EB', '#D97706', '#059669', '#DC2626',
    '#7C3AED', '#0891B2', '#DB2777', '#4F46E5'
  ];

  const PALETTE_CH = {
    'WS': '#EA580C',
    'SR-WS': '#EA580C',
    'MO': '#0D9488',
    'SR-MO': '#0D9488',
    'RT': '#2563EB',
    'SR-RT': '#2563EB'
  };

  const PALETTE_REGION = [
    '#2563EB', '#DC2626', '#059669', '#D97706', '#7C3AED', '#0891B2',
    '#DB2777', '#65A30D', '#EA580C', '#4F46E5', '#0D9488', '#BE123C',
    '#9333EA', '#0284C7', '#CA8A04', '#16A34A', '#E11D48', '#475569',
    '#2DD4BF', '#F97316', '#8B5CF6', '#10B981', '#EC4899', '#3B82F6'
  ];

  const PALETTE_CYCLE = [
    '#2563EB', '#DC2626', '#16A34A', '#D97706', '#7C3AED', '#0891B2',
    '#DB2777', '#65A30D', '#EA580C', '#4F46E5', '#0D9488', '#BE123C',
    '#64748B'
  ];

  const CH_ORDER = { 'WS': 1, 'MO': 2, 'RT': 3 };

  let allCustRows = [];
  let orgUserMetaByWhReg = new Map(); // "WH||REGION" -> { in_out, unit }
  let orgUserMetaByReg = new Map();   // "REGION" -> { in_out, unit }
  let summaryData = { regionRows: [], whTotals: [], chTotals: [], amoTotal: null };
  let targetMap = loadTargets();
  let oplanLeafletMap = null;
  let oplanLayerGroup = null;
  let oplanLastBounds = null;

  // State Coverage Map aktif (untuk filter tombol CH & mode KPP Only)
  let currentMapScope = '';
  let currentMapValue = '';
  let currentMapChFilter = 'ALL';
  let currentMapKppOnly = false;

  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function loadTargets() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveTargets() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(targetMap));
    } catch (_) {}
  }

  function getTargetKey(wh, ch, region) {
    return `${String(wh || '').trim().toUpperCase()}||${String(ch || '').trim().toUpperCase()}||${String(region || '').trim().toUpperCase()}`;
  }

  function normCycle(raw) {
    const s = String(raw || '').trim().toUpperCase().replace(/\s+/g, ' ');
    if (!s) return '';
    for (const c of CYCLE_COLS) {
      if (s === c.key || s.includes(c.key)) return c.key;
    }
    return '';
  }

  function normChLabel(raw) {
    const s = String(raw || '').trim().toUpperCase();
    if (s === 'WS' || s.includes('WHOLESALE') || s === 'SR-WS') return 'WS';
    if (s === 'MO' || s.includes('MODERN') || s === 'SR-MO') return 'MO';
    if (s === 'RT' || s.includes('RETAIL') || s === 'SR-RT') return 'RT';
    return s || 'OTHER';
  }

  function isKppOutlet(r) {
    const s = String(r?.kpp_status || '').trim().toUpperCase();
    if (!s || s === '-') return false;
    if (s.includes('NON')) return false;
    return s.includes('KPP');
  }

  function parseLatlong(rawVal) {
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

  function buildSequentialColorMap(uniqueKeys, palette) {
    const map = new Map();
    uniqueKeys.forEach((k, idx) => {
      map.set(k, palette[idx % palette.length]);
    });
    return map;
  }

  function fmtAch(ro, tgt) {
    if (!tgt || tgt <= 0) return '-';
    return `${((ro / tgt) * 100).toFixed(1)}%`;
  }

  function fmtNum(n) {
    return (Number(n) || 0).toLocaleString('id-ID');
  }

  function emptyCycles() {
    const obj = {};
    CYCLE_COLS.forEach(c => { obj[c.key] = 0; });
    return obj;
  }

  function sumGanjil(cycObj) {
    return CYCLE_GANJIL.reduce((sum, c) => sum + (Number(cycObj?.[c.key]) || 0), 0);
  }

  function sumGenap(cycObj) {
    return CYCLE_GENAP.reduce((sum, c) => sum + (Number(cycObj?.[c.key]) || 0), 0);
  }

  function indexOrgUsers(users) {
    orgUserMetaByWhReg = new Map();
    orgUserMetaByReg = new Map();
    if (!Array.isArray(users)) return;

    users.forEach(u => {
      const reg = String(u.region || '').trim().toUpperCase();
      const wh = String(u.wh || '').trim().toUpperCase();
      if (!reg) return;
      const meta = {
        in_out: String(u.in_out || '').trim().toUpperCase() || '-',
        unit: String(u.unit || '').trim().toUpperCase() || '-'
      };
      if (wh && !orgUserMetaByWhReg.has(`${wh}||${reg}`)) {
        orgUserMetaByWhReg.set(`${wh}||${reg}`, meta);
      }
      if (!orgUserMetaByReg.has(reg)) {
        orgUserMetaByReg.set(reg, meta);
      }
    });
  }

  function getUserMeta(wh, region) {
    const w = String(wh || '').trim().toUpperCase();
    const r = String(region || '').trim().toUpperCase();
    return orgUserMetaByWhReg.get(`${w}||${r}`) || orgUserMetaByReg.get(r) || { in_out: '-', unit: '-' };
  }

  // =========================================================================
  // HITUNG SUMMARY COVERAGE DARI CUST_DETAIL + USER MANAGEMENT
  // =========================================================================
  function buildSummary() {
    const regMap = new Map();
    const whMap = new Map();
    const chMap = new Map();
    const amoName = String(allCustRows[0]?.amo || 'AMO BANJARMASIN').trim().toUpperCase();

    const amoTotal = {
      label: amoName,
      ro: 0,
      tgt: 0,
      kpp: 0,
      non_kpp: 0,
      cycles: emptyCycles(),
      rows: []
    };

    for (let i = 0; i < allCustRows.length; i++) {
      const r = allCustRows[i];
      const wh = String(r.ws_name || 'UNKNOWN_WH').trim().toUpperCase();
      const ch = normChLabel(r.ch);
      const region = String(r.region || '-').trim().toUpperCase();
      const cyc = normCycle(r.cycle);
      const isKpp = isKppOutlet(r);

      const rk = getTargetKey(wh, ch, region);
      if (!regMap.has(rk)) {
        const uMeta = getUserMeta(wh, region);
        regMap.set(rk, {
          key: rk,
          wh,
          ch,
          region,
          in_out: uMeta.in_out,
          unit: uMeta.unit,
          ro: 0,
          tgt: Number(targetMap[rk] ?? 0) || 0,
          kpp: 0,
          non_kpp: 0,
          cycles: emptyCycles(),
          rows: []
        });
      }
      const regItem = regMap.get(rk);
      regItem.ro += 1;
      if (isKpp) regItem.kpp += 1;
      else regItem.non_kpp += 1;
      if (cyc) regItem.cycles[cyc] += 1;
      regItem.rows.push(r);

      if (!whMap.has(wh)) {
        whMap.set(wh, { wh, ro: 0, tgt: 0, kpp: 0, non_kpp: 0, cycles: emptyCycles(), rows: [] });
      }
      const whItem = whMap.get(wh);
      whItem.ro += 1;
      if (isKpp) whItem.kpp += 1;
      else whItem.non_kpp += 1;
      if (cyc) whItem.cycles[cyc] += 1;
      whItem.rows.push(r);

      if (!chMap.has(ch)) {
        chMap.set(ch, { ch, ro: 0, tgt: 0, kpp: 0, non_kpp: 0, cycles: emptyCycles(), rows: [] });
      }
      const chItem = chMap.get(ch);
      chItem.ro += 1;
      if (isKpp) chItem.kpp += 1;
      else chItem.non_kpp += 1;
      if (cyc) chItem.cycles[cyc] += 1;
      chItem.rows.push(r);

      amoTotal.ro += 1;
      if (isKpp) amoTotal.kpp += 1;
      else amoTotal.non_kpp += 1;
      if (cyc) amoTotal.cycles[cyc] += 1;
      amoTotal.rows.push(r);
    }

    const regionRows = [...regMap.values()].sort((a, b) => {
      const w = a.wh.localeCompare(b.wh);
      if (w !== 0) return w;
      const c = (CH_ORDER[a.ch] || 9) - (CH_ORDER[b.ch] || 9);
      if (c !== 0) return c;
      return a.region.localeCompare(b.region);
    });

    regionRows.forEach(item => {
      const whItem = whMap.get(item.wh);
      const chItem = chMap.get(item.ch);
      if (whItem) whItem.tgt += item.tgt;
      if (chItem) chItem.tgt += item.tgt;
      amoTotal.tgt += item.tgt;
    });

    const whTotals = [...whMap.values()].sort((a, b) => a.wh.localeCompare(b.wh));
    const chTotals = [...chMap.values()].sort((a, b) => (CH_ORDER[a.ch] || 9) - (CH_ORDER[b.ch] || 9));

    summaryData = { regionRows, whTotals, chTotals, amoTotal };
  }

  // =========================================================================
  // RENDER SUMMARY COUNT OF REGION BY CH BY WH & TOTAL AMO
  // =========================================================================
  function renderRegionSummaryBar() {
    const bar = document.getElementById('oplanRegionSummaryBar');
    if (!bar) return;

    const { regionRows, amoTotal } = summaryData;
    if (!regionRows.length) {
      bar.innerHTML = `<span class="text-[10px] text-slate-400">Belum ada ringkasan region.</span>`;
      return;
    }

    const whChCounts = new Map();
    const amoChCounts = new Map();
    const amoAllRegions = new Set();
    const allChSet = new Set();

    regionRows.forEach(item => {
      allChSet.add(item.ch);
      const regGlobalKey = `${item.wh}||${item.region}`;
      amoAllRegions.add(regGlobalKey);

      if (!whChCounts.has(item.wh)) whChCounts.set(item.wh, new Map());
      const chMap = whChCounts.get(item.wh);
      if (!chMap.has(item.ch)) chMap.set(item.ch, new Set());
      chMap.get(item.ch).add(item.region);

      if (!amoChCounts.has(item.ch)) amoChCounts.set(item.ch, new Set());
      amoChCounts.get(item.ch).add(regGlobalKey);
    });

    const sortedChs = [...allChSet].sort((a, b) => (CH_ORDER[a] || 9) - (CH_ORDER[b] || 9) || a.localeCompare(b));
    const sortedWhs = [...whChCounts.keys()].sort((a, b) => a.localeCompare(b));

    const chPills = (countMap) => sortedChs.map(ch => {
      const cnt = countMap.get(ch)?.size || 0;
      if (cnt === 0) return '';
      const col = PALETTE_CH[ch] || '#475569';
      return `<span class="inline-flex items-center gap-0.5 px-1 py-0.5 rounded-xs text-[8.5px] font-bold text-white" style="background:${col};">${esc(ch)}:${cnt}</span>`;
    }).filter(Boolean).join('');

    const whCardsHtml = sortedWhs.map(wh => {
      const chMap = whChCounts.get(wh);
      const whRegs = new Set();
      chMap.forEach(regSet => regSet.forEach(r => whRegs.add(r)));
      return `
        <div class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs bg-white border border-slate-300 shadow-2xs">
          <span class="text-[9px] font-extrabold text-slate-800">${esc(wh)}</span>
          <span class="flex items-center gap-0.5">${chPills(chMap)}</span>
          <span class="px-1 py-0.5 rounded-xs bg-amber-100 border border-amber-300 text-amber-900 text-[8.5px] font-mono font-extrabold">Tot:${whRegs.size}</span>
        </div>
      `;
    }).join('');

    const amoLabel = amoTotal?.label || 'TOTAL AMO';
    const amoCardHtml = `
      <div class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs bg-[#1E3A5F] border border-[#0F172A] text-white shadow-xs">
        <span class="text-[9px] font-extrabold tracking-wide">${esc(amoLabel)}</span>
        <span class="flex items-center gap-0.5">${chPills(amoChCounts)}</span>
        <span class="px-1 py-0.5 rounded-xs bg-sky-300 text-[#0F172A] text-[8.5px] font-mono font-extrabold">Tot:${amoAllRegions.size}</span>
      </div>
    `;

    bar.innerHTML = `
      <span class="text-[9px] font-extrabold text-slate-500 uppercase tracking-wide shrink-0">Region Count:</span>
      <div class="flex flex-wrap items-center gap-1">${whCardsHtml}${amoCardHtml}</div>
    `;
  }

  // Tombol Map khusus kolom Reg Out (Register Outlet)
  function renderRegOutMapBtn(roCount, scope, key, variant = 'detail', customBg = '') {
    if (!roCount || roCount <= 0) {
      return `<span class="text-slate-400 font-mono text-[8.5px]">0</span>`;
    }
    let cls = 'bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-300';
    let styleAttr = '';
    if (variant === 'wh') {
      cls = 'bg-amber-600 hover:bg-amber-700 text-white border border-amber-800/30';
    } else if (variant === 'amo') {
      cls = 'bg-[#1E3A5F] hover:bg-blue-700 text-white border border-slate-900/30';
    } else if (variant === 'ch') {
      cls = 'text-white border border-black/15 hover:opacity-90';
      styleAttr = `style="background:${customBg || '#475569'};"`;
    }
    return `
      <button type="button" ${styleAttr}
        onclick="window.openOplanCoverageMap('${esc(scope)}', '${esc(key)}', false, false)"
        title="Lihat Coverage Map (${fmtNum(roCount)} outlet)"
        class="inline-flex items-center justify-center w-full max-w-[48px] px-1 py-0.5 rounded-xs text-[8.5px] font-mono font-extrabold cursor-pointer transition-colors ${cls}">
        <span>${fmtNum(roCount)}</span>
      </button>
    `;
  }

  // Tombol Map khusus kolom Kpp
  function renderKppMapBtn(kppCount, scope, key, variant = 'detail') {
    if (!kppCount || kppCount <= 0) {
      return `<span class="text-slate-400 font-mono text-[8.5px]">0</span>`;
    }
    const cls = variant === 'summary'
      ? 'bg-emerald-700 hover:bg-emerald-800 text-white border border-emerald-900/30'
      : 'bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-300';
    return `
      <button type="button"
        onclick="window.openOplanCoverageMap('${esc(scope)}', '${esc(key)}', false, true)"
        title="Lihat Coverage Map khusus outlet KPP (${fmtNum(kppCount)})"
        class="inline-flex items-center justify-center gap-0.5 w-full max-w-[48px] px-1 py-0.5 rounded-xs text-[8.5px] font-mono font-extrabold cursor-pointer transition-colors ${cls}">
        <span>${fmtNum(kppCount)}</span>
      </button>
    `;
  }

  // Edit inline Target Oplan (tanpa square hijau, text rata tengah + tombol pensil kecil)
  window.startEditOplanTarget = function (btnEl) {
    const td = btnEl ? btnEl.closest('td') : null;
    if (!td) return;
    const key = td.getAttribute('data-tgt-key') || '';
    const currentVal = Number(td.getAttribute('data-tgt-val') || 0);

    td.innerHTML = `
      <input type="text" inputmode="numeric" value="${esc(currentVal)}"
        class="w-full max-w-[48px] mx-auto px-0.5 py-0.5 text-center font-mono font-bold text-[8.5px] bg-white border border-blue-400 rounded-xs focus:outline-none focus:ring-1 focus:ring-blue-400" />
    `;
    const input = td.querySelector('input');
    if (!input) return;
    input.focus();
    input.select();

    let done = false;
    const commit = () => {
      if (done) return;
      done = true;
      const cleaned = String(input.value || '').replace(/[^\d]/g, '');
      window.updateOplanTarget(key, cleaned || '0');
    };
    const cancel = () => {
      if (done) return;
      done = true;
      renderTable();
    };

    input.addEventListener('blur', commit);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancel();
      }
    });
  };

  // =========================================================================
  // INJECT UI TAB #tab-oplan (FIT 1 LAYAR — TANPA SCROLL HORIZONTAL)
  // =========================================================================
  function injectSection() {
    if (document.getElementById('tab-oplan')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const sec = document.createElement('section');
    sec.id = 'tab-oplan';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2 gap-1.5 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-2">
          <span class="text-[11px] font-extrabold text-[#2B547E]">🗺️ Operational Plan — Summary Coverage</span>
          <span id="oplanStatusBadge" class="px-2 py-0.5 rounded bg-white border border-slate-300 text-[9.5px] font-bold text-slate-600">Siap</span>
        </div>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" onclick="window.refreshOperationalPlan()"
            class="px-2.5 py-0.5 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            ↻ Refresh
          </button>
          <button type="button" onclick="window.exportOperationalPlanExcel()"
            class="px-2.5 py-0.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="switchTab('utama')"
            class="px-2.5 py-0.5 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <!-- Summary Count Of Region by CH by WH & Total AMO -->
      <div id="oplanRegionSummaryBar" class="px-0.5 flex flex-wrap items-center gap-1.5 shrink-0"></div>

      <div class="relative flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-y-auto overflow-x-hidden shadow-xs">
        <div id="oplanLoading" class="hidden absolute inset-0 z-30 bg-white/85 flex items-center justify-center gap-2 text-[11px] font-extrabold text-[#2B547E]">
          <div class="w-6 h-6 rounded-full border-3 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span>Memuat Summary Coverage &amp; User Management...</span>
        </div>
        <table id="oplanTable" class="w-full table-fixed border-collapse text-[8.5px] leading-tight">
          <colgroup>
            <col style="width:8.8%;" />  <!-- WH (sedikit lebih lega) -->
            <col style="width:3.2%;" />  <!-- CH -->
            <col style="width:3.8%;" />  <!-- Region -->
            <col style="width:4.2%;" />  <!-- In-Out -->
            <col style="width:4.2%;" />  <!-- Unit -->
            <col style="width:0.6%;" />  <!-- Spacer tipis Unit <-> Tgt Opl -->
            <col style="width:5.0%;" />  <!-- Tgt Oplan -->
            <col style="width:4.8%;" />  <!-- Reg. Outlet (Map) -->
            <col style="width:4.4%;" />  <!-- Oplan vs RO -->
            <col style="width:4.6%;" />  <!-- %Ach -->
            <col style="width:0.6%;" />  <!-- Spacer tipis %Ach <-> Kpp Map -->
            <col style="width:5.0%;" />  <!-- Kpp (Map) -->
            <col style="width:4.2%;" />  <!-- Non Kpp -->
            <col style="width:0.6%;" />  <!-- Spacer tipis Non Kpp <-> Sen Gj -->
            <col style="width:3.15%;" /> <!-- Sen Gj -->
            <col style="width:3.15%;" /> <!-- Sel Gj -->
            <col style="width:3.15%;" /> <!-- Rab Gj -->
            <col style="width:3.15%;" /> <!-- Kam Gj -->
            <col style="width:3.15%;" /> <!-- Jum Gj -->
            <col style="width:3.15%;" /> <!-- Sab Gj -->
            <col style="width:4.1%;" />  <!-- Tot Gj -->
            <col style="width:3.15%;" /> <!-- Sen Gn -->
            <col style="width:3.15%;" /> <!-- Sel Gn -->
            <col style="width:3.15%;" /> <!-- Rab Gn -->
            <col style="width:3.15%;" /> <!-- Kam Gn -->
            <col style="width:3.15%;" /> <!-- Jum Gn -->
            <col style="width:3.15%;" /> <!-- Sab Gn -->
            <col style="width:4.1%;" />  <!-- Tot Gn -->
          </colgroup>
          <thead class="sticky top-0 z-20 select-none">
            <tr>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-0.5 py-1 text-center">WH</th>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-0.5 py-1 text-center">CH</th>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-0.5 py-1 text-center">Reg</th>
              <th class="border border-slate-300 bg-[#334155] text-white px-0.5 py-1 text-center">In-<br/>Out</th>
              <th class="border border-slate-300 bg-[#334155] text-white px-0.5 py-1 text-center">Unit</th>
              <th class="bg-[#F8FAFC] border-0 p-0"></th>
              <th class="border border-slate-300 bg-[#0F766E] text-white px-0.5 py-1 text-center">Tgt<br/>Opl</th>
              <th class="border border-slate-300 bg-[#1D4ED8] text-white px-0.5 py-1 text-center" title="Klik angka Reg Out untuk membuka Coverage Map">Reg<br/>Out</th>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-0.5 py-1 text-center">Opl<br/>vs RO</th>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-0.5 py-1 text-center">%Ach</th>
              <th class="bg-[#F8FAFC] border-0 p-0"></th>
              <th class="border border-slate-300 bg-[#047857] text-white px-0.5 py-1 text-center" title="Klik angka Kpp untuk membuka Map khusus KPP">Kpp<br/>Map</th>
              <th class="border border-slate-300 bg-[#475569] text-white px-0.5 py-1 text-center">Non<br/>Kpp</th>
              <th class="bg-[#F8FAFC] border-0 p-0"></th>
              ${CYCLE_GANJIL.map(c => `
                <th class="border border-slate-300 px-0.5 py-1 text-center text-[8px] leading-tight text-white bg-[#2563EB]" title="${c.fullLabel}">${c.label.replace('\n', '<br/>')}</th>
              `).join('')}
              <th class="border border-slate-300 px-0.5 py-1 text-center text-[8px] leading-tight text-white bg-[#1D4ED8] font-extrabold">Tot<br/>Gj</th>
              ${CYCLE_GENAP.map(c => `
                <th class="border border-slate-300 px-0.5 py-1 text-center text-[8px] leading-tight text-white bg-[#7C3AED]" title="${c.fullLabel}">${c.label.replace('\n', '<br/>')}</th>
              `).join('')}
              <th class="border border-slate-300 px-0.5 py-1 text-center text-[8px] leading-tight text-white bg-[#6D28D9] font-extrabold">Tot<br/>Gn</th>
            </tr>
          </thead>
          <tbody id="oplanTableBody">
            <tr><td colspan="${TOTAL_TABLE_COLS}" class="py-10 text-center text-slate-400 font-semibold">Memuat data...</td></tr>
          </tbody>
        </table>
      </div>
    `;
    mainEl.appendChild(sec);
  }

  function renderCycleCells(cycObj, isSummary = false, borderCls = 'border-slate-200') {
    const tGj = sumGanjil(cycObj);
    const tGn = sumGenap(cycObj);

    const ganjilHtml = CYCLE_GANJIL.map(c => {
      const val = cycObj[c.key] || 0;
      if (isSummary) {
        return `<td class="border ${borderCls} px-0.5 py-1 text-center font-mono">${fmtNum(val)}</td>`;
      }
      const bg = val > 0 ? 'bg-blue-50/70' : '';
      return `<td class="border ${borderCls} px-0.5 py-0.5 text-center font-mono ${bg} ${val > 0 ? 'text-slate-800 font-semibold' : 'text-slate-300'}">${val > 0 ? fmtNum(val) : ''}</td>`;
    }).join('');

    const totalGjHtml = isSummary
      ? `<td class="border ${borderCls} px-0.5 py-1 text-center font-mono font-extrabold bg-blue-200/60 text-blue-950">${fmtNum(tGj)}</td>`
      : `<td class="border ${borderCls} px-0.5 py-0.5 text-center font-mono font-extrabold bg-blue-100/70 text-blue-900">${tGj > 0 ? fmtNum(tGj) : ''}</td>`;

    const genapHtml = CYCLE_GENAP.map(c => {
      const val = cycObj[c.key] || 0;
      if (isSummary) {
        return `<td class="border ${borderCls} px-0.5 py-1 text-center font-mono">${fmtNum(val)}</td>`;
      }
      const bg = val > 0 ? 'bg-purple-50/70' : '';
      return `<td class="border ${borderCls} px-0.5 py-0.5 text-center font-mono ${bg} ${val > 0 ? 'text-slate-800 font-semibold' : 'text-slate-300'}">${val > 0 ? fmtNum(val) : ''}</td>`;
    }).join('');

    const totalGnHtml = isSummary
      ? `<td class="border ${borderCls} px-0.5 py-1 text-center font-mono font-extrabold bg-purple-200/60 text-purple-950">${fmtNum(tGn)}</td>`
      : `<td class="border ${borderCls} px-0.5 py-0.5 text-center font-mono font-extrabold bg-purple-100/70 text-purple-900">${tGn > 0 ? fmtNum(tGn) : ''}</td>`;

    return ganjilHtml + totalGjHtml + genapHtml + totalGnHtml;
  }

  function renderTable() {
    renderRegionSummaryBar();

    const tbody = document.getElementById('oplanTableBody');
    if (!tbody) return;
    const { regionRows, whTotals, chTotals, amoTotal } = summaryData;

    if (!regionRows.length) {
      tbody.innerHTML = `<tr><td colspan="${TOTAL_TABLE_COLS}" class="py-10 text-center text-slate-400">Belum ada data di cust_detail.</td></tr>`;
      return;
    }

    const spacerTd = `<td class="bg-[#F8FAFC] border-0 p-0"></td>`;
    let html = '';
    const whGroups = {};
    regionRows.forEach(r => {
      if (!whGroups[r.wh]) whGroups[r.wh] = [];
      whGroups[r.wh].push(r);
    });

    Object.keys(whGroups).sort().forEach(wh => {
      whGroups[wh].forEach(item => {
        const diff = item.ro - item.tgt;
        const diffCls = diff < 0 ? 'text-rose-600 font-bold' : (diff > 0 ? 'text-emerald-700 font-bold' : 'text-slate-500');
        const achStr = fmtAch(item.ro, item.tgt);
        html += `
          <tr class="hover:bg-sky-50">
            <td class="border border-slate-200 px-0.5 py-0.5 font-semibold text-slate-700 truncate" title="${esc(item.wh)}">${esc(item.wh)}</td>
            <td class="border border-slate-200 px-0.5 py-0.5 text-center font-bold text-slate-600 truncate">${esc(item.ch)}</td>
            <td class="border border-slate-200 px-0.5 py-0.5 text-center font-extrabold text-slate-800 truncate">${esc(item.region)}</td>
            <td class="border border-slate-200 px-0.5 py-0.5 text-center font-semibold text-slate-600 truncate">${esc(item.in_out)}</td>
            <td class="border border-slate-200 px-0.5 py-0.5 text-center font-semibold text-slate-700 truncate">${esc(item.unit)}</td>
            ${spacerTd}
            <td class="border border-slate-200 px-1 py-0.5 text-center relative group" data-tgt-key="${esc(item.key)}" data-tgt-val="${item.tgt}">
              <span class="font-mono font-bold text-slate-800 inline-block">${fmtNum(item.tgt)}</span>
              <button type="button" onclick="window.startEditOplanTarget(this)" title="Edit Target Oplan"
                class="absolute right-0.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 flex items-center justify-center rounded-xs text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer transition-colors">
                <svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 20h9"></path>
                  <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z"></path>
                </svg>
              </button>
            </td>
            <td class="border border-slate-200 px-0.5 py-0.5 text-center bg-blue-50/40">${renderRegOutMapBtn(item.ro, 'REGION', item.key, 'detail')}</td>
            <td class="border border-slate-200 px-1 py-0.5 text-center font-mono ${diffCls}">${diff > 0 ? '+' : ''}${fmtNum(diff)}</td>
            <td class="border border-slate-200 px-1 py-0.5 text-center font-mono font-bold text-slate-700">${achStr}</td>
            ${spacerTd}
            <td class="border border-slate-200 px-0.5 py-0.5 text-center bg-emerald-50/40">${renderKppMapBtn(item.kpp, 'REGION', item.key, 'detail')}</td>
            <td class="border border-slate-200 px-1 py-0.5 text-center font-mono font-semibold text-slate-600">${fmtNum(item.non_kpp)}</td>
            ${spacerTd}
            ${renderCycleCells(item.cycles, false, 'border-slate-200')}
          </tr>
        `;
      });

      const wt = whTotals.find(w => w.wh === wh);
      if (wt) {
        const diff = wt.ro - wt.tgt;
        const diffCls = diff < 0 ? 'text-rose-700' : 'text-emerald-800';
        html += `
          <tr class="bg-[#FEF08A] font-extrabold text-slate-900">
            <td colspan="5" class="border border-slate-400 px-1.5 py-1 text-right truncate">${esc(wt.wh)} TOTAL</td>
            ${spacerTd}
            <td class="border border-slate-400 px-1 py-1 text-center font-mono">${fmtNum(wt.tgt)}</td>
            <td class="border border-slate-400 px-0.5 py-1 text-center">${renderRegOutMapBtn(wt.ro, 'WH', wt.wh, 'wh')}</td>
            <td class="border border-slate-400 px-1 py-1 text-center font-mono ${diffCls}">${diff > 0 ? '+' : ''}${fmtNum(diff)}</td>
            <td class="border border-slate-400 px-1 py-1 text-center font-mono">${fmtAch(wt.ro, wt.tgt)}</td>
            ${spacerTd}
            <td class="border border-slate-400 px-0.5 py-1 text-center">${renderKppMapBtn(wt.kpp, 'WH', wt.wh, 'summary')}</td>
            <td class="border border-slate-400 px-1 py-1 text-center font-mono text-slate-800">${fmtNum(wt.non_kpp)}</td>
            ${spacerTd}
            ${renderCycleCells(wt.cycles, true, 'border-slate-400')}
          </tr>
        `;
      }
    });

    if (amoTotal) {
      const diff = amoTotal.ro - amoTotal.tgt;
      const diffCls = diff < 0 ? 'text-rose-700' : 'text-emerald-800';
      html += `
        <tr class="bg-[#BFDBFE] font-extrabold text-[#0F172A]">
          <td colspan="5" class="border border-slate-500 px-1.5 py-1.5 text-right truncate">TOTAL ${esc(amoTotal.label)}</td>
          ${spacerTd}
          <td class="border border-slate-500 px-1 py-1.5 text-center font-mono">${fmtNum(amoTotal.tgt)}</td>
          <td class="border border-slate-500 px-0.5 py-1 text-center">${renderRegOutMapBtn(amoTotal.ro, 'AMO', 'ALL', 'amo')}</td>
          <td class="border border-slate-500 px-1 py-1.5 text-center font-mono ${diffCls}">${diff > 0 ? '+' : ''}${fmtNum(diff)}</td>
          <td class="border border-slate-500 px-1 py-1.5 text-center font-mono">${fmtAch(amoTotal.ro, amoTotal.tgt)}</td>
          ${spacerTd}
          <td class="border border-slate-500 px-0.5 py-1 text-center">${renderKppMapBtn(amoTotal.kpp, 'AMO', 'ALL', 'summary')}</td>
          <td class="border border-slate-500 px-1 py-1.5 text-center font-mono text-slate-900">${fmtNum(amoTotal.non_kpp)}</td>
          ${spacerTd}
          ${renderCycleCells(amoTotal.cycles, true, 'border-slate-500')}
        </tr>
      `;
    }

    html += `<tr><td colspan="${TOTAL_TABLE_COLS}" class="h-2 bg-slate-100 border-x border-slate-300"></td></tr>`;
    html += `
      <tr class="bg-[#334155] text-white font-extrabold text-[8px]">
        <td colspan="5" class="border border-slate-400 px-1 py-1 text-center">SUB TOTAL BY CHANNEL</td>
        ${spacerTd}
        <td class="border border-slate-400 px-0.5 py-1 text-center">Tgt</td>
        <td class="border border-slate-400 px-0.5 py-1 text-center bg-[#1D4ED8]">RO Map</td>
        <td class="border border-slate-400 px-0.5 py-1 text-center">vs RO</td>
        <td class="border border-slate-400 px-0.5 py-1 text-center">%Ach</td>
        ${spacerTd}
        <td class="border border-slate-400 px-0.5 py-1 text-center bg-[#047857]">Kpp</td>
        <td class="border border-slate-400 px-0.5 py-1 text-center bg-[#475569]">Non</td>
        ${spacerTd}
        ${CYCLE_GANJIL.map(c => `<td class="border border-slate-400 px-0.5 py-1 text-center">${c.label.replace('\n', '<br/>')}</td>`).join('')}
        <td class="border border-slate-400 px-0.5 py-1 text-center bg-[#1D4ED8]">Tot<br/>Gj</td>
        ${CYCLE_GENAP.map(c => `<td class="border border-slate-400 px-0.5 py-1 text-center">${c.label.replace('\n', '<br/>')}</td>`).join('')}
        <td class="border border-slate-400 px-0.5 py-1 text-center bg-[#6D28D9]">Tot<br/>Gn</td>
      </tr>
    `;

    chTotals.forEach(ct => {
      const diff = ct.ro - ct.tgt;
      const diffCls = diff < 0 ? 'text-rose-600' : 'text-emerald-700';
      const badgeColor = PALETTE_CH[ct.ch] || '#475569';
      html += `
        <tr class="bg-[#FEF9C3] font-bold text-slate-900">
          <td colspan="5" class="border border-slate-400 px-1.5 py-1 text-right truncate">CHANNEL ${esc(ct.ch)} TOTAL</td>
          ${spacerTd}
          <td class="border border-slate-400 px-1 py-1 text-center font-mono">${fmtNum(ct.tgt)}</td>
          <td class="border border-slate-400 px-0.5 py-1 text-center">${renderRegOutMapBtn(ct.ro, 'CH', ct.ch, 'ch', badgeColor)}</td>
          <td class="border border-slate-400 px-1 py-1 text-center font-mono ${diffCls}">${diff > 0 ? '+' : ''}${fmtNum(diff)}</td>
          <td class="border border-slate-400 px-1 py-1 text-center font-mono">${fmtAch(ct.ro, ct.tgt)}</td>
          ${spacerTd}
          <td class="border border-slate-400 px-0.5 py-1 text-center">${renderKppMapBtn(ct.kpp, 'CH', ct.ch, 'summary')}</td>
          <td class="border border-slate-400 px-1 py-1 text-center font-mono text-slate-800">${fmtNum(ct.non_kpp)}</td>
          ${spacerTd}
          ${renderCycleCells(ct.cycles, true, 'border-slate-400')}
        </tr>
      `;
    });

    tbody.innerHTML = html;
  }

  // Simpan Target Oplan ke Cloudflare D1 (dengan fallback localStorage)
  window.updateOplanTarget = async function (key, rawVal) {
    const num = Math.max(0, Math.round(Number(rawVal) || 0));
    targetMap[key] = num;
    saveTargets();
    buildSummary();
    renderTable();

    try {
      const resp = await fetch(TARGETS_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SYNC_TOKEN}`
        },
        body: JSON.stringify({ target_key: key, target_val: num })
      });
      const res = await resp.json().catch(() => ({}));
      if (!resp.ok || res.success === false) {
        throw new Error(res.message || `HTTP ${resp.status}`);
      }
      if (typeof showToast === 'function') {
        showToast(`Target ${key.split('||').pop()} (${num}) tersimpan ke Cloudflare D1.`, 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') {
        showToast('Gagal menyimpan target ke D1: ' + err.message, 'error');
      }
    }
  };

  window.refreshOperationalPlan = async function () {
    const loader = document.getElementById('oplanLoading');
    const badge = document.getElementById('oplanStatusBadge');
    if (loader) loader.classList.remove('hidden');
    if (badge) badge.textContent = 'Loading...';

    try {
      const [custResp, orgResp, tgtResp] = await Promise.all([
        fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${ORG_API_URL}?_t=${Date.now()}`, { cache: 'no-store' }).catch(() => null),
        fetch(`${TARGETS_API_URL}?_t=${Date.now()}`, { cache: 'no-store' }).catch(() => null)
      ]);
      if (!custResp.ok) throw new Error(`HTTP ${custResp.status}`);
      const json = await custResp.json();
      allCustRows = Array.isArray(json?.rows) ? json.rows : [];

      if (orgResp && orgResp.ok) {
        const orgJson = await orgResp.json().catch(() => ({}));
        indexOrgUsers(orgJson?.users || []);
      }

      if (tgtResp && tgtResp.ok) {
        const tgtJson = await tgtResp.json().catch(() => ({}));
        if (tgtJson?.targets && typeof tgtJson.targets === 'object') {
          targetMap = { ...targetMap, ...tgtJson.targets };
          saveTargets();
        }
      }

      buildSummary();
      renderTable();
      if (badge) badge.textContent = `${fmtNum(allCustRows.length)} Outlet Terdaftar`;
    } catch (err) {
      if (badge) badge.textContent = 'Gagal memuat';
      if (typeof showToast === 'function') showToast('Gagal memuat Operational Plan: ' + err.message, 'error');
    } finally {
      if (loader) loader.classList.add('hidden');
    }
  };

  // =========================================================================
  // COVERAGE MAPS (FULL-SCREEN LEAFLET + BENANG LENGKUNG + FILTER CH + KPP ONLY)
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

  function ensureCoverageMapModal() {
    if (document.getElementById('oplanMapModal')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="oplanMapModal" class="hidden fixed inset-0 z-[100040] bg-slate-950 font-sans">
        <div class="w-screen h-screen flex flex-col bg-white overflow-hidden">
          <div class="px-4 py-2 bg-[#0F172A] text-white flex flex-wrap items-center justify-between gap-2 shrink-0 border-b border-slate-700">
            <div class="min-w-0">
              <div id="oplanMapTitle" class="font-extrabold text-xs truncate">Coverage Maps</div>
              <div id="oplanMapSub" class="text-[9.5px] text-sky-200 font-mono truncate"></div>
            </div>
            <div class="flex items-center gap-2 shrink-0 flex-wrap">
              <div id="oplanMapChFilterBar" class="hidden items-center gap-1 pr-2 mr-1 border-r border-slate-600"></div>
              <button type="button" onclick="window.fitOplanMapBounds()"
                class="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 border border-white/20 text-[10px] font-bold cursor-pointer">
                Fit Bounds
              </button>
              <button type="button" onclick="window.closeOplanCoverageMap()"
                class="w-7 h-7 rounded bg-white/10 hover:bg-rose-600 border border-white/20 text-white text-xs cursor-pointer">✕</button>
            </div>
          </div>
          <div class="flex-1 relative bg-slate-200">
            <div id="oplanLeafletMap" class="w-full h-full"></div>
            <div id="oplanMapLegend" class="absolute bottom-3 left-3 z-[500] px-3 py-2 rounded-md bg-white/95 border border-slate-300 shadow text-[9.5px] font-bold text-slate-700 max-w-[75vw] max-h-28 overflow-y-auto flex flex-wrap gap-x-3 gap-y-1.5"></div>
          </div>
        </div>
      </div>
    `);
  }

  function buildCurvedLatLngs(p1, p2, curvature = 0.14, segments = 10) {
    const dLat = p2.lat - p1.lat;
    const dLng = p2.lng - p1.lng;
    const midLat = (p1.lat + p2.lat) / 2;
    const midLng = (p1.lng + p2.lng) / 2;
    const ctrlLat = midLat - dLng * curvature;
    const ctrlLng = midLng + dLat * curvature;
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const omt = 1 - t;
      pts.push([
        omt * omt * p1.lat + 2 * omt * t * ctrlLat + t * t * p2.lat,
        omt * omt * p1.lng + 2 * omt * t * ctrlLng + t * t * p2.lng
      ]);
    }
    return pts;
  }

  function renderMapChFilterButtons(baseRows) {
    const bar = document.getElementById('oplanMapChFilterBar');
    if (!bar) return;

    if (currentMapScope !== 'WH') {
      bar.classList.add('hidden');
      bar.classList.remove('flex');
      bar.innerHTML = '';
      return;
    }

    const chCounts = new Map();
    for (let i = 0; i < baseRows.length; i++) {
      const ch = normChLabel(baseRows[i].ch);
      chCounts.set(ch, (chCounts.get(ch) || 0) + 1);
    }

    const sortedChs = [...chCounts.keys()].sort((a, b) => (CH_ORDER[a] || 9) - (CH_ORDER[b] || 9) || a.localeCompare(b));
    const options = [{ key: 'ALL', label: 'ALL', count: baseRows.length, color: '#334155' }]
      .concat(sortedChs.map(ch => ({
        key: ch,
        label: ch,
        count: chCounts.get(ch) || 0,
        color: PALETTE_CH[ch] || '#475569'
      })));

    bar.innerHTML = options.map(opt => {
      const active = currentMapChFilter === opt.key;
      const style = active
        ? `background:${opt.color};border-color:#FFFFFF;color:#FFFFFF;`
        : 'background:rgba(255,255,255,0.08);border-color:rgba(255,255,255,0.22);color:#CBD5E1;';
      return `
        <button type="button" data-map-ch="${esc(opt.key)}"
          onclick="window.setOplanMapChFilter(this.dataset.mapCh)"
          style="${style}"
          class="px-2 py-0.5 rounded border text-[9.5px] font-bold cursor-pointer transition-colors hover:opacity-95 whitespace-nowrap">
          ${esc(opt.label)} <span class="opacity-80 font-mono">(${fmtNum(opt.count)})</span>
        </button>
      `;
    }).join('');

    bar.classList.remove('hidden');
    bar.classList.add('flex');
  }

  window.setOplanMapChFilter = function (chKey) {
    currentMapChFilter = chKey || 'ALL';
    if (currentMapScope) {
      window.openOplanCoverageMap(currentMapScope, currentMapValue, true, currentMapKppOnly);
    }
  };

  window.fitOplanMapBounds = function () {
    if (oplanLeafletMap && oplanLastBounds && oplanLastBounds.length > 0) {
      oplanLeafletMap.fitBounds(oplanLastBounds, { padding: [40, 40], maxZoom: 16 });
    }
  };

  window.closeOplanCoverageMap = function () {
    const m = document.getElementById('oplanMapModal');
    if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
  };

  window.openOplanCoverageMap = async function (scope, value, keepChFilter = false, kppOnly = false) {
    ensureCoverageMapModal();
    if (!keepChFilter || currentMapScope !== scope || currentMapValue !== value) {
      currentMapChFilter = 'ALL';
    }
    currentMapScope = scope;
    currentMapValue = value;
    currentMapKppOnly = Boolean(kppOnly);

    const modal = document.getElementById('oplanMapModal');
    const titleEl = document.getElementById('oplanMapTitle');
    const subEl = document.getElementById('oplanMapSub');
    const legendEl = document.getElementById('oplanMapLegend');

    let baseRows = [];
    let targetRows = [];
    let title = 'Coverage Maps';
    let groupModeLabel = '';
    let groupKeyFn = () => 'ALL';
    let activePalette = PALETTE_WH;
    const kppTag = currentMapKppOnly ? ' • KPP ONLY' : '';

    if (scope === 'REGION') {
      const found = summaryData.regionRows.find(r => r.key === value);
      baseRows = found ? found.rows : [];
      if (currentMapKppOnly) baseRows = baseRows.filter(isKppOutlet);
      targetRows = baseRows;
      title = `Coverage Map — Region ${found?.region || value} (${found?.wh || ''})${kppTag}`;
      groupModeLabel = 'Warna per Cycle';
      groupKeyFn = (r) => normCycle(r.cycle) || 'TANPA CYCLE';
      activePalette = PALETTE_CYCLE;
    } else if (scope === 'WH') {
      const found = summaryData.whTotals.find(w => w.wh === value);
      baseRows = found ? found.rows : [];
      if (currentMapKppOnly) baseRows = baseRows.filter(isKppOutlet);
      targetRows = currentMapChFilter === 'ALL'
        ? baseRows
        : baseRows.filter(r => normChLabel(r.ch) === currentMapChFilter);
      const chSuffix = currentMapChFilter === 'ALL' ? '' : ` • CH: ${currentMapChFilter}`;
      title = `Coverage Map — Warehouse ${value}${chSuffix}${kppTag}`;
      groupModeLabel = 'Warna per Region';
      groupKeyFn = (r) => String(r.region || '-').trim().toUpperCase();
      activePalette = PALETTE_REGION;
    } else if (scope === 'CH') {
      const found = summaryData.chTotals.find(c => c.ch === value);
      baseRows = found ? found.rows : [];
      if (currentMapKppOnly) baseRows = baseRows.filter(isKppOutlet);
      targetRows = baseRows;
      title = `Coverage Map — Channel ${value}${kppTag}`;
      groupModeLabel = 'Warna per Region';
      groupKeyFn = (r) => String(r.region || '-').trim().toUpperCase();
      activePalette = PALETTE_REGION;
    } else {
      baseRows = summaryData.amoTotal ? summaryData.amoTotal.rows : allCustRows;
      if (currentMapKppOnly) baseRows = baseRows.filter(isKppOutlet);
      targetRows = baseRows;
      title = `Coverage Map — Total ${summaryData.amoTotal?.label || 'AMO'}${kppTag}`;
      groupModeLabel = 'Warna per WH';
      groupKeyFn = (r) => String(r.ws_name || 'UNKNOWN_WH').trim().toUpperCase();
      activePalette = PALETTE_WH;
    }

    renderMapChFilterButtons(baseRows);

    const pts = [];
    const groups = new Map();
    for (let i = 0; i < targetRows.length; i++) {
      const row = targetRows[i];
      const c = parseLatlong(row.latlong);
      if (!c) continue;
      const gKey = groupKeyFn(row);
      const pt = { row, lat: c.lat, lng: c.lng, gKey };
      pts.push(pt);
      if (!groups.has(gKey)) groups.set(gKey, []);
      groups.get(gKey).push(pt);
    }

    let sortedKeys = [...groups.keys()];
    if (scope === 'REGION') {
      const cycOrder = new Map(CYCLE_COLS.map((c, idx) => [c.key, idx]));
      sortedKeys.sort((a, b) => (cycOrder.get(a) ?? 99) - (cycOrder.get(b) ?? 99) || a.localeCompare(b));
    } else {
      sortedKeys.sort((a, b) => a.localeCompare(b));
    }

    const colorMap = buildSequentialColorMap(sortedKeys, activePalette);

    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = `${fmtNum(targetRows.length)} total outlet • ${fmtNum(pts.length)} titik GPS • ${groupModeLabel} (${sortedKeys.length})`;
    if (legendEl) {
      legendEl.innerHTML = sortedKeys.map(gKey => {
        const col = colorMap.get(gKey);
        const cnt = groups.get(gKey)?.length || 0;
        return `<span class="flex items-center gap-1.5 whitespace-nowrap"><span style="background:${col};" class="w-4 h-0.5 inline-block"></span>${esc(gKey)} <span class="text-slate-400 font-normal">(${cnt})</span></span>`;
      }).join('');
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');

    const ok = await ensureLeafletLoaded();
    if (!ok) return;

    if (!oplanLeafletMap) {
      oplanLeafletMap = window.L.map('oplanLeafletMap', { zoomControl: true }).setView([-2.5, 115.5], 8);
      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      }).addTo(oplanLeafletMap);
      oplanLayerGroup = window.L.layerGroup().addTo(oplanLeafletMap);
    }

    oplanLayerGroup.clearLayers();
    const bounds = [];

    sortedKeys.forEach(gKey => {
      const groupPts = groups.get(gKey) || [];
      const col = colorMap.get(gKey);

      groupPts.sort((a, b) => a.lat - b.lat || a.lng - b.lng);
      for (let i = 0; i < groupPts.length; i++) {
        bounds.push([groupPts[i].lat, groupPts[i].lng]);
        if (i < groupPts.length - 1) {
          const curved = buildCurvedLatLngs(groupPts[i], groupPts[i + 1], 0.14, 8);
          window.L.polyline(curved, {
            color: col,
            weight: 0.9,
            opacity: 0.68,
            interactive: false
          }).addTo(oplanLayerGroup);
        }
      }

      groupPts.forEach(p => {
        window.L.circleMarker([p.lat, p.lng], {
          radius: 2.8,
          fillColor: col,
          color: '#FFFFFF',
          weight: 0.6,
          fillOpacity: 0.92
        }).bindPopup(`
          <div style="font-size:10.5px;line-height:1.35;">
            <b>${esc(p.row.company || '-')}</b> (${esc(p.row.customer || '-')})<br/>
            ${esc(p.row.ws_name || '-')} • ${esc(normChLabel(p.row.ch))} • ${esc(p.row.region || '-')}<br/>
            <span style="color:#64748b;">Status: ${esc(p.row.kpp_status || '-')} • Cycle: ${esc(p.row.cycle || '-')}</span>
          </div>
        `).addTo(oplanLayerGroup);
      });
    });

    oplanLastBounds = bounds;
    setTimeout(() => {
      oplanLeafletMap.invalidateSize();
      if (bounds.length > 0) oplanLeafletMap.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
    }, 120);
  };

  // =========================================================================
  // EXPORT EXCEL
  // =========================================================================
  window.exportOperationalPlanExcel = function () {
    if (typeof XLSX === 'undefined') {
      if (typeof showToast === 'function') showToast('Library Excel (XLSX) belum tersedia.', 'warning');
      return;
    }
    const header = [
      'Group', 'WH', 'CH', 'Region', 'In-Out', 'Unit',
      'Tgt Oplan', 'Register Outlet', 'Oplan vs RO', '%Ach', 'Kpp', 'Non Kpp',
      ...CYCLE_GANJIL.map(c => c.key), 'TOTAL GANJIL',
      ...CYCLE_GENAP.map(c => c.key), 'TOTAL GENAP'
    ];
    const aoa = [header];

    summaryData.regionRows.forEach(r => {
      aoa.push([
        'DETAIL', r.wh, r.ch, r.region, r.in_out, r.unit,
        r.tgt, r.ro, r.ro - r.tgt, fmtAch(r.ro, r.tgt), r.kpp, r.non_kpp,
        ...CYCLE_GANJIL.map(c => r.cycles[c.key] || 0), sumGanjil(r.cycles),
        ...CYCLE_GENAP.map(c => r.cycles[c.key] || 0), sumGenap(r.cycles)
      ]);
    });
    summaryData.whTotals.forEach(w => {
      aoa.push([
        'SUBTOTAL WH', w.wh, '', '', '', '',
        w.tgt, w.ro, w.ro - w.tgt, fmtAch(w.ro, w.tgt), w.kpp, w.non_kpp,
        ...CYCLE_GANJIL.map(c => w.cycles[c.key] || 0), sumGanjil(w.cycles),
        ...CYCLE_GENAP.map(c => w.cycles[c.key] || 0), sumGenap(w.cycles)
      ]);
    });
    summaryData.chTotals.forEach(ch => {
      aoa.push([
        'SUBTOTAL CH', '', ch.ch, '', '', '',
        ch.tgt, ch.ro, ch.ro - ch.tgt, fmtAch(ch.ro, ch.tgt), ch.kpp, ch.non_kpp,
        ...CYCLE_GANJIL.map(c => ch.cycles[c.key] || 0), sumGanjil(ch.cycles),
        ...CYCLE_GENAP.map(c => ch.cycles[c.key] || 0), sumGenap(ch.cycles)
      ]);
    });
    if (summaryData.amoTotal) {
      const a = summaryData.amoTotal;
      aoa.push([
        'TOTAL AMO', a.label, '', '', '', '',
        a.tgt, a.ro, a.ro - a.tgt, fmtAch(a.ro, a.tgt), a.kpp, a.non_kpp,
        ...CYCLE_GANJIL.map(c => a.cycles[c.key] || 0), sumGanjil(a.cycles),
        ...CYCLE_GENAP.map(c => a.cycles[c.key] || 0), sumGenap(a.cycles)
      ]);
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Operational_Plan');
    XLSX.writeFile(wb, `Operational_Plan_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // =========================================================================
  // BUKA TAB & AUTO-SISIPKAN MENU DI BAWAH "Cust Detail Inquiry"
  // =========================================================================
  window.openOperationalPlan = function () {
    injectSection();
    if (typeof window.closeOrgTableModule === 'function') window.closeOrgTableModule();
    if (typeof window.closeOrgChartModule === 'function') window.closeOrgChartModule();

    ['tab-database', 'tab-mymenu-viewer', 'tab-salesdetail', 'tab-salesreport', 'tab-depstock', 'tab-distdetail', 'tab-product-mnt'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
    ['utama', 'customer', 'laporan', 'profile'].forEach(t => {
      const el = document.getElementById(`tab-${t}`);
      if (el) el.classList.add('hidden');
    });

    const sec = document.getElementById('tab-oplan');
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }

    const bc = document.getElementById('gnisBreadcrumbTitle');
    if (bc) bc.textContent = '[SMSAA002M2] Customer Data MNT. > Operational Plan.';

    window.refreshOperationalPlan();
  };

  function injectSidebarSubmenu() {
    if (document.getElementById('menu-operational-plan')) return;
    const candidates = Array.from(document.querySelectorAll('a, button, li, div, span'));
    const anchor = candidates.find(el => {
      const txt = (el.textContent || '').trim();
      return txt === 'Cust Detail Inquiry' && el.children.length === 0;
    });
    if (!anchor) return;

    const row = anchor.closest('li, button, a') || anchor.parentElement;
    if (!row || !row.parentElement) return;

    const clone = row.cloneNode(true);
    clone.id = 'menu-operational-plan';
    clone.classList.remove('bg-[#DCEEFF]', 'text-[#1E56A0]', 'font-bold');

    const textNode = Array.from(clone.querySelectorAll('*')).find(el => (el.textContent || '').trim() === 'Cust Detail Inquiry' && el.children.length === 0);
    if (textNode) {
      textNode.textContent = 'Operational Plan';
    } else {
      clone.textContent = 'Operational Plan';
    }

    clone.onclick = function (e) {
      e.preventDefault();
      e.stopPropagation();
      window.openOperationalPlan();
    };
    row.parentElement.insertBefore(clone, row.nextSibling);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') window.closeOplanCoverageMap();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectSidebarSubmenu);
  } else {
    injectSidebarSubmenu();
  }
  setTimeout(injectSidebarSubmenu, 1200);
})();