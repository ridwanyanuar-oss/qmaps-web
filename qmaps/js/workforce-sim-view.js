// =========================================================================
// QMAPS MODULE: WORKFORCE LIVE SIM (GENERATIVE THE SIMS-STYLE AGENT ENGINE)
// File: qmaps/js/workforce-sim-view.js
// Data-Driven: Org System + CM EC + Sales Detail + Dep. Stock + Situation Analysis
// =========================================================================
(function () {
  window.__QMAPS_WORKFORCE_SIM_LOADED__ = true;

  const DEP_STOCK_SHEET_ID = '10AK6UVfbOCtUwTrOtx81B29RytGv0T06OQAlJ2VSStw';
  const CM_EC_SHEET_ID = '1wMgdwW63cDbhqZV17sx8HM4UiHIYX2hKFhJQl_FwxlY';
  const ROUTING_SHEET_ID = '1UMqNSufnXldksa_9_Gk47iaF7MSQNBdtg_UUCDUqlSI';
  const ALLOWED_WH_LIST = ['Banjarmasin_Wh', 'Batulicin_Wh', 'Hulu Sungai_Wh'];

  const simState = {
    isRunning: false,
    rafId: null,
    lastTick: 0,
    simSpeed: 1,
    whFilter: 'ALL',
    agents: [],
    selectedAgentId: null,
    chatHistories: {}, // { agentId: [ { sender: 'user'|'agent', text, time } ] }
    globalLogs: [],
    whMetrics: {},
    dataLoaded: false
  };

  // Tata Ruang 4 Zona Operasional (Koordinat Relatif 0.0 - 1.0)
  const ZONES = [
    {
      id: 'BRIEFING',
      name: '1. COMMAND & BRIEFING ROOM',
      sub: 'Area Manager • Evaluasi 4C & PDCA',
      x: 0.02, y: 0.04, w: 0.46, h: 0.42,
      bg: '#1E293B', border: '#38BDF8', accent: '#38BDF8'
    },
    {
      id: 'WAREHOUSE',
      name: '2. DEP. STOCK WAREHOUSE',
      sub: 'Admin Gudang • PC 2026/2027 & DOI',
      x: 0.52, y: 0.04, w: 0.46, h: 0.42,
      bg: '#1E1B4B', border: '#A78BFA', accent: '#C4B5FD'
    },
    {
      id: 'MARKET_WS',
      name: '3. ZONA PASAR WS (WHOLESALER)',
      sub: 'Salesman • High Dropsize & Volume',
      x: 0.02, y: 0.52, w: 0.46, h: 0.44,
      bg: '#064E3B', border: '#34D399', accent: '#6EE7B7'
    },
    {
      id: 'MARKET_NONWS',
      name: '4. ZONA PASAR NON WS & NPL',
      sub: 'Salesman • Outlet Coverage & Distribusi',
      x: 0.52, y: 0.52, w: 0.46, h: 0.44,
      bg: '#451A03', border: '#FBBF24', accent: '#FDE68A'
    }
  ];

  // =========================================================================
  // 1. HELPER NORMALISASI & PARSING DATA RIIL Q-MAPS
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

  async function loadLiveSimulationData() {
    if (simState.dataLoaded && simState.agents.length > 0) return;

    const orgList = [];
    const orgByNik = {};
    const orgByReg = {};

    // 1. Muat Org System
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

          const item = { id: nik || `${reg}_${name}`, nik, name, wh, region: reg || '-', position: pos };
          orgList.push(item);
          if (nik) orgByNik[nik] = item;
          if (reg) orgByReg[reg] = item;
        });
      }
    } catch (_) {}

    // Fallback jika Org System kosong
    if (orgList.length === 0) {
      orgList.push(
        { id: 'AM01', nik: '2018001', name: 'Ridwan Yanuar', wh: 'Banjarmasin_Wh', region: 'ALL', position: 'Area Manager' },
        { id: 'WH01', nik: '2020011', name: 'Admin Gudang Bjm', wh: 'Banjarmasin_Wh', region: 'BJM', position: 'Warehouse Admin' },
        { id: 'WH02', nik: '2020012', name: 'Admin Gudang Btl', wh: 'Batulicin_Wh', region: 'BTL', position: 'Warehouse Admin' },
        { id: 'WH03', nik: '2020013', name: 'Admin Gudang Hss', wh: 'Hulu Sungai_Wh', region: 'HSS', position: 'Warehouse Admin' }
      );
    }

    // 2. Muat CM EC Report untuk produktivitas masing-masing pekerja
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

    // 3. Muat Dep. Stock Status untuk kondisi gudang
    const whStock = {
      'Banjarmasin_Wh': { pack: 0, bio: 0, topBrand: '-' },
      'Batulicin_Wh': { pack: 0, bio: 0, topBrand: '-' },
      'Hulu Sungai_Wh': { pack: 0, bio: 0, topBrand: '-' }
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
          if (pk > 0 && whStock[wh].topBrand === '-') whStock[wh].topBrand = brd;
        });
      }
    } catch (_) {}

    simState.whMetrics = whStock;

    // Pastikan ada perwakilan Admin Gudang & Area Manager jika belum ada di sheet Lvl
    const hasAm = orgList.some(u => u.position.toUpperCase().includes('MANAGER'));
    if (!hasAm) {
      orgList.unshift({ id: 'AM_BJM', nik: 'AM-01', name: 'Ridwan Yanuar', wh: 'Banjarmasin_Wh', region: 'AMO', position: 'Area Manager' });
    }
    ALLOWED_WH_LIST.forEach((w, idx) => {
      const hasWhAdmin = orgList.some(u => u.wh === w && u.position.toUpperCase().includes('ADMIN'));
      if (!hasWhAdmin) {
        orgList.push({ id: `ADM_${idx}`, nik: `WH-0${idx + 1}`, name: `Admin ${w.replace('_Wh', '')}`, wh: w, region: w.slice(0, 3).toUpperCase(), position: 'Warehouse Admin' });
      }
    });

    // Bangun Agen dengan Karakteristik & Kepribadian Unik
    const traits = ['Analitis & Teliti', 'Agresif Kejar Target', 'Komunikatif & Persuasif', 'Taktis & Cepat', 'Disiplin Rute'];
    const hairColors = ['#0F172A', '#451A03', '#78350F', '#1E293B', '#312E81'];

    simState.agents = orgList.slice(0, 28).map((u, idx) => {
      const m = srMetrics[u.nik] || srMetrics[u.region] || { cm: 120, ec: 102, pack: 1800, ch: idx % 3 === 0 ? 'WS' : 'NON WS' };
      const pctEc = m.cm > 0 ? Math.round((m.ec / m.cm) * 100) : 85;
      const dropsize = m.ec > 0 ? (m.pack / m.ec) : 15;
      const posUp = u.position.toUpperCase();

      let homeZone = 'MARKET_NONWS';
      let roleType = 'SALESMAN';
      let shirtColor = '#F59E0B';

      if (posUp.includes('MANAGER') || posUp.includes('SUPERVISOR') || posUp.includes('LEADER')) {
        homeZone = 'BRIEFING';
        roleType = 'LEADER';
        shirtColor = '#38BDF8';
      } else if (posUp.includes('ADMIN') || posUp.includes('WAREHOUSE')) {
        homeZone = 'WAREHOUSE';
        roleType = 'WAREHOUSE';
        shirtColor = '#A78BFA';
      } else if (m.ch === 'WS') {
        homeZone = 'MARKET_WS';
        roleType = 'SALES_WS';
        shirtColor = '#10B981';
      }

      const z = ZONES.find(zn => zn.id === homeZone) || ZONES[0];
      const startX = z.x + 0.06 + Math.random() * (z.w - 0.12);
      const startY = z.y + 0.10 + Math.random() * (z.h - 0.16);

      // Mood berdasarkan performa nyata
      let mood = 'HAPPY';
      if (roleType === 'WAREHOUSE' && (whStock[u.wh]?.pack || 0) < 5000) mood = 'STRESSED';
      else if (pctEc < 72) mood = 'STRESSED';
      else if (pctEc < 85) mood = 'FOCUSED';

      return {
        ...u,
        roleType,
        homeZone,
        currentZone: homeZone,
        x: startX,
        y: startY,
        targetX: startX,
        targetY: startY,
        speed: 0.035 + Math.random() * 0.02,
        walkPhase: Math.random() * Math.PI * 2,
        shirtColor,
        hairColor: hairColors[idx % hairColors.length],
        trait: traits[idx % traits.length],
        ch: m.ch,
        cm: m.cm,
        ec: m.ec,
        pctEc,
        volPack: m.pack,
        dropsize,
        mood,
        energy: Math.min(100, Math.max(45, 65 + (idx % 30))),
        speechText: '',
        speechTimer: 0,
        customDirective: '',
        nextThinkIn: 1 + Math.random() * 3
      };
    });

    simState.dataLoaded = true;
    pushSimLog('SYSTEM', `Simulasi hidup aktif: ${simState.agents.length} personel dimuat dari Org System & Live Database.`);
  }

  function pushSimLog(actor, msg) {
    const time = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    simState.globalLogs.unshift({ time, actor, msg });
    if (simState.globalLogs.length > 35) simState.globalLogs.pop();
    renderSimFeedList();
  }

  // =========================================================================
  // 2. GENERATIVE AI DIALOGUE & SITUATION BEHAVIOR ENGINE
  // =========================================================================
  function pickNewTargetInZone(agent, zoneId) {
    const z = ZONES.find(zn => zn.id === zoneId) || ZONES[0];
    agent.currentZone = z.id;
    agent.targetX = z.x + 0.05 + Math.random() * (z.w - 0.10);
    agent.targetY = z.y + 0.11 + Math.random() * (z.h - 0.16);
  }

  function generateAgentThoughtOrSpeech(agent, nearbyAgent = null) {
    if (agent.customDirective) {
      return `Siap laksanakan: ${agent.customDirective}!`;
    }

    const stk = simState.whMetrics[agent.wh] || { pack: 0, bio: 0, topBrand: 'Esse' };

    if (nearbyAgent) {
      if (agent.roleType === 'LEADER') {
        return `Halo ${nearbyAgent.name.split(' ')[0]}, kawal %EC (${nearbyAgent.pctEc}%) & penetrasi NPL di ${nearbyAgent.region} ya!`;
      }
      if (agent.roleType === 'WAREHOUSE') {
        return `Info ${agent.wh}: Stok ready ${Math.round(stk.pack).toLocaleString('id-ID')} Pack, pastikan FIFO PC 2026 jalan!`;
      }
      if (nearbyAgent.roleType === 'WAREHOUSE') {
        return `Siap! Orderan di ${agent.region} lagi kencang (${Math.round(agent.volPack).toLocaleString('id-ID')} Pk), mohon stok aman.`;
      }
      return `Gimana rute ${nearbyAgent.region}? Dropsize saya tembus ${agent.dropsize.toFixed(1)} Pack/EC nih!`;
    }

    if (agent.roleType === 'LEADER') {
      return `Evaluasi 4C: Memantau keseimbangan WS vs NON WS & proyeksi EOM ${agent.wh}...`;
    }
    if (agent.roleType === 'WAREHOUSE') {
      return `Cek fisik gudang ${agent.wh}: Total ${stk.bio.toFixed(1)} Bio (${stk.topBrand}).`;
    }
    if (agent.pctEc >= 85) {
      return `Mantap! Strike rate ${agent.pctEc}% di ${agent.region}, lanjut tawar SKU NPL!`;
    }
    return `Kejar konversi EC di ${agent.region} (saat ini ${agent.pctEc}%), fokus outlet potensial!`;
  }

  function generateDirectReplyToUser(agent, userQuestion) {
    const q = String(userQuestion || '').toLowerCase();
    const stk = simState.whMetrics[agent.wh] || { pack: 0, bio: 0, topBrand: 'Esse' };

    if (q.includes('stok') || q.includes('stock') || q.includes('gudang') || q.includes('doi')) {
      return `Laporan dari ${agent.wh}: Saat ini posisi stok gudang tercatat ${Math.round(stk.pack).toLocaleString('id-ID')} Pack (${stk.bio.toFixed(2)} Bio) dengan SKU utama ${stk.topBrand}. Saya pastikan rotasi FIFO PC 2026 tetap prioritas.`;
    }
    if (q.includes('ec') || q.includes('kunjungan') || q.includes('cm') || q.includes('rute')) {
      const advice = agent.pctEc >= 85
        ? 'Konversi saya sangat sehat, sekarang saya sedang melakukan cross-selling brand NPL.'
        : 'Memang ada beberapa outlet CM yang menunda order, saya sedang jadwalkan kunjungan ulang sore ini.';
      return `Untuk wilayah ${agent.region} (${agent.wh}), catatan saya adalah ${Math.round(agent.ec)} EC dari ${Math.round(agent.cm)} CM (%EC: ${agent.pctEc}%). ${advice}`;
    }
    if (q.includes('target') || q.includes('rencana') || q.includes('pdca') || q.includes('apa')) {
      return `Dengan karakter kerja saya yang ${agent.trait}, fokus saya saat ini di zona ${agent.currentZone.replace('_', ' ')} adalah menjaga dropsize ${agent.dropsize.toFixed(1)} Pack/EC dan mengamankan volume ${Math.round(agent.volPack).toLocaleString('id-ID')} Pack.`;
    }
    return `Halo Pak/Bu! Saya ${agent.name} (${agent.position} - ${agent.wh} / Reg ${agent.region}). Saat ini produktivitas saya di %EC ${agent.pctEc}% dengan total ${Math.round(agent.volPack).toLocaleString('id-ID')} Pack. Ada arahan khusus untuk rute saya?`;
  }

  function stepSimulation(dt) {
    const visibleAgents = getFilteredAgents();
    for (let i = 0; i < visibleAgents.length; i++) {
      const a = visibleAgents[i];
      if (a.speechTimer > 0) {
        a.speechTimer = Math.max(0, a.speechTimer - dt);
        if (a.speechTimer === 0) a.speechText = '';
      }

      const dx = a.targetX - a.x;
      const dy = a.targetY - a.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 0.006) {
        const move = Math.min(dist, a.speed * dt * simState.simSpeed);
        a.x += (dx / dist) * move;
        a.y += (dy / dist) * move;
        a.walkPhase += dt * 9 * simState.simSpeed;
      } else {
        a.nextThinkIn -= dt * simState.simSpeed;
        if (a.nextThinkIn <= 0) {
          a.nextThinkIn = 2.5 + Math.random() * 4;
          // Kadang-kadang berpindah ke Briefing Room atau Warehouse untuk koordinasi lintas fungsi
          if (!a.customDirective && Math.random() < 0.22) {
            const crossZone = a.roleType === 'LEADER'
              ? (Math.random() < 0.5 ? 'WAREHOUSE' : 'MARKET_WS')
              : 'BRIEFING';
            pickNewTargetInZone(a, crossZone);
          } else {
            pickNewTargetInZone(a, a.homeZone);
          }

          // Cek rekan terdekat untuk memicu obrolan generatif
          if (!a.speechText && Math.random() < 0.45) {
            const neighbor = visibleAgents.find(other => other.id !== a.id && Math.hypot(other.x - a.x, other.y - a.y) < 0.11);
            const line = generateAgentThoughtOrSpeech(a, neighbor || null);
            a.speechText = line;
            a.speechTimer = 4.5;
            if (neighbor) {
              pushSimLog(`${a.name} → ${neighbor.name}`, line);
            }
          }
        }
      }
    }
  }

  // =========================================================================
  // 3. CANVAS 2D SIMS RENDERER (TATA RUANG + KARAKTER + PLUMBOB + BUBBLE)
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

    // Latar Lantai Grid
    ctx.fillStyle = '#0B1120';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    const step = 28;
    for (let gx = 0; gx < W; gx += step) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
    }
    for (let gy = 0; gy < H; gy += step) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
    }

    // Gambar 4 Ruangan / Zona Tata Ruang
    ZONES.forEach(z => {
      const zx = z.x * W;
      const zy = z.y * H;
      const zw = z.w * W;
      const zh = z.h * H;

      ctx.fillStyle = z.bg;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(zx, zy, zw, zh);
      ctx.globalAlpha = 1;

      ctx.strokeStyle = z.border;
      ctx.lineWidth = 2;
      ctx.strokeRect(zx, zy, zw, zh);

      // Header Zona
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(zx + 4, zy + 4, zw - 8, 32);
      ctx.fillStyle = z.accent;
      ctx.font = '800 11px "Segoe UI", Arial, sans-serif';
      ctx.fillText(z.name, zx + 12, zy + 18);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 9.5px "Segoe UI", Arial, sans-serif';
      ctx.fillText(z.sub, zx + 12, zy + 31);

      // Properti Furnitur Simbolik per Ruangan
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      if (z.id === 'BRIEFING') {
        ctx.fillRect(zx + zw * 0.3, zy + zh * 0.45, zw * 0.4, zh * 0.25); // Meja Rapat
      } else if (z.id === 'WAREHOUSE') {
        for (let p = 0; p < 3; p++) {
          ctx.fillRect(zx + 18 + p * (zw * 0.3), zy + zh * 0.48, zw * 0.22, zh * 0.22); // Palet Stok
        }
      } else {
        for (let s = 0; s < 2; s++) {
          ctx.fillRect(zx + 20 + s * (zw * 0.45), zy + zh * 0.5, zw * 0.32, zh * 0.18); // Rak Outlet
        }
      }
    });

    // Urutkan agen berdasarkan Y (painter's algorithm)
    const agents = [...getFilteredAgents()].sort((a, b) => a.y - b.y);

    agents.forEach(a => {
      const px = a.x * W;
      const py = a.y * H;
      const isSelected = a.id === simState.selectedAgentId;
      const bob = Math.abs(Math.sin(a.walkPhase)) * 2.5;

      // Ring seleksi jika diklik user
      if (isSelected) {
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(px, py + 12, 16, 7, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Bayangan kaki
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(px, py + 12, 10, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Kaki berjalan
      const legSwing = Math.sin(a.walkPhase) * 3;
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(px - 3, py + 4);
      ctx.lineTo(px - 3 - legSwing, py + 12);
      ctx.moveTo(px + 3, py + 4);
      ctx.lineTo(px + 3 + legSwing, py + 12);
      ctx.stroke();

      // Badan / Seragam
      ctx.fillStyle = a.shirtColor;
      ctx.beginPath();
      ctx.roundRect(px - 7, py - 9 - bob, 14, 14, 4);
      ctx.fill();

      // Kepala
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(px, py - 15 - bob, 6.5, 0, Math.PI * 2);
      ctx.fill();

      // Rambut
      ctx.fillStyle = a.hairColor;
      ctx.beginPath();
      ctx.arc(px, py - 17 - bob, 6.5, Math.PI, Math.PI * 2);
      ctx.fill();

      // Sims Plumbob (Kristal Mood di atas kepala)
      const plumbobY = py - 31 - bob;
      ctx.fillStyle = a.mood === 'HAPPY' ? '#22C55E' : (a.mood === 'FOCUSED' ? '#FBBF24' : '#EF4444');
      ctx.beginPath();
      ctx.moveTo(px, plumbobY - 6);
      ctx.lineTo(px + 4.5, plumbobY);
      ctx.lineTo(px, plumbobY + 6);
      ctx.lineTo(px - 4.5, plumbobY);
      ctx.closePath();
      ctx.fill();

      // Label Nama & Region
      ctx.font = '700 9.5px "Segoe UI", Arial, sans-serif';
      const shortName = a.name.split(' ').slice(0, 2).join(' ');
      const tag = `${shortName} [${a.region}]`;
      const tw = ctx.measureText(tag).width + 8;
      ctx.fillStyle = isSelected ? '#0284C7' : 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(px - tw / 2, py + 15, tw, 13);
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText(tag, px, py + 24.5);
      ctx.textAlign = 'left';
    });

    // Gambar Balon Percakapan (Speech Bubble) di lapisan paling atas
    agents.forEach(a => {
      if (!a.speechText) return;
      const px = a.x * W;
      const py = a.y * H - 44;
      ctx.font = '600 9.5px "Segoe UI", Arial, sans-serif';
      const text = a.speechText.length > 56 ? a.speechText.slice(0, 53) + '...' : a.speechText;
      const bw = Math.min(250, ctx.measureText(text).width + 14);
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
      ctx.fillText(text, bx + 7, by + 13);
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
  // 4. INTERAKSI USER DENGAN KARAKTER (INSPECTOR, CHAT & PERINTAH PDCA)
  // =========================================================================
  function selectAgentById(agentId) {
    simState.selectedAgentId = agentId;
    const agent = simState.agents.find(a => a.id === agentId);
    const panel = document.getElementById('wfAgentInspectorBox');
    if (!panel || !agent) return;

    if (!simState.chatHistories[agent.id]) {
      simState.chatHistories[agent.id] = [
        {
          sender: 'agent',
          time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          text: `Halo! Saya ${agent.name} (${agent.position} • ${agent.wh} / Reg ${agent.region}). Sifat kerja saya ${agent.trait}. Silakan tanya kondisi lapangan atau beri instruksi!`
        }
      ];
    }

    const moodBadge = agent.mood === 'HAPPY'
      ? '<span class="px-1.5 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 rounded-xs text-[9px] font-extrabold">OPTIMAL</span>'
      : (agent.mood === 'FOCUSED'
        ? '<span class="px-1.5 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-400/40 rounded-xs text-[9px] font-extrabold">FOKUS</span>'
        : '<span class="px-1.5 py-0.5 bg-rose-500/20 text-rose-300 border border-rose-400/40 rounded-xs text-[9px] font-extrabold">ALERT KPI</span>');

    panel.innerHTML = `
      <div class="bg-slate-900 border border-sky-500/40 rounded-xs p-2 space-y-1.5">
        <div class="flex items-center justify-between">
          <div>
            <div class="text-[11.5px] font-black text-white">${agent.name}</div>
            <div class="text-[9.5px] text-sky-300 font-semibold">${agent.position} • ${agent.wh} • Reg ${agent.region}</div>
          </div>
          ${moodBadge}
        </div>

        <div class="text-[9px] text-amber-300 font-bold">Karakter: ${agent.trait} • Channel: ${agent.ch}</div>

        <!-- Sims Needs & KPI Bars -->
        <div class="grid grid-cols-2 gap-1.5 text-[9px]">
          <div class="bg-slate-950 p-1.5 rounded-xs border border-slate-800">
            <div class="flex justify-between text-slate-300"><span>%EC Strike</span><b class="text-emerald-400">${agent.pctEc}%</b></div>
            <div class="w-full h-1.5 bg-slate-800 rounded-xs mt-1 overflow-hidden"><div class="h-full bg-emerald-500" style="width:${Math.min(100, agent.pctEc)}%"></div></div>
          </div>
          <div class="bg-slate-950 p-1.5 rounded-xs border border-slate-800">
            <div class="flex justify-between text-slate-300"><span>Energi Kerja</span><b class="text-sky-400">${agent.energy}%</b></div>
            <div class="w-full h-1.5 bg-slate-800 rounded-xs mt-1 overflow-hidden"><div class="h-full bg-sky-500" style="width:${agent.energy}%"></div></div>
          </div>
        </div>

        <div class="flex justify-between text-[9.5px] bg-slate-950 px-2 py-1 rounded-xs border border-slate-800 font-mono">
          <span>Vol: <b class="text-amber-300">${Math.round(agent.volPack).toLocaleString('id-ID')} Pk</b></span>
          <span>Drop: <b class="text-cyan-300">${agent.dropsize.toFixed(1)} Pk</b></span>
        </div>

        <!-- Perintah Langsung (Direct PDCA Command) -->
        <div class="space-y-1">
          <div class="text-[9px] font-extrabold text-slate-400 uppercase">Beri Perintah Langsung (Ubah Aksi Agen):</div>
          <div class="grid grid-cols-2 gap-1 text-[9px] font-bold">
            <button type="button" onclick="sendSimDirective('${agent.id}', 'MARKET_WS', 'Fokus Order Besar WS')"
              class="px-1.5 py-1 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xs cursor-pointer truncate">Kejar WS</button>
            <button type="button" onclick="sendSimDirective('${agent.id}', 'MARKET_NONWS', 'Penetrasi NPL & Ritel')"
              class="px-1.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-xs cursor-pointer truncate">Ekspansi NPL</button>
            <button type="button" onclick="sendSimDirective('${agent.id}', 'WAREHOUSE', 'Cek Stok & FIFO PC 2026')"
              class="px-1.5 py-1 bg-indigo-700 hover:bg-indigo-600 text-white rounded-xs cursor-pointer truncate">Cek Gudang</button>
            <button type="button" onclick="sendSimDirective('${agent.id}', 'BRIEFING', 'Evaluasi Briefing PDCA')"
              class="px-1.5 py-1 bg-sky-700 hover:bg-sky-600 text-white rounded-xs cursor-pointer truncate">Panggil Briefing</button>
          </div>
        </div>
      </div>

      <!-- Kotak Obrolan Langsung User <-> Pekerja -->
      <div class="flex-1 bg-slate-900 border border-slate-700 rounded-xs p-2 flex flex-col min-h-[150px] overflow-hidden">
        <div class="text-[9.5px] font-extrabold text-cyan-300 uppercase pb-1 border-b border-slate-800 shrink-0">
          💬 Interaksi Langsung dengan ${agent.name.split(' ')[0]}
        </div>
        <div id="wfAgentChatMessages" class="flex-1 overflow-y-auto space-y-1.5 py-1.5 pr-1 text-[10px]"></div>
        <div class="flex items-center gap-1 pt-1 border-t border-slate-800 shrink-0">
          <input type="text" id="wfAgentChatInput" onkeyup="if(event.key==='Enter') submitAgentChat()"
            placeholder="Tanya stok, EC, atau rute..." class="w-full px-2 py-1 bg-slate-950 border border-slate-700 rounded-xs text-white text-[10px] focus:outline-none focus:border-sky-400" />
          <button type="button" onclick="submitAgentChat()"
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
    box.innerHTML = msgs.map(m => {
      if (m.sender === 'user') {
        return `<div class="text-right"><span class="inline-block bg-sky-600 text-white px-2 py-1 rounded-xs text-left">${m.text}</span></div>`;
      }
      return `<div class="text-left"><span class="inline-block bg-slate-800 border border-slate-700 text-slate-100 px-2 py-1 rounded-xs">${m.text}</span></div>`;
    }).join('');
    box.scrollTop = box.scrollHeight;
  }

  window.submitAgentChat = function () {
    const inp = document.getElementById('wfAgentChatInput');
    const agent = simState.agents.find(a => a.id === simState.selectedAgentId);
    if (!inp || !agent) return;
    const q = inp.value.trim();
    if (!q) return;
    inp.value = '';

    const now = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    simState.chatHistories[agent.id].push({ sender: 'user', time: now, text: q });

    const reply = generateDirectReplyToUser(agent, q);
    simState.chatHistories[agent.id].push({ sender: 'agent', time: now, text: reply });
    agent.speechText = reply;
    agent.speechTimer = 5;

    renderAgentChatMessages(agent.id);
    pushSimLog(`User ↔ ${agent.name}`, reply);
  };

  window.sendSimDirective = function (agentId, targetZone, directiveText) {
    const agent = simState.agents.find(a => a.id === agentId);
    if (!agent) return;
    agent.customDirective = directiveText;
    pickNewTargetInZone(agent, targetZone);
    agent.speechText = `Siap Pak/Bu! OTW ${directiveText}!`;
    agent.speechTimer = 5;

    const now = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    if (!simState.chatHistories[agent.id]) simState.chatHistories[agent.id] = [];
    simState.chatHistories[agent.id].push({
      sender: 'agent',
      time: now,
      text: `Instruksi diterima: "${directiveText}". Saya langsung bergerak menuju area ${targetZone.replace('_', ' ')}!`
    });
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
  // 5. INJECT WORKSPACE UI & MOUNT VIEW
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
          <span class="px-2 py-0.5 bg-emerald-400 text-slate-950 font-black text-[10px] rounded-xs">SIMULATION ENGINE</span>
          <span class="text-[12px] font-extrabold text-white">Workforce Live Sim • Generative Org &amp; Situation World</span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 text-[10px]">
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
        <!-- Left 8 Cols: Interactive Spatial World Canvas -->
        <div class="lg:col-span-8 bg-slate-950 border border-slate-700 rounded-xs relative min-h-[300px] overflow-hidden">
          <canvas id="wfSimCanvas" class="w-full h-full block cursor-pointer"></canvas>
          <div class="absolute bottom-2 left-2 bg-slate-950/85 border border-slate-700 px-2.5 py-1 rounded-xs text-[9.5px] text-slate-300 flex items-center gap-3">
            <span>Klik karakter mana saja untuk mengobrol &amp; memberi perintah</span>
            <span class="text-emerald-400 font-bold">◆ Optimal</span>
            <span class="text-amber-400 font-bold">◆ Fokus</span>
            <span class="text-rose-400 font-bold">◆ Alert KPI</span>
          </div>
        </div>

        <!-- Right 4 Cols: Character Inspector, Direct Chat & Live Conversation Log -->
        <div class="lg:col-span-4 flex flex-col gap-1.5 min-h-0 overflow-hidden">
          <div id="wfAgentInspectorBox" class="flex-1 flex flex-col gap-1.5 min-h-0 overflow-y-auto">
            <div class="bg-slate-900 border border-slate-700 rounded-xs p-3 text-center text-[10.5px] text-slate-400">
              Klik salah satu pekerja di layar simulasi untuk melihat profil, KPI, dan berinteraksi langsung.
            </div>
          </div>

          <div class="h-36 bg-slate-900 border border-slate-700 rounded-xs p-2 flex flex-col shrink-0 overflow-hidden">
            <div class="text-[9.5px] font-extrabold text-amber-300 uppercase pb-1 border-b border-slate-800 shrink-0">
              📡 Live Obrolan &amp; Aktivitas Tim
            </div>
            <div id="wfSimGlobalLogBox" class="flex-1 overflow-y-auto space-y-1 pt-1 pr-1"></div>
          </div>
        </div>
      </div>
    `;
    mainEl.appendChild(section);

    // Event klik pada Canvas untuk memilih karakter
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
