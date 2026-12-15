// =========================================================================
// QMAPS MODULE: PORTAL AI COMMAND ASSISTANT (VOICE + GEMINI 2.5 FLASH)
// File: qmaps/js/qmaps-portal-assistant.js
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
        text: 'Halo! Saya Q-MAPS Command Assistant. Beri perintah seperti: "Buka Summary Report DB", "Analisa Banjarmasin WS 2026-12-01 sampai 2026-12-15", "Buka Simulasi Hulu Sungai", atau "Ubah radar 5 km".'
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
      const clean = String(text).replace(/[*#_`~]/g, '').replace(/_Wh/gi, ' warehouse').trim();
      const utter = new SpeechSynthesisUtterance(clean);
      utter.lang = 'id-ID';
      utter.rate = 1.06;
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  }

  window.startQmapsAssistantMic = function () {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      if (typeof showToast === 'function') showToast('Browser belum mendukung input suara mikrofon.', 'warning');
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
  // 2. EXECUTOR PERINTAH DASHBOARD (ACTION DISPATCHER)
  // =========================================================================
  async function executePortalAction(action, params = {}) {
    switch (action) {
      case 'OPEN_MAP':
        if (typeof window.switchTab === 'function') window.switchTab('utama');
        return 'Membuka Live Map Tracking.';

      case 'LOCATE_GPS':
        if (typeof window.switchTab === 'function') window.switchTab('utama');
        setTimeout(() => document.getElementById('locateGpsBtn')?.click(), 150);
        return 'Memfokuskan peta ke titik GPS Anda saat ini.';

      case 'SET_RADAR': {
        const meters = Number(params.meters || 1000);
        if (typeof window.switchTab === 'function') window.switchTab('utama');
        if (typeof window.setRadarDetectionRadius === 'function') {
          window.setRadarDetectionRadius(meters);
        }
        return `Radius deteksi radar diatur ke ${meters >= 9999999 ? 'ALL' : (meters / 1000) + ' KM'}.`;
      }

      case 'SET_MAP_LAYER': {
        const layer = String(params.layer || 'default').toLowerCase();
        if (typeof window.switchTab === 'function') window.switchTab('utama');
        if (typeof window.selectMapBaseLayer === 'function') {
          window.selectMapBaseLayer(layer);
        }
        return `Tampilan peta diubah ke layer ${layer}.`;
      }

      case 'OPEN_CUST_DB':
        if (typeof window.openCustomerDatabase === 'function') await window.openCustomerDatabase();
        return 'Membuka modul Cust Detail Inquiry.';

      case 'OPEN_DEP_STOCK':
        if (typeof window.openDepStockStatusView === 'function') await window.openDepStockStatusView();
        return 'Membuka modul Dep. Stock Status.';

      case 'OPEN_CM_EC':
        if (typeof window.openCmEcReportView === 'function') await window.openCmEcReportView();
        return 'Membuka modul CM EC Report.';

      case 'OPEN_SALES_DETAIL':
        if (typeof window.openSalesmanSalesDetailView === 'function') await window.openSalesmanSalesDetailView();
        return 'Membuka modul Sales Detail View.';

      case 'OPEN_DIST_DETAIL':
        if (typeof window.openDistributionDetailView === 'function') await window.openDistributionDetailView();
        return 'Membuka modul Distribution Detail View.';

      case 'OPEN_PROGRAM_DETAIL':
        if (typeof window.openSalesDetailView === 'function') await window.openSalesDetailView();
        return 'Membuka modul Program Detail View.';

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
        if (params.startDate) {
          const sEl = document.getElementById('sumDbFilterStartDate');
          if (sEl) sEl.value = params.startDate;
        }
        if (params.endDate) {
          const eEl = document.getElementById('sumDbFilterEndDate');
          if (eEl) eEl.value = params.endDate;
        }
        if (params.autoRun && typeof window.runSummaryReportDbAnalysis === 'function') {
          await window.runSummaryReportDbAnalysis();
          return `Menjalankan Super Data Analysis untuk ${params.wh || 'ALL WH'} (${params.startDate || ''} s/d ${params.endDate || ''}).`;
        }
        return 'Membuka modul Summary Report (DB) • Super Data Analysis.';
      }

      case 'OPEN_CCTV':
        if (typeof window.openWarehouseCctvSession === 'function') {
          await window.openWarehouseCctvSession(params.wh || '');
        }
        return `Membuka Live Mess CCTV ${params.wh || ''}.`.trim();

      case 'OPEN_WORKFORCE_SIM': {
        if (typeof window.openWorkforceSimView === 'function') {
          await window.openWorkforceSimView();
        }
        if (typeof params.slideIdx === 'number' && typeof window.switchWfWarehouseSlide === 'function') {
          window.switchWfWarehouseSlide(params.slideIdx);
        }
        return 'Membuka Workforce Live Sim 4D.';
      }

      case 'OPEN_ORG_CHART':
        if (typeof window.openOrgChartModule === 'function') window.openOrgChartModule();
        return 'Membuka Organization Structure.';

      case 'OPEN_USER_MGMT':
        if (typeof window.openUserManagementModule === 'function') window.openUserManagementModule();
        return 'Membuka User Management & Access Control.';

      case 'OPEN_PROFILE':
        if (typeof window.switchTab === 'function') window.switchTab('profile');
        return 'Membuka Setting My Environment.';

      case 'SET_THEME_MODE': {
        const mode = params.mode === 'dark' ? 'dark' : 'light';
        if (typeof window.setAppThemeMode === 'function') window.setAppThemeMode(mode);
        return `Tema tampilan diubah ke ${mode.toUpperCase()} mode.`;
      }

      case 'SET_THEME_COLOR': {
        const color = params.color || 'blue';
        if (typeof window.setAppThemeColor === 'function') window.setAppThemeColor(color);
        return `Warna aksen portal diubah ke ${color}.`;
      }

      case 'SYNC_DATA':
        if (typeof window.manualSyncAll === 'function') window.manualSyncAll();
        return 'Menjalankan sinkronisasi data & GPS terbaru.';

      case 'FULLSCREEN':
        if (typeof window.toggleAppFullScreen === 'function') window.toggleAppFullScreen();
        return 'Mengubah mode layar penuh (Full Screen).';

      default:
        return null;
    }
  }

  // =========================================================================
  // 3. PARSER PERINTAH CEPAT + GEMINI 2.5 FLASH INTENT INTERPRETER
  // =========================================================================
  function parseLocalFastCommand(text) {
    const q = text.toLowerCase();

    // Ekstraksi filter WH, CH, Factory & Tanggal jika ada
    let wh = null;
    if (q.includes('banjarmasin')) wh = 'Banjarmasin_Wh';
    else if (q.includes('batulicin')) wh = 'Batulicin_Wh';
    else if (q.includes('hulu sungai') || q.includes('hss')) wh = 'Hulu Sungai_Wh';

    let ch = null;
    if (/\bnon\s*ws\b/.test(q)) ch = 'NON WS';
    else if (/\bws\b/.test(q)) ch = 'WS';

    let factory = null;
    if (q.includes('tspm')) factory = 'TSPM';
    else if (q.includes('partner')) factory = 'PARTNER';

    const dates = text.match(/20\d{2}-\d{2}-\d{2}/g) || [];
    const startDate = dates[0] || null;
    const endDate = dates[1] || dates[0] || null;

    if (q.includes('summary') || q.includes('analisa') || q.includes('analisis') || q.includes('4c') || q.includes('swot')) {
      return {
        action: 'OPEN_SUMMARY_DB',
        params: { wh, ch, factory, startDate, endDate, autoRun: Boolean(startDate) }
      };
    }
    if (q.includes('simulasi') || q.includes('workforce') || q.includes('sims') || q.includes('smallville')) {
      let slideIdx = 0;
      if (wh === 'Batulicin_Wh') slideIdx = 1;
      else if (wh === 'Hulu Sungai_Wh') slideIdx = 2;
      return { action: 'OPEN_WORKFORCE_SIM', params: { slideIdx } };
    }
    if (q.includes('cctv') || q.includes('mess')) {
      return { action: 'OPEN_CCTV', params: { wh: wh || '' } };
    }
    if (q.includes('stok') || q.includes('stock') || q.includes('depo')) {
      return { action: 'OPEN_DEP_STOCK', params: {} };
    }
    if (q.includes('cm ec') || q.includes('cmec') || q.includes('kunjungan')) {
      return { action: 'OPEN_CM_EC', params: {} };
    }
    if (q.includes('distribusi') || q.includes('distribution')) {
      return { action: 'OPEN_DIST_DETAIL', params: {} };
    }
    if (q.includes('sales detail') || q.includes('penjualan')) {
      return { action: 'OPEN_SALES_DETAIL', params: {} };
    }
    if (q.includes('program')) {
      return { action: 'OPEN_PROGRAM_DETAIL', params: {} };
    }
    if (q.includes('customer') || q.includes('outlet') || q.includes('cust')) {
      return { action: 'OPEN_CUST_DB', params: {} };
    }
    if (q.includes('struktur') || q.includes('org chart') || q.includes('organisasi')) {
      return { action: 'OPEN_ORG_CHART', params: {} };
    }
    if (q.includes('user management') || q.includes('akses user')) {
      return { action: 'OPEN_USER_MGMT', params: {} };
    }
    if (q.includes('profile') || q.includes('profil') || q.includes('environment')) {
      return { action: 'OPEN_PROFILE', params: {} };
    }
    if (q.includes('gps') || q.includes('lokasi saya')) {
      return { action: 'LOCATE_GPS', params: {} };
    }
    if (q.includes('satelit') || q.includes('satellite')) {
      return { action: 'SET_MAP_LAYER', params: { layer: 'satellite' } };
    }
    if (q.includes('radar')) {
      const kmMatch = q.match(/(\d+(?:\.\d+)?)\s*km/);
      const meters = kmMatch ? Math.round(parseFloat(kmMatch[1]) * 1000) : (q.includes('all') ? 9999999 : 3000);
      return { action: 'SET_RADAR', params: { meters } };
    }
    if (q.includes('peta') || q.includes('live map') || q.includes('beranda') || q.includes('home')) {
      return { action: 'OPEN_MAP', params: {} };
    }
    if (q.includes('dark') || q.includes('gelap')) {
      return { action: 'SET_THEME_MODE', params: { mode: 'dark' } };
    }
    if (q.includes('light') || q.includes('terang')) {
      return { action: 'SET_THEME_MODE', params: { mode: 'light' } };
    }
    if (q.includes('sync') || q.includes('sinkron')) {
      return { action: 'SYNC_DATA', params: {} };
    }
    if (q.includes('full screen') || q.includes('fullscreen') || q.includes('layar penuh')) {
      return { action: 'FULLSCREEN', params: {} };
    }

    return null;
  }

  async function interpretWithGeminiProxy(userText) {
    const userName = document.getElementById('headerUserName')?.textContent || 'User';
    const prompt = `Kamu adalah Q-MAPS Portal Command Assistant untuk ${userName}.
Tugasmu menerjemahkan perintah user menjadi JSON eksekusi dashboard atau menjawab singkat.
Daftar action valid:
- OPEN_MAP, LOCATE_GPS, SET_RADAR (params: {meters}), SET_MAP_LAYER (params: {layer: "satellite"|"default"|"terrain"})
- OPEN_CUST_DB, OPEN_DEP_STOCK, OPEN_CM_EC, OPEN_SALES_DETAIL, OPEN_DIST_DETAIL, OPEN_PROGRAM_DETAIL
- OPEN_SUMMARY_DB (params: {wh: "Banjarmasin_Wh"|"Batulicin_Wh"|"Hulu Sungai_Wh"|null, ch: "WS"|"NON WS"|null, factory: "TSPM"|"PARTNER"|null, startDate: "YYYY-MM-DD"|null, endDate: "YYYY-MM-DD"|null, autoRun: boolean})
- OPEN_CCTV (params: {wh}), OPEN_WORKFORCE_SIM (params: {slideIdx: 0|1|2}), OPEN_ORG_CHART, OPEN_USER_MGMT, OPEN_PROFILE
- SET_THEME_MODE (params: {mode: "dark"|"light"}), SET_THEME_COLOR (params: {color: "blue"|"emerald"|"indigo"|"amber"|"rose"}), SYNC_DATA, FULLSCREEN, NONE

Perintah user: "${userText}"
Balas HANYA format JSON valid tanpa markdown:
{"action":"NAMA_ACTION","params":{},"reply":"Konfirmasi singkat Bahasa Indonesia"}`;

    try {
      const res = await fetch('/api/smallville-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt })
      });
      if (!res.ok) return null;
      const data = await res.json();
      const rawReply = String(data?.reply || '').replace(/```json|```/g, '').trim();
      return JSON.parse(rawReply);
    } catch (_) {
      return null;
    }
  }

  // =========================================================================
  // 4. UI FLOATING ASSISTANT WIDGET DI PORTAL Q-MAPS
  // =========================================================================
  function injectQmapsAssistantWidget() {
    if (document.getElementById('qmapsPortalAssistantRoot')) return;

    const wrapper = document.createElement('div');
    wrapper.id = 'qmapsPortalAssistantRoot';
    wrapper.className = 'fixed bottom-12 md:bottom-8 right-3 z-[9500] flex flex-col items-end gap-2 font-sans';
    wrapper.innerHTML = `
      <!-- Panel Chat & Perintah Assistant -->
      <div id="qmapsAstPanel" class="hidden w-80 sm:w-96 bg-slate-950/95 backdrop-blur-xl border border-sky-400/50 rounded-md shadow-2xl overflow-hidden flex-col text-slate-100">
        <div class="bg-gradient-to-r from-[#0F294A] via-[#1E3A5F] to-[#0F294A] px-3 py-2 border-b border-sky-500/30 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
            <div>
              <div class="text-[11px] font-black text-white tracking-wide">Q-MAPS AI COMMANDER</div>
              <div class="text-[8.5px] text-sky-300">Kontrol Dashboard &amp; Analisis Otomatis</div>
            </div>
          </div>
          <div class="flex items-center gap-1">
            <button type="button" id="qmapsAstVoiceToggle" onclick="toggleQmapsAssistantVoice()" title="Aktifkan/Matikan Suara Asisten"
              class="px-1.5 py-0.5 rounded-xs bg-white/15 hover:bg-white/25 text-[9px] font-bold text-amber-300 cursor-pointer">🔊 ON</button>
            <button type="button" onclick="toggleQmapsAssistantPanel(false)"
              class="w-5 h-5 rounded-xs bg-rose-600/80 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer">✕</button>
          </div>
        </div>

        <!-- Quick Command Chips -->
        <div class="px-2 py-1.5 bg-slate-900/90 border-b border-slate-800 flex items-center gap-1 overflow-x-auto text-[9px] shrink-0">
          <button type="button" onclick="runQuickAstPrompt('Buka Summary Report DB')" class="px-2 py-0.5 rounded-full bg-sky-900/60 hover:bg-sky-800 border border-sky-500/40 text-sky-200 whitespace-nowrap cursor-pointer">📊 Summary DB</button>
          <button type="button" onclick="runQuickAstPrompt('Buka Workforce Live Sim')" class="px-2 py-0.5 rounded-full bg-emerald-900/60 hover:bg-emerald-800 border border-emerald-500/40 text-emerald-200 whitespace-nowrap cursor-pointer">🎮 Live Sim</button>
          <button type="button" onclick="runQuickAstPrompt('Buka Dep Stock Status')" class="px-2 py-0.5 rounded-full bg-indigo-900/60 hover:bg-indigo-800 border border-indigo-500/40 text-indigo-200 whitespace-nowrap cursor-pointer">📦 Dep Stock</button>
          <button type="button" onclick="runQuickAstPrompt('Fokus lokasi GPS saya')" class="px-2 py-0.5 rounded-full bg-amber-900/60 hover:bg-amber-800 border border-amber-500/40 text-amber-200 whitespace-nowrap cursor-pointer">📍 GPS Saya</button>
        </div>

        <!-- Riwayat Percakapan & Eksekusi -->
        <div id="qmapsAstMessages" class="h-64 overflow-y-auto p-2.5 space-y-2 text-[10.5px]"></div>

        <!-- Input Perintah -->
        <div class="p-2 bg-slate-900 border-t border-slate-800 flex items-center gap-1.5">
          <button type="button" id="qmapsAstMicBtn" onclick="startQmapsAssistantMic()" title="Bicara Perintah via Mikrofon"
            class="w-7 h-7 rounded-xs bg-slate-800 hover:bg-slate-700 border border-slate-600 text-amber-300 flex items-center justify-center text-xs cursor-pointer shrink-0">🎤</button>
          <input type="text" id="qmapsAstInput" onkeyup="if(event.key==='Enter') sendQmapsAssistantCommand()"
            placeholder="Suruh saya buka menu, filter data, atau cek GPS..."
            class="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-xs text-white text-[10.5px] focus:outline-none focus:border-sky-400" />
          <button type="button" id="qmapsAstSendBtn" onclick="sendQmapsAssistantCommand()"
            class="px-3 py-1.5 bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-[10.5px] rounded-xs cursor-pointer shrink-0">Jalankan</button>
        </div>
      </div>

      <!-- Tombol Floating Pemicu Assistant -->
      <button type="button" onclick="toggleQmapsAssistantPanel()" title="Buka Q-MAPS AI Assistant"
        class="px-3 py-2 rounded-full bg-gradient-to-r from-[#0F294A] to-[#0284C7] hover:from-[#1E3A5F] hover:to-[#0369A1] text-white border border-sky-300/60 shadow-[0_6px_20px_rgba(2,132,199,0.45)] flex items-center gap-2 cursor-pointer transition">
        <span class="text-sm">🤖</span>
        <span class="text-[10.5px] font-extrabold tracking-wide">AI Assistant</span>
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
      return `<div class="text-left"><span class="inline-block bg-slate-800/95 border border-slate-700 text-slate-100 px-2.5 py-1.5 rounded-md max-w-[90%] leading-relaxed">${m.text}</span></div>`;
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

  window.runQuickAstPrompt = function (txt) {
    const inp = document.getElementById('qmapsAstInput');
    if (inp) inp.value = txt;
    window.sendQmapsAssistantCommand();
  };

  window.sendQmapsAssistantCommand = async function () {
    const inp = document.getElementById('qmapsAstInput');
    const sendBtn = document.getElementById('qmapsAstSendBtn');
    if (!inp || astState.isBusy) return;
    const text = inp.value.trim();
    if (!text) return;
    inp.value = '';

    astState.messages.push({ sender: 'user', text });
    renderAssistantMessages();

    astState.isBusy = true;
    if (sendBtn) sendBtn.disabled = true;

    try {
      // 1. Cek perintah cepat langsung (instan 0ms)
      let parsed = parseLocalFastCommand(text);

      // 2. Jika kalimat kompleks / tanya jawab umum, gunakan Gemini 2.5 Flash
      if (!parsed) {
        parsed = await interpretWithGeminiProxy(text);
      }

      let replyText = '';
      if (parsed && parsed.action && parsed.action !== 'NONE') {
        const execMsg = await executePortalAction(parsed.action, parsed.params || {});
        replyText = parsed.reply || execMsg || 'Perintah berhasil dijalankan.';
      } else if (parsed && parsed.reply) {
        replyText = parsed.reply;
      } else {
        replyText = 'Perintah diterima. Silakan sebutkan modul tujuan (misal: Summary Report DB, Live Map, Dep Stock, CCTV, atau Workforce Live Sim).';
      }

      astState.messages.push({ sender: 'bot', text: `✅ ${replyText}` });
      renderAssistantMessages();
      speakAssistantText(replyText);
    } catch (err) {
      astState.messages.push({ sender: 'bot', text: `⚠️ Gagal mengeksekusi perintah: ${err.message}` });
      renderAssistantMessages();
    } finally {
      astState.isBusy = false;
      if (sendBtn) sendBtn.disabled = false;
    }
  };

  // Otomatis pasang widget saat dashboard sudah tampil
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectQmapsAssistantWidget);
  } else {
    injectQmapsAssistantWidget();
  }
})();
