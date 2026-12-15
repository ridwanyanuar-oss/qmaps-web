// =========================================================================
// QMAPS MODULE: FACE VERIFICATION & FACE LOGIN ENGINE (100% CLIENT-SIDE)
// =========================================================================
(function () {
  if (window.__QMAPS_FACE_AUTH_LOADED__) return;
  window.__QMAPS_FACE_AUTH_LOADED__ = true;

  const FACE_API_JS = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/dist/face-api.js';
  const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
  const MATCH_THRESHOLD = 0.46; // Semakin kecil semakin ketat (0.45 - 0.50 ideal)

  let modelsReady = false;
  let loadingPromise = null;

  // 1. Muat library & model AI hanya saat dibutuhkan (Lazy Load)
  window.initQmapsFaceModels = async function () {
    if (modelsReady) return true;
    if (loadingPromise) return loadingPromise;

    loadingPromise = (async () => {
      if (typeof window.faceapi === 'undefined') {
        if (typeof window.loadExternalScriptOnce === 'function') {
          await window.loadExternalScriptOnce(FACE_API_JS);
        } else {
          await new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = FACE_API_JS;
            s.onload = resolve;
            s.onerror = reject;
            document.head.appendChild(s);
          });
        }
      }

      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
      ]);

      modelsReady = true;
      return true;
    })();

    return loadingPromise;
  };

  // 2. Deteksi & Ekstrak Vektor Wajah dari Canvas/Image/Video
  window.verifyHumanFaceAndExtractDescriptor = async function (mediaEl) {
    await window.initQmapsFaceModels();

    const detections = await faceapi
      .detectAllFaces(mediaEl, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.55 }))
      .withFaceLandmarks()
      .withFaceDescriptors();

    if (!detections || detections.length === 0) {
      return {
        valid: false,
        reason: 'Wajah manusia tidak terdeteksi. Pastikan pencahayaan cukup dan wajah menghadap kamera.'
      };
    }

    if (detections.length > 1) {
      return {
        valid: false,
        reason: 'Terdeteksi lebih dari 1 wajah. Pastikan hanya wajah Anda sendiri di dalam frame.'
      };
    }

    // Ubah Float32Array (128 angka) menjadi array JSON ringkas (4 desimal)
    const descriptorArray = Array.from(detections[0].descriptor).map(n => Number(n.toFixed(4)));

    return {
      valid: true,
      score: detections[0].detection.score,
      descriptorJson: JSON.stringify(descriptorArray)
    };
  };

  // 3. Bandingkan Wajah Kamera dengan Data Descriptor Tersimpan (Untuk Face Login)
  window.compareFaceWithSavedDescriptor = async function (mediaEl, savedDescriptorJson) {
    if (!savedDescriptorJson) {
      return { matched: false, reason: 'Akun ini belum memiliki data wajah terverifikasi.' };
    }

    const scan = await window.verifyHumanFaceAndExtractDescriptor(mediaEl);
    if (!scan.valid) {
      return { matched: false, reason: scan.reason };
    }

    let savedArr;
    try {
      savedArr = typeof savedDescriptorJson === 'string' ? JSON.parse(savedDescriptorJson) : savedDescriptorJson;
    } catch (_) {
      return { matched: false, reason: 'Format data wajah tidak valid.' };
    }

    if (!Array.isArray(savedArr) || savedArr.length !== 128) {
      return { matched: false, reason: 'Data biometrik wajah belum lengkap.' };
    }

    const currentArr = JSON.parse(scan.descriptorJson);
    const distance = faceapi.euclideanDistance(currentArr, savedArr);

    return {
      matched: distance <= MATCH_THRESHOLD,
      distance: Number(distance.toFixed(4)),
      reason: distance <= MATCH_THRESHOLD
        ? 'Wajah cocok!'
        : 'Wajah tidak cocok dengan pemilik NIK ini.'
    };
  };
})();
