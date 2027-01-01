window.addEventListener("load", function () {
  var run = function () {
    if (!document.querySelector('link[href*="katex.min.css"]')) {
      var l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = "https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/katex.min.css";
      document.head.appendChild(l);
    }
    window.loadScriptOnce("katex", "https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/katex.min.js", "sha384-hIoBPJpTUs74ddyc4bFZSM1TVlQDA60VBbJS0oA934VSz82sBx1X7kSx2ATBDIyd").catch(function () {});
  };
  if (window.requestIdleCallback) window.requestIdleCallback(run);
  else setTimeout(run, 1500);
});
