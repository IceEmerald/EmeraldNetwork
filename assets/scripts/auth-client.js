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
    var SYNC_POLL_MS = 15000;
    var SYNC_POLL_MAX_MS = 5 * 60 * 1000;
    var SYNC_DEBOUNCE_MS = 300;
    var SYNC_MAX_BACKOFF_MS = 60000;
    var SYNC_REQUEST_TIMEOUT_MS = 15000;
    var SYNC_LOCK_TIMEOUT_MS = 12000;
    var SYNC_BATCH_MAX_BYTES = 4 * 1024 * 1024;
    var SYNC_SINGLE_KEY_MAX_BYTES = Math.floor(7.5 * 1024 * 1024);
    var SYNC_SLICE_CHARS = 262144;

    var autoSyncTimer = null;
    var autoSyncRunning = false;
    var idlePollDelayMs = SYNC_POLL_MS;
    var storageSyncTimer = null;
    var syncRetryTimer = null;
    var syncInFlight = null;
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
    var realtimeDeviceTimer = null;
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
        syncPendingLocal = true;
        idlePollDelayMs = SYNC_POLL_MS;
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

    // Adaptive polling: fast (15s) right after activity, backing off to
    // 5 minutes while rounds keep finding nothing changed. Local writes,
    // tab visibility returns, and network recovery reset the delay.
    // Hidden tabs don't poll at all (visibilitychange syncs on return).
    function scheduleAutoSyncPoll() {
        if (!autoSyncRunning) return;
        if (autoSyncTimer) clearTimeout(autoSyncTimer);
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
            if (syncFailureCount > 0 && lastSyncAttemptAt > 0 && Date.now() - lastSyncAttemptAt < syncBackoffDelay()) {
                scheduleAutoSyncPoll();
                return;
            }
            getSession().then(function (session) {
                if (!session || !session.token) {
                    stopAutoSync();
                    setSyncState('signed-out');
                    return null;
                }
                return syncCurrentData();
            }).then(function (result) {
                if (!autoSyncRunning) return;
                if (result && (result.changed || result.pendingLocalChanges || result.degraded)) {
                    idlePollDelayMs = SYNC_POLL_MS;
                } else {
                    idlePollDelayMs = Math.min(SYNC_POLL_MAX_MS, idlePollDelayMs * 2);
                }
                scheduleAutoSyncPoll();
            }).catch(function () {
                if (!autoSyncRunning) return;
                idlePollDelayMs = SYNC_POLL_MS;
                scheduleAutoSyncPoll();
            });
        }, idlePollDelayMs);
    }

    function startAutoSync() {
        if (autoSyncRunning) return;
        autoSyncRunning = true;
        idlePollDelayMs = SYNC_POLL_MS;

        startRealtimeDeviceSync();
        setSyncState('idle');
        scheduleAutoSyncPoll();

        if (!syncListenersInstalled) {
            syncListenersInstalled = true;
            document.addEventListener('visibilitychange', function () {
                if (document.visibilityState === 'visible') requestSyncFromLocalChange();
            });

            if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.subscribe === 'function') {
                window.EmeraldIDBStorage.subscribe(function (change) {
                    if (change && (change.key === STORAGE_KEYS.session || change.type === 'import' || change.type === 'meta')) return;
                    requestSyncFromLocalChange();
                });
            }

            if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.subscribeLocal === 'function') {
                window.EmeraldIDBStorage.subscribeLocal(function (change) {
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

    function devicePollDelay() {
        if (!realtimeDeviceFailures) return 60000;
        var backoff = Math.min(60000, 5000 * Math.pow(2, realtimeDeviceFailures));
        return Math.round(backoff * (0.75 + secureRandomInt(501) / 1000));
    }

    function scheduleRealtimeDevicePoll() {
        if (!realtimeDeviceSyncRunning) return;
        if (realtimeDeviceTimer) clearTimeout(realtimeDeviceTimer);
        realtimeDeviceTimer = window.setTimeout(function () {
            realtimeDeviceTimer = null;
            if (document.visibilityState !== 'visible' || navigator.onLine === false) {
                scheduleRealtimeDevicePoll();
                return;
            }
            pollDeviceRegistry().catch(function () {}).finally(scheduleRealtimeDevicePoll);
        }, devicePollDelay());
    }

    function startRealtimeDeviceSync() {
        if (realtimeDeviceSyncRunning) return;
        realtimeDeviceSyncRunning = true;
        pollDeviceRegistry().catch(function () {}).finally(scheduleRealtimeDevicePoll);
        document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'visible') pollDeviceRegistry().catch(function () {});
        });
        window.addEventListener('focus', function () {
            pollDeviceRegistry().catch(function () {});
        });
        window.addEventListener('online', function () {
            realtimeDeviceFailures = 0;
            pollDeviceRegistry().catch(function () {});
        });
    }

    function stopRealtimeDeviceSync() {
        realtimeDeviceSyncRunning = false;
        if (realtimeDeviceTimer) {
            clearTimeout(realtimeDeviceTimer);
            realtimeDeviceTimer = null;
        }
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

    function readStoredSession() {
        var candidates = [];
        try { candidates.push(localStorage.getItem(STORAGE_KEYS.session)); } catch (_) {}
        try { candidates.push(sessionStorage.getItem(STORAGE_KEYS.session)); } catch (_) {}

        var best = null;
        var bestUpdatedAt = -1;
        candidates.forEach(function (raw) {
            if (!raw) return;
            try {
                var candidate = JSON.parse(raw);
                if (!candidate || !candidate.user || !candidate.token) return;
                var updatedAt = Number(candidate.updatedAt) || 0;
                if (!best || updatedAt >= bestUpdatedAt) {
                    best = candidate;
                    bestUpdatedAt = updatedAt;
                }
            } catch (_) {}
        });
        return best;
    }

    function writeSessionRaw(value) {
        try { localStorage.removeItem(STORAGE_KEYS.session); } catch (_) {}
        try { sessionStorage.removeItem(STORAGE_KEYS.session); } catch (_) {}
    }

    async function getSession() {
        await waitForStorage();

        var storedSession = readStoredSession();
        if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.getJSONSync === 'function') {
            var idbSession = window.EmeraldIDBStorage.getJSONSync(STORAGE_KEYS.session) || null;
            if (idbSession && idbSession.user && idbSession.token) {
                var idbUpdatedAt = Number(idbSession.updatedAt) || 0;
                var storedUpdatedAt = Number(storedSession && storedSession.updatedAt) || 0;
                if (!storedSession || idbUpdatedAt > storedUpdatedAt) {
                    writeSessionRaw();
                    return idbSession;
                }
                if (idbSession.user.email !== storedSession.user.email || idbSession.token !== storedSession.token) {
                    await window.EmeraldIDBStorage.setJSON(STORAGE_KEYS.session, storedSession);
                }
                writeSessionRaw();
                return storedSession;
            }
            if (storedSession && window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.setJSON === 'function') {
                await window.EmeraldIDBStorage.setJSON(STORAGE_KEYS.session, storedSession);
                writeSessionRaw();
                return storedSession;
            }
        }

        return storedSession;
    }

    function emitSessionChanged() {
        try {
            window.dispatchEvent(new CustomEvent('emerald-auth-changed', {
                detail: { type: 'session-change' }
            }));
        } catch (_) {}
    }

    async function setSession(session) {
        await waitForStorage();

        if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.setJSON === 'function') {
            await window.EmeraldIDBStorage.setJSON(STORAGE_KEYS.session, session || null);
        }

        if (session) {
            writeSessionRaw(session);
        } else {
            try { localStorage.removeItem(STORAGE_KEYS.session); } catch (_) {}
            try { sessionStorage.removeItem(STORAGE_KEYS.session); } catch (_) {}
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

            await setSession(result.session);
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

        try { localStorage.removeItem(STORAGE_KEYS.session); } catch (_) {}
        try { sessionStorage.removeItem(STORAGE_KEYS.session); } catch (_) {}
        try { localStorage.removeItem(STORAGE_KEYS.returnUrl); } catch (_) {}
        try { sessionStorage.removeItem(STORAGE_KEYS.returnUrl); } catch (_) {}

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

    async function login(email, password) {
        var result = await fetchJson('/api/auth/login', {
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
            await setSession(result.session);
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
            await setSession(result.session);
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

    function loadStoredEtag() { return ''; }

    function saveStoredEtag() {}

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

    function mergeSnapshots(localSnapshot, remoteSnapshot) {
        var merged = {};
        var localMeta = localSnapshot && localSnapshot[STORAGE_KEYS.syncMeta] || {};
        var remoteMeta = remoteSnapshot && remoteSnapshot[STORAGE_KEYS.syncMeta] || {};
        var mergedMeta = { updated: {}, deleted: {} };
        var keys = new Set(Object.keys(localSnapshot || {}).filter(function (key) {
            return key !== STORAGE_KEYS.syncMeta && !shouldExcludeFromSync(key);
        }));
        Object.keys(remoteSnapshot || {}).forEach(function (key) {
            if (key !== STORAGE_KEYS.syncMeta && !shouldExcludeFromSync(key)) keys.add(key);
        });

        function updatedAt(value) {
            return Date.parse(value && value.updatedAt) || Number(value && value.updatedAt) || 0;
        }

        keys.forEach(function (key) {
            var localValue = localSnapshot && Object.prototype.hasOwnProperty.call(localSnapshot, key) ? localSnapshot[key] : null;
            var remoteValue = remoteSnapshot && Object.prototype.hasOwnProperty.call(remoteSnapshot, key) ? remoteSnapshot[key] : null;
            if (key === 'emerald.account.devices' && (Array.isArray(localValue) || Array.isArray(remoteValue))) {
                merged[key] = mergeDeviceLists(Array.isArray(localValue) ? localValue : [], Array.isArray(remoteValue) ? remoteValue : []);
                return;
            }
            var localUpdated = Math.max(Number(localMeta.updated && localMeta.updated[key]) || 0, updatedAt(localValue));
            var remoteUpdated = Math.max(Number(remoteMeta.updated && remoteMeta.updated[key]) || 0, updatedAt(remoteValue));
            var localDeleted = Number(localMeta.deleted && localMeta.deleted[key]) || 0;
            var remoteDeleted = Number(remoteMeta.deleted && remoteMeta.deleted[key]) || 0;
            var newestUpdate = Math.max(localValue == null ? 0 : localUpdated, remoteValue == null ? 0 : remoteUpdated);
            var newestDelete = Math.max(localDeleted, remoteDeleted);

            if (newestDelete >= newestUpdate && newestDelete > 0) {
                merged[key] = null;
                mergedMeta.deleted[key] = newestDelete;
                return;
            }

            if (key === HISTORY_KEY) {
                var history = mergeHistoryValues(localValue, remoteValue);
                if (!history) return;
                merged[key] = history;
                mergedMeta.updated[key] = Math.max(newestUpdate, history.updatedAt) || Date.now();
                return;
            }

            if (localValue == null && remoteValue == null) return;

            var useLocal = remoteValue == null || (localValue != null && localUpdated > remoteUpdated);
            merged[key] = useLocal ? localValue : remoteValue;
            var winnerUpdated = useLocal ? localUpdated : remoteUpdated;
            if (winnerUpdated > 0) mergedMeta.updated[key] = winnerUpdated;
        });

        Object.keys(localMeta.deleted || {}).forEach(function (key) {
            if (mergedMeta.updated[key] == null && mergedMeta.deleted[key] == null) {
                mergedMeta.deleted[key] = Number(localMeta.deleted[key]) || 0;
            }
        });
        Object.keys(remoteMeta.deleted || {}).forEach(function (key) {
            if (mergedMeta.updated[key] == null && mergedMeta.deleted[key] == null) {
                mergedMeta.deleted[key] = Number(remoteMeta.deleted[key]) || 0;
            }
        });

        merged[STORAGE_KEYS.syncMeta] = mergedMeta;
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
                requestSyncFromLocalChange();
            }
        });
    }

    function snapshotsMatch(first, second) {
        var firstKeys = Object.keys(first || {}).sort();
        var secondKeys = Object.keys(second || {}).sort();
        if (firstKeys.length !== secondKeys.length) return false;
        for (var index = 0; index < firstKeys.length; index++) {
            var key = firstKeys[index];
            if (key !== secondKeys[index] || JSON.stringify(first[key]) !== JSON.stringify(second[key])) return false;
        }
        return true;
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

    function sortedSyncMeta(meta) {
        function sortMap(value) {
            var result = {};
            Object.keys(value || {}).sort().forEach(function (key) { result[key] = value[key]; });
            return result;
        }
        var source = meta && typeof meta === 'object' ? meta : {};
        return { updated: sortMap(source.updated), deleted: sortMap(source.deleted) };
    }

    function syncMetaFromSnapshot(snapshot) {
        var result = { updated: {}, deleted: {} };
        var meta = snapshot && snapshot[STORAGE_KEYS.syncMeta];
        if (!meta || typeof meta !== 'object') return result;
        ['updated', 'deleted'].forEach(function (field) {
            var source = meta[field] && typeof meta[field] === 'object' ? meta[field] : {};
            Object.keys(source).forEach(function (key) {
                var stamp = Number(source[key]) || 0;
                if (stamp > 0) result[field][key] = stamp;
            });
        });
        return result;
    }

    async function captureSnapshot() {
        if (window.EmeraldIDBStorage && typeof window.EmeraldIDBStorage.exportAll === 'function') {
            return await window.EmeraldIDBStorage.exportAll();
        }

        var snapshot = {};
        try {
            Object.keys(localStorage).forEach(function (key) {
                if (shouldExcludeFromSync(key)) return;
                try {
                    var raw = localStorage.getItem(key);
                    snapshot[key] = raw ? JSON.parse(raw) : raw;
                } catch (_) {
                    snapshot[key] = localStorage.getItem(key);
                }
            });
        } catch (_) {}
        return snapshot;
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
        if (storage && typeof storage.getSyncMeta === 'function' && typeof storage.listKeys === 'function'
            && typeof storage.getRaw === 'function' && typeof storage.setRaw === 'function'
            && typeof storage.setSyncMeta === 'function') {
            var rawResult = await performSyncRaw(session);
            if (rawResult !== null) return rawResult;
        }
        return performSyncLegacy(session);
    }

    // Raw/dirty-key sync: never parses the whole local database. It compares
    // per-key sync stamps (local meta vs server manifest), then reads,
    // uploads, downloads, or imports only the keys that actually changed.
    // Returns null when the server does not speak the manifest protocol so
    // the caller can fall back to the legacy full-snapshot flow.
    async function performSyncRaw(session) {
        var storage = window.EmeraldIDBStorage;
        var email = session.user && session.user.email ? session.user.email : '';

        async function handleAuthSyncError(error) {
            if (!error) return;
            if (error.status === 401 || error.status === 404) await clearSession();
            if (error.status === 403 && error.code === 'DEVICE_SIGNED_OUT') await clearSession();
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
            if (entry.hash && Number(entry.size) <= 1024 * 1024) hashCheckKeys.push(key);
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
            async function flushBatch() {
                if (!batch.length) return;
                var keysToFetch = batch.slice();
                batch = [];
                batchEstimate = 0;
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
                if (estimate > SYNC_BATCH_MAX_BYTES) {
                    await flushBatch();
                    try {
                        await fetchRemoteRawBySlices(key, manifest[key]);
                    } catch (error) {
                        await noteIsolatableError(error);
                    }
                    continue;
                }
                if (batch.length && batchEstimate + estimate > SYNC_BATCH_MAX_BYTES) await flushBatch();
                batch.push(key);
                batchEstimate += estimate;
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
                if (pushKeys.indexOf(indexKey) === -1 && pullKeys.indexOf(indexKey) === -1 && !localKeySet[indexKey]) return;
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
                    var inspectItemGone = function (id) {
                        var contentKey = inspectPrefix + id;
                        if (contentKeyGoneLocally(contentKey)) return true;
                        var entry = manifest[contentKey];
                        return !!(entry && Number(entry.deleted) > 0 && Number(entry.deleted) >= Number(entry.updated) && Number(entry.deleted) > localUpd(contentKey));
                    };
                    var mergedIndex = [];
                    var mergedIds = new Set();
                    localIndex.forEach(function (rec) {
                        if (!rec || !rec.id || inspectItemGone(rec.id)) return;
                        mergedIndex.push(rec);
                        mergedIds.add(String(rec.id));
                    });
                    remoteIndex.forEach(function (rec) {
                        if (!rec || !rec.id) return;
                        if (mergedIds.has(String(rec.id)) || inspectItemGone(rec.id)) return;
                        mergedIndex.push(rec);
                        mergedIds.add(String(rec.id));
                    });
                    if (JSON.stringify(mergedIndex) === JSON.stringify(localIndex) && JSON.stringify(mergedIndex) === JSON.stringify(remoteIndex)) continue;
                    if (JSON.stringify(mergedIndex) !== JSON.stringify(localIndex)) {
                        await storage.setJSON(inspectKey, mergedIndex);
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

        var pushState = { etag: resultEtag, manifest: manifest, applied: [] };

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
            if (key === 'emerald.account.devices' || key === 'emerald.account.signout_requests') {
                upd = mU;
                del = mD;
            }
            if (key === HISTORY_KEY) {
                del = mD;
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
            if (key === 'emerald.account.devices' || key === 'emerald.account.signout_requests') return;
            if (finalMeta.updated[key] > (Number(finalManifest[key] && finalManifest[key].updated) || 0)) pendingLocalChanges = true;
        });
        Object.keys(finalMeta.deleted).forEach(function (key) {
            if (finalMeta.deleted[key] > (Number(finalManifest[key] && finalManifest[key].deleted) || 0)) pendingLocalChanges = true;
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
            saveStoredEtag(email, pushState.etag);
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

    async function performSyncLegacy(sessionHint) {
        var session = sessionHint || await getSession();
        if (!session || !session.token) {
            setSyncState('signed-out');
            return null;
        }

        if (navigator.onLine === false) {
            setSyncState('offline');
            return null;
        }

        setSyncState('syncing');

        if (window.EmeraldHistory && typeof window.EmeraldHistory.flush === 'function') {
            try { await window.EmeraldHistory.flush(); } catch (_) {}
        }

        var email = session.user && session.user.email ? session.user.email : '';

        async function handleAuthSyncError(error) {
            if (!error) return;
            if (error.status === 401 || error.status === 404) await clearSession();
            if (error.status === 403 && error.code === 'DEVICE_SIGNED_OUT') await clearSession();
            if (error.status === 403 && error.code === 'ACCOUNT_DATA_RESET') {
                var resetSession = await getSession();
                await clearAccountDataLocal(resetSession && resetSession.user && resetSession.user.email || email || '');
                await clearSession();
            }
        }

        var localSnapshot = await captureSnapshot();
        var localMeta = syncMetaFromSnapshot(localSnapshot);

        function localUpdatedStamp(key) {
            var value = Object.prototype.hasOwnProperty.call(localSnapshot, key) ? localSnapshot[key] : null;
            return Math.max(Number(localMeta.updated[key]) || 0, snapshotValueUpdatedAt(value));
        }

        function localDeletedStamp(key) {
            return Number(localMeta.deleted[key]) || 0;
        }

        function authHeaders() {
            return { Authorization: 'Bearer ' + session.token };
        }

        // Fetch the remote manifest (per-key stamps/sizes). Servers without
        // manifest support answer with the legacy full snapshot instead.
        var manifest = null;
        var protocol2 = false;
        var remoteSnapshot = {};
        var fetchedKeys = {};
        var remoteMeta = { updated: {}, deleted: {} };
        var resultEtag = '';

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

        if (remote && remote.__notModified && lastManifest) {
            manifest = lastManifest;
            protocol2 = !!lastProtocol2;
            resultEtag = remote.etag || lastSyncEtag;
        } else if (remote && remote.keys && typeof remote.keys === 'object' && !Array.isArray(remote.keys)) {
            manifest = remote.keys;
            protocol2 = true;
            resultEtag = typeof remote.etag === 'string' && remote.etag ? remote.etag : '';
        } else if (remote && remote.snapshot && typeof remote.snapshot === 'object') {
            remoteSnapshot = remote.snapshot;
            remoteMeta = syncMetaFromSnapshot(remoteSnapshot);
            Object.keys(remoteSnapshot).forEach(function (key) {
                if (key !== STORAGE_KEYS.syncMeta) fetchedKeys[key] = true;
            });
            resultEtag = typeof remote.etag === 'string' && remote.etag ? remote.etag : '';
        } else {
            manifest = {};
        }

        if (protocol2) {
            manifest = manifest || {};
            Object.keys(manifest).forEach(function (key) {
                var entry = manifest[key] || {};
                if (Number(entry.updated) > 0) remoteMeta.updated[key] = Number(entry.updated);
                if (Number(entry.deleted) > 0) remoteMeta.deleted[key] = Number(entry.deleted);
            });

            var fetchSet = [];
            var fetchHashChecks = [];
            Object.keys(manifest).forEach(function (key) {
                if (key === STORAGE_KEYS.syncMeta) return;
                var entry = manifest[key] || {};
                var entryUpdated = Number(entry.updated) || 0;
                var entryDeleted = Number(entry.deleted) || 0;
                if (entryDeleted > 0 && entryDeleted >= entryUpdated) return;
                var shouldFetch = false;
                if (key === HISTORY_KEY) {
                    shouldFetch = entryUpdated > 0;
                } else if (key === 'emerald.account.devices' || key === 'emerald.account.signout_requests') {
                    shouldFetch = true;
                } else if (entryUpdated > localUpdatedStamp(key) || entryDeleted > localDeletedStamp(key)) {
                    shouldFetch = true;
                } else if (entryUpdated === localUpdatedStamp(key) && entryDeleted === localDeletedStamp(key) && entry.hash
                    && Object.prototype.hasOwnProperty.call(localSnapshot, key)) {
                    fetchHashChecks.push(key);
                }
                if (shouldFetch) fetchSet.push(key);
            });
            for (var hashCheckIndex = 0; hashCheckIndex < fetchHashChecks.length; hashCheckIndex++) {
                var hashCheckKey = fetchHashChecks[hashCheckIndex];
                try {
                    var localHash = await hashSyncValueText(JSON.stringify(localSnapshot[hashCheckKey]));
                    if (localHash !== String(manifest[hashCheckKey].hash)) fetchSet.push(hashCheckKey);
                } catch (_) {}
            }
            fetchSet = [...new Set(fetchSet)];
            fetchSet.sort();

            async function fetchKeyBySlices(key, entry) {
                var total = Number(entry && entry.size) || 0;
                if (total <= 0) {
                    var single = await fetchJson('/api/auth/sync?key=' + encodeURIComponent(key) + '&offset=0&limit=' + SYNC_SLICE_CHARS, {
                        method: 'GET',
                        headers: authHeaders()
                    });
                    if (single && typeof single.data === 'string') {
                        remoteSnapshot[key] = JSON.parse(single.data);
                        fetchedKeys[key] = true;
                    }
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
                remoteSnapshot[key] = JSON.parse(parts.join(''));
                fetchedKeys[key] = true;
            }

            async function flushFetchBatch(batch) {
                if (!batch.length) return;
                var response = await fetchJson('/api/auth/sync?keys=' + batch.map(encodeURIComponent).join(','), {
                    method: 'GET',
                    headers: authHeaders()
                });
                var snap = response && response.snapshot && typeof response.snapshot === 'object' ? response.snapshot : {};
                batch.forEach(function (key) {
                    if (Object.prototype.hasOwnProperty.call(snap, key)) {
                        remoteSnapshot[key] = snap[key];
                        fetchedKeys[key] = true;
                    }
                });
            }

            try {
                var fetchBatch = [];
                var fetchBatchEstimate = 0;
                for (var fetchIndex = 0; fetchIndex < fetchSet.length; fetchIndex++) {
                    var fetchKey = fetchSet[fetchIndex];
                    var estimate = (Number(manifest[fetchKey] && manifest[fetchKey].size) || 0) * 2 + 128;
                    if (estimate > SYNC_BATCH_MAX_BYTES) {
                        await flushFetchBatch(fetchBatch);
                        fetchBatch = [];
                        fetchBatchEstimate = 0;
                        await fetchKeyBySlices(fetchKey, manifest[fetchKey]);
                        continue;
                    }
                    if (fetchBatch.length && fetchBatchEstimate + estimate > SYNC_BATCH_MAX_BYTES) {
                        await flushFetchBatch(fetchBatch);
                        fetchBatch = [];
                        fetchBatchEstimate = 0;
                    }
                    fetchBatch.push(fetchKey);
                    fetchBatchEstimate += estimate;
                }
                await flushFetchBatch(fetchBatch);
            } catch (error) {
                await handleAuthSyncError(error);
                throw error;
            }
        }

        var remoteForMerge = Object.assign({}, remoteSnapshot);
        remoteForMerge[STORAGE_KEYS.syncMeta] = remoteMeta;
        var mergedSnapshot = mergeSnapshots(localSnapshot, remoteForMerge);
        var mergedMeta = syncMetaFromSnapshot(mergedSnapshot);

        // Pull first: apply remote winners locally even if uploading local
        // changes later fails, so devices keep converging.
        var pullSnapshot = {};
        Object.keys(mergedSnapshot).forEach(function (key) {
            if (key === STORAGE_KEYS.syncMeta) return;
            var localValue = Object.prototype.hasOwnProperty.call(localSnapshot, key) ? localSnapshot[key] : undefined;
            if (JSON.stringify(localValue) !== JSON.stringify(mergedSnapshot[key])) pullSnapshot[key] = mergedSnapshot[key];
        });
        // In-flight guard (same race as performSyncRaw): never import a
        // merged winner over a key the user changed locally while this
        // round was fetching. Dropped keys keep their newer local value
        // and upload on a later round, when their fresh stamp wins.
        try {
            var freshSnapshotNow = await captureSnapshot();
            var freshMetaNow = syncMetaFromSnapshot(freshSnapshotNow);
            Object.keys(pullSnapshot).forEach(function (key) {
                if (key === STORAGE_KEYS.syncMeta) return;
                var freshValue = Object.prototype.hasOwnProperty.call(freshSnapshotNow, key) ? freshSnapshotNow[key] : null;
                var freshUpdated = Math.max(Number(freshMetaNow.updated[key]) || 0, snapshotValueUpdatedAt(freshValue));
                var freshDeleted = Number(freshMetaNow.deleted[key]) || 0;
                if (freshUpdated > localUpdatedStamp(key) || freshDeleted > localDeletedStamp(key)) {
                    delete pullSnapshot[key];
                }
            });
        } catch (_) {}
        var pullKeys = Object.keys(pullSnapshot);
        if (pullKeys.length) {
            pullSnapshot[STORAGE_KEYS.syncMeta] = mergedSnapshot[STORAGE_KEYS.syncMeta];
            await importAccountData(pullSnapshot);
            emitSyncComplete(mergedSnapshot);
        }

        var expectedSnapshot = Object.assign({}, localSnapshot);
        pullKeys.forEach(function (key) {
            if (pullSnapshot[key] == null) delete expectedSnapshot[key];
            else expectedSnapshot[key] = pullSnapshot[key];
        });
        expectedSnapshot[STORAGE_KEYS.syncMeta] = sortedSyncMeta(mergedSnapshot[STORAGE_KEYS.syncMeta]);

        // Work out which merged keys the server does not already have.
        var pushEntries = [];
        var candidateKeys = {};
        Object.keys(mergedSnapshot).forEach(function (key) { candidateKeys[key] = true; });
        Object.keys(mergedMeta.deleted).forEach(function (key) { candidateKeys[key] = true; });
        var pushHashChecks = [];

        function buildPushEntry(key) {
            var hasMergedValue = Object.prototype.hasOwnProperty.call(mergedSnapshot, key);
            var entryValue = hasMergedValue ? mergedSnapshot[key] : null;
            var entryText = 'null';
            try { entryText = JSON.stringify(entryValue); } catch (_) {}
            return {
                key: key,
                value: entryValue,
                text: entryText,
                bytes: utf8ByteLength(entryText),
                stampU: Number(mergedMeta.updated[key]) || 0,
                stampD: Number(mergedMeta.deleted[key]) || 0
            };
        }

        Object.keys(candidateKeys).forEach(function (key) {
            if (key === STORAGE_KEYS.syncMeta || shouldExcludeFromSync(key)) return;
            if (key === 'emerald.account.devices' || key === 'emerald.account.signout_requests' || key === 'emerald.account.revoked_devices') return;
            var hasMerged = Object.prototype.hasOwnProperty.call(mergedSnapshot, key);
            var value = hasMerged ? mergedSnapshot[key] : null;
            var shouldPush = false;
            if (fetchedKeys[key]) {
                shouldPush = JSON.stringify(value) !== JSON.stringify(remoteSnapshot[key]);
            } else if (localUpdatedStamp(key) > (Number(remoteMeta.updated[key]) || 0)
                || localDeletedStamp(key) > (Number(remoteMeta.deleted[key]) || 0)) {
                shouldPush = true;
            } else if (protocol2 && manifest && manifest[key] && hasMerged && value != null && manifest[key].hash) {
                pushHashChecks.push(key);
            }
            if (!shouldPush) return;
            pushEntries.push(buildPushEntry(key));
        });
        for (var pushHashIndex = 0; pushHashIndex < pushHashChecks.length; pushHashIndex++) {
            var pushHashKey = pushHashChecks[pushHashIndex];
            if (pushEntries.some(function (entry) { return entry.key === pushHashKey; })) continue;
            try {
                var pushLocalHash = await hashSyncValueText(JSON.stringify(mergedSnapshot[pushHashKey]));
                if (pushLocalHash !== String(manifest[pushHashKey].hash)) pushEntries.push(buildPushEntry(pushHashKey));
            } catch (_) {}
        }
        pushEntries.sort(function (first, second) { return first.key < second.key ? -1 : first.key > second.key ? 1 : 0; });

        var pushState = { protocol2: protocol2, etag: resultEtag, manifest: manifest, applied: [], tooLarge: [] };

        function notePushResult(result) {
            if (!result || typeof result !== 'object') return;
            if (result.keys && typeof result.keys === 'object') {
                pushState.manifest = result.keys;
                pushState.protocol2 = true;
            }
            if (result.protocol === 2) pushState.protocol2 = true;
            if (typeof result.etag === 'string' && result.etag) pushState.etag = result.etag;
        }

        function markTooLarge(entry) {
            syncSkippedSignatures[entry.key] = entry.key + '@' + entry.stampU + '/' + entry.stampD + '/' + entry.bytes;
            if (!pushState.tooLarge.some(function (item) { return item.key === entry.key; })) {
                pushState.tooLarge.push({ key: entry.key, size: entry.bytes });
            }
        }

        async function postSyncBatch(entries) {
            var snapshot = {};
            var meta = { updated: {}, deleted: {} };
            entries.forEach(function (entry) {
                snapshot[entry.key] = entry.value;
                if (entry.value == null && entry.stampD > 0) meta.deleted[entry.key] = entry.stampD;
                else if (entry.stampU > 0) meta.updated[entry.key] = entry.stampU;
                else if (entry.stampD > 0) meta.deleted[entry.key] = entry.stampD;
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
        }

        async function uploadKeyChunks(entry) {
            var text = entry.text;
            var stamp = entry.stampU || entry.stampD || Date.now();
            var total = Math.max(1, Math.ceil(text.length / SYNC_SLICE_CHARS));
            var groups = [];
            for (var start = 0; start < total; start += 8) {
                var group = [];
                for (var index = start; index < Math.min(total, start + 8); index++) {
                    group.push({
                        key: entry.key,
                        index: index,
                        total: total,
                        data: text.slice(index * SYNC_SLICE_CHARS, (index + 1) * SYNC_SLICE_CHARS),
                        updatedAt: stamp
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
            delete syncSkippedSignatures[entry.key];
        }

        async function pushEntriesWithSplit(entries) {
            if (!entries.length) return;
            try {
                await postSyncBatch(entries);
                entries.forEach(function (entry) {
                    pushState.applied.push(entry.key);
                    delete syncSkippedSignatures[entry.key];
                });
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
                if (pushState.protocol2) {
                    await uploadKeyChunks(single);
                    return;
                }
                markTooLarge(single);
            }
        }

        try {
            var batches = [];
            var singles = [];
            var currentBatch = [];
            var currentBytes = 2048;
            pushEntries.forEach(function (entry) {
                if (entry.bytes > SYNC_SINGLE_KEY_MAX_BYTES) {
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
                await pushEntriesWithSplit(batches[batchIndex]);
            }
            for (var singleIndex = 0; singleIndex < singles.length; singleIndex++) {
                var singleEntry = singles[singleIndex];
                var signature = singleEntry.key + '@' + singleEntry.stampU + '/' + singleEntry.stampD + '/' + singleEntry.bytes;
                if (!pushState.protocol2 && syncSkippedSignatures[singleEntry.key] === signature) {
                    markTooLarge(singleEntry);
                    continue;
                }
                if (pushState.protocol2) await uploadKeyChunks(singleEntry);
                else await pushEntriesWithSplit([singleEntry]);
            }
        } catch (error) {
            await handleAuthSyncError(error);
            throw error;
        }

        syncTooLargeKeys = pushState.tooLarge.slice();
        if (syncTooLargeKeys.length) {
            try {
                console.warn('Emerald sync: the following items are too large to upload to this server version and remain only on this device:', syncTooLargeKeys);
            } catch (_) {}
        }

        var latestSnapshot = await exportAccountData();
        var pendingLocalChanges = !snapshotsMatch(expectedSnapshot, latestSnapshot);
        if (pendingLocalChanges) syncRequestedAgain = true;

        hasSyncedThisSession = true;
        lastSyncAt = Date.now();
        if (pushState.etag) {
            lastSyncEtag = pushState.etag;
            saveStoredEtag(email, pushState.etag);
        }
        if (pushState.protocol2 && pushState.manifest) {
            lastManifest = pushState.manifest;
            lastProtocol2 = true;
        }

        if (pushState.tooLarge.length) {
            lastSyncError = new Error('Some data on this device is too large to upload in a single sync request. It stays on this device until the largest items are removed or reduced.');
            lastSyncErrorCode = 'SYNC_TOO_LARGE';
            setSyncState('error');
        } else if (pendingLocalChanges) {
            lastSyncError = null;
            lastSyncErrorCode = '';
            setSyncState('syncing');
        } else {
            lastSyncError = null;
            lastSyncErrorCode = '';
            setSyncState('synced');
        }
        emitSyncComplete(mergedSnapshot);

        return { ok: true, snapshot: mergedSnapshot, pendingLocalChanges: pendingLocalChanges, changed: pullKeys.length > 0 || pushState.applied.length > 0, tooLargeKeys: pushState.tooLarge.slice() };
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

    initializationPromise = (async function () {
        try {
            if (getAuthCallbackFromUrl()) {
                await consumeAuthCallbackFromUrl();
                return;
            }
            var session = await getSession();
            if (session && session.user && session.token) {
                startAutoSync();
                await new Promise(function (resolve) {
                    var timeout = setTimeout(resolve, 5000);
                    syncCurrentData().catch(function () {}).finally(function () {
                        clearTimeout(timeout);
                        resolve();
                    });
                });
            }
        } catch (_) {}
    })();
}());
