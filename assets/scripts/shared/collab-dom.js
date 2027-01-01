(function () {
  'use strict';
  if (window.EmeraldCollabDom) return;

  function newId() {
    var a = new Uint8Array(8); crypto.getRandomValues(a);
    return 'b' + Array.prototype.map.call(a, function (n) { return n.toString(16).padStart(2, '0'); }).join('');
  }
  function blockEls(container) {
    var out = [];
    Array.prototype.forEach.call(container.childNodes, function (n) {
      if (n.nodeType === 1) out.push(n);
      else if (n.nodeType === 3 && n.nodeValue && n.nodeValue.trim()) {
        var p = document.createElement('p'); container.insertBefore(p, n); p.appendChild(n); out.push(p);
      }
    });
    return out;
  }
  function ensureIds(container) {
    blockEls(container).forEach(function (el) {
      if (!el.getAttribute('data-ec-block')) el.setAttribute('data-ec-block', newId());
    });
  }

  function createBlock(spec, id, withId) {
    var tag = (spec && spec.tag) || 'p', el;
    try { el = document.createElement(tag); } catch (_) { el = document.createElement('p'); }
    if (spec && spec.attrs) applyAttrs(el, spec.attrs);
    if (withId !== false && id) el.setAttribute('data-ec-block', id);
    el.innerHTML = spec && spec.html != null ? String(spec.html) : '';
    return el;
  }
  function read(container) {
    ensureIds(container);
    var blocks = {}, order = [];
    Array.prototype.forEach.call(container.children, function (el) {
      var id = el.getAttribute('data-ec-block'); if (!id) return;
      blocks[id] = { tag: (el.tagName || 'p').toLowerCase(), html: el.innerHTML, attrs: attrsOf(el) };
      order.push(id);
    });
    return { blocks: blocks, order: order };
  }
  function editableBlockAt(container, node) {
    if (!node) return null;
    var el = node.nodeType === 1 ? node : node.parentElement;
    if (!el || !container.contains(el)) return null;
    var block = el.closest('[data-ec-block]');
    return block && container.contains(block) ? block : null;
  }
  function touchedBlockIds(ops) {
    var set = {};
    (ops || []).forEach(function (op) {
      var p = String(op.path || '').split('.');
      if (p[0] === 'blocks' && p[1]) set[p[1]] = 1;
      if (p[0] === 'order' || p[0] === 'title' || p[0] === 'meta') set['*'] = 1;
    });
    return set;
  }

  function apply(container, state, opts) {
    opts = opts || {};
    var skip = opts.skip || {};
    var desiredOrder = Array.isArray(state.order) ? state.order.slice() : [];
    var blocks = state.blocks || {};
    var changed = false;
    var existing = {};
    Array.prototype.forEach.call(container.children, function (el) {
      var id = el.getAttribute('data-ec-block'); if (id) existing[id] = el;
    });

    Object.keys(existing).forEach(function (id) {
      if (desiredOrder.indexOf(id) === -1 && !skip[id]) { existing[id].remove(); changed = true; }
    });
    var nodes = [];
    desiredOrder.forEach(function (id) {
      var spec = blocks[id]; if (!spec) return;
      var el = existing[id];
      if (!el) {
        el = createBlock(spec, id, true); changed = true;
      } else if (!skip[id]) {
        var specTag = (spec.tag || 'p').toLowerCase();
        if ((el.tagName || 'p').toLowerCase() !== specTag) {
          var replacement = createBlock(spec, id, true);
          if (el.parentNode) el.parentNode.insertBefore(replacement, el);
          el.remove(); el = replacement; changed = true;
        } else {
          if (spec.attrs && JSON.stringify(attrsOf(el)) !== JSON.stringify(spec.attrs)) { applyAttrs(el, spec.attrs); changed = true; }
          var html = String(spec.html == null ? '' : spec.html);
          if (el.innerHTML !== html) { el.innerHTML = html; changed = true; }
        }
      }
      nodes.push(el);
    });

    var leftovers = [];
    Array.prototype.forEach.call(container.children, function (el) {
      var id = el.getAttribute('data-ec-block');
      if (id && skip[id] && desiredOrder.indexOf(id) === -1) leftovers.push(el);
    });
    leftovers.forEach(function (el) {
      var anchor = el.nextElementSibling;
      while (anchor && leftovers.indexOf(anchor) !== -1) anchor = anchor.nextElementSibling;
      var at = anchor ? nodes.indexOf(anchor) : -1;
      if (at === -1) nodes.push(el); else nodes.splice(at, 0, el);
    });

    var cursor = container.firstChild;
    nodes.forEach(function (el) {
      if (cursor === el) { cursor = cursor.nextSibling; return; }
      container.insertBefore(el, cursor || null); changed = true;
    });
    return changed;
  }

  window.EmeraldCollabDom = { newId: newId, ensureIds: ensureIds, read: read, apply: apply, createBlock: createBlock, editableBlockAt: editableBlockAt, touchedBlockIds: touchedBlockIds };
})();
