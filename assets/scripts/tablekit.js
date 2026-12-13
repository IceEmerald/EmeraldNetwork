

(function () {
  'use strict';

  var EDGE = 7;
  var CLICK_TOL = 4;
  var MIN_COL = 32;
  var MIN_ROW = 24;
  var GRIP_SVG =
    '<svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">' +
    '<circle cx="2" cy="2" r="1.15"/><circle cx="5" cy="2" r="1.15"/><circle cx="8" cy="2" r="1.15"/>' +
    '<circle cx="2" cy="5" r="1.15"/><circle cx="5" cy="5" r="1.15"/><circle cx="8" cy="5" r="1.15"/>' +
    '<circle cx="2" cy="8" r="1.15"/><circle cx="5" cy="8" r="1.15"/><circle cx="8" cy="8" r="1.15"/>' +
    '</svg>';

  function docRect(el) {
    var r = el.getBoundingClientRect();
    return {
      left: r.left + window.pageXOffset,
      top: r.top + window.pageYOffset,
      width: r.width,
      height: r.height
    };
  }

  function px(v) { return Math.round(v) + 'px'; }

  function zoomOf(table) {
    var r = table.getBoundingClientRect();
    return (r.width / Math.max(1, table.offsetWidth)) || 1;
  }

  function contentWidthOf(table) {
    var p = table.parentElement;
    if (!p) return Infinity;
    var cs = window.getComputedStyle(p);

    if (isPlaced(table)) {
      var paper = table.closest && table.closest('.page');
      var host = paper || p;
      var zoom = zoomOf(table) || 1;
      var hr = host.getBoundingClientRect();
      var tr = table.getBoundingClientRect();

      var room = (hr.left + host.clientLeft + host.clientWidth - tr.left) / zoom - 10;
      return Math.max(64, room);
    }
    var pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);

    return Math.max(64, p.clientWidth - pad - 10);
  }

  function outerDelta(cell, dimension) {
    var cs = window.getComputedStyle(cell);
    var prop = dimension === 'w' ? 'width' : 'height';
    var off = dimension === 'w' ? cell.offsetWidth : cell.offsetHeight;
    return off - (parseFloat(cs[prop]) || 0);
  }
  function setOuterWidth(cell, w) {
    w = Math.max(8, w);
    cell.style.width = px(w - outerDelta(cell, 'w'));
  }
  function setOuterHeight(cell, h) {
    h = Math.max(6, h);
    cell.style.height = px(h - outerDelta(cell, 'h'));
  }

  function columnsOf(table) {
    var first = table.rows && table.rows[0];
    if (!first) return [];
    var out = [], col = 0;
    for (var i = 0; i < first.cells.length; i++) {
      var span = Math.max(1, first.cells[i].colSpan || 1);
      out.push({ cell: first.cells[i], start: col, span: span });
      col += span;
    }
    return out;
  }

  function entryAt(entries, visualCol) {
    for (var i = 0; i < entries.length; i++) {
      if (visualCol >= entries[i].start && visualCol < entries[i].start + entries[i].span) {
        return entries[i];
      }
    }
    return null;
  }

  function ensureFixed(table) {
    if (table.style.tableLayout === 'fixed' && /^\d+px$/.test(table.style.width || '')) return;
    var entries = columnsOf(table);
    var total = table.offsetWidth;
    for (var i = 0; i < entries.length; i++) {
      setOuterWidth(entries[i].cell, entries[i].cell.offsetWidth);
    }
    table.style.tableLayout = 'fixed';
    table.style.width = px(total);
  }

  function el(cls, html) {
    var d = document.createElement('div');
    d.className = 'emtk-' + cls;
    if (html) d.innerHTML = html;
    return d;
  }

  function isFloating(table) {
    return !!(table && table.style && table.style.position === 'absolute');
  }

  // A table can be "placed" (taken out of normal flow) in two ways:
  // absolutely positioned (legacy drops), or floated left/right — the
  // latter is what makes surrounding text wrap around it, Word-style.
  function isFloatStyled(table) {
    return !!(table && table.style && (table.style.float === 'left' || table.style.float === 'right'));
  }

  function isPlaced(table) {
    return isFloating(table) || isFloatStyled(table);
  }

  function containingBlockOf(node) {
    var p = node.parentElement;
    while (p && p !== document.documentElement) {
      var cs = window.getComputedStyle(p);
      if (cs.position !== 'static' || cs.transform !== 'none' ||
          cs.perspective !== 'none' || cs.filter !== 'none') {
        return p;
      }
      p = p.parentElement;
    }
    return document.body;
  }

  function Kit(opts) {
    opts = opts || {};
    this.root = typeof opts.root === 'string' ? document.getElementById(opts.root) : opts.root;
    if (!this.root || this.root.dataset.emtkBound) return;
    this.root.dataset.emtkBound = '1';

    this.onChange = opts.onChange || null;
    this.onSync = opts.onSync || null;
    this.onEngaged = opts.onEngaged || null;
    this.isEditable = opts.isEditable || null;
    this.minCol = opts.minColWidth || MIN_COL;
    this.minRow = opts.minRowHeight || MIN_ROW;

    this.table = null;
    this.selected = false;

    this.focused = null;
    this.hover = null;
    this.drag = null;
    this._lastCur = '';

    this._buildOverlay();
    this._bind();
  }

  Kit.prototype._buildOverlay = function () {
    var ov = document.createElement('div');
    ov.className = 'emtk-overlay';
    ov.hidden = true;
    this.$tint = el('tint');
    this.$hoverV = el('line line-v');
    this.$hoverH = el('line line-h');
    this.$grab = el('grab', GRIP_SVG);
    this.$grab.title = 'Drag to place table anywhere on the page (text wraps around a floating table). Drop an inline table on text to insert it in the flow there. Double-click to return a floating table to the text flow.';
    this.$corner = el('corner', '<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2 10 L10 2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/><path d="M6 10 L10 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>');
    this.$corner.title = 'Drag to resize table';
    ov.appendChild(this.$tint);
    ov.appendChild(this.$hoverV);
    ov.appendChild(this.$hoverH);
    ov.appendChild(this.$grab);
    ov.appendChild(this.$corner);
    document.body.appendChild(ov);
    this.$ov = ov;
  };

  Kit.prototype._bind = function () {
    var self = this, root = this.root;

    window.addEventListener('pointermove', function (e) {
      if (self.drag) return;
      if (self.$ov.contains(e.target)) return;
      var t = e.target && e.target.closest && e.target.closest('table');
      if (!t || !root.contains(t)) {

        var near = self.table;
        if (near && near.isConnected && root.contains(near) && self._editable(near)) {
          var nr = near.getBoundingClientRect();
          if (e.clientX >= nr.left - EDGE && e.clientX <= nr.right + EDGE &&
              e.clientY >= nr.top - EDGE && e.clientY <= nr.bottom + EDGE) {
            self._setHover(self._hitTest(near, e.clientX, e.clientY));
            self._sync();
            return;
          }
        }
        if (!self.selected && !self.focused) { self.table = null; self._hide(); }
        else { self._setHover(null); self._sync(); }
        return;
      }
      if (!self._editable(t)) { self._setHover(null); self._hide(); return; }
      if (self.table !== t) { self.table = t; self.selected = false; }
      self._setHover(self._hitTest(t, e.clientX, e.clientY));
      self._sync();
    }, true);

    document.addEventListener('pointerout', function (e) {
      if (e.relatedTarget) return;
      if (self.drag) return;
      if (!self.selected && !self.focused) { self.table = null; self._hide(); }
    });

    root.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      var target = e.target;
      var cell = target && target.closest && target.closest('td, th');
      var t = target && target.closest && target.closest('table');

      if ((!t || !root.contains(t)) && self.table) {
        var nr = self.table.getBoundingClientRect();
        if (e.clientX >= nr.left - EDGE && e.clientX <= nr.right + EDGE &&
            e.clientY >= nr.top - EDGE && e.clientY <= nr.bottom + EDGE) {
          t = self.table;
          cell = null;
        }
      }
      if (t && root.contains(t) && self._editable(t)) {
        if (self.table !== t) { self.table = t; self.selected = false; }
        if (cell && t.contains(cell)) {

          self.focused = t;

          self._sync();
        }
        self._setHover(self._hitTest(t, e.clientX, e.clientY));
        if (self.hover) {
          self._beginBorderDrag(e);
          return;
        }
        if (cell && t.contains(cell)) {
          if (self.selected) {

            self.selected = false;
            self._sync();
          }
          return;
        }

        return;
      }

      if (self.selected && self.table && !self.table.contains(e.target)) self._deselect();
      if (self.focused) {
        self.focused = null;
        self._sync();
      }
    }, true);

    document.addEventListener('selectionchange', function () {
      self._updateFocusFromSelection();
    });

    this.$grab.addEventListener('pointerdown', function (e) {
      if (!self.table || !self._editable(self.table)) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      e.stopPropagation();
      try {
        if (e.pointerId != null && self.$grab.setPointerCapture) self.$grab.setPointerCapture(e.pointerId);
      } catch (err) {}
      self._beginGrab(e);
    });

    this.$corner.addEventListener('pointerdown', function (e) {
      if (!self.table || !self._editable(self.table)) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      e.stopPropagation();
      try {
        if (e.pointerId != null && self.$corner.setPointerCapture) self.$corner.setPointerCapture(e.pointerId);
      } catch (err) {}
      self._beginCorner(e);
    });

    if (window.MutationObserver) {
      var pending = false;
      var mo = new MutationObserver(function () {
        if (pending || self.drag) return;
        pending = true;
        window.requestAnimationFrame(function () {
          pending = false;
          self._tableMaybeGone();
          if (self.table) self._sync();
          if (self.root.querySelector('.emtk-has-float') ||
              self.root.querySelector('table[style*="absolute"]')) {
            self._refreshFloatHosts();
          }
        });
      });
      mo.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
    }
    window.addEventListener('resize', function () {
      self._tableMaybeGone();
      if (self.table) self._sync();
    });

    var scrollQueued = false;
    var onScroll = function () {
      if (scrollQueued || !self.table || self.$ov.hidden) return;
      scrollQueued = true;
      window.requestAnimationFrame(function () {
        scrollQueued = false;
        if (self.table) self._sync();
      });
    };
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && self.drag && self.drag.mode === 'grab' && self.drag.moved) {
        self._cancelGrab();
        return;
      }
      if (e.key === 'Escape' && (self.selected || self.focused)) {
        self._deselect();
        self.focused = null;
        self._sync();
      }
    });

    this._refreshFloatHosts();
  };

  Kit.prototype._tableMaybeGone = function () {
    if (this.table && !this.root.contains(this.table)) {
      this.table = null;
      this.selected = false;
      this._setHover(null);
      this._hide();
    }
  };

  Kit.prototype._refreshFloatHosts = function () {
    var hosts = this.root.querySelectorAll('.emtk-has-float');
    for (var i = 0; i < hosts.length; i++) hosts[i].classList.remove('emtk-has-float');
    var tables = this.root.querySelectorAll('table');
    for (var j = 0; j < tables.length; j++) {
      if (isPlaced(tables[j]) && tables[j].parentElement) {
        var host = (tables[j].closest && tables[j].closest('.page-content')) ||
          tables[j].parentElement;
        host.classList.add('emtk-has-float');
      }
    }
  };

  Kit.prototype._editable = function (table) {
    if (!table || !this.root.contains(table)) return false;
    var host = table.closest && table.closest('[contenteditable="true"]');
    if (!host) return false;
    if (typeof this.isEditable === 'function') return !!this.isEditable(table, host);
    return true;
  };

  Kit.prototype.engagedTable = function () {
    var t = this.focused || (this.selected ? this.table : null);
    return (t && t.isConnected) ? t : null;
  };

  Kit.prototype._updateFocusFromSelection = function () {
    if (this.drag) return;
    var t = null;
    var insideRoot = false;
    var sel = window.getSelection();
    if (sel && sel.rangeCount) {
      var node = sel.anchorNode;
      var eln = node && (node.nodeType === 1 ? node : node.parentElement);
      if (eln && this.root.contains(eln)) {
        insideRoot = true;
        var cell = eln.closest ? eln.closest('td, th') : null;
        if (cell) {
          t = cell.closest('table');
          if (!t || !this.root.contains(t) || !this._editable(t)) t = null;
        }
      }
    }

    if (!insideRoot) return;
    var changed = this.focused !== t;
    this.focused = t;
    if (t && this.table !== t) this.table = t;
    if (changed && this.table) this._sync();
  };

  Kit.prototype._hitTest = function (table, cx, cy) {
    var entries = columnsOf(table);
    if (!entries.length) return null;
    var best = null;

    var first = table.rows[0];
    for (var i = 0; i < first.cells.length; i++) {
      var entry = entries[i];
      var cr = first.cells[i].getBoundingClientRect();
      var d = Math.abs(cx - cr.right);
      if (d > EDGE) continue;
      var half = entry.start + entry.span - 1;
      var left = entryAt(entries, half);
      var right = entryAt(entries, entry.start + entry.span);
      if (left === right) continue;
      var isLast = entry.start + entry.span === entries[entries.length - 1].start + entries[entries.length - 1].span;
      if (!best || d < best.d) {
        best = {
          type: 'col', d: d, x: cr.right,
          left: left, right: right, edge: isLast,
          cellTop: cr.top, cellBottom: cr.bottom
        };
      }
    }

    var rows = table.rows;
    for (var r = 0; r < rows.length; r++) {
      var rr = rows[r].getBoundingClientRect();
      var dy = Math.abs(cy - rr.bottom);
      if (dy > EDGE) continue;
      if (!best || dy < best.d) {
        best = { type: 'row', d: dy, y: rr.bottom, row: rows[r], rowIdx: r };
      }
    }
    return best;
  };

  Kit.prototype._setHover = function (h) {

    var cur = '';
    if (h && h.type === 'col') cur = 'col-resize';
    else if (h && h.type === 'row') cur = 'row-resize';
    if (cur !== this._lastCur) {
      this._lastCur = cur;
      this.root.style.cursor = cur;
    }

    var changed;
    if (this.hover && h) {
      changed = this.hover.type !== h.type ||
        Math.round(this.hover.x || -1e9) !== Math.round(h.x || -1e9) ||
        Math.round(this.hover.y || -1e9) !== Math.round(h.y || -1e9);
    } else {
      changed = !!this.hover || !!h;
    }
    this.hover = h;
    if (this.table && changed) this._sync();
  };

  Kit.prototype._sync = function () {
    var t = this.table;
    if (this.onEngaged) {
      var eng = (t && t.isConnected && (this.selected || this.focused ||
        (this.drag && (this.drag.mode === 'grab' || this.drag.mode === 'corner')))) ? t : null;
      if (eng !== this._engagedNotified) {
        this._engagedNotified = eng;
        try { this.onEngaged(eng); } catch (e) {}
      }
    }
    if (!t || !t.isConnected || !(this.hover || this.selected || this.focused || this.drag)) {
      if (this.onSync) this.onSync(null);
      this.$ov.hidden = true;
      return;
    }
    var vp = t.getBoundingClientRect();
    var rect = docRect(t);
    var zoom = zoomOf(t);
    var ov = this.$ov;
    ov.hidden = false;

    ov.style.left = px(vp.left);
    ov.style.top = px(vp.top);
    ov.style.setProperty('--emtk-s', zoom);
    ov.style.width = px(rect.width / zoom);
    ov.style.height = px(rect.height / zoom);

    this.$tint.style.display = this.selected ? '' : 'none';

    var engaged = this.selected || this.focused ||
      (this.drag && (this.drag.mode === 'grab' || this.drag.mode === 'corner'));
    this.$grab.style.left = px(-24);
    this.$grab.style.top = px(0);
    this.$grab.style.display = engaged ? '' : 'none';
    this.$corner.style.right = px(-22);
    this.$corner.style.bottom = px(-22);
    this.$corner.style.display = engaged && this._editable(t) ? '' : 'none';
    if (this.onSync) this.onSync(t);

    var hv = this.$hoverV, hh = this.$hoverH;
    if (!this.drag && this.hover && this.hover.type === 'col') {
      hv.style.display = '';
      hv.style.left = px((this.hover.x - vp.left) / zoom - 1);
      hv.style.top = px(0);
      hv.style.height = px(vp.height / zoom);
      hv.style.width = '';
    } else {
      hv.style.display = 'none';
    }
    if (!this.drag && this.hover && this.hover.type === 'row') {
      hh.style.display = '';
      hh.style.top = px((this.hover.y - vp.top) / zoom - 1);
      hh.style.left = px(0);
      hh.style.width = px(vp.width / zoom);
      hh.style.height = '';
    } else {
      hh.style.display = 'none';
    }
  };

  Kit.prototype._deselect = function () {
    this.selected = false;
    this._sync();
    if (!this.hover) this._hide();
  };

  Kit.prototype._hide = function () {
    this.$ov.hidden = true;
    if (this.onSync) this.onSync(null);
    this._setHover(null);
  };

  // Object-drag mode (Word/Google Docs style): from pointerdown until
  // pointerup, text selection is suppressed everywhere and the caret is
  // left untouched, so dragging a table can never sweep a text selection
  // across the document.
  Kit.prototype._setDragUi = function (on, cursor) {
    if (on) {
      if (!document.body.classList.contains('emtk-dragging')) {
        this._prevBodyUserSelect = document.body.style.userSelect;
        this._prevBodyWebkitUserSelect = document.body.style.webkitUserSelect;
      }
      document.body.classList.add('emtk-dragging');
      document.body.style.userSelect = 'none';
      document.body.style.webkitUserSelect = 'none';
      this.root.style.cursor = cursor || '';
    } else {
      document.body.classList.remove('emtk-dragging');
      document.body.style.userSelect = this._prevBodyUserSelect || '';
      document.body.style.webkitUserSelect = this._prevBodyWebkitUserSelect || '';
      this.root.style.cursor = '';
      this._lastCur = '';
    }
  };

  Kit.prototype._releaseCapture = function (el, pointerId) {
    try {
      if (el && pointerId != null && el.hasPointerCapture && el.hasPointerCapture(pointerId)) {
        el.releasePointerCapture(pointerId);
      }
    } catch (err) {}
  };

  Kit.prototype._saveSelection = function () {
    try {
      var sel = window.getSelection();
      if (sel && sel.rangeCount) return sel.getRangeAt(0).cloneRange();
    } catch (err) {}
    return null;
  };

  Kit.prototype._restoreSelection = function (rng) {
    if (!rng) return;
    try {
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(rng);
    } catch (err) {}
  };

  // Put a table back in normal flow: undo the absolute "floating" styles
  // _detach() applied (or a legacy persisted float), keeping its explicit
  // width / fixed layout from ensureFixed().
  Kit.prototype._clearFloatStyles = function (t) {
    var prev = t.__emtkPrev || {};
    t.style.position = prev.position || '';
    t.style.left = prev.left || '';
    t.style.top = prev.top || '';
    t.style.float = prev.float || '';
    t.style.margin = prev.margin || '';
    t.style.zIndex = prev.zIndex || '';
    t.style.maxWidth = prev.maxWidth || '';
    delete t.__emtkPrev;
    // A floating table records which page it belongs to so pagination can
    // put it back on that page after a reload (see Docs rehome step).
    t.removeAttribute('data-float-page');
    t.removeAttribute('data-float-index');
  };

  // Record the index of the page a floating table currently sits on.
  Kit.prototype._markFloatPage = function (t) {
    var page = t.closest && t.closest('.page');
    var idx = -1;
    if (page && this.root) {
      var pages = this.root.querySelectorAll('.page');
      for (var i = 0; i < pages.length; i++) {
        if (pages[i] === page) { idx = i; break; }
      }
    }
    if (idx >= 0) t.setAttribute('data-float-page', String(idx));
    else t.removeAttribute('data-float-page');
  };

  // Viewport rect -> coordinates in a containing block (layout px,
  // accounting for wrapper zoom and scroll), as used for left/top.
  Kit.prototype._rectToCbCoords = function (cb, rect, zoom) {
    var cr = cb.getBoundingClientRect();
    return {
      left: (rect.left - cr.left - cb.clientLeft) / zoom + cb.scrollLeft,
      top: (rect.top - cr.top - cb.clientTop) / zoom + cb.scrollTop
    };
  };

  // The .page under a viewport point (the dragged ghost is
  // pointer-events:none, so hit testing sees the paper underneath).
  Kit.prototype._pageAtPoint = function (x, y) {
    var els = document.elementsFromPoint(x, y) || [];
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (!el || !el.closest) continue;
      if (el.classList && el.classList.contains('emtk-overlay')) continue;
      var pg = el.closest('.page');
      if (pg) return pg;
    }
    return null;
  };

  // Reserve the table's in-flow footprint while it is dragged as a ghost.
  // Without this, position:absolute takes the table out of flow and the
  // text below jumps up and merges with the text above it.
  Kit.prototype._makePlaceholder = function (t) {
    var ph = document.createElement('div');
    ph.className = 'emtk-placeholder';
    ph.setAttribute('aria-hidden', 'true');
    ph.setAttribute('contenteditable', 'false');
    var cs = window.getComputedStyle(t);
    ph.style.height = px(Math.max(0, t.offsetHeight));
    // Carry the table's own vertical margins so neighbours collapse
    // around the hole exactly as they did around the table.
    ph.style.marginTop = px(parseFloat(cs.marginTop) || 0);
    ph.style.marginBottom = px(parseFloat(cs.marginBottom) || 0);
    return ph;
  };

  // Insertion slot (before/after a flow block) for a pointer position, in
  // whichever page's content the pointer is over — tables can be dropped
  // into the flow on any page. Returns null when the pointer is over empty
  // paper (margins, below the last block, ...), which means "float the
  // table at the drop position" instead. The dragged table itself never
  // participates: it is the ghost, and the placeholder only marks where it
  // came from.
  Kit.prototype._slotForPoint = function (table, placeholder, x, y) {
    function excluded(el) { return el === table || el === placeholder; }

    var caretNode = null;
    try {
      if (document.caretRangeFromPoint) {
        var r = document.caretRangeFromPoint(x, y);
        if (r) caretNode = r.startContainer;
      } else if (document.caretPositionFromPoint) {
        var p = document.caretPositionFromPoint(x, y);
        if (p) caretNode = p.offsetNode;
      }
    } catch (err) {}

    var host = caretNode ? (caretNode.nodeType === 1 ? caretNode : caretNode.parentElement) : null;
    var content = host && host.closest ? host.closest('.page-content') : null;
    if (!content) {
      var pg = this._pageAtPoint(x, y);
      content = pg ? pg.querySelector('.page-content') : null;
      if (!content) return null;
    }

    // Strict: the point is on a block in this content.
    if (host && content.contains(host)) {
      var el = host;
      while (el && el !== content && el.parentElement !== content) el = el.parentElement;
      if (el && el !== content && el.parentElement === content &&
          !excluded(el) && el.tagName !== 'TABLE' &&
          !(el.classList && el.classList.contains('emdocs-pdf-page')) &&
          !(el.contains && el.contains(table))) {
        var rect = el.getBoundingClientRect();
        if (rect.height > 0 && y >= rect.top && y <= rect.bottom) {
          return {
            container: content, ref: el,
            before: y < rect.top + rect.height / 2
          };
        }
      }
    }

    // Fallback for small gaps (e.g. the placeholder pushed the target
    // block down by its own height, so the point lands between blocks):
    // nearest block, but only within a small distance — anything further
    // is empty paper, which means float instead of inline.
    var best = null, bestDist = Infinity, bestBefore = true;
    var kids = content.children;
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (excluded(k) || k.tagName === 'TABLE') continue;
      if (k.classList && k.classList.contains('emdocs-pdf-page')) continue;
      var kr = k.getBoundingClientRect();
      if (!(kr.height > 0)) continue;
      var dist = y < kr.top ? kr.top - y : (y > kr.bottom ? y - kr.bottom : 0);
      if (dist < bestDist) {
        bestDist = dist;
        best = k;
        bestBefore = y < kr.top + kr.height / 2;
      }
    }
    if (best && bestDist <= 60) {
      return { container: content, ref: best, before: bestBefore };
    }
    return null;
  };

  Kit.prototype._updateDropSlot = function (e) {
    var d = this.drag, t = this.table;
    if (!d || !d.moved || !t) return;
    // Judge the drop by where the ghost visually is (its centre), not by
    // the pointer pixel: the placeholder has shifted the text below the
    // origin, so the block under the pointer may no longer be under it.
    var r = t.getBoundingClientRect();
    d.slot = this._slotForPoint(t, d.placeholder || null, r.left + r.width / 2, r.top + r.height / 2);
  };

  Kit.prototype._beginBorderDrag = function (e) {
    var h = this.hover;
    if (!h) return;
    var t = this.table;
    e.preventDefault();
    e.stopPropagation();
    ensureFixed(t);
    var zoom = zoomOf(t);
    var d = { zoom: zoom, startX: e.clientX, startY: e.clientY };

    if (h.type === 'col') {
      d.mode = 'col';
      d.edge = h.edge;
      d.left = h.left;
      d.right = h.edge ? null : h.right;
      d.leftW = h.left.cell.offsetWidth;
      d.rightW = h.right ? h.right.cell.offsetWidth : 0;
      d.totalW = t.offsetWidth;
      d.maxW = contentWidthOf(t);
    } else {
      d.mode = 'row';
      d.row = h.row;
      d.h = h.row.offsetHeight;
    }

    this.drag = d;
    this._setHover(null);
    this._sync();
    this._setDragUi(true, d.mode === 'col' ? 'col-resize' : 'row-resize');
    this._hookWindow(this._onBorderMove.bind(this), this._onDragUp.bind(this));
  };

  Kit.prototype._onBorderMove = function (e) {
    var d = this.drag, t = this.table;
    if (!d) return;
    if (e.cancelable) e.preventDefault();
    if (d.mode === 'col') {
      var dx = (e.clientX - d.startX) / d.zoom;
      if (d.edge) {

        var minDx = -Math.max(0, d.leftW - this.minCol);
        if (dx < minDx) dx = minDx;
        if (dx > d.maxW - d.totalW) dx = d.maxW - d.totalW;
        setOuterWidth(d.left.cell, d.leftW + dx);
        t.style.width = px(d.totalW + dx);
      } else {
        var span = d.leftW + d.rightW;
        var lw = d.leftW + dx;
        var rw = d.rightW - dx;
        if (lw < this.minCol) { lw = this.minCol; rw = span - lw; }
        if (rw < this.minCol) { rw = this.minCol; lw = span - rw; }
        setOuterWidth(d.left.cell, lw);
        setOuterWidth(d.right.cell, rw);
      }
    } else {
      var dy = (e.clientY - d.startY) / d.zoom;
      var h = Math.max(this.minRow, d.h + dy);
      var cells = d.row.cells;
      for (var i = 0; i < cells.length; i++) setOuterHeight(cells[i], h);
    }
    this._sync();
  };

  Kit.prototype._onDragUp = function () {
    var mode = this.drag && this.drag.mode;
    var pointerId = this.drag && this.drag.pointerId;
    this.drag = null;
    this._setDragUi(false);
    if (mode === 'corner') this._releaseCapture(this.$corner, pointerId);
    this._setHover(null);
    this._unhookWindow();
    this._sync();
    this._emit(mode === 'corner' ? 'scale' : mode === 'row' ? 'rowresize' : 'colresize');
  };

  Kit.prototype._beginCorner = function (e) {
    var t = this.table;
    ensureFixed(t);
    var entries = columnsOf(t);
    var cols = [];
    for (var i = 0; i < entries.length; i++) {
      cols.push({ cell: entries[i].cell, w: entries[i].cell.offsetWidth });
    }
    this.drag = {
      mode: 'corner',
      pointerId: e.pointerId,
      zoom: zoomOf(t),
      cols: cols,
      baseW: t.offsetWidth,
      maxW: contentWidthOf(t),
      startX: e.clientX,
      startY: e.clientY
    };
    this._setDragUi(true, 'nwse-resize');
    this._hookWindow(this._onCornerMove.bind(this), this._onDragUp.bind(this));
  };

  Kit.prototype._onCornerMove = function (e) {
    var d = this.drag, t = this.table;
    if (!d) return;
    if (e.cancelable) e.preventDefault();
    var dx = (e.clientX - d.startX) / d.zoom;
    var f = d.baseW > 0 ? (d.baseW + dx) / d.baseW : 1;

    for (var i = 0; i < d.cols.length; i++) {
      var need = this.minCol / Math.max(1, d.cols[i].w);
      if (need > f) f = need;
    }

    var cap = d.maxW;
    if (d.baseW * f > cap) f = cap / d.baseW;
    for (var k = 0; k < d.cols.length; k++) setOuterWidth(d.cols[k].cell, d.cols[k].w * f);
    t.style.width = px(d.baseW * f);
    this._sync();
  };

  Kit.prototype._detach = function (t) {
    ensureFixed(t);
    var zoom = zoomOf(t);
    var cb = containingBlockOf(t);
    var tr = t.getBoundingClientRect();
    var coords = this._rectToCbCoords(cb, tr, zoom);
    var left = coords.left;
    var top = coords.top;

    if (!t.__emtkPrev) {
      t.__emtkPrev = {
        position: t.style.position,
        left: t.style.left,
        top: t.style.top,
        float: t.style.float,
        margin: t.style.margin,
        zIndex: t.style.zIndex,
        maxWidth: t.style.maxWidth
      };
    }
    t.style.position = 'absolute';
    t.style.left = px(left);
    t.style.top = px(top);
    t.style.margin = '0';
    t.style.zIndex = '5';
    t.style.maxWidth = 'none';
    if (!/\d/.test(t.style.width || '')) t.style.width = px(t.offsetWidth);

    var host = (t.closest && t.closest('.page-content')) || cb;
    host.classList.add('emtk-has-float');
    return {
      cb: cb,
      zoom: zoom,
      left: left,
      top: top,
      w: t.offsetWidth,
      h: t.offsetHeight
    };
  };

  // Turn the table into a floated table (Word-style text wrap) at its
  // current visual position: insert it in the flow at the block nearest
  // its top, float it left/right by which half its centre is on, then use
  // margins to shift it the rest of the way to the exact spot. Following
  // line boxes then wrap around it instead of running underneath it.
  // The insertion index and page are recorded so a reload can put it back
  // among the same blocks on the same page (Docs rehome step).
  Kit.prototype._placeFloat = function (t) {
    var content = t.closest && t.closest('.page-content');
    if (!content) return false;
    ensureFixed(t);
    var ghost = t.getBoundingClientRect();
    this._clearFloatStyles(t);
    ensureFixed(t);

    var ref = null, before = true, bestDist = Infinity;
    var kids = content.children;
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (k === t) continue;
      var kr = k.getBoundingClientRect();
      if (!(kr.height > 0)) continue;
      var dist = ghost.top < kr.top ? kr.top - ghost.top :
        (ghost.top > kr.bottom ? ghost.top - kr.bottom : 0);
      if (dist < bestDist) {
        bestDist = dist;
        ref = k;
        before = ghost.top < kr.top + kr.height / 2;
      }
    }
    if (ref) content.insertBefore(t, before ? ref : ref.nextSibling);
    else content.appendChild(t);

    var cr = content.getBoundingClientRect();
    var zoomX = (cr.width / Math.max(1, content.clientWidth)) || 1;
    var zoomY = (cr.height / Math.max(1, content.clientHeight)) || 1;
    var side = (ghost.left + ghost.width / 2) < (cr.left + cr.width / 2) ? 'left' : 'right';
    t.style.float = side;
    // Relative + z-index (no visual offset) lifts the float above
    // positioned siblings such as a PDF page's opaque background image,
    // which would otherwise paint over a floated table moved out of the
    // PDF holder into the page flow and make it look invisible.
    t.style.position = 'relative';
    t.style.left = '';
    t.style.top = '';
    t.style.zIndex = '5';
    t.style.maxWidth = '';
    t.style.margin = '0';

    var fr = t.getBoundingClientRect();
    var paper = content.closest('.page');
    var pr = paper ? paper.getBoundingClientRect() :
      { left: cr.left, top: cr.top, right: cr.right, bottom: cr.bottom };

    var mTop = (ghost.top - fr.top) / zoomY;
    var mLeft = 0, mRight = 0;
    if (side === 'left') mLeft = (ghost.left - fr.left) / zoomX;
    else mRight = (fr.right - ghost.right) / zoomX;
    // Word-like wrap distances on the text side and below.
    if (side === 'left') mRight = 8; else mLeft = 8;

    var predTop = fr.top + mTop * zoomY;
    if (predTop < pr.top) mTop += (pr.top - predTop) / zoomY;
    var predBottom = predTop + fr.height;
    if (predBottom > pr.bottom) mTop -= (predBottom - pr.bottom) / zoomY;
    if (side === 'left') {
      var predLeft = fr.left + mLeft * zoomX;
      if (predLeft < pr.left) mLeft += (pr.left - predLeft) / zoomX;
      var predRight = predLeft + fr.width;
      if (predRight > pr.right) mLeft -= (predRight - pr.right) / zoomX;
    } else {
      var predRight2 = fr.right - mRight * zoomX;
      if (predRight2 > pr.right) mRight -= (predRight2 - pr.right) / zoomX;
      var predLeft2 = predRight2 - fr.width;
      if (predLeft2 < pr.left) mRight += (predLeft2 - pr.left) / zoomX;
    }

    t.style.marginTop = px(mTop);
    t.style.marginLeft = px(mLeft);
    t.style.marginRight = px(mRight);
    t.style.marginBottom = px(4);
    this._markFloatPage(t);
    var idx = Array.prototype.indexOf.call(content.children, t);
    if (idx >= 0) t.setAttribute('data-float-index', String(idx));
    return true;
  };

  Kit.prototype._paperBounds = function (t, cb, zoom) {
    var paper = t.closest && t.closest('.page');
    if (paper && paper !== cb) {
      var pr = paper.getBoundingClientRect();
      var cr = cb.getBoundingClientRect();
      var left = (pr.left - cr.left - cb.clientLeft) / zoom + cb.scrollLeft;
      var top = (pr.top - cr.top - cb.clientTop) / zoom + cb.scrollTop;
      return {
        left: left,
        top: top,
        right: left + pr.width / zoom,
        bottom: top + pr.height / zoom
      };
    }

    return {
      left: 0,
      top: 0,
      right: cb.clientWidth,
      bottom: Infinity
    };
  };

  Kit.prototype._beginGrab = function (e) {
    var t = this.table;
    var d = {
      mode: 'grab',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      wasSelected: this.selected,
      savedSelection: this._saveSelection(),
      wasFloating: isPlaced(t),
      placeholder: null,
      slot: null,
      // Where the table lives right now, so a cancelled drag can put it
      // back even if the ghost was reparented to another page mid-drag.
      origParent: t ? t.parentNode : null,
      origNext: t ? t.nextSibling : null,
      origFloatPage: t ? t.getAttribute('data-float-page') : null,
      origFloatIndex: t ? t.getAttribute('data-float-index') : null
    };
    if (d.wasFloating && t) {
      d.floatSnapshot = {
        position: t.style.position,
        left: t.style.left,
        top: t.style.top,
        float: t.style.float,
        margin: t.style.margin,
        zIndex: t.style.zIndex,
        maxWidth: t.style.maxWidth
      };
    }
    this.drag = d;
    // Suppress text selection from the first pixel of the drag, not only
    // once the move threshold is crossed (see _setDragUi).
    this._setDragUi(true, 'grabbing');
    this._hookWindow(
      this._onGrabMove.bind(this),
      this._onGrabUp.bind(this),
      this._cancelGrab.bind(this)
    );
  };

  Kit.prototype._onGrabMove = function (e) {
    var d = this.drag, t = this.table;
    if (!d || !t) return;
    if (e.cancelable) e.preventDefault();

    if (!d.moved) {
      if (Math.abs(e.clientX - d.startX) <= CLICK_TOL &&
          Math.abs(e.clientY - d.startY) <= CLICK_TOL) return;
      d.moved = true;

      if (!isFloating(t)) {
        // Hold the table's place in the flow while the ghost moves, so
        // the text below does not jump up and merge with the text above.
        // Order matters: measure the placeholder and detach (which reads
        // the table's rect as the ghost's base position) BEFORE inserting
        // the placeholder — inserting it first would push the table down
        // by the placeholder's height and offset the whole drag by that
        // much, making the ghost trail far below the pointer and snap
        // back up on drop. All of this is synchronous, so the text below
        // never repaints into the vacated space.
        // A floated table occupies no flow height, so it needs no
        // placeholder; an inline table does (see above).
        var ph = isFloatStyled(t) ? null : this._makePlaceholder(t);
        var info = this._detach(t);
        if (ph && t.parentNode) {
          t.parentNode.insertBefore(ph, t);
          d.placeholder = ph;
        }
        d.cb = info.cb;
        d.zoom = info.zoom;
        d.baseLeft = info.left;
        d.baseTop = info.top;
        d.w = info.w;
        d.h = info.h;
      } else {
        d.cb = containingBlockOf(t);
        d.zoom = zoomOf(t);
        d.baseLeft = parseFloat(t.style.left) || 0;
        d.baseTop = parseFloat(t.style.top) || 0;
        d.w = t.offsetWidth;
        d.h = t.offsetHeight;
      }
      // The real table now follows the pointer as a ghost (see
      // .emtk-ghost in tablekit.css); pointer-events are off so hit
      // testing for the drop slot sees the text underneath it.
      t.classList.add('emtk-ghost');
    }

    var dx = (e.clientX - d.startX) / d.zoom;
    var dy = (e.clientY - d.startY) / d.zoom;

    // Cross-page drags: once the pointer is over another page, move the
    // ghost into that page's content (keeping its exact viewport spot) so
    // it can be dropped — floating or in-flow — on any page.
    var targetPage = this._pageAtPoint(e.clientX, e.clientY);
    var curPage = t.closest && t.closest('.page');
    if (targetPage && curPage && targetPage !== curPage) {
      var rectBefore = t.getBoundingClientRect();
      var host = targetPage.querySelector('.page-content') || targetPage;
      host.appendChild(t);
      var cb2 = containingBlockOf(t);
      d.cb = cb2;
      d.zoom = zoomOf(t) || d.zoom;
      var coords2 = this._rectToCbCoords(cb2, rectBefore, d.zoom);
      d.baseLeft = coords2.left - dx;
      d.baseTop = coords2.top - dy;
      d.w = t.offsetWidth;
      d.h = t.offsetHeight;
      dx = (e.clientX - d.startX) / d.zoom;
      dy = (e.clientY - d.startY) / d.zoom;
    }

    var left = d.baseLeft + dx;
    var top = d.baseTop + dy;

    var b = this._paperBounds(t, d.cb, d.zoom);
    var maxLeft = b.right - d.w;
    var maxTop = b.bottom - d.h;
    if (maxLeft < b.left) maxLeft = b.left;
    if (maxTop < b.top) maxTop = b.top;
    if (left < b.left) left = b.left;
    else if (left > maxLeft) left = maxLeft;
    if (top < b.top) top = b.top;
    else if (top > maxTop) top = maxTop;

    t.style.left = px(left);
    t.style.top = px(top);
    this._sync();
  };

  Kit.prototype._onGrabUp = function (e) {
    var d = this.drag;
    if (!d) { this._unhookWindow(); return; }

    if (d.moved) {
      if (e && typeof e.clientX === 'number') this._updateDropSlot(e);
      this._finishGrabMove(d, this.table);
      return;
    }

    this._unhookWindow();
    this.drag = null;
    this._setDragUi(false);
    this._releaseCapture(this.$grab, d.pointerId);
    var t = this.table;
    var now = Date.now();
    var isDouble = this._lastGrab && this._lastGrab.table === t &&
      (now - this._lastGrab.time) < 350;
    this._lastGrab = { table: t, time: now };

    if (isDouble && t && isPlaced(t)) {
      this._unfloat(t);
      return;
    }

    if (t && this._editable(t)) {
      try {
        var rng = document.createRange();
        rng.selectNode(t);
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(rng);
      } catch (err) {  }
      this.selected = true;
      this._sync();
    }
  };

  // Drop rules (Word + Google Docs combined):
  // - A table that started the drag floating stays floating wherever it
  //   is dropped; surrounding text wraps around it.
  // - An inline table dropped on text lands inline at that slot, on
  //   whichever page it is (Google Docs behaviour).
  // - An inline table dropped on empty paper floats there, Word-style,
  //   with text wrapping around it.
  // Double-clicking the move handle (or Table Design > Position) returns
  // a floating table to the flow.
  Kit.prototype._finishGrabMove = function (d, t) {
    this._unhookWindow();
    this.drag = null;
    this._setDragUi(false);
    this._releaseCapture(this.$grab, d && d.pointerId);
    if (!t || !t.isConnected) return;

    t.classList.remove('emtk-ghost');
    var ph = d.placeholder;
    var slot = d.slot;

    if (!d.wasFloating && slot && slot.container && slot.container.isConnected &&
        slot.ref && slot.ref.parentElement === slot.container) {
      this._clearFloatStyles(t);
      slot.container.insertBefore(t, slot.before ? slot.ref : slot.ref.nextSibling);
    } else if (!this._placeFloat(t)) {
      // Not inside a page content (exotic nesting): keep the absolute
      // ghost position rather than losing the table's place.
      if (!isFloating(t)) this._detach(t);
      this._markFloatPage(t);
    }
    if (ph && ph.parentNode) ph.parentNode.removeChild(ph);

    this._refreshFloatHosts();
    this.selected = true;
    try {
      var rng = document.createRange();
      rng.selectNode(t);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(rng);
    } catch (err) {}
    this._sync();
    this._emit('move');
  };

  // Cancel (pointercancel / Escape mid-drag): put the table exactly back
  // where it was and restore the selection the drag interrupted.
  Kit.prototype._cancelGrab = function () {
    var d = this.drag, t = this.table;
    if (!d || d.mode !== 'grab') return false;
    this._unhookWindow();
    this.drag = null;
    this._setDragUi(false);
    this._releaseCapture(this.$grab, d.pointerId);
    if (!t || !t.isConnected) return true;

    t.classList.remove('emtk-ghost');
    if (d.placeholder && d.placeholder.parentNode) {
      this._clearFloatStyles(t);
      d.placeholder.parentNode.insertBefore(t, d.placeholder);
      d.placeholder.parentNode.removeChild(d.placeholder);
    } else if (d.wasFloating && d.floatSnapshot) {
      var s = d.floatSnapshot;
      t.style.position = s.position;
      t.style.left = s.left;
      t.style.top = s.top;
      t.style.float = s.float || '';
      t.style.margin = s.margin;
      t.style.zIndex = s.zIndex;
      t.style.maxWidth = s.maxWidth;
      delete t.__emtkPrev;
      // The ghost may have been reparented to another page mid-drag.
      if (d.origParent && t.parentNode !== d.origParent) {
        if (d.origNext && d.origNext.parentNode === d.origParent) {
          d.origParent.insertBefore(t, d.origNext);
        } else {
          d.origParent.appendChild(t);
        }
      }
      if (d.origFloatPage == null) t.removeAttribute('data-float-page');
      else t.setAttribute('data-float-page', d.origFloatPage);
      if (d.origFloatIndex == null) t.removeAttribute('data-float-index');
      else t.setAttribute('data-float-index', d.origFloatIndex);
    }
    this.selected = !!d.wasSelected;
    this._restoreSelection(d.savedSelection);
    this._refreshFloatHosts();
    this._sync();
    return true;
  };

  Kit.prototype._unfloat = function (t) {
    if (!t || !isPlaced(t)) return false;
    this._clearFloatStyles(t);
    // Prev may have captured an already-floated state (saved by a later
    // drag's detach); returning to flow must clear placement outright.
    t.style.float = '';
    t.style.position = '';
    t.style.zIndex = '';
    t.style.left = '';
    t.style.top = '';
    this._refreshFloatHosts();
    this.selected = true;
    this._sync();
    this._emit('move');
    return true;
  };

  // Toggle a table between floating (Word-style, text wraps around it,
  // draggable anywhere on its page) and in-flow. Floating at the current
  // spot first; the user then drags it wherever they want. Returns true
  // if state changed.
  Kit.prototype.toggleFloat = function () {
    var t = this.engagedTable() || this.table;
    if (!t || !t.isConnected || !this._editable(t)) return false;
    if (isPlaced(t)) return this._unfloat(t);
    if (!this._placeFloat(t)) return false;
    this._refreshFloatHosts();
    this.table = t;
    this.selected = true;
    this._sync();
    this._emit('move');
    return true;
  };

  Kit.prototype._emit = function (type) {
    if (typeof this.onChange === 'function' && this.table) {
      this.onChange({ kit: 'emtablekit', type: type, table: this.table });
    }
  };

  Kit.prototype._hookWindow = function (onMove, onUp, onCancel) {
    this._wMove = onMove;
    this._wUp = onUp;
    this._wCancel = onCancel || onUp;
    // Non-passive so drags can preventDefault (stop native text
    // selection / scrolling from taking over the drag).
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', this._wCancel);
  };
  Kit.prototype._unhookWindow = function () {
    if (this._wMove) window.removeEventListener('pointermove', this._wMove);
    if (this._wUp) window.removeEventListener('pointerup', this._wUp);
    if (this._wCancel) window.removeEventListener('pointercancel', this._wCancel);
    this._wMove = this._wUp = this._wCancel = null;
  };

  window.EMTableKit = {
    attach: function (opts) { return new Kit(opts); }
  };
})();
