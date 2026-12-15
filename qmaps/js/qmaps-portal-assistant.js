// =========================================================================
// QMAPS MODULE: GENERATIVE AI CO-PILOT & DASHBOARD COMMANDER
// File: qmaps/js/qmaps-portal-assistant.js
// Powered by Cloudflare Workers AI & Gemini (/api/smallville-chat)
// =========================================================================
(function () {
  if (window.__QMAPS_PORTAL_ASSISTANT_LOADED__) return;
  window.__QMAPS_PORTAL_ASSISTANT_LOADED__ = true;

  const astState = {
    isOpen: false,
    voiceReply: true,
    isBusy: false,
    messages: [
      {
        sender: 'bot',
        text: 'Halo! Saya Q-MAPS AI Co-Pilot. Silakan ajak saya berdiskusi soal data lapangan, minta evaluasi strategi, atau beri perintah bebas untuk mengendalikan dashboard ini.'
      }
    ]
  };

  // =========================================================================
  // 1. VOICE OUTPUT (TTS) & MICROPHONE INPUT (STT)
  // =========================================================================
  function speakAssistantText(text) {
    if (!astState.voiceReply || !('speechSynthesis' in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      const clean = String(text)
        .replace(/[*#_`~]/g, '')
        .replace(/_Wh/gi, ' warehouse')
        .replace(/%EC/gi, 'persen E C')
        .replace(/%CM/gi, 'persen C M')
        .trim();
      const utter = new SpeechSynthesisUtterance(clean);
      utter.lang = 'id-ID';
      utter.rate = 1.06;
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  }

  window.startQmapsAssistantMic = function () {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      if (typeof showToast === 'function') {
        showToast('Browser belum mendukung mikrofon. Silakan ketik perintah Anda.', 'warning');
      }
      return;
    }
    const micBtn = document.getElementById('qmapsAstMicBtn');
    const inp = document.getElementById('qmapsAstInput');
    const rec = new SpeechRec();
    rec.lang = 'id-ID';
    rec.interimResults = false;

    if (micBtn) {
      micBtn.textContent = '🛑';
      micBtn.classList.add('bg-rose-600', 'text-white');
    }

    rec.onresult = (e) => {
      const spoken = e.results?.[0]?.[0]?.transcript || '';
      if (spoken && inp) {
        inp.value = spoken;
        window.sendQmapsAssistantCommand();
      }
    };

    rec.onend = () => {
      if (micBtn) {
        micBtn.textContent = '🎤';
        micBtn.classList.remove('bg-rose-600', 'text-white');
      }
    };

    rec.start();
  };

  // =========================================================================
  // 2. LIVE WORKSPACE CONTEXT HARVESTER (MEMBACA KONDISI PORTAL & WAKTU WITA)
  // =========================================================================
  function collectLivePortalContext() {
    const nowWita = new Date(Date.now() + 8 * 3600000);
    const todayIso = nowWita.toISOString().slice(0, 10);
    const yesterdayIso = new Date(nowWita.getTime() - 86400000).toISOString().slice(0, 10);
    const monthStartIso = `${todayIso.slice(0, 7)}-01`;

    const userObj = (typeof state !== 'undefined' && state.currentUser) ? state.currentUser : {};
    const userName = userObj.name || document.getElementById('headerUserName')?.textContent || 'User';
    const userPos = userObj.position || document.getElementById('headerUserBadge')?.textContent || '-';
    const userWh = userObj.wh || '-';
    const userReg = userObj.region || '-';
    const activeView = document.getElementById('gnisBreadcrumbTitle')?.textContent || 'Live Map';

    const outletCount = (typeof state !== 'undefined' && Array.isArray(state.outlets)) ? state.outlets.length : 0;
    const srList = (typeof state !== 'undefined' && Array.isArray(state.srPoints)) ? state.srPoints : [];
    const srOnline = srList.filter(s => s.isLoggedIn).length;

    let summaryDbSnapshot = '';
    const sumWrap = document.getElementById('sumDbContentWrap');
    if (sumWrap && !sumWrap.classList.contains('hidden')) {
      const cardsTxt = document.getElementById('sumDbFivePillarsGrid')?.innerText?.replace(/\n+/g, ' | ') || '';
      const periodTxt = document.getElementById('sumDbWdBadge')?.textContent || '';
      const scopeTxt = document.getElementById('sumDbScopeBadge')?.textContent || '';
      summaryDbSnapshot = `\nData Summary Report (DB) yang sedang tampil di layar:\n- Periode: ${periodTxt}\n- ${scopeTxt}\n- KPI 5 Pilar: ${cardsTxt}`;
    }

    return `Tanggal Hari Ini (WITA): ${todayIso} (Kemarin: ${yesterdayIso} | Awal Bulan Ini: ${monthStartIso}).
Identitas User Aktif: ${userName} (Jabatan: ${userPos}, WH: ${userWh}, Region: ${userReg}).
Modul Aktif Saat Ini: ${activeView}.
Status Live Map: Total ${outletCount} outlet terdaftar, ${srOnline} dari ${srList.length} Salesman sedang online GPS.${summaryDbSnapshot}`;
  }

  // =========================================================================
  // 3. EXECUTOR TINDAKAN DASHBOARD (ACTION DISPATCHER)
  // =========================================================================
  async function executePortalAction(action, params = {}) {
    switch (action) {
      case 'OPEN_MAP':
        if (typeof window.switchTab === 'function') window.switchTab('utama');
        break;

      case 'LOCATE_GPS':
        if (typeof window.switchTab === 'function') window.switchTab('utama');
        setTimeout(() => document.getElementById('locateGpsBtn')?.click(), 150);
        break;

      case 'SET_RADAR': {
        const meters = Number(params.meters || 1000);
        if (typeof window.switchTab === 'function') window.switchTab('utama');
        if (typeof window.setRadarDetectionRadius === 'function') {
          window.setRadarDetectionRadius(meters);
        }
        break;
      }

      case 'SET_MAP_LAYER': {
        const layer = String(params.layer || 'default').toLowerCase();
        if (typeof window.switchTab === 'function') window.switchTab('utama');
        if (typeof window.selectMapBaseLayer === 'function') {
          window.selectMapBaseLayer(layer);
        }
        break;
      }

      case 'OPEN_CUST_DB':
        if (typeof window.openCustomerDatabase === 'function') await window.openCustomerDatabase();
        break;

      case 'OPEN_DEP_STOCK':
        if (typeof window.openDepStockStatusView === 'function') await window.openDepStockStatusView();
        break;

      case 'OPEN_CM_EC':
        if (typeof window.openCmEcReportView === 'function') await window.openCmEcReportView();
        break;

      case 'OPEN_SALES_DETAIL':
        if (typeof window.openSalesmanSalesDetailView === 'function') {
          await window.openSalesmanSalesDetailView();
        }
        break;

      case 'OPEN_DIST_DETAIL':
        if (typeof window.openDistributionDetailView === 'function') await window.openDistributionDetailView();
        break;

      case 'OPEN_PROGRAM_DETAIL':
        if (typeof window.openSalesDetailView === 'function') await window.openSalesDetailView();
        break;

      case 'OPEN_SUMMARY_DB': {
        if (typeof window.openSummaryReportDbView === 'function') {
          await window.openSummaryReportDbView();
        }
        if (params.wh) {
          const whEl = document.getElementById('sumDbFilterWh');
          if (whEl) whEl.value = params.wh;
        }
        if (params.ch) {
          const chEl = document.getElementById('sumDbFilterCh');
          if (chEl) chEl.value = params.ch;
        }
        if (params.factory) {
          const facEl = document.getElementById('sumDbFilterFactory');
          if (facEl) facEl.value = params.factory;
        }
        if (params.fam) {
          const famEl = document.getElementById('sumDbFilterFam');
          if (famEl) famEl.value = params.fam;
        }
        if (params.startDate) {
          const sEl = document.getElementById('sumDbFilterStartDate');
          if (sEl) sEl.value = params.startDate;
        }
        if (params.endDate) {
          const eEl = document.getElementById('sumDbFilterEndDate');
          if (eEl) eEl.value = params.endDate;
        }
        if (typeof window.onSumDbProductFilterChanged === 'function') {
          window.onSumDbProductFilterChanged();
        }
        if (params.brand) {
          const brdEl = document.getElementById('sumDbFilterBrand');
          if (brdEl) brdEl.value = String(params.brand).toUpperCase();
        }
        if (params.autoRun && typeof window.runSummaryReportDbAnalysis === 'function') {
          await window.runSummaryReportDbAnalysis();
        }
        break;
      }

      case 'OPEN_CCTV':
        if (typeof window.openWarehouseCctvSession === 'function') {
          await window.openWarehouseCctvSession(params.wh || '');
        }
        break;

      case 'OPEN_WORKFORCE_SIM': {
        if (typeof window.openWorkforceSimView === 'function') {
          await window.openWorkforceSimView();
        }
        if (typeof params.slideIdx === 'number' && typeof window.switchWfWarehouseSlide === 'function') {
          window.switchWfWarehouseSlide(params.slideIdx);
        }
        break;
      }

      case 'OPEN_ORG_CHART':
        if (typeof window.openOrgChartModule === 'function') window.openOrgChartModule();
        break;

      case 'OPEN_USER_MGMT':
        if (typeof window.openUserManagementModule === 'function') window.openUserManagementModule();
        break;

      case 'OPEN_PROFILE':
        if (typeof window.switchTab === 'function') window.switchTab('profile');
        break;

      case 'SET_THEME_MODE': {
        const mode = params.mode === 'dark' ? 'dark' : 'light';
        if (typeof window.setAppThemeMode === 'function') window.setAppThemeMode(mode);
        break;
      }

      case 'SET_THEME_COLOR': {
        const color = params.color || 'blue';
        if (typeof window.setAppThemeColor === 'function') window.setAppThemeColor(color);
        break;
      }

      case 'SYNC_DATA':
        if (typeof window.manualSyncAll === 'function') window.manualSyncAll();
        break;

      case 'FULLSCREEN':
        if (typeof window.toggleAppFullScreen === 'function') window.toggleAppFullScreen();
        break;

      default:
        break;
    }
  }

  // =========================================================================
  // 4. GENERATIVE AI CO-PILOT ENGINE (FULL REASONING + CONTEXT MEMORY)
  // =========================================================================
  async function askGenerativeCoPilot(userText) {
    const liveContext = collectLivePortalContext();
    const recentHistory = astState.messages
      .slice(-8)
      .map(m => `${m.sender === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
      .join('\n');

    const prompt = `Kamu adalah Q-MAPS AI Co-Pilot, asisten eksekutif yang cerdas, analitis, dan berpikir secara mandiri di dalam portal operasional Q-MAPS (distribusi rokok TSPM & Partner di Kalimantan Selatan & Tengah: Banjarmasin_Wh, Batulicin_Wh, Hulu Sungai_Wh).

KONTEKS PORTAL SAAT INI (REAL-TIME):
${liveContext}

RIWAYAT PERCAKAPAN SEBELUMNYA:
${recentHistory}

PERINTAH / PERTANYAAN TERBARU USER:
"${userText}"

TUGAS & ATURAN BERPIKIR:
1. Pahami maksud user secara mendalam (baik berupa perintah mengendalikan dashboard, pertanyaan analisis bisnis/4C/SWOT/PDCA, maupun diskusi strategi lapangan).
2. Jangan pernah menjawab dengan kalimat template kaku. Berikan analisis cerdas, tajam, dan relevan dengan konteks layar saat ini.
3. Jika user meminta melihat chart, penjualan, laporan, atau analisis data (termasuk menyebut nama brand/FAM seperti ESSE, JUARA, WIN, CLIMAX, nama WH, atau waktu seperti "kemarin", "hari ini", "bulan ini"), gunakan action OPEN_SUMMARY_DB dengan parameter tanggal ISO (YYYY-MM-DD) yang sesuai dan set "autoRun": true (kecuali user secara spesifik meminta membuka "Sales Detail View", gunakan OPEN_SALES_DETAIL).
4. Daftar action valid:
   - OPEN_MAP (kembali ke Live Map utama)
   - LOCATE_GPS (fokus ke titik GPS user)
   - SET_RADAR (params: {"meters": 500|1000|3000|5000|10000|50000|9999999})
   - SET_MAP_LAYER (params: {"layer": "satellite"|"default"|"terrain"|"transit"|"biking"})
   - OPEN_CUST_DB (buka Cust Detail Inquiry)
   - OPEN_DEP_STOCK (buka Dep. Stock Status)
   - OPEN_CM_EC (buka CM EC Report)
   - OPEN_SALES_DETAIL (buka Sales Detail View)
   - OPEN_DIST_DETAIL (buka Distribution Detail View)
   - OPEN_PROGRAM_DETAIL (buka Program Detail View)
   - OPEN_SUMMARY_DB (params: {"wh": "Banjarmasin_Wh"|"Batulicin_Wh"|"Hulu Sungai_Wh"|null, "ch": "WS"|"NON WS"|null, "factory": "TSPM"|"PARTNER"|null, "fam": "ESSE FAM"|"WIN FAM"|"CLIMAX FAM"|"JUARA"|null, "brand": null, "startDate": "YYYY-MM-DD"|null, "endDate": "YYYY-MM-DD"|null, "autoRun": true|false})
   - OPEN_CCTV (params: {"wh": "Banjarmasin_Wh"|"Batulicin_Wh"|"Hulu Sungai_Wh"|""})
   - OPEN_WORKFORCE_SIM (params: {"slideIdx": 0|1|2}) -> 0=Banjarmasin_Wh, 1=Batulicin_Wh, 2=Hulu Sungai_Wh
   - OPEN_ORG_CHART (buka Organization Structure)
   - OPEN_USER_MGMT (buka User Management)
   - OPEN_PROFILE (buka Setting My Environment)
   - SET_THEME_MODE (params: {"mode": "dark"|"light"})
   - SET_THEME_COLOR (params: {"color": "blue"|"emerald"|"indigo"|"amber"|"rose"})
   - SYNC_DATA (sinkronisasi GPS & data terbaru)
   - FULLSCREEN (toggle layar penuh)
   - NONE (jika user hanya bertanya, berdiskusi, atau meminta saran strategis tanpa perlu pindah menu)

5. Keluarkan HANYA JSON valid tanpa blok markdown \`\`\` dengan struktur:
{"action":"NAMA_ACTION","params":{},"reply":"Jawaban cerdas dan natural dalam Bahasa Indonesia"}`;

    const res = await fetch('/api/smallville-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt })
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson?.error || `Server merespons ${res.status}`);
    }

    const data = await res.json();
    const rawPayload = data?.reply;

    // Jika server mengembalikan objek JSON langsung
    if (rawPayload && typeof rawPayload === 'object') {
      return {
        action: rawPayload.action || 'NONE',
        params: rawPayload.params || {},
        reply: String(rawPayload.reply || 'Perintah dijalankan.')
      };
    }

    const rawStr = String(rawPayload || '').trim();
    const jsonMatch = rawStr.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          action: parsed.action || 'NONE',
          params: parsed.params || {},
          reply: String(parsed.reply || rawStr)
        };
      } catch (_) {}
    }

    return { action: 'NONE', params: {}, reply: rawStr || 'Permintaan diproses.' };
  }

  // =========================================================================
  // 5. UI FLOATING ASSISTANT WIDGET
  // =========================================================================
  function injectQmapsAssistantWidget() {
    if (document.getElementById('qmapsPortalAssistantRoot')) return;

    const wrapper = document.createElement('div');
    wrapper.id = 'qmapsPortalAssistantRoot';
    wrapper.className = 'fixed bottom-12 md:bottom-8 right-3 z-[9500] flex flex-col items-end gap-2 font-sans';
    wrapper.innerHTML = `
      <div id="qmapsAstPanel" class="hidden w-80 sm:w-96 bg-slate-950/95 backdrop-blur-xl border border-sky-400/50 rounded-md shadow-2xl overflow-hidden flex-col text-slate-100">
        <div class="bg-gradient-to-r from-[#0F294A] via-[#1E3A5F] to-[#0F294A] px-3 py-2 border-b border-sky-500/30 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
            <div>
              <div class="text-[11px] font-black text-white tracking-wide">Q-MAPS AI CO-PILOT</div>
              <div class="text-[8.5px] text-sky-300">Generative Reasoning &amp; Portal Control</div>
            </div>
          </div>
          <div class="flex items-center gap-1">
            <button type="button" id="qmapsAstVoiceToggle" onclick="toggleQmapsAssistantVoice()" title="Suara Jawaban Asisten"
              class="px-1.5 py-0.5 rounded-xs bg-white/15 hover:bg-white/25 text-[9px] font-bold text-amber-300 cursor-pointer">🔊 ON</button>
            <button type="button" onclick="toggleQmapsAssistantPanel(false)"
              class="w-5 h-5 rounded-xs bg-rose-600/80 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer">✕</button>
          </div>
        </div>

        <div id="qmapsAstMessages" class="h-72 overflow-y-auto p-2.5 space-y-2 text-[10.5px]"></div>

        <div class="p-2 bg-slate-900 border-t border-slate-800 flex items-center gap-1.5">
          <button type="button" id="qmapsAstMicBtn" onclick="startQmapsAssistantMic()" title="Bicara Perintah via Mikrofon"
            class="w-7 h-7 rounded-xs bg-slate-800 hover:bg-slate-700 border border-slate-600 text-amber-300 flex items-center justify-center text-xs cursor-pointer shrink-0">🎤</button>
          <input type="text" id="qmapsAstInput" onkeyup="if(event.key==='Enter') sendQmapsAssistantCommand()"
            placeholder="Diskusi data atau beri perintah bebas..."
            class="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-xs text-white text-[10.5px] focus:outline-none focus:border-sky-400" />
          <button type="button" id="qmapsAstSendBtn" onclick="sendQmapsAssistantCommand()"
            class="px-3 py-1.5 bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-[10.5px] rounded-xs cursor-pointer shrink-0">Kirim</button>
        </div>
      </div>

      <button type="button" onclick="toggleQmapsAssistantPanel()" title="Buka Q-MAPS AI Co-Pilot"
        class="px-3 py-2 rounded-full bg-gradient-to-r from-[#0F294A] to-[#0284C7] hover:from-[#1E3A5F] hover:to-[#0369A1] text-white border border-sky-300/60 shadow-[0_6px_20px_rgba(2,132,199,0.45)] flex items-center gap-2 cursor-pointer transition">
        <span class="text-sm">🤖</span>
        <span class="text-[10.5px] font-extrabold tracking-wide">AI Co-Pilot</span>
      </button>
    `;

    document.body.appendChild(wrapper);
    renderAssistantMessages();
  }

  function renderAssistantMessages() {
    const box = document.getElementById('qmapsAstMessages');
    if (!box) return;
    box.innerHTML = astState.messages.map(m => {
      if (m.sender === 'user') {
        return `<div class="text-right"><span class="inline-block bg-sky-600 text-white px-2.5 py-1.5 rounded-md text-left max-w-[85%]">${m.text}</span></div>`;
      }
      if (m.sender === 'thinking') {
        return `<div class="text-left"><span class="inline-block bg-slate-900 border border-sky-500/30 text-sky-300 px-2.5 py-1.5 rounded-md italic animate-pulse">🧠 Sedang berpikir &amp; menganalisis...</span></div>`;
      }
      return `<div class="text-left"><span class="inline-block bg-slate-800/95 border border-slate-700 text-slate-100 px-2.5 py-1.5 rounded-md max-w-[92%] leading-relaxed">${m.text}</span></div>`;
    }).join('');
    box.scrollTop = box.scrollHeight;
  }

  window.toggleQmapsAssistantPanel = function (forceState) {
    injectQmapsAssistantWidget();
    const panel = document.getElementById('qmapsAstPanel');
    if (!panel) return;
    astState.isOpen = typeof forceState === 'boolean' ? forceState : !astState.isOpen;
    panel.classList.toggle('hidden', !astState.isOpen);
    panel.classList.toggle('flex', astState.isOpen);
    if (astState.isOpen) {
      setTimeout(() => document.getElementById('qmapsAstInput')?.focus(), 80);
    }
  };

  window.toggleQmapsAssistantVoice = function () {
    astState.voiceReply = !astState.voiceReply;
    if (!astState.voiceReply && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    const btn = document.getElementById('qmapsAstVoiceToggle');
    if (btn) btn.textContent = astState.voiceReply ? '🔊 ON' : '🔇 OFF';
  };

  window.sendQmapsAssistantCommand = async function () {
    const inp = document.getElementById('qmapsAstInput');
    const sendBtn = document.getElementById('qmapsAstSendBtn');
    if (!inp || astState.isBusy) return;
    const text = inp.value.trim();
    if (!text) return;
    inp.value = '';

    astState.messages.push({ sender: 'user', text });
    astState.messages.push({ sender: 'thinking', text: '' });
    renderAssistantMessages();

    astState.isBusy = true;
    if (sendBtn) sendBtn.disabled = true;

    try {
      const result = await askGenerativeCoPilot(text);
      astState.messages = astState.messages.filter(m => m.sender !== 'thinking');

      if (result && result.action && result.action !== 'NONE') {
        await executePortalAction(result.action, result.params || {});
      }

      const replyText = typeof result?.reply === 'string'
        ? result.reply
        : JSON.stringify(result?.reply || 'Permintaan telah diproses.');
      astState.messages.push({ sender: 'bot', text: replyText });
      renderAssistantMessages();
      speakAssistantText(replyText);
    } catch (err) {
      astState.messages = astState.messages.filter(m => m.sender !== 'thinking');
      astState.messages.push({
        sender: 'bot',
        text: `Koneksi ke otak AI terganggu (${err.message}). Pastikan jaringan internet Anda aktif.`
      });
      renderAssistantMessages();
    } finally {
      astState.isBusy = false;
      if (sendBtn) sendBtn.disabled = false;
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectQmapsAssistantWidget);
  } else {
    injectQmapsAssistantWidget();
  }
})();
