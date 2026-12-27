// =========================================================================
// QMAPS MODULE: ROBLOX-STYLE 3D AVATAR LAYER (MAPLIBRE + THREE.JS + DRACO)
// File: qmaps/js/roblox-3d-avatar-layer.js
// Portal: ktng.asia
// =========================================================================
import * as THREE from 'https://esm.sh/three@0.170.0';
import { GLTFLoader } from 'https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'https://esm.sh/three@0.170.0/examples/jsm/loaders/DRACOLoader.js';
import { clone as cloneSkinned } from 'https://esm.sh/three@0.170.0/examples/jsm/utils/SkeletonUtils.js';

/**
 * Konfigurasi Default Layer Avatar 3D
 */
const DEFAULT_OPTIONS = {
  id: 'roblox-3d-avatar-layer',
  // URL file .glb (terkompresi Draco) berisi clip: "idle", "walk", "emote" / "ragdoll"
  modelUrl: 'https://ktng.asia/assets/models/roblox_agent_r6.glb',
  // URL decoder Draco CDN (bisa di-host lokal bila perlu offline)
  dracoDecoderPath: 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/',
  // Skala model 3D dalam meter dunia nyata (1.0 = tinggi asli file .glb, biasanya ~1.8m)
  modelScale: 1.6,
  // Kecepatan jalan default (meter per detik) saat mengikuti rute LineString
  moveSpeedMps: 6.5,
  // Batas zoom minimum untuk render 3D (di bawah nilai ini otomatis ganti ke marker 2D)
  minZoom3D: 14,
  // Arah cahaya matahari (derajat azimuth, 0 = utara, 135 = tenggara)
  sunAzimuthDeg: 135,
  // Durasi crossFade singkat (detik) agar transisi terasa kaku/snappy khas Roblox
  crossFadeDuration: 0.08,
  // Paksa mode interpolasi diskrit (THREE.InterpolateDiscrete) untuk gerak patah-patah R6/R15
  useDiscreteInterpolation: false,
  // Durasi animasi emote/ragdoll saat karakter diklik (ms)
  emoteDurationMs: 1800,
  // Daftar agen awal (bisa berupa 1 atau banyak unit/SR sekaligus)
  agents: [],
  // Callback opsional saat avatar diklik
  onAgentClick: null
};

// =========================================================================
// HELPER GEOMETRI, BEARING & CONTACT SHADOW RINGAN
// =========================================================================
function calcBearingDeg(lng1, lat1, lng2, lat2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLon = toRad(lng2 - lng1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function calcDistanceMeters(lng1, lat1, lng2, lat2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function shortestAngleDelta(fromDeg, toDeg) {
  return ((toDeg - fromDeg + 540) % 360) - 180;
}

/**
 * Normalisasi input rute (GeoJSON LineString atau Array [lng, lat])
 */
function normalizeRoute(routeInput) {
  if (!routeInput) return [];
  if (routeInput.type === 'LineString' && Array.isArray(routeInput.coordinates)) {
    return routeInput.coordinates;
  }
  if (routeInput.type === 'Feature' && routeInput.geometry?.type === 'LineString') {
    return routeInput.geometry.coordinates;
  }
  if (Array.isArray(routeInput)) {
    return routeInput.filter((pt) => Array.isArray(pt) && pt.length >= 2);
  }
  return [];
}

/**
 * Tekstur radial-gradient transparan untuk Fake Contact Shadow (tanpa shadow map GPU)
 */
function createContactShadowMesh(radius = 0.85) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(2, 6, 23, 0.58)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.24)');
  grad.addColorStop(1.0, 'rgba(2, 6, 23, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  const geometry = new THREE.CircleGeometry(radius, 20);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false
  });
  const shadow = new THREE.Mesh(geometry, material);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03; // sedikit di atas aspal agar tidak z-fighting
  return shadow;
}

/**
 * Fallback procedural R6 blocky rig apabila file .glb gagal dimuat / belum di-upload
 */
function createProceduralRobloxFallback() {
  const group = new THREE.Group();
  const matSkin = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.25, metalness: 0.05 });
  const matJacket = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.82, metalness: 0.0 });
  const matPants = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.0 });

  const makeBox = (w, h, d, mat, x, y, z, name) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.name = name;
    return mesh;
  };

  group.add(makeBox(0.45, 0.72, 0.42, matPants, -0.24, 0.36, 0, 'LeftLeg'));
  group.add(makeBox(0.45, 0.72, 0.42, matPants, 0.24, 0.36, 0, 'RightLeg'));
  group.add(makeBox(0.95, 0.78, 0.48, matJacket, 0, 1.11, 0, 'Torso'));
  group.add(makeBox(0.42, 0.72, 0.42, matJacket, -0.7, 1.08, 0, 'LeftArm'));
  group.add(makeBox(0.42, 0.72, 0.42, matJacket, 0.7, 1.08, 0, 'RightArm'));
  group.add(makeBox(0.58, 0.56, 0.56, matSkin, 0, 1.82, 0, 'Head'));

  return { scene: group, animations: [] };
}

/**
 * Konversi opsi interpolasi ke THREE.InterpolateDiscrete bila diinginkan
 */
function applySnappyInterpolation(clip, useDiscrete) {
  if (!useDiscrete || !clip?.tracks) return clip;
  const cloned = clip.clone();
  cloned.tracks.forEach((track) => {
    if (typeof track.setInterpolation === 'function') {
      track.setInterpolation(THREE.InterpolateDiscrete);
    }
  });
  return cloned;
}

/**
 * Mencari clip animasi berdasarkan kata kunci ("idle", "walk", "emote", "ragdoll")
 */
function findClipByKeywords(clips, keywords) {
  if (!Array.isArray(clips) || !clips.length) return null;
  for (const kw of keywords) {
    const found = clips.find((c) => c.name.toLowerCase().includes(kw));
    if (found) return found;
  }
  return null;
}

// =========================================================================
// FUNGSI UTAMA: addRoblox3DAvatarLayer(map, options)
// =========================================================================
export function addRoblox3DAvatarLayer(map, userOptions = {}) {
  const opts = { ...DEFAULT_OPTIONS, ...userOptions };
  const agentMap = new Map(); // id -> agent instance

  let scene = null;
  let camera = null;
  let renderer = null;
  let dracoLoader = null;
  let baseGltf = null;
  let isDisposed = false;
  let lastFrameTs = performance.now();

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const pickableMeshes = [];

  // Fallback marker 2D saat zoom < minZoom3D
  const createFallbackMarkerEl = (agent) => {
    const el = document.createElement('div');
    el.style.cssText =
      'width:12px;height:12px;border-radius:999px;background:#0284C7;border:2px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.45);cursor:pointer;';
    el.title = agent.name || agent.id;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      opts.onAgentClick?.(agent.id, agent);
    });
    return el;
  };

  /**
   * Membangun State Machine animasi untuk satu instance karakter
   */
  function setupAgentAnimation(agent, rootObj, animations) {
    const mixer = new THREE.AnimationMixer(rootObj);
    const clips = {
      idle: findClipByKeywords(animations, ['idle', 'stand', 'breath']),
      walk: findClipByKeywords(animations, ['walk', 'run', 'move']),
      emote: findClipByKeywords(animations, ['emote', 'ragdoll', 'wave', 'jump', 'dance'])
    };

    const actions = {};
    Object.entries(clips).forEach(([key, rawClip]) => {
      if (!rawClip) return;
      const clip = applySnappyInterpolation(rawClip, opts.useDiscreteInterpolation);
      const act = mixer.clipAction(clip);
      if (key === 'emote') {
        act.setLoop(THREE.LoopOnce, 1);
        act.clampWhenFinished = false;
      } else {
        act.setLoop(THREE.LoopRepeat, Infinity);
      }
      actions[key] = act;
    });

    agent.mixer = mixer;
    agent.actions = actions;
    agent.currentAnim = null;
    agent.emoteUntil = 0;

    if (actions.idle) {
      actions.idle.play();
      agent.currentAnim = 'idle';
    } else if (actions.walk) {
      actions.walk.play();
      agent.currentAnim = 'walk';
    }
  }

  function transitionAgentState(agent, nextState) {
    if (!agent.mixer || agent.currentAnim === nextState) return;
    const prevAction = agent.actions[agent.currentAnim];
    const nextAction = agent.actions[nextState];
    if (!nextAction) return;

    nextAction.reset();
    nextAction.setEffectiveWeight(1);
    nextAction.play();

    if (prevAction && prevAction !== nextAction) {
      // Transisi super cepat 0.08s agar kaku/snappy ala Roblox
      prevAction.crossFadeTo(nextAction, opts.crossFadeDuration, false);
    }
    agent.currentAnim = nextState;
  }

  function triggerAgentEmote(agent) {
    if (!agent) return;
    agent.emoteUntil = performance.now() + opts.emoteDurationMs;
    if (agent.actions?.emote) {
      transitionAgentState(agent, 'emote');
    } else {
      // Fallback visual ragdoll/lompat singkat untuk rig procedural
      agent.proceduralJumpTimer = 0.5;
    }
    opts.onAgentClick?.(agent.id, agent);
  }

  /**
   * Instantiate satu agen di scene Three.js (menggunakan SkeletonUtils.clone)
   */
  function attachAgentMesh(agent) {
    if (!scene || !baseGltf || agent.rootGroup) return;

    const rootGroup = new THREE.Group();
    rootGroup.userData.agentId = agent.id;

    // Clone rig dengan SkeletonUtils agar animasi antar unit independen
    // namun berbagi geometri & tekstur yang sama (hemat memori)
    const modelClone = cloneSkinned(baseGltf.scene);
    modelClone.scale.setScalar(agent.scale ?? opts.modelScale);

    modelClone.traverse((child) => {
      if (child.isMesh) {
        child.userData.agentId = agent.id;
        pickableMeshes.push(child);
      }
    });

    // Fake contact shadow ringan di bawah kaki
    const shadow = createContactShadowMesh(0.85 * ((agent.scale ?? opts.modelScale) / 1.6));
    rootGroup.add(shadow);
    rootGroup.add(modelClone);

    agent.rootGroup = rootGroup;
    agent.modelMesh = modelClone;
    scene.add(rootGroup);

    setupAgentAnimation(agent, modelClone, baseGltf.animations || []);
  }

  function addOrUpdateAgent(config) {
    const id = String(config.id || `agent_${agentMap.size + 1}`);
    const route = normalizeRoute(config.route);
    const startCoord = config.lngLat || route[0] || [114.67205, -3.410452];

    if (agentMap.has(id)) {
      const a = agentMap.get(id);
      if (Array.isArray(config.lngLat)) {
        // Deteksi perpindahan posisi untuk update bearing & state walk/idle
        const d = calcDistanceMeters(a.lng, a.lat, config.lngLat[0], config.lngLat[1]);
        if (d > 0.25) {
          a.targetHeading = calcBearingDeg(a.lng, a.lat, config.lngLat[0], config.lngLat[1]);
          a.lastMovedAt = performance.now();
        }
        a.lng = config.lngLat[0];
        a.lat = config.lngLat[1];
      }
      if (config.route) {
        a.route = route;
        a.routeIndex = 0;
        a.loopRoute = Boolean(config.loopRoute ?? a.loopRoute);
      }
      if (typeof config.speedMps === 'number') a.speedMps = config.speedMps;
      if (typeof config.heading === 'number') a.targetHeading = config.heading;
      if (a.marker2D) a.marker2D.setLngLat([a.lng, a.lat]);
      return a;
    }

    const agent = {
      id,
      name: config.name || id,
      lng: startCoord[0],
      lat: startCoord[1],
      heading: config.heading || 0,
      targetHeading: config.heading || 0,
      scale: config.scale ?? opts.modelScale,
      speedMps: config.speedMps ?? opts.moveSpeedMps,
      route,
      routeIndex: route.length > 1 ? 1 : 0,
      loopRoute: Boolean(config.loopRoute ?? true),
      lastMovedAt: 0,
      proceduralPhase: 0,
      proceduralJumpTimer: 0,
      rootGroup: null,
      modelMesh: null,
      mixer: null,
      actions: {},
      currentAnim: null,
      emoteUntil: 0,
      marker2D: null
    };

    if (typeof window.maplibregl !== 'undefined') {
      agent.marker2D = new window.maplibregl.Marker({
        element: createFallbackMarkerEl(agent),
        anchor: 'center'
      })
        .setLngLat([agent.lng, agent.lat])
        .addTo(map);
      agent.marker2D.getElement().style.display = map.getZoom() < opts.minZoom3D ? 'block' : 'none';
    }

    agentMap.set(id, agent);
    if (baseGltf) attachAgentMesh(agent);
    return agent;
  }

  // Click raycasting pada canvas MapLibre untuk memicu animasi emote / ragdoll
  function handleCanvasClick(e) {
    if (!camera || !scene || map.getZoom() < opts.minZoom3D || !pickableMeshes.length) return;
    const canvas = map.getCanvas();
    const rect = canvas.getBoundingClientRect();
    pointerNdc.x = ((e.originalEvent.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.originalEvent.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(pickableMeshes, true);
    if (hits.length > 0) {
      const hitId = hits[0].object.userData.agentId;
      const agent = agentMap.get(hitId);
      if (agent) triggerAgentEmote(agent);
    }
  }

  // =========================================================================
  // IMPLEMENTASI MapLibre CustomLayerInterface
  // =========================================================================
  const customLayer = {
    id: opts.id,
    type: 'custom',
    renderingMode: '3d',

    onAdd(glMap, gl) {
      camera = new THREE.Camera();
      scene = new THREE.Scene();

      // 1. Pencahayaan ringan: AmbientLight lembut + DirectionalLight mengikuti sudut bayangan peta
      const ambient = new THREE.AmbientLight(0xffffff, 0.78);
      scene.add(ambient);

      const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
      const sunRad = (opts.sunAzimuthDeg * Math.PI) / 180;
      sunLight.position.set(Math.sin(sunRad) * 60, 80, Math.cos(sunRad) * 60);
      scene.add(sunLight);

      renderer = new THREE.WebGLRenderer({
        canvas: glMap.getCanvas(),
        context: gl,
        antialias: true
      });
      renderer.autoClear = false;
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      // 2. Loader GLTF + DRACO
      dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath(opts.dracoDecoderPath);

      const gltfLoader = new GLTFLoader();
      gltfLoader.setDRACOLoader(dracoLoader);

      gltfLoader.load(
        opts.modelUrl,
        (gltf) => {
          if (isDisposed) return;
          baseGltf = gltf;
          agentMap.forEach((agent) => attachAgentMesh(agent));
          glMap.triggerRepaint();
        },
        undefined,
        (err) => {
          console.warn('[Roblox3DAvatarLayer] File .glb tidak ditemukan / gagal dimuat, menggunakan fallback R6 procedural.', err);
          if (isDisposed) return;
          baseGltf = createProceduralRobloxFallback();
          agentMap.forEach((agent) => attachAgentMesh(agent));
          glMap.triggerRepaint();
        }
      );

      // Inisialisasi agen dari options
      (opts.agents || []).forEach((a) => addOrUpdateAgent(a));

      // Event raycasting klik pada peta
      glMap.on('click', handleCanvasClick);
    },

    render(gl, matrix) {
      if (isDisposed || !scene || !camera || !renderer) return;

      const now = performance.now();
      const delta = Math.min(0.05, (now - lastFrameTs) / 1000);
      lastFrameTs = now;

      const currentZoom = map.getZoom();
      const isZoom3D = currentZoom >= opts.minZoom3D;
      const bounds = map.getBounds();

      // Update tiap agen (LOD, Frustum Culling, Pergerakan Rute & State Machine)
      let needsRepaint = false;

      agentMap.forEach((agent) => {
        // Toggle LOD: < minZoom3D -> sembunyikan model 3D, tampilkan marker 2D biasa
        if (agent.marker2D) {
          agent.marker2D.getElement().style.display = isZoom3D ? 'none' : 'block';
        }
        if (agent.rootGroup) {
          agent.rootGroup.visible = isZoom3D;
        }

        // Pergerakan rute tetap berjalan halus (ringan tanpa GPU)
        let isMoving = false;
        if (agent.route && agent.route.length > 1 && agent.routeIndex < agent.route.length) {
          const [tLng, tLat] = agent.route[agent.routeIndex];
          const distM = calcDistanceMeters(agent.lng, agent.lat, tLng, tLat);
          const stepM = agent.speedMps * delta;

          if (distM > 0.4) {
            isMoving = true;
            const ratio = Math.min(1, stepM / distM);
            agent.targetHeading = calcBearingDeg(agent.lng, agent.lat, tLng, tLat);
            agent.lng += (tLng - agent.lng) * ratio;
            agent.lat += (tLat - agent.lat) * ratio;
            agent.lastMovedAt = now;
            if (agent.marker2D) agent.marker2D.setLngLat([agent.lng, agent.lat]);
          } else {
            agent.lng = tLng;
            agent.lat = tLat;
            agent.routeIndex += 1;
            if (agent.routeIndex >= agent.route.length && agent.loopRoute) {
              agent.routeIndex = 0;
            }
          }
        } else if (now - agent.lastMovedAt < 450) {
          isMoving = true;
        }

        // Putar arah hadap halus menuju bearing
        agent.heading =
          (agent.heading + shortestAngleDelta(agent.heading, agent.targetHeading) * Math.min(1, delta * 12) + 360) % 360;

        // Jika di luar zoom 3D atau di luar viewport (Frustum Culling), HENTIKAN AnimationMixer
        const inViewport = bounds.contains([agent.lng, agent.lat]);
        if (!isZoom3D || !inViewport || !agent.rootGroup) {
          if (agent.rootGroup) agent.rootGroup.visible = false;
          return;
        }

        agent.rootGroup.visible = true;
        needsRepaint = true;

        // Update State Machine Animasi
        if (now < agent.emoteUntil) {
          if (agent.actions?.emote) transitionAgentState(agent, 'emote');
        } else {
          transitionAgentState(agent, isMoving ? 'walk' : 'idle');
        }

        // Update AnimationMixer (untuk .glb)
        if (agent.mixer) {
          agent.mixer.update(delta);
        }

        // Fallback animasi kaku R6 jika memakai procedural mesh
        if (!agent.actions?.walk && agent.modelMesh) {
          if (agent.proceduralJumpTimer > 0) {
            agent.proceduralJumpTimer = Math.max(0, agent.proceduralJumpTimer - delta);
            agent.modelMesh.position.y = Math.sin((agent.proceduralJumpTimer / 0.5) * Math.PI) * 1.1;
          } else {
            agent.modelMesh.position.y = 0;
          }
          const lArm = agent.modelMesh.getObjectByName('LeftArm');
          const rArm = agent.modelMesh.getObjectByName('RightArm');
          const lLeg = agent.modelMesh.getObjectByName('LeftLeg');
          const rLeg = agent.modelMesh.getObjectByName('RightLeg');
          if (lArm && rArm && lLeg && rLeg) {
            if (isMoving) {
              agent.proceduralPhase += delta * 11;
              const swing = Math.sign(Math.sin(agent.proceduralPhase)) * 0.48; // patah-patah khas R6
              lArm.rotation.x = swing;
              rArm.rotation.x = -swing;
              lLeg.rotation.x = -swing;
              rLeg.rotation.x = swing;
            } else {
              lArm.rotation.x = rArm.rotation.x = lLeg.rotation.x = rLeg.rotation.x = 0;
            }
          }
        }

        // Konversi [lng, lat] ke koordinat Mercator Three.js
        const merc = window.maplibregl.MercatorCoordinate.fromLngLat([agent.lng, agent.lat], 0);
        const s = merc.meterInMercatorCoordinateUnits();
        agent.rootGroup.position.set(merc.x, merc.y, merc.z);
        agent.rootGroup.scale.set(s, -s, s);
        agent.rootGroup.rotation.set(Math.PI / 2, (-agent.heading * Math.PI) / 180, 0);
      });

      if (!isZoom3D) return;

      // Render Three.js ke dalam konteks WebGL MapLibre
      camera.projectionMatrix = new THREE.Matrix4().fromArray(matrix);
      renderer.resetState();
      renderer.render(scene, camera);

      if (needsRepaint) {
        map.triggerRepaint();
      }
    },

    onRemove(glMap) {
      isDisposed = true;
      glMap.off('click', handleCanvasClick);

      agentMap.forEach((agent) => {
        if (agent.marker2D) agent.marker2D.remove();
        if (agent.mixer) agent.mixer.stopAllAction();
      });
      agentMap.clear();
      pickableMeshes.length = 0;

      if (scene) {
        scene.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => {
              if (m.map) m.map.dispose();
              m.dispose();
            });
          }
        });
      }
      dracoLoader?.dispose();
      renderer?.dispose();
      scene = null;
      camera = null;
      renderer = null;
    }
  };

  map.addLayer(customLayer);

  // Public Controller API untuk update real-time dari GPS / JSON / WebSocket
  return {
    layerId: opts.id,
    addOrUpdateAgent,
    updateAgentPosition(id, lngLat, heading) {
      return addOrUpdateAgent({ id, lngLat, heading });
    },
    setAgentRoute(id, routeGeoJsonOrArray, loopRoute = false) {
      return addOrUpdateAgent({ id, route: routeGeoJsonOrArray, loopRoute });
    },
    triggerEmote(id) {
      const a = agentMap.get(String(id));
      if (a) triggerAgentEmote(a);
    },
    removeAgent(id) {
      const key = String(id);
      const a = agentMap.get(key);
      if (!a) return;
      a.marker2D?.remove();
      if (a.rootGroup && scene) scene.remove(a.rootGroup);
      a.mixer?.stopAllAction();
      agentMap.delete(key);
    },
    removeLayer() {
      if (map.getLayer(opts.id)) map.removeLayer(opts.id);
    }
  };
}