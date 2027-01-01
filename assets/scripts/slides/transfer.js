'use strict';
SlidesApp.prototype.exportPPTX = async function(returnBlob) {
        if (!this.pres) return;
        try { await window.loadScriptOnce('pptxgenjs', 'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js', ''); } catch (e) {}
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

            this.showToast('Export failed: ' + err.message, 5000);
        }
    };

SlidesApp.prototype.exportPDF = async function() {
        if (!this.pres) return;

        try { await Promise.all([window.loadScriptOnce('jspdf', 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', 'sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk'), window.loadScriptOnce('html2canvas', 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js', '')]); } catch (e) {}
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

            this.showToast('PDF export failed: ' + err.message, 5000);
        }
    };

SlidesApp.prototype.importPPTX = async function(file) {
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

            this.showToast('Import failed: ' + (err && err.message ? err.message : err), 5000);
        }
    };

SlidesApp.prototype.importPDF = async function(file) {
        try { await window.loadScriptOnce('pdfjs', 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', 'sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e'); } catch (e) {}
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

            this.showToast('PDF import failed: ' + err.message, 5000);
        }
    };
