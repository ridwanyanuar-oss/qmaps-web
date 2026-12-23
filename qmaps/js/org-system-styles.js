// =========================================================================
// QMAPS MODULE: ORG SYSTEM STYLES (SEPARATED FROM org-system.js)
// =========================================================================
(function () {
  if (window.__QMAPS_ORG_STYLES_LOADED__) return;
  window.__QMAPS_ORG_STYLES_LOADED__ = true;

  window.ensureOrgChartStyles = function () {
    if (document.getElementById('qmapsOrgTreeStyles')) return;
    const st = document.createElement('style');
    st.id = 'qmapsOrgTreeStyles';
    st.textContent = `
      @keyframes qorgFadeIn { from { opacity: 0; } to { opacity: 1; } }
      @keyframes qorgPanelGlideRight { 0%, 100% { transform: translate3d(-3.5%, 0, 0); } 50% { transform: translate3d(3.5%, 0, 0); } }
      @keyframes qorgPanelGlideLeft { 0%, 100% { transform: translate3d(3.5%, 0, 0); } 50% { transform: translate3d(-3.5%, 0, 0); } }
      @keyframes qorgLeaderHighlightPulse {
        0%, 100% { box-shadow: 0 2px 8px rgba(2,132,199,0.28), 0 0 0 1.2px rgba(250,204,21,0.65); }
        50%      { box-shadow: 0 3px 12px rgba(14,165,233,0.48), 0 0 0 1.8px rgba(250,204,21,0.95); }
      }

      .qorg-glass-shell {
        --qorg-bg-grad: linear-gradient(180deg, #E2E8F0 0%, #F8FAFC 35%, #F1F5F9 70%, #CBD5E1 100%);
        --qorg-rib-1a: #E2E8F0; --qorg-rib-1b: #FFFFFF; --qorg-rib-1c: #F8FAFC; --qorg-rib-1d: #CBD5E1;
        --qorg-rib-2a: #CBD5E1; --qorg-rib-2b: #F1F5F9; --qorg-rib-2c: #FFFFFF; --qorg-rib-2d: #E2E8F0;
        --qorg-spot-color: rgba(56,189,248,0.20);
        --qorg-summary-bg: rgba(255,255,255,0.95); --qorg-summary-border: rgba(203,213,225,0.85);
        --qorg-pill-bg: #FFFFFF; --qorg-pill-border: #E2E8F0; --qorg-pill-label: #475569; --qorg-pill-text: #1E293B;
        --qorg-card-bg: rgba(255,255,255,0.92); --qorg-card-hover-bg: #FFFFFF; --qorg-card-border: rgba(255,255,255,0.98);
        --qorg-hero-mgr-bg: linear-gradient(135deg, #FFFFFF 0%, #E0F2FE 100%);
        --qorg-hero-ldr-bg: linear-gradient(135deg, #FFFFFF 0%, #E0F2FE 100%);
        --qorg-grid-box-bg: rgba(255,255,255,0.72); --qorg-members-box-bg: rgba(255,255,255,0.78);
        --qorg-member-row-bg: #FFFFFF; --qorg-member-row-border: #E2E8F0;
        --qorg-drv-card-bg: #F0F9FF; --qorg-pair-wrap-bg: rgba(255,255,255,0.65);
        --qorg-text-primary: #0F172A; --qorg-text-secondary: #475569; --qorg-text-accent: #0369A1; --qorg-text-drv: #0D9488;
        --qorg-arrow-bg: rgba(255,255,255,0.92); --qorg-arrow-text: #1E3A5F;
        position: relative; width: 100%; height: 100%; display: flex; flex-direction: column; overflow: hidden; background: var(--qorg-bg-grad);
      }
      .qorg-glass-shell[data-qorg-theme="dark"], html.dark .qorg-glass-shell, body.dark .qorg-glass-shell, .dark .qorg-glass-shell {
        --qorg-bg-grad: linear-gradient(180deg, #020617 0%, #091326 38%, #0F172A 72%, #020617 100%);
        --qorg-rib-1a: #0B162C; --qorg-rib-1b: #1E293B; --qorg-rib-1c: #16233B; --qorg-rib-1d: #091122;
        --qorg-rib-2a: #091224; --qorg-rib-2b: #17253E; --qorg-rib-2c: #233554; --qorg-rib-2d: #0D1930;
        --qorg-spot-color: rgba(56,189,248,0.24);
        --qorg-summary-bg: rgba(15,23,42,0.95); --qorg-summary-border: rgba(56,189,248,0.28);
        --qorg-pill-bg: #1E293B; --qorg-pill-border: rgba(148,163,184,0.28); --qorg-pill-label: #CBD5E1; --qorg-pill-text: #F8FAFC;
        --qorg-card-bg: rgba(15,23,42,0.90); --qorg-card-hover-bg: #1E293B; --qorg-card-border: rgba(56,189,248,0.34);
        --qorg-hero-mgr-bg: linear-gradient(135deg, #0F172A 0%, #0C4A6E 100%);
        --qorg-hero-ldr-bg: linear-gradient(135deg, #0F172A 0%, #1E3A8A 100%);
        --qorg-grid-box-bg: rgba(15,23,42,0.72); --qorg-members-box-bg: rgba(15,23,42,0.80);
        --qorg-member-row-bg: #1E293B; --qorg-member-row-border: rgba(56,189,248,0.25);
        --qorg-drv-card-bg: #0D2A38; --qorg-pair-wrap-bg: rgba(15,23,42,0.68);
        --qorg-text-primary: #F8FAFC; --qorg-text-secondary: #CBD5E1; --qorg-text-accent: #38BDF8; --qorg-text-drv: #2DD4BF;
        --qorg-arrow-bg: rgba(15,23,42,0.92); --qorg-arrow-text: #7DD3FC;
      }

      #tab-org-chart[data-qorg-theme="dark"], html.dark #tab-org-chart, body.dark #tab-org-chart { background-color: #020617 !important; }
      #tab-org-chart[data-qorg-theme="dark"] > div > div:first-child, html.dark #tab-org-chart > div > div:first-child { background-color: #0F172A !important; border-color: #1E293B !important; color: #7DD3FC !important; }
      #tab-org-chart[data-qorg-theme="dark"] > div > div:first-child span, html.dark #tab-org-chart > div > div:first-child span { color: #7DD3FC !important; }

      #tab-org-table[data-qorg-theme="dark"], html.dark #tab-org-table, body.dark #tab-org-table { background-color: #020617 !important; color: #E2E8F0 !important; }
      #tab-org-table[data-qorg-theme="dark"] > div:first-child, html.dark #tab-org-table > div:first-child { background-color: #0F172A !important; border-color: #1E293B !important; }
      #tab-org-table[data-qorg-theme="dark"] > div:nth-child(2), html.dark #tab-org-table > div:nth-child(2) { background-color: #0B1324 !important; border-color: #1E293B !important; color: #CBD5E1 !important; }
      #tab-org-table[data-qorg-theme="dark"] > div:nth-child(2) label, html.dark #tab-org-table > div:nth-child(2) label { color: #CBD5E1 !important; }
      #tab-org-table[data-qorg-theme="dark"] > div:nth-child(2) select, html.dark #tab-org-table > div:nth-child(2) select { background-color: #0F172A !important; border-color: #334155 !important; color: #F8FAFC !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblShowingLabel, html.dark #tab-org-table #orgTblShowingLabel { color: #94A3B8 !important; }
      #tab-org-table[data-qorg-theme="dark"] > div:last-child, html.dark #tab-org-table > div:last-child { background-color: #09111F !important; border-color: #1E293B !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblHead, html.dark #tab-org-table #orgTblHead,
      #tab-org-table[data-qorg-theme="dark"] #orgTblHead th, html.dark #tab-org-table #orgTblHead th { background-color: #0F172A !important; color: #7DD3FC !important; border-color: #1E293B !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblHead th:first-child, html.dark #tab-org-table #orgTblHead th:first-child { background-color: #1E293B !important; color: #F8FAFC !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblHead th.qorg-access-th, html.dark #tab-org-table #orgTblHead th.qorg-access-th { background-color: #112240 !important; color: #38BDF8 !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody, html.dark #tab-org-table #orgTblBody,
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody tr, html.dark #tab-org-table #orgTblBody tr { background-color: #09111F !important; color: #E2E8F0 !important; border-color: #1E293B !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody tr:nth-child(even), html.dark #tab-org-table #orgTblBody tr:nth-child(even) { background-color: #0D172A !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody tr:hover, html.dark #tab-org-table #orgTblBody tr:hover { background-color: #172A46 !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody td, html.dark #tab-org-table #orgTblBody td { border-color: #1E293B !important; color: #E2E8F0 !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody td:first-child, html.dark #tab-org-table #orgTblBody td:first-child { background-color: #0F172A !important; color: #94A3B8 !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody td.qorg-col-highlight, html.dark #tab-org-table #orgTblBody td.qorg-col-highlight { background-color: rgba(16,185,129,0.12) !important; color: #6EE7B7 !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody select.qorg-scope-select, html.dark #tab-org-table #orgTblBody select.qorg-scope-select { background-color: #0C4A6E !important; border-color: #0284C7 !important; color: #E0F2FE !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody select.qorg-status-active, html.dark #tab-org-table #orgTblBody select.qorg-status-active { background-color: rgba(16,185,129,0.18) !important; border-color: rgba(52,211,153,0.45) !important; color: #6EE7B7 !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody select.qorg-status-suspended, html.dark #tab-org-table #orgTblBody select.qorg-status-suspended { background-color: rgba(244,63,94,0.20) !important; border-color: rgba(251,113,133,0.45) !important; color: #FDA4AF !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody a, html.dark #tab-org-table #orgTblBody a { color: #38BDF8 !important; }

      #orgEditModal[data-qorg-theme="dark"] > div, html.dark #orgEditModal > div { background-color: #0F172A !important; border-color: #334155 !important; }
      #orgEditModal[data-qorg-theme="dark"] form, html.dark #orgEditModal form { background-color: #0B1324 !important; color: #E2E8F0 !important; }
      #orgEditModal[data-qorg-theme="dark"] label, html.dark #orgEditModal label { color: #CBD5E1 !important; }
      #orgEditModal[data-qorg-theme="dark"] input, #orgEditModal[data-qorg-theme="dark"] select, html.dark #orgEditModal input, html.dark #orgEditModal select { background-color: #1E293B !important; border-color: #334155 !important; color: #F8FAFC !important; }
      #orgEditModal[data-qorg-theme="dark"] #editOrgAccessContainer label.qorg-perm-chip, html.dark #orgEditModal #editOrgAccessContainer label.qorg-perm-chip { background-color: #1E293B !important; border-color: #334155 !important; color: #E2E8F0 !important; }

      #orgTblGrid { font-size: 9.5px !important; line-height: 1.15 !important; }
      #orgTblGrid th, #orgTblGrid td { padding: 3px 5px !important; height: 22px; box-sizing: border-box; }
      #orgTblHead { position: sticky !important; top: 0 !important; z-index: 40 !important; }
      #orgTblHead th.qorg-freeze-th { position: sticky; top: 0; z-index: 50 !important; background-color: #D9E2EC; }
      #orgTblBody td.qorg-freeze-td { position: sticky; z-index: 10 !important; background-color: #FFFFFF; }
      #orgTblBody tr:nth-child(even) td.qorg-freeze-td { background-color: #F8FAFC; }
      #orgTblBody td.qorg-freeze-td.qorg-col-highlight { background-color: #E6F4EA; }
      #orgTblBody tr:hover td.qorg-freeze-td { background-color: #EBF4FF; }
      #orgTblGrid .qorg-freeze-end { border-right: 2px solid #64748B !important; box-shadow: 2px 0 5px -2px rgba(15,23,42,0.22); }
      #tab-org-table[data-qorg-theme="dark"] #orgTblHead th.qorg-freeze-th, html.dark #tab-org-table #orgTblHead th.qorg-freeze-th { background-color: #0F172A !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody td.qorg-freeze-td, html.dark #tab-org-table #orgTblBody td.qorg-freeze-td { background-color: #09111F !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody tr:nth-child(even) td.qorg-freeze-td, html.dark #tab-org-table #orgTblBody tr:nth-child(even) td.qorg-freeze-td { background-color: #0D172A !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody td.qorg-freeze-td.qorg-col-highlight, html.dark #tab-org-table #orgTblBody td.qorg-freeze-td.qorg-col-highlight { background-color: #0D2620 !important; }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody tr:hover td.qorg-freeze-td, html.dark #tab-org-table #orgTblBody tr:hover td.qorg-freeze-td { background-color: #172A46 !important; }

      .qorg-corporate-motion-bg { --mx: 0px; --my: 0px; --sx: 50%; --sy: 35%; position: absolute; inset: 0; pointer-events: none; z-index: 1; overflow: hidden; user-select: none; background: var(--qorg-bg-grad); contain: strict; }
      .qorg-bg-interactive-spot { position: absolute; inset: 0; background: radial-gradient(520px circle at var(--sx) var(--sy), var(--qorg-spot-color) 0%, transparent 70%); }
      .qorg-bg-pulse-wave { position: absolute; inset: 0; background: radial-gradient(circle at 50% 45%, rgba(56,189,248,0.22) 0%, transparent 60%); opacity: 0; transition: opacity 0.35s ease; }
      .qorg-corporate-motion-bg.is-slide-pulse .qorg-bg-pulse-wave { opacity: 1; }
      .qorg-corp-svg-stage { position: absolute; inset: -3% -8%; width: 116%; height: 106%; }
      .qorg-parallax-layer-1 { transform: translate3d(calc(var(--mx)*0.45), calc(var(--my)*0.35), 0); will-change: transform; }
      .qorg-parallax-layer-2 { transform: translate3d(calc(var(--mx)*-0.75), calc(var(--my)*0.50), 0); will-change: transform; }
      .qorg-parallax-layer-3 { transform: translate3d(calc(var(--mx)*0.95), calc(var(--my)*-0.55), 0); will-change: transform; }
      .qorg-parallax-layer-4 { transform: translate3d(calc(var(--mx)*-1.10), calc(var(--my)*-0.40), 0); will-change: transform; }
      .qorg-ribbon-track-1 { animation: qorgPanelGlideRight 18s ease-in-out infinite; will-change: transform; }
      .qorg-ribbon-track-2 { animation: qorgPanelGlideLeft 22s ease-in-out infinite; will-change: transform; }
      .qorg-ribbon-track-3 { animation: qorgPanelGlideRight 26s ease-in-out infinite; will-change: transform; }
      .qorg-ribbon-track-4 { animation: qorgPanelGlideLeft 20s ease-in-out infinite; will-change: transform; }

      .qorg-glass-summary-bar { position: relative; flex-shrink: 0; display: flex; flex-wrap: nowrap; align-items: center; justify-content: space-between; gap: 2.5px; padding: 3.5px 6px; overflow-x: auto; overflow-y: hidden; white-space: nowrap; scrollbar-width: none; background: var(--qorg-summary-bg); border-bottom: 1.5px solid var(--qorg-summary-border); box-shadow: 0 2px 10px rgba(15,23,42,0.06); z-index: 25; }
      .qorg-glass-summary-bar::-webkit-scrollbar { display: none; }
      .qorg-glass-stat-pill { display: inline-flex; align-items: center; flex-shrink: 0; gap: 2px; padding: 1px 4.5px; border-radius: 9999px; background: var(--qorg-pill-bg); border: 1px solid var(--qorg-pill-border); font-size: 7.8px; font-weight: 800; color: var(--qorg-pill-text); white-space: nowrap; }
      .qorg-glass-stat-pill .pos-lbl { color: var(--qorg-pill-label); }
      .qorg-leader-highlight-pill { display: inline-flex; align-items: center; flex-shrink: 0; gap: 3.5px; margin-left: auto; position: sticky; right: 0; z-index: 6; padding: 1.5px 8px; border-radius: 9999px; background: linear-gradient(90deg, #0F172A 0%, #1E3A8A 55%, #0284C7 100%); border: 1.2px solid #FACC15; color: #FFFFFF; font-size: 8px; font-weight: 900; letter-spacing: 0.02em; cursor: pointer; white-space: nowrap; }
      .qorg-leader-highlight-pill.is-playing { animation: qorgLeaderHighlightPulse 2.4s ease-in-out infinite; }
      .qorg-leader-highlight-pill.is-paused { background: linear-gradient(90deg, #1E293B 0%, #334155 100%); border-color: #38BDF8; }

      .qorg-mini-fs-btn { position: absolute; top: 6px; right: 8px; width: 24px; height: 22px; border-radius: 7px; background: var(--qorg-arrow-bg); border: 1px solid var(--qorg-card-border); box-shadow: 0 2px 8px rgba(15,23,42,0.16); color: var(--qorg-arrow-text); display: flex; align-items: center; justify-content: center; cursor: pointer; z-index: 36; padding: 0; transition: all 0.15s ease; }
      .qorg-mini-fs-btn:hover { background: #0284C7; border-color: #38BDF8; color: #FFFFFF; transform: scale(1.06); }
      .qorg-bottom-slide-dock { position: absolute; bottom: 7px; left: 50%; transform: translateX(-50%); display: inline-flex; align-items: center; gap: 4px; padding: 2px 5px; border-radius: 9999px; background: var(--qorg-arrow-bg); border: 1px solid var(--qorg-card-border); box-shadow: 0 3px 10px rgba(15,23,42,0.18); z-index: 35; }
      .qorg-bottom-slide-btn { width: 24px; height: 18px; border-radius: 9999px; background: transparent; border: none; color: var(--qorg-arrow-text); font-size: 9.5px; font-weight: 900; display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; transition: all 0.15s ease; }
      .qorg-bottom-slide-btn:hover { background: #0284C7; color: #FFFFFF; transform: scale(1.08); }
      .qorg-bottom-slide-sep { width: 1px; height: 11px; background: var(--qorg-pill-border); }

      .qorg-scroll-viewport { position: relative; z-index: 10; flex: 1; width: 100%; height: 100%; overflow: auto !important; display: grid; place-items: center; padding: 16px 16px 32px; box-sizing: border-box; scrollbar-width: thin; scrollbar-color: rgba(56,189,248,0.42) transparent; }
      .qorg-fit-box { position: relative; overflow: visible; margin: auto; }
      .qorg-slide-scaler { position: absolute; top: 0; left: 0; display: inline-flex; flex-direction: column; align-items: center; transform-origin: top left; will-change: transform; }
      .qorg-slide-scaler.anim-next, .qorg-slide-scaler.anim-prev { animation: qorgFadeIn 0.28s ease both; }

      .qorg-crystal-card { position: relative; display: flex; align-items: center; gap: 10px; padding: 9px 13px; border-radius: 18px; background: var(--qorg-card-bg); border: 1.5px solid var(--qorg-card-border); box-shadow: 0 4px 14px rgba(15,23,42,0.10); cursor: pointer; user-select: none; box-sizing: border-box; transition: transform 0.16s ease, box-shadow 0.16s ease, background 0.16s ease; }
      .qorg-crystal-card:hover { transform: translateY(-2px); background: var(--qorg-card-hover-bg); box-shadow: 0 8px 20px rgba(2,132,199,0.24), 0 0 0 2px rgba(56,189,248,0.75); }
      .qorg-crystal-card.is-hero-manager { padding: 11px 24px; border-radius: 22px; background: var(--qorg-hero-mgr-bg); border: 2px solid var(--qorg-card-border); box-shadow: 0 10px 26px rgba(14,116,144,0.18), 0 0 0 2.5px rgba(250,204,21,0.55); }
      .qorg-crystal-card.is-hero-leader { padding: 12px 22px; border-radius: 22px; background: var(--qorg-hero-ldr-bg); border: 2px solid #38BDF8; box-shadow: 0 10px 26px rgba(2,132,199,0.22), 0 0 0 2.5px rgba(250,204,21,0.55); }
      .qorg-member-row-item { display: flex; align-items: center; gap: 6px; padding: 4px 7px; border-radius: 10px; background: var(--qorg-member-row-bg); border: 1px solid var(--qorg-member-row-border); box-shadow: 0 1px 3px rgba(15,23,42,0.06); cursor: pointer; }
      .qorg-member-row-item:hover { border-color: #38BDF8; }
      .qorg-txt-primary { color: var(--qorg-text-primary); }
      .qorg-txt-secondary { color: var(--qorg-text-secondary); }
      .qorg-txt-accent { color: var(--qorg-text-accent); }
      .qorg-glass-stem-v { width: 3px; height: 16px; background: linear-gradient(180deg, rgba(2,132,199,0.85), rgba(56,189,248,0.95)); border-radius: 9999px; }
      .qorg-glass-grid-box { padding: 14px; border-radius: 24px; background: var(--qorg-grid-box-bg); border: 1.5px solid var(--qorg-card-border); box-shadow: 0 8px 24px rgba(15,23,42,0.12); }
      .qorg-full-tree-cols { display: flex; align-items: flex-start; justify-content: center; gap: 10px; }
      .qorg-full-branch-col { width: 224px; display: flex; flex-direction: column; align-items: center; }
      .qorg-full-members-box { width: 100%; display: flex; flex-direction: column; gap: 4.5px; padding: 7px; border-radius: 15px; background: var(--qorg-members-box-bg); border: 1.5px solid var(--qorg-card-border); box-shadow: 0 4px 12px rgba(15,23,42,0.08); box-sizing: border-box; }
    `;
    document.head.appendChild(st);
  };
})();
