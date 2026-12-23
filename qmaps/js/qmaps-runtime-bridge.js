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

      /* Dark Mode: adaptif untuk portal & seluruh elemen Studio Editor */
      ${isDark ? `
        body.qmaps-dark #appShell,
        body.qmaps-dark #appShell main {
          background-color: #0f172a !important;
          color: #f8fafc !important;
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

        /* Adaptasi penuh Studio Editor ke Dark Mode */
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
        body.qmaps-dark #tab-qmaps-studio .bg-white,
        body.qmaps-dark #tab-qmaps-studio .bg-\\[\\#f8f9fa\\] {
          background-color: #1e293b !important;
          color: #e2e8f0 !important;
          border-color: #334155 !important;
        }
        body.qmaps-dark #tab-qmaps-studio button.bg-\\[\\#f8f9fa\\]:hover,
        body.qmaps-dark #tab-qmaps-studio .hover\\:bg-slate-100:hover {
          background-color: #334155 !important;
        }
        body.qmaps-dark #tab-qmaps-studio input,
        body.qmaps-dark #tab-qmaps-studio select,
        body.qmaps-dark #tab-qmaps-studio textarea {
          background-color: #0f172a !important;
          color: #f8fafc !important;
          border-color: #475569 !important;
        }
        body.qmaps-dark #tab-qmaps-studio .text-slate-700,
        body.qmaps-dark #tab-qmaps-studio .text-slate-800,
        body.qmaps-dark #tab-qmaps-studio .text-slate-600 {
          color: #e2e8f0 !important;
        }
        body.qmaps-dark #tab-qmaps-studio .border-slate-200,
        body.qmaps-dark #tab-qmaps-studio .border-slate-300 {
          border-color: #334155 !important;
        }
        body.qmaps-dark #tab-qmaps-studio .bg-\\[\\#e8f0fe\\] {
          background-color: rgba(26, 115, 232, 0.25) !important;
          color: #93c5fd !important;
          border-color: #3b82f6 !important;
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