(function () {
    'use strict';

    // Top loading bar for account sync: no text, just a thin progress bar
    // pinned to the very top of the viewport while a sync is running.
    // Driven by emerald-sync-state (overall state) and
    // emerald-sync-detail / emerald-sync-progress (fine-grained pull/push
    // and chunk progress from auth-client.js).

    var STYLE_ID = 'emerald-sync-indicator-style';
    var container = null;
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
            '.emerald-sync-bar{position:fixed;top:0;left:0;right:0;height:3px;z-index:2147483000;pointer-events:none;opacity:0;transition:opacity .18s ease}',
            '.emerald-sync-bar.esi-shown{opacity:1}',
            '.emerald-sync-bar .esi-fill{display:block;height:100%;width:0%;background:#239a4d;transition:width .2s ease,background .2s ease}',
            '.emerald-sync-bar.esi-indeterminate .esi-fill{width:32%;animation:esi-bar-slide 1.1s ease-in-out infinite alternate}',
            '.emerald-sync-bar.is-error .esi-fill{background:#d97706}',
            '.emerald-sync-bar.is-offline .esi-fill{background:#8a97a3}',
            '@keyframes esi-bar-slide{from{transform:translateX(-60%)}to{transform:translateX(340%)}}'
        ].join('\n');
        (document.head || document.documentElement).appendChild(style);
    }

    function ensureDom() {
        if (container) return true;
        if (!document.body) return false;
        injectStyle();
        container = document.createElement('div');
        container.className = 'emerald-sync-bar';
        container.setAttribute('aria-hidden', 'true');
        var fill = document.createElement('span');
        fill.className = 'esi-fill';
        container.appendChild(fill);
        document.body.appendChild(container);
        fillEl = fill;
        return true;
    }

    function clampPercent(value) {
        if (value == null || !isFinite(value)) return null;
        return Math.max(0, Math.min(100, Math.round(value * 100)));
    }

    function currentPercent() {
        if (overallProgress) {
            if (Number(overallProgress.bytesTotal) > 0) {
                return clampPercent(Number(overallProgress.bytesDone || 0) / Number(overallProgress.bytesTotal));
            }
            if (Number(overallProgress.total) > 0) {
                return clampPercent(Number(overallProgress.done || 0) / Number(overallProgress.total));
            }
        }
        if (chunkProgress && Number(chunkProgress.total) > 0) {
            return clampPercent(Number(chunkProgress.sent || 0) / Number(chunkProgress.total));
        }
        return null;
    }

    function stopHideTimer() {
        if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    }

    function hide() {
        stopHideTimer();
        if (container) container.classList.remove('esi-shown');
    }

    function render() {
        if (!currentState) return;
        if (!ensureDom()) return;
        var stateName = currentState.state || 'idle';

        if (stateName === 'syncing') {
            stopHideTimer();
            // Settled polls finish in well under a second; only show the
            // bar for syncs that actually take a while.
            if (syncingSince && Date.now() - syncingSince < 700) return;
            container.classList.add('esi-shown');
            container.classList.remove('is-error', 'is-offline');
            var pct = currentPercent();
            container.classList.toggle('esi-indeterminate', pct == null);
            fillEl.style.width = pct == null ? '' : pct + '%';
            return;
        }

        if (stateName === 'synced') {
            var syncDuration = syncingSince ? Date.now() - syncingSince : 99999;
            container.classList.remove('esi-indeterminate', 'is-error', 'is-offline');
            fillEl.style.width = '100%';
            if (!container.classList.contains('esi-shown') && syncDuration < 700) {
                hide();
                return;
            }
            container.classList.add('esi-shown');
            stopHideTimer();
            hideTimer = setTimeout(hide, 350);
            return;
        }

        if (stateName === 'error') {
            stopHideTimer();
            container.classList.add('esi-shown', 'is-error');
            container.classList.remove('esi-indeterminate', 'is-offline');
            fillEl.style.width = '100%';
            return;
        }

        if (stateName === 'offline') {
            stopHideTimer();
            container.classList.add('esi-shown', 'is-offline');
            container.classList.remove('esi-indeterminate', 'is-error');
            fillEl.style.width = '100%';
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
