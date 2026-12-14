(function () {
    'use strict';

    const TAB = Array.from(crypto.getRandomValues(new Uint32Array(2)), function (n) { return n.toString(36); }).join('');

    const APPS = {
        notes: {
            name: 'EmeraldNotes', file: '/notes', label: 'Note', urlLabel: 'Notes',
            color: '#a21caf',
            soft: 'rgba(162,28,175,0.10)',
            border: 'rgba(162,28,175,0.32)',
            fill: 'rgba(162,28,175,0.26)',
            empty: '/assets/images/nonotes.webp',
            emptyAction: '/notes',
            emptyCta: 'Create a note'
        },
        docs: {
            name: 'EmeraldDocs', file: '/docs', label: 'Document', urlLabel: 'Documents',
            color: '#0891b2',
            soft: 'rgba(8,145,178,0.10)',
            border: 'rgba(8,145,178,0.32)',
            fill: 'rgba(8,145,178,0.26)',
            empty: '/assets/images/nodocs.webp',
            emptyAction: '/docs',
            emptyCta: 'Create a document'
        },
        slides: {
            name: 'EmeraldSlides', file: '/slides', label: 'Presentation', urlLabel: 'Presentations',
            color: '#f97316',
            soft: 'rgba(249,115,22,0.10)',
            border: 'rgba(249,115,22,0.32)',
            fill: 'rgba(249,115,22,0.26)',
            empty: '/assets/images/noslides.webp',
            emptyAction: '/slides',
            emptyCta: 'Create a presentation'
        },
        sheets: {
            name: 'EmeraldSheets', file: '/sheets', label: 'Spreadsheet', urlLabel: 'Spreadsheets',
            color: '#217346',
            soft: 'rgba(33,115,70,0.10)',
            border: 'rgba(33,115,70,0.32)',
            fill: 'rgba(33,115,70,0.26)',
            empty: '/assets/images/nosheets.webp',
            emptyAction: '/sheets',
            emptyCta: 'Create a spreadsheet'
        }
    };

    const KEY_TO_TYPE = {
        'emeraldcore.storage.suite.notes': 'notes',
        'emeraldcore.storage.suite.docs': 'docs',
        'emeraldcore.storage.suite.slides': 'slides'
    };

    const SVG = {
        note: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5Z"/><path d="M15 3v4a2 2 0 0 0 2 2h4"/><path d="M9 13h6"/><path d="M9 17h6"/></svg>',
        doc: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M9 13h6"/><path d="M9 17h6"/></svg>',
        slide: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8"/><path d="M12 16v4"/></svg>',
        sheet: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/><path d="M15 3v18"/></svg>',
        open: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
        ctrl: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>',
        link: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
        pen: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
        trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>',
        check: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>'
    };

    const state = {
        files: [],
        filter: 'all',
        filters: new Set(),
        search: '',
        sort: 'recent',
        syncing: false,
        currentFile: null
    };

    let syncChannel = null;
    let slidePreviewRefreshTimer = null;
    let driveTrashCache = null;
    let driveTrashCacheAt = 0;
    let driveTrashPending = null;
    let previewLoadToken = 0;
    let refreshQueued = false;
    if (typeof BroadcastChannel !== 'undefined') {
        syncChannel = new BroadcastChannel('emeraldsuite-sync');
    }

    function $(id) { return document.getElementById(id); }

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function storage() { return window.EmeraldIDBStorage || null; }

    async function driveTrashMap() {
        if (driveTrashCache && Date.now() - driveTrashCacheAt < 5000) return driveTrashCache;
        driveTrashCache = null;
        if (driveTrashPending) return driveTrashPending;
        const s = storage();
        driveTrashPending = (async () => {
            const value = s && s.getJSON ? await s.getJSON('emerald.drive.trash') : {};
            const map = value && typeof value === 'object' && !Array.isArray(value)
                ? Object.assign(Object.create(null), value)
                : Object.create(null);
            // Read the per-file flags once per refresh, in parallel. A restore
            // flag takes precedence over a stale entry in the legacy trash map.
            if (s && typeof s.listKeys === 'function' && typeof s.getJSON === 'function') {
                try {
                    const prefix = 'emerald.drive.flags.';
                    const keys = (await s.listKeys()).filter(k => typeof k === 'string' && k.indexOf(prefix) === 0);
                    const flagsList = await Promise.all(keys.map(key => s.getJSON(key, undefined, { noFetch: true }).catch(() => null)));
                    keys.forEach((key, index) => {
                        const flags = flagsList[index];
                        if (!flags || typeof flags !== 'object' || Array.isArray(flags) || !Object.prototype.hasOwnProperty.call(flags, 'trashed')) return;
                        const itemKey = key.slice(prefix.length);
                        if (flags.trashed) map[itemKey] = Number(flags.trashedAt) || Date.now();
                        else delete map[itemKey];
                    });
                } catch (e) {}
            }
            return map;
        })();
        try {
            driveTrashCache = await driveTrashPending;
            driveTrashCacheAt = Date.now();
            return driveTrashCache;
        } finally {
            driveTrashPending = null;
        }
    }

    function invalidateDriveTrashCache() {
        driveTrashCache = null;
        driveTrashCacheAt = 0;
    }

    function toTs(v) {
        if (!v) return 0;
        const t = typeof v === 'string' ? Date.parse(v) : Number(v);
        return Number.isFinite(t) ? t : 0;
    }

    function plainHtml(html) {
        if (!html) return '';
        const ta = document.createElement('textarea');
        ta.textContent = String(html);
        return ta.value.replace(/\s+/g, ' ').trim();
    }

    function countWords(html) {
        const t = plainHtml(html);
        if (!t) return 0;
        return t.split(/\s+/).filter(Boolean).length;
    }

    function timeAgo(ts) {
        if (!ts) return 'never edited';
        const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
        if (s < 10) return 'just now';
        if (s < 60) return s + 's ago';
        const m = Math.floor(s / 60);
        if (m < 60) return m + 'm ago';
        const h = Math.floor(m / 60);
        if (h < 24) return h + 'h ago';
        const d = Math.floor(h / 24);
        if (d === 1) return 'yesterday';
        if (d < 30) return d + 'd ago';
        return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    }

    function toast(message) {
        const toastEl = $('custom-toast');
        if (!toastEl) return;
        toastEl.innerHTML = message;
        toastEl.classList.add('show');
        clearTimeout(toastEl._t);
        toastEl._t = setTimeout(() => toastEl.classList.remove('show'), 4000);
    }

    function appIcon(type) { return SVG[type] || SVG[String(type || '').replace(/s$/, '')] || SVG.doc; }

    async function loadNotes() {
        const s = storage();
        let raw = null;
        if (s) raw = await s.getJSON('emeraldcore.storage.suite.notes');
        const trash = await driveTrashMap();
        const arr = Array.isArray(raw) ? raw : [];
        return arr
            .filter(n => n && n.id && !n._isCollabNote && !trash['notes:' + n.id])
            .map(n => {
                const content = n.content || n.previewText || '';
                return {
                type: 'notes',
                id: String(n.id),
                title: (n.title || '').trim() || 'Untitled note',
                updatedAt: toTs(n.modifiedAt || n.createdAt || n.updatedAt),
                detail: ((Number(n.wordCount) || (content ? countWords(content) : 0))) + ' words',
                previewText: plainSuiteText(content).slice(0, 420)
                };
            });
    }

    async function loadDocs() {
        const s = storage();
        let raw = null;
        if (s) raw = await s.getJSON('emeraldcore.storage.suite.docs');
        const trash = await driveTrashMap();
        const arr = Array.isArray(raw) ? raw : [];
        return arr
            .filter(m => m && m.id && !trash['docs:' + m.id])
            .map(m => {
                return {
                type: 'docs',
                id: String(m.id),
                title: (m.title || '').trim() || 'Untitled document',
                updatedAt: toTs(m.updatedAt),
                detail: (m.wordCount || 0) + ' words'
                };
            });
    }

    async function loadSlides() {
        const s = storage();
        let raw = null;
        if (s) raw = await s.getJSON('emeraldcore.storage.suite.slides');
        const trash = await driveTrashMap();
        const arr = Array.isArray(raw) ? raw : [];
        return arr
            .filter(m => m && m.id && !trash['slides:' + m.id])
            .map(m => {
                return {
                    type: 'slides',
                    id: String(m.id),
                    title: (m.title || '').trim() || 'Untitled presentation',
                    updatedAt: toTs(m.updatedAt),
                    detail: (Number(m.slideCount) || 0) + ((Number(m.slideCount) || 0) === 1 ? ' slide' : ' slides')
                };
            });
    }

    function sheetMini(data) {
        const sheets = (data && data.sheets) || [];
        const hasData = s => Object.values((s && s.cells) || {}).some(c => c && (c.v != null || c.f || c.s));
        const sh = sheets.find(s => s.id === data.activeSheetId && hasData(s)) || sheets.find(hasData) || sheets.find(s => s.id === data.activeSheetId) || sheets[0] || {};
        const cells = sh.cells || {};
        let any = false;
        for (const k in cells) { any = true; break; }
        const out = [];
        for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) {
            const cell = cells[r + ',' + c];
            const filled = !!(cell && (cell.v != null || cell.f));
            out.push({ hdr: any && (r === 0 || c === 0) && filled, filled });
        }
        return out;
    }

    function sheetContentMini(data) {
        const sheets = (data && data.sheets) || [];
        const visible = sheets.filter(s => !s.hidden);
        const hasData = s => Object.values((s && s.cells) || {}).some(c => c && (c.v != null || c.f || c.s));
        const sh = visible.find(s => s.id === data.activeSheetId && hasData(s)) || visible.find(hasData) || visible.find(s => s.id === data.activeSheetId) || visible[0] || sheets[0] || {};
        const cells = (sh && sh.cells) || {};
        const COLS = 8, ROWS = 10;
        const counts = Object.create(null), firstCols = Object.create(null);
        for (const k in cells) {
            const m = /^(\d+),(\d+)$/.exec(k);
            if (!m) continue;
            const r = +m[1], c = +m[2], cell = cells[k];
            if (!cell || (cell.v == null && !cell.f && !cell.s)) continue;
            counts[r] = (counts[r] || 0) + 1;
            firstCols[r] = firstCols[r] == null ? c : Math.min(firstCols[r], c);
        }
        let anchor = 0, best = 0;
        for (const r in counts) if (counts[r] > best) { anchor = +r; best = counts[r]; }
        const startRow = Math.max(0, anchor - 2), startCol = firstCols[anchor] || 0;
        const out = { cols: COLS, rows: ROWS, cells: [{ axis: '' }], startRow, startCol };
        for (let c = 0; c < COLS; c++) out.cells.push({ axis: colLabel(startCol + c) });
        for (let r = 0; r < ROWS; r++) {
            out.cells.push({ axis: String(startRow + r + 1) });
            for (let c = 0; c < COLS; c++) {
                const cell = cells[(startRow + r) + ',' + (startCol + c)] || {};
                out.cells.push({
                    value: cell.v == null ? (cell.f ? '=' + cell.f : '') : String(cell.v),
                    style: cell.s || null,
                    filled: cell.v != null || !!cell.f
                });
            }
        }
        return out;
    }

    function colLabel(n) {
        let label = '';
        for (n++; n; n = Math.floor((n - 1) / 26)) label = String.fromCharCode(65 + (n - 1) % 26) + label;
        return label;
    }

    async function loadSheets() {
        try {
            const s = storage();
            const [sheetMeta, sharedKeys, index] = s && s.listKeys && s.getJSON
                ? await Promise.all([
                    s.getSyncMeta ? s.getSyncMeta().catch(() => null) : Promise.resolve(null),
                    s.listKeys().catch(() => []),
                    s.getJSON('emerald.sheets.index').catch(() => null)
                ])
                : [null, [], null];
            const records = new Map();
            (Array.isArray(index) ? index : []).forEach(rec => {
                if (rec && rec.id) records.set(String(rec.id), {
                    type: 'sheets', id: String(rec.id),
                    title: (rec.title || '').trim() || 'Untitled spreadsheet',
                    updatedAt: toTs(rec.updatedAt),
                    detail: Number(rec.sheetCount) ? Number(rec.sheetCount) + (Number(rec.sheetCount) === 1 ? ' sheet' : ' sheets') : ''
                });
            });
            const sharedIds = sharedKeys.filter(k => typeof k === 'string' && k.indexOf('emerald.sheets.workbook.') === 0)
                .map(k => k.slice('emerald.sheets.workbook.'.length)).filter(id => !records.has(String(id)));
            // Older workbooks may not have an index entry. Read those cached
            // records without triggering a network fetch; preview hydration
            // below fetches content only for a visible recent workbook.
            if (s && s.getJSON && sharedIds.length) {
                const legacy = await Promise.all(sharedIds.map(async id => {
                    try { return [id, await s.getJSON('emerald.sheets.workbook.' + id, undefined, { noFetch: true })]; }
                    catch (_) { return [id, null]; }
                }));
                legacy.forEach(([id, d]) => {
                    if (!d) return;
                    const data = d.data || {};
                    const sheets = Array.isArray(data.sheets) ? data.sheets : [];
                    records.set(String(id), {
                        type: 'sheets', id: String(id),
                        title: (data.title || '').trim() || 'Untitled spreadsheet',
                        updatedAt: toTs(d.savedAt || data.createdAt),
                        detail: sheets.length + (sheets.length === 1 ? ' sheet' : ' sheets'),
                        _previewData: d
                    });
                });
            }
            const trash = await driveTrashMap();
            return Array.from(records.values()).filter(f => !trash['sheets:' + f.id]
                && !(sheetMeta && sheetMeta.deleted && Number(sheetMeta.deleted['emerald.sheets.workbook.' + f.id]) > 0));
        } catch (e) {
            return [];
        }
    }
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

    function setSyncing(on) {
        state.syncing = on;
    }

    async function hydrateRecentPreviews(token) {
        const s = storage();
        if (!s || !s.getJSON) return;
        const recent = state.files.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 3);
        await Promise.all(recent.map(async file => {
            try {
                if (file.type === 'notes') {
                    const data = await s.getJSON('emeraldcore.storage.suite.notes.' + file.id);
                    const content = data && data.content;
                    if (!content) return;
                    file.previewText = plainSuiteText(content).slice(0, 420);
                    file.detail = countWords(content) + ' words';
                } else if (file.type === 'docs') {
                    file.preview = await s.getJSON('emeraldcore.storage.suite.docs.' + file.id);
                } else if (file.type === 'slides') {
                    const deck = await s.getJSON('emeraldcore.storage.suite.slides.' + file.id);
                    let slide = Array.isArray(deck && deck.slides) ? deck.slides[0] : null;
                    const slideIds = deck && Array.isArray(deck.slideIds) ? deck.slideIds : [];
                    if (!slide && slideIds.length) {
                        slide = await s.getJSON('emeraldcore.storage.suite.slides.' + file.id + '.slide.' + slideIds[0]);
                    }
                    file.previewSlide = slide;
                    const count = Number(deck && deck.slideCount) || slideIds.length || (Array.isArray(deck && deck.slides) ? deck.slides.length : 0);
                    if (count) file.detail = count + (count === 1 ? ' slide' : ' slides');
                } else if (file.type === 'sheets') {
                    const doc = file._previewData || await s.getJSON('emerald.sheets.workbook.' + file.id);
                    const data = doc && doc.data;
                    if (!data) return;
                    const sheets = Array.isArray(data.sheets) ? data.sheets : [];
                    file.detail = sheets.length + (sheets.length === 1 ? ' sheet' : ' sheets');
                    file.mini = sheetMini(data);
                    file.previewMini = sheetContentMini(data);
                    delete file._previewData;
                }
            } catch (_) {}
        }));
        if (token !== previewLoadToken) return;
        renderRecent();
    }

    async function refresh(opts) {
        opts = opts || {};
        if (state.syncing) {
            refreshQueued = true;
            return;
        }
        setSyncing(true);
        let notes = [], docs = [], slides = [], sheets = [];
        try {
            [notes, docs, slides, sheets] = await Promise.all([
                loadNotes(), loadDocs(), loadSlides(), loadSheets()
            ]);
        } catch (e) {
            console.error('[EmeraldSuite] refresh failed:', e);
        }
        let files = notes.concat(docs, slides, sheets);
        files.forEach(f => { if (!f.updatedAt) f.updatedAt = 0; });
        files.sort((a, b) => (b.updatedAt - a.updatedAt));
        const recentKeys = new Set(files.slice(0, 3).map(f => f.type + ':' + f.id));
        files.forEach(f => {
            if (f.type === 'sheets' && !recentKeys.has(f.type + ':' + f.id)) delete f._previewData;
        });
        state.files = files;
        render();
        const token = ++previewLoadToken;
        hydrateRecentPreviews(token);
        setSyncing(false);
        if (refreshQueued) {
            refreshQueued = false;
            setTimeout(() => refresh({ silent: true }), 0);
        }
    }

    function postSync() {
        if (syncChannel) {
            try { syncChannel.postMessage({ type: 'changed', by: TAB, at: Date.now() }); } catch (e) {}
        }
    }

    function findIn(arr, id) {
        return arr.find(x => x && String(x.id) === id);
    }

    async function renameFile(f, title) {
        const t = (title || '').trim();
        if (!t) { toast('Name cannot be empty'); return false; }
        const s = storage();
        if (f.type === 'notes') {
            let arr = s ? (await s.getJSON('emeraldcore.storage.suite.notes')) : null;
            arr = Array.isArray(arr) ? arr : [];
            const n = findIn(arr, f.id);
            const nowIso = new Date().toISOString();
            if (n) { n.title = t; n.updatedAt = nowIso; n.modifiedAt = nowIso; }
            if (s) { s.setJSONSync('emeraldcore.storage.suite.notes', arr); }
            try {
                const nk = 'emeraldcore.storage.suite.notes.' + f.id;
                const data = s ? await s.getJSON(nk) : null;
                if (data) {
                    data.title = t;
                    data.modifiedAt = nowIso;
                    if (s) { await s.setJSON(nk, data); }
                }
            } catch (e) {}
        } else if (f.type === 'docs') {
            let arr = s ? (await s.getJSON('emeraldcore.storage.suite.docs')) : null;
            arr = Array.isArray(arr) ? arr : [];
            const m = findIn(arr, f.id);
            if (m) { m.title = t; m.updatedAt = Date.now(); }
            if (s) { await s.setJSON('emeraldcore.storage.suite.docs', arr); }
            try {
                const dk = 'emeraldcore.storage.suite.docs.' + f.id;
                const data = s ? await s.getJSON(dk) : null;
                if (data) {
                    data.title = t;
                    if (s) { await s.setJSON(dk, data); }
                }
            } catch (e) {}
        } else if (f.type === 'slides') {
            let arr = s ? (await s.getJSON('emeraldcore.storage.suite.slides')) : null;
            arr = Array.isArray(arr) ? arr : [];
            const m = findIn(arr, f.id);
            if (m) { m.title = t; m.updatedAt = Date.now(); }
            if (s) { await s.setJSON('emeraldcore.storage.suite.slides', arr); }
            try {
                const pk = 'emeraldcore.storage.suite.slides.' + f.id;
                const data = s ? await s.getJSON(pk) : null;
                if (data) {
                    data.title = t;
                    if (s) { await s.setJSON(pk, data); }
                }
            } catch (e) {}
        } else if (f.type === 'sheets') {
            try {
                let doc = null;
                if (s && s.getJSON) {
                    try { doc = await s.getJSON('emerald.sheets.workbook.' + f.id); } catch (_) {}
                }
                if (doc && doc.data) {
                    doc.data.title = t;
                    doc.savedAt = Date.now();
                    if (s && s.setJSON) { try { await s.setJSON('emerald.sheets.workbook.' + f.id, doc); } catch (_) {} }
                    try {
                        const ix = await s.getJSON('emerald.sheets.index', undefined, { noFetch: true });
                        const list = Array.isArray(ix) ? ix : [];
                        const rec = { id: String(f.id), title: t, updatedAt: Number(doc.savedAt) || Date.now() };
                        const at = list.findIndex(r => r && String(r.id) === String(f.id));
                        if (at >= 0) list[at] = rec; else list.push(rec);
                        await s.setJSON('emerald.sheets.index', list);
                    } catch (_) {}
                }
            } catch (e) { console.warn('[EmeraldSuite] rename sheets failed', e); }
            postSync();
        }
        return true;
    }

    async function setDriveTrashFlag(key, trashed) {
        const s = storage();
        if (!s || !s.setJSON) return;
        const flagKey = 'emerald.drive.flags.' + key;
        let flags = {};
        try { flags = await s.getJSON(flagKey) || {}; } catch (_) {}
        flags = Object.assign({}, flags, { trashed: !!trashed, trashedAt: trashed ? Date.now() : 0 });
        await s.setJSON(flagKey, flags);
    }

    async function deleteFile(f) {
        const s = storage();
        if (!s || !s.setJSON) return false;
        const key = f.type + ':' + f.id;
        const trash = await driveTrashMap();
        trash[key] = Date.now();
        await s.setJSON('emerald.drive.trash', trash);
        // Drive stores per-file trash state in its own last-write-wins key.
        // Without this, a Drive tab keeps showing the item as not deleted.
        await setDriveTrashFlag(key, true);
        return true;
    }

    function fileUrl(f) {
        const app = APPS[f.type];
        return app.file + '?owned=' + encodeURIComponent(f.id);
    }

    function openFile(f) {
        location.href = fileUrl(f);
    }

    function visibleFiles() {
        let files = state.files.slice();
        if (state.filters.size && state.filter !== 'all') {
            files = files.filter(f => state.filters.has(f.type));
        }
        if (state.search) {
            const q = state.search.toLowerCase();
            files = files.filter(f => f.title.toLowerCase().includes(q));
        }
        if (state.sort === 'name') files.sort((a, b) => a.title.localeCompare(b.title));
        else if (state.sort === 'nameDesc') files.sort((a, b) => b.title.localeCompare(a.title));
        else files.sort((a, b) => (b.updatedAt - a.updatedAt));
        return files;
    }

    function thumbHTML(f, contentPreview) {
        const app = APPS[f.type];
        const style = '--c:' + app.color + ';--soft:' + app.soft + ';--border:' + app.border + ';--soft2:' + app.fill;
        if (f.type === 'notes') {
            if (contentPreview && f.previewText) return notePreviewHTML(f);
            const widths = [62, 86, 72, 92, 60];
            const inner = widths.map((w, idx) =>
                idx === 0 ? '<b style="width:' + w + '%"></b>' : '<i style="width:' + w + '%"></i>'
            ).join('');
            return '<div class="mini-wrap"><div class="mini-note" style="' + style + '">' + inner + '</div></div>';
        }
        if (f.type === 'docs') {
            if (contentPreview && f.preview && f.preview.content) return docPreviewHTML(f.preview);
            return '<div class="mini-wrap"><div class="mini-doc" style="' + style + '"><b></b><i></i><i></i><i></i><i></i><i></i></div></div>';
        }
        if (f.type === 'slides') {
            if (contentPreview && f.previewSlide) return slidePreviewHTML(f.previewSlide);
            return '<div class="mini-wrap"><div class="mini-slide" style="' + style + '">' +
                '<div class="slide-bar"><i></i></div><div class="slide-body"><i></i><i></i><i></i></div></div></div>';
        }

        const mini = contentPreview ? f.previewMini : null;
        if (mini && mini.cells) {
            const cells = mini.cells.map(c => {
                if (c.axis != null) return '<div class="suite-sheet-axis">' + esc(c.axis) + '</div>';
                const s = c.style || {};
                const css = [];
                if (s.backgroundColor && /^#[\da-f]{3,8}$/i.test(s.backgroundColor)) css.push('background:' + s.backgroundColor);
                if (s.color && /^#[\da-f]{3,8}$/i.test(s.color)) css.push('color:' + s.color);
                if (s.bold) css.push('font-weight:700');
                if (s.italic) css.push('font-style:italic');
                return '<div class="suite-sheet-cell' + (c.filled ? ' filled' : '') + '" style="' + css.join(';') + '" title="' + esc(c.value) + '">' + esc(c.value) + '</div>';
            }).join('');
            return '<div class="suite-sheet-preview" style="--sheet-cols:' + (mini.cols + 1) + ';--sheet-rows:' + (mini.rows + 1) + '"><div class="suite-sheet-grid">' + cells + '</div></div>';
        }
        const cells = (f.mini || []).map(c =>
            '<div class="wb-cell' + (c.hdr ? ' hdr' : '') + (c.filled ? ' filled' : '') + '"></div>'
        ).join('');
        return '<div class="mini-wrap" style="' + style + '"><div class="wb-mini">' + cells + '</div></div>';
    }

    function decodeSuiteEntities(text) {
        const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
        // Decode numeric entities first, then named ones, and finally &amp;
        // so that "&amp;lt;" becomes "&lt;" rather than "<".
        return String(text)
            .replace(/&#x([0-9a-f]+);/gi, (match, hex) => {
                const n = parseInt(hex, 16);
                return n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match;
            })
            .replace(/&#(\d+);/g, (match, dec) => {
                const n = parseInt(dec, 10);
                return n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match;
            })
            .replace(/&(nbsp|lt|gt|quot|apos);/gi, (match, name) => named[name.toLowerCase()] || match)
            .replace(/&amp;/gi, '&');
    }

    function plainSuiteText(value) {
        // Strip tags with a small scanner instead of handing untrusted text
        // to the HTML parser. The result is plain text only; callers escape
        // it before placing it in markup.
        const source = String(value == null ? '' : value);
        let text = '';
        let index = 0;
        while (index < source.length) {
            const open = source.indexOf('<', index);
            if (open === -1) {
                text += source.slice(index);
                break;
            }
            text += source.slice(index, open);
            if (source.slice(open, open + 4) === '<!--') {
                const end = source.indexOf('-->', open + 4);
                if (end === -1) break;
                index = end + 3;
                continue;
            }
            if (!/[a-zA-Z\/!?]/.test(source.charAt(open + 1))) {
                text += '<';
                index = open + 1;
                continue;
            }
            let i = open + 1;
            let quote = '';
            while (i < source.length) {
                const ch = source[i];
                if (quote) {
                    if (ch === quote) quote = '';
                } else if (ch === '"' || ch === "'") {
                    quote = ch;
                } else if (ch === '>') {
                    break;
                }
                i++;
            }
            if (i >= source.length) break;
            index = i + 1;
        }
        return decodeSuiteEntities(text).replace(/\s+/g, ' ').trim();
    }

    function notePreviewHTML(file) {
        return '<div class="suite-note-preview"><div class="suite-note-page"><div class="suite-note-title">' + esc(file.title) + '</div><div class="suite-note-writing">' + esc(file.previewText) + '</div></div></div>';
    }

    function slidePreviewHTML(slide) {
        const bg = slide && slide.background || {};
        const background = safeSuiteBackground(bg.value, '#fff');
        let backgroundImage = '';
        if (bg.type === 'image') {
            const src = safeSuiteImageSource(bg.value);
            if (src) backgroundImage = '<img class="suite-slide-background-image" src="' + esc(src) + '" alt="">';
        }
        const elements = (slide && Array.isArray(slide.elements) ? slide.elements : [])
            .filter(el => el && typeof el === 'object')
            .slice()
            .sort((a, b) => (Number(a.z) || 0) - (Number(b.z) || 0))
            .map(slidePreviewElementHTML)
            .join('');
        return '<div class="suite-slide-preview" aria-hidden="true"><div class="suite-slide-page" style="background:' + esc(bg.type === 'image' && !backgroundImage ? '#fff' : background) + '">' + backgroundImage + elements + '</div></div>';
    }

    function slidePreviewElementHTML(el) {
        const x = boundedNumber(el.x, 0, -1920, 1920);
        const y = boundedNumber(el.y, 0, -1080, 1080);
        const w = boundedNumber(el.w, 1, 1, 1920);
        const h = boundedNumber(el.h, 1, 1, 1080);
        const rotate = boundedNumber(el.r, 0, -3600, 3600);
        const opacity = boundedNumber(el.opacity, 1, 0, 1);
        const box = 'left:' + (x / 960 * 100) + '%;top:' + (y / 540 * 100) + '%;width:' + (w / 960 * 100) + '%;height:' + (h / 540 * 100) + '%;transform:rotate(' + rotate + 'deg);opacity:' + opacity + ';';

        if (el.type === 'image') {
            const src = safeSuiteImageSource(el.src);
            return src ? '<img class="suite-slide-element suite-slide-image" style="' + box + '" src="' + esc(src) + '" alt="">' : '';
        }
        if (el.type === 'text') {
            const color = safeSuiteColor(el.color, '#1a1a1a');
            const align = ['left', 'center', 'right', 'justify'].includes(el.textAlign) ? el.textAlign : 'left';
            const font = safeSuiteFont(el.fontFamily);
            const size = boundedNumber(el.fontSize, 24, 4, 240);
            const fallbackText = esc(String(el.text || el.value || ''));
            const content = safeSlideHtml(el.html) || fallbackText;
            const textStyle = box + 'color:' + color + ';text-align:' + align + ';font-family:' + font + ';--suite-slide-font:' + (size / 9.6) + 'cqw;font-weight:' + (el.bold ? '700' : '400') + ';font-style:' + (el.italic ? 'italic' : 'normal') + ';text-decoration:' + (el.underline ? 'underline' : 'none') + ';background:' + safeSuiteColor(el.highlight, 'transparent') + ';';
            return '<div class="suite-slide-element suite-slide-text" style="' + textStyle + '">' + content + '</div>';
        }
        if (el.type === 'shape') {
            return '<div class="suite-slide-element suite-slide-shape" style="' + box + '">' + slidePreviewShapeSVG(el) + '</div>';
        }
        if (el.type === 'table') return '<div class="suite-slide-element suite-slide-table" style="' + box + '">' + slidePreviewTableHTML(el) + '</div>';
        if (el.type === 'video' || el.type === 'audio') {
            return '<div class="suite-slide-element suite-slide-media" style="' + box + '"><span></span></div>';
        }
        return '';
    }

    function slidePreviewTableHTML(el) {
        const rows = Array.isArray(el.rows) ? el.rows.slice(0, 12) : [];
        const maxCols = rows.reduce((max, row) => Math.max(max, Array.isArray(row) ? row.length : 0), 0);
        if (!rows.length || !maxCols) return '';
        const fontSize = boundedNumber(el.fontSize, 16, 4, 100);
        const color = safeSuiteColor(el.color, '#1f2937');
        const body = rows.map((row, ri) => '<tr>' + Array.from({ length: Math.min(maxCols, 10) }, (_, ci) => {
            const cell = Array.isArray(row) && row[ci] || {};
            const tag = el.headerRow && ri === 0 ? 'th' : 'td';
            const fill = safeSuiteColor(cell.fill, el.headerRow && ri === 0 ? '#f97316' : 'transparent');
            const align = ['left', 'center', 'right'].includes(cell.align) ? cell.align : 'left';
            return '<' + tag + ' style="background:' + fill + ';text-align:' + align + '">' + safeSlideHtml(cell.html || '') + '</' + tag + '>';
        }).join('') + '</tr>').join('');
        return '<table style="--suite-table-font:' + (fontSize / 9.6) + 'cqw;color:' + color + '"><tbody>' + body + '</tbody></table>';
    }

    function slidePreviewShapeSVG(el) {
        const fill = safeSvgPaint(el.fill, 'none');
        const stroke = safeSvgPaint(el.stroke, 'none');
        const strokeWidth = boundedNumber(el.strokeWidth, 1, 0, 40);
        const pad = strokeWidth / 2;
        const attrs = 'fill="' + esc(fill) + '" stroke="' + esc(stroke) + '" stroke-width="' + strokeWidth + '"';
        const shape = String(el.shape || '').toLowerCase();
        let inner = '';
        if (shape === 'custom' && typeof el.svgPath === 'string' && el.svgPath.length <= 20000 && /^[MmLlHhVvCcSsQqTtAaZz0-9,.\s+\-]+$/.test(el.svgPath)) {
            inner = '<path d="' + esc(el.svgPath) + '" ' + attrs + '/>';
        } else if (shape === 'ellipse') {
            inner = '<ellipse cx="50" cy="50" rx="' + (50 - pad) + '" ry="' + (50 - pad) + '" ' + attrs + '/>';
        } else if (shape === 'triangle') {
            inner = '<polygon points="50,' + pad + ' ' + (100 - pad) + ',' + (100 - pad) + ' ' + pad + ',' + (100 - pad) + '" ' + attrs + '/>';
        } else if (shape === 'righttriangle') {
            inner = '<polygon points="' + pad + ',' + pad + ' ' + (100 - pad) + ',' + (100 - pad) + ' ' + pad + ',' + (100 - pad) + '" ' + attrs + '/>';
        } else if (shape === 'diamond') {
            inner = '<polygon points="50,' + pad + ' ' + (100 - pad) + ',50 50,' + (100 - pad) + ' ' + pad + ',50" ' + attrs + '/>';
        } else if (shape === 'parallelogram') {
            inner = '<polygon points="25,' + pad + ' ' + (100 - pad) + ',' + pad + ' ' + (100 - pad - 25) + ',' + (100 - pad) + ' ' + pad + ',' + (100 - pad) + '" ' + attrs + '/>';
        } else if (shape === 'trapezoid') {
            inner = '<polygon points="25,' + pad + ' ' + (100 - pad - 25) + ',' + pad + ' ' + (100 - pad) + ',' + (100 - pad) + ' ' + pad + ',' + (100 - pad) + '" ' + attrs + '/>';
        } else if (shape === 'line' || shape === 'arc') {
            inner = shape === 'line'
                ? '<line x1="' + pad + '" y1="50" x2="' + (100 - pad) + '" y2="50" fill="none" stroke="' + esc(stroke === 'none' ? fill : stroke) + '" stroke-width="' + Math.max(strokeWidth, 3) + '" stroke-linecap="round"/>'
                : '<path d="M50,' + pad + ' A' + (50 - pad) + ',' + (50 - pad) + ' 0 0 1 ' + (100 - pad) + ',50" fill="none" stroke="' + esc(stroke === 'none' ? fill : stroke) + '" stroke-width="' + Math.max(strokeWidth, 2) + '" stroke-linecap="round"/>';
        } else if (shape === 'heart') {
            inner = '<path d="M50,90 C25,70 ' + pad + ',55 ' + pad + ',35 C' + pad + ',15 20,' + pad + ' 35,' + pad + ' C45,' + pad + ' 50,10 50,25 C50,10 55,' + pad + ' 65,' + pad + ' C80,' + pad + ' ' + (100 - pad) + ',15 ' + (100 - pad) + ',35 C' + (100 - pad) + ',55 75,70 50,90 Z" ' + attrs + '/>';
        } else if (shape === 'rounded' || shape === 'roundrect') {
            const radius = boundedNumber(el.cornerRadius, 16.667, 0, 50);
            inner = '<rect x="' + pad + '" y="' + pad + '" width="' + (100 - strokeWidth) + '" height="' + (100 - strokeWidth) + '" rx="' + radius + '" ry="' + radius + '" ' + attrs + '/>';
        } else {
            inner = '<rect x="' + pad + '" y="' + pad + '" width="' + (100 - strokeWidth) + '" height="' + (100 - strokeWidth) + '" ' + attrs + '/>';
        }
        return '<svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true">' + inner + '</svg>';
    }

    function safeSvgPaint(value, fallback) {
        const paint = String(value || '').trim();
        if (paint === 'none') return paint;
        if (!paint || /[;{}]|url\s*\(|expression\s*\(/i.test(paint)) return fallback;
        try { return window.CSS && CSS.supports('color', paint) ? paint : fallback; } catch (_) { return fallback; }
    }

    function safeSlideHtml(value) {
        if (!value) return '';
        try {
            const parsed = new DOMParser().parseFromString(String(value), 'text/html');
            parsed.body.querySelectorAll('script,style,iframe,frame,object,embed,applet,form,input,button,select,textarea,noscript,svg,math').forEach(node => node.remove());
            const allowed = new Set(['A', 'B', 'BR', 'DIV', 'EM', 'I', 'LI', 'OL', 'P', 'S', 'SPAN', 'STRONG', 'SUB', 'SUP', 'U', 'UL', 'IMG']);
            parsed.body.querySelectorAll('*').forEach(node => {
                if (!allowed.has(node.tagName)) {
                    node.replaceWith(...Array.from(node.childNodes));
                    return;
                }
                const imageSource = node.tagName === 'IMG' ? safeSuiteImageSource(node.getAttribute('src')) : '';
                const alt = node.tagName === 'IMG' ? node.getAttribute('alt') || '' : '';
                const style = safeSlideInlineStyle(node);
                Array.from(node.attributes).forEach(attr => node.removeAttribute(attr.name));
                if (style) node.setAttribute('style', style);
                if (node.tagName === 'IMG') {
                    if (imageSource) node.setAttribute('src', imageSource);
                    node.setAttribute('alt', alt);
                }
            });
            return parsed.body.innerHTML;
        } catch (_) { return esc(plainSuiteText(value)); }
    }

    function safeSlideInlineStyle(node) {
        const source = node.style;
        const styles = [];
        const add = (property, value) => { if (value) styles.push(property + ':' + value); };
        const color = safeSuiteColor(source.color, '');
        const backgroundColor = safeSuiteColor(source.backgroundColor, '');
        if (color) add('color', color);
        if (backgroundColor) add('background-color', backgroundColor);
        if (['left', 'center', 'right', 'justify'].includes(source.textAlign)) add('text-align', source.textAlign);
        if (/^(normal|bold|[1-9]00)$/.test(source.fontWeight)) add('font-weight', source.fontWeight);
        if (['normal', 'italic', 'oblique'].includes(source.fontStyle)) add('font-style', source.fontStyle);
        if (/^(none|underline|line-through|overline)$/.test(source.textDecoration)) add('text-decoration', source.textDecoration);
        const family = safeSuiteFont(source.fontFamily);
        if (source.fontFamily) add('font-family', family);
        const fontSize = scaledSlideFontSize(source.fontSize);
        if (fontSize) add('font-size', fontSize);
        const lineHeight = String(source.lineHeight || '').trim();
        if (/^(?:[0-9]*\.)?[0-9]+$/.test(lineHeight) && Number(lineHeight) >= 0.5 && Number(lineHeight) <= 3) add('line-height', lineHeight);
        ['display', 'flexDirection', 'justifyContent', 'alignItems', 'verticalAlign'].forEach(property => {
            const value = source[property];
            const allowed = {
                display: ['block', 'inline', 'inline-block', 'flex'],
                flexDirection: ['column', 'row'],
                justifyContent: ['flex-start', 'center', 'flex-end'],
                alignItems: ['flex-start', 'center', 'flex-end', 'stretch'],
                verticalAlign: ['baseline', 'middle', 'top', 'bottom']
            }[property];
            if (allowed.includes(value)) add(property.replace(/[A-Z]/g, m => '-' + m.toLowerCase()), value);
        });
        if (source.height === '100%') add('height', '100%');
        const margin = scaledSlideLengths(source.margin);
        if (margin) add('margin', margin);
        const paddingLeft = scaledSlideLength(source.paddingLeft);
        const textIndent = scaledSlideLength(source.textIndent);
        const letterSpacing = scaledSlideLength(source.letterSpacing);
        if (paddingLeft) add('padding-left', paddingLeft);
        if (textIndent) add('text-indent', textIndent);
        if (letterSpacing) add('letter-spacing', letterSpacing);
        return styles.join(';');
    }

    function scaledSlideFontSize(value) {
        const match = /^([\d.]+)(px|pt|cqw|em|rem|%)?$/i.exec(String(value || '').trim());
        if (!match) return '';
        const n = boundedNumber(match[1], 0, 0, 960);
        const unit = (match[2] || 'px').toLowerCase();
        if (unit === 'px') return (n / 9.6) + 'cqw';
        if (unit === 'pt') return (n * 96 / 72 / 9.6) + 'cqw';
        if (unit === 'cqw') return n + 'cqw';
        return n + unit;
    }

    function scaledSlideLength(value) {
        const match = /^(-?[\d.]+)(px|cqw|%)?$/i.exec(String(value || '').trim());
        if (!match) return '';
        const n = boundedNumber(match[1], 0, -960, 960);
        const unit = (match[2] || 'px').toLowerCase();
        if (unit === 'px') return (n / 9.6) + 'cqw';
        return n + unit;
    }

    function scaledSlideLengths(value) {
        const parts = String(value || '').trim().split(/\s+/);
        if (!parts.length || parts.length > 4) return '';
        const scaled = parts.map(scaledSlideLength);
        return scaled.every(Boolean) ? scaled.join(' ') : '';
    }

    function safeSuiteImageSource(value) {
        const src = String(value || '').trim();
        if (!src || /^\/\//.test(src)) return '';
        if (/^data:image\//i.test(src) || /^https?:\/\//i.test(src) || /^blob:/i.test(src)) return src;
        return /^[a-z][a-z\d+.-]*:/i.test(src) ? '' : src;
    }

    function safeSuiteColor(value, fallback) {
        const color = String(value || '').trim();
        if (!color || /[;{}]|url\s*\(|expression\s*\(/i.test(color)) return fallback;
        try { return window.CSS && CSS.supports('color', color) ? color : fallback; } catch (_) { return fallback; }
    }

    function safeSuiteBackground(value, fallback) {
        const background = String(value || '').trim();
        if (!background || /[;{}]|url\s*\(|var\s*\(|expression\s*\(/i.test(background)) return fallback;
        try { return window.CSS && CSS.supports('background', background) ? background : fallback; } catch (_) { return fallback; }
    }

    function safeSuiteFont(value) {
        const fonts = ['Arial', 'Arial Black', 'Aptos', 'Calibri', 'Calibri Light', 'Cambria', 'Cambria Math', 'Carlito', 'Comic Sans MS', 'Consolas', 'Courier New', 'DM Sans', 'Garamond', 'Georgia', 'Helvetica', 'Impact', 'Inter', 'Roboto', 'Segoe UI', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana'];
        const raw = String(value || '').trim();
        const family = raw.split(',')[0].trim().replace(/^['"]|['"]$/g, '');
        const font = fonts.find(name => name.toLowerCase() === family.toLowerCase());
        return font ? '"' + font + '",sans-serif' : 'Arial,sans-serif';
    }

    function boundedNumber(value, fallback, min, max) {
        const number = Number(value);
        return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
    }

    function docPreviewHTML(data) {
        let content = '';
        try {
            const parsed = new DOMParser().parseFromString(String(data.content || ''), 'text/html');
            parsed.body.querySelectorAll('script,style,iframe,frame,object,embed,form,input,button,textarea,select,link,meta').forEach(n => n.remove());
            parsed.body.querySelectorAll('*').forEach(node => {
                [...node.attributes].forEach(attr => {
                    const name = attr.name.toLowerCase(), value = String(attr.value || '').trim();
                    if (/^on/i.test(name) || name === 'contenteditable' || name === 'spellcheck' || name === 'role') node.removeAttribute(attr.name);
                    else if (/^(href|src|xlink:href)$/i.test(name) && /^\s*javascript:/i.test(value)) node.removeAttribute(attr.name);
                });
            });
            const first = parsed.body.querySelector('.page-content');
            content = first ? first.innerHTML : parsed.body.innerHTML;
        } catch (_) {}
        if (!content) return '<div class="mini-wrap"><div class="mini-doc"></div></div>';
        const size = data.pageSize || {};
        const margins = data.pageMargins || {};
        let w = Number(size.w) || 816, h = Number(size.h) || 1056;
        if (size.portrait === false) { const swap = w; w = h; h = swap; }
        const scale = Math.min(.18, 210 / w, 150 / h);
        const m = (key) => margins[key] == null ? 96 : Math.max(0, Number(margins[key]) || 0);
        const drawing = docDrawingSvg(data.drawings && data.drawings[0]);
        const docHtml = '<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/assets/styles/docs.css?v=16"><style>' +
            'html,body{width:100%;height:100%;margin:0;overflow:hidden;background:transparent}body{--paper-bg:#fff;--page-margin-top:' + m('top') + 'px;--page-margin-right:' + m('right') + 'px;--page-margin-bottom:' + m('bottom') + 'px;--page-margin-left:' + m('left') + 'px}' +
            '.pages-wrapper{position:static;display:block;width:100%;min-width:0;margin:0;transform:none!important;transition:none}.page{position:absolute!important;left:50%!important;top:50%!important;width:' + w + 'px!important;height:' + h + 'px!important;margin:0!important;transform:translate(-50%,-50%) scale(' + scale + ')!important;transform-origin:center!important;animation:none!important;box-shadow:0 1px 5px rgba(0,0,0,.12)!important}.page-content{position:relative;width:100%;height:100%;overflow:hidden;caret-color:transparent}.page-content img{max-width:100%;height:auto}.suite-doc-drawings{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:5}</style></head><body><div class="pages-wrapper"><div class="page"><div class="page-content" contenteditable="false">' + content + drawing + '</div></div></div></body></html>';
        return '<div class="suite-doc-preview"><iframe title="Document preview" aria-hidden="true" tabindex="-1" sandbox="allow-same-origin" srcdoc="' + esc(docHtml) + '"></iframe></div>';
    }

    function docDrawingSvg(strokes) {
        if (!Array.isArray(strokes) || !strokes.length) return '';
        const paths = [];
        strokes.slice(0, 1000).forEach(stroke => {
            if (!stroke || stroke.t === 'eraser' || !Array.isArray(stroke.pts) || !stroke.pts.length) return;
            const points = stroke.pts.filter(p => Array.isArray(p) && p.length > 1).map(p => [Math.max(0, Math.min(1, Number(p[0]) || 0)), Math.max(0, Math.min(1, Number(p[1]) || 0))]);
            if (!points.length) return;
            const color = /^#[\da-f]{3,8}$/i.test(stroke.c || '') ? stroke.c : '#111';
            const width = Math.max(.0005, Math.min(.1, Number(stroke.w) || .0025));
            if (points.length === 1) {
                paths.push('<circle cx="' + points[0][0] + '" cy="' + points[0][1] + '" r="' + width / 2 + '" fill="' + color + '"/>');
                return;
            }
            let d = 'M' + points[0][0] + ' ' + points[0][1];
            for (let i = 1; i < points.length; i++) d += ' L' + points[i][0] + ' ' + points[i][1];
            paths.push('<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + width + '" stroke-linecap="round" stroke-linejoin="round"' + (stroke.t === 'highlighter' ? ' opacity=".4"' : '') + '/>');
        });
        return paths.length ? '<svg class="suite-doc-drawings" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">' + paths.join('') + '</svg>' : '';
    }

    function cardHTML(f, cls) {
        const app = APPS[f.type];
        const typ = {
            notes: 'Note', docs: 'Document', slides: 'Presentation', sheets: 'Spreadsheet'
        }[f.type];
        return '<article class="' + (cls || 'file-card') + '" role="listitem" tabindex="0" data-type="' + f.type + '" data-id="' + esc(f.id) + '" style="--c:' + app.color + ';--soft:' + app.soft + ';--border:' + app.border + '">' +
            '<div class="card-thumb">' +
                '<span class="type-flare"></span>' +
                '<div class="card-actions">' +
                    '<button data-action="open" title="Open in ' + app.name + '">' + SVG.open + '</button>' +
                    '<button data-action="rename" title="Rename">' + SVG.pen + '</button>' +
                    '<button data-action="delete" title="Delete">' + SVG.trash + '</button>' +
                '</div>' +
                thumbHTML(f, cls === 'recent-card') +
            '</div>' +
            '<div class="card-body">' +
                '<div class="card-title" title="' + esc(f.title) + '">' + esc(f.title) + '</div>' +
            '<div class="card-meta">' + esc([typ, f.detail, timeAgo(f.updatedAt)].filter(Boolean).join(' · ')) + '</div>' +
            '</div>' +
        '</article>';
    }

    function rowHTML(f) {
        const app = APPS[f.type];
        const typ = {
            notes: 'Note', docs: 'Document', slides: 'Presentation', sheets: 'Spreadsheet'
        }[f.type];
        return '<article class="file-row" role="listitem" tabindex="0" data-type="' + f.type + '" data-id="' + esc(f.id) + '" style="--c:' + app.color + ';--soft:' + app.soft + ';--border:' + app.border + '">' +
            '<div class="row-thumb">' +
                '<div class="card-actions">' +
                    '<button data-action="open" title="Open in ' + app.name + '">' + SVG.open + '</button>' +
                    '<button data-action="rename" title="Rename">' + SVG.pen + '</button>' +
                    '<button data-action="delete" title="Delete">' + SVG.trash + '</button>' +
                '</div>' +
                thumbHTML(f, false) +
            '</div>' +
            '<div class="row-main">' +
                '<div class="row-title" title="' + esc(f.title) + '">' + esc(f.title) + '</div>' +
            '<div class="row-meta">' + esc([typ, f.detail].filter(Boolean).join(' · ')) + '</div>' +
            '</div>' +
            '<div class="row-time">' + esc(timeAgo(f.updatedAt)) + '</div>' +
        '</article>';
    }

    function render() {
        renderRecent();
        renderFilters();
        renderGrid();
        $('recentGrid')?.removeAttribute('aria-busy');
        $('filesGrid')?.removeAttribute('aria-busy');
    }

    function renderRecent() {
        const grid = $('recentGrid');
        const empty = $('recentEmpty');
        if (!grid) return;
        const recent = state.files.slice()
            .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
            .slice(0, 3);
        grid.innerHTML = '';
        if (empty) empty.hidden = recent.length > 0;
        recent.forEach(f => grid.appendChild(elFromHTML(cardHTML(f, 'recent-card'))));
    }

    function elFromHTML(html) {
        const t = document.createElement('template');
        t.innerHTML = html.trim();
        return t.content.firstElementChild;
    }

    function renderFilters() {
        const btns = document.querySelectorAll('.filter-btn');
        btns.forEach(b => {
            const v = b.dataset.filter;
            b.classList.toggle('active', v === 'all' ? state.filter === 'all' : state.filters.has(v));
        });
    }

    function renderGrid() {
        const grid = $('filesGrid');
        const empty = $('emptyState');
        if (!grid) return;

        const files = visibleFiles();

        if (files.length === 0) {
            grid.innerHTML = '';
            empty.hidden = false;
            const app = state.filter !== 'all' && state.filters.size === 1 ? APPS[[...state.filters][0]] : null;
            const title = $('emptyTitle');
            const text = $('emptyText');
            if (state.search) {
                title.textContent = 'No matching files';
                text.textContent = 'Nothing matched “' + esc(state.search) + '”. Try a different search.';
                const img = $('emptyStateImg');
                if (img) { img.src = '/assets/images/nofilefound.webp'; img.hidden = false; }
            } else if (app) {
                title.textContent = 'No ' + app.urlLabel.toLowerCase() + ' yet';
                text.textContent = 'Create a new ' + app.label.toLowerCase() + ' and it will appear here automatically.';
                const img = $('emptyStateImg');
                if (img) img.hidden = true;
            } else {
                title.textContent = 'No files yet';
                text.textContent = 'Create a note, document, presentation or spreadsheet and it will appear here.';
                const img = $('emptyStateImg');
                if (img) { img.src = '/assets/images/nofileyet.webp'; img.hidden = false; }
            }
            return;
        }

        empty.hidden = true;
        grid.innerHTML = '';
        const frag = document.createDocumentFragment();
        files.forEach(f => frag.appendChild(elFromHTML(rowHTML(f))));
        grid.appendChild(frag);
    }

    const fileMenu = $('fileMenu');

    function hideFileMenu() {
        if (!fileMenu) return;
        fileMenu.hidden = true;
        fileMenu.style.display = 'none';
    }

    function showFileMenu(f, x, y) {
        if (!fileMenu) return;
        const cm = $('custom-context-menu');
        if (cm) cm.style.display = 'none';
        const app = APPS[f.type];
        $('fmIcon').innerHTML = appIcon(f.type);
        $('fmTitle').textContent = f.title;
        $('fmMeta').textContent = app.name + ' · ' + timeAgo(f.updatedAt);
        fileMenu.style.left = '-9999px';
        fileMenu.style.top = '-9999px';
        fileMenu.hidden = false;
        fileMenu.style.display = 'block';
        const w = fileMenu.offsetWidth || 240;
        const h = fileMenu.offsetHeight || 240;
        const vw = document.documentElement.clientWidth;
        const vh = document.documentElement.clientHeight;
        let left = Math.min(x, vw - w - 8);
        let top = Math.min(y, vh - h - 8);
        if (left < 8) left = 8;
        if (top < 8) top = 8;
        fileMenu.style.left = left + 'px';
        fileMenu.style.top = top + 'px';
        state.currentFile = f;
    }

    let renameTarget = null;
    let deleteTarget = null;

    function openModal(id) { $(id).classList.add('show'); }
    function closeModal(id) { $(id).classList.remove('show'); }

    function openRename(f) {
        renameTarget = f;
        $('renameInput').value = f.title;
        openModal('renameOverlay');
        setTimeout(() => {
            const input = $('renameInput');
            input.focus();
            input.select();
        }, 60);
    }

    async function commitRename() {
        const f = renameTarget;
        const input = $('renameInput');
        if (!f || !input) return;
        const t = input.value;
        closeModal('renameOverlay');
        try {
            const ok = await renameFile(f, t);
            if (!ok) return;
            await refresh({ silent: true });
            toast('<span style="color:#239a4d">' + SVG.check + '</span> Renamed to “' + esc(t) + '”');
        } catch (e) {
            console.error('[EmeraldSuite] rename failed', e);
            toast('Could not rename file');
        }
        renameTarget = null;
    }

    function openDelete(f) {
        deleteTarget = f;
        $('deleteText').innerHTML = 'Move <b>' + esc(f.title) + '</b> to Drive Trash? You can restore it from Drive for 30 days.';
        openModal('deleteOverlay');
    }

    async function commitDelete() {
        const f = deleteTarget;
        if (!f) return;
        closeModal('deleteOverlay');
        try {
            await deleteFile(f);
            await refresh({ silent: true });
            toast('<span style="color:#d93025">' + SVG.trash + '</span> Moved “' + esc(f.title) + '” to Drive Trash');
        } catch (e) {
            console.error('[EmeraldSuite] delete failed', e);
            toast('Could not delete file');
        }
        deleteTarget = null;
    }

    function bindUI() {
        const grid = $('filesGrid');

        let suppressNextFileContextMenu = false;

        document.addEventListener('pointerdown', (e) => {
            const menu = $('fileMenu');
            if (!menu || menu.hidden) return;
            const pressed = e.target && e.target.nodeType === 1 ? e.target : e.target?.parentElement;
            if (pressed && menu.contains(pressed)) return;
            hideFileMenu();
            if (e.button === 2) {
                suppressNextFileContextMenu = true;
                setTimeout(() => { suppressNextFileContextMenu = false; }, 700);
            }
        }, true);

        document.addEventListener('contextmenu', (e) => {
            if (suppressNextFileContextMenu) {
                suppressNextFileContextMenu = false;
                e.preventDefault();
                e.stopPropagation();
                hideFileMenu();
            }
        }, true);

        document.addEventListener('contextmenu', (e) => {
            const card = e.target.closest('.file-card, .file-row, .recent-card');
            if (!card) { hideFileMenu(); return; }
            e.preventDefault();
            e.stopPropagation();
            hideFileMenu();
            const f = state.files.find(x => x.type === card.dataset.type && x.id === card.dataset.id);
            if (f) showFileMenu(f, e.clientX, e.clientY);
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                hideFileMenu();
                closeModal('renameOverlay');
                closeModal('deleteOverlay');
            }

            const tag = (e.target && e.target.tagName) || '';
            if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
                e.preventDefault();
                $('searchInput').focus();
            }
        });

        if (fileMenu) {
            fileMenu.addEventListener('click', (e) => {
                const item = e.target.closest('[data-fm]');
                if (!item) return;
                e.preventDefault();
                const f = state.currentFile;
                hideFileMenu();
                if (!f) return;
                const act = item.dataset.fm;
                if (act === 'open') openFile(f);
                else if (act === 'newtab') { window.open(fileUrl(f), '_blank', 'noopener'); }
                else if (act === 'copy') {
                    navigator.clipboard.writeText(new URL(fileUrl(f), location.href).href)
                        .then(() => toast('<span style="color:#239a4d">' + SVG.check + '</span> Link copied to clipboard'))
                        .catch(() => toast('Could not copy link'));
                }
                else if (act === 'rename') openRename(f);
                else if (act === 'delete') openDelete(f);
            });
        }

        const cardGrids = [$('filesGrid'), $('recentGrid')].filter(Boolean);

        cardGrids.forEach(g => {
            g.addEventListener('click', (e) => {
                const card = e.target.closest('.file-card, .file-row, .recent-card');
                if (!card) return;
                const f = state.files.find(x => x.type === card.dataset.type && x.id === card.dataset.id);
                if (!f) return;
                const btn = e.target.closest('[data-action]');
                if (btn) {
                    const a = btn.dataset.action;
                    if (a === 'open') openFile(f);
                    else if (a === 'rename') openRename(f);
                    else if (a === 'delete') openDelete(f);
                    return;
                }
                openFile(f);
            });

            g.addEventListener('keydown', (e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                const card = e.target.closest('.file-card, .file-row, .recent-card');
                if (!card) return;
                e.preventDefault();
                const f = state.files.find(x => x.type === card.dataset.type && x.id === card.dataset.id);
                if (f) openFile(f);
            });
        });

        const applySearch = (value) => {
            state.search = value.trim();

            const main = document.querySelector('.suite-main');
            if (main) main.classList.toggle('searching', !!state.search);
            renderGrid();
        };

        $('searchInput').addEventListener('input', (e) => applySearch(e.target.value));

        const searchClear = document.querySelector('.su-search-clear');
        if (searchClear) {
            searchClear.addEventListener('click', () => {
                const input = $('searchInput');
                if (!input) return;
                if (!input.value) return;
                input.value = '';
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.focus();
            });
        }

        const sortBtn = $('sortSelectBtn'), sortMenu = $('sortMenu'), sortLabel = $('sortSelectLabel');
        if (sortBtn && sortMenu) {
            const setSortOpen = (open) => {
                sortMenu.hidden = !open;
                sortBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
            };
            sortBtn.addEventListener('click', (e) => { e.stopPropagation(); setSortOpen(sortMenu.hidden); });
            document.addEventListener('click', (e) => { if (!sortMenu.hidden && !sortMenu.contains(e.target) && !sortBtn.contains(e.target)) setSortOpen(false); });
            document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sortMenu.hidden) setSortOpen(false); });
            sortMenu.querySelectorAll('.sort-dd-item').forEach(item => {
                item.addEventListener('click', () => {
                    state.sort = item.dataset.sort;
                    sortLabel.textContent = item.textContent.trim();
                    sortMenu.querySelectorAll('.sort-dd-item').forEach(x => {
                        const isActive = x === item;
                        x.classList.toggle('active', isActive);
                        x.setAttribute('aria-selected', isActive ? 'true' : 'false');
                    });
                    setSortOpen(false);
                    renderGrid();
                });
            });
        }

        const filterBar = $('filterBar');
        if (filterBar) {
            filterBar.addEventListener('click', (e) => {
                const btn = e.target.closest('.filter-btn');
                if (!btn) return;
                const v = btn.dataset.filter;
                if (v === 'all') {
                    state.filter = 'all';
                    state.filters.clear();
                } else {
                    state.filter = 'custom';
                    if (state.filters.has(v)) state.filters.delete(v);
                    else state.filters.add(v);
                    if (!state.filters.size) { state.filter = 'all'; }
                }
                renderFilters();
                renderGrid();
            });
        }

        $('renameCancel').addEventListener('click', () => { closeModal('renameOverlay'); renameTarget = null; });
        $('renameForm').addEventListener('submit', (e) => { e.preventDefault(); commitRename(); });
        $('deleteCancel').addEventListener('click', () => { closeModal('deleteOverlay'); deleteTarget = null; });
        $('deleteConfirm').addEventListener('click', commitDelete);

        ['renameOverlay', 'deleteOverlay'].forEach(id => {
            $(id).addEventListener('mousedown', (e) => {
                if (e.target === $(id)) closeModal(id);
            });
        });

        const profileBtn = $('profileBtn'), accountPop = $('accountPop');
        if (profileBtn && accountPop) {
            const hideAccount = () => {
                accountPop.hidden = true;
                profileBtn.setAttribute('aria-expanded', 'false');
            };
            profileBtn.addEventListener('click', () => {
                accountPop.hidden = !accountPop.hidden;
                profileBtn.setAttribute('aria-expanded', String(!accountPop.hidden));
            });
            document.addEventListener('mousedown', (e) => {
                if (!accountPop.hidden && !accountPop.contains(e.target) && !profileBtn.contains(e.target)) hideAccount();
            });
            document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideAccount(); });
            $('accountSignOut').addEventListener('click', async () => {
                if (window.EmeraldAuth && window.EmeraldAuth.logoutCurrentDevice) await window.EmeraldAuth.logoutCurrentDevice();
                window.location.href = '/account';
            });
        }
    }

    async function init() {
        if (window.EmeraldAuth && window.EmeraldAuth.ready) await window.EmeraldAuth.ready();
        setGreeting();
        bindUI();
        renderAccountProfile();

        window.addEventListener('focus', () => refresh({ silent: true }));
        document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh({ silent: true }); });

        const s = storage();
        if (s && s.subscribe) {
            s.subscribe((change) => {
                if (change && change.key && (KEY_TO_TYPE[change.key] || change.key === 'emerald.sheets.index' || (typeof change.key === 'string' && (change.key.indexOf('emerald.sheets.workbook.') === 0 || change.key.indexOf('emeraldcore.storage.suite.slides.') === 0)) || change.key === 'emerald.drive.trash' || (typeof change.key === 'string' && change.key.indexOf('emerald.drive.flags.') === 0))) {
                    if (change.key === 'emerald.drive.trash' || (typeof change.key === 'string' && change.key.indexOf('emerald.drive.flags.') === 0)) invalidateDriveTrashCache();
                    // List-key changes come from the apps; Drive trash/flag
                    // changes come from Drive trashing/restoring/purging.
                    // The loaders already hide trashed items, so refresh.
                    if (typeof change.key === 'string' && change.key.indexOf('emeraldcore.storage.suite.slides.') === 0) {
                        clearTimeout(slidePreviewRefreshTimer);
                        slidePreviewRefreshTimer = setTimeout(() => refresh({ silent: true }), 120);
                    } else {
                        refresh({ silent: true });
                    }
                }
            });
        }

        if (syncChannel) {
            syncChannel.onmessage = (e) => {
                if (e.data && e.data.by !== TAB) {
                    invalidateDriveTrashCache();
                    refresh({ silent: true });
                }
            };
        }

        setInterval(() => refresh({ silent: true }), 60000);

        refresh({});
    }

    function sanitizePhotoUrl(value) {
        if (!value || typeof value !== 'string') return '';
        const trimmed = value.trim();
        if (!trimmed) return '';
        if (/^data:image\/(?:png|jpe?g|gif|webp|avif|bmp);/i.test(trimmed)) return trimmed;
        try {
            const parsed = new URL(trimmed, window.location.origin);
            if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
            return parsed.href;
        } catch (_) {
            return '';
        }
    }

    async function renderAccountProfile() {
        try {
            const session = window.EmeraldAuth && window.EmeraldAuth.getSession ? await window.EmeraldAuth.getSession() : null;
            const user = session && session.user;
            const email = user && (user.email || user.username) || '';
            let profile = null;
            const store = storage();
            if (store && store.ready) await store.ready();
            if (store && store.getJSON) profile = await store.getJSON('emerald.account.profile');
            if (!profile && email) {
                try { profile = JSON.parse(localStorage.getItem('emerald.account.profile.' + email) || 'null'); } catch (_) {}
            }
            const name = profile && profile.name || user && (user.name || user.displayName) || (email ? email.split('@')[0] : 'Emerald user');
            const photo = profile && typeof profile.photo === 'string' ? sanitizePhotoUrl(profile.photo) : '';
            const initial = (name.trim()[0] || 'E').toUpperCase();
            $('profileBtn').title = name;
            $('profileInitial').textContent = initial;
            $('accountPopInitial').textContent = initial;
            $('accountPopName').textContent = name;
            $('accountPopEmail').textContent = email;
            $('accountPopEmail').title = email;
            const isGoogle = String(user && user.provider || '').toLowerCase() === 'google';
            $('accountProvider').innerHTML = isGoogle
                ? '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15Z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20 20 0 0 0 24 44Z"/><path fill="#FBBC05" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.3H5.8a20 20 0 0 0 0 17.8l6.8-5.3Z"/><path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 6 29.5 4 24 4A20 20 0 0 0 5.8 15.1l6.8 5.3C14.2 15.6 18.7 12 24 12Z"/></svg><span>Google</span>'
                : '<img src="/assets/images/favicon.webp" alt=""><span>EmeraldNetwork</span>';
            if (photo) {
                try {
                    const res = await fetch(photo, { mode: 'cors', credentials: 'omit' });
                    const blob = res.ok ? await res.blob() : null;
                    if (blob && /^image\//.test(blob.type || '')) {
                        const obj = URL.createObjectURL(blob);
                        ['profileAvatar', 'accountPopAvatar'].forEach((id) => {
                            const img = $(id);
                            if (!img) return;
                            if (img._suiteAvatarObjUrl) { try { URL.revokeObjectURL(img._suiteAvatarObjUrl); } catch (_) {} }
                            img._suiteAvatarObjUrl = obj;
                            img.src = obj;
                            img.hidden = false;
                        });
                        $('profileInitial').hidden = true;
                        $('accountPopInitial').hidden = true;
                    }
                } catch (_) {}
            }
        } catch (_) {}
    }

    let forcedDaypart = null;
    window.suiteDaypart = function (part) {
        const valid = ['morning', 'afternoon', 'evening'];
        if (part === undefined || part === null) forcedDaypart = null;
        else if (valid.indexOf(part) !== -1) forcedDaypart = part;
        else { console.warn('suiteDaypart: expected one of', valid); return; }
        applyDaypart();
        console.log('[suite] daypart =', forcedDaypart || daypartFor(new Date().getHours()), '(forced=' + !!forcedDaypart + ')');
    };

    function setGreeting() {
        applyDaypart();
    }

    function applyDaypart() {
        const part = forcedDaypart || daypartFor(new Date().getHours());
        const el = $('greeting');
        if (el) el.innerHTML = greetingFor(part) + ', welcome to <span>EmeraldSuite</span>!';
        const app = document.querySelector('.suite-app');
        if (app) app.dataset.daypart = part;
        buildSky(part);
    }

    const STAR_TINTS = [
        ['#ffffff', 5],
        ['#e8f1ff', 3],
        ['#cfe0ff', 2],
        ['#fff4e2', 2],
        ['#ffd9a8', 1]
    ];

    function hexToRgba(hex, a) {
        const n = parseInt(hex.slice(1), 16);
        return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }

    function pickStarTint() {
        const total = STAR_TINTS.reduce((n, t) => n + t[1], 0);
        let r = (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * total;
        for (const [hex, w] of STAR_TINTS) {
            r -= w;
            if (r <= 0) return hex;
        }
        return STAR_TINTS[0][0];
    }

    function starPosition() {
        const BAND = 0.7;
        if ((crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) < BAND) {
            const x = (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 100;
            const centre = 46 - x * 0.34;
            const spread = 13 + (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 11;
            const offset = 1 - (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 2;
            return { x: x, y: Math.max(-2, Math.min(58, centre - offset * spread)) };
        }
        return { x: (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 100, y: (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 58 };
    }

    function buildSky(part) {
        const sky = $('skyLayer');
        if (!sky) return;
        sky.innerHTML = '';
        if (part === 'morning') { buildGodRays(sky); return; }
        if (part !== 'evening') return;

        const frag = document.createDocumentFragment();
        for (let i = 0; i < 78; i++) {
            const star = document.createElement('i');
            star.className = 'su-star';

            const size = 1 + secureRandomInt(4);
            if (size >= 3) star.classList.add('big');

            const tint = pickStarTint();
            star.style.width = size.toFixed(1) + 'px';
            star.style.height = size.toFixed(1) + 'px';
            star.style.setProperty('--tint', tint);

            if (size >= 3) star.style.setProperty('--glow', hexToRgba(tint, .55));

            const pos = starPosition();
            star.style.left = pos.x.toFixed(2) + '%';
            star.style.top = pos.y.toFixed(2) + '%';
            star.style.setProperty('--dur', (2.4 + (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 4.2).toFixed(2) + 's');
            star.style.setProperty('--delay', ((crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 5).toFixed(2) + 's');
            frag.appendChild(star);
        }
        for (let i = 0; i < 2; i++) {
            const shoot = document.createElement('i');
            shoot.className = 'su-shooting';
            shoot.style.animationDelay = (2 + (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 7 + i * 5).toFixed(2) + 's';
            frag.appendChild(shoot);
        }
        sky.appendChild(frag);
    }

    function buildGodRays(sky) {
        const COUNT = 9;
        const holder = document.createElement('div');
        holder.className = 'su-rays';

        let angle = 4;
        for (let i = 0; i < COUNT; i++) {
            const ray = document.createElement('i');
            ray.className = 'su-ray';

            const gap = 5 + (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 9;
            angle += i === 0 ? gap : gap;
            ray.style.transform = 'rotate(' + angle.toFixed(1) + 'deg)';

            const edge = 1 - Math.abs(i / (COUNT - 1) - 0.5) * 1.5;
            ray.style.setProperty('--w', (40 + (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 64 * Math.max(.45, edge)).toFixed(0) + 'px');

            ray.style.setProperty('--blur', (12 + (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 18).toFixed(1) + 'px');
            ray.style.setProperty('--dur', (7 + (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 7).toFixed(2) + 's');
            ray.style.setProperty('--delay', ((crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 6).toFixed(2) + 's');
            holder.appendChild(ray);
        }
        sky.appendChild(holder);
    }

    function daypartFor(h) {
        if (h < 12) return 'morning';
        if (h < 18) return 'afternoon';
        return 'evening';
    }

    function greetingFor(part) {
        if (part === 'morning') return 'Good morning';
        if (part === 'afternoon') return 'Good afternoon';
        return 'Good evening';
    }

    document.addEventListener('DOMContentLoaded', init);
})();
