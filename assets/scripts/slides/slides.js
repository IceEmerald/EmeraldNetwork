




'use strict';


function uid() {
    const arr = new Uint8Array(6);
    crypto.getRandomValues(arr);
    return Array.from(arr, b => b.toString(36).padStart(2, '0')).join('').slice(0, 8) + Date.now().toString(36);
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function cssColorToHex(value) {
    var v = String(value == null ? '' : value).trim().toLowerCase();
    if (!v || v === 'transparent' || v === 'none' || v === 'currentcolor' || v === 'inherit') return '';
    if (v.charAt(0) === '#') {
        if (v.length === 7) return v;
        if (v.length === 4) return '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
        return '';
    }
    var m = /^rgba?\(([^)]*)\)$/.exec(v);
    if (!m) return '';
    var parts = m[1].split(/[,\s\/]+/).filter(Boolean);
    if (parts.length < 3) return '';
    if (parts.length > 3 && parseFloat(parts[3]) === 0) return '';
    var hex = '#';
    for (var i = 0; i < 3; i++) {
        var n = Math.round(parseFloat(parts[i]));
        if (isNaN(n)) return '';
        hex += ('0' + Math.max(0, Math.min(255, n)).toString(16)).slice(-2);
    }
    return hex;
}

function hexToRgbColor(hex) {
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return null;
    var h = m[1];
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return {
        r: parseInt(h.slice(0, 2), 16),
        g: parseInt(h.slice(2, 4), 16),
        b: parseInt(h.slice(4, 6), 16)
    };
}

function rgbToHexColor(r, g, b) {
    var to = function (n) {
        var v = Math.max(0, Math.min(255, Math.round(n)));
        return v.toString(16).padStart(2, '0');
    };
    return '#' + to(r) + to(g) + to(b);
}

function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var d = max - min;
    var h = 0;
    if (d) {
        if (max === r) h = ((g - b) / d) % 6;
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h *= 60;
        if (h < 0) h += 360;
    }
    return { h: h, s: max ? d / max : 0, v: max };
}

function hsvToRgb(h, s, v) {
    h = ((h % 360) + 360) % 360;
    var c = v * s;
    var x = c * (1 - Math.abs((h / 60) % 2 - 1));
    var m = v - c;
    var r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
}

function normalizeHexInput(value) {
    var v = String(value || '').trim();
    if (!v) return '';
    if (v[0] !== '#') v = '#' + v;
    var rgb = hexToRgbColor(v);
    return rgb ? rgbToHexColor(rgb.r, rgb.g, rgb.b) : '';
}

function normalizeCssColor(value) {
    var v = String(value || '').trim();
    if (!v) return '';
    return cssColorToHex(v) || normalizeHexInput(v);
}






function sanitizeUserHtml(html) {
    
    
    
    
    let src = String(html || '');
    if (typeof DOMPurify !== 'undefined') {
        src = DOMPurify.sanitize(src, { FORCE_BODY: true });
    }
    const doc = new DOMParser().parseFromString(src, 'text/html');
    const kill = doc.body.querySelectorAll('script,style,iframe,frame,frameset,object,embed,applet,base,link,meta,form,input,button,select,textarea,noscript,title');
    kill.forEach(el => el.remove());
    const all = doc.body.querySelectorAll('*');
    all.forEach(el => {
        Array.from(el.attributes).forEach(attr => {
            const name = attr.name.toLowerCase();
            const val = String(attr.value || '').trim();
            if (/^on/i.test(name) || name === 'srcdoc' || name === 'sandbox') { el.removeAttribute(attr.name); return; }
            if (['href', 'src', 'xlink:href', 'srcset', 'action', 'formaction', 'poster', 'background'].includes(name)) {
                const m = val.match(/^([a-zA-Z][a-zA-Z0-9+.\-]*):/);
                
                if (/^\/\//.test(val) ||
                    (m && !/^(https?|mailto|tel|blob)$/i.test(m[1]) &&
                    !(name === 'src' && /^data:image\//i.test(val)))) {
                    el.removeAttribute(attr.name);
                }
            }
        });
    });
    return doc.body.innerHTML;
}







function uriClean(v) {
    try {
        return decodeURIComponent(encodeURIComponent(v));
    } catch (e) { return ''; }
}







function urlToCodes(s) {
    const codes = [];
    for (let i = 0; i < s.length; i++) codes.push(s.charCodeAt(i));
    return codes;
}
function codesToUrl(codes) {
    let out = '';
    for (let i = 0; i < codes.length; i++) out += String.fromCharCode(codes[i]);
    return out;
}




function safeMediaUrl(u, kind) {
    let s = String(u || '').trim();
    const k = String(kind || '').toLowerCase();
    if (!s) return '';
    
    
    const scheme = s.match(/^([a-zA-Z][a-zA-Z0-9+.\-]*):/);
    if (scheme) s = scheme[1].toLowerCase() + ':' + s.slice(scheme.index + scheme[1].length + 1);
    if (s.startsWith('https://')) return codesToUrl(urlToCodes(uriClean(s)));
    if (s.startsWith('http://')) return codesToUrl(urlToCodes(uriClean(s)));
    if (s.startsWith('blob:')) return codesToUrl(urlToCodes(uriClean(s)));
    if (s.startsWith('data:')) {
        
        if (k && new RegExp('^data:' + k + '/', 'i').test(s)) return codesToUrl(urlToCodes(uriClean(s)));
        return '';
    }
    
    
    if (!/^[a-zA-Z][a-zA-Z0-9+.\-]*:/.test(s) && !s.startsWith('//')) return codesToUrl(urlToCodes(uriClean(s)));
    return '';
}



function safeOpenUrl(u) {
    let s = String(u || '').trim();
    if (!s) return;
    try {
        const url = new URL(s);
        if (!['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol)) return;
    } catch {
        if (/^[a-zA-Z][a-zA-Z0-9+.\-]*:/.test(s)) return;
        if (/^\/\//.test(s)) return;
        if (s.charAt(0) !== '/' && s.charAt(0) !== '#') s = 'https://' + s;
    }
    
    
    window.open(codesToUrl(urlToCodes(s)), '_blank', 'noopener');
}


function svgPaint(v, fallback) {
    const s = String(v == null ? '' : v).trim();
    if (s === 'none') return 'none';
    if (/^#[0-9a-f]{3,8}$/i.test(s)) return s;
    if (/^(rgba?|hsla?)\(/i.test(s) && /^[a-z()0-9,.%\s\-\/]+$/i.test(s)) return s;
    if (/^(linear|radial)-gradient\(/i.test(s) && /^[a-z()0-9,.%\s\-\/#+]+$/i.test(s)) return s;
    if (/^[a-z]+$/i.test(s)) return s;
    return fallback;
}

function stripHtmlToText(html) {
    
    
    let src = String(html || '');
    if (typeof DOMPurify !== 'undefined') {
        src = DOMPurify.sanitize(src, { FORCE_BODY: true });
    }
    const doc = new DOMParser().parseFromString(src, 'text/html');
    return doc.body.textContent || '';
}

function generateSecureId(length = 9) {
    const arr = new Uint8Array(Math.ceil(length / 2));
    crypto.getRandomValues(arr);
    return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('').slice(0, length);
}

function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

function htmlToText(html) {
    
    
    let src = String(html || '');
    if (typeof DOMPurify !== 'undefined') {
        src = DOMPurify.sanitize(src, { FORCE_BODY: true });
    }
    const doc = new DOMParser().parseFromString(src, 'text/html');
    return doc.body.textContent || '';
}

function formatDate(ts) {
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}



function stripComments(text) {
    return text.replace(/\r\n?/g, '\n')
               .split('\n')
               .filter(line => !/^\s*\/\//.test(line))
               .join('\n');
}


// Expand Office font names into stacks with close web fallbacks so imported
// decks do not drop to the browser's serif default when Calibri is absent.
function fontStack(name) {
    const raw = String(name || '').trim();
    if (!raw) return "'DM Sans',sans-serif";
    const lower = raw.toLowerCase();
    if (lower === 'calibri' || lower === 'calibri light') return "'Calibri','Carlito','DM Sans',sans-serif";
    if (lower === 'arial') return "Arial,Helvetica,sans-serif";
    if (lower === 'times new roman') return "'Times New Roman',Times,serif";
    if (lower === 'cambria') return "Cambria,Georgia,serif";
    if (lower === 'courier new') return "'Courier New',Courier,monospace";
    if (lower === 'segoe ui') return "'Segoe UI','DM Sans',sans-serif";
    const generic = /mono|code|courier|consolas/.test(lower) ? 'monospace'
        : /serif|times|georgia|cambria|garamond|book|baskerville/.test(lower) ? 'serif'
        : 'sans-serif';
    return `'${raw.replace(/'/g, '')}',${generic}`;
}

function shapeSVG(shape, fill, stroke, strokeWidth, cornerRadius, customPath) {
    const sw = Math.max(0, Math.min(40, Number((stroke === 'none' || !stroke) ? 0 : (strokeWidth || 2)) || 0));
    const f = fill === 'none' ? 'none' : svgPaint(fill, '#f97316');
    const s = (stroke === 'none' || !stroke) ? 'none' : svgPaint(stroke, 'none');
    const radius = Math.max(0, Math.min(50, Number(cornerRadius) || 16.667));
    const safePath = typeof customPath === 'string' && customPath.length <= 20000 &&
        /^[MmLlHhVvCcSsQqTtAaZz0-9,.\s+\-]+$/.test(customPath) ? customPath : '';
    const attrs = `fill="${f}" stroke="${s}" stroke-width="${sw}"`;
    const pad = sw / 2;

    
    const starPts = (n, outerR, innerRatio) => {
        const outer = outerR - pad, inner = outer * innerRatio, pts = [];
        const total = n * 2;
        for (let i = 0; i < total; i++) {
            const r = i % 2 === 0 ? outer : inner;
            const a = (i * (360 / total) - 90) * Math.PI / 180;
            pts.push(`${50 + r * Math.cos(a)},${50 + r * Math.sin(a)}`);
        }
        return pts.join(' ');
    };

    
    const polyPts = (n, rVal) => {
        const r = rVal - pad;
        return Array.from({ length: n }, (_, i) => {
            const a = (i * (360 / n) - 90) * Math.PI / 180;
            return `${50 + r * Math.cos(a)},${50 + r * Math.sin(a)}`;
        }).join(' ');
    };

    const map = {
        
        rect:            `<rect x="${pad}" y="${pad}" width="${100-sw}" height="${100-sw}" ${attrs}/>`,
        rounded:         `<rect x="${pad}" y="${pad}" width="${100-sw}" height="${100-sw}" rx="${radius}" ry="${radius}" ${attrs}/>`,
        snipSame:        `<polygon points="${pad},12 12,${pad} ${100-pad},${pad} ${100-pad},${100-sw} ${pad},${100-sw}" ${attrs}/>`,
        snipDiagonal:    `<polygon points="${pad},${100-sw} 30,${pad} ${100-pad},${pad} ${100-pad},${100-sw}" ${attrs}/>`,
        roundSame:       `<rect x="${pad}" y="${pad}" width="${100-sw}" height="${100-sw}" rx="18" ry="6" ${attrs}/>`,
        roundDiagonal:   `<path d="M${pad},18 A18,18 0 0 1 18,${pad} H${100-pad} V${100-pad} H${pad} Z" ${attrs}/>`,
        snipRound:       `<polygon points="${pad},12 12,${pad} ${100-pad},${pad} ${100-pad},${100-sw} ${pad},${100-sw}" ${attrs}/>`,
        plaque:          `<path d="M8,${pad} C18,${pad} 82,${pad} 92,8 C92,18 92,82 92,92 C82,92 18,92 ${pad},92 C${pad},82 ${pad},18 ${pad},8 Z" ${attrs}/>`,
        chamfer:         `<polygon points="10,${pad} ${100-pad-10},${pad} ${100-pad},${pad+10} ${100-pad},${100-pad-10} ${100-pad-10},${100-pad} ${pad+10},${100-pad} ${pad},${100-pad-10} ${pad},${pad+10}" ${attrs}/>`,
        frameRect:       `<rect x="${pad}" y="${pad}" width="${100-sw}" height="${100-sw}" rx="2" ry="2" ${attrs}/><rect x="${pad+8}" y="${pad+8}" width="${100-sw-16}" height="${100-sw-16}" fill="none" ${attrs}/>`,
        crossRect:       `<polygon points="${pad},30 30,${pad} 70,${pad} ${100-pad},30 ${100-pad},70 70,${100-pad} 30,${100-pad} ${pad},70" ${attrs}/>`,
        ribbon:          `<path d="M${pad},12 L12,${pad} L88,${pad} L${100-pad},12 L88,${100-sw-12} L50,88 L12,${100-sw-12} Z" ${attrs}/>`,
        foldCorner:      `<path d="M${pad},${pad} H${100-sw-16} V${100-sw-16} H${pad} Z M${100-sw},${100-sw} L${100-sw-16},${100-sw-16} V${100-sw} Z" ${attrs}/>`,

        
        ellipse:         `<ellipse cx="50" cy="50" rx="${50-pad}" ry="${50-pad}" ${attrs}/>`,
        triangle:        `<polygon points="50,${pad} ${100-pad},${100-pad} ${pad},${100-pad}" ${attrs}/>`,
        rightTriangle:   `<polygon points="${pad},${pad} ${100-pad},${100-pad} ${pad},${100-pad}" ${attrs}/>`,
        diamond:         `<polygon points="50,${pad} ${100-pad},50 50,${100-pad} ${pad},50" ${attrs}/>`,
        pentagon:        `<polygon points="${polyPts(5, 50)}" ${attrs}/>`,
        hexagon:         `<polygon points="${polyPts(6, 50)}" ${attrs}/>`,
        heptagon:        `<polygon points="${polyPts(7, 50)}" ${attrs}/>`,
        octagon:         `<polygon points="${polyPts(8, 50)}" ${attrs}/>`,
        decagon:         `<polygon points="${polyPts(10, 50)}" ${attrs}/>`,
        dodecagon:       `<polygon points="${polyPts(12, 50)}" ${attrs}/>`,
        parallelogram:   `<polygon points="25,${pad} ${100-pad},${pad} ${100-pad-25},${100-pad} ${pad},${100-pad}" ${attrs}/>`,
        trapezoid:       `<polygon points="25,${pad} ${100-pad-25},${pad} ${100-pad},${100-pad} ${pad},${100-pad}" ${attrs}/>`,
        cross:           `<polygon points="35,${pad} 65,${pad} 65,35 ${100-pad},35 ${100-pad},65 65,65 65,${100-pad} 35,${100-pad} 35,65 ${pad},65 ${pad},35" ${attrs}/>`,
        plus:            `<polygon points="40,${pad} 60,${pad} 60,40 ${100-pad},40 ${100-pad},60 60,60 60,${100-pad} 40,${100-pad} 40,60 ${pad},60 ${pad},40" ${attrs}/>`,
        donut:           `<circle cx="50" cy="50" r="${50-pad}" ${attrs}/><circle cx="50" cy="50" r="${25}" fill="none" stroke="${s === 'none' ? f : s}" stroke-width="${sw}"/>`,
        teardrop:        `<path d="M50,${pad} C80,${pad} ${100-pad},35 ${100-pad},50 C${100-pad},75 75,${100-pad} 50,${100-pad} C25,${100-pad} ${pad},75 ${pad},50 C${pad},35 20,${pad} 50,${pad} Z" ${attrs}/>`,
        heart:           `<path d="M50,90 C25,70 ${pad},55 ${pad},35 C${pad},15 20,${pad} 35,${pad} C45,${pad} 50,10 50,25 C50,10 55,${pad} 65,${pad} C80,${pad} ${100-pad},15 ${100-pad},35 C${100-pad},55 75,70 50,90 Z" ${attrs}/>`,
        lightning:       `<polygon points="55,${pad} 35,42 50,42 25,${100-pad} 50,58 40,58 65,${100-pad}" ${attrs}/>`,
        sun:             `<circle cx="50" cy="50" r="18" ${attrs}/><line x1="50" y1="${pad}" x2="50" y2="18" stroke="${s=== 'none'?f:s}" stroke-width="3"/><line x1="50" y1="82" x2="50" y2="${100-pad}" stroke="${s==='none'?f:s}" stroke-width="3"/><line x1="${pad}" y1="50" x2="18" y2="50" stroke="${s==='none'?f:s}" stroke-width="3"/><line x1="82" y1="50" x2="${100-pad}" y2="50" stroke="${s==='none'?f:s}" stroke-width="3"/><line x1="20" y1="20" x2="28" y2="28" stroke="${s==='none'?f:s}" stroke-width="3"/><line x1="72" y1="28" x2="80" y2="20" stroke="${s==='none'?f:s}" stroke-width="3"/><line x1="20" y1="80" x2="28" y2="72" stroke="${s==='none'?f:s}" stroke-width="3"/><line x1="72" y1="72" x2="80" y2="80" stroke="${s==='none'?f:s}" stroke-width="3"/>`,
        moon:            `<path d="M40,${pad} A40,40 0 1 0 40,${100-pad} A30,30 0 0 1 40,${pad} Z" ${attrs}/>`,
        cloud:           `<path d="M25,70 A18,18 0 0 1 25,45 A22,22 0 0 1 50,${pad} A22,22 0 0 1 75,30 A18,18 0 0 1 ${100-pad},55 A14,14 0 0 1 85,70 Z" ${attrs}/>`,
        blockArc:        `<path d="M20,50 A30,30 0 0 1 80,50 A30,30 0 0 0 20,50 Z" ${attrs}/>`,
        wave:            `<path d="M${pad},50 C20,25 35,25 50,50 C65,75 80,75 ${100-pad},50" ${attrs}/>`,
        noSymbol:        `<circle cx="50" cy="50" r="${45-pad}" ${attrs}/><line x1="18" y1="18" x2="82" y2="82" stroke="${s==='none'?f:s}" stroke-width="${Math.max(sw,4)}"/>`,
        smile:           `<circle cx="50" cy="50" r="${45-pad}" ${attrs}/><circle cx="35" cy="40" r="4" fill="${f}" stroke="none"/><circle cx="65" cy="40" r="4" fill="${f}" stroke="none"/><path d="M30,60 Q50,80 70,60" fill="none" stroke="${s==='none'?f:s}" stroke-width="3"/>`,
        cube:            `<polygon points="30,${pad+10} 70,${pad} ${100-pad},30 ${100-pad},70 60,${100-pad} ${pad},80" ${attrs}/><line x1="30" y1="${pad+10}" x2="30" y2="55" stroke="${s==='none'?f:s}" stroke-width="1"/><line x1="30" y1="55" x2="${pad}" y2="80" stroke="${s==='none'?f:s}" stroke-width="1"/><line x1="30" y1="55" x2="60" y2="${100-pad}" stroke="${s==='none'?f:s}" stroke-width="1"/>`,
        can:             `<ellipse cx="50" cy="${pad+8}" rx="${38-pad}" ry="8" ${attrs}/><rect x="${pad+12}" y="${pad+8}" width="${100-sw-24}" height="${76}" ${attrs}/><ellipse cx="50" cy="${100-pad-4}" rx="${38-pad}" ry="8" ${attrs}/>`,
        scroll:          `<path d="M${pad+5},15 C15,8 ${pad},8 ${pad},15 V85 C${pad},92 15,92 ${pad+5},85 H${100-pad-5} C85,92 ${100-pad},92 ${100-pad},85 V15 C${100-pad},8 85,8 ${100-pad-5},15 Z" ${attrs}/>`,
        bracketL:        `<path d="M${100-pad},${pad} H30 C10,${pad} ${pad},10 ${pad},30 V70 C${pad},90 10,${100-pad} 30,${100-pad} H${100-pad}" ${attrs}/>`,
        bracketR:        `<path d="M${pad},${pad} H70 C90,${pad} ${100-pad},10 ${100-pad},30 V70 C${100-pad},90 90,${100-pad} 70,${100-pad} H${pad}" ${attrs}/>`,
        braceL:          `<path d="M${100-pad},${pad} H35 Q10,${pad} ${pad},25 Q${pad},50 25,50 Q${pad},50 ${pad},75 Q${pad},${100-pad} 35,${100-pad} H${100-pad}" ${attrs}/>`,
        braceR:          `<path d="M${pad},${pad} H65 Q90,${pad} ${100-pad},25 Q${100-pad},50 75,50 Q${100-pad},50 ${100-pad},75 Q${100-pad},${100-pad} 65,${100-pad} H${pad}" ${attrs}/>`,
        diagonalStripe:  `<polygon points="${pad},${pad} ${100-pad},${pad} ${pad},${100-pad}" ${attrs}/>`,
        chord:           `<path d="M20,50 A30,30 0 0 1 80,50 L20,50 Z" ${attrs}/>`,
        pie:             `<path d="M50,50 L50,${pad} A${50-pad},${50-pad} 0 0 1 ${100-pad},50 Z" ${attrs}/>`,
        leftParen:       `<path d="M75,${pad} C35,${pad} ${pad},25 ${pad},50 C${pad},75 35,${100-pad} 75,${100-pad}" ${attrs}/>`,
        rightParen:      `<path d="M25,${pad} C65,${pad} ${100-pad},25 ${100-pad},50 C${100-pad},75 65,${100-pad} 25,${100-pad}" ${attrs}/>`,
        corner:          `<polygon points="${pad},${pad} ${100-pad},${pad} ${pad},${100-pad}" ${attrs}/>`,
        halfFrame:       `<polygon points="${pad},${pad} ${100-pad},${pad} ${100-pad},50 50,50 50,${100-pad} ${pad},${100-pad}" ${attrs}/>`,

        
        arrow:           `<polygon points="${pad},35 70,35 70,${10+pad} ${100-pad},50 70,${90-pad} 70,65 ${pad},65" ${attrs}/>`,
        arrowLeft:       `<polygon points="${100-pad},35 30,35 30,${10+pad} ${pad},50 30,${90-pad} 30,65 ${100-pad},65" ${attrs}/>`,
        arrowUp:         `<polygon points="35,${100-pad} 35,30 ${10+pad},30 50,${pad} ${90-pad},30 65,30 65,${100-pad}" ${attrs}/>`,
        arrowDown:       `<polygon points="35,${pad} 35,70 ${10+pad},70 50,${100-pad} ${90-pad},70 65,70 65,${pad}" ${attrs}/>`,
        arrowLR:         `<polygon points="${pad},50 25,${10+pad} 25,35 75,35 75,${10+pad} ${100-pad},50 75,${90-pad} 75,65 25,65 25,${90-pad}" ${attrs}/>`,
        arrowUD:         `<polygon points="50,${pad} ${10+pad},25 35,25 35,75 ${10+pad},75 50,${100-pad} ${90-pad},75 65,75 65,25 ${90-pad},25" ${attrs}/>`,
        arrowQuad:       `<polygon points="${pad},50 25,${10+pad} 25,25 50,25 75,${10+pad} ${100-pad},50 75,${90-pad} 75,75 50,75 25,${90-pad}" ${attrs}/>`,
        arrowNotched:    `<polygon points="${pad},35 35,35 35,${10+pad} ${100-pad},50 35,${90-pad} 35,65 ${pad},65 20,50" ${attrs}/>`,
        arrowBent:       `<polygon points="${pad},${100-pad} ${pad},35 55,35 55,${10+pad} ${100-pad},50 55,${90-pad} 55,35 ${100-pad},35" ${attrs}/>`,
        arrowUturn:      `<polygon points="${pad},50 25,${10+pad} 25,25 25,65 ${100-pad},65 ${100-pad},50 75,${90-pad} 75,75 ${pad},75" ${attrs}/>`,
        arrowStriped:    `<polygon points="${pad},35 35,35 35,${10+pad} ${100-pad},50 35,${90-pad} 35,65 ${pad},65" ${attrs}/><rect x="${pad}" y="42" width="5" height="16" fill="${f}" stroke="none"/>`,
        arrowChevron:    `<polygon points="${pad},50 35,${10+pad} 35,35 ${100-pad},50 35,${90-pad} 35,65" ${attrs}/>`,
        arrowPentagon:   `<polygon points="${pad},50 35,${pad} 35,35 ${100-pad},50 35,${100-pad} 35,65 ${pad},65" ${attrs}/>`,
        arrowCalloutR:   `<polygon points="${pad},${pad} 70,${pad} 70,35 ${100-pad},50 70,65 70,${100-pad} ${pad},${100-pad}" ${attrs}/>`,
        arrowCalloutL:   `<polygon points="${100-pad},${pad} 30,${pad} 30,35 ${pad},50 30,65 30,${100-pad} ${100-pad},${100-pad}" ${attrs}/>`,
        arrowCalloutU:   `<polygon points="${pad},${100-pad} ${pad},30 35,30 50,${pad} 65,30 ${100-pad},${100-pad} 65,30 ${pad},${100-pad}" ${attrs}/>`,
        arrowCalloutD:   `<polygon points="${pad},${pad} ${pad},70 35,70 50,${100-pad} 65,70 ${100-pad},${pad} 65,70 ${pad},${pad}" ${attrs}/>`,
        arrowCircular:   `<path d="M50,${pad} A40,40 0 1 1 ${pad},50 L15,40 L${pad},50" ${attrs}/>`,

        
        star:            `<polygon points="${starPts(5, 50, 0.4)}" ${attrs}/>`,
        star4:           `<polygon points="${starPts(4, 50, 0.25)}" ${attrs}/>`,
        star6:           `<polygon points="${starPts(6, 50, 0.5)}" ${attrs}/>`,
        star8:           `<polygon points="${starPts(8, 50, 0.4)}" ${attrs}/>`,
        star10:          `<polygon points="${starPts(10, 50, 0.4)}" ${attrs}/>`,
        star12:          `<polygon points="${starPts(12, 50, 0.4)}" ${attrs}/>`,
        star16:          `<polygon points="${starPts(16, 50, 0.45)}" ${attrs}/>`,
        star24:          `<polygon points="${starPts(24, 50, 0.5)}" ${attrs}/>`,
        star32:          `<polygon points="${starPts(32, 50, 0.55)}" ${attrs}/>`,
        seal1:           `<polygon points="50,${pad} 55,30 70,25 60,38 65,50 50,45 35,50 40,38 30,25 45,30" ${attrs}/>`,
        seal2:           `<polygon points="50,${pad} 62,18 75,${pad+5} 68,32 85,35 72,48 85,62 68,58 75,75 62,68 50,85 38,68 25,75 32,58 15,62 28,48 15,35 32,32 25,${pad+5} 38,18" ${attrs}/>`,
        starRibbon:      `<polygon points="${starPts(5, 50, 0.4)}" ${attrs}/><polygon points="30,85 40,75 50,90 60,75 70,85" fill="${f}" stroke="${s==='none'?f:s}" stroke-width="${sw}"/>`,

        
        calloutRect:     `<polygon points="${pad},${pad} ${100-pad},${pad} ${100-pad},65 55,65 55,${100-pad} 45,65 ${pad},65" ${attrs}/>`,
        calloutRound:    `<rect x="${pad}" y="${pad}" width="${100-sw}" height="58" rx="8" ${attrs}/><polygon points="50,58 45,${100-pad} 55,58" ${attrs}/>`,
        calloutEllipse:  `<ellipse cx="50" cy="30" rx="${45-pad}" ry="25" ${attrs}/><polygon points="50,55 45,${100-pad} 55,55" ${attrs}/>`,
        calloutCloud:    `<path d="M30,55 A20,20 0 0 1 30,30 A25,25 0 0 1 50,${pad} A25,25 0 0 1 70,30 A20,20 0 0 1 70,55 Z" ${attrs}/><polygon points="50,55 45,${100-pad} 55,55" ${attrs}/>`,
        calloutLine1:    `<rect x="${pad}" y="${pad}" width="${100-sw}" height="50" rx="2" ${attrs}/><line x1="50" y1="50" x2="50" y2="${100-pad}" stroke="${s==='none'?f:s}" stroke-width="${sw}"/>`,
        calloutLine2:    `<rect x="${pad}" y="${pad}" width="${100-sw}" height="50" rx="2" ${attrs}/><line x1="50" y1="50" x2="${100-pad}" y2="${100-pad}" stroke="${s==='none'?f:s}" stroke-width="${sw}"/>`,
        calloutLine3:    `<rect x="${pad}" y="${pad}" width="${100-sw}" height="50" rx="8" ${attrs}/><line x1="50" y1="50" x2="50" y2="${100-pad}" stroke="${s==='none'?f:s}" stroke-width="${sw}"/>`,

        
        fcProcess:       `<rect x="${pad}" y="${pad}" width="${100-sw}" height="${100-sw}" ${attrs}/>`,
        fcDecision:      `<polygon points="50,${pad} ${100-pad},50 50,${100-pad} ${pad},50" ${attrs}/>`,
        fcData:          `<polygon points="25,${pad} ${100-pad},${pad} ${100-pad-25},${100-pad} ${pad},${100-pad}" ${attrs}/>`,
        fcPredefined:    `<rect x="${pad}" y="${pad}" width="${100-sw}" height="${100-sw}" ${attrs}/><line x1="${pad+10}" y1="${pad}" x2="${pad+10}" y2="${100-pad}" stroke="${s==='none'?f:s}" stroke-width="2"/><line x1="${100-pad-10}" y1="${pad}" x2="${100-pad-10}" y2="${100-pad}" stroke="${s==='none'?f:s}" stroke-width="2"/>`,
        fcInternal:      `<rect x="${pad}" y="${pad}" width="${100-sw}" height="${100-sw}" ${attrs}/><line x1="${pad}" y1="${pad}" x2="${100-pad}" y1="${pad}" stroke="${s==='none'?f:s}" stroke-width="2"/><line x1="${pad}" y1="${100-pad}" x2="${100-pad}" y1="${100-pad}" stroke="${s==='none'?f:s}" stroke-width="2"/>`,
        fcDocument:      `<path d="M${pad},${pad} H${100-pad} V${100-pad-10} C75,${100-pad} 50,${100-pad-15} ${pad},${100-pad}" ${attrs}/>`,
        fcMultiDoc:      `<path d="M${pad+8},${pad+5} H${100-pad-8} V${100-pad-10} C75,${100-pad-5} 50,${100-pad-15} ${pad+8},${100-pad-5}" ${attrs}/><path d="M${pad},${pad} H${100-pad} V${100-pad-10} C75,${100-pad} 50,${100-pad-15} ${pad},${100-pad}" ${attrs}/>`,
        fcTerminator:    `<rect x="${pad}" y="${pad}" width="${100-sw}" height="${100-sw}" rx="25" ry="25" ${attrs}/>`,
        fcPreparation:   `<polygon points="25,${pad} ${100-pad-25},${pad} ${100-pad},50 ${100-pad-25},${100-pad} 25,${100-pad} ${pad},50" ${attrs}/>`,
        fcManualInput:   `<polygon points="${pad},${pad+8} 25,${pad} ${100-pad},${pad} ${100-pad},${100-pad} ${pad},${100-pad}" ${attrs}/>`,
        fcManualOp:      `<polygon points="25,${pad} ${100-pad-25},${pad} ${100-pad},${100-pad} ${pad},${100-pad}" ${attrs}/>`,
        fcConnector:     `<circle cx="50" cy="50" r="${35-pad}" ${attrs}/>`,
        fcOffPage:       `<polygon points="50,${pad} ${100-pad},50 50,${100-pad} ${pad},50" ${attrs}/><polygon points="50,${100-pad} ${100-pad},50" fill="${f}" stroke="none"/>`,
        fcCard:          `<path d="M${pad},${pad} H${100-pad} V${100-pad-12} H${pad+12} V${100-pad} H${pad} Z" ${attrs}/>`,
        fcPunchedTape:   `<path d="M${pad},${pad} H${100-pad} V${100-pad} C85,${100-pad} 75,${100-pad-8} 65,${100-pad} H${pad}" ${attrs}/>`,
        fcDelay:         `<path d="M${pad},${pad} H60 V${100-pad} H${pad} A20,20 0 0 0 ${pad},${pad}" ${attrs}/>`,
        fcDisplay:       `<polygon points="30,${pad} 70,${pad} ${100-pad},50 70,${100-pad} 30,${100-pad} ${pad},50" ${attrs}/>`,
        fcSort:          `<polygon points="50,${pad} ${100-pad},35 ${pad},35" ${attrs}/><polygon points="50,65 ${pad},${100-pad} ${100-pad},65" ${attrs}/>`,
        fcMerge:         `<polygon points="${pad},35 ${100-pad},35 50,${100-pad}" ${attrs}/><polygon points="50,${pad} ${pad},65 ${100-pad},65" ${attrs}/>`,
        fcExtract:       `<polygon points="${pad},${pad} ${pad},${100-pad} 50,50" ${attrs}/><polygon points="50,50 ${100-pad},${pad} ${100-pad},${100-pad}" ${attrs}/>`,
        fcStoredData:    `<path d="M${pad},50 C${pad},25 25,${pad} 50,${pad} C75,${pad} ${100-pad},25 ${100-pad},50 C${100-pad},75 75,${100-pad} 50,${100-pad} C25,${100-pad} ${pad},75 ${pad},50" ${attrs}/><line x1="${pad}" y1="50" x2="${100-pad}" y2="50" stroke="${s==='none'?f:s}" stroke-width="2"/>`,
        fcCollate:       `<path d="M${pad},${pad} H${100-pad} V${100-pad} H${pad} Z" ${attrs}/><path d="M${pad+5},${pad+5} H${100-pad-5} V${100-pad-5} H${pad+5} Z" fill="none" ${attrs}/>`,
        fcSumming:       `<circle cx="50" cy="50" r="${35-pad}" ${attrs}/><line x1="50" y1="${pad+15}" x2="50" y2="${100-pad-15}" stroke="${s==='none'?f:s}" stroke-width="2"/><line x1="${pad+15}" y1="50" x2="${100-pad-15}" y2="50" stroke="${s==='none'?f:s}" stroke-width="2"/>`,
        fcOr:            `<circle cx="50" cy="50" r="${35-pad}" ${attrs}/><line x1="${pad+15}" y1="50" x2="${100-pad-15}" y2="50" stroke="${s==='none'?f:s}" stroke-width="2"/>`,

        
        line:            `<line x1="${pad}" y1="50" x2="${100-pad}" y2="50" stroke="${s === 'none' ? f : s}" stroke-width="${Math.max(sw, 3)}" stroke-linecap="round"/>`,
        lineArrow:       `<line x1="${pad}" y1="50" x2="${100-pad-10}" y2="50" stroke="${s === 'none' ? f : s}" stroke-width="${Math.max(sw, 3)}" stroke-linecap="round"/><polyline points="${100-pad-10},40 ${100-pad},50 ${100-pad-10},60" fill="none" stroke="${s === 'none' ? f : s}" stroke-width="${Math.max(sw, 2)}"/>`,
        lineDouble:      `<line x1="${pad}" y1="50" x2="${100-pad-10}" y2="50" stroke="${s === 'none' ? f : s}" stroke-width="${Math.max(sw, 3)}" stroke-linecap="round"/><polyline points="${100-pad-10},40 ${100-pad},50 ${100-pad-10},60" fill="none" stroke="${s === 'none' ? f : s}" stroke-width="${Math.max(sw, 2)}"/><polyline points="${pad+10},40 ${pad},50 ${pad+10},60" fill="none" stroke="${s === 'none' ? f : s}" stroke-width="${Math.max(sw, 2)}"/>`,
        lineElbow:       `<polyline points="${pad},25 50,25 50,${100-pad}" fill="none" stroke="${s === 'none' ? f : s}" stroke-width="${Math.max(sw, 3)}" stroke-linecap="round" stroke-linejoin="round"/>`,
        lineCurve:       `<path d="M${pad},50 C30,10 70,90 ${100-pad},50" fill="none" stroke="${s === 'none' ? f : s}" stroke-width="${Math.max(sw, 3)}" stroke-linecap="round"/>`,

        arc:             `<path d="M50,${pad} A${50-pad},${50-pad} 0 0 1 ${100-pad},50" fill="none" stroke="${s === 'none' ? f : s}" stroke-width="${Math.max(sw, 2)}" stroke-linecap="round"/>`,
    };

    if (shape === 'custom' && safePath) {
        return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="width:100%;height:100%;display:block" xmlns="http://www.w3.org/2000/svg"><path d="${escapeHtml(safePath)}" ${attrs}/></svg>`;
    }

    const inner = typeof shape === 'string' && Object.prototype.hasOwnProperty.call(map, shape) ? map[shape] : map.rect;
    return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="width:100%;height:100%;display:block" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
}


function makeTextEl(x = 100, y = 100, w = 320, h = 80) {
    return {
        id: uid(), type: 'text',
        x, y, w, h, r: 0, z: 1,
        html: '',
        fontFamily: 'DM Sans',
        fontSize: 24,
        bold: false, italic: false, underline: false,
        color: '#1a1a1a',
        textAlign: 'left',
        opacity: 1,
    };
}

function makeShapeEl(shape, x = 200, y = 150, w = 200, h = 140) {
    return {
        id: uid(), type: 'shape',
        x, y, w, h, r: 0, z: 1,
        shape,
        fill: '#f97316',
        stroke: 'none',
        strokeWidth: 2,
        opacity: 1,
    };
}

function makeImageEl(src, x = 100, y = 100, w = 300, h = 200) {
    return { id: uid(), type: 'image', x, y, w, h, r: 0, z: 1, src, opacity: 1, crop: { l: 0, t: 0, r: 0, b: 0 } };
}

const SLIDE_TABLE_PRESETS = [
    { id: 'grid',     name: 'Orange Grid',  headerFill: '#f97316', headerInk: '#ffffff', bandFill: '#fff4ec', border: '#f6c9a8' },
    { id: 'plain',    name: 'Table Grid',   headerFill: '#f2f4f7', headerInk: '#111827', bandFill: '#ffffff', border: '#d0d5dd' },
    { id: 'blue',     name: 'Blue Grid',    headerFill: '#2563eb', headerInk: '#ffffff', bandFill: '#eef4ff', border: '#bfd3f4' },
    { id: 'green',    name: 'Green Grid',   headerFill: '#16a34a', headerInk: '#ffffff', bandFill: '#eafaf0', border: '#b7e5c6' },
    { id: 'violet',   name: 'Violet Grid',  headerFill: '#7c3aed', headerInk: '#ffffff', bandFill: '#f3edff', border: '#d5c4f7' },
    { id: 'slate',    name: 'Slate Grid',   headerFill: '#334155', headerInk: '#ffffff', bandFill: '#f1f5f9', border: '#cbd5e1' },
    { id: 'minimal',  name: 'Minimal',      headerFill: '',       headerInk: '#111827', bandFill: '',       border: '#e5e7eb' },
    { id: 'pink',     name: 'Pink Grid',    headerFill: '#cf6494', headerInk: '#ffffff', bandFill: '#fbe9f2', border: '#f0bfd6' },
    { id: 'lavender', name: 'Lavender Grid', headerFill: '#7c6aae', headerInk: '#ffffff', bandFill: '#efeaf9', border: '#d5caee' },
    { id: 'teal',     name: 'Teal Grid',    headerFill: '#1d7ea7', headerInk: '#ffffff', bandFill: '#e6f3fa', border: '#bcdcf0' }
];

function slideTablePreset(id) {
    for (const p of SLIDE_TABLE_PRESETS) if (p.id === id) return p;
    return SLIDE_TABLE_PRESETS[0];
}

function makeTableCell(html = '') {
    return { html, fill: '', align: '', valign: '' };
}

function makeTableEl(rows = 2, cols = 2, x = null, y = null, w = null, h = null) {
    const r = Math.max(1, Math.min(30, parseInt(rows, 10) || 2));
    const c = Math.max(1, Math.min(12, parseInt(cols, 10) || 2));
    const width = w == null ? Math.max(280, Math.min(720, c * 150)) : w;
    const height = h == null ? Math.max(120, 64 + r * 30) : h;
    return {
        id: uid(), type: 'table',
        x: x == null ? Math.round((960 - width) / 2) : x,
        y: y == null ? Math.round((540 - height) / 2) : y,
        w: width, h: height, r: 0, z: 1, opacity: 1,
        rows: Array.from({ length: r }, () => Array.from({ length: c }, () => makeTableCell(''))),
        headerRow: true,
        bandedRows: true,
        style: 'grid',
        borders: 'all',
        borderColor: '',
        borderWidth: 1,
        fontFamily: 'DM Sans',
        fontSize: 16,
        color: '#1f2937',
        cellPad: 6,
    };
}

function makeSlide() {
    return { id: uid(), background: { type: 'color', value: '#ffffff' }, elements: [], notes: '' };
}

function makePresentation(title = 'Untitled Presentation') {
    return {
        id: 'pres_' + Date.now() + '_' + generateSecureId(9),
        title,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        slides: [makeSlide()],
    };
}


class SlidesApp {
    constructor() {
        
        this.presentations = [];
        // Presentations in Drive Trash: kept out of `presentations` so
        // they never render in lists, but still written back by saveIndex()
        // so the stored index record survives for Drive Trash/restore.
        this._trashedPresentations = [];
        this._welcomeCollabSignature = null;
        this._ecSlidesSharedOpening = false;
        this.pres = null;          
            this.slideIdx = 0;         
        this.selectedId = null;    
        this.editingId = null;     
        this.savedSelection = null; 
        this.clipboard = null;     
        this.history = [];
        this.histIdx = -1;
        this.scale = 1;
        this.drag = null;          
        this.isPresenting = false;
        this.presentIdx = 0;
        this._saveTimer = null;
        this._pendingBgValue = null;
        this._deleteTarget = null; 
        this._thumbScaleCache = {};
        
        this._portalMenu = null;
        this._portalDropdown = null;
        this._portalBtn = null;
        this._activeTab = 'home';
        this._previousTab = null; 
        this._cropMode = false; 
        this._activeTemplateIdx = 0; 
        
        
        
        
        
        
        this._trAnimTimer = null;
        
        
        
        this._morphAnimTimer = null;

        
        this.PRES_INDEX_KEY = 'emeraldcore.storage.suite.slides';
        this.PRES_DATA_KEY  = (id) => `emeraldcore.storage.suite.slides.${id}`;

        this.ready = this.init();
    }

    async init() {
        if (window.EmeraldAuth?.ready) await window.EmeraldAuth.ready();
        const sharedStartup = !!(window.EmeraldCollab && window.EmeraldCollab.hasSharedIntent && window.EmeraldCollab.hasSharedIntent('slides'));
        await this.loadIconLibrary();
        await this.loadIndex();
        this.setupRibbon();
        this.setupRibbonTabs();
        this.setupTransitionsTab();
        this.setupAnimationsTab();
        this.setupImageFormatTab();
        this.setupTableTools();
        this.setupTableToolbar();
        this.setupViewTab();
        this.setupExtraTabs();
        this.setupSidebarToggle();
        this.setupCanvasInteraction();
        this.setupKeyboard();
        this.setupResizeObserver();
        this.setupDropdownMenus();
        this.setupCustomColorPicker();
        this.setupPresenterNotes();
        this._setupConnectionMonitor();
        
        
        
        if (!sharedStartup) this.showWelcomeScreen(true);
        else { try { this.showWelcomeScreen(false); } catch (_) {} }

        
        const viewNormalBtn = document.getElementById('viewNormalBtn');
        if (viewNormalBtn) viewNormalBtn.classList.add('active');

        
        
        const params = new URLSearchParams(location.search);
        const ownedId = sharedStartup ? null : params.get('owned');
        const legacyPresId = sharedStartup ? null : params.get('pres');
        const openId = ownedId || legacyPresId;
        if (openId) {
            let meta = this.presentations.find(p => p.id === openId);
            if (!meta && Array.isArray(this._trashedPresentations)) {
                // Trashed presentations can still be opened by id (e.g.
                // Drive Trash preview): promote the stash entry back to
                // the in-memory active list for this session only. Its
                // Drive trash flag is left untouched.
                const stashIndex = this._trashedPresentations.findIndex(p => p.id === openId);
                if (stashIndex >= 0) {
                    meta = this._trashedPresentations[stashIndex];
                    this._trashedPresentations.splice(stashIndex, 1);
                    this.presentations.push(meta);
                }
            }

            if (meta) { await this.openPresentation(openId, false); return; }
            
            history.replaceState(null, '', location.pathname);
        }
        
        if (this.presentations.length === 0) {
            
        }
    }

    
    async loadIndex() {
        try {
            const storage = window.EmeraldIDBStorage;
            let idx = storage ? await storage.getJSON(this.PRES_INDEX_KEY) : null;
            this.presentations = Array.isArray(idx) ? idx : [];

            
            
            
            
            const seen = new Map();
            for (const meta of this.presentations) {
                if (!meta || typeof meta !== 'object' || !meta.id) continue;
                const prev = seen.get(meta.id);
                if (!prev || (meta.updatedAt || 0) > (prev.updatedAt || 0)) {
                    seen.set(meta.id, meta);
                }
            }
            const beforeLen = this.presentations.length;
            this.presentations = Array.from(seen.values()).sort((a, b) =>
                (b.updatedAt || 0) - (a.updatedAt || 0)
            );
            const trashIds = await this._loadDriveTrashIds('slides:');
            this._trashedPresentations = [];
            if (Object.keys(trashIds).length) {
                const activePresentations = [];
                this.presentations.forEach(p => {
                    if (p && p.id && trashIds[String(p.id)]) this._trashedPresentations.push(p);
                    else activePresentations.push(p);
                });
                this.presentations = activePresentations;
            }
            if (this.presentations.length !== beforeLen) {
                
                console.warn('[Slides] Collapsed duplicate index entries:', beforeLen, '→', this.presentations.length);
                await this.saveIndex();
            }
        } catch (e) {
            this.presentations = [];
            this._trashedPresentations = [];
        }
    }

    async saveIndex() {
        try {
            const storage = window.EmeraldIDBStorage;
            const meta = this.presentations.concat(this._trashedPresentations || []);
            if (storage) await storage.setJSON(this.PRES_INDEX_KEY, meta);
        } catch (e) { console.warn('saveIndex', e); }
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

    slideDataKey(presId, slideKey) {
        return this.PRES_DATA_KEY(presId) + '.slide.' + slideKey;
    }

    async loadPresData(id) {
        try {
            const storage = window.EmeraldIDBStorage;
            if (!storage) return null;
            const shell = await storage.getJSON(this.PRES_DATA_KEY(id));
            if (!shell || typeof shell !== 'object') return null;
            if (Array.isArray(shell.slides)) return shell;
            const slideIds = Array.isArray(shell.slideIds) ? shell.slideIds : [];
            const slides = [];
            for (const slideKey of slideIds) {
                const slide = await storage.getJSON(this.slideDataKey(id, slideKey));
                if (slide && typeof slide === 'object') slides.push(slide);
            }
            if (!this._savedSlideKeys) this._savedSlideKeys = new Map();
            this._savedSlideKeys.set(id, slideIds.slice());
            return Object.assign({}, shell, { slides });
        } catch (e) { return null; }
    }

    async savePresData(pres) {
        try {
            const storage = window.EmeraldIDBStorage;
            if (!storage || !pres || !pres.id) return;
            if (!Array.isArray(pres.slides)) {
                await storage.setJSON(this.PRES_DATA_KEY(pres.id), pres);
                return;
            }
            const slideIds = [];
            const writes = [];
            let dataSizeBytes = 0;
            pres.slides.forEach((slide, index) => {
                const slideKey = slide && slide.id ? String(slide.id) : 'idx' + index;
                slideIds.push(slideKey);
                try { dataSizeBytes += new Blob([JSON.stringify(slide)]).size; } catch (_) {}
                writes.push(storage.setJSON(this.slideDataKey(pres.id, slideKey), slide));
            });
            let previewText = '';
            try {
                const texts = [];
                pres.slides.slice(0, 3).forEach(slide => {
                    ((slide && slide.elements) || []).forEach(el => { if (el && (el.text || el.value)) texts.push(String(el.text || el.value)); });
                });
                previewText = (texts.join(' · ') || (pres.slides.length + ' slides')).slice(0, 260);
            } catch (_) {}
            const shell = Object.assign({}, pres, { slideIds, previewText, dataSizeBytes });
            delete shell.slides;
            writes.push(storage.setJSON(this.PRES_DATA_KEY(pres.id), shell));
            if (!this._savedSlideKeys) this._savedSlideKeys = new Map();
            const previousKeys = this._savedSlideKeys.get(pres.id) || [];
            const currentSet = new Set(slideIds);
            previousKeys.forEach(k => {
                if (!currentSet.has(k)) writes.push(storage.delete(this.slideDataKey(pres.id, k)).catch(() => {}));
            });
            this._savedSlideKeys.set(pres.id, slideIds.slice());
            await Promise.all(writes);
        } catch (e) { console.warn('savePresData', e); }
    }

    async deletePresData(id) {
        try {
            const storage = window.EmeraldIDBStorage;
            if (!storage) return;
            let slideIds = [];
            if (this._savedSlideKeys && this._savedSlideKeys.has(id)) slideIds = this._savedSlideKeys.get(id) || [];
            if (!slideIds.length) {
                try {
                    const shell = await storage.getJSON(this.PRES_DATA_KEY(id));
                    if (shell && Array.isArray(shell.slideIds)) slideIds = shell.slideIds;
                } catch (_) {}
            }
            await Promise.all(slideIds.map(k => storage.delete(this.slideDataKey(id, k)).catch(() => {})));
            if (this._savedSlideKeys) this._savedSlideKeys.delete(id);
            await storage.delete(this.PRES_DATA_KEY(id));
        } catch (e) {}
    }

    scheduleSave() {
        this.showSaveIndicator('saving');
        clearTimeout(this._saveTimer);
        this._saveTimer = setTimeout(() => this.commitSave(), 800);
    }

    async commitSave() {
        if (!this.pres) return;
        this.pres.updatedAt = Date.now();
        
        const meta = this.presentations.find(p => p.id === this.pres.id);
        if (meta) {
            meta.title = this.pres.title;
            meta.updatedAt = this.pres.updatedAt;
            meta.slideCount = this.pres.slides.length;
        }
        await Promise.all([this.saveIndex(), this.savePresData(this.pres)]);
        this.showSaveIndicator('saved');
    }

    showSaveIndicator(state) {
        const el = document.getElementById('saveIndicator');
        if (!el) return;
        if (state === 'saving') {
            el.classList.add('saving');
            el.querySelector('.save-text').textContent = 'Saving…';
        } else {
            el.classList.remove('saving');
            el.querySelector('.save-text').textContent = 'All changes saved';
        }
    }

    
    
    _toastIcon(rawMsg) {
        
        
        const msg = String(rawMsg || '').replace(/^\s*[\u2705\u2714\u2716\u2728\u26a0\ufe0f\u2757\u2753\u2139]+\s*/u, '').trim();
        const m = msg.toLowerCase();

        
        const INK = '#111';

        
        const svg = (paths) =>
            `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

        
        if (m.includes('reconnected')) {
            return { icon: svg('<polyline points="20 6 9 17 4 12"/>'), msg };
        }
        if (m.includes('reconnect')) {
            return { icon: svg('<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>'), msg };
        }

        
        if (m.startsWith('generating') || m.startsWith('importing') || m.includes('this may take')) {
            return { icon: svg('<line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/>'), msg };
        }

        
        if (m.includes('clipboard') || m.includes('copied') || m.includes('element copied')) {
            return { icon: svg('<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'), msg };
        }

        
        if (m.startsWith('pptx exported') || m.startsWith('pdf exported') || m.startsWith('imported ') || m.includes('exported!')) {
            return { icon: svg('<polyline points="20 6 9 17 4 12"/>'), msg };
        }

        
        if (m.includes('failed') || m.includes('error') || m.includes('could not load') || m.includes('could not')) {
            return { icon: svg('<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>'), msg };
        }

        
        if (m.includes('not loaded') || m.includes('library') || m.includes('check your internet') || m.includes('unavailable')) {
            return { icon: svg('<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>'), msg };
        }

        
        if (m.includes('must have') || m.includes('must be') || m.includes('select an element') || m.includes('select a') || m.includes('no slides found') || m.includes('no transition')) {
            return { icon: svg('<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>'), msg };
        }

        
        if (m.includes('deleted') || m.includes('removed')) {
            return { icon: svg('<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>'), msg };
        }

        
        if (m.includes('transition')) {
            return { icon: svg('<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>'), msg };
        }

        
        if (m.includes('animation') || m.includes('animate')) {
            return { icon: svg('<path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6l2.1 2.1M5.6 18.4l2.1-2.1m8.6-8.6l2.1-2.1"/><circle cx="12" cy="12" r="3"/>'), msg };
        }

        
        if (m.includes('normal view')) {
            return { icon: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/>'), msg };
        }
        if (m.includes('slide sorter') || m.includes('sorter view')) {
            return { icon: svg('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>'), msg };
        }

        
        if (m.includes('notes panel opened') || m.includes('notes panel open')) {
            return { icon: svg('<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>'), msg };
        }
        if (m.includes('notes panel closed') || m.includes('notes panel close')) {
            return { icon: svg('<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/><line x1="3" y1="3" x2="21" y2="21"/>'), msg };
        }

        
        return { icon: svg('<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>'), msg };
    }

    showToast(msg, duration = 3000) {
        const toast = document.getElementById('custom-toast');
        if (!toast) return;
        const { icon, msg: cleanMsg } = this._toastIcon(msg);
        const outer = document.createElement('span');
        outer.style.cssText = 'display:flex;align-items:center;gap:10px;';
        const iconSpan = document.createElement('span');
        iconSpan.style.cssText = 'display:inline-flex;flex-shrink:0;';
        iconSpan.innerHTML = icon;
        const msgSpan = document.createElement('span');
        msgSpan.textContent = cleanMsg;
        outer.appendChild(iconSpan);
        outer.appendChild(msgSpan);
        toast.replaceChildren(outer);
        toast.classList.add('show');
        clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => toast.classList.remove('show'), duration);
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
                    <button class="link-modal-btn link-modal-btn-create" id="disconnectReloadBtn">Reload</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);
        requestAnimationFrame(() => overlay.classList.add('show'));
        this._disconnectModalEl = overlay;
        const reloadBtn = overlay.querySelector('#disconnectReloadBtn');
        reloadBtn.addEventListener('click', () => window.location.reload());
    }
    _hideDisconnectModal() {
        if (this._disconnectModalEl) {
            this._disconnectModalEl.remove();
            this._disconnectModalEl = null;
        }
    }

    
    async newPresentation() {
        
        
        
        
        
        const nextTitle = this._nextUntitledTitle();

        const pres = makePresentation(nextTitle);
        this.presentations.unshift({
            id: pres.id,
            title: pres.title,
            updatedAt: pres.updatedAt,
            slideCount: 1
        });
        await this.saveIndex();
        await this.savePresData(pres);
        await this.openPresentation(pres.id, false);
        try { window.EmeraldHistory.action(`Created presentation \u201C${pres.title}\u201D`); } catch (_) {}
    }

    
    
    
    
    _nextUntitledTitle() {
        const base = 'Untitled Presentation';
        let maxN = 0;
        for (const meta of this.presentations) {
            if (!meta || !meta.title) continue;
            if (meta.title === base) { maxN = Math.max(maxN, 1); continue; }
            const m = /^Untitled Presentation\s+(\d+)$/.exec(meta.title);
            if (m) { maxN = Math.max(maxN, parseInt(m[1], 10)); }
        }
        return maxN === 0 ? base : `${base} ${maxN + 1}`;
    }

    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    async _suspendSharing() {
        const c = this._ecCollab;
        if (!c || !c.isShared || !c.isShared() || !c.suspend) return false;
        try {
            clearTimeout(this._saveTimer);
            this._saveTimer = null;
            await this.commitSave();
        } catch (_) {}
        try { return await c.suspend(); } catch (_) { return false; }
    }

    closePresentation() {
        if (this._ecCollab && this._ecCollab.isShared && this._ecCollab.isShared()) {
            return this._suspendSharing().then(() => this._closePresentationNow());
        }
        return this._closePresentationNow();
    }

    _closePresentationNow() {
        this.pres = null;
        this.selectedId = null;
        this.editingId = null;
        this.slideIdx = 0;
        this.history = [];
        this.histIdx = -1;
        const titleInput = document.getElementById('presentationTitle');
        if (titleInput) titleInput.value = '';
        const slidesList = document.getElementById('slidesList');
        if (slidesList) slidesList.innerHTML = '';
        const slideCanvas = document.getElementById('slideCanvas');
        if (slideCanvas) slideCanvas.innerHTML = '';
        
        history.replaceState(null, '', location.pathname);
        
        
        
        
        document.body.classList.add('no-active-note');
        this.showWelcomeScreen(true);
    }

    async openPresentation(id, logOpen) {
        if (this._ecCollab && this._ecCollab.isShared && this._ecCollab.isShared()) {
            await this._suspendSharing();
        }
        const data = await this.loadPresData(id);
        if (!data) { this.showToast('Could not load presentation.'); return; }
        this.pres = data;
        if (!this.pres.slides || this.pres.slides.length === 0) {
            this.pres.slides = [makeSlide()];
        }
        this.slideIdx = 0;
        this.selectedId = null;
        this.editingId = null;
        this.history = [];
        this.histIdx = -1;

        document.body.classList.remove('no-active-note');
        document.getElementById('presentationTitle').value = this.pres.title;

        this.renderSlideList();
        this.renderCanvas();
        this.updateRibbonState();
        this.updateStatusBar();
        this._loadPresenterNotes();
        
        
        this._restoreDrawing();
        
        
        this._syncTransitionTimingUI?.();
        
        
        this._syncAnimationTimingUI?.();
        this.renderAnimationPane();
        this.showWelcomeScreen(false);
        if (this._ecCollab && this._ecCollab.resumeFor) {
            try { await this._ecCollab.resumeFor(id); } catch (_) {}
        } else if (this._ecCollab && this._ecCollab.isSuspendedFor && this._ecCollab.isSuspendedFor(id) && this._ecCollab.resume) {
            try { await this._ecCollab.resume(); } catch (_) {}
        }
        
        
        
        this._switchTab('home');

        const editorArea = document.getElementById('editorArea');
        if (editorArea) {
            editorArea.classList.remove('appearing');
            void editorArea.offsetWidth;
            editorArea.classList.add('appearing');
            setTimeout(() => editorArea.classList.remove('appearing'), 600);
        }
        
        const ribbon = document.getElementById('mainRibbon');
        if (ribbon) { ribbon.classList.add('entering'); setTimeout(() => ribbon.classList.remove('entering'), 600); }
        const ribbonTabs = document.getElementById('mainRibbonTabs');
        if (ribbonTabs) { ribbonTabs.classList.add('entering'); setTimeout(() => ribbonTabs.classList.remove('entering'), 600); }

        
        if (!(window.EmeraldCollab && window.EmeraldCollab.hasSharedIntent && window.EmeraldCollab.hasSharedIntent('slides'))) {
            const url = new URL(location.href);
            url.searchParams.set('owned', this.pres.id);
            history.replaceState(null, '', url);
        }
        if (logOpen !== false) {
            try { window.EmeraldHistory.action(`Opened presentation \u201C${this.pres.title || 'Untitled Presentation'}\u201D`); } catch (_) {}
        }
    }

    








    updateOwnedLinkBar() {
        if (window.EmeraldCollab && window.EmeraldCollab.hasSharedIntent && window.EmeraldCollab.hasSharedIntent('slides')) return;
        if (this.pres) {
            const ownedUrl = `${window.location.origin}${window.location.pathname}?owned=${encodeURIComponent(this.pres.id)}`;
            window.history.replaceState({}, document.title, ownedUrl);
        } else if (window.location.search) {
            window.history.replaceState({}, document.title, window.location.pathname);
        }
    }

    _ecCollabClient() {
        try {
            return this._ecCollab
                || (window.EmeraldCollab && window.EmeraldCollab.getActive && window.EmeraldCollab.getActive('slides'))
                || null;
        } catch (_) { return null; }
    }
    _isSharedGuest() {
        const c = this._ecCollabClient();
        if (!c || !c.isShared || !c.isShared()) return false;
        try {
            const info = c.getRoomInfo ? c.getRoomInfo() : {};
            return !info.isOwner;
        } catch (_) { return true; }
    }
    _canEditShared() {
        const c = this._ecCollabClient();
        if (!c || !c.isShared || !c.isShared()) return true;
        try { return !c.canEdit || c.canEdit(); } catch (_) { return false; }
    }
    async deletePresentation(id) {
        if (this._isSharedGuest()) {
            this.showToast('Only the owner can delete this presentation.');
            return;
        }
        const sc = this._ecCollabClient();
        let endCollabForDelete = null;
        if (sc && sc.endForDelete && ((sc.isShared && sc.isShared()) || (sc.isSuspendedFor && sc.isSuspendedFor(id)))) {
            try { endCollabForDelete = sc.endForDelete(id); } catch (_) {}
        }
        // Flush pending edits so the trashed copy has the latest content.
        if (this.pres && this.pres.id === id) { try { await this.commitSave(); } catch (_) {} }
        const deleted = this.presentations.find(p => p.id === id);
        this.presentations = this.presentations.filter(p => p.id !== id);
        if (deleted) {
            if (!Array.isArray(this._trashedPresentations)) this._trashedPresentations = [];
            this._trashedPresentations.push(deleted);
        }
        const trashedOk = await this._moveToDriveTrash('slides:', id);
        if (!trashedOk && deleted) {
            // No sync storage to hold the trash state: fall back to the old
            // permanent delete rather than leaving a zombie active pres.
            this._trashedPresentations = (this._trashedPresentations || []).filter(p => p.id !== id);
            await this.deletePresData(id);
        }
        await this.saveIndex();
        if (this.pres && this.pres.id === id) {
            this.pres = null;
            this.selectedId = null;
            document.body.classList.add('no-active-note');
            document.getElementById('presentationTitle').value = '';
            document.getElementById('slidesList').innerHTML = '';
            document.getElementById('slideCanvas').innerHTML = '';
            history.replaceState(null, '', location.pathname);
            this.showWelcomeScreen(true);
        } else {
            // A stale ?owned= / ?shared= for the deleted id must not promote
            // the trashed presentation back on reload.
            try {
                const u = new URL(location.href);
                const staleOwned = u.searchParams.get('owned') === String(id) || u.searchParams.get('pres') === String(id);
                const staleShared = u.searchParams.has('shared') && !(sc && sc.isShared && sc.isShared());
                if (staleOwned || staleShared) {
                    if (staleOwned) { u.searchParams.delete('owned'); u.searchParams.delete('pres'); }
                    if (staleShared) u.searchParams.delete('shared');
                    history.replaceState(null, '', u.pathname + (u.search ? u.search : '') + u.hash);
                }
            } catch (_) {}
        }
        this.renderWelcomeCards();
        if (endCollabForDelete) { try { await endCollabForDelete; } catch (_) {} }
        this.showToast(trashedOk ? 'Presentation moved to Drive Trash.' : 'Presentation deleted.');
        try { window.EmeraldHistory.action(`Deleted presentation \u201C${(deleted && deleted.title) || 'Untitled Presentation'}\u201D`); } catch (_) {}
    }

    
    addSlide(afterIdx = null) {
        if (!this.pres) return;
        this.pushHistory();
        const slide = makeSlide();
        const insertAt = afterIdx !== null ? afterIdx + 1 : this.pres.slides.length;
        this.pres.slides.splice(insertAt, 0, slide);
        this.slideIdx = insertAt;
        this.selectedId = null;
        this.renderSlideList();
        this.renderCanvas();
        this.updateStatusBar();
        
        
        
        this._refreshTransitionHighlight?.();
        this._syncTransitionTimingUI?.();
        this._syncAnimationTimingUI?.();
        this.renderAnimationPane();
        this.scheduleSave();
    }

    duplicateSlide(idx = null) {
        if (!this.pres) return;
        this.pushHistory();
        const src = this.pres.slides[idx !== null ? idx : this.slideIdx];
        if (!src) return;
        const copy = JSON.parse(JSON.stringify(src));
        copy.id = uid();
        copy.elements = copy.elements.map(el => ({ ...el, id: uid() }));
        const insertAt = (idx !== null ? idx : this.slideIdx) + 1;
        this.pres.slides.splice(insertAt, 0, copy);
        this.slideIdx = insertAt;
        this.selectedId = null;
        this.renderSlideList();
        this.renderCanvas();
        this.updateStatusBar();
        
        
        this._refreshTransitionHighlight?.();
        this._syncTransitionTimingUI?.();
        this._syncAnimationTimingUI?.();
        this.renderAnimationPane();
        this.scheduleSave();
    }

    deleteSlide(idx = null) {
        if (!this.pres || this.pres.slides.length <= 1) {
            this.showToast('A presentation must have at least one slide.'); return;
        }
        this.pushHistory();
        const target = idx !== null ? idx : this.slideIdx;
        this.pres.slides.splice(target, 1);
        this.slideIdx = clamp(target, 0, this.pres.slides.length - 1);
        this.selectedId = null;
        this.renderSlideList();
        this.renderCanvas();
        this.updateStatusBar();
        
        
        
        this._refreshTransitionHighlight?.();
        this._syncTransitionTimingUI?.();
        this._syncAnimationTimingUI?.();
        this.renderAnimationPane();
        this.scheduleSave();
        
        this.showToast('Slide deleted.');
    }

    selectSlide(idx) {
        if (!this.pres || idx === this.slideIdx) return;
        
        this._savePresenterNotes();
        
        
        if (this._isDrawMode) this._persistDrawing();
        this.deselectElement();
        this.exitTextEditing();
        this.slideIdx = clamp(idx, 0, this.pres.slides.length - 1);
        this.renderCanvas();
        this.updateRibbonState();
        this.updateStatusBar();
        this._loadPresenterNotes();
        
        
        
        this._restoreDrawing();
        
        document.querySelectorAll('.slide-thumb-item').forEach((el, i) => {
            el.classList.toggle('active', i === this.slideIdx);
        });
        
        
        this._refreshTransitionHighlight?.();
        
        
        
        this._syncTransitionTimingUI?.();
        
        
        this._syncAnimationTimingUI?.();
        
        this.renderAnimationPane();
        
        const thumb = document.querySelectorAll('.slide-thumb-item')[this.slideIdx];
        if (thumb) thumb.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    _savePresenterNotes() {
        const ta = document.getElementById('presenterNotesInput');
        if (!ta || !this.currentSlide) return;
        this.currentSlide.notes = ta.value || '';
    }

    _loadPresenterNotes() {
        const ta = document.getElementById('presenterNotesInput');
        if (!ta || !this.currentSlide) return;
        ta.value = this.currentSlide.notes || '';
    }

    setupPresenterNotes() {
        const ta = document.getElementById('presenterNotesInput');
        if (!ta) return;
        ta.addEventListener('input', () => {
            if (this.currentSlide) {
                this.currentSlide.notes = ta.value;
                this.scheduleSave();
            }
        });
    }

    get currentSlide() {
        return this.pres ? this.pres.slides[this.slideIdx] : null;
    }

    
    addElement(el) {
        if (!this.currentSlide) return;
        this.pushHistory();
        
        const maxZ = this.currentSlide.elements.reduce((m, e) => Math.max(m, e.z || 1), 0);
        el.z = maxZ + 1;
        this.currentSlide.elements.push(el);
        this.renderCanvas();
        this.selectElement(el.id);
        this.scheduleSave();
        return el;
    }

    
    _removeSelectionFromDOM(id) {
        if (!id) return;
        const domEl = document.getElementById(`el-${id}`);
        if (!domEl) return;
        domEl.classList.remove('selected');
        const handles = domEl.querySelector('.el-handles');
        if (handles) handles.remove();
    }

    
    _addSelectionToDOM(id) {
        if (!id) return;
        const el = this.getElement(id);
        const domEl = document.getElementById(`el-${id}`);
        if (!el || !domEl) return;
        domEl.classList.add('selected');
        this.appendHandles(domEl, el);
    }

    selectElement(id) {
        if (this.editingId && this.editingId !== id) this.exitTextEditing();
        
        if (this.selectedId === id) {
            this.updateRibbonState();
            this.updateStatusBar();
            return;
        }
        
        
        
        
        
        const prevId = this.selectedId;
        this.selectedId = id;
        this._removeSelectionFromDOM(prevId);
        this._addSelectionToDOM(id);
        this.updateRibbonState();
        this.updateStatusBar();
    }

    deselectElement() {
        if (this.editingId) this.exitTextEditing();
        const prevId = this.selectedId;
        this.selectedId = null;
        this._removeSelectionFromDOM(prevId);
        this.updateRibbonState();
        this.updateStatusBar();
    }

    deleteElement(id = null) {
        if (!this.currentSlide) return;
        const target = id || this.selectedId;
        if (!target) return;
        this.pushHistory();
        this.currentSlide.elements = this.currentSlide.elements.filter(e => e.id !== target);
        if (this.selectedId === target) this.selectedId = null;
        if (this.editingId === target) this.editingId = null;
        this.renderCanvas();
        this.updateRibbonState();
        this.updateStatusBar();
        this.scheduleSave();
    }

    duplicateElement(id = null) {
        const target = id || this.selectedId;
        if (!target || !this.currentSlide) return;
        const src = this.currentSlide.elements.find(e => e.id === target);
        if (!src) return;
        this.pushHistory();
        const copy = JSON.parse(JSON.stringify(src));
        copy.id = uid();
        copy.x += 24; copy.y += 24;
        const maxZ = this.currentSlide.elements.reduce((m, e) => Math.max(m, e.z || 1), 0);
        copy.z = maxZ + 1;
        this.currentSlide.elements.push(copy);
        this.renderCanvas();
        this.selectElement(copy.id);
        this.scheduleSave();
    }

    getElement(id) {
        return this.currentSlide?.elements.find(e => e.id === id) || null;
    }

    updateElement(id, changes, noHistory = false) {
        const el = this.getElement(id);
        if (!el) return;
        if (!noHistory) this.pushHistory();
        Object.assign(el, changes);
        this.renderElementDOM(id);
        this.scheduleSave();
    }

    

    
    _setImageFx(id, changes, noHistory = false) {
        const el = this.getElement(id);
        if (!el) return;
        el.fx = Object.assign({}, el.fx || {}, changes);
        this.updateElement(id, { fx: el.fx }, noHistory);
    }

    
    
    _imageFilterCSS(el) {
        const fx = el.fx || {};
        const parts = [];
        if (fx.grayscale) parts.push(`grayscale(${fx.grayscale})`);
        if (fx.sepia) parts.push(`sepia(${fx.sepia})`);
        if (fx.invert) parts.push(`invert(${fx.invert})`);
        if (fx.blur) parts.push(`blur(${fx.blur}px)`);
        if (fx.brightness != null && fx.brightness !== 100) parts.push(`brightness(${(fx.brightness / 100).toFixed(2)})`);
        if (fx.contrast != null && fx.contrast !== 100) parts.push(`contrast(${(fx.contrast / 100).toFixed(2)})`);
        if (fx.saturate != null && fx.saturate !== 100) parts.push(`saturate(${(fx.saturate / 100).toFixed(2)})`);
        if (fx.hue) parts.push(`hue-rotate(${fx.hue}deg)`);
        return parts.join(' ');
    }

    
    _imageFilterLabel(el) {
        const fx = el.fx || {};
        if (fx.grayscale) return 'Grayscale';
        if (fx.sepia) return 'Sepia';
        if (fx.invert) return 'Invert';
        if (fx.blur) return 'Blur';
        return 'Original';
    }

    
    _imageFilterPreset(name) {
        const presets = {
            none:       { grayscale: 0, sepia: 0, invert: 0, blur: 0 },
            grayscale:  { grayscale: 1, sepia: 0, invert: 0, blur: 0 },
            sepia:      { grayscale: 0, sepia: 1, invert: 0, blur: 0 },
            invert:     { grayscale: 0, sepia: 0, invert: 1, blur: 0 },
            blur:       { grayscale: 0, sepia: 0, invert: 0, blur: 3 },
        };
        return presets[name] || presets.none;
    }

    
    
    _ribbonRestoreTab() {
        const t = this._previousTab;
        return t && t !== 'shape-format' && t !== 'image-format' && t !== 'table-design' ? t : 'home';
    }

    
    _syncImageFormatControls(el) {
        if (!el) return;
        const fx = el.fx || {};
        const setInput = (id, val) => {
            const input = document.getElementById(id);
            if (input) input.value = val;
        };
        setInput('imgBrightness', fx.brightness ?? 100);
        setInput('imgContrast', fx.contrast ?? 100);
        setInput('imgSaturation', fx.saturate ?? 100);
        setInput('imgHue', fx.hue ?? 0);
        const label = document.getElementById('imageFilterLabel');
        if (label) label.textContent = this._imageFilterLabel(el);
        const bs = document.getElementById('imageBorderSwatch');
        if (bs) {
            if (el.borderWidth && el.borderColor && el.borderColor !== 'none') {
                bs.style.background = el.borderColor;
                bs.style.border = '2px solid ' + el.borderColor;
            } else {
                bs.style.background = 'transparent';
                bs.style.border = '2px dashed #999';
            }
        }
        const bwL = document.getElementById('imageBorderWidthLabel');
        if (bwL) bwL.textContent = el.borderWidth ? el.borderWidth + ' pt' : 'None';
        const op = document.getElementById('imageOpacity');
        if (op) op.value = Math.round((el.opacity != null ? el.opacity : 1) * 100);
    }

    bringToFront() {
        if (!this.selectedId || !this.currentSlide) return;
        const maxZ = this.currentSlide.elements.reduce((m, e) => Math.max(m, e.z || 1), 0);
        this.updateElement(this.selectedId, { z: maxZ + 1 });
        this.reZIndex();
    }

    sendToBack() {
        if (!this.selectedId || !this.currentSlide) return;
        const minZ = this.currentSlide.elements.reduce((m, e) => Math.min(m, e.z || 1), 999);
        this.updateElement(this.selectedId, { z: Math.max(0, minZ - 1) });
        this.reZIndex();
    }

    reZIndex() {
        
        if (!this.currentSlide) return;
        const sorted = [...this.currentSlide.elements].sort((a, b) => (a.z || 1) - (b.z || 1));
        sorted.forEach((el, i) => { el.z = i + 1; });
        this.renderCanvas();
    }

    
    enterTextEditing(id) {
        const el = this.getElement(id);
        if (!el || el.type !== 'text') return;
        this.editingId = id;
        const domEl = document.getElementById(`el-${id}`);
        if (!domEl) return;
        domEl.classList.add('editing');
        domEl.classList.remove('selected');
        const content = domEl.querySelector('.text-content');
        if (content) {
            content.contentEditable = 'true';
            content.focus();
            
            const range = document.createRange();
            range.selectNodeContents(content);
            range.collapse(false);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
        }
        this.updateRibbonState();
    }

    exitTextEditing() {
        if (!this.editingId) return;
        const domEl = document.getElementById(`el-${this.editingId}`);
        if (domEl) {
            domEl.classList.remove('editing');
            const content = domEl.querySelector('.text-content');
            if (content) {
                content.contentEditable = 'false';
                
                const el = this.getElement(this.editingId);
                if (el) {
                    
                    this._cleanupEmptyLists(content, el);
                    el.html = content.innerHTML;
                    this.scheduleSave();
                }
            }
            const table = domEl.querySelector('.slide-table');
            if (table) {
                const el = this.getElement(this.editingId);
                table.querySelectorAll('td, th').forEach((cell) => {
                    cell.contentEditable = 'false';
                    if (el && el.type === 'table' && cell.dataset.r != null && el.rows) {
                        const ri = parseInt(cell.dataset.r, 10);
                        const ci = parseInt(cell.dataset.c, 10);
                        if (el.rows[ri] && el.rows[ri][ci]) el.rows[ri][ci].html = cell.innerHTML;
                    }
                });
                this.scheduleSave();
            }
        }
        this.editingId = null;
        this.savedSelection = null;
        if (this.selectedId) {
            const domEl2 = document.getElementById(`el-${this.selectedId}`);
            if (domEl2) domEl2.classList.add('selected');
        }
        this.updateRibbonState();
        this.updateThumbnail(this.slideIdx);
    }

    
    saveSelection() {
        const selection = window.getSelection();
        if (selection.rangeCount > 0) {
            this.savedSelection = selection.getRangeAt(0).cloneRange();
        }
    }

    
    restoreSelection(contentEl) {
        if (!contentEl) return;
        if (this.savedSelection) {
            
            const sc = this.savedSelection.startContainer;
            const ec = this.savedSelection.endContainer;
            if (sc && ec && contentEl.contains(sc) && contentEl.contains(ec)) {
                contentEl.focus();
                const selection = window.getSelection();
                selection.removeAllRanges();
                try {
                    selection.addRange(this.savedSelection.cloneRange());
                    return;
                } catch (e) {
                    
                }
            }
        }
        
        contentEl.focus();
        try {
            const range = document.createRange();
            range.selectNodeContents(contentEl);
            range.collapse(false);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
        } catch (e) {
            
        }
    }

    
    
    _cleanupEmptyLists(contentEl, el) {
        if (!contentEl || !el) return;
        
        let changed = false;
        contentEl.querySelectorAll('ul, ol').forEach(list => {
            const lis = list.querySelectorAll('li');
            const hasText = Array.from(lis).some(li => li.textContent.trim() !== '');
            if (lis.length === 0 || !hasText) {
                // Empty lists are not worth persisting: unwrap the items into
                // plain blocks so exiting an empty text box leaves clean HTML.
                const wrapper = document.createElement('div');
                wrapper.innerHTML = list.innerHTML;
                wrapper.querySelectorAll('li').forEach(li => {
                    const div = document.createElement('div');
                    div.innerHTML = li.innerHTML || '<br>';
                    li.replaceWith(div);
                });
                while (wrapper.firstChild) {
                    list.parentNode.insertBefore(wrapper.firstChild, list);
                }
                list.remove();
                changed = true;
            }
        });
        
        const hasUl = !!contentEl.querySelector('ul');
        const hasOl = !!contentEl.querySelector('ol');
        if (hasOl) el.listType = 'ol';
        else if (hasUl) el.listType = 'ul';
        else el.listType = '';
        return changed;
    }

    
    _hasRealList(contentEl, type) {
        if (!contentEl) return false;
        const lists = contentEl.querySelectorAll(type);
        if (lists.length === 0) return false;
        
        return Array.from(lists).some(list => {
            const lis = list.querySelectorAll('li');
            return Array.from(lis).some(li => li.textContent.trim() !== '');
        });
    }

    _getListStylesForTag(tagName) {
        return String(tagName).toUpperCase() === 'UL'
            ? ['disc', 'circle', 'square']
            : ['decimal', 'lower-roman', 'upper-roman', 'lower-alpha', 'upper-alpha'];
    }

    _getListDepth(list, scope) {
        let depth = 0;
        let parent = list ? list.parentElement : null;
        while (parent && parent !== scope) {
            if (parent.tagName === 'UL' || parent.tagName === 'OL') depth++;
            parent = parent.parentElement;
        }
        return depth;
    }

    _getDeepestList(lists, scope) {
        if (!lists || !lists.length) return null;
        return lists.reduce((deepest, list) => (
            this._getListDepth(list, scope) > this._getListDepth(deepest, scope) ? list : deepest
        ), lists[0]);
    }

    _getRootList(list, scope) {
        let root = list;
        let parent = root ? root.parentElement : null;
        while (parent && parent !== scope) {
            if (parent.tagName === 'UL' || parent.tagName === 'OL') root = parent;
            parent = parent.parentElement;
        }
        return root;
    }

    _getListStyleValue(list, styles) {
        if (!list) return '';
        let value = (list.style && list.style.listStyleType ? list.style.listStyleType : '').trim().toLowerCase();
        if (!value && list.isConnected) {
            try { value = (window.getComputedStyle(list).listStyleType || '').trim().toLowerCase(); } catch (_) {}
        }
        const aliases = { 'lower-latin': 'lower-alpha', 'upper-latin': 'upper-alpha' };
        value = aliases[value] || value;
        if (!value) {
            value = String(list.tagName || '').toUpperCase() === 'UL' ? 'disc' : 'decimal';
        }
        return styles.includes(value) ? value : '';
    }

    _applyListStylesByDepth(rootList, styles, scope) {
        if (!rootList || !styles || !styles.length) return;
        const rootDepth = this._getListDepth(rootList, scope);
        const lists = [rootList, ...rootList.querySelectorAll('ul, ol')];
        lists.forEach(list => {
            const depth = Math.max(0, this._getListDepth(list, scope) - rootDepth);
            list.style.listStyleType = styles[depth % styles.length];
        });
    }

    _getSelectedLists(contentEl, tagName) {
        if (!contentEl) return [];
        const selection = window.getSelection();
        if (!selection || selection.rangeCount === 0) return [];
        const range = selection.getRangeAt(0);
        if (!contentEl.contains(range.commonAncestorContainer)) return [];
        const tag = String(tagName).toLowerCase();
        const lists = Array.from(contentEl.querySelectorAll(tag)).filter(list => {
            try { return range.intersectsNode(list); } catch (_) { return false; }
        });
        if (!lists.length) {
            let node = range.startContainer;
            if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
            let list = node && node.closest ? node.closest(tag) : null;
            // Chrome can leave the caret at the content root after execCommand
            // creates a list inside an empty text box.
            if (!list && node === contentEl) {
                const all = Array.from(contentEl.querySelectorAll(tag));
                if (all.length) list = this._getDeepestList(all, contentEl);
            }
            if (list && contentEl.contains(list)) lists.push(list);
        }
        return lists;
    }

    _syncListType(contentEl, el) {
        if (!contentEl || !el) return;
        const hasUl = !!contentEl.querySelector('ul');
        const hasOl = !!contentEl.querySelector('ol');
        el.listType = hasOl ? 'ol' : hasUl ? 'ul' : '';
    }

    _stripListMarkup(html) {
        return String(html || '')
            .replace(/<\/?(?:ul|ol)\b[^>]*>/gi, '')
            .replace(/<li\b[^>]*>/gi, '<div>')
            .replace(/<\/li>/gi, '</div>');
    }

    _buildListHtml(html, tag) {
        const stripped = this._stripListMarkup(html);
        const parts = stripped.split(/<\/div>|<br\s*\/?>/i).filter(part => part.trim());
        if (!parts.length) return `<${tag}><li>&nbsp;</li></${tag}>`;
        const items = parts.map(part => {
            const text = part.replace(/<div>/gi, '').trim();
            return `<li>${text || '&nbsp;'}</li>`;
        }).join('');
        return `<${tag}>${items}</${tag}>`;
    }

    // Match Docs/Notes: each click cycles the list style, then turns the list off.
    cycleList(kind) {
        if (!this.selectedId && !this.editingId) return;
        const targetId = this.editingId || this.selectedId;
        const el = this.getElement(targetId);
        if (!el || el.type !== 'text') return;
        const tag = kind === 'ul' ? 'ul' : 'ol';
        const styles = this._getListStylesForTag(tag);
        const domEl = document.getElementById(`el-${targetId}`);
        const content = domEl?.querySelector('.text-content');
        if (!content) return;

        if (this.editingId === targetId) {
            this._cycleListInContent(content, el, tag, styles);
        } else {
            this._cycleListInElement(el, tag, styles);
        }
        this.scheduleSave();
        this.updateThumbnail(this.slideIdx);
        this.updateRibbonState();
    }

    _cycleListInContent(content, el, tag, styles) {
        if (!content.contains(document.activeElement)) this.restoreSelection(content);
        const isBullet = tag === 'ul';
        const command = isBullet ? 'insertUnorderedList' : 'insertOrderedList';
        let lists = this._getSelectedLists(content, tag);

        if (!lists.length) {
            this._cleanupEmptyLists(content, el);
            const otherLists = this._getSelectedLists(content, isBullet ? 'ol' : 'ul');
            if (otherLists.length) {
                document.execCommand(isBullet ? 'insertOrderedList' : 'insertUnorderedList', false, null);
            }
            document.execCommand(command, false, null);
            lists = this._getSelectedLists(content, tag);
            if (lists.length) {
                const root = this._getRootList(this._getDeepestList(lists, content), content);
                this._applyListStylesByDepth(root, styles, content);
            }
            this._syncListType(content, el);
        } else {
            const target = this._getDeepestList(lists, content);
            const currentIndex = styles.indexOf(this._getListStyleValue(target, styles));
            if (currentIndex === styles.length - 1) {
                document.execCommand(command, false, null);
                this._cleanupEmptyLists(content, el);
            } else if (target) {
                target.style.listStyleType = styles[currentIndex + 1] || styles[0];
            }
            this._syncListType(content, el);
        }
        el.html = content.innerHTML;
    }

    _cycleListInElement(el, tag, styles) {
        const temp = document.createElement('div');
        temp.innerHTML = sanitizeUserHtml(el.html) || '';
        const lists = Array.from(temp.querySelectorAll(tag));

        if (!lists.length) {
            const built = document.createElement('div');
            built.innerHTML = sanitizeUserHtml(this._buildListHtml(el.html || '', tag)) || '';
            const root = built.firstElementChild;
            if (root) this._applyListStylesByDepth(root, styles, built);
            this.updateElement(el.id, { listType: tag, html: built.innerHTML });
            return;
        }

        const target = this._getDeepestList(lists, temp);
        const currentIndex = styles.indexOf(this._getListStyleValue(target, styles));
        if (currentIndex === styles.length - 1) {
            this.updateElement(el.id, { listType: '', html: this._stripListMarkup(el.html || '') });
            return;
        }
        if (target) {
            target.style.listStyleType = styles[currentIndex + 1] || styles[0];
            this.updateElement(el.id, { listType: tag, html: temp.innerHTML });
        }
    }

    updateListRollStates() {
        const configs = [
            { command: 'insertUnorderedList', tag: 'ul', title: 'Bullet List', labels: ['●', '○', '■'] },
            { command: 'insertOrderedList', tag: 'ol', title: 'Numbered List', labels: ['1.', 'i.', 'I.', 'a.', 'A.'] },
        ];
        const el = this.selectedId ? this.getElement(this.selectedId) : null;
        const content = el && el.type === 'text'
            ? document.getElementById(`el-${el.id}`)?.querySelector('.text-content')
            : null;

        configs.forEach(config => {
            const btn = document.querySelector(`[data-command="${config.command}"]`);
            if (!btn) return;
            const styles = this._getListStylesForTag(config.tag);
            let target = null;
            if (content) {
                if (this.editingId === el.id) {
                    target = this._getDeepestList(
                        this._getSelectedLists(content, config.tag),
                        content
                    );
                } else {
                    const lists = Array.from(content.querySelectorAll(config.tag));
                    target = this._getDeepestList(lists, content);
                }
            }
            let stage = 0;
            if (target) {
                const index = styles.indexOf(this._getListStyleValue(target, styles));
                stage = index >= 0 ? index + 1 : 1;
            }
            if (stage > 0) {
                btn.classList.add('active');
                btn.setAttribute('data-roll-stage', String(stage));
                btn.style.setProperty('--roll-fill', `${stage / styles.length * 100}%`);
            } else {
                btn.classList.remove('active');
                btn.removeAttribute('data-roll-stage');
                btn.style.removeProperty('--roll-fill');
            }
            btn.setAttribute('aria-pressed', stage > 0 ? 'true' : 'false');
            btn.title = stage > 0 ? `${config.title} (${config.labels[stage - 1]})` : config.title;
        });
    }

    

    _fmtTime(sec) {
        if (!sec || !isFinite(sec)) return '0:00';
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        return `${m}:${s.toString().padStart(2, '0')}`;
    }

    _wireVideoPlayer(player, vid, ui) {
        const { bigPlay, playBtn, timeEl, progWrap, progBar, bufferBar, volBtn, volSlider, fsBtn } = ui;

        const PAUSE_SVG = '<svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
        const PLAY_SVG = '<svg viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
        const VOL_ON_SVG = '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
        const VOL_OFF_SVG = '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

        
        
        let didDrag = false;

        function togglePlay() {
            if (vid.paused) { vid.play(); } else { vid.pause(); }
        }
        function updateState() {
            const paused = vid.paused;
            player.classList.toggle('paused', paused);
            playBtn.innerHTML = paused ? PAUSE_SVG : PLAY_SVG;
            bigPlay.innerHTML = paused ? PAUSE_SVG : PLAY_SVG;
        }
        function updateTime() {
            const cur = vid.currentTime || 0;
            const dur = vid.duration || 0;
            timeEl.textContent = `${this._fmtTime(cur)} / ${this._fmtTime(dur)}`;
            if (dur > 0) {
                progBar.style.width = (cur / dur * 100) + '%';
            }
        }
        function updateBuffer() {
            if (vid.buffered.length > 0 && vid.duration > 0) {
                const end = vid.buffered.end(vid.buffered.length - 1);
                bufferBar.style.width = (end / vid.duration * 100) + '%';
            }
        }

        
        
        
        vid.addEventListener('click', (e) => { e.stopPropagation(); if (!didDrag) togglePlay(); });
        bigPlay.addEventListener('click', (e) => { e.stopPropagation(); if (!didDrag) togglePlay(); });
        playBtn.addEventListener('click', (e) => { e.stopPropagation(); if (!didDrag) togglePlay(); });

        vid.addEventListener('play', updateState);
        vid.addEventListener('pause', updateState);
        vid.addEventListener('ended', updateState);
        vid.addEventListener('timeupdate', updateTime.bind(this));
        vid.addEventListener('loadedmetadata', () => { updateTime.call(this); updateBuffer(); });
        vid.addEventListener('progress', updateBuffer);

        
        progWrap.addEventListener('click', (e) => {
            e.stopPropagation();
            const rect = progWrap.getBoundingClientRect();
            const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            if (vid.duration) vid.currentTime = pct * vid.duration;
        });

        
        volSlider.addEventListener('input', (e) => {
            e.stopPropagation();
            vid.volume = parseFloat(volSlider.value);
            vid.muted = vid.volume === 0;
            volBtn.innerHTML = vid.muted || vid.volume === 0 ? VOL_OFF_SVG : VOL_ON_SVG;
        });
        volBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            vid.muted = !vid.muted;
            volBtn.innerHTML = vid.muted ? VOL_OFF_SVG : VOL_ON_SVG;
            volSlider.value = vid.muted ? '0' : String(vid.volume);
        });

        
        const FS_ENTER_SVG = '<svg viewBox="0 0 24 24"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';
        const FS_EXIT_SVG = '<svg viewBox="0 0 24 24"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>';
        fsBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            
            
            
            
            if (this.isPresenting) {
                const overlay = document.getElementById('presentOverlay');
                if (!overlay) return;
                if (this._expandedVideoPlayer === player) {
                    
                    if (player._origParent && player._origNextSibling !== undefined) {
                        if (player._origNextSibling) {
                            player._origParent.insertBefore(player, player._origNextSibling);
                        } else {
                            player._origParent.appendChild(player);
                        }
                    }
                    player.classList.remove('vid-expanded');
                    delete this._expandedVideoPlayer;
                } else {
                    
                    player._origParent = player.parentElement;
                    player._origNextSibling = player.nextElementSibling;
                    player.classList.add('vid-expanded');
                    overlay.appendChild(player);
                    this._expandedVideoPlayer = player;
                }
                return;
            }
            
            const isPlayerFs = document.fullscreenElement === player ||
                               document.webkitFullscreenElement === player;
            if (isPlayerFs) {
                (document.exitFullscreen || document.webkitExitFullscreen).call(document);
            } else if (player.requestFullscreen) {
                player.requestFullscreen();
            } else if (player.webkitRequestFullscreen) {
                player.webkitRequestFullscreen();
            }
        });
        
        const updateFsIcon = () => {
            const isPlayerFs = document.fullscreenElement === player ||
                               document.webkitFullscreenElement === player;
            const isExpanded = player.classList.contains('vid-expanded');
            const showExit = isPlayerFs || isExpanded;
            fsBtn.innerHTML = showExit ? FS_EXIT_SVG : FS_ENTER_SVG;
            fsBtn.title = showExit ? 'Exit Fullscreen' : 'Fullscreen';
        };
        document.addEventListener('fullscreenchange', updateFsIcon);
        document.addEventListener('webkitfullscreenchange', updateFsIcon);

        
        
        
        
        const controls = player.querySelector('.vid-controls');
        if (controls) {
            controls.querySelectorAll('button, input, .vid-progress-wrap').forEach(el => {
                el.addEventListener('mousedown', (e) => e.stopPropagation());
            });
        }
        
        const bigPlayEl = player.querySelector('.vid-big-play');
        if (bigPlayEl) bigPlayEl.addEventListener('mousedown', (e) => e.stopPropagation());

        
        
        player._setDidDrag = () => { didDrag = true; };
        player._resetDidDrag = () => { didDrag = false; };
    }

    _wireAudioPlayer(player, aud, ui) {
        const { playBtn, timeEl, progWrap, progBar, volBtn, volSlider } = ui;

        const PLAY_SVG = '<svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
        const PAUSE_SVG = '<svg viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
        const VOL_ON_SVG = '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
        const VOL_OFF_SVG = '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

        
        
        let didDrag = false;

        function togglePlay() {
            if (aud.paused) { aud.play(); } else { aud.pause(); }
        }
        function updateState() {
            const playing = !aud.paused;
            player.classList.toggle('playing', playing);
            playBtn.innerHTML = playing ? PAUSE_SVG : PLAY_SVG;
        }
        function updateTime() {
            const cur = aud.currentTime || 0;
            const dur = aud.duration || 0;
            timeEl.textContent = dur > 0 ? `${this._fmtTime(cur)} / ${this._fmtTime(dur)}` : this._fmtTime(cur);
            if (dur > 0) {
                progBar.style.width = (cur / dur * 100) + '%';
            }
        }

        
        playBtn.addEventListener('click', (e) => { e.stopPropagation(); if (!didDrag) togglePlay(); });
        aud.addEventListener('play', updateState);
        aud.addEventListener('pause', updateState);
        aud.addEventListener('ended', updateState);
        aud.addEventListener('timeupdate', updateTime.bind(this));
        aud.addEventListener('loadedmetadata', () => updateTime.call(this));

        
        progWrap.addEventListener('click', (e) => {
            e.stopPropagation();
            const rect = progWrap.getBoundingClientRect();
            const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            if (aud.duration) aud.currentTime = pct * aud.duration;
        });

        
        volSlider.addEventListener('input', (e) => {
            e.stopPropagation();
            aud.volume = parseFloat(volSlider.value);
            aud.muted = aud.volume === 0;
            volBtn.innerHTML = aud.muted || aud.volume === 0 ? VOL_OFF_SVG : VOL_ON_SVG;
        });
        volBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            aud.muted = !aud.muted;
            volBtn.innerHTML = aud.muted ? VOL_OFF_SVG : VOL_ON_SVG;
            volSlider.value = aud.muted ? '0' : String(aud.volume);
        });

        
        
        
        
        const audCtrl = player.querySelector('.aud-controls');
        if (audCtrl) {
            audCtrl.querySelectorAll('button, input, .aud-progress-wrap').forEach(el => {
                el.addEventListener('mousedown', (e) => e.stopPropagation());
            });
        }

        
        
        const audArt = player.querySelector('.aud-art');
        if (audArt) audArt.addEventListener('click', (e) => { e.stopPropagation(); if (!didDrag) togglePlay(); });

        
        
        player._setDidDrag = () => { didDrag = true; };
        player._resetDidDrag = () => { didDrag = false; };
    }

    applyTextFormat(cmd, value = null) {
        
        if (!this.selectedId && !this.editingId) return;
        const targetId = this.editingId || this.selectedId;
        const el = this.getElement(targetId);
        if (!el) return;
        if (el.type === 'table') { this._applyTableTextFormat(el, cmd, value); return; }
        if (el.type !== 'text') return;

        if (cmd === 'insertUnorderedList' || cmd === 'insertOrderedList') {
            this.cycleList(cmd === 'insertUnorderedList' ? 'ul' : 'ol');
            return;
        }

        const domEl = document.getElementById(`el-${targetId}`);
        const content = domEl?.querySelector('.text-content');

        
        
        
        
        if (this.editingId && content) {
            
            
            if (!content.contains(document.activeElement)) {
                this.restoreSelection(content);
            }
            
            if (cmd === 'textAlign') {
                const execCmd = value === 'left' ? 'justifyLeft' : value === 'center' ? 'justifyCenter' : 'justifyRight';
                document.execCommand(execCmd, false, null);
                el.textAlign = value;
            } else if (cmd === 'fontSize') {
                this._applyFontSizeToSelection(parseFloat(String(value).replace(',', '.')));
            } else {
                let execCmd = cmd;
                let execVal = value;
                if (cmd === 'fontFamily') {
                    execCmd = 'fontName';
                    try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
                } else if (cmd === 'color') {
                    execCmd = 'foreColor';
                    execVal = value ? value : 'inherit';
                    try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
                } else if (cmd === 'highlight') {
                    execCmd = 'hiliteColor';
                    execVal = value === 'transparent' || !value ? 'transparent' : value;
                    try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
                }
                document.execCommand(execCmd, false, execVal);
            }
            el.html = content.innerHTML;
        } else {
            
            switch (cmd) {
                case 'bold':      this.updateElement(targetId, { bold: !el.bold }); break;
                case 'italic':    this.updateElement(targetId, { italic: !el.italic }); break;
                case 'underline': this.updateElement(targetId, { underline: !el.underline }); break;
                case 'fontFamily': this.updateElement(targetId, { fontFamily: value }); break;
                case 'fontSize':  this.updateElement(targetId, { fontSize: parseFloat(value) || 24 }); break;
                case 'color':     this.updateElement(targetId, { color: value === 'transparent' ? '' : value }); break;
                case 'highlight': this.updateElement(targetId, { highlight: value === 'transparent' ? '' : value }); break;
                case 'textAlign': this.updateElement(targetId, { textAlign: value }); break;
            }
        }
        this.scheduleSave();
        this.updateRibbonState();
    }

    
    _applyTableTextFormat(el, cmd, value) {
        const editing = this.editingId === el.id;

        if (!editing) {
            
            const changes = {};
            if (cmd === 'fontFamily') changes.fontFamily = value || 'DM Sans';
            else if (cmd === 'fontSize') changes.fontSize = parseFloat(value) || 16;
            else if (cmd === 'color') changes.color = value === 'transparent' ? '#1f2937' : (value || '#1f2937');
            else if (cmd === 'bold') changes.bold = !el.bold;
            else if (cmd === 'italic') changes.italic = !el.italic;
            else if (cmd === 'underline') changes.underline = !el.underline;
            else if (cmd === 'textAlign') {
                this._tableMutate((tbl) => {
                    (tbl.rows || []).forEach((row) => row.forEach((c) => { if (c) c.align = value; }));
                });
                return;
            } else {
                return;
            }
            this.updateElement(el.id, changes);
            this.updateRibbonState();
            return;
        }

        const coord = this._tableActiveCoord(el);
        const domEl = document.getElementById(`el-${el.id}`);
        const cell = domEl ? domEl.querySelector(`td[data-r="${coord.r}"][data-c="${coord.c}"], th[data-r="${coord.r}"][data-c="${coord.c}"]`) : null;
        if (!cell) return;
        let sel = window.getSelection();
        const selRange = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
        const inCell = (node) => !!(node && cell.contains(node));
        const selOk = !!(selRange && !selRange.collapsed && inCell(selRange.startContainer) && inCell(selRange.endContainer));
        const caretInCell = !!(selRange && selRange.collapsed && inCell(selRange.startContainer));
        if (!selOk && !caretInCell) {
            const saved = this._tableSelRange;
            const savedCoord = this._tableSelCoord;
            const savedOk = !!(saved && !saved.collapsed && savedCoord && savedCoord.elId === el.id
                && savedCoord.r === coord.r && savedCoord.c === coord.c
                && inCell(saved.startContainer) && inCell(saved.endContainer));
            cell.focus();
            const s2 = window.getSelection();
            s2.removeAllRanges();
            try {
                if (savedOk) {
                    s2.addRange(saved.cloneRange());
                } else {
                    const range = document.createRange();
                    range.selectNodeContents(cell);
                    s2.addRange(range);
                }
            } catch (e) {}
            sel = s2;
        }

        if (cmd === 'textAlign') {
            const data = this._tableCellData(el, coord.r, coord.c);
            if (data) data.align = value;
            cell.style.textAlign = value;
            this.scheduleSave();
            this.updateThumbnail(this.slideIdx);
            this._syncTableDesignControls(el);
            return;
        }

        try {
            if (cmd === 'fontSize') {
                this._applyFontSizeToSelection(parseFloat(String(value).replace(',', '.')));
            } else {
                let execCmd = cmd;
                let execVal = value;
                if (cmd === 'fontFamily') {
                    execCmd = 'fontName';
                    try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
                } else if (cmd === 'color') {
                    execCmd = 'foreColor';
                    execVal = value || 'inherit';
                    try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
                } else if (cmd === 'highlight') {
                    execCmd = 'hiliteColor';
                    execVal = value === 'transparent' || !value ? 'transparent' : value;
                    try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
                }
                document.execCommand(execCmd, false, execVal);
            }
        } catch (e) {}

        const data = this._tableCellData(el, coord.r, coord.c);
        if (data) data.html = cell.innerHTML;
        this.scheduleSave();
        this.updateThumbnail(this.slideIdx);
        this.updateRibbonState();
    }

    _buildTableDOM(el) {
        const wrap = document.createElement('div');
        wrap.className = 'slide-table-wrap';
        const preset = slideTablePreset(el.style);
        const rows = Array.isArray(el.rows) && el.rows.length ? el.rows : [[]];
        const colCount = rows.reduce((m, row) => Math.max(m, Array.isArray(row) ? row.length : 0), 1);
        const lastRow = rows.length - 1;
        const lastCol = colCount - 1;
        const borders = el.borders || 'all';
        const borderColor = el.borderColor || preset.border || '#d0d5dd';
        const borderWidth = Math.max(1, Number(el.borderWidth) || 1);

        const table = document.createElement('table');
        table.className = 'slide-table';
        table.style.cssText = `width:100%;height:100%;border-collapse:collapse;table-layout:fixed;` +
            `font-family:${fontStack(el.fontFamily || 'DM Sans')};font-size:${Number(el.fontSize) || 16}px;` +
            `color:${el.color || '#1f2937'};`;

        const side = (ri, ci, which) => {
            if (borders === 'none') return false;
            if (borders === 'outer') {
                if (which === 'Top') return ri === 0;
                if (which === 'Bottom') return ri === lastRow;
                if (which === 'Left') return ci === 0;
                if (which === 'Right') return ci === lastCol;
            }
            if (borders === 'horizontal') return which === 'Bottom';
            if (borders === 'vertical') return which === 'Right';
            return true;
        };

        if (Array.isArray(el.colWidths) && el.colWidths.length === colCount) {
            const cg = document.createElement('colgroup');
            el.colWidths.forEach((f) => {
                const col = document.createElement('col');
                col.style.width = (Math.max(0, Number(f) || 0) * 100).toFixed(2) + '%';
                cg.appendChild(col);
            });
            table.appendChild(cg);
        }

        rows.forEach((row, ri) => {
            const tr = document.createElement('tr');
            for (let ci = 0; ci < colCount; ci++) {
                const cell = (Array.isArray(row) && row[ci]) ? row[ci] : makeTableCell('');
                const isHeader = !!el.headerRow && ri === 0;
                const td = document.createElement(isHeader ? 'th' : 'td');
                td.dataset.r = ri;
                td.dataset.c = ci;
                td.className = 'slide-table-cell';
                td.setAttribute('contenteditable', 'false');
                td.innerHTML = sanitizeUserHtml(cell.html || '') || '';
                td.style.padding = (Number(el.cellPad) || 6) + 'px 8px';
                td.style.whiteSpace = 'pre-wrap';
                td.style.wordBreak = 'break-word';
                td.style.overflow = 'hidden';
                td.style.textAlign = cell.align || (isHeader ? 'center' : 'left');
                td.style.verticalAlign = cell.valign || 'middle';
                td.style.fontWeight = (el.bold || isHeader) ? '700' : '400';
                td.style.fontStyle = el.italic ? 'italic' : 'normal';
                td.style.textDecoration = el.underline ? 'underline' : 'none';
                td.style.lineHeight = '1.25';
                ['Top', 'Right', 'Bottom', 'Left'].forEach((which) => {
                    td.style['border' + which] = side(ri, ci, which)
                        ? `${borderWidth}px solid ${borderColor}`
                        : 'none';
                });

                let bg = cell.fill || '';
                if (!bg && isHeader && preset.headerFill) bg = preset.headerFill;
                if (!bg && el.bandedRows && preset.bandFill) {
                    const bodyIdx = ri - (el.headerRow ? 1 : 0);
                    if (bodyIdx >= 0 && bodyIdx % 2 === 1) bg = preset.bandFill;
                }
                td.style.backgroundColor = bg || 'transparent';
                td.style.color = cell.color || (isHeader && preset.headerInk ? preset.headerInk : (el.color || '#1f2937'));
                tr.appendChild(td);
            }
            table.appendChild(tr);
        });

        wrap.appendChild(table);
        return wrap;
    }

    _wireTableEvents(el, domEl, wrap) {
        const table = wrap.querySelector('table');
        if (!table) return;
        const cellOf = (target) => (target && target.closest ? target.closest('td, th') : null);

        table.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            const cell = cellOf(e.target);
            if (cell && cell.dataset.r != null) {
                this._tableActive = { elId: el.id, r: parseInt(cell.dataset.r, 10) || 0, c: parseInt(cell.dataset.c, 10) || 0 };
            }
            if (this.editingId === el.id) return;

            const wasSelected = this.selectedId === el.id;
            this._wasSelectedBeforeClick = wasSelected;
            this._lastDragHadMoved = false;
            this.selectElement(el.id);

            if (wasSelected) {
                this.enterTableEditing(el.id, cell ? {
                    r: parseInt(cell.dataset.r, 10) || 0,
                    c: parseInt(cell.dataset.c, 10) || 0,
                } : null, { keepCaret: true });
                return;
            }
            this.startDrag(e, el.id, 'move');
        });

        table.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            const cell = cellOf(e.target);
            this.enterTableEditing(el.id, cell ? {
                r: parseInt(cell.dataset.r, 10) || 0,
                c: parseInt(cell.dataset.c, 10) || 0,
            } : null, { keepCaret: true });
        });

        table.addEventListener('input', (e) => {
            const cell = cellOf(e.target);
            if (!cell || cell.dataset.r == null) return;
            const ri = parseInt(cell.dataset.r, 10);
            const ci = parseInt(cell.dataset.c, 10);
            if (el.rows && el.rows[ri] && el.rows[ri][ci]) {
                el.rows[ri][ci].html = cell.innerHTML;
                this.scheduleSave();
                this.updateThumbnail(this.slideIdx);
            }
        });

        table.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                this.exitTextEditing();
                return;
            }
            if (e.key === 'Tab' && this.editingId === el.id) {
                e.preventDefault();
                this._tableAdvanceCell(el, e.shiftKey ? -1 : 1);
            }
        });
    }

    _tableAdvanceCell(el, dir) {
        if (!el || el.type !== 'table') return;
        const rows = el.rows || [];
        const cols = Math.max(1, (rows[0] || []).length);
        const coord = this._tableActiveCoord(el);
        let r = coord.r;
        let c = coord.c + dir;
        if (c >= cols) { c = 0; r += 1; }
        else if (c < 0) { c = cols - 1; r -= 1; }
        if (r < 0) { r = 0; c = 0; }
        if (r >= rows.length) {
            
            this.pushHistory();
            el.rows.push(Array.from({ length: cols }, () => makeTableCell('')));
            this._tableActive = { elId: el.id, r: el.rows.length - 1, c: 0 };
            this._tableRefresh(el, true);
            return;
        }
        this._tableActive = { elId: el.id, r, c };
        this._tableFocusCell(el, r, c);
        this._syncTableDesignControls(el);
    }

    _renderTableInto(domEl, el) {
        domEl.innerHTML = '';
        const wrap = this._buildTableDOM(el);
        domEl.appendChild(wrap);
        this._wireTableEvents(el, domEl, wrap);
        if (this.editingId === el.id) {
            domEl.classList.add('editing');
            domEl.classList.remove('selected');
            wrap.querySelectorAll('td, th').forEach((cell) => { cell.contentEditable = 'true'; });
        }
        return wrap;
    }

    _tableSelectedEl() {
        const el = this.getElement(this.editingId || this.selectedId);
        return el && el.type === 'table' ? el : null;
    }

    _tableActiveCoord(el) {
        if (!el) return { r: 0, c: 0 };
        const maxR = Math.max(0, (el.rows || []).length - 1);
        const maxC = Math.max(0, (el.rows || []).reduce((m, row) => Math.max(m, Array.isArray(row) ? row.length : 0), 1) - 1);
        let r = 0, c = 0;
        if (this._tableActive && this._tableActive.elId === el.id) {
            r = this._tableActive.r;
            c = this._tableActive.c;
        }
        return { r: clamp(r, 0, maxR), c: clamp(c, 0, maxC) };
    }

    _tableCellData(el, r, c) {
        if (!el || !el.rows || !el.rows[r]) return null;
        if (!el.rows[r][c]) el.rows[r][c] = makeTableCell('');
        return el.rows[r][c];
    }

    _tableFocusCell(el, r, c) {
        if (!el) return;
        const domEl = document.getElementById(`el-${el.id}`);
        if (!domEl) return;
        const cell = domEl.querySelector(`td[data-r="${r}"][data-c="${c}"], th[data-r="${r}"][data-c="${c}"]`);
        if (!cell) return;
        cell.focus();
        try {
            const range = document.createRange();
            range.selectNodeContents(cell);
            range.collapse(false);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
        } catch (e) {}
        this.updateRibbonState();
    }

    _tableRefresh(el, focusCell = false) {
        this.renderCanvas();
        this.updateRibbonState();
        this.scheduleSave();
        if (focusCell && el && this.editingId === el.id) {
            const coord = this._tableActiveCoord(el);
            requestAnimationFrame(() => this._tableFocusCell(el, coord.r, coord.c));
        }
    }

    _tableMutate(fn) {
        const el = this._tableSelectedEl();
        if (!el) return;
        this.pushHistory();
        fn(el);
        this._tableRefresh(el, true);
    }

    insertSlideTable(rows = 2, cols = 2) {
        if (!this.pres) {
            this.showToast('Open or create a presentation first.');
            return;
        }
        const el = makeTableEl(rows, cols);
        this.addElement(el);
        this._tableActive = { elId: el.id, r: 0, c: 0 };
        setTimeout(() => this.enterTableEditing(el.id, { r: 0, c: 0 }), 60);
        this.showToast(`Table inserted (${el.rows.length}×${el.rows[0].length})`);
    }

    enterTableEditing(id, cell = null, opts = {}) {
        const el = this.getElement(id);
        if (!el || el.type !== 'table') return;
        if (this.editingId && this.editingId !== id) this.exitTextEditing();
        this.selectElement(id);
        this.editingId = id;
        if (cell) this._tableActive = { elId: id, r: cell.r, c: cell.c };
        else if (!this._tableActive || this._tableActive.elId !== id) this._tableActive = { elId: id, r: 0, c: 0 };

        const domEl = document.getElementById(`el-${id}`);
        if (domEl) {
            domEl.classList.add('editing');
            domEl.classList.remove('selected');
            domEl.querySelectorAll('td, th').forEach((td) => { td.contentEditable = 'true'; });
        }
        const coord = this._tableActiveCoord(el);
        this.updateRibbonState();
        requestAnimationFrame(() => {
            
            if (opts.keepCaret && domEl) {
                const target = domEl.querySelector(`td[data-r="${coord.r}"][data-c="${coord.c}"], th[data-r="${coord.r}"][data-c="${coord.c}"]`);
                const sel = window.getSelection();
                if (target && ((document.activeElement === target) || (sel && sel.rangeCount && target.contains(sel.anchorNode)))) {
                    this._syncTableDesignControls(el);
                    return;
                }
            }
            this._tableFocusCell(el, coord.r, coord.c);
        });
    }

    _tableInsertRow(where) {
        this._tableMutate((el) => {
            const coord = this._tableActiveCoord(el);
            const cols = Math.max(1, (el.rows || []).reduce((m, row) => Math.max(m, row.length), 1));
            const idx = where === 'above' ? coord.r : coord.r + 1;
            el.rows.splice(idx, 0, Array.from({ length: cols }, () => makeTableCell('')));
            this._tableActive = { elId: el.id, r: clamp(idx, 0, el.rows.length - 1), c: coord.c };
        });
    }

    _tableInsertCol(where) {
        this._tableMutate((el) => {
            const coord = this._tableActiveCoord(el);
            const idx = where === 'left' ? coord.c : coord.c + 1;
            if (Array.isArray(el.colWidths) && el.colWidths.length) {
                const share = 1 / (el.colWidths.length + 1);
                const scaled = el.colWidths.map((f) => f * (1 - share));
                scaled.splice(clamp(idx, 0, scaled.length), 0, share);
                el.colWidths = scaled;
            }
            (el.rows || []).forEach((row) => row.splice(clamp(idx, 0, row.length), 0, makeTableCell('')));
            this._tableActive = { elId: el.id, r: coord.r, c: clamp(idx, 0, Math.max(0, (el.rows[0] || []).length - 1)) };
        });
    }

    _tableDeleteRow() {
        const el = this._tableSelectedEl();
        if (!el) return;
        if ((el.rows || []).length <= 1) { this.showToast('A table needs at least one row.'); return; }
        this._tableMutate((tbl) => {
            const coord = this._tableActiveCoord(tbl);
            tbl.rows.splice(coord.r, 1);
            this._tableActive = { elId: tbl.id, r: clamp(coord.r, 0, tbl.rows.length - 1), c: coord.c };
        });
    }

    _tableDeleteCol() {
        const el = this._tableSelectedEl();
        if (!el) return;
        const colCount = (el.rows || []).reduce((m, row) => Math.max(m, row.length), 0);
        if (colCount <= 1) { this.showToast('A table needs at least one column.'); return; }
        this._tableMutate((tbl) => {
            const coord = this._tableActiveCoord(tbl);
            if (Array.isArray(tbl.colWidths) && tbl.colWidths.length > 1) {
                tbl.colWidths.splice(clamp(coord.c, 0, tbl.colWidths.length - 1), 1);
                const sumW = tbl.colWidths.reduce((a, b) => a + b, 0) || 1;
                tbl.colWidths = tbl.colWidths.map((f) => f / sumW);
            }
            tbl.rows.forEach((row) => row.splice(clamp(coord.c, 0, row.length - 1), 1));
            this._tableActive = { elId: tbl.id, r: coord.r, c: clamp(coord.c, 0, Math.max(0, (tbl.rows[0] || []).length - 1)) };
        });
    }

    _tableToggleOption(key) {
        this._tableMutate((el) => { el[key] = !el[key]; });
    }

    _tableSetStyle(styleId) {
        this._tableMutate((el) => { el.style = styleId; });
    }

    _tableSetBorders(value) {
        this._tableMutate((el) => { el.borders = value; });
    }

    _tableSetCell(key, value) {
        this._tableMutate((el) => {
            const coord = this._tableActiveCoord(el);
            const cell = this._tableCellData(el, coord.r, coord.c);
            if (cell) cell[key] = value;
        });
    }

    _syncTableDesignControls(el) {
        if (!el || el.type !== 'table') return;
        const coord = this._tableActiveCoord(el);
        const cell = this._tableCellData(el, coord.r, coord.c) || {};
        const preset = slideTablePreset(el.style);
        document.getElementById('tblHeaderRow')?.classList.toggle('active', !!el.headerRow);
        document.getElementById('tblHeaderRow')?.setAttribute('aria-pressed', el.headerRow ? 'true' : 'false');
        document.getElementById('tblBandedRows')?.classList.toggle('active', !!el.bandedRows);
        document.getElementById('tblBandedRows')?.setAttribute('aria-pressed', el.bandedRows ? 'true' : 'false');

        document.querySelectorAll('.slide-td-style[data-style]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.style === (el.style || 'grid'));
        });
        document.querySelectorAll('[data-borders]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.borders === (el.borders || 'all'));
            btn.setAttribute('aria-pressed', btn.dataset.borders === (el.borders || 'all') ? 'true' : 'false');
        });

        const shadeSwatch = document.getElementById('tblShadeSwatch');
        const shadeLabel = document.getElementById('tblShadeLabel');
        if (shadeSwatch) {
            if (cell.fill) {
                shadeSwatch.style.background = cell.fill;
                shadeSwatch.style.border = '1px solid rgba(0,0,0,0.15)';
            } else {
                shadeSwatch.style.background = 'transparent';
                shadeSwatch.style.border = '2px dashed #999';
            }
        }
        if (shadeLabel) {
            const item = cell.fill ? document.querySelector(`#tblShadeDropdown .ms-dropdown-item[data-value="${cell.fill}"]`) : null;
            shadeLabel.textContent = item ? (item.dataset.label || 'Fill') : (cell.fill ? 'Custom' : 'No Fill');
        }

        const borderSwatch = document.getElementById('tblBorderSwatch');
        if (borderSwatch) borderSwatch.style.background = el.borderColor || preset.border || '#d0d5dd';

        document.querySelectorAll('[data-align]').forEach((btn) => {
            btn.classList.toggle('active', (cell.align || '') === btn.dataset.align);
        });
        document.querySelectorAll('[data-valign]').forEach((btn) => {
            btn.classList.toggle('active', (cell.valign || 'middle') === btn.dataset.valign);
        });
    }

    setupTableTools() {
        if (!this._tableSelTracking) {
            this._tableSelTracking = true;
            document.addEventListener('selectionchange', () => {
                try {
                    const sel = window.getSelection();
                    if (!sel || !sel.rangeCount) return;
                    const rng = sel.getRangeAt(0);
                    if (!rng) return;
                    const node = rng.startContainer;
                    const elNode = node && node.nodeType === 1 ? node : (node ? node.parentElement : null);
                    const cellEl = elNode && elNode.closest ? elNode.closest('td.slide-table-cell, th.slide-table-cell') : null;
                    if (!cellEl) return;
                    const host = cellEl.closest ? cellEl.closest('.slide-el-table') : null;
                    if (!host || !host.id) return;
                    const hostId = host.id.replace(/^el-/, '');
                    const r = parseInt(cellEl.dataset.r, 10) || 0;
                    const c = parseInt(cellEl.dataset.c, 10) || 0;
                    if (!rng.collapsed) {
                        this._tableSelRange = rng.cloneRange();
                        this._tableSelCoord = { elId: hostId, r, c };
                    }
                    if (this.editingId === hostId) {
                        this._tableActive = { elId: hostId, r, c };
                        if (!this._tableSelSyncRaf) {
                            this._tableSelSyncRaf = requestAnimationFrame(() => {
                                this._tableSelSyncRaf = null;
                                if (this.editingId) this.updateRibbonState();
                            });
                        }
                    }
                } catch (e) {}
            });
        }
        const grid = document.getElementById('slideTableGrid');
        if (grid && grid.dataset.ready !== 'true') {
            grid.dataset.ready = 'true';
            let chosen = { rows: 2, cols: 2 };
            let preview = { rows: 2, cols: 2 };
            const label = document.getElementById('slideTableGridLabel');
            const paint = () => {
                grid.querySelectorAll('.table-grid-cell').forEach((cell) => {
                    const r = parseInt(cell.dataset.r, 10);
                    const c = parseInt(cell.dataset.c, 10);
                    cell.classList.toggle('hover', r <= preview.rows && c <= preview.cols);
                });
                if (label) label.textContent = `${preview.rows} × ${preview.cols}`;
                grid.dataset.rows = chosen.rows;
                grid.dataset.cols = chosen.cols;
            };
            const setDims = (rows, cols) => {
                chosen = { rows, cols };
                preview = { rows, cols };
                paint();
            };
            const insertAt = (rows, cols) => {
                chosen = { rows, cols };
                preview = { rows, cols };
                paint();
                this.closeTableInsertModal();
                this.insertSlideTable(rows, cols);
            };
            this._resetTableInsertGrid = () => setDims(2, 2);
            for (let r = 1; r <= 8; r++) {
                for (let c = 1; c <= 8; c++) {
                    const cell = document.createElement('div');
                    cell.className = 'table-grid-cell';
                    cell.dataset.r = r;
                    cell.dataset.c = c;
                    cell.addEventListener('mouseenter', () => { preview = { rows: r, cols: c }; paint(); });
                    cell.addEventListener('click', () => insertAt(r, c));
                    grid.appendChild(cell);
                }
            }
            grid.addEventListener('mouseleave', () => { preview = { ...chosen }; paint(); });
            setDims(2, 2);
        }

        const strip = document.getElementById('tblStyleStrip');
        if (strip && strip.dataset.ready !== 'true') {
            strip.dataset.ready = 'true';
            const wrap = document.getElementById('tblStyleWrap');
            const popup = document.getElementById('tblStylePopup');
            SLIDE_TABLE_PRESETS.slice(0, 6).forEach((preset) => {
                const btn = this._buildSlideTdThumb(preset, false);
                btn.addEventListener('click', () => this._tableSetStyle(preset.id));
                strip.appendChild(btn);
            });

            const more = document.createElement('button');
            more.className = 'slide-td-more';
            more.type = 'button';
            more.title = 'Browse all table styles';
            more.setAttribute('aria-haspopup', 'true');
            more.setAttribute('aria-expanded', 'false');
            more.innerHTML =
                '<span class="slide-td-more-preview">' +
                    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                        '<rect x="3" y="3" width="7" height="7" rx="1"/>' +
                        '<rect x="14" y="3" width="7" height="7" rx="1"/>' +
                        '<rect x="3" y="14" width="7" height="7" rx="1"/>' +
                        '<rect x="14" y="14" width="7" height="7" rx="1"/>' +
                    '</svg>' +
                '</span>' +
                '<span class="slide-td-more-label">More</span>';
            more.addEventListener('click', (e) => { e.stopPropagation(); this._toggleTableStyleGallery(); });
            if (wrap) wrap.appendChild(more);

            if (popup) {
                popup.innerHTML = '';
                const header = document.createElement('div');
                header.className = 'slide-td-gallery-header';
                header.textContent = 'All Table Styles';
                popup.appendChild(header);
                const gridEl = document.createElement('div');
                gridEl.className = 'slide-td-style-grid';
                SLIDE_TABLE_PRESETS.forEach((preset) => {
                    const cellWrap = document.createElement('button');
                    cellWrap.type = 'button';
                    cellWrap.className = 'slide-td-style-cell';
                    cellWrap.appendChild(this._buildSlideTdThumb(preset, true));
                    const name = document.createElement('div');
                    name.className = 'slide-td-style-name';
                    name.textContent = preset.name;
                    cellWrap.appendChild(name);
                    cellWrap.addEventListener('click', () => {
                        this._toggleTableStyleGallery(false);
                        this._tableSetStyle(preset.id);
                    });
                    gridEl.appendChild(cellWrap);
                });
                popup.appendChild(gridEl);
                popup.addEventListener('mousedown', (e) => {
                    if (e.target.closest && e.target.closest('button')) e.preventDefault();
                });
            }

            document.addEventListener('mousedown', (e) => {
                if (!this._tdGalleryOpen) return;
                const pop = document.getElementById('tblStylePopup');
                const wr = document.getElementById('tblStyleWrap');
                if ((pop && pop.contains(e.target)) || (wr && wr.contains(e.target))) return;
                this._toggleTableStyleGallery(false);
            }, true);
            window.addEventListener('resize', () => {
                if (this._tdGalleryOpen) this._toggleTableStyleGallery(false);
            });
        }

        document.getElementById('insertTableBtn')?.addEventListener('click', () => this.openTableInsertModal());
        document.getElementById('tableInsertCancel')?.addEventListener('click', () => this.closeTableInsertModal());
        document.getElementById('tableInsertConfirm')?.addEventListener('click', () => {
            const g = document.getElementById('slideTableGrid');
            const rows = clamp(parseInt(g?.dataset.rows || '2', 10) || 2, 1, 8);
            const cols = clamp(parseInt(g?.dataset.cols || '2', 10) || 2, 1, 8);
            this.closeTableInsertModal();
            this.insertSlideTable(rows, cols);
        });
        document.getElementById('tableInsertModal')?.addEventListener('mousedown', (e) => {
            if (e.target && e.target.id === 'tableInsertModal') this.closeTableInsertModal();
        });

        document.getElementById('tblHeaderRow')?.addEventListener('click', () => this._tableToggleOption('headerRow'));
        document.getElementById('tblBandedRows')?.addEventListener('click', () => this._tableToggleOption('bandedRows'));

        document.querySelectorAll('[data-borders]').forEach((btn) => {
            btn.addEventListener('click', () => this._tableSetBorders(btn.dataset.borders));
        });
        document.querySelectorAll('#tblShadeDropdown .ms-dropdown-item[data-value]').forEach((item) => {
            item.addEventListener('click', () => {
                this._closePortal(false);
                this._tableSetCell('fill', item.dataset.value || '');
            });
        });
        document.querySelectorAll('#tblBorderColorDropdown .ms-dropdown-item[data-value]').forEach((item) => {
            item.addEventListener('click', () => {
                this._closePortal(false);
                this._tableMutate((el) => {
                    el.borderColor = item.dataset.value;
                    if (!el.borders || el.borders === 'none') el.borders = 'all';
                });
            });
        });
        document.querySelectorAll('[data-align]').forEach((btn) => {
            btn.addEventListener('click', () => this._tableSetCell('align', btn.dataset.align));
        });
        document.querySelectorAll('[data-valign]').forEach((btn) => {
            btn.addEventListener('click', () => this._tableSetCell('valign', btn.dataset.valign));
        });
    }

    _buildSlideTdThumb(preset, asDiv) {
        const card = document.createElement(asDiv ? 'div' : 'button');
        if (!asDiv) card.type = 'button';
        card.className = 'slide-td-style';
        card.dataset.style = preset.id;
        card.title = preset.name;
        card.setAttribute('aria-label', preset.name);

        const mini = document.createElement('table');
        mini.className = 'slide-td-mini';
        mini.setAttribute('aria-hidden', 'true');
        const bc = preset.border || '#d0d5dd';
        for (let r = 0; r < 4; r++) {
            const tr = document.createElement('tr');
            for (let c = 0; c < 3; c++) {
                const td = document.createElement('td');
                const bg = r === 0
                    ? (preset.headerFill || '#ffffff')
                    : (r === 2 ? (preset.bandFill || '#ffffff') : '#ffffff');
                td.style.cssText =
                    `background-color:${bg};` +
                    `border-top:${r === 0 ? '1.5' : '1'}px solid ${bc};` +
                    `border-bottom:${r === 3 ? '1.5' : '1'}px solid ${bc};` +
                    `border-left:1px solid ${bc};border-right:1px solid ${bc};`;
                tr.appendChild(td);
            }
            mini.appendChild(tr);
        }
        card.appendChild(mini);
        return card;
    }

    _toggleTableStyleGallery(force) {
        const popup = document.getElementById('tblStylePopup');
        const wrap = document.getElementById('tblStyleWrap');
        if (!popup || !wrap) return;
        const want = force !== undefined ? !!force : !this._tdGalleryOpen;
        if (want === !!this._tdGalleryOpen) return;
        this._tdGalleryOpen = want;
        const moreBtn = wrap.querySelector('.slide-td-more');
        if (moreBtn) moreBtn.setAttribute('aria-expanded', want ? 'true' : 'false');
        if (want) {
            this._closePortal(false);
            const anchor = moreBtn || document.getElementById('tblStyleStrip');
            const r = anchor.getBoundingClientRect();
            document.body.appendChild(popup);
            popup.style.cssText = 'position:fixed;display:block;visibility:hidden;z-index:900;left:' + r.left + 'px;top:' + (r.bottom + 6) + 'px;';
            const w = popup.offsetWidth;
            const left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8));
            popup.style.cssText = 'position:fixed;display:block;z-index:900;left:' + left + 'px;top:' +
                (r.bottom + 6) + 'px;animation:dropdownFadeIn 0.18s ease;';
            const el = this._tableSelectedEl();
            if (el) this._syncTableDesignControls(el);
        } else {
            popup.style.cssText = '';
            wrap.appendChild(popup);
        }
    }

    openTableInsertModal() {
        const modal = document.getElementById('tableInsertModal');
        if (!modal) return;
        clearTimeout(this._tableInsertCloseTimer);
        this._tableInsertCloseTimer = null;
        this._resetTableInsertGrid?.();
        modal.classList.remove('closing');
        modal.classList.add('show');
    }

    closeTableInsertModal() {
        const modal = document.getElementById('tableInsertModal');
        if (!modal || !modal.classList.contains('show')) return;
        clearTimeout(this._tableInsertCloseTimer);
        modal.classList.add('closing');
        this._tableInsertCloseTimer = setTimeout(() => {
            this._tableInsertCloseTimer = null;
            modal.classList.remove('show');
            modal.classList.remove('closing');
        }, 220);
    }

    setupTableToolbar() {
        const bar = document.getElementById('slideTableToolbar');
        if (!bar || bar.dataset.ready === 'true') return;
        bar.dataset.ready = 'true';
        bar.addEventListener('mousedown', (e) => e.preventDefault());
        bar.querySelectorAll('[data-table-action]').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const action = btn.dataset.tableAction;
                if (action === 'rowAbove') this._tableInsertRow('above');
                else if (action === 'rowBelow') this._tableInsertRow('below');
                else if (action === 'rowDelete') this._tableDeleteRow();
                else if (action === 'colLeft') this._tableInsertCol('left');
                else if (action === 'colRight') this._tableInsertCol('right');
                else if (action === 'colDelete') this._tableDeleteCol();
                requestAnimationFrame(() => this._positionTableToolbar());
            });
        });
        const reposition = () => this._positionTableToolbar();
        window.addEventListener('resize', reposition);
        document.addEventListener('scroll', reposition, true);
    }

    _syncTableToolbar() {
        const bar = document.getElementById('slideTableToolbar');
        if (!bar) return;
        const id = this.editingId || this.selectedId;
        const el = id ? this.getElement(id) : null;
        const show = !!(this.pres && el && el.type === 'table' && !this.isPresenting);
        bar.classList.toggle('show', show);
        if (!show && this._tdGalleryOpen) this._toggleTableStyleGallery(false);
        if (show) this._positionTableToolbar();
    }

    _positionTableToolbar() {
        const bar = document.getElementById('slideTableToolbar');
        if (!bar || !bar.classList.contains('show')) return;
        const id = this.editingId || this.selectedId;
        const domEl = id ? document.getElementById(`el-${id}`) : null;
        if (!domEl) return;
        const rect = domEl.getBoundingClientRect();
        if (!rect.width && !rect.height) return;
        const bw = bar.offsetWidth || 270;
        const bh = bar.offsetHeight || 46;
        let left = rect.left + Math.max(0, Math.min(16, rect.width / 2 - bw / 2));
        left = Math.max(8, Math.min(left, window.innerWidth - bw - 8));
        let top = rect.top - bh - 10;
        if (top < 8) top = rect.bottom + 10;
        if (top + bh > window.innerHeight - 8) top = Math.max(8, window.innerHeight - bh - 8);
        bar.style.left = `${Math.round(left)}px`;
        bar.style.top = `${Math.round(top)}px`;
    }

    renderCanvas() {
        const canvas = document.getElementById('slideCanvas');
        if (!canvas) return;
        
        
        requestAnimationFrame(() => this.renderRulers());

        
        canvas.innerHTML = '';
        
        document.querySelector('.comment-popup')?.remove();

        const slide = this.currentSlide;
        if (!slide) return;

        
        const bg = slide.background;
        
        canvas.style.backgroundImage = '';
        canvas.style.backgroundSize = '';
        canvas.style.backgroundPosition = '';
        if (bg.type === 'color' || bg.type === 'gradient') {
            canvas.style.background = bg.value;
        } else if (bg.type === 'image') {
            canvas.style.background = '#ffffff';
            canvas.style.backgroundImage = `url(${bg.value})`;
            canvas.style.backgroundSize = 'cover';
            canvas.style.backgroundPosition = 'center';
        } else {
            canvas.style.background = '#ffffff';
        }

        
        const sorted = [...slide.elements].sort((a, b) => (a.z || 1) - (b.z || 1));

        sorted.forEach(el => {
            const domEl = this.createElementDOM(el);
            canvas.appendChild(domEl);
        });


        
        sorted.forEach(el => {
            if (el.link) {
                const badge = document.createElement('div');
                badge.className = 'link-badge';
                badge.dataset.elId = el.id;
                badge.title = el.link;
                badge.style.cssText = `position:absolute;left:${el.x + el.w - 9}px;top:${el.y - 9}px;z-index:${(el.z || 1) + 1};`;
                badge.innerHTML = `<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`;
                canvas.appendChild(badge);
            }
        });

        
        if (slide.comments && slide.comments.length) {
            slide.comments.forEach((comment, ci) => {
                
                let pinX = comment.x;
                let pinY = comment.y;
                if (comment.elementId) {
                    const linkedEl = slide.elements.find(e => e.id === comment.elementId);
                    if (linkedEl) {
                        pinX = linkedEl.x + linkedEl.w + 10; 
                        pinY = linkedEl.y;
                    } else {
                        
                        slide.comments.splice(ci, 1);
                        this.scheduleSave();
                        return; 
                    }
                }
                const pin = document.createElement('div');
                pin.className = 'comment-pin' + (comment.resolved ? ' resolved' : '');
                pin.dataset.commentIdx = ci;
                pin.title = `${comment.author}: ${comment.text}`;
                pin.style.cssText = `position:absolute;left:${pinX}px;top:${pinY}px;z-index:${999 + ci};`;
                pin.innerHTML = `<div class="comment-pin-icon"><span>${comment.author.charAt(0)}</span></div>`;
                
                pin.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.showCommentPopup(comment, ci, pin);
                });
                canvas.appendChild(pin);
            });
        }
        this.updateScalerSize();
        try { this._ecSyncRemoteSelections?.(); } catch (_) {}
        this.updateThumbnail(this.slideIdx);
    }

    createElementDOM(el) {
        const div = document.createElement('div');
        div.id = `el-${el.id}`;
        div.className = `slide-el slide-el-${el.type}`;
        div.draggable = false;
        div.style.cssText = `
            left:${el.x}px; top:${el.y}px;
            width:${el.w}px; height:${el.h}px;
            transform:rotate(${el.r || 0}deg);
            z-index:${el.z || 1};
            opacity:${el.opacity !== undefined ? el.opacity : 1};
        `;

        if (el.type === 'text') {
            div.style.fontFamily = fontStack(el.fontFamily || 'DM Sans');
            div.style.fontSize = (el.fontSize || 24) + 'px';
            div.style.color = el.color || '#1a1a1a';
            div.style.textAlign = el.textAlign || 'left';
            div.style.fontWeight = el.bold ? '700' : '400';
            div.style.fontStyle = el.italic ? 'italic' : 'normal';
            div.style.textDecoration = el.underline ? 'underline' : 'none';
            div.style.backgroundColor = el.highlight || 'transparent';
            const content = document.createElement('div');
            content.className = 'text-content';
            content.contentEditable = 'false';
            content.setAttribute('data-placeholder', 'Click to edit text');
            content.style.cssText = 'width:100%;height:100%;outline:none;word-break:break-word;white-space:pre-wrap;';
            content.innerHTML = sanitizeUserHtml(el.html) || '';
            
            
            content.addEventListener('input', () => {
                el.html = content.innerHTML;
                
                const hasRealUl = this._hasRealList(content, 'ul');
                const hasRealOl = this._hasRealList(content, 'ol');
                if (el.listType === 'ul' && !hasRealUl) el.listType = '';
                if (el.listType === 'ol' && !hasRealOl) el.listType = '';
                if (!el.listType && hasRealOl) el.listType = 'ol';
                else if (!el.listType && hasRealUl) el.listType = 'ul';
                this.scheduleSave();
                this.updateThumbnail(this.slideIdx);
                this.updateRibbonState();
            });
            
            content.addEventListener('blur', () => this.saveSelection());
            div.appendChild(content);
        } else if (el.type === 'table') {
            this._renderTableInto(div, el);
        } else if (el.type === 'shape') {
            
            if (el.shape === 'icon') {
                div.innerHTML = sanitizeUserHtml(el.svg) || '';
            } else if (el.shape === 'rounded' || el.shape === 'roundRect') {
                
                
                const r = Math.max(0, Math.round((el.cornerRadius || 16.667) / 100 * Math.min(el.w || 0, el.h || 0)));
                div.style.borderRadius = r + 'px';
                div.style.overflow = 'visible';
                div.innerHTML = shapeSVG('rect', el.fill, 'none', 0);
                const svg = div.querySelector('svg');
                if (svg) { svg.style.borderRadius = r + 'px'; svg.style.overflow = 'hidden'; }
                if (el.stroke && el.stroke !== 'none') {
                    div.style.border = `${Math.max(1, el.strokeWidth || 2)}px solid ${el.stroke}`;
                    div.style.boxSizing = 'border-box';
                } else {
                    div.style.border = '';
                }
            } else {
                div.innerHTML = shapeSVG(el.shape, el.fill, el.stroke, el.strokeWidth, el.cornerRadius, el.svgPath);
            }
        } else if (el.type === 'image') {
            const imgWrap = document.createElement('div');
            imgWrap.className = 'slide-el-image-wrap';
            imgWrap.style.cssText = 'position:absolute;inset:0;overflow:hidden;border-radius:inherit;';
            const img = document.createElement('img');
            
            img.src = safeMediaUrl(el.src, 'image');
            img.draggable = false;
            img.alt = el.alt || '';
            
            const crop = el.crop || { l: 0, t: 0, r: 0, b: 0 };
            const visibleW = 1 - crop.l - crop.r;
            const visibleH = 1 - crop.t - crop.b;
            if (visibleW <= 0 || visibleH <= 0) {
                
                img.style.cssText = 'width:100%;height:100%;display:block;pointer-events:none;object-fit:contain;';
            } else if (crop.l > 0 || crop.t > 0 || crop.r > 0 || crop.b > 0) {
                const scaleW = 1 / visibleW;
                const scaleH = 1 / visibleH;
                img.style.cssText = `position:absolute;top:0;left:0;width:${scaleW * 100}%;height:${scaleH * 100}%;transform:translate(${-crop.l * scaleW * 100}%, ${-crop.t * scaleH * 100}%);object-fit:fill;display:block;pointer-events:none;`;
            } else {
                img.style.cssText = 'width:100%;height:100%;display:block;pointer-events:none;object-fit:contain;';
            }
            
            const filterStyle = this._imageFilterCSS(el);
            if (filterStyle) img.style.filter = filterStyle;
            
            if (el.borderWidth && el.borderColor && el.borderColor !== 'none') {
                imgWrap.style.border = `${el.borderWidth}px solid ${el.borderColor}`;
                imgWrap.style.boxSizing = 'border-box';
            }
            imgWrap.appendChild(img);
            div.appendChild(imgWrap);
        } else if (el.type === 'video') {
            const player = document.createElement('div');
            player.className = 'slide-video-player paused';
            
            const vid = document.createElement('video');
            vid.src = safeMediaUrl(el.src, 'video');
            vid.preload = 'metadata';
            vid.setAttribute('poster', safeMediaUrl(el.poster, 'image') || '');
            vid.setAttribute('playsinline', '');
            
            const bigPlay = document.createElement('div');
            bigPlay.className = 'vid-big-play';
            bigPlay.innerHTML = '<svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
            
            const controls = document.createElement('div');
            controls.className = 'vid-controls';
            
            const progWrap = document.createElement('div');
            progWrap.className = 'vid-progress-wrap';
            const bufferBar = document.createElement('div');
            bufferBar.className = 'vid-buffer-bar';
            const progBar = document.createElement('div');
            progBar.className = 'vid-progress-bar';
            progWrap.appendChild(bufferBar);
            progWrap.appendChild(progBar);
            
            const btns = document.createElement('div');
            btns.className = 'vid-btns';
            const playBtn = document.createElement('button');
            playBtn.className = 'vid-btn';
            playBtn.innerHTML = '<svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
            playBtn.title = 'Play';
            const timeEl = document.createElement('span');
            timeEl.className = 'vid-time';
            timeEl.textContent = '0:00 / 0:00';
            const spacer = document.createElement('div');
            spacer.className = 'vid-spacer';
            
            const volWrap = document.createElement('div');
            volWrap.className = 'vid-vol-wrap';
            const volBtn = document.createElement('button');
            volBtn.className = 'vid-btn';
            volBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
            volBtn.title = 'Volume';
            const volSlider = document.createElement('input');
            volSlider.type = 'range';
            volSlider.className = 'vid-vol-slider';
            volSlider.min = '0'; volSlider.max = '1'; volSlider.step = '0.05'; volSlider.value = '1';
            volWrap.appendChild(volBtn);
            volWrap.appendChild(volSlider);
            
            const fsBtn = document.createElement('button');
            fsBtn.className = 'vid-btn';
            fsBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';
            fsBtn.title = 'Fullscreen';
            btns.appendChild(playBtn);
            btns.appendChild(timeEl);
            btns.appendChild(spacer);
            btns.appendChild(volWrap);
            btns.appendChild(fsBtn);
            controls.appendChild(progWrap);
            controls.appendChild(btns);
            player.appendChild(vid);
            player.appendChild(bigPlay);
            player.appendChild(controls);
            div.appendChild(player);
            
            this._wireVideoPlayer(player, vid, { bigPlay, playBtn, timeEl, progWrap, progBar, bufferBar, volBtn, volSlider, fsBtn });
        } else if (el.type === 'audio') {
            const player = document.createElement('div');
            player.className = 'slide-audio-player';
            
            const art = document.createElement('div');
            art.className = 'aud-art';
            const wave = document.createElement('div');
            wave.className = 'aud-wave';
            for (let i = 0; i < 5; i++) wave.appendChild(document.createElement('span'));
            art.appendChild(wave);
            
            const audCtrl = document.createElement('div');
            audCtrl.className = 'aud-controls';
            
            const progWrap = document.createElement('div');
            progWrap.className = 'aud-progress-wrap';
            const progBar = document.createElement('div');
            progBar.className = 'aud-progress-bar';
            progWrap.appendChild(progBar);
            
            const btns = document.createElement('div');
            btns.className = 'aud-btns';
            const playBtn = document.createElement('button');
            playBtn.className = 'aud-play-btn';
            playBtn.innerHTML = '<svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
            playBtn.title = 'Play';
            const timeEl = document.createElement('span');
            timeEl.className = 'aud-time';
            timeEl.textContent = '0:00';
            const spacer = document.createElement('div');
            spacer.className = 'aud-spacer';
            
            const volWrap = document.createElement('div');
            volWrap.className = 'aud-vol-wrap';
            const volBtn = document.createElement('button');
            volBtn.className = 'aud-btn';
            volBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
            volBtn.title = 'Volume';
            const volSlider = document.createElement('input');
            volSlider.type = 'range';
            volSlider.className = 'aud-vol-slider';
            volSlider.min = '0'; volSlider.max = '1'; volSlider.step = '0.05'; volSlider.value = '1';
            volWrap.appendChild(volBtn);
            volWrap.appendChild(volSlider);
            btns.appendChild(playBtn);
            btns.appendChild(timeEl);
            btns.appendChild(spacer);
            btns.appendChild(volWrap);
            audCtrl.appendChild(progWrap);
            audCtrl.appendChild(btns);
            
            const aud = document.createElement('audio');
            aud.src = safeMediaUrl(el.src, 'audio');
            aud.preload = 'metadata';
            player.appendChild(art);
            player.appendChild(audCtrl);
            player.appendChild(aud);
            div.appendChild(player);
            
            this._wireAudioPlayer(player, aud, { playBtn, timeEl, progWrap, progBar, volBtn, volSlider });
        }

        
        div.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            
            if ((e.ctrlKey || e.metaKey) && el.link) {
                this._lastDragHadMoved = false;
                return;
            }
            
            if (this.editingId === el.id && el.type === 'text') return;
            if (this.editingId && this.editingId !== el.id) this.exitTextEditing();
            const wasSelected = this.selectedId === el.id;
            this._wasSelectedBeforeClick = wasSelected; 
            this._lastDragHadMoved = false; 
            this.selectElement(el.id);
            
            if (el.type === 'text' && wasSelected) {
                this.enterTextEditing(el.id);
                return;
            }
            this.startDrag(e, el.id, 'move');
        });

        
        if (el.type === 'text') {
            div.addEventListener('dblclick', (e) => {
                e.stopPropagation();
                this.enterTextEditing(el.id);
            });
        }

        
        if (el.link) {
            div.addEventListener('click', (e) => {
                
                if (this.editingId === el.id) return;
                
                if (this._lastDragHadMoved) return;
                
                if (!e.ctrlKey && !e.metaKey) return;
                e.preventDefault();
                e.stopPropagation();
                safeOpenUrl(el.link);
            });
            div.classList.add('has-link');
        }

        
        if (this.selectedId === el.id) {
            div.classList.add('selected');
            this.appendHandles(div, el);
        }
        if (this.editingId === el.id) {
            div.classList.add('editing');
            div.classList.remove('selected');
            const c = div.querySelector('.text-content');
            if (c) c.contentEditable = 'true';
        }

        return div;
    }

    renderElementDOM(id) {
        const el = this.getElement(id);
        const domEl = document.getElementById(`el-${id}`);
        if (!el || !domEl) { this.renderCanvas(); return; }

        domEl.style.left = el.x + 'px';
        domEl.style.top = el.y + 'px';
        domEl.style.width = el.w + 'px';
        domEl.style.height = el.h + 'px';
        domEl.style.transform = `rotate(${el.r || 0}deg)`;
        domEl.style.zIndex = el.z || 1;
        domEl.style.opacity = el.opacity !== undefined ? el.opacity : 1;

        if (el.type === 'text') {
            domEl.style.fontFamily = fontStack(el.fontFamily || 'DM Sans');
            domEl.style.fontSize = (el.fontSize || 24) + 'px';
            domEl.style.color = el.color || '#1a1a1a';
            domEl.style.textAlign = el.textAlign || 'left';
            domEl.style.fontWeight = el.bold ? '700' : '400';
            domEl.style.fontStyle = el.italic ? 'italic' : 'normal';
            domEl.style.textDecoration = el.underline ? 'underline' : 'none';
            domEl.style.backgroundColor = el.highlight || 'transparent';
            const c = domEl.querySelector('.text-content');
            if (c && this.editingId !== id) c.innerHTML = sanitizeUserHtml(el.html) || '';
        } else if (el.type === 'table') {
            this._renderTableInto(domEl, el);
        } else if (el.type === 'shape') {
            if (el.shape === 'icon') {
                domEl.innerHTML = sanitizeUserHtml(el.svg) || '';
            } else if (el.shape === 'rounded' || el.shape === 'roundRect') {
                const r = Math.max(0, Math.round((el.cornerRadius || 16.667) / 100 * Math.min(el.w || 0, el.h || 0)));
                domEl.style.borderRadius = r + 'px';
                domEl.style.overflow = 'visible';
                domEl.innerHTML = shapeSVG('rect', el.fill, 'none', 0);
                const svg = domEl.querySelector('svg');
                if (svg) { svg.style.borderRadius = r + 'px'; svg.style.overflow = 'hidden'; }
                if (el.stroke && el.stroke !== 'none') {
                    domEl.style.border = `${Math.max(1, el.strokeWidth || 2)}px solid ${el.stroke}`;
                    domEl.style.boxSizing = 'border-box';
                } else {
                    domEl.style.border = '';
                }
            } else {
                domEl.style.borderRadius = '';
                domEl.style.border = '';
                domEl.style.overflow = '';
                domEl.innerHTML = shapeSVG(el.shape, el.fill, el.stroke, el.strokeWidth, el.cornerRadius, el.svgPath);
            }
        } else if (el.type === 'image') {
            
            const crop = el.crop || { l: 0, t: 0, r: 0, b: 0 };
            const visibleW = 1 - crop.l - crop.r;
            const visibleH = 1 - crop.t - crop.b;
            domEl.innerHTML = '';
            
            const imgWrap = document.createElement('div');
            imgWrap.className = 'slide-el-image-wrap';
            imgWrap.style.cssText = 'position:absolute;inset:0;overflow:hidden;border-radius:inherit;';
            const img = document.createElement('img');
            img.src = safeMediaUrl(el.src, 'image');
            img.draggable = false;
            img.alt = '';
            if (visibleW <= 0 || visibleH <= 0) {
                img.style.cssText = 'width:100%;height:100%;display:block;pointer-events:none;object-fit:contain;';
            } else if (crop.l > 0 || crop.t > 0 || crop.r > 0 || crop.b > 0) {
                const scaleW = 1 / visibleW;
                const scaleH = 1 / visibleH;
                img.style.cssText = `position:absolute;top:0;left:0;width:${scaleW * 100}%;height:${scaleH * 100}%;transform:translate(${-crop.l * scaleW * 100}%, ${-crop.t * scaleH * 100}%);object-fit:fill;display:block;pointer-events:none;`;
            } else {
                img.style.cssText = 'width:100%;height:100%;display:block;pointer-events:none;object-fit:contain;';
            }
            
            const filterStyle = this._imageFilterCSS(el);
            if (filterStyle) img.style.filter = filterStyle;
            
            if (el.borderWidth && el.borderColor && el.borderColor !== 'none') {
                imgWrap.style.border = `${el.borderWidth}px solid ${el.borderColor}`;
                imgWrap.style.boxSizing = 'border-box';
            }
            imgWrap.appendChild(img);
            domEl.appendChild(imgWrap);
        }

        
        const existingHandles = domEl.querySelector('.el-handles');
        if (existingHandles) existingHandles.remove();
        if (this.selectedId === id) {
            this.appendHandles(domEl, el);
        }
  
    }

    appendHandles(domEl, el) {
        const wrapper = document.createElement('div');
        wrapper.className = 'el-handles';

        const positions = ['nw','n','ne','e','se','s','sw','w'];
        positions.forEach(pos => {
            const h = document.createElement('div');
            h.className = `el-handle ${pos}`;
            h.addEventListener('mousedown', (e) => {
                e.stopPropagation();
                e.preventDefault();
                this.startDrag(e, el.id, 'resize', pos);
            });
            wrapper.appendChild(h);
        });

        
        if (el.shape !== 'line' && el.shape !== 'lineArrow' && el.shape !== 'lineDouble' && el.shape !== 'lineElbow' && el.shape !== 'lineCurve') {
            const rh = document.createElement('div');
            rh.className = 'el-rotate-handle';
            rh.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`;
            rh.addEventListener('mousedown', (e) => {
                e.stopPropagation();
                e.preventDefault();
                this.startDrag(e, el.id, 'rotate');
            });
            wrapper.appendChild(rh);
        }

        domEl.appendChild(wrapper);
    }

    
    
    
    
    
    startDrag(e, id, type, handle = null) {
        const el = this.getElement(id);
        if (!el) return;

        
        
        
        const isCorner = handle && handle.length === 2; 
        const shiftHeld = e.shiftKey;
        const canCrop = el.type === 'image' || el.type === 'shape';
        const cropMode = shiftHeld && canCrop && type === 'resize';

        this._cropMode = cropMode;
        if (cropMode && !el.crop) el.crop = { l: 0, t: 0, r: 0, b: 0 };

        this.drag = {
            type, id, handle,
            startMX: e.clientX, startMY: e.clientY,
            startX: el.x, startY: el.y,
            startW: el.w, startH: el.h,
            startR: el.r || 0,
            startCrop: el.crop ? { ...el.crop } : { l: 0, t: 0, r: 0, b: 0 },
            cropMode,
            isCorner,
            shiftHeld,
            
            
            
            aspect: (el.type === 'image' && !cropMode) ? (el.w / el.h) : null,
            
            pendingHistory: true,
        };

        if (type === 'rotate') {
            
            const canvas = document.getElementById('slideCanvas');
            const rect = canvas.getBoundingClientRect();
            this.drag.cx = rect.left + (el.x + el.w / 2) * this.scale;
            this.drag.cy = rect.top + (el.y + el.h / 2) * this.scale;
            this.drag.startAngle = Math.atan2(e.clientY - this.drag.cy, e.clientX - this.drag.cx) * 180 / Math.PI;
        }

        
        if (cropMode) {
            const domEl = document.getElementById(`el-${id}`);
            if (domEl) domEl.classList.add('crop-mode');
        }

        
        
        
        const dragEl = document.getElementById(`el-${id}`);
        if (dragEl) dragEl.classList.add('slide-el-dragging');

        document.addEventListener('mousemove', this._onDragMove, { passive: false });
        document.addEventListener('mouseup', this._onDragEnd);
        document.body.style.userSelect = 'none';
        document.body.style.cursor = cropMode ? 'crosshair' : (type === 'rotate' ? 'grabbing' : (handle ? `${handle}-resize` : 'grabbing'));
    }

    _onDragMove = (e) => {
        if (!this.drag) return;
        const el = this.getElement(this.drag.id);
        if (!el) return;

        const dx = (e.clientX - this.drag.startMX) / this.scale;
        const dy = (e.clientY - this.drag.startMY) / this.scale;

        
        
        
        
        
        if (this.drag.pendingHistory && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) {
            this.pushHistory();
            this.drag.pendingHistory = false;
        }

        
        
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
            this.drag.hasMoved = true;
            
            const domEl = document.getElementById(`el-${this.drag.id}`);
            if (domEl) {
                const player = domEl.querySelector('.slide-video-player, .slide-audio-player');
                if (player && player._setDidDrag) player._setDidDrag();
            }
        }

        if (this.drag.type === 'move') {
            el.x = Math.round(this.drag.startX + dx);
            el.y = Math.round(this.drag.startY + dy);
        } else if (this.drag.type === 'rotate') {
            const angle = Math.atan2(e.clientY - this.drag.cy, e.clientX - this.drag.cx) * 180 / Math.PI;
            el.r = Math.round(this.drag.startR + (angle - this.drag.startAngle));
        } else if (this.drag.type === 'resize') {
            if (this.drag.cropMode) {
                
                
                const fx = dx / this.drag.startW;
                const fy = dy / this.drag.startH;
                const h = this.drag.handle;
                const c = { ...this.drag.startCrop };

                if (h.includes('e')) {
                    
                    c.r = clamp(c.r + fx, 0, 0.95 - c.l);
                }
                if (h.includes('s')) {
                    c.b = clamp(c.b + fy, 0, 0.95 - c.t);
                }
                if (h.includes('w')) {
                    
                    c.l = clamp(c.l - fx, 0, 0.95 - c.r);
                }
                if (h.includes('n')) {
                    c.t = clamp(c.t - fy, 0, 0.95 - c.b);
                }
                el.crop = c;
            } else {
                
                const h = this.drag.handle;
                let { startX: x, startY: y, startW: w, startH: h2 } = this.drag;
                const isCorner = this.drag.isCorner;
                const aspect = this.drag.aspect;

                
                const MIN = 10;
                if (h.includes('e')) { w = Math.max(MIN, w + dx); }
                if (h.includes('s')) { h2 = Math.max(MIN, h2 + dy); }
                if (h.includes('w')) { x = this.drag.startX + dx; w = Math.max(MIN, this.drag.startW - dx); }
                if (h.includes('n')) { y = this.drag.startY + dy; h2 = Math.max(MIN, this.drag.startH - dy); }

                
                
                
                
                
                if (aspect) {
                    
                    
                    
                    const isSide = !isCorner;
                    if (isSide) {
                        
                        const horiz = h.includes('e') || h.includes('w'); 
                        if (horiz) {
                            
                            const newH = w / aspect;
                            
                            if (h.includes('n')) y = this.drag.startY + (this.drag.startH - newH);
                            h2 = newH;
                        } else {
                            
                            const newW = h2 * aspect;
                            if (h.includes('w')) x = this.drag.startX + (this.drag.startW - newW);
                            w = newW;
                        }
                    } else {
                        
                        const newAspect = w / h2;
                        if (newAspect > aspect) {
                            const newH = w / aspect;
                            if (h.includes('n')) y = this.drag.startY + (this.drag.startH - newH);
                            h2 = newH;
                        } else {
                            const newW = h2 * aspect;
                            if (h.includes('w')) x = this.drag.startX + (this.drag.startW - newW);
                            w = newW;
                        }
                    }
                }

                el.x = Math.round(x); el.y = Math.round(y);
                el.w = Math.round(w); el.h = Math.round(h2);
            }
        }

        
        
        
        
        
        
        const domEl = document.getElementById(`el-${this.drag.id}`);
        if ((this.drag.type === 'move' || this.drag.type === 'rotate') && domEl) {
            domEl.style.left = '0px';
            domEl.style.top = '0px';
            domEl.style.transform = `translate3d(${el.x}px, ${el.y}px, 0) rotate(${el.r || 0}deg)`;
        } else {
            this.renderElementDOM(this.drag.id);
        }
        
        
        
        this._scheduleDragUI();
    };

    
    
    
    
    
    _scheduleDragUI() {
        if (this._dragUiRaf) return;
        this._dragUiRaf = requestAnimationFrame(() => {
            this._dragUiRaf = null;
            if (!this.drag) return;
            this._updateLinkedCommentPins(this.drag.id);
            this._updateLinkBadge(this.drag.id);
            this._positionTableToolbar();
            this.updateStatusBar();
        });
    }

    _updateLinkBadge(elementId) {
        const canvas = document.getElementById('slideCanvas');
        if (!canvas) return;
        const el = this.getElement(elementId);
        if (!el) return;
        const badge = canvas.querySelector(`.link-badge[data-el-id="${elementId}"]`);
        if (badge) {
            badge.style.left = (el.x + el.w - 9) + 'px';
            badge.style.top = (el.y - 9) + 'px';
        }
    }

    _updateLinkedCommentPins(elementId) {
        const slide = this.currentSlide;
        const canvas = document.getElementById('slideCanvas');
        if (!slide || !canvas) return;
        if (!slide.comments) return;
        const el = this.getElement(elementId);
        if (!el) return;
        slide.comments.forEach((comment, ci) => {
            if (comment.elementId === elementId) {
                const pinEl = canvas.querySelector(`[data-comment-idx="${ci}"]`);
                if (pinEl) {
                    pinEl.style.left = (el.x + el.w + 10) + 'px'; 
                    pinEl.style.top = el.y + 'px';
                }
                
                const popupEl = document.querySelector('.comment-popup');
                if (popupEl) {
                    this._positionCommentPopup(pinEl, popupEl);
                }
            }
        });
    }

    _onDragEnd = () => {
        document.removeEventListener('mousemove', this._onDragMove);
        document.removeEventListener('mouseup', this._onDragEnd);
        document.body.style.userSelect = '';
        document.body.style.cursor = '';
        if (this.drag) {
            
            const domEl = document.getElementById(`el-${this.drag.id}`);
            if (domEl) domEl.classList.remove('crop-mode');
            
            
            
            if (this.drag.hasMoved && domEl) {
                const player = domEl.querySelector('.slide-video-player, .slide-audio-player');
                if (player && player._resetDidDrag) {
                    setTimeout(() => player._resetDidDrag(), 50);
                }
            }
            
            this._lastDragHadMoved = this.drag ? !!this.drag.hasMoved : false;
            this.scheduleSave();
            
            
            if (domEl) domEl.classList.remove('slide-el-dragging');
            this.renderCanvas(); 
            this.drag = null;
            this._cropMode = false;
        }
    };

    screenToCanvas(sx, sy) {
        const canvas = document.getElementById('slideCanvas');
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        return {
            x: clamp(Math.round((sx - rect.left) / this.scale), 0, 960),
            y: clamp(Math.round((sy - rect.top) / this.scale), 0, 540),
        };
    }

    
    updateScalerSize() {
        const wrapper = document.getElementById('slideCanvasWrapper');
        const scaler = document.getElementById('slideCanvasScaler');
        if (!wrapper || !scaler) return;
        // When the editor/welcome screen is hidden the wrapper has no layout
        // box; keep the last good zoom instead of computing a bogus scale.
        if (wrapper.clientWidth <= 0 || wrapper.clientHeight <= 0) return;

        const availW = Math.max(1, wrapper.clientWidth - 80);
        const availH = Math.max(1, wrapper.clientHeight - 60);
        const scaleX = availW / 960;
        const scaleY = availH / 540;
        this.scale = Math.max(0.05, Math.min(scaleX, scaleY, 1.5));

        scaler.style.width = '960px';
        scaler.style.height = '540px';
        scaler.style.transform = `scale(${this.scale})`;

        const zoomEl = document.getElementById('zoomStatus');
        if (zoomEl) zoomEl.textContent = Math.round(this.scale * 100) + '%';
    }

    setupResizeObserver() {
        const wrapper = document.getElementById('slideCanvasWrapper');
        if (!wrapper) return;
        if (window.ResizeObserver) {
            const ro = new ResizeObserver(() => {
                this.updateScalerSize();
                this._scheduleRulerRender();
            });
            ro.observe(wrapper);
            this._canvasResizeObserver = ro;
            const thumbTargets = [
                document.getElementById('slidesList'),
                document.getElementById('slidesSidebar')
            ].filter(Boolean);
            if (thumbTargets.length) {
                const tro = new ResizeObserver(() => this._scheduleThumbLayout());
                thumbTargets.forEach(el => tro.observe(el));
                this._thumbResizeObserver = tro;
            }
        }
        this.updateScalerSize();

        
        const editorContent = document.getElementById('editorContent');
        if (editorContent) {
            editorContent.addEventListener('wheel', (e) => {
                
                if (!e.ctrlKey && !e.metaKey) return;
                e.preventDefault();
                e.stopPropagation();

                
                
                const delta = e.deltaY > 0 ? -1 : 1;
                const factor = 1 + (delta * 0.08); 
                this.setZoom(this.scale * factor);
            }, { passive: false });
        }
    }

    
    renderSlideList() {
        const list = document.getElementById('slidesList');
        if (!list || !this.pres) return;
        const prevCount = list.children.length;
        list.innerHTML = '';
        list.removeAttribute('aria-busy');

        this.pres.slides.forEach((slide, idx) => {
            const item = document.createElement('div');
            item.className = `slide-thumb-item${idx === this.slideIdx ? ' active' : ''}`;
            item.draggable = true;
            item.dataset.idx = idx;

            const num = document.createElement('div');
            num.className = 'slide-thumb-number';
            num.textContent = idx + 1;

            const wrap = document.createElement('div');
            wrap.className = 'slide-thumb-canvas-wrap';

            const inner = document.createElement('div');
            inner.className = 'slide-thumb-inner';
            inner.id = `thumb-inner-${slide.id}`;
            inner.style.background = slide.background.type !== 'image' ? slide.background.value : '#fff';

            this.renderThumbContent(inner, slide);
            wrap.appendChild(inner);

            item.appendChild(num);
            item.appendChild(wrap);

            
            item.addEventListener('click', () => this.selectSlide(idx));

            
            item.addEventListener('dragstart', (e) => {
                e.dataTransfer.setData('text/plain', idx);
                item.style.opacity = '0.5';
            });
            item.addEventListener('dragend', () => { item.style.opacity = ''; });
            item.addEventListener('dragover', (e) => { e.preventDefault(); item.classList.add('drag-over'); });
            item.addEventListener('dragleave', () => item.classList.remove('drag-over'));
            item.addEventListener('drop', (e) => {
                e.preventDefault();
                item.classList.remove('drag-over');
                const fromIdx = parseInt(e.dataTransfer.getData('text/plain'));
                this.reorderSlide(fromIdx, idx);
            });

            list.appendChild(item);

            
            
            
            if (prevCount === 0) {
                item.style.animation = '0.3s cubic-bezier(0.4, 0, 0.2, 1) noteItemFadeIn';
                item.addEventListener('animationend', () => { item.style.animation = ''; }, { once: true });
            }
        });
        this._scheduleThumbLayout();
    }

    renderThumbContent(inner, slide) {
        inner.innerHTML = '';
        const bg = slide.background;
        if (bg.type === 'gradient') inner.style.background = bg.value;
        else inner.style.background = bg.value || '#ffffff';

        const sorted = [...slide.elements].sort((a, b) => (a.z || 1) - (b.z || 1));
        sorted.forEach(el => {
            const d = document.createElement('div');
            d.style.cssText = `position:absolute;left:${el.x}px;top:${el.y}px;width:${el.w}px;height:${el.h}px;transform:rotate(${el.r || 0}deg);z-index:${el.z || 1};overflow:hidden;pointer-events:none;`;
            if (el.type === 'text') {
                d.style.fontFamily = fontStack(el.fontFamily || 'DM Sans');
                d.style.fontSize = (el.fontSize || 24) + 'px';
                d.style.color = el.color || '#1a1a1a';
                d.style.textAlign = el.textAlign || 'left';
                d.style.fontWeight = el.bold ? '700' : '400';
                d.style.fontStyle = el.italic ? 'italic' : 'normal';
                d.style.textDecoration = el.underline ? 'underline' : 'none';
                d.style.lineHeight = '1.3';
                d.style.backgroundColor = el.highlight || 'transparent';
                d.style.padding = '8px 10px';
                d.style.wordBreak = 'break-word';
                d.style.whiteSpace = 'pre-wrap';
                d.innerHTML = sanitizeUserHtml(el.html) || '';
            } else if (el.type === 'table') {
                d.appendChild(this._buildTableDOM(el));
            } else if (el.type === 'shape') {
                if (el.shape === 'icon') {
                    d.innerHTML = sanitizeUserHtml(el.svg) || '';
                } else {
                    if (el.shape === 'rounded' || el.shape === 'roundRect') {
                        const r = Math.max(0, Math.round((el.cornerRadius || 16.667) / 100 * Math.min(el.w || 0, el.h || 0)));
                        d.style.borderRadius = r + 'px';
                        d.style.overflow = 'hidden';
                        d.innerHTML = shapeSVG('rect', el.fill, 'none', 0);
                        if (el.stroke && el.stroke !== 'none') {
                            d.style.border = `${Math.max(1, el.strokeWidth || 2)}px solid ${el.stroke}`;
                            d.style.boxSizing = 'border-box';
                        }
                    } else {
                        d.innerHTML = shapeSVG(el.shape, el.fill, el.stroke, el.strokeWidth, el.cornerRadius, el.svgPath);
                    }
                }
            } else if (el.type === 'image') {
                const crop = el.crop || { l: 0, t: 0, r: 0, b: 0 };
                const visibleW = 1 - crop.l - crop.r;
                const visibleH = 1 - crop.t - crop.b;
                const img = document.createElement('img');
                img.src = safeMediaUrl(el.src, 'image');
                if (visibleW <= 0 || visibleH <= 0) {
                    img.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;';
                } else if (crop.l > 0 || crop.t > 0 || crop.r > 0 || crop.b > 0) {
                    const scaleW = 1 / visibleW;
                    const scaleH = 1 / visibleH;
                    img.style.cssText = `position:absolute;top:0;left:0;width:${scaleW * 100}%;height:${scaleH * 100}%;transform:translate(${-crop.l * scaleW * 100}%, ${-crop.t * scaleH * 100}%);object-fit:fill;display:block;`;
                } else {
                    img.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;';
                }
                d.appendChild(img);
            } else if (el.type === 'video') {
                
                
                d.style.background = '#000';
                d.style.display = 'flex';
                d.style.alignItems = 'center';
                d.style.justifyContent = 'center';
                d.style.borderRadius = '0';
                d.innerHTML = '<div style="width:24px;height:24px;border-radius:50%;background:#f97316;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.3)"><svg width="12" height="12" viewBox="0 0 24 24" fill="#fff"><polygon points="6 4 20 12 6 20 6 4"/></svg></div>';
            } else if (el.type === 'audio') {
                
                
                d.style.background = 'linear-gradient(135deg, #1e1e2e 0%, #2a2a3c 100%)';
                d.style.display = 'flex';
                d.style.alignItems = 'center';
                d.style.justifyContent = 'center';
                d.style.borderRadius = '0';
                d.style.gap = '4px';
                d.style.padding = '0 8px';
                d.innerHTML = '<div style="width:14px;height:14px;border-radius:50%;background:#f97316;display:flex;align-items:center;justify-content:center;flex-shrink:0"><svg width="8" height="8" viewBox="0 0 24 24" fill="#fff"><polygon points="6 4 20 12 6 20 6 4"/></svg></div><div style="display:flex;align-items:flex-end;gap:1px;height:10px"><span style="width:1.5px;height:40%;background:#f97316;border-radius:1px"></span><span style="width:1.5px;height:70%;background:#f97316;border-radius:1px"></span><span style="width:1.5px;height:100%;background:#f97316;border-radius:1px"></span><span style="width:1.5px;height:60%;background:#f97316;border-radius:1px"></span><span style="width:1.5px;height:35%;background:#f97316;border-radius:1px"></span></div>';
            }
            inner.appendChild(d);
        });
        
        if (slide.comments && slide.comments.length) {
            slide.comments.forEach(comment => {
                let px = comment.x, py = comment.y;
                if (comment.elementId) {
                    const linkedEl = slide.elements.find(e => e.id === comment.elementId);
                    if (linkedEl) { px = linkedEl.x + linkedEl.w; py = linkedEl.y; }
                }
                const pin = document.createElement('div');
                pin.style.cssText = `position:absolute;left:${px}px;top:${py}px;width:6px;height:6px;background:${comment.resolved ? '#9c9c9c' : '#f97316'};border-radius:50% 50% 50% 1px;z-index:999;transform:rotate(-45deg);`;
                inner.appendChild(pin);
            });
        }
        
        
        if (slide.drawingData) {
            const drawImg = document.createElement('img');
            drawImg.src = safeMediaUrl(slide.drawingData, 'image');
            drawImg.style.cssText = 'position:absolute;left:0;top:0;width:960px;height:540px;pointer-events:none;z-index:9998;display:block;';
            drawImg.alt = '';
            inner.appendChild(drawImg);
        }
    }

    updateThumbnail(idx) {
        if (!this.pres || !this.pres.slides[idx]) return;
        const slide = this.pres.slides[idx];
        const inner = document.getElementById(`thumb-inner-${slide.id}`);
        if (inner) this.renderThumbContent(inner, slide);
    }

    
    
    relayoutThumbs() {
        document.querySelectorAll('.slide-thumb-item').forEach(item => {
            const wrap = item.querySelector('.slide-thumb-canvas-wrap');
            const inner = item.querySelector('.slide-thumb-inner');
            if (!wrap || !inner) return;
            const w = wrap.clientWidth;
            // 0 means the list/sidebar is hidden or mid-layout; wait for the
            // ResizeObserver instead of baking in the 276px fallback scale.
            if (!w) return;
            const scale = w / 960;
            inner.style.width = '960px';
            inner.style.height = '540px';
            inner.style.transform = `scale(${scale})`;
            inner.style.transformOrigin = 'top left';
            wrap.style.height = `${540 * scale}px`;
        });
    }

    _scheduleThumbLayout() {
        if (this._thumbLayoutRaf) cancelAnimationFrame(this._thumbLayoutRaf);
        this._thumbLayoutRaf = requestAnimationFrame(() => {
            this._thumbLayoutRaf = 0;
            try { this.relayoutThumbs(); } catch (_) {}
        });
        clearTimeout(this._thumbLayoutTimer);
        this._thumbLayoutTimer = setTimeout(() => {
            try { this.relayoutThumbs(); } catch (_) {}
        }, 80);
    }

    _scheduleResponsiveLayout() {
        if (this._responsiveLayoutRaf) return;
        this._responsiveLayoutRaf = requestAnimationFrame(() => {
            this._responsiveLayoutRaf = 0;
            try { this._updateRibbonTabIndicator(); } catch (_) {}
            try { this.updateScalerSize(); } catch (_) {}
            try { this.relayoutThumbs(); } catch (_) {}
            try { this.renderRulers(); } catch (_) {}
        });
        clearTimeout(this._responsiveLayoutTimer);
        this._responsiveLayoutTimer = setTimeout(() => {
            try { this.updateScalerSize(); } catch (_) {}
            try { this.relayoutThumbs(); } catch (_) {}
            try { this.renderRulers(); } catch (_) {}
        }, 120);
    }

    
    
    
    
    
    
    switchView(mode) {
        if (!this.pres) return;
        const sorter = mode === 'sorter';
        const body = document.body;
        
        this._setNotesEnabled(!sorter);
        if (sorter) this.toggleNotes(false);
        const btnIds = ['viewSorterBtn', 'viewNotesBtn', 'immersiveReaderBtn', 'viewNormalBtn'];
        btnIds.forEach(id => {
            document.getElementById(id)?.classList.toggle('active', id === (sorter ? 'viewSorterBtn' : 'viewNormalBtn'));
        });
        body.classList.toggle('view-sorter', sorter);
        body.classList.remove('view-notes');
        
        this.relayoutThumbs();
        this.showToast(sorter ? 'Slide sorter view.' : 'Normal view.');
        
        if (this._viewTimer) clearTimeout(this._viewTimer);
        this._viewTimer = setTimeout(() => {
            this._viewTimer = null;
            if (!sorter) this.fitZoom();
        }, 260);
    }

    
    
    
    toggleNotes(force) {
        if (document.body.classList.contains('view-sorter')) return false;
        const panel = document.getElementById('presenterNotesPanel');
        const ribBtn = document.getElementById('viewNotesBtn');
        const notesBtn = document.getElementById('notesToggleBtn');
        if (!panel) return false;
        const willShow = (force !== undefined) ? !!force : !panel.classList.contains('visible');
        panel.classList.toggle('visible', willShow);
        ribBtn?.classList.toggle('active', willShow);
        notesBtn?.classList.toggle('active', willShow);
        if (notesBtn) notesBtn.title = willShow ? 'Hide Presenter Notes' : 'Show Presenter Notes';
        if (willShow) setTimeout(() => document.getElementById('presenterNotesInput')?.focus(), 50);
        
        this._scheduleRulerRender();
        setTimeout(() => this._scheduleRulerRender(), 260);
        return willShow;
    }

    
    _setNotesEnabled(enabled) {
        const ribBtn = document.getElementById('viewNotesBtn');
        const notesBtn = document.getElementById('notesToggleBtn');
        if (ribBtn) ribBtn.disabled = !enabled;
        if (notesBtn) notesBtn.disabled = !enabled;
    }

    reorderSlide(from, to) {
        if (from === to || !this.pres) return;
        this.pushHistory();
        const [slide] = this.pres.slides.splice(from, 1);
        this.pres.slides.splice(to, 0, slide);
        if (this.slideIdx === from) this.slideIdx = to;
        else if (from < this.slideIdx && to >= this.slideIdx) this.slideIdx--;
        else if (from > this.slideIdx && to <= this.slideIdx) this.slideIdx++;
        this.renderSlideList();
        this.scheduleSave();
    }

    
    setupCanvasInteraction() {
        const wrapper = document.getElementById('slideCanvasWrapper');
        const canvas  = document.getElementById('slideCanvas');
        if (!wrapper || !canvas) return;

        canvas.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            
            if (e.target === canvas) {
                this.exitTextEditing();
                this.deselectElement();
            }
        });

        
        wrapper.addEventListener('mousedown', (e) => {
            if (e.target === wrapper || e.target === document.getElementById('slideCanvasScaler')) {
                this.exitTextEditing();
                this.deselectElement();
            }
        });
    }

    
    setupKeyboard() {
        document.addEventListener('keydown', (e) => {
            if (!this.pres) return;

            
            if (['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName) &&
                document.activeElement.id !== 'slideCanvas') return;

            
            if (this.editingId) {
                if (e.key === 'Escape') { e.preventDefault(); this.exitTextEditing(); }
                return;
            }

            const ctrl = e.ctrlKey || e.metaKey;

            if (ctrl && e.key === 'z') { e.preventDefault(); this.undo(); return; }
            if (ctrl && (e.key === 'y' || (e.shiftKey && e.key === 'z'))) { e.preventDefault(); this.redo(); return; }
            if (ctrl && e.key === 'c') { this.copyElement(); return; }
            if (ctrl && e.key === 'x') { this.cutElement(); return; }
            if (ctrl && e.key === 'v') { e.preventDefault(); this.pasteElement(); return; }
            if (ctrl && e.key === 'd') { e.preventDefault(); this.duplicateElement(); return; }
            if (ctrl && e.key === 'a') { e.preventDefault();  return; }

            if (e.key === 'Delete' || e.key === 'Backspace') {
                if (this.selectedId) { e.preventDefault(); this.deleteElement(); }
                return;
            }
            if (e.key === 'Escape') { this.deselectElement(); return; }
            if (e.key === 'F11') { e.preventDefault(); this.startPresentation(0); return; }

            
            if (this.selectedId && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) {
                e.preventDefault();
                const el = this.getElement(this.selectedId);
                if (!el) return;
                const step = e.shiftKey ? 10 : 1;
                if (e.key === 'ArrowLeft')  el.x -= step;
                if (e.key === 'ArrowRight') el.x += step;
                if (e.key === 'ArrowUp')    el.y -= step;
                if (e.key === 'ArrowDown')  el.y += step;
                this.renderElementDOM(this.selectedId);
                this.scheduleSave();
                return;
            }

            
            if (e.key === 'PageDown' || (e.key === 'ArrowRight' && !this.selectedId)) {
                if (!this.selectedId) this.selectSlide(this.slideIdx + 1);
            }
            if (e.key === 'PageUp' || (e.key === 'ArrowLeft' && !this.selectedId)) {
                if (!this.selectedId) this.selectSlide(this.slideIdx - 1);
            }
        });
    }

    
    copyElement() {
        if (!this.selectedId) return;
        const el = this.getElement(this.selectedId);
        if (el) { this.clipboard = JSON.parse(JSON.stringify(el)); this.showToast('Element copied.'); }
    }

    cutElement() {
        if (!this.selectedId) return;
        this.copyElement();
        this.deleteElement();
    }

    pasteElement() {
        if (!this.clipboard || !this.currentSlide) return;
        const copy = JSON.parse(JSON.stringify(this.clipboard));
        copy.id = uid();
        copy.x += 20; copy.y += 20;
        this.addElement(copy);
    }

    
    pushHistory() {
        if (!this.pres) return;
        
        this.history = this.history.slice(0, this.histIdx + 1);
        this.history.push(JSON.parse(JSON.stringify(this.pres.slides)));
        if (this.history.length > 50) this.history.shift(); else this.histIdx++;
        this.updateUndoRedo();
    }

    undo() {
        if (this.histIdx < 0) return;
        const current = JSON.parse(JSON.stringify(this.pres.slides));
        if (this.histIdx >= this.history.length) return;
        const prev = this.history[this.histIdx];
        
        this.history[this.histIdx] = current;
        this.histIdx = Math.max(-1, this.histIdx - 1);
        if (prev) {
            this.pres.slides = prev;
            this.slideIdx = clamp(this.slideIdx, 0, this.pres.slides.length - 1);
            this.selectedId = null;
            this.renderSlideList();
            this.renderCanvas();
            this.scheduleSave();
        }
        this.updateUndoRedo();
    }

    redo() {
        if (this.histIdx >= this.history.length - 1) return;
        this.histIdx++;
        const next = this.history[this.histIdx];
        if (next) {
            this.pres.slides = JSON.parse(JSON.stringify(next));
            this.slideIdx = clamp(this.slideIdx, 0, this.pres.slides.length - 1);
            this.selectedId = null;
            this.renderSlideList();
            this.renderCanvas();
            this.scheduleSave();
        }
        this.updateUndoRedo();
    }

    updateUndoRedo() {
        const undoBtn = document.getElementById('undoBtn');
        const redoBtn = document.getElementById('redoBtn');
        if (undoBtn) undoBtn.disabled = this.histIdx < 0;
        if (redoBtn) redoBtn.disabled = this.histIdx >= this.history.length - 1;
    }

    
    setupRibbon() {
        
        document.getElementById('undoBtn')?.addEventListener('click', () => this.undo());
        document.getElementById('redoBtn')?.addEventListener('click', () => this.redo());

        
        document.getElementById('cutBtn')?.addEventListener('click', () => this.cutElement());
        document.getElementById('copyBtn')?.addEventListener('click', () => this.copyElement());
        document.getElementById('pasteBtn')?.addEventListener('click', () => this.pasteElement());

        
        document.getElementById('insertTextBtn')?.addEventListener('click', () => {
            if (!this.pres) return;
            const el = makeTextEl(120, 100, 320, 80);
            this.addElement(el);
            setTimeout(() => this.enterTextEditing(el.id), 50);
        });

        document.getElementById('insertImageBtn')?.addEventListener('click', () => {
            document.getElementById('insertImageInput')?.click();
        });
        document.getElementById('insertImageInput')?.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                const dataUrl = ev.target.result;
                
                
                
                
                const probe = new Image();
                probe.onload = () => {
                    const natW = probe.naturalWidth || 360;
                    const natH = probe.naturalHeight || 270;
                    const MAX = 480; 
                    let w, h;
                    if (natW >= natH) {
                        w = Math.min(MAX, natW);
                        h = Math.round(w * natH / natW);
                    } else {
                        h = Math.min(MAX, natH);
                        w = Math.round(h * natW / natH);
                    }
                    
                    const x = Math.max(20, Math.round((960 - w) / 2));
                    const y = Math.max(20, Math.round((540 - h) / 2));
                    const el = makeImageEl(dataUrl, x, y, w, h);
                    this.addElement(el);
                };
                probe.onerror = () => {
                    
                    const el = makeImageEl(dataUrl, 130, 100, 360, 270);
                    this.addElement(el);
                };
                probe.src = dataUrl;
            };
            reader.readAsDataURL(file);
            e.target.value = '';
        });

        
        document.querySelectorAll('.shape-option').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!this.pres) return;
                const shape = btn.dataset.shape;
                
                const isLine = shape === 'line' || shape === 'lineArrow' || shape === 'lineDouble' || shape === 'lineElbow' || shape === 'lineCurve';
                const isArrow = shape.startsWith('arrow') && !shape.startsWith('arrowCallout');
                const isCallout = shape.startsWith('callout') || shape.startsWith('arrowCallout');
                const w = isLine ? 300 : (isCallout ? 200 : (isArrow ? 180 : 200));
                const h = isLine ? 4 : (isCallout ? 140 : (shape === 'calloutCloud' ? 120 : 140));
                const el = makeShapeEl(shape, 200, 150, w, h);
                
                document.getElementById('shapeDropdown')?.classList.remove('active');
                this.addElement(el);
            });
        });

        
        const fontFamilyDd = document.getElementById('fontFamilyDropdown');
        fontFamilyDd?.querySelectorAll('.ms-dropdown-item[data-value]').forEach(item => {
            item.addEventListener('click', () => {
                const val = item.dataset.value;
                const lbl = item.dataset.label || val;
                const label = fontFamilyDd.querySelector('.dropdown-value');
                if (label) label.textContent = lbl;
                this.applyTextFormat('fontFamily', val);
                this._closePortal(false);
                this.updateRibbonState();
            });
        });

        
        const fontSizeDd = document.getElementById('fontSizeDropdown');
        fontSizeDd?.querySelectorAll('.ms-dropdown-item[data-value]').forEach(item => {
            item.addEventListener('click', () => {
                const val = item.dataset.value;
                fontSizeDd.querySelector('.dropdown-value').textContent = val;
                this.applyTextFormat('fontSize', val);
                this._closePortal(false);
                this.updateRibbonState();
            });
        });

        
        document.getElementById('boldBtn')?.addEventListener('click', () => this.applyTextFormat('bold'));
        document.getElementById('italicBtn')?.addEventListener('click', () => this.applyTextFormat('italic'));
        document.getElementById('underlineBtn')?.addEventListener('click', () => this.applyTextFormat('underline'));

        
        document.querySelectorAll('#fontColorDropdown .ms-dropdown-item[data-value]').forEach(item => {
            item.addEventListener('click', () => {
                const dd = document.getElementById('fontColorDropdown');
                const color = item.dataset.value;
                const clear = color === 'transparent' || this._ddIsCurrent(dd, color);
                this._closePortal(false);
                this.applyTextFormat('color', clear ? '' : color);
                if (dd) {
                    dd.classList.remove('active');
                    this._syncColorDropdown(dd, clear ? '' : color);
                }
                this.updateRibbonState();
            });
        });
        this._wireCustomColorItem(document.getElementById('fontColorDropdown'), 'color');

        
        document.querySelectorAll('#highlightColorDropdown .ms-dropdown-item[data-value]').forEach(item => {
            item.addEventListener('click', () => {
                const dd = document.getElementById('highlightColorDropdown');
                const color = item.dataset.value;
                const clear = color === 'transparent' || this._ddIsCurrent(dd, color);
                this._closePortal(false);
                this.applyTextFormat('highlight', clear ? 'transparent' : color);
                if (dd) {
                    dd.classList.remove('active');
                    this._syncColorDropdown(dd, clear ? '' : color);
                }
                this.updateRibbonState();
            });
        });
        this._wireCustomColorItem(document.getElementById('highlightColorDropdown'), 'highlight');

        
        document.getElementById('alignLeftBtn')?.addEventListener('click', () => this.applyTextFormat('textAlign', 'left'));
        document.getElementById('alignCenterBtn')?.addEventListener('click', () => this.applyTextFormat('textAlign', 'center'));
        document.getElementById('alignRightBtn')?.addEventListener('click', () => this.applyTextFormat('textAlign', 'right'));

        
        document.getElementById('bulletListBtn')?.addEventListener('click', () => this.cycleList('ul'));
        document.getElementById('numberListBtn')?.addEventListener('click', () => this.cycleList('ol'));

        
        document.querySelectorAll('#fillColorDropdown .ms-dropdown-item').forEach(item => {
            item.addEventListener('click', () => {
                const color = item.dataset.value;
                const swatch = document.getElementById('fillColorSwatch');
                if (swatch) {
                    if (color === 'none') {
                        swatch.style.background = 'transparent';
                        swatch.style.border = '2px dashed #999';
                    } else {
                        swatch.style.background = color;
                        swatch.style.border = '1px solid rgba(0,0,0,0.15)';
                    }
                }
                if (this.selectedId) this.updateElement(this.selectedId, { fill: color });
                document.getElementById('fillColorDropdown')?.classList.remove('active');
                const fillBtn = document.querySelector('#fillColorDropdown .ms-dropdown-btn');
                if (fillBtn) fillBtn.setAttribute('aria-expanded', 'false');
            });
        });

        
        document.querySelectorAll('#strokeColorDropdown .ms-dropdown-item').forEach(item => {
            item.addEventListener('click', () => {
                const color = item.dataset.value;
                const swatch = document.getElementById('strokeColorSwatch');
                if (swatch) {
                    if (color === 'none') {
                        swatch.style.background = 'transparent';
                        swatch.style.border = '2px dashed #999';
                    } else {
                        swatch.style.background = color;
                        swatch.style.border = '2px solid ' + color;
                    }
                }
                if (this.selectedId) this.updateElement(this.selectedId, { stroke: color });
                document.getElementById('strokeColorDropdown')?.classList.remove('active');
                const strokeBtn = document.querySelector('#strokeColorDropdown .ms-dropdown-btn');
                if (strokeBtn) strokeBtn.setAttribute('aria-expanded', 'false');
            });
        });
        
        const swDropdown = document.getElementById('strokeWidthDropdown');
        if (swDropdown) {
            swDropdown.querySelectorAll('.ms-dropdown-item').forEach(item => {
                item.addEventListener('click', () => {
                    const val = parseInt(item.dataset.value) || 2;
                    const label = document.getElementById('strokeWidthLabel');
                    if (label) label.textContent = item.dataset.label;
                    if (this.selectedId) this.updateElement(this.selectedId, { strokeWidth: val }, true);
                    
                    swDropdown.classList.remove('active');
                    const btn = swDropdown.querySelector('.ms-dropdown-btn');
                    if (btn) btn.setAttribute('aria-expanded', 'false');
                });
            });
        }

        
        document.getElementById('bringFrontBtn')?.addEventListener('click', () => this.bringToFront());
        document.getElementById('sendBackBtn')?.addEventListener('click', () => this.sendToBack());
        document.getElementById('duplicateElBtn')?.addEventListener('click', () => this.duplicateElement());
        document.getElementById('deleteElBtn')?.addEventListener('click', () => this.deleteElement());

        
        document.getElementById('presentFromStartBtn')?.addEventListener('click', () => this.startPresentation(0));
        document.getElementById('presentFromCurrentBtn')?.addEventListener('click', () => this.startPresentation(this.slideIdx));

        
        document.getElementById('newSlideBtn')?.addEventListener('click', () => this.addSlide());
        document.getElementById('newSlideBtnRibbon')?.addEventListener('click', () => this.addSlide());
        document.getElementById('duplicateSlideBtn')?.addEventListener('click', () => this.duplicateSlide());
        document.getElementById('deleteSlideBtn')?.addEventListener('click', () => this.deleteSlide());

        
        document.getElementById('notesToggleBtn')?.addEventListener('click', () => this.toggleNotes());

        
        document.getElementById('welcomeNewBtn')?.addEventListener('click', () => this.newPresentation());

        
        document.getElementById('presentationTitle')?.addEventListener('input', (e) => {
            if (!this.pres) return;
            this.pres.title = e.target.value || 'Untitled Presentation';
                this.scheduleSave();
        });

        
        document.getElementById('deleteModalCancel')?.addEventListener('click', () => this.closeDeleteModal());
        document.getElementById('deleteModalConfirm')?.addEventListener('click', () => this.confirmDelete());

        
        document.getElementById('bgPickerCancel')?.addEventListener('click', () => this.closeBgPicker());
        document.getElementById('bgPickerApply')?.addEventListener('click', () => this.applyBgPicker());

        
        document.querySelectorAll('#bgDropdown .bg-color-item').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!this.currentSlide) return;
                const bgVal = btn.dataset.bg;
                this.applyBackgroundImmediate(bgVal);
                
                document.getElementById('bgDropdown')?.classList.remove('active');
            });
        });
        
        document.querySelector('#bgDropdown #bgColorCustom')?.addEventListener('input', (e) => {
            if (!this.currentSlide) return;
            this.applyBackgroundImmediate(e.target.value);
        });

        
        document.querySelectorAll('#bgPickerModal .bg-color-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('#bgPickerModal .bg-color-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this._pendingBgValue = btn.dataset.bg;
                const customInput = document.querySelector('#bgPickerModal #bgColorCustom');
                if (customInput && !btn.dataset.bg.includes('gradient')) customInput.value = btn.dataset.bg;
            });
        });
        document.querySelector('#bgPickerModal #bgColorCustom')?.addEventListener('input', (e) => {
            this._pendingBgValue = e.target.value;
            document.querySelectorAll('#bgPickerModal .bg-color-btn').forEach(b => b.classList.remove('active'));
        });

        
        document.addEventListener('selectionchange', () => {
            if (!this.editingId) return;
            const domEl = document.getElementById(`el-${this.editingId}`);
            const content = domEl?.querySelector('.text-content');
            const selection = window.getSelection();
            if (!content || !selection || !selection.rangeCount) return;
            if (!content.contains(selection.getRangeAt(0).commonAncestorContainer)) return;
            this.updateListRollStates();
        });
    }

    
    applyBackgroundImmediate(value) {
        if (!this.currentSlide) return;
        this.pushHistory();
        const isGradient = value.includes('gradient');
        this.currentSlide.background = {
            type: isGradient ? 'gradient' : 'color',
            value,
        };
        this.renderCanvas();
        this.updateThumbnail(this.slideIdx);
        this.scheduleSave();
    }

    setupDropdownMenus() {
        
        document.querySelectorAll('.ms-dropdown').forEach(dropdown => {
            const btn = dropdown.querySelector(':scope > .ms-dropdown-btn, :scope > button.ribbon-btn.ms-dropdown-btn');
            const menu = dropdown.querySelector(':scope > .ms-dropdown-menu');
            if (!btn || !menu) return;

            this._setupDropdownExtras(dropdown);

            btn.setAttribute('aria-expanded', 'false');
            btn.setAttribute('aria-haspopup', 'listbox');

            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (this._portalDropdown === dropdown) {
                    this._closePortal();
                    return;
                }
                this._openPortal(dropdown, btn, menu);
                this._focusDdOnOpen(dropdown, btn, menu);
            });

            btn.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
                    e.preventDefault();
                    btn.click();
                } else if (e.key === 'Escape') {
                    this._closePortal();
                }
            });
        });

        
        document.addEventListener('mousedown', (e) => {
            if (this._portalMenu &&
                !this._portalMenu.contains(e.target) &&
                this._portalBtn && !this._portalBtn.contains(e.target)) {
                this._closePortal();
            }
        });

        
        window.addEventListener('scroll', (e) => {
            if (this._portalMenu && (e.target === this._portalMenu || this._portalMenu.contains(e.target))) return;
            this._closePortal();
        }, true);
        window.addEventListener('resize', () => this._closePortal());
    }

    _openPortal(dropdown, btn, menu) {
        this._closePortal(false);
        document.body.appendChild(menu);
        this._portalMenu = menu;
        this._portalDropdown = dropdown;
        this._portalBtn = btn;
        dropdown.classList.add('active');
        btn.setAttribute('aria-expanded', 'true');

        
        const isColorList = menu.classList && menu.classList.contains('color-list-menu');
        const isColorGrid = menu.classList && menu.classList.contains('color-grid-menu');
        const cap = isColorList ? 240 : (isColorGrid ? 320 : 320);
        const maxH = Math.min(cap, window.innerHeight * 0.6);
        
        menu.style.cssText = `position:fixed;visibility:hidden;display:block;z-index:999999;margin:0;max-height:${maxH}px;overflow-y:auto;`;
        const btnRect = btn.getBoundingClientRect();
        const mW = menu.offsetWidth || 200;
        const mH = menu.offsetHeight || 280;
        const vW = window.innerWidth;
        const vH = window.innerHeight;
        let top = btnRect.bottom + 4;
        if (top + mH > vH - 8) top = btnRect.top - mH - 4;
        if (top < 8) top = btnRect.bottom + 4;
        let left = btnRect.left;
        if (left + mW > vW - 8) left = vW - mW - 8;
        if (left < 8) left = 8;
        menu.style.cssText = `position:fixed;display:block;visibility:visible;z-index:999999;margin:0;left:${left}px;top:${top}px;max-height:${maxH}px;overflow-y:auto;animation:dropdownFadeIn 0.18s ease;`;
    }

    _closePortal(animate = true) {
        if (!this._portalMenu) return;
        const menu = this._portalMenu;
        const dropdown = this._portalDropdown;
        const btn = this._portalBtn;
        this._portalMenu = null;
        this._portalDropdown = null;
        this._portalBtn = null;
        if (dropdown) dropdown.classList.remove('active');
        if (btn) btn.setAttribute('aria-expanded', 'false');

        let done = false;
        const cleanup = () => {
            if (done) return;
            done = true;
            menu.removeEventListener('animationend', cleanup);
            menu.classList.remove('ms-portal-closing');
            menu.style.cssText = '';
            if (dropdown) dropdown.appendChild(menu);
        };
        if (animate) {
            menu.classList.add('ms-portal-closing');
            menu.addEventListener('animationend', cleanup);
            setTimeout(cleanup, 220);
        } else {
            cleanup();
        }
    }

    
    _ddMenu(dropdown) {
        if (!dropdown) return null;
        return dropdown.querySelector(':scope > .ms-dropdown-menu') ||
            (this._portalDropdown === dropdown ? this._portalMenu : null);
    }

    _filterDdItems(dropdown, query) {
        const menu = this._ddMenu(dropdown);
        if (!menu) return;
        const q = String(query || '').trim().toLowerCase();
        menu.querySelectorAll('.ms-dropdown-category').forEach(c => { c.style.display = q ? 'none' : ''; });
        menu.querySelectorAll('.ms-dropdown-item[data-value]').forEach(item => {
            if (!q) { item.style.display = ''; return; }
            const hay = ((item.dataset.label || '') + ' ' + (item.dataset.value || '') + ' ' + (item.textContent || '')).toLowerCase();
            item.style.display = hay.indexOf(q) !== -1 ? '' : 'none';
        });
    }

    _firstVisibleDdItem(dropdown) {
        const menu = this._ddMenu(dropdown);
        if (!menu) return null;
        const items = menu.querySelectorAll('.ms-dropdown-item[data-value]');
        for (const item of items) {
            if (item.style.display !== 'none') return item;
        }
        return null;
    }

    _applyFontSizeToSelection(value) {
        const size = parseFloat(String(value).replace(',', '.'));
        if (!isFinite(size) || size <= 0) return;
        const px = Math.max(1, Math.min(400, Math.round(size * 10) / 10)) + 'px';
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;
        const range = sel.getRangeAt(0);

        if (range.collapsed) {
            const caretSpan = document.createElement('span');
            caretSpan.style.fontSize = px;
            caretSpan.innerHTML = '&#8203;';
            range.insertNode(caretSpan);
            const caret = document.createRange();
            caret.setStart(caretSpan.firstChild, caretSpan.firstChild.length);
            caret.collapse(true);
            sel.removeAllRanges();
            sel.addRange(caret);
            const host = caretSpan.closest ? caretSpan.closest('.text-content, .slide-table-cell') : null;
            if (host) {
                const cleanup = () => {
                    host.removeEventListener('input', cleanup);
                    if (!caretSpan.parentNode) return;
                    caretSpan.textContent = (caretSpan.textContent || '').replace(/\u200b/g, '');
                };
                host.addEventListener('input', cleanup);
            }
            return;
        }

        const span = document.createElement('span');
        span.style.fontSize = px;
        try {
            const fragment = range.extractContents();
            span.appendChild(fragment);
            range.insertNode(span);
            const after = document.createRange();
            after.selectNodeContents(span);
            sel.removeAllRanges();
            sel.addRange(after);
        } catch (e) {
            document.execCommand('styleWithCSS', false, true);
            document.execCommand('fontSize', false, '7');
        }
    }

    _applyCustomFontSize(dropdown) {
        const menu = this._ddMenu(dropdown);
        const input = menu ? menu.querySelector('.ms-size-input') : null;
        if (!input) return;
        const parsed = parseFloat(String(input.value).replace(',', '.'));
        if (!isFinite(parsed) || parsed <= 0) return;
        const size = Math.max(1, Math.min(400, Math.round(parsed * 10) / 10));
        const sizeValue = String(size);
        const label = dropdown.querySelector('.ms-dropdown-btn .dropdown-value');
        if (label) label.textContent = sizeValue;
        this._closePortal(false);
        this.applyTextFormat('fontSize', sizeValue);
        this.updateRibbonState();
    }

    _setupDropdownExtras(dropdown) {
        if (!dropdown || dropdown.dataset.extrasReady === 'true') return;
        dropdown.dataset.extrasReady = 'true';
        const menu = dropdown.querySelector('.ms-dropdown-menu');
        if (!menu) return;

        const filter = menu.querySelector('.ms-dropdown-filter-input');
        if (filter) {
            filter.addEventListener('mousedown', e => e.stopPropagation());
            filter.addEventListener('click', e => e.stopPropagation());
            filter.addEventListener('input', () => this._filterDdItems(dropdown, filter.value));
            filter.addEventListener('keydown', e => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    const first = this._firstVisibleDdItem(dropdown);
                    if (first) first.click();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    this._closePortal();
                } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    const item = this._firstVisibleDdItem(dropdown);
                    if (item) item.focus();
                }
            });
        }

        const sizeInput = menu.querySelector('.ms-size-input');
        if (sizeInput) {
            sizeInput.addEventListener('mousedown', e => e.stopPropagation());
            sizeInput.addEventListener('click', e => e.stopPropagation());
            sizeInput.addEventListener('keydown', e => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this._applyCustomFontSize(dropdown);
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    this._closePortal();
                } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    const item = this._firstVisibleDdItem(dropdown);
                    if (item) item.focus();
                }
            });
        }
    }

    _focusDdOnOpen(dropdown, btn, menu) {
        const sizeInput = menu.querySelector('.ms-size-input');
        if (sizeInput) {
            const valueLabel = btn.querySelector('.dropdown-value');
            sizeInput.value = valueLabel ? valueLabel.textContent.trim() : '';
        }
        const filter = menu.querySelector('.ms-dropdown-filter-input');
        if (filter) {
            filter.value = '';
            this._filterDdItems(dropdown, '');
        }
        const primary = filter || sizeInput;
        if (primary) {
            primary.focus();
            try { if (typeof primary.select === 'function') primary.select(); } catch (e) {}
        }
    }

    _ddIsCurrent(dd, value) {
        if (!dd) return false;
        const v = normalizeCssColor(value);
        const cur = String(dd.getAttribute('data-current') || '').toLowerCase();
        return !!(v && cur && v.toLowerCase() === cur);
    }

    _selectionComputed(prop) {
        if (!this.editingId) return '';
        const host = document.getElementById(`el-${this.editingId}`);
        if (!host) return '';
        const inEditable = (n) => {
            if (!n || !host.contains(n)) return false;
            const e = n.nodeType === Node.ELEMENT_NODE ? n : n.parentElement;
            return !!(e && e.closest && e.closest('.text-content, .slide-table-cell'));
        };
        let range = null;
        const sel = window.getSelection();
        if (sel && sel.rangeCount && inEditable(sel.anchorNode)) {
            range = sel.getRangeAt(0);
        } else if (this.savedSelection && inEditable(this.savedSelection.startContainer)) {
            range = this.savedSelection;
        } else if (this._tableSelRange && inEditable(this._tableSelRange.startContainer)) {
            range = this._tableSelRange;
        }
        if (!range) return '';
        let node = range.startContainer;
        if (!range.collapsed && node) {
            const startEl = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
            const root = startEl && startEl.closest ? startEl.closest('.text-content, .slide-table-cell') : null;
            if (root) {
                const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
                let n;
                while ((n = walker.nextNode())) {
                    if (n.nodeValue && n.nodeValue.length && (range.intersectsNode ? range.intersectsNode(n) : true)) { node = n; break; }
                }
            }
        }
        if (!node) return '';
        const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
        if (!el) return '';
        return String(window.getComputedStyle(el)[prop] || '');
    }

    _normFontStack(value) {
        return String(value || '').toLowerCase().replace(/["']/g, '').replace(/\s*,\s*/g, ',').trim();
    }

    _fontLabelFor(dropdown, stack) {
        const menu = this._ddMenu(dropdown) || dropdown;
        const target = this._normFontStack(stack);
        if (menu && target) {
            for (const item of menu.querySelectorAll('.ms-dropdown-item[data-value]')) {
                if (this._normFontStack(item.dataset.value) === target) {
                    return item.dataset.label || item.dataset.value;
                }
            }
        }
        return stack;
    }

    _selectionTint(prop) {
        if (!this.editingId) return '';
        const host = document.getElementById(`el-${this.editingId}`);
        if (!host) return '';
        const inEditable = (n) => {
            if (!n || !host.contains(n)) return false;
            const e = n.nodeType === Node.ELEMENT_NODE ? n : n.parentElement;
            return !!(e && e.closest && e.closest('.text-content, .slide-table-cell'));
        };
        let range = null;
        const sel = window.getSelection();
        if (sel && sel.rangeCount && inEditable(sel.anchorNode)) {
            range = sel.getRangeAt(0);
        } else if (this.savedSelection && inEditable(this.savedSelection.startContainer)) {
            range = this.savedSelection;
        } else if (this._tableSelRange && inEditable(this._tableSelRange.startContainer)) {
            range = this._tableSelRange;
        }
        if (!range) return '';
        const startEl = range.startContainer && range.startContainer.nodeType === Node.ELEMENT_NODE
            ? range.startContainer : (range.startContainer ? range.startContainer.parentElement : null);
        const content = startEl && startEl.closest ? startEl.closest('.text-content, .slide-table-cell') : null;
        if (!content) return '';

        let nodes = [];
        const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT, null);
        let n;
        while ((n = walker.nextNode())) {
            if (!n.nodeValue || !n.nodeValue.length) continue;
            if (range.intersectsNode ? range.intersectsNode(n) : true) nodes.push(n);
            if (nodes.length >= 60) break;
        }
        if (!nodes.length) nodes = [range.startContainer];

        let first = '';
        for (const node of nodes) {
            const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
            if (!el) continue;
            const raw = String(window.getComputedStyle(el)[prop] || '').trim().toLowerCase();
            if (!first) first = raw;
            else if (raw !== first) return '';
        }
        if (!first || first === 'rgba(0, 0, 0, 0)' || first === 'transparent') return '';
        return normalizeCssColor(first) || first;
    }

    _syncColorDropdown(dd, current) {
        if (!dd) return;
        const btn = dd.querySelector('.ms-dropdown-btn');
        if (!btn) return;
        const swatch = btn.querySelector('.color-preview');
        const label = btn.querySelector('.dropdown-value');

        if (!dd.hasAttribute('data-rest-label')) {
            dd.setAttribute('data-rest-label', label ? label.textContent : '');
            dd.setAttribute('data-rest-bg', swatch ? swatch.style.background : '');
            dd.setAttribute('data-rest-border', swatch ? swatch.style.border : '');
        }
        const menu = this._ddMenu(dd) || dd;
        const items = menu.querySelectorAll('.ms-dropdown-item[data-value]');
        const cur = normalizeCssColor(current);
        let match = null;
        for (const item of items) {
            const v = normalizeCssColor(item.dataset.value);
            if (v && cur && v.toLowerCase() === cur.toLowerCase()) { match = item; break; }
        }
        dd.setAttribute('data-current', match ? cur : '');
        if (match) {
            const raw = match.dataset.value;
            if (swatch) { swatch.style.background = raw === 'transparent' ? 'transparent' : raw; swatch.style.border = ''; }
            if (label) label.textContent = match.dataset.label || '';
            return;
        }
        if (current) {
            if (swatch) { swatch.style.background = cur || current; swatch.style.border = ''; }
            if (label) label.textContent = dd.getAttribute('data-rest-label') || label.textContent;
            return;
        }
        if (swatch) {
            swatch.style.background = dd.getAttribute('data-rest-bg') || '';
            swatch.style.border = dd.getAttribute('data-rest-border') || '';
        }
        if (label) label.textContent = dd.getAttribute('data-rest-label') || label.textContent;
    }

    _wireCustomColorItem(dd, prop) {
        if (!dd) return;
        const item = dd.querySelector('[data-action="custom-color"]');
        if (!item) return;
        item.addEventListener('mousedown', e => { e.preventDefault(); e.stopPropagation(); });
        item.addEventListener('click', e => {
            e.preventDefault();
            e.stopPropagation();
            this._closePortal(false);
            const el = this.getElement(this.editingId || this.selectedId);
            let initial = prop === 'color' ? (el && el.color) : (el && el.highlight);
            initial = normalizeHexInput(initial) || (prop === 'color' ? '#000000' : '#FFFF00');
            this.openCustomColorPicker(initial, hex => {
                this.applyTextFormat(prop, hex);
                const target = document.getElementById(prop === 'color' ? 'fontColorDropdown' : 'highlightColorDropdown');
                if (target) this._syncColorDropdown(target, hex);
                this.updateRibbonState();
            });
        });
    }

    
    setupCustomColorPicker() {
        if (this._ccState) return;
        const state = this._ccState = { h: 0, s: 0, v: 0, oldHex: '#000000', apply: null };
        const $ = id => document.getElementById(id);
        const sv = $('ccSaturationValue'), hue = $('ccHue'), modal = $('customColorModal');
        if (!sv || !hue || !modal) { this._ccState = null; return; }
        const clamp01 = n => Math.max(0, Math.min(1, n));

        const currentHex = () => {
            const rgb = hsvToRgb(state.h, state.s, state.v);
            return rgbToHexColor(rgb.r, rgb.g, rgb.b);
        };

        const render = (source) => {
            const svThumb = $('ccSvThumb'), hueThumb = $('ccHueThumb');
            const previewNew = $('ccPreviewNew'), previewOld = $('ccPreviewOld');
            if (!svThumb || !hueThumb || !previewNew || !previewOld) return;
            const hex = currentHex();
            sv.style.backgroundColor = 'hsl(' + Math.round(state.h) + ', 100%, 50%)';
            svThumb.style.left = 'calc(9px + ' + state.s + ' * (100% - 18px))';
            svThumb.style.top = 'calc(9px + ' + (1 - state.v) + ' * (100% - 18px))';
            hueThumb.style.left = 'calc(8px + ' + (state.h / 360) + ' * (100% - 16px))';
            hueThumb.style.top = '50%';
            previewNew.style.background = hex;
            previewOld.style.background = state.oldHex;
            sv.setAttribute('aria-valuetext', hex);
            hue.setAttribute('aria-valuetext', Math.round(state.h) + ' degrees');
            if (source !== 'hex') { const hexEl = $('ccHex'); if (hexEl) hexEl.value = hex; }
            if (source !== 'rgb') {
                const rgb = hsvToRgb(state.h, state.s, state.v);
                const rEl = $('ccR'), gEl = $('ccG'), bEl = $('ccB');
                if (rEl) rEl.value = rgb.r;
                if (gEl) gEl.value = rgb.g;
                if (bEl) bEl.value = rgb.b;
            }
        };
        this._ccRender = render;

        const drag = (area, onMove) => {
            area.addEventListener('pointerdown', e => {
                e.preventDefault();
                try { area.setPointerCapture(e.pointerId); } catch (err) {}
                onMove(e);
                const move = ev => onMove(ev);
                const up = () => {
                    area.removeEventListener('pointermove', move);
                    area.removeEventListener('pointerup', up);
                    area.removeEventListener('pointercancel', up);
                };
                area.addEventListener('pointermove', move);
                area.addEventListener('pointerup', up);
                area.addEventListener('pointercancel', up);
            });
        };

        drag(sv, e => {
            const rect = sv.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            state.s = clamp01((e.clientX - rect.left) / rect.width);
            state.v = clamp01(1 - (e.clientY - rect.top) / rect.height);
            render('');
        });
        drag(hue, e => {
            const rect = hue.getBoundingClientRect();
            if (!rect.width) return;
            state.h = clamp01((e.clientX - rect.left) / rect.width) * 360;
            render('');
        });

        sv.addEventListener('keydown', e => {
            const step = e.shiftKey ? 0.1 : 0.01;
            if (e.key === 'ArrowLeft') state.s = clamp01(state.s - step);
            else if (e.key === 'ArrowRight') state.s = clamp01(state.s + step);
            else if (e.key === 'ArrowUp') state.v = clamp01(state.v + step);
            else if (e.key === 'ArrowDown') state.v = clamp01(state.v - step);
            else return;
            e.preventDefault();
            render('');
        });
        hue.addEventListener('keydown', e => {
            const step = e.shiftKey ? 10 : 1;
            if (e.key === 'ArrowLeft') state.h = (state.h - step + 360) % 360;
            else if (e.key === 'ArrowRight') state.h = (state.h + step) % 360;
            else return;
            e.preventDefault();
            render('');
        });

        const hexEl = $('ccHex');
        if (hexEl) {
            hexEl.addEventListener('input', () => {
                const hex = normalizeHexInput(hexEl.value);
                if (!hex) return;
                const rgb = hexToRgbColor(hex);
                const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
                state.h = hsv.h; state.s = hsv.s; state.v = hsv.v;
                render('hex');
            });
            hexEl.addEventListener('blur', () => {
                const hex = normalizeHexInput(hexEl.value);
                hexEl.value = hex || currentHex();
            });
        }

        ['ccR', 'ccG', 'ccB'].forEach(id => {
            const el = $(id);
            if (!el) return;
            el.addEventListener('input', () => {
                const channel = cid => {
                    const n = parseInt($(cid) ? $(cid).value : '0', 10);
                    if (isNaN(n)) return 0;
                    return Math.max(0, Math.min(255, n));
                };
                const hsv = rgbToHsv(channel('ccR'), channel('ccG'), channel('ccB'));
                state.h = hsv.h; state.s = hsv.s; state.v = hsv.v;
                render('rgb');
            });
            el.addEventListener('blur', () => render(''));
        });

        $('ccApply')?.addEventListener('click', () => this.applyCustomColor());
        $('ccCancel')?.addEventListener('click', () => this.closeCustomColorPicker());

        modal.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                e.preventDefault();
                this.closeCustomColorPicker();
            } else if (e.key === 'Enter' && e.target && e.target.classList && e.target.classList.contains('cc-input')) {
                e.preventDefault();
                this.applyCustomColor();
            }
        });
    }

    openCustomColorPicker(initialHex, applyFn) {
        this.setupCustomColorPicker();
        if (!this._ccState) return;
        const rgb = hexToRgbColor(initialHex) || { r: 0, g: 0, b: 0 };
        const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
        this._ccState.h = hsv.h;
        this._ccState.s = hsv.s;
        this._ccState.v = hsv.v;
        this._ccState.oldHex = rgbToHexColor(rgb.r, rgb.g, rgb.b);
        this._ccState.apply = applyFn;
        this._ccRender('');
        document.getElementById('customColorModal')?.classList.add('show');
        setTimeout(() => {
            const hexEl = document.getElementById('ccHex');
            if (hexEl) { hexEl.focus(); hexEl.select(); }
        }, 90);
    }

    closeCustomColorPicker() {
        const modal = document.getElementById('customColorModal');
        if (modal) {
            modal.classList.add('closing');
            setTimeout(() => { modal.classList.remove('show'); modal.classList.remove('closing'); }, 230);
        }
    }

    applyCustomColor() {
        if (!this._ccState) return;
        const rgb = hsvToRgb(this._ccState.h, this._ccState.s, this._ccState.v);
        const hex = rgbToHexColor(rgb.r, rgb.g, rgb.b);
        const fn = this._ccState.apply;
        this.closeCustomColorPicker();
        if (fn) { try { fn(hex); } catch (e) {} }
    }

    
    setupRibbonTabs() {
        const tabs = document.querySelectorAll('.ribbon-tab[data-tab]');
        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                this._switchTab(tab.dataset.tab);
            });
        });
        
        
        
        
        
        
        requestAnimationFrame(() => requestAnimationFrame(() => this._updateRibbonTabIndicator()));
        if (!this._viewportResizeBound) {
            this._viewportResizeBound = true;
            const relayout = () => this._scheduleResponsiveLayout();
            window.addEventListener('resize', relayout, { passive: true });
            window.addEventListener('orientationchange', relayout, { passive: true });
            if (window.visualViewport) {
                window.visualViewport.addEventListener('resize', relayout, { passive: true });
            }
        }
        
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => this._updateRibbonTabIndicator());
        }
        if (window.ResizeObserver) {
            try {
                const strip = document.getElementById('mainRibbonTabs');
                if (strip) {
                    const ro = new ResizeObserver(() => { try { this._updateRibbonTabIndicator(); } catch (_) {} });
                    ro.observe(strip);
                    tabs.forEach(t => { try { ro.observe(t); } catch (_) {} });
                }
            } catch (_) {}
        }
        
        
        this._setupRulerObserver();
    }

    
    
    
    
    
    
    
    
    
    
    
    
    _switchTab(target) {
        const tabs = document.querySelectorAll('.ribbon-tab[data-tab]');
        const targetTab = document.querySelector(`.ribbon-tab[data-tab="${target}"]`);
        if (!targetTab) return;
        const seq = (this._tabSwitchSeq = (this._tabSwitchSeq || 0) + 1);

        if (target === 'file') {
            const actives = Array.from(document.querySelectorAll('.ribbon-panel.active'));
            actives.forEach(p => p.classList.remove('active'));
            const firstActive = actives[0] || null;
            if (firstActive) {
                firstActive.classList.add('blur-out');
                firstActive.addEventListener('transitionend', function handler() {
                    firstActive.removeEventListener('transitionend', handler);
                    firstActive.classList.remove('blur-out');
                });
            }
            tabs.forEach(t => t.classList.toggle('active', t === targetTab));
            if (this.pres) {
                this.openFileModal();
            } else {
                this.showWelcomeScreen(true);
            }
            this._activeTab = target;
            this._closePortal(false);
            this._updateRibbonTabIndicator();
            return;
        }

        const targetPanel = document.querySelector(`.ribbon-panel[data-panel="${target}"]`);
        const actives = Array.from(document.querySelectorAll('.ribbon-panel.active'));

        if (actives.length === 1 && actives[0] === targetPanel) {
            this._activeTab = target;
            this._updateRibbonTabIndicator();
            return;
        }

        tabs.forEach(t => t.classList.toggle('active', t === targetTab));
        this._activeTab = target;
        this._updateRibbonTabIndicator();

        const doSwitch = () => {
            if (seq !== this._tabSwitchSeq) return;
            document.querySelectorAll('.ribbon-panel.active, .ribbon-panel.blur-out').forEach(p => {
                p.classList.remove('active');
                p.classList.remove('blur-out');
            });
            if (targetPanel) targetPanel.classList.add('active');
            this._closePortal(false);
        };

        const currentPanel = actives[0] || document.querySelector('.ribbon-panel.blur-out');

        if (currentPanel && currentPanel !== targetPanel) {
            currentPanel.classList.add('blur-out');
            currentPanel.classList.remove('active');

            const onBlurred = () => {
                currentPanel.removeEventListener('transitionend', onBlurred);
                doSwitch();
            };
            currentPanel.addEventListener('transitionend', onBlurred);

            setTimeout(() => {
                if (seq === this._tabSwitchSeq && currentPanel.classList.contains('blur-out')) {
                    doSwitch();
                }
            }, 220);
        } else {
            doSwitch();
        }
    }

    
    
    
    
    _updateRibbonTabIndicator() {
        const indicator = document.getElementById('ribbonTabIndicator');
        if (!indicator) return;
        const activeTab = document.querySelector('.ribbon-tab.active');
        const rect = activeTab ? activeTab.getBoundingClientRect() : null;
        if (!activeTab || activeTab.hidden || !rect || !rect.width) {
            indicator.classList.remove('visible');
            indicator.style.width = '0px';
            indicator.style.transform = 'translateX(0px)';
            return;
        }
        const left = activeTab.offsetLeft;
        const width = activeTab.offsetWidth;
        indicator.style.width = `${width}px`;
        indicator.style.transform = `translateX(${left}px)`;
        indicator.classList.add('visible');
    }

    
    
    
    static TRANSITIONS = [
        
        { value: 'none',         label: 'None',         category: 'Subtle',   preview: '#ffffff' },
        { value: 'fade',         label: 'Fade',         category: 'Subtle',   preview: 'linear-gradient(90deg,#fff,#aaa)' },
        { value: 'push',         label: 'Push',         category: 'Subtle',   preview: 'linear-gradient(90deg,#f97316 50%,#fff 50%)' },
        { value: 'wipe',         label: 'Wipe',         category: 'Subtle',   preview: 'linear-gradient(90deg,#fff 30%,#f97316 30%)' },
        { value: 'split',        label: 'Split',        category: 'Subtle',   preview: 'linear-gradient(135deg,#f97316 50%,#fff 50%)' },
        { value: 'reveal',       label: 'Reveal',       category: 'Subtle',   preview: 'radial-gradient(circle at center,#fff 50%,#f97316 51%)' },
        { value: 'cut',          label: 'Cut',          category: 'Subtle',   preview: 'repeating-linear-gradient(90deg,#fff 0 10px,#f97316 10px 11px)' },
        { value: 'cover',        label: 'Cover',        category: 'Subtle',   preview: 'radial-gradient(circle at center,#f97316 40%,#fff 41%)' },
        { value: 'uncover',      label: 'Uncover',      category: 'Subtle',   preview: 'linear-gradient(0deg,#f97316 30%,#fff 30%)' },
        { value: 'random-bars',  label: 'Random Bars',  category: 'Subtle',   preview: 'repeating-linear-gradient(90deg,#f97316 0 6%,#fff 6% 12%)' },
        { value: 'shape',        label: 'Shape',        category: 'Subtle',   preview: 'linear-gradient(45deg,#f97316 50%,#fff 50%)' },
        { value: 'blinds',       label: 'Blinds',       category: 'Subtle',   preview: 'repeating-linear-gradient(0deg,#f97316 0 8%,#fff 8% 16%)' },

        
        { value: 'morph',        label: 'Morph',        category: 'Exciting', preview: 'radial-gradient(circle at 25% 30%,#f97316 0 18%,transparent 19%),radial-gradient(circle at 75% 70%,#fff 0 18%,#f97316 19%)' },
        { value: 'fade-black',   label: 'Fade Black',   category: 'Exciting', preview: 'linear-gradient(90deg,#fff,#000)' },
        { value: 'zoom',         label: 'Zoom',         category: 'Exciting', preview: 'radial-gradient(circle,#f97316 30%,#fff)' },
        { value: 'cube',         label: 'Cube',         category: 'Exciting', preview: 'linear-gradient(135deg,#f97316,#c2410c)' },
        { value: 'flip',         label: 'Flip',         category: 'Exciting', preview: 'linear-gradient(90deg,#f97316,#fff)' },
        { value: 'gallery',      label: 'Gallery',      category: 'Exciting', preview: 'linear-gradient(180deg,#f97316 60%,#fff)' },
        { value: 'vortex',       label: 'Vortex',       category: 'Exciting', preview: 'conic-gradient(from 0deg,#f97316,#fff,#f97316)' },
        { value: 'newsflash',    label: 'Newsflash',    category: 'Exciting', preview: 'linear-gradient(135deg,#fbbf24 0 50%,#fff 50%)' },
        { value: 'honeycomb',    label: 'Honeycomb',    category: 'Exciting', preview: 'radial-gradient(circle at 50% 50%,#f97316 20%,#fff 21%,#fff 40%,#f97316 41%)' },
        { value: 'glitch',       label: 'Glitch',       category: 'Exciting', preview: 'repeating-linear-gradient(0deg,#ff0000 0 2px,#00ff00 2px 4px,#0000ff 4px 6px)' },
        { value: 'dissolve',     label: 'Dissolve',     category: 'Exciting', preview: 'radial-gradient(circle at 30% 30%,#f97316 10%,#fff 11%,#fff 30%,#f97316 31%)' },
        { value: 'checkerboard', label: 'Checkerboard', category: 'Exciting', preview: 'repeating-conic-gradient(#f97316 0% 25%,#fff 0% 50%)' },
        { value: 'clock',        label: 'Clock',        category: 'Exciting', preview: 'conic-gradient(from 0deg,#f97316 0deg 90deg,#fff 90deg 360deg)' },
        { value: 'ripple',       label: 'Ripple',       category: 'Exciting', preview: 'radial-gradient(circle,#fff 30%,#f97316 31%,#f97316 40%,#fff 41%)' },
        { value: 'doors',        label: 'Doors',        category: 'Exciting', preview: 'linear-gradient(90deg,#fff 48%,#f97316 48% 52%,#fff 52%)' },
        { value: 'switch',       label: 'Switch',       category: 'Exciting', preview: 'linear-gradient(180deg,#f97316 50%,#fff 50%)' },
        { value: 'curtains',     label: 'Curtains',     category: 'Exciting', preview: 'linear-gradient(0deg,#fff 48%,#f97316 48% 52%,#fff 52%)' },
        { value: 'fracture',     label: 'Fracture',     category: 'Exciting', preview: 'linear-gradient(45deg,#f97316 30%,#fff 30% 70%,#f97316 70%)' },
        { value: 'peel-off',     label: 'Peel Off',     category: 'Exciting', preview: 'linear-gradient(135deg,#fff 30%,#f97316 30%)' },
        { value: 'glitter',      label: 'Glitter',      category: 'Exciting', preview: 'radial-gradient(circle at 20% 30%,#fbbf24 8%,transparent 9%),radial-gradient(circle at 70% 60%,#fbbf24 8%,transparent 9%),#fff' },
        { value: 'comb',         label: 'Comb',         category: 'Exciting', preview: 'repeating-linear-gradient(0deg,#f97316 0 4%,#fff 4% 8%)' },

        
        { value: 'pan',          label: 'Pan',          category: 'Dynamic',  preview: 'linear-gradient(90deg,#f97316 30%,#fff 30%)' },
        { value: 'rotate',       label: 'Rotate',       category: 'Dynamic',  preview: 'conic-gradient(from 45deg,#f97316 0 90deg,#fff 90deg)' },
        { value: 'orbit',        label: 'Orbit',        category: 'Dynamic',  preview: 'radial-gradient(circle at 30% 30%,#f97316 30%,#fff 31%)' },
        { value: 'fly-through',  label: 'Fly Through',  category: 'Dynamic',  preview: 'radial-gradient(circle,#fff 30%,#f97316 31%)' },
        { value: 'conveyor',     label: 'Conveyor',     category: 'Dynamic',  preview: 'repeating-linear-gradient(90deg,#f97316 0 10px,#fff 10px 12px)' },
    ];

    setupTransitionsTab() {
        
        
        
        
        
        
        const row = document.getElementById('transitionThumbnailRow');
        if (row) {
            row.innerHTML = '';
            const RIBBON_COUNT = 6;
            const popular = SlidesApp.TRANSITIONS.slice(0, RIBBON_COUNT);
            popular.forEach(tr => {
                row.appendChild(this._buildTransitionThumb(tr));
            });
        }

        
        
        
        const gallery = document.getElementById('transitionGalleryMenu');
        if (gallery) {
            gallery.innerHTML = '';
            const categories = ['Subtle', 'Exciting', 'Dynamic'];
            const catLabel = c => c === 'Dynamic' ? 'Dynamic Content' : c;
            categories.forEach(cat => {
                const items = SlidesApp.TRANSITIONS.filter(tr => tr.category === cat);
                if (items.length === 0) return;

                const header = document.createElement('div');
                header.className = 'transition-category-header';
                header.textContent = catLabel(cat);
                gallery.appendChild(header);

                const grid = document.createElement('div');
                grid.className = 'transition-gallery-grid';
                items.forEach(tr => {
                    grid.appendChild(this._buildTransitionThumb(tr));
                });
                gallery.appendChild(grid);
            });
        }

        
        
        this._refreshTransitionHighlight();

        
        
        
        
        
        
        
        
        
        
        
        
        
        this._wireTransitionTimingPanel();

        
        document.getElementById('applyTransitionAllBtn')?.addEventListener('click', () => {
            if (!this.pres || this.pres.slides.length === 0) return;
            const current = this.pres.slides[this.slideIdx]?.transition ||
                { type: 'none', duration: 0.7, onClick: true, autoAfter: false, afterSec: 5 };
            this.pres.slides.forEach(s => { s.transition = { ...current }; });
            this.scheduleSave();
            
            
            
            this._syncTransitionTimingUI?.();
            this.showToast(`Applied "${current.type}" transition to all slides.`);
        });

        
        document.getElementById('previewTransitionBtn')?.addEventListener('click', () => {
            this.previewTransition();
        });

        
        
        
        
        this._syncTransitionTimingUI();
    }

    
    
    
    
    
    _wireTransitionTimingPanel() {
        const durInput = document.getElementById('transitionDuration');
        const afterSec = document.getElementById('transitionAfterSec');
        const afterField = document.getElementById('transitionAfterField');
        const toggle = document.getElementById('transitionTriggerToggle');

        
        
        
        
        
        document.querySelectorAll('.tr-num-step').forEach(btn => {
            
            if (btn.__trBound) return;
            btn.__trBound = true;
            btn.addEventListener('click', () => {
                const target = document.getElementById(btn.dataset.target);
                if (!target || target.disabled) return;
                const step = parseFloat(btn.dataset.step) || 0;
                const min = parseFloat(target.min);
                const max = parseFloat(target.max);
                let val = parseFloat(target.value) || 0;
                val = val + step;
                if (!Number.isNaN(min)) val = Math.max(min, val);
                if (!Number.isNaN(max)) val = Math.min(max, val);
                
                if (step % 1 !== 0) val = Math.round(val * 10) / 10;
                target.value = val;
                target.dispatchEvent(new Event('change', { bubbles: true }));
            });
        });

        
        if (durInput && !durInput.__trBound) {
            durInput.__trBound = true;
            durInput.addEventListener('change', () => {
                let v = parseFloat(durInput.value);
                if (!Number.isFinite(v) || v <= 0) v = 0.7;
                v = Math.min(10, Math.max(0.1, Math.round(v * 10) / 10));
                durInput.value = v;
                this.updateTransitionTiming({ duration: v });
            });
        }

        
        if (afterSec && !afterSec.__trBound) {
            afterSec.__trBound = true;
            afterSec.addEventListener('change', () => {
                let v = parseFloat(afterSec.value);
                if (!Number.isFinite(v) || v <= 0) v = 5;
                v = Math.min(600, Math.max(1, Math.round(v)));
                afterSec.value = v;
                
                
                
                const autoAfter = this._triggerPillState('autoAfter');
                this.updateTransitionTiming({ autoAfter, afterSec: v });
            });
        }

        
        
        
        
        if (toggle && !toggle.__trBound) {
            toggle.__trBound = true;
            toggle.querySelectorAll('.tr-trigger-pill').forEach(pill => {
                pill.addEventListener('click', () => {
                    const key = pill.dataset.trigger; 
                    const next = !(pill.getAttribute('aria-pressed') === 'true');
                    pill.setAttribute('aria-pressed', String(next));
                    
                    
                    if (key === 'autoAfter') {
                        if (afterSec) afterSec.disabled = !next;
                        if (afterField) afterField.classList.toggle('disabled', !next);
                    }
                    this.updateTransitionTiming({ [key]: next });
                });
            });
        }
    }

    
    _triggerPillState(key) {
        const pill = document.querySelector(`.tr-trigger-pill[data-trigger="${key}"]`);
        return pill ? pill.getAttribute('aria-pressed') === 'true' : false;
    }

    
    
    
    
    
    
    
    _syncTransitionTimingUI() {
        const slide = this.pres?.slides?.[this.slideIdx];
        const t = slide?.transition || { type: 'none', duration: 0.7, onClick: true, autoAfter: false, afterSec: 5 };

        const durInput = document.getElementById('transitionDuration');
        if (durInput) durInput.value = Number.isFinite(t.duration) ? t.duration : 0.7;

        const afterSec = document.getElementById('transitionAfterSec');
        const afterField = document.getElementById('transitionAfterField');
        if (afterSec) afterSec.value = Number.isFinite(t.afterSec) ? t.afterSec : 5;
        const afterOn = !!t.autoAfter;
        if (afterSec) afterSec.disabled = !afterOn;
        if (afterField) afterField.classList.toggle('disabled', !afterOn);

        const onClickPill = document.querySelector('.tr-trigger-pill[data-trigger="onClick"]');
        const afterPill = document.querySelector('.tr-trigger-pill[data-trigger="autoAfter"]');
        
        
        const onClickOn = t.onClick !== undefined ? !!t.onClick : true;
        if (onClickPill) onClickPill.setAttribute('aria-pressed', String(onClickOn));
        if (afterPill)   afterPill.setAttribute('aria-pressed', String(afterOn));
    }

    
    
    
    
    _buildTransitionThumb(tr) {
        const btn = document.createElement('button');
        btn.className = 'transition-thumb';
        btn.dataset.value = tr.value;
        btn.title = tr.label;
        btn.innerHTML = `
            <div class="tr-thumb-preview" style="background:${tr.preview};"></div>
            <span class="tr-thumb-label">${tr.label}</span>
        `;
        btn.addEventListener('click', () => {
            this._closePortal(false);
            this.applyTransition(tr.value);
            this._refreshTransitionHighlight();
        });
        return btn;
    }

    
    
    
    
    
    _refreshTransitionHighlight() {
        const current = this.pres?.slides?.[this.slideIdx]?.transition?.type || 'none';
        document.querySelectorAll('.transition-thumb').forEach(o => {
            o.classList.toggle('active', o.dataset.value === current);
        });
        
        
        const labelEl = document.getElementById('transitionLabel');
        if (labelEl) {
            labelEl.textContent = current === 'none' ? 'None' :
                (SlidesApp.TRANSITIONS.find(t => t.value === current)?.label || current);
        }
    }

    applyTransition(type) {
        if (!this.pres) return;
        const slide = this.pres.slides[this.slideIdx];
        if (!slide) return;
        
        
        
        
        
        
        
        
        slide.transition = { ...(slide.transition || {}), type };
        
        
        
        
        
        this._refreshTransitionHighlight?.();
        
        
        
        
        
        
        this._syncTransitionTimingUI?.();
        this.scheduleSave();
        
        
        
        
        
        
        
        if (type && type !== 'none' && type !== 'morph') {
            this.previewTransition();
        }
    }

    
    
    
    
    
    
    
    
    
    
    
    
    _runTransitionClass(container, cls, durationSec) {
        if (!container) return;
        
        
        
        
        if (this._trAnimTimer) {
            clearTimeout(this._trAnimTimer);
            this._trAnimTimer = null;
        }
        
        
        
        
        
        
        if (this._morphAnimTimer) {
            clearTimeout(this._morphAnimTimer);
            this._morphAnimTimer = null;
        }
        
        
        const prevClasses = Array.from(container.classList).filter(c =>
            c.startsWith('tr-') || c === 'fade-in' ||
            c === 'slide-in-right' || c === 'slide-in-left'
        );
        prevClasses.forEach(c => container.classList.remove(c));
        
        
        
        
        void container.offsetWidth;
        container.classList.add(cls);
        
        const durMs = Math.ceil((durationSec || 0.7) * 1000) + 50;
        
        
        
        
        const onEnd = () => {
            container.removeEventListener('animationend', onEnd);
            container.classList.remove(cls);
            if (this._trAnimTimer) {
                clearTimeout(this._trAnimTimer);
                this._trAnimTimer = null;
            }
        };
        container.addEventListener('animationend', onEnd, { once: true });
        this._trAnimTimer = setTimeout(() => {
            container.removeEventListener('animationend', onEnd);
            container.classList.remove(cls);
            this._trAnimTimer = null;
        }, durMs);
    }

    updateTransitionTiming(opts) {
        if (!this.pres) return;
        const slide = this.pres.slides[this.slideIdx];
        if (!slide) return;
        slide.transition = { ...(slide.transition || { type: 'none', duration: 0.7, onClick: true }), ...opts };
        this.scheduleSave();
    }

    previewTransition() {
        if (!this.pres) return;
        const slide = this.pres.slides[this.slideIdx];
        if (!slide) return;
        const type = slide.transition?.type || 'none';
        if (type === 'none') { this.showToast('No transition selected.'); return; }

        
        
        
        
        
        
        
        
        const container = this.isPresenting
            ? document.getElementById('presentSlide')
            : document.getElementById('slideCanvas');
        if (!container) return;
        const trDur = slide.transition?.duration || 0.7;
        
        
        
        
        container.style.setProperty('--tr-duration', `${trDur}s`);

        
        
        
        
        
        if (type === 'morph') {
            const idx = this.isPresenting ? this.presentIdx : this.slideIdx;
            const prevIdx = idx > 0 ? idx - 1 : (this.pres.slides.length - 1);
            const prevSlide = this.pres.slides[prevIdx];
            if (!prevSlide || prevSlide === slide) {
                this.showToast('Add another slide to preview Morph.');
                return;
            }
            if (!this.isPresenting) {
                this._runTransitionClass(container, 'tr-morph-in', trDur);
                this.showToast('Morph is best previewed in Present mode (press F5).');
                return;
            }
            this._applyMorphTransition(container, slide, prevSlide, trDur);
            return;
        }

        
        
        
        
        
        this._runTransitionClass(container, `tr-${type}-in`, trDur);
    }

    
    
    
    
    
    
    
    
    
    
    
    _applyMorphTransition(container, newSlide, prevSlide, trDur) {
        
        
        
        
        
        
        
        if (container) {
            container.querySelectorAll('.morph-flip-wrapper').forEach(w => {
                const inner = w.firstChild;
                if (inner && w.parentNode) {
                    
                    
                    
                    if (inner.style) {
                        inner.style.left = '';
                        inner.style.top = '';
                    }
                    w.parentNode.replaceChild(inner, w);
                } else {
                    w.remove();
                }
            });
        }

        
        
        if (this._morphAnimTimer) {
            clearTimeout(this._morphAnimTimer);
            this._morphAnimTimer = null;
        }

        if (!container || !newSlide || !prevSlide || prevSlide === newSlide) {
            
            
            
            
            this._runTransitionClass(container, 'tr-fade-in', trDur || 0.7);
            return;
        }

        const dur = trDur || 0.7;
        const animMs = Math.ceil(dur * 1000) + 50;

        
        
        const sigOf = (el) => {
            if (!el) return '?::';
            if (el.type === 'text')  return `t::${(el.html || '').slice(0, 200)}`;
            if (el.type === 'image') return `i::${el.src}`;
            if (el.type === 'shape') return `s::${el.shape}::${el.fill || ''}::${el.stroke || ''}`;
            if (el.type === 'video') return `v::${el.src}`;
            if (el.type === 'audio') return `a::${el.src}`;
            return `?::${el.type}`;
        };

        
        
        const prevMap = new Map();
        prevSlide.elements.forEach(el => {
            const sig = sigOf(el);
            if (!prevMap.has(sig)) prevMap.set(sig, []);
            prevMap.get(sig).push(el);
        });

        
        
        
        
        const sorted = [...newSlide.elements].sort((a, b) => (a.z || 1) - (b.z || 1));
        const numElements = sorted.length;
        const childEls = Array.from(container.children).slice(0, numElements);

        
        
        
        
        
        
        
        

        
        
        
        
        
        
        const unwrapCallbacks = [];

        childEls.forEach((child, i) => {
            const newEl = sorted[i];
            if (!newEl) return;

            const sig = sigOf(newEl);
            const queue = prevMap.get(sig);
            const prevEl = queue && queue.length > 0 ? queue.shift() : null;

            const posChanged = prevEl && (
                prevEl.x !== newEl.x || prevEl.y !== newEl.y ||
                prevEl.w !== newEl.w || prevEl.h !== newEl.h
            );

            if (prevEl && posChanged) {
                
                const dx = prevEl.x - newEl.x;
                const dy = prevEl.y - newEl.y;
                const sx = (newEl.w > 0) ? (prevEl.w / newEl.w) : 1;
                const sy = (newEl.h > 0) ? (prevEl.h / newEl.h) : 1;

                
                
                if (!isFinite(sx) || !isFinite(sy) || sx <= 0 || sy <= 0) {
                    child.style.transition = `opacity ${dur}s ease-out`;
                    child.style.opacity = '0';
                    void child.offsetWidth;
                    child.style.opacity = '1';
                    unwrapCallbacks.push(() => { child.style.transition = ''; child.style.opacity = ''; });
                    return;
                }

                
                
                
                
                
                const wrapper = document.createElement('div');
                wrapper.className = 'morph-flip-wrapper';
                wrapper.style.cssText =
                    `position:absolute;left:${newEl.x}px;top:${newEl.y}px;` +
                    `width:${newEl.w}px;height:${newEl.h}px;` +
                    `z-index:${newEl.z || 1};` +
                    `transform:translate(${dx}px, ${dy}px) scale(${sx}, ${sy});` +
                    `transition:transform ${dur}s cubic-bezier(0.4, 0, 0.2, 1);`;

                
                
                
                container.replaceChild(wrapper, child);
                wrapper.appendChild(child);
                child.style.left = '0';
                child.style.top = '0';

                
                
                void wrapper.offsetWidth;

                
                wrapper.style.transform = 'none';

                
                
                
                
                unwrapCallbacks.push(() => {
                    child.style.left = newEl.x + 'px';
                    child.style.top = newEl.y + 'px';
                    if (wrapper.parentNode === container) {
                        container.replaceChild(child, wrapper);
                    }
                });
            } else if (prevEl) {
                
                
                
                
                
                
            } else {
                
                child.style.transition = `opacity ${dur}s ease-out`;
                child.style.opacity = '0';
                void child.offsetWidth;
                child.style.opacity = '1';
                unwrapCallbacks.push(() => { child.style.transition = ''; child.style.opacity = ''; });
            }
        });

        
        
        
        
        
        
        
        
        this._morphAnimTimer = setTimeout(() => {
            this._morphAnimTimer = null;
            unwrapCallbacks.forEach(cb => {
                try { cb(); } catch (_) {  }
            });
        }, animMs);
    }

    
    static ANIMATIONS = [
        { value: 'appear', label: 'Appear',  icon: '<circle cx="12" cy="12" r="9"/>' },
        { value: 'fade',   label: 'Fade In', icon: '<circle cx="12" cy="12" r="9" stroke-dasharray="3,3"/>' },
        { value: 'fly',    label: 'Fly In',  icon: '<path d="M3 12h18M14 6l6 6-6 6"/>' },
        { value: 'zoom',   label: 'Zoom',    icon: '<circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="9" stroke-dasharray="2,3"/>' },
        { value: 'spin',   label: 'Spin',    icon: '<path d="M12 4v4M12 16v4M4 12h4M16 12h4M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3"/>' },
        { value: 'bounce', label: 'Bounce',  icon: '<path d="M3 18c3-6 6-12 9-6s6 0 9-6"/>' },
    ];

    setupAnimationsTab() {
        const list = document.getElementById('animationListMenu');
        if (!list) return;

        SlidesApp.ANIMATIONS.forEach(anim => {
            const item = document.createElement('div');
            item.className = 'ms-dropdown-item animation-option';
            item.dataset.value = anim.value;
            item.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${anim.icon}</svg><span>${anim.label}</span>`;
            item.addEventListener('click', () => {
                this._closePortal(false);
                this.applyAnimation(anim.value);
            });
            list.appendChild(item);
        });

        
        document.getElementById('animationPaneBtn')?.addEventListener('click', () => this.toggleAnimationPane());
        document.getElementById('apCloseBtn')?.addEventListener('click', () => this.toggleAnimationPane(false));

        
        document.getElementById('apAddBtn')?.addEventListener('click', () => {
            
            if (this._activeTab !== 'animations') {
                this._switchTab('animations');
                
                setTimeout(() => {
                    const dd = document.getElementById('animationDropdown');
                    const ddBtn = dd?.querySelector('.ms-dropdown-btn');
                    if (ddBtn) ddBtn.click();
                }, 250);
            } else {
                
                const dd = document.getElementById('animationDropdown');
                const ddBtn = dd?.querySelector('.ms-dropdown-btn');
                if (ddBtn) ddBtn.click();
            }
        });
        document.getElementById('apPreviewBtn')?.addEventListener('click', () => this.previewAnimations());

        
        
        
        
        const startToggle = document.getElementById('animStartToggle');
        if (startToggle) {
            startToggle.querySelectorAll('.anim-start-pill').forEach(pill => {
                pill.addEventListener('click', () => {
                    
                    startToggle.querySelectorAll('.anim-start-pill').forEach(p => p.setAttribute('aria-pressed', 'false'));
                    pill.setAttribute('aria-pressed', 'true');
                    const v = pill.dataset.start; 
                    this.updateAnimationTiming({ start: v });
                });
            });
        }

        
        const durInput = document.getElementById('animDuration');
        durInput?.addEventListener('change', () => {
            let v = parseFloat(durInput.value);
            if (!Number.isFinite(v) || v <= 0) v = 0.5;
            v = Math.min(10, Math.max(0.1, Math.round(v * 10) / 10));
            durInput.value = v;
            this.updateAnimationTiming({ duration: v });
        });

        
        const delayInput = document.getElementById('animDelay');
        delayInput?.addEventListener('change', () => {
            let v = parseFloat(delayInput.value);
            if (!Number.isFinite(v) || v < 0) v = 0;
            v = Math.min(60, Math.max(0, Math.round(v * 10) / 10));
            delayInput.value = v;
            this.updateAnimationTiming({ delay: v });
        });

        
        
        
        
        
        
        

        
        
        this._syncAnimationTimingUI?.();
    }

    applyAnimation(type) {
        if (!this.pres) return;
        const slide = this.pres.slides[this.slideIdx];
        if (!slide) return;
        if (!this.selectedId) { this.showToast('Select an element first to animate.'); return; }
        slide.animations = slide.animations || [];
        slide.animations.push({
            id: uid(),
            elementId: this.selectedId,
            type,
            start: 'click',
            duration: 0.5,
        });
        this.scheduleSave();
        this.renderAnimationPane();
        this._syncAnimationTimingUI?.();
        this.showToast(`Added "${type}" animation.`);
    }

    updateAnimationTiming(opts) {
        if (!this.pres) return;
        const slide = this.pres.slides[this.slideIdx];
        if (!slide || !slide.animations || slide.animations.length === 0) return;
        Object.assign(slide.animations[slide.animations.length - 1], opts);
        this.scheduleSave();
        this.renderAnimationPane();
        this._syncAnimationTimingUI?.();
    }

    
    
    
    
    
    
    
    _syncAnimationTimingUI() {
        const slide = this.pres?.slides?.[this.slideIdx];
        const anim = slide?.animations?.[slide.animations.length - 1] || null;

        const startToggle = document.getElementById('animStartToggle');
        const durInput = document.getElementById('animDuration');
        const delayInput = document.getElementById('animDelay');

        if (!anim) {
            
            if (startToggle) {
                startToggle.querySelectorAll('.anim-start-pill').forEach(p => p.setAttribute('aria-pressed', 'false'));
                const defaultPill = startToggle.querySelector('.anim-start-pill[data-start="click"]');
                if (defaultPill) defaultPill.setAttribute('aria-pressed', 'true');
            }
            if (durInput) durInput.value = 0.5;
            if (delayInput) delayInput.value = 0;
            return;
        }

        
        const start = anim.start || 'click';
        if (startToggle) {
            startToggle.querySelectorAll('.anim-start-pill').forEach(p => {
                p.setAttribute('aria-pressed', String(p.dataset.start === start));
            });
        }

        
        const dur = Number.isFinite(anim.duration) ? anim.duration : 0.5;
        if (durInput) durInput.value = dur;

        
        const delay = Number.isFinite(anim.delay) ? anim.delay : 0;
        if (delayInput) delayInput.value = delay;
    }

    toggleAnimationPane(force) {
        const pane = document.getElementById('animationPane');
        if (!pane) return;
        const show = force === undefined ? !pane.classList.contains('visible') : force;
        pane.classList.toggle('visible', show);
        
        
        const btn = document.getElementById('animationPaneBtn');
        btn?.classList.toggle('active', show);
        if (show) this.renderAnimationPane();
        
        this._scheduleRulerRender();
        setTimeout(() => this._scheduleRulerRender(), 260);
    }

    renderAnimationPane() {
        const body = document.getElementById('apBody');
        if (!body || !this.pres) return;
        const slide = this.pres.slides[this.slideIdx];
        if (!slide || !slide.animations || slide.animations.length === 0) {
            body.innerHTML = '<div class="ap-empty">No animations on this slide.</div>';
            return;
        }
        body.innerHTML = '';
        slide.animations.forEach((a, i) => {
            const el = this.getElement(a.elementId);
            const elLabel = el ? `${el.type} #${i+1}` : `Element #${i+1}`;
            const animLabel = SlidesApp.ANIMATIONS.find(x => x.value === a.type)?.label || a.type;
            const isSelected = this.selectedId === a.elementId;
            const item = document.createElement('div');
            item.className = 'ap-item' + (isSelected ? ' selected' : '');
            
            const startBadge = a.start === 'with' ? 'W' : a.start === 'after' ? 'A' : '1';
            item.innerHTML = `
                <div style="display:flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:6px;background:${isSelected ? 'rgba(249,115,22,0.15)' : 'rgba(0,0,0,0.04)'};color:${isSelected ? 'var(--ui-accent,#f97316)' : 'rgba(44,62,80,0.6)'};font-size:11px;font-weight:700;flex-shrink:0;">${i + 1}</div>
                <div class="ap-item-info">
                    <div class="ap-item-name">${escapeHtml(elLabel)}</div>
                    <div class="ap-item-anim">
                        <span class="anim-badge">${escapeHtml(animLabel)}</span>
                        <span>${a.start === 'with' ? 'With Prev' : a.start === 'after' ? 'After Prev' : 'On Click'}</span>
                        <span>${(a.duration || 0.5).toFixed(1)}s</span>
                    </div>
                </div>
                <button class="ap-item-remove" title="Remove">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6L6 18"/></svg>
                </button>
            `;
            
            item.addEventListener('click', (e) => {
                if (e.target.closest('.ap-item-remove')) return; 
                this.selectedId = a.elementId;
                this.selectElement?.(a.elementId);
                this.renderAnimationPane();
                this._syncAnimationTimingUI?.();
            });
            item.querySelector('.ap-item-remove').addEventListener('click', (e) => {
                e.stopPropagation();
                slide.animations.splice(i, 1);
                this.scheduleSave();
                this.renderAnimationPane();
                this._syncAnimationTimingUI?.();
            });
            body.appendChild(item);
        });
    }

    
    setupImageFormatTab() {
        
        document.querySelectorAll('#imageFilterDropdown .ms-dropdown-item').forEach(item => {
            item.addEventListener('click', () => {
                this._closePortal(false);
                const preset = item.dataset.filter || 'none';
                const label = document.getElementById('imageFilterLabel');
                if (label) label.textContent = item.dataset.label || 'Original';
                if (this.selectedId) {
                    this._setImageFx(this.selectedId, this._imageFilterPreset(preset));
                }
            });
        });

        
        
        const fxInputs = {
            imgBrightness: 'brightness',
            imgContrast: 'contrast',
            imgSaturation: 'saturate',
            imgHue: 'hue',
        };
        for (const [inputId, fxKey] of Object.entries(fxInputs)) {
            const input = document.getElementById(inputId);
            if (!input || input.__imgFxBound) continue;
            input.__imgFxBound = true;
            input.addEventListener('change', () => {
                const min = parseFloat(input.min);
                const max = parseFloat(input.max);
                let v = parseInt(input.value);
                if (!Number.isFinite(v)) v = 100;
                if (!Number.isNaN(min)) v = Math.max(min, v);
                if (!Number.isNaN(max)) v = Math.min(max, v);
                input.value = v;
                if (this.selectedId) this._setImageFx(this.selectedId, { [fxKey]: v });
            });
        }

        
        document.querySelectorAll('#imageBorderColorDropdown .ms-dropdown-item').forEach(item => {
            item.addEventListener('click', () => {
                this._closePortal(false);
                const color = item.dataset.value;
                const label = document.getElementById('imageBorderWidthLabel');
                if (this.selectedId) {
                    if (color === 'none') {
                        this.updateElement(this.selectedId, { borderColor: '', borderWidth: 0 });
                    } else {
                        const el = this.getElement(this.selectedId);
                        this.updateElement(this.selectedId, { borderColor: color, borderWidth: el?.borderWidth || 2 });
                    }
                }
                this._syncImageFormatControls(this.selectedId ? this.getElement(this.selectedId) : null);
            });
        });

        
        document.querySelectorAll('#imageBorderWidthDropdown .ms-dropdown-item').forEach(item => {
            item.addEventListener('click', () => {
                this._closePortal(false);
                const val = parseInt(item.dataset.value) || 0;
                const el = this.selectedId ? this.getElement(this.selectedId) : null;
                if (this.selectedId) {
                    if (val === 0) {
                        this.updateElement(this.selectedId, { borderWidth: 0, borderColor: '' });
                    } else {
                        this.updateElement(this.selectedId, { borderWidth: val, borderColor: el?.borderColor && el.borderColor !== 'none' ? el.borderColor : '#1a1a1a' });
                    }
                }
                this._syncImageFormatControls(this.selectedId ? this.getElement(this.selectedId) : null);
            });
        });

        
        const opInput = document.getElementById('imageOpacity');
        if (opInput && !opInput.__imgOpBound) {
            opInput.__imgOpBound = true;
            opInput.addEventListener('change', () => {
                const min = parseFloat(opInput.min);
                const max = parseFloat(opInput.max);
                let v = parseInt(opInput.value);
                if (!Number.isFinite(v)) v = 100;
                if (!Number.isNaN(min)) v = Math.max(min, v);
                if (!Number.isNaN(max)) v = Math.min(max, v);
                opInput.value = v;
                if (this.selectedId) this.updateElement(this.selectedId, { opacity: v / 100 });
            });
        }
    }

    
    setupViewTab() {
        
        document.getElementById('zoomInBtn2')?.addEventListener('click', () => this.setZoom(this.scale * 1.1));
        document.getElementById('zoomOutBtn2')?.addEventListener('click', () => this.setZoom(this.scale / 1.1));
        document.getElementById('zoomFitBtn')?.addEventListener('click', () => this.fitZoom());
        document.getElementById('zoom100Btn')?.addEventListener('click', () => this.setZoom(1));

        
        
        document.getElementById('viewNormalBtn')?.addEventListener('click', () => this.switchView('normal'));
        document.getElementById('viewSorterBtn')?.addEventListener('click', () => this.switchView('sorter'));
        document.getElementById('viewNotesBtn')?.addEventListener('click', () => {
            this.toggleNotes();
        });

        
        document.getElementById('toggleRulersBtn')?.addEventListener('click', (e) => {
            document.body.classList.toggle('show-rulers');
            e.currentTarget.classList.toggle('active');
            this.renderRulers();
        });
        document.getElementById('toggleGuidesBtn')?.addEventListener('click', (e) => {
            document.body.classList.toggle('show-guides');
            e.currentTarget.classList.toggle('active');
            const wrapper = document.getElementById('slideCanvasWrapper');
            if (wrapper) wrapper.classList.toggle('show-guides');
        });

        
        document.getElementById('immersiveReaderBtn')?.addEventListener('click', () => this.openImmersiveReader());
    }

    
    setupExtraTabs() {
        
        document.getElementById('fileNewBtn')?.addEventListener('click', () => {
            this.confirmDiscardAndCreate();
        });
        document.getElementById('fileOpenBtn')?.addEventListener('click', () => {
            
            const ws = document.getElementById('welcomeScreen');
            if (ws && ws.parentElement) ws.parentElement.classList.remove('hidden');
            document.getElementById('welcomeScreen')?.scrollIntoView({ behavior: 'smooth' });
            this.showToast('Select a presentation from the list.');
        });
        document.getElementById('fileSaveBtn')?.addEventListener('click', () => {
            this.scheduleSave();
            this.commitSave();
            this.showToast('Saved.');
        });
        document.getElementById('fileSaveAsBtn')?.addEventListener('click', () => {
            const title = prompt('Save presentation as:', (this.pres?.title || 'Untitled Presentation') + ' (Copy)');
            if (title && title.trim()) {
                this.duplicatePresentationAs(title.trim());
            }
        });
        document.getElementById('fileExportPptxBigBtn')?.addEventListener('click', () => { this.exportPPTX(); });
        document.getElementById('fileExportPdfBigBtn')?.addEventListener('click', () => { this.exportPDF(); });

        
        
        document.getElementById('fileModalCloseXBtn')?.addEventListener('click', () => this.closeFileModal());
        
        document.getElementById('fileModal')?.addEventListener('click', (e) => {
            if (e.target.id === 'fileModal') this.closeFileModal();
        });
        
        document.getElementById('fileRenameBtn')?.addEventListener('click', () => {
            const nameInput = document.getElementById('fileModalNameInput');
            if (nameInput) { nameInput.focus(); nameInput.select(); }
        });
        document.getElementById('fileDeleteBtn')?.addEventListener('click', () => {
            if (this._isSharedGuest()) { this.showToast('Only the owner can delete this presentation.'); return; }
            this.closeFileModal();
            if (this.pres) this.confirmDeletePresentation(this.pres.id);
        });
        document.getElementById('fileCloseBtn')?.addEventListener('click', () => {
            this.closeFileModal();
            this.closePresentation();
        });
        document.getElementById('leaveCollabBtn')?.addEventListener('click', () => {
            this.closeFileModal();
            const c = this._ecCollabClient ? this._ecCollabClient() : null;
            if (c && typeof c.leave === 'function') c.leave();
        });
        document.getElementById('fileExportPdfBtn')?.addEventListener('click', () => {
            this.closeFileModal();
            this.exportPDF();
        });
        document.getElementById('fileExportPptxBtn')?.addEventListener('click', () => {
            this.closeFileModal();
            this.exportPPTX();
        });
        document.getElementById('fileExportSvgBtn')?.addEventListener('click', () => {
            this.closeFileModal();
            this.exportSVGs();
        });
        
        const triggerImport = () => {
            document.getElementById('fileImportInput')?.click();
        };
        document.getElementById('welcomeImportBtn')?.addEventListener('click', triggerImport);
        document.getElementById('fileImportInput')?.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const ext = file.name.toLowerCase().split('.').pop();
            if (ext === 'pptx') {
                this.importPPTX(file);
            } else if (ext === 'ppt') {
                this.showToast('Legacy .ppt files are not supported in-browser. Please convert to .pptx or .pdf and import again.', 6000);
            } else if (ext === 'pdf') {
                this.importPDF(file);
            } else {
                this.showToast('Unsupported file type. Please use .pptx, .ppt or .pdf.', 4000);
            }
            e.target.value = '';
        });
        
        document.getElementById('fileModalNameInput')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.target.blur();
                this.closeFileModal();
            }
        });
        document.getElementById('fileModalNameInput')?.addEventListener('input', (e) => {
            if (!this.pres || !this._canEditShared()) return;
            this.pres.title = e.target.value.trim() || 'Untitled Presentation';
            const titleInput = document.getElementById('presentationTitle');
            if (titleInput) titleInput.value = this.pres.title;
            this.scheduleSave();
        });

        
        this._drawColor = '#000000';
        this._drawWidth = 2;
        this._drawTool = 'pen';
        this._isDrawMode = false;
        this._isDrawing = false;
        this._drawPoints = [];
        this._drawCtx = null;
        
        document.getElementById('insertDrawBtn')?.addEventListener('click', () => this.toggleDrawMode());
        
        const penBtn = document.getElementById('drawPenBtn');
        const highlighterBtn = document.getElementById('drawHighlighterBtn');
        const eraserBtn = document.getElementById('drawEraserBtn');
        const colorSection = document.querySelector('.draw-color-section');
        const colorDivider = colorSection ? colorSection.previousElementSibling : null;
        const setTool = (tool) => {
            this._drawTool = tool;
            [penBtn, highlighterBtn, eraserBtn].forEach(b => b && b.classList.remove('active'));
            if (tool === 'pen' && penBtn) penBtn.classList.add('active');
            if (tool === 'highlighter' && highlighterBtn) highlighterBtn.classList.add('active');
            if (tool === 'eraser' && eraserBtn) eraserBtn.classList.add('active');
            
            const hideColor = (tool === 'eraser');
            if (colorSection) colorSection.classList.toggle('eraser-hidden', hideColor);
            if (colorDivider && colorDivider.classList.contains('color-divider')) colorDivider.classList.toggle('eraser-hidden', hideColor);
            const canvas = document.getElementById('drawingCanvas');
            if (canvas) canvas.classList.toggle('eraser-active', tool === 'eraser');
        };
        if (penBtn) penBtn.addEventListener('click', () => setTool('pen'));
        if (highlighterBtn) highlighterBtn.addEventListener('click', () => setTool('highlighter'));
        if (eraserBtn) eraserBtn.addEventListener('click', () => setTool('eraser'));
        
        const colorPresets = document.getElementById('drawColorPresets');
        if (colorPresets) {
            colorPresets.addEventListener('click', (e) => {
                const sw = e.target.closest('.draw-color-swatch');
                if (sw) {
                    this._drawColor = sw.dataset.color;
                    colorPresets.querySelectorAll('.draw-color-swatch').forEach(s => s.classList.remove('active'));
                    sw.classList.add('active');
                    const picker = document.getElementById('drawColorPicker');
                    if (picker) picker.value = sw.dataset.color;
                }
            });
        }
        const colorPicker = document.getElementById('drawColorPicker');
        if (colorPicker) {
            colorPicker.addEventListener('input', () => {
                this._drawColor = colorPicker.value;
                if (colorPresets) colorPresets.querySelectorAll('.draw-color-swatch').forEach(s => s.classList.remove('active'));
            });
        }
        
        const toolbar = document.getElementById('drawToolbar');
        if (toolbar) {
            toolbar.addEventListener('click', (e) => {
                const sizeBtn = e.target.closest('.draw-size-btn');
                if (sizeBtn) {
                    this._drawWidth = parseInt(sizeBtn.dataset.size, 10) || 2;
                    toolbar.querySelectorAll('.draw-size-btn').forEach(b => b.classList.remove('active'));
                    sizeBtn.classList.add('active');
                    const slider = document.getElementById('drawThickness');
                    if (slider) slider.value = this._drawWidth;
                }
            });
        }
        
        document.getElementById('drawClearBtn')?.addEventListener('click', () => this.clearDrawing());
        document.getElementById('drawDoneBtn')?.addEventListener('click', () => this.finishDrawing());
        
        
        
        this._initDrawingCanvas();

        
        this.renderThemes();
        
        this.renderThemeGallery();  

        
        this.renderTemplates();
        this.renderTemplateGallery();

        
        document.getElementById('designerBtn')?.addEventListener('click', () => this.openDesigner());

        
        document.getElementById('previewAnimBtn')?.addEventListener('click', () => this.previewAnimations());
        document.getElementById('animMoveEarlierBtn')?.addEventListener('click', () => this.moveAnimation(-1));
        document.getElementById('animMoveLaterBtn')?.addEventListener('click', () => this.moveAnimation(1));
        
        
        

        
        document.getElementById('insertNewSlideBtn')?.addEventListener('click', () => this.addSlide());
        document.getElementById('insertVideoBtn')?.addEventListener('click', () => document.getElementById('insertVideoInput')?.click());
        document.getElementById('insertVideoInput')?.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                
                
                const dataUrl = ev.target.result;
                const probe = document.createElement('video');
                probe.preload = 'metadata';
                probe.onloadedmetadata = () => {
                    const natW = probe.videoWidth || 320;
                    const natH = probe.videoHeight || 180;
                    const MAX = 480;
                    let w, h;
                    if (natW >= natH) {
                        w = Math.min(MAX, natW);
                        h = Math.round(w * natH / natW);
                    } else {
                        h = Math.min(MAX, natH);
                        w = Math.round(h * natW / natH);
                    }
                    const x = Math.max(20, Math.round((960 - w) / 2));
                    const y = Math.max(20, Math.round((540 - h) / 2));
                    const el = { id: uid(), type: 'video', x, y, w, h, r: 0, z: 1, src: dataUrl, poster: '', opacity: 1 };
                    this.addElement(el);
                    this.showToast('Video inserted.');
                };
                probe.onerror = () => {
                    const el = { id: uid(), type: 'video', x: 130, y: 100, w: 320, h: 180, r: 0, z: 1, src: dataUrl, poster: '', opacity: 1 };
                    this.addElement(el);
                    this.showToast('Video inserted.');
                };
                probe.src = dataUrl;
            };
            reader.readAsDataURL(file);
            e.target.value = '';
        });
        document.getElementById('insertAudioBtn')?.addEventListener('click', () => document.getElementById('insertAudioInput')?.click());
        document.getElementById('insertAudioInput')?.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                
                
                const el = { id: uid(), type: 'audio', x: 130, y: 100, w: 260, h: 70, r: 0, z: 1, src: ev.target.result, opacity: 1 };
                this.addElement(el);
                this.showToast('Audio inserted.');
            };
            reader.readAsDataURL(file);
            e.target.value = '';
        });
        document.getElementById('insertIconBtn')?.addEventListener('click', () => this.openIconPicker());
                document.getElementById('insertLinkBtn')?.addEventListener('click', () => this.openLinkModal());
        document.getElementById('insertCommentBtn')?.addEventListener('click', () => this.insertComment());
        document.getElementById('insertSymbolBtn')?.addEventListener('click', () => this.openSymbolPicker());
    }

    

    confirmDiscardAndCreate() {
        if (this.pres && this.pres.slides && this.pres.slides.length > 0 && !confirm('Start a new presentation? Current one is saved in your library.')) return;
        this.newPresentation();
    }

    duplicatePresentationAs(newTitle) {
        if (!this.pres) return;
        const copy = JSON.parse(JSON.stringify(this.pres));
        copy.id = uid();
        copy.title = newTitle;
        copy.createdAt = Date.now();
        copy.updatedAt = Date.now();
        this.pres = copy;
        this.slideIdx = 0;
        this.history = [];
        this.histIdx = -1;
        this.scheduleSave();
        this.commitSave();
        this.renderSlideList();
        this.renderCanvas();
        this.showToast(`Saved as "${newTitle}".`);
        try { window.EmeraldHistory.action(`Saved a copy \u201C${newTitle}\u201D`); } catch (_) {}
    }

    
    
    
    
    
    
    _initDrawingCanvas() {
        const canvas = document.getElementById('drawingCanvas');
        if (!canvas) return;
        this._drawCtx = canvas.getContext('2d');
        
        
        canvas.width = 960;
        canvas.height = 540;
        if (this._drawCtx) {
            this._drawCtx.lineCap = 'round';
            this._drawCtx.lineJoin = 'round';
            this._drawCtx.imageSmoothingEnabled = true;
            this._drawCtx.imageSmoothingQuality = 'high';
        }
        
        canvas.addEventListener('mousedown', (e) => this.startDraw(e));
        canvas.addEventListener('mousemove', (e) => this.drawLine(e));
        window.addEventListener('mouseup', () => this.endDraw());
        
        canvas.addEventListener('touchstart', (e) => { e.preventDefault(); this.startDraw(e.touches[0]); }, { passive: false });
        canvas.addEventListener('touchmove', (e) => { if (this._isDrawing) e.preventDefault(); this.drawLine(e.touches[0]); }, { passive: false });
        canvas.addEventListener('touchend', () => this.endDraw());
    }

    toggleDrawMode() {
        if (!this.pres) return;
        const canvas = document.getElementById('drawingCanvas');
        const toolbar = document.getElementById('drawToolbar');
        const drawBtn = document.getElementById('insertDrawBtn');
        this._isDrawMode = !this._isDrawMode;
        if (this._isDrawMode) {
            
            
            
            this.deselectElement();
            this.exitTextEditing?.();
            document.getElementById('symbolToolbar')?.classList.remove('visible');
            document.getElementById('insertSymbolBtn')?.classList.remove('active');
            if (canvas) {
                canvas.style.pointerEvents = 'all';
                canvas.style.display = 'block';
            }
            if (toolbar) toolbar.classList.add('visible');
            if (drawBtn) drawBtn.classList.add('active');
            this._restoreDrawing();
            this.showToast('Draw mode on — click and drag on the slide to draw.');
        } else {
            
            
            this._persistDrawing();
            if (canvas) canvas.style.pointerEvents = 'none';
            if (toolbar) toolbar.classList.remove('visible');
            if (drawBtn) drawBtn.classList.remove('active');
            this.showToast('Draw mode off.');
        }
    }

    finishDrawing() { if (this._isDrawMode) this.toggleDrawMode(); }

    clearDrawing() {
        const canvas = document.getElementById('drawingCanvas');
        if (canvas && this._drawCtx) this._drawCtx.clearRect(0, 0, canvas.width, canvas.height);
        
        
        const slide = this.currentSlide;
        if (slide) slide.drawingData = null;
        this.scheduleSave();
        this.updateThumbnail(this.slideIdx);
    }

    
    
    
    _eventToCanvasXY(e) {
        const canvas = document.getElementById('drawingCanvas');
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        
        
        const sx = (e.clientX - rect.left) / rect.width * 960;
        const sy = (e.clientY - rect.top) / rect.height * 540;
        return { x: sx, y: sy };
    }

    startDraw(e) {
        if (!this._isDrawMode || !this._drawCtx) return;
        this._isDrawing = true;
        const { x, y } = this._eventToCanvasXY(e);
        this._drawPoints = [{ x, y }];
        const thickness = this._drawWidth || 2;
        const tool = this._drawTool || 'pen';
        if (tool === 'eraser') {
            this._drawCtx.globalCompositeOperation = 'destination-out';
            this._drawCtx.lineWidth = thickness * 5;
            this._drawCtx.strokeStyle = '#000';
            this._drawCtx.fillStyle = '#000';
        } else if (tool === 'highlighter') {
            this._drawCtx.globalCompositeOperation = 'source-over';
            this._drawCtx.strokeStyle = this._drawColor || '#000000';
            this._drawCtx.fillStyle = this._drawColor || '#000000';
            this._drawCtx.lineWidth = thickness * 2.5;
            this._drawCtx.globalAlpha = 0.4; 
        } else {
            this._drawCtx.globalCompositeOperation = 'source-over';
            this._drawCtx.strokeStyle = this._drawColor || '#000000';
            this._drawCtx.fillStyle = this._drawColor || '#000000';
            this._drawCtx.lineWidth = thickness;
            this._drawCtx.globalAlpha = 1;
        }
        
        this._drawCtx.beginPath();
        this._drawCtx.arc(x, y, Math.max(0.5, this._drawCtx.lineWidth / 2), 0, Math.PI * 2);
        this._drawCtx.fill();
        this._drawCtx.beginPath();
        this._drawCtx.moveTo(x, y);
    }

    drawLine(e) {
        if (!this._isDrawMode || !this._isDrawing || !this._drawCtx) return;
        const { x, y } = this._eventToCanvasXY(e);
        const pts = this._drawPoints;
        pts.push({ x, y });
        
        if (pts.length >= 3) {
            const p0 = pts[pts.length - 3];
            const p1 = pts[pts.length - 2];
            const p2 = pts[pts.length - 1];
            const mid1x = (p0.x + p1.x) / 2, mid1y = (p0.y + p1.y) / 2;
            const mid2x = (p1.x + p2.x) / 2, mid2y = (p1.y + p2.y) / 2;
            this._drawCtx.beginPath();
            this._drawCtx.moveTo(mid1x, mid1y);
            this._drawCtx.quadraticCurveTo(p1.x, p1.y, mid2x, mid2y);
            this._drawCtx.stroke();
        } else {
            const p0 = pts[0], p1 = pts[1];
            this._drawCtx.beginPath();
            this._drawCtx.moveTo(p0.x, p0.y);
            this._drawCtx.lineTo(p1.x, p1.y);
            this._drawCtx.stroke();
        }
    }

    endDraw() {
        if (!this._isDrawing) return;
        this._isDrawing = false;
        
        if (this._drawCtx) this._drawCtx.globalAlpha = 1;
        
        const pts = this._drawPoints;
        if (pts.length >= 2 && this._drawCtx) {
            const p1 = pts[pts.length - 2], p2 = pts[pts.length - 1];
            const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
            this._drawCtx.beginPath();
            this._drawCtx.moveTo(mx, my);
            this._drawCtx.lineTo(p2.x, p2.y);
            this._drawCtx.stroke();
        }
        this._drawPoints = [];
        
        this._persistDrawing();
        this.updateThumbnail(this.slideIdx);
    }

    
    _persistDrawing() {
        const canvas = document.getElementById('drawingCanvas');
        const slide = this.currentSlide;
        if (!canvas || !slide || !this._drawCtx) return;
        try {
            
            
            const img = this._drawCtx.getImageData(0, 0, canvas.width, canvas.height);
            let hasContent = false;
            for (let i = 3; i < img.data.length; i += 4) {
                if (img.data[i] !== 0) { hasContent = true; break; }
            }
            slide.drawingData = hasContent ? canvas.toDataURL('image/png') : null;
        } catch (_) {
            slide.drawingData = null;
        }
        this.scheduleSave();
    }

    
    _restoreDrawing() {
        const canvas = document.getElementById('drawingCanvas');
        const slide = this.currentSlide;
        if (!canvas || !slide || !this._drawCtx) return;
        this._drawCtx.setTransform(1, 0, 0, 1, 0, 0);
        this._drawCtx.clearRect(0, 0, canvas.width, canvas.height);
        if (!slide.drawingData) return;
        const img = new Image();
        img.onload = () => {
            if (this._drawCtx) this._drawCtx.drawImage(img, 0, 0, canvas.width, canvas.height);
        };
        img.src = slide.drawingData;
    }

    
    static THEMES = [
        
        { name: 'Accent Box', bg: '#ffffff', title: '#1a1a1a', sub: '#f97316' },
        { name: 'Wisp',       bg: '#f5f3ff', title: '#4c1d95', sub: '#7c3aed' },
        { name: 'Gallery',    bg: '#fef2f2', title: '#7f1d1d', sub: '#ef4444' },
        { name: 'Mesh',       bg: '#ecfeff', title: '#164e63', sub: '#06b6d4' },
        { name: 'Organic',    bg: '#f0fdf4', title: '#14532d', sub: '#22c55e' },
        { name: 'Office',     bg: '#ffffff', title: '#1a1a1a', sub: '#2b579a' },

        
        { name: 'Slice',      bg: '#0f172a', title: '#f8fafc', sub: '#38bdf8' },
        { name: 'Integral',   bg: '#1e293b', title: '#f1f5f9', sub: '#f97316' },
        { name: 'Parallax',   bg: '#1a1a1a', title: '#fafafa', sub: '#fbbf24' },
        { name: 'Obsidian',   bg: '#111827', title: '#f9fafb', sub: '#a78bfa' },

        
        { name: 'Couture',    bg: '#fdf4ff', title: '#581c87', sub: '#a21caf' },
        { name: 'Vapor',      bg: '#fdf2f8', title: '#831843', sub: '#ec4899' },
        { name: 'Frame',      bg: '#fffbeb', title: '#78350f', sub: '#f59e0b' },
        { name: 'Terra',      bg: '#fff7ed', title: '#7c2d12', sub: '#ea580c' },

        
        { name: 'Lagoon',     bg: '#ecfeff', title: '#155e75', sub: '#0891b2' },
        { name: 'Indigo',     bg: '#eef2ff', title: '#312e81', sub: '#4f46e5' },
        { name: 'Forest',     bg: '#f0fdf4', title: '#14532d', sub: '#16a34a' },
        { name: 'Mist',       bg: '#f8fafc', title: '#334155', sub: '#64748b' },

        
        { name: 'Aurora',     bg: 'linear-gradient(135deg,#667eea 0%,#764ba2 100%)', title: '#ffffff', sub: '#fbbf24', isGradient: true },
        { name: 'Sunset',     bg: 'linear-gradient(135deg,#f97316 0%,#ef4444 100%)', title: '#ffffff', sub: '#fde68a', isGradient: true },
        { name: 'Ocean',      bg: 'linear-gradient(135deg,#06b6d4 0%,#3b82f6 100%)', title: '#ffffff', sub: '#fef08a', isGradient: true },
        { name: 'Emerald',    bg: 'linear-gradient(135deg,#10b981 0%,#059669 100%)', title: '#ffffff', sub: '#fef3c7', isGradient: true },
        { name: 'Royal',      bg: 'linear-gradient(135deg,#7c3aed 0%,#2563eb 100%)', title: '#ffffff', sub: '#fde68a', isGradient: true },
        { name: 'Cotton Candy', bg: 'linear-gradient(135deg,#ec4899 0%,#8b5cf6 100%)', title: '#ffffff', sub: '#fef3c7', isGradient: true },
        { name: 'Midnight',   bg: 'linear-gradient(135deg,#1e3a8a 0%,#0f172a 100%)', title: '#f1f5f9', sub: '#38bdf8', isGradient: true },
        { name: 'Coral Reef', bg: 'linear-gradient(135deg,#f43f5e 0%,#fb923c 100%)', title: '#ffffff', sub: '#fef3c7', isGradient: true },
        { name: 'Tropical',   bg: 'linear-gradient(135deg,#14b8a6 0%,#22c55e 100%)', title: '#ffffff', sub: '#fef3c7', isGradient: true },
        { name: 'Berry',      bg: 'linear-gradient(135deg,#db2777 0%,#7c3aed 100%)', title: '#ffffff', sub: '#fde68a', isGradient: true },
        { name: 'Citrus',     bg: 'linear-gradient(135deg,#eab308 0%,#f97316 100%)', title: '#1f2937', sub: '#ffffff', isGradient: true },
        { name: 'Cyber',      bg: 'linear-gradient(135deg,#6366f1 0%,#ec4899 100%)', title: '#ffffff', sub: '#fde68a', isGradient: true },
    ];

    
    
    static TEMPLATES = [
        
        {
            name: 'Executive Title',
            category: 'business',
            layout: 'title-only',
            description: 'Bold centered title slide for executive presentations',
            bg: '#ffffff', fg: '#1a1a1a', accent: '#f97316',
            elements: [
                { type: 'text', x: 15, y: 25, w: 70, h: 15, text: 'Title', fontSize: 44, fontWeight: 'bold', color: '#1a1a1a' },
                { type: 'text', x: 15, y: 45, w: 70, h: 8, text: 'Subtitle', fontSize: 20, color: '#6b7280' },
                { type: 'shape', x: 0, y: 85, w: 100, h: 5, shape: 'rect', fill: '#f97316', stroke: 'none' },
            ],
            variants: [
                { name: 'Light',   bg: '#ffffff', fg: '#1a1a1a', accent: '#f97316' },
                { name: 'Dark',    bg: '#1a1a1a', fg: '#fafafa', accent: '#fb923c' },
                { name: 'Navy',    bg: '#1e3a8a', fg: '#ffffff', accent: '#fbbf24' },
                { name: 'Warm',    bg: '#fff7ed', fg: '#7c2d12', accent: '#ea580c' },
                { name: 'Cool',    bg: '#eff6ff', fg: '#1e3a8a', accent: '#2563eb' },
            ],
        },
        {
            name: 'Corporate Content',
            category: 'business',
            layout: 'title-content',
            description: 'Title bar with body content area below',
            bg: '#ffffff', fg: '#1a1a1a', accent: '#f97316',
            elements: [
                { type: 'shape', x: 0, y: 0, w: 100, h: 12, shape: 'rect', fill: '#f97316', stroke: 'none' },
                { type: 'text', x: 5, y: 2, w: 90, h: 9, text: 'Slide Title', fontSize: 28, fontWeight: 'bold', color: '#ffffff' },
                { type: 'text', x: 8, y: 16, w: 84, h: 70, text: 'Content body text goes here', fontSize: 16, color: '#374151' },
            ],
            variants: [
                { name: 'Orange',  bg: '#ffffff', fg: '#374151', accent: '#f97316' },
                { name: 'Blue',    bg: '#ffffff', fg: '#374151', accent: '#2563eb' },
                { name: 'Dark',    bg: '#1e293b', fg: '#e2e8f0', accent: '#38bdf8' },
                { name: 'Green',   bg: '#ffffff', fg: '#374151', accent: '#16a34a' },
                { name: 'Red',     bg: '#ffffff', fg: '#374151', accent: '#dc2626' },
            ],
        },
        {
            name: 'Two Column Report',
            category: 'business',
            layout: 'two-column',
            description: 'Side-by-side content columns with header',
            bg: '#f8fafc', fg: '#1e293b', accent: '#f97316',
            elements: [
                { type: 'text', x: 5, y: 3, w: 90, h: 10, text: 'Report Title', fontSize: 32, fontWeight: 'bold', color: '#1e293b' },
                { type: 'shape', x: 0, y: 13, w: 100, h: 2, shape: 'rect', fill: '#f97316', stroke: 'none' },
                { type: 'text', x: 5, y: 18, w: 43, h: 70, text: 'Left Column', fontSize: 14, color: '#374151' },
                { type: 'text', x: 52, y: 18, w: 43, h: 70, text: 'Right Column', fontSize: 14, color: '#374151' },
            ],
            variants: [
                { name: 'Light',   bg: '#f8fafc', fg: '#1e293b', accent: '#f97316' },
                { name: 'Dark',    bg: '#1e293b', fg: '#f1f5f9', accent: '#38bdf8' },
                { name: 'Warm',    bg: '#fff7ed', fg: '#7c2d12', accent: '#ea580c' },
                { name: 'Teal',    bg: '#f0fdfa', fg: '#134e4a', accent: '#14b8a6' },
            ],
        },
        
        {
            name: 'Lecture Slide',
            category: 'education',
            layout: 'title-content',
            description: 'Clean layout for lecture and teaching slides',
            bg: '#ffffff', fg: '#1a1a1a', accent: '#2563eb',
            elements: [
                { type: 'shape', x: 0, y: 0, w: 100, h: 3, shape: 'rect', fill: '#2563eb', stroke: 'none' },
                { type: 'text', x: 5, y: 5, w: 90, h: 10, text: 'Lecture Title', fontSize: 36, fontWeight: 'bold', color: '#1a1a1a' },
                { type: 'text', x: 8, y: 18, w: 84, h: 68, text: 'Key points and explanations', fontSize: 18, color: '#374151' },
                { type: 'shape', x: 0, y: 88, w: 100, h: 3, shape: 'rect', fill: '#2563eb', stroke: 'none' },
            ],
            variants: [
                { name: 'Blue',    bg: '#ffffff', fg: '#1a1a1a', accent: '#2563eb' },
                { name: 'Green',   bg: '#ffffff', fg: '#1a1a1a', accent: '#16a34a' },
                { name: 'Dark',    bg: '#1a1a1a', fg: '#f1f5f9', accent: '#38bdf8' },
                { name: 'Warm',    bg: '#fffbeb', fg: '#78350f', accent: '#f59e0b' },
            ],
        },
        {
            name: 'Quiz & Answer',
            category: 'education',
            layout: 'title-content',
            description: 'Interactive quiz-style slide layout',
            bg: '#eff6ff', fg: '#1e3a8a', accent: '#2563eb',
            elements: [
                { type: 'shape', x: 0, y: 0, w: 100, h: 18, shape: 'rect', fill: '#2563eb', stroke: 'none' },
                { type: 'text', x: 5, y: 3, w: 90, h: 14, text: 'Question?', fontSize: 28, fontWeight: 'bold', color: '#ffffff' },
                { type: 'text', x: 10, y: 22, w: 80, h: 65, text: 'Answer choices or explanation', fontSize: 18, color: '#1e3a8a' },
            ],
            variants: [
                { name: 'Blue',    bg: '#eff6ff', fg: '#1e3a8a', accent: '#2563eb' },
                { name: 'Green',   bg: '#f0fdf4', fg: '#14532d', accent: '#16a34a' },
                { name: 'Dark',    bg: '#1a1a1a', fg: '#f1f5f9', accent: '#38bdf8' },
                { name: 'Purple',  bg: '#f5f3ff', fg: '#4c1d95', accent: '#7c3aed' },
            ],
        },
        
        {
            name: 'Hero Splash',
            category: 'creative',
            layout: 'title-only',
            description: 'Bold full-screen hero with dramatic typography',
            bg: 'linear-gradient(135deg,#1e3a8a 0%,#0f172a 100%)', fg: '#f1f5f9', accent: '#38bdf8', isGradient: true,
            elements: [
                { type: 'text', x: 10, y: 30, w: 80, h: 20, text: 'HERO TITLE', fontSize: 56, fontWeight: 'bold', color: '#f1f5f9' },
                { type: 'text', x: 10, y: 55, w: 80, h: 10, text: 'Tagline or description', fontSize: 22, color: '#94a3b8' },
                { type: 'shape', x: 10, y: 68, w: 25, h: 5, shape: 'rect', fill: '#38bdf8', stroke: 'none' },
            ],
            variants: [
                { name: 'Midnight',  bg: '#0f172a', fg: '#f1f5f9', accent: '#38bdf8' },
                { name: 'Aurora',    bg: '#1e3a8a', fg: '#ffffff', accent: '#fbbf24' },
                { name: 'Ember',     bg: '#1a1a1a', fg: '#fafafa', accent: '#f97316' },
                { name: 'Neon',      bg: '#111827', fg: '#f9fafb', accent: '#a78bfa' },
                { name: 'Coral',     bg: '#ffffff', fg: '#1a1a1a', accent: '#f43f5e' },
            ],
        },
        {
            name: 'Photo Overlay',
            category: 'creative',
            layout: 'title-only',
            description: 'Text overlay layout for photo backgrounds',
            bg: '#1a1a1a', fg: '#ffffff', accent: '#f97316',
            elements: [
                { type: 'shape', x: 0, y: 50, w: 100, h: 50, shape: 'rect', fill: 'rgba(0,0,0,0.6)', stroke: 'none' },
                { type: 'text', x: 5, y: 55, w: 90, h: 15, text: 'Overlay Title', fontSize: 36, fontWeight: 'bold', color: '#ffffff' },
                { type: 'text', x: 5, y: 72, w: 90, h: 10, text: 'Descriptive text', fontSize: 16, color: '#d1d5db' },
                { type: 'shape', x: 5, y: 85, w: 20, h: 3, shape: 'rect', fill: '#f97316', stroke: 'none' },
            ],
            variants: [
                { name: 'Orange',  bg: '#1a1a1a', fg: '#ffffff', accent: '#f97316' },
                { name: 'Cyan',    bg: '#0f172a', fg: '#f1f5f9', accent: '#06b6d4' },
                { name: 'Gold',    bg: '#111827', fg: '#f9fafb', accent: '#fbbf24' },
                { name: 'Rose',    bg: '#1a1a1a', fg: '#ffffff', accent: '#f43f5e' },
            ],
        },
        {
            name: 'Minimal Quote',
            category: 'creative',
            layout: 'title-only',
            description: 'Elegant minimal slide for quotes or statements',
            bg: '#ffffff', fg: '#1a1a1a', accent: '#f97316',
            elements: [
                { type: 'shape', x: 5, y: 10, w: 3, h: 70, shape: 'rect', fill: '#f97316', stroke: 'none' },
                { type: 'text', x: 12, y: 20, w: 83, h: 35, text: '"Inspirational quote goes here"', fontSize: 32, color: '#1a1a1a' },
                { type: 'text', x: 12, y: 58, w: 83, h: 8, text: '— Author Name', fontSize: 16, color: '#6b7280' },
            ],
            variants: [
                { name: 'Orange',  bg: '#ffffff', fg: '#1a1a1a', accent: '#f97316' },
                { name: 'Dark',    bg: '#1a1a1a', fg: '#fafafa', accent: '#fbbf24' },
                { name: 'Blue',    bg: '#f8fafc', fg: '#0f172a', accent: '#2563eb' },
                { name: 'Rose',    bg: '#fff1f2', fg: '#881337', accent: '#e11d48' },
            ],
        },
        
        {
            name: 'Chart Slide',
            category: 'data',
            layout: 'title-content',
            description: 'Layout optimized for data charts and graphs',
            bg: '#ffffff', fg: '#1a1a1a', accent: '#f97316',
            elements: [
                { type: 'text', x: 5, y: 3, w: 90, h: 10, text: 'Data Visualization Title', fontSize: 28, fontWeight: 'bold', color: '#1a1a1a' },
                { type: 'shape', x: 0, y: 13, w: 100, h: 2, shape: 'rect', fill: '#f97316', stroke: 'none' },
                { type: 'shape', x: 10, y: 18, w: 80, h: 55, shape: 'rect', fill: '#f9fafb', stroke: '#e5e7eb' },
                { type: 'text', x: 10, y: 76, w: 80, h: 15, text: 'Data source and key insights', fontSize: 14, color: '#6b7280' },
            ],
            variants: [
                { name: 'Orange',  bg: '#ffffff', fg: '#1a1a1a', accent: '#f97316' },
                { name: 'Blue',    bg: '#ffffff', fg: '#1a1a1a', accent: '#2563eb' },
                { name: 'Dark',    bg: '#1e293b', fg: '#e2e8f0', accent: '#38bdf8' },
                { name: 'Green',   bg: '#ffffff', fg: '#1a1a1a', accent: '#16a34a' },
            ],
        },
        {
            name: 'Dashboard Metrics',
            category: 'data',
            layout: 'title-content',
            description: 'KPI dashboard layout with metric cards',
            bg: '#f8fafc', fg: '#0f172a', accent: '#f97316',
            elements: [
                { type: 'text', x: 5, y: 3, w: 90, h: 8, text: 'Dashboard Title', fontSize: 24, fontWeight: 'bold', color: '#0f172a' },
                { type: 'shape', x: 5, y: 14, w: 28, h: 25, shape: 'rect', fill: '#ffffff', stroke: '#e5e7eb' },
                { type: 'text', x: 7, y: 16, w: 26, h: 6, text: 'Metric 1', fontSize: 20, fontWeight: 'bold', color: '#f97316' },
                { type: 'shape', x: 36, y: 14, w: 28, h: 25, shape: 'rect', fill: '#ffffff', stroke: '#e5e7eb' },
                { type: 'text', x: 38, y: 16, w: 26, h: 6, text: 'Metric 2', fontSize: 20, fontWeight: 'bold', color: '#2563eb' },
                { type: 'shape', x: 67, y: 14, w: 28, h: 25, shape: 'rect', fill: '#ffffff', stroke: '#e5e7eb' },
                { type: 'text', x: 69, y: 16, w: 26, h: 6, text: 'Metric 3', fontSize: 20, fontWeight: 'bold', color: '#16a34a' },
                { type: 'text', x: 5, y: 45, w: 90, h: 50, text: 'Detailed analysis content area', fontSize: 14, color: '#374151' },
            ],
            variants: [
                { name: 'Light',   bg: '#f8fafc', fg: '#0f172a', accent: '#f97316' },
                { name: 'Dark',    bg: '#1e293b', fg: '#e2e8f0', accent: '#38bdf8' },
                { name: 'Warm',    bg: '#fff7ed', fg: '#7c2d12', accent: '#ea580c' },
            ],
        },
        
        {
            name: 'Photo Gallery',
            category: 'photo',
            layout: 'blank',
            description: 'Grid layout for showcasing photos',
            bg: '#1a1a1a', fg: '#ffffff', accent: '#f97316',
            elements: [
                { type: 'shape', x: 3, y: 3, w: 46, h: 45, shape: 'rect', fill: '#374151', stroke: '#4b5563' },
                { type: 'shape', x: 51, y: 3, w: 46, h: 45, shape: 'rect', fill: '#374151', stroke: '#4b5563' },
                { type: 'shape', x: 3, y: 52, w: 46, h: 45, shape: 'rect', fill: '#374151', stroke: '#4b5563' },
                { type: 'shape', x: 51, y: 52, w: 46, h: 45, shape: 'rect', fill: '#374151', stroke: '#4b5563' },
            ],
            variants: [
                { name: 'Dark',    bg: '#1a1a1a', fg: '#ffffff', accent: '#f97316' },
                { name: 'Light',   bg: '#ffffff', fg: '#1a1a1a', accent: '#f97316' },
                { name: 'Slate',   bg: '#334155', fg: '#f1f5f9', accent: '#38bdf8' },
            ],
        },
        {
            name: 'Photo with Caption',
            category: 'photo',
            layout: 'title-content',
            description: 'Large photo area with caption strip below',
            bg: '#ffffff', fg: '#1a1a1a', accent: '#f97316',
            elements: [
                { type: 'shape', x: 5, y: 5, w: 90, h: 70, shape: 'rect', fill: '#f3f4f6', stroke: '#d1d5db' },
                { type: 'text', x: 5, y: 78, w: 90, h: 8, text: 'Photo Caption', fontSize: 18, fontWeight: 'bold', color: '#1a1a1a' },
                { type: 'text', x: 5, y: 88, w: 90, h: 8, text: 'Description or credits', fontSize: 12, color: '#6b7280' },
            ],
            variants: [
                { name: 'Light',   bg: '#ffffff', fg: '#1a1a1a', accent: '#f97316' },
                { name: 'Dark',    bg: '#1a1a1a', fg: '#fafafa', accent: '#fb923c' },
                { name: 'Warm',    bg: '#fff7ed', fg: '#7c2d12', accent: '#ea580c' },
            ],
        },
    ];

    

    
    renderTemplates() {
        const row = document.getElementById('templateThumbnailRow');
        if (!row) return;
        const templates = SlidesApp.TEMPLATES;
        
        const slice = templates.slice(0, 6);
        row.innerHTML = '';
        slice.forEach((t, i) => {
            const realIdx = SlidesApp.TEMPLATES.indexOf(t);
            const isGradient = t.isGradient || /^\s*(linear|radial|conic)-gradient\(/i.test(String(t.bg || ''));

            const btn = document.createElement('button');
            btn.className = `template-thumb${realIdx === this._activeTemplateIdx ? ' active' : ''}`;
            btn.dataset.idx = String(realIdx);
            btn.title = `${t.name} — ${t.description}`;
            btn.style.background = t.bg;

            
            this._renderTemplateRealPreview(btn, t);

            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.idx, 10);
                this.selectTemplate(idx);
                row.querySelectorAll('.template-thumb').forEach(x => x.classList.remove('active'));
                btn.classList.add('active');
            });
            row.appendChild(btn);
        });
    }

    
    _renderTemplateRealPreview(container, template) {
        const v = template.variants[0];
        template.elements.forEach(el => {
            const div = document.createElement('div');
            div.className = 'tpl-preview-el';
            div.style.position = 'absolute';
            div.style.left = el.x + '%';
            div.style.top = el.y + '%';
            div.style.width = el.w + '%';
            div.style.height = el.h + '%';
            if (el.type === 'text') {
                div.style.fontSize = Math.max(4, el.fontSize * 0.18) + 'px';
                div.style.fontWeight = el.fontWeight || 'normal';
                div.style.color = el.color || v.fg;
                div.style.fontFamily = '"DM Sans", sans-serif';
                div.style.overflow = 'hidden';
                div.style.lineHeight = '1.2';
                div.textContent = el.text;
                
                if (container.classList.contains('template-thumb') && !container.closest('.template-gallery-card')) {
                    div.style.fontSize = Math.max(3, el.fontSize * 0.09) + 'px';
                }
            }
            if (el.type === 'shape') {
                const fillVal = el.fill;
                if (fillVal && fillVal.startsWith('rgba')) {
                    div.style.background = fillVal;
                } else if (fillVal === template.accent) {
                    div.style.background = v.accent;
                } else {
                    div.style.background = fillVal || v.accent;
                }
                if (el.stroke && el.stroke !== 'none') {
                    div.style.border = `1px solid ${el.stroke}`;
                }
                div.style.borderRadius = el.shape === 'circle' ? '50%' : '2px';
            }
            container.appendChild(div);
        });
    }

    
    renderTemplateGallery() {
        const menu = document.getElementById('templateGalleryMenu');
        if (!menu) return;
        menu.innerHTML = '';
        
        const header = document.createElement('div');
        header.className = 'theme-gallery-header';
        header.textContent = 'All Templates';
        menu.appendChild(header);
        
        this._renderTemplateGalleryGrid(menu);
    }

    _renderTemplateGalleryGrid(menu) {
        
        const existing = menu.querySelector('.template-gallery-grid');
        if (existing) existing.remove();
        const grid = document.createElement('div');
        grid.className = 'template-gallery-grid';
        const templates = SlidesApp.TEMPLATES;
        templates.forEach((t) => {
            const realIdx = SlidesApp.TEMPLATES.indexOf(t);

            const card = document.createElement('button');
            card.className = 'template-gallery-card';
            card.dataset.idx = String(realIdx);
            card.title = `${t.name} — ${t.description}`;

            const thumb = document.createElement('div');
            thumb.className = 'template-thumb';
            thumb.style.background = t.bg;

            
            this._renderTemplateRealPreview(thumb, t);

            const label = document.createElement('div');
            label.className = 'theme-gallery-label';
            label.textContent = t.name;

            card.appendChild(thumb);
            card.appendChild(label);
            card.addEventListener('click', (e) => {
                e.stopPropagation();
                this.selectTemplate(realIdx);
                
                this._closePortal();
            });
            grid.appendChild(card);
        });
        menu.appendChild(grid);
    }

    
    selectTemplate(idx) {
        this._activeTemplateIdx = idx;
        const template = SlidesApp.TEMPLATES[idx];
        if (!template) return;
        
        this.applyTemplate(template, template.variants[0]);
        
        this.renderTemplates();
    }

    
    applyTemplate(template, variant) {
        if (!this.pres) return;
        const slide = this.pres.slides[this.slideIdx];
        if (!slide) return;

        const v = variant || template.variants[0];
        const isGradient = v.isGradient || /^\s*(linear|radial|conic)-gradient\(/i.test(String(v.bg || ''));

        
        slide.background = { type: isGradient ? 'gradient' : 'color', value: v.bg };

        
        
        slide.elements = template.elements.map(el => {
            const newEl = {
                id: uid(),
                type: el.type,
                
                
                x: Math.round(el.x * 9.6),
                y: Math.round(el.y * 5.4),
                w: Math.round(el.w * 9.6),
                h: Math.round(el.h * 5.4),
            };
            if (el.type === 'text') {
                newEl.content = el.text;
                newEl.fontSize = el.fontSize || 16;
                newEl.fontWeight = el.fontWeight || 'normal';
                newEl.color = el.color || v.fg;
            }
            if (el.type === 'shape') {
                newEl.shape = el.shape || 'rect';
                
                const fillVal = el.fill;
                if (fillVal && fillVal !== 'none' && !fillVal.startsWith('rgba')) {
                    
                    if (fillVal === template.accent) {
                        newEl.fill = v.accent;
                    } else {
                        newEl.fill = fillVal;
                    }
                } else {
                    newEl.fill = fillVal || v.accent;
                }
                newEl.stroke = el.stroke || 'none';
                newEl.strokeWidth = el.strokeWidth || (el.stroke === 'none' ? 0 : 2);
            }
            return newEl;
        });

        this.pushHistory();
        this.renderCanvas();
        this.renderSlideList();
        this.scheduleSave();
        this.showToast(`Template "${template.name}" with variant "${v.name}" applied.`);
    }

    
    insertTemplateSlide() {
        if (!this.pres) return;
        const template = SlidesApp.TEMPLATES[this._activeTemplateIdx];
        if (!template) {
            this.showToast('Select a template first.');
            return;
        }
        const v = template.variants[0];
        const isGradient = v.isGradient || /^\s*(linear|radial|conic)-gradient\(/i.test(String(v.bg || ''));

        const newSlide = {
            id: uid(),
            background: { type: isGradient ? 'gradient' : 'color', value: v.bg },
            elements: template.elements.map(el => {
                const newEl = {
                    id: uid(),
                    type: el.type,
                    x: Math.round(el.x * 9.6),
                    y: Math.round(el.y * 5.4),
                    w: Math.round(el.w * 9.6),
                    h: Math.round(el.h * 5.4),
                };
                if (el.type === 'text') {
                    newEl.content = el.text;
                    newEl.fontSize = el.fontSize || 16;
                    newEl.fontWeight = el.fontWeight || 'normal';
                    newEl.color = el.color || v.fg;
                }
                if (el.type === 'shape') {
                    newEl.shape = el.shape || 'rect';
                    const fillVal = el.fill;
                    if (fillVal && fillVal !== 'none' && !fillVal.startsWith('rgba')) {
                        if (fillVal === template.accent) {
                            newEl.fill = v.accent;
                        } else {
                            newEl.fill = fillVal;
                        }
                    } else {
                        newEl.fill = fillVal || v.accent;
                    }
                    newEl.stroke = el.stroke || 'none';
                    newEl.strokeWidth = el.strokeWidth || (el.stroke === 'none' ? 0 : 2);
                }
                return newEl;
            }),
            transitions: [],
        };
        
        const insertIdx = this.slideIdx + 1;
        this.pres.slides.splice(insertIdx, 0, newSlide);
        this.slideIdx = insertIdx;
        this.pushHistory();
        this.renderCanvas();
        this.renderSlideList();
        this.scheduleSave();
        this.showToast(`New slide from template "${template.name}" inserted.`);
    }

    
    previewTemplate() {
        const template = SlidesApp.TEMPLATES[this._activeTemplateIdx];
        if (!template) {
            this.showToast('Select a template first.');
            return;
        }
        const v = template.variants[0];
        const isGradient = v.isGradient || /^\s*(linear|radial|conic)-gradient\(/i.test(String(v.bg || ''));

        
        const overlay = document.createElement('div');
        overlay.className = 'template-preview-overlay';
        overlay.addEventListener('click', () => overlay.remove());

        const modal = document.createElement('div');
        modal.className = 'template-preview-modal';
        modal.addEventListener('click', e => e.stopPropagation());

        
        const previewBox = document.createElement('div');
        previewBox.className = 'template-preview-box';
        previewBox.style.background = v.bg;

        
        template.elements.forEach(el => {
            const div = document.createElement('div');
            div.style.position = 'absolute';
            div.style.left = el.x + '%';
            div.style.top = el.y + '%';
            div.style.width = el.w + '%';
            div.style.height = el.h + '%';
            if (el.type === 'text') {
                div.style.fontSize = Math.max(8, el.fontSize * 0.35) + 'px';
                div.style.fontWeight = el.fontWeight || 'normal';
                div.style.color = el.color || v.fg;
                div.style.fontFamily = '"DM Sans", sans-serif';
                div.textContent = el.text;
                div.style.overflow = 'hidden';
            }
            if (el.type === 'shape') {
                const fillVal = el.fill;
                if (fillVal && fillVal.startsWith('rgba')) {
                    div.style.background = fillVal;
                } else if (fillVal === template.accent) {
                    div.style.background = v.accent;
                } else {
                    div.style.background = fillVal || v.accent;
                }
                div.style.borderRadius = el.shape === 'rect' ? '2px' : '50%';
            }
            previewBox.appendChild(div);
        });

        const info = document.createElement('div');
        info.className = 'template-preview-info';
        info.innerHTML = `<strong>${template.name}</strong><br><span style="color:#6b7280">${template.description}</span><br><span style="color:#9ca3af;font-size:12px">Category: ${template.category} | Layout: ${template.layout}</span>`;

        const actions = document.createElement('div');
        actions.className = 'template-preview-actions';

        const applyBtn = document.createElement('button');
        applyBtn.className = 'template-preview-action-btn primary';
        applyBtn.textContent = 'Apply to Current Slide';
        applyBtn.addEventListener('click', () => {
            this.applyTemplate(template, v);
            overlay.remove();
        });

        const insertBtn = document.createElement('button');
        insertBtn.className = 'template-preview-action-btn';
        insertBtn.textContent = 'Insert New Slide';
        insertBtn.addEventListener('click', () => {
            this.insertTemplateSlide();
            overlay.remove();
        });

        const closeBtn = document.createElement('button');
        closeBtn.className = 'template-preview-action-btn';
        closeBtn.textContent = 'Close';
        closeBtn.addEventListener('click', () => overlay.remove());

        actions.appendChild(applyBtn);
        actions.appendChild(insertBtn);
        actions.appendChild(closeBtn);

        modal.appendChild(previewBox);
        modal.appendChild(info);
        modal.appendChild(actions);
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
    }

    renderThemes() {
        const row = document.getElementById('themeThumbnailRow');
        if (!row) return;
        const start = (this._themeIdx ?? 0);
        const slice = SlidesApp.THEMES.slice(start, start + 6);
        row.innerHTML = slice.map((t, i) => `
            <button class="theme-thumb" data-idx="${start + i}" title="${t.name}" style="background:${t.bg};--tt-title:${t.title};--tt-accent:${t.sub};">
                <div class="tt-preview">
                    <div class="tt-title-bar"></div>
                    <div class="tt-body">
                        <div class="tt-line tt-line-1"></div>
                        <div class="tt-line tt-line-2"></div>
                        <div class="tt-line tt-line-3"></div>
                    </div>
                    <div class="tt-accent-box"></div>
                </div>
            </button>
        `).join('');
        row.querySelectorAll('.theme-thumb').forEach(th => {
            th.addEventListener('click', () => {
                const idx = parseInt(th.dataset.idx, 10);
                this.applyTheme(SlidesApp.THEMES[idx]);
                row.querySelectorAll('.theme-thumb').forEach(x => x.classList.remove('active'));
                th.classList.add('active');
            });
        });
    }

    renderThemeGallery() {
        const menu = document.getElementById('themeGalleryMenu');
        if (!menu) return;
        
        const header = document.createElement('div');
        header.className = 'theme-gallery-header';
        header.textContent = 'All Themes';
        menu.appendChild(header);
        
        const grid = document.createElement('div');
        grid.className = 'theme-gallery-grid';
        SlidesApp.THEMES.forEach((t, i) => {
            
            
            
            const card = document.createElement('button');
            card.className = 'theme-gallery-card';
            card.dataset.idx = String(i);
            card.title = t.name;

            const thumb = document.createElement('div');
            thumb.className = 'theme-thumb';
            thumb.style.background = t.bg;
            thumb.style.setProperty('--tt-title', t.title);
            thumb.style.setProperty('--tt-accent', t.sub);

            const preview = document.createElement('div');
            preview.className = 'tt-preview';
            const tBar = document.createElement('div');
            tBar.className = 'tt-title-bar';
            const body = document.createElement('div');
            body.className = 'tt-body';
            ['tt-line-1', 'tt-line-2', 'tt-line-3'].forEach(cls => {
                const line = document.createElement('div');
                line.className = 'tt-line ' + cls;
                body.appendChild(line);
            });
            const accent = document.createElement('div');
            accent.className = 'tt-accent-box';
            preview.appendChild(tBar);
            preview.appendChild(body);
            preview.appendChild(accent);
            thumb.appendChild(preview);

            const label = document.createElement('div');
            label.className = 'theme-gallery-label';
            label.textContent = t.name;

            card.appendChild(thumb);
            card.appendChild(label);
            card.addEventListener('click', (e) => {
                e.stopPropagation();
                this.applyTheme(SlidesApp.THEMES[i]);
                
                const row = document.getElementById('themeThumbnailRow');
                if (row) {
                    row.querySelectorAll('.theme-thumb').forEach(x => x.classList.remove('active'));
                    const match = row.querySelector(`.theme-thumb[data-idx="${i}"]`);
                    if (match) match.classList.add('active');
                }
                
                this._closePortal();
            });
            grid.appendChild(card);
        });
        menu.appendChild(grid);
    }

    applyTheme(theme) {
        if (!this.pres) return;
        
        const isGradient = theme.isGradient || /^\s*(linear|radial|conic)-gradient\(/i.test(String(theme.bg || ''));
        this.pres.slides.forEach(s => {
            if (!s.background) s.background = { type: 'color', value: '#ffffff' };
            s.background = { type: isGradient ? 'gradient' : 'color', value: theme.bg };
            
            const titleEl = s.elements.find(e => e.type === 'text');
            if (titleEl) titleEl.color = theme.title;
            
            const shapeEl = s.elements.find(e => e.type === 'shape');
            if (shapeEl) shapeEl.fill = theme.sub;
        });
        this.pushHistory();
        this.renderCanvas();
        this.renderSlideList();
        this.scheduleSave();
        this.showToast(`Theme "${theme.name}" applied.`);
    }

    applyLayout(layout) {
        if (!this.pres) return;
        const slide = this.pres.slides[this.slideIdx];
        if (!slide) return;
        slide.elements = [];
        const W = 960, H = 540;
        if (layout.name === 'Blank') {  }
        else if (layout.name === 'Title Slide') {
            slide.elements.push({ ...makeTextEl(W / 2 - 250, 180, 500, 90), fontSize: 54, bold: true, textAlign: 'center', html: 'Click to add title', color: '#1a1a1a' });
            slide.elements.push({ ...makeTextEl(W / 2 - 200, 300, 400, 50), fontSize: 24, textAlign: 'center', html: 'Click to add subtitle', color: '#666' });
        } else if (layout.name === 'Title and Content') {
            slide.elements.push({ ...makeTextEl(60, 40, 840, 70), fontSize: 36, bold: true, html: 'Click to add title', color: '#1a1a1a' });
            slide.elements.push({ ...makeTextEl(60, 130, 840, 360), fontSize: 22, html: 'Click to add text', color: '#333' });
        } else if (layout.name === 'Section Header') {
            slide.elements.push({ ...makeTextEl(W / 2 - 300, 220, 600, 100), fontSize: 60, bold: true, textAlign: 'center', html: 'Section Title', color: '#1a1a1a' });
        } else if (layout.name === 'Two Content') {
            slide.elements.push({ ...makeTextEl(60, 40, 840, 70), fontSize: 36, bold: true, html: 'Click to add title', color: '#1a1a1a' });
            slide.elements.push({ ...makeTextEl(60, 130, 400, 360), fontSize: 22, html: 'Left column', color: '#333' });
            slide.elements.push({ ...makeTextEl(500, 130, 400, 360), fontSize: 22, html: 'Right column', color: '#333' });
        } else if (layout.name === 'Comparison') {
            slide.elements.push({ ...makeTextEl(60, 40, 840, 70), fontSize: 36, bold: true, html: 'Click to add title', color: '#1a1a1a' });
            slide.elements.push({ ...makeTextEl(60, 130, 400, 60), fontSize: 24, bold: true, html: 'Option A', color: '#1a1a1a' });
            slide.elements.push({ ...makeTextEl(60, 200, 400, 290), fontSize: 20, html: 'Description...', color: '#333' });
            slide.elements.push({ ...makeTextEl(500, 130, 400, 60), fontSize: 24, bold: true, html: 'Option B', color: '#1a1a1a' });
            slide.elements.push({ ...makeTextEl(500, 200, 400, 290), fontSize: 20, html: 'Description...', color: '#333' });
        } else if (layout.name === 'Title Only') {
            slide.elements.push({ ...makeTextEl(60, 40, 840, 70), fontSize: 36, bold: true, html: 'Click to add title', color: '#1a1a1a' });
        } else if (layout.name === 'Content with Caption') {
            slide.elements.push({ ...makeTextEl(60, 40, 840, 50), fontSize: 22, bold: true, html: 'Caption', color: '#666' });
            slide.elements.push({ ...makeTextEl(60, 100, 840, 60), fontSize: 32, bold: true, html: 'Title', color: '#1a1a1a' });
            slide.elements.push({ ...makeTextEl(60, 170, 840, 320), fontSize: 22, html: 'Content...', color: '#333' });
        }
        this.pushHistory();
        this.renderCanvas();
        this.renderSlideList();
        this.scheduleSave();
        this.showToast(`Layout "${layout.name}" applied.`);
    }

    openDesigner() {
        
        const layouts = [
            { name: 'Title Slide',          desc: 'Centered title + subtitle',        icon: 'title' },
            { name: 'Title and Content',     desc: 'Title on top, body below',         icon: 'title-content' },
            { name: 'Section Header',        desc: 'Large centered title',             icon: 'section' },
            { name: 'Two Content',           desc: 'Title + two columns',              icon: 'two-col' },
            { name: 'Comparison',            desc: 'Title + side-by-side compare',     icon: 'compare' },
            { name: 'Title Only',            desc: 'Just a title placeholder',         icon: 'title-only' },
            { name: 'Blank',                 desc: 'Empty slide',                      icon: 'blank' },
            { name: 'Content with Caption',  desc: 'Caption + content',                icon: 'caption' },
        ];

        const modal = document.getElementById('designerModal');
        const grid = document.getElementById('designerLayoutGrid');
        if (!modal || !grid) return;

        
        const closeDesigner = () => {
            modal.classList.add('closing');
            setTimeout(() => { modal.classList.remove('show'); modal.classList.remove('closing'); }, 230);
        };

        
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeDesigner();
        });

        
        const closeBtn = document.getElementById('designerModalCloseBtn');
        if (closeBtn) closeBtn.addEventListener('click', closeDesigner);

        
        grid.innerHTML = '';
        layouts.forEach((layout) => {
            const card = document.createElement('button');
            card.className = 'designer-layout-card';
            card.title = `${layout.name} — ${layout.desc}`;

            const preview = document.createElement('div');
            preview.className = 'designer-layout-preview';
            this._renderLayoutPreviewIcon(preview, layout.icon);

            const name = document.createElement('div');
            name.className = 'designer-layout-name';
            name.textContent = layout.name;

            const desc = document.createElement('div');
            desc.className = 'designer-layout-desc';
            desc.textContent = layout.desc;

            card.appendChild(preview);
            card.appendChild(name);
            card.appendChild(desc);

            card.addEventListener('click', () => {
                this.applyLayout(layout);
                closeDesigner();
            });
            grid.appendChild(card);
        });

        
        modal.classList.add('show');
    }

    
    _renderLayoutPreviewIcon(container, iconType) {
        
        
        const c = container;
        c.style.position = 'relative';
        c.style.background = '#ffffff';
        c.style.border = '1px solid rgba(0,0,0,0.06)';
        c.style.borderRadius = '4px';

        const accent = 'var(--ui-accent, #f97316)';
        const titleColor = '#1a1a1a';
        const textColor = '#9ca3af';

        const addRect = (x, y, w, h, bg, br = '2px') => {
            const d = document.createElement('div');
            d.style.cssText = `position:absolute;left:${x}%;top:${y}%;width:${w}%;height:${h}%;background:${bg};border-radius:${br};pointer-events:none;`;
            c.appendChild(d);
            return d;
        };

        switch (iconType) {
            case 'title': 
                addRect(15, 28, 70, 14, titleColor);
                addRect(25, 50, 50, 6, textColor);
                break;
            case 'title-content': 
                addRect(5, 4, 90, 12, accent);
                addRect(8, 22, 84, 65, '#f3f4f6');
                break;
            case 'section': 
                addRect(15, 32, 70, 22, titleColor, '3px');
                break;
            case 'two-col': 
                addRect(5, 4, 90, 10, titleColor);
                addRect(5, 18, 43, 72, '#f3f4f6');
                addRect(52, 18, 43, 72, '#f3f4f6');
                break;
            case 'compare': 
                addRect(5, 4, 90, 10, titleColor);
                addRect(5, 18, 43, 18, accent, '3px');
                addRect(5, 40, 43, 50, '#f3f4f6');
                addRect(52, 18, 43, 18, '#2563eb', '3px');
                addRect(52, 40, 43, 50, '#f3f4f6');
                break;
            case 'title-only': 
                addRect(5, 20, 90, 12, titleColor);
                break;
            case 'blank': 
                break;
            case 'caption': 
                addRect(5, 4, 90, 6, textColor);
                addRect(5, 14, 90, 10, titleColor);
                addRect(5, 28, 90, 62, '#f3f4f6');
                break;
        }
    }

    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    previewAnimations() {
        const slide = this.pres?.slides?.[this.slideIdx];
        if (!slide || !slide.animations || slide.animations.length === 0) {
            this.showToast('No animations on this slide to preview.');
            return;
        }
        const container = this.isPresenting
            ? document.getElementById('presentSlide')
            : document.getElementById('slideCanvas');
        if (!container) return;

        
        
        
        if (this._animPreviewTimers) {
            this._animPreviewTimers.forEach(t => clearTimeout(t));
        }
        this._animPreviewTimers = [];
        
        
        container.querySelectorAll('[class*="anim-playing-"]').forEach(el => {
            Array.from(el.classList).forEach(c => {
                if (c.startsWith('anim-playing-')) el.classList.remove(c);
            });
            el.style.removeProperty('--anim-duration');
            el.style.removeProperty('--anim-delay');
        });

        this.showToast('Previewing animations…');

        
        
        let cursor = 0; 
        let lastEndTime = 0; 
        slide.animations.forEach((anim, i) => {
            const dur = Number.isFinite(anim.duration) ? anim.duration : 0.5;
            const delay = Number.isFinite(anim.delay) ? anim.delay : 0;
            const start = anim.start || 'click';

            
            let startMs;
            if (start === 'with' && i > 0) {
                
                startMs = cursor;
            } else if (start === 'after' && i > 0) {
                
                startMs = lastEndTime;
            } else {
                
                
                
                startMs = i === 0 ? 0 : lastEndTime + 150;
            }

            const endMs = startMs + delay * 1000 + dur * 1000;
            lastEndTime = endMs;
            
            
            
            if (start !== 'with') {
                cursor = endMs;
            }

            
            const applyTimer = setTimeout(() => {
                
                
                
                const target = anim.elementId
                    ? (document.getElementById(`el-${anim.elementId}`) ||
                       container.querySelector(`[data-id="${anim.elementId}"]`))
                    : null;
                if (!target) return;
                
                
                
                
                
                target.style.setProperty('--anim-duration', `${dur}s`);
                target.style.setProperty('--anim-delay', `0s`);
                
                
                void target.offsetWidth;
                target.classList.add(`anim-playing-${anim.type}`);
            }, startMs + delay * 1000);
            this._animPreviewTimers.push(applyTimer);

            
            const cleanupTimer = setTimeout(() => {
                const target = anim.elementId
                    ? (document.getElementById(`el-${anim.elementId}`) ||
                       container.querySelector(`[data-id="${anim.elementId}"]`))
                    : null;
                if (target) {
                    target.classList.remove(`anim-playing-${anim.type}`);
                    target.style.removeProperty('--anim-duration');
                    target.style.removeProperty('--anim-delay');
                }
            }, endMs + 100);
            this._animPreviewTimers.push(cleanupTimer);
        });
    }

    moveAnimation(delta) {
        const slide = this.pres?.slides?.[this.slideIdx];
        if (!slide || !slide.animations || slide.animations.length === 0) return;
        
        
        let animIdx = -1;
        if (this.selectedId) {
            animIdx = slide.animations.findIndex(a => a.elementId === this.selectedId);
        }
        if (animIdx < 0) {
            
            
            
            animIdx = slide.animations.length - 1;
        }
        const target = animIdx + delta;
        if (target < 0 || target >= slide.animations.length) return;
        
        [slide.animations[animIdx], slide.animations[target]] = [slide.animations[target], slide.animations[animIdx]];
        this.scheduleSave();
        this.renderAnimationPane();
        this._syncAnimationTimingUI?.();
        this.showToast(delta < 0 ? 'Moved earlier.' : 'Moved later.');
    }

    
    openImmersiveReader() {
        const slide = this.pres?.slides?.[this.slideIdx];
        if (!slide) return;
        const text = slide.elements
            .filter(e => e.type === 'text' && e.html)
            .map(e => e.html.replace(/<[^>]+>/g, ' '))
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
        if (!text) { this.showToast('No text to read on this slide.'); return; }
        const overlay = document.createElement('div');
        overlay.id = 'immersiveReaderOverlay';
        overlay.style.cssText = 'position:fixed;inset:0;background:#fffdf7;z-index:999999;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:48px 24px;font-family:"DM Sans",sans-serif;color:#1a1a1a;';
        const irTextDiv = document.createElement('div');
        irTextDiv.style.cssText = 'max-width:720px;font-size:24px;line-height:1.7;text-align:center;';
        irTextDiv.textContent = text;
        const irClose = document.createElement('button');
        irClose.id = 'irClose';
        irClose.style.cssText = 'padding:10px 20px;background:#f97316;color:#fff;border:none;border-radius:6px;font-size:14px;cursor:pointer;';
        irClose.textContent = 'Close (Esc)';
        const irRead = document.createElement('button');
        irRead.id = 'irRead';
        irRead.style.cssText = 'padding:10px 20px;background:#fff;color:#1a1a1a;border:1px solid #ddd;border-radius:6px;font-size:14px;cursor:pointer;';
        irRead.textContent = 'Read Aloud';
        const irBtns = document.createElement('div');
        irBtns.style.cssText = 'margin-top:32px;display:flex;gap:12px;';
        irBtns.appendChild(irClose);
        irBtns.appendChild(irRead);
        overlay.appendChild(irTextDiv);
        overlay.appendChild(irBtns);
        document.body.appendChild(overlay);
        const close = () => { overlay.classList.add('closing'); setTimeout(() => overlay.remove(), 230); };
        irClose.addEventListener('click', close);
        irRead.addEventListener('click', () => {
            if ('speechSynthesis' in window) {
                const u = new SpeechSynthesisUtterance(text);
                speechSynthesis.cancel();
                speechSynthesis.speak(u);
            } else {
                this.showToast('Speech synthesis not supported in this browser.');
            }
        });
        const escHandler = (e) => { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', escHandler); } };
        document.addEventListener('keydown', escHandler);
    }

    
    async loadIconLibrary() {
        try {
            const r = await fetch('/assets/data/icons.emeraldcore');
            if (!r.ok) throw new Error(`HTTP ${r.status} ${r.statusText}`);
            const text = await r.text();
            const data = JSON.parse(stripComments(text));
            window.ICON_DB  = data.icons;
            window.ICON_CATS = data.categories;
            console.log(`Icon library loaded: ${data.icons.length} icons, ${data.categories.length} categories`);
        } catch (err) {
            console.error('Failed to load icons.emeraldcore:', err);
            window.ICON_DB  = [];
            window.ICON_CATS = ['All'];
        }
    }

    
    openIconPicker() {
        if (!window.ICON_DB || !window.ICON_DB.length) {
            const reason = window.ICON_DB && window.ICON_DB.length === 0
                ? 'Icon library failed to load — check console for details.'
                : 'Icon library not loaded.';
            this.showToast(reason);
            return;
        }
        const self = this;
        const allIcons = window.ICON_DB;
        const categories = window.ICON_CATS || ['All'];
        const BATCH = 120;
        const svgWrap = (inner) =>
            `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

        const overlay = document.createElement('div');
        overlay.className = 'delete-modal';
        overlay.innerHTML = `
            <div class="delete-modal-content icon-picker-content">
                <button class="modal-close-btn">&times;</button>
                <div class="icons-modal-header">
                    <div class="delete-modal-icon" style="background:#f97316;">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></svg>
                    </div>
                    <h3 class="delete-modal-title">Insert Icon</h3>
                    <p class="icons-modal-message icon-picker-count">${allIcons.length} icons available</p>
                </div>
                <div class="delete-modal-body icon-picker-body">
                    <div class="icon-picker-search-row">
                        <input type="text" id="iconSearchInput" placeholder="Search icons… e.g. arrow, mail, star" autocomplete="off" />
                    </div>
                    <div class="icon-picker-cats">
                        ${categories.map(c => `<button class="icon-cat-btn${c==='All'?' active':''}" data-cat="${c}">${c}</button>`).join('')}
                    </div>
                    <div class="icon-picker-grid-scroll" id="iconGridScroll">
                        <div class="icon-picker-grid" id="iconGrid"></div>
                    </div>
                </div>
            </div>`;
        document.body.appendChild(overlay);
        requestAnimationFrame(() => overlay.classList.add('show'));

        const close = () => { overlay.classList.add('closing'); setTimeout(() => overlay.remove(), 230); };
        overlay.querySelector('.modal-close-btn').addEventListener('click', close);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

        
        let currentCat = 'All';
        let currentSearch = '';
        let filtered = allIcons;
        let renderedCount = 0;

        function filterIcons() {
            const q = currentSearch.toLowerCase().trim();
            if (currentCat === 'All') {
                filtered = q ? allIcons.filter(ic => {
                    const haystack = (ic.name + ' ' + ic.tags).toLowerCase();
                    return haystack.includes(q);
                }) : allIcons;
            } else {
                filtered = allIcons.filter(ic => ic.category === currentCat);
                if (q) {
                    filtered = filtered.filter(ic => {
                        const haystack = (ic.name + ' ' + ic.tags).toLowerCase();
                        return haystack.includes(q);
                    });
                }
            }
            renderedCount = 0;
            renderBatch(true);
        }

        function renderBatch(reset) {
            const grid = overlay.querySelector('#iconGrid');
            if (reset) grid.innerHTML = '';
            const end = Math.min(renderedCount + BATCH, filtered.length);
            for (let i = renderedCount; i < end; i++) {
                const ic = filtered[i];
                const btn = document.createElement('button');
                btn.className = 'icon-pick';
                btn.dataset.idx = String(i);
                btn.title = ic.name;
                btn.innerHTML = svgWrap(ic.svg);
                btn.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    const svgStr = `<svg viewBox="0 0 24 24" fill="none" stroke="#374151" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;display:block;">${ic.svg}</svg>`;
                    const el = { id: uid(), type: 'shape', x: 380, y: 220, w: 80, h: 80, r: 0, z: 1, shape: 'icon', svg: svgStr, fill: 'none', stroke: '#374151', strokeWidth: 2, opacity: 1 };
                    self.addElement(el);
                    self.showToast(`Inserted "${ic.name}" icon.`);
                    close();
                });
                grid.appendChild(btn);
            }
            renderedCount = end;

            
            const countLabel = overlay.querySelector('.icon-picker-count');
            countLabel.textContent = `${filtered.length} icons available`;
        }

        
        const scrollContainer = overlay.querySelector('#iconGridScroll');
        scrollContainer.addEventListener('scroll', () => {
            const threshold = 60;
            if (scrollContainer.scrollTop + scrollContainer.clientHeight >= scrollContainer.scrollHeight - threshold) {
                if (renderedCount < filtered.length) {
                    renderBatch(false);
                }
            }
        });

        
        const searchInput = overlay.querySelector('#iconSearchInput');
        let searchTimer = null;
        searchInput.addEventListener('input', () => {
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => {
                currentSearch = searchInput.value;
                filterIcons();
            }, 150);
        });
        searchInput.focus();

        
        overlay.querySelectorAll('.icon-cat-btn').forEach(btn => {
            btn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                overlay.querySelectorAll('.icon-cat-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentCat = btn.dataset.cat;
                filterIcons();
            });
        });

        
        filterIcons();
    }


    openLinkModal() {
        const el = this.selectedId ? this.getElement(this.selectedId) : null;
        if (!el) { this.showToast('Select an element to add a link.'); return; }

        const overlay = document.createElement('div');
        overlay.className = 'delete-modal';
        overlay.innerHTML = `
            <div class="delete-modal-content">
                <div class="delete-modal-header">
                    <div class="delete-modal-icon" style="background:#2563eb;">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
                            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
                        </svg>
                    </div>
                    <h3 class="delete-modal-title">Insert Hyperlink</h3>
                </div>
                <div class="delete-modal-body" style="padding-top:0;">
                    <label style="display:block;font-size:0.82rem;color:#666;margin-bottom:6px;font-weight:500;">Link URL</label>
                    <input type="url" id="linkUrlInput" value="${escapeHtml(el.link || 'https://')}" placeholder="https://example.com" />
                </div>
                <div class="delete-modal-actions" style="${el.link ? 'justify-content:flex-start;' : ''}">
                    ${el.link ? '<button class="delete-modal-btn" id="removeLinkBtn" style="background:rgba(217,48,37,.08);color:#d93025;border:1px solid rgba(217,48,37,.2);">Remove Link</button>' : ''}
                    <button class="delete-modal-btn delete-modal-btn-cancel" id="linkCancelBtn">Cancel</button>
                    <button class="delete-modal-btn" id="linkSaveBtn" style="background:#2563eb;color:#fff;border:1px solid rgba(37,99,235,.3);">Save Link</button>
                </div>
            </div>`;
        document.body.appendChild(overlay);
        requestAnimationFrame(() => overlay.classList.add('show'));

        const input = overlay.querySelector('#linkUrlInput');
        input.focus();
        input.select();

        const close = () => { overlay.classList.add('closing'); setTimeout(() => overlay.remove(), 230); };

        overlay.querySelector('#linkCancelBtn').addEventListener('click', close);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

        overlay.querySelector('#linkSaveBtn').addEventListener('click', () => {
            const url = input.value.trim();
            if (!url) return;
            el.link = url;
            this.pushHistory();
            this.scheduleSave();
            this.renderCanvas();
            this.showToast(`Linked to ${url}.`);
            close();
        });

        const removeBtn = overlay.querySelector('#removeLinkBtn');
        if (removeBtn) {
            removeBtn.addEventListener('click', () => {
                delete el.link;
                this.pushHistory();
                this.scheduleSave();
                this.renderCanvas();
                this.showToast('Link removed.');
                close();
            });
        }
    }

    insertComment() {
        if (!this.pres || !this._canEditShared()) return;
        const slide = this.pres.slides[this.slideIdx];
        const el = this.selectedId ? this.getElement(this.selectedId) : null;
        
        
        const cx = el ? el.x + el.w + 10 : 970;
        const cy = el ? el.y : 10;

        this._openCommentComposer({
            title: 'New Comment',
            saveLabel: 'Add Comment',
            placeholder: 'Write a comment...',
            onSubmit: (text) => {
                if (!slide.comments) slide.comments = [];
                slide.comments.push({ id: uid(), text, author: 'You', ts: Date.now(), resolved: false, replies: [], x: cx, y: cy, elementId: el ? el.id : null });
                this.scheduleSave();
                this.renderCanvas();
                this.showToast('Comment added.');
            }
        });
    }

    
    
    _openCommentComposer({ title, saveLabel, placeholder, onSubmit }) {
        if (!this._canEditShared()) return;
        document.querySelector('.comment-popup')?.remove();
        const overlay = document.createElement('div');
        overlay.className = 'delete-modal';
        overlay.innerHTML = `
            <div class="comment-modal" role="dialog" aria-label="${escapeHtml(title)}">
                <div class="modal-head">
                    <div class="modal-icon">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                    </div>
                    <h3>${escapeHtml(title)}</h3>
                </div>
                <div class="modal-body">
                    <div class="field">
                        <textarea id="commentInput" rows="3" placeholder="${escapeHtml(placeholder || 'Write a comment...')}"></textarea>
                    </div>
                </div>
                <div class="modal-foot">
                    <button class="btn ghost" id="commentCancelBtn">Cancel</button>
                    <button class="btn primary" id="commentSaveBtn">${escapeHtml(saveLabel || 'Save')}</button>
                </div>
            </div>`;
        document.body.appendChild(overlay);
        requestAnimationFrame(() => overlay.classList.add('show'));

        const textarea = overlay.querySelector('#commentInput');
        textarea.focus();

        const close = () => { overlay.classList.add('closing'); setTimeout(() => overlay.remove(), 230); };

        overlay.querySelector('#commentCancelBtn').addEventListener('click', close);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

        overlay.querySelector('#commentSaveBtn').addEventListener('click', () => {
            const text = textarea.value.trim();
            if (!text) { textarea.focus(); this.showToast('Write a comment first.'); return; }
            onSubmit(text);
            close();
        });
    }

    
    _openReplyComposer(comment, ci) {
        this._openCommentComposer({
            title: 'Reply',
            saveLabel: 'Reply',
            placeholder: 'Write a reply...',
            onSubmit: (text) => {
                if (!comment.replies) comment.replies = [];
                comment.replies.push({ id: uid(), text, author: 'You', ts: Date.now() });
                this.scheduleSave();
                this.renderCanvas();
                const newPin = document.getElementById('slideCanvas')?.querySelector(`[data-comment-idx="${ci}"]`);
                if (newPin) this.showCommentPopup(comment, ci, newPin);
                this.showToast('Reply added.');
            }
        });
    }

    showCommentPopup(comment, ci, pinEl) {
        
        document.querySelector('.comment-popup')?.remove();

        const popup = document.createElement('div');
        popup.className = 'comment-popup';
        popup.dataset.commentIdx = ci;
        let html = '';
        html += '<div class="comment-popup-header">';
        html += `<div class="comment-popup-avatar">${escapeHtml((comment.author || 'Y').charAt(0))}</div>`;
        html += `<span class="comment-popup-author">${escapeHtml(comment.author || 'You')}</span>`;
        html += `<span class="comment-popup-time">${formatDate(comment.ts)}</span>`;
        html += '<button class="comment-popup-close" aria-label="Close">&times;</button>';
        html += '</div>';
        html += `<div class="comment-popup-body">${escapeHtml(comment.text)}</div>`;
        if (comment.quote) html += `<div class="comment-popup-quote">&ldquo;${escapeHtml(comment.quote)}&rdquo;</div>`;
        if (comment.replies && comment.replies.length) {
            html += '<div class="comment-popup-replies">';
            comment.replies.forEach(r => {
                html += `<div class="comment-popup-reply"><strong>${escapeHtml(r.author || 'You')}</strong> ${escapeHtml(r.text)}`;
                html += `<span class="reply-time">${formatDate(r.ts)}</span></div>`;
            });
            html += '</div>';
        }
        html += '<div class="comment-popup-actions">';
        html += '<button class="comment-reply-btn">Reply</button>';
        html += `<button class="comment-resolve-btn">${comment.resolved ? 'Unresolve' : 'Resolve'}</button>`;
        html += '<button class="comment-delete-btn">Delete</button>';
        html += '</div>';
        popup.innerHTML = html;
        
        document.body.appendChild(popup);
        this._positionCommentPopup(pinEl, popup);

        popup.querySelector('.comment-popup-close').addEventListener('click', () => popup.remove());
        popup.querySelector('.comment-reply-btn').addEventListener('click', () => this._openReplyComposer(comment, ci));
        popup.querySelector('.comment-resolve-btn').addEventListener('click', () => {
            if (!this._canEditShared()) return;
            comment.resolved = !comment.resolved;
            this.scheduleSave();
            this.renderCanvas();
            const newPin = document.getElementById('slideCanvas')?.querySelector(`[data-comment-idx="${ci}"]`);
            if (newPin) this.showCommentPopup(comment, ci, newPin);
            this.showToast(comment.resolved ? 'Comment resolved.' : 'Comment unresolved.');
        });
        popup.querySelector('.comment-delete-btn').addEventListener('click', () => {
            if (!this._canEditShared()) return;
            const slide = this.pres.slides[this.slideIdx];
            slide.comments.splice(ci, 1);
            this.scheduleSave();
            popup.remove();
            this.renderCanvas();
            this.showToast('Comment deleted.');
        });
    }

    
    
    _positionCommentPopup(pinEl, popupEl) {
        let anchor = pinEl;
        if (!anchor) {
            anchor = document.getElementById('slideCanvas')?.querySelector(`[data-comment-idx="${popupEl.dataset.commentIdx}"]`);
        }
        if (!anchor) return;
        const r = anchor.getBoundingClientRect();
        popupEl.style.left = `${r.right + 8}px`;
        popupEl.style.top = `${r.top - 4}px`;
        requestAnimationFrame(() => {
            const pr = popupEl.getBoundingClientRect();
            const m = 8;
            if (pr.left < m) popupEl.style.left = `${m}px`;
            if (pr.top < m) popupEl.style.top = `${m}px`;
            if (pr.right > window.innerWidth - m) popupEl.style.left = `${Math.max(m, window.innerWidth - pr.width - m)}px`;
            if (pr.bottom > window.innerHeight - m) popupEl.style.top = `${Math.max(m, window.innerHeight - pr.height - m)}px`;
        });
    }

    openSymbolPicker() {
        const toolbar = document.getElementById('symbolToolbar');
        const symBtn = document.getElementById('insertSymbolBtn');
        if (!toolbar) return;
        
        if (toolbar.classList.contains('visible')) {
            toolbar.classList.remove('visible');
            if (symBtn) symBtn.classList.remove('active');
            return;
        }
        
        document.getElementById('drawToolbar')?.classList.remove('visible');
        toolbar.classList.add('visible');
        if (symBtn) symBtn.classList.add('active');

        
        toolbar.querySelectorAll('.sym-bar-btn').forEach(btn => {
            
            const newBtn = btn.cloneNode(true);
            btn.parentNode.replaceChild(newBtn, btn);
            newBtn.addEventListener('click', () => {
                const sym = newBtn.dataset.s;

                
                if (this.editingId) {
                    const domEl = document.getElementById(`el-${this.editingId}`);
                    const content = domEl?.querySelector('.text-content');
                    if (content) {
                        
                        content.focus();
                        const sel = window.getSelection();
                        if (sel.rangeCount > 0) {
                            const range = sel.getRangeAt(0);
                            range.deleteContents();
                            const textNode = document.createTextNode(sym);
                            range.insertNode(textNode);
                            
                            range.setStartAfter(textNode);
                            range.setEndAfter(textNode);
                            sel.removeAllRanges();
                            sel.addRange(range);
                        } else {
                            
                            content.textContent += sym;
                        }
                        
                        const el = this.getElement(this.editingId);
                        if (el) {
                            el.html = content.innerHTML;
                            this.scheduleSave();
                        }
                        this.showToast(`Inserted "${sym}"`);
                        return;
                    }
                }

                
                if (this.selectedId) {
                    const el = this.getElement(this.selectedId);
                    if (el && el.type === 'text') {
                        this.enterTextEditing(el.id);
                        
                        setTimeout(() => {
                            const domEl = document.getElementById(`el-${el.id}`);
                            const content = domEl?.querySelector('.text-content');
                            if (content) {
                                content.focus();
                                const sel = window.getSelection();
                                if (sel.rangeCount > 0) {
                                    const range = sel.getRangeAt(0);
                                    range.deleteContents();
                                    const textNode = document.createTextNode(sym);
                                    range.insertNode(textNode);
                                    range.setStartAfter(textNode);
                                    range.setEndAfter(textNode);
                                    sel.removeAllRanges();
                                    sel.addRange(range);
                                } else {
                                    content.textContent += sym;
                                }
                                el.html = content.innerHTML;
                                this.scheduleSave();
                            }
                            this.showToast(`Inserted "${sym}"`);
                        }, 60);
                        return;
                    }
                }

                
                const newEl = makeTextEl(380, 220, 80, 80);
                newEl.html = sym;
                newEl.fontSize = 48;
                newEl.textAlign = 'center';
                this.addElement(newEl);
                this.showToast(`Inserted "${sym}"`);
            });
        });

        
        document.getElementById('symbolDoneBtn')?.addEventListener('click', () => {
            toolbar.classList.remove('visible');
            document.getElementById('insertSymbolBtn')?.classList.remove('active');
        });
    }

    setZoom(scale) {
        this.scale = clamp(scale, 0.2, 4);
        const scaler = document.getElementById('slideCanvasScaler');
        if (scaler) scaler.style.transform = `scale(${this.scale})`;
        const zs = document.getElementById('zoomStatus');
        if (zs) zs.textContent = Math.round(this.scale * 100) + '%';
        this.renderRulers();
    }

    renderRulers() {
        
        
        
        const top = document.getElementById('rulerTop');
        const left = document.getElementById('rulerLeft');
        if (!top || !left) return;
        const editor = document.getElementById('editorContent');
        const canvas = document.getElementById('slideCanvas');
        if (!editor || !canvas) return;
        const editorRect = editor.getBoundingClientRect();
        const canvasRect = canvas.getBoundingClientRect();
        
        const offsetX = canvasRect.left - editorRect.left;
        const offsetY = canvasRect.top - editorRect.top;
        const scale = this.scale || 1;
        const visW = canvasRect.width;  
        const visH = canvasRect.height; 

        
        
        
        
        let minorStep, majorStep;
        if (scale < 0.4)      { minorStep = 100; majorStep = 200; }
        else if (scale < 0.8) { minorStep = 50;  majorStep = 100; }
        else if (scale < 1.6) { minorStep = 25;  majorStep = 100; }
        else if (scale < 3.0) { minorStep = 10;  majorStep = 50;  }
        else                  { minorStep = 5;   majorStep = 25;  }

        
        
        let topHtml = '';
        for (let x = 0; x <= 960; x += minorStep) {
            const px = offsetX + x * scale;
            
            if (px < -2 || px > editorRect.width + 2) continue;
            const isMajor = (x % majorStep === 0);
            const isMid = !isMajor && (majorStep % (minorStep * 2) === 0) && (x % (minorStep * 2) === 0);
            const h = isMajor ? 11 : (isMid ? 7 : 4);
            topHtml += `<div class="ruler-tick ruler-tick-x" style="left:${px}px;height:${h}px;"></div>`;
            if (isMajor && x > 0) {
                topHtml += `<span class="ruler-label ruler-label-x" style="left:${px + 2}px;">${x}</span>`;
            }
        }
        top.innerHTML = topHtml;
        
        let leftHtml = '';
        for (let y = 0; y <= 540; y += minorStep) {
            const px = offsetY + y * scale;
            if (px < -2 || px > editorRect.height + 2) continue;
            const isMajor = (y % majorStep === 0);
            const isMid = !isMajor && (majorStep % (minorStep * 2) === 0) && (y % (minorStep * 2) === 0);
            const w = isMajor ? 11 : (isMid ? 7 : 4);
            leftHtml += `<div class="ruler-tick ruler-tick-y" style="top:${px}px;width:${w}px;"></div>`;
            if (isMajor && y > 0) {
                leftHtml += `<span class="ruler-label ruler-label-y" style="top:${px + 2}px;">${y}</span>`;
            }
        }
        left.innerHTML = leftHtml;
    }

    
    
    
    
    
    _rulerRafPending = false;
    _rulerObserver = null;
    _scheduleRulerRender() {
        if (this._rulerRafPending) return;
        this._rulerRafPending = true;
        requestAnimationFrame(() => {
            this._rulerRafPending = false;
            this.renderRulers();
        });
    }

    _setupRulerObserver() {
        if (this._rulerObserver) return;
        const editor = document.getElementById('editorContent');
        if (!editor || typeof ResizeObserver === 'undefined') return;
        this._rulerObserver = new ResizeObserver(() => {
            this._scheduleRulerRender();
        });
        this._rulerObserver.observe(editor);
        
        
        
        const wrapper = document.getElementById('slideCanvasWrapper');
        if (wrapper) this._rulerObserver.observe(wrapper);
        
        
        const watch = (el) => {
            if (!el) return;
            el.addEventListener('transitionend', () => this._scheduleRulerRender());
        };
        watch(document.getElementById('slidesSidebar'));
        watch(document.getElementById('editorColumn'));
        watch(document.getElementById('editorArea'));
        watch(document.getElementById('presenterNotesPanel'));
        watch(document.getElementById('animationPane'));
    }

    fitZoom() {
        const wrapper = document.getElementById('slideCanvasWrapper');
        if (!wrapper) { this.setZoom(1); return; }
        const rect = wrapper.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const padding = 40;
        const sx = Math.max(0.05, (rect.width - padding) / 960);
        const sy = Math.max(0.05, (rect.height - padding) / 540);
        this.setZoom(Math.min(sx, sy, 1));
    }

    setupSidebarToggle() {
        document.getElementById('sidebarToggle')?.addEventListener('click', () => {
            const sidebar = document.getElementById('slidesSidebar');
            if (!sidebar) return;
            
            
            if (window.innerWidth <= 1023) {
                sidebar.classList.toggle('mobile-open');
                
                let backdrop = document.querySelector('.sidebar-backdrop');
                if (!backdrop) {
                    backdrop = document.createElement('div');
                    backdrop.className = 'sidebar-backdrop';
                    backdrop.addEventListener('click', () => {
                        sidebar.classList.remove('mobile-open');
                        backdrop.classList.remove('visible');
                    });
                    sidebar.parentElement.insertBefore(backdrop, sidebar.nextSibling);
                }
                if (sidebar.classList.contains('mobile-open')) {
                    backdrop.classList.add('visible');
                } else {
                    backdrop.classList.remove('visible');
                }
            } else {
                sidebar.classList.toggle('collapsed');
                
                
                this._scheduleRulerRender();
                setTimeout(() => this._scheduleRulerRender(), 260);
                setTimeout(() => this._scheduleRulerRender(), 460);
            }
        });
    }

    
    updateRibbonState() {
        const el = this.selectedId ? this.getElement(this.selectedId) : null;
        const isText  = el?.type === 'text';
        const isShape = el?.type === 'shape';
        const isImg   = el?.type === 'image';
        const isTable = el?.type === 'table';
        const hasEl   = !!el;
        const setRibbonGroupEnabled = (group, enabled) => {
            if (!group) return;
            group.style.opacity = '';
            group.style.pointerEvents = '';
            Array.from(group.children).forEach((child) => {
                const isLabel = child.classList.contains('group-label') || child.classList.contains('font-group-label');
                child.style.opacity = isLabel || enabled ? '1' : '0.45';
                child.style.pointerEvents = isLabel || enabled ? 'auto' : 'none';
            });
        };

        
        const tfg = document.getElementById('textFormatGroup');
        if (tfg) {
            setRibbonGroupEnabled(tfg, isText || isTable);
        }

        
        const pg = document.getElementById('paragraphGroup');
        if (pg) {
            setRibbonGroupEnabled(pg, isText || isTable);
        }

        
        
        
        const shapeTab = document.getElementById('shapeFormatTab');
        if (shapeTab) {
            const wasHidden = shapeTab.hasAttribute('hidden');
            if (isShape) {
                shapeTab.removeAttribute('hidden');
                
                if (wasHidden && this._activeTab !== 'shape-format') {
                    this._previousTab = this._activeTab;
                    shapeTab.click();
                }
            } else {
                
                if (this._activeTab === 'shape-format') {
                    const restoreBtn = document.querySelector(`.ribbon-tab[data-tab="${this._ribbonRestoreTab()}"]`);
                    restoreBtn?.click();
                }
                shapeTab.setAttribute('hidden', '');
            }
        }

        const imageTab = document.getElementById('imageFormatTab');
        if (imageTab) {
            const wasHidden = imageTab.hasAttribute('hidden');
            if (isImg) {
                imageTab.removeAttribute('hidden');
                
                if (wasHidden && this._activeTab !== 'image-format') {
                    this._previousTab = this._activeTab;
                    imageTab.click();
                }
                this._syncImageFormatControls(el);
            } else {
                
                if (this._activeTab === 'image-format') {
                    const restoreBtn = document.querySelector(`.ribbon-tab[data-tab="${this._ribbonRestoreTab()}"]`);
                    restoreBtn?.click();
                }
                imageTab.setAttribute('hidden', '');
            }
        }

        const tableTab = document.getElementById('tableDesignTab');
        if (tableTab) {
            const wasHidden = tableTab.hasAttribute('hidden');
            if (isTable) {
                tableTab.removeAttribute('hidden');
                
                if (wasHidden && this._activeTab !== 'table-design') {
                    this._previousTab = this._activeTab;
                    tableTab.click();
                }
                this._syncTableDesignControls(el);
            } else {
                
                if (this._activeTab === 'table-design') {
                    const restoreBtn = document.querySelector(`.ribbon-tab[data-tab="${this._ribbonRestoreTab()}"]`);
                    restoreBtn?.click();
                }
                tableTab.setAttribute('hidden', '');
            }
        }

        
        const ag = document.getElementById('arrangeGroup');
        if (ag) {
            setRibbonGroupEnabled(ag, hasEl);
        }

        
        const bgGroup = document.getElementById('backgroundGroup');
        if (bgGroup) {
            setRibbonGroupEnabled(bgGroup, !!this.currentSlide);
        }

        
        const expGroup = document.getElementById('exportGroup');
        if (expGroup) {
            setRibbonGroupEnabled(expGroup, !!this.pres);
        }

        
        if (isText) {
            document.getElementById('boldBtn')?.classList.toggle('active', el.bold);
            document.getElementById('italicBtn')?.classList.toggle('active', el.italic);
            document.getElementById('underlineBtn')?.classList.toggle('active', el.underline);

            
            const align = el.textAlign || 'left';
            document.getElementById('alignLeftBtn')?.classList.toggle('active', align === 'left');
            document.getElementById('alignCenterBtn')?.classList.toggle('active', align === 'center');
            document.getElementById('alignRightBtn')?.classList.toggle('active', align === 'right');

            
            
            let effectiveListType = el.listType || '';
            const contentEl = document.getElementById(`el-${el.id}`)?.querySelector('.text-content');
            if (contentEl) {
                
                const hasRealOl = this._hasRealList(contentEl, 'ol');
                const hasRealUl = this._hasRealList(contentEl, 'ul');
                if (hasRealOl) effectiveListType = 'ol';
                else if (hasRealUl) effectiveListType = 'ul';
                else effectiveListType = '';
                
                el.listType = effectiveListType;
            }
            
            const ffDd = document.getElementById('fontFamilyDropdown');
            const ffVal = ffDd?.querySelector('.dropdown-value');
            if (ffVal) {
                const ff = (this.editingId && this._selectionComputed('fontFamily')) || el.fontFamily || 'DM Sans';
                ffVal.textContent = this._fontLabelFor(ffDd, ff);
            }
            
            const fsVal = document.getElementById('fontSizeDropdown')?.querySelector('.dropdown-value');
            if (fsVal) {
                let fs = el.fontSize || 24;
                if (this.editingId) {
                    const live = parseFloat(this._selectionComputed('fontSize'));
                    if (isFinite(live) && live > 0) fs = Math.round(live * 10) / 10;
                }
                fsVal.textContent = fs;
            }
            
            const textTint = this.editingId ? this._selectionTint('color') : (el.color || '');
            const highlightTint = this.editingId ? this._selectionTint('backgroundColor') : (el.highlight || '');
            this._syncColorDropdown(document.getElementById('fontColorDropdown'), textTint);
            this._syncColorDropdown(document.getElementById('highlightColorDropdown'), highlightTint);
        }

        if (isTable) {
            const editingTable = this.editingId === el.id;
            if (editingTable) {
                const weight = this._selectionComputed('fontWeight');
                const decoration = this._selectionComputed('textDecoration') || '';
                document.getElementById('boldBtn')?.classList.toggle('active', weight === 'bold' || parseInt(weight, 10) >= 600);
                document.getElementById('italicBtn')?.classList.toggle('active', this._selectionComputed('fontStyle') === 'italic');
                document.getElementById('underlineBtn')?.classList.toggle('active', decoration.includes('underline'));
            } else {
                document.getElementById('boldBtn')?.classList.toggle('active', !!el.bold);
                document.getElementById('italicBtn')?.classList.toggle('active', !!el.italic);
                document.getElementById('underlineBtn')?.classList.toggle('active', !!el.underline);
            }

            const ffDd2 = document.getElementById('fontFamilyDropdown');
            const ffVal2 = ffDd2?.querySelector('.dropdown-value');
            if (ffVal2) {
                const ff2 = (editingTable && this._selectionComputed('fontFamily')) || el.fontFamily || 'DM Sans';
                ffVal2.textContent = this._fontLabelFor(ffDd2, ff2);
            }

            const fsVal2 = document.getElementById('fontSizeDropdown')?.querySelector('.dropdown-value');
            if (fsVal2) {
                let fs2 = el.fontSize || 16;
                if (editingTable) {
                    const live2 = parseFloat(this._selectionComputed('fontSize'));
                    if (isFinite(live2) && live2 > 0) fs2 = Math.round(live2 * 10) / 10;
                }
                fsVal2.textContent = fs2;
            }

            const tblTint = editingTable ? (this._selectionTint('color') || el.color || '') : (el.color || '');
            this._syncColorDropdown(document.getElementById('fontColorDropdown'), tblTint);
            this._syncColorDropdown(document.getElementById('highlightColorDropdown'), editingTable ? (this._selectionTint('backgroundColor') || '') : '');

            const coord = this._tableActiveCoord(el);
            const cellData = this._tableCellData(el, coord.r, coord.c) || {};
            const align = cellData.align || ((el.headerRow && coord.r === 0) ? 'center' : 'left');
            document.getElementById('alignLeftBtn')?.classList.toggle('active', align === 'left');
            document.getElementById('alignCenterBtn')?.classList.toggle('active', align === 'center');
            document.getElementById('alignRightBtn')?.classList.toggle('active', align === 'right');
        }

        if (!isText && !isTable) {
            document.getElementById('alignLeftBtn')?.classList.remove('active');
            document.getElementById('alignCenterBtn')?.classList.remove('active');
            document.getElementById('alignRightBtn')?.classList.remove('active');
            document.getElementById('boldBtn')?.classList.remove('active');
            document.getElementById('italicBtn')?.classList.remove('active');
            document.getElementById('underlineBtn')?.classList.remove('active');
        }

        if (isShape) {
            const fillSwatch = document.getElementById('fillColorSwatch');
            if (fillSwatch) {
                if (el.fill === 'none') {
                    fillSwatch.style.background = 'transparent';
                    fillSwatch.style.border = '2px dashed #999';
                } else {
                    fillSwatch.style.background = el.fill;
                    fillSwatch.style.border = '1px solid rgba(0,0,0,0.15)';
                }
            }
            
            const strokeSwatch = document.getElementById('strokeColorSwatch');
            if (strokeSwatch) {
                if (el.stroke === 'none' || !el.stroke) {
                    strokeSwatch.style.background = 'transparent';
                    strokeSwatch.style.border = '2px dashed #999';
                } else {
                    strokeSwatch.style.background = el.stroke;
                    strokeSwatch.style.border = '2px solid ' + el.stroke;
                }
            }
            
            const swLabel = document.getElementById('strokeWidthLabel');
            if (swLabel) {
                const w = el.strokeWidth || 2;
                if (w === 0) swLabel.textContent = 'None';
                else swLabel.textContent = w + ' pt';
            }
        }

        this.updateListRollStates();
        this._syncTableToolbar();
    }

    updateStatusBar() {
        const numEl = document.getElementById('slideNumStatus');
        if (numEl && this.pres) {
            numEl.textContent = `Slide ${this.slideIdx + 1} of ${this.pres.slides.length}`;
        }
        const elEl = document.getElementById('elementStatus');
        if (elEl) {
            const el = this.selectedId ? this.getElement(this.selectedId) : null;
            elEl.textContent = el ? `${el.type.charAt(0).toUpperCase() + el.type.slice(1)} selected` : 'No selection';
        }
    }


    

    openFileModal() {
        const modal = document.getElementById('fileModal');
        if (!modal || !this.pres) return;
        
        const nameInput = document.getElementById('fileModalNameInput');
        if (nameInput) nameInput.value = this.pres.title || 'Untitled Presentation';
        modal.classList.add('show');
    }

    closeFileModal() {
        const modal = document.getElementById('fileModal');
        if (!modal) return;
        
        const nameInput = document.getElementById('fileModalNameInput');
        if (nameInput && this.pres && this._canEditShared()) {
            const newTitle = nameInput.value.trim() || 'Untitled Presentation';
            if (newTitle !== this.pres.title) {
                this.pres.title = newTitle;
                const titleInput = document.getElementById('presentationTitle');
                if (titleInput) titleInput.value = newTitle;
                this.scheduleSave();
            }
        }
        modal.classList.add('closing');
        setTimeout(() => { modal.classList.remove('show'); modal.classList.remove('closing'); }, 250);
        
        this._switchTab('home');
    }

    exportSVGs() {
        if (!this.pres) { this.showToast('No presentation open.'); return; }
        const slides = this.pres.slides;
        if (!slides || slides.length === 0) { this.showToast('No slides to export.'); return; }

        
        const svgStrings = slides.map((slide, i) => {
            const w = 960, h = 540;
            let svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`;

            
            const bg = slide.bg || '#ffffff';
            if (bg.includes('gradient')) {
                svgContent += `<defs><linearGradient id="slideBg${i}" x1="0%" y1="0%" x2="100%" y2="100%">`;
                
                const colors = bg.match(/#[0-9a-fA-F]{6}/g) || ['#667eea', '#764ba2'];
                colors.forEach((c, ci) => {
                    svgContent += `<stop offset="${ci * 100 / Math.max(colors.length - 1, 1)}%" style="stop-color:${c}"/>`;
                });
                svgContent += `</linearGradient></defs>`;
                svgContent += `<rect width="${w}" height="${h}" fill="url(#slideBg${i})"/>`;
            } else {
                svgContent += `<rect width="${w}" height="${h}" fill="${bg}"/>`;
            }

            
            (slide.elements || []).forEach(el => {
                if (el.type === 'text' && el.html) {
                    const fontSize = el.fontSize || 24;
                    const fontFamily = fontStack(el.fontFamily || 'DM Sans');
                    const fill = el.fill || '#1a1a1a';
                    const anchor = el.textAlign === 'center' ? 'middle' : (el.textAlign === 'right' ? 'end' : 'start');
                    const x = el.textAlign === 'center' ? el.x + el.w / 2 : (el.textAlign === 'right' ? el.x + el.w : el.x + 4);
                    svgContent += `<text x="${x}" y="${el.y + fontSize}" font-size="${fontSize}" font-family="${fontFamily}" fill="${fill}" text-anchor="${anchor}">${escapeHtml(stripHtmlToText(el.html))}</text>`;
                } else if (el.type === 'shape' && el.svg) {
                    svgContent += `<g transform="translate(${el.x},${el.y})"><svg width="${el.w}" height="${el.h}" viewBox="0 0 ${el.w} ${el.h}">${el.svg}</svg></g>`;
                } else if (el.type === 'shape') {
                    
                    const shapeFill = el.fill || '#e5e7eb';
                    const shapeStroke = el.stroke || 'none';
                    const shapeStrokeW = el.strokeWidth || 0;
                    const shapeSvgContent = shapeSVG(el.shape, shapeFill, shapeStroke, shapeStrokeW, el.cornerRadius, el.svgPath);
                    svgContent += `<g transform="translate(${el.x},${el.y}) scale(${el.w/100},${el.h/100})" opacity="${el.opacity || 1}">${shapeSvgContent.replace(/<svg[^>]*>/, '').replace(/<\/svg>/, '')}</g>`;
                } else if (el.type === 'image' && el.src) {
                    svgContent += `<image x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}" href="${el.src}" opacity="${el.opacity || 1}"/>`;
                } else if (el.type === 'table') {
                    const holder = this._buildTableDOM(el);
                    holder.style.cssText = 'position:relative;width:100%;height:100%;';
                    const tbl = holder.querySelector('table');
                    if (tbl) tbl.style.height = '100%';
                    svgContent += `<foreignObject x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}">` +
                        `<div xmlns="http://www.w3.org/1999/xhtml" style="width:100%;height:100%;">${holder.outerHTML}</div>` +
                        `</foreignObject>`;
                }
            });

            svgContent += '</svg>';
            return { name: `slide_${i + 1}.svg`, content: svgContent };
        });

        
        svgStrings.forEach(s => {
            const blob = new Blob([s.content], { type: 'image/svg+xml' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = s.name;
            a.click();
            URL.revokeObjectURL(url);
        });
        this.showToast(`Exported ${svgStrings.length} SVG files.`);
        try { window.EmeraldHistory.action('Exported presentation as SVG'); } catch (_) {}
    }

    
    confirmDeletePresentation(id) {
        if (this._isSharedGuest()) {
            this.showToast('Only the owner can delete this presentation.');
            return;
        }
        this._deleteTarget = { type: 'pres', id };
        document.getElementById('deleteModalTitle').textContent = 'Delete Presentation';
        document.getElementById('deleteModalMessage').textContent = 'Are you sure you want to delete this presentation? It will move to Drive Trash and be deleted forever after 30 days.';
        document.getElementById('deleteModal')?.classList.add('show');
    }

    closeDeleteModal() {
        const modal = document.getElementById('deleteModal');
        if (!modal) { this._deleteTarget = null; return; }
        modal.classList.add('closing');
        setTimeout(() => { modal.classList.remove('show'); modal.classList.remove('closing'); }, 230);
        this._deleteTarget = null;
    }

    confirmDelete() {
        if (!this._deleteTarget) { this.closeDeleteModal(); return; }
        const target = this._deleteTarget;
        
        const modal = document.getElementById('deleteModal');
        if (modal) { modal.classList.add('closing'); setTimeout(() => { modal.classList.remove('show'); modal.classList.remove('closing'); }, 230); }
        this._deleteTarget = null;
        setTimeout(() => { if (target.type === 'pres') this.deletePresentation(target.id); }, 250);
    }

    
    openBgPicker() {
        if (!this.currentSlide) return;
        this._pendingBgValue = this.currentSlide.background.value;
        const customInput = document.getElementById('bgColorCustom');
        if (customInput && !this._pendingBgValue.includes('gradient')) customInput.value = this._pendingBgValue;
        document.getElementById('bgPickerModal')?.classList.add('show');
    }

    closeBgPicker() {
        const bgModal = document.getElementById('bgPickerModal');
        if (bgModal) { bgModal.classList.add('closing'); setTimeout(() => { bgModal.classList.remove('show'); bgModal.classList.remove('closing'); }, 230); }
    }

    applyBgPicker() {
        if (!this.currentSlide || !this._pendingBgValue) { this.closeBgPicker(); return; }
        this.pushHistory();
        const isGradient = this._pendingBgValue.includes('gradient');
        this.currentSlide.background = {
            type: isGradient ? 'gradient' : 'color',
            value: this._pendingBgValue,
        };
        this.renderCanvas();
        this.updateThumbnail(this.slideIdx);
        this.scheduleSave();
        this.closeBgPicker();
    }

    
    _resetPresentationUI() {
        if (this.isPresenting) {
            try { this.endPresentation(); } catch (_) {}
        }
        this._isDrawMode = false;
        this._isDrawing = false;
        this._drawPoints = [];
        document.getElementById('drawToolbar')?.classList.remove('visible');
        document.getElementById('insertDrawBtn')?.classList.remove('active');
        const drawCanvas = document.getElementById('drawingCanvas');
        if (drawCanvas) {
            drawCanvas.style.pointerEvents = 'none';
            drawCanvas.style.display = '';
            drawCanvas.classList.remove('eraser-active');
        }
        document.getElementById('symbolToolbar')?.classList.remove('visible');
        document.getElementById('insertSymbolBtn')?.classList.remove('active');
        const pn = document.getElementById('presenterNotesPanel');
        if (pn) pn.classList.remove('visible');
        document.getElementById('viewNotesBtn')?.classList.remove('active');
        const notesToggleBtn = document.getElementById('notesToggleBtn');
        if (notesToggleBtn) {
            notesToggleBtn.classList.remove('active');
            notesToggleBtn.title = 'Show Presenter Notes';
        }
        document.getElementById('animationPane')?.classList.remove('visible');
        document.getElementById('animationPaneBtn')?.classList.remove('active');
        this._tdGalleryOpen = false;
        const stylePopup = document.getElementById('tblStylePopup');
        const styleWrap = document.getElementById('tblStyleWrap');
        if (stylePopup && styleWrap && stylePopup.parentElement !== styleWrap) {
            stylePopup.style.cssText = '';
            styleWrap.appendChild(stylePopup);
        } else if (stylePopup) {
            stylePopup.style.cssText = '';
        }
        styleWrap?.querySelector('.slide-td-more')?.setAttribute('aria-expanded', 'false');
        document.getElementById('slideTableToolbar')?.classList.remove('show');
        clearTimeout(this._tableInsertCloseTimer);
        this._tableInsertCloseTimer = null;
        ['fileModal', 'deleteModal', 'bgPickerModal', 'tableInsertModal', 'designerModal', 'customColorModal'].forEach((id) => {
            const modal = document.getElementById(id);
            if (modal) modal.classList.remove('show', 'closing');
        });
        document.querySelectorAll('.link-modal.show, .delete-modal.show').forEach((el) => {
            el.classList.remove('show', 'closing');
        });
        document.querySelectorAll('.delete-modal').forEach((el) => {
            if (el.id !== 'deleteModal') el.remove();
        });
        document.querySelectorAll('.comment-popup, .template-preview-overlay, #immersiveReaderOverlay').forEach((el) => el.remove());
        const presentOverlay = document.getElementById('presentOverlay');
        if (presentOverlay) {
            presentOverlay.style.display = 'none';
            presentOverlay.style.opacity = '';
        }
        const sidebar = document.getElementById('slidesSidebar');
        sidebar?.classList.remove('mobile-open');
        document.querySelector('.sidebar-backdrop')?.classList.remove('visible');
        this._deleteTarget = null;
        this._pendingBgValue = null;
    }

    _ecSlidesCollab() {
        try {
            return this._ecCollab
                || window.__ecSlidesCollab
                || (window.EmeraldCollab && window.EmeraldCollab.getActive && window.EmeraldCollab.getActive('slides'))
                || null;
        } catch (_) { return null; }
    }
    _ecSlidesLiveRecord() {
        let rec = null;
        try {
            if (window.EmeraldCollab && typeof window.EmeraldCollab.liveRoomFor === 'function') {
                rec = window.EmeraldCollab.liveRoomFor('slides');
            }
        } catch (_) { rec = null; }
        if (!rec) {
            const c = this._ecSlidesCollab();
            try {
                if (c && c.isShared && c.isShared() && c.getRoomInfo) {
                    const info = c.getRoomInfo();
                    if (info && info.roomId) {
                        rec = {
                            roomId: info.roomId,
                            docId: info.docId || '',
                            localDocId: info.docId || '',
                            title: (this.pres && this.pres.title) || 'Shared Presentation',
                            isOwner: !!info.isOwner,
                            at: Date.now()
                        };
                    }
                }
            } catch (_) {}
        }
        return rec;
    }
    _slidesWelcomeShowing() {
        const ws = document.getElementById('welcomeScreen');
        return !!(ws && ws.style.display === 'flex');
    }
    _ecSlidesPresIsLive(meta) {
        if (!meta || !meta.id) return false;
        const rec = this._ecSlidesLiveRecord();
        if (rec && !(rec.member || rec.isOwner === false)) {
            if (String(rec.docId || '') === String(meta.id) || String(rec.localDocId || '') === String(meta.id)) return true;
        }
        const c = this._ecSlidesCollab();
        if (c && c.isShared && c.isShared()) {
            try {
                const info = c.getRoomInfo ? c.getRoomInfo() : {};
                if (info && info.isOwner && String(info.docId || '') === String(meta.id)) return true;
            } catch (_) {}
        }
        return false;
    }
    _ecSlidesSharedGuestEntry() {
        const rec = this._ecSlidesLiveRecord();
        if (!rec || !rec.roomId) return null;
        if (!(rec.member || rec.isOwner === false)) return null;
        const roomId = String(rec.roomId);
        const resumeId = String(rec.docId || rec.localDocId || ('_collab_' + roomId));
        return {
            id: '_collab_' + roomId,
            title: String(rec.title || 'Shared Presentation').slice(0, 180),
            updatedAt: Number(rec.at) || Date.now(),
            _isCollabDoc: true,
            _collabSessionId: roomId,
            _resumeDocId: resumeId
        };
    }
    _ecSlidesCollabSignature() {
        const rec = this._ecSlidesLiveRecord();
        const liveLocalIds = [];
        for (const meta of (this.presentations || [])) {
            if (meta && this._ecSlidesPresIsLive(meta)) liveLocalIds.push(String(meta.id));
        }
        return JSON.stringify({
            rec: rec ? [rec.roomId || '', rec.docId || '', rec.localDocId || '', rec.title || '', !!rec.isOwner, !!rec.member] : null,
            liveLocalIds
        });
    }
    syncSlidesWelcomeCollabState() {
        if (!this._slidesWelcomeShowing()) return;
        const sig = this._ecSlidesCollabSignature();
        if (sig === this._welcomeCollabSignature) return;
        this.renderWelcomeCards();
    }
    async _openSharedPresEntry(entry) {
        if (!entry || !entry._isCollabDoc || this._ecSlidesSharedOpening) return;
        const c = this._ecSlidesCollab();
        if (!c) return;
        this._ecSlidesSharedOpening = true;
        try {
            if (c.isShared && c.isShared()) await this._suspendSharing();
            const target = String(entry._resumeDocId || entry.id || '');
            let ok = false;
            try { if (target && c.resumeFor) ok = await c.resumeFor(target); } catch (_) {}
            if (!ok) {
                try {
                    const susp = c.getSuspendedInfo ? c.getSuspendedInfo() : null;
                    const sameRoom = !!(susp && susp.roomId && String(susp.roomId) === String(entry._collabSessionId || ''));
                    const sameDoc = !!(susp && susp.docId && String(susp.docId) === target);
                    if (susp && c.resume && (sameRoom || sameDoc)) ok = await c.resume();
                } catch (_) {}
            }
            if (!ok) this.syncSlidesWelcomeCollabState();
        } finally { this._ecSlidesSharedOpening = false; }
    }
    showWelcomeScreen(show) {
        const ws  = document.getElementById('welcomeScreen');
        const eh  = document.getElementById('editorHeader');
        const ec  = document.getElementById('editorContent');
        const es  = document.getElementById('editorStatusbar');
        const pn  = document.getElementById('presenterNotesPanel');
        if (!ws) return;
        document.body.classList.toggle('no-active-note', !!show);

        if (show) {
            this._resetPresentationUI();
            ws.style.display = 'flex';
            if (eh) eh.style.display = 'none';
            if (ec) ec.style.display = 'none';
            if (es) es.style.display = 'none';
            
            if (pn) pn.classList.remove('visible');

            this._closePortal(false);
            document.getElementById('slideTableToolbar')?.classList.remove('show');
            if (this._tdGalleryOpen) this._toggleTableStyleGallery(false);

            this.toggleAnimationPane(false);
            this.renderWelcomeCards();
        } else {
            ws.style.display = 'none';
            if (eh) eh.style.display = 'flex';
            if (ec) {
                ec.style.display = 'flex';
                ec.style.flexDirection = 'column';
                ec.style.flex = '1';
                ec.style.overflow = 'hidden';
                ec.style.minHeight = '0';
            }
            
            
            if (es) es.style.display = 'flex';

            this._syncTableToolbar();
            try {
                this._updateRibbonTabIndicator();
                this._scheduleResponsiveLayout();
                if (window.requestAnimationFrame) requestAnimationFrame(() => { try { this._updateRibbonTabIndicator(); } catch (_) {} });
                setTimeout(() => { try { this._updateRibbonTabIndicator(); } catch (_) {} }, 120);
            } catch (_) {}
        }
    }

    renderWelcomeCards() {
        const container = document.getElementById('presentationsDisplay');
        const noContainer = document.getElementById('noPresContainer');
        if (!container) return;

        
        
        
        
        
        
        const myToken = (this._welcomeRenderToken = (this._welcomeRenderToken || 0) + 1);
        this._welcomeCollabSignature = this._ecSlidesCollabSignature();

        let guestEntry = null;
        try { guestEntry = this._ecSlidesSharedGuestEntry(); } catch (_) {}
        if (this.presentations.length === 0 && !guestEntry) {
            container.innerHTML = '';
            container.removeAttribute('aria-busy');
            // Hide the empty grid: it is a flex child with flex:1, so
            // leaving it visible pushes the empty-state illustration to
            // the bottom of the page (Docs/Sheets already hide theirs).
            container.style.display = 'none';
            if (noContainer) noContainer.style.display = 'flex';
            return;
        }

        container.style.display = '';
        if (noContainer) noContainer.style.display = 'none';

        // A collaborator's shared presentation comes from the collab
        // client's live/membership record, not the local index. Keep it
        // first; local cards fill the remaining slots.
        const snapshot = [];
        if (guestEntry) snapshot.push(guestEntry);
        const localSlots = Math.max(0, 12 - snapshot.length);
        snapshot.push(...this.presentations.slice(0, localSlots));

        
        
        Promise.all(snapshot.map(async (meta) => {
            if (meta._isCollabDoc) return { meta, presData: null };
            const presData = await this.loadPresData(meta.id);
            return { meta, presData };
        })).then(results => {
            
            
            if (myToken !== this._welcomeRenderToken) return;

            
            const frag = document.createDocumentFragment();
            for (const { meta, presData } of results) {
                const card = document.createElement('div');
                card.className = 'presentation-card';

                const thumb = document.createElement('div');
                thumb.className = 'presentation-card-thumb';
                thumb.style.background = '#f5f5f5';

                if (presData && presData.slides && presData.slides[0]) {
                    const slide = presData.slides[0];
                    const inner = document.createElement('div');
                    inner.className = 'presentation-card-thumb-inner';
                    inner.style.background = slide.background?.value || '#fff';
                    this.renderThumbContent(inner, slide);
                    thumb.appendChild(inner);
                    requestAnimationFrame(() => {
                        const w = thumb.clientWidth || 220;
                        const s = w / 960;
                        inner.style.transform = `scale(${s})`;
                        thumb.style.height = Math.round(540 * s) + 'px';
                    });
                } else if (meta._isCollabDoc) {
                    const placeholder = document.createElement('div');
                    placeholder.className = 'presentation-card-shared-preview';
                    placeholder.textContent = 'Shared presentation';
                    thumb.appendChild(placeholder);
                }

                

                const info = document.createElement('div');
                info.className = 'presentation-card-info';
                info.innerHTML = `
                    <div class="presentation-card-title"></div>
                    <div class="presentation-card-meta"></div>
                `;
                info.querySelector('.presentation-card-title').textContent = meta.title || 'Untitled';
                const metaEl = info.querySelector('.presentation-card-meta');
                if (meta._isCollabDoc || this._ecSlidesPresIsLive(meta)) {
                    const dot = document.createElement('span');
                    dot.className = 'presentation-live-dot';
                    dot.setAttribute('aria-label', 'Live collaboration');
                    dot.title = 'Live collaboration';
                    metaEl.appendChild(dot);
                }
                const metaText = meta._isCollabDoc
                    ? 'Shared presentation' + (meta.updatedAt ? ' \u00B7 ' + formatDate(meta.updatedAt) : '')
                    : `${meta.slideCount || 1} slide${(meta.slideCount || 1) !== 1 ? 's' : ''} \u00B7 ${formatDate(meta.updatedAt)}`;
                metaEl.appendChild(document.createTextNode(metaText));

                card.appendChild(thumb);
                
                card.appendChild(info);
                card.addEventListener('click', () => {
                    if (meta._isCollabDoc) this._openSharedPresEntry(meta);
                    else this.openPresentation(meta.id);
                });
                frag.appendChild(card);
            }

            
            
            
            
            container.innerHTML = '';
            container.appendChild(frag);
            container.removeAttribute('aria-busy');
        }).catch(err => {
            console.warn('renderWelcomeCards failed:', err);
            container.removeAttribute('aria-busy');
        });
    }

    startPresentation(fromSlide = 0) {
        if (!this.pres || this.pres.slides.length === 0) return;
        this.presentIdx = clamp(fromSlide, 0, this.pres.slides.length - 1);
        this.isPresenting = true;
        document.getElementById('slideTableToolbar')?.classList.remove('show');

        const overlay = document.getElementById('presentOverlay');
        if (!overlay) return;

        
        
        
        
        
        const firstSlide = this.pres.slides[this.presentIdx];
        const firstBg = firstSlide?.background;
        if (firstBg) {
            overlay.style.background = (firstBg.type === 'color' || firstBg.type === 'gradient')
                ? firstBg.value : '#ffffff';
        }

        overlay.style.display = 'block';
        requestAnimationFrame(() => { overlay.style.opacity = '1'; });

        this.renderPresentSlide();
        this.updatePresentCounter();

        
        
        
        
        
        
        
        

        
        
        document.addEventListener('keydown', this._presentKeyHandler);

        this._presentPrevClick = () => this.presentPrev();
        this._presentNextClick = () => this.presentNext();
        this._presentExitClick = () => this.endPresentation();
        document.getElementById('presentPrevBtn')?.addEventListener('click', this._presentPrevClick);
        document.getElementById('presentNextBtn')?.addEventListener('click', this._presentNextClick);
        document.getElementById('presentExitBtn')?.addEventListener('click', this._presentExitClick);

        
        
        
        
        
        this._presentSlideClick = (e) => this._handlePresentSlideClick(e);
        document.getElementById('presentSlide')?.addEventListener('click', this._presentSlideClick);

        this._presentFullscreenHandler = () => {
            
            
            if (!this.isPresenting) return;
            const fsEl = document.fullscreenElement || document.webkitFullscreenElement;

            if (!fsEl) {
                
                this.endPresentation();
                return;
            }
            if (this.isPresenting) this.renderPresentSlide();
        };
        this._presentResizeHandler = () => {
            if (this.isPresenting) this.renderPresentSlide();
        };
        document.addEventListener('fullscreenchange', this._presentFullscreenHandler);
        window.addEventListener('resize', this._presentResizeHandler);
        try { document.documentElement.requestFullscreen?.(); } catch (_) {}
    }

    
    
    
    
    
    
    
    
    
    
    
    
    
    
    _handlePresentSlideClick(e) {
        if (!this.isPresenting) return;

        const slide = document.getElementById('presentSlide');
        if (!slide) return;

        
        
        let node = e.target;
        while (node && node !== slide) {
            if (node.nodeType !== 1) { node = node.parentNode; continue; }
            const tag = node.tagName;
            if (tag === 'BUTTON' || tag === 'INPUT' ||
                tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'A' ||
                tag === 'VIDEO' || tag === 'AUDIO') {
                return; 
            }
            if (typeof node.matches === 'function' && node.matches(
                '[contenteditable="true"], [contenteditable=""], ' +
                '[role="button"], [role="link"], ' +
                '.slide-video-player, .slide-video-player *, ' +
                '.slide-audio-player, .slide-audio-player *, ' +
                '.vid-big-play, .vid-big-play *, ' +
                '.vid-controls, .vid-controls *, ' +
                '.aud-controls, .aud-controls *'
            )) {
                return; 
            }
            
            
            
            
            
            
            if (tag === 'DIV' && node.style && node.style.cursor === 'pointer') {
                return;
            }
            node = node.parentNode;
        }

        
        
        
        
        
        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;

        
        
        
        
        
        
        
        
        
        
        
        const slideData = this.pres?.slides?.[this.presentIdx];
        const onClickEnabled = slideData?.transition?.onClick !== false;
        if (!onClickEnabled) return;

        this.presentNext();
    }

    endPresentation() {
        this._collapseExpandedVideo();
        this.isPresenting = false;
        this._syncTableToolbar();
        
        
        
        
        
        this._clearPresentAutoTimer();
        const overlay = document.getElementById('presentOverlay');
        if (overlay) overlay.style.display = 'none';
        document.removeEventListener('keydown', this._presentKeyHandler);
        
        
        
        
        if (this._presentPrevClick)  document.getElementById('presentPrevBtn')?.removeEventListener('click', this._presentPrevClick);
        if (this._presentNextClick)  document.getElementById('presentNextBtn')?.removeEventListener('click', this._presentNextClick);
        if (this._presentExitClick)  document.getElementById('presentExitBtn')?.removeEventListener('click', this._presentExitClick);
        if (this._presentSlideClick) document.getElementById('presentSlide')?.removeEventListener('click', this._presentSlideClick);
        this._presentPrevClick = null;
        this._presentNextClick = null;
        this._presentExitClick = null;
        this._presentSlideClick = null;
        if (this._presentFullscreenHandler) document.removeEventListener('fullscreenchange', this._presentFullscreenHandler);
        if (this._presentResizeHandler) window.removeEventListener('resize', this._presentResizeHandler);
        this._presentFullscreenHandler = null;
        this._presentResizeHandler = null;
        try { document.exitFullscreen?.(); } catch (_) {}
    }

    _collapseExpandedVideo() {
        if (!this._expandedVideoPlayer) return;
        const p = this._expandedVideoPlayer;
        p.classList.remove('vid-expanded');
        if (p._origParent && p._origNextSibling !== undefined) {
            if (p._origNextSibling) {
                p._origParent.insertBefore(p, p._origNextSibling);
            } else {
                p._origParent.appendChild(p);
            }
        }
        delete this._expandedVideoPlayer;
    }

    _presentKeyHandler = (e) => {
        if (!this.isPresenting) return;
        
        
        
        if (e.repeat) {
            
            
            if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'ArrowDown' ||
                e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                e.preventDefault();
            }
            return;
        }
        
        
        if (e.key === 'Escape') {
            e.preventDefault();
            if (this._expandedVideoPlayer) {
                this._collapseExpandedVideo();
                return;
            }
            
            return;
        }
        
        
        if (e.key === 'F11') {
            e.preventDefault();
            if (this._expandedVideoPlayer) {
                this._collapseExpandedVideo();
                return;
            }
            this.endPresentation();
            return;
        }
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') { e.preventDefault(); this.presentNext(); }
        if (e.key === 'ArrowLeft'  || e.key === 'ArrowUp')   { e.preventDefault(); this.presentPrev(); }
    };

    presentNext() {
        if (this.presentIdx >= this.pres.slides.length - 1) return;
        
        
        
        this._clearPresentAutoTimer();
        this.presentIdx++;
        this.renderPresentSlide('right');
        this.updatePresentCounter();
    }

    presentPrev() {
        if (this.presentIdx <= 0) return;
        
        
        this._clearPresentAutoTimer();
        this.presentIdx--;
        this.renderPresentSlide('left');
        this.updatePresentCounter();
    }

    renderPresentSlide(direction = null) {
        this._collapseExpandedVideo();
        const container = document.getElementById('presentSlide');
        if (!container || !this.pres) return;

        const slide = this.pres.slides[this.presentIdx];
        if (!slide) return;

        
        const vw = window.innerWidth, vh = window.innerHeight;
        const scaleX = vw / 960, scaleY = vh / 540;
        const pScale = Math.min(scaleX, scaleY);

        
        container.style.setProperty('--present-scale', pScale);
        container.style.transform = `scale(var(--present-scale, ${pScale}))`;
        container.style.width = '960px';
        container.style.height = '540px';

        
        const bg = slide.background;
        container.style.background = bg.type !== 'image' ? bg.value : '#fff';

        
        
        
        
        
        
        
        
        
        
        
        const overlay = document.getElementById('presentOverlay');
        if (overlay) {
            if (bg.type === 'color' || bg.type === 'gradient') {
                overlay.style.background = bg.value;
            } else {
                
                
                overlay.style.background = '#ffffff';
            }
        }

        
        container.innerHTML = '';
        const sorted = [...slide.elements].sort((a, b) => (a.z || 1) - (b.z || 1));
        sorted.forEach(el => {
            const d = document.createElement('div');
            d.style.cssText = `position:absolute;left:${el.x}px;top:${el.y}px;width:${el.w}px;height:${el.h}px;transform:rotate(${el.r || 0}deg);z-index:${el.z || 1};overflow:hidden;`;
            if (el.type === 'text') {
                d.style.fontFamily = fontStack(el.fontFamily || 'DM Sans');
                d.style.fontSize = (el.fontSize || 24) + 'px';
                d.style.color = el.color || '#1a1a1a';
                d.style.fontWeight = el.bold ? '700' : '400';
                d.style.fontStyle = el.italic ? 'italic' : 'normal';
                d.style.textDecoration = el.underline ? 'underline' : 'none';
                d.style.textAlign = el.textAlign || 'left';
                d.style.lineHeight = '1.3';
                d.style.backgroundColor = el.highlight || 'transparent';
                d.style.padding = '8px 10px';
                d.style.wordBreak = 'break-word';
                d.style.whiteSpace = 'pre-wrap';
                d.innerHTML = sanitizeUserHtml(el.html) || '';

                if (el.link) {
                    d.style.color = '#2563eb';
                    d.style.textDecoration = 'underline';
                    d.style.cursor = 'pointer';
                }
            } else if (el.type === 'table') {
                d.appendChild(this._buildTableDOM(el));
            } else if (el.type === 'shape') {
                if (el.shape === 'icon') {
                    d.innerHTML = sanitizeUserHtml(el.svg) || '';
                } else {
                    if (el.shape === 'rounded' || el.shape === 'roundRect') {
                        const r = Math.max(0, Math.round((el.cornerRadius || 16.667) / 100 * Math.min(el.w || 0, el.h || 0)));
                        d.style.borderRadius = r + 'px';
                        d.style.overflow = 'hidden';
                        d.innerHTML = shapeSVG('rect', el.fill, 'none', 0);
                        if (el.stroke && el.stroke !== 'none') {
                            d.style.border = `${Math.max(1, el.strokeWidth || 2)}px solid ${el.stroke}`;
                            d.style.boxSizing = 'border-box';
                        }
                    } else {
                        d.innerHTML = shapeSVG(el.shape, el.fill, el.stroke, el.strokeWidth, el.cornerRadius, el.svgPath);
                    }
                }
            } else if (el.type === 'image') {
                const crop = el.crop || { l: 0, t: 0, r: 0, b: 0 };
                const visibleW = 1 - crop.l - crop.r;
                const visibleH = 1 - crop.t - crop.b;
                const img = document.createElement('img');
                img.src = safeMediaUrl(el.src, 'image');
                if (visibleW <= 0 || visibleH <= 0) {
                    img.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;';
                } else if (crop.l > 0 || crop.t > 0 || crop.r > 0 || crop.b > 0) {
                    const scaleW = 1 / visibleW;
                    const scaleH = 1 / visibleH;
                    img.style.cssText = `position:absolute;top:0;left:0;width:${scaleW * 100}%;height:${scaleH * 100}%;transform:translate(${-crop.l * scaleW * 100}%, ${-crop.t * scaleH * 100}%);object-fit:fill;display:block;`;
                } else {
                    img.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;';
                }
                d.appendChild(img);
            } else if (el.type === 'video') {
                
                d.style.overflow = 'hidden';
                const player = document.createElement('div');
                player.className = 'slide-video-player paused';
                player.style.cssText = 'position:absolute;inset:0;';
                const vid = document.createElement('video');
                vid.src = safeMediaUrl(el.src, 'video');
                vid.preload = 'metadata';
                vid.setAttribute('poster', safeMediaUrl(el.poster, 'image') || '');
                vid.setAttribute('playsinline', '');
                const bigPlay = document.createElement('div');
                bigPlay.className = 'vid-big-play';
                bigPlay.innerHTML = '<svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
                const controls = document.createElement('div');
                controls.className = 'vid-controls';
                const progWrap = document.createElement('div');
                progWrap.className = 'vid-progress-wrap';
                const bufferBar = document.createElement('div');
                bufferBar.className = 'vid-buffer-bar';
                const progBar = document.createElement('div');
                progBar.className = 'vid-progress-bar';
                progWrap.appendChild(bufferBar);
                progWrap.appendChild(progBar);
                const btns = document.createElement('div');
                btns.className = 'vid-btns';
                const playBtn = document.createElement('button');
                playBtn.className = 'vid-btn';
                playBtn.innerHTML = '<svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
                const timeEl = document.createElement('span');
                timeEl.className = 'vid-time';
                timeEl.textContent = '0:00 / 0:00';
                const spacer = document.createElement('div');
                spacer.className = 'vid-spacer';
                const volWrap = document.createElement('div');
                volWrap.className = 'vid-vol-wrap';
                const volBtn = document.createElement('button');
                volBtn.className = 'vid-btn';
                volBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
                const volSlider = document.createElement('input');
                volSlider.type = 'range';
                volSlider.className = 'vid-vol-slider';
                volSlider.min = '0'; volSlider.max = '1'; volSlider.step = '0.05'; volSlider.value = '1';
                volWrap.appendChild(volBtn);
                volWrap.appendChild(volSlider);
                const fsBtn = document.createElement('button');
                fsBtn.className = 'vid-btn';
                fsBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';
                btns.appendChild(playBtn);
                btns.appendChild(timeEl);
                btns.appendChild(spacer);
                btns.appendChild(volWrap);
                btns.appendChild(fsBtn);
                controls.appendChild(progWrap);
                controls.appendChild(btns);
                player.appendChild(vid);
                player.appendChild(bigPlay);
                player.appendChild(controls);
                d.appendChild(player);
                this._wireVideoPlayer(player, vid, { bigPlay, playBtn, timeEl, progWrap, progBar, bufferBar, volBtn, volSlider, fsBtn });
            } else if (el.type === 'audio') {
                
                d.style.overflow = 'hidden';
                const player = document.createElement('div');
                player.className = 'slide-audio-player';
                player.style.cssText = 'position:absolute;inset:0;';
                const art = document.createElement('div');
                art.className = 'aud-art';
                const wave = document.createElement('div');
                wave.className = 'aud-wave';
                for (let i = 0; i < 5; i++) wave.appendChild(document.createElement('span'));
                art.appendChild(wave);
                const audCtrl = document.createElement('div');
                audCtrl.className = 'aud-controls';
                const progWrap = document.createElement('div');
                progWrap.className = 'aud-progress-wrap';
                const progBar = document.createElement('div');
                progBar.className = 'aud-progress-bar';
                progWrap.appendChild(progBar);
                const btns = document.createElement('div');
                btns.className = 'aud-btns';
                const playBtn = document.createElement('button');
                playBtn.className = 'aud-play-btn';
                playBtn.innerHTML = '<svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
                const timeEl = document.createElement('span');
                timeEl.className = 'aud-time';
                timeEl.textContent = '0:00';
                const spacer = document.createElement('div');
                spacer.className = 'aud-spacer';
                const volWrap = document.createElement('div');
                volWrap.className = 'aud-vol-wrap';
                const volBtn = document.createElement('button');
                volBtn.className = 'aud-btn';
                volBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
                const volSlider = document.createElement('input');
                volSlider.type = 'range';
                volSlider.className = 'aud-vol-slider';
                volSlider.min = '0'; volSlider.max = '1'; volSlider.step = '0.05'; volSlider.value = '1';
                volWrap.appendChild(volBtn);
                volWrap.appendChild(volSlider);
                btns.appendChild(playBtn);
                btns.appendChild(timeEl);
                btns.appendChild(spacer);
                btns.appendChild(volWrap);
                audCtrl.appendChild(progWrap);
                audCtrl.appendChild(btns);
                const aud = document.createElement('audio');
                aud.src = safeMediaUrl(el.src, 'audio');
                aud.preload = 'metadata';
                player.appendChild(art);
                player.appendChild(audCtrl);
                player.appendChild(aud);
                d.appendChild(player);
                this._wireAudioPlayer(player, aud, { playBtn, timeEl, progWrap, progBar, volBtn, volSlider });
            }
            
            if (el.link) {
                d.style.cursor = 'pointer';
                d.addEventListener('click', (e) => {
                    e.preventDefault();
                    safeOpenUrl(el.link);
                });
            }
            container.appendChild(d);
        });

        

        
        
        
        
        if (slide.drawingData) {
            const drawImg = document.createElement('img');
            drawImg.src = safeMediaUrl(slide.drawingData, 'image');
            drawImg.style.cssText = 'position:absolute;left:0;top:0;width:960px;height:540px;pointer-events:none;z-index:9998;display:block;';
            drawImg.alt = '';
            container.appendChild(drawImg);
        }

        
        
        
        
        
        
        
        
        
        
        
        
        
        const trType = slide.transition?.type || null;
        const trDur = slide.transition?.duration || 0.7;
        container.style.setProperty('--tr-duration', trDur + 's');

        if (trType && trType !== 'none') {
            if (trType === 'morph') {
                
                
                
                let prevIdx;
                if (direction === 'left')  prevIdx = this.presentIdx + 1;
                else if (direction === 'right') prevIdx = this.presentIdx - 1;
                else prevIdx = this.presentIdx - 1;
                const prevSlide = this.pres.slides[prevIdx];
                this._applyMorphTransition(container, slide, prevSlide, trDur);
            } else {
                
                
                
                
                this._runTransitionClass(container, `tr-${trType}-in`, trDur);
            }
        } else if (direction) {
            this._runTransitionClass(container, direction === 'right' ? 'slide-in-right' : 'slide-in-left', 0.45);
        } else {
            this._runTransitionClass(container, 'fade-in', 0.45);
        }

        
        
        
        
        
        
        
        
        
        
        
        
        
        
        
        
        
        
        this._schedulePresentAutoTimer();
    }

    
    
    
    _schedulePresentAutoTimer() {
        this._clearPresentAutoTimer();
        if (!this.isPresenting || !this.pres) return;
        const slide = this.pres.slides[this.presentIdx];
        if (!slide?.transition?.autoAfter) return;
        if (this.presentIdx >= this.pres.slides.length - 1) return;
        const sec = Number.isFinite(slide.transition.afterSec) ? slide.transition.afterSec : 5;
        
        const clamped = Math.min(600, Math.max(1, sec));
        
        
        
        
        
        
        const trDur = Number.isFinite(slide.transition?.duration) ? slide.transition.duration : 0.7;
        const delayMs = Math.ceil((clamped + trDur) * 1000);
        this._presentAutoTimer = setTimeout(() => {
            this._presentAutoTimer = null;
            
            
            if (!this.isPresenting) return;
            this.presentNext();
        }, delayMs);
    }

    
    
    
    _clearPresentAutoTimer() {
        if (this._presentAutoTimer) {
            clearTimeout(this._presentAutoTimer);
            this._presentAutoTimer = null;
        }
    }

    updatePresentCounter() {
        const el = document.getElementById('presentCounter');
        if (el && this.pres) el.textContent = `${this.presentIdx + 1} / ${this.pres.slides.length}`;
    }

    
    async exportPPTX(returnBlob) {
        if (!this.pres) return;
        if (typeof PptxGenJS === 'undefined') {
            this.showToast('⚠ PptxGenJS library not loaded. Check your internet connection.', 5000); return;
        }
        this.showToast('Generating PPTX…', 10000);
        try {
            const pptx = new PptxGenJS();
            pptx.layout = 'LAYOUT_16x9';

            for (const slide of this.pres.slides) {
                const s = pptx.addSlide();

                
                const bg = slide.background;
                if (bg.type === 'color') {
                    s.background = { color: bg.value.replace('#', '') };
                } else {
                    s.background = { color: 'FFFFFF' };
                }

                const sorted = [...slide.elements].sort((a, b) => (a.z || 1) - (b.z || 1));
                for (const el of sorted) {
                    const x = el.x / 960 * 10;
                    const y = el.y / 540 * 5.625;
                    const w = el.w / 960 * 10;
                    const h = el.h / 540 * 5.625;
                    const rot = el.r || 0;

                    if (el.type === 'text') {
                        const txt = htmlToText(el.html || '') || ' ';
                        s.addText(txt, {
                            x, y, w, h,
                            rotate: rot,
                            fontSize: Math.round((el.fontSize || 24) * 0.75),
                            fontFace: el.fontFamily || 'Arial',
                            color: (el.color || '#000000').replace('#', ''),
                            align: el.textAlign || 'left',
                            bold: el.bold || false,
                            italic: el.italic || false,
                            underline: el.underline ? { style: 'sng' } : false,
                            wrap: true,
                        });
                    } else if (el.type === 'shape') {
                        const shapeMap = {
                            
                            rect: pptx.ShapeType.rect,
                            rounded: pptx.ShapeType.roundRect,
                            
                            ellipse: pptx.ShapeType.ellipse,
                            triangle: pptx.ShapeType.triangle,
                            rightTriangle: pptx.ShapeType.rightTriangle,
                            diamond: pptx.ShapeType.diamond,
                            pentagon: pptx.ShapeType.pentagon,
                            hexagon: pptx.ShapeType.hexagon,
                            octagon: pptx.ShapeType.octagon,
                            parallelogram: pptx.ShapeType.parallelogram,
                            trapezoid: pptx.ShapeType.trapezoid,
                            cross: pptx.ShapeType.cross,
                            donut: pptx.ShapeType.donut,
                            teardrop: pptx.ShapeType.teardrop,
                            heart: pptx.ShapeType.heart,
                            lightning: pptx.ShapeType.lightningBolt,
                            sun: pptx.ShapeType.sun,
                            moon: pptx.ShapeType.moon,
                            cloud: pptx.ShapeType.cloud,
                            noSymbol: pptx.ShapeType.noSymbol,
                            smile: pptx.ShapeType.smile,
                            cube: pptx.ShapeType.cube,
                            can: pptx.ShapeType.can,
                            wave: pptx.ShapeType.wave,
                            blockArc: pptx.ShapeType.blockArc,
                            pie: pptx.ShapeType.pie,
                            scroll: pptx.ShapeType.scroll,
                            plaque: pptx.ShapeType.plaque,
                            chamfer: pptx.ShapeType.chamfer,
                            foldCorner: pptx.ShapeType.foldCorner,
                            
                            star: pptx.ShapeType.star5,
                            star4: pptx.ShapeType.star4,
                            star6: pptx.ShapeType.star6,
                            star8: pptx.ShapeType.star8,
                            star10: pptx.ShapeType.star10,
                            star12: pptx.ShapeType.star12,
                            star16: pptx.ShapeType.star16,
                            star24: pptx.ShapeType.star24,
                            star32: pptx.ShapeType.star32,
                            seal1: pptx.ShapeType.seal1,
                            seal2: pptx.ShapeType.seal2,
                            
                            arrow: pptx.ShapeType.rightArrow,
                            arrowLeft: pptx.ShapeType.leftArrow,
                            arrowUp: pptx.ShapeType.upArrow,
                            arrowDown: pptx.ShapeType.downArrow,
                            arrowLR: pptx.ShapeType.leftRightArrow,
                            arrowUD: pptx.ShapeType.upDownArrow,
                            arrowQuad: pptx.ShapeType.quadArrow,
                            arrowNotched: pptx.ShapeType.notchedRightArrow,
                            arrowChevron: pptx.ShapeType.chevron,
                            arrowBent: pptx.ShapeType.bentArrow,
                            arrowUturn: pptx.ShapeType.uturnArrow,
                            arrowStriped: pptx.ShapeType.stripedRightArrow,
                            arrowPentagon: pptx.ShapeType.pentagonArrow,
                            arrowCalloutR: pptx.ShapeType.rightArrowCallout,
                            arrowCalloutL: pptx.ShapeType.leftArrowCallout,
                            arrowCalloutU: pptx.ShapeType.upArrowCallout,
                            arrowCalloutD: pptx.ShapeType.downArrowCallout,
                            arrowCircular: pptx.ShapeType.circularArrow,
                            
                            calloutRect: pptx.ShapeType.rectCallout,
                            calloutRound: pptx.ShapeType.roundRectCallout,
                            calloutEllipse: pptx.ShapeType.ellipseCallout,
                            calloutCloud: pptx.ShapeType.cloudCallout,
                            
                            fcProcess: pptx.ShapeType.flowchartProcess,
                            fcDecision: pptx.ShapeType.flowchartDecision,
                            fcData: pptx.ShapeType.flowchartData,
                            fcDocument: pptx.ShapeType.flowchartDocument,
                            fcTerminator: pptx.ShapeType.flowchartTerminator,
                            fcPreparation: pptx.ShapeType.flowchartPreparation,
                            fcConnector: pptx.ShapeType.flowchartConnector,
                            fcDelay: pptx.ShapeType.flowchartDelay,
                            fcDisplay: pptx.ShapeType.flowchartDisplay,
                            fcManualOp: pptx.ShapeType.flowchartManualOperation,
                            
                            line: pptx.ShapeType.line,
                            lineArrow: pptx.ShapeType.lineWithArrow,
                            lineDouble: pptx.ShapeType.lineWithDoubleArrow,
                            lineElbow: pptx.ShapeType.elbowConnector,
                            lineCurve: pptx.ShapeType.curvedConnector,
                            
                            bracketL: pptx.ShapeType.leftBracket,
                            bracketR: pptx.ShapeType.rightBracket,
                            braceL: pptx.ShapeType.leftBrace,
                            braceR: pptx.ShapeType.rightBrace,
                            frameRect: pptx.ShapeType.frame,
                        };
                        const pptxShape = shapeMap[el.shape] || pptx.ShapeType.rect;
                        const fillColor = (el.fill && el.fill !== 'none') ? el.fill.replace('#', '') : null;
                        const strokeColor = (el.stroke && el.stroke !== 'none') ? el.stroke.replace('#', '') : null;
                        try {
                            s.addShape(pptxShape, {
                                x, y, w, h, rotate: rot,
                                fill: fillColor ? { color: fillColor } : { type: 'none' },
                                line: strokeColor ? { color: strokeColor, width: el.strokeWidth || 2 } : { type: 'none' },
                            });
                        } catch (_) {
                            s.addShape(pptx.ShapeType.rect, {
                                x, y, w, h,
                                fill: fillColor ? { color: fillColor } : { type: 'none' },
                            });
                        }
                    } else if (el.type === 'table') {
                        const preset = slideTablePreset(el.style);
                        const tableRows = (el.rows || []).map((row, ri) => (row || []).map((cell, ci) => {
                            const isHeader = !!el.headerRow && ri === 0;
                            let fill = cell.fill || '';
                            if (!fill && isHeader) fill = preset.headerFill || '';
                            if (!fill && el.bandedRows && preset.bandFill) {
                                const bodyIdx = ri - (el.headerRow ? 1 : 0);
                                if (bodyIdx >= 0 && bodyIdx % 2 === 1) fill = preset.bandFill;
                            }
                            const opts = {
                                bold: isHeader,
                                align: cell.align || (isHeader ? 'center' : 'left'),
                                valign: cell.valign || 'middle',
                            };
                            if (fill) opts.fill = { color: fill.replace('#', '') };
                            const ink = cell.color || (isHeader && preset.headerInk ? preset.headerInk : (el.color || '#1f2937'));
                            if (ink) opts.color = ink.replace('#', '');
                            return { text: htmlToText(cell.html || '') || ' ', options: opts };
                        }));
                        try {
                            s.addTable(tableRows, {
                                x, y, w, h,
                                ...((Array.isArray(el.colWidths) && el.colWidths.length && tableRows[0] && el.colWidths.length === tableRows[0].length)
                                    ? { colW: el.colWidths.map((f) => Math.max(0.05, Number(f) * w)) }
                                    : {}),
                                fontFace: el.fontFamily || 'Arial',
                                fontSize: Math.max(6, Math.round((Number(el.fontSize) || 16) * 0.75)),
                                border: el.borders === 'none'
                                    ? { type: 'none' }
                                    : { type: 'solid', color: (el.borderColor || preset.border || '#d0d5dd').replace('#', ''), pt: Math.max(1, Number(el.borderWidth) || 1) },
                                autoPage: false,
                            });
                        } catch (e) {
                            console.warn('PPTX table export failed:', e);
                        }
                    } else if (el.type === 'image') {
                        s.addImage({ data: el.src, x, y, w, h, rotate: rot });
                    }
                }
            }

            if (returnBlob) return await pptx.write({ outputType: 'blob' });
            await pptx.writeFile({ fileName: `${this.pres.title || 'presentation'}.pptx` });
            this.showToast('✓ PPTX exported!');
            try { window.EmeraldHistory.action('Exported presentation as PPTX'); } catch (_) {}
        } catch (err) {
            console.error('PPTX export error:', err);
            this.showToast('Export failed: ' + err.message, 5000);
        }
    }

    
    async exportPDF() {
        if (!this.pres) return;

        const hasJsPDF = typeof window.jspdf !== 'undefined' || typeof window.jsPDF !== 'undefined';
        const hasH2C   = typeof html2canvas !== 'undefined';

        if (!hasJsPDF || !hasH2C) {
            this.showToast('⚠ PDF libraries not loaded. Check your internet connection.', 5000); return;
        }

        this.showToast('Generating PDF… (this may take a moment)', 15000);
        try {
            const jsPDF = window.jspdf?.jsPDF || window.jsPDF;
            const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [297, 167.25] });

            const origIdx = this.slideIdx;

            for (let i = 0; i < this.pres.slides.length; i++) {
                if (i > 0) pdf.addPage();
                this.slideIdx = i;
                this.renderCanvas();
                await new Promise(r => setTimeout(r, 120));

                const canvas = document.getElementById('slideCanvas');
                const imgData = await html2canvas(canvas, {
                    scale: 2,
                    useCORS: true,
                    backgroundColor: this.pres.slides[i].background?.value || '#ffffff',
                    logging: false,
                });
                const dataUrl = imgData.toDataURL('image/jpeg', 0.92);
                pdf.addImage(dataUrl, 'JPEG', 0, 0, 297, 167.25);
            }

            this.slideIdx = origIdx;
            this.renderCanvas();
            pdf.save(`${this.pres.title || 'presentation'}.pdf`);
            this.showToast('✓ PDF exported!');
            try { window.EmeraldHistory.action('Exported presentation as PDF'); } catch (_) {}
        } catch (err) {
            console.error('PDF export error:', err);
            this.showToast('PDF export failed: ' + err.message, 5000);
        }
    }


    
    
    
    
    async importPPTX(file) {
        this.showToast('Importing PPTX…', 10000);
        try {
            const zip = openZipBuffer(await file.arrayBuffer());
            if (!zip.files || Object.keys(zip.files).length === 0) throw new Error('Invalid or empty PPTX');
            const pres = makePresentation(file.name.replace(/\.(pptx|ppt)$/i, ''));
            pres.slides = [];

            let srcW = 914400 * 10, srcH = 914400 * 5.625;
            let slidePaths = [];
            try {
                const presXmlStr = await zip.file('ppt/presentation.xml').async('string');
                const presDoc = new DOMParser().parseFromString(presXmlStr, 'application/xml');
                const sldSz = presDoc.getElementsByTagNameNS('*', 'sldSz')[0];
                if (sldSz) {
                    const cx = parseInt(sldSz.getAttribute('cx') || '0', 10);
                    const cy = parseInt(sldSz.getAttribute('cy') || '0', 10);
                    if (cx > 0 && cy > 0) { srcW = cx; srcH = cy; }
                }
                const relsStr = await zip.file('ppt/_rels/presentation.xml.rels').async('string');
                const relsDoc = new DOMParser().parseFromString(relsStr, 'application/xml');
                const sldIds = presDoc.getElementsByTagNameNS('*', 'sldId');
                for (let i = 0; i < sldIds.length; i++) {
                    const rid = sldIds[i].getAttribute('r:id') || sldIds[i].getAttribute('id');
                    let target = null;
                    const rels = relsDoc.getElementsByTagName('Relationship');
                    for (let j = 0; j < rels.length; j++) {
                        if (rels[j].getAttribute('Id') === rid) { target = rels[j].getAttribute('Target'); break; }
                    }
                    if (!target) continue;
                    let p = target;
                    if (p.startsWith('/')) p = p.slice(1);
                    else if (p.startsWith('slides/')) p = 'ppt/' + p;
                    else if (!p.startsWith('ppt/')) p = 'ppt/' + p;
                    const parts = p.split('/');
                    const resolved = [];
                    for (const part of parts) { if (part === '..') resolved.pop(); else if (part !== '.' && part !== '') resolved.push(part); }
                    slidePaths.push(resolved.join('/'));
                }
            } catch (e) {}
            if (slidePaths.length === 0) {
                slidePaths = Object.keys(zip.files)
                    .filter(n => /ppt\/slides\/slide\d+\.xml$/.test(n))
                    .sort((a, b) => parseInt(a.match(/\d+/)[0], 10) - parseInt(b.match(/\d+/)[0], 10));
            }

            let themeColors = {};
            let themeFonts = { major: 'Calibri', minor: 'Calibri' };
            let themeFills = [];
            let themeLines = [];
            let themeEffects = [];
            try {
                const themeStr = await zip.file('ppt/theme/theme1.xml').async('string');
                const themeDoc = new DOMParser().parseFromString(themeStr, 'application/xml');
                const clrScheme = themeDoc.getElementsByTagNameNS('*', 'clrScheme')[0];
                if (clrScheme) {
                    for (const node of Array.from(clrScheme.children)) {
                        const name = node.localName;
                        const srgb = node.getElementsByTagNameNS('*', 'srgbClr')[0];
                        const sys = node.getElementsByTagNameNS('*', 'sysClr')[0];
                        let hex = srgb ? srgb.getAttribute('val') : (sys ? sys.getAttribute('lastClr') : null);
                        if (hex) themeColors[name] = '#' + hex;
                    }
                }
                const fontScheme = themeDoc.getElementsByTagNameNS('*', 'fontScheme')[0];
                if (fontScheme) {
                    const major = fontScheme.getElementsByTagNameNS('*', 'majorFont')[0];
                    const minor = fontScheme.getElementsByTagNameNS('*', 'minorFont')[0];
                    const majorLatin = major ? major.getElementsByTagNameNS('*', 'latin')[0] : null;
                    const minorLatin = minor ? minor.getElementsByTagNameNS('*', 'latin')[0] : null;
                    if (majorLatin && majorLatin.getAttribute('typeface')) themeFonts.major = majorLatin.getAttribute('typeface');
                    if (minorLatin && minorLatin.getAttribute('typeface')) themeFonts.minor = minorLatin.getAttribute('typeface');
                }
                const fmtScheme = themeDoc.getElementsByTagNameNS('*', 'fmtScheme')[0];
                if (fmtScheme) {
                    const fillLst = fmtScheme.getElementsByTagNameNS('*', 'fillStyleLst')[0];
                    const lnLst = fmtScheme.getElementsByTagNameNS('*', 'lnStyleLst')[0];
                    const effLst = fmtScheme.getElementsByTagNameNS('*', 'effectStyleLst')[0];
                    if (fillLst) themeFills = Array.from(fillLst.children);
                    if (lnLst) themeLines = Array.from(lnLst.children);
                    if (effLst) themeEffects = Array.from(effLst.children);
                }
            } catch (e) {}

            function resolveFontName(tf) {
                if (!tf) return null;
                if (tf === '+mj-lt' || tf === '+mj-ea' || tf === '+mj-cs') return themeFonts.major;
                if (tf === '+mn-lt' || tf === '+mn-ea' || tf === '+mn-cs') return themeFonts.minor;
                return tf;
            }

            const PRST_COLORS = {
                black: '000000', white: 'FFFFFF', red: 'FF0000', green: '00B050', blue: '0070C0',
                yellow: 'FFFF00', orange: 'FFA500', purple: '800080', gray: '808080', grey: '808080',
                silver: 'C0C0C0', maroon: '800000', navy: '000080', teal: '008080', lime: '00FF00',
                aqua: '00FFFF', fuchsia: 'FF00FF', olive: '808000',
            };

            function applyColorTransforms(hex, node) {
                if (!hex || !node || !node.children) return hex;
                let r = parseInt(hex.slice(1, 3), 16);
                let g = parseInt(hex.slice(3, 5), 16);
                let b = parseInt(hex.slice(5, 7), 16);
                for (const mod of Array.from(node.children)) {
                    const val = parseInt(mod.getAttribute('val') || '0', 10);
                    if (!isFinite(val)) continue;
                    if (mod.localName === 'tint') {
                        const f = val / 100000;
                        r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f;
                    } else if (mod.localName === 'shade') {
                        const f = 1 - (val / 100000);
                        r *= f; g *= f; b *= f;
                    } else if (mod.localName === 'lumMod') {
                        const f = val / 100000;
                        r *= f; g *= f; b *= f;
                    } else if (mod.localName === 'lumOff') {
                        const f = val / 100000;
                        r += 255 * f; g += 255 * f; b += 255 * f;
                    }
                }
                const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
                const alphaNode = Array.from(node.children).find((m) => m.localName === 'alpha');
                if (alphaNode) {
                    const a = parseInt(alphaNode.getAttribute('val') || '100000', 10) / 100000;
                    if (a < 1) return `rgba(${clamp(r)},${clamp(g)},${clamp(b)},${Math.round(a * 100) / 100})`;
                }
                return '#' + [r, g, b].map(v => clamp(v).toString(16).padStart(2, '0')).join('');
            }

            function resolveColor(el, refColorEl) {
                if (!el) return null;
                const srgb = el.getElementsByTagNameNS('*', 'srgbClr')[0];
                if (srgb) {
                    const v = srgb.getAttribute('val');
                    return v ? applyColorTransforms('#' + v, srgb) : null;
                }
                const scheme = el.getElementsByTagNameNS('*', 'schemeClr')[0];
                if (scheme) {
                    const val = scheme.getAttribute('val') || '';
                    const map = { bg1:'lt1', bg2:'lt2', tx1:'dk1', tx2:'dk2', accent1:'accent1', accent2:'accent2', accent3:'accent3', accent4:'accent4', accent5:'accent5', accent6:'accent6' };
                    let base = null;
                    if (val === 'phClr') {
                        base = refColorEl ? resolveColor(refColorEl) : themeColors.dk1;
                    } else {
                        const key = map[val] || val;
                        base = themeColors[key] || null;
                    }
                    return base ? applyColorTransforms(base, scheme) : null;
                }
                const sys = el.getElementsByTagNameNS('*', 'sysClr')[0];
                if (sys) {
                    const lc = sys.getAttribute('lastClr');
                    return lc ? applyColorTransforms('#' + lc, sys) : null;
                }
                const prst = el.getElementsByTagNameNS('*', 'prstClr')[0];
                if (prst) {
                    const v = PRST_COLORS[(prst.getAttribute('val') || '').toLowerCase()];
                    return v ? applyColorTransforms('#' + v, prst) : null;
                }
                return null;
            }

            function resolveFillNode(fillNode, refColorEl) {
                if (!fillNode) return null;
                if (fillNode.localName === 'solidFill') return resolveColor(fillNode, refColorEl);
                if (fillNode.localName === 'gradFill') {
                    const stops = fillNode.getElementsByTagNameNS('*', 'gs');
                    for (const stop of Array.from(stops)) {
                        const c = resolveColor(stop, refColorEl);
                        if (c) return c;
                    }
                    return null;
                }
                if (fillNode.localName === 'pattFill') {
                    return resolveColor(fillNode.getElementsByTagNameNS('*', 'fgClr')[0] || fillNode, refColorEl);
                }
                return null;
            }

            function resolveThemeFill(styleEl) {
                if (!styleEl) return null;
                const fillRef = styleEl.getElementsByTagNameNS('*', 'fillRef')[0];
                if (!fillRef) return null;
                const idx = parseInt(fillRef.getAttribute('idx') || '0', 10);
                if (!(idx > 0) || !themeFills[idx - 1]) return null;
                return resolveFillNode(themeFills[idx - 1], fillRef);
            }

            function resolveThemeLine(styleEl) {
                if (!styleEl) return null;
                const lnRef = styleEl.getElementsByTagNameNS('*', 'lnRef')[0];
                if (!lnRef) return null;
                const idx = parseInt(lnRef.getAttribute('idx') || '0', 10);
                const proto = idx > 0 ? themeLines[idx - 1] : null;
                if (!proto) return null;
                const width = parseInt(proto.getAttribute('w') || '0', 10) / 914400 * 96 * scale;
                if (proto.getElementsByTagNameNS('*', 'noFill').length) return { color: null, width: 0 };
                const fillNode = Array.from(proto.children).find(c => c.localName === 'solidFill' || c.localName === 'gradFill');
                const color = resolveFillNode(fillNode, lnRef);
                return color ? { color, width } : null;
            }

            function resolveThemeEffect(styleEl) {
                if (!styleEl) return null;
                const effectRef = styleEl.getElementsByTagNameNS('*', 'effectRef')[0];
                if (!effectRef) return null;
                const idx = parseInt(effectRef.getAttribute('idx') || '0', 10);
                const proto = idx > 0 ? themeEffects[idx - 1] : null;
                if (!proto) return null;
                return proto.getElementsByTagNameNS('*', 'outerShdw')[0] || null;
            }
            function imageMimeType(path) {
                const ext = (path.split('.').pop() || '').toLowerCase();
                if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
                if (ext === 'gif') return 'image/gif';
                if (ext === 'svg') return 'image/svg+xml';
                if (ext === 'webp') return 'image/webp';
                if (ext === 'bmp') return 'image/bmp';
                return 'image/png';
            }

            const SLIDE_W = 960, SLIDE_H = 540;
            const srcPxW = srcW / 914400 * 96;
            const srcPxH = srcH / 914400 * 96;
            const scale = Math.min(SLIDE_W / srcPxW, SLIDE_H / srcPxH);
            const offX = (SLIDE_W - srcPxW * scale) / 2;
            const offY = (SLIDE_H - srcPxH * scale) / 2;
            function emuToX(emu) { return Math.round(emu / 914400 * 96 * scale + offX); }
            function emuToY(emu) { return Math.round(emu / 914400 * 96 * scale + offY); }
            function emuToW(emu) { return Math.max(1, Math.round(emu / 914400 * 96 * scale)); }
            function emuToH(emu) { return Math.max(1, Math.round(emu / 914400 * 96 * scale)); }

            const SHAPE_MAP = {
                rect:'rect', roundRect:'rounded', ellipse:'ellipse', oval:'ellipse', triangle:'triangle',
                rtTriangle:'rightTriangle', rightTriangle:'rightTriangle', diamond:'diamond', pentagon:'pentagon',
                hexagon:'hexagon', heptagon:'heptagon', octagon:'octagon', decagon:'decagon', dodecagon:'dodecagon',
                parallelogram:'parallelogram', trapezoid:'trapezoid', chevron:'arrowChevron', plus:'plus', cross:'cross',
                heart:'heart', cloud:'cloud', moon:'moon', sun:'sun', donut:'donut', noSmoking:'noSymbol',
                star4:'star4', star5:'star', star6:'star6', star8:'star8', star10:'star10', star12:'star12',
                star16:'star16', star24:'star24', star32:'star32', lightningBolt:'lightning', teardrop:'teardrop',
                arrow:'arrow', rightArrow:'arrow', leftArrow:'arrowLeft', upArrow:'arrowUp', downArrow:'arrowDown',
                leftRightArrow:'arrowLR', upDownArrow:'arrowUD', bentArrow:'arrowBent', uturnArrow:'arrowUturn',
                circularArrow:'arrowCircular', notchedRightArrow:'arrowNotched', stripedRightArrow:'arrowStriped',
                homePlate:'pentagonArrow', chevron:'chevron', plaque:'plaque', can:'can', cube:'cube',
                bevel:'rect', foldedCorner:'foldCorner', smileyFace:'smile', heart:'heart',
                arc:'arc', blockArc:'blockArc', pie:'pie', chord:'chord'
            };

            const xmlDocCache = new Map();
            async function loadXmlCached(path) {
                if (!path) return null;
                if (xmlDocCache.has(path)) return xmlDocCache.get(path);
                let doc = null;
                try {
                    const entry = zip.file(path);
                    if (entry) doc = new DOMParser().parseFromString(await entry.async('string'), 'application/xml');
                } catch (e) {}
                xmlDocCache.set(path, doc);
                return doc;
            }

            function resolveTargetPath(target, baseDir) {
                if (!target) return null;
                let p = target;
                if (p.startsWith('/')) p = p.slice(1);
                else if (p.startsWith('slides/') || p.startsWith('slideLayouts/') || p.startsWith('slideMasters/') || p.startsWith('media/')) {
                    if (!p.startsWith('ppt/')) p = 'ppt/' + p;
                } else if (!p.startsWith('ppt/')) {
                    p = baseDir + '/' + p;
                }
                const parts = p.split('/');
                const resolved = [];
                for (const part of parts) { if (part === '..') resolved.pop(); else if (part !== '.' && part !== '') resolved.push(part); }
                return resolved.join('/');
            }

            function findRelByType(relsDoc, suffix) {
                if (!relsDoc) return null;
                const rels = relsDoc.getElementsByTagName('Relationship');
                for (let j = 0; j < rels.length; j++) {
                    if ((rels[j].getAttribute('Type') || '').endsWith(suffix)) return rels[j];
                }
                return null;
            }

            function parseCustomGeometry(custGeom, flipH, flipV) {
                if (!custGeom) return '';
                const paths = custGeom.getElementsByTagNameNS('*', 'path');
                const subpaths = [];
                const round = (v) => Math.round(v * 1000) / 1000;
                for (const path of Array.from(paths)) {
                    const pw = parseFloat(path.getAttribute('w') || '0');
                    const ph = parseFloat(path.getAttribute('h') || '0');
                    if (!(pw > 0) || !(ph > 0)) continue;
                    const nx = (v) => { const n = (parseFloat(v) || 0) / pw * 100; return flipH ? 100 - n : n; };
                    const ny = (v) => { const n = (parseFloat(v) || 0) / ph * 100; return flipV ? 100 - n : n; };
                    const pt = (p) => `${round(nx(p.getAttribute('x')))} ${round(ny(p.getAttribute('y')))}`;
                    const cmds = [];
                    for (const child of Array.from(path.children)) {
                        const pts = Array.from(child.getElementsByTagNameNS('*', 'pt'));
                        if (child.localName === 'moveTo' && pts[0]) {
                            cmds.push('M' + pt(pts[0]));
                        } else if (child.localName === 'lnTo') {
                            for (const p of pts) cmds.push('L' + pt(p));
                        } else if (child.localName === 'cubicBezTo' && pts.length >= 3) {
                            cmds.push('C' + pts.map(pt).join(' '));
                        } else if (child.localName === 'quadBezTo' && pts.length >= 2) {
                            cmds.push('Q' + pts.map(pt).join(' '));
                        } else if (child.localName === 'arcTo' && pts[0]) {
                            cmds.push('L' + pt(pts[0]));
                        } else if (child.localName === 'close') {
                            cmds.push('Z');
                        }
                    }
                    if (cmds.length) subpaths.push(cmds.join(' '));
                }
                return subpaths.join(' ');
            }

let slideIndex = 0;
            for (const slidePath of slidePaths) {
                slideIndex++;
                this.showToast(`Importing PPTX… slide ${slideIndex} of ${slidePaths.length}`);
                const slideXmlStr = await zip.file(slidePath).async('string');
                const slideDoc = new DOMParser().parseFromString(slideXmlStr, 'application/xml');
                const sldRoot = slideDoc.getElementsByTagNameNS('*', 'sld')[0] || slideDoc.documentElement;
                
                if (sldRoot && sldRoot.getAttribute('show') === '0') { continue; }
                const slide = makeSlide();

                
                try {
                    async function bgFromDoc(doc, relsDoc, basePath) {
                        const bgRef = doc.getElementsByTagNameNS('*', 'bgRef')[0];
                        const bgPr = doc.getElementsByTagNameNS('*', 'bgPr')[0];
                        if (!bgPr && !bgRef) return null;
                        if (bgRef && !bgPr) {
                            const c = resolveColor(bgRef);
                            if (c) return { type: 'color', value: c };
                        }
                        if (!bgPr) return null;
                        const solidFill = Array.from(bgPr.children).find(c => c.localName === 'solidFill');
                        const blipFill = Array.from(bgPr.children).find(c => c.localName === 'blipFill');
                        if (solidFill) {
                            const c = resolveColor(solidFill);
                            if (c) return { type: 'color', value: c };
                        }
                        if (blipFill) {
                            const blip = blipFill.getElementsByTagNameNS('*', 'blip')[0];
                            const rid = blip ? (blip.getAttribute('r:embed') || blip.getAttribute('r:id')) : null;
                            if (rid && relsDoc) {
                                let target = null;
                                const rels = relsDoc.getElementsByTagName('Relationship');
                                for (let j = 0; j < rels.length; j++) {
                                    if (rels[j].getAttribute('Id') === rid) { target = rels[j].getAttribute('Target'); break; }
                                }
                                if (target) {
                                    let p = target;
                                    if (p.startsWith('/')) p = p.slice(1);
                                    else if (p.startsWith('slides/') || p.startsWith('slideLayouts/') || p.startsWith('slideMasters/')) p = 'ppt/' + p;
                                    else if (!p.startsWith('ppt/')) p = basePath + '/' + p;
                                    const parts = p.split('/'); const resolved = [];
                                    for (const part of parts) { if (part === '..') resolved.pop(); else if (part !== '.' && part !== '') resolved.push(part); }
                                    const imgPath = resolved.join('/');
                                    const entry = zip.file(imgPath);
                                    if (entry) {
                                        const b64 = await entry.async('base64');
                                        const dataUrl = 'data:' + imageMimeType(imgPath) + ';base64,' + b64;
                                        return { type: 'image', value: dataUrl };
                                    }
                                }
                            }
                        }
                        return null;
                    }

                    const slideRelsPath = slidePath.replace('slides/', 'slides/_rels/') + '.rels';
                    const slideRelsStr = await zip.file(slideRelsPath).async('string');
                    const slideRelsDoc = new DOMParser().parseFromString(slideRelsStr, 'application/xml');
                    let bg = await bgFromDoc(slideDoc, slideRelsDoc, 'ppt/slides');
                    if (!bg) {
                        const layoutRel = Array.from(slideRelsDoc.getElementsByTagName('Relationship')).find(r => (r.getAttribute('Type') || '').endsWith('/slideLayout'));
                        if (layoutRel) {
                            const layoutTarget = layoutRel.getAttribute('Target');
                            let layoutPath = layoutTarget;
                            if (layoutPath.startsWith('/')) layoutPath = layoutPath.slice(1);
                            else if (!layoutPath.startsWith('ppt/')) layoutPath = 'ppt/slides/' + layoutPath;
                            const parts = layoutPath.split('/'); const resolved = [];
                            for (const part of parts) { if (part === '..') resolved.pop(); else if (part !== '.' && part !== '') resolved.push(part); }
                            layoutPath = resolved.join('/');
                            const layoutXml = await zip.file(layoutPath).async('string');
                            const layoutDoc = new DOMParser().parseFromString(layoutXml, 'application/xml');
                            const layoutRelsPath = layoutPath.replace('slideLayouts/', 'slideLayouts/_rels/') + '.rels';
                            let layoutRelsDoc = null;
                            try {
                                const lrs = await zip.file(layoutRelsPath).async('string');
                                layoutRelsDoc = new DOMParser().parseFromString(lrs, 'application/xml');
                            } catch (e) {}
                            bg = await bgFromDoc(layoutDoc, layoutRelsDoc, 'ppt/slideLayouts');
                            if (!bg) {
                                const masterRel = layoutRelsDoc ? Array.from(layoutRelsDoc.getElementsByTagName('Relationship')).find(r => (r.getAttribute('Type') || '').endsWith('/slideMaster')) : null;
                                if (masterRel) {
                                    const masterTarget = masterRel.getAttribute('Target');
                                    let masterPath = masterTarget;
                                    if (masterPath.startsWith('/')) masterPath = masterPath.slice(1);
                                    else if (!masterPath.startsWith('ppt/')) masterPath = 'ppt/slideLayouts/' + masterTarget;
                                    const parts2 = masterPath.split('/'); const resolved2 = [];
                                    for (const part of parts2) { if (part === '..') resolved2.pop(); else if (part !== '.' && part !== '') resolved2.push(part); }
                                    masterPath = resolved2.join('/');
                                    const masterXml = await zip.file(masterPath).async('string');
                                    const masterDoc = new DOMParser().parseFromString(masterXml, 'application/xml');
                                    const masterRelsPath = masterPath.replace('slideMasters/', 'slideMasters/_rels/') + '.rels';
                                    let masterRelsDoc = null;
                                    try {
                                        const mrs = await zip.file(masterRelsPath).async('string');
                                        masterRelsDoc = new DOMParser().parseFromString(mrs, 'application/xml');
                                    } catch (e) {}
                                    bg = await bgFromDoc(masterDoc, masterRelsDoc, 'ppt/slideMasters');
                                }
                            }
                        }
                    }
                    if (bg) slide.background = bg;
                } catch (e) {}

                const spTree = slideDoc.getElementsByTagNameNS('*', 'spTree')[0];
                if (!spTree) { pres.slides.push(slide); continue; }

                const relsPath = slidePath.replace('slides/', 'slides/_rels/') + '.rels';
                let relsDoc = null;
                try {
                    const relsStr = await zip.file(relsPath).async('string');
                    relsDoc = new DOMParser().parseFromString(relsStr, 'application/xml');
                } catch (e) {}

                let layoutDoc = null, layoutRelsDoc = null, masterDoc = null;
                try {
                    const layoutRel = findRelByType(relsDoc, '/slideLayout');
                    const layoutPath = layoutRel ? resolveTargetPath(layoutRel.getAttribute('Target'), 'ppt/slides') : null;
                    layoutDoc = await loadXmlCached(layoutPath);
                    layoutRelsDoc = await loadXmlCached(layoutPath ? layoutPath.replace('slideLayouts/', 'slideLayouts/_rels/') + '.rels' : null);
                    const masterRel = findRelByType(layoutRelsDoc, '/slideMaster');
                    const masterPath = masterRel ? resolveTargetPath(masterRel.getAttribute('Target'), 'ppt/slideLayouts') : null;
                    masterDoc = await loadXmlCached(masterPath);
                } catch (e) {}

                function directChild(node, name) {
                    if (!node) return null;
                    return Array.from(node.children).find(c => c.localName === name) || null;
                }

                function buildPlaceholderMap(doc) {
                    const map = new Map();
                    const tree = doc ? doc.getElementsByTagNameNS('*', 'spTree')[0] : null;
                    if (!tree) return map;
                    for (const sp of Array.from(tree.children)) {
                        if (sp.localName !== 'sp') continue;
                        const ph = sp.getElementsByTagNameNS('*', 'ph')[0];
                        if (!ph) continue;
                        const xfrm = sp.getElementsByTagNameNS('*', 'xfrm')[0];
                        const entry = {
                            sp,
                            type: ph.getAttribute('type') || '',
                            idx: ph.getAttribute('idx') || '',
                            off: xfrm ? xfrm.getElementsByTagNameNS('*', 'off')[0] : null,
                            ext: xfrm ? xfrm.getElementsByTagNameNS('*', 'ext')[0] : null,
                        };
                        map.set(`${entry.type}|${entry.idx}`, entry);
                        if (!map.has(`${entry.type}|`)) map.set(`${entry.type}|`, entry);
                        if (entry.idx && !map.has(`|${entry.idx}`)) map.set(`|${entry.idx}`, entry);
                    }
                    return map;
                }

                function lookupPlaceholder(map, type, idx) {
                    if (!map) return null;
                    return map.get(`${type}|${idx}`) || map.get(`${type}|`) || (idx ? map.get(`|${idx}`) : null) || null;
                }

                // Layout placeholders often omit xfrm entirely and rely on the
                // master, so merge positions from layout then master per axis.
                function placeholderXfrm(type, idx) {
                    const out = { off: null, ext: null };
                    for (const src of [lookupPlaceholder(layoutPhMap, type, idx), lookupPlaceholder(masterPhMap, type, idx)]) {
                        if (!src) continue;
                        if (!out.off && src.off) out.off = src.off;
                        if (!out.ext && src.ext) out.ext = src.ext;
                    }
                    return out;
                }

                const layoutPhMap = buildPlaceholderMap(layoutDoc);
                const masterPhMap = buildPlaceholderMap(masterDoc);

                function styleKindForPh(type) {
                    if (type === 'title' || type === 'ctrTitle') return 'titleStyle';
                    if (type === 'subTitle' || type === 'body' || type === 'obj' || !type) return 'bodyStyle';
                    return 'otherStyle';
                }

                function levelOnePPr(node) {
                    if (!node) return null;
                    const lst = directChild(node, 'lstStyle') || node;
                    return directChild(lst, 'lvl1pPr') || lst.getElementsByTagNameNS('*', 'lvl1pPr')[0] || null;
                }

                function collectTextDefaults(pPr) {
                    const d = {
                        align: null, sizePx: null, bold: null, italic: null, color: null,
                        font: null, lineHeight: null, bullet: null, bulletSpecified: false, marL: null, indent: null,
                    };
                    if (!pPr) return d;
                    const algn = pPr.getAttribute('algn');
                    if (algn) d.align = algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : (algn.startsWith('just') ? 'justify' : 'left');
                    const marL = pPr.getAttribute('marL');
                    if (marL !== null && marL !== '') d.marL = parseInt(marL, 10) / 914400 * 96 * scale;
                    const indent = pPr.getAttribute('indent');
                    if (indent !== null && indent !== '') d.indent = parseInt(indent, 10) / 914400 * 96 * scale;

                    const lnSpc = directChild(pPr, 'lnSpc');
                    if (lnSpc) {
                        const pct = lnSpc.getElementsByTagNameNS('*', 'spcPct')[0];
                        const pts = lnSpc.getElementsByTagNameNS('*', 'spcPts')[0];
                        if (pct) d.lineHeight = parseInt(pct.getAttribute('val') || '100000', 10) / 100000;
                        else if (pts) d.lineHeight = (parseInt(pts.getAttribute('val') || '0', 10) / 100) * (96 / 72) * scale / 12;
                    }

                    const def = directChild(pPr, 'defRPr');
                    if (def) {
                        const sz = def.getAttribute('sz');
                        if (sz) d.sizePx = (parseInt(sz, 10) / 100) * (96 / 72) * scale;
                        if (def.getAttribute('b') === '1') d.bold = true;
                        else if (def.getAttribute('b') === '0') d.bold = false;
                        if (def.getAttribute('i') === '1') d.italic = true;
                        else if (def.getAttribute('i') === '0') d.italic = false;
                        const fill = directChild(def, 'solidFill');
                        const c = resolveColor(fill);
                        if (c) d.color = c;
                        const latin = directChild(def, 'latin');
                        if (latin) {
                            const f = resolveFontName(latin.getAttribute('typeface'));
                            if (f) d.font = f;
                        }
                    }

                    const buNone = directChild(pPr, 'buNone');
                    const buChar = directChild(pPr, 'buChar');
                    const buAutoNum = directChild(pPr, 'buAutoNum');
                    if (buNone) { d.bullet = null; d.bulletSpecified = true; }
                    else if (buChar) { d.bullet = (buChar.getAttribute('char') || '•') + '\u00a0'; d.bulletSpecified = true; }
                    else if (buAutoNum) { d.bullet = '•\u00a0'; d.bulletSpecified = true; }
                    return d;
                }

                function mergeTextDefaults() {
                    const out = collectTextDefaults(null);
                    for (const d of arguments) {
                        if (!d) continue;
                        for (const key of Object.keys(d)) {
                            if (key === 'bullet' || key === 'bulletSpecified') continue;
                            if (d[key] !== null && d[key] !== undefined) out[key] = d[key];
                        }
                        if (d.bulletSpecified) { out.bullet = d.bullet; out.bulletSpecified = true; }
                        else if (d.bullet !== null) { out.bullet = d.bullet; }
                    }
                    return out;
                }

                function textDefaultsFor(spNode) {
                    const ph = spNode.getElementsByTagNameNS('*', 'ph')[0];
                    const type = ph ? (ph.getAttribute('type') || '') : '';
                    const idx = ph ? (ph.getAttribute('idx') || '') : '';
                    const kind = ph ? styleKindForPh(type) : 'otherStyle';
                    const txStyles = masterDoc ? masterDoc.getElementsByTagNameNS('*', 'txStyles')[0] : null;
                    const masterStyle = txStyles ? directChild(txStyles, kind) : null;
                    const masterPPr = masterStyle ? masterStyle.getElementsByTagNameNS('*', 'lvl1pPr')[0] : null;
                    const masterPh = lookupPlaceholder(masterPhMap, type, idx);
                    const layoutPh = lookupPlaceholder(layoutPhMap, type, idx);
                    const masterPhPPr = masterPh ? levelOnePPr(masterPh.sp.getElementsByTagNameNS('*', 'txBody')[0]) : null;
                    const layoutPPr = layoutPh ? levelOnePPr(layoutPh.sp.getElementsByTagNameNS('*', 'txBody')[0]) : null;
                    const slideTx = spNode.getElementsByTagNameNS('*', 'txBody')[0];
                    const slidePPr = slideTx ? levelOnePPr(directChild(slideTx, 'lstStyle')) : null;
                    return mergeTextDefaults(
                        collectTextDefaults(masterPPr),
                        collectTextDefaults(masterPhPPr),
                        collectTextDefaults(layoutPPr),
                        collectTextDefaults(slidePPr)
                    );
                }

                function bodyPropsFor(spNode) {
                    const ph = spNode.getElementsByTagNameNS('*', 'ph')[0];
                    const type = ph ? (ph.getAttribute('type') || '') : '';
                    const idx = ph ? (ph.getAttribute('idx') || '') : '';
                    const masterPh = lookupPlaceholder(masterPhMap, type, idx);
                    const layoutPh = lookupPlaceholder(layoutPhMap, type, idx);
                    const sources = [
                        directChild(spNode, 'txBody'),
                        layoutPh ? layoutPh.sp.getElementsByTagNameNS('*', 'txBody')[0] : null,
                        masterPh ? masterPh.sp.getElementsByTagNameNS('*', 'txBody')[0] : null,
                    ];
                    const result = { anchor: null, lIns: null, tIns: null, rIns: null, bIns: null };
                    for (const tx of sources) {
                        const bp = tx ? directChild(tx, 'bodyPr') : null;
                        if (!bp) continue;
                        for (const key of Object.keys(result)) {
                            if (result[key] === null && bp.hasAttribute(key)) result[key] = bp.getAttribute(key);
                        }
                    }
                    return result;
                }

                function collectDecorShapes(doc) {
                    const tree = doc ? doc.getElementsByTagNameNS('*', 'spTree')[0] : null;
                    if (!tree) return [];
                    const out = [];
                    for (const child of Array.from(tree.children)) {
                        if (!['sp', 'grpSp', 'cxnSp'].includes(child.localName)) continue;
                        if (child.getElementsByTagNameNS('*', 'ph').length) continue;
                        out.push(child.cloneNode(true));
                    }
                    return out;
                }

                function findRelTarget(rid) {
                    if (!relsDoc || !rid) return null;
                    const rels = relsDoc.getElementsByTagName('Relationship');
                    for (let j = 0; j < rels.length; j++) {
                        if (rels[j].getAttribute('Id') === rid) return rels[j].getAttribute('Target');
                    }
                    return null;
                }
                function resolveZipPath(target, base) {
                    if (!target) return null;
                    let p = target;
                    if (p.startsWith('/')) p = p.slice(1);
                    else if (p.startsWith('slides/')) p = 'ppt/' + p;
                    else if (!p.startsWith('ppt/') && !p.startsWith('media/')) p = base + '/' + p;
                    const parts = p.split('/');
                    const resolved = [];
                    for (const part of parts) { if (part === '..') resolved.pop(); else if (part !== '.' && part !== '') resolved.push(part); }
                    return resolved.join('/');
                }

                let zCounter = 1;

                async function chartToDataUrl(rid, w, h) {
                    const target = (function (id) {
                        if (!relsDoc || !id) return null;
                        const rels = relsDoc.getElementsByTagName('Relationship');
                        for (let j = 0; j < rels.length; j++) {
                            if (rels[j].getAttribute('Id') === id) return rels[j].getAttribute('Target');
                        }
                        return null;
                    })(rid);
                    function resolvePath(t, base) {
                        if (!t) return null;
                        let p = t;
                        if (p.startsWith('/')) p = p.slice(1);
                        else if (p.startsWith('slides/')) p = 'ppt/' + p;
                        else if (!p.startsWith('ppt/') && !p.startsWith('media/')) p = base + '/' + p;
                        const parts = p.split('/');
                        const res = [];
                        for (const part of parts) { if (part === '..') res.pop(); else if (part !== '.' && part !== '') res.push(part); }
                        return res.join('/');
                    }
                    const chartPath = resolvePath(target, 'ppt/slides');
                    const entry = chartPath ? zip.file(chartPath) : null;
                    if (!entry) return null;
                    const xml = await entry.async('string');
                    const doc = new DOMParser().parseFromString(xml, 'application/xml');
                    const plotArea = doc.getElementsByTagNameNS('*', 'plotArea')[0];
                    if (!plotArea) return null;
                    const barChart = plotArea.getElementsByTagNameNS('*', 'barChart')[0];
                    const lineChart = plotArea.getElementsByTagNameNS('*', 'lineChart')[0];
                    const pieChart = plotArea.getElementsByTagNameNS('*', 'pieChart')[0] || plotArea.getElementsByTagNameNS('*', 'doughnutChart')[0];
                    const parent = barChart || lineChart || pieChart;
                    if (!parent) return null;
                    function getCategories(p) {
                        const cat = p.getElementsByTagNameNS('*', 'cat')[0];
                        if (!cat) return [];
                        const cache = cat.getElementsByTagNameNS('*', 'strCache')[0] || cat.getElementsByTagNameNS('*', 'numCache')[0];
                        if (!cache) return [];
                        const pts = Array.from(cache.getElementsByTagNameNS('*', 'pt'));
                        let max = -1;
                        const indexed = pts.map((pt, i) => {
                            const idx = /^\d+$/.test(pt.getAttribute('idx') || '') ? parseInt(pt.getAttribute('idx'), 10) : i;
                            if (idx > max) max = idx;
                            return { idx, v: pt.getElementsByTagNameNS('*', 'v')[0]?.textContent || '' };
                        });
                        const result = new Array(max + 1);
                        for (const it of indexed) result[it.idx] = it.v;
                        return result.filter(v => v !== undefined);
                    }
                    function getSeries(p) {
                        return Array.from(p.getElementsByTagNameNS('*', 'ser')).map(ser => {
                            const name = ser.getElementsByTagNameNS('*', 'tx')[0]?.getElementsByTagNameNS('*', 'v')[0]?.textContent || 'Series';
                            const valNode = ser.getElementsByTagNameNS('*', 'val')[0];
                            const numCache = valNode ? valNode.getElementsByTagNameNS('*', 'numCache')[0] : null;
                            const pts = numCache ? Array.from(numCache.getElementsByTagNameNS('*', 'pt')) : [];
                            let vmax = -1;
                            const vindexed = pts.map((pt, i) => {
                                const idx = /^\d+$/.test(pt.getAttribute('idx') || '') ? parseInt(pt.getAttribute('idx'), 10) : i;
                                if (idx > vmax) vmax = idx;
                                return { idx, v: Number(pt.getElementsByTagNameNS('*', 'v')[0]?.textContent || 0) };
                            });
                            const vresult = new Array(vmax + 1);
                            for (const it of vindexed) vresult[it.idx] = it.v;
                            const values = vresult.map(v => (v === undefined ? 0 : v));
                            const spPr = ser.getElementsByTagNameNS('*', 'spPr')[0];
                            const solidFill = spPr ? spPr.getElementsByTagNameNS('*', 'solidFill')[0] : null;
                            const color = solidFill ? resolveColor(solidFill) : null;
                            return { name, values, color };
                        });
                    }
                    const categories = getCategories(parent);
                    const series = getSeries(parent);
                    const title = doc.getElementsByTagNameNS('*', 'title')[0]?.textContent?.trim() || '';
                    let type = 'column';
                    if (barChart) {
                        const barDir = barChart.getElementsByTagNameNS('*', 'barDir')[0]?.getAttribute('val');
                        type = barDir === 'bar' ? 'bar' : 'column';
                    } else if (lineChart) type = 'line';
                    else if (pieChart) type = 'pie';
                    const palette = ['#4f46e5', '#06b6d4', '#f59e0b', '#ef4444', '#10b981', '#8b5cf6'];
                    series.forEach((s, i) => { if (!s.color) s.color = palette[i % palette.length]; });

                    const canvas = document.createElement('canvas');
                    const sc = 2;
                    canvas.width = Math.max(100, w * sc);
                    canvas.height = Math.max(100, h * sc);
                    const ctx = canvas.getContext('2d');
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    const pad = 20 * sc;
                    if (type === 'pie') {
                        const vals = series[0]?.values || [];
                        const total = vals.reduce((a, b) => a + b, 0) || 1;
                        const cx = canvas.width / 2, cy = canvas.height / 2;
                        const r = Math.min(cx, cy) - pad;
                        let start = -Math.PI / 2;
                        vals.forEach((v, i) => {
                            const ang = (v / total) * Math.PI * 2;
                            ctx.beginPath();
                            ctx.moveTo(cx, cy);
                            ctx.arc(cx, cy, r, start, start + ang);
                            ctx.closePath();
                            ctx.fillStyle = palette[i % palette.length];
                            ctx.fill();
                            start += ang;
                        });
                        if (title) { ctx.fillStyle = '#111'; ctx.font = `${14 * sc}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(title, cx, pad); }
                    } else if (type === 'line') {
                        const nCat = categories.length || (series[0]?.values.length || 0);
                        const maxVal = Math.max(1, ...series.flatMap(s => s.values));
                        const plotW = canvas.width - pad * 2;
                        const plotH = canvas.height - pad * 2 - 20 * sc;
                        const x0 = pad, y0 = pad + 10 * sc;
                        ctx.strokeStyle = '#9ca3af'; ctx.lineWidth = 1 * sc;
                        ctx.beginPath(); ctx.moveTo(x0, y0 + plotH); ctx.lineTo(x0 + plotW, y0 + plotH); ctx.stroke();
                        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + plotH); ctx.stroke();
                        series.forEach((s) => {
                            ctx.strokeStyle = s.color; ctx.lineWidth = 2 * sc;
                            ctx.beginPath();
                            s.values.forEach((v, i) => {
                                const x = x0 + (i / Math.max(1, nCat - 1)) * plotW;
                                const y = y0 + plotH - (v / maxVal) * plotH;
                                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                            });
                            ctx.stroke();
                        });
                        if (title) { ctx.fillStyle = '#111'; ctx.font = `${14 * sc}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(title, canvas.width / 2, pad); }
                    } else {
                        const nCat = categories.length || (series[0]?.values.length || 0);
                        const nSer = series.length || 1;
                        const maxVal = Math.max(1, ...series.flatMap(s => s.values));
                        const plotW = canvas.width - pad * 2;
                        const plotH = canvas.height - pad * 2 - 20 * sc;
                        const x0 = pad, y0 = pad + 10 * sc;
                        ctx.strokeStyle = '#9ca3af'; ctx.lineWidth = 1 * sc;
                        ctx.beginPath(); ctx.moveTo(x0, y0 + plotH); ctx.lineTo(x0 + plotW, y0 + plotH); ctx.stroke();
                        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + plotH); ctx.stroke();
                        const groupW = plotW / Math.max(1, nCat);
                        const barW = groupW / (nSer + 1);
                        for (let ci = 0; ci < nCat; ci++) {
                            series.forEach((s, si) => {
                                const v = s.values[ci] || 0;
                                const bh = (v / maxVal) * plotH;
                                const bx = x0 + ci * groupW + si * barW + barW * 0.1;
                                const by = y0 + plotH - bh;
                                ctx.fillStyle = s.color;
                                ctx.fillRect(bx, by, barW * 0.8, bh);
                            });
                        }
                        if (title) { ctx.fillStyle = '#111'; ctx.font = `${14 * sc}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(title, canvas.width / 2, pad); }
                    }
                    return canvas.toDataURL('image/png');
                }

                async function processContainer(container, transform) {
                    const children = Array.from(container.children);
                    for (const node of children) {
                        const local = node.localName;
                        if (local === 'grpSp') {
                            const grpSpPr = node.getElementsByTagNameNS('*', 'grpSpPr')[0] || node.getElementsByTagNameNS('*', 'spPr')[0];
                            const xfrm = grpSpPr ? grpSpPr.getElementsByTagNameNS('*', 'xfrm')[0] : null;
                            const off = xfrm ? xfrm.getElementsByTagNameNS('*', 'off')[0] : null;
                            const ext = xfrm ? xfrm.getElementsByTagNameNS('*', 'ext')[0] : null;
                            const chOff = xfrm ? xfrm.getElementsByTagNameNS('*', 'chOff')[0] : null;
                            const chExt = xfrm ? xfrm.getElementsByTagNameNS('*', 'chExt')[0] : null;
                            const groupRot = xfrm ? (parseInt(xfrm.getAttribute('rot') || '0', 10) / 60000) : 0;
                            const groupOffX = off ? parseInt(off.getAttribute('x') || '0', 10) : 0;
                            const groupOffY = off ? parseInt(off.getAttribute('y') || '0', 10) : 0;
                            const groupExtX = ext ? parseInt(ext.getAttribute('cx') || '0', 10) : 1;
                            const groupExtY = ext ? parseInt(ext.getAttribute('cy') || '0', 10) : 1;
                            const chOffX = chOff ? parseInt(chOff.getAttribute('x') || '0', 10) : 0;
                            const chOffY = chOff ? parseInt(chOff.getAttribute('y') || '0', 10) : 0;
                            const chExtX = chExt ? parseInt(chExt.getAttribute('cx') || '0', 10) : groupExtX;
                            const chExtY = chExt ? parseInt(chExt.getAttribute('cy') || '0', 10) : groupExtY;
                            const sx = chExtX ? groupExtX / chExtX : 1;
                            const sy = chExtY ? groupExtY / chExtY : 1;
                            const childTransform = (o) => transform({
                                x: groupOffX + (o.x - chOffX) * sx,
                                y: groupOffY + (o.y - chOffY) * sy,
                                cx: o.cx * sx,
                                cy: o.cy * sy,
                                rot: o.rot + groupRot
                            });
                            await processContainer(node, childTransform);
                            return;
                        }
                        if (local === 'sp') {
                        const txBody = node.getElementsByTagNameNS('*', 'txBody')[0];
                        const spPr = node.getElementsByTagNameNS('*', 'spPr')[0];
                        const xfrm = spPr ? spPr.getElementsByTagNameNS('*', 'xfrm')[0] : null;
                        let off = xfrm ? xfrm.getElementsByTagNameNS('*', 'off')[0] : null;
                        let ext = xfrm ? xfrm.getElementsByTagNameNS('*', 'ext')[0] : null;
                        const ph = node.getElementsByTagNameNS('*', 'ph')[0];
                        if (ph && (!off || !ext)) {
                            const src = placeholderXfrm(ph.getAttribute('type') || '', ph.getAttribute('idx') || '');
                            if (!off) off = src.off;
                            if (!ext) ext = src.ext;
                        }
                        const rot = xfrm ? (parseInt(xfrm.getAttribute('rot') || '0', 10) / 60000) : 0;
                        const flipH = xfrm ? xfrm.getAttribute('flipH') === '1' : false;
                        const flipV = xfrm ? xfrm.getAttribute('flipV') === '1' : false;

                        const g0 = transform({ x: off ? parseInt(off.getAttribute('x') || '0', 10) : 0, y: off ? parseInt(off.getAttribute('y') || '0', 10) : 0, cx: ext ? parseInt(ext.getAttribute('cx') || '0', 10) : 0, cy: ext ? parseInt(ext.getAttribute('cy') || '0', 10) : 0, rot: rot });

                        const prstGeom = spPr ? spPr.getElementsByTagNameNS('*', 'prstGeom')[0] : null;
                        const custGeom = spPr ? spPr.getElementsByTagNameNS('*', 'custGeom')[0] : null;
                        const styleEl = node.getElementsByTagNameNS('*', 'style')[0];
                        const fillChild = spPr ? Array.from(spPr.children).find(c => ['noFill', 'solidFill', 'gradFill', 'pattFill', 'blipFill', 'grpFill'].includes(c.localName)) : null;
                        const ln = spPr ? Array.from(spPr.children).find(c => c.localName === 'ln') : null;
                        const lineChild = ln ? Array.from(ln.children).find(c => ['noFill', 'solidFill', 'gradFill', 'pattFill'].includes(c.localName)) : null;

                        let fillColor = null;
                        if (fillChild) {
                            if (fillChild.localName !== 'noFill') fillColor = resolveFillNode(fillChild);
                        } else {
                            fillColor = resolveThemeFill(styleEl);
                        }

                        let strokeColor = null;
                        let strokeW = 0;
                        if (ln) {
                            if (lineChild && lineChild.localName !== 'noFill') {
                                strokeColor = resolveFillNode(lineChild);
                                strokeW = parseInt(ln.getAttribute('w') || '0', 10) / 914400 * 96 * scale;
                            }
                        } else {
                            const themeLine = resolveThemeLine(styleEl);
                            if (themeLine) { strokeColor = themeLine.color; strokeW = themeLine.width; }
                        }

                        if (off && ext && (prstGeom || custGeom)) {
                            const x = emuToX(g0.x);
                            const y = emuToY(g0.y);
                            const w = emuToW(g0.cx);
                            const h = emuToH(g0.cy);
                            const prst = prstGeom ? (prstGeom.getAttribute('prst') || 'rect') : 'rect';
                            const customPath = custGeom ? parseCustomGeometry(custGeom, flipH, flipV) : '';
                            const shapeType = customPath ? 'custom' : (prstGeom ? (SHAPE_MAP[prst] || 'rect') : 'rect');
                            const el = makeShapeEl(shapeType, x, y, w, h);
                            if (customPath) el.svgPath = customPath;
                            if (prst === 'roundRect' && prstGeom) {
                                const gd = prstGeom.getElementsByTagNameNS('*', 'gd')[0];
                                const fmla = gd ? gd.getAttribute('fmla') : null;
                                const m = fmla ? fmla.match(/val\s+(\d+)/) : null;
                                if (m) el.cornerRadius = parseInt(m[1], 10) / 1000;
                            }
                            el.fill = fillColor || 'none';
                            el.stroke = strokeColor || 'none';
                            el.strokeWidth = strokeW > 0 ? Math.max(1, Math.round(strokeW)) : (strokeColor ? 2 : 0);
                            if (strokeColor && strokeW <= 0) el.strokeWidth = 2;
                            el.z = zCounter++;
                            el.r = g0.rot;

                            const explicitEffectLst = spPr ? Array.from(spPr.children).find(c => c.localName === 'effectLst') : null;
                            const outerShdw = explicitEffectLst
                                ? explicitEffectLst.getElementsByTagNameNS('*', 'outerShdw')[0]
                                : resolveThemeEffect(styleEl);
                            if (outerShdw) {
                                const blur = parseInt(outerShdw.getAttribute('blurRad') || '0', 10) / 914400 * 96 * scale;
                                const dist = parseInt(outerShdw.getAttribute('dist') || '0', 10) / 914400 * 96 * scale;
                                const dir = (parseInt(outerShdw.getAttribute('dir') || '0', 10) / 60000) * Math.PI / 180;
                                const sx = Math.round(Math.cos(dir) * dist);
                                const sy = Math.round(Math.sin(dir) * dist);
                                const shdClr = resolveColor(outerShdw.getElementsByTagNameNS('*', 'srgbClr')[0]?.parentElement || outerShdw) || '#000000';
                                el.shadow = { blur: Math.max(0, Math.round(blur)), x: sx, y: sy, color: shdClr, opacity: 0.4 };
                            }
                            if (fillColor || strokeColor) slide.elements.push(el);
                        }

                        if (txBody) {
                            const hasText = Array.from(txBody.getElementsByTagNameNS('*', 't')).some(t => (t.textContent || '').trim() !== '');
                            if (hasText) {
                            const paragraphs = txBody.getElementsByTagNameNS('*', 'p');
                            const defaults = textDefaultsFor(node);
                            let html = '';
                            let baseFontSize = defaults.sizePx || 24;
                            let baseFontFamily = defaults.font || themeFonts.minor || 'Calibri';
                            let baseBold = defaults.bold === true;
                            let baseItalic = defaults.italic === true;
                            let baseColor = defaults.color || '#1a1a1a';
                            let baseAlign = defaults.align || 'left';
                            const bp = bodyPropsFor(node);
                            let vAlign = 'top';
                            if (bp.anchor === 'ctr' || bp.anchor === 'c') vAlign = 'center';
                            else if (bp.anchor === 'b') vAlign = 'bottom';

                            for (const p of Array.from(paragraphs)) {
                                const pPr = directChild(p, 'pPr');
                                const paraDefaults = mergeTextDefaults(defaults, collectTextDefaults(pPr));
                                const pAlign = paraDefaults.align || 'left';
                                const bullet = paraDefaults.bullet || '';
                                const indentPx = paraDefaults.marL || 0;
                                const firstIndent = paraDefaults.indent || 0;
                                const lineHeight = paraDefaults.lineHeight || 1.1;
                                if (html === '') {
                                    baseAlign = pAlign;
                                    if (paraDefaults.sizePx) baseFontSize = paraDefaults.sizePx;
                                    if (paraDefaults.color) baseColor = paraDefaults.color;
                                    if (paraDefaults.font) baseFontFamily = paraDefaults.font;
                                    if (paraDefaults.bold !== null) baseBold = paraDefaults.bold;
                                    if (paraDefaults.italic !== null) baseItalic = paraDefaults.italic;
                                }

                                // Paragraph-level defRPr (common for slide bodies) must
                                // style runs that carry no explicit rPr of their own.
                                let paraStyle = '';
                                if (paraDefaults.sizePx) paraStyle += `font-size:${Math.round(paraDefaults.sizePx * 100) / 100}px;`;
                                if (paraDefaults.bold === true) paraStyle += 'font-weight:700;';
                                if (paraDefaults.italic === true) paraStyle += 'font-style:italic;';
                                if (paraDefaults.color) paraStyle += `color:${paraDefaults.color};`;
                                if (paraDefaults.font) paraStyle += `font-family:${fontStack(paraDefaults.font)};`;

                                const runs = p.getElementsByTagNameNS('*', 'r');
                                let runHtml = '';
                                for (const r of Array.from(runs)) {
                                    const rPr = r.getElementsByTagNameNS('*', 'rPr')[0];
                                    let style = paraStyle;
                                    if (rPr) {
                                        const sz = rPr.getAttribute('sz');
                                        if (sz) {
                                            const px = (parseInt(sz, 10) / 100) * (96 / 72) * scale;
                                            style += `font-size:${Math.round(px * 100) / 100}px;`;
                                            if (html === '' && runHtml === '') baseFontSize = px;
                                        }
                                        if (rPr.getAttribute('b') === '1') { style += 'font-weight:700;'; if (html === '' && runHtml === '') baseBold = true; }
                                        else if (rPr.getAttribute('b') === '0' && html === '' && runHtml === '') baseBold = false;
                                        if (rPr.getAttribute('i') === '1') { style += 'font-style:italic;'; if (html === '' && runHtml === '') baseItalic = true; }
                                        else if (rPr.getAttribute('i') === '0' && html === '' && runHtml === '') baseItalic = false;
                                        if (rPr.getAttribute('u') && rPr.getAttribute('u') !== 'none') style += 'text-decoration:underline;';
                                        const rf = rPr.getElementsByTagNameNS('*', 'solidFill')[0];
                                        const rc = resolveColor(rf);
                                        if (rc) { style += `color:${rc};`; if (html === '' && runHtml === '') baseColor = rc; }
                                        const latin = rPr.getElementsByTagNameNS('*', 'latin')[0];
                                        if (latin) {
                                            const tf = resolveFontName(latin.getAttribute('typeface'));
                                            if (tf) { style += `font-family:${fontStack(tf)};`; if (html === '' && runHtml === '') baseFontFamily = tf; }
                                        }
                                        const hl = rPr.getElementsByTagNameNS('*', 'highlight')[0];
                                        const hc = resolveColor(hl);
                                        if (hc) style += `background-color:${hc};`;
                                    }
                                    const t = r.getElementsByTagNameNS('*', 't')[0];
                                    const text = t ? t.textContent : '';
                                    let content = `<span style="${style}">${escapeHtml(text)}</span>`;
                                    
                                    const hlink = rPr ? rPr.getElementsByTagNameNS('*', 'hlinkClick')[0] : null;
                                    const rid = hlink ? (hlink.getAttribute('r:id') || hlink.getAttribute('r:embed')) : null;
                                    if (rid && relsDoc) {
                                        const rels = relsDoc.getElementsByTagName('Relationship');
                                        for (let j = 0; j < rels.length; j++) {
                                            if (rels[j].getAttribute('Id') === rid) {
                                                const target = rels[j].getAttribute('Target');
                                                if (target) content = `<a href="${escapeAttr(target)}" target="_blank" style="${style}">${escapeHtml(text)}</a>`;
                                                break;
                                            }
                                        }
                                    }
                                    runHtml += content;
                                }
                                let indentStyle = '';
                                if (indentPx > 0 || firstIndent !== 0) {
                                    indentStyle = `padding-left:${Math.max(0, Math.round(indentPx))}px;`;
                                    if (firstIndent !== 0) indentStyle += `text-indent:${Math.round(firstIndent)}px;`;
                                }
                                const bulletWidth = Math.max(8, Math.round(indentPx || 18));
                                const bulletHtml = bullet ? `<span style="display:inline-block;width:${bulletWidth}px;">${escapeHtml(bullet)}</span>` : '';
                                html += `<p style="text-align:${pAlign};margin:0;line-height:${lineHeight};${indentStyle}">${bulletHtml}${runHtml || '<br>'}</p>`;
                            }
                            if (off && ext) {
                                const x = emuToX(g0.x) - 10;
                                const y = emuToY(g0.y) - 8;
                                const w = Math.max(10, emuToW(g0.cx) + 20);
                                const h = Math.max(10, emuToH(g0.cy) + 16);
                                const el = makeTextEl(x, y, w, h);
                                let finalHtml = html || '<p></p>';
                                if (vAlign === 'center') finalHtml = '<div style="display:flex;flex-direction:column;justify-content:center;height:100%;margin:0;">' + finalHtml + '</div>';
                                else if (vAlign === 'bottom') finalHtml = '<div style="display:flex;flex-direction:column;justify-content:flex-end;height:100%;margin:0;">' + finalHtml + '</div>';
                                el.html = finalHtml;
                                el.fontSize = clamp(Math.round(baseFontSize), 8, 200);
                                el.bold = baseBold;
                                el.italic = baseItalic;
                                el.color = baseColor;
                                el.fontFamily = baseFontFamily;
                                el.textAlign = baseAlign;
                                el.r = g0.rot;
                                el.z = zCounter++;
                                slide.elements.push(el);
                            }
                            }
                        }
                    } else if (local === 'pic' || local === 'contentPart') {
                        const picNode = local === 'pic' ? node : node.getElementsByTagNameNS('*', 'pic')[0];
                        if (!picNode) {  } else {
                        const blip = picNode.getElementsByTagNameNS('*', 'blip')[0];
                        const rid = blip ? (blip.getAttribute('r:embed') || blip.getAttribute('r:id')) : null;
                        const spPr = picNode.getElementsByTagNameNS('*', 'spPr')[0];
                        const xfrm = spPr ? spPr.getElementsByTagNameNS('*', 'xfrm')[0] : null;
                        const off = xfrm ? xfrm.getElementsByTagNameNS('*', 'off')[0] : null;
                        const ext = xfrm ? xfrm.getElementsByTagNameNS('*', 'ext')[0] : null;
                        const rot = xfrm ? (parseInt(xfrm.getAttribute('rot') || '0', 10) / 60000) : 0;
                        const g0 = transform({ x: off ? parseInt(off.getAttribute('x') || '0', 10) : 0, y: off ? parseInt(off.getAttribute('y') || '0', 10) : 0, cx: ext ? parseInt(ext.getAttribute('cx') || '0', 10) : 0, cy: ext ? parseInt(ext.getAttribute('cy') || '0', 10) : 0, rot: rot });
                        if (off && ext) {
                            const target = (function (id) {
                                if (!relsDoc || !id) return null;
                                const rels = relsDoc.getElementsByTagName('Relationship');
                                for (let j = 0; j < rels.length; j++) {
                                    if (rels[j].getAttribute('Id') === id) return rels[j].getAttribute('Target');
                                }
                                return null;
                            })(rid);
                            const imgPath = resolveZipPath(target, 'ppt/slides');
                            const entry = imgPath ? zip.file(imgPath) : null;
                            if (entry) {
                                const ext = (imgPath.split('.').pop() || '').toLowerCase();
                                const isVideo = ['mp4','mov','avi','wmv','webm','m4v'].includes(ext);
                                const isAudio = ['mp3','wav','m4a','aac','ogg'].includes(ext);
                                if (isVideo || isAudio) {
                                    const mime = isVideo ? 'video/mp4' : 'audio/mpeg';
                                    const b64 = await entry.async('base64');
                                    const src = 'data:' + mime + ';base64,' + b64;
                                    const el = isVideo
                                        ? { id: uid(), type: 'video', x: emuToX(g0.x), y: emuToY(g0.y), w: emuToW(g0.cx), h: emuToH(g0.cy), r: g0.rot, z: zCounter++, src, poster: '', opacity: 1 }
                                        : { id: uid(), type: 'audio', x: emuToX(g0.x), y: emuToY(g0.y), w: Math.max(120, emuToW(g0.cx)), h: 60, r: g0.rot, z: zCounter++, src, opacity: 1 };
                                    slide.elements.push(el);
                                } else {
                                    const b64 = await entry.async('base64');
                                    const src = 'data:' + imageMimeType(imgPath) + ';base64,' + b64;
                                    const el = makeImageEl(src, emuToX(g0.x), emuToY(g0.y), emuToW(g0.cx), emuToH(g0.cy));
                                    el.r = g0.rot;
                                    el.z = zCounter++;
                                    const blipFill = picNode.getElementsByTagNameNS('*', 'blipFill')[0];
                                    const sr = blipFill ? blipFill.getElementsByTagNameNS('*', 'srcRect')[0] : null;
                                    if (sr) {
                                        const l = parseInt(sr.getAttribute('l') || '0', 10) / 100000;
                                        const t = parseInt(sr.getAttribute('t') || '0', 10) / 100000;
                                        const r = parseInt(sr.getAttribute('r') || '0', 10) / 100000;
                                        const b = parseInt(sr.getAttribute('b') || '0', 10) / 100000;
                                        el.crop = { l, t, r, b };
                                    }
                                    slide.elements.push(el);
                                }
                            }
                        }
                        }
                    } else if (local === 'cxnSp') {
                        const spPr = node.getElementsByTagNameNS('*', 'spPr')[0];
                        const xfrm = spPr ? spPr.getElementsByTagNameNS('*', 'xfrm')[0] : null;
                        const off = xfrm ? xfrm.getElementsByTagNameNS('*', 'off')[0] : null;
                        const ext = xfrm ? xfrm.getElementsByTagNameNS('*', 'ext')[0] : null;
                        const rot = xfrm ? (parseInt(xfrm.getAttribute('rot') || '0', 10) / 60000) : 0;
                        const g0 = transform({ x: off ? parseInt(off.getAttribute('x') || '0', 10) : 0, y: off ? parseInt(off.getAttribute('y') || '0', 10) : 0, cx: ext ? parseInt(ext.getAttribute('cx') || '0', 10) : 0, cy: ext ? parseInt(ext.getAttribute('cy') || '0', 10) : 0, rot: rot });
                        if (off && ext) {
                            const x = emuToX(g0.x);
                            const y = emuToY(g0.y);
                            const w = Math.max(1, emuToW(g0.cx));
                            const h = Math.max(1, emuToH(g0.cy));
                            const ln = spPr ? spPr.getElementsByTagNameNS('*', 'ln')[0] : null;
                            const lineFill = ln ? ln.getElementsByTagNameNS('*', 'solidFill')[0] : null;
                            const strokeColor = resolveColor(lineFill) || '#1a1a1a';
                            const strokeW = ln ? (parseInt(ln.getAttribute('w') || '0', 10) / 914400 * 96 * scale) : 2;
                            const el = makeShapeEl('rect', x, y, w, h);
                            el.fill = 'none';
                            el.stroke = strokeColor;
                            el.strokeWidth = Math.max(1, Math.round(strokeW || 2));
                            el.r = g0.rot;
                            el.z = zCounter++;
                            slide.elements.push(el);
                        }
                    } else if (local === 'graphicFrame') {
                        const xfrm = node.getElementsByTagNameNS('*', 'xfrm')[0];
                        const off = xfrm ? xfrm.getElementsByTagNameNS('*', 'off')[0] : null;
                        const ext = xfrm ? xfrm.getElementsByTagNameNS('*', 'ext')[0] : null;
                        const g0 = transform({ x: off ? parseInt(off.getAttribute('x') || '0', 10) : 0, y: off ? parseInt(off.getAttribute('y') || '0', 10) : 0, cx: ext ? parseInt(ext.getAttribute('cx') || '0', 10) : 0, cy: ext ? parseInt(ext.getAttribute('cy') || '0', 10) : 0, rot: 0 });
                        const tbl = node.getElementsByTagNameNS('*', 'tbl')[0];
                        if (tbl && off && ext) {
                            const tblPr = tbl.getElementsByTagNameNS('*', 'tblPr')[0];
                            const firstRowAttr = tblPr ? tblPr.getAttribute('firstRow') : null;
                            const bandRowAttr = tblPr ? tblPr.getAttribute('bandRow') : null;
                            const gridCols = Array.from(tbl.getElementsByTagNameNS('*', 'gridCol'))
                                .map((g) => parseInt(g.getAttribute('w') || '0', 10))
                                .filter((w) => w > 0);
                            const directSolidFill = (node) => node ? (Array.from(node.children).find((c) => c.localName === 'solidFill') || null) : null;
                            const importedRows = [];
                            let importedFontPx = 0;
                            let bodyFontPx = 0;
                            let importedRowHEmu = 0;
                            const trs = tbl.getElementsByTagNameNS('*', 'tr');
                            let rowIdx = 0;
                            for (const tr of Array.from(trs)) {
                                importedRowHEmu += parseInt(tr.getAttribute('h') || '0', 10) || 0;
                                const tcs = tr.getElementsByTagNameNS('*', 'tc');
                                const row = [];
                                for (const tc of Array.from(tcs)) {
                                    const txBody = tc.getElementsByTagNameNS('*', 'txBody')[0];
                                    let cellHtml = '';
                                    let cellColor = '';
                                    let cellAlign = '';
                                    if (txBody) {
                                        const paragraphs = Array.from(txBody.getElementsByTagNameNS('*', 'p')).map((p) => {
                                            const pPr = p.getElementsByTagNameNS('*', 'pPr')[0];
                                            const algn = pPr ? String(pPr.getAttribute('algn') || '') : '';
                                            if (!cellAlign && algn) {
                                                if (algn === 'ctr') cellAlign = 'center';
                                                else if (algn === 'r') cellAlign = 'right';
                                                else if (algn === 'just') cellAlign = 'justify';
                                            }
                                            const rs = p.getElementsByTagNameNS('*', 'r');
                                            return Array.from(rs).map((r) => {
                                                const t = r.getElementsByTagNameNS('*', 't')[0];
                                                let html = escapeHtml(t ? t.textContent : '');
                                                const rPr = r.getElementsByTagNameNS('*', 'rPr')[0];
                                                if (rPr) {
                                                    if (rPr.getAttribute('b') === '1') html = `<b>${html}</b>`;
                                                    if (rPr.getAttribute('i') === '1') html = `<i>${html}</i>`;
                                                    if (rPr.getAttribute('u') && rPr.getAttribute('u') !== 'none') html = `<u>${html}</u>`;
                                                    const sz = parseInt(rPr.getAttribute('sz') || '0', 10);
                                                    if (sz > 0) {
                                                        const px = clamp(Math.round((sz / 100) * (96 / 72) * scale), 8, 96);
                                                        if (!importedFontPx) importedFontPx = px;
                                                        if (rowIdx > 0 && !bodyFontPx) bodyFontPx = px;
                                                    }
                                                    if (!cellColor) {
                                                        const rc = resolveColor(directSolidFill(rPr));
                                                        if (rc) cellColor = rc;
                                                    }
                                                }
                                                return html;
                                            }).join('');
                                        });
                                        cellHtml = paragraphs.filter((p, i) => p || i < paragraphs.length - 1).join('<br>');
                                    }
                                    const tcPr = tc.getElementsByTagNameNS('*', 'tcPr')[0];
                                    const fill = resolveColor(directSolidFill(tcPr)) || '';
                                    const cell = makeTableCell(cellHtml);
                                    cell.fill = fill && fill.toLowerCase() !== '#ffffff' ? fill : '';
                                    if (cellColor) cell.color = cellColor;
                                    if (cellAlign) cell.align = cellAlign;
                                    if (!cell.color && cell.fill && /^#[0-9a-f]{6}$/i.test(cell.fill)) {
                                        const r8 = parseInt(cell.fill.slice(1, 3), 16), g8 = parseInt(cell.fill.slice(3, 5), 16), b8 = parseInt(cell.fill.slice(5, 7), 16);
                                        const lum = (0.299 * r8 + 0.587 * g8 + 0.114 * b8) / 255;
                                        if (lum < 0.55) cell.color = '#ffffff';
                                    }
                                    row.push(cell);
                                }
                                importedRows.push(row);
                                rowIdx++;
                            }
                            if (importedRows.length) {
                                const maxCols = Math.max(1, importedRows.reduce((m, r) => Math.max(m, r.length), 1));
                                importedRows.forEach((r) => {
                                    while (r.length < maxCols) r.push(makeTableCell(''));
                                });
                                const frameW = emuToW(g0.cx);
                                const frameH = emuToH(g0.cy);
                                const needH = importedRowHEmu > 0 ? Math.round(emuToH(importedRowHEmu) * 1.1) : 0;
                                const el = makeTableEl(importedRows.length, maxCols, emuToX(g0.x), emuToY(g0.y), frameW, Math.max(frameH, needH));
                                el.rows = importedRows;
                                el.style = 'plain';
                                el.headerRow = firstRowAttr === '0' ? false : true;
                                el.bandedRows = bandRowAttr === '1';
                                el.fontSize = bodyFontPx || importedFontPx || 14;
                                el.cellPad = 4;
                                if (gridCols.length === maxCols) {
                                    const sumW = gridCols.reduce((a, b) => a + b, 0);
                                    if (sumW > 0) el.colWidths = gridCols.map((w) => w / sumW);
                                }
                                el.z = zCounter++;
                                slide.elements.push(el);
                            }
                        } else if (off && ext && node.getElementsByTagNameNS('*', 'chart').length) {
                            const chartEl = node.getElementsByTagNameNS('*', 'chart')[0];
                            const rid = chartEl ? (chartEl.getAttribute('r:id') || chartEl.getAttribute('r:embed')) : null;
                            const dataUrl = await chartToDataUrl(rid, emuToW(g0.cx), emuToH(g0.cy));
                            if (dataUrl) {
                                const el = makeImageEl(dataUrl, emuToX(g0.x), emuToY(g0.y), emuToW(g0.cx), emuToH(g0.cy));
                                el.z = zCounter++;
                                slide.elements.push(el);
                            } else {
                                const el = makeShapeEl('rect', emuToX(g0.x), emuToY(g0.y), emuToW(g0.cx), emuToH(g0.cy));
                                el.fill = '#f3f4f6';
                                el.stroke = '#9ca3af';
                                el.strokeWidth = 2;
                                el.z = zCounter++;
                                slide.elements.push(el);
                                const tel = makeTextEl(emuToX(g0.x) + 10, emuToY(g0.y) + 10, Math.max(10, emuToW(g0.cx) - 20), Math.max(10, emuToH(g0.cy) - 20));
                                tel.html = '<p>Chart</p>';
                                tel.fontSize = clamp(18, 8, 200);
                                tel.z = zCounter++;
                                slide.elements.push(tel);
                            }
                        }
                    }
                }
                }
                try {
                    const decorNodes = [...collectDecorShapes(masterDoc), ...collectDecorShapes(layoutDoc)];
                    if (decorNodes.length) {
                        const decorTree = document.createElementNS('http://schemas.openxmlformats.org/presentationml/2006/main', 'p:spTree');
                        for (const n of decorNodes) decorTree.appendChild(n);
                        await processContainer(decorTree, (o) => ({ x: o.x, y: o.y, cx: o.cx, cy: o.cy, rot: o.rot }));
                    }
                } catch (e) {}
                await processContainer(spTree, (o) => ({ x: o.x, y: o.y, cx: o.cx, cy: o.cy, rot: o.rot }));

                
                try {
                    const tr = slideDoc.getElementsByTagNameNS('*', 'transition')[0];
                    if (tr) {
                        const child = Array.from(tr.children)[0];
                        const name = child ? child.localName : '';
                        const map = {
                            fade: 'fade', push: 'push', wipe: 'wipe', split: 'split',
                            cover: 'cover', pull: 'uncover', uncover: 'uncover', cut: 'cut',
                            blinds: 'blinds', checker: 'checkerboard', checkerboard: 'checkerboard',
                            circle: 'shape', comb: 'comb', dissolve: 'dissolve',
                            newsflash: 'newsflash', plus: 'shape', randomBar: 'random-bars',
                            strips: 'random-bars', wedge: 'shape', wheel: 'rotate',
                            zoom: 'zoom', morph: 'morph', blinds: 'blinds',
                            random: 'random-bars'
                        };
                        const type = map[name.toLowerCase()] || 'fade';
                        const durAttr = tr.getAttribute('dur');
                        const dur = durAttr ? parseInt(durAttr, 10) / 1000 : 0.7;
                        slide.transition = { type, duration: dur > 0 ? dur : 0.7, onClick: true };
                    }
                } catch (e) {}

                if (slide.elements.length === 0) {
                    const placeholder = makeTextEl(60, 60, 840, 60);
                    placeholder.html = `<p>Slide ${pres.slides.length + 1}</p>`;
                    placeholder.fontSize = 32;
                    slide.elements.push(placeholder);
                }

                
                try {
                    const notesRel = Array.from(relsDoc ? relsDoc.getElementsByTagName('Relationship') : []).find(r => (r.getAttribute('Type') || '').endsWith('/notesSlide'));
                    let notesPath = notesRel ? notesRel.getAttribute('Target') : null;
                    if (notesPath) {
                        notesPath = resolveZipPath(notesPath, 'ppt/slides');
                        const notesXml = await zip.file(notesPath).async('string');
                        const notesDoc = new DOMParser().parseFromString(notesXml, 'application/xml');
                        const txBodies = notesDoc.getElementsByTagNameNS('*', 'txBody');
                        let notesText = '';
                        for (const tb of Array.from(txBodies)) {
                            const ps = tb.getElementsByTagNameNS('*', 'p');
                            const lines = Array.from(ps).map(p => {
                                const rs = p.getElementsByTagNameNS('*', 'r');
                                return Array.from(rs).map(r => r.getElementsByTagNameNS('*', 't')[0]?.textContent || '').join('');
                            });
                            const joined = lines.join('\n').trim();
                            if (joined) notesText += (notesText ? '\n' : '') + joined;
                        }
                        if (notesText) slide.notes = notesText;
                    }
                } catch (e) {}

                pres.slides.push(slide);
            }

            if (pres.slides.length === 0) pres.slides = [makeSlide()];

            this.presentations.unshift({ id: pres.id, title: pres.title, updatedAt: pres.updatedAt, slideCount: pres.slides.length });
            await this.saveIndex();
            await this.savePresData(pres);
            await this.openPresentation(pres.id, false);
            this.showToast(`Imported ${pres.slides.length} slides from PPTX.`);
            try { window.EmeraldHistory.action('Imported presentation from PPTX'); } catch (_) {}
        } catch (err) {
            console.error('PPTX import error:', err);
            this.showToast('Import failed: ' + (err && err.message ? err.message : err), 5000);
        }
    }


    
    
    async importPDF(file) {
        const pdfjsLib = window.pdfjsLib;
        if (!pdfjsLib) {
            this.showToast('PDF library not loaded. Import unavailable.', 5000);
            return;
        }
        
        if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
            pdfjsLib.GlobalWorkerOptions.workerSrc =
                'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        }

        this.showToast('Importing PDF…', 10000);
        try {
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            const numPages = pdf.numPages;

            const pres = makePresentation(file.name.replace(/\.pdf$/i, ''));
            pres.slides = [];

            const SCALE = 2;
            const SLIDE_W = 960;
            const SLIDE_H = 540;

            for (let pageNum = 1; pageNum <= numPages; pageNum++) {
                const page = await pdf.getPage(pageNum);
                const viewport = page.getViewport({ scale: SCALE });

                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                const ctx = canvas.getContext('2d');

                await page.render({ canvasContext: ctx, viewport: viewport }).promise;
                const dataUrl = canvas.toDataURL('image/png');

                
                const pageAspect = viewport.width / viewport.height;
                const slideAspect = SLIDE_W / SLIDE_H;
                let elW, elH;
                if (pageAspect > slideAspect) {
                    elW = SLIDE_W;
                    elH = SLIDE_W / pageAspect;
                } else {
                    elH = SLIDE_H;
                    elW = SLIDE_H * pageAspect;
                }
                const elX = (SLIDE_W - elW) / 2;
                const elY = (SLIDE_H - elH) / 2;

                const slide = makeSlide();
                const el = {
                    id: uid(),
                    type: 'image',
                    x: Math.round(elX),
                    y: Math.round(elY),
                    w: Math.round(elW),
                    h: Math.round(elH),
                    r: 0,
                    z: 1,
                    opacity: 1,
                    src: dataUrl,
                    crop: null
                };
                slide.elements.push(el);
                pres.slides.push(slide);
            }

            if (pres.slides.length === 0) pres.slides = [makeSlide()];

            this.presentations.unshift({ id: pres.id, title: pres.title, updatedAt: pres.updatedAt, slideCount: pres.slides.length });
            await this.saveIndex();
            await this.savePresData(pres);
            await this.openPresentation(pres.id, false);
            this.showToast(`Imported ${pres.slides.length} pages from PDF.`);
            try { window.EmeraldHistory.action('Imported presentation from PDF'); } catch (_) {}
        } catch (err) {
            console.error('PDF import error:', err);
            this.showToast('PDF import failed: ' + err.message, 5000);
        }
    }
}


SlidesApp.memoryStorageFallback = new Map();

document.addEventListener('DOMContentLoaded', () => {
    window.slidesApp = new SlidesApp();
    
    
    if (window.EmeraldIDBStorage && window.EmeraldIDBStorage.subscribe) {
        window.EmeraldIDBStorage.subscribe(({ key }) => {
            const app = window.slidesApp;
            if (!app || !key) return;
            if (key === 'emerald.drive.trash' || (typeof key === 'string' && key.startsWith('emerald.drive.flags.slides:'))) {
                // Trashed/restored from Drive (maybe another tab):
                // reclassify the index so welcome cards match.
                app.loadIndex().then(() => app.renderWelcomeCards()).catch(() => {});
                return;
            }
            if (key === app.PRES_INDEX_KEY) {
                // The index can arrive from the background sync after the
                // app already painted its local (possibly empty) state.
                Promise.resolve(app.ready).then(() => app.loadIndex()).then(() => {
                    if (!app.pres || !app.pres.id) app.renderWelcomeCards();
                }).catch(() => {});
                return;
            }
            if (!app.pres || !app.pres.id) return;
            if (key !== app.PRES_DATA_KEY(app.pres.id) && !(typeof key === 'string' && key.startsWith(app.PRES_DATA_KEY(app.pres.id) + '.slide.'))) return;

            app.openPresentation(app.pres.id, false);
        });
    }
});

/* EmeraldSuite live collaboration (Slides adapter). */
(function () {
    'use strict';
    if (!window.EmeraldCollab) return;
    function boot() {
        var app = window.slidesApp;
        if (!app || !app.ready || app._ecBooted) return;
        app._ecBooted = true;
        app.ready.then(function () {
            var collab = null, applying = false, needsRender = false, pumping = false, endedApplied = false;
            var origSchedule = app.scheduleSave.bind(app), origCommit = app.commitSave.bind(app);
            var ecPointer = null;
            var ecPresenceUsers = [];
            app._ecGuest = false;
            function syncRemoteSelections(users) {
                ecPresenceUsers = Array.isArray(users) ? users : [];
                var wanted = {};
                if (app.pres && ecPresenceUsers.length) {
                    var curSl = app.pres.slides && app.pres.slides[app.slideIdx];
                    var curId = curSl && curSl.id;
                    ecPresenceUsers.forEach(function (u) {
                        var p = u && u.presence;
                        if (!p || !p.selectedId) return;
                        if (curId && p.slideId && p.slideId !== curId) return;
                        var domEl = document.getElementById('el-' + p.selectedId);
                        if (!domEl) return;
                        var color = /^#[0-9a-f]{3,8}$/i.test((u && u.color) || '') ? u.color : '#2563eb';
                        var name = (u && u.name) || 'Collaborator';
                        if (wanted[p.selectedId]) wanted[p.selectedId].names.push(name);
                        else wanted[p.selectedId] = { el: domEl, color: color, names: [name] };
                    });
                }
                var nodes = document.querySelectorAll('.slide-el.collab-remote-selected');
                Array.prototype.forEach.call(nodes, function (node) {
                    var id = node.id && node.id.indexOf('el-') === 0 ? node.id.slice(3) : '';
                    var info = id && wanted[id];
                    if (!info) {
                        node.classList.remove('collab-remote-selected');
                        node.style.removeProperty('--collab-remote-color');
                        node.removeAttribute('data-collab-label');
                        delete node.dataset.collabRemoteColor;
                        return;
                    }
                    var label = info.names.join(', ');
                    if (node.dataset.collabRemoteColor !== info.color) {
                        node.dataset.collabRemoteColor = info.color;
                        node.style.setProperty('--collab-remote-color', info.color);
                    }
                    if (node.dataset.collabLabel !== label) node.dataset.collabLabel = label;
                    delete wanted[id];
                });
                Object.keys(wanted).forEach(function (id) {
                    var info = wanted[id];
                    info.el.classList.add('collab-remote-selected');
                    info.el.dataset.collabRemoteColor = info.color;
                    info.el.style.setProperty('--collab-remote-color', info.color);
                    info.el.dataset.collabLabel = info.names.join(', ');
                });
            }
            app._ecSyncRemoteSelections = function () { syncRemoteSelections(ecPresenceUsers); };
            function stateFromPres(pres) {
                if (!pres) return { title: 'Untitled Presentation', slides: {}, order: [], meta: {} };
                var meta = {}; Object.keys(pres).forEach(function (k) { if (['id', 'title', 'slides', 'updatedAt'].indexOf(k) === -1) meta[k] = JSON.parse(JSON.stringify(pres[k])); });
                var slides = {}, order = [];
                (pres.slides || []).forEach(function (sl) {
                    var base = {}; Object.keys(sl).forEach(function (k) { if (k !== 'elements') base[k] = JSON.parse(JSON.stringify(sl[k])); });
                    var elements = {}, eorder = [];
                    (sl.elements || []).forEach(function (el) { elements[el.id] = JSON.parse(JSON.stringify(el)); eorder.push(el.id); });
                    base.elements = elements; base.elementOrder = eorder; slides[sl.id] = base; order.push(sl.id);
                });
                return { title: pres.title || 'Untitled Presentation', slides: slides, order: order, meta: meta };
            }
            function syncObject(target, src, skip) {
                Object.keys(target).forEach(function (k) { if (!(k in src) && !(skip && skip[k])) delete target[k]; });
                Object.keys(src).forEach(function (k) { if (skip && skip[k]) return; target[k] = JSON.parse(JSON.stringify(src[k])); });
                return target;
            }
            function applyStateToModel(state) {
                var p = app.pres; if (!p || !state) return;
                applying = true;
                var titleEl = document.getElementById('presentationTitle');
                // Keep the title the local user is actively typing: applying a
                // remote title there would overwrite their in-progress text.
                if (!(titleEl && document.activeElement === titleEl)) p.title = state.title || 'Untitled Presentation';
                Object.keys(p).forEach(function (k) { if (['id', 'title', 'slides', 'updatedAt'].indexOf(k) === -1 && !(k in (state.meta || {}))) delete p[k]; });
                Object.keys(state.meta || {}).forEach(function (k) { p[k] = JSON.parse(JSON.stringify(state.meta[k])); });
                var oldSlides = {}; (p.slides || []).forEach(function (s) { oldSlides[s.id] = s; });
                var drag = app.drag && app.drag.id;
                var editing = app.editingId;
                var nextSlides = (state.order || []).map(function (sid) {
                    var spec = state.slides[sid]; if (!spec) return null;
                    var sl = oldSlides[sid] || {};
                    Object.keys(sl).forEach(function (k) { if (k !== 'elements' && !(k in spec)) delete sl[k]; });
                    Object.keys(spec).forEach(function (k) { if (k === 'elements' || k === 'elementOrder') return; sl[k] = JSON.parse(JSON.stringify(spec[k])); });
                    var oldEls = {}; (sl.elements || []).forEach(function (el) { oldEls[el.id] = el; });
                    var nextEls = [];
                    (spec.elementOrder || []).forEach(function (eid) {
                        var es = spec.elements && spec.elements[eid]; if (!es) return;
                        var el = oldEls[eid] || {};
                        if (eid === editing) {
                            // Text being typed locally stays under the local caret; other fields still merge.
                            var skip = { html: true, rows: spec.elements[eid] && 'rows' in spec.elements[eid] ? true : false };
                            syncObject(el, es, skip);
                        } else if (eid === drag) {
                            // Geometry belongs to the local gesture until the pointer is released.
                            var skipGeo = { x: true, y: true, w: true, h: true, rotation: true };
                            syncObject(el, es, skipGeo);
                        } else syncObject(el, es, null);
                        nextEls.push(el);
                    });
                    sl.elements = nextEls; return sl;
                }).filter(Boolean);
                p.slides = nextSlides;
                if (app.slideIdx >= p.slides.length) app.slideIdx = Math.max(0, p.slides.length - 1);
                applying = false;
            }
            function renderChrome() {
                try {
                    document.body.classList.remove('no-active-note');
                    try { app.showWelcomeScreen(false); } catch (_) {}
                    var ti = document.getElementById('presentationTitle');
                    if (ti && app.pres && document.activeElement !== ti) ti.value = app.pres.title || 'Untitled Presentation';
                } catch (_) {}
                try { app.renderSlideList(); } catch (_) {}
                try { app.updateRibbonState(); } catch (_) {}
                try { app.updateStatusBar(); } catch (_) {}
                try { app._loadPresenterNotes && app._loadPresenterNotes(); } catch (_) {}
            }
            function renderAll() {
                try {
                    var list = document.getElementById('slidesList');
                    var listScroll = list ? list.scrollTop : 0;
                    renderChrome();
                    app.renderCanvas();
                    syncRemoteSelections(ecPresenceUsers);
                    if (list && listScroll) { try { list.scrollTop = listScroll; } catch (_) {} }
                } catch (e) { console.warn('[Collab slides] render', e); }
            }
            function rebuildPres(state, presId) {
                var p = { id: presId || ('shared_' + Date.now()), title: state.title || 'Untitled Presentation', updatedAt: Date.now(), slides: [] };
                Object.keys(state.meta || {}).forEach(function (k) { p[k] = JSON.parse(JSON.stringify(state.meta[k])); });
                p.slides = (state.order || []).map(function (sid) {
                    var spec = state.slides && state.slides[sid]; if (!spec) return null;
                    var sl = {}; Object.keys(spec).forEach(function (k) { if (k !== 'elements' && k !== 'elementOrder') sl[k] = JSON.parse(JSON.stringify(spec[k])); });
                    sl.elements = (spec.elementOrder || []).map(function (eid) { return spec.elements && spec.elements[eid] ? JSON.parse(JSON.stringify(spec.elements[eid])) : null; }).filter(Boolean);
                    return sl;
                }).filter(Boolean);
                return p;
            }
            function ensureMeta(id, title, updatedAt, slideCount) {
                var meta = app.presentations.find(function (m) { return m.id === id; });
                if (!meta) { meta = { id: id, title: title, updatedAt: updatedAt || Date.now(), slideCount: slideCount || 0 }; app.presentations.unshift(meta); }
                else { meta.title = title; meta.updatedAt = updatedAt || Date.now(); meta.slideCount = slideCount || 0; }
            }
            function snapshot(state, meta) {
                if (!state) return;
                meta = meta || {};
                var preserveView = !!(meta.reconnect || meta.roleChanged || meta.ownerFinal);
                // Reconnecting mid-edit or mid-drag: merge into the existing
                // model in place and keep the live DOM/caret/gesture untouched
                // until it ends.
                if (preserveView && !meta.ownerFinal && app.pres && app.pres.id && (app.editingId || app.drag)) {
                    if (Object.prototype.hasOwnProperty.call(meta, 'isOwner')) app._ecGuest = !meta.isOwner;
                    applyStateToModel(state);
                    if (app.editingId && !modelHasElement(app.editingId)) { try { app.exitTextEditing(); } catch (_) {} }
                    renderChrome();
                    needsRender = true;
                    return;
                }
                var saved = preserveView ? {
                    slideIdx: app.slideIdx, selectedId: app.selectedId, editingId: app.editingId,
                    history: app.history, histIdx: app.histIdx
                } : null;
                if (app.editingId && (!preserveView || meta.ownerFinal)) { try { app.exitTextEditing(); } catch (_) {} }
                if (!preserveView) app.drag = null;
                var id = meta.docId || (app.pres && app.pres.id) || ('shared_' + Date.now());
                var p = rebuildPres(state, id);
                app.pres = p;
                if (Object.prototype.hasOwnProperty.call(meta, 'isOwner')) app._ecGuest = !meta.isOwner;
                if (saved) {
                    app.slideIdx = Math.max(0, Math.min(p.slides.length - 1, saved.slideIdx || 0));
                    var ids = {}; (p.slides || []).forEach(function (sl) { ids[sl.id] = 1; });
                    app.selectedId = saved.selectedId && p.slides.some(function (sl) { return sl.id === saved.selectedId || (sl.elements || []).some(function (el) { return el.id === saved.selectedId; }); }) ? saved.selectedId : null;
                    app.editingId = saved.editingId && p.slides.some(function (sl) { return (sl.elements || []).some(function (el) { return el.id === saved.editingId; }); }) ? saved.editingId : null;
                    app.history = saved.history || []; app.histIdx = typeof saved.histIdx === 'number' ? saved.histIdx : -1;
                } else {
                    app.slideIdx = 0; app.selectedId = null; app.editingId = null; app.history = []; app.histIdx = -1;
                }
                if (!app._ecGuest) ensureMeta(p.id, p.title, p.updatedAt, p.slides.length);
                renderAll();
                needsRender = false;
                endedApplied = false;
            }
            function applyActiveView() {
                var role = collab ? collab.getRole() : 'edit';
                var shared = collab ? collab.isShared() : false;
                var info = {};
                try { info = collab && collab.getRoomInfo ? collab.getRoomInfo() : {}; } catch (_) {}
                var viewOnly = shared && role !== 'edit';
                document.body.classList.toggle('ec-view-only', viewOnly);
                document.body.classList.toggle('collab-non-owner', shared && !info.isOwner);
                var leaveBtn = document.getElementById('leaveCollabBtn');
                if (leaveBtn) leaveBtn.classList.toggle('visible', !!(shared && !info.isOwner));
                var ti = document.getElementById('presentationTitle'); if (ti) ti.disabled = viewOnly;
                var fn = document.getElementById('fileModalNameInput'); if (fn) fn.disabled = viewOnly;
                if (viewOnly && app.editingId) { try { app.exitTextEditing(); } catch (_) {} }
                if (viewOnly) {
                    try { app._closePortal(false); } catch (_) {}
                    try { app.closeCustomColorPicker && app.closeCustomColorPicker(); } catch (_) {}
                    try { document.getElementById('slideTableToolbar')?.classList.remove('show'); } catch (_) {}
                    try { document.querySelectorAll('.comment-popup, .delete-modal').forEach(n => n.remove()); } catch (_) {}
                }
                try { app.updateRibbonState(); } catch (_) {}
            }
            function diffGeometry(baseEl, curEl) {
                if (!baseEl || !curEl) return false;
                return ['x', 'y', 'w', 'h', 'rotation'].some(function (k) { return JSON.stringify(baseEl[k]) !== JSON.stringify(curEl[k]); });
            }
            function modelHasElement(id) {
                if (!id || !app.pres || !app.pres.slides) return false;
                for (var i = 0; i < app.pres.slides.length; i++) {
                    var els = app.pres.slides[i].elements || [];
                    for (var j = 0; j < els.length; j++) if (els[j] && els[j].id === id) return true;
                }
                return false;
            }
            var adapter = {
                app: 'slides', apiBase: window.EMERALD_COLLAB_BASES && window.EMERALD_COLLAB_BASES.slides,
                buttonHost: document.querySelector('#mainRibbonTabs .ribbon-tabs-right') || document.querySelector('.ribbon-tabs-right'),
                canShare: function () { return !!(app.pres && app.pres.id && !app._ecGuest); },
                shareUnavailableMessage: 'Open a presentation before sharing',
                toast: function (m, k) { try { app.showToast(m); } catch (_) {} },
                getTitle: function () { return (app.pres && app.pres.title) || 'Untitled Presentation'; },
                getDocId: function () { return (app.pres && app.pres.id) || ''; },
                getState: function (base) {
                    var s = stateFromPres(app.pres);
                    if (base && collab && collab.isShared()) {
                        var drag = app.drag && app.drag.id, editing = app.editingId;
                        if (drag) {
                            var bs = null; (base.order || []).forEach(function (sid) { var ss = base.slides && base.slides[sid]; if (ss && ss.elements && ss.elements[drag]) bs = ss.elements[drag]; });
                            var cs = null; (s.order || []).forEach(function (sid) { var ss = s.slides && s.slides[sid]; if (ss && ss.elements && ss.elements[drag]) cs = ss.elements[drag]; });
                            if (bs && cs) ['x', 'y', 'w', 'h', 'rotation'].forEach(function (k) { if (k in bs) cs[k] = JSON.parse(JSON.stringify(bs[k])); else delete cs[k]; });
                        }
                        if (editing) {
                            var be = null, ce = null;
                            (base.order || []).forEach(function (sid) { var ss = base.slides && base.slides[sid]; if (ss && ss.elements && ss.elements[editing]) be = ss.elements[editing]; });
                            (s.order || []).forEach(function (sid) { var ss = s.slides && s.slides[sid]; if (ss && ss.elements && ss.elements[editing]) ce = ss.elements[editing]; });
                            if (be && ce) { if ('html' in be) ce.html = be.html; if ('rows' in be) ce.rows = JSON.parse(JSON.stringify(be.rows)); }
                        }
                    }
                    return s;
                },
                applySnapshot: function (state, meta) { snapshot(state, meta || {}); applyActiveView(); },
                applyRemote: function (ctx) {
                    if (!app.pres || !ctx.state) return;
                    applying = true;
                    try {
                        applyStateToModel(ctx.state);
                        if (app.editingId && !modelHasElement(app.editingId)) { try { app.exitTextEditing(); } catch (_) {} }
                        if (!app.drag && !app.editingId) renderAll();
                        else needsRender = true;
                        if (collab && collab.getRole() !== 'edit') applyActiveView();
                    } finally { applying = false; }
                },
                setRole: function (role) { applyActiveView(); },
                saveFinal: async function (state) {
                    endedApplied = false;
                    snapshot(state, { ownerFinal: true, isOwner: true, docId: app.pres && app.pres.id });
                    app._ecGuest = false;
                    try { await origCommit(); return true; } catch (_) { return false; }
                },
                onShareOpened: async function (meta) {
                    endedApplied = false;
                    if (!meta.isOwner) {
                        if (!app._ecGuest && app.pres) { try { await origCommit(); } catch (_) {} }
                        app._ecGuest = true;
                        try { app.showWelcomeScreen(false); } catch (_) {}
                    } else if (meta.docId && app.pres) {
                        app.pres.id = meta.docId;
                        ensureMeta(meta.docId, app.pres.title, app.pres.updatedAt, app.pres.slides.length);
                        app._ecGuest = false;
                    } else { app._ecGuest = false; }
                },
                onEnded: function (meta) {
                    if (endedApplied) return;
                    endedApplied = true;
                    meta = meta || {};
                    app._ecGuest = false; needsRender = false; applying = false;
                    document.body.classList.remove('ec-view-only', 'collab-non-owner');
                    var leaveBtn = document.getElementById('leaveCollabBtn'); if (leaveBtn) leaveBtn.classList.remove('visible');
                    var ti = document.getElementById('presentationTitle'); if (ti) ti.disabled = false;
                    var fn = document.getElementById('fileModalNameInput'); if (fn) fn.disabled = false;
                    if (meta.wasOwner) {
                        try { app.updateOwnedLinkBar(); } catch (_) {}
                        try { app.showWelcomeScreen(false); } catch (_) {}
                        try { app.updateRibbonState(); } catch (_) {}
                        return;
                    }
                    app.pres = null; app.slideIdx = 0; app.selectedId = null; app.editingId = null;
                    app.history = []; app.histIdx = -1;
                    try {
                        var canvas = document.getElementById('slideCanvas'); if (canvas) canvas.innerHTML = '';
                        var sl = document.getElementById('slidesList'); if (sl) sl.innerHTML = '';
                        if (ti) ti.value = '';
                    } catch (_) {}
                    try { app.showWelcomeScreen(true); } catch (_) {}
                },
                getPresence: function () {
                    if (!app.pres) return null;
                    var sl = app.pres.slides[app.slideIdx];
                    var data = { slideId: sl && sl.id, selectedId: app.selectedId || null };
                    if (ecPointer) {
                        var canvas = document.getElementById('slideCanvas');
                        if (canvas) {
                            var cr = canvas.getBoundingClientRect();
                            if (cr.width > 0 && cr.height > 0) {
                                // Normalize against the sender's rendered slide so
                                // every collaborator maps the pointer to the same
                                // spot on their own scaled/positioned canvas.
                                data.mouse = {
                                    nx: Math.round(((ecPointer.x - cr.left) / cr.width) * 100000) / 100000,
                                    ny: Math.round(((ecPointer.y - cr.top) / cr.height) * 100000) / 100000
                                };
                            }
                        }
                    }
                    return data;
                },
                getCursorRect: function (p) {
                    if (!p) return null;
                    if (p.mouse && typeof p.mouse.nx === 'number' && typeof p.mouse.ny === 'number') {
                        if (p.mouse.nx < -0.05 || p.mouse.nx > 1.05 || p.mouse.ny < -0.05 || p.mouse.ny > 1.05) return null;
                        var curSl = app.pres && app.pres.slides && app.pres.slides[app.slideIdx];
                        if (p.slideId && curSl && p.slideId !== curSl.id) return null;
                        var canvas = document.getElementById('slideCanvas');
                        if (!canvas) return null;
                        var cr = canvas.getBoundingClientRect();
                        if (cr.width <= 0 || cr.height <= 0) return null;
                        return {
                            x: cr.left + p.mouse.nx * cr.width,
                            y: cr.top + p.mouse.ny * cr.height,
                            kind: 'pointer'
                        };
                    }
                    // Compatibility with older clients that sent raw viewport coords.
                    if (p.mouse && typeof p.mouse.x === 'number' && typeof p.mouse.y === 'number') {
                        return { x: p.mouse.x, y: p.mouse.y, kind: 'pointer' };
                    }
                    return null;
                },
                syncPresence: function (list) { syncRemoteSelections(list); }
            };
            collab = window.EmeraldCollab.mount(adapter);
            if (!collab) return;
            app.scheduleSave = function () {
                if (collab && collab.isShared() && !applying && collab.canEdit()) {
                    try { collab.refresh(); } catch (_) {}
                }
                if (app._ecGuest) return;
                return origSchedule();
            };
            app.commitSave = function () { if (app._ecGuest) return Promise.resolve(); return origCommit(); };
            var ti = document.getElementById('presentationTitle');
            if (ti) ti.addEventListener('input', function () { if (!applying && collab.isShared()) collab.refresh(); });
            document.addEventListener('input', function (e) { if (!applying && collab.isShared() && e.target && e.target.closest && e.target.closest('#slideCanvas')) collab.refresh(); }, true);
            function isViewer() { return !!(collab && collab.isShared() && collab.getRole() !== 'edit'); }
            function inEditableSurface(t) {
                return !!(t && t.closest && (t.closest('#slideCanvas') || t.closest('#slideTableToolbar') || t.closest('.text-content') || t.closest('td,th') || t.id === 'presentationTitle'));
            }
            document.addEventListener('pointerdown', function (e) {
                if (isViewer() && e.target && e.target.closest && e.target.closest('#slideCanvas')) { e.preventDefault(); e.stopPropagation(); }
            }, true);
            document.addEventListener('dragstart', function (e) {
                if (isViewer() && e.target && e.target.closest && (e.target.closest('#slideCanvas') || e.target.closest('#slidesList .slide-thumb-item'))) { e.preventDefault(); e.stopPropagation(); }
            }, true);
            document.addEventListener('contextmenu', function (e) {
                if (isViewer() && e.target && e.target.closest && e.target.closest('#slideCanvas')) { e.preventDefault(); e.stopPropagation(); }
            }, true);
            document.addEventListener('beforeinput', function (e) { if (isViewer() && inEditableSurface(e.target)) { e.preventDefault(); e.stopPropagation(); } }, true);
            document.addEventListener('paste', function (e) { if (isViewer() && inEditableSurface(e.target)) { e.preventDefault(); e.stopPropagation(); } }, true);
            document.addEventListener('cut', function (e) { if (isViewer() && inEditableSurface(e.target)) { e.preventDefault(); e.stopPropagation(); } }, true);
            document.addEventListener('drop', function (e) { if (isViewer() && inEditableSurface(e.target)) { e.preventDefault(); e.stopPropagation(); } }, true);
            document.addEventListener('keydown', function (e) {
                if (!isViewer()) return;
                var t = e.target;
                var typing = !!(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable));
                if (typing) { e.preventDefault(); e.stopPropagation(); return; }
                var k = e.key || '';
                if (e.ctrlKey || e.metaKey) {
                    if (/^(z|y|x|v|d|b|i|u|m|k|s|p|f)$/i.test(k)) { e.preventDefault(); e.stopPropagation(); }
                    return;
                }
                if (e.altKey) { e.preventDefault(); e.stopPropagation(); return; }
                if (k === 'Backspace' || k === 'Delete' || k === 'Enter' || k === 'Tab') { e.preventDefault(); e.stopPropagation(); return; }
                if (k.length === 1) { e.preventDefault(); e.stopPropagation(); }
            }, true);
            document.addEventListener('click', function (e) {
                if (!collab.isShared()) return;
                var t = e.target; if (!t || !t.closest) return;
                if (t.closest('#ec-share-btn') || t.closest('.ec-modal')) return;
                if (!isViewer()) return;
                if (t.closest('#presentFromStartBtn, #presentFromCurrentBtn, #copyBtn, #fileExportPptxBigBtn, #fileExportPdfBigBtn, #zoomFitBtn, #zoom100Btn, #zoomInBtn2, #zoomOutBtn2, #viewNormalBtn, #viewSorterBtn, #viewNotesBtn, #immersiveReaderBtn, #toggleRulersBtn, #toggleGuidesBtn, #animationPaneBtn')) return;
                if (t.closest('.ribbon-tab')) return;
                if (t.closest('.ribbon-panel:not([data-panel="view"]):not([data-panel="file"])') || t.closest('.ms-dropdown-menu') || t.closest('.comment-popup .comment-popup-actions') || t.closest('.comment-modal .btn.primary') || t.closest('.ribbon-btn, .ms-dropdown-item, .color-swatch, #slideTableToolbar button, #slideTableToolbar input, #slideTableToolbar select')) {
                    e.preventDefault(); e.stopPropagation();
                }
            }, true);
            document.addEventListener('pointermove', function (e) { ecPointer = { x: e.clientX, y: e.clientY }; if (collab.isShared()) collab.notifyPresence(); }, { passive: true });
            document.addEventListener('pointerleave', function () { ecPointer = null; if (collab.isShared()) collab.notifyPresence(); });
            document.addEventListener('pointercancel', function () { ecPointer = null; if (collab.isShared()) collab.notifyPresence(); });
            window.addEventListener('blur', function () { ecPointer = null; if (collab.isShared()) collab.notifyPresence(); });
            document.addEventListener('pointerup', function () { if (collab.isShared()) collab.notifyPresence(); }, true);
            document.addEventListener('keyup', function () { if (collab.isShared()) collab.notifyPresence(); }, true);
            document.addEventListener('selectionchange', function () { if (collab.isShared()) collab.notifyPresence(); });
            document.addEventListener('click', function () { if (collab.isShared()) collab.notifyPresence(); }, true);
            if (!pumping) { pumping = true; setInterval(function () { if (collab && collab.isShared() && needsRender && !app.drag && !app.editingId) { needsRender = false; renderAll(); } }, 180); }
            app._ecCollab = collab;
            function syncWelcomeCollab() {
                try { app.syncSlidesWelcomeCollabState(); } catch (_) {}
            }
            // Keep the welcome cards/live dots in step with durable collab
            // records and rooms active in other tabs. Live entries expire
            // after a short TTL, so re-check without repainting needlessly.
            window.addEventListener('storage', function (e) {
                var key = e && e.key;
                if (!key || (key.indexOf('emerald.collab.live.slides.') !== 0 &&
                             key.indexOf('emerald.collab.share.slides.') !== 0 &&
                             key.indexOf('emerald.collab.member.slides.') !== 0)) return;
                syncWelcomeCollab();
            });
            window.addEventListener('emerald-auth-changed', syncWelcomeCollab);
            setInterval(syncWelcomeCollab, 5000);
            syncWelcomeCollab();
        }).catch(function (e) { console.warn('[Collab slides] boot', e); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
