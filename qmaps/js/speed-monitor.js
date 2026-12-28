// =========================================================================
// QMAPS MASTER STUDIO: SPEED MONITOR (CLOUDFLARE vs GITHUB + HIGH/MID/LOW)
// File: qmaps/js/speed-monitor.js
// =========================================================================
(function () {
  window.__QMAPS_SPEED_MONITOR_LOADED__ = true;
  const MAX_HISTORY = 12, state = { isTesting: false, autoTimer: null, history: [], logs: [] };
  let activeContentPane = null, globalNavBound = false;
  const SERIES = [
    { key: 'cfWorker', label: 'Cloudflare Worker', short: 'Worker', sub: '/api/org-structure', color: '#0284C7', card: 'border-t-sky-600 text-sky-700' },
    { key: 'cfD1',     label: 'Cloudflare D1',     short: 'D1',     sub: '/api/sales_detail?limit=1', color: '#16A34A', card: 'border-t-emerald-600 text-emerald-700' },
    { key: 'cfR2',     label: 'Cloudflare R2',     short: 'R2',     sub: '/api/sales_detail/archives', color: '#D97706', card: 'border-t-amber-500 text-amber-700' },
    { key: 'github',   label: 'GitHub',            short: 'GitHub', sub: 'Configurable URL', color: '#7C3AED', card: 'border-t-violet-600 text-violet-700' }
  ];

  const getTier = (ms, ok = true) => !ok
    ? { label: 'ERR', cls: 'bg-rose-100 text-rose-700 border border-rose-300' }
    : ms <= 250 ? { label: 'HIGH', cls: 'bg-emerald-100 text-emerald-700 border border-emerald-300' }
    : ms <= 700 ? { label: 'MID',  cls: 'bg-amber-100 text-amber-700 border border-amber-300' }
    : { label: 'LOW', cls: 'bg-rose-100 text-rose-700 border border-rose-300' };

  function getTargets() {
    const gh = (document.getElementById('qmSpdGithubUrl')?.value || '').trim() || 'https://api.github.com/zen', t = Date.now();
    return [
      { ...SERIES[0], url: `/api/org-structure?_t=${t}` },
      { ...SERIES[1], url: `/api/sales_detail?limit=1&offset=0&_t=${t}` },
      { ...SERIES[2], url: `/api/sales_detail/archives?_t=${t}` },
      { ...SERIES[3], url: `${gh}${gh.includes('?') ? '&' : '?'}_t=${t}` }
    ];
  }

  function buildSpeedMarkup() {
    return `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-2">
          <span class="text-[12px] font-extrabold text-[#1E3A5F]">⚡ Speed Monitor — Cloudflare & GitHub</span>
          <span id="qmSpdBadge" class="px-2 py-0.5 text-[9.5px] font-bold rounded-xs bg-slate-200 text-slate-600">IDLE</span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <input id="qmSpdGithubUrl" type="text" value="https://api.github.com/zen" placeholder="URL GitHub / raw / API..." class="px-2 py-1 w-60 text-[10.5px] bg-white border border-slate-300 rounded-xs focus:outline-none focus:border-[#0284C7]" />
          <button type="button" id="qmSpdRunBtn" onclick="window.runQmapsSpeedTest()" class="px-3 py-1 bg-[#1E3A5F] hover:bg-[#2B547E] text-white text-[10.5px] font-bold rounded-xs cursor-pointer">▶ Test Speed</button>
          <button type="button" id="qmSpdAutoBtn" onclick="window.toggleQmapsSpeedAuto()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10.5px] font-bold rounded-xs cursor-pointer">Auto 10s: ${state.autoTimer ? 'ON' : 'OFF'}</button>
          <button type="button" onclick="window.clearQmapsSpeedHistory()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 text-[10.5px] font-bold rounded-xs cursor-pointer">Reset</button>
        </div>
      </div>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
        ${SERIES.map(c => `<div class="bg-white border border-slate-300 border-t-4 ${c.card} rounded-xs p-2.5 shadow-2xs">
          <div class="flex items-center justify-between gap-1"><span class="text-[10.5px] font-bold text-slate-600 truncate">${c.label}</span><span id="qmSpdStatus_${c.key}" class="text-[9.5px] font-mono font-bold text-slate-400 shrink-0">-</span></div>
          <div class="mt-1 flex items-center justify-between gap-2">
            <div class="flex items-baseline gap-1"><span id="qmSpdMs_${c.key}" class="text-xl font-black font-mono">--</span><span class="text-[10px] text-slate-500 font-semibold">ms</span></div>
            <span id="qmSpdTier_${c.key}" class="px-1.5 py-0.5 text-[9px] font-extrabold rounded-xs bg-slate-100 text-slate-400 border border-slate-200 tracking-wide">--</span>
          </div>
          <div class="mt-0.5 flex items-center justify-between text-[9.5px] text-slate-500 font-mono"><span class="truncate" title="${c.sub}">${c.sub}</span><span id="qmSpdAvg_${c.key}" class="shrink-0">avg: --</span></div>
        </div>`).join('')}
      </div>
      <div class="flex flex-wrap items-center gap-3 px-2 py-1 bg-white border border-slate-200 rounded-xs text-[9.5px] font-bold text-slate-600 shrink-0">
        <span class="text-[#1E3A5F]">Indikator:</span>
        <span class="flex items-center gap-1"><span class="px-1.5 py-0.2 rounded-xs bg-emerald-100 text-emerald-700 border border-emerald-300">HIGH</span> ≤ 250 ms</span>
        <span class="flex items-center gap-1"><span class="px-1.5 py-0.2 rounded-xs bg-amber-100 text-amber-700 border border-amber-300">MID</span> 251 – 700 ms</span>
        <span class="flex items-center gap-1"><span class="px-1.5 py-0.2 rounded-xs bg-rose-100 text-rose-700 border border-rose-300">LOW</span> &gt; 700 ms</span>
      </div>
      <div class="bg-white border border-slate-300 rounded-xs p-3 shadow-2xs flex flex-col gap-2 shrink-0">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-[11px] font-extrabold text-[#1E3A5F]">Grafik Latensi Response Time (ms) — 12 Pengujian Terakhir</span>
          <div class="flex flex-wrap items-center gap-3 text-[10px] font-bold">${SERIES.map(s => `<span class="flex items-center gap-1"><i class="inline-block w-3 h-1 rounded" style="background:${s.color}"></i>${s.short}</span>`).join('')}</div>
        </div>
        <div class="w-full h-64 relative"><canvas id="qmSpdCanvas" class="w-full h-full block"></canvas></div>
      </div>
      <div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs shrink-0">
        <div class="px-2.5 py-1.5 bg-[#EDF2F7] border-b border-slate-300 text-[10.5px] font-extrabold text-[#1E3A5F]">Riwayat Pengukuran</div>
        <div class="max-h-56 overflow-y-auto"><table class="w-full border-collapse text-[10px]">
          <thead class="sticky top-0 bg-[#D9E2EC] text-[#1E3A5F] font-bold border-b border-slate-300"><tr>
            <th class="px-2 py-1 text-left">Waktu</th><th class="px-2 py-1 text-left">Layanan</th><th class="px-2 py-1 text-center">HTTP</th>
            <th class="px-2 py-1 text-right">Latensi (ms)</th><th class="px-2 py-1 text-center">Speed</th><th class="px-2 py-1 text-right">Ukuran</th><th class="px-2 py-1 text-left">Status</th>
          </tr></thead>
          <tbody id="qmSpdLogBody" class="divide-y divide-slate-200 font-mono"><tr><td colspan="7" class="py-6 text-center text-slate-400 font-sans">Klik <b>▶ Test Speed</b> untuk memulai pengukuran.</td></tr></tbody>
        </table></div>
      </div>`;
  }

  function findStudioLayout() {
    const btn = document.getElementById('btnSpeedMonitorStudio');
    if (!btn) return null;
    let node = btn;
    while (node && node !== document.body && node.tagName !== 'MAIN') {
      const parent = node.parentElement;
      if (!parent || parent === document.body) break;
      const ps = window.getComputedStyle(parent);
      const isRow = (ps.display === 'flex' && !ps.flexDirection.startsWith('column')) || ps.display === 'grid';
      if (isRow && parent.children.length >= 2) {
        const nodeW = node.getBoundingClientRect().width;
        const sibling = Array.from(parent.children).find(
          ch => ch !== node && ch.tagName !== 'SCRIPT' && ch.tagName !== 'HEADER' && ch.getBoundingClientRect().width > 250
        );
        if (nodeW >= 100 && nodeW <= 340 && sibling) return { sidebar: node, contentPane: sibling };
      }
      node = parent;
    }
    return null;
  }

  function setSpeedBtnActive(active) {
    const b = document.getElementById('btnSpeedMonitorStudio'); if (!b) return;
    b.className = active
      ? 'w-full px-3 py-2 rounded-lg text-left text-[12px] font-bold bg-sky-50 text-sky-700 flex items-center gap-2.5 cursor-pointer transition'
      : 'w-full px-3 py-2 rounded-lg text-left text-[12px] font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-700 flex items-center gap-2.5 cursor-pointer transition';
  }

  function restoreStudioContentPane(pane) {
    const target = pane || activeContentPane;
    document.getElementById('tab-studio-speed')?.remove();
    document.getElementById('qmsSpeedPane')?.remove();
    document.querySelectorAll('[data-qms-spd-hidden]').forEach(ch => {
      ch.style.display = ch.getAttribute('data-qms-spd-prev-display') || '';
      ch.removeAttribute('data-qms-spd-hidden'); ch.removeAttribute('data-qms-spd-prev-display');
    });
    if (target) target.style.display = target.getAttribute('data-qms-spd-prev-display') || target.style.display;
    setSpeedBtnActive(false);
    activeContentPane = null;
  }

  function bindGlobalNavRestore() {
    if (globalNavBound) return;
    globalNavBound = true;
    document.addEventListener('click', e => {
      if (!document.getElementById('qmsSpeedPane')) return;
      const btn = e.target.closest('button, a');
      if (!btn || btn.id === 'btnSpeedMonitorStudio' || btn.id === 'btnSdvDownloadStudio') return;
      if (btn.closest('#qmsSpeedPane')) return;
      const layout = findStudioLayout();
      if (layout && layout.sidebar.contains(btn)) restoreStudioContentPane(layout.contentPane);
    }, true);
  }

  async function pingEndpoint(t) {
    const s = performance.now();
    try {
      const r = await fetch(t.url, { cache: 'no-store' }), txt = await r.text(), ms = Math.round(performance.now() - s);
      return { ...t, ok: r.ok, status: r.status, ms, size: `${(new Blob([txt]).size / 1024).toFixed(1)} KB`, note: r.ok ? 'OK' : `HTTP ${r.status}` };
    } catch (e) { return { ...t, ok: false, status: 'ERR', ms: Math.round(performance.now() - s), size: '-', note: e.message || 'Failed' }; }
  }

  function updateCards(results) {
    results.forEach(r => {
      const msEl = document.getElementById(`qmSpdMs_${r.key}`), stEl = document.getElementById(`qmSpdStatus_${r.key}`),
            trEl = document.getElementById(`qmSpdTier_${r.key}`), avEl = document.getElementById(`qmSpdAvg_${r.key}`), tier = getTier(r.ms, r.ok);
      if (msEl) msEl.textContent = r.ms;
      if (stEl) { stEl.textContent = r.ok ? `HTTP ${r.status}` : r.note; stEl.className = `text-[9.5px] font-mono font-bold shrink-0 ${r.ok ? 'text-emerald-600' : 'text-rose-600'}`; }
      if (trEl) { trEl.textContent = tier.label; trEl.className = `px-1.5 py-0.5 text-[9px] font-extrabold rounded-xs tracking-wide ${tier.cls}`; }
      const vals = state.history.map(h => h[r.key]).filter(v => typeof v === 'number');
      if (avEl && vals.length) avEl.textContent = `avg: ${Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)}ms`;
    });
  }

  function renderLogs() {
    const tb = document.getElementById('qmSpdLogBody'); if (!tb) return;
    tb.innerHTML = state.logs.length ? state.logs.slice(0, 40).map((l, i) => {
      const t = getTier(l.ms, l.ok);
      return `<tr class="${i % 2 ? 'bg-slate-50' : 'bg-white'}">
        <td class="px-2 py-1 text-slate-600">${l.time}</td><td class="px-2 py-1 font-sans font-bold text-slate-800">${l.label}</td>
        <td class="px-2 py-1 text-center font-bold ${l.ok ? 'text-emerald-700' : 'text-rose-600'}">${l.status}</td>
        <td class="px-2 py-1 text-right font-bold ${l.ms > 700 ? 'text-rose-600' : l.ms > 250 ? 'text-amber-600' : 'text-emerald-700'}">${l.ms} ms</td>
        <td class="px-2 py-1 text-center font-sans"><span class="px-1.5 py-0.5 text-[8.5px] font-extrabold rounded-xs ${t.cls}">${t.label}</span></td>
        <td class="px-2 py-1 text-right text-slate-600">${l.size}</td><td class="px-2 py-1 text-slate-500 font-sans truncate max-w-[180px]" title="${l.note}">${l.note}</td></tr>`;
    }).join('') : `<tr><td colspan="7" class="py-6 text-center text-slate-400 font-sans">Klik <b>▶ Test Speed</b> untuk memulai pengukuran.</td></tr>`;
  }

  function drawChart() {
    const cv = document.getElementById('qmSpdCanvas'); if (!cv) return;
    const rect = cv.parentElement.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const W = Math.max(300, rect.width || 600), H = Math.max(180, rect.height || 240);
    cv.width = W * dpr; cv.height = H * dpr; const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr); ctx.clearRect(0, 0, W, H);
    const pad = { t: 16, r: 20, b: 28, l: 48 }, cw = W - pad.l - pad.r, ch = H - pad.t - pad.b;
    const all = state.history.flatMap(h => SERIES.map(s => h[s.key])).filter(v => v != null);
    const maxV = Math.max(200, Math.ceil((Math.max(0, ...all) * 1.15) / 100) * 100);
    ctx.strokeStyle = '#E2E8F0'; ctx.fillStyle = '#64748B'; ctx.font = '10px monospace'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (let i = 0; i <= 4; i++) {
      const y = pad.t + (ch / 4) * i; ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
      ctx.fillText(Math.round((maxV / 4) * (4 - i)), pad.l - 8, y);
    }
    if (!state.history.length) { ctx.fillStyle = '#94A3B8'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Belum ada data — klik ▶ Test Speed', pad.l + cw / 2, pad.t + ch / 2); return; }
    const n = state.history.length, xP = i => n === 1 ? pad.l + cw / 2 : pad.l + (cw / (n - 1)) * i, yP = v => pad.t + ch - (Math.min(maxV, v) / maxV) * ch;
    ctx.fillStyle = '#64748B'; ctx.font = '9.5px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    state.history.forEach((h, i) => ctx.fillText(h.ts, xP(i), pad.t + ch + 8));
    SERIES.forEach(s => {
      ctx.strokeStyle = ctx.fillStyle = s.color; ctx.lineWidth = 2; ctx.beginPath();
      state.history.forEach((h, i) => { const x = xP(i), y = yP(h[s.key] ?? 0); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
      state.history.forEach((h, i) => { ctx.beginPath(); ctx.arc(xP(i), yP(h[s.key] ?? 0), 3, 0, Math.PI * 2); ctx.fill(); });
    });
  }

  window.runQmapsSpeedTest = async function () {
    if (state.isTesting) return; state.isTesting = true;
    const badge = document.getElementById('qmSpdBadge'), btn = document.getElementById('qmSpdRunBtn');
    if (badge) { badge.textContent = 'TESTING...'; badge.className = 'px-2 py-0.5 text-[9.5px] font-bold rounded-xs bg-sky-100 text-sky-700'; }
    if (btn) btn.disabled = true;
    try {
      const res = await Promise.all(getTargets().map(pingEndpoint)), ts = new Date().toLocaleTimeString('id-ID', { hour12: false }), pt = { ts, oks: {} };
      res.forEach(r => { pt[r.key] = r.ms; pt.oks[r.key] = r.ok; state.logs.unshift({ time: ts, ...r }); });
      state.history.push(pt); if (state.history.length > MAX_HISTORY) state.history.shift();
      updateCards(res); renderLogs(); drawChart();
      if (badge) { badge.textContent = `UPDATED ${ts}`; badge.className = 'px-2 py-0.5 text-[9.5px] font-bold rounded-xs bg-emerald-100 text-emerald-700'; }
    } finally { state.isTesting = false; if (btn) btn.disabled = false; }
  };

  window.toggleQmapsSpeedAuto = function () {
    const btn = document.getElementById('qmSpdAutoBtn');
    if (state.autoTimer) { clearInterval(state.autoTimer); state.autoTimer = null; if (btn) btn.textContent = 'Auto 10s: OFF'; }
    else { window.runQmapsSpeedTest(); state.autoTimer = setInterval(window.runQmapsSpeedTest, 10000); if (btn) btn.textContent = 'Auto 10s: ON'; }
  };

  window.clearQmapsSpeedHistory = function () {
    state.history = []; state.logs = [];
    SERIES.forEach(s => {
      const ms = document.getElementById(`qmSpdMs_${s.key}`), st = document.getElementById(`qmSpdStatus_${s.key}`),
            tr = document.getElementById(`qmSpdTier_${s.key}`), av = document.getElementById(`qmSpdAvg_${s.key}`);
      if (ms) ms.textContent = '--'; if (av) av.textContent = 'avg: --';
      if (st) { st.textContent = '-'; st.className = 'text-[9.5px] font-mono font-bold text-slate-400 shrink-0'; }
      if (tr) { tr.textContent = '--'; tr.className = 'px-1.5 py-0.5 text-[9px] font-extrabold rounded-xs bg-slate-100 text-slate-400 border border-slate-200 tracking-wide'; }
    });
    renderLogs(); drawChart();
  };

  window.openStudioSpeedView = function () {
    const layout = findStudioLayout(); if (!layout) return console.warn('[SpeedMonitor] Panel kanan Master Studio tidak ditemukan.');
    const { contentPane } = layout;
    restoreStudioContentPane(contentPane);
    activeContentPane = contentPane;
    Array.from(contentPane.children).forEach(ch => {
      ch.setAttribute('data-qms-spd-prev-display', ch.style.display || '');
      ch.setAttribute('data-qms-spd-hidden', '1'); ch.style.display = 'none';
    });
    const pane = document.createElement('div');
    pane.id = 'qmsSpeedPane'; pane.className = 'w-full h-full flex flex-col gap-2.5 p-3 overflow-y-auto bg-[#F8FAFC] text-slate-800 relative z-0';
    pane.innerHTML = buildSpeedMarkup(); contentPane.appendChild(pane);
    setSpeedBtnActive(true);
    bindGlobalNavRestore();
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = '[MASTER STUDIO] System > Speed Monitor';
    renderLogs();
    if (state.history.length) {
      const l = state.history.at(-1);
      updateCards(SERIES.map(s => ({ key: s.key, ok: l.oks?.[s.key] !== false, status: l.oks?.[s.key] !== false ? 200 : 'ERR', ms: l[s.key], note: l.oks?.[s.key] !== false ? 'OK' : 'ERR' })));
    }
    setTimeout(drawChart, 50);
  };

  window.addEventListener('resize', () => { const p = document.getElementById('qmsSpeedPane'); if (p && !p.classList.contains('hidden')) drawChart(); });
})();