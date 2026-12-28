/* EmeraldNetwork Drive — account-synced files and folders */
(function () {
    'use strict';

    function $(id) { return document.getElementById(id); }

    var activeModalResolver = null;

    function stopDriveMediaPlayback() {
        var body = $('driveModalBody');
        if (!body) return;
        var fullscreenNode = document.fullscreenElement || document.webkitFullscreenElement;
        if (fullscreenNode && body.contains(fullscreenNode)) {
            try {
                if (document.exitFullscreen) document.exitFullscreen();
                else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
            } catch (_) {}
        }
        body.querySelectorAll('audio, video').forEach(function (media) {
            try { media.pause(); } catch (_) {}
            try { media.currentTime = 0; } catch (_) {}
        });
    }

    function closeDriveModal(result) {
        var modal = $('driveModal');
        if (!modal || modal.hidden) return;
        stopDriveMediaPlayback();
        modal.hidden = true;
        if (activeModalResolver) { var resolve = activeModalResolver; activeModalResolver = null; resolve(result || { confirmed: false, value: null }); }
    }

    var DRIVE_MODAL_ICONS = {
        edit: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>',
        folder: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
        link: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
        share: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>',
        trash: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
        restore: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>'
    };

    function showDriveModal(options) {
        options = options || {};
        var modal = $('driveModal');
        var dialog = modal ? modal.querySelector('.drive-modal') : null;
        var title = $('driveModalTitle');
        var icon = $('driveModalIcon');
        var body = $('driveModalBody');
        var actions = $('driveModalActions');
        if (!modal || !dialog || !title || !body || !actions) return Promise.resolve({ confirmed: false, value: null });
        if (activeModalResolver) closeDriveModal();
        modal.classList.remove('drive-modal--preview');
        dialog.classList.toggle('drive-modal--preview', !!options.preview);
        dialog.classList.toggle('drive-modal--centered', !options.preview && !options.input && !options.select);
        if (icon) {
            var iconName = options.preview ? '' : (options.danger ? 'trash' : (options.icon || 'edit'));
            icon.hidden = !iconName || !DRIVE_MODAL_ICONS[iconName];
            icon.innerHTML = DRIVE_MODAL_ICONS[iconName] || '';
            icon.classList.toggle('drive-modal-icon--danger', !!options.danger || iconName === 'trash');
        }
        title.textContent = options.title || 'Drive';
        // Non-preview dialogs always render a Cancel button, so the
        // top-right × would be a duplicate close affordance. The ×
        // only remains for previews, which have no actions row.
        var closeBtn = $('driveModalClose');
        if (closeBtn) closeBtn.hidden = !options.preview;
        body.innerHTML = '';
        if (options.message) { var message = document.createElement('p'); message.textContent = options.message; body.appendChild(message); }
        if (options.bodyHtml) {
            var sanitizedBodyHtml = DOMPurify.sanitize(String(options.bodyHtml));
            var parsedBodyHtml = new DOMParser().parseFromString(sanitizedBodyHtml, 'text/html');
            while (parsedBodyHtml.body.firstChild) body.appendChild(parsedBodyHtml.body.firstChild);
        }
        var control = null;
        if (options.input) {
            if (options.input.label) {
                var inputLabel = document.createElement('label');
                inputLabel.className = 'drive-modal-label';
                inputLabel.textContent = options.input.label;
                body.appendChild(inputLabel);
            }
            control = document.createElement('input');
            control.type = options.input.type || 'text';
            control.value = options.input.value || '';
            control.placeholder = options.input.placeholder || '';
            control.setAttribute('aria-label', options.input.label || options.title || 'Value');
            body.appendChild(control);
        } else if (options.select) {
            if (options.select.label) {
                var selectLabel = document.createElement('label');
                selectLabel.className = 'drive-modal-label';
                selectLabel.textContent = options.select.label;
                body.appendChild(selectLabel);
            }
            control = document.createElement('select');
            control.setAttribute('aria-label', options.select.label || 'Choose a folder');
            options.select.options.forEach(function (option) {
                var node = document.createElement('option'); node.value = option.value; node.textContent = option.label; control.appendChild(node);
            });
            body.appendChild(control);
        }
        actions.innerHTML = '';
        actions.hidden = !!options.preview;
        if (!options.preview) {
            var cancel = document.createElement('button');
            cancel.type = 'button'; cancel.textContent = options.cancelLabel || 'Cancel';
            cancel.addEventListener('click', function () { closeDriveModal(); });
            actions.appendChild(cancel);
            if (options.primaryLabel) {
                var primary = document.createElement('button');
                primary.type = 'button'; primary.className = 'primary' + (options.danger ? ' danger' : ''); primary.textContent = options.primaryLabel;
                primary.addEventListener('click', async function () {
                    var value = control ? control.value : null;
                    try {
                        if (options.onConfirm) await options.onConfirm(value);
                        closeDriveModal({ confirmed: true, value: value });
                    } catch (error) {
                        if (window.showToast) window.showToast(error.message || 'Could not complete this action.');
                    }
                });
                actions.appendChild(primary);
            }
        }
        modal.hidden = false;
        if (control) setTimeout(function () { control.focus(); if (control.select) control.select(); }, 20);
        return new Promise(function (resolve) { activeModalResolver = resolve; });
    }

    function bindDriveModal() {
        var modal = $('driveModal');
        var close = $('driveModalClose');
        if (close) close.addEventListener('click', function () { closeDriveModal(); });
        if (modal) modal.addEventListener('click', function (event) { if (event.target === modal) closeDriveModal(); });
        document.addEventListener('keydown', function (event) { if (event.key === 'Escape') closeDriveModal(); });
    }

    function storage() { return window.EmeraldIDBStorage || null; }

    // Per-record metadata stamp. The Drive file index is union-merged across
    // devices, so every rename/star/trash/restore must carry a newer stamp
    // than the copy another device holds. Content edits keep using modifiedAt.
    function touchFileMeta(file) {
        if (!file || typeof file !== 'object') return file;
        file.metaUpdatedAt = Math.max(Date.now(), Number(file.metaUpdatedAt) || 0) + 1;
        return file;
    }

    // Apply the shared, last-write-wins Drive flags to a file record.
    // The union-merged file index must never decide folder/trash/star state.
    function markFolder(folder) {
        if (folder && folder.id) dirtyFolders[folder.id] = true;
    }

    function markDriveFlag(file, field) {
        if (!file || !field) return;
        var key = file.driveKey || file.id;
        // Keys come from synced records (user-controlled). Never let a
        // prototype-mutating name become a dictionary key or field:
        // dirtyDriveFlags['__proto__'][field] would write onto
        // Object.prototype (CodeQL js/prototype-polluting-assignment).
        // The dictionaries themselves are also Object.create(null), so
        // this is defence in depth.
        if (!key || key === '__proto__' || key === 'constructor' || key === 'prototype') return;
        if (field === '__proto__' || field === 'constructor' || field === 'prototype') return;
        if (!Object.prototype.hasOwnProperty.call(dirtyDriveFlags, key)) dirtyDriveFlags[key] = Object.create(null);
        dirtyDriveFlags[key][field] = true;
    }

    function markDriveFlags(file, fields) {
        (fields || []).forEach(function (field) { markDriveFlag(file, field); });
    }

    function markNewDriveFile(file) {
        markDriveFlags(file, ['folder', 'starred', 'sharedWith', 'trashed', 'trashedAt', 'lastOpenedAt']);
    }

    function applyDriveFlags(file) {
        if (!file || typeof file !== 'object') return file;
        var key = file.driveKey || file.id;
        var flags = flagsMap[key] || {};
        var has = function (field) { return Object.prototype.hasOwnProperty.call(flags, field); };
        var fromPerFile = perFileFlagKeys.has(key);
        if (has('trashed')) {
            // A per-file flag is authoritative. Legacy/global data is only a
            // hint: if the index or trash map says deleted, keep it deleted
            // until the newer per-file flag arrives.
            file.trashed = fromPerFile
                ? !!flags.trashed
                : !!(flags.trashed || file.trashed || trashMap[key]);
        } else {
            file.trashed = !!(file.trashed || trashMap[key]);
        }
        if (file.trashed && has('trashedAt') && flags.trashedAt) file.trashedAt = flags.trashedAt;
        if (has('folder')) file.folder = flags.folder || null;
        if (has('starred')) file.starred = !!flags.starred;
        if (has('sharedWith')) {
            file.sharedWith = Array.isArray(flags.sharedWith) ? flags.sharedWith.slice() : [];
            file.shared = file.sharedWith.length > 0;
        }
        if (has('lastOpenedAt')) file.lastOpenedAt = Math.max(Number(file.lastOpenedAt) || 0, Number(flags.lastOpenedAt) || 0);
        return file;
    }

    async function updateSheetIndex(s, id, doc) {
        if (!s || !s.setJSON) return;
        try {
            var ix = await s.getJSON('emerald.sheets.index', undefined, { noFetch: true });
            var list = Array.isArray(ix) ? ix : [];
            var rec = { id: String(id), title: (doc && doc.data && doc.data.title) || '', updatedAt: Number(doc && doc.savedAt) || Date.now() };
            var at = list.findIndex(function (r) { return r && String(r.id) === String(id); });
            if (at >= 0) list[at] = rec; else list.push(rec);
            await s.setJSON('emerald.sheets.index', list);
        } catch (_) {}
    }

    async function removeSheetFromIndex(s, id) {
        if (!s || !s.setJSON) return;
        try {
            var ix = await s.getJSON('emerald.sheets.index', undefined, { noFetch: true });
            var list = Array.isArray(ix) ? ix : [];
            var next = list.filter(function (r) { return !r || String(r.id) !== String(id); });
            if (next.length !== list.length) await s.setJSON('emerald.sheets.index', next);
        } catch (_) {}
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

    function byteLengthOf(value) {
        try { return new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value || '')).byteLength; }
        catch (_) { return 0; }
    }

    function previewTextFromDataUrl(dataUrl) {
        try {
            var comma = String(dataUrl || '').indexOf(',');
            if (comma < 0) return '';
            var header = dataUrl.slice(0, comma);
            var body = dataUrl.slice(comma + 1);
            if (/;base64/i.test(header)) {
                var raw = atob(body);
                var bytes = new Uint8Array(raw.length);
                for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
                return new TextDecoder('utf-8').decode(bytes).slice(0, 20000);
            }
            return decodeURIComponent(body).slice(0, 20000);
        } catch (_) { return ''; }
    }

    var TEXT_PREVIEW_EXTENSIONS = ['txt', 'md', 'markdown', 'json', 'csv', 'tsv', 'xml', 'yaml', 'yml', 'log', 'js', 'jsx', 'ts', 'tsx', 'css', 'scss', 'less', 'html', 'htm', 'sql', 'py', 'sh', 'bash', 'bat', 'ps1', 'ini', 'conf', 'cfg', 'env', 'gitignore', 'dockerfile', 'makefile', 'toml', 'properties', 'java', 'c', 'h', 'cpp', 'cc', 'cs', 'go', 'rs', 'php', 'rb', 'swift', 'kt', 'scala', 'lua', 'r', 'm', 'pl', 'emeraldcore', 'emeraldsuite'];
    var AUDIO_PREVIEW_EXTENSIONS = ['mp3', 'wav', 'ogg', 'oga', 'flac', 'm4a', 'aac', 'wma', 'opus', 'mid', 'midi'];
    var VIDEO_PREVIEW_EXTENSIONS = ['mp4', 'mov', 'mkv', 'webm', 'avi', 'wmv', 'm4v', 'mpeg', 'mpg', '3gp'];

    function fileExtensionOf(name) {
        var parts = String(name || '').split('.');
        return parts.length > 1 ? parts.pop().toLowerCase() : '';
    }

    function isTextLikeFile(file) {
        var mime = String((file && file.mimeType) || '').toLowerCase();
        if (/^text\//.test(mime)) return true;
        if (/(json|xml|javascript|ecmascript|yaml|x-www-form-urlencoded|csv|markdown)/.test(mime)) return true;
        return TEXT_PREVIEW_EXTENSIONS.indexOf(fileExtensionOf(file && file.name)) !== -1;
    }

    function isAudioFile(file) {
        var mime = String((file && file.mimeType) || '').toLowerCase();
        if (/^audio\//.test(mime)) return true;
        return AUDIO_PREVIEW_EXTENSIONS.indexOf(fileExtensionOf(file && file.name)) !== -1;
    }

    function isVideoFile(file) {
        var mime = String((file && file.mimeType) || '').toLowerCase();
        if (/^video\//.test(mime)) return true;
        return VIDEO_PREVIEW_EXTENSIONS.indexOf(fileExtensionOf(file && file.name)) !== -1;
    }

    function isZipFile(file) {
        var name = String((file && file.name) || '');
        var mime = String((file && file.mimeType) || '').toLowerCase();
        return /\.zip$/i.test(name) || mime === 'application/zip' || mime === 'application/x-zip-compressed' || mime === 'multipart/x-zip';
    }

    function isMostlyText(value) {
        if (!value) return false;
        var printable = 0;
        for (var i = 0; i < value.length; i++) {
            var code = value.charCodeAt(i);
            if (code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127)) printable++;
        }
        return printable / value.length > 0.85;
    }

    /* ---------------- synced Drive data ---------------- */

    var TYPE_META = {
        doc:    { label: 'Document',     color: '#0891b2', soft: 'rgba(8,145,178,.12)' },
        note:   { label: 'Note',         color: '#a21caf', soft: 'rgba(162,28,175,.12)' },
        slide:  { label: 'Presentation', color: '#f97316', soft: 'rgba(249,115,22,.12)' },
        sheet:  { label: 'Spreadsheet',  color: '#217346', soft: 'rgba(33,115,70,.12)' },
        image:  { label: 'Image',        color: '#e11d48', soft: 'rgba(225,29,72,.12)' },
        pdf:    { label: 'PDF',          color: '#dc2626', soft: 'rgba(220,38,38,.12)' },
        archive:{ label: 'ZIP archive',  color: '#7a8792', soft: 'rgba(122,135,146,.12)' },
        other:  { label: 'File',         color: '#64748b', soft: 'rgba(100,116,139,.12)' }
    };

    var TYPE_ICONS = {
        doc: '/assets/images/docsicon.webp',
        note: '/assets/images/notesicon.webp',
        slide: '/assets/images/slidesicon.webp',
        sheet: '/assets/images/sheetsicon.webp'
    };

    var FOLDER_ICONS = {
        'emerald-suite-root-folder': '/assets/images/favicon.webp',
        'emerald-suite-doc-folder': '/assets/images/docsicon.webp',
        'emerald-suite-sheet-folder': '/assets/images/sheetsicon.webp',
        'emerald-suite-slide-folder': '/assets/images/slidesicon.webp',
        'emerald-suite-note-folder': '/assets/images/notesicon.webp'
    };

    var folders = [];
    var files = [];
    var TRASH_KEY = 'emerald.drive.trash';
    // Trash retention: trashed items are permanently purged once they are
    // this old. Enforced lazily by purgeExpiredTrash() on Drive load (and
    // after sync reloads) — there is no server cron, the client owns trash
    // semantics and the sync store treats these keys as opaque.
    var TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
    var FLAGS_KEY = 'emerald.drive.flags';
    // Per-file flags: one last-write-wins key per file. A single shared map
    // let one device's save clobber another device's delete/move.
    var FLAGS_PREFIX = 'emerald.drive.flags.';
    var FOLDERS_KEY = 'emerald.drive.folders';
    var FILES_KEY = 'emerald.drive.files';
    var FILES_CONTENT_PREFIX = 'emerald.drive.files.';
    var knownDriveContentIds = new Set();
    var _driveDataLoaded = false;

    async function ensureDriveFileContent(file) {
        if (!file || file.externalApp || (typeof file.dataUrl === 'string' && file.dataUrl)) return file;
        var s = storage();
        if (!s || !s.getJSON) return file;
        try {
            var content = await s.getJSON(FILES_CONTENT_PREFIX + file.id);
            if (typeof content === 'string' && content) {
                file.dataUrl = content;
                knownDriveContentIds.add(file.id);
                if (!file.previewText && /\.(txt|md|markdown|json|csv|tsv|xml|yaml|yml|log|js|jsx|ts|tsx|css|html|htm|sql|py|sh)$/i.test(file.name || '')) {
                    try { file.previewText = previewTextFromDataUrl(content); } catch (_) {}
                }
            } else if (content && typeof content.dataUrl === 'string' && content.dataUrl) {
                file.dataUrl = content.dataUrl;
                knownDriveContentIds.add(file.id);
            }
        } catch (_) {}
        return file;
    }

    function deleteDriveContentKey(id) {
        var s = storage();
        knownDriveContentIds.delete(id);
        if (s && s.delete) return Promise.resolve(s.delete(FILES_CONTENT_PREFIX + id)).catch(function () {});
        return Promise.resolve();
    }

    // Does this card still lack the content needed to render a real
    // thumbnail (image/PDF/video/text/doc/note/sheet/slide preview)?
    function driveThumbnailNeedsContent(item) {
        if (!item) return false;
        if (item.externalApp) {
            if (item.appType === 'docs' || item.appType === 'notes') return !item.previewText;
            if (item.appType === 'slides') return !(item.previewData && Array.isArray(item.previewData.slides) && item.previewData.slides.length);
            if (item.appType === 'sheets') return !(item.previewData && Array.isArray(item.previewData.sheets) && item.previewData.sheets.length);
            return false;
        }
        return !item.dataUrl;
    }

    // Pull one item's preview content. Native files live under
    // `emerald.drive.files.<id>`; Suite items under their app content keys.
    // Calling getJSON without `noFetch` lets the lazy sync fetcher download
    // deferred content only for the cards the user can actually see.
    async function hydrateDriveItemPreview(item) {
        if (item && item._sharedCtx && item.driveKey && state.shareCtx) {
            try { return await hydrateSharedItemPreview(item); } catch (_) { return false; }
        }
        var s = storage();
        if (!item || !s || !s.getJSON) return false;
        if (item.externalApp) {
            if (item.appType === 'docs' || item.appType === 'notes') {
                var payload = null;
                try { payload = await s.getJSON('emeraldcore.storage.suite.' + item.appType + '.' + item.id); } catch (_) {}
                if (!payload || typeof payload !== 'object') return false;
                item.previewData = payload;
                item.previewText = suitePreviewText(item.appType, payload) || item.previewText || '';
                return true;
            }
            if (item.appType === 'slides') {
                var shell = null;
                try { shell = await s.getJSON('emeraldcore.storage.suite.slides.' + item.id); } catch (_) {}
                if (!shell || typeof shell !== 'object') return false;
                if (!Array.isArray(shell.slides) && Array.isArray(shell.slideIds) && shell.slideIds.length) {
                    var slides = [];
                    var slideLimit = Math.min(shell.slideIds.length, 2);
                    for (var slideIndex = 0; slideIndex < slideLimit; slideIndex++) {
                        var slide = null;
                        try { slide = await s.getJSON('emeraldcore.storage.suite.slides.' + item.id + '.slide.' + shell.slideIds[slideIndex]); } catch (_) {}
                        if (slide && typeof slide === 'object') slides.push(slide);
                    }
                    if (slides.length) shell = Object.assign({}, shell, { slides: slides });
                }
                item.previewData = shell;
                item.previewText = suitePreviewText('slides', shell) || item.previewText || '';
                return true;
            }
            if (item.appType === 'sheets') {
                var doc = null;
                try { doc = await s.getJSON('emerald.sheets.workbook.' + item.id); } catch (_) {}
                if (!doc || !doc.data) return false;
                item.previewData = doc.data;
                item.previewText = suitePreviewText('sheets', doc.data) || item.previewText || '';
                return true;
            }
            return false;
        }
        await ensureDriveFileContent(item);
        if (!item.dataUrl) return false;
        if (!item.previewText && isTextLikeFile(item)) {
            try { item.previewText = previewTextFromDataUrl(item.dataUrl); } catch (_) {}
        }
        return true;
    }

    function starBadgeHTML() {
        return '<span class="dfile-star" title="Starred" aria-label="Starred"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.8 2.83 5.74 6.34.92-4.59 4.47 1.08 6.31L12 17.26l-5.66 2.98 1.08-6.31-4.59-4.47 6.34-.92L12 2.8z"/></svg></span>';
    }

    // Rebuild just one card's thumbnail after its content arrives, so a
    // late fetch never tears down the grid or the current selection.
    function refreshDriveThumbnail(item) {
        var box = $('driveContent');
        if (!box || !item) return;
        var id = String(item.id);
        var card = null;
        Array.prototype.some.call(box.querySelectorAll('.dfile-card[data-file]'), function (node) {
            if (node.getAttribute('data-file') === id) { card = node; return true; }
            return false;
        });
        if (!card) return;
        var thumb = card.querySelector('.dfile-thumb');
        if (!thumb) return;
        var html = filePreview(item) + typeBadge(item.type, item.name) + (item.starred ? starBadgeHTML() : '') + shareDotHTML(item);
        thumb.innerHTML = DOMPurify.sanitize(html);
        renderPdfThumbnails(card);
    }

    // Fetch previews for every file card currently rendered (folder,
    // Home suggestions, Recent, Starred, Shared, search results).
    async function hydrateVisibleThumbnails() {
        if (state.layout === 'list') return;
        var box = $('driveContent');
        if (!box) return;
        var seen = Object.create(null);
        var queue = [];
        Array.prototype.forEach.call(box.querySelectorAll('.dfile-card[data-file]'), function (node) {
            var id = String(node.getAttribute('data-file') || '');
            if (!id || seen[id] || id.indexOf(ZIP_FILE_PREFIX) === 0) return;
            var item = files.find(function (file) { return String(file.id) === id; }) ||
                (state.shareCtx ? (shareTreeEntries || []).find(function (e) { return !e._isFolder && String(e.id) === id; }) : null);
            if (!item || !driveThumbnailNeedsContent(item)) return;
            var key = item.driveKey || item.id;
            if (thumbnailHydrationInFlight.has(key)) return;
            if (Date.now() - (thumbnailHydrationAttempted.get(key) || 0) < THUMBNAIL_RETRY_MS) return;
            seen[id] = true;
            queue.push(item);
        });
        if (!queue.length) return;
        var cursor = 0;
        async function worker() {
            while (cursor < queue.length) {
                var item = queue[cursor++];
                var key = item.driveKey || item.id;
                if (thumbnailHydrationInFlight.has(key)) continue;
                thumbnailHydrationInFlight.add(key);
                thumbnailHydrationAttempted.set(key, Date.now());
                try {
                    if (await hydrateDriveItemPreview(item)) refreshDriveThumbnail(item);
                } catch (_) {}
                finally { thumbnailHydrationInFlight.delete(key); }
            }
        }
        var workers = [];
        var workerCount = Math.min(4, queue.length);
        for (var workerIndex = 0; workerIndex < workerCount; workerIndex++) workers.push(worker());
        await Promise.all(workers);
    }
    // All id-keyed dictionaries below are null-prototype objects: their
    // keys come from synced records, and a normal {} would let a key like
    // '__proto__' reach Object.prototype on assignment (prototype
    // pollution). Object.create(null) has no inherited setters, so such
    // keys are stored as plain own properties.
    var trashMap = Object.create(null);
    var flagsMap = Object.create(null);
    // Flags are merged into the freshest stored copy, so each local action
    // only writes the fields it actually changed. Rewriting every file's
    // flags on every save let a stale device resurrect deletions/moves.
    var dirtyDriveFlags = Object.create(null);
    var removedDriveFlagKeys = Object.create(null);
    var perFileFlagKeys = new Set();
    var dirtyFolders = Object.create(null);
    var removedFolderIds = Object.create(null);
    // The legacy `emerald.drive.trash` map is shared across devices. Track
    // only the entries this device changed so saving never re-adds a key
    // another device just restored, or keeps one it just trashed.
    var dirtyTrashKeys = Object.create(null);
    var removedTrashKeys = Object.create(null);
    // In-flight expired-trash purge, so init/sync-reload/store-subscribe
    // triggers cannot run two purges (and their saves) concurrently.
    var trashPurgeInFlight = null;
    // Visible cards fetch their thumbnail content on demand. Keep one
    // attempt per key in flight, and don't hammer keys that yielded nothing.
    var thumbnailHydrationInFlight = new Set();
    var thumbnailHydrationAttempted = new Map();
    var THUMBNAIL_RETRY_MS = 60000;
    var loading = true;
    var syncStuckAt = null;
    var SYNC_STUCK_MS = 25000;

    var state = { view: 'home', folderId: null, layout: 'grid', sort: 'modified', search: '' };
    var currentUserName = '';
    var selectedDriveItem = null;
    var driveClipboard = null;
    var selectionState = { items: [], anchor: null };
    var marqueeDrag = null;

    async function loadDriveData() {
        var s = storage();
        if (s && s.ready) await s.ready();
        folders = s && s.getJSON ? await s.getJSON(FOLDERS_KEY) : [];
        files = s && s.getJSON ? await s.getJSON(FILES_KEY) : [];
        trashMap = s && s.getJSON ? await s.getJSON(TRASH_KEY) : Object.create(null);
        flagsMap = s && s.getJSON ? await s.getJSON(FLAGS_KEY) : Object.create(null);
        folders = Array.isArray(folders) ? folders : [];
        files = Array.isArray(files) ? files : [];
        // Re-home loaded maps into null-prototype objects so later writes
        // keyed by synced ids can never reach Object.prototype (assigning
        // into a null-proto target turns even '__proto__' into a plain
        // own property).
        trashMap = trashMap && typeof trashMap === 'object' ? Object.assign(Object.create(null), trashMap) : Object.create(null);
        flagsMap = flagsMap && typeof flagsMap === 'object' ? Object.assign(Object.create(null), flagsMap) : Object.create(null);
        // Merge per-file flags over the legacy single-map key. Each per-file
        // key is independent, so deleting/moving one file can never be
        // reverted by a save that touches a different file.
        if (s && s.listKeys && s.getJSON) {
            try {
                var allFlagKeys = await s.listKeys();
                for (var flagIndex = 0; flagIndex < allFlagKeys.length; flagIndex++) {
                    var flagStorageKey = allFlagKeys[flagIndex];
                    if (typeof flagStorageKey !== 'string' || flagStorageKey.indexOf(FLAGS_PREFIX) !== 0) continue;
                    var flagKey = flagStorageKey.slice(FLAGS_PREFIX.length);
                    if (!flagKey) continue;
                    var perFileFlags = null;
                    try { perFileFlags = await s.getJSON(flagStorageKey); } catch (_) {}
                    if (!perFileFlags || typeof perFileFlags !== 'object' || Array.isArray(perFileFlags)) continue;
                    flagsMap[flagKey] = Object.assign(Object.create(null), flagsMap[flagKey] || {}, perFileFlags);
                    perFileFlagKeys.add(flagKey);
                }
            } catch (_) {}
        }
        var hadLocalDriveData = (Array.isArray(files) && files.length > 0) || (Array.isArray(folders) && folders.length > 0);
        // Native file contents live in per-file keys
        // (`emerald.drive.files.<id>`) so one large file does not force the
        // whole Drive index to be re-uploaded on every change. Legacy
        // records with an inline dataUrl are split on first load.
        var legacyInlineFiles = false;
        await Promise.all(files.filter(function (file) { return file && !file.driveKey && !file.externalApp; }).map(async function (file) {
            if (typeof file.dataUrl === 'string' && file.dataUrl) {
                legacyInlineFiles = true;
                knownDriveContentIds.add(file.id);
                return;
            }
            if (s && s.getJSON) {
                try {
                    var content = await s.getJSON(FILES_CONTENT_PREFIX + file.id, undefined, { noFetch: true });
                    if (typeof content === 'string' && content) { file.dataUrl = content; knownDriveContentIds.add(file.id); }
                    else if (content && typeof content.dataUrl === 'string' && content.dataUrl) { file.dataUrl = content.dataUrl; knownDriveContentIds.add(file.id); }
                } catch (_) {}
            }
        }));
        _driveDataLoaded = true;
        if (legacyInlineFiles) {
            try { await saveDriveData(); } catch (_) {}
        }
        folders.forEach(function (folder) { folder.trashed = !!(folder.trashed || trashMap[folder.id]); });
        files.forEach(function (file) {
            // Mutable per-file state (folder/trash/star/sharing) is stored in
            // `emerald.drive.flags`: a normal last-write-wins key. The file
            // index is union-merged across devices, so keeping mutable state
            // there let a stale copy resurrect deleted or moved files.
            applyDriveFlags(file);
            if (!file.previewText && file.dataUrl && /\.(txt|md|markdown|json|csv|tsv|xml|yaml|yml|log|js|jsx|ts|tsx|css|html|htm|sql|py|sh)$/i.test(file.name || '')) file.previewText = previewTextFromDataUrl(file.dataUrl);
        });
        var suiteMaps = [
            ['emeraldcore.storage.suite.docs', 'doc', 'docs'],
            ['emeraldcore.storage.suite.notes', 'note', 'notes'],
            ['emeraldcore.storage.suite.slides', 'slide', 'slides']
        ];
        for (var i = 0; i < suiteMaps.length; i++) {
            var mapping = suiteMaps[i];
            var records = s && s.getJSON ? await s.getJSON(mapping[0]) : [];
            var appRecords = Array.isArray(records) ? records : [];
            for (var recordIndex = 0; recordIndex < appRecords.length; recordIndex++) {
                var record = appRecords[recordIndex];
                if (!record || !record.id || record._driveSharedSeed) continue;
                var key = mapping[2] + ':' + record.id;
                var deleted = !!trashMap[key];
                var modifiedAt = record.updatedAt || record.modifiedAt || record.createdAt || Date.now();
                var payload = record;
                if (s && s.getJSON) payload = await s.getJSON('emeraldcore.storage.suite.' + mapping[2] + '.' + record.id, undefined, { noFetch: true }) || record;
                var sizeBytes = (mapping[2] === 'slides' && payload && Number(payload.dataSizeBytes)) || byteLengthOf(payload);
                var flags = flagsMap[key] || {};
                var suiteDeleted = Object.prototype.hasOwnProperty.call(flags, 'trashed') ? !!flags.trashed : deleted;
                files.push({ id: String(record.id), driveKey: key, name: record.title || 'Untitled ' + mapping[1], type: mapping[1], appType: mapping[2], folder: flags.folder || null,
                    size: formatBytes(sizeBytes), sizeBytes: sizeBytes, previewData: payload, previewText: (payload && payload.previewText) || suitePreviewText(mapping[2], payload), modifiedAt: modifiedAt, lastOpenedAt: flags.lastOpenedAt || 0, modified: relativeOrOriginalDate(modifiedAt), starred: !!flags.starred, shared: !!(flags.sharedWith && flags.sharedWith.length), sharedWith: flags.sharedWith || [], trashed: suiteDeleted, externalApp: true });
            }
        }
        try {
            var sheetEntries = new Map();
            var sharedSheetMeta = null;
            if (s && s.listKeys && s.getJSON) {
                try { sharedSheetMeta = s.getSyncMeta ? await s.getSyncMeta() : null; } catch (_) {}
                try {
                    var sharedKeys = await s.listKeys();
                    var sharedIds = sharedKeys.filter(function (k) { return typeof k === 'string' && k.indexOf('emerald.sheets.workbook.') === 0; }).map(function (k) { return k.slice('emerald.sheets.workbook.'.length); });
                    for (var sheetIndex = 0; sheetIndex < sharedIds.length; sheetIndex++) {
                        var sharedId = sharedIds[sheetIndex];
                        var sharedDoc = null;
                        try { sharedDoc = await s.getJSON('emerald.sheets.workbook.' + sharedId, undefined, { noFetch: true }); } catch (_) {}
                        if (!sharedDoc || sharedDoc._driveSharedSeed) continue;
                        var previousSheet = sheetEntries.get(sharedId);
                        if (!previousSheet || Number(sharedDoc.savedAt || 0) >= Number(previousSheet.savedAt || 0)) sheetEntries.set(sharedId, sharedDoc);
                    }
                    try {
                        var sheetIndexRecords = await s.getJSON('emerald.sheets.index', undefined, { noFetch: true });
                        if (Array.isArray(sheetIndexRecords)) {
                            sheetIndexRecords.forEach(function (rec) {
                                if (!rec || !rec.id || rec._driveSharedSeed || sheetEntries.has(String(rec.id))) return;
                                if (sharedSheetMeta && sharedSheetMeta.deleted && Number(sharedSheetMeta.deleted['emerald.sheets.workbook.' + rec.id]) > 0) return;
                                sheetEntries.set(String(rec.id), { savedAt: Number(rec.updatedAt) || 0, data: { title: rec.title || '' } });
                            });
                        }
                    } catch (_) {}
                } catch (_) {}
            }
            sheetEntries.forEach(function (rec, id) {
                if (sharedSheetMeta && sharedSheetMeta.deleted && Number(sharedSheetMeta.deleted['emerald.sheets.workbook.' + id]) > 0) return;
                var data = rec && rec.data || {}; var key = 'sheets:' + id; var flags = flagsMap[key] || {}; var modifiedAt = rec && rec.savedAt || Date.now(); var sizeBytes = byteLengthOf(data); var sheetDeleted = Object.prototype.hasOwnProperty.call(flags, 'trashed') ? !!flags.trashed : !!trashMap[key]; files.push({ id: String(id), driveKey: key, name: data.title || 'Untitled spreadsheet', type: 'sheet', appType: 'sheets', folder: flags.folder || null, size: formatBytes(sizeBytes), sizeBytes: sizeBytes, previewData: data, previewText: suitePreviewText('sheets', data), modifiedAt: modifiedAt, lastOpenedAt: flags.lastOpenedAt || 0, modified: relativeOrOriginalDate(modifiedAt), starred: !!flags.starred, shared: !!(flags.sharedWith && flags.sharedWith.length), sharedWith: flags.sharedWith || [], trashed: sheetDeleted, externalApp: true });
            });
        } catch (_) {}
        _driveDataLoaded = true;
        if (ensureSuiteFolders()) {
            var authSyncState = window.EmeraldAuth && window.EmeraldAuth.getSyncState ? window.EmeraldAuth.getSyncState() : null;
            if (hadLocalDriveData || (authSyncState && authSyncState.lastSyncedAt > 0)) await saveDriveData();
        }
        lastDriveSignature = await driveRenderSignature();
        loading = false;
    }

    // Cheap fingerprint of everything the grid renders from. Sync rounds
    // that change nothing (settled polls, identical re-imports) must not
    // rebuild the grid and reload every thumbnail.
    var lastDriveSignature = null;
    async function driveRenderSignature() {
        var s = storage();
        if (!s || !s.getRaw) return null;
        try {
            var parts = [];
            var exact = [FOLDERS_KEY, TRASH_KEY, FLAGS_KEY, FILES_KEY,
                'emeraldcore.storage.suite.docs', 'emeraldcore.storage.suite.notes', 'emeraldcore.storage.suite.slides', 'emerald.sheets.index'];
            for (var i = 0; i < exact.length; i++) parts.push(exact[i] + ':' + (await s.getRaw(exact[i]) || ''));
            for (var f = 0; f < files.length; f++) {
                var file = files[f];
                if (!file || file.externalApp || !file.id) continue;
                parts.push('c:' + file.id + ':' + ((await s.getRaw(FILES_CONTENT_PREFIX + file.id) || '').length));
            }
            if (typeof s.listKeys === 'function') {
                var allKeys = await s.listKeys();
                var sharedKeys = allKeys.filter(function (k) { return typeof k === 'string' && k.indexOf('emerald.sheets.workbook.') === 0; }).sort();
                for (var j = 0; j < sharedKeys.length; j++) parts.push(sharedKeys[j] + ':' + ((await s.getRaw(sharedKeys[j]) || '').length));
                // Per-file flags carry trash/star/folder state; include them
                // so a sync that changes them refreshes the grid.
                var flagKeys = allKeys.filter(function (k) { return typeof k === 'string' && k.indexOf(FLAGS_PREFIX) === 0; }).sort();
                for (var fk = 0; fk < flagKeys.length; fk++) parts.push(flagKeys[fk] + ':' + (await s.getRaw(flagKeys[fk]) || ''));
            }
            return parts.join('');
        } catch (_) {
            return null;
        }
    }

    async function reloadDriveIfChanged() {
        var sig = await driveRenderSignature();
        if (sig !== null && sig === lastDriveSignature) return;
        lastDriveSignature = sig;
        await loadDriveData();
        await purgeExpiredTrash();
        await loadOwnedShares().catch(function () { return []; });
        if (state.shareCtx) await pollShareCtxMeta().catch(function () {});
        else if (state.view === 'shared') await loadShareMembers().catch(function () {});
        render();
        updateDriveStorage();
    }

    function ensureSuiteFolders() {
        var changed = false;
        var folderPalette = ['#f3b900', '#ef6c63', '#a879d8', '#4c9be8', '#39a66b', '#6d7c8f'];
        var root = folders.find(function (folder) { return folder.id === 'emerald-suite-root-folder'; });
        if (!root) { root = { id: 'emerald-suite-root-folder', name: 'EmeraldSuite', parent: null }; folders.push(root); changed = true; markFolder(root); }
        if (root.name !== 'EmeraldSuite' || root.parent != null) { root.name = 'EmeraldSuite'; root.parent = null; changed = true; markFolder(root); }
        if (root.color !== '#6d7c8f') { root.color = '#6d7c8f'; changed = true; markFolder(root); }
        var categories = [
            { type: 'doc', name: 'Docs', color: '#4c9be8' },
            { type: 'slide', name: 'Slides', color: '#ef6c63' },
            { type: 'sheet', name: 'Sheets', color: '#39a66b' },
            { type: 'note', name: 'Notes', color: '#a879d8' }
        ];
        categories.forEach(function (category) {
            var id = 'emerald-suite-' + category.type + '-folder';
            var folder = folders.find(function (candidate) { return candidate.id === id; });
            if (!folder) { folder = { id: id, name: category.name, parent: root.id }; folders.push(folder); changed = true; markFolder(folder); }
            if (folder.name !== category.name || folder.parent !== root.id) { folder.name = category.name; folder.parent = root.id; changed = true; markFolder(folder); }
            if (category.type === 'doc') { if (folder.color !== '#4c9be8') { folder.color = '#4c9be8'; changed = true; markFolder(folder); } }
            else if (folderPalette.indexOf(String(folder.color || '').toLowerCase()) === -1) { folder.color = category.color; changed = true; markFolder(folder); }
            files.forEach(function (file) {
                if (!file.externalApp || file.type !== category.type || file.folder) return;
                // Only auto-place a Suite item that has never been placed.
                // An explicit `folder: null` in flags means the user moved it
                // to the root; re-homing it here would undo that move.
                var fileFlags = file.driveKey ? flagsMap[file.driveKey] : null;
                if (fileFlags && Object.prototype.hasOwnProperty.call(fileFlags, 'folder')) return;
                file.folder = folder.id;
                if (file.driveKey) { flagsMap[file.driveKey] = Object.assign(Object.create(null), flagsMap[file.driveKey], { folder: folder.id }); }
                markDriveFlag(file, 'folder');
                changed = true;
            });
        });
        return changed;
    }

    async function saveDriveData() {
        var s = storage();
        if (!s || !s.setJSON) return Promise.resolve();
        if (!_driveDataLoaded) {
            console.warn('[Drive] saveDriveData skipped: data not loaded yet, refusing to overwrite stored index.');
            return Promise.resolve();
        }
        var handledFlagKeys = Object.create(null);
        var flagTasks = files.map(function (file) {
            return (async function () {
                if (file._doNotPersist) return;
                var key = file.driveKey || file.id;
                if (!key) return;
                handledFlagKeys[key] = true;
                var dirty = dirtyDriveFlags[key];
                var legacy = flagsMap[key];
                var hasLegacy = legacy && typeof legacy === 'object';
                var stored = null;
                try { stored = await s.getJSON(FLAGS_PREFIX + key); } catch (_) {}
                var hasStored = stored && typeof stored === 'object' && !Array.isArray(stored);
                if (!dirty) {
                    // Nothing changed on this device. Leave stored/legacy
                    // flags untouched so another device's changes survive.
                    if (hasStored || hasLegacy) return;
                }
                var base = Object.assign(Object.create(null), hasStored ? stored : (hasLegacy ? legacy : {}));
                if (dirty) {
                    if (dirty.starred) base.starred = !!file.starred;
                    if (dirty.sharedWith) base.sharedWith = Array.isArray(file.sharedWith) ? file.sharedWith.slice() : [];
                    if (dirty.folder) base.folder = file.folder || null;
                    if (dirty.lastOpenedAt) base.lastOpenedAt = Number(file.lastOpenedAt) || 0;
                    if (dirty.trashed || dirty.trashedAt) {
                        base.trashed = !!file.trashed;
                        base.trashedAt = file.trashed
                            ? (Number(file.trashedAt) || Number(base.trashedAt) || Date.now())
                            : 0;
                    }
                } else {
                    // Brand-new file: seed its complete default flags.
                    base.starred = !!file.starred;
                    base.sharedWith = Array.isArray(file.sharedWith) ? file.sharedWith.slice() : [];
                    base.folder = file.folder || null;
                    base.lastOpenedAt = Number(file.lastOpenedAt) || 0;
                    base.trashed = !!file.trashed;
                    base.trashedAt = file.trashed ? (Number(file.trashedAt) || Date.now()) : 0;
                }
                flagsMap[key] = base;
                perFileFlagKeys.add(key);
                await s.setJSON(FLAGS_PREFIX + key, base);
            })();
        });
        // Any dirty key not backed by a loaded file (e.g. a brand-new Suite
        // copy created moments ago) is written as-is.
        Object.keys(dirtyDriveFlags).forEach(function (key) {
            if (handledFlagKeys[key]) return;
            var base = Object.assign(Object.create(null), flagsMap[key] || {});
            flagsMap[key] = base;
            perFileFlagKeys.add(key);
            flagTasks.push(s.setJSON(FLAGS_PREFIX + key, base));
        });
        dirtyDriveFlags = Object.create(null);
        Object.keys(removedDriveFlagKeys).forEach(function (key) {
            delete flagsMap[key];
            perFileFlagKeys.delete(key);
            if (s.delete) flagTasks.push(Promise.resolve(s.delete(FLAGS_PREFIX + key)).catch(function () {}));
        });
        removedDriveFlagKeys = Object.create(null);
        await Promise.all(flagTasks);

        // Merge folder changes into the freshest stored list. Only folders
        // touched on this device are written, so another device's folder
        // rename/move/delete survives.
        var freshFolders = null;
        try { freshFolders = await s.getJSON(FOLDERS_KEY); } catch (_) {}
        var folderMap = new Map();
        (Array.isArray(freshFolders) ? freshFolders : []).forEach(function (folder) {
            if (folder && folder.id) folderMap.set(folder.id, folder);
        });
        folders.forEach(function (folder) {
            if (!folder || !folder.id) return;
            if (dirtyFolders[folder.id] || !folderMap.has(folder.id)) folderMap.set(folder.id, folder);
        });
        Object.keys(removedFolderIds).forEach(function (id) { folderMap.delete(id); });
        folders = Array.from(folderMap.values());
        dirtyFolders = Object.create(null);
        removedFolderIds = Object.create(null);

        // Merge trash changes into the freshest stored map so a stale
        // device cannot re-add a key another device just restored.
        var freshTrash = null;
        try { freshTrash = await s.getJSON(TRASH_KEY); } catch (_) {}
        var mergedTrash = Object.assign(Object.create(null), (freshTrash && typeof freshTrash === 'object' && !Array.isArray(freshTrash)) ? freshTrash : {});
        Object.keys(dirtyTrashKeys).forEach(function (key) { if (trashMap[key]) mergedTrash[key] = trashMap[key]; });
        Object.keys(removedTrashKeys).forEach(function (key) { delete mergedTrash[key]; });
        trashMap = mergedTrash;
        dirtyTrashKeys = Object.create(null);
        removedTrashKeys = Object.create(null);

        var writes = [s.setJSON(FOLDERS_KEY, folders), s.setJSON(TRASH_KEY, trashMap)];
        var indexFiles = [];
        var presentIds = Object.create(null);
        files.filter(function (f) { return !f.externalApp; }).forEach(function (file) {
            presentIds[file.id] = true;
            if (typeof file.dataUrl === 'string' && file.dataUrl) {
                writes.push(s.setJSON(FILES_CONTENT_PREFIX + file.id, file.dataUrl));
                knownDriveContentIds.add(file.id);
            }
            var record = {};
            Object.keys(file).forEach(function (key) {
                // `folder` is synced via FLAGS_KEY so device-local index
                // merges cannot revert a move.
                if (key !== 'dataUrl' && key !== '_needsDriveSplit' && key !== 'folder') record[key] = file[key];
            });
            indexFiles.push(record);
        });
        Array.from(knownDriveContentIds).forEach(function (id) {
            if (!presentIds[id]) writes.push(deleteDriveContentKey(id));
        });
        writes.push(s.setJSON(FILES_KEY, indexFiles));
        return Promise.all(writes);
    }

    function showSkeleton() {
        var box = $('driveContent');
        if (!box) return;
        box.setAttribute('aria-busy', 'true');
        box.innerHTML = '<div class="dsection ddrive-loading"><h2 class="dsection-title">Loading your Drive</h2><div class="dgrid">' + new Array(7).join('<div class="loading-placeholder loading-card ddrive-skeleton-card" aria-hidden="true"><span class="loading-thumb"></span><span class="loading-line wide"></span><span class="loading-line"></span><span class="loading-line short"></span></div>') + '</div></div>';
    }

    /* ---------------- helpers ---------------- */

    function childrenOf(folderId) {
        return folders.filter(function (f) { return f.parent === folderId && !f.trashed; });
    }

    function filesIn(folderId) {
        return files.filter(function (f) { return f.folder === folderId && !f.trashed; });
    }

    function formatFileDate(value) {
        if (!value) return '—';
        var date = new Date(value);
        if (isNaN(date.getTime())) return String(value);
        if (Date.now() - date.getTime() < 60000) return 'Just now';
        return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    }

    function fileCreated(item) {
        return formatFileDate(item.created || item.createdAt || item.created_at || item.modifiedAt);
    }

    function bytesFromSize(size) {
        var match = String(size || '').match(/([\d.]+)\s*(B|KB|MB|GB|TB)?/i);
        if (!match) return 0;
        var units = { B: 1, KB: 1024, MB: 1048576, GB: 1073741824, TB: 1099511627776 };
        return Number(match[1]) * (units[(match[2] || 'B').toUpperCase()] || 1);
    }

    function formatBytes(bytes) {
        if (!bytes) return '0 B';
        var units = ['B', 'KB', 'MB', 'GB', 'TB'];
        var index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
        var value = bytes / Math.pow(1024, index);
        return (index === 0 ? Math.round(value) : parseFloat(value.toFixed(1))) + ' ' + units[index];
    }

    function folderStats(folderId) {
        var descendants = childrenOf(folderId);
        var nestedIds = descendants.reduce(function (ids, folder) { return ids.concat([folder.id], folderStats(folder.id).folderIds); }, []);
        var folderIds = [folderId].concat(nestedIds);
        var containedFiles = files.filter(function (file) { return folderIds.indexOf(file.folder) !== -1 && !file.trashed; });
        var newest = containedFiles.reduce(function (latest, file) {
            var date = file.modifiedAt || file.modified_at || file.updatedAt || file.updated_at || file.modified;
            if (!date) return latest;
            if (!latest || recencyMs(date) < recencyMs(latest)) return date;
            return latest;
        }, '');
        return {
            folderIds: nestedIds,
            size: formatBytes(containedFiles.reduce(function (total, file) { return total + bytesFromSize(file.size); }, 0)),
            modified: newest ? relativeOrOriginalDate(newest) : '—'
        };
    }

    function recencyMs(value) {
        var date = new Date(value);
        if (!isNaN(date.getTime())) return Math.max(0, Date.now() - date.getTime());
        var text = String(value).toLowerCase();
        if (text === 'today' || text.indexOf('just now') !== -1) return 0;
        if (text === 'yesterday') return 86400000;
        var match = text.match(/([\d.]+)\s*(m|min|h|d|w|mo|y)/);
        if (!match) return Number.MAX_SAFE_INTEGER;
        var multipliers = { m: 60000, min: 60000, h: 3600000, d: 86400000, w: 604800000, mo: 2592000000, y: 31536000000 };
        return Number(match[1]) * multipliers[match[2]];
    }

    function relativeOrOriginalDate(value) {
        if (!value) return '—';
        var date = new Date(value);
        return !isNaN(date.getTime()) ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : String(value);
    }

    function folderPath(folderId) {
        var path = [];
        var cur = folders.find(function (f) { return f.id === folderId; });
        while (cur) { path.unshift(cur); cur = folders.find(function (f) { return f.id === cur.parent; }); }
        return path;
    }

    function sortList(list) {
        var key = state.sort;
        return list.slice().sort(function (a, b) {
            if (key === 'name') return a.name.localeCompare(b.name);
            if (key === 'size') return parseFloat(b.size) - parseFloat(a.size);
            return recencyMs(a.lastOpenedAt || a.modifiedAt || a.modified) - recencyMs(b.lastOpenedAt || b.modifiedAt || b.modified);
        });
    }

    function filterSearch(list) {
        if (!state.search) return list;
        var q = state.search.toLowerCase();
        return list.filter(function (f) { return f.name.toLowerCase().indexOf(q) !== -1; });
    }

    function esc(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function randomToken(len) {
        var chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
        var arr = new Uint8Array(len || 8);
        if (!window.crypto || !window.crypto.getRandomValues) throw new Error('Secure randomness unavailable');
        window.crypto.getRandomValues(arr);
        return Array.from(arr, function (b) { return chars[b % chars.length]; }).join('');
    }
    function driveUriClean(value) {
        try { return decodeURIComponent(encodeURIComponent(value)); } catch (_) { return ''; }
    }
    function driveUrlToCodes(value) {
        var codes = [];
        for (var i = 0; i < value.length; i++) codes.push(value.charCodeAt(i));
        return codes;
    }
    function driveCodesToUrl(codes) {
        var out = '';
        for (var i = 0; i < codes.length; i++) out += String.fromCharCode(codes[i]);
        return out;
    }
    function driveBreakTaint(value) {
        var cleaned = driveUriClean(String(value || ''));
        if (!cleaned) return '';
        return driveCodesToUrl(driveUrlToCodes(cleaned));
    }
    function safeMediaSrc(value) {
        if (!value || typeof value !== 'string') return '';
        var trimmed = value.trim();
        if (!trimmed) return '';
        var validated = '';
        if (/^data:(?:audio|video)\//i.test(trimmed)) validated = trimmed;
        else if (/^blob:/i.test(trimmed)) validated = trimmed;
        else {
            try {
                var parsed = new URL(trimmed, window.location.origin);
                if (parsed.protocol === 'http:' || parsed.protocol === 'https:') validated = parsed.href;
            } catch (_) {}
        }
        if (!validated) return '';
        return driveBreakTaint(validated);
    }
    function safeDownloadUrl(value) {
        if (!value || typeof value !== 'string') return '';
        var trimmed = value.trim();
        if (!trimmed) return '';
        var validated = '';
        if (/^data:/i.test(trimmed)) validated = trimmed;
        else if (/^blob:/i.test(trimmed)) validated = trimmed;
        else {
            try {
                var parsed = new URL(trimmed, window.location.origin);
                if (parsed.protocol === 'http:' || parsed.protocol === 'https:') validated = parsed.href;
            } catch (_) {}
        }
        if (!validated) return '';
        return driveBreakTaint(validated);
    }
    function domSafeId(value) {
        var text = String(value || '');
        var hash = 5381;
        for (var i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
        var slug = text.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || 'item';
        return slug + '_' + hash.toString(36);
    }

    function shadeHex(hex, amount) {
        var match = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
        if (!match) return '#f3b900';
        var value = parseInt(match[1], 16);
        var channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map(function (channel) {
            return Math.max(0, Math.min(255, Math.round(channel + (amount > 0 ? (255 - channel) : -channel) * Math.abs(amount))));
        });
        return '#' + channels.map(function (channel) { return channel.toString(16).padStart(2, '0'); }).join('');
    }

    function fileIconSvg(type, name) {
        var extension = String(name || '').split('.').pop().toLowerCase();
        var category = type;
        var extensions = {
            pdf: ['pdf'], image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'svg', 'heic', 'tif', 'tiff', 'ico'],
            archive: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'zst'],
            audio: ['mp3', 'wav', 'ogg', 'oga', 'flac', 'm4a', 'aac', 'wma', 'opus', 'mid', 'midi'],
            video: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'wmv', 'm4v', 'mpeg', 'mpg', '3gp'],
            code: ['js', 'jsx', 'ts', 'tsx', 'py', 'java', 'c', 'h', 'cpp', 'cs', 'go', 'rs', 'php', 'rb', 'sh', 'bash', 'sql', 'html', 'htm', 'css', 'scss', 'json', 'xml', 'yaml', 'yml'],
            text: ['txt', 'md', 'markdown', 'log'],
            document: ['doc', 'docx', 'odt', 'pages', 'rtf'],
            spreadsheet: ['xls', 'xlsx', 'ods', 'numbers', 'tsv'],
            presentation: ['ppt', 'pptx', 'odp', 'key']
        };
        if (String(category || '').indexOf('/') !== -1) {
            category = /^image\//i.test(category) ? 'image' : (/^audio\//i.test(category) ? 'audio' : (/^video\//i.test(category) ? 'video' : (/pdf/i.test(category) ? 'pdf' : 'other')));
        }
        if (!extensions[category]) {
            Object.keys(extensions).some(function (key) {
                if (extensions[key].indexOf(extension) !== -1) { category = key; return true; }
                return false;
            });
        }
        var paths = {
            pdf: '<path d="M6 2.8h8l4.2 4.3v14.1H6z"/><path d="M14 3v5h5M8.5 14.5h7M8.5 17.5h5"/><path d="M8.5 11.2h7"/>',
            image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="9.5" r="1.6"/><path d="m5 17 4.5-4 3.2 2.6 2.4-2.1 4 3.5"/>',
            archive: '<path d="M4 7h16v13H4z"/><path d="M3 4h18v4H3zM10 11h4v3h-4z"/>',
            audio: '<path d="M10 18V5l10-2v13"/><circle cx="7" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
            video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
            code: '<path d="m8.5 8-4 4 4 4M15.5 8l4 4-4 4M14 5l-4 14"/>',
            text: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5M9 12h6M9 15h6M9 18h4"/>',
            document: '<path d="M6 2.8h8l4.2 4.3v14.1H6z"/><path d="M14 3v5h5M9 13h6M9 16h6M9 19h4"/>',
            spreadsheet: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M3.5 9h17M9 4.5v15M15 4.5v15M3.5 14h17"/>',
            presentation: '<rect x="3" y="4" width="18" height="13" rx="1.5"/><path d="M12 17v4M8 21h8M9 9h6M9 12h4"/>',
            file: '<path d="M6 2.8h8l4.2 4.3v14.1H6z"/><path d="M14 3v5h5M9 13h6M9 16h6"/>'
        };
        var colors = { pdf: '#d64545', image: '#4389c7', archive: '#7a8792', audio: '#8c67bd', video: '#6375c7', code: '#bf8b35', text: '#64748b', document: '#4389c7', spreadsheet: '#438b5f', presentation: '#c77753', file: '#64748b' };
        var shape = paths[category] || paths.file;
        return '<svg class="dfile-type-svg" viewBox="0 0 24 24" fill="none" stroke="' + (colors[category] || colors.file) + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + shape + '</svg>';
    }

    function typeBadge(type, name) {
        var m = TYPE_META[type] || TYPE_META.other;
        var icon = TYPE_ICONS[type]
            ? '<img src="' + TYPE_ICONS[type] + '" alt="" aria-hidden="true">'
            : fileIconSvg(type, name);
        return '<span class="dfile-badge" aria-hidden="true" style="color:' + m.color + ';background:#fff">' + icon + '</span>';
    }

    function plainTextFromHtml(value) {
        var sanitizedHolderHtml = DOMPurify.sanitize(String(value || ''));
        var parsedHolder = new DOMParser().parseFromString(sanitizedHolderHtml, 'text/html');
        var holder = parsedHolder.body || parsedHolder.documentElement;
        return (holder.innerText || holder.textContent || '').replace(/\s+/g, ' ').trim();
    }

    function suitePreviewText(type, payload) {
        if (!payload) return '';
        if (type === 'notes' || type === 'docs') return plainTextFromHtml(payload.content || '').slice(0, 260);
        if (type === 'slides') {
            var text = [];
            (payload.slides || []).slice(0, 3).forEach(function (slide) {
                (slide.elements || []).forEach(function (element) { if (element && (element.text || element.value)) text.push(String(element.text || element.value)); });
            });
            return text.join(' · ').slice(0, 260) || ((payload.slides || []).length + ' slides');
        }
        if (type === 'sheets') {
            var cells = [];
            (payload.sheets || []).slice(0, 2).forEach(function (sheet) {
                Object.keys(sheet.cells || {}).sort().forEach(function (key) {
                    var cell = sheet.cells[key];
                    if (cell && cell.v != null && String(cell.v).trim()) cells.push(String(cell.v));
                });
            });
            return cells.slice(0, 18).join('  ·  ') || ((payload.sheets || []).length + ' sheets');
        }
        return '';
    }

    function safeColor(value, fallback) { return /^#[0-9a-f]{3,8}$/i.test(String(value || '')) ? value : fallback; }

    function sheetPreviewMarkup(item) {
        var sheets = item.previewData && item.previewData.sheets || [];
        var sheet = sheets[0];
        var cells = sheet && sheet.cells || {};
        var cols = ['A', 'B', 'C', 'D', 'E'];
        var head = '<div class="dpreview-sheet-head"><i class="dpreview-sheet-corner"></i>' +
            cols.map(function (label) { return '<i>' + label + '</i>'; }).join('') + '</div>';
        var body = '';
        for (var row = 0; row < 5; row++) {
            body += '<div class="dpreview-sheet-row"><i class="dpreview-sheet-rowno">' + (row + 1) + '</i>';
            for (var col = 0; col < 5; col++) {
                var cell = cells[row + ',' + col] || {};
                var text = cell.v == null ? '' : String(cell.v);
                var style = cell.s || {};
                var fill = safeColor(style.fillColor || style.background || style.bg, '');
                body += '<span' + (fill ? ' style="background:' + fill + '"' : '') + '>' + esc(text.slice(0, 16)) + '</span>';
            }
            body += '</div>';
        }
        return '<div class="dfile-preview-page dpreview-sheet">' +
            '<div class="dpreview-sheet-title"><span>' + esc(sheet && sheet.name || item.name) + '</span></div>' +
            head + '<div class="dpreview-sheet-body">' + body + '</div></div>';
    }

    function slideMarkup(slide, index) {
        var bg = slide && slide.background && slide.background.type === 'color' ? safeColor(slide.background.value, '#fff') : '#fff';
        var elements = (slide && slide.elements || []).slice().sort(function (a, b) { return (a.z || 0) - (b.z || 0); });
        var inner = elements.map(function (element) {
            var left = Math.max(0, Math.min(100, Number(element.x) / 960 * 100 || 0));
            var top = Math.max(0, Math.min(100, Number(element.y) / 540 * 100 || 0));
            var width = Math.max(1, Math.min(100, Number(element.w) / 960 * 100 || 1));
            var height = Math.max(1, Math.min(100, Number(element.h) / 540 * 100 || 1));
            var style = 'left:' + left + '%;top:' + top + '%;width:' + width + '%;height:' + height + '%;';
            if (element.type === 'image' && element.src) return '<img class="dslide-el dslide-image" style="' + style + '" src="' + esc(element.src) + '" alt="">';
            if (element.type === 'shape') return '<i class="dslide-el dslide-shape" style="' + style + 'background:' + safeColor(element.fill, '#e5e7eb') + ';border-color:' + safeColor(element.stroke, 'transparent') + '"></i>';
            var text = element.text || plainTextFromHtml(element.html || '') || '';
            var color = safeColor(element.color, '#26332b');
            var fontSize = Math.max(4, Math.min(14, Number(element.fontSize || 14) * .15));
            return '<span class="dslide-el dslide-text" style="' + style + 'color:' + color + ';font-size:' + fontSize + 'px;font-weight:' + (element.bold || element.fontWeight === 'bold' ? '700' : '500') + '">' + esc(text).slice(0, 180) + '</span>';
        }).join('');
        return '<div class="dslide-mini" style="background:' + bg + '" aria-label="Slide ' + (index + 1) + '">' + inner + '</div>';
    }

    function slideDeckPreviewMarkup(item, limit, stacked) {
        var slides = item.previewData && item.previewData.slides || [];
        if (!slides.length) {
            var blankSlide = slideMarkup({}, 0);
            if (stacked) return '<div class="dslide-stack"><div class="dslide-stack-page slide-stack-0">' + blankSlide + '</div></div>';
            return '<div class="drive-slides-preview">' + blankSlide + '</div>';
        }
        var selected = slides.slice(0, limit || 4);
        if (stacked) return '<div class="dslide-stack">' + selected.slice(0, 2).map(function (slide, index) { return '<div class="dslide-stack-page slide-stack-' + index + '">' + slideMarkup(slide, index) + '</div>'; }).join('') + '</div>';
        return '<div class="drive-slides-preview">' + selected.map(slideMarkup).join('') + '</div><div class="drive-slide-count">' + slides.length + ' slides</div>';
    }

    function wrappedPreviewLines(value, maxChars, maxLines) {
        var words = String(value || '').split(/\s+/);
        var lines = [];
        var line = '';
        words.forEach(function (word) {
            if (!word) return;
            if (line && (line + ' ' + word).length > maxChars) { lines.push(line); line = ''; }
            line += (line ? ' ' : '') + word;
        });
        if (line) lines.push(line);
        return lines.slice(0, maxLines);
    }

    function contentPageMarkup(item, kind, modal) {
        var lineHtml;
        if (modal) {
            var lines = wrappedPreviewLines(item.previewText || '', 50, kind === 'note' ? 14 : 18);
            lineHtml = lines.map(function (line) { return '<span>' + esc(line) + '</span>'; }).join('');
        } else {
            lineHtml = '<span>' + esc(String(item.previewText || '').slice(0, 420)) + '</span>';
        }
        if (kind === 'note') return '<div class="drive-content-page drive-content-page--note' + (modal ? ' is-large' : '') + '"><div class="drive-page-heading">' + esc(item.name) + '</div><div class="drive-notebook-writing">' + lineHtml + '</div></div>';
        return '<div class="drive-content-page drive-content-page--doc' + (modal ? ' is-large' : '') + '"><div class="drive-page-heading">' + esc(item.name) + '</div><div class="drive-doc-writing">' + lineHtml + '</div></div>';
    }

    function drivePdfLibrary() {
        if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
        if (window._drivePdfLibraryPromise) return window._drivePdfLibraryPromise;
        window._drivePdfLibraryPromise = new Promise(function (resolve, reject) {
            var script = document.createElement('script');
            script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
            script.integrity = 'sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e';
            script.crossOrigin = 'anonymous';
            script.onload = function () { resolve(window.pdfjsLib || null); };
            script.onerror = function () { reject(new Error('PDF preview library failed to load.')); };
            document.head.appendChild(script);
        });
        return window._drivePdfLibraryPromise;
    }

    var drivePdfDocuments = new Map();
    async function getDrivePdfDocument(file) {
        if (drivePdfDocuments.has(file.id)) return drivePdfDocuments.get(file.id);
        var promise = (async function () {
            var lib = await drivePdfLibrary();
            if (!lib) throw new Error('PDF preview library is unavailable.');
            if (lib.GlobalWorkerOptions && !lib.GlobalWorkerOptions.workerSrc) lib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
            var encoded = file.dataUrl.slice(file.dataUrl.indexOf(',') + 1);
            var raw = atob(encoded);
            var bytes = new Uint8Array(raw.length);
            for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
            return lib.getDocument({ data: bytes }).promise;
        }());
        drivePdfDocuments.set(file.id, promise);
        try { return await promise; }
        catch (error) { drivePdfDocuments.delete(file.id); throw error; }
    }

    async function renderPdfPreview(file, container) {
        if (!container || !file || !file.dataUrl) return;
        var canvas = container.querySelector('canvas');
        if (!canvas) return;
        try {
            var pdf = await getDrivePdfDocument(file);
            var page = await pdf.getPage(1);
            var bounds = container.getBoundingClientRect();
            var base = page.getViewport({ scale: 1 });
            var scale = Math.min((bounds.width || 220) / base.width, (bounds.height || 320) / base.height);
            scale = Math.max(.1, scale);
            var ratio = Math.min(2, window.devicePixelRatio || 1);
            var viewport = page.getViewport({ scale: scale * ratio });
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            canvas.style.width = Math.floor(viewport.width / ratio) + 'px';
            canvas.style.height = Math.floor(viewport.height / ratio) + 'px';
            await page.render({ canvasContext: canvas.getContext('2d'), viewport: viewport }).promise;
            container.classList.remove('is-loading');
        } catch (error) {
            container.classList.remove('is-loading');
            container.classList.add('has-preview-error');
            console.warn('[Drive] PDF preview failed:', error);
        }
    }

    async function renderPdfDocumentPreview(file, container) {
        if (!container || !file || !file.dataUrl) return;
        try {
            var pdf = await getDrivePdfDocument(file);
            var pageArea = container.clientWidth || 680;
            var ratio = Math.min(1.5, window.devicePixelRatio || 1);
            for (var pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
                var page = await pdf.getPage(pageNumber);
                var base = page.getViewport({ scale: 1 });
                var scale = Math.min(1, (pageArea - 28) / base.width);
                var viewport = page.getViewport({ scale: scale * ratio });
                var wrap = document.createElement('div');
                wrap.className = 'drive-pdf-page';
                var canvas = document.createElement('canvas');
                canvas.width = Math.ceil(viewport.width);
                canvas.height = Math.ceil(viewport.height);
                canvas.style.width = Math.floor(viewport.width / ratio) + 'px';
                canvas.style.height = Math.floor(viewport.height / ratio) + 'px';
                wrap.appendChild(canvas);
                container.appendChild(wrap);
                await page.render({ canvasContext: canvas.getContext('2d'), viewport: viewport }).promise;
            }
            container.classList.remove('is-loading');
        } catch (error) {
            container.classList.remove('is-loading');
            container.classList.add('has-preview-error');
            console.warn('[Drive] PDF document preview failed:', error);
        }
    }

    function renderPdfThumbnails(root) {
        if (!root) return;
        root.querySelectorAll('[data-pdf-preview]').forEach(function (container) {
            var file = files.find(function (entry) { return String(entry.id) === container.getAttribute('data-pdf-preview'); });
            if (file) renderPdfPreview(file, container);
        });
    }

    function filePreview(item) {
        var mime = String(item.mimeType || '').toLowerCase();
        if (item.dataUrl && (/^image\//.test(mime) || item.type === 'image')) {
            return '<div class="dfile-preview-image-wrap"><img class="dfile-preview-image" src="' + esc(item.dataUrl) + '" alt=""></div>';
        }
        if (item.dataUrl && (item.type === 'pdf' || mime === 'application/pdf')) {
            return '<div class="dfile-preview-pdf is-loading" data-pdf-preview="' + esc(item.id) + '" aria-label="PDF first page preview"><canvas></canvas><span class="pdf-preview-sheen"></span><span class="pdf-preview-error">PDF page preview</span></div>';
        }
        if (item.type === 'note') return '<div class="dfile-preview-page dpreview-note-live">' + contentPageMarkup(item, 'note', false) + '</div>';
        if (item.type === 'doc') return '<div class="dfile-preview-page dpreview-doc-live">' + contentPageMarkup(item, 'doc', false) + '</div>';
        if (item.type === 'sheet' && item.previewData) return sheetPreviewMarkup(item);
        if (item.type === 'slide' && item.previewData) return slideDeckPreviewMarkup(item, 1, true);
        if (isTextLikeFile(item) && item.previewText) {
            var textLines = String(item.previewText).slice(0, 260).split(/\s+/).reduce(function (out, word) {
                var last = out[out.length - 1] || '';
                if ((last + ' ' + word).length > 28) out.push(word); else out[out.length - 1] = last ? last + ' ' + word : word;
                return out;
            }, []);
            return '<div class="dfile-preview-page dpreview-content"><span class="dpreview-content-title">' + esc(item.name) + '</span><div>' + textLines.slice(0, 6).map(function (line) { return '<i>' + esc(line) + '</i>'; }).join('') + '</div></div>';
        }
        if (item.previewText) {
            var lines = String(item.previewText).slice(0, 260).split(/\s+/).reduce(function (out, word) {
                var last = out[out.length - 1] || '';
                if ((last + ' ' + word).length > 30) out.push(word); else out[out.length - 1] = last ? last + ' ' + word : word;
                return out;
            }, []);
            return '<div class="dfile-preview-page dpreview-content"><span class="dpreview-content-title">' + esc(item.name) + '</span><div>' + lines.slice(0, 6).map(function (line) { return '<i>' + esc(line) + '</i>'; }).join('') + '</div></div>';
        }
        if (isVideoFile(item) && item.dataUrl) {
            return '<div class="dfile-preview-video-wrap"><video class="dfile-preview-video" src="' + esc(item.dataUrl) + '" muted preload="metadata" playsinline></video></div>';
        }
        if (isAudioFile(item)) {
            return '<div class="dfile-preview-audio">' + fileIconSvg(item.type, item.name) + '</div>';
        }
        return '<div class="dfile-preview-page dpreview-generic">' + fileIconSvg(item.type, item.name) + '</div>';
    }

    /* ---------------- rendering ---------------- */

    function renderCrumbs() {
        var el = $('driveCrumbs');
        if (!el) return;
        var html = '';
        if (state.shareCtx) {
            var shareCrumbs = [{ index: -1, name: 'Shared with me' }, { index: 0, name: state.shareCtx.title || 'Shared folder' }];
            (state.shareCtx.pathNames || []).forEach(function (name, idx) { shareCrumbs.push({ index: idx + 1, name: name }); });
            shareCrumbs.forEach(function (crumb, index) {
                if (index) html += '<span class="dcrumb-sep" aria-hidden="true">›</span>';
                var isCurrent = index === shareCrumbs.length - 1;
                html += '<button class="dcrumb' + (isCurrent ? ' current' : '') + '" data-share-crumb="' + crumb.index + '" title="' + esc(crumb.name) + '">' + esc(crumb.name) + '</button>';
            });
            el.innerHTML = DOMPurify.sanitize(html, { ALLOW_DATA_ATTR: true });
            el.querySelectorAll('[data-share-crumb]').forEach(function (b) {
                b.addEventListener('click', function () {
                    var idx = Number(b.getAttribute('data-share-crumb'));
                    if (idx < 0) { exitShareCtx(); state.view = 'shared'; setActiveNav('shared'); updateDriveUrl(true); switchPage(render); return; }
                    setSharePath(idx);
                });
            });
            return;
        }
        if (state.view === 'zip') {
            html += '<button class="dcrumb" data-crumb="root" title="My Drive">My Drive</button><span class="dcrumb-sep" aria-hidden="true">›</span>';
            var zipCrumbs = [{ id: '', name: zipBrowser.fileName || 'Archive' }];
            var builtPath = '';
            zipPathSegments(zipBrowser.path).forEach(function (part) {
                builtPath = builtPath ? builtPath + '/' + part : part;
                zipCrumbs.push({ id: builtPath, name: part });
            });
            if (zipBrowserStack.length) {
                var parentName = zipBrowserStack[zipBrowserStack.length - 1].fileName || 'Archive';
                html += '<button class="dcrumb dcrumb-back" data-zip-back title="Back to ' + esc(parentName) + '">‹ ' + esc(parentName) + '</button><span class="dcrumb-sep" aria-hidden="true">›</span>';
            }
            zipCrumbs.forEach(function (crumb, index) {
                if (index) html += '<span class="dcrumb-sep" aria-hidden="true">›</span>';
                var isCurrent = index === zipCrumbs.length - 1;
                html += '<button class="dcrumb' + (isCurrent ? ' current' : '') + '" data-zip-crumb="' + esc(crumb.id) + '" title="' + esc(crumb.name) + '">' + esc(crumb.name) + '</button>';
            });
        } else if (state.view === 'mydrive') {
            var path = folderPath(state.folderId);
            if (state.folderId) {
                var parentFolder = path.length > 1 ? path[path.length - 2] : null;
                var parentId = parentFolder ? parentFolder.id : 'root';
                html += '<button class="dcrumb dcrumb-back dcrumb-mobile-back" data-crumb="' + parentId + '" title="Back">‹</button>';
            }
            var crumbs = [{ id: 'root', name: 'My Drive', root: true }];
            path.forEach(function (folder) { crumbs.push({ id: folder.id, name: folder.name }); });
            var collapsed = crumbs.length > 6;
            if (collapsed) crumbs = [crumbs[0], { ellipsis: true }].concat(crumbs.slice(-5));
            for (var i = 0; i < crumbs.length; i++) {
                if (i) html += '<span class="dcrumb-sep" aria-hidden="true">›</span>';
                if (crumbs[i].ellipsis) {
                    html += '<span class="dcrumb-ellipsis" title="Earlier folders hidden" aria-label="Earlier folders hidden">...</span>';
                } else {
                    var isCurrent = i === crumbs.length - 1;
                    html += '<button class="dcrumb' + (isCurrent ? ' current' : '') + '" data-crumb="' + crumbs[i].id + '" title="' + esc(crumbs[i].name) + '">' + esc(crumbs[i].name) + '</button>';
                }
            }
        } else {
            var titles = { home: 'Home', shared: 'Shared with me', recent: 'Recent', starred: 'Starred', trash: 'Trash' };
            html += '<span class="dcrumb dcrumb-view current">' + (titles[state.view] || 'Drive') + '</span>';
        }
        el.innerHTML = DOMPurify.sanitize(html, { ALLOW_DATA_ATTR: true });
        el.querySelectorAll('[data-crumb]').forEach(function (b) {
            b.addEventListener('click', function () {
                state.view = 'mydrive';
                state.folderId = b.getAttribute('data-crumb') === 'root' ? null : b.getAttribute('data-crumb');
                setActiveNav('mydrive');
                updateDriveUrl(true);
                switchPage(render);
            });
        });
        el.querySelectorAll('[data-zip-crumb]').forEach(function (b) {
            b.addEventListener('click', function () {
                zipBrowser.path = b.getAttribute('data-zip-crumb') || '';
                clearDriveSelection();
                switchPage(render);
            });
        });
        el.querySelectorAll('[data-zip-back]').forEach(function (b) {
            b.addEventListener('click', function () {
                var previous = zipBrowserStack.pop();
                if (!previous) return;
                zipBrowser.fileId = previous.fileId;
                zipBrowser.fileName = previous.fileName;
                zipBrowser.path = previous.path;
                zipBrowser.loading = false;
                zipBrowser.error = '';
                clearDriveSelection();
                switchPage(render);
            });
        });
    }

    function folderIconHtml(item) {
        var src = FOLDER_ICONS[item.id];
        var gradientId = 'folderGradient-' + domSafeId(item.id);
        var folderColor = /^#[0-9a-f]{6}$/i.test(String(item.color || '')) ? item.color : '#f3b900';
        var svg = '<svg viewBox="0 0 160 110" aria-hidden="true">' +
            '<defs><linearGradient id="' + gradientId + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + shadeHex(folderColor, .34) + '"/><stop offset=".58" stop-color="' + folderColor + '"/><stop offset="1" stop-color="' + shadeHex(folderColor, -.12) + '"/></linearGradient></defs>' +
            '<path d="M12 27a9 9 0 0 1 9-9h43c5 0 8 2 11 5l10 11h63a9 9 0 0 1 9 9v48a9 9 0 0 1-9 9H21a9 9 0 0 1-9-9z" fill="' + shadeHex(folderColor, -.16) + '"/>' +
            '<path d="M12 36h51c6 0 9-2 13-6l9-9h63a9 9 0 0 1 9 9v61a9 9 0 0 1-9 9H21a9 9 0 0 1-9-9z" fill="url(#' + gradientId + ')" stroke="' + shadeHex(folderColor, -.2) + '" stroke-width="1.5"/>' +
            '<path d="M14 35h49c6 0 9-2 13-6l8-8" fill="none" stroke="rgba(255,255,255,.78)" stroke-width="2.5"/>' +
            '</svg>';
        if (src) {
            return svg + '<img class="dfolder-app-badge" src="' + src + '" alt="" aria-hidden="true">';
        }
        return svg;
    }

    function shareDotHTML(item) {
        return item && item._shareActive ? '<span class="drive-share-dot" title="Sharing is active" aria-label="Sharing is active"></span>' : '';
    }

    function cardHTML(item, isFolder) {
        if (isFolder) {
            return '<button class="dfolder-card" data-folder="' + item.id + '"' + ((isSuiteFolder(item) || item._sharedCtx) ? '' : ' draggable="true"') + '>' +
                '<span class="dfolder-icon">' + folderIconHtml(item) + shareDotHTML(item) + '</span>' +
                '<span class="dfolder-name">' + esc(item.name) + '</span>' +
                '</button>';
        }
        var m = TYPE_META[item.type] || TYPE_META.other;
        return '<div class="dfile-card" data-file="' + item.id + '"' + (item._sharedCtx ? '' : ' draggable="true"') + ' role="button" tabindex="0" aria-label="Open ' + esc(item.name) + '">' +
            '<div class="dfile-thumb dfile-thumb--' + esc(item.type || 'other') + '">' + filePreview(item) + typeBadge(item.type, item.name) +
                (item.starred ? starBadgeHTML() : '') + shareDotHTML(item) +
            '</div>' +
            '<div class="dfile-body"><div class="dfile-name">' + esc(item.name) + '</div>' +
            '<div class="dfile-meta">' + esc(m.label) + ' · ' + esc(item.size) + ' · ' + esc(item.modified) + '</div></div></div>';
    }

    function rowHTML(item, isFolder) {
        var m = isFolder ? null : (TYPE_META[item.type] || TYPE_META.other);
        if (isFolder) {
            var stats = folderStats(item.id);
            var folderIconSrc = FOLDER_ICONS[item.id];
            var iconHtml = folderIconSrc
                ? '<img class="drow-app-icon" src="' + folderIconSrc + '" alt="" aria-hidden="true">'
                : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
            var iconStyle = folderIconSrc ? '' : ' style="color:' + esc(item.color || '#8a8886') + '"';
            return '<div class="drow" data-folder="' + item.id + '"' + ((isSuiteFolder(item) || item._sharedCtx) ? '' : ' draggable="true"') + ' role="button" tabindex="0">' +
                '<span class="drow-name"><span class="drow-icon"' + iconStyle + '>' + iconHtml + '</span><span class="drow-label"><span class="drow-label-text">' + esc(item.name) + '</span>' + shareDotHTML(item) + '</span></span>' +
                '<span class="drow-meta">' + esc(stats.size) + '</span><span class="drow-meta">' + esc(stats.modified) + '</span></div>';
        }
        return '<div class="drow" data-file="' + item.id + '"' + (item._sharedCtx ? '' : ' draggable="true"') + ' role="button" tabindex="0">' +
            '<span class="drow-name"><span class="drow-icon" style="color:' + m.color + '">' + typeBadge(item.type, item.name) + '</span><span class="drow-label"><span class="drow-label-text">' + esc(item.name) + '</span>' + shareDotHTML(item) + '</span></span>' +
            '<span class="drow-meta">' + esc(m.label) + '</span>' +
            '<span class="drow-meta">' + esc(item.size) + '</span>' +
            '<span class="drow-meta">' + esc(fileCreated(item)) + '</span>' +
            '<span class="drow-meta">' + esc(item.modified || '—') + '</span></div>';
    }

    function section(title, innerHTML) {
        return '<section class="dsection"><h2 class="dsection-title">' + esc(title) + '</h2>' + innerHTML + '</section>';
    }

    function gridHTML(list) {
        return '<div class="dgrid">' + list.map(function (i) { return cardHTML(i, i.type === undefined); }).join('') + '</div>';
    }
    function listHTML(list, isFolderList) {
        var columns = isFolderList ? ['Name', 'Size (total)', 'Modified'] : ['Name', 'Type', 'Size', 'Created', 'Modified'];
        return '<div class="dlist ' + (isFolderList ? 'dlist-folders' : 'dlist-files') + '" data-list-kind="' + (isFolderList ? 'folders' : 'files') + '"><div class="drow drow-head">' +
            columns.map(function (label, index) {
                return '<span class="drow-cell drow-head-cell' + (index === 0 ? ' drow-name' : ' drow-meta') + '">' + label + (index < columns.length - 1 ? '<span class="dcol-resize" role="separator" aria-orientation="vertical" aria-label="Resize ' + label + ' column"></span>' : '') + '</span>';
            }).join('') + '</div>' +
            list.map(function (i) { return rowHTML(i, isFolderList); }).join('') + '</div>';
    }
    function layoutHTML(list) { return state.layout === 'list' ? listHTML(list, false) : gridHTML(list); }
    function folderLayoutHTML(list) {
        return state.layout === 'list' ? listHTML(list, true) :
            '<div class="dfolder-grid">' + list.map(function (folder) { return cardHTML(folder, true); }).join('') + '</div>';
    }

    function emptyHTML(title, text, image) {
        var img = image ? '<img class="dempty-img" src="' + esc(image) + '" alt="" aria-hidden="true">' : '';
        return '<div class="dempty">' + img + '<h3>' + esc(title) + '</h3><p>' + esc(text) + '</p></div>';
    }

    var forcedHomeDaypart = null;
    var renderedHomeSkyPart = null;
    var renderedHomeSkyElement = null;

    function homeDaypart() {
        if (forcedHomeDaypart) return forcedHomeDaypart;
        var h = new Date().getHours();
        return h < 12 ? 'morning' : (h < 18 ? 'afternoon' : 'evening');
    }

    window.driveDaypart = function (part) {
        var valid = ['morning', 'afternoon', 'evening'];
        if (part === undefined || part === null) forcedHomeDaypart = null;
        else if (valid.indexOf(part) !== -1) forcedHomeDaypart = part;
        else { console.warn('driveDaypart: expected one of', valid); return; }
        updateHomeGreeting();
        buildHomeSky(homeDaypart());
        console.log('[drive] daypart =', homeDaypart(), '(forced=' + !!forcedHomeDaypart + ')');
    };

    function homeGreeting() {
        var part = homeDaypart();
        var base = part === 'morning' ? 'Good morning' : (part === 'afternoon' ? 'Good afternoon' : 'Good evening');
        var name = String(currentUserName || '').trim();
        var first = name && name !== 'Emerald user' ? name.split(/\s+/)[0] : '';
        return base + (first ? ', ' + first : '');
    }

    function updateHomeGreeting() {
        var el = document.querySelector('.dhome-hero h1');
        if (el) el.textContent = homeGreeting();
        var hero = document.querySelector('.dhome-hero');
        if (hero) hero.setAttribute('data-daypart', homeDaypart());
        var content = $('driveContent');
        if (content) content.setAttribute('data-daypart', homeDaypart());
        buildHomeSky(homeDaypart());
    }

    var SKY_STAR_TINTS = [
        ['#ffffff', 5], ['#e8f1ff', 3], ['#cfe0ff', 2], ['#fff4e2', 2], ['#ffd9a8', 1]
    ];

    function skyHexToRgba(hex, alpha) {
        var n = parseInt(hex.slice(1), 16);
        return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
    }

    function pickSkyStarTint() {
        var total = SKY_STAR_TINTS.reduce(function (sum, tint) { return sum + tint[1]; }, 0);
        var pick = (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * total;
        for (var i = 0; i < SKY_STAR_TINTS.length; i++) {
            pick -= SKY_STAR_TINTS[i][1];
            if (pick <= 0) return SKY_STAR_TINTS[i][0];
        }
        return SKY_STAR_TINTS[0][0];
    }

    function skyStarPosition() {
        var x = (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 100;
        if ((crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) < .7) {
            var centre = 46 - x * .34;
            var spread = 13 + (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 11;
            var offset = 1 - (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 2;
            return { x: x, y: Math.max(-2, Math.min(58, centre - offset * spread)) };
        }
        return { x: x, y: (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 58 };
    }

    function buildHomeSky(part) {
        var sky = document.querySelector('.dhome-hero .su-sky');
        if (!sky) return;
        if (renderedHomeSkyElement === sky && renderedHomeSkyPart === part) return;
        var previousSky = renderedHomeSkyElement;
        var sameDaypart = renderedHomeSkyPart === part;
        renderedHomeSkyElement = sky;
        renderedHomeSkyPart = part;
        sky.innerHTML = '';
        if (sameDaypart && previousSky) {
            Array.prototype.forEach.call(previousSky.childNodes, function (node) {
                sky.appendChild(node.cloneNode(true));
            });
            return;
        }
        if (part === 'morning') {
            var rays = document.createElement('div');
            rays.className = 'su-rays';
            var angle = 4;
            for (var r = 0; r < 9; r++) {
                var ray = document.createElement('i');
                ray.className = 'su-ray';
                angle += 5 + (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 9;
                var edge = 1 - Math.abs(r / 8 - .5) * 1.5;
                ray.style.transform = 'rotate(' + angle.toFixed(1) + 'deg)';
                ray.style.setProperty('--w', (40 + (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 64 * Math.max(.45, edge)).toFixed(0) + 'px');
                ray.style.setProperty('--blur', (12 + (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 18).toFixed(1) + 'px');
                ray.style.setProperty('--dur', (7 + (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 7).toFixed(2) + 's');
                ray.style.setProperty('--delay', ((crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 6).toFixed(2) + 's');
                rays.appendChild(ray);
            }
            sky.appendChild(rays);
            return;
        }
        if (part !== 'evening') return;

        var fragment = document.createDocumentFragment();
        for (var s = 0; s < 78; s++) {
            var star = document.createElement('i');
            star.className = 'su-star';
            var size = 1 + secureRandomInt(4);
            if (size >= 3) star.classList.add('big');
            var tint = pickSkyStarTint();
            var pos = skyStarPosition();
            star.style.width = size.toFixed(1) + 'px';
            star.style.height = size.toFixed(1) + 'px';
            star.style.setProperty('--tint', tint);
            if (size >= 3) star.style.setProperty('--glow', skyHexToRgba(tint, .55));
            star.style.left = pos.x.toFixed(2) + '%';
            star.style.top = pos.y.toFixed(2) + '%';
            star.style.setProperty('--dur', (2.4 + (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 4.2).toFixed(2) + 's');
            star.style.setProperty('--delay', ((crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 5).toFixed(2) + 's');
            fragment.appendChild(star);
        }
        for (var shootIndex = 0; shootIndex < 2; shootIndex++) {
            var shooting = document.createElement('i');
            shooting.className = 'su-shooting';
            shooting.style.animationDelay = (2 + (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 7 + shootIndex * 5).toFixed(2) + 's';
            fragment.appendChild(shooting);
        }
        sky.appendChild(fragment);
    }

    function homeHeroHTML() {
        return '<section class="dhome-hero su-shell">' +
            '<div class="su-sky" aria-hidden="true"></div>' +
            '<div class="dhome-hero-copy">' +
                '<h1>' + esc(homeGreeting()) + '</h1>' +
                '<p>Your files are right where you need them. Pick up a recent project or make something new.</p>' +
            '</div>' +
        '</section>';
    }

    function render() {
        var box = $('driveContent');
        if (!box) return;
        clearDriveSelection();
        setActiveNav(state.view);
        var html = '';
        var q = state.search;

        if (state.shareCtx) {
            html += sharedBrowserHTML();
        } else if (state.view === 'home') {
            var recent = sortList(filterSearch(files.filter(function (f) { return !f.trashed; }))).slice(0, 4);
            if (q) {
                var all = filterSearch(files.filter(function (f) { return !f.trashed; }));
                html += all.length ? layoutHTML(all) : emptyHTML('No results', 'Nothing matches your search.', '/assets/images/nofilefound.webp');
            } else {
                html += homeHeroHTML();
                var suggested = recent.slice(0, 3);
                if (suggested.length) html += section('Suggested', layoutHTML(suggested));
                if (recent.length) html += section('Recent files', layoutHTML(recent));
                if (!recent.length) html += emptyHTML('Nothing here yet', 'Your recent files will appear here.', '/assets/images/nofileyet.webp');
            }
        } else if (state.view === 'zip') {
            if (zipBrowser.loading) {
                html = zipLoadingHTML();
            } else if (zipBrowser.error) {
                html += emptyHTML('Could not open this zip', zipBrowser.error, '/assets/images/nofilefound.webp');
            } else {
                var archive = zipArchiveCache[String(zipBrowser.fileId)];
                if (!archive) html += emptyHTML('Zip is unavailable', 'Open the zip file again to browse it.', '/assets/images/nofilefound.webp');
                else {
                    var zipItems = filterSearch(sortZipItems(zipChildItems(archive)));
                    var zipFolders = zipItems.filter(function (item) { return !!item.__zipDir; });
                    var zipFiles = zipItems.filter(function (item) { return !item.__zipDir; });
                    if (!zipItems.length) html += emptyHTML('This folder is empty', 'There are no files here.', '/assets/images/nofileyet.webp');
                    else {
                        if (zipFolders.length) html += section('Folders', folderLayoutHTML(zipFolders));
                        if (zipFiles.length) html += section('Files', layoutHTML(zipFiles));
                    }
                }
            }
        } else if (state.view === 'mydrive') {
            var foldersHere = filterSearch(childrenOf(state.folderId));
            var filesHere = sortList(filterSearch(filesIn(state.folderId)));
            if (!foldersHere.length && !filesHere.length) {
                html += emptyHTML('Nothing here yet', q ? 'No matches in this folder.' : 'This folder is empty.', q ? '/assets/images/nofilefound.webp' : '/assets/images/nofileyet.webp');
            } else {
                if (foldersHere.length) html += section('Folders', folderLayoutHTML(foldersHere));
                if (filesHere.length) html += section('Files', layoutHTML(filesHere));
            }
        } else if (state.view === 'shared') {
            html += sharedWithMeHTML();
        } else if (state.view === 'recent') {
            var rec = sortList(filterSearch(files.filter(function (f) { return !f.trashed; })));
            html += rec.length ? layoutHTML(rec) : emptyHTML(q ? 'No results' : 'No recent files', q ? 'Nothing matches your search.' : 'Open a file and it will show up here.', q ? '/assets/images/nofilefound.webp' : '/assets/images/nofileyet.webp');
        } else if (state.view === 'starred') {
            var st = sortList(filterSearch(files.filter(function (f) { return f.starred && !f.trashed; })));
            html += st.length ? layoutHTML(st) : emptyHTML(q ? 'No results' : 'No starred files', q ? 'Nothing matches your search.' : 'Star a file to pin it here.', q ? '/assets/images/nofilefound.webp' : '/assets/images/nofileyet.webp');
        } else if (state.view === 'trash') {
            html += '<div class="dtrash-banner"><span class="dtrash-banner-icon" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span><span>Items in trash are deleted forever after 30 days.</span></div>';
            var tr = sortList(filterSearch(files.filter(function (f) { return f.trashed; })).concat(folders.filter(function (f) { return f.trashed; })));
            html += tr.length ? gridHTML(tr) : emptyHTML(q ? 'No results' : 'Trash is empty', q ? 'Nothing matches your search.' : 'Deleted files appear here for 30 days.', q ? '/assets/images/nofilefound.webp' : '/assets/images/nofileyet.webp');
        }

        var sanitizedBoxHtml = DOMPurify.sanitize(String(html || ''));
        var parsedBoxHtml = new DOMParser().parseFromString(sanitizedBoxHtml, 'text/html');
        box.replaceChildren();
        while (parsedBoxHtml.body.firstChild) box.appendChild(parsedBoxHtml.body.firstChild);
        box.removeAttribute('aria-busy');
        renderPdfThumbnails(box);
        updateDriveStorage();
        updateHomeGreeting();
        if (state.view === 'home' && !state.search) buildHomeSky(homeDaypart());
        bindContent();
        renderCrumbs();
        applyLayout();
        hydrateVisibleThumbnails().catch(function () {});
    }

    function bindContent() {
        var box = $('driveContent');
        box.querySelectorAll('[data-folder]').forEach(function (n) {
            n.addEventListener('click', function (event) {
                var folderId = n.getAttribute('data-folder');
                if (state.shareCtx) { sharedFolderClicked(folderId); return; }
                if (handleSelectionModifier(event, 'folder', folderId)) return;
                clearDriveSelection();
                if (state.view === 'zip' && String(folderId).indexOf(ZIP_DIR_PREFIX) === 0) {
                    zipBrowser.path = zipDecodedId(folderId, ZIP_DIR_PREFIX);
                    switchPage(render);
                    return;
                }
                selectedDriveItem = folders.find(function (f) { return String(f.id) === folderId; }) || null;
                state.view = 'mydrive';
                state.folderId = folderId;
                setActiveNav('mydrive');
                updateDriveUrl(true);
                switchPage(render);
            });
        });
        box.querySelectorAll('[data-file]').forEach(function (n) {
            n.addEventListener('click', function (event) {
                var fileId = n.getAttribute('data-file');
                if (state.shareCtx) { sharedFileClicked(fileId); return; }
                if (handleSelectionModifier(event, 'file', fileId)) return;
                clearDriveSelection();
                if (state.view === 'zip' && String(fileId).indexOf(ZIP_FILE_PREFIX) === 0) { openZipEntry(fileId); return; }
                var file = files.find(function (f) { return String(f.id) === fileId; });
                if (file) { selectedDriveItem = file; openDriveFile(file); }
            });
            n.addEventListener('keydown', function (event) {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    var fileId = n.getAttribute('data-file');
                    if (state.shareCtx) { sharedFileClicked(fileId); return; }
                    if (state.view === 'zip' && String(fileId).indexOf(ZIP_FILE_PREFIX) === 0) { openZipEntry(fileId); return; }
                    var file = files.find(function (f) { return String(f.id) === fileId; });
                    if (file) openDriveFile(file);
                }
            });
        });
        box.querySelectorAll('[data-share-member]').forEach(function (n) {
            n.addEventListener('click', function () {
                enterSharedFromMember(n.getAttribute('data-share-member'));
            });
            n.addEventListener('keydown', function (event) {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    enterSharedFromMember(n.getAttribute('data-share-member'));
                }
            });
        });
    }

    /* ---------------- multi-select ---------------- */

    function driveItemKey(kind, id) { return kind + ':' + String(id); }

    function findDriveItemBySelection(kind, id) {
        if (kind === 'folder') return folders.find(function (folder) { return String(folder.id) === String(id); }) || null;
        return files.find(function (file) { return String(file.id) === String(id); }) || null;
    }

    function syncSelectionClasses() {
        var box = $('driveContent');
        if (!box) return;
        var selected = Object.create(null);
        selectionState.items.forEach(function (entry) { selected[entry.key] = true; });
        box.querySelectorAll('[data-file],[data-folder]').forEach(function (node) {
            var isFolder = node.hasAttribute('data-folder');
            var kind = isFolder ? 'folder' : 'file';
            var id = isFolder ? node.getAttribute('data-folder') : node.getAttribute('data-file');
            var isSelected = !!selected[driveItemKey(kind, id)];
            node.classList.toggle('is-selected', isSelected);
            if (node.tagName === 'BUTTON' || node.getAttribute('role') === 'button') node.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
        });
    }

    function clearDriveSelection() {
        if (!selectionState.items.length && !selectionState.anchor) return;
        selectionState.items = [];
        selectionState.anchor = null;
        syncSelectionClasses();
    }

    function addSelectionEntry(map, kind, id) {
        var key = driveItemKey(kind, id);
        if (!map[key]) map[key] = { key: key, kind: kind, id: String(id) };
    }

    function commitSelection(map) {
        selectionState.items = Object.keys(map).map(function (key) { return map[key]; });
        syncSelectionClasses();
    }

    function toggleDriveSelection(kind, id, additive) {
        var key = driveItemKey(kind, id);
        var map = Object.create(null);
        if (additive) selectionState.items.forEach(function (entry) { map[entry.key] = entry; });
        if (map[key]) delete map[key];
        else addSelectionEntry(map, kind, id);
        selectionState.anchor = { kind: kind, id: String(id) };
        commitSelection(map);
    }

    function selectDriveRange(kind, id, additive) {
        var box = $('driveContent');
        var anchor = selectionState.anchor;
        if (!box || !anchor) { toggleDriveSelection(kind, id, additive); return; }
        var nodes = Array.prototype.slice.call(box.querySelectorAll('[data-file],[data-folder]'));
        var fromIndex = -1, toIndex = -1;
        nodes.forEach(function (node, index) {
            var nodeKind = node.hasAttribute('data-folder') ? 'folder' : 'file';
            var nodeId = nodeKind === 'folder' ? node.getAttribute('data-folder') : node.getAttribute('data-file');
            if (nodeKind === anchor.kind && String(nodeId) === String(anchor.id)) fromIndex = index;
            if (nodeKind === kind && String(nodeId) === String(id)) toIndex = index;
        });
        if (fromIndex === -1 || toIndex === -1) { toggleDriveSelection(kind, id, additive); return; }
        var map = Object.create(null);
        if (additive) selectionState.items.forEach(function (entry) { map[entry.key] = entry; });
        var start = Math.min(fromIndex, toIndex), end = Math.max(fromIndex, toIndex);
        for (var i = start; i <= end; i++) {
            var node = nodes[i];
            var nodeKind = node.hasAttribute('data-folder') ? 'folder' : 'file';
            var nodeId = nodeKind === 'folder' ? node.getAttribute('data-folder') : node.getAttribute('data-file');
            addSelectionEntry(map, nodeKind, nodeId);
        }
        commitSelection(map);
    }

    function handleSelectionModifier(event, kind, id) {
        if (state.view === 'zip') return false;
        if (!(event.metaKey || event.ctrlKey || event.shiftKey)) return false;
        event.preventDefault();
        event.stopPropagation();
        if (event.shiftKey) selectDriveRange(kind, id, event.metaKey || event.ctrlKey);
        else toggleDriveSelection(kind, id, event.metaKey || event.ctrlKey);
        return true;
    }

    function selectionEntriesInBox(box) {
        if (!box) return [];
        return Array.prototype.slice.call(box.querySelectorAll('[data-file],[data-folder]')).map(function (node) {
            var isFolder = node.hasAttribute('data-folder');
            return { node: node, kind: isFolder ? 'folder' : 'file', id: isFolder ? node.getAttribute('data-folder') : node.getAttribute('data-file') };
        });
    }

    function bindMarqueeSelection() {
        var box = $('driveContent');
        var host = document.querySelector('.drive-main') || box;
        if (!box || !host) return;

        function finishMarquee() {
            document.removeEventListener('pointermove', moveMarquee);
            document.removeEventListener('pointerup', finishMarquee);
            document.removeEventListener('pointercancel', finishMarquee);
            document.body.classList.remove('drive-selecting');
            if (!marqueeDrag) return;
            var drag = marqueeDrag;
            marqueeDrag = null;
            if (drag.rect && drag.rect.parentNode) drag.rect.remove();
            if (!drag.active) {
                if (!drag.additive) clearDriveSelection();
                return;
            }
            if (!selectionState.items.length && !drag.additive) clearDriveSelection();
            else if (selectionState.items.length) selectionState.anchor = { kind: selectionState.items[0].kind, id: selectionState.items[0].id };
        }

        function moveMarquee(event) {
            if (!marqueeDrag) return;
            var dx = event.clientX - marqueeDrag.startX;
            var dy = event.clientY - marqueeDrag.startY;
            if (!marqueeDrag.active) {
                if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
                marqueeDrag.active = true;
                document.body.classList.add('drive-selecting');
                var rectangle = document.createElement('div');
                rectangle.className = 'drive-select-box';
                document.body.appendChild(rectangle);
                marqueeDrag.rect = rectangle;
            }
            event.preventDefault();
            var left = Math.min(marqueeDrag.startX, event.clientX);
            var top = Math.min(marqueeDrag.startY, event.clientY);
            var right = Math.max(marqueeDrag.startX, event.clientX);
            var bottom = Math.max(marqueeDrag.startY, event.clientY);
            marqueeDrag.rect.style.left = left + 'px';
            marqueeDrag.rect.style.top = top + 'px';
            marqueeDrag.rect.style.width = (right - left) + 'px';
            marqueeDrag.rect.style.height = (bottom - top) + 'px';
            var map = Object.create(null);
            if (marqueeDrag.additive) selectionState.items.forEach(function (entry) { map[entry.key] = entry; });
            selectionEntriesInBox($('driveContent')).forEach(function (entry) {
                var rect = entry.node.getBoundingClientRect();
                if (rect.right >= left && rect.left <= right && rect.bottom >= top && rect.top <= bottom) addSelectionEntry(map, entry.kind, entry.id);
            });
            selectionState.items = Object.keys(map).map(function (key) { return map[key]; });
            syncSelectionClasses();
        }

        host.addEventListener('pointerdown', function (event) {
            if (event.button !== 0 || event.pointerType === 'touch' || state.view === 'zip') return;
            var target = event.target;
            if (!target || !target.closest) return;
            if (target.closest('[data-file],[data-folder],[data-crumb],button,a,img,input,select,textarea,.dcol-resize,.dchip,.drow-head')) return;
            var bounds = host.getBoundingClientRect();
            if (event.clientX > bounds.left + host.clientWidth || event.clientY > bounds.top + host.clientHeight) return;
            if (document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) document.activeElement.blur();
            if (marqueeDrag) finishMarquee();
            marqueeDrag = {
                startX: event.clientX,
                startY: event.clientY,
                additive: !!(event.metaKey || event.ctrlKey || event.shiftKey),
                active: false,
                rect: null
            };
            document.body.classList.add('drive-selecting');
            document.addEventListener('pointermove', moveMarquee);
            document.addEventListener('pointerup', finishMarquee);
            document.addEventListener('pointercancel', finishMarquee);
        });

        document.addEventListener('keydown', function (event) {
            if (event.key !== 'Escape') return;
            if (marqueeDrag) { finishMarquee(); clearDriveSelection(); }
            else if (selectionState.items.length) clearDriveSelection();
        });

        window.addEventListener('blur', function () { if (marqueeDrag) finishMarquee(); });
    }

    async function downloadDriveSelection() {
        var selected = selectionState.items.slice();
        if (!selected.length) return;
        if (selected.length === 1) {
            var onlyItem = findDriveItemBySelection(selected[0].kind, selected[0].id);
            if (!onlyItem) return;
            if (selected[0].kind === 'folder') await downloadFolder(onlyItem);
            else await downloadFile(onlyItem);
            return;
        }
        try {
            if (window.showToast) window.showToast('Preparing zip…');
            var entries = [];
            selected.forEach(function (entry) {
                var item = findDriveItemBySelection(entry.kind, entry.id);
                if (!item) return;
                if (entry.kind === 'folder') entries = entries.concat(collectFolderEntries(item.id, ''));
                else entries.push({ type: 'file', path: sanitizeZipPathPart(suiteDownloadName(item)), file: item });
            });
            if (!entries.length) { if (window.showToast) window.showToast('Nothing to download.'); return; }
            var blob = await createZip(entries);
            saveDownload(blob, 'EmeraldNetwork-selection', '.zip');
            clearDriveSelection();
        } catch (error) {
            console.error('[Drive] selection zip failed', error);
            if (window.showToast) window.showToast(error.message || 'Could not download the selected items.');
        }
    }

    // Permanently delete a set of Drive selection entries. Native files must
    // be tombstoned even if their content was never downloaded locally,
    // otherwise the union-merged file index pulls them straight back.
    async function purgeDriveEntries(entries) {
        var processed = Object.create(null);
        for (var entryIndex = 0; entryIndex < entries.length; entryIndex++) {
            var entry = entries[entryIndex];
            var item = findDriveItemBySelection(entry.kind, entry.id);
            if (!item) continue;
            var targets = entry.kind === 'folder' ? folderContents(item.id) : [item];
            var folderIds = [];
            for (var targetIndex = 0; targetIndex < targets.length; targetIndex++) {
                var target = targets[targetIndex];
                var key = target.driveKey || target.id;
                if (processed[key]) continue;
                processed[key] = true;
                delete trashMap[key];
                removedTrashKeys[key] = true;
                if (target.type === undefined) { folderIds.push(target.id); removedFolderIds[target.id] = true; removedDriveFlagKeys[key] = true; delete dirtyDriveFlags[key]; continue; }
                if (target.externalApp) await hardDeleteSuiteFile(target);
                else await deleteDriveContentKey(target.id);
                removedDriveFlagKeys[key] = true;
                delete dirtyDriveFlags[key];
                files = files.filter(function (file) { return file !== target; });
            }
            if (folderIds.length) folders = folders.filter(function (folder) { return folderIds.indexOf(folder.id) === -1; });
        }
        await saveDriveData();
    }

    // Newest known trash timestamp for an item. The same instant is kept in
    // up to three places (inline record, per-file flags key, legacy shared
    // trash map) and they can disagree across devices/legacy data, so take
    // the max: purging a little late is safe, purging early is not. Returns
    // 0 when no source has a timestamp (legacy items) — those are left
    // alone rather than deleted at an unknown age.
    function resolvedTrashedAt(item) {
        if (!item) return 0;
        var key = item.driveKey || item.id;
        if (!key) return 0;
        var flags = flagsMap[key] || {};
        return Math.max(Number(item.trashedAt) || 0, Number(flags.trashedAt) || 0, Number(trashMap[key]) || 0);
    }

    // Permanently purge every trashed item older than TRASH_RETENTION_MS.
    // Runs after Drive data loads (init and sync-triggered reloads), so an
    // item trashed on another device 30+ days ago is deleted on the next
    // Drive visit here. Reuses purgeDriveEntries so folder cascades and
    // content/flag tombstones behave exactly like manual "Delete forever"
    // (including Suite items via hardDeleteSuiteFile). Also sweeps expired
    // trash-map keys whose item record no longer exists, so their content
    // keys do not leak forever. Returns the number of top-level items purged.
    async function purgeExpiredTrash() {
        if (trashPurgeInFlight) return trashPurgeInFlight;
        trashPurgeInFlight = (async function () {
            try {
                if (!_driveDataLoaded) return 0;
                var cutoff = Date.now() - TRASH_RETENTION_MS;
                var entries = [];
                var seen = Object.create(null);
                function consider(kind, item) {
                    if (!item || !item.trashed) return;
                    var at = resolvedTrashedAt(item);
                    if (!at || at > cutoff) return;
                    var dedupeKey = kind + ':' + item.id;
                    if (seen[dedupeKey]) return;
                    seen[dedupeKey] = true;
                    entries.push({ kind: kind, id: String(item.id) });
                }
                // Folders first: purging a folder cascades to its contents.
                folders.forEach(function (folder) {
                    if (isSuiteFolder(folder)) return;
                    consider('folder', folder);
                });
                files.forEach(function (file) { consider('file', file); });

                // Orphaned trash entries: expired timestamp in the legacy
                // map but no file/folder record anymore. Skip keys whose
                // item exists but was restored (authoritative per-file flag
                // says trashed:false) — those are handled above, and their
                // contents must never be touched.
                var liveKeys = Object.create(null);
                folders.forEach(function (folder) { if (folder && folder.id) liveKeys[folder.id] = true; });
                files.forEach(function (file) { var k = file && (file.driveKey || file.id); if (k) liveKeys[k] = true; });
                var orphanKeys = [];
                Object.keys(trashMap).forEach(function (key) {
                    var at = Number(trashMap[key]) || 0;
                    if (!at || at > cutoff || liveKeys[key]) return;
                    var flags = flagsMap[key];
                    if (flags && Object.prototype.hasOwnProperty.call(flags, 'trashed') && !flags.trashed) return;
                    orphanKeys.push(key);
                });

                if (!entries.length && !orphanKeys.length) return 0;

                if (entries.length) await purgeDriveEntries(entries);

                if (orphanKeys.length) {
                    for (var oi = 0; oi < orphanKeys.length; oi++) {
                        var orphanKey = orphanKeys[oi];
                        delete trashMap[orphanKey];
                        removedTrashKeys[orphanKey] = true;
                        removedDriveFlagKeys[orphanKey] = true;
                        delete dirtyDriveFlags[orphanKey];
                        var colon = orphanKey.indexOf(':');
                        var appType = colon > 0 ? orphanKey.slice(0, colon) : '';
                        if (appType === 'docs' || appType === 'notes' || appType === 'slides' || appType === 'sheets') {
                            await hardDeleteSuiteFile({ id: orphanKey.slice(colon + 1), appType: appType, externalApp: true });
                        } else {
                            // Native file id (or a folder id, whose content
                            // key never existed — deleting it is a no-op).
                            await deleteDriveContentKey(orphanKey);
                        }
                    }
                    await saveDriveData();
                }

                if (entries.length && window.showToast) {
                    window.showToast('Permanently deleted ' + entries.length + (entries.length === 1 ? ' expired item' : ' expired items') + ' from Trash.');
                }
                return entries.length;
            } catch (error) {
                console.warn('[Drive] Expired trash purge failed', error);
                return 0;
            } finally {
                trashPurgeInFlight = null;
            }
        })();
        return trashPurgeInFlight;
    }

    async function trashDriveSelection() {
        var selected = selectionState.items.slice();
        if (!selected.length) return;
        var eligible = selected.filter(function (entry) {
            var item = findDriveItemBySelection(entry.kind, entry.id);
            return item && !item.trashed && !(entry.kind === 'folder' && isSuiteFolder(item));
        });
        if (!eligible.length) { if (window.showToast) window.showToast('These items cannot be moved to trash.'); return; }
        var result = await showDriveModal({
            title: 'Move ' + eligible.length + (eligible.length === 1 ? ' item' : ' items') + ' to trash?',
            message: 'You can restore them from Drive Trash.',
            primaryLabel: 'Move to trash',
            danger: true,
            secondaryLabel: 'Delete forever',
            secondaryCallback: async function () {
                var toPurge = selected.filter(function (entry) {
                    var item = findDriveItemBySelection(entry.kind, entry.id);
                    return item && item.trashed;
                });
                if (!toPurge.length) { if (window.showToast) window.showToast('These items cannot be deleted forever.'); return; }
                var confirmed = await showDriveModal({
                    title: 'Delete forever ' + toPurge.length + (toPurge.length === 1 ? ' item' : ' items') + '?',
                    message: 'This permanently removes these items and cannot be undone.',
                    primaryLabel: 'Delete forever',
                    danger: true
                });
                if (!confirmed.confirmed) return;
                await purgeDriveEntries(toPurge);
                render();
                if (window.showToast) window.showToast('Permanently deleted ' + toPurge.length + (toPurge.length === 1 ? ' item' : ' items') + '.');
            }
        });
        if (!result.confirmed) return;
        var processed = Object.create(null);
        eligible.forEach(function (entry) {
            var item = findDriveItemBySelection(entry.kind, entry.id);
            if (!item) return;
            var targets = entry.kind === 'folder' ? folderContents(item.id) : [item];
            targets.forEach(function (target) {
                var key = target.driveKey || target.id;
                if (processed[key]) return;
                processed[key] = true;
                target.trashed = true;
                target.trashedAt = Date.now();
                trashMap[key] = target.trashedAt;
                dirtyTrashKeys[key] = true;
                touchFileMeta(target);
                markDriveFlags(target, ['trashed', 'trashedAt']);
                if (target.type === undefined) markFolder(target);
            });
            if (entry.kind === 'folder') { item.trashed = true; markFolder(item); }
        });
        clearDriveSelection();
        await saveDriveData();
        render();
        if (window.showToast) window.showToast('Moved ' + eligible.length + (eligible.length === 1 ? ' item' : ' items') + ' to trash.');
    }

    async function restoreSelection() {
        var selected = selectionState.items.slice();
        if (!selected.length) return;
        var toRestore = selected.filter(function (entry) {
            var item = findDriveItemBySelection(entry.kind, entry.id);
            return item && item.trashed;
        });
        if (!toRestore.length) { if (window.showToast) window.showToast('These items are not in trash.'); return; }
        var confirmed = await showDriveModal({
            title: 'Restore ' + toRestore.length + (toRestore.length === 1 ? ' item' : ' items') + ' from trash?',
            icon: 'restore',
            message: 'You can find them in Drive Trash.',
            primaryLabel: 'Restore',
            danger: false
        });
        if (!confirmed.confirmed) return;
        var processed = Object.create(null);
        toRestore.forEach(function (entry) {
            var item = findDriveItemBySelection(entry.kind, entry.id);
            if (!item) return;
            var targets = entry.kind === 'folder' ? folderContents(item.id) : [item];
            targets.forEach(function (target) {
                var key = target.driveKey || target.id;
                if (processed[key]) return;
                processed[key] = true;
                target.trashed = false;
                delete trashMap[key];
                removedTrashKeys[key] = true;
                touchFileMeta(target);
                markDriveFlags(target, ['trashed', 'trashedAt']);
                if (target.type === undefined) markFolder(target);
            });
            if (entry.kind === 'folder') { item.trashed = false; markFolder(item); }
        });
        await saveDriveData();
        render();
        if (window.showToast) window.showToast('Restored ' + toRestore.length + (toRestore.length === 1 ? ' item' : ' items') + ' from trash.');
    }

    async function purgeSelection() {
        var selected = selectionState.items.slice();
        if (!selected.length) return;
        var toPurge = selected.filter(function (entry) {
            var item = findDriveItemBySelection(entry.kind, entry.id);
            return item && item.trashed;
        });
        if (!toPurge.length) { if (window.showToast) window.showToast('These items cannot be deleted forever.'); return; }
        var confirmed = await showDriveModal({
            title: 'Delete forever ' + toPurge.length + (toPurge.length === 1 ? ' item' : ' items') + '?',
            message: 'This permanently removes these items and cannot be undone.',
            primaryLabel: 'Delete forever',
            danger: true
        });
        if (!confirmed.confirmed) return;
        await purgeDriveEntries(toPurge);
        render();
        if (window.showToast) window.showToast('Permanently deleted ' + toPurge.length + (toPurge.length === 1 ? ' item' : ' items') + '.');
    }

    async function openDriveFile(file) {
        if (!file) return;
        if (!file.externalApp) await ensureDriveFileContent(file);
        file.lastOpenedAt = Date.now();
        markDriveFlag(file, 'lastOpenedAt');
        saveDriveData().catch(function () {});
        if (isZipFile(file)) {
            openZipBrowser(file);
            return;
        }
        if (file.externalApp) {
            var urls = { doc: '/docs', note: '/notes', slide: '/slides', sheet: '/sheets' };
            var url = (urls[file.type] || '/') + '?owned=' + encodeURIComponent(file.id);
            var anchor = document.createElement('a');
            anchor.href = url;
            anchor.target = '_blank';
            anchor.rel = 'noopener noreferrer';
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            return;
        }
        previewDriveFile(file);
    }

    function wireDriveMediaPlayer(container, kind, src, name) {
        if (!container) return;
        container.innerHTML = '';
        function fmtTime(seconds) {
            if (!isFinite(seconds) || seconds < 0) return '0:00';
            var minutes = Math.floor(seconds / 60);
            var rest = Math.floor(seconds % 60);
            return minutes + ':' + (rest < 10 ? '0' : '') + rest;
        }
        var playSvg = '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
        var pauseSvg = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
        var volumeOnSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor" stroke="none"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
        var volumeOffSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor" stroke="none"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
        var fullscreenSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';

        if (kind === 'video') {
            var player = document.createElement('div');
            player.className = 'drive-video-player paused';
            var video = document.createElement('video');
            video.src = safeMediaSrc(src);
            video.preload = 'metadata';
            video.playsInline = true;
            video.muted = false;
            var bigPlay = document.createElement('div');
            bigPlay.className = 'vid-big-play';
            bigPlay.innerHTML = playSvg;
            var controls = document.createElement('div');
            controls.className = 'vid-controls';
            var progressWrap = document.createElement('div');
            progressWrap.className = 'vid-progress-wrap';
            var bufferBar = document.createElement('div');
            bufferBar.className = 'vid-buffer-bar';
            var progressBar = document.createElement('div');
            progressBar.className = 'vid-progress-bar';
            progressWrap.appendChild(bufferBar);
            progressWrap.appendChild(progressBar);
            var buttons = document.createElement('div');
            buttons.className = 'vid-btns';
            var playButton = document.createElement('button');
            playButton.className = 'vid-btn';
            playButton.type = 'button';
            playButton.innerHTML = playSvg;
            playButton.title = 'Play';
            var time = document.createElement('span');
            time.className = 'vid-time';
            time.textContent = '0:00 / 0:00';
            var spacer = document.createElement('div');
            spacer.className = 'vid-spacer';
            var volumeWrap = document.createElement('div');
            volumeWrap.className = 'vid-vol-wrap';
            var volumeButton = document.createElement('button');
            volumeButton.className = 'vid-btn';
            volumeButton.type = 'button';
            volumeButton.innerHTML = volumeOnSvg;
            volumeButton.title = 'Volume';
            var volumeSlider = document.createElement('input');
            volumeSlider.type = 'range';
            volumeSlider.className = 'vid-vol-slider';
            volumeSlider.min = '0';
            volumeSlider.max = '1';
            volumeSlider.step = '0.05';
            volumeSlider.value = '1';
            volumeWrap.appendChild(volumeButton);
            volumeWrap.appendChild(volumeSlider);
            var fullscreenButton = document.createElement('button');
            fullscreenButton.className = 'vid-btn';
            fullscreenButton.type = 'button';
            fullscreenButton.innerHTML = fullscreenSvg;
            fullscreenButton.title = 'Fullscreen';
            buttons.appendChild(playButton);
            buttons.appendChild(time);
            buttons.appendChild(spacer);
            buttons.appendChild(volumeWrap);
            buttons.appendChild(fullscreenButton);
            controls.appendChild(progressWrap);
            controls.appendChild(buttons);
            player.appendChild(video);
            player.appendChild(bigPlay);
            player.appendChild(controls);
            container.appendChild(player);

            function togglePlay() {
                if (video.paused) video.play(); else video.pause();
            }
            function updateState() {
                var paused = video.paused;
                player.classList.toggle('paused', paused);
                playButton.innerHTML = paused ? playSvg : pauseSvg;
                bigPlay.innerHTML = playSvg;
            }
            function updateTime() {
                var current = video.currentTime || 0;
                var duration = video.duration || 0;
                time.textContent = fmtTime(current) + ' / ' + fmtTime(duration);
                if (duration > 0) progressBar.style.width = (current / duration * 100) + '%';
            }
            function updateBuffer() {
                if (video.buffered.length > 0 && video.duration > 0) {
                    var end = video.buffered.end(video.buffered.length - 1);
                    bufferBar.style.width = (end / video.duration * 100) + '%';
                }
            }
            video.addEventListener('click', function (event) { event.stopPropagation(); togglePlay(); });
            bigPlay.addEventListener('click', function (event) { event.stopPropagation(); togglePlay(); });
            playButton.addEventListener('click', function (event) { event.stopPropagation(); togglePlay(); });
            video.addEventListener('play', updateState);
            video.addEventListener('pause', updateState);
            video.addEventListener('ended', updateState);
            video.addEventListener('timeupdate', updateTime);
            video.addEventListener('loadedmetadata', function () {
                updateTime();
                updateBuffer();
                if (!video.currentTime && video.duration) {
                    try { video.currentTime = Math.min(0.1, video.duration); } catch (_) {}
                }
            });
            video.addEventListener('progress', updateBuffer);
            progressWrap.addEventListener('click', function (event) {
                event.stopPropagation();
                var rect = progressWrap.getBoundingClientRect();
                var percent = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
                if (video.duration) video.currentTime = percent * video.duration;
            });
            volumeSlider.addEventListener('input', function (event) {
                event.stopPropagation();
                video.volume = parseFloat(volumeSlider.value);
                video.muted = video.volume === 0;
                volumeButton.innerHTML = video.muted || video.volume === 0 ? volumeOffSvg : volumeOnSvg;
            });
            volumeButton.addEventListener('click', function (event) {
                event.stopPropagation();
                video.muted = !video.muted;
                volumeButton.innerHTML = video.muted ? volumeOffSvg : volumeOnSvg;
                volumeSlider.value = video.muted ? '0' : String(video.volume);
            });
            fullscreenButton.addEventListener('click', function (event) {
                event.stopPropagation();
                if (document.fullscreenElement === player) {
                    if (document.exitFullscreen) document.exitFullscreen();
                } else if (player.requestFullscreen) {
                    player.requestFullscreen();
                } else if (player.webkitRequestFullscreen) {
                    player.webkitRequestFullscreen();
                }
            });
            [playButton, volumeButton, volumeSlider, fullscreenButton, progressWrap, bigPlay].forEach(function (element) {
                element.addEventListener('mousedown', function (event) { event.stopPropagation(); });
            });
            updateState();
        } else {
            var audioPlayer = document.createElement('div');
            audioPlayer.className = 'drive-audio-player';
            var art = document.createElement('div');
            art.className = 'aud-art';
            var artIcon = document.createElement('div');
            artIcon.className = 'aud-art-icon';
            artIcon.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
            var wave = document.createElement('div');
            wave.className = 'aud-wave';
            for (var i = 0; i < 5; i++) wave.appendChild(document.createElement('span'));
            art.appendChild(artIcon);
            art.appendChild(wave);
            var audio = document.createElement('audio');
            audio.src = safeMediaSrc(src);
            audio.preload = 'metadata';
            var audioControls = document.createElement('div');
            audioControls.className = 'aud-controls';
            var audioProgressWrap = document.createElement('div');
            audioProgressWrap.className = 'aud-progress-wrap';
            var audioProgressBar = document.createElement('div');
            audioProgressBar.className = 'aud-progress-bar';
            audioProgressWrap.appendChild(audioProgressBar);
            var audioButtons = document.createElement('div');
            audioButtons.className = 'aud-btns';
            var audioPlayButton = document.createElement('button');
            audioPlayButton.className = 'aud-play-btn';
            audioPlayButton.type = 'button';
            audioPlayButton.innerHTML = playSvg;
            audioPlayButton.title = 'Play';
            var audioTime = document.createElement('span');
            audioTime.className = 'aud-time';
            audioTime.textContent = '0:00';
            var audioSpacer = document.createElement('div');
            audioSpacer.className = 'aud-spacer';
            var audioVolumeWrap = document.createElement('div');
            audioVolumeWrap.className = 'aud-vol-wrap';
            var audioVolumeButton = document.createElement('button');
            audioVolumeButton.className = 'aud-btn';
            audioVolumeButton.type = 'button';
            audioVolumeButton.innerHTML = volumeOnSvg;
            audioVolumeButton.title = 'Volume';
            var audioVolumeSlider = document.createElement('input');
            audioVolumeSlider.type = 'range';
            audioVolumeSlider.className = 'aud-vol-slider';
            audioVolumeSlider.min = '0';
            audioVolumeSlider.max = '1';
            audioVolumeSlider.step = '0.05';
            audioVolumeSlider.value = '1';
            audioVolumeWrap.appendChild(audioVolumeButton);
            audioVolumeWrap.appendChild(audioVolumeSlider);
            audioButtons.appendChild(audioPlayButton);
            audioButtons.appendChild(audioTime);
            audioButtons.appendChild(audioSpacer);
            audioButtons.appendChild(audioVolumeWrap);
            audioControls.appendChild(audioProgressWrap);
            audioControls.appendChild(audioButtons);
            audioPlayer.appendChild(art);
            audioPlayer.appendChild(audioControls);
            container.appendChild(audioPlayer);

            function updateAudioState() {
                audioPlayer.classList.toggle('paused', audio.paused);
                audioPlayer.classList.toggle('playing', !audio.paused);
                audioPlayButton.innerHTML = audio.paused ? playSvg : pauseSvg;
            }
            function updateAudioTime() {
                var current = audio.currentTime || 0;
                var duration = audio.duration || 0;
                audioTime.textContent = fmtTime(current) + (duration ? ' / ' + fmtTime(duration) : '');
                if (duration > 0) audioProgressBar.style.width = (current / duration * 100) + '%';
            }
            function updateAudioBuffer() {
                if (audio.buffered.length > 0 && audio.duration > 0) {
                    art.classList.add('is-buffering');
                }
            }
            audioPlayButton.addEventListener('click', function (event) { event.stopPropagation(); if (audio.paused) audio.play(); else audio.pause(); });
            audio.addEventListener('play', updateAudioState);
            audio.addEventListener('pause', updateAudioState);
            audio.addEventListener('ended', updateAudioState);
            audio.addEventListener('timeupdate', updateAudioTime);
            audio.addEventListener('loadedmetadata', function () { updateAudioTime(); updateAudioBuffer(); });
            audioProgressWrap.addEventListener('click', function (event) {
                event.stopPropagation();
                var rect = audioProgressWrap.getBoundingClientRect();
                var percent = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
                if (audio.duration) audio.currentTime = percent * audio.duration;
            });
            audioVolumeSlider.addEventListener('input', function (event) {
                event.stopPropagation();
                audio.volume = parseFloat(audioVolumeSlider.value);
                audio.muted = audio.volume === 0;
                audioVolumeButton.innerHTML = audio.muted || audio.volume === 0 ? volumeOffSvg : volumeOnSvg;
            });
            audioVolumeButton.addEventListener('click', function (event) {
                event.stopPropagation();
                audio.muted = !audio.muted;
                audioVolumeButton.innerHTML = audio.muted ? volumeOffSvg : volumeOnSvg;
                audioVolumeSlider.value = audio.muted ? '0' : String(audio.volume);
            });
            updateAudioState();
        }
    }

    async function previewDriveFile(file) {
        if (file && !file.externalApp) await ensureDriveFileContent(file);
        var bodyHtml = '';
        var mime = String(file.mimeType || '').toLowerCase();
        if (file.dataUrl && (/^image\//.test(mime) || file.type === 'image')) bodyHtml = '<div class="drive-preview-image-wrap"><img class="drive-preview-image" src="' + esc(file.dataUrl) + '" alt="' + esc(file.name) + '"></div>';
        else if (file.dataUrl && (file.type === 'pdf' || mime === 'application/pdf')) bodyHtml = '<div class="drive-pdf-document-preview is-loading" data-pdf-document="' + esc(file.id) + '" aria-label="All pages of ' + esc(file.name) + '"><span class="pdf-preview-sheen"></span><span class="pdf-preview-error">PDF preview could not be rendered</span></div>';
        else if (isAudioFile(file) && file.dataUrl) bodyHtml = '<div class="drive-preview-media"><div class="drive-media-player" data-drive-media="audio"></div><p class="drive-preview-media-name">' + esc(file.name) + '</p></div>';
        else if (isVideoFile(file) && file.dataUrl) bodyHtml = '<div class="drive-preview-media"><div class="drive-media-player" data-drive-media="video"></div><p class="drive-preview-media-name">' + esc(file.name) + '</p></div>';
        else if (isTextLikeFile(file)) {
            var previewText = file.previewText || previewTextFromDataUrl(file.dataUrl);
            if (previewText) {
                var pretty = previewText;
                if (/json/i.test(mime) || /\\.json$/i.test(file.name || '')) { try { pretty = JSON.stringify(JSON.parse(pretty), null, 2); } catch (_) {} }
                bodyHtml = '<pre class="drive-preview-text">' + esc(pretty.slice(0, 100000)) + '</pre>';
            } else bodyHtml = '<div class="drive-preview-other">' + fileIconSvg(file.type, file.name) + '<div><strong>' + esc(file.name) + '</strong><small>' + esc(file.mimeType || file.size || 'Preview is unavailable for this file type.') + '</small></div></div>';
        }
        else if (file.type === 'note' && file.previewText) bodyHtml = contentPageMarkup(file, 'note', true);
        else if (file.type === 'doc' && file.previewText) bodyHtml = contentPageMarkup(file, 'doc', true);
        else if (file.type === 'slide' && file.previewData) bodyHtml = slideDeckPreviewMarkup(file, 4, false);
        else if (file.type === 'sheet' && file.previewData) bodyHtml = '<div class="drive-sheet-large-preview">' + sheetPreviewMarkup(file) + '</div>';
        else if (file.previewText) {
            var previewText = String(file.previewText).slice(0, 5000);
            if (/json/i.test(file.mimeType || '') || /\.json$/i.test(file.name || '')) {
                try { previewText = JSON.stringify(JSON.parse(previewText), null, 2); } catch (_) {}
            }
            bodyHtml = '<pre class="drive-preview-text">' + esc(previewText) + '</pre>';
        }
        else {
            var decodedPreview = previewTextFromDataUrl(file.dataUrl);
            if (decodedPreview && isMostlyText(decodedPreview)) bodyHtml = '<pre class="drive-preview-text">' + esc(decodedPreview.slice(0, 100000)) + '</pre>';
            else bodyHtml = '<div class="drive-preview-other">' + fileIconSvg(file.type, file.name) + '<div><strong>' + esc(file.name) + '</strong><small>' + esc(file.mimeType || file.size || 'Preview is unavailable for this file type.') + '</small></div></div>';
        }
        showDriveModal({ title: file.name, bodyHtml: bodyHtml, preview: true });
        var mediaPlayer = $('driveModalBody') ? $('driveModalBody').querySelector('[data-drive-media]') : null;
        if (mediaPlayer) wireDriveMediaPlayer(mediaPlayer, mediaPlayer.getAttribute('data-drive-media'), file.dataUrl, file.name);
        if (file.type === 'pdf' || mime === 'application/pdf') renderPdfDocumentPreview(file, $('driveModalBody').querySelector('[data-pdf-document]'));
    }

    async function downloadFile(file) {
        if (!file) return;
        if (file.externalApp) {
            try {
                var blob, extension;
                if (file.appType === 'notes') {
                    var s = storage();
                    var records = s && s.getJSON ? await s.getJSON('emeraldcore.storage.suite.notes') : [];
                    var note = Array.isArray(records) && records.find(function (entry) { return String(entry && entry.id) === String(file.id); });
                    if (!note) throw new Error('Note data is not available on this device.');
                    var sanitizedNoteHtml = DOMPurify.sanitize(String(note.content || ''));
                    var parsedHolder = new DOMParser().parseFromString(sanitizedNoteHtml, 'text/html');
                    var holder = parsedHolder.body || parsedHolder.documentElement;
                    blob = new Blob([holder.innerText || holder.textContent || ''], { type: 'text/plain;charset=utf-8' });
                    extension = '.txt';
                } else if (file.appType === 'docs') {
                    var sDocs = storage();
                    var doc = sDocs && sDocs.getJSON ? await sDocs.getJSON('emeraldcore.storage.suite.docs.' + file.id) : null;
                    if (!doc || !window.EMDocx) throw new Error('Document exporter is unavailable.');
                    blob = await window.EMDocx.fromHtml(doc.content || '<p></p>', { title: doc.title || file.name, pageW: doc.pageSize && doc.pageSize.w, pageH: doc.pageSize && doc.pageSize.h, margins: doc.pageMargins || {} });
                    extension = '.docx';
                } else if (file.appType === 'slides') {
                    blob = await withSuiteFrame('/slides?owned=' + encodeURIComponent(file.id), async function (frameWindow) {
                        var app = frameWindow.slidesApp;
                        if (!app || !app.pres || String(app.pres.id) !== String(file.id)) throw new Error('Presentation is still loading.');
                        var exportBlob = await app.exportPPTX(true);
                        if (!exportBlob || typeof exportBlob.size !== 'number' || typeof exportBlob.slice !== 'function') throw new Error('Presentation export failed.');
                        return exportBlob;
                    });
                    extension = '.pptx';
                } else {
                    var sheetExport = await withSuiteFrame('/sheets?owned=' + encodeURIComponent(file.id), async function (frameWindow) {
                        if (!frameWindow.ZS || !frameWindow.ZS.exportBytes) throw new Error('Spreadsheet exporter is still loading.');
                        return frameWindow.ZS.exportBytes();
                    });
                    if (!sheetExport || typeof sheetExport === 'string' || !sheetExport.bytes) throw new Error('Spreadsheet export failed.');
                    blob = new Blob([sheetExport.bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
                    extension = '.xlsx';
                }
                saveDownload(blob, file.name, extension);
            } catch (error) { console.error('[Drive] export failed', error); if (window.showToast) window.showToast(error.message || 'Could not export this file.'); }
            return;
        }
        await ensureDriveFileContent(file);
        if (!file.dataUrl) return;
        var anchor = document.createElement('a');
        var safeDataUrl = safeDownloadUrl(file.dataUrl);
        if (!safeDataUrl) return;
        anchor.href = safeDataUrl;
        anchor.download = file.name;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
    }

    function sanitizeZipPathPart(value) {
        return String(value || 'item').replace(/[\\\\/:*?"<>|]/g, '_').trim() || 'item';
    }

    function suiteDownloadExtension(file) {
        if (!file.externalApp) return '';
        if (file.appType === 'notes') return '.txt';
        if (file.appType === 'docs') return '.docx';
        if (file.appType === 'slides') return '.pptx';
        if (file.appType === 'sheets') return '.xlsx';
        return '';
    }

    function suiteDownloadName(file) {
        var base = file.name || 'Untitled';
        var extension = suiteDownloadExtension(file);
        if (extension && !new RegExp('\\' + extension + '$', 'i').test(base)) return base + extension;
        return base;
    }

    async function suiteFileBytes(file) {
        if (file.appType === 'notes') {
            var noteStorage = storage();
            var records = noteStorage && noteStorage.getJSON ? await noteStorage.getJSON('emeraldcore.storage.suite.notes') : [];
            var note = Array.isArray(records) && records.find(function (entry) { return String(entry && entry.id) === String(file.id); });
            if ((!note || !note.content) && noteStorage && noteStorage.getJSON) {
                try {
                    var fullNote = await noteStorage.getJSON('emeraldcore.storage.suite.notes.' + file.id);
                    if (fullNote) note = fullNote;
                } catch (_) {}
            }
            var sanitizedNoteContent = DOMPurify.sanitize(String(note && note.content || ''));
            var parsedHolder = new DOMParser().parseFromString(sanitizedNoteContent, 'text/html');
            var holder = parsedHolder.body || parsedHolder.documentElement;
            return new TextEncoder().encode(holder.innerText || holder.textContent || '');
        }
        if (file.appType === 'docs') {
            var docStorage = storage();
            var doc = docStorage && docStorage.getJSON ? await docStorage.getJSON('emeraldcore.storage.suite.docs.' + file.id) : null;
            if (!doc || !window.EMDocx) throw new Error('Document exporter is unavailable.');
            var blob = await window.EMDocx.fromHtml(doc.content || '<p></p>', { title: doc.title || file.name, pageW: doc.pageSize && doc.pageSize.w, pageH: doc.pageSize && doc.pageSize.h, margins: doc.pageMargins || {} });
            return new Uint8Array(await blob.arrayBuffer());
        }
        if (file.appType === 'slides') {
            var slideBlob = await withSuiteFrame('/slides?owned=' + encodeURIComponent(file.id), async function (frameWindow) {
                var app = frameWindow.slidesApp;
                if (!app || !app.pres || String(app.pres.id) !== String(file.id)) throw new Error('Presentation is still loading.');
                var exported = await app.exportPPTX(true);
                if (!exported || typeof exported.size !== 'number' || typeof exported.slice !== 'function') throw new Error('Presentation export failed.');
                return exported;
            });
            return new Uint8Array(await slideBlob.arrayBuffer());
        }
        if (file.appType === 'sheets') {
            var sheetExport = await withSuiteFrame('/sheets?owned=' + encodeURIComponent(file.id), async function (frameWindow) {
                if (!frameWindow.ZS || !frameWindow.ZS.exportBytes) throw new Error('Spreadsheet exporter is still loading.');
                return frameWindow.ZS.exportBytes();
            });
            if (!sheetExport || typeof sheetExport === 'string' || !sheetExport.bytes) throw new Error('Spreadsheet export failed.');
            return new Uint8Array(sheetExport.bytes);
        }
        throw new Error('This file cannot be included in a zip.');
    }

    async function fileBytesForZip(file) {
        if (file.externalApp) return suiteFileBytes(file);
        await ensureDriveFileContent(file);
        if (!file.dataUrl) throw new Error(file.name + ' has no downloadable data.');
        return bytesFromBase64DataUrl(file.dataUrl).bytes;
    }

    function collectFolderEntries(folderId, prefix) {
        var folder = folders.find(function (entry) { return String(entry.id) === String(folderId); });
        var base = prefix ? prefix + '/' + sanitizeZipPathPart(folder ? folder.name : 'Folder') : sanitizeZipPathPart(folder ? folder.name : 'Folder');
        var entries = [{ type: 'dir', path: base + '/' }];
        childrenOf(folderId).forEach(function (child) {
            entries = entries.concat(collectFolderEntries(child.id, base));
        });
        files.filter(function (file) { return file.folder === folderId && !file.trashed; }).forEach(function (file) {
            entries.push({ type: 'file', path: base + '/' + sanitizeZipPathPart(suiteDownloadName(file)), file: file });
        });
        return entries;
    }

    function crc32(bytes) {
        var table = crc32.table;
        if (!table) {
            table = new Uint32Array(256);
            for (var i = 0; i < 256; i++) {
                var c = i;
                for (var j = 0; j < 8; j++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
                table[i] = c >>> 0;
            }
            crc32.table = table;
        }
        var crc = 0xFFFFFFFF;
        for (var index = 0; index < bytes.length; index++) crc = table[(crc ^ bytes[index]) & 0xFF] ^ (crc >>> 8);
        return (crc ^ 0xFFFFFFFF) >>> 0;
    }

    function concatUint8Arrays(parts) {
        var total = parts.reduce(function (sum, part) { return sum + part.length; }, 0);
        var output = new Uint8Array(total);
        var offset = 0;
        parts.forEach(function (part) { output.set(part, offset); offset += part.length; });
        return output;
    }

    async function createZip(entries) {
        var localParts = [];
        var centralParts = [];
        var offset = 0;
        var encoder = new TextEncoder();
        for (var i = 0; i < entries.length; i++) {
            var entry = entries[i];
            var nameBytes = encoder.encode(entry.path);
            var isDir = entry.type === 'dir';
            var data = isDir ? new Uint8Array(0) : await fileBytesForZip(entry.file);
            var checksum = crc32(data);
            var localHeader = new Uint8Array(30 + nameBytes.length);
            var localView = new DataView(localHeader.buffer);
            localView.setUint32(0, 0x04034b50, true);
            localView.setUint16(4, 20, true);
            localView.setUint16(6, 0, true);
            localView.setUint16(8, 0, true);
            localView.setUint16(10, 0, true);
            localView.setUint16(12, 0, true);
            localView.setUint32(14, checksum, true);
            localView.setUint32(18, data.length, true);
            localView.setUint32(22, data.length, true);
            localView.setUint16(26, nameBytes.length, true);
            localView.setUint16(28, 0, true);
            localHeader.set(nameBytes, 30);
            var centralHeader = new Uint8Array(46 + nameBytes.length);
            var centralView = new DataView(centralHeader.buffer);
            centralView.setUint32(0, 0x02014b50, true);
            centralView.setUint16(4, 20, true);
            centralView.setUint16(6, 20, true);
            centralView.setUint16(8, 0, true);
            centralView.setUint16(10, 0, true);
            centralView.setUint16(12, 0, true);
            centralView.setUint16(14, 0, true);
            centralView.setUint32(16, checksum, true);
            centralView.setUint32(20, data.length, true);
            centralView.setUint32(24, data.length, true);
            centralView.setUint16(28, nameBytes.length, true);
            centralView.setUint16(30, 0, true);
            centralView.setUint16(32, 0, true);
            centralView.setUint16(34, 0, true);
            centralView.setUint16(36, 0, true);
            centralView.setUint32(38, isDir ? (0x10 << 16) : 0, true);
            centralView.setUint32(42, offset, true);
            centralHeader.set(nameBytes, 46);
            localParts.push(localHeader, data);
            centralParts.push(centralHeader);
            offset += localHeader.length + data.length;
        }
        var centralDirectory = concatUint8Arrays(centralParts);
        var endRecord = new Uint8Array(22);
        var endView = new DataView(endRecord.buffer);
        endView.setUint32(0, 0x06054b50, true);
        endView.setUint16(4, 0, true);
        endView.setUint16(6, 0, true);
        endView.setUint16(8, entries.length, true);
        endView.setUint16(10, entries.length, true);
        endView.setUint32(12, centralDirectory.length, true);
        endView.setUint32(16, offset, true);
        endView.setUint16(20, 0, true);
        return new Blob([concatUint8Arrays(localParts), centralDirectory, endRecord], { type: 'application/zip' });
    }

    /* ---------------- zip archive reader ---------------- */

    var ZIP_LOCAL_SIGNATURE = 0x04034b50;
    var ZIP_CENTRAL_SIGNATURE = 0x02014b50;
    var ZIP_END_SIGNATURE = 0x06054b50;
    var ZIP64_END_SIGNATURE = 0x06064b50;
    var ZIP64_LOCATOR_SIGNATURE = 0x07064b50;
    var ZIP_DIR_PREFIX = 'zipdir:';
    var ZIP_FILE_PREFIX = 'zipfile:';

    var zipArchiveCache = Object.create(null);
    var zipBrowser = { fileId: null, fileName: '', path: '', loading: false, error: '' };
    var zipBrowserStack = [];

    function zipUint64(view, offset) {
        return view.getUint32(offset, true) + view.getUint32(offset + 4, true) * 4294967296;
    }

    function zipDecodeName(bytes) {
        try { return new TextDecoder('utf-8').decode(bytes); }
        catch (_) {
            var output = '';
            for (var i = 0; i < bytes.length; i++) output += String.fromCharCode(bytes[i]);
            return output;
        }
    }

    function zipFindEnd(view) {
        var min = Math.max(0, view.byteLength - 65557);
        for (var offset = view.byteLength - 22; offset >= min; offset--) {
            if (view.getUint32(offset, true) !== ZIP_END_SIGNATURE) continue;
            if (offset + 22 + view.getUint16(offset + 20, true) <= view.byteLength) return offset;
        }
        return -1;
    }

    function zipDirectoryInfo(view, endOffset) {
        var count = view.getUint16(endOffset + 10, true);
        var offset = view.getUint32(endOffset + 16, true);
        if (count === 0xffff || offset === 0xffffffff) {
            var locator = endOffset - 20;
            if (locator >= 0 && view.getUint32(locator, true) === ZIP64_LOCATOR_SIGNATURE) {
                var zip64Offset = zipUint64(view, locator + 8);
                if (zip64Offset + 56 <= view.byteLength && view.getUint32(zip64Offset, true) === ZIP64_END_SIGNATURE) {
                    count = zipUint64(view, zip64Offset + 32);
                    offset = zipUint64(view, zip64Offset + 48);
                }
            }
        }
        return { count: count, offset: offset };
    }

    function zipApplyExtraSizes(view, extraStart, extraLength, entry) {
        var pos = extraStart;
        var end = extraStart + extraLength;
        while (pos + 4 <= end) {
            var id = view.getUint16(pos, true);
            var size = view.getUint16(pos + 2, true);
            var data = pos + 4;
            if (id === 0x0001) {
                var at = data;
                if (entry.uncompressedSize === 0xffffffff) { entry.uncompressedSize = zipUint64(view, at); at += 8; }
                if (entry.compressedSize === 0xffffffff) { entry.compressedSize = zipUint64(view, at); at += 8; }
                if (entry.localOffset === 0xffffffff) entry.localOffset = zipUint64(view, at);
                break;
            }
            pos = data + size;
        }
    }

    function parseZipArchive(bytes) {
        var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        var endOffset = zipFindEnd(view);
        if (endOffset < 0) throw new Error('This does not look like a zip file.');
        var directory = zipDirectoryInfo(view, endOffset);
        var count = directory.count;
        var pos = directory.offset;
        if (!isFinite(count) || count < 0 || !isFinite(pos) || pos < 0 || pos >= view.byteLength) throw new Error('This zip file is damaged.');
        var entries = [];
        var dirs = Object.create(null);
        for (var index = 0; index < count; index++) {
            if (pos + 46 > view.byteLength || view.getUint32(pos, true) !== ZIP_CENTRAL_SIGNATURE) throw new Error('This zip file is damaged.');
            var entry = {
                method: view.getUint16(pos + 10, true),
                compressedSize: view.getUint32(pos + 20, true),
                uncompressedSize: view.getUint32(pos + 24, true),
                localOffset: view.getUint32(pos + 42, true)
            };
            var nameLength = view.getUint16(pos + 28, true);
            var extraLength = view.getUint16(pos + 30, true);
            var commentLength = view.getUint16(pos + 32, true);
            var attrs = view.getUint32(pos + 38, true);
            zipApplyExtraSizes(view, pos + 46 + nameLength, extraLength, entry);
            var name = zipDecodeName(bytes.subarray(pos + 46, pos + 46 + nameLength)).replace(/\\/g, '/').replace(/^\/+/, '');
            var normalized = name.replace(/\/$/, '');
            var isDirectory = /\/$/.test(name) || !!(attrs & 0x10) || !!((attrs >>> 16) & 0x4000);
            if (isDirectory) {
                if (normalized) dirs[normalized] = true;
            } else if (normalized) {
                var slash = normalized.lastIndexOf('/');
                while (slash > 0) { dirs[normalized.slice(0, slash)] = true; slash = normalized.lastIndexOf('/', slash - 1); }
                entry.path = normalized;
                entry.name = normalized.slice(normalized.lastIndexOf('/') + 1);
                entries.push(entry);
            }
            pos += 46 + nameLength + extraLength + commentLength;
        }
        return { bytes: bytes, entries: entries, dirs: dirs };
    }

    function bytesFromBase64DataUrl(dataUrl) {
        var text = String(dataUrl || '');
        var comma = text.indexOf(',');
        var header = comma >= 0 ? text.slice(0, comma) : '';
        var base64 = comma >= 0 ? text.slice(comma + 1) : text;
        var mimeMatch = header.match(/^data:([^;,]+)/i);
        var mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
        var binary = atob(base64.replace(/\s+/g, ''));
        var bytes = new Uint8Array(binary.length);
        for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        return { bytes: bytes, mime: mime };
    }

    async function bytesFromDataUrl(dataUrl) {
        return bytesFromBase64DataUrl(dataUrl).bytes;
    }

    async function loadZipArchive(file) {
        var id = String(file && file.id);
        if (zipArchiveCache[id]) return zipArchiveCache[id];
        var promise = (async function () {
            if (!file || !file.dataUrl) throw new Error('This zip file has no data on this device.');
            return parseZipArchive(await bytesFromDataUrl(file.dataUrl));
        }());
        zipArchiveCache[id] = promise;
        try {
            var result = await promise;
            zipArchiveCache[id] = result;
            return result;
        } catch (error) {
            delete zipArchiveCache[id];
            throw error;
        }
    }

    function ZipBitReader(bytes) {
        this.bytes = bytes;
        this.pos = 0;
        this.buffer = 0;
        this.bitCount = 0;
    }

    ZipBitReader.prototype.bits = function (count) {
        while (this.bitCount < count) {
            if (this.pos >= this.bytes.length) throw new Error('This zip file is incomplete.');
            this.buffer |= this.bytes[this.pos++] << this.bitCount;
            this.bitCount += 8;
        }
        var value = this.buffer & ((1 << count) - 1);
        this.buffer >>>= count;
        this.bitCount -= count;
        return value;
    };

    ZipBitReader.prototype.alignToByte = function () {
        this.buffer = 0;
        this.bitCount = 0;
    };

    function zipBuildHuffman(lengths) {
        var maxBits = 0;
        var index;
        for (index = 0; index < lengths.length; index++) if (lengths[index] > maxBits) maxBits = lengths[index];
        var counts = new Uint16Array(maxBits + 1);
        for (index = 0; index < lengths.length; index++) if (lengths[index]) counts[lengths[index]]++;
        var next = new Uint16Array(maxBits + 1);
        var code = 0;
        for (var bits = 1; bits <= maxBits; bits++) { code = (code + counts[bits - 1]) << 1; next[bits] = code; }
        var table = Object.create(null);
        for (index = 0; index < lengths.length; index++) {
            var length = lengths[index];
            if (length) table[length + ':' + (next[length]++)] = index;
        }
        return { table: table, maxBits: maxBits };
    }

    function zipDecodeSymbol(reader, huffman) {
        var code = 0;
        for (var length = 1; length <= huffman.maxBits; length++) {
            code = (code << 1) | reader.bits(1);
            var symbol = huffman.table[length + ':' + code];
            if (symbol !== undefined) return symbol;
        }
        throw new Error('This zip file has invalid compressed data.');
    }

    var ZIP_CODE_LENGTH_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
    var ZIP_LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
    var ZIP_LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
    var ZIP_DISTANCE_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
    var ZIP_DISTANCE_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
    var zipFixedTables = null;

    function zipGetFixedTables() {
        if (zipFixedTables) return zipFixedTables;
        var literalLengths = new Uint8Array(288);
        for (var i = 0; i <= 143; i++) literalLengths[i] = 8;
        for (i = 144; i <= 255; i++) literalLengths[i] = 9;
        for (i = 256; i <= 279; i++) literalLengths[i] = 7;
        for (i = 280; i <= 287; i++) literalLengths[i] = 8;
        var distanceLengths = new Uint8Array(30);
        for (i = 0; i < distanceLengths.length; i++) distanceLengths[i] = 5;
        zipFixedTables = { literal: zipBuildHuffman(literalLengths), distance: zipBuildHuffman(distanceLengths) };
        return zipFixedTables;
    }

    function zipReadDynamicTables(reader) {
        var literalCount = reader.bits(5) + 257;
        var distanceCount = reader.bits(5) + 1;
        var codeCount = reader.bits(4) + 4;
        var codeLengths = new Uint8Array(19);
        for (var i = 0; i < codeCount; i++) codeLengths[ZIP_CODE_LENGTH_ORDER[i]] = reader.bits(3);
        var codeTable = zipBuildHuffman(codeLengths);
        var lengths = new Uint8Array(literalCount + distanceCount);
        var index = 0;
        while (index < lengths.length) {
            var symbol = zipDecodeSymbol(reader, codeTable);
            if (symbol < 16) { lengths[index++] = symbol; continue; }
            var repeat = 0;
            var value = 0;
            if (symbol === 16) {
                if (!index) throw new Error('This zip file has invalid compressed data.');
                repeat = 3 + reader.bits(2);
                value = lengths[index - 1];
            } else if (symbol === 17) repeat = 3 + reader.bits(3);
            else if (symbol === 18) repeat = 11 + reader.bits(7);
            else throw new Error('This zip file has invalid compressed data.');
            while (repeat-- > 0 && index < lengths.length) lengths[index++] = value;
        }
        return {
            literal: zipBuildHuffman(lengths.subarray(0, literalCount)),
            distance: zipBuildHuffman(lengths.subarray(literalCount))
        };
    }

    function inflateRawFallback(input, expectedSize) {
        var reader = new ZipBitReader(input);
        var output = new Uint8Array(Math.max(1024, Math.min(Number(expectedSize) || 0, 268435456)));
        var outPos = 0;
        function ensure(required) {
            if (outPos + required <= output.length) return;
            var nextSize = Math.max(output.length * 2, outPos + required);
            var next = new Uint8Array(nextSize);
            next.set(output);
            output = next;
        }
        while (true) {
            var finalBlock = reader.bits(1);
            var blockType = reader.bits(2);
            if (blockType === 0) {
                reader.alignToByte();
                var storedLength = reader.bits(16);
                var storedInverse = reader.bits(16);
                if ((storedLength ^ 0xffff) !== storedInverse) throw new Error('This zip file has invalid compressed data.');
                ensure(storedLength);
                for (var i = 0; i < storedLength; i++) output[outPos++] = reader.bits(8);
            } else {
                var tables = blockType === 1 ? zipGetFixedTables() : (blockType === 2 ? zipReadDynamicTables(reader) : null);
                if (!tables) throw new Error('This zip file has invalid compressed data.');
                while (true) {
                    var symbol = zipDecodeSymbol(reader, tables.literal);
                    if (symbol < 256) { ensure(1); output[outPos++] = symbol; continue; }
                    if (symbol === 256) break;
                    var lengthIndex = symbol - 257;
                    if (lengthIndex < 0 || lengthIndex >= ZIP_LENGTH_BASE.length) throw new Error('This zip file has invalid compressed data.');
                    var length = ZIP_LENGTH_BASE[lengthIndex] + reader.bits(ZIP_LENGTH_EXTRA[lengthIndex]);
                    var distanceSymbol = zipDecodeSymbol(reader, tables.distance);
                    if (distanceSymbol >= ZIP_DISTANCE_BASE.length) throw new Error('This zip file has invalid compressed data.');
                    var distance = ZIP_DISTANCE_BASE[distanceSymbol] + reader.bits(ZIP_DISTANCE_EXTRA[distanceSymbol]);
                    if (distance > outPos) throw new Error('This zip file has invalid compressed data.');
                    ensure(length);
                    for (var copied = 0; copied < length; copied++) { output[outPos] = output[outPos - distance]; outPos++; }
                }
            }
            if (finalBlock) break;
        }
        return output.subarray(0, outPos);
    }

    async function inflateZipBytes(bytes, expectedSize) {
        if (typeof DecompressionStream === 'function') {
            try {
                var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
                var inflated = new Uint8Array(await new Response(stream).arrayBuffer());
                if (!expectedSize || inflated.length === expectedSize) return inflated;
            } catch (_) { }
        }
        return inflateRawFallback(bytes, expectedSize);
    }

    function zipLocalDataOffset(bytes, entry) {
        var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        if (entry.localOffset + 30 > view.byteLength || view.getUint32(entry.localOffset, true) !== ZIP_LOCAL_SIGNATURE) throw new Error('This zip file is damaged.');
        return entry.localOffset + 30 + view.getUint16(entry.localOffset + 26, true) + view.getUint16(entry.localOffset + 28, true);
    }

    async function readZipEntryBytes(archive, entry) {
        var start = zipLocalDataOffset(archive.bytes, entry);
        var compressed = archive.bytes.subarray(start, start + entry.compressedSize);
        if (compressed.length !== entry.compressedSize) throw new Error('This zip file is incomplete.');
        if (entry.method === 0) return compressed;
        if (entry.method === 8) return inflateZipBytes(compressed, entry.uncompressedSize);
        throw new Error('This file uses an unsupported zip compression method.');
    }

    var ZIP_MIME_TYPES = {
        png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
        svg: 'image/svg+xml', bmp: 'image/bmp', avif: 'image/avif', ico: 'image/x-icon', heic: 'image/heic',
        pdf: 'application/pdf', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac',
        m4a: 'audio/mp4', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska',
        json: 'application/json', txt: 'text/plain', md: 'text/markdown', html: 'text/html', htm: 'text/html',
        css: 'text/css', js: 'text/javascript', csv: 'text/csv', xml: 'application/xml', zip: 'application/zip'
    };

    function mimeForFileName(name) {
        var extension = fileExtensionOf(name);
        if (ZIP_MIME_TYPES[extension]) return ZIP_MIME_TYPES[extension];
        if (TEXT_PREVIEW_EXTENSIONS.indexOf(extension) !== -1) return 'text/plain';
        return 'application/octet-stream';
    }

    function zipFileType(name) {
        var extension = fileExtensionOf(name);
        if (/^(png|jpe?g|gif|webp|avif|bmp|svg|heic|tiff?|ico)$/.test(extension)) return 'image';
        if (extension === 'pdf') return 'pdf';
        if (extension === 'zip') return 'archive';
        return 'other';
    }

    function zipPathSegments(path) { return String(path || '').split('/').filter(Boolean); }

    function zipChildItems(archive) {
        var prefix = zipBrowser.path ? zipBrowser.path.replace(/\/+$/, '') + '/' : '';
        var folderMap = Object.create(null);
        var fileItems = [];
        Object.keys(archive.dirs).forEach(function (dir) {
            var clean = String(dir).replace(/\/+$/, '');
            if (prefix && clean.indexOf(prefix) !== 0) return;
            var rest = prefix ? clean.slice(prefix.length) : clean;
            if (!rest) return;
            var slash = rest.indexOf('/');
            var name = slash === -1 ? rest : rest.slice(0, slash);
            if (!name) return;
            var full = prefix + name;
            if (!folderMap[name]) folderMap[name] = { id: ZIP_DIR_PREFIX + encodeURIComponent(full), name: name, __zipDir: full };
        });
        archive.entries.forEach(function (entry) {
            if (prefix && entry.path.indexOf(prefix) !== 0) return;
            var rest = prefix ? entry.path.slice(prefix.length) : entry.path;
            if (!rest || rest.indexOf('/') !== -1) return;
            fileItems.push({
                id: ZIP_FILE_PREFIX + encodeURIComponent(entry.path),
                name: entry.name,
                type: zipFileType(entry.name),
                size: formatBytes(entry.uncompressedSize),
                sizeBytes: entry.uncompressedSize,
                mimeType: mimeForFileName(entry.name),
                modified: '—',
                __zipEntry: entry,
                __zipPath: entry.path
            });
        });
        return Object.keys(folderMap).map(function (name) { return folderMap[name]; }).concat(fileItems);
    }

    function sortZipItems(items) {
        return items.slice().sort(function (a, b) {
            if (!!a.__zipDir !== !!b.__zipDir) return a.__zipDir ? -1 : 1;
            if (state.sort === 'size') return (Number(b.sizeBytes) || 0) - (Number(a.sizeBytes) || 0);
            return a.name.localeCompare(b.name);
        });
    }

    function zipLoadingHTML() {
        return '<div class="dsection ddrive-loading"><h2 class="dsection-title">Opening archive</h2><div class="dgrid">' +
            new Array(7).join('<div class="loading-placeholder loading-card ddrive-skeleton-card" aria-hidden="true"><span class="loading-thumb"></span><span class="loading-line wide"></span><span class="loading-line"></span><span class="loading-line short"></span></div>') +
            '</div></div>';
    }

    function zipDecodedId(nodeId, prefix) {
        try { return decodeURIComponent(String(nodeId).slice(prefix.length)); }
        catch (_) { return ''; }
    }

    function zipEntryFromNodeId(nodeId) {
        var archive = zipArchiveCache[String(zipBrowser.fileId)];
        if (!archive || !archive.entries || String(nodeId).indexOf(ZIP_FILE_PREFIX) !== 0) return null;
        var path = zipDecodedId(nodeId, ZIP_FILE_PREFIX);
        return archive.entries.find(function (entry) { return entry.path === path; }) || null;
    }

    async function openZipBrowser(file, isNested) {
        if (!file) return;
        if (!isNested) zipBrowserStack.length = 0;
        var fileId = String(file.id);
        zipBrowser.fileId = file.id;
        zipBrowser.fileName = file.name || 'Archive';
        zipBrowser.path = '';
        zipBrowser.loading = true;
        zipBrowser.error = '';
        state.view = 'zip';
        state.folderId = null;
        state.search = '';
        var searchInput = document.querySelector('[data-wiki-search]');
        if (searchInput) searchInput.value = '';
        clearDriveSelection();
        switchPage(render);
        try {
            await loadZipArchive(file);
            if (String(zipBrowser.fileId) !== fileId) return;
            zipBrowser.loading = false;
            switchPage(render);
        } catch (error) {
            console.warn('[Drive] could not open zip', error);
            if (String(zipBrowser.fileId) !== fileId) return;
            zipBrowser.loading = false;
            zipBrowser.error = (error && error.message) || 'This zip file could not be opened.';
            switchPage(render);
        }
    }

    async function openZipEntry(nodeId) {
        var archive = zipArchiveCache[String(zipBrowser.fileId)];
        var entry = zipEntryFromNodeId(nodeId);
        if (!archive || !entry) return;
        try {
            var bytes = await readZipEntryBytes(archive, entry);
            var dataUrl = await readFileAsDataUrl(new Blob([bytes], { type: mimeForFileName(entry.name) }));
            var previewFile = {
                id: 'zipentry:' + zipBrowser.fileId + ':' + entry.path,
                name: entry.name,
                type: zipFileType(entry.name),
                mimeType: mimeForFileName(entry.name),
                size: formatBytes(entry.uncompressedSize),
                dataUrl: dataUrl,
                previewText: ''
            };
            if (isTextLikeFile(previewFile)) previewFile.previewText = previewTextFromDataUrl(dataUrl);
            if (isZipFile(previewFile)) {
                zipBrowserStack.push({ fileId: zipBrowser.fileId, fileName: zipBrowser.fileName, path: zipBrowser.path });
                await openZipBrowser(previewFile, true);
                return;
            }
            previewDriveFile(previewFile);
        } catch (error) {
            console.warn('[Drive] could not open zip entry', error);
            if (window.showToast) window.showToast((error && error.message) || 'Could not open this file.');
        }
    }

    async function downloadZipEntry(nodeId) {
        var archive = zipArchiveCache[String(zipBrowser.fileId)];
        var entry = zipEntryFromNodeId(nodeId);
        if (!archive || !entry) return;
        try {
            var bytes = await readZipEntryBytes(archive, entry);
            var extension = fileExtensionOf(entry.name);
            saveDownload(new Blob([bytes], { type: mimeForFileName(entry.name) }), entry.name, extension ? '.' + extension : '');
        } catch (error) {
            console.warn('[Drive] could not download zip entry', error);
            if (window.showToast) window.showToast((error && error.message) || 'Could not download this file.');
        }
    }

    async function downloadFolder(folder) {
        if (!folder) return;
        try {
            if (window.showToast) window.showToast('Preparing zip…');
            var entries = collectFolderEntries(folder.id, '');
            var blob = await createZip(entries);
            saveDownload(blob, folder.name, '.zip');
        } catch (error) {
            console.error('[Drive] folder zip failed', error);
            if (window.showToast) window.showToast(error.message || 'Could not download this folder.');
        }
    }

    function withSuiteFrame(url, callback) {
        return new Promise(function (resolve, reject) {
            var frame = document.createElement('iframe');
            frame.setAttribute('aria-hidden', 'true');
            frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:1280px;height:900px;border:0;visibility:hidden';
            var timeout = setTimeout(function () { cleanup(); reject(new Error('The EmeraldSuite exporter took too long to load.')); }, 45000);
            function cleanup() { clearTimeout(timeout); frame.remove(); }
            frame.src = url;
            document.body.appendChild(frame);
            var attempts = 0;
            var poll = async function () {
                try {
                    if (frame.contentWindow && frame.contentDocument && frame.contentDocument.readyState === 'complete') {
                        var result = await callback(frame.contentWindow);
                        cleanup(); resolve(result); return;
                    }
                } catch (error) {
                    if (error && /still loading/.test(error.message) && attempts++ < 450) { setTimeout(poll, 100); return; }
                    cleanup(); reject(error); return;
                }
                if (attempts++ >= 450) { cleanup(); reject(new Error('The EmeraldSuite exporter took too long to load.')); return; }
                setTimeout(poll, 100);
            };
            frame.addEventListener('load', poll);
            setTimeout(poll, 100);
        });
    }

    function saveDownload(blob, name, extension) {
        var base = String(name || 'Untitled').replace(/\.[^.]+$/, '').replace(/[^a-z0-9._-]+/gi, '_') || 'Untitled';
        var url = URL.createObjectURL(blob);
        var anchor = document.createElement('a');
        anchor.href = url; anchor.download = base + extension;
        document.body.appendChild(anchor); anchor.click(); anchor.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    }

    function contextRow(label, action, danger) {
        return '<a href="#" role="menuitem" data-context-action="' + action + '"' + (danger ? ' class="ctx-danger"' : '') + '>' +
            esc(label) + '</a>';
    }

    function isSuiteFolder(item) {
        if (!item || item.type) return false;
        return [
            'emerald-suite-root-folder',
            'emerald-suite-doc-folder',
            'emerald-suite-slide-folder',
            'emerald-suite-sheet-folder',
            'emerald-suite-note-folder'
        ].indexOf(String(item.id)) !== -1;
    }

    function positionContextMenu(menu, x, y) {
        menu.style.display = 'block';
        menu.style.left = '-9999px';
        menu.style.top = '-9999px';
        var width = menu.offsetWidth || 260;
        var height = menu.offsetHeight || 360;
        x = Math.min(x, document.documentElement.clientWidth - width - 8);
        y = Math.min(y, document.documentElement.clientHeight - height - 8);
        menu.style.left = Math.max(8, x) + 'px';
        menu.style.top = Math.max(8, y) + 'px';
    }

    function openItemContextMenu(event, target) {
        var menu = $('custom-context-menu');
        if (!menu) return;
        var folderId = target.getAttribute('data-folder');
        var fileId = target.getAttribute('data-file');
        var isFolder = folderId !== null;
        var item = isFolder
            ? folders.find(function (f) { return String(f.id) === folderId; })
            : files.find(function (f) { return String(f.id) === fileId; });
        if (state.view === 'zip' && (String(folderId).indexOf(ZIP_DIR_PREFIX) === 0 || String(fileId).indexOf(ZIP_FILE_PREFIX) === 0)) {
            event.preventDefault();
            selectedDriveItem = null;
            var zipIsFolder = folderId !== null;
            var zipNodeId = zipIsFolder ? folderId : fileId;
            var zipEntry = zipIsFolder ? null : zipEntryFromNodeId(fileId);
            var zipName = zipIsFolder
                ? (zipDecodedId(folderId, ZIP_DIR_PREFIX).split('/').filter(Boolean).pop() || 'Folder')
                : ((zipEntry && zipEntry.name) || 'File');
            var zipIcon = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16v13H4z"/><path d="M3 4h18v4H3zM10 11h4v3h-4z"/></svg>';
            menu.innerHTML = '<div class="context-title">' + zipIcon + '<span>' + esc(zipName) + '</span></div>' +
                '<div class="context-text">' + (zipIsFolder ? 'Folder in archive' : 'File in archive') + '</div>' +
                '<div class="context-section">' + contextRow(zipIsFolder ? 'Open folder' : 'Open', 'open') +
                (zipIsFolder ? '' : contextRow('Download', 'download')) + '</div>';
            menu.dataset.zipItemId = zipNodeId;
            menu.dataset.zipIsDir = zipIsFolder ? '1' : '0';
            delete menu.dataset.contextItemId;
            delete menu.dataset.contextSelection;
            delete menu.dataset.contextMemberKey;
            menu.dataset.contextIsFolder = zipIsFolder ? '1' : '0';
            positionContextMenu(menu, event.clientX, event.clientY);
            return;
        }
        if (state.shareCtx) { openSharedItemContextMenu(event, target); return; }
        if (!item) return;

        event.preventDefault();
        selectedDriveItem = item;
        var isSuiteFolderItem = isFolder && isSuiteFolder(item);
        var appNames = { doc: 'Docs', note: 'Notes', slide: 'Slides', sheet: 'Sheets' };
        var previewType = item.type === 'image' || item.type === 'pdf';
        var primaryLabel = isFolder ? 'Open folder' : (appNames[item.type] ? 'Open in ' + appNames[item.type] : (previewType ? 'Preview' : 'Open'));
        var itemIcon = isFolder
            ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'
            : '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></svg>';
        var itemKind = isFolder ? 'Folder' : esc((TYPE_META[item.type] || TYPE_META.other).label);
        var html = '<div class="context-title">' + itemIcon + '<span>' + esc(item.name) + '</span></div>' +
            '<div class="context-text">' + itemKind + (item._shareActive ? ' · Shared' : '') + '</div>' +
            '<div class="context-section">' +
            contextRow(primaryLabel, 'open');
        if (item.trashed) {
            html += contextRow('Restore', 'restore') + contextRow('Delete forever', 'purge', true) + '</div>';
        } else {
        html += contextRow('Download', 'download') + contextRow('Copy link', 'copy-link');
        if (!isInsideOwnedShare(item, isFolder) && !isEmeraldSuiteItem(item, isFolder)) html += contextRow('Share…', 'share');
        if (!isSuiteFolderItem) {
            html += contextRow('Rename', 'rename') +
                contextRow('Duplicate', 'duplicate') +
                contextRow('Copy', 'copy') + (isSuiteFolderItem ? '' : contextRow('Move', 'move'));
        }
        if (isFolder && driveClipboard && !isSuiteFolderItem) html += contextRow('Paste', 'paste');
        if (isFolder) {
            html += '</div>';
            if (!isSuiteFolderItem) {
                html += '<div class="context-section drive-folder-color-section"><span class="drive-context-label">Folder color</span><div class="drive-folder-colors" role="group" aria-label="Folder color">' +
                    ['#f3b900', '#ef6c63', '#a879d8', '#4c9be8', '#39a66b', '#6d7c8f'].map(function (color, index) {
                        return '<button type="button" data-context-action="folder-color" data-color="' + color + '" aria-label="Folder color ' + (index + 1) + '" style="--swatch:' + color + '"></button>';
                    }).join('') + '</div></div>';
            }
        } else html += contextRow(item.starred ? 'Unstar' : 'Star', 'star') + '</div>';
        if (!isSuiteFolderItem) html += '<div class="context-section">' + contextRow('Move to trash', 'delete', true) + '</div>';
        }
        menu.innerHTML = html;
        menu.dataset.contextItemId = isFolder ? folderId : fileId;
        menu.dataset.contextIsFolder = isFolder ? '1' : '0';
        delete menu.dataset.contextSelection;
            delete menu.dataset.contextMemberKey;
        delete menu.dataset.zipItemId;
        positionContextMenu(menu, event.clientX, event.clientY);
    }

    function selectionEntryForTarget(target) {
        if (!target || !target.hasAttribute) return null;
        var isFolder = target.hasAttribute('data-folder');
        var id = isFolder ? target.getAttribute('data-folder') : target.getAttribute('data-file');
        if (id === null) return null;
        var key = driveItemKey(isFolder ? 'folder' : 'file', id);
        return selectionState.items.filter(function (entry) { return entry.key === key; })[0] || null;
    }

    function openSelectionContextMenu(event) {
        var menu = $('custom-context-menu');
        if (!menu) return;
        var count = selectionState.items.length;
        if (!count) return;
        event.preventDefault();
        var isTrash = state.view === 'trash';
        var icon = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>';
        var html = '<div class="context-title">' + icon + '<span>' + count + (count === 1 ? ' item selected' : ' items selected') + '</span></div>' +
            '<div class="context-section">';
        if (!isTrash) {
            html += contextRow('Download ' + count + (count === 1 ? ' item' : ' items'), 'selection-download') +
                contextRow('Move ' + count + (count === 1 ? ' item' : ' items') + ' to trash', 'selection-trash', true);
        } else {
            html += contextRow('Restore ' + count + (count === 1 ? ' item' : ' items') + ' from trash', 'selection-restore') +
                contextRow('Delete forever ' + count + (count === 1 ? ' item' : ' items'), 'selection-purge', true);
        }
        html += contextRow('Clear selection', 'selection-clear') + '</div>';
        menu.innerHTML = html;
        delete menu.dataset.contextItemId;
        delete menu.dataset.zipItemId;
        menu.dataset.contextIsFolder = '0';
        menu.dataset.contextSelection = '1';
        positionContextMenu(menu, event.clientX, event.clientY);
    }

    function bindContextMenu() {
        var menu = $('custom-context-menu');
        if (!menu) return;
        var defaultMenuHTML = menu.innerHTML;
        var suppressNextContextMenu = false;

        function closeContextMenu() {
            menu.style.display = 'none';
            delete menu.dataset.contextSelection;
            delete menu.dataset.contextMemberKey;
        }

        // Pressing anywhere outside the menu dismisses it. A right-click outside
        // also suppresses the menu the browser would otherwise open right after.
        document.addEventListener('pointerdown', function (event) {
            if (menu.style.display !== 'block') return;
            var pressed = event.target;
            if (pressed && pressed.nodeType === 1 && pressed.closest('#custom-context-menu')) return;
            closeContextMenu();
            if (event.button === 2) {
                suppressNextContextMenu = true;
                setTimeout(function () { suppressNextContextMenu = false; }, 700);
            }
        }, true);

        window.addEventListener('contextmenu', function (event) {
            if (suppressNextContextMenu) {
                suppressNextContextMenu = false;
                event.preventDefault();
                closeContextMenu();
                return;
            }
            if (event.target && event.target.closest && event.target.closest('#custom-context-menu')) return;
            var memberTarget = event.target.closest && event.target.closest('[data-share-member]');
            if (memberTarget && !state.shareCtx) { openSharedMemberContextMenu(event, memberTarget); return; }
            var target = event.target.closest('.dfile-card, .dfolder-card, .drow[data-file], .drow[data-folder]');
            if (target) {
                if (selectionState.items.length > 1) {
                    if (selectionEntryForTarget(target)) { openSelectionContextMenu(event); return; }
                    clearDriveSelection();
                }
                openItemContextMenu(event, target);
                return;
            }
            if (selectionState.items.length > 1 && event.target.closest('#driveContent')) {
                openSelectionContextMenu(event);
                return;
            }
            clearDriveSelection();
            menu.innerHTML = defaultMenuHTML;
            var pasteButton = menu.querySelector('[data-context-action="drive-paste"]');
            if (pasteButton) pasteButton.style.display = driveClipboard ? '' : 'none';
            delete menu.dataset.contextItemId;
            delete menu.dataset.zipItemId;
            delete menu.dataset.contextSelection;
            delete menu.dataset.contextMemberKey;
            delete menu.dataset.contextMemberKey;
            menu.dataset.contextIsFolder = '0';
            positionContextMenu(menu, event.clientX, event.clientY);
        });
        menu.addEventListener('click', function (event) {
            var action = event.target.closest('[data-context-action]');
            if (!action) return;
            event.preventDefault();
            runContextAction(action.dataset.contextAction, action.dataset.color);
        });
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape') closeContextMenu();
        });
    }

    async function runContextAction(action, color) {
        var menu = $('custom-context-menu');
        if (state.shareCtx && menu.dataset.contextSelection) {
            menu.style.display = 'none';
            if (action === 'selection-download') return downloadSharedSelection();
            if (action === 'selection-trash') {
                if (!canEditShared()) { if (window.showToast) window.showToast('View-only share: you cannot change files here.'); return; }
                return trashSharedSelection();
            }
            if (action === 'selection-clear') return clearDriveSelection();
            return;
        }
        if (action === 'selection-download') { menu.style.display = 'none'; return downloadDriveSelection(); }
        if (action === 'selection-trash') { menu.style.display = 'none'; return trashDriveSelection(); }
        if (action === 'selection-clear') { menu.style.display = 'none'; return clearDriveSelection(); }
        if (action === 'selection-restore') { menu.style.display = 'none'; return restoreSelection(); }
        if (action === 'selection-purge') { menu.style.display = 'none'; return purgeSelection(); }
        if (menu.dataset.zipItemId) {
            var zipNodeId = menu.dataset.zipItemId;
            var zipIsDir = menu.dataset.zipIsDir === '1';
            menu.style.display = 'none';
            if (action === 'open') {
                if (zipIsDir) {
                    zipBrowser.path = zipDecodedId(zipNodeId, ZIP_DIR_PREFIX);
                    clearDriveSelection();
                    switchPage(render);
                } else openZipEntry(zipNodeId);
            } else if (action === 'download' && !zipIsDir) downloadZipEntry(zipNodeId);
            return;
        }
        if (menu.dataset.contextMemberKey) {
            var memberKey = menu.dataset.contextMemberKey;
            delete menu.dataset.contextMemberKey;
            menu.style.display = 'none';
            if (action === 'open') enterSharedFromMember(memberKey);
            else if (action === 'copy-link') {
                var memberLink = shareMemberLink(memberKey);
                if (memberLink) {
                    try { await navigator.clipboard.writeText(memberLink); if (window.showToast) window.showToast('Link copied'); }
                    catch (_) { await showDriveModal({ title: 'Copy link', icon: 'link', message: 'Copy this sharing link.', input: { value: memberLink, label: 'Sharing link' }, primaryLabel: 'Done' }); }
                }
            } else if (action === 'leave') leaveSharedMember(memberKey);
            return;
        }
        var isFolder = menu.dataset.contextIsFolder === '1';
        var id = menu.dataset.contextItemId;
        if (action === 'drive-paste' || action === 'paste') {
            var pasteTarget = action === 'drive-paste' ? state.folderId : (isFolder ? id : state.folderId);
            await pasteDriveClipboard(pasteTarget || null);
            menu.style.display = 'none';
            return;
        }
        if (state.shareCtx) { menu.style.display = 'none'; return runSharedContextAction(action, color, isFolder, id); }
        var item = isFolder ? folders.find(function (f) { return String(f.id) === String(id); }) : files.find(function (f) { return String(f.id) === String(id); });
        if (!item) return;
        menu.style.display = 'none';
        if (action === 'open') {
            if (isFolder) {
                state.view = 'mydrive';
                state.folderId = item.id;
                setActiveNav('mydrive');
                switchPage(render);
            } else {
                openDriveFile(item);
            }
            return;
        }
        if (action === 'download') return isFolder ? downloadFolder(item) : downloadFile(item);
        if (action === 'copy-link') {
            var ownedLink = ownedShareLinkFor(item, isFolder);
            if (ownedLink) {
                try { await navigator.clipboard.writeText(ownedLink); if (window.showToast) window.showToast('Sharing link copied'); }
                catch (_) { await showDriveModal({ title: 'Copy link', icon: 'link', message: 'Copy this sharing link.', input: { value: ownedLink, label: 'Sharing link' }, primaryLabel: 'Done' }); }
                return;
            }
            var link = item.externalApp
                ? new URL(({doc:'/docs',note:'/notes',slide:'/slides',sheet:'/sheets'})[item.type] + '?owned=' + encodeURIComponent(item.id), location.origin).href
                : (isFolder
                    ? new URL('/drive?folder=' + encodeURIComponent(item.id), location.origin).href
                    : new URL('/drive?file=' + encodeURIComponent(item.id), location.origin).href);
            try { await navigator.clipboard.writeText(link); if (window.showToast) window.showToast('Link copied'); }
            catch (_) { await showDriveModal({ title: 'Copy link', icon: 'link', message: 'Copy this link to open the file in EmeraldNetwork.', input: { value: link, label: 'File link' }, primaryLabel: 'Done' }); }
            return;
        }
        if (action === 'star') { item.starred = !item.starred; touchFileMeta(item); markDriveFlag(item, 'starred'); await saveDriveData(); render(); return; }
        if (action === 'folder-color') { item.color = color; markFolder(item); await saveDriveData(); render(); return; }
        if (action === 'rename') {
            var current = item.name || '';
            var result = await showDriveModal({ title: 'Rename', icon: 'edit', message: 'Enter a new name.', input: { value: current, label: 'Name' }, primaryLabel: 'Rename', cancelLabel: 'Cancel' });
            if (!result.confirmed) return;
            var value = String(result.value || '').trim();
            if (!value) { if (window.showToast) window.showToast('Name cannot be empty'); return; }
            if (value === current) return;
            item.name = value;
            touchFileMeta(item);
            if (isFolder) markFolder(item);
            if (item.externalApp) await renameSuiteFile(item, value);
            await saveDriveData(); render();
            if (window.showToast) window.showToast('Renamed to “' + esc(value) + '”.');
            return;
        }
        if (action === 'share') { openDriveShareModal(item, isFolder); return; }
        if (action === 'copy' || action === 'move') {
            if (action === 'move' && isFolder && isSuiteFolder(item)) {
                if (window.showToast) window.showToast('Folders inside EmeraldSuite cannot be moved.');
                return;
            }
            driveClipboard = { itemId: String(item.id), driveKey: item.driveKey || null, isFolder: isFolder, mode: action };
            if (window.showToast) window.showToast((action === 'copy' ? 'Copied' : 'Ready to move') + ' “' + esc(item.name) + '”. Right-click a folder and choose Paste, or use Ctrl+V.');
            return;
        }
        if (action === 'delete' || action === 'purge' || action === 'restore') {
            if (action !== 'restore') {
                var confirm = await showDriveModal({ title: action === 'purge' ? 'Delete forever?' : 'Move to trash?', icon: 'trash', message: action === 'purge' ? 'This permanently removes this item and cannot be undone.' : 'You can restore this item from Drive Trash.', primaryLabel: action === 'purge' ? 'Delete forever' : 'Move to trash', danger: action === 'purge' });
                if (!confirm.confirmed) return;
            }
            var isDelete = action === 'delete';
            var targets = isFolder ? folderContents(item.id) : [item];
            for (var targetIndex = 0; targetIndex < targets.length; targetIndex++) {
                var entry = targets[targetIndex];
                var key = entry.driveKey || entry.id;
                if (isDelete) { entry.trashed = true; entry.trashedAt = Date.now(); trashMap[key] = entry.trashedAt; dirtyTrashKeys[key] = true; touchFileMeta(entry); markDriveFlags(entry, ['trashed', 'trashedAt']); if (entry.type === undefined) markFolder(entry); }
                else if (action === 'restore') { entry.trashed = false; delete trashMap[key]; removedTrashKeys[key] = true; touchFileMeta(entry); markDriveFlags(entry, ['trashed', 'trashedAt']); if (entry.type === undefined) markFolder(entry); }
                else {
                    delete trashMap[key];
                    removedTrashKeys[key] = true;
                    if (entry.type === undefined) removedFolderIds[entry.id] = true;
                    if (entry.externalApp) {
                        await hardDeleteSuiteFile(entry);
                        files = files.filter(function (file) { return file !== entry; });
                    }
                    else {
                        // Always tombstone the content key, even when it was
                        // never downloaded locally, or the index union merge
                        // will pull the record straight back.
                        await deleteDriveContentKey(entry.id);
                        files = files.filter(function (f) { return f !== entry; });
                    }
                    removedDriveFlagKeys[key] = true;
                    delete dirtyDriveFlags[key];
                }
            }
            if (isFolder && action !== 'restore') {
                if (action === 'purge') { var idsToRemove = targets.filter(function (entry) { return entry.type === undefined; }).map(function (entry) { return entry.id; }); idsToRemove.forEach(function (id) { removedFolderIds[id] = true; }); folders = folders.filter(function (f) { return idsToRemove.indexOf(f.id) === -1; }); }
                else { item.trashed = true; touchFileMeta(item); markDriveFlag(item, 'trashed'); markFolder(item); }
            }
            await saveDriveData(); render(); return;
        }
        if (action === 'duplicate') {
            if (isFolder) { await duplicateFolder(item); await saveDriveData(); await loadDriveData(); }
            else if (item.externalApp) {
                await duplicateSuiteFile(item);
                await loadDriveData();
            }
            else { files.push(Object.assign({}, item, { id: 'file_' + randomToken(9), name: uniqueName(item.name, item.folder), modifiedAt: Date.now(), metaUpdatedAt: Date.now(), trashed: false, starred: false })); markNewDriveFile(files[files.length - 1]); }
            await saveDriveData(); render(); return;
        }
    }

    function folderContents(folderId) {
        // Walk every descendant, including trashed ones. Restoring or
        // purging a trashed folder must also cover children that were
        // trashed with it; `childrenOf` intentionally hides those.
        var ids = [folderId];
        for (var walk = 0; walk < ids.length; walk++) {
            var current = ids[walk];
            folders.forEach(function (folder) {
                if (folder.parent === current && ids.indexOf(folder.id) === -1) ids.push(folder.id);
            });
        }
        return folders.filter(function (f) { return ids.indexOf(f.id) !== -1; }).concat(files.filter(function (f) { return ids.indexOf(f.folder) !== -1; }));
    }

    async function pasteDriveClipboard(parentId) {
        if (!driveClipboard) return;
        if (state.shareCtx) return pasteIntoShared(parentId);
        if (driveClipboard.fromShare) return pasteFromSharedIntoOwn(parentId);
        var source = driveClipboard.isFolder
            ? folders.find(function (folder) { return String(folder.id) === driveClipboard.itemId; })
            : files.find(function (file) { return String(file.id) === driveClipboard.itemId || (driveClipboard.driveKey && file.driveKey === driveClipboard.driveKey); });
        if (!source || source.trashed) { driveClipboard = null; if (window.showToast) window.showToast('That item is no longer available.'); return; }
        if (driveClipboard.isFolder && driveClipboard.mode === 'move' && isSuiteFolder(source)) { if (window.showToast) window.showToast('Folders inside EmeraldSuite cannot be moved.'); return; }
        if (parentId && !folders.some(function (folder) { return String(folder.id) === String(parentId) && !folder.trashed; })) { if (window.showToast) window.showToast('Choose an existing folder to paste into.'); return; }
        if (driveClipboard.isFolder && driveClipboard.mode === 'move' && (source.id === parentId || folderContents(source.id).some(function (entry) { return entry.type === undefined && String(entry.id) === String(parentId); }))) {
            if (window.showToast) window.showToast('A folder cannot be moved inside itself.');
            return;
        }
        if (driveClipboard.mode === 'copy') {
            if (driveClipboard.isFolder) await duplicateFolder(source, parentId);
            else if (source.externalApp) {
                var copyId = await duplicateSuiteFile(source);
                if (copyId) flagsMap[source.appType + ':' + copyId] = { folder: parentId || null };
                if (copyId) dirtyDriveFlags[source.appType + ':' + copyId] = { folder: true };
            } else {
                files.push(Object.assign({}, source, { id: 'file_' + randomToken(9), name: uniqueName(source.name, parentId || null), folder: parentId || null, modifiedAt: Date.now(), metaUpdatedAt: Date.now(), modified: 'Just now', created: new Date().toISOString(), trashed: false, starred: false, lastOpenedAt: 0 }));
                markNewDriveFile(files[files.length - 1]);
            }
        } else {
            if (driveClipboard.isFolder) {
                source.parent = parentId || null;
                markFolder(source);
            }
            else {
                source.folder = parentId || null;
                markDriveFlag(source, 'folder');
            }
            source.trashed = false;
            var movedTrashKey = source.driveKey || source.id;
            delete trashMap[movedTrashKey];
            removedTrashKeys[movedTrashKey] = true;
            markDriveFlags(source, ['trashed', 'trashedAt']);
        }
        var wasMove = driveClipboard.mode === 'move';
        if (wasMove) driveClipboard = null;
        await saveDriveData();
        await loadDriveData();
        render();
        if (window.showToast) window.showToast(wasMove ? 'Moved into folder' : 'Pasted into folder');
    }

    function bindDriveClipboard() {
        document.addEventListener('keydown', function (event) {
            var key = String(event.key || '').toLowerCase();
            var shortcut = event.ctrlKey || event.metaKey;
            var target = event.target;
            var editable = target && (target.matches('input,textarea,select,[contenteditable="true"]') || target.isContentEditable);
            if (!shortcut || editable) return;
            if (key === 'v' && driveClipboard) {
                event.preventDefault();
                if (state.shareCtx && !canEditShared()) { if (window.showToast) window.showToast('View-only share: you cannot paste here.'); return; }
                pasteDriveClipboard(state.folderId);
                return;
            }
            if (state.shareCtx && (key === 'c' || key === 'x') && selectedDriveItem && selectedDriveItem._sharedCtx && !(window.getSelection && window.getSelection().toString())) {
                if (key === 'x' && !canEditShared()) { if (window.showToast) window.showToast('View-only share: you cannot move files here.'); return; }
                event.preventDefault();
                driveClipboard = { fromShare: { shareId: state.shareCtx.shareId, token: state.shareCtx.token, driveKey: selectedDriveItem.driveKey || null, id: String(selectedDriveItem.id), isFolder: !!selectedDriveItem._isFolder, name: selectedDriveItem.name || '', type: selectedDriveItem.type || 'other', mimeType: selectedDriveItem.mimeType || '' }, itemId: String(selectedDriveItem.id), driveKey: selectedDriveItem.driveKey || null, isFolder: !!selectedDriveItem._isFolder, mode: key === 'x' ? 'move' : 'copy' };
                if (window.showToast) window.showToast(key === 'x' ? 'Ready to move. Choose a folder here and press Ctrl+V.' : 'Copied. Choose a folder and press Ctrl+V.');
                return;
            }
            if ((key === 'c' || key === 'x') && selectedDriveItem && !(window.getSelection && window.getSelection().toString())) {
                if (key === 'x' && isSuiteFolder(selectedDriveItem)) {
                    event.preventDefault();
                    if (window.showToast) window.showToast('Folders inside EmeraldSuite cannot be moved.');
                    return;
                }
                event.preventDefault();
                driveClipboard = { itemId: String(selectedDriveItem.id), driveKey: selectedDriveItem.driveKey || null, isFolder: !selectedDriveItem.type, mode: key === 'x' ? 'move' : 'copy' };
                if (window.showToast) window.showToast(key === 'x' ? 'Ready to move. Choose a folder and press Ctrl+V.' : 'Copied. Choose a folder and press Ctrl+V.');
            }
        });
    }

    async function renameSuiteFile(file, newName) {
        var s = storage();
        if (!s || !file || !file.appType) return;
        var title = String(newName || '').replace(/\.[^.]+$/, '') || 'Untitled';
        if (file.appType === 'sheets') {
            try {
                var sharedDoc = null;
                try { sharedDoc = await s.getJSON('emerald.sheets.workbook.' + file.id); } catch (_) {}
                if (sharedDoc) {
                    var copy = JSON.parse(JSON.stringify(sharedDoc));
                    if (copy.data) copy.data.title = title;
                    copy.savedAt = Date.now();
                    await s.setJSON('emerald.sheets.workbook.' + file.id, copy).catch(function () {});
                    await updateSheetIndex(s, file.id, copy);
                }
            } catch (error) { console.warn('[Drive] spreadsheet rename failed', error); }
            return;
        }
        var listKey = 'emeraldcore.storage.suite.' + file.appType;
        var list = await s.getJSON(listKey) || [];
        if (!Array.isArray(list)) list = [];
        var record = list.find(function (entry) { return String(entry && entry.id) === String(file.id); });
        if (record) {
            record.title = title;
            record.updatedAt = Date.now();
            if (file.appType === 'notes') record.modifiedAt = new Date(record.updatedAt).toISOString();
            await s.setJSON(listKey, list);
        }
        if (file.appType === 'docs' || file.appType === 'slides' || file.appType === 'notes') {
            var contentKey = listKey + '.' + file.id;
            var content = await s.getJSON(contentKey);
            if (content) {
                content = Object.assign({}, content, { title: title });
                if (file.appType === 'notes') content.modifiedAt = new Date().toISOString();
                await s.setJSON(contentKey, content);
            }
        }
    }

    async function hardDeleteSuiteFile(file) {
        var s = storage();
        if (!s) return;
        var listKey = 'emeraldcore.storage.suite.' + file.appType;
        if (file.appType === 'sheets') {
            if (s.delete) { try { await s.delete('emerald.sheets.workbook.' + file.id); } catch (_) {} }
            await removeSheetFromIndex(s, file.id);
            return;
        }
        var records = await s.getJSON(listKey) || [];
        if (Array.isArray(records)) await s.setJSON(listKey, records.filter(function (entry) { return String(entry && entry.id) !== String(file.id); }));
        if (file.appType === 'docs') { await s.delete('emeraldcore.storage.suite.docs.' + file.id); await s.delete('emeraldcore.storage.suite.docs.versions.' + file.id); }
        // Notes keep their content in a per-note key. Without this tombstone
        // the union merge pulls the note index record straight back.
        if (file.appType === 'notes') { await s.delete('emeraldcore.storage.suite.notes.' + file.id); }
        if (file.appType === 'slides') {
            var slideShell = null;
            try { slideShell = await s.getJSON('emeraldcore.storage.suite.slides.' + file.id); } catch (_) {}
            var slideIdsToDelete = slideShell && Array.isArray(slideShell.slideIds) ? slideShell.slideIds : [];
            await Promise.all(slideIdsToDelete.map(function (slideKey) {
                return s.delete('emeraldcore.storage.suite.slides.' + file.id + '.slide.' + slideKey).catch(function () {});
            }));
            await s.delete('emeraldcore.storage.suite.slides.' + file.id);
        }
    }

    async function duplicateSuiteFile(file) {
        var s = storage();
        var newId = 'copy_' + randomToken(9);
        if (file.appType === 'sheets') {
            try {
                var sharedOriginal = null;
                if (s && s.getJSON) { try { sharedOriginal = await s.getJSON('emerald.sheets.workbook.' + file.id); } catch (_) {} }
                if (sharedOriginal) {
                    var copy = JSON.parse(JSON.stringify(sharedOriginal));
                    if (copy.data) copy.data.title = uniqueName(file.name, file.folder).replace(/\.\w+$/, '');
                    copy.savedAt = Date.now();
                    if (s && s.setJSON) { try { await s.setJSON('emerald.sheets.workbook.' + newId, copy); } catch (_) {} }
                    await updateSheetIndex(s, newId, copy);
                }
            } catch (error) { console.warn('[Drive] spreadsheet copy failed', error); }
            return newId;
        }
        if (!s) return null;
        var listKey = 'emeraldcore.storage.suite.' + file.appType;
        var list = await s.getJSON(listKey) || [];
        if (!Array.isArray(list)) list = [];
        var originalRecord = list.find(function (entry) { return String(entry && entry.id) === String(file.id); });
        if (!originalRecord) return null;
        var title = uniqueName(file.name, file.folder).replace(/\.[^.]+$/, '');
        var copiedRecord = Object.assign({}, originalRecord, { id: newId, title: title, updatedAt: Date.now(), createdAt: new Date().toISOString() });
        if (file.appType === 'notes') copiedRecord.modifiedAt = new Date().toISOString();
        list.push(copiedRecord);
        await s.setJSON(listKey, list);
        if (file.appType === 'docs' || file.appType === 'notes') {
            var contentKey = listKey + '.' + file.id;
            var content = await s.getJSON(contentKey);
            if (content) {
                content = Object.assign({}, content, { id: newId, title: title });
                if (file.appType === 'notes') content.modifiedAt = new Date().toISOString();
                await s.setJSON(listKey + '.' + newId, content);
            }
        }
        if (file.appType === 'slides') {
            var slideShell = await s.getJSON(listKey + '.' + file.id);
            if (slideShell) {
                var copiedShell = Object.assign({}, slideShell, { id: newId, title: title });
                await s.setJSON(listKey + '.' + newId, copiedShell);
                if (Array.isArray(slideShell.slideIds)) {
                    for (var slideCopyIndex = 0; slideCopyIndex < slideShell.slideIds.length; slideCopyIndex++) {
                        var slideCopyKey = slideShell.slideIds[slideCopyIndex];
                        var slideData = await s.getJSON(listKey + '.' + file.id + '.slide.' + slideCopyKey);
                        if (slideData) await s.setJSON(listKey + '.' + newId + '.slide.' + slideCopyKey, slideData);
                    }
                } else if (Array.isArray(slideShell.slides)) {
                    // Legacy inline presentation: Slides splits it on next save.
                    await s.setJSON(listKey + '.' + newId, Object.assign({}, slideShell, { id: newId, title: title }));
                }
            }
        }
        return newId;
    }

    function uniqueName(name, parent) {
        var base = name.replace(/(\.[^.]+)$/, '');
        var ext = name.slice(base.length);
        var candidate = base + ' copy' + ext;
        var n = 2;
        while (files.some(function (f) { return f.folder === parent && f.name === candidate; })) candidate = base + ' copy ' + n++ + ext;
        return candidate;
    }

    async function duplicateFolder(folder, parent) {
        var copy = { id: 'folder_' + randomToken(9), name: uniqueFolderName(folder.name + ' copy', parent === undefined ? folder.parent : parent), parent: parent === undefined ? folder.parent : parent, color: folder.color };
        folders.push(copy);
        markFolder(copy);
        var entries = files.filter(function (file) { return file.folder === folder.id && !file.trashed; });
        for (var i = 0; i < entries.length; i++) {
            var file = entries[i];
            if (file.externalApp) {
                var newId = await duplicateSuiteFile(file);
                if (newId) flagsMap[file.appType + ':' + newId] = { folder: copy.id };
                if (newId) dirtyDriveFlags[file.appType + ':' + newId] = { folder: true };
            } else { files.push(Object.assign({}, file, { id: 'file_' + randomToken(9), folder: copy.id, name: uniqueName(file.name, copy.id), modifiedAt: Date.now(), metaUpdatedAt: Date.now(), starred: false, lastOpenedAt: 0 })); markNewDriveFile(files[files.length - 1]); }
        }
        var childFolders = childrenOf(folder.id).slice();
        for (var childIndex = 0; childIndex < childFolders.length; childIndex++) await duplicateFolder(childFolders[childIndex], copy.id);
        return copy;
    }

    function uniqueFolderName(name, parent) {
        var base = name;
        var candidate = base;
        var index = 2;
        while (folders.some(function (folder) { return folder.parent === parent && folder.name.toLowerCase() === candidate.toLowerCase() && !folder.trashed; })) candidate = base + ' ' + index++;
        return candidate;
    }

    function setActiveNav(view) {
        var navView = view === 'zip' ? 'mydrive' : view;
        document.querySelectorAll('[data-drive-nav]').forEach(function (b) {
            b.classList.toggle('active', b.getAttribute('data-drive-nav') === navView);
        });
        document.querySelectorAll('.sidebar-item').forEach(function (b) {
            b.classList.remove('active');
        });
        updateNavPill();
    }

    function updateNavPill() {
        var nav = document.querySelector('.sidebar-nav');
        var pill = $('sidebarActivePill');
        if (!nav || !pill) return;
        var active = nav.querySelector('.sidebar-btn.active');
        if (!active) { pill.classList.remove('visible'); return; }
        var navRect = nav.getBoundingClientRect();
        var activeRect = active.getBoundingClientRect();
        var h = activeRect.height;
        var bar = h ? Math.max(14, Math.round(h * 0.62)) : 14;
        pill.style.top = (activeRect.top - navRect.top + (h - bar) / 2).toFixed(2) + 'px';
        pill.style.height = bar + 'px';
        pill.classList.add('visible');
    }

    var storageMeasureRun = 0;
    async function updateDriveStorage() {
        var run = ++storageMeasureRun;
        var size = files.filter(function (f) { return !f.trashed; }).reduce(function (sum, f) { return sum + (Number(f.sizeBytes) || bytesFromSize(f.size)); }, 0);
        var quota = 15 * 1024 * 1024 * 1024;
        try {
            if (navigator.storage && typeof navigator.storage.estimate === 'function') {
                var estimate = await navigator.storage.estimate();
                if (estimate && Number(estimate.quota) > 0) quota = Number(estimate.quota);
            }
        } catch (_) {}
        if (run !== storageMeasureRun) return;
        var percent = Math.min(100, size / quota * 100);
        var bar = $('driveStorageBar');
        var label = $('driveStorageLabel');
        if (bar) bar.style.width = percent.toFixed(2) + '%';
        if (label) label.textContent = formatBytes(size) + ' of ' + formatBytes(quota) + ' used';
    }

    var SWITCH_MS = 180;
    var switchAnimating = false;
    var switchPending = null;

    function switchPage(fn) {
        var box = $('driveContent');
        if (!box) { fn(); return; }
        switchPending = fn;
        if (switchAnimating) return;
        switchAnimating = true;
        box.classList.add('is-switching');

        setTimeout(function () {
            var next = switchPending;
            switchPending = null;
            try {
                if (next) next();
            } finally {
                void box.offsetWidth;
                box.classList.remove('is-switching');
                switchAnimating = false;
            }
        }, SWITCH_MS);
    }

    function applyLayout() {
        document.querySelectorAll('#viewToggle button').forEach(function (b) {
            b.classList.toggle('active', b.getAttribute('data-layout') === state.layout);
        });
        bindListColumnResize();
    }

    function bindListColumnResize() {
        document.querySelectorAll('.dlist').forEach(function (list) {
            var kind = list.getAttribute('data-list-kind');
            var headers = Array.prototype.slice.call(list.querySelectorAll('.drow-head-cell'));
            var key = 'emerald.drive.columns.' + kind;
            var saved;
            try { saved = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) { saved = null; }
            if (Array.isArray(saved) && saved.length === headers.length) {
                list.style.setProperty('--drive-list-columns', saved.map(function (width) { return Math.max(80, Number(width) || 0) + 'px'; }).join(' '));
            }
            headers.forEach(function (header, index) {
                var grip = header.querySelector('.dcol-resize');
                if (!grip) return;
                grip.addEventListener('pointerdown', function (event) {
                    event.preventDefault();
                    event.stopPropagation();
                    var widths = headers.map(function (cell) { return cell.getBoundingClientRect().width; });
                    var startX = event.clientX;
                    var startWidths = widths.slice();
                    grip.classList.add('is-resizing');
                    if (grip.setPointerCapture) grip.setPointerCapture(event.pointerId);
                    function resize(moveEvent) {
                        var delta = moveEvent.clientX - startX;
                        var minCurrent = index === 0 ? 180 : 90;
                        var minNext = index + 1 === 0 ? 180 : 90;
                        var applied = Math.max(minCurrent - startWidths[index], Math.min(startWidths[index + 1] - minNext, delta));
                        widths[index] = startWidths[index] + applied;
                        widths[index + 1] = startWidths[index + 1] - applied;
                        list.style.setProperty('--drive-list-columns', widths.map(function (width) { return Math.round(width) + 'px'; }).join(' '));
                    }
                    function finish() {
                        grip.classList.remove('is-resizing');
                        document.removeEventListener('pointermove', resize);
                        document.removeEventListener('pointerup', finish);
                        try { localStorage.setItem(key, JSON.stringify(widths.map(Math.round))); } catch (_) {}
                    }
                    document.addEventListener('pointermove', resize);
                    document.addEventListener('pointerup', finish, { once: true });
                });
            });
        });
    }

    /* ---------------- toolbar ---------------- */

    function bindToolbar() {
        document.querySelectorAll('#viewToggle button').forEach(function (b) {
            b.addEventListener('click', function () {
                state.layout = b.getAttribute('data-layout');
                applyLayout();
                render();
            });
        });

        var sortBtn = $('sortBtn'), sortMenu = $('sortMenu');
        if (sortBtn && sortMenu) {
            sortBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                sortMenu.hidden = !sortMenu.hidden;
                sortBtn.setAttribute('aria-expanded', String(!sortMenu.hidden));
                if (!sortMenu.hidden) {
                    sortMenu.style.left = '8px';
                    sortMenu.style.top = '8px';
                    var buttonRect = sortBtn.getBoundingClientRect();
                    var menuRect = sortMenu.getBoundingClientRect();
                    var left = Math.min(buttonRect.right - menuRect.width, window.innerWidth - menuRect.width - 8);
                    if (left < 8) left = Math.max(8, Math.min(buttonRect.left, window.innerWidth - menuRect.width - 8));
                    var top = buttonRect.bottom + 6;
                    if (top + menuRect.height > window.innerHeight - 8) {
                        top = buttonRect.top - menuRect.height - 6;
                        if (top < 8) top = Math.max(8, window.innerHeight - menuRect.height - 8);
                    }
                    sortMenu.style.left = Math.round(left) + 'px';
                    sortMenu.style.top = Math.round(top) + 'px';
                }
            });
            document.addEventListener('click', function (e) {
                if (!sortMenu.hidden && !sortMenu.contains(e.target)) { sortMenu.hidden = true; sortBtn.setAttribute('aria-expanded', 'false'); }
            });
            sortMenu.querySelectorAll('[data-sort]').forEach(function (b) {
                b.addEventListener('click', function () {
                    state.sort = b.getAttribute('data-sort');
                    sortMenu.querySelectorAll('[data-sort]').forEach(function (x) {
                        x.classList.toggle('active', x === b);
                        x.setAttribute('aria-selected', String(x === b));
                    });
                    $('sortLabel').textContent = state.sort[0].toUpperCase() + state.sort.slice(1);
                    sortMenu.hidden = true;
                    sortBtn.setAttribute('aria-expanded', 'false');
                    render();
                });
            });
        }

        var search = document.querySelector('[data-wiki-search]');
        if (search) {
            search.addEventListener('input', function () {
                state.search = search.value.trim();
                render();
            });
            var clearBtn = document.querySelector('.wiki-search-clear');
            if (clearBtn) {
                clearBtn.addEventListener('click', function () {
                    search.value = '';
                    state.search = '';
                    render();
                    search.focus();
                });
            }
        }
    }

    function bindCreateUploadMenu() {
        var wrap = $('createUploadWrap');
        var button = $('createUploadBtn');
        var menu = $('createUploadMenu');
        if (!wrap || !button || !menu) return;

        var menuAnimation = null;

        function setOpen(open) {
            var activePill = $('sidebarActivePill');
            if (activePill) activePill.classList.add('is-tracking');
            var startHeight = menu.getBoundingClientRect().height;
            if (menuAnimation) {
                menuAnimation.cancel();
                menuAnimation = null;
            }
            menu.style.height = startHeight + 'px';
            if (open) {
                menu.inert = false;
                menu.setAttribute('aria-hidden', 'false');
                wrap.classList.remove('closing');
                wrap.classList.add('open');
            } else {
                if (menu.contains(document.activeElement)) {
                    button.focus();
                }
                wrap.classList.remove('open');
                wrap.classList.add('closing');
                menu.setAttribute('aria-hidden', 'true');
                menu.inert = true;
            }
            button.setAttribute('aria-expanded', String(open));
            updateNavPill();

            if (menu.animate) {
                var endHeight = open ? menu.scrollHeight : 0;
                var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                menuAnimation = menu.animate(
                    [{ height: startHeight + 'px' }, { height: endHeight + 'px' }],
                    { duration: reduceMotion ? 1 : 460, easing: 'cubic-bezier(.22,1,.36,1)' }
                );
                menuAnimation.onfinish = function () {
                    menuAnimation = null;
                    if (wrap.classList.contains('open')) menu.style.height = 'auto';
                    else {
                        menu.style.height = '0px';
                        wrap.classList.remove('closing');
                    }
                    updateNavPill();
                    if (activePill) activePill.classList.remove('is-tracking');
                };
            } else {
                menu.style.height = open ? 'auto' : '0px';
                if (!open) wrap.classList.remove('closing');
                if (activePill) activePill.classList.remove('is-tracking');
            }
        }

        button.addEventListener('click', function (event) {
            event.stopPropagation();
            var opening = !wrap.classList.contains('open');
            if (opening && state.shareCtx && !canEditShared()) { if (window.showToast) window.showToast('View-only share: you cannot add files here.'); return; }
            if (opening && state.shareCtx) { setOpen(opening); return; }
            if (opening && state.view !== 'mydrive') {
                state.view = 'mydrive';
                state.folderId = null;
                setActiveNav('mydrive');
                switchPage(render);
            }
            setOpen(opening);
        });
        menu.addEventListener('click', function (event) {
            var action = event.target.closest('[data-create-action]');
            if (!action) return;
            setOpen(false);
            if (action.getAttribute('data-create-action') === 'folder') {
                newFolder();
            } else {
                chooseUploads(action.getAttribute('data-create-action') === 'directory');
            }
        });
        document.addEventListener('click', function (event) {
            if (!wrap.contains(event.target) && wrap.classList.contains('open')) setOpen(false);
        });
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && wrap.classList.contains('open')) {
                setOpen(false);
                button.focus();
            }
        });
        if (window.ResizeObserver) {
            var menuResizeObserver = new window.ResizeObserver(updateNavPill);
            menuResizeObserver.observe(wrap);
            menuResizeObserver.observe(wrap.parentElement);
        } else {
            menu.addEventListener('transitionrun', updateNavPill);
        }
    }

    function chooseUploads(directory) {
        var input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        if (directory) { input.webkitdirectory = true; input.setAttribute('directory', ''); }
        input.accept = '*/*';
        input.addEventListener('change', function () { importFiles(Array.prototype.slice.call(input.files || [])); });
        input.click();
    }

    var lastUploadToastAt = 0;
    var lastUploadToastPct = -1;
    function toastUploadProgress(title, percent, sub) {
        if (!window.showToast) return;
        var now = Date.now();
        var pct = (percent === null || percent === undefined) ? null : Math.round(percent);
        if (pct !== null && lastUploadToastPct >= 0 && Math.abs(pct - lastUploadToastPct) < 2 && now - lastUploadToastAt < 800) return;
        if (pct === null && now - lastUploadToastAt < 800) return;
        lastUploadToastAt = now;
        lastUploadToastPct = pct === null ? -1 : pct;
        var message = 'Uploading “' + title + '”' + (pct === null ? '…' : ' — ' + pct + '%');
        if (sub) message += ' (' + sub + ')';
        window.showToast(message);
    }
    function readFileAsDataUrl(file, onProgress) {
        return new Promise(function (resolve, reject) {
            var reader = new FileReader();
            if (typeof onProgress === 'function') {
                reader.addEventListener('progress', function (event) {
                    if (event.lengthComputable) onProgress(event.loaded, event.total);
                });
            }
            reader.onload = function () { resolve(String(reader.result || '')); };
            reader.onerror = function () { reject(reader.error || new Error('Unable to read file')); };
            reader.readAsDataURL(file);
        });
    }

    async function importFiles(selected, targetFolderId) {
        if (!selected.length) return;
        if (state.shareCtx) return uploadSharedFiles(selected, targetFolderId);
        var entries = selected.map(function (entry) {
            return entry && entry.file ? entry : { file: entry, relativePath: entry && entry.webkitRelativePath || '' };
        }).filter(function (entry) { return entry.file; });
        if (!entries.length) return;
        var baseParent = targetFolderId !== undefined ? (targetFolderId || null) : (state.view === 'mydrive' ? state.folderId : null);
        state.view = 'mydrive';
        state.folderId = baseParent;
        setActiveNav('mydrive');
        renderCrumbs();
        showSkeleton();
        var totalBytes = entries.reduce(function (sum, e) { return sum + (e.file.size || 0); }, 0);
        var completedBytes = 0;
        var importedIds = [];
        var uploadTitle = entries.length === 1 ? (entries[0].file.name || 'file') : (entries.length + ' files');
        toastUploadProgress(uploadTitle, totalBytes ? 0 : null, 'Reading files…');
        try {
            for (var i = 0; i < entries.length; i++) {
                var entry = entries[i];
                var file = entry.file;
                var parent = baseParent;
                var relative = entry.relativePath || file.webkitRelativePath || '';
                if (relative) {
                    var parts = relative.split('/').filter(Boolean);
                    parts.pop();
                    parts.forEach(function (part) {
                        var found = folders.find(function (f) { return f.parent === parent && f.name === part && !f.trashed; });
                        if (!found) { found = { id: 'folder_' + randomToken(10), name: part, parent: parent }; folders.push(found); }
                        parent = found.id;
                    });
                }
                var name = file.name || 'Untitled file';
                var ext = name.split('.').pop().toLowerCase();
                var type = /^(png|jpe?g|gif|webp|avif|bmp|svg|heic|tiff?)$/.test(ext) ? 'image' : (ext === 'pdf' ? 'pdf' : (ext === 'zip' ? 'archive' : 'other'));
                var previewText = '';
                if (isTextLikeFile({ name: name, mimeType: file.type || 'application/octet-stream' })) {
                    try { previewText = (await file.text()).slice(0, 20000); } catch (_) {}
                }
                var dataUrl = await readFileAsDataUrl(file, function (loaded) {
                    toastUploadProgress(name, totalBytes ? ((completedBytes + (loaded || 0)) / totalBytes) * 100 : null, 'Reading…');
                });
                var recordId = 'file_' + randomToken(12);
                files.push({ id: recordId, name: name, type: type, folder: parent, size: formatBytes(file.size), sizeBytes: file.size, mimeType: file.type || 'application/octet-stream', dataUrl: dataUrl, previewText: previewText, modifiedAt: Date.now(), metaUpdatedAt: Date.now(), modified: 'Just now', created: new Date().toISOString(), starred: false, shared: false, trashed: false });
                markNewDriveFile(files[files.length - 1]);
                importedIds.push(recordId);
                completedBytes += file.size || 0;
                toastUploadProgress(name, totalBytes ? (completedBytes / totalBytes) * 100 : null, 'Reading…');
            }
            toastUploadProgress(uploadTitle, null, 'Saving locally…');
            await saveDriveData();
            var verifyStorage = storage();
            if (verifyStorage && typeof verifyStorage.getRaw === 'function') {
                for (var verifyIndex = 0; verifyIndex < importedIds.length; verifyIndex++) {
                    var storedRaw = await verifyStorage.getRaw(FILES_CONTENT_PREFIX + importedIds[verifyIndex]);
                    if (storedRaw == null) throw new Error('File was not saved locally (storage unavailable or full).');
                }
            }
            if (window.showToast) window.showToast(entries.length + (entries.length === 1 ? ' file uploaded' : ' files uploaded'));
            render();
        } catch (error) {
            console.warn('[Drive] upload failed', error);
            if (window.showToast) window.showToast('Could not upload these files. Check available storage and try again.');
            render();
        }
    }

    /* ---------------- drag & drop ---------------- */

    var dropHighlightEl = null;
    var internalDrag = null;

    function dragHasType(dataTransfer, type) {
        if (!dataTransfer || !dataTransfer.types) return false;
        var types = dataTransfer.types;
        for (var i = 0; i < types.length; i++) { if (types[i] === type) return true; }
        return false;
    }

    function isExternalDrag(dataTransfer) {
        if (!dataTransfer) return false;
        if (dragHasType(dataTransfer, 'Files')) return true;
        return !!(dataTransfer.files && dataTransfer.files.length > 0);
    }

    function readDriveDragPayload(dataTransfer) {
        if (!dataTransfer) return null;
        try {
            var raw = dataTransfer.getData('application/x-emerald-drive');
            if (!raw) return null;
            var payload = JSON.parse(raw);
            return payload && payload.id ? payload : null;
        } catch (_) { return null; }
    }

    function clearDropHighlight() {
        if (!dropHighlightEl) return;
        dropHighlightEl.classList.remove('is-drop-target', 'is-drop-active');
        dropHighlightEl = null;
    }

    function setDropHighlight(element) {
        if (dropHighlightEl === element) return;
        clearDropHighlight();
        dropHighlightEl = element;
        if (element) element.classList.add(element.id === 'driveContent' ? 'is-drop-active' : 'is-drop-target');
    }

    function dropZoneElement(event) {
        var target = event.target;
        if (!target || !target.closest) return null;
        return target.closest('[data-folder],[data-crumb]');
    }

    function dropTargetFolderId(event) {
        var zone = dropZoneElement(event);
        if (!zone) return state.view === 'mydrive' ? state.folderId : null;
        if (zone.hasAttribute('data-crumb')) {
            var crumb = zone.getAttribute('data-crumb');
            return crumb === 'root' ? null : crumb;
        }
        var folder = folders.find(function (f) { return String(f.id) === zone.getAttribute('data-folder') && !f.trashed; });
        return folder ? folder.id : null;
    }

    function readDroppedEntry(entry, path) {
        return new Promise(function (resolve) {
            if (!entry) { resolve([]); return; }
            if (entry.isFile) {
                entry.file(function (file) { resolve([{ file: file, relativePath: path + file.name }]); }, function () { resolve([]); });
                return;
            }
            if (entry.isDirectory) {
                var reader = entry.createReader();
                var children = [];
                var readBatch = function () {
                    reader.readEntries(function (batch) {
                        if (!batch.length) {
                            Promise.all(children.map(function (child) { return readDroppedEntry(child, path + entry.name + '/'); })).then(function (groups) {
                                resolve(groups.reduce(function (all, group) { return all.concat(group); }, []));
                            });
                            return;
                        }
                        children = children.concat(Array.prototype.slice.call(batch));
                        readBatch();
                    }, function () { resolve([]); });
                };
                readBatch();
                return;
            }
            resolve([]);
        });
    }

    function droppedFileFallback(dataTransfer) {
        return Array.prototype.slice.call(dataTransfer && dataTransfer.files || []).map(function (file) {
            return { file: file, relativePath: file.webkitRelativePath || '' };
        });
    }

    function readDroppedFiles(dataTransfer) {
        var items = dataTransfer && dataTransfer.items;
        if (!items || !items.length) return Promise.resolve(droppedFileFallback(dataTransfer));
        var entries = [];
        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            if (!item || item.kind !== 'file') continue;
            var entry = item.webkitGetAsEntry && item.webkitGetAsEntry();
            if (entry) { entries.push(entry); continue; }
            var file = item.getAsFile && item.getAsFile();
            if (file) entries.push({ isFile: true, isDirectory: false, name: file.name, file: (function (captured) { return function (cb) { cb(captured); }; })(file) });
        }
        if (!entries.length) return Promise.resolve(droppedFileFallback(dataTransfer));
        return Promise.all(entries.map(function (entry) { return readDroppedEntry(entry, ''); })).then(function (groups) {
            return groups.reduce(function (all, group) { return all.concat(group); }, []);
        });
    }

    function bindDragAndDrop() {
        var overlay = document.createElement('div');
        overlay.className = 'drive-drop-overlay';
        document.body.appendChild(overlay);
        function showOverlay(active) { overlay.classList.toggle('is-active', !!active); }

        document.addEventListener('dragstart', function (event) {
            var card = event.target && event.target.closest ? event.target.closest('[data-file],[data-folder]') : null;
            if (!card) return;
            clearDriveSelection();
            var isFolder = card.hasAttribute('data-folder');
            var id = isFolder ? card.getAttribute('data-folder') : card.getAttribute('data-file');
            var item = isFolder
                ? folders.find(function (f) { return String(f.id) === String(id); })
                : files.find(function (f) { return String(f.id) === String(id); });
            if (!item || item.trashed || (isFolder && isSuiteFolder(item))) { event.preventDefault(); return; }
            selectedDriveItem = item;
            internalDrag = { kind: isFolder ? 'folder' : 'file', id: String(item.id) };
            try {
                event.dataTransfer.setData('application/x-emerald-drive', JSON.stringify(internalDrag));
                event.dataTransfer.setData('text/plain', item.name || '');
                event.dataTransfer.effectAllowed = 'move';
            } catch (_) {}
            card.classList.add('is-dragging');
        });

        document.addEventListener('dragend', function (event) {
            var card = event.target && event.target.closest ? event.target.closest('.is-dragging') : null;
            if (card) card.classList.remove('is-dragging');
            internalDrag = null;
            clearDropHighlight();
            showOverlay(false);
        });

        document.addEventListener('dragover', function (event) {
            var external = isExternalDrag(event.dataTransfer);
            var internal = !external && (!!internalDrag || dragHasType(event.dataTransfer, 'application/x-emerald-drive'));
            if (!internal && !external) return;
            event.preventDefault();
            if (event.dataTransfer) event.dataTransfer.dropEffect = internal ? 'move' : 'copy';
            var zone = dropZoneElement(event);
            if (external) {
                showOverlay(true);
                if (zone) setDropHighlight(zone); else setDropHighlight(null);
            } else {
                showOverlay(false);
                if (zone) setDropHighlight(zone); else setDropHighlight(null);
            }
        });

        document.addEventListener('dragleave', function (event) {
            if (event.relatedTarget) return;
            showOverlay(false);
            clearDropHighlight();
        });

        document.addEventListener('drop', async function (event) {
            var external = isExternalDrag(event.dataTransfer);
            var internal = external ? null : (readDriveDragPayload(event.dataTransfer) || internalDrag);
            internalDrag = null;
            if (!internal && !external) return;
            event.preventDefault();
            showOverlay(false);
            var zone = dropZoneElement(event);
            var targetFolderId = dropTargetFolderId(event);
            clearDropHighlight();

            if (internal) {
                if (state.view !== 'mydrive') {
                    if (window.showToast) window.showToast('Open My Drive to move items between folders.');
                    return;
                }
                var isFolder = internal.kind === 'folder';
                var item = isFolder
                    ? folders.find(function (f) { return String(f.id) === String(internal.id); })
                    : files.find(function (f) { return String(f.id) === String(internal.id); });
                if (!item || item.trashed) return;
                if (!zone) {
                    if (window.showToast) window.showToast('Drop onto a folder to move this item.');
                    return;
                }
                var currentParent = isFolder ? item.parent : item.folder;
                if (String(currentParent || '') === String(targetFolderId || '')) return;
                driveClipboard = { itemId: String(item.id), driveKey: item.driveKey || null, isFolder: isFolder, mode: 'move' };
                await pasteDriveClipboard(targetFolderId || null);
                return;
            }

            var dropped = await readDroppedFiles(event.dataTransfer);
            if (!dropped.length) return;
            var dropParent = zone ? targetFolderId : (state.view === 'mydrive' ? state.folderId : null);
            await importFiles(dropped, dropParent);
        });
    }

    /* ---------------- sidebar nav ---------------- */

    function bindSidebarNav() {
        document.querySelectorAll('[data-drive-nav]').forEach(function (b) {
            b.addEventListener('click', function () {
                var nav = b.getAttribute('data-drive-nav');
                if (state.shareCtx) exitShareCtx();
                state.view = nav;
                state.folderId = null;
                setActiveNav(state.view);
                updateDriveUrl(true);
                if (nav === 'shared') { loadShareMembers().then(function () { switchPage(render); }); return; }
                switchPage(render);
            });
        });
    }

    /* ---------------- theme ---------------- */

    var STORE_THEME = 'emeraldcore.wiki.theme';

    function readStore(key, fallback) {
        try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (e) { return fallback; }
    }
    function writeStore(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { }
    }

    function applyTheme(theme) {
        var resolved = theme === 'dark' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-wiki-theme', resolved);
        var btn = document.querySelector('.wiki-theme-btn');
        if (btn) {
            var label = 'Theme: ' + resolved + '. Click to switch.';
            btn.setAttribute('aria-label', label);
            btn.setAttribute('title', label);
        }
    }

    function initTheme() {
        applyTheme(readStore(STORE_THEME, 'light'));
        var btn = document.querySelector('.wiki-theme-btn');
        if (!btn) return;
        btn.addEventListener('click', function () {
            var next = readStore(STORE_THEME, 'light') === 'dark' ? 'light' : 'dark';
            writeStore(STORE_THEME, next);
            applyTheme(next);
        });
    }

    /* ---------------- account profile ---------------- */

    function sanitizePhotoUrl(value) {
        if (!value || typeof value !== 'string') return '';
        var trimmed = value.trim();
        if (!trimmed) return '';
        if (/^data:image\/(?:png|jpe?g|gif|webp|avif|bmp);/i.test(trimmed)) return trimmed;
        try {
            var parsed = new URL(trimmed, window.location.origin);
            if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
            return parsed.href;
        } catch (_) { return ''; }
    }

    async function renderAccountProfile() {
        try {
            var session = (window.EmeraldAuth && window.EmeraldAuth.getSession) ? await window.EmeraldAuth.getSession() : null;
            var user = session && session.user;
            var email = user && (user.email || user.username) || '';
            var profile = null;
            var store = storage();
            if (store && store.ready) await store.ready();
            if (store && store.getJSON) profile = await store.getJSON('emerald.account.profile');
            if (!profile && email) {
                try { profile = JSON.parse(localStorage.getItem('emerald.account.profile.' + email) || 'null'); } catch (_) {}
            }
            var name = (profile && profile.name) || (user && (user.name || user.displayName)) || (email ? email.split('@')[0] : 'Emerald user');
            currentUserName = name;
            updateHomeGreeting();
            var photo = (profile && typeof profile.photo === 'string') ? sanitizePhotoUrl(profile.photo) : '';
            var initial = (name.trim()[0] || 'E').toUpperCase();

            var profileBtn = $('profileBtn');
            if (profileBtn) profileBtn.title = name;
            var profileInitial = $('profileInitial');
            if (profileInitial) profileInitial.textContent = initial;
            var accountPopInitial = $('accountPopInitial');
            if (accountPopInitial) accountPopInitial.textContent = initial;
            var accountPopName = $('accountPopName');
            if (accountPopName) accountPopName.textContent = name;
            var accountPopEmail = $('accountPopEmail');
            if (accountPopEmail) { accountPopEmail.textContent = email; accountPopEmail.title = email; }

            var isGoogle = String(user && user.provider || '').toLowerCase() === 'google';
            var accountProvider = $('accountProvider');
            if (accountProvider) {
                accountProvider.innerHTML = isGoogle
                    ? '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15Z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20 20 0 0 0 24 44Z"/><path fill="#FBBC05" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.3H5.8a20 20 0 0 0 0 17.8l6.8-5.3Z"/><path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 6 29.5 4 24 4A20 20 0 0 0 5.8 15.1l6.8 5.3C14.2 15.6 18.7 12 24 12Z"/></svg><span>Google</span>'
                    : '<img src="/assets/images/favicon.webp" alt=""><span>EmeraldNetwork</span>';
            }

            if (photo) {
                try {
                    var blob = null;
                    if (typeof photo === 'string' && photo.indexOf('data:') === 0) {
                        var decodedPhoto = bytesFromBase64DataUrl(photo);
                        if (decodedPhoto && /^image\//.test(decodedPhoto.mime || '')) blob = new Blob([decodedPhoto.bytes], { type: decodedPhoto.mime });
                    } else {
                        var res = await fetch(photo, { mode: 'cors', credentials: 'omit' });
                        blob = res.ok ? await res.blob() : null;
                    }
                    if (blob && /^image\//.test(blob.type || '')) {
                        var obj = URL.createObjectURL(blob);
                        ['profileAvatar', 'accountPopAvatar'].forEach(function (id) {
                            var img = $(id);
                            if (!img) return;
                            if (img._driveAvatarObjUrl) { try { URL.revokeObjectURL(img._driveAvatarObjUrl); } catch (_) {} }
                            img._driveAvatarObjUrl = obj;
                            img.src = obj;
                            img.hidden = false;
                        });
                        if (profileInitial) profileInitial.hidden = true;
                        var accountPopInitial = $('accountPopInitial');
                        if (accountPopInitial) accountPopInitial.hidden = true;
                    } else {
                        if (profileInitial) profileInitial.hidden = false;
                        var api = $('accountPopInitial');
                        if (api) api.hidden = false;
                    }
                } catch (_) {
                    if (profileInitial) profileInitial.hidden = false;
                    var api2 = $('accountPopInitial');
                    if (api2) api2.hidden = false;
                }
            } else {
                if (profileInitial) profileInitial.hidden = false;
                var api3 = $('accountPopInitial');
                if (api3) api3.hidden = false;
            }
        } catch (_) {}
    }

    function bindProfile() {
        var profileBtn = $('profileBtn');
        var accountPop = $('accountPop');
        if (!profileBtn || !accountPop) return;
        var hideAccount = function () {
            accountPop.hidden = true;
            profileBtn.setAttribute('aria-expanded', 'false');
        };
        profileBtn.addEventListener('click', function () {
            accountPop.hidden = !accountPop.hidden;
            profileBtn.setAttribute('aria-expanded', String(!accountPop.hidden));
        });
        document.addEventListener('mousedown', function (e) {
            if (!accountPop.hidden && !accountPop.contains(e.target) && !profileBtn.contains(e.target)) hideAccount();
        });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hideAccount(); });
        var signOut = $('accountSignOut');
        if (signOut) {
            signOut.addEventListener('click', async function () {
                if (window.EmeraldAuth && window.EmeraldAuth.logoutCurrentDevice) await window.EmeraldAuth.logoutCurrentDevice();
                window.location.href = '/account';
            });
        }
    }

    /* ---------------- mobile sidebar ---------------- */

    function openMobileSidebar() {
        var sb = document.getElementById('sidebar');
        var bd = document.getElementById('sidebarBackdrop');
        if (sb) sb.classList.add('mobile-open');
        if (bd) bd.classList.add('visible');
    }
    function closeMobileSidebar() {
        var sb = document.getElementById('sidebar');
        var bd = document.getElementById('sidebarBackdrop');
        if (sb) sb.classList.remove('mobile-open');
        if (bd) bd.classList.remove('visible');
    }
    async function newFolder() {
        if (state.shareCtx) {
            if (!canEditShared()) { if (window.showToast) window.showToast('View-only share: you cannot create folders here.'); return; }
            var sharedResult = await showDriveModal({ title: 'Create a folder', icon: 'folder', message: 'Choose a name for your new folder.', input: { value: 'New folder', label: 'Folder name' }, primaryLabel: 'Create folder' });
            if (!sharedResult.confirmed) return;
            var sharedName = String(sharedResult.value || '').trim();
            if (!sharedName) { if (window.showToast) window.showToast('Folder name cannot be empty'); return; }
            try {
                await shareOp({ action: 'create-folder', parentPath: state.shareCtx.pathNames.slice(), name: sharedName, clientId: 'folder_' + randomToken(9) });
                await loadShareTree(); render();
            } catch (error) { if (window.showToast) window.showToast(error.message || 'Could not create the folder.'); }
            return;
        }
        var result = await showDriveModal({ title: 'Create a folder', icon: 'folder', message: 'Choose a name for your new folder.', input: { value: 'New folder', label: 'Folder name' }, primaryLabel: 'Create folder' });
        if (!result.confirmed) return;
        var name = String(result.value || '').trim();
        if (!name) { if (window.showToast) window.showToast('Folder name cannot be empty'); return; }
        var parent = state.view === 'mydrive' ? state.folderId : null;
        if (folders.some(function (f) { return f.parent === parent && f.name.toLowerCase() === name.toLowerCase() && !f.trashed; })) { if (window.showToast) window.showToast('A folder with that name already exists here'); return; }
        folders.push({ id: 'folder_' + randomToken(9), name: name, parent: parent });
        markFolder(folders[folders.length - 1]);
        await saveDriveData();
        state.view = 'mydrive';
        setActiveNav('mydrive');
        render();
        closeMobileSidebar();
    }

    window.openMobileSidebar = openMobileSidebar;
    window.closeMobileSidebar = closeMobileSidebar;
    window.newFolder = newFolder;

    /* ---------------- link sharing (Drive) ----------------
       Anyone with the link can open the shared file/folder in the
       share's role (view/edit) until the owner closes the session. Content
       lives in the owner's sync keys; the auth worker authorizes every
       request. Mirrors the EmeraldSuite collab share modal. */

    var SHARE_MEMBER_PREFIX = 'emerald.drive.sharemember.';
    var SHARE_STARS_KEY = 'emerald.drive.sharedStars';
    var SHARE_TOKENS_KEY = 'emerald.drive.shareTokens';
    var ownedSharesByRootKey = Object.create(null);
    var ownedSharesList = [];
    var shareMembers = [];
    var collabMemberships = [];
    var sharedStars = Object.create(null);
    var shareTreeEntries = [];
    var driveShareModalCtx = null;
    state.shareCtx = null;

    function shareApiBase() {
        try { if (window.EmeraldAuth && window.EmeraldAuth.getApiBase) return window.EmeraldAuth.getApiBase().replace(/\/+$/, ''); } catch (_) {}
        return '';
    }

    async function shareAuthToken() {
        try {
            if (window.EmeraldAuth && window.EmeraldAuth.getSession) {
                var session = await window.EmeraldAuth.getSession();
                return session && session.token ? session.token : '';
            }
        } catch (_) {}
        return '';
    }

    async function shareFetch(path, opts) {
        opts = opts || {};
        var token = await shareAuthToken();
        var headers = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = 'Bearer ' + token;
        if (opts.shareToken) headers['X-Drive-Share-Token'] = opts.shareToken;
        var res = await fetch(shareApiBase() + path, {
            method: opts.method || 'GET', headers: headers,
            body: opts.body ? JSON.stringify(opts.body) : undefined
        });
        var json = {};
        try { json = await res.json(); } catch (_) {}
        if (!res.ok) {
            var err = new Error(json.error || ('Sharing request failed (' + res.status + ')'));
            err.status = res.status; err.code = json.code || '';
            console.warn('[drive-share] request failed', path, res.status, json);
            throw err;
        }
        return json;
    }

    function shareOp(body) {
        return shareFetch('/api/auth/drive-shares/' + encodeURIComponent(state.shareCtx.shareId) + '/ops', {
            method: 'POST', shareToken: state.shareCtx.token, body: body
        });
    }

    function canEditShared() {
        return !!state.shareCtx && (state.shareCtx.role === 'edit' || state.shareCtx.isOwner);
    }

    function shareRootKeyFor(item, isFolder) {
        if (isFolder) return 'folder:' + item.id;
        if (item.driveKey) return item.driveKey;
        if (item.externalApp && item.appType) return item.appType + ':' + item.id;
        return 'drive:' + item.id;
    }

    function ownedShareFor(item, isFolder) {
        return ownedSharesByRootKey[shareRootKeyFor(item, isFolder)] || null;
    }

    function isEmeraldSuiteItem(item, isFolder) {
        if (!item) return false;
        if (isFolder) {
            if (isSuiteFolder(item)) return true;
            var folderGuard = new Set();
            var currentFolder = item.parent;
            while (currentFolder && !folderGuard.has(String(currentFolder))) {
                if (String(currentFolder) === 'emerald-suite-root-folder') return true;
                folderGuard.add(String(currentFolder));
                var parent = folders.find(function (f) { return String(f.id) === String(currentFolder); });
                currentFolder = parent ? parent.parent : null;
            }
            return false;
        }
        if (item.appType && ['docs', 'notes', 'slides', 'sheets'].indexOf(item.appType) !== -1) return true;
        var fileGuard = new Set();
        var current = item.folder;
        while (current && !fileGuard.has(String(current))) {
            if (String(current) === 'emerald-suite-root-folder' || isSuiteFolder({ id: current })) return true;
            fileGuard.add(String(current));
            var folder = folders.find(function (f) { return String(f.id) === String(current); });
            current = folder ? folder.parent : null;
        }
        return false;
    }

    function isInsideOwnedShare(item, isFolder) {
        var roots = Object.create(null);
        ownedSharesList.forEach(function (share) {
            if (share.kind === 'folder') roots[String(share.rootId)] = true;
        });
        if (!Object.keys(roots).length) return false;
        var current = isFolder ? item.parent : item.folder;
        var guard = new Set();
        while (current && !guard.has(String(current))) {
            if (roots[String(current)]) return true;
            guard.add(String(current));
            var folder = folders.find(function (f) { return String(f.id) === String(current); });
            current = folder ? folder.parent : null;
        }
        return false;
    }

    function buildShareLink(shareId, token, ownerName) {
        return location.origin + '/drive?shared=' + encodeURIComponent(shareId + '.' + token) + '&path=' + encodeURIComponent(ownerName || 'shared');
    }

    function shareTokenStore() {
        try {
            var parsed = JSON.parse(localStorage.getItem(SHARE_TOKENS_KEY) || '{}');
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (_) { return {}; }
    }

    function shareTokenFor(rootKey) {
        return shareTokenStore()[rootKey] || null;
    }

    function rememberShareToken(rootKey, id, token) {
        var store = shareTokenStore();
        store[rootKey] = { id: id, token: token };
        try { localStorage.setItem(SHARE_TOKENS_KEY, JSON.stringify(store)); } catch (_) {}
    }

    function forgetShareToken(rootKey) {
        var store = shareTokenStore();
        delete store[rootKey];
        try { localStorage.setItem(SHARE_TOKENS_KEY, JSON.stringify(store)); } catch (_) {}
    }

    function ownedShareLinkFor(item, isFolder) {
        var share = ownedShareFor(item, isFolder);
        if (!share) return null;
        var rec = shareTokenFor(share.rootKey);
        if (!rec || rec.id !== share.id || !rec.token) return null;
        return buildShareLink(share.id, rec.token, share.ownerName);
    }

    function applyShareDots() {
        files.forEach(function (file) { file._shareActive = !!ownedShareFor(file, false); });
        folders.forEach(function (folder) { folder._shareActive = !!ownedSharesByRootKey['folder:' + folder.id]; });
    }

    async function loadOwnedShares() {
        var res = await shareFetch('/api/auth/drive-shares/owned');
        ownedSharesList = Array.isArray(res.shares) ? res.shares : [];
        ownedSharesByRootKey = Object.create(null);
        ownedSharesList.forEach(function (share) { ownedSharesByRootKey[share.rootKey] = share; });
        applyShareDots();
        return ownedSharesList;
    }

    async function loadSharedStars() {
        var s = storage();
        try {
            var parsed = s && s.getJSON ? await s.getJSON(SHARE_STARS_KEY) : null;
            sharedStars = parsed && typeof parsed === 'object' ? parsed : Object.create(null);
        } catch (_) { sharedStars = Object.create(null); }
    }

    function saveSharedStars() {
        var s = storage();
        if (s && s.setJSON) s.setJSON(SHARE_STARS_KEY, sharedStars).catch(function () {});
    }

    function sharedStarKey(entry) {
        return state.shareCtx.shareId + ':' + (entry.driveKey || ('folder:' + entry.id));
    }

    async function saveShareMember(rec) {
        var s = storage();
        if (s && s.setJSON) { try { await s.setJSON(SHARE_MEMBER_PREFIX + rec.shareId, rec); } catch (_) {} }
    }

    var shareMembersLoaded = false;
    var shareMembersLoadPromise = null;

    function loadShareMembers() {
        if (shareMembersLoadPromise) return shareMembersLoadPromise;
        shareMembersLoadPromise = (async function () {
            var s = storage();
            var local = [];
            if (s && s.listKeys && s.getJSON) {
                try {
                    var keys = await s.listKeys();
                    for (var i = 0; i < keys.length; i++) {
                        if (typeof keys[i] !== 'string' || keys[i].indexOf(SHARE_MEMBER_PREFIX) !== 0) continue;
                        try {
                            var rec = await s.getJSON(keys[i]);
                            if (rec && rec.shareId && rec.token) local.push(rec);
                        } catch (_) {}
                    }
                } catch (_) {}
            }
            local.sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
            await loadCollabMemberships();
            var endedShareIds = [];
            for (var j = 0; j < local.length; j++) {
                var member = local[j];
                try {
                    var meta = await shareFetch('/api/auth/drive-shares/' + encodeURIComponent(member.shareId), { shareToken: member.token });
                    member.role = meta.role || member.role;
                    member.title = (meta.share && meta.share.title) || member.title;
                    member.ownerName = meta.ownerName || member.ownerName;
                    member.kind = (meta.share && meta.share.kind) || member.kind;
                    member.ended = false;
                } catch (error) {
                    if (error && error.status === 410) endedShareIds.push(member.shareId);
                }
            }
            shareMembers = local.filter(function (m) { return endedShareIds.indexOf(m.shareId) === -1; });
            shareMembersLoaded = true;
            if (endedShareIds.length) {
                await Promise.all(endedShareIds.map(function (id) { return forgetShareMember(id); }));
            }
            return shareMembers;
        })();
        shareMembersLoadPromise.then(function () { shareMembersLoadPromise = null; }, function () { shareMembersLoadPromise = null; });
        return shareMembersLoadPromise;
    }

    function collabAuthHash(token) {
        var h = 2166136261 >>> 0;
        for (var i = 0; i < token.length; i++) {
            h ^= token.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return (h >>> 0).toString(36);
    }

    async function forgetShareMember(shareId) {
        var s = storage();
        try { if (s && s.delete) await s.delete(SHARE_MEMBER_PREFIX + shareId); } catch (_) {}
        shareMembers = shareMembers.filter(function (m) { return m.shareId !== shareId; });
    }

    var shareLiveTimer = null;
    var shareCtxPollInFlight = false;

    async function pollShareCtxMeta() {
        if (!state.shareCtx || shareCtxPollInFlight || document.hidden) return;
        var ctx = state.shareCtx;
        shareCtxPollInFlight = true;
        try {
            var meta = await shareFetch('/api/auth/drive-shares/' + encodeURIComponent(ctx.shareId), { shareToken: ctx.token });
            if (state.shareCtx !== ctx) return;
            var newRole = meta.role || ctx.role;
            if (newRole !== ctx.role) {
                ctx.role = newRole;
                render();
                if (window.showToast) window.showToast(newRole === 'edit' ? 'Your access changed to Can edit' : 'Your access changed to Can view');
            }
        } catch (error) {
            if (error && error.status === 410 && state.shareCtx === ctx) {
                var endedId = ctx.shareId;
                exitShareCtx();
                state.view = 'shared';
                setActiveNav('shared');
                updateDriveUrl(true);
                await forgetShareMember(endedId);
                await loadShareMembers();
                if (window.showToast) window.showToast('Sharing has ended for this item.');
                render();
            }
        } finally { shareCtxPollInFlight = false; }
    }

    async function refreshShareMembersMeta() {
        if (document.hidden || state.shareCtx || state.view !== 'shared' || !shareMembers.length) return;
        var changed = false;
        var endedShareIds = [];
        var snapshot = shareMembers.slice();
        for (var j = 0; j < snapshot.length; j++) {
            var member = snapshot[j];
            try {
                var meta = await shareFetch('/api/auth/drive-shares/' + encodeURIComponent(member.shareId), { shareToken: member.token });
                var newRole = meta.role || member.role;
                var newTitle = (meta.share && meta.share.title) || member.title;
                if (newRole !== member.role || newTitle !== member.title) { member.role = newRole; member.title = newTitle; changed = true; }
            } catch (error) {
                if (error && error.status === 410) endedShareIds.push(member.shareId);
            }
        }
        if (endedShareIds.length) {
            shareMembers = shareMembers.filter(function (m) { return endedShareIds.indexOf(m.shareId) === -1; });
            changed = true;
            await Promise.all(endedShareIds.map(function (id) { return forgetShareMember(id); }));
        }
        if (changed && state.view === 'shared' && !state.shareCtx) render();
    }

    async function pollOwnerShareModalLive() {
        var modal = driveShareModalEl('driveShareModal');
        var ctx = driveShareModalCtx;
        if (!modal || modal.hidden || !ctx || !ctx.share || ctx.rolePending || document.hidden) return;
        try {
            var meta = await shareFetch('/api/auth/drive-shares/' + encodeURIComponent(ctx.share.id));
            if (meta.role && meta.role !== ctx.share.role) {
                ctx.share.role = meta.role;
                renderDriveShareModal();
            }
        } catch (error) {
            if (error && error.status === 410 && driveShareModalCtx === ctx && ctx.share) {
                var closed = ctx.share;
                forgetShareToken(ctx.rootKey);
                delete ownedSharesByRootKey[ctx.rootKey];
                ownedSharesList = ownedSharesList.filter(function (s) { return s.id !== closed.id; });
                ctx.item._shareActive = false;
                ctx.share = null; ctx.token = null; ctx.confirmStop = false;
                renderDriveShareModal();
                applyShareDots();
                render();
            }
        }
    }

    function startShareLivePoll() {
        if (shareLiveTimer) return;
        shareLiveTimer = setInterval(function () {
            pollShareCtxMeta().catch(function () {});
            refreshShareMembersMeta().catch(function () {});
            pollOwnerShareModalLive().catch(function () {});
        }, 15000);
        window.addEventListener('focus', function () {
            pollShareCtxMeta().catch(function () {});
            refreshShareMembersMeta().catch(function () {});
            pollOwnerShareModalLive().catch(function () {});
        });
        document.addEventListener('visibilitychange', function () {
            if (!document.hidden) {
                pollShareCtxMeta().catch(function () {});
                refreshShareMembersMeta().catch(function () {});
                pollOwnerShareModalLive().catch(function () {});
            }
        });
    }

    async function loadCollabMemberships() {
        collabMemberships = [];
        var auth = '';
        try {
            var session = window.EmeraldAuth && window.EmeraldAuth.getSession ? await window.EmeraldAuth.getSession() : null;
            if (session && session.token) auth = collabAuthHash(session.token);
        } catch (_) {}
        if (!auth) return collabMemberships;
        try {
            for (var i = 0; i < localStorage.length; i++) {
                var key = localStorage.key(i);
                if (!key || key.indexOf('emerald.collab.member.') !== 0) continue;
                var rec = null;
                try { rec = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) {}
                if (!rec || rec.auth !== auth || !rec.roomId || !rec.token) continue;
                rec._key = key;
                collabMemberships.push(rec);
            }
        } catch (_) {}
        collabMemberships.sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
        return collabMemberships;
    }

    function shareMemberAppLabel(member) {
        return { docs: 'Docs', notes: 'Notes', slides: 'Slides', sheets: 'Sheets' }[member.app] || 'Shared file';
    }

    function sharedWithMeHTML() {
        var q = state.search;
        var matches = function (text) { return !q || String(text || '').toLowerCase().indexOf(q) !== -1; };
        var listRows = '';
        var folderCards = '';
        var fileCards = '';
        var hasAny = false;
        var folderRowIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
        var fileRowIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></svg>';
        shareMembers.forEach(function (member) {
            if (member.ended || !matches(member.title)) return;
            hasAny = true;
            var roleLabel = member.role === 'edit' ? 'Can edit' : 'Can view';
            listRows += '<div class="drow drive-share-member-row" data-share-member="' + esc(member.shareId) + '" role="button" tabindex="0">' +
                '<span class="drow-name"><span class="drow-icon">' + (member.kind === 'folder' ? folderRowIcon : fileRowIcon) + '</span><span class="drow-label"><span class="drow-label-text">' + esc(member.title || 'Shared item') + '</span>' + shareDotHTML({ _shareActive: true }) + '</span></span>' +
                '<span class="drow-meta">' + esc(member.ownerName || '') + '</span>' +
                '<span class="drow-meta">' + roleLabel + '</span>' +
                '<span class="drow-meta">' + esc(relativeOrOriginalDate(member.at)) + '</span></div>';
            if (member.kind === 'folder') {
                folderCards += '<button class="dfolder-card" data-share-member="' + esc(member.shareId) + '">' +
                    '<span class="dfolder-icon">' + folderIconHtml({ id: 'sharedmember-' + member.shareId, color: '' }) + shareDotHTML({ _shareActive: true }) + '</span>' +
                    '<span class="dfolder-name">' + esc(member.title || 'Shared folder') + '</span></button>';
            } else {
                fileCards += '<div class="dfile-card" data-share-member="' + esc(member.shareId) + '" role="button" tabindex="0" aria-label="Open ' + esc(member.title || 'Shared file') + '">' +
                    '<div class="dfile-thumb dfile-thumb--other"><div class="dfile-preview-page dpreview-generic">' + fileIconSvg('other', member.title || '') + '</div>' + shareDotHTML({ _shareActive: true }) + '</div>' +
                    '<div class="dfile-body"><div class="dfile-name">' + esc(member.title || 'Shared file') + '</div>' +
                    '<div class="dfile-meta">' + esc(member.ownerName || '') + ' · ' + roleLabel + ' · ' + esc(relativeOrOriginalDate(member.at)) + '</div></div></div>';
            }
        });
        collabMemberships.forEach(function (member) {
            if (!matches(member.title)) return;
            hasAny = true;
            var appType = member.app || '';
            var mappedType = { docs: 'doc', notes: 'note', slides: 'slide', sheets: 'sheet' }[appType] || '';
            var iconSrc = TYPE_ICONS[mappedType];
            var icon = iconSrc
                ? '<img class="drow-app-icon" src="' + iconSrc + '" alt="" aria-hidden="true">'
                : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>';
            listRows += '<div class="drow drive-share-member-row" data-share-member="collab:' + esc(member._key) + '" role="button" tabindex="0">' +
                '<span class="drow-name"><span class="drow-icon">' + icon + '</span><span class="drow-label"><span class="drow-label-text">' + esc(member.title || 'Shared file') + '</span>' + shareDotHTML({ _shareActive: true }) + '</span></span>' +
                '<span class="drow-meta">' + esc(shareMemberAppLabel(member)) + ' · Live</span>' +
                '<span class="drow-meta">Shared with you</span>' +
                '<span class="drow-meta">' + esc(relativeOrOriginalDate(member.at)) + '</span></div>';
            fileCards += '<div class="dfile-card" data-share-member="collab:' + esc(member._key) + '" role="button" tabindex="0" aria-label="Open ' + esc(member.title || 'Shared file') + '">' +
                '<div class="dfile-thumb dfile-thumb--' + esc(mappedType || 'other') + '"><div class="dfile-preview-page dpreview-generic">' + fileIconSvg(mappedType || 'other', member.title || '') + '</div>' + shareDotHTML({ _shareActive: true }) + '</div>' +
                '<div class="dfile-body"><div class="dfile-name">' + esc(member.title || 'Shared file') + '</div>' +
                '<div class="dfile-meta">' + esc(shareMemberAppLabel(member)) + ' · Live · ' + esc(relativeOrOriginalDate(member.at)) + '</div></div></div>';
        });
        if (!hasAny) {
            if (!q && !shareMembersLoaded) return emptyHTML('Loading shares', 'One moment…', '');
            return emptyHTML(q ? 'No results' : 'Nothing shared yet', q ? 'Nothing matches your search.' : 'Files people share with you will show up here.', q ? '/assets/images/nofilefound.webp' : '/assets/images/nofileyet.webp');
        }
        if (state.layout === 'grid') {
            return (folderCards ? '<div class="dfolder-grid">' + folderCards + '</div>' : '') +
                (fileCards ? '<div class="dgrid">' + fileCards + '</div>' : '');
        }
        return '<div class="dlist dlist-files">' + listRows + '</div>';
    }

    function leaveSharedMember(memberKey) {
        if (String(memberKey).indexOf('collab:') === 0) {
            try { localStorage.removeItem(String(memberKey).slice('collab:'.length)); } catch (_) {}
            loadCollabMemberships().then(function () { render(); });
            if (window.showToast) window.showToast('Left sharing');
            return;
        }
        var s = storage();
        var done = function () {
            shareMembers = shareMembers.filter(function (m) { return m.shareId !== memberKey; });
            render();
            if (window.showToast) window.showToast('Left sharing');
        };
        if (s && s.delete) s.delete(SHARE_MEMBER_PREFIX + memberKey).then(done).catch(done);
        else done();
    }

    function enterSharedFromMember(memberKey) {
        if (String(memberKey).indexOf('collab:') === 0) {
            var key = String(memberKey).slice('collab:'.length);
            var rec = null;
            try { rec = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) {}
            if (!rec || !rec.roomId) return;
            var prefixes = { notes: 'note', docs: 'docs', sheets: 'sheets', slides: 'slides' };
            var paths = { notes: '/notes', docs: '/docs', sheets: '/sheets', slides: '/slides' };
            var raw = String(rec.roomId) + ':' + String(rec.token);
            var encoded = (prefixes[rec.app] || 'shared') + '_' + btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
            location.href = (paths[rec.app] || '/') + '?shared=' + encodeURIComponent(encoded);
            return;
        }
        var member = shareMembers.find(function (m) { return m.shareId === memberKey; });
        if (!member) return;
        if (member.ended) {
            forgetShareMember(member.shareId).then(function () { render(); });
            if (window.showToast) window.showToast('This share is no longer available.');
            return;
        }
        enterShareCtx(member, [], true);
    }

    function normalizeShareEntry(entry) {
        var ctx = state.shareCtx;
        if (entry.kind === 'folder') {
            return {
                id: entry.id, name: entry.name, _isFolder: true, _sharedCtx: true,
                color: entry.color || '', modifiedAt: entry.modifiedAt || 0,
                modified: relativeOrOriginalDate(entry.modifiedAt), size: '—', path: entry.path || null, _raw: entry
            };
        }
        var starKey = (ctx ? ctx.shareId : '') + ':' + entry.driveKey;
        return {
            id: entry.id, driveKey: entry.driveKey, name: entry.name, type: entry.type || 'other',
            appType: entry.appType || '', externalApp: !!entry.appType, mimeType: entry.mimeType || '',
            sizeBytes: entry.sizeBytes || 0, size: formatBytes(entry.sizeBytes || 0),
            modifiedAt: entry.modifiedAt || 0, modified: relativeOrOriginalDate(entry.modifiedAt),
            starred: !!sharedStars[starKey], room: entry.room || null, path: entry.path || null,
            _sharedCtx: true, _raw: entry
        };
    }

    async function loadShareTree() {
        if (!state.shareCtx) return;
        var ctx = state.shareCtx;
        try {
            var path = (ctx.pathNames || []).join('/');
            var res = await shareFetch('/api/auth/drive-shares/' + encodeURIComponent(ctx.shareId) + '/tree?path=' + encodeURIComponent(path), { shareToken: ctx.token });
            ctx.role = res.role || ctx.role;
            ctx.title = res.title || ctx.title;
            ctx.ownerName = res.ownerName || ctx.ownerName;
            ctx.isOwner = !!res.isOwner;
            shareTreeEntries = (res.entries || []).map(normalizeShareEntry);
        } catch (error) {
            if (error && error.status === 410) {
                if (window.showToast) window.showToast('Sharing has ended for this item.');
                exitShareCtx();
                state.view = 'shared';
                await loadShareMembers();
                return;
            }
            shareTreeEntries = [];
            if (window.showToast) window.showToast((error && error.message) || 'Could not load the shared folder.');
        }
    }

    async function enterShareCtx(member, pathNames, pushUrl) {
        var meta = null;
        try {
            meta = await shareFetch('/api/auth/drive-shares/' + encodeURIComponent(member.shareId), { shareToken: member.token });
        } catch (error) {
            if (window.showToast) window.showToast(error && error.status === 410 ? 'Sharing has ended for this item.' : ((error && error.message) || 'Could not open this share.'));
            state.view = 'shared';
            await loadShareMembers();
            switchPage(render);
            return;
        }
        var existing = shareMembers.find(function (m) { return m.shareId === member.shareId; });
        state.shareCtx = {
            shareId: member.shareId, token: member.token,
            title: (meta.share && meta.share.title) || member.title || 'Shared item',
            ownerName: meta.ownerName || member.ownerName || 'shared',
            role: meta.role || member.role || 'view', kind: (meta.share && meta.share.kind) || member.kind || 'folder',
            isOwner: !!meta.isOwner, pathNames: (pathNames || []).slice()
        };
        state.view = 'shared';
        await saveShareMember({
            shareId: member.shareId, token: member.token, title: state.shareCtx.title,
            ownerName: state.shareCtx.ownerName, role: state.shareCtx.role, kind: state.shareCtx.kind,
            at: existing ? (Number(existing.at) || Date.now()) : Date.now()
        });
        await loadShareTree();
        setActiveNav('shared');
        updateDriveUrl(pushUrl !== false);
        switchPage(render);
    }

    async function enterSharedFromLink(link) {
        await enterShareCtx({ shareId: link.shareId, token: link.token }, link.segments || [], false);
    }

    function exitShareCtx() {
        state.shareCtx = null;
        shareTreeEntries = [];
        state.search = '';
        var searchInput = document.querySelector('.drive-search-input, #driveSearch');
        if (searchInput) searchInput.value = '';
    }

    async function setSharePath(index) {
        if (!state.shareCtx) return;
        state.shareCtx.pathNames = state.shareCtx.pathNames.slice(0, Math.max(0, index));
        await loadShareTree();
        updateDriveUrl(true);
        switchPage(render);
    }

    function sharedBrowserHTML() {
        var ctx = state.shareCtx;
        var banner = '<div class="drive-share-banner">' +
            '<span class="drive-share-banner-icon" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg></span>' +
            '<span>Shared by <b>' + esc(ctx.ownerName || 'someone') + '</b></span>' +
            '<span class="drive-share-role">' + (ctx.role === 'edit' ? 'Can edit' : 'Can view') + '</span></div>';
        var foldersHere = (shareTreeEntries || []).filter(function (e) { return e._isFolder; });
        var filesHere = sortList(filterSearch((shareTreeEntries || []).filter(function (e) { return !e._isFolder; })));
        var foldersFiltered = filterSearch(foldersHere);
        var html = banner;
        if (state.search) {
            if (foldersFiltered.length) html += section('Folders', folderLayoutHTML(foldersFiltered));
            if (filesHere.length) html += section('Files', layoutHTML(filesHere));
            if (!foldersFiltered.length && !filesHere.length) html += emptyHTML('No results', 'Nothing matches your search.', '/assets/images/nofilefound.webp');
            return html;
        }
        if (!foldersHere.length && !filesHere.length) {
            html += emptyHTML('This folder is empty', 'Nothing has been shared here yet.', '/assets/images/nofileyet.webp');
        } else {
            if (foldersHere.length) html += section('Folders', folderLayoutHTML(foldersHere));
            if (filesHere.length) html += section('Files', layoutHTML(filesHere));
        }
        return html;
    }

    function sharedFolderClicked(folderId) {
        var entry = (shareTreeEntries || []).find(function (e) { return e._isFolder && String(e.id) === String(folderId); });
        if (!entry) return;
        selectedDriveItem = entry;
        state.shareCtx.pathNames.push(entry.name);
        loadShareTree().then(function () { updateDriveUrl(true); switchPage(render); });
    }

    function sharedFileClicked(fileId) {
        var entry = (shareTreeEntries || []).find(function (e) { return !e._isFolder && String(e.id) === String(fileId); });
        if (entry) openSharedFile(entry);
    }

    async function hydrateSharedItemPreview(item) {
        if (!state.shareCtx || !item || !item.driveKey) return false;
        if (item.sizeBytes && Number(item.sizeBytes) > 25 * 1024 * 1024) return false;
        var raw = await fetchShareContentRaw(state.shareCtx.shareId, state.shareCtx.token, item.driveKey);
        if (!raw) return false;
        if (item.appType) {
            var parsed = null;
            try { parsed = JSON.parse(raw); } catch (_) {}
            if (!parsed || typeof parsed !== 'object') return false;
            item.previewData = (item.appType === 'sheets' && parsed.data && parsed.data.sheets) ? parsed.data : parsed;
            item.previewText = suitePreviewText(item.appType, item.previewData) || item.previewText || '';
            return !!item.previewText || !!(item.previewData && (item.previewData.slides || item.previewData.sheets));
        }
        var dataUrl = parseShareRaw(raw);
        if (typeof dataUrl !== 'string') return false;
        item.dataUrl = dataUrl;
        if (!item.previewText && isTextLikeFile(item)) {
            try { item.previewText = previewTextFromDataUrl(item.dataUrl); } catch (_) {}
        }
        return true;
    }

    async function fetchShareContentRaw(shareId, token, driveKey) {
        var out = '';
        var offset = 0;
        for (var guard = 0; guard < 1024; guard++) {
            var res = await shareFetch('/api/auth/drive-shares/' + encodeURIComponent(shareId) + '/content?key=' + encodeURIComponent(driveKey) + '&offset=' + offset + '&limit=262144', { shareToken: token });
            if (res.assembled) return res.data;
            out += res.data || '';
            if (res.done) break;
            offset = res.nextOffset;
        }
        return out;
    }

    function parseShareRaw(raw) {
        try { return JSON.parse(raw); } catch (_) { return raw; }
    }

    function driveShareContentKeyFor(entry) {
        if (entry.appType === 'sheets') return 'emerald.sheets.workbook.' + entry.id;
        return 'emeraldcore.storage.suite.' + entry.appType + '.' + entry.id;
    }

    async function seedSuiteSnapshot(entry) {
        var s = storage();
        if (!s || !entry || !entry.appType || !state.shareCtx) return null;
        if (files.some(function (f) { return String(f.id) === String(entry.id); })) {
            if (window.showToast) window.showToast('You already have a file with this id in your Drive.');
            return null;
        }
        var raw = await fetchShareContentRaw(state.shareCtx.shareId, state.shareCtx.token, entry.driveKey);
        var parsed = null;
        try { parsed = JSON.parse(raw); } catch (_) {}
        var markedRaw = raw;
        if (parsed && typeof parsed === 'object') {
            parsed._driveSharedSeed = state.shareCtx.shareId;
            markedRaw = JSON.stringify(parsed);
        }
        var contentKey = driveShareContentKeyFor(entry);
        try {
            if (s.setRaw) await s.setRaw(contentKey, markedRaw);
            else if (s.setJSON && parsed) await s.setJSON(contentKey, parsed);
            else return null;
        } catch (_) { return null; }
        try {
            if (entry.appType === 'sheets') {
                var sheetIndex = (await s.getJSON('emerald.sheets.index')) || [];
                if (!Array.isArray(sheetIndex)) sheetIndex = [];
                if (!sheetIndex.some(function (r) { return r && String(r.id) === String(entry.id); })) {
                    sheetIndex.push({ id: entry.id, title: entry.name, updatedAt: entry.modifiedAt || Date.now(), _driveSharedSeed: state.shareCtx.shareId });
                    await s.setJSON('emerald.sheets.index', sheetIndex);
                }
            } else {
                var indexKey = 'emeraldcore.storage.suite.' + entry.appType;
                var records = (await s.getJSON(indexKey)) || [];
                if (!Array.isArray(records)) records = [];
                if (!records.some(function (r) { return r && String(r.id) === String(entry.id); })) {
                    var stamp = entry.modifiedAt || Date.now();
                    var rec = { id: entry.id, title: entry.name, updatedAt: stamp, createdAt: new Date(stamp).toISOString(), _driveSharedSeed: state.shareCtx.shareId };
                    if (entry.appType === 'notes') rec.modifiedAt = new Date(stamp).toISOString();
                    records.push(rec);
                    await s.setJSON(indexKey, records);
                }
            }
        } catch (_) {}
        return {
            id: entry.id, driveKey: entry.driveKey, name: entry.name, type: entry.type, appType: entry.appType,
            externalApp: true, sizeBytes: entry.sizeBytes || 0, modifiedAt: entry.modifiedAt || 0,
            _doNotPersist: true, _sharedCtx: true
        };
    }

    function openInNewTab(url) {
        var anchor = document.createElement('a');
        anchor.href = url; anchor.target = '_blank'; anchor.rel = 'noopener noreferrer';
        document.body.appendChild(anchor); anchor.click(); anchor.remove();
    }

    async function openSharedFile(entry) {
        if (!entry) return;
        selectedDriveItem = entry;
        if (entry.appType) { await openSharedSuiteFile(entry); return; }
        if (/\.zip$/i.test(entry.name || '')) { await downloadSharedFile(entry); return; }
        try {
            var raw = await fetchShareContentRaw(state.shareCtx.shareId, state.shareCtx.token, entry.driveKey);
            var dataUrl = parseShareRaw(raw);
            if (typeof dataUrl !== 'string') { if (window.showToast) window.showToast('Could not open this file.'); return; }
            previewDriveFile({
                id: entry.id, driveKey: entry.driveKey, name: entry.name, type: entry.type, mimeType: entry.mimeType,
                dataUrl: dataUrl, sizeBytes: entry.sizeBytes, _sharedCtx: true
            });
        } catch (error) {
            if (window.showToast) window.showToast((error && error.message) || 'Could not open this file.');
        }
    }

    async function openSharedSuiteFile(entry) {
        var seeded = null;
        try { seeded = await seedSuiteSnapshot(entry); } catch (_) {}
        if (!seeded) { await downloadSharedFile(entry); return; }
        var urls = { doc: '/docs', note: '/notes', slide: '/slides', sheet: '/sheets' };
        openInNewTab((urls[entry.type] || '/') + '?owned=' + encodeURIComponent(entry.id) + '&driveShare=' + encodeURIComponent(state.shareCtx.shareId + '.' + state.shareCtx.token));
    }

    async function downloadSharedFile(entry) {
        if (!entry) return;
        try {
            if (entry.appType) {
                var seeded = await seedSuiteSnapshot(entry);
                if (seeded) return downloadFile(seeded);
            }
            var raw = await fetchShareContentRaw(state.shareCtx.shareId, state.shareCtx.token, entry.driveKey);
            var dataUrl = parseShareRaw(raw);
            if (typeof dataUrl !== 'string') throw new Error('This file cannot be downloaded.');
            return downloadFile({ id: entry.id, name: entry.name, type: entry.type, mimeType: entry.mimeType, dataUrl: dataUrl, _sharedCtx: true });
        } catch (error) {
            if (window.showToast) window.showToast((error && error.message) || 'Could not download this file.');
        }
    }

    async function downloadSharedFolder(entry) {
        if (!entry) return;
        try {
            if (window.showToast) window.showToast('Preparing zip…');
            var res = await shareFetch('/api/auth/drive-shares/' + encodeURIComponent(state.shareCtx.shareId) + '/tree?recursive=1', { shareToken: state.shareCtx.token });
            var prefix = (state.shareCtx.pathNames || []).concat([entry.name]);
            var inSubtree = function (e) {
                var trail = e.path || [];
                if (trail.length < prefix.length) return false;
                return prefix.every(function (part, index) { return trail[index] === part; });
            };
            var all = (res.entries || []).filter(inSubtree).map(normalizeShareEntry);
            var zipEntries = [{ type: 'dir', path: sanitizeZipPathPart(entry.name) + '/' }];
            var seenDirs = Object.create(null);
            for (var i = 0; i < all.length; i++) {
                var item = all[i];
                var rel = (item.path || []).slice(prefix.length).map(sanitizeZipPathPart);
                if (item._isFolder) {
                    if (!item._isFolder) continue;
                    var dirPath = [sanitizeZipPathPart(entry.name)].concat(rel).join('/') + '/';
                    if (!seenDirs[dirPath]) { seenDirs[dirPath] = true; zipEntries.push({ type: 'dir', path: dirPath }); }
                    continue;
                }
                var local = item;
                if (item.appType) {
                    local = await seedSuiteSnapshot(item);
                    if (!local) continue;
                } else {
                    var raw = await fetchShareContentRaw(state.shareCtx.shareId, state.shareCtx.token, item.driveKey);
                    var dataUrl = parseShareRaw(raw);
                    if (typeof dataUrl !== 'string') continue;
                    local = Object.assign({}, item, { dataUrl: dataUrl });
                }
                zipEntries.push({
                    type: 'file',
                    path: [sanitizeZipPathPart(entry.name)].concat(rel.slice(0, -1), [sanitizeZipPathPart(suiteDownloadName(local))]).join('/'),
                    file: local
                });
            }
            var blob = await createZip(zipEntries);
            saveDownload(blob, entry.name, '.zip');
        } catch (error) {
            if (window.showToast) window.showToast((error && error.message) || 'Could not download this folder.');
        }
    }

    function currentShareLink() {
        if (!state.shareCtx) return '';
        var segments = [state.shareCtx.ownerName || 'shared'].concat(state.shareCtx.pathNames || []);
        return location.origin + '/drive?shared=' + encodeURIComponent(state.shareCtx.shareId + '.' + state.shareCtx.token) + '&path=' + encodeURIComponent(segments.join('/'));
    }

    function toggleSharedStar(entry) {
        var key = sharedStarKey(entry);
        sharedStars[key] = !sharedStars[key];
        entry.starred = !!sharedStars[key];
        saveSharedStars();
    }

    async function chooseShareFolderPath() {
        var res = await shareFetch('/api/auth/drive-shares/' + encodeURIComponent(state.shareCtx.shareId) + '/tree?recursive=1', { shareToken: state.shareCtx.token });
        var options = [{ value: '[]', label: (state.shareCtx.title || 'Shared folder') + ' (top level)' }];
        (res.entries || []).forEach(function (entry) {
            if (entry.kind !== 'folder') return;
            options.push({ value: JSON.stringify(entry.path || []), label: (entry.path || []).join(' / ') });
        });
        var result = await showDriveModal({ title: 'Move to folder', icon: 'folder', message: 'Choose the destination inside the shared folder.', select: { label: 'Folder', options: options }, primaryLabel: 'Move' });
        if (!result.confirmed) return null;
        try { return JSON.parse(result.value || '[]'); } catch (_) { return []; }
    }

    function shareMemberLink(memberKey) {
        if (String(memberKey).indexOf('collab:') === 0) {
            var rec = null;
            try { rec = JSON.parse(localStorage.getItem(String(memberKey).slice('collab:'.length)) || 'null'); } catch (_) {}
            if (!rec || !rec.roomId) return '';
            var prefixes = { notes: 'note', docs: 'docs', sheets: 'sheets', slides: 'slides' };
            var paths = { notes: '/notes', docs: '/docs', sheets: '/sheets', slides: '/slides' };
            var raw = String(rec.roomId) + ':' + String(rec.token);
            var encoded = (prefixes[rec.app] || 'shared') + '_' + btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
            return location.origin + (paths[rec.app] || '/') + '?shared=' + encodeURIComponent(encoded);
        }
        var member = shareMembers.find(function (m) { return m.shareId === memberKey; });
        return member ? buildShareLink(member.shareId, member.token, member.ownerName) : '';
    }

    function openSharedMemberContextMenu(event, target) {
        var menu = $('custom-context-menu');
        if (!menu) return;
        var memberKey = target.getAttribute('data-share-member');
        var isCollab = String(memberKey).indexOf('collab:') === 0;
        var member = isCollab
            ? (collabMemberships.find(function (m) { return m._key === String(memberKey).slice('collab:'.length); }) || {})
            : (shareMembers.find(function (m) { return m.shareId === memberKey; }) || null);
        if (!member) return;
        event.preventDefault();
        clearDriveSelection();
        var isFolder = !isCollab && member.kind === 'folder';
        var kind = isCollab ? shareMemberAppLabel(member) : (isFolder ? 'Folder' : 'File');
        var itemIcon = isFolder
            ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'
            : '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></svg>';
        menu.innerHTML = '<div class="context-title">' + itemIcon + '<span>' + esc(member.title || 'Shared item') + '</span></div>' +
            '<div class="context-text">' + esc(kind) + ' · Shared with you</div>' +
            '<div class="context-section">' +
            contextRow(isFolder ? 'Open folder' : 'Open', 'open') +
            contextRow('Copy link', 'copy-link') +
            '</div><div class="context-section">' +
            contextRow('Leave', 'leave', true) + '</div>';
        menu.dataset.contextMemberKey = String(memberKey);
        delete menu.dataset.contextItemId;
        delete menu.dataset.contextSelection;
        delete menu.dataset.zipItemId;
        menu.dataset.contextIsFolder = isFolder ? '1' : '0';
        positionContextMenu(menu, event.clientX, event.clientY);
    }

    function openSharedItemContextMenu(event, target) {
        var menu = $('custom-context-menu');
        if (!menu) return;
        var folderId = target.getAttribute('data-folder');
        var fileId = target.getAttribute('data-file');
        var isFolder = folderId !== null;
        var entry = (shareTreeEntries || []).find(function (e) {
            return isFolder ? (e._isFolder && String(e.id) === String(folderId)) : (!e._isFolder && String(e.id) === String(fileId));
        });
        if (!entry) return;
        event.preventDefault();
        selectedDriveItem = entry;
        var edit = canEditShared();
        var kind = entry._isFolder ? 'Folder' : ((TYPE_META[entry.type] || TYPE_META.other).label);
        var itemIcon = entry._isFolder
            ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'
            : '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></svg>';
        var html = '<div class="context-title">' + itemIcon + '<span>' + esc(entry.name) + '</span></div>' +
            '<div class="context-text">' + kind + ' · Shared</div>' +
            '<div class="context-section">' +
            contextRow(entry._isFolder ? 'Open folder' : 'Open', 'open') +
            contextRow('Download', 'download') +
            contextRow('Copy link', 'copy-link') +
            contextRow(entry.starred ? 'Unstar' : 'Star', 'star') +
            contextRow('Copy', 'copy');
        if (edit) {
            html += contextRow('Rename', 'rename') + contextRow('Duplicate', 'duplicate') + contextRow('Move', 'move');
            if (entry._isFolder && driveClipboard) html += contextRow('Paste', 'paste');
        }
        html += '</div>';
        if (edit) html += '<div class="context-section">' + contextRow('Move to trash', 'delete', true) + '</div>';
        if (!state.shareCtx.isOwner && !(state.shareCtx.pathNames || []).length) {
            html += '<div class="context-section">' + contextRow('Leave share', 'leave-share', true) + '</div>';
        }
        menu.innerHTML = html;
        menu.dataset.contextItemId = isFolder ? String(entry.id) : String(entry.driveKey);
        menu.dataset.contextIsFolder = isFolder ? '1' : '0';
        delete menu.dataset.contextSelection;
            delete menu.dataset.contextMemberKey;
        delete menu.dataset.zipItemId;
        positionContextMenu(menu, event.clientX, event.clientY);
    }

    async function runSharedContextAction(action, color, isFolder, id) {
        var entry = isFolder
            ? (shareTreeEntries || []).find(function (e) { return e._isFolder && String(e.id) === String(id); })
            : (shareTreeEntries || []).find(function (e) { return !e._isFolder && String(e.driveKey) === String(id); });
        try {
            if (action === 'leave-share') {
                var leaveShareId = state.shareCtx.shareId;
                exitShareCtx();
                state.view = 'shared';
                setActiveNav('shared');
                updateDriveUrl(true);
                leaveSharedMember(leaveShareId);
                return;
            }
            if (action === 'open') {
                if (isFolder) sharedFolderClicked(entry.id);
                else await openSharedFile(entry);
                return;
            }
            if (action === 'download') {
                if (isFolder) await downloadSharedFolder(entry);
                else await downloadSharedFile(entry);
                return;
            }
            if (action === 'copy-link') {
                var segments = [state.shareCtx.ownerName || 'shared'].concat(entry._isFolder ? (state.shareCtx.pathNames || []).concat([entry.name]) : (state.shareCtx.pathNames || []));
                var link = location.origin + '/drive?shared=' + encodeURIComponent(state.shareCtx.shareId + '.' + state.shareCtx.token) + '&path=' + encodeURIComponent(segments.join('/'));
                try { await navigator.clipboard.writeText(link); if (window.showToast) window.showToast('Link copied'); }
                catch (_) { await showDriveModal({ title: 'Copy link', icon: 'link', message: 'Copy this sharing link.', input: { value: link, label: 'Sharing link' }, primaryLabel: 'Done' }); }
                return;
            }
            if (action === 'star') { toggleSharedStar(entry); render(); return; }
            if (action === 'copy') {
                driveClipboard = { fromShare: { shareId: state.shareCtx.shareId, token: state.shareCtx.token, driveKey: entry.driveKey || null, id: String(entry.id), isFolder: !!entry._isFolder, name: entry.name || '', type: entry.type || 'other', mimeType: entry.mimeType || '' }, itemId: String(entry.id), driveKey: entry.driveKey || null, isFolder: !!entry._isFolder, mode: 'copy' };
                if (window.showToast) window.showToast('Copied. Choose a folder and press Ctrl+V.');
                return;
            }
            if (!canEditShared()) { if (window.showToast) window.showToast('View-only share: you cannot change files here.'); return; }
            if (action === 'rename') {
                var renameResult = await showDriveModal({ title: 'Rename', icon: 'edit', message: 'Enter a new name.', input: { value: entry.name, label: 'Name' }, primaryLabel: 'Rename', cancelLabel: 'Cancel' });
                if (!renameResult.confirmed) return;
                var newName = String(renameResult.value || '').trim();
                if (!newName) { if (window.showToast) window.showToast('Name cannot be empty'); return; }
                await shareOp(entry._isFolder ? { action: 'rename', folderId: entry.id, name: newName } : { action: 'rename', driveKey: entry.driveKey, name: newName });
                await loadShareTree(); render();
                return;
            }
            if (action === 'duplicate') {
                var dupBody = entry._isFolder
                    ? { action: 'duplicate', folderId: entry.id, parentPath: state.shareCtx.pathNames.slice() }
                    : { action: 'duplicate', driveKey: entry.driveKey, parentPath: state.shareCtx.pathNames.slice(), newId: 'copy_' + randomToken(9) };
                await shareOp(dupBody);
                await loadShareTree(); render();
                if (window.showToast) window.showToast('Duplicated');
                return;
            }
            if (action === 'move') {
                var destPath = await chooseShareFolderPath();
                if (!destPath) return;
                await shareOp(entry._isFolder ? { action: 'move', folderId: entry.id, toPath: destPath } : { action: 'move', driveKey: entry.driveKey, toPath: destPath });
                await loadShareTree(); render();
                return;
            }
            if (action === 'paste') {
                await pasteIntoShared(entry && entry._isFolder ? entry.id : null);
                return;
            }
            if (action === 'delete') {
                var confirm = await showDriveModal({ title: 'Move to trash?', icon: 'trash', message: 'This moves the item to the owner\u2019s Drive trash.', primaryLabel: 'Move to trash', danger: true });
                if (!confirm.confirmed) return;
                await shareOp(entry._isFolder ? { action: 'trash', folderId: entry.id } : { action: 'trash', driveKey: entry.driveKey });
                await loadShareTree(); render();
                return;
            }
        } catch (error) {
            if (window.showToast) window.showToast((error && error.message) || 'Could not complete this action.');
        }
    }

    async function pasteIntoShared(parentId) {
        if (!canEditShared()) { if (window.showToast) window.showToast('View-only share: you cannot paste here.'); return; }
        if (!driveClipboard) return;
        var ctx = state.shareCtx;
        var targetPath = ctx.pathNames.slice();
        if (parentId) {
            var folderEntry = (shareTreeEntries || []).find(function (e) { return e._isFolder && String(e.id) === String(parentId); });
            if (folderEntry) targetPath = (ctx.pathNames || []).concat([folderEntry.name]);
        }
        try {
            if (driveClipboard.fromShare) {
                var from = driveClipboard.fromShare;
                if (driveClipboard.mode === 'move') {
                    await shareOp(from.isFolder ? { action: 'move', folderId: from.id, toPath: targetPath } : { action: 'move', driveKey: from.driveKey, toPath: targetPath });
                    driveClipboard = null;
                } else {
                    await shareOp(from.isFolder
                        ? { action: 'duplicate', folderId: from.id, parentPath: targetPath }
                        : { action: 'duplicate', driveKey: from.driveKey, parentPath: targetPath, newId: 'copy_' + randomToken(9) });
                }
                await loadShareTree(); render();
                if (window.showToast) window.showToast(driveClipboard === null ? 'Moved into folder' : 'Pasted into folder');
                return;
            }
            var source = driveClipboard.isFolder
                ? folders.find(function (f) { return String(f.id) === String(driveClipboard.itemId); })
                : files.find(function (f) { return String(f.id) === String(driveClipboard.itemId) || (driveClipboard.driveKey && f.driveKey === driveClipboard.driveKey); });
            if (!source || source.trashed) { driveClipboard = null; if (window.showToast) window.showToast('That item is no longer available.'); return; }
            if (driveClipboard.isFolder) {
                if (window.showToast) window.showToast('Copy the files inside this folder individually into the shared folder.');
                return;
            }
            var s = storage();
            if (source.externalApp) {
                var contentKey = source.appType === 'sheets' ? 'emerald.sheets.workbook.' + source.id : 'emeraldcore.storage.suite.' + source.appType + '.' + source.id;
                var raw = s && s.getRaw ? await s.getRaw(contentKey) : null;
                if (raw == null && s && s.getJSON) { var parsedOwn = await s.getJSON(contentKey); raw = parsedOwn ? JSON.stringify(parsedOwn) : null; }
                if (raw == null) throw new Error('This file\u2019s content is not available on this device yet.');
                var indexKey = source.appType === 'sheets' ? 'emerald.sheets.index' : 'emeraldcore.storage.suite.' + source.appType;
                var ownRecords = (s && s.getJSON ? await s.getJSON(indexKey) : []) || [];
                var ownRecord = (Array.isArray(ownRecords) ? ownRecords : []).find(function (r) { return r && String(r.id) === String(source.id); }) || { id: source.id, title: source.name };
                var newSuiteId = 'copy_' + randomToken(9);
                var titleBase = String(ownRecord.title || source.name || 'Untitled').replace(/\.[^.]+$/, '');
                await shareOp({ action: 'create-file', appType: source.appType, newId: newSuiteId, indexRecord: Object.assign({}, ownRecord, { id: newSuiteId, title: titleBase }), contentRaw: raw, parentPath: targetPath });
            } else {
                await ensureDriveFileContent(source);
                if (!source.dataUrl) throw new Error('This file\u2019s content is not available on this device yet.');
                await shareOp({ action: 'create-file', parentPath: targetPath, name: source.name, type: source.type, mimeType: source.mimeType, sizeBytes: source.sizeBytes, clientId: 'file_' + randomToken(12), contentValue: source.dataUrl });
            }
            if (driveClipboard.mode === 'move') {
                source.trashed = true; source.trashedAt = Date.now();
                trashMap[source.driveKey || source.id] = source.trashedAt;
                dirtyTrashKeys[source.driveKey || source.id] = true;
                touchFileMeta(source);
                markDriveFlags(source, ['trashed', 'trashedAt']);
                await saveDriveData();
                driveClipboard = null;
            }
            await loadShareTree(); render();
            if (window.showToast) window.showToast('Pasted into folder');
        } catch (error) {
            if (window.showToast) window.showToast((error && error.message) || 'Could not paste here.');
        }
    }

    async function pasteFromSharedIntoOwn(parentId) {
        var from = driveClipboard.fromShare;
        if (!from) return;
        try {
            if (from.isFolder) {
                if (window.showToast) window.showToast('Copy files individually from the shared folder.');
                return;
            }
            var raw = await fetchShareContentRaw(from.shareId, from.token, from.driveKey);
            var parsed = parseShareRaw(raw);
            var app = String(from.driveKey || '').split(':')[0];
            if (app && app !== 'drive') {
                var s = storage();
                if (!s) throw new Error('Storage is unavailable.');
                var newId = 'copy_' + randomToken(9);
                var contentObj = parsed && typeof parsed === 'object' ? parsed : null;
                if (contentObj) { delete contentObj._driveSharedSeed; contentObj.id = newId; }
                var contentKey = app === 'sheets' ? 'emerald.sheets.workbook.' + newId : 'emeraldcore.storage.suite.' + app + '.' + newId;
                if (s.setJSON) await s.setJSON(contentKey, contentObj);
                if (app === 'sheets') {
                    if (contentObj && contentObj.data) contentObj.data.title = uniqueName(String(contentObj.data.title || 'Spreadsheet'), parentId);
                    await updateSheetIndex(s, newId, contentObj || {});
                } else {
                    var listKey = 'emeraldcore.storage.suite.' + app;
                    var list = (await s.getJSON(listKey)) || [];
                    if (!Array.isArray(list)) list = [];
                    var title = uniqueName(String((contentObj && contentObj.title) || 'Untitled'), parentId).replace(/\.[^.]+$/, '');
                    if (contentObj) contentObj.title = title;
                    if (s.setJSON) await s.setJSON(contentKey, contentObj);
                    list.push({ id: newId, title: title, updatedAt: Date.now(), createdAt: new Date().toISOString() });
                    await s.setJSON(listKey, list);
                }
                if (driveClipboard.mode === 'move') {
                    try {
                        await shareFetch('/api/auth/drive-shares/' + encodeURIComponent(from.shareId) + '/ops', { method: 'POST', shareToken: from.token, body: { action: 'trash', driveKey: from.driveKey } });
                    } catch (_) {}
                    driveClipboard = null;
                }
                await loadDriveData();
                render();
                if (window.showToast) window.showToast('Pasted into folder');
                return;
            }
            if (typeof parsed !== 'string') throw new Error('This file cannot be copied here.');
            var entryName = from.name || 'Shared file';
            var newFile = {
                id: 'file_' + randomToken(9), name: uniqueName(entryName, parentId || null), type: from.type || 'other', mimeType: from.mimeType || '',
                folder: parentId || null, dataUrl: parsed, modifiedAt: Date.now(), metaUpdatedAt: Date.now(),
                modified: 'Just now', created: new Date().toISOString(), trashed: false, starred: false, lastOpenedAt: 0,
                sizeBytes: Math.max(0, Math.round(parsed.length * 0.75))
            };
            files.push(newFile);
            markNewDriveFile(newFile);
            if (driveClipboard.mode === 'move') {
                try {
                    await shareFetch('/api/auth/drive-shares/' + encodeURIComponent(from.shareId) + '/ops', { method: 'POST', shareToken: from.token, body: { action: 'trash', driveKey: from.driveKey } });
                } catch (_) {}
                driveClipboard = null;
            }
            await saveDriveData();
            await loadDriveData();
            render();
            if (window.showToast) window.showToast('Pasted into folder');
        } catch (error) {
            if (window.showToast) window.showToast((error && error.message) || 'Could not paste here.');
        }
    }

    async function uploadSharedFiles(selected, targetFolderId) {
        if (!canEditShared()) { if (window.showToast) window.showToast('View-only share: you cannot add files here.'); return; }
        var entries = selected.map(function (entry) {
            return entry && entry.file ? entry : { file: entry, relativePath: entry && entry.webkitRelativePath || '' };
        }).filter(function (entry) { return entry.file; });
        if (!entries.length) return;
        var basePath = state.shareCtx.pathNames.slice();
        if (targetFolderId) {
            var folderEntry = (shareTreeEntries || []).find(function (e) { return e._isFolder && String(e.id) === String(targetFolderId); });
            if (folderEntry) basePath = (folderEntry.path || []).slice();
        }
        try {
            for (var i = 0; i < entries.length; i++) {
                var file = entries[i].file;
                var curPath = basePath.slice();
                var parts = String(entries[i].relativePath || file.webkitRelativePath || '').split('/').filter(Boolean);
                parts.pop();
                for (var p = 0; p < parts.length; p++) {
                    var candidate = curPath.concat([parts[p]]);
                    var exists = false;
                    try {
                        var check = await shareFetch('/api/auth/drive-shares/' + encodeURIComponent(state.shareCtx.shareId) + '/tree?path=' + encodeURIComponent(candidate.join('/')), { shareToken: state.shareCtx.token });
                        exists = !!check.ok;
                    } catch (_) {}
                    if (!exists) {
                        await shareOp({ action: 'create-folder', parentPath: curPath, name: parts[p], clientId: 'folder_' + randomToken(10) });
                    }
                    curPath = candidate;
                }
                var dataUrl = await readFileAsDataUrl(file);
                if (dataUrl.length > 14 * 1024 * 1024) { if (window.showToast) window.showToast('“' + file.name + '” is too large to upload through sharing.'); continue; }
                var ext = String(file.name || '').split('.').pop().toLowerCase();
                var type = /^(png|jpe?g|gif|webp|avif|bmp|svg|heic|tiff?)$/.test(ext) ? 'image' : (ext === 'pdf' ? 'pdf' : (ext === 'zip' ? 'archive' : 'other'));
                await shareOp({
                    action: 'create-file', parentPath: curPath, name: file.name, type: type,
                    mimeType: file.type || 'application/octet-stream', sizeBytes: file.size,
                    clientId: 'file_' + randomToken(12), contentValue: dataUrl
                });
            }
            await loadShareTree(); render();
            if (window.showToast) window.showToast('Uploaded to shared folder');
        } catch (error) {
            if (window.showToast) window.showToast((error && error.message) || 'Could not upload these files.');
            await loadShareTree(); render();
        }
    }

    async function downloadSharedSelection() {
        var items = (selectionState.items || []).map(function (entry) {
            return (shareTreeEntries || []).find(function (e) {
                return entry.kind === 'folder' ? (e._isFolder && String(e.id) === String(entry.id)) : (!e._isFolder && String(e.id) === String(entry.id));
            });
        }).filter(Boolean);
        for (var i = 0; i < items.length; i++) {
            if (items[i]._isFolder) await downloadSharedFolder(items[i]);
            else await downloadSharedFile(items[i]);
        }
        clearDriveSelection();
    }

    async function trashSharedSelection() {
        var items = (selectionState.items || []).map(function (entry) {
            return (shareTreeEntries || []).find(function (e) {
                return entry.kind === 'folder' ? (e._isFolder && String(e.id) === String(entry.id)) : (!e._isFolder && String(e.id) === String(entry.id));
            });
        }).filter(Boolean);
        var confirm = await showDriveModal({ title: 'Move to trash?', icon: 'trash', message: 'These items will move to the owner\u2019s Drive trash.', primaryLabel: 'Move to trash', danger: true });
        if (!confirm.confirmed) return;
        try {
            for (var i = 0; i < items.length; i++) {
                await shareOp(items[i]._isFolder ? { action: 'trash', folderId: items[i].id } : { action: 'trash', driveKey: items[i].driveKey });
            }
            clearDriveSelection();
            await loadShareTree(); render();
        } catch (error) {
            if (window.showToast) window.showToast((error && error.message) || 'Could not move these items to trash.');
        }
    }

    /* ---------- URL routing ---------- */

    function updateDriveUrl(push) {
        try {
            var q = new URLSearchParams();
            if (state.shareCtx) {
                q.set('shared', state.shareCtx.shareId + '.' + state.shareCtx.token);
                q.set('path', [state.shareCtx.ownerName || 'shared'].concat(state.shareCtx.pathNames || []).join('/'));
            } else if (state.view === 'mydrive') {
                var segs = folderPath(state.folderId).map(function (f) { return f.name; });
                q.set('path', ['My Drive'].concat(segs).join('/'));
            } else {
                q.set('view', state.view || 'home');
            }
            var url = location.pathname + '?' + q.toString();
            if (url !== location.pathname + location.search) {
                if (push) history.pushState(null, '', url);
                else history.replaceState(null, '', url);
            }
        } catch (_) {}
    }

    function parseDriveUrl() {
        var params = new URLSearchParams(location.search);
        var shared = params.get('shared');
        if (shared) {
            var dot = shared.indexOf('.');
            if (dot > 0) {
                var segments = String(params.get('path') || '').split('/').filter(Boolean);
                return { shared: { shareId: shared.slice(0, dot), token: shared.slice(dot + 1), segments: segments.slice(1) } };
            }
        }
        var path = params.get('path');
        if (path) return { pathSegs: String(path).split('/').filter(Boolean) };
        var view = params.get('view');
        if (view) return { view: view };
        return {};
    }

    function resolveOwnPathSegs(segments) {
        var names = (segments || []).slice();
        if (names[0] === 'My Drive') names.shift();
        var current = null;
        for (var i = 0; i < names.length; i++) {
            var next = childrenOf(current).find(function (f) { return f.name === names[i]; });
            if (!next) return null;
            current = next.id;
        }
        return current;
    }

    async function onDrivePopState() {
        var parsed = parseDriveUrl();
        if (parsed.shared) { await enterSharedFromLink(parsed.shared); return; }
        if (state.shareCtx) exitShareCtx();
        if (parsed.pathSegs) {
            state.view = 'mydrive';
            state.folderId = resolveOwnPathSegs(parsed.pathSegs);
            setActiveNav('mydrive');
        } else if (parsed.view) {
            state.view = parsed.view;
            state.folderId = null;
            setActiveNav(state.view);
            if (state.view === 'shared') await loadShareMembers();
        }
        switchPage(render);
    }

    /* ---------- Share modal (owner) ---------- */

    function driveShareModalEl(id) { return document.getElementById(id); }

    function bindDriveShareModal() {
        var modal = driveShareModalEl('driveShareModal');
        if (!modal || modal.dataset.bound) return;
        modal.dataset.bound = '1';
        var close = function () { modal.hidden = true; };
        driveShareModalEl('driveShareDone').addEventListener('click', close);
        modal.addEventListener('mousedown', function (event) { if (event.target === modal) close(); });
        document.addEventListener('keydown', function (event) { if (event.key === 'Escape' && !modal.hidden) close(); });
        driveShareModalEl('driveShareStartBtn').addEventListener('click', function () { startDriveShare(); });
        driveShareModalEl('driveShareCopy').addEventListener('click', function () { copyDriveShareLink(); });
        driveShareModalEl('driveShareStop').addEventListener('click', function () { closeDriveShareSession(false); });
        driveShareModalEl('driveShareStopCancel').addEventListener('click', function () {
            if (!driveShareModalCtx) return;
            driveShareModalCtx.confirmStop = false;
            renderDriveShareModal();
        });
        driveShareModalEl('driveShareStopYes').addEventListener('click', function () { closeDriveShareSession(true); });
        driveShareModalEl('driveShareReset').addEventListener('click', function () { resetDriveShareLink(); });
        driveShareModalEl('driveShareSeg').addEventListener('click', function (event) {
            var btn = event.target.closest('[data-perm]');
            if (btn && !btn.disabled) setDriveShareRole(btn.getAttribute('data-perm'));
        });
    }

    async function openDriveShareModal(item, isFolder) {
        if (isEmeraldSuiteItem(item, isFolder)) {
            if (window.showToast) window.showToast('EmeraldSuite folders and files cannot be shared from Drive. Use Share inside the app instead.');
            return;
        }
        bindDriveShareModal();
        var rootKey = shareRootKeyFor(item, isFolder);
        try { await loadOwnedShares(); } catch (_) {}
        var share = ownedSharesByRootKey[rootKey] || null;
        var tokenRec = share ? shareTokenFor(rootKey) : null;
        if (share && (!tokenRec || tokenRec.id !== share.id)) tokenRec = null;
        driveShareModalCtx = {
            item: item, isFolder: !!isFolder, rootKey: rootKey, share: share,
            token: tokenRec ? tokenRec.token : null, confirmStop: false
        };
        renderDriveShareModal();
        var modal = driveShareModalEl('driveShareModal');
        modal.hidden = false;
        var linkInput = driveShareModalEl('driveShareLink');
        if (linkInput && driveShareModalCtx.token) setTimeout(function () { linkInput.select(); }, 30);
    }

    function renderDriveShareModal() {
        var ctx = driveShareModalCtx;
        var modal = driveShareModalEl('driveShareModal');
        if (!modal || !ctx) return;
        driveShareModalEl('driveShareTitle').textContent = 'Share';
        driveShareModalEl('driveShareSub').textContent = ctx.item.name || '';
        var isActive = !!ctx.share;
        var confirming = isActive && !!ctx.confirmStop;
        driveShareModalEl('driveShareSub').hidden = confirming;
        driveShareModalEl('driveShareStart').hidden = isActive;
        driveShareModalEl('driveShareActive').hidden = !isActive || confirming;
        driveShareModalEl('driveShareStopConfirm').hidden = !confirming;
        driveShareModalEl('driveShareActions').style.display = confirming ? 'none' : '';
        driveShareModalEl('driveShareStartBtn').hidden = isActive;
        driveShareModalEl('driveShareStop').hidden = !isActive;
        driveShareModalEl('driveShareCopy').hidden = !isActive || !ctx.token;
        driveShareModalEl('driveShareReset').hidden = !isActive || !!ctx.token;
        if (!isActive) return;
        var link = ctx.token ? buildShareLink(ctx.share.id, ctx.token, ctx.share.ownerName) : '';
        driveShareModalEl('driveShareLink').value = link;
        var hint = driveShareModalEl('driveShareHint');
        hint.style.display = ctx.token ? 'none' : 'block';
        hint.textContent = ctx.token ? '' : 'This link was created on another browser. Reset it to copy a new link here (old links stop working).';
        Array.prototype.forEach.call(driveShareModalEl('driveShareSeg').querySelectorAll('[data-perm]'), function (btn) {
            btn.classList.toggle('active', btn.getAttribute('data-perm') === ctx.share.role);
            btn.disabled = !!ctx.rolePending;
        });
        var people = driveShareModalEl('driveSharePeople');
        var ownerLabel = String(currentUserName || '').trim() && currentUserName !== 'Emerald user' ? currentUserName : 'You';
        people.innerHTML =
            '<div class="drive-share-person"><span class="drive-share-avatar" style="background:#188346;">' + esc((ownerLabel || 'Y').charAt(0).toUpperCase()) + '</span>' +
                '<span style="font-weight:600;">' + esc(ownerLabel) + ' <em style="font-weight:400;font-style:normal;opacity:.65;">(you)</em></span>' +
                '<span class="drive-share-pill">Owner</span></div>' +
            '<div class="drive-share-person"><span class="drive-share-avatar" style="background:#6c757d;">' +
                '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg></span>' +
                '<span style="font-weight:600;">Anyone with the link</span>' +
                '<span class="drive-share-pill' + (ctx.share.role === 'edit' ? ' is-edit' : '') + '">' + (ctx.share.role === 'edit' ? 'Can edit' : 'Can view') + '</span></div>';
    }

    async function startDriveShare() {
        var ctx = driveShareModalCtx;
        if (!ctx || ctx.share) return;
        var btn = driveShareModalEl('driveShareStartBtn');
        btn.disabled = true; btn.textContent = 'Starting…';
        try {
            var body = ctx.isFolder
                ? { kind: 'folder', folderId: ctx.item.id, role: 'edit' }
                : { kind: 'file', driveKey: shareRootKeyFor(ctx.item, false), role: 'edit' };
            var res = await shareFetch('/api/auth/drive-shares', { method: 'POST', body: body });
            ctx.share = { id: res.shareId, rootKey: ctx.rootKey, role: res.role || 'edit', ownerName: res.ownerName, title: ctx.item.name, kind: ctx.isFolder ? 'folder' : 'file' };
            ctx.token = res.token;
            rememberShareToken(ctx.rootKey, res.shareId, res.token);
            ownedSharesByRootKey[ctx.rootKey] = ctx.share;
            ownedSharesList.push(ctx.share);
            ctx.item._shareActive = true;
            renderDriveShareModal();
            render();
            if (window.showToast) window.showToast('Sharing started');
        } catch (error) {
            if (error && error.code === 'share-exists') {
                await loadOwnedShares().catch(function () {});
                ctx.share = ownedSharesByRootKey[ctx.rootKey] || null;
                var rec = ctx.share ? shareTokenFor(ctx.rootKey) : null;
                ctx.token = rec && ctx.share && rec.id === ctx.share.id ? rec.token : null;
                renderDriveShareModal();
            } else if (window.showToast) {
                window.showToast((error && error.message) || 'Could not start sharing.');
            }
        } finally {
            btn.disabled = false; btn.textContent = 'Start sharing';
        }
    }

    async function setDriveShareRole(role) {
        var ctx = driveShareModalCtx;
        if (!ctx || !ctx.share || ctx.share.role === role || ctx.rolePending) return;
        ctx.rolePending = true;
        renderDriveShareModal();
        try {
            await shareFetch('/api/auth/drive-shares/' + encodeURIComponent(ctx.share.id) + '/role', { method: 'POST', body: { role: role } });
            ctx.share.role = role;
            ctx.rolePending = false;
            renderDriveShareModal();
            if (window.showToast) window.showToast(role === 'edit' ? 'People with the link can now edit' : 'People with the link can now view only', 'success');
        } catch (error) {
            ctx.rolePending = false;
            renderDriveShareModal();
            if (window.showToast) window.showToast((error && error.message) || 'Could not change permissions.');
        }
    }

    async function copyDriveShareLink() {
        var ctx = driveShareModalCtx;
        if (!ctx || !ctx.token) return;
        var link = buildShareLink(ctx.share.id, ctx.token, ctx.share.ownerName);
        try {
            await navigator.clipboard.writeText(link);
            if (window.showToast) window.showToast('Link copied', 'success');
        } catch (_) {
            var input = driveShareModalEl('driveShareLink');
            if (input) { input.value = link; input.select(); }
        }
    }

    async function resetDriveShareLink() {
        var ctx = driveShareModalCtx;
        if (!ctx || !ctx.share) return;
        try {
            var res = await shareFetch('/api/auth/drive-shares/' + encodeURIComponent(ctx.share.id) + '/rotate', { method: 'POST', body: {} });
            ctx.token = res.token;
            rememberShareToken(ctx.rootKey, ctx.share.id, res.token);
            renderDriveShareModal();
            if (window.showToast) window.showToast('New link created — old links no longer work.', 'success');
        } catch (error) {
            if (window.showToast) window.showToast((error && error.message) || 'Could not reset the link.');
        }
    }

    async function closeDriveShareSession(confirmed) {
        var ctx = driveShareModalCtx;
        if (!ctx || !ctx.share) return;
        if (!confirmed) {
            ctx.confirmStop = true;
            renderDriveShareModal();
            return;
        }
        var yesBtn = driveShareModalEl('driveShareStopYes');
        if (yesBtn) { yesBtn.disabled = true; yesBtn.textContent = 'Stopping…'; }
        try {
            await shareFetch('/api/auth/drive-shares/' + encodeURIComponent(ctx.share.id) + '/close', { method: 'POST', body: {} });
        } catch (_) {}
        forgetShareToken(ctx.rootKey);
        delete ownedSharesByRootKey[ctx.rootKey];
        ownedSharesList = ownedSharesList.filter(function (s) { return s.id !== ctx.share.id; });
        ctx.item._shareActive = false;
        ctx.share = null; ctx.token = null; ctx.confirmStop = false;
        if (yesBtn) { yesBtn.disabled = false; yesBtn.textContent = 'Stop sharing'; }
        renderDriveShareModal();
        applyShareDots();
        render();
        if (window.showToast) window.showToast('Sharing stopped');
    }

    /* ---------------- init ---------------- */

    async function init() {
        var skeletonStartedAt = Date.now();
        showSkeleton();
        bindContextMenu();
        bindDriveModal();
        bindDriveClipboard();
        if (window.EmeraldAuth && window.EmeraldAuth.ready) await window.EmeraldAuth.ready();
        initTheme();
        bindProfile();
        renderAccountProfile();
        bindToolbar();
        bindCreateUploadMenu();
        bindSidebarNav();
        bindDragAndDrop();
        bindMarqueeSelection();
        try { await loadDriveData(); } catch (error) { console.warn('[Drive] Could not load synced files', error); loading = false; }
        try { await purgeExpiredTrash(); } catch (_) {}
        var skeletonRemaining = 520 - (Date.now() - skeletonStartedAt);
        if (skeletonRemaining > 0) await new Promise(function (resolve) { setTimeout(resolve, skeletonRemaining); });
        await loadSharedStars();
        await loadOwnedShares().catch(function () { return []; });
        bindDriveShareModal();
        startShareLivePoll();
        var urlState = parseDriveUrl();
        if (urlState.shared) {
            await enterSharedFromLink(urlState.shared);
        } else if (urlState.pathSegs) {
            state.view = 'mydrive';
            state.folderId = resolveOwnPathSegs(urlState.pathSegs);
            setActiveNav('mydrive');
            render();
            updateDriveUrl(false);
        } else if (urlState.view === 'shared') {
            state.view = 'shared';
            await loadShareMembers();
            render();
        } else if (urlState.view && urlState.view !== 'home') {
            state.view = urlState.view;
            state.folderId = null;
            setActiveNav(state.view);
            render();
        } else {
            render();
            var sharedFileId = new URLSearchParams(location.search).get('file');
            if (sharedFileId) {
                var sharedFile = files.find(function (file) { return String(file.id) === sharedFileId && !file.trashed; });
                if (sharedFile) openDriveFile(sharedFile);
            }
            var sharedFolderId = new URLSearchParams(location.search).get('folder');
            if (sharedFolderId) {
                var sharedFolder = folders.find(function (folder) { return String(folder.id) === sharedFolderId && !folder.trashed; });
                if (sharedFolder) {
                    state.view = 'mydrive';
                    state.folderId = sharedFolder.id;
                    setActiveNav('mydrive');
                    render();
                    updateDriveUrl(false);
                }
            }
        }
        window.addEventListener('popstate', function () { onDrivePopState().catch(function () {}); });
        updateDriveStorage();
        if (window.EmeraldAuth && window.EmeraldAuth.requestSync) window.EmeraldAuth.requestSync();
        window.addEventListener('emerald-sync-state', function (event) {
            var detail = event && event.detail;
            if (detail && detail.state === 'syncing' && syncStuckAt === null) syncStuckAt = Date.now();
            else if (detail && detail.state && detail.state !== 'syncing') syncStuckAt = null;
            updateDriveStorage();
        });
        window.addEventListener('emerald-sync-complete', async function () {
            try { await reloadDriveIfChanged(); } catch (_) {}
        });
        var store = storage();
        if (store && store.subscribe) store.subscribe(function (change) {
            if (!change || typeof change.key !== 'string') return;
            var watchedExact = [FOLDERS_KEY, FILES_KEY, TRASH_KEY, FLAGS_KEY, 'emeraldcore.storage.suite.docs', 'emeraldcore.storage.suite.notes', 'emeraldcore.storage.suite.slides'];
            var watchedPrefixes = [FLAGS_PREFIX, FILES_CONTENT_PREFIX, 'emeraldcore.storage.suite.docs.', 'emeraldcore.storage.suite.slides.', 'emeraldcore.storage.suite.notes.'];
            var watched = watchedExact.indexOf(change.key) !== -1 || watchedPrefixes.some(function (prefix) { return change.key.indexOf(prefix) === 0; });
            if (watched) {
                reloadDriveIfChanged().catch(function () {});
            }
        });
        window.setInterval(updateHomeGreeting, 60000);
        window.addEventListener('resize', updateNavPill);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(updateNavPill);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
