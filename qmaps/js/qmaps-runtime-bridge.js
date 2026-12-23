// =========================================================================
// QMAPS RUNTIME BRIDGE — SINKRONISASI DATA & UX DARI CLOUDFLARE D1
// File: qmaps/js/qmaps-runtime-bridge.js
// =========================================================================
(function () {
  const STATE_KEY = 'qmaps_studio_state_v4';
  const API_URL = '/api/studio-config';

  function getStudioCfg() {
    try { return JSON.parse(localStorage.getItem(STATE_KEY) || 'null'); }
    catch (_) { return null; }
  }

  function syncThemeSwitchUi(isDark) {
    const icon = document.getElementById('quickThemeIcon');
    const label = document.getElementById('quickThemeLabel');
    const thumb = document.getElementById('quickThemeThumb');
    if (icon) icon.textContent = isDark ? '🌙' : '☀️';
    if (label) label.textContent = isDark ? 'Dark' : 'Light';
    if (thumb) {
      thumb.classList.toggle('translate-x-3', isDark);
      thumb.classList.toggle('translate-x-0.5', !isDark);
    }
  }

  function applyUxGlobal(cfg) {
    if (!cfg) return;
    const b = cfg.uxBrand || {};
    const o = cfg.uxOptions || {};
    const primary = b.primaryColor || '#1a73e8';
    const isDark = b.theme === 'dark';

    if (typeof window.setAppThemeMode === 'function') {
      window.setAppThemeMode(isDark ? 'dark' : 'light');
    } else {
      document.body.classList.toggle('qmaps-dark', isDark);
    }
    syncThemeSwitchUi(isDark);

    let styleEl = document.getElementById('qmsGlobalRuntimeStyle');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'qmsGlobalRuntimeStyle';
      document.head.appendChild(styleEl);
    }

    const fontFamily = o.fontStyle ? `"${o.fontStyle}", system-ui, sans-serif` : 'inherit';
    const fontSize = o.textSize ? `${o.textSize}px` : '';

    styleEl.textContent = `
      :root { --qms-primary: ${primary}; }

      /* Primary Color untuk navigasi portal */
      #appShell .gnis-menubar,
      #appShell #bottomStatusBar,
      #appShell nav.md\\:hidden {
        background-color: ${primary} !important;
        background-image: none !important;
      }

      /* Font & ukuran teks global portal */
      #appShell {
        font-family: ${fontFamily};
        ${fontSize ? `font-size: ${fontSize};` : ''}
      }

      /* Light Mode: pastikan Studio selalu bersih terang */
      body:not(.qmaps-dark) #tab-qmaps-studio,
      body:not(.qmaps-dark) #tab-qmaps-studio > header,
      body:not(.qmaps-dark) #tab-qmaps-studio aside,
      body:not(.qmaps-dark) #asSubTabs,
      body:not(.qmaps-dark) #asContent {
        background-color: #ffffff !important;
        color: #1e293b !important;
      }

      /* Dark Mode: adaptif GLOBAL untuk seluruh #appShell (semua modul & Studio) */
      ${isDark ? `
        body.qmaps-dark #appShell,
        body.qmaps-dark #appShell main {
          background-color: #0f172a !important;
          color: #f1f5f9 !important;
        }
        body.qmaps-dark #appShell .gnis-topbar {
          background-color: #020617 !important;
          border-color: #1e293b !important;
        }
        body.qmaps-dark #appShell .gnis-tab-bar {
          background-color: #1e293b !important;
          color: #e2e8f0 !important;
          border-color: #334155 !important;
        }
        body.qmaps-dark #appShell #gnisBreadcrumbTitle {
          color: #f1f5f9 !important;
        }
        body.qmaps-dark #leftTreeMenuSidebar,
        body.qmaps-dark #leftSidebarSelectPanel,
        body.qmaps-dark #leftSidebarMyMenuPanel,
        body.qmaps-dark #leftSidebarDatabasePanel {
          background-color: #111827 !important;
          color: #e2e8f0 !important;
          border-color: #334155 !important;
        }

        /* Permukaan utama Studio Editor */
        body.qmaps-dark #tab-qmaps-studio,
        body.qmaps-dark #tab-qmaps-studio > header,
        body.qmaps-dark #tab-qmaps-studio aside,
        body.qmaps-dark #asSubTabs,
        body.qmaps-dark #asContent {
          background-color: #0f172a !important;
          color: #e2e8f0 !important;
          border-color: #334155 !important;
        }
        body.qmaps-dark #tab-qmaps-studio > header span {
          color: #f1f5f9 !important;
        }

        /* Auto Dark Mode untuk peta Google Maps embed (My Location) */
        body.qmaps-dark #profLocationMapFrame {
          filter: invert(90%) hue-rotate(180deg) brightness(95%) contrast(90%);
          background-color: #0f172a !important;
        }

        /* GLOBAL: Semua card, panel, header abu-abu/putih, toolbar & gutter di SEMUA modul */
        body.qmaps-dark #appShell main .bg-white,
        body.qmaps-dark #appShell main .bg-\\[\\#f8f9fa\\],
        body.qmaps-dark #appShell main .bg-\\[\\#F8FAFC\\],
        body.qmaps-dark #appShell main .bg-\\[\\#F1F5F9\\],
        body.qmaps-dark #appShell main .bg-\\[\\#E9EEF4\\],
        body.qmaps-dark #appShell main .bg-\\[\\#E3E9F0\\],
        body.qmaps-dark #appShell main .bg-\\[\\#D9E2EC\\],
        body.qmaps-dark #appShell main .bg-slate-50,
        body.qmaps-dark #appShell main .bg-slate-100,
        body.qmaps-dark #appShell main .bg-slate-200,
        body.qmaps-dark #appShell main .bg-gray-50,
        body.qmaps-dark #appShell main .bg-gray-100,
        body.qmaps-dark #appShell main .bg-gray-200,
        body.qmaps-dark #appShell main thead,
        body.qmaps-dark #appShell main thead tr,
        body.qmaps-dark #appShell main thead th {
          background-color: #1e293b !important;
          color: #e2e8f0 !important;
          border-color: #334155 !important;
        }

        /* GLOBAL: Tabel di semua modul */
        body.qmaps-dark #appShell main tbody,
        body.qmaps-dark #appShell main tbody tr {
          background-color: #0f172a !important;
          color: #e2e8f0 !important;
          border-color: #334155 !important;
        }
        body.qmaps-dark #appShell main tbody tr:hover {
          background-color: #1e293b !important;
        }

        /* GLOBAL: Dropdown/input highlight kuning (#FFF9DB) -> amber gelap yang terbaca jelas */
        body.qmaps-dark #appShell main .bg-\\[\\#FFF9DB\\],
        body.qmaps-dark #appShell main select.bg-\\[\\#FFF9DB\\],
        body.qmaps-dark #appShell main input.bg-\\[\\#FFF9DB\\] {
          background-color: rgba(245, 158, 11, 0.20) !important;
          color: #fde68a !important;
          border-color: rgba(245, 158, 11, 0.55) !important;
        }

        /* GLOBAL: Input, select, textarea di semua modul */
        body.qmaps-dark #appShell main input,
        body.qmaps-dark #appShell main select,
        body.qmaps-dark #appShell main textarea {
          background-color: #0f172a !important;
          color: #f8fafc !important;
          border-color: #475569 !important;
        }
        body.qmaps-dark #appShell main input::placeholder,
        body.qmaps-dark #appShell main textarea::placeholder {
          color: #94a3b8 !important;
        }
        /* Ikon kalender pada input date agar tetap terlihat di dark mode */
        body.qmaps-dark #appShell main input[type="date"]::-webkit-calendar-picker-indicator {
          filter: invert(0.85);
        }

        /* GLOBAL: Hover state tombol */
        body.qmaps-dark #appShell main button.bg-white:hover,
        body.qmaps-dark #appShell main button.bg-\\[\\#f8f9fa\\]:hover,
        body.qmaps-dark #appShell main button.bg-slate-100:hover,
        body.qmaps-dark #appShell main .hover\\:bg-slate-50:hover,
        body.qmaps-dark #appShell main .hover\\:bg-slate-100:hover,
        body.qmaps-dark #appShell main .hover\\:bg-slate-200:hover {
          background-color: #334155 !important;
          color: #f8fafc !important;
        }

        /* GLOBAL: Teks & border yang terlalu gelap di dark mode */
        body.qmaps-dark #appShell main .text-slate-900,
        body.qmaps-dark #appShell main .text-slate-800,
        body.qmaps-dark #appShell main .text-slate-700,
        body.qmaps-dark #appShell main .text-slate-600,
        body.qmaps-dark #appShell main .text-gray-800,
        body.qmaps-dark #appShell main .text-gray-700 {
          color: #e2e8f0 !important;
        }
        body.qmaps-dark #appShell main .text-slate-500 {
          color: #94a3b8 !important;
        }
        body.qmaps-dark #appShell main .text-\\[\\#2B547E\\],
        body.qmaps-dark #appShell main .text-\\[\\#1E3A5F\\],
        body.qmaps-dark #appShell main .text-\\[\\#1a73e8\\],
        body.qmaps-dark #appShell main .text-\\[\\#1967d2\\],
        body.qmaps-dark #appShell main .text-sky-700,
        body.qmaps-dark #appShell main .text-blue-700,
        body.qmaps-dark #appShell main .text-blue-900 {
          color: #7dd3fc !important;
        }
        body.qmaps-dark #appShell main .border-slate-100,
        body.qmaps-dark #appShell main .border-slate-200,
        body.qmaps-dark #appShell main .border-slate-300,
        body.qmaps-dark #appShell main .border-slate-400,
        body.qmaps-dark #appShell main .divide-slate-200 > :not([hidden]) ~ :not([hidden]) {
          border-color: #334155 !important;
        }

        /* GLOBAL: Badge & highlight biru / hijau / merah / kuning */
        body.qmaps-dark #appShell main .bg-\\[\\#e8f0fe\\],
        body.qmaps-dark #appShell main .bg-blue-50,
        body.qmaps-dark #appShell main .bg-blue-100,
        body.qmaps-dark #appShell main .bg-sky-50,
        body.qmaps-dark #appShell main .bg-sky-100 {
          background-color: rgba(56, 189, 248, 0.18) !important;
          color: #7dd3fc !important;
          border-color: rgba(56, 189, 248, 0.4) !important;
        }
        body.qmaps-dark #appShell main .bg-emerald-50,
        body.qmaps-dark #appShell main .bg-emerald-100 {
          background-color: rgba(16, 185, 129, 0.18) !important;
          color: #6ee7b7 !important;
          border-color: rgba(16, 185, 129, 0.4) !important;
        }
        body.qmaps-dark #appShell main .bg-rose-50,
        body.qmaps-dark #appShell main .bg-rose-100 {
          background-color: rgba(244, 63, 94, 0.18) !important;
          color: #fda4af !important;
          border-color: rgba(244, 63, 94, 0.4) !important;
        }
        body.qmaps-dark #appShell main .bg-amber-50,
        body.qmaps-dark #appShell main .bg-amber-100 {
          background-color: rgba(245, 158, 11, 0.18) !important;
          color: #fcd34d !important;
          border-color: rgba(245, 158, 11, 0.4) !important;
        }
        body.qmaps-dark #appShell main .text-emerald-700,
        body.qmaps-dark #appShell main .text-emerald-800 {
          color: #6ee7b7 !important;
        }
        body.qmaps-dark #appShell main .text-rose-700 {
          color: #fda4af !important;
        }

        /* Gutter nomor baris editor (GitHub IDE & Worker.js) */
        body.qmaps-dark #tab-qmaps-studio pre,
        body.qmaps-dark #tab-qmaps-studio [id*="Gutter"],
        body.qmaps-dark #tab-qmaps-studio [class*="gutter"] {
          background-color: #0b1220 !important;
          color: #64748b !important;
          border-color: #1e293b !important;
        }
      ` : ''}

      /* Sembunyikan search sidebar jika opsi aktif */
      ${b.hideMenuAndSearch ? '#leftTreeMenuSidebar input[type="text"] { display: none !important; }' : ''}
    `;

    console.info('[QMS BRIDGE] Applied UX:', { primary, theme: b.theme, font: o.fontStyle, size: o.textSize });
  }

  function applyLocalize(cfg) {
    const loc = cfg?.uxLocalize;
    if (!loc) return;
    document.querySelectorAll('[data-loc-key]').forEach(el => {
      const key = el.getAttribute('data-loc-key');
      if (loc[key]) el.textContent = loc[key];
    });
  }

  window.QMAPS_SCHEMA = {
    getState: getStudioCfg,
    getTable: (name) => (getStudioCfg()?.tables || []).find(t => t.name === name) || null,
    getSlice: (name) => (getStudioCfg()?.slices || []).find(s => s.name === name) || null,
    getView: (name) => (getStudioCfg()?.views || []).find(v => v.name === name) || null,
    getVisibleColumns: (tableName) => {
      const t = window.QMAPS_SCHEMA.getTable(tableName);
      return t ? (t.columns || []).filter(c => c.show !== false) : null;
    },
    getFormatRules: (dataName) =>
      (getStudioCfg()?.uxFormatRules || []).filter(r => r.enabled !== false && r.data === dataName)
  };

  window.applyQmapsStudioRuntime = function () {
    const cfg = getStudioCfg();
    if (!cfg) return;
    applyUxGlobal(cfg);
    applyLocalize(cfg);
  };

  window.syncQmapsStudioFromD1 = async function () {
    try {
      const res = await fetch(API_URL, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.ok && data.config && typeof data.config === 'object') {
        localStorage.setItem(STATE_KEY, JSON.stringify(data.config));
        window.applyQmapsStudioRuntime();
      }
    } catch (e) {
      console.warn('[QMS BRIDGE] Gagal sync dari D1:', e.message);
    }
  };

  window.pushQmapsStudioToD1 = async function (cfgObj) {
    const cu = window.state?.currentUser || JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null') || {};
    const nik = String(cu.nik || '').trim();
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nik, config: cfgObj || getStudioCfg() })
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      window.applyQmapsStudioRuntime();
      window.syncQmapsStudioFromD1();
    });
  } else {
    window.applyQmapsStudioRuntime();
    window.syncQmapsStudioFromD1();
  }
})();