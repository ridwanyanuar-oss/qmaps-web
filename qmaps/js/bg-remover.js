// =========================================================================
// QMAPS HELPER: AUTO REMOVE BACKGROUND (MEDIAPIPE SELFIE SEGMENTATION)
// File: qmaps/js/bg-remover.js
// =========================================================================
(function () {
  let seg = null, ready = null;
  const MP_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation';

  function loadSelfieModel() {
    if (ready) return ready;
    ready = new Promise((res, rej) => {
      const init = () => {
        try {
          seg = new SelfieSegmentation({ locateFile: f => `${MP_URL}/${f}` });
          seg.setOptions({ modelSelection: 1 });
          res(seg);
        } catch (e) { rej(e); }
      };
      if (window.SelfieSegmentation) return init();
      const s = document.createElement('script');
      s.src = `${MP_URL}/selfie_segmentation.js`;
      s.crossOrigin = 'anonymous';
      s.onload = init;
      s.onerror = () => { ready = null; rej(new Error('Gagal memuat model AI')); };
      document.head.appendChild(s);
    });
    return ready;
  }

  // source: HTMLImageElement / HTMLVideoElement / HTMLCanvasElement / URL string
  window.removeBgToTransparentPng = async function (source, maxW = 480) {
    const model = await loadSelfieModel();
    let img = source;
    if (typeof source === 'string') {
      img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = source; });
    }
    const iw = img.naturalWidth || img.videoWidth || img.width;
    const ih = img.naturalHeight || img.videoHeight || img.height;
    const scale = Math.min(1, maxW / Math.max(iw, 1));
    const w = Math.max(1, Math.round(iw * scale)), h = Math.max(1, Math.round(ih * scale));

    return new Promise((resolve, reject) => {
      model.onResults(r => {
        try {
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          ctx.drawImage(r.segmentationMask, 0, 0, w, h);
          ctx.globalCompositeOperation = 'source-in';
          ctx.drawImage(r.image, 0, 0, w, h);
          resolve(c.toDataURL('image/png'));
        } catch (e) { reject(e); }
      });
      model.send({ image: img }).catch(reject);
    });
  };
})();
