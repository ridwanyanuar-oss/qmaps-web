(function() {
  if (window.__QMAPS_GIS_SPATIAL_TABLE_LOADED__) return;
  window.__QMAPS_GIS_SPATIAL_TABLE_LOADED__ = true;

  const ADMIN_AUTH_TOKEN = 'QMAPS_SYNC_2027';

  function getAuthToken() {
    return localStorage.getItem('qmaps_session_token') || ADMIN_AUTH_TOKEN;
  }

  window.spatialSelectedIds = window.spatialSelectedIds || new Set();
  window.spatialDirtyOutletIds = window.spatialDirtyOutletIds || new Set();

  window.__spatialFilterState = window.__spatialFilterState || {
    expanded: false,
    filterCol: '',
    filterVal: '',
    categoryCol: '',
    categoryVal: ''
  };

  let activeSpatialMode = null; // 'touch' | 'polygon' | 'freehand' | 'radius'
  let spatialDrawLayer = null;
  let tempDrawPoints = [];
  let tempShapeOverlay = null;
  let isFreehandDrawing = false;
  let radiusCenterLL = null;
  let attrShowSelectedOnly = true;

  const REROUTE_PROJECT_HEADERS = [
    'Customer', 'Company', 'Amo', 'Ws. Name', 'Region', 'City',
    'Address', 'Phone', 'Ch', 'Cycle', 'Kpp Status', 'Latlong',
    'Leader Name', 'SR Nik', 'SR Name', 'RTW'
  ];

  function isRegionColumnName(colName) {
    const u = String(colName || '').trim().toUpperCase();
    return u === 'REG' || u === 'REGION';
  }

  function getInquiryHeaders() {
    if (window.__QMAPS_ACTIVE_GIS_CONTEXT__ === 'reroute') {
      return REROUTE_PROJECT_HEADERS;
    }
    if (typeof window.getActiveDbHeaders === 'function') {
      const h = window.getActiveDbHeaders();
      if (Array.isArray(h) && h.length > 0) return h;
    }
    if (Array.isArray(state.dbHeaders) && state.dbHeaders.length > 0) {
      return String(state.dbHeaders[0]).trim().toUpperCase() === 'NO'
        ? state.dbHeaders.slice(1)
        : state.dbHeaders;
    }
    return REROUTE_PROJECT_HEADERS;
  }

  function getInquiryColIdx(headers, colName) {
    if (typeof window.getColIdxByName === 'function') {
      const idx = window.getColIdxByName(headers, colName);
      if (idx >= 0) return idx;
    }
    const target = String(colName || '').trim().toUpperCase();
    return headers.findIndex(h => String(h || '').trim().toUpperCase() === target);
  }

  function getInquiryCellValue(o, colName, cIdx) {
    if (typeof window.getDbCellValue === 'function') {
      const v = window.getDbCellValue(o, colName, cIdx);
      if (v !== undefined && v !== null && v !== '-') {
        return isRegionColumnName(colName) ? String(v).trim().toUpperCase() : v;
      }
    }
    const upper = String(colName || '').trim().toUpperCase();
    if (upper === 'ID') return o.id ?? '-';
    if (upper === 'CUSTOMER') return o.customer || o.id || '-';
    if (upper === 'COMPANY') return o.company || o.name || '-';
    if (upper === 'AMO') return o.amo || '-';
    if (upper === 'WH' || upper === 'WS. NAME' || upper === 'WS_NAME') return o.wh || o.ws_name || '-';
    if (upper === 'CH' || upper === 'CHANNEL' || upper === 'CAT CH') return o.channel || o.category || o.ch || '-';
    if (upper === 'REG' || upper === 'REGION') return (o.reg || o.region) ? String(o.reg || o.region).trim().toUpperCase() : '-';
    if (upper === 'CITY') return o.city || '-';
    if (upper === 'ADDRESS') return o.address || '-';
    if (upper === 'CYCLE') return o.cycle || '-';
    if (upper === 'LEADER' || upper === 'LEADER NAME' || upper === 'LEADER_NAME') return o.leader || o.leader_name || '-';
    if (upper === 'NAMA SR' || upper === 'SR NAME' || upper === 'SR_NAME') return o.srName || o.sr_name || '-';
    if (upper === 'NIK' || upper === 'SR NIK' || upper === 'SR_NIK') return o.srNik || o.sr_nik || '-';
    if (upper === 'KPP STATUS' || upper === 'KPP_STATUS') return o.kppStatus || o.kpp_status || '-';
    if (upper === 'OUTLET STATUS') return o.status || '-';
    if (upper === 'PHONE') return o.phone || '-';
    if (upper === 'LATLONG') return o.latlong || (o.lat != null && o.lng != null ? `${o.lat}, ${o.lng}` : '-');
    if (upper === 'LATITUDE') return o.lat ?? '-';
    if (upper === 'LONGITUDE') return o.lng ?? '-';
    if (upper === 'RTW') return o.rtw || '-';
    if (Array.isArray(o.rawRow) && cIdx >= 0) {
      let rawVal = undefined;
      if (o.rawRow[cIdx] !== undefined) rawVal = o.rawRow[cIdx];
      else if (cIdx - 1 >= 0 && o.rawRow[cIdx - 1] !== undefined) rawVal = o.rawRow[cIdx - 1];
      if (rawVal !== undefined && rawVal !== null && rawVal !== '') {
        return isRegionColumnName(colName) ? String(rawVal).trim().toUpperCase() : rawVal;
      }
    }
    return '-';
  }

  async function ensureFull81ColumnsReady() {
    if (window.__QMAPS_ACTIVE_GIS_CONTEXT__ === 'reroute') return;
    if (typeof window.getActiveDbHeaders !== 'function' && typeof window.loadExternalScriptOnce === 'function') {
      try {
        await window.loadExternalScriptOnce('js/cust-detail-inquiry.js?v=202612270731');
      } catch (_) {}
    }
    const hasRaw = Array.isArray(state.outlets) && state.outlets.length > 0 && Array.isArray(state.outlets[0].rawRow);
    if (!hasRaw && state.currentUser && typeof loadCallsheetCustomers === 'function') {
      try {
        await loadCallsheetCustomers(state.currentUser.region, false, true);
      } catch (_) {}
    }
  }

  function isPointInsidePolygon(lat, lng, polyLatLngs) {
    let inside = false;
    for (let i = 0, j = polyLatLngs.length - 1; i < polyLatLngs.length; j = i++) {
      const xi = polyLatLngs[i][0], yi = polyLatLngs[i][1];
      const xj = polyLatLngs[j][0], yj = polyLatLngs[j][1];
      const intersect = ((yi > lng) !== (yj > lng)) &&
        (lat < (xj - xi) * (lng - yi) / ((yj - yi) || 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function setAttrTableButtonVisible(isVisible) {
    const attrBtn = document.getElementById('qgisAttrTableBtn');
    if (!attrBtn) return;
    attrBtn.style.display = isVisible ? 'flex' : 'none';
    attrBtn.classList.toggle('hidden', !isVisible);
    attrBtn.classList.toggle('flex', isVisible);
  }

  function updateSpatialSelectionBadge() {
    const count = window.spatialSelectedIds.size;
    const dirtyCount = window.spatialDirtyOutletIds.size;
    const badge = document.getElementById('qgisSelectedBadge');
    const countEl = document.getElementById('qgisSelectedCount');
    const targetCountEl = document.getElementById('bulkEditTargetCount');
    const dirtyCountEl = document.getElementById('bulkDirtyCount');
    const quickDirtyEl = document.getElementById('quickBulkDirtyCount');
    const panelCountEl = document.getElementById('panelSpatialSelectedCount');

    if (countEl) countEl.textContent = count.toLocaleString('id-ID');
    if (targetCountEl) targetCountEl.textContent = count.toLocaleString('id-ID');
    if (dirtyCountEl) dirtyCountEl.textContent = dirtyCount.toLocaleString('id-ID');
    if (quickDirtyEl) quickDirtyEl.textContent = dirtyCount.toLocaleString('id-ID');
    if (panelCountEl) panelCountEl.textContent = count.toLocaleString('id-ID');
    if (badge) {
      badge.classList.toggle('hidden', count === 0);
      badge.classList.toggle('flex', count > 0);
    }
  }

  window.__QGIS_CORE__ = {
    getInquiryHeaders,
    getInquiryColIdx,
    getInquiryCellValue,
    ensureFull81ColumnsReady,
    isPointInsidePolygon,
    setAttrTableButtonVisible,
    updateSpatialSelectionBadge,
    isDrawingActive: () => (activeSpatialMode !== null || isFreehandDrawing),
    hasActiveSpatialBlock: () => (
      activeSpatialMode !== null ||
      isFreehandDrawing ||
      window.spatialSelectedIds.size > 0 ||
      tempDrawPoints.length > 0 ||
      Boolean(spatialDrawLayer && spatialDrawLayer.getLayers().length > 0)
    )
  };

  // =========================================================================
  // FILTER OPSIONAL TAB SPATIAL (TERINTEGRASI KE PETA & SELEKSI AREA)
  // =========================================================================
  window.toggleSpatialFilterBox = async function() {
    const st = window.__spatialFilterState;
    st.expanded = !st.expanded;
    if (st.expanded) {
      await ensureFull81ColumnsReady();
    }
    if (typeof window.renderQgisStyleTabBody === 'function') window.renderQgisStyleTabBody();
  };

  window.onSpatialTabFilterChanged = function() {
    if (typeof window.renderQgisStyleTabBody === 'function') window.renderQgisStyleTabBody();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);

    const st = window.__spatialFilterState;
    if (st && (st.filterVal || st.categoryVal) && typeof gojekMap !== 'undefined' && gojekMap) {
      const visiblePts = (state.outlets || [])
        .filter(o => o.lat !== null && o.lng !== null && !isNaN(o.lat) && !isNaN(o.lng) && (typeof window.isQgisCategoryVisible !== 'function' || window.isQgisCategoryVisible(o)))
        .map(o => [Number(o.lat), Number(o.lng)]);
      if (visiblePts.length > 0) {
        const b = L.latLngBounds(visiblePts);
        if (b.isValid()) {
          const panelEl = document.getElementById('qgisLayerStylingPanel');
          const panelW = (panelEl && !panelEl.classList.contains('hidden')) ? panelEl.getBoundingClientRect().width : 0;
          gojekMap.flyToBounds(b, {
            paddingTopLeft: [24, 28],
            paddingBottomRight: [panelW + 24, 24],
            maxZoom: 16,
            duration: 0.55
          });
        }
      }
    }
  };

  window.clearSpatialTabFilter = function(silent = false) {
    const st = window.__spatialFilterState;
    if (st) {
      st.filterCol = '';
      st.filterVal = '';
      st.categoryCol = '';
      st.categoryVal = '';
    }
    if (!silent) {
      if (typeof window.renderQgisStyleTabBody === 'function') window.renderQgisStyleTabBody();
      if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
    }
  };

  function ensureSpatialAttrModalInjected() {
    if (document.getElementById('spatialAttrModal')) return;

    const modalHtml = `
      <div id="spatialAttrModal" class="hidden fixed inset-0 z-[9995] bg-slate-950/75 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4">
        <div class="bg-white border border-slate-400 rounded-xs shadow-2xl w-full max-w-6xl h-[86vh] flex flex-col overflow-hidden text-[11px]">
          <div class="bg-[#2B547E] text-white px-3 py-2 flex items-center justify-between gap-2 shrink-0">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-amber-300 font-extrabold">▦</span>
              <span id="attrModalTitle" class="font-extrabold truncate">
                Reroute_Project — Features Total: 0, Selected: 0
              </span>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" id="attrToggleSelectedOnlyBtn" onclick="toggleAttrShowSelectedOnly()"
                class="px-2.5 py-0.5 rounded-xs bg-amber-400 text-slate-950 font-extrabold text-[10px] cursor-pointer">
                Selected Only
              </button>
              <button type="button" onclick="exportAttrTableExcel()"
                class="px-2.5 py-0.5 rounded-xs bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold text-[10px] cursor-pointer">
                Excel
              </button>
              <button type="button" onclick="closeSpatialAttributeTable()"
                class="px-2.5 py-0.5 rounded-xs bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] cursor-pointer">
                ✕ Close
              </button>
            </div>
          </div>

          <div class="bg-[#EDF2F7] border-b border-slate-300 px-3 py-2 flex flex-wrap items-center gap-2 shrink-0">
            <span class="font-extrabold text-[#2B547E] flex items-center gap-1">
              <span>⚡ Bulk Edit Column:</span>
            </span>

            <select id="bulkEditColumnSelect" onchange="onBulkColumnChanged('modal')"
              style="background-color:#ffffff;color:#0f172a;"
              class="px-2 py-1 bg-white border border-amber-400 rounded-xs font-extrabold text-slate-900 min-w-[175px]">
              <option value="" style="background-color:#ffffff;color:#0f172a;">-- Pilih Nama Kolom --</option>
            </select>

            <span class="font-bold text-slate-500">=</span>

            <input type="text" id="bulkEditValueInput" list="bulkEditValueSuggestions"
              placeholder="Ketik nilai baru untuk semua baris terpilih..."
              class="flex-1 min-w-[200px] px-2.5 py-1 bg-white border border-slate-300 rounded-xs font-bold text-slate-800 focus:outline-none focus:border-blue-600" />
            <datalist id="bulkEditValueSuggestions"></datalist>

            <button type="button" onclick="applyBulkEditToSelectedRows('modal')"
              class="px-3 py-1 rounded-xs bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-[10.5px] shadow-2xs cursor-pointer transition">
              Update Selected (<span id="bulkEditTargetCount">0</span>)
            </button>

            <button type="button" id="saveBulkChangesBtn" onclick="saveBulkAttributeChangesToServer()"
              class="px-3 py-1 rounded-xs bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[10.5px] shadow-2xs cursor-pointer transition">
              💾 Save Changes (<span id="bulkDirtyCount">0</span>)
            </button>
          </div>

          <div onscroll="window.__onLargeAttrTableScroll(this)" class="flex-1 overflow-auto bg-white">
            <table id="spatialAttrTable" class="table-fixed border-collapse text-[10.5px] whitespace-nowrap">
              <thead id="spatialAttrHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
              <tbody id="spatialAttrBody" class="divide-y divide-slate-200 text-slate-800"></tbody>
              <tfoot id="spatialAttrFoot"></tfoot>
            </table>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  }

  function onPolygonKeyDown(e) {
    if (activeSpatialMode !== 'polygon') return;
    if (e.key === 'Enter') {
      e.preventDefault();
      onPolygonFinish(e);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      window.__spatialClearImpl();
    }
  }

  function cleanupMapDrawListeners() {
    if (typeof gojekMap === 'undefined' || !gojekMap) return;
    gojekMap.off('click', onPolygonClick);
    gojekMap.off('dblclick', onPolygonFinish);
    gojekMap.off('contextmenu', onPolygonFinish);
    gojekMap.off('mousemove', onPolygonMouseMove);
    gojekMap.off('mousedown', onFreehandOrRadiusDown);
    gojekMap.off('mousemove', onFreehandOrRadiusMove);
    gojekMap.off('mouseup', onFreehandOrRadiusUp);
    document.removeEventListener('keydown', onPolygonKeyDown);
    gojekMap.dragging.enable();
    gojekMap.doubleClickZoom.enable();
    if (gojekMap.touchZoom) gojekMap.touchZoom.enable();

    const mapEl = document.getElementById('gojekLiveMap');
    if (mapEl) {
      mapEl.style.cursor = '';
      mapEl.style.touchAction = '';
      mapEl.removeEventListener('touchstart', onTouchCoretanStart);
      mapEl.removeEventListener('touchmove', onTouchCoretanMove);
      mapEl.removeEventListener('touchend', onTouchCoretanEnd);
      mapEl.removeEventListener('touchcancel', onTouchCoretanEnd);
    }
  }

  window.__spatialClearImpl = function() {
    cleanupMapDrawListeners();
    activeSpatialMode = null;
    tempDrawPoints = [];
    tempShapeOverlay = null;
    radiusCenterLL = null;
    if (spatialDrawLayer && typeof gojekMap !== 'undefined' && gojekMap) {
      spatialDrawLayer.clearLayers();
    }
    window.spatialSelectedIds.clear();
    window.__quickViewRenderLimit = 200;
    window.__largeAttrRenderLimit = 200;
    window.__quickBulkCol = '';
    window.__quickBulkVal = '';
    const lbl = document.getElementById('qgisActiveToolLabel');
    if (lbl) lbl.textContent = 'GIS';
    setAttrTableButtonVisible(false);
    updateSpatialSelectionBadge();
    if (typeof window.renderQgisStyleTabBody === 'function') window.renderQgisStyleTabBody();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
  };
  window.clearSpatialSelection = window.__spatialClearImpl;

  window.__spatialStartModeImpl = function(mode) {
    if (typeof gojekMap === 'undefined' || !gojekMap) return;
    document.getElementById('qgisLayerStylingPanel')?.classList.add('hidden');

    cleanupMapDrawListeners();
    if (!spatialDrawLayer) spatialDrawLayer = L.layerGroup().addTo(gojekMap);
    spatialDrawLayer.clearLayers();

    activeSpatialMode = mode;
    tempDrawPoints = [];
    radiusCenterLL = null;
    setAttrTableButtonVisible(false);

    const labels = { touch: 'CORET', polygon: 'POLY', freehand: 'DRAW', radius: 'RAD' };
    const lbl = document.getElementById('qgisActiveToolLabel');
    if (lbl) lbl.textContent = labels[mode] || 'GIS';

    const mapEl = document.getElementById('gojekLiveMap');
    if (mapEl) mapEl.style.cursor = 'crosshair';

    if (mode === 'touch') {
      gojekMap.dragging.disable();
      gojekMap.doubleClickZoom.disable();
      if (gojekMap.touchZoom) gojekMap.touchZoom.disable();
      if (mapEl) {
        mapEl.style.touchAction = 'none';
        mapEl.addEventListener('touchstart', onTouchCoretanStart, { passive: false });
        mapEl.addEventListener('touchmove', onTouchCoretanMove, { passive: false });
        mapEl.addEventListener('touchend', onTouchCoretanEnd, { passive: false });
        mapEl.addEventListener('touchcancel', onTouchCoretanEnd, { passive: false });
      }
      if (typeof showToast === 'function') {
        showToast('Coret layar dengan jari melingkari area outlet, lalu angkat jari untuk selesai.', 'info');
      }
    } else if (mode === 'polygon') {
      gojekMap.doubleClickZoom.disable();
      gojekMap.on('click', onPolygonClick);
      gojekMap.on('mousemove', onPolygonMouseMove);
      gojekMap.on('dblclick', onPolygonFinish);
      gojekMap.on('contextmenu', onPolygonFinish);
      document.addEventListener('keydown', onPolygonKeyDown);
      if (typeof showToast === 'function') {
        showToast('Klik kiri titik sudut area, lalu Klik Kanan / Double-Click / Enter untuk selesai.', 'info');
      }
    } else if (mode === 'freehand' || mode === 'radius') {
      gojekMap.dragging.disable();
      gojekMap.on('mousedown', onFreehandOrRadiusDown);
      gojekMap.on('mousemove', onFreehandOrRadiusMove);
      gojekMap.on('mouseup', onFreehandOrRadiusUp);
      if (typeof showToast === 'function') {
        showToast(
          mode === 'freehand'
            ? 'Tahan klik kiri mouse dan gambar lingkaran bebas mengelilingi outlet.'
            : 'Klik titik pusat lalu tarik keluar untuk menentukan radius seleksi.',
          'info'
        );
      }
    }
  };
  window.startSpatialSelectMode = window.__spatialStartModeImpl;

  function getTouchLatLng(touchEvent) {
    const touch = (touchEvent.touches && touchEvent.touches[0]) || (touchEvent.changedTouches && touchEvent.changedTouches[0]);
    if (!touch || !gojekMap) return null;
    const containerPoint = gojekMap.mouseEventToContainerPoint(touch);
    return gojekMap.containerPointToLatLng(containerPoint);
  }

  function onTouchCoretanStart(e) {
    if (e.touches && e.touches.length > 1) return;
    e.preventDefault();
    const ll = getTouchLatLng(e);
    if (!ll) return;
    isFreehandDrawing = true;
    tempDrawPoints = [[ll.lat, ll.lng]];
    if (tempShapeOverlay) spatialDrawLayer.removeLayer(tempShapeOverlay);
    tempShapeOverlay = L.polygon(tempDrawPoints, {
      color: '#ef4444', weight: 2.5, fillColor: '#facc15', fillOpacity: 0.28, interactive: false
    }).addTo(spatialDrawLayer);
  }

  function onTouchCoretanMove(e) {
    if (!isFreehandDrawing) return;
    e.preventDefault();
    const ll = getTouchLatLng(e);
    if (!ll) return;
    tempDrawPoints.push([ll.lat, ll.lng]);
    if (tempShapeOverlay) spatialDrawLayer.removeLayer(tempShapeOverlay);
    tempShapeOverlay = L.polygon(tempDrawPoints, {
      color: '#ef4444', weight: 2.5, fillColor: '#facc15', fillOpacity: 0.28, interactive: false
    }).addTo(spatialDrawLayer);
  }

  function onTouchCoretanEnd(e) {
    if (!isFreehandDrawing) return;
    e.preventDefault();
    isFreehandDrawing = false;
    cleanupMapDrawListeners();
    activeSpatialMode = null;
    const lbl = document.getElementById('qgisActiveToolLabel');
    if (lbl) lbl.textContent = 'GIS';

    if (tempDrawPoints.length >= 3) {
      selectOutletsInsidePolygon(tempDrawPoints);
    } else if (typeof showToast === 'function') {
      showToast('Coretan area terlalu kecil, silakan ulangi melingkari area outlet.', 'warning');
    }
  }

  function onPolygonClick(e) {
    if (activeSpatialMode !== 'polygon') return;
    if (tempDrawPoints.length > 0) {
      const lastPt = tempDrawPoints[tempDrawPoints.length - 1];
      if (Math.hypot(lastPt[0] - e.latlng.lat, lastPt[1] - e.latlng.lng) < 0.00001) return;
    }
    tempDrawPoints.push([e.latlng.lat, e.latlng.lng]);
    if (tempShapeOverlay) spatialDrawLayer.removeLayer(tempShapeOverlay);
    tempShapeOverlay = L.polygon(tempDrawPoints, {
      color: '#ef4444', weight: 2, fillColor: '#facc15', fillOpacity: 0.22, interactive: false
    }).addTo(spatialDrawLayer);
  }

  function onPolygonMouseMove(e) {
    if (activeSpatialMode !== 'polygon' || tempDrawPoints.length === 0) return;
    const previewPts = [...tempDrawPoints, [e.latlng.lat, e.latlng.lng]];
    if (tempShapeOverlay) spatialDrawLayer.removeLayer(tempShapeOverlay);
    tempShapeOverlay = L.polygon(previewPts, {
      color: '#ef4444', weight: 1.8, dashArray: '5, 5', fillColor: '#facc15', fillOpacity: 0.18, interactive: false
    }).addTo(spatialDrawLayer);
  }

  function onPolygonFinish(e) {
    if (e && e.originalEvent && typeof e.originalEvent.preventDefault === 'function') {
      e.originalEvent.preventDefault();
    }
    if (activeSpatialMode !== 'polygon') return;
    if (tempDrawPoints.length < 3) {
      if (typeof showToast === 'function') showToast('Minimal buat 3 titik sudut untuk menutup area poligon.', 'warning');
      return;
    }

    const finalPoly = [...tempDrawPoints];
    cleanupMapDrawListeners();
    activeSpatialMode = null;

    if (tempShapeOverlay) spatialDrawLayer.removeLayer(tempShapeOverlay);
    tempShapeOverlay = L.polygon(finalPoly, {
      color: '#ef4444', weight: 2.2, fillColor: '#facc15', fillOpacity: 0.25, interactive: false
    }).addTo(spatialDrawLayer);

    const lbl = document.getElementById('qgisActiveToolLabel');
    if (lbl) lbl.textContent = 'GIS';

    selectOutletsInsidePolygon(finalPoly);
  }

  function onFreehandOrRadiusDown(e) {
    isFreehandDrawing = true;
    if (activeSpatialMode === 'freehand') {
      tempDrawPoints = [[e.latlng.lat, e.latlng.lng]];
    } else if (activeSpatialMode === 'radius') {
      radiusCenterLL = e.latlng;
    }
  }

  function onFreehandOrRadiusMove(e) {
    if (!isFreehandDrawing) return;
    if (activeSpatialMode === 'freehand') {
      tempDrawPoints.push([e.latlng.lat, e.latlng.lng]);
      if (tempShapeOverlay) spatialDrawLayer.removeLayer(tempShapeOverlay);
      tempShapeOverlay = L.polygon(tempDrawPoints, {
        color: '#ef4444', weight: 2, fillColor: '#facc15', fillOpacity: 0.24, interactive: false
      }).addTo(spatialDrawLayer);
    } else if (activeSpatialMode === 'radius' && radiusCenterLL) {
      const rMeters = calcDistanceMeters(radiusCenterLL.lat, radiusCenterLL.lng, e.latlng.lat, e.latlng.lng) || 50;
      if (tempShapeOverlay) spatialDrawLayer.removeLayer(tempShapeOverlay);
      tempShapeOverlay = L.circle(radiusCenterLL, {
        radius: rMeters, color: '#ef4444', weight: 2, fillColor: '#facc15', fillOpacity: 0.24, interactive: false
      }).addTo(spatialDrawLayer);
    }
  }

  function onFreehandOrRadiusUp(e) {
    if (!isFreehandDrawing) return;
    isFreehandDrawing = false;

    const finishedMode = activeSpatialMode;
    cleanupMapDrawListeners();
    activeSpatialMode = null;
    const lbl = document.getElementById('qgisActiveToolLabel');
    if (lbl) lbl.textContent = 'GIS';

    if (finishedMode === 'freehand' && tempDrawPoints.length >= 3) {
      selectOutletsInsidePolygon(tempDrawPoints);
    } else if (finishedMode === 'radius' && radiusCenterLL) {
      const rMeters = calcDistanceMeters(radiusCenterLL.lat, radiusCenterLL.lng, e.latlng.lat, e.latlng.lng) || 50;
      selectOutletsInsideRadius(radiusCenterLL.lat, radiusCenterLL.lng, rMeters);
    }
  }

  function selectOutletsInsidePolygon(polyCoords) {
    window.spatialSelectedIds.clear();
    window.__quickViewRenderLimit = 200;
    window.__largeAttrRenderLimit = 200;
    (state.outlets || []).forEach(o => {
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return;
      if (typeof window.isQgisCategoryVisible === 'function' && !window.isQgisCategoryVisible(o)) return;
      if (isPointInsidePolygon(Number(o.lat), Number(o.lng), polyCoords)) {
        window.spatialSelectedIds.add(String(o.id));
      }
    });
    setAttrTableButtonVisible(true);
    if (window.qgisLayerStyle) window.qgisLayerStyle.activeTab = 'spatial';
    if (typeof window.showLayerStylingPanelBounded === 'function') window.showLayerStylingPanelBounded();
    if (typeof window.renderQgisStyleTabBody === 'function') window.renderQgisStyleTabBody();
    updateSpatialSelectionBadge();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
    if (typeof showToast === 'function') {
      showToast(`${window.spatialSelectedIds.size} outlet terpilih di dalam area seleksi.`, 'success');
    }
    if (window.spatialSelectedIds.size > 0) {
      ensureFull81ColumnsReady().then(() => {
        if (window.qgisLayerStyle?.activeTab === 'spatial' && typeof window.renderQgisStyleTabBody === 'function') {
          window.renderQgisStyleTabBody();
        }
      });
    }
  }

  function selectOutletsInsideRadius(cLat, cLng, radiusM) {
    window.spatialSelectedIds.clear();
    window.__quickViewRenderLimit = 200;
    window.__largeAttrRenderLimit = 200;
    (state.outlets || []).forEach(o => {
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return;
      if (typeof window.isQgisCategoryVisible === 'function' && !window.isQgisCategoryVisible(o)) return;
      const d = calcDistanceMeters(cLat, cLng, Number(o.lat), Number(o.lng));
      if (d !== null && d <= radiusM) {
        window.spatialSelectedIds.add(String(o.id));
      }
    });
    setAttrTableButtonVisible(true);
    if (window.qgisLayerStyle) window.qgisLayerStyle.activeTab = 'spatial';
    if (typeof window.showLayerStylingPanelBounded === 'function') window.showLayerStylingPanelBounded();
    if (typeof window.renderQgisStyleTabBody === 'function') window.renderQgisStyleTabBody();
    updateSpatialSelectionBadge();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
    if (typeof showToast === 'function') {
      showToast(`${window.spatialSelectedIds.size} outlet terpilih dalam radius ${formatDistanceText(radiusM)}.`, 'success');
    }
    if (window.spatialSelectedIds.size > 0) {
      ensureFull81ColumnsReady().then(() => {
        if (window.qgisLayerStyle?.activeTab === 'spatial' && typeof window.renderQgisStyleTabBody === 'function') {
          window.renderQgisStyleTabBody();
        }
      });
    }
  }

  window.__spatialOpenAttrImpl = async function() {
    ensureSpatialAttrModalInjected();
    await ensureFull81ColumnsReady();

    window.__largeAttrRenderLimit = 200;
    attrShowSelectedOnly = window.spatialSelectedIds.size > 0;
    const toggleBtn = document.getElementById('attrToggleSelectedOnlyBtn');
    if (toggleBtn) {
      toggleBtn.textContent = attrShowSelectedOnly ? 'Selected Only' : 'Show All';
      toggleBtn.className = attrShowSelectedOnly
        ? 'px-2.5 py-0.5 rounded-xs bg-amber-400 text-slate-950 font-extrabold text-[10px] cursor-pointer'
        : 'px-2.5 py-0.5 rounded-xs bg-white/20 text-white font-bold text-[10px] cursor-pointer';
    }

    const modal = document.getElementById('spatialAttrModal');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }

    const headers = getInquiryHeaders();
    const colSelect = document.getElementById('bulkEditColumnSelect');
    if (colSelect) {
      colSelect.innerHTML = '<option value="" style="background-color:#ffffff;color:#0f172a;">-- Pilih Nama Kolom --</option>';
      headers.forEach((h) => {
        const opt = document.createElement('option');
        opt.value = h;
        opt.textContent = h;
        opt.style.backgroundColor = '#ffffff';
        opt.style.color = '#0f172a';
        colSelect.appendChild(opt);
      });
    }

    renderSpatialAttributeTable();
  };
  window.openSpatialAttributeTable = window.__spatialOpenAttrImpl;

  window.closeSpatialAttributeTable = function() {
    const modal = document.getElementById('spatialAttrModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  window.toggleAttrShowSelectedOnly = function() {
    attrShowSelectedOnly = !attrShowSelectedOnly;
    window.__largeAttrRenderLimit = 200;
    const toggleBtn = document.getElementById('attrToggleSelectedOnlyBtn');
    if (toggleBtn) {
      toggleBtn.textContent = attrShowSelectedOnly ? 'Selected Only' : 'Show All';
      toggleBtn.className = attrShowSelectedOnly
        ? 'px-2.5 py-0.5 rounded-xs bg-amber-400 text-slate-950 font-extrabold text-[10px] cursor-pointer'
        : 'px-2.5 py-0.5 rounded-xs bg-white/20 text-white font-bold text-[10px] cursor-pointer';
    }
    renderSpatialAttributeTable();
  };

  window.onBulkColumnChanged = function(source = 'modal') {
    const isQuick = source === 'quick';
    const colName = isQuick
      ? (document.getElementById('quickBulkColSelect')?.value || '')
      : (document.getElementById('bulkEditColumnSelect')?.value || '');
    const dl = document.getElementById(isQuick ? 'quickBulkValueSuggestions' : 'bulkEditValueSuggestions');
    if (!dl) return;
    dl.innerHTML = '';
    if (!colName) return;

    const headers = getInquiryHeaders();
    const cIdx = getInquiryColIdx(headers, colName);
    if (cIdx < 0) return;

    const uniqueMap = new Map();
    const forceUpper = isRegionColumnName(colName);
    (state.outlets || []).forEach(o => {
      const v = String(getInquiryCellValue(o, colName, cIdx) || '').trim();
      if (!v || v === '-' || uniqueMap.size >= 80) return;
      const key = v.toUpperCase();
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, forceUpper ? key : v);
      }
    });

    [...uniqueMap.values()].sort((a, b) => a.localeCompare(b)).forEach(v => {
      const opt = document.createElement('option');
      opt.value = v;
      dl.appendChild(opt);
    });
  };

  function buildLargeAttrRowsHtml(listSlice, startIndex, headers) {
    return listSlice.map((o, idx) => {
      const idStr = String(o.id);
      const isSel = window.spatialSelectedIds.has(idStr);
      const isDirty = window.spatialDirtyOutletIds.has(idStr);
      const rowBg = isSel ? 'bg-[#1D4ED8] text-white font-semibold' : 'hover:bg-blue-50';

      const cells = headers.map((h, cIdx) => {
        const val = getInquiryCellValue(o, h, cIdx);
        return `<td style="width:120px;min-width:120px;max-width:120px;" class="border-r border-slate-300/60 px-2 py-1 truncate" title="${val || '-'}">${val || '-'}</td>`;
      }).join('');

      return `
        <tr class="${rowBg}">
          <td class="border-r border-slate-300/60 px-1.5 py-1 text-center sticky left-0 z-10 ${isSel ? 'bg-[#1E40AF]' : 'bg-slate-100'}">
            <input type="checkbox" ${isSel ? 'checked' : ''} onchange="toggleSingleAttrRow('${idStr.replace(/'/g, "\\'")}', this.checked)" class="cursor-pointer" />
          </td>
          <td class="border-r border-slate-300/60 px-2 py-1 text-center ${isDirty ? 'text-amber-300 font-black' : ''}">
            ${startIndex + idx + 1}${isDirty ? '*' : ''}
          </td>
          ${cells}
        </tr>
      `;
    }).join('');
  }

  window.__onLargeAttrTableScroll = function(el) {
    if (!el) return;
    if (el.scrollTop + el.clientHeight < el.scrollHeight - 40) return;

    const headers = getInquiryHeaders();
    const allOutlets = Array.isArray(state.outlets) ? state.outlets : [];
    const rowsToShow = attrShowSelectedOnly
      ? allOutlets.filter(o => window.spatialSelectedIds.has(String(o.id)))
      : allOutlets;

    const curLimit = window.__largeAttrRenderLimit || 200;
    if (curLimit >= rowsToShow.length) return;

    const nextLimit = Math.min(rowsToShow.length, curLimit + 200);
    const nextSlice = rowsToShow.slice(curLimit, nextLimit);
    window.__largeAttrRenderLimit = nextLimit;

    const tbody = document.getElementById('spatialAttrBody');
    if (tbody) {
      tbody.insertAdjacentHTML('beforeend', buildLargeAttrRowsHtml(nextSlice, curLimit, headers));
    }
    const statusCell = document.getElementById('largeAttrFooterStatus');
    if (statusCell) {
      statusCell.textContent = nextLimit >= rowsToShow.length
        ? `Semua ${rowsToShow.length.toLocaleString('id-ID')} baris ditampilkan`
        : `Menampilkan ${nextLimit.toLocaleString('id-ID')} dari ${rowsToShow.length.toLocaleString('id-ID')} baris (scroll ke bawah untuk +200)`;
    }
  };

  function renderSpatialAttributeTable() {
    const thead = document.getElementById('spatialAttrHead');
    const tbody = document.getElementById('spatialAttrBody');
    const tfoot = document.getElementById('spatialAttrFoot');
    const titleEl = document.getElementById('attrModalTitle');
    if (!thead || !tbody) return;

    const headers = getInquiryHeaders();
    const allOutlets = Array.isArray(state.outlets) ? state.outlets : [];
    const rowsToShow = attrShowSelectedOnly
      ? allOutlets.filter(o => window.spatialSelectedIds.has(String(o.id)))
      : allOutlets;

    window.__largeAttrRenderLimit = window.__largeAttrRenderLimit || 200;
    const visibleSlice = rowsToShow.slice(0, window.__largeAttrRenderLimit);
    const hasMore = rowsToShow.length > visibleSlice.length;

    const layerTitle = window.__QMAPS_ACTIVE_GIS_CONTEXT__ === 'reroute'
      ? (window.__RR_ACTIVE_PROJECT_NAME__ || 'Reroute_Project')
      : 'Reroute_Project';

    if (titleEl) {
      titleEl.textContent = `${layerTitle} — Features Total: ${allOutlets.length.toLocaleString('id-ID')}, Showing: ${rowsToShow.length.toLocaleString('id-ID')}, Selected: ${window.spatialSelectedIds.size.toLocaleString('id-ID')}`;
    }
    updateSpatialSelectionBadge();

    thead.innerHTML = `
      <tr>
        <th style="width:36px;" class="border-r border-slate-300 px-1.5 py-1.5 text-center sticky left-0 z-20 bg-[#CBD5E1]">
          <input type="checkbox" ${rowsToShow.length > 0 && rowsToShow.every(o => window.spatialSelectedIds.has(String(o.id))) ? 'checked' : ''}
            onchange="toggleSelectAllAttrRows(this.checked)" class="cursor-pointer" />
        </th>
        <th style="width:45px;" class="border-r border-slate-300 px-2 py-1.5 text-center bg-[#CBD5E1]">No</th>
        ${headers.map(h => `<th style="width:120px;min-width:120px;" class="border-r border-slate-300 px-2 py-1.5 text-center truncate" title="${h}">${h}</th>`).join('')}
      </tr>
    `;

    if (rowsToShow.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${headers.length + 2}" class="py-12 text-center text-slate-400 font-semibold">Tidak ada outlet yang dipilih. Gunakan alat <b>GIS</b> di peta terlebih dahulu atau klik <b>Selected Only</b> untuk melihat semua baris.</td></tr>`;
      if (tfoot) tfoot.innerHTML = '';
      return;
    }

    tbody.innerHTML = buildLargeAttrRowsHtml(visibleSlice, 0, headers);
    if (tfoot) {
      tfoot.innerHTML = `
        <tr>
          <td id="largeAttrFooterStatus" colspan="${headers.length + 2}" class="px-3 py-1.5 text-left text-[10px] font-bold bg-slate-100 text-slate-600 border-t border-slate-300">
            ${hasMore
              ? `Menampilkan ${visibleSlice.length.toLocaleString('id-ID')} dari ${rowsToShow.length.toLocaleString('id-ID')} baris (scroll ke bawah untuk +200)`
              : `Semua ${rowsToShow.length.toLocaleString('id-ID')} baris ditampilkan`}
          </td>
        </tr>
      `;
    }
  }

  window.toggleSingleAttrRow = function(idStr, checked) {
    if (checked) window.spatialSelectedIds.add(idStr);
    else window.spatialSelectedIds.delete(idStr);
    renderSpatialAttributeTable();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
  };

  window.toggleSelectAllAttrRows = function(checked) {
    const allOutlets = Array.isArray(state.outlets) ? state.outlets : [];
    const targetList = attrShowSelectedOnly
      ? allOutlets.filter(o => window.spatialSelectedIds.has(String(o.id)))
      : allOutlets;

    targetList.forEach(o => {
      if (checked) window.spatialSelectedIds.add(String(o.id));
      else window.spatialSelectedIds.delete(String(o.id));
    });
    renderSpatialAttributeTable();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
  };

  window.applyBulkEditToSelectedRows = function(source = 'modal') {
    const isQuick = source === 'quick';
    const colName = isQuick
      ? (document.getElementById('quickBulkColSelect')?.value || '')
      : (document.getElementById('bulkEditColumnSelect')?.value || '');
    const rawNewValue = isQuick
      ? (document.getElementById('quickBulkValInput')?.value ?? '')
      : (document.getElementById('bulkEditValueInput')?.value ?? '');

    if (!colName) {
      if (typeof showToast === 'function') showToast('Pilih nama kolom yang ingin diubah terlebih dahulu.', 'warning');
      return;
    }
    if (window.spatialSelectedIds.size === 0) {
      if (typeof showToast === 'function') showToast('Belum ada baris outlet yang diseleksi.', 'warning');
      return;
    }

    const colUpper = colName.trim().toUpperCase();
    const newValue = isRegionColumnName(colName) ? String(rawNewValue).trim().toUpperCase() : rawNewValue;
    const headers = getInquiryHeaders();
    const cIdx = getInquiryColIdx(headers, colName);
    let updatedCount = 0;

    (state.outlets || []).forEach(o => {
      const idStr = String(o.id);
      if (!window.spatialSelectedIds.has(idStr)) return;

      if (!Array.isArray(o.rawRow)) {
        o.rawRow = headers.map((h, i) => getInquiryCellValue(o, h, i));
      }
      if (cIdx >= 0) {
        o.rawRow[cIdx] = newValue;
      }

      if (colUpper === 'REG' || colUpper === 'REGION') o.reg = newValue;
      else if (colUpper === 'WH' || colUpper === 'WS. NAME' || colUpper === 'WS_NAME') o.wh = newValue;
      else if (colUpper === 'AMO') o.amo = newValue;
      else if (colUpper === 'COMPANY') { o.company = newValue; o.name = newValue; }
      else if (colUpper === 'CH' || colUpper === 'CHANNEL' || colUpper === 'CAT CH') { o.channel = newValue; o.category = newValue; }
      else if (colUpper === 'CYCLE') o.cycle = newValue;
      else if (colUpper === 'KPP STATUS' || colUpper === 'KPP_STATUS') o.kppStatus = newValue;
      else if (colUpper === 'OUTLET STATUS') o.status = newValue;
      else if (colUpper === 'LEADER' || colUpper === 'LEADER NAME' || colUpper === 'LEADER_NAME') o.leader = newValue;
      else if (colUpper === 'NAMA SR' || colUpper === 'SR NAME' || colUpper === 'SR_NAME') o.srName = newValue;
      else if (colUpper === 'NIK' || colUpper === 'SR NIK' || colUpper === 'SR_NIK') o.srNik = newValue;
      else if (colUpper === 'PHONE') o.phone = newValue;
      else if (colUpper === 'CITY') o.city = newValue;
      else if (colUpper === 'ADDRESS') o.address = newValue;
      else if (colUpper === 'RTW') o.rtw = newValue;

      if (!o.__dirtyCols) o.__dirtyCols = new Set();
      o.__dirtyCols.add(colName);
      window.spatialDirtyOutletIds.add(idStr);
      updatedCount++;
    });

    updateSpatialSelectionBadge();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
    if (typeof renderOutlets === 'function') renderOutlets();

    if (typeof showToast === 'function') {
      showToast(`Kolom "${colName}" berhasil diubah menjadi "${newValue}" pada ${updatedCount} outlet!`, 'success');
    }

    if (isQuick) {
      if (typeof window.renderQgisStyleTabBody === 'function') window.renderQgisStyleTabBody();
    } else {
      window.__spatialClearImpl();
      window.closeSpatialAttributeTable();
    }
  };

  window.saveBulkAttributeChangesToServer = async function() {
    if (window.__QMAPS_ACTIVE_GIS_CONTEXT__ === 'reroute' && typeof window.saveRerouteChangesFromGis === 'function') {
      await window.saveRerouteChangesFromGis();
      return;
    }

    if (window.spatialDirtyOutletIds.size === 0) {
      if (typeof showToast === 'function') showToast('Tidak ada perubahan yang perlu disimpan.', 'info');
      return;
    }

    const btn = document.getElementById('saveBulkChangesBtn');
    const qBtn = document.getElementById('quickSaveBulkChangesBtn');
    if (btn) btn.disabled = true;
    if (qBtn) qBtn.disabled = true;

    const headers = getInquiryHeaders();
    const dirtyOutlets = (state.outlets || []).filter(o => window.spatialDirtyOutletIds.has(String(o.id)));

    const deltaRecords = dirtyOutlets.map(o => {
      const rec = { id: o.id };
      const colsToSend = (o.__dirtyCols && o.__dirtyCols.size > 0) ? Array.from(o.__dirtyCols) : headers;
      colsToSend.forEach(h => {
        const idx = getInquiryColIdx(headers, h);
        rec[h] = getInquiryCellValue(o, h, idx);
      });
      return rec;
    });

    let d1Success = false;
    let d1LimitHit = false;
    let d1ErrorMsg = '';

    try {
      const d1Resp = await fetch('https://ktng.asia/api/customers/bulk-update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${getAuthToken()}`
        },
        body: JSON.stringify({ updates: deltaRecords })
      });
      const d1Json = await d1Resp.json().catch(() => ({}));
      d1Success = Boolean(d1Resp.ok && d1Json && d1Json.success);
      d1ErrorMsg = (d1Json && d1Json.message) || (!d1Resp.ok ? `HTTP ${d1Resp.status}` : '');
      if (/D1_ERROR|exceeded D1|daily row write limit/i.test(d1ErrorMsg)) {
        d1LimitHit = true;
      }
    } catch (err) {
      d1ErrorMsg = err.message;
    }

    try {
      if (d1Success || d1LimitHit) {
        dirtyOutlets.forEach(o => { delete o.__dirtyCols; });
        window.spatialDirtyOutletIds.clear();

        if (state.currentUser && state.currentUser.region) {
          if (d1Success) {
            localStorage.removeItem(`qmaps_cache_data_${state.currentUser.region}`);
          } else {
            try {
              localStorage.setItem(`qmaps_cache_data_${state.currentUser.region}`, JSON.stringify(state.outlets));
            } catch (_) {}
          }
        }

        updateSpatialSelectionBadge();
        renderSpatialAttributeTable();

        if (d1Success) {
          if (typeof loadCallsheetCustomers === 'function' && state.currentUser) {
            loadCallsheetCustomers(state.currentUser.region, false, false);
          }
          if (typeof showToast === 'function') {
            showToast(`Berhasil menyimpan ${deltaRecords.length} outlet ke qmaps-server!`, 'success');
          }
        } else {
          if (typeof showToast === 'function') {
            showToast(
              `Kuota tulis qmaps-server harian penuh (reset 08:00 WITA). ${deltaRecords.length} outlet disimpan sementara di Cache Lokal.`,
              'warning'
            );
          }
        }

        window.__spatialClearImpl();
        window.closeSpatialAttributeTable();
      } else if (typeof showToast === 'function') {
        showToast(d1ErrorMsg || 'Gagal menyimpan ke qmaps-server.', 'error');
      }
    } finally {
      if (btn) btn.disabled = false;
      if (qBtn) qBtn.disabled = false;
    }
  };

  window.exportAttrTableExcel = async function() {
    if (typeof XLSX === 'undefined' && typeof window.loadExternalScriptOnce === 'function') {
      try {
        await window.loadExternalScriptOnce('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
      } catch (_) {}
    }
    if (typeof XLSX === 'undefined') return;

    const headers = getInquiryHeaders();
    const allOutlets = Array.isArray(state.outlets) ? state.outlets : [];
    const rowsToExport = attrShowSelectedOnly
      ? allOutlets.filter(o => window.spatialSelectedIds.has(String(o.id)))
      : allOutlets;

    if (!rowsToExport.length) {
      if (typeof showToast === 'function') showToast('Tidak ada baris untuk di-export.', 'warning');
      return;
    }

    const sheetData = [
      ['No', ...headers],
      ...rowsToExport.map((o, i) => [i + 1, ...headers.map((h, idx) => getInquiryCellValue(o, h, idx))])
    ];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Selected_Attributes');
    XLSX.writeFile(wb, `QMAPS_Selected_Outlets_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  function getUniqueFilterValues(outlets, headers, colName, colIdx) {
    const map = new Map();
    const forceUpper = isRegionColumnName(colName);
    outlets.forEach(o => {
      const raw = String(getInquiryCellValue(o, colName, colIdx) || '').trim();
      if (!raw || raw === '-') return;
      const key = raw.toUpperCase();
      if (!map.has(key)) {
        map.set(key, forceUpper ? key : raw);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }

  window.renderSpatialTabContent = function(body, headers) {
    const selCount = window.spatialSelectedIds.size;
    window.__quickViewRenderLimit = window.__quickViewRenderLimit || 200;
    window.__quickBulkCol = window.__quickBulkCol || '';
    window.__quickBulkVal = window.__quickBulkVal || '';

    const fSt = window.__spatialFilterState;
    const allOutlets = Array.isArray(state.outlets) ? state.outlets : [];

    const hasCol1 = Boolean(fSt.filterCol);
    const colIdx = hasCol1 ? getInquiryColIdx(headers, fSt.filterCol) : -1;
    const uniqueVals = hasCol1 ? getUniqueFilterValues(allOutlets, headers, fSt.filterCol, colIdx) : [];

    const step1Outlets = allOutlets.filter(o => {
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return false;
      if (!hasCol1 || !fSt.filterVal || fSt.filterVal === '__ALL__') return true;
      return String(getInquiryCellValue(o, fSt.filterCol, colIdx) || '').trim().toUpperCase() === String(fSt.filterVal).trim().toUpperCase();
    });

    const hasCol2 = Boolean(fSt.categoryCol);
    const catColIdx = hasCol2 ? getInquiryColIdx(headers, fSt.categoryCol) : -1;
    const uniqueCatVals = hasCol2 ? getUniqueFilterValues(step1Outlets, headers, fSt.categoryCol, catColIdx) : [];

    if (fSt.categoryVal && fSt.categoryVal !== '__ALL__' && !uniqueCatVals.some(v => v.toUpperCase() === String(fSt.categoryVal).toUpperCase())) {
      fSt.categoryVal = '';
    }

    const hasActiveFilter = Boolean((fSt.filterCol && fSt.filterVal && fSt.filterVal !== '__ALL__') || (fSt.categoryCol && fSt.categoryVal && fSt.categoryVal !== '__ALL__'));
    const filteredOutletsCount = step1Outlets.filter(o => {
      if (!hasCol2 || !fSt.categoryVal || fSt.categoryVal === '__ALL__') return true;
      return String(getInquiryCellValue(o, fSt.categoryCol, catColIdx) || '').trim().toUpperCase() === String(fSt.categoryVal).trim().toUpperCase();
    }).length;

    const baseSelectedOutlets = allOutlets.filter(o => window.spatialSelectedIds.has(String(o.id)));

    const footerCountEl = document.getElementById('qgisFooterUniqueCount');
    if (footerCountEl) {
      if (baseSelectedOutlets.length > 0) footerCountEl.textContent = `(${baseSelectedOutlets.length})`;
      else if (hasActiveFilter) footerCountEl.textContent = `(Filter: ${filteredOutletsCount})`;
      else footerCountEl.textContent = '';
    }

    const visibleQuickOutlets = baseSelectedOutlets.slice(0, window.__quickViewRenderLimit);
    const hasMoreQuickRows = baseSelectedOutlets.length > visibleQuickOutlets.length;
    const dirtyCountNow = window.spatialDirtyOutletIds.size;

    const buildQuickRowsHtml = (listSlice, startIndex) => listSlice.map((o, idx) => {
      const idStr = String(o.id).replace(/'/g, "\\'");
      const isDirty = window.spatialDirtyOutletIds.has(String(o.id));
      const cells = headers.map(h => {
        const cIdx = getInquiryColIdx(headers, h);
        const val = getInquiryCellValue(o, h, cIdx);
        return `<td class="px-1.5 py-0.5 border-r border-slate-200 max-w-[115px] truncate" title="${val || '-'}">${val || '-'}</td>`;
      }).join('');
      return `
        <tr onclick="if(typeof focusOutletOnMap==='function') focusOutletOnMap('${idStr}');"
          title="Klik untuk fokus ke outlet ini di peta"
          class="bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-medium cursor-pointer">
          <td class="px-1 py-0.5 text-center border-r border-blue-400/50 bg-[#1E40AF] sticky left-0 z-10 font-bold ${isDirty ? 'text-amber-300' : ''}">${startIndex + idx + 1}${isDirty ? '*' : ''}</td>
          ${cells}
        </tr>
      `;
    }).join('');

    window.__onQuickViewTableScroll = function(el) {
      if (!el) return;
      if (el.scrollTop + el.clientHeight < el.scrollHeight - 28) return;

      const allSel = (Array.isArray(state.outlets) ? state.outlets : []).filter(o => window.spatialSelectedIds.has(String(o.id)));
      const curLimit = window.__quickViewRenderLimit || 200;
      if (curLimit >= allSel.length) return;

      const nextLimit = Math.min(allSel.length, curLimit + 200);
      const nextSlice = allSel.slice(curLimit, nextLimit);
      window.__quickViewRenderLimit = nextLimit;

      const tbodyEl = document.getElementById('qgisQuickViewTbody');
      if (tbodyEl) {
        tbodyEl.insertAdjacentHTML('beforeend', buildQuickRowsHtml(nextSlice, curLimit));
      }
      const statusRow = document.getElementById('qgisQuickViewFooterStatus');
      if (statusRow) {
        statusRow.textContent = nextLimit >= allSel.length
          ? `Semua ${allSel.length.toLocaleString('id-ID')} data ditampilkan`
          : `Menampilkan ${nextLimit.toLocaleString('id-ID')} dari ${allSel.length.toLocaleString('id-ID')} (scroll ke bawah untuk +200)`;
      }
    };

    const filterBoxHtml = (fSt.expanded || hasActiveFilter)
      ? `
        <div class="bg-sky-50/90 border border-sky-300 rounded-xs p-1 space-y-1 shrink-0 text-[9px]">
          <div class="flex items-center justify-between text-[8.5px] font-extrabold text-[#1E3A5F]">
            <span>🔍 FILTER OUTLET DI MAPS ${hasActiveFilter ? `<span class="text-emerald-700">(${filteredOutletsCount} tampil)</span>` : ''}</span>
            <button type="button" onclick="window.clearSpatialTabFilter();" title="Reset Filter"
              class="px-1.5 py-0 rounded-xs bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 font-bold text-[8px] cursor-pointer">
              Reset Filter
            </button>
          </div>
          <div class="grid grid-cols-12 items-center gap-1">
            <span class="col-span-4 font-bold text-slate-700">Filter Kolom</span>
            <select onchange="window.__spatialFilterState.filterCol=this.value; window.__spatialFilterState.filterVal=''; window.__spatialFilterState.categoryVal=''; window.onSpatialTabFilterChanged();"
              style="background-color:#ffffff;color:#0f172a;"
              class="col-span-8 px-1.5 py-0.5 bg-white border border-amber-400 rounded-xs font-bold text-[8.5px] text-slate-900 cursor-pointer">
              <option value="" ${!fSt.filterCol ? 'selected' : ''}></option>
              ${headers.map(h => `<option value="${h}" ${fSt.filterCol === h ? 'selected' : ''}>${h}</option>`).join('')}
            </select>
          </div>
          <div class="grid grid-cols-12 items-center gap-1">
            <span class="col-span-4 font-bold text-slate-700">Nilai Filter</span>
            <select onchange="window.__spatialFilterState.filterVal=this.value; window.__spatialFilterState.categoryVal=''; window.onSpatialTabFilterChanged();"
              style="background-color:#ffffff;color:#0f172a;"
              class="col-span-8 px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs font-bold text-[8.5px] text-slate-900 cursor-pointer">
              <option value="" ${!fSt.filterVal ? 'selected' : ''}></option>
              ${hasCol1 ? `<option value="__ALL__" ${fSt.filterVal === '__ALL__' ? 'selected' : ''}>ALL (${allOutlets.length})</option>` : ''}
              ${uniqueVals.map(v => `<option value="${v}" ${String(fSt.filterVal).toUpperCase() === v.toUpperCase() ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
          </div>
          <div class="grid grid-cols-12 items-center gap-1">
            <span class="col-span-4 font-bold text-slate-700">Category</span>
            <select onchange="window.__spatialFilterState.categoryCol=this.value; window.__spatialFilterState.categoryVal=''; window.onSpatialTabFilterChanged();"
              style="background-color:#ffffff;color:#0f172a;"
              class="col-span-4 px-1 py-0.5 bg-white border border-sky-400 rounded-xs font-bold text-[8px] text-slate-900 cursor-pointer">
              <option value="" ${!fSt.categoryCol ? 'selected' : ''}></option>
              ${headers.map(h => `<option value="${h}" ${fSt.categoryCol === h ? 'selected' : ''}>${h}</option>`).join('')}
            </select>
            <select onchange="window.__spatialFilterState.categoryVal=this.value; window.onSpatialTabFilterChanged();"
              style="background-color:#ffffff;color:#0f172a;"
              class="col-span-4 px-1 py-0.5 bg-white border border-slate-300 rounded-xs font-bold text-[8px] text-slate-900 cursor-pointer">
              <option value="" ${!fSt.categoryVal ? 'selected' : ''}></option>
              ${hasCol2 ? `<option value="__ALL__" ${fSt.categoryVal === '__ALL__' ? 'selected' : ''}>ALL (${step1Outlets.length})</option>` : ''}
              ${uniqueCatVals.map(v => `<option value="${v}" ${String(fSt.categoryVal).toUpperCase() === v.toUpperCase() ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
          </div>
        </div>
      `
      : '';

    const quickTableHtml = baseSelectedOutlets.length > 0
      ? `
        <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1 space-y-1 shrink-0">
          <div class="grid grid-cols-12 items-center gap-1">
            <select id="quickBulkColSelect"
              onchange="window.__quickBulkCol=this.value; onBulkColumnChanged('quick');"
              style="background-color:#ffffff;color:#0f172a;"
              class="col-span-5 px-1 py-0.5 bg-white border border-amber-400 rounded-xs font-bold text-[8.5px] text-slate-900 cursor-pointer">
              <option value="">-- Bulk Col --</option>
              ${headers.map(h => `<option value="${h}" ${window.__quickBulkCol === h ? 'selected' : ''}>${h}</option>`).join('')}
            </select>
            <input type="text" id="quickBulkValInput" list="quickBulkValueSuggestions"
              value="${String(window.__quickBulkVal || '').replace(/"/g, '&quot;')}"
              oninput="window.__quickBulkVal=this.value;"
              placeholder="Nilai baru..."
              class="col-span-7 px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-[8.5px] text-slate-800 focus:outline-none focus:border-blue-600" />
            <datalist id="quickBulkValueSuggestions"></datalist>
          </div>
          <div class="grid grid-cols-2 gap-1">
            <button type="button" onclick="applyBulkEditToSelectedRows('quick')"
              class="py-0.5 px-1 rounded-xs bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-[8.5px] cursor-pointer transition truncate">
              ⚡ Update (${selCount})
            </button>
            <button type="button" id="quickSaveBulkChangesBtn" onclick="saveBulkAttributeChangesToServer()"
              class="py-0.5 px-1 rounded-xs bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[8.5px] cursor-pointer transition truncate">
              💾 Save (<span id="quickBulkDirtyCount">${dirtyCountNow}</span>)
            </button>
          </div>
        </div>

        <div onscroll="window.__onQuickViewTableScroll(this)" class="flex-1 min-h-[110px] border border-slate-300 bg-white rounded-xs overflow-auto">
          <table class="border-collapse text-[8.5px] whitespace-nowrap w-full">
            <thead class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-bold border-b border-slate-300">
              <tr>
                <th class="px-1 py-0.5 text-center border-r border-slate-300 bg-[#CBD5E1] sticky left-0 z-20">No</th>
                ${headers.map(h => `<th class="px-1.5 py-0.5 text-left border-r border-slate-300">${h}</th>`).join('')}
              </tr>
            </thead>
            <tbody id="qgisQuickViewTbody" class="divide-y divide-slate-200">
              ${buildQuickRowsHtml(visibleQuickOutlets, 0)}
            </tbody>
            <tfoot>
              <tr>
                <td id="qgisQuickViewFooterStatus" colspan="${headers.length + 1}" class="px-2 py-0.5 text-center text-[8px] font-semibold bg-slate-100 text-slate-600 border-t border-slate-300">
                  ${hasMoreQuickRows
                    ? `Menampilkan ${visibleQuickOutlets.length.toLocaleString('id-ID')} dari ${baseSelectedOutlets.length.toLocaleString('id-ID')} (scroll ke bawah untuk +200)`
                    : `Semua ${baseSelectedOutlets.length.toLocaleString('id-ID')} data ditampilkan`}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      `
      : `
        <div class="flex-1 flex items-center justify-center text-center text-[9px] text-slate-400 px-2 border border-dashed border-slate-300 rounded-xs bg-white/60">
          Belum ada outlet terpilih.<br/>Gunakan alat seleksi di atas untuk menampilkan Quick View tabel data.
        </div>
      `;

    body.innerHTML = `
      <div class="flex-1 min-h-0 flex flex-col gap-1 text-[9px] overflow-hidden">
        <div class="grid grid-cols-3 gap-1 shrink-0">
          <button type="button" onclick="startSpatialSelectMode('touch')" title="Free Touchscreen (Coret Layar)"
            class="md:hidden col-span-3 py-1 px-1.5 rounded-xs bg-amber-50 hover:bg-amber-100 border border-amber-400 font-bold text-slate-900 flex items-center justify-center gap-1 cursor-pointer">
            <span>👆</span><span>Free Touch</span>
          </button>
          <button type="button" onclick="startSpatialSelectMode('polygon')" title="Select by Polygon (Klik sudut, klik kanan selesai)"
            class="hidden md:flex py-1 px-1 rounded-xs bg-white hover:bg-amber-50 border border-slate-300 hover:border-amber-400 font-bold text-slate-800 items-center justify-center gap-1 cursor-pointer">
            <span class="text-amber-600">⬠</span><span>Polygon</span>
          </button>
          <button type="button" onclick="startSpatialSelectMode('freehand')" title="Select by Freehand (Tahan & geser kursor)"
            class="hidden md:flex py-1 px-1 rounded-xs bg-white hover:bg-amber-50 border border-slate-300 hover:border-amber-400 font-bold text-slate-800 items-center justify-center gap-1 cursor-pointer">
            <span class="text-amber-600">✍️</span><span>Freehand</span>
          </button>
          <button type="button" onclick="startSpatialSelectMode('radius')" title="Select by Radius (Klik pusat & tarik)"
            class="hidden md:flex py-1 px-1 rounded-xs bg-white hover:bg-amber-50 border border-slate-300 hover:border-amber-400 font-bold text-slate-800 items-center justify-center gap-1 cursor-pointer">
            <span class="text-amber-600">⭕</span><span>Radius</span>
          </button>
        </div>

        <div class="grid grid-cols-12 gap-1 shrink-0">
          <button type="button" onclick="openSpatialAttributeTable()" title="Buka Tabel Layar Penuh (Semua Data)"
            class="col-span-6 py-1 px-1.5 rounded-xs bg-[#2B547E] hover:bg-[#1E3A5F] text-white font-bold flex items-center justify-between cursor-pointer transition">
            <span>▦ Table</span>
            <span class="px-1 py-0 rounded-xs bg-amber-400 text-slate-950 text-[8px] font-extrabold">${selCount}</span>
          </button>
          <button type="button" onclick="window.toggleSpatialFilterBox()" title="Buka/Tutup Filter Outlet di Peta"
            class="col-span-3 py-1 px-1 rounded-xs ${fSt.expanded || hasActiveFilter ? 'bg-sky-600 text-white border border-sky-700' : 'bg-white hover:bg-sky-50 text-sky-800 border border-sky-300'} font-bold flex items-center justify-center gap-0.5 cursor-pointer transition">
            <span>🔍</span><span>Filter</span>
          </button>
          <button type="button" onclick="clearSpatialSelection()" title="Hapus Seleksi"
            class="col-span-3 py-1 px-1 rounded-xs bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 font-bold flex items-center justify-center gap-0.5 cursor-pointer transition">
            <span>🧹</span><span>Clear</span>
          </button>
        </div>

        ${filterBoxHtml}

        ${quickTableHtml}
      </div>
    `;
  };
})();