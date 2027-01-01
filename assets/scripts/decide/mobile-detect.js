(function () {
        try {
          var ua = navigator.userAgent || navigator.vendor || '';
          var mobile = /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini|mobile/i.test(ua) ||
            (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ||
            (window.innerWidth <= 768);
          if (mobile) {
            document.documentElement.classList.add('dc-mobile');
            window.__DC_MOBILE__ = true;
          }
        } catch (e) {}
      })();
