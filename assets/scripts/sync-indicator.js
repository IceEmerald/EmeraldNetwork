(function () {
    'use strict';

    // Global sync progress pill: listens to emerald-sync-state (overall
    // state) and emerald-sync-detail / emerald-sync-progress (fine-grained
    // pull/push/chunk progress from auth-client.js) and shows a small
    // non-interactive indicator on every signed-in app page.

    var STYLE_ID = 'emerald-sync-indicator-style';
    var container = null;
    var titleEl = null;
    var subEl = null;
    var fillEl = null;
    var currentState = null;
    var overallProgress = null;
    var chunkProgress = null;
    var hideTimer = null;
    var showTimer = null;
    var syncingSince = 0;

    function injectStyle() {
        if (document.getElementById(STYLE_ID)) return;
        var style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = [
            '.emerald-sync-indicator{position:fixed;right:16px;bottom:16px;z-index:2147483000;width:264px;max-width:calc(100vw - 32px);padding:10px 14px 12px;border-radius:14px;background:var(--card-bg,#ffffff);color:var(--text,#1c2833);border:1px solid var(--border,rgba(0,0,0,.09));box-shadow:0 10px 30px rgba(15,23,32,.16);font-family:inherit;font-size:13px;line-height:1.35;pointer-events:none;transition:opacity .25s ease,transform .25s ease}',
            '.emerald-sync-indicator.esi-hidden{opacity:0;transform:translateY(8px);visibility:hidden}',
            '.emerald-sync-indicator .esi-row{display:flex;align-items:center;gap:10px}',
            '.emerald-sync-indicator .esi-spin{flex:0 0 auto;width:16px;height:16px;border-radius:50%;border:2px solid rgba(35,154,77,.25);border-top-color:#239a4d;animation:esi-spin .8s linear infinite}',
            '.emerald-sync-indicator .esi-icon{display:none;flex:0 0 auto;width:18px;height:18px;border-radius:50%;text-align:center;font-size:12px;font-weight:700;line-height:18px;color:#fff;background:#239a4d}',
            '.emerald-sync-indicator .esi-icon.esi-bang{background:#d97706}',
            '.emerald-sync-indicator.is-synced .esi-spin{display:none}',
            '.emerald-sync-indicator.is-synced .esi-icon.esi-ok{display:block}',
            '.emerald-sync-indicator.is-error .esi-spin{display:none}',
            '.emerald-sync-indicator.is-error .esi-icon.esi-bang{display:block}',
            '.emerald-sync-indicator .esi-texts{min-width:0;flex:1 1 auto}',
            '.emerald-sync-indicator .esi-title{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.emerald-sync-indicator .esi-sub{opacity:.72;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.emerald-sync-indicator .esi-bar{margin-top:9px;height:4px;border-radius:99px;background:rgba(35,154,77,.16);overflow:hidden}',
            '.emerald-sync-indicator .esi-bar-fill{display:block;height:100%;width:0%;border-radius:99px;background:#239a4d;transition:width .25s ease}',
            '.emerald-sync-indicator.esi-indeterminate .esi-bar-fill{width:35%;animation:esi-slide 1.1s ease-in-out infinite alternate}',
            '.emerald-sync-indicator.is-error .esi-bar-fill{background:#d97706}',
            '@keyframes esi-spin{to{transform:rotate(360deg)}}',
            '@keyframes esi-slide{from{transform:translateX(-60%)}to{transform:translateX(260%)}}',
            '@media (prefers-color-scheme: dark){.emerald-sync-indicator{background:var(--card-bg,#1f2933);color:var(--text,#eef2f5);border-color:rgba(255,255,255,.12);box-shadow:0 10px 30px rgba(0,0,0,.45)}}'
        ].join('\n');
        (document.head || document.documentElement).appendChild(style);
    }

    function ensureDom() {
        if (container) return true;
        if (!document.body) return false;
        injectStyle();
        container = document.createElement('div');
        container.className = 'emerald-sync-indicator esi-hidden';
        container.setAttribute('role', 'status');
        container.setAttribute('aria-live', 'polite');
        container.innerHTML =
            '<div class="esi-row">' +
                '<span class="esi-spin" aria-hidden="true"></span>' +
                '<span class="esi-icon esi-ok" aria-hidden="true">✓</span>' +
                '<span class="esi-icon esi-bang" aria-hidden="true">!</span>' +
                '<span class="esi-texts"><span class="esi-title">Syncing</span><br><span class="esi-sub"></span></span>' +
            '</div>' +
            '<div class="esi-bar"><span class="esi-bar-fill"></span></div>';
        document.body.appendChild(container);
        titleEl = container.querySelector('.esi-title');
        subEl = container.querySelector('.esi-sub');
        fillEl = container.querySelector('.esi-bar-fill');
        return true;
    }

    function friendlyKey(key) {
        if (!key || typeof key !== 'string') return '';
        if (key === 'emerald.drive.files') return 'Drive library';
        if (key.indexOf('emerald.drive.files.') === 0) return 'a Drive file';
        if (key === 'en_chat_convs') return 'chat list';
        if (key.indexOf('en_chat_convs.') === 0) return 'a chat';
        if (key === 'emeraldcore.storage.suite.docs') return 'Docs list';
        if (key.indexOf('emeraldcore.storage.suite.docs.') === 0) return 'a Doc';
        if (key === 'emeraldcore.storage.suite.notes') return 'Notes list';
        if (key.indexOf('emeraldcore.storage.suite.notes.') === 0) return 'a Note';
        if (key === 'emeraldcore.storage.suite.slides') return 'Slides list';
        if (key.indexOf('emeraldcore.storage.suite.slides.') === 0) return 'a Slide';
        if (key.indexOf('emerald.sheets.workbook.') === 0) return 'a Sheet';
        if (key === 'emerald.activity.history.v1') return 'activity history';
        return 'items';
    }

    function phaseLabel(phase) {
        if (phase === 'pull') return 'Downloading';
        if (phase === 'push' || phase === 'push-chunk') return 'Uploading';
        return 'Syncing';
    }

    function clampPercent(value) {
        if (value == null || !isFinite(value)) return null;
        return Math.max(0, Math.min(100, Math.round(value * 100)));
    }

    function overallPercent() {
        if (!overallProgress) return null;
        if (Number(overallProgress.bytesTotal) > 0) {
            return clampPercent(Number(overallProgress.bytesDone || 0) / Number(overallProgress.bytesTotal));
        }
        if (Number(overallProgress.total) > 0) {
            return clampPercent(Number(overallProgress.done || 0) / Number(overallProgress.total));
        }
        return null;
    }

    function chunkPercent() {
        if (!chunkProgress || !(Number(chunkProgress.total) > 0)) return null;
        return clampPercent(Number(chunkProgress.sent || 0) / Number(chunkProgress.total));
    }

    function stopHideTimer() {
        if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    }

    function hide() {
        stopHideTimer();
        if (container) container.classList.add('esi-hidden');
    }

    function render() {
        if (!currentState) return;
        if (!ensureDom()) return;
        var stateName = currentState.state || 'idle';

        if (stateName === 'syncing') {
            stopHideTimer();
            // Settled-state polls finish in well under a second; only show
            // the pill for syncs that actually take a while.
            if (syncingSince && Date.now() - syncingSince < 700) {
                container.classList.add('esi-hidden');
                return;
            }
            container.classList.remove('esi-hidden', 'is-synced', 'is-error');
            var pct = overallPercent();
            if (pct == null) pct = chunkPercent();
            var phase = (overallProgress && overallProgress.phase) || (chunkProgress && chunkProgress.phase) || '';
            titleEl.textContent = phaseLabel(phase) + '…';
            var parts = [];
            if (pct != null) parts.push(pct + '%');
            if (overallProgress && Number(overallProgress.total) > 0) {
                parts.push(Number(overallProgress.done || 0) + '/' + Number(overallProgress.total) + ' items');
            }
            var currentKey = (overallProgress && overallProgress.key) || (chunkProgress && chunkProgress.key) || '';
            var friendly = friendlyKey(currentKey);
            if (friendly && friendly !== 'items') parts.push(friendly);
            subEl.textContent = parts.join(' · ');
            container.classList.toggle('esi-indeterminate', pct == null);
            fillEl.style.width = pct == null ? '' : pct + '%';
            return;
        }

        if (stateName === 'synced') {
            var syncDuration = syncingSince ? Date.now() - syncingSince : 99999;
            if (container.classList.contains('esi-hidden') && syncDuration < 700) {
                hide();
                return;
            }
            container.classList.remove('esi-hidden', 'is-error');
            container.classList.add('is-synced');
            container.classList.remove('esi-indeterminate');
            titleEl.textContent = 'All changes synced';
            var when = '';
            if (Number(currentState.lastSyncedAt) > 0) {
                try { when = new Date(currentState.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } catch (_) {}
            }
            subEl.textContent = when ? 'Last synced ' + when : '';
            fillEl.style.width = '100%';
            stopHideTimer();
            hideTimer = setTimeout(hide, 2600);
            return;
        }

        if (stateName === 'error') {
            stopHideTimer();
            container.classList.remove('esi-hidden', 'is-synced');
            container.classList.add('is-error');
            container.classList.remove('esi-indeterminate');
            titleEl.textContent = 'Sync problem';
            var message = String(currentState.error || 'Will retry automatically.');
            subEl.textContent = message.length > 90 ? message.slice(0, 90) + '…' : message;
            fillEl.style.width = '100%';
            return;
        }

        if (stateName === 'offline') {
            stopHideTimer();
            container.classList.remove('esi-hidden', 'is-synced', 'is-error', 'esi-indeterminate');
            titleEl.textContent = 'Offline';
            subEl.textContent = 'Changes are saved on this device';
            fillEl.style.width = '0%';
            return;
        }

        hide();
    }

    window.addEventListener('emerald-sync-state', function (event) {
        var detail = (event && event.detail) || {};
        var previous = currentState && currentState.state;
        if (detail.state === 'syncing' && previous !== 'syncing') {
            overallProgress = null;
            chunkProgress = null;
            syncingSince = Date.now();
            if (showTimer) clearTimeout(showTimer);
            showTimer = setTimeout(render, 750);
        }
        currentState = detail;
        render();
    });

    window.addEventListener('emerald-sync-detail', function (event) {
        overallProgress = (event && event.detail) || {};
        chunkProgress = null;
        if (currentState && currentState.state === 'syncing') render();
    });

    window.addEventListener('emerald-sync-progress', function (event) {
        chunkProgress = (event && event.detail) || {};
        if (currentState && currentState.state === 'syncing') render();
    });

    function init() {
        if (!ensureDom()) return;
        try {
            if (window.EmeraldAuth && typeof window.EmeraldAuth.getSyncState === 'function') {
                currentState = window.EmeraldAuth.getSyncState();
                render();
            }
        } catch (_) {}
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
}());
