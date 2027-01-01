(function () {
    'use strict';

    var STORAGE_KEYS = {
        session: 'emerald.auth.session',
        returnUrl: 'emerald.auth.return_url',
        syncMeta: '__emerald_sync_meta_v1__',
        pendingContent: '__emerald_pending_content_v1__'
    };

    // Large per-item content keys are pulled lazily: indexes and small
    // items sync immediately, big contents download only when an app
    // actually opens them (see fetchSyncKeyNow + the storage hook).
    var DEFERRED_CONTENT_MIN_SIZE = 65536;
    var DEFERRED_CONTENT_PREFIXES = [
        'emerald.drive.files.',
        'en_chat_convs.',
        'emeraldcore.storage.suite.docs.',
        'emeraldcore.storage.suite.notes.',
        'emeraldcore.storage.suite.slides.',
        'emerald.sheets.workbook.',
        'emerald.decide.media.v1.'
    ];

    function isDeferredContentKey(key, entry) {
        if (!entry || !(Number(entry.size) > DEFERRED_CONTENT_MIN_SIZE)) return false;
        for (var i = 0; i < DEFERRED_CONTENT_PREFIXES.length; i++) {
            if (key.indexOf(DEFERRED_CONTENT_PREFIXES[i]) === 0) return true;
        }
        return false;
    }

    var HISTORY_KEY = 'emerald.activity.history.v1';
    var HISTORY_MAX_ENTRIES = 400;
    // Idle remote-check interval. Local changes sync immediately
    // (event-driven, see requestSyncFromLocalChange); this timer is only
    // the "did another device change anything?" check, and the server
    // answers it from a 1-row version check when nothing changed.
    var SYNC_POLL_MS = 60000;
    var SYNC_DEBOUNCE_MS = 300;
    var SYNC_MAX_BACKOFF_MS = 60000;
    var SYNC_REQUEST_TIMEOUT_MS = 15000;
    var SYNC_LOCK_TIMEOUT_MS = 12000;
    var SYNC_BATCH_MAX_BYTES = 4 * 1024 * 1024;
    // Keep key-list GETs below common proxy/request-line limits. Cloudflare
    // may reject an oversized OPTIONS preflight before the auth worker can
    // attach CORS headers, which otherwise looks like a CORS configuration
    // failure in the browser console.
    var SYNC_MAX_GET_URL_CHARS = 6000;
    // The auth worker caps a `keys` read at 200 entries.
    var SYNC_MAX_KEYS_PER_REQUEST = 200;
    var SYNC_SINGLE_KEY_MAX_BYTES = Math.floor(7.5 * 1024 * 1024);
    var SYNC_SLICE_CHARS = 262144;

    var autoSyncTimer = null;
    var autoSyncRunning = false;
    var storageSyncTimer = null;
    var syncRetryTimer = null;
    var syncInFlight = null;
    var performingSync = false;
    var immediateSyncStreak = 0;
    var syncKeyInFlight = {};
    var syncRequestedAgain = false;
    var syncListenersInstalled = false;
    var syncPendingLocal = false;
    var syncFailureCount = 0;
    var lastSyncAttemptAt = 0;
    var hasSyncedThisSession = false;
    var lastSyncEtag = '';
    var lastSyncAt = 0;
    var lastSyncError = null;
    var lastSyncErrorCode = '';
    var lastManifest = null;
    var lastProtocol2 = false;
    var syncTooLargeKeys = [];
    var syncSkippedSignatures = {};
    var syncState = 'idle';
    var realtimeDeviceSyncRunning = false;
    var realtimeDeviceInFlight = null;
    var realtimeDeviceFailures = 0;
    var lastDeviceRegistryHash = '';
    var initializationPromise = null;
    var resettingAccountData = false;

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

    function syncBackoffDelay() {
        if (!syncFailureCount) return SYNC_DEBOUNCE_MS;
        var base = Math.min(SYNC_MAX_BACKOFF_MS, 1000 * Math.pow(2, Math.min(syncFailureCount, 6)));
        var jitter = 0.75 + secureRandomInt(501) / 1000;
        return Math.min(SYNC_MAX_BACKOFF_MS, Math.round(base * jitter));
    }

    function getSyncState() {
        return {
            state: syncState,
            online: navigator.onLine !== false,
            syncing: syncState === 'syncing',
            pending: syncPendingLocal,
            lastSyncedAt: lastSyncAt,
            error: lastSyncError ? (lastSyncError.message || String(lastSyncError)) : '',
            failures: syncFailureCount,
            code: lastSyncErrorCode || '',
            tooLargeKeys: syncTooLargeKeys.slice()
        };
    }

    function setSyncState(next, extra) {
        syncState = next || 'idle';
        var detail = getSyncState();
        if (extra) Object.assign(detail, extra);
        try {
            window.dispatchEvent(new CustomEvent('emerald-sync-state', { detail: detail }));
        } catch (_) {}
    }

    function emitSyncComplete(snapshot) {
        try {
            window.dispatchEvent(new CustomEvent('emerald-sync-complete', {
                detail: { snapshot: snapshot || null, state: getSyncState() }
            }));
        } catch (_) {}
    }


    function requestSyncFromLocalChange(options) {
        if (resettingAccountData) return;
        // A fresh external change breaks any immediate-rerun streak;
        // reruns triggered by sync itself (internalRerun) must not.
        if (!options || !options.internalRerun) immediateSyncStreak = 0;
        syncPendingLocal = true;
        if (storageSyncTimer) {
            clearTimeout(storageSyncTimer);
        }
        if (syncRetryTimer) {
            clearTimeout(syncRetryTimer);
            syncRetryTimer = null;
        }

        var delay = options && options.immediate ? 0 : syncBackoffDelay();
        storageSyncTimer = setTimeout(async function () {
            storageSyncTimer = null;
            if (navigator.onLine === false) {
                setSyncState('offline');
                return;
            }
            try {
                var session = await getSession();
                if (!session || !session.token) {
                    setSyncState('signed-out');
                    return;
                }
                await syncCurrentData();
            } catch (_) {}
        }, delay);
    }

    function scheduleSyncRetry() {
        if (resettingAccountData) return;
        if (syncRetryTimer) clearTimeout(syncRetryTimer);
        syncRetryTimer = setTimeout(function () {
            syncRetryTimer = null;
            if (navigator.onLine === false) {
                setSyncState('offline');
                return;
            }
            getSession().then(function (session) {
                if (!session || !session.token) {
                    setSyncState('signed-out');
                    return null;
                }
                return syncCurrentData();
            }).catch(function () {});
        }, syncBackoffDelay());
    }

    // Idle polling: a fixed 60s remote check per visible tab. Local
    // changes are pushed immediately by requestSyncFromLocalChange, so
    // the poll never needs to run fast — and a completed round never
    // shortens the next interval. (The previous adaptive version reset
    // to 15s whenever a round reported "changed", which the hash/index
    // re-checks below did on every round, pinning tabs at 15s forever.)
    // Hidden tabs don't poll (visibilitychange syncs once on return).
    function scheduleAutoSyncPoll(delayOverrideMs) {
        if (!autoSyncRunning) return;
        if (autoSyncTimer) clearTimeout(autoSyncTimer);
        var delay = Math.floor(Number(delayOverrideMs) || 0);
        if (!(delay > 0)) {
            delay = SYNC_POLL_MS;
            if (syncFailureCount > 0) delay = Math.max(delay, syncBackoffDelay());
        }
        autoSyncTimer = window.setTimeout(function () {
            autoSyncTimer = null;
            if (!autoSyncRunning) return;
            if (navigator.onLine === false) {
                setSyncState('offline');
                scheduleAutoSyncPoll();
                return;
            }
            if (document.visibilityState === 'hidden') {
                scheduleAutoSyncPoll();
                return;
            }
            // Respect failure/degraded backoff: without this the poll
            // would override the exponential retry delay and hammer the
            // manifest/keys endpoints whenever a key keeps failing.
            if (syncFailureCount > 0 && lastSyncAttemptAt > 0) {
                var remaining = syncBackoffDelay() - (Date.now() - lastSyncAttemptAt);
                if (remaining > 0) {
                    scheduleAutoSyncPoll(remaining);
                    return;
                }
            }
            getSession().then(function (session) {
                if (!session || !session.token) {
                    stopAutoSync();
                    setSyncState('signed-out');
                    return null;
                }
                return syncCurrentData();
            }).then(function () {
                scheduleAutoSyncPoll();
            }).catch(function () {
                scheduleAutoSyncPoll();
            });
        }, delay);
    }

    function startAutoSync() {
        if (autoSyncRunning) return;
        autoSyncRunning = true;

        startRealtimeDeviceSync();
        setSyncState('idle');
        scheduleAutoSyncPoll();

        if (!syncListenersInstalled) {
            syncListenersInstalled = true;
            document.addEventListener('visibilitychange', function () {
                if (document.visibilityState === 'visible') requestSyncFromLocalChange();
            });

            // Writes made BY a sync round in flight must not retrigger
            // sync: the history flush at round start is captured in the
            // round's sync-meta snapshot, index merges are pushed in the
            // same round, and pulls/imports are already filtered above.
            // App writes during a round are still picked up: the round
            // re-reads sync meta at the end (pendingLocalChanges) and the
            // next poll covers anything else. Without this guard, sync's
            // own writes re-arm it forever at ~1 round/second.
            if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.subscribe === 'function') {
                window.EmeraldIDBStorage.subscribe(function (change) {
                    if (performingSync) return;
                    if (change && (change.key === STORAGE_KEYS.session || change.type === 'import' || change.type === 'meta')) return;
                    requestSyncFromLocalChange();
                });
            }

            if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.subscribeLocal === 'function') {
                window.EmeraldIDBStorage.subscribeLocal(function (change) {
                    if (performingSync) return;
                    if (change && (change.key === STORAGE_KEYS.session || change.type === 'import' || change.type === 'meta')) return;
                    requestSyncFromLocalChange();
                });
            }

            window.addEventListener('storage', function (event) {
                if (!event.key || shouldExcludeFromSync(event.key)) return;
                requestSyncFromLocalChange();
            });

            window.addEventListener('online', function () {
                syncFailureCount = 0;
                lastSyncError = null;
                requestSyncFromLocalChange({ immediate: true });
                pollDeviceRegistry().catch(function () {});
            });

            window.addEventListener('offline', function () {
                setSyncState('offline');
            });

            window.addEventListener('emerald-device-removed', function () {
                requestSyncFromLocalChange({ immediate: true });
            });
        }
    }

    async function pollDeviceRegistry() {
        if (resettingAccountData) return null;
        if (realtimeDeviceInFlight) return realtimeDeviceInFlight;
        realtimeDeviceInFlight = (async function () {
            var session = await getSession();
            if (!session || !session.token) return null;

            try {
                var result = await fetchJson('/api/auth/devices', {
                    method: 'GET',
                    headers: { Authorization: 'Bearer ' + session.token }
                });
                realtimeDeviceFailures = 0;
                var snapshot = {
                    'emerald.account.devices': Array.isArray(result.devices) ? result.devices : [],
                    'emerald.account.signout_requests': result.signOutRequests && typeof result.signOutRequests === 'object'
                        ? result.signOutRequests : {}
                };
                var registry = {
                    devices: Array.isArray(snapshot['emerald.account.devices']) ? snapshot['emerald.account.devices'] : [],
                    signOutRequests: snapshot['emerald.account.signout_requests'] && typeof snapshot['emerald.account.signout_requests'] === 'object'
                        ? snapshot['emerald.account.signout_requests'] : {}
                };
                var hash = JSON.stringify(registry);
                if (hash === lastDeviceRegistryHash) return snapshot;
                lastDeviceRegistryHash = hash;

                await importDeviceRegistry(snapshot);
                try {
                    window.dispatchEvent(new CustomEvent('emerald-sync-complete', {
                        detail: { snapshot: snapshot }
                    }));
                } catch (_) {}
                return snapshot;
            } catch (error) {
                // Count failures so the poll backs off (see
                // startRealtimeDeviceSync): while the worker is down every
                // tab polling every 5s only keeps it down.
                realtimeDeviceFailures = Math.min(realtimeDeviceFailures + 1, 6);
                if (error && error.status === 403 && error.code === 'DEVICE_SIGNED_OUT') {
                    await clearSession();
                }
                if (error && error.status === 403 && error.code === 'PASSWORD_CHANGED') {
                    await clearSession();
                }
                if (error && error.status === 403 && error.code === 'ACCOUNT_DATA_RESET') {
                    var resetSession = await getSession();
                    await clearAccountDataLocal(resetSession && resetSession.user && resetSession.user.email || '');
                    await clearSession();
                }
                return null;
            }
        })();

        try {
            return await realtimeDeviceInFlight;
        } finally {
            realtimeDeviceInFlight = null;
        }
    }

    // The device registry rides along with normal sync rounds (its keys
    // are fetched when their manifest stamps move, and every sync checks
    // server-side sign-out), and pollDeviceRegistry is still called on
    // login/logout/'online'. A separate 60s device timer — plus
    // focus/visibility triggers firing on every tab switch — only
    // duplicated those reads, so there is no standalone device poll.
    function startRealtimeDeviceSync() {
        realtimeDeviceSyncRunning = true;
    }

    function stopRealtimeDeviceSync() {
        realtimeDeviceSyncRunning = false;
        realtimeDeviceFailures = 0;
        lastDeviceRegistryHash = '';
    }

    function stopAutoSync() {
        autoSyncRunning = false;
        stopRealtimeDeviceSync();
        if (autoSyncTimer) {
            clearTimeout(autoSyncTimer);
            autoSyncTimer = null;
        }
        if (storageSyncTimer) {
            clearTimeout(storageSyncTimer);
            storageSyncTimer = null;
        }
        if (syncRetryTimer) {
            clearTimeout(syncRetryTimer);
            syncRetryTimer = null;
        }
    }

    function getApiBase() {
        if (window.EMERALD_AUTH_API_BASE) return window.EMERALD_AUTH_API_BASE.replace(/\/+$/, '');
        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            return 'http://localhost:8787';
        }
        return 'https://emeraldnetwork-auth.iceemerald.workers.dev';
    }

    function waitForStorage() {
        if (!window.EmeraldIDBStorage || !window.EmeraldIDBStorage.ready) return Promise.resolve();
        return window.EmeraldIDBStorage.ready();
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

    function getCurrentDeviceInfo() {
        return {
            id: getDeviceId(),
            name: navigator.platform || 'This device',
            userAgent: (navigator.userAgent || '').slice(0, 120),
            language: navigator.language || '',
            addedAt: Date.now(),
            current: false
        };
    }

    // Sessions live in IndexedDB (persistent / Remember me) or in
    // sessionStorage (ephemeral: unchecked Remember me). localStorage
    // is never used for the session. Ephemeral sessions are also seeded
    // into the IndexedDB in-memory cache only (memoryOnly), so account
    // scoping in idb-storage.js keeps working in this tab without any
    // persistent copy being written.
    function isValidSession(session) {
        return !!(session && session.user && session.token);
    }

    function readEphemeralSession() {
        try {
            var raw = sessionStorage.getItem(STORAGE_KEYS.session);
            if (!raw) return null;
            var parsed = JSON.parse(raw);
            return isValidSession(parsed) ? parsed : null;
        } catch (_) { return null; }
    }

    function writeEphemeralSession(session) {
        try {
            sessionStorage.setItem(STORAGE_KEYS.session, JSON.stringify(session));
            var readBack = readEphemeralSession();
            return !!(readBack && readBack.token === session.token);
        } catch (_) { return false; }
    }

    function removeEphemeralSession() {
        try { sessionStorage.removeItem(STORAGE_KEYS.session); } catch (_) {}
    }

    function seedSessionCache(session) {
        try {
            if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.setJSONSync === 'function') {
                window.EmeraldIDBStorage.setJSONSync(STORAGE_KEYS.session, session, { memoryOnly: true });
            }
        } catch (_) {}
    }

    function decodeJwtPayload(token) {
        try {
            var parts = String(token || '').split('.');
            if (parts.length !== 3) return null;
            var decoded = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'));
            return JSON.parse(decoded);
        } catch (_) { return null; }
    }

    async function getSession() {
        await waitForStorage();

        var ephemeral = readEphemeralSession();
        var stored = null;
        if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.getJSONSync === 'function') {
            try { stored = window.EmeraldIDBStorage.getJSONSync(STORAGE_KEYS.session) || null; } catch (_) { stored = null; }
        }
        if (!isValidSession(stored)) stored = null;

        if (!ephemeral && !stored) return null;
        if (!ephemeral) return stored;
        if (!stored) {
            seedSessionCache(ephemeral);
            return ephemeral;
        }

        // Both copies exist (crash mid-switch, or the memory-only cache
        // seeded from this tab's ephemeral session). Newest wins.
        var ephemeralUpdatedAt = Number(ephemeral.updatedAt) || 0;
        var storedUpdatedAt = Number(stored.updatedAt) || 0;
        var sameSession = ephemeral.token === stored.token;

        if (ephemeralUpdatedAt >= storedUpdatedAt) {
            if (!sameSession) {
                // Self-heal: an ephemeral login must never leave a
                // persistent copy behind in IndexedDB.
                try {
                    if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.delete === 'function') {
                        await window.EmeraldIDBStorage.delete(STORAGE_KEYS.session);
                    }
                } catch (_) {}
                seedSessionCache(ephemeral);
            }
            return ephemeral;
        }

        // Persistent copy is newer: drop the stale ephemeral one so it
        // cannot resurrect later if the persistent copy is removed.
        // (This branch only runs when the ephemeral copy is strictly
        // older, so it is always safe to remove here.)
        removeEphemeralSession();
        return stored;
    }

    function emitSessionChanged() {
        try {
            window.dispatchEvent(new CustomEvent('emerald-auth-changed', {
                detail: { type: 'session-change' }
            }));
        } catch (_) {}
    }

    // options.persistent defaults to true (only explicit false is
    // ephemeral), which keeps exported-API callers and Google
    // callbacks persistent by default. Write the new store first,
    // then clear the opposite one, so a crash mid-switch can leave
    // both copies but getSession() tiebreaks by updatedAt.
    async function setSession(session, options) {
        await waitForStorage();

        var persistent = !options || options.persistent !== false;

        if (session && !persistent) {
            writeEphemeralSession(session);
            try {
                if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.delete === 'function') {
                    await window.EmeraldIDBStorage.delete(STORAGE_KEYS.session);
                }
            } catch (_) {}
            // If sessionStorage was unavailable, this memory-only seed
            // is the fallback: the session lives until navigation and
            // is never silently persisted to IndexedDB.
            seedSessionCache(session);
        } else {
            if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.setJSON === 'function') {
                await window.EmeraldIDBStorage.setJSON(STORAGE_KEYS.session, session || null);
            }
            removeEphemeralSession();
        }

        hasSyncedThisSession = false;
        lastSyncEtag = '';
        lastSyncAt = 0;
        lastSyncError = null;
        lastSyncErrorCode = '';
        lastManifest = null;
        lastProtocol2 = false;
        syncTooLargeKeys = [];
        syncSkippedSignatures = {};
        syncFailureCount = 0;
        syncPendingLocal = !!session;

        emitSessionChanged();
    }

    async function revokeDevice(deviceId, options) {
        await waitForStorage();
        var id = deviceId || getDeviceId();
        if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.getJSON === 'function') {
            try {
                var devices = await window.EmeraldIDBStorage.getJSON('emerald.account.devices');
                if (Array.isArray(devices)) {
                    await window.EmeraldIDBStorage.setJSON('emerald.account.devices', devices.filter(function (device) {
                        return !device || device.id !== id;
                    }));
                }
            } catch (_) {}
        }
        await syncCurrentData().catch(function () {});
        if (!options || options.clearSession !== false) await clearSession();
        return true;
    }

    async function signOutDevice(deviceId) {
        var session = await getSession();
        if (!session || !session.token || !deviceId) return false;
        await fetchJson('/api/auth/device-action', {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + session.token },
            body: JSON.stringify({ action: 'remove', deviceId: deviceId })
        });
        await pollDeviceRegistry().catch(function () {});
        return true;
    }

    async function logoutCurrentDevice() {
        var session = await getSession();
        var currentId = getDeviceId();
        if (session && session.token && currentId) {
            try {
                await fetchJson('/api/auth/device-action', {
                    method: 'POST',
                    headers: { Authorization: 'Bearer ' + session.token },
                    body: JSON.stringify({ action: 'logout', deviceId: currentId })
                });
            } catch (_) {}
        }
        await clearSession();
        return true;
    }

    async function clearAccountDataLocal(email) {
        await waitForStorage();
        var snapshot = {};
        try { snapshot = await exportAccountData(); } catch (_) {}
        var storage = window.EmeraldIDBStorage;
        if (storage && typeof storage.delete === 'function') {
            await Promise.all(Object.keys(snapshot).filter(function (key) {
                return key !== STORAGE_KEYS.syncMeta;
            }).map(function (key) {
                return Promise.resolve(storage.delete(key, null, {
                    preserveSyncMeta: true,
                    type: 'import'
                })).catch(function () {});
            }));
            if (email) {
                try { await storage.delete(STORAGE_KEYS.syncMeta, email, { type: 'meta' }); } catch (_) {}
            }
            if (typeof storage.clearLegacyCaches === 'function') {
                try { await storage.clearLegacyCaches(); } catch (_) {}
            }
        } else {
            Object.keys(snapshot).forEach(function (key) {
                if (key === STORAGE_KEYS.syncMeta) return;
                try { localStorage.removeItem(key); } catch (_) {}
            });
            if (email) {
                try { localStorage.removeItem('acct:' + email + ':' + STORAGE_KEYS.syncMeta); } catch (_) {}
            }
        }
        if (email) try { localStorage.removeItem('emerald.account.profile.' + email); } catch (_) {}
        try { localStorage.removeItem('emerald.account.devices'); } catch (_) {}
        lastSyncEtag = '';
        if (window.EmeraldHistory && typeof window.EmeraldHistory.resetLocal === 'function') {
            try { window.EmeraldHistory.resetLocal(); } catch (_) {}
        }
    }

    async function resetAccountData() {
        await waitForStorage();
        var session = await getSession();
        if (!session || !session.token) throw new Error('Sign in again to delete account data.');

        // Preserve the current persistence mode across the token refresh:
        // ephemeral when this tab's sessionStorage session is the current
        // one (or the token claim says remember:false, covering the
        // memory-only fallback). Absent claim => persistent.
        var ephemeralSession = readEphemeralSession();
        var tokenPayload = decodeJwtPayload(session.token);
        var preservePersistent = !(
            (ephemeralSession && ephemeralSession.token === session.token) ||
            (tokenPayload && tokenPayload.remember === false)
        );

        resettingAccountData = true;
        stopAutoSync();
        if (syncInFlight) {
            try { await syncInFlight; } catch (_) {}
        }
        if (realtimeDeviceInFlight) {
            try { await realtimeDeviceInFlight; } catch (_) {}
        }
        syncRequestedAgain = false;

        try {
            var result = await fetchJson('/api/auth/data-reset', {
                method: 'POST',
                headers: { Authorization: 'Bearer ' + session.token }
            });
            if (!result || !result.session || !result.session.token) {
                throw new Error('The account data reset could not be confirmed.');
            }

            await setSession(result.session, { persistent: preservePersistent });
            await clearAccountDataLocal(session.user && session.user.email || '');
            syncPendingLocal = false;
            hasSyncedThisSession = false;
            lastSyncEtag = '';
            lastSyncAt = 0;
            resettingAccountData = false;
            setSyncState('idle');
            startAutoSync();
            return true;
        } catch (error) {
            resettingAccountData = false;
            startAutoSync();
            requestSyncFromLocalChange({ immediate: true });
            throw error;
        }
    }

    async function clearSession() {
        stopAutoSync();
        syncPendingLocal = false;
        syncFailureCount = 0;
        hasSyncedThisSession = false;
        lastSyncEtag = '';
        lastSyncError = null;
        lastSyncErrorCode = '';
        lastManifest = null;
        lastProtocol2 = false;
        syncTooLargeKeys = [];
        syncSkippedSignatures = {};
        setSyncState('signed-out');
        await waitForStorage();

        if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.delete === 'function') {
            try { await window.EmeraldIDBStorage.delete(STORAGE_KEYS.session); } catch (_) {}
        }

        try { localStorage.removeItem(STORAGE_KEYS.returnUrl); } catch (_) {}
        try { sessionStorage.removeItem(STORAGE_KEYS.returnUrl); } catch (_) {}
        removeEphemeralSession();

        try {
            if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.getJSONSync === 'function') {
                window.EmeraldIDBStorage.setJSONSync(STORAGE_KEYS.session, null);
            }
        } catch (_) {}

        emitSessionChanged();
    }

    async function fetchJson(path, options) {
        var requestOptions = Object.assign({}, options || {});
        var fetchUrl = getApiBase() + path;
        var timeoutMs = Number(requestOptions.timeoutMs) || SYNC_REQUEST_TIMEOUT_MS;
        var allowNotModified = !!requestOptions.allowNotModified;
        delete requestOptions.timeoutMs;
        delete requestOptions.allowNotModified;

        var headers = Object.assign({ 'Content-Type': 'application/json' }, requestOptions.headers || {});
        var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var timer = controller ? setTimeout(function () {
            try { controller.abort(); } catch (_) {}
        }, timeoutMs) : null;

        var response;
        try {
            response = await fetch(fetchUrl, Object.assign({}, requestOptions, {
                credentials: 'include',
                // Sync responses carry ETags; never let the HTTP cache
                // answer a manifest/snapshot request with a stale copy.
                cache: 'no-store',
                headers: headers,
                signal: controller ? controller.signal : requestOptions.signal
            }));
        } catch (error) {
            if (timer) clearTimeout(timer);
            if (error && error.name === 'AbortError') {
                var timeoutError = new Error('The request timed out. Please try again.');
                timeoutError.code = 'TIMEOUT';
                throw timeoutError;
            }
            throw error;
        }
        if (timer) clearTimeout(timer);

        if (allowNotModified && response.status === 304) {
            return {
                __notModified: true,
                etag: response.headers.get('ETag') || lastSyncEtag
            };
        }

        var data = null;
        var text = '';
        try {
            text = await response.text();
            data = text ? JSON.parse(text) : null;
        } catch (_) {
            data = null;
        }

        if (!response.ok) {
            var reason = data && data.error ? data.error : (data && data.message ? data.message : 'Request failed.');
            var requestError = new Error(reason);
            requestError.status = response.status;
            requestError.code = data && data.code ? data.code : null;
            if (response.status === 503 && !data) {
                // A non-JSON 503 means the response never came from the
                // worker itself (e.g. Cloudflare rejected the invocation):
                // retrying with backoff is right, claiming a CORS/config
                // problem is not.
                requestError.message = 'The sync service is unavailable right now. Your data is safe on this device and will retry automatically.';
                requestError.code = 'SERVICE_UNAVAILABLE';
            }
            throw requestError;
        }

        if (data && typeof data === 'object' && !data.etag) {
            var responseEtag = response.headers.get('ETag');
            if (responseEtag) data.etag = responseEtag;
        }

        return data;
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

    function isAccountUrl(value) {
        if (!value) return false;
        try {
            var parsed = new URL(value, window.location.origin);
            return parsed.origin === window.location.origin && /(?:^|\/)account\.html\/?$/i.test(parsed.pathname);
        } catch (_) {
            return false;
        }
    }

    function getReturnUrl() {
        var params = new URLSearchParams(window.location.search);
        var redirect = params.get('redirect');
        if (redirect) {
            var safeRedirect = sanitizeRedirectTarget(redirect, window.location.origin + '/');
            if (safeRedirect && !isAccountUrl(safeRedirect)) return safeRedirect;
            return window.location.origin + '/';
        }

        try {
            var saved = sessionStorage.getItem(STORAGE_KEYS.returnUrl);
            var safeSaved = sanitizeRedirectTarget(saved, null);
            if (safeSaved && !isAccountUrl(safeSaved)) return safeSaved;
        } catch (_) {}

        if (window.location.pathname === '/account.html' || window.location.pathname.endsWith('/account.html')) {

            return window.location.origin + '/account.html';
        }

        if (window.location.origin) {
            return window.location.origin + window.location.pathname + window.location.search;
        }

        return '/';
    }

    function rememberReturnUrl(url) {
        var safeUrl = sanitizeRedirectTarget(url, null);
        if (!safeUrl || isAccountUrl(safeUrl)) return;
        try {
            sessionStorage.setItem(STORAGE_KEYS.returnUrl, safeUrl);
        } catch (_) {}
    }

    function getAuthCallbackFromUrl() {
        var params = new URLSearchParams(window.location.search);
        var token = params.get('auth_session');
        var email = params.get('auth_email');
        var provider = params.get('auth_provider');
        var deviceId = params.get('auth_device') || getDeviceId();

        if (!token || !email) return null;

        return {
            deviceId: deviceId,
            user: {
                email: String(email).trim().toLowerCase(),
                provider: provider || 'google'
            },
            token: token,
            updatedAt: Date.now()
        };
    }

    async function consumeAuthCallbackFromUrl() {
        var auth = getAuthCallbackFromUrl();
        if (!auth) return false;

        await setSession(auth);
        startAutoSync();
        syncCurrentData().catch(function () {});

        var savedReturnUrl = null;
        try {
            var saved = sessionStorage.getItem(STORAGE_KEYS.returnUrl);
            savedReturnUrl = sanitizeRedirectTarget(saved, null);
        } catch (_) {}

        var redirectTarget = savedReturnUrl || getReturnUrl();
        if (!redirectTarget) {

            redirectTarget = window.location.origin + '/account.html';
        }

        var cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('auth_session');
        cleanUrl.searchParams.delete('auth_email');
        cleanUrl.searchParams.delete('auth_provider');

        if (window.history && window.history.replaceState) {
            window.history.replaceState({}, '', cleanUrl.toString());
        }

        window.location.assign(sanitizeRedirectTarget(redirectTarget, window.location.origin + '/'));
        return true;
    }

    async function login(email, password, options) {
        var remember = !options || options.remember !== false;
        var result = await fetchJson('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({
                email: email,
                password: password,
                remember: remember,
                redirect: getReturnUrl(),
                deviceId: getDeviceId(),
                device: getCurrentDeviceInfo()
            })
        });

        if (result && result.session) {
            await setSession(result.session, { persistent: remember });
            startAutoSync();
            syncCurrentData().catch(function () {});
            pollDeviceRegistry().catch(function () {});
        }

        return result;
    }

    async function register(email, password) {
        var result = await fetchJson('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify({
                email: email,
                password: password,
                redirect: getReturnUrl(),
                deviceId: getDeviceId(),
                device: getCurrentDeviceInfo()
            })
        });

        if (result && result.session) {
            await setSession(result.session, { persistent: true });
            startAutoSync();
            syncCurrentData().catch(function () {});
            pollDeviceRegistry().catch(function () {});
        }

        return result;
    }

    async function requestPasswordReset(email) {
        return fetchJson('/api/auth/forgot-password', {
            method: 'POST',
            body: JSON.stringify({ email: email })
        });
    }

    async function resetPassword(token, password) {
        var result = await fetchJson('/api/auth/reset-password', {
            method: 'POST',
            body: JSON.stringify({
                token: token,
                password: password,
                deviceId: getDeviceId(),
                device: getCurrentDeviceInfo()
            })
        });

        if (result && result.session) {
            await setSession(result.session, { persistent: true });
            startAutoSync();
            syncCurrentData().catch(function () {});
            pollDeviceRegistry().catch(function () {});
        }

        return result;
    }

    function mergeDeviceLists(localList, remoteList) {
        var merged = [];
        var byId = {};
        (localList || []).concat(remoteList || []).forEach(function (device) {
            if (!device || !device.id) return;
            var existing = byId[device.id];
            var candidate = existing && Number(existing.addedAt || 0) >= Number(device.addedAt || 0)
                ? existing
                : device;
            if (!existing) {
                merged.push(candidate);
                byId[device.id] = candidate;
            } else {
                var index = merged.indexOf(existing);
                merged[index] = candidate;
                byId[device.id] = candidate;
            }
        });
        return merged.map(function (device) {
            return Object.assign({}, device, { current: false });
        }).sort(function (first, second) {
            return Number(second.addedAt || 0) - Number(first.addedAt || 0);
        });
    }

    function hashHistoryText(value) {
        var text = String(value || '');
        var hash = 2166136261;
        for (var index = 0; index < text.length; index++) {
            hash ^= text.charCodeAt(index);
            hash = Math.imul(hash, 16777619);
        }
        return (hash >>> 0).toString(36);
    }

    function normalizeHistoryEntry(value) {
        if (!value || typeof value !== 'object') return null;
        var t = Number(value.t) || 0;
        if (!t) return null;
        var entry = {
            id: typeof value.id === 'string' && value.id ? value.id : '',
            t: t,
            kind: String(value.kind || 'action'),
            label: String(value.label || value.title || 'Action').slice(0, 240),
            title: String(value.title || value.label || 'Action').slice(0, 240),
            path: String(value.path || '/').slice(0, 500),
            n: Math.max(1, Number(value.n) || 1)
        };
        if (!entry.id) {
            entry.id = 'h_' + t.toString(36) + '_' +
                hashHistoryText([entry.kind, entry.path, entry.label, entry.n].join('\u0001'));
        }
        return entry;
    }

    function normalizeHistoryPayload(value) {
        if (!value) return null;
        var list = null;
        var updatedAt = 0;
        var clearedAt = 0;
        if (Array.isArray(value)) {
            list = value;
        } else if (typeof value === 'object') {
            list = Array.isArray(value.entries) ? value.entries : null;
            updatedAt = Number(value.updatedAt) || 0;
            clearedAt = Number(value.clearedAt) || 0;
        }
        if (!list) return null;

        var byId = {};
        var entries = [];
        list.forEach(function (item) {
            var entry = normalizeHistoryEntry(item);
            if (!entry || entry.t <= clearedAt) return;
            var existing = byId[entry.id];
            if (!existing) {
                byId[entry.id] = entry;
                entries.push(entry);
            } else if (entry.t > existing.t || (entry.t === existing.t && entry.n > existing.n)) {
                entries[entries.indexOf(existing)] = entry;
                byId[entry.id] = entry;
            }
        });
        entries.sort(function (first, second) {
            return second.t - first.t || (second.n || 1) - (first.n || 1);
        });
        return {
            v: 2,
            updatedAt: updatedAt,
            clearedAt: clearedAt,
            entries: entries.slice(0, HISTORY_MAX_ENTRIES)
        };
    }

    function mergeHistoryValues(first, second) {
        var firstPayload = normalizeHistoryPayload(first);
        var secondPayload = normalizeHistoryPayload(second);
        if (!firstPayload && !secondPayload) return null;

        var clearedAt = Math.max(
            firstPayload ? firstPayload.clearedAt : 0,
            secondPayload ? secondPayload.clearedAt : 0
        );
        var combined = (firstPayload ? firstPayload.entries : [])
            .concat(secondPayload ? secondPayload.entries : [])
            .filter(function (entry) { return entry.t > clearedAt; });
        var merged = normalizeHistoryPayload({ entries: combined, clearedAt: clearedAt });
        var updatedAt = Math.max(
            firstPayload ? firstPayload.updatedAt : 0,
            secondPayload ? secondPayload.updatedAt : 0,
            clearedAt,
            merged.entries.length ? merged.entries[0].t : 0
        );
        merged.updatedAt = updatedAt;
        return merged;
    }

    function withSyncLock(task) {
        var locks = typeof navigator !== 'undefined' ? navigator.locks : null;
        if (!locks || typeof locks.request !== 'function') {
            return Promise.resolve().then(task);
        }

        return new Promise(function (resolve, reject) {
            var settled = false;
            var timedOut = false;
            var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;

            function runFallback() {
                Promise.resolve().then(task).then(resolve, reject);
            }

            var timer = setTimeout(function () {
                timedOut = true;
                try { if (controller) controller.abort(); } catch (_) {}
                if (!settled) {
                    settled = true;
                    runFallback();
                }
            }, SYNC_LOCK_TIMEOUT_MS);

            var options = { mode: 'exclusive' };
            if (controller) options.signal = controller.signal;

            locks.request('emerald-sync', options, function () {
                if (timedOut) return undefined;
                clearTimeout(timer);
                return Promise.resolve().then(task).then(function (result) {
                    if (!settled) {
                        settled = true;
                        resolve(result);
                    }
                    return result;
                }, function (error) {
                    if (!settled) {
                        settled = true;
                        reject(error);
                    }
                    throw error;
                });
            }).catch(function (error) {
                clearTimeout(timer);
                if (settled) return;
                if (timedOut) {
                    settled = true;
                    runFallback();
                    return;
                }

                settled = true;
                runFallback();
            });
        });
    }

    function syncCurrentData() {
        if (resettingAccountData) return Promise.resolve(null);
        if (syncInFlight) {
            syncRequestedAgain = true;
            syncPendingLocal = true;
            return syncInFlight;
        }

        lastSyncAttemptAt = Date.now();
        syncInFlight = withSyncLock(function () {
            return performSync();
        });

        return syncInFlight.then(function (result) {
            if (result && result.degraded) {
                // Partial failure (some keys isolated): retry with the
                // same exponential backoff as hard failures instead of
                // looping immediately. Immediate retries here previously
                // hammered manifest/keys endpoints in a tight loop.
                syncFailureCount = Math.min(syncFailureCount + 1, 8);
                syncPendingLocal = true;
                scheduleSyncRetry();
            } else {
                syncFailureCount = 0;
                if (result && (result.pendingLocalChanges || (result.tooLargeKeys && result.tooLargeKeys.length))) {
                    syncPendingLocal = true;
                } else if (result) {
                    syncPendingLocal = false;
                }
            }
            return result;
        }).catch(function (error) {
            syncFailureCount = Math.min(syncFailureCount + 1, 8);
            lastSyncError = error || new Error('Sync failed.');
            lastSyncErrorCode = (error && error.code) || '';
            syncPendingLocal = true;
            setSyncState(navigator.onLine === false ? 'offline' : 'error');
            scheduleSyncRetry();
            throw error;
        }).finally(function () {
            syncInFlight = null;
            if (syncRequestedAgain) {
                syncRequestedAgain = false;
                // Safety net against self-retriggering rounds: at most 2
                // consecutive immediate reruns, then stop and let the
                // next scheduled poll / retry pick the changes up. A
                // round that keeps asking to rerun itself forever (its
                // own writes re-arming it) must never spin at ~1/sec.
                if (immediateSyncStreak < 2) {
                    immediateSyncStreak++;
                    requestSyncFromLocalChange({ internalRerun: true });
                } else {
                    immediateSyncStreak = 0;
                    syncPendingLocal = true;
                    if (autoSyncRunning && !autoSyncTimer) scheduleAutoSyncPoll();
                }
            } else {
                immediateSyncStreak = 0;
            }
        });
    }

    function snapshotValueUpdatedAt(value) {
        if (!value || typeof value !== 'object' || Array.isArray(value)) return 0;
        var raw = value.updatedAt;
        if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
        var parsed = Date.parse(raw);
        return Number.isFinite(parsed) ? parsed : 0;
    }

    async function hashSyncValueText(value) {
        var text = String(value || '');
        try {
            var digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
            var bytes = new Uint8Array(digest);
            var hex = '';
            for (var index = 0; index < 8; index++) {
                hex += bytes[index].toString(16).padStart(2, '0');
            }
            return hex;
        } catch (_) {}
        var hash = 2166136261;
        for (var fallbackIndex = 0; fallbackIndex < text.length; fallbackIndex++) {
            hash ^= text.charCodeAt(fallbackIndex);
            hash = Math.imul(hash, 16777619);
        }
        return (hash >>> 0).toString(16);
    }

    function utf8ByteLength(text) {
        try { return new TextEncoder().encode(text).length; } catch (_) {}
        try { return unescape(encodeURIComponent(text)).length; } catch (_) { return text.length; }
    }

    async function runPool(items, worker, concurrency) {
        var nextIndex = 0;
        var lanes = Math.max(1, Math.min(concurrency || 1, (items && items.length) || 1));
        async function lane() {
            while (nextIndex < items.length) {
                var index = nextIndex++;
                await worker(items[index], index);
            }
        }
        var tasks = [];
        for (var laneIndex = 0; laneIndex < lanes; laneIndex++) tasks.push(lane());
        await Promise.all(tasks);
    }

    async function performSync() {
        var session = await getSession();
        if (!session || !session.token) {
            setSyncState('signed-out');
            return null;
        }
        if (navigator.onLine === false) {
            setSyncState('offline');
            return null;
        }
        var storage = window.EmeraldIDBStorage;
        if (!storage || typeof storage.getSyncMeta !== 'function' || typeof storage.listKeys !== 'function'
            || typeof storage.getRaw !== 'function' || typeof storage.setRaw !== 'function'
            || typeof storage.setSyncMeta !== 'function') {
            return null;
        }
        performingSync = true;
        try {
            return await performSyncRaw(session);
        } finally {
            performingSync = false;
        }
    }

    // Raw/dirty-key sync: never parses the whole local database. It compares
    // per-key sync stamps (local meta vs server manifest), then reads,
    // uploads, downloads, or imports only the keys that actually changed.
    // Returns null if the server does not speak the manifest protocol.
    async function performSyncRaw(session) {
        var storage = window.EmeraldIDBStorage;
        var email = session.user && session.user.email ? session.user.email : '';

        async function handleAuthSyncError(error) {
            if (!error) return;
            if (error.status === 401 || error.status === 404) await clearSession();
            if (error.status === 403 && error.code === 'DEVICE_SIGNED_OUT') await clearSession();
            if (error.status === 403 && error.code === 'PASSWORD_CHANGED') await clearSession();
            if (error.status === 403 && error.code === 'ACCOUNT_DATA_RESET') {
                var resetSession = await getSession();
                await clearAccountDataLocal(resetSession && resetSession.user && resetSession.user.email || email || '');
                await clearSession();
            }
        }

        setSyncState('syncing');
        if (window.EmeraldHistory && typeof window.EmeraldHistory.flush === 'function') {
            try { await window.EmeraldHistory.flush(); } catch (_) {}
        }

        function authHeaders() {
            return { Authorization: 'Bearer ' + session.token };
        }

        var startMeta = { updated: {}, deleted: {} };
        try { startMeta = await storage.getSyncMeta(); } catch (_) {}
        if (!startMeta || typeof startMeta !== 'object') startMeta = { updated: {}, deleted: {} };
        if (!startMeta.updated || typeof startMeta.updated !== 'object') startMeta.updated = {};
        if (!startMeta.deleted || typeof startMeta.deleted !== 'object') startMeta.deleted = {};

        var localKeysList = [];
        try { localKeysList = await storage.listKeys(); } catch (_) {}
        if (!Array.isArray(localKeysList)) localKeysList = [];
        var localKeySet = {};
        localKeysList.forEach(function (key) { localKeySet[key] = true; });

        function localUpd(key) { return Number(startMeta.updated[key]) || 0; }
        function localDel(key) { return Number(startMeta.deleted[key]) || 0; }

        var manifestHeaders = authHeaders();
        if (lastManifest && lastSyncEtag) manifestHeaders['If-None-Match'] = lastSyncEtag;
        var remote;
        try {
            remote = await fetchJson('/api/auth/sync?manifest=1', {
                method: 'GET',
                headers: manifestHeaders,
                allowNotModified: true
            });
        } catch (error) {
            await handleAuthSyncError(error);
            throw error;
        }

        var manifest = null;
        var resultEtag = '';
        var manifestReused = false;
        if (remote && remote.__notModified && lastManifest) {
            manifest = lastManifest;
            manifestReused = true;
            resultEtag = remote.etag || lastSyncEtag;
        } else if (remote && remote.keys && typeof remote.keys === 'object' && !Array.isArray(remote.keys)) {
            manifest = remote.keys;
            resultEtag = typeof remote.etag === 'string' && remote.etag ? remote.etag : '';
        } else {
            return null;
        }

        var SPECIAL_KEYS = {};
        SPECIAL_KEYS[HISTORY_KEY] = true;
        SPECIAL_KEYS['emerald.account.devices'] = true;
        SPECIAL_KEYS['emerald.account.signout_requests'] = true;
        SPECIAL_KEYS['emerald.account.revoked_devices'] = true;

        var pullKeys = [];
        var pullDeleteKeys = [];
        var pushKeys = [];
        var hashCheckKeys = [];
        var deferredKeys = [];

        var allKeysSet = new Set();
        localKeysList.forEach(function (key) { allKeysSet.add(key); });
        Object.keys(manifest).forEach(function (key) { allKeysSet.add(key); });
        Object.keys(startMeta.updated).forEach(function (key) { allKeysSet.add(key); });
        Object.keys(startMeta.deleted).forEach(function (key) { allKeysSet.add(key); });

        allKeysSet.forEach(function (key) {
            if (key === STORAGE_KEYS.syncMeta || shouldExcludeFromSync(key) || SPECIAL_KEYS[key]) return;
            var entry = manifest[key] || null;
            var rU = entry ? (Number(entry.updated) || 0) : 0;
            var rD = entry ? (Number(entry.deleted) || 0) : 0;
            var lU = localUpd(key);
            var lD = localDel(key);
            var hasLocal = !!localKeySet[key];
            var remoteDeleted = rD > 0 && rD >= rU;
            if (remoteDeleted) {
                if (lD >= rD && lD > 0) return;
                if (hasLocal && lU > rD) { pushKeys.push(key); return; }
                if (hasLocal || lU > 0) pullDeleteKeys.push(key);
                return;
            }
            if (lU > rU || lD > rD) { pushKeys.push(key); return; }
            if (rU > lU || rD > lD) {
                if (isDeferredContentKey(key, entry)) deferredKeys.push(key);
                else pullKeys.push(key);
                return;
            }
            if (!entry) {
                if (hasLocal) pushKeys.push(key);
                return;
            }
            if (!hasLocal) {
                if (isDeferredContentKey(key, entry)) deferredKeys.push(key);
                else pullKeys.push(key);
                return;
            }
            // Hash checks only on a fresh manifest: on a reused (304)
            // manifest the stamps already match by definition, and
            // re-hashing + refetching mismatches every round is what
            // kept idle rounds reporting "changed" forever.
            if (!manifestReused && entry.hash && Number(entry.size) <= 1024 * 1024) hashCheckKeys.push(key);
        });

        var remoteRawByKey = {};
        // Per-key failure isolation: one bad/oversized key (a slice read
        // that fails server-side, a rejected batch) must degrade this sync
        // and retry next round, not abort every other key's pull/push.
        // Network/auth failures (no HTTP status, or 401/403-auth/404)
        // still abort the whole sync via handleAuthSyncError.
        var syncDegraded = false;
        var syncChanged = false;
        function isFatalSyncError(error) {
            if (!error || !error.status) return true;
            if (error.status === 401 || error.status === 404) return true;
            if (error.status === 403 && (error.code === 'DEVICE_SIGNED_OUT' || error.code === 'ACCOUNT_DATA_RESET')) return true;
            return false;
        }
        async function noteIsolatableError(error) {
            if (isFatalSyncError(error)) {
                await handleAuthSyncError(error);
                throw error;
            }
            syncDegraded = true;
        }

        async function fetchRemoteRawBySlices(key, entry) {
            var total = Number(entry && entry.size) || 0;
            if (total <= 0) {
                var single = await fetchJson('/api/auth/sync?key=' + encodeURIComponent(key) + '&offset=0&limit=' + SYNC_SLICE_CHARS, {
                    method: 'GET',
                    headers: authHeaders()
                });
                if (single && typeof single.data === 'string') remoteRawByKey[key] = single.data;
                return;
            }
            var offsets = [];
            for (var offset = 0; offset < total; offset += SYNC_SLICE_CHARS) offsets.push(offset);
            var parts = new Array(offsets.length);
            await runPool(offsets, async function (sliceOffset, sliceIndex) {
                var part = await fetchJson('/api/auth/sync?key=' + encodeURIComponent(key) + '&offset=' + sliceOffset + '&limit=' + SYNC_SLICE_CHARS, {
                    method: 'GET',
                    headers: authHeaders()
                });
                parts[sliceIndex] = part && typeof part.data === 'string' ? part.data : '';
            }, 4);
            var joinedSlices = parts.join('');
            if (total > 0 && joinedSlices.length !== total) {
                var shortReadError = new Error('Short slice read for ' + key + ' (' + joinedSlices.length + '/' + total + ')');
                shortReadError.status = 500;
                shortReadError.code = 'SYNC_SHORT_READ';
                throw shortReadError;
            }
            remoteRawByKey[key] = joinedSlices;
        }

        async function fetchRemoteValues(keys) {
            var sorted = keys.slice().sort();
            var batch = [];
            var batchEstimate = 0;
            var batchUrlLength = '/api/auth/sync?keys='.length;
            async function flushBatch() {
                if (!batch.length) return;
                var keysToFetch = batch.slice();
                batch = [];
                batchEstimate = 0;
                batchUrlLength = '/api/auth/sync?keys='.length;
                try {
                    var response = await fetchJson('/api/auth/sync?keys=' + keysToFetch.map(encodeURIComponent).join(','), {
                        method: 'GET',
                        headers: authHeaders()
                    });
                    var snap = response && response.snapshot && typeof response.snapshot === 'object' ? response.snapshot : {};
                    keysToFetch.forEach(function (key) {
                        if (Object.prototype.hasOwnProperty.call(snap, key)) {
                            try { remoteRawByKey[key] = JSON.stringify(snap[key]); } catch (_) {}
                        }
                    });
                } catch (error) {
                    await noteIsolatableError(error);
                }
            }
            for (var index = 0; index < sorted.length; index++) {
                var key = sorted[index];
                var estimate = (Number(manifest[key] && manifest[key].size) || 0) * 2 + 128;
                var encodedKeyLength = encodeURIComponent(key).length;
                if (estimate > SYNC_BATCH_MAX_BYTES) {
                    await flushBatch();
                    try {
                        await fetchRemoteRawBySlices(key, manifest[key]);
                    } catch (error) {
                        await noteIsolatableError(error);
                    }
                    continue;
                }
                if (batch.length && (
                    batchEstimate + estimate > SYNC_BATCH_MAX_BYTES
                    || batch.length >= SYNC_MAX_KEYS_PER_REQUEST
                    || batchUrlLength + 1 + encodedKeyLength > SYNC_MAX_GET_URL_CHARS
                )) await flushBatch();
                batch.push(key);
                batchEstimate += estimate;
                batchUrlLength += (batch.length > 1 ? 1 : 0) + encodedKeyLength;
            }
            await flushBatch();
        }

        try {
            await fetchRemoteValues(pullKeys);

            for (var hashIndex = 0; hashIndex < hashCheckKeys.length; hashIndex++) {
                var hashKey = hashCheckKeys[hashIndex];
                var localRaw = null;
                try { localRaw = await storage.getRaw(hashKey); } catch (_) {}
                if (localRaw == null || localRaw.length > 1024 * 1024) continue;
                var localHash = await hashSyncValueText(localRaw);
                if (localHash === String(manifest[hashKey].hash)) continue;
                await fetchRemoteValues([hashKey]);
                var remoteRaw = remoteRawByKey[hashKey];
                if (remoteRaw == null) continue;
                var localValue = null;
                var remoteValue = null;
                try { localValue = JSON.parse(localRaw); } catch (_) {}
                try { remoteValue = JSON.parse(remoteRaw); } catch (_) {}
                if (snapshotValueUpdatedAt(localValue) > snapshotValueUpdatedAt(remoteValue)) {
                    // Content differs but stamps are equal: bump our stamp
                    // so the push wins server-side instead of looping
                    // (fetch -> push -> rejected as tie -> fetch ...) forever.
                    var hashBumpStamp = Date.now();
                    try {
                        var hashMeta = await storage.getSyncMeta();
                        if (!hashMeta || typeof hashMeta !== 'object') hashMeta = { updated: {}, deleted: {} };
                        if (!hashMeta.updated || typeof hashMeta.updated !== 'object') hashMeta.updated = {};
                        if (!hashMeta.deleted || typeof hashMeta.deleted !== 'object') hashMeta.deleted = {};
                        hashMeta.updated[hashKey] = hashBumpStamp;
                        delete hashMeta.deleted[hashKey];
                        await storage.setSyncMeta(hashMeta);
                    } catch (_) {}
                    startMeta.updated[hashKey] = hashBumpStamp;
                    delete startMeta.deleted[hashKey];
                    if (pushKeys.indexOf(hashKey) === -1) pushKeys.push(hashKey);
                }
                else pullKeys.push(hashKey);
            }
        } catch (error) {
            await handleAuthSyncError(error);
            throw error;
        }

        var INDEX_CONTENT_PREFIXES = {
            'emerald.drive.files': 'emerald.drive.files.',
            'en_chat_convs': 'en_chat_convs.',
            'emeraldcore.storage.suite.notes': 'emeraldcore.storage.suite.notes.',
            'emerald.decide.media.v1': 'emerald.decide.media.v1.',
            'emeraldcore.storage.suite.docs': 'emeraldcore.storage.suite.docs.',
            'emeraldcore.storage.suite.slides': 'emeraldcore.storage.suite.slides.'
        };

        function contentKeyGoneLocally(contentKey) {
            var del = localDel(contentKey);
            if (!del) return false;
            var entry = manifest[contentKey];
            return del > (entry ? (Number(entry.updated) || 0) : 0);
        }

        try {
            // Empty-index protection: a fresh device may persist an empty
            // index before its first pull finishes. Never let that overwrite
            // a non-empty remote index unless every remote item is deleted.
            for (var emptyIndexPos = 0; emptyIndexPos < Object.keys(INDEX_CONTENT_PREFIXES).length; emptyIndexPos++) {
                var emptyIndexKey = Object.keys(INDEX_CONTENT_PREFIXES)[emptyIndexPos];
                if (!manifest[emptyIndexKey] || pushKeys.indexOf(emptyIndexKey) === -1) continue;
                var emptyLocalRaw = null;
                try { emptyLocalRaw = await storage.getRaw(emptyIndexKey); } catch (_) {}
                if (emptyLocalRaw == null || emptyLocalRaw.length > 65536) continue;
                var emptyLocalValue = null;
                try { emptyLocalValue = JSON.parse(emptyLocalRaw); } catch (_) {}
                if (!Array.isArray(emptyLocalValue) || emptyLocalValue.length !== 0) continue;
                var contentPrefixForEmpty = INDEX_CONTENT_PREFIXES[emptyIndexKey];
                var remoteContentKeys = Object.keys(manifest).filter(function (mk) { return mk.indexOf(contentPrefixForEmpty) === 0; });
                var allContentTombstoned = remoteContentKeys.length > 0 && remoteContentKeys.every(function (contentKey) {
                    return contentKeyGoneLocally(contentKey);
                });
                if (!allContentTombstoned) {
                    pushKeys = pushKeys.filter(function (k) { return k !== emptyIndexKey; });
                    if (pullKeys.indexOf(emptyIndexKey) === -1) pullKeys.push(emptyIndexKey);
                }
            }

            // Union merge for modest indexes present on both sides: keep
            // local records, append remote-only records that are not
            // tombstoned on either side, and drop locally-present records
            // whose content was deleted remotely.
            var indexInspectKeys = [];
            Object.keys(INDEX_CONTENT_PREFIXES).forEach(function (indexKey) {
                if (!manifest[indexKey]) return;
                if (Number(manifest[indexKey].size) > 4 * 1024 * 1024) return;
                // Skip indexes that are neither dirty nor missing locally.
                // (The previous `!localKeySet` check was inverted: it made
                // every idle round refetch and re-push every index.)
                if (pushKeys.indexOf(indexKey) === -1 && pullKeys.indexOf(indexKey) === -1 && localKeySet[indexKey]) return;
                indexInspectKeys.push(indexKey);
            });
            if (indexInspectKeys.length) {
                await fetchRemoteValues(indexInspectKeys.filter(function (k) { return remoteRawByKey[k] == null; }));
                for (var inspectIndex = 0; inspectIndex < indexInspectKeys.length; inspectIndex++) {
                    var inspectKey = indexInspectKeys[inspectIndex];
                    var remoteIndexRaw = remoteRawByKey[inspectKey];
                    if (remoteIndexRaw == null) continue;
                    var remoteIndex = null;
                    try { remoteIndex = JSON.parse(remoteIndexRaw); } catch (_) {}
                    if (!Array.isArray(remoteIndex)) continue;
                    var localIndexRaw = null;
                    try { localIndexRaw = await storage.getRaw(inspectKey); } catch (_) {}
                    if (localIndexRaw == null || localIndexRaw.length > 4 * 1024 * 1024) continue;
                    var localIndex = null;
                    try { localIndex = JSON.parse(localIndexRaw); } catch (_) {}
                    if (!Array.isArray(localIndex)) continue;
                    var inspectPrefix = INDEX_CONTENT_PREFIXES[inspectKey];
                    // Re-read the stamps here: a delete/rename/trash may have
                    // happened while this sync was fetching the remote index.
                    var mergeMeta = startMeta;
                    try { mergeMeta = await storage.getSyncMeta() || startMeta; } catch (_) {}
                    function mergeUpd(key) { return Number(mergeMeta.updated && mergeMeta.updated[key]) || 0; }
                    function mergeDel(key) { return Number(mergeMeta.deleted && mergeMeta.deleted[key]) || 0; }
                    var inspectItemGone = function (id) {
                        var contentKey = inspectPrefix + id;
                        var del = mergeDel(contentKey);
                        var entry = manifest[contentKey];
                        if (del > 0 && del > (entry ? Number(entry.updated) || 0 : 0)) return true;
                        return !!(entry && Number(entry.deleted) > 0 && Number(entry.deleted) >= Number(entry.updated) && Number(entry.deleted) > mergeUpd(contentKey));
                    };
                    // Drive file locations live in `emerald.drive.flags`,
                    // not in the file index. Strip any stale `folder` field
                    // while merging so one device's old index cannot revert
                    // another device's move.
                    var indexRecordForMerge = inspectKey === 'emerald.drive.files'
                        ? function (rec) {
                            if (!rec || typeof rec !== 'object') return rec;
                            var copy = {};
                            Object.keys(rec).forEach(function (field) {
                                if (field !== 'folder') copy[field] = rec[field];
                            });
                            return copy;
                        }
                        : function (rec) { return rec; };
                    // Pick the newer record for duplicates instead of always
                    // keeping the local one. Without this, a rename, star or
                    // trash from another device is silently reverted by a
                    // device that still holds the old record.
                    function indexRecordStamp(rec) {
                        if (!rec || typeof rec !== 'object') return 0;
                        // Some apps store ISO strings (Notes) and others store
                        // epoch numbers, so parse both before comparing.
                        function stampOf(value) {
                            if (typeof value === 'number' && isFinite(value)) return value;
                            if (typeof value === 'string' && value) {
                                var parsed = Date.parse(value);
                                return isFinite(parsed) ? parsed : 0;
                            }
                            return 0;
                        }
                        return stampOf(rec.metaUpdatedAt) || stampOf(rec.updatedAt) || stampOf(rec.modifiedAt) || stampOf(rec.createdAt) || 0;
                    }
                    var mergedById = new Map();
                    var mergedOrder = [];
                    function mergeIndexRecord(rec) {
                        if (!rec || !rec.id) return;
                        var id = String(rec.id);
                        var candidate = indexRecordForMerge(rec);
                        var existing = mergedById.get(id);
                        if (!existing) {
                            mergedById.set(id, candidate);
                            mergedOrder.push(id);
                            return;
                        }
                        // Keep fields that only exist on one side, but let the
                        // newer record win for fields both sides carry.
                        if (indexRecordStamp(candidate) > indexRecordStamp(existing)) {
                            mergedById.set(id, Object.assign({}, existing, candidate));
                        } else {
                            mergedById.set(id, Object.assign({}, candidate, existing));
                        }
                    }
                    localIndex.forEach(function (rec) {
                        if (!rec || !rec.id || inspectItemGone(rec.id)) return;
                        mergeIndexRecord(rec);
                    });
                    remoteIndex.forEach(function (rec) {
                        if (!rec || !rec.id || inspectItemGone(rec.id)) return;
                        mergeIndexRecord(rec);
                    });
                    // The merge above started from the index snapshot read
                    // before the remote fetch. A delete/move/rename may have
                    // landed since then, so re-read the local index and the
                    // sync stamps before writing: a freshly deleted record
                    // must win over the stale copy this round started with.
                    var latestLocalRaw = null;
                    try { latestLocalRaw = await storage.getRaw(inspectKey); } catch (_) {}
                    var finalLocal = localIndex;
                    if (latestLocalRaw != null && latestLocalRaw !== localIndexRaw) {
                        var latestLocalIndex = null;
                        try { latestLocalIndex = JSON.parse(latestLocalRaw); } catch (_) {}
                        if (Array.isArray(latestLocalIndex)) {
                            finalLocal = latestLocalIndex;
                            try { mergeMeta = await storage.getSyncMeta() || mergeMeta; } catch (_) {}
                            latestLocalIndex.forEach(function (rec) {
                                if (!rec || !rec.id || inspectItemGone(rec.id)) return;
                                mergeIndexRecord(rec);
                            });
                        }
                    }
                    // Drop records tombstoned by the freshest stamps too.
                    mergedOrder = mergedOrder.filter(function (id) {
                        var rec = mergedById.get(id);
                        return rec && !inspectItemGone(id);
                    });
                    var mergedIndex = mergedOrder.map(function (id) { return mergedById.get(id); });
                    if (JSON.stringify(mergedIndex) === JSON.stringify(finalLocal) && JSON.stringify(mergedIndex) === JSON.stringify(remoteIndex)) {
                        pullKeys = pullKeys.filter(function (k) { return k !== inspectKey; });
                        continue;
                    }
                    if (JSON.stringify(mergedIndex) !== JSON.stringify(finalLocal)) {
                        // Raw import write: unlike setJSON it notifies app
                        // subscribers, so a list/index changed by this
                        // background sync refreshes the already-painted UI.
                        await storage.setRaw(inspectKey, JSON.stringify(mergedIndex), { type: 'import' });
                        startMeta.updated[inspectKey] = Date.now();
                        delete startMeta.deleted[inspectKey];
                    } else {
                        var bumpedStamp = Date.now();
                        try {
                            var freshMeta = await storage.getSyncMeta();
                            if (!freshMeta || typeof freshMeta !== 'object') freshMeta = { updated: {}, deleted: {} };
                            if (!freshMeta.updated || typeof freshMeta.updated !== 'object') freshMeta.updated = {};
                            if (!freshMeta.deleted || typeof freshMeta.deleted !== 'object') freshMeta.deleted = {};
                            freshMeta.updated[inspectKey] = bumpedStamp;
                            delete freshMeta.deleted[inspectKey];
                            await storage.setSyncMeta(freshMeta);
                        } catch (_) {}
                        startMeta.updated[inspectKey] = bumpedStamp;
                        delete startMeta.deleted[inspectKey];
                    }
                    pullKeys = pullKeys.filter(function (k) { return k !== inspectKey; });
                    if (pushKeys.indexOf(inspectKey) === -1) pushKeys.push(inspectKey);
                }
            }
        } catch (error) {
            await handleAuthSyncError(error);
            throw error;
        }

        // In-flight guard: a local write made after startMeta was captured
        // (e.g. the user saves new settings/a profile picture while this
        // round is still fetching) must never be overwritten by this
        // round's pull decision. Keys whose local stamp moved since the
        // snapshot are taken out of the pull lists and queued for upload
        // instead, with their fresh stamps replacing the stale startMeta
        // stamps so the upload carries the winning stamp.
        try {
            var freshMetaNow = await storage.getSyncMeta();
            if (freshMetaNow && typeof freshMetaNow === 'object') {
                var freshUpdatedNow = freshMetaNow.updated && typeof freshMetaNow.updated === 'object' ? freshMetaNow.updated : {};
                var freshDeletedNow = freshMetaNow.deleted && typeof freshMetaNow.deleted === 'object' ? freshMetaNow.deleted : {};
                function localMovedDuringSync(key) {
                    var freshUp = Number(freshUpdatedNow[key]) || 0;
                    var freshDel = Number(freshDeletedNow[key]) || 0;
                    var movedUp = freshUp > (Number(startMeta.updated[key]) || 0);
                    var movedDel = freshDel > (Number(startMeta.deleted[key]) || 0);
                    if (!movedUp && !movedDel) return false;
                    if (freshUp > 0) startMeta.updated[key] = freshUp;
                    if (freshDel > 0) startMeta.deleted[key] = freshDel;
                    return true;
                }
                var keptPullKeys = [];
                pullKeys.forEach(function (key) {
                    if (localMovedDuringSync(key)) {
                        if (pushKeys.indexOf(key) === -1) pushKeys.push(key);
                    } else {
                        keptPullKeys.push(key);
                    }
                });
                pullKeys = keptPullKeys;
                var keptPullDeleteKeys = [];
                pullDeleteKeys.forEach(function (key) {
                    if (localMovedDuringSync(key)) {
                        if (pushKeys.indexOf(key) === -1) pushKeys.push(key);
                    } else {
                        keptPullDeleteKeys.push(key);
                    }
                });
                pullDeleteKeys = keptPullDeleteKeys;
            }
        } catch (_) {}

        // Apply pulls first so they survive any later upload failure.
        try {
            for (var deleteIndex = 0; deleteIndex < pullDeleteKeys.length; deleteIndex++) {
                await storage.delete(pullDeleteKeys[deleteIndex], null, { preserveSyncMeta: true, type: 'import' });
                syncChanged = true;
            }
            for (var pullIndex = 0; pullIndex < pullKeys.length; pullIndex++) {
                var pullKey = pullKeys[pullIndex];
                var pullRaw = remoteRawByKey[pullKey];
                if (pullRaw != null) {
                    await storage.setRaw(pullKey, pullRaw, { type: 'import' });
                    syncChanged = true;
                }
            }
        } catch (error) {
            await handleAuthSyncError(error);
            throw error;
        }

        var emitSnapshot = {};

        // Activity history: small, merged as a union (handled parsed).
        var pushEntries = [];
        try {
            var historyEntry = manifest[HISTORY_KEY] || null;
            var historyDeleted = historyEntry && Number(historyEntry.deleted) > 0 && Number(historyEntry.deleted) >= Number(historyEntry.updated);
            var localHistory = null;
            try { localHistory = await storage.getJSON(HISTORY_KEY); } catch (_) {}
            var remoteHistory = null;
            var historyRemoteStamp = Number(historyEntry && historyEntry.updated) || 0;
            var needHistoryFetch = false;
            if (historyEntry && !historyDeleted && !manifestReused) {
                needHistoryFetch = historyRemoteStamp > localUpd(HISTORY_KEY)
                    || (Number(historyEntry.deleted) || 0) > localDel(HISTORY_KEY)
                    || localHistory == null;
            }
            if (needHistoryFetch) {
                var historyResponse = await fetchJson('/api/auth/sync?keys=' + encodeURIComponent(HISTORY_KEY), {
                    method: 'GET',
                    headers: authHeaders()
                });
                if (historyResponse && historyResponse.snapshot) remoteHistory = historyResponse.snapshot[HISTORY_KEY];
            }
            var mergedHistory = mergeHistoryValues(localHistory, remoteHistory);
            if (mergedHistory) {
                if (JSON.stringify(mergedHistory) !== JSON.stringify(localHistory)) {
                    await storage.setJSON(HISTORY_KEY, mergedHistory, { type: 'import' });
                    syncChanged = true;
                }
                var shouldPushHistory = needHistoryFetch
                    ? JSON.stringify(mergedHistory) !== JSON.stringify(remoteHistory)
                    : (localUpd(HISTORY_KEY) > historyRemoteStamp);
                if (shouldPushHistory) {
                    pushEntries.push({
                        key: HISTORY_KEY,
                        kind: 'value',
                        value: mergedHistory,
                        rawText: null,
                        bytes: utf8ByteLength(JSON.stringify(mergedHistory)),
                        stampU: Math.max(localUpd(HISTORY_KEY), Number(historyEntry && historyEntry.updated) || 0, Number(mergedHistory.updatedAt) || 0),
                        stampD: 0
                    });
                }
            }

            // Device registry: server-authoritative lists, merged locally.
            // Only fetched when their manifest stamps moved (or on a fresh
            // manifest with no local copy), so settled syncs stay a single
            // conditional manifest poll.
            var localDevices = null;
            try { localDevices = await storage.getJSON('emerald.account.devices'); } catch (_) {}
            var localSignout = null;
            try { localSignout = await storage.getJSON('emerald.account.signout_requests'); } catch (_) {}
            var devicesEntry = manifest['emerald.account.devices'] || null;
            var signoutEntry = manifest['emerald.account.signout_requests'] || null;
            var deviceFetchKeys = [];
            if (!manifestReused && devicesEntry && (Number(devicesEntry.updated) > localUpd('emerald.account.devices') || Number(devicesEntry.deleted) > localDel('emerald.account.devices') || localDevices == null)) {
                deviceFetchKeys.push('emerald.account.devices');
            }
            if (!manifestReused && signoutEntry && (Number(signoutEntry.updated) > localUpd('emerald.account.signout_requests') || Number(signoutEntry.deleted) > localDel('emerald.account.signout_requests') || localSignout == null)) {
                deviceFetchKeys.push('emerald.account.signout_requests');
            }
            if (deviceFetchKeys.length) {
                var deviceResponse = await fetchJson('/api/auth/sync?keys=' + deviceFetchKeys.map(encodeURIComponent).join(','), {
                    method: 'GET',
                    headers: authHeaders()
                });
                var deviceSnapshot = deviceResponse && deviceResponse.snapshot && typeof deviceResponse.snapshot === 'object' ? deviceResponse.snapshot : {};
                if (Object.prototype.hasOwnProperty.call(deviceSnapshot, 'emerald.account.devices') || Array.isArray(localDevices)) {
                    var mergedDevices = mergeDeviceLists(
                        Array.isArray(localDevices) ? localDevices : [],
                        Array.isArray(deviceSnapshot['emerald.account.devices']) ? deviceSnapshot['emerald.account.devices'] : []
                    );
                    emitSnapshot['emerald.account.devices'] = mergedDevices;
                    if (JSON.stringify(mergedDevices) !== JSON.stringify(localDevices || null)) {
                        await storage.setJSON('emerald.account.devices', mergedDevices, { type: 'import' });
                        syncChanged = true;
                    }
                }
                if (Object.prototype.hasOwnProperty.call(deviceSnapshot, 'emerald.account.signout_requests')) {
                    emitSnapshot['emerald.account.signout_requests'] = deviceSnapshot['emerald.account.signout_requests'];
                    if (JSON.stringify(deviceSnapshot['emerald.account.signout_requests']) !== JSON.stringify(localSignout)) {
                        await storage.setJSON('emerald.account.signout_requests', deviceSnapshot['emerald.account.signout_requests'], { type: 'import' });
                        syncChanged = true;
                    }
                }
            } else if (Array.isArray(localDevices)) {
                emitSnapshot['emerald.account.devices'] = localDevices;
            }
        } catch (error) {
            // History/device-registry fetch failures degrade this round
            // (both are re-fetched next sync) instead of aborting pulls
            // and pushes that already succeeded.
            await noteIsolatableError(error);
        }

        // Build upload entries from dirty local keys (raw text, no parsing
        // unless the value is small enough for a snapshot batch).
        for (var pushIndex = 0; pushIndex < pushKeys.length; pushIndex++) {
            var pushKey = pushKeys[pushIndex];
            var pU = localUpd(pushKey);
            var pD = localDel(pushKey);
            if (pD > 0 && pD >= pU && !localKeySet[pushKey]) {
                pushEntries.push({ key: pushKey, kind: 'delete', value: null, rawText: null, bytes: 4, stampU: 0, stampD: pD });
                continue;
            }
            var rawText = null;
            try { rawText = await storage.getRaw(pushKey); } catch (_) {}
            if (rawText == null) {
                pushEntries.push({ key: pushKey, kind: 'delete', value: null, rawText: null, bytes: 4, stampU: 0, stampD: pD || Date.now() });
                continue;
            }
            pushEntries.push({
                key: pushKey,
                kind: 'value',
                value: undefined,
                rawText: rawText,
                bytes: rawText.length > 1024 * 1024 ? rawText.length : utf8ByteLength(rawText),
                stampU: pU || Date.now(),
                stampD: pD
            });
        }
        pushEntries.sort(function (first, second) { return first.key < second.key ? -1 : first.key > second.key ? 1 : 0; });

        var pushState = { etag: resultEtag, manifest: manifest, applied: [], appliedStampU: {}, appliedStampD: {} };

        function notePushResult(result) {
            if (!result || typeof result !== 'object') return;
            if (result.keys && typeof result.keys === 'object') pushState.manifest = result.keys;
            if (typeof result.etag === 'string' && result.etag) pushState.etag = result.etag;
        }

        async function postSyncBatch(entries) {
            var snapshot = {};
            var meta = { updated: {}, deleted: {} };
            entries.forEach(function (entry) {
                if (entry.kind === 'delete') {
                    snapshot[entry.key] = null;
                    meta.deleted[entry.key] = entry.stampD;
                } else if (entry.rawText != null) {
                    snapshot[entry.key] = JSON.parse(entry.rawText);
                    if (entry.stampU > 0) meta.updated[entry.key] = entry.stampU;
                } else {
                    snapshot[entry.key] = entry.value;
                    if (entry.stampU > 0) meta.updated[entry.key] = entry.stampU;
                }
            });
            snapshot[STORAGE_KEYS.syncMeta] = meta;
            var result = await fetchJson('/api/auth/sync', {
                method: 'POST',
                headers: authHeaders(),
                body: JSON.stringify({
                    snapshot: snapshot,
                    partial: true,
                    device: getCurrentDeviceInfo(),
                    deviceId: getDeviceId()
                })
            });
            notePushResult(result);
            entries.forEach(function (entry) {
                if (entry.kind === 'delete') pushState.appliedStampD[entry.key] = entry.stampD;
                else if (entry.stampU > 0) pushState.appliedStampU[entry.key] = entry.stampU;
            });
        }

        async function uploadRawChunks(entry) {
            var text = entry.rawText;
            var stamp = entry.stampU || entry.stampD || Date.now();
            var total = Math.max(1, Math.ceil(text.length / SYNC_SLICE_CHARS));
            var hash = '';
            if (text.length <= 16 * 1024 * 1024) {
                try { hash = await hashSyncValueText(text); } catch (_) {}
            }
            var groups = [];
            for (var start = 0; start < total; start += 8) {
                var group = [];
                for (var index = start; index < Math.min(total, start + 8); index++) {
                    group.push({
                        key: entry.key,
                        index: index,
                        total: total,
                        data: text.slice(index * SYNC_SLICE_CHARS, (index + 1) * SYNC_SLICE_CHARS),
                        updatedAt: stamp,
                        totalChars: text.length,
                        hash: hash
                    });
                }
                groups.push(group);
            }
            var completedSlices = 0;
            function emitChunkProgress() {
                try {
                    window.dispatchEvent(new CustomEvent('emerald-sync-progress', {
                        detail: { key: entry.key, sent: Math.min(text.length, completedSlices * SYNC_SLICE_CHARS), total: text.length }
                    }));
                } catch (_) {}
            }
            emitChunkProgress();
            var appliedSeen = false;
            await runPool(groups, async function (group) {
                var result = await fetchJson('/api/auth/sync', {
                    method: 'POST',
                    headers: authHeaders(),
                    body: JSON.stringify({
                        keyChunks: group,
                        partial: true,
                        device: getCurrentDeviceInfo(),
                        deviceId: getDeviceId()
                    })
                });
                notePushResult(result);
                completedSlices += group.length;
                emitChunkProgress();
                if (result && Array.isArray(result.appliedKeys) && result.appliedKeys.indexOf(entry.key) >= 0) appliedSeen = true;
            }, 4);
            if (!appliedSeen) {
                var chunkError = new Error('The chunked sync upload was not confirmed by the server.');
                chunkError.code = 'CHUNK_UPLOAD_INCOMPLETE';
                throw chunkError;
            }
            pushState.applied.push(entry.key);
            pushState.appliedStampU[entry.key] = stamp;
        }

        async function pushEntriesWithSplit(entries) {
            if (!entries.length) return;
            try {
                await postSyncBatch(entries);
                entries.forEach(function (entry) { pushState.applied.push(entry.key); });
                return;
            } catch (error) {
                if (!error || error.status !== 413) throw error;
                if (entries.length > 1) {
                    var splitAt = Math.ceil(entries.length / 2);
                    await pushEntriesWithSplit(entries.slice(0, splitAt));
                    await pushEntriesWithSplit(entries.slice(splitAt));
                    return;
                }
                var single = entries[0];
                if (single.kind === 'value' && single.rawText != null) {
                    await uploadRawChunks(single);
                    return;
                }
                throw error;
            }
        }

        try {
            var batches = [];
            var singles = [];
            var currentBatch = [];
            var currentBytes = 2048;
            pushEntries.forEach(function (entry) {
                if (entry.kind === 'value' && entry.rawText != null && entry.bytes > SYNC_SINGLE_KEY_MAX_BYTES) {
                    singles.push(entry);
                    return;
                }
                if (currentBatch.length && currentBytes + entry.bytes + 64 > SYNC_BATCH_MAX_BYTES) {
                    batches.push(currentBatch);
                    currentBatch = [];
                    currentBytes = 2048;
                }
                currentBatch.push(entry);
                currentBytes += entry.bytes + 64;
            });
            if (currentBatch.length) batches.push(currentBatch);
            for (var batchIndex = 0; batchIndex < batches.length; batchIndex++) {
                try {
                    await pushEntriesWithSplit(batches[batchIndex]);
                } catch (error) {
                    // One rejected batch must not block the remaining
                    // batches/singles; its keys keep their local stamps
                    // in finalMeta and retry next round.
                    await noteIsolatableError(error);
                }
            }
            for (var singleIndex = 0; singleIndex < singles.length; singleIndex++) {
                try {
                    await uploadRawChunks(singles[singleIndex]);
                } catch (error) {
                    await noteIsolatableError(error);
                }
            }
        } catch (error) {
            await handleAuthSyncError(error);
            throw error;
        }

        var failedPullKeys = {};
        pullKeys.forEach(function (key) {
            if (remoteRawByKey[key] == null && pushState.applied.indexOf(key) === -1) failedPullKeys[key] = true;
        });

        // Persist the lazy-content registry: deferred keys awaiting
        // on-demand fetch, minus anything pulled/deleted/gone this round.
        try {
            var pendingRegistry = await storage.getJSON(STORAGE_KEYS.pendingContent, undefined, { noFetch: true });
            if (!pendingRegistry || typeof pendingRegistry !== 'object') pendingRegistry = {};
            deferredKeys.forEach(function (key) {
                var deferredEntry = manifest[key];
                if (deferredEntry) pendingRegistry[key] = { updated: Number(deferredEntry.updated) || 0, size: Number(deferredEntry.size) || 0 };
            });
            pullKeys.forEach(function (key) { delete pendingRegistry[key]; });
            pullDeleteKeys.forEach(function (key) { delete pendingRegistry[key]; });
            Object.keys(pendingRegistry).forEach(function (key) {
                if (!manifest[key]) delete pendingRegistry[key];
            });
            await storage.setJSON(STORAGE_KEYS.pendingContent, pendingRegistry, { type: 'import' });
        } catch (_) {}

        var finalManifest = pushState.manifest || manifest || {};
        var endMeta = { updated: {}, deleted: {} };
        try { endMeta = await storage.getSyncMeta(); } catch (_) {}
        if (!endMeta || typeof endMeta !== 'object') endMeta = { updated: {}, deleted: {} };
        if (!endMeta.updated || typeof endMeta.updated !== 'object') endMeta.updated = {};
        if (!endMeta.deleted || typeof endMeta.deleted !== 'object') endMeta.deleted = {};

        var finalMeta = { updated: {}, deleted: {} };
        var metaKeys = new Set();
        allKeysSet.forEach(function (key) { metaKeys.add(key); });
        Object.keys(finalManifest).forEach(function (key) { metaKeys.add(key); });
        Object.keys(endMeta.updated).forEach(function (key) { metaKeys.add(key); });
        Object.keys(endMeta.deleted).forEach(function (key) { metaKeys.add(key); });
        metaKeys.forEach(function (key) {
            if (key === STORAGE_KEYS.syncMeta || shouldExcludeFromSync(key)) return;
            var mU = Number(finalManifest[key] && finalManifest[key].updated) || 0;
            var mD = Number(finalManifest[key] && finalManifest[key].deleted) || 0;
            var upd = Math.max(mU, Number(endMeta.updated[key]) || 0);
            var del = Math.max(mD, Number(endMeta.deleted[key]) || 0);
            if (failedPullKeys[key]) {
                // This key's remote value never arrived: keep the local
                // stamp so the next sync pulls it again instead of
                // believing local == server.
                upd = Number(endMeta.updated[key]) || 0;
                del = Number(endMeta.deleted[key]) || 0;
            }
            if (key === 'emerald.account.devices' || key === 'emerald.account.signout_requests' || key === 'emerald.account.revoked_devices') {
                upd = mU;
                del = mD;
            }
            if (key === HISTORY_KEY) {
                del = mD;
                // Adopt the server stamp unless history was actually
                // pushed this round (or the round degraded, in which
                // case keep the local stamp for the backoff retry).
                // Keeping a stale local stamp here made
                // pendingLocalChanges true forever -> immediate rerun
                // loop with nothing to push.
                if (pushState.appliedStampU[key] > 0) upd = Math.max(mU, pushState.appliedStampU[key]);
                else if (!syncDegraded) upd = mU;
                if (del > 0 && del >= upd) finalMeta.deleted[key] = del;
                else if (upd > 0) finalMeta.updated[key] = upd;
                return;
            }
            if (del > 0 && del >= upd) finalMeta.deleted[key] = del;
            else if (upd > 0) finalMeta.updated[key] = upd;
        });

        try { await storage.setSyncMeta(finalMeta); } catch (_) {}

        var pendingLocalChanges = false;
        Object.keys(finalMeta.updated).forEach(function (key) {
            if (key === 'emerald.account.devices' || key === 'emerald.account.signout_requests' || key === 'emerald.account.revoked_devices' || key === HISTORY_KEY) return;
            // Only counts if this round did not already push this stamp:
            // a stale push-response manifest must not report "pending"
            // for keys whose upload was just applied.
            if (finalMeta.updated[key] > (Number(finalManifest[key] && finalManifest[key].updated) || 0)
                && finalMeta.updated[key] > (Number(pushState.appliedStampU[key]) || 0)) pendingLocalChanges = true;
        });
        Object.keys(finalMeta.deleted).forEach(function (key) {
            if (key === 'emerald.account.revoked_devices' || key === HISTORY_KEY) return;
            if (finalMeta.deleted[key] > (Number(finalManifest[key] && finalManifest[key].deleted) || 0)
                && finalMeta.deleted[key] > (Number(pushState.appliedStampD[key]) || 0)) pendingLocalChanges = true;
        });
        // Degraded rounds (isolated key failures) must NOT set
        // syncRequestedAgain: that retries immediately in a tight loop.
        // syncCurrentData schedules them with exponential backoff instead.
        if (pendingLocalChanges && !syncDegraded) syncRequestedAgain = true;

        hasSyncedThisSession = true;
        lastSyncAt = Date.now();
        syncTooLargeKeys = [];
        if (pushState.etag) {
            lastSyncEtag = pushState.etag;
        }
        lastManifest = finalManifest;
        lastProtocol2 = true;
        lastSyncError = syncDegraded ? new Error('Some items could not be synced yet; they will retry automatically.') : null;
        lastSyncErrorCode = syncDegraded ? 'SYNC_PARTIAL' : '';
        setSyncState((pendingLocalChanges || syncDegraded) ? 'syncing' : 'synced');
        emitSyncComplete(emitSnapshot);
        return { ok: true, snapshot: emitSnapshot, pendingLocalChanges: pendingLocalChanges, degraded: syncDegraded, changed: syncChanged || pushState.applied.length > 0, tooLargeKeys: [] };
    }
    // Fetch one deferred (lazy) content key now and store it locally.
    // Returns true when the local value is present and current afterwards.
    // Safe to call via the storage layer on every missing/stale read: it
    // no-ops for keys that are not in the pending registry.
    function fetchSyncKeyNow(key) {
        if (!key || typeof key !== 'string') return Promise.resolve(false);
        if (syncKeyInFlight[key]) return syncKeyInFlight[key];
        syncKeyInFlight[key] = (async function () {
            try {
                var storage = window.EmeraldIDBStorage;
                if (!storage || typeof storage.getJSON !== 'function') return false;
                var session = await getSession();
                if (!session || !session.token) return false;
                var registry = null;
                try { registry = await storage.getJSON(STORAGE_KEYS.pendingContent, undefined, { noFetch: true }); } catch (_) {}
                var entry = registry && typeof registry === 'object' ? registry[key] : null;
                if (!entry) return false;
                var meta = null;
                try { meta = await storage.getSyncMeta(); } catch (_) {}
                var localStamp = meta && meta.updated ? Number(meta.updated[key]) || 0 : 0;
                var existingRaw = null;
                try { existingRaw = await storage.getRaw(key); } catch (_) {}
                if (existingRaw != null && localStamp >= (Number(entry.updated) || 0)) return false;

                var headers = { Authorization: 'Bearer ' + session.token };
                var expectedSize = Number(entry.size) || 0;
                var raw = null;
                if (expectedSize * 2 + 128 > SYNC_BATCH_MAX_BYTES) {
                    var offsets = [];
                    for (var offset = 0; offset < expectedSize; offset += SYNC_SLICE_CHARS) offsets.push(offset);
                    if (!offsets.length) offsets = [0];
                    var parts = new Array(offsets.length);
                    await runPool(offsets, async function (sliceOffset, sliceIndex) {
                        var part = await fetchJson('/api/auth/sync?key=' + encodeURIComponent(key) + '&offset=' + sliceOffset + '&limit=' + SYNC_SLICE_CHARS, {
                            method: 'GET',
                            headers: headers
                        });
                        parts[sliceIndex] = part && typeof part.data === 'string' ? part.data : '';
                    }, 4);
                    raw = parts.join('');
                    if (expectedSize > 0 && raw.length !== expectedSize) return false;
                } else {
                    var response = await fetchJson('/api/auth/sync?keys=' + encodeURIComponent(key), {
                        method: 'GET',
                        headers: headers
                    });
                    var value = response && response.snapshot ? response.snapshot[key] : undefined;
                    if (value === undefined) return false;
                    raw = JSON.stringify(value);
                }

                await storage.setRaw(key, raw, { type: 'import' });
                try {
                    var nextMeta = await storage.getSyncMeta();
                    if (!nextMeta || typeof nextMeta !== 'object') nextMeta = { updated: {}, deleted: {} };
                    if (!nextMeta.updated || typeof nextMeta.updated !== 'object') nextMeta.updated = {};
                    if (!nextMeta.deleted || typeof nextMeta.deleted !== 'object') nextMeta.deleted = {};
                    nextMeta.updated[key] = Number(entry.updated) || 0;
                    delete nextMeta.deleted[key];
                    await storage.setSyncMeta(nextMeta);
                } catch (_) {}
                try {
                    var nextRegistry = await storage.getJSON(STORAGE_KEYS.pendingContent, undefined, { noFetch: true });
                    if (nextRegistry && typeof nextRegistry === 'object' && nextRegistry[key]) {
                        delete nextRegistry[key];
                        await storage.setJSON(STORAGE_KEYS.pendingContent, nextRegistry, { type: 'import' });
                    }
                } catch (_) {}
                return true;
            } catch (_) {
                return false;
            } finally {
                delete syncKeyInFlight[key];
            }
        })();
        return syncKeyInFlight[key];
    }

    async function importDeviceRegistry(snapshot) {
        if (!snapshot || typeof snapshot !== 'object') return;
        var serverDevices = snapshot && snapshot['emerald.account.devices'];
        if (Array.isArray(serverDevices)) {
            snapshot = Object.assign({}, snapshot, { 'emerald.account.devices': serverDevices });
        }
        var keys = ['emerald.account.devices', 'emerald.account.signout_requests'];
        for (var index = 0; index < keys.length; index++) {
            var key = keys[index];
            var value = snapshot[key];
            if (value == null) continue;
            try {
                if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.setJSON === 'function') {
                    await window.EmeraldIDBStorage.setJSON(key, value, { type: 'import' });
                }
                try { localStorage.removeItem(key); } catch (_) {}
            } catch (_) {}
        }
        try {
            window.dispatchEvent(new CustomEvent('emerald-sync-complete', {
                detail: { snapshot: snapshot }
            }));
        } catch (_) {}
    }

    function shouldExcludeFromSync(key) {
        return key === 'emerald.auth.session' ||
            key === 'emerald.auth.return_url' ||
            key === 'emerald.auth.sync_etag' ||
            key === 'emerald.device.id' ||
            key === STORAGE_KEYS.pendingContent;
    }

    async function exportAccountData() {
        if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.exportAll === 'function') {
            var idbSnapshot = await window.EmeraldIDBStorage.exportAll();
            var filteredSnapshot = {};
            Object.keys(idbSnapshot || {}).forEach(function (key) {
                if (!shouldExcludeFromSync(key)) filteredSnapshot[key] = idbSnapshot[key];
            });
            return filteredSnapshot;
        }

        var snapshot = {};
        try {
            Object.keys(localStorage).forEach(function (key) {
                if (shouldExcludeFromSync(key)) return;
                var raw = localStorage.getItem(key);
                try {
                    snapshot[key] = raw ? JSON.parse(raw) : raw;
                } catch (_) {
                    snapshot[key] = raw;
                }
            });
        } catch (_) {}
        return snapshot;
    }

    async function importAccountData(snapshot) {
        if (!snapshot || typeof snapshot !== 'object') return false;
        var filteredSnapshot = {};
        Object.keys(snapshot).forEach(function (key) {
            if (!shouldExcludeFromSync(key)) filteredSnapshot[key] = snapshot[key];
        });
        if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.importAll === 'function') {
            await window.EmeraldIDBStorage.importAll(filteredSnapshot);
            return true;
        }

        return false;
    }

    function beginOAuth(provider, intent) {
        var name = String(provider || 'Google').toLowerCase();
        var returnUrl = getReturnUrl();
        rememberReturnUrl(returnUrl);
        var redirect = encodeURIComponent(returnUrl);
        var mode = String(intent || 'login').toLowerCase();
        var device = getCurrentDeviceInfo();
        var query = '?redirect=' + redirect + '&intent=' + encodeURIComponent(mode) +
            '&deviceId=' + encodeURIComponent(device.id) +
            '&device=' + encodeURIComponent(JSON.stringify(device));
        window.location.href = getApiBase() + '/api/auth/' + name + query;
    }

    window.EmeraldAuth = {
        getApiBase: getApiBase,
        getReturnUrl: getReturnUrl,
        rememberReturnUrl: rememberReturnUrl,
        getSession: getSession,
        setSession: setSession,
        clearSession: clearSession,
        revokeDevice: revokeDevice,
        signOutDevice: signOutDevice,
        logoutCurrentDevice: logoutCurrentDevice,
        resetAccountData: resetAccountData,
        consumeAuthCallbackFromUrl: consumeAuthCallbackFromUrl,
        login: login,
        register: register,
        requestPasswordReset: requestPasswordReset,
        resetPassword: resetPassword,
        beginOAuth: beginOAuth,
        syncCurrentData: syncCurrentData,
        fetchSyncKeyNow: fetchSyncKeyNow,
        requestSync: function (options) { requestSyncFromLocalChange(options); },
        getSyncState: getSyncState,
        flushHistory: function () {
            if (window.EmeraldHistory && typeof window.EmeraldHistory.flush === 'function') {
                return window.EmeraldHistory.flush();
            }
            return Promise.resolve(false);
        },
        pollDeviceRegistry: pollDeviceRegistry,
        exportAccountData: exportAccountData,
        importAccountData: importAccountData,
        startAutoSync: startAutoSync,
        stopAutoSync: stopAutoSync,
        ready: function () { return initializationPromise || Promise.resolve(); },
        isLoggedIn: async function () {
            var session = await getSession();
            return !!(session && session.user && session.token);
        }
    };

    if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.setMissingKeyFetcher === 'function') {
        try { window.EmeraldIDBStorage.setMissingKeyFetcher(fetchSyncKeyNow); } catch (_) {}
    }

    // True when this device already holds synced account data. Existing
    // devices can paint from IndexedDB immediately; a brand-new device has
    // nothing local to show yet.
    async function hasLocalAccountData() {
        try {
            var storage = window.EmeraldIDBStorage;
            if (!storage || typeof storage.listKeys !== 'function') return false;
            var keys = await storage.listKeys();
            if (!Array.isArray(keys)) return false;
            for (var index = 0; index < keys.length; index++) {
                var key = keys[index];
                if (!key || key === STORAGE_KEYS.syncMeta || shouldExcludeFromSync(key)) continue;
                return true;
            }
        } catch (_) {}
        return false;
    }

    // A URL that points at one specific synced item (Drive file, Docs
    // document, note, presentation, chat) must not open before the sync
    // that may bring that item has settled. Plain app loads do not need
    // this wait: they render local data and refresh from sync events.
    function hasDeepLinkTarget() {
        try {
            var params = new URLSearchParams(window.location.search);
            var names = ['owned', 'chat', 'file', 'folder', 'pres', 'collab'];
            for (var index = 0; index < names.length; index++) {
                if (params.has(names[index])) return true;
            }
        } catch (_) {}
        return false;
    }

    initializationPromise = (async function () {
        try {
            if (getAuthCallbackFromUrl()) {
                await consumeAuthCallbackFromUrl();
                return;
            }
            var session = await getSession();
            if (session && session.user && session.token) {
                startAutoSync();
                // Local-first boot: apps read their cached data as soon as
                // this promise resolves. Blocking `ready()` on a network
                // sync kept every Suite app on its skeleton until the round
                // finished (up to 5s, longer on slow connections).
                if (await hasLocalAccountData() && !hasDeepLinkTarget()) {
                    syncCurrentData().catch(function () {});
                } else {
                    // First load on this device, or a link to one specific
                    // synced item: wait for the initial pull (with a cap so
                    // a slow/unreachable backend cannot block forever).
                    await new Promise(function (resolve) {
                        var timeout = setTimeout(resolve, 5000);
                        syncCurrentData().catch(function () {}).finally(function () {
                            clearTimeout(timeout);
                            resolve();
                        });
                    });
                }
            }
        } catch (_) {}
    })();
}());
