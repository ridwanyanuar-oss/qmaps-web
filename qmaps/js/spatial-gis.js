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
        await window.loadExternalScriptOnce('js/erp-reports.js?v=202612120349');
      } catch (_) {}
    }
    const hasRaw = Array.isArray(state.outlets) && state.outlets.length > 0 && Array.isArray(state.outlets[0].rawRow);
    if (!hasRaw && state.currentUser && typeof loadCallsheetCustomers === 'function') {
      try {
        await loadCallsheetCustomers(state.currentUser.region, false, true);
      } catch (_) {}
    }
  }

  // =========================================================================
  // SHP / GEOJSON KELURAHAN LOADER & SPATIAL INDEX (data/kelurahan.geojson)
  // =========================================================================
  window.__qmapsKelurahanCache = window.__qmapsKelurahanCache || {
    loaded: false,
    loadingPromise: null,
    polygons: [],
    errorMsg: ''
  };

  async function ensureKelurahanGeoJsonLoaded() {
    const cache = window.__qmapsKelurahanCache;
    if (cache.loaded && cache.polygons.length > 0) return cache.polygons;
    if (cache.loadingPromise) return cache.loadingPromise;

    cache.loadingPromise = (async () => {
      const urls = ['data/kelurahan.geojson', './data/kelurahan.geojson', '/qmaps/data/kelurahan.geojson'];
      let geojson = null;

      for (const u of urls) {
        try {
          const resp = await fetch(u);
          if (resp.ok) {
            geojson = await resp.json();
            break;
          }
        } catch (_) {}
      }

      if (!geojson || !Array.isArray(geojson.features)) {
        cache.errorMsg = 'Gagal memuat data/kelurahan.geojson';
        cache.loadingPromise = null;
        return [];
      }

      const parsedPolys = [];
      let polyCounter = 0;

      geojson.features.forEach((feat, fIdx) => {
        const geom = feat && feat.geometry;
        if (!geom || !geom.coordinates) return;
        const props = feat.properties || {};

        const kelName = String(
          props.WADMKD || props.NAMOBJ || props.KELURAHAN || props.DESA || props.DESAKEL || props.NAME_4 || `KEL_${fIdx + 1}`
        ).trim();
        const kecName = String(
          props.WADMKC || props.KECAMATAN || props.NAME_3 || ''
        ).trim();
        const kabName = String(
          props.WADMKK || props.KABUPATEN || props.NAME_2 || ''
        ).trim();

        const rawPolys = geom.type === 'Polygon'
          ? [geom.coordinates[0]]
          : (geom.type === 'MultiPolygon' ? geom.coordinates.map(p => p[0]) : []);

        rawPolys.forEach((ring, partIdx) => {
          if (!Array.isArray(ring) || ring.length < 3) return;
          let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
          let sumLat = 0, sumLng = 0;

          const ringLatLng = [];
          for (let k = 0; k < ring.length; k++) {
            const coord = ring[k];
            if (!Array.isArray(coord) || coord.length < 2) continue;
            const lng = Number(coord[0]);
            const lat = Number(coord[1]);
            if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
            if (lat < minLat) minLat = lat;
            if (lat > maxLat) maxLat = lat;
            if (lng < minLng) minLng = lng;
            if (lng > maxLng) maxLng = lng;
            sumLat += lat;
            sumLng += lng;
            ringLatLng.push([lat, lng]);
          }

          if (ringLatLng.length < 3) return;

          polyCounter++;
          parsedPolys.push({
            id: `SHP_${fIdx}_${partIdx}_${polyCounter}`,
            kelName,
            kecName,
            kabName,
            ringLatLng,
            bbox: { minLat, maxLat, minLng, maxLng },
            centerLat: sumLat / ringLatLng.length,
            centerLng: sumLng / ringLatLng.length
          });
        });
      });

      cache.polygons = parsedPolys;
      cache.loaded = parsedPolys.length > 0;
      cache.loadingPromise = null;
      return parsedPolys;
    })();

    return cache.loadingPromise;
  }

  function findShpPolygonForPoint(lat, lng, shpPolygons) {
    for (let i = 0; i < shpPolygons.length; i++) {
      const sp = shpPolygons[i];
      const b = sp.bbox;
      if (lat < b.minLat || lat > b.maxLat || lng < b.minLng || lng > b.maxLng) continue;
      if (isPointInsidePolygon(lat, lng, sp.ringLatLng)) {
        return sp;
      }
    }
    return null;
  }

  // =========================================================================
  // AI BIOMETRIC WAVEFORM + OPTIMUS, TRANSFORM, 4D LASER & WHOOSH ENGINE
  // =========================================================================
  const aiBioAudio = {
    audioEl: null,
    optimusEl: null,
    transformEl: null,
    whooshEl: null,
    ctx: null,
    energy: 0.14,
    targetEnergy: 0.14,
    rafId: null,
    muted: false
  };

  function createSmartAudioLoader(candidates) {
    let idx = 0;
    const audio = new Audio(candidates[0]);
    audio.preload = 'auto';
    audio.addEventListener('error', () => {
      idx++;
      if (idx < candidates.length) {
        audio.src = candidates[idx];
      } else {
        audio.dataset.failedAll = '1';
      }
    });
    return audio;
  }

  function getWakeupAudioElement() {
    if (aiBioAudio.audioEl) return aiBioAudio.audioEl;
    aiBioAudio.audioEl = createSmartAudioLoader(['wakeup.mp3', 'assets/wakeup.mp3', 'audio/wakeup.mp3']);
    return aiBioAudio.audioEl;
  }

  function getOptimusAudioElement() {
    if (aiBioAudio.optimusEl) return aiBioAudio.optimusEl;
    aiBioAudio.optimusEl = createSmartAudioLoader([
      'optimus.mp3',
      'assets/optimus.mp3',
      'audio/optimus.mp3',
      'optimus_sound.mp3',
      'assets/optimus_sound.mp3'
    ]);
    return aiBioAudio.optimusEl;
  }

  function getTransformAudioElement() {
    if (aiBioAudio.transformEl) return aiBioAudio.transformEl;
    aiBioAudio.transformEl = createSmartAudioLoader([
      'transform.mp3',
      'assets/transform.mp3',
      'audio/transform.mp3',
      'transformers.mp3',
      'assets/transformers.mp3'
    ]);
    return aiBioAudio.transformEl;
  }

  function getWhooshCinematicAudioElement() {
    if (aiBioAudio.whooshEl) return aiBioAudio.whooshEl;
    aiBioAudio.whooshEl = createSmartAudioLoader([
      'whooshcinematic.mp3',
      'assets/whooshcinematic.mp3',
      'audio/whooshcinematic.mp3',
      'whoosh_cinematic.mp3',
      'assets/whoosh_cinematic.mp3'
    ]);
    return aiBioAudio.whooshEl;
  }

  function getSharedAudioCtx() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!aiBioAudio.ctx) aiBioAudio.ctx = new AudioCtx();
    if (aiBioAudio.ctx.state === 'suspended') aiBioAudio.ctx.resume();
    return aiBioAudio.ctx;
  }

  function playWakeupSynthFallback(boost = 0.7, pitchShift = 1.0) {
    try {
      const ctx = getSharedAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      const vol = Math.min(0.45, 0.12 + boost * 0.3);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(vol * 0.75, now + 0.24);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.52);
      gain.connect(ctx.destination);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880 * pitchShift, now);
      osc.frequency.exponentialRampToValueAtTime(340 * pitchShift, now + 0.22);
      osc.frequency.exponentialRampToValueAtTime(1180 * pitchShift, now + 0.48);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.54);
    } catch (_) {}
  }

  function playOptimusSynthFallback(durationSec = 1.5) {
    try {
      const ctx = getSharedAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.02, now);
      gain.gain.exponentialRampToValueAtTime(0.42, now + durationSec * 0.72);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
      gain.connect(ctx.destination);

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(64, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + durationSec * 0.75);
      osc.frequency.exponentialRampToValueAtTime(120, now + durationSec);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + durationSec + 0.05);
    } catch (_) {}
  }

  function playTransformSynthFallback(durationSec = 1.8) {
    try {
      const ctx = getSharedAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const steps = [190, 340, 150, 440, 240, 580];
      const stepDur = durationSec / steps.length;

      steps.forEach((freq, i) => {
        const t0 = now + i * stepDur;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.01, t0);
        gain.gain.exponentialRampToValueAtTime(0.28, t0 + stepDur * 0.35);
        gain.gain.exponentialRampToValueAtTime(0.002, t0 + stepDur);
        gain.connect(ctx.destination);

        const osc = ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'square' : 'sawtooth';
        osc.frequency.setValueAtTime(freq, t0);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.45, t0 + stepDur);
        osc.connect(gain);
        osc.start(t0);
        osc.stop(t0 + stepDur + 0.02);
      });
    } catch (_) {}
  }

  function playDigitalLaserPrinterSound(idx = 0, durationMs = 300) {
    if (aiBioAudio.muted) return;
    try {
      const ctx = getSharedAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const durSec = Math.max(0.20, Math.min(0.48, durationMs / 1000));

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.002, now);
      master.gain.exponentialRampToValueAtTime(0.18, now + 0.025);
      master.gain.setValueAtTime(0.16, now + durSec * 0.72);
      master.gain.exponentialRampToValueAtTime(0.001, now + durSec);
      master.connect(ctx.destination);

      const carrier = ctx.createOscillator();
      carrier.type = 'sawtooth';
      const baseFreq = 860 + (idx % 6) * 110;
      carrier.frequency.setValueAtTime(baseFreq, now);
      carrier.frequency.exponentialRampToValueAtTime(baseFreq * 1.65, now + durSec * 0.55);
      carrier.frequency.linearRampToValueAtTime(baseFreq * 2.05, now + durSec);

      const subOsc = ctx.createOscillator();
      subOsc.type = 'triangle';
      subOsc.frequency.setValueAtTime(baseFreq * 0.5, now);
      subOsc.frequency.exponentialRampToValueAtTime(baseFreq * 0.85, now + durSec);

      const modOsc = ctx.createOscillator();
      modOsc.type = 'square';
      modOsc.frequency.setValueAtTime(48 + (idx % 4) * 7, now);
      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(260, now);
      modOsc.connect(modGain);
      modGain.connect(carrier.frequency);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1750, now);
      filter.Q.setValueAtTime(3.0, now);

      carrier.connect(filter);
      subOsc.connect(filter);
      filter.connect(master);

      carrier.start(now);
      subOsc.start(now);
      modOsc.start(now);
      carrier.stop(now + durSec + 0.02);
      subOsc.stop(now + durSec + 0.02);
      modOsc.stop(now + durSec + 0.02);
    } catch (_) {}
  }

  function playWhooshSynthFallback(durationSec = 1.4) {
    try {
      const ctx = getSharedAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.exponentialRampToValueAtTime(0.38, now + durationSec * 0.42);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
      gain.connect(ctx.destination);

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(1020, now + durationSec * 0.45);
      osc.frequency.exponentialRampToValueAtTime(140, now + durationSec);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + durationSec + 0.05);
    } catch (_) {}
  }

  window.triggerAiBiometricPulse = function(boost = 0.65, pitchShift = 1.0) {
    aiBioAudio.targetEnergy = Math.min(1.0, Math.max(aiBioAudio.targetEnergy, boost));
    if (aiBioAudio.muted) return;

    const el = getWakeupAudioElement();
    if (el.dataset.failedAll === '1') {
      playWakeupSynthFallback(boost, pitchShift);
      return;
    }

    try {
      el.volume = Math.min(1.0, Math.max(0.22, 0.25 + boost * 0.75));
      el.playbackRate = Math.min(1.35, Math.max(0.88, 0.92 + (pitchShift - 0.9) * 0.45));
      el.currentTime = 0;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => playWakeupSynthFallback(boost, pitchShift));
      }
    } catch (_) {
      playWakeupSynthFallback(boost, pitchShift);
    }
  };

  window.toggleAiBiometricMute = function() {
    aiBioAudio.muted = !aiBioAudio.muted;
    if (aiBioAudio.muted) {
      if (aiBioAudio.audioEl) aiBioAudio.audioEl.pause();
      if (aiBioAudio.optimusEl) aiBioAudio.optimusEl.pause();
      if (aiBioAudio.transformEl) aiBioAudio.transformEl.pause();
      if (aiBioAudio.whooshEl) aiBioAudio.whooshEl.pause();
    } else {
      window.triggerAiBiometricPulse(0.65, 1.05);
    }
    window.renderQgisStyleTabBody();
  };

  function startAiBiometricWaveformLoop() {
    if (aiBioAudio.rafId) cancelAnimationFrame(aiBioAudio.rafId);
    let phase = 0;

    const renderFrame = () => {
      const canvas = document.getElementById('aiBiometricWaveCanvas');
      if (!canvas) {
        aiBioAudio.rafId = null;
        return;
      }

      const rect = canvas.parentElement.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(180, Math.floor(rect.width * dpr));
      const targetH = Math.max(90, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const midY = h * 0.5;

      const isPlayingWakeup = aiBioAudio.audioEl && !aiBioAudio.audioEl.paused && !aiBioAudio.audioEl.ended;
      if (isPlayingWakeup) {
        aiBioAudio.targetEnergy = Math.max(aiBioAudio.targetEnergy, 0.72);
      }

      aiBioAudio.energy += (aiBioAudio.targetEnergy - aiBioAudio.energy) * 0.2;
      aiBioAudio.targetEnergy += (0.14 - aiBioAudio.targetEnergy) * 0.055;
      const ampScale = aiBioAudio.energy;
      phase += 0.06 + ampScale * 0.12;

      ctx.clearRect(0, 0, w, h);

      const layers = [
        { color: 'rgba(14, 165, 233, 0.92)', freq: 2.4, speed: 1.0, amp: 0.40, width: 2.3 },
        { color: 'rgba(16, 185, 129, 0.80)', freq: 3.6, speed: -1.35, amp: 0.30, width: 1.8 },
        { color: 'rgba(99, 102, 241, 0.72)', freq: 5.1, speed: 1.75, amp: 0.22, width: 1.5 },
        { color: 'rgba(2, 132, 199, 0.38)', freq: 1.6, speed: -0.7, amp: 0.45, width: 1.2 }
      ];

      layers.forEach(layer => {
        ctx.beginPath();
        ctx.strokeStyle = layer.color;
        ctx.lineWidth = layer.width * dpr;

        for (let x = 0; x <= w; x += 2 * dpr) {
          const normX = x / w;
          const envelope = Math.pow(Math.sin(normX * Math.PI), 1.75);
          const wave = Math.sin(normX * Math.PI * 2 * layer.freq + phase * layer.speed);
          const harmonic = Math.cos(normX * Math.PI * 4 * layer.freq - phase * 0.8) * 0.25;
          const y = midY + (wave + harmonic) * envelope * (h * layer.amp) * ampScale;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });

      const barCount = 21;
      const barSpacing = Math.min(8 * dpr, (w * 0.65) / barCount);
      const startX = (w - (barCount - 1) * barSpacing) * 0.5;
      for (let i = 0; i < barCount; i++) {
        const distCenter = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
        const centerWeight = 1 - distCenter * 0.75;
        const pulse = Math.abs(Math.sin(phase * 1.4 + i * 0.55));
        const barH = Math.max(3 * dpr, pulse * centerWeight * (h * 0.52) * ampScale);
        const bx = startX + i * barSpacing;

        ctx.fillStyle = `rgba(2, 132, 199, ${0.28 + ampScale * 0.58})`;
        ctx.fillRect(bx - 1.2 * dpr, midY - barH * 0.5, 2.4 * dpr, barH);
      }

      aiBioAudio.rafId = requestAnimationFrame(renderFrame);
    };

    aiBioAudio.rafId = requestAnimationFrame(renderFrame);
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
    tempShapeOverlay = null;
    radiusCenterLL = null;
    if (spatialDrawLayer && typeof gojekMap !== 'undefined' && gojekMap) {
      spatialDrawLayer.clearLayers();
    }
    window.spatialSelectedIds.clear();
    window.__quickViewRenderLimit = 200;
    window.__largeAttrRenderLimit = 200;
    window.__quickViewFilterCol = '__ALL__';
    window.__quickViewFilterText = '';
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
    window.__quickViewRenderLimit = 200;
    window.__largeAttrRenderLimit = 200;
    (state.outlets || []).forEach(o => {
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return;
      if (isPointInsidePolygon(Number(o.lat), Number(o.lng), polyCoords)) {
        window.spatialSelectedIds.add(String(o.id));
      }
    });
    setAttrTableButtonVisible(true);
    window.qgisLayerStyle.activeTab = 'spatial';
    showLayerStylingPanelBounded();
    if (typeof window.renderQgisStyleTabBody === 'function') window.renderQgisStyleTabBody();
    updateSpatialSelectionBadge();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
    if (typeof showToast === 'function') {
      showToast(`${window.spatialSelectedIds.size} outlet terpilih di dalam area seleksi.`, 'success');
    }
    if (window.spatialSelectedIds.size > 0) {
      ensureFull81ColumnsReady().then(() => {
        if (window.qgisLayerStyle.activeTab === 'spatial' && typeof window.renderQgisStyleTabBody === 'function') {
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
      const d = calcDistanceMeters(cLat, cLng, Number(o.lat), Number(o.lng));
      if (d !== null && d <= radiusM) {
        window.spatialSelectedIds.add(String(o.id));
      }
    });
    setAttrTableButtonVisible(true);
    window.qgisLayerStyle.activeTab = 'spatial';
    showLayerStylingPanelBounded();
    if (typeof window.renderQgisStyleTabBody === 'function') window.renderQgisStyleTabBody();
    updateSpatialSelectionBadge();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
    if (typeof showToast === 'function') {
      showToast(`${window.spatialSelectedIds.size} outlet terpilih dalam radius ${formatDistanceText(radiusM)}.`, 'success');
    }
    if (window.spatialSelectedIds.size > 0) {
      ensureFull81ColumnsReady().then(() => {
        if (window.qgisLayerStyle.activeTab === 'spatial' && typeof window.renderQgisStyleTabBody === 'function') {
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
    const newValue = isQuick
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
    if (window.spatialDirtyOutletIds.size === 0) {
      if (typeof showToast === 'function') showToast('Tidak ada perubahan yang perlu disimpan.', 'info');
      return;
    }

    const btn = document.getElementById('saveBulkChangesBtn');
    const qBtn = document.getElementById('quickSaveBulkChangesBtn');
    if (btn) btn.disabled = true;
    if (qBtn) qBtn.disabled = true;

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

        window.__spatialClearImpl();
        window.closeSpatialAttributeTable();
      } else if (typeof showToast === 'function') {
        showToast((d1Json && d1Json.message) || 'Perubahan diterapkan di sesi lokal.', 'warning');
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal menyimpan ke server: ' + err.message, 'error');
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

  // =========================================================================
  // UNIFIED QGIS LAYER STYLING + SPATIAL SUITE + AI ROUTE SIMULATION
  // =========================================================================
  const QGIS_PALETTE = [
    '#22C55E', '#38BDF8', '#6366F1', '#EAB308', '#EC4899',
    '#F97316', '#14B8A6', '#A855F7', '#EF4444', '#84CC16',
    '#06B6D4', '#F43F5E', '#8B5CF6', '#10B981', '#F59E0B'
  ];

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
    const headers = getInquiryHeaders();
    const cIdx = getInquiryColIdx(headers, fieldName);
    return String(getInquiryCellValue(outlet, fieldName, cIdx) || '-').trim();
  }

  window.isQgisCategoryVisible = function(outlet) {
    const cfg = window.qgisLayerStyle;
    if (!cfg) return true;
    const val = getOutletCategoryVal(outlet);
    if (cfg.categoryChecked[val] === false) return false;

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
    return true;
  };

  window.resolveQgisOutletColor = function(outlet, isSpatialSel, isCurrentTarget) {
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

  function getPortalBoundsRect() {
    const mapBox = document.getElementById('mapContainerBox');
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

  function showLayerStylingPanelBounded() {
    ensureLayerStylingPanelInjected();
    const panel = document.getElementById('qgisLayerStylingPanel');
    if (!panel) return;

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
  }

  function buildCategorizedQgisTableHtml() {
    const cfg = window.qgisLayerStyle;
    const activeField = getActiveStyleField();
    const isDefaultIdMode = cfg.symbologyMode === 'default';
    const headers = getInquiryHeaders();
    const cIdx = getInquiryColIdx(headers, activeField);
    const uniqueSet = new Set();

    (state.outlets || []).forEach(o => {
      const val = isDefaultIdMode
        ? String(o.id ?? '-').trim()
        : String(getInquiryCellValue(o, activeField, cIdx) || '-').trim();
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
                          oninput="window.qgisLayerStyle.categoryColors['${safeVal}']=this.value; window.applyQgisLayerStyleFromUi();"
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
    const headers = getInquiryHeaders();
    const cIdx = getInquiryColIdx(headers, activeField);

    (state.outlets || []).forEach(o => {
      const val = isDefaultIdMode
        ? String(o.id ?? '-').trim()
        : String(getInquiryCellValue(o, activeField, cIdx) || '-').trim();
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
      const bounds = getPortalBoundsRect();
      const minW = 240;
      const minH = 220;

      if (actionState.type === 'drag') {
        const nextL = Math.max(bounds.left, Math.min(bounds.right - actionState.startW, actionState.startLeft + dx));
        const nextT = Math.max(bounds.top, Math.min(bounds.bottom - actionState.startH, actionState.startTop + dy));
        panelEl.style.left = `${nextL}px`;
        panelEl.style.top = `${nextT}px`;
        return;
      }

      if (actionState.type.includes('e')) {
        const maxW = bounds.right - actionState.startLeft;
        const newW = Math.max(minW, Math.min(maxW, actionState.startW + dx));
        panelEl.style.width = `${newW}px`;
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
        const maxH = bounds.bottom - actionState.startTop;
        const newH = Math.max(minH, Math.min(maxH, actionState.startH + dy));
        panelEl.style.height = `${newH}px`;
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
    window.addEventListener('resize', () => {
      if (!panelEl.classList.contains('hidden')) {
        showLayerStylingPanelBounded();
      }
    });
  }

  function ensureLayerStylingPanelInjected() {
    if (document.getElementById('qgisLayerStylingPanel')) return;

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
            <span class="truncate"><span class="text-sky-600 mr-1">⁙</span>Customer_Database (${getInquiryHeaders().length} Kolom)</span>
            <span class="text-[8.5px] font-mono text-amber-800 bg-amber-100 px-1 rounded-xs shrink-0">Sel: <b id="panelSpatialSelectedCount">${window.spatialSelectedIds.size}</b></span>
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
    const headers = getInquiryHeaders();
    const selCount = window.spatialSelectedIds.size;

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
      if (footerCountEl) {
        footerCountEl.textContent = `(${cfg.uniqueCount})`;
      }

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
            oninput="window.qgisLayerStyle.pointSize=Number(this.value); document.getElementById('qgisSizeVal').textContent=this.value+' px'; window.applyQgisLayerStyleFromUi();"
            class="col-span-2 w-full h-3.5" />
          <span id="qgisSizeVal" class="font-mono text-right font-semibold text-[9px]">${cfg.pointSize} px</span>
        </div>

        <div class="grid grid-cols-4 items-center gap-1.5 pb-1 border-b border-slate-300 shrink-0 text-[9.5px]">
          <span class="font-semibold text-slate-600">Opacity</span>
          <input type="range" min="0.1" max="1" step="0.05" value="${cfg.opacity}"
            oninput="window.qgisLayerStyle.opacity=Number(this.value); document.getElementById('qgisOpVal').textContent=Math.round(this.value*100)+'%'; window.applyQgisLayerStyleFromUi();"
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
              oninput="window.qgisLayerStyle.labelSize=Number(this.value)||10; window.applyQgisLayerStyleFromUi();"
              onchange="window.qgisLayerStyle.labelSize=Number(this.value)||10; window.applyQgisLayerStyleFromUi();"
              class="col-span-2 w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-900" />
          </div>

          <div class="grid grid-cols-3 items-center gap-1.5">
            <span class="font-semibold text-slate-600">Text Color</span>
            <input type="color" value="${cfg.labelColor}"
              oninput="window.qgisLayerStyle.labelColor=this.value; window.applyQgisLayerStyleFromUi();"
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
      window.__aiClusterState = window.__aiClusterState || {
        filterCol: '',
        filterVal: '',
        categoryCol: '',
        categoryVal: '',
        splitIndex: '',
        tagPrefix: '',
        targetSaveCol: 'REG',
        adminBasis: 'SHP_KELURAHAN',
        useRealRoad: true,
        isolateWaterIsland: true,
        waterGapKm: 2.5,
        maxRadiusKm: 18,
        detourBarrier: 2.8,
        weightMode: 'COUNT',
        sortOrder: 'NORTH_SOUTH',
        showAdvParams: false,
        previewOnMap: true,
        isRunning: false,
        results: []
      };
      const aiSt = window.__aiClusterState;
      const allOutlets = Array.isArray(state.outlets) ? state.outlets : [];

      const hasCol1 = Boolean(aiSt.filterCol);
      const colIdx = hasCol1 ? getInquiryColIdx(headers, aiSt.filterCol) : -1;
      const uniqueVals = hasCol1
        ? Array.from(new Set(
            allOutlets.map(o => String(getInquiryCellValue(o, aiSt.filterCol, colIdx) || '-').trim()).filter(v => v && v !== '-')
          )).sort()
        : [];

      const step1Outlets = allOutlets.filter(o => {
        if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return false;
        if (!hasCol1 || !aiSt.filterVal || aiSt.filterVal === '__ALL__') return true;
        return String(getInquiryCellValue(o, aiSt.filterCol, colIdx) || '').trim() === aiSt.filterVal;
      });

      const hasCol2 = Boolean(aiSt.categoryCol);
      const catColIdx = hasCol2 ? getInquiryColIdx(headers, aiSt.categoryCol) : -1;
      const uniqueCatVals = hasCol2
        ? Array.from(new Set(
            step1Outlets.map(o => String(getInquiryCellValue(o, aiSt.categoryCol, catColIdx) || '-').trim()).filter(v => v && v !== '-')
          )).sort()
        : [];

      if (aiSt.categoryVal && aiSt.categoryVal !== '__ALL__' && !uniqueCatVals.includes(aiSt.categoryVal)) {
        aiSt.categoryVal = '';
      }

      const matchedOutlets = step1Outlets.filter(o => {
        if (!hasCol2 || !aiSt.categoryVal || aiSt.categoryVal === '__ALL__') return true;
        return String(getInquiryCellValue(o, aiSt.categoryCol, catColIdx) || '').trim() === aiSt.categoryVal;
      });

      const totalMatched = matchedOutlets.length;
      const kNum = Number(aiSt.splitIndex) || 0;
      const kDiv = kNum > 0 ? Math.min(50, kNum) : 0;
      const estPerCluster = (totalMatched > 0 && kDiv > 0) ? Math.ceil(totalMatched / kDiv) : 0;

      const footerCountEl = document.getElementById('qgisFooterUniqueCount');
      if (footerCountEl) footerCountEl.textContent = (totalMatched > 0 && kDiv > 0) ? `(${totalMatched} -> ${kDiv}x${estPerCluster})` : (totalMatched > 0 ? `(${totalMatched})` : '');

      body.innerHTML = `
        <div class="flex-1 min-h-0 flex flex-col gap-1 text-[9.5px] overflow-hidden">
          <div class="flex items-center justify-between text-[9px] font-bold text-[#2B547E] uppercase tracking-wider shrink-0">
            <span>🤖 AI Road-Territory Cluster</span>
            <div class="flex items-center gap-1">
              <button type="button" onclick="window.__aiClusterState.showAdvParams=!window.__aiClusterState.showAdvParams; window.renderQgisStyleTabBody();"
                title="Parameter Spesifik (SHP Kelurahan, Isolasi Pulau/Sungai, Max Radius)"
                class="px-1.5 py-0 rounded-xs ${aiSt.showAdvParams ? 'bg-sky-600 text-white' : 'bg-slate-200 hover:bg-slate-300 text-slate-800'} text-[8px] font-extrabold cursor-pointer">
                ⚙️ Spec
              </button>
              <button type="button" onclick="window.toggleAiBiometricMute()" title="Suara AI On/Off"
                class="px-1 py-0 rounded-xs bg-slate-200 hover:bg-slate-300 text-slate-800 text-[8.5px] cursor-pointer">
                ${aiBioAudio.muted ? '🔇' : '🔊'}
              </button>
              <span class="font-mono text-[8px] bg-emerald-100 text-emerald-800 border border-emerald-300 px-1 rounded-xs">4D-SHP</span>
            </div>
          </div>

          <div class="grid grid-cols-12 items-center gap-1 shrink-0">
            <span class="col-span-4 font-bold text-slate-700">Filter Kolom</span>
            <select onmousedown="window.triggerAiBiometricPulse(0.45, 0.9)"
              onchange="window.triggerAiBiometricPulse(0.75, 1.05); window.__aiClusterState.filterCol=this.value; window.__aiClusterState.filterVal=''; window.__aiClusterState.categoryVal=''; window.onAiClusterFilterChanged();"
              style="background-color:#ffffff;color:#0f172a;"
              class="col-span-8 px-1.5 py-0.5 bg-white border border-amber-400 rounded-xs font-bold text-[9px] text-slate-900 cursor-pointer">
              <option value="" ${!aiSt.filterCol ? 'selected' : ''}></option>
              ${headers.map(h => `<option value="${h}" ${aiSt.filterCol === h ? 'selected' : ''}>${h}</option>`).join('')}
            </select>
          </div>

          <div class="grid grid-cols-12 items-center gap-1 shrink-0">
            <span class="col-span-4 font-bold text-slate-700">Nilai Filter</span>
            <select onmousedown="window.triggerAiBiometricPulse(0.45, 1.0)"
              onchange="window.triggerAiBiometricPulse(0.8, 1.15); window.__aiClusterState.filterVal=this.value; window.__aiClusterState.categoryVal=''; window.onAiClusterFilterChanged();"
              style="background-color:#ffffff;color:#0f172a;"
              class="col-span-8 px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs font-bold text-[9px] text-slate-900 cursor-pointer">
              <option value="" ${!aiSt.filterVal ? 'selected' : ''}></option>
              ${hasCol1 ? `<option value="__ALL__" ${aiSt.filterVal === '__ALL__' ? 'selected' : ''}>ALL (${allOutlets.length})</option>` : ''}
              ${uniqueVals.map(v => `<option value="${v}" ${aiSt.filterVal === v ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
          </div>

          <div class="grid grid-cols-12 items-center gap-1 shrink-0">
            <span class="col-span-4 font-bold text-slate-700">Category</span>
            <select onmousedown="window.triggerAiBiometricPulse(0.45, 1.1)"
              onchange="window.triggerAiBiometricPulse(0.82, 1.2); window.__aiClusterState.categoryCol=this.value; window.__aiClusterState.categoryVal=''; window.onAiClusterFilterChanged();"
              style="background-color:#ffffff;color:#0f172a;"
              title="Kolom Category"
              class="col-span-4 px-1 py-0.5 bg-white border border-sky-400 rounded-xs font-bold text-[8.5px] text-slate-900 cursor-pointer">
              <option value="" ${!aiSt.categoryCol ? 'selected' : ''}></option>
              ${headers.map(h => `<option value="${h}" ${aiSt.categoryCol === h ? 'selected' : ''}>${h}</option>`).join('')}
            </select>
            <select onmousedown="window.triggerAiBiometricPulse(0.45, 1.15)"
              onchange="window.triggerAiBiometricPulse(0.85, 1.25); window.__aiClusterState.categoryVal=this.value; window.onAiClusterFilterChanged();"
              style="background-color:#ffffff;color:#0f172a;"
              title="Nilai Category"
              class="col-span-4 px-1 py-0.5 bg-white border border-slate-300 rounded-xs font-bold text-[8.5px] text-slate-900 cursor-pointer">
              <option value="" ${!aiSt.categoryVal ? 'selected' : ''}></option>
              ${hasCol2 ? `<option value="__ALL__" ${aiSt.categoryVal === '__ALL__' ? 'selected' : ''}>ALL (${step1Outlets.length})</option>` : ''}
              ${uniqueCatVals.map(v => `<option value="${v}" ${aiSt.categoryVal === v ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
          </div>

          <div class="grid grid-cols-12 items-center gap-1 shrink-0">
            <span class="col-span-4 font-bold text-slate-700">Index Bagi</span>
            <input type="number" min="1" max="50" value="${kDiv || ''}"
              onfocus="window.triggerAiBiometricPulse(0.5, 1.1)"
              oninput="window.triggerAiBiometricPulse(0.85, 1.3); window.__aiClusterState.splitIndex=this.value ? Math.max(1, Number(this.value)||1) : ''; window.renderQgisStyleTabBody();"
              class="col-span-3 px-1.5 py-0.5 bg-white border border-blue-500 rounded-xs font-extrabold text-[9.5px] text-blue-900 text-center" />
            <div class="col-span-5 text-right font-mono text-[8.5px] bg-slate-200/80 px-1.5 py-0.5 rounded-xs text-slate-700 truncate" title="Total Outlet / Index Bagi">
              <b>${totalMatched}</b> ÷ <b>${kDiv}</b> = <b class="text-emerald-700">${estPerCluster}</b>/klaster
            </div>
          </div>

          <div class="grid grid-cols-12 items-center gap-1 shrink-0">
            <span class="col-span-4 font-bold text-slate-700">Tag Prefix</span>
            <input type="text" value="${aiSt.tagPrefix}"
              onfocus="window.triggerAiBiometricPulse(0.45, 1.15)"
              oninput="window.triggerAiBiometricPulse(0.75, 1.25); window.__aiClusterState.tagPrefix=this.value;"
              placeholder="CLUSTER"
              class="col-span-4 px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs font-bold text-[9px] text-slate-800 uppercase" />
            <label class="col-span-4 inline-flex items-center justify-end gap-1 text-[8.5px] font-semibold text-slate-700 cursor-pointer">
              <input type="checkbox" ${aiSt.useRealRoad ? 'checked' : ''}
                onchange="window.triggerAiBiometricPulse(0.65, 1.2); window.__aiClusterState.useRealRoad=this.checked;" class="w-3 h-3" />
              <span>Jalan Nyata</span>
            </label>
          </div>

          ${aiSt.showAdvParams ? `
            <div class="bg-slate-200/75 border border-slate-300 rounded-xs p-1 space-y-1 shrink-0 text-[8.5px]">
              <div class="grid grid-cols-12 items-center gap-1">
                <span class="col-span-4 font-bold text-slate-800">Basis Batas</span>
                <select onchange="window.__aiClusterState.adminBasis=this.value;"
                  style="background-color:#ffffff;color:#0f172a;"
                  title="Gunakan poligon asli Kelurahan dari data/kelurahan.geojson"
                  class="col-span-8 px-1 py-0 bg-white border border-emerald-500 rounded-xs font-bold text-[8px]">
                  <option value="SHP_KELURAHAN" ${aiSt.adminBasis === 'SHP_KELURAHAN' ? 'selected' : ''}>🗺️ SHP Kelurahan (data/kelurahan.geojson)</option>
                  <option value="KELURAHAN" ${aiSt.adminBasis === 'KELURAHAN' ? 'selected' : ''}>🏘️ Kolom Kelurahan DB (Utuh)</option>
                  <option value="KECAMATAN" ${aiSt.adminBasis === 'KECAMATAN' ? 'selected' : ''}>🏛️ Kolom Kecamatan DB (Utuh)</option>
                  <option value="POINT" ${aiSt.adminBasis === 'POINT' ? 'selected' : ''}>📍 Titik GPS Bebas (Voronoi)</option>
                </select>
              </div>
              <div class="grid grid-cols-12 items-center gap-1">
                <label class="col-span-7 inline-flex items-center gap-1 font-bold text-slate-800 cursor-pointer" title="Pisahkan Pulau Terpisah, Sungai & Rute Kapal/Perahu">
                  <input type="checkbox" ${aiSt.isolateWaterIsland ? 'checked' : ''}
                    onchange="window.__aiClusterState.isolateWaterIsland=this.checked;" class="w-3 h-3" />
                  <span>⛴️ Isolasi Pulau/Sungai</span>
                </label>
                <div class="col-span-5 flex items-center justify-end gap-1">
                  <span class="text-slate-600">Gap:</span>
                  <input type="number" step="0.5" min="0.5" max="50" value="${aiSt.waterGapKm}"
                    oninput="window.__aiClusterState.waterGapKm=Math.max(0.5, Number(this.value)||2.5);"
                    class="w-11 px-1 py-0 bg-white border border-slate-300 rounded-xs text-center font-bold" />
                  <span class="text-slate-600">km</span>
                </div>
              </div>
              <div class="grid grid-cols-12 items-center gap-1">
                <span class="col-span-4 font-semibold text-slate-700">Max Radius</span>
                <div class="col-span-4 flex items-center gap-0.5">
                  <input type="number" step="1" min="1" max="200" value="${aiSt.maxRadiusKm}"
                    oninput="window.__aiClusterState.maxRadiusKm=Math.max(1, Number(this.value)||18);"
                    class="w-11 px-1 py-0 bg-white border border-slate-300 rounded-xs text-center font-bold" />
                  <span class="text-slate-600">km</span>
                </div>
                <select onchange="window.__aiClusterState.weightMode=this.value;"
                  style="background-color:#ffffff;color:#0f172a;"
                  title="Basis Keseimbangan Klaster"
                  class="col-span-4 px-1 py-0 bg-white border border-slate-300 rounded-xs font-bold text-[8px]">
                  <option value="COUNT" ${aiSt.weightMode === 'COUNT' ? 'selected' : ''}>Bal: Outlet</option>
                  <option value="VOLUME" ${aiSt.weightMode === 'VOLUME' ? 'selected' : ''}>Bal: Volume</option>
                </select>
              </div>
              <div class="grid grid-cols-12 items-center gap-1">
                <span class="col-span-4 font-semibold text-slate-700">Urutan Seq</span>
                <select onchange="window.__aiClusterState.sortOrder=this.value;"
                  style="background-color:#ffffff;color:#0f172a;"
                  class="col-span-8 px-1 py-0 bg-white border border-slate-300 rounded-xs font-bold text-[8px]">
                  <option value="NORTH_SOUTH" ${aiSt.sortOrder === 'NORTH_SOUTH' ? 'selected' : ''}>Utara → Selatan (Top-Down)</option>
                  <option value="NEAREST_CENTER" ${aiSt.sortOrder === 'NEAREST_CENTER' ? 'selected' : ''}>Terdekat Pusat / WH → Luar</option>
                </select>
              </div>
            </div>
          ` : ''}

          <div class="grid grid-cols-12 gap-1 shrink-0 pt-0.5">
            <button type="button" onclick="window.runAiRoadTerritoryClustering();" ${aiSt.isRunning ? 'disabled' : ''}
              class="col-span-9 py-1.5 px-2 rounded-xs bg-gradient-to-r from-[#1E3A8A] to-[#0284C7] hover:opacity-95 text-white font-extrabold text-[9.5px] flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs transition">
              <span>${aiSt.isRunning ? '⏳ Memproses 4D SHP Kelurahan...' : '✨ Simulasi AI Cluster (1..' + kDiv + ')'}</span>
            </button>
            <button type="button" onclick="window.triggerAiBiometricPulse(0.6, 0.85); window.clearAiClusterOverlay();" title="Reset Simulasi"
              class="col-span-3 py-1.5 px-1 rounded-xs bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 font-bold text-[9px] cursor-pointer">
              Reset
            </button>
          </div>

          ${aiSt.results.length > 0 ? `
            <div class="px-2 py-1 rounded-xs bg-amber-50 border border-amber-300 flex items-center justify-between gap-1.5 shrink-0">
              <label class="inline-flex items-center gap-1.5 font-extrabold text-[9px] text-amber-900 cursor-pointer">
                <input type="checkbox" ${aiSt.previewOnMap ? 'checked' : ''}
                  onchange="window.triggerAiBiometricPulse(0.7, 1.2); window.toggleAiClusterMapPreview(this.checked)" class="w-3 h-3" />
                <span>👁️ Preview on Maps</span>
              </label>
              <button type="button" onclick="${aiCameraTourActive ? 'window.stopAiClusterCameraTour()' : 'window.startAiClusterCameraTour()'}"
                class="px-1.5 py-0.5 rounded-xs ${aiCameraTourActive ? 'bg-rose-600 text-white' : 'bg-sky-600 text-white'} font-bold text-[8px] cursor-pointer">
                ${aiCameraTourActive ? '⏹ Stop 4D Print' : '⚡ Replay 4D Print'}
              </button>
            </div>

            <div class="flex-1 min-h-[85px] border border-slate-300 bg-white rounded-xs overflow-y-auto">
              <table class="w-full border-collapse text-[9px]">
                <thead class="sticky top-0 z-10 bg-[#E2E8F0] text-slate-700 font-bold border-b border-slate-300">
                  <tr>
                    <th class="w-7 px-1 py-0.5 text-center border-r border-slate-300">Seq</th>
                    <th class="px-1.5 py-0.5 text-left border-r border-slate-300">Tag Name (Kelurahan SHP)</th>
                    <th class="w-9 px-1 py-0.5 text-center border-r border-slate-300">Color</th>
                    <th class="w-12 px-1 py-0.5 text-right">Outlet</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-200">
                  ${aiSt.results.map((c, idx) => {
                    const badgeZone = c.zoneKind === 'BOAT_ISLAND' ? '⛴️' : (c.zoneKind === 'RIVER' ? '🌊' : '');
                    const adminNote = c.adminCount ? ` (${c.adminCount} Kel)` : '';
                    return `
                      <tr onclick="window.triggerAiBiometricPulse(0.65, 1.15); window.focusAiClusterOnMap(${idx})" class="hover:bg-blue-50 cursor-pointer" title="${c.adminNames || c.tagName}">
                        <td class="px-1 py-0.5 text-center font-extrabold text-slate-700 border-r border-slate-200">${c.clusterNo}</td>
                        <td class="px-1.5 py-0.5 font-bold text-slate-800 border-r border-slate-200 truncate">${badgeZone ? badgeZone + ' ' : ''}${c.tagName}<span class="text-[7.5px] font-normal text-slate-500">${adminNote}</span></td>
                        <td class="px-1 py-0.5 text-center border-r border-slate-200" onclick="event.stopPropagation()">
                          <input type="color" value="${c.color}"
                            oninput="window.updateAiClusterColor(${idx}, this.value)"
                            class="w-5 h-4 p-0 border border-slate-300 rounded-xs bg-transparent cursor-pointer" />
                        </td>
                        <td class="px-1.5 py-0.5 text-right font-mono font-bold text-emerald-700">${c.count}</td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>

            <div class="grid grid-cols-12 items-center gap-1 pt-1 border-t border-slate-300 shrink-0">
              <select onchange="window.__aiClusterState.targetSaveCol=this.value;"
                style="background-color:#ffffff;color:#0f172a;"
                title="Pilih Kolom Target saat Save Changes"
                class="col-span-5 px-1 py-0.5 bg-white border border-emerald-500 rounded-xs font-bold text-[8.5px] text-slate-900">
                ${headers.map((h, i) => i > 1 ? `<option value="${h}" ${aiSt.targetSaveCol === h ? 'selected' : ''}>Col: ${h}</option>` : '').join('')}
              </select>
              <button type="button" onclick="window.triggerAiBiometricPulse(0.95, 1.35); window.applyAiClustersToDatabase()"
                class="col-span-7 py-1 px-1.5 rounded-xs bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[8.5px] cursor-pointer truncate">
                💾 Save Changes ke DB
              </button>
            </div>
          ` : `
            <!-- Gelombang Suara Transparan Murni Tanpa Text -->
            <div onclick="window.triggerAiBiometricPulse(0.95, 1.2)"
              class="flex-1 min-h-[110px] relative bg-transparent overflow-hidden flex items-center justify-center cursor-pointer">
              <canvas id="aiBiometricWaveCanvas" class="w-full h-full block bg-transparent"></canvas>
            </div>
          `}
        </div>
      `;

      if (aiSt.results.length === 0) {
        requestAnimationFrame(() => startAiBiometricWaveformLoop());
      }
    } else {
      window.__quickViewRenderLimit = window.__quickViewRenderLimit || 200;
      window.__quickBulkCol = window.__quickBulkCol || '';
      window.__quickBulkVal = window.__quickBulkVal || '';

      const allOutlets = Array.isArray(state.outlets) ? state.outlets : [];
      const baseSelectedOutlets = allOutlets.filter(o => window.spatialSelectedIds.has(String(o.id)));

      const footerCountEl = document.getElementById('qgisFooterUniqueCount');
      if (footerCountEl) {
        footerCountEl.textContent = baseSelectedOutlets.length > 0 ? `(${baseSelectedOutlets.length})` : '';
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

      const quickTableHtml = baseSelectedOutlets.length > 0
        ? `
          <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1 space-y-1 shrink-0">
            <div class="grid grid-cols-12 items-center gap-1">
              <select id="quickBulkColSelect"
                onchange="window.__quickBulkCol=this.value; onBulkColumnChanged('quick');"
                style="background-color:#ffffff;color:#0f172a;"
                class="col-span-5 px-1 py-0.5 bg-white border border-amber-400 rounded-xs font-bold text-[8.5px] text-slate-900 cursor-pointer">
                <option value="">-- Bulk Col --</option>
                ${headers.map((h, i) => i > 1 ? `<option value="${h}" ${window.__quickBulkCol === h ? 'selected' : ''}>${h}</option>` : '').join('')}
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
              class="col-span-8 py-1 px-1.5 rounded-xs bg-[#2B547E] hover:bg-[#1E3A5F] text-white font-bold flex items-center justify-between cursor-pointer transition">
              <span>▦ Table</span>
              <span class="px-1 py-0 rounded-xs bg-amber-400 text-slate-950 text-[8px] font-extrabold">${selCount} Selected</span>
            </button>
            <button type="button" onclick="clearSpatialSelection()" title="Hapus Seleksi"
              class="col-span-4 py-1 px-1 rounded-xs bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 font-bold flex items-center justify-center gap-0.5 cursor-pointer transition">
              <span>🧹</span><span>Clear</span>
            </button>
          </div>

          ${quickTableHtml}
        </div>
      `;
    }
    updateSpatialSelectionBadge();
  };

  window.onQgisSymbologyModeChanged = async function(mode) {
    window.qgisLayerStyle.symbologyMode = mode;
    window.qgisLayerStyle.categoryChecked = {};
    if (mode === 'categorized') {
      await ensureFull81ColumnsReady();
    }
    window.renderQgisStyleTabBody();
    window.applyQgisLayerStyleFromUi();
  };

  window.onQgisCategoryFieldChanged = async function(colName) {
    window.qgisLayerStyle.categoryField = colName;
    window.qgisLayerStyle.categoryChecked = {};
    await ensureFull81ColumnsReady();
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
      await ensureFull81ColumnsReady();
    }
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
    if (tabName === 'aicluster') {
      window.triggerAiBiometricPulse(0.75, 1.15);
    }
    if ((tabName === 'symbology' && window.qgisLayerStyle.symbologyMode === 'categorized') || tabName === 'aicluster') {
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
    window.qgisLayerStyle.categoryColors = {};
    window.qgisLayerStyle.categoryIcons = {};
    window.qgisLayerStyle.labelMode = 'default';
    window.qgisLayerStyle.pointSize = 5;
    window.qgisLayerStyle.opacity = 1.0;
    window.qgisLayerStyle.labelSize = 10;
    window.qgisLayerStyle.labelColor = '#0F172A';
    window.clearAiClusterOverlay(false);
    applyQgisLayerStyling(true);
  };

  window.__spatialOpenStyleImpl = async function() {
    if (window.spatialSelectedIds.size === 0 && !window.__activeAiClusterMode) {
      window.qgisLayerStyle.activeTab = 'spatial';
    }
    showLayerStylingPanelBounded();
    window.renderQgisStyleTabBody();
    await ensureFull81ColumnsReady();
    window.renderQgisStyleTabBody();
  };
  window.openQgisLayerStylingPanel = window.__spatialOpenStyleImpl;

  // =========================================================================
  // AI ROUTE & TERRITORY SIMULATION ENGINE (4D PRINTING + SHP KELURAHAN)
  // =========================================================================
  let aiClusterOverlayLayer = null;
  let aiDnaCanvasLayer = null;
  let aiDnaAnimRafId = null;
  let aiCameraTourTimer = null;
  let aiCameraTourActive = false;
  let aiCameraTourIndex = 0;

  let aiPolygonRenderMode = 'all';
  let aiBuiltMaxIndex = -1;
  let aiLaserBeamState = null;

  let aiBuildStageRatio = 1.0;
  let aiElectricFlashProgress = 0;
  let aiRedXrayProgress = 0;
  let aiSequenceRafId = null;
  let aiFinaleXrayRafId = null;
  let aiLastOverlayStageBucket = -1;

  function stopAiSequenceTimeline() {
    if (aiSequenceRafId) {
      cancelAnimationFrame(aiSequenceRafId);
      aiSequenceRafId = null;
    }
    if (aiFinaleXrayRafId) {
      cancelAnimationFrame(aiFinaleXrayRafId);
      aiFinaleXrayRafId = null;
    }
    aiElectricFlashProgress = 0;
    aiRedXrayProgress = 0;
    aiLaserBeamState = null;
  }

  function detectMarineOrRiverAccessType(outlet, headers) {
    const checkCols = ['Note', 'Remark', 'Keterangan 1', 'Keterangan 2', 'Keterangan 3', 'Landmark', 'Pasar', 'Distrik', 'Kecamatan', 'Kelurahan', 'Kabupaten', 'Address'];
    const combinedText = checkCols.map(col => {
      const idx = getInquiryColIdx(headers, col);
      return idx >= 0 ? String(getInquiryCellValue(outlet, col, idx) || '') : '';
    }).join(' ').toLowerCase();

    if (/\b(kapal|perahu|feri|ferry|speedboat|klotok|jukung|sampan|penyeberangan|laut|selat|pulau|island|p\.|ps\.|muara|pesisir)\b/.test(combinedText)) {
      return 'BOAT_ISLAND';
    }
    if (/\b(sungai|river|bantaran|seberang)\b/.test(combinedText)) {
      return 'RIVER';
    }
    return 'LAND';
  }

  function scalePolygonFromCenter(poly, centerLat, centerLng, ratio) {
    if (!poly || poly.length < 3 || ratio >= 0.999) return poly;
    const r = Math.max(0.03, Math.min(1.0, ratio));
    return poly.map(p => [
      centerLat + (p[0] - centerLat) * r,
      centerLng + (p[1] - centerLng) * r
    ]);
  }

  function getClusterPolygonsList(c) {
    if (Array.isArray(c.polygonParts) && c.polygonParts.length > 0) {
      return c.polygonParts;
    }
    return (c.polygonCoords && c.polygonCoords.length >= 3) ? [c.polygonCoords] : [];
  }

  function computeConvexHull(points) {
    if (points.length < 3) return points;
    const sorted = [...points].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [];
    for (const p of sorted) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
      lower.push(p);
    }
    const upper = [];
    for (let i = sorted.length - 1; i >= 0; i--) {
      const p = sorted[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
      upper.push(p);
    }
    upper.pop();
    lower.pop();
    return lower.concat(upper);
  }

  function clipPolygonByBisector(poly, siteA, siteB) {
    if (!poly || poly.length < 3) return [];
    const midLat = (siteA.lat + siteB.lat) * 0.5;
    const midLng = (siteA.lng + siteB.lng) * 0.5;
    const dLat = siteB.lat - siteA.lat;
    const dLng = siteB.lng - siteA.lng;

    const isInside = (pt) => ((pt[0] - midLat) * dLat + (pt[1] - midLng) * dLng) <= 0;
    const intersect = (p1, p2) => {
      const v1 = (p1[0] - midLat) * dLat + (p1[1] - midLng) * dLng;
      const v2 = (p2[0] - midLat) * dLat + (p2[1] - midLng) * dLng;
      const denom = v1 - v2;
      if (Math.abs(denom) < 1e-14) return p1;
      const t = v1 / denom;
      return [p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])];
    };

    const output = [];
    for (let i = 0; i < poly.length; i++) {
      const curr = poly[i];
      const prev = poly[(i + poly.length - 1) % poly.length];
      const currIn = isInside(curr);
      const prevIn = isInside(prev);

      if (currIn) {
        if (!prevIn) output.push(intersect(prev, curr));
        output.push(curr);
      } else if (prevIn) {
        output.push(intersect(prev, curr));
      }
    }
    return output;
  }

  function expandHullMargin(hull, marginDeg = 0.009) {
    if (!hull || hull.length < 3) return hull;
    const cLat = hull.reduce((s, p) => s + p[0], 0) / hull.length;
    const cLng = hull.reduce((s, p) => s + p[1], 0) / hull.length;
    return hull.map(p => {
      const ang = Math.atan2(p[0] - cLat, p[1] - cLng);
      return [p[0] + Math.sin(ang) * marginDeg, p[1] + Math.cos(ang) * marginDeg];
    });
  }

  function clipPolygonByConvexBoundary(subjectPoly, clipHull) {
    let output = subjectPoly;
    for (let i = 0; i < clipHull.length; i++) {
      if (!output || output.length < 3) return [];
      const edgeA = clipHull[i];
      const edgeB = clipHull[(i + 1) % clipHull.length];
      const inside = (p) => ((edgeB[0] - edgeA[0]) * (p[1] - edgeA[1]) - (edgeB[1] - edgeA[1]) * (p[0] - edgeA[0])) >= 0;
      const lineIntersect = (p1, p2) => {
        const x1 = p1[0], y1 = p1[1], x2 = p2[0], y2 = p2[1];
        const x3 = edgeA[0], y3 = edgeA[1], x4 = edgeB[0], y4 = edgeB[1];
        const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
        if (Math.abs(denom) < 1e-14) return p1;
        const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
        return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
      };

      const input = output;
      output = [];
      for (let j = 0; j < input.length; j++) {
        const curr = input[j];
        const prev = input[(j + input.length - 1) % input.length];
        const cIn = inside(curr);
        const pIn = inside(prev);
        if (cIn) {
          if (!pIn) output.push(lineIntersect(prev, curr));
          output.push(curr);
        } else if (pIn) {
          output.push(lineIntersect(prev, curr));
        }
      }
    }
    return output;
  }

  function pointToPolygonEdgeDist(lat, lng, poly) {
    let minD = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const dx = b[1] - a[1];
      const dy = b[0] - a[0];
      const lenSq = dx * dx + dy * dy;
      let t = lenSq > 0 ? ((lng - a[1]) * dx + (lat - a[0]) * dy) / lenSq : 0;
      t = Math.max(0, Math.min(1, t));
      const projLng = a[1] + t * dx;
      const projLat = a[0] + t * dy;
      const d = Math.hypot(lat - projLat, lng - projLng);
      if (d < minD) minD = d;
    }
    return minD;
  }

  function findPolygonVisualCenter(poly) {
    if (!poly || poly.length < 3) return { lat: 0, lng: 0 };
    let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
    poly.forEach(p => {
      if (p[0] < minLat) minLat = p[0];
      if (p[0] > maxLat) maxLat = p[0];
      if (p[1] < minLng) minLng = p[1];
      if (p[1] > maxLng) maxLng = p[1];
    });

    let bestLat = (minLat + maxLat) * 0.5;
    let bestLng = (minLng + maxLng) * 0.5;
    let bestScore = isPointInsidePolygon(bestLat, bestLng, poly)
      ? pointToPolygonEdgeDist(bestLat, bestLng, poly)
      : -1;

    const steps = 12;
    const stepLat = (maxLat - minLat) / steps;
    const stepLng = (maxLng - minLng) / steps;

    for (let r = 1; r < steps; r++) {
      for (let c = 1; c < steps; c++) {
        const candLat = minLat + r * stepLat;
        const candLng = minLng + c * stepLng;
        if (!isPointInsidePolygon(candLat, candLng, poly)) continue;
        const score = pointToPolygonEdgeDist(candLat, candLng, poly);
        if (score > bestScore) {
          bestScore = score;
          bestLat = candLat;
          bestLng = candLng;
        }
      }
    }
    return { lat: bestLat, lng: bestLng };
  }

  async function fetchOsrmRoadMatrix(coordsList) {
    if (!Array.isArray(coordsList) || coordsList.length < 2 || coordsList.length > 45) return null;
    try {
      const param = coordsList.map(c => `${c.lng.toFixed(5)},${c.lat.toFixed(5)}`).join(';');
      const url = `https://router.project-osrm.org/table/v1/driving/${param}?annotations=distance`;
      const resp = await fetch(url);
      if (!resp.ok) return null;
      const json = await resp.json();
      return (json && json.code === 'Ok' && Array.isArray(json.distances)) ? json.distances : null;
    } catch (_) {
      return null;
    }
  }

  window.runAiRoadTerritoryClustering = async function() {
    const aiSt = window.__aiClusterState;
    if (!aiSt || aiSt.isRunning) return;

    window.stopAiClusterCameraTour(true);
    stopAiSequenceTimeline();
    await ensureFull81ColumnsReady();
    const headers = getInquiryHeaders();
    const allOutlets = Array.isArray(state.outlets) ? state.outlets : [];
    const colIdx = getInquiryColIdx(headers, aiSt.filterCol);
    const catColIdx = getInquiryColIdx(headers, aiSt.categoryCol);

    const targetOutlets = allOutlets.filter(o => {
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return false;
      const passFilter1 = (!aiSt.filterVal || aiSt.filterVal === '__ALL__')
        ? true
        : String(getInquiryCellValue(o, aiSt.filterCol, colIdx) || '').trim() === aiSt.filterVal;
      if (!passFilter1) return false;
      const passCategory = (!aiSt.categoryVal || aiSt.categoryVal === '__ALL__')
        ? true
        : String(getInquiryCellValue(o, aiSt.categoryCol, catColIdx) || '').trim() === aiSt.categoryVal;
      return passCategory;
    });

    const N = targetOutlets.length;
    const K = Math.max(1, Math.min(N, Math.min(50, Number(aiSt.splitIndex) || 1)));
    if (N === 0) {
      if (typeof showToast === 'function') showToast('Tidak ada outlet berkoordinat valid pada filter tersebut.', 'warning');
      return;
    }

    aiSt.isRunning = true;
    window.renderQgisStyleTabBody();

    try {
      const adminBasis = aiSt.adminBasis || 'SHP_KELURAHAN';
      let shpPolygons = [];
      if (adminBasis === 'SHP_KELURAHAN') {
        shpPolygons = await ensureKelurahanGeoJsonLoaded();
        if (!shpPolygons.length && typeof showToast === 'function') {
          showToast('File data/kelurahan.geojson belum terbaca, beralih ke kolom Kelurahan DB.', 'warning');
        }
      }

      const volColIdx = getInquiryColIdx(headers, 'Target Vol');
      const kelColIdx = getInquiryColIdx(headers, 'Kelurahan');
      const kecColIdx = getInquiryColIdx(headers, 'Kecamatan');
      const isolateWater = aiSt.isolateWaterIsland !== false;
      const waterGapThresholdKm = Math.max(0.5, Number(aiSt.waterGapKm) || 2.5);
      const maxRadiusKm = Math.max(1, Number(aiSt.maxRadiusKm) || 18);
      const detourBarrier = Math.max(1.5, Number(aiSt.detourBarrier) || 2.8);
      const useVolumeWeight = aiSt.weightMode === 'VOLUME';

      const haversineKm = (lat1, lng1, lat2, lng2) => {
        const dLat = (lat2 - lat1) * 111.0;
        const dLng = (lng2 - lng1) * 111.0 * Math.cos(((lat1 + lat2) * 0.5 * Math.PI) / 180);
        return Math.hypot(dLat, dLng);
      };

      const rawPoints = targetOutlets.map(o => {
        const lat = Number(o.lat);
        const lng = Number(o.lng);
        const rawVol = volColIdx >= 0 ? parseFloat(String(getInquiryCellValue(o, 'Target Vol', volColIdx) || '0').replace(/[^0-9.]/g, '')) : 0;
        const matchedShp = shpPolygons.length > 0 ? findShpPolygonForPoint(lat, lng, shpPolygons) : null;

        const dbKel = kelColIdx >= 0 ? String(getInquiryCellValue(o, 'Kelurahan', kelColIdx) || '').trim() : '';
        const dbKec = kecColIdx >= 0 ? String(getInquiryCellValue(o, 'Kecamatan', kecColIdx) || '').trim() : '';

        let adminKey = '';
        let adminLabel = '';
        if (adminBasis === 'SHP_KELURAHAN' && matchedShp) {
          adminKey = matchedShp.id;
          adminLabel = matchedShp.kelName;
        } else if (adminBasis === 'KELURAHAN' || adminBasis === 'SHP_KELURAHAN') {
          const cleanKel = (dbKel && dbKel !== '-') ? dbKel.toUpperCase() : '';
          adminKey = cleanKel ? `${dbKec.toUpperCase()}__${cleanKel}` : '';
          adminLabel = (dbKel && dbKel !== '-') ? dbKel : '';
        } else if (adminBasis === 'KECAMATAN') {
          const cleanKec = (dbKec && dbKec !== '-') ? dbKec.toUpperCase() : '';
          adminKey = cleanKec;
          adminLabel = (dbKec && dbKec !== '-') ? dbKec : '';
        }

        return {
          outlet: o,
          lat,
          lng,
          weight: (useVolumeWeight && rawVol > 0) ? rawVol : 1,
          accessType: isolateWater ? detectMarineOrRiverAccessType(o, headers) : 'LAND',
          adminKey,
          adminLabel,
          shpPoly: matchedShp
        };
      });

      if (adminBasis !== 'POINT') {
        const knownAdminPts = rawPoints.filter(p => Boolean(p.adminKey));
        if (knownAdminPts.length > 0) {
          rawPoints.forEach(p => {
            if (p.adminKey) return;
            let bestNear = knownAdminPts[0];
            let bestKm = Infinity;
            for (const kp of knownAdminPts) {
              const d = haversineKm(p.lat, p.lng, kp.lat, kp.lng);
              if (d < bestKm) {
                bestKm = d;
                bestNear = kp;
              }
            }
            p.adminKey = bestNear.adminKey;
            p.adminLabel = bestNear.adminLabel;
            p.shpPoly = bestNear.shpPoly;
          });
        }
      }

      const unitMap = new Map();
      rawPoints.forEach((p, idx) => {
        const key = (adminBasis !== 'POINT' && p.adminKey) ? p.adminKey : `PT_${idx}`;
        if (!unitMap.has(key)) {
          unitMap.set(key, {
            key,
            adminLabel: p.adminLabel,
            shpPoly: p.shpPoly,
            members: [],
            sumLat: 0,
            sumLng: 0,
            weight: 0,
            accessCounts: { LAND: 0, RIVER: 0, BOAT_ISLAND: 0 },
            cluster: 0
          });
        }
        const u = unitMap.get(key);
        u.members.push(p.outlet);
        u.sumLat += p.lat;
        u.sumLng += p.lng;
        u.weight += p.weight;
        u.accessCounts[p.accessType] = (u.accessCounts[p.accessType] || 0) + 1;
      });

      const atomicUnits = Array.from(unitMap.values()).map(u => {
        const cnt = u.members.length;
        const dominantAccess = u.accessCounts.BOAT_ISLAND > 0
          ? 'BOAT_ISLAND'
          : (u.accessCounts.RIVER > cnt * 0.4 ? 'RIVER' : 'LAND');
        return {
          ...u,
          lat: u.shpPoly ? u.shpPoly.centerLat : (u.sumLat / cnt),
          lng: u.shpPoly ? u.shpPoly.centerLng : (u.sumLng / cnt),
          accessType: dominantAccess
        };
      });

      if (isolateWater && atomicUnits.length > 2) {
        atomicUnits.forEach((u, i) => {
          if (u.accessType !== 'LAND') return;
          let minKm = Infinity;
          for (let j = 0; j < atomicUnits.length; j++) {
            if (i === j) continue;
            const d = haversineKm(u.lat, u.lng, atomicUnits[j].lat, atomicUnits[j].lng);
            if (d < minKm) minKm = d;
          }
          if (minKm > waterGapThresholdKm) {
            u.accessType = 'BOAT_ISLAND';
          }
        });
      }

      const marineUnits = atomicUnits.filter(u => u.accessType === 'BOAT_ISLAND');
      const riverUnits = atomicUnits.filter(u => u.accessType === 'RIVER');
      const landUnits = atomicUnits.filter(u => u.accessType === 'LAND');

      const marineOutletsCount = marineUnits.reduce((s, u) => s + u.members.length, 0);
      const riverOutletsCount = riverUnits.reduce((s, u) => s + u.members.length, 0);

      const marineQuota = marineUnits.length > 0 && K > 1 ? Math.min(marineUnits.length, Math.max(1, Math.round((marineOutletsCount / N) * K)), Math.max(1, K - 1)) : 0;
      const riverQuota = riverUnits.length > 0 && (K - marineQuota) > 1 ? Math.min(riverUnits.length, Math.max(1, Math.round((riverOutletsCount / N) * K)), Math.max(1, K - marineQuota - 1)) : 0;
      const landQuota = Math.max(1, Math.min(landUnits.length || K, K - marineQuota - riverQuota));

      const assignUnitsToClusters = (subUnits, subK, clusterOffset, zoneType) => {
        if (!subUnits.length || subK <= 0) return [];
        const actualK = Math.min(subUnits.length, subK);
        const subCentroids = [{ lat: subUnits[0].lat, lng: subUnits[0].lng }];
        while (subCentroids.length < actualK) {
          let maxD = -1;
          let bestU = subUnits[subCentroids.length % subUnits.length];
          for (const u of subUnits) {
            let minD = Infinity;
            for (const c of subCentroids) {
              const d = haversineKm(u.lat, u.lng, c.lat, c.lng);
              if (d < minD) minD = d;
            }
            if (minD > maxD) {
              maxD = minD;
              bestU = u;
            }
          }
          subCentroids.push({ lat: bestU.lat, lng: bestU.lng });
        }

        const totalW = subUnits.reduce((s, u) => s + u.weight, 0);
        const targetW = totalW / actualK;

        for (let iter = 0; iter < 15; iter++) {
          const loadW = new Array(actualK).fill(0);
          const scored = subUnits.map((u, idx) => {
            const dists = subCentroids.map((c, ci) => {
              const km = haversineKm(u.lat, u.lng, c.lat, c.lng);
              const radiusPenalty = km > maxRadiusKm ? (1 + (km - maxRadiusKm) * 0.45) : 1.0;
              return { ci, d: km * radiusPenalty };
            }).sort((a, b) => a.d - b.d);
            const ratio = dists.length > 1 ? (dists[1].d / (dists[0].d || 1e-9)) : 99;
            return { idx, dists, ratio };
          }).sort((a, b) => b.ratio - a.ratio);

          for (const item of scored) {
            let assigned = false;
            const uWeight = subUnits[item.idx].weight;
            for (const cand of item.dists) {
              const softCap = targetW * 1.20;
              if (loadW[cand.ci] + uWeight <= softCap || loadW[cand.ci] === 0) {
                subUnits[item.idx].cluster = clusterOffset + cand.ci;
                loadW[cand.ci] += uWeight;
                assigned = true;
                break;
              }
            }
            if (!assigned) {
              const fb = item.dists[0].ci;
              subUnits[item.idx].cluster = clusterOffset + fb;
              loadW[fb] += uWeight;
            }
          }

          for (let ci = 0; ci < actualK; ci++) {
            const mems = subUnits.filter(u => u.cluster === clusterOffset + ci);
            if (mems.length > 0) {
              subCentroids[ci].lat = mems.reduce((s, m) => s + m.lat, 0) / mems.length;
              subCentroids[ci].lng = mems.reduce((s, m) => s + m.lng, 0) / mems.length;
            }
          }
        }
        return subCentroids.map((c, ci) => ({ ...c, globalCi: clusterOffset + ci, zoneType }));
      };

      const allCentroids = [];
      allCentroids.push(...assignUnitsToClusters(landUnits, landQuota, 0, 'LAND'));
      allCentroids.push(...assignUnitsToClusters(riverUnits, riverQuota, allCentroids.length, 'RIVER'));
      allCentroids.push(...assignUnitsToClusters(marineUnits, marineQuota, allCentroids.length, 'BOAT_ISLAND'));

      const totalActiveClusters = Math.max(1, allCentroids.length);

      if (aiSt.useRealRoad && totalActiveClusters > 1 && totalActiveClusters <= 25) {
        const boundaryUnits = atomicUnits.filter(u => {
          const sameCentroids = allCentroids.filter(c => c.zoneType === u.accessType);
          if (sameCentroids.length < 2) return false;
          const sortedC = sameCentroids
            .map(c => ({ ci: c.globalCi, d: haversineKm(u.lat, u.lng, c.lat, c.lng) }))
            .sort((a, b) => a.d - b.d);
          return (sortedC[1].d / (sortedC[0].d || 1e-9)) < 1.32;
        }).slice(0, Math.max(0, 45 - totalActiveClusters));

        if (boundaryUnits.length > 0) {
          const matrixCoords = [
            ...allCentroids.map(c => ({ lat: c.lat, lng: c.lng })),
            ...boundaryUnits.map(b => ({ lat: b.lat, lng: b.lng }))
          ];
          const roadMatrix = await fetchOsrmRoadMatrix(matrixCoords);

          if (roadMatrix) {
            boundaryUnits.forEach((bUnit, bIdx) => {
              const rowIdx = totalActiveClusters + bIdx;
              const roadRow = roadMatrix[rowIdx];
              if (!Array.isArray(roadRow)) return;

              let bestRoadCluster = bUnit.cluster;
              let minRoadDist = typeof roadRow[bUnit.cluster] === 'number' ? roadRow[bUnit.cluster] : Infinity;

              allCentroids.forEach(c => {
                if (c.zoneType !== bUnit.accessType) return;
                const rDist = roadRow[c.globalCi];
                const straightM = haversineKm(bUnit.lat, bUnit.lng, c.lat, c.lng) * 1000;
                if (straightM > 300 && typeof rDist === 'number' && rDist > straightM * detourBarrier) return;

                if (typeof rDist === 'number' && rDist > 0 && rDist < minRoadDist * 0.85) {
                  bestRoadCluster = c.globalCi;
                  minRoadDist = rDist;
                }
              });
              bUnit.cluster = bestRoadCluster;
            });
          }
        }
      }

      const prefix = String(aiSt.tagPrefix || 'CLUSTER').trim().toUpperCase();
      let rawGroups = allCentroids.map(c => {
        const groupUnits = atomicUnits.filter(u => u.cluster === c.globalCi);
        const members = groupUnits.flatMap(u => u.members);
        const shpParts = groupUnits.map(u => u.shpPoly?.ringLatLng).filter(Boolean);
        const adminLabels = Array.from(new Set(groupUnits.map(u => u.adminLabel).filter(Boolean)));
        const avgLat = members.length ? members.reduce((s, o) => s + Number(o.lat), 0) / members.length : c.lat;
        const avgLng = members.length ? members.reduce((s, o) => s + Number(o.lng), 0) / members.length : c.lng;
        return {
          members,
          shpParts,
          adminCount: adminLabels.length,
          adminNames: adminLabels.join(', '),
          siteLat: avgLat,
          siteLng: avgLng,
          zoneKind: c.zoneType
        };
      }).filter(g => g.members.length > 0);

      if (aiSt.sortOrder === 'NEAREST_CENTER' && rawGroups.length > 1) {
        const hubLat = rawGroups.reduce((s, g) => s + g.siteLat, 0) / rawGroups.length;
        const hubLng = rawGroups.reduce((s, g) => s + g.siteLng, 0) / rawGroups.length;
        rawGroups.sort((a, b) => haversineKm(a.siteLat, a.siteLng, hubLat, hubLng) - haversineKm(b.siteLat, b.siteLng, hubLat, hubLng));
      } else {
        rawGroups.sort((a, b) => (b.siteLat - a.siteLat) || (a.siteLng - b.siteLng));
      }

      const boundingBox = [
        [-90, -180],
        [-90, 180],
        [90, 180],
        [90, -180]
      ];

      const groupBoundaryMap = new Map();
      ['LAND', 'RIVER', 'BOAT_ISLAND'].forEach(kind => {
        const kindPts = [];
        rawGroups.forEach(g => {
          if (g.zoneKind === kind) {
            g.members.forEach(o => kindPts.push([Number(o.lat), Number(o.lng)]));
          }
        });
        if (kindPts.length >= 3) {
          groupBoundaryMap.set(kind, expandHullMargin(computeConvexHull(kindPts), kind === 'LAND' ? 0.010 : 0.015));
        }
      });

      aiSt.results = rawGroups.map((grp, idx) => {
        const seqNo = idx + 1;
        const tagName = `${prefix}_${String(seqNo).padStart(2, '0')}`;
        const color = QGIS_PALETTE[idx % QGIS_PALETTE.length];

        let polygonParts = [];
        let primaryPoly = [];

        const validShpParts = (grp.shpParts || []).filter(ring =>
          Array.isArray(ring) &&
          ring.length >= 3 &&
          ring.every(pt => Array.isArray(pt) && isFinite(pt[0]) && isFinite(pt[1]) && Math.abs(pt[0]) <= 90 && Math.abs(pt[1]) <= 180)
        );

        if (validShpParts.length > 0) {
          polygonParts = validShpParts;
          primaryPoly = [...polygonParts].sort((a, b) => b.length - a.length)[0];
        } else {
          let cellPoly = [...boundingBox];
          const siteA = { lat: grp.siteLat, lng: grp.siteLng };
          for (let j = 0; j < rawGroups.length; j++) {
            if (idx === j) continue;
            if (rawGroups[j].zoneKind !== grp.zoneKind) continue;
            const siteB = { lat: rawGroups[j].siteLat, lng: rawGroups[j].siteLng };
            cellPoly = clipPolygonByBisector(cellPoly, siteA, siteB);
          }

          const kindHull = groupBoundaryMap.get(grp.zoneKind);
          if (kindHull && kindHull.length >= 3 && cellPoly.length >= 3) {
            const clipped = clipPolygonByConvexBoundary(cellPoly, kindHull);
            if (clipped && clipped.length >= 3) {
              cellPoly = clipped;
            }
          }

          if (!cellPoly || cellPoly.length < 3) {
            const memberCoords = grp.members.map(o => [Number(o.lat), Number(o.lng)]);
            const hull = computeConvexHull(memberCoords);
            if (hull && hull.length >= 3) {
              cellPoly = expandHullMargin(hull, 0.008);
            } else {
              const rDeg = 0.007;
              cellPoly = Array.from({ length: 8 }, (_, k) => {
                const a = (k / 8) * Math.PI * 2;
                return [grp.siteLat + Math.sin(a) * rDeg, grp.siteLng + Math.cos(a) * rDeg];
              });
            }
          }

          primaryPoly = cellPoly;
          polygonParts = [cellPoly];
        }

        const visualCenter = (primaryPoly && primaryPoly.length >= 3)
          ? findPolygonVisualCenter(primaryPoly)
          : { lat: grp.siteLat, lng: grp.siteLng };

        grp.members.forEach((o, mIdx) => {
          o.__aiClusterTag = tagName;
          o.__aiClusterSeq = seqNo;
          o.__aiVisitOrder = mIdx + 1;
        });

        return {
          clusterNo: seqNo,
          tagName,
          zoneKind: grp.zoneKind,
          adminCount: grp.adminCount,
          adminNames: grp.adminNames,
          color,
          count: grp.members.length,
          centerLat: visualCenter.lat || grp.siteLat,
          centerLng: visualCenter.lng || grp.siteLng,
          polygonCoords: primaryPoly,
          polygonParts,
          outlets: grp.members
        };
      });

      aiSt.previewOnMap = true;
      window.__activeAiClusterMode = true;
      aiPolygonRenderMode = 'all';
      aiBuiltMaxIndex = aiSt.results.length - 1;

      window.fitAllAiClustersExtent(0.55, 0);

      aiBuildStageRatio = 0;
      aiElectricFlashProgress = 0.01;
      aiRedXrayProgress = 0;
      aiLastOverlayStageBucket = -1;
      if (aiClusterOverlayLayer) aiClusterOverlayLayer.clearLayers();
      startAiPolygonDnaAnimation();
      if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);

      const optimusEl = getOptimusAudioElement();
      const transformEl = getTransformAudioElement();

      if (!aiBioAudio.muted) {
        if (optimusEl.dataset.failedAll === '1') {
          playOptimusSynthFallback(1.45);
        } else {
          try {
            optimusEl.volume = 1.0;
            optimusEl.currentTime = 0;
            optimusEl.play().catch(() => playOptimusSynthFallback(1.45));
          } catch (_) {
            playOptimusSynthFallback(1.45);
          }
        }
      }

      const phase1Start = performance.now();
      let transformStarted = false;
      let phase2Start = null;
      let stayStart = null;
      let laserLaunched = false;

      const stepCinematicSequence = (now) => {
        if (!window.__activeAiClusterMode) {
          stopAiSequenceTimeline();
          return;
        }

        const shortBlastMs = 1050;
        const p1 = Math.min(1.0, (now - phase1Start) / shortBlastMs);

        if (p1 >= 0.62 && !transformStarted) {
          transformStarted = true;
          phase2Start = now;
          if (!aiBioAudio.muted) {
            if (transformEl.dataset.failedAll === '1') {
              playTransformSynthFallback(1.9);
            } else {
              try {
                transformEl.volume = 1.0;
                transformEl.currentTime = 0;
                transformEl.play().catch(() => playTransformSynthFallback(1.9));
              } catch (_) {
                playTransformSynthFallback(1.9);
              }
            }
          }
        }

        aiElectricFlashProgress = p1 < 1.0 ? Math.max(0.01, p1) : 0;

        if (phase2Start === null) {
          aiSequenceRafId = requestAnimationFrame(stepCinematicSequence);
          return;
        }

        const transformDurMs = (transformEl && isFinite(transformEl.duration) && transformEl.duration > 0.3)
          ? Math.min(2200, transformEl.duration * 1000)
          : 1850;

        if (stayStart === null) {
          const gProgress = Math.min(1.0, (now - phase2Start) / transformDurMs);
          const smoothGrowth = -(Math.cos(Math.PI * gProgress) - 1) / 2;
          aiBuildStageRatio = 0.03 + 0.97 * smoothGrowth;

          const stageBucket = Math.floor(aiBuildStageRatio * 24);
          if (stageBucket !== aiLastOverlayStageBucket) {
            aiLastOverlayStageBucket = stageBucket;
            renderAiClustersOnMap();
          }

          if (gProgress < 1.0) {
            aiSequenceRafId = requestAnimationFrame(stepCinematicSequence);
            return;
          } else {
            aiBuildStageRatio = 1.0;
            renderAiClustersOnMap();
            stayStart = now;
            window.fitAllAiClustersExtent(0.45, 0);
          }
        }

        if (now - stayStart < 600) {
          aiSequenceRafId = requestAnimationFrame(stepCinematicSequence);
          return;
        }

        aiSequenceRafId = null;
        if (!laserLaunched) {
          laserLaunched = true;
          window.startAiClusterCameraTour();
        }
      };

      aiSequenceRafId = requestAnimationFrame(stepCinematicSequence);
    } finally {
      aiSt.isRunning = false;
      window.renderQgisStyleTabBody();
    }
  };

  window.toggleAiClusterMapPreview = function(enabled) {
    const aiSt = window.__aiClusterState;
    if (!aiSt) return;
    aiSt.previewOnMap = Boolean(enabled);
    window.__activeAiClusterMode = aiSt.previewOnMap && aiSt.results.length > 0;

    if (window.__activeAiClusterMode) {
      stopAiSequenceTimeline();
      aiPolygonRenderMode = 'all';
      aiBuildStageRatio = 1.0;
      renderAiClustersOnMap();
      startAiPolygonDnaAnimation();
    } else {
      window.stopAiClusterCameraTour(true);
      stopAiSequenceTimeline();
      if (aiClusterOverlayLayer) aiClusterOverlayLayer.clearLayers();
    }
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
  };

  function ensureAiDnaCanvasLayer() {
    if (typeof gojekMap === 'undefined' || !gojekMap) return null;
    if (aiDnaCanvasLayer && gojekMap.hasLayer(aiDnaCanvasLayer)) return aiDnaCanvasLayer;

    const DnaOverlay = L.Layer.extend({
      onAdd: function(map) {
        this._map = map;
        const canvas = L.DomUtil.create('canvas', 'ai-dna-biometric-canvas leaflet-zoom-animated');
        canvas.style.pointerEvents = 'none';
        canvas.style.position = 'absolute';
        canvas.style.top = '0';
        canvas.style.left = '0';
        canvas.style.zIndex = '430';
        this._canvas = canvas;
        map.getPanes().overlayPane.appendChild(canvas);
        map.on('move zoom viewreset resize', this._reset, this);
        this._reset();
      },
      onRemove: function(map) {
        map.off('move zoom viewreset resize', this._reset, this);
        if (this._canvas && this._canvas.parentNode) {
          this._canvas.parentNode.removeChild(this._canvas);
        }
        this._canvas = null;
      },
      _reset: function() {
        if (!this._map || !this._canvas) return;
        const size = this._map.getSize();
        const topLeft = this._map.containerPointToLayerPoint([0, 0]);
        L.DomUtil.setPosition(this._canvas, topLeft);
        this._canvas.width = size.x;
        this._canvas.height = size.y;
      }
    });

    aiDnaCanvasLayer = new DnaOverlay();
    aiDnaCanvasLayer.addTo(gojekMap);
    return aiDnaCanvasLayer;
  }

  function drawShortElectricBlastOverlay(ctx, w, h, results, progress) {
    if (!results || !results.length || progress <= 0 || progress >= 1) return;

    const allPx = [];
    results.forEach(c => {
      getClusterPolygonsList(c).forEach(part => {
        part.forEach(ll => {
          allPx.push(gojekMap.latLngToContainerPoint([ll[0], ll[1]]));
        });
      });
    });
    if (!allPx.length) return;

    const minX = Math.min(...allPx.map(p => p.x));
    const maxX = Math.max(...allPx.map(p => p.x));
    const minY = Math.min(...allPx.map(p => p.y));
    const maxY = Math.max(...allPx.map(p => p.y));
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const regionDiag = Math.max(240, Math.hypot(maxX - minX, maxY - minY) * 1.15);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const isBlast = progress >= 0.52;
    const chargeT = Math.min(1, progress / 0.52);
    const decayT = isBlast ? (progress - 0.52) / 0.48 : 0;

    const radius = isBlast
      ? (regionDiag * 0.35 + Math.pow(decayT, 0.55) * regionDiag * 1.1)
      : (12 + Math.pow(chargeT, 1.9) * regionDiag * 0.34);

    const alpha = isBlast
      ? Math.max(0, 1.0 - Math.pow(decayT, 1.35))
      : (0.4 + chargeT * 0.6);

    if (isBlast && decayT < 0.45) {
      const flashA = Math.sin((decayT / 0.45) * Math.PI) * 0.72;
      ctx.fillStyle = `rgba(255, 255, 255, ${flashA})`;
      ctx.fillRect(0, 0, w, h);
    }

    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, Math.max(8, radius));
    grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, alpha * 1.1)})`);
    grad.addColorStop(0.26, `rgba(224, 242, 254, ${0.92 * alpha})`);
    grad.addColorStop(0.54, `rgba(56, 189, 248, ${0.65 * alpha})`);
    grad.addColorStop(0.82, `rgba(99, 102, 241, ${0.30 * alpha})`);
    grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    [1.0, 0.72, 0.46].forEach((scale, idx) => {
      const rRing = radius * scale;
      if (rRing < 4) return;
      ctx.beginPath();
      ctx.strokeStyle = idx === 0
        ? `rgba(255, 255, 255, ${0.9 * alpha})`
        : `rgba(56, 189, 248, ${0.78 * alpha})`;
      ctx.lineWidth = (isBlast ? 3.5 : 2.3) - idx * 0.45;
      ctx.arc(cx, cy, rRing, 0, Math.PI * 2);
      ctx.stroke();
    });

    results.forEach((c, idx) => {
      const targetPt = gojekMap.latLngToContainerPoint([c.centerLat, c.centerLng]);
      const reach = isBlast ? 1.0 : Math.min(1.0, chargeT * 1.3);
      const endX = cx + (targetPt.x - cx) * reach;
      const endY = cy + (targetPt.y - cy) * reach;

      ctx.beginPath();
      ctx.strokeStyle = idx % 2 === 0
        ? `rgba(255, 255, 255, ${0.92 * alpha})`
        : `rgba(125, 211, 252, ${0.85 * alpha})`;
      ctx.lineWidth = isBlast ? 2.4 : (1.1 + chargeT * 1.2);
      ctx.moveTo(cx, cy);

      const segs = 8;
      for (let s = 1; s < segs; s++) {
        const t = s / segs;
        const ampJitter = (10 + chargeT * 18) * (1 - Math.abs(t - 0.5));
        const jitter = Math.sin(progress * 60 + idx * 2.9 + s * 3.1) * ampJitter;
        ctx.lineTo(
          cx + (endX - cx) * t + jitter,
          cy + (endY - cy) * t - jitter * 0.72
        );
      }
      ctx.lineTo(endX, endY);
      ctx.stroke();
    });

    ctx.restore();
  }

  // =========================================================================
  // EFEK 4D PRINTING LASER: TRI-BEAM CONVERGENCE + Z-AXIS EXTRUSION + CURING
  // =========================================================================
  function drawDigitalPrinterLaserOverlay(ctx, results, laserState) {
    if (!laserState || !results || !results[laserState.targetIdx]) return;
    const targetCluster = results[laserState.targetIdx];
    const progress = Math.max(0.01, Math.min(0.99, laserState.progress));

    let sumLat = 0, sumLng = 0;
    results.forEach(r => { sumLat += r.centerLat; sumLng += r.centerLng; });
    const centerPt = gojekMap.latLngToContainerPoint([sumLat / results.length, sumLng / results.length]);
    const emitterX = centerPt.x;
    const emitterY = centerPt.y - 45;

    const parts = getClusterPolygonsList(targetCluster);
    const poly = (parts && parts.length > 0) ? parts[0] : targetCluster.polygonCoords;
    if (!poly || poly.length < 3) return;

    const basePts = poly.map(ll => gojekMap.latLngToContainerPoint([ll[0], ll[1]]));
    const totalEdges = basePts.length;
    const headFloat = progress * totalEdges;
    const edgeIdx = Math.min(totalEdges - 1, Math.floor(headFloat));
    const edgeFrac = headFloat - edgeIdx;

    const pA = basePts[edgeIdx];
    const pB = basePts[(edgeIdx + 1) % totalEdges];

    const zLift = Math.sin(progress * Math.PI) * 22;
    const headBaseX = pA.x + (pB.x - pA.x) * edgeFrac;
    const headBaseY = pA.y + (pB.y - pA.y) * edgeFrac;
    const headTopX = headBaseX;
    const headTopY = headBaseY - zLift;

    const pulseAlpha = Math.sin(progress * Math.PI * 0.94 + 0.10);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. Dinding Ekstrusi 4D (Z-Axis Photopolymer Wall) pada sisi yang sudah tercetak
    if (zLift > 1.5 && edgeIdx >= 0) {
      ctx.beginPath();
      ctx.moveTo(basePts[0].x, basePts[0].y);
      for (let i = 1; i <= edgeIdx; i++) {
        ctx.lineTo(basePts[i].x, basePts[i].y);
      }
      ctx.lineTo(headBaseX, headBaseY);
      ctx.lineTo(headTopX, headTopY);
      for (let i = edgeIdx; i >= 0; i--) {
        ctx.lineTo(basePts[i].x, basePts[i].y - zLift);
      }
      ctx.closePath();

      const wallGrad = ctx.createLinearGradient(0, headTopY, 0, headBaseY + 12);
      wallGrad.addColorStop(0, '#ffffff');
      wallGrad.addColorStop(0.35, targetCluster.color);
      wallGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = wallGrad;
      ctx.globalAlpha = 0.28 * pulseAlpha;
      ctx.fill();
    }

    // 2. Kontur Lapisan Atas 4D (Elevated Wireframe Layer) & Pilar Vertikal
    ctx.beginPath();
    ctx.strokeStyle = targetCluster.color;
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = 0.85;
    ctx.moveTo(basePts[0].x, basePts[0].y - zLift);
    for (let i = 1; i <= edgeIdx; i++) {
      ctx.lineTo(basePts[i].x, basePts[i].y - zLift);
    }
    ctx.lineTo(headTopX, headTopY);
    ctx.stroke();

    const pillarStep = Math.max(1, Math.floor(totalEdges / 14));
    for (let i = 0; i <= edgeIdx; i += pillarStep) {
      ctx.beginPath();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.1;
      ctx.globalAlpha = 0.55 * pulseAlpha;
      ctx.moveTo(basePts[i].x, basePts[i].y);
      ctx.lineTo(basePts[i].x, basePts[i].y - zLift);
      ctx.stroke();
    }

    // 3. Garis Curing Pijar Putih-Neon di Permukaan Peta (Base Layer)
    ctx.beginPath();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.8;
    ctx.globalAlpha = 0.95;
    ctx.moveTo(basePts[0].x, basePts[0].y);
    for (let i = 1; i <= edgeIdx; i++) {
      ctx.lineTo(basePts[i].x, basePts[i].y);
    }
    ctx.lineTo(headBaseX, headBaseY);
    ctx.stroke();

    // 4. Tri-Beam 4D Laser Convergence (3 Sinar Laser Menyatu ke Kepala Cetak)
    const beamOffsets = [
      { dx: -18, dy: -8, width: 1.5, color: '#38bdf8' },
      { dx: 0, dy: -16, width: 3.4, color: targetCluster.color },
      { dx: 18, dy: -8, width: 1.5, color: '#a855f7' }
    ];

    beamOffsets.forEach(b => {
      const ox = emitterX + b.dx;
      const oy = emitterY + b.dy;

      ctx.beginPath();
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width * 2.2 * pulseAlpha;
      ctx.globalAlpha = 0.55 * pulseAlpha;
      ctx.moveTo(ox, oy);
      ctx.lineTo(headTopX, headTopY);
      ctx.stroke();

      ctx.beginPath();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.0, b.width * 0.75) * pulseAlpha;
      ctx.globalAlpha = 0.95 * pulseAlpha;
      ctx.moveTo(ox, oy);
      ctx.lineTo(headTopX, headTopY);
      ctx.stroke();
    });

    // Sinar vertikal penekan dari nozzle atas ke dasar poligon (Z-Axis Curing Beam)
    ctx.beginPath();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4 * pulseAlpha;
    ctx.globalAlpha = 0.95;
    ctx.moveTo(headTopX, headTopY);
    ctx.lineTo(headBaseX, headBaseY);
    ctx.stroke();

    // 5. Cincin Proyektor 4D & Titik Plasma Fotopolimerisasi (Nozzle & Base Spark)
    const emitterGrad = ctx.createRadialGradient(emitterX, emitterY - 8, 1, emitterX, emitterY - 8, 18);
    emitterGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    emitterGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.55)');
    emitterGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = emitterGrad;
    ctx.beginPath();
    ctx.arc(emitterX, emitterY - 8, 18, 0, Math.PI * 2);
    ctx.fill();

    [
      { x: headTopX, y: headTopY, r: 13 + 12 * pulseAlpha },
      { x: headBaseX, y: headBaseY, r: 10 + 10 * pulseAlpha }
    ].forEach(pt => {
      const sparkGrad = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, pt.r);
      sparkGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      sparkGrad.addColorStop(0.4, targetCluster.color);
      sparkGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sparkGrad;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.ellipse(headBaseX, headBaseY, 12 + pulseAlpha * 8, 5 + pulseAlpha * 3, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawRedXrayScannerOverlay(ctx, results, progress) {
    if (!results || !results.length || progress <= 0 || progress >= 1) return;

    const allPx = [];
    results.forEach(c => {
      getClusterPolygonsList(c).forEach(part => {
        part.forEach(ll => {
          allPx.push(gojekMap.latLngToContainerPoint([ll[0], ll[1]]));
        });
      });
    });
    if (!allPx.length) return;

    const minX = Math.min(...allPx.map(p => p.x));
    const maxX = Math.max(...allPx.map(p => p.x));
    const minY = Math.min(...allPx.map(p => p.y));
    const maxY = Math.max(...allPx.map(p => p.y));
    const polyW = Math.max(40, maxX - minX);
    const polyH = Math.max(40, maxY - minY);

    const intensity = Math.pow(Math.sin(progress * Math.PI), 0.78);
    const sweepPos = -0.22 + progress * 1.44;
    const x1 = minX + (sweepPos - 0.24) * polyW;
    const x2 = minX + (sweepPos + 0.24) * polyW;
    const flareX = minX + sweepPos * polyW;

    ctx.save();
    ctx.beginPath();
    results.forEach(c => {
      getClusterPolygonsList(c).forEach(poly => {
        if (!poly || poly.length < 3) return;
        poly.forEach((ll, i) => {
          const pt = gojekMap.latLngToContainerPoint([ll[0], ll[1]]);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.closePath();
      });
    });
    ctx.clip();

    ctx.globalCompositeOperation = 'lighter';

    ctx.fillStyle = `rgba(239, 68, 68, ${0.18 * intensity})`;
    ctx.fillRect(minX, minY, polyW, polyH);

    const xrayGrad = ctx.createLinearGradient(x1, minY, x2, minY + polyH * 0.28);
    xrayGrad.addColorStop(0, 'rgba(220, 38, 38, 0)');
    xrayGrad.addColorStop(0.25, `rgba(239, 68, 68, ${0.52 * intensity})`);
    xrayGrad.addColorStop(0.45, `rgba(254, 202, 202, ${0.92 * intensity})`);
    xrayGrad.addColorStop(0.50, `rgba(255, 255, 255, ${1.0 * intensity})`);
    xrayGrad.addColorStop(0.55, `rgba(254, 202, 202, ${0.92 * intensity})`);
    xrayGrad.addColorStop(0.75, `rgba(220, 38, 38, ${0.52 * intensity})`);
    xrayGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');

    ctx.fillStyle = xrayGrad;
    ctx.fillRect(minX, minY, polyW, polyH);

    ctx.beginPath();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.98 * intensity})`;
    ctx.lineWidth = 3.2;
    ctx.moveTo(flareX + polyW * 0.05, minY);
    ctx.lineTo(flareX - polyW * 0.05, maxY);
    ctx.stroke();

    ctx.beginPath();
    ctx.strokeStyle = `rgba(248, 113, 113, ${0.92 * intensity})`;
    ctx.lineWidth = 7.5;
    ctx.moveTo(flareX + polyW * 0.05, minY);
    ctx.lineTo(flareX - polyW * 0.05, maxY);
    ctx.stroke();

    ctx.strokeStyle = `rgba(254, 202, 202, ${0.38 * intensity})`;
    ctx.lineWidth = 1.0;
    for (let y = minY; y <= maxY; y += 14) {
      ctx.beginPath();
      ctx.moveTo(Math.max(minX, flareX - polyW * 0.24), y);
      ctx.lineTo(Math.min(maxX, flareX + polyW * 0.24), y);
      ctx.stroke();
    }

    ctx.restore();
  }

  function isClusterIndexVisibleInRenderMode(idx) {
    if (aiPolygonRenderMode === 'all') return true;
    if (aiPolygonRenderMode === 'built_up_to') return idx <= aiBuiltMaxIndex;
    return true;
  }

  function startAiPolygonDnaAnimation() {
    if (aiDnaAnimRafId) cancelAnimationFrame(aiDnaAnimRafId);
    ensureAiDnaCanvasLayer();
    let dnaPhase = 0;

    const renderDnaFrame = () => {
      const aiSt = window.__aiClusterState;
      if (!aiSt || !aiSt.previewOnMap || !aiSt.results || aiSt.results.length === 0 || !aiDnaCanvasLayer || !aiDnaCanvasLayer._canvas || !gojekMap) {
        if (aiDnaCanvasLayer && aiDnaCanvasLayer._canvas) {
          const c = aiDnaCanvasLayer._canvas;
          c.getContext('2d').clearRect(0, 0, c.width, c.height);
        }
        aiDnaAnimRafId = null;
        return;
      }

      const canvas = aiDnaCanvasLayer._canvas;
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      dnaPhase += 0.055;

      if (aiElectricFlashProgress > 0 && aiElectricFlashProgress < 1) {
        drawShortElectricBlastOverlay(ctx, w, h, aiSt.results, aiElectricFlashProgress);
      }

      if (aiBuildStageRatio > 0) {
        const stageRatio = Math.max(0.03, Math.min(1.0, aiBuildStageRatio));

        aiSt.results.forEach((c, idx) => {
          if (!isClusterIndexVisibleInRenderMode(idx)) return;

          const parts = getClusterPolygonsList(c);
          if (!parts.length) return;

          const isLaserTarget = aiLaserBeamState && aiLaserBeamState.targetIdx === idx;
          const localScale = isLaserTarget
            ? Math.min(1.0, 0.20 + 0.80 * aiLaserBeamState.progress)
            : stageRatio;

          const allPts = [];
          ctx.save();
          ctx.beginPath();
          parts.forEach(rawPoly => {
            if (!rawPoly || rawPoly.length < 3) return;
            const poly = scalePolygonFromCenter(rawPoly, c.centerLat, c.centerLng, localScale);
            poly.forEach((ll, i) => {
              const p = gojekMap.latLngToContainerPoint([ll[0], ll[1]]);
              allPts.push(p);
              if (i === 0) ctx.moveTo(p.x, p.y);
              else ctx.lineTo(p.x, p.y);
            });
            ctx.closePath();
          });

          if (!allPts.length) {
            ctx.restore();
            return;
          }

          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
          allPts.forEach(p => {
            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.y > maxY) maxY = p.y;
          });

          if (maxX < 0 || minX > w || maxY < 0 || minY > h) {
            ctx.restore();
            return;
          }

          const boxW = Math.max(12, maxX - minX);
          const boxH = Math.max(12, maxY - minY);

          ctx.clip();

          ctx.fillStyle = c.color;
          ctx.globalAlpha = isLaserTarget ? 0.22 : 0.08;
          ctx.fillRect(minX, minY, boxW, boxH);

          const rowSpacing = Math.max(20, Math.min(34, boxH / 4));
          const rowCount = Math.max(2, Math.ceil(boxH / rowSpacing) + 1);
          const amp = rowSpacing * 0.42;
          const freq = (Math.PI * 2.4) / Math.max(68, boxW * 0.55);

          for (let r = 0; r < rowCount; r++) {
            const rowCenterY = minY + (r + 0.35) * rowSpacing;
            const rowPhase = dnaPhase + idx * 0.8 + r * 0.65;

            ctx.beginPath();
            ctx.strokeStyle = c.color;
            ctx.lineWidth = isLaserTarget ? 2.1 : 1.4;
            ctx.globalAlpha = isLaserTarget ? 0.88 : 0.58;
            for (let x = minX; x <= maxX; x += 5) {
              const y1 = rowCenterY + Math.sin((x - minX) * freq + rowPhase) * amp;
              if (x === minX) ctx.moveTo(x, y1);
              else ctx.lineTo(x, y1);
            }
            ctx.stroke();

            ctx.beginPath();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = isLaserTarget ? 1.5 : 1.0;
            ctx.globalAlpha = isLaserTarget ? 0.72 : 0.44;
            for (let x = minX; x <= maxX; x += 5) {
              const y2 = rowCenterY + Math.sin((x - minX) * freq + rowPhase + Math.PI) * amp;
              if (x === minX) ctx.moveTo(x, y2);
              else ctx.lineTo(x, y2);
            }
            ctx.stroke();

            const stepX = Math.max(14, Math.round(boxW / 10));
            for (let x = minX + stepX * 0.5; x < maxX; x += stepX) {
              const y1 = rowCenterY + Math.sin((x - minX) * freq + rowPhase) * amp;
              const y2 = rowCenterY + Math.sin((x - minX) * freq + rowPhase + Math.PI) * amp;

              ctx.beginPath();
              ctx.strokeStyle = c.color;
              ctx.lineWidth = 0.9;
              ctx.globalAlpha = isLaserTarget ? 0.52 : 0.30;
              ctx.moveTo(x, y1);
              ctx.lineTo(x, y2);
              ctx.stroke();

              ctx.beginPath();
              ctx.fillStyle = '#ffffff';
              ctx.globalAlpha = isLaserTarget ? 0.90 : 0.52;
              ctx.arc(x, y1, isLaserTarget ? 1.9 : 1.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          ctx.restore();
        });
      }

      if (aiLaserBeamState) {
        drawDigitalPrinterLaserOverlay(ctx, aiSt.results, aiLaserBeamState);
      }

      if (aiRedXrayProgress > 0 && aiRedXrayProgress < 1) {
        drawRedXrayScannerOverlay(ctx, aiSt.results, aiRedXrayProgress);
      }

      aiDnaAnimRafId = requestAnimationFrame(renderDnaFrame);
    };

    aiDnaAnimRafId = requestAnimationFrame(renderDnaFrame);
  }

  function getAllClustersBounds() {
    const aiSt = window.__aiClusterState;
    if (!aiSt || !aiSt.results || aiSt.results.length === 0) return null;
    const allPts = [];
    aiSt.results.forEach(c => {
      const parts = getClusterPolygonsList(c);
      if (parts.length > 0) {
        parts.forEach(p => p.forEach(ll => {
          if (Array.isArray(ll) && isFinite(ll[0]) && isFinite(ll[1])) {
            allPts.push([ll[0], ll[1]]);
          }
        }));
      } else {
        c.outlets.forEach(o => allPts.push([Number(o.lat), Number(o.lng)]));
      }
    });
    if (!allPts.length) return null;
    const b = L.latLngBounds(allPts);
    return b.isValid() ? b : null;
  }

  window.fitAllAiClustersExtent = function(durationSec = 0.65, zoomOffset = 0, panOffsetPx = null) {
    if (!gojekMap) return;
    const fullBounds = getAllClustersBounds();
    if (!fullBounds) return;

    const panelEl = document.getElementById('qgisLayerStylingPanel');
    const panelW = (panelEl && !panelEl.classList.contains('hidden')) ? panelEl.getBoundingClientRect().width : 0;

    const prevSnap = gojekMap.options.zoomSnap;
    gojekMap.options.zoomSnap = 0.25;

    const baseZoom = gojekMap.getBoundsZoom(fullBounds, false, L.point(panelW + 32, 38));
    const targetZoom = Math.max(4, Math.min(16.5, baseZoom + zoomOffset));
    const center = fullBounds.getCenter();

    const extraX = panOffsetPx ? panOffsetPx.x : 0;
    const extraY = panOffsetPx ? panOffsetPx.y : 0;
    const centerPx = gojekMap.project(center, targetZoom);
    const shiftedCenter = gojekMap.unproject(
      L.point(centerPx.x + panelW * 0.45 + extraX, centerPx.y + extraY),
      targetZoom
    );

    gojekMap.flyTo(shiftedCenter, targetZoom, {
      duration: durationSec,
      easeLinearity: 0.32
    });

    setTimeout(() => {
      if (gojekMap) gojekMap.options.zoomSnap = prevSnap || 1;
    }, Math.round(durationSec * 1000) + 120);
  };

  function onUserInterruptCameraTour(e) {
    if (!aiCameraTourActive) return;
    if (e && e.type === 'mousemove' && Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0) < 4) return;
    window.stopAiClusterCameraTour(true);
  }

  window.stopAiClusterCameraTour = function(silent = false) {
    aiCameraTourActive = false;
    aiPolygonRenderMode = 'all';
    aiLaserBeamState = null;
    if (aiCameraTourTimer) {
      clearTimeout(aiCameraTourTimer);
      aiCameraTourTimer = null;
    }
    window.removeEventListener('mousemove', onUserInterruptCameraTour, true);
    window.removeEventListener('mousedown', onUserInterruptCameraTour, true);
    window.removeEventListener('touchstart', onUserInterruptCameraTour, true);
    window.removeEventListener('wheel', onUserInterruptCameraTour, true);
    window.removeEventListener('keydown', onUserInterruptCameraTour, true);

    if (window.__activeAiClusterMode && window.__aiClusterState?.previewOnMap) {
      renderAiClustersOnMap();
    }

    if (!silent && typeof showToast === 'function') {
      showToast('Koreografi 4D printing dihentikan.', 'info');
    }
    if (typeof window.renderQgisStyleTabBody === 'function' && window.qgisLayerStyle?.activeTab === 'aicluster') {
      window.renderQgisStyleTabBody();
    }
  };

  function runFinaleRedXrayWithWhoosh() {
    aiCameraTourActive = false;
    aiPolygonRenderMode = 'all';
    aiLaserBeamState = null;
    aiBuildStageRatio = 1.0;
    renderAiClustersOnMap();

    window.removeEventListener('mousemove', onUserInterruptCameraTour, true);
    window.removeEventListener('mousedown', onUserInterruptCameraTour, true);
    window.removeEventListener('touchstart', onUserInterruptCameraTour, true);
    window.removeEventListener('wheel', onUserInterruptCameraTour, true);
    window.removeEventListener('keydown', onUserInterruptCameraTour, true);

    if (typeof window.renderQgisStyleTabBody === 'function' && window.qgisLayerStyle?.activeTab === 'aicluster') {
      window.renderQgisStyleTabBody();
    }

    if (aiFinaleXrayRafId) {
      cancelAnimationFrame(aiFinaleXrayRafId);
      aiFinaleXrayRafId = null;
    }

    const whooshEl = getWhooshCinematicAudioElement();
    const fallbackMs = 1500;
    let lockedDurationMs = (whooshEl && isFinite(whooshEl.duration) && whooshEl.duration > 0.25)
      ? whooshEl.duration * 1000
      : fallbackMs;

    let audioStartedAt = performance.now();
    let zoomPulseScheduled = false;

    const triggerUnifiedCameraMotion = (totalMs) => {
      if (zoomPulseScheduled) return;
      zoomPulseScheduled = true;
      const outSec = Math.max(0.32, (totalMs * 0.42) / 1000);
      const settleSec = Math.max(0.45, (totalMs * 0.55) / 1000);
      window.fitAllAiClustersExtent(outSec, -0.22, { x: 0, y: -4 });
      setTimeout(() => {
        if (!window.__activeAiClusterMode) return;
        window.fitAllAiClustersExtent(settleSec, 0, { x: 0, y: 0 });
      }, Math.round(totalMs * 0.42));
    };

    const beginUnifiedFinaleLoop = () => {
      audioStartedAt = performance.now();
      if (whooshEl && isFinite(whooshEl.duration) && whooshEl.duration > 0.25) {
        lockedDurationMs = whooshEl.duration * 1000;
      }
      triggerUnifiedCameraMotion(lockedDurationMs);

      const stepUnifiedFinale = (now) => {
        if (!window.__activeAiClusterMode) {
          aiRedXrayProgress = 0;
          aiFinaleXrayRafId = null;
          return;
        }

        if (whooshEl && isFinite(whooshEl.duration) && whooshEl.duration > 0.25) {
          lockedDurationMs = whooshEl.duration * 1000;
        }

        let rawP = 0;
        if (whooshEl && !aiBioAudio.muted && whooshEl.dataset.failedAll !== '1' && !whooshEl.paused && whooshEl.duration > 0.2) {
          rawP = whooshEl.currentTime / whooshEl.duration;
        } else {
          rawP = (now - audioStartedAt) / lockedDurationMs;
        }

        if (rawP < 1.0 && !(whooshEl && whooshEl.ended)) {
          const easedP = rawP < 0.5
            ? 4 * rawP * rawP * rawP
            : 1 - Math.pow(-2 * rawP + 2, 3) / 2;
          aiRedXrayProgress = Math.max(0.01, Math.min(0.99, easedP));
          aiFinaleXrayRafId = requestAnimationFrame(stepUnifiedFinale);
        } else {
          aiRedXrayProgress = 0;
          aiFinaleXrayRafId = null;
        }
      };

      aiFinaleXrayRafId = requestAnimationFrame(stepUnifiedFinale);
    };

    if (aiBioAudio.muted || (whooshEl && whooshEl.dataset.failedAll === '1')) {
      playWhooshSynthFallback(lockedDurationMs / 1000);
      beginUnifiedFinaleLoop();
      return;
    }

    try {
      whooshEl.volume = 1.0;
      whooshEl.currentTime = 0;

      const onActualPlay = () => {
        whooshEl.removeEventListener('playing', onActualPlay);
        audioStartedAt = performance.now();
        if (isFinite(whooshEl.duration) && whooshEl.duration > 0.25) {
          lockedDurationMs = whooshEl.duration * 1000;
        }
      };
      whooshEl.addEventListener('playing', onActualPlay);

      beginUnifiedFinaleLoop();

      const playPromise = whooshEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          whooshEl.removeEventListener('playing', onActualPlay);
          playWhooshSynthFallback(fallbackMs / 1000);
        });
      }
    } catch (_) {
      playWhooshSynthFallback(fallbackMs / 1000);
      beginUnifiedFinaleLoop();
    }
  }

  window.startAiClusterCameraTour = function() {
    const aiSt = window.__aiClusterState;
    if (!aiSt || !aiSt.results || aiSt.results.length === 0 || !gojekMap) return;

    window.stopAiClusterCameraTour(true);
    if (!aiSt.previewOnMap) {
      window.toggleAiClusterMapPreview(true);
    }

    aiCameraTourActive = true;
    aiCameraTourIndex = 0;
    aiPolygonRenderMode = 'built_up_to';
    aiBuiltMaxIndex = -1;
    renderAiClustersOnMap();

    setTimeout(() => {
      if (!aiCameraTourActive) return;
      window.addEventListener('mousemove', onUserInterruptCameraTour, true);
      window.addEventListener('mousedown', onUserInterruptCameraTour, true);
      window.addEventListener('touchstart', onUserInterruptCameraTour, true);
      window.addEventListener('wheel', onUserInterruptCameraTour, true);
      window.addEventListener('keydown', onUserInterruptCameraTour, true);
    }, 300);

    const list = aiSt.results;
    const stepIntervalMs = Math.max(300, Math.min(480, Math.round(3500 / Math.max(1, list.length))));

    const printNextPolygonLaser = () => {
      if (!aiCameraTourActive || !window.__aiClusterState?.results?.length || !gojekMap) return;

      if (aiCameraTourIndex >= list.length) {
        runFinaleRedXrayWithWhoosh();
        return;
      }

      const idx = aiCameraTourIndex;
      aiBuiltMaxIndex = idx;
      renderAiClustersOnMap();
      playDigitalLaserPrinterSound(idx, stepIntervalMs);

      const angle = (idx / Math.max(1, list.length)) * Math.PI * 2;
      const driftX = Math.round(Math.cos(angle) * 8);
      const driftY = Math.round(Math.sin(angle) * 6);
      const zBreath = (idx % 2 === 0) ? -0.14 : 0.0;
      window.fitAllAiClustersExtent(stepIntervalMs / 920, zBreath, { x: driftX, y: driftY });

      const laserStart = performance.now();
      const stepLaserPrint = (now) => {
        if (!aiCameraTourActive) {
          aiLaserBeamState = null;
          return;
        }
        const rawP = Math.min(1.0, (now - laserStart) / stepIntervalMs);
        const smoothP = 1 - Math.pow(1 - rawP, 3);
        if (rawP < 1.0) {
          aiLaserBeamState = { targetIdx: idx, progress: smoothP };
          requestAnimationFrame(stepLaserPrint);
        } else {
          aiLaserBeamState = null;
        }
      };
      requestAnimationFrame(stepLaserPrint);

      aiCameraTourIndex++;
      aiCameraTourTimer = setTimeout(printNextPolygonLaser, stepIntervalMs);
    };

    printNextPolygonLaser();
  };

  function renderAiClustersOnMap() {
    if (typeof gojekMap === 'undefined' || !gojekMap) return;
    if (!aiClusterOverlayLayer || !gojekMap.hasLayer(aiClusterOverlayLayer)) {
      aiClusterOverlayLayer = L.layerGroup().addTo(gojekMap);
    }
    aiClusterOverlayLayer.clearLayers();

    if (!window.__aiZoomHooked) {
      window.__aiZoomHooked = true;
      gojekMap.on('zoomend', () => {
        if (window.__activeAiClusterMode && window.__aiClusterState?.previewOnMap) {
          renderAiClustersOnMap();
        }
      });
    }

    const aiSt = window.__aiClusterState;
    if (!aiSt || !aiSt.previewOnMap || aiBuildStageRatio <= 0) return;

    const results = aiSt.results || [];
    const stageRatio = Math.max(0.03, Math.min(1.0, aiBuildStageRatio));
    const stagePct = Math.round(stageRatio * 100);

    results.forEach((c, idx) => {
      if (!isClusterIndexVisibleInRenderMode(idx)) return;

      const parts = getClusterPolygonsList(c);
      const allScreenPts = [];

      parts.forEach(basePoly => {
        if (!Array.isArray(basePoly) || basePoly.length < 3) return;
        const cleanPoly = basePoly.filter(ll => Array.isArray(ll) && isFinite(ll[0]) && isFinite(ll[1]));
        if (cleanPoly.length < 3) return;

        const poly = scalePolygonFromCenter(cleanPoly, c.centerLat, c.centerLng, stageRatio);

        try {
          L.polygon(poly, {
            color: c.color,
            weight: (aiPolygonRenderMode === 'built_up_to' && idx === aiBuiltMaxIndex) ? 2.8 : (stagePct < 100 ? 1.8 : 2.2),
            dashArray: stagePct < 100 ? '4, 4' : (c.zoneKind === 'BOAT_ISLAND' ? '6, 3' : null),
            opacity: 0.95,
            fillColor: c.color,
            fillOpacity: (aiPolygonRenderMode === 'built_up_to' && idx === aiBuiltMaxIndex) ? 0.14 : 0.08,
            lineJoin: 'round',
            interactive: false
          }).addTo(aiClusterOverlayLayer);

          poly.forEach(ll => allScreenPts.push(gojekMap.latLngToContainerPoint([ll[0], ll[1]])));
        } catch (err) {
          console.warn('Polygon render skip:', err);
        }
      });

      let polyScreenW = 96;
      let polyScreenH = 44;
      if (allScreenPts.length >= 3) {
        const xs = allScreenPts.map(p => p.x);
        const ys = allScreenPts.map(p => p.y);
        polyScreenW = Math.max(28, Math.max(...xs) - Math.min(...xs));
        polyScreenH = Math.max(18, Math.max(...ys) - Math.min(...ys));
      }

      if (!isFinite(c.centerLat) || !isFinite(c.centerLng)) return;

      const maxLabelW = Math.max(48, Math.min(132, Math.floor(polyScreenW * 0.75)));
      const scaleRatio = Math.max(0.58, Math.min(1.0, maxLabelW / 120));
      const fontSizePx = (8.5 * scaleRatio).toFixed(1);
      const padV = Math.max(0.8, 1.5 * scaleRatio).toFixed(1);
      const padH = Math.max(4, 6 * scaleRatio).toFixed(1);

      const zoneIcon = c.zoneKind === 'BOAT_ISLAND' ? '⛴️ ' : (c.zoneKind === 'RIVER' ? '🌊 ' : '');
      const labelText = stagePct < 100
        ? `#${c.clusterNo} ${stagePct}%`
        : `${zoneIcon}#${c.clusterNo} ${c.tagName} (${c.count})`;

      const tagIcon = L.divIcon({
        className: 'ai-cluster-tag-badge',
        iconSize: [maxLabelW, 20],
        iconAnchor: [Math.round(maxLabelW / 2), 10],
        html: `<div style="width:${maxLabelW}px;margin:0 auto;background:rgba(15,23,42,0.78);color:#ffffff;border:1.4px solid ${c.color};border-radius:999px;padding:${padV}px ${padH}px;font-size:${fontSizePx}px;font-weight:800;text-align:center;line-height:1.15;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,0.45);pointer-events:none;">
          ${labelText}
        </div>`
      });
      L.marker([c.centerLat, c.centerLng], { icon: tagIcon, interactive: false, zIndexOffset: 960 }).addTo(aiClusterOverlayLayer);
    });
  }

  window.updateAiClusterColor = function(idx, newColor) {
    const res = window.__aiClusterState?.results;
    if (!res || !res[idx]) return;
    res[idx].color = newColor;
    if (window.__aiClusterState.previewOnMap) renderAiClustersOnMap();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
  };

  window.focusAiClusterOnMap = function(idx) {
    window.stopAiClusterCameraTour(true);
    const c = window.__aiClusterState?.results?.[idx];
    if (!c || !gojekMap || !c.outlets.length) return;
    if (!window.__aiClusterState.previewOnMap) {
      window.toggleAiClusterMapPreview(true);
      window.renderQgisStyleTabBody();
    }
    const panelEl = document.getElementById('qgisLayerStylingPanel');
    const panelW = (panelEl && !panelEl.classList.contains('hidden')) ? panelEl.getBoundingClientRect().width : 0;
    const parts = getClusterPolygonsList(c);
    const polyPts = parts.length > 0
      ? parts.flat().filter(ll => Array.isArray(ll) && isFinite(ll[0]) && isFinite(ll[1]))
      : c.outlets.map(o => [Number(o.lat), Number(o.lng)]);
    const bounds = L.latLngBounds(polyPts);
    if (bounds.isValid()) {
      gojekMap.flyToBounds(bounds, {
        paddingTopLeft: [36, 44],
        paddingBottomRight: [panelW + 36, 36],
        maxZoom: 16,
        duration: 0.70
      });
    }
  };

  window.onAiClusterFilterChanged = function() {
    window.stopAiClusterCameraTour(true);
    stopAiSequenceTimeline();
    window.__activeAiClusterMode = false;
    if (window.__aiClusterState) {
      window.__aiClusterState.results = [];
    }
    if (aiClusterOverlayLayer) aiClusterOverlayLayer.clearLayers();
    (state.outlets || []).forEach(o => {
      delete o.__aiClusterTag;
      delete o.__aiClusterSeq;
      delete o.__aiVisitOrder;
    });
    window.renderQgisStyleTabBody();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);

    const aiSt = window.__aiClusterState;
    if (aiSt && (aiSt.filterVal || aiSt.categoryVal) && typeof gojekMap !== 'undefined' && gojekMap) {
      const visiblePts = (state.outlets || [])
        .filter(o => o.lat !== null && o.lng !== null && !isNaN(o.lat) && !isNaN(o.lng) && window.isQgisCategoryVisible(o))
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

  window.clearAiClusterOverlay = function(silent = false) {
    window.stopAiClusterCameraTour(true);
    stopAiSequenceTimeline();
    aiPolygonRenderMode = 'all';
    aiBuiltMaxIndex = -1;
    aiBuildStageRatio = 1.0;
    window.__activeAiClusterMode = false;
    if (window.__aiClusterState) {
      window.__aiClusterState.filterCol = '';
      window.__aiClusterState.filterVal = '';
      window.__aiClusterState.categoryCol = '';
      window.__aiClusterState.categoryVal = '';
      window.__aiClusterState.splitIndex = '';
      window.__aiClusterState.tagPrefix = '';
      window.__aiClusterState.results = [];
      window.__aiClusterState.previewOnMap = true;
    }
    if (aiClusterOverlayLayer) aiClusterOverlayLayer.clearLayers();
    (state.outlets || []).forEach(o => {
      delete o.__aiClusterTag;
      delete o.__aiClusterSeq;
      delete o.__aiVisitOrder;
    });
    if (!silent) {
      window.renderQgisStyleTabBody();
    }
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
  };

  window.applyAiClustersToDatabase = async function() {
    window.stopAiClusterCameraTour(true);
    stopAiSequenceTimeline();
    const aiSt = window.__aiClusterState;
    if (!aiSt || !aiSt.results.length) return;

    const targetCol = aiSt.targetSaveCol || 'REG';
    const headers = getInquiryHeaders();
    const cIdx = getInquiryColIdx(headers, targetCol);
    const colUpper = targetCol.trim().toUpperCase();

    window.spatialSelectedIds.clear();
    aiSt.results.forEach(c => {
      c.outlets.forEach(o => {
        const idStr = String(o.id);
        window.spatialSelectedIds.add(idStr);
        window.spatialDirtyOutletIds.add(idStr);

        if (!Array.isArray(o.rawRow)) {
          o.rawRow = headers.map((h, i) => getInquiryCellValue(o, h, i));
        }
        if (o.rawRow.length >= 81 && cIdx >= 0) o.rawRow[cIdx] = c.tagName;
        else if (cIdx - 1 >= 0) o.rawRow[cIdx - 1] = c.tagName;

        if (colUpper === 'REG' || colUpper === 'REGION') o.reg = c.tagName;
        else if (colUpper === 'WH') o.wh = c.tagName;
        else if (colUpper === 'AMO') o.amo = c.tagName;
        else if (colUpper === 'CH' || colUpper === 'CHANNEL' || colUpper === 'CAT CH') { o.channel = c.tagName; o.category = c.tagName; }
      });
    });

    await window.saveBulkAttributeChangesToServer();
    window.clearAiClusterOverlay();
  };

  // =========================================================================
  // AUTO-RESET SPATIAL BLOCK SAAT PINDAH MENU, KLIK LUAR PANEL, SAVE, UPDATE & REFRESH
  // =========================================================================
  function isLiveMapTabActive() {
    const mapTab = document.getElementById('tab-utama');
    return Boolean(mapTab && !mapTab.classList.contains('hidden'));
  }

  function hideLayerStylingPanelOnly() {
    const panel = document.getElementById('qgisLayerStylingPanel');
    if (panel) {
      panel.classList.add('hidden');
      panel.classList.remove('flex');
    }
  }

  function resetSpatialBlockAndHidePanel() {
    if (window.spatialSelectedIds.size > 0 || activeSpatialMode !== null || tempDrawPoints.length > 0) {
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

  const mapTabObserverTarget = document.getElementById('tab-utama');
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
    if (activeSpatialMode !== null || isFreehandDrawing) return;

    const attrModal = document.getElementById('spatialAttrModal');
    if (attrModal && !attrModal.classList.contains('hidden')) return;

    const clickedInsidePanel = Boolean(e.target.closest('#qgisLayerStylingPanel'));
    const clickedGisBtn = Boolean(e.target.closest('#gisMenuWrap'));
    const clickedToast = Boolean(e.target.closest('#toastBox'));

    if (!clickedInsidePanel && !clickedGisBtn && !clickedToast) {
      if (window.__activeAiClusterMode) return;

      const hasActiveBlock =
        window.spatialSelectedIds.size > 0 ||
        tempDrawPoints.length > 0 ||
        (spatialDrawLayer && spatialDrawLayer.getLayers().length > 0);

      if (hasActiveBlock) {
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

  const baseOpenStyleImpl = window.__spatialOpenStyleImpl;
  window.__spatialOpenStyleImpl = async function() {
    if (!isLiveMapTabActive()) return;
    const panel = document.getElementById('qgisLayerStylingPanel');
    if (panel && !panel.classList.contains('hidden')) {
      resetSpatialBlockAndHidePanel();
      return;
    }
    return baseOpenStyleImpl.apply(this, arguments);
  };
  window.openQgisLayerStylingPanel = window.__spatialOpenStyleImpl;
})();
