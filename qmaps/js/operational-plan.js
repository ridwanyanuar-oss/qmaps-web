// =========================================================================
// QMAPS MODULE: OPERATIONAL PLAN — SUMMARY COVERAGE & COVERAGE MAPS
// File: qmaps/js/operational-plan.js
// =========================================================================
(function () {
  if (window.__QMAPS_OPERATIONAL_PLAN_LOADED__) return;
  window.__QMAPS_OPERATIONAL_PLAN_LOADED__ = true;

  const API_URL = '/api/cust_detail';
  const STORAGE_KEY = 'qmaps_oplan_targets_v1';

  const CYCLE_COLS = [
    { key: 'SENIN GANJIL', label: 'Senin\nGanjil', group: 'ganjil' },
    { key: 'SELASA GANJIL', label: 'Selasa\nGanjil', group: 'ganjil' },
    { key: 'RABU GANJIL', label: 'Rabu\nGanjil', group: 'ganjil' },
    { key: 'KAMIS GANJIL', label: 'Kamis\nGanjil', group: 'ganjil' },
    { key: 'JUMAT GANJIL', label: 'Jumat\nGanjil', group: 'ganjil' },
    { key: 'SABTU GANJIL', label: 'Sabtu\nGanjil', group: 'ganjil' },
    { key: 'SENIN GENAP', label: 'Senin\nGenap', group: 'genap' },
    { key: 'SELASA GENAP', label: 'Selasa\nGenap', group: 'genap' },
    { key: 'RABU GENAP', label: 'Rabu\nGenap', group: 'genap' },
    { key: 'KAMIS GENAP', label: 'Kamis\nGenap', group: 'genap' },
    { key: 'JUMAT GENAP', label: 'Jumat\nGenap', group: 'genap' },
    { key: 'SABTU GENAP', label: 'Sabtu\nGenap', group: 'genap' }
  ];

  // Palet warna kontras tinggi (dipakai berurutan berdasarkan index unik agar tidak bentrok)
  const PALETTE_WH = [
    '#2563EB', // Biru
    '#D97706', // Oranye/Amber
    '#059669', // Hijau Emerald
    '#DC2626', // Merah
    '#7C3AED', // Ungu
    '#0891B2', // Cyan
    '#DB2777', // Pink
    '#4F46E5'  // Indigo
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

  let allCustRows = [];
  let summaryData = { regionRows: [], whTotals: [], chTotals: [], amoTotal: null };
  let targetMap = loadTargets();
  let oplanLeafletMap = null;
  let oplanLayerGroup = null;
  let oplanLastBounds = null;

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

  // =========================================================================
  // HITUNG SUMMARY COVERAGE DARI CUST_DETAIL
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
      cycles: emptyCycles(),
      rows: []
    };

    for (let i = 0; i < allCustRows.length; i++) {
      const r = allCustRows[i];
      const wh = String(r.ws_name || 'UNKNOWN_WH').trim().toUpperCase();
      const ch = normChLabel(r.ch);
      const region = String(r.region || '-').trim().toUpperCase();
      const cyc = normCycle(r.cycle);

      const rk = getTargetKey(wh, ch, region);
      if (!regMap.has(rk)) {
        regMap.set(rk, {
          key: rk,
          wh,
          ch,
          region,
          ro: 0,
          tgt: Number(targetMap[rk] ?? 0) || 0,
          cycles: emptyCycles(),
          rows: []
        });
      }
      const regItem = regMap.get(rk);
      regItem.ro += 1;
      if (cyc) regItem.cycles[cyc] += 1;
      regItem.rows.push(r);

      if (!whMap.has(wh)) {
        whMap.set(wh, { wh, ro: 0, tgt: 0, cycles: emptyCycles(), rows: [] });
      }
      const whItem = whMap.get(wh);
      whItem.ro += 1;
      if (cyc) whItem.cycles[cyc] += 1;
      whItem.rows.push(r);

      if (!chMap.has(ch)) {
        chMap.set(ch, { ch, ro: 0, tgt: 0, cycles: emptyCycles(), rows: [] });
      }
      const chItem = chMap.get(ch);
      chItem.ro += 1;
      if (cyc) chItem.cycles[cyc] += 1;
      chItem.rows.push(r);

      amoTotal.ro += 1;
      if (cyc) amoTotal.cycles[cyc] += 1;
      amoTotal.rows.push(r);
    }

    const chOrder = { 'WS': 1, 'MO': 2, 'RT': 3 };
    const regionRows = [...regMap.values()].sort((a, b) => {
      const w = a.wh.localeCompare(b.wh);
      if (w !== 0) return w;
      const c = (chOrder[a.ch] || 9) - (chOrder[b.ch] || 9);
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
    const chTotals = [...chMap.values()].sort((a, b) => (chOrder[a.ch] || 9) - (chOrder[b.ch] || 9));

    summaryData = { regionRows, whTotals, chTotals, amoTotal };
  }

  // =========================================================================
  // INJECT UI TAB #tab-oplan
  // =========================================================================
  function injectSection() {
    if (document.getElementById('tab-oplan')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const sec = document.createElement('section');
    sec.id = 'tab-oplan';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-2">
          <span class="text-[11px] font-extrabold text-[#2B547E]">🗺️ Operational Plan — Summary Coverage</span>
          <span id="oplanStatusBadge" class="px-2 py-0.5 rounded bg-white border border-slate-300 text-[9.5px] font-bold text-slate-600">Siap</span>
        </div>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" onclick="window.refreshOperationalPlan()"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            ↻ Refresh
          </button>
          <button type="button" onclick="window.exportOperationalPlanExcel()"
            class="px-2.5 py-1 bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <div class="px-1 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600 shrink-0">
        <span>※ Kolom <b>Tgt Oplan</b> dapat diedit manual (tersimpan otomatis). Kolom lainnya <i>read-only</i> dari <b>Cust Detail Inquiry</b>.</span>
        <span class="font-bold text-blue-700">Map: AMO = beda WH • WH/CH = beda Region • Region = beda Cycle.</span>
      </div>

      <div class="relative flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-auto shadow-xs">
        <div id="oplanLoading" class="hidden absolute inset-0 z-30 bg-white/85 flex items-center justify-center gap-2 text-[11px] font-extrabold text-[#2B547E]">
          <div class="w-6 h-6 rounded-full border-3 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span>Memuat Summary Coverage dari cust_detail...</span>
        </div>
        <table id="oplanTable" class="w-full border-collapse text-[10px] whitespace-nowrap">
          <thead class="sticky top-0 z-20 select-none">
            <tr>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-2 py-1.5 text-center">WH</th>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-2 py-1.5 text-center">CH</th>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-2 py-1.5 text-center">Region</th>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-1.5 py-1.5 text-center">Map</th>
              <th class="border border-slate-300 bg-[#0F766E] text-white px-2 py-1.5 text-center">Tgt<br/>Oplan</th>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-2 py-1.5 text-center">Oplan<br/>vs RO</th>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-2 py-1.5 text-center">Register<br/>Outlet</th>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-2 py-1.5 text-center">%Ach</th>
              ${CYCLE_COLS.map(c => `
                <th class="border border-slate-300 px-1.5 py-1 text-center text-[9.5px] leading-tight text-white ${c.group === 'ganjil' ? 'bg-[#2563EB]' : 'bg-[#7C3AED]'}">${c.label.replace('\n', '<br/>')}</th>
              `).join('')}
            </tr>
          </thead>
          <tbody id="oplanTableBody">
            <tr><td colspan="20" class="py-10 text-center text-slate-400 font-semibold">Memuat data...</td></tr>
          </tbody>
        </table>
      </div>
    `;
    mainEl.appendChild(sec);
  }

  function renderTable() {
    const tbody = document.getElementById('oplanTableBody');
    if (!tbody) return;
    const { regionRows, whTotals, chTotals, amoTotal } = summaryData;

    if (!regionRows.length) {
      tbody.innerHTML = `<tr><td colspan="20" class="py-10 text-center text-slate-400">Belum ada data di cust_detail.</td></tr>`;
      return;
    }

    const cycleCells = (cycObj) => CYCLE_COLS.map(c => {
      const val = cycObj[c.key] || 0;
      const bg = val > 0 ? (c.group === 'ganjil' ? 'bg-blue-50/70' : 'bg-purple-50/70') : '';
      return `<td class="border border-slate-200 px-1.5 py-0.5 text-center font-mono ${bg} ${val > 0 ? 'text-slate-800 font-semibold' : 'text-slate-300'}">${val > 0 ? val : ''}</td>`;
    }).join('');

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
            <td class="border border-slate-200 px-2 py-0.5 font-semibold text-slate-700">${esc(item.wh)}</td>
            <td class="border border-slate-200 px-2 py-0.5 text-center font-bold text-slate-600">${esc(item.ch)}</td>
            <td class="border border-slate-200 px-2 py-0.5 text-center font-extrabold text-slate-800">${esc(item.region)}</td>
            <td class="border border-slate-200 px-1 py-0.5 text-center">
              <button type="button" onclick="window.openOplanCoverageMap('REGION', '${esc(item.key)}')"
                class="px-1.5 py-0.5 rounded bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-300 text-[9px] font-bold cursor-pointer transition-colors">Map</button>
            </td>
            <td class="border border-slate-200 px-1 py-0.5 text-center bg-teal-50/40">
              <input type="number" min="0" value="${item.tgt}" data-tgt-key="${esc(item.key)}"
                onchange="window.updateOplanTarget(this.dataset.tgtKey, this.value)"
                class="w-14 px-1 py-0.5 text-right font-mono font-bold bg-white border border-teal-300 rounded-xs focus:outline-none focus:border-blue-500" />
            </td>
            <td class="border border-slate-200 px-2 py-0.5 text-right font-mono ${diffCls}">${diff > 0 ? '+' : ''}${fmtNum(diff)}</td>
            <td class="border border-slate-200 px-2 py-0.5 text-right font-mono font-bold text-slate-800">${fmtNum(item.ro)}</td>
            <td class="border border-slate-200 px-2 py-0.5 text-right font-mono font-bold text-slate-700">${achStr}</td>
            ${cycleCells(item.cycles)}
          </tr>
        `;
      });

      const wt = whTotals.find(w => w.wh === wh);
      if (wt) {
        const diff = wt.ro - wt.tgt;
        const diffCls = diff < 0 ? 'text-rose-700' : 'text-emerald-800';
        html += `
          <tr class="bg-[#FEF08A] font-extrabold text-slate-900">
            <td colspan="3" class="border border-slate-400 px-2 py-1 text-right">${esc(wt.wh)} TOTAL</td>
            <td class="border border-slate-400 px-1 py-1 text-center">
              <button type="button" onclick="window.openOplanCoverageMap('WH', '${esc(wt.wh)}')"
                class="px-1.5 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[9px] font-bold cursor-pointer">Map WH</button>
            </td>
            <td class="border border-slate-400 px-2 py-1 text-right font-mono">${fmtNum(wt.tgt)}</td>
            <td class="border border-slate-400 px-2 py-1 text-right font-mono ${diffCls}">${diff > 0 ? '+' : ''}${fmtNum(diff)}</td>
            <td class="border border-slate-400 px-2 py-1 text-right font-mono">${fmtNum(wt.ro)}</td>
            <td class="border border-slate-400 px-2 py-1 text-right font-mono">${fmtAch(wt.ro, wt.tgt)}</td>
            ${CYCLE_COLS.map(c => `<td class="border border-slate-400 px-1.5 py-1 text-center font-mono">${wt.cycles[c.key] || 0}</td>`).join('')}
          </tr>
        `;
      }
    });

    if (amoTotal) {
      const diff = amoTotal.ro - amoTotal.tgt;
      const diffCls = diff < 0 ? 'text-rose-700' : 'text-emerald-800';
      html += `
        <tr class="bg-[#BFDBFE] font-extrabold text-[#0F172A]">
          <td colspan="3" class="border border-slate-500 px-2 py-1.5 text-right">TOTAL ${esc(amoTotal.label)}</td>
          <td class="border border-slate-500 px-1 py-1 text-center">
            <button type="button" onclick="window.openOplanCoverageMap('AMO', 'ALL')"
              class="px-1.5 py-0.5 rounded bg-[#1E3A5F] hover:bg-blue-700 text-white text-[9px] font-bold cursor-pointer">Map AMO</button>
          </td>
          <td class="border border-slate-500 px-2 py-1.5 text-right font-mono">${fmtNum(amoTotal.tgt)}</td>
          <td class="border border-slate-500 px-2 py-1.5 text-right font-mono ${diffCls}">${diff > 0 ? '+' : ''}${fmtNum(diff)}</td>
          <td class="border border-slate-500 px-2 py-1.5 text-right font-mono">${fmtNum(amoTotal.ro)}</td>
          <td class="border border-slate-500 px-2 py-1.5 text-right font-mono">${fmtAch(amoTotal.ro, amoTotal.tgt)}</td>
          ${CYCLE_COLS.map(c => `<td class="border border-slate-500 px-1.5 py-1.5 text-center font-mono">${amoTotal.cycles[c.key] || 0}</td>`).join('')}
        </tr>
      `;
    }

    html += `<tr><td colspan="20" class="h-3 bg-slate-100 border-x border-slate-300"></td></tr>`;
    html += `
      <tr class="bg-[#334155] text-white font-extrabold text-[10px]">
        <td colspan="3" class="border border-slate-400 px-2 py-1 text-center">SUB TOTAL BY CHANNEL</td>
        <td class="border border-slate-400 px-1 py-1 text-center">Map</td>
        <td class="border border-slate-400 px-2 py-1 text-right">Tgt Oplan</td>
        <td class="border border-slate-400 px-2 py-1 text-right">Oplan vs RO</td>
        <td class="border border-slate-400 px-2 py-1 text-right">Register Outlet</td>
        <td class="border border-slate-400 px-2 py-1 text-right">%Ach</td>
        ${CYCLE_COLS.map(c => `<td class="border border-slate-400 px-1 py-1 text-center text-[9px]">${c.label.split('\n')[0].slice(0, 3)} ${c.group === 'ganjil' ? 'Gj' : 'Gn'}</td>`).join('')}
      </tr>
    `;

    chTotals.forEach(ct => {
      const diff = ct.ro - ct.tgt;
      const diffCls = diff < 0 ? 'text-rose-600' : 'text-emerald-700';
      const badgeColor = PALETTE_CH[ct.ch] || '#475569';
      html += `
        <tr class="bg-[#FEF9C3] font-bold text-slate-900">
          <td colspan="3" class="border border-slate-400 px-2 py-1 text-right">CHANNEL ${esc(ct.ch)} TOTAL</td>
          <td class="border border-slate-400 px-1 py-1 text-center">
            <button type="button" onclick="window.openOplanCoverageMap('CH', '${esc(ct.ch)}')"
              style="background:${badgeColor};"
              class="px-1.5 py-0.5 rounded text-white text-[9px] font-bold cursor-pointer hover:opacity-90">Map CH</button>
          </td>
          <td class="border border-slate-400 px-2 py-1 text-right font-mono">${fmtNum(ct.tgt)}</td>
          <td class="border border-slate-400 px-2 py-1 text-right font-mono ${diffCls}">${diff > 0 ? '+' : ''}${fmtNum(diff)}</td>
          <td class="border border-slate-400 px-2 py-1 text-right font-mono">${fmtNum(ct.ro)}</td>
          <td class="border border-slate-400 px-2 py-1 text-right font-mono">${fmtAch(ct.ro, ct.tgt)}</td>
          ${CYCLE_COLS.map(c => `<td class="border border-slate-400 px-1.5 py-1 text-center font-mono">${ct.cycles[c.key] || 0}</td>`).join('')}
        </tr>
      `;
    });

    tbody.innerHTML = html;
  }

  window.updateOplanTarget = function (key, rawVal) {
    const num = Math.max(0, Math.round(Number(rawVal) || 0));
    targetMap[key] = num;
    saveTargets();
    buildSummary();
    renderTable();
  };

  window.refreshOperationalPlan = async function () {
    const loader = document.getElementById('oplanLoading');
    const badge = document.getElementById('oplanStatusBadge');
    if (loader) loader.classList.remove('hidden');
    if (badge) badge.textContent = 'Loading...';

    try {
      const resp = await fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      allCustRows = Array.isArray(json?.rows) ? json.rows : [];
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
  // COVERAGE MAPS (FULL-SCREEN LEAFLET + BENANG LENGKUNG BERBEDA WARNA)
  // AMO    -> Beda WH beda warna
  // WH / CH -> Beda Region beda warna
  // REGION -> Beda Cycle beda warna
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
          <div class="px-4 py-2 bg-[#0F172A] text-white flex items-center justify-between gap-2 shrink-0 border-b border-slate-700">
            <div class="min-w-0">
              <div id="oplanMapTitle" class="font-extrabold text-xs truncate">Coverage Maps</div>
              <div id="oplanMapSub" class="text-[9.5px] text-sky-200 font-mono truncate"></div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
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

  window.fitOplanMapBounds = function () {
    if (oplanLeafletMap && oplanLastBounds && oplanLastBounds.length > 0) {
      oplanLeafletMap.fitBounds(oplanLastBounds, { padding: [40, 40], maxZoom: 16 });
    }
  };

  window.closeOplanCoverageMap = function () {
    const m = document.getElementById('oplanMapModal');
    if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
  };

  window.openOplanCoverageMap = async function (scope, value) {
    ensureCoverageMapModal();
    const modal = document.getElementById('oplanMapModal');
    const titleEl = document.getElementById('oplanMapTitle');
    const subEl = document.getElementById('oplanMapSub');
    const legendEl = document.getElementById('oplanMapLegend');

    let targetRows = [];
    let title = 'Coverage Maps';
    let groupModeLabel = '';
    let groupKeyFn = () => 'ALL';
    let activePalette = PALETTE_WH;

    if (scope === 'REGION') {
      const found = summaryData.regionRows.find(r => r.key === value);
      targetRows = found ? found.rows : [];
      title = `Coverage Map — Region ${found?.region || value} (${found?.wh || ''})`;
      groupModeLabel = 'Warna per Cycle';
      groupKeyFn = (r) => normCycle(r.cycle) || 'TANPA CYCLE';
      activePalette = PALETTE_CYCLE;
    } else if (scope === 'WH') {
      const found = summaryData.whTotals.find(w => w.wh === value);
      targetRows = found ? found.rows : [];
      title = `Coverage Map — Warehouse ${value}`;
      groupModeLabel = 'Warna per Region';
      groupKeyFn = (r) => String(r.region || '-').trim().toUpperCase();
      activePalette = PALETTE_REGION;
    } else if (scope === 'CH') {
      const found = summaryData.chTotals.find(c => c.ch === value);
      targetRows = found ? found.rows : [];
      title = `Coverage Map — Channel ${value}`;
      groupModeLabel = 'Warna per Region';
      groupKeyFn = (r) => String(r.region || '-').trim().toUpperCase();
      activePalette = PALETTE_REGION;
    } else {
      targetRows = summaryData.amoTotal ? summaryData.amoTotal.rows : allCustRows;
      title = `Coverage Map — Total ${summaryData.amoTotal?.label || 'AMO'}`;
      groupModeLabel = 'Warna per WH';
      groupKeyFn = (r) => String(r.ws_name || 'UNKNOWN_WH').trim().toUpperCase();
      activePalette = PALETTE_WH;
    }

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

    // Urutkan nama grup agar urutan warna selalu konsisten (Cycle mengikuti urutan Senin-Sabtu Ganjil/Genap)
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
            <span style="color:#64748b;">Cycle: ${esc(p.row.cycle || '-')}</span>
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
    const header = ['Group', 'WH', 'CH', 'Region', 'Tgt Oplan', 'Oplan vs RO', 'Register Outlet', '%Ach', ...CYCLE_COLS.map(c => c.key)];
    const aoa = [header];

    summaryData.regionRows.forEach(r => {
      aoa.push(['DETAIL', r.wh, r.ch, r.region, r.tgt, r.ro - r.tgt, r.ro, fmtAch(r.ro, r.tgt), ...CYCLE_COLS.map(c => r.cycles[c.key] || 0)]);
    });
    summaryData.whTotals.forEach(w => {
      aoa.push(['SUBTOTAL WH', w.wh, '', '', w.tgt, w.ro - w.tgt, w.ro, fmtAch(w.ro, w.tgt), ...CYCLE_COLS.map(c => w.cycles[c.key] || 0)]);
    });
    summaryData.chTotals.forEach(ch => {
      aoa.push(['SUBTOTAL CH', '', ch.ch, '', ch.tgt, ch.ro - ch.tgt, ch.ro, fmtAch(ch.ro, ch.tgt), ...CYCLE_COLS.map(c => ch.cycles[c.key] || 0)]);
    });
    if (summaryData.amoTotal) {
      const a = summaryData.amoTotal;
      aoa.push(['TOTAL AMO', a.label, '', '', a.tgt, a.ro - a.tgt, a.ro, fmtAch(a.ro, a.tgt), ...CYCLE_COLS.map(c => a.cycles[c.key] || 0)]);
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