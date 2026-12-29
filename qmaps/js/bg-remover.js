// =========================================================================
// QMAPS HELPER: AUTO REMOVE BG + FREE STUDIO ENHANCE (CLIENT-SIDE CANVAS)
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

  // Perhalus kulit ringan + seimbangkan cahaya studio (100% lokal di Canvas)
  function enhancePortraitCanvas(ctx, w, h) {
    const src = ctx.getImageData(0, 0, w, h), d = src.data;
    const out = new Uint8ClampedArray(d);
    const isSkin = (r, g, b) => r > 75 && g > 38 && b > 22 && r > g && r > b && (r - Math.min(g, b)) > 14 && Math.abs(r - g) > 10;

    // 1. Auto exposure ringan jika foto rata-rata terlalu gelap
    let lumSum = 0, cnt = 0;
    for (let i = 0; i < d.length; i += 16) {
      if (d[i + 3] > 180) { lumSum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; cnt++; }
    }
    const avgLum = cnt ? lumSum / cnt : 128;
    const lift = avgLum < 118 ? Math.min(18, (118 - avgLum) * 0.45) : 4;

    // 2. Bilateral-lite smoothing khusus piksel kulit (mata & bibir tetap tajam)
    const row = w * 4;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = (y * w + x) * 4, a = d[i + 3];
        if (a < 30) continue;
        let r = d[i], g = d[i + 1], b = d[i + 2];
        if (isSkin(r, g, b)) {
          let sr = r * 2, sg = g * 2, sb = b * 2, wt = 2;
          const nb = [i - 4, i + 4, i - row, i + row];
          for (let k = 0; k < 4; k++) {
            const j = nb[k];
            if (d[j + 3] > 120 && Math.abs(d[j] - r) + Math.abs(d[j + 1] - g) + Math.abs(d[j + 2] - b) < 42) {
              sr += d[j]; sg += d[j + 1]; sb += d[j + 2]; wt++;
            }
          }
          r = r * 0.55 + (sr / wt) * 0.45;
          g = g * 0.55 + (sg / wt) * 0.45;
          b = b * 0.55 + (sb / wt) * 0.45;
        }
        // 3. Studio tone: cerahkan halus, sedikit hangat & kontras rapi
        const adj = (v, warm = 0) => {
          const c = (v + lift + warm - 128) * 1.05 + 128;
          return c < 0 ? 0 : c > 255 ? 255 : c;
        };
        out[i] = adj(r, 3);
        out[i + 1] = adj(g, 1);
        out[i + 2] = adj(b, -1);
      }
    }
    src.data.set(out);
    ctx.putImageData(src, 0, 0);
  }

  // source: HTMLImageElement / HTMLVideoElement / HTMLCanvasElement / URL string
  window.removeBgToTransparentPng = async function (source, maxW = 480, enhance = true) {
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
          // Feather halus di tepi mask agar potongan bahu & rambut menyatu
          ctx.filter = 'blur(1px)';
          ctx.drawImage(r.segmentationMask, 0, 0, w, h);
          ctx.filter = 'none';
          ctx.globalCompositeOperation = 'source-in';
          ctx.drawImage(r.image, 0, 0, w, h);
          ctx.globalCompositeOperation = 'source-over';
          if (enhance) enhancePortraitCanvas(ctx, w, h);
          resolve(c.toDataURL('image/png'));
        } catch (e) { reject(e); }
      });
      model.send({ image: img }).catch(reject);
    });
  };
})();