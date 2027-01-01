window.addEventListener("load", function () {
  var run = function () {
    if (!document.querySelector('link[href*="atom-one-dark"]')) {
      var l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/atom-one-dark.min.css";
      document.head.appendChild(l);
    }
    Promise.all([
      window.loadScriptOnce("marked", "https://cdn.jsdelivr.net/npm/marked@18.0.5/lib/marked.umd.js", "sha384-ZD0fTOwPMHi7zM6WTVIWJR21I07lq0ccnqz3J6WMvQKG9thh4y7TA1QE6PJu0Af8"),
      window.loadScriptOnce("hljs", "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/highlight.min.js", "sha384-F/bZzf7p3Joyp5psL90p/p89AZJsndkSoGwRpXcZhleCWhd8SnRuoYo4d0yirjJp")
    ]).then(function () {
      if (window.setupMarked) window.setupMarked();
    }).catch(function () {});
  };
  if (window.requestIdleCallback) window.requestIdleCallback(run);
  else setTimeout(run, 1500);
});
