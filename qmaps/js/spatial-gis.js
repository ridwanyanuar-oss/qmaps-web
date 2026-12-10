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

  function getInquiryHeaders() {
    if (typeof window.getActiveDbHeaders === 'function') {
      return window.getActiveDbHeaders();
    }
    if (Array.isArray(state.dbHeaders) && state.dbHeaders.length > 0) {
      return String(state.dbHeaders[0]).trim().toUpperCase() === 'NO'
        ? state.dbHeaders.slice(1)
        : state.dbHeaders;
    }
    return ['Id', 'Customer', 'Company', 'Amo', 'WH', 'CH', 'REG', 'Nama SR', 'Nik'];
  }

  function getInquiryColIdx(headers, colName) {
    if (typeof window.getColIdxByName === 'function') {
      return window.getColIdxByName(headers, colName);
    }
    const target = String(colName || '').trim().toUpperCase();
    return headers.findIndex(h => String(h || '').trim().toUpperCase() === target);
  }

  function getInquiryCellValue(o, colName, cIdx) {
    if (typeof window.getDbCellValue === 'function') {
      return window.getDbCellValue(o, colName, cIdx);
    }
    return '-';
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

    if (countEl) countEl.textContent = count.toLocaleString('id-ID');
    if (targetCountEl) targetCountEl.textContent = count.toLocaleString('id-ID');
    if (dirtyCountEl) dirtyCountEl.textContent = window.spatialDirtyOutletIds.size.toLocaleString('id-ID');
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
      window.clearSpatialSelection();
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

  window.clearSpatialSelection = function() {
    document.getElementById('qgisSelectDropdown')?.classList.add('hidden');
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
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
  };

  window.startSpatialSelectMode = function(mode) {
    document.getElementById('qgisSelectDropdown')?.classList.add('hidden');
    if (typeof gojekMap === 'undefined' || !gojekMap) return;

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
    // Abaikan klik ganda pada titik yang hampir identik agar tidak menggandakan vertex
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
    updateSpatialSelectionBadge();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
    if (typeof showToast === 'function') {
      showToast(`${window.spatialSelectedIds.size} outlet terpilih di dalam area seleksi.`, 'success');
    }
    if (window.spatialSelectedIds.size > 0) {
      window.openSpatialAttributeTable();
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
    updateSpatialSelectionBadge();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
    if (typeof showToast === 'function') {
      showToast(`${window.spatialSelectedIds.size} outlet terpilih dalam radius ${formatDistanceText(radiusM)}.`, 'success');
    }
    if (window.spatialSelectedIds.size > 0) {
      window.openSpatialAttributeTable();
    }
  }

  window.openSpatialAttributeTable = async function() {
    ensureSpatialAttrModalInjected();

    if (typeof ensureErpReportsLoaded === 'function') {
      await ensureErpReportsLoaded();
    } else if (typeof window.getActiveDbHeaders !== 'function' && typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('js/erp-reports.js?v=202612101636');
    }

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

    const hasRaw = Array.isArray(state.outlets) && state.outlets.length > 0 && Array.isArray(state.outlets[0].rawRow);
    if (!hasRaw && state.currentUser && typeof loadCallsheetCustomers === 'function') {
      renderSpatialAttributeTable();
      if (typeof showToast === 'function') showToast('Memuat atribut lengkap 81 kolom...', 'info');
      try {
        await loadCallsheetCustomers(state.currentUser.region, false, true);
      } catch (_) {}
    }

    const headers = getInquiryHeaders();
    const colSelect = document.getElementById('bulkEditColumnSelect');
    if (colSelect) {
      colSelect.innerHTML = '<option value="" style="background-color:#ffffff;color:#0f172a;">-- Pilih Nama Kolom --</option>';
      headers.forEach((h, idx) => {
        if (idx <= 1) return; // Lewati Id & Customer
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
})();
