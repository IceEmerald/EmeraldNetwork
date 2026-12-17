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
  function clone(v) { try { return structuredClone(v); } catch (_) { return JSON.parse(JSON.stringify(v)); } }
  function uid(n) {
    var a = new Uint8Array(n || 12); crypto.getRandomValues(a);
    var s = ''; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function equal(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function getPath(root, path) {
    var p = path.split('.'), n = root;
    for (var i = 0; i < p.length; i++) { if (!isObj(n)) return undefined; n = n[p[i]]; }
    return n;
  }
  function setPath(root, path, value, remove) {
    var p = path.split('.'), n = root;
    for (var i = 0; i < p.length - 1; i++) {
      if (!isObj(n)) return;
      if (!Object.prototype.hasOwnProperty.call(n, p[i]) || !isObj(n[p[i]])) { if (remove) return; n[p[i]] = {}; }
      n = n[p[i]];
    }
    if (!isObj(n)) return;
    if (remove) delete n[p[p.length - 1]]; else n[p[p.length - 1]] = value;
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
      var keys = {};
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

    var C = {
      adapter: adapter, app: app, apiBase: apiBase,
      roomId: null, token: null, link: null, socket: null, connected: false, connecting: false,
      role: 'view', isOwner: false, permission: 'edit', title: '', self: null, members: [], users: {}, selfId: null,
      base: null, snapshotLoaded: false, pending: [], pendingIds: new Set(), opSeq: 0, version: 0,
      syncTimer: null, presenceTimer: null, reconnectTimer: null, reconnectAttempt: 0, presenceFastTimer: null,
      roomOpen: false, modalOpen: false, closedByUser: false, started: false, everConnected: false, connectFailed: false, lastPresenceSent: '', lastCursorKey: '', overlayFrame: 0,
      pendingByRoom: {}, remoteQueue: [], localVersions: {}, stopping: false, endedNotified: false,
      els: {}
    };
    REG.active[app] = C;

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
        btn.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg><i class="ec-share-dot" aria-hidden="true"></i>';
        if (host.id === 'mainRibbonTabs' || host.classList.contains('ribbon-tabs-right')) host.insertBefore(btn, host.firstChild);
        else host.appendChild(btn);
      }
      btn.addEventListener('click', openModal);
      C.els.btn = btn;
      var overlay = document.createElement('div'); overlay.id = 'ec-collab-cursors'; overlay.className = 'ec-collab-cursors'; overlay.setAttribute('aria-hidden', 'true'); document.body.appendChild(overlay);
      C.els.overlay = overlay;
      var modal = document.createElement('div');
      modal.id = 'ec-share-modal'; modal.className = 'ec-modal'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-labelledby', 'ec-share-title');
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
          '<div class="ec-modal-foot" id="ec-share-foot"><span class="ec-foot-status" id="ec-foot-status"></span><div class="ec-foot-actions"><button type="button" class="ec-btn ec-btn-close" id="ec-share-done">Close</button><button type="button" class="ec-btn ec-btn-danger" id="ec-stop-share" hidden>Close Session</button><button type="button" class="ec-btn ec-btn-lime" id="ec-start-share" hidden>Start sharing</button><button type="button" class="ec-btn ec-btn-lime" id="ec-copy-link" hidden>Copy Link</button></div></div>' +
        '</div>';
      document.body.appendChild(modal);
      C.els.modal = modal;
      C.els.title = modal.querySelector('#ec-share-title'); C.els.sub = modal.querySelector('#ec-share-sub');
      C.els.start = modal.querySelector('#ec-share-start'); C.els.active = modal.querySelector('#ec-share-active');
      C.els.link = modal.querySelector('#ec-share-link'); C.els.copy = modal.querySelector('#ec-copy-link');
      C.els.seg = modal.querySelector('#ec-perm-seg'); C.els.permBlock = modal.querySelector('#ec-perm-block'); C.els.people = modal.querySelector('#ec-people-list');
      C.els.peopleCount = modal.querySelector('#ec-people-count'); C.els.accessHint = modal.querySelector('#ec-access-hint');
      C.els.stop = modal.querySelector('#ec-stop-share'); C.els.done = modal.querySelector('#ec-share-done');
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
      // The end state is applied once by notifyEnded(); closing this notice
      // only dismisses the dialog so it can never reset the editor twice.
      C.els.endedOk.addEventListener('click', function () { C.modalOpen = false; C.els.modal.classList.remove('show'); });
      updateShareButton();
    }
    function setModalView(view) {
      C.els.start.hidden = view !== 'start';
      C.els.active.hidden = view !== 'active';
      C.els.ended.hidden = view !== 'ended';
      C.els.foot.hidden = view === 'ended';
      if (C.els.copy) C.els.copy.hidden = view !== 'active';
      if (C.els.startBtn) C.els.startBtn.hidden = view !== 'start';
      if (C.els.stop && view !== 'active') C.els.stop.hidden = true;
      var warn = C.els.modal && C.els.modal.querySelector('#ec-stop-confirm');
      if (warn) warn.hidden = true;
    }
    function openModal() {
      if (!C.els.modal) return;
      if (!C.roomOpen && typeof adapter.canShare === 'function' && !adapter.canShare()) { toast(adapter.shareUnavailableMessage || 'Open a file before sharing', 'info'); return; }
      C.modalOpen = true; C.els.modal.classList.add('show');
      if (!C.roomOpen) { setModalView('start'); C.els.sub.textContent = ''; }
      else { setModalView('active'); renderShareModal(); }
      updateFootStatus();
      setTimeout(function () { (C.roomOpen ? C.els.link : C.els.startBtn) && (C.roomOpen ? C.els.link : C.els.startBtn).focus(); }, 30);
    }
    function closeModal() { C.modalOpen = false; if (C.els.modal) C.els.modal.classList.remove('show'); }
    async function copyLink() {
      if (!C.link) return;
      try { await navigator.clipboard.writeText(C.link); }
      catch (_) { C.els.link.select(); try { document.execCommand('copy'); } catch (__) {} }
      C.els.copy.textContent = 'Copied'; setTimeout(function () { if (C.els.copy) C.els.copy.textContent = 'Copy Link'; }, 1600);
      toast('Link copied to clipboard', 'success');
    }
    function updateShareButton() {
      if (!C.els.btn) return;
      C.els.btn.classList.toggle('is-live', !!C.roomOpen);
      C.els.btn.classList.toggle('is-syncing', !!C.roomOpen && (!C.connected || C.pending.length > 0));
      C.els.btn.classList.toggle('is-owner', !!C.isOwner);
      C.els.btn.title = !C.roomOpen ? 'Share (live collaboration)' : !C.connected ? 'Reconnecting to collaboration…' : C.pending.length ? 'Syncing changes…' : 'Live collaboration — open sharing settings';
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
      if (C.els.copy) C.els.copy.hidden = !C.link;
      var members = C.members || [];
      var editors = members.filter(function (m) { return m && m.role === 'edit'; }).length;
      C.els.peopleCount.textContent = '';
      C.els.people.innerHTML = members.map(function (m) {
        var isMe = C.self && m.id === C.self.id;
        var initial = (m.name || '?').trim().charAt(0).toUpperCase();
        var avatar = m.photo ? '<img src="' + esc(m.photo) + '" alt="">' : esc(initial);
        return '<div class="ec-person"><span class="ec-avatar" style="background:' + esc(m.color || '#239a4d') + '">' + avatar + '<i class="ec-online"></i></span><span class="ec-person-name">' + esc(m.name) + (isMe ? ' <em>(you)</em>' : '') + '</span><span class="ec-role-pill' + (m.role === 'edit' ? ' edit' : '') + '">' + (m.isOwner ? 'Owner' : m.role === 'edit' ? 'Can edit' : 'Can view') + '</span></div>';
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
      if (C.started) return; C.started = true;
      if (C.els.startBtn) { C.els.startBtn.disabled = true; C.els.startBtn.textContent = 'Starting…'; }
      try {
        var state = clone(adapter.getState());
        var res = await api('/api/collab/create', { method: 'POST', body: JSON.stringify({ app: app, docId: String(adapter.getDocId() || ''), title: String(adapter.getTitle() || 'Untitled'), state: state }) });
        C.roomId = res.roomId; C.token = res.token; C.roomOpen = true; C.isOwner = true; C.role = 'edit'; C.permission = 'edit'; C.base = clone(state); C.snapshotLoaded = false; C.everConnected = false; C.connectFailed = false; C.title = String(adapter.getTitle() || 'Untitled'); C.endedNotified = false;
        C.link = location.origin + location.pathname + '#share=' + C.roomId + '.' + C.token;
        storeSession(); setModalView('active'); renderShareModal();
        try {
          if (typeof adapter.onShareOpened === 'function') await adapter.onShareOpened({ isOwner: true, role: 'edit', title: C.title, docId: String(adapter.getDocId() || '') });
        } catch (_) {}
        applyRoleToAdapter();
        connect(); toast('Sharing started', 'success');
      } catch (err) {
        C.started = false; if (C.els.startBtn) { C.els.startBtn.disabled = false; C.els.startBtn.textContent = 'Start sharing'; }
        if (err.status === 401 || err.code === 'auth-required') { toast('Sign in to share this file', 'error'); }
        else toast(err.message || 'Could not start sharing', 'error');
      }
    }
    function storeSession() { try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ roomId: C.roomId, token: C.token })); } catch (_) {} }
    function clearSession() { try { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(PENDING_KEY + '.' + C.roomId); } catch (_) {} }
    function loadSession() { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); } catch (_) { return null; } }
    function parseLink() {
      var h = String(location.hash || '');
      var m = h.match(/[#&]share=([A-Za-z0-9_-]{16,64})\.([A-Za-z0-9_-]{16,128})/);
      return m ? { roomId: m[1], token: m[2] } : null;
    }
    function clearShareHash() {
      try { if (/[#&]share=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); } catch (_) {}
    }

    async function joinRoom(roomId, token, fromLink) {
      if (C.connecting) return; C.connecting = true;
      try {
        var profile = await loadScriptProfile();
        var res = await api('/api/collab/join', { method: 'POST', body: JSON.stringify({ roomId: roomId, token: token, app: app, profile: profile }) });
        C.roomId = roomId; C.token = token; C.roomOpen = true; C.base = null; C.snapshotLoaded = false; C.everConnected = false; C.connectFailed = false; C.isOwner = !!res.isOwner; C.permission = res.permission || 'edit'; C.role = C.isOwner ? 'edit' : (res.permission === 'view' ? 'view' : 'edit'); C.title = res.title || 'Shared file'; C.endedNotified = false;
        C.link = location.origin + location.pathname + '#share=' + roomId + '.' + token;
        C.started = true; storeSession(); clearShareHash();
        if (C.els.modal) { setModalView('active'); renderShareModal(); }
        if (typeof adapter.onShareOpened === 'function') { try { await adapter.onShareOpened({ isOwner: C.isOwner, role: C.role, title: C.title, docId: res.docId || '', fromLink: !!fromLink }); } catch (_) {} }
        applyRoleToAdapter();
        connect();
      } catch (err) {
        var terminal = err.code === 'ended' || err.status === 410 || err.code === 'invalid' || err.code === 'missing' || err.code === 'wrong-app' || err.status === 404 || err.status === 403;
        // Keep the #share= fragment for sign-in and network failures so the
        // link can be retried (or survives a sign-in redirect); only discard
        // it when the link itself is dead.
        if (terminal) clearShareHash();
        if (terminal) {
          try { sessionStorage.removeItem(SESSION_KEY); if (roomId) localStorage.removeItem(PENDING_KEY + '.' + roomId); } catch (_) {}
        }
        if (err.code === 'ended' || err.status === 410) { showEndedNotice('Sharing ended', 'Sharing has ended for this file. The link is no longer active.'); }
        else if (terminal) { showEndedNotice('Link unavailable', 'This sharing link is not valid or has been replaced.'); }
        else if (err.status === 401) { toast('Sign in with your Emerald account to open this shared file', 'error'); }
        else { toast(err.message || 'Could not open shared file', 'error'); }
        if (typeof adapter.onJoinFailed === 'function') { try { adapter.onJoinFailed(err); } catch (_) {} }
        notifyEnded({ wasOwner: false, joinFailed: true, code: err.code || '' });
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
          C.roomOpen = false; C.started = false; clearSession();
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
    function resetEndedRoom() {
      C.roomOpen = false; C.connected = false; C.everConnected = false; C.connectFailed = false; C.snapshotLoaded = false; C.socket = null; C.stopping = false;
      clearTimeout(C.reconnectTimer); clearTimeout(C.presenceTimer);
      clearSession();
      C.pending = []; C.pendingIds.clear(); C.remoteQueue = []; C.localVersions = {}; C.users = {}; C.members = []; C.self = null; C.selfId = null;
      C.link = null; C.roomId = null; C.token = null; C.base = null; C.started = false;
      C.els.overlay && (C.els.overlay.innerHTML = '');
      C.els.startBtn && (C.els.startBtn.disabled = false, C.els.startBtn.textContent = 'Start sharing');
      C.els.stop && (C.els.stop.disabled = false);
      setOffline(false);
      updateShareButton(); updateFootStatus();
    }
    function handleRoomFull() {
      resetEndedRoom();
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
        case 'members': C.members = Array.isArray(msg.members) ? msg.members : []; renderShareModal(); break;
        case 'presence': onPresence(msg); break;
        case 'joined': if (msg.user) { C.users[msg.user.connId] = msg.user; } break;
        case 'left': delete C.users[msg.connId]; C.users = filterUsers(C.users); break;
        case 'ended': handleRemoteEnded(); break;
        case 'pong': break;
        default: break;
      }
    }
    function filterUsers(u) { var out = {}; Object.keys(u).forEach(function (k) { if (u[k] && (u[k].accountId || u[k].id) && k !== C.selfId) out[k] = u[k]; }); return out; }

    function onWelcome(msg) {
      var wasReconnect = C.snapshotLoaded;
      C.snapshotLoaded = true;
      C.connected = true; C.everConnected = true; C.connectFailed = false; C.reconnectAttempt = 0; C.version = msg.version || 0;
      C.role = msg.role === 'edit' ? 'edit' : 'view'; C.isOwner = !!msg.isOwner; C.permission = msg.permission || 'edit'; C.title = msg.title || C.title;
      // Capture edits made in the debounce window while offline before the
      // reconnecting snapshot merges saved pending operations.
      if (wasReconnect && C.role === 'edit' && isObj(C.base)) { try { syncNow(); } catch (_) {} }
      C.self = msg.self || null; C.selfId = msg.self ? msg.self.connId : null;
      C.members = msg.members || [];
      C.users = {};
      (msg.presence || []).forEach(function (p) {
        if (p && p.connId !== C.selfId) { p.accountId = p.accountId || p.id || ''; C.users[p.connId] = p; }
      });
      var serverState = clone(isObj(msg.state) ? msg.state : {});
      if (C.role !== 'edit') { C.pending = []; C.pendingIds.clear(); savePending(); }
      var pending = C.role === 'edit' ? loadPending() : [];
      C.pending = pending.map(function (p) { p.sent = false; return p; }); C.pendingIds = new Set(C.pending.map(function (p) { return p.opId; }));
      C.remoteQueue = []; C.localVersions = {}; C.stopping = false;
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
        C.pending = []; C.pendingIds.clear(); C.localVersions = {}; C.remoteQueue = []; savePending();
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
        C.pending = []; C.pendingIds.clear(); C.remoteQueue = []; C.localVersions = {};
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
      var pendingPaths = {}; C.pending.forEach(function (p) { pendingPaths[p.path] = 1; });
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
    function sendPresence(force) {
      if (!C.connected || !C.socket || C.socket.readyState !== 1 || !C.roomOpen) return;
      var data = document.hidden ? null : (typeof adapter.getPresence === 'function' ? adapter.getPresence() : null);
      var raw = JSON.stringify(data);
      if (!force && raw === C.lastPresenceSent) return;
      C.lastPresenceSent = raw; try { C.socket.send(JSON.stringify({ type: 'presence', data: data })); } catch (_) {}
    }
    function onPresence(msg) {
      if (!msg || msg.from === C.selfId) return;
      if (!C.users[msg.from]) C.users[msg.from] = { connId: msg.from, accountId: msg.accountId || (msg.user && msg.user.id) || '', name: msg.user && msg.user.name || '', photo: msg.user && msg.user.photo || '', color: msg.user && msg.user.color || '#2563eb', role: msg.user && msg.user.role || 'view' };
      else if (msg.user) { C.users[msg.from].name = msg.user.name; C.users[msg.from].photo = msg.user.photo || ''; C.users[msg.from].color = msg.user.color; C.users[msg.from].role = msg.user.role; if (msg.accountId) C.users[msg.from].accountId = msg.accountId; }
      if (msg.data === null) delete C.users[msg.from].presence; else C.users[msg.from].presence = msg.data;
      scheduleOverlay();
    }
    function scheduleOverlay() {
      if (C.overlayFrame) return;
      C.overlayFrame = requestAnimationFrame(function () { C.overlayFrame = 0; renderOverlay(); });
    }
    function renderOverlay() {
      var el = C.els.overlay; if (!el) return;
      if (!C.roomOpen) { el.innerHTML = ''; return; }
      var list = Object.keys(C.users).map(function (k) { return C.users[k]; }).filter(function (u) { return u && u.presence && (u.accountId || u.id) && u.connId !== C.selfId; });
      if (!list.length) { el.innerHTML = ''; return; }
      var placed = []; var html = '';
      list.forEach(function (u) {
        var rect = null;
        try { rect = adapter.getCursorRect ? adapter.getCursorRect(u.presence, u) : null; } catch (_) { rect = null; }
        if (!rect) return;
        var w = window.innerWidth, h = window.innerHeight;
        if (rect.x < -20 || rect.y < -20 || rect.x > w + 20 || rect.y > h + 20) return;
        var x = 0, y = 0, found = false;
        // Spiral around the target until the tag no longer overlaps another
        // collaborator's label, so cursor labels never stack on top of each other.
        for (var oi = 0; oi < 32 && !found; oi++) {
          var ring = Math.floor((oi + 1) / 2);
          var dx = (oi === 0 ? 0 : (oi % 2 ? 1 : -1)) * Math.ceil(ring / 2) * 22;
          var dy = (oi === 0 ? 0 : ring) * 22;
          x = Math.max(4, Math.min(w - 136, rect.x + dx));
          y = Math.max(6, Math.min(h - 28, rect.y + dy));
          var clash = false;
          for (var pi = 0; pi < placed.length; pi++) {
            if (Math.abs(placed[pi][0] - x) < 112 && Math.abs(placed[pi][1] - y) < 22) { clash = true; break; }
          }
          if (!clash) found = true;
        }
        if (!found) return;
        placed.push([x, y]);
        var color = /^#[0-9a-f]{3,8}$/i.test(u.color || '') ? u.color : '#2563eb';
        html += '<div class="ec-cursor" style="transform:translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)">' +
          '<svg width="14" height="18" viewBox="0 0 14 18" aria-hidden="true"><path d="M1 1l11 9-5 .6 2.4 5.4-2.2 1-2.4-5.4L1 15z" fill="' + color + '" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>' +
          '<span class="ec-cursor-tag" style="background:' + color + '">' + esc(u.name || 'Collaborator') + '</span></div>';
      });
      el.innerHTML = html;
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
      var otherIds = {};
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
      C.roomOpen = false; C.connected = false; C.everConnected = false; C.connectFailed = false; clearTimeout(C.reconnectTimer); clearTimeout(C.presenceTimer);
      C.stopping = false;
      if (C.socket) { try { C.socket.onclose = null; C.socket.close(); } catch (_) {} C.socket = null; }
      clearSession(); C.socket = null; C.snapshotLoaded = false; C.pending = []; C.pendingIds.clear(); C.remoteQueue = []; C.localVersions = {}; C.users = {}; C.members = [];
      var warn = C.els.modal && C.els.modal.querySelector('#ec-stop-confirm'); if (warn) warn.hidden = true;
      C.els.stop && (C.els.stop.disabled = false);
      C.self = null; C.selfId = null;
      closeModal(); setOffline(false); updateShareButton(); updateFootStatus(); if (C.els.overlay) C.els.overlay.innerHTML = '';
      if (who === 'owner') {
        C.role = 'edit'; C.isOwner = false; C.permission = 'edit'; C.link = null; C.roomId = null; C.token = null; C.started = false;
        C.els.startBtn && (C.els.startBtn.disabled = false, C.els.startBtn.textContent = 'Start sharing');
        if (typeof adapter.onEnded === 'function') { try { adapter.onEnded({ wasOwner: true, local: true }); } catch (_) {} }
        if (typeof adapter.setRole === 'function') { try { adapter.setRole('edit', { isOwner: false, local: true }); } catch (_) {} }
      }
      else if (who === 'self') { C.role = 'edit'; C.started = false; if (typeof adapter.setRole === 'function') adapter.setRole('edit', { isOwner: false, local: true }); }
    }

    // ---------- public API + wiring ----------
    C.refresh = function () { scheduleSync(); scheduleOverlay(); };
    C.getBase = function () { return isObj(C.base) ? clone(C.base) : null; };
    C.notifyPresence = function () { speedPresence(); };
    C.isShared = function () { return !!C.roomOpen; };
    C.getRole = function () { return C.role; };
    C.canEdit = function () { return !C.roomOpen || C.role === 'edit'; };
    C.getRoomInfo = function () { return { roomId: C.roomId, token: C.token, role: C.role, isOwner: C.isOwner, connected: C.connected, link: C.link, app: app }; };
    C.disconnectLocal = function () { if (C.roomOpen) { try { C.socket && C.socket.close(1000, 'left'); } catch (_) {} closeRoomLocally('self'); } };
    function speedPresence() { if (C.presenceFastTimer) return; C.presenceFastTimer = setTimeout(function () { C.presenceFastTimer = null; sendPresence(false); }, 45); }

    function boot() {
      injectUI();
      var fromHash = parseLink();
      var saved = fromHash || loadSession();
      if (saved) setTimeout(function () { joinRoom(saved.roomId, saved.token, !!fromHash); }, 0);
      setInterval(function () { if (C.roomOpen) { scheduleSync(); speedPresence(); } }, 900);
      setInterval(function () { if (C.roomOpen && C.users && Object.keys(C.users).length) scheduleOverlay(); }, 220);
      window.addEventListener('scroll', scheduleOverlay, true);
      window.addEventListener('resize', scheduleOverlay);
      document.addEventListener('visibilitychange', function () { sendPresence(true); if (!document.hidden && C.roomOpen && !C.connected) connect(); });
      function persistNow() {
        try { if (C.roomOpen && C.role === 'edit') syncNow(); } catch (_) {}
        savePending();
      }
      window.addEventListener('pagehide', persistNow);
      window.addEventListener('beforeunload', persistNow);
      document.addEventListener('visibilitychange', function () { if (document.hidden) persistNow(); });
      window.addEventListener('emerald-auth-changed', function () {
        // A link opened while signed out keeps its #share= fragment; retry the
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
      if (/[#&]share=[A-Za-z0-9_-]{16,64}\.[A-Za-z0-9_-]{16,128}/.test(String(location.hash || ''))) return true;
      try { if (sessionStorage.getItem('emerald.collab.session.' + app)) return true; } catch (_) {}
      return false;
    },
    _diffState: diffState
  };
})();
