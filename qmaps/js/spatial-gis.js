(function() {
  if (window.__QMAPS_SPATIAL_GIS_LOADED__) return;
  window.__QMAPS_SPATIAL_GIS_LOADED__ = true;

  window.spatialSelectedIds = window.spatialSelectedIds || new Set();
  window.spatialDirtyOutletIds = window.spatialDirtyOutletIds || new Set();

  let activeSpatialMode = null; // 'touch' | 'polygon' | 'freehand' | 'radius'
  let spatialDrawLayer = null;
  let tempDrawPoints = [];
  let tempShapeOverlay = null;
  let isFreehandDrawing = false;
  let radiusCenterLL = null;
  let attrShowSelectedOnly = true;

  const FULL_81_CALLSHEET_HEADERS = [
    'Id', 'Customer', 'Company', 'Amo', 'WH', 'CH', 'REG', 'Nama SR', 'Nik',
    'Leader', 'Nik Leader', 'Driver', 'Nik Driver', 'In-Out', 'Unit',
    'KPP Status', 'Outlet Status', 'Phone', 'Address', 'Kelurahan', 'Kecamatan',
    'Kabupaten', 'Provinsi', 'Kode Pos', 'Latitude', 'Longitude', 'Latlong',
    'Cat CH', 'Sub Channel', 'Segment', 'Class', 'Visit Day', 'Visit Week',
    'Frequency', 'Last Visit', 'Last Order', 'Credit Limit', 'Payment Term',
    'NPWP', 'Owner Name', 'Owner Phone', 'Created Date', 'Updated Date',
    'Zone', 'Route', 'Cluster', 'Territory', 'Sub Territory', 'Area Code',
    'Distrik', 'Pasar', 'Landmark', 'Note', 'Status Aktif', 'Foto Outlet',
    'Keterangan 1', 'Keterangan 2', 'Keterangan 3', 'Target Vol', 'Actual Vol',
    'Ach %', 'Sku Active', 'Branding', 'Display', 'Cooler', 'Promo',
    'Loyalty', 'Tier', 'Point', 'Voucher', 'Survey Status', 'Audit Status',
    'Verify GPS', 'Radius Check', 'Distance', 'Last Sync', 'Source',
    'Batch', 'Remark', 'Flag', 'Extra'
  ];

  function getInquiryHeaders() {
    if (typeof window.getActiveDbHeaders === 'function') {
      const h = window.getActiveDbHeaders();
      if (Array.isArray(h) && h.length > 10) return h;
    }
    if (Array.isArray(state.dbHeaders) && state.dbHeaders.length > 10) {
      return String(state.dbHeaders[0]).trim().toUpperCase() === 'NO'
        ? state.dbHeaders.slice(1)
        : state.dbHeaders;
    }
    return FULL_81_CALLSHEET_HEADERS;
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
      if (v !== undefined && v !== null && v !== '-') return v;
    }
    const upper = String(colName || '').trim().toUpperCase();
    if (upper === 'ID') return o.id ?? '-';
    if (upper === 'CUSTOMER') return o.customer || o.id || '-';
    if (upper === 'COMPANY') return o.company || o.name || '-';
    if (upper === 'AMO') return o.amo || '-';
    if (upper === 'WH') return o.wh || '-';
    if (upper === 'CH' || upper === 'CHANNEL' || upper === 'CAT CH') return o.channel || o.category || '-';
    if (upper === 'REG' || upper === 'REGION') return o.reg || '-';
    if (upper === 'NAMA SR') return o.srName || '-';
    if (upper === 'NIK') return o.srNik || '-';
    if (upper === 'KPP STATUS') return o.kppStatus || '-';
    if (upper === 'OUTLET STATUS') return o.status || '-';
    if (upper === 'PHONE') return o.phone || '-';
    if (upper === 'LATITUDE') return o.lat ?? '-';
    if (upper === 'LONGITUDE') return o.lng ?? '-';
    if (Array.isArray(o.rawRow) && cIdx >= 0) {
      if (o.rawRow.length >= 81 && o.rawRow[cIdx] !== undefined) return o.rawRow[cIdx];
      if (cIdx - 1 >= 0 && o.rawRow[cIdx - 1] !== undefined) return o.rawRow[cIdx - 1];
    }
    return '-';
  }

  async function ensureFull81ColumnsReady() {
    if (typeof ensureErpReportsLoaded === 'function') {
      await ensureErpReportsLoaded();
    } else if (typeof window.getActiveDbHeaders !== 'function' && typeof window.loadExternalScriptOnce === 'function') {
      try {
        await window.loadExternalScriptOnce('js/erp-reports.js?v=202612101815');
      } catch (_) {}
    }
    const hasRaw = Array.isArray(state.outlets) && state.outlets.length > 0 && Array.isArray(state.outlets[0].rawRow);
    if (!hasRaw && state.currentUser && typeof loadCallsheetCustomers === 'function') {
      try {
        await loadCallsheetCustomers(state.currentUser.region, false, true);
      } catch (_) {}
    }
  }

  function ensureSpatialAttrModalInjected() {
    if (document.getElementById('spatialAttrModal')) return;

    const modalHtml = `
      <div id="spatialAttrModal" class="hidden fixed inset-0 z-[9995] bg-slate-950/75 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4">
        <div class="bg-white border border-slate-400 rounded-xs shadow-2xl w-full max-w-6xl h-[86vh] flex flex-col overflow-hidden text-[11px]">
          <div class="bg-[#2B547E] text-white px-3 py-2 flex items-center justify-between gap-2 shrink-0">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-amber-300 font-extrabold">▦</span>
              <span id="attrModalTitle" class="font-extrabold truncate">
                Customer_Database — Features Total: 0, Selected: 0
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

            <select id="bulkEditColumnSelect" onchange="onBulkColumnChanged()"
              style="background-color:#ffffff;color:#0f172a;"
              class="px-2 py-1 bg-white border border-amber-400 rounded-xs font-extrabold text-slate-900 min-w-[175px]">
              <option value="" style="background-color:#ffffff;color:#0f172a;">-- Pilih Nama Kolom --</option>
            </select>

            <span class="font-bold text-slate-500">=</span>

            <input type="text" id="bulkEditValueInput" list="bulkEditValueSuggestions"
              placeholder="Ketik nilai baru untuk semua baris terpilih..."
              class="flex-1 min-w-[200px] px-2.5 py-1 bg-white border border-slate-300 rounded-xs font-bold text-slate-800 focus:outline-none focus:border-blue-600" />
            <datalist id="bulkEditValueSuggestions"></datalist>

            <button type="button" onclick="applyBulkEditToSelectedRows()"
              class="px-3 py-1 rounded-xs bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-[10.5px] shadow-2xs cursor-pointer transition">
              Update Selected (<span id="bulkEditTargetCount">0</span>)
            </button>

            <button type="button" id="saveBulkChangesBtn" onclick="saveBulkAttributeChangesToServer()"
              class="px-3 py-1 rounded-xs bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[10.5px] shadow-2xs cursor-pointer transition">
              💾 Save Changes (<span id="bulkDirtyCount">0</span>)
            </button>
          </div>

          <div class="flex-1 overflow-auto bg-white">
            <table id="spatialAttrTable" class="table-fixed border-collapse text-[10.5px] whitespace-nowrap">
              <thead id="spatialAttrHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
              <tbody id="spatialAttrBody" class="divide-y divide-slate-200 text-slate-800"></tbody>
            </table>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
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
    const badge = document.getElementById('qgisSelectedBadge');
    const countEl = document.getElementById('qgisSelectedCount');
    const targetCountEl = document.getElementById('bulkEditTargetCount');
    const dirtyCountEl = document.getElementById('bulkDirtyCount');
    const panelCountEl = document.getElementById('panelSpatialSelectedCount');

    if (countEl) countEl.textContent = count.toLocaleString('id-ID');
    if (targetCountEl) targetCountEl.textContent = count.toLocaleString('id-ID');
    if (dirtyCountEl) dirtyCountEl.textContent = window.spatialDirtyOutletIds.size.toLocaleString('id-ID');
    if (panelCountEl) panelCountEl.textContent = count.toLocaleString('id-ID');
    if (badge) {
      badge.classList.toggle('hidden', count === 0);
      badge.classList.toggle('flex', count > 0);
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
    radiusCenterLL = null;
    if (spatialDrawLayer && typeof gojekMap !== 'undefined' && gojekMap) {
      spatialDrawLayer.clearLayers();
    }
    window.spatialSelectedIds.clear();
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

    const labels = {
      touch: 'CORET',
      polygon: 'POLY',
      freehand: 'DRAW',
      radius: 'RAD'
    };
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
      color: '#ef4444',
      weight: 2.5,
      fillColor: '#facc15',
      fillOpacity: 0.28,
      interactive: false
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
      color: '#ef4444',
      weight: 2.5,
      fillColor: '#facc15',
      fillOpacity: 0.28,
      interactive: false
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
      if (Math.hypot(lastPt[0] - e.latlng.lat, lastPt[1] - e.latlng.lng) < 0.00001) {
        return;
      }
    }
    tempDrawPoints.push([e.latlng.lat, e.latlng.lng]);
    if (tempShapeOverlay) spatialDrawLayer.removeLayer(tempShapeOverlay);
    tempShapeOverlay = L.polygon(tempDrawPoints, {
      color: '#ef4444',
      weight: 2,
      fillColor: '#facc15',
      fillOpacity: 0.22,
      interactive: false
    }).addTo(spatialDrawLayer);
  }

  function onPolygonMouseMove(e) {
    if (activeSpatialMode !== 'polygon' || tempDrawPoints.length === 0) return;
    const previewPts = [...tempDrawPoints, [e.latlng.lat, e.latlng.lng]];
    if (tempShapeOverlay) spatialDrawLayer.removeLayer(tempShapeOverlay);
    tempShapeOverlay = L.polygon(previewPts, {
      color: '#ef4444',
      weight: 1.8,
      dashArray: '5, 5',
      fillColor: '#facc15',
      fillOpacity: 0.18,
      interactive: false
    }).addTo(spatialDrawLayer);
  }

  function onPolygonFinish(e) {
    if (e && e.originalEvent && typeof e.originalEvent.preventDefault === 'function') {
      e.originalEvent.preventDefault();
    }
    if (activeSpatialMode !== 'polygon') return;

    if (tempDrawPoints.length < 3) {
      if (typeof showToast === 'function') {
        showToast('Minimal buat 3 titik sudut untuk menutup area poligon.', 'warning');
      }
      return;
    }

    const finalPoly = [...tempDrawPoints];
    cleanupMapDrawListeners();
    activeSpatialMode = null;

    if (tempShapeOverlay) spatialDrawLayer.removeLayer(tempShapeOverlay);
    tempShapeOverlay = L.polygon(finalPoly, {
      color: '#ef4444',
      weight: 2.2,
      fillColor: '#facc15',
      fillOpacity: 0.25,
      interactive: false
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
        color: '#ef4444',
        weight: 2,
        fillColor: '#facc15',
        fillOpacity: 0.24,
        interactive: false
      }).addTo(spatialDrawLayer);
    } else if (activeSpatialMode === 'radius' && radiusCenterLL) {
      const rMeters = calcDistanceMeters(radiusCenterLL.lat, radiusCenterLL.lng, e.latlng.lat, e.latlng.lng) || 50;
      if (tempShapeOverlay) spatialDrawLayer.removeLayer(tempShapeOverlay);
      tempShapeOverlay = L.circle(radiusCenterLL, {
        radius: rMeters,
        color: '#ef4444',
        weight: 2,
        fillColor: '#facc15',
        fillOpacity: 0.24,
        interactive: false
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
    (state.outlets || []).forEach(o => {
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return;
      if (isPointInsidePolygon(Number(o.lat), Number(o.lng), polyCoords)) {
        window.spatialSelectedIds.add(String(o.id));
      }
    });
    setAttrTableButtonVisible(true);
    window.qgisLayerStyle.activeTab = 'spatial';
    const panelPoly = document.getElementById('qgisLayerStylingPanel');
    if (panelPoly) { panelPoly.classList.remove('hidden'); panelPoly.classList.add('flex'); }
    if (typeof window.renderQgisStyleTabBody === 'function') window.renderQgisStyleTabBody();
    updateSpatialSelectionBadge();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
    if (typeof showToast === 'function') {
      showToast(`${window.spatialSelectedIds.size} outlet terpilih di dalam area seleksi.`, 'success');
    }
  }

  function selectOutletsInsideRadius(cLat, cLng, radiusM) {
    window.spatialSelectedIds.clear();
    (state.outlets || []).forEach(o => {
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return;
      const d = calcDistanceMeters(cLat, cLng, Number(o.lat), Number(o.lng));
      if (d !== null && d <= radiusM) {
        window.spatialSelectedIds.add(String(o.id));
      }
    });
    setAttrTableButtonVisible(true);
    window.qgisLayerStyle.activeTab = 'spatial';
    const panelRad = document.getElementById('qgisLayerStylingPanel');
    if (panelRad) { panelRad.classList.remove('hidden'); panelRad.classList.add('flex'); }
    if (typeof window.renderQgisStyleTabBody === 'function') window.renderQgisStyleTabBody();
    updateSpatialSelectionBadge();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
    if (typeof showToast === 'function') {
      showToast(`${window.spatialSelectedIds.size} outlet terpilih dalam radius ${formatDistanceText(radiusM)}.`, 'success');
    }
  }

  window.__spatialOpenAttrImpl = async function() {
    ensureSpatialAttrModalInjected();
    await ensureFull81ColumnsReady();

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
      headers.forEach((h, idx) => {
        if (idx <= 1) return;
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
    const toggleBtn = document.getElementById('attrToggleSelectedOnlyBtn');
    if (toggleBtn) {
      toggleBtn.textContent = attrShowSelectedOnly ? 'Selected Only' : 'Show All';
      toggleBtn.className = attrShowSelectedOnly
        ? 'px-2.5 py-0.5 rounded-xs bg-amber-400 text-slate-950 font-extrabold text-[10px] cursor-pointer'
        : 'px-2.5 py-0.5 rounded-xs bg-white/20 text-white font-bold text-[10px] cursor-pointer';
    }
    renderSpatialAttributeTable();
  };

  window.onBulkColumnChanged = function() {
    const colName = document.getElementById('bulkEditColumnSelect')?.value || '';
    const dl = document.getElementById('bulkEditValueSuggestions');
    if (!dl) return;
    dl.innerHTML = '';
    if (!colName) return;

    const headers = getInquiryHeaders();
    const cIdx = getInquiryColIdx(headers, colName);
    if (cIdx < 0) return;

    const uniqueVals = new Set();
    (state.outlets || []).forEach(o => {
      const v = String(getInquiryCellValue(o, colName, cIdx) || '').trim();
      if (v && v !== '-' && uniqueVals.size < 80) uniqueVals.add(v);
    });

    [...uniqueVals].sort().forEach(v => {
      const opt = document.createElement('option');
      opt.value = v;
      dl.appendChild(opt);
    });
  };

  function renderSpatialAttributeTable() {
    const thead = document.getElementById('spatialAttrHead');
    const tbody = document.getElementById('spatialAttrBody');
    const titleEl = document.getElementById('attrModalTitle');
    if (!thead || !tbody) return;

    const headers = getInquiryHeaders();
    const allOutlets = Array.isArray(state.outlets) ? state.outlets : [];
    const rowsToShow = attrShowSelectedOnly
      ? allOutlets.filter(o => window.spatialSelectedIds.has(String(o.id)))
      : allOutlets;

    if (titleEl) {
      titleEl.textContent = `Customer_Database — Features Total: ${allOutlets.length.toLocaleString('id-ID')}, Showing: ${rowsToShow.length.toLocaleString('id-ID')}, Selected: ${window.spatialSelectedIds.size.toLocaleString('id-ID')}`;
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
      return;
    }

    const slice = rowsToShow.slice(0, 600);
    tbody.innerHTML = slice.map((o, idx) => {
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
            ${idx + 1}${isDirty ? '*' : ''}
          </td>
          ${cells}
        </tr>
      `;
    }).join('');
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

  window.applyBulkEditToSelectedRows = function() {
    const colName = document.getElementById('bulkEditColumnSelect')?.value || '';
    const newValue = document.getElementById('bulkEditValueInput')?.value ?? '';

    if (!colName) {
      if (typeof showToast === 'function') showToast('Pilih nama kolom yang ingin diubah terlebih dahulu.', 'warning');
      return;
    }
    if (window.spatialSelectedIds.size === 0) {
      if (typeof showToast === 'function') showToast('Belum ada baris outlet yang diseleksi.', 'warning');
      return;
    }

    const headers = getInquiryHeaders();
    const cIdx = getInquiryColIdx(headers, colName);
    const colUpper = colName.trim().toUpperCase();
    let updatedCount = 0;

    (state.outlets || []).forEach(o => {
      const idStr = String(o.id);
      if (!window.spatialSelectedIds.has(idStr)) return;

      if (!Array.isArray(o.rawRow)) {
        o.rawRow = headers.map((h, i) => getInquiryCellValue(o, h, i));
      }
      if (o.rawRow.length >= 81 && cIdx >= 0) {
        o.rawRow[cIdx] = newValue;
      } else if (cIdx - 1 >= 0) {
        o.rawRow[cIdx - 1] = newValue;
      }

      if (colUpper === 'REG' || colUpper === 'REGION') o.reg = newValue;
      else if (colUpper === 'WH') o.wh = newValue;
      else if (colUpper === 'AMO') o.amo = newValue;
      else if (colUpper === 'COMPANY') { o.company = newValue; o.name = newValue; }
      else if (colUpper === 'CH' || colUpper === 'CHANNEL' || colUpper === 'CAT CH') { o.channel = newValue; o.category = newValue; }
      else if (colUpper === 'KPP STATUS') o.kppStatus = newValue;
      else if (colUpper === 'OUTLET STATUS') o.status = newValue;
      else if (colUpper === 'NAMA SR') o.srName = newValue;
      else if (colUpper === 'NIK') o.srNik = newValue;
      else if (colUpper === 'PHONE') o.phone = newValue;

      window.spatialDirtyOutletIds.add(idStr);
      updatedCount++;
    });

    updateSpatialSelectionBadge();
    renderSpatialAttributeTable();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
    if (typeof renderOutlets === 'function') renderOutlets();

    if (typeof showToast === 'function') {
      showToast(`Kolom "${colName}" berhasil diubah menjadi "${newValue}" pada ${updatedCount} outlet! Klik Save Changes untuk menyimpan ke server.`, 'success');
    }
  };

  window.saveBulkAttributeChangesToServer = async function() {
    if (window.spatialDirtyOutletIds.size === 0) {
      if (typeof showToast === 'function') showToast('Tidak ada perubahan yang perlu disimpan.', 'info');
      return;
    }

    const btn = document.getElementById('saveBulkChangesBtn');
    if (btn) btn.disabled = true;

    const headers = getInquiryHeaders();
    const modifiedRecords = (state.outlets || [])
      .filter(o => window.spatialDirtyOutletIds.has(String(o.id)))
      .map(o => {
        const recordObj = { id: o.id };
        headers.forEach((h, idx) => {
          recordObj[h] = getInquiryCellValue(o, h, idx);
        });
        return recordObj;
      });

    try {
      const d1Resp = await fetch('https://ktng.asia/api/customers/bulk-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updates: modifiedRecords })
      });
      const d1Json = await d1Resp.json();

      if (typeof callAppsScript === 'function') {
        callAppsScript({
          action: 'bulkUpdateCustomers',
          updates: JSON.stringify(modifiedRecords)
        }).catch(() => {});
      }

      if (d1Json && d1Json.success) {
        window.spatialDirtyOutletIds.clear();
        if (state.currentUser && state.currentUser.region) {
          localStorage.removeItem(`qmaps_cache_data_${state.currentUser.region}`);
        }
        updateSpatialSelectionBadge();
        renderSpatialAttributeTable();
        if (typeof loadCallsheetCustomers === 'function' && state.currentUser) {
          loadCallsheetCustomers(state.currentUser.region, false, false);
        }
        if (typeof showToast === 'function') {
          showToast(`Berhasil menyimpan ${modifiedRecords.length} outlet ke Database D1!`, 'success');
        }
      } else if (typeof showToast === 'function') {
        showToast((d1Json && d1Json.message) || 'Perubahan diterapkan di sesi lokal.', 'warning');
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal menyimpan ke server: ' + err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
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

  // =========================================================================
  // UNIFIED QGIS LAYER STYLING + SPATIAL SUITE (DEFAULT Q-MAPS / CATEGORIZED)
  // =========================================================================
  const QGIS_PALETTE = [
    '#22C55E', '#38BDF8', '#6366F1', '#EAB308', '#EC4899',
    '#F97316', '#14B8A6', '#A855F7', '#EF4444', '#84CC16',
    '#06B6D4', '#F43F5E', '#8B5CF6', '#10B981', '#F59E0B'
  ];

  window.qgisLayerStyle = window.qgisLayerStyle || {
    activeTab: 'symbology',     // Symbology paling atas sebagai default
    symbologyMode: 'default',   // 'default' (Default Q-Maps) | 'categorized' (Categorized)
    iconType: 'default',
    strokeColor: '#0F172A',
    categoryField: 'REG',
    categoryColors: {},
    categoryIcons: {},
    categoryChecked: {},
    pointSize: 5,
    opacity: 1.0,
    labelMode: 'default',       // 'default' | 'single' | 'none'
    labelField: 'Id',
    labelSize: 10,
    labelColor: '#0F172A',
    labelBuffer: true,
    liveUpdate: true
  };

  let labelLayerGroup = null;

  function hashStringColor(str) {
    let h = 0;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h = ((h << 5) - h) + s.charCodeAt(i);
      h |= 0;
    }
    return QGIS_PALETTE[Math.abs(h) % QGIS_PALETTE.length];
  }

  function getOutletCategoryVal(outlet) {
    const cfg = window.qgisLayerStyle;
    const headers = getInquiryHeaders();
    const cIdx = getInquiryColIdx(headers, cfg.categoryField);
    return String(getInquiryCellValue(outlet, cfg.categoryField, cIdx) || '-').trim();
  }

  window.isQgisCategoryVisible = function(outlet) {
    const cfg = window.qgisLayerStyle;
    if (!cfg || cfg.symbologyMode !== 'categorized') return true;
    const val = getOutletCategoryVal(outlet);
    if (cfg.categoryChecked[val] === false) return false;
    return true;
  };

  window.resolveQgisOutletColor = function(outlet, isSpatialSel, isCurrentTarget) {
    if (isSpatialSel) return '#FACC15';
    const cfg = window.qgisLayerStyle;
    if (!cfg || cfg.symbologyMode === 'default') return null;
    const val = getOutletCategoryVal(outlet);
    if (!cfg.categoryColors[val]) {
      cfg.categoryColors[val] = hashStringColor(val);
    }
    return cfg.categoryColors[val];
  };

  window.resolveQgisOutletLabel = function(outlet) {
    const cfg = window.qgisLayerStyle;
    if (!cfg || cfg.labelMode === 'default') return null;
    if (cfg.labelMode === 'none') return '';
    const headers = getInquiryHeaders();
    const cIdx = getInquiryColIdx(headers, cfg.labelField);
    const val = getInquiryCellValue(outlet, cfg.labelField, cIdx);
    return val !== undefined && val !== null && val !== '-' ? String(val) : '';
  };

  window.resolveQgisOutletIconSvg = function(outlet, customColor, isCurrentTarget) {
    const cfg = window.qgisLayerStyle;
    if (!cfg) return null;

    if (cfg.symbologyMode === 'default') {
      const isDefaultSliders = Number(cfg.pointSize) === 5 && Number(cfg.opacity) === 1;
      if (isDefaultSliders && !customColor) return null;
    }

    const val = getOutletCategoryVal(outlet);
    const chosenIcon = cfg.symbologyMode === 'categorized'
      ? (cfg.categoryIcons[val] || cfg.iconType || 'default')
      : (cfg.iconType || 'default');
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

    const bounds = gojekMap.getBounds().pad(0.15);
    const headers = getInquiryHeaders();
    const cIdx = getInquiryColIdx(headers, cfg.labelField);
    const shadowCss = cfg.labelBuffer
      ? 'text-shadow: -1px -1px 0 #fff, 1px -1px 0 #fff, -1px 1px 0 #fff, 1px 1px 0 #fff, 0 1px 3px rgba(0,0,0,0.45);'
      : '';

    let count = 0;
    (state.outlets || []).forEach(o => {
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

  function buildCategorizedQgisTableHtml() {
    const cfg = window.qgisLayerStyle;
    const headers = getInquiryHeaders();
    const cIdx = getInquiryColIdx(headers, cfg.categoryField);
    const counts = {};

    (state.outlets || []).forEach(o => {
      const val = String(getInquiryCellValue(o, cfg.categoryField, cIdx) || '-').trim();
      counts[val] = (counts[val] || 0) + 1;
      if (!cfg.categoryColors[val]) cfg.categoryColors[val] = hashStringColor(val);
      if (cfg.categoryChecked[val] === undefined) cfg.categoryChecked[val] = true;
    });

    const entries = Object.entries(counts).sort((a, b) => a[0].localeCompare(b[0]));
    const allChecked = entries.length > 0 && entries.every(([val]) => cfg.categoryChecked[val] !== false);

    return `
      <div class="flex-1 min-h-0 border border-slate-300 bg-white rounded-xs overflow-y-auto">
        <table class="w-full border-collapse text-[10px]">
          <thead class="sticky top-0 z-10 bg-[#E2E8F0] text-slate-700 font-extrabold border-b border-slate-300">
            <tr>
              <th class="w-7 px-1.5 py-1 text-center border-r border-slate-300" title="Select / Unselect All">
                <input type="checkbox" ${allChecked ? 'checked' : ''}
                  onchange="window.toggleAllQgisCategoryItems(this.checked)" class="cursor-pointer" />
              </th>
              <th class="px-2 py-1 text-left border-r border-slate-300">${cfg.categoryField} (${entries.length})</th>
              <th class="w-11 px-1 py-1 text-center border-r border-slate-300">Color</th>
              <th class="w-20 px-1 py-1 text-center">Icon</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            ${entries.length === 0
              ? `<tr><td colspan="4" class="py-6 text-center text-slate-400">Tidak ada data pada kolom ${cfg.categoryField}</td></tr>`
              : entries.map(([val, cnt]) => {
                  const safeVal = val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                  const isChk = cfg.categoryChecked[val] !== false;
                  const rowIcon = cfg.categoryIcons[val] || 'default';
                  return `
                    <tr class="hover:bg-blue-50/80 ${!isChk ? 'opacity-50 bg-slate-50' : ''}">
                      <td class="px-1.5 py-1 text-center border-r border-slate-200">
                        <input type="checkbox" ${isChk ? 'checked' : ''}
                          onchange="window.toggleSingleQgisCategoryItem('${safeVal}', this.checked)" class="cursor-pointer" />
                      </td>
                      <td class="px-2 py-1 font-bold text-slate-800 border-r border-slate-200 truncate max-w-[115px]" title="${val} (${cnt})">
                        ${val} <span class="font-normal text-slate-400">(${cnt})</span>
                      </td>
                      <td class="px-1 py-0.5 text-center border-r border-slate-200">
                        <input type="color" value="${cfg.categoryColors[val]}"
                          oninput="window.qgisLayerStyle.categoryColors['${safeVal}']=this.value; window.applyQgisLayerStyleFromUi();"
                          onchange="window.qgisLayerStyle.categoryColors['${safeVal}']=this.value; window.applyQgisLayerStyleFromUi();"
                          class="w-6 h-5 p-0 border border-slate-300 rounded-xs bg-transparent cursor-pointer" />
                      </td>
                      <td class="px-1 py-0.5 text-center">
                        <select onchange="window.qgisLayerStyle.categoryIcons['${safeVal}']=this.value; window.applyQgisLayerStyleFromUi();"
                          style="background-color:#ffffff;color:#0f172a;"
                          class="w-full px-1 py-0.5 bg-white border border-slate-300 rounded-xs text-[9.5px] font-bold text-slate-800 cursor-pointer">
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
    const headers = getInquiryHeaders();
    const cIdx = getInquiryColIdx(headers, cfg.categoryField);
    (state.outlets || []).forEach(o => {
      const val = String(getInquiryCellValue(o, cfg.categoryField, cIdx) || '-').trim();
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
      panelEl.style.right = 'auto';
      panelEl.style.left = `${rect.left}px`;
      panelEl.style.top = `${rect.top}px`;
      panelEl.style.width = `${rect.width}px`;
      panelEl.style.height = `${rect.height}px`;
      actionState = {
        type,
        startX: pt.x,
        startY: pt.y,
        startLeft: rect.left,
        startTop: rect.top,
        startW: rect.width,
        startH: rect.height
      };
    };

    const onMove = (ev) => {
      if (!actionState) return;
      const pt = getClientXY(ev);
      const dx = pt.x - actionState.startX;
      const dy = pt.y - actionState.startY;
      const minW = 280;
      const maxW = window.innerWidth - 20;
      const minH = 280;
      const maxH = window.innerHeight - 24;

      if (actionState.type === 'drag') {
        const nextL = Math.max(8, Math.min(window.innerWidth - actionState.startW - 8, actionState.startLeft + dx));
        const nextT = Math.max(8, Math.min(window.innerHeight - 60, actionState.startTop + dy));
        panelEl.style.left = `${nextL}px`;
        panelEl.style.top = `${nextT}px`;
        return;
      }

      if (actionState.type.includes('e')) {
        const newW = Math.max(minW, Math.min(maxW, actionState.startW + dx));
        panelEl.style.width = `${newW}px`;
      }
      if (actionState.type.includes('w')) {
        const rawW = actionState.startW - dx;
        if (rawW >= minW && rawW <= maxW) {
          panelEl.style.width = `${rawW}px`;
          panelEl.style.left = `${actionState.startLeft + dx}px`;
        }
      }
      if (actionState.type.includes('s')) {
        const newH = Math.max(minH, Math.min(maxH, actionState.startH + dy));
        panelEl.style.height = `${newH}px`;
      }
    };

    const onEnd = () => {
      actionState = null;
    };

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
  }

  function ensureLayerStylingPanelInjected() {
    if (document.getElementById('qgisLayerStylingPanel')) return;

    const panelHtml = `
      <div id="qgisLayerStylingPanel"
        style="width: 360px; height: 520px; top: 56px; right: 16px;"
        class="hidden fixed z-[9990] bg-[#F0F0F0] border border-slate-400 rounded-xs shadow-2xl text-[11px] text-slate-800 select-none flex flex-col overflow-hidden">
        
        <div data-resize-dir="w" title="Geser tepi kiri untuk ubah lebar" class="absolute top-0 bottom-0 left-0 w-1.5 cursor-ew-resize z-30 hover:bg-sky-400/40"></div>
        <div data-resize-dir="e" title="Geser tepi kanan untuk ubah lebar" class="absolute top-0 bottom-0 right-0 w-1.5 cursor-ew-resize z-30 hover:bg-sky-400/40"></div>
        <div data-resize-dir="s" title="Geser tepi bawah untuk ubah tinggi" class="absolute left-0 right-0 bottom-0 h-1.5 cursor-ns-resize z-30 hover:bg-sky-400/40"></div>
        <div data-resize-dir="sw" title="Geser sudut kiri bawah" class="absolute left-0 bottom-0 w-3 h-3 cursor-nesw-resize z-40"></div>
        <div data-resize-dir="se" title="Geser sudut kanan bawah" class="absolute right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize z-40 flex items-end justify-end p-0.5 text-[8px] text-slate-500">◢</div>

        <div data-panel-drag="1" title="Geser untuk memindahkan posisi panel"
          class="bg-[#2B547E] text-white px-3 py-1.5 flex items-center justify-between shrink-0 cursor-move">
          <div class="flex items-center gap-1.5 font-extrabold truncate">
            <span>🎨</span>
            <span class="truncate">GIS Spatial &amp; Layer Styling</span>
          </div>
          <button type="button" onmousedown="event.stopPropagation()" onclick="closeQgisLayerStylingPanel()"
            class="w-5 h-5 rounded-xs bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] flex items-center justify-center cursor-pointer shrink-0">
            ✕
          </button>
        </div>

        <div class="px-2 py-1.5 border-b border-slate-300 bg-[#F8FAFC] shrink-0">
          <div class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs font-bold text-slate-700 flex items-center justify-between gap-1.5 truncate">
            <span class="truncate"><span class="text-sky-600 mr-1">⁙</span>Customer_Database (${getInquiryHeaders().length} Kolom)</span>
            <span class="text-[9px] font-mono text-amber-700 bg-amber-100 px-1.5 rounded-xs shrink-0">Sel: <b id="panelSpatialSelectedCount">0</b></span>
          </div>
        </div>

        <!-- Strip Urutan Baru: 1. Symbology (Paling Atas), 2. Labels, 3. Spatial Tools -->
        <div class="flex-1 min-h-0 flex overflow-hidden">
          <div class="w-10 bg-[#4A5568] flex flex-col items-center py-2 gap-2 shrink-0">
            <button type="button" id="qgisStyleTabSymbology" onclick="switchQgisStyleTab('symbology')" title="Symbology (Default Q-Maps / Categorized)"
              class="w-7 h-7 rounded-xs flex items-center justify-center text-sm cursor-pointer transition text-slate-200 hover:bg-white/10">
              🖌️
            </button>
            <button type="button" id="qgisStyleTabLabels" onclick="switchQgisStyleTab('labels')" title="Labels (Label Kolom)"
              class="w-7 h-7 rounded-xs flex items-center justify-center text-sm cursor-pointer transition text-slate-200 hover:bg-white/10">
              🏷️
            </button>
            <button type="button" id="qgisStyleTabSpatial" onclick="switchQgisStyleTab('spatial')" title="Spatial Selection Tools"
              class="w-7 h-7 rounded-xs flex items-center justify-center text-sm cursor-pointer transition text-slate-200 hover:bg-white/10">
              ⬠
            </button>
          </div>

          <div id="qgisStyleBodyContent" class="flex-1 min-w-0 min-h-0 p-2.5 flex flex-col gap-2 bg-[#F4F4F4] overflow-hidden"></div>
        </div>

        <div class="bg-[#E2E8F0] border-t border-slate-300 px-2.5 py-1.5 flex items-center justify-between gap-2 shrink-0">
          <label class="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
            <input type="checkbox" id="qgisLiveUpdateChk" checked
              onchange="window.qgisLayerStyle.liveUpdate=this.checked; if(this.checked) window.applyQgisLayerStyleFromUi(true);" />
            <span>Live update</span>
          </label>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="resetQgisLayerStyle()"
              class="px-2 py-0.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-xs font-bold text-slate-700 cursor-pointer">
              Reset
            </button>
            <button type="button" onclick="window.applyQgisLayerStyleFromUi(true)"
              class="px-3 py-0.5 bg-[#2B547E] hover:bg-[#1E3A5F] text-white rounded-xs font-bold cursor-pointer">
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
    const headers = getInquiryHeaders();
    const selCount = window.spatialSelectedIds.size;

    ['Symbology', 'Labels', 'Spatial'].forEach(key => {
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
      body.innerHTML = `
        <!-- Dropdown Paling Atas: Default Q-Maps vs Categorized -->
        <div class="shrink-0">
          <select onchange="window.onQgisSymbologyModeChanged(this.value)"
            style="background-color:#ffffff;color:#0f172a;"
            class="w-full px-2 py-1.5 bg-white border border-slate-400 rounded-xs font-extrabold text-slate-900 cursor-pointer">
            <option value="default" ${!isCategorized ? 'selected' : ''}>Default Q-Maps</option>
            <option value="categorized" ${isCategorized ? 'selected' : ''}>Categorized</option>
          </select>
        </div>

        <!-- Pilihan Value (Hanya Muncul Saat Categorized Dipilih) -->
        ${isCategorized ? `
          <div class="grid grid-cols-4 items-center gap-2 shrink-0">
            <span class="font-extrabold text-slate-700">Value</span>
            <select onchange="window.onQgisCategoryFieldChanged(this.value)"
              style="background-color:#ffffff;color:#0f172a;"
              class="col-span-3 w-full px-2 py-1 bg-white border border-amber-400 rounded-xs font-extrabold text-slate-900 cursor-pointer">
              ${headers.map(h => `<option value="${h}" ${cfg.categoryField === h ? 'selected' : ''}>abc  ${h}</option>`).join('')}
            </select>
          </div>
        ` : ''}

        <!-- Style (Size & Opacity) Dipindah Tepat Di Bawah Value -->
        <div class="grid grid-cols-3 items-center gap-2 pt-1 border-t border-slate-300 shrink-0">
          <span class="font-semibold text-slate-600">Size</span>
          <input type="range" min="3" max="12" step="0.5" value="${cfg.pointSize}"
            oninput="window.qgisLayerStyle.pointSize=Number(this.value); document.getElementById('qgisSizeVal').textContent=this.value+' px'; window.applyQgisLayerStyleFromUi();"
            class="w-full" />
          <span id="qgisSizeVal" class="font-mono text-right font-bold">${cfg.pointSize} px</span>
        </div>

        <div class="grid grid-cols-3 items-center gap-2 pb-1 border-b border-slate-300 shrink-0">
          <span class="font-semibold text-slate-600">Opacity</span>
          <input type="range" min="0.1" max="1" step="0.05" value="${cfg.opacity}"
            oninput="window.qgisLayerStyle.opacity=Number(this.value); document.getElementById('qgisOpVal').textContent=Math.round(this.value*100)+'%'; window.applyQgisLayerStyleFromUi();"
            class="w-full" />
          <span id="qgisOpVal" class="font-mono text-right font-bold">${Math.round(cfg.opacity * 100)}%</span>
        </div>

        <!-- Tabel Unique Value Memanjang Penuh Ke Bawah Dengan Scrollbar Di Dalam Frame -->
        ${isCategorized
          ? buildCategorizedQgisTableHtml()
          : `<div class="flex-1 flex items-center justify-center text-center text-[10px] text-slate-400 px-3">
               Mode <b>Default Q-Maps</b> aktif (Status / KPP).<br/>Pilih <b>Categorized</b> di atas untuk menampilkan daftar nilai unik per kolom.
             </div>`
        }
      `;
    } else if (cfg.activeTab === 'labels') {
      body.innerHTML = `
        <div class="space-y-2 overflow-y-auto flex-1 pr-0.5">
          <div class="space-y-1">
            <div class="text-[10px] font-extrabold text-slate-600 uppercase">Mode Label Peta</div>
            <select onchange="window.qgisLayerStyle.labelMode=this.value; window.renderQgisStyleTabBody(); window.applyQgisLayerStyleFromUi();"
              style="background-color:#ffffff;color:#0f172a;"
              class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs font-bold text-slate-900">
              <option value="default" ${cfg.labelMode === 'default' ? 'selected' : ''}>Default Labels (Zoom ≥ 16)</option>
              <option value="single" ${cfg.labelMode === 'single' ? 'selected' : ''}>Single Labels (Tampil Terus)</option>
              <option value="none" ${cfg.labelMode === 'none' ? 'selected' : ''}>No Labels (Sembunyikan)</option>
            </select>
          </div>

          <div class="grid grid-cols-3 items-center gap-2">
            <span class="font-semibold text-slate-600">Label Kolom (${headers.length})</span>
            <select onchange="window.onQgisLabelFieldChanged(this.value)"
              style="background-color:#ffffff;color:#0f172a;"
              class="col-span-2 w-full px-2 py-1 bg-white border border-blue-500 rounded-xs font-bold text-slate-900">
              ${headers.map((h, i) => `<option value="${h}" ${cfg.labelField === h ? 'selected' : ''}>${i + 1}. ${h}</option>`).join('')}
            </select>
          </div>

          <div class="grid grid-cols-3 items-center gap-2">
            <span class="font-semibold text-slate-600">Font Size</span>
            <input type="number" min="7" max="22" value="${cfg.labelSize}"
              oninput="window.qgisLayerStyle.labelSize=Number(this.value)||10; window.applyQgisLayerStyleFromUi();"
              onchange="window.qgisLayerStyle.labelSize=Number(this.value)||10; window.applyQgisLayerStyleFromUi();"
              class="col-span-2 w-full px-2 py-1 bg-white border border-slate-300 rounded-xs font-bold text-slate-900" />
          </div>

          <div class="grid grid-cols-3 items-center gap-2">
            <span class="font-semibold text-slate-600">Text Color</span>
            <input type="color" value="${cfg.labelColor}"
              oninput="window.qgisLayerStyle.labelColor=this.value; window.applyQgisLayerStyleFromUi();"
              onchange="window.qgisLayerStyle.labelColor=this.value; window.applyQgisLayerStyleFromUi();"
              class="col-span-2 w-full h-7 bg-white border border-slate-300 rounded-xs cursor-pointer" />
          </div>

          <label class="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer pt-1">
            <input type="checkbox" ${cfg.labelBuffer ? 'checked' : ''}
              onchange="window.qgisLayerStyle.labelBuffer=this.checked; window.applyQgisLayerStyleFromUi();" />
            <span>Text Buffer (Outline Putih)</span>
          </label>
        </div>
      `;
    } else {
      body.innerHTML = `
        <div class="space-y-2 overflow-y-auto flex-1 pr-0.5">
          <div class="text-[10px] font-extrabold text-[#2B547E] uppercase tracking-wider">
            Spatial Selection Tools
          </div>

          <div class="space-y-1.5">
            <button type="button" onclick="startSpatialSelectMode('touch')"
              class="md:hidden w-full p-2 rounded-xs bg-amber-50 hover:bg-amber-100 border border-amber-400 text-left flex items-center gap-2.5 cursor-pointer transition">
              <span class="text-base">👆</span>
              <div class="min-w-0">
                <div class="font-extrabold text-slate-900">Free Touchscreen</div>
                <div class="text-[9.5px] text-slate-600 truncate">Coret layar HP melingkari area outlet</div>
              </div>
            </button>

            <button type="button" onclick="startSpatialSelectMode('polygon')"
              class="hidden md:flex w-full p-2 rounded-xs bg-white hover:bg-amber-50 border border-slate-300 hover:border-amber-400 text-left items-center gap-2.5 cursor-pointer transition">
              <span class="text-amber-600 font-black text-sm">⬠</span>
              <div class="min-w-0">
                <div class="font-extrabold text-slate-800">Select by Polygon</div>
                <div class="text-[9.5px] text-slate-500 truncate">Klik sudut, klik kanan / Enter selesai</div>
              </div>
            </button>

            <button type="button" onclick="startSpatialSelectMode('freehand')"
              class="hidden md:flex w-full p-2 rounded-xs bg-white hover:bg-amber-50 border border-slate-300 hover:border-amber-400 text-left items-center gap-2.5 cursor-pointer transition">
              <span class="text-amber-600 font-black text-sm">✍️</span>
              <div class="min-w-0">
                <div class="font-extrabold text-slate-800">Select by Freehand</div>
                <div class="text-[9.5px] text-slate-500 truncate">Tahan &amp; geser kursor melingkari area</div>
              </div>
            </button>

            <button type="button" onclick="startSpatialSelectMode('radius')"
              class="hidden md:flex w-full p-2 rounded-xs bg-white hover:bg-amber-50 border border-slate-300 hover:border-amber-400 text-left items-center gap-2.5 cursor-pointer transition">
              <span class="text-amber-600 font-black text-sm">⭕</span>
              <div class="min-w-0">
                <div class="font-extrabold text-slate-800">Select by Radius</div>
                <div class="text-[9.5px] text-slate-500 truncate">Klik pusat &amp; tarik lingkaran radius</div>
              </div>
            </button>
          </div>

          <div class="pt-2 border-t border-slate-300 space-y-1.5">
            <div class="text-[10px] font-extrabold text-[#2B547E] uppercase tracking-wider">
              Attribute &amp; Selection Actions
            </div>

            <button type="button" onclick="openSpatialAttributeTable()"
              class="w-full py-2 px-2.5 rounded-xs bg-[#2B547E] hover:bg-[#1E3A5F] text-white font-extrabold flex items-center justify-between cursor-pointer transition shadow-2xs">
              <span>▦ Table</span>
              <span class="px-1.5 py-0.5 rounded-xs bg-amber-400 text-slate-950 text-[9px] font-black">${selCount} Selected</span>
            </button>

            <button type="button" onclick="clearSpatialSelection()"
              class="w-full py-1.5 px-2.5 rounded-xs bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition">
              <span>🧹</span>
              <span>Clear Selection</span>
            </button>
          </div>
        </div>
      `;
    }
    updateSpatialSelectionBadge();
  };

  window.onQgisSymbologyModeChanged = async function(mode) {
    window.qgisLayerStyle.symbologyMode = mode;
    if (mode === 'categorized') {
      await ensureFull81ColumnsReady();
    }
    window.renderQgisStyleTabBody();
    window.applyQgisLayerStyleFromUi();
  };

  window.onQgisCategoryFieldChanged = async function(colName) {
    window.qgisLayerStyle.categoryField = colName;
    await ensureFull81ColumnsReady();
    window.renderQgisStyleTabBody();
    window.applyQgisLayerStyleFromUi();
  };

  window.onQgisLabelFieldChanged = async function(colName) {
    window.qgisLayerStyle.labelField = colName;
    if (window.qgisLayerStyle.labelMode === 'default') {
      window.qgisLayerStyle.labelMode = 'single';
    }
    await ensureFull81ColumnsReady();
    window.renderQgisStyleTabBody();
    window.applyQgisLayerStyleFromUi();
  };

  window.switchQgisStyleTab = async function(tabName) {
    window.qgisLayerStyle.activeTab = tabName;
    if (tabName === 'symbology' && window.qgisLayerStyle.symbologyMode === 'categorized') {
      await ensureFull81ColumnsReady();
    }
    window.renderQgisStyleTabBody();
  };

  window.applyQgisLayerStyleFromUi = function(force = false) {
    applyQgisLayerStyling(force);
  };

  window.resetQgisLayerStyle = function() {
    window.qgisLayerStyle.symbologyMode = 'default';
    window.qgisLayerStyle.categoryChecked = {};
    window.qgisLayerStyle.categoryIcons = {};
    window.qgisLayerStyle.labelMode = 'default';
    window.qgisLayerStyle.pointSize = 5;
    window.qgisLayerStyle.opacity = 1.0;
    window.qgisLayerStyle.labelSize = 10;
    window.qgisLayerStyle.labelColor = '#0F172A';
    window.renderQgisStyleTabBody();
    applyQgisLayerStyling(true);
  };

  window.__spatialOpenStyleImpl = async function() {
    ensureLayerStylingPanelInjected();
    const panel = document.getElementById('qgisLayerStylingPanel');
    if (panel) {
      panel.classList.remove('hidden');
      panel.classList.add('flex');
    }
    window.renderQgisStyleTabBody();
    await ensureFull81ColumnsReady();
    window.renderQgisStyleTabBody();
  };
  window.openQgisLayerStylingPanel = window.__spatialOpenStyleImpl;

  window.closeQgisLayerStylingPanel = function() {
    const panel = document.getElementById('qgisLayerStylingPanel');
    if (panel) {
      panel.classList.add('hidden');
      panel.classList.remove('flex');
    }
  };
})();
