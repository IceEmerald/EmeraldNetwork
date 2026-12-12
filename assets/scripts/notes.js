async function compressToUrl(str) {
    const bytes = new TextEncoder().encode(str);
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    const arr = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < arr.length; i++) binary += String.fromCharCode(arr[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function decompressFromUrl(token) {
    const b64 = token.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - b64.length % 4) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const out = await new Response(ds.readable).arrayBuffer();
    return new TextDecoder().decode(out);
}
class NotesApp {
    constructor() {
        this.notes = [];
        // Notes currently in Drive Trash: excluded from this.notes (lists/
        // cards) but still written by saveNotesToStorage() so their index
        // record and per-note content key survive for Drive restore.
        this._trashedNotes = [];
        this.currentNoteId = null;
        this.saveTimeout = null;
        this.isInitialized = false;
        this.savedSelection = null;
        this.isMobile = () => window.innerWidth <= 1023;
        this.sidebarOpen = false;
        this.touchStartX = 0;
        this.touchStartY = 0;
        this.touchStartTime = 0;
        this.isSwiping = false;
        this._portalMenu = null;
        this._portalDropdown = null;
        this._portalBtn = null;
        this.collabSessionId = null;
        this.collabSessionRef = null;
        this.collabDb = null;
        this.collabUser = null;
        this.collabIsOwner = false;
        this.collabPermission = 'edit';
        this.collabMode = false;
        this.collabNoteData = null;
        this.collabNoteId = null;
        this.collabNoteVisible = false;

        this.isViewOnly = false;
        this.collabSessions = new Map();
        this._activeCollabSessionId = null;
        this._collabMergeBaseContent = '';
        this.ready = this.init();
    }
    async init() {
        if (window.EmeraldAuth && window.EmeraldAuth.ready) await window.EmeraldAuth.ready();
        await this.loadNotesFromStorage();
        this.initializeCollaboration();
        this.setupEventListeners();
        this.setupStorageSync();
        this.setupRibbon();
        this.setupMobileRibbon();
        this.setupTextEditor();
        this.setupDrawing();
        this.setupImageDragDrop();
        this.initTableKit();
        this.setupImageInteractions();
        this.setupStatusBar();
        this.setupFindReplace();
        this.renderNotesList();
        this.renderNotesCards();
        this.showWelcomeScreenIfNeeded();
        this.updateRibbonAvailability();
        this.checkShareSessionFromURL();
        this.setupMobileUI();
        this.setupSwipeGesture();
        this.isInitialized = true;
    }
    async loadNotesFromStorage() {
        try {
            const storage = window.EmeraldIDBStorage;
            let storedNotes = null;
            if (storage) {
                const index = await storage.getJSON('emeraldcore.storage.suite.notes');
                if (Array.isArray(index) && index.length && index.some(n => n && ('content' in n))) {
                    storedNotes = index;
                    this._notesLegacyInline = true;
                } else if (Array.isArray(index)) {
                    storedNotes = [];
                    for (const rec of index) {
                        if (!rec || !rec.id) continue;
                        const full = await storage.getJSON('emeraldcore.storage.suite.notes.' + rec.id, undefined, { noFetch: true });
                        storedNotes.push(full && typeof full === 'object' ? full : rec);
                    }
                }
            } else {
                storedNotes = NotesApp.memoryStorageFallback.get('emeraldcore.storage.suite.notes') || null;
            }
            if (storedNotes) {
                this.notes = storedNotes;
                try {
                    const trashIds = await this._loadDriveTrashIds('notes:');
                    this._trashedNotes = [];
                    if (Object.keys(trashIds).length) {
                        const activeNotes = [];
                        this.notes.forEach(n => {
                            if (n && n.id && trashIds[String(n.id)] && !n._isCollabNote) this._trashedNotes.push(n);
                            else activeNotes.push(n);
                        });
                        this.notes = activeNotes;
                    }
                } catch (_) {}
                this.notes.forEach(note => {
                    if (note.content && typeof note.content === 'string') {
                        if (note.content.trim() === '<p>Start typing your note here...</p>' ||
                            note.content.trim() === 'Start typing your note here...') {
                            note.content = '';
                        }
                        const legacyEmptyPatterns = [
                            '<div>\u00A0</div>', '<p>\u00A0</p>',
                            '<div>&nbsp;</div>', '<p>&nbsp;</p>'
                        ];
                        if (legacyEmptyPatterns.includes(note.content.trim())) {
                            note.content = '';
                        }
                    }
                });
                this._rememberNoteStates();
                if (this._notesLegacyInline) {
                    this._notesLegacyInline = false;
                    this._notesLoaded = true;
                    this.saveNotesToStorage();
                }
            }
            this._notesLoaded = true;
        } catch (error) {
            this._notesLoaded = false;
            console.error('Error loading notes from storage:', error);
            this.notes = [];
        }
    }
    // Drive trash state for one Suite app type, as a map of bare id -> true.
    // Legacy shared trash map is the base; per-file Drive flags
    // (`emerald.drive.flags.<prefix><id>`) are authoritative (a restore
    // writes trashed:false there, hiding stale map entries).
    async _loadDriveTrashIds(prefix) {
        const out = Object.create(null);
        const s = window.EmeraldIDBStorage;
        if (!s || !s.getJSON) return out;
        try {
            const map = await s.getJSON('emerald.drive.trash');
            if (map && typeof map === 'object' && !Array.isArray(map)) {
                Object.keys(map).forEach(k => {
                    if (k.indexOf(prefix) === 0) out[k.slice(prefix.length)] = true;
                });
            }
        } catch (_) {}
        if (typeof s.listKeys === 'function') {
            try {
                const flagPrefix = 'emerald.drive.flags.' + prefix;
                const keys = await s.listKeys();
                for (const key of keys) {
                    if (key.indexOf(flagPrefix) !== 0) continue;
                    const flagId = key.slice(flagPrefix.length);
                    if (!flagId) continue;
                    let flags = null;
                    try { flags = await s.getJSON(key); } catch (_) { continue; }
                    if (!flags || typeof flags !== 'object' || !Object.prototype.hasOwnProperty.call(flags, 'trashed')) continue;
                    if (flags.trashed) out[flagId] = true; else delete out[flagId];
                }
            } catch (_) {}
        }
        return out;
    }
    // Move a Suite item to Drive Trash (legacy map + per-file flag). The
    // item's own record/content stay untouched for Drive preview/restore.
    // Returns false when sync storage is unavailable (caller falls back to
    // the old permanent delete).
    async _moveToDriveTrash(prefix, id) {
        const s = window.EmeraldIDBStorage;
        if (!s || !s.setJSON || !id) return false;
        try {
            const ts = Date.now();
            const key = prefix + id;
            let map = null;
            try { map = await s.getJSON('emerald.drive.trash'); } catch (_) {}
            if (!map || typeof map !== 'object' || Array.isArray(map)) map = Object.create(null);
            else map = Object.assign(Object.create(null), map);
            map[key] = ts;
            await s.setJSON('emerald.drive.trash', map);
            const flagKey = 'emerald.drive.flags.' + key;
            let flags = null;
            try { flags = await s.getJSON(flagKey); } catch (_) {}
            if (!flags || typeof flags !== 'object' || Array.isArray(flags)) flags = {};
            flags.trashed = true;
            flags.trashedAt = ts;
            await s.setJSON(flagKey, flags);
            return true;
        } catch (_) { return false; }
    }
    _noteWordCount(content) {
        try {
            const text = String(content || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ');
            const trimmed = text.trim();
            return trimmed ? trimmed.split(/\s+/).length : 0;
        } catch (_) {
            return 0;
        }
    }
    _rememberNoteStates() {
        if (!this._savedNoteRaw) this._savedNoteRaw = new Map();
        if (!this._savedNoteIds) this._savedNoteIds = new Set();
        this._savedNoteRaw.clear();
        this._savedNoteIds = new Set();
        (this.notes || []).forEach(note => {
            if (!note || !note.id || note._isCollabNote) return;
            this._savedNoteIds.add(note.id);
            // Only record a saved snapshot when the per-note key actually
            // exists in storage. Legacy inline notes have no per-item key
            // yet; recording them as saved would make the migration save
            // skip writing the per-item key and lose the contents.
            let stored = null;
            try {
                const storage = window.EmeraldIDBStorage;
                stored = storage && typeof storage.getJSONSync === 'function'
                    ? storage.getJSONSync('emeraldcore.storage.suite.notes.' + note.id)
                    : null;
            } catch (_) {}
            if (stored == null) return;
            try { this._savedNoteRaw.set(note.id, JSON.stringify(note)); } catch (_) {}
        });
    }
    saveNotesToStorage() {
        const _storageCheck = window.EmeraldIDBStorage;
        if (_storageCheck && !this._notesLoaded) {
            console.warn('[Notes] saveNotesToStorage skipped: notes not loaded yet, refusing to overwrite stored index.');
            return;
        }
        try {
            const toSave = this.notes.filter(n => !n._isCollabNote);
            // Trashed notes are not in this.notes, but their index record
            // and content key must survive every save (Drive Trash/restore
            // reads them). Writing them here also keeps them in `seen`, so
            // the missing-id sweep below never deletes their content key.
            const trashedToSave = (this._trashedNotes || []).filter(n => !n._isCollabNote);
            const allToSave = toSave.concat(trashedToSave);
            const storage = window.EmeraldIDBStorage;
            if (storage) {
                if (!this._savedNoteRaw) this._savedNoteRaw = new Map();
                if (!this._savedNoteIds) this._savedNoteIds = new Set();
                const seen = new Set();
                const index = [];
                allToSave.forEach(note => {
                    if (!note || !note.id) return;
                    if (seen.has(note.id)) return;
                    seen.add(note.id);
                    index.push({
                        id: note.id,
                        title: note.title || '',
                        color: note.color || '',
                        createdAt: note.createdAt || null,
                        modifiedAt: note.modifiedAt || null,
                        updatedAt: note.updatedAt || null,
                        wordCount: typeof note.content === 'string' ? this._noteWordCount(note.content) : (note.wordCount || 0)
                    });
                    let raw = null;
                    try { raw = JSON.stringify(note); } catch (_) {}
                    if (typeof note.content !== 'string') {
                        // Index-only stub (lazy content not downloaded yet):
                        // never overwrite the stored note contents.
                    } else if (raw !== null) {
                        if (this._savedNoteRaw.get(note.id) !== raw) {
                            if (typeof storage.setRawSync === 'function') storage.setRawSync('emeraldcore.storage.suite.notes.' + note.id, raw);
                            else storage.setJSONSync('emeraldcore.storage.suite.notes.' + note.id, note);
                            this._savedNoteRaw.set(note.id, raw);
                        }
                    } else {
                        storage.setJSONSync('emeraldcore.storage.suite.notes.' + note.id, note);
                    }
                });
                Array.from(this._savedNoteIds).forEach(id => {
                    if (!seen.has(id)) {
                        storage.delete('emeraldcore.storage.suite.notes.' + id).catch(() => {});
                        this._savedNoteRaw.delete(id);
                    }
                });
                this._savedNoteIds = seen;
                storage.setJSONSync('emeraldcore.storage.suite.notes', index);
            } else {
                NotesApp.memoryStorageFallback.set('emeraldcore.storage.suite.notes', toSave);
            }
            this.showSaveIndicator('saved');
        } catch (error) {
            console.error('Error saving notes to storage:', error);
            this.showSaveIndicator('error');
        }
    }
    getStoredValue(key) {
        const storage = window.EmeraldIDBStorage;
        if (storage) return storage.getJSONSync(key);
        return NotesApp.memoryStorageFallback.has(key) ? NotesApp.memoryStorageFallback.get(key) : null;
    }
    setStoredValue(key, value) {
        const storage = window.EmeraldIDBStorage;
        if (storage) storage.setJSONSync(key, value);
        else NotesApp.memoryStorageFallback.set(key, value);
    }
    removeStoredValue(key) {
        const storage = window.EmeraldIDBStorage;
        if (storage) storage.delete(key).catch(() => {});
        NotesApp.memoryStorageFallback.delete(key);
    }
    setupStorageSync() {
        if (this._storageSyncReady || !window.EmeraldIDBStorage?.subscribe) return;
        this._storageSyncReady = true;
        window.EmeraldIDBStorage.subscribe(({ key }) => {
            if (key === 'emeraldcore.storage.suite.notes' || (typeof key === 'string' && key.startsWith('emeraldcore.storage.suite.notes.'))) {
                this.handleExternalNotesChange();
            } else if (key === 'emerald.drive.trash' || (typeof key === 'string' && key.startsWith('emerald.drive.flags.notes:'))) {
                // Trashed/restored from Drive (maybe another tab): reload
                // so the note leaves/returns to the lists. An actively
                // edited note is preserved as a draft by the handler.
                this.handleExternalNotesChange();
            }
        });
    }
    async handleExternalNotesChange() {
        if (this._handlingExternalNotesChange) return;
        this._handlingExternalNotesChange = true;
        const previousId = this.currentNoteId;
        const titleInput = document.getElementById('noteTitle');
        const textEditor = document.getElementById('textEditor');
        const tabIsActive = document.hasFocus();
        const editorFocused = tabIsActive && !!(textEditor && textEditor.contains(document.activeElement));
        const titleFocused = tabIsActive && document.activeElement === titleInput;
        const preserveActiveDraft = (editorFocused || titleFocused) && previousId;
        const activeDraft = preserveActiveDraft
            ? this.notes.find(note => note.id === previousId)
            : null;

        try {
            await this.loadNotesFromStorage();
            if (activeDraft) {
                const index = this.notes.findIndex(note => note.id === activeDraft.id);
                if (index >= 0) {
                    this.notes[index] = activeDraft;
                } else {
                    this.notes.unshift(activeDraft);
                }
                // The draft is back in the active list for this session;
                // don't also keep the stored copy in the trash stash
                // (saveNotesToStorage would write the id twice).
                this._trashedNotes = (this._trashedNotes || []).filter(note => note.id !== activeDraft.id);
            }

            const activeStillExists = previousId && this.notes.some(note => note.id === previousId);
            this.currentNoteId = activeStillExists ? previousId : null;
            this.renderNotesList();
            this.renderNotesCards();

            if (activeStillExists && !preserveActiveDraft) {
                this.refreshSelectedNoteView(previousId);
            } else if (!activeStillExists) {
                this.showWelcomeScreenIfNeeded();
            }
        } catch (error) {
            console.error('Error syncing notes from IndexedDB:', error);
        } finally {
            this._handlingExternalNotesChange = false;
        }
    }
    refreshSelectedNoteView(noteId) {
        const note = this.notes.find(n => n.id === noteId);
        if (!note) return;
        const noteTitle = document.getElementById('noteTitle');
        const textEditor = document.getElementById('textEditor');
        if (noteTitle) noteTitle.value = note.title;
        if (textEditor) {
            this._applySanitizedHtml(textEditor, note.content);
            textEditor.style.backgroundColor = note.color && note.color !== '#ffffff'
                ? note.color
                : 'rgba(255, 255, 255, 0.5)';
            this.updatePlaceholderState(textEditor);
        }
        this.showWelcomeScreenIfNeeded();
        this.loadDrawing();
        this.updateStatusBar();
    }
    showToast(message, duration = 3000) {
        const toast = document.getElementById('custom-toast');
        if (!toast) { console.warn(message); return; }
        const m = message.toLowerCase();
        let icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';
        if (m.includes('clipboard') || m.includes('copied') || m.includes('link copied')) icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
        else if (m.includes('reconnected')) icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
        else if (m.includes('reconnect')) icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>';
        else if (m.includes('joined shared') || m.includes('joined collab')) icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
        else if (m.includes('session closed') || m.includes('ended this session')) icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>';
        else if (m.includes('view only')) icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
        else if (m.includes('can now edit') || m.includes('permission changed')) icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>';
        else if (m.includes('failed') || m.includes('error')) icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>';
        else if (m.includes('limit') || m.includes('only have 1') || m.includes('already have') || m.includes('large') || m.includes('select an image') || m.includes('no text')) icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
        else if (m.includes('image')) icon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>';
        toast.innerHTML = `<span style="display:flex;align-items:center;gap:8px;"><span>${icon}</span><span>${this.escapeHtml(message)}</span></span>`;
        toast.classList.add('show');
        clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => toast.classList.remove('show'), duration);
    }
    initializeCollaboration() {
        // Cloudflare Worker + Durable Object backend (cloudflare/notes-collab.mjs).
        // Local: `wrangler dev --port 8788`; production: the deployed worker.
        const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
        this.collabApiUrl = isLocalHost
            ? 'http://localhost:8788'
            : 'https://emeraldnetwork-notes-collab.iceemerald.workers.dev';
        this.collabDb = true;
        this.collabUser = this.loadCollaboratorInfo();
        this.refreshCollaboratorProfile().catch(() => {});
        try {
            window.addEventListener('emerald-auth-changed', () => { this.refreshCollaboratorProfile().catch(() => {}); });
            const collabStorage = window.EmeraldIDBStorage;
            if (collabStorage && typeof collabStorage.subscribe === 'function') {
                collabStorage.subscribe((change) => {
                    if (change && change.key === 'emerald.account.profile') this.refreshCollaboratorProfile().catch(() => {});
                });
            }
        } catch (_) {}
        this._setupConnectionMonitor();
        window.addEventListener('visibilitychange', () => {
            if (document.hidden) this.leaveCollaboration();
            else if (this.collabSessionId) this.updateActiveUserPresence();
        });
        window.addEventListener('beforeunload', () => {
            if (this.collabSessionId && this.collabUser) {
                // sendBeacon cannot set headers/methods, so the worker exposes
                // a POST beacon endpoint: { note?, leaveUserId? } + ?userId=.
                const payload = {};
                if (this.collabMode && (this.collabPermission === 'edit' || this.collabIsOwner) && this.collabNoteData) {
                    payload.note = this.collabNoteData;
                }
                payload.leaveUserId = this.collabUser.id;
                try {
                    navigator.sendBeacon(
                        `${this.collabApiUrl}/api/collab/${this.collabSessionId}/beacon?userId=${encodeURIComponent(this.collabUser.id)}`,
                        new Blob([JSON.stringify(payload)], { type: 'application/json' })
                    );
                } catch (err) {
                    console.warn('Failed to flush collab note before unload', err);
                }
            }
        });
    }
    _sessionUrl(path = '') {
        return `${this.collabApiUrl}/api/collab/${this.collabSessionId}${path}`;
    }
    _getSessionByNoteId(noteId) {
        for (const s of this.collabSessions.values()) {
            if (s.noteId === noteId) return s;
        }
        return null;
    }
    _isCollabNoteId(noteId) {
        for (const s of this.collabSessions.values()) {
            if (s.noteId === noteId) return true;
        }
        return false;
    }
    _registerSession(sessionId, data) {
        const existing = this.collabSessions.get(sessionId) || {};
        this.collabSessions.set(sessionId, {
            sessionId,
            noteId: data.noteId ?? existing.noteId ?? null,
            isOwner: data.isOwner ?? existing.isOwner ?? false,
            permission: data.permission ?? existing.permission ?? 'edit',
            noteData: data.noteData ?? existing.noteData ?? null,
            activeUsers: data.activeUsers ?? existing.activeUsers ?? {},
            socket: data.socket ?? existing.socket ?? null,
            socketReconnectAttempts: data.socketReconnectAttempts ?? existing.socketReconnectAttempts ?? 0,
            lastPushedModifiedAt: existing.lastPushedModifiedAt ?? null
        });
        this._persistAllSessions();
    }
    _unregisterSession(sessionId) {
        const s = this.collabSessions.get(sessionId);
        if (s && s.socket) { try { s.socket.close(); } catch (_) {} }
        this.collabSessions.delete(sessionId);
        this._persistAllSessions();
    }
    _switchActiveSession(sessionId) {
        if (this._activeCollabSessionId && this.collabSessions.has(this._activeCollabSessionId)) {
            const old = this.collabSessions.get(this._activeCollabSessionId);
            old.noteData = this.collabNoteData;
            old.activeUsers = this._activeUsers || {};
            old.permission = this.collabPermission;
            old.lastPushedModifiedAt = this._lastPushedModifiedAt;
        }
        const sess = this.collabSessions.get(sessionId);
        if (!sess) return false;
        this._activeCollabSessionId = sessionId;
        this.collabMode = true;
        this.collabIsOwner = sess.isOwner;
        this.collabSessionId = sess.sessionId;
        this.collabNoteId = sess.noteId;
        this.collabPermission = sess.permission;
        this.collabNoteData = sess.noteData;
        this._activeUsers = sess.activeUsers || {};
        this._lastPushedModifiedAt = sess.lastPushedModifiedAt || null;
        return true;
    }
    _persistAllSessions() {
        const sessions = [];
        for (const s of this.collabSessions.values()) {
            sessions.push({ sessionId: s.sessionId, noteId: s.noteId, isOwner: s.isOwner });
        }
        try {
            if (sessions.length > 0) {
                this.setStoredValue('emeraldcore.storage.suite.notes.collab_sessions', sessions);
            } else {
                this.removeStoredValue('emeraldcore.storage.suite.notes.collab_sessions');
            }
        } catch (_) {}
    }
    _clearAllSessions() {
        for (const s of this.collabSessions.values()) {
            if (s.socket) { try { s.socket.close(); } catch (_) {} }
        }
        this.collabSessions.clear();
        this._activeCollabSessionId = null;
        this.removeStoredValue('emeraldcore.storage.suite.notes.collab_sessions');
        this.removeStoredValue('emeraldcore.storage.suite.notes.collab_owner');
        this.removeStoredValue('emeraldcore.storage.suite.notes.collab_non_owner');
    }
    _setupConnectionMonitor() {
        this._disconnected = false;
        this._reconnectTimer = null;
        this._disconnectModalEl = null;
        const onOffline = () => {
            if (this._disconnected) return;
            this._disconnected = true;
            this.showToast('Reconnecting…', 99999);
            this._reconnectTimer = setTimeout(() => {
                if (this._disconnected) this._showDisconnectModal();
            }, 15000);
        };
        const onOnline = () => {
            if (!this._disconnected) return;
            this._disconnected = false;
            clearTimeout(this._reconnectTimer);
            this._reconnectTimer = null;

            if (!this._disconnectModalEl) this.showToast('Reconnected!', 4000);
        };
        window.addEventListener('offline', onOffline);
        window.addEventListener('online', onOnline);
    }
    _showDisconnectModal() {
        if (this._disconnectModalEl) return;
        const overlay = document.createElement('div');
        overlay.id = 'disconnectModal';
        overlay.className = 'link-modal';
        overlay.innerHTML = `
            <div class="link-modal-content" style="max-width:380px;text-align:center;">
                <div class="link-modal-header">
                    <div class="link-modal-icon" style="background:#ee5a52;">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="1" y1="1" x2="23" y2="23"/>
                            <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/>
                            <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/>
                            <path d="M10.71 5.05A16 16 0 0 1 22.56 9"/>
                            <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/>
                            <path d="M8.53 16.11a6 6 0 0 1 6.95 0"/>
                            <line x1="12" y1="20" x2="12.01" y2="20"/>
                        </svg>
                    </div>
                    <h3 class="link-modal-title">Connection Lost</h3>
                </div>
                <div class="link-modal-body">
                    <p style="font-size:14px;color:#383838;text-align:center;margin:0;font-family:'DM Sans',sans-serif;line-height:1.6;">
                        Your internet connection was lost. Check your connection then reload to continue working.
                    </p>
                </div>
                <div class="link-modal-actions" style="justify-content:center;">
                    <button class="link-modal-btn link-modal-btn-create" id="disconnectReloadBtn" style="background:#a21caf;border-color:rgba(162,28,175,0.3);">Reload</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);
        requestAnimationFrame(() => overlay.classList.add('show'));
        this._disconnectModalEl = overlay;
        const reloadBtn = overlay.querySelector('#disconnectReloadBtn');
        reloadBtn.addEventListener('click', () => window.location.reload());
        reloadBtn.addEventListener('mouseover', function() { this.style.background = '#86198f'; });
        reloadBtn.addEventListener('mouseout', function() { this.style.background = '#a21caf'; });
    }
    _hideDisconnectModal() {
        if (this._disconnectModalEl) {
            this._disconnectModalEl.remove();
            this._disconnectModalEl = null;
        }
    }
    // --- Collaboration transport (Cloudflare Worker + Durable Object) ---
    // Call sites keep the old Firebase-style paths
    // (`/sharednotes/<sid>[/activeUsers/<uid>]`); these helpers translate
    // them to the worker API and attach the caller identity header the
    // worker uses to enforce owner / view-only rules.
    _collabApiPath(path = '') {
        const match = String(path).match(/^\/sharednotes\/([^/]+)(?:\/activeUsers\/([^/]+))?\/?$/);
        if (!match) return null;
        const sid = encodeURIComponent(match[1]);
        return match[2]
            ? `/api/collab/${sid}/presence/${encodeURIComponent(match[2])}`
            : `/api/collab/${sid}`;
    }
    _collabHeaders(extra = {}) {
        const headers = { ...extra };
        if (this.collabUser && this.collabUser.id) headers['X-Collab-User-Id'] = this.collabUser.id;
        return headers;
    }
    async _dbGet(path = '') {
        const apiPath = this._collabApiPath(path);
        if (!apiPath) throw new Error(`DB GET failed: bad path ${path}`);
        const res = await fetch(`${this.collabApiUrl}${apiPath}`, { headers: this._collabHeaders() });
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`DB GET failed: ${res.status}`);
        return res.json();
    }
    async _dbPut(path = '', data) {
        const apiPath = this._collabApiPath(path);
        if (!apiPath) return;
        const res = await fetch(`${this.collabApiUrl}${apiPath}`, {
            method: 'PUT',
            headers: this._collabHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(data)
        });
        if (!res.ok) console.warn(`Collab PUT failed: ${res.status} ${path}`);
    }
    async _dbPatch(path = '', data) {
        const apiPath = this._collabApiPath(path);
        if (!apiPath) return;
        const res = await fetch(`${this.collabApiUrl}${apiPath}`, {
            method: 'PATCH',
            headers: this._collabHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(data)
        });
        if (!res.ok) console.warn(`Collab PATCH failed: ${res.status} ${path}`);
    }
    async _dbDelete(path = '') {
        const apiPath = this._collabApiPath(path);
        if (!apiPath) return;
        const res = await fetch(`${this.collabApiUrl}${apiPath}`, {
            method: 'DELETE',
            headers: this._collabHeaders()
        });
        if (!res.ok) console.warn(`Collab DELETE failed: ${res.status} ${path}`);
    }
    loadCollaboratorInfo() {
        try {
            const parsed = this.getStoredValue('emeraldcore.storage.suite.notes.collaborator');
            if (parsed) {
                if (parsed && parsed.id && parsed.name && parsed.color) {
                    return parsed;
                }
            }
        } catch (error) {
            console.warn('Failed to load collaborator info', error);
        }
        const names = ['Jade', 'Nova', 'Luna', 'Kai', 'Aria', 'Echo', 'Onyx', 'Ariel', 'Zara', 'Orion'];
        const colors = ['#00b894', '#0984e3', '#6c5ce7', '#e17055', '#00cec9', '#fdcb6e', '#ff7675', '#74b9ff', '#55efc4', '#ffeaa7'];
        const _rnd = (n) => {
            const max = Math.floor(0x100000000 / n) * n;
            let x;
            do { x = crypto.getRandomValues(new Uint32Array(1))[0]; } while (x >= max);
            return x % n;
        };
        const randomName = names[_rnd(names.length)];
        const randomNumber = _rnd(90) + 10;
        const collaborator = {
            id: this.generateSecureId(16),
            name: `${randomName} ${randomNumber}`,
            color: colors[_rnd(colors.length)]
        };
        if (!collaborator.name || collaborator.name.trim() === '') {
            collaborator.name = 'User ' + _rnd(9999);
        }
        this.setStoredValue('emeraldcore.storage.suite.notes.collaborator', collaborator);
        return collaborator;
    }
    async _loadAccountProfile() {
        try {
            const storage = window.EmeraldIDBStorage;
            if (storage && typeof storage.getJSON === 'function') {
                const p = await storage.getJSON('emerald.account.profile', undefined, { noFetch: true });
                if (p && typeof p === 'object') return p;
            }
        } catch (_) {}
        return null;
    }
    _profileDisplayName(profile) {
        if (profile && typeof profile.name === 'string' && profile.name.trim()) {
            return profile.name.trim().slice(0, 60);
        }
        try {
            const storage = window.EmeraldIDBStorage;
            const session = storage && typeof storage.getJSONSync === 'function'
                ? storage.getJSONSync('emerald.auth.session') : null;
            const email = session && session.user && session.user.email ? String(session.user.email) : '';
            if (email.indexOf('@') > 0) {
                const words = email.split('@')[0].trim().replace(/[._-]+/g, ' ').trim().split(/\s+/).filter(Boolean)
                    .map(w => w.charAt(0).toUpperCase() + w.slice(1));
                const derived = words.join(' ').trim();
                if (derived) return derived.slice(0, 60);
            }
        } catch (_) {}
        return '';
    }
    _profilePhoto(profile) {
        const photo = profile && typeof profile.photo === 'string' ? profile.photo : '';
        return photo.indexOf('data:image/') === 0 && photo.length <= 200 * 1024 ? photo : '';
    }
    async _refreshIdentityFromProfile() {
        if (!this.collabUser) return false;
        const profile = await this._loadAccountProfile();
        const displayName = this._profileDisplayName(profile);
        const photo = this._profilePhoto(profile);
        let changed = false;
        if (displayName && this.collabUser.name !== displayName) { this.collabUser.name = displayName; changed = true; }
        if ((this.collabUser.photo || '') !== photo) { this.collabUser.photo = photo; changed = true; }
        if (changed) {
            try { this.setStoredValue('emeraldcore.storage.suite.notes.collaborator', this.collabUser); } catch (_) {}
        }
        return changed;
    }
    async refreshCollaboratorProfile() {
        const changed = await this._refreshIdentityFromProfile().catch(() => false);
        if (!changed) return;
        if (this.collabSessionId) this.updateActiveUserPresence();
        if (this._activeUsers && this.collabUser && this._activeUsers[this.collabUser.id]) {
            this._activeUsers[this.collabUser.id].name = this.collabUser.name;
            this._activeUsers[this.collabUser.id].photo = this.collabUser.photo || '';
            this.renderCollabBar(this._activeUsers);
            this.renderShareCollaborators(this._activeUsers);
        }
    }
    checkShareSessionFromURL() {
        const params = new URLSearchParams(window.location.search);
        const sessionId = params.get('collab');
        if (sessionId) {
            this.joinCollabSession(sessionId);

            return;
        }
        let restored = [];
        try {
            const saved = this.getStoredValue('emeraldcore.storage.suite.notes.collab_sessions');
            if (saved) restored = saved;
        } catch (_) {}
        if (restored.length === 0) {
            try {
                const legacyOwner = this.getStoredValue('emeraldcore.storage.suite.notes.collab_owner');
                if (legacyOwner) {
                    const { sessionId: sid, noteId } = legacyOwner;
                    if (sid) restored.push({ sessionId: sid, noteId, isOwner: true });
                }
            } catch (_) {}
            try {
                const legacyNO = this.getStoredValue('emeraldcore.storage.suite.notes.collab_non_owner');
                if (legacyNO) {
                    const { sessionId: sid } = legacyNO;
                    if (sid && !restored.some(r => r.sessionId === sid)) {
                        restored.push({ sessionId: sid, noteId: null, isOwner: false });
                    }
                }
            } catch (_) {}
            this.removeStoredValue('emeraldcore.storage.suite.notes.collab_owner');
            this.removeStoredValue('emeraldcore.storage.suite.notes.collab_non_owner');
        }
        if (restored.length === 0) return;
        const ownerSessions = restored.filter(r => r.isOwner);
        const nonOwnerSessions = restored.filter(r => !r.isOwner);
        for (const sess of ownerSessions) {
            const { sessionId: sid, noteId } = sess;
            if (!sid) continue;
            this._dbGet(`/sharednotes/${sid}`).then(data => {
                if (!data || data.status === 'closed' || data.ownerId !== this.collabUser.id) {
                    this.collabSessions.delete(sid);
                    this._persistAllSessions();
                    return;
                }
                const resolvedNoteId = noteId || data.noteId || null;
                const noteData = data.note || { title: 'Untitled Note', content: '', color: '#ffffff', modifiedAt: new Date().toISOString() };
                const activeUsers = data.activeUsers || {};
                const isFirstActive = !this._activeCollabSessionId;
                this._registerSession(sid, {
                    noteId: resolvedNoteId,
                    isOwner: true,
                    permission: data.permission || 'edit',
                    noteData,
                    activeUsers
                });
                if (isFirstActive) {
                    this._activeCollabSessionId = sid;
                    this.collabSessionId = sid;
                    this.collabNoteId = resolvedNoteId;
                    this.collabIsOwner = true;
                    this.collabPermission = data.permission || 'edit';
                    this.collabMode = true;
                    this.collabNoteData = noteData;
                    this._activeUsers = activeUsers;
                    this.collabNoteVisible = false;
                    this._setOwnerOnlyButtonsVisible(true);
                    if (resolvedNoteId && this.notes.some(n => n.id === resolvedNoteId)) {
                        this.renderNotesList();
                    }
                }
                this.setupSessionListener(sid);
                if (isFirstActive) this.updateActiveUserPresence();
            }).catch(() => {
                this.collabSessions.delete(sid);
                this._persistAllSessions();
            });
        }
        for (const sess of nonOwnerSessions) {
            const { sessionId: sid } = sess;
            if (!sid) continue;
            this.joinCollabSession(sid, true).catch(() => {
                this.collabSessions.delete(sid);
                this._persistAllSessions();
            });
        }
    }
    async joinCollabSession(sessionId, silent = false) {
        try {
            const data = await this._dbGet(`/sharednotes/${sessionId}`);
            if (!data) {
                if (!silent) this.showShareModal({ title: 'Invalid Session', message: 'This live collaboration link is no longer valid.' });
                return;
            }
            if (data.status === 'closed') {
                if (!silent) this.showShareModal({ title: 'Session Closed', message: 'This shared note session has ended.' });
                return;
            }
            if (!this.collabSessions.has(sessionId) && this.collabSessions.size >= 1) {
                if (!silent) this.showShareModal({ title: 'Limit Reached', message: 'You already have an active collaboration note. You can only participate in 1 at a time. Leave your current session to join another.' });
                return;
            }
            const isOwner = data.ownerId === this.collabUser.id;
            const permission = data.permission || 'edit';
            const noteData = data.note || { title: 'Untitled Note', content: '', color: '#ffffff', modifiedAt: new Date().toISOString() };
            const ownerNoteId = data.noteId || null;
            let noteId;
            if (ownerNoteId && this.notes.some(n => n.id === ownerNoteId && !n._isCollabNote)) {
                noteId = ownerNoteId;
            } else {
                noteId = '_collab_' + sessionId;
                this.notes = this.notes.filter(n => !(n._isCollabNote && n._collabSessionId === sessionId));
                this.notes.unshift({
                    id: noteId,
                    title: noteData.title || 'Shared Note',
                    content: noteData.content || '',
                    color: noteData.color || '#ffffff',
                    modifiedAt: noteData.modifiedAt || new Date().toISOString(),
                    _isCollabNote: true,
                    _collabSessionId: sessionId
                });
            }
            this._registerSession(sessionId, {
                noteId,
                isOwner,
                permission,
                noteData,
                activeUsers: data.activeUsers || {}
            });
            if (!silent) {
                this._activeCollabSessionId = sessionId;
                this.collabSessionId = sessionId;
                this.collabNoteId = noteId;
                this.collabIsOwner = isOwner;
                this.collabPermission = permission;
                this.collabMode = true;
                this.collabNoteData = noteData;
                this._activeUsers = data.activeUsers || {};
                this.collabNoteVisible = true;
                this.currentNoteId = noteId;
                this.setEditorForSession(noteData);
                if (!this.collabIsOwner) {
                    this._showLeaveButton();
                }
                this.renderNotesList();
                this.renderNotesCards();
                this.renderShareCollaborators(data.activeUsers || {});
                this.setupSessionListener(sessionId);
                this.updateActiveUserPresence();
                this.renderCollabBar(data.activeUsers || {});
                this._updateLeaveButtonVisibility();
                this.showToast(`Joined shared note as ${this.collabUser.name || 'Guest'}`);
            } else {
                this.setupSessionListener(sessionId);
                this.renderNotesList();
                this.renderNotesCards();
            }
        } catch (err) {
            console.error('Failed to join collab session', err);
            if (!silent) this.showToast('Failed to join session. Please try again.');
        }
    }
    async openShareModal() {
        await this._refreshIdentityFromProfile().catch(() => {});
        if (!this.currentNoteId && !this.collabMode) return;
        const note = this.notes.find(n => n.id === this.currentNoteId);
        const existingSess = note ? this._getSessionByNoteId(note.id) : null;
        if (existingSess && this._activeCollabSessionId !== existingSess.sessionId) {
            this._switchActiveSession(existingSess.sessionId);
            this.collabNoteVisible = true;
            this.renderCollabBar(this._activeUsers || {});
        }
        if (!existingSess && this.collabSessions.size >= 1) {
            this.showToast('You already have an active collaboration note. You can only have 1 at a time.');
            return;
        }
        if (!this.collabSessionId || !this.collabMode) {
            this.collabSessionId = this.collabSessionId || this.generateSecureId(16);
            this.collabNoteId = note ? note.id : null;
            this.collabIsOwner = true;
            this.collabMode = true;
            this.collabPermission = 'edit';
            this.collabNoteVisible = true;
            this.collabNoteData = note ? { ...note } : { title: 'Untitled Note', content: '', color: '#ffffff', modifiedAt: new Date().toISOString() };
            const safeName = (this.collabUser.name && this.collabUser.name !== 'undefined')
                ? this.collabUser.name
                : ('User ' + (this.collabUser.id || '').slice(0, 4));
            const ownerEntry = {
                id: this.collabUser.id,
                name: safeName,
                photo: this.collabUser.photo || '',
                color: this.collabUser.color || '#00b894',
                cursor: null,
                updatedAt: new Date().toISOString(),
                isOwner: true
            };
            this._activeUsers = { [this.collabUser.id]: ownerEntry };
            this._registerSession(this.collabSessionId, {
                noteId: this.collabNoteId,
                isOwner: true,
                permission: this.collabPermission,
                noteData: this.collabNoteData,
                activeUsers: this._activeUsers
            });
            this._activeCollabSessionId = this.collabSessionId;
            this._dbPut(`/sharednotes/${this.collabSessionId}`, {
                ownerId: this.collabUser.id,
                noteId: this.collabNoteId,
                permission: this.collabPermission,
                status: 'open',
                createdAt: new Date().toISOString(),
                note: this.collabNoteData,
                activeUsers: this._activeUsers
            });
            this.setupSessionListener(this.collabSessionId);
            this.renderCollabBar(this._activeUsers);
            this._setOwnerOnlyButtonsVisible(true);
        }
        const shareModal = document.getElementById('shareModal');
        const shareLink = document.getElementById('shareLink');
        const permissionSelect = document.getElementById('sharePermission');
        const permissionGroup = document.getElementById('sharePermissionGroup');
        const collaboratorsGroup = document.getElementById('shareCollaboratorsList');
        const cancelBtn = document.getElementById('shareModalCancel');
        const copyBtn = document.getElementById('shareModalCopy');
        const closeBtn = document.getElementById('shareModalClose');
        if (!shareModal || !shareLink || !permissionSelect) return;
        shareLink.value = `${window.location.origin}${window.location.pathname}?collab=${this.collabSessionId}`;
        const updatePermButtons = () => {
            permissionSelect.querySelectorAll('.perm-btn').forEach(b => {
                b.classList.toggle('active', b.dataset.perm === this.collabPermission);
            });
        };
        updatePermButtons();
        if (permissionGroup) permissionGroup.style.display = this.collabIsOwner ? '' : 'none';
        if (collaboratorsGroup) collaboratorsGroup.style.display = this.collabIsOwner ? '' : 'none';
        if (closeBtn) closeBtn.style.display = this.collabIsOwner ? 'inline-flex' : 'none';
        if (copyBtn) copyBtn.style.display = 'inline-flex';
        shareModal.classList.add('show');
        const cleanup = () => {
            shareModal.classList.remove('show');
            cancelBtn.removeEventListener('click', cleanup);
            if (copyBtn) copyBtn.removeEventListener('click', handleCopy);
            if (closeBtn) closeBtn.removeEventListener('click', handleCloseSession);
            permissionSelect.removeEventListener('click', handlePermissionClick);
        };
        const handleCopy = () => {
            shareLink.select();
            try {
                if (navigator.clipboard && window.isSecureContext) {
                    navigator.clipboard.writeText(shareLink.value);
                } else {
                    document.execCommand('copy');
                }
                this.showToast('Link copied to clipboard');
                cleanup();
            } catch (error) {
                console.warn('Copy failed', error);
            }
        };
        const handlePermissionClick = (e) => {
            const btn = e.target && e.target.closest ? e.target.closest('.perm-btn') : null;
            if (!btn) return;
            this.collabPermission = btn.dataset.perm;
            updatePermButtons();
            if (this.collabSessionId) {
                this._dbPatch(`/sharednotes/${this.collabSessionId}`, { permission: this.collabPermission });
            }
        };
        const handleCloseSession = async () => {
            if (!this.collabIsOwner || !this.collabSessionId) return;
            await this._dbPatch(`/sharednotes/${this.collabSessionId}`, { status: 'closed', closedAt: new Date().toISOString() });
            this.showToast('Session closed');
            cleanup();
            this._resetCollabState();
        };
        cancelBtn.addEventListener('click', cleanup);
        if (closeBtn) closeBtn.addEventListener('click', handleCloseSession);
        if (copyBtn) copyBtn.addEventListener('click', handleCopy);
        permissionSelect.addEventListener('click', handlePermissionClick);
    }
    showShareModal({ title = 'Live Collaboration', message = '', collaborators = [] } = {}) {
        const modal = document.getElementById('shareModal');
        const shareLink = document.getElementById('shareLink');
        const permissionGroup = document.getElementById('sharePermissionGroup');
        const collaboratorsGroup = document.getElementById('shareCollaboratorsList');
        const copyBtn = document.getElementById('shareModalCopy');
        const closeBtn = document.getElementById('shareModalClose');
        if (!modal) return;
        if (title) modal.querySelector('.link-modal-title').textContent = title;
        if (shareLink) shareLink.value = message;
        if (permissionGroup) permissionGroup.style.display = 'none';
        if (collaboratorsGroup) collaboratorsGroup.style.display = 'none';
        if (closeBtn) closeBtn.style.display = 'none';
        if (copyBtn) copyBtn.style.display = 'none';
        modal.classList.add('show');
        const cancelBtn = document.getElementById('shareModalCancel');
        if (cancelBtn) cancelBtn.onclick = () => {
            modal.classList.remove('show');
        };
    }
    async updateActiveUserPresence() {
        if (!this.collabSessionId || !this.collabUser) return;
        await this._refreshIdentityFromProfile().catch(() => {});
        const safeName = (this.collabUser.name && this.collabUser.name !== 'undefined')
            ? this.collabUser.name
            : ('User ' + (this.collabUser.id || '').slice(0, 4));
        await this._dbPatch(`/sharednotes/${this.collabSessionId}/activeUsers/${this.collabUser.id}`, {
            id: this.collabUser.id,
            name: safeName,
            photo: this.collabUser.photo || '',
            color: this.collabUser.color || '#00b894',
            cursor: null,
            updatedAt: new Date().toISOString(),
            isOwner: this.collabIsOwner
        });
    }
    setupSessionListener(sessionId) {
        const sid = sessionId || this.collabSessionId;
        if (!sid) return;
        const existingSess = this.collabSessions.get(sid);
        if (existingSess && existingSess.socket) {
            try { existingSess.socket.close(); } catch (_) {}
        }
        const isActive = () => this._activeCollabSessionId === sid;
        const getSess = () => this.collabSessions.get(sid);
        // WebSocket to the session's Durable Object. Unlike EventSource it
        // does not reconnect by itself, so onclose re-opens it below (the
        // worker sends a full `put` snapshot on every connect, which also
        // heals any updates missed while disconnected).
        const wsBase = this.collabApiUrl.replace(/^https?:\/\//, (scheme) => scheme.startsWith('https') ? 'wss://' : 'ws://');
        const ws = new WebSocket(`${wsBase}/api/collab/${encodeURIComponent(sid)}/ws`);
        this._registerSession(sid, { socket: ws });
        const applyNoteUpdate = (note) => {
            if (!note) return;
            const sess = getSess();
            if (!sess) return;
            const lastPushed = isActive() ? this._lastPushedModifiedAt : sess.lastPushedModifiedAt;
            if (lastPushed && lastPushed === note.modifiedAt) {
                sess.noteData = note;
                if (isActive()) this._collabMergeBaseContent = note.content || '';
                return;
            }
            const prevData = isActive() ? this.collabNoteData : sess.noteData;
            if (!prevData || note.modifiedAt !== prevData.modifiedAt) {
                if (isActive()) { this.collabNoteData = note; }
                sess.noteData = note;
                const virtualNote = this.notes.find(n => n._isCollabNote && n._collabSessionId === sid);
                if (virtualNote) {
                    virtualNote.title = note.title || 'Shared Note';
                    virtualNote.content = note.content || '';
                    virtualNote.color = note.color || '#ffffff';
                    virtualNote.modifiedAt = note.modifiedAt;
                    this.renderNotesList();
                }
                if (isActive() && this.collabNoteVisible) {
                    const textEditor = document.getElementById('textEditor');
                    const editorHasFocus = textEditor && document.activeElement === textEditor;
                    const msSinceLocalEdit = this._lastLocalEditAt ? (Date.now() - this._lastLocalEditAt) : Infinity;
                    const remoteContent = note.content || '';
                    const localContent = textEditor ? (this.isEditorEmpty(textEditor) ? '' : textEditor.innerHTML.trim()) : '';
                    const mergeBase = this._collabMergeBaseContent ?? prevData?.content ?? '';
                    const hasUnpushedLocalContent = localContent !== mergeBase && localContent !== remoteContent;

                    if (hasUnpushedLocalContent && this.collabPermission === 'edit') {
                        const merged = this._mergeNonOverlappingChanges(mergeBase, localContent, remoteContent);
                        if (merged.clean) {
                            const mergedNote = {
                                ...note,
                                content: merged.value,
                                title: this.collabNoteData?.title || note.title || 'Untitled Note',
                                color: this.collabNoteData?.color || note.color || '#ffffff',
                                modifiedAt: new Date().toISOString()
                            };
                            this.collabNoteData = mergedNote;
                            sess.noteData = mergedNote;
                            this._collabMergeBaseContent = mergedNote.content || '';
                            if (virtualNote) {
                                virtualNote.title = mergedNote.title || 'Shared Note';
                                virtualNote.content = mergedNote.content || '';
                                virtualNote.color = mergedNote.color || '#ffffff';
                                virtualNote.modifiedAt = mergedNote.modifiedAt;
                                this.renderNotesList();
                            }
                            this.setEditorForSession(mergedNote, false);
                            this._pushCollabNoteNow(mergedNote);
                            return;
                        }
                    }

                    if (editorHasFocus && msSinceLocalEdit < 1500) {
                        if (this._pendingRemoteNote) clearTimeout(this._pendingRemoteNoteTimer);
                        this._pendingRemoteNote = note;
                        this._pendingRemoteNoteTimer = setTimeout(() => {
                            if (this._pendingRemoteNote) {
                                this.collabNoteData = this._pendingRemoteNote;
                                sess.noteData = this._pendingRemoteNote;
                                this.setEditorForSession(this._pendingRemoteNote, false);
                                this._pendingRemoteNote = null;
                            }
                        }, 1500);
                    } else {
                        if (this._pendingRemoteNoteTimer) {
                            clearTimeout(this._pendingRemoteNoteTimer);
                            this._pendingRemoteNote = null;
                        }
                        this.setEditorForSession(note, false);
                    }
                }
            }
        };
        const applyPermissionUpdate = (perm) => {
            if (!perm) return;
            const sess = getSess();
            if (!sess) return;
            const prev = isActive() ? this.collabPermission : sess.permission;
            if (perm === prev) return;
            sess.permission = perm;
            if (isActive()) {
                this.collabPermission = perm;
                const nd = isActive() ? this.collabNoteData : sess.noteData;
                if (nd) this.setEditorForSession(nd, false);
                this.renderCollabBar(this._activeUsers || {});
                if (!this.collabIsOwner) {
                    this.showToast(perm === 'edit' ? 'Permission changed: You can now edit' : 'Permission changed: View only');
                }
            }
        };
        const applyClose = () => {
            const sess = getSess();
            if (!sess) return;
            if (sess.isOwner) return;
            if (isActive()) {
                const msg = 'The owner has ended this session.';
                this._resetCollabState();
                this.showToast(msg, 5000);
            } else {
                const virtualNote = this.notes.find(n => n._isCollabNote && n._collabSessionId === sid);
                if (virtualNote) {
                    this.notes = this.notes.filter(n => !(n._isCollabNote && n._collabSessionId === sid));
                    this.renderNotesList();
                }
                this._unregisterSession(sid);
            }
        };
        const applyActiveUsers = (activeUsers) => {
            const sess = getSess();
            if (!sess) return;
            sess.activeUsers = activeUsers;
            if (isActive()) {
                this._activeUsers = activeUsers;
                this.renderShareCollaborators(activeUsers);
                this.renderCollabBar(activeUsers);
            }
        };
        const handleMessage = (msg) => {
            if (!msg || typeof msg !== 'object') return;
            if (msg.type === 'put') {
                const data = msg.data;
                if (!data) return;
                const users = data.activeUsers || {};
                applyActiveUsers(users);
                if (data.status === 'closed') { applyClose(); return; }
                applyNoteUpdate(data.note);
            } else if (msg.type === 'patch') {
                const path = msg.path || '/';
                const data = msg.data;
                if ((path === '/' || path === '') && !data) return;
                if (path === '/' || path === '') {
                    if (data.note) applyNoteUpdate(data.note);
                    if (data.permission) applyPermissionUpdate(data.permission);
                    if (data.activeUsers !== undefined) applyActiveUsers(data.activeUsers || {});
                    if (data.status === 'closed') applyClose();
                } else if (path === '/note') {
                    applyNoteUpdate(data);
                } else if (path === '/permission') {
                    applyPermissionUpdate(data);
                } else if (path === '/status') {
                    if (data === 'closed') applyClose();
                } else if (path.startsWith('/activeUsers')) {
                    const sess = getSess();
                    if (!sess) return;
                    const parts = path.split('/').filter(Boolean);
                    const users = isActive() ? (this._activeUsers || {}) : (sess.activeUsers || {});
                    if (parts.length === 1) {
                        applyActiveUsers(data || {});
                    } else if (parts.length >= 2) {
                        const uid = parts[1];
                        const updated = { ...users };
                        if (data === null) { delete updated[uid]; } else { updated[uid] = { ...(updated[uid] || {}), ...data }; }
                        applyActiveUsers(updated);
                    }
                }
            }
        };
        ws.onopen = () => {
            const sess = getSess();
            if (sess) sess.socketReconnectAttempts = 0;
        };
        ws.onmessage = (event) => {
            try { handleMessage(JSON.parse(event.data)); } catch (e) { console.warn('Collab message parse error', e); }
        };
        ws.onclose = () => {
            const sess = getSess();
            // Intentional close (session unregistered or socket replaced):
            // the stored socket no longer refers to this one, so stay closed.
            if (!sess || sess.socket !== ws) return;
            const attempts = (sess.socketReconnectAttempts || 0) + 1;
            sess.socketReconnectAttempts = attempts;
            const delay = Math.min(1000 * 2 ** (attempts - 1), 15000);
            console.warn(`Collab socket closed for session ${sid}, reconnecting in ${delay}ms`);
            setTimeout(() => {
                const current = this.collabSessions.get(sid);
                if (current && current.socket === ws) this.setupSessionListener(sid);
            }, delay);
        };
        ws.onerror = () => { console.warn(`Collab socket error for session ${sid}`); };
    }
    _safeUserName(user) {
        return (user.name && user.name !== 'undefined' && user.name.trim())
            ? user.name
            : ('User ' + (user.id || '???').slice(0, 4));
    }
    _renderCollabCursors() {
        const cursors = document.getElementById('collabCursors');
        if (!cursors) return;
        if (!this.collabNoteVisible) {
            cursors.innerHTML = '';
            return;
        }
        const editor = document.getElementById('textEditor');
        if (!editor) return;
        if (!this._labelTimers) this._labelTimers = new Map();
        const cursorsRect = cursors.getBoundingClientRect();
        const users = Object.values(this._activeUsers || {});
        const activeIds = new Set();
        users.forEach(user => {
            if (user.id === this.collabUser.id || !user.cursor) return;
            let rect = null;
            if (user.cursor.charOffset !== undefined) {
                try {
                    const range = this._getRangeFromTextOffset(editor, user.cursor.charOffset);
                    rect = range.getBoundingClientRect();
                } catch (e) {}
            } else if (user.cursor.top !== undefined) {
                const editorRect = editor.getBoundingClientRect();
                rect = {
                    top: user.cursor.top - editor.scrollTop + editorRect.top,
                    left: user.cursor.left - editor.scrollLeft + editorRect.left,
                    height: user.cursor.height || 18
                };
            }
            if (!rect || (rect.width === 0 && rect.height === 0 && rect.top === 0)) return;
            const visualTop = rect.top - cursorsRect.top;
            const visualLeft = rect.left - cursorsRect.left;
            const height = rect.height || 18;
            activeIds.add(user.id);
            let cursorEl = cursors.querySelector(`[data-user-id="${user.id}"]`);
            if (cursorEl) {
                cursorEl.style.top = `${visualTop}px`;
                cursorEl.style.left = `${visualLeft}px`;
                cursorEl.style.height = `${height}px`;
            } else {
                cursorEl = document.createElement('div');
                cursorEl.className = 'collab-cursor';
                cursorEl.dataset.userId = user.id;
                cursorEl.style.cssText = `top:${visualTop}px;left:${visualLeft}px;height:${height}px;--cursor-color:${user.color || '#005fa3'}`;
                const label = document.createElement('div');
                label.className = 'collab-cursor-label';
                label.textContent = this._safeUserName(user);
                label.style.background = user.color || '#005fa3';
                cursorEl.appendChild(label);
                cursors.appendChild(cursorEl);
                cursorEl.addEventListener('mouseenter', () => {
                    if (this._labelTimers.has(user.id)) {
                        clearTimeout(this._labelTimers.get(user.id));
                        this._labelTimers.delete(user.id);
                    }
                    label.classList.add('label-visible');
                });
                cursorEl.addEventListener('mouseleave', () => {
                    const t = setTimeout(() => {
                        label.classList.remove('label-visible');
                        this._labelTimers.delete(user.id);
                    }, 5000);
                    this._labelTimers.set(user.id, t);
                });
            }
        });
        cursors.querySelectorAll('.collab-cursor').forEach(el => {
            if (!activeIds.has(el.dataset.userId)) el.remove();
        });
    }
    _setupCollabCursorScrollSync() {
        if (this._collabCursorScrollBound) return;
        const editor = document.getElementById('textEditor');
        if (!editor) return;
        this._collabCursorScrollBound = () => this._renderCollabCursors();
        editor.addEventListener('scroll', this._collabCursorScrollBound, { passive: true });
    }
    renderShareCollaborators(activeUsers) {
        const users = Object.values(activeUsers || {});
        const container = document.getElementById('shareCollaborators');
        if (container) {
            container.innerHTML = '';
            users.forEach(user => {
                const badge = document.createElement('span');
                const badgePhoto = (typeof user.photo === 'string' && user.photo.indexOf('data:image/') === 0 && user.photo.length <= 250000)
                    ? user.photo.replace(/"/g, '') : '';
                if (badgePhoto) {
                    const badgeImg = document.createElement('img');
                    badgeImg.src = badgePhoto;
                    badgeImg.alt = '';
                    badgeImg.className = 'collab-badge-img';
                    badge.appendChild(badgeImg);
                }
                badge.appendChild(document.createTextNode(this._safeUserName(user) + (user.isOwner ? ' (Owner)' : '')));
                badge.style.cssText = 'display:inline-flex;align-items:center;gap:6px;background:' + (user.color || '#00b894') + ';color:#fff;padding:6px 10px;border-radius:999px;font-size:13px;';
                container.appendChild(badge);
            });
        }
        this._setupCollabCursorScrollSync();
        this._renderCollabCursors();
        this.renderCollabBar(activeUsers);
    }
    renderCollabBar(activeUsers) {
        const old = document.getElementById('collabPresenceBar');
        if (old) old.remove();
        const navAvatars = document.getElementById('collabNavAvatars');
        const statbarPerm = document.getElementById('statbar-perm');
        const statbarSepPerm = document.getElementById('statbar-sep-perm');
        const editorArea = document.querySelector('.editor-area');
        if (!editorArea || !this.collabMode || !this.collabNoteVisible) {
            if (navAvatars) navAvatars.innerHTML = '';
            if (statbarPerm) { statbarPerm.innerHTML = ''; statbarPerm.style.display = 'none'; }
            if (statbarSepPerm) statbarSepPerm.style.display = 'none';
            return;
        }
        const users = Object.values(activeUsers || {});
        const MAX_VISIBLE = 4;
        const visibleUsers = users.slice(0, MAX_VISIBLE);
        const overflowCount = users.length - MAX_VISIBLE;
        let avatarsHtml = visibleUsers.map(user => {
            const displayName = this._safeUserName(user);
            const initial = displayName[0].toUpperCase();
            const isMe = user.id === this.collabUser.id;
            const photo = (typeof user.photo === 'string' && user.photo.indexOf('data:image/') === 0 && user.photo.length <= 250000)
                ? user.photo.replace(/"/g, '') : '';
            const avatarInner = photo
                ? `<img class="collab-avatar-img" src="${photo}" alt="">`
                : initial;
            return `<div class="collab-avatar${isMe ? ' collab-avatar-me' : ''}" style="background:${user.color || '#00b894'}" title="${this.escapeHtml(displayName).replace(/"/g, '&quot;')}${isMe ? ' (You)' : ''}${user.isOwner ? ' · Owner' : ''}">
                ${avatarInner}
                ${user.isOwner ? `<span class="collab-avatar-crown" title="Session Owner"><svg width="13" height="10" viewBox="0 0 13 10" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M1 8.5L2.5 3.5L5.5 6.5L6.5 1L7.5 6.5L10.5 3.5L12 8.5H1Z" stroke="#FFD700" stroke-width="1.4" stroke-linejoin="round" fill="rgba(255,215,0,0.15)"/></svg></span>` : ''}
            </div>`;
        }).join('');
        if (overflowCount > 0) {
            avatarsHtml += `<div class="collab-avatar collab-avatar-overflow" title="${overflowCount} more collaborator${overflowCount > 1 ? 's' : ''}">+${overflowCount}</div>`;
        }
        if (navAvatars) navAvatars.innerHTML = avatarsHtml;
        const permText = this.collabIsOwner
            ? 'Owner'
            : this.collabPermission === 'edit'
                ? 'Can Edit'
                : 'Can View';
        const permClass = this.collabIsOwner
            ? 'collab-perm-owner'
            : this.collabPermission === 'edit'
                ? 'collab-perm-edit'
                : 'collab-perm-view';
        if (statbarPerm) {
            statbarPerm.innerHTML = `<span class="collab-perm-badge ${permClass}">${permText}</span>`;
            statbarPerm.style.display = '';
        }
        if (statbarSepPerm) statbarSepPerm.style.display = '';
    }
    _setOwnerOnlyButtonsVisible(visible) {
        ['exportNoteBtn', 'deleteNoteBtn', 'noteColorDropdown'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.style.display = visible ? '' : 'none';
        });

        this.updateRibbonAvailability();
        this._updateLeaveButtonVisibility();
    }
    _hideLeaveButton() {
        const leaveBtn = document.getElementById('leaveCollabBtn');
        if (!leaveBtn) return;
        leaveBtn.classList.remove('visible');
        leaveBtn.style.display = 'none';
    }
    _showLeaveButton() {
        const leaveBtn = document.getElementById('leaveCollabBtn');
        if (!leaveBtn) return;
        leaveBtn.classList.add('visible');
        leaveBtn.style.display = 'inline-flex';
    }
    _updateLeaveButtonVisibility() {
        const leaveBtn = document.getElementById('leaveCollabBtn');
        if (!leaveBtn) return;
        if (!this.collabMode || this.collabIsOwner || !this.collabNoteVisible) {
            leaveBtn.style.display = 'none';
            return;
        }
        const currentSession = this._activeCollabSessionId ? this.collabSessions.get(this._activeCollabSessionId) : null;
        const note = this.notes.find(n => n.id === this.currentNoteId);
        const isSessionNote = currentSession && this.currentNoteId && currentSession.noteId === this.currentNoteId;
        const isVirtualSharedNote = note && note._isCollabNote && note._collabSessionId === currentSession?.sessionId;
        if (currentSession && !currentSession.isOwner && (isSessionNote || isVirtualSharedNote)) {
            leaveBtn.style.display = 'inline-flex';
        } else {
            leaveBtn.style.display = 'none';
        }
    }
    setEditorForSession(noteData, focus = true) {
        const titleInput = document.getElementById('noteTitle');
        const textEditor = document.getElementById('textEditor');
        const isViewOnly = !this.collabIsOwner && this.collabPermission === 'view';
        const isNonOwner = !this.collabIsOwner;

        this.isViewOnly = isViewOnly;
        this.collabNoteVisible = true;
        if (titleInput) {
            titleInput.value = noteData.title || 'Untitled Note';
            titleInput.disabled = isViewOnly;
        }

        this.updateRibbonAvailability();
        if (textEditor) {
            const editorHasFocus = document.activeElement === textEditor;
            let savedOffset = null;
            let oldText = null;
            if (editorHasFocus) {
                const sel = window.getSelection();
                if (sel && sel.rangeCount > 0) {
                    const range = sel.getRangeAt(0);
                    if (textEditor.contains(range.startContainer)) {
                        savedOffset = this._getCharOffset(textEditor, range.startContainer, range.startOffset);
                        oldText = textEditor.textContent;
                    }
                }
            }
            this._applySanitizedHtml(textEditor, noteData.content || '');
            this._collabMergeBaseContent = noteData.content || '';
            textEditor.contentEditable = this.collabIsOwner || this.collabPermission === 'edit';
            if (noteData.color && noteData.color !== '#ffffff') {
                textEditor.style.backgroundColor = noteData.color;
            } else {
                textEditor.style.backgroundColor = 'rgba(255, 255, 255, 0.5)';
            }
            if (editorHasFocus && savedOffset !== null && oldText !== null) {
                const newText = textEditor.textContent;
                let adjustedOffset = savedOffset;
                if (oldText !== newText) {
                    const change = this._findTextChangeRange(oldText, newText);
                    if (change.start <= savedOffset) {
                        adjustedOffset = savedOffset + (change.newAdded - change.oldRemoved);
                    }
                }
                adjustedOffset = Math.max(0, Math.min(adjustedOffset, newText.length));
                this._restoreCharOffset(textEditor, adjustedOffset);
            }
        }
        document.body.classList.toggle('collab-view-only', isViewOnly);
        document.body.classList.toggle('collab-non-owner', isNonOwner);
        if (isNonOwner) {
            this._setOwnerOnlyButtonsVisible(false);
            this._showLeaveButton();
        } else {
            this._setOwnerOnlyButtonsVisible(true);
            this._hideLeaveButton();
        }
        const welcomeScreen = document.getElementById('welcomeScreen');
        if (welcomeScreen) welcomeScreen.classList.add('hidden');
        const editorHeader = document.querySelector('.editor-header');
        if (editorHeader) editorHeader.style.display = 'flex';
        const editorContent = document.querySelector('.editor-content');
        if (editorContent) editorContent.style.display = 'flex';
        const editorStatusbar = document.getElementById('editorStatusbar');
        if (editorStatusbar) editorStatusbar.style.display = '';
        document.body.classList.remove('no-active-note');
        if (focus && textEditor && (this.collabIsOwner || this.collabPermission === 'edit')) {
            textEditor.focus();
        }

        this.updateOwnedLinkBar(noteData);
    }
    updateCollabNoteTitle(title) {
        if (!this.collabMode || !this.collabNoteVisible) return;
        this.collabNoteData = this.collabNoteData || {};
        this.collabNoteData.title = title.slice(0, 40) || 'Untitled Note';
        this.collabNoteData.modifiedAt = new Date().toISOString();
        if (this.currentNoteId) {
            const note = this.notes.find(n => n.id === this.currentNoteId);
            if (note) {
                note.title = this.collabNoteData.title;
                note.modifiedAt = this.collabNoteData.modifiedAt;
                this.renderNotesList();
                if (!note._isCollabNote) {
                    this.renderNotesCards();
                    this.debouncedSave();
                }
            }
        }
        this._debouncedCollabPush();
    }
    _getCharOffset(root, node, offset) {
        let charCount = 0;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
        while (walker.nextNode()) {
            const n = walker.currentNode;
            if (n === node) return charCount + offset;
            charCount += n.textContent.length;
        }
        return charCount;
    }
    _findTextChangeRange(oldText, newText) {
        const oldLen = oldText.length;
        const newLen = newText.length;
        let start = 0;
        while (start < oldLen && start < newLen && oldText[start] === newText[start]) start++;
        let oldEnd = oldLen - 1;
        let newEnd = newLen - 1;
        while (oldEnd >= start && newEnd >= start && oldText[oldEnd] === newText[newEnd]) {
            oldEnd--;
            newEnd--;
        }
        return {
            start,
            oldRemoved: Math.max(0, oldEnd - start + 1),
            newAdded: Math.max(0, newEnd - start + 1)
        };
    }
    _getSingleChange(base, changed) {
        if (base === changed) {
            return { start: 0, end: 0, text: '', changed: false };
        }
        let start = 0;
        while (start < base.length && start < changed.length && base[start] === changed[start]) start++;

        let baseEnd = base.length;
        let changedEnd = changed.length;
        while (
            baseEnd > start &&
            changedEnd > start &&
            base[baseEnd - 1] === changed[changedEnd - 1]
        ) {
            baseEnd--;
            changedEnd--;
        }

        return {
            start,
            end: baseEnd,
            text: changed.slice(start, changedEnd),
            changed: true
        };
    }
    _mergeNonOverlappingChanges(base, local, remote) {
        if (local === remote) return { clean: true, value: local };
        if (base === local) return { clean: true, value: remote };
        if (base === remote) return { clean: true, value: local };

        const localChange = this._getSingleChange(base, local);
        const remoteChange = this._getSingleChange(base, remote);
        if (!localChange.changed) return { clean: true, value: remote };
        if (!remoteChange.changed) return { clean: true, value: local };

        const overlaps = localChange.start < remoteChange.end && remoteChange.start < localChange.end;
        if (overlaps) return { clean: false, value: local };

        const changes = [localChange, remoteChange].sort((a, b) => b.start - a.start);
        let merged = base;
        changes.forEach(change => {
            merged = merged.slice(0, change.start) + change.text + merged.slice(change.end);
        });
        return { clean: true, value: merged };
    }
    _restoreCharOffset(root, targetOffset) {
        if (targetOffset == null || targetOffset < 0) return;
        let remaining = targetOffset;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
        while (walker.nextNode()) {
            const n = walker.currentNode;
            if (remaining <= n.textContent.length) {
                try {
                    const range = document.createRange();
                    const sel = window.getSelection();
                    range.setStart(n, remaining);
                    range.collapse(true);
                    sel.removeAllRanges();
                    sel.addRange(range);
                } catch (_) {}
                return;
            }
            remaining -= n.textContent.length;
        }
        try {
            const range = document.createRange();
            const sel = window.getSelection();
            range.selectNodeContents(root);
            range.collapse(false);
            sel.removeAllRanges();
            sel.addRange(range);
        } catch (_) {}
    }
    updateCollabNoteContent() {
        if (!this.collabMode || !this.collabNoteVisible) return;
        if (this.collabNoteId && this.currentNoteId && this.currentNoteId !== this.collabNoteId) return;
        const textEditor = document.getElementById('textEditor');
        if (!textEditor) return;
        this._lastLocalEditAt = Date.now();
        const content = textEditor.innerHTML.trim();
        this.collabNoteData = this.collabNoteData || {};
        this.collabNoteData.content = this.isEditorEmpty(textEditor) ? '' : content;
        this.collabNoteData.modifiedAt = new Date().toISOString();
        if (this.currentNoteId) {
            const note = this.notes.find(n => n.id === this.currentNoteId);
            if (note) {
                note.content = this.collabNoteData.content;
                note.modifiedAt = this.collabNoteData.modifiedAt;
                this.renderNotesList();
                if (!note._isCollabNote) {
                    this.renderNotesCards();
                    this.debouncedSave();
                }
            }
        }
        this._debouncedCollabPush();
    }
    _debouncedCollabPush() {
        if (this._collabPushTimer) clearTimeout(this._collabPushTimer);
        this._collabPushTimer = setTimeout(() => {
            if (this.collabSessionId && (this.collabPermission === 'edit' || this.collabIsOwner) && this.collabNoteData) {
                this._pushCollabNoteNow(this.collabNoteData);
            }
        }, 400);
    }
    _pushCollabNoteNow(noteData = this.collabNoteData) {
        if (!this.collabSessionId || (this.collabPermission !== 'edit' && !this.collabIsOwner) || !noteData) return;
        this._lastPushedModifiedAt = noteData.modifiedAt;
        this._dbPatch(`/sharednotes/${this.collabSessionId}`, { note: noteData });
    }
    _getTextOffset(editor, node, offset) {
        let count = 0;
        const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT, null);
        let current;
        while ((current = walker.nextNode())) {
            if (current === node) return count + offset;
            count += current.textContent.length;
        }
        return count;
    }
    _getRangeFromTextOffset(editor, charOffset) {
        const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT, null);
        let count = 0;
        let current;
        while ((current = walker.nextNode())) {
            const len = current.textContent.length;
            if (count + len >= charOffset) {
                const range = document.createRange();
                const pos = Math.min(charOffset - count, len);
                range.setStart(current, pos);
                range.setEnd(current, pos);
                return range;
            }
            count += len;
        }
        const range = document.createRange();
        range.selectNodeContents(editor);
        range.collapse(false);
        return range;
    }
    handleSelectionChange() {
        if (!this.collabMode || !this.collabSessionId || !this.collabUser) return;
        if (!this.collabNoteVisible) return;
        const editor = document.getElementById('textEditor');
        const selection = window.getSelection();
        if (!selection || selection.rangeCount === 0 || !editor.contains(selection.focusNode)) return;
        const charOffset = this._getTextOffset(editor, selection.focusNode, selection.focusOffset);
        const position = { charOffset };
        if (this._cursorDebounce) clearTimeout(this._cursorDebounce);
        this._cursorDebounce = setTimeout(() => {
            this._dbPatch(`/sharednotes/${this.collabSessionId}/activeUsers/${this.collabUser.id}`, { cursor: position, updatedAt: new Date().toISOString() });
        }, 200);
    }
    leaveCollaboration() {
        if (!this.collabUser) return;
        for (const sess of this.collabSessions.values()) {
            const sid = sess.sessionId;
            if (!sid) continue;
            if (!sess.isOwner) {
                this._dbPatch(`/sharednotes/${sid}/activeUsers/${this.collabUser.id}`, {
                    id: this.collabUser.id,
                    name: this.collabUser.name,
                    photo: this.collabUser.photo || '',
                    color: this.collabUser.color,
                    cursor: null,
                    updatedAt: new Date().toISOString(),
                    isOwner: false,
                    reconnectTimeout: new Date(Date.now() + 30000).toISOString()
                }).catch(() => {});
                setTimeout(() => {
                    this._dbDelete(`/sharednotes/${sid}/activeUsers/${this.collabUser.id}`).catch(() => {});
                }, 30000);
            } else {
                this._dbDelete(`/sharednotes/${sid}/activeUsers/${this.collabUser.id}`).catch(() => {});
            }
        }
    }
    leaveCollabNote() {
        if (this.collabIsOwner) return;
        this.removeStoredValue('emeraldcore.storage.suite.notes.collab_non_owner');
        if (this.collabSessionId) {
            this._unregisterSession(this.collabSessionId);
        }
        if (this.collabSessionId && this.collabUser) {
            this._dbDelete(`/sharednotes/${this.collabSessionId}/activeUsers/${this.collabUser.id}`).catch(() => {});
        }
        this._activeCollabSessionId = null;
        this.collabMode = false;
        this.collabIsOwner = false;
        this.collabSessionId = null;
        this.collabNoteId = null;
        this.collabPermission = 'edit';
        this.collabNoteData = null;
        this.collabNoteVisible = false;
        this.isViewOnly = false;
        this._activeUsers = {};
        this.notes = this.notes.filter(n => !n._isCollabNote);
        if (this.currentNoteId && !this.notes.some(n => n.id === this.currentNoteId)) {
            this.currentNoteId = null;
        }
        const navAvatars = document.getElementById('collabNavAvatars');
        if (navAvatars) navAvatars.innerHTML = '';
        const statbarPerm = document.getElementById('statbar-perm');
        if (statbarPerm) { statbarPerm.innerHTML = ''; statbarPerm.style.display = 'none'; }
        const statbarSepPerm = document.getElementById('statbar-sep-perm');
        if (statbarSepPerm) statbarSepPerm.style.display = 'none';
        document.body.classList.remove('collab-view-only', 'collab-non-owner');
        const cursors = document.getElementById('collabCursors');
        if (cursors) cursors.innerHTML = '';
        this._setOwnerOnlyButtonsVisible(true);
        this._hideLeaveButton();
        const textEditor = document.getElementById('textEditor');
        if (textEditor) textEditor.contentEditable = 'true';
        const titleInput = document.getElementById('noteTitle');
        if (titleInput) titleInput.disabled = false;
        this.renderNotesList();
        this.renderNotesCards();
        this.showWelcomeScreenIfNeeded();
    }
    _resetCollabState() {
        if (this.collabSessionId && this.collabUser) {
            this._dbDelete(`/sharednotes/${this.collabSessionId}/activeUsers/${this.collabUser.id}`).catch(() => {});
        }
        this.collabMode = false;
        this.collabIsOwner = false;
        this.collabSessionId = null;
        this.collabNoteId = null;
        this.collabPermission = 'edit';
        this.collabNoteData = null;
        this.collabNoteVisible = false;
        this.isViewOnly = false;
        this._activeUsers = {};
        this._lastPushedModifiedAt = null;
        this.notes = this.notes.filter(n => !n._isCollabNote);
        if (this.currentNoteId && !this.notes.some(n => n.id === this.currentNoteId)) {
            this.currentNoteId = null;
        }
        const bar = document.getElementById('collabPresenceBar');
        if (bar) bar.remove();
        const navAvatars = document.getElementById('collabNavAvatars');
        if (navAvatars) navAvatars.innerHTML = '';
        const statbarPerm = document.getElementById('statbar-perm');
        if (statbarPerm) { statbarPerm.innerHTML = ''; statbarPerm.style.display = 'none'; }
        const statbarSepPerm = document.getElementById('statbar-sep-perm');
        if (statbarSepPerm) statbarSepPerm.style.display = 'none';
        document.body.classList.remove('collab-view-only', 'collab-non-owner');
        const cursors = document.getElementById('collabCursors');
        if (cursors) cursors.innerHTML = '';
        this._hideLeaveButton();
        this.removeStoredValue('emeraldcore.storage.suite.notes.collab_owner');
        this.removeStoredValue('emeraldcore.storage.suite.notes.collab_non_owner');
        this.removeStoredValue('emeraldcore.storage.suite.notes.collab_sessions');
        for (const s of this.collabSessions.values()) {
            if (s.socket) { try { s.socket.close(); } catch (_) {} }
        }
        this.collabSessions.clear();
        this._activeCollabSessionId = null;
        this._setOwnerOnlyButtonsVisible(true);
        const textEditor = document.getElementById('textEditor');
        if (textEditor) textEditor.contentEditable = 'true';
        const titleInput = document.getElementById('noteTitle');
        if (titleInput) titleInput.disabled = false;
        this.renderNotesList();
        this.renderNotesCards();
        this.showWelcomeScreenIfNeeded();
    }
    showSaveIndicator(status) {
        const indicator = document.getElementById('saveIndicator');
        if (!indicator) {
            console.warn('Expected DOM element not found: saveIndicator');
            return;
        }
        const text = indicator.querySelector('.save-text');
        indicator.className = 'save-indicator';
        switch (status) {
            case 'saving':
                indicator.classList.add('saving');
                text.textContent = 'Saving...';
                break;
            case 'saved':
                text.textContent = 'All changes saved';
                break;
            case 'error':
                text.textContent = 'Error saving';
                break;
        }
    }
    debouncedSave() {
        this.showSaveIndicator('saving');
        if (this.saveTimeout) clearTimeout(this.saveTimeout);
        this.saveTimeout = setTimeout(() => this.saveNotesToStorage(), 1000);
    }
    setupEventListeners() {
        const newNoteBtn = document.getElementById('newNoteBtn');
        const welcomeNewNoteBtn = document.getElementById('welcomeNewNoteBtn');
        if (newNoteBtn) newNoteBtn.addEventListener('click', () => this.createNewNote());
        if (welcomeNewNoteBtn) welcomeNewNoteBtn.addEventListener('click', () => this.createNewNote());
        const deleteNoteBtn = document.getElementById('deleteNoteBtn');
        if (deleteNoteBtn) deleteNoteBtn.addEventListener('click', () => this.deleteCurrentNote());
        const leaveCollabBtn = document.getElementById('leaveCollabBtn');
        if (leaveCollabBtn) leaveCollabBtn.addEventListener('click', () => this.leaveCollabNote());
        const exportNoteBtn = document.getElementById('exportNoteBtn');
        if (exportNoteBtn) exportNoteBtn.addEventListener('click', () => this.exportNoteAsLink());
        const shareNoteBtn = document.getElementById('shareNoteBtn');
        if (shareNoteBtn) shareNoteBtn.addEventListener('click', () => this.openShareModal());
        const noteTitle = document.getElementById('noteTitle');
        if (noteTitle) {
            noteTitle.addEventListener('input', (e) => {
                if (this.collabMode && this.collabNoteVisible) {
                    this.updateCollabNoteTitle(e.target.value);
                } else if (this.currentNoteId && !this.collabNoteVisible) {
                    this.updateNoteTitle(e.target.value);
                }
            });
        }
        const textEditor = document.getElementById('textEditor');
        if (textEditor) {
            textEditor.addEventListener('input', () => {
                this.updatePlaceholderState(textEditor);
                if (this.collabMode && this.collabNoteVisible) {
                    this.updateCollabNoteContent();
                } else if (this.currentNoteId && !this.collabNoteVisible) {
                    this.updateNoteContent();
                }
                this.updateRibbonAvailability();
            });
        }
        document.addEventListener('selectionchange', () => {
            this.handleSelectionChange();
            this.updateRibbonAvailability();
        });
        document.addEventListener('keydown', (e) => this.handleKeyboardShortcuts(e));
        document.querySelectorAll('.ribbon-btn, .ribbon-tab').forEach(el => {
            el.addEventListener('mousedown', (e) => e.preventDefault());
        });
        document.querySelectorAll('.ms-dropdown-item, .color-swatch').forEach(el => {
            el.addEventListener('mousedown', (e) => e.preventDefault());
        });
        this.setupMSDropdowns();
        this.setupCustomContextMenu();
        this.setupEditorPlaceholder();
        this.setupSidebarToggle();
        this.setupViewMode();
        this.setupTitleAutogrow();
        this.setupTableToolbar();
    }
    setupMobileUI() {
        if (!document.getElementById('sidebarBackdrop')) {
            const backdrop = document.createElement('div');
            backdrop.id = 'sidebarBackdrop';
            backdrop.className = 'sidebar-backdrop';
            backdrop.addEventListener('click', () => this.closeMobileSidebar());
            document.querySelector('.notes-app').appendChild(backdrop);
        }
        if (!document.getElementById('swipeHint')) {
            const hint = document.createElement('div');
            hint.id = 'swipeHint';
            hint.className = 'swipe-hint';
            hint.addEventListener('click', () => this.openMobileSidebar());
            document.querySelector('.notes-app').appendChild(hint);
        }
    }
    openMobileSidebar() {
        if (!this.isMobile()) return;
        const sidebar = document.querySelector('.sidebar');
        const backdrop = document.getElementById('sidebarBackdrop');
        sidebar.classList.add('mobile-open');
        backdrop.classList.add('visible');
        this.sidebarOpen = true;
    }
    closeMobileSidebar() {
        const sidebar = document.querySelector('.sidebar');
        const backdrop = document.getElementById('sidebarBackdrop');
        sidebar.classList.remove('mobile-open');
        backdrop.classList.remove('visible');
        this.sidebarOpen = false;
    }
    setupSwipeGesture() {
        const app = document.querySelector('.notes-app');
        const LEFT_EDGE_ZONE = 40;
        app.addEventListener('touchstart', (e) => {
            if (!this.isMobile()) return;
            const touch = e.touches[0];
            this.touchStartX = touch.clientX;
            this.touchStartY = touch.clientY;
            this.touchStartTime = Date.now();
            this.isSwiping = false;
        }, { passive: true });
        app.addEventListener('touchmove', (e) => {
            if (!this.isMobile()) return;
            const touch = e.touches[0];
            const dx = touch.clientX - this.touchStartX;
            const dy = touch.clientY - this.touchStartY;
            if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) {
                this.isSwiping = true;
            }
            if (!this.isSwiping) return;
            const canOpen = this.touchStartX <= LEFT_EDGE_ZONE;
            const sidebar = document.querySelector('.sidebar');
            const sidebarWidth = sidebar.offsetWidth;
            if (this.sidebarOpen && dx < 0) {
                const clampedDx = Math.max(dx, -sidebarWidth);
                sidebar.style.transform = `translateX(${clampedDx}px)`;
                sidebar.style.transition = 'none';
            } else if (!this.sidebarOpen && dx > 0 && canOpen) {
                const clampedDx = Math.min(dx - sidebarWidth, 0);
                sidebar.style.transform = `translateX(${clampedDx}px)`;
                sidebar.style.transition = 'none';
            }
        }, { passive: true });
        app.addEventListener('touchend', (e) => {
            if (!this.isMobile()) return;
            const touch = e.changedTouches[0];
            const dx = touch.clientX - this.touchStartX;
            const dy = touch.clientY - this.touchStartY;
            const dt = Date.now() - this.touchStartTime;
            const sidebar = document.querySelector('.sidebar');
            sidebar.style.transition = '';
            sidebar.style.transform = '';
            const THRESHOLD = 50;
            const MAX_VERTICAL = 80;
            const MAX_TIME = 600;
            const isHorizontalSwipe =
                Math.abs(dx) > THRESHOLD &&
                Math.abs(dy) < MAX_VERTICAL &&
                dt < MAX_TIME;
            if (!isHorizontalSwipe) return;
            const startedAtEdge = this.touchStartX <= LEFT_EDGE_ZONE;
            if (dx > 0 && !this.sidebarOpen && startedAtEdge) {
                this.openMobileSidebar();
            } else if (dx < 0 && this.sidebarOpen) {
                this.closeMobileSidebar();
            }
        }, { passive: true });
    }
    setupMobileRibbon() {
        this.buildMobileRibbon();
        window.addEventListener('resize', () => {
            this.buildMobileRibbon();
        });
    }
    getDropdownMenuHtmlForClone(id) {
        const source = document.getElementById(id);
        const menu = source ? (source.querySelector('.ms-dropdown-menu') || source._portalMenu) : null;
        if (!menu) return '';
        const clone = menu.cloneNode(true);
        clone.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
        clone.querySelectorAll('.ms-dropdown-category, .ms-dropdown-item').forEach(el => {
            el.style.display = '';
        });
        return clone.innerHTML;
    }
    buildMobileRibbon() {
        const ribbonContent = document.querySelector('.ribbon-content');
        if (!ribbonContent) return;
        if (!this.isMobile()) {
            const mobileRow = document.getElementById('mobileRibbonRow');
            if (mobileRow) mobileRow.remove();
            const morePanel = document.getElementById('mobileMorePanel');
            if (morePanel) morePanel.remove();
            return;
        }
        if (document.getElementById('mobileRibbonRow')) return;
        const row = document.createElement('div');
        row.id = 'mobileRibbonRow';
        row.className = 'mobile-ribbon-row';
        const clipboard = [
            { command: 'cut', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>`, title: 'Cut' },
            { command: 'copy', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`, title: 'Copy' },
            { command: 'paste', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/></svg>`, title: 'Paste' },
        ];
        const formatting = [
            { command: 'bold', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"/><path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"/></svg>`, title: 'Bold' },
            { command: 'italic', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="19" y1="4" x2="10" y2="4"/><line x1="14" y1="20" x2="5" y2="20"/><line x1="15" y1="4" x2="9" y2="20"/></svg>`, title: 'Italic' },
            { command: 'underline', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3v7a6 6 0 0 0 6 6 6 6 0 0 0 6-6V3"/><line x1="4" y1="21" x2="20" y2="21"/></svg>`, title: 'Underline' },
            { command: 'strikeThrough', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="5" y1="12" x2="19" y2="12"/><path d="M16 6C16 6 14.5 4 12 4C9.5 4 7 5.5 7 8C7 10.5 9.5 11 12 12C14.5 13 17 13.5 17 16C17 18.5 14.5 20 12 20C9.5 20 8 18 8 18"/></svg>`, title: 'Strikethrough' },
            { command: 'subscript', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 5l8 8m0-8L4 13"/><text x="13" y="19" font-size="8" fill="currentColor" stroke="none" font-weight="700">2</text></svg>`, title: 'Subscript' },
            { command: 'superscript', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9l8 8m0-8L4 17"/><text x="13" y="9" font-size="8" fill="currentColor" stroke="none" font-weight="700">2</text></svg>`, title: 'Superscript' },
        ];
        const div0 = document.createElement('div');
        div0.className = 'mobile-ribbon-divider';
        const undoRedo = [
            { command: 'undo', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>`, title: 'Undo' },
            { command: 'redo', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13"/></svg>`, title: 'Redo' },
        ];
        const div1 = document.createElement('div');
        div1.className = 'mobile-ribbon-divider';
        const secondary = [
            { command: 'insertUnorderedList', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>`, title: 'Bullet List' },
            { command: 'insertOrderedList', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="10" y1="6" x2="21" y2="6"/><line x1="10" y1="12" x2="21" y2="12"/><line x1="10" y1="18" x2="21" y2="18"/><path d="M4 6h1v4"/><path d="M4 10h2"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/></svg>`, title: 'Numbered List' },
        ];
        const div2 = document.createElement('div');
        div2.className = 'mobile-ribbon-divider';
        const tertiary = [
            { command: 'justifyLeft', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="17" y1="10" x2="3" y2="10"/><line x1="21" y1="6" x2="3" y2="6"/><line x1="21" y1="14" x2="3" y2="14"/><line x1="17" y1="18" x2="3" y2="18"/></svg>`, title: 'Align Left' },
            { command: 'justifyCenter', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="10" x2="6" y2="10"/><line x1="21" y1="6" x2="3" y2="6"/><line x1="21" y1="14" x2="3" y2="14"/><line x1="18" y1="18" x2="6" y2="18"/></svg>`, title: 'Center' },
            { command: 'justifyRight', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="21" y1="10" x2="7" y2="10"/><line x1="21" y1="6" x2="3" y2="6"/><line x1="21" y1="14" x2="3" y2="14"/><line x1="21" y1="18" x2="7" y2="18"/></svg>`, title: 'Align Right' },
        ];
        const makeBtn = (command, icon, title, cls = 'ribbon-btn format-btn') => {
            const btn = document.createElement('button');
            btn.className = cls;
            btn.dataset.command = command;
            btn.title = title;
            btn.innerHTML = icon;
            btn.addEventListener('mousedown', (e) => e.preventDefault());
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                if (btn.disabled) return;
                if (command === 'insertUnorderedList' || command === 'insertOrderedList') {
                    this.cycleList(command === 'insertUnorderedList' ? 'ul' : 'ol');
                } else {
                    this.executeCommand(command);
                }
                this.updateButtonStates();
            });
            return btn;
        };
        [...clipboard].forEach(({ command, icon, title }) => row.appendChild(makeBtn(command, icon, title)));
        row.appendChild(div0);
        [...formatting].forEach(({ command, icon, title }) => row.appendChild(makeBtn(command, icon, title)));
        row.appendChild(div0.cloneNode());
        [...undoRedo].forEach(({ command, icon, title }) => row.appendChild(makeBtn(command, icon, title)));
        row.appendChild(div1);
        [...secondary].forEach(({ command, icon, title }) => row.appendChild(makeBtn(command, icon, title)));
        row.appendChild(div2);
        [...tertiary].forEach(({ command, icon, title }) => row.appendChild(makeBtn(command, icon, title)));
        const div3 = document.createElement('div');
        div3.className = 'mobile-ribbon-divider';
        row.appendChild(div3);
        const insertDefs = [
            { id: 'mobileInsertTableBtn', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18"/></svg>`, title: 'Table' },
            { id: 'mobileInsertImageBtn', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`, title: 'Image' },
            { id: 'mobileInsertTodoBtn', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="4" height="4" rx="1"/><line x1="10" y1="7" x2="21" y2="7"/><rect x="3" y="13" width="4" height="4" rx="1"/><line x1="10" y1="15" x2="21" y2="15"/><polyline points="3,19 5,21 9,17"/></svg>`, title: 'To-Do' },
            { id: 'mobileDrawBtn', icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`, title: 'Draw' },
        ];
        insertDefs.forEach(({ id, icon, title }) => {
            const btn = document.createElement('button');
            btn.className = 'ribbon-btn';
            btn.id = id;
            btn.title = title;
            btn.innerHTML = icon;
            btn.addEventListener('mousedown', (e) => e.preventDefault());
            row.appendChild(btn);
        });
        const div4 = document.createElement('div');
        div4.className = 'mobile-ribbon-divider';
        row.appendChild(div4);
        const fontFamilyWrapper = document.createElement('div');
        fontFamilyWrapper.id = 'mobileFontFamilyDropdown';
        fontFamilyWrapper.className = 'ms-dropdown';
        fontFamilyWrapper.style.cssText = 'flex-shrink:0;';
        fontFamilyWrapper.innerHTML = `
            <button class="ms-dropdown-btn" type="button" style="min-width:80px;max-width:100px;">
                <span class="dropdown-value">DM Sans</span>
            </button>
            <div class="ms-dropdown-menu">
                ${this.getDropdownMenuHtmlForClone('fontFamilyDropdown')}
            </div>
        `;
        row.appendChild(fontFamilyWrapper);
        const fontSizeWrapper = document.createElement('div');
        fontSizeWrapper.id = 'mobileFontSizeDropdown';
        fontSizeWrapper.className = 'ms-dropdown';
        fontSizeWrapper.style.cssText = 'flex-shrink:0;';
        fontSizeWrapper.innerHTML = `
            <button class="ms-dropdown-btn" type="button" style="min-width:54px;">
                <span class="dropdown-value">12</span>
            </button>
            <div class="ms-dropdown-menu">
                ${this.getDropdownMenuHtmlForClone('fontSizeDropdown')}
            </div>
        `;
        row.appendChild(fontSizeWrapper);
        const fontColorWrapper = document.createElement('div');
        fontColorWrapper.id = 'mobileFontColorDropdown';
        fontColorWrapper.className = 'ms-dropdown';
        fontColorWrapper.style.cssText = 'flex-shrink:0;';
        fontColorWrapper.innerHTML = `
            <button class="ms-dropdown-btn" type="button" style="min-width:80px;">
                <span class="color-preview" style="background:#000000;width:12px;height:12px;border-radius:2px;display:inline-block;margin-right:6px;flex-shrink:0;"></span>
                <span class="dropdown-value">Color</span>
            </button>
            <div class="ms-dropdown-menu">
                ${this.getDropdownMenuHtmlForClone('fontColorDropdown')}
            </div>
        `;
        row.appendChild(fontColorWrapper);
        const highlightWrapper = document.createElement('div');
        highlightWrapper.id = 'mobileHighlightDropdown';
        highlightWrapper.className = 'ms-dropdown';
        highlightWrapper.style.cssText = 'flex-shrink:0;';
        highlightWrapper.innerHTML = `
            <button class="ms-dropdown-btn" type="button" style="min-width:90px;">
                <span class="color-preview" style="background:transparent;width:12px;height:12px;border-radius:2px;border:1px solid #ccc;display:inline-block;margin-right:6px;flex-shrink:0;"></span>
                <span class="dropdown-value">Highlight</span>
            </button>
            <div class="ms-dropdown-menu">
                ${this.getDropdownMenuHtmlForClone('highlightColorDropdown')}
            </div>
        `;
        row.appendChild(highlightWrapper);
        this.wireMobileDropdown(fontFamilyWrapper, (value) => {
            this.restoreSelection();
            this.executeCommand('fontName', value);
        });
        this.wireMobileDropdown(fontSizeWrapper, (value) => {
            this.restoreSelection();
            this.executeCommand('fontSize', value);
        });
        this.wireMobileDropdown(fontColorWrapper, (value) => {
            this.restoreSelection();
            this.executeCommand('foreColor', value);
        });
        this.wireMobileDropdown(highlightWrapper, (value) => {
            this.restoreSelection();
            this.executeCommand('hiliteColor', value);
        });
        [fontFamilyWrapper, fontSizeWrapper, fontColorWrapper, highlightWrapper].forEach(dropdown => {
            this.setupDropdownExtras(dropdown);
        });
        const mobileInsertTableBtn = row.querySelector('#mobileInsertTableBtn');
        const mobileInsertImageBtn = row.querySelector('#mobileInsertImageBtn');
        const mobileInsertTodoBtn = row.querySelector('#mobileInsertTodoBtn');
        const mobileDrawBtn = row.querySelector('#mobileDrawBtn');
        const desktopImageInput = document.getElementById('insertImageInput');
        if (mobileInsertTableBtn) {
            mobileInsertTableBtn.addEventListener('click', () => { if (!mobileInsertTableBtn.disabled) this.insertTable(); });
        }
        if (mobileInsertImageBtn) {
            mobileInsertImageBtn.addEventListener('click', () => {
                if (mobileInsertImageBtn.disabled) return;
                this.saveSelection();
                if (desktopImageInput) desktopImageInput.click();
            });
        }
        if (mobileInsertTodoBtn) {
            mobileInsertTodoBtn.addEventListener('click', () => { if (!mobileInsertTodoBtn.disabled) this.insertTodo(); });
        }
        if (mobileDrawBtn) {
            mobileDrawBtn.addEventListener('click', () => { if (!mobileDrawBtn.disabled) this.toggleDrawMode(); });
        }
        ribbonContent.appendChild(row);
    }
    wireMobileDropdown(dropdownEl, onSelect) {
        if (!dropdownEl) return;
        const btn = dropdownEl.querySelector('.ms-dropdown-btn');
        const menu = dropdownEl.querySelector('.ms-dropdown-menu');
        const items = dropdownEl.querySelectorAll('.ms-dropdown-item');
        const openPortal = () => {
            if (!menu._portalParent) {
                menu._portalParent = menu.parentNode;
            }
            if (menu.parentNode !== document.body) {
                document.body.appendChild(menu);
            }
            menu.classList.remove('ms-portal-closing');
            clearTimeout(menu._closeTimer);
            menu.style.visibility = 'hidden';
            menu.style.display = 'block';
            menu.style.position = 'fixed';
            menu.style.zIndex = '99999';
            menu.style.minWidth = '160px';
            menu.style.maxHeight = '260px';
            menu.style.overflowY = 'auto';
            const btnRect = btn.getBoundingClientRect();
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const mw = Math.max(menu.scrollWidth, 160);
            const mh = Math.min(menu.scrollHeight, 260);
            let left = btnRect.left;
            let top = btnRect.bottom + 4;
            if (left + mw > vw - 8) left = vw - mw - 8;
            if (left < 8) left = 8;
            if (top + mh > vh - 8) top = Math.max(btnRect.top - mh - 4, 8);
            menu.style.top = top + 'px';
            menu.style.left = left + 'px';
            menu.style.width = mw + 'px';
            menu.style.visibility = '';
            menu.style.animation = 'dropdownFadeIn 0.2s ease';
            dropdownEl.classList.add('active');
            dropdownEl._portalMenu = menu;
            this.focusDropdownOnOpen(dropdownEl, btn, menu);
            this.updateRibbonAvailability();
        };
        const closePortal = () => {
            this.clearSavedSelectionHighlight();
            dropdownEl.classList.remove('active');
            menu.style.animation = '';
            menu.classList.add('ms-portal-closing');
            menu._closeTimer = setTimeout(() => {
                menu.classList.remove('ms-portal-closing');
                if (menu._portalParent && menu.parentNode === document.body) {
                    menu._portalParent.appendChild(menu);
                }
                menu.style.display = '';
                menu.style.position = '';
                menu.style.zIndex = '';
                menu.style.top = '';
                menu.style.left = '';
                menu.style.width = '';
                menu.style.minWidth = '';
                menu.style.maxHeight = '';
                menu.style.overflowY = '';
                menu.style.visibility = '';
                menu.style.animation = '';
            }, 150);
        };
        dropdownEl._closePortal = closePortal;
        btn.addEventListener('mousedown', (e) => e.preventDefault());
        btn.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (btn.disabled) return;
            this.saveSelection();
            const wasActive = dropdownEl.classList.contains('active');
            document.querySelectorAll('.ms-dropdown.active').forEach(d => {
                if (d !== dropdownEl) {
                    const m = d.querySelector('.ms-dropdown-menu');
                    d.classList.remove('active');
                    if (m) {
                        if (m._portalParent && m.parentNode === document.body) {
                            m._portalParent.appendChild(m);
                        }
                        m.style.display = '';
                        m.style.position = '';
                        m.style.zIndex = '';
                        m.style.top = '';
                        m.style.left = '';
                        m.style.width = '';
                        m.style.minWidth = '';
                        m.style.maxHeight = '';
                        m.style.overflowY = '';
                        m.style.visibility = '';
                    }
                }
            });
            if (!wasActive) {
                openPortal();
            } else {
                closePortal();
            }
        });
        items.forEach(item => {
            item.addEventListener('mousedown', (e) => e.preventDefault());
            item.addEventListener('click', (e) => {
                e.stopPropagation();
                e.preventDefault();
                const value = item.dataset.value;
                if (value === undefined || value === null || value === '') return;
                const label = item.dataset.label || item.textContent.trim();
                const valueSpan = btn.querySelector('.dropdown-value');
                if (valueSpan) valueSpan.textContent = label;
                const colorPreview = btn.querySelector('.color-preview');
                if (colorPreview && value) {
                    colorPreview.style.background = value;
                }
                closePortal();
                setTimeout(() => {
                    const editor = document.getElementById('textEditor');
                    if (editor) editor.focus();
                    onSelect(value);
                    this.updateButtonStates();
                }, 10);
            });
        });
        document.addEventListener('click', (e) => {
            if (dropdownEl.classList.contains('active') &&
                !menu.contains(e.target) && !btn.contains(e.target)) {
                closePortal();
            }
        }, true);
    }
    setupRibbon() {
        document.querySelectorAll('.ribbon-tab').forEach(tab => {
            tab.addEventListener('click', (e) => {
                const tabName = e.target.dataset.tab;
                this.switchRibbonTab(tabName);
            });
        });
        document.querySelectorAll('.format-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                if (btn.disabled) return;
                const command = btn.dataset.command;
                if (command === 'insertUnorderedList' || command === 'insertOrderedList') {
                    this.cycleList(command === 'insertUnorderedList' ? 'ul' : 'ol');
                    return;
                }
                this.executeCommand(command);
                this.updateButtonStates();
                this.updateRibbonAvailability();
            });
        });
        const undoBtn = document.getElementById('undoBtn');
        const redoBtn = document.getElementById('redoBtn');
        if (undoBtn) undoBtn.addEventListener('click', () => {

            if (this.isViewOnly || undoBtn.disabled) return;
            document.getElementById('textEditor').focus();
            document.execCommand('undo');
            setTimeout(() => this.updateRibbonAvailability(), 0);
        });
        if (redoBtn) redoBtn.addEventListener('click', () => {
            if (this.isViewOnly || redoBtn.disabled) return;
            document.getElementById('textEditor').focus();
            document.execCommand('redo');
            setTimeout(() => this.updateRibbonAvailability(), 0);
        });
        const cutBtn = document.getElementById('cutBtn');
        const copyBtn = document.getElementById('copyBtn');
        const pasteBtn = document.getElementById('pasteBtn');
        if (cutBtn) cutBtn.addEventListener('click', () => { if (!cutBtn.disabled) this.executeCommand('cut'); });
        if (copyBtn) copyBtn.addEventListener('click', () => { if (!copyBtn.disabled) this.executeCommand('copy'); });
        if (pasteBtn) pasteBtn.addEventListener('click', () => { if (!pasteBtn.disabled) this.executeCommand('paste'); });
        const insertTableBtn = document.getElementById('insertTableBtn');
        const insertTodoBtn = document.getElementById('insertTodoBtn');
        const drawBtn = document.getElementById('drawBtn');
        const insertImageBtn = document.getElementById('insertImageBtn');
        const insertImageInput = document.getElementById('insertImageInput');
        if (insertTableBtn) insertTableBtn.addEventListener('click', () => { if (!insertTableBtn.disabled) this.insertTable(); });
        if (insertTodoBtn) insertTodoBtn.addEventListener('click', () => { if (!insertTodoBtn.disabled) this.insertTodo(); });
        const findReplaceBtn = document.getElementById('findReplaceBtn');
        if (findReplaceBtn) findReplaceBtn.addEventListener('click', () => this.openFindReplace());
        const ribbonRoot = document.querySelector('.ribbon');
        if (ribbonRoot) {
            ribbonRoot.addEventListener('mousedown', (e) => {
                const editor = document.getElementById('textEditor');
                if (!editor) return;
                const sel = window.getSelection();
                if (sel && sel.rangeCount > 0 && editor.contains(sel.getRangeAt(0).commonAncestorContainer)) {
                    this.saveSelection();
                }
            }, true);
        }
        if (drawBtn) drawBtn.addEventListener('click', () => { if (!drawBtn.disabled) this.toggleDrawMode(); });
        if (insertImageBtn) insertImageBtn.addEventListener('click', () => {
            if (insertImageBtn.disabled) return;
            this.saveSelection();
            if (insertImageInput) insertImageInput.click();
        });
        if (insertImageInput) insertImageInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) { this.insertImage(file); }
            insertImageInput.value = '';
        });
        const zoomInBtn = document.getElementById('zoomInBtn');
        const zoomOutBtn = document.getElementById('zoomOutBtn');
        if (zoomInBtn) zoomInBtn.addEventListener('click', () => this.zoomIn());
        if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => this.zoomOut());
    }
    initLinkPreview() {
        if (this._linkPreviewEl) return;
        const editor = document.getElementById('textEditor');
        if (!editor) return;
        const el = document.createElement('div');
        el.className = 'link-preview';
        document.body.appendChild(el);
        this._linkPreviewEl = el;
        this._linkPreviewTimer = null;
        document.addEventListener('mouseover', (e) => {
            const a = e.target && e.target.closest ? e.target.closest('a') : null;
            if (a && editor.contains(a)) {
                clearTimeout(this._linkPreviewTimer);
                this._linkPreviewTimer = setTimeout(() => this.showLinkPreview(a, e), 350);
            }
        });
        document.addEventListener('mouseout', (e) => {
            const a = e.target && e.target.closest ? e.target.closest('a') : null;
            if (a && editor.contains(a)) {
                clearTimeout(this._linkPreviewTimer);
                if (this._linkPreviewEl) this._linkPreviewEl.classList.remove('show');
            }
        });
        document.addEventListener('mousemove', (e) => {
            if (this._linkPreviewEl && this._linkPreviewEl.classList.contains('show')) {
                this.positionLinkPreview(e);
            }
        });
    }
    showLinkPreview(a, e) {
        if (!this._linkPreviewEl || !a) return;
        const href = String(a.getAttribute('href') || '').trim();
        let url = href;
        if (!/^(https?:\/\/|mailto:|tel:|#|\/)/i.test(url)) url = 'https://' + url;
        const text = a.textContent || '';
        this._linkPreviewEl.innerHTML =
            '<div class="lp-url">' + this.escapeHtml(url) + '</div>' +
            '<div class="lp-hint">' + (text ? '\u201C' + this.escapeHtml(text) + '\u201D \u00B7 ' : '') + 'Click to open</div>';
        this.positionLinkPreview(e);
        this._linkPreviewEl.classList.add('show');
    }
    positionLinkPreview(e) {
        if (!this._linkPreviewEl) return;
        const el = this._linkPreviewEl;
        let x = e.clientX + 14;
        let y = e.clientY + 18;
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        if (x + w > window.innerWidth - 12) x = window.innerWidth - w - 12;
        if (y + h > window.innerHeight - 12) y = e.clientY - h - 14;
        el.style.left = x + 'px';
        el.style.top = y + 'px';
    }
    setupTextEditor() {
        const editor = document.getElementById('textEditor');
        if (!editor) return;
        editor.addEventListener('wheel', (e) => e.stopPropagation(), false);
        editor.addEventListener('mouseup', () => {
            this.saveSelection();
            this.updateButtonStates();
            this.updateRibbonAvailability();
        });
        editor.addEventListener('keyup', () => {
            this.saveSelection();
            this.updateButtonStates();
            this.updateRibbonAvailability();
        });
        editor.addEventListener('blur', () => {
            if (this._suppressSelectionSave) return;
            this.saveSelection();
        });
        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
                e.preventDefault();
                this.openFindReplace();
            }

            if ((e.ctrlKey || e.metaKey) && e.key === 'h' && !this.isViewOnly) {
                e.preventDefault();
                this.openFindReplace();
            }

            if (this.isViewOnly && (e.ctrlKey || e.metaKey)) {
                const k = e.key.toLowerCase();
                if (k === 'z' || k === 'y') {
                    e.preventDefault();
                }
            }
        });
        editor.addEventListener('keydown', (e) => {
            if (e.key === 'Tab') {
                const sel = window.getSelection();
                if (!sel || sel.rangeCount === 0) return;
                const node = sel.getRangeAt(0).commonAncestorContainer;
                const label = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
                const list = label && label.closest ? label.closest('ul, ol') : null;
                if (list && editor.contains(list)) {
                    e.preventDefault();
                    this.indentListSelection(e.shiftKey);
                    return;
                }
                const todoLabel = label && label.closest ? label.closest('.todo-label') : null;
                if (todoLabel) {
                    e.preventDefault();
                    const todoItem = todoLabel.closest('.todo-item');
                    if (todoItem) {
                        if (e.shiftKey) {
                            todoItem.style.paddingLeft = '';
                            delete todoItem.dataset.indent;
                        } else {
                            todoItem.style.paddingLeft = '24px';
                            todoItem.dataset.indent = '1';
                        }
                        this.updateNoteContent();
                    }
                }
                return;
            }
            if (e.key !== 'Enter') return;
            const sel = window.getSelection();
            if (!sel || sel.rangeCount === 0) return;
            const node = sel.getRangeAt(0).commonAncestorContainer;
            const label = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
            const todoLabel = label && label.closest ? label.closest('.todo-label') : null;
            if (!todoLabel) return;
            e.preventDefault();
            const todoItem = todoLabel.closest('.todo-item');
            if (!todoItem) return;
            const newBlock = document.createElement('div');
            newBlock.innerHTML = '<br>';
            const next = todoItem.nextSibling;
            if (next) {
                todoItem.parentNode.insertBefore(newBlock, next);
            } else {
                todoItem.parentNode.appendChild(newBlock);
            }
            const newRange = document.createRange();
            newRange.setStart(newBlock, 0);
            newRange.collapse(true);
            sel.removeAllRanges();
            sel.addRange(newRange);
            this.updateNoteContent();
        });
        editor.addEventListener('paste', (e) => {
            setTimeout(() => {
                this.updatePlaceholderState(editor);
                this.updateNoteContent();
            }, 10);
        });
        editor.addEventListener('click', (e) => {
            const linkEl = e.target.closest ? e.target.closest('a') : null;
            if (linkEl && linkEl.getAttribute('href')) {
                const href = String(linkEl.getAttribute('href') || '').trim();
                const isSafe = /^(https?:\/\/|mailto:|tel:)/i.test(href) || href.charAt(0) === '/' || href.charAt(0) === '#';
                const shouldOpen = this.isViewOnly || e.ctrlKey || e.metaKey;
                if (shouldOpen) {
                    e.preventDefault();
                    if (isSafe) {
                        let url = href;
                        if (!/^(https?:\/\/|mailto:|tel:|#|\/)/i.test(url)) url = 'https://' + url;
                        window.open(url, '_blank', 'noopener');
                    }
                    return;
                }
                // Keep editing possible: don't navigate on plain click
                e.preventDefault();
                return;
            }
            if (e.target.type === 'checkbox' && e.target.closest('.todo-item')) {
                const clickedItem = e.target.closest('.todo-item');
                const isSubTodo = clickedItem.dataset.indent === '1';
                setTimeout(() => {
                    if (e.target.checked) {
                        e.target.setAttribute('checked', 'checked');
                        if (!isSubTodo) {
                            let sibling = clickedItem.nextElementSibling;
                            while (sibling && sibling.classList && sibling.classList.contains('todo-item') && sibling.dataset.indent === '1') {
                                const cb = sibling.querySelector('.todo-checkbox');
                                if (cb && !cb.checked) { cb.checked = true; cb.setAttribute('checked', 'checked'); }
                                sibling = sibling.nextElementSibling;
                            }
                        }
                    } else {
                        e.target.removeAttribute('checked');
                        if (!isSubTodo) {
                            let sibling = clickedItem.nextElementSibling;
                            while (sibling && sibling.classList && sibling.classList.contains('todo-item') && sibling.dataset.indent === '1') {
                                const cb = sibling.querySelector('.todo-checkbox');
                                if (cb && cb.checked) { cb.checked = false; cb.removeAttribute('checked'); }
                                sibling = sibling.nextElementSibling;
                            }
                        }
                    }
                    this.updateNoteContent();
                }, 0);
            }
        });
        this.initLinkPreview();
    }
    saveSelection() {
        const selection = window.getSelection();
        const editor = document.getElementById('textEditor');
        if (selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);
            // Never let a toolbar/search-input selection overwrite the canvas one.
            if (editor && editor.contains(range.startContainer) && editor.contains(range.endContainer)) {
                this.savedSelection = range.cloneRange();
            }
        }
    }
    // Paint the preserved canvas range via CSS Custom Highlight while a
    // dropdown input owns focus; re-adding the native selection would move
    // focus back to the editor and break typing/search.
    clearSavedSelectionHighlight() {
        try {
            if (window.CSS && CSS.highlights) CSS.highlights.delete('notes-preserved-selection');
        } catch (_) {}
    }
    paintSavedSelection() {
        this.clearSavedSelectionHighlight();
        if (!this.savedSelection || this.savedSelection.collapsed) return;
        try {
            if (!window.CSS || !CSS.highlights || typeof Highlight === 'undefined') return;
            CSS.highlights.set('notes-preserved-selection', new Highlight(this.savedSelection.cloneRange()));
        } catch (_) {}
    }
    restoreSelection() {
        this.clearSavedSelectionHighlight();
        if (this.savedSelection) {
            const editor = document.getElementById('textEditor');
            if (!editor) return;

            const sc = this.savedSelection.startContainer;
            const ec = this.savedSelection.endContainer;
            if (!sc || !ec || !editor.contains(sc) || !editor.contains(ec)) {
                return;
            }
            editor.focus();
            const selection = window.getSelection();
            selection.removeAllRanges();
            try {
                selection.addRange(this.savedSelection.cloneRange());
            } catch (e) {

            }
        }
    }
    switchRibbonTab(tabName) {
        document.querySelectorAll('.ribbon-tab').forEach(tab => {
            tab.classList.toggle('active', tab.dataset.tab === tabName);
        });
        document.querySelectorAll('.ribbon-panel').forEach(panel => {
            panel.classList.toggle('active', panel.dataset.panel === tabName);
        });
    }
    executeCommand(command, value = null) {

        if (this.isViewOnly && command !== 'copy') return;
        document.getElementById('textEditor').focus();
        try {
            if (command === 'cut') { this.modernCut(); return; }
            if (command === 'copy') { this.modernCopy(); return; }
            if (command === 'paste') { this.modernPaste(); return; }
            if (command === 'fontName') { this.modernFontFamily(value); return; }
            if (command === 'fontSize') { this.modernFontSize(value); return; }
            if (command === 'foreColor') { this.modernTextColor(value); return; }
            if (command === 'hiliteColor') { this.modernHighlightColor(value); return; }
            if (value) {
                document.execCommand(command, false, value);
            } else {
                document.execCommand(command, false, null);
            }
        } catch (error) {
            console.error('Error executing command:', command, error);
        }
        this.updateNoteContent();
        if (this.collabMode) this.updateCollabNoteContent();
        this.updateRibbonAvailability();
    }
    getSelectedLists(tagName) {
        const editor = document.getElementById('textEditor');
        const selection = window.getSelection();
        if (!editor || !selection || selection.rangeCount === 0) return [];
        const range = selection.getRangeAt(0);
        if (!editor.contains(range.commonAncestorContainer)) return [];
        const tag = tagName.toUpperCase();
        const lists = new Set();
        editor.querySelectorAll(tag.toLowerCase()).forEach(list => {
            try {
                if (range.intersectsNode(list)) lists.add(list);
            } catch (_) {}
        });
        if (!lists.size) {
            let node = range.startContainer;
            if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
            const list = node && node.closest ? node.closest(tag.toLowerCase()) : null;
            if (list && editor.contains(list)) lists.add(list);
        }
        return Array.from(lists);
    }
    getListStyleValue(list, styles) {
        if (!list) return '';
        let value = (list.style && list.style.listStyleType ? list.style.listStyleType : '').trim().toLowerCase();
        if (!value) {
            try { value = (window.getComputedStyle(list).listStyleType || '').trim().toLowerCase(); } catch (_) {}
        }
        const aliases = { 'lower-latin': 'lower-alpha', 'upper-latin': 'upper-alpha' };
        value = aliases[value] || value;
        return styles.includes(value) ? value : '';
    }
    getListDepth(list) {
        const editor = document.getElementById('textEditor');
        let depth = 0;
        let parent = list ? list.parentElement : null;
        while (parent && parent !== editor) {
            if (parent.tagName === 'UL' || parent.tagName === 'OL') depth++;
            parent = parent.parentElement;
        }
        return depth;
    }
    getDeepestList(lists) {
        if (!lists || !lists.length) return null;
        return lists.reduce((deepest, list) => (
            this.getListDepth(list) > this.getListDepth(deepest) ? list : deepest
        ), lists[0]);
    }
    getRootList(list) {
        const editor = document.getElementById('textEditor');
        let root = list;
        let parent = root ? root.parentElement : null;
        while (parent && parent !== editor) {
            if (parent.tagName === 'UL' || parent.tagName === 'OL') root = parent;
            parent = parent.parentElement;
        }
        return root;
    }
    applyListStylesByDepth(rootList, styles) {
        if (!rootList || !styles || !styles.length) return;
        const rootDepth = this.getListDepth(rootList);
        const lists = [rootList, ...rootList.querySelectorAll('ul, ol')];
        lists.forEach(list => {
            const depth = Math.max(0, this.getListDepth(list) - rootDepth);
            list.style.listStyleType = styles[depth % styles.length];
        });
    }
    getListStylesForTag(tagName) {
        return String(tagName).toUpperCase() === 'UL'
            ? ['disc', 'circle', 'square']
            : ['decimal', 'lower-roman', 'upper-roman', 'lower-alpha', 'upper-alpha'];
    }
    indentListSelection(outdent) {
        const editor = document.getElementById('textEditor');
        if (!editor || this.isViewOnly) return;
        const selection = window.getSelection();
        if (!selection || selection.rangeCount === 0) return;
        let node = selection.getRangeAt(0).commonAncestorContainer;
        if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
        const list = node && node.closest ? node.closest('ul, ol') : null;
        if (!list || !editor.contains(list)) return;
        if (outdent && this.getListDepth(list) === 0) return;

        document.execCommand(outdent ? 'outdent' : 'indent', false, null);

        const afterSelection = window.getSelection();
        if (afterSelection && afterSelection.rangeCount > 0) {
            let afterNode = afterSelection.getRangeAt(0).commonAncestorContainer;
            if (afterNode.nodeType === Node.TEXT_NODE) afterNode = afterNode.parentElement;
            const afterList = afterNode && afterNode.closest ? afterNode.closest('ul, ol') : null;
            if (afterList && editor.contains(afterList)) {
                const root = this.getRootList(afterList);
                this.applyListStylesByDepth(root, this.getListStylesForTag(root.tagName));
            }
        }

        this.updateNoteContent();
        if (this.collabMode) this.updateCollabNoteContent();
        this.updateButtonStates();
    }
    cycleList(kind) {
        if (this.isViewOnly) return;
        const editor = document.getElementById('textEditor');
        if (!editor) return;
        const isBullet = kind === 'ul';
        const command = isBullet ? 'insertUnorderedList' : 'insertOrderedList';
        const tag = isBullet ? 'UL' : 'OL';
        const styles = this.getListStylesForTag(tag);
        this.restoreSelection();
        editor.focus();
        let lists = this.getSelectedLists(tag);
        if (!lists.length) {
            const otherLists = this.getSelectedLists(isBullet ? 'OL' : 'UL');
            if (otherLists.length) {
                document.execCommand(isBullet ? 'insertOrderedList' : 'insertUnorderedList', false, null);
            }
            document.execCommand(command, false, null);
            lists = this.getSelectedLists(tag);
            if (lists.length) {
                const root = this.getRootList(this.getDeepestList(lists));
                this.applyListStylesByDepth(root, styles);
            }
        } else {
            const target = this.getDeepestList(lists);
            const currentIndex = styles.indexOf(this.getListStyleValue(target, styles));
            if (currentIndex === styles.length - 1) {
                document.execCommand(command, false, null);
            } else if (target) {
                target.style.listStyleType = styles[currentIndex + 1] || styles[0];
            }
        }
        this.updateNoteContent();
        if (this.collabMode) this.updateCollabNoteContent();
        this.updateButtonStates();
        this.updateRibbonAvailability();
    }
    updateListRollStates() {
        const configs = [
            { command: 'insertUnorderedList', tag: 'UL', title: 'Bullet List', labels: ['●', '○', '■'] },
            { command: 'insertOrderedList', tag: 'OL', title: 'Numbered List', labels: ['1.', 'i.', 'I.', 'a.', 'A.'] },
        ];
        configs.forEach(config => {
            const btns = document.querySelectorAll(`[data-command="${config.command}"]`);
            if (!btns.length) return;
            const styles = this.getListStylesForTag(config.tag);
            const target = this.getDeepestList(this.getSelectedLists(config.tag));
            let stage = 0;
            if (target) {
                const index = styles.indexOf(this.getListStyleValue(target, styles));
                stage = index >= 0 ? index + 1 : 1;
            }
            btns.forEach(btn => {
                btn.classList.toggle('active', stage > 0);
                if (stage > 0) {
                    btn.dataset.rollStage = String(stage);
                    btn.style.setProperty('--roll-fill', `${stage / styles.length * 100}%`);
                } else {
                    delete btn.dataset.rollStage;
                    btn.style.removeProperty('--roll-fill');
                }
                btn.setAttribute('aria-pressed', stage > 0 ? 'true' : 'false');
                btn.title = stage > 0 ? `${config.title} (${config.labels[stage - 1]})` : config.title;
            });
        });
    }
    getRibbonSelectionState() {
        const editor = document.getElementById('textEditor');
        const selection = window.getSelection();
        let selectionInEditor = false;
        let hasSelectedText = false;
        if (editor && selection && selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);
            selectionInEditor = editor.contains(range.commonAncestorContainer)
                || editor.contains(selection.anchorNode)
                || editor.contains(selection.focusNode);
            hasSelectedText = selectionInEditor && !selection.isCollapsed && selection.toString().length > 0;
        }
        return {
            editor,
            hasActiveNote: !!this.currentNoteId,
            canEdit: !!this.currentNoteId && !this.isViewOnly,
            selectionInEditor,
            hasSelectedText
        };
    }
    setRibbonControlDisabled(control, disabled) {
        if (!control) return;
        control.disabled = !!disabled;
        control.setAttribute('aria-disabled', disabled ? 'true' : 'false');
        control.classList.toggle('is-unavailable', !!disabled);
    }
    setCommandControlsDisabled(command, disabled) {
        document.querySelectorAll(`[data-command="${command}"]`).forEach(control => {
            this.setRibbonControlDisabled(control, disabled);
        });
    }
    setRibbonGroupAvailability(groupId, enabled) {
        const group = document.getElementById(groupId);
        if (!group) return;
        group.style.opacity = '';
        group.style.pointerEvents = '';
        group.querySelectorAll('.group-label, .font-group-label').forEach(label => {
            label.style.opacity = '1';
            label.style.pointerEvents = 'auto';
        });
        group.querySelectorAll('button, input, select, textarea').forEach(control => {
            if (control.type === 'file') return;
            this.setRibbonControlDisabled(control, !enabled);
        });
    }
    updateRibbonAvailability() {
        const state = this.getRibbonSelectionState();
        const dropdownOpen = !!document.querySelector('.ms-dropdown.active') || !!this._portalMenu;
        const editableContext = state.canEdit && (state.selectionInEditor || dropdownOpen);
        const editableSelection = state.canEdit && state.hasSelectedText;
        const readableSelection = state.hasActiveNote && state.hasSelectedText;

        this.setRibbonControlDisabled(document.getElementById('undoBtn'), !state.canEdit || !this.queryEditingCommandEnabled('undo'));
        this.setRibbonControlDisabled(document.getElementById('redoBtn'), !state.canEdit || !this.queryEditingCommandEnabled('redo'));
        this.setRibbonControlDisabled(document.getElementById('cutBtn'), !editableSelection);
        this.setRibbonControlDisabled(document.getElementById('copyBtn'), !readableSelection);
        this.setRibbonControlDisabled(document.getElementById('pasteBtn'), !editableContext);

        this.setCommandControlsDisabled('undo', !state.canEdit || !this.queryEditingCommandEnabled('undo'));
        this.setCommandControlsDisabled('redo', !state.canEdit || !this.queryEditingCommandEnabled('redo'));
        this.setCommandControlsDisabled('cut', !editableSelection);
        this.setCommandControlsDisabled('copy', !readableSelection);
        this.setCommandControlsDisabled('paste', !editableContext);
        ['bold', 'italic', 'underline', 'strikeThrough', 'subscript', 'superscript'].forEach(command => {
            this.setCommandControlsDisabled(command, !editableContext);
        });
        ['justifyLeft', 'justifyCenter', 'justifyRight', 'insertUnorderedList', 'insertOrderedList'].forEach(command => {
            this.setCommandControlsDisabled(command, !editableContext);
        });

        this.setRibbonGroupAvailability('fontGroup', editableContext);
        this.setRibbonGroupAvailability('paragraphGroup', editableContext);
        this.setRibbonGroupAvailability('insertGroup', state.canEdit);

        ['mobileFontFamilyDropdown', 'mobileFontSizeDropdown', 'mobileFontColorDropdown', 'mobileHighlightDropdown'].forEach(id => {
            this.setRibbonControlDisabled(document.querySelector(`#${id} .ms-dropdown-btn`), !editableContext);
        });
        ['mobileInsertTableBtn', 'mobileInsertImageBtn', 'mobileInsertTodoBtn', 'mobileDrawBtn'].forEach(id => {
            this.setRibbonControlDisabled(document.getElementById(id), !state.canEdit);
        });

        this.updateListRollStates();
        document.body.classList.toggle('ribbon-has-unavailable-actions', true);
    }
    queryEditingCommandEnabled(command) {
        if (!this.currentNoteId || this.isViewOnly) return false;
        try {
            return document.queryCommandEnabled(command);
        } catch {
            return false;
        }
    }
    updateButtonStates() {
        const selection = window.getSelection();
        if (selection.rangeCount === 0) {
            this.updateRibbonAvailability();
            return;
        }
        const commands = ['bold', 'italic', 'underline', 'strikeThrough', 'subscript', 'superscript', 'justifyLeft', 'justifyCenter', 'justifyRight', 'insertUnorderedList', 'insertOrderedList'];
        commands.forEach(command => {
            const btns = document.querySelectorAll(`[data-command="${command}"]`);
            btns.forEach(btn => {
                try {
                    btn.classList.toggle('active', document.queryCommandState(command));
                } catch { btn.classList.remove('active'); }
            });
        });
        this.updateFontStateFromDOM();
        this.updateRibbonAvailability();
    }
    fontSizeToPoints(value) {
        const match = String(value || '').trim().toLowerCase().match(/^([\d]*\.?[\d]+)\s*(px|pt|em|rem|%)?$/);
        if (!match) return '';
        const amount = parseFloat(match[1]);
        if (!isFinite(amount)) return '';
        const unit = match[2] || 'px';
        let points = amount;
        if (unit === 'px') points = amount * 0.75;
        else if (unit === 'em' || unit === 'rem') points = amount * 12;
        else if (unit === '%') points = amount * 0.12;
        const rounded = Math.round(points * 10) / 10;
        return String(rounded);
    }
    fontPointsToPx(size) {
        const points = parseFloat(String(size).replace(',', '.'));
        if (!isFinite(points) || points <= 0) return '';
        return `${Math.round(points * 4 / 3 * 100) / 100}px`;
    }
    updateFontStateFromDOM() {
        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;
        const range = selection.getRangeAt(0);
        let currentNode = range.commonAncestorContainer;
        if (currentNode.nodeType === Node.TEXT_NODE) currentNode = currentNode.parentElement;
        let fontFamily = '', fontSize = '', textColor = '', backgroundColor = '';
        let element = currentNode;
        while (element && element !== document.getElementById('textEditor')) {
            const styles = window.getComputedStyle(element);
            if (!fontFamily && styles.fontFamily && styles.fontFamily !== 'inherit') {
                const raw = styles.fontFamily.replace(/['"]/g, '').split(',')[0].trim();
                fontFamily = raw;
            }
            if (!fontSize && element.style && element.style.fontSize)
                fontSize = this.fontSizeToPoints(element.style.fontSize);
            if (!textColor && element.style && element.style.color)
                textColor = element.style.color;
            if (!backgroundColor) {

                const bg = styles.backgroundColor;
                if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
                    backgroundColor = bg;
                }
            }

            if (!textColor && element.tagName && element.tagName.toLowerCase() === 'font' && element.getAttribute('color'))
                textColor = element.getAttribute('color');
            element = element.parentElement;
        }
        const editor = document.getElementById('textEditor');
        if (editor) {
            const editorStyles = window.getComputedStyle(editor);
            if (!fontFamily && editorStyles.fontFamily)
                fontFamily = editorStyles.fontFamily.replace(/['"]/g, '').split(',')[0].trim();
            if (!fontSize && editorStyles.fontSize)
                fontSize = this.fontSizeToPoints(editorStyles.fontSize);
            if (!textColor && editorStyles.color)
                textColor = editorStyles.color;
        }
        const fontFamilyDropdown = document.getElementById('fontFamilyDropdown');
        if (fontFamilyDropdown && fontFamily) {
            const valueSpan = fontFamilyDropdown.querySelector('.dropdown-value');
            if (valueSpan) {

                let matchingItem = fontFamilyDropdown.querySelector(`[data-value="${fontFamily}"]`);
                if (!matchingItem) {
                    const lower = fontFamily.toLowerCase();
                    matchingItem = Array.from(fontFamilyDropdown.querySelectorAll('.ms-dropdown-item'))
                        .find(el => el.dataset.value && el.dataset.value.toLowerCase() === lower);
                }
                if (matchingItem) valueSpan.textContent = matchingItem.textContent.trim();
            }
        }
        const fontSizeDropdown = document.getElementById('fontSizeDropdown');
        if (fontSizeDropdown && fontSize) {
            const valueSpan = fontSizeDropdown.querySelector('.dropdown-value');
            if (valueSpan) valueSpan.textContent = fontSize;
        }
        const fontColorDropdown = document.getElementById('fontColorDropdown');
        if (fontColorDropdown && textColor) {
            const colorPreview = fontColorDropdown.querySelector('.color-preview');
            if (colorPreview) { colorPreview.style.background = textColor; colorPreview.setAttribute('data-color', textColor); }
        }
        const highlightColorDropdown = document.getElementById('highlightColorDropdown');
        if (highlightColorDropdown) {
            const colorPreview = highlightColorDropdown.querySelector('.color-preview');
            if (colorPreview) {
                if (backgroundColor && backgroundColor !== 'rgba(0, 0, 0, 0)' && backgroundColor !== 'transparent') {
                    colorPreview.style.background = backgroundColor;
                    colorPreview.style.border = '';
                } else {
                    colorPreview.style.background = 'transparent';
                    colorPreview.style.border = '1px solid #ccc';
                }
            }
        }
    }

    handleKeyboardShortcuts(e) {
        if (e.ctrlKey || e.metaKey) {
            switch (e.key.toLowerCase()) {
                case 'n': e.preventDefault(); this.createNewNote(); break;
                case 's': e.preventDefault(); this.saveNotesToStorage(); break;
                case 'b':
                    if (this.isEditorFocused()) { e.preventDefault(); this.executeCommand('bold'); this.updateButtonStates(); }
                    break;
                case 'i':
                    if (this.isEditorFocused()) { e.preventDefault(); this.executeCommand('italic'); this.updateButtonStates(); }
                    break;
                case 'u':
                    if (this.isEditorFocused()) { e.preventDefault(); this.executeCommand('underline'); this.updateButtonStates(); }
                    break;

                case 'z':
                case 'y':
                    if (this.isViewOnly && this.isEditorFocused()) {
                        e.preventDefault();
                    }
                    break;
            }
        }
    }
    isEditorFocused() {
        return document.getElementById('textEditor').contains(document.activeElement);
    }

    createNewNote() {
        const note = {
            id: this.generateId(),
            title: 'Untitled Note',
            content: '',
            createdAt: new Date().toISOString(),
            modifiedAt: new Date().toISOString()
        };
        this.notes.unshift(note);
        this.selectNote(note.id);
        this.renderNotesList();
        this.renderNotesCards();
        this.debouncedSave();
        try { window.EmeraldHistory.action('Created note'); } catch (_) {}
        setTimeout(() => {
            const titleInput = document.getElementById('noteTitle');
            if (!titleInput) {
                console.warn('Expected DOM element not found: noteTitle');
                return;
            }
            titleInput.select();
        }, 100);

        if (this.isMobile()) this.closeMobileSidebar();
    }
    async selectNote(noteId) {
        const note = this.notes.find(n => n.id === noteId);
        if (!note) return;
        if (typeof note.content !== 'string' && window.EmeraldAuth && typeof window.EmeraldAuth.fetchSyncKeyNow === 'function') {
            try {
                await window.EmeraldAuth.fetchSyncKeyNow('emeraldcore.storage.suite.notes.' + noteId);
                const full = window.EmeraldIDBStorage
                    ? await window.EmeraldIDBStorage.getJSON('emeraldcore.storage.suite.notes.' + noteId, undefined, { noFetch: true })
                    : null;
                if (full && typeof full === 'object') Object.assign(note, full);
            } catch (_) {}
            if (typeof note.content !== 'string') note.content = '';
        }
        this.currentNoteId = noteId;
        const noteTitle = document.getElementById('noteTitle');
        if (!noteTitle) {
            console.warn('Expected DOM element not found: noteTitle');
            return;
        }
        noteTitle.value = note.title;
        const textEditorInit = document.getElementById('textEditor');
        if (!textEditorInit) {
            console.warn('Expected DOM element not found: textEditor');
            return;
        }
        this._applySanitizedHtml(textEditorInit, note.content);
        const textEditor = document.getElementById('textEditor');
        if (note.color && note.color !== '#ffffff') {
            textEditor.style.backgroundColor = note.color;
        } else {
            textEditor.style.backgroundColor = 'rgba(255, 255, 255, 0.5)';
        }
        const sessionForNote = this._getSessionByNoteId(noteId);
        if (sessionForNote) {
            if (!this._activeCollabSessionId || this._activeCollabSessionId !== sessionForNote.sessionId) {
                this._switchActiveSession(sessionForNote.sessionId);
            }
            this.collabNoteVisible = true;
            this.setEditorForSession(this.collabNoteData || sessionForNote.noteData || note, false);
            this.updateActiveUserPresence();
            this.renderShareCollaborators(sessionForNote.activeUsers || {});
            this.renderCollabBar(sessionForNote.activeUsers || {});
            if (!sessionForNote.isOwner) {
                this._showLeaveButton();
            } else {
                this._hideLeaveButton();
            }
        } else if (this.collabMode && noteId === this.collabNoteId) {

            this.collabNoteVisible = true;
            if (this.collabNoteData) {
                this.setEditorForSession(this.collabNoteData, false);
            } else {
                this.setEditorForSession(note, false);
            }
            this.renderCollabBar(this._activeUsers || {});
        } else if (this.collabMode) {

            this.collabNoteVisible = false;

            if (this.collabSessionId && this.collabUser) {
                this._dbPatch(`/sharednotes/${this.collabSessionId}/activeUsers/${this.collabUser.id}`, { cursor: null }).catch(() => {});
            }
            this.renderCollabBar({});
            const cursors = document.getElementById('collabCursors');
            if (cursors) cursors.innerHTML = '';
            if (!this.collabIsOwner) {
                this._setOwnerOnlyButtonsVisible(true);
                document.body.classList.remove('collab-non-owner', 'collab-view-only');

                this.isViewOnly = false;
                this.updateRibbonAvailability();
            }
            this._hideLeaveButton();
            const textEditor = document.getElementById('textEditor');
            if (textEditor) textEditor.contentEditable = 'true';
            const titleInput = document.getElementById('noteTitle');
            if (titleInput) titleInput.disabled = false;
        }
        const noteColorDropdown = document.getElementById('noteColorDropdown');
        if (noteColorDropdown) {
            const colorPreview = noteColorDropdown.querySelector('.color-preview');
            const dropdownValue = noteColorDropdown.querySelector('.dropdown-value');
            const currentColor = note.color || '#ffffff';
            if (colorPreview) { colorPreview.style.background = currentColor; colorPreview.setAttribute('data-color', currentColor); }
            if (dropdownValue) {
                const colorItem = noteColorDropdown.querySelector(`[data-value="${currentColor}"]`);
                dropdownValue.textContent = colorItem ? (colorItem.dataset.label || 'Default') : 'Default';
            }
        }

        this.updateOwnedLinkBar(note);
        document.querySelectorAll('.note-item').forEach(item => {
            item.classList.toggle('active', item.dataset.noteId === noteId);
        });
        const wasWelcome = document.body.classList.contains('no-active-note');
        const welcomeScreen = document.getElementById('welcomeScreen');
        if (welcomeScreen) {
            welcomeScreen.classList.add('hidden');
        } else {
            console.warn('Expected DOM element not found: welcomeScreen');
        }
        const editorHeader = document.querySelector('.editor-header');
        if (editorHeader) {
            editorHeader.style.display = 'flex';
        } else {
            console.warn('Expected DOM element not found: .editor-header');
        }
        const editorContent = document.querySelector('.editor-content');
        if (editorContent) {
            editorContent.style.display = 'flex';
        } else {
            console.warn('Expected DOM element not found: .editor-content');
        }
        const _sb = document.getElementById('editorStatusbar');
        if (_sb) _sb.style.display = '';
        document.body.classList.remove('no-active-note');
        if (wasWelcome) {
            const ribbon = document.querySelector('.ribbon');
            if (ribbon) {
                ribbon.classList.remove('entering');
                void ribbon.offsetWidth;
                ribbon.classList.add('entering');
            }
        }
        if (this.isMobile()) this.closeMobileSidebar();
        if (this.isDrawMode) this.finishDrawing();
        this.loadDrawing();
        this.updateStatusBar();
        this._setOwnerOnlyButtonsVisible(!this.collabMode || this.collabIsOwner || !this.collabNoteVisible || this.currentNoteId !== this.collabNoteId);
        this._updateLeaveButtonVisibility();
        this.updateRibbonAvailability();
        setTimeout(() => {
            const textEditorFocus = document.getElementById('textEditor');
            if (textEditorFocus) {
                textEditorFocus.focus();
                this.updateRibbonAvailability();
            } else {
                console.warn('Expected DOM element not found: textEditor');
            }
        }, 100);
    }
    updateNoteTitle(title) {
        const note = this.notes.find(n => n.id === this.currentNoteId);
        if (note) {
            let t = (title || '').slice(0, 40);
            if (title && title.length > 70) {
                const titleEl = document.getElementById('noteTitle');
                if (titleEl) titleEl.value = t;
            }
            note.title = t || 'Untitled Note';
            note.modifiedAt = new Date().toISOString();
            this.renderNotesList();
            this.renderNotesCards();
            this.debouncedSave();
        }
    }
    updateNoteContent() {
        if (this.collabMode && this.collabNoteVisible) {
            this.updateCollabNoteContent();
            return;
        }
        const note = this.notes.find(n => n.id === this.currentNoteId);
        if (note) {
            const textEditor = document.getElementById('textEditor');
            const content = textEditor.innerHTML.trim();
            note.content = this.isEditorEmpty(textEditor) ? '' : content;
            note.modifiedAt = new Date().toISOString();
            this.renderNotesList();
            this.renderNotesCards();
            this.debouncedSave();
        }
    }
    deleteCurrentNote() {
        if (!this.currentNoteId) return;
        const currentNote = this.notes.find(n => n.id === this.currentNoteId);
        if (!currentNote) return;
        if (currentNote._isCollabNote) return;
        const title = currentNote.title || 'Untitled Note';
        this.showDeleteModal(title, async () => {
            if (this.collabMode && this.collabIsOwner && this.currentNoteId === this.collabNoteId) {
                this._dbPatch(`/sharednotes/${this.collabSessionId}`, { status: 'closed', closedAt: new Date().toISOString() }).catch(() => {});
                this._resetCollabState();
            }
            const deletedNoteId = this.currentNoteId;
            const deletedNote = this.notes.find(n => n.id === deletedNoteId) || null;
            if (deletedNote) {
                // Flush unsaved editor state into the note object so the
                // trashed copy (Drive preview/restore) has the latest edits.
                try {
                    const titleEl = document.getElementById('noteTitle');
                    if (titleEl) deletedNote.title = titleEl.value || deletedNote.title;
                    const textEditor = document.getElementById('textEditor');
                    if (textEditor && !(this.collabMode && this.collabNoteVisible)) {
                        deletedNote.content = this.isEditorEmpty(textEditor) ? '' : textEditor.innerHTML.trim();
                    }
                    deletedNote.modifiedAt = new Date().toISOString();
                } catch (_) {}
            }
            const currentIndex = this.notes.findIndex(n => n.id === this.currentNoteId);
            this.notes = this.notes.filter(note => note.id !== this.currentNoteId);
            if (deletedNote) {
                if (!Array.isArray(this._trashedNotes)) this._trashedNotes = [];
                this._trashedNotes.push(deletedNote);
            }
            const trashedOk = await this._moveToDriveTrash('notes:', deletedNoteId);
            if (!trashedOk && deletedNote) {
                // No sync storage to hold the trash state: fall back to the
                // old permanent delete (saveNotesToStorage then removes the
                // record and its content key as before).
                this._trashedNotes = (this._trashedNotes || []).filter(note => note.id !== deletedNoteId);
            }
            if (this.notes.length > 0) {
                const nextIndex = currentIndex < this.notes.length ? currentIndex : this.notes.length - 1;
                this.selectNote(this.notes[nextIndex].id);
            } else {
                this.currentNoteId = null;
                this.showWelcomeScreenIfNeeded();
                const noteTitle = document.getElementById('noteTitle');
                const textEditor = document.getElementById('textEditor');
                if (noteTitle) noteTitle.value = '';
                if (textEditor) { textEditor.innerHTML = ''; textEditor.style.backgroundColor = 'rgba(255, 255, 255, 0.5)'; }
            }
            this.saveNotesToStorage();
            this.renderNotesList();
            this.renderNotesCards();
            try { window.EmeraldHistory.action('Deleted note \u201C' + title + '\u201D'); } catch (_) {}
        });
    }
    renderNotesList() {
        const notesList = document.getElementById('notesList');
        notesList.innerHTML = '';
        notesList.removeAttribute('aria-busy');
        this.notes.forEach(note => notesList.appendChild(this.createNoteListItem(note)));
        this._updateLeaveButtonVisibility();
    }
    createNoteListItem(note) {
        const div = document.createElement('div');
        div.className = 'note-item';
        div.dataset.noteId = note.id;
        const isActiveNote = note.id === this.currentNoteId;
        if (isActiveNote) div.classList.add('active');
        if (note.color && note.color !== '#ffffff') {
            div.style.backgroundColor = note.color;
            div.style.borderColor = isActiveNote ? 'rgba(162, 28, 175, 0.3)' : note.color;
            const shadowColor = this.hexToRgba(note.color, 0.3);
            const restingShadow = isActiveNote ? 'rgba(162, 28, 175, 0.18)' : shadowColor;
            const hoverShadow = isActiveNote ? 'rgba(162, 28, 175, 0.28)' : this.hexToRgba(note.color, 0.4);
            div.style.boxShadow = `0 4px 16px ${restingShadow}`;
            div.addEventListener('mouseenter', () => { div.style.boxShadow = `0 8px 24px ${hoverShadow}`; });
            div.addEventListener('mouseleave', () => { div.style.boxShadow = `0 4px 16px ${restingShadow}`; });
        }
        const plainText = (note.content || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        const preview = plainText.substring(0, 150);
        const date = new Date(note.modifiedAt);
        const isLiveNote = note._isCollabNote || this._isCollabNoteId(note.id);
        div.innerHTML = `
            <div class="note-item-title">${this.escapeHtml(note.title)}</div>
            <div class="note-item-preview">${this.escapeHtml(preview)}${preview.length === 150 ? '...' : ''}</div>
            <div class="note-item-date">${isLiveNote ? '<span class="note-live-dot"></span>' : ''}${this.formatDate(date)}</div>
        `;
        div.addEventListener('click', () => {
            this.selectNote(note.id);
            if (this.isMobile()) this.closeMobileSidebar();
        });
        return div;
    }
    renderNotesCards() {
        const notesListDisplay = document.getElementById('notesListDisplay');
        const noNotesContainer = document.getElementById('noNotesContainer');
        if (!notesListDisplay) return;
        notesListDisplay.innerHTML = '';
        notesListDisplay.removeAttribute('aria-busy');
        if (this.notes.length === 0) {
            notesListDisplay.style.display = 'none';
            noNotesContainer.style.display = 'flex';
            return;
        }
        notesListDisplay.style.display = 'grid';
        noNotesContainer.style.display = 'none';
        const colorClasses = ['pink', 'blue', 'green', 'yellow', 'purple'];
        this.notes.forEach((note, index) => {
            const card = document.createElement('div');
            card.className = 'note-card';
            card.dataset.noteId = note.id;
            if (note.color && note.color !== '#ffffff') {
                const colorIndex = this.getColorClassFromHex(note.color);
                if (colorIndex !== -1) {
                    card.classList.add(colorClasses[colorIndex]);
                }
            }
            const plainText = (note.content || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
            const preview = plainText.substring(0, 100);
            const date = new Date(note.modifiedAt);
            const formattedDate = this.formatDate(date);
            const title = note.title || 'Untitled Note';
            card.innerHTML = `
                <h4 class="note-card-title">${this.escapeHtml(title)}</h4>
                <p class="note-card-preview">${this.escapeHtml(preview)}</p>
                <p class="note-card-date">${formattedDate}</p>
            `;
            card.addEventListener('click', () => {
                this.selectNote(note.id);
            });
            notesListDisplay.appendChild(card);
        });
        this._updateLeaveButtonVisibility();
    }
    getColorClassFromHex(hex) {
        const colorMap = {
            '#ffe4e1': 0,
            '#e6f3ff': 1,
            '#e8f5e8': 2,
            '#fff9e6': 3,
            '#f3e6ff': 4
        };
        return colorMap[hex] !== undefined ? colorMap[hex] : -1;
    }
    showWelcomeScreenIfNeeded() {
        const hasNotes = this.notes.length > 0;
        const welcomeScreen = document.getElementById('welcomeScreen');
        const editorHeader = document.querySelector('.editor-header');
        const editorContent = document.querySelector('.editor-content');
        const statusbar = document.getElementById('editorStatusbar');
        const ribbon = document.querySelector('.ribbon');
        const sidebar = document.querySelector('.sidebar');
        const editorArea = document.querySelector('.editor-area');
        if (hasNotes && this.currentNoteId) {
            welcomeScreen.classList.add('hidden');
            editorHeader.style.display = 'flex';
            editorContent.style.display = 'flex';
            if (statusbar) statusbar.style.display = '';
            document.body.classList.remove('no-active-note');
            if (ribbon) { ribbon.classList.remove('entering'); void ribbon.offsetWidth; ribbon.classList.add('entering'); }
            if (sidebar) sidebar.classList.remove('appearing');
            if (editorArea) { editorArea.classList.remove('appearing'); void editorArea.offsetWidth; editorArea.classList.add('appearing'); }
        } else {
            welcomeScreen.classList.remove('hidden');
            editorHeader.style.display = 'none';
            editorContent.style.display = 'none';
            if (statusbar) statusbar.style.display = 'none';
            document.body.classList.add('no-active-note');
            this.currentNoteId = null;
            if (ribbon) ribbon.classList.remove('entering');
            if (sidebar) sidebar.classList.remove('appearing');
            if (editorArea) editorArea.classList.remove('appearing');
            this._setOwnerOnlyButtonsVisible(true);
            this._updateLeaveButtonVisibility();
            this.renderNotesCards();

        }
        this.updateRibbonAvailability();
    }
    insertTable() { this.saveSelection(); this.showTableModal(); }
    insertTodo() {
        const editor = document.getElementById('textEditor');
        if (!editor) return;
        const selection = window.getSelection();
        let useRange = null;
        if (selection && selection.rangeCount > 0) {
            const r = selection.getRangeAt(0);
            if (editor.contains(r.commonAncestorContainer)) {
                useRange = r;
            }
        }
        if (!useRange && this.savedSelection &&
            editor.contains(this.savedSelection.commonAncestorContainer)) {
            editor.focus();
            const sel2 = window.getSelection();
            sel2.removeAllRanges();
            sel2.addRange(this.savedSelection.cloneRange());
            useRange = sel2.getRangeAt(0);
        }
        const div = document.createElement('div');
        div.className = 'todo-item';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'todo-checkbox';
        const label = document.createElement('span');
        label.className = 'todo-label';
        label.textContent = ' ';
        div.appendChild(checkbox);
        div.appendChild(label);
        if (useRange) {
            let node = useRange.commonAncestorContainer;
            let existingTodo = null;
            while (node && node !== editor) {
                if (node.nodeType === 1 && node.classList && node.classList.contains('todo-item')) {
                    existingTodo = node;
                    break;
                }
                node = node.parentNode;
            }
            if (existingTodo) {
                if (existingTodo.nextSibling) {
                    existingTodo.parentNode.insertBefore(div, existingTodo.nextSibling);
                } else {
                    existingTodo.parentNode.appendChild(div);
                }
            } else {
                useRange.deleteContents();
                useRange.insertNode(div);
            }
        } else {
            editor.focus();
            editor.appendChild(div);
        }
        const newRange = document.createRange();
        newRange.selectNodeContents(label);
        newRange.collapse(false);
        const sel3 = window.getSelection();
        sel3.removeAllRanges();
        sel3.addRange(newRange);
        this.updateNoteContent();
    }
    insertImage(file) {
        const editor = document.getElementById('textEditor');
        if (!file || !editor) return;
        if (!file.type.startsWith('image/')) {
            this.showToast('Please select an image file.');
            return;
        }
        const maxSize = 25 * 1024 * 1024;
        if (file.size > maxSize) {
            this.showToast('Image too large. Please use images under 25 MB.');
            return;
        }
        const reader = new FileReader();
        reader.onload = (e) => {
            const dataUrl = e.target.result;
            const img = `<img src="${dataUrl}" alt="${file.name}" style="max-width:100%;height:auto;border-radius:6px;">`;
            this.restoreSelection();
            const sel = window.getSelection();
            if (sel && sel.rangeCount > 0 && editor.contains(sel.getRangeAt(0).commonAncestorContainer)) {
                this.executeCommand('insertHTML', img);
            } else {
                editor.focus();
                this.executeCommand('insertHTML', img);
            }
            this.updateNoteContent();
        };
        reader.onerror = () => { this.showToast('Failed to read image file.'); };
        reader.readAsDataURL(file);
    }
    setupImageDragDrop() {
        const editor = document.getElementById('textEditor');
        if (!editor) return;
        editor.addEventListener('dragover', (e) => {
            if (e.dataTransfer && Array.from(e.dataTransfer.items).some(i => i.kind === 'file' && i.type.startsWith('image/'))) {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
                editor.classList.add('drag-over');
            }
        });
        editor.addEventListener('dragleave', (e) => {
            if (!editor.contains(e.relatedTarget)) {
                editor.classList.remove('drag-over');
            }
        });
        editor.addEventListener('drop', (e) => {
            editor.classList.remove('drag-over');
            const files = e.dataTransfer && e.dataTransfer.files;
            if (!files) return;
            let handled = false;
            Array.from(files).forEach(file => {
                if (file.type.startsWith('image/')) {
                    handled = true;
                    e.preventDefault();
                    e.stopPropagation();
                    this.insertImage(file);
                }
            });
        });
    }
    initTableKit() {

        const editor = document.getElementById('textEditor');
        if (!editor || !window.EMTableKit) return;
        window.EMTableKit.attach({
            root: editor,
            minColWidth: 32,
            onChange: () => this.updateNoteContent(),
            onSync: (table) => {
                const ctl = this._tableToolbarCtl;
                if (!ctl) return;
                if (!table) ctl.hide();
                else if (ctl.activeCell && document.contains(ctl.activeCell)) ctl.reposition();
            },
            isEditable: () => {

                return !this.isViewOnly && !this.isDrawMode && editor.contentEditable === 'true';
            }
        });
    }
    setupStatusBar() {
        const editor = document.getElementById('textEditor');
        if (!editor) return;
        const update = () => this.updateStatusBar();
        editor.addEventListener('keyup', update);
        editor.addEventListener('mouseup', update);
        editor.addEventListener('input', update);
        editor.addEventListener('focus', update);
        document.addEventListener('selectionchange', () => {
            const sel = window.getSelection();
            if (sel && sel.rangeCount > 0 && editor.contains(sel.getRangeAt(0).commonAncestorContainer)) {
                update();
            }
        });
        this.updateStatusBar();
    }
    updateStatusBar() {
        const editor = document.getElementById('textEditor');
        const lineEl = document.getElementById('statbar-line');
        const wordsEl = document.getElementById('statbar-words');
        const charsEl = document.getElementById('statbar-chars');
        if (!editor || !lineEl || !wordsEl || !charsEl) return;
        const text = editor.innerText || '';
        const words = text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0;
        const chars = text.replace(/\r/g, '').length;
        let line = 1, col = 1;
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && editor.contains(sel.getRangeAt(0).commonAncestorContainer)) {
            const range = sel.getRangeAt(0);
            const pre = range.cloneRange();
            pre.selectNodeContents(editor);
            pre.setEnd(range.endContainer, range.endOffset);
            const frag = pre.cloneContents();
            const tmp = document.createElement('div');
            tmp.appendChild(frag);
            const before = tmp.innerText || '';
            const lines = before.split(/\n/);
            line = lines.length;
            col = lines[lines.length - 1].length + 1;
        }
        lineEl.textContent = `Ln ${line}, Col ${col}`;
        wordsEl.textContent = `${words} word${words === 1 ? '' : 's'}`;
        charsEl.textContent = `${chars} character${chars === 1 ? '' : 's'}`;
    }
    setupImageInteractions() {
        const editor = document.getElementById('textEditor');
        if (!editor) return;
        editor.addEventListener('click', (e) => {
            const img = e.target && e.target.tagName === 'IMG' ? e.target : null;
            editor.querySelectorAll('.img-resize-wrapper.selected').forEach(w => {
                if (w !== (img && img.parentElement)) w.classList.remove('selected');
            });
            editor.querySelectorAll('img.img-selected').forEach(i => {
                if (i !== img) i.classList.remove('img-selected');
            });
            if (!img) return;
            this._wrapImageForResize(img);
            const wrap = img.parentElement;
            if (wrap && wrap.classList.contains('img-resize-wrapper')) {
                wrap.classList.add('selected');
            }
            img.classList.add('img-selected');
        });
    }
    _wrapImageForResize(img) {
        if (!img) return;
        let wrapper = img.parentElement;
        if (wrapper && wrapper.classList.contains('img-resize-wrapper')) return wrapper;
        wrapper = document.createElement('span');
        wrapper.className = 'img-resize-wrapper';
        wrapper.contentEditable = 'false';
        img.parentNode.insertBefore(wrapper, img);
        wrapper.appendChild(img);
        const handle = document.createElement('span');
        handle.className = 'img-resize-handle';
        wrapper.appendChild(handle);
        let resizing = false, sX = 0, sY = 0, sW = 0, sH = 0, ar = 1;
        handle.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            resizing = true;
            sX = e.clientX; sY = e.clientY;
            sW = img.offsetWidth; sH = img.offsetHeight;
            ar = sW / Math.max(1, sH);
            document.body.style.userSelect = 'none';
            document.body.style.cursor = 'se-resize';
        });
        const moveH = (e) => {
            if (!resizing) return;
            const dx = e.clientX - sX;
            const newW = Math.max(40, sW + dx);
            const newH = Math.max(40, Math.round(newW / ar));
            img.style.width = newW + 'px';
            img.style.height = newH + 'px';
            img.style.maxWidth = 'none';
        };
        const upH = () => {
            if (!resizing) return;
            resizing = false;
            document.body.style.userSelect = '';
            document.body.style.cursor = '';
            this.updateNoteContent();
        };
        document.addEventListener('mousemove', moveH);
        document.addEventListener('mouseup', upH);
        img.draggable = true;
        img.addEventListener('dragstart', (e) => {
            if (e.dataTransfer) {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', '');
            }
            this._draggingImg = img;
        });
        img.addEventListener('dragend', () => { this._draggingImg = null; });
        const editor = document.getElementById('textEditor');
        if (editor && !editor.dataset.imgDropWired) {
            editor.dataset.imgDropWired = '1';
            editor.addEventListener('dragover', (e) => {
                if (this._draggingImg) e.preventDefault();
            });
            editor.addEventListener('drop', (e) => {
                if (!this._draggingImg) return;
                e.preventDefault();
                const img = this._draggingImg;
                const wrap = img.parentElement && img.parentElement.classList.contains('img-resize-wrapper')
                    ? img.parentElement : img;
                let range = null;
                if (document.caretRangeFromPoint) {
                    range = document.caretRangeFromPoint(e.clientX, e.clientY);
                } else if (document.caretPositionFromPoint) {
                    const p = document.caretPositionFromPoint(e.clientX, e.clientY);
                    if (p) { range = document.createRange(); range.setStart(p.offsetNode, p.offset); }
                }
                const originalParent = wrap.parentNode;
                const originalSibling = wrap.nextSibling;
                if (range) {
                    if (originalParent) originalParent.removeChild(wrap);
                    range.insertNode(wrap);
                    this.updateNoteContent();
                } else if (originalParent) {
                    originalParent.insertBefore(wrap, originalSibling);
                }
                this._draggingImg = null;
            });
        }
        return wrapper;
    }
    showTableModal() {
        const modal = document.getElementById('tableModal');
        const cancelBtn = document.getElementById('tableModalCancel');
        const createBtn = document.getElementById('tableModalCreate');
        const grid = document.getElementById('tableGrid');
        const label = document.getElementById('tableGridLabel');
        if (!modal || !cancelBtn || !createBtn) return;
        this._tableDims = { rows: 2, cols: 2 };
        const cleanup = () => {
            modal.classList.remove('show');
            cancelBtn.removeEventListener('click', cleanup);
            createBtn.removeEventListener('click', handleCreate);
            modal.removeEventListener('click', handleBackdrop);
            document.removeEventListener('keydown', handleEscape);
        };
        const insertAt = (rows, cols) => { this.createTable(rows, cols); cleanup(); };
        const handleCreate = () => {
            if (this._tableDims && this._tableDims.rows > 0 && this._tableDims.cols > 0) {
                insertAt(this._tableDims.rows, this._tableDims.cols);
            }
        };
        const updateHover = () => {
            if (!grid) return;
            for (let i = 0; i < grid.children.length; i++) {
                const r = parseInt(grid.children[i].dataset.r, 10);
                const c = parseInt(grid.children[i].dataset.c, 10);
                grid.children[i].classList.toggle('hover', r <= this._tableDims.rows && c <= this._tableDims.cols);
            }
            if (label) label.textContent = this._tableDims.rows + ' × ' + this._tableDims.cols;
        };

        if (grid) {
            grid.innerHTML = '';
            const MAX = 8;
            for (let r = 1; r <= MAX; r++) {
                for (let c = 1; c <= MAX; c++) {
                    const cell = document.createElement('div');
                    cell.className = 'table-grid-cell';
                    cell.dataset.r = r;
                    cell.dataset.c = c;
                    cell.addEventListener('mouseenter', () => {
                        this._tableDims = { rows: r, cols: c };
                        updateHover();
                    });
                    cell.addEventListener('click', () => insertAt(r, c));
                    grid.appendChild(cell);
                }
            }
        }
        updateHover();
        modal.classList.add('show');
        const handleBackdrop = (e) => { if (e.target === modal) cleanup(); };
        const handleEscape = (e) => { if (e.key === 'Escape') cleanup(); };
        cancelBtn.addEventListener('click', cleanup);
        createBtn.addEventListener('click', handleCreate);
        modal.addEventListener('click', handleBackdrop);
        document.addEventListener('keydown', handleEscape);
    }
    createTable(rows, cols) {
        let tableHTML = '<table>';
        tableHTML += '<tr>';
        for (let j = 0; j < cols; j++) tableHTML += '<th> </th>';
        tableHTML += '</tr>';
        for (let i = 1; i < rows; i++) {
            tableHTML += '<tr>';
            for (let j = 0; j < cols; j++) tableHTML += '<td> </td>';
            tableHTML += '</tr>';
        }
        tableHTML += '</table><br>';
        this.restoreSelection();
        this.executeCommand('insertHTML', tableHTML);
    }
    setupDrawing() {
        const canvas = document.getElementById('drawingCanvas');
        if (!canvas) return;
        this.drawCtx = canvas.getContext('2d');
        this.drawCtx.imageSmoothingEnabled = true;
        this.drawCtx.imageSmoothingQuality = 'high';
        this.isDrawMode = false;
        this.isDrawing = false;
        this.drawTool = 'pen';
        this.drawColor = '#000000';
        this.drawSize = 2;
        this._drawingMeta = null;
        // Drawing is an overlay of vector strokes in editor content-box
        // coordinates (see _eventToContentXY), persisted per note as
        // note.drawingStrokes — never baked into the note content as an
        // image. The overlay canvas covers the editor viewport and is
        // re-rendered offset by the editor's scroll position, so ink
        // stays anchored to the text it was drawn over while the whole
        // (scrollable) note remains drawable.
        this.drawStrokes = [];
        this._currentStroke = null;
        this._drawRenderQueued = false;
        canvas.addEventListener('pointerdown', (e) => this.startDraw(e));
        canvas.addEventListener('pointermove', (e) => this.drawLine(e));
        canvas.addEventListener('pointerup', () => this.endDraw());
        canvas.addEventListener('pointercancel', () => this.endDraw());
        canvas.addEventListener('wheel', (e) => {
            if (!this.isDrawMode) return;
            e.preventDefault();
            const scroller = this._drawScroller();
            if (!scroller) return;
            const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? (scroller.clientHeight || 400) : 1;
            scroller.scrollTop += e.deltaY * unit;
            scroller.scrollLeft += e.deltaX * unit;
        }, { passive: false });
        const drawEditor = document.getElementById('textEditor');
        if (drawEditor) {
            drawEditor.addEventListener('scroll', () => this._queueDrawRender(), { passive: true });
            // Zen mode scrolls .editor-area instead of the editor.
            const drawArea = drawEditor.closest ? drawEditor.closest('.editor-area') : null;
            if (drawArea) drawArea.addEventListener('scroll', () => this._queueDrawRender(), { passive: true });
            if (window.ResizeObserver) {
                new ResizeObserver(() => {
                    if (this.isDrawMode || (this.drawStrokes && this.drawStrokes.length)) this._sizeDrawCanvas();
                }).observe(drawEditor);
            }
        }
        window.addEventListener('resize', () => {
            if (this.isDrawMode || (this.drawStrokes && this.drawStrokes.length)) this._sizeDrawCanvas();
        });
        const penBtn = document.getElementById('drawPenBtn');
        const eraserBtn = document.getElementById('drawEraserBtn');
        const clearBtn = document.getElementById('drawClearBtn');
        const doneBtn = document.getElementById('drawDoneBtn');
        const colorSection = document.querySelector('.draw-color-section');
        const colorDivider = colorSection ? colorSection.previousElementSibling : null;
        if (penBtn) penBtn.addEventListener('click', () => {
            this.drawTool = 'pen';
            penBtn.classList.add('active');
            if (eraserBtn) eraserBtn.classList.remove('active');
            if (colorSection) colorSection.classList.remove('eraser-hidden');
            if (colorDivider && colorDivider.classList.contains('color-divider')) colorDivider.classList.remove('eraser-hidden');
            if (canvas) canvas.classList.remove('eraser-active');
        });
        if (eraserBtn) eraserBtn.addEventListener('click', () => {
            this.drawTool = 'eraser';
            eraserBtn.classList.add('active');
            if (penBtn) penBtn.classList.remove('active');
            if (colorSection) colorSection.classList.add('eraser-hidden');
            if (colorDivider && colorDivider.classList.contains('color-divider')) colorDivider.classList.add('eraser-hidden');
            if (canvas) canvas.classList.add('eraser-active');
        });
        if (clearBtn) clearBtn.addEventListener('click', () => {
            // Clear only the current mode's layer (editor doodles vs Zen
            // doodles are independent).
            const layer = this._drawLayer();
            this.drawStrokes = (this.drawStrokes || []).filter(s =>
                ((s && s.mode === 'zen') ? 'zen' : 'editor') !== layer);
            this._currentStroke = null;
            this.isDrawing = false;
            this._renderDrawStrokes();
            this._persistDrawingStrokes();
            this._syncDrawCanvasVisibility();
        });
        if (doneBtn) doneBtn.addEventListener('click', () => this.finishDrawing());
        const colorPresets = document.getElementById('drawColorPresets');
        if (colorPresets) {
            colorPresets.addEventListener('click', (e) => {
                const swatch = e.target.closest('.draw-color-swatch');
                if (swatch) {
                    this.drawColor = swatch.dataset.color;
                    colorPresets.querySelectorAll('.draw-color-swatch').forEach(s => s.classList.remove('active'));
                    swatch.classList.add('active');
                }
            });
        }
        const colorPicker = document.getElementById('drawColorPicker');
        if (colorPicker) {
            colorPicker.addEventListener('input', () => {
                this.drawColor = colorPicker.value;
                if (colorPresets) colorPresets.querySelectorAll('.draw-color-swatch').forEach(s => s.classList.remove('active'));
            });
        }
        const toolbar = document.getElementById('drawToolbar');
        if (toolbar) {
            toolbar.addEventListener('click', (e) => {
                const sizeBtn = e.target.closest('.draw-size-btn');
                if (sizeBtn) {
                    this.drawSize = parseInt(sizeBtn.dataset.size);
                    toolbar.querySelectorAll('.draw-size-btn').forEach(b => b.classList.remove('active'));
                    sizeBtn.classList.add('active');
                    const slider = document.getElementById('drawThickness');
                    if (slider) slider.value = this.drawSize;
                }
            });
        }
    }
    _drawEditor() {
        return document.getElementById('textEditor');
    }
    // Which element actually scrolls the note: the editor itself in
    // normal mode; .editor-area in Zen mode, where the editor becomes
    // overflow:visible / height:auto and its padding centers the column.
    _drawScroller() {
        const editor = this._drawEditor();
        if (!editor) return null;
        if (document.body.classList.contains('notes-zen')) {
            const area = editor.closest ? editor.closest('.editor-area') : null;
            if (area) return area;
        }
        return editor;
    }
    // Drawings are layered by view mode: strokes drawn in the normal
    // editor ("cute" doodles) only show in the normal editor, and
    // strokes drawn in Zen ("scary" doodles) only show in Zen. Strokes
    // saved before layers existed have no mode and count as editor.
    _drawLayer() {
        return document.body.classList.contains('notes-zen') ? 'zen' : 'editor';
    }
    _visibleDrawStrokes() {
        const layer = this._drawLayer();
        return (this.drawStrokes || []).filter(s =>
            s === this._currentStroke || ((s && s.mode === 'zen') ? 'zen' : 'editor') === layer);
    }
    _syncDrawCanvasVisibility() {
        const canvas = document.getElementById('drawingCanvas');
        if (!canvas) return;
        const show = this.isDrawMode || this._visibleDrawStrokes().length > 0;
        canvas.style.display = show ? 'block' : 'none';
        if (show) this._sizeDrawCanvas();
    }
    _sizeDrawCanvas() {
        const canvas = document.getElementById('drawingCanvas');
        const editor = this._drawEditor();
        if (!canvas || !editor || !this.drawCtx) return;
        const dprCap = window.devicePixelRatio || 1;
        const maxDev = 15000;
        const cssW = Math.min(editor.clientWidth, Math.floor(maxDev / dprCap));
        const cssH = Math.min(editor.clientHeight, Math.floor(maxDev / dprCap));
        if (!cssW || !cssH) return;
        canvas.style.left = (editor.offsetLeft + editor.clientLeft) + 'px';
        canvas.style.top = (editor.offsetTop + editor.clientTop) + 'px';
        const dpr = window.devicePixelRatio || 1;
        const w = Math.max(1, Math.round(cssW * dpr));
        const h = Math.max(1, Math.round(cssH * dpr));
        if (canvas.width !== w || canvas.height !== h || canvas.style.width !== cssW + 'px' || canvas.style.height !== cssH + 'px') {
            canvas.width = w;
            canvas.height = h;
            canvas.style.width = cssW + 'px';
            canvas.style.height = cssH + 'px';
            this._drawCssW = cssW;
            this._drawCssH = cssH;
            this._drawDpr = dpr;
        }
        this._renderDrawStrokes();
    }
    _queueDrawRender() {
        if (this._drawRenderQueued) return;
        this._drawRenderQueued = true;
        requestAnimationFrame(() => {
            this._drawRenderQueued = false;
            this._renderDrawStrokes();
        });
    }
    _applyStrokeStyle(ctx, stroke) {
        const eraser = stroke.tool === 'eraser';
        ctx.globalCompositeOperation = eraser ? 'destination-out' : 'source-over';
        ctx.strokeStyle = stroke.color || '#000000';
        ctx.fillStyle = eraser ? '#000000' : (stroke.color || '#000000');
        ctx.lineWidth = eraser ? (stroke.size || 2) * 5 : (stroke.size || 2);
    }
    _drawStrokePath(ctx, stroke) {
        const pts = stroke.pts;
        if (!pts || !pts.length) return;
        this._applyStrokeStyle(ctx, stroke);
        if (pts.length === 1) {
            ctx.beginPath();
            ctx.arc(pts[0][0], pts[0][1], Math.max(0.5, ctx.lineWidth / 2), 0, Math.PI * 2);
            ctx.fill();
            return;
        }
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        if (pts.length === 2) {
            ctx.lineTo(pts[1][0], pts[1][1]);
        } else {
            for (let i = 1; i < pts.length - 1; i++) {
                const mx = (pts[i][0] + pts[i + 1][0]) / 2;
                const my = (pts[i][1] + pts[i + 1][1]) / 2;
                ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
            }
            const last = pts[pts.length - 1];
            ctx.lineTo(last[0], last[1]);
        }
        ctx.stroke();
    }
    _renderDrawStrokes() {
        const canvas = document.getElementById('drawingCanvas');
        const editor = this._drawEditor();
        if (!canvas || !editor || !this.drawCtx) return;
        const cssW = this._drawCssW || canvas.clientWidth;
        const cssH = this._drawCssH || canvas.clientHeight;
        if (!cssW || !cssH) return;
        // Hidden canvas has no layout rect; skip rendering (showing it
        // via _syncDrawCanvasVisibility re-renders with valid rects).
        const preRect = canvas.getBoundingClientRect();
        if (!preRect.width && !preRect.height) return;
        const dpr = this._drawDpr || window.devicePixelRatio || 1;
        const ctx = this.drawCtx;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);
        const visibleStrokes = this._visibleDrawStrokes();
        if (!visibleStrokes.length) return;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        // Strokes live in editor content-box coordinates (origin at the
        // text area, NOT the padding box), so they stay over the same
        // text when padding/layout changes (e.g. Zen mode's centered
        // column). Map content-box -> canvas pixels with live rects:
        // - normal mode: canvas is a viewport layer, editor scrolls
        //   internally (editor.scroll* shifts the mapping);
        // - Zen mode: canvas scrolls together with the editor inside
        //   .editor-area (editor.scroll* stays 0, rects move together,
        //   so the rect delta term stays ~0 at any scroll position).
        const edRect = editor.getBoundingClientRect();
        const cRect = canvas.getBoundingClientRect();
        const cs = window.getComputedStyle(editor);
        const padL = parseFloat(cs.paddingLeft) || 0;
        const padT = parseFloat(cs.paddingTop) || 0;
        const baseX = (edRect.left + editor.clientLeft - cRect.left) + padL - editor.scrollLeft;
        const baseY = (edRect.top + editor.clientTop - cRect.top) + padT - editor.scrollTop;
        ctx.setTransform(dpr, 0, 0, dpr, baseX * dpr, baseY * dpr);
        // In Zen the text column is centered with wide padding; keep ink
        // confined to the column itself instead of spilling into the
        // side margins. (Normal mode keeps the old margin behaviour.)
        const isZen = this._drawLayer() === 'zen';
        if (isZen) {
            const padR = parseFloat(cs.paddingRight) || 0;
            const padB = parseFloat(cs.paddingBottom) || 0;
            const contentW = Math.max(0, editor.clientWidth - padL - padR);
            const contentH = Math.max(0, editor.clientHeight - padT - padB);
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, contentW, contentH);
            ctx.clip();
        }
        for (const stroke of visibleStrokes) this._drawStrokePath(ctx, stroke);
        if (isZen) ctx.restore();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    toggleDrawMode() {
        this.isDrawMode = !this.isDrawMode;
        const canvas = document.getElementById('drawingCanvas');
        const toolbar = document.getElementById('drawToolbar');
        const textEditor = document.getElementById('textEditor');
        const drawBtn = document.getElementById('drawBtn');
        if (this.isDrawMode) {
            if (canvas) { canvas.style.touchAction = 'none'; }
            this._syncDrawCanvasVisibility();
            if (canvas) { canvas.style.pointerEvents = 'all'; }
            if (textEditor) { textEditor.contentEditable = 'false'; }
            if (toolbar) toolbar.classList.add('visible');
            if (drawBtn) drawBtn.classList.add('active');
        } else {
            if (this.isDrawing) this.endDraw();
            this._persistDrawingStrokes();
            if (canvas) {
                canvas.style.pointerEvents = 'none';
                canvas.style.touchAction = '';
            }
            if (textEditor) { textEditor.contentEditable = 'true'; }
            if (toolbar) toolbar.classList.remove('visible');
            if (drawBtn) drawBtn.classList.remove('active');
            this._syncDrawCanvasVisibility();
        }
    }
    finishDrawing() { if (this.isDrawMode) this.toggleDrawMode(); }
    _eventToContentXY(e) {
        // Inverse of _renderDrawStrokes' mapping: returns coordinates in
        // the editor's content box (origin inside the padding), using
        // live rects so it is correct in normal mode (editor scrolls)
        // and Zen mode (editor-area scrolls, editor rect moves).
        const editor = this._drawEditor();
        const edRect = editor.getBoundingClientRect();
        const cs = window.getComputedStyle(editor);
        const padL = parseFloat(cs.paddingLeft) || 0;
        const padT = parseFloat(cs.paddingTop) || 0;
        let x = e.clientX - edRect.left - editor.clientLeft - padL + editor.scrollLeft;
        let y = e.clientY - edRect.top - editor.clientTop - padT + editor.scrollTop;
        if (this._drawLayer() === 'zen') {
            // Confine Zen ink to the centered text column (mirrors the
            // render clip in _renderDrawStrokes).
            const padR = parseFloat(cs.paddingRight) || 0;
            const padB = parseFloat(cs.paddingBottom) || 0;
            const contentW = Math.max(0, editor.clientWidth - padL - padR);
            const contentH = Math.max(0, editor.clientHeight - padT - padB);
            x = Math.min(Math.max(x, 0), contentW);
            y = Math.min(Math.max(y, 0), contentH);
        } else {
            x = Math.min(Math.max(x, -padL), Math.max(0, editor.scrollWidth - padL));
            y = Math.min(Math.max(y, -padT), Math.max(0, editor.scrollHeight - padT));
        }
        return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
    }
    startDraw(e) {
        if (!this.isDrawMode || !this.drawCtx) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (e.cancelable) e.preventDefault();
        const canvas = document.getElementById('drawingCanvas');
        try {
            if (canvas && e.pointerId != null && canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
        } catch (_) {}
        const { x, y } = this._eventToContentXY(e);
        if (!this.drawStrokes) this.drawStrokes = [];
        const stroke = {
            tool: this.drawTool === 'eraser' ? 'eraser' : 'pen',
            mode: this._drawLayer(),
            color: this.drawColor || '#000000',
            size: this.drawSize || 2,
            pts: [[x, y]]
        };
        this.drawStrokes.push(stroke);
        this._currentStroke = stroke;
        this.isDrawing = true;
        this._queueDrawRender();
    }
    drawLine(e) {
        if (!this.isDrawMode || !this.isDrawing || !this._currentStroke) return;
        const { x, y } = this._eventToContentXY(e);
        const pts = this._currentStroke.pts;
        const last = pts[pts.length - 1];
        if (Math.hypot(x - last[0], y - last[1]) < 1) return;
        pts.push([x, y]);
        this._queueDrawRender();
    }
    endDraw() {
        if (!this.isDrawing) return;
        this.isDrawing = false;
        this._currentStroke = null;
        this._queueDrawRender();
        this._persistDrawingStrokes();
    }
    _getDrawingMeta(note) {
        if (!note || !note.drawing) return null;
        if (typeof note.drawing === 'string') {
            return { dataUrl: note.drawing, x: 0, y: 0, w: null, h: null };
        }
        return note.drawing;
    }
    _persistDrawingStrokes() {
        if (!this.currentNoteId) return;
        const note = this.notes.find(n => n.id === this.currentNoteId);
        if (this.collabMode && this.collabNoteVisible) {
            this.collabNoteData = this.collabNoteData || {};
            this.collabNoteData.drawingStrokes = this.drawStrokes;
            this.collabNoteData.drawingStrokesV = 2;
            this.collabNoteData.modifiedAt = new Date().toISOString();
            if (note) {
                note.drawingStrokes = this.drawStrokes;
                note.drawingStrokesV = 2;
                note.modifiedAt = this.collabNoteData.modifiedAt;
            }
            this._debouncedCollabPush();
            return;
        }
        if (!note) return;
        note.drawingStrokes = this.drawStrokes;
        note.drawingStrokesV = 2;
        note.modifiedAt = new Date().toISOString();
        this.debouncedSave();
    }
    _sanitizeDrawStrokes(v) {
        if (!Array.isArray(v)) return [];
        const out = [];
        for (const s of v) {
            if (!s || !Array.isArray(s.pts) || !s.pts.length) continue;
            const pts = [];
            for (const p of s.pts) {
                if (!Array.isArray(p) || p.length < 2) continue;
                const x = Number(p[0]);
                const y = Number(p[1]);
                if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
                pts.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
            }
            if (!pts.length) continue;
            out.push({
                tool: s.tool === 'eraser' ? 'eraser' : 'pen',
                mode: s.mode === 'zen' ? 'zen' : 'editor',
                color: (typeof s.color === 'string' && s.color) ? s.color : '#000000',
                size: Math.min(50, Math.max(1, Number(s.size) || 2)),
                pts
            });
        }
        return out;
    }
    // Strokes saved before content-box anchoring were stored in
    // padding-box coordinates (normal-mode padding was 24px); shift
    // them into content-box coordinates once.
    _migrateDrawStrokes(strokes) {
        for (const s of strokes) {
            s.pts = s.pts.map(p => [Math.round((p[0] - 24) * 10) / 10, Math.round((p[1] - 24) * 10) / 10]);
        }
        return strokes;
    }
    saveDrawing() {
        this._persistDrawingStrokes();
    }
    _uriClean(v) {
        try {
            return decodeURIComponent(encodeURIComponent(v));
        } catch (e) { return ''; }
    }

    _urlToCodes(s) {
        const codes = [];
        for (let i = 0; i < s.length; i++) codes.push(s.charCodeAt(i));
        return codes;
    }
    _codesToUrl(codes) {
        let out = '';
        for (let i = 0; i < codes.length; i++) out += String.fromCharCode(codes[i]);
        return out;
    }

    _noteSafeImageSrc(u) {
        const v = String(u || '').trim();
        if (!v) return '';
        if (v.startsWith('data:image/')) {
            try {
                const comma = v.indexOf(',');
                const bytes = Uint8Array.from(atob(v.slice(comma + 1)), (ch) => ch.charCodeAt(0));
                return this._codesToUrl(this._urlToCodes(this._uriClean(URL.createObjectURL(new Blob([bytes], { type: v.slice(5, comma) || 'image/png' })))));
            } catch (e) { return ''; }
        }
        if (v.startsWith('https://') || v.startsWith('http://') || v.startsWith('blob:')) return this._codesToUrl(this._urlToCodes(this._uriClean(v)));
        if (!/^[a-zA-Z][a-zA-Z0-9+.\-]*:/.test(v) && !v.startsWith('//')) return this._codesToUrl(this._urlToCodes(this._uriClean(v)));
        return '';
    }
    loadDrawing() {
        const note = this.currentNoteId ? this.notes.find(n => n.id === this.currentNoteId) : null;
        this.drawStrokes = note ? this._sanitizeDrawStrokes(note.drawingStrokes) : [];
        if (note && note.drawingStrokes && note.drawingStrokes.length && note.drawingStrokesV !== 2) {
            this.drawStrokes = this._migrateDrawStrokes(this.drawStrokes);
            note.drawingStrokes = this.drawStrokes;
            note.drawingStrokesV = 2;
            this.debouncedSave();
        }
        this._currentStroke = null;
        this.isDrawing = false;
        this._drawingMeta = null;
        this._syncDrawCanvasVisibility();
        if (!note) return;
        // Legacy: drawings saved by the old boxed-canvas code as an image
        // (note.drawing) are migrated into the note content once, as
        // before. New drawings are overlay strokes (note.drawingStrokes)
        // and are never baked into the content as an image.
        const meta = this._getDrawingMeta(note);
        if (meta && meta.dataUrl) {
            const editor = document.getElementById('textEditor');
            if (editor) {
                const img = document.createElement('img');
                const du = String(meta.dataUrl || '').trim();

                img.src = this._noteSafeImageSrc(du);
                img.alt = 'drawing';
                img.style.maxWidth = '100%';
                img.style.height = 'auto';
                img.style.borderRadius = '6px';
                img.setAttribute('data-drawing', '1');
                editor.appendChild(img);
            }
            note.drawing = null;
            this.updateNoteContent();
        }
    }
    zoomIn() {
        const editor = document.getElementById('textEditor');
        editor.style.fontSize = (parseFloat(getComputedStyle(editor).fontSize) * 1.1) + 'px';
    }
    zoomOut() {
        const editor = document.getElementById('textEditor');
        editor.style.fontSize = (parseFloat(getComputedStyle(editor).fontSize) * 0.9) + 'px';
    }
    generateId() {
        return 'note_' + Date.now() + '_' + this.generateSecureId(9);
    }
    generateSecureId(length = 16) {
        const arr = new Uint8Array(Math.ceil(length / 2));
        crypto.getRandomValues(arr);
        return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('').slice(0, length);
    }
    formatDate(date) {
        const now = new Date();
        const diff = now - date;
        const seconds = Math.floor(diff / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);
        const days = Math.floor(hours / 24);
        if (days > 0) return date.toLocaleDateString();
        if (hours > 0) return `${hours} hour${hours !== 1 ? 's' : ''} ago`;
        if (minutes > 0) return `${minutes} minute${minutes !== 1 ? 's' : ''} ago`;
        return 'Just now';
    }
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    hexToRgba(hex, opacity) {
        hex = hex.replace('#', '');
        const r = parseInt(hex.substring(0, 2), 16);
        const g = parseInt(hex.substring(2, 4), 16);
        const b = parseInt(hex.substring(4, 6), 16);
        return `rgba(${r}, ${g}, ${b}, ${opacity})`;
    }
    sanitizeHtml(html) {
        if (!html) return '';
        const allowedTags = [
            'p', 'br', 'strong', 'em', 'u', 'b', 'i', 'ul', 'ol', 'li',
            'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'div', 'span', 'a',
            'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'colgroup', 'col',
            'font', 'input', 'img', 's', 'strike', 'sub', 'sup'
        ];
        const allowedAttributes = [
            'style', 'href', 'target', 'rel',
            'face', 'color', 'size',
            'type', 'checked', 'class', 'data-checked',
            'width', 'height', 'colspan', 'rowspan', 'border',
            'cellpadding', 'cellspacing', 'align', 'valign',
            'src', 'alt', 'draggable'
        ];
        try {
            const _sanDoc = new DOMParser().parseFromString(html || '', 'text/html');
            const div = _sanDoc.body;
            div.querySelectorAll('script, iframe, object, embed, form, link, meta').forEach(el => el.remove());
            div.querySelectorAll('*').forEach(element => {
                const tagName = element.tagName.toLowerCase();
                if (tagName === 'input' && element.getAttribute('type') !== 'checkbox') {
                    element.remove(); return;
                }
                if (!allowedTags.includes(tagName)) {
                    const span = document.createElement('span');
                    while (element.firstChild) span.appendChild(element.firstChild);
                    element.parentNode.replaceChild(span, element);
                    return;
                }
                Array.from(element.attributes).forEach(attr => {
                    const attrName = attr.name.toLowerCase();
                    const attrValue = attr.value;
                    const attrValueLower = attrValue.toLowerCase();
                    if (attrName === 'href' && tagName === 'a') {
                        if (attrValueLower.startsWith('http://') || attrValueLower.startsWith('https://') || attrValueLower.startsWith('mailto:')) return;
                    }
                    if (attrName === 'src' && tagName === 'img') {
                        if (attrValueLower.startsWith('data:image/') || attrValueLower.startsWith('http://') || attrValueLower.startsWith('https://') || attrValueLower.startsWith('/')) return;
                    }
                    if (attrName.startsWith('on') || attrValueLower.includes('javascript:') ||
                        (attrName === 'src' && tagName !== 'img') || (attrName === 'href' && tagName !== 'a') || !allowedAttributes.includes(attrName)) {
                        element.removeAttribute(attr.name);
                    }
                });
                if (element.hasAttribute('style')) {
                    const style = element.getAttribute('style');
                    if (style && (style.includes('javascript:') || style.includes('expression(') || style.includes('@import'))) {
                        element.removeAttribute('style');
                    }
                }
            });
            return div.innerHTML;
        } catch (error) {
            return String(html || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        }
    }
    _applySanitizedHtml(el, html) {
        if (!html) { el.innerHTML = ''; return; }
        const _asTags = [
            'p', 'br', 'strong', 'em', 'u', 'b', 'i', 'ul', 'ol', 'li',
            'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'div', 'span', 'a',
            'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'colgroup', 'col',
            'font', 'input', 'img', 's', 'strike', 'sub', 'sup'
        ];
        const _asAttrs = [
            'style', 'href', 'target', 'rel',
            'face', 'color', 'size',
            'type', 'checked', 'class', 'data-checked',
            'width', 'height', 'colspan', 'rowspan', 'border',
            'cellpadding', 'cellspacing', 'align', 'valign',
            'src', 'alt', 'draggable'
        ];
        try {

            const _asBody = document.createElement('div');
            if (typeof DOMPurify !== 'undefined') {
                _asBody.innerHTML = DOMPurify.sanitize(html || '', { FORCE_BODY: true });
            } else {
                _asBody.textContent = html || '';
            }
            _asBody.querySelectorAll('script, iframe, object, embed, form, link, meta').forEach(e => e.remove());
            _asBody.querySelectorAll('*').forEach(element => {
                const tn = element.tagName.toLowerCase();
                if (tn === 'input' && element.getAttribute('type') !== 'checkbox') { element.remove(); return; }
                if (!_asTags.includes(tn)) {
                    const sp = document.createElement('span');
                    while (element.firstChild) sp.appendChild(element.firstChild);
                    element.parentNode.replaceChild(sp, element);
                    return;
                }
                Array.from(element.attributes).forEach(attr => {
                    const an = attr.name.toLowerCase(), av = attr.value, avl = av.toLowerCase();
                    if (an === 'href' && tn === 'a') {
                        if (avl.startsWith('http://') || avl.startsWith('https://') || avl.startsWith('mailto:')) return;
                    }
                    if (an === 'src' && tn === 'img') {
                        if (avl.startsWith('data:image/') || avl.startsWith('http://') || avl.startsWith('https://') || avl.startsWith('/')) return;
                    }
                    if (an.startsWith('on') || avl.includes('javascript:') ||
                        (an === 'src' && tn !== 'img') || (an === 'href' && tn !== 'a') || !_asAttrs.includes(an)) {
                        element.removeAttribute(attr.name);
                    }
                });
                if (element.hasAttribute('style')) {
                    const st = element.getAttribute('style');
                    if (st && (st.includes('javascript:') || st.includes('expression(') || st.includes('@import'))) {
                        element.removeAttribute('style');
                    }
                }
            });
            el.innerHTML = '';
            while (_asBody.firstChild) el.appendChild(_asBody.firstChild);
        } catch (_) { el.textContent = html || ''; }
    }
    _closePortal(animate = true) {
        this.clearSavedSelectionHighlight();
        if (!this._portalMenu) return;
        const menu = this._portalMenu;
        const dropdown = this._portalDropdown;
        const btn = this._portalBtn;
        this._portalMenu = null;
        this._portalDropdown = null;
        this._portalBtn = null;
        dropdown.classList.remove('active');
        btn.setAttribute('aria-expanded', 'false');
        let done = false;
        const cleanup = () => {
            if (done) return;
            done = true;
            menu.removeEventListener('animationend', cleanup);
            menu.classList.remove('ms-portal-closing');
            menu.style.cssText = '';
            dropdown.appendChild(menu);
        };
        if (animate) {
            menu.classList.add('ms-portal-closing');
            menu.addEventListener('animationend', cleanup);
            setTimeout(cleanup, 220);
        } else {
            cleanup();
        }
    }
    _openPortal(dropdown, btn, menu) {
        this._closePortal(false);
        document.body.appendChild(menu);
        dropdown._portalMenu = menu;
        dropdown._closePortal = () => this._closePortal();
        this._portalMenu = menu;
        this._portalDropdown = dropdown;
        this._portalBtn = btn;
        dropdown.classList.add('active');
        btn.setAttribute('aria-expanded', 'true');
        const maxH = Math.min(320, window.innerHeight * 0.6);
        menu.style.cssText = `position:fixed;visibility:hidden;display:block;z-index:999999;margin:0;max-height:${maxH}px;overflow-y:auto;`;
        const btnRect = btn.getBoundingClientRect();
        const mW = menu.offsetWidth || 180;
        const mH = menu.offsetHeight || 260;
        const vW = window.innerWidth;
        const vH = window.innerHeight;
        let top = btnRect.bottom + 4;
        if (top + mH > vH - 8) top = btnRect.top - mH - 4;
        if (top < 8) top = btnRect.bottom + 4;
        let left = btnRect.left;
        if (left + mW > vW - 8) left = vW - mW - 8;
        if (left < 8) left = 8;
        menu.style.cssText = `position:fixed;display:block;visibility:visible;z-index:999999;margin:0;left:${left}px;top:${top}px;max-height:${maxH}px;overflow-y:auto;animation:dropdownFadeIn 0.18s ease;`;
        this.updateRibbonAvailability();
    }
    setupMSDropdowns() {
        document.querySelectorAll('.ms-dropdown').forEach(dropdown => {
            const btn = dropdown.querySelector('.ms-dropdown-btn');
            const menu = dropdown.querySelector('.ms-dropdown-menu');
            const items = dropdown.querySelectorAll('.ms-dropdown-item');
            btn.setAttribute('aria-expanded', 'false');
            btn.setAttribute('aria-haspopup', 'listbox');
            menu.setAttribute('role', 'listbox');
            items.forEach((item, index) => {
                item.setAttribute('role', 'option');
                item.setAttribute('tabindex', '-1');
                item.id = `dropdown-item-${dropdown.id}-${index}`;
            });
            this.setupDropdownExtras(dropdown);
            btn.addEventListener('mousedown', (e) => {
                // Keep focus and the painted text selection on the canvas while
                // the dropdown menu opens.
                e.preventDefault();
            });
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (btn.disabled) return;
                this.saveSelection();
                if (this._portalDropdown === dropdown) {
                    this._closePortal();
                    return;
                }
                this._openPortal(dropdown, btn, menu);
                this.focusDropdownOnOpen(dropdown, btn, menu);
            });
            btn.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); btn.click(); }
                else if (e.key === 'ArrowDown') { e.preventDefault(); btn.click(); }
            });
            items.forEach(item => {
                item.addEventListener('keydown', (e) => {
                    if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        const visible = Array.from(items).filter(el => el.style.display !== 'none' && !el.classList.contains('ms-dropdown-category'));
                        const pos = visible.indexOf(item);
                        (visible[pos + 1] || visible[0] || item).focus();
                    } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        const visible = Array.from(items).filter(el => el.style.display !== 'none' && !el.classList.contains('ms-dropdown-category'));
                        const pos = visible.indexOf(item);
                        (visible[pos - 1] || visible[visible.length - 1] || item).focus();
                    } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); item.click(); }
                    else if (e.key === 'Escape') { e.preventDefault(); this._closePortal(); btn.focus(); }
                });
            });
            items.forEach(item => {
                item.addEventListener('click', (e) => {
                    e.stopPropagation(); e.preventDefault();
                    const value = item.dataset.value;
                    if (value === undefined || value === null || value === '') return;
                    const label = item.dataset.label || item.textContent;
                    const valueSpan = btn.querySelector('.dropdown-value');
                    const isColorOnlyDropdown = dropdown.id === 'fontColorDropdown' || dropdown.id === 'highlightColorDropdown';
                    if (valueSpan && !isColorOnlyDropdown) valueSpan.textContent = label;
                    const colorPreview = btn.querySelector('.color-preview');
                    if (colorPreview && value) {
                        if (value === 'transparent') {
                            colorPreview.style.background = 'transparent';
                            colorPreview.style.border = '1px solid #ccc';
                            colorPreview.removeAttribute('data-color');
                        } else {
                            colorPreview.style.background = value;
                            colorPreview.style.border = '';
                            colorPreview.setAttribute('data-color', value);
                        }
                    }
                    this._closePortal();
                    setTimeout(() => {
                        const editor = document.getElementById('textEditor');
                        if (editor) editor.focus();
                        this.restoreSelection();
                        if (dropdown.id === 'fontFamilyDropdown') this.executeCommand('fontName', value);
                        else if (dropdown.id === 'fontSizeDropdown') this.executeCommand('fontSize', value);
                        else if (dropdown.id === 'fontColorDropdown') this.executeCommand('foreColor', value);
                        else if (dropdown.id === 'highlightColorDropdown') this.executeCommand('hiliteColor', value);
                        else if (dropdown.id === 'noteColorDropdown') this.updateNoteColor(value);
                        this.updateButtonStates();
                    }, 10);
                });
            });
        });
        document.addEventListener('click', (e) => {
            if (this._portalMenu &&
                !this._portalMenu.contains(e.target) &&
                this._portalBtn && !this._portalBtn.contains(e.target)) {
                this._closePortal();
            }
        });
    }
    focusDropdownOnOpen(dropdown, btn, menu) {
        const sizeInput = menu.querySelector('.ms-size-input');
        if (sizeInput) {
            const valueSpan = btn.querySelector('.dropdown-value');
            sizeInput.value = valueSpan ? valueSpan.textContent.trim() : '';
        }
        const filter = menu.querySelector('.ms-dropdown-filter-input');
        if (filter) {
            filter.value = '';
            this.filterDropdownItems(dropdown, '');
        }
        const primary = filter || sizeInput;
        if (primary) {
            primary.focus();
            try {
                if (typeof primary.select === 'function') primary.select();
            } catch (_) {}
        } else {
            const firstItem = this.getFirstVisibleDropdownItem(dropdown);
            if (firstItem) firstItem.focus();
        }
        // Keep the canvas selection visible while the menu/search owns focus.
        this.paintSavedSelection();
    }
    setupDropdownExtras(dropdown) {
        if (!dropdown || dropdown.dataset.extrasReady === 'true') return;
        dropdown.dataset.extrasReady = 'true';
        const menu = dropdown.querySelector('.ms-dropdown-menu');
        if (!menu) return;
        const filter = menu.querySelector('.ms-dropdown-filter-input');
        if (filter) {
            filter.addEventListener('mousedown', (e) => {
                this._suppressSelectionSave = true;
                setTimeout(() => { this._suppressSelectionSave = false; }, 0);
                e.stopPropagation();
            });
            filter.addEventListener('click', (e) => e.stopPropagation());
            filter.addEventListener('focus', () => this.paintSavedSelection());
            filter.addEventListener('mouseup', () => this.paintSavedSelection());
            filter.addEventListener('input', () => this.filterDropdownItems(dropdown, filter.value));
            filter.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    const first = this.getFirstVisibleDropdownItem(dropdown);
                    if (first) first.click();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    this.closeDropdown(dropdown);
                } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    const first = this.getFirstVisibleDropdownItem(dropdown);
                    if (first) first.focus();
                }
            });
        }
        const sizeInput = menu.querySelector('.ms-size-input');
        if (sizeInput) {
            sizeInput.addEventListener('mousedown', (e) => {
                this._suppressSelectionSave = true;
                setTimeout(() => { this._suppressSelectionSave = false; }, 0);
                e.stopPropagation();
            });
            sizeInput.addEventListener('click', (e) => e.stopPropagation());
            sizeInput.addEventListener('focus', () => this.paintSavedSelection());
            sizeInput.addEventListener('mouseup', () => this.paintSavedSelection());
            sizeInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.applyCustomFontSize(dropdown);
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    this.closeDropdown(dropdown);
                } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    const first = this.getFirstVisibleDropdownItem(dropdown);
                    if (first) first.focus();
                }
            });
        }
    }
    filterDropdownItems(dropdown, query) {
        const menu = dropdown.querySelector('.ms-dropdown-menu') || dropdown._portalMenu;
        if (!menu) return;
        const q = String(query || '').trim().toLowerCase();
        menu.querySelectorAll('.ms-dropdown-category').forEach(el => {
            el.style.display = q ? 'none' : '';
        });
        menu.querySelectorAll('.ms-dropdown-item[data-value]').forEach(item => {
            if (!q) {
                item.style.display = '';
                return;
            }
            const haystack = `${item.dataset.value || ''} ${item.textContent || ''}`.toLowerCase();
            item.style.display = haystack.includes(q) ? '' : 'none';
        });
    }
    getFirstVisibleDropdownItem(dropdown) {
        const menu = dropdown.querySelector('.ms-dropdown-menu') || dropdown._portalMenu;
        if (!menu) return null;
        return Array.from(menu.querySelectorAll('.ms-dropdown-item[data-value]'))
            .find(item => item.style.display !== 'none') || null;
    }
    closeDropdown(dropdown) {
        if (typeof dropdown._closePortal === 'function') {
            dropdown._closePortal();
            return;
        }
        const btn = dropdown.querySelector('.ms-dropdown-btn');
        if (dropdown.classList.contains('active') && btn) btn.click();
        else if (this._portalDropdown === dropdown) this._closePortal();
    }
    applyCustomFontSize(dropdown) {
        const menu = dropdown.querySelector('.ms-dropdown-menu') || dropdown._portalMenu;
        const sizeInput = menu ? menu.querySelector('.ms-size-input') : null;
        if (!sizeInput) return;
        const parsed = parseFloat(String(sizeInput.value).replace(',', '.'));
        if (!isFinite(parsed) || parsed <= 0) return;
        const size = Math.max(1, Math.min(400, Math.round(parsed * 10) / 10));
        const sizeValue = String(size);
        const valueSpan = dropdown.querySelector('.ms-dropdown-btn .dropdown-value');
        if (valueSpan) valueSpan.textContent = sizeValue;
        this.closeDropdown(dropdown);
        setTimeout(() => {
            const editor = document.getElementById('textEditor');
            if (editor) editor.focus();
            this.restoreSelection();
            this.executeCommand('fontSize', sizeValue);
            this.updateButtonStates();
        }, 10);
    }
    setupCustomContextMenu() {
        const contextMenu = document.getElementById('customContextMenu');
        const textEditor = document.getElementById('textEditor');
        if (!contextMenu || !textEditor) return;
        textEditor.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            this.saveSelection();
            contextMenu.style.left = e.pageX + 'px';
            contextMenu.style.top = e.pageY + 'px';
            contextMenu.style.display = 'block';
            const rect = contextMenu.getBoundingClientRect();
            if (rect.right > window.innerWidth) contextMenu.style.left = (e.pageX - rect.width) + 'px';
            if (rect.bottom > window.innerHeight) contextMenu.style.top = (e.pageY - rect.height) + 'px';
        });
        contextMenu.addEventListener('click', (e) => {
            const item = e.target.closest('.context-menu-item');
            if (!item) return;
            this.restoreSelection();
            switch (item.dataset.action) {
                case 'copy': this.executeCommand('copy'); break;
                case 'paste': this.executeCommand('paste'); break;
                case 'bold': this.executeCommand('bold'); this.updateButtonStates(); break;
                case 'italic': this.executeCommand('italic'); this.updateButtonStates(); break;
                case 'underline': this.executeCommand('underline'); this.updateButtonStates(); break;
                case 'selectAll': this.executeCommand('selectAll'); break;
            }
            contextMenu.style.display = 'none';
        });
        document.addEventListener('click', (e) => { if (!contextMenu.contains(e.target)) contextMenu.style.display = 'none'; });
        document.addEventListener('scroll', () => { contextMenu.style.display = 'none'; });
    }
    setupTableToolbar() {
        const toolbar = document.getElementById('tableToolbar');
        const editor = document.getElementById('textEditor');
        if (!toolbar || !editor) return;
        let activeCell = null;
        editor.addEventListener('click', (e) => {
            const cell = e.target.closest('td, th');
            if (cell && editor.contains(cell)) {
                activeCell = cell;
                toolbar.style.display = 'flex';
                const table = cell.closest('table');
                const tableRect = table.getBoundingClientRect();
                const tbH = 48;
                let top = tableRect.top - tbH - 8;
                if (top < 4) top = tableRect.bottom + 8;
                toolbar.style.top = top + 'px';
                const toolbarW = toolbar.offsetWidth;
                let left = Math.max(4, tableRect.left);
                if (left + toolbarW > window.innerWidth - 4) left = window.innerWidth - toolbarW - 4;
                toolbar.style.left = left + 'px';
            } else {
                if (!toolbar.contains(e.target)) { toolbar.style.display = 'none'; activeCell = null; }
            }
        });
        toolbar.addEventListener('click', (e) => {
            const btn = e.target.closest('.tbl-btn');
            if (!btn || !activeCell) return;
            const action = btn.dataset.tbl;
            const row = activeCell.parentElement;
            const table = row ? row.closest('table') : null;
            if (!table) return;
            const colIndex = Array.from(row.children).indexOf(activeCell);
            if (action === 'addRowAbove') {
                const newRow = this._makeTableRow(row.cells.length, row.querySelector('th') ? 'th' : 'td');
                row.parentNode.insertBefore(newRow, row);
            } else if (action === 'addRowBelow') {
                const newRow = this._makeTableRow(row.cells.length, 'td');
                row.parentNode.insertBefore(newRow, row.nextSibling);
            } else if (action === 'deleteRow') {
                if (table.rows.length > 1) { row.remove(); activeCell = null; toolbar.style.display = 'none'; }
                else { table.remove(); toolbar.style.display = 'none'; activeCell = null; }
            } else if (action === 'addColLeft') {
                Array.from(table.rows).forEach((r, ri) => {
                    const cell = document.createElement(ri === 0 ? 'th' : 'td');
                    cell.textContent = ri === 0 ? 'Header' : '';

                    const ref = r.cells[colIndex];
                    if (ref && ref.style.width) cell.style.width = ref.style.width;
                    r.insertBefore(cell, ref);
                });
            } else if (action === 'addColRight') {
                Array.from(table.rows).forEach((r, ri) => {
                    const cell = document.createElement(ri === 0 ? 'th' : 'td');
                    cell.textContent = ri === 0 ? 'Header' : '';
                    const ref = r.cells[colIndex + 1] || r.cells[colIndex];

                    if (ref && ref.style.width) cell.style.width = ref.style.width;
                    const next = r.cells[colIndex + 1];
                    if (next) r.insertBefore(cell, next); else r.appendChild(cell);
                });
            } else if (action === 'deleteCol') {
                if (row.cells.length > 1) {
                    Array.from(table.rows).forEach(r => { if (r.cells[colIndex]) r.cells[colIndex].remove(); });
                }
            } else if (action === 'design') {

                const TS = window.EMTableStyles;
                if (TS) {
                    TS.openDesignPopover({
                        anchor: btn,
                        table,
                        shadeTargets: [activeCell],
                        onDone: () => this.updateNoteContent()
                    });
                }
                return;
            }
            this.updateNoteContent();
        });
        document.addEventListener('click', (e) => {
            if (!editor.contains(e.target) && !toolbar.contains(e.target)) {
                toolbar.style.display = 'none'; activeCell = null;
            }
        });

        this._tableToolbarCtl = {
            reposition: () => {
                if (!activeCell || toolbar.style.display === 'none') return;
                const table = activeCell.closest('table');
                if (!table) { toolbar.style.display = 'none'; activeCell = null; return; }
                const tableRect = table.getBoundingClientRect();
                const tbH = 48;
                let top = tableRect.top - tbH - 8;
                if (top < 4) top = tableRect.bottom + 8;
                toolbar.style.top = top + 'px';
                const toolbarW = toolbar.offsetWidth;
                let left = Math.max(4, tableRect.left);
                if (left + toolbarW > window.innerWidth - 4) left = window.innerWidth - toolbarW - 4;
                toolbar.style.left = left + 'px';
            },
            hide: () => { toolbar.style.display = 'none'; activeCell = null; },
            get activeCell() { return activeCell; }
        };
    }
    _makeTableRow(colCount, cellTag = 'td') {
        const row = document.createElement('tr');
        for (let i = 0; i < colCount; i++) {
            const cell = document.createElement(cellTag);
            cell.textContent = '';
            row.appendChild(cell);
        }
        return row;
    }
    updateNoteColor(color) {
        if (!this.currentNoteId) return;
        const note = this.notes.find(n => n.id === this.currentNoteId);
        if (!note) return;
        note.color = color;
        const textEditor = document.getElementById('textEditor');
        if (textEditor) {
            textEditor.style.backgroundColor = color === '#ffffff' ? 'rgba(255, 255, 255, 0.5)' : color;
        }
        if (this.collabMode && this.collabIsOwner && this.collabNoteData && this.currentNoteId === this.collabNoteId) {
            this.collabNoteData.color = color;
            this.collabNoteData.modifiedAt = new Date().toISOString();
            this._debouncedCollabPush();
        }
        this.renderNotesList();
        this.renderNotesCards();
        if (!note._isCollabNote) this.debouncedSave();
    }
    showDeleteModal(noteTitle, onConfirm) {
        const modal = document.getElementById('deleteModal');
        const message = document.getElementById('deleteModalMessage');
        const cancelBtn = document.getElementById('deleteModalCancel');
        const confirmBtn = document.getElementById('deleteModalConfirm');
        message.textContent = `Are you sure you want to delete "${noteTitle}"? It will move to Drive Trash and be deleted forever after 30 days.`;
        modal.classList.add('show');
        const cleanup = () => {
            modal.classList.remove('show');
            cancelBtn.removeEventListener('click', cleanup);
            confirmBtn.removeEventListener('click', handleConfirm);
            modal.removeEventListener('click', handleBackdrop);
            document.removeEventListener('keydown', handleEscape);
        };
        const handleConfirm = () => { cleanup(); onConfirm(); };
        const handleBackdrop = (e) => { if (e.target === modal) cleanup(); };
        const handleEscape = (e) => { if (e.key === 'Escape') cleanup(); };
        cancelBtn.addEventListener('click', cleanup);
        confirmBtn.addEventListener('click', handleConfirm);
        modal.addEventListener('click', handleBackdrop);
        document.addEventListener('keydown', handleEscape);
    }
    setupSidebarToggle() {
        const toggleBtn = document.getElementById('sidebarToggle');
        const sidebar = document.querySelector('.sidebar');
        if (!toggleBtn || !sidebar) return;
        toggleBtn.addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();
            if (this.isMobile()) {
                if (this.sidebarOpen) this.closeMobileSidebar();
                else this.openMobileSidebar();
                return;
            }
            sidebar.classList.toggle('collapsed');
            const isCollapsed = sidebar.classList.contains('collapsed');
            this.setStoredValue('emeraldcore.storage.suite.notes.sidebar', isCollapsed);
            this.updateToggleIcon(toggleBtn, isCollapsed);
        });
        const savedState = this.getStoredValue('emeraldcore.storage.suite.notes.sidebar');
        if (savedState === true && !this.isMobile()) {
            sidebar.classList.add('collapsed');
            this.updateToggleIcon(toggleBtn, true);
        }
        toggleBtn.style.opacity = '1';
        toggleBtn.style.pointerEvents = 'auto';
    }

    setupViewMode() {
        const groups = Array.from(document.querySelectorAll('.notes-mode-switch'));
        if (!groups.length) return;
        const STORAGE_KEY = 'emeraldcore.storage.suite.notes.viewmode';
        const ribbonToggle = document.getElementById('zenRibbonToggleBtn');
        groups.forEach((g) => {
            g.querySelectorAll('.mode-pill').forEach((p) => {
                p.addEventListener('mousedown', (e) => e.preventDefault());
            });
        });
        const apply = (mode) => {
            const zen = mode === 'zen';
            document.body.classList.toggle('notes-zen', zen);
            if (this._resizeTitle) requestAnimationFrame(this._resizeTitle);
            // Editor layout/scroller/padding change with Zen: re-fit the
            // drawing overlay and switch its visible layer (its
            // ResizeObserver also fires, this makes the first
            // post-toggle frame correct immediately).
            requestAnimationFrame(() => {
                if (this._syncDrawCanvasVisibility) this._syncDrawCanvasVisibility();
                else if (this._sizeDrawCanvas) this._sizeDrawCanvas();
            });
            groups.forEach((g) => {
                g.querySelectorAll('.mode-pill').forEach((p) => {
                    p.setAttribute('aria-pressed', (p.dataset.notesMode === 'zen') === zen ? 'true' : 'false');
                });
            });
            clearTimeout(this._zenUiTimer);
            if (zen) {

                const showRibbon = this.getStoredValue('emeraldcore.storage.suite.notes.zenribbon') === true;
                document.body.classList.toggle('show-ribbon', showRibbon);
                if (ribbonToggle) {
                    ribbonToggle.setAttribute('aria-pressed', showRibbon ? 'true' : 'false');
                    ribbonToggle.title = showRibbon ? 'Hide Ribbon' : 'Show Ribbon';
                }

                document.body.classList.remove('zen-ui-in');
                this._zenUiTimer = setTimeout(() => document.body.classList.add('zen-ui-in'), 320);
            } else {
                document.body.classList.remove('zen-ui-in');
                document.body.classList.remove('show-ribbon');
                if (ribbonToggle) ribbonToggle.setAttribute('aria-pressed', 'false');
            }
        };
        const setMode = (mode) => {
            apply(mode);
            this.setStoredValue(STORAGE_KEY, mode);
        };
        groups.forEach((g) => {
            g.querySelectorAll('.mode-pill').forEach((p) => {
                p.addEventListener('click', (e) => {
                    e.preventDefault(); e.stopPropagation();
                    setMode(p.dataset.notesMode === 'zen' ? 'zen' : 'editor');
                });
            });
        });
        if (ribbonToggle) {
            ribbonToggle.addEventListener('mousedown', (e) => e.preventDefault());
            ribbonToggle.addEventListener('click', (e) => {
                e.preventDefault(); e.stopPropagation();
                const show = !document.body.classList.contains('show-ribbon');
                document.body.classList.toggle('show-ribbon', show);
                ribbonToggle.setAttribute('aria-pressed', show ? 'true' : 'false');
                ribbonToggle.title = show ? 'Hide Ribbon' : 'Show Ribbon';
                this.setStoredValue('emeraldcore.storage.suite.notes.zenribbon', show);
            });
        }
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && document.body.classList.contains('notes-zen')) setMode('editor');
        });
        const saved = this.getStoredValue(STORAGE_KEY);
        apply(saved === 'zen' ? 'zen' : 'editor');
    }

    setupTitleAutogrow() {
        const el = document.getElementById('noteTitle');
        if (!el || el.dataset.autogrowReady) return;
        el.dataset.autogrowReady = '1';
        const resize = () => {

            if (!document.body.classList.contains('notes-zen')) {
                el.style.height = '';
                return;
            }
            el.style.height = 'auto';

            void el.offsetHeight;
            el.style.height = Math.max(el.scrollHeight, 48) + 'px';
        };
        this._resizeTitle = resize;
        el.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') e.preventDefault();
        });
        const onInput = () => {
            if (/\n/.test(el.value)) {
                el.value = el.value.replace(/\s*\n+\s*/g, ' ').replace(/ {2,}/g, ' ');
            }
            resize();
        };
        el.addEventListener('input', onInput);
        el.addEventListener('keyup', resize);
        el.addEventListener('paste', () => requestAnimationFrame(resize));
        el.addEventListener('cut', () => requestAnimationFrame(resize));
        window.addEventListener('resize', resize);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);
        const desc = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
        if (desc && desc.get && desc.set) {
            try {
                Object.defineProperty(el, 'value', {
                    configurable: true,
                    get() { return desc.get.call(this); },
                    set(v) { desc.set.call(this, v); requestAnimationFrame(resize); }
                });
            } catch (e) {}
        }
        resize();
    }
    updateToggleIcon(toggleBtn, isCollapsed) {
        const svg = toggleBtn.querySelector('svg');
        if (!svg) return;
        if (isCollapsed) {
            svg.innerHTML = '<line x1="9" y1="18" x2="15" y2="12"/><line x1="9" y1="6" x2="15" y2="12"/>';
            toggleBtn.title = 'Expand Sidebar';
        } else {
            svg.innerHTML = '<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>';
            toggleBtn.title = 'Collapse Sidebar';
        }
    }
    isEditorEmpty(editor) {
        const content = editor.innerHTML.trim();
        const textContent = editor.textContent.trim();
        const meaningfulElements = content.match(/<(img|table|audio|video|iframe|embed|object|canvas|svg)[^>]*>/gi);
        if (meaningfulElements && meaningfulElements.length > 0) return false;
        const listMatches = content.match(/<(ul|ol)[^>]*>[\s\S]*?<\/(ul|ol)>/gi);
        if (listMatches && listMatches.some(list => {
            const tmp = document.createElement('div');
            tmp.innerHTML = list;
            return tmp.textContent.trim() !== '';
        })) return false;
        if (textContent === '' || textContent === '\u00A0') return true;
        const emptyPatterns = ['', '<br>', '<div></div>', '<p></p>', '<div><br></div>', '<p><br></p>', '<div>\u00A0</div>', '<p>\u00A0</p>', '<p>Start typing your note here...</p>', '<ul></ul>', '<ol></ol>', '<ul><li></li></ul>', '<ol><li></li></ol>'];
        return emptyPatterns.includes(content);
    }
    updatePlaceholderState(editor) {
        if (this.isEditorEmpty(editor)) editor.setAttribute('data-empty', 'true');
        else editor.removeAttribute('data-empty');
    }
    setupEditorPlaceholder() {
        const textEditor = document.getElementById('textEditor');
        if (!textEditor) return;
        textEditor.addEventListener('focus', () => this.updatePlaceholderState(textEditor));
        textEditor.addEventListener('blur', () => this.updatePlaceholderState(textEditor));
        textEditor.addEventListener('keydown', (e) => {
            if (e.key === 'Backspace' || e.key === 'Delete')
                setTimeout(() => this.updatePlaceholderState(textEditor), 0);
        });
        this.updatePlaceholderState(textEditor);
    }
    async modernCut() {
        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;
        const range = selection.getRangeAt(0);
        const selectedText = range.toString();
        if (selectedText) {
            try {
                await navigator.clipboard.write([new ClipboardItem({
                    'text/html': new Blob([this.getSelectedHtml()], { type: 'text/html' }),
                    'text/plain': new Blob([selectedText], { type: 'text/plain' })
                })]);
                range.deleteContents();
                this.updateNoteContent();
            } catch { try { document.execCommand('cut'); this.updateNoteContent(); } catch (err) { console.error('Cut failed:', err); } }
        }
    }
    async modernCopy() {
        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;
        const selectedText = selection.toString();
        if (selectedText) {
            try {
                await navigator.clipboard.write([new ClipboardItem({
                    'text/html': new Blob([this.getSelectedHtml()], { type: 'text/html' }),
                    'text/plain': new Blob([selectedText], { type: 'text/plain' })
                })]);
            } catch { try { document.execCommand('copy'); } catch (err) { console.error('Copy failed:', err); } }
        }
    }
    async modernPaste() {
        try {
            const items = await navigator.clipboard.read();
            for (const item of items) {
                if (item.types.includes('text/html')) {
                    const html = await (await item.getType('text/html')).text();
                    if (html) { this.insertHtmlAtSelection(html); this.updateNoteContent(); return; }
                }
                if (item.types.includes('text/plain')) {
                    const text = await (await item.getType('text/plain')).text();
                    if (text) { this.insertTextAtSelection(text); this.updateNoteContent(); return; }
                }
            }
        } catch {
            try {
                const text = await navigator.clipboard.readText();
                if (text) { this.insertTextAtSelection(text); this.updateNoteContent(); return; }
            } catch {
                try { document.execCommand('paste'); this.updateNoteContent(); } catch (err) { console.error('Paste failed:', err); }
            }
        }
    }
    modernFontFamily(font) {
        this.restoreSelection();
        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;
        const range = selection.getRangeAt(0);
        if (range.collapsed) {
            const span = document.createElement('span');
            span.style.fontFamily = font;
            span.className = 'temp-formatting';
            span.innerHTML = '&#8203;';
            range.insertNode(span);
            range.setStartAfter(span);
            range.collapse(true);
            selection.removeAllRanges();
            selection.addRange(range);
            this.setupTempFormatting(span, { fontFamily: font });
        } else {
            const span = document.createElement('span');
            span.style.fontFamily = font;
            try {
                span.appendChild(range.extractContents());
                range.insertNode(span);
                range.selectNodeContents(span);
                selection.removeAllRanges();
                selection.addRange(range);
            } catch { document.execCommand('fontName', false, font); }
        }
        this.updateNoteContent();
        if (this.collabMode) this.updateCollabNoteContent();
    }
    modernFontSize(size) {
        this.restoreSelection();
        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;
        const fontSizePx = this.fontPointsToPx(size);
        if (!fontSizePx) return;
        const range = selection.getRangeAt(0);
        if (range.collapsed) {
            const span = document.createElement('span');
            span.style.fontSize = fontSizePx;
            span.className = 'temp-formatting';
            span.innerHTML = '&#8203;';
            range.insertNode(span);
            range.setStartAfter(span);
            range.collapse(true);
            selection.removeAllRanges();
            selection.addRange(range);
            this.setupTempFormatting(span, { fontSize: fontSizePx });
        } else {
            const span = document.createElement('span');
            span.style.fontSize = fontSizePx;
            try {
                span.appendChild(range.extractContents());
                range.insertNode(span);
                range.selectNodeContents(span);
                selection.removeAllRanges();
                selection.addRange(range);
            } catch { document.execCommand('fontSize', false, size); }
        }
        this.updateNoteContent();
        if (this.collabMode) this.updateCollabNoteContent();
    }
    modernTextColor(color) {
        this.restoreSelection();
        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;
        const range = selection.getRangeAt(0);
        if (range.collapsed) {
            const span = document.createElement('span');
            span.style.color = color;
            span.className = 'temp-formatting';
            span.innerHTML = '&#8203;';
            range.insertNode(span);
            range.setStartAfter(span);
            range.collapse(true);
            selection.removeAllRanges();
            selection.addRange(range);
            this.setupTempFormatting(span, { color });
        } else {
            const span = document.createElement('span');
            span.style.color = color;
            try {
                const fragment = range.extractContents();

                this._stripInlineFormat(fragment, 'color');
                span.appendChild(fragment);
                range.insertNode(span);
                range.selectNodeContents(span);
                selection.removeAllRanges();
                selection.addRange(range);
            } catch { document.execCommand('foreColor', false, color); }
        }
        this.updateNoteContent();
        if (this.collabMode) this.updateCollabNoteContent();
    }
    modernHighlightColor(color) {
        this.restoreSelection();
        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;
        const editor = document.getElementById('textEditor');
        if (!editor) return;
        const range = selection.getRangeAt(0);

        if (!editor.contains(range.startContainer) || !editor.contains(range.endContainer)) {
            return;
        }
        const isNone = !color || color === 'transparent' || color === 'none';
        if (range.collapsed) {
            if (!isNone) {

                if (this.tempFormattingSpan && this.tempFormattingSpan.parentNode) {
                    this.tempFormattingSpan.parentNode.removeChild(this.tempFormattingSpan);
                    this.tempFormattingSpan = null;
                    this.tempFormattingStyles = null;
                }
                const span = document.createElement('span');
                span.style.backgroundColor = color;
                span.className = 'temp-formatting';
                span.innerHTML = '&#8203;';
                range.insertNode(span);
                range.setStartAfter(span);
                range.collapse(true);
                selection.removeAllRanges();
                selection.addRange(range);
                this.setupTempFormatting(span, { backgroundColor: color });
            }
        } else {
            if (isNone) {
                this._clearHighlightInRange(editor, range);
            } else {
                const span = document.createElement('span');
                span.style.backgroundColor = color;
                try {
                    const fragment = range.extractContents();

                    this._stripInlineFormat(fragment, 'background');
                    span.appendChild(fragment);
                    range.insertNode(span);
                    range.selectNodeContents(span);
                    selection.removeAllRanges();
                    selection.addRange(range);
                } catch (e) {

                    try { document.execCommand('hiliteColor', false, color); }
                    catch (_) { try { document.execCommand('backColor', false, color); } catch (__) {} }
                }
            }
        }
        this.updateNoteContent();
        if (this.collabMode) this.updateCollabNoteContent();
    }

    _stripInlineFormat(root, kind) {
        const elements = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
        while (walker.nextNode()) elements.push(walker.currentNode);

        for (let i = elements.length - 1; i >= 0; i--) {
            const el = elements[i];
            if (kind === 'color') {
                if (el.style) el.style.removeProperty('color');
                if (el.tagName === 'FONT') el.removeAttribute('color');
            } else {
                if (el.style) el.style.removeProperty('background-color');
                if (el.tagName === 'FONT') el.removeAttribute('bgcolor');
            }
            if (this._isInlineFormattingEmpty(el)) {
                this._unwrapInlineFormattingElement(el);
            }
        }
    }
    _isInlineFormattingEmpty(el) {
        if (!el) return false;
        const style = el.getAttribute('style');
        const hasStyle = style && style.trim() !== '';
        const hasClass = !!el.className;
        if (el.tagName === 'SPAN') return !hasStyle && !hasClass;
        if (el.tagName === 'FONT') {
            return !hasStyle &&
                !el.getAttribute('color') &&
                !el.getAttribute('bgcolor') &&
                !el.getAttribute('size') &&
                !el.getAttribute('face');
        }
        return false;
    }
    _unwrapInlineFormattingElement(el) {
        const parent = el.parentNode;
        if (!parent) return;
        while (el.firstChild) parent.insertBefore(el.firstChild, el);
        parent.removeChild(el);
        if (parent.normalize) parent.normalize();
    }

    _clearHighlightInRange(editor, range) {
        const unwrapElement = (el) => {
            const parent = el.parentNode;
            if (!parent) return;

            while (el.firstChild) parent.insertBefore(el.firstChild, el);
            parent.removeChild(el);

            if (parent.normalize) parent.normalize();
        };
        const hasBackgroundColor = (el) => {
            if (!el.style) return false;
            if (el.style.backgroundColor) return true;

            if (el.tagName === 'FONT' && el.getAttribute('bgcolor')) return true;
            return false;
        };
        const stripBackgroundColor = (el) => {
            if (el.style && el.style.backgroundColor) {
                el.style.removeProperty('background-color');
            }
            if (el.tagName === 'FONT' && el.getAttribute('bgcolor')) {
                el.removeAttribute('bgcolor');
            }
        };
        const isUnwrappable = (el) => {
            if (el.tagName === 'SPAN') {
                const style = el.getAttribute('style');
                return (!style || style.trim() === '') && !el.className;
            }

            if (el.tagName === 'FONT') {
                return !el.getAttribute('color') && !el.getAttribute('bgcolor') &&
                       !el.getAttribute('size') && !el.getAttribute('face');
            }
            return false;
        };
        const intersectsRange = (el) => {
            try { return range.intersectsNode(el); }
            catch (e) { return false; }
        };

        let ancestor = range.commonAncestorContainer;
        if (ancestor.nodeType === Node.TEXT_NODE) ancestor = ancestor.parentElement;
        let cur = ancestor;
        while (cur && cur !== editor && cur !== document.body) {
            if (cur.nodeType === Node.ELEMENT_NODE && hasBackgroundColor(cur)) {
                stripBackgroundColor(cur);
                if (isUnwrappable(cur)) {
                    const next = cur.parentElement;
                    unwrapElement(cur);
                    cur = next;
                    continue;
                }
            }
            cur = cur.parentElement;
        }

        ancestor = range.commonAncestorContainer;
        if (ancestor.nodeType === Node.TEXT_NODE) ancestor = ancestor.parentElement;
        const root = (ancestor && editor.contains(ancestor)) ? ancestor : editor;

        const candidates = [];
        const walker = document.createTreeWalker(
            root,
            NodeFilter.SHOW_ELEMENT,
            {
                acceptNode: (node) => {

                    if (!hasBackgroundColor(node)) return NodeFilter.FILTER_SKIP;
                    if (!intersectsRange(node)) return NodeFilter.FILTER_SKIP;
                    return NodeFilter.FILTER_ACCEPT;
                }
            }
        );
        while (walker.nextNode()) candidates.push(walker.currentNode);

        for (let i = candidates.length - 1; i >= 0; i--) {
            const el = candidates[i];
            if (!el.parentNode) continue;
            stripBackgroundColor(el);
            if (isUnwrappable(el)) unwrapElement(el);
        }
    }
    insertTextAtSelection(text) {
        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;
        const range = selection.getRangeAt(0);
        range.deleteContents();
        const textNode = document.createTextNode(text);
        range.insertNode(textNode);
        range.setStartAfter(textNode);
        range.setEndAfter(textNode);
        selection.removeAllRanges();
        selection.addRange(range);
    }
    getSelectedHtml() {
        const selection = window.getSelection();
        if (selection.rangeCount === 0) return '';
        const div = document.createElement('div');
        div.appendChild(selection.getRangeAt(0).cloneContents());
        return div.innerHTML;
    }
    insertHtmlAtSelection(html) {
        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;
        const range = selection.getRangeAt(0);
        range.deleteContents();
        const _tmpEl = document.createElement('div');
        this._applySanitizedHtml(_tmpEl, html);
        const _frag = document.createDocumentFragment();
        while (_tmpEl.firstChild) _frag.appendChild(_tmpEl.firstChild);
        range.insertNode(_frag);
        range.collapse(false);
        selection.removeAllRanges();
        selection.addRange(range);
    }
    setupTempFormatting(span, styles) {
        const editor = document.getElementById('textEditor');
        this.tempFormattingStyles = styles;
        this.tempFormattingSpan = span;
        const handleInput = (e) => {
            if (e.inputType === 'insertText' || e.inputType === 'insertCompositionText') {
                const range = window.getSelection().getRangeAt(0);
                const textNode = range.startContainer;
                if (textNode && textNode.nodeType === Node.TEXT_NODE) {
                    const newSpan = document.createElement('span');
                    Object.assign(newSpan.style, this.tempFormattingStyles);
                    if (this.tempFormattingSpan && this.tempFormattingSpan.parentNode) {
                        this.tempFormattingSpan.parentNode.replaceChild(newSpan, this.tempFormattingSpan);
                        newSpan.appendChild(textNode);
                        const newRange = document.createRange();
                        newRange.setStartAfter(newSpan);
                        newRange.collapse(true);
                        const selection = window.getSelection();
                        selection.removeAllRanges();
                        selection.addRange(newRange);
                    }
                }
                this.tempFormattingStyles = null;
                this.tempFormattingSpan = null;
                editor.removeEventListener('input', handleInput);
            }
        };
        const cleanupHandler = () => {
            if (this.tempFormattingSpan && this.tempFormattingSpan.parentNode) {
                this.tempFormattingSpan.parentNode.removeChild(this.tempFormattingSpan);
                if (this.tempFormattingSpan.parentNode && this.tempFormattingSpan.parentNode.normalize)
                    this.tempFormattingSpan.parentNode.normalize();
            }
            this.tempFormattingStyles = null;
            this.tempFormattingSpan = null;
            editor.removeEventListener('input', handleInput);
            editor.removeEventListener('click', cleanupHandler);
        };
        editor.addEventListener('input', handleInput, { once: true });
        editor.addEventListener('click', cleanupHandler, { once: true });
        editor.addEventListener('keydown', (e) => {
            if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) cleanupHandler();
        }, { once: true });
    }
    async exportNoteAsLink() {
        if (!this.currentNoteId) return;
        const note = this.notes.find(n => n.id === this.currentNoteId);
        if (!note) return;
        try {
            const exportModal = document.getElementById('exportModal');
            const exportLink = document.getElementById('exportLink');
            const cancelBtn = document.getElementById('exportModalCancel');
            const copyBtn = document.getElementById('exportModalCopy');
            if (!exportModal) return;
            this.saveSelection();
            const MAX_URL_LENGTH = 8215;

            const baseUrl = `${window.location.origin}${window.location.pathname}?share=`;

            if (this.isDrawing) this.endDraw();
            const token = await compressToUrl(JSON.stringify({
                t: note.title,
                c: note.content,
                cl: note.color || '#ffffff',
                ...(note.drawingStrokes && note.drawingStrokes.length ? { s: note.drawingStrokes, sv: 2 } : {})
            }));
            const fullUrl = baseUrl + token;
            if (fullUrl.length > MAX_URL_LENGTH) {
                exportModal.classList.add('show');
                exportLink.value = 'This note is too long to share with a link.';
                exportLink.readOnly = true;
                exportLink.select();
                if (copyBtn) copyBtn.disabled = true;
                const cleanupTooLong = () => {
                    exportModal.classList.remove('show');
                    if (copyBtn) copyBtn.disabled = false;
                    cancelBtn.removeEventListener('click', cleanupTooLong);
                    if (copyBtn) copyBtn.removeEventListener('click', cleanupTooLong);
                };
                cancelBtn.addEventListener('click', cleanupTooLong);
                if (copyBtn) copyBtn.addEventListener('click', cleanupTooLong);
                return;
            }
            if (copyBtn) copyBtn.disabled = false;
            const shareLink = `${window.location.origin}${window.location.pathname}?share=${token}`;
            exportModal.classList.add('show');
            exportLink.value = shareLink;
            exportLink.select();
            try { window.EmeraldHistory.action('Exported note \u201C' + (note.title || 'Untitled Note') + '\u201D as a link'); } catch (_) {}
            const cleanup = () => {
                exportModal.classList.remove('show');
                cancelBtn.removeEventListener('click', cleanup);
                copyBtn.removeEventListener('click', handleCopy);
            };
            const handleCopy = () => {
                exportLink.select();
                const finishCopy = () => {
                    this.showToast('Link copied to clipboard');
                    cleanup();
                };
                try {
                    if (navigator.clipboard && window.isSecureContext) {
                        navigator.clipboard.writeText(exportLink.value)
                            .then(finishCopy)
                            .catch(() => { document.execCommand('copy'); finishCopy(); });
                    } else {
                        document.execCommand('copy');
                        finishCopy();
                    }
                } catch {
                    finishCopy();
                }
                cancelBtn.removeEventListener('click', cleanup);
                copyBtn.removeEventListener('click', handleCopy);
            };
            cancelBtn.addEventListener('click', cleanup);
            copyBtn.addEventListener('click', handleCopy);
        } catch (error) { console.error('Error encoding note:', error); }
    }

    openOwnedNoteFromUrl() {
        const params = new URLSearchParams(window.location.search);
        const ownedId = params.get('owned');
        if (!ownedId) return false;

        let note = this.notes.find(n => n.id === ownedId && !n._isCollabNote);
        if (!note && Array.isArray(this._trashedNotes)) {
            // Trashed notes can still be opened by id (e.g. Drive Trash
            // preview): promote the stash entry back to the in-memory
            // active list for this session. Its Drive flag stays trashed.
            const stashIndex = this._trashedNotes.findIndex(n => n.id === ownedId && !n._isCollabNote);
            if (stashIndex >= 0) {
                note = this._trashedNotes[stashIndex];
                this._trashedNotes.splice(stashIndex, 1);
                this.notes.push(note);
            }
        }
        if (note) {
            this.selectNote(ownedId);

        } else {

            this.showWelcomeScreenIfNeeded();
            window.history.replaceState({}, document.title, window.location.pathname);
        }
        return true;
    }

    updateOwnedLinkBar(note) {

        if (this.collabMode && this.collabNoteVisible && this.collabSessionId) {
            const collabUrl = `${window.location.origin}${window.location.pathname}?collab=${encodeURIComponent(this.collabSessionId)}`;
            window.history.replaceState({}, document.title, collabUrl);
            return;
        }

        if (note && !note._isCollabNote) {
            const ownedUrl = `${window.location.origin}${window.location.pathname}?owned=${encodeURIComponent(note.id)}`;
            window.history.replaceState({}, document.title, ownedUrl);
            return;
        }

        if (window.location.search) {
            window.history.replaceState({}, document.title, window.location.pathname);
        }
    }
    async importNoteFromUrl() {
        const params = new URLSearchParams(window.location.search);

        const token = params.get('share') || params.get('s');
        if (!token) return;
        try {
            const data = JSON.parse(await decompressFromUrl(token));
            const newNote = {
                id: this.generateId(),
                title: data.t || 'Untitled',
                content: data.c || '',
                drawingStrokes: data.sv === 2 ? this._sanitizeDrawStrokes(data.s) : this._migrateDrawStrokes(this._sanitizeDrawStrokes(data.s)),
                drawingStrokesV: 2,

                color: (typeof data.cl === 'string' && data.cl) ? data.cl : '#ffffff',
                createdAt: new Date().toISOString(),
                modifiedAt: new Date().toISOString()
            };
            this.notes.unshift(newNote);

            window.history.replaceState({}, document.title, window.location.pathname);
            this.selectNote(newNote.id);
            this.renderNotesList();
            this.renderNotesCards();
            this.saveNotesToStorage();
            try { window.EmeraldHistory.action('Imported shared note \u201C' + (newNote.title || 'Untitled') + '\u201D'); } catch (_) {}
            setTimeout(() => this.showImportModal(data.t || 'Untitled'), 150);
        } catch (error) { console.error('Error importing note:', error); }
    }
    showImportModal(noteTitle) {
        const modal = document.getElementById('importModal');
        const message = document.getElementById('importModalMessage');
        const cancelBtn = document.getElementById('importModalCancel');
        const continueBtn = document.getElementById('importModalContinue');
        if (!modal || !message) return;
        message.innerHTML = `Added to your collection: <strong>${noteTitle}</strong>`;
        modal.classList.add('show');
        const close = () => modal.classList.remove('show');
        if (cancelBtn) cancelBtn.onclick = close;
        if (continueBtn) continueBtn.onclick = close;
    }

    setupFindReplace() {
        const bar = document.getElementById('findReplaceBar');
        if (!bar) return;
        this._frMatches = [];
        this._frCurrent = -1;
        const findInput = document.getElementById('frFindInput');
        const replaceInput = document.getElementById('frReplaceInput');
        const prevBtn = document.getElementById('frPrevBtn');
        const nextBtn = document.getElementById('frNextBtn');
        const replaceOneBtn = document.getElementById('frReplaceOneBtn');
        const replaceAllBtn = document.getElementById('frReplaceAllBtn');
        const closeBtn = document.getElementById('frCloseBtn');
        const countEl = document.getElementById('frCount');
        const caseCb = document.getElementById('frCaseSensitive');
        findInput.addEventListener('input', () => this._frRun());
        caseCb.addEventListener('change', () => this._frRun());
        findInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); e.shiftKey ? this._frMove(-1) : this._frMove(1); }
            if (e.key === 'Escape') this.closeFindReplace();
        });
        replaceInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') this.closeFindReplace();
        });
        prevBtn.addEventListener('click', () => this._frMove(-1));
        nextBtn.addEventListener('click', () => this._frMove(1));
        replaceOneBtn.addEventListener('click', () => this._frReplaceOne());
        replaceAllBtn.addEventListener('click', () => this._frReplaceAll());
        closeBtn.addEventListener('click', () => this.closeFindReplace());
    }

    openFindReplace() {
        const bar = document.getElementById('findReplaceBar');
        if (!bar) return;
        bar.style.display = 'block';

        const replaceRow = document.getElementById('frReplaceRow');
        if (replaceRow) {
            replaceRow.style.display = this.isViewOnly ? 'none' : '';
        }
        const findInput = document.getElementById('frFindInput');
        const sel = window.getSelection();
        if (sel && sel.toString().trim()) {
            findInput.value = sel.toString().trim();
        }
        findInput.focus();
        findInput.select();
        this._frRun();
    }

    closeFindReplace() {
        const bar = document.getElementById('findReplaceBar');
        if (bar) bar.style.display = 'none';
        this._frClearHighlights();
        this._frMatches = [];
        this._frCurrent = -1;
        const countEl = document.getElementById('frCount');
        if (countEl) countEl.textContent = '';
        document.getElementById('textEditor')?.focus();
    }

    _frClearHighlights() {
        const editor = document.getElementById('textEditor');
        if (!editor) return;
        editor.querySelectorAll('mark.fr-highlight').forEach(mark => {
            const parent = mark.parentNode;
            while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
            parent.removeChild(mark);
            parent.normalize();
        });
    }

    _frRun() {
        this._frClearHighlights();
        this._frMatches = [];
        this._frCurrent = -1;
        const findInput = document.getElementById('frFindInput');
        const countEl = document.getElementById('frCount');
        const query = findInput.value;
        if (!query) {
            findInput.classList.remove('fr-no-match');
            if (countEl) countEl.textContent = '';
            this._frUpdateButtons();
            return;
        }
        const caseSensitive = document.getElementById('frCaseSensitive')?.checked;
        const editor = document.getElementById('textEditor');
        if (!editor) return;
        const textNodes = [];
        const walk = (node) => {
            if (node.nodeType === Node.TEXT_NODE) { textNodes.push(node); return; }
            if (node.nodeName === 'MARK') return;
            node.childNodes.forEach(walk);
        };
        walk(editor);
        const flags = caseSensitive ? 'g' : 'gi';
        const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escaped, flags);
        textNodes.forEach(textNode => {
            const text = textNode.nodeValue;
            let match;
            regex.lastIndex = 0;
            const parts = [];
            let lastIndex = 0;
            while ((match = regex.exec(text)) !== null) {
                if (match.index > lastIndex) {
                    parts.push(document.createTextNode(text.slice(lastIndex, match.index)));
                }
                const mark = document.createElement('mark');
                mark.className = 'fr-highlight';
                mark.textContent = match[0];
                parts.push(mark);
                this._frMatches.push(mark);
                lastIndex = regex.lastIndex;
            }
            if (parts.length === 0) return;
            if (lastIndex < text.length) parts.push(document.createTextNode(text.slice(lastIndex)));
            const frag = document.createDocumentFragment();
            parts.forEach(p => frag.appendChild(p));
            textNode.parentNode.replaceChild(frag, textNode);
        });
        const count = this._frMatches.length;
        if (countEl) countEl.textContent = count === 0 ? 'No results' : '';
        findInput.classList.toggle('fr-no-match', count === 0);
        if (count > 0) { this._frCurrent = 0; this._frHighlightCurrent(); }
        this._frUpdateButtons();
    }

    _frHighlightCurrent() {
        this._frMatches.forEach((m, i) => {
            m.classList.toggle('fr-current', i === this._frCurrent);
        });
        const cur = this._frMatches[this._frCurrent];
        if (cur) cur.scrollIntoView({ block: 'center', behavior: 'smooth' });
        const countEl = document.getElementById('frCount');
        if (countEl && this._frMatches.length > 0) {
            countEl.textContent = `${this._frCurrent + 1} / ${this._frMatches.length}`;
        }
    }

    _frMove(dir) {
        if (!this._frMatches.length) return;
        this._frCurrent = (this._frCurrent + dir + this._frMatches.length) % this._frMatches.length;
        this._frHighlightCurrent();
    }

    _frReplaceOne() {
        if (this.isViewOnly) return;
        if (this._frCurrent < 0 || !this._frMatches[this._frCurrent]) return;
        const replaceVal = document.getElementById('frReplaceInput')?.value || '';
        const mark = this._frMatches[this._frCurrent];
        const textNode = document.createTextNode(replaceVal);
        mark.parentNode.replaceChild(textNode, mark);
        this._frMatches.splice(this._frCurrent, 1);
        if (this._frCurrent >= this._frMatches.length) this._frCurrent = 0;
        if (this._frMatches.length > 0) this._frHighlightCurrent();
        else {
            const countEl = document.getElementById('frCount');
            if (countEl) countEl.textContent = 'No results';
        }
        this._frUpdateButtons();
        this.updateNoteContent();
    }

    _frReplaceAll() {

        if (this.isViewOnly) return;
        if (!this._frMatches.length) return;
        const replaceVal = document.getElementById('frReplaceInput')?.value || '';
        this._frMatches.forEach(mark => {
            const textNode = document.createTextNode(replaceVal);
            if (mark.parentNode) mark.parentNode.replaceChild(textNode, mark);
        });
        const count = this._frMatches.length;
        this._frMatches = [];
        this._frCurrent = -1;
        const countEl = document.getElementById('frCount');
        if (countEl) countEl.textContent = `Replaced ${count}`;
        document.getElementById('frFindInput')?.classList.remove('fr-no-match');
        this._frUpdateButtons();
        this.updateNoteContent();
        setTimeout(() => this._frRun(), 100);
    }

    _frUpdateButtons() {
        const has = this._frMatches.length > 0;
        const prevBtn = document.getElementById('frPrevBtn');
        const nextBtn = document.getElementById('frNextBtn');
        const replaceOneBtn = document.getElementById('frReplaceOneBtn');
        const replaceAllBtn = document.getElementById('frReplaceAllBtn');
        if (prevBtn) prevBtn.disabled = !has;
        if (nextBtn) nextBtn.disabled = !has;
        if (replaceOneBtn) replaceOneBtn.disabled = !has || this.isViewOnly;
        if (replaceAllBtn) replaceAllBtn.disabled = !has || this.isViewOnly;
    }
}
NotesApp.memoryStorageFallback = new Map();
document.addEventListener('DOMContentLoaded', () => {
    window.notesApp = new NotesApp();
    window.notesApp.ready.then(() => {
        if (!window.notesApp.openOwnedNoteFromUrl()) {
            window.notesApp.importNoteFromUrl();
        }
    });
});
window.addEventListener('beforeunload', () => {
    const app = window.notesApp;
    if (app && app.saveTimeout) { clearTimeout(app.saveTimeout); app.saveNotesToStorage(); }
});
