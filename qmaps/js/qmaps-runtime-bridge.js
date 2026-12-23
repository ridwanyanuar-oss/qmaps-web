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

    // Sinkronkan class dark mode & tombol switch di status bar bawah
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

      /* Terapkan Primary Color ke elemen navigasi dashboard-shell.js */
      #appShell .gnis-menubar,
      #appShell #bottomStatusBar,
      #appShell nav.md\\:hidden {
        background-color: ${primary} !important;
        background-image: none !important;
      }

      /* Header dalam Studio Editor tetap putih bersih */
      #tab-qmaps-studio > header {
        background-color: #ffffff !important;
        background-image: none !important;
        color: #1e293b !important;
      }

      /* Font & ukuran teks global portal */
      #appShell {
        font-family: ${fontFamily};
        ${fontSize ? `font-size: ${fontSize};` : ''}
      }

      /* Dark mode untuk area utama & sidebar dashboard-shell.js */
      ${isDark ? `
        body.qmaps-dark #appShell {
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
        body.qmaps-dark #appShell main {
          background-color: #0f172a !important;
          color: #f8fafc !important;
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