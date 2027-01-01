function secureRandomInt(maxExclusive) {
      var max = Math.floor(4294967296 / maxExclusive) * maxExclusive;
      var values = new Uint32Array(1);
      var x;
      do {
        crypto.getRandomValues(values);
        x = values[0];
      } while (x >= max);
      return x % maxExclusive;
    }

function sanitizeRedirectTarget(value, fallback) {
        if (!value || typeof value !== 'string') return fallback;

        var trimmed = value.trim();
        if (!trimmed || trimmed === '#' || trimmed.startsWith('//')) return fallback;
        if (/^javascript:/i.test(trimmed) || /^data:/i.test(trimmed)) return fallback;

        try {
            var parsed = new URL(trimmed, window.location.origin);
            if (parsed.origin !== window.location.origin) return fallback;
            return parsed.href || fallback;
        } catch (_) {
            if (trimmed.startsWith('/')) return window.location.origin + trimmed;
            return fallback;
        }
    }

function getDeviceId() {
        var id = null;
        try { id = localStorage.getItem('emerald.device.id'); } catch (_) {}
        if (!id) {
            var bytes = new Uint8Array(16);
            try { if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes); } catch (_) {}
            id = 'dev-' + Array.prototype.map.call(bytes, function (byte) { return byte.toString(16).padStart(2, '0'); }).join('');
            if (id === 'dev-' + '00'.repeat(16)) id = 'dev-' + Date.now().toString(36);
            try { localStorage.setItem('emerald.device.id', id); } catch (_) {}
        }
        return id;
    }

function attrsOf(el) {
    var out = [];
    Array.prototype.forEach.call(el.attributes, function (a) {
      if (a.name === 'data-ec-block' || a.name === 'contenteditable') return;
      out.push([a.name, a.value]);
    });
    return out;
  }

function applyAttrs(el, attrs) {
    Array.prototype.slice.call(el.attributes).forEach(function (a) {
      if (a.name !== 'data-ec-block' && a.name !== 'contenteditable') el.removeAttribute(a.name);
    });
    (attrs || []).forEach(function (pair) {
      if (!pair || typeof pair[0] !== 'string' || pair[0] === 'data-ec-block' || pair[0] === 'contenteditable') return;
      try { el.setAttribute(pair[0], pair[1]); } catch (_) {}
    });
  }

function textOffset(block, node, offset) {
      try { var r = document.createRange(); r.selectNodeContents(block); r.setEnd(node, offset); return r.toString().length; } catch (_) { return 0; }
    }

function storage() { return window.EmeraldIDBStorage || null; }

function readStore(key, fallback) {
        try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (e) { return fallback; }
    }

function writeStore(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { }
    }

function isMobileFlowchartDevice() {
  try {
    if (window.__FC_MOBILE__) return true;
    var ua = navigator.userAgent || navigator.vendor || '';
    if (/android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini|mobile/i.test(ua)) return true;
    if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return true;
    if (window.innerWidth <= 768) return true;
  } catch (e) {}
  return false;
}

function cssColorToHex(value) {
    var v = String(value == null ? "" : value).trim().toLowerCase();
    if (!v || v === "transparent" || v === "none" || v === "currentcolor" || v === "inherit") return "";
    if (v.charAt(0) === "#") {
      if (v.length === 7) return v;
      if (v.length === 4) return "#" + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
      return "";
    }
    var m = /^rgba?\(([^)]*)\)$/.exec(v);
    if (!m) return "";
    var parts = m[1].split(/[,\s\/]+/).filter(Boolean);
    if (parts.length < 3) return "";
    if (parts.length > 3 && parseFloat(parts[3]) === 0) return "";
    var hex = "#";
    for (var i = 0; i < 3; i++) {
      var n = Math.round(parseFloat(parts[i]));
      if (isNaN(n)) return "";
      hex += ("0" + Math.max(0, Math.min(255, n)).toString(16)).slice(-2);
    }
    return hex;
  }

function esc(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

function clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }
