// =========================================================================
// QMAPS MODULE: ORG CHART PRESENTATION VIEW (READ-ONLY USER INFO ON CLICK)
// Includes: Luxury Corporate BGM, Parallax BG, Hierarchy Deck & Autoplay
// =========================================================================
(function () {
  if (window.__QMAPS_ORG_CHART_VIEW_LOADED__) return;
  window.__QMAPS_ORG_CHART_VIEW_LOADED__ = true;

  const IDLE_RESUME_MS = 30000;
  let manualZoomMultiplier = 1, currentSlideIdx = 0, slideDirection = 'next', presentationDeck = [], orgUsersByNik = new Map();
  let autoplayDelayTimer = null, autoplaySlideTimer = null, idleResumeTimer = null;
  let autoplayStoppedByUser = false, autoplayManuallyPaused = false;
  let corpBgmCtx = null, corpBgmMasterGain = null, corpBgmStepTimer = null, corpBgmStepIdx = 0, isCorpBgmPlaying = false;
  let bgPointerRaf = null, bgTargetX = 0, bgTargetY = 0, bgCurrentX = 0, bgCurrentY = 0, bgSpotX = 50, bgSpotY = 35;

  const api = () => window.__QMAPS_ORG_API__ || {};
  const setReadOnlyMode = (on) => {
    const sec = document.getElementById('tab-profile'); if (!sec) return;
    sec.classList.toggle('is-ro', Boolean(on));
    ['openProfileCameraTabBtn','logoutBtn','profEmailEditRow','profSaveEmailBtn'].forEach(id => document.getElementById(id)?.classList.toggle('hidden', Boolean(on)));
    const head = sec.querySelector('.ui-head');
    if (!head) return;
    let badge = head.querySelector('span:last-child'), back = document.getElementById('profBackToOrgBtn');
    if (on) {
      if (badge && !badge.dataset.orig) badge.dataset.orig = badge.textContent;
      if (badge) { badge.textContent = 'VIEW ONLY'; badge.className = 'text-[9px] font-bold text-amber-300 bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 rounded-full'; }
      if (!back) {
        back = document.createElement('button'); back.id = 'profBackToOrgBtn'; back.type = 'button';
        back.textContent = '← Kembali';
        back.className = 'text-[9px] font-bold text-sky-200 bg-sky-500/15 border border-sky-400/40 px-2 py-0.5 rounded-full cursor-pointer hover:bg-sky-500/30';
        back.onclick = () => { setReadOnlyMode(false); window.openOrgChartModule?.(); };
        badge?.before(back);
      }
      back.classList.remove('hidden');
    } else {
      if (badge?.dataset.orig) { badge.textContent = badge.dataset.orig; badge.className = 'text-[9px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 rounded-full'; }
      back?.classList.add('hidden');
    }
  };

  window.openOrgUserReadOnly = function (nik) {
    const raw = orgUsersByNik.get(String(nik || '').trim()); if (!raw) return;
    window.stopOrgTeamAutoplay(true, false); api().playSound?.();
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    const read = api().readColVal;
    const u = {
      nik: read(raw, ['nik','Nik']), name: read(raw, ['name_sr','name','Name']) || read(raw, ['nik','Nik']),
      position: read(raw, ['position','Position']), region: read(raw, ['region','Region']),
      amo: read(raw, ['amo','Amo']), wh: read(raw, ['wh','Wh']), unit: read(raw, ['unit','UNIT']),
      whatsapp: read(raw, ['sr_whatsapp','whatsapp','Whatsapp']), email: read(raw, ['email','Email','EMAIL']),
      loginDate: read(raw, ['login_date','Login Date','loginDate']), loginLocation: read(raw, ['login_location','Login Location','loginLocation']),
      profileUrl: read(raw, ['profile_url','Profile','profileUrl'])
    };
    window.mountUserInformationView?.();
    setTimeout(() => {
      const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v || '-'; };
      const regVal = (u.region && u.region.toUpperCase() !== String(u.name || '').toUpperCase()) ? u.region : (u.amo || u.region);
      setT('profFullName', u.name); setT('profNik', u.nik); setT('profPosition', u.position);
      setT('profRegion', regVal); setT('profUnit', String(u.unit || '-').toUpperCase());
      setT('profAmo', u.amo); setT('profWh', u.wh); setT('profPhone', u.whatsapp); setT('profCvPhone', u.whatsapp);
      setT('profLoginDate', u.loginDate); setT('profLoginLocation', u.loginLocation);
      setT('profProfileUrlText', u.profileUrl);
      const urlEl = document.getElementById('profProfileUrlText'); if (urlEl) urlEl.title = u.profileUrl || '';
      const aw = document.getElementById('profileAvatarWrapper');
      if (aw) {
        const init = String(u.name || 'U').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
        aw.innerHTML = /^https?:\/\//i.test(u.profileUrl) ? `<img src="${u.profileUrl}" alt="${u.name}" />` : `<div class="w-full h-full flex items-center justify-center text-3xl font-extrabold text-sky-200">${init}</div>`;
      }
      const waBtn = document.getElementById('profWaLinkBtn'), waDigits = String(u.whatsapp || '').replace(/\D+/g, '');
      if (waBtn) {
        const waNum = waDigits.startsWith('0') ? '62' + waDigits.slice(1) : waDigits;
        waBtn.href = waNum ? `whatsapp://send?phone=${waNum}` : '#';
        waBtn.classList.toggle('opacity-50', !waNum); waBtn.classList.toggle('pointer-events-none', !waNum);
      }
      const em = String(u.email || '').trim(), disp = document.getElementById('profEmailDisplay'), link = document.getElementById('profEmailLinkBtn');
      if (disp) { disp.textContent = em || '-'; disp.title = em; disp.classList.toggle('hidden', !em); }
      if (link) { link.href = em ? `mailto:${em}` : '#'; link.title = em ? `Kirim email ke ${em}` : ''; link.classList.toggle('hidden', !em); }
      setReadOnlyMode(true);
      const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = `[RMUM20104A] System Manager > User Information (View Only: ${u.name}).`;
      window.updateProfileLocationMap?.(u.loginLocation || '-3.410452, 114.672451');
    }, 60);
  };

  if (!window.__QMAPS_ORG_RO_RESET_BOUND__) {
    window.__QMAPS_ORG_RO_RESET_BOUND__ = true;
    document.addEventListener('click', (e) => {
      const t = e.target?.closest?.('[data-sidebar-leaf="profile"], [data-top-ribbon="profile"]');
      if (t) setReadOnlyMode(false);
    }, true);
  }

  function startLuxuryCorporateBacksound() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
      if (!corpBgmCtx || corpBgmCtx.state === 'closed') corpBgmCtx = new Ctx();
      if (corpBgmCtx.state === 'suspended') corpBgmCtx.resume().catch(() => {});
      if (isCorpBgmPlaying) return;
      isCorpBgmPlaying = true;
      corpBgmMasterGain = corpBgmCtx.createGain();
      corpBgmMasterGain.gain.setValueAtTime(0.0001, corpBgmCtx.currentTime);
      corpBgmMasterGain.gain.exponentialRampToValueAtTime(0.175, corpBgmCtx.currentTime + 1.2);
      corpBgmMasterGain.connect(corpBgmCtx.destination);
      const chords = [
        { pad: [130.81,196,246.94,293.66,329.63], arp: [523.25,659.25,783.99,987.77] },
        { pad: [110,164.81,220,261.63,329.63], arp: [493.88,659.25,783.99,987.77] },
        { pad: [174.61,220,261.63,329.63,392], arp: [523.25,659.25,783.99,1046.5] },
        { pad: [196,246.94,293.66,329.63,440], arp: [587.33,659.25,880,1174.66] }
      ];
      const bar = () => {
        if (!isCorpBgmPlaying || !corpBgmCtx || !corpBgmMasterGain) return;
        const now = corpBgmCtx.currentTime, entry = chords[corpBgmStepIdx++ % chords.length];
        const filter = corpBgmCtx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.setValueAtTime(1080, now); filter.Q.setValueAtTime(0.75, now); filter.connect(corpBgmMasterGain);
        entry.pad.forEach((f, i) => {
          const o = corpBgmCtx.createOscillator(), g = corpBgmCtx.createGain();
          o.type = i === 0 ? 'sine' : 'triangle'; o.frequency.setValueAtTime(f, now); o.detune.setValueAtTime((i % 2 === 0 ? 1 : -1) * 3.5, now);
          const pk = i === 0 ? 0.30 : 0.145; g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(pk, now + 0.8); g.gain.setValueAtTime(pk * 0.92, now + 2.75); g.gain.exponentialRampToValueAtTime(0.0001, now + 3.85);
          o.connect(g); g.connect(filter); o.start(now); o.stop(now + 3.9);
        });
        entry.arp.forEach((f, i) => {
          const t0 = now + 0.25 + i * 0.78, o = corpBgmCtx.createOscillator(), g = corpBgmCtx.createGain();
          o.type = 'sine'; o.frequency.setValueAtTime(f, t0); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.11, t0 + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.35);
          o.connect(g); g.connect(corpBgmMasterGain); o.start(t0); o.stop(t0 + 1.4);
        });
      };
      bar(); corpBgmStepTimer = setInterval(bar, 3600);
    } catch (_) {}
  }

  function stopLuxuryCorporateBacksound() {
    isCorpBgmPlaying = false;
    if (corpBgmStepTimer) { clearInterval(corpBgmStepTimer); corpBgmStepTimer = null; }
    if (corpBgmCtx && corpBgmMasterGain) {
      try { const now = corpBgmCtx.currentTime; corpBgmMasterGain.gain.cancelScheduledValues(now); corpBgmMasterGain.gain.setValueAtTime(Math.max(0.0001, corpBgmMasterGain.gain.value), now); corpBgmMasterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35); } catch (_) {}
    }
  }

  const buildBgHtml = () => `
    <div id="qorgInteractiveBg" class="qorg-corporate-motion-bg" aria-hidden="true">
      <div class="qorg-bg-interactive-spot"></div><div class="qorg-bg-pulse-wave"></div>
      <svg viewBox="0 0 1600 900" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" class="qorg-corp-svg-stage">
        <defs>
          <linearGradient id="corpRibbonLight" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" style="stop-color:var(--qorg-rib-1a);stop-opacity:0.92"/><stop offset="28%" style="stop-color:var(--qorg-rib-1b);stop-opacity:0.98"/><stop offset="72%" style="stop-color:var(--qorg-rib-1c);stop-opacity:0.96"/><stop offset="100%" style="stop-color:var(--qorg-rib-1d);stop-opacity:0.88"/></linearGradient>
          <linearGradient id="corpRibbonSoft" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" style="stop-color:var(--qorg-rib-2a);stop-opacity:0.86"/><stop offset="45%" style="stop-color:var(--qorg-rib-2b);stop-opacity:0.95"/><stop offset="85%" style="stop-color:var(--qorg-rib-2c);stop-opacity:0.98"/><stop offset="100%" style="stop-color:var(--qorg-rib-2d);stop-opacity:0.88"/></linearGradient>
        </defs>
        <g class="qorg-parallax-layer-1"><g class="qorg-ribbon-track-1"><path d="M -120,0 Q 720,95 1240,68 L 1240,210 Q 720,235 -120,145 Z" fill="url(#corpRibbonLight)"/><path d="M 1180,82 Q 1460,65 1740,25 L 1740,175 Q 1460,215 1180,228 Z" fill="url(#corpRibbonSoft)"/></g></g>
        <g class="qorg-parallax-layer-2"><g class="qorg-ribbon-track-2"><path d="M -140,135 Q 680,225 1360,185 L 1360,395 Q 680,435 -140,345 Z" fill="url(#corpRibbonSoft)"/><path d="M 1310,192 Q 1540,175 1760,145 L 1760,335 Q 1540,365 1310,382 Z" fill="url(#corpRibbonLight)"/></g></g>
        <g class="qorg-parallax-layer-4"><g class="qorg-ribbon-track-4"><path d="M -100,295 Q 150,318 390,322 L 390,545 Q 150,540 -100,515 Z" fill="url(#corpRibbonLight)"/><path d="M 1505,310 Q 1630,300 1740,285 L 1740,515 Q 1630,528 1505,535 Z" fill="url(#corpRibbonLight)"/></g></g>
        <g class="qorg-parallax-layer-3"><g class="qorg-ribbon-track-3"><path d="M -140,475 Q 760,445 1740,515 L 1740,745 Q 760,675 -140,715 Z" fill="url(#corpRibbonLight)"/><path d="M -140,705 Q 760,665 1740,735 L 1740,865 Q 760,795 -140,845 Z" fill="url(#corpRibbonSoft)"/></g></g>
      </svg>
    </div>`;

  const shortPos = (p) => String(p || '').toUpperCase().replace(/\s+/g, ' ').trim().replace(/\bADMIN\b/g, 'ADM');
  const normWh = (w) => {
    const s = String(w || '').toUpperCase().replace(/_WH$/i, '').replace(/\s+/g, ' ').trim();
    if (!s || s === '-' || s === 'ALL' || s === 'ALL REGION' || s.startsWith('AMO')) return '';
    return s.includes('BANJARMASIN') ? 'BANJARMASIN' : (s.includes('BATULICIN') ? 'BATULICIN' : ((s.includes('HULU SUNGAI') || s.includes('HULUSUNGAI')) ? 'HULU SUNGAI' : s));
  };

  function avatarHtml(photoUrl, name, size, ring = '#0284C7') {
    if (/^https?:\/\//i.test(photoUrl || '')) {
      return `<div style="width:${size}px;height:${size}px;border-radius:9999px;padding:2px;background:linear-gradient(135deg,#FFF,${ring});flex-shrink:0;"><img src="${photoUrl}" loading="lazy" referrerpolicy="no-referrer" alt="${name}" style="width:100%;height:100%;border-radius:9999px;object-fit:cover;background:#1E293B;"/></div>`;
    }
    const init = String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
    return `<div style="width:${size}px;height:${size}px;border-radius:9999px;padding:2px;background:linear-gradient(135deg,#FFF,${ring});flex-shrink:0;"><div style="width:100%;height:100%;border-radius:9999px;background:linear-gradient(135deg,#F8FAFC,#E0F2FE);color:#1E3A5F;font-size:${Math.max(9, Math.round(size * 0.35))}px;font-weight:900;display:flex;align-items:center;justify-content:center;">${init}</div></div>`;
  }

  function buildSummaryBar(users) {
    const whSet = new Set(), posCounts = new Map();
    users.forEach(u => {
      const w = normWh(api().readColVal(u, ['wh', 'Wh'])); if (w) whSet.add(w);
      const p = api().readColVal(u, ['position', 'Position']).toUpperCase().replace(/\s+/g, ' ').trim();
      if (p && p !== '-') posCounts.set(p, (posCounts.get(p) || 0) + 1);
    });
    const prio = ['AREA MANAGER','FMS','CHIEF ADMIN','HOD','SPV-WS','SPV-RT','SPV-MO','SR-WS','SR-RT','SR-MO','MD','DRIVER','ADMIN SALES & MARKETING','ADMIN FINANCE','ADMIN WAREHOUSE'];
    const sorted = [...posCounts.keys()].sort((a, b) => {
      const ia = prio.indexOf(a), ib = prio.indexOf(b);
      return (ia !== -1 && ib !== -1) ? ia - ib : (ia !== -1 ? -1 : (ib !== -1 ? 1 : a.localeCompare(b)));
    });
    const pills = sorted.map(p => {
      const c = p === 'AREA MANAGER' ? '#F59E0B' : ((p === 'HOD' || p.startsWith('SPV') || p === 'FMS' || p === 'CHIEF ADMIN') ? '#3B82F6' : (p === 'DRIVER' ? '#14B8A6' : '#0284C7'));
      return `<span class="qorg-glass-stat-pill"><span class="pos-lbl">${shortPos(p)}:</span><b style="color:${c};">${posCounts.get(p)}</b></span>`;
    }).join('');
    return `<div style="display:flex;flex-wrap:nowrap;align-items:center;gap:2.5px;width:100%;">
      <span class="qorg-glass-stat-pill" style="border-color:#38BDF8;"><span>🏢 WH:</span><b class="qorg-txt-accent">${whSet.size || 3} WH</b></span>${pills}
      <span class="qorg-glass-stat-pill" style="background:#0F172A;border-color:rgba(255,255,255,0.35);color:#FFF;"><span>👥 TOTAL:</span><b style="color:#FACC15;">${users.length}</b></span>
      <div id="qorgLeaderHighlightPill" onclick="toggleOrgAutoplayState()" title="Play / Pause Autoplay & Backsound" class="qorg-leader-highlight-pill is-playing"><span style="color:#FACC15;">★</span><span id="qorgLeaderHighlightText"></span></div>
    </div>`;
  }

  function buildHierarchy(users) {
    const read = api().readColVal, rank = api().getSortRank;
    const nodeMap = new Map(), nameToNik = new Map(); let amNik = '';
    users.forEach(u => {
      const nik = read(u, ['nik', 'Nik']); if (!nik) return;
      const name = read(u, ['name_sr', 'name', 'Name']) || nik, position = read(u, ['position', 'Position']) || '-';
      if (position.toUpperCase().includes('AREA MANAGER')) amNik = nik;
      nodeMap.set(nik, { nik, nikLeader: read(u, ['nik_leader','Nik Leader','nikLeader']), leaderName: read(u, ['leader','Leader']), name, position, amo: read(u, ['amo','Amo']), wh: read(u, ['wh','Wh']), region: read(u, ['region','Region']), unit: read(u, ['unit','UNIT']), profileUrl: read(u, ['profile_url','Profile','profileUrl']), raw: u, children: [] });
      nameToNik.set(name.toUpperCase(), nik);
    });
    const roots = [];
    nodeMap.forEach(n => {
      let parentNik = (n.position.toUpperCase() === 'FMS' && (!n.nikLeader || n.nikLeader === n.nik) && amNik) ? amNik : (nameToNik.get((n.leaderName || '').toUpperCase()) || (nodeMap.has(n.nikLeader) ? n.nikLeader : ''));
      if (parentNik && parentNik !== n.nik && nodeMap.has(parentNik)) nodeMap.get(parentNik).children.push(n); else roots.push(n);
    });
    const sort = (arr) => { arr.sort((a, b) => rank(a.raw) - rank(b.raw) || (a.region || '').localeCompare(b.region || '') || a.name.localeCompare(b.name)); arr.forEach(n => sort(n.children)); };
    sort(roots);
    roots.sort((a, b) => (b.position.toUpperCase().includes('AREA MANAGER') ? 1 : 0) - (a.position.toUpperCase().includes('AREA MANAGER') ? 1 : 0) || b.children.length - a.children.length || a.name.localeCompare(b.name));
    return roots;
  }

  function resolveMeta(m) {
    let name = String(m.name || '').trim(); const reg = String(m.region || '').trim(), wh = m.wh ? m.wh.replace(/_WH$/i, '').trim() : '';
    const isRegName = reg && reg.length > 4 && reg.includes(' ');
    if (isRegName && name.endsWith('.') && reg.toUpperCase().startsWith(name.replace(/\.+$/, '').toUpperCase())) name = reg;
    return { name: name || m.nik, sub: (isRegName ? [wh, m.unit] : [reg, wh, m.unit]).filter(Boolean).join(' • ') || m.nik };
  }

  function renderSlide() {
    const slide = presentationDeck[currentSlideIdx]; if (!slide) return '';
    const anim = slideDirection === 'prev' ? 'anim-prev' : 'anim-next';
    if (slide.type === 'full_hierarchy') {
      const m = slide.manager, escM = m.nik.replace(/'/g, "\\'");
      const cols = slide.leaders.map((l) => {
        const escL = l.nik.replace(/'/g, "\\'"), mems = l.children || [];
        const rows = mems.map(x => {
          const info = resolveMeta(x);
          return `<div onclick="event.stopPropagation(); openOrgUserReadOnly('${x.nik.replace(/'/g, "\\'")}')" title="Lihat User Information" class="qorg-member-row-item" style="cursor:pointer;">${avatarHtml(x.profileUrl, info.name, 25)}<div style="min-width:0;flex:1;text-align:left;"><div class="qorg-txt-primary" style="font-size:10px;font-weight:900;line-height:1.15;word-break:break-word;">${info.name}</div><div class="qorg-txt-accent" style="font-size:8.8px;font-weight:800;">${shortPos(x.position)}${x.region && !x.region.includes(' ') ? ' • ' + x.region : ''}</div></div></div>`;
        }).join('');
        return `<div class="qorg-full-branch-col"><div onclick="openOrgUserReadOnly('${escL}')" title="Lihat User Information" class="qorg-crystal-card" style="width:100%;padding:7px 9px;cursor:pointer;">${avatarHtml(l.profileUrl, l.name, 38, '#1E3A8A')}<div style="min-width:0;flex:1;text-align:left;"><span style="display:inline-block;padding:1px 7px;border-radius:9999px;background:#1E3A8A;color:#FFF;font-size:8.8px;font-weight:800;">${shortPos(l.position)}</span><div class="qorg-txt-primary" style="font-size:12px;font-weight:900;margin-top:2px;">${l.name}</div><div class="qorg-txt-secondary" style="font-size:9px;font-weight:700;">📍 ${(l.wh || l.amo || '-').replace(/_WH$/i, '')} (${mems.length})</div></div></div>${mems.length ? `<div class="qorg-glass-stem-v" style="height:10px;"></div><div class="qorg-full-members-box">${rows}</div>` : ''}</div>`;
      }).join('');
      return `<div id="qorgSlideScaler" class="qorg-slide-scaler ${anim}"><div onclick="openOrgUserReadOnly('${escM}')" title="Lihat User Information" class="qorg-crystal-card is-hero-manager" style="cursor:pointer;">${avatarHtml(m.profileUrl, m.name, 60, '#F59E0B')}<div><div style="display:inline-flex;align-items:center;gap:5px;padding:2px 12px;border-radius:9999px;background:linear-gradient(90deg,#F59E0B,#FACC15);color:#0F172A;font-size:10.5px;font-weight:900;">👑 ${m.position}</div><div class="qorg-txt-primary" style="font-size:18px;font-weight:900;margin-top:2px;">${m.name}</div><div class="qorg-txt-accent" style="font-size:11px;font-weight:800;">📍 ${(m.wh || m.amo || 'AMO BANJARMASIN').replace(/_WH$/i, '')} • ${slide.leaders.length} Leader & Seluruh Tim</div></div></div><div class="qorg-glass-stem-v" style="height:12px;"></div><div style="width:calc(100% - 224px);height:2.5px;background:linear-gradient(90deg,rgba(2,132,199,0.35),rgba(56,189,248,0.85),rgba(2,132,199,0.35));border-radius:9999px;margin-bottom:8px;"></div><div class="qorg-full-tree-cols">${cols}</div></div>`;
    }
    const l = slide.leader, mems = slide.members || [];
    const cards = !mems.length ? `<div class="qorg-txt-secondary" style="padding:28px 60px;font-size:15px;font-weight:800;">Belum ada anggota tim di bawah ${l.name}.</div>` : mems.map(x => {
      const info = resolveMeta(x);
      return `<div onclick="openOrgUserReadOnly('${x.nik.replace(/'/g, "\\'")}')" title="Lihat User Information" class="qorg-crystal-card" style="flex:1;min-width:0;padding:11px 14px;cursor:pointer;">${avatarHtml(x.profileUrl, info.name, 52)}<div style="min-width:0;flex:1;text-align:left;"><span style="display:inline-block;padding:2px 10px;border-radius:9999px;background:#1E3A8A;color:#FFF;font-size:10px;font-weight:800;">${shortPos(x.position)}</span><div class="qorg-txt-primary" style="font-size:14.5px;font-weight:900;margin-top:3px;">${info.name}</div><div class="qorg-txt-secondary" style="font-size:11.5px;font-weight:700;">${info.sub}</div></div></div>`;
    }).join('');
    return `<div id="qorgSlideScaler" class="qorg-slide-scaler ${anim}"><div onclick="openOrgUserReadOnly('${l.nik.replace(/'/g, "\\'")}')" title="Lihat User Information" class="qorg-crystal-card is-hero-leader" style="cursor:pointer;">${avatarHtml(l.profileUrl, l.name, 74)}<div style="text-align:left;"><div style="display:flex;align-items:center;gap:8px;"><span style="padding:2.5px 12px;border-radius:9999px;background:linear-gradient(90deg,#1E3A8A,#0284C7);color:#FFF;font-size:11px;font-weight:900;">${shortPos(l.position)}</span><span class="qorg-txt-accent" style="font-size:11px;font-weight:800;">Direct Report to ${slide.manager.name}</span></div><div class="qorg-txt-primary" style="font-size:20px;font-weight:900;margin-top:3px;">${l.name}</div><div class="qorg-txt-secondary" style="font-size:12.5px;font-weight:800;">📍 Warehouse ${(l.wh || l.amo || 'BANJARMASIN').replace(/_WH$/i, '')} • 👥 ${mems.length} Anggota Tim</div></div></div><div class="qorg-glass-stem-v"></div><div class="qorg-glass-grid-box"><div style="display:grid;grid-template-columns:repeat(${Math.min(4, Math.max(2, Math.ceil(mems.length / 2)))}, minmax(275px, 1fr));gap:12px;">${cards}</div></div></div>`;
  }

  window.fitCurrentSlideToFrame = function () {
    const vp = document.getElementById('qorgScrollViewport'), fb = document.getElementById('qorgFitBox'), sc = document.getElementById('qorgSlideScaler');
    if (!vp || !fb || !sc) return;
    sc.style.transform = 'scale(1)';
    const rw = sc.offsetWidth || 1, rh = sc.offsetHeight || 1;
    const fs = Math.max(0.25, Number((Math.min(1.08, Math.min(Math.max(300, vp.clientWidth - 36) / rw, Math.max(220, vp.clientHeight - 44) / rh)) * manualZoomMultiplier).toFixed(4)));
    fb.style.width = `${Math.ceil(rw * fs)}px`; fb.style.height = `${Math.ceil(rh * fs)}px`; sc.style.transform = `scale(${fs})`;
  };

  function updateStage() {
    const fb = document.getElementById('qorgFitBox'); if (fb) fb.innerHTML = renderSlide();
    const s = presentationDeck[currentSlideIdx], ht = document.getElementById('qorgLeaderHighlightText');
    if (ht && s) ht.innerHTML = `<span style="color:#7DD3FC;">${s.highlightRole}:</span> <span style="color:#FACC15;">${s.highlightName}</span>`;
    const bg = document.getElementById('qorgInteractiveBg'); if (bg) { bg.classList.add('is-slide-pulse'); setTimeout(() => bg.classList.remove('is-slide-pulse'), 380); }
    api().syncTheme?.(); requestAnimationFrame(() => window.fitCurrentSlideToFrame());
  }

  function clearIdle() { if (idleResumeTimer) { clearTimeout(idleResumeTimer); idleResumeTimer = null; } }
  window.scheduleOrgIdleResume = function () {
    clearIdle(); if (autoplayManuallyPaused || presentationDeck.length <= 1) return;
    const sec = document.getElementById('tab-org-chart'); if (!sec || sec.classList.contains('hidden')) return;
    idleResumeTimer = setTimeout(() => {
      idleResumeTimer = null;
      if (autoplayManuallyPaused || document.getElementById('tab-org-chart')?.classList.contains('hidden')) return;
      if (document.getElementById('orgEditModal') && !document.getElementById('orgEditModal').classList.contains('hidden')) return window.scheduleOrgIdleResume();
      window.goToOrgPresentationSlide(currentSlideIdx + 1, false);
      window.startOrgTeamAutoplay(true, true);
    }, IDLE_RESUME_MS);
  };

  window.goToOrgPresentationSlide = (idx, isManual = true) => {
    if (isManual) { window.stopOrgTeamAutoplay(true, true); api().playSound?.(); }
    if (!presentationDeck.length) return;
    const total = presentationDeck.length, next = ((idx % total) + total) % total;
    slideDirection = (next >= currentSlideIdx || (currentSlideIdx === total - 1 && next === 0)) ? 'next' : 'prev';
    currentSlideIdx = next; manualZoomMultiplier = 1; updateStage();
  };
  window.nextOrgPresentationSlide = () => window.goToOrgPresentationSlide(currentSlideIdx + 1, true);
  window.prevOrgPresentationSlide = () => window.goToOrgPresentationSlide(currentSlideIdx - 1, true);
  window.toggleOrgAutoplayState = () => {
    api().playSound?.();
    if (autoplayDelayTimer || autoplaySlideTimer) { autoplayManuallyPaused = true; window.stopOrgTeamAutoplay(true, false); }
    else { autoplayManuallyPaused = false; window.startOrgTeamAutoplay(true, true); }
  };
  window.stopOrgTeamAutoplay = (byUser = true, allowIdle = true) => {
    if (autoplayDelayTimer) { clearTimeout(autoplayDelayTimer); autoplayDelayTimer = null; }
    if (autoplaySlideTimer) { clearInterval(autoplaySlideTimer); autoplaySlideTimer = null; }
    if (byUser) autoplayStoppedByUser = true;
    stopLuxuryCorporateBacksound();
    const pill = document.getElementById('qorgLeaderHighlightPill');
    if (pill) { pill.classList.remove('is-playing'); pill.classList.add('is-paused'); }
    if (byUser && allowIdle && !autoplayManuallyPaused) window.scheduleOrgIdleResume(); else if (!allowIdle) clearIdle();
  };
  window.startOrgTeamAutoplay = (reset = false, immediate = false) => {
    if (reset) { autoplayStoppedByUser = false; autoplayManuallyPaused = false; }
    if (autoplayStoppedByUser || autoplayManuallyPaused || presentationDeck.length <= 1) return;
    clearIdle(); window.stopOrgTeamAutoplay(false, false);
    const pill = document.getElementById('qorgLeaderHighlightPill');
    if (pill) { pill.classList.remove('is-paused'); pill.classList.add('is-playing'); }
    startLuxuryCorporateBacksound();
    const begin = () => {
      if (autoplayStoppedByUser || autoplayManuallyPaused) return;
      autoplaySlideTimer = setInterval(() => {
        if (autoplayStoppedByUser || autoplayManuallyPaused || document.getElementById('tab-org-chart')?.classList.contains('hidden')) return window.stopOrgTeamAutoplay(false, false);
        window.goToOrgPresentationSlide(currentSlideIdx + 1, false);
      }, 3600);
    };
    immediate ? begin() : (autoplayDelayTimer = setTimeout(begin, 3000));
  };
  window.replayOrgAutoSlide = () => { api().playSound?.(); window.startOrgTeamAutoplay(true, true); };
  window.zoomOrgChart = (d) => { window.stopOrgTeamAutoplay(true, true); api().playSound?.(); manualZoomMultiplier = Math.min(1.6, Math.max(0.7, Number((manualZoomMultiplier + d).toFixed(2)))); window.fitCurrentSlideToFrame(); };
  window.fitOrgChartToFrame = () => { window.stopOrgTeamAutoplay(true, true); api().playSound?.(); manualZoomMultiplier = 1; window.fitCurrentSlideToFrame(); };
  window.toggleOrgFullScreen = () => {
    window.stopOrgTeamAutoplay(true, true); api().playSound?.();
    const sec = document.getElementById('tab-org-chart'); if (!sec) return;
    if (!document.fullscreenElement) sec.requestFullscreen?.().catch(() => {}); else document.exitFullscreen?.().catch(() => {});
  };

  function bindShellEvents() {
    const shell = document.getElementById('qorgGlassShellRoot'); if (!shell) return;
    if (shell.dataset.bgParallaxBound !== '1') {
      shell.dataset.bgParallaxBound = '1';
      const step = () => {
        bgPointerRaf = null; const bg = document.getElementById('qorgInteractiveBg'); if (!bg) return;
        bgCurrentX += (bgTargetX - bgCurrentX) * 0.16; bgCurrentY += (bgTargetY - bgCurrentY) * 0.16;
        bg.style.setProperty('--mx', `${bgCurrentX.toFixed(1)}px`); bg.style.setProperty('--my', `${bgCurrentY.toFixed(1)}px`);
        bg.style.setProperty('--sx', `${bgSpotX.toFixed(1)}%`); bg.style.setProperty('--sy', `${bgSpotY.toFixed(1)}%`);
        if (Math.abs(bgTargetX - bgCurrentX) > 0.2 || Math.abs(bgTargetY - bgCurrentY) > 0.2) bgPointerRaf = requestAnimationFrame(step);
      };
      shell.addEventListener('pointermove', (e) => {
        const r = shell.getBoundingClientRect(); if (!r.width || !r.height) return;
        bgTargetX = (((e.clientX - r.left) / r.width) - 0.5) * 36; bgTargetY = (((e.clientY - r.top) / r.height) - 0.5) * 24;
        bgSpotX = ((e.clientX - r.left) / r.width) * 100; bgSpotY = ((e.clientY - r.top) / r.height) * 100;
        if (!bgPointerRaf) bgPointerRaf = requestAnimationFrame(step);
      }, { passive: true });
      shell.addEventListener('pointerleave', () => { bgTargetX = bgTargetY = 0; if (!bgPointerRaf) bgPointerRaf = requestAnimationFrame(step); }, { passive: true });
    }
    if (shell.dataset.idleBound !== '1') {
      shell.dataset.idleBound = '1'; let ignore = true; setTimeout(() => { ignore = false; }, 650);
      const act = (e) => {
        if ((ignore && e.type === 'mousemove') || document.getElementById('tab-org-chart')?.classList.contains('hidden')) return;
        if (e.target?.closest?.('#qorgLeaderHighlightPill')) return;
        if (autoplayDelayTimer || autoplaySlideTimer) window.stopOrgTeamAutoplay(true, true); else if (!autoplayManuallyPaused) window.scheduleOrgIdleResume();
      };
      ['mousemove','pointerdown','wheel','touchstart'].forEach(ev => shell.addEventListener(ev, act, { passive: true }));
      window.addEventListener('keydown', act, { passive: true });
    }
  }

  window.renderOrgChartDeck = function (host, users, themeAttr) {
    orgUsersByNik = new Map();
    (users || []).forEach(u => { const n = api().readColVal(u, ['nik','Nik']); if (n) orgUsersByNik.set(String(n).trim(), u); });
    const roots = buildHierarchy(users), top = roots.find(r => r.position.toUpperCase().includes('AREA MANAGER')) || roots[0];
    presentationDeck = top ? [
      { slideNumber: 1, title: `${shortPos(top.position)} — ${top.name}`, highlightName: top.name, highlightRole: shortPos(top.position), type: 'full_hierarchy', manager: top, leaders: top.children || [] },
      ...(top.children || []).map((l, i) => ({ slideNumber: i + 2, title: `${shortPos(l.position)} — ${l.name}`, highlightName: l.name, highlightRole: shortPos(l.position), type: 'leader_team', manager: top, leader: l, members: l.children || [] }))
    ] : [];
    if (!presentationDeck.length) { host.innerHTML = `<div class="qorg-glass-shell" data-qorg-theme="${themeAttr}">${buildBgHtml()}<div class="qorg-txt-secondary" style="position:relative;z-index:10;flex:1;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;">Data Structure kosong.</div></div>`; return; }
    if (currentSlideIdx >= presentationDeck.length) currentSlideIdx = 0;
    host.innerHTML = `<div id="qorgGlassShellRoot" class="qorg-glass-shell" data-qorg-theme="${themeAttr}">${buildBgHtml()}<div class="qorg-glass-summary-bar">${buildSummaryBar(users)}</div><div style="position:relative;flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden;"><button type="button" onclick="toggleOrgFullScreen()" title="Full Screen" class="qorg-mini-fs-btn"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg></button><div id="qorgScrollViewport" class="qorg-scroll-viewport"><div id="qorgFitBox" class="qorg-fit-box"></div></div><div class="qorg-bottom-slide-dock"><button type="button" onclick="prevOrgPresentationSlide()" class="qorg-bottom-slide-btn">◀</button><span class="qorg-bottom-slide-sep"></span><button type="button" onclick="nextOrgPresentationSlide()" class="qorg-bottom-slide-btn">▶</button></div></div></div>`;
    api().syncTheme?.(); updateStage(); bindShellEvents(); window.startOrgTeamAutoplay(true, false);
  };

  window.resetOrgDeckState = function () { currentSlideIdx = 0; manualZoomMultiplier = 1; autoplayStoppedByUser = false; autoplayManuallyPaused = false; };
  window.pauseOrgDeck = function () { autoplayManuallyPaused = true; window.stopOrgTeamAutoplay(true, false); };

  document.addEventListener('fullscreenchange', () => { if (document.getElementById('qorgScrollViewport')) setTimeout(() => window.fitCurrentSlideToFrame(), 140); });
  window.addEventListener('resize', () => { if (document.getElementById('tab-org-chart')?.classList.contains('flex')) window.fitCurrentSlideToFrame(); });
})();