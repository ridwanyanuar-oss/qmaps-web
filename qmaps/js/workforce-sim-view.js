// =========================================================================
// QMAPS MODULE: WORKFORCE LIVE SIM (4D SMALLVILLE + VOICE TTS + REAL SALES/BRANDS)
// File: qmaps/js/workforce-sim-view.js
// Slide 1: Banjarmasin_Wh | Slide 2: Batulicin_Wh | Slide 3: Hulu Sungai_Wh
// =========================================================================
(function () {
  window.__QMAPS_WORKFORCE_SIM_LOADED__ = true;

  const DEP_STOCK_SHEET_ID = '10AK6UVfbOCtUwTrOtx81B29RytGv0T06OQAlJ2VSStw';
  const CM_EC_SHEET_ID = '1wMgdwW63cDbhqZV17sx8HM4UiHIYX2hKFhJQl_FwxlY';
  const ROUTING_SHEET_ID = '1UMqNSufnXldksa_9_Gk47iaF7MSQNBdtg_UUCDUqlSI';
  const MEMORY_STORAGE_KEY = 'qmaps_smallville_memories_v6';

  const SLIDE_WAREHOUSES = [
    { id: 'Banjarmasin_Wh', label: 'Slide 1 • Banjarmasin_Wh', short: 'Banjarmasin_Wh', lat: -3.3285, lng: 114.5925 },
    { id: 'Batulicin_Wh', label: 'Slide 2 • Batulicin_Wh', short: 'Batulicin_Wh', lat: -3.4530, lng: 115.9980 },
    { id: 'Hulu Sungai_Wh', label: 'Slide 3 • Hulu Sungai_Wh', short: 'Hulu Sungai_Wh', lat: -2.5830, lng: 115.3830 }
  ];

  const simState = {
    isRunning: false,
    rafId: null,
    lastTick: 0,
    simClockMinutes: 9 * 60 + 15, // Default 09:15 WITA (Jam Kerja Aktif)
    simSpeed: 1,
    activeSlideIdx: 0,
    agentsByWh: {
      'Banjarmasin_Wh': [],
      'Batulicin_Wh': [],
      'Hulu Sungai_Wh': []
    },
    activeSpeakerId: null,
    speakerTimer: 0,
    voiceEnabled: true,
    isSpeakingNow: false,
    selectedAgentId: null,
    chatHistories: {},
    memories: {},
    globalLogs: [],
    whMetrics: {},
    whSalesTelemetry: {},
    dataLoaded: false
  };

  // =========================================================================
  // 0. VOICE ENGINE (INDONESIAN TEXT-TO-SPEECH & SPEECH RECOGNITION)
  // =========================================================================
  function stopAgentVoice() {
    simState.isSpeakingNow = false;
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch (_) {}
  }

  function isLikelyFemaleName(nameStr) {
    const up = String(nameStr || '').toUpperCase();
    return ['MUSLIMAH', 'NOOR AIDA', 'AIDA', 'SITI', 'DEWI', 'RINA', 'AYU', 'PUTRI', 'SRI', 'YUNI', 'LINA', 'NINA', 'FITRI'].some(k => up.includes(k));
  }

  function speakAgentVoiceReply(agent, rawText) {
    if (!simState.voiceEnabled || !('speechSynthesis' in window) || !rawText) return;
    stopAgentVoice();

    const cleanSpeech = String(rawText)
      .replace(/[*#_`~]/g, '')
      .replace(/%EC/gi, 'persen E C')
      .replace(/%CM/gi, 'persen C M')
      .replace(/KA_WH/gi, 'K A warehouse')
      .replace(/GT_WH/gi, 'G T warehouse')
      .replace(/_Wh/gi, ' warehouse')
      .replace(/\bPk\b/g, 'pack')
      .replace(/\s+/g, ' ')
      .trim();

    const utter = new SpeechSynthesisUtterance(cleanSpeech);
    utter.lang = 'id-ID';
    utter.rate = 1.04;

    const female = isLikelyFemaleName(agent?.name);
    const nameHash = String(agent?.name || '').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    utter.pitch = female ? (1.16 + (nameHash % 3) * 0.04) : (0.94 + (nameHash % 4) * 0.03);

    const voices = window.speechSynthesis.getVoices();
    const idVoices = voices.filter(v => /id[-_]ID/i.test(v.lang));
    if (idVoices.length > 0) {
      utter.voice = idVoices[nameHash % idVoices.length];
    }

    utter.onstart = () => {
      simState.isSpeakingNow = true;
    };
    utter.onend = () => {
      simState.isSpeakingNow = false;
      simState.speakerTimer = Math.min(simState.speakerTimer, 1.5);
    };
    utter.onerror = () => {
      simState.isSpeakingNow = false;
    };

    window.speechSynthesis.speak(utter);
  }

  window.toggleWfVoiceMute = function () {
    simState.voiceEnabled = !simState.voiceEnabled;
    if (!simState.voiceEnabled) stopAgentVoice();
    const btn = document.getElementById('wfVoiceToggleBtn');
    if (btn) {
      btn.textContent = simState.voiceEnabled ? '🔊 Suara: ON' : '🔇 Suara: MUTE';
      btn.className = simState.voiceEnabled
        ? 'px-2 py-1 rounded-xs bg-sky-600/30 border border-sky-400 text-sky-200 font-bold cursor-pointer'
        : 'px-2 py-1 rounded-xs bg-rose-900/50 border border-rose-500/50 text-rose-200 font-bold cursor-pointer';
    }
  };

  window.replayLastAgentVoice = function (agentId) {
    const currentWh = SLIDE_WAREHOUSES[simState.activeSlideIdx].id;
    const agent = (simState.agentsByWh[currentWh] || []).find(a => a.id === agentId);
    const msgs = simState.chatHistories[agentId] || [];
    const lastAgentMsg = [...msgs].reverse().find(m => m.sender === 'agent');
    if (agent && lastAgentMsg) {
      agent.speechText = lastAgentMsg.text;
      simState.activeSpeakerId = agent.id;
      simState.speakerTimer = 7.0;
      speakAgentVoiceReply(agent, lastAgentMsg.text);
    }
  };

  window.startVoiceMicQuestion = function () {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      if (typeof showToast === 'function') {
        showToast('Browser Anda belum mendukung input mikrofon. Silakan ketik pertanyaan lalu tekan Enter, pekerja tetap akan menjawab dengan suara.', 'warning');
      }
      return;
    }

    stopAgentVoice();
    const micBtn = document.getElementById('wfMicVoiceBtn');
    const inp = document.getElementById('wfAgentChatInput');
    const recognition = new SpeechRec();
    recognition.lang = 'id-ID';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    if (micBtn) {
      micBtn.textContent = '🛑';
      micBtn.classList.add('bg-rose-600', 'text-white');
    }

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript && inp) {
        inp.value = transcript;
        window.submitAgentChat();
      }
    };

    recognition.onerror = () => {
      if (typeof showToast === 'function') showToast('Suara tidak tertangkap, silakan ulangi atau ketik langsung.', 'warning');
    };

    recognition.onend = () => {
      if (micBtn) {
        micBtn.textContent = '🎤';
        micBtn.classList.remove('bg-rose-600', 'text-white');
      }
    };

    recognition.start();
  };

  // =========================================================================
  // 1. DEFINISI DENAH ARSITEKTURAL 3 SLIDE WAREHOUSE + ZONA FIELD GPS
  // =========================================================================
  const WH_LAYOUTS = {
    'Banjarmasin_Wh': {
      hasStairs: true,
      stairsRect: { x: 0.44, y: 0.515, w: 0.12, h: 0.045, label: '⬇ TURUN TANGGA' },
      rooms: [
        {
          id: 'AM_ROOM', title: 'AREA MANAGER ROOM', sub: 'Ridwan Yanuar',
          x: 0.015, y: 0.015, w: 0.24, h: 0.185, floor: '#1E293B', wall: '#38BDF8',
          furniture: 'AM_DESK',
          slots: [{ x: 0.135, y: 0.12 }, { x: 0.08, y: 0.15 }, { x: 0.19, y: 0.15 }]
        },
        {
          id: 'MEETING_ROOM', title: 'MEETING ROOM', sub: 'Briefing & 4C Review',
          x: 0.265, y: 0.015, w: 0.38, h: 0.185, floor: '#172554', wall: '#60A5FA',
          furniture: 'MEETING_OVAL',
          slots: [
            { x: 0.34, y: 0.09 }, { x: 0.455, y: 0.08 }, { x: 0.57, y: 0.09 },
            { x: 0.34, y: 0.15 }, { x: 0.455, y: 0.16 }, { x: 0.57, y: 0.15 }
          ]
        },
        {
          id: 'ADMIN_ROOM', title: 'ADMIN ROOM', sub: 'Muslimah • Noor Aida • Wiwit Setiawan',
          x: 0.655, y: 0.015, w: 0.33, h: 0.185, floor: '#1E1B4B', wall: '#A78BFA',
          furniture: 'ADMIN_DESKS_3',
          slots: [
            { x: 0.72, y: 0.11 }, { x: 0.82, y: 0.11 }, { x: 0.92, y: 0.11 },
            { x: 0.76, y: 0.16 }, { x: 0.88, y: 0.16 }
          ]
        },
        {
          id: 'SALES_ROOM', title: 'SALESMAN ROOM (4 TIM • SPV-WS, SPV-RT, FMS, SR, DRIVER, MD)',
          sub: 'Tim 1: Khusuyudi | Tim 2: M. Fauzan | Tim 3: Aditiya | Tim 4 Mkt: Irvan Saputra',
          x: 0.015, y: 0.21, w: 0.77, h: 0.295, floor: '#0F2922', wall: '#34D399',
          furniture: 'TEAM_TABLES_4',
          teamSlots: {
            TIM1: [{ x: 0.10, y: 0.31 }, { x: 0.06, y: 0.38 }, { x: 0.11, y: 0.38 }, { x: 0.16, y: 0.38 }, { x: 0.06, y: 0.45 }, { x: 0.14, y: 0.45 }],
            TIM2: [{ x: 0.29, y: 0.31 }, { x: 0.24, y: 0.38 }, { x: 0.29, y: 0.38 }, { x: 0.34, y: 0.38 }, { x: 0.24, y: 0.45 }, { x: 0.32, y: 0.45 }],
            TIM3: [{ x: 0.49, y: 0.31 }, { x: 0.44, y: 0.38 }, { x: 0.49, y: 0.38 }, { x: 0.54, y: 0.38 }, { x: 0.44, y: 0.45 }, { x: 0.52, y: 0.45 }],
            TIM4: [{ x: 0.68, y: 0.31 }, { x: 0.63, y: 0.38 }, { x: 0.68, y: 0.38 }, { x: 0.73, y: 0.38 }, { x: 0.63, y: 0.45 }, { x: 0.71, y: 0.45 }]
          },
          slots: [
            { x: 0.08, y: 0.42 }, { x: 0.18, y: 0.42 }, { x: 0.28, y: 0.42 }, { x: 0.38, y: 0.42 },
            { x: 0.48, y: 0.42 }, { x: 0.58, y: 0.42 }, { x: 0.68, y: 0.42 }
          ]
        },
        {
          id: 'RUANG_TAMU', title: 'RUANG TAMU KECIL', sub: 'Sebelum Tangga • Driver & Tamu',
          x: 0.795, y: 0.21, w: 0.19, h: 0.295, floor: '#1E293B', wall: '#38BDF8',
          furniture: 'SOFA_LOUNGE',
          slots: [
            { x: 0.84, y: 0.32 }, { x: 0.93, y: 0.32 },
            { x: 0.84, y: 0.41 }, { x: 0.93, y: 0.41 },
            { x: 0.885, y: 0.46 }
          ]
        },
        {
          id: 'PARKING_MOTOR', title: 'PARKIR MOTOR SR (BAWAH TANGGA)', sub: 'Area Parkir Motor Salesman',
          x: 0.015, y: 0.57, w: 0.35, h: 0.18, floor: '#18202C', wall: '#64748B',
          furniture: 'MOTOR_BAYS',
          slots: [{ x: 0.10, y: 0.68 }, { x: 0.20, y: 0.68 }, { x: 0.30, y: 0.68 }]
        },
        {
          id: 'POSM_ROOM', title: 'POSM ROOM', sub: 'Sebelah Parkir Motor',
          x: 0.375, y: 0.57, w: 0.24, h: 0.18, floor: '#291D12', wall: '#FBBF24',
          furniture: 'POSM_SHELVES',
          slots: [{ x: 0.45, y: 0.68 }, { x: 0.54, y: 0.68 }]
        },
        {
          id: 'FIELD_LIVE_ZONE', title: '🛰️ ON FIELD: LIVE MAP TRACKING', sub: 'SR / Driver Active di Luar WH',
          x: 0.625, y: 0.57, w: 0.36, h: 0.18, floor: '#063729', wall: '#10B981',
          furniture: 'FIELD_RADAR',
          slots: [
            { x: 0.68, y: 0.66 }, { x: 0.76, y: 0.66 }, { x: 0.84, y: 0.66 }, { x: 0.93, y: 0.66 },
            { x: 0.68, y: 0.72 }, { x: 0.76, y: 0.72 }, { x: 0.84, y: 0.72 }, { x: 0.93, y: 0.72 }
          ]
        },
        {
          id: 'WAREHOUSE_ROOM', title: 'WAREHOUSE ROOM (SEKAT KA_WH & GT_WH)', sub: 'Sarmansyah & Helper Supandi',
          x: 0.015, y: 0.765, w: 0.43, h: 0.22, floor: '#1E1B38', wall: '#818CF8',
          furniture: 'WAREHOUSE_SPLIT_KA_GT',
          slots: [{ x: 0.12, y: 0.89 }, { x: 0.31, y: 0.89 }, { x: 0.22, y: 0.93 }]
        },
        {
          id: 'PARKING_VAN', title: 'PARKIR VAN SR (KANAN KELUAR)', sub: 'Armada Van & Driver Distribusi',
          x: 0.455, y: 0.765, w: 0.32, h: 0.22, floor: '#18202C', wall: '#64748B',
          furniture: 'VAN_BAYS',
          slots: [
            { x: 0.51, y: 0.87 }, { x: 0.61, y: 0.87 }, { x: 0.71, y: 0.87 },
            { x: 0.56, y: 0.93 }, { x: 0.67, y: 0.93 }
          ]
        },
        {
          id: 'SECURITY_GATE', title: 'GERBANG & 2 SECURITY', sub: 'Pos Jaga Utama Banjarmasin_Wh',
          x: 0.785, y: 0.765, w: 0.20, h: 0.22, floor: '#2D1418', wall: '#F43F5E',
          furniture: 'GATE_POST',
          slots: [{ x: 0.84, y: 0.89 }, { x: 0.93, y: 0.89 }]
        }
      ]
    },

    'Batulicin_Wh': {
      hasStairs: false,
      rooms: [
        {
          id: 'SALES_ROOM', title: 'SALESMAN ROOM (1 MEJA PANJANG)', sub: 'HOD Edy Kusuma • SR • Driver • MD',
          x: 0.015, y: 0.025, w: 0.63, h: 0.46, floor: '#0F2922', wall: '#34D399',
          furniture: 'LONG_TABLE_1',
          slots: [
            { x: 0.12, y: 0.17 }, { x: 0.23, y: 0.17 }, { x: 0.34, y: 0.17 }, { x: 0.45, y: 0.17 }, { x: 0.56, y: 0.17 },
            { x: 0.12, y: 0.35 }, { x: 0.23, y: 0.35 }, { x: 0.34, y: 0.35 }, { x: 0.45, y: 0.35 }, { x: 0.56, y: 0.35 }
          ]
        },
        {
          id: 'ADMIN_ROOM', title: 'ADMIN SALES & MARKETING (50%)', sub: '1 Admin Sales & Mkt • Komputer & Arsip',
          x: 0.655, y: 0.025, w: 0.33, h: 0.23, floor: '#1E1B4B', wall: '#A78BFA',
          furniture: 'ADMIN_COMP_CABINET',
          slots: [{ x: 0.76, y: 0.17 }]
        },
        {
          id: 'RUANG_TAMU', title: 'RUANG TAMU (TEMPAT DRIVER BERKUMPUL)', sub: 'Area Koordinasi Driver',
          x: 0.655, y: 0.265, w: 0.33, h: 0.22, floor: '#1E293B', wall: '#38BDF8',
          furniture: 'SOFA_LOUNGE',
          slots: [{ x: 0.72, y: 0.38 }, { x: 0.82, y: 0.40 }, { x: 0.92, y: 0.38 }, { x: 0.77, y: 0.44 }]
        },
        {
          id: 'WAREHOUSE_ROOM', title: 'WAREHOUSE ROOM BATULICIN', sub: '1 Admin Warehouse • Stok PC 2026 & 2027',
          x: 0.015, y: 0.505, w: 0.38, h: 0.24, floor: '#1E1B38', wall: '#818CF8',
          furniture: 'PALLET_RACKS',
          slots: [{ x: 0.20, y: 0.64 }]
        },
        {
          id: 'POSM_ROOM', title: 'POSM ROOM', sub: 'Materi Branding & Display',
          x: 0.405, y: 0.505, w: 0.24, h: 0.24, floor: '#291D12', wall: '#FBBF24',
          furniture: 'POSM_SHELVES',
          slots: [{ x: 0.48, y: 0.64 }, { x: 0.57, y: 0.64 }]
        },
        {
          id: 'FIELD_LIVE_ZONE', title: '🛰️ ON FIELD: LIVE MAP TRACKING', sub: 'SR / Driver Active di Luar WH',
          x: 0.655, y: 0.505, w: 0.33, h: 0.24, floor: '#063729', wall: '#10B981',
          furniture: 'FIELD_RADAR',
          slots: [{ x: 0.73, y: 0.63 }, { x: 0.82, y: 0.63 }, { x: 0.91, y: 0.63 }, { x: 0.78, y: 0.70 }, { x: 0.88, y: 0.70 }]
        },
        {
          id: 'PARKING_ALL', title: 'PARKIR VAN & MOTOR SR', sub: 'Area Parkir Armada & Driver Batulicin_Wh',
          x: 0.015, y: 0.765, w: 0.74, h: 0.21, floor: '#18202C', wall: '#64748B',
          furniture: 'VAN_AND_MOTOR_BAYS',
          slots: [{ x: 0.14, y: 0.88 }, { x: 0.28, y: 0.88 }, { x: 0.44, y: 0.88 }, { x: 0.60, y: 0.88 }]
        },
        {
          id: 'SECURITY_GATE', title: 'GERBANG & 2 SECURITY', sub: 'Pos Penjagaan Gerbang Batulicin_Wh',
          x: 0.765, y: 0.765, w: 0.22, h: 0.21, floor: '#2D1418', wall: '#F43F5E',
          furniture: 'GATE_POST',
          slots: [{ x: 0.82, y: 0.88 }, { x: 0.92, y: 0.88 }]
        }
      ]
    },

    'Hulu Sungai_Wh': {
      hasStairs: true,
      stairsRect: { x: 0.44, y: 0.495, w: 0.12, h: 0.05, label: '⬇ TURUN TANGGA KE WAREHOUSE' },
      rooms: [
        {
          id: 'SALES_ROOM', title: 'SALESMAN ROOM (2 MEJA PANJANG)', sub: 'HOD Haris Afriani • SPV-RT M Sandi • SR • Driver • MD',
          x: 0.015, y: 0.025, w: 0.54, h: 0.455, floor: '#0F2922', wall: '#34D399',
          furniture: 'LONG_TABLES_2',
          slots: [
            { x: 0.14, y: 0.16 }, { x: 0.14, y: 0.26 }, { x: 0.14, y: 0.36 }, { x: 0.22, y: 0.21 }, { x: 0.22, y: 0.31 },
            { x: 0.38, y: 0.16 }, { x: 0.38, y: 0.26 }, { x: 0.38, y: 0.36 }, { x: 0.46, y: 0.21 }, { x: 0.46, y: 0.31 }
          ]
        },
        {
          id: 'ADMIN_ROOM', title: 'ADMIN SALES & MARKETING (80%)', sub: '1 Admin Sales & Mkt • Komputer & Arsip',
          x: 0.565, y: 0.04, w: 0.42, h: 0.26, floor: '#1E1B4B', wall: '#A78BFA',
          furniture: 'ADMIN_COMP_CABINET',
          slots: [{ x: 0.72, y: 0.20 }]
        },
        {
          id: 'RUANG_TAMU', title: 'RUANG TAMU DRIVER', sub: 'Area Kumpul Driver Hulu Sungai_Wh',
          x: 0.565, y: 0.31, w: 0.42, h: 0.17, floor: '#1E293B', wall: '#38BDF8',
          furniture: 'SOFA_LOUNGE',
          slots: [{ x: 0.65, y: 0.40 }, { x: 0.77, y: 0.41 }, { x: 0.89, y: 0.40 }]
        },
        {
          id: 'WAREHOUSE_ROOM', title: 'WAREHOUSE ROOM HULU SUNGAI', sub: '1 Admin Warehouse • Stok PC 2026 & 2027',
          x: 0.015, y: 0.56, w: 0.38, h: 0.20, floor: '#1E1B38', wall: '#818CF8',
          furniture: 'PALLET_RACKS',
          slots: [{ x: 0.20, y: 0.68 }]
        },
        {
          id: 'POSM_ROOM', title: 'POSM ROOM', sub: 'Materi Promo & Display',
          x: 0.405, y: 0.56, w: 0.24, h: 0.20, floor: '#291D12', wall: '#FBBF24',
          furniture: 'POSM_SHELVES',
          slots: [{ x: 0.48, y: 0.68 }, { x: 0.57, y: 0.68 }]
        },
        {
          id: 'FIELD_LIVE_ZONE', title: '🛰️ ON FIELD: LIVE MAP TRACKING', sub: 'SR / Driver Active di Luar WH',
          x: 0.655, y: 0.56, w: 0.33, h: 0.20, floor: '#063729', wall: '#10B981',
          furniture: 'FIELD_RADAR',
          slots: [{ x: 0.73, y: 0.66 }, { x: 0.82, y: 0.66 }, { x: 0.91, y: 0.66 }, { x: 0.78, y: 0.72 }, { x: 0.88, y: 0.72 }]
        },
        {
          id: 'PARKING_ALL', title: 'PARKIR VAN & MOTOR SR', sub: 'Area Parkir Armada & Driver Hulu Sungai_Wh',
          x: 0.015, y: 0.775, w: 0.74, h: 0.20, floor: '#18202C', wall: '#64748B',
          furniture: 'VAN_AND_MOTOR_BAYS',
          slots: [{ x: 0.14, y: 0.89 }, { x: 0.28, y: 0.89 }, { x: 0.44, y: 0.89 }, { x: 0.60, y: 0.89 }]
        },
        {
          id: 'SECURITY_GATE', title: 'GERBANG & 2 SECURITY', sub: 'Pos Penjagaan Gerbang Hulu Sungai_Wh',
          x: 0.765, y: 0.775, w: 0.22, h: 0.20, floor: '#2D1418', wall: '#F43F5E',
          furniture: 'GATE_POST',
          slots: [{ x: 0.82, y: 0.89 }, { x: 0.92, y: 0.89 }]
        }
      ]
    }
  };

  // =========================================================================
  // 2. HELPER KOORDINAT GPS ASLI, JAM KERJA, MEMORY STREAM & AI PROXY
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

  function calcDistanceMeters(lat1, lon1, lat2, lon2) {
    if (!lat1 || !lon1 || !lat2 || !lon2) return 0;
    const R = 6371000;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function findNearestOutletForCoords(lat, lng) {
    if (!lat || !lng || typeof state === 'undefined' || !Array.isArray(state.outlets) || state.outlets.length === 0) {
      return null;
    }
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < state.outlets.length; i++) {
      const o = state.outlets[i];
      const oLat = Number(o.lat || o.latitude || 0);
      const oLng = Number(o.lng || o.longitude || 0);
      if (!oLat || !oLng) continue;
      const d = calcDistanceMeters(lat, lng, oLat, oLng);
      if (d < bestDist) {
        bestDist = d;
        best = {
          name: toTitleCase(o.cust_name || o.name || o.Customer_Name || 'Outlet'),
          code: o.cust_code || o.code || '-',
          distM: Math.round(d)
        };
      }
    }
    return best && bestDist <= 1500 ? best : null;
  }

  function isWithinWorkingHours() {
    const mins = Math.floor(simState.simClockMinutes) % (24 * 60);
    return mins >= 8 * 60 && mins <= 17 * 60;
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
    if (simState.memories[agentId].length > 30) simState.memories[agentId].pop();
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
    if (mins < 8 * 60 || mins > 17 * 60) {
      return { tint: 'rgba(15, 23, 42, 0.22)', badge: '🌙 Di Luar Jam Kerja (Semua Tim di Kantor/WH)', isWorkTime: false };
    }
    if (mins < 10 * 60) {
      return { tint: 'rgba(56, 189, 248, 0.04)', badge: '🌅 Jam Kerja • Morning Briefing & Field Start', isWorkTime: true };
    }
    if (mins < 15 * 60) {
      return { tint: 'rgba(251, 191, 36, 0.03)', badge: '☀️ Jam Kerja • Field Outlet Visit & Execution', isWorkTime: true };
    }
    return { tint: 'rgba(168, 85, 247, 0.06)', badge: '🌆 Jam Kerja • Afternoon Closing & Evaluation', isWorkTime: true };
  }

  function updateBrainModeBadge() {
    const el = document.getElementById('wfBrainModeBadge');
    if (!el) return;
    el.classList.add('hidden');
  }

  async function callFreeGeminiForAgent(agent, userMessage) {
    const stk = simState.whMetrics[agent.wh] || { pack: 0, bio: 0, topBrand: 'Esse', allBrands: [] };
    const sls = simState.whSalesTelemetry[agent.wh] || { mtdBio: 0, mtdPack: 0, mtdRp: 0, yestDate: '-', yestBio: 0, yestPack: 0, yestRp: 0, brandSales: [] };
    const recentMem = (simState.memories[agent.id] || []).slice(0, 5).map(m => `- [${m.time} | ${m.type}] ${m.text}`).join('\n');

    const brandStockListStr = stk.allBrands.length > 0
      ? stk.allBrands.map(b => `${b.brand} (${Math.round(b.pack).toLocaleString('id-ID')} Pk)`).join(', ')
      : 'Esse Change, Esse Double Pop, Esse Berry Pop, Juara Klik, Win Click, Climax';

    const brandSalesListStr = sls.brandSales.length > 0
      ? sls.brandSales.slice(0, 10).map(b => `${b.brand}: ${b.bio.toFixed(2)} Bio (${Math.round(b.pack).toLocaleString('id-ID')} Pk, Rp ${Math.round(b.rp).toLocaleString('id-ID')})`).join('; ')
      : 'Data penjualan brand sedang disinkronkan';

    const prompt = `Kamu adalah ${agent.name}, jabatan ${agent.position} di ${agent.wh} (Region ${agent.region}${agent.teamLabel ? ', ' + agent.teamLabel : ''}).
Status GPS & Kehadiran saat ini: ${agent.isOutInField ? `SEDANG DI LAPANGAN (Live Map Tracking, koordinat ${agent.gpsLat.toFixed(5)}, ${agent.gpsLng.toFixed(5)}, ${agent.nearestOutlet ? 'dekat outlet ' + agent.nearestOutlet.name : 'area rute ' + agent.region})` : `BERADA DI KANTOR (${agent.currentRoom})`}.
Data KPI Personal: CM=${Math.round(agent.cm)}, EC=${Math.round(agent.ec)}, Strike Rate %EC=${agent.pctEc}%, Volume=${Math.round(agent.volPack)} Pack, Dropsize=${agent.dropsize.toFixed(1)} Pack/EC.

DATA STOK & SELURUH BRAND DI ${agent.wh} (Dep. Stock Status):
- Total Stok Gudang: ${Math.round(stk.pack).toLocaleString('id-ID')} Pack (${stk.bio.toFixed(2)} Bio).
- Daftar Lengkap Semua Brand/SKU yang tersedia di ${agent.wh}: ${brandStockListStr}.

DATA PENJUALAN & REVENUE AKTUAL ${agent.wh}:
- Penjualan Kemarin (${sls.yestDate}): Omzet Revenue Rp ${Math.round(sls.yestRp).toLocaleString('id-ID')} | Volume ${Math.round(sls.yestPack).toLocaleString('id-ID')} Pack (${sls.yestBio.toFixed(2)} Bio).
- Total Penjualan Bulan Ini (MTD): Omzet Revenue Rp ${Math.round(sls.mtdRp).toLocaleString('id-ID')} | Volume ${Math.round(sls.mtdPack).toLocaleString('id-ID')} Pack (${sls.mtdBio.toFixed(2)} Bio).
- Rincian Penjualan per Brand Bulan Ini: ${brandSalesListStr}.

Riwayat Ingatan (Memory Stream):
${recentMem || '- Baru memulai aktivitas'}

Pertanyaan langsung dari atasan/user: "${userMessage}"

Instruksi Penting:
- Jawabanmu akan langsung dibacakan dengan suara (Text-to-Speech) ke atasanmu.
- Gunakan HANYA data riil di atas (jangan pernah mengarang angka atau hanya menyebut 1 brand jika brand kita banyak).
- Jika ditanya daftar brand, sebutkan seluruh family/brand kita (ESSE, JUARA, WIN, CLIMAX beserta variannya).
- Jika ditanya revenue/penjualan kemarin, sebutkan angka Rp ${Math.round(sls.yestRp).toLocaleString('id-ID')} (${Math.round(sls.yestPack).toLocaleString('id-ID')} Pack) secara akurat.
- Gunakan Bahasa Indonesia lisan yang natural, jelas, dan profesional (maksimal 2-3 kalimat).`;

    try {
      const res = await fetch('/api/smallville-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt })
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.reply) return data.reply;
      }
    } catch (_) {}

    return null;
  }

  // =========================================================================
  // 3. MUAT PERSONEL, ALL DRIVER, SELURUH BRAND STOK & SALES REVENUE AKTUAL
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

  function isWarehouseAdminRole(posUp, nameUp) {
    return posUp.includes('WAREHOUSE') || posUp.includes('GUDANG') || nameUp.includes('SARMANSYAH');
  }

  async function loadActualSalesTelemetryForSim() {
    const nowWita = new Date(Date.now() + 8 * 3600000);
    const todayIso = nowWita.toISOString().slice(0, 10);
    const yestIso = new Date(nowWita.getTime() - 86400000).toISOString().slice(0, 10);
    const ym = todayIso.slice(0, 7);

    const emptyTel = () => ({
      mtdBio: 0, mtdPack: 0, mtdRp: 0,
      yestDate: yestIso, yestBio: 0, yestPack: 0, yestRp: 0,
      brandMap: {}, brandSales: []
    });

    const tel = {
      'Banjarmasin_Wh': emptyTel(),
      'Batulicin_Wh': emptyTel(),
      'Hulu Sungai_Wh': emptyTel()
    };

    const headersFallback = ['Ws. Name', 'CH', 'Region', 'Sales Date', 'Customer Code', 'Customer Name', 'Brand', 'Sales Qty.', 'Sales Price', 'Bio', 'FACTORY', 'FAM'];
    for (const u of [`data/sales_${ym}.json`, `./data/sales_${ym}.json`, `/qmaps/data/sales_${ym}.json`]) {
      try {
        const res = await fetch(u);
        if (!res.ok) continue;
        const json = await res.json();
        const headers = Array.isArray(json.headers) ? json.headers : headersFallback;
        const rawArr = Array.isArray(json) ? json : (json.records || json.rows || json.data || []);

        rawArr.forEach(item => {
          let obj = item;
          if (Array.isArray(item)) {
            obj = {};
            for (let h = 0; h < headers.length; h++) obj[headers[h]] = item[h];
          }
          const wh = formatProperWh(obj['Ws. Name'] || obj['Wh']);
          if (!wh || !tel[wh]) return;

          const rawDate = String(obj['Sales Date'] || '').trim();
          let iso = '';
          const mIso = rawDate.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
          const mSlash = rawDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
          if (mIso) {
            iso = `${mIso[1]}-${mIso[2].padStart(2, '0')}-${mIso[3].padStart(2, '0')}`;
          } else if (mSlash) {
            const p1 = Number(mSlash[1]);
            const p2 = Number(mSlash[2]);
            const d = p1 > 12 ? p1 : p2;
            const m = p1 > 12 ? p2 : p1;
            iso = `${mSlash[3]}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          }

          const brand = String(obj['Brand'] || '-').trim();
          const qty = parseNum(obj['Sales Qty.']);
          const price = parseNum(obj['Sales Price']);
          const bio = parseNum(obj['Bio']);

          tel[wh].mtdBio += bio;
          tel[wh].mtdPack += qty;
          tel[wh].mtdRp += price;

          if (iso === yestIso) {
            tel[wh].yestBio += bio;
            tel[wh].yestPack += qty;
            tel[wh].yestRp += price;
          }

          if (brand && brand !== '-') {
            if (!tel[wh].brandMap[brand]) tel[wh].brandMap[brand] = { brand, bio: 0, pack: 0, rp: 0 };
            tel[wh].brandMap[brand].bio += bio;
            tel[wh].brandMap[brand].pack += qty;
            tel[wh].brandMap[brand].rp += price;
          }
        });

        Object.keys(tel).forEach(w => {
          tel[w].brandSales = Object.values(tel[w].brandMap).sort((a, b) => b.bio - a.bio);
        });
        break;
      } catch (_) {}
    }

    simState.whSalesTelemetry = tel;
  }

  async function loadAllOrganizationCharacters() {
    loadMemoriesFromStorage();
    if (simState.dataLoaded) return;

    const rawPeople = [];
    const seenDriverKeys = new Set();
    const liveGpsByNik = {};

    const registerDriverFromRow = (wh, drvNameRaw, drvNikRaw, regRaw, leaderRaw, gpsLat, gpsLng, isOnline) => {
      const drvName = toTitleCase(drvNameRaw || '');
      if (!drvName || drvName === '-' || drvName.toUpperCase().includes('VACANT') || drvName.toUpperCase().includes('BACKUP') || drvName.toUpperCase() === 'NO DRIVER') {
        return;
      }
      const drvKey = `${wh}||${drvName.toUpperCase()}`;
      if (seenDriverKeys.has(drvKey)) return;
      seenDriverKeys.add(drvKey);

      rawPeople.push({
        id: drvNikRaw && drvNikRaw !== '-' ? `DRV_${drvNikRaw}` : `DRV_${wh}_${drvName.replace(/\s+/g, '_')}`,
        nik: drvNikRaw || '-',
        name: drvName,
        wh,
        region: regRaw || 'DRV',
        position: 'DRIVER',
        leader: leaderRaw || '',
        gpsLat: gpsLat || 0,
        gpsLng: gpsLng || 0,
        isOnline: Boolean(isOnline)
      });
    };

    try {
      const apiRes = await fetch('/api/org-structure');
      const apiJson = await apiRes.json();
      const apiUsers = Array.isArray(apiJson) ? apiJson : (apiJson?.users || apiJson?.rows || []);
      apiUsers.forEach(u => {
        const nik = String(u.nik || '').trim();
        const wh = formatProperWh(u.wh || u.WH);
        let lat = parseNum(u.lat || u.latitude);
        let lng = parseNum(u.lng || u.longitude);
        if ((!lat || !lng) && u.login_location && String(u.login_location).includes(',')) {
          const parts = String(u.login_location).split(',');
          lat = parseNum(parts[0]);
          lng = parseNum(parts[1]);
        }
        const statusStr = String(u.status || u.in_out || '').toUpperCase();
        const isOnline = statusStr === 'IN' || statusStr === 'ONLINE' || statusStr === 'ACTIVE' || Boolean(u.is_online);
        if (nik) liveGpsByNik[nik] = { lat, lng, isOnline };

        if (wh && (u.driver || u.nik_driver)) {
          registerDriverFromRow(
            wh,
            u.driver,
            String(u.nik_driver || '').trim(),
            String(u.region || 'DRV').trim().toUpperCase(),
            String(u.leader || '').trim(),
            lat,
            lng,
            isOnline
          );
        }
      });
    } catch (_) {}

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
        const idxNikDrv = cols.findIndex(h => h === 'NIK DRIVER' || h === 'NIK_DRIVER');
        const idxDriver = cols.findIndex(h => h === 'DRIVER' || h === 'NAMA DRIVER');
        const idxLat = cols.findIndex(h => h === 'LAT' || h === 'LATITUDE');
        const idxLng = cols.findIndex(h => h === 'LNG' || h === 'LON' || h === 'LONGITUDE');
        const idxStatus = cols.findIndex(h => h === 'STATUS' || h === 'IN-OUT' || h === 'IN_OUT');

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

          const sheetLat = idxLat !== -1 ? parseNum(val(idxLat, -1)) : 0;
          const sheetLng = idxLng !== -1 ? parseNum(val(idxLng, -1)) : 0;
          const sheetStatus = idxStatus !== -1 ? val(idxStatus, -1).toUpperCase() : '';
          const liveGps = liveGpsByNik[nik] || {};

          const gpsLat = liveGps.lat || sheetLat || 0;
          const gpsLng = liveGps.lng || sheetLng || 0;
          const isOnline = liveGps.isOnline !== undefined
            ? liveGps.isOnline
            : (sheetStatus === 'IN' || sheetStatus === 'ACTIVE' || sheetStatus === 'ONLINE');

          const rawDrvName = idxDriver !== -1 ? val(idxDriver, -1) : '';
          const rawDrvNik = idxNikDrv !== -1 ? val(idxNikDrv, -1) : '';
          if (rawDrvName) {
            registerDriverFromRow(wh, rawDrvName, rawDrvNik, reg, leader, gpsLat, gpsLng, isOnline);
          }

          if (!name || name === '-' || name.toUpperCase().includes('BACKUP') || name.toUpperCase().includes('VACANT')) return;

          if (pos.includes('DRIVER')) {
            registerDriverFromRow(wh, name, nik, reg, leader, gpsLat, gpsLng, isOnline);
            return;
          }

          rawPeople.push({
            id: nik || `${wh}_${name}`,
            nik, name, wh, region: reg, position: pos, leader,
            gpsLat, gpsLng, isOnline
          });
        });
      }
    } catch (_) {}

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
          leader,
          gpsLat: 0,
          gpsLng: 0,
          isOnline: false
        });
      }
    };

    ensurePerson('Banjarmasin_Wh', 'Ridwan Yanuar', 'AREA MANAGER', 'AMO');
    ensurePerson('Banjarmasin_Wh', 'Muslimah', 'ADMIN SALES', 'ADM');
    ensurePerson('Banjarmasin_Wh', 'Noor Aida', 'ADMIN SALES', 'ADM');
    ensurePerson('Banjarmasin_Wh', 'Wiwit Setiawan', 'ADMIN SALES', 'ADM');
    ensurePerson('Banjarmasin_Wh', 'Khusuyudi Usman', 'SPV-WS', 'TIM-1', 'Khusuyudi Usman');
    ensurePerson('Banjarmasin_Wh', 'Muhammad Fauzan', 'SPV-RT', 'TIM-2', 'Muhammad Fauzan');
    ensurePerson('Banjarmasin_Wh', 'Aditiya', 'SPV-RT', 'TIM-3', 'Aditiya');
    ensurePerson('Banjarmasin_Wh', 'Irvan Saputra', 'FMS', 'TIM-4', 'Irvan Saputra');
    ensurePerson('Banjarmasin_Wh', 'Sarmansyah', 'ADMIN WAREHOUSE', 'KA_WH / GT_WH');
    ensurePerson('Banjarmasin_Wh', 'Supandi', 'HELPER GUDANG', 'KA_WH / GT_WH');
    ensurePerson('Banjarmasin_Wh', 'Security 1 Bjm', 'SECURITY', 'GATE-1');
    ensurePerson('Banjarmasin_Wh', 'Security 2 Bjm', 'SECURITY', 'GATE-2');

    ensurePerson('Batulicin_Wh', 'Edy Kusuma', 'HOD', 'BTL');
    ensurePerson('Batulicin_Wh', 'Admin Sales & Mkt Btl', 'ADMIN SALES & MARKETING', 'ADM-BTL');
    if (!rawPeople.some(p => p.wh === 'Batulicin_Wh' && isWarehouseAdminRole(p.position.toUpperCase(), p.name.toUpperCase()))) {
      ensurePerson('Batulicin_Wh', 'Admin Gudang Btl', 'ADMIN WAREHOUSE', 'WH-BTL');
    }
    ensurePerson('Batulicin_Wh', 'Security 1 Btl', 'SECURITY', 'GATE-1');
    ensurePerson('Batulicin_Wh', 'Security 2 Btl', 'SECURITY', 'GATE-2');

    ensurePerson('Hulu Sungai_Wh', 'Haris Afriani', 'HOD', 'HSS');
    ensurePerson('Hulu Sungai_Wh', 'M Sandi', 'SPV-RT', 'HSS');
    ensurePerson('Hulu Sungai_Wh', 'Admin Sales & Mkt Hss', 'ADMIN SALES & MARKETING', 'ADM-HSS');
    if (!rawPeople.some(p => p.wh === 'Hulu Sungai_Wh' && isWarehouseAdminRole(p.position.toUpperCase(), p.name.toUpperCase()))) {
      ensurePerson('Hulu Sungai_Wh', 'Admin Gudang Hss', 'ADMIN WAREHOUSE', 'WH-HSS');
    }
    ensurePerson('Hulu Sungai_Wh', 'Security 1 Hss', 'SECURITY', 'GATE-1');
    ensurePerson('Hulu Sungai_Wh', 'Security 2 Hss', 'SECURITY', 'GATE-2');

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

    // Kumpulkan SELURUH BRAND dari Dep. Stock Status (tidak ditimpa oleh baris terakhir)
    const whStock = {
      'Banjarmasin_Wh': { pack: 0, bio: 0, topBrand: 'Esse Change', brandMap: {}, allBrands: [] },
      'Batulicin_Wh': { pack: 0, bio: 0, topBrand: 'Esse Double Pop', brandMap: {}, allBrands: [] },
      'Hulu Sungai_Wh': { pack: 0, bio: 0, topBrand: 'Win Click', brandMap: {}, allBrands: [] }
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

          if (brd && brd !== '-') {
            if (!whStock[wh].brandMap[brd]) whStock[wh].brandMap[brd] = { brand: brd, pack: 0, bio: 0 };
            whStock[wh].brandMap[brd].pack += pk;
            whStock[wh].brandMap[brd].bio += bio;
          }
        });

        Object.keys(whStock).forEach(w => {
          const sortedBrands = Object.values(whStock[w].brandMap).sort((a, b) => b.pack - a.pack);
          whStock[w].allBrands = sortedBrands;
          if (sortedBrands.length > 0 && sortedBrands[0].pack > 0) {
            whStock[w].topBrand = sortedBrands[0].brand;
          }
        });
      }
    } catch (_) {}
    simState.whMetrics = whStock;

    await loadActualSalesTelemetryForSim();

    const traits = ['Analitis & Teliti', 'Agresif Kejar Target', 'Komunikatif & Persuasif', 'Taktis & Cekatan', 'Disiplin Prosedur'];
    const hairPalette = ['#0F172A', '#3E2723', '#1E293B', '#4A2C2A', '#111827'];
    const skinPalette = ['#FDE68A', '#FCD34D', '#FDBA74', '#E5B887'];

    SLIDE_WAREHOUSES.forEach(whInfo => {
      const whName = whInfo.id;
      const layout = WH_LAYOUTS[whName];
      const rawWhMembers = rawPeople.filter(p => p.wh === whName);

      let driverCounter = 0;
      let securityCount = 0;
      let salesAdminCount = 0;
      let whAdminCount = 0;

      const validMembers = rawWhMembers.filter(u => {
        const posUp = u.position.toUpperCase();
        const nameUp = u.name.toUpperCase();

        if (whName !== 'Banjarmasin_Wh' && posUp.includes('HELPER')) return false;

        if (whName === 'Batulicin_Wh') {
          if (posUp.includes('HOD') || posUp.includes('SPV') || posUp.includes('FMS') || posUp.includes('LEADER')) {
            return nameUp.includes('EDY KUSUMA');
          }
          if (isWarehouseAdminRole(posUp, nameUp)) {
            if (whAdminCount >= 1) return false;
            whAdminCount++;
            u.position = 'ADMIN WAREHOUSE';
            return true;
          }
        }

        if (whName === 'Hulu Sungai_Wh') {
          if (posUp.includes('HOD') || posUp.includes('SPV') || posUp.includes('FMS') || posUp.includes('LEADER')) {
            return nameUp.includes('HARIS AFRIANI') || nameUp.includes('SANDI');
          }
          if (isWarehouseAdminRole(posUp, nameUp)) {
            if (whAdminCount >= 1) return false;
            whAdminCount++;
            u.position = 'ADMIN WAREHOUSE';
            return true;
          }
        }

        if ((whName === 'Batulicin_Wh' || whName === 'Hulu Sungai_Wh') && posUp.includes('ADMIN') && !isWarehouseAdminRole(posUp, nameUp)) {
          if (salesAdminCount >= 1) return false;
          salesAdminCount++;
          u.position = 'ADMIN SALES & MARKETING';
          return true;
        }

        if (posUp.includes('SECURITY')) {
          if (securityCount >= 2) return false;
          securityCount++;
          return true;
        }

        return true;
      });

      const roomSlotIdx = {};
      const teamSlotIdx = { TIM1: 0, TIM2: 0, TIM3: 0, TIM4: 0 };
      let fallbackTeamCycle = 0;

      simState.agentsByWh[whName] = validMembers.map((u, idx) => {
        const posUp = u.position.toUpperCase();
        const nameUp = u.name.toUpperCase();
        const kpi = srMetrics[u.nik] || srMetrics[u.region] || { cm: 95, ec: 84, pack: 1450 };
        const pctEc = kpi.cm > 0 ? Math.round((kpi.ec / kpi.cm) * 100) : 86;
        const dropsize = kpi.ec > 0 ? (kpi.pack / kpi.ec) : 16;

        const distFromWh = (u.gpsLat && u.gpsLng)
          ? calcDistanceMeters(u.gpsLat, u.gpsLng, whInfo.lat, whInfo.lng)
          : 0;
        const nearestOutlet = findNearestOutletForCoords(u.gpsLat, u.gpsLng);

        const isFieldRole = posUp.includes('SR') || posUp.includes('MD') || posUp.includes('MO') || posUp.includes('DRIVER');
        const isOutsideWhCoords = distFromWh > 300;
        const isOutInField = isFieldRole && u.isOnline && isOutsideWhCoords && isWithinWorkingHours();

        let officeRoomId = 'SALES_ROOM';
        let shirtColor = '#10B981';
        let pantsColor = '#1E293B';
        let teamInfo = null;

        if (posUp.includes('AREA MANAGER') || nameUp.includes('RIDWAN')) {
          officeRoomId = 'AM_ROOM';
          shirtColor = '#0284C7';
          pantsColor = '#0F172A';
        } else if (posUp.includes('SECURITY')) {
          officeRoomId = 'SECURITY_GATE';
          shirtColor = '#1E3A8A';
          pantsColor = '#0F172A';
        } else if (isWarehouseAdminRole(posUp, nameUp) || posUp.includes('HELPER') || nameUp.includes('SUPANDI')) {
          officeRoomId = 'WAREHOUSE_ROOM';
          shirtColor = posUp.includes('HELPER') ? '#9333EA' : '#6D28D9';
          pantsColor = '#1E293B';
        } else if (posUp.includes('ADMIN') || nameUp.includes('MUSLIMAH') || nameUp.includes('NOOR AIDA') || nameUp.includes('WIWIT')) {
          officeRoomId = 'ADMIN_ROOM';
          shirtColor = '#DB2777';
          pantsColor = '#1E293B';
        } else if (posUp.includes('DRIVER')) {
          const mod = driverCounter % 3;
          driverCounter++;
          if (mod === 0) officeRoomId = 'RUANG_TAMU';
          else if (mod === 1) officeRoomId = whName === 'Banjarmasin_Wh' ? 'PARKING_VAN' : 'PARKING_ALL';
          else officeRoomId = 'SALES_ROOM';
          shirtColor = '#0284C7';
          pantsColor = '#1E3A5F';
        } else {
          officeRoomId = 'SALES_ROOM';
          if (posUp.includes('HOD') || posUp.includes('SPV') || posUp.includes('FMS')) {
            shirtColor = '#2563EB';
          } else if (posUp.includes('MD') || posUp.includes('MO')) {
            shirtColor = '#D97706';
          } else {
            shirtColor = '#059669';
          }
        }

        const activeRoomId = isOutInField ? 'FIELD_LIVE_ZONE' : officeRoomId;
        const room = layout.rooms.find(r => r.id === activeRoomId) || layout.rooms[0];
        let slot = room.slots[0];

        if (!isOutInField && whName === 'Banjarmasin_Wh' && activeRoomId === 'SALES_ROOM' && room.teamSlots && !posUp.includes('DRIVER')) {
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
        } else if (!isOutInField && whName === 'Banjarmasin_Wh' && activeRoomId === 'WAREHOUSE_ROOM') {
          slot = nameUp.includes('SUPANDI') ? room.slots[1] : room.slots[0];
        } else {
          const curIdx = roomSlotIdx[activeRoomId] || 0;
          slot = room.slots[curIdx % room.slots.length];
          roomSlotIdx[activeRoomId] = curIdx + 1;
        }

        let mood = 'HAPPY';
        if (officeRoomId === 'WAREHOUSE_ROOM' && (whStock[whName]?.pack || 0) < 4000) mood = 'STRESSED';
        else if (pctEc < 72) mood = 'STRESSED';
        else if (pctEc < 85) mood = 'FOCUSED';

        return {
          ...u,
          teamLabel: teamInfo ? teamInfo.label : (posUp.includes('MD') ? 'Koordinasi Marketing (Irvan Saputra)' : ''),
          officeRoomId,
          homeRoomId: activeRoomId,
          currentRoom: room.title,
          distFromWh: Math.round(distFromWh),
          nearestOutlet,
          isOutInField,
          x: slot.x,
          y: slot.y,
          homeX: slot.x,
          homeY: slot.y,
          targetX: slot.x,
          targetY: slot.y,
          speed: 0.022,
          walkPhase: idx * 0.9,
          shirtColor,
          pantsColor,
          hairColor: hairPalette[idx % hairPalette.length],
          skinColor: skinPalette[idx % skinPalette.length],
          trait: traits[idx % traits.length],
          cm: kpi.cm,
          ec: kpi.ec,
          pctEc,
          volPack: kpi.pack,
          dropsize,
          mood,
          speechText: ''
        };
      });
    });

    simState.dataLoaded = true;
    pushSimLog('SYSTEM', `Siap. Seluruh data brand & penjualan riil sudah tersinkron. Klik pekerja mana saja untuk bertanya.`);
  }

  function pushSimLog(actor, msg) {
    const time = formatSimClock();
    simState.globalLogs.unshift({ time, actor, msg });
    if (simState.globalLogs.length > 35) simState.globalLogs.pop();
    renderSimFeedList();
  }

  // =========================================================================
  // 4. CADANGAN ANALISIS REAL-TIME JIKA OFFLINE / TIMEOUT
  // =========================================================================
  function synthesizeRealTimeAnalyticalReply(agent, userQuery) {
    const q = String(userQuery || '').trim();
    const ql = q.toLowerCase();
    const stk = simState.whMetrics[agent.wh] || { pack: 0, bio: 0, topBrand: 'Esse', allBrands: [] };
    const sls = simState.whSalesTelemetry[agent.wh] || { mtdBio: 0, mtdPack: 0, mtdRp: 0, yestDate: '-', yestBio: 0, yestPack: 0, yestRp: 0, brandSales: [] };
    const noEcCount = Math.max(0, Math.round(agent.cm - agent.ec));
    const mems = simState.memories[agent.id] || [];

    if (ql.includes('brand') || ql.includes('sku') || ql.includes('produk') || ql.includes('rokok')) {
      const names = stk.allBrands.map(b => b.brand).join(', ') || 'Esse Change, Esse Double Pop, Juara Klik, Win Click, dan Climax';
      return `Portofolio brand kita di ${agent.wh} mencakup keluarga TSPM dan Partner, yaitu: ${names}, dengan stok terbanyak saat ini pada ${stk.topBrand}.`;
    }

    if (ql.includes('revenue') || ql.includes('omzet') || ql.includes('penjualan') || ql.includes('sales') || ql.includes('kemarin')) {
      return `Untuk ${agent.wh}, penjualan kemarin (${sls.yestDate}) tercatat sebesar Rp ${Math.round(sls.yestRp).toLocaleString('id-ID')} atau ${Math.round(sls.yestPack).toLocaleString('id-ID')} pack, sedangkan total bulan ini mencapai Rp ${Math.round(sls.mtdRp).toLocaleString('id-ID')} (${sls.mtdBio.toFixed(2)} bio).`;
    }

    if (ql.includes('dimana') || ql.includes('di mana') || ql.includes('posisi') || ql.includes('lokasi') || ql.includes('gps') || ql.includes('map')) {
      if (agent.isOutInField) {
        const locDetail = agent.nearestOutlet
          ? `tepat di sekitar outlet ${agent.nearestOutlet.name} (jarak ${agent.nearestOutlet.distM} meter)`
          : `berjarak ${(agent.distFromWh / 1000).toFixed(2)} kilometer dari ${agent.wh}`;
        return `Posisi GPS saya saat ini aktif di lapangan, ${locDetail} di wilayah ${agent.region}. Saya sedang melakukan tugas rute lapangan.`;
      }
      const reason = !isWithinWorkingHours()
        ? 'karena saat ini berada di luar jam kerja operasional'
        : (!agent.isOnline ? 'karena status shift saya sedang Non-Active atau Offline' : 'karena titik GPS saya berada di area kantor');
      return `Saat ini saya berada di dalam ${agent.currentRoom} ${reason}. Saya memanfaatkannya untuk evaluasi rute ${agent.region}.`;
    }

    if (ql.includes('kenapa') || ql.includes('mengapa') || ql.includes('kendala') || ql.includes('issue') || ql.includes('masalah') || ql.includes('turun') || ql.includes('rendah')) {
      if (isWarehouseAdminRole(agent.position.toUpperCase(), agent.name.toUpperCase()) || agent.position.toUpperCase().includes('HELPER')) {
        return `Kendala utama di gudang saat ini adalah menjaga keseimbangan pengeluaran FIFO antara pita cukai PC 2026 dan PC 2027 pada ${Math.round(stk.pack).toLocaleString('id-ID')} pack stok yang ada, terutama saat jam muat Van bersamaan.`;
      }
      const gapNote = noEcCount > 0
        ? `dari ${Math.round(agent.cm)} kunjungan di ${agent.region}, terdapat ${noEcCount} outlet yang belum closing karena menunggu jatuh tempo faktur sebelumnya.`
        : `seluruh kunjungan di ${agent.region} sudah terkonversi baik, tantangan berikutnya adalah menaikkan dropsize dari ${agent.dropsize.toFixed(1)} pack.`;
      return `Analisis kendala di ${agent.region}: ${gapNote} Solusi yang saya jalankan adalah memprioritaskan penawaran paket bundling pada outlet ber-omzet cepat.`;
    }

    if (ql.includes('plan') || ql.includes('rencana') || ql.includes('solusi') || ql.includes('strategi') || ql.includes('tindakan') || ql.includes('gimana') || ql.includes('bagaimana')) {
      const targetEc = Math.min(95, agent.pctEc + 8);
      return `Action Plan konkret saya di ${agent.region}: Pertama, mengonversi minimal 50 persen dari ${noEcCount} outlet yang tertunda untuk mendongkrak strike rate ke ${targetEc} persen. Kedua, menjaga dropsize minimal ${(agent.dropsize + 2).toFixed(1)} pack melalui cross-selling ${stk.topBrand}.`;
    }

    if (ql.includes('stok') || ql.includes('stock') || ql.includes('gudang') || ql.includes('pc') || ql.includes('barang')) {
      return `Total stok depo tersedia ${Math.round(stk.pack).toLocaleString('id-ID')} pack atau ${stk.bio.toFixed(2)} bio dengan SKU terbanyak ${stk.topBrand}. Alokasi stok untuk rute ${agent.region} aman dan prioritas keluar tetap PC 2026.`;
    }

    if (ql.includes('ingat') || ql.includes('memori') || ql.includes('tadi') || ql.includes('riwayat')) {
      const prevDialog = mems.find(m => m.type === 'DIALOG' || m.type === 'DIRECTIVE');
      return prevDialog
        ? `Saya masih ingat catatan sebelumnya pukul ${prevDialog.time}: "${prevDialog.text}". Saat ini saya menindaklanjutinya dengan fokus pada rute ${agent.region}.`
        : `Catatan awal shift saya hari ini: memantau produktivitas ${agent.region} sebesar ${Math.round(agent.volPack).toLocaleString('id-ID')} pack dan kesiapan stok gudang.`;
    }

    const cleanQuestion = q.replace(/[?]+$/, '');
    return `Menanggapi pertanyaan Anda soal "${cleanQuestion}": Berdasarkan data aktual ${agent.region}, posisi saya berada di ${agent.isOutInField ? 'lapangan' : agent.currentRoom} dengan capaian ${Math.round(agent.volPack).toLocaleString('id-ID')} pack dan strike rate ${agent.pctEc} persen. Fokus utama saya sekarang mengamankan closing order harian.`;
  }

  // =========================================================================
  // 5. SIMULATION LOOP (HENING SAAT BEKERJA, BERGERAK HALUS, TIMER BALON USER)
  // =========================================================================
  function stepSimulation(dt) {
    simState.simClockMinutes += dt * simState.simSpeed;
    const phase = getShiftPhaseInfo();
    const clockEl = document.getElementById('wfSimClockBadge');
    if (clockEl) {
      clockEl.textContent = `🕒 ${formatSimClock()} WITA • ${phase.badge}`;
    }

    const currentWh = SLIDE_WAREHOUSES[simState.activeSlideIdx].id;
    const layout = WH_LAYOUTS[currentWh];
    const agents = simState.agentsByWh[currentWh] || [];

    const workTimeNow = isWithinWorkingHours();
    agents.forEach((a, idx) => {
      const posUp = a.position.toUpperCase();
      const isFieldRole = posUp.includes('SR') || posUp.includes('MD') || posUp.includes('MO') || posUp.includes('DRIVER');
      const shouldBeOutInField = isFieldRole && a.isOnline && (a.distFromWh > 300) && workTimeNow;

      if (shouldBeOutInField !== a.isOutInField) {
        a.isOutInField = shouldBeOutInField;
        const targetRmId = shouldBeOutInField ? 'FIELD_LIVE_ZONE' : a.officeRoomId;
        const rm = layout.rooms.find(r => r.id === targetRmId) || layout.rooms[0];
        const slot = rm.slots[idx % rm.slots.length];
        a.homeRoomId = rm.id;
        a.currentRoom = rm.title;
        a.homeX = slot.x;
        a.homeY = slot.y;
        a.targetX = slot.x;
        a.targetY = slot.y;
      }

      const dx = a.targetX - a.x;
      const dy = a.targetY - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.004) {
        const move = Math.min(dist, a.speed * dt * simState.simSpeed);
        a.x += (dx / dist) * move;
        a.y += (dy / dist) * move;
        a.walkPhase += dt * 8 * simState.simSpeed;
      } else if (Math.random() < 0.008 * simState.simSpeed) {
        const rm = layout.rooms.find(r => r.id === a.homeRoomId);
        if (rm) {
          a.targetX = Math.max(rm.x + 0.03, Math.min(rm.x + rm.w - 0.03, a.homeX + (Math.random() - 0.5) * 0.025));
          a.targetY = Math.max(rm.y + 0.075, Math.min(rm.y + rm.h - 0.025, a.homeY + (Math.random() - 0.5) * 0.02));
        }
      }
    });

    if (simState.speakerTimer > 0 && !simState.isSpeakingNow) {
      simState.speakerTimer = Math.max(0, simState.speakerTimer - dt);
      if (simState.speakerTimer === 0) {
        agents.forEach(ag => { ag.speechText = ''; });
        simState.activeSpeakerId = null;
      }
    }
  }

  // =========================================================================
  // 6. RENDERER VISUAL 4D ARSITEKTURAL & KARAKTER 4D PROPORSIONAL
  // =========================================================================
  function wrapCanvasTextLines(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let current = '';
    words.forEach(w => {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = w;
      }
    });
    if (current) lines.push(current);
    return lines.slice(0, 3);
  }

  function drawRoomFurniture(ctx, rm, rx, ry, rw, rh) {
    ctx.save();
    if (rm.furniture === 'AM_DESK') {
      ctx.fillStyle = '#78350F';
      ctx.beginPath(); ctx.roundRect(rx + rw * 0.28, ry + rh * 0.44, rw * 0.44, rh * 0.24, 5); ctx.fill();
      ctx.strokeStyle = '#F59E0B'; ctx.lineWidth = 1; ctx.stroke();
    } else if (rm.furniture === 'MEETING_OVAL') {
      ctx.fillStyle = '#334155';
      ctx.beginPath(); ctx.ellipse(rx + rw * 0.5, ry + rh * 0.56, rw * 0.32, rh * 0.22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#38BDF8'; ctx.lineWidth = 1.2; ctx.stroke();
    } else if (rm.furniture === 'ADMIN_DESKS_3') {
      for (let i = 0; i < 3; i++) {
        const dx = rx + rw * (0.10 + i * 0.29);
        const dy = ry + rh * 0.45;
        ctx.fillStyle = '#312E81'; ctx.fillRect(dx, dy, rw * 0.22, rh * 0.22);
        ctx.fillStyle = '#38BDF8'; ctx.fillRect(dx + rw * 0.06, dy + 3, rw * 0.10, rh * 0.08);
      }
    } else if (rm.furniture === 'TEAM_TABLES_4') {
      const teamNames = ['TIM 1: KHUSUYUDI', 'TIM 2: M. FAUZAN', 'TIM 3: ADITIYA', 'TIM 4 MKT: IRVAN'];
      for (let t = 0; t < 4; t++) {
        const tx = rx + rw * (0.03 + t * 0.242);
        const ty = ry + rh * 0.44;
        const tw = rw * 0.215;
        const th = rh * 0.28;
        ctx.fillStyle = t === 3 ? '#78350F' : '#065F46';
        ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, 6); ctx.fill();
        ctx.strokeStyle = t === 3 ? '#FBBF24' : '#34D399'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = '#ECFDF5'; ctx.font = '800 8px "Segoe UI", Arial, sans-serif';
        ctx.fillText(teamNames[t], tx + 5, ty + 13);
      }
    } else if (rm.furniture === 'LONG_TABLE_1') {
      ctx.fillStyle = '#065F46';
      ctx.beginPath(); ctx.roundRect(rx + rw * 0.12, ry + rh * 0.44, rw * 0.76, rh * 0.22, 6); ctx.fill();
      ctx.strokeStyle = '#34D399'; ctx.stroke();
    } else if (rm.furniture === 'LONG_TABLES_2') {
      for (let m = 0; m < 2; m++) {
        const mx = rx + rw * (0.16 + m * 0.44);
        ctx.fillStyle = '#065F46';
        ctx.beginPath(); ctx.roundRect(mx, ry + rh * 0.34, rw * 0.24, rh * 0.46, 6); ctx.fill();
        ctx.strokeStyle = '#34D399'; ctx.stroke();
      }
    } else if (rm.furniture === 'ADMIN_COMP_CABINET') {
      ctx.fillStyle = '#312E81'; ctx.fillRect(rx + rw * 0.14, ry + rh * 0.48, rw * 0.36, rh * 0.26);
      ctx.fillStyle = '#38BDF8'; ctx.fillRect(rx + rw * 0.24, ry + rh * 0.52, rw * 0.16, rh * 0.10);
      ctx.fillStyle = '#475569'; ctx.fillRect(rx + rw * 0.62, ry + rh * 0.42, rw * 0.24, rh * 0.34);
    } else if (rm.furniture === 'SOFA_LOUNGE') {
      ctx.fillStyle = '#0284C7';
      ctx.beginPath(); ctx.roundRect(rx + rw * 0.16, ry + rh * 0.46, rw * 0.68, rh * 0.28, 8); ctx.fill();
    } else if (rm.furniture === 'FIELD_RADAR') {
      const cx = rx + rw * 0.5;
      const cy = ry + rh * 0.60;
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
      ctx.beginPath(); ctx.arc(cx, cy, Math.min(rw, rh) * 0.28, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, Math.min(rw, rh) * 0.15, 0, Math.PI * 2); ctx.stroke();
    } else if (rm.furniture === 'WAREHOUSE_SPLIT_KA_GT') {
      const midX = rx + rw * 0.5;
      ctx.strokeStyle = '#FBBF24'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(midX, ry + 26); ctx.lineTo(midX, ry + rh - 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#38BDF8'; ctx.font = '800 8.5px "Segoe UI", Arial, sans-serif';
      ctx.fillText('SEKAT KA_WH', rx + 10, ry + 36);
      ctx.fillStyle = '#FBBF24';
      ctx.fillText('SEKAT GT_WH', midX + 10, ry + 36);
      ctx.fillStyle = '#312E81';
      ctx.fillRect(rx + 10, ry + 42, rw * 0.38, rh * 0.36);
      ctx.fillRect(midX + 10, ry + 42, rw * 0.38, rh * 0.36);
    } else if (rm.furniture === 'PALLET_RACKS') {
      for (let p = 0; p < 3; p++) {
        const px = rx + rw * (0.10 + p * 0.28);
        ctx.fillStyle = '#312E81'; ctx.fillRect(px, ry + rh * 0.46, rw * 0.22, rh * 0.34);
      }
    } else if (rm.furniture === 'POSM_SHELVES') {
      for (let s = 0; s < 2; s++) {
        ctx.fillStyle = '#78350F'; ctx.fillRect(rx + rw * (0.14 + s * 0.42), ry + rh * 0.46, rw * 0.28, rh * 0.32);
      }
    } else if (rm.furniture === 'MOTOR_BAYS') {
      for (let b = 0; b < 4; b++) {
        const bx = rx + rw * (0.08 + b * 0.22);
        ctx.strokeStyle = '#94A3B8'; ctx.strokeRect(bx, ry + rh * 0.44, rw * 0.16, rh * 0.40);
      }
    } else if (rm.furniture === 'VAN_BAYS') {
      for (let v = 0; v < 2; v++) {
        const vx = rx + rw * (0.10 + v * 0.44);
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath(); ctx.roundRect(vx, ry + rh * 0.42, rw * 0.34, rh * 0.42, 5); ctx.fill();
      }
    } else if (rm.furniture === 'VAN_AND_MOTOR_BAYS') {
      for (let v = 0; v < 2; v++) {
        const vx = rx + rw * (0.08 + v * 0.24);
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath(); ctx.roundRect(vx, ry + rh * 0.44, rw * 0.19, rh * 0.40, 5); ctx.fill();
      }
      for (let b = 0; b < 3; b++) {
        const bx = rx + rw * (0.58 + b * 0.12);
        ctx.strokeStyle = '#94A3B8'; ctx.strokeRect(bx, ry + rh * 0.48, rw * 0.09, rh * 0.34);
      }
    } else if (rm.furniture === 'GATE_POST') {
      ctx.fillStyle = '#9F1239'; ctx.fillRect(rx + rw * 0.22, ry + rh * 0.42, rw * 0.56, rh * 0.34);
      ctx.strokeStyle = '#FBBF24'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(rx + 6, ry + rh - 4); ctx.lineTo(rx + rw - 6, ry + rh - 4); ctx.stroke();
    }
    ctx.restore();
  }

  function draw4DProportionalCharacter(ctx, a, px, py, isSelected, isMoving) {
    ctx.save();
    const bob = isMoving ? Math.abs(Math.sin(a.walkPhase)) * 2.2 : Math.sin(simState.simClockMinutes * 0.3 + a.walkPhase) * 0.6;
    const armSwing = isMoving ? Math.sin(a.walkPhase) * 3.8 : Math.sin(simState.simClockMinutes * 0.25 + a.walkPhase) * 0.8;
    const legSwing = isMoving ? Math.sin(a.walkPhase) * 3.2 : 0;

    const auraColor = a.isOutInField
      ? 'rgba(56, 189, 248, 0.28)'
      : (a.mood === 'HAPPY' ? 'rgba(34, 197, 94, 0.22)' : (a.mood === 'FOCUSED' ? 'rgba(251, 191, 36, 0.24)' : 'rgba(239, 68, 68, 0.28)'));
    const gradAura = ctx.createRadialGradient(px, py + 13, 2, px, py + 13, isSelected ? 22 : 16);
    gradAura.addColorStop(0, auraColor);
    gradAura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradAura;
    ctx.beginPath();
    ctx.ellipse(px, py + 13, isSelected ? 22 : 16, isSelected ? 10 : 7, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isSelected) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(px, py + 13, 17, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
    ctx.beginPath();
    ctx.ellipse(px + 1.5, py + 13.5, 9.5, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = a.pantsColor || '#1E293B';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px - 2.6, py + 2);
    ctx.lineTo(px - 3.0 - legSwing, py + 11.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px + 2.6, py + 2);
    ctx.lineTo(px + 3.0 + legSwing, py + 11.5);
    ctx.stroke();

    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.ellipse(px - 3.0 - legSwing, py + 12.5, 2.8, 1.5, 0, 0, Math.PI * 2);
    ctx.ellipse(px + 3.0 + legSwing, py + 12.5, 2.8, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = a.shirtColor;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(px - 6.2, py - 8.5 - bob);
    ctx.lineTo(px - 8.2, py - 1.5 - bob + armSwing);
    ctx.stroke();
    ctx.fillStyle = a.skinColor;
    ctx.beginPath();
    ctx.arc(px - 8.2, py - 1.0 - bob + armSwing, 1.7, 0, Math.PI * 2);
    ctx.fill();

    const torsoGrad = ctx.createLinearGradient(px - 7, py - 11 - bob, px + 7, py + 3 - bob);
    torsoGrad.addColorStop(0, a.shirtColor);
    torsoGrad.addColorStop(1, '#0F172A');
    ctx.fillStyle = torsoGrad;
    ctx.beginPath();
    ctx.roundRect(px - 6.2, py - 10.5 - bob, 12.4, 13.5, [4, 4, 2, 2]);
    ctx.fill();

    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(px - 2.6, py - 10.5 - bob);
    ctx.lineTo(px, py - 7.5 - bob);
    ctx.lineTo(px + 2.6, py - 10.5 - bob);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#E0F2FE';
    ctx.fillRect(px + 1.8, py - 6.5 - bob, 2.6, 3.2);

    ctx.strokeStyle = a.shirtColor;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(px + 6.2, py - 8.5 - bob);
    ctx.lineTo(px + 8.2, py - 1.5 - bob - armSwing);
    ctx.stroke();
    ctx.fillStyle = a.skinColor;
    ctx.beginPath();
    ctx.arc(px + 8.2, py - 1.0 - bob - armSwing, 1.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = a.skinColor;
    ctx.fillRect(px - 1.8, py - 12.5 - bob, 3.6, 2.5);

    const headGrad = ctx.createRadialGradient(px - 1.5, py - 18.5 - bob, 1, px, py - 17 - bob, 6.2);
    headGrad.addColorStop(0, '#FEF3C7');
    headGrad.addColorStop(0.55, a.skinColor);
    headGrad.addColorStop(1, '#B45309');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(px, py - 17 - bob, 5.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(px - 1.8, py - 16.8 - bob, 0.85, 0, Math.PI * 2);
    ctx.arc(px + 1.8, py - 16.8 - bob, 0.85, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = a.hairColor;
    ctx.beginPath();
    ctx.arc(px, py - 18.3 - bob, 5.6, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();

    const posUp = a.position.toUpperCase();
    if (posUp.includes('SECURITY')) {
      ctx.fillStyle = '#1E3A8A';
      ctx.fillRect(px - 5.5, py - 22.5 - bob, 11, 2.6);
      ctx.fillStyle = '#FBBF24';
      ctx.fillRect(px - 1.5, py - 22 - bob, 3, 1.5);
    }

    const pFloat = Math.sin(simState.simClockMinutes * 0.4 + a.walkPhase) * 1.5;
    const pY = py - 30.5 - bob + pFloat;
    const mainGemColor = a.isOutInField ? '#0EA5E9' : (a.mood === 'HAPPY' ? '#22C55E' : (a.mood === 'FOCUSED' ? '#F59E0B' : '#EF4444'));
    const lightGemColor = a.isOutInField ? '#BAE6FD' : (a.mood === 'HAPPY' ? '#BBF7D0' : (a.mood === 'FOCUSED' ? '#FDE68A' : '#FECACA'));

    ctx.fillStyle = lightGemColor;
    ctx.beginPath();
    ctx.moveTo(px, pY - 5.5);
    ctx.lineTo(px, pY + 5.5);
    ctx.lineTo(px - 3.8, pY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = mainGemColor;
    ctx.beginPath();
    ctx.moveTo(px, pY - 5.5);
    ctx.lineTo(px + 3.8, pY);
    ctx.lineTo(px, pY + 5.5);
    ctx.closePath();
    ctx.fill();

    ctx.font = '700 8px "Segoe UI", Arial, sans-serif';
    const firstName = a.name.split(' ')[0];
    const tag = a.isOutInField ? `📍${firstName} [MAP]` : `${firstName} (${a.position})`;
    const tw = ctx.measureText(tag).width + 6;
    ctx.fillStyle = isSelected ? '#0284C7' : (a.isOutInField ? 'rgba(6, 78, 59, 0.92)' : 'rgba(15, 23, 42, 0.88)');
    ctx.beginPath();
    ctx.roundRect(px - tw / 2, py + 15, tw, 11, 2.5);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(tag, px, py + 22.5);
    ctx.textAlign = 'left';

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

    ctx.fillStyle = '#090E1A';
    ctx.fillRect(0, 0, W, H);

    layout.rooms.forEach(rm => {
      const rx = rm.x * W;
      const ry = rm.y * H;
      const rw = rm.w * W;
      const rh = rm.h * H;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillRect(rx + 4, ry + 5, rw, rh);

      ctx.fillStyle = rm.floor;
      ctx.fillRect(rx, ry, rw, rh);

      drawRoomFurniture(ctx, rm, rx, ry, rw, rh);

      ctx.strokeStyle = rm.wall;
      ctx.lineWidth = 2;
      ctx.strokeRect(rx, ry, rw, rh);

      ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
      ctx.fillRect(rx + 1, ry + 1, rw - 2, 23);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '800 9px "Segoe UI", Arial, sans-serif';
      ctx.fillText(rm.title, rx + 6, ry + 11);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 7.8px "Segoe UI", Arial, sans-serif';
      ctx.fillText(rm.sub, rx + 6, ry + 20);
    });

    if (layout.hasStairs && layout.stairsRect) {
      const st = layout.stairsRect;
      const sx = st.x * W;
      const sy = st.y * H;
      const sw = st.w * W;
      const sh = st.h * H;

      ctx.fillStyle = '#334155';
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeStyle = '#FBBF24'; ctx.lineWidth = 1.5;
      ctx.strokeRect(sx, sy, sw, sh);
      ctx.fillStyle = '#FDE047'; ctx.font = '800 8px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(st.label, sx + sw / 2, sy + sh / 2 + 3);
      ctx.textAlign = 'left';
    }

    const agents = [...(simState.agentsByWh[currentWh] || [])].sort((a, b) => a.y - b.y);

    agents.forEach(a => {
      const px = a.x * W;
      const py = a.y * H;
      const isSelected = a.id === simState.selectedAgentId;
      const isMoving = Math.hypot(a.targetX - a.x, a.targetY - a.y) > 0.004;
      draw4DProportionalCharacter(ctx, a, px, py, isSelected, isMoving);
    });

    const activeSpeaker = agents.find(a => a.speechText);
    if (activeSpeaker) {
      const px = activeSpeaker.x * W;
      const py = activeSpeaker.y * H - 40;
      ctx.font = '700 9.5px "Segoe UI", Arial, sans-serif';
      const lines = wrapCanvasTextLines(ctx, activeSpeaker.speechText, 240);
      const maxLineW = Math.max(...lines.map(l => ctx.measureText(l).width), 90);
      const bw = maxLineW + 18;
      const bh = lines.length * 13 + 10;
      const bx = Math.max(10, Math.min(W - bw - 10, px - bw / 2));
      const by = Math.max(8, py - bh - 6);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.97)';
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 7); ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(px - 5, by + bh);
      ctx.lineTo(px, by + bh + 6);
      ctx.lineTo(px + 5, by + bh);
      ctx.fill();

      ctx.fillStyle = '#0F172A';
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, bx + 9, by + 13 + idx * 13);
      });
    }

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
  // 7. KONTROL SLIDE, LOMPAT KE LIVE MAP GPS & PANEL INTERAKSI SUARA
  // =========================================================================
  window.jumpToAgentOnLiveMap = function (agentId) {
    const currentWh = SLIDE_WAREHOUSES[simState.activeSlideIdx].id;
    const agent = (simState.agentsByWh[currentWh] || []).find(a => a.id === agentId);
    if (!agent) return;

    window.stopWorkforceSim();
    if (typeof window.switchTab === 'function') {
      window.switchTab('utama');
    }
    const mapRef = (typeof gojekMap !== 'undefined' && gojekMap) ? gojekMap : window.gojekMap;
    if (mapRef && agent.gpsLat && agent.gpsLng) {
      setTimeout(() => {
        mapRef.flyTo([agent.gpsLat, agent.gpsLng], 18, { animate: true, duration: 1.0 });
        if (typeof showToast === 'function') {
          showToast(`Menampilkan titik GPS ${agent.name} (${agent.region}) di Live Map Tracking`, 'info');
        }
      }, 200);
    }
  };

  window.switchWfWarehouseSlide = function (idx) {
    stopAgentVoice();
    simState.activeSlideIdx = (idx + SLIDE_WAREHOUSES.length) % SLIDE_WAREHOUSES.length;
    const whObj = SLIDE_WAREHOUSES[simState.activeSlideIdx];

    document.querySelectorAll('.wf-slide-tab').forEach((btn, i) => {
      btn.className = i === simState.activeSlideIdx
        ? 'wf-slide-tab px-3 py-1 rounded-xs bg-amber-400 text-slate-950 font-black text-[10.5px] cursor-pointer shadow-xs'
        : 'wf-slide-tab px-3 py-1 rounded-xs bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[10.5px] cursor-pointer';
    });

    const list = simState.agentsByWh[whObj.id] || [];
    list.forEach(ag => { ag.speechText = ''; });
    simState.activeSpeakerId = null;
    simState.speakerTimer = 0;

    const onFieldCnt = list.filter(a => a.isOutInField).length;
    const driverCnt = list.filter(a => a.position.toUpperCase().includes('DRIVER')).length;
    const inOfficeCnt = list.length - onFieldCnt;
    const cntEl = document.getElementById('wfSlideRosterCount');
    if (cntEl) {
      cntEl.textContent = `${whObj.short}: ${list.length} Personel (${inOfficeCnt} Kantor • ${driverCnt} Driver • ${onFieldCnt} Live Map)`;
    }

    if (list.length > 0) {
      selectAgentById(list[0].id);
    }
  };

  function selectAgentById(agentId) {
    stopAgentVoice();
    const currentWh = SLIDE_WAREHOUSES[simState.activeSlideIdx].id;
    const list = simState.agentsByWh[currentWh] || [];

    simState.selectedAgentId = agentId;
    const agent = list.find(a => a.id === agentId);
    const panel = document.getElementById('wfAgentInspectorBox');
    if (!panel || !agent) return;

    if (!simState.chatHistories[agent.id]) {
      simState.chatHistories[agent.id] = [];
    }

    const locBadge = agent.isOutInField
      ? `<span class="px-1.5 py-0.5 bg-sky-500/20 text-sky-300 border border-sky-400/40 rounded-xs text-[8.5px] font-extrabold">📍 ON FIELD (MAP)</span>`
      : `<span class="px-1.5 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 rounded-xs text-[8.5px] font-extrabold">🏢 IN OFFICE</span>`;

    const gpsButtonHtml = (agent.gpsLat && agent.gpsLng)
      ? `<button type="button" onclick="jumpToAgentOnLiveMap('${agent.id}')" class="w-full py-1 bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-[9.5px] rounded-xs cursor-pointer">📍 Lacak Koordinat Asli di Live Map (${agent.gpsLat.toFixed(4)}, ${agent.gpsLng.toFixed(4)})</button>`
      : '';

    panel.innerHTML = `
      <div class="bg-slate-900 border border-sky-500/40 rounded-xs p-2 space-y-1.5 shrink-0">
        <div class="flex items-center justify-between gap-1">
          <div class="min-w-0">
            <div class="text-[11.5px] font-black text-white truncate">${agent.name}</div>
            <div class="text-[9px] text-sky-300 font-semibold truncate">${agent.position} • ${agent.wh} • Reg ${agent.region}</div>
          </div>
          ${locBadge}
        </div>

        <div class="text-[9px] text-amber-300 font-bold truncate">
          ${agent.isOutInField ? (agent.nearestOutlet ? `Outlet Terdekat: ${agent.nearestOutlet.name} (${agent.nearestOutlet.distM}m)` : `Jarak dari WH: ${(agent.distFromWh / 1000).toFixed(2)} km`) : `${agent.teamLabel || agent.currentRoom}`}
        </div>

        <div class="grid grid-cols-3 gap-1 text-[9px] bg-slate-950 p-1.5 rounded-xs border border-slate-800 font-mono text-center">
          <div>%EC: <b class="text-emerald-400">${agent.pctEc}%</b></div>
          <div>Vol: <b class="text-amber-300">${Math.round(agent.volPack).toLocaleString('id-ID')}</b></div>
          <div>Drop: <b class="text-cyan-300">${agent.dropsize.toFixed(1)}</b></div>
        </div>

        ${gpsButtonHtml}
      </div>

      <div class="flex-1 bg-slate-900 border border-slate-700 rounded-xs p-2 flex flex-col min-h-[150px] overflow-hidden">
        <div class="flex items-center justify-between pb-1 border-b border-slate-800 shrink-0">
          <span class="text-[9.5px] font-extrabold text-cyan-300 uppercase">🔊 Interaksi Suara • ${agent.name.split(' ')[0]}</span>
          <button type="button" onclick="replayLastAgentVoice('${agent.id}')" title="Putar ulang suara jawaban terakhir"
            class="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xs text-[8.5px] font-bold text-amber-300 cursor-pointer">
            🔊 Ulangi Suara
          </button>
        </div>

        <div id="wfAgentChatMessages" class="flex-1 overflow-y-auto space-y-1.5 py-1.5 pr-1 text-[10px]"></div>

        <div class="flex items-center gap-1 pt-1 border-t border-slate-800 shrink-0">
          <button type="button" id="wfMicVoiceBtn" onclick="startVoiceMicQuestion()" title="Bicara langsung via Mikrofon"
            class="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-amber-300 font-bold text-[10px] rounded-xs cursor-pointer shrink-0">🎤</button>
          <input type="text" id="wfAgentChatInput" onkeyup="if(event.key==='Enter') submitAgentChat()"
            placeholder="Tanya ${agent.name.split(' ')[0]} (dijawab suara)..." class="w-full px-2 py-1 bg-slate-950 border border-slate-700 rounded-xs text-white text-[10px] focus:outline-none focus:border-sky-400" />
          <button type="button" id="wfChatSendBtn" onclick="submitAgentChat()"
            class="px-2.5 py-1 bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-[10px] rounded-xs cursor-pointer shrink-0">Tanya</button>
        </div>
      </div>
    `;

    renderAgentChatMessages(agent.id);
  }

  function renderAgentChatMessages(agentId) {
    const box = document.getElementById('wfAgentChatMessages');
    if (!box) return;
    const msgs = simState.chatHistories[agentId] || [];
    if (msgs.length === 0) {
      box.innerHTML = `<div class="text-slate-400 text-center py-6 text-[9.5px]">Pekerja sedang fokus bekerja.<br/>Ketik pertanyaan atau tekan <b>🎤</b> untuk mendengar jawaban suaranya.</div>`;
      return;
    }
    box.innerHTML = msgs.map(m => m.sender === 'user'
      ? `<div class="text-right"><span class="inline-block bg-sky-600 text-white px-2 py-1 rounded-xs text-left">${m.text}</span></div>`
      : `<div class="text-left"><span class="inline-block bg-slate-800 border border-slate-700 text-slate-100 px-2 py-1 rounded-xs leading-relaxed">🔊 ${m.text}</span></div>`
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

    stopAgentVoice();

    const now = formatSimClock();
    if (!simState.chatHistories[agent.id]) simState.chatHistories[agent.id] = [];
    simState.chatHistories[agent.id].push({ sender: 'user', time: now, text: q });
    appendAgentMemory(agent.id, 'DIALOG', `User bertanya: "${q}"`);
    renderAgentChatMessages(agent.id);

    if (sendBtn) sendBtn.disabled = true;
    let reply = await callFreeGeminiForAgent(agent, q);
    if (!reply) {
      reply = synthesizeRealTimeAnalyticalReply(agent, q);
    }
    if (sendBtn) sendBtn.disabled = false;

    simState.chatHistories[agent.id].push({ sender: 'agent', time: now, text: reply });
    appendAgentMemory(agent.id, 'RESPONSE', `Menjawab: "${reply}"`);

    (simState.agentsByWh[currentWh] || []).forEach(ag => { ag.speechText = ''; });
    agent.speechText = reply;
    simState.activeSpeakerId = agent.id;
    simState.speakerTimer = 7.5;

    speakAgentVoiceReply(agent, reply);
    renderAgentChatMessages(agent.id);
    pushSimLog(`User ↔ ${agent.name}`, reply);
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
  // 8. INJECT WORKSPACE UI & MOUNT VIEW
  // =========================================================================
  function injectWorkforceSimSection() {
    if (document.getElementById('tab-workforcesim')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const section = document.createElement('section');
    section.id = 'tab-workforcesim';
    section.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2 gap-1.5 bg-[#090D16] text-slate-100';
    section.innerHTML = `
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
          <span id="wfSimClockBadge" class="px-2 py-1 bg-slate-950 border border-sky-500/40 rounded-xs font-mono font-bold text-sky-300">🕒 09:15 WITA</span>
          <button type="button" id="wfVoiceToggleBtn" onclick="toggleWfVoiceMute()"
            class="px-2 py-1 rounded-xs bg-sky-600/30 border border-sky-400 text-sky-200 font-bold cursor-pointer">
            🔊 Suara: ON
          </button>
          <span id="wfBrainModeBadge" class="hidden px-2 py-1 rounded-xs bg-emerald-600/30 border border-emerald-400 text-emerald-200 font-bold">
            🧠 Gemini 2.5 Flash • Auto-Active
          </span>
          <button type="button" onclick="simState.simClockMinutes = 9 * 60 + 15" title="Simulasi Jam Kerja (09:15)" class="px-2 py-1 bg-emerald-900/60 hover:bg-emerald-800 border border-emerald-500/40 rounded-xs font-bold cursor-pointer">Jam Kerja</button>
          <button type="button" onclick="simState.simClockMinutes = 18 * 60" title="Simulasi Luar Jam Kerja (18:00)" class="px-2 py-1 bg-indigo-900/60 hover:bg-indigo-800 border border-indigo-500/40 rounded-xs font-bold cursor-pointer">Luar Jam</button>
          <button type="button" onclick="stopWorkforceSim(); switchTab('utama')"
            class="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xs cursor-pointer">Close</button>
        </div>
      </div>

      <div class="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2 min-h-0 overflow-hidden">
        <div class="lg:col-span-9 bg-slate-950 border border-slate-700 rounded-xs relative min-h-[340px] overflow-hidden">
          <canvas id="wfSimCanvas" class="w-full h-full block cursor-pointer"></canvas>
          <div class="absolute bottom-1.5 left-2 bg-slate-950/90 border border-slate-700 px-2.5 py-0.5 rounded-xs text-[9px] text-slate-300 flex flex-wrap items-center gap-3">
            <span id="wfSlideRosterCount" class="font-extrabold text-amber-300">Banjarmasin_Wh</span>
            <span class="text-sky-400 font-bold">◆ On Field (Live Map)</span>
            <span class="text-emerald-400 font-bold">◆ Optimal</span>
            <span class="text-amber-400 font-bold">◆ Fokus</span>
            <span class="text-rose-400 font-bold">◆ Alert</span>
          </div>
        </div>

        <div class="lg:col-span-3 flex flex-col gap-1.5 min-h-0 overflow-hidden">
          <div id="wfAgentInspectorBox" class="flex-1 flex flex-col gap-1.5 min-h-0 overflow-y-auto"></div>

          <div class="h-36 bg-slate-900 border border-slate-700 rounded-xs p-2 flex flex-col shrink-0 overflow-hidden">
            <div class="text-[9.5px] font-extrabold text-amber-300 uppercase pb-1 border-b border-slate-800 shrink-0">
              📡 Riwayat Tanya Jawab Suara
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
    stopAgentVoice();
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
