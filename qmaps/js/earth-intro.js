(function() {
  if (window.__QMAPS_EARTH_INTRO_LOADED__) return;
  window.__QMAPS_EARTH_INTRO_LOADED__ = true;

  window._hasPlayedOrbitalIntro = false;
  window._earthIntroRafId = null;
  window._introBoundaryLayer = null;

  function playStreetSnapClickSound() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;

      const beep = ctx.createOscillator();
      const gain = ctx.createGain();
      beep.type = 'square';
      beep.frequency.setValueAtTime(880, now);
      beep.frequency.setValueAtTime(1120, now + 0.08);

      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.18);

      beep.connect(gain);
      gain.connect(ctx.destination);
      beep.start(now);
      beep.stop(now + 0.19);
    } catch (_) {}
  }

  function playGoogleEarthWhooshSound(totalSec = 22.2) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;

      const bufSize = Math.floor(ctx.sampleRate * totalSec);
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(110, now + 0.1);
      filter.frequency.exponentialRampToValueAtTime(420, now + totalSec * 0.45);
      filter.frequency.exponentialRampToValueAtTime(130, now + totalSec);
      filter.Q.value = 1.4;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.14, now + totalSec * 0.38);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + totalSec);

      noiseSrc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noiseSrc.start(now + 0.1);
    } catch (_) {}
  }

  function resolveContinentDataFromLatLng(lat, lng) {
    if (lat < -60) {
      return {
        name: 'ANTARCTICA',
        polyCoords: [[-180, -65], [-90, -65], [0, -65], [90, -65], [180, -65], [180, -85], [-180, -85], [-180, -65]]
      };
    }
    if (lng >= -170 && lng <= -30) {
      return lat >= 12
        ? {
            name: 'NORTH AMERICA',
            polyCoords: [[-168, 65], [-135, 70], [-80, 72], [-55, 50], [-80, 25], [-95, 15], [-115, 30], [-145, 58], [-168, 65]]
          }
        : {
            name: 'SOUTH AMERICA',
            polyCoords: [[-80, 10], [-60, 8], [-35, -6], [-40, -22], [-55, -35], [-70, -54], [-75, -45], [-81, -5], [-80, 10]]
          };
    }
    if (lng > -30 && lng <= 60 && lat >= 35 && lat <= 72) {
      return {
        name: 'EUROPE',
        polyCoords: [[-10, 36], [0, 43], [-5, 50], [10, 58], [28, 70], [58, 68], [55, 45], [38, 42], [24, 36], [12, 38], [-10, 36]]
      };
    }
    if (lng >= -20 && lng <= 55 && lat >= -36 && lat < 35) {
      return {
        name: 'AFRICA',
        polyCoords: [[-17, 15], [-5, 35], [11, 37], [32, 31], [43, 12], [51, 11], [40, -15], [28, -33], [18, -34], [12, -6], [8, 4], [-8, 5], [-17, 15]]
      };
    }
    if (lng >= 110 && lng <= 180 && lat >= -50 && lat <= -10) {
      return {
        name: 'AUSTRALIA & OCEANIA',
        polyCoords: [[113, -22], [122, -14], [136, -12], [142, -11], [153, -28], [147, -38], [130, -32], [115, -34], [113, -22]]
      };
    }
    return {
      name: 'ASIA',
      polyCoords: [
        [27, 41], [40, 43], [60, 55], [85, 72], [125, 72], [165, 65],
        [142, 46], [130, 33], [121, 23], [108, 16], [103, 1], [118, -8],
        [135, -6], [126, 5], [105, -6], [96, 5], [88, 22], [77, 8],
        [68, 24], [56, 26], [44, 13], [35, 31], [27, 41]
      ]
    };
  }

  function resolveIslandDataFromLatLng(lat, lng) {
    const islands = [
      {
        name: 'PULAU KALIMANTAN',
        osmQueries: ['Borneo', 'Kalimantan'],
        minLat: -4.5, maxLat: 4.5, minLng: 108.5, maxLng: 119.2,
        polyCoords: [
          [108.92, 1.92], [110.35, 1.65], [111.45, 2.55], [113.10, 3.35],
          [114.85, 4.75], [116.75, 6.95], [118.45, 5.85], [118.95, 4.15],
          [118.85, 1.75], [117.65, -0.85], [116.55, -2.55], [116.15, -3.75],
          [114.55, -3.55], [113.20, -3.15], [111.65, -3.05], [110.15, -2.95],
          [109.25, -1.25], [108.88, 0.55], [108.92, 1.92]
        ]
      },
      {
        name: 'PULAU SUMATERA',
        osmQueries: ['Sumatra', 'Pulau Sumatera'],
        minLat: -6.2, maxLat: 5.8, minLng: 95.0, maxLng: 106.2,
        polyCoords: [
          [95.30, 5.55], [97.60, 4.50], [99.40, 3.10], [101.80, 1.45],
          [104.50, -0.95], [105.90, -5.80], [104.30, -5.90], [102.20, -3.80],
          [100.35, -1.00], [98.45, 1.65], [96.15, 4.10], [95.30, 5.55]
        ]
      },
      {
        name: 'PULAU JAWA',
        osmQueries: ['Java', 'Pulau Jawa'],
        minLat: -8.9, maxLat: -5.8, minLng: 105.0, maxLng: 114.6,
        polyCoords: [
          [105.30, -6.10], [107.10, -6.00], [108.60, -6.70], [110.50, -6.50],
          [112.70, -7.20], [114.45, -7.80], [114.30, -8.70], [111.60, -8.30],
          [109.00, -7.70], [106.50, -7.40], [105.20, -6.80], [105.30, -6.10]
        ]
      },
      {
        name: 'PULAU SULAWESI',
        osmQueries: ['Sulawesi'],
        minLat: -5.8, maxLat: 2.0, minLng: 118.7, maxLng: 125.4,
        polyCoords: [
          [119.35, -5.45], [120.45, -4.55], [121.65, -2.55], [122.90, -4.60],
          [122.55, -1.55], [124.95, 1.50], [121.05, 1.20], [119.80, 0.40],
          [118.80, -2.60], [119.35, -5.45]
        ]
      },
      { name: 'PULAU BALI',   osmQueries: ['Bali'],       minLat: -8.9, maxLat: -8.0, minLng: 114.4, maxLng: 115.8, polyCoords: null },
      { name: 'PULAU LOMBOK', osmQueries: ['Lombok'],     minLat: -9.0, maxLat: -8.2, minLng: 115.8, maxLng: 116.8, polyCoords: null },
      { name: 'PULAU PAPUA',  osmQueries: ['New Guinea'], minLat: -9.2, maxLat: -0.5, minLng: 130.0, maxLng: 141.1, polyCoords: null }
    ];

    const matched = islands.find(b => lat >= b.minLat && lat <= b.maxLat && lng >= b.minLng && lng <= b.maxLng);
    return matched || { name: `ISLAND (${lat.toFixed(2)}, ${lng.toFixed(2)})`, osmQueries: [], polyCoords: null };
  }

  window.playEarthToUserZoomIntro = async function(forceReplay = false) {
    if (window._hasPlayedOrbitalIntro && !forceReplay) return;
    window._hasPlayedOrbitalIntro = true;

    if (window._earthIntroRafId) {
      cancelAnimationFrame(window._earthIntroRafId);
      window._earthIntroRafId = null;
    }

    const oldHud = document.getElementById('earthZoomStageHud');
    if (oldHud) oldHud.remove();
    const oldSv = document.getElementById('googleStreetViewOverlay');
    if (oldSv) oldSv.remove();

    const mapObj = (typeof gojekMap !== 'undefined' && gojekMap) ? gojekMap : null;
    const globeBox = document.getElementById('real3dEarthContainer');
    const mapEl = document.getElementById('gojekLiveMap');
    const containerBox = (globeBox && globeBox.parentElement) || (mapEl && mapEl.parentElement);

    if (mapObj && window._introBoundaryLayer) {
      try { mapObj.removeLayer(window._introBoundaryLayer); } catch (_) {}
      window._introBoundaryLayer = null;
    }

    const resolveFreshTargetLatLng = () => new Promise((resolve) => {
      if (typeof state !== 'undefined' && state.lat !== null && state.lng !== null && !isNaN(state.lat) && !isNaN(state.lng) && (state.lat !== 0 || state.lng !== 0)) {
        resolve([Number(state.lat), Number(state.lng)]);
        return;
      }

      let resolved = false;
      const done = (coords) => {
        if (resolved) return;
        resolved = true;
        resolve(coords);
      };

      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (typeof state !== 'undefined') {
              state.lat = pos.coords.latitude;
              state.lng = pos.coords.longitude;
              state.gpsLocked = true;
            }
            done([pos.coords.latitude, pos.coords.longitude]);
          },
          () => {
            if (typeof state !== 'undefined' && state.lat !== null && state.lng !== null) {
              done([Number(state.lat), Number(state.lng)]);
            } else {
              const c = mapObj ? mapObj.getCenter() : { lat: -3.31943, lng: 114.59075 };
              done([c.lat, c.lng]);
            }
          },
          { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
        );
      }

      const pollTimer = setInterval(() => {
        if (resolved) { clearInterval(pollTimer); return; }
        if (typeof state !== 'undefined' && state.lat !== null && state.lng !== null && (state.lat !== 0 || state.lng !== 0)) {
          clearInterval(pollTimer);
          done([Number(state.lat), Number(state.lng)]);
        }
      }, 250);

      setTimeout(() => {
        clearInterval(pollTimer);
        if (!resolved) {
          const c = mapObj ? mapObj.getCenter() : { lat: -3.31943, lng: 114.59075 };
          done([c.lat, c.lng]);
        }
      }, 8500);
    });

    const [tLat, tLng] = await resolveFreshTargetLatLng();
    const prevLayerKey = window.activeBaseLayerKey || 'default';
    const coordStr = `${tLat.toFixed(5)}, ${tLng.toFixed(5)}`;
    const continentData = resolveContinentDataFromLatLng(tLat, tLng);
    const islandData = resolveIslandDataFromLatLng(tLat, tLng);

    const geoLabels = {
      continent: continentData.name,
      country: `COUNTRY (${coordStr})`,
      island: islandData.name,
      province: `PROVINCE (${coordStr})`,
      city: `CITY (${coordStr})`,
      district: `DISTRICT (${coordStr})`,
      subdistrict: `SUBDISTRICT (${coordStr})`,
      street: `STREET (${coordStr})`
    };

    const boundaryGeoJsons = {
      continent: continentData.polyCoords ? { type: 'Polygon', coordinates: [continentData.polyCoords] } : null,
      country: null,
      island: islandData.polyCoords ? { type: 'Polygon', coordinates: [islandData.polyCoords] } : null,
      province: null,
      city: null,
      district: null,
      subdistrict: null,
      street: null
    };

    const buildFallbackRadiusGeoJson = (lat, lng, radiusDeg, isStreet = false) => {
      if (isStreet) {
        return {
          type: 'LineString',
          coordinates: [
            [lng - radiusDeg * 1.4, lat - radiusDeg * 0.4],
            [lng - radiusDeg * 0.4, lat - radiusDeg * 0.1],
            [lng + radiusDeg * 0.3, lat + radiusDeg * 0.15],
            [lng + radiusDeg * 1.4, lat + radiusDeg * 0.45]
          ]
        };
      }
      const pts = [];
      const sides = 14;
      for (let i = 0; i <= sides; i++) {
        const ang = (i / sides) * Math.PI * 2;
        const jitter = 0.86 + 0.22 * Math.sin(i * 2.3);
        pts.push([lng + Math.cos(ang) * radiusDeg * 1.2 * jitter, lat + Math.sin(ang) * radiusDeg * jitter]);
      }
      return { type: 'Polygon', coordinates: [pts] };
    };

    const fetchBoundaryPolygon = async (queriesList, targetKey, simplifier = 0.005) => {
      const list = Array.isArray(queriesList) ? queriesList : [queriesList];
      for (const qText of list) {
        if (!qText) continue;
        try {
          const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(qText)}&polygon_geojson=1&polygon_threshold=${simplifier}&limit=3`);
          if (!r.ok) continue;
          const arr = await r.json();
          if (!Array.isArray(arr)) continue;
          const valid = arr.find(item =>
            item && item.geojson &&
            ['Polygon', 'MultiPolygon', 'LineString', 'MultiLineString'].includes(item.geojson.type)
          );
          if (valid) {
            boundaryGeoJsons[targetKey] = valid.geojson;
            return;
          }
        } catch (_) {}
      }
    };

    if (islandData.osmQueries.length > 0) {
      fetchBoundaryPolygon(islandData.osmQueries, 'island', 0.015);
    }

    fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(tLat)}&lon=${encodeURIComponent(tLng)}&polygon_geojson=1&accept-language=id`)
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (!data) return;
        if (data.geojson && ['LineString', 'MultiLineString', 'Polygon', 'MultiPolygon'].includes(data.geojson.type)) {
          boundaryGeoJsons.street = data.geojson;
        }
        const a = data.address || {};
        const countryName = a.country || '';
        const provName = a.state || a.region || '';
        const cityName = a.city || a.county || a.town || a.municipality || '';
        const distName = a.city_district || a.suburb || a.district || '';
        const subdistName = a.village || a.neighbourhood || a.hamlet || a.quarter || '';
        const roadName = a.road || a.pedestrian || '';

        if (countryName) geoLabels.country = String(countryName).toUpperCase();
        if (provName) geoLabels.province = String(provName).toUpperCase();
        if (cityName) geoLabels.city = String(cityName).toUpperCase();
        if (distName) geoLabels.district = String(distName).toUpperCase();
        if (subdistName) geoLabels.subdistrict = String(subdistName).toUpperCase();
        if (roadName) geoLabels.street = String(roadName).toUpperCase();

        if (countryName) fetchBoundaryPolygon([countryName], 'country', 0.035);
        if (provName) fetchBoundaryPolygon([`${provName}, ${countryName}`, provName], 'province', 0.008);
        if (cityName) fetchBoundaryPolygon([`${cityName}, ${provName}`, cityName], 'city', 0.004);
        if (distName) fetchBoundaryPolygon([`${distName}, ${cityName}`, distName], 'district', 0.002);
        if (subdistName) fetchBoundaryPolygon([`${subdistName}, ${distName}, ${cityName}`, `${subdistName}, ${cityName}`], 'subdistrict', 0.001);
        if (roadName) fetchBoundaryPolygon([`${roadName}, ${cityName}`], 'street', 0.0005);
      })
      .catch(() => {});

    if (mapObj && window.mapBaseLayers && window.mapBaseLayers.satellite) {
      if (window.activeBaseLayerKey && window.mapBaseLayers[window.activeBaseLayerKey]) {
        mapObj.removeLayer(window.mapBaseLayers[window.activeBaseLayerKey]);
      }
      window.mapBaseLayers.satellite.addTo(mapObj);
      window.activeBaseLayerKey = 'satellite';
      mapObj.stop();
      mapObj.setView([tLat, tLng], 6, { animate: false });
    }

    let svContainer = null;
    let svPanoInstance = null;
    let svFrames = [];
    const buildSvEmbedUrl = (headingDeg) =>
      `https://maps.google.com/maps?q=&layer=c&cbll=${tLat},${tLng}&cbp=11,${headingDeg},0,0,0&output=svembed`;

    if (containerBox) {
      svContainer = document.createElement('div');
      svContainer.id = 'googleStreetViewOverlay';
      svContainer.style.cssText = 'position:absolute;inset:0;z-index:26;background:#020617;opacity:0;visibility:hidden;pointer-events:none;transition:opacity 0.55s ease;overflow:hidden;';

      if (window.google && window.google.maps && window.google.maps.StreetViewPanorama) {
        const panoCanvas = document.createElement('div');
        panoCanvas.style.cssText = 'width:100%;height:100%;';
        svContainer.appendChild(panoCanvas);
        svPanoInstance = new google.maps.StreetViewPanorama(panoCanvas, {
          position: { lat: tLat, lng: tLng },
          pov: { heading: 0, pitch: 4 },
          zoom: 1,
          disableDefaultUI: true,
          showRoadLabels: true
        });
      } else {
        const angles = [0, 90, 180, 270];
        angles.forEach((deg, idx) => {
          const ifr = document.createElement('iframe');
          ifr.src = buildSvEmbedUrl(deg);
          ifr.style.cssText = `position:absolute;top:-5%;left:-10%;width:120%;height:115%;border:0;opacity:${idx === 0 ? '1' : '0'};transform:translateX(0%) scale(1.02);transition:opacity 0.22s ease-out, transform 0.36s cubic-bezier(0.22, 1, 0.36, 1);`;
          ifr.setAttribute('allowfullscreen', '');
          ifr.setAttribute('loading', 'eager');
          ifr.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
          svContainer.appendChild(ifr);
          svFrames.push(ifr);
        });

        const badgeTop = document.createElement('div');
        badgeTop.id = 'svAngleIndicator';
        badgeTop.style.cssText = 'position:absolute;top:14px;right:14px;z-index:10;padding:5px 12px;border-radius:999px;background:rgba(2,6,23,0.78);border:1px solid rgba(56,189,248,0.45);color:#f8fafc;font-family:ui-monospace,monospace;font-size:10px;font-weight:800;letter-spacing:0.14em;';
        badgeTop.textContent = 'GOOGLE STREET VIEW • 0° (N)';
        svContainer.appendChild(badgeTop);
      }
      containerBox.appendChild(svContainer);
    }

    const TOTAL_DURATION_MS = 22400;
    playGoogleEarthWhooshSound(22.2);

    if (globeBox && typeof Globe === 'undefined' && typeof window.loadExternalScriptOnce === 'function') {
      try {
        await window.loadExternalScriptOnce('https://unpkg.com/globe.gl@2.35.1/dist/globe.gl.min.js');
      } catch (_) {}
    }

    if (globeBox && typeof Globe !== 'undefined') {
      globeBox.innerHTML = '';
      globeBox.style.transition = 'none';
      globeBox.style.opacity = '1';
      globeBox.classList.remove('hidden');

      const hudBadge = document.createElement('div');
      hudBadge.id = 'earthZoomStageHud';
      hudBadge.style.cssText = 'position:absolute;bottom:18px;left:50%;transform:translateX(-50%);z-index:45;padding:5px 16px;border-radius:999px;background:rgba(2,6,23,0.88);border:1px solid rgba(56,189,248,0.6);color:#e0f2fe;font-family:ui-monospace,monospace;font-size:11px;font-weight:800;letter-spacing:0.18em;backdrop-filter:blur(6px);box-shadow:0 4px 16px rgba(0,0,0,0.55);white-space:nowrap;max-width:92%;overflow:hidden;text-overflow:ellipsis;pointer-events:none;transition:opacity 0.5s ease;';
      hudBadge.textContent = 'GALAXY • SCANNING COORDINATES...';
      if (containerBox) containerBox.appendChild(hudBadge);

      const w = globeBox.clientWidth || window.innerWidth;
      const h = globeBox.clientHeight || 480;

      const earth = Globe()(globeBox)
        .width(w)
        .height(h)
        .globeImageUrl('https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg')
        .bumpImageUrl('https://unpkg.com/three-globe/example/img/earth-topology.png')
        .backgroundImageUrl('https://unpkg.com/three-globe/example/img/night-sky.png')
        .showAtmosphere(true)
        .atmosphereColor('#60a5fa')
        .atmosphereAltitude(0.15)
        .polygonCapColor(() => 'rgba(56, 189, 248, 0.06)')
        .polygonSideColor(() => 'rgba(56, 189, 248, 0.12)')
        .polygonStrokeColor(() => '#38bdf8')
        .polygonAltitude(0.006);

      const hexToRgba = (hex, alpha) => {
        const clean = hex.replace('#', '');
        const num = parseInt(clean, 16);
        const r = (num >> 16) & 255;
        const g = (num >> 8) & 255;
        const b = num & 255;
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
      };

      const showStagePolygon = (stageKey, radiusDeg, colorHex = '#38bdf8') => {
        const geo = boundaryGeoJsons[stageKey] || buildFallbackRadiusGeoJson(tLat, tLng, radiusDeg, stageKey === 'street');

        if (!globeBox.classList.contains('hidden')) {
          const features = geo.type === 'FeatureCollection'
            ? geo.features
            : [{ type: 'Feature', geometry: geo, properties: {} }];
          earth
            .polygonStrokeColor(() => colorHex)
            .polygonCapColor(() => hexToRgba(colorHex, 0.06))
            .polygonSideColor(() => hexToRgba(colorHex, 0.12))
            .polygonsData(features);
        }

        if (mapObj) {
          if (window._introBoundaryLayer) {
            try { mapObj.removeLayer(window._introBoundaryLayer); } catch (_) {}
            window._introBoundaryLayer = null;
          }
          try {
            window._introBoundaryLayer = L.geoJSON(geo, {
              style: {
                color: colorHex,
                weight: stageKey === 'street' ? 2.4 : 1.6,
                opacity: 0.92,
                fillColor: colorHex,
                fillOpacity: 0.07,
                dashArray: null
              }
            }).addTo(mapObj);
          } catch (_) {}
        }
      };

      const STAGES = [
        { maxP: 0.085, key: 'galaxy',      zoom: 3,  radius: 15,     color: '#38bdf8', label: () => 'GALAXY • ORBITING' },
        { maxP: 0.190, key: 'earth',       zoom: 3,  radius: 15,     color: '#38bdf8', label: () => 'EARTH • GLOBAL ROTATION' },
        { maxP: 0.255, key: 'continent',   zoom: 4,  radius: 12,     color: '#a855f7', label: () => `CONTINENT • ${geoLabels.continent}` },
        { maxP: 0.315, key: 'country',     zoom: 5,  radius: 8.0,    color: '#f59e0b', label: () => `COUNTRY • ${geoLabels.country}` },
        { maxP: 0.390, key: 'island',      zoom: 6,  radius: 4.2,    color: '#38bdf8', label: () => `ISLAND • ${geoLabels.island}` },
        { maxP: 0.465, key: 'province',    zoom: 8,  radius: 1.6,    color: '#10b981', label: () => `PROVINCE • ${geoLabels.province}` },
        { maxP: 0.535, key: 'city',        zoom: 11, radius: 0.14,   color: '#eab308', label: () => `CITY • ${geoLabels.city}` },
        { maxP: 0.605, key: 'district',    zoom: 13, radius: 0.045,  color: '#f97316', label: () => `DISTRICT • ${geoLabels.district}` },
        { maxP: 0.675, key: 'subdistrict', zoom: 15, radius: 0.015,  color: '#ec4899', label: () => `SUBDISTRICT • ${geoLabels.subdistrict}` },
        { maxP: 0.745, key: 'street',      zoom: 17, radius: 0.004,  color: '#06b6d4', label: () => `STREET • ${geoLabels.street}` },
        { maxP: 0.972, key: 'streetview',  zoom: 18, radius: 0.002,  color: '#38bdf8', label: () => `STREET VIEW 360° • ${geoLabels.street}` },
        { maxP: 1.000, key: 'here',        zoom: 19, radius: 0.001,  color: '#22c55e', label: () => `HERE • ${geoLabels.street} (${coordStr})` }
      ];

      const easeInOutCubic = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;

      const startTime = performance.now();
      let lastStageIdx = -1;
      let leafletDiveStarted = false;
      let streetViewStarted = false;
      let lastSvQuarterStep = -1;
      let landingStarted = false;

      const triggerSharpRightTurn = (stepIndex) => {
        const angleLabels = ['0° (N)', '90° (E)', '180° (S)', '270° (W)', '360° (N)'];
        const frameIdx = stepIndex % 4;

        if (stepIndex > 0) {
          playStreetSnapClickSound();
        }

        const angleEl = document.getElementById('svAngleIndicator');
        if (angleEl) {
          angleEl.textContent = `GOOGLE STREET VIEW • ${angleLabels[stepIndex] || '360°'}`;
        }

        if (svPanoInstance) {
          svPanoInstance.setPov({ heading: stepIndex * 90, pitch: 4 });
          return;
        }

        svFrames.forEach((ifr, i) => {
          if (i === frameIdx) {
            ifr.style.transition = 'none';
            ifr.style.transform = stepIndex === 0 ? 'translateX(0%) scale(1.02)' : 'translateX(7%) scale(1.04)';
            ifr.style.opacity = '1';
            void ifr.offsetWidth;
            ifr.style.transition = 'opacity 0.22s ease-out, transform 0.36s cubic-bezier(0.16, 1, 0.3, 1)';
            ifr.style.transform = 'translateX(0%) scale(1.02)';
          } else {
            ifr.style.transition = 'opacity 0.22s ease-out';
            ifr.style.opacity = '0';
          }
        });
      };

      const animateSequence = (now) => {
        const elapsed = now - startTime;
        const rawP = Math.min(1, elapsed / TOTAL_DURATION_MS);

        let currentStageIdx = STAGES.findIndex(s => rawP <= s.maxP);
        if (currentStageIdx === -1) currentStageIdx = STAGES.length - 1;
        const st = STAGES[currentStageIdx];

        if (currentStageIdx !== lastStageIdx) {
          lastStageIdx = currentStageIdx;
          playStreetSnapClickSound();

          if (['continent', 'country', 'island', 'province', 'city', 'district', 'subdistrict', 'street'].includes(st.key)) {
            showStagePolygon(st.key, st.radius, st.color);
          }

          if (mapObj && ['island', 'province', 'city', 'district', 'subdistrict', 'street'].includes(st.key)) {
            try {
              mapObj.flyTo([tLat, tLng], st.zoom, {
                animate: true,
                duration: 1.28,
                easeLinearity: 0.25
              });
            } catch (_) {}
          }
        }

        const nextLabel = st.label();
        if (hudBadge && hudBadge.textContent !== nextLabel) {
          hudBadge.textContent = nextLabel;
        }

        if (rawP <= 0.40) {
          const orbitPhase = Math.min(1, rawP / 0.19);
          const toContinentPhase = rawP <= 0.19 ? 0 : Math.min(1, (rawP - 0.19) / 0.065);
          const toCountryPhase = rawP <= 0.255 ? 0 : Math.min(1, (rawP - 0.255) / 0.060);
          const countryToIslandPhase = rawP <= 0.315 ? 0 : Math.min(1, (rawP - 0.315) / 0.075);

          const orbitEase = easeInOutSine(orbitPhase);
          const contEase = easeInOutCubic(toContinentPhase);
          const c1Ease = easeInOutCubic(toCountryPhase);
          const c2Ease = easeInOutCubic(countryToIslandPhase);

          let curAlt = 5.0 - (5.0 - 2.45) * orbitEase;
          if (toContinentPhase > 0) {
            curAlt = 2.45 * Math.pow(1.55 / 2.45, contEase);
          }
          if (toCountryPhase > 0) {
            curAlt = 1.55 * Math.pow(0.95 / 1.55, c1Ease);
          }
          if (countryToIslandPhase > 0) {
            curAlt = 0.95 * Math.pow(0.46 / 0.95, c2Ease);
          }

          const startLng = tLng - 385;
          const midLng = tLng - 16;
          let curLng = startLng + (midLng - startLng) * orbitEase;
          if (toContinentPhase > 0) {
            curLng = midLng + (tLng - midLng) * contEase;
          }

          const startLat = 18 * Math.cos(orbitEase * Math.PI * 0.5) + 8;
          let curLat = startLat;
          if (toContinentPhase > 0) {
            curLat = 8 * (1 - contEase) + tLat * contEase;
          }

          earth.pointOfView({ lat: curLat, lng: curLng, altitude: curAlt }, 0);
        }

        if (rawP >= 0.390 && !leafletDiveStarted) {
          leafletDiveStarted = true;
          globeBox.style.transition = 'opacity 0.65s ease-in-out';
          globeBox.style.opacity = '0';

          setTimeout(() => {
            globeBox.classList.add('hidden');
            globeBox.innerHTML = '';
          }, 700);
        }

        if (rawP >= 0.745 && !landingStarted) {
          if (!streetViewStarted) {
            streetViewStarted = true;
            if (svContainer) {
              svContainer.style.visibility = 'visible';
              svContainer.style.opacity = '1';
            }
          }

          const svProgress = Math.min(0.999, (rawP - 0.745) / 0.227);
          const quarterStep = Math.min(4, Math.floor(svProgress * 5));
          if (quarterStep !== lastSvQuarterStep) {
            lastSvQuarterStep = quarterStep;
            triggerSharpRightTurn(quarterStep);
          }
        }

        if (rawP >= 0.972 && !landingStarted) {
          landingStarted = true;
          if (svContainer) {
            svContainer.style.opacity = '0';
            setTimeout(() => svContainer.remove(), 600);
          }
          if (mapObj && window._introBoundaryLayer) {
            try { mapObj.removeLayer(window._introBoundaryLayer); } catch (_) {}
            window._introBoundaryLayer = null;
          }

          const restoreKey = (prevLayerKey === 'default' || prevLayerKey === 'satellite')
            ? 'satellite'
            : prevLayerKey;

          if (mapObj && window.mapBaseLayers && window.mapBaseLayers[restoreKey]) {
            if (window.activeBaseLayerKey !== restoreKey) {
              mapObj.removeLayer(window.mapBaseLayers[window.activeBaseLayerKey]);
              window.mapBaseLayers[restoreKey].addTo(mapObj);
              window.activeBaseLayerKey = restoreKey;
            }
            if (restoreKey === 'satellite' && window.satelliteRoadLabelsLayer && window.satelliteLabelsLayer) {
              if (!mapObj.hasLayer(window.satelliteRoadLabelsLayer)) window.satelliteRoadLabelsLayer.addTo(mapObj);
              if (!mapObj.hasLayer(window.satelliteLabelsLayer)) window.satelliteLabelsLayer.addTo(mapObj);
            }
          }

          if (mapObj) {
            try { mapObj.setView([tLat, tLng], 19, { animate: true }); } catch (_) {}
          }
        }

        if (rawP < 1) {
          window._earthIntroRafId = requestAnimationFrame(animateSequence);
        } else {
          window._earthIntroRafId = null;
          setTimeout(() => {
            if (hudBadge) {
              hudBadge.style.opacity = '0';
              setTimeout(() => hudBadge.remove(), 450);
            }
          }, 450);
        }
      };

      window._earthIntroRafId = requestAnimationFrame(animateSequence);
    } else if (mapObj) {
      mapObj.setView([tLat, tLng], 15, { animate: false });
      mapObj.flyTo([tLat, tLng], 17, { animate: true, duration: 1.5 });
    }
  };
})();
