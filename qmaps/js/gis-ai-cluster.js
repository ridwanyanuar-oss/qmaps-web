(function() {
  if (window.__QMAPS_GIS_AI_CLUSTER_LOADED__) return;
  window.__QMAPS_GIS_AI_CLUSTER_LOADED__ = true;

  const core = () => window.__QGIS_CORE__ || {};
  const PALETTE = window.__QGIS_PALETTE__ || [
    '#22C55E', '#38BDF8', '#6366F1', '#EAB308', '#EC4899',
    '#F97316', '#14B8A6', '#A855F7', '#EF4444', '#84CC16'
  ];

  // Standar Index Ratio Target & Max Cap / Channel / SR
  const DEFAULT_CH_SR_RATIOS = {
    RT: 350,
    MO: 200,
    WS: 60
  };

  const DEFAULT_CH_SR_MAX_CAPS = {
    RT: 400,
    MO: 250,
    WS: 65
  };

  // Skor & Faktor Friksi Lapangan untuk Parameter kelurahan_ai_cluster.min.json
  const ATTR_SCORE_MAP = {
    'Very Attractive': 4,
    'Attractive': 3,
    'Potential': 2,
    'Less Potential': 1
  };

  const INFRA_SCORE_MAP = {
    'Good': 3,
    'Medium': 2,
    'Poor': 1
  };

  // Penalti waktu tempuh & usaha kunjungan berdasarkan kondisi infrastruktur & zona lapangan
  const INFRA_FRICTION_MAP = {
    'Good': 1.00,
    'Medium': 1.15,
    'Poor': 1.38
  };

  const ZONE_FRICTION_MAP = {
    'Urban': 1.00,
    'Rural': 1.12
  };

  function resolveChannelKey(chRaw) {
    const ch = String(chRaw || '').trim().toUpperCase();
    if (ch === 'MO' || ch.includes('MODERN')) return 'MO';
    if (ch === 'WS' || ch.includes('WHOLESALE') || ch.includes('GROSIR')) return 'WS';
    return 'RT';
  }

  function getChannelSrTarget(chRaw, customRatios) {
    const ratios = customRatios || DEFAULT_CH_SR_RATIOS;
    const key = resolveChannelKey(chRaw);
    return Number(ratios[key]) || DEFAULT_CH_SR_RATIOS[key];
  }

  function getChannelSrMaxCap(chRaw, customMaxCaps) {
    const caps = customMaxCaps || DEFAULT_CH_SR_MAX_CAPS;
    const key = resolveChannelKey(chRaw);
    return Number(caps[key]) || DEFAULT_CH_SR_MAX_CAPS[key];
  }

  function normalizeAdminName(str) {
    return String(str || '')
      .toUpperCase()
      .replace(/^(KABUPATEN|KAB\.|KOTA|KECAMATAN|KEC\.|KELURAHAN|KEL\.|DESA)\s+/g, '')
      .replace(/[^A-Z0-9]/g, '')
      .trim();
  }

  // =========================================================================
  // SHP / GEOJSON KELURAHAN + AI PARAMETER LOADER & SPATIAL INDEX (CACHED)
  // =========================================================================
  window.__qmapsKelurahanCache = window.__qmapsKelurahanCache || {
    loaded: false,
    loadingPromise: null,
    polygons: [],
    adminLookup: new Map(),
    sourceUrl: '',
    errorMsg: ''
  };

  async function ensureKelurahanGeoJsonLoaded() {
    const cache = window.__qmapsKelurahanCache;
    if (cache.loaded && cache.polygons.length > 0) return cache.polygons;
    if (cache.loadingPromise) return cache.loadingPromise;

    cache.loadingPromise = (async () => {
      // Prioritaskan dataset parameter AI Cluster terbaru, fallback ke kelurahan.geojson
      const urls = [
        'data/kelurahan_ai_cluster.min.json',
        './data/kelurahan_ai_cluster.min.json',
        '/qmaps/data/kelurahan_ai_cluster.min.json',
        'data/kelurahan_ai_cluster.min.geojson',
        './data/kelurahan_ai_cluster.min.geojson',
        'data/kelurahan.geojson',
        './data/kelurahan.geojson',
        '/qmaps/data/kelurahan.geojson'
      ];
      let geojson = null;
      let loadedFrom = '';

      for (const u of urls) {
        try {
          const resp = await fetch(u);
          if (resp.ok) {
            geojson = await resp.json();
            loadedFrom = u;
            break;
          }
        } catch (_) {}
      }

      if (!geojson || !Array.isArray(geojson.features)) {
        cache.errorMsg = 'Gagal memuat file GeoJSON kelurahan.';
        cache.loadingPromise = null;
        return [];
      }

      const parsedPolys = [];
      const adminLookup = new Map();
      let polyCounter = 0;

      geojson.features.forEach((feat, fIdx) => {
        const geom = feat && feat.geometry;
        if (!geom || !geom.coordinates) return;
        const props = feat.properties || {};

        // Dukungan penuh skema kelurahan_ai_cluster.min.json + kompatibilitas skema lama
        const cc = String(props.cc || props.ID_4 || props.KODE_DESA || '').trim();
        const provName = String(props.prov || props.WADMPR || props.NAME_1 || '').trim();
        const kabName = String(props.city || props.WADMKK || props.KABUPATEN || props.NAME_2 || '').trim();
        const kecName = String(props.dist || props.WADMKC || props.KECAMATAN || props.NAME_3 || '').trim();
        const kelName = String(
          props.subd || props.WADMKD || props.NAMOBJ || props.KELURAHAN || props.DESA || props.DESAKEL || props.NAME_4 || `KEL_${fIdx + 1}`
        ).trim();
        const mpSubd = String(props.mp_subd || kelName).trim();
        const matchType = String(props.m_type || 'exact').trim();

        // Atribut Klasifikasi & Infrastruktur
        const zone = String(props.zone || 'Rural').trim();
        const attr = String(props.attr || 'Potential').trim();
        const infra = String(props.infra || 'Medium').trim();

        // Atribut Demografi, Outlet & Volume
        const pop = Number(props.pop) || 0;
        const smkPop = Number(props.smk_pop) || 0;
        const univOut = Number(props.univ_out) || 0;
        const covPlan = Number(props.cov_plan) || 0;
        const outletGap = Math.max(0, +(univOut - covPlan).toFixed(2));
        const mppTot = Number(props.mpp_tot) || 0;
        const volBio = Number(props.vol_bio) || 0;
        const tier1 = Number(props.tier1) || 0;
        const tier2 = Number(props.tier2) || 0;

        // Pangsa Merek & Kompetitor
        const hms = Number(props.hms) || 0;
        const gg = Number(props.gg) || 0;
        const djarum = Number(props.djarum) || 0;
        const ktng = Number(props.ktng) || 0;
        const bat = Number(props.bat) || 0;
        const other = Number(props.other) || 0;

        // Segmen Produk
        const skmFf = Number(props.skm_ff) || 0;
        const skmHyb = Number(props.skm_hyb) || 0;
        const skt = Number(props.skt) || 0;
        const skmLtln = Number(props.skm_ltln) || 0;
        const spm = Number(props.spm) || 0;

        // Indikator Ekonomi, SES & Harga
        const ump = Number(props.ump) || 0;
        const pdrb = Number(props.pdrb) || 0;
        const sesUp = Number(props.ses_up) || 0;
        const sesMid = Number(props.ses_mid) || 0;
        const sesVul = Number(props.ses_vul) || 0;
        const sesPoor = Number(props.ses_poor) || 0;
        const prcPrem = Number(props.prc_prem) || 0;
        const prcMid = Number(props.prc_mid) || 0;
        const prcVfm = Number(props.prc_vfm) || 0;

        // Hitung parameter turunan realistis
        const smokerRate = pop > 0 ? +(smkPop / pop).toFixed(4) : 0;
        const covRatio = univOut > 0 ? +(covPlan / univOut).toFixed(4) : 0;
        const attrScore = ATTR_SCORE_MAP[attr] || 2;
        const infraScore = INFRA_SCORE_MAP[infra] || 2;
        const infraFriction = (INFRA_FRICTION_MAP[infra] || 1.0) * (ZONE_FRICTION_MAP[zone] || 1.0);

        const aiMeta = {
          cc, provName, kabName, kecName, kelName, mpSubd, matchType,
          zone, attr, infra,
          attrScore, infraScore, infraFriction,
          pop, smkPop, smokerRate,
          univOut, covPlan, outletGap, covRatio, mppTot,
          volBio, tier1, tier2,
          hms, gg, djarum, ktng, bat, other,
          skmFf, skmHyb, skt, skmLtln, spm,
          ump, pdrb, sesUp, sesMid, sesVul, sesPoor,
          prcPrem, prcMid, prcVfm
        };

        const rawPolys = geom.type === 'Polygon'
          ? [geom.coordinates[0]]
          : (geom.type === 'MultiPolygon' ? geom.coordinates.map(p => p[0]) : []);

        // Hitung total luas pendekatan untuk membagi bobot jika sebuah desa berbentuk MultiPolygon
        const partWeights = rawPolys.map(ring => {
          if (!Array.isArray(ring) || ring.length < 3) return 0;
          let minLa = Infinity, maxLa = -Infinity, minLn = Infinity, maxLn = -Infinity;
          ring.forEach(c => {
            if (!Array.isArray(c) || c.length < 2) return;
            const ln = Number(c[0]), la = Number(c[1]);
            if (la < minLa) minLa = la; if (la > maxLa) maxLa = la;
            if (ln < minLn) minLn = ln; if (ln > maxLn) maxLn = ln;
          });
          return Math.max(1e-9, (maxLa - minLa) * (maxLn - minLn));
        });
        const sumPartWeight = partWeights.reduce((s, v) => s + v, 0) || 1;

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
          const partShare = partWeights[partIdx] / sumPartWeight;

          const polyObj = {
            id: `SHP_${fIdx}_${partIdx}_${polyCounter}`,
            featureIdx: fIdx,
            partShare,
            kelName, kecName, kabName, provName, cc,
            aiMeta,
            ringLatLng,
            bbox: { minLat, maxLat, minLng, maxLng },
            centerLat: sumLat / ringLatLng.length,
            centerLng: sumLng / ringLatLng.length
          };
          parsedPolys.push(polyObj);

          // Daftarkan ke indeks lookup nama untuk pencocokan fallback jika GPS meleset dari poligon
          const normKec = normalizeAdminName(kecName);
          const normSubd = normalizeAdminName(kelName);
          const normMpSubd = normalizeAdminName(mpSubd);
          if (normSubd && !adminLookup.has(`${normKec}__${normSubd}`)) {
            adminLookup.set(`${normKec}__${normSubd}`, polyObj);
          }
          if (normMpSubd && !adminLookup.has(`${normKec}__${normMpSubd}`)) {
            adminLookup.set(`${normKec}__${normMpSubd}`, polyObj);
          }
        });
      });

      cache.polygons = parsedPolys;
      cache.adminLookup = adminLookup;
      cache.sourceUrl = loadedFrom;
      cache.loaded = parsedPolys.length > 0;
      cache.loadingPromise = null;
      return parsedPolys;
    })();

    return cache.loadingPromise;
  }

  function findShpPolygonForOutlet(outlet, shpPolygons) {
    if (outlet.__matchedShpChecked) return outlet.__matchedShpPoly || null;
    const lat = Number(outlet.lat);
    const lng = Number(outlet.lng);
    const insideFn = core().isPointInsidePolygon;

    let found = null;
    // 1. Exact Point-in-Polygon
    if (insideFn) {
      for (let i = 0; i < shpPolygons.length; i++) {
        const sp = shpPolygons[i];
        const b = sp.bbox;
        if (lat < b.minLat || lat > b.maxLat || lng < b.minLng || lng > b.maxLng) continue;
        if (insideFn(lat, lng, sp.ringLatLng)) {
          found = sp;
          break;
        }
      }
    }

    // 2. Fallback Admin Name Match (untuk titik GPS yang meleset tipis di tepi poligon .min.json)
    if (!found && window.__qmapsKelurahanCache?.adminLookup?.size > 0) {
      const { getInquiryHeaders, getInquiryColIdx, getInquiryCellValue } = core();
      if (getInquiryHeaders && getInquiryColIdx && getInquiryCellValue) {
        const headers = getInquiryHeaders();
        const kelIdx = getInquiryColIdx(headers, 'Kelurahan');
        const kecIdx = getInquiryColIdx(headers, 'Kecamatan');
        const rawKel = kelIdx >= 0 ? getInquiryCellValue(outlet, 'Kelurahan', kelIdx) : (outlet.kelurahan || '');
        const rawKec = kecIdx >= 0 ? getInquiryCellValue(outlet, 'Kecamatan', kecIdx) : (outlet.kecamatan || '');
        const nkKel = normalizeAdminName(rawKel);
        const nkKec = normalizeAdminName(rawKec);
        if (nkKel) {
          found = window.__qmapsKelurahanCache.adminLookup.get(`${nkKec}__${nkKel}`) || null;
        }
      }
    }

    // 3. Fallback Snap Bounding-Box Terdekat (maksimal ~350 meter untuk titik pinggir sungai/jalan)
    if (!found && shpPolygons.length > 0) {
      const snapDeg = 0.0032;
      let bestDistSq = snapDeg * snapDeg;
      for (let i = 0; i < shpPolygons.length; i++) {
        const sp = shpPolygons[i];
        const b = sp.bbox;
        if (lat < b.minLat - snapDeg || lat > b.maxLat + snapDeg || lng < b.minLng - snapDeg || lng > b.maxLng + snapDeg) continue;
        const dSq = Math.pow(lat - sp.centerLat, 2) + Math.pow(lng - sp.centerLng, 2);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          found = sp;
        }
      }
    }

    outlet.__matchedShpChecked = true;
    outlet.__matchedShpPoly = found;
    if (found && found.aiMeta) {
      outlet.__kelAiMeta = found.aiMeta;
    }
    return found;
  }

  // =========================================================================
  // GRAF KETETANGGAAN POLIGON SHP + 10-ANGLE SCANNING + COST MATRIX C_ij
  // =========================================================================
  function areShpPolygonsConnectedByLand(polyA, polyB, maxBridgeDeg = 0.0018) {
    const bA = polyA.bbox;
    const bB = polyB.bbox;
    if (
      bA.maxLat + maxBridgeDeg < bB.minLat ||
      bA.minLat - maxBridgeDeg > bB.maxLat ||
      bA.maxLng + maxBridgeDeg < bB.minLng ||
      bA.minLng - maxBridgeDeg > bB.maxLng
    ) {
      return false;
    }

    const rA = polyA.ringLatLng;
    const rB = polyB.ringLatLng;
    const stepA = Math.max(1, Math.floor(rA.length / 95));
    const stepB = Math.max(1, Math.floor(rB.length / 95));

    for (let i = 0; i < rA.length; i += stepA) {
      const latA = rA[i][0], lngA = rA[i][1];
      if (latA < bB.minLat - maxBridgeDeg || latA > bB.maxLat + maxBridgeDeg || lngA < bB.minLng - maxBridgeDeg || lngA > bB.maxLng + maxBridgeDeg) {
        continue;
      }
      for (let j = 0; j < rB.length; j += stepB) {
        if (Math.abs(latA - rB[j][0]) <= maxBridgeDeg && Math.abs(lngA - rB[j][1]) <= maxBridgeDeg) {
          return true;
        }
      }
    }
    return false;
  }

  function buildShpTopologyGraph(shpPolygons, regionBounds, allowedKabSet) {
    const pad = 0.04;
    const hasKabLock = allowedKabSet && allowedKabSet.size > 0;

    const localPolys = shpPolygons.filter(sp => {
      if (
        sp.bbox.maxLat < regionBounds.minLat - pad ||
        sp.bbox.minLat > regionBounds.maxLat + pad ||
        sp.bbox.maxLng < regionBounds.minLng - pad ||
        sp.bbox.minLng > regionBounds.maxLng + pad
      ) {
        return false;
      }
      if (hasKabLock && sp.kabName) {
        const normKab = normalizeAdminName(sp.kabName);
        if (normKab && !allowedKabSet.has(normKab)) return false;
      }
      return true;
    });

    const n = localPolys.length;
    const adjList = Array.from({ length: n }, () => []);
    const polyIdToLocalIdx = new Map();
    localPolys.forEach((p, idx) => polyIdToLocalIdx.set(p.id, idx));

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (areShpPolygonsConnectedByLand(localPolys[i], localPolys[j], 0.0018)) {
          adjList[i].push(j);
          adjList[j].push(i);
        }
      }
    }

    const visited = new Uint8Array(n);
    const polyToLandmass = new Map();
    let compId = 0;

    for (let i = 0; i < n; i++) {
      if (visited[i]) continue;
      visited[i] = 1;
      const queue = [i];
      const currentLandmass = `LANDMASS_${compId++}`;
      polyToLandmass.set(localPolys[i].id, currentLandmass);

      let head = 0;
      while (head < queue.length) {
        const currIdx = queue[head++];
        const neighbors = adjList[currIdx];
        for (let k = 0; k < neighbors.length; k++) {
          const nb = neighbors[k];
          if (!visited[nb]) {
            visited[nb] = 1;
            polyToLandmass.set(localPolys[nb].id, currentLandmass);
            queue.push(nb);
          }
        }
      }
    }

    return { localPolys, adjList, polyIdToLocalIdx, polyToLandmass };
  }

  function remainsContiguousWithoutNode(cid, removedNode, polyCluster, adjList, n) {
    const remaining = [];
    for (let i = 0; i < n; i++) {
      if (i !== removedNode && polyCluster[i] === cid) remaining.push(i);
    }
    if (remaining.length <= 1) return true;

    const vis = new Set([remaining[0]]);
    const q = [remaining[0]];
    let h = 0;
    while (h < q.length) {
      const u = q[h++];
      for (const nb of adjList[u]) {
        if (nb !== removedNode && polyCluster[nb] === cid && !vis.has(nb)) {
          vis.add(nb);
          q.push(nb);
        }
      }
    }
    return vis.size === remaining.length;
  }

  function remainsContiguousAfterSwap(cidA, outA, inB, cidB, outB, inA, polyCluster, adjList, n) {
    const checkCluster = (cid, outNode, inNode) => {
      const members = [];
      for (let i = 0; i < n; i++) {
        if (i === outNode) continue;
        if (i === inNode || polyCluster[i] === cid) members.push(i);
      }
      if (members.length <= 1) return true;
      const memberSet = new Set(members);
      const vis = new Set([members[0]]);
      const q = [members[0]];
      let h = 0;
      while (h < q.length) {
        const u = q[h++];
        for (const nb of adjList[u]) {
          if (memberSet.has(nb) && !vis.has(nb)) {
            vis.add(nb);
            q.push(nb);
          }
        }
      }
      return vis.size === members.length;
    };

    return checkCluster(cidA, outA, inB) && checkCluster(cidB, outB, inA);
  }

  const SCAN_ANGLES_10 = [
    { id: '180_N_S', label: '180° (Utara → Selatan)', type: 'LINEAR', deg: 180 },
    { id: '0_S_N', label: '0° (Selatan → Utara)', type: 'LINEAR', deg: 0 },
    { id: '270_E_W', label: '270° (Timur → Barat)', type: 'LINEAR', deg: 270 },
    { id: '90_W_E', label: '90° (Barat → Timur)', type: 'LINEAR', deg: 90 },
    { id: '135_NW_SE', label: '135° (Barat Laut → Tenggara)', type: 'LINEAR', deg: 135 },
    { id: '315_SE_NW', label: '315° (Tenggara → Barat Laut)', type: 'LINEAR', deg: 315 },
    { id: '225_NE_SW', label: '225° (Timur Laut → Barat Daya)', type: 'LINEAR', deg: 225 },
    { id: '45_SW_NE', label: '45° (Barat Daya → Timur Laut)', type: 'LINEAR', deg: 45 },
    { id: 'RADIAL_CW', label: 'Radial 0°–360° (Depot Sweep)', type: 'RADIAL_CW', deg: 360 },
    { id: 'OUTWARD_IN', label: 'Konsentris (Terluar → Depot)', type: 'OUTWARD_IN', deg: -1 }
  ];

  // Pembagian Teritori dengan 10-Angle Scanning + Matriks Biaya Jalan C_ij + Friksi Infrastruktur AI + 2-Opt Polish
  async function unifyAndBalanceClusterPolygons(atomicUnits, shpGraph, regionBounds, isolateWater, routeOpts) {
    if (!shpGraph || !shpGraph.localPolys.length) return null;
    const { localPolys, adjList, polyIdToLocalIdx, polyToLandmass } = shpGraph;
    const n = localPolys.length;
    const {
      sortOrder = 'AUTO_10_SCAN',
      maxRadiusKm = 18,
      detourBarrier = 2.8,
      useRealRoad = true,
      useAiInfraFriction = true,
      depotCoord = null
    } = routeOpts || {};

    const distKm = (lat1, lng1, lat2, lng2) => {
      const dLat = (lat2 - lat1) * 111.0;
      const dLng = (lng2 - lng1) * 111.0 * Math.cos(((lat1 + lat2) * 0.5 * Math.PI) / 180);
      return Math.hypot(dLat, dLng);
    };

    const basePolyCluster = new Int32Array(n).fill(-1);
    const polyHasOutlets = new Uint8Array(n);
    const polyLoad = new Float64Array(n);
    const polyMaxCapLoad = new Float64Array(n);
    const polyOutlets = new Float64Array(n);

    atomicUnits.forEach(u => {
      if (!u.shpPoly) return;
      const lIdx = polyIdToLocalIdx.get(u.shpPoly.id);
      if (lIdx !== undefined) {
        basePolyCluster[lIdx] = u.cluster;
        polyHasOutlets[lIdx] = 1;
        polyLoad[lIdx] += u.weight;
        polyMaxCapLoad[lIdx] += (u.maxCapLoad || 0);
        polyOutlets[lIdx] += u.members.length;
      }
    });

    // 1. Isi kelurahan kosong (0 outlet) hanya di dalam Kabupaten & area kerja yang sah
    const fillQueue = [];
    for (let i = 0; i < n; i++) {
      if (basePolyCluster[i] >= 0) fillQueue.push(i);
    }
    let qHead = 0;
    while (qHead < fillQueue.length) {
      const curr = fillQueue[qHead++];
      const cId = basePolyCluster[curr];
      const currLm = polyToLandmass.get(localPolys[curr].id);

      for (const nb of adjList[curr]) {
        if (basePolyCluster[nb] >= 0) continue;
        const nbPoly = localPolys[nb];
        if (
          nbPoly.centerLat < regionBounds.minLat - 0.02 ||
          nbPoly.centerLat > regionBounds.maxLat + 0.02 ||
          nbPoly.centerLng < regionBounds.minLng - 0.02 ||
          nbPoly.centerLng > regionBounds.maxLng + 0.02
        ) {
          continue;
        }
        if (isolateWater && polyToLandmass.get(nbPoly.id) !== currLm) continue;
        basePolyCluster[nb] = cId;
        fillQueue.push(nb);
      }
    }

    const activePolySet = new Set();
    for (let i = 0; i < n; i++) {
      if (basePolyCluster[i] >= 0) activePolySet.add(i);
    }

    // 2. Bangun Matriks Faktor Biaya Jalan Efektif (C_ij) per Node via OSRM + Friksi Infrastruktur AI
    const nodeDetourMultiplier = new Float64Array(n).fill(1.0);
    for (let i = 0; i < n; i++) {
      const aiFriction = (useAiInfraFriction && localPolys[i].aiMeta)
        ? (localPolys[i].aiMeta.infraFriction || 1.0)
        : 1.0;
      nodeDetourMultiplier[i] = aiFriction;
    }

    if (useRealRoad) {
      const activeList = Array.from(activePolySet).filter(i => polyLoad[i] > 0);
      if (activeList.length >= 2) {
        const depotLat = depotCoord ? depotCoord.lat : (activeList.reduce((s, i) => s + localPolys[i].centerLat, 0) / activeList.length);
        const depotLng = depotCoord ? depotCoord.lng : (activeList.reduce((s, i) => s + localPolys[i].centerLng, 0) / activeList.length);

        const step = Math.max(1, Math.floor(activeList.length / 42));
        const sampledNodes = [];
        for (let idx = 0; idx < activeList.length && sampledNodes.length < 43; idx += step) {
          sampledNodes.push(activeList[idx]);
        }

        const matrixCoords = [
          { lat: depotLat, lng: depotLng },
          ...sampledNodes.map(nodeIdx => ({ lat: localPolys[nodeIdx].centerLat, lng: localPolys[nodeIdx].centerLng }))
        ];
        const roadMatrix = await fetchOsrmRoadMatrix(matrixCoords);
        if (roadMatrix && Array.isArray(roadMatrix[0])) {
          sampledNodes.forEach((nodeIdx, sIdx) => {
            const roadMeters = roadMatrix[0][sIdx + 1];
            const straightKm = distKm(depotLat, depotLng, localPolys[nodeIdx].centerLat, localPolys[nodeIdx].centerLng);
            if (typeof roadMeters === 'number' && roadMeters > 0 && straightKm > 0.35) {
              const roadKm = roadMeters / 1000;
              const ratio = roadKm / straightKm;
              const osrmPenalty = Math.min(3.5, Math.max(1.0, ratio > detourBarrier ? ratio * 1.35 : ratio));
              nodeDetourMultiplier[nodeIdx] = Math.min(4.2, nodeDetourMultiplier[nodeIdx] * osrmPenalty);
            }
          });
        }
      }
    }

    const enforceContiguityOnArray = (arr) => {
      for (let pass = 0; pass < 6; pass++) {
        let mergedAny = false;
        const clusterIds = new Set();
        for (let i = 0; i < n; i++) if (arr[i] >= 0) clusterIds.add(arr[i]);

        for (const cid of clusterIds) {
          const members = [];
          for (let i = 0; i < n; i++) if (arr[i] === cid) members.push(i);
          if (members.length <= 1) continue;

          const vis = new Set();
          const components = [];
          for (const startNode of members) {
            if (vis.has(startNode)) continue;
            const comp = [startNode];
            vis.add(startNode);
            let h = 0;
            while (h < comp.length) {
              const u = comp[h++];
              for (const nb of adjList[u]) {
                if (arr[nb] === cid && !vis.has(nb)) {
                  vis.add(nb);
                  comp.push(nb);
                }
              }
            }
            const score = comp.reduce((s, idx) => s + (polyHasOutlets[idx] ? (100 + polyOutlets[idx]) : 1), 0);
            components.push({ comp, score });
          }

          if (components.length > 1) {
            components.sort((a, b) => b.score - a.score);
            for (let cIdx = 1; cIdx < components.length; cIdx++) {
              const detached = components[cIdx].comp;
              const neighborVotes = new Map();
              detached.forEach(u => {
                adjList[u].forEach(nb => {
                  const nbCid = arr[nb];
                  if (nbCid >= 0 && nbCid !== cid) {
                    neighborVotes.set(nbCid, (neighborVotes.get(nbCid) || 0) + 1);
                  }
                });
              });
              if (neighborVotes.size > 0) {
                let bestTargetCid = -1, maxVotes = -1;
                for (const [tCid, votes] of neighborVotes.entries()) {
                  if (votes > maxVotes) { maxVotes = votes; bestTargetCid = tCid; }
                }
                if (bestTargetCid >= 0) {
                  detached.forEach(u => { arr[u] = bestTargetCid; });
                  mergedAny = true;
                }
              }
            }
          }
        }
        if (!mergedAny) break;
      }
    };

    const landmassClustersMap = new Map();
    for (let i = 0; i < n; i++) {
      const cid = basePolyCluster[i];
      if (cid < 0) continue;
      const lm = polyToLandmass.get(localPolys[i].id) || 'LM_0';
      if (!landmassClustersMap.has(lm)) landmassClustersMap.set(lm, new Set());
      landmassClustersMap.get(lm).add(cid);
    }

    const finalPolyCluster = new Int32Array(basePolyCluster);
    let winningAngleLabel = '180° (Utara → Selatan)';

    // 3. Jalankan Turnamen 10 Sudut Sapuan Otomatis pada setiap Daratan / Pulau
    for (const [lmId, cidSet] of landmassClustersMap.entries()) {
      const cids = Array.from(cidSet).sort((a, b) => a - b);
      if (cids.length < 2) continue;

      const lmNodes = [];
      for (const idx of activePolySet) {
        if ((polyToLandmass.get(localPolys[idx].id) || 'LM_0') === lmId) {
          lmNodes.push(idx);
        }
      }
      if (lmNodes.length < cids.length) continue;

      const hubLat = depotCoord ? depotCoord.lat : (lmNodes.reduce((s, idx) => s + localPolys[idx].centerLat, 0) / lmNodes.length);
      const hubLng = depotCoord ? depotCoord.lng : (lmNodes.reduce((s, idx) => s + localPolys[idx].centerLng, 0) / lmNodes.length);
      const lmNodeSet = new Set(lmNodes);

      const anglesToTest = sortOrder === 'NEAREST_CENTER'
        ? [SCAN_ANGLES_10[9], SCAN_ANGLES_10[8], SCAN_ANGLES_10[0]]
        : SCAN_ANGLES_10;

      let bestCandidateArr = null;
      let bestCandidateScore = Infinity;
      let bestAngleName = anglesToTest[0].label;

      for (const angleCfg of anglesToTest) {
        const candArr = new Int32Array(finalPolyCluster);
        lmNodes.forEach(idx => { candArr[idx] = -1; });

        const getAngleRank = (idx) => {
          const p = localPolys[idx];
          if (angleCfg.type === 'RADIAL_CW') {
            const ang = Math.atan2(p.centerLng - hubLng, p.centerLat - hubLat);
            return ang >= 0 ? ang : (ang + Math.PI * 2);
          }
          if (angleCfg.type === 'OUTWARD_IN') {
            return -distKm(p.centerLat, p.centerLng, hubLat, hubLng) * nodeDetourMultiplier[idx];
          }
          const rad = (angleCfg.deg * Math.PI) / 180;
          const dirLat = Math.cos(rad);
          const dirLng = Math.sin(rad);
          return (p.centerLat * dirLat + p.centerLng * dirLng);
        };

        let remainingW = lmNodes.reduce((s, idx) => s + polyLoad[idx], 0);
        let remainingClusters = cids.length;

        for (let kIdx = 0; kIdx < cids.length; kIdx++) {
          const cid = cids[kIdx];
          const unassigned = lmNodes.filter(idx => candArr[idx] < 0);
          if (!unassigned.length) break;

          if (kIdx === cids.length - 1) {
            unassigned.forEach(idx => { candArr[idx] = cid; });
            break;
          }

          const quotaW = remainingW / remainingClusters;
          const reserveMinNodes = remainingClusters - 1;

          unassigned.sort((a, b) => getAngleRank(a) - getAngleRank(b));
          const startNode = unassigned[0];
          const seedLat = localPolys[startNode].centerLat;
          const seedLng = localPolys[startNode].centerLng;

          const assignedSet = new Set([startNode]);
          candArr[startNode] = cid;
          let currentW = polyLoad[startNode];
          let currentMaxCap = polyMaxCapLoad[startNode];
          let sumLat = seedLat;
          let sumLng = seedLng;

          while (currentW < quotaW && (unassigned.length - assignedSet.size) > reserveMinNodes) {
            const cLat = sumLat / assignedSet.size;
            const cLng = sumLng / assignedSet.size;

            const frontier = new Set();
            for (const u of assignedSet) {
              for (const nb of adjList[u]) {
                if (lmNodeSet.has(nb) && candArr[nb] < 0) {
                  frontier.add(nb);
                }
              }
            }

            let nextNode = -1;
            if (frontier.size > 0) {
              const candidates = Array.from(frontier).sort((a, b) => {
                const cCostA = distKm(localPolys[a].centerLat, localPolys[a].centerLng, cLat, cLng) * nodeDetourMultiplier[a];
                const cCostB = distKm(localPolys[b].centerLat, localPolys[b].centerLng, cLat, cLng) * nodeDetourMultiplier[b];
                // Bonus afinitas jika satu kecamatan & kondisi infrastruktur sejenis agar rute lebih kohesif
                const sameDistBonusA = (localPolys[a].kecName && localPolys[a].kecName === localPolys[startNode].kecName) ? -0.35 : 0;
                const sameDistBonusB = (localPolys[b].kecName && localPolys[b].kecName === localPolys[startNode].kecName) ? -0.35 : 0;
                const scoreA = getAngleRank(a) * 18 + cCostA * 0.45 + sameDistBonusA;
                const scoreB = getAngleRank(b) * 18 + cCostB * 0.45 + sameDistBonusB;
                return scoreA - scoreB;
              });
              nextNode = candidates[0];
            } else {
              const rem = unassigned.filter(idx => candArr[idx] < 0);
              if (rem.length > 0) nextNode = rem[0];
            }

            if (nextNode < 0) break;

            const nextW = polyLoad[nextNode];
            const nextCap = polyMaxCapLoad[nextNode];
            if (nextCap > 0 && (currentMaxCap + nextCap) > 1.002) break;

            const effCenterDist = distKm(localPolys[nextNode].centerLat, localPolys[nextNode].centerLng, cLat, cLng) * nodeDetourMultiplier[nextNode];
            if (currentW >= quotaW * 0.65 && effCenterDist > maxRadiusKm * 1.15) break;
            if (currentW > quotaW * 0.85 && (currentW + nextW - quotaW) > (quotaW - currentW) * 1.05) break;

            assignedSet.add(nextNode);
            candArr[nextNode] = cid;
            currentW += nextW;
            currentMaxCap += nextCap;
            sumLat += localPolys[nextNode].centerLat;
            sumLng += localPolys[nextNode].centerLng;
          }

          remainingW = Math.max(0, remainingW - currentW);
          remainingClusters--;
        }

        enforceContiguityOnArray(candArr);

        // Cascade Max-Cap Overflow Relief + Boundary Swap / 2-Opt Polish
        for (let iter = 0; iter < 140; iter++) {
          const loadMap = new Map();
          const maxCapMap = new Map();
          const centerMap = new Map();
          const countMap = new Map();
          cids.forEach(c => { loadMap.set(c, 0); maxCapMap.set(c, 0); centerMap.set(c, { lat: 0, lng: 0 }); countMap.set(c, 0); });

          for (const idx of lmNodes) {
            const c = candArr[idx];
            if (!loadMap.has(c)) continue;
            loadMap.set(c, loadMap.get(c) + polyLoad[idx]);
            maxCapMap.set(c, maxCapMap.get(c) + polyMaxCapLoad[idx]);
            const cm = centerMap.get(c);
            cm.lat += localPolys[idx].centerLat;
            cm.lng += localPolys[idx].centerLng;
            countMap.set(c, countMap.get(c) + 1);
          }
          cids.forEach(c => {
            const cnt = countMap.get(c) || 1;
            const cm = centerMap.get(c);
            cm.lat /= cnt;
            cm.lng /= cnt;
          });

          const totalLmLoad = cids.reduce((s, c) => s + loadMap.get(c), 0);
          const idealLoad = totalLmLoad / cids.length;
          if (idealLoad <= 0) break;

          let improved = false;

          const overCids = cids.filter(c => maxCapMap.get(c) > 1.002).sort((a, b) => maxCapMap.get(b) - maxCapMap.get(a));
          if (overCids.length > 0) {
            for (const donorCid of overCids) {
              const donCap = maxCapMap.get(donorCid);
              let bestNode = -1, bestRecCid = -1, bestRecCap = Infinity;
              for (const i of lmNodes) {
                if (candArr[i] !== donorCid) continue;
                const nodeCap = polyMaxCapLoad[i];
                for (const nb of adjList[i]) {
                  const recCid = candArr[nb];
                  if (recCid < 0 || recCid === donorCid || !maxCapMap.has(recCid)) continue;
                  const recCap = maxCapMap.get(recCid);
                  if (recCap + nodeCap <= Math.max(1.002, donCap - 0.01) && recCap < bestRecCap) {
                    if (remainsContiguousWithoutNode(donorCid, i, candArr, adjList, n)) {
                      bestRecCap = recCap;
                      bestNode = i;
                      bestRecCid = recCid;
                    }
                  }
                }
              }
              if (bestNode >= 0 && bestRecCid >= 0) {
                candArr[bestNode] = bestRecCid;
                improved = true;
                break;
              }
            }
            if (improved) continue;
          }

          for (const i of lmNodes) {
            const cidA = candArr[i];
            if (cidA < 0) continue;
            const cA = centerMap.get(cidA);
            const loadA = loadMap.get(cidA);
            const capA = maxCapMap.get(cidA);
            const costAiA = distKm(localPolys[i].centerLat, localPolys[i].centerLng, cA.lat, cA.lng) * nodeDetourMultiplier[i];

            for (const nb of adjList[i]) {
              const cidB = candArr[nb];
              if (cidB < 0 || cidB === cidA || !loadMap.has(cidB)) continue;
              const cB = centerMap.get(cidB);
              const loadB = loadMap.get(cidB);
              const capB = maxCapMap.get(cidB);

              const costAiB = distKm(localPolys[i].centerLat, localPolys[i].centerLng, cB.lat, cB.lng) * nodeDetourMultiplier[i];
              const wI = polyLoad[i];
              const capI = polyMaxCapLoad[i];

              const diffBefore = Math.abs(loadA - loadB);
              const diffAfter = Math.abs((loadA - wI) - (loadB + wI));
              if ((capB + capI) <= 1.002 && costAiB < costAiA * 0.92 && diffAfter <= diffBefore + idealLoad * 0.06) {
                if (remainsContiguousWithoutNode(cidA, i, candArr, adjList, n)) {
                  candArr[i] = cidB;
                  improved = true;
                  break;
                }
              }

              const costBnbB = distKm(localPolys[nb].centerLat, localPolys[nb].centerLng, cB.lat, cB.lng) * nodeDetourMultiplier[nb];
              const costBnbA = distKm(localPolys[nb].centerLat, localPolys[nb].centerLng, cA.lat, cA.lng) * nodeDetourMultiplier[nb];
              const wNb = polyLoad[nb];
              const capNb = polyMaxCapLoad[nb];

              const pairDistBefore = costAiA + costBnbB;
              const pairDistAfter = costAiB + costBnbA;
              const swapDiffAfter = Math.abs((loadA - wI + wNb) - (loadB - wNb + wI));

              if (
                pairDistAfter < pairDistBefore * 0.88 &&
                (capA - capI + capNb) <= 1.002 &&
                (capB - capNb + capI) <= 1.002 &&
                swapDiffAfter <= diffBefore
              ) {
                if (remainsContiguousAfterSwap(cidA, i, nb, cidB, nb, i, candArr, adjList, n)) {
                  candArr[i] = cidB;
                  candArr[nb] = cidA;
                  improved = true;
                  break;
                }
              }
            }
            if (improved) break;
          }

          if (!improved) break;
        }

        enforceContiguityOnArray(candArr);

        const evalLoads = new Map();
        const evalCaps = new Map();
        const evalCenters = new Map();
        const evalCounts = new Map();
        cids.forEach(c => { evalLoads.set(c, 0); evalCaps.set(c, 0); evalCenters.set(c, { lat: 0, lng: 0 }); evalCounts.set(c, 0); });

        for (const idx of lmNodes) {
          const c = candArr[idx];
          if (!evalLoads.has(c)) continue;
          evalLoads.set(c, evalLoads.get(c) + polyLoad[idx]);
          evalCaps.set(c, evalCaps.get(c) + polyMaxCapLoad[idx]);
          const cm = evalCenters.get(c);
          cm.lat += localPolys[idx].centerLat;
          cm.lng += localPolys[idx].centerLng;
          evalCounts.set(c, evalCounts.get(c) + 1);
        }
        cids.forEach(c => {
          const cnt = evalCounts.get(c) || 1;
          const cm = evalCenters.get(c);
          cm.lat /= cnt;
          cm.lng /= cnt;
        });

        let capOverflowPenalty = 0;
        cids.forEach(c => {
          const cap = evalCaps.get(c);
          if (cap > 1.002) capOverflowPenalty += (cap - 1.0) * 500000;
        });

        const loadVals = cids.map(c => evalLoads.get(c));
        const meanL = loadVals.reduce((s, v) => s + v, 0) / Math.max(1, loadVals.length);
        const stdL = Math.sqrt(loadVals.reduce((s, v) => s + Math.pow(v - meanL, 2), 0) / Math.max(1, loadVals.length));
        const balancePenalty = stdL * 4.5;

        let totalTravelCost = 0;
        let boundaryCutEdges = 0;
        for (const idx of lmNodes) {
          const c = candArr[idx];
          const cm = evalCenters.get(c);
          const w = Math.max(0.2, polyLoad[idx]);
          totalTravelCost += distKm(localPolys[idx].centerLat, localPolys[idx].centerLng, cm.lat, cm.lng) * nodeDetourMultiplier[idx] * w;
          for (const nb of adjList[idx]) {
            if (candArr[nb] >= 0 && candArr[nb] !== c) boundaryCutEdges++;
          }
        }

        const totalCandidateScore = capOverflowPenalty + balancePenalty + totalTravelCost * 0.25 + boundaryCutEdges * 0.6;
        if (totalCandidateScore < bestCandidateScore) {
          bestCandidateScore = totalCandidateScore;
          bestCandidateArr = candArr;
          bestAngleName = angleCfg.label;
        }
      }

      if (bestCandidateArr) {
        lmNodes.forEach(idx => { finalPolyCluster[idx] = bestCandidateArr[idx]; });
        if (lmNodes.length > 10) winningAngleLabel = bestAngleName;
      }
    }

    enforceContiguityOnArray(finalPolyCluster);

    const existingPolyIds = new Set();
    atomicUnits.forEach(u => {
      if (!u.shpPoly) return;
      existingPolyIds.add(u.shpPoly.id);
      const lIdx = polyIdToLocalIdx.get(u.shpPoly.id);
      if (lIdx !== undefined && finalPolyCluster[lIdx] >= 0) {
        u.cluster = finalPolyCluster[lIdx];
      }
    });

    for (let i = 0; i < n; i++) {
      const cid = finalPolyCluster[i];
      if (cid < 0) continue;
      const sp = localPolys[i];
      if (existingPolyIds.has(sp.id)) continue;

      atomicUnits.push({
        key: `FILL_${sp.id}`,
        adminLabel: sp.kelName,
        shpPoly: sp,
        aiMeta: sp.aiMeta || null,
        landmassId: polyToLandmass.get(sp.id) || 'LANDMASS_0',
        members: [],
        lat: sp.centerLat,
        lng: sp.centerLng,
        weight: 0,
        srLoad: 0,
        maxCapLoad: 0,
        cluster: cid
      });
    }

    return winningAngleLabel;
  }

  // =========================================================================
  // TRUE POLYGON DISSOLVE: EKSTRAKSI BATAS TERLUAR TANPA GARIS INTERNAL / OVERLAP
  // =========================================================================
  function extractDissolvedOuterRings(ringsList) {
    if (!Array.isArray(ringsList) || ringsList.length === 0) return [];
    if (ringsList.length === 1) return [ringsList[0]];

    const snapKey = (pt) => `${Math.round(pt[0] * 100000)}_${Math.round(pt[1] * 100000)}`;
    const edgeCounts = new Map();
    const directedEdges = [];

    ringsList.forEach(ring => {
      if (!Array.isArray(ring) || ring.length < 3) return;
      for (let i = 0; i < ring.length; i++) {
        const p1 = ring[i];
        const p2 = ring[(i + 1) % ring.length];
        const k1 = snapKey(p1);
        const k2 = snapKey(p2);
        if (k1 === k2) continue;

        const undirected = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
        edgeCounts.set(undirected, (edgeCounts.get(undirected) || 0) + 1);
        directedEdges.push({ k1, k2, p1, p2, undirected });
      }
    });

    const adj = new Map();
    let exteriorCount = 0;
    directedEdges.forEach(e => {
      if (edgeCounts.get(e.undirected) === 1) {
        exteriorCount++;
        if (!adj.has(e.k1)) adj.set(e.k1, []);
        adj.get(e.k1).push(e);
      }
    });

    if (exteriorCount === 0) return ringsList;

    const stitchedRings = [];
    const usedEdgeSet = new Set();

    for (const [startKey, list] of adj.entries()) {
      for (const firstEdge of list) {
        const edgeUid = `${firstEdge.k1}>${firstEdge.k2}`;
        if (usedEdgeSet.has(edgeUid)) continue;

        const chain = [firstEdge.p1];
        usedEdgeSet.add(edgeUid);
        let currKey = firstEdge.k2;
        let guard = 0;

        while (currKey !== startKey && guard < 25000) {
          guard++;
          const nextCandidates = adj.get(currKey);
          if (!nextCandidates || nextCandidates.length === 0) break;
          const nextEdge = nextCandidates.find(ne => !usedEdgeSet.has(`${ne.k1}>${ne.k2}`));
          if (!nextEdge) break;
          usedEdgeSet.add(`${nextEdge.k1}>${nextEdge.k2}`);
          chain.push(nextEdge.p1);
          currKey = nextEdge.k2;
        }

        if (chain.length >= 3) {
          stitchedRings.push(chain);
        }
      }
    }

    return stitchedRings.length > 0 ? stitchedRings : ringsList;
  }

  // =========================================================================
  // AUDIO & BIOMETRIC WAVEFORM ENGINE
  // =========================================================================
  const aiBioAudio = {
    audioEl: null, optimusEl: null, transformEl: null, whooshEl: null,
    ctx: null, energy: 0.14, targetEnergy: 0.14, rafId: null, muted: false
  };

  function createSmartAudioLoader(candidates) {
    let idx = 0;
    const audio = new Audio(candidates[0]);
    audio.preload = 'auto';
    audio.addEventListener('error', () => {
      idx++;
      if (idx < candidates.length) audio.src = candidates[idx];
      else audio.dataset.failedAll = '1';
    });
    return audio;
  }

  function getWakeupAudioElement() {
    if (!aiBioAudio.audioEl) aiBioAudio.audioEl = createSmartAudioLoader(['wakeup.mp3', 'assets/wakeup.mp3', 'audio/wakeup.mp3']);
    return aiBioAudio.audioEl;
  }
  function getOptimusAudioElement() {
    if (!aiBioAudio.optimusEl) aiBioAudio.optimusEl = createSmartAudioLoader(['optimus.mp3', 'assets/optimus.mp3', 'audio/optimus.mp3']);
    return aiBioAudio.optimusEl;
  }
  function getTransformAudioElement() {
    if (!aiBioAudio.transformEl) aiBioAudio.transformEl = createSmartAudioLoader(['transform.mp3', 'assets/transform.mp3', 'audio/transform.mp3']);
    return aiBioAudio.transformEl;
  }
  function getWhooshCinematicAudioElement() {
    if (!aiBioAudio.whooshEl) aiBioAudio.whooshEl = createSmartAudioLoader(['whooshcinematic.mp3', 'assets/whooshcinematic.mp3', 'audio/whooshcinematic.mp3']);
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

  function playOptimusSynthFallback(durationSec = 1.4) {
    try {
      const ctx = getSharedAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.02, now);
      gain.gain.exponentialRampToValueAtTime(0.40, now + durationSec * 0.72);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
      gain.connect(ctx.destination);
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(64, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + durationSec * 0.75);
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
      [190, 340, 150, 440, 240, 580].forEach((freq, i, arr) => {
        const stepDur = durationSec / arr.length;
        const t0 = now + i * stepDur;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.01, t0);
        gain.gain.exponentialRampToValueAtTime(0.26, t0 + stepDur * 0.35);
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

      const modOsc = ctx.createOscillator();
      modOsc.type = 'square';
      modOsc.frequency.setValueAtTime(48 + (idx % 4) * 7, now);
      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(260, now);
      modOsc.connect(modGain);
      modGain.connect(carrier.frequency);

      carrier.connect(master);
      carrier.start(now);
      modOsc.start(now);
      carrier.stop(now + durSec + 0.02);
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
      el.play().catch(() => playWakeupSynthFallback(boost, pitchShift));
    } catch (_) {
      playWakeupSynthFallback(boost, pitchShift);
    }
  };

  window.toggleAiBiometricMute = function() {
    aiBioAudio.muted = !aiBioAudio.muted;
    if (aiBioAudio.muted) {
      [aiBioAudio.audioEl, aiBioAudio.optimusEl, aiBioAudio.transformEl, aiBioAudio.whooshEl].forEach(a => a && a.pause());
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
      const w = canvas.width, h = canvas.height, midY = h * 0.5;
      aiBioAudio.energy += (aiBioAudio.targetEnergy - aiBioAudio.energy) * 0.2;
      aiBioAudio.targetEnergy += (0.14 - aiBioAudio.targetEnergy) * 0.055;
      const ampScale = aiBioAudio.energy;
      phase += 0.06 + ampScale * 0.12;

      ctx.clearRect(0, 0, w, h);
      [
        { color: 'rgba(14, 165, 233, 0.92)', freq: 2.4, speed: 1.0, amp: 0.40, width: 2.3 },
        { color: 'rgba(16, 185, 129, 0.80)', freq: 3.6, speed: -1.35, amp: 0.30, width: 1.8 },
        { color: 'rgba(99, 102, 241, 0.72)', freq: 5.1, speed: 1.75, amp: 0.22, width: 1.5 }
      ].forEach(layer => {
        ctx.beginPath();
        ctx.strokeStyle = layer.color;
        ctx.lineWidth = layer.width * dpr;
        for (let x = 0; x <= w; x += 3 * dpr) {
          const normX = x / w;
          const envelope = Math.pow(Math.sin(normX * Math.PI), 1.75);
          const wave = Math.sin(normX * Math.PI * 2 * layer.freq + phase * layer.speed);
          const y = midY + wave * envelope * (h * layer.amp) * ampScale;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });

      aiBioAudio.rafId = requestAnimationFrame(renderFrame);
    };
    aiBioAudio.rafId = requestAnimationFrame(renderFrame);
  }

  // =========================================================================
  // AI CLUSTER ENGINE + 10-ANGLE TOURNAMENT + MAX CAP + STATIC DNA TEXTURE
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
  let isMapMovingNow = false;

  function getClusterDissolvedRings(c) {
    if (Array.isArray(c.dissolvedRings) && c.dissolvedRings.length > 0) return c.dissolvedRings;
    if (Array.isArray(c.polygonParts) && c.polygonParts.length > 0) return c.polygonParts;
    return (c.polygonCoords && c.polygonCoords.length >= 3) ? [c.polygonCoords] : [];
  }

  function renderStaticDnaTextureOnCanvas() {
    const aiSt = window.__aiClusterState;
    if (!aiSt || !aiSt.previewOnMap || !aiSt.results || aiSt.results.length === 0 || !gojekMap) return;
    ensureAiDnaCanvasLayer();
    if (!aiDnaCanvasLayer || !aiDnaCanvasLayer._canvas) return;

    const canvas = aiDnaCanvasLayer._canvas;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    aiSt.results.forEach((c, idx) => {
      if (!isClusterIndexVisibleInRenderMode(idx)) return;
      const rings = getClusterDissolvedRings(c);
      if (!rings.length) return;

      const allPts = [];
      ctx.save();
      ctx.beginPath();
      rings.forEach(ring => {
        if (!Array.isArray(ring) || ring.length < 3) return;
        ring.forEach((ll, i) => {
          const p = gojekMap.latLngToContainerPoint([ll[0], ll[1]]);
          allPts.push(p);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
      });

      if (!allPts.length) { ctx.restore(); return; }
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      allPts.forEach(p => {
        if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
      });
      if (maxX < 0 || minX > w || maxY < 0 || minY > h) { ctx.restore(); return; }

      const boxW = Math.max(12, maxX - minX);
      const boxH = Math.max(12, maxY - minY);

      ctx.clip();
      ctx.fillStyle = c.color;
      ctx.globalAlpha = 0.16;
      ctx.fillRect(minX, minY, boxW, boxH);

      const rowSpacing = Math.max(22, Math.min(32, boxH / 4));
      const rowCount = Math.max(2, Math.ceil(boxH / rowSpacing) + 1);
      const amp = rowSpacing * 0.42;
      const freq = (Math.PI * 2.4) / Math.max(70, boxW * 0.55);

      for (let r = 0; r < rowCount; r++) {
        const rowCenterY = minY + (r + 0.4) * rowSpacing;
        const rowPhase = idx * 0.9 + r * 0.7;

        ctx.beginPath();
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 1.4;
        ctx.globalAlpha = 0.62;
        for (let x = minX; x <= maxX; x += 5) {
          const y1 = rowCenterY + Math.sin((x - minX) * freq + rowPhase) * amp;
          if (x === minX) ctx.moveTo(x, y1);
          else ctx.lineTo(x, y1);
        }
        ctx.stroke();

        ctx.beginPath();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.0;
        ctx.globalAlpha = 0.45;
        for (let x = minX; x <= maxX; x += 5) {
          const y2 = rowCenterY + Math.sin((x - minX) * freq + rowPhase + Math.PI) * amp;
          if (x === minX) ctx.moveTo(x, y2);
          else ctx.lineTo(x, y2);
        }
        ctx.stroke();

        const stepX = Math.max(16, Math.round(boxW / 9));
        for (let x = minX + stepX * 0.5; x < maxX; x += stepX) {
          const y1 = rowCenterY + Math.sin((x - minX) * freq + rowPhase) * amp;
          ctx.beginPath();
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = 0.55;
          ctx.arc(x, y1, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    });
  }

  function stopAiPolygonDnaAnimation() {
    if (aiDnaAnimRafId) {
      cancelAnimationFrame(aiDnaAnimRafId);
      aiDnaAnimRafId = null;
    }
    if (window.__activeAiClusterMode && window.__aiClusterState?.previewOnMap) {
      renderStaticDnaTextureOnCanvas();
    } else if (aiDnaCanvasLayer && aiDnaCanvasLayer._canvas) {
      const c = aiDnaCanvasLayer._canvas;
      c.getContext('2d').clearRect(0, 0, c.width, c.height);
    }
  }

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
    stopAiPolygonDnaAnimation();
  }

  function scalePolygonFromCenter(poly, centerLat, centerLng, ratio) {
    if (!poly || poly.length < 3 || ratio >= 0.999) return poly;
    const r = Math.max(0.03, Math.min(1.0, ratio));
    return poly.map(p => [centerLat + (p[0] - centerLat) * r, centerLng + (p[1] - centerLng) * r]);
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
      const curr = poly[i], prev = poly[(i + poly.length - 1) % poly.length];
      const currIn = isInside(curr), prevIn = isInside(prev);
      if (currIn) {
        if (!prevIn) output.push(intersect(prev, curr));
        output.push(curr);
      } else if (prevIn) output.push(intersect(prev, curr));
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
      const edgeA = clipHull[i], edgeB = clipHull[(i + 1) % clipHull.length];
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
        const curr = input[j], prev = input[(j + input.length - 1) % input.length];
        const cIn = inside(curr), pIn = inside(prev);
        if (cIn) {
          if (!pIn) output.push(lineIntersect(prev, curr));
          output.push(curr);
        } else if (pIn) output.push(lineIntersect(prev, curr));
      }
    }
    return output;
  }

  function findPolygonVisualCenter(poly) {
    if (!poly || poly.length < 3) return { lat: 0, lng: 0 };
    const insideFn = core().isPointInsidePolygon;
    let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
    poly.forEach(p => {
      if (p[0] < minLat) minLat = p[0];
      if (p[0] > maxLat) maxLat = p[0];
      if (p[1] < minLng) minLng = p[1];
      if (p[1] > maxLng) maxLng = p[1];
    });
    const midLat = (minLat + maxLat) * 0.5;
    const midLng = (minLng + maxLng) * 0.5;
    if (!insideFn || insideFn(midLat, midLng, poly)) return { lat: midLat, lng: midLng };

    const steps = 8;
    for (let r = 1; r < steps; r++) {
      for (let c = 1; c < steps; c++) {
        const candLat = minLat + (r / steps) * (maxLat - minLat);
        const candLng = minLng + (c / steps) * (maxLng - minLng);
        if (insideFn(candLat, candLng, poly)) return { lat: candLat, lng: candLng };
      }
    }
    return { lat: midLat, lng: midLng };
  }

  async function fetchOsrmRoadMatrix(coordsList) {
    if (!Array.isArray(coordsList) || coordsList.length < 2 || coordsList.length > 45) return null;
    try {
      const param = coordsList.map(c => `${c.lng.toFixed(5)},${c.lat.toFixed(5)}`).join(';');
      const resp = await fetch(`https://router.project-osrm.org/table/v1/driving/${param}?annotations=distance`);
      if (!resp.ok) return null;
      const json = await resp.json();
      return (json && json.code === 'Ok' && Array.isArray(json.distances)) ? json.distances : null;
    } catch (_) {
      return null;
    }
  }

  // Agregasi Indikator AI Cluster (Populasi, Vol Bio, Gap Outlet, Daya Tarik, Infrastruktur) per Teritori
  function summarizeClusterAiMetrics(groupUnits) {
    const seenFeatures = new Set();
    let pop = 0, smkPop = 0, univOut = 0, covPlan = 0, outletGap = 0;
    let volBio = 0, tier1 = 0, tier2 = 0;
    let hms = 0, gg = 0, djarum = 0, ktng = 0, bat = 0, other = 0;
    let skmFf = 0, skmHyb = 0, skt = 0, skmLtln = 0, spm = 0;
    let attrWeightedSum = 0, infraWeightedSum = 0, weightTotal = 0;
    const infraCounts = { Good: 0, Medium: 0, Poor: 0 };
    const attrCounts = { 'Very Attractive': 0, 'Attractive': 0, 'Potential': 0, 'Less Potential': 0 };

    groupUnits.forEach(u => {
      const meta = u.aiMeta || u.shpPoly?.aiMeta;
      if (!meta) return;
      const fKey = u.shpPoly ? `F_${u.shpPoly.featureIdx}` : u.key;
      if (seenFeatures.has(fKey)) return;
      seenFeatures.add(fKey);

      pop += meta.pop;
      smkPop += meta.smkPop;
      univOut += meta.univOut;
      covPlan += meta.covPlan;
      outletGap += meta.outletGap;
      volBio += meta.volBio;
      tier1 += meta.tier1;
      tier2 += meta.tier2;

      hms += meta.hms;
      gg += meta.gg;
      djarum += meta.djarum;
      ktng += meta.ktng;
      bat += meta.bat;
      other += meta.other;

      skmFf += meta.skmFf;
      skmHyb += meta.skmHyb;
      skt += meta.skt;
      skmLtln += meta.skmLtln;
      spm += meta.spm;

      const w = Math.max(1, u.members.length || meta.pop || 1);
      attrWeightedSum += meta.attrScore * w;
      infraWeightedSum += meta.infraScore * w;
      weightTotal += w;

      if (infraCounts[meta.infra] !== undefined) infraCounts[meta.infra]++;
      if (attrCounts[meta.attr] !== undefined) attrCounts[meta.attr]++;
    });

    const avgAttrScore = weightTotal > 0 ? (attrWeightedSum / weightTotal) : 2;
    const dominantAttr = avgAttrScore >= 3.5 ? 'Very Attractive'
      : (avgAttrScore >= 2.5 ? 'Attractive'
      : (avgAttrScore >= 1.5 ? 'Potential' : 'Less Potential'));

    const avgInfraScore = weightTotal > 0 ? (infraWeightedSum / weightTotal) : 2;
    const dominantInfra = avgInfraScore >= 2.5 ? 'Good' : (avgInfraScore >= 1.5 ? 'Medium' : 'Poor');

    return {
      hasAiData: seenFeatures.size > 0,
      kelCount: seenFeatures.size,
      pop: Math.round(pop),
      smkPop: Math.round(smkPop),
      smokerRatePct: pop > 0 ? +((smkPop / pop) * 100).toFixed(1) : 0,
      univOut: +univOut.toFixed(1),
      covPlan: +covPlan.toFixed(1),
      outletGap: +outletGap.toFixed(1),
      volBio: +volBio.toFixed(2),
      tier1: +tier1.toFixed(2),
      tier2: +tier2.toFixed(2),
      hms: +hms.toFixed(2),
      gg: +gg.toFixed(2),
      djarum: +djarum.toFixed(2),
      ktng: +ktng.toFixed(2),
      skmFf: +skmFf.toFixed(2),
      skmLtln: +skmLtln.toFixed(2),
      skmHyb: +skmHyb.toFixed(2),
      skt: +skt.toFixed(2),
      spm: +spm.toFixed(2),
      dominantAttr,
      dominantInfra,
      poorInfraCount: infraCounts.Poor,
      attrCounts
    };
  }

  window.runAiRoadTerritoryClustering = async function() {
    const aiSt = window.__aiClusterState;
    if (!aiSt || aiSt.isRunning) return;

    window.stopAiClusterCameraTour(true);
    stopAiSequenceTimeline();
    if (core().ensureFull81ColumnsReady) await core().ensureFull81ColumnsReady();

    const { getInquiryHeaders, getInquiryColIdx, getInquiryCellValue } = core();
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
    if (N === 0) {
      if (typeof showToast === 'function') showToast('Tidak ada outlet berkoordinat valid pada filter tersebut.', 'warning');
      return;
    }

    const chColIdx = getInquiryColIdx(headers, 'CH');
    const chRatios = aiSt.chRatios || DEFAULT_CH_SR_RATIOS;
    const chMaxCaps = aiSt.chMaxCaps || DEFAULT_CH_SR_MAX_CAPS;

    const totalMaxCapLoad = targetOutlets.reduce((sum, o) => {
      const ch = chColIdx >= 0 ? String(getInquiryCellValue(o, 'CH', chColIdx) || o.channel || 'RT') : (o.channel || 'RT');
      return sum + (1 / getChannelSrMaxCap(ch, chMaxCaps));
    }, 0);
    const totalTargetSrLoad = targetOutlets.reduce((sum, o) => {
      const ch = chColIdx >= 0 ? String(getInquiryCellValue(o, 'CH', chColIdx) || o.channel || 'RT') : (o.channel || 'RT');
      return sum + (1 / getChannelSrTarget(ch, chRatios));
    }, 0);

    const minSrByCap = Math.max(1, Math.ceil(totalMaxCapLoad));
    const idealSrByRatio = Math.max(minSrByCap, Math.round(totalTargetSrLoad));
    const requestedK = Number(aiSt.splitIndex) || idealSrByRatio;
    const K = Math.max(1, Math.min(N, Math.min(50, requestedK)));

    aiSt.isRunning = true;
    window.renderQgisStyleTabBody();

    try {
      const adminBasis = aiSt.adminBasis || 'SHP_KELURAHAN';
      let shpPolygons = [];
      if (adminBasis === 'SHP_KELURAHAN') {
        shpPolygons = await ensureKelurahanGeoJsonLoaded();
      }

      const volColIdx = getInquiryColIdx(headers, 'Target Vol');
      const kelColIdx = getInquiryColIdx(headers, 'Kelurahan');
      const kecColIdx = getInquiryColIdx(headers, 'Kecamatan');
      const kabColIdx = getInquiryColIdx(headers, 'Kabupaten');
      const isolateWater = aiSt.isolateWaterIsland !== false;
      const waterGapThresholdKm = Math.max(0.5, Number(aiSt.waterGapKm) || 2.5);
      const maxRadiusKm = Math.max(1, Number(aiSt.maxRadiusKm) || 18);
      const detourBarrier = Math.max(1.5, Number(aiSt.detourBarrier) || 2.8);
      const weightMode = aiSt.weightMode || 'CH_RATIO';
      const useAiInfraFriction = aiSt.useAiInfraFriction !== false;

      const haversineKm = (lat1, lng1, lat2, lng2) => {
        const dLat = (lat2 - lat1) * 111.0;
        const dLng = (lng2 - lng1) * 111.0 * Math.cos(((lat1 + lat2) * 0.5 * Math.PI) / 180);
        return Math.hypot(dLat, dLng);
      };

      const kabFreq = new Map();
      targetOutlets.forEach(o => {
        const matchedShp = shpPolygons.length > 0 ? findShpPolygonForOutlet(o, shpPolygons) : null;
        const rawKab = (matchedShp && matchedShp.kabName)
          ? matchedShp.kabName
          : (kabColIdx >= 0 ? String(getInquiryCellValue(o, 'Kabupaten', kabColIdx) || '') : '');
        const normK = normalizeAdminName(rawKab);
        if (normK && normK !== '-') {
          kabFreq.set(normK, (kabFreq.get(normK) || 0) + 1);
        }
      });

      const minKabThreshold = Math.max(2, Math.floor(targetOutlets.length * 0.01));
      const allowedKabSet = new Set();
      for (const [kName, cnt] of kabFreq.entries()) {
        if (cnt >= minKabThreshold) allowedKabSet.add(kName);
      }

      let regMinLat = Infinity, regMaxLat = -Infinity, regMinLng = Infinity, regMaxLng = -Infinity;
      targetOutlets.forEach(o => {
        const matchedShp = shpPolygons.length > 0 ? findShpPolygonForOutlet(o, shpPolygons) : null;
        if (allowedKabSet.size > 0 && matchedShp && matchedShp.kabName) {
          const nk = normalizeAdminName(matchedShp.kabName);
          if (nk && !allowedKabSet.has(nk)) return;
        }
        const la = Number(o.lat), ln = Number(o.lng);
        if (la < regMinLat) regMinLat = la;
        if (la > regMaxLat) regMaxLat = la;
        if (ln < regMinLng) regMinLng = ln;
        if (ln > regMaxLng) regMaxLng = ln;
      });

      const regionBounds = { minLat: regMinLat, maxLat: regMaxLat, minLng: regMinLng, maxLng: regMaxLng };
      const shpGraph = shpPolygons.length > 0 ? buildShpTopologyGraph(shpPolygons, regionBounds, allowedKabSet) : null;
      const polyToLandmass = (isolateWater && shpGraph) ? shpGraph.polyToLandmass : new Map();

      const rawPoints = targetOutlets.map(o => {
        const lat = Number(o.lat);
        const lng = Number(o.lng);
        const rawVol = volColIdx >= 0 ? parseFloat(String(getInquiryCellValue(o, 'Target Vol', volColIdx) || '0').replace(/[^0-9.]/g, '')) : 0;
        const rawCh = chColIdx >= 0 ? String(getInquiryCellValue(o, 'CH', chColIdx) || o.channel || 'RT').trim() : (o.channel || 'RT');
        const srTargetForOutlet = getChannelSrTarget(rawCh, chRatios);
        const srMaxCapForOutlet = getChannelSrMaxCap(rawCh, chMaxCaps);
        const srLoadUnit = 100 / srTargetForOutlet;
        const maxCapUnit = 1 / srMaxCapForOutlet;

        let matchedShp = shpPolygons.length > 0 ? findShpPolygonForOutlet(o, shpPolygons) : null;
        if (matchedShp && allowedKabSet.size > 0 && matchedShp.kabName) {
          const nk = normalizeAdminName(matchedShp.kabName);
          if (nk && !allowedKabSet.has(nk)) matchedShp = null;
        }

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

        const landmassId = matchedShp ? (polyToLandmass.get(matchedShp.id) || 'LANDMASS_0') : '';
        const aiMeta = matchedShp?.aiMeta || null;

        // Perhitungan bobot beban kerja sesuai mode (termasuk mode berbasis AI Parameter)
        let computedWeight = 1;
        if (weightMode === 'VOLUME') {
          computedWeight = (rawVol > 0) ? rawVol : (aiMeta && aiMeta.volBio > 0 ? aiMeta.volBio : 1);
        } else if (weightMode === 'AI_FIELD_COMPOSITE' && aiMeta) {
          // Kalibrasi SR Load dengan tingkat kesulitan akses (infra Poor +18%) & daya tarik pasar
          const effortFactor = aiMeta.infra === 'Poor' ? 1.18 : (aiMeta.infra === 'Medium' ? 1.06 : 1.0);
          const marketFactor = 0.92 + (aiMeta.attrScore * 0.04);
          computedWeight = srLoadUnit * effortFactor * marketFactor;
        } else if (weightMode === 'BIO_VOL_POTENTIAL' && aiMeta) {
          // Kombinasi 60% Beban Outlet SR + 40% Volume Bio & Peluang Outlet Gap kelurahan
          const perOutletMarketIdx = (aiMeta.volBio + aiMeta.outletGap * 0.5) / Math.max(1, aiMeta.univOut);
          computedWeight = (0.60 * srLoadUnit) + (0.40 * Math.max(0.15, perOutletMarketIdx));
        } else {
          computedWeight = weightMode === 'CH_RATIO' ? srLoadUnit : 1;
        }

        return {
          outlet: o, lat, lng,
          chType: resolveChannelKey(rawCh),
          srLoad: srLoadUnit / 100,
          maxCapLoad: maxCapUnit,
          weight: computedWeight,
          adminKey, adminLabel, shpPoly: matchedShp, aiMeta, landmassId
        };
      });

      if (adminBasis !== 'POINT') {
        const knownAdminPts = rawPoints.filter(p => Boolean(p.adminKey));
        if (knownAdminPts.length > 0) {
          rawPoints.forEach(p => {
            if (p.adminKey) return;
            let bestNear = knownAdminPts[0], bestKm = Infinity;
            for (const kp of knownAdminPts) {
              const d = haversineKm(p.lat, p.lng, kp.lat, kp.lng);
              if (d < bestKm) { bestKm = d; bestNear = kp; }
            }
            p.adminKey = bestNear.adminKey;
            p.adminLabel = bestNear.adminLabel;
            p.shpPoly = bestNear.shpPoly;
            p.aiMeta = bestNear.aiMeta;
            p.landmassId = bestNear.landmassId;
          });
        }
      }

      const unitMap = new Map();
      rawPoints.forEach((p, idx) => {
        const key = (adminBasis !== 'POINT' && p.adminKey) ? p.adminKey : `PT_${idx}`;
        if (!unitMap.has(key)) {
          unitMap.set(key, {
            key, adminLabel: p.adminLabel, shpPoly: p.shpPoly, aiMeta: p.aiMeta,
            landmassId: p.landmassId || 'LANDMASS_0',
            members: [], sumLat: 0, sumLng: 0, weight: 0, srLoad: 0, maxCapLoad: 0, cluster: 0
          });
        }
        const u = unitMap.get(key);
        u.members.push(p.outlet);
        u.sumLat += p.lat;
        u.sumLng += p.lng;
        u.weight += p.weight;
        u.srLoad += p.srLoad;
        u.maxCapLoad += p.maxCapLoad;
      });

      const atomicUnits = Array.from(unitMap.values()).map(u => {
        const cnt = u.members.length;
        return {
          ...u,
          lat: u.shpPoly ? u.shpPoly.centerLat : (u.sumLat / cnt),
          lng: u.shpPoly ? u.shpPoly.centerLng : (u.sumLng / cnt)
        };
      });

      if (isolateWater && atomicUnits.length > 1) {
        const visitedU = new Uint8Array(atomicUnits.length);
        let fallbackComp = 0;
        for (let i = 0; i < atomicUnits.length; i++) {
          if (visitedU[i]) continue;
          visitedU[i] = 1;
          const q = [i];
          const baseLm = atomicUnits[i].landmassId;
          const subTag = `${baseLm}_SUB_${fallbackComp++}`;
          atomicUnits[i].landmassId = subTag;
          let h = 0;
          while (h < q.length) {
            const cur = atomicUnits[q[h++]];
            for (let j = 0; j < atomicUnits.length; j++) {
              if (visitedU[j]) continue;
              const cand = atomicUnits[j];
              if (cand.landmassId !== baseLm) continue;
              const sameComponent = cur.shpPoly && cand.shpPoly
                ? true
                : haversineKm(cur.lat, cur.lng, cand.lat, cand.lng) <= waterGapThresholdKm;
              if (sameComponent) {
                visitedU[j] = 1;
                cand.landmassId = subTag;
                q.push(j);
              }
            }
          }
        }
      }

      const landmassGroupsMap = new Map();
      atomicUnits.forEach(u => {
        const lm = isolateWater ? u.landmassId : 'GLOBAL_LANDMASS';
        u.landmassId = lm;
        if (!landmassGroupsMap.has(lm)) landmassGroupsMap.set(lm, []);
        landmassGroupsMap.get(lm).push(u);
      });

      const landmassList = Array.from(landmassGroupsMap.entries())
        .map(([lmId, units]) => ({
          lmId,
          units,
          outletCount: units.reduce((s, u) => s + u.members.length, 0),
          totalWeight: units.reduce((s, u) => s + u.weight, 0)
        }))
        .sort((a, b) => b.totalWeight - a.totalWeight);

      const activeLandmasses = landmassList.slice(0, K);
      const overflowLandmasses = landmassList.slice(K);
      if (overflowLandmasses.length > 0 && activeLandmasses.length > 0) {
        overflowLandmasses.forEach(ov => {
          const targetPool = activeLandmasses.length > 1 ? activeLandmasses.slice(1) : activeLandmasses;
          let bestLm = targetPool[0];
          let minD = Infinity;
          const ovU = ov.units[0];
          targetPool.forEach(candLm => {
            const cU = candLm.units[0];
            const d = haversineKm(ovU.lat, ovU.lng, cU.lat, cU.lng);
            if (d < minD) { minD = d; bestLm = candLm; }
          });
          ov.units.forEach(u => { u.landmassId = bestLm.lmId; bestLm.units.push(u); });
          bestLm.outletCount += ov.outletCount;
          bestLm.totalWeight += ov.totalWeight;
        });
      }

      const quotas = activeLandmasses.map(lm => Math.min(lm.units.length, 1));
      let remainingK = K - quotas.reduce((s, q) => s + q, 0);

      while (remainingK > 0) {
        let bestIdx = -1;
        let maxLoadPerQuota = -1;
        activeLandmasses.forEach((lm, idx) => {
          if (quotas[idx] < lm.units.length) {
            const loadPerCluster = lm.totalWeight / quotas[idx];
            if (loadPerCluster > maxLoadPerQuota) {
              maxLoadPerQuota = loadPerCluster;
              bestIdx = idx;
            }
          }
        });
        if (bestIdx < 0) break;
        quotas[bestIdx]++;
        remainingK--;
      }

      const assignUnitsToClusters = (subUnits, subK, clusterOffset, lmId, isIslandZone) => {
        if (!subUnits.length || subK <= 0) return [];
        const actualK = Math.min(subUnits.length, subK);
        const sortedByLat = [...subUnits].sort((a, b) => b.lat - a.lat || a.lng - b.lng);
        const totalSubW = sortedByLat.reduce((s, u) => s + u.weight, 0);
        const subCentroids = [];
        for (let ci = 0; ci < actualK; ci++) {
          const targetCumW = ((ci + 0.5) / actualK) * totalSubW;
          let cum = 0;
          let chosenU = sortedByLat[Math.min(sortedByLat.length - 1, Math.floor(((ci + 0.5) / actualK) * sortedByLat.length))];
          for (const u of sortedByLat) {
            cum += u.weight;
            if (cum >= targetCumW) { chosenU = u; break; }
          }
          subCentroids.push({ lat: chosenU.lat, lng: chosenU.lng });
        }

        const targetW = totalSubW / actualK;
        for (let iter = 0; iter < 15; iter++) {
          const loadW = new Array(actualK).fill(0);
          const capW = new Array(actualK).fill(0);
          const scored = subUnits.map((u, idx) => {
            const friction = (useAiInfraFriction && u.aiMeta) ? (u.aiMeta.infraFriction || 1.0) : 1.0;
            const dists = subCentroids.map((c, ci) => {
              const km = haversineKm(u.lat, u.lng, c.lat, c.lng) * friction;
              const radiusPenalty = km > maxRadiusKm ? (1 + (km - maxRadiusKm) * 0.35) : 1.0;
              return { ci, d: km * radiusPenalty };
            }).sort((a, b) => a.d - b.d);
            const ratio = dists.length > 1 ? (dists[1].d / (dists[0].d || 1e-9)) : 99;
            return { idx, dists, ratio };
          }).sort((a, b) => b.ratio - a.ratio);

          for (const item of scored) {
            let assigned = false;
            const uWeight = subUnits[item.idx].weight;
            const uCap = subUnits[item.idx].maxCapLoad || 0;
            for (const cand of item.dists) {
              const withinTarget = loadW[cand.ci] + uWeight <= targetW * 1.12;
              const withinMaxCap = capW[cand.ci] + uCap <= 1.002;
              if ((withinTarget && withinMaxCap) || loadW[cand.ci] === 0) {
                subUnits[item.idx].cluster = clusterOffset + cand.ci;
                loadW[cand.ci] += uWeight;
                capW[cand.ci] += uCap;
                assigned = true;
                break;
              }
            }
            if (!assigned) {
              const fb = item.dists[0].ci;
              subUnits[item.idx].cluster = clusterOffset + fb;
              loadW[fb] += uWeight;
              capW[fb] += uCap;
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
        return subCentroids.map((c, ci) => ({
          ...c,
          globalCi: clusterOffset + ci,
          landmassId: lmId,
          zoneType: isIslandZone ? 'BOAT_ISLAND' : 'LAND'
        }));
      };

      const allCentroids = [];
      activeLandmasses.forEach((lm, idx) => {
        const isIslandZone = isolateWater && idx > 0;
        allCentroids.push(...assignUnitsToClusters(lm.units, quotas[idx], allCentroids.length, lm.lmId, isIslandZone));
      });

      const totalActiveClusters = Math.max(1, allCentroids.length);

      if (aiSt.useRealRoad && totalActiveClusters > 1 && totalActiveClusters <= 25 && adminBasis !== 'SHP_KELURAHAN') {
        const boundaryUnits = atomicUnits.filter(u => {
          const sameCentroids = allCentroids.filter(c => c.landmassId === u.landmassId);
          if (sameCentroids.length < 2) return false;
          const sortedC = sameCentroids.map(c => ({ ci: c.globalCi, d: haversineKm(u.lat, u.lng, c.lat, c.lng) })).sort((a, b) => a.d - b.d);
          return (sortedC[1].d / (sortedC[0].d || 1e-9)) < 1.32;
        }).slice(0, Math.max(0, 45 - totalActiveClusters));

        if (boundaryUnits.length > 0) {
          const roadMatrix = await fetchOsrmRoadMatrix([
            ...allCentroids.map(c => ({ lat: c.lat, lng: c.lng })),
            ...boundaryUnits.map(b => ({ lat: b.lat, lng: b.lng }))
          ]);
          if (roadMatrix) {
            boundaryUnits.forEach((bUnit, bIdx) => {
              const roadRow = roadMatrix[totalActiveClusters + bIdx];
              if (!Array.isArray(roadRow)) return;
              let bestRoadCluster = bUnit.cluster;
              let minRoadDist = typeof roadRow[bUnit.cluster] === 'number' ? roadRow[bUnit.cluster] : Infinity;

              allCentroids.forEach(c => {
                if (c.landmassId !== bUnit.landmassId) return;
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

      // Jalankan Turnamen 10-Angle Scanning + Matriks Biaya Jalan C_ij + Friksi Infra AI + 2-Opt Polish
      let winningScanAngle = '';
      if (adminBasis === 'SHP_KELURAHAN' && shpGraph) {
        const depotLat = targetOutlets.reduce((s, o) => s + Number(o.lat), 0) / targetOutlets.length;
        const depotLng = targetOutlets.reduce((s, o) => s + Number(o.lng), 0) / targetOutlets.length;
        winningScanAngle = await unifyAndBalanceClusterPolygons(atomicUnits, shpGraph, regionBounds, isolateWater, {
          sortOrder: aiSt.sortOrder,
          maxRadiusKm,
          detourBarrier,
          useRealRoad: aiSt.useRealRoad,
          useAiInfraFriction,
          depotCoord: { lat: depotLat, lng: depotLng }
        }) || '';
      }

      const prefix = String(aiSt.tagPrefix || 'CLUSTER').trim().toUpperCase();
      let rawGroups = allCentroids.map(c => {
        const groupUnits = atomicUnits.filter(u => u.cluster === c.globalCi);
        const members = groupUnits.flatMap(u => u.members);
        const srLoadSum = groupUnits.reduce((s, u) => s + (u.srLoad || 0), 0);
        const maxCapSum = groupUnits.reduce((s, u) => s + (u.maxCapLoad || 0), 0);
        const shpParts = groupUnits.map(u => u.shpPoly?.ringLatLng).filter(Boolean);
        const adminLabels = Array.from(new Set(groupUnits.filter(u => u.members.length > 0).map(u => u.adminLabel).filter(Boolean)));
        const aiSummary = summarizeClusterAiMetrics(groupUnits);
        const avgLat = members.length ? members.reduce((s, o) => s + Number(o.lat), 0) / members.length : c.lat;
        const avgLng = members.length ? members.reduce((s, o) => s + Number(o.lng), 0) / members.length : c.lng;
        return {
          members, shpParts,
          srLoadSum,
          maxCapSum,
          aiSummary,
          adminCount: adminLabels.length,
          adminNames: adminLabels.join(', '),
          siteLat: avgLat, siteLng: avgLng,
          landmassId: c.landmassId,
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

      const boundingBox = [[-90, -180], [-90, 180], [90, 180], [90, -180]];
      const landmassBoundaryMap = new Map();
      rawGroups.forEach(g => {
        if (!landmassBoundaryMap.has(g.landmassId)) {
          const lmPts = [];
          rawGroups.forEach(other => {
            if (other.landmassId === g.landmassId) other.members.forEach(o => lmPts.push([Number(o.lat), Number(o.lng)]));
          });
          if (lmPts.length >= 3) {
            landmassBoundaryMap.set(g.landmassId, expandHullMargin(computeConvexHull(lmPts), 0.009));
          }
        }
      });

      aiSt.lastWinningAngle = winningScanAngle;
      aiSt.results = rawGroups.map((grp, idx) => {
        const seqNo = idx + 1;
        const tagName = `${prefix}_${String(seqNo).padStart(2, '0')}`;
        const color = PALETTE[idx % PALETTE.length];

        let polygonParts = [];
        let dissolvedRings = [];
        let primaryPoly = [];

        const validShpParts = (grp.shpParts || []).filter(ring =>
          Array.isArray(ring) && ring.length >= 3 &&
          ring.every(pt => Array.isArray(pt) && isFinite(pt[0]) && isFinite(pt[1]) && Math.abs(pt[0]) <= 90 && Math.abs(pt[1]) <= 180)
        );

        if (validShpParts.length > 0) {
          polygonParts = validShpParts;
          dissolvedRings = extractDissolvedOuterRings(validShpParts);
          primaryPoly = [...dissolvedRings].sort((a, b) => b.length - a.length)[0];
        } else {
          let cellPoly = [...boundingBox];
          const siteA = { lat: grp.siteLat, lng: grp.siteLng };
          for (let j = 0; j < rawGroups.length; j++) {
            if (idx === j || rawGroups[j].landmassId !== grp.landmassId) continue;
            cellPoly = clipPolygonByBisector(cellPoly, siteA, { lat: rawGroups[j].siteLat, lng: rawGroups[j].siteLng });
          }
          const lmHull = landmassBoundaryMap.get(grp.landmassId);
          if (lmHull && lmHull.length >= 3 && cellPoly.length >= 3) {
            const clipped = clipPolygonByConvexBoundary(cellPoly, lmHull);
            if (clipped && clipped.length >= 3) cellPoly = clipped;
          }
          if (!cellPoly || cellPoly.length < 3) {
            const hull = computeConvexHull(grp.members.map(o => [Number(o.lat), Number(o.lng)]));
            cellPoly = (hull && hull.length >= 3)
              ? expandHullMargin(hull, 0.008)
              : Array.from({ length: 8 }, (_, k) => [grp.siteLat + Math.sin((k / 8) * Math.PI * 2) * 0.007, grp.siteLng + Math.cos((k / 8) * Math.PI * 2) * 0.007]);
          }
          primaryPoly = cellPoly;
          polygonParts = [cellPoly];
          dissolvedRings = [cellPoly];
        }

        const blockCenter = (primaryPoly && primaryPoly.length >= 3)
          ? findPolygonVisualCenter(primaryPoly)
          : { lat: grp.siteLat, lng: grp.siteLng };

        grp.members.forEach((o, mIdx) => {
          o.__aiClusterTag = tagName;
          o.__aiClusterSeq = seqNo;
          o.__aiVisitOrder = mIdx + 1;
        });

        return {
          clusterNo: seqNo, tagName, zoneKind: grp.zoneKind,
          landmassId: grp.landmassId,
          adminCount: grp.adminCount, adminNames: grp.adminNames,
          srLoadPct: Math.round((grp.srLoadSum || 0) * 100),
          maxCapPct: Math.round((grp.maxCapSum || 0) * 100),
          isOverMaxCap: (grp.maxCapSum || 0) > 1.005,
          aiSummary: grp.aiSummary,
          color, count: grp.members.length,
          centerLat: blockCenter.lat || grp.siteLat,
          centerLng: blockCenter.lng || grp.siteLng,
          polygonCoords: primaryPoly,
          dissolvedRings,
          polygonParts,
          outlets: grp.members
        };
      });

      const overCapClusters = aiSt.results.filter(r => r.isOverMaxCap);
      if (typeof showToast === 'function') {
        if (overCapClusters.length > 0) {
          showToast(
            `10-Angle Scan selesai (Pemenang: ${winningScanAngle}). ${overCapClusters.length} klaster masih > Max Cap—naikkan Index Bagi min. ke ${minSrByCap} SR.`,
            'warning'
          );
        } else if (winningScanAngle) {
          showToast(
            `10-Angle Scan + Parameter AI Optimal! Sudut pemenang: ${winningScanAngle} (Semua klaster ≤ 100% Max Cap).`,
            'success'
          );
        }
      }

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
        if (optimusEl.dataset.failedAll === '1') playOptimusSynthFallback(1.45);
        else {
          try {
            optimusEl.volume = 1.0;
            optimusEl.currentTime = 0;
            optimusEl.play().catch(() => playOptimusSynthFallback(1.45));
          } catch (_) { playOptimusSynthFallback(1.45); }
        }
      }

      const phase1Start = performance.now();
      let transformStarted = false, phase2Start = null, stayStart = null, laserLaunched = false;

      const stepCinematicSequence = (now) => {
        if (!window.__activeAiClusterMode) {
          stopAiSequenceTimeline();
          return;
        }
        const p1 = Math.min(1.0, (now - phase1Start) / 1050);

        if (p1 >= 0.62 && !transformStarted) {
          transformStarted = true;
          phase2Start = now;
          if (!aiBioAudio.muted) {
            if (transformEl.dataset.failedAll === '1') playTransformSynthFallback(1.9);
            else {
              try {
                transformEl.volume = 1.0;
                transformEl.currentTime = 0;
                transformEl.play().catch(() => playTransformSynthFallback(1.9));
              } catch (_) { playTransformSynthFallback(1.9); }
            }
          }
        }

        aiElectricFlashProgress = p1 < 1.0 ? Math.max(0.01, p1) : 0;
        if (phase2Start === null) {
          aiSequenceRafId = requestAnimationFrame(stepCinematicSequence);
          return;
        }

        const transformDurMs = (transformEl && isFinite(transformEl.duration) && transformEl.duration > 0.3)
          ? Math.min(2200, transformEl.duration * 1000) : 1850;

        if (stayStart === null) {
          const gProgress = Math.min(1.0, (now - phase2Start) / transformDurMs);
          aiBuildStageRatio = 0.03 + 0.97 * (-(Math.cos(Math.PI * gProgress) - 1) / 2);

          const stageBucket = Math.floor(aiBuildStageRatio * 20);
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
        map.on('movestart zoomstart', () => { isMapMovingNow = true; });
        map.on('moveend zoomend', () => {
          isMapMovingNow = false;
          this._reset();
          if (!aiDnaAnimRafId && window.__activeAiClusterMode && window.__aiClusterState?.previewOnMap) {
            renderStaticDnaTextureOnCanvas();
          }
        });
        map.on('move zoom viewreset resize', this._reset, this);
        this._reset();
      },
      onRemove: function(map) {
        map.off('move zoom viewreset resize', this._reset, this);
        if (this._canvas && this._canvas.parentNode) this._canvas.parentNode.removeChild(this._canvas);
        this._canvas = null;
      },
      _reset: function() {
        if (!this._map || !this._canvas) return;
        const size = this._map.getSize();
        const topLeft = this._map.containerPointToLayerPoint([0, 0]);
        L.DomUtil.setPosition(this._canvas, topLeft);
        this._canvas.width = size.x;
        this._canvas.height = size.y;
        if (!aiDnaAnimRafId && window.__activeAiClusterMode && window.__aiClusterState?.previewOnMap) {
          renderStaticDnaTextureOnCanvas();
        }
      }
    });

    aiDnaCanvasLayer = new DnaOverlay();
    aiDnaCanvasLayer.addTo(gojekMap);
    return aiDnaCanvasLayer;
  }

  function drawShortElectricBlastOverlay(ctx, w, h, results, progress) {
    if (!results || !results.length || progress <= 0 || progress >= 1) return;
    const allPx = [];
    results.forEach(c => getClusterDissolvedRings(c).forEach(part => part.forEach(ll => allPx.push(gojekMap.latLngToContainerPoint([ll[0], ll[1]])))));
    if (!allPx.length) return;

    const minX = Math.min(...allPx.map(p => p.x)), maxX = Math.max(...allPx.map(p => p.x));
    const minY = Math.min(...allPx.map(p => p.y)), maxY = Math.max(...allPx.map(p => p.y));
    const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5;
    const regionDiag = Math.max(240, Math.hypot(maxX - minX, maxY - minY) * 1.15);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const isBlast = progress >= 0.52;
    const chargeT = Math.min(1, progress / 0.52);
    const decayT = isBlast ? (progress - 0.52) / 0.48 : 0;
    const radius = isBlast ? (regionDiag * 0.35 + Math.pow(decayT, 0.55) * regionDiag * 1.1) : (12 + Math.pow(chargeT, 1.9) * regionDiag * 0.34);
    const alpha = isBlast ? Math.max(0, 1.0 - Math.pow(decayT, 1.35)) : (0.4 + chargeT * 0.6);

    if (isBlast && decayT < 0.45) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.sin((decayT / 0.45) * Math.PI) * 0.72})`;
      ctx.fillRect(0, 0, w, h);
    }

    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, Math.max(8, radius));
    grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, alpha * 1.1)})`);
    grad.addColorStop(0.35, `rgba(56, 189, 248, ${0.75 * alpha})`);
    grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  function drawDigitalPrinterLaserOverlay(ctx, results, laserState) {
    if (!laserState || !results || !results[laserState.targetIdx]) return;
    const targetCluster = results[laserState.targetIdx];
    const progress = Math.max(0.01, Math.min(0.99, laserState.progress));

    let sumLat = 0, sumLng = 0;
    results.forEach(r => { sumLat += r.centerLat; sumLng += r.centerLng; });
    const centerPt = gojekMap.latLngToContainerPoint([sumLat / results.length, sumLng / results.length]);
    const emitterX = centerPt.x;
    const emitterY = centerPt.y - 45;

    const parts = getClusterDissolvedRings(targetCluster).filter(p => Array.isArray(p) && p.length >= 3);
    if (!parts.length) return;

    const partFloat = progress * parts.length;
    const activePartIdx = Math.min(parts.length - 1, Math.floor(partFloat));
    const localProgress = Math.max(0.02, Math.min(0.99, partFloat - activePartIdx));
    const activePoly = parts[activePartIdx];

    const basePts = activePoly.map(ll => gojekMap.latLngToContainerPoint([ll[0], ll[1]]));
    const totalEdges = basePts.length;
    const headFloat = localProgress * totalEdges;
    const edgeIdx = Math.min(totalEdges - 1, Math.floor(headFloat));
    const edgeFrac = headFloat - edgeIdx;

    const pA = basePts[edgeIdx];
    const pB = basePts[(edgeIdx + 1) % totalEdges];
    const zLift = Math.sin(localProgress * Math.PI) * 22;
    const headBaseX = pA.x + (pB.x - pA.x) * edgeFrac;
    const headBaseY = pA.y + (pB.y - pA.y) * edgeFrac;
    const headTopX = headBaseX;
    const headTopY = headBaseY - zLift;
    const pulseAlpha = Math.sin(localProgress * Math.PI * 0.94 + 0.10);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let pIdx = 0; pIdx < activePartIdx; pIdx++) {
      const donePts = parts[pIdx].map(ll => gojekMap.latLngToContainerPoint([ll[0], ll[1]]));
      ctx.beginPath();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.globalAlpha = 0.72;
      donePts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.closePath();
      ctx.stroke();
    }

    if (zLift > 1.5) {
      ctx.beginPath();
      ctx.moveTo(basePts[0].x, basePts[0].y);
      for (let i = 1; i <= edgeIdx; i++) ctx.lineTo(basePts[i].x, basePts[i].y);
      ctx.lineTo(headBaseX, headBaseY);
      ctx.lineTo(headTopX, headTopY);
      for (let i = edgeIdx; i >= 0; i--) ctx.lineTo(basePts[i].x, basePts[i].y - zLift);
      ctx.closePath();

      const wallGrad = ctx.createLinearGradient(0, headTopY, 0, headBaseY + 12);
      wallGrad.addColorStop(0, '#ffffff');
      wallGrad.addColorStop(0.35, targetCluster.color);
      wallGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = wallGrad;
      ctx.globalAlpha = 0.28 * pulseAlpha;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.strokeStyle = targetCluster.color;
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = 0.85;
    ctx.moveTo(basePts[0].x, basePts[0].y - zLift);
    for (let i = 1; i <= edgeIdx; i++) ctx.lineTo(basePts[i].x, basePts[i].y - zLift);
    ctx.lineTo(headTopX, headTopY);
    ctx.stroke();

    const pillarStep = Math.max(1, Math.floor(totalEdges / 12));
    for (let i = 0; i <= edgeIdx; i += pillarStep) {
      ctx.beginPath();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.1;
      ctx.globalAlpha = 0.55 * pulseAlpha;
      ctx.moveTo(basePts[i].x, basePts[i].y);
      ctx.lineTo(basePts[i].x, basePts[i].y - zLift);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.globalAlpha = 0.95;
    ctx.moveTo(basePts[0].x, basePts[0].y);
    for (let i = 1; i <= edgeIdx; i++) ctx.lineTo(basePts[i].x, basePts[i].y);
    ctx.lineTo(headBaseX, headBaseY);
    ctx.stroke();

    [
      { dx: -18, dy: -8, width: 1.5, color: '#38bdf8' },
      { dx: 0, dy: -16, width: 3.4, color: targetCluster.color },
      { dx: 18, dy: -8, width: 1.5, color: '#a855f7' }
    ].forEach(b => {
      const ox = emitterX + b.dx, oy = emitterY + b.dy;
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

    ctx.beginPath();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4 * pulseAlpha;
    ctx.globalAlpha = 0.95;
    ctx.moveTo(headTopX, headTopY);
    ctx.lineTo(headBaseX, headBaseY);
    ctx.stroke();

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

    ctx.restore();
  }

  function drawRedXrayScannerOverlay(ctx, results, progress) {
    if (!results || !results.length || progress <= 0 || progress >= 1) return;
    const allPx = [];
    results.forEach(c => getClusterDissolvedRings(c).forEach(part => part.forEach(ll => allPx.push(gojekMap.latLngToContainerPoint([ll[0], ll[1]])))));
    if (!allPx.length) return;

    const minX = Math.min(...allPx.map(p => p.x)), maxX = Math.max(...allPx.map(p => p.x));
    const minY = Math.min(...allPx.map(p => p.y)), maxY = Math.max(...allPx.map(p => p.y));
    const polyW = Math.max(40, maxX - minX), polyH = Math.max(40, maxY - minY);

    const intensity = Math.pow(Math.sin(progress * Math.PI), 0.78);
    const sweepPos = -0.22 + progress * 1.44;
    const x1 = minX + (sweepPos - 0.24) * polyW;
    const x2 = minX + (sweepPos + 0.24) * polyW;
    const flareX = minX + sweepPos * polyW;

    ctx.save();
    ctx.beginPath();
    results.forEach(c => getClusterDissolvedRings(c).forEach(poly => {
      if (!poly || poly.length < 3) return;
      poly.forEach((ll, i) => {
        const pt = gojekMap.latLngToContainerPoint([ll[0], ll[1]]);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
    }));
    ctx.clip();

    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(239, 68, 68, ${0.18 * intensity})`;
    ctx.fillRect(minX, minY, polyW, polyH);

    const xrayGrad = ctx.createLinearGradient(x1, minY, x2, minY + polyH * 0.28);
    xrayGrad.addColorStop(0, 'rgba(220, 38, 38, 0)');
    xrayGrad.addColorStop(0.25, `rgba(239, 68, 68, ${0.52 * intensity})`);
    xrayGrad.addColorStop(0.50, `rgba(255, 255, 255, ${1.0 * intensity})`);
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
      const hasOngoingEffect = aiSequenceRafId !== null || aiCameraTourActive || aiFinaleXrayRafId !== null;

      if (!aiSt || !aiSt.previewOnMap || !aiSt.results || aiSt.results.length === 0 || !hasOngoingEffect || !aiDnaCanvasLayer || !aiDnaCanvasLayer._canvas || !gojekMap) {
        stopAiPolygonDnaAnimation();
        return;
      }

      if (isMapMovingNow) {
        aiDnaAnimRafId = requestAnimationFrame(renderDnaFrame);
        return;
      }

      const canvas = aiDnaCanvasLayer._canvas;
      const ctx = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      dnaPhase += 0.065;

      if (aiElectricFlashProgress > 0 && aiElectricFlashProgress < 1) {
        drawShortElectricBlastOverlay(ctx, w, h, aiSt.results, aiElectricFlashProgress);
      }

      if (aiBuildStageRatio > 0) {
        const stageRatio = Math.max(0.03, Math.min(1.0, aiBuildStageRatio));
        aiSt.results.forEach((c, idx) => {
          if (!isClusterIndexVisibleInRenderMode(idx)) return;
          const rings = getClusterDissolvedRings(c);
          if (!rings.length) return;

          const isLaserTarget = aiLaserBeamState && aiLaserBeamState.targetIdx === idx;
          const localScale = isLaserTarget ? Math.min(1.0, 0.20 + 0.80 * aiLaserBeamState.progress) : stageRatio;

          const allPts = [];
          ctx.save();
          ctx.beginPath();
          rings.forEach(rawPoly => {
            if (!Array.isArray(rawPoly) || rawPoly.length < 3) return;
            const poly = scalePolygonFromCenter(rawPoly, c.centerLat, c.centerLng, localScale);
            poly.forEach((ll, i) => {
              const p = gojekMap.latLngToContainerPoint([ll[0], ll[1]]);
              allPts.push(p);
              if (i === 0) ctx.moveTo(p.x, p.y);
              else ctx.lineTo(p.x, p.y);
            });
            ctx.closePath();
          });

          if (!allPts.length) { ctx.restore(); return; }
          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
          allPts.forEach(p => {
            if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
            if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
          });
          if (maxX < 0 || minX > w || maxY < 0 || minY > h) { ctx.restore(); return; }

          const boxW = Math.max(12, maxX - minX), boxH = Math.max(12, maxY - minY);
          ctx.clip();

          ctx.fillStyle = c.color;
          ctx.globalAlpha = isLaserTarget ? 0.22 : 0.14;
          ctx.fillRect(minX, minY, boxW, boxH);

          const rowSpacing = Math.max(22, Math.min(34, boxH / 4));
          const rowCount = Math.max(2, Math.ceil(boxH / rowSpacing) + 1);
          const amp = rowSpacing * 0.42;
          const freq = (Math.PI * 2.4) / Math.max(70, boxW * 0.55);

          for (let r = 0; r < rowCount; r++) {
            const rowCenterY = minY + (r + 0.4) * rowSpacing;
            const rowPhase = dnaPhase + idx * 0.8 + r * 0.65;

            ctx.beginPath();
            ctx.strokeStyle = c.color;
            ctx.lineWidth = isLaserTarget ? 2.0 : 1.4;
            ctx.globalAlpha = isLaserTarget ? 0.88 : 0.60;
            for (let x = minX; x <= maxX; x += 6) {
              const y1 = rowCenterY + Math.sin((x - minX) * freq + rowPhase) * amp;
              if (x === minX) ctx.moveTo(x, y1);
              else ctx.lineTo(x, y1);
            }
            ctx.stroke();

            ctx.beginPath();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = isLaserTarget ? 1.4 : 1.0;
            ctx.globalAlpha = isLaserTarget ? 0.70 : 0.44;
            for (let x = minX; x <= maxX; x += 6) {
              const y2 = rowCenterY + Math.sin((x - minX) * freq + rowPhase + Math.PI) * amp;
              if (x === minX) ctx.moveTo(x, y2);
              else ctx.lineTo(x, y2);
            }
            ctx.stroke();
          }
          ctx.restore();
        });
      }

      if (aiLaserBeamState) drawDigitalPrinterLaserOverlay(ctx, aiSt.results, aiLaserBeamState);
      if (aiRedXrayProgress > 0 && aiRedXrayProgress < 1) drawRedXrayScannerOverlay(ctx, aiSt.results, aiRedXrayProgress);

      aiDnaAnimRafId = requestAnimationFrame(renderDnaFrame);
    };

    aiDnaAnimRafId = requestAnimationFrame(renderDnaFrame);
  }

  function getAllClustersBounds() {
    const aiSt = window.__aiClusterState;
    if (!aiSt || !aiSt.results || aiSt.results.length === 0) return null;
    const allPts = [];
    aiSt.results.forEach(c => {
      const rings = getClusterDissolvedRings(c);
      if (rings.length > 0) {
        rings.forEach(p => p.forEach(ll => {
          if (Array.isArray(ll) && isFinite(ll[0]) && isFinite(ll[1])) allPts.push([ll[0], ll[1]]);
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
    const shiftedCenter = gojekMap.unproject(L.point(centerPx.x + panelW * 0.45 + extraX, centerPx.y + extraY), targetZoom);

    gojekMap.flyTo(shiftedCenter, targetZoom, { duration: durationSec, easeLinearity: 0.32 });
    setTimeout(() => { if (gojekMap) gojekMap.options.zoomSnap = prevSnap || 1; }, Math.round(durationSec * 1000) + 120);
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
    if (aiCameraTourTimer) { clearTimeout(aiCameraTourTimer); aiCameraTourTimer = null; }
    window.removeEventListener('mousemove', onUserInterruptCameraTour, true);
    window.removeEventListener('mousedown', onUserInterruptCameraTour, true);
    window.removeEventListener('touchstart', onUserInterruptCameraTour, true);
    window.removeEventListener('wheel', onUserInterruptCameraTour, true);
    window.removeEventListener('keydown', onUserInterruptCameraTour, true);
    stopAiPolygonDnaAnimation();

    if (window.__activeAiClusterMode && window.__aiClusterState?.previewOnMap) renderAiClustersOnMap();
    if (!silent && typeof showToast === 'function') showToast('Koreografi 4D printing dihentikan.', 'info');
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

    if (aiFinaleXrayRafId) { cancelAnimationFrame(aiFinaleXrayRafId); aiFinaleXrayRafId = null; }

    const whooshEl = getWhooshCinematicAudioElement();
    const fallbackMs = 1500;
    let lockedDurationMs = (whooshEl && isFinite(whooshEl.duration) && whooshEl.duration > 0.25) ? whooshEl.duration * 1000 : fallbackMs;
    let audioStartedAt = performance.now();
    let zoomPulseScheduled = false;

    const triggerUnifiedCameraMotion = (totalMs) => {
      if (zoomPulseScheduled) return;
      zoomPulseScheduled = true;
      window.fitAllAiClustersExtent(Math.max(0.32, (totalMs * 0.42) / 1000), -0.22, { x: 0, y: -4 });
      setTimeout(() => {
        if (!window.__activeAiClusterMode) return;
        window.fitAllAiClustersExtent(Math.max(0.45, (totalMs * 0.55) / 1000), 0, { x: 0, y: 0 });
      }, Math.round(totalMs * 0.42));
    };

    const beginUnifiedFinaleLoop = () => {
      audioStartedAt = performance.now();
      if (whooshEl && isFinite(whooshEl.duration) && whooshEl.duration > 0.25) lockedDurationMs = whooshEl.duration * 1000;
      triggerUnifiedCameraMotion(lockedDurationMs);

      const stepUnifiedFinale = (now) => {
        if (!window.__activeAiClusterMode) {
          aiRedXrayProgress = 0;
          aiFinaleXrayRafId = null;
          stopAiPolygonDnaAnimation();
          return;
        }
        let rawP = (whooshEl && !aiBioAudio.muted && whooshEl.dataset.failedAll !== '1' && !whooshEl.paused && whooshEl.duration > 0.2)
          ? (whooshEl.currentTime / whooshEl.duration)
          : ((now - audioStartedAt) / lockedDurationMs);

        if (rawP < 1.0 && !(whooshEl && whooshEl.ended)) {
          aiRedXrayProgress = Math.max(0.01, Math.min(0.99, rawP < 0.5 ? 4 * rawP * rawP * rawP : 1 - Math.pow(-2 * rawP + 2, 3) / 2));
          aiFinaleXrayRafId = requestAnimationFrame(stepUnifiedFinale);
        } else {
          aiRedXrayProgress = 0;
          aiFinaleXrayRafId = null;
          stopAiPolygonDnaAnimation();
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
      beginUnifiedFinaleLoop();
      whooshEl.play().catch(() => playWhooshSynthFallback(fallbackMs / 1000));
    } catch (_) {
      playWhooshSynthFallback(fallbackMs / 1000);
      beginUnifiedFinaleLoop();
    }
  }

  window.startAiClusterCameraTour = function() {
    const aiSt = window.__aiClusterState;
    if (!aiSt || !aiSt.results || aiSt.results.length === 0 || !gojekMap) return;

    window.stopAiClusterCameraTour(true);
    if (!aiSt.previewOnMap) window.toggleAiClusterMapPreview(true);

    aiCameraTourActive = true;
    aiCameraTourIndex = 0;
    aiPolygonRenderMode = 'built_up_to';
    aiBuiltMaxIndex = -1;
    renderAiClustersOnMap();
    startAiPolygonDnaAnimation();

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
      window.fitAllAiClustersExtent(stepIntervalMs / 920, (idx % 2 === 0) ? -0.14 : 0.0, {
        x: Math.round(Math.cos(angle) * 8), y: Math.round(Math.sin(angle) * 6)
      });

      const laserStart = performance.now();
      const stepLaserPrint = (now) => {
        if (!aiCameraTourActive) { aiLaserBeamState = null; return; }
        const rawP = Math.min(1.0, (now - laserStart) / stepIntervalMs);
        if (rawP < 1.0) {
          aiLaserBeamState = { targetIdx: idx, progress: 1 - Math.pow(1 - rawP, 3) };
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
        if (window.__activeAiClusterMode && window.__aiClusterState?.previewOnMap) renderAiClustersOnMap();
      });
    }

    const aiSt = window.__aiClusterState;
    if (!aiSt || !aiSt.previewOnMap || aiBuildStageRatio <= 0) return;

    const stageRatio = Math.max(0.03, Math.min(1.0, aiBuildStageRatio));
    const stagePct = Math.round(stageRatio * 100);
    const placedLabels = [];
    const fmtId = (v, d = 1) => (typeof v === 'number' ? v.toLocaleString('id-ID', { maximumFractionDigits: d }) : '-');

    (aiSt.results || []).forEach((c, idx) => {
      if (!isClusterIndexVisibleInRenderMode(idx)) return;
      const rings = getClusterDissolvedRings(c);
      const allScreenPts = [];
      const aiSum = c.aiSummary || {};

      rings.forEach(rawRing => {
        if (!Array.isArray(rawRing) || rawRing.length < 3) return;
        const cleanRing = rawRing.filter(ll => Array.isArray(ll) && isFinite(ll[0]) && isFinite(ll[1]));
        if (cleanRing.length < 3) return;

        const poly = scalePolygonFromCenter(cleanRing, c.centerLat, c.centerLng, stageRatio);
        try {
          const polyLayer = L.polygon(poly, {
            color: c.color,
            weight: (aiPolygonRenderMode === 'built_up_to' && idx === aiBuiltMaxIndex) ? 3.2 : 2.5,
            dashArray: stagePct < 100 ? '4, 4' : (c.zoneKind === 'BOAT_ISLAND' || aiSum.dominantInfra === 'Poor' ? '6, 3' : null),
            opacity: 0.98,
            fillColor: c.color,
            fillOpacity: 0.14,
            lineJoin: 'round',
            interactive: stagePct >= 100
          }).addTo(aiClusterOverlayLayer);

          // Popup detail parameter lapangan saat klaster diklik setelah render selesai
          if (stagePct >= 100 && aiSum.hasAiData) {
            polyLayer.bindPopup(`
              <div style="font-family:sans-serif;font-size:11.5px;min-width:225px;line-height:1.45;color:#0f172a;">
                <div style="font-weight:800;font-size:13px;border-bottom:2px solid ${c.color};padding-bottom:3px;margin-bottom:5px;">
                  #${c.clusterNo} ${c.tagName} (${c.count} Outlet)
                </div>
                <div><b>Daya Tarik / Infra:</b> ${aiSum.dominantAttr} / <b>${aiSum.dominantInfra}</b></div>
                <div><b>Cakupan Wilayah:</b> ${aiSum.kelCount} Kelurahan (${c.maxCapPct}% Cap)</div>
                <hr style="border:0;border-top:1px solid #e2e8f0;margin:5px 0;"/>
                <div><b>Populasi / Perokok:</b> ${fmtId(aiSum.pop, 0)} / ${fmtId(aiSum.smkPop, 0)} (${aiSum.smokerRatePct}%)</div>
                <div><b>Univ / Cov / Gap Out:</b> ${fmtId(aiSum.univOut)} / ${fmtId(aiSum.covPlan)} / <b>${fmtId(aiSum.outletGap)}</b></div>
                <div><b>Total Vol Bio:</b> <b>${fmtId(aiSum.volBio, 2)}</b> (T1: ${fmtId(aiSum.tier1, 2)} | T2: ${fmtId(aiSum.tier2, 2)})</div>
                <div><b>Segmen:</b> FF ${fmtId(aiSum.skmFf, 2)} | LTLN ${fmtId(aiSum.skmLtln, 2)} | HYB ${fmtId(aiSum.skmHyb, 2)} | SKT ${fmtId(aiSum.skt, 2)}</div>
                <div><b>Kompetitor:</b> HMS ${fmtId(aiSum.hms, 2)} | Djarum ${fmtId(aiSum.djarum, 2)} | GG ${fmtId(aiSum.gg, 2)}</div>
              </div>
            `);
          }

          poly.forEach(ll => allScreenPts.push(gojekMap.latLngToContainerPoint([ll[0], ll[1]])));
        } catch (_) {}
      });

      let polyScreenW = 96;
      if (allScreenPts.length >= 3) {
        const xs = allScreenPts.map(p => p.x);
        polyScreenW = Math.max(28, Math.max(...xs) - Math.min(...xs));
      }
      if (!isFinite(c.centerLat) || !isFinite(c.centerLng)) return;

      let anchorPx = gojekMap.latLngToContainerPoint([c.centerLat, c.centerLng]);
      for (const prevPx of placedLabels) {
        if (Math.abs(anchorPx.x - prevPx.x) < 75 && Math.abs(anchorPx.y - prevPx.y) < 18) {
          anchorPx = L.point(anchorPx.x, prevPx.y + 19);
        }
      }
      placedLabels.push(anchorPx);
      const labelLatLng = gojekMap.containerPointToLatLng(anchorPx);

      const maxLabelW = Math.max(48, Math.min(132, Math.floor(polyScreenW * 0.75)));
      const scaleRatio = Math.max(0.58, Math.min(1.0, maxLabelW / 120));
      const zoneIcon = c.zoneKind === 'BOAT_ISLAND' ? '⛴️ ' : (aiSum.dominantInfra === 'Poor' ? '⚠️ ' : '');
      const labelText = stagePct < 100 ? `#${c.clusterNo} ${stagePct}%` : `${zoneIcon}#${c.clusterNo} ${c.tagName} (${c.count})`;

      const tagIcon = L.divIcon({
        className: 'ai-cluster-tag-badge',
        iconSize: [maxLabelW, 20],
        iconAnchor: [Math.round(maxLabelW / 2), 10],
        html: `<div style="width:${maxLabelW}px;margin:0 auto;background:rgba(15,23,42,0.82);color:#ffffff;border:1.4px solid ${c.color};border-radius:999px;padding:${Math.max(0.8, 1.5 * scaleRatio).toFixed(1)}px ${Math.max(4, 6 * scaleRatio).toFixed(1)}px;font-size:${(8.5 * scaleRatio).toFixed(1)}px;font-weight:800;text-align:center;line-height:1.15;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,0.45);pointer-events:none;">
          ${labelText}
        </div>`
      });
      L.marker(labelLatLng, { icon: tagIcon, interactive: false, zIndexOffset: 960 }).addTo(aiClusterOverlayLayer);
    });

    if (!aiDnaAnimRafId && stagePct === 100) {
      renderStaticDnaTextureOnCanvas();
    }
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
    const rings = getClusterDissolvedRings(c);
    const polyPts = rings.length > 0
      ? rings.flat().filter(ll => Array.isArray(ll) && isFinite(ll[0]) && isFinite(ll[1]))
      : c.outlets.map(o => [Number(o.lat), Number(o.lng)]);
    const bounds = L.latLngBounds(polyPts);
    if (bounds.isValid()) {
      gojekMap.flyToBounds(bounds, { paddingTopLeft: [36, 44], paddingBottomRight: [panelW + 36, 36], maxZoom: 16, duration: 0.70 });
    }
  };

  window.onAiClusterFilterChanged = function() {
    window.stopAiClusterCameraTour(true);
    stopAiSequenceTimeline();
    window.__activeAiClusterMode = false;
    if (window.__aiClusterState) {
      window.__aiClusterState.results = [];
      window.__aiClusterState.lastWinningAngle = '';
    }
    if (aiClusterOverlayLayer) aiClusterOverlayLayer.clearLayers();
    stopAiPolygonDnaAnimation();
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
          gojekMap.flyToBounds(b, { paddingTopLeft: [24, 28], paddingBottomRight: [panelW + 24, 24], maxZoom: 16, duration: 0.55 });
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
      window.__aiClusterState.lastWinningAngle = '';
      window.__aiClusterState.results = [];
      window.__aiClusterState.previewOnMap = true;
    }
    if (aiClusterOverlayLayer) aiClusterOverlayLayer.clearLayers();
    stopAiPolygonDnaAnimation();
    (state.outlets || []).forEach(o => {
      delete o.__aiClusterTag;
      delete o.__aiClusterSeq;
      delete o.__aiVisitOrder;
    });
    if (!silent) window.renderQgisStyleTabBody();
    if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
  };

  window.applyAiClustersToDatabase = async function() {
    window.stopAiClusterCameraTour(true);
    stopAiSequenceTimeline();
    const aiSt = window.__aiClusterState;
    if (!aiSt || !aiSt.results.length) return;

    const { getInquiryHeaders, getInquiryColIdx, getInquiryCellValue } = core();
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
        if (!Array.isArray(o.rawRow)) o.rawRow = headers.map((h, i) => getInquiryCellValue(o, h, i));
        if (o.rawRow.length >= 81 && cIdx >= 0) o.rawRow[cIdx] = c.tagName;
        else if (cIdx - 1 >= 0) o.rawRow[cIdx - 1] = c.tagName;

        if (colUpper === 'REG' || colUpper === 'REGION') o.reg = c.tagName;
        else if (colUpper === 'WH') o.wh = c.tagName;
        else if (colUpper === 'AMO') o.amo = c.tagName;
        else if (colUpper === 'CH' || colUpper === 'CHANNEL' || colUpper === 'CAT CH') { o.channel = c.tagName; o.category = c.tagName; }

        if (!o.__dirtyCols) o.__dirtyCols = new Set();
        o.__dirtyCols.add(targetCol);
      });
    });

    await window.saveBulkAttributeChangesToServer();
    window.clearAiClusterOverlay();
  };




// =========================================================================
  // AI LIVE TRAFFIC & MARKET POTENTIAL HEATMAP ENGINE
  // Skema Warna: Hijau (High) -> Biru (Medium) -> Kuning (Low) -> Merah (Very Low)
  // =========================================================================
  let aiLiveTrafficTileLayer = null;
  let aiThermalHeatCanvasLayer = null;

  function getRealtimeDiurnalTrafficFactor() {
    const now = new Date();
    const hour = now.getHours() + now.getMinutes() / 60;
    if ((hour >= 7.0 && hour <= 9.5) || (hour >= 16.5 && hour <= 20.5)) return 1.00;
    if (hour > 9.5 && hour < 16.5) return 0.88;
    if ((hour >= 5.5 && hour < 7.0) || (hour > 20.5 && hour <= 22.5)) return 0.68;
    return 0.45;
  }

  function renderThermalHeatmapCanvas() {
    if (!aiThermalHeatCanvasLayer || !aiThermalHeatCanvasLayer._canvas || typeof gojekMap === 'undefined' || !gojekMap) return;
    const aiSt = window.__aiClusterState || {};
    const canvas = aiThermalHeatCanvasLayer._canvas;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (!aiSt.showThermalHeatmap && !aiSt.showLiveRoadTraffic) return;

    const heatMode = aiSt.thermalHeatMode || 'LIVE_TRAFFIC_AI';
    const zoom = gojekMap.getZoom();
    // Radius adaptif terhadap zoom agar tidak bertumpuk berlebihan saat zoom out provinsi
    const radiusPx = zoom <= 8
      ? 14
      : (zoom <= 10 ? Math.round(14 + (zoom - 8) * 6) : Math.min(58, Math.round(26 + (zoom - 10) * 6.5)));
    const overlapDamp = zoom <= 9 ? 0.58 : (zoom <= 11 ? 0.78 : 1.0);
    const timeMult = getRealtimeDiurnalTrafficFactor();

    const polys = window.__qmapsKelurahanCache?.polygons || [];
    const outlets = Array.isArray(state.outlets) ? state.outlets : [];

    const outletCountByPolyId = new Map();
    let maxOutletInPoly = 1;
    outlets.forEach(o => {
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return;
      if (typeof window.isQgisCategoryVisible === 'function' && !window.isQgisCategoryVisible(o)) return;
      const sp = o.__matchedShpPoly || (polys.length ? findShpPolygonForOutlet(o, polys) : null);
      if (sp) {
        const nextCnt = (outletCountByPolyId.get(sp.id) || 0) + 1;
        outletCountByPolyId.set(sp.id, nextCnt);
        if (nextCnt > maxOutletInPoly) maxOutletInPoly = nextCnt;
      }
    });

    const maxPop = polys.reduce((m, p) => Math.max(m, p.aiMeta?.pop || 0), 1);
    const maxVol = polys.reduce((m, p) => Math.max(m, p.aiMeta?.volBio || 0), 1);
    const heatNodes = [];

    if (polys.length > 0) {
      polys.forEach(sp => {
        const m = sp.aiMeta;
        if (!m) return;

        const normPop = Math.min(1.0, Math.sqrt(m.pop / maxPop) * 1.15);
        const normAttr = (m.attrScore || 1) / 4.0;
        const normInfra = m.infra === 'Good' ? 1.0 : (m.infra === 'Medium' ? 0.65 : 0.28);
        const normZone = m.zone === 'Urban' ? 1.0 : 0.52;
        const outCnt = outletCountByPolyId.get(sp.id) || 0;
        const normOutlet = outCnt > 0 ? Math.min(1.0, Math.sqrt(outCnt / maxOutletInPoly) * 1.2) : 0.12;

        let score = 0;
        if (heatMode === 'LIVE_TRAFFIC_AI') {
          const baseIndex =
            0.32 * normPop +
            0.28 * normAttr +
            0.20 * normOutlet +
            0.12 * normInfra +
            0.08 * normZone;
          score = Math.min(1.0, Math.max(0.06, baseIndex * (0.65 + 0.35 * timeMult)));
        } else if (heatMode === 'POP_ATTR_ONLY') {
          score = Math.min(1.0, Math.max(0.06, 0.55 * normPop + 0.45 * normAttr));
        } else if (heatMode === 'MARKET_VOL') {
          score = Math.min(1.0, Math.max(0.06, Math.sqrt((m.volBio || 0) / maxVol) * 1.15));
        }

        heatNodes.push({ lat: sp.centerLat, lng: sp.centerLng, score });
      });
    }

    if (heatMode === 'LIVE_TRAFFIC_AI' && outlets.length > 0) {
      const step = Math.max(1, Math.floor(outlets.length / 850));
      for (let i = 0; i < outlets.length; i += step) {
        const o = outlets[i];
        if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) continue;
        if (typeof window.isQgisCategoryVisible === 'function' && !window.isQgisCategoryVisible(o)) continue;
        const m = o.__kelAiMeta;
        const localBoost = m
          ? Math.min(1.0, (0.45 * ((m.attrScore || 2) / 4) + 0.35 * Math.min(1, (m.pop || 500) / 5000) + 0.20) * timeMult)
          : 0.55 * timeMult;
        heatNodes.push({ lat: Number(o.lat), lng: Number(o.lng), score: localBoost, isPoint: true });
      }
    }

    if (!heatNodes.length) return;

    const offCanvas = document.createElement('canvas');
    offCanvas.width = w;
    offCanvas.height = h;
    const offCtx = offCanvas.getContext('2d');

    heatNodes.forEach(pt => {
      const px = gojekMap.latLngToContainerPoint([pt.lat, pt.lng]);
      const r = pt.isPoint ? Math.max(8, radiusPx * 0.46) : radiusPx;
      if (px.x < -r || px.x > w + r || px.y < -r || px.y > h + r) return;

      const alpha = (pt.isPoint
        ? Math.max(0.04, Math.min(0.20, pt.score * 0.18))
        : Math.max(0.10, Math.min(0.62, pt.score * 0.60))) * overlapDamp;

      const grad = offCtx.createRadialGradient(px.x, px.y, 1, px.x, px.y, r);
      grad.addColorStop(0, `rgba(0, 0, 0, ${alpha})`);
      grad.addColorStop(0.55, `rgba(0, 0, 0, ${alpha * 0.48})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      offCtx.fillStyle = grad;
      offCtx.beginPath();
      offCtx.arc(px.x, px.y, r, 0, Math.PI * 2);
      offCtx.fill();
    });

    // Colorize: Merah (Very Low) -> Kuning (Low) -> Biru (Medium) -> Hijau (High)
    const imgData = offCtx.getImageData(0, 0, w, h);
    const data = imgData.data;

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 8) {
        data[i + 3] = 0;
        continue;
      }

      const norm = Math.min(1.0, a / 185);
      let r = 0, g = 0, b = 0;

      if (norm < 0.28) {
        // VERY LOW -> MERAH (#EF4444) ke Kuning
        const k = norm / 0.28;
        r = Math.round(239 - k * 5);
        g = Math.round(68 + k * 111);
        b = Math.round(68 - k * 60);
      } else if (norm < 0.54) {
        // LOW -> KUNING (#EAB308) ke Biru
        const k = (norm - 0.28) / 0.26;
        r = Math.round(234 * (1 - k) + 56 * k);
        g = Math.round(179 * (1 - k) + 189 * k);
        b = Math.round(8 * (1 - k) + 248 * k);
      } else if (norm < 0.78) {
        // MEDIUM -> BIRU (#38BDF8) ke Hijau
        const k = (norm - 0.54) / 0.24;
        r = Math.round(56 * (1 - k) + 34 * k);
        g = Math.round(189 * (1 - k) + 197 * k);
        b = Math.round(248 * (1 - k) + 94 * k);
      } else {
        // HIGH -> HIJAU (#22C55E -> #16A34A)
        const k = (norm - 0.78) / 0.22;
        r = Math.round(34 - k * 12);
        g = Math.round(197 + k * 25);
        b = Math.round(94 - k * 20);
      }

      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = Math.round(Math.min(195, Math.max(50, a * 1.22)));
    }

    ctx.putImageData(imgData, 0, 0);
  }

  function ensureThermalHeatCanvasLayer() {
    if (typeof gojekMap === 'undefined' || !gojekMap) return null;
    if (aiThermalHeatCanvasLayer && gojekMap.hasLayer(aiThermalHeatCanvasLayer)) return aiThermalHeatCanvasLayer;

    const HeatOverlay = L.Layer.extend({
      onAdd: function(map) {
        this._map = map;
        const canvas = L.DomUtil.create('canvas', 'ai-thermal-heatmap-canvas leaflet-zoom-animated');
        canvas.style.pointerEvents = 'none';
        canvas.style.position = 'absolute';
        canvas.style.top = '0';
        canvas.style.left = '0';
        canvas.style.zIndex = '425';
        this._canvas = canvas;
        map.getPanes().overlayPane.appendChild(canvas);
        map.on('moveend zoomend viewreset resize', this._reset, this);
        this._reset();
      },
      onRemove: function(map) {
        map.off('moveend zoomend viewreset resize', this._reset, this);
        if (this._canvas && this._canvas.parentNode) this._canvas.parentNode.removeChild(this._canvas);
        this._canvas = null;
      },
      _reset: function() {
        if (!this._map || !this._canvas) return;
        const size = this._map.getSize();
        const topLeft = this._map.containerPointToLayerPoint([0, 0]);
        L.DomUtil.setPosition(this._canvas, topLeft);
        this._canvas.width = size.x;
        this._canvas.height = size.y;
        renderThermalHeatmapCanvas();
      }
    });

    aiThermalHeatCanvasLayer = new HeatOverlay();
    aiThermalHeatCanvasLayer.addTo(gojekMap);
    return aiThermalHeatCanvasLayer;
  }

  window.toggleQmapsLiveRoadTraffic = async function(enabled) {
    const aiSt = window.__aiClusterState;
    if (!aiSt || typeof gojekMap === 'undefined' || !gojekMap) return;
    aiSt.showLiveRoadTraffic = Boolean(enabled);

    if (aiSt.showLiveRoadTraffic) {
      if (!aiLiveTrafficTileLayer) {
        aiLiveTrafficTileLayer = L.tileLayer('https://mt{s}.google.com/vt?lyrs=h,traffic&x={x}&y={y}&z={z}', {
          subdomains: ['0', '1', '2', '3'],
          opacity: 0.65,
          zIndex: 438,
          attribution: 'Traffic Overlay'
        });
      }
      if (!gojekMap.hasLayer(aiLiveTrafficTileLayer)) {
        aiLiveTrafficTileLayer.addTo(gojekMap);
      }
      aiSt.showThermalHeatmap = true;
      if (!['LIVE_TRAFFIC_AI', 'POP_ATTR_ONLY', 'MARKET_VOL'].includes(aiSt.thermalHeatMode)) {
        aiSt.thermalHeatMode = 'LIVE_TRAFFIC_AI';
      }
      await ensureKelurahanGeoJsonLoaded();
      ensureThermalHeatCanvasLayer();
      renderThermalHeatmapCanvas();
    } else {
      if (aiLiveTrafficTileLayer && gojekMap.hasLayer(aiLiveTrafficTileLayer)) {
        gojekMap.removeLayer(aiLiveTrafficTileLayer);
      }
      aiSt.showThermalHeatmap = false;
      if (aiThermalHeatCanvasLayer && aiThermalHeatCanvasLayer._canvas) {
        const c = aiThermalHeatCanvasLayer._canvas;
        c.getContext('2d').clearRect(0, 0, c.width, c.height);
      }
    }
    window.renderQgisStyleTabBody();
  };

  window.toggleQmapsThermalHeatmap = async function(enabled, modeOverride = null) {
    const aiSt = window.__aiClusterState;
    if (!aiSt || typeof gojekMap === 'undefined' || !gojekMap) return;
    aiSt.showThermalHeatmap = Boolean(enabled);
    if (modeOverride) aiSt.thermalHeatMode = modeOverride;
    if (!['LIVE_TRAFFIC_AI', 'POP_ATTR_ONLY', 'MARKET_VOL'].includes(aiSt.thermalHeatMode)) {
      aiSt.thermalHeatMode = 'LIVE_TRAFFIC_AI';
    }

    if (aiSt.showThermalHeatmap) {
      await ensureKelurahanGeoJsonLoaded();
      ensureThermalHeatCanvasLayer();
      renderThermalHeatmapCanvas();
    } else if (!aiSt.showLiveRoadTraffic && aiThermalHeatCanvasLayer && aiThermalHeatCanvasLayer._canvas) {
      const c = aiThermalHeatCanvasLayer._canvas;
      c.getContext('2d').clearRect(0, 0, c.width, c.height);
    }
    window.renderQgisStyleTabBody();
  };

  window.renderAiClusterTabContent = function(body, headers) {
    const { getInquiryColIdx, getInquiryCellValue } = core();
    window.__aiClusterState = window.__aiClusterState || {
      filterCol: '', filterVal: '', categoryCol: '', categoryVal: '',
      splitIndex: '', tagPrefix: '', targetSaveCol: 'REG',
      adminBasis: 'SHP_KELURAHAN', useRealRoad: true, useAiInfraFriction: true,
      isolateWaterIsland: true, waterGapKm: 2.5, maxRadiusKm: 18, detourBarrier: 2.8,
      weightMode: 'CH_RATIO',
      chRatios: { ...DEFAULT_CH_SR_RATIOS },
      chMaxCaps: { ...DEFAULT_CH_SR_MAX_CAPS },
      sortOrder: 'AUTO_10_SCAN', showAdvParams: false,
      lastWinningAngle: '',
      showLiveRoadTraffic: false,
      showThermalHeatmap: false,
      thermalHeatMode: 'LIVE_TRAFFIC_AI',
      previewOnMap: true, isRunning: false, results: []
    };
    const aiSt = window.__aiClusterState;
    aiSt.chRatios = aiSt.chRatios || { ...DEFAULT_CH_SR_RATIOS };
    aiSt.chMaxCaps = aiSt.chMaxCaps || { ...DEFAULT_CH_SR_MAX_CAPS };
    const allOutlets = Array.isArray(state.outlets) ? state.outlets : [];

    if (!window.__qmapsKelurahanCache.loaded && !window.__qmapsKelurahanCache.loadingPromise) {
      ensureKelurahanGeoJsonLoaded().then(() => {
        if (window.qgisLayerStyle?.activeTab === 'aicluster') window.renderQgisStyleTabBody();
      });
    }

    const hasCol1 = Boolean(aiSt.filterCol);
    const colIdx = hasCol1 ? getInquiryColIdx(headers, aiSt.filterCol) : -1;
    const uniqueVals = hasCol1
      ? Array.from(new Set(allOutlets.map(o => String(getInquiryCellValue(o, aiSt.filterCol, colIdx) || '-').trim()).filter(v => v && v !== '-'))).sort()
      : [];

    const step1Outlets = allOutlets.filter(o => {
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return false;
      if (!hasCol1 || !aiSt.filterVal || aiSt.filterVal === '__ALL__') return true;
      return String(getInquiryCellValue(o, aiSt.filterCol, colIdx) || '').trim() === aiSt.filterVal;
    });

    const hasCol2 = Boolean(aiSt.categoryCol);
    const catColIdx = hasCol2 ? getInquiryColIdx(headers, aiSt.categoryCol) : -1;
    const uniqueCatVals = hasCol2
      ? Array.from(new Set(step1Outlets.map(o => String(getInquiryCellValue(o, aiSt.categoryCol, catColIdx) || '-').trim()).filter(v => v && v !== '-'))).sort()
      : [];

    if (aiSt.categoryVal && aiSt.categoryVal !== '__ALL__' && !uniqueCatVals.includes(aiSt.categoryVal)) aiSt.categoryVal = '';

    const matchedOutlets = step1Outlets.filter(o => {
      if (!hasCol2 || !aiSt.categoryVal || aiSt.categoryVal === '__ALL__') return true;
      return String(getInquiryCellValue(o, aiSt.categoryCol, catColIdx) || '').trim() === aiSt.categoryVal;
    });

    const chColIdx = getInquiryColIdx(headers, 'CH');
    let totalSrEq = 0;
    let totalCapEq = 0;
    matchedOutlets.forEach(o => {
      const ch = chColIdx >= 0 ? String(getInquiryCellValue(o, 'CH', chColIdx) || o.channel || 'RT') : (o.channel || 'RT');
      totalSrEq += (1 / getChannelSrTarget(ch, aiSt.chRatios));
      totalCapEq += (1 / getChannelSrMaxCap(ch, aiSt.chMaxCaps));
    });

    const minSrCount = totalCapEq > 0 ? Math.max(1, Math.ceil(totalCapEq)) : 0;
    const recSrCount = totalSrEq > 0 ? Math.max(minSrCount, Math.round(totalSrEq)) : 0;

    const totalMatched = matchedOutlets.length;
    const kNum = Number(aiSt.splitIndex) || 0;
    const kDiv = kNum > 0 ? Math.min(50, kNum) : 0;
    const estPerCluster = (totalMatched > 0 && kDiv > 0) ? Math.ceil(totalMatched / kDiv) : 0;
    const isAiParamReady = window.__qmapsKelurahanCache.loaded && window.__qmapsKelurahanCache.sourceUrl.includes('ai_cluster');

    const footerCountEl = document.getElementById('qgisFooterUniqueCount');
    if (footerCountEl) footerCountEl.textContent = (totalMatched > 0 && kDiv > 0) ? `(${totalMatched} -> ${kDiv}x${estPerCluster})` : (totalMatched > 0 ? `(${totalMatched})` : '');

    body.innerHTML = `
      <div class="flex-1 min-h-0 flex flex-col gap-1 text-[9.5px] overflow-hidden">
        <div class="flex items-center justify-between text-[9px] font-bold text-[#2B547E] uppercase tracking-wider shrink-0">
          <span>🤖 AI Road-Territory Cluster</span>
          <div class="flex items-center gap-1">
            <button type="button" onclick="window.__aiClusterState.showAdvParams=!window.__aiClusterState.showAdvParams; window.renderQgisStyleTabBody();"
              title="Parameter Spesifik (10-Angle Scan, Tgt 350/200/60, Max 400/250/65, AI Geo Params)"
              class="px-1.5 py-0 rounded-xs ${aiSt.showAdvParams ? 'bg-sky-600 text-white' : 'bg-slate-200 hover:bg-slate-300 text-slate-800'} text-[8px] font-extrabold cursor-pointer">
              ⚙️ Spec
            </button>
            <button type="button" onclick="window.toggleAiBiometricMute()" title="Suara AI On/Off"
              class="px-1 py-0 rounded-xs bg-slate-200 hover:bg-slate-300 text-slate-800 text-[8.5px] cursor-pointer">
              ${aiBioAudio.muted ? '🔇' : '🔊'}
            </button>
            <span title="${isAiParamReady ? 'Parameter kelurahan_ai_cluster.min.json aktif (38 variabel)' : 'Standar SHP'}"
              class="font-mono text-[8px] ${isAiParamReady ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-amber-100 text-amber-800 border-amber-300'} border px-1 rounded-xs">
              ${isAiParamReady ? 'AI-GEO' : '10-SCAN'}
            </span>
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
            class="col-span-4 px-1 py-0.5 bg-white border border-sky-400 rounded-xs font-bold text-[8.5px] text-slate-900 cursor-pointer">
            <option value="" ${!aiSt.categoryCol ? 'selected' : ''}></option>
            ${headers.map(h => `<option value="${h}" ${aiSt.categoryCol === h ? 'selected' : ''}>${h}</option>`).join('')}
          </select>
          <select onmousedown="window.triggerAiBiometricPulse(0.45, 1.15)"
            onchange="window.triggerAiBiometricPulse(0.85, 1.25); window.__aiClusterState.categoryVal=this.value; window.onAiClusterFilterChanged();"
            style="background-color:#ffffff;color:#0f172a;"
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
          <div class="col-span-5 text-right font-mono text-[8px] bg-slate-200/80 px-1 py-0.5 rounded-xs text-slate-700 truncate"
            title="Min SR (Max Cap 400/250/65): ${minSrCount} SR | Ideal Target (350/200/60): ${recSrCount} SR">
            ${kDiv > 0
              ? `<b>${totalMatched}</b>÷<b>${kDiv}</b>=<b class="${kDiv < minSrCount ? 'text-rose-600' : 'text-emerald-700'}">${estPerCluster}</b> (Min:${minSrCount})`
              : `Min:${minSrCount} | Ideal:<b class="text-blue-700">${recSrCount}</b>`}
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
              <span class="col-span-4 font-bold text-slate-800">Tgt / SR</span>
              <div class="col-span-8 flex items-center justify-between gap-1 text-[8px] font-bold">
                <span>RT:<input type="number" min="1" value="${aiSt.chRatios.RT}" onchange="window.__aiClusterState.chRatios.RT=Math.max(1,Number(this.value)||350); window.renderQgisStyleTabBody();" class="w-9 px-0.5 bg-white border border-slate-300 rounded-xs text-center" /></span>
                <span>MO:<input type="number" min="1" value="${aiSt.chRatios.MO}" onchange="window.__aiClusterState.chRatios.MO=Math.max(1,Number(this.value)||200); window.renderQgisStyleTabBody();" class="w-9 px-0.5 bg-white border border-slate-300 rounded-xs text-center" /></span>
                <span>WS:<input type="number" min="1" value="${aiSt.chRatios.WS}" onchange="window.__aiClusterState.chRatios.WS=Math.max(1,Number(this.value)||60); window.renderQgisStyleTabBody();" class="w-8 px-0.5 bg-white border border-slate-300 rounded-xs text-center" /></span>
              </div>
            </div>
            <div class="grid grid-cols-12 items-center gap-1">
              <span class="col-span-4 font-bold text-rose-800">Max / SR</span>
              <div class="col-span-8 flex items-center justify-between gap-1 text-[8px] font-bold">
                <span>RT:<input type="number" min="1" value="${aiSt.chMaxCaps.RT}" onchange="window.__aiClusterState.chMaxCaps.RT=Math.max(1,Number(this.value)||400); window.renderQgisStyleTabBody();" class="w-9 px-0.5 bg-white border border-rose-300 rounded-xs text-center text-rose-900" /></span>
                <span>MO:<input type="number" min="1" value="${aiSt.chMaxCaps.MO}" onchange="window.__aiClusterState.chMaxCaps.MO=Math.max(1,Number(this.value)||250); window.renderQgisStyleTabBody();" class="w-9 px-0.5 bg-white border border-rose-300 rounded-xs text-center text-rose-900" /></span>
                <span>WS:<input type="number" min="1" value="${aiSt.chMaxCaps.WS}" onchange="window.__aiClusterState.chMaxCaps.WS=Math.max(1,Number(this.value)||65); window.renderQgisStyleTabBody();" class="w-8 px-0.5 bg-white border border-rose-300 rounded-xs text-center text-rose-900" /></span>
              </div>
            </div>
            <div class="grid grid-cols-12 items-center gap-1">
              <span class="col-span-4 font-bold text-slate-800">Basis Batas</span>
              <select onchange="window.__aiClusterState.adminBasis=this.value;" style="background-color:#ffffff;color:#0f172a;"
                class="col-span-8 px-1 py-0 bg-white border border-emerald-500 rounded-xs font-bold text-[8px]">
                <option value="SHP_KELURAHAN" ${aiSt.adminBasis === 'SHP_KELURAHAN' ? 'selected' : ''}>🗺️ AI Cluster Kelurahan (.min.json)</option>
                <option value="KELURAHAN" ${aiSt.adminBasis === 'KELURAHAN' ? 'selected' : ''}>🏘️ Kolom Kelurahan DB (Utuh)</option>
                <option value="KECAMATAN" ${aiSt.adminBasis === 'KECAMATAN' ? 'selected' : ''}>🏛️ Kolom Kecamatan DB (Utuh)</option>
                <option value="POINT" ${aiSt.adminBasis === 'POINT' ? 'selected' : ''}>📍 Titik GPS Bebas (Voronoi)</option>
              </select>
            </div>
            <div class="grid grid-cols-12 items-center gap-1">
              <label class="col-span-6 inline-flex items-center gap-1 font-bold text-slate-800 cursor-pointer">
                <input type="checkbox" ${aiSt.isolateWaterIsland ? 'checked' : ''} onchange="window.__aiClusterState.isolateWaterIsland=this.checked;" class="w-3 h-3" />
                <span>⛴️ Isolasi Pulau</span>
              </label>
              <label class="col-span-6 inline-flex items-center justify-end gap-1 font-bold text-indigo-800 cursor-pointer" title="Gunakan parameter infra (Good/Medium/Poor) & zone (Urban/Rural) untuk friksi rute">
                <input type="checkbox" ${aiSt.useAiInfraFriction !== false ? 'checked' : ''} onchange="window.__aiClusterState.useAiInfraFriction=this.checked;" class="w-3 h-3" />
                <span>🛣️ Friksi Infra AI</span>
              </label>
            </div>
            <div class="grid grid-cols-12 items-center gap-1">
              <span class="col-span-4 font-semibold text-slate-700">Max Radius</span>
              <div class="col-span-4 flex items-center gap-0.5">
                <input type="number" step="1" min="1" max="200" value="${aiSt.maxRadiusKm}"
                  oninput="window.__aiClusterState.maxRadiusKm=Math.max(1, Number(this.value)||18);"
                  class="w-11 px-1 py-0 bg-white border border-slate-300 rounded-xs text-center font-bold" />
                <span class="text-slate-600">km</span>
              </div>
              <select onchange="window.__aiClusterState.weightMode=this.value;" style="background-color:#ffffff;color:#0f172a;"
                class="col-span-4 px-1 py-0 bg-white border border-slate-300 rounded-xs font-bold text-[8px]">
                <option value="CH_RATIO" ${aiSt.weightMode === 'CH_RATIO' ? 'selected' : ''}>Bal: Ratio CH</option>
                <option value="AI_FIELD_COMPOSITE" ${aiSt.weightMode === 'AI_FIELD_COMPOSITE' ? 'selected' : ''}>Bal: AI Effort</option>
                <option value="BIO_VOL_POTENTIAL" ${aiSt.weightMode === 'BIO_VOL_POTENTIAL' ? 'selected' : ''}>Bal: Bio+Gap</option>
                <option value="COUNT" ${aiSt.weightMode === 'COUNT' ? 'selected' : ''}>Bal: Outlet</option>
                <option value="VOLUME" ${aiSt.weightMode === 'VOLUME' ? 'selected' : ''}>Bal: Volume</option>
              </select>
            </div>
            <div class="grid grid-cols-12 items-center gap-1">
              <span class="col-span-4 font-semibold text-slate-700">Scan Mode</span>
              <select onchange="window.__aiClusterState.sortOrder=this.value;" style="background-color:#ffffff;color:#0f172a;"
                class="col-span-8 px-1 py-0 bg-white border border-slate-300 rounded-xs font-bold text-[8px]">
                <option value="AUTO_10_SCAN" ${aiSt.sortOrder === 'AUTO_10_SCAN' ? 'selected' : ''}>🧭 Auto 10-Angle & Radial Scan (Terbaik)</option>
                <option value="NEAREST_CENTER" ${aiSt.sortOrder === 'NEAREST_CENTER' ? 'selected' : ''}>🎯 Konsentris Depot / WH → Luar</option>
              </select>
            </div>
          </div>
        ` : ''}

        <div class="bg-slate-900/95 text-white border border-slate-700 rounded-xs px-1.5 py-1 space-y-1 shrink-0 text-[8.5px]">
          <div class="flex items-center justify-between gap-1">
            <label class="inline-flex items-center gap-1 font-bold text-emerald-300 cursor-pointer shrink-0" title="Aktifkan Live Road Traffic + Heatmap Populasi & Daya Tarik">
              <input type="checkbox" ${aiSt.showLiveRoadTraffic ? 'checked' : ''}
                onchange="window.triggerAiBiometricPulse(0.6, 1.15); window.toggleQmapsLiveRoadTraffic(this.checked);" class="w-3 h-3" />
              <span>🚦 Live Traffic</span>
            </label>
            <div class="flex items-center gap-1 min-w-0">
              <label class="inline-flex items-center gap-1 font-bold text-sky-300 cursor-pointer shrink-0" title="Tampilkan Heatmap Komposit (Traffic, Populasi & Daya Tarik Area)">
                <input type="checkbox" ${aiSt.showThermalHeatmap ? 'checked' : ''}
                  onchange="window.triggerAiBiometricPulse(0.7, 1.25); window.toggleQmapsThermalHeatmap(this.checked);" class="w-3 h-3" />
                <span>🔥 Heatmap</span>
              </label>
              <select onchange="window.toggleQmapsThermalHeatmap(true, this.value);"
                style="background-color:#1e293b;color:#f8fafc;"
                class="px-1 py-0 border border-slate-600 rounded-xs font-bold text-[8px] cursor-pointer">
                <option value="LIVE_TRAFFIC_AI" ${(aiSt.thermalHeatMode || 'LIVE_TRAFFIC_AI') === 'LIVE_TRAFFIC_AI' ? 'selected' : ''}>Traffic+Pop+Attr</option>
                <option value="POP_ATTR_ONLY" ${aiSt.thermalHeatMode === 'POP_ATTR_ONLY' ? 'selected' : ''}>Pop & Attr</option>
                <option value="MARKET_VOL" ${aiSt.thermalHeatMode === 'MARKET_VOL' ? 'selected' : ''}>Vol Bio</option>
              </select>
            </div>
          </div>
          ${(aiSt.showThermalHeatmap || aiSt.showLiveRoadTraffic) ? `
            <div class="flex items-center justify-between pt-0.5 border-t border-slate-800 text-[7.5px] font-bold">
              <span class="text-slate-400">Indikator:</span>
              <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#22C55E] inline-block"></span>High</span>
              <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#38BDF8] inline-block"></span>Med</span>
              <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#EAB308] inline-block"></span>Low</span>
              <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#EF4444] inline-block"></span>V.Low</span>
            </div>
          ` : ''}
        </div>

        <div class="grid grid-cols-12 gap-1 shrink-0 pt-0.5">
          <button type="button" onclick="window.runAiRoadTerritoryClustering();" ${aiSt.isRunning ? 'disabled' : ''}
            class="col-span-9 py-1.5 px-2 rounded-xs bg-gradient-to-r from-[#1E3A8A] to-[#0284C7] hover:opacity-95 text-white font-extrabold text-[9.5px] flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs transition">
            <span>${aiSt.isRunning ? '⏳ Scanning 10 Sudut & AI Geo...' : '✨ Simulasi AI Cluster (1..' + (kDiv || recSrCount) + ')'}</span>
          </button>
          <button type="button" onclick="window.triggerAiBiometricPulse(0.6, 0.85); window.clearAiClusterOverlay();"
            class="col-span-3 py-1.5 px-1 rounded-xs bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 font-bold text-[9px] cursor-pointer">
            Reset
          </button>
        </div>

        ${aiSt.results.length > 0 ? `
          <div class="px-2 py-1 rounded-xs bg-amber-50 border border-amber-300 flex items-center justify-between gap-1.5 shrink-0">
            <label class="inline-flex items-center gap-1.5 font-extrabold text-[8.5px] text-amber-900 cursor-pointer truncate">
              <input type="checkbox" ${aiSt.previewOnMap ? 'checked' : ''}
                onchange="window.triggerAiBiometricPulse(0.7, 1.2); window.toggleAiClusterMapPreview(this.checked)" class="w-3 h-3 shrink-0" />
              <span class="truncate" title="${aiSt.lastWinningAngle || 'Preview on Maps'}">👁️ ${aiSt.lastWinningAngle ? aiSt.lastWinningAngle : 'Preview on Maps'}</span>
            </label>
            <button type="button" onclick="${aiCameraTourActive ? 'window.stopAiClusterCameraTour()' : 'window.startAiClusterCameraTour()'}"
              class="px-1.5 py-0.5 rounded-xs ${aiCameraTourActive ? 'bg-rose-600 text-white' : 'bg-sky-600 text-white'} font-bold text-[8px] cursor-pointer shrink-0">
              ${aiCameraTourActive ? '⏹ Stop 4D Print' : '⚡ Replay 4D Print'}
            </button>
          </div>

          <div class="flex-1 min-h-[85px] border border-slate-300 bg-white rounded-xs overflow-y-auto">
            <table class="w-full border-collapse text-[9px]">
              <thead class="sticky top-0 z-10 bg-[#E2E8F0] text-slate-700 font-bold border-b border-slate-300">
                <tr>
                  <th class="w-7 px-1 py-0.5 text-center border-r border-slate-300">Seq</th>
                  <th class="px-1.5 py-0.5 text-left border-r border-slate-300">Tag Name & AI Metrics</th>
                  <th class="w-9 px-1 py-0.5 text-center border-r border-slate-300">Color</th>
                  <th class="w-12 px-1 py-0.5 text-right">Outlet</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-200">
                ${aiSt.results.map((c, idx) => {
                  const aiSum = c.aiSummary || {};
                  const badgeZone = c.zoneKind === 'BOAT_ISLAND' ? '⛴️' : (aiSum.dominantInfra === 'Poor' ? '⚠️' : '');
                  const capTag = `${c.maxCapPct}% Cap`;
                  const aiTag = aiSum.hasAiData ? ` • Vol:${aiSum.volBio} • Gap:${aiSum.outletGap}` : '';
                  const adminNote = c.adminCount ? ` (${c.adminCount} Kel | ${capTag}${aiTag})` : ` (${capTag})`;
                  const rowHighlight = c.isOverMaxCap ? 'bg-rose-50 hover:bg-rose-100' : 'hover:bg-blue-50';
                  const countColor = c.isOverMaxCap ? 'text-rose-600' : 'text-emerald-700';
                  const hoverDetail = aiSum.hasAiData
                    ? `${c.adminNames} | Daya Tarik: ${aiSum.dominantAttr} | Infra: ${aiSum.dominantInfra} | Pop: ${aiSum.pop} | Smk: ${aiSum.smkPop} | Univ/Cov/Gap: ${aiSum.univOut}/${aiSum.covPlan}/${aiSum.outletGap} | Vol Bio: ${aiSum.volBio}`
                    : `${c.adminNames || c.tagName} — Target SR: ${c.srLoadPct}% | Max Cap: ${c.maxCapPct}%`;
                  return `
                    <tr onclick="window.triggerAiBiometricPulse(0.65, 1.15); window.focusAiClusterOnMap(${idx})" class="${rowHighlight} cursor-pointer" title="${hoverDetail}">
                      <td class="px-1 py-0.5 text-center font-extrabold text-slate-700 border-r border-slate-200">${c.clusterNo}</td>
                      <td class="px-1.5 py-0.5 font-bold text-slate-800 border-r border-slate-200 truncate">${badgeZone ? badgeZone + ' ' : ''}${c.tagName}<span class="text-[7.5px] font-normal text-slate-500">${adminNote}</span></td>
                      <td class="px-1 py-0.5 text-center border-r border-slate-200" onclick="event.stopPropagation()">
                        <input type="color" value="${c.color}"
                          oninput="window.updateAiClusterColor(${idx}, this.value)"
                          class="w-5 h-4 p-0 border border-slate-300 rounded-xs bg-transparent cursor-pointer" />
                      </td>
                      <td class="px-1.5 py-0.5 text-right font-mono font-bold ${countColor}">${c.count}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <div class="grid grid-cols-12 items-center gap-1 pt-1 border-t border-slate-300 shrink-0">
            <select onchange="window.__aiClusterState.targetSaveCol=this.value;" style="background-color:#ffffff;color:#0f172a;"
              class="col-span-5 px-1 py-0.5 bg-white border border-emerald-500 rounded-xs font-bold text-[8.5px] text-slate-900">
              ${headers.map((h, i) => i > 1 ? `<option value="${h}" ${aiSt.targetSaveCol === h ? 'selected' : ''}>Col: ${h}</option>` : '').join('')}
            </select>
            <button type="button" onclick="window.triggerAiBiometricPulse(0.95, 1.35); window.applyAiClustersToDatabase()"
              class="col-span-7 py-1 px-1.5 rounded-xs bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[8.5px] cursor-pointer truncate">
              💾 Save Changes ke DB
            </button>
          </div>
        ` : `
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
  };
})();
