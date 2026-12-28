// =========================================================================
// QMAPS MASTER STUDIO: SPEED MONITOR (CLOUDFLARE D1/R2/WORKER vs GITHUB)
// File: qmaps/js/speed-monitor.js
// =========================================================================
(function () {
  window.__QMAPS_SPEED_MONITOR_LOADED__ = true;

  const MAX_HISTORY = 12;
  const speedState = {
    isTesting: false,
    autoTimer: null,
    history: [], // [{ ts, cfWorker, cfD1, cfR2, github }]
    logs: []
  };

  function getTargets() {
    const ghUrl = (document.getElementById('qmSpdGithubUrl')?.value || '').trim()
      || 'https://api.github.com/zen';
    return [
      { key: 'cfWorker', label: 'Cloudflare Worker', color: '#0284C7', url: `/api/org-structure?_t=${Date.now()}` },
      { key: 'cfD1',     label: 'Cloudflare D1',     color: '#16A34A', url: `/api/sales_detail?limit=1&offset=0&_t=${Date.now()}` },
      { key: 'cfR2',     label: 'Cloudflare R2',     color: '#D97706', url: `/api/sales_detail/archives?_t=${Date.now()}` },
      { key: 'github',   label: 'GitHub',            color: '#7C3AED', url: `${ghUrl}${ghUrl.includes('?') ? '&' : '?'}_t=${Date.now()}` }
    ];
  }

  function buildSpeedMarkup() {
    return `
      <!-- Header -->
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="text-[12px] font-extrabold text-[#1E3A5F]">⚡ Speed Monitor — Cloudflare & GitHub</span>
          <span id="qmSpdBadge" class="px-2 py-0.5 text-[9.5px] font-bold rounded-xs bg-slate-200 text-slate-600">IDLE</span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <input id="qmSpdGithubUrl" type="text" value="https://api.github.com/zen"
            placeholder="URL GitHub / raw / API..."
            class="px-2 py-1 w-60 text-[10.5px] bg-white border border-slate-300 rounded-xs focus:outline-none focus:border-[#0284C7]" />
          <button type="button" id="qmSpdRunBtn" onclick="window.runQmapsSpeedTest()"
            class="px-3 py-1 bg-[#1E3A5F] hover:bg-[#2B547E] text-white text-[10.5px] font-bold rounded-xs cursor-pointer">
            ▶ Test Speed
          </button>
          <button type="button" id="qmSpdAutoBtn" onclick="window.toggleQmapsSpeedAuto()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10.5px] font-bold rounded-xs cursor-pointer">
            Auto 10s: ${speedState.autoTimer ? 'ON' : 'OFF'}
          </button>
          <button type="button" onclick="window.clearQmapsSpeedHistory()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 text-[10.5px] font-bold rounded-xs cursor-pointer">
            Reset
          </button>
        </div>
      </div>

      <!-- Summary Cards -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-2">
        ${[
          { key: 'cfWorker', title: 'Cloudflare Worker', sub: '/api/org-structure', color: 'border-t-sky-600 text-sky-700' },
          { key: 'cfD1',     title: 'Cloudflare D1',     sub: '/api/sales_detail?limit=1', color: 'border-t-emerald-600 text-emerald-700' },
          { key: 'cfR2',     title: 'Cloudflare R2',     sub: '/api/sales_detail/archives', color: 'border-t-amber-500 text-amber-700' },
          { key: 'github',   title: 'GitHub',            sub: 'Configurable URL', color: 'border-t-violet-600 text-violet-700' }
        ].map(c => `
          <div class="bg-white border border-slate-300 border-t-4 ${c.color} rounded-xs p-2.5 shadow-2xs">
            <div class="flex items-center justify-between">
              <span class="text-[10.5px] font-bold text-slate-600">${c.title}</span>
              <span id="qmSpdStatus_${c.key}" class="text-[9.5px] font-mono font-bold text-slate-400">-</span>
            </div>
            <div class="mt-1 flex items-baseline gap-1">
              <span id="qmSpdMs_${c.key}" class="text-xl font-black font-mono">--</span>
              <span class="text-[10px] text-slate-500 font-semibold">ms</span>
            </div>
            <div class="mt-0.5 flex items-center justify-between text-[9.5px] text-slate-500 font-mono">
              <span class="truncate" title="${c.sub}">${c.sub}</span>
              <span id="qmSpdAvg_${c.key}">avg: --</span>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- Chart Card -->
      <div class="bg-white border border-slate-300 rounded-xs p-3 shadow-2xs flex flex-col gap-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-[11px] font-extrabold text-[#1E3A5F]">Grafik Latensi Response Time (ms) — 12 Pengujian Terakhir</span>
          <div class="flex flex-wrap items-center gap-3 text-[10px] font-bold">
            <span class="flex items-center gap-1"><i class="inline-block w-3 h-1 bg-[#0284C7] rounded"></i>Worker</span>
            <span class="flex items-center gap-1"><i class="inline-block w-3 h-1 bg-[#16A34A] rounded"></i>D1</span>
            <span class="flex items-center gap-1"><i class="inline-block w-3 h-1 bg-[#D97706] rounded"></i>R2</span>
            <span class="flex items-center gap-1"><i class="inline-block w-3 h-1 bg-[#7C3AED] rounded"></i>GitHub</span>
          </div>
        </div>
        <div class="w-full h-64 relative">
          <canvas id="qmSpdCanvas" class="w-full h-full block"></canvas>
        </div>
      </div>

      <!-- Detail Log Table -->
      <div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs">
        <div class="px-2.5 py-1.5 bg-[#EDF2F7] border-b border-slate-300 text-[10.5px] font-extrabold text-[#1E3A5F]">
          Riwayat Pengukuran
        </div>
        <div class="max-h-56 overflow-y-auto">
          <table class="w-full border-collapse text-[10px]">
            <thead class="sticky top-0 bg-[#D9E2EC] text-[#1E3A5F] font-bold border-b border-slate-300">
              <tr>
                <th class="px-2 py-1 text-left">Waktu</th>
                <th class="px-2 py-1 text-left">Layanan</th>
                <th class="px-2 py-1 text-center">HTTP</th>
                <th class="px-2 py-1 text-right">Latensi (ms)</th>
                <th class="px-2 py-1 text-right">Ukuran</th>
                <th class="px-2 py-1 text-left">Status</th>
              </tr>
            </thead>
            <tbody id="qmSpdLogBody" class="divide-y divide-slate-200 font-mono">
              <tr><td colspan="6" class="py-6 text-center text-slate-400 font-sans">Klik <b>▶ Test Speed</b> untuk memulai pengukuran.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // Cari panel konten kanan di dalam Q-MAPS Master Studio (sebelah sidebar)
  function findStudioContentPane() {
    const spdBtn = document.getElementById('btnSpeedMonitorStudio');
    if (spdBtn) {
      let node = spdBtn.parentElement;
      while (node && node !== document.body) {
        const parent = node.parentElement;
        if (parent && parent.children.length >= 2) {
          const sibling = Array.from(parent.children).find(ch => ch !== node && ch.tagName !== 'SCRIPT');
          if (sibling && (sibling.clientWidth > 250 || sibling.className.includes('flex-1'))) {
            return { sidebar: node, contentPane: sibling };
          }
        }
        node = parent;
      }
    }
    return null;
  }

  async function pingEndpoint(target) {
    const start = performance.now();
    try {
      const res = await fetch(target.url, { cache: 'no-store', method: 'GET' });
      const text = await res.text();
      const ms = Math.round(performance.now() - start);
      const kb = (new Blob([text]).size / 1024).toFixed(1) + ' KB';
      return { ...target, ok: res.ok, status: res.status, ms, size: kb, note: res.ok ? 'OK' : `HTTP ${res.status}` };
    } catch (err) {
      const ms = Math.round(performance.now() - start);
      return { ...target, ok: false, status: 'ERR', ms, size: '-', note: err.message || 'Failed' };
    }
  }

  function updateCards(results) {
    results.forEach(r => {
      const msEl = document.getElementById(`qmSpdMs_${r.key}`);
      const stEl = document.getElementById(`qmSpdStatus_${r.key}`);
      const avgEl = document.getElementById(`qmSpdAvg_${r.key}`);
      if (msEl) msEl.textContent = r.ms;
      if (stEl) {
        stEl.textContent = r.ok ? `HTTP ${r.status}` : r.note;
        stEl.className = `text-[9.5px] font-mono font-bold ${r.ok ? 'text-emerald-600' : 'text-rose-600'}`;
      }
      const vals = speedState.history.map(h => h[r.key]).filter(v => typeof v === 'number');
      if (avgEl && vals.length) {
        avgEl.textContent = `avg: ${Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)}ms`;
      }
    });
  }

  function renderLogs() {
    const tb = document.getElementById('qmSpdLogBody');
    if (!tb) return;
    if (!speedState.logs.length) {
      tb.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-slate-400 font-sans">Klik <b>▶ Test Speed</b> untuk memulai pengukuran.</td></tr>`;
      return;
    }
    tb.innerHTML = speedState.logs.slice(0, 40).map((l, i) => `
      <tr class="${i % 2 ? 'bg-slate-50' : 'bg-white'}">
        <td class="px-2 py-1 text-slate-600">${l.time}</td>
        <td class="px-2 py-1 font-sans font-bold text-slate-800">${l.label}</td>
        <td class="px-2 py-1 text-center ${l.ok ? 'text-emerald-700 font-bold' : 'text-rose-600 font-bold'}">${l.status}</td>
        <td class="px-2 py-1 text-right font-bold ${l.ms > 1000 ? 'text-rose-600' : l.ms > 400 ? 'text-amber-600' : 'text-emerald-700'}">${l.ms} ms</td>
        <td class="px-2 py-1 text-right text-slate-600">${l.size}</td>
        <td class="px-2 py-1 text-slate-500 font-sans truncate max-w-[180px]" title="${l.note}">${l.note}</td>
      </tr>
    `).join('');
  }

  function drawChart() {
    const canvas = document.getElementById('qmSpdCanvas');
    if (!canvas) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const W = Math.max(300, rect.width || 600);
    const H = Math.max(180, rect.height || 240);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    const pad = { top: 16, right: 20, bottom: 28, left: 48 };
    const cw = W - pad.left - pad.right;
    const ch = H - pad.top - pad.bottom;

    const allVals = speedState.history.flatMap(h => [h.cfWorker, h.cfD1, h.cfR2, h.github]).filter(v => v != null);
    const maxVal = Math.max(200, Math.ceil((Math.max(0, ...allVals) * 1.15) / 100) * 100);

    ctx.strokeStyle = '#E2E8F0';
    ctx.fillStyle = '#64748B';
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      const val = Math.round((maxVal / steps) * (steps - i));
      const y = pad.top + (ch / steps) * i;
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(W - pad.right, y); ctx.stroke();
      ctx.fillText(`${val}`, pad.left - 8, y);
    }

    if (!speedState.history.length) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Belum ada data — klik ▶ Test Speed', pad.left + cw / 2, pad.top + ch / 2);
      return;
    }

    const n = speedState.history.length;
    const xPos = idx => n === 1 ? pad.left + cw / 2 : pad.left + (cw / (n - 1)) * idx;
    const yPos = val => pad.top + ch - (Math.min(maxVal, val) / maxVal) * ch;

    ctx.fillStyle = '#64748B';
    ctx.font = '9.5px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    speedState.history.forEach((h, i) => ctx.fillText(h.ts, xPos(i), pad.top + ch + 8));

    [
      { key: 'cfWorker', color: '#0284C7' },
      { key: 'cfD1',     color: '#16A34A' },
      { key: 'cfR2',     color: '#D97706' },
      { key: 'github',   color: '#7C3AED' }
    ].forEach(s => {
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      speedState.history.forEach((h, i) => {
        const x = xPos(i), y = yPos(h[s.key] ?? 0);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      speedState.history.forEach((h, i) => {
        const x = xPos(i), y = yPos(h[s.key] ?? 0);
        ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
      });
    });
  }

  window.runQmapsSpeedTest = async function () {
    if (speedState.isTesting) return;
    speedState.isTesting = true;
    const badge = document.getElementById('qmSpdBadge');
    const btn = document.getElementById('qmSpdRunBtn');
    if (badge) { badge.textContent = 'TESTING...'; badge.className = 'px-2 py-0.5 text-[9.5px] font-bold rounded-xs bg-sky-100 text-sky-700'; }
    if (btn) btn.disabled = true;

    try {
      const results = await Promise.all(getTargets().map(pingEndpoint));
      const ts = new Date().toLocaleTimeString('id-ID', { hour12: false });
      const point = { ts };
      results.forEach(r => {
        point[r.key] = r.ms;
        speedState.logs.unshift({ time: ts, label: r.label, status: r.status, ms: r.ms, size: r.size, note: r.note, ok: r.ok });
      });
      speedState.history.push(point);
      if (speedState.history.length > MAX_HISTORY) speedState.history.shift();
      updateCards(results);
      renderLogs();
      drawChart();
      if (badge) { badge.textContent = `UPDATED ${ts}`; badge.className = 'px-2 py-0.5 text-[9.5px] font-bold rounded-xs bg-emerald-100 text-emerald-700'; }
    } finally {
      speedState.isTesting = false;
      if (btn) btn.disabled = false;
    }
  };

  window.toggleQmapsSpeedAuto = function () {
    const btn = document.getElementById('qmSpdAutoBtn');
    if (speedState.autoTimer) {
      clearInterval(speedState.autoTimer);
      speedState.autoTimer = null;
      if (btn) btn.textContent = 'Auto 10s: OFF';
    } else {
      window.runQmapsSpeedTest();
      speedState.autoTimer = setInterval(window.runQmapsSpeedTest, 10000);
      if (btn) btn.textContent = 'Auto 10s: ON';
    }
  };

  window.clearQmapsSpeedHistory = function () {
    speedState.history = [];
    speedState.logs = [];
    ['cfWorker', 'cfD1', 'cfR2', 'github'].forEach(k => {
      const ms = document.getElementById(`qmSpdMs_${k}`);
      const st = document.getElementById(`qmSpdStatus_${k}`);
      const av = document.getElementById(`qmSpdAvg_${k}`);
      if (ms) ms.textContent = '--';
      if (st) { st.textContent = '-'; st.className = 'text-[9.5px] font-mono font-bold text-slate-400'; }
      if (av) av.textContent = 'avg: --';
    });
    renderLogs();
    drawChart();
  };

  window.openStudioSpeedView = function () {
    const layout = findStudioContentPane();
    if (layout) {
      const { sidebar, contentPane } = layout;

      // Render Speed langsung di dalam panel kanan Master Studio (sidebar tetap tampil)
      contentPane.innerHTML = `<div id="qmsSpeedPane" class="w-full h-full flex flex-col gap-2.5 p-3 overflow-y-auto bg-[#F8FAFC] text-slate-800">${buildSpeedMarkup()}</div>`;

      // Beri highlight aktif pada tombol Speed di sidebar
      sidebar.querySelectorAll('button').forEach(b => {
        if (b.id === 'btnSpeedMonitorStudio') {
          b.className = 'w-full px-3 py-2 rounded-lg text-left text-[12px] font-bold bg-sky-50 text-sky-700 flex items-center gap-2.5 cursor-pointer transition';
        } else {
          b.classList.remove('bg-sky-50', 'bg-blue-50', 'text-sky-700', 'text-blue-700', 'text-blue-600', 'font-bold');
        }
      });
    }

    const bc = document.getElementById('gnisBreadcrumbTitle');
    if (bc) bc.textContent = '[MASTER STUDIO] System > Speed Monitor';

    renderLogs();
    if (speedState.history.length) {
      const latest = speedState.history.at(-1);
      updateCards([
        { key: 'cfWorker', ok: true, status: 200, ms: latest.cfWorker },
        { key: 'cfD1',     ok: true, status: 200, ms: latest.cfD1 },
        { key: 'cfR2',     ok: true, status: 200, ms: latest.cfR2 },
        { key: 'github',   ok: true, status: 200, ms: latest.github }
      ]);
    }
    setTimeout(drawChart, 50);
  };

  window.addEventListener('resize', () => {
    if (document.getElementById('qmsSpeedPane')) drawChart();
  });
})();