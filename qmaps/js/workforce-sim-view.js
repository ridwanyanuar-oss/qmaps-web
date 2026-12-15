// =========================================================================
// QMAPS MODULE: WORKFORCE LIVE SIM (STANFORD SMALLVILLE + THE SIMS 2.5D)
// File: qmaps/js/workforce-sim-view.js
// 100% Client-Side Serverless • Persistent Memory Stream • Anti-Overlap Physics
// =========================================================================
(function () {
  window.__QMAPS_WORKFORCE_SIM_LOADED__ = true;

  const DEP_STOCK_SHEET_ID = '10AK6UVfbOCtUwTrOtx81B29RytGv0T06OQAlJ2VSStw';
  const CM_EC_SHEET_ID = '1wMgdwW63cDbhqZV17sx8HM4UiHIYX2hKFhJQl_FwxlY';
  const ROUTING_SHEET_ID = '1UMqNSufnXldksa_9_Gk47iaF7MSQNBdtg_UUCDUqlSI';
  const ALLOWED_WH_LIST = ['Banjarmasin_Wh', 'Batulicin_Wh', 'Hulu Sungai_Wh'];
  const MEMORY_STORAGE_KEY = 'qmaps_smallville_memories_v1';

  const simState = {
    isRunning: false,
    rafId: null,
    lastTick: 0,
    simSpeed: 1,
    whFilter: 'ALL',
    agents: [],
    selectedAgentId: null,
    inspectorTab: 'chat', // 'chat' | 'memory'
    chatHistories: {},
    memories: {},
    globalLogs: [],
    whMetrics: {},
    dataLoaded: false
  };

  // =========================================================================
  // 1. TATA RUANG ARSITEKTURAL 2.5D & TITIK WORKSTATION (ANTI-TUMPUK)
  // =========================================================================
  const ROOMS = [
    {
      id: 'BRIEFING',
      title: '1. COMMAND & BRIEFING ROOM',
      subtitle: 'Area Manager • Evaluasi 4C & PDCA',
      x: 0.018, y: 0.028, w: 0.468, h: 0.445,
      floor: '#1E293B', wall: '#38BDF8', headerBg: '#0F172A', accent: '#7DD3FC',
      slots: [
        { x: 0.14, y: 0.21 }, { x: 0.25, y: 0.18 }, { x: 0.36, y: 0.21 },
        { x: 0.14, y: 0.34 }, { x: 0.25, y: 0.37 }, { x: 0.36, y: 0.34 },
        { x: 0.08, y: 0.28 }, { x: 0.42, y: 0.28 }
      ]
    },
    {
      id: 'WAREHOUSE',
      title: '2. DEP. STOCK WAREHOUSE',
      subtitle: 'Admin Gudang • PC 2026/2027 & DOI',
      x: 0.514, y: 0.028, w: 0.468, h: 0.445,
      floor: '#1C1936', wall: '#A78BFA', headerBg: '#110E24', accent: '#DDD6FE',
      slots: [
        { x: 0.59, y: 0.22 }, { x: 0.74, y: 0.22 }, { x: 0.89, y: 0.22 },
        { x: 0.59, y: 0.36 }, { x: 0.74, y: 0.36 }, { x: 0.89, y: 0.36 },
        { x: 0.66, y: 0.29 }, { x: 0.82, y: 0.29 }
      ]
    },
    {
      id: 'MARKET_WS',
      title: '3. ZONA PASAR WS (WHOLESALER)',
      subtitle: 'Salesman • High Dropsize & Volume Grosir',
      x: 0.018, y: 0.522, w: 0.468, h: 0.450,
      floor: '#0B2E26', wall: '#34D399', headerBg: '#051F19', accent: '#A7F3D0',
      slots: [
        { x: 0.10, y: 0.68 }, { x: 0.24, y: 0.68 }, { x: 0.38, y: 0.68 },
        { x: 0.10, y: 0.83 }, { x: 0.24, y: 0.83 }, { x: 0.38, y: 0.83 },
        { x: 0.17, y: 0.75 }, { x: 0.31, y: 0.75 }
      ]
    },
    {
      id: 'MARKET_NONWS',
      title: '4. ZONA PASAR NON WS & NPL',
      subtitle: 'Salesman • Outlet Coverage & Distribusi Ritel',
      x: 0.514, y: 0.522, w: 0.468, h: 0.450,
      floor: '#2E1D0B', wall: '#FBBF24', headerBg: '#1F1306', accent: '#FDE68A',
      slots: [
        { x: 0.59, y: 0.68 }, { x: 0.74, y: 0.68 }, { x: 0.89, y: 0.68 },
        { x: 0.59, y: 0.83 }, { x: 0.74, y: 0.83 }, { x: 0.89, y: 0.83 },
        { x: 0.66, y: 0.75 }, { x: 0.82, y: 0.75 }
      ]
    }
  ];

  // Titik koridor tengah (hallway) agar perpindahan antar-ruangan melewati pintu dengan rapi
  const CENTRAL_HUB = { x: 0.50, y: 0.498 };

  // =========================================================================
  // 2. HELPER DATA, MEMORY STREAM (LOCALSTORAGE) & OPTIONAL FREE GEMINI API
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
    } catch (_) {
      simState.memories = {};
    }
  }

  function appendAgentMemory(agentId, type, text) {
    if (!simState.memories[agentId]) simState.memories[agentId] = [];
    const time = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    simState.memories[agentId].unshift({ time, type, text });
    if (simState.memories[agentId].length > 20) simState.memories[agentId].pop();
    try {
      localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(simState.memories));
    } catch (_) {}
  }

  function getFreeGeminiApiKey() {
    try {
      return (sessionStorage.getItem('qmaps_free_gemini_key') || '').trim();
    } catch (_) {
      return '';
    }
  }

  window.promptFreeGeminiKey = function () {
    const cur = getFreeGeminiApiKey();
    const input = window.prompt(
      'Masukkan Gemini API Key gratis dari Google AI Studio (disimpan sementara di sessionStorage browser Anda saja, kosongkan untuk mode offline gratis):',
      cur
    );
    if (input === null) return;
    try {
      if (input.trim()) {
        sessionStorage.setItem('qmaps_free_gemini_key', input.trim());
        if (typeof showToast === 'function') showToast('Gemini LLM Brain aktif!', 'success');
      } else {
        sessionStorage.removeItem('qmaps_free_gemini_key');
        if (typeof showToast === 'function') showToast('Menggunakan mode Built-in Smallville Engine (Gratis).', 'info');
      }
    } catch (_) {}
    updateBrainModeBadge();
  };

  function updateBrainModeBadge() {
    const el = document.getElementById('wfBrainModeBadge');
    if (!el) return;
    const hasKey = Boolean(getFreeGeminiApiKey());
    el.textContent = hasKey ? '🧠 Gemini LLM Active' : '⚡ Smallville Engine (Free)';
    el.className = hasKey
      ? 'px-2 py-0.5 rounded-xs bg-purple-600/30 border border-purple-400 text-purple-200 font-bold text-[9.5px] cursor-pointer'
      : 'px-2 py-0.5 rounded-xs bg-sky-600/30 border border-sky-400 text-sky-200 font-bold text-[9.5px] cursor-pointer';
  }

  async function callFreeGeminiForAgent(agent, userMessage) {
    const apiKey = getFreeGeminiApiKey();
    if (!apiKey) return null;

    const stk = simState.whMetrics[agent.wh] || { pack: 0, bio: 0, topBrand: 'Esse' };
    const recentMem = (simState.memories[agent.id] || []).slice(0, 4).map(m => `- [${m.time}] ${m.text}`).join('\n');

    const prompt = `Kamu adalah ${agent.name}, jabatan ${agent.position} di ${agent.wh} (Region ${agent.region}, Channel ${agent.ch}).
Sifat kepribadianmu: ${agent.trait}.
Data KPI riil kamu saat ini: CM=${Math.round(agent.cm)}, EC=${Math.round(agent.ec)}, Strike Rate %EC=${agent.pctEc}%, Volume=${Math.round(agent.volPack)} Pack, Dropsize=${agent.dropsize.toFixed(1)} Pack/EC.
Kondisi Stok Gudang ${agent.wh}: ${Math.round(stk.pack)} Pack (${stk.bio.toFixed(2)} Bio), SKU utama ${stk.topBrand}.
Ingatan terakhir kamu:
${recentMem || '- Belum ada catatan khusus'}

Pesan dari atasan/user: "${userMessage}"
Jawablah secara natural, realistis, ringkas (maksimal 2-3 kalimat), sesuai sifat kepribadian dan angka data riil di atas dalam Bahasa Indonesia.`;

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
      const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      return reply ? reply.trim() : null;
    } catch (_) {
      return null;
    }
  }

  // =========================================================================
  // 3. MUAT DATA RIIL Q-MAPS & ASSIGN SLOT POSISI RAPI PER ZONA
  // =========================================================================
  async function loadLiveSimulationData() {
    loadMemoriesFromStorage();
    if (simState.dataLoaded && simState.agents.length > 0) return;

    const orgList = [];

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
          const wh = formatProperWh(v(1));
          if (!wh) return;
          const pos = toTitleCase(v(2) || 'Salesman');
          const reg = v(3).toUpperCase();
          const nik = v(4);
          const name = toTitleCase(v(5) || '');
          if (!name || name === '-' || name.toUpperCase().includes('BACKUP') || name.toUpperCase().includes('VACANT')) return;

          orgList.push({ id: nik || `${reg}_${name}`, nik, name, wh, region: reg || '-', position: pos });
        });
      }
    } catch (_) {}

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
          if (!srMetrics[key]) srMetrics[key] = { cm: 0, ec: 0, pack: 0, ch: 'NON WS' };
          srMetrics[key].cm += parseNum(val(11));
          srMetrics[key].ec += parseNum(val(12));
          srMetrics[key].pack += parseNum(val(16));
          const chRaw = String(val(14) || val(13) || '').toUpperCase();
          if (chRaw.includes('WS') || chRaw.includes('WHOLESALER')) srMetrics[key].ch = 'WS';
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

    if (!orgList.some(u => u.position.toUpperCase().includes('MANAGER'))) {
      orgList.unshift({ id: 'AM_BJM', nik: 'AM-01', name: 'Ridwan Yanuar', wh: 'Banjarmasin_Wh', region: 'AMO', position: 'Area Manager' });
    }
    ALLOWED_WH_LIST.forEach((w, idx) => {
      if (!orgList.some(u => u.wh === w && u.position.toUpperCase().includes('ADMIN'))) {
        orgList.push({ id: `ADM_${idx}`, nik: `WH-0${idx + 1}`, name: `Admin ${w.replace('_Wh', '')}`, wh: w, region: w.slice(0, 3).toUpperCase(), position: 'Warehouse Admin' });
      }
    });

    const traits = ['Analitis & Teliti', 'Agresif Kejar Target', 'Komunikatif & Persuasif', 'Taktis & Cepat', 'Disiplin Rute'];
    const hairColors = ['#0F172A', '#451A03', '#78350F', '#1E293B', '#312E81'];
    const skinColors = ['#FDE68A', '#FCD34D', '#FDBA74', '#E5B887'];
    const slotCounters = { BRIEFING: 0, WAREHOUSE: 0, MARKET_WS: 0, MARKET_NONWS: 0 };

    simState.agents = orgList.map((u, idx) => {
      const m = srMetrics[u.nik] || srMetrics[u.region] || { cm: 110, ec: 95, pack: 1650, ch: idx % 3 === 0 ? 'WS' : 'NON WS' };
      const pctEc = m.cm > 0 ? Math.round((m.ec / m.cm) * 100) : 85;
      const dropsize = m.ec > 0 ? (m.pack / m.ec) : 15;
      const posUp = u.position.toUpperCase();

      let homeZone = 'MARKET_NONWS';
      let roleType = 'SALESMAN';
      let shirtColor = '#F59E0B';

      if (posUp.includes('MANAGER') || posUp.includes('SUPERVISOR') || posUp.includes('LEADER')) {
        homeZone = 'BRIEFING';
        roleType = 'LEADER';
        shirtColor = '#0284C7';
      } else if (posUp.includes('ADMIN') || posUp.includes('WAREHOUSE')) {
        homeZone = 'WAREHOUSE';
        roleType = 'WAREHOUSE';
        shirtColor = '#7C3AED';
      } else if (m.ch === 'WS') {
        homeZone = 'MARKET_WS';
        roleType = 'SALES_WS';
        shirtColor = '#059669';
      }

      const room = ROOMS.find(rm => rm.id === homeZone) || ROOMS[0];
      const slotIdx = slotCounters[homeZone] % room.slots.length;
      slotCounters[homeZone] += 1;
      const slot = room.slots[slotIdx];

      let mood = 'HAPPY';
      if (roleType === 'WAREHOUSE' && (whStock[u.wh]?.pack || 0) < 5000) mood = 'STRESSED';
      else if (pctEc < 72) mood = 'STRESSED';
      else if (pctEc < 85) mood = 'FOCUSED';

      const agentObj = {
        ...u,
        roleType,
        homeZone,
        currentZone: homeZone,
        x: slot.x,
        y: slot.y,
        waypoints: [],
        targetX: slot.x,
        targetY: slot.y,
        facing: 1,
        speed: 0.042,
        walkPhase: idx * 0.7,
        shirtColor,
        hairColor: hairColors[idx % hairColors.length],
        skinColor: skinColors[idx % skinColors.length],
        trait: traits[idx % traits.length],
        ch: m.ch,
        cm: m.cm,
        ec: m.ec,
        pctEc,
        volPack: m.pack,
        dropsize,
        mood,
        energy: Math.min(100, Math.max(55, 70 + (idx % 28))),
        speechText: '',
        speechTimer: 0,
        customDirective: '',
        isPausedForChat: false,
        nextThinkIn: 2 + (idx % 5) * 1.1
      };

      if (!simState.memories[agentObj.id] || simState.memories[agentObj.id].length === 0) {
        appendAgentMemory(
          agentObj.id,
          'OBSERVATION',
          `Memulai shift di ${room.title.slice(3)} (${agentObj.wh} • Reg ${agentObj.region}) dengan %EC ${agentObj.pctEc}% dan volume ${Math.round(agentObj.volPack).toLocaleString('id-ID')} Pack.`
        );
      }

      return agentObj;
    });

    simState.dataLoaded = true;
    pushSimLog('SYSTEM', `Dunia simulasi aktif (${simState.agents.length} personel). Klik karakter untuk mengobrol atau memberi perintah.`);
  }

  function pushSimLog(actor, msg) {
    const time = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    simState.globalLogs.unshift({ time, actor, msg });
    if (simState.globalLogs.length > 35) simState.globalLogs.pop();
    renderSimFeedList();
  }

  // =========================================================================
  // 4. PATHFINDING KORIDOR PINTU + SEPARATION STEERING (ANTI-OVERLAP)
  // =========================================================================
  function assignRoomDestination(agent, targetZoneId) {
    const room = ROOMS.find(r => r.id === targetZoneId) || ROOMS[0];
    const occupied = getFilteredAgents().filter(o => o.id !== agent.id);

    // Pilih slot yang paling jauh dari posisi rekan lain agar tidak menumpuk
    let bestSlot = room.slots[0];
    let bestMinDist = -1;
    room.slots.forEach(sl => {
      let minD = 999;
      occupied.forEach(o => {
        const d = Math.hypot(o.targetX - sl.x, o.targetY - sl.y);
        if (d < minD) minD = d;
      });
      if (minD > bestMinDist) {
        bestMinDist = minD;
        bestSlot = sl;
      }
    });

    const jitterX = (Math.random() - 0.5) * 0.02;
    const jitterY = (Math.random() - 0.5) * 0.02;
    const destX = Math.max(room.x + 0.04, Math.min(room.x + room.w - 0.04, bestSlot.x + jitterX));
    const destY = Math.max(room.y + 0.12, Math.min(room.y + room.h - 0.05, bestSlot.y + jitterY));

    agent.waypoints = [];
    if (agent.currentZone !== targetZoneId) {
      // Lewati pintu/koridor tengah terlebih dahulu agar tidak menembus dinding
      agent.waypoints.push({ x: CENTRAL_HUB.x + (Math.random() - 0.5) * 0.03, y: CENTRAL_HUB.y + (Math.random() - 0.5) * 0.03 });
    }
    agent.waypoints.push({ x: destX, y: destY });
    agent.currentZone = targetZoneId;
    agent.targetX = agent.waypoints[0].x;
    agent.targetY = agent.waypoints[0].y;
  }

  function generateContextualSpeech(agent, neighbor = null) {
    if (agent.customDirective) {
      return `Fokus tugas: ${agent.customDirective}`;
    }
    const stk = simState.whMetrics[agent.wh] || { pack: 0, bio: 0, topBrand: 'Esse' };

    if (neighbor) {
      if (agent.roleType === 'LEADER') {
        return `${neighbor.name.split(' ')[0]}, pastikan %EC ${neighbor.region} naik & tawar NPL!`;
      }
      if (agent.roleType === 'WAREHOUSE') {
        return `Stok ${agent.wh}: ${Math.round(stk.pack).toLocaleString('id-ID')} Pk siap kirim, FIFO PC 2026 aman.`;
      }
      if (neighbor.roleType === 'WAREHOUSE') {
        return `Siap! Order ${agent.region} (${Math.round(agent.volPack).toLocaleString('id-ID')} Pk) butuh pasokan lancar.`;
      }
      return `Rute ${agent.region} tembus ${agent.dropsize.toFixed(1)} Pk/EC, lanjut kejar target!`;
    }

    if (agent.roleType === 'LEADER') {
      return `Review 4C: Menjaga keseimbangan WS & NON WS di ${agent.wh}.`;
    }
    if (agent.roleType === 'WAREHOUSE') {
      return `Cek palet ${stk.topBrand} (${stk.bio.toFixed(1)} Bio) di ${agent.wh}.`;
    }
    return agent.pctEc >= 85
      ? `Strike rate ${agent.pctEc}% di ${agent.region}, lanjut penetrasi outlet!`
      : `Fokus konversi kunjungan CM menjadi EC di ${agent.region} (${agent.pctEc}%).`;
  }

  function generateOfflineSmallvilleReply(agent, qRaw) {
    const q = String(qRaw || '').toLowerCase();
    const stk = simState.whMetrics[agent.wh] || { pack: 0, bio: 0, topBrand: 'Esse' };
    const lastMem = (simState.memories[agent.id] || [])[0]?.text || '';

    if (q.includes('stok') || q.includes('stock') || q.includes('gudang') || q.includes('pc')) {
      return `Laporan ${agent.wh}: Stok gudang tercatat ${Math.round(stk.pack).toLocaleString('id-ID')} Pack (${stk.bio.toFixed(2)} Bio), SKU utama ${stk.topBrand}. Rotasi FIFO PC 2026 saya kawal ketat.`;
    }
    if (q.includes('ec') || q.includes('cm') || q.includes('kunjungan') || q.includes('rute')) {
      return `Di Region ${agent.region} (${agent.wh}), realisasi saya ${Math.round(agent.ec)} EC dari ${Math.round(agent.cm)} CM (%EC ${agent.pctEc}%). ${agent.pctEc >= 85 ? 'Saya sedang fokus cross-selling NPL.' : 'Saya sedang kejar outlet tunda order.'}`;
    }
    if (q.includes('ingat') || q.includes('memori') || q.includes('tadi') || q.includes('apa')) {
      return `Catatan terakhir saya: "${lastMem}". Saat ini saya berada di zona ${agent.currentZone.replace('_', ' ')} dengan performa ${Math.round(agent.volPack).toLocaleString('id-ID')} Pack.`;
    }
    return `Siap Pak/Bu! Saya ${agent.name} (${agent.position} • ${agent.wh} / Reg ${agent.region}). Sifat kerja saya ${agent.trait}, %EC saat ini ${agent.pctEc}% dengan Dropsize ${agent.dropsize.toFixed(1)} Pack.`;
  }

  function stepSimulation(dt) {
    const agents = getFilteredAgents();

    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];

      if (a.speechTimer > 0) {
        a.speechTimer = Math.max(0, a.speechTimer - dt);
        if (a.speechTimer === 0) a.speechText = '';
      }

      if (a.isPausedForChat) continue;

      // Gerak menuju waypoint
      if (a.waypoints && a.waypoints.length > 0) {
        const wp = a.waypoints[0];
        const dx = wp.x - a.x;
        const dy = wp.y - a.y;
        const dist = Math.hypot(dx, dy);

        if (dist > 0.008) {
          const step = Math.min(dist, a.speed * dt * simState.simSpeed);
          a.x += (dx / dist) * step;
          a.y += (dy / dist) * step;
          if (Math.abs(dx) > 0.001) a.facing = dx >= 0 ? 1 : -1;
          a.walkPhase += dt * 10 * simState.simSpeed;
        } else {
          a.waypoints.shift();
          if (a.waypoints.length > 0) {
            a.targetX = a.waypoints[0].x;
            a.targetY = a.waypoints[0].y;
          }
        }
      } else {
        // Separation Steering: jaga jarak minimum antar pekerja agar tidak tumpang tindih
        for (let j = 0; j < agents.length; j++) {
          if (i === j) continue;
          const b = agents[j];
          const sdx = a.x - b.x;
          const sdy = a.y - b.y;
          const sdist = Math.hypot(sdx, sdy);
          if (sdist > 0.0001 && sdist < 0.045) {
            const push = (0.045 - sdist) * 0.8 * dt;
            a.x += (sdx / sdist) * push;
            a.y += (sdy / sdist) * push;
          }
        }

        a.nextThinkIn -= dt * simState.simSpeed;
        if (a.nextThinkIn <= 0) {
          a.nextThinkIn = 3.5 + Math.random() * 4.5;

          if (!a.customDirective && Math.random() < 0.25) {
            const dest = a.roleType === 'LEADER'
              ? (Math.random() < 0.5 ? 'WAREHOUSE' : 'MARKET_WS')
              : 'BRIEFING';
            assignRoomDestination(a, dest);
          } else {
            assignRoomDestination(a, a.homeZone);
          }

          if (!a.speechText && Math.random() < 0.4) {
            const neighbor = agents.find(o => o.id !== a.id && Math.hypot(o.x - a.x, o.y - a.y) < 0.12);
            const line = generateContextualSpeech(a, neighbor || null);
            a.speechText = line;
            a.speechTimer = 4.2;
            if (neighbor) {
              pushSimLog(`${a.name} ↔ ${neighbor.name}`, line);
            }
          }
        }
      }
    }
  }

  // =========================================================================
  // 5. CANVAS 2.5D ARCHITECTURAL RENDERER (TATA RUANG REALISTIS & BERSIH)
  // =========================================================================
  function getFilteredAgents() {
    if (simState.whFilter === 'ALL') return simState.agents;
    return simState.agents.filter(a => a.wh === simState.whFilter);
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

    // Koridor Utama (Hallway)
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, W, H);

    // Garis Koridor Tengah
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(W * 0.5, 0); ctx.lineTo(W * 0.5, H);
    ctx.moveTo(0, H * 0.498); ctx.lineTo(W, H * 0.498);
    ctx.stroke();
    ctx.setLineDash([]);

    // Render 4 Ruangan Arsitektural
    ROOMS.forEach(rm => {
      const rx = rm.x * W;
      const ry = rm.y * H;
      const rw = rm.w * W;
      const rh = rm.h * H;

      // Lantai Ruangan
      ctx.fillStyle = rm.floor;
      ctx.fillRect(rx, ry, rw, rh);

      // Grid Ubin Lantai Halus
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.lineWidth = 1;
      const tile = 26;
      for (let tx = rx + tile; tx < rx + rw; tx += tile) {
        ctx.beginPath(); ctx.moveTo(tx, ry + 34); ctx.lineTo(tx, ry + rh); ctx.stroke();
      }
      for (let ty = ry + 34 + tile; ty < ry + rh; ty += tile) {
        ctx.beginPath(); ctx.moveTo(rx, ty); ctx.lineTo(rx + rw, ty); ctx.stroke();
      }

      // Furnitur Realistis per Ruangan
      if (rm.id === 'BRIEFING') {
        // Meja Konferensi & Layar Dashboard
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.roundRect(rx + rw * 0.28, ry + rh * 0.44, rw * 0.44, rh * 0.28, 12);
        ctx.fill();
        ctx.strokeStyle = '#64748B';
        ctx.stroke();
      } else if (rm.id === 'WAREHOUSE') {
        // Rak Palet Stok PC 2026 (Biru) & PC 2027 (Emas)
        for (let p = 0; p < 3; p++) {
          const px = rx + rw * (0.12 + p * 0.28);
          const py = ry + rh * 0.44;
          ctx.fillStyle = '#312E81';
          ctx.fillRect(px, py, rw * 0.20, rh * 0.26);
          ctx.fillStyle = '#38BDF8';
          ctx.fillRect(px + 4, py + 4, rw * 0.08, rh * 0.10);
          ctx.fillStyle = '#FBBF24';
          ctx.fillRect(px + rw * 0.10, py + 4, rw * 0.08, rh * 0.10);
        }
      } else if (rm.id === 'MARKET_WS') {
        // Bay Loading Truk & Konter Grosir WS
        for (let t = 0; t < 2; t++) {
          const tx = rx + rw * (0.14 + t * 0.42);
          const ty = ry + rh * 0.46;
          ctx.fillStyle = '#065F46';
          ctx.beginPath();
          ctx.roundRect(tx, ty, rw * 0.30, rh * 0.22, 6);
          ctx.fill();
          ctx.fillStyle = '#34D399';
          ctx.fillRect(tx + rw * 0.22, ty + 4, rw * 0.06, rh * 0.15);
        }
      } else {
        // Gerai Ritel & Display NPL
        for (let s = 0; s < 3; s++) {
          const sx = rx + rw * (0.10 + s * 0.29);
          const sy = ry + rh * 0.46;
          ctx.fillStyle = '#78350F';
          ctx.beginPath();
          ctx.roundRect(sx, sy, rw * 0.22, rh * 0.22, 5);
          ctx.fill();
          ctx.fillStyle = '#F59E0B';
          ctx.fillRect(sx, sy, rw * 0.22, 6);
        }
      }

      // Dinding Ruangan + Celah Pintu (Doorway)
      ctx.strokeStyle = rm.wall;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(rx, ry, rw, rh);

      // Header Label Ruangan
      ctx.fillStyle = rm.headerBg;
      ctx.fillRect(rx + 2, ry + 2, rw - 4, 30);
      ctx.fillStyle = rm.accent;
      ctx.font = '800 10.5px "Segoe UI", Arial, sans-serif';
      ctx.fillText(rm.title, rx + 10, ry + 15);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 9px "Segoe UI", Arial, sans-serif';
      ctx.fillText(rm.subtitle, rx + 10, ry + 27);
    });

    // Gambar Karakter Pekerja (Diurutkan berdasarkan koordinat Y)
    const agents = [...getFilteredAgents()].sort((a, b) => a.y - b.y);

    agents.forEach(a => {
      const px = a.x * W;
      const py = a.y * H;
      const isSelected = a.id === simState.selectedAgentId;
      const isMoving = a.waypoints && a.waypoints.length > 0;
      const bob = isMoving ? Math.abs(Math.sin(a.walkPhase)) * 2.2 : 0;

      // Ring seleksi bawah kaki
      if (isSelected) {
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(px, py + 13, 17, 7, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Bayangan
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.beginPath();
      ctx.ellipse(px, py + 13, 10, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Kaki
      const swing = isMoving ? Math.sin(a.walkPhase) * 3.2 : 0;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(px - 3, py + 4); ctx.lineTo(px - 3 - swing, py + 12);
      ctx.moveTo(px + 3, py + 4); ctx.lineTo(px + 3 + swing, py + 12);
      ctx.stroke();

      // Baju Seragam
      ctx.fillStyle = a.shirtColor;
      ctx.beginPath();
      ctx.roundRect(px - 7.5, py - 9 - bob, 15, 14, 4);
      ctx.fill();

      // Kerah putih
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(px - 3, py - 9 - bob, 6, 2.5);

      // Kepala
      ctx.fillStyle = a.skinColor;
      ctx.beginPath();
      ctx.arc(px, py - 15.5 - bob, 6.5, 0, Math.PI * 2);
      ctx.fill();

      // Rambut
      ctx.fillStyle = a.hairColor;
      ctx.beginPath();
      ctx.arc(px, py - 17.5 - bob, 6.5, Math.PI, Math.PI * 2);
      ctx.fill();

      // Sims Plumbob Crystal
      const pY = py - 31 - bob;
      ctx.fillStyle = a.mood === 'HAPPY' ? '#22C55E' : (a.mood === 'FOCUSED' ? '#FBBF24' : '#EF4444');
      ctx.beginPath();
      ctx.moveTo(px, pY - 6.5);
      ctx.lineTo(px + 4.5, pY);
      ctx.lineTo(px, pY + 6.5);
      ctx.lineTo(px - 4.5, pY);
      ctx.closePath();
      ctx.fill();

      // Label Nama & Region (Kompak & Rapi)
      ctx.font = '700 9px "Segoe UI", Arial, sans-serif';
      const firstName = a.name.split(' ')[0];
      const tag = `${firstName} [${a.region}]`;
      const tw = ctx.measureText(tag).width + 8;
      ctx.fillStyle = isSelected ? '#0284C7' : 'rgba(15, 23, 42, 0.88)';
      ctx.beginPath();
      ctx.roundRect(px - tw / 2, py + 15.5, tw, 13, 3);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText(tag, px, py + 24.5);
      ctx.textAlign = 'left';
    });

    // Balon Percakapan (Speech Bubble) di lapisan teratas
    agents.forEach(a => {
      if (!a.speechText) return;
      const px = a.x * W;
      const py = a.y * H - 45;
      ctx.font = '600 9.5px "Segoe UI", Arial, sans-serif';
      const text = a.speechText.length > 54 ? a.speechText.slice(0, 51) + '...' : a.speechText;
      const bw = Math.min(245, ctx.measureText(text).width + 14);
      const bx = Math.max(8, Math.min(W - bw - 8, px - bw / 2));
      const by = Math.max(8, py - 20);

      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, 20, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.fillText(text, bx + 7, by + 13.5);
    });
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
  // 6. PANEL INTERAKSI USER: PROFIL, CHAT LLM/SMALLVILLE & MEMORY STREAM
  // =========================================================================
  function selectAgentById(agentId) {
    // Lepaskan jeda karakter sebelumnya
    simState.agents.forEach(ag => { ag.isPausedForChat = false; });

    simState.selectedAgentId = agentId;
    const agent = simState.agents.find(a => a.id === agentId);
    const panel = document.getElementById('wfAgentInspectorBox');
    if (!panel || !agent) return;

    agent.isPausedForChat = true; // Pause gerak karakter saat diajak bicara

    if (!simState.chatHistories[agent.id]) {
      simState.chatHistories[agent.id] = [
        {
          sender: 'agent',
          time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          text: `Halo! Saya ${agent.name} (${agent.position} • ${agent.wh} / Reg ${agent.region}). Sifat kerja saya ${agent.trait}. Silakan tanya kondisi lapangan atau beri perintah tugas!`
        }
      ];
    }

    const moodBadge = agent.mood === 'HAPPY'
      ? '<span class="px-1.5 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 rounded-xs text-[9px] font-extrabold">OPTIMAL</span>'
      : (agent.mood === 'FOCUSED'
        ? '<span class="px-1.5 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-400/40 rounded-xs text-[9px] font-extrabold">FOKUS</span>'
        : '<span class="px-1.5 py-0.5 bg-rose-500/20 text-rose-300 border border-rose-400/40 rounded-xs text-[9px] font-extrabold">ALERT KPI</span>');

    panel.innerHTML = `
      <div class="bg-slate-900 border border-sky-500/40 rounded-xs p-2 space-y-1.5 shrink-0">
        <div class="flex items-center justify-between">
          <div>
            <div class="text-[11.5px] font-black text-white">${agent.name}</div>
            <div class="text-[9.5px] text-sky-300 font-semibold">${agent.position} • ${agent.wh} • Reg ${agent.region}</div>
          </div>
          ${moodBadge}
        </div>

        <div class="text-[9px] text-amber-300 font-bold">Persona: ${agent.trait} • Channel: ${agent.ch}</div>

        <div class="grid grid-cols-2 gap-1.5 text-[9px]">
          <div class="bg-slate-950 p-1.5 rounded-xs border border-slate-800">
            <div class="flex justify-between text-slate-300"><span>%EC Strike</span><b class="text-emerald-400">${agent.pctEc}%</b></div>
            <div class="w-full h-1.5 bg-slate-800 rounded-xs mt-1 overflow-hidden"><div class="h-full bg-emerald-500" style="width:${Math.min(100, agent.pctEc)}%"></div></div>
          </div>
          <div class="bg-slate-950 p-1.5 rounded-xs border border-slate-800">
            <div class="flex justify-between text-slate-300"><span>Volume</span><b class="text-amber-300">${Math.round(agent.volPack).toLocaleString('id-ID')} Pk</b></div>
            <div class="text-[8.5px] text-cyan-300 mt-0.5">Dropsize: <b>${agent.dropsize.toFixed(1)} Pk</b></div>
          </div>
        </div>

        <div class="space-y-1">
          <div class="text-[9px] font-extrabold text-slate-400 uppercase">Instruksi Tugas Langsung:</div>
          <div class="grid grid-cols-2 gap-1 text-[9px] font-bold">
            <button type="button" onclick="sendSimDirective('${agent.id}', 'MARKET_WS', 'Kejar Order Besar WS')"
              class="px-1.5 py-1 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xs cursor-pointer truncate">Kejar WS</button>
            <button type="button" onclick="sendSimDirective('${agent.id}', 'MARKET_NONWS', 'Penetrasi NPL & Ritel')"
              class="px-1.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-xs cursor-pointer truncate">Ekspansi NPL</button>
            <button type="button" onclick="sendSimDirective('${agent.id}', 'WAREHOUSE', 'Cek Stok & FIFO PC 2026')"
              class="px-1.5 py-1 bg-indigo-700 hover:bg-indigo-600 text-white rounded-xs cursor-pointer truncate">Cek Gudang</button>
            <button type="button" onclick="sendSimDirective('${agent.id}', 'BRIEFING', 'Evaluasi Briefing PDCA')"
              class="px-1.5 py-1 bg-sky-700 hover:bg-sky-600 text-white rounded-xs cursor-pointer truncate">Briefing PDCA</button>
          </div>
        </div>
      </div>

      <!-- Tab Switch: Chat Langsung vs Memory Stream -->
      <div class="flex-1 bg-slate-900 border border-slate-700 rounded-xs p-2 flex flex-col min-h-[150px] overflow-hidden">
        <div class="flex items-center justify-between pb-1 border-b border-slate-800 shrink-0 text-[9.5px]">
          <div class="flex items-center gap-1">
            <button type="button" onclick="switchWfInspectorTab('chat')" id="wfTabBtn_chat"
              class="px-2 py-0.5 rounded-xs bg-sky-600 text-white font-extrabold cursor-pointer">💬 Chat Langsung</button>
            <button type="button" onclick="switchWfInspectorTab('memory')" id="wfTabBtn_memory"
              class="px-2 py-0.5 rounded-xs bg-slate-800 text-slate-300 font-bold cursor-pointer">🧠 Memory Stream</button>
          </div>
          <span class="text-[8.5px] text-emerald-400 font-semibold">Paused for Chat</span>
        </div>

        <div id="wfChatPanelWrap" class="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div id="wfAgentChatMessages" class="flex-1 overflow-y-auto space-y-1.5 py-1.5 pr-1 text-[10px]"></div>
          <div class="flex items-center gap-1 pt-1 border-t border-slate-800 shrink-0">
            <input type="text" id="wfAgentChatInput" onkeyup="if(event.key==='Enter') submitAgentChat()"
              placeholder="Tanya stok, EC, atau ingatan..." class="w-full px-2 py-1 bg-slate-950 border border-slate-700 rounded-xs text-white text-[10px] focus:outline-none focus:border-sky-400" />
            <button type="button" id="wfChatSendBtn" onclick="submitAgentChat()"
              class="px-2.5 py-1 bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-[10px] rounded-xs cursor-pointer shrink-0">Kirim</button>
          </div>
        </div>

        <div id="wfMemoryPanelWrap" class="hidden flex-1 overflow-y-auto space-y-1.5 py-1.5 pr-1 text-[9.5px]"></div>
      </div>
    `;

    renderAgentChatMessages(agent.id);
    renderAgentMemoryList(agent.id);
  }

  window.switchWfInspectorTab = function (tab) {
    simState.inspectorTab = tab;
    const chatWrap = document.getElementById('wfChatPanelWrap');
    const memWrap = document.getElementById('wfMemoryPanelWrap');
    const btnChat = document.getElementById('wfTabBtn_chat');
    const btnMem = document.getElementById('wfTabBtn_memory');

    if (tab === 'memory') {
      chatWrap?.classList.add('hidden');
      memWrap?.classList.remove('hidden');
      if (btnMem) btnMem.className = 'px-2 py-0.5 rounded-xs bg-purple-600 text-white font-extrabold cursor-pointer';
      if (btnChat) btnChat.className = 'px-2 py-0.5 rounded-xs bg-slate-800 text-slate-300 font-bold cursor-pointer';
      if (simState.selectedAgentId) renderAgentMemoryList(simState.selectedAgentId);
    } else {
      memWrap?.classList.add('hidden');
      chatWrap?.classList.remove('hidden');
      if (btnChat) btnChat.className = 'px-2 py-0.5 rounded-xs bg-sky-600 text-white font-extrabold cursor-pointer';
      if (btnMem) btnMem.className = 'px-2 py-0.5 rounded-xs bg-slate-800 text-slate-300 font-bold cursor-pointer';
    }
  };

  function renderAgentChatMessages(agentId) {
    const box = document.getElementById('wfAgentChatMessages');
    if (!box) return;
    const msgs = simState.chatHistories[agentId] || [];
    box.innerHTML = msgs.map(m => {
      if (m.sender === 'user') {
        return `<div class="text-right"><span class="inline-block bg-sky-600 text-white px-2 py-1 rounded-xs text-left">${m.text}</span></div>`;
      }
      return `<div class="text-left"><span class="inline-block bg-slate-800 border border-slate-700 text-slate-100 px-2 py-1 rounded-xs">${m.text}</span></div>`;
    }).join('');
    box.scrollTop = box.scrollHeight;
  }

  function renderAgentMemoryList(agentId) {
    const box = document.getElementById('wfMemoryPanelWrap');
    if (!box) return;
    const mems = simState.memories[agentId] || [];
    box.innerHTML = mems.map(m => `
      <div class="bg-slate-950 border border-slate-800 rounded-xs p-1.5">
        <div class="flex justify-between text-[8.5px] text-purple-300 font-bold">
          <span>${m.type}</span>
          <span class="text-slate-500 font-mono">${m.time}</span>
        </div>
        <div class="text-slate-200 mt-0.5 leading-snug">${m.text}</div>
      </div>
    `).join('');
  }

  window.submitAgentChat = async function () {
    const inp = document.getElementById('wfAgentChatInput');
    const sendBtn = document.getElementById('wfChatSendBtn');
    const agent = simState.agents.find(a => a.id === simState.selectedAgentId);
    if (!inp || !agent) return;
    const q = inp.value.trim();
    if (!q) return;
    inp.value = '';

    const now = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    simState.chatHistories[agent.id].push({ sender: 'user', time: now, text: q });
    appendAgentMemory(agent.id, 'DIALOG', `User bertanya: "${q}"`);
    renderAgentChatMessages(agent.id);

    if (sendBtn) sendBtn.disabled = true;
    let reply = await callFreeGeminiForAgent(agent, q);
    if (!reply) {
      reply = generateOfflineSmallvilleReply(agent, q);
    }
    if (sendBtn) sendBtn.disabled = false;

    simState.chatHistories[agent.id].push({ sender: 'agent', time: now, text: reply });
    appendAgentMemory(agent.id, 'RESPONSE', `Saya menjawab: "${reply}"`);
    agent.speechText = reply;
    agent.speechTimer = 5.5;

    renderAgentChatMessages(agent.id);
    renderAgentMemoryList(agent.id);
    pushSimLog(`User ↔ ${agent.name}`, reply);
  };

  window.sendSimDirective = function (agentId, targetZone, directiveText) {
    const agent = simState.agents.find(a => a.id === agentId);
    if (!agent) return;
    agent.customDirective = directiveText;
    agent.isPausedForChat = false; // Lanjutkan berjalan menuju lokasi tugas baru
    assignRoomDestination(agent, targetZone);
    agent.speechText = `Siap laksanakan: ${directiveText}!`;
    agent.speechTimer = 5;

    const now = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    if (!simState.chatHistories[agent.id]) simState.chatHistories[agent.id] = [];
    const ack = `Instruksi diterima: "${directiveText}". Saya langsung menuju ${targetZone.replace('_', ' ')} sekarang!`;
    simState.chatHistories[agent.id].push({ sender: 'agent', time: now, text: ack });
    appendAgentMemory(agent.id, 'DIRECTIVE', `Menerima perintah: "${directiveText}" → bergerak ke ${targetZone}`);

    renderAgentChatMessages(agent.id);
    renderAgentMemoryList(agent.id);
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
  // 7. INJECT WORKSPACE UI & MOUNT VIEW
  // =========================================================================
  function injectWorkforceSimSection() {
    if (document.getElementById('tab-workforcesim')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const section = document.createElement('section');
    section.id = 'tab-workforcesim';
    section.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2 gap-1.5 bg-[#090D16] text-slate-100';
    section.innerHTML = `
      <!-- Top Control Bar -->
      <div class="bg-slate-900 border border-slate-700 rounded-xs px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-2">
          <span class="px-2 py-0.5 bg-emerald-400 text-slate-950 font-black text-[10px] rounded-xs">GENERATIVE AGENTS</span>
          <span class="text-[12px] font-extrabold text-white">Workforce Live Sim • Smallville &amp; The Sims 2.5D</span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 text-[10px]">
          <button type="button" id="wfBrainModeBadge" onclick="promptFreeGeminiKey()" title="Klik untuk opsional masukkan Gemini API Key gratis">
            ⚡ Smallville Engine (Free)
          </button>
          <select id="wfSimWhFilter" onchange="onWfSimWhFilterChange(this.value)"
            class="px-2 py-1 bg-slate-800 border border-slate-600 rounded-xs font-bold text-amber-300">
            <option value="ALL">ALL Warehouse (3 WH)</option>
            <option value="Banjarmasin_Wh">Banjarmasin_Wh</option>
            <option value="Batulicin_Wh">Batulicin_Wh</option>
            <option value="Hulu Sungai_Wh">Hulu Sungai_Wh</option>
          </select>
          <button type="button" onclick="setWfSimSpeed(1)" class="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xs font-bold cursor-pointer">1x</button>
          <button type="button" onclick="setWfSimSpeed(2.5)" class="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xs font-bold cursor-pointer">2.5x</button>
          <button type="button" onclick="stopWorkforceSim(); switchTab('utama')"
            class="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xs cursor-pointer">
            Close
          </button>
        </div>
      </div>

      <!-- Main Simulation Split Screen -->
      <div class="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2 min-h-0 overflow-hidden">
        <!-- Left 8 Cols: Interactive 2.5D Floorplan Canvas -->
        <div class="lg:col-span-8 bg-slate-950 border border-slate-700 rounded-xs relative min-h-[300px] overflow-hidden">
          <canvas id="wfSimCanvas" class="w-full h-full block cursor-pointer"></canvas>
          <div class="absolute bottom-2 left-2 bg-slate-950/90 border border-slate-700 px-2.5 py-1 rounded-xs text-[9.5px] text-slate-300 flex flex-wrap items-center gap-3">
            <span>Klik pekerja untuk pause &amp; bicara langsung</span>
            <span class="text-emerald-400 font-bold">◆ Optimal (%EC &ge; 85%)</span>
            <span class="text-amber-400 font-bold">◆ Fokus (72–84%)</span>
            <span class="text-rose-400 font-bold">◆ Alert KPI (&lt; 72%)</span>
          </div>
        </div>

        <!-- Right 4 Cols: Character Inspector, Direct Chat, Memory Stream & Live Log -->
        <div class="lg:col-span-4 flex flex-col gap-1.5 min-h-0 overflow-hidden">
          <div id="wfAgentInspectorBox" class="flex-1 flex flex-col gap-1.5 min-h-0 overflow-y-auto">
            <div class="bg-slate-900 border border-slate-700 rounded-xs p-3 text-center text-[10.5px] text-slate-400">
              Klik salah satu pekerja di layar simulasi untuk membuka profil, Memory Stream, dan obrolan langsung.
            </div>
          </div>

          <div class="h-32 bg-slate-900 border border-slate-700 rounded-xs p-2 flex flex-col shrink-0 overflow-hidden">
            <div class="text-[9.5px] font-extrabold text-amber-300 uppercase pb-1 border-b border-slate-800 shrink-0">
              📡 Live Obrolan &amp; Aktivitas Tim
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

        let closest = null;
        let bestDist = 0.055;
        getFilteredAgents().forEach(a => {
          const d = Math.hypot(a.x - clickX, a.y - clickY);
          if (d < bestDist) {
            bestDist = d;
            closest = a;
          }
        });

        if (closest) {
          selectAgentById(closest.id);
        }
      });
    }
  }

  window.onWfSimWhFilterChange = function (val) {
    simState.whFilter = val || 'ALL';
    const list = getFilteredAgents();
    if (list.length > 0) selectAgentById(list[0].id);
  };

  window.setWfSimSpeed = function (spd) {
    simState.simSpeed = spd;
  };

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
      breadcrumb.textContent = 'Control Monitoring. > Workforce Live Sim';
    }

    await loadLiveSimulationData();
    if (simState.agents.length > 0 && !simState.selectedAgentId) {
      selectAgentById(simState.agents[0].id);
    }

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
