/* EmeraldSuite live collaboration client.
 *
 * Shared transport, sharing dialog, limits, reconnect/offline queue and
 * presence overlay. Each app supplies a small adapter that turns its editor
 * state into a keyed JSON document and applies remote changes without
 * rebuilding the editor around the local selection.
 */
(function () {
  'use strict';
  if (window.EmeraldCollab) return;

  var LIMITS = { people: 20, editors: 8 };
  var REG = window.__EmeraldCollab = window.__EmeraldCollab || { active: {} };

  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function newMap() { return Object.create(null); }
  function unsafeKey(k) { return k === '__proto__' || k === 'constructor' || k === 'prototype'; }
  function safeKey(k) { return typeof k === 'string' && k !== '' && !unsafeKey(k); }
  function clone(v) { try { return structuredClone(v); } catch (_) { return JSON.parse(JSON.stringify(v)); } }
  function uid(n) {
    var a = new Uint8Array(n || 12); crypto.getRandomValues(a);
    var s = ''; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function equal(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function getPath(root, path) {
    if (typeof path !== 'string' || !path) return undefined;
    var p = path.split('.'), n = root;
    for (var i = 0; i < p.length; i++) {
      if (!isObj(n) || unsafeKey(p[i])) return undefined;
      n = n[p[i]];
    }
    return n;
  }
  function setPath(root, path, value, remove) {
    if (typeof path !== 'string' || !path) return;
    var p = path.split('.'), n = root;
    for (var i = 0; i < p.length - 1; i++) {
      if (!isObj(n) || unsafeKey(p[i])) return;
      if (!Object.prototype.hasOwnProperty.call(n, p[i]) || !isObj(n[p[i]])) {
        if (remove) return;
        // defineProperty keeps "__proto__" from reaching the prototype setter.
        Object.defineProperty(n, p[i], { value: {}, writable: true, enumerable: true, configurable: true });
      }
      n = n[p[i]];
    }
    var last = p[p.length - 1];
    if (!isObj(n) || unsafeKey(last)) return;
    if (remove) delete n[last];
    else Object.defineProperty(n, last, { value: value, writable: true, enumerable: true, configurable: true });
  }
  function applyOpsToState(state, ops) {
    if (!isObj(state)) return state;
    for (var i = 0; i < ops.length; i++) setPath(state, ops[i].path, ops[i].value, ops[i].action === 'delete');
    return state;
  }
  function diffObject(base, curr, prefix, out, depth) {
    if (equal(base, curr)) return out;
    if (depth > 18) return out;
    var bothObj = isObj(base) && isObj(curr);
    if (bothObj) {
      var keys = newMap();
      Object.keys(base).forEach(function (k) { keys[k] = 1; });
      Object.keys(curr).forEach(function (k) { keys[k] = 1; });
      Object.keys(keys).forEach(function (k) {
        var path = prefix ? prefix + '.' + k : k;
        if (!Object.prototype.hasOwnProperty.call(curr, k)) {
          if (base[k] !== undefined) out.push({ path: path, action: 'delete' });
        } else if (!Object.prototype.hasOwnProperty.call(base, k)) {
          out.push({ path: path, action: 'set', value: clone(curr[k]) });
        } else diffObject(base[k], curr[k], path, out, depth + 1);
      });
      return out;
    }
    if (curr !== undefined) out.push({ path: prefix, action: 'set', value: clone(curr) });
    else if (prefix) out.push({ path: prefix, action: 'delete' });
    return out;
  }
  function diffState(base, curr) {
    // Always emit granular leaf operations. Replacing a whole parent object
    // here would let two people editing different cells/blocks overwrite one
    // another's concurrent changes.
    return diffObject(isObj(base) ? base : {}, isObj(curr) ? curr : {}, '', [], 0);
  }

  function cleanPhoto(value) {
    if (typeof value !== 'string') return '';
    var v = value.trim();
    if (!v || v.length > 180 * 1024) return '';
    if (/^data:image\/(?:png|jpe?g|gif|webp|avif|bmp);/i.test(v)) return v;
    if (/^https:\/\//i.test(v)) return v;
    return '';
  }
  function loadScriptProfile() {
    return new Promise(function (resolve) {
      (async function () {
        var name = '', photo = '', email = '';
        try {
          if (window.EmeraldAuth && window.EmeraldAuth.ready) await window.EmeraldAuth.ready();
          var session = window.EmeraldAuth && window.EmeraldAuth.getSession ? await window.EmeraldAuth.getSession() : null;
          if (session && session.user) {
            email = session.user.email || session.user.username || '';
            if (typeof session.user.name === 'string') name = session.user.name.trim();
            if (!name && typeof session.user.displayName === 'string') name = session.user.displayName.trim();
            photo = cleanPhoto(session.user.photo);
          }
        } catch (_) {}
        try {
          var st = window.EmeraldIDBStorage;
          var p = null;
          if (st && st.ready) { try { await st.ready(); } catch (_) {} }
          if (st && st.getJSON) {
            try { p = await st.getJSON('emerald.account.profile'); } catch (_) { p = null; }
            if (!p) { try { p = await st.getJSON('emerald.account.profile', undefined, { noFetch: true }); } catch (_) { p = null; } }
          }
          if (!p) { try { p = st && st.getJSONSync ? st.getJSONSync('emerald.account.profile') : null; } catch (_) {} }
          if (!p && email) {
            try {
              p = JSON.parse(localStorage.getItem('emerald.account.profile.' + email) || localStorage.getItem('emerald.account.profile.' + email.toLowerCase()) || 'null');
            } catch (_) { p = null; }
          }
          if (p) {
            if (typeof p.name === 'string' && p.name.trim()) name = p.name.trim();
            photo = cleanPhoto(p.photo) || photo;
          }
        } catch (_) {}
        // Never invent a collaborator name from the email address: use the
        // signed-in account's real profile name/photo, or a neutral fallback.
        resolve({ name: name || 'Emerald user', photo: photo, email: email });
      })();
    });
  }

  function getAuthToken() {
    return (async function () {
      try {
        if (window.EmeraldAuth && window.EmeraldAuth.ready) await window.EmeraldAuth.ready();
        var s = window.EmeraldAuth && window.EmeraldAuth.getSession ? await window.EmeraldAuth.getSession() : null;
        return s && s.token ? s.token : '';
      } catch (_) { return ''; }
    })();
  }

  // Shared links are query based and stable: notes?shared=note_<id>.
  // The opaque <id> packs the room id and join token so a fresh browser can
  // join from the link alone while the visible URL stays on the page.
  var SHARE_PREFIX = { notes: 'note', docs: 'docs', sheets: 'sheets', slides: 'slides' };
  function encodeShareId(app, roomId, token) {
    var prefix = SHARE_PREFIX[app] || 'shared';
    var raw = String(roomId || '') + ':' + String(token || '');
    var b = btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
    return prefix + '_' + b;
  }
  function decodeShareId(value) {
    var m = String(value || '').match(/^([A-Za-z]+)_([A-Za-z0-9_-]+)$/);
    if (!m) return null;
    try {
      var b64 = m[2].replace(/-/g, '+').replace(/_/g, '/');
      b64 += '='.repeat((4 - b64.length % 4) % 4);
      var raw = atob(b64);
      var i = raw.indexOf(':');
      if (i < 1) return null;
      var roomId = raw.slice(0, i), token = raw.slice(i + 1);
      if (!/^[A-Za-z0-9_-]{16,64}$/.test(roomId) || !/^[A-Za-z0-9_-]{16,128}$/.test(token)) return null;
      return { roomId: roomId, token: token, prefix: m[1] };
    } catch (_) { return null; }
  }

  // A live shared session advertises itself in localStorage only while a tab
  // actually has that room open. A fresh tab in the same browser profile can
  // attach to it immediately; plain same-tab navigation clears the entry on
  // pagehide and keeps the remembered room suspended instead.
  var LIVE_PREFIX = 'emerald.collab.live.';
  var LIVE_TTL_MS = 120000;
  var TAB_ID = uid(12);
  function hashAuthToken(tok) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < tok.length; i++) {
      h ^= tok.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }
  function readAuthTokenSync() {
    try {
      var raw = sessionStorage.getItem('emerald.auth.session');
      if (raw) {
        var s = JSON.parse(raw);
        if (s && s.token) return String(s.token);
      }
    } catch (_) {}
    try {
      if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.getJSONSync === 'function') {
        var stored = window.EmeraldIDBStorage.getJSONSync('emerald.auth.session');
        if (stored && stored.token) return String(stored.token);
      }
    } catch (_) {}
    return '';
  }
  function livePrefix(app) { return LIVE_PREFIX + app + '.'; }
  function readLiveRawByKey(key) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }
  function liveEntryValid(app, live, now) {
    if (!live || live.app !== app || !live.roomId || !live.token) return false;
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(String(live.roomId)) || !/^[A-Za-z0-9_-]{16,128}$/.test(String(live.token))) return false;
    var at = Number(live.at) || 0;
    if (!at || now - at > LIVE_TTL_MS) return false;
    if (live.auth) {
      var tok = readAuthTokenSync();
      if (tok && hashAuthToken(tok) !== live.auth) return false;
    }
    return true;
  }
  function readLiveEntry(app) {
    var prefix = livePrefix(app);
    var now = Date.now();
    var best = null;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (!key || key.indexOf(prefix) !== 0) continue;
        var live = readLiveRawByKey(key);
        if (!liveEntryValid(app, live, now)) continue;
        if (!best || (Number(live.at) || 0) > (Number(best.at) || 0)) best = live;
      }
    } catch (_) {}
    return best;
  }
  function removeLiveEntry(app, match) {
    match = match || {};
    var prefix = livePrefix(app);
    try {
      var keys = [];
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (key && key.indexOf(prefix) === 0) keys.push(key);
      }
      keys.forEach(function (key) {
        var live = readLiveRawByKey(key);
        var ok = false;
        if (match.tabId && live && live.tabId === match.tabId) ok = true;
        else if (match.roomId && live && live.roomId === match.roomId) ok = true;
        else if (!match.tabId && !match.roomId && live && live.tabId === TAB_ID) ok = true;
        if (ok) localStorage.removeItem(key);
      });
    } catch (_) {}
  }
  // A Durable owner share record outlives the owner's tabs. The live entry
  // above is tab-scoped and vanishes when the last tab closes, which used to
  // make a still-open room impossible to resume without pasting the link.
  // This record stores only the room link ids + title, scoped by the owner's
  // auth fingerprint, and is removed on stop/end/delete. It is never used to
  // auto-open a plain app URL.
  var SAVED_SHARE_PREFIX = 'emerald.collab.share.';
  // A guest's joined collaboration is durable too: it stays on their Notes
  // welcome/list until they explicitly Leave (or the room ends/is deleted).
  // It is scoped by the guest's auth fingerprint and never auto-opens.
  var SAVED_MEMBER_PREFIX = 'emerald.collab.member.';
  function savedSharePrefix(app) { return SAVED_SHARE_PREFIX + app + '.'; }
  function savedMemberPrefix(app) { return SAVED_MEMBER_PREFIX + app + '.'; }
  function authHashSync() {
    var tok = readAuthTokenSync();
    return tok ? hashAuthToken(tok) : '';
  }
  function savedShareValid(app, rec) {
    if (!rec || rec.app !== app || !rec.roomId || !rec.token || !rec.auth) return false;
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(String(rec.roomId)) || !/^[A-Za-z0-9_-]{16,128}$/.test(String(rec.token))) return false;
    return true;
  }
  function savedShareMatches(rec, docId) {
    var id = String(docId == null ? '' : docId);
    if (!rec || !id) return false;
    if (String(rec.docId || '') === id || String(rec.localDocId || '') === id) return true;
    return id.indexOf('_collab_') === 0 && id === '_collab_' + String(rec.roomId || '');
  }
  function readSavedRecordsByPrefix(app, prefix, auth) {
    var out = [];
    if (!auth) return out;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (!key || key.indexOf(prefix) !== 0) continue;
        var rec = readLiveRawByKey(key);
        if (!savedShareValid(app, rec) || rec.auth !== auth) continue;
        out.push(rec);
      }
    } catch (_) {}
    return out;
  }
  function readSavedShares(app, auth) {
    return readSavedRecordsByPrefix(app, savedSharePrefix(app), auth);
  }
  function readSavedMemberships(app, auth) {
    return readSavedRecordsByPrefix(app, savedMemberPrefix(app), auth);
  }
  function newestRecord(list) {
    list.sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
    return list[0] || null;
  }
  function readSavedShare(app, authOverride) {
    var auth = authOverride != null ? String(authOverride || '') : authHashSync();
    if (!auth) return null;
    return newestRecord(readSavedShares(app, auth));
  }
  function readSavedMembership(app, authOverride) {
    var auth = authOverride != null ? String(authOverride || '') : authHashSync();
    if (!auth) return null;
    return newestRecord(readSavedMemberships(app, auth));
  }
  function readSavedShareForDoc(app, docId, authOverride) {
    var auth = authOverride != null ? String(authOverride || '') : authHashSync();
    if (!auth) return null;
    return newestRecord(readSavedShares(app, auth).filter(function (rec) { return savedShareMatches(rec, docId); }));
  }
  function readSavedMembershipForDoc(app, docId, authOverride) {
    var auth = authOverride != null ? String(authOverride || '') : authHashSync();
    if (!auth) return null;
    return newestRecord(readSavedMemberships(app, auth).filter(function (rec) { return savedShareMatches(rec, docId); }));
  }
  function removeSavedRecordsForRoomByPrefix(prefix, roomId, exceptKey) {
    if (!roomId) return;
    try {
      var keys = [];
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (key && key.indexOf(prefix) === 0) keys.push(key);
      }
      keys.forEach(function (key) {
        if (exceptKey && key === exceptKey) return;
        var rec = readLiveRawByKey(key);
        if (rec && rec.roomId === roomId) localStorage.removeItem(key);
      });
    } catch (_) {}
  }
  function removeSavedSharesForRoom(app, roomId, exceptKey) {
    removeSavedRecordsForRoomByPrefix(savedSharePrefix(app), roomId, exceptKey);
  }
  function removeSavedMembershipsForRoom(app, roomId) {
    removeSavedRecordsForRoomByPrefix(savedMemberPrefix(app), roomId);
  }
  function saveOwnerShare(app, data) {
    data = data || {};
    var auth = String(data.auth || '');
    var roomId = String(data.roomId || '');
    var token = String(data.token || '');
    if (!auth || !/^[A-Za-z0-9_-]{16,64}$/.test(roomId) || !/^[A-Za-z0-9_-]{16,128}$/.test(token)) return;
    var rec = {
      v: 1, app: app, roomId: roomId, token: token,
      docId: String(data.docId || ''), localDocId: String(data.localDocId || ''),
      title: String(data.title || 'Shared file').slice(0, 180),
      auth: auth, at: Number(data.at) || Date.now()
    };
    var key = savedSharePrefix(app) + auth + '.' + roomId;
    try {
      var prev = readLiveRawByKey(key);
      if (prev && prev.roomId === rec.roomId && prev.token === rec.token && prev.docId === rec.docId && prev.localDocId === rec.localDocId && prev.title === rec.title && prev.auth === rec.auth) return;
      removeSavedSharesForRoom(app, roomId, key);
      localStorage.setItem(key, JSON.stringify(rec));
    } catch (_) {}
  }
  function saveGuestMembership(app, data) {
    data = data || {};
    var auth = String(data.auth || '');
    var roomId = String(data.roomId || '');
    var token = String(data.token || '');
    if (!auth || !/^[A-Za-z0-9_-]{16,64}$/.test(roomId) || !/^[A-Za-z0-9_-]{16,128}$/.test(token)) return;
    var rec = {
      v: 1, app: app, roomId: roomId, token: token,
      docId: String(data.docId || ''), localDocId: String(data.localDocId || ''),
      title: String(data.title || 'Shared file').slice(0, 180),
      auth: auth, at: Number(data.at) || Date.now()
    };
    var key = savedMemberPrefix(app) + auth + '.' + roomId;
    try {
      var prev = readLiveRawByKey(key);
      if (prev && prev.roomId === rec.roomId && prev.token === rec.token && prev.docId === rec.docId && prev.localDocId === rec.localDocId && prev.title === rec.title && prev.auth === rec.auth) return;
      localStorage.setItem(key, JSON.stringify(rec));
    } catch (_) {}
  }
  function apiBaseFor(app) {
    if (window.EMERALD_COLLAB_BASES && window.EMERALD_COLLAB_BASES[app]) return window.EMERALD_COLLAB_BASES[app];
    var local = ['localhost', '127.0.0.1'].indexOf(location.hostname) !== -1;
    var ports = { notes: 8788, docs: 8789, sheets: 8790, slides: 8791 };
    if (local) return 'http://localhost:' + (ports[app] || 8789);
    return 'https://emeraldnetwork-' + app + '-collab.iceemerald.workers.dev';
  }

  function mount(adapter) {
    if (!window.WebSocket) return null;
    var app = adapter.app;
    var apiBase = String(adapter.apiBase || apiBaseFor(app)).replace(/\/+$/, '');
    var SESSION_KEY = 'emerald.collab.session.' + app;
    var PENDING_KEY = 'emerald.collab.pending.' + app;
    var LEAVE_SIGNAL_KEY = 'emerald.collab.left.' + app;

    var C = {
      adapter: adapter, app: app, apiBase: apiBase,
      roomId: null, token: null, link: null, socket: null, connected: false, connecting: false,
      role: 'view', isOwner: false, permission: 'edit', title: '', self: null, members: [], users: newMap(), selfId: null,
      base: null, snapshotLoaded: false, pending: [], pendingIds: new Set(), opSeq: 0, version: 0,
      syncTimer: null, presenceTimer: null, reconnectTimer: null, reconnectAttempt: 0, presenceFastTimer: null,
      roomOpen: false, modalOpen: false, closedByUser: false, started: false, everConnected: false, connectFailed: false, lastPresenceSent: '', lastCursorKey: '', overlayFrame: 0, pointer: null,
      pendingByRoom: newMap(), remoteQueue: [], localVersions: newMap(), stopping: false, endedNotified: false,
      memberHistory: newMap(), leftMembers: newMap(), cursorEls: newMap(), lastPresenceKey: '',
      suspended: false, suspendedDocId: '', suspendedTitle: '', docId: '', localDocId: '', liveAuth: '',
      els: {}
    };
    REG.active[app] = C;

    function authFingerprint() {
      return getAuthToken().then(function (tok) { return tok ? hashAuthToken(tok) : ''; });
    }
    function liveKey() { return livePrefix(app) + TAB_ID; }
    function currentLiveTitle() {
      if (C.suspended) return String(C.suspendedTitle || C.title || 'Shared Note').slice(0, 180);
      var t = '';
      try { t = String((typeof adapter.getTitle === 'function' && adapter.getTitle()) || C.title || 'Shared file'); } catch (_) { t = String(C.title || 'Shared file'); }
      return t.slice(0, 180);
    }
    function publishLive() {
      if (!C.roomId || !C.token) return;
      if (!C.roomOpen && !C.suspended) return;
      try {
        var auth = C.liveAuth;
        if (!auth) {
          var tok = readAuthTokenSync();
          auth = tok ? hashAuthToken(tok) : '';
        }
        var title = currentLiveTitle();
        var docId = C.docId || '';
        var localDocId = C.localDocId || C.docId || '';
        var at = Date.now();
        localStorage.setItem(liveKey(), JSON.stringify({
          roomId: C.roomId, token: C.token, docId: docId, localDocId: localDocId, title: title, app: app,
          tabId: TAB_ID, at: at, auth: auth, isOwner: !!C.isOwner, suspended: !!C.suspended
        }));
        if (C.isOwner && auth) {
          saveOwnerShare(app, { roomId: C.roomId, token: C.token, docId: docId, localDocId: localDocId, title: title, auth: auth, at: at });
        } else if (!C.isOwner && auth) {
          saveGuestMembership(app, { roomId: C.roomId, token: C.token, docId: docId, localDocId: localDocId, title: title, auth: auth, at: at });
        }
      } catch (_) {}
    }
    function clearLiveForTab() { removeLiveEntry(app, { tabId: TAB_ID }); }
    function clearLiveForRoom(roomId) {
      if (!roomId) return;
      removeLiveEntry(app, { roomId: roomId });
      removeSavedSharesForRoom(app, roomId);
      removeSavedMembershipsForRoom(app, roomId);
    }

    function setOffline(on) {
      if (C.els.modal) C.els.modal.classList.toggle('ec-offline', !!on);
    }

    function log() { try { console.debug.apply(console, ['[Collab:' + app + ']'].concat([].slice.call(arguments))); } catch (_) {} }
    function toast(msg, kind) {
      if (typeof adapter.toast === 'function') { try { adapter.toast(msg, kind || 'info'); return; } catch (_) {} }
      var t = document.getElementById('ec-collab-toast');
      if (!t) { t = document.createElement('div'); t.id = 'ec-collab-toast'; t.className = 'ec-collab-toast'; document.body.appendChild(t); }
      t.textContent = msg; t.classList.add('show'); clearTimeout(t._tm); t._tm = setTimeout(function () { t.classList.remove('show'); }, 2600);
    }

    async function authHeaders(extra) {
      var headers = Object.assign({ 'Content-Type': 'application/json' }, extra || {});
      var tok = await getAuthToken(); if (tok) headers.Authorization = 'Bearer ' + tok;
      return headers;
    }
    async function api(path, opts) {
      var res = await fetch(apiBase + path, Object.assign({}, opts || {}, { headers: await authHeaders((opts && opts.headers) || {}) }));
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) { var e = new Error(data.error || ('Request failed (' + res.status + ')')); e.code = data.code; e.status = res.status; e.data = data; throw e; }
      return data;
    }

    // ---------- share UI ----------
    function buttonHost() {
      if (typeof adapter.buttonHost === 'function') return adapter.buttonHost();
      if (adapter.buttonHost && adapter.buttonHost.nodeType === 1) return adapter.buttonHost;
      return document.querySelector('.ribbon-tabs-right') || document.querySelector('.nav-links') || document.body;
    }
    function injectUI() {
      var host = buttonHost();
      if (!host) return;
      // Reuse the host app's own placeholder when present (Notes ships the
      // button in its ribbon, between the color dropdown and Export).
      var btn = document.getElementById('ec-share-btn');
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button'; btn.id = 'ec-share-btn'; btn.className = 'ec-share-btn';
        btn.title = 'Share (live collaboration)';
        btn.setAttribute('aria-label', 'Share (live collaboration)');
        btn.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg><span class="ec-share-label">Share</span>';
        if (host.id === 'mainRibbonTabs' || host.classList.contains('ribbon-tabs-right')) host.insertBefore(btn, host.firstChild);
        else host.appendChild(btn);
      }
      btn.addEventListener('click', openModal);
      C.els.btn = btn;
      var overlay = document.createElement('div'); overlay.id = 'ec-collab-cursors'; overlay.className = 'ec-collab-cursors'; overlay.setAttribute('aria-hidden', 'true'); document.body.appendChild(overlay);
      C.els.overlay = overlay;
      var modal = document.createElement('div');
      modal.id = 'ec-share-modal'; modal.className = 'ec-modal'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-labelledby', 'ec-share-title'); modal.tabIndex = -1;
      modal.innerHTML =
        '<div class="ec-modal-card ec-share-card">' +
          '<div class="ec-live-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-4-4h-3"/><path d="M16 3.13a4 4 0 1 1 0 7.75"/></svg></div>' +
          '<h3 id="ec-share-title" class="ec-modal-title">Live Collaboration</h3>' +
          '<p class="ec-modal-sub" id="ec-share-sub"></p>' +
          '<button type="button" class="ec-icon-btn" id="ec-share-x" aria-label="Close sharing dialog" hidden>&times;</button>' +
          '<div class="ec-modal-body">' +
            '<div id="ec-share-start" class="ec-share-start">' +
              '<p>Edit together and see changes live. Up to 20 people can join, and 8 can edit.</p>' +
            '</div>' +
            '<div id="ec-share-active" class="ec-share-active" hidden>' +
              '<div class="ec-field-label">Collaboration Link</div>' +
              '<input type="text" id="ec-share-link" class="ec-link-input" readonly aria-label="Sharing link">' +
              '<p id="ec-access-hint" class="ec-access-hint"></p>' +
              '<div id="ec-perm-block">' +
                '<div class="ec-field-label">Permissions</div>' +
                '<div class="ec-seg" id="ec-perm-seg" role="group" aria-label="Link access"><button type="button" data-perm="edit">Can edit</button><button type="button" data-perm="view">Can view</button></div>' +
              '</div>' +
              '<div class="ec-field-label ec-people-label">Active collaborators<span id="ec-people-count" class="ec-people-count"></span></div>' +
              '<div id="ec-people-list" class="ec-people-list"></div>' +
              '<p class="ec-sync-note" id="ec-sync-note"></p>' +
            '</div>' +
            '<div id="ec-share-ended" class="ec-share-ended" hidden><div class="ec-ended-icon">!</div><h4 id="ec-ended-title">Sharing ended</h4><p id="ec-ended-text"></p><button type="button" class="ec-btn ec-btn-lime" id="ec-ended-ok">Close</button></div>' +
          '</div>' +
          '<div class="ec-modal-foot" id="ec-share-foot"><span class="ec-foot-status" id="ec-foot-status"></span><div class="ec-foot-actions"><button type="button" class="ec-btn ec-btn-close" id="ec-share-done">Close</button><button type="button" class="ec-btn ec-btn-danger" id="ec-leave-share" hidden>Leave</button><button type="button" class="ec-btn ec-btn-danger" id="ec-stop-share" hidden>Close Session</button><button type="button" class="ec-btn ec-btn-lime" id="ec-start-share" hidden>Start sharing</button><button type="button" class="ec-btn ec-btn-lime" id="ec-copy-link" hidden>Copy Link</button></div></div>' +
        '</div>';
      document.body.appendChild(modal);
      C.els.modal = modal;
      C.els.title = modal.querySelector('#ec-share-title'); C.els.sub = modal.querySelector('#ec-share-sub');
      C.els.start = modal.querySelector('#ec-share-start'); C.els.active = modal.querySelector('#ec-share-active');
      C.els.link = modal.querySelector('#ec-share-link'); C.els.copy = modal.querySelector('#ec-copy-link');
      C.els.seg = modal.querySelector('#ec-perm-seg'); C.els.permBlock = modal.querySelector('#ec-perm-block'); C.els.people = modal.querySelector('#ec-people-list');
      C.els.peopleCount = modal.querySelector('#ec-people-count'); C.els.accessHint = modal.querySelector('#ec-access-hint');
      C.els.stop = modal.querySelector('#ec-stop-share'); C.els.done = modal.querySelector('#ec-share-done');
      C.els.leave = modal.querySelector('#ec-leave-share');
      C.els.x = modal.querySelector('#ec-share-x'); C.els.startBtn = modal.querySelector('#ec-start-share');
      C.els.syncNote = modal.querySelector('#ec-sync-note'); C.els.footStatus = modal.querySelector('#ec-foot-status');
      C.els.ended = modal.querySelector('#ec-share-ended'); C.els.endedTitle = modal.querySelector('#ec-ended-title'); C.els.endedText = modal.querySelector('#ec-ended-text'); C.els.endedOk = modal.querySelector('#ec-ended-ok');
      C.els.foot = modal.querySelector('#ec-share-foot');

      modal.addEventListener('mousedown', function (e) { if (e.target === modal && C.modalOpen) closeModal(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && C.modalOpen) closeModal(); });
      C.els.x.addEventListener('click', closeModal);
      C.els.done.addEventListener('click', closeModal);
      C.els.startBtn.addEventListener('click', startShare);
      C.els.copy.addEventListener('click', copyLink);
      C.els.seg.addEventListener('click', onPermissionClick);
      C.els.stop.addEventListener('click', function () { requestStop(); });
      C.els.leave.addEventListener('click', function () { C.leave(); });
      // The end state is applied once by notifyEnded(); closing this notice
      // only dismisses the dialog so it can never reset the editor twice.
      C.els.endedOk.addEventListener('click', function () { closeModal(); });
      // Keep keyboard focus inside the dialog while it is open and restore
      // it to the Share button when the dialog closes.
      modal.addEventListener('keydown', function (e) {
        if (e.key !== 'Tab' || !C.modalOpen) return;
        var f = Array.prototype.filter.call(modal.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])'), function (el) {
          if (el.disabled || el.hidden || (el.closest && el.closest('[hidden]'))) return false;
          try { var cs = window.getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return false; } catch (_) {}
          return true;
        });
        if (!f.length) { e.preventDefault(); return; }
        var first = f[0], last = f[f.length - 1], active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || !modal.contains(active)) { e.preventDefault(); last.focus(); }
        } else if (active === last || !modal.contains(active)) { e.preventDefault(); first.focus(); }
      });
      updateShareButton();
    }
    function setModalView(view) {
      C.els.start.hidden = view !== 'start';
      C.els.active.hidden = view !== 'active';
      C.els.ended.hidden = view !== 'ended';
      if (C.els.modal) C.els.modal.classList.toggle('ec-ended-view', view === 'ended');
      C.els.foot.hidden = view === 'ended';
      if (C.els.copy) C.els.copy.hidden = view !== 'active';
      if (C.els.startBtn) C.els.startBtn.hidden = view !== 'start';
      if (C.els.stop && view !== 'active') C.els.stop.hidden = true;
      if (C.els.leave && view !== 'active') C.els.leave.hidden = true;
      var warn = C.els.modal && C.els.modal.querySelector('#ec-stop-confirm');
      if (warn) warn.hidden = true;
    }
    function openModal() {
      if (!C.els.modal) return;
      if (!C.roomOpen && typeof adapter.canShare === 'function' && !adapter.canShare()) { toast(adapter.shareUnavailableMessage || 'Open a file before sharing', 'info'); return; }
      if (!C.modalOpen) C._lastFocus = document.activeElement;
      C.modalOpen = true; C.els.modal.classList.add('show');
      if (!C.roomOpen) { setModalView('start'); C.els.sub.textContent = ''; }
      else { setModalView('active'); renderShareModal(); }
      updateFootStatus();
      setTimeout(function () { (C.roomOpen ? C.els.link : C.els.startBtn) && (C.roomOpen ? C.els.link : C.els.startBtn).focus(); }, 30);
    }
    function closeModal() {
      var wasOpen = C.modalOpen;
      C.modalOpen = false;
      if (C.els.modal) C.els.modal.classList.remove('show');
      if (!wasOpen) return;
      var prev = C._lastFocus; C._lastFocus = null;
      try { if (prev && prev.focus && document.contains(prev)) prev.focus(); } catch (_) {}
    }
    async function copyLink() {
      if (!C.link) return;
      try { await navigator.clipboard.writeText(C.link); }
      catch (_) { C.els.link.select(); try { document.execCommand('copy'); } catch (__) {} }
      C.els.copy.textContent = 'Copied'; setTimeout(function () { if (C.els.copy) C.els.copy.textContent = 'Copy Link'; }, 1600);
      toast('Link copied to clipboard', 'success');
    }
    function updateShareButton() {
      if (!C.els.btn) return;
      var stray = C.els.btn.querySelector && C.els.btn.querySelector('.ec-share-dot');
      if (stray && stray.parentNode) stray.parentNode.removeChild(stray);
      C.els.btn.title = !C.roomOpen ? 'Share (live collaboration)' : !C.connected ? 'Reconnecting to collaboration…' : C.pending.length ? 'Syncing changes…' : 'Live collaboration — open sharing settings';
    }
    function participantsList() {
      return (C.members || []).map(function (m) {
        return { id: m.id, name: m.name, photo: m.photo, color: m.color, role: m.role, isOwner: !!m.isOwner, isSelf: !!(C.self && m.id === C.self.id) };
      });
    }
    function renderNavAvatars(list) {
      var nav = document.getElementById('collabNavAvatars');
      if (!nav) return;
      list = Array.isArray(list) ? list : [];
      if (!C.roomOpen || !list.length) { nav.innerHTML = ''; return; }
      nav.innerHTML = list.map(function (user) {
        var name = String(user && user.name || 'Emerald user');
        var initial = esc(name.trim().charAt(0).toUpperCase() || '?');
        var photo = (user && typeof user.photo === 'string' && user.photo.length <= 250000 && /^(data:image\/|https:\/\/)/i.test(user.photo)) ? user.photo.replace(/"/g, '') : '';
        var inner = photo ? '<img class="collab-avatar-img" src="' + photo + '" alt="">' : initial;
        var label = name + (user.isSelf ? ' (You)' : '') + (user.isOwner ? ' \u00b7 Owner' : '');
        var crown = user.isOwner ? '<span class="collab-avatar-crown" title="Session Owner"><svg width="13" height="10" viewBox="0 0 13 10" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M1 8.5L2.5 3.5L5.5 6.5L6.5 1L7.5 6.5L10.5 3.5L12 8.5H1Z" stroke="#FFD700" stroke-width="1.4" stroke-linejoin="round" fill="rgba(255,215,0,0.15)"/></svg></span>' : '';
        return '<div class="collab-avatar' + (user.isSelf ? ' collab-avatar-me' : '') + '" style="background:' + esc(user.color || '#00b894') + '" title="' + esc(label) + '">' + inner + crown + '</div>';
      }).join('');
    }
    function notifyParticipants() {
      var list = participantsList();
      renderNavAvatars(list);
      if (typeof adapter.onParticipants === 'function') {
        try { adapter.onParticipants(list); } catch (e) { log('onParticipants failed', e); }
      }
    }
    function presenceStateKey() {
      var parts = [];
      (C.members || []).forEach(function (m) { if (m && m.id) parts.push(m.id); });
      Object.keys(C.leftMembers || {}).forEach(function (id) { parts.push('L' + id); });
      return parts.join('|');
    }
    function refreshPresenceUi(force) {
      var key = presenceStateKey();
      if (!force && key === C.lastPresenceKey) return;
      C.lastPresenceKey = key;
      if (C.modalOpen) renderShareModal();
    }
    function applyMembersList(list, keepLeft) {
      list = Array.isArray(list) ? list : [];
      var present = newMap();
      list.forEach(function (m) { if (m && safeKey(m.id)) present[m.id] = m; });
      if (!keepLeft) C.leftMembers = newMap();
      Object.keys(C.memberHistory || {}).forEach(function (id) {
        if (!present[id] && !C.leftMembers[id]) {
          C.leftMembers[id] = Object.assign({}, C.memberHistory[id], { leftAt: Date.now() });
        }
      });
      Object.keys(present).forEach(function (id) { delete C.leftMembers[id]; });
      C.members = list;
      list.forEach(function (m) { if (m && m.id) C.memberHistory[m.id] = Object.assign({}, m); });
      notifyParticipants();
      refreshPresenceUi(true);
    }
    function renderShareModal() {
      if (!C.els.modal) return;
      C.els.title.textContent = 'Live Collaboration';
      C.els.sub.textContent = '';
      C.els.link.value = C.link || '';
      Array.prototype.forEach.call(C.els.seg.querySelectorAll('button'), function (b) { b.classList.toggle('active', b.dataset.perm === C.permission); b.disabled = !C.isOwner; });
      if (C.els.permBlock) C.els.permBlock.hidden = !C.isOwner;
      C.els.accessHint.textContent = C.permission === 'edit' ? 'Anyone signed in with the link can edit.' : 'Anyone signed in with the link can only view.';
      C.els.stop.hidden = !C.isOwner;
      if (C.els.leave) C.els.leave.hidden = C.isOwner;
      if (C.els.copy) C.els.copy.hidden = !C.link;
      var current = (C.members || []).slice();
      var currentIds = newMap();
      current.forEach(function (m) { if (m && m.id) currentIds[m.id] = 1; });
      var left = Object.keys(C.leftMembers || {}).filter(function (id) { return !currentIds[id]; })
        .map(function (id) { return C.leftMembers[id]; })
        .sort(function (a, b) { return (a.leftAt || 0) - (b.leftAt || 0); });
      var rows = current.concat(left);
      C.els.peopleCount.textContent = '';
      C.els.people.innerHTML = rows.map(function (m) {
        var isMe = C.self && m.id === C.self.id;
        var isLeft = !!(C.leftMembers && m.id && C.leftMembers[m.id]);
        var initial = (m.name || '?').trim().charAt(0).toUpperCase();
        var avatar = m.photo ? '<img src="' + esc(m.photo) + '" alt="">' : esc(initial);
        return '<div class="ec-person' + (isLeft ? ' is-left' : '') + '"><span class="ec-avatar" style="background:' + esc(m.color || '#239a4d') + '">' + avatar + '</span><span class="ec-person-name">' + esc(m.name) + (isMe ? ' <em>(you)</em>' : '') + '</span><span class="ec-role-pill' + (m.role === 'edit' ? ' edit' : '') + '">' + (m.isOwner ? 'Owner' : m.role === 'edit' ? 'Can edit' : 'Can view') + '</span></div>';
      }).join('') || '<p class="ec-empty">No one else is here yet.</p>';
      updateSyncNote();
      updateFootStatus();
      updateShareButton();
    }
    function updateSyncNote() {
      if (!C.els.syncNote) return;
      var text = '';
      if (C.connected) text = C.pending.length ? 'Syncing ' + C.pending.length + ' change' + (C.pending.length === 1 ? '' : 's') + '…' : '';
      // Only talk about a lost connection once one actually existed; the first
      // join is "Connecting…" rather than a failure message.
      else if (C.everConnected) text = 'Connection lost. Your edits are saved on this device and will sync when you reconnect.';
      else if (C.connectFailed) text = 'Could not connect to the collaboration service. Retrying…';
      else if (C.roomOpen) text = 'Connecting…';
      C.els.syncNote.textContent = text;
    }
    function updateFootStatus() {
      if (!C.els.modal || !C.els.footStatus) return;
      var base = !C.roomOpen ? 'People with the link sign in with their Emerald account.'
        : C.isOwner ? 'Closing the dialog or this tab does not stop sharing.' : 'Only the owner can stop sharing.';
      C.els.footStatus.textContent = !C.roomOpen ? base : !C.connected ? 'Offline — changes saved on this device and will sync when you reconnect.' : C.pending.length ? 'Syncing changes…' : base;
    }

    async function onPermissionClick(e) {
      var b = e.target.closest('button[data-perm]'); if (!b || !C.isOwner || !C.roomId) return;
      var perm = b.dataset.perm; if (perm === C.permission) return;
      b.disabled = true;
      try {
        var res = await api('/api/collab/room/' + encodeURIComponent(C.roomId) + '/permission', { method: 'POST', body: JSON.stringify({ permission: perm }) });
        C.permission = res.permission || perm; renderShareModal();
        toast(C.permission === 'edit' ? 'People with the link can now edit' : 'People with the link can now view only', 'success');
      } catch (err) { toast(err.message || 'Could not change access', 'error'); }
      finally { b.disabled = false; }
    }

    // ---------- start / join / socket ----------
    async function startShare() {
      if (C.started) return;
      var suspended = suspendedInfo();
      if (suspended) { toast('Another file is still being shared. Open it to manage sharing.', 'info'); return; }
      C.started = true;
      if (C.els.startBtn) { C.els.startBtn.disabled = true; C.els.startBtn.textContent = 'Starting…'; }
      try {
        var state = clone(adapter.getState());
        var res = await api('/api/collab/create', { method: 'POST', body: JSON.stringify({ app: app, docId: String(adapter.getDocId() || ''), title: String(adapter.getTitle() || 'Untitled'), state: state }) });
        C.roomId = res.roomId; C.token = res.token; C.roomOpen = true; C.suspended = false; C.suspendedDocId = ''; C.suspendedTitle = ''; C.isOwner = true; C.role = 'edit'; C.permission = 'edit'; C.base = clone(state); C.snapshotLoaded = false; C.everConnected = false; C.connectFailed = false; C.title = String(adapter.getTitle() || 'Untitled'); C.endedNotified = false;
        C.link = shareUrlFor(C.roomId, C.token);
        writeShareUrl(); setModalView('active'); renderShareModal();
        C.docId = String(adapter.getDocId() || '');
        C.localDocId = C.docId;
        try {
          if (typeof adapter.onShareOpened === 'function') await adapter.onShareOpened({ isOwner: true, role: 'edit', title: C.title, docId: C.docId });
        } catch (_) {}
        storeSession(C.docId);
        try { C.liveAuth = await authFingerprint(); } catch (_) { C.liveAuth = ''; }
        publishLive();
        applyRoleToAdapter();
        connect(); toast('Sharing started', 'success');
      } catch (err) {
        C.started = false; if (C.els.startBtn) { C.els.startBtn.disabled = false; C.els.startBtn.textContent = 'Start sharing'; }
        if (err.status === 401 || err.code === 'auth-required') { toast('Sign in to share this file', 'error'); }
        else toast(err.message || 'Could not start sharing', 'error');
      }
    }
    function shareUrlFor(roomId, token) {
      return location.origin + location.pathname + '?shared=' + encodeShareId(app, roomId, token);
    }
    function writeShareUrl() {
      if (!C.roomId || !C.token) return;
      try {
        var url = shareUrlFor(C.roomId, C.token);
        if (location.href !== url) history.replaceState({}, document.title, url);
      } catch (_) {}
    }
    function clearShareUrl() {
      try {
        var u = new URL(location.href);
        if (!u.searchParams.has('shared')) return;
        u.searchParams.delete('shared');
        var q = u.searchParams.toString();
        history.replaceState(history.state, '', u.pathname + (q ? '?' + q : '') + u.hash);
      } catch (_) {}
    }
    var SESSION_VERSION = 2;
    function storeSession(docIdOverride, versionOverride, titleOverride) {
      try {
        var docId = '';
        if (C.suspended) docId = String(C.suspendedDocId || '');
        else if (docIdOverride != null) docId = String(docIdOverride);
        else { try { docId = String((typeof adapter.getDocId === 'function' && adapter.getDocId()) || ''); } catch (_) {} }
        var v = versionOverride != null ? versionOverride : SESSION_VERSION;
        var title = titleOverride != null ? String(titleOverride || '') : currentLiveTitle();
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({ roomId: C.roomId, token: C.token, docId: docId, suspended: !!C.suspended, v: v, title: title.slice(0, 180) }));
      } catch (_) {}
    }
    function clearSession() {
      try {
        var rid = C.roomId;
        if (!rid) { var saved = loadSession(); if (saved && saved.roomId) rid = saved.roomId; }
        sessionStorage.removeItem(SESSION_KEY);
        if (rid) localStorage.removeItem(PENDING_KEY + '.' + rid);
      } catch (_) {}
    }
    function loadSession() { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); } catch (_) { return null; } }
    // A suspended session keeps the room alive for collaborators while the
    // owner or guest works on a different file in this tab.
    function suspendedInfo() {
      var saved = loadSession();
      if (C.suspended && C.roomId && C.token) return { roomId: C.roomId, token: C.token, docId: C.suspendedDocId || '', link: C.link || shareUrlFor(C.roomId, C.token), title: (saved && saved.roomId === C.roomId && saved.title) || C.title || '' };
      if (saved && saved.suspended && saved.roomId && saved.token) return { roomId: saved.roomId, token: saved.token, docId: saved.docId || '', link: shareUrlFor(saved.roomId, saved.token), title: saved.title || '' };
      return null;
    }
    function parseLink() {
      try {
        var q = new URLSearchParams(location.search).get('shared');
        if (q) { var d = decodeShareId(q); if (d) return d; }
      } catch (_) {}
      // Older links put the room and token in the fragment.
      var h = String(location.hash || '');
      var m = h.match(/[#&]share=([A-Za-z0-9_-]{16,64})\.([A-Za-z0-9_-]{16,128})/);
      return m ? { roomId: m[1], token: m[2], legacy: true } : null;
    }

    async function joinRoom(roomId, token, fromLink) {
      if (C.connecting) return; C.connecting = true;
      try {
        var profile = await loadScriptProfile();
        var res = await api('/api/collab/join', { method: 'POST', body: JSON.stringify({ roomId: roomId, token: token, app: app, profile: profile }) });
        C.roomId = roomId; C.token = token; C.roomOpen = true; C.suspended = false; C.suspendedDocId = ''; C.suspendedTitle = ''; C.base = null; C.snapshotLoaded = false; C.everConnected = false; C.connectFailed = false; C.isOwner = !!res.isOwner; C.permission = res.permission || 'edit'; C.role = C.isOwner ? 'edit' : (res.permission === 'view' ? 'view' : 'edit'); C.title = res.title || 'Shared file'; C.endedNotified = false;
        C.link = shareUrlFor(roomId, token);
        C.started = true; writeShareUrl();
        if (C.els.modal) { setModalView('active'); renderShareModal(); }
        var localDocId = '';
        try { localDocId = String((typeof adapter.getDocId === 'function' && adapter.getDocId()) || ''); } catch (_) {}
        if (typeof adapter.onShareOpened === 'function') { try { await adapter.onShareOpened({ isOwner: C.isOwner, role: C.role, title: C.title, docId: res.docId || '', fromLink: !!fromLink }); } catch (_) {} }
        // Persist the canonical file id returned by the server. A shared-link
        // reload has no local file open yet, so reading adapter.getDocId()
        // before onShareOpened stored a placeholder/virtual id and the
        // suspended room could not be matched to its file later.
        var joinedDocId = String(res.docId || '');
        if (!joinedDocId) { try { joinedDocId = String((typeof adapter.getDocId === 'function' && adapter.getDocId()) || ''); } catch (_) {} }
        C.docId = joinedDocId;
        if (!localDocId) { try { localDocId = String((typeof adapter.getDocId === 'function' && adapter.getDocId()) || ''); } catch (_) {} }
        C.localDocId = localDocId || joinedDocId;
        storeSession(joinedDocId);
        try { C.liveAuth = await authFingerprint(); } catch (_) { C.liveAuth = ''; }
        publishLive();
        applyRoleToAdapter();
        connect();
      } catch (err) {
        var terminal = err.code === 'ended' || err.status === 410 || err.code === 'invalid' || err.code === 'missing' || err.code === 'wrong-app' || err.status === 404 || err.status === 403;
        // Keep the shared query for sign-in and network failures so the link
        // can be retried (or survives a sign-in redirect); only discard it
        // when the link itself is dead.
        if (terminal) clearShareUrl();
        if (terminal) {
          C.suspended = false; C.suspendedDocId = ''; C.suspendedTitle = '';
          clearLiveForRoom(roomId);
          try { sessionStorage.removeItem(SESSION_KEY); if (roomId) localStorage.removeItem(PENDING_KEY + '.' + roomId); } catch (_) {}
        }
        if (err.code === 'ended' || err.status === 410) { showEndedNotice('Sharing ended', 'Sharing has ended for this file. The link is no longer active.'); }
        else if (terminal) { showEndedNotice('Link unavailable', 'This sharing link is not valid or has been replaced.'); }
        else if (err.status === 401) { toast('Sign in with your Emerald account to open this shared file', 'error'); }
        else { toast(err.message || 'Could not open shared file', 'error'); }
        if (typeof adapter.onJoinFailed === 'function') { try { adapter.onJoinFailed(err); } catch (_) {} }
        // A failed resume keeps the file suspended so the user can retry;
        // only a dead link ends the session for good.
        if (!(C._resuming && !terminal)) notifyEnded({ wasOwner: false, joinFailed: true, code: err.code || '' });
      } finally { C.connecting = false; }
    }
    function showEndedNotice(title, text) {
      if (!C.els.modal) return;
      setModalView('ended'); C.els.endedTitle.textContent = title; C.els.endedText.textContent = text; C.modalOpen = true; C.els.modal.classList.add('show');
    }

    function connect() {
      if (!C.roomOpen || !C.roomId || !C.token) return;
      if (C.socket && (C.socket.readyState === 0 || C.socket.readyState === 1)) return;
      clearTimeout(C.reconnectTimer);
      var wsBase = apiBase.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:');
      var ws;
      try { ws = new WebSocket(wsBase + '/api/collab/socket?room=' + encodeURIComponent(C.roomId)); } catch (_) { scheduleReconnect(); return; }
      C.socket = ws;
      ws.onopen = async function () {
        var tok = await getAuthToken(); var profile = await loadScriptProfile();
        if (ws.readyState === 1 && C.token) ws.send(JSON.stringify({ type: 'hello', authToken: tok, token: C.token, profile: profile }));
      };
      ws.onmessage = function (ev) { var msg; try { msg = JSON.parse(ev.data); } catch (_) { return; } handleMessage(msg); };
      ws.onclose = function (ev) {
        if (C.socket !== ws) return;
        C.socket = null; C.connected = false;
        if (!C.everConnected) C.connectFailed = true;
        updateSyncNote(); updateShareButton(); updateFootStatus();
        if (ev.code !== 4001 && ev.code !== 4004 && ev.code !== 4003 && ev.code !== 4020) setOffline(true);
        if (ev.code === 4001 || ev.code === 4004) { handleRemoteEnded(); return; }
        if (ev.code === 4003) {
          var wasOwnerAuth = C.isOwner;
          toast('Sign in again to keep collaborating', 'error');
          C.roomOpen = false; C.started = false; clearSession(); clearLiveForTab();
          showEndedNotice('Sign in again', 'Your sign-in expired, so live collaboration stopped in this tab. Sign in again and reopen the sharing link.');
          notifyEnded({ wasOwner: wasOwnerAuth, expired: true });
          return;
        }
        if (ev.code === 4008) { scheduleReconnect(); return; }
        if (ev.code === 4020) { handleRoomFull(); return; }
        if (C.roomOpen) scheduleReconnect();
      };
      ws.onerror = function () {};
    }
    function scheduleReconnect() {
      if (!C.roomOpen) return;
      clearTimeout(C.reconnectTimer);
      var delay = Math.min(15000, 600 * Math.pow(1.7, C.reconnectAttempt++)) + Math.floor(Math.random() * 400);
      C.reconnectTimer = setTimeout(connect, delay);
      updateShareButton();
    }
    function resetEndedRoom(preserveRoomLive) {
      var endedRoomId = C.roomId;
      C.roomOpen = false; C.connected = false; C.everConnected = false; C.connectFailed = false; C.snapshotLoaded = false; C.socket = null; C.stopping = false;
      clearTimeout(C.reconnectTimer); clearTimeout(C.presenceTimer);
      if (preserveRoomLive) clearLiveForTab(); else if (endedRoomId) clearLiveForRoom(endedRoomId); else clearLiveForTab();
      clearSession(); clearShareUrl();
      C.pending = []; C.pendingIds.clear(); C.remoteQueue = []; C.localVersions = newMap(); C.users = newMap(); C.members = []; C.self = null; C.selfId = null;
      C.memberHistory = newMap(); C.leftMembers = newMap(); C.lastPresenceKey = ''; C.cursorEls = newMap();
      C.link = null; C.roomId = null; C.token = null; C.base = null; C.started = false; C.suspended = false; C.suspendedDocId = ''; C.suspendedTitle = ''; C.docId = ''; C.localDocId = '';
      C.els.overlay && (C.els.overlay.innerHTML = '');
      C.els.startBtn && (C.els.startBtn.disabled = false, C.els.startBtn.textContent = 'Start sharing');
      C.els.stop && (C.els.stop.disabled = false);
      setOffline(false);
      notifyParticipants();
      updateShareButton(); updateFootStatus();
    }
    function handleRoomFull() {
      resetEndedRoom(true);
      showEndedNotice('This file is full', 'There are already 20 people in this shared file. Ask the owner to make room or try again later.');
      notifyEnded({ wasOwner: false, roomFull: true });
    }
    function notifyEnded(meta) {
      if (C.endedNotified) return;
      C.endedNotified = true;
      if (typeof adapter.onEnded === 'function') {
        try { adapter.onEnded(meta || {}); } catch (e) { log('onEnded failed', e); }
      }
    }
    function handleRemoteEnded() {
      if (!C.roomOpen || C.stopping) return;
      if (C.socket) { try { C.socket.onclose = null; C.socket.close(4001, 'sharing-ended'); } catch (_) {} }
      var wasOwner = C.isOwner;
      resetEndedRoom();
      showEndedNotice('Sharing ended', 'The owner stopped sharing this file. You no longer have access to it.');
      notifyEnded({ wasOwner: wasOwner });
    }

    function handleMessage(msg) {
      if (!isObj(msg)) return;
      switch (msg.type) {
        case 'welcome': onWelcome(msg); break;
        case 'ack': onAck(msg); break;
        case 'ops': onRemoteOps(msg); break;
        case 'rejected': onRejected(msg); break;
        case 'role': onRole(msg); break;
        case 'error': toast(msg.message || 'Collaboration error', 'error'); break;
        case 'permission': C.permission = msg.permission; renderShareModal(); break;
        case 'members': applyMembersList(msg.members, true); break;
        case 'presence': onPresence(msg); break;
        case 'joined':
          if (msg.user && safeKey(msg.user.connId)) C.users[msg.user.connId] = msg.user;
          scheduleOverlay();
          break;
        case 'left':
          if (safeKey(msg.connId)) delete C.users[msg.connId];
          C.users = filterUsers(C.users);
          scheduleOverlay();
          break;
        case 'ended': handleRemoteEnded(); break;
        case 'pong': break;
        default: break;
      }
    }
    function filterUsers(u) { var out = newMap(); Object.keys(u).forEach(function (k) { if (safeKey(k) && u[k] && (u[k].accountId || u[k].id) && k !== C.selfId) out[k] = u[k]; }); return out; }

    function onWelcome(msg) {
      var wasReconnect = C.snapshotLoaded;
      C.snapshotLoaded = true;
      C.connected = true; C.everConnected = true; C.connectFailed = false; C.reconnectAttempt = 0; C.version = msg.version || 0;
      C.role = msg.role === 'edit' ? 'edit' : 'view'; C.isOwner = !!msg.isOwner; C.permission = msg.permission || 'edit'; C.title = msg.title || C.title;
      // Capture edits made in the debounce window while offline before the
      // reconnecting snapshot merges saved pending operations.
      if (wasReconnect && C.role === 'edit' && isObj(C.base)) { try { syncNow(); } catch (_) {} }
      C.self = msg.self || null; C.selfId = msg.self ? msg.self.connId : null;
      C.users = newMap();
      (msg.presence || []).forEach(function (p) {
        if (p && safeKey(p.connId) && p.connId !== C.selfId) { p.accountId = p.accountId || p.id || ''; C.users[p.connId] = p; }
      });
      applyMembersList(msg.members, !!wasReconnect);
      C.els.overlay && scheduleOverlay();
      var serverState = clone(isObj(msg.state) ? msg.state : {});
      if (C.role !== 'edit') { C.pending = []; C.pendingIds.clear(); savePending(); }
      var pending = C.role === 'edit' ? loadPending() : [];
      C.pending = pending.map(function (p) { p.sent = false; return p; }); C.pendingIds = new Set(C.pending.map(function (p) { return p.opId; }));
      C.remoteQueue = []; C.localVersions = newMap(); C.stopping = false;
      if (!wasReconnect && typeof adapter.applySnapshot === 'function') {
        var mergedInitial = clone(serverState);
        applyOpsToState(mergedInitial, C.pending);
        var sameAsLocal = C.base && equal(C.base, mergedInitial);
        C.base = clone(mergedInitial);
        if (!sameAsLocal) {
          try { adapter.applySnapshot(clone(mergedInitial), { initial: true, role: C.role, isOwner: C.isOwner, docId: msg.docId || '' }); } catch (e) { log('applySnapshot failed', e); }
        } else if (C.isOwner && msg.docId && typeof adapter.onShareOpened === 'function') { try { adapter.onShareOpened({ isOwner: true, role: C.role, title: C.title, docId: msg.docId, ready: true }); } catch (_) {} }
        // Capture any local edits made while the opening snapshot was loading.
        if (C.role === 'edit') {
          var current = clone(adapter.getState()); var localNow = diffState(C.base, current);
          localNow.forEach(function (op) { queueLocalOp(op); });
        }
      } else {
        var merged = clone(serverState);
        applyOpsToState(merged, C.pending);
        C.base = merged;
        try { if (typeof adapter.applySnapshot === 'function') adapter.applySnapshot(clone(merged), { initial: false, reconnect: true, pendingPaths: C.pending.map(function (p) { return p.path; }), role: C.role, isOwner: C.isOwner, docId: msg.docId || '' }); } catch (e) { log('reconnect applySnapshot failed', e); }
      }
      applyRoleToAdapter(); updateShareButton(); renderShareModal(); updateFootStatus();
      setOffline(false);
      if (!wasReconnect && !C.isOwner && C.role === 'view' && C.permission === 'edit') toast('Editing is full right now — you can view this file', 'info');
      flushPending(); sendPresence(true);
    }
    function applyRoleToAdapter() {
      if (typeof adapter.setRole === 'function') { try { adapter.setRole(C.role, { isOwner: C.isOwner, permission: C.permission, reason: C.role === 'view' && !C.isOwner ? 'view' : '' }); } catch (e) { log('setRole', e); } }
    }
    function onRole(msg) {
      var prev = C.role; C.role = msg.role === 'edit' ? 'edit' : 'view'; C.isOwner = !!msg.isOwner;
      if (typeof msg.version === 'number' && msg.version > C.version) C.version = msg.version;
      if (prev === 'edit' && C.role === 'view') {
        C.pending = []; C.pendingIds.clear(); C.localVersions = newMap(); C.remoteQueue = []; savePending();
        if (isObj(msg.state)) {
          C.base = clone(msg.state);
          try { adapter.applySnapshot(clone(msg.state), { initial: false, roleChanged: true, role: C.role, isOwner: C.isOwner }); } catch (_) {}
        }
        applyRoleToAdapter();
      } else {
        applyRoleToAdapter();
      }
      renderShareModal();
      if (prev !== C.role) toast(C.role === 'edit' ? 'You can now edit this file' : (msg.reason === 'edit-full' ? 'Editing is full right now — you can view this file' : 'You now have view-only access'), C.role === 'edit' ? 'success' : 'info');
    }

    // ---------- local diff / pending ----------
    function queueLocalOp(op) {
      var item = { opId: uid(10), path: op.path, action: op.action, value: op.value };
      C.pending.push(item); C.pendingIds.add(item.opId); updateShareButton();
      return item;
    }
    function syncNow() {
      clearTimeout(C.syncTimer); C.syncTimer = null;
      if (!C.roomOpen || C.role !== 'edit' || !isObj(C.base)) return;
      var cur;
      try { cur = clone(adapter.getState(C.base, { syncing: true })); } catch (e) { return; }
      var ops = diffState(C.base, cur);
      if (!ops.length) return;
      C.base = cur;
      ops.forEach(function (op) { queueLocalOp(op); });
      savePending();
      if (C.connected) flushPending();
      updateShareButton(); updateFootStatus();
    }
    function scheduleSync() { if (C.syncTimer) return; C.syncTimer = setTimeout(syncNow, 140); }
    function flushPending() {
      if (!C.roomOpen || !C.connected || C.role !== 'edit' || !C.socket || C.socket.readyState !== 1 || !C.pending.length) return;
      var unsent = C.pending.filter(function (p) { return !p.sent; });
      if (!unsent.length) return;
      unsent = unsent.slice(0, 200);
      unsent.forEach(function (p) { p.sent = true; });
      C.socket.send(JSON.stringify({ type: 'ops', ops: unsent.map(function (p) { return { opId: p.opId, path: p.path, action: p.action, value: p.value }; }) }));
      savePending(); updateShareButton();
    }
    function onAck(msg) {
      var ids = new Set(msg.opIds || []);
      C.pending = C.pending.filter(function (p) {
        if (ids.has(p.opId)) {
          C.pendingIds.delete(p.opId);
          if (typeof msg.version === 'number') C.localVersions[p.path] = Math.max(C.localVersions[p.path] || 0, msg.version);
          return false;
        }
        return true;
      });
      if (typeof msg.version === 'number' && msg.version > C.version) C.version = msg.version;
      savePending(); updateShareButton(); updateFootStatus(); flushPending();
      if (!C.pending.length && C.remoteQueue.length) drainRemoteQueue();
    }
    function onRejected(msg) {
      var ids = new Set(msg.opIds || []);
      C.pending = C.pending.filter(function (p) { if (ids.has(p.opId)) { C.pendingIds.delete(p.opId); return false; } return true; });
      toast(msg.message || 'That change could not be saved', 'error');
      if (msg.code === 'read-only') { C.role = 'view'; applyRoleToAdapter(); }
      // A whole-batch rejection (view-only or oversized file) resets this
      // client to the authoritative room state. A single bad op leaves other
      // pending edits / the local document intact.
      if (isObj(msg.state) && (msg.code === 'read-only' || msg.code === 'file-too-large')) {
        C.pending = []; C.pendingIds.clear(); C.remoteQueue = []; C.localVersions = newMap();
        C.base = clone(msg.state);
        if (typeof msg.version === 'number' && msg.version > C.version) C.version = msg.version;
        savePending();
        try { adapter.applySnapshot(clone(msg.state), { initial: false, rolledBack: true, role: C.role, isOwner: C.isOwner }); } catch (_) {}
      }
      savePending(); flushPending();
      updateShareButton(); updateFootStatus();
      if (!C.pending.length && C.remoteQueue.length) drainRemoteQueue();
    }
    function onRemoteOps(msg) {
      if (!Array.isArray(msg.ops) || !msg.ops.length) return;
      syncNow();
      // While local edits are waiting for acknowledgement, hold remote changes.
      // Once our server-assigned version is known we can decide, per field,
      // whether the remote value is older (discard) or newer (apply).
      if (C.pending.length) { C.remoteQueue.push(msg); flushPending(); return; }
      applyRemoteMessage(msg);
    }
    function drainRemoteQueue() {
      var q = C.remoteQueue; C.remoteQueue = [];
      q.sort(function (a, b) { return (a.version || 0) - (b.version || 0); });
      q.forEach(function (msg) { if (C.role === 'view' && C.base) { /* still need view updates */ } applyRemoteMessage(msg); });
    }
    function applyRemoteMessage(msg) {
      var ops = (msg.ops || []).filter(function (op) {
        var localV = C.localVersions[op.path] || 0;
        if (localV && typeof msg.version === 'number' && msg.version < localV) return false;
        if (localV && typeof msg.version === 'number' && msg.version >= localV) delete C.localVersions[op.path];
        return true;
      });
      if (!ops.length) return;
      syncNow();
      if (C.pending.length) { C.remoteQueue.push(msg); return; }
      var pendingPaths = newMap(); C.pending.forEach(function (p) { pendingPaths[p.path] = 1; });
      var merged = clone(isObj(C.base) ? C.base : {});
      applyOpsToState(merged, ops);
      C.base = merged;
      if (typeof msg.version === 'number' && msg.version > C.version) C.version = msg.version;
      try {
        if (typeof adapter.applyRemote === 'function') adapter.applyRemote({ ops: ops, state: clone(merged), version: C.version, pendingPaths: pendingPaths, from: msg.from, fromAccount: msg.fromAccount, at: msg.at });
        else if (typeof adapter.applySnapshot === 'function') adapter.applySnapshot(clone(merged), { initial: false });
      } catch (e) { log('applyRemote failed', e); }
    }
    function savePending() { try { if (C.roomId) localStorage.setItem(PENDING_KEY + '.' + C.roomId, JSON.stringify(C.pending)); } catch (_) {} }
    function loadPending() {
      try { var p = JSON.parse(localStorage.getItem(PENDING_KEY + '.' + C.roomId) || '[]'); return Array.isArray(p) ? p : []; } catch (_) { return []; }
    }

    // ---------- presence ----------
    function pageFocused() {
      if (document.hidden) return false;
      try { return typeof document.hasFocus !== 'function' || document.hasFocus(); } catch (_) { return true; }
    }
    function sendPresence(force) {
      if (!C.connected || !C.socket || C.socket.readyState !== 1 || !C.roomOpen) return;
      var data = !pageFocused() ? null : (typeof adapter.getPresence === 'function' ? adapter.getPresence() : null);
      var raw = JSON.stringify(data);
      if (!force && raw === C.lastPresenceSent) return;
      C.lastPresenceSent = raw; try { C.socket.send(JSON.stringify({ type: 'presence', data: data })); } catch (_) {}
      refreshPresenceUi();
    }
    function onPresence(msg) {
      if (!msg || !safeKey(msg.from) || msg.from === C.selfId) return;
      var u = C.users[msg.from];
      if (!u) {
        u = { connId: msg.from, accountId: msg.accountId || (msg.user && msg.user.id) || '', name: msg.user && msg.user.name || '', photo: msg.user && msg.user.photo || '', color: msg.user && msg.user.color || '#2563eb', role: msg.user && msg.user.role || 'view' };
        C.users[msg.from] = u;
      } else if (msg.user) {
        u.name = msg.user.name; u.photo = msg.user.photo || ''; u.color = msg.user.color; u.role = msg.user.role;
        if (msg.accountId) u.accountId = msg.accountId;
      }
      if (msg.data === null) delete u.presence; else u.presence = msg.data;
      refreshPresenceUi();
      scheduleOverlay();
    }
    function scheduleOverlay() {
      if (C.overlayFrame) return;
      C.overlayFrame = requestAnimationFrame(function () { C.overlayFrame = 0; renderOverlay(); });
    }
    function pointInBox(x, y, b) {
      return !!b && x >= b.x1 && x <= b.x2 && y >= b.y1 && y <= b.y2;
    }
    function hideCursorNode(node) {
      if (!node) return;
      node.style.display = 'none';
      node.classList.remove('is-hover');
    }
    function applyCursorHover(node, x, y) {
      if (!node || !node._hoverBox) return;
      var hot = pointInBox(x, y, node._hoverBox) || (node.classList.contains('is-hover') && pointInBox(x, y, node._tagBox));
      node.classList.toggle('is-hover', !!hot);
    }
    function updateCursorHover(x, y) {
      C.pointer = { x: x, y: y };
      Object.keys(C.cursorEls).forEach(function (k) { applyCursorHover(C.cursorEls[k], x, y); });
    }
    function clearCursorHover() {
      C.pointer = null;
      Object.keys(C.cursorEls).forEach(function (k) {
        var n = C.cursorEls[k];
        if (n) { n.classList.remove('is-hover'); n._hoverBox = null; n._tagBox = null; }
      });
    }
    var CURSOR_PAD_X = 8, CURSOR_PAD_Y = 4, POINTER_PAD_X = 3, POINTER_PAD_Y = 2;
    var POINTER_SVG = '<svg class="ec-cursor-mouse" viewBox="0 0 32 32" aria-hidden="true"><path d="M4.9 5.9 Q4 3 6.7 4.3 L24.3 12.7 Q27 14 24.2 15.1 L19.3 17.1 Q17 18 16 20.3 L13 26.7 Q12 29 11.3 26.6 Z" fill="var(--ec-cursor-color,#2563eb)" stroke="#161616" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/></svg>';
    function syncAdapterPresence(list) {
      if (typeof adapter.syncPresence !== 'function') return;
      try { adapter.syncPresence(list || []); } catch (_) {}
    }
    function renderOverlay() {
      var el = C.els.overlay; if (!el) return;
      if (!C.roomOpen) { el.innerHTML = ''; C.cursorEls = newMap(); syncAdapterPresence([]); return; }
      var list = Object.keys(C.users).map(function (k) { return C.users[k]; }).filter(function (u) { return u && u.presence && (u.accountId || u.id) && u.connId !== C.selfId; });
      syncAdapterPresence(list);
      var seen = newMap();
      list.forEach(function (u) {
        var key = u.connId || u.accountId || u.id;
        var node = C.cursorEls[key];
        var rect = null;
        try { rect = adapter.getCursorRect ? adapter.getCursorRect(u.presence, u) : null; } catch (_) { rect = null; }
        var isPointer = !!(rect && rect.kind === 'pointer');
        // Sheets draws its own remote cell outline; hideLine keeps the hover name tag without the vertical caret.
        var hideLine = !isPointer && !!(rect && rect.hideLine);
        var wantsCaret = !!(u.presence && (u.presence.blockId || u.presence.sheetId || u.presence.slideId || u.presence.selectedId));
        seen[key] = true;
        if (!rect) {
          // If the collaborator still has a text cursor but its block is
          // momentarily missing while a remote patch lands, keep the last
          // position instead of blinking the caret off and on. Pointer
          // cursors simply disappear when the collaborator's mouse is gone.
          if (node && (node._cursorKind === 'pointer' || !wantsCaret)) { hideCursorNode(node); node._hoverBox = null; node._tagBox = null; }
          return;
        }
        var w = window.innerWidth, h = window.innerHeight;
        if (rect.x < -40 || rect.y < -40 || rect.x > w + 40 || rect.y > h + 40) {
          if (node) { hideCursorNode(node); node._hoverBox = null; node._tagBox = null; }
          return;
        }
        var kind = isPointer ? 'pointer' : (hideLine ? 'caret-no-line' : 'caret');
        if (!node || node._cursorKind !== kind) {
          if (node && node.parentNode) node.parentNode.removeChild(node);
          node = document.createElement('div');
          node.className = isPointer ? 'ec-cursor ec-cursor-pointer' : (hideLine ? 'ec-cursor ec-cursor-no-line' : 'ec-cursor');
          node._cursorKind = kind;
          node.innerHTML = isPointer
            ? POINTER_SVG + '<span class="ec-cursor-tag"></span>'
            : (hideLine ? '<span class="ec-cursor-tag"></span>' : '<span class="ec-cursor-line"></span><span class="ec-cursor-tag"></span>');
          el.appendChild(node);
          C.cursorEls[key] = node;
        }
        var color = /^#[0-9a-f]{3,8}$/i.test(u.color || '') ? u.color : '#2563eb';
        var name = u.name || 'Collaborator';
        var rx = Math.round(rect.x), ry = Math.round(rect.y);
        var height = isPointer ? 20 : Math.max(16, Math.round(rect.height || 20));
        var padX = isPointer ? POINTER_PAD_X : CURSOR_PAD_X;
        var padY = isPointer ? POINTER_PAD_Y : CURSOR_PAD_Y;
        node.style.display = '';
        node.style.height = (isPointer ? height : height + CURSOR_PAD_Y * 2) + 'px';
        node.style.setProperty('--ec-cursor-color', color);
        node.removeAttribute('title');
        var tag = node.querySelector('.ec-cursor-tag');
        if (tag) {
          if (tag.textContent !== name) tag.textContent = name;
          tag.style.background = color;
          var approxW = Math.min(160, Math.max(48, name.length * 6.6 + 18));
          var flipX = rx + 10 + approxW > w - 6;
          var flipY = ry + height + 24 > h - 6;
          tag.style.left = flipX ? 'auto' : '18px';
          tag.style.right = flipX ? '24px' : 'auto';
          tag.style.top = flipY ? 'auto' : (height + 2) + 'px';
          tag.style.bottom = flipY ? (height + 6) + 'px' : 'auto';
          node._tagBox = {
            x1: (flipX ? rx - 6 - approxW : rx + 10) - 6,
            y1: (flipY ? ry - 2 - 20 : ry + height - 2) - 4,
            x2: (flipX ? rx - 6 : rx + 10 + approxW) + 6,
            y2: (flipY ? ry - 2 : ry + height + 20) + 4
          };
        }
        var line = node.querySelector('.ec-cursor-line');
        if (line) { if (line.style.height !== height + 'px') line.style.height = height + 'px'; line.style.background = color; }
        node.style.transform = 'translate3d(' + (rx - padX) + 'px,' + (ry - padY) + 'px,0)';
        // Generous hover target around the cursor.
        node._hoverBox = isPointer
          ? { x1: rx - 5, y1: ry - 3, x2: rx + 18, y2: ry + 22 }
          : { x1: rx - 10, y1: ry - 6, x2: rx + 26, y2: ry + height + 8 };
        if (C.pointer) applyCursorHover(node, C.pointer.x, C.pointer.y);
        else node.classList.remove('is-hover');
      });
      Object.keys(C.cursorEls).forEach(function (key) {
        if (!seen[key]) {
          var n = C.cursorEls[key];
          if (n && n.parentNode) n.parentNode.removeChild(n);
          delete C.cursorEls[key];
        }
      });
    }

    // ---------- stop / lifecycle ----------
    function restoreShareActions() {
      var warn = C.els.modal && C.els.modal.querySelector('#ec-stop-confirm');
      if (warn) warn.hidden = true;
      if (C.els.modal && C.modalOpen) { setModalView(C.roomOpen ? 'active' : 'start'); if (C.roomOpen) renderShareModal(); }
    }
    function requestStop() {
      if (!C.isOwner || !C.roomId) return;
      var selfId = C.self && C.self.id;
      var otherIds = newMap();
      (C.members || []).forEach(function (m) { if (m && m.id && m.id !== selfId) otherIds[m.id] = 1; });
      var others = Object.keys(otherIds).length;
      var risky = others > 0;
      if (!risky) { stopSharing(); return; }
      // One confirmation only when other people are affected.
      C.els.active.hidden = true; C.els.start.hidden = true; C.els.ended.hidden = true;
      var warn = C.els.modal.querySelector('#ec-stop-confirm');
      if (!warn) {
        warn = document.createElement('div'); warn.id = 'ec-stop-confirm'; warn.className = 'ec-stop-confirm';
        warn.innerHTML = '<h4>Stop sharing this file?</h4><p></p><div class="ec-stop-actions"><button type="button" class="ec-btn ec-btn-close" id="ec-stop-cancel">Keep sharing</button><button type="button" class="ec-btn ec-btn-danger" id="ec-stop-yes">Stop sharing</button></div>';
        C.els.modal.querySelector('.ec-modal-body').appendChild(warn);
        warn.querySelector('#ec-stop-cancel').addEventListener('click', function () { restoreShareActions(); });
        warn.querySelector('#ec-stop-yes').addEventListener('click', function () { warn.hidden = true; stopSharing(); });
      }
      warn.querySelector('p').textContent = 'This ends sharing immediately and invalidates the link. ' + others + (others === 1 ? ' other person is' : ' other people are') + ' connected and will lose access. Your merged file is saved to your account first.';
      warn.hidden = false; C.els.foot.hidden = true;
    }
    async function stopSharing() {
      if (!C.isOwner || !C.roomId) return;
      if (!C.connected) { toast('Connect to the internet to stop sharing', 'error'); restoreShareActions(); return; }
      C.stopping = true;
      syncNow(); flushPending();
      // Wait briefly for our last local edits to be acknowledged before sealing the room.
      var started = Date.now(); while (C.pending.length && Date.now() - started < 2500) await new Promise(function (r) { setTimeout(r, 60); });
      if (C.els.stop) C.els.stop.disabled = true;
      try {
        var res = await api('/api/collab/room/' + encodeURIComponent(C.roomId) + '/close', { method: 'POST', body: JSON.stringify({ docId: String(adapter.getDocId() || '') }) });
        var finalState = isObj(res.state) ? res.state : clone(isObj(C.base) ? C.base : {});
        // Any local operations still waiting for acknowledgement stay in the
        // owner's saved copy; collaborators were never given those edits.
        if (C.pending.length) applyOpsToState(finalState, C.pending);
        var saved = true, usedSaveFinal = false;
        try {
          if (typeof adapter.saveFinal === 'function') { usedSaveFinal = true; saved = await adapter.saveFinal(clone(finalState)); }
        } catch (e) { saved = false; log('saveFinal failed', e); }
        closeRoomLocally('owner');
        if (!usedSaveFinal && typeof adapter.applySnapshot === 'function') {
          try { adapter.applySnapshot(clone(finalState), { initial: false, ownerFinal: true, isOwner: true, docId: res.docId || '' }); } catch (_) {}
        }
        C.base = clone(finalState);
        toast(saved === false ? 'Sharing stopped. The final file is still saved in your account — reopen it if needed.' : 'Sharing stopped. Everyone else lost access.', saved === false ? 'warn' : 'success');
      } catch (err) {
        C.stopping = false; if (C.els.stop) C.els.stop.disabled = false;
        if (err.code === 'ended') { closeRoomLocally('owner'); toast('Sharing has already ended', 'info'); }
        else { restoreShareActions(); toast(err.message || 'Could not stop sharing', 'error'); }
      }
    }
    function closeRoomLocally(who) {
      var closingRoomId = C.roomId;
      C.roomOpen = false; C.connected = false; C.everConnected = false; C.connectFailed = false; clearTimeout(C.reconnectTimer); clearTimeout(C.presenceTimer);
      C.stopping = false;
      if ((who === 'owner' || who === 'leave') && closingRoomId) clearLiveForRoom(closingRoomId); else clearLiveForTab();
      if (C.socket) { try { C.socket.onclose = null; C.socket.close(); } catch (_) {} C.socket = null; }
      clearSession(); clearShareUrl(); C.socket = null; C.snapshotLoaded = false; C.pending = []; C.pendingIds.clear(); C.remoteQueue = []; C.localVersions = newMap(); C.users = newMap(); C.members = [];
      C.memberHistory = newMap(); C.leftMembers = newMap(); C.lastPresenceKey = ''; C.cursorEls = newMap();
      var warn = C.els.modal && C.els.modal.querySelector('#ec-stop-confirm'); if (warn) warn.hidden = true;
      C.els.stop && (C.els.stop.disabled = false);
      C.self = null; C.selfId = null;
      closeModal(); setOffline(false); updateShareButton(); updateFootStatus(); if (C.els.overlay) C.els.overlay.innerHTML = ''; syncAdapterPresence([]);
      notifyParticipants();
      if (who === 'owner') {
        C.role = 'edit'; C.isOwner = false; C.permission = 'edit'; C.link = null; C.roomId = null; C.token = null; C.started = false; C.suspended = false; C.suspendedDocId = ''; C.suspendedTitle = ''; C.docId = ''; C.localDocId = '';
        C.els.startBtn && (C.els.startBtn.disabled = false, C.els.startBtn.textContent = 'Start sharing');
        if (typeof adapter.onEnded === 'function') { try { adapter.onEnded({ wasOwner: true, local: true }); } catch (_) {} }
        if (typeof adapter.setRole === 'function') { try { adapter.setRole('edit', { isOwner: false, local: true }); } catch (_) {} }
      }
      else if (who === 'self') { C.role = 'edit'; C.started = false; if (typeof adapter.setRole === 'function') adapter.setRole('edit', { isOwner: false, local: true }); }
      else if (who === 'leave') {
        C.role = 'edit'; C.isOwner = false; C.permission = 'edit'; C.link = null; C.roomId = null; C.token = null; C.started = false; C.suspended = false; C.suspendedDocId = ''; C.suspendedTitle = ''; C.docId = ''; C.localDocId = '';
        C.els.startBtn && (C.els.startBtn.disabled = false, C.els.startBtn.textContent = 'Start sharing');
        if (typeof adapter.onEnded === 'function') { try { adapter.onEnded({ wasOwner: false, local: true, left: true }); } catch (_) {} }
        if (typeof adapter.setRole === 'function') { try { adapter.setRole('edit', { isOwner: false, local: true, left: true }); } catch (_) {} }
      }
    }

    // ---------- public API + wiring ----------
    C.refresh = function () { scheduleSync(); scheduleOverlay(); };
    C.getBase = function () { return isObj(C.base) ? clone(C.base) : null; };
    C.notifyPresence = function () { speedPresence(); };
    C.isShared = function () { return !!C.roomOpen; };
    C.getRole = function () { return C.role; };
    C.canEdit = function () { return !C.roomOpen || C.role === 'edit'; };
    C.getRoomInfo = function () { return { roomId: C.roomId, token: C.token, role: C.role, isOwner: C.isOwner, connected: C.connected, link: C.link, app: app, docId: C.docId || '' }; };
    C.disconnectLocal = function () { if (C.roomOpen) { try { C.socket && C.socket.close(1000, 'left'); } catch (_) {} closeRoomLocally('self'); } };
    // A guest can explicitly leave the collaboration. The room stays open for
    // everyone else, but this guest's durable shared card/session is removed
    // so it no longer appears in their notes or welcome screen.
    C.leave = function () {
      if (C.isOwner) return false;
      if (!C.roomOpen && !C.suspended) return false;
      var roomId = C.roomId || (suspendedInfo() && suspendedInfo().roomId) || '';
      if (!roomId) return false;
      var nonce = Date.now() + '-' + Math.random();
      try { localStorage.setItem(LEAVE_SIGNAL_KEY, JSON.stringify({ roomId: roomId, nonce: nonce })); } catch (_) {}
      closeRoomLocally('leave');
      setTimeout(function () {
        try {
          var cur = JSON.parse(localStorage.getItem(LEAVE_SIGNAL_KEY) || 'null');
          if (cur && cur.nonce === nonce) localStorage.removeItem(LEAVE_SIGNAL_KEY);
        } catch (_) {}
      }, 1200);
      toast('You left the shared file', 'info');
      return true;
    };
    // A deleted file must not stay shared: detach this tab, discard the local
    // session/pending queue/URL, close the server room for everyone, and never
    // restore a snapshot or save final state back into the deleted file.
    C.endForDelete = async function (docId) {
      var target = String(docId == null ? '' : docId);
      var activeDoc = '';
      try { activeDoc = String((typeof adapter.getDocId === 'function' && adapter.getDocId()) || ''); } catch (_) {}
      var active = !!(C.roomOpen && C.roomId && C.token && (!target || activeDoc === target));
      if (active && !C.isOwner) return false;
      var suspended = suspendedInfo();
      var suspendedMatch = !!(suspended && suspended.roomId && suspended.token && (!target || suspended.docId === target));
      if (!active && !suspendedMatch) return false;
      var roomId = active ? C.roomId : suspended.roomId;
      C.stopping = true;
      if (C.socket) { try { C.socket.onclose = null; C.socket.close(1000, 'deleted'); } catch (_) {} C.socket = null; }
      C.roomOpen = false; C.connected = false; C.everConnected = false; C.connectFailed = false;
      clearTimeout(C.reconnectTimer); clearTimeout(C.presenceTimer); clearTimeout(C.syncTimer); clearTimeout(C.presenceFastTimer);
      C.reconnectTimer = null; C.presenceTimer = null; C.syncTimer = null; C.presenceFastTimer = null;
      C.stopping = false;
      clearLiveForRoom(roomId);
      try { sessionStorage.removeItem(SESSION_KEY); } catch (_) {}
      try { localStorage.removeItem(PENDING_KEY + '.' + roomId); } catch (_) {}
      if (C.roomId && C.roomId !== roomId) { try { localStorage.removeItem(PENDING_KEY + '.' + C.roomId); } catch (_) {} }
      clearShareUrl();
      C.pending = []; C.pendingIds.clear(); C.remoteQueue = []; C.localVersions = newMap(); C.users = newMap(); C.members = [];
      C.memberHistory = newMap(); C.leftMembers = newMap(); C.lastPresenceKey = ''; C.cursorEls = newMap();
      C.link = null; C.token = null; C.roomId = null; C.isOwner = false; C.permission = 'edit'; C.role = 'edit';
      C.base = null; C.started = false; C.suspended = false; C.suspendedDocId = ''; C.suspendedTitle = ''; C.docId = ''; C.localDocId = ''; C.snapshotLoaded = false;
      C.self = null; C.selfId = null; C.version = 0; C.endedNotified = false; C.connecting = false;
      if (C.els.overlay) C.els.overlay.innerHTML = '';
      syncAdapterPresence([]);
      var warn = C.els.modal && C.els.modal.querySelector('#ec-stop-confirm'); if (warn) warn.hidden = true;
      if (C.els.stop) C.els.stop.disabled = false;
      if (C.els.startBtn) { C.els.startBtn.disabled = false; C.els.startBtn.textContent = 'Start sharing'; }
      closeModal(); setOffline(false); notifyParticipants(); updateShareButton(); updateFootStatus();
      if (typeof adapter.setRole === 'function') { try { adapter.setRole('edit', { isOwner: false, local: true, deleted: true }); } catch (_) {} }
      try {
        var req = api('/api/collab/room/' + encodeURIComponent(roomId) + '/close', { method: 'POST', body: JSON.stringify({ docId: target }) });
        await Promise.race([
          req.catch(function () {}),
          new Promise(function (resolve) { setTimeout(resolve, 1200); })
        ]);
      } catch (_) {}
      return true;
    };
    // Detach from the shared file without ending the room. Collaborators keep
    // working; the same account can reopen the file and resume live sync.
    C.suspend = async function () {
      if (!C.roomOpen || C.suspended) return false;
      var docId = '';
      try { docId = String((typeof adapter.getDocId === 'function' && adapter.getDocId()) || ''); } catch (_) {}
      if (!docId) docId = String(C.docId || '');
      try { syncNow(); flushPending(); } catch (_) {}
      var started = Date.now();
      while (C.connected && C.pending.length && Date.now() - started < 800) await new Promise(function (r) { setTimeout(r, 50); });
      // Remember the shared title now, before the UI switches to another file.
      var suspTitle = currentLiveTitle();
      C.suspended = true; C.suspendedDocId = docId; C.suspendedTitle = suspTitle;
      C.roomOpen = false; C.connected = false; C.everConnected = false; C.connectFailed = false;
      clearTimeout(C.reconnectTimer); clearTimeout(C.presenceTimer); clearTimeout(C.syncTimer); clearTimeout(C.presenceFastTimer);
      if (C.socket) { try { C.socket.onclose = null; C.socket.close(1000, 'left-file'); } catch (_) {} C.socket = null; }
      C.snapshotLoaded = false; C.base = null; C.users = newMap(); C.members = []; C.self = null; C.selfId = null;
      C.memberHistory = newMap(); C.leftMembers = newMap(); C.lastPresenceKey = ''; C.cursorEls = newMap();
      if (C.els.overlay) C.els.overlay.innerHTML = '';
      syncAdapterPresence([]);
      savePending(); storeSession(); clearShareUrl();
      // Advertise the suspended room with a tab-scoped live entry so sibling
      // tabs show it too. It still expires/clears when this tab closes.
      publishLive();
      notifyParticipants(); closeModal(); setOffline(false);
      updateShareButton(); updateFootStatus();
      if (typeof adapter.setRole === 'function') { try { adapter.setRole('edit', { local: true, suspended: true }); } catch (_) {} }
      return true;
    };
    C.resume = async function () {
      if (C.roomOpen || C.connecting) return false;
      var info = suspendedInfo();
      if (!info) return false;
      C.suspended = false; C.suspendedDocId = ''; C.suspendedTitle = '';
      C._resuming = true;
      try { await joinRoom(info.roomId, info.token, false); }
      finally { C._resuming = false; }
      if (!C.roomOpen) {
        C.suspended = true; C.suspendedDocId = info.docId; C.suspendedTitle = info.title || '';
        storeSession();
        try { publishLive(); } catch (_) {}
      }
      return !!C.roomOpen;
    };
    // Resume the remembered room only when the opened file is its file.
    // Sessions saved by older builds could carry an empty/virtual/placeholder
    // doc id; ask the join endpoint for the canonical id once and repair it.
    C.resumeFor = async function (docId) {
      if (C.roomOpen || C.connecting) return false;
      var id = String(docId == null ? '' : docId);
      if (!id) return false;
      var info = suspendedInfo();
      if (!info) {
        var live = readLiveEntry(app);
        if (live && savedShareMatches(live, id)) {
          var liveFp = '';
          try { liveFp = await authFingerprint(); } catch (_) {}
          if (live.auth && liveFp && live.auth !== liveFp) return false;
          C._resuming = true;
          try { await joinRoom(live.roomId, live.token, false); }
          finally { C._resuming = false; }
          return !!C.roomOpen;
        }
        // The owner's durable share record survives closing every tab. It is
        // only consulted here on an explicit file open (never in boot), so a
        // plain /notes tab still shows the welcome screen and just the live
        // indicator until the user clicks the note.
        var savedFp = '';
        try { savedFp = await authFingerprint(); } catch (_) {}
        if (savedFp) {
          var savedShare = readSavedShareForDoc(app, id, savedFp);
          var savedMember = readSavedMembershipForDoc(app, id, savedFp);
          var chosen = savedShare || savedMember;
          if (savedShare && savedMember) chosen = (Number(savedMember.at) || 0) > (Number(savedShare.at) || 0) ? savedMember : savedShare;
          if (chosen) {
            C._resuming = true;
            try { await joinRoom(chosen.roomId, chosen.token, false); }
            finally { C._resuming = false; }
            return !!C.roomOpen;
          }
        }
        return false;
      }
      if (info.docId !== id) {
        var saved = loadSession();
        if (saved && saved.v === SESSION_VERSION) return false;
        C.connecting = true;
        try {
          var profile = await loadScriptProfile();
          var res = await api('/api/collab/join', { method: 'POST', body: JSON.stringify({ roomId: info.roomId, token: info.token, app: app, profile: profile }) });
          var canonical = String(res.docId || '');
          if (!canonical || canonical !== id) return false;
          if (C.suspended && C.roomId === info.roomId) C.suspendedDocId = canonical;
          else {
            var cur = loadSession();
            if (cur && cur.roomId === info.roomId && cur.token === info.token) {
              cur.docId = canonical; cur.v = SESSION_VERSION;
              sessionStorage.setItem(SESSION_KEY, JSON.stringify(cur));
            }
          }
        } catch (err) {
          var terminal = err.code === 'ended' || err.status === 410 || err.code === 'invalid' || err.code === 'missing' || err.code === 'wrong-app' || err.status === 404 || err.status === 403;
          if (terminal) {
            if (C.suspended && C.roomId === info.roomId) { C.suspended = false; C.suspendedDocId = ''; C.suspendedTitle = ''; C.roomId = null; C.token = null; C.link = null; }
            try { var dead = loadSession(); if (dead && dead.roomId === info.roomId) sessionStorage.removeItem(SESSION_KEY); } catch (_) {}
          }
          return false;
        } finally { C.connecting = false; }
      }
      return C.resume();
    };
    C.isSuspendedFor = function (docId) {
      var id = String(docId == null ? '' : docId);
      var info = suspendedInfo();
      return !!(id && info && info.docId === id);
    };
    C.getSuspendedInfo = function () { return suspendedInfo(); };
    function speedPresence() { if (C.presenceFastTimer) return; C.presenceFastTimer = setTimeout(function () { C.presenceFastTimer = null; sendPresence(false); }, 45); }

    // Drive-share snapshot mode: this file was seeded from a Drive link
    // share (?owned=<id>&driveShare=<shareId>.<token>). Editors save back
    // through the share API; a newer owner copy reloads the tab when clean.
    function initDriveShareSync() {
      var params = null;
      try { params = new URLSearchParams(location.search); } catch (_) { return; }
      var ds = params.get('driveShare') || '';
      var docId = params.get('owned') || '';
      var dot = ds.indexOf('.');
      if (dot < 1 || !docId) return;
      var shareId = ds.slice(0, dot), shareToken = ds.slice(dot + 1);
      var storage = window.EmeraldIDBStorage;
      if (!storage || typeof storage.getRaw !== 'function') return;
      var contentKey = app === 'sheets' ? 'emerald.sheets.workbook.' + docId : 'emeraldcore.storage.suite.' + app + '.' + docId;
      var driveKey = app + ':' + docId;
      var lastRaw = null, lastUpdated = 0, role = 'view', busy = false, seeded = false;
      async function apiFetch(path, opts) {
        opts = opts || {};
        var tok = await getAuthToken();
        var base = (window.EmeraldAuth && window.EmeraldAuth.getApiBase) ? window.EmeraldAuth.getApiBase() : '';
        var headers = { 'Content-Type': 'application/json', 'X-Drive-Share-Token': shareToken };
        if (tok) headers.Authorization = 'Bearer ' + tok;
        var res = await fetch(base + path, { method: opts.method || 'GET', headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
        var json = {};
        try { json = await res.json(); } catch (_) {}
        if (!res.ok) { var e = new Error(json.error || 'Drive share request failed'); e.status = res.status; throw e; }
        return json;
      }
      function contentPath(offset, limit) {
        return '/api/auth/drive-shares/' + encodeURIComponent(shareId) + '/content?key=' + encodeURIComponent(driveKey) + '&offset=' + offset + '&limit=' + limit;
      }
      async function pullAll() {
        var out = '', off = 0;
        for (var guard = 0; guard < 1024; guard++) {
          var part = await apiFetch(contentPath(off, 262144));
          if (part.assembled) return part.data;
          out += part.data || '';
          if (part.done) break;
          off = part.nextOffset;
        }
        return out;
      }
      async function tick() {
        if (busy || document.hidden || !seeded) return;
        busy = true;
        try {
          var head = await apiFetch(contentPath(0, 1));
          var prevRole = role;
          role = head.role || role;
          if (role !== prevRole) {
            C.role = role;
            if (typeof adapter.setRole === 'function') { try { adapter.setRole(role, { isOwner: false, permission: role, reason: role === 'view' ? 'view' : '' }); } catch (_) {} }
            toast(role === 'edit' ? 'You can now edit this file' : 'You now have view-only access', role === 'edit' ? 'success' : 'info');
          }
          var remoteUpdated = Number(head.updated) || 0;
          var localRaw = await storage.getRaw(contentKey);
          if (role !== 'view' && localRaw != null && localRaw !== lastRaw) {
            var sendRaw = localRaw;
            if (app === 'slides') {
              try {
                var shellParsed = JSON.parse(sendRaw);
                if (shellParsed && Array.isArray(shellParsed.slideIds) && !Array.isArray(shellParsed.slides)) {
                  var assembledSlides = [];
                  for (var si = 0; si < shellParsed.slideIds.length; si++) {
                    var slideRaw = await storage.getRaw('emeraldcore.storage.suite.slides.' + docId + '.slide.' + shellParsed.slideIds[si]);
                    if (slideRaw == null) { assembledSlides = null; break; }
                    try { assembledSlides.push(JSON.parse(slideRaw)); } catch (_) { assembledSlides.push(slideRaw); }
                  }
                  if (assembledSlides) { shellParsed.slides = assembledSlides; sendRaw = JSON.stringify(shellParsed); }
                }
              } catch (_) {}
            }
            try {
              var parsed = JSON.parse(sendRaw);
              if (parsed && parsed._driveSharedSeed) { delete parsed._driveSharedSeed; sendRaw = JSON.stringify(parsed); }
            } catch (_) {}
            await apiFetch('/api/auth/drive-shares/' + encodeURIComponent(shareId) + '/content?key=' + encodeURIComponent(driveKey), { method: 'POST', body: { driveKey: driveKey, value: sendRaw } });
            lastRaw = localRaw;
            lastUpdated = remoteUpdated;
            return;
          }
          if (remoteUpdated > lastUpdated && (role === 'view' || localRaw === lastRaw)) {
            var full = await pullAll();
            if (full !== localRaw) {
              await storage.setRaw(contentKey, full);
              lastRaw = full;
              lastUpdated = remoteUpdated;
              location.reload();
              return;
            }
            lastUpdated = remoteUpdated;
          }
        } catch (error) {
          if (error && error.status === 410 && seeded) {
            seeded = false;
            if (typeof tickTimer !== 'undefined' && tickTimer) clearInterval(tickTimer);
            showEndedNotice('Sharing ended', 'Sharing has ended for this file. The link is no longer active.');
          }
        } finally { busy = false; }
      }
      (async function () {
        try {
          var head = await apiFetch(contentPath(0, 1));
          role = head.role || role;
          C.role = role;
          if (typeof adapter.setRole === 'function') { try { adapter.setRole(role, { isOwner: false, permission: role, reason: role === 'view' ? 'view' : '' }); } catch (_) {} }
          lastUpdated = Number(head.updated) || 0;
          lastRaw = await storage.getRaw(contentKey);
          seeded = true;
        } catch (_) {}
      })();
      var tickTimer = setInterval(tick, 4000);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
    }

    function boot() {
      initDriveShareSync();
      injectUI();
      var fromHash = parseLink();
      if (fromHash && fromHash.roomId && fromHash.token) {
        setTimeout(function () { joinRoom(fromHash.roomId, fromHash.token, true); }, 0);
      } else {
        // Only an explicit ?shared=/legacy share link reconnects on page load.
        // A plain app link NEVER auto-opens or auto-attaches to a live room,
        // even when another tab has one active. That room stays advertised as
        // live so the app can show its active state, and opening the file later
        // (resumeFor) attaches to it. A remembered active session in this tab
        // is detached and kept suspended for the same reason.
        var saved = loadSession();
        if (saved && saved.roomId && saved.token) {
          C.roomId = saved.roomId; C.token = saved.token;
          C.suspended = true; C.suspendedDocId = saved.docId || ''; C.suspendedTitle = saved.title || '';
          C.docId = saved.docId || ''; C.localDocId = saved.docId || '';
          C.link = shareUrlFor(saved.roomId, saved.token);
          if (!saved.suspended) storeSession(null, saved.v === SESSION_VERSION ? SESSION_VERSION : 0, saved.title || '');
          // Keep advertising a remembered suspended room to sibling tabs,
          // but never auto-attach this tab itself.
          try { publishLive(); } catch (_) {}
        }
      }
      setInterval(function () { if (C.roomOpen) { scheduleSync(); speedPresence(); } }, 900);
      setInterval(function () { if (C.roomOpen || C.suspended) publishLive(); }, 5000);
      setInterval(function () { if (C.roomOpen && C.users && Object.keys(C.users).length) scheduleOverlay(); }, 220);
      window.addEventListener('scroll', scheduleOverlay, true);
      window.addEventListener('resize', scheduleOverlay);
      document.addEventListener('mousemove', function (e) { updateCursorHover(e.clientX, e.clientY); }, { passive: true });
      document.addEventListener('mouseleave', function () { clearCursorHover(); });
      window.addEventListener('blur', function () { clearCursorHover(); });
      document.addEventListener('visibilitychange', function () { sendPresence(true); refreshPresenceUi(); if (!document.hidden) { if (C.roomOpen || C.suspended) publishLive(); if (C.roomOpen && !C.connected) connect(); } });
      window.addEventListener('blur', function () { sendPresence(true); refreshPresenceUi(); });
      window.addEventListener('focus', function () { sendPresence(true); refreshPresenceUi(); if (C.roomOpen && !C.connected) connect(); });
      function persistNow() {
        try { if (C.roomOpen && C.role === 'edit') syncNow(); } catch (_) {}
        savePending();
      }
      window.addEventListener('pagehide', persistNow);
      window.addEventListener('beforeunload', persistNow);
      function releaseLiveOnUnload() { clearLiveForTab(); }
      window.addEventListener('pagehide', releaseLiveOnUnload);
      window.addEventListener('beforeunload', releaseLiveOnUnload);
      window.addEventListener('pageshow', function () {
        if (C.roomOpen || C.suspended) publishLive();
      });
      window.addEventListener('storage', function (e) {
        if (!e || e.key !== LEAVE_SIGNAL_KEY || !e.newValue) return;
        var sig = null;
        try { sig = JSON.parse(e.newValue); } catch (_) { sig = null; }
        if (!sig || !sig.roomId) return;
        var current = C.roomId || (suspendedInfo() && suspendedInfo().roomId) || '';
        if (current !== sig.roomId) return;
        if (C.isOwner) return;
        closeRoomLocally('leave');
        toast('You left the shared file', 'info');
      });
      document.addEventListener('visibilitychange', function () { if (document.hidden) persistNow(); });
      window.addEventListener('emerald-auth-changed', function () {
        // A link opened while signed out keeps its ?shared= query; retry the
        // join as soon as the Emerald account becomes available.
        if (C.roomOpen || C.connecting) return;
        var l = parseLink();
        if (l) joinRoom(l.roomId, l.token, true);
      });
      if (typeof adapter.onReady === 'function') { try { adapter.onReady(); } catch (_) {} }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
    return C;
  }

  window.EmeraldCollab = {
    mount: mount,
    limits: LIMITS,
    active: REG.active,
    getActive: function (app) { return REG.active[app] || null; },
    hasSharedIntent: function (app) {
      var a = REG.active[app];
      if (a && a.isShared && a.isShared()) return true;
      try {
        var q = new URLSearchParams(location.search).get('shared');
        var expected = SHARE_PREFIX[app];
        if (q) { var d = decodeShareId(q); if (d && (!expected || d.prefix === expected)) return true; }
      } catch (_) {}
      if (/[#&]share=[A-Za-z0-9_-]{16,64}\.[A-Za-z0-9_-]{16,128}/.test(String(location.hash || ''))) return true;
      try { if (new URLSearchParams(location.search).get('driveShare')) return true; } catch (_) {}
      // A remembered session or another tab's live room is NOT intent to open
      // the shared file. Without ?shared= (or a legacy share hash) the app
      // keeps its normal welcome or ?owned= startup; opening the file later
      // can still attach to the live/suspended room.
      return false;
    },
    liveRoomFor: function (app) {
      var live = readLiveEntry(app);
      if (live) return { roomId: live.roomId, docId: live.docId || '', localDocId: live.localDocId || '', title: live.title || '', app: live.app, tabId: live.tabId, at: live.at, isOwner: !!live.isOwner, suspended: !!live.suspended };
      var auth = authHashSync();
      var saved = readSavedShare(app, auth);
      var member = readSavedMembership(app, auth);
      var chosen = saved || member;
      if (saved && member) chosen = (Number(member.at) || 0) > (Number(saved.at) || 0) ? member : saved;
      if (!chosen) return null;
      var isGuest = chosen === member;
      return { roomId: chosen.roomId, docId: chosen.docId || '', localDocId: chosen.localDocId || '', title: chosen.title || '', app: chosen.app, at: chosen.at, isOwner: !isGuest, saved: true, member: isGuest };
    },
    hasLiveRoom: function (app) { return !!readLiveEntry(app) || !!readSavedShare(app); },
    suspendedRoomFor: function (app) {
      var a = REG.active[app];
      if (!a || typeof a.getSuspendedInfo !== 'function') return null;
      var info = a.getSuspendedInfo();
      if (!info) return null;
      return { roomId: info.roomId, docId: info.docId || '', localDocId: info.docId || '', title: info.title || '', app: app, suspended: true };
    },
    _diffState: diffState
  };
})();
