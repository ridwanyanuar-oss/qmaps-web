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
    let styleEl = document.getElementById('qmsGlobalRuntimeStyle');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'qmsGlobalRuntimeStyle';
      document.head.appendChild(styleEl);
    }
    const primary = b.primaryColor || '#1a73e8';
    const fontFamily = o.fontStyle ? `"${o.fontStyle}", sans-serif` : 'inherit';
    const fontSize = o.textSize ? `${o.textSize}px` : 'inherit';

    styleEl.textContent = `
      :root { --qms-primary: ${primary}; }
      #appShell header { background-color: ${primary} !important; }
      #appShell { font-family: ${fontFamily}; font-size: ${fontSize}; }
      ${b.theme === 'dark' ? '#appShell { background-color: #0f172a; color: #f8fafc; }' : ''}
      ${b.hideMenuAndSearch ? '#leftTreeMenuSidebar input { display: none !important; }' : ''}
    `;
    if (b.appLogo && b.showLogoInHeader !== false) {
      document.querySelectorAll('#appShell header img.app-brand-logo').forEach(img => { img.src = b.appLogo; });
    }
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
    getTable: (name) => (getStudioCfg()?.tables || []).find(t => t.name === name) || null,
    getSlice: (name) => (getStudioCfg()?.slices || []).find(s => s.name === name) || null,
    getView: (name) => (getStudioCfg()?.views || []).find(v => v.name === name) || null,
    getVisibleColumns: (tableName) => {
      const t = window.QMAPS_SCHEMA.getTable(tableName);
      return t ? (t.columns || []).filter(c => c.show !== false) : null;
    },
    getFormatRules: (dataName) => (getStudioCfg()?.uxFormatRules || []).filter(r => r.enabled !== false && r.data === dataName)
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
    } catch (_) {}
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
    document.addEventListener('DOMContentLoaded', () => { window.applyQmapsStudioRuntime(); window.syncQmapsStudioFromD1(); });
  } else {
    window.applyQmapsStudioRuntime();
    window.syncQmapsStudioFromD1();
  }
})();