(function() {
  if (window.__QMAPS_GIS_LAYER_STYLING_LOADED__) return;
  window.__QMAPS_GIS_LAYER_STYLING_LOADED__ = true;

  const core = () => window.__QGIS_CORE__ || {};
  const getActiveOutlets = () => (
    window.__QMAPS_ACTIVE_GIS_CONTEXT__ === 'reroute' && Array.isArray(window.__RR_ACTIVE_OUTLETS__)
      ? window.__RR_ACTIVE_OUTLETS__
      : (typeof state !== 'undefined' && Array.isArray(state.outlets) ? state.outlets : [])
  );

  const QGIS_PALETTE = [
    '#22C55E', '#38BDF8', '#6366F1', '#EAB308', '#EC4899',
    '#F97316', '#14B8A6', '#A855F7', '#EF4444', '#84CC16',
    '#06B6D4', '#F43F5E', '#8B5CF6', '#10B981', '#F59E0B'
  ];
  window.__QGIS_PALETTE__ = QGIS_PALETTE;

  window.qgisLayerStyle = window.qgisLayerStyle || {
    activeTab: 'spatial',
    symbologyMode: 'default',
    iconType: 'default',
    strokeColor: '#0F172A',
    categoryField: 'REG',
    categoryColors: {},
    categoryIcons: {},
    categoryChecked: {},
    pointSize: 5,
    opacity: 1.0,
    labelMode: 'default',
    labelField: 'Id',
    labelSize: 10,
    labelColor: '#0F172A',
    labelBuffer: true,
    liveUpdate: true,
    uniqueCount: 0
  };

  let labelLayerGroup = null;
  let styleDebounceTimer = null;
  let aiScriptLoadingPromise = null;

  function ensureAiClusterModuleLoaded() {
    if (window.__QMAPS_GIS_AI_CLUSTER_LOADED__) return Promise.resolve(true);
    if (aiScriptLoadingPromise) return aiScriptLoadingPromise;

    aiScriptLoadingPromise = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'js/gis-ai-cluster.js?v=202612291259';
      s.async = true;
      s.onload = () => resolve(true);
      s.onerror = () => {
        aiScriptLoadingPromise = null;
        resolve(false);
      };
      document.head.appendChild(s);
    });
    return aiScriptLoadingPromise;
  }

  function hashStringColor(str) {
    let h = 0;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h = ((h << 5) - h) + s.charCodeAt(i);
      h |= 0;
    }
    return QGIS_PALETTE[Math.abs(h) % QGIS_PALETTE.length];
  }

  function getActiveStyleField() {
    const cfg = window.qgisLayerStyle;
    return cfg.symbologyMode === 'categorized' ? (cfg.categoryField || 'REG') : 'Id';
  }

  function getOutletCategoryVal(outlet) {
    const fieldName = getActiveStyleField();
    if (fieldName === 'Id') return String(outlet.id ?? '-').trim();
    const { getInquiryHeaders, getInquiryColIdx, getInquiryCellValue } = core();
    if (!getInquiryHeaders) return '-';
    const headers = getInquiryHeaders();
    const cIdx = getInquiryColIdx(headers, fieldName);
    return String(getInquiryCellValue(outlet, fieldName, cIdx) || '-').trim();
  }

  window.isQgisCategoryVisible = function(outlet) {
    const cfg = window.qgisLayerStyle;
    if (!cfg) return true;
    const val = getOutletCategoryVal(outlet);
    if (cfg.categoryChecked[val] === false) return false;

    const { getInquiryHeaders, getInquiryColIdx, getInquiryCellValue } = core();
    if (!getInquiryHeaders) return true;

    if (cfg.activeTab === 'aicluster' && window.__aiClusterState) {
      const aiSt = window.__aiClusterState;
      const headers = getInquiryHeaders();

      if (aiSt.filterCol && aiSt.filterVal && aiSt.filterVal !== '__ALL__') {
        const cIdx1 = getInquiryColIdx(headers, aiSt.filterCol);
        const v1 = String(getInquiryCellValue(outlet, aiSt.filterCol, cIdx1) || '').trim();
        if (v1 !== aiSt.filterVal) return false;
      }
      if (aiSt.categoryCol && aiSt.categoryVal && aiSt.categoryVal !== '__ALL__') {
        const cIdx2 = getInquiryColIdx(headers, aiSt.categoryCol);
        const v2 = String(getInquiryCellValue(outlet, aiSt.categoryCol, cIdx2) || '').trim();
        if (v2 !== aiSt.categoryVal) return false;
      }
    }

    if (cfg.activeTab === 'spatial' && window.__spatialFilterState) {
      const spSt = window.__spatialFilterState;
      const headers = getInquiryHeaders();

      if (spSt.filterCol && spSt.filterVal && spSt.filterVal !== '__ALL__') {
        const cIdx1 = getInquiryColIdx(headers, spSt.filterCol);
        const v1 = String(getInquiryCellValue(outlet, spSt.filterCol, cIdx1) || '').trim();
        if (v1 !== spSt.filterVal) return false;
      }
      if (spSt.categoryCol && spSt.categoryVal && spSt.categoryVal !== '__ALL__') {
        const cIdx2 = getInquiryColIdx(headers, spSt.categoryCol);
        const v2 = String(getInquiryCellValue(outlet, spSt.categoryCol, cIdx2) || '').trim();
        if (v2 !== spSt.categoryVal) return false;
      }
    }

    return true;
  };

  window.resolveQgisOutletColor = function(outlet, isSpatialSel) {
    if (isSpatialSel) return '#FACC15';
    if (window.__activeAiClusterMode && window.__aiClusterState?.previewOnMap && outlet.__aiClusterTag) {
      const found = (window.__aiClusterState?.results || []).find(r => r.tagName === outlet.__aiClusterTag);
      if (found) return found.color;
    }
    const cfg = window.qgisLayerStyle;
    if (!cfg) return null;
    const val = getOutletCategoryVal(outlet);
    if (cfg.symbologyMode === 'default') {
      return cfg.categoryColors[val] || null;
    }
    if (!cfg.categoryColors[val]) {
      cfg.categoryColors[val] = hashStringColor(val);
    }
    return cfg.categoryColors[val];
  };

  window.resolveQgisOutletLabel = function(outlet) {
    const cfg = window.qgisLayerStyle;
    if (!cfg || cfg.labelMode === 'default') return null;
    if (cfg.labelMode === 'none') return '';
    const { getInquiryHeaders, getInquiryColIdx, getInquiryCellValue } = core();
    if (!getInquiryHeaders) return '';
    const headers = getInquiryHeaders();
    const cIdx = getInquiryColIdx(headers, cfg.labelField);
    const val = getInquiryCellValue(outlet, cfg.labelField, cIdx);
    return val !== undefined && val !== null && val !== '-' ? String(val) : '';
  };

  window.resolveQgisOutletIconSvg = function(outlet, customColor, isCurrentTarget) {
    const cfg = window.qgisLayerStyle;
    if (!cfg) return null;

    const val = getOutletCategoryVal(outlet);
    const chosenIcon = cfg.categoryIcons[val] || cfg.iconType || 'default';

    if (cfg.symbologyMode === 'default' && chosenIcon === 'default' && !customColor && Number(cfg.pointSize) === 5 && Number(cfg.opacity) === 1) {
      return null;
    }

    const fill = customColor || (String(outlet.kppStatus || '').toUpperCase() === 'KPP' ? '#10B981' : '#EF4444');
    const stroke = isCurrentTarget ? '#0284C7' : '#FFFFFF';
    const sz = Math.max(16, Math.round((Number(cfg.pointSize) || 5) * 4.5));
    const op = cfg.opacity !== undefined ? Number(cfg.opacity) : 1;

    if (chosenIcon === 'circle') {
      return `<svg viewBox="0 0 32 32" width="${sz}" height="${sz}" style="width:${sz}px;height:${sz}px;opacity:${op};display:block;">
        <circle cx="16" cy="16" r="11" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>
      </svg>`;
    }
    if (chosenIcon === 'pin') {
      const h = Math.round(sz * 1.15);
      return `<svg viewBox="0 0 32 36" width="${sz}" height="${h}" style="width:${sz}px;height:${h}px;opacity:${op};display:block;">
        <path d="M16 2C9.4 2 4 7.4 4 14c0 9 12 20 12 20s12-11 12-20c0-6.6-5.4-12-12-12z" fill="${fill}" stroke="${stroke}" stroke-width="2.2"/>
        <circle cx="16" cy="14" r="4.5" fill="#FFFFFF"/>
      </svg>`;
    }
    if (chosenIcon === 'diamond') {
      return `<svg viewBox="0 0 32 32" width="${sz}" height="${sz}" style="width:${sz}px;height:${sz}px;opacity:${op};display:block;">
        <polygon points="16,3 29,16 16,29 3,16" fill="${fill}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round"/>
      </svg>`;
    }
    if (chosenIcon === 'star') {
      return `<svg viewBox="0 0 32 32" width="${sz}" height="${sz}" style="width:${sz}px;height:${sz}px;opacity:${op};display:block;">
        <polygon points="16,2 20.2,11.2 30.2,12.4 22.8,19.3 24.8,29.2 16,24.2 7.2,29.2 9.2,19.3 1.8,12.4 11.8,11.2" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 44 44" width="${sz}" height="${sz}" style="width:${sz}px;height:${sz}px;opacity:${op};display:block;">
      <rect x="7" y="16" width="30" height="22" rx="2.5" fill="#FFFFFF" stroke="#1E293B" stroke-width="2"/>
      <rect x="11" y="21" width="10" height="8" rx="1.2" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.3"/>
      <rect x="24" y="21" width="9" height="16" rx="1.2" fill="${fill}" stroke="#1E293B" stroke-width="1.3"/>
      <path d="M4 15 L8 7 L36 7 L40 15 Z" fill="${fill}" stroke="#1E293B" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M4 15 Q8.5 19 13 15 Q17.5 19 22 15 Q26.5 19 31 15 Q35.5 19 40 15" fill="${fill}" stroke="#1E293B" stroke-width="1.3"/>
    </svg>`;
  };

  function renderStandaloneQgisLabels() {
    if (typeof gojekMap === 'undefined' || !gojekMap) return;
    if (!labelLayerGroup) labelLayerGroup = L.layerGroup().addTo(gojekMap);
    labelLayerGroup.clearLayers();

    const cfg = window.qgisLayerStyle;
    if (!cfg || cfg.labelMode !== 'single') return;

    const zoom = gojekMap.getZoom();
    if (zoom >= 14 || zoom < 10) return;

    const { getInquiryHeaders, getInquiryColIdx, getInquiryCellValue } = core();
    if (!getInquiryHeaders) return;

    const bounds = gojekMap.getBounds().pad(0.15);
    const headers = getInquiryHeaders();
    const cIdx = getInquiryColIdx(headers, cfg.labelField);
    const shadowCss = cfg.labelBuffer
      ? 'text-shadow: -1px -1px 0 #fff, 1px -1px 0 #fff, -1px 1px 0 #fff, 1px 1px 0 #fff, 0 1px 3px rgba(0,0,0,0.45);'
      : '';

    let count = 0;
    getActiveOutlets().forEach(o => {
      if (count >= 250) return;
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return;
      if (!window.isQgisCategoryVisible(o)) return;
      if (!bounds.contains([o.lat, o.lng])) return;

      const text = String(getInquiryCellValue(o, cfg.labelField, cIdx) || '').trim();
      if (!text || text === '-') return;
      count++;

      const lblIcon = L.divIcon({
        className: 'qgis-single-label-icon',
        iconSize: [140, 18],
        iconAnchor: [70, 22],
        html: `<div style="text-align:center;font-size:${cfg.labelSize}px;font-weight:800;color:${cfg.labelColor};opacity:${cfg.opacity};white-space:nowrap;pointer-events:none;${shadowCss}">${text}</div>`
      });
      L.marker([o.lat, o.lng], { icon: lblIcon, interactive: false, zIndexOffset: 650 }).addTo(labelLayerGroup);
    });
  }

  function applyQgisLayerStyling(forceApply = false) {
    if (!forceApply && !window.qgisLayerStyle.liveUpdate) return;
    const mapEl = document.getElementById('gojekLiveMap');
    if (mapEl && window.qgisLayerStyle.labelMode === 'single') {
      mapEl.classList.add('show-outlet-labels');
    } else if (mapEl && window.qgisLayerStyle.labelMode === 'none') {
      mapEl.classList.remove('show-outlet-labels');
    }
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
    renderStandaloneQgisLabels();
  }

  window.applyQgisLayerStyleDebounced = function() {
    if (styleDebounceTimer) clearTimeout(styleDebounceTimer);
    styleDebounceTimer = setTimeout(() => {
      applyQgisLayerStyling(false);
    }, 90);
  };

  function getPortalBoundsRect() {
    const mapBox = document.getElementById('rrMapPane') && !document.getElementById('rrEditorView')?.classList.contains('hidden')
      ? document.getElementById('rrMapPane')
      : document.getElementById('mapContainerBox');
    if (mapBox) {
      const r = mapBox.getBoundingClientRect();
      if (r.width > 120 && r.height > 120) {
        return {
          left: Math.max(4, r.left + 4),
          top: Math.max(4, r.top + 4),
          right: Math.min(window.innerWidth - 4, r.right - 4),
          bottom: Math.min(window.innerHeight - 4, r.bottom - 4)
        };
      }
    }
    const topBar = document.querySelector('.gnis-tab-bar');
    const botBar = document.getElementById('bottomStatusBar');
    const topY = topBar ? topBar.getBoundingClientRect().bottom + 4 : 56;
    const botY = botBar ? botBar.getBoundingClientRect().top - 4 : window.innerHeight - 28;
    return {
      left: 8,
      top: Math.max(40, topY),
      right: window.innerWidth - 8,
      bottom: Math.max(260, botY)
    };
  }

  window.showLayerStylingPanelBounded = function() {
    ensureLayerStylingPanelInjected();
    const panel = document.getElementById('qgisLayerStylingPanel');
    if (!panel) return;

    const titleSpan = document.getElementById('qgisLayerPanelTitle');
    if (titleSpan) {
      const hLen = core().getInquiryHeaders ? core().getInquiryHeaders().length : 16;
      const pName = window.__RR_ACTIVE_PROJECT_NAME__ || 'Reroute_Project';
      titleSpan.innerHTML = `<span class="text-sky-600 mr-1">⁙</span>${pName} (${hLen} Kolom)`;
    }

    const bounds = getPortalBoundsRect();
    const maxAvailW = Math.max(240, bounds.right - bounds.left);
    const maxAvailH = Math.max(240, bounds.bottom - bounds.top);

    panel.classList.remove('hidden');
    panel.classList.add('flex');

    if (!panel.dataset.userPositioned) {
      const defaultW = Math.min(340, maxAvailW);
      panel.style.right = 'auto';
      panel.style.left = `${Math.max(bounds.left, bounds.right - defaultW)}px`;
      panel.style.top = `${bounds.top}px`;
      panel.style.width = `${defaultW}px`;
      panel.style.height = `${maxAvailH}px`;
    } else {
      const curRect = panel.getBoundingClientRect();
      const clampedW = Math.min(curRect.width, maxAvailW);
      const clampedH = Math.min(curRect.height, maxAvailH);
      const clampedL = Math.max(bounds.left, Math.min(bounds.right - clampedW, curRect.left));
      const clampedT = Math.max(bounds.top, Math.min(bounds.bottom - clampedH, curRect.top));
      panel.style.left = `${clampedL}px`;
      panel.style.top = `${clampedT}px`;
      panel.style.width = `${clampedW}px`;
      panel.style.height = `${clampedH}px`;
    }
  };

  function buildCategorizedQgisTableHtml() {
    const cfg = window.qgisLayerStyle;
    const activeField = getActiveStyleField();
    const isDefaultIdMode = cfg.symbologyMode === 'default';
    const { getInquiryHeaders, getInquiryColIdx, getInquiryCellValue } = core();
    const headers = getInquiryHeaders ? getInquiryHeaders() : [];
    const cIdx = getInquiryColIdx ? getInquiryColIdx(headers, activeField) : -1;
    const uniqueSet = new Set();

    getActiveOutlets().forEach(o => {
      const val = isDefaultIdMode
        ? String(o.id ?? '-').trim()
        : String((getInquiryCellValue ? getInquiryCellValue(o, activeField, cIdx) : '-') || '-').trim();
      uniqueSet.add(val);
      if (!isDefaultIdMode && !cfg.categoryColors[val]) {
        cfg.categoryColors[val] = hashStringColor(val);
      }
      if (cfg.categoryChecked[val] === undefined) {
        cfg.categoryChecked[val] = true;
      }
    });

    const entries = Array.from(uniqueSet).sort((a, b) => a.localeCompare(b));
    cfg.uniqueCount = entries.length;
    const allChecked = entries.length > 0 && entries.every(val => cfg.categoryChecked[val] !== false);
    const visibleEntries = entries.slice(0, 500);

    return `
      <div class="flex-1 min-h-0 border border-slate-300 bg-white rounded-xs overflow-y-auto">
        <table class="w-full border-collapse text-[9.5px]">
          <thead class="sticky top-0 z-10 bg-[#E2E8F0] text-slate-700 font-bold border-b border-slate-300">
            <tr>
              <th class="w-6 px-1 py-0.5 text-center border-r border-slate-300" title="Select / Unselect All">
                <input type="checkbox" ${allChecked ? 'checked' : ''}
                  onchange="window.toggleAllQgisCategoryItems(this.checked)" class="w-3 h-3 cursor-pointer align-middle" />
              </th>
              <th class="px-1.5 py-0.5 text-left border-r border-slate-300">${activeField}</th>
              <th class="w-9 px-1 py-0.5 text-center border-r border-slate-300">Color</th>
              <th class="w-[72px] px-1 py-0.5 text-center">Icon</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            ${visibleEntries.length === 0
              ? `<tr><td colspan="4" class="py-6 text-center text-slate-400">Tidak ada data pada kolom ${activeField}</td></tr>`
              : visibleEntries.map(val => {
                  const safeVal = val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                  const isChk = cfg.categoryChecked[val] !== false;
                  const rowIcon = cfg.categoryIcons[val] || 'default';
                  const rowColor = cfg.categoryColors[val] || '#10B981';
                  return `
                    <tr class="hover:bg-blue-50/80 ${!isChk ? 'opacity-50 bg-slate-50' : ''}">
                      <td class="px-1 py-0.5 text-center border-r border-slate-200">
                        <input type="checkbox" ${isChk ? 'checked' : ''}
                          onchange="window.toggleSingleQgisCategoryItem('${safeVal}', this.checked)" class="w-3 h-3 cursor-pointer align-middle" />
                      </td>
                      <td class="px-1.5 py-0.5 font-semibold text-slate-800 border-r border-slate-200 truncate max-w-[115px]" title="${val}">
                        ${val}
                      </td>
                      <td class="px-1 py-0.5 text-center border-r border-slate-200">
                        <input type="color" value="${rowColor}"
                          oninput="window.qgisLayerStyle.categoryColors['${safeVal}']=this.value; window.applyQgisLayerStyleDebounced();"
                          onchange="window.qgisLayerStyle.categoryColors['${safeVal}']=this.value; window.applyQgisLayerStyleFromUi();"
                          class="w-5 h-4 p-0 border border-slate-300 rounded-xs bg-transparent cursor-pointer align-middle" />
                      </td>
                      <td class="px-1 py-0.5 text-center">
                        <select onchange="window.qgisLayerStyle.categoryIcons['${safeVal}']=this.value; window.applyQgisLayerStyleFromUi();"
                          style="background-color:#ffffff;color:#0f172a;"
                          class="w-full px-1 py-0 bg-white border border-slate-300 rounded-xs text-[9px] font-semibold text-slate-800 cursor-pointer">
                          <option value="default" ${rowIcon === 'default' ? 'selected' : ''}>🏪 Store</option>
                          <option value="circle" ${rowIcon === 'circle' ? 'selected' : ''}>⚪ Circle</option>
                          <option value="pin" ${rowIcon === 'pin' ? 'selected' : ''}>📍 Pin</option>
                          <option value="diamond" ${rowIcon === 'diamond' ? 'selected' : ''}>💠 Diamond</option>
                          <option value="star" ${rowIcon === 'star' ? 'selected' : ''}>⭐ Star</option>
                        </select>
                      </td>
                    </tr>
                  `;
                }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  window.toggleAllQgisCategoryItems = function(checked) {
    const cfg = window.qgisLayerStyle;
    const activeField = getActiveStyleField();
    const isDefaultIdMode = cfg.symbologyMode === 'default';
    const { getInquiryHeaders, getInquiryColIdx, getInquiryCellValue } = core();
    const headers = getInquiryHeaders ? getInquiryHeaders() : [];
    const cIdx = getInquiryColIdx ? getInquiryColIdx(headers, activeField) : -1;

    getActiveOutlets().forEach(o => {
      const val = isDefaultIdMode
        ? String(o.id ?? '-').trim()
        : String((getInquiryCellValue ? getInquiryCellValue(o, activeField, cIdx) : '-') || '-').trim();
      cfg.categoryChecked[val] = Boolean(checked);
    });
    window.renderQgisStyleTabBody();
    window.applyQgisLayerStyleFromUi();
  };

  window.toggleSingleQgisCategoryItem = function(val, checked) {
    window.qgisLayerStyle.categoryChecked[val] = Boolean(checked);
    window.renderQgisStyleTabBody();
    window.applyQgisLayerStyleFromUi();
  };

  function attachPanelResizeAndDrag(panelEl) {
    if (!panelEl || panelEl.dataset.resizeAttached) return;
    panelEl.dataset.resizeAttached = '1';

    let actionState = null;

    const getClientXY = (ev) => {
      const src = (ev.touches && ev.touches[0]) || ev;
      return { x: src.clientX, y: src.clientY };
    };

    const startAction = (type, ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const pt = getClientXY(ev);
      const rect = panelEl.getBoundingClientRect();
      panelEl.dataset.userPositioned = '1';
      panelEl.style.right = 'auto';
      panelEl.style.left = `${rect.left}px`;
      panelEl.style.top = `${rect.top}px`;
      panelEl.style.width = `${rect.width}px`;
      panelEl.style.height = `${rect.height}px`;
      actionState = {
        type, startX: pt.x, startY: pt.y,
        startLeft: rect.left, startTop: rect.top, startW: rect.width, startH: rect.height
      };
    };

    const onMove = (ev) => {
      if (!actionState) return;
      const pt = getClientXY(ev);
      const dx = pt.x - actionState.startX;
      const dy = pt.y - actionState.startY;
      const bounds = getPortalBoundsRect();
      const minW = 240, minH = 220;

      if (actionState.type === 'drag') {
        const nextL = Math.max(bounds.left, Math.min(bounds.right - actionState.startW, actionState.startLeft + dx));
        const nextT = Math.max(bounds.top, Math.min(bounds.bottom - actionState.startH, actionState.startTop + dy));
        panelEl.style.left = `${nextL}px`;
        panelEl.style.top = `${nextT}px`;
        return;
      }

      if (actionState.type.includes('e')) {
        panelEl.style.width = `${Math.max(minW, Math.min(bounds.right - actionState.startLeft, actionState.startW + dx))}px`;
      }
      if (actionState.type.includes('w')) {
        const rawW = actionState.startW - dx;
        const nextL = actionState.startLeft + dx;
        if (rawW >= minW && nextL >= bounds.left) {
          panelEl.style.width = `${rawW}px`;
          panelEl.style.left = `${nextL}px`;
        }
      }
      if (actionState.type.includes('s')) {
        panelEl.style.height = `${Math.max(minH, Math.min(bounds.bottom - actionState.startTop, actionState.startH + dy))}px`;
      }
      if (actionState.type.includes('n')) {
        const rawH = actionState.startH - dy;
        const nextT = actionState.startTop + dy;
        if (rawH >= minH && nextT >= bounds.top) {
          panelEl.style.height = `${rawH}px`;
          panelEl.style.top = `${nextT}px`;
        }
      }
    };

    const onEnd = () => { actionState = null; };

    const dragHandle = panelEl.querySelector('[data-panel-drag]');
    if (dragHandle) {
      dragHandle.addEventListener('mousedown', (e) => startAction('drag', e));
      dragHandle.addEventListener('touchstart', (e) => startAction('drag', e), { passive: false });
    }

    panelEl.querySelectorAll('[data-resize-dir]').forEach(handle => {
      const dir = handle.dataset.resizeDir;
      handle.addEventListener('mousedown', (e) => startAction(dir, e));
      handle.addEventListener('touchstart', (e) => startAction(dir, e), { passive: false });
    });

    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchend', onEnd);
    window.addEventListener('resize', () => {
      if (!panelEl.classList.contains('hidden')) window.showLayerStylingPanelBounded();
    });
  }

  function ensureLayerStylingPanelInjected() {
    if (document.getElementById('qgisLayerStylingPanel')) return;
    const headersLen = core().getInquiryHeaders ? core().getInquiryHeaders().length : 16;
    const projectName = window.__RR_ACTIVE_PROJECT_NAME__ || 'Reroute_Project';
    const selectedSize = window.spatialSelectedIds ? window.spatialSelectedIds.size : 0;

    const panelHtml = `
      <div id="qgisLayerStylingPanel"
        style="width: 340px; height: 520px; top: 56px; right: 16px;"
        class="hidden fixed z-[9990] bg-[#F0F0F0] border border-slate-400 rounded-xs shadow-2xl text-[10px] text-slate-800 select-none flex flex-col overflow-hidden">
        
        <div data-resize-dir="n" title="Tarik tepi atas" class="absolute top-0 left-3 right-3 h-1.5 cursor-ns-resize z-30 hover:bg-sky-400/40"></div>
        <div data-resize-dir="s" title="Tarik tepi bawah" class="absolute bottom-0 left-3 right-3 h-1.5 cursor-ns-resize z-30 hover:bg-sky-400/40"></div>
        <div data-resize-dir="w" title="Tarik tepi kiri" class="absolute top-3 bottom-3 left-0 w-1.5 cursor-ew-resize z-30 hover:bg-sky-400/40"></div>
        <div data-resize-dir="e" title="Tarik tepi kanan" class="absolute top-3 bottom-3 right-0 w-1.5 cursor-ew-resize z-30 hover:bg-sky-400/40"></div>
        <div data-resize-dir="nw" title="Tarik sudut kiri atas" class="absolute top-0 left-0 w-3.5 h-3.5 cursor-nwse-resize z-40 hover:bg-amber-400/60"></div>
        <div data-resize-dir="ne" title="Tarik sudut kanan atas" class="absolute top-0 right-0 w-3.5 h-3.5 cursor-nesw-resize z-40 hover:bg-amber-400/60"></div>
        <div data-resize-dir="sw" title="Tarik sudut kiri bawah" class="absolute bottom-0 left-0 w-3.5 h-3.5 cursor-nesw-resize z-40 hover:bg-amber-400/60 flex items-end justify-start p-0.5 text-[7px] text-slate-500">◣</div>
        <div data-resize-dir="se" title="Tarik sudut kanan bawah" class="absolute bottom-0 right-0 w-3.5 h-3.5 cursor-nwse-resize z-40 hover:bg-amber-400/60 flex items-end justify-end p-0.5 text-[7px] text-slate-500">◢</div>

        <div data-panel-drag="1" title="Geser untuk memindahkan posisi panel"
          class="bg-[#2B547E] text-white px-2.5 py-1 flex items-center justify-between shrink-0 cursor-move">
          <div class="flex items-center gap-1.5 font-bold text-[10.5px] truncate">
            <span>🎨</span>
            <span class="truncate">GIS Spatial &amp; Layer Styling</span>
          </div>
          <button type="button" onmousedown="event.stopPropagation()" onclick="closeQgisLayerStylingPanel()"
            class="w-4 h-4 rounded-xs bg-rose-600 hover:bg-rose-700 text-white font-bold text-[9px] flex items-center justify-center cursor-pointer shrink-0">
            ✕
          </button>
        </div>

        <div class="px-1.5 py-1 border-b border-slate-300 bg-[#F8FAFC] shrink-0">
          <div class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-[9.5px] text-slate-700 flex items-center justify-between gap-1 truncate">
            <span id="qgisLayerPanelTitle" class="truncate"><span class="text-sky-600 mr-1">⁙</span>${projectName} (${headersLen} Kolom)</span>
            <span class="text-[8.5px] font-mono text-amber-800 bg-amber-100 px-1 rounded-xs shrink-0">Sel: <b id="panelSpatialSelectedCount">${selectedSize}</b></span>
          </div>
        </div>

        <div class="flex-1 min-h-0 flex overflow-hidden">
          <div class="w-8 bg-[#4A5568] flex flex-col items-center py-1.5 gap-1.5 shrink-0">
            <button type="button" id="qgisStyleTabSymbology" onclick="switchQgisStyleTab('symbology')" title="Symbology (Default Q-Maps / Categorized)"
              class="w-6 h-6 rounded-xs flex items-center justify-center text-xs cursor-pointer transition text-slate-200 hover:bg-white/10">
              🖌️
            </button>
            <button type="button" id="qgisStyleTabLabels" onclick="switchQgisStyleTab('labels')" title="Labels (Label Kolom)"
              class="w-6 h-6 rounded-xs flex items-center justify-center text-xs cursor-pointer transition text-slate-200 hover:bg-white/10">
              🏷️
            </button>
            <button type="button" id="qgisStyleTabSpatial" onclick="switchQgisStyleTab('spatial')" title="Spatial Selection Tools"
              class="w-6 h-6 rounded-xs flex items-center justify-center text-xs cursor-pointer transition text-slate-200 hover:bg-white/10">
              ⬠
            </button>
            <button type="button" id="qgisStyleTabAiCluster" onclick="switchQgisStyleTab('aicluster')" title="AI Route & Territory Simulation (4D Printing & SHP)"
              class="w-6 h-6 rounded-xs flex items-center justify-center text-xs cursor-pointer transition text-slate-200 hover:bg-white/10">
              🤖
            </button>
          </div>

          <div id="qgisStyleBodyContent" class="flex-1 min-w-0 min-h-0 p-1.5 flex flex-col gap-1.5 bg-[#F4F4F4] overflow-hidden"></div>
        </div>

        <div class="bg-[#E2E8F0] border-t border-slate-300 px-2 py-1 flex items-center justify-between gap-1.5 shrink-0 text-[9.5px]">
          <label class="inline-flex items-center gap-1 font-medium text-slate-700 cursor-pointer truncate">
            <input type="checkbox" id="qgisLiveUpdateChk" checked
              onchange="window.qgisLayerStyle.liveUpdate=this.checked; if(this.checked) window.applyQgisLayerStyleFromUi(true);"
              class="w-3 h-3" />
            <span>Live update</span>
            <span id="qgisFooterUniqueCount" class="text-[9px] font-normal text-slate-500"></span>
          </label>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" onclick="resetQgisLayerStyle()"
              class="px-1.5 py-0.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-xs font-semibold text-[9px] text-slate-700 cursor-pointer">
              Reset
            </button>
            <button type="button" onclick="window.applyQgisLayerStyleFromUi(true)"
              class="px-2 py-0.5 bg-[#2B547E] hover:bg-[#1E3A5F] text-white rounded-xs font-semibold text-[9px] cursor-pointer">
              Apply
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', panelHtml);

    const panelEl = document.getElementById('qgisLayerStylingPanel');
    attachPanelResizeAndDrag(panelEl);

    if (typeof gojekMap !== 'undefined' && gojekMap) {
      gojekMap.on('moveend zoomend', () => {
        if (window.qgisLayerStyle.labelMode === 'single') {
          renderStandaloneQgisLabels();
        }
      });
    }
  }

  window.renderQgisStyleTabBody = function() {
    const body = document.getElementById('qgisStyleBodyContent');
    if (!body) return;

    const cfg = window.qgisLayerStyle;
    const headers = core().getInquiryHeaders ? core().getInquiryHeaders() : [];

    ['Symbology', 'Labels', 'Spatial', 'AiCluster'].forEach(key => {
      const btn = document.getElementById(`qgisStyleTab${key}`);
      const isAct = cfg.activeTab === key.toLowerCase();
      if (btn) {
        btn.classList.toggle('bg-white/25', isAct);
        btn.classList.toggle('text-amber-300', isAct);
        btn.classList.toggle('text-slate-200', !isAct);
      }
    });

    if (cfg.activeTab === 'symbology') {
      const isCategorized = cfg.symbologyMode === 'categorized';
      const tableHtml = buildCategorizedQgisTableHtml();
      const footerCountEl = document.getElementById('qgisFooterUniqueCount');
      if (footerCountEl) footerCountEl.textContent = `(${cfg.uniqueCount})`;

      body.innerHTML = `
        <div class="shrink-0">
          <select onchange="window.onQgisSymbologyModeChanged(this.value)"
            style="background-color:#ffffff;color:#0f172a;"
            class="w-full px-1.5 py-0.5 bg-white border border-slate-400 rounded-xs font-bold text-[10px] text-slate-900 cursor-pointer">
            <option value="default" ${!isCategorized ? 'selected' : ''}>Default Q-Maps</option>
            <option value="categorized" ${isCategorized ? 'selected' : ''}>Categorized</option>
          </select>
        </div>

        ${isCategorized ? `
          <div class="grid grid-cols-4 items-center gap-1.5 shrink-0 text-[9.5px]">
            <span class="font-bold text-slate-700">Filter</span>
            <select onchange="window.onQgisCategoryFieldChanged(this.value)"
              style="background-color:#ffffff;color:#0f172a;"
              class="col-span-3 w-full px-1.5 py-0.5 bg-white border border-amber-400 rounded-xs font-bold text-[9.5px] text-slate-900 cursor-pointer">
              ${headers.map(h => `<option value="${h}" ${cfg.categoryField === h ? 'selected' : ''}>abc  ${h}</option>`).join('')}
            </select>
          </div>
        ` : ''}

        <div class="grid grid-cols-4 items-center gap-1.5 shrink-0 text-[9.5px]">
          <span class="font-bold text-slate-700">Label</span>
          <select onchange="window.onQgisQuickLabelChanged(this.value)"
            style="background-color:#ffffff;color:#0f172a;"
            class="col-span-3 w-full px-1.5 py-0.5 bg-white border border-sky-400 rounded-xs font-semibold text-[9.5px] text-slate-900 cursor-pointer">
            <option value="__DEFAULT__" ${cfg.labelMode === 'default' ? 'selected' : ''}>Default (Id / Zoom ≥ 16)</option>
            <option value="__NONE__" ${cfg.labelMode === 'none' ? 'selected' : ''}>No Labels (Sembunyikan)</option>
            ${headers.map(h => `<option value="${h}" ${cfg.labelMode === 'single' && cfg.labelField === h ? 'selected' : ''}>abc  ${h}</option>`).join('')}
          </select>
        </div>

        <div class="grid grid-cols-4 items-center gap-1.5 pt-1 border-t border-slate-300 shrink-0 text-[9.5px]">
          <span class="font-semibold text-slate-600">Size</span>
          <input type="range" min="3" max="12" step="0.5" value="${cfg.pointSize}"
            oninput="window.qgisLayerStyle.pointSize=Number(this.value); document.getElementById('qgisSizeVal').textContent=this.value+' px'; window.applyQgisLayerStyleDebounced();"
            class="col-span-2 w-full h-3.5" />
          <span id="qgisSizeVal" class="font-mono text-right font-semibold text-[9px]">${cfg.pointSize} px</span>
        </div>

        <div class="grid grid-cols-4 items-center gap-1.5 pb-1 border-b border-slate-300 shrink-0 text-[9.5px]">
          <span class="font-semibold text-slate-600">Opacity</span>
          <input type="range" min="0.1" max="1" step="0.05" value="${cfg.opacity}"
            oninput="window.qgisLayerStyle.opacity=Number(this.value); document.getElementById('qgisOpVal').textContent=Math.round(this.value*100)+'%'; window.applyQgisLayerStyleDebounced();"
            class="col-span-2 w-full h-3.5" />
          <span id="qgisOpVal" class="font-mono text-right font-semibold text-[9px]">${Math.round(cfg.opacity * 100)}%</span>
        </div>

        ${tableHtml}
      `;
    } else if (cfg.activeTab === 'labels') {
      const footerCountEl = document.getElementById('qgisFooterUniqueCount');
      if (footerCountEl) footerCountEl.textContent = '';

      body.innerHTML = `
        <div class="space-y-1.5 overflow-y-auto flex-1 pr-0.5 text-[9.5px]">
          <div class="space-y-0.5">
            <div class="text-[9px] font-bold text-slate-600 uppercase">Mode Label Peta</div>
            <select onchange="window.qgisLayerStyle.labelMode=this.value; window.renderQgisStyleTabBody(); window.applyQgisLayerStyleFromUi();"
              style="background-color:#ffffff;color:#0f172a;"
              class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-900">
              <option value="default" ${cfg.labelMode === 'default' ? 'selected' : ''}>Default Labels (Zoom ≥ 16)</option>
              <option value="single" ${cfg.labelMode === 'single' ? 'selected' : ''}>Single Labels (Tampil Terus)</option>
              <option value="none" ${cfg.labelMode === 'none' ? 'selected' : ''}>No Labels (Sembunyikan)</option>
            </select>
          </div>

          <div class="grid grid-cols-3 items-center gap-1.5">
            <span class="font-semibold text-slate-600">Label Kolom (${headers.length})</span>
            <select onchange="window.onQgisLabelFieldChanged(this.value)"
              style="background-color:#ffffff;color:#0f172a;"
              class="col-span-2 w-full px-1.5 py-0.5 bg-white border border-blue-500 rounded-xs font-semibold text-slate-900">
              ${headers.map((h, i) => `<option value="${h}" ${cfg.labelField === h ? 'selected' : ''}>${i + 1}. ${h}</option>`).join('')}
            </select>
          </div>

          <div class="grid grid-cols-3 items-center gap-1.5">
            <span class="font-semibold text-slate-600">Font Size</span>
            <input type="number" min="7" max="22" value="${cfg.labelSize}"
              oninput="window.qgisLayerStyle.labelSize=Number(this.value)||10; window.applyQgisLayerStyleDebounced();"
              onchange="window.qgisLayerStyle.labelSize=Number(this.value)||10; window.applyQgisLayerStyleFromUi();"
              class="col-span-2 w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-900" />
          </div>

          <div class="grid grid-cols-3 items-center gap-1.5">
            <span class="font-semibold text-slate-600">Text Color</span>
            <input type="color" value="${cfg.labelColor}"
              oninput="window.qgisLayerStyle.labelColor=this.value; window.applyQgisLayerStyleDebounced();"
              onchange="window.qgisLayerStyle.labelColor=this.value; window.applyQgisLayerStyleFromUi();"
              class="col-span-2 w-full h-6 bg-white border border-slate-300 rounded-xs cursor-pointer" />
          </div>

          <label class="inline-flex items-center gap-1 font-medium text-slate-700 cursor-pointer pt-0.5">
            <input type="checkbox" ${cfg.labelBuffer ? 'checked' : ''}
              onchange="window.qgisLayerStyle.labelBuffer=this.checked; window.applyQgisLayerStyleFromUi();" class="w-3 h-3" />
            <span>Text Buffer (Outline Putih)</span>
          </label>
        </div>
      `;
    } else if (cfg.activeTab === 'aicluster') {
      if (typeof window.renderAiClusterTabContent === 'function') {
        window.renderAiClusterTabContent(body, headers);
      } else {
        body.innerHTML = `<div class="flex-1 flex items-center justify-center text-[9.5px] font-bold text-slate-500">⏳ Memuat modul AI Cluster & 4D Engine...</div>`;
        ensureAiClusterModuleLoaded().then(ok => {
          if (ok && window.qgisLayerStyle.activeTab === 'aicluster') {
            if (typeof window.triggerAiBiometricPulse === 'function') window.triggerAiBiometricPulse(0.75, 1.15);
            window.renderQgisStyleTabBody();
          }
        });
      }
    } else if (typeof window.renderSpatialTabContent === 'function') {
      window.renderSpatialTabContent(body, headers);
    }

    if (core().updateSpatialSelectionBadge) core().updateSpatialSelectionBadge();
  };

  window.onQgisSymbologyModeChanged = async function(mode) {
    window.qgisLayerStyle.symbologyMode = mode;
    window.qgisLayerStyle.categoryChecked = {};
    if (mode === 'categorized' && core().ensureFull81ColumnsReady) {
      await core().ensureFull81ColumnsReady();
    }
    window.renderQgisStyleTabBody();
    window.applyQgisLayerStyleFromUi();
  };

  window.onQgisCategoryFieldChanged = async function(colName) {
    window.qgisLayerStyle.categoryField = colName;
    window.qgisLayerStyle.categoryChecked = {};
    if (core().ensureFull81ColumnsReady) await core().ensureFull81ColumnsReady();
    window.renderQgisStyleTabBody();
    window.applyQgisLayerStyleFromUi();
  };

  window.onQgisQuickLabelChanged = async function(val) {
    if (val === '__DEFAULT__') {
      window.qgisLayerStyle.labelMode = 'default';
    } else if (val === '__NONE__') {
      window.qgisLayerStyle.labelMode = 'none';
    } else {
      window.qgisLayerStyle.labelMode = 'single';
      window.qgisLayerStyle.labelField = val;
      if (core().ensureFull81ColumnsReady) await core().ensureFull81ColumnsReady();
    }
    window.applyQgisLayerStyleFromUi();
  };

  window.onQgisLabelFieldChanged = async function(colName) {
    window.qgisLayerStyle.labelField = colName;
    if (window.qgisLayerStyle.labelMode === 'default') {
      window.qgisLayerStyle.labelMode = 'single';
    }
    if (core().ensureFull81ColumnsReady) await core().ensureFull81ColumnsReady();
    window.renderQgisStyleTabBody();
    window.applyQgisLayerStyleFromUi();
  };

  window.switchQgisStyleTab = async function(tabName) {
    window.qgisLayerStyle.activeTab = tabName;
    if (tabName === 'aicluster') {
      await ensureAiClusterModuleLoaded();
      if (typeof window.triggerAiBiometricPulse === 'function') {
        window.triggerAiBiometricPulse(0.75, 1.15);
      }
    }
    if (((tabName === 'symbology' && window.qgisLayerStyle.symbologyMode === 'categorized') || tabName === 'aicluster') && core().ensureFull81ColumnsReady) {
      await core().ensureFull81ColumnsReady();
    }
    window.renderQgisStyleTabBody();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
  };

  window.applyQgisLayerStyleFromUi = function(force = false) {
    applyQgisLayerStyling(force);
  };

  window.resetQgisLayerStyle = function() {
    window.qgisLayerStyle.symbologyMode = 'default';
    window.qgisLayerStyle.categoryChecked = {};
    window.qgisLayerStyle.categoryColors = {};
    window.qgisLayerStyle.categoryIcons = {};
    window.qgisLayerStyle.labelMode = 'default';
    window.qgisLayerStyle.pointSize = 5;
    window.qgisLayerStyle.opacity = 1.0;
    window.qgisLayerStyle.labelSize = 10;
    window.qgisLayerStyle.labelColor = '#0F172A';
    if (typeof window.clearSpatialTabFilter === 'function') window.clearSpatialTabFilter(false);
    if (typeof window.clearAiClusterOverlay === 'function') window.clearAiClusterOverlay(false);
    applyQgisLayerStyling(true);
  };

  // =========================================================================
  // AUTO-RESET SPATIAL BLOCK & OBSERVER TAB REROUTE PROJECT
  // =========================================================================
  function isLiveMapTabActive() {
    const rrTab = document.getElementById('tab-reroute');
    const rrEditor = document.getElementById('rrEditorView');
    return Boolean(
      rrTab && !rrTab.classList.contains('hidden') &&
      rrEditor && !rrEditor.classList.contains('hidden')
    );
  }

  function hideLayerStylingPanelOnly() {
    const panel = document.getElementById('qgisLayerStylingPanel');
    if (panel) {
      panel.classList.add('hidden');
      panel.classList.remove('flex');
    }
  }

  function resetSpatialBlockAndHidePanel() {
    if (core().hasActiveSpatialBlock && core().hasActiveSpatialBlock() && typeof window.__spatialClearImpl === 'function') {
      window.__spatialClearImpl();
    }
    hideLayerStylingPanelOnly();
  }

  function syncLayerStylingPanelWithMapTab() {
    if (!isLiveMapTabActive()) {
      resetSpatialBlockAndHidePanel();
    } else {
      hideLayerStylingPanelOnly();
      applyQgisLayerStyling(true);
    }
  }

  const mapTabObserverTarget = document.getElementById('tab-reroute');
  if (mapTabObserverTarget && typeof MutationObserver !== 'undefined') {
    const mapVisibilityObserver = new MutationObserver(() => {
      syncLayerStylingPanelWithMapTab();
    });
    mapVisibilityObserver.observe(mapTabObserverTarget, {
      attributes: true,
      attributeFilter: ['class', 'style']
    });
  }

  document.addEventListener('pointerdown', (e) => {
    if (core().isDrawingActive && core().isDrawingActive()) return;

    const attrModal = document.getElementById('spatialAttrModal');
    if (attrModal && !attrModal.classList.contains('hidden')) return;

    const clickedInsidePanel = Boolean(e.target.closest('#qgisLayerStylingPanel'));
    const clickedGisBtn = Boolean(e.target.closest('#gisMenuWrap, #rrOpenGisPanelBtn'));
    const clickedToast = Boolean(e.target.closest('#toastBox'));

    if (!clickedInsidePanel && !clickedGisBtn && !clickedToast) {
      if (window.__activeAiClusterMode) return;
      if (core().hasActiveSpatialBlock && core().hasActiveSpatialBlock() && typeof window.__spatialClearImpl === 'function') {
        window.__spatialClearImpl();
      }
      hideLayerStylingPanelOnly();
    }
  }, true);

  window.closeQgisLayerStylingPanel = function() {
    resetSpatialBlockAndHidePanel();
  };

  const origToggleMapDrawer = window.toggleMapLeftDrawer;
  if (typeof origToggleMapDrawer === 'function') {
    window.toggleMapLeftDrawer = function(...args) {
      const res = origToggleMapDrawer.apply(this, args);
      const drawer = document.getElementById('mapLeftControlDrawer');
      if (drawer && drawer.style.transform && drawer.style.transform.includes('-44px')) {
        resetSpatialBlockAndHidePanel();
      }
      return res;
    };
  }

  window.__spatialOpenStyleImpl = async function() {
    if (!isLiveMapTabActive()) return;
    const panel = document.getElementById('qgisLayerStylingPanel');
    if (panel && !panel.classList.contains('hidden')) {
      resetSpatialBlockAndHidePanel();
      return;
    }
    if ((!window.spatialSelectedIds || window.spatialSelectedIds.size === 0) && !window.__activeAiClusterMode) {
      window.qgisLayerStyle.activeTab = 'spatial';
    }
    window.showLayerStylingPanelBounded();
    window.renderQgisStyleTabBody();
    if (core().ensureFull81ColumnsReady) await core().ensureFull81ColumnsReady();
    window.renderQgisStyleTabBody();
  };
  window.openQgisLayerStylingPanel = window.__spatialOpenStyleImpl;
})();