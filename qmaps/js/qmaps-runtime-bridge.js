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

  function applyUxGlobal(cfg) {
    if (!cfg) return;
    const b = cfg.uxBrand || {};
    const o = cfg.uxOptions || {};
    const primary = b.primaryColor || '#1a73e8';
    const isDark = b.theme === 'dark';

    // Sinkronkan dark mode dengan mekanisme bawaan index.html
    document.body.classList.toggle('qmaps-dark', isDark);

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
      #appShell header,
      #appShell .qmaps-topbar,
      #appShell [data-qmaps-header] {
        background-color: ${primary} !important;
        background-image: none !important;
      }
      #appShell {
        font-family: ${fontFamily};
        ${fontSize ? `font-size: ${fontSize};` : ''}
      }
      ${isDark ? `
        #appShell,
        #appShell main {
          background-color: #0f172a !important;
          color: #f8fafc !important;
        }
        #leftTreeMenuSidebar {
          background-color: #111827 !important;
          color: #e5e7eb !important;
        }
      ` : ''}
      ${b.hideMenuAndSearch ? '#leftTreeMenuSidebar input { display: none !important; }' : ''}
      ${b.showLogoInHeader === false ? '#appShell header img.app-brand-logo { display: none !important; }' : ''}
    `;

    if (b.appLogo && b.showLogoInHeader !== false) {
      document.querySelectorAll('#appShell header img.app-brand-logo').forEach(img => {
        img.src = b.appLogo;
      });
    }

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