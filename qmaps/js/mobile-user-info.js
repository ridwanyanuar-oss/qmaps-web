// QMAPS MODULE: MOBILE USER INFO (FLOATING WINDOW CONTENT)
(function () {
  window.__QMAPS_MOB_USER_INFO_LOADED__ = true;
  const K_USER = 'qmaps_logged_user', K_TOK = 'qmaps_session_token';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));

  const CSS = `
    .mu-wrap{display:flex;flex-direction:column;gap:12px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#f8fafc}
    .mu-wrap *{box-sizing:border-box;font-family:inherit!important}
    .mu-hero{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;padding:18px 14px 16px;border-radius:14px;background:linear-gradient(155deg,rgba(30,58,138,.38) 0%,rgba(15,23,42,.68) 100%);border:1px solid rgba(125,211,252,.24);box-shadow:0 10px 24px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.1);overflow:hidden}
    .mu-hero::before{content:"";position:absolute;top:-34px;left:50%;transform:translateX(-50%);width:150px;height:96px;border-radius:50%;background:radial-gradient(circle,rgba(56,189,248,.32),transparent 70%);pointer-events:none}
    .mu-ava{position:relative;width:72px;height:72px;border-radius:50%;padding:2.5px;background:linear-gradient(135deg,#38bdf8,#6366f1);box-shadow:0 0 18px rgba(56,189,248,.45);margin-bottom:9px}
    .mu-ava img,.mu-ava-ph{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block;border:2px solid #0b162c}
    .mu-ava-ph{background:#0f172a;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;color:#7dd3fc}
    .mu-ver{position:absolute;right:1px;bottom:1px;width:18px;height:18px;border-radius:50%;background:#10b981;border:2px solid #0b162c;display:flex;align-items:center;justify-content:center;color:#fff;font-size:9.5px;font-weight:900}
    .mu-name{font-size:15px;font-weight:800;color:#fff;letter-spacing:.03em;line-height:1.2}
    .mu-role{display:inline-flex;align-items:center;gap:5px;margin-top:5px;padding:3px 10px;border-radius:99px;background:rgba(56,189,248,.16);border:1px solid rgba(125,211,252,.35);color:#bae6fd;font-size:9.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase}
    .mu-nik{margin-top:5px;font-size:10.5px;color:#94a3b8;font-weight:600;letter-spacing:.06em}
    .mu-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .mu-card{padding:9px 11px;border-radius:10px;background:rgba(255,255,255,.045);border:1px solid rgba(148,163,184,.16);display:flex;flex-direction:column;gap:2px;min-width:0}
    .mu-k{font-size:8.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#7dd3fc}
    .mu-v{font-size:11px;font-weight:700;color:#f1f5f9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .mu-acts{display:flex;flex-direction:column;gap:8px;margin-top:2px}
    .mu-btn{width:100%;display:flex;align-items:center;justify-content:center;gap:7px;padding:10px 14px;border-radius:9px;font-size:11px;font-weight:700;letter-spacing:.04em;cursor:pointer;border:1px solid transparent;transition:transform .12s,filter .15s}
    .mu-btn:active{transform:scale(.98)}
    .mu-btn.wa{background:linear-gradient(135deg,#16a34a,#15803d);border-color:rgba(134,239,172,.38);color:#fff}
    .mu-btn.desk{background:rgba(30,41,59,.78);border-color:rgba(148,163,184,.3);color:#e2e8f0}
    .mu-btn.out{background:rgba(239,68,68,.52);backdrop-filter:blur(10px);border-color:rgba(252,165,165,.72);color:#fff;box-shadow:0 0 12px rgba(239,68,68,.35)}
  `;

  window.renderMobileUserInfo = function (container, user) {
    if (!container) return;
    if (!document.getElementById('qmMobUserCss')) {
      const s = document.createElement('style'); s.id = 'qmMobUserCss'; s.textContent = CSS; document.head.appendChild(s);
    }
    const u = user || window.state?.currentUser || {};
    const nm = String(u.name || u.nik || '-');
    const ava = u.profileUrl ? `<img src="${esc(u.profileUrl)}" alt="${esc(nm)}">` : `<div class="mu-ava-ph">${esc(nm.trim().charAt(0).toUpperCase() || '?')}</div>`;

    container.innerHTML = `
      <div class="mu-wrap">
        <div class="mu-hero">
          <div class="mu-ava">${ava}<span class="mu-ver" title="Verified">✓</span></div>
          <div class="mu-name">${esc(nm)}</div>
          <div class="mu-role">● ${esc(u.position || '-')}</div>
          <div class="mu-nik">NIK: ${esc(u.nik || '-')}</div>
        </div>
        <div class="mu-grid">
          <div class="mu-card"><span class="mu-k">Region</span><span class="mu-v">${esc(u.region || '-')}</span></div>
          <div class="mu-card"><span class="mu-k">Warehouse</span><span class="mu-v">${esc(u.wh || '-')}</span></div>
          <div class="mu-card"><span class="mu-k">Unit Kerja</span><span class="mu-v">${esc(String(u.unit || 'MOTOR').toUpperCase())}</span></div>
          <div class="mu-card"><span class="mu-k">Device ID</span><span class="mu-v">${esc(window.state?.deviceId || '-')}</span></div>
          <div class="mu-card"><span class="mu-k">WhatsApp</span><span class="mu-v">${esc(u.whatsapp || '-')}</span></div>
          <div class="mu-card"><span class="mu-k">Login Date</span><span class="mu-v">${esc(u.loginDate || '-')}</span></div>
        </div>
        <div class="mu-acts">
          <button type="button" class="mu-btn wa" id="muWaBtn">Buka WhatsApp</button>
          <button type="button" class="mu-btn desk" id="muDeskBtn">Buka Versi Desktop</button>
          <button type="button" class="mu-btn out" id="muOutBtn">Sign Out</button>
        </div>
      </div>
    `;

    container.querySelector('#muWaBtn')?.addEventListener('click', () => window.openMobWin?.('whatsapp'));
    container.querySelector('#muDeskBtn')?.addEventListener('click', () => { location.href = 'index.html?desktop=1'; });
    container.querySelector('#muOutBtn')?.addEventListener('click', () => {
      if (!confirm('Sign out dari akun ini?')) return;
      localStorage.removeItem(K_USER); localStorage.removeItem(K_TOK); location.reload();
    });
  };
})();
