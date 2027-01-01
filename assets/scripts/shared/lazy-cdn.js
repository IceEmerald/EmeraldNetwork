window.loadScriptOnce = function (key, url, integrity) {
  window.__libPromises = window.__libPromises || {};
  if (!window.__libPromises[key]) {
    window.__libPromises[key] = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = url;
      if (integrity) { s.integrity = integrity; s.crossOrigin = "anonymous"; }
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  return window.__libPromises[key];
};
