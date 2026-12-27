// =========================================================================
// QMAPS MODULE: ROBLOX-STYLE 3D AVATAR LAYER (TANPA FILE .GLB / ZERO-ASSET)
// File: qmaps/js/roblox-3d-avatar-layer.js
// Menggunakan: Three.js Procedural R6 Rig + Tekstur Canvas Woven & Wajah
//              (Tidak memerlukan file .glb atau decoder Draco)
// =========================================================================
import * as THREE from 'https://esm.sh/three@0.170.0';

const DEFAULT_OPTIONS = {
  id: 'roblox-3d-avatar-layer',
  modelScale: 1.8,          // Skala tinggi karakter (meter di peta)
  moveSpeedMps: 6.5,        // Kecepatan jalan mengikuti rute (m/s)
  minZoom3D: 14,            // Di bawah zoom ini otomatis ganti marker 2D
  sunAzimuthDeg: 135,       // Sudut arah matahari
  emoteDurationMs: 1200,    // Durasi lompat/lambai saat diklik
  agents: [],
  onAgentClick: null
};

// =========================================================================
// 1. HELPER GEOMETRI & TEKSTUR PROSEDURAL (PENGGANTI FILE .GLB)
// =========================================================================
function calcBearingDeg(lng1, lat1, lng2, lat2) {
  const r = (d) => (d * Math.PI) / 180;
  const dLon = r(lng2 - lng1);
  const y = Math.sin(dLon) * Math.cos(r(lat2));
  const x = Math.cos(r(lat1)) * Math.sin(r(lat2)) - Math.sin(r(lat1)) * Math.cos(r(lat2)) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function calcDistanceMeters(lng1, lat1, lng2, lat2) {
  const R = 6371000, r = (d) => (d * Math.PI) / 180;
  const dLat = r(lat2 - lat1), dLon = r(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const shortestAngleDelta = (a, b) => ((b - a + 540) % 360) - 180;

function normalizeRoute(routeInput) {
  if (!routeInput) return [];
  if (routeInput.type === 'LineString' && Array.isArray(routeInput.coordinates)) return routeInput.coordinates;
  if (routeInput.type === 'Feature' && routeInput.geometry?.type === 'LineString') return routeInput.geometry.coordinates;
  return Array.isArray(routeInput) ? routeInput.filter((pt) => Array.isArray(pt) && pt.length >= 2) : [];
}

// Tekstur wajah ikonik Roblox di atas Canvas
function createRobloxFaceTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#FDE047';
  ctx.fillRect(0, 0, 128, 128);
  // Mata
  ctx.fillStyle = '#0F172A';
  ctx.beginPath(); ctx.ellipse(42, 54, 7, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(86, 54, 7, 10, 0, 0, Math.PI * 2); ctx.fill();
  // Senyum klasik
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(64, 62, 26, 0.25 * Math.PI, 0.75 * Math.PI);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Tekstur kain jaket woven streetwear
function createWovenJacketTexture(baseHex = '#0284C7', stripeHex = '#0369A1') {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = stripeHex;
  ctx.lineWidth = 2;
  for (let i = 0; i < 64; i += 8) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 64); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(64, i); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

// Fake contact shadow transparan di bawah kaki
function createContactShadowMesh(radius = 0.8) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(2, 6, 23, 0.56)');
  g.addColorStop(0.55, 'rgba(2, 6, 23, 0.22)');
  g.addColorStop(1.0, 'rgba(2, 6, 23, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 20),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  return shadow;
}

// Builder Rig 3D R6 lengkap dengan pivot bahu & pinggul
function createRobloxR6Rig(sharedAssets, jacketColorHex) {
  const rig = new THREE.Group();
  const body = new THREE.Group();
  rig.add(body);

  const matSkin = sharedAssets.matSkin;
  const matHair = sharedAssets.matHair;
  const matPants = sharedAssets.matPants;
  const matBag = sharedAssets.matBag;
  const matJacket = jacketColorHex
    ? new THREE.MeshStandardMaterial({ map: createWovenJacketTexture(jacketColorHex, '#0F172A'), roughness: 0.82 })
    : sharedAssets.matJacket;

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.82, 0.48), matJacket);
  torso.position.set(0, 1.13, 0);
  body.add(torso);

  // Ransel di punggung (sisi -Z)
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.22), matBag);
  bag.position.set(0, 1.14, -0.34);
  body.add(bag);

  // Kepala dengan wajah menghadap +Z (depan)
  const headMats = [matSkin, matSkin, matSkin, matSkin, sharedAssets.matFace, matSkin];
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.54, 0.56), headMats);
  head.position.set(0, 1.84, 0);
  body.add(head);

  // Rambut atas & belakang
  const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.18, 0.60), matHair);
  hairTop.position.set(0, 2.08, -0.02);
  body.add(hairTop);

  // Pivot Lengan Kiri & Kanan (engsel di bahu atas)
  const makeArm = (xPos) => {
    const pivot = new THREE.Group();
    pivot.position.set(xPos, 1.46, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.76, 0.42), matJacket);
    arm.position.set(0, -0.34, 0);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.18, 0.40), matSkin);
    hand.position.set(0, -0.74, 0);
    pivot.add(arm, hand);
    return pivot;
  };
  const leftArm = makeArm(-0.70);
  const rightArm = makeArm(0.70);
  body.add(leftArm, rightArm);

  // Pivot Kaki Kiri & Kanan (engsel di pinggul)
  const makeLeg = (xPos) => {
    const pivot = new THREE.Group();
    pivot.position.set(xPos, 0.72, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.72, 0.44), matPants);
    leg.position.set(0, -0.36, 0);
    pivot.add(leg);
    return pivot;
  };
  const leftLeg = makeLeg(-0.24);
  const rightLeg = makeLeg(0.24);
  body.add(leftLeg, rightLeg);

  return { rig, body, head, leftArm, rightArm, leftLeg, rightLeg };
}

// =========================================================================
// 2. FUNGSI UTAMA: addRoblox3DAvatarLayer(map, options)
// =========================================================================
export function addRoblox3DAvatarLayer(map, userOptions = {}) {
  const opts = { ...DEFAULT_OPTIONS, ...userOptions };
  const agentMap = new Map();
  let scene = null, camera = null, renderer = null, sharedAssets = null;
  let isDisposed = false, lastFrameTs = performance.now();

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const pickableMeshes = [];

  const createFallbackMarkerEl = (agent) => {
    const el = document.createElement('div');
    el.style.cssText = 'width:12px;height:12px;border-radius:999px;background:#0284C7;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.45);cursor:pointer;';
    el.title = agent.name || agent.id;
    el.addEventListener('click', (e) => { e.stopPropagation(); opts.onAgentClick?.(agent.id, agent); });
    return el;
  };

  function attachAgentMesh(agent) {
    if (!scene || !sharedAssets || agent.rootGroup) return;
    const rootGroup = new THREE.Group();
    const parts = createRobloxR6Rig(sharedAssets, agent.jacketColor);
    parts.rig.scale.setScalar(agent.scale ?? opts.modelScale);

    parts.rig.traverse((child) => {
      if (child.isMesh) {
        child.userData.agentId = agent.id;
        pickableMeshes.push(child);
      }
    });

    const shadow = createContactShadowMesh(0.8 * ((agent.scale ?? opts.modelScale) / 1.8));
    rootGroup.add(shadow, parts.rig);

    agent.rootGroup = rootGroup;
    agent.parts = parts;
    scene.add(rootGroup);
  }

  function addOrUpdateAgent(config) {
    const id = String(config.id || `agent_${agentMap.size + 1}`);
    const route = normalizeRoute(config.route);
    const start = config.lngLat || route[0] || [114.67205, -3.410452];

    if (agentMap.has(id)) {
      const a = agentMap.get(id);
      if (Array.isArray(config.lngLat)) {
        const d = calcDistanceMeters(a.lng, a.lat, config.lngLat[0], config.lngLat[1]);
        if (d > 0.25) {
          a.targetHeading = calcBearingDeg(a.lng, a.lat, config.lngLat[0], config.lngLat[1]);
          a.lastMovedAt = performance.now();
        }
        a.lng = config.lngLat[0]; a.lat = config.lngLat[1];
      }
      if (config.route) { a.route = route; a.routeIndex = route.length > 1 ? 1 : 0; a.loopRoute = Boolean(config.loopRoute ?? a.loopRoute); }
      if (typeof config.speedMps === 'number') a.speedMps = config.speedMps;
      if (typeof config.heading === 'number') a.targetHeading = config.heading;
      if (a.marker2D) a.marker2D.setLngLat([a.lng, a.lat]);
      return a;
    }

    const agent = {
      id, name: config.name || id, jacketColor: config.jacketColor || null,
      lng: start[0], lat: start[1],
      heading: config.heading || 0, targetHeading: config.heading || 0,
      scale: config.scale ?? opts.modelScale,
      speedMps: config.speedMps ?? opts.moveSpeedMps,
      route, routeIndex: route.length > 1 ? 1 : 0,
      loopRoute: Boolean(config.loopRoute ?? true),
      lastMovedAt: 0, walkPhase: 0, emoteUntil: 0,
      rootGroup: null, parts: null, marker2D: null
    };

    if (typeof window.maplibregl !== 'undefined') {
      agent.marker2D = new window.maplibregl.Marker({ element: createFallbackMarkerEl(agent), anchor: 'center' })
        .setLngLat([agent.lng, agent.lat]).addTo(map);
      agent.marker2D.getElement().style.display = map.getZoom() < opts.minZoom3D ? 'block' : 'none';
    }

    agentMap.set(id, agent);
    if (scene && sharedAssets) attachAgentMesh(agent);
    return agent;
  }

  function handleCanvasClick(e) {
    if (!camera || !scene || map.getZoom() < opts.minZoom3D || !pickableMeshes.length) return;
    const rect = map.getCanvas().getBoundingClientRect();
    pointerNdc.x = ((e.originalEvent.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.originalEvent.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(pickableMeshes, true);
    if (hits.length > 0) {
      const a = agentMap.get(hits[0].object.userData.agentId);
      if (a) { a.emoteUntil = performance.now() + opts.emoteDurationMs; opts.onAgentClick?.(a.id, a); }
    }
  }

  const customLayer = {
    id: opts.id,
    type: 'custom',
    renderingMode: '3d',

    onAdd(glMap, gl) {
      camera = new THREE.Camera();
      scene = new THREE.Scene();

      // Pencahayaan ringan
      scene.add(new THREE.AmbientLight(0xffffff, 0.85));
      const sun = new THREE.DirectionalLight(0xfffbeb, 1.25);
      const rad = (opts.sunAzimuthDeg * Math.PI) / 180;
      sun.position.set(Math.sin(rad) * 50, 75, Math.cos(rad) * 50);
      scene.add(sun);

      // Material bersama (hemat memori untuk banyak agen)
      sharedAssets = {
        matSkin: new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.25 }),
        matFace: new THREE.MeshStandardMaterial({ map: createRobloxFaceTexture(), roughness: 0.25 }),
        matHair: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72 }),
        matPants: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 }),
        matBag: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 }),
        matJacket: new THREE.MeshStandardMaterial({ map: createWovenJacketTexture('#0284C7', '#0369A1'), roughness: 0.82 })
      };

      renderer = new THREE.WebGLRenderer({ canvas: glMap.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false;
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      (opts.agents || []).forEach((a) => addOrUpdateAgent(a));
      glMap.on('click', handleCanvasClick);
    },

    render(gl, matrix) {
      if (isDisposed || !scene || !camera || !renderer) return;
      const now = performance.now();
      const delta = Math.min(0.05, (now - lastFrameTs) / 1000);
      lastFrameTs = now;

      const isZoom3D = map.getZoom() >= opts.minZoom3D;
      const bounds = map.getBounds();
      let needsRepaint = false;

      agentMap.forEach((a) => {
        if (a.marker2D) a.marker2D.getElement().style.display = isZoom3D ? 'none' : 'block';
        if (a.rootGroup) a.rootGroup.visible = isZoom3D;

        let isMoving = false;
        if (a.route && a.route.length > 1 && a.routeIndex < a.route.length) {
          const [tLng, tLat] = a.route[a.routeIndex];
          const distM = calcDistanceMeters(a.lng, a.lat, tLng, tLat);
          if (distM > 0.4) {
            isMoving = true;
            const ratio = Math.min(1, (a.speedMps * delta) / distM);
            a.targetHeading = calcBearingDeg(a.lng, a.lat, tLng, tLat);
            a.lng += (tLng - a.lng) * ratio;
            a.lat += (tLat - a.lat) * ratio;
            a.lastMovedAt = now;
            if (a.marker2D) a.marker2D.setLngLat([a.lng, a.lat]);
          } else {
            a.lng = tLng; a.lat = tLat; a.routeIndex += 1;
            if (a.routeIndex >= a.route.length && a.loopRoute) a.routeIndex = 0;
          }
        } else if (now - a.lastMovedAt < 450) {
          isMoving = true;
        }

        a.heading = (a.heading + shortestAngleDelta(a.heading, a.targetHeading) * Math.min(1, delta * 12) + 360) % 360;

        if (!isZoom3D || !bounds.contains([a.lng, a.lat]) || !a.rootGroup || !a.parts) {
          if (a.rootGroup) a.rootGroup.visible = false;
          return;
        }

        a.rootGroup.visible = true;
        needsRepaint = true;

        // Animasi R6 Kaku / Snappy (Idle / Walk / Emote-Jump)
        const p = a.parts;
        if (now < a.emoteUntil) {
          // Emote: lompat & lambai tangan kanan
          const prog = 1 - (a.emoteUntil - now) / opts.emoteDurationMs;
          p.body.position.y = Math.abs(Math.sin(prog * Math.PI * 2)) * 0.65;
          p.rightArm.rotation.x = -Math.PI + Math.sin(prog * Math.PI * 8) * 0.4;
          p.leftArm.rotation.x = -0.3;
          p.leftLeg.rotation.x = 0.2;
          p.rightLeg.rotation.x = -0.2;
        } else if (isMoving) {
          // Walk: ayunan pendulum kaku + torso bobbing
          a.walkPhase += delta * 10;
          const step = Math.sign(Math.sin(a.walkPhase)) * 0.55;
          p.body.position.y = Math.abs(Math.sin(a.walkPhase)) * 0.08;
          p.leftArm.rotation.x = step;
          p.rightArm.rotation.x = -step;
          p.leftLeg.rotation.x = -step;
          p.rightLeg.rotation.x = step;
        } else {
          // Idle: bobbing napas kaku pelan
          a.walkPhase += delta * 2.5;
          p.body.position.y = Math.sin(a.walkPhase) * 0.03;
          p.leftArm.rotation.x = 0; p.rightArm.rotation.x = 0;
          p.leftLeg.rotation.x = 0; p.rightLeg.rotation.x = 0;
        }

        const merc = window.maplibregl.MercatorCoordinate.fromLngLat([a.lng, a.lat], 0);
        const s = merc.meterInMercatorCoordinateUnits();
        a.rootGroup.position.set(merc.x, merc.y, merc.z);
        a.rootGroup.scale.set(s, -s, s);
        a.rootGroup.rotation.set(Math.PI / 2, (-a.heading * Math.PI) / 180, 0);
      });

      if (!isZoom3D) return;
      camera.projectionMatrix = new THREE.Matrix4().fromArray(matrix);
      renderer.resetState();
      renderer.render(scene, camera);
      if (needsRepaint) map.triggerRepaint();
    },

    onRemove(glMap) {
      isDisposed = true;
      glMap.off('click', handleCanvasClick);
      agentMap.forEach((a) => a.marker2D?.remove());
      agentMap.clear();
      pickableMeshes.length = 0;
      if (scene) {
        scene.traverse((obj) => {
          obj.geometry?.dispose();
          if (obj.material) {
            (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach((m) => {
              m.map?.dispose();
              m.dispose();
            });
          }
        });
      }
      renderer?.dispose();
      scene = null; camera = null; renderer = null; sharedAssets = null;
    }
  };

  map.addLayer(customLayer);

  return {
    layerId: opts.id,
    addOrUpdateAgent,
    updateAgentPosition: (id, lngLat, heading) => addOrUpdateAgent({ id, lngLat, heading }),
    setAgentRoute: (id, route, loopRoute = false) => addOrUpdateAgent({ id, route, loopRoute }),
    triggerEmote: (id) => { const a = agentMap.get(String(id)); if (a) a.emoteUntil = performance.now() + opts.emoteDurationMs; },
    removeAgent: (id) => {
      const k = String(id), a = agentMap.get(k); if (!a) return;
      a.marker2D?.remove();
      if (a.rootGroup && scene) scene.remove(a.rootGroup);
      agentMap.delete(k);
    },
    removeLayer: () => { if (map.getLayer(opts.id)) map.removeLayer(opts.id); }
  };
}