(function() {
  if (window.__QMAPS_SPATIAL_GIS_LOADER__) return;
  window.__QMAPS_SPATIAL_GIS_LOADER__ = true;

  function loadModule(src) {
    return new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = resolve;
      s.onerror = resolve;
      document.head.appendChild(s);
    });
  }

  (async function() {
    await loadModule('js/gis-spatial-table.js?v=202612120440');
    await loadModule('js/gis-layer-styling.js?v=202612120440');
  })();
})();
