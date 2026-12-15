// =========================================================================
// QMAPS MODULE: WORKFORCE LIVE SIM (4D GENERATIVE SIMS • 3 WAREHOUSE SLIDES)
// File: qmaps/js/workforce-sim-view.js
// Slide 1: Banjarmasin_Wh | Slide 2: Batulicin_Wh | Slide 3: Hulu Sungai_Wh
// =========================================================================
(function () {
  window.__QMAPS_WORKFORCE_SIM_LOADED__ = true;

  const DEP_STOCK_SHEET_ID = '10AK6UVfbOCtUwTrOtx81B29RytGv0T06OQAlJ2VSStw';
  const CM_EC_SHEET_ID = '1wMgdwW63cDbhqZV17sx8HM4UiHIYX2hKFhJQl_FwxlY';
  const ROUTING_SHEET_ID = '1UMqNSufnXldksa_9_Gk47iaF7MSQNBdtg_UUCDUqlSI';
  const MEMORY_STORAGE_KEY = 'qmaps_smallville_memories_v2';

  const SLIDE_WAREHOUSES = [
    { id: 'Banjarmasin_Wh', label: 'Slide 1 • Banjarmasin_Wh', short: 'Banjarmasin_Wh' },
    { id: 'Batulicin_Wh', label: 'Slide 2 • Batulicin_Wh', short: 'Batulicin_Wh' },
    { id: 'Hulu Sungai_Wh', label: 'Slide 3 • Hulu Sungai_Wh', short: 'Hulu Sungai_Wh' }
  ];

  const simState = {
    isRunning: false,
    rafId: null,
    lastTick: 0,
    simClockMinutes: 8 * 60 + 30, // Dimulai pukul 08:30 WITA (4th Dimension: Time)
    simSpeed: 1,
    activeSlideIdx: 0,
    agentsByWh: {
      'Banjarmasin_Wh': [],
      'Batulicin_Wh': [],
      'Hulu Sungai_Wh': []
    },
    selectedAgentId: null,
    inspectorTab: 'chat',
    chatHistories: {},
    memories: {},
    globalLogs: [],
    whMetrics: {},
    dataLoaded: false
  };

  // =========================================================================
  // 1. DEFINISI DENAH ARSITEKTURAL 3 SLIDE WAREHOUSE (KOORDINAT RELATIF 0-1)
  // =========================================================================
  const WH_LAYOUTS = {
    // -----------------------------------------------------------------------
    // SLIDE 1: BANJARMASIN_WH
    // -----------------------------------------------------------------------
    'Banjarmasin_Wh': {
      hasStairs: true,
      stairsRect: { x: 0.45, y: 0.56, w: 0.10, h: 0.06, label: '⬇ TURUN TANGGA KE GUDANG & AREA PARKIR' },
      rooms: [
        {
          id: 'AM_ROOM', title: 'AREA MANAGER ROOM', sub: 'Ridwan Yanuar',
          x: 0.015, y: 0.02, w: 0.24, h: 0.22, floor: '#1E293B', wall: '#38BDF8',
          furniture: 'AM_DESK',
          slots: [{ x: 0.135, y: 0.14 }, { x: 0.08, y: 0.18 }, { x: 0.19, y: 0.18 }]
        },
        {
          id: 'MEETING_ROOM', title: 'MEETING ROOM', sub: 'Briefing & 4C Review',
          x: 0.265, y: 0.02, w: 0.38, h: 0.22, floor: '#172554', wall: '#60A5FA',
          furniture: 'MEETING_OVAL',
          slots: [
            { x: 0.34, y: 0.11 }, { x: 0.455, y: 0.10 }, { x: 0.57, y: 0.11 },
            { x: 0.34, y: 0.19 }, { x: 0.455, y: 0.20 }, { x: 0.57, y: 0.19 }
          ]
        },
        {
          id: 'ADMIN_ROOM', title: 'ADMIN ROOM', sub: 'Muslimah • Noor Aida • Wiwit S.',
          x: 0.655, y: 0.02, w: 0.33, h: 0.22, floor: '#1E1B4B', wall: '#A78BFA',
          furniture: 'ADMIN_DESKS_3',
          slots: [
            { x: 0.72, y: 0.13 }, { x: 0.82, y: 0.13 }, { x: 0.92, y: 0.13 },
            { x: 0.76, y: 0.19 }, { x: 0.88, y: 0.19 }
          ]
        },
        {
          id: 'SALES_ROOM', title: 'SALESMAN ROOM (4 TIM • SPV-WS, SPV-RT, FMS, SR-WS, SR-RT, SR-MO, DRIVER, MD)',
          sub: 'Tim 1: Khusuyudi Usman | Tim 2: Muhammad Fauzan | Tim 3: Aditiya | Tim 4 Marketing: Irvan Saputra',
          x: 0.015, y: 0.255, w: 0.97, h: 0.30, floor: '#0F2922', wall: '#34D399',
          furniture: 'TEAM_TABLES_4',
          teamSlots: {
            TIM1: [
              { x: 0.12, y: 0.36 }, { x: 0.07, y: 0.43 }, { x: 0.13, y: 0.43 }, { x: 0.19, y: 0.43 },
              { x: 0.07, y: 0.50 }, { x: 0.13, y: 0.50 }, { x: 0.19, y: 0.50 }
            ],
            TIM2: [
              { x: 0.36, y: 0.36 }, { x: 0.31, y: 0.43 }, { x: 0.37, y: 0.43 }, { x: 0.43, y: 0.43 },
              { x: 0.31, y: 0.50 }, { x: 0.37, y: 0.50 }, { x: 0.43, y: 0.50 }
            ],
            TIM3: [
              { x: 0.61, y: 0.36 }, { x: 0.56, y: 0.43 }, { x: 0.62, y: 0.43 }, { x: 0.68, y: 0.43 },
              { x: 0.56, y: 0.50 }, { x: 0.62, y: 0.50 }, { x: 0.68, y: 0.50 }
            ],
            TIM4: [
              { x: 0.86, y: 0.36 }, { x: 0.80, y: 0.43 }, { x: 0.86, y: 0.43 }, { x: 0.92, y: 0.43 },
              { x: 0.80, y: 0.50 }, { x: 0.86, y: 0.50 }, { x: 0.92, y: 0.50 }
            ]
          },
          slots: [
            { x: 0.13, y: 0.44 }, { x: 0.37, y: 0.44 }, { x: 0.62, y: 0.44 }, { x: 0.86, y: 0.44 }
          ]
        },
        {
          id: 'WAREHOUSE_ROOM', title: 'WAREHOUSE ROOM (LANTAI BAWAH)', sub: 'Sarmansyah & Helper Supandi',
          x: 0.015, y: 0.625, w: 0.58, h: 0.17, floor: '#1E1B38', wall: '#818CF8',
          furniture: 'PALLET_RACKS',
          slots: [{ x: 0.14, y: 0.72 }, { x: 0.28, y: 0.72 }, { x: 0.42, y: 0.72 }, { x: 0.52, y: 0.74 }]
        },
        {
          id: 'POSM_ROOM', title: 'POSM ROOM', sub: 'Material Promo & Display',
          x: 0.605, y: 0.625, w: 0.38, h: 0.17, floor: '#291D12', wall: '#FBBF24',
          furniture: 'POSM_SHELVES',
          slots: [{ x: 0.70, y: 0.72 }, { x: 0.85, y: 0.72 }]
        },
        {
          id: 'PARKING_MOTOR', title: 'PARKIR MOTOR SR', sub: 'Armada Motor Salesman',
          x: 0.015, y: 0.805, w: 0.36, h: 0.175, floor: '#18202C', wall: '#64748B',
          furniture: 'MOTOR_BAYS',
          slots: [{ x: 0.10, y: 0.90 }, { x: 0.20, y: 0.90 }, { x: 0.30, y: 0.90 }]
        },
        {
          id: 'PARKING_VAN', title: 'PARKIR VAN SR', sub: 'Armada Van Distribusi',
          x: 0.385, y: 0.805, w: 0.39, h: 0.175, floor: '#18202C', wall: '#64748B',
          furniture: 'VAN_BAYS',
          slots: [{ x: 0.48, y: 0.90 }, { x: 0.62, y: 0.90 }, { x: 0.72, y: 0.90 }]
        },
        {
          id: 'SECURITY_GATE', title: 'SECURITY GERBANG OFFICE', sub: 'Pos Penjagaan & Cek DO',
          x: 0.785, y: 0.805, w: 0.20, h: 0.175, floor: '#2D1418', wall: '#F43F5E',
          furniture: 'GATE_POST',
          slots: [{ x: 0.885, y: 0.90 }, { x: 0.84, y: 0.93 }]
        }
      ]
    },

    // -----------------------------------------------------------------------
    // SLIDE 2: BATULICIN_WH
    // -----------------------------------------------------------------------
    'Batulicin_Wh': {
      hasStairs: false,
      rooms: [
        {
          id: 'SALES_ROOM', title: 'SALESMAN ROOM (1 MEJA PANJANG)',
          sub: 'HOD • SR-WS • SR-RT • DRIVER • MD',
          x: 0.015, y: 0.025, w: 0.63, h: 0.46, floor: '#0F2922', wall: '#34D399',
          furniture: 'LONG_TABLE_1',
          slots: [
            { x: 0.12, y: 0.17 }, { x: 0.23, y: 0.17 }, { x: 0.34, y: 0.17 }, { x: 0.45, y: 0.17 }, { x: 0.56, y: 0.17 },
            { x: 0.12, y: 0.34 }, { x: 0.23, y: 0.34 }, { x: 0.34, y: 0.34 }, { x: 0.45, y: 0.34 }, { x: 0.56, y: 0.34 },
            { x: 0.18, y: 0.42 }, { x: 0.40, y: 0.42 }
          ]
        },
        {
          id: 'ADMIN_ROOM', title: 'ADMIN SALES & MKT (50%)',
          sub: '1 Meja Komputer & Lemari Arsip',
          x: 0.655, y: 0.025, w: 0.33, h: 0.23, floor: '#1E1B4B', wall: '#A78BFA',
          furniture: 'ADMIN_COMP_CABINET',
          slots: [{ x: 0.76, y: 0.16 }, { x: 0.88, y: 0.18 }]
        },
        {
          id: 'RUANG_TAMU', title: 'RUANG TAMU (LOUNGE DRIVER)',
          sub: 'Area Kumpul & Koordinasi Driver',
          x: 0.655, y: 0.265, w: 0.33, h: 0.22, floor: '#1E293B', wall: '#38BDF8',
          furniture: 'SOFA_LOUNGE',
          slots: [{ x: 0.73, y: 0.39 }, { x: 0.82, y: 0.41 }, { x: 0.91, y: 0.39 }]
        },
        {
          id: 'WAREHOUSE_ROOM', title: 'WAREHOUSE ROOM BATULICIN',
          sub: 'Admin Warehouse • Stok PC 2026 & 2027',
          x: 0.015, y: 0.505, w: 0.58, h: 0.24, floor: '#1E1B38', wall: '#818CF8',
          furniture: 'PALLET_RACKS',
          slots: [{ x: 0.16, y: 0.64 }, { x: 0.32, y: 0.64 }, { x: 0.48, y: 0.64 }]
        },
        {
          id: 'POSM_ROOM', title: 'POSM ROOM',
          sub: 'Materi Branding & Display Outlet',
          x: 0.605, y: 0.505, w: 0.38, h: 0.24, floor: '#291D12', wall: '#FBBF24',
          furniture: 'POSM_SHELVES',
          slots: [{ x: 0.72, y: 0.64 }, { x: 0.86, y: 0.64 }]
        },
        {
          id: 'PARKING_ALL', title: 'PARKIR VAN & MOTOR SR',
          sub: 'Area Parkir Armada Batulicin_Wh',
          x: 0.015, y: 0.765, w: 0.74, h: 0.21, floor: '#18202C', wall: '#64748B',
          furniture: 'VAN_AND_MOTOR_BAYS',
          slots: [{ x: 0.16, y: 0.88 }, { x: 0.36, y: 0.88 }, { x: 0.58, y: 0.88 }]
        },
        {
          id: 'SECURITY_GATE', title: 'SECURITY GERBANG OFFICE',
          sub: 'Pos Penjagaan Gerbang Utama',
          x: 0.765, y: 0.765, w: 0.22, h: 0.21, floor: '#2D1418', wall: '#F43F5E',
          furniture: 'GATE_POST',
          slots: [{ x: 0.875, y: 0.88 }]
        }
      ]
    },

    // -----------------------------------------------------------------------
    // SLIDE 3: HULU SUNGAI_WH
    // -----------------------------------------------------------------------
    'Hulu Sungai_Wh': {
      hasStairs: true,
      stairsRect: { x: 0.45, y: 0.495, w: 0.10, h: 0.055, label: '⬇ TURUN TANGGA KE WAREHOUSE' },
      rooms: [
        {
          id: 'SALES_ROOM', title: 'SALESMAN ROOM (2 MEJA PANJANG)',
          sub: 'HOD • SPV-RT • SR-WS • SR-RT • DRIVER • MD',
          x: 0.015, y: 0.025, w: 0.54, h: 0.455, floor: '#0F2922', wall: '#34D399',
          furniture: 'LONG_TABLES_2',
          slots: [
            { x: 0.14, y: 0.16 }, { x: 0.14, y: 0.26 }, { x: 0.14, y: 0.36 }, { x: 0.22, y: 0.21 }, { x: 0.22, y: 0.31 },
            { x: 0.38, y: 0.16 }, { x: 0.38, y: 0.26 }, { x: 0.38, y: 0.36 }, { x: 0.46, y: 0.21 }, { x: 0.46, y: 0.31 },
            { x: 0.28, y: 0.42 }
          ]
        },
        {
          id: 'ADMIN_ROOM', title: 'ADMIN SALES & MARKETING (80%)',
          sub: '1 Meja Komputer & Lemari Arsip',
          x: 0.565, y: 0.06, w: 0.42, h: 0.38, floor: '#1E1B4B', wall: '#A78BFA',
          furniture: 'ADMIN_COMP_CABINET',
          slots: [{ x: 0.68, y: 0.24 }, { x: 0.84, y: 0.24 }, { x: 0.76, y: 0.34 }]
        },
        {
          id: 'WAREHOUSE_ROOM', title: 'WAREHOUSE ROOM HULU SUNGAI (LANTAI BAWAH)',
          sub: 'Admin Warehouse • Stok PC 2026 & 2027',
          x: 0.015, y: 0.56, w: 0.58, h: 0.20, floor: '#1E1B38', wall: '#818CF8',
          furniture: 'PALLET_RACKS',
          slots: [{ x: 0.16, y: 0.68 }, { x: 0.32, y: 0.68 }, { x: 0.48, y: 0.68 }]
        },
        {
          id: 'POSM_ROOM', title: 'POSM ROOM',
          sub: 'Materi Promo & Display',
          x: 0.605, y: 0.56, w: 0.38, h: 0.20, floor: '#291D12', wall: '#FBBF24',
          furniture: 'POSM_SHELVES',
          slots: [{ x: 0.72, y: 0.68 }, { x: 0.86, y: 0.68 }]
        },
        {
          id: 'PARKING_ALL', title: 'PARKIR VAN & MOTOR SR',
          sub: 'Area Parkir Armada Hulu Sungai_Wh',
          x: 0.015, y: 0.775, w: 0.74, h: 0.20, floor: '#18202C', wall: '#64748B',
          furniture: 'VAN_AND_MOTOR_BAYS',
          slots: [{ x: 0.16, y: 0.89 }, { x: 0.36, y: 0.89 }, { x: 0.58, y: 0.89 }]
        },
        {
          id: 'SECURITY_GATE', title: 'SECURITY GERBANG OFFICE',
          sub: 'Pos Penjagaan Gerbang Utama',
          x: 0.765, y: 0.775, w: 0.22, h: 0.20, floor: '#2D1418', wall: '#F43F5E',
          furniture: 'GATE_POST',
          slots: [{ x: 0.875, y: 0.89 }]
        }
      ]
    }
  };

  // =========================================================================
  // 2. HELPER DATA, MEMORY STREAM & OPTIONAL FREE GEMINI LLM
  // =========================================================================
  function toTitleCase(str) {
    return String(str || '').toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()).trim();
  }

  function formatProperWh(whRaw) {
    const compact = String(whRaw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (compact.includes('BANJARMASIN')) return 'Banjarmasin_Wh';
    if (compact.includes('BATULICIN')) return 'Batulicin_Wh';
    if (compact.includes('HULUSUNGAI')) return 'Hulu Sungai_Wh';
    return '';
  }

  function parseNum(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    const s = String(val ?? '').trim();
    if (!s) return 0;
    const cleaned = /,\d{1,4}$/.test(s) && !s.includes('.') ? s.replace(',', '.') : s.replace(/,/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  }

  function loadMemoriesFromStorage() {
    try {
      const raw = localStorage.getItem(MEMORY_STORAGE_KEY);
      if (raw) simState.memories = JSON.parse(raw) || {};
    } catch (_) { simState.memories = {}; }
  }

  function appendAgentMemory(agentId, type, text) {
    if (!simState.memories[agentId]) simState.memories[agentId] = [];
    const time = formatSimClock();
    simState.memories[agentId].unshift({ time, type, text });
    if (simState.memories[agentId].length > 25) simState.memories[agentId].pop();
    try { localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(simState.memories)); } catch (_) {}
  }

  function formatSimClock() {
    const totalMins = Math.floor(simState.simClockMinutes) % (24 * 60);
    const hh = String(Math.floor(totalMins / 60)).padStart(2, '0');
    const mm = String(totalMins % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function getShiftPhaseInfo() {
    const mins = Math.floor(simState.simClockMinutes) % (24 * 60);
    if (mins < 10 * 60) {
      return { label: 'MORNING BRIEFING & LOADING', tint: 'rgba(56, 189, 248, 0.06)', badge: '🌅 08:00–10:00 Morning Briefing' };
    }
    if (mins < 15 * 60) {
      return { label: 'PEAK MARKET EXECUTION', tint: 'rgba(251, 191, 36, 0.05)', badge: '☀️ 10:00–15:00 Field Execution' };
    }
    return { label: 'AFTERNOON CLOSING & STOCK AUDIT', tint: 'rgba(168, 85, 247, 0.08)', badge: '🌆 15:00–17:30 Closing & Audit' };
  }

  function getFreeGeminiApiKey() {
    try { return (sessionStorage.getItem('qmaps_free_gemini_key') || '').trim(); } catch (_) { return ''; }
  }

  window.promptFreeGeminiKey = function () {
    const cur = getFreeGeminiApiKey();
    const input = window.prompt(
      'Opsional: Masukkan Gemini API Key gratis dari Google AI Studio (disimpan sementara di sessionStorage browser Anda saja):',
      cur
    );
    if (input === null) return;
    try {
      if (input.trim()) sessionStorage.setItem('qmaps_free_gemini_key', input.trim());
      else sessionStorage.removeItem('qmaps_free_gemini_key');
    } catch (_) {}
    updateBrainModeBadge();
  };

  function updateBrainModeBadge() {
    const el = document.getElementById('wfBrainModeBadge');
    if (!el) return;
    const hasKey = Boolean(getFreeGeminiApiKey());
    el.textContent = hasKey ? '🧠 Gemini LLM Active' : '⚡ Smallville Engine (Free)';
  }

  async function callFreeGeminiForAgent(agent, userMessage) {
    const apiKey = getFreeGeminiApiKey();
    if (!apiKey) return null;

    const stk = simState.whMetrics[agent.wh] || { pack: 0, bio: 0, topBrand: 'Esse' };
    const recentMem = (simState.memories[agent.id] || []).slice(0, 4).map(m => `- [${m.time}] ${m.text}`).join('\n');

    const prompt = `Kamu adalah ${agent.name}, jabatan ${agent.position} (${agent.teamLabel || agent.wh}) di ${agent.wh}, Region ${agent.region}.
Ruanganmu saat ini: ${agent.currentRoom}. Kepribadian: ${agent.trait}.
KPI Riil: CM=${Math.round(agent.cm)}, EC=${Math.round(agent.ec)}, %EC=${agent.pctEc}%, Volume=${Math.round(agent.volPack)} Pack, Dropsize=${agent.dropsize.toFixed(1)} Pack/EC.
Stok Gudang ${agent.wh}: ${Math.round(stk.pack)} Pack (${stk.bio.toFixed(2)} Bio), SKU utama ${stk.topBrand}.
Ingatan terakhir:
${recentMem || '- Baru memulai aktivitas'}

User bertanya: "${userMessage}"
Jawablah dalam Bahasa Indonesia secara realistis sesuai jabatan, ruangan, dan data riil di atas (maksimal 2-3 kalimat).`;

    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.7, maxOutputTokens: 180 }
        })
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    } catch (_) { return null; }
  }

  // =========================================================================
  // 3. MUAT SELURUH KARAKTER DARI ORGANIZATION STRUCTURE & DATA RIIL Q-MAPS
  // =========================================================================
  function classifyBanjarmasinTeam(leaderRaw, posRaw, nameRaw) {
    const up = `${leaderRaw} ${posRaw} ${nameRaw}`.toUpperCase();
    if (up.includes('KHUSUYUDI')) return { key: 'TIM1', label: 'Tim 1 (Khusuyudi Usman)' };
    if (up.includes('FAUZAN')) return { key: 'TIM2', label: 'Tim 2 (Muhammad Fauzan)' };
    if (up.includes('ADITIYA') || up.includes('ADITYA')) return { key: 'TIM3', label: 'Tim 3 (Aditiya)' };
    if (up.includes('IRVAN') || up.includes('MARKETING') || up.includes('MD') || up.includes('MO')) {
      return { key: 'TIM4', label: 'Tim 4 Marketing (Irvan Saputra)' };
    }
    return null;
  }

  async function loadAllOrganizationCharacters() {
    loadMemoriesFromStorage();
    if (simState.dataLoaded) return;

    const rawPeople = [];

    // 1. Baca dari Google Sheet Organization Structure (Tab: Lvl)
    try {
      const gvizUrl = `https://docs.google.com/spreadsheets/d/${ROUTING_SHEET_ID}/gviz/tq?tqx=out:json&sheet=Lvl&headers=1&_t=${Date.now()}`;
      const res = await fetch(gvizUrl, { cache: 'no-store' });
      const txt = await res.text();
      const m = txt.match(/google\.visualization\.Query\.setResponse\(([\s\S]+?)\);?\s*$/);
      if (m) {
        const table = JSON.parse(m[1])?.table || {};
        const cols = (table.cols || []).map(c => String(c.label || '').trim().toUpperCase());
        const rows = table.rows || [];

        const idxWh = cols.findIndex(h => h === 'WH' || h === 'WAREHOUSE');
        const idxPos = cols.findIndex(h => h === 'POSITION' || h === 'JABATAN' || h === 'LVL');
        const idxReg = cols.findIndex(h => h === 'REGION' || h === 'REG');
        const idxNik = cols.findIndex(h => h === 'NIK' || h === 'NIK SR');
        const idxName = cols.findIndex(h => h === 'NAME SR' || h === 'NAME' || h === 'NAMA SR');
        const idxLeader = cols.findIndex(h => h === 'LEADER' || h === 'SPV' || h === 'ATASAN');

        rows.forEach(r => {
          const c = r.c || [];
          const val = (idx, def) => {
            const i = idx !== -1 ? idx : def;
            return (i >= 0 && c[i]) ? String(c[i].f ?? c[i].v ?? '').trim() : '';
          };
          const wh = formatProperWh(val(idxWh, 1));
          if (!wh) return;
          const pos = val(idxPos, 2).toUpperCase() || 'SR-RT';
          const reg = val(idxReg, 3).toUpperCase() || '-';
          const nik = val(idxNik, 4);
          const name = toTitleCase(val(idxName, 5));
          const leader = val(idxLeader, 6);

          if (!name || name === '-' || name.toUpperCase().includes('BACKUP') || name.toUpperCase().includes('VACANT')) return;
          rawPeople.push({ id: nik || `${wh}_${name}`, nik, name, wh, region: reg, position: pos, leader });
        });
      }
    } catch (_) {}

    // 2. Pastikan seluruh personel wajib yang disebutkan user selalu terpasang rapi di masing-masing WH
    const ensurePerson = (wh, name, position, region = '-', leader = '') => {
      const exists = rawPeople.some(p => p.wh === wh && p.name.toUpperCase().includes(name.toUpperCase()));
      if (!exists) {
        rawPeople.push({
          id: `${wh}_${name.replace(/\s+/g, '_')}`,
          nik: '-',
          name: toTitleCase(name),
          wh,
          region,
          position: position.toUpperCase(),
          leader
        });
      }
    };

    // Wajib Banjarmasin_Wh
    ensurePerson('Banjarmasin_Wh', 'Ridwan Yanuar', 'AREA MANAGER', 'AMO');
    ensurePerson('Banjarmasin_Wh', 'Muslimah', 'ADMIN SALES', 'ADM');
    ensurePerson('Banjarmasin_Wh', 'Noor Aida', 'ADMIN SALES', 'ADM');
    ensurePerson('Banjarmasin_Wh', 'Wiwit Setiawan', 'ADMIN SALES', 'ADM');
    ensurePerson('Banjarmasin_Wh', 'Khusuyudi Usman', 'SPV-WS', 'TIM-1', 'Khusuyudi Usman');
    ensurePerson('Banjarmasin_Wh', 'Muhammad Fauzan', 'SPV-RT', 'TIM-2', 'Muhammad Fauzan');
    ensurePerson('Banjarmasin_Wh', 'Aditiya', 'SPV-RT', 'TIM-3', 'Aditiya');
    ensurePerson('Banjarmasin_Wh', 'Irvan Saputra', 'FMS', 'TIM-4', 'Irvan Saputra');
    ensurePerson('Banjarmasin_Wh', 'Sarmansyah', 'ADMIN WAREHOUSE', 'WH-BJM');
    ensurePerson('Banjarmasin_Wh', 'Supandi', 'HELPER GUDANG', 'WH-BJM');
    ensurePerson('Banjarmasin_Wh', 'Security Gerbang Bjm', 'SECURITY', 'GATE');

    // Wajib Batulicin_Wh
    ensurePerson('Batulicin_Wh', 'HOD Batulicin', 'HOD', 'BTL');
    ensurePerson('Batulicin_Wh', 'Admin Sales Batulicin', 'ADMIN SALES', 'ADM-BTL');
    ensurePerson('Batulicin_Wh', 'Admin Gudang Batulicin', 'ADMIN WAREHOUSE', 'WH-BTL');
    ensurePerson('Batulicin_Wh', 'Driver Batulicin', 'DRIVER', 'DRV-BTL');
    ensurePerson('Batulicin_Wh', 'Security Gerbang Btl', 'SECURITY', 'GATE');

    // Wajib Hulu Sungai_Wh
    ensurePerson('Hulu Sungai_Wh', 'HOD Hulu Sungai', 'HOD', 'HSS');
    ensurePerson('Hulu Sungai_Wh', 'SPV-RT Hulu Sungai', 'SPV-RT', 'HSS');
    ensurePerson('Hulu Sungai_Wh', 'Admin Sales Hulu Sungai', 'ADMIN SALES', 'ADM-HSS');
    ensurePerson('Hulu Sungai_Wh', 'Admin Gudang Hulu Sungai', 'ADMIN WAREHOUSE', 'WH-HSS');
    ensurePerson('Hulu Sungai_Wh', 'Security Gerbang Hss', 'SECURITY', 'GATE');

    // 3. Muat KPI CM EC & Dep. Stock
    const srMetrics = {};
    try {
      const gvizCm = `https://docs.google.com/spreadsheets/d/${CM_EC_SHEET_ID}/gviz/tq?tqx=out:json&sheet=Sheet1&headers=1&_t=${Date.now()}`;
      const res = await fetch(gvizCm, { cache: 'no-store' });
      const txt = await res.text();
      const m = txt.match(/google\.visualization\.Query\.setResponse\(([\s\S]+?)\);?\s*$/);
      if (m) {
        const rows = JSON.parse(m[1])?.table?.rows || [];
        rows.forEach(r => {
          const c = r.c || [];
          const val = (i) => c[i]?.f ?? c[i]?.v ?? '';
          const reg = String(val(3) || '').trim().toUpperCase();
          const nik = String(val(4) || '').trim();
          const key = nik || reg;
          if (!key) return;
          if (!srMetrics[key]) srMetrics[key] = { cm: 0, ec: 0, pack: 0 };
          srMetrics[key].cm += parseNum(val(11));
          srMetrics[key].ec += parseNum(val(12));
          srMetrics[key].pack += parseNum(val(16));
        });
      }
    } catch (_) {}

    const whStock = {
      'Banjarmasin_Wh': { pack: 0, bio: 0, topBrand: 'Esse Change' },
      'Batulicin_Wh': { pack: 0, bio: 0, topBrand: 'Esse Double Pop' },
      'Hulu Sungai_Wh': { pack: 0, bio: 0, topBrand: 'Win Click' }
    };
    try {
      const gvizStk = `https://docs.google.com/spreadsheets/d/${DEP_STOCK_SHEET_ID}/gviz/tq?tqx=out:json&sheet=depstokstatus&headers=1&_t=${Date.now()}`;
      const res = await fetch(gvizStk, { cache: 'no-store' });
      const txt = await res.text();
      const m = txt.match(/google\.visualization\.Query\.setResponse\(([\s\S]+?)\);?\s*$/);
      if (m) {
        const rows = JSON.parse(m[1])?.table?.rows || [];
        rows.forEach(r => {
          const c = r.c || [];
          const wh = formatProperWh(c[0]?.f ?? c[0]?.v ?? '');
          if (!wh || !whStock[wh]) return;
          const brd = String(c[2]?.f ?? c[2]?.v ?? '-').trim();
          const pk = parseNum(c[5]?.v ?? (parseNum(c[3]?.v) + parseNum(c[4]?.v)));
          const bio = parseNum(c[8]?.v ?? (parseNum(c[6]?.v) + parseNum(c[7]?.v)));
          whStock[wh].pack += pk;
          whStock[wh].bio += bio;
          if (pk > 0) whStock[wh].topBrand = brd;
        });
      }
    } catch (_) {}
    simState.whMetrics = whStock;

    // 4. Penempatan Karakter ke Ruangan Masing-Masing per Warehouse
    const traits = ['Analitis & Teliti', 'Agresif Kejar Target', 'Komunikatif & Persuasif', 'Taktis & Cekatan', 'Disiplin Prosedur'];
    const hairPalette = ['#0F172A', '#3E2723', '#1E293B', '#4A2C2A', '#111827'];
    const skinPalette = ['#FDE68A', '#FCD34D', '#FDBA74', '#E5B887'];

    ['Banjarmasin_Wh', 'Batulicin_Wh', 'Hulu Sungai_Wh'].forEach(whName => {
      const layout = WH_LAYOUTS[whName];
      const members = rawPeople.filter(p => p.wh === whName);
      const roomSlotIdx = {};
      const teamSlotIdx = { TIM1: 0, TIM2: 0, TIM3: 0, TIM4: 0 };
      let fallbackTeamCycle = 0;

      simState.agentsByWh[whName] = members.map((u, idx) => {
        const posUp = u.position.toUpperCase();
        const nameUp = u.name.toUpperCase();
        const kpi = srMetrics[u.nik] || srMetrics[u.region] || { cm: 95, ec: 84, pack: 1450 };
        const pctEc = kpi.cm > 0 ? Math.round((kpi.ec / kpi.cm) * 100) : 86;
        const dropsize = kpi.ec > 0 ? (kpi.pack / kpi.ec) : 16;

        let targetRoomId = 'SALES_ROOM';
        let shirtColor = '#10B981';
        let teamInfo = null;

        if (posUp.includes('AREA MANAGER') || nameUp.includes('RIDWAN')) {
          targetRoomId = 'AM_ROOM';
          shirtColor = '#0284C7';
        } else if (posUp.includes('SECURITY')) {
          targetRoomId = 'SECURITY_GATE';
          shirtColor = '#E11D48';
        } else if (posUp.includes('WAREHOUSE') || posUp.includes('HELPER') || nameUp.includes('SARMANSYAH') || nameUp.includes('SUPANDI')) {
          targetRoomId = 'WAREHOUSE_ROOM';
          shirtColor = '#7C3AED';
        } else if (posUp.includes('ADMIN') || nameUp.includes('MUSLIMAH') || nameUp.includes('NOOR AIDA') || nameUp.includes('WIWIT')) {
          targetRoomId = 'ADMIN_ROOM';
          shirtColor = '#EC4899';
        } else if (posUp.includes('DRIVER') && whName === 'Batulicin_Wh') {
          targetRoomId = 'RUANG_TAMU';
          shirtColor = '#38BDF8';
        } else {
          targetRoomId = 'SALES_ROOM';
          if (posUp.includes('HOD') || posUp.includes('SPV') || posUp.includes('FMS')) {
            shirtColor = '#2563EB';
          } else if (posUp.includes('DRIVER')) {
            shirtColor = '#0EA5E9';
          } else if (posUp.includes('MD') || posUp.includes('MO')) {
            shirtColor = '#D97706';
          } else {
            shirtColor = '#059669';
          }
        }

        const room = layout.rooms.find(r => r.id === targetRoomId) || layout.rooms[0];
        let slot = room.slots[0];

        if (whName === 'Banjarmasin_Wh' && targetRoomId === 'SALES_ROOM' && room.teamSlots) {
          teamInfo = classifyBanjarmasinTeam(u.leader, u.position, u.name);
          if (!teamInfo) {
            const keys = ['TIM1', 'TIM2', 'TIM3', 'TIM4'];
            const labels = [
              'Tim 1 (Khusuyudi Usman)',
              'Tim 2 (Muhammad Fauzan)',
              'Tim 3 (Aditiya)',
              'Tim 4 Marketing (Irvan Saputra)'
            ];
            const k = keys[fallbackTeamCycle % 4];
            teamInfo = { key: k, label: labels[fallbackTeamCycle % 4] };
            fallbackTeamCycle++;
          }
          const tSlots = room.teamSlots[teamInfo.key];
          slot = tSlots[teamSlotIdx[teamInfo.key] % tSlots.length];
          teamSlotIdx[teamInfo.key]++;
        } else {
          const curIdx = roomSlotIdx[targetRoomId] || 0;
          slot = room.slots[curIdx % room.slots.length];
          roomSlotIdx[targetRoomId] = curIdx + 1;
        }

        let mood = 'HAPPY';
        if (targetRoomId === 'WAREHOUSE_ROOM' && (whStock[whName]?.pack || 0) < 4000) mood = 'STRESSED';
        else if (targetRoomId === 'SALES_ROOM' && pctEc < 72) mood = 'STRESSED';
        else if (targetRoomId === 'SALES_ROOM' && pctEc < 85) mood = 'FOCUSED';

        return {
          ...u,
          teamLabel: teamInfo ? teamInfo.label : '',
          homeRoomId: targetRoomId,
          currentRoom: room.title,
          x: slot.x,
          y: slot.y,
          homeX: slot.x,
          homeY: slot.y,
          targetX: slot.x,
          targetY: slot.y,
          speed: 0.025,
          walkPhase: idx * 0.9,
          shirtColor,
          hairColor: hairPalette[idx % hairPalette.length],
          skinColor: skinPalette[idx % skinPalette.length],
          trait: traits[idx % traits.length],
          cm: kpi.cm,
          ec: kpi.ec,
          pctEc,
          volPack: kpi.pack,
          dropsize,
          mood,
          speechText: '',
          speechTimer: 0,
          isPausedForChat: false,
          nextThinkIn: 1.5 + (idx % 6) * 0.9
        };
      });
    });

    simState.dataLoaded = true;
    pushSimLog('SYSTEM', `Seluruh personel Organization Structure dimuat ke 3 Slide Warehouse (${SLIDE_WAREHOUSES.map(s => `${s.short}: ${simState.agentsByWh[s.id].length}`).join(' • ')}).`);
  }

  function pushSimLog(actor, msg) {
    const time = formatSimClock();
    simState.globalLogs.unshift({ time, actor, msg });
    if (simState.globalLogs.length > 35) simState.globalLogs.pop();
    renderSimFeedList();
  }

  // =========================================================================
  // 4. GENERATIVE DIALOGUE & PERGERAKAN REALISTIS SESUAI FUNGSI TUGAS
  // =========================================================================
  function generateRealisticSpeech(agent, neighbor = null) {
    if (agent.customDirective) {
      return `Siap laksanakan: ${agent.customDirective}!`;
    }

    const pos = agent.position.toUpperCase();
    const nameUp = agent.name.toUpperCase();
    const stk = simState.whMetrics[agent.wh] || { pack: 0, bio: 0, topBrand: 'Esse' };

    if (pos.includes('AREA MANAGER') || nameUp.includes('RIDWAN')) {
      return neighbor
        ? `${neighbor.name.split(' ')[0]}, pastikan 4C & target EOM ${agent.wh} tercapai hari ini!`
        : `Review dashboard 4C: Kawal %EC tiap tim & kesiapan stok PC 2026/2027.`;
    }
    if (pos.includes('SECURITY')) {
      return neighbor
        ? `Selamat bertugas ${neighbor.name.split(' ')[0]}, surat jalan & armada terpantau aman!`
        : `Pos Gerbang ${agent.wh}: Cek keluar-masuk Van SR, Motor SR & dokumen DO.`;
    }
    if (pos.includes('WAREHOUSE') || pos.includes('HELPER') || nameUp.includes('SARMANSYAH') || nameUp.includes('SUPANDI')) {
      return neighbor
        ? `${neighbor.name.split(' ')[0]}, tolong bantu cek tumpukan palet ${stk.topBrand} PC 2026 dulu!`
        : `Gudang ${agent.wh}: Stok fisik ${Math.round(stk.pack).toLocaleString('id-ID')} Pack (${stk.bio.toFixed(1)} Bio) siap muat.`;
    }
    if (pos.includes('ADMIN') || nameUp.includes('MUSLIMAH') || nameUp.includes('NOOR AIDA') || nameUp.includes('WIWIT')) {
      return neighbor
        ? `${neighbor.name.split(' ')[0]}, rekap SO & faktur penjualan sudah sinkron dengan gudang.`
        : `Verifikasi SO, input arsip penjualan & cek limit kredit outlet ${agent.wh}.`;
    }
    if (pos.includes('DRIVER')) {
      return neighbor
        ? `Armada Van siap berangkat kirim orderan ke rute ${neighbor.region}!`
        : `Cek muatan Van distribusi & kesiapan pengiriman ke outlet WS/NON WS.`;
    }
    if (pos.includes('MD') || pos.includes('MO') || nameUp.includes('IRVAN')) {
      return neighbor
        ? `Materi POSM & display SKU baru NPL siap dipasang di rute ${neighbor.region}!`
        : `Fokus branding outlet & pemerataan distribusi SKU baru NPL di lapangan.`;
    }
    if (pos.includes('HOD') || pos.includes('SPV') || pos.includes('FMS')) {
      return neighbor
        ? `${neighbor.name.split(' ')[0]}, kejar konversi EC (${neighbor.pctEc}%) & dropsize di ${neighbor.region}!`
        : `Briefing ${agent.teamLabel || agent.wh}: Fokus closing order WS & outlet aktif.`;
    }

    // Salesman (SR-WS / SR-RT)
    return neighbor
      ? `Rute ${agent.region} %EC ${agent.pctEc}% (Dropsize ${agent.dropsize.toFixed(1)} Pk), lanjut tawar NPL!`
      : `Kunjungan rute ${agent.region}: Target ${Math.round(agent.volPack).toLocaleString('id-ID')} Pack (%EC ${agent.pctEc}%).`;
  }

  function generateOfflineReplyToUser(agent, qRaw) {
    const q = String(qRaw || '').toLowerCase();
    const stk = simState.whMetrics[agent.wh] || { pack: 0, bio: 0, topBrand: 'Esse' };
    const pos = agent.position.toUpperCase();

    if (pos.includes('SECURITY')) {
      return `Lapor Pak/Bu! Saya ${agent.name} berjaga di Gerbang Office ${agent.wh}. Seluruh armada Van & Motor SR keluar-masuk sesuai jadwal dan surat jalan sudah diperiksa.`;
    }
    if (pos.includes('WAREHOUSE') || pos.includes('HELPER')) {
      return `Siap Pak/Bu! Saya ${agent.name} di Warehouse Room ${agent.wh}. Total stok saat ini ${Math.round(stk.pack).toLocaleString('id-ID')} Pack (${stk.bio.toFixed(2)} Bio), prioritas pengeluaran tetap FIFO PC 2026.`;
    }
    if (pos.includes('ADMIN')) {
      return `Halo Pak/Bu, saya ${agent.name} di Admin Room ${agent.wh}. Seluruh administrasi SO, faktur, dan arsip penjualan hari ini sudah terproses rapi.`;
    }
    if (q.includes('stok') || q.includes('gudang')) {
      return `Untuk ${agent.wh}, stok gudang tercatat ${Math.round(stk.pack).toLocaleString('id-ID')} Pack (${stk.topBrand}). Koordinasi dengan tim gudang berjalan lancar.`;
    }
    return `Siap Pak/Bu! Saya ${agent.name} (${agent.position}${agent.teamLabel ? ' • ' + agent.teamLabel : ''} • Reg ${agent.region}). Strike rate saya %EC ${agent.pctEc}% dengan volume ${Math.round(agent.volPack).toLocaleString('id-ID')} Pack (Dropsize ${agent.dropsize.toFixed(1)} Pk).`;
  }

  function stepSimulation(dt) {
    // 4th Dimension: Jalankan waktu shift simulasi (1 detik nyata = 1 menit simulasi)
    simState.simClockMinutes += dt * simState.simSpeed;
    const clockEl = document.getElementById('wfSimClockBadge');
    if (clockEl) {
      const phase = getShiftPhaseInfo();
      clockEl.textContent = `🕒 ${formatSimClock()} WITA • ${phase.badge}`;
    }

    const currentWh = SLIDE_WAREHOUSES[simState.activeSlideIdx].id;
    const agents = simState.agentsByWh[currentWh] || [];

    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];

      if (a.speechTimer > 0) {
        a.speechTimer = Math.max(0, a.speechTimer - dt);
        if (a.speechTimer === 0) a.speechText = '';
      }

      if (a.isPausedForChat) continue;

      const dx = a.targetX - a.x;
      const dy = a.targetY - a.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 0.004) {
        const move = Math.min(dist, a.speed * dt * simState.simSpeed);
        a.x += (dx / dist) * move;
        a.y += (dy / dist) * move;
        a.walkPhase += dt * 9 * simState.simSpeed;
      } else {
        a.nextThinkIn -= dt * simState.simSpeed;
        if (a.nextThinkIn <= 0) {
          a.nextThinkIn = 3.0 + Math.random() * 4.5;

          // Gerakan mikro realistis di sekitar meja kerja / area tugasnya agar tidak bertabrakan
          const layout = WH_LAYOUTS[currentWh];
          const room = layout.rooms.find(r => r.id === a.homeRoomId);
          if (room && !a.customDirective) {
            const offsetX = (Math.random() - 0.5) * 0.035;
            const offsetY = (Math.random() - 0.5) * 0.025;
            a.targetX = Math.max(room.x + 0.03, Math.min(room.x + room.w - 0.03, a.homeX + offsetX));
            a.targetY = Math.max(room.y + 0.08, Math.min(room.y + room.h - 0.03, a.homeY + offsetY));
          }

          // Munculkan balon percakapan realistis antar-pekerja
          if (!a.speechText && Math.random() < 0.35) {
            const activeBubbles = agents.filter(x => x.speechText).length;
            if (activeBubbles < 4) {
              const neighbor = agents.find(o => o.id !== a.id && Math.hypot(o.x - a.x, o.y - a.y) < 0.14);
              const line = generateRealisticSpeech(a, neighbor || null);
              a.speechText = line;
              a.speechTimer = 4.6;
              if (neighbor) {
                pushSimLog(`${a.name} → ${neighbor.name}`, line);
              }
            }
          }
        }
      }
    }
  }

  // =========================================================================
  // 5. RENDERER VISUAL 4D ARSITEKTURAL (3D DEPTH + TIME LIGHTING + SPEECH BUBBLES)
  // =========================================================================
  function drawRoomFurniture(ctx, rm, rx, ry, rw, rh) {
    ctx.save();
    if (rm.furniture === 'AM_DESK') {
      // Meja Eksekutif Area Manager + Kursi Kulit
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(rx + rw * 0.28 + 3, ry + rh * 0.44 + 4, rw * 0.44, rh * 0.24);
      ctx.fillStyle = '#78350F';
      ctx.beginPath(); ctx.roundRect(rx + rw * 0.28, ry + rh * 0.44, rw * 0.44, rh * 0.24, 5); ctx.fill();
      ctx.strokeStyle = '#F59E0B'; ctx.lineWidth = 1; ctx.stroke();
    } else if (rm.furniture === 'MEETING_OVAL') {
      // Meja Rapat Oval 3D
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath(); ctx.ellipse(rx + rw * 0.5 + 3, ry + rh * 0.56 + 4, rw * 0.32, rh * 0.22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.beginPath(); ctx.ellipse(rx + rw * 0.5, ry + rh * 0.56, rw * 0.32, rh * 0.22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#38BDF8'; ctx.lineWidth = 1.2; ctx.stroke();
    } else if (rm.furniture === 'ADMIN_DESKS_3') {
      // 3 Meja Komputer Admin (Muslimah, Noor Aida, Wiwit)
      for (let i = 0; i < 3; i++) {
        const dx = rx + rw * (0.10 + i * 0.29);
        const dy = ry + rh * 0.45;
        ctx.fillStyle = '#312E81';
        ctx.fillRect(dx, dy, rw * 0.22, rh * 0.22);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(dx + rw * 0.06, dy + 3, rw * 0.10, rh * 0.08);
      }
    } else if (rm.furniture === 'TEAM_TABLES_4') {
      // 4 Meja Tim Banjarmasin_Wh
      const teamNames = ['TIM 1: KHUSUYUDI', 'TIM 2: M. FAUZAN', 'TIM 3: ADITIYA', 'TIM 4 MKT: IRVAN'];
      for (let t = 0; t < 4; t++) {
        const tx = rx + rw * (0.03 + t * 0.242);
        const ty = ry + rh * 0.44;
        const tw = rw * 0.215;
        const th = rh * 0.28;
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(tx + 3, ty + 4, tw, th);
        ctx.fillStyle = t === 3 ? '#78350F' : '#065F46';
        ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, 6); ctx.fill();
        ctx.strokeStyle = t === 3 ? '#FBBF24' : '#34D399';
        ctx.lineWidth = 1.2; ctx.stroke();

        ctx.fillStyle = '#ECFDF5';
        ctx.font = '800 8.5px "Segoe UI", Arial, sans-serif';
        ctx.fillText(teamNames[t], tx + 6, ty + 14);
      }
    } else if (rm.furniture === 'LONG_TABLE_1') {
      // 1 Meja Panjang Batulicin_Wh
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(rx + rw * 0.12 + 3, ry + rh * 0.44 + 4, rw * 0.76, rh * 0.22);
      ctx.fillStyle = '#065F46';
      ctx.beginPath(); ctx.roundRect(rx + rw * 0.12, ry + rh * 0.44, rw * 0.76, rh * 0.22, 6); ctx.fill();
      ctx.strokeStyle = '#34D399'; ctx.stroke();
    } else if (rm.furniture === 'LONG_TABLES_2') {
      // 2 Meja Panjang Hulu Sungai_Wh
      for (let m = 0; m < 2; m++) {
        const mx = rx + rw * (0.16 + m * 0.44);
        const my = ry + rh * 0.34;
        ctx.fillStyle = '#065F46';
        ctx.beginPath(); ctx.roundRect(mx, my, rw * 0.24, rh * 0.46, 6); ctx.fill();
        ctx.strokeStyle = '#34D399'; ctx.stroke();
      }
    } else if (rm.furniture === 'ADMIN_COMP_CABINET') {
      // 1 Meja Komputer + Lemari Arsip
      ctx.fillStyle = '#312E81';
      ctx.fillRect(rx + rw * 0.14, ry + rh * 0.48, rw * 0.36, rh * 0.26);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(rx + rw * 0.24, ry + rh * 0.52, rw * 0.16, rh * 0.10);
      // Lemari Arsip
      ctx.fillStyle = '#475569';
      ctx.fillRect(rx + rw * 0.62, ry + rh * 0.42, rw * 0.24, rh * 0.34);
      ctx.strokeStyle = '#94A3B8'; ctx.strokeRect(rx + rw * 0.62, ry + rh * 0.42, rw * 0.24, rh * 0.34);
    } else if (rm.furniture === 'SOFA_LOUNGE') {
      // Sofa Ruang Tamu Driver
      ctx.fillStyle = '#0284C7';
      ctx.beginPath(); ctx.roundRect(rx + rw * 0.18, ry + rh * 0.46, rw * 0.64, rh * 0.28, 8); ctx.fill();
    } else if (rm.furniture === 'PALLET_RACKS') {
      // Rak Palet Stok PC 2026 & PC 2027
      for (let p = 0; p < 4; p++) {
        const px = rx + rw * (0.08 + p * 0.22);
        const py = ry + rh * 0.46;
        ctx.fillStyle = '#312E81';
        ctx.fillRect(px, py, rw * 0.17, rh * 0.34);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(px + 3, py + 3, rw * 0.06, rh * 0.14);
        ctx.fillStyle = '#FBBF24';
        ctx.fillRect(px + rw * 0.08, py + 3, rw * 0.06, rh * 0.14);
      }
    } else if (rm.furniture === 'POSM_SHELVES') {
      for (let s = 0; s < 3; s++) {
        ctx.fillStyle = '#78350F';
        ctx.fillRect(rx + rw * (0.12 + s * 0.28), ry + rh * 0.46, rw * 0.20, rh * 0.32);
      }
    } else if (rm.furniture === 'MOTOR_BAYS') {
      for (let b = 0; b < 4; b++) {
        const bx = rx + rw * (0.08 + b * 0.22);
        ctx.strokeStyle = '#94A3B8';
        ctx.strokeRect(bx, ry + rh * 0.46, rw * 0.16, rh * 0.38);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(bx + 4, ry + rh * 0.56, rw * 0.09, rh * 0.18);
      }
    } else if (rm.furniture === 'VAN_BAYS') {
      for (let v = 0; v < 2; v++) {
        const vx = rx + rw * (0.12 + v * 0.42);
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath(); ctx.roundRect(vx, ry + rh * 0.44, rw * 0.32, rh * 0.40, 5); ctx.fill();
        ctx.fillStyle = '#0284C7';
        ctx.fillRect(vx + 4, ry + rh * 0.48, rw * 0.24, rh * 0.12);
      }
    } else if (rm.furniture === 'VAN_AND_MOTOR_BAYS') {
      // Van + Motor dalam 1 area parkir
      for (let v = 0; v < 2; v++) {
        const vx = rx + rw * (0.08 + v * 0.24);
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath(); ctx.roundRect(vx, ry + rh * 0.44, rw * 0.19, rh * 0.40, 5); ctx.fill();
      }
      for (let b = 0; b < 3; b++) {
        const bx = rx + rw * (0.58 + b * 0.12);
        ctx.strokeStyle = '#94A3B8';
        ctx.strokeRect(bx, ry + rh * 0.48, rw * 0.09, rh * 0.34);
      }
    } else if (rm.furniture === 'GATE_POST') {
      // Pos Security & Palang Gerbang
      ctx.fillStyle = '#9F1239';
      ctx.fillRect(rx + rw * 0.25, ry + rh * 0.44, rw * 0.50, rh * 0.34);
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(rx + 6, ry + rh - 4);
      ctx.lineTo(rx + rw - 6, ry + rh - 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderSimCanvas() {
    const canvas = document.getElementById('wfSimCanvas');
    if (!canvas) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    if (canvas.width !== Math.floor(rect.width) || canvas.height !== Math.floor(rect.height)) {
      canvas.width = Math.floor(rect.width);
      canvas.height = Math.floor(rect.height);
    }

    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const currentWh = SLIDE_WAREHOUSES[simState.activeSlideIdx].id;
    const layout = WH_LAYOUTS[currentWh];

    // Latar Dasar
    ctx.fillStyle = '#090E1A';
    ctx.fillRect(0, 0, W, H);

    // Render Semua Ruangan dengan Efek Ketebalan Dinding 2.5D
    layout.rooms.forEach(rm => {
      const rx = rm.x * W;
      const ry = rm.y * H;
      const rw = rm.w * W;
      const rh = rm.h * H;

      // Bayangan 3D Ruangan
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillRect(rx + 4, ry + 5, rw, rh);

      // Lantai Ruangan
      ctx.fillStyle = rm.floor;
      ctx.fillRect(rx, ry, rw, rh);

      // Ubin Lantai Perspektif
      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = 1;
      for (let gx = rx + 24; gx < rx + rw; gx += 24) {
        ctx.beginPath(); ctx.moveTo(gx, ry + 26); ctx.lineTo(gx, ry + rh); ctx.stroke();
      }

      // Furnitur Spesifik
      drawRoomFurniture(ctx, rm, rx, ry, rw, rh);

      // Dinding Ber-bevel
      ctx.strokeStyle = rm.wall;
      ctx.lineWidth = 2;
      ctx.strokeRect(rx, ry, rw, rh);

      // Header Ruangan
      ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
      ctx.fillRect(rx + 1, ry + 1, rw - 2, 24);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '800 9.5px "Segoe UI", Arial, sans-serif';
      ctx.fillText(rm.title, rx + 7, ry + 12);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 8px "Segoe UI", Arial, sans-serif';
      ctx.fillText(rm.sub, rx + 7, ry + 21);
    });

    // Render Tangga Turun (Untuk Banjarmasin_Wh & Hulu Sungai_Wh)
    if (layout.hasStairs && layout.stairsRect) {
      const st = layout.stairsRect;
      const sx = st.x * W;
      const sy = st.y * H;
      const sw = st.w * W;
      const sh = st.h * H;

      ctx.fillStyle = '#334155';
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sx, sy, sw, sh);

      // Anak Tangga
      for (let step = 1; step <= 4; step++) {
        const ly = sy + (sh / 5) * step;
        ctx.beginPath(); ctx.moveTo(sx, ly); ctx.lineTo(sx + sw, ly); ctx.stroke();
      }
      ctx.fillStyle = '#FDE047';
      ctx.font = '800 8.5px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(st.label, sx + sw / 2, sy + sh / 2 + 3);
      ctx.textAlign = 'left';
    }

    // Render Karakter Pekerja (Diurutkan Y untuk kedalaman 3D)
    const agents = [...(simState.agentsByWh[currentWh] || [])].sort((a, b) => a.y - b.y);

    agents.forEach(a => {
      const px = a.x * W;
      const py = a.y * H;
      const isSelected = a.id === simState.selectedAgentId;
      const isMoving = Math.hypot(a.targetX - a.x, a.targetY - a.y) > 0.005;
      const bob = isMoving ? Math.abs(Math.sin(a.walkPhase)) * 2 : 0;

      if (isSelected) {
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(px, py + 11, 15, 6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Bayangan 3D Karakter
      ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
      ctx.beginPath();
      ctx.ellipse(px, py + 11, 9, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Kaki
      const swing = isMoving ? Math.sin(a.walkPhase) * 2.8 : 0;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px - 2.5, py + 3); ctx.lineTo(px - 2.5 - swing, py + 10);
      ctx.moveTo(px + 2.5, py + 3); ctx.lineTo(px + 2.5 + swing, py + 10);
      ctx.stroke();

      // Seragam
      ctx.fillStyle = a.shirtColor;
      ctx.beginPath();
      ctx.roundRect(px - 6.5, py - 8 - bob, 13, 12, 3.5);
      ctx.fill();

      // Kepala & Rambut
      ctx.fillStyle = a.skinColor;
      ctx.beginPath(); ctx.arc(px, py - 13.5 - bob, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = a.hairColor;
      ctx.beginPath(); ctx.arc(px, py - 15 - bob, 5.5, Math.PI, Math.PI * 2); ctx.fill();

      // Plumbob Status
      const pY = py - 26 - bob;
      ctx.fillStyle = a.mood === 'HAPPY' ? '#22C55E' : (a.mood === 'FOCUSED' ? '#FBBF24' : '#EF4444');
      ctx.beginPath();
      ctx.moveTo(px, pY - 5); ctx.lineTo(px + 3.8, pY); ctx.lineTo(px, pY + 5); ctx.lineTo(px - 3.8, pY);
      ctx.closePath(); ctx.fill();

      // Nama & Jabatan Singkat
      ctx.font = '700 8.5px "Segoe UI", Arial, sans-serif';
      const firstName = a.name.split(' ')[0];
      const tag = `${firstName} (${a.position})`;
      const tw = ctx.measureText(tag).width + 6;
      ctx.fillStyle = isSelected ? '#0284C7' : 'rgba(15, 23, 42, 0.88)';
      ctx.beginPath(); ctx.roundRect(px - tw / 2, py + 13, tw, 11.5, 2.5); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText(tag, px, py + 21);
      ctx.textAlign = 'left';
    });

    // Render Balon Percakapan (Speech Bubbles)
    agents.forEach(a => {
      if (!a.speechText) return;
      const px = a.x * W;
      const py = a.y * H - 38;
      ctx.font = '600 9px "Segoe UI", Arial, sans-serif';
      const text = a.speechText.length > 52 ? a.speechText.slice(0, 49) + '...' : a.speechText;
      const bw = Math.min(235, ctx.measureText(text).width + 14);
      const bx = Math.max(8, Math.min(W - bw - 8, px - bw / 2));
      const by = Math.max(8, py - 18);

      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(bx, by, bw, 19, 6); ctx.fill(); ctx.stroke();

      // Ekor balon obrolan
      ctx.beginPath();
      ctx.moveTo(px - 4, by + 19);
      ctx.lineTo(px, by + 24);
      ctx.lineTo(px + 4, by + 19);
      ctx.fill();

      ctx.fillStyle = '#0F172A';
      ctx.fillText(text, bx + 7, by + 12.5);
    });

    // 4th Dimension Overlay: Pencahayaan Atmosfer Shift Waktu Kerja
    const phase = getShiftPhaseInfo();
    ctx.fillStyle = phase.tint;
    ctx.fillRect(0, 0, W, H);
  }

  function simAnimationLoop(ts) {
    if (!simState.isRunning) return;
    if (!simState.lastTick) simState.lastTick = ts;
    const dt = Math.min(0.1, (ts - simState.lastTick) / 1000);
    simState.lastTick = ts;

    stepSimulation(dt);
    renderSimCanvas();
    simState.rafId = requestAnimationFrame(simAnimationLoop);
  }

  // =========================================================================
  // 6. KONTROL SLIDE WAREHOUSE & PANEL INTERAKSI USER
  // =========================================================================
  window.switchWfWarehouseSlide = function (idx) {
    simState.activeSlideIdx = (idx + SLIDE_WAREHOUSES.length) % SLIDE_WAREHOUSES.length;
    const whObj = SLIDE_WAREHOUSES[simState.activeSlideIdx];

    document.querySelectorAll('.wf-slide-tab').forEach((btn, i) => {
      btn.className = i === simState.activeSlideIdx
        ? 'wf-slide-tab px-3 py-1 rounded-xs bg-amber-400 text-slate-950 font-black text-[10.5px] cursor-pointer shadow-xs'
        : 'wf-slide-tab px-3 py-1 rounded-xs bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[10.5px] cursor-pointer';
    });

    const list = simState.agentsByWh[whObj.id] || [];
    const cntEl = document.getElementById('wfSlideRosterCount');
    if (cntEl) cntEl.textContent = `${whObj.short}: ${list.length} Personel Aktif`;

    if (list.length > 0) {
      selectAgentById(list[0].id);
    }
  };

  function selectAgentById(agentId) {
    const currentWh = SLIDE_WAREHOUSES[simState.activeSlideIdx].id;
    const list = simState.agentsByWh[currentWh] || [];
    list.forEach(ag => { ag.isPausedForChat = false; });

    simState.selectedAgentId = agentId;
    const agent = list.find(a => a.id === agentId);
    const panel = document.getElementById('wfAgentInspectorBox');
    if (!panel || !agent) return;

    agent.isPausedForChat = true;

    if (!simState.chatHistories[agent.id]) {
      simState.chatHistories[agent.id] = [
        {
          sender: 'agent',
          time: formatSimClock(),
          text: `Halo! Saya ${agent.name} (${agent.position} • ${agent.wh}${agent.teamLabel ? ' • ' + agent.teamLabel : ''}). Silakan tanya kondisi ruangan atau beri instruksi tugas!`
        }
      ];
    }

    panel.innerHTML = `
      <div class="bg-slate-900 border border-sky-500/40 rounded-xs p-2 space-y-1.5 shrink-0">
        <div class="flex items-center justify-between">
          <div>
            <div class="text-[11.5px] font-black text-white">${agent.name}</div>
            <div class="text-[9.5px] text-sky-300 font-semibold">${agent.position} • ${agent.wh} • Reg ${agent.region}</div>
          </div>
          <span class="px-1.5 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 rounded-xs text-[8.5px] font-extrabold">INTERAKTIF</span>
        </div>

        ${agent.teamLabel ? `<div class="text-[9px] text-amber-300 font-bold">${agent.teamLabel} • ${agent.currentRoom}</div>` : `<div class="text-[9px] text-amber-300 font-bold">Lokasi: ${agent.currentRoom} • ${agent.trait}</div>`}

        <div class="grid grid-cols-2 gap-1.5 text-[9px] bg-slate-950 p-1.5 rounded-xs border border-slate-800 font-mono">
          <span>%EC: <b class="text-emerald-400">${agent.pctEc}%</b></span>
          <span>Vol: <b class="text-amber-300">${Math.round(agent.volPack).toLocaleString('id-ID')} Pk</b></span>
        </div>

        <div class="grid grid-cols-2 gap-1 text-[9px] font-bold">
          <button type="button" onclick="sendSimDirective('${agent.id}', 'SALES_ROOM', 'Fokus Closing Order')"
            class="px-1.5 py-1 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xs cursor-pointer truncate">Ke Sales Room</button>
          <button type="button" onclick="sendSimDirective('${agent.id}', 'WAREHOUSE_ROOM', 'Cek Fisik Stok Gudang')"
            class="px-1.5 py-1 bg-indigo-700 hover:bg-indigo-600 text-white rounded-xs cursor-pointer truncate">Cek Warehouse</button>
        </div>
      </div>

      <div class="flex-1 bg-slate-900 border border-slate-700 rounded-xs p-2 flex flex-col min-h-[140px] overflow-hidden">
        <div class="text-[9.5px] font-extrabold text-cyan-300 uppercase pb-1 border-b border-slate-800 shrink-0">
          💬 Obrolan Langsung dengan ${agent.name.split(' ')[0]}
        </div>
        <div id="wfAgentChatMessages" class="flex-1 overflow-y-auto space-y-1.5 py-1.5 pr-1 text-[10px]"></div>
        <div class="flex items-center gap-1 pt-1 border-t border-slate-800 shrink-0">
          <input type="text" id="wfAgentChatInput" onkeyup="if(event.key==='Enter') submitAgentChat()"
            placeholder="Tanya stok, EC, atau tugas..." class="w-full px-2 py-1 bg-slate-950 border border-slate-700 rounded-xs text-white text-[10px] focus:outline-none focus:border-sky-400" />
          <button type="button" id="wfChatSendBtn" onclick="submitAgentChat()"
            class="px-2.5 py-1 bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-[10px] rounded-xs cursor-pointer shrink-0">Kirim</button>
        </div>
      </div>
    `;

    renderAgentChatMessages(agent.id);
  }

  function renderAgentChatMessages(agentId) {
    const box = document.getElementById('wfAgentChatMessages');
    if (!box) return;
    const msgs = simState.chatHistories[agentId] || [];
    box.innerHTML = msgs.map(m => m.sender === 'user'
      ? `<div class="text-right"><span class="inline-block bg-sky-600 text-white px-2 py-1 rounded-xs text-left">${m.text}</span></div>`
      : `<div class="text-left"><span class="inline-block bg-slate-800 border border-slate-700 text-slate-100 px-2 py-1 rounded-xs">${m.text}</span></div>`
    ).join('');
    box.scrollTop = box.scrollHeight;
  }

  window.submitAgentChat = async function () {
    const inp = document.getElementById('wfAgentChatInput');
    const sendBtn = document.getElementById('wfChatSendBtn');
    const currentWh = SLIDE_WAREHOUSES[simState.activeSlideIdx].id;
    const agent = (simState.agentsByWh[currentWh] || []).find(a => a.id === simState.selectedAgentId);
    if (!inp || !agent) return;
    const q = inp.value.trim();
    if (!q) return;
    inp.value = '';

    const now = formatSimClock();
    simState.chatHistories[agent.id].push({ sender: 'user', time: now, text: q });
    appendAgentMemory(agent.id, 'DIALOG', `User bertanya: "${q}"`);
    renderAgentChatMessages(agent.id);

    if (sendBtn) sendBtn.disabled = true;
    let reply = await callFreeGeminiForAgent(agent, q);
    if (!reply) reply = generateOfflineReplyToUser(agent, q);
    if (sendBtn) sendBtn.disabled = false;

    simState.chatHistories[agent.id].push({ sender: 'agent', time: now, text: reply });
    appendAgentMemory(agent.id, 'RESPONSE', `Menjawab: "${reply}"`);
    agent.speechText = reply;
    agent.speechTimer = 5.5;

    renderAgentChatMessages(agent.id);
    pushSimLog(`User ↔ ${agent.name}`, reply);
  };

  window.sendSimDirective = function (agentId, targetRoomId, directiveText) {
    const currentWh = SLIDE_WAREHOUSES[simState.activeSlideIdx].id;
    const agent = (simState.agentsByWh[currentWh] || []).find(a => a.id === agentId);
    if (!agent) return;

    const layout = WH_LAYOUTS[currentWh];
    const room = layout.rooms.find(r => r.id === targetRoomId) || layout.rooms[0];
    const slot = room.slots[0];

    agent.customDirective = directiveText;
    agent.isPausedForChat = false;
    agent.homeRoomId = room.id;
    agent.currentRoom = room.title;
    agent.homeX = slot.x;
    agent.homeY = slot.y;
    agent.targetX = slot.x;
    agent.targetY = slot.y;
    agent.speechText = `Siap Pak/Bu! ${directiveText}!`;
    agent.speechTimer = 5;

    const ack = `Instruksi diterima: "${directiveText}". Saya bergerak menuju ${room.title}!`;
    simState.chatHistories[agent.id].push({ sender: 'agent', time: formatSimClock(), text: ack });
    renderAgentChatMessages(agent.id);
    pushSimLog(`COMMAND → ${agent.name}`, directiveText);
  };

  function renderSimFeedList() {
    const box = document.getElementById('wfSimGlobalLogBox');
    if (!box) return;
    box.innerHTML = simState.globalLogs.map(l => `
      <div class="border-b border-slate-800 pb-1">
        <div class="flex justify-between text-[8.5px] text-sky-400 font-bold">
          <span class="truncate">${l.actor}</span>
          <span class="font-mono text-slate-500 shrink-0">${l.time}</span>
        </div>
        <div class="text-[9.5px] text-slate-200 leading-snug">${l.msg}</div>
      </div>
    `).join('');
  }

  // =========================================================================
  // 7. INJECT WORKSPACE UI (3 SLIDE NAVIGATION + 4D CLOCK)
  // =========================================================================
  function injectWorkforceSimSection() {
    if (document.getElementById('tab-workforcesim')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const section = document.createElement('section');
    section.id = 'tab-workforcesim';
    section.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2 gap-1.5 bg-[#090D16] text-slate-100';
    section.innerHTML = `
      <!-- Top Slide & 4D Control Bar -->
      <div class="bg-slate-900 border border-slate-700 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" onclick="switchWfWarehouseSlide(simState.activeSlideIdx - 1)"
            class="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xs text-[10px] font-extrabold cursor-pointer">◀ Prev</button>
          ${SLIDE_WAREHOUSES.map((s, idx) => `
            <button type="button" onclick="switchWfWarehouseSlide(${idx})"
              class="wf-slide-tab px-3 py-1 rounded-xs ${idx === 0 ? 'bg-amber-400 text-slate-950 font-black' : 'bg-slate-800 text-slate-200 font-bold'} text-[10.5px] cursor-pointer">
              ${s.label}
            </button>
          `).join('')}
          <button type="button" onclick="switchWfWarehouseSlide(simState.activeSlideIdx + 1)"
            class="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xs text-[10px] font-extrabold cursor-pointer">Next ▶</button>
        </div>

        <div class="flex flex-wrap items-center gap-1.5 text-[10px]">
          <span id="wfSimClockBadge" class="px-2 py-1 bg-slate-950 border border-sky-500/40 rounded-xs font-mono font-bold text-sky-300">🕒 08:30 WITA</span>
          <button type="button" id="wfBrainModeBadge" onclick="promptFreeGeminiKey()"
            class="px-2 py-1 rounded-xs bg-sky-600/30 border border-sky-400 text-sky-200 font-bold cursor-pointer">
            ⚡ Smallville Engine (Free)
          </button>
          <button type="button" onclick="simState.simSpeed = 1" class="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xs font-bold cursor-pointer">1x</button>
          <button type="button" onclick="simState.simSpeed = 3" class="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xs font-bold cursor-pointer">3x</button>
          <button type="button" onclick="stopWorkforceSim(); switchTab('utama')"
            class="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xs cursor-pointer">Close</button>
        </div>
      </div>

      <!-- Main 4D Simulation Workspace -->
      <div class="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2 min-h-0 overflow-hidden">
        <!-- Left 9 Cols: Architectural Floorplan Canvas -->
        <div class="lg:col-span-9 bg-slate-950 border border-slate-700 rounded-xs relative min-h-[340px] overflow-hidden">
          <canvas id="wfSimCanvas" class="w-full h-full block cursor-pointer"></canvas>
          <div class="absolute bottom-1.5 left-2 bg-slate-950/90 border border-slate-700 px-2.5 py-0.5 rounded-xs text-[9px] text-slate-300 flex flex-wrap items-center gap-3">
            <span id="wfSlideRosterCount" class="font-extrabold text-amber-300">Banjarmasin_Wh</span>
            <span>• Klik karakter untuk obrolan &amp; perintah langsung</span>
            <span class="text-emerald-400 font-bold">◆ Optimal</span>
            <span class="text-amber-400 font-bold">◆ Fokus</span>
            <span class="text-rose-400 font-bold">◆ Alert</span>
          </div>
        </div>

        <!-- Right 3 Cols: Character Inspector & Live Team Chat Feed -->
        <div class="lg:col-span-3 flex flex-col gap-1.5 min-h-0 overflow-hidden">
          <div id="wfAgentInspectorBox" class="flex-1 flex flex-col gap-1.5 min-h-0 overflow-y-auto"></div>

          <div class="h-32 bg-slate-900 border border-slate-700 rounded-xs p-2 flex flex-col shrink-0 overflow-hidden">
            <div class="text-[9.5px] font-extrabold text-amber-300 uppercase pb-1 border-b border-slate-800 shrink-0">
              📡 Live Percakapan Antar-Pekerja
            </div>
            <div id="wfSimGlobalLogBox" class="flex-1 overflow-y-auto space-y-1 pt-1 pr-1"></div>
          </div>
        </div>
      </div>
    `;
    mainEl.appendChild(section);

    const canvas = document.getElementById('wfSimCanvas');
    if (canvas) {
      canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const clickX = (e.clientX - rect.left) / rect.width;
        const clickY = (e.clientY - rect.top) / rect.height;
        const currentWh = SLIDE_WAREHOUSES[simState.activeSlideIdx].id;

        let closest = null;
        let bestDist = 0.045;
        (simState.agentsByWh[currentWh] || []).forEach(a => {
          const d = Math.hypot(a.x - clickX, a.y - clickY);
          if (d < bestDist) {
            bestDist = d;
            closest = a;
          }
        });

        if (closest) selectAgentById(closest.id);
      });
    }
  }

  window.stopWorkforceSim = function () {
    simState.isRunning = false;
    if (simState.rafId) cancelAnimationFrame(simState.rafId);
  };

  window.mountWorkforceSimView = async function () {
    injectWorkforceSimSection();
    updateBrainModeBadge();

    const mainEl = document.querySelector('#appShell main');
    if (mainEl) {
      mainEl.classList.remove('overflow-y-auto');
      mainEl.classList.add('overflow-hidden', 'relative');
    }

    document.querySelectorAll('#appShell main > section').forEach(sec => {
      sec.classList.add('hidden');
      sec.classList.remove('flex');
    });

    const sec = document.getElementById('tab-workforcesim');
    if (sec) {
      sec.classList.remove('hidden');
      sec.classList.add('flex');
    }

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) {
      breadcrumb.textContent = 'Control Monitoring. > Workforce Live Sim (3 Warehouse Slides)';
    }

    await loadAllOrganizationCharacters();
    window.switchWfWarehouseSlide(simState.activeSlideIdx);

    simState.isRunning = true;
    simState.lastTick = 0;
    if (simState.rafId) cancelAnimationFrame(simState.rafId);
    simState.rafId = requestAnimationFrame(simAnimationLoop);
  };

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button, a, [data-sidebar-leaf]');
    if (!btn) return;
    const label = (btn.textContent || '').replace(/\s+/g, ' ').trim();
    if (/^Workforce\s*Live\s*Sim$/i.test(label)) {
      e.preventDefault();
      window.mountWorkforceSimView();
    }
  }, true);
})();
