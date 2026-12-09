(function () {
    'use strict';

    /* ------------------------------------------------------------------ */
    /* Constants                                                           */
    /* ------------------------------------------------------------------ */

    const STORAGE_STATE = 'emerald.decide.state.v1';
    // Attachments can be far larger than the localStorage quota, so they are
    // persisted separately in IndexedDB (via assets/scripts/idb-storage.js).
    const MEDIA_STORAGE_KEY = 'emerald.decide.media.v1';
    const MEDIA_CONTENT_PREFIX = 'emerald.decide.media.v1.';
    let _decideMediaIds = new Set();
    // Backend: EmeraldNetwork Decide worker (custom protocol; no client API key).
    const DECIDE_WORKER_URL = 'https://emeraldnetwork-decide.iceemerald.workers.dev';
    const DECIDE_REQ_FORMAT = 'emeraldnetwork.emeralddecide.request.v1';
    const DECIDE_RES_FORMAT = 'emeraldnetwork.emeralddecide.response.v1';
    const MAX_FILE_BYTES = 20 * 1024 * 1024;
    // 32 MiB of binary attachments encodes to ~43 MB of base64 JSON, which
    // keeps the Worker's buffered parse comfortably inside its memory limit.
    const MAX_TOTAL_BYTES = 32 * 1024 * 1024;
    const MAX_QUESTIONS = 1000;
    const KEY_RE = /^[A-Za-z0-9_-]{1,64}$/;
    const OPTION_COLORS = ['#7c5cb8', '#3b7a99', '#c97a3a', '#239a4d', '#c93b53', '#8a6d3b', '#2f7f7a', '#b5478b'];
    const SCORE_COLORS = ['#c97a3a', '#b8892f', '#9a8f22', '#6f9a2c', '#3f9a48'];

    const TYPE_META = {
        noul: {
            label: 'Yes / No',
            long: 'Yes / no question',
            color: '#c93b53',
            soft: 'rgba(201, 59, 83, 0.1)'
        },
        choice: {
            label: 'Choice',
            long: 'Single-select question',
            color: '#7c5cb8',
            soft: 'rgba(124, 92, 184, 0.1)'
        },
        score: {
            label: 'Score',
            long: 'Rubric score',
            color: '#c97a3a',
            soft: 'rgba(201, 122, 58, 0.12)'
        }
    };

    const ICONS = {
        noul: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12.5l4.2 4.2L15.5 7"/><path d="M16.5 9.5l4.5 4.5M21 9.5l-4.5 4.5"/></svg>',
        choice: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5.5" cy="6" r="2"/><circle cx="5.5" cy="12" r="2"/><circle cx="5.5" cy="18" r="2"/><path d="M10.5 6h9M10.5 12h9M10.5 18h9"/></svg>',
        score: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 20h18"/><path d="M6.5 20v-5"/><path d="M12 20V9"/><path d="M17.5 20V4"/></svg>',

        trash: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>',
        plus: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
        run: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
        media: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>',
        file: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>'
    };

    const MODAL_ICONS = {
        warning: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
        error: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
    };

    /* ------------------------------------------------------------------ */
    /* Small helpers                                                       */
    /* ------------------------------------------------------------------ */

    const $ = (selector, root) => (root || document).querySelector(selector);
    const $$ = (selector, root) => Array.prototype.slice.call((root || document).querySelectorAll(selector));

    function esc(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function uid(prefix) {
        const bytes = new Uint8Array(9);
        if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
            crypto.getRandomValues(bytes);
        } else {
            let seed = Date.now();
            for (let i = 0; i < bytes.length; i++) {
                seed = (seed * 1103515245 + 12345) & 0x7fffffff;
                bytes[i] = seed & 0xff;
            }
        }
        let hex = '';
        bytes.forEach(function (b) { hex += ('0' + b.toString(16)).slice(-2); });
        return (prefix || 'id') + '_' + hex;
    }

    function clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }

    function round(value, places) {
        const factor = Math.pow(10, places == null ? 2 : places);
        return Math.round(value * factor) / factor;
    }

    function pct(value, places) {
        const number = Number(value);
        if (!isFinite(number)) return '—';
        return round(number * 100, places == null ? 0 : places) + '%';
    }

    function fmtNum(value) {
        const number = Number(value);
        if (!isFinite(number)) return '—';
        return number.toLocaleString('en-US');
    }

    function fmtMs(ms) {
        const number = Number(ms);
        if (!isFinite(number)) return '—';
        if (number < 1000) return Math.round(number) + ' ms';
        return (number / 1000).toFixed(number < 10000 ? 1 : 0) + ' s';
    }

    function estimateTokens(text) {
        const trimmed = String(text || '').trim();
        if (!trimmed) return 0;
        return Math.max(1, Math.ceil(trimmed.length / 4));
    }

    function humanBytes(bytes) {
        const size = Number(bytes) || 0;
        if (size < 1024) return size + ' B';
        if (size < 1024 * 1024) return (size / 1024).toFixed(size < 10240 ? 1 : 0) + ' KB';
        return (size / (1024 * 1024)).toFixed(1) + ' MB';
    }

    function confidenceClass(confidence) {
        const value = Number(confidence);
        if (!isFinite(value)) return 'is-low';
        if (value >= 0.75) return 'is-high';
        if (value >= 0.5) return 'is-mid';
        return 'is-low';
    }

    function confidenceLabel(confidence) {
        const value = Number(confidence);
        if (!isFinite(value)) return 'unknown';
        if (value >= 0.75) return 'high';
        if (value >= 0.5) return 'medium';
        return 'low';
    }

    function typeColor(type) {
        return (TYPE_META[type] || TYPE_META.noul).color;
    }

    function mediaKind(mime) {
        const type = String(mime || '');
        if (type.indexOf('image/') === 0) return 'image';
        if (type.indexOf('audio/') === 0) return 'audio';
        if (type.indexOf('video/') === 0) return 'video';
        if (type === 'application/pdf') return 'document';
        return 'document';
    }

    const TOAST_ICONS = {
        info: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:7px;opacity:0.7"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>',
        check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:7px;opacity:0.8"><path d="M20 6L9 17l-5-5"/></svg>',
        warn: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:7px;opacity:0.8"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
        canvas: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;display:inline-block"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>'
    };

    function toast(message, tone, iconKey) {
        const element = $('#toast');
        if (!element) return;
        const key = iconKey || (tone === 'error' ? 'warn' : tone === 'success' ? 'check' : 'info');
        element.replaceChildren();
        const iconSpan = document.createElement('span');
        iconSpan.innerHTML = TOAST_ICONS[key] || '';
        if (iconSpan.firstChild) element.appendChild(iconSpan);
        const textSpan = document.createElement('span');
        textSpan.textContent = message;
        element.appendChild(textSpan);
        element.className = 'fc-toast show' + (tone ? ' ' + tone : '');
        clearTimeout(toast._timer);
        toast._timer = setTimeout(function () {
            element.classList.remove('show');
        }, 5000);
    }

    function showConfirmModal(opts) {
        const title = opts.title || 'Confirm';
        const message = opts.message || '';
        const confirmLabel = opts.confirmLabel || 'Confirm';
        const cancelLabel = opts.cancelLabel || 'Cancel';
        const danger = opts.danger === true;

        return new Promise(function (resolve) {
            const overlay = document.createElement('div');
            overlay.className = 'dc-modal-overlay';
            const accent = danger ? '#ee5a52' : '#b48608';
            const icon = danger ? MODAL_ICONS.error : MODAL_ICONS.warning;
            overlay.innerHTML =
                '<div class="dc-modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
                    '<div class="dc-modal-header">' +
                        '<div class="dc-modal-icon" style="background:' + accent + ';box-shadow:0 4px 12px ' + accent + '40">' + icon + '</div>' +
                        '<h3 class="dc-modal-title">' + esc(title) + '</h3>' +
                    '</div>' +
                    '<div class="dc-modal-body"><p>' + esc(message) + '</p></div>' +
                    '<div class="dc-modal-actions">' +
                        '<button type="button" class="dc-modal-btn" data-modal-cancel>' + esc(cancelLabel) + '</button>' +
                        '<button type="button" class="dc-modal-btn ' + (danger ? 'is-danger' : 'is-primary') + '" data-modal-ok>' + esc(confirmLabel) + '</button>' +
                    '</div>' +
                '</div>';
            document.body.appendChild(overlay);

            const close = function (value) {
                overlay.remove();
                document.removeEventListener('keydown', onKey);
                resolve(value);
            };
            const onKey = function (event) {
                if (event.key === 'Escape') close(false);
                if (event.key === 'Enter') close(true);
            };
            document.addEventListener('keydown', onKey);
            overlay.addEventListener('click', function (event) {
                if (event.target === overlay) close(false);
            });
            overlay.querySelector('[data-modal-cancel]').addEventListener('click', function () { close(false); });
            const ok = overlay.querySelector('[data-modal-ok]');
            ok.addEventListener('click', function () { close(true); });
            ok.focus();
        });
    }

    function safeStorageGet(key) {
        try {
            return localStorage.getItem(key);
        } catch (error) {
            return null;
        }
    }

    function persistStateObject(obj) {
        const storage = window.EmeraldIDBStorage;
        if (storage && typeof storage.setJSONSync === 'function') {
            try {
                storage.setJSONSync(STORAGE_STATE, obj);
                try { localStorage.removeItem(STORAGE_STATE); } catch (_) {}
            } catch (_) {}
        }
        // No localStorage fallback: sensitive app state is never written
        // to clear-text web storage. If IndexedDB is unavailable the
        // state simply lives in memory for this page session.
    }

    /* ------------------------------------------------------------------ */
    /* Question factories                                                  */
    /* ------------------------------------------------------------------ */

    function option(key, description) {
        return { id: uid('opt'), key: key, description: description };
    }

    function noul(key, instructions, trueDescription, falseDescription) {
        return {
            id: uid('q'),
            key: key,
            type: 'noul',
            instructions: instructions,
            trueDescription: trueDescription || '',
            falseDescription: falseDescription || '',
            options: [],
            levels: []
        };
    }

    function choice(key, instructions, options) {
        return {
            id: uid('q'),
            key: key,
            type: 'choice',
            instructions: instructions,
            trueDescription: '',
            falseDescription: '',
            options: options,
            levels: []
        };
    }

    function score(key, instructions, levels) {
        return {
            id: uid('q'),
            key: key,
            type: 'score',
            instructions: instructions,
            trueDescription: '',
            falseDescription: '',
            options: [],
            levels: levels
        };
    }

    function makeQuestion(type) {
        const base = 'question_' + (state.questions.length + 1);
        const key = uniqueKey(base);
        const pos = defaultQuestionPos(state.questions.length);
        let q;
        if (type === 'choice') {
            q = choice(key, '', [
                option('', ''),
                option('', '')
            ]);
        } else if (type === 'score') {
            q = score(key, '', ['Low', 'Medium', 'High']);
        } else {
            q = noul(key, '', '', '');
        }
        q.x = pos.x;
        q.y = pos.y;
        q.connected = true;
        return q;
    }

    function uniqueKey(base) {
        let candidate = String(base || 'question').replace(/[^A-Za-z0-9_-]/g, '_').replace(/^_+|_+$/g, '').slice(0, 64) || 'question';
        let suffix = 2;
        const taken = Object.create(null);
        state.questions.forEach(function (question) {
            taken[question.key] = true;
        });
        while (taken[candidate]) {
            candidate = base + '_' + suffix;
            suffix += 1;
        }
        return candidate;
    }

    /* ------------------------------------------------------------------ */
    /* State                                                               */
    /* ------------------------------------------------------------------ */

    const state = {
        input: '',
        inputVisible: true,
        inputPos: defaultInputPos(),
        media: [],
        questions: [],
        results: null,
        selectedId: 'input',
        running: false,
        lastError: ''
    };

    let dragInfo = null;
    let connectInfo = null;
    // Result animations only play once, right after a fresh scoring run. Any
    // later re-render (typing, selecting, dragging, etc.) must stay static.
    let animateResultsOnce = false;

    function applyLoadedState(parsed) {
        state.input = typeof parsed.input === 'string' ? parsed.input : '';
        state.inputVisible = parsed.inputVisible !== false;
        state.inputPos = normalizePos(parsed.inputPos, defaultInputPos());
        state.selectedId = typeof parsed.selectedId === 'string' ? parsed.selectedId : 'input';
        const camera = parsed.camera && typeof parsed.camera === 'object' ? parsed.camera : null;
        if (camera) {
            const cx = Number(camera.x);
            const cy = Number(camera.y);
            const cz = Number(camera.zoom);
            pan.x = Number.isFinite(cx) ? cx : 0;
            pan.y = Number.isFinite(cy) ? cy : 0;
            zoom = Number.isFinite(cz) ? Math.max(0.4, Math.min(2.5, cz)) : 1;
        }
        if (Array.isArray(parsed.questions)) {
            state.questions = parsed.questions.map(normalizeQuestion).filter(Boolean);
            layoutQuestionsIfNeeded();
        }
        if (parsed.results && typeof parsed.results === 'object' &&
            parsed.results.answers && typeof parsed.results.answers === 'object') {
            state.results = {
                answers: parsed.results.answers,
                usage: parsed.results.usage,
                latencyMs: Number(parsed.results.latencyMs) || 0,
                signature: typeof parsed.results.signature === 'string' ? parsed.results.signature : ''
            };
        } else {
            state.results = null;
        }
        if (state.selectedId !== 'input' && !state.questions.some(function (question) { return question.id === state.selectedId; })) {
            state.selectedId = 'input';
        }
    }

    async function loadState() {
        let parsed = null;
        const storage = window.EmeraldIDBStorage;
        if (storage && typeof storage.getJSONSync === 'function') {
            try { parsed = storage.getJSONSync(STORAGE_STATE, null); } catch (_) {}
        }
        if (!parsed && storage && typeof storage.getJSON === 'function') {
            try { parsed = await storage.getJSON(STORAGE_STATE, null, { allowLegacy: false }); } catch (_) {}
        }
        if (!parsed) {
            const raw = safeStorageGet(STORAGE_STATE);
            if (raw) {
                try { parsed = JSON.parse(raw); } catch (_) {}
            }
        }
        if (parsed && typeof parsed === 'object') {
            applyLoadedState(parsed);
            return;
        }
        state.input = '';
        state.inputVisible = true;
        state.inputPos = defaultInputPos();
        state.questions = [];
        state.results = null;
        state.selectedId = 'input';
        state.lastError = '';
    }
    function normalizePos(raw, fallback) {
        if (!raw || typeof raw !== 'object') return { x: fallback.x, y: fallback.y };
        const x = Number(raw.x);
        const y = Number(raw.y);
        return {
            x: Number.isFinite(x) ? x : fallback.x,
            y: Number.isFinite(y) ? y : fallback.y
        };
    }

    function defaultInputPos() {
        // Centre of the flow canvas. Only used for a fresh/default flow
        // (no saved inputPos) or after Clear; a saved position always wins.
        const inner = $('#flowInner');
        const node = $('#inputNode');
        const w = inner ? inner.clientWidth : 980;
        const h = inner ? inner.clientHeight : 760;
        const nw = node ? (node.offsetWidth || 320) : 320;
        const nh = node ? (node.offsetHeight || 100) : 100;
        return {
            x: Math.max(0, Math.round((w - nw) / 2)),
            y: Math.max(0, Math.round((h - nh) / 2))
        };
    }

    function defaultQuestionPos(index) {
        // Two columns below the centred default input, clear of the
        // floating library and properties panels.
        const cols = 2;
        const col = index % cols;
        const row = Math.floor(index / cols);
        return { x: 260 + col * 340, y: 500 + row * 280 };
    }

    function layoutQuestionsIfNeeded() {
        state.questions.forEach(function (question, index) {
            if (!Number.isFinite(question.x) || !Number.isFinite(question.y)) {
                const pos = defaultQuestionPos(index);
                question.x = pos.x;
                question.y = pos.y;
            }
        });
    }

    function normalizeQuestion(raw, index) {
        if (!raw || typeof raw !== 'object') return null;
        const type = raw.type === 'choice' || raw.type === 'score' ? raw.type : 'noul';
        const pos = defaultQuestionPos(typeof index === 'number' ? index : 0);
        const question = {
            id: typeof raw.id === 'string' ? raw.id : uid('q'),
            key: typeof raw.key === 'string' ? raw.key : 'question',
            type: type,
            instructions: typeof raw.instructions === 'string' ? raw.instructions : '',
            trueDescription: typeof raw.trueDescription === 'string' ? raw.trueDescription : '',
            falseDescription: typeof raw.falseDescription === 'string' ? raw.falseDescription : '',
            options: Array.isArray(raw.options) ? raw.options.map(function (item) {
                return {
                    id: item && typeof item.id === 'string' ? item.id : uid('opt'),
                    key: item && typeof item.key === 'string' ? item.key : 'option',
                    description: item && typeof item.description === 'string' ? item.description : ''
                };
            }) : [],
            levels: Array.isArray(raw.levels) ? raw.levels.map(function (level) {
                return typeof level === 'string' ? level : '';
            }) : [],
            x: Number.isFinite(Number(raw.x)) ? Number(raw.x) : pos.x,
            y: Number.isFinite(Number(raw.y)) ? Number(raw.y) : pos.y,
            connected: raw.connected !== false
        };
        if (type === 'choice' && question.options.length < 2) {
            question.options.push(option('', ''));
        }
        if (type === 'score' && question.levels.length < 2) {
            question.levels = ['Low', 'High'];
        }
        return question;
    }

    function blankFlow() {
        state.input = '';
        state.inputVisible = true;
        state.inputPos = defaultInputPos();
        state.media = [];
        state.questions = [];
        state.results = null;
        state.selectedId = 'input';
        state.lastError = '';
        resetView();
        renderAll();
        saveState();
        drawEdges();
    }

    function cameraState() {
        return { x: pan.x, y: pan.y, zoom: zoom };
    }

    function normalizeMediaItem(item) {
        if (!item || typeof item.base64 !== 'string' || !item.base64) return null;
        const mime = String(item.mime || 'application/octet-stream');
        const kind = String(item.kind || mediaKind(mime));
        return {
            id: typeof item.id === 'string' && item.id ? item.id : uid('media'),
            name: String(item.name || 'attachment'),
            mime: mime,
            kind: kind,
            size: Number(item.size) || 0,
            base64: item.base64
        };
    }

    function persistMedia() {
        const storage = window.EmeraldIDBStorage;
        if (!storage || typeof storage.setJSONSync !== 'function') return;
        try {
            const seen = new Set();
            const index = [];
            state.media.forEach(function (item) {
                if (!item || !item.id) return;
                seen.add(item.id);
                index.push({
                    id: item.id,
                    name: item.name,
                    mime: item.mime,
                    kind: item.kind,
                    size: item.size
                });
                storage.setJSONSync(MEDIA_CONTENT_PREFIX + item.id, {
                    id: item.id,
                    name: item.name,
                    mime: item.mime,
                    kind: item.kind,
                    size: item.size,
                    base64: item.base64
                });
            });
            _decideMediaIds.forEach(function (id) {
                if (!seen.has(id) && storage.delete) {
                    try { storage.delete(MEDIA_CONTENT_PREFIX + id).catch(function () {}); } catch (_) {}
                }
            });
            _decideMediaIds = seen;
            storage.setJSONSync(MEDIA_STORAGE_KEY, index);
        } catch (error) {
            /* attachments remain available for this session only */
        }
    }

    function restoreMedia() {
        const storage = window.EmeraldIDBStorage;
        if (!storage || typeof storage.getJSON !== 'function') return;
        return storage.getJSON(MEDIA_STORAGE_KEY, null, { allowLegacy: false }).then(async function (media) {
            if (state.media.length || !Array.isArray(media)) return;
            const legacy = media.some(function (item) {
                return item && typeof item.base64 === 'string' && item.base64;
            });
            const restored = [];
            if (legacy) {
                media.forEach(function (item) {
                    const normalized = normalizeMediaItem(item);
                    if (normalized) restored.push(normalized);
                });
            } else {
                const fullItems = await Promise.all(media.map(async function (item) {
                    if (!item || !item.id) return null;
                    try {
                        return await storage.getJSON(MEDIA_CONTENT_PREFIX + item.id, null, { allowLegacy: false });
                    } catch (_) {
                        return null;
                    }
                }));
                fullItems.forEach(function (item) {
                    const normalized = normalizeMediaItem(item);
                    if (normalized) restored.push(normalized);
                });
            }
            if (!restored.length) return;
            restored.forEach(function (item) { _decideMediaIds.add(item.id); });
            state.media = restored;
            renderCanvas();
            if (state.selectedId === 'input') renderInspector();
            drawEdges();
            if (legacy) persistMedia();
        }).catch(function () {
            /* media stays in-memory only */
        });
    }

    function resetDecideData() {
        // Clear scored results/data only; keep the canvas and saved flow intact.
        state.results = null;
        state.lastError = '';
        renderCanvas();
        updateTopState();
        saveState();
    }

    function serializeState() {
        return {
            input: state.input,
            inputVisible: state.inputVisible,
            inputPos: state.inputPos,
            camera: cameraState(),
            selectedId: state.selectedId,
            results: state.results,
            questions: state.questions.map(function (question) {
                return {
                    id: question.id,
                    key: question.key,
                    type: question.type,
                    instructions: question.instructions,
                    trueDescription: question.trueDescription,
                    falseDescription: question.falseDescription,
                    options: question.options,
                    levels: question.levels,
                    x: question.x,
                    y: question.y,
                    connected: question.connected !== false
                };
            })
        };
    }

    function saveState() {
        clearTimeout(saveState._timer);
        saveState._timer = setTimeout(function () {
            persistMedia();
            persistStateObject(serializeState());
        }, 220);
    }

    function signature() {
        return JSON.stringify({
            input: state.input,
            media: state.media.map(function (item) {
                return item.name + ':' + item.size + ':' + item.mime;
            }),
            questions: state.questions.map(function (question) {
                return {
                    key: question.key,
                    type: question.type,
                    instructions: question.instructions,
                    trueDescription: question.trueDescription,
                    falseDescription: question.falseDescription,
                    options: question.options.map(function (item) {
                        return [item.key, item.description];
                    }),
                    levels: question.levels
                };
            })
        });
    }

    function isStale() {
        return !!(state.results && state.results.signature && state.results.signature !== signature());
    }

    function selectedQuestion() {
        return state.questions.find(function (question) {
            return question.id === state.selectedId;
        }) || null;
    }

    function questionByKey(key) {
        return state.questions.find(function (question) {
            return question.key === key;
        }) || null;
    }

    /* ------------------------------------------------------------------ */
    /* Rendering: shell, canvas, inspector                                */
    /* ------------------------------------------------------------------ */

    function renderAll() {
        renderCanvas();
        renderInspector();
        updateTopState();
        requestAnimationFrame(drawEdges);
    }

    function renderCanvas() {
        renderInputNode();
        renderQuestions();
        updateTopState();
        requestAnimationFrame(drawEdges);
    }

    function renderInputNode() {
        const node = $('#inputNode');
        const title = $('#inputNodeTitle');
        const body = $('#inputNodeBody');
        if (!node || !title || !body) return;

        node.hidden = !state.inputVisible;
        if (!state.inputVisible) return;

        node.style.left = state.inputPos.x + 'px';
        node.style.top = state.inputPos.y + 'px';
        node.classList.toggle('is-selected', state.selectedId === 'input');

        const text = state.input.trim();
        title.textContent = text || 'Add the input every question will evaluate…';
        title.classList.toggle('is-empty', !text);
        title.title = text;

        body.innerHTML = '';
        if (state.media.length) {
            const chips = state.media.map(function (item) {
                return '<span class="dc-node-media-chip" title="' + esc(item.name) + '">' +
                    (item.kind === 'image' ? ICONS.media : ICONS.file) +
                    '<span>' + esc(item.name) + '</span></span>';
            }).join('');
            body.innerHTML = '<div class="dc-node-media">' + chips + '</div>';
        }
    }

    function renderQuestions() {
        const grid = $('#questionGrid');
        if (!grid) return;
        grid.removeAttribute('aria-busy');

        const animateResults = animateResultsOnce;
        animateResultsOnce = false;

        grid.innerHTML = state.questions.map(function (question, index) {
            const meta = TYPE_META[question.type] || TYPE_META.noul;
            const answer = answerFor(question);
            const selected = question.id === state.selectedId ? ' is-selected' : '';
            const running = state.running && question.connected !== false ? ' is-running' : '';
            const hasInstructions = !!question.instructions.trim();
            const placeholders = {
                noul: 'Add the yes / no question…',
                choice: 'Add the choice question…',
                score: 'Add the score rubric…'
            };
            const instructions = hasInstructions
                ? question.instructions.trim()
                : (placeholders[question.type] || ('Add the ' + meta.long.toLowerCase() + '…'));
            const criteria = renderCriteriaPreview(question, answer);
            const result = renderNodeResult(question, answer, index, animateResults);
            const pos = ' style="left:' + (Number(question.x) || 0) + 'px;top:' + (Number(question.y) || 0) + 'px"';

            return '<article class="dc-node dc-node--' + question.type + selected + running + '" ' +
                'data-qid="' + esc(question.id) + '" tabindex="0" role="button" ' +
                'aria-label="' + esc(meta.long + (hasInstructions ? ': ' + instructions : '')) + '"' + pos + '>' +
                '<header class="dc-node-head">' +
                    '<span class="dc-node-kind dc-kind--' + question.type + '">' +
                        (ICONS[question.type] || ICONS.noul) + meta.label +
                    '</span>' +
                '</header>' +
                '<h3 class="dc-node-title' + (hasInstructions ? '' : ' is-empty') + '">' + esc(instructions) + '</h3>' +
                criteria +
                result +
            '</article>';
        }).join('');
    }

    function renderCriteriaPreview(question, answer) {
        if (question.type === 'noul') {
            if (!question.trueDescription && !question.falseDescription) return '';
            const chips = [];
            if (question.trueDescription) {
                chips.push('<span class="dc-criteria-chip" title="' + esc(question.trueDescription) + '">✓ ' + esc(question.trueDescription) + '</span>');
            }
            if (question.falseDescription) {
                chips.push('<span class="dc-criteria-chip" title="' + esc(question.falseDescription) + '">✕ ' + esc(question.falseDescription) + '</span>');
            }
            return '<div class="dc-criteria">' + chips.join('') + '</div>';
        }

        if (question.type === 'choice') {
            if (!question.options.length) return '';
            const shown = question.options.slice(0, 5);
            let chips = shown.map(function (item, index) {
                const label = item.description.trim() || ('Option ' + (index + 1));
                return '<span class="dc-criteria-chip" title="' + esc(label) + '">' +
                    '<span style="color:' + OPTION_COLORS[index % OPTION_COLORS.length] + '">●</span> ' +
                    esc(label) + '</span>';
            }).join('');
            if (question.options.length > shown.length) {
                chips += '<span class="dc-criteria-chip">+' + (question.options.length - shown.length) + ' more</span>';
            }
            return '<div class="dc-criteria">' + chips + '</div>';
        }

        if (question.type === 'score') {
            const levels = question.levels.length;
            if (!levels) return '';
            const activeLevel = answer && isFinite(Number(answer.score)) ? Math.round(Number(answer.score)) : levels - 1;
            let dots = '';
            for (let index = 0; index < levels; index += 1) {
                dots += '<span class="dc-scale-dot' + (index <= activeLevel ? ' is-on' : '') + '"></span>';
            }
            const first = question.levels[0] || 'Lowest';
            const last = question.levels[levels - 1] || 'Highest';
            return '<div class="dc-criteria-scale">' + dots +
                '<span class="dc-scale-label" title="' + esc(first + ' → ' + last) + '">' +
                esc(first) + ' → ' + esc(last) + '</span></div>';
        }

        return '';
    }

    function answerFor(question) {
        if (!state.results || !state.results.answers) return null;
        return state.results.answers[question.id] || null;
    }

    function renderNodeResult(question, answer, index, animate) {
        if (!answer) return '';
        const delay = Math.max(0, index * 70);
        const resultClass = animate ? 'dc-node-result' : 'dc-node-result is-static';
        const resultOpen = '<div class="' + resultClass + '" style="--delay:' + delay + 'ms">';

        if (question.type === 'noul') {
            const probability = clamp(Number(answer.noul) || 0, 0, 1);
            const isYes = probability > 0.5;
            const pickedLabel = isYes ? 'Yes' : 'No';
            const oppositeLabel = isYes ? 'No' : 'Yes';
            const pickedPct = isYes ? pct(probability) : pct(1 - probability);
            const oppositePct = isYes ? pct(1 - probability) : pct(probability);
            const labelClass = isYes ? 'yes-highlight' : 'no-highlight';
            const meterPct = isYes ? probability * 100 : (1 - probability) * 100;
            return resultOpen +
                '<div class="dc-result-top dc-result-top--noul">' +
                    '<span class="dc-result-label ' + labelClass + '">' + pickedLabel + '</span>' +
                    '<span class="dc-result-value is-noul">' + pickedPct + '</span>' +
                '</div>' +
                '<div class="dc-meter" style="--meter-color:#c93b53">' +
                    '<span style="--w:' + meterPct.toFixed(1) + '%;--delay:' + delay + 'ms"></span>' +
                '</div>' +
                '<div class="dc-result-foot dc-result-foot--noul"><span class="dc-result-opposite">' + oppositeLabel + ' ' + oppositePct + '</span></div>' +
            '</div>';
        }

        if (question.type === 'choice') {
            const probabilities = normalizeProbabilityObject(answer.probabilities);
            const entries = question.options.map(function (item) {
                return {
                    key: item.key,
                    label: item.description || item.key,
                    value: Number(probabilities[item.key]) || 0
                };
            });
            const chosen = String(answer.choice || '');
            const chosenEntry = entries.find(function (item) { return item.key === chosen; }) || entries[0] || { key: '—', label: '—', value: 0 };
            const stack = entries.map(function (entry, entryIndex) {
                return '<span style="--w:' + (entry.value * 100).toFixed(2) + '%;--c:' +
                    OPTION_COLORS[entryIndex % OPTION_COLORS.length] + '"></span>';
            }).join('');
            const rows = entries.slice(0, 4).map(function (entry, entryIndex) {
                return '<div class="dc-prob-row"><span class="dc-prob-name">' +
                    '<i style="display:inline-block;width:5px;height:5px;border-radius:50%;margin-right:4px;background:' +
                    OPTION_COLORS[entryIndex % OPTION_COLORS.length] + '"></i>' +
                    esc(entry.label) + '</span><span class="dc-prob-val">' + pct(entry.value, 1) + '</span></div>';
            }).join('');
            return resultOpen +
                '<div class="dc-result-top">' +
                    '<span class="dc-result-label">' + esc(chosenEntry.label) + '</span>' +
                    '<span class="dc-result-value is-choice">' + pct(chosenEntry.value, 1) + '</span>' +
                '</div>' +
                '<div class="dc-stack">' + stack + '</div>' +
                '<div class="dc-prob-list">' + rows + '</div>' +
            '</div>';
        }

        const levels = question.levels.length || 1;
        const numeric = Number(answer.score);
        const safeScore = isFinite(numeric) ? numeric : 0;
        const width = levels > 1 ? clamp(safeScore / (levels - 1), 0, 1) * 100 : 0;
        const legendIndex = Math.round(clamp(safeScore, 0, levels - 1));
        const legendValue = answer.legend && typeof answer.legend === 'object'
            ? answer.legend[String(legendIndex)]
            : answer.legend;
        const legend = legendValue || question.levels[legendIndex] || '';
        let marks = '';
        for (let index = 0; index < levels; index += 1) {
            marks += '<span class="dc-score-mark"></span>';
        }
        return resultOpen +
            '<div class="dc-result-top">' +
                '<span class="dc-result-label" title="' + esc(legend) + '">' + esc(legend || 'Expected level') + '</span>' +
                '<span class="dc-result-value is-score">' + (isFinite(numeric) ? round(numeric, 2) : '—') + '</span>' +
            '</div>' +
            '<div class="dc-score-scale">' +
                '<div class="dc-score-track"></div>' +
                '<div class="dc-score-fill" style="--w:' + width.toFixed(1) + '%"></div>' +
                '<div class="dc-score-marks">' + marks + '</div>' +
            '</div>' +
            '<div class="dc-result-foot"><span>level 0 – ' + (levels - 1) + '</span></div>' +
        '</div>';
    }

    function normalizeProbabilityObject(probabilities) {
        const result = Object.create(null);
        if (Array.isArray(probabilities)) {
            probabilities.forEach(function (value, index) {
                result[String(index)] = Number(value) || 0;
            });
            return result;
        }
        if (probabilities && typeof probabilities === 'object') {
            Object.keys(probabilities).forEach(function (key) {
                result[key] = Number(probabilities[key]) || 0;
            });
        }
        return result;
    }

    function renderInspector() {
        const pane = $('#inspectorPane');
        const panel = $('#inspectorPanel');
        if (!pane) return;
        const titleEl = $('#inspectorTitle');
        if (state.selectedId === null) {
            if (panel) panel.hidden = true;
            pane.innerHTML = '';
            if (titleEl) titleEl.textContent = 'Properties';
            return;
        }
        if (panel) panel.hidden = false;
        if (titleEl) {
            let title = 'Properties';
            if (state.selectedId === 'input') {
                title = 'Input';
            } else {
                const question = selectedQuestion();
                title = question ? (TYPE_META[question.type] || TYPE_META.noul).label : 'Input';
            }
            titleEl.textContent = title;
        }
        if (state.selectedId === 'input' || !selectedQuestion()) {
            pane.innerHTML = state.inputVisible ? renderInputInspector() : renderMissingInputInspector();
            return;
        }
        pane.innerHTML = renderQuestionInspector(selectedQuestion());
    }

    function renderMissingInputInspector() {
        return '<div class="dc-form">' +
                '<div class="dc-form-note">Add an input block to give every question something to evaluate.</div>' +
                '<button class="dc-add-row-btn" type="button" data-add-input>' + ICONS.plus + ' Add input</button>' +
            '</div>';
    }

    function renderInputInspector() {
        const mediaRows = state.media.length
            ? '<div class="dc-attach-list" style="margin-top:2px">' + state.media.map(function (item) {
                return '<div class="dc-attach-item">' +
                    '<span class="dc-attach-thumb">' +
                        (item.kind === 'image' ? ICONS.media : ICONS.file) +
                    '</span>' +
                    '<span class="dc-attach-info"><span class="dc-attach-name">' + esc(item.name) + '</span>' +
                    '<span class="dc-attach-meta">' + esc(item.kind) + ' · ' + humanBytes(item.size) + '</span></span>' +
                    '<button class="dc-attach-remove" type="button" data-remove-media="' + esc(item.id) + '" aria-label="Remove ' + esc(item.name) + '">' +
                        '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
                    '</button>' +
                '</div>';
            }).join('') + '</div>'
            : '';

        return '<div class="dc-form">' +
                '<label class="dc-field"><span class="dc-field-label">Context <small id="inspectorChars">' +
                    fmtNum(state.input.length) + ' chars</small></span>' +
                    '<textarea class="dc-textarea" data-bind="input" rows="7" placeholder="Text, transcript, ticket, or record…">' +
                    esc(state.input) + '</textarea></label>' +
                '<button class="dc-add-row-btn" type="button" data-inspector-attach>' + ICONS.plus + ' Attach media</button>' +
                mediaRows +
            '</div>';
    }

    function renderQuestionInspector(question) {
        let fields = '';

        if (question.type === 'noul') {
            fields = '<label class="dc-field"><span class="dc-field-label">True when <small>optional</small></span>' +
                    '<textarea class="dc-textarea" data-bind="true" rows="2" placeholder="Describe what makes the statement true…">' +
                    esc(question.trueDescription) + '</textarea></label>' +
                '<label class="dc-field"><span class="dc-field-label">False when <small>optional</small></span>' +
                    '<textarea class="dc-textarea" data-bind="false" rows="2" placeholder="Describe what makes the statement false…">' +
                    esc(question.falseDescription) + '</textarea></label>';
        } else if (question.type === 'choice') {
            const rows = question.options.map(function (item, index) {
                return '<div class="dc-option-row">' +
                    '<div class="dc-option-row-top">' +
                        '<span class="dc-summary-dot" style="background:' + OPTION_COLORS[index % OPTION_COLORS.length] + '"></span>' +
                        '<input class="dc-text-input" data-opt-id="' + esc(item.id) + '" data-opt-field="description" ' +
                            'value="' + esc(item.description) + '" maxlength="160" placeholder="Option ' + (index + 1) + '" aria-label="Option ' + (index + 1) + '">' +
                        '<button class="dc-mini-icon-btn is-danger" type="button" data-remove-option="' + esc(item.id) + '" ' +
                            'aria-label="Remove option" title="Remove option">' + ICONS.trash + '</button>' +
                    '</div>' +
                '</div>';
            }).join('');
            fields = '<div class="dc-criteria-head"><span>Options</span></div>' +
                '<div class="dc-option-list">' + rows + '</div>' +
                '<button class="dc-add-row-btn" type="button" data-add-option' + (question.options.length >= 8 ? ' disabled' : '') + '>' +
                    ICONS.plus + ' Add option</button>';
        } else {
            const rows = question.levels.map(function (level, index) {
                return '<div class="dc-option-row">' +
                    '<div class="dc-option-row-top">' +
                        '<span class="dc-summary-dot" style="background:' + SCORE_COLORS[index % SCORE_COLORS.length] + '"></span>' +
                        '<input class="dc-text-input" data-level-index="' + index + '" value="' + esc(level) + '" ' +
                            'maxlength="160" placeholder="Level ' + index + '" aria-label="Level ' + index + '">' +
                        '<button class="dc-mini-icon-btn is-danger" type="button" data-remove-level="' + index + '" ' +
                            'aria-label="Remove level" title="Remove level">' + ICONS.trash + '</button>' +
                    '</div>' +
                '</div>';
            }).join('');
            fields = '<div class="dc-criteria-head"><span>Rubric levels</span></div>' +
                '<div class="dc-option-list">' + rows + '</div>' +
                '<button class="dc-add-row-btn" type="button" data-add-level' + (question.levels.length >= 10 ? ' disabled' : '') + '>' +
                    ICONS.plus + ' Add level</button>';
        }

        return '<form class="dc-form" onsubmit="return false">' +
                '<label class="dc-field"><span class="dc-field-label">Question <small id="qChars">' +
                    fmtNum(question.instructions.length) + ' chars</small></span>' +
                    '<textarea class="dc-textarea" data-bind="instructions" rows="4" ' +
                    'placeholder="Ask one clear question about the context…">' + esc(question.instructions) + '</textarea></label>' +
                fields +
            '</form>';
    }

    function updateTopState() {
        const runBtn = $('#runBtn');

        if (runBtn) {
            runBtn.disabled = state.running;
            runBtn.classList.toggle('is-running', state.running);
            const runLabel = runBtn.querySelector('.dc-run-label');
            if (runLabel) runLabel.textContent = state.running ? 'Scoring…' : 'Decide';
        }

        const addInputBtn = $('[data-add="input"]');
        if (addInputBtn) {
            const disabled = !!state.inputVisible;
            addInputBtn.classList.toggle('is-disabled', disabled);
            addInputBtn.setAttribute('aria-disabled', disabled ? 'true' : 'false');
            addInputBtn.draggable = !disabled;
        }

        $$('#questionGrid .dc-node').forEach(function (node) {
            const question = state.questions.find(function (item) { return item.id === node.dataset.qid; });
            node.classList.toggle('is-running', !!(state.running && question && question.connected !== false));
        });
        const edges = $('#edges');
        if (edges) {
            edges.classList.toggle('is-running', state.running);
        }
    }

    /* ------------------------------------------------------------------ */
    /* Edges                                                               */
    /* ------------------------------------------------------------------ */

    function drawEdges() {
        const svg = $('#edges');
        const inner = $('#flowInner');
        const inputNode = $('#inputNode');
        if (!svg || !inner || !inputNode) return;

        // The SVG sits inside #flowInner, which is itself scaled by `zoom`.
        // getBoundingClientRect() returns screen pixels (already scaled), so we
        // must convert back to #flowInner's local coordinate space before drawing,
        // otherwise the edges drift off the ports whenever zoom !== 1.
        const scale = zoom || 1;
        let width = Math.max(inner.clientWidth, inner.scrollWidth);
        let height = Math.max(inner.clientHeight, inner.scrollHeight);
        const allNodes = [];
        if (state.inputVisible) allNodes.push(inputNode);
        $$('#questionGrid .dc-node').forEach(function(n){ allNodes.push(n); });
        const baseRect = inner.getBoundingClientRect();
        allNodes.forEach(function (el) {
            const r = el.getBoundingClientRect();
            width = Math.max(width, (r.right - baseRect.left) / scale + 60);
            height = Math.max(height, (r.bottom - baseRect.top) / scale + 60);
        });
        if (!width || !height) return;

        const base = inner.getBoundingClientRect();
        function box(element) {
            const rect = element.getBoundingClientRect();
            return {
                cx: (rect.left - base.left + rect.width / 2) / scale,
                top: (rect.top - base.top) / scale,
                bottom: (rect.bottom - base.top) / scale,
                left: (rect.left - base.left) / scale,
                width: rect.width / scale
            };
        }

        const hasResults = !!(state.results && !isStale());
        const active = state.running || hasResults;

        function curve(fromX, fromY, toX, toY) {
            // Square/orthogonal connector (no smoothing).
            const midY = fromY + (toY - fromY) / 2;
            return 'M ' + fromX.toFixed(1) + ' ' + fromY.toFixed(1) +
                ' L ' + fromX.toFixed(1) + ' ' + midY.toFixed(1) +
                ' L ' + toX.toFixed(1) + ' ' + midY.toFixed(1) +
                ' L ' + toX.toFixed(1) + ' ' + toY.toFixed(1);
        }

        const parts = [];
        if (state.inputVisible) {
            const input = box(inputNode);
            $$('#questionGrid .dc-node').forEach(function (nodeEl) {
                const qid = nodeEl.dataset.qid;
                const question = state.questions.find(function (q) { return q.id === qid; });
                if (!question || question.connected === false) return;
                const node = box(nodeEl);
                const d = curve(input.cx, input.bottom, node.cx, node.top);
                parts.push('<g class="dc-edge-group">' +
                    '<path class="dc-edge-hit" d="' + d + '" data-edge-qid="' + esc(qid) + '"></path>' +
                    '<path class="dc-edge' + (active ? ' is-active' : '') + '" d="' + d + '"></path>' +
                    '</g>');
                parts.push('<circle class="dc-edge-dot' + (active ? ' is-active' : '') + '" cx="' +
                    node.cx.toFixed(1) + '" cy="' + node.top.toFixed(1) + '" r="2.6"></circle>');
            });

            if (connectInfo && connectInfo.active) {
                parts.push('<path class="dc-edge is-temp" d="' +
                    curve(connectInfo.startX, connectInfo.startY, connectInfo.mouseX, connectInfo.mouseY) + '"></path>');
            }
        }

        svg.setAttribute('width', width);
        svg.setAttribute('height', height);
        svg.style.width = width + 'px';
        svg.style.height = height + 'px';
        svg.innerHTML = parts.join('');
        svg.classList.toggle('is-running', state.running);
        svg.classList.toggle('is-done', hasResults && !state.running);
        svg.classList.toggle('is-dim', active && !state.running);
    }

    /* ------------------------------------------------------------------ */
    /* Request building                                                    */
    /* ------------------------------------------------------------------ */

    function buildRequest() {
        const questions = connectedQuestions().map(function (question) {
            const base = { key: question.key, instructions: question.instructions };
            if (question.type === 'noul') {
                return Object.assign(base, {
                    type: 'noul',
                    trueLabel: question.trueDescription,
                    falseLabel: question.falseDescription
                });
            }
            if (question.type === 'choice') {
                return Object.assign(base, {
                    type: 'choice',
                    options: question.options.map(function (item) {
                        return { key: item.key, description: item.description };
                    })
                });
            }
            return Object.assign(base, {
                type: 'score',
                levels: question.levels.slice()
            });
        });
        return {
            format: DECIDE_REQ_FORMAT,
            input: {
                text: state.input,
                attachments: state.media.map(function (item) {
                    return { name: item.name, mime: item.mime, data: item.base64 };
                })
            },
            questions: questions
        };
    }

    function connectedQuestions() {
        return state.questions.filter(function (question) {
            return question.connected !== false;
        });
    }

    /* ------------------------------------------------------------------ */
    /* Running decisions                                                   */
    /* ------------------------------------------------------------------ */

    function sanitizeKey(raw) {
        return String(raw || '')
            .trim()
            .replace(/[^A-Za-z0-9_-]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 64);
    }

    function repairKeys() {
        const usedQuestions = Object.create(null);
        state.questions.forEach(function (question, index) {
            let base = sanitizeKey(question.key) || ('question_' + (index + 1));
            let key = base;
            let suffix = 2;
            while (usedQuestions[key]) {
                key = base + '_' + suffix;
                suffix += 1;
            }
            question.key = key;
            usedQuestions[key] = true;

            if (question.type === 'choice') {
                const usedOptions = Object.create(null);
                question.options.forEach(function (item, optionIndex) {
                    let optionBase = sanitizeKey(item.key) || ('option_' + (optionIndex + 1));
                    let optionKey = optionBase;
                    let optionSuffix = 2;
                    while (usedOptions[optionKey]) {
                        optionKey = optionBase + '_' + optionSuffix;
                        optionSuffix += 1;
                    }
                    item.key = optionKey;
                    usedOptions[optionKey] = true;
                });
            }
        });
        if (state.selectedId !== 'input') {
            renderInspector();
        }
        renderCanvas();
    }

    function validateFlow() {
        if (!state.input.trim() && !state.media.length) {
            return 'Add an input before running.';
        }
        const active = connectedQuestions();
        if (!active.length) {
            return 'Connect at least one question to the input first.';
        }

        // Validation errors only report via toast; they never move the
        // current selection, so running Decide leaves your place untouched.
        for (let index = 0; index < active.length; index += 1) {
            const question = active[index];
            if (!question.instructions.trim()) {
                return 'Add instructions to your question.';
            }
            if (question.type === 'choice') {
                if (question.options.length < 2) {
                    return 'Add at least two options to your choice question.';
                }
                const missing = question.options.find(function (item) {
                    return !item.description.trim();
                });
                if (missing) {
                    return 'Give every option a description.';
                }
            }
            if (question.type === 'score') {
                if (question.levels.length < 2 || question.levels.length > 10) {
                    return 'Add 2–10 rubric levels to your score question.';
                }
                if (question.levels.some(function (level) { return !String(level).trim(); })) {
                    return 'Add a description to every rubric level.';
                }
            }
        }
        return '';
    }

    async function runDecisions() {
        if (state.running) return;
        repairKeys();
        const error = validateFlow();
        if (error) {
            state.lastError = '';
            updateTopState();
            toast(error, 'error');
            return;
        }

        state.running = true;
        state.lastError = '';
        renderCanvas();
        updateTopState();

        const started = performance.now();
        try {
            const response = await requestDecisions();
            const elapsed = performance.now() - started;
            state.results = {
                answers: response.answers,
                usage: response.usage,
                latencyMs: elapsed,
                signature: signature()
            };
            state.running = false;
            state.lastError = '';
            animateResultsOnce = true;
            renderCanvas();
            updateTopState();
            saveState();
            const count = Object.keys(response.answers).length;
            toast('Scored ' + count + ' question' + (count === 1 ? '' : 's') + ' in ' +
                fmtMs(elapsed), 'success');
        } catch (runError) {
            state.running = false;
            state.lastError = runError && runError.message ? runError.message : 'Scoring failed. Please try again.';
            renderCanvas();
            updateTopState();
            saveState();
            toast(state.lastError, 'error');
        }
    }

    async function requestDecisions() {
        const body = buildRequest();
        const controller = new AbortController();
        const timeout = setTimeout(function () { controller.abort(); }, 90000);
        let response;
        try {
            response = await fetch(DECIDE_WORKER_URL + '/decide', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(body),
                signal: controller.signal
            });
        } catch (error) {
            clearTimeout(timeout);
            if (error && error.name === 'AbortError') {
                throw new Error('The request timed out after 90 seconds. Please try again.');
            }
            throw new Error('Could not reach the Decide service. Check your connection and try again.');
        }
        clearTimeout(timeout);

        const text = await response.text();
        let data = null;
        try {
            data = text ? JSON.parse(text) : null;
        } catch (error) {
            data = null;
        }

        if (!response.ok || !data || data.ok !== true) {
            const message = data && data.error && data.error.message
                ? data.error.message
                : (text || ('HTTP ' + response.status));
            throw new Error(String(message).slice(0, 240));
        }
        if (!data.results || data.format !== DECIDE_RES_FORMAT) {
            throw new Error('The Decide service returned an invalid response. Please try again.');
        }

        const answers = {};
        state.questions.forEach(function (question) {
            const raw = data.results[question.key];
            if (!raw || typeof raw !== 'object') return;
            // Map custom protocol back to the shape the canvas renderer reads.
            const confidence = Number(raw.confidence);
            const hasConfidence = typeof raw.confidence === 'number' && Number.isFinite(confidence);
            if (raw.type === 'noul' && typeof raw.probabilityTrue === 'number') {
                const answer = { noul: raw.probabilityTrue };
                if (hasConfidence) answer.confidence = confidence;
                answers[question.id] = answer;
            } else if (raw.type === 'choice' && raw.optionConfidences && typeof raw.optionConfidences === 'object') {
                const probabilities = Object.create(null);
                let bestKey = '';
                let bestValue = -Infinity;
                question.options.forEach(function (item) {
                    const value = Number(raw.optionConfidences[item.key]);
                    if (!Number.isFinite(value)) return;
                    probabilities[item.key] = value;
                    if (value > bestValue) {
                        bestValue = value;
                        bestKey = item.key;
                    }
                });
                const answer = { probabilities: probabilities, choice: bestKey };
                if (hasConfidence) answer.confidence = confidence;
                answers[question.id] = answer;
            } else if (raw.type === 'score' && typeof raw.value === 'number') {
                const answer = { score: raw.value };
                if (hasConfidence) answer.confidence = confidence;
                if (raw.legend && typeof raw.legend === 'object') answer.legend = raw.legend;
                answers[question.id] = answer;
            }
        });

        return {
            answers: answers,
            usage: data.usage || estimateUsage()
        };
    }

    function estimateUsage() {
        const textTokens = estimateTokens(state.input);
        const questionTokens = Math.max(1, Math.ceil(JSON.stringify(buildRequest().questions).length / 4));
        const byModality = { text: textTokens + questionTokens };
        state.media.forEach(function (item) {
            const tokens = item.kind === 'image' ? 258 : item.kind === 'audio' ? 400 : item.kind === 'video' ? 800 : 600;
            byModality[item.kind] = (byModality[item.kind] || 0) + tokens;
        });
        const total = Object.keys(byModality).reduce(function (sum, key) {
            return sum + byModality[key];
        }, 0);
        return {
            total_input_tokens: total,
            input_tokens_by_modality: byModality,
            total_output_tokens: 0,
            total_tokens: total
        };
    }

    /* ------------------------------------------------------------------ */
    /* Flow editing                                                        */
    /* ------------------------------------------------------------------ */

    function addQuestion(type, at, options) {
        if (type !== 'noul' && type !== 'choice' && type !== 'score') return;
        if (state.questions.length >= MAX_QUESTIONS) {
            toast('This flow can have up to ' + fmtNum(MAX_QUESTIONS) + ' questions.', 'error');
            return;
        }
        const question = makeQuestion(type);
        const pos = at && Number.isFinite(at.x) && Number.isFinite(at.y) ? at : defaultQuestionPos(state.questions.length);
        question.x = pos.x;
        question.y = pos.y;
        question.connected = options && options.connected === false ? false : true;
        state.questions.push(question);
        state.selectedId = question.id;
        renderCanvas();
        renderInspector();
        saveState();
        const title = (TYPE_META[type] || TYPE_META.noul).long;
        toast('Added ' + title.toLowerCase(), 'success');
        const input = $('#inspectorPane textarea[data-bind="instructions"]');
        if (input) input.focus();
    }

    async function deleteQuestion(id) {
        const question = state.questions.find(function (item) { return item.id === id; });
        if (!question) return;
        const ok = await showConfirmModal({
            title: 'Delete question',
            message: 'Delete this question? This cannot be undone.',
            confirmLabel: 'Delete',
            cancelLabel: 'Cancel',
            danger: true
        });
        if (!ok) return;
        state.questions = state.questions.filter(function (item) { return item.id !== id; });
        state.selectedId = 'input';
        renderCanvas();
        renderInspector();
        saveState();
        toast('Question deleted');
    }

    function addInput() {
        if (state.inputVisible) {
            revealInputNode();
        } else {
            state.inputVisible = true;
            renderAll();
            saveState();
            drawEdges();
            toast('Input added', 'success');
        }
        selectItem('input');
        const input = $('#inspectorPane [data-bind="input"]');
        if (input) input.focus();
    }

    async function deleteInput() {
        const ok = await showConfirmModal({
            title: 'Delete input',
            message: 'Delete the input block? Its text and attachments will be removed.',
            confirmLabel: 'Delete',
            cancelLabel: 'Cancel',
            danger: true
        });
        if (!ok) return;
        state.input = '';
        state.media = [];
        state.inputVisible = false;
        state.results = null;
        state.lastError = '';
        state.selectedId = state.questions.length ? state.questions[0].id : 'input';
        renderAll();
        saveState();
        drawEdges();
        resetView();
        toast('Input deleted');
    }

    function selectItem(id) {
        state.selectedId = id;
        saveState();
        renderInspector();
        renderInputNode();
        renderQuestions();
        requestAnimationFrame(drawEdges);
    }

    function removeMedia(id) {
        state.media = state.media.filter(function (item) { return item.id !== id; });
        renderCanvas();
        if (state.selectedId === 'input') renderInspector();
        saveState();
        toast('Attachment removed');
    }

    /* ------------------------------------------------------------------ */
    /* Attachments                                                         */
    /* ------------------------------------------------------------------ */

    function inferMime(name, type) {
        if (type) return type;
        const extension = String(name || '').split('.').pop().toLowerCase();
        const map = {
            png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
            gif: 'image/gif', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff',
            mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac',
            mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mpeg: 'video/mpeg',
            pdf: 'application/pdf'
        };
        return map[extension] || 'application/octet-stream';
    }

    function isSupportedMedia(mime) {
        return mime.indexOf('image/') === 0 ||
            mime.indexOf('audio/') === 0 ||
            mime.indexOf('video/') === 0 ||
            mime === 'application/pdf';
    }

    function readFileAsDataUrl(file) {
        return new Promise(function (resolve, reject) {
            const reader = new FileReader();
            reader.onload = function () { resolve(String(reader.result || '')); };
            reader.onerror = function () { reject(new Error('Could not read ' + file.name)); };
            reader.readAsDataURL(file);
        });
    }

    async function handleFiles(fileList) {
        const files = Array.prototype.slice.call(fileList || []);
        if (!files.length) return;
        let total = state.media.reduce(function (sum, item) { return sum + item.size; }, 0);

        for (let index = 0; index < files.length; index += 1) {
            const file = files[index];
            const mime = inferMime(file.name, file.type);
            if (!isSupportedMedia(mime)) {
                toast('“' + file.name + '” is not a supported file type.', 'error');
                continue;
            }
            if (file.size > MAX_FILE_BYTES) {
                toast('“' + file.name + '” is over the ' + (MAX_FILE_BYTES / 1024 / 1024) + ' MB limit.', 'error');
                continue;
            }
            if (total + file.size > MAX_TOTAL_BYTES) {
                toast('Attachments would exceed the ' + (MAX_TOTAL_BYTES / 1024 / 1024) + ' MB limit.', 'error');
                break;
            }
            try {
                const dataUrl = await readFileAsDataUrl(file);
                const comma = dataUrl.indexOf(',');
                state.media.push({
                    id: uid('media'),
                    name: file.name,
                    mime: mime,
                    kind: mediaKind(mime),
                    size: file.size,
                    base64: comma >= 0 ? dataUrl.slice(comma + 1) : ''
                });
                total += file.size;
            } catch (error) {
                toast(error.message || 'Could not read this file.', 'error');
            }
        }

        const fileInput = $('#fileInput');
        if (fileInput) fileInput.value = '';
        renderCanvas();
        if (state.selectedId === 'input') renderInspector();
        saveState();
    }

    /* ------------------------------------------------------------------ */
    /* Events                                                              */
    /* ------------------------------------------------------------------ */

    /* Canvas panning: hold Space and drag, like EmeraldStudio Flowchart. */

    const pan = { x: 0, y: 0 };
    const panState = { space: false, drag: null, moved: false };
    let zoom = 1;

    function applyPan() {
        const inner = $('#flowInner');
        const app = $('#decideApp');
        if (inner) {
            inner.style.transform = 'translate3d(' + pan.x + 'px, ' + pan.y + 'px, 0) scale(' + zoom + ')';
        }
        if (app) {
            app.style.backgroundPosition = pan.x + 'px ' + pan.y + 'px';
            app.style.backgroundSize = (22 * zoom) + 'px ' + (22 * zoom) + 'px';
        }
        // Persist camera placement (debounced inside saveState).
        saveState();
    }

    function resetPan() {
        pan.x = 0;
        pan.y = 0;
        applyPan();
    }

    function resetView() {
        zoom = 1;
        pan.x = 0;
        pan.y = 0;
        applyPan();
    }

    function setZoom(nextZoom, clientX, clientY) {
        const canvas = $('#canvas');
        const inner = $('#flowInner');
        if (!canvas || !inner) return;
        const next = Math.max(0.4, Math.min(2.5, nextZoom));
        if (Math.abs(next - zoom) < 0.001) return;
        const innerRect = inner.getBoundingClientRect();
        const baseLeft = innerRect.left - pan.x;
        const baseTop = innerRect.top - pan.y;
        const sx = clientX - baseLeft;
        const sy = clientY - baseTop;
        const worldX = (sx - pan.x) / zoom;
        const worldY = (sy - pan.y) / zoom;
        zoom = next;
        pan.x = sx - worldX * next;
        pan.y = sy - worldY * next;
        applyPan();
        toast('Zoom ' + Math.round(zoom * 100) + '%', '', 'canvas');
    }

    function revealInputNode() {
        const canvas = $('#canvas');
        const node = $('#inputNode');
        if (!canvas || !node) return;
        const view = canvas.getBoundingClientRect();
        const rect = node.getBoundingClientRect();
        const visible = rect.bottom > view.top && rect.top < view.bottom &&
            rect.right > view.left && rect.left < view.right;
        if (!visible) resetView();
    }

    function bindPan() {
        const canvas = $('#canvas');
        if (!canvas) return;

        function setSpace(held) {
            panState.space = held;
            canvas.classList.toggle('is-space', held);
            if (!held) {
                canvas.classList.remove('is-panning');
                panState.drag = null;
            }
        }

        document.addEventListener('keydown', function (event) {
            if (event.code !== 'Space') return;
            const target = event.target;
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' ||
                target.tagName === 'SELECT' || target.isContentEditable)) return;
            event.preventDefault();
            if (!panState.space) setSpace(true);
        });

        document.addEventListener('keyup', function (event) {
            if (event.code === 'Space') setSpace(false);
        });

        window.addEventListener('blur', function () { setSpace(false); });

        window.addEventListener('resize', function () {
            requestAnimationFrame(function () { drawEdges(); });
        });

        canvas.addEventListener('wheel', function (event) {
            if (!event.ctrlKey && !event.metaKey) return;
            event.preventDefault();
            const factor = event.deltaY > 0 ? 1 / 1.1 : 1.1;
            setZoom(zoom * factor, event.clientX, event.clientY);
        }, { passive: false });

        canvas.addEventListener('mousedown', function (event) {
            if (!panState.space && event.button !== 1) return;
            if (event.button !== 0 && event.button !== 1) return;
            panState.drag = {
                startX: event.clientX,
                startY: event.clientY,
                x: pan.x,
                y: pan.y,
                moved: false
            };
            canvas.classList.add('is-panning');
            event.preventDefault();
        });

        document.addEventListener('mousemove', function (event) {
            const drag = panState.drag;
            if (!drag) return;
            const dx = event.clientX - drag.startX;
            const dy = event.clientY - drag.startY;
            if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;
            pan.x = drag.x + dx;
            pan.y = drag.y + dy;
            applyPan();
        });

        document.addEventListener('mouseup', function () {
            const drag = panState.drag;
            if (!drag) return;
            if (drag.moved) panState.moved = true;
            panState.drag = null;
            canvas.classList.remove('is-panning');
        });

        document.addEventListener('keydown', function (event) {
            const tag = (event.target.tagName || '').toLowerCase();
            if (tag === 'input' || tag === 'textarea' || tag === 'select' || event.target.isContentEditable) return;
            if (event.key === 'Escape') {
                // Let the context-menu handler close an open menu without also
                // changing the current selection.
                const ctxMenu = $('#decideContextMenu');
                if (ctxMenu && ctxMenu.classList.contains('is-open')) return;
                if (connectInfo) { connectInfo = null; drawEdges(); }
                state.selectedId = state.inputVisible ? 'input' : (state.questions[0] ? state.questions[0].id : 'input');
                renderCanvas();
                renderInspector();
                return;
            }
            if ((event.key === 'Delete' || event.key === 'Backspace') && state.selectedId && state.selectedId !== 'input') {
                event.preventDefault();
                deleteQuestion(state.selectedId);
                return;
            }
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault();
                runDecisions();
            }
        });

        document.addEventListener('click', function (event) {
            if (!panState.moved) return;
            panState.moved = false;
            event.preventDefault();
            event.stopPropagation();
        }, true);

        canvas.addEventListener('click', function (event) {
            // Keep selection when clicking a node, its ports, or an edge
            if (event.target.closest('.dc-node')) return;
            if (event.target.closest('.dc-port')) return;
            if (event.target.closest('[data-edge-qid]')) return;
            if (state.selectedId === null) return;
            // Click on empty canvas → clear selection
            state.selectedId = null;
            saveState();
            renderInspector();
            renderInputNode();
            renderQuestions();
            requestAnimationFrame(drawEdges);
        }, false);
    }

    function canvasPoint(clientX, clientY) {
        const inner = $('#flowInner');
        if (!inner) return { x: 0, y: 0 };
        const rect = inner.getBoundingClientRect();
        return {
            x: (clientX - rect.left) / zoom,
            y: (clientY - rect.top) / zoom
        };
    }

    function bindNodeInteractions() {
        const canvas = $('#canvas');
        const inner = $('#flowInner');
        if (!canvas || !inner) return;

        inner.addEventListener('mousedown', function (event) {
            if (event.button !== 0) return;
            if (panState.space || panState.drag) return;
            if (event.target.closest('button, textarea, input, select, a')) return;

            const port = event.target.closest('.dc-port');
            if (port) {
                const nodeId = port.dataset.node;
                const portType = port.dataset.port;
                if (portType === 'out' && nodeId === 'input' && state.inputVisible) {
                    const pt = canvasPoint(event.clientX, event.clientY);
                    connectInfo = { active: true, startX: pt.x, startY: pt.y, mouseX: pt.x, mouseY: pt.y };
                    event.preventDefault();
                    event.stopPropagation();
                } else if (portType === 'in' && nodeId && nodeId !== 'input') {
                    // clicking an input port connects it (simple toggle/connect)
                    const q = state.questions.find(function (item) { return item.id === nodeId; });
                    if (q) { q.connected = true; renderQuestions(); drawEdges(); saveState(); }
                    event.preventDefault();
                    event.stopPropagation();
                }
                return;
            }

            const nodeEl = event.target.closest('.dc-node');
            if (!nodeEl) return;
            const qid = nodeEl.dataset.qid;
            const isInput = nodeEl.id === 'inputNode';
            if (!isInput && !qid) return;

            const pt = canvasPoint(event.clientX, event.clientY);
            const base = isInput ? state.inputPos : (state.questions.find(function (q) { return q.id === qid; }) || {});
            dragInfo = {
                kind: isInput ? 'input' : 'question',
                id: isInput ? 'input' : qid,
                offsetX: pt.x - (Number(base.x) || 0),
                offsetY: pt.y - (Number(base.y) || 0),
                startX: event.clientX,
                startY: event.clientY,
                moved: false
            };
            const nextSelected = isInput ? 'input' : qid;
            if (state.selectedId !== nextSelected) {
                state.selectedId = nextSelected;
                saveState();
                renderInspector();
                renderInputNode();
                renderQuestions();
                drawEdges();
            }
        });

        document.addEventListener('mousemove', function (event) {
            if (dragInfo) {
                if (Math.abs(event.clientX - dragInfo.startX) > 3 || Math.abs(event.clientY - dragInfo.startY) > 3) {
                    dragInfo.moved = true;
                }
                const pt = canvasPoint(event.clientX, event.clientY);
                const nx = Math.round(pt.x - dragInfo.offsetX);
                const ny = Math.round(pt.y - dragInfo.offsetY);
                if (dragInfo.kind === 'input') {
                    state.inputPos = { x: nx, y: ny };
                    renderInputNode();
                } else {
                    const q = state.questions.find(function (item) { return item.id === dragInfo.id; });
                    if (q) {
                        q.x = nx; q.y = ny;
                        const el = $$('.dc-node', inner).find(function (node) {
                            return node.dataset.qid === q.id;
                        }) || null;
                        if (el) { el.style.left = nx + 'px'; el.style.top = ny + 'px'; }
                    }
                }
                drawEdges();
                return;
            }
            if (connectInfo && connectInfo.active) {
                const pt = canvasPoint(event.clientX, event.clientY);
                connectInfo.mouseX = pt.x;
                connectInfo.mouseY = pt.y;
                const hover = document.elementFromPoint(event.clientX, event.clientY);
                $$('.dc-node.is-drop-target', inner).forEach(function (el) { el.classList.remove('is-drop-target'); });
                const hoverNode = hover ? hover.closest('.dc-node[data-qid]') : null;
                if (hoverNode) hoverNode.classList.add('is-drop-target');
                drawEdges();
            }
        });

        document.addEventListener('mouseup', function (event) {
            if (dragInfo) {
                if (dragInfo.moved) {
                    saveState();
                }
                dragInfo = null;
                return;
            }
            if (connectInfo && connectInfo.active) {
                const target = document.elementFromPoint(event.clientX, event.clientY);
                const nodeEl = target ? target.closest('.dc-node[data-qid]') : null;
                const targetId = nodeEl ? nodeEl.dataset.qid : null;
                if (targetId) {
                    const q = state.questions.find(function (item) { return item.id === targetId; });
                    if (q) {
                        q.connected = true;
                        renderQuestions();
                        saveState();
                        toast('Connected to input', 'success');
                    }
                }
                $$('.dc-node.is-drop-target', inner).forEach(function (el) { el.classList.remove('is-drop-target'); });
                connectInfo = null;
                drawEdges();
            }
        });

        canvas.addEventListener('dragover', function (event) {
            if (!event.dataTransfer) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
        });

        const edgesSvg = $('#edges');
        if (edgesSvg) {
            edgesSvg.addEventListener('click', function (event) {
                const path = event.target.closest('[data-edge-qid]');
                if (!path) return;
                const q = state.questions.find(function (item) { return item.id === path.dataset.edgeQid; });
                if (!q) return;
                q.connected = false;
                renderQuestions();
                drawEdges();
                saveState();
                toast('Disconnected from input');
            });
        }

        canvas.addEventListener('drop', function (event) {
            event.preventDefault();
            const type = event.dataTransfer ? event.dataTransfer.getData('text/plain') : '';
            if (!type) return;
            const pt = canvasPoint(event.clientX, event.clientY);
            if (type === 'input') {
                if (state.inputVisible) return;
                state.inputVisible = true;
                state.inputPos = { x: Math.round(pt.x - 260), y: Math.round(pt.y - 40) };
                renderAll();
                saveState();
                drawEdges();
                selectItem('input');
                toast('Input added', 'success');
                return;
            }
            if (type === 'noul' || type === 'choice' || type === 'score') {
                addQuestion(type, { x: Math.round(pt.x - 160), y: Math.round(pt.y - 30) }, { connected: false });
            }
        });
    }

    function bindEvents() {
        bindNodeInteractions();
        bindContextMenu();

        const runBtn = $('#runBtn');
        if (runBtn) runBtn.addEventListener('click', runDecisions);

        const clearBtn = $('#clearBtn');
        if (clearBtn) {
            clearBtn.addEventListener('click', async function () {
                const hasContent = state.input.trim() || state.media.length || state.questions.length;
                if (hasContent) {
                    const ok = await showConfirmModal({
                        title: 'Clear flow',
                        message: 'Clear this flow? Your input, questions, and results will be removed.',
                        confirmLabel: 'Clear',
                        cancelLabel: 'Cancel',
                        danger: true
                    });
                    if (!ok) return;
                }
                blankFlow();
                const input = $('#inspectorPane [data-bind="input"]');
                if (input) input.focus();
                toast('Flow cleared');
            });
        }

        const resetBtn = $('#resetBtn');
        if (resetBtn) {
            resetBtn.addEventListener('click', function () {
                if (!state.results && !state.lastError) {
                    toast('No decision results to reset');
                    return;
                }
                resetDecideData();
                toast('Decision results reset');
            });
        }

        const fileInput = $('#fileInput');
        if (fileInput) {
            fileInput.addEventListener('change', function () { handleFiles(fileInput.files); });
        }

        const library = $('.dc-left');
        if (library) {
            library.addEventListener('click', function (event) {
                const button = event.target.closest('[data-add]');
                if (!button) return;
                const type = button.dataset.add;
                if (type === 'input') {
                    if (state.inputVisible) return;
                    addInput();
                    return;
                }
                addQuestion(type);
            });

            library.addEventListener('dragstart', function (event) {
                const button = event.target.closest('[data-add]');
                if (!button || !event.dataTransfer) return;
                if (button.dataset.add === 'input' && state.inputVisible) {
                    event.preventDefault();
                    return;
                }
                event.dataTransfer.setData('text/plain', button.dataset.add || '');
                event.dataTransfer.effectAllowed = 'copy';
            });
        }

        const questionGrid = $('#questionGrid');
        if (questionGrid) {
            questionGrid.addEventListener('click', function (event) {
                const node = event.target.closest('[data-qid]');
                if (!node) return;
                selectItem(node.dataset.qid);
            });
            questionGrid.addEventListener('keydown', function (event) {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                const node = event.target.closest('[data-qid]');
                if (!node) return;
                event.preventDefault();
                selectItem(node.dataset.qid);
            });
        }

        const inputNode = $('#inputNode');
        if (inputNode) {
            inputNode.addEventListener('click', function () {
                selectItem('input');
            });
            inputNode.addEventListener('keydown', function (event) {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                selectItem('input');
            });
        }

        const inspectorPane = $('#inspectorPane');
        if (inspectorPane) {
            inspectorPane.addEventListener('input', handleInspectorInput);
            inspectorPane.addEventListener('change', handleInspectorChange);
            inspectorPane.addEventListener('click', handleInspectorClick);
        }

        document.addEventListener('keydown', function (event) {
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault();
                runDecisions();
            }
        });

        window.addEventListener('resize', function () {
            requestAnimationFrame(drawEdges);
        });

        bindPan();

        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver(function () { requestAnimationFrame(drawEdges); });
            const inner = $('#flowInner');
            if (inner) ro.observe(inner);
            if (questionGrid) ro.observe(questionGrid);
        }

        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(function () { requestAnimationFrame(drawEdges); });
        }

        window.addEventListener('pagehide', function () {
            clearTimeout(saveState._timer);
            persistMedia();
            persistStateObject(serializeState());
        });
    }

    function handleInspectorInput(event) {
        const target = event.target;
        const bind = target.dataset.bind;
        const question = selectedQuestion();

        if (bind === 'input') {
            state.input = target.value;
            const chars = $('#inspectorChars');
            if (chars) chars.textContent = fmtNum(state.input.length) + ' chars';
            renderCanvas();
            saveState();
            return;
        }

        if (!question) return;

        if (bind === 'instructions') {
            question.instructions = target.value;
            const chars = $('#qChars');
            if (chars) chars.textContent = fmtNum(question.instructions.length) + ' chars';
            renderCanvas();
            saveState();
            return;
        }
        if (bind === 'true') {
            question.trueDescription = target.value;
            renderCanvas();
            saveState();
            return;
        }
        if (bind === 'false') {
            question.falseDescription = target.value;
            renderCanvas();
            saveState();
            return;
        }

        const optionId = target.dataset.optId;
        const optionField = target.dataset.optField;
        if (optionId && optionField) {
            const item = question.options.find(function (entry) { return entry.id === optionId; });
            if (item) {
                item[optionField] = target.value;
                renderCanvas();
                saveState();
            }
            return;
        }

        if (target.dataset.levelIndex != null) {
            const index = Number(target.dataset.levelIndex);
            if (question.levels[index] != null) {
                question.levels[index] = target.value;
                renderCanvas();
                saveState();
            }
        }
    }

    function handleInspectorChange(event) {
        const target = event.target;
        const question = selectedQuestion();
        if (!question) return;

        const optionId = target.dataset.optId;
        if (optionId && target.dataset.optField === 'key') {
            const item = question.options.find(function (entry) { return entry.id === optionId; });
            if (!item) return;
            if (document.activeElement === target) return;
            let key = sanitizeKey(target.value) || 'option';
            const taken = Object.create(null);
            question.options.forEach(function (entry) {
                if (entry.id !== item.id) taken[entry.key] = true;
            });
            if (taken[key]) {
                const base = key;
                let suffix = 2;
                while (taken[key]) {
                    key = base + '_' + suffix;
                    suffix += 1;
                }
            }
            target.value = key;
            item.key = key;
            renderCanvas();
            saveState();
        }
    }

    function handleInspectorClick(event) {
        const target = event.target;
        const question = selectedQuestion();

        if (target.closest('[data-inspector-attach]')) {
            const fileInput = $('#fileInput');
            if (fileInput) fileInput.click();
            return;
        }

        const removeMediaButton = target.closest('[data-remove-media]');
        if (removeMediaButton) {
            removeMedia(removeMediaButton.dataset.removeMedia);
            return;
        }

        if (target.closest('[data-add-input]')) {
            addInput();
            return;
        }

        const removeOption = target.closest('[data-remove-option]');
        if (removeOption && question) {
            if (question.options.length <= 2) {
                toast('A choice question needs at least two options.', 'error');
                return;
            }
            question.options = question.options.filter(function (item) {
                return item.id !== removeOption.dataset.removeOption;
            });
            renderInspector();
            renderCanvas();
            saveState();
            return;
        }

        if (target.closest('[data-add-option]') && question) {
            if (question.options.length >= 8) {
                toast('Choice questions can have up to eight options.', 'error');
                return;
            }
            let index = question.options.length + 1;
            let key = 'option_' + index;
            while (question.options.some(function (item) { return item.key === key; })) {
                index += 1;
                key = 'option_' + index;
            }
            const item = option(key, '');
            question.options.push(item);
            renderInspector();
            renderCanvas();
            saveState();
            const input = $('#inspectorPane [data-opt-id="' + item.id + '"][data-opt-field="description"]');
            if (input) input.focus();
            return;
        }

        const removeLevel = target.closest('[data-remove-level]');
        if (removeLevel && question) {
            if (question.levels.length <= 2) {
                toast('A score question needs at least two levels.', 'error');
                return;
            }
            question.levels.splice(Number(removeLevel.dataset.removeLevel), 1);
            renderInspector();
            renderCanvas();
            saveState();
            return;
        }

        if (target.closest('[data-add-level]') && question) {
            if (question.levels.length >= 10) {
                toast('Score questions can have up to ten levels.', 'error');
                return;
            }
            question.levels.push('');
            renderInspector();
            renderCanvas();
            saveState();
            const inputs = $$('#inspectorPane [data-level-index]');
            const last = inputs[inputs.length - 1];
            if (last) last.focus();
        }
    }

    /* ------------------------------------------------------------------ */
    /* Context menu                                                        */
    /* ------------------------------------------------------------------ */

    function bindContextMenu() {
        const menu = $('#decideContextMenu');
        const canvas = $('#canvas');
        if (!menu || !canvas) return;

        const LINK_ICON = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 17H7a5 5 0 0 1 0-10h2"/><path d="M15 7h2a5 5 0 0 1 0 10h-2"/><path d="M8 12h8"/></svg>';
        const CANVAS_ICON = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>';

        function hideMenu() {
            menu.style.display = 'none';
            menu.classList.remove('is-open');
            menu.setAttribute('aria-hidden', 'true');
            menu.innerHTML = '';
        }

        function placeMenu(x, y) {
            menu.style.display = 'block';
            menu.classList.add('is-open');
            menu.setAttribute('aria-hidden', 'false');
            const rect = menu.getBoundingClientRect();
            const vw = document.documentElement.clientWidth;
            const vh = document.documentElement.clientHeight;
            let left = x;
            let top = y;
            if (left + rect.width > vw - 8) left = vw - rect.width - 8;
            if (top + rect.height > vh - 8) top = vh - rect.height - 8;
            if (left < 8) left = 8;
            if (top < 8) top = 8;
            menu.style.left = left + 'px';
            menu.style.top = top + 'px';
        }

        function fill(html, actions) {
            menu.innerHTML = html;
            $$('[data-ctx]', menu).forEach(function (item) {
                item.addEventListener('click', function (event) {
                    event.preventDefault();
                    event.stopPropagation();
                    const action = actions[item.dataset.ctx];
                    hideMenu();
                    if (action) action();
                });
            });
        }

        function showQuestionMenu(x, y, id) {
            const question = state.questions.find(function (q) { return q.id === id; });
            if (!question) return;
            selectItem(id);
            const meta = TYPE_META[question.type] || TYPE_META.noul;
            let html = '<div class="dc-ctx-title">' + (ICONS[question.type] || ICONS.noul) + ' ' + esc(meta.label.toUpperCase()) + ' QUESTION</div>';
            html += question.connected === false
                ? '<a data-ctx="connect">Connect to input</a>'
                : '<a data-ctx="disconnect">Disconnect from input</a>';
            html += '<a class="dc-ctx-danger" data-ctx="delete">Delete question</a>';
            fill(html, {
                connect: function () {
                    question.connected = true;
                    renderQuestions();
                    saveState();
                    drawEdges();
                    toast('Connected to input', 'success');
                },
                disconnect: function () {
                    question.connected = false;
                    renderQuestions();
                    saveState();
                    drawEdges();
                    toast('Disconnected from input');
                },
                delete: function () { deleteQuestion(id); }
            });
            placeMenu(x, y);
        }

        function showInputMenu(x, y) {
            selectItem('input');
            const connectedCount = state.questions.filter(function (q) { return q.connected !== false; }).length;
            let html = '<div class="dc-ctx-title">' + ICONS.file + ' SHARED INPUT</div>';
            if (connectedCount) {
                html += '<a data-ctx="disconnect-all">Disconnect all questions</a>';
            }
            html += '<a class="dc-ctx-danger" data-ctx="delete">Delete input</a>';
            fill(html, {
                'disconnect-all': function () {
                    state.questions.forEach(function (q) { q.connected = false; });
                    renderQuestions();
                    saveState();
                    drawEdges();
                    toast('All questions disconnected');
                },
                delete: function () { deleteInput(); }
            });
            placeMenu(x, y);
        }

        function showEdgeMenu(x, y, id) {
            const question = state.questions.find(function (q) { return q.id === id; });
            if (!question) return;
            const html = '<div class="dc-ctx-title">' + LINK_ICON + ' CONNECTION</div>' +
                '<a class="dc-ctx-danger" data-ctx="disconnect">Disconnect</a>';
            fill(html, {
                disconnect: function () {
                    question.connected = false;
                    renderQuestions();
                    saveState();
                    drawEdges();
                    toast('Connection removed');
                }
            });
            placeMenu(x, y);
        }

        function showCanvasMenu(x, y) {
            const pt = canvasPoint(x, y);
            const at = { x: Math.round(pt.x - 160), y: Math.round(pt.y - 20) };
            let html = '<div class="dc-ctx-title">' + CANVAS_ICON + ' CANVAS</div>';
            html += '<a data-ctx="add-noul">Add Yes / No Here</a>';
            html += '<a data-ctx="add-choice">Add Choice Here</a>';
            html += '<a data-ctx="add-score">Add Score Here</a>';
            if (!state.inputVisible) {
                html += '<a data-ctx="add-input">Add Input Here</a>';
            }
            if (state.questions.length || state.inputVisible) {
                html += '<a class="dc-ctx-danger" data-ctx="clear">Clear Flow</a>';
            }
            fill(html, {
                'add-noul': function () { addQuestion('noul', at); },
                'add-choice': function () { addQuestion('choice', at); },
                'add-score': function () { addQuestion('score', at); },
                'add-input': function () {
                    state.inputPos = { x: Math.max(0, at.x), y: Math.max(0, at.y) };
                    addInput();
                },
                clear: async function () {
                    const hasContent = state.input.trim() || state.media.length || state.questions.length;
                    if (hasContent) {
                        const ok = await showConfirmModal({
                            title: 'Clear flow',
                            message: 'Clear this flow? Your input, questions, and results will be removed.',
                            confirmLabel: 'Clear',
                            cancelLabel: 'Cancel',
                            danger: true
                        });
                        if (!ok) return;
                    }
                    blankFlow();
                    toast('Flow cleared');
                }
            });
            placeMenu(x, y);
        }

        document.addEventListener('contextmenu', function (event) {
            const target = event.target;
            if (!target || !target.closest) return;
            // Let the browser handle editable fields and its own menu.
            if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
            if (target.closest('#decideContextMenu')) return;
            // Everything inside the editor is fair game, including the floating panels.
            if (!target.closest('#decideApp')) return;

            event.preventDefault();
            event.stopPropagation();

            const nodeEl = target.closest('.dc-node[data-qid]');
            const inputEl = target.closest('#inputNode');
            const edgeEl = target.closest('[data-edge-qid]');
            if (nodeEl) { showQuestionMenu(event.clientX, event.clientY, nodeEl.dataset.qid); return; }
            if (inputEl) { showInputMenu(event.clientX, event.clientY); return; }
            if (edgeEl) { showEdgeMenu(event.clientX, event.clientY, edgeEl.dataset.edgeQid); return; }
            showCanvasMenu(event.clientX, event.clientY);
        }, true);

        document.addEventListener('pointerdown', function (event) {
            if (menu.style.display !== 'block') return;
            if (event.target.closest && event.target.closest('#decideContextMenu')) return;
            hideMenu();
        }, true);

        document.addEventListener('click', function (event) {
            if (menu.style.display !== 'block') return;
            if (event.target.closest && event.target.closest('#decideContextMenu')) return;
            hideMenu();
        });

        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && menu.classList.contains('is-open')) {
                // Stop other Escape handlers (selection reset) from also firing.
                event.stopImmediatePropagation();
                hideMenu();
            }
        });

        window.addEventListener('resize', hideMenu);
        window.addEventListener('blur', hideMenu);
        document.addEventListener('scroll', hideMenu, true);
        canvas.addEventListener('wheel', hideMenu, { passive: true });
    }

    /* ------------------------------------------------------------------ */
    /* Init                                                                */
    /* ------------------------------------------------------------------ */

    let _decideRemotePending = false;
    let _decideRefreshQueued = false;

    async function reloadDecideFromStorage() {
        await loadState();
        state.media = [];
        await restoreMedia();
        renderAll();
        if (state.selectedId === 'input') renderInspector();
        drawEdges();
    }

    function queueDecideRefresh() {
        if (_decideRefreshQueued) return;
        _decideRefreshQueued = true;
        setTimeout(async function () {
            _decideRefreshQueued = false;
            if (dragInfo || connectInfo) { queueDecideRefresh(); return; }
            if (!_decideRemotePending) return;
            _decideRemotePending = false;
            try { await reloadDecideFromStorage(); } catch (_) {}
        }, 300);
    }

    function isMobileDecideDevice() {
        try {
            if (window.__DC_MOBILE__) return true;
            var ua = navigator.userAgent || navigator.vendor || '';
            if (/android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini|mobile/i.test(ua)) return true;
            if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return true;
            if (window.innerWidth <= 768) return true;
        } catch (e) {}
        return false;
    }

    function init() {
        if (isMobileDecideDevice()) return;
        function start() {
            bindEvents();
            applyPan();
            if (window.EmeraldIDBStorage && window.EmeraldIDBStorage.subscribe) {
                window.EmeraldIDBStorage.subscribe(function (change) {
                    if (!change || change.type !== 'import') return;
                    if (change.key !== STORAGE_STATE && !(typeof change.key === 'string' && change.key.startsWith(MEDIA_CONTENT_PREFIX))) return;
                    _decideRemotePending = true;
                    queueDecideRefresh();
                });
            }
            Promise.resolve()
                .then(function () { return restoreMedia(); })
                .catch(function () {})
                .then(function () {
                    renderAll();
                    const app = $('#decideApp');
                    if (app) app.classList.add('is-ready');
                    requestAnimationFrame(function () {
                        drawEdges();
                        setTimeout(drawEdges, 120);
                    });
                });
        }
        Promise.resolve(loadState()).then(start, start);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
