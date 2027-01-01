(function () {
            try {
                var t = JSON.parse(localStorage.getItem('emeraldcore.wiki.theme'));
                document.documentElement.setAttribute('data-wiki-theme', t === 'dark' ? 'dark' : 'light');
            } catch (e) {  }
        }());
