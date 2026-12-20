

window.addEventListener('error', e => { (window.__errs = window.__errs || []).push('E: ' + e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno); });
window.addEventListener('unhandledrejection', e => { (window.__errs = window.__errs || []).push('R: ' + (e.reason && e.reason.message ? e.reason.message : e.reason)); });
(() => {
'use strict';

const MAX_ROWS = 1000000;
const MAX_COLS = 1000000;

const GRID_INIT = 100;
const GRID_STEP = 100;
const DEF = { rowH: 22, colW: 88, headerH: 22, fontPt: 11, fontFamily: 'Calibri' };
const GRID_COLOR = '#dfe1e5';
const SEL_COLOR = '#239a4d';
const HDR_BORDER = '#cfd2d6';
const HDR_TXT = '#5f6368';
const SERIES_COLORS = ['#217346', '#b75d0b', '#8b5e83', '#0f7c85', '#a4262c', '#5c5cb8', '#7a7564', '#c239b3', '#4f6bed', '#986f0b'];

const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const uid = () => 'id' + Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(36)).join('').slice(0, 9);
const key = (r, c) => r + ',' + c;

const escapeHtml = s => String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const $ = sel => document.querySelector(sel);
const nowTs = () => Date.now();
const deepClone = obj => (typeof structuredClone === 'function' ? structuredClone(obj) : JSON.parse(JSON.stringify(obj)));
const isPlainObj = v => v && typeof v === 'object' && !Array.isArray(v);
const normText = s => String(s == null ? '' : s).toLowerCase();

function colName(c) {
  let s = ''; c = c + 1;
  while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = (c - m - 1) / 26; }
  return s;
}
function colIndex(name) {
  let n = 0; const up = name.toUpperCase();
  for (let i = 0; i < up.length; i++) n = n * 26 + (up.charCodeAt(i) - 64);
  return n - 1;
}
const addr = (r, c) => colName(c) + (r + 1);
const addrAbs = (r, c) => '$' + colName(c) + '$' + (r + 1);
function parseAddr(text) {
  const m = /^\s*\$?([A-Za-z]{1,3})\$?(\d{1,7})\s*$/.exec(text);
  if (!m) return null;
  const c = colIndex(m[1]), r = parseInt(m[2], 10) - 1;
  if (r < 0 || r >= MAX_ROWS || c < 0 || c >= MAX_COLS) return null;
  return { r, c };
}
function normRange(r1, c1, r2, c2) {
  return { r1: Math.min(r1, r2), c1: Math.min(c1, c2), r2: Math.max(r1, r2), c2: Math.max(c1, c2) };
}
function debounce(fn, ms) { let t = 0; const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; d.cancel = () => clearTimeout(t); return d; }
function rafThrottle(fn) {
  let q = false, args = null;
  return (...a) => { args = a; if (!q) { q = true; requestAnimationFrame(() => { q = false; fn(...args); }); } };
}
function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
function fmtTime(ts) { const d = new Date(ts); return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
function cmpNum(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

const COMMENT_ICON_PATH = 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z';
const ICONS = {
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  cut: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  paste: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
  brush: '<rect x="3" y="3" width="14" height="6" rx="1.5"/><path d="M17 6h2.5a1.5 1.5 0 0 1 1.5 1.5V12a2 2 0 0 1-2 2h-5v3"/><rect x="11.5" y="17" width="5" height="5" rx="1"/>',
  bold: '<path d="M7 4h7a3.5 3.5 0 0 1 0 7H7zM7 11h8a4 4 0 0 1 0 8H7z"/>',
  italic: '<path d="M19 4h-9M14 20H5M15 4 9 20"/>',
  underline: '<path d="M6 4v6a6 6 0 0 0 12 0V4"/><path d="M4 21h16"/>',
  underline2: '<path d="M6 4v6a6 6 0 0 0 12 0V4"/><path d="M4 18h16M4 21.5h16"/>',
  strike: '<path d="M16 4H9a3 3 0 0 0-2.8 4M14 12a4 4 0 0 1 0 8H6"/><path d="M4 12h16"/>',
  alignLeft: '<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="10" x2="17" y2="10"/><line x1="3" y1="14" x2="21" y2="14"/><line x1="3" y1="18" x2="17" y2="18"/>',
  alignCenter: '<line x1="3" y1="6" x2="21" y2="6"/><line x1="6" y1="10" x2="18" y2="10"/><line x1="3" y1="14" x2="21" y2="14"/><line x1="6" y1="18" x2="18" y2="18"/>',
  alignRight: '<line x1="3" y1="6" x2="21" y2="6"/><line x1="7" y1="10" x2="21" y2="10"/><line x1="3" y1="14" x2="21" y2="14"/><line x1="7" y1="18" x2="21" y2="18"/>',
  alignTop: '<line x1="6" y1="3" x2="6" y2="17"/><line x1="10" y1="3" x2="10" y2="21"/><line x1="14" y1="3" x2="14" y2="17"/><line x1="18" y1="3" x2="18" y2="21"/>',
  alignMiddle: '<line x1="6" y1="8" x2="6" y2="16"/><line x1="10" y1="5" x2="10" y2="19"/><line x1="14" y1="8" x2="14" y2="16"/><line x1="18" y1="5" x2="18" y2="19"/>',
  alignBottom: '<line x1="6" y1="7" x2="6" y2="21"/><line x1="10" y1="3" x2="10" y2="21"/><line x1="14" y1="7" x2="14" y2="21"/><line x1="18" y1="3" x2="18" y2="21"/>',
  wrap: '<path d="M4 6h16M4 12h12a3 3 0 0 1 0 6h-4M10 15l-3 3 3 3"/>',
  merge: '<rect x="3" y="6" width="7" height="12" rx="1.5"/><rect x="14" y="6" width="7" height="12" rx="1.5"/><path d="M11.5 12h1"/>',
  unmerge: '<rect x="3" y="6" width="8" height="12" rx="1.5"/><rect x="13" y="6" width="8" height="12" rx="1.5"/>',
  currency: '<path d="M12 3v18M16.5 7.2C15.6 6 14 5.4 12 5.4c-2.4 0-4.2 1.1-4.2 2.8 0 3.6 8.4 1.7 8.4 5.3 0 1.8-1.8 2.9-4.2 2.9-2 0-3.6-.7-4.5-1.9"/>',
  percent: '<path d="M19 5 5 19"/><circle cx="6.8" cy="6.8" r="2.3"/><circle cx="17.2" cy="17.2" r="2.3"/>',
  comma: '<ellipse cx="6.6" cy="10.4" rx="2.3" ry="6.4"/><ellipse cx="14" cy="10.4" rx="2.3" ry="6.4"/><path d="M19.8 13.6c0 3.2-1.5 5.1-4.5 6.2"/>',
  numfmt: '<path d="M9.2 3.5 7.2 20.5M15.6 3.5l-2 17M3.4 8.8h17.2M2.8 15.4h17.2"/><circle cx="20.2" cy="20.2" r="1.5" fill="currentColor" stroke="none"/>',
  decInc: '<circle cx="4.3" cy="16.9" r="1.25" fill="currentColor" stroke="none"/><ellipse cx="9.8" cy="10.7" rx="2.4" ry="7.4"/><path d="M14.2 10.7h5.8m-2.9-2.9L20.1 10.7l-2.9 2.9"/>',
  decDec: '<circle cx="19.7" cy="16.9" r="1.25" fill="currentColor" stroke="none"/><ellipse cx="14.2" cy="10.7" rx="2.4" ry="7.4"/><path d="M9.8 10.7H4m2.9-2.9L4 10.7l2.9 2.9"/>',
  sum: '<path d="M17.5 5.5H7l6 6.5-6 6.5h10.5"/>',
  clear: '<path d="m7 21-4.6-4.6a1 1 0 0 1 0-1.4l9.6-9.6a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L13 21"/><path d="M22 21H7M5.5 11l8 8"/>',
  sortAsc: '<path d="M12 19V5M6 11l6-6 6 6M4 21h7"/>',
  sortDesc: '<path d="M12 5v14M6 13l6 6 6-6M4 3h7"/>',
  sort: '<path d="M8 5v14M4 9l4-4 4 4M16 19V5M12 15l4 4 4-4"/>',
  filter: '<path d="M3 5h18l-7 8v5.5L10 21v-8z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.7-4.7"/>',
  replace: '<path d="M4 7h13l-4-4M20 17H7l4 4"/>',
  arrowRight: '<path d="M4 12h14M13 6l6 6-6 6"/>',
  chartCol: '<path d="M4 3v16.5H20"/><rect x="7" y="13" width="3.5" height="6" rx="1"/><rect x="12" y="9" width="3.5" height="10" rx="1"/><rect x="17" y="5" width="3.5" height="14" rx="1"/>',
  chartBar: '<path d="M4 3v17h17"/><rect x="6" y="5.5" width="12" height="3.5" rx="1"/><rect x="6" y="10.5" width="8" height="3.5" rx="1"/><rect x="6" y="15.5" width="10.5" height="3.5" rx="1"/>',
  chartLine: '<path d="M4 3v17h17"/><path d="m7 16 3.5-4.5 3 2.5L18 8"/><circle cx="7" cy="16" r="1.3"/><circle cx="18" cy="8" r="1.3"/>',
  chartPie: '<path d="M12 3.2a8.8 8.8 0 1 0 8.8 8.8H12z"/><path d="M14.6 1.4a1 1 0 0 1 1.4 1.4l-3 3a1 1 0 0 1-1.4-1.4z"/>',
  chartScatter: '<path d="M4 3v17h17"/><circle cx="8" cy="15" r="1.5"/><circle cx="11.5" cy="10.5" r="1.5"/><circle cx="15.5" cy="13.5" r="1.5"/><circle cx="18.5" cy="6.5" r="1.5"/>',
  chartPlus: '<path d="M4 3v17h16"/><path d="m7 15.5 3.5-4.5 3 2.5 3-3.5"/><path d="M20.5 2v5M18 4.5h5"/>',
  crosshair: '<circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  rowInsert: '<path d="M3 5h18M3 19h18"/><rect x="3" y="9" width="18" height="6" rx="1" fill="currentColor" stroke="none" opacity=".25"/><path d="M12 8.5v7M8.5 12h7"/>',
  rowDelete: '<path d="M3 5h18M3 19h18"/><rect x="3" y="9" width="18" height="6" rx="1" fill="currentColor" stroke="none" opacity=".25"/><path d="m9 9.5 6 5M15 9.5l-6 5"/>',
  colInsert: '<path d="M5 3v18M19 3v18"/><rect x="9" y="3" width="6" height="18" rx="1" fill="currentColor" stroke="none" opacity=".25"/><path d="M8.5 12h7M12 8.5v7"/>',
  colDelete: '<path d="M5 3v18M19 3v18"/><rect x="9" y="3" width="6" height="18" rx="1" fill="currentColor" stroke="none" opacity=".25"/><path d="m9.5 9 5 6M14.5 9l-5 6"/>',
  plusSheet: '<rect x="3" y="8" width="14" height="12.5" rx="1.5"/><path d="M5.5 8V5A1.6 1.6 0 0 1 7.1 3.4H15"/><path d="M17.5 13.5h6M20.5 10.5v6"/><path d="M6.5 12h7M6.5 15.5h7" opacity=".55"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  print: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  zoomIn: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>',
  zoomOut: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/>',
  zoom100: '<circle cx="12" cy="12" r="9"/><path d="M9 11h6M9 14h6"/>',
  fitWindow: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  borders: '<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M12 4v16M4 12h16" stroke-dasharray="2 2"/>',
  grid: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 9.3h18M3 14.6h18M9 4v16M15 4v16"/>',
  fx: '<path d="M13.9 5.3c-.9-.9-2.4-.8-3.1.3-.3.5-.5 1.1-.5 1.7v10.2M8.3 9.9h5.8"/><path d="m14.9 11.2 5.3 6.2M20.2 11.2l-5.3 6.2"/>',
  lineHead: '<path d="M4 5h16M4 10h16M4 15h11M4 20h8"/>',
  headerCells: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 9h18"/>',
  fxBar: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="7" y1="12" x2="17" y2="12"/>',
  sigma: '<path d="M17 5H7l6.5 7L7 19h10"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 9h18M9 4v16"/>',
  dedupe: '<rect x="3" y="3" width="12" height="12" rx="1.5"/><rect x="9" y="9" width="12" height="12" rx="1.5"/><path d="m12.5 12.5 5 5M17.5 12.5l-5 5"/>',
  split: '<path d="M3 12h5M8 12l4-5h3M8 12l4 5h3M18 4v5M18 15v5"/>',
  check: '<path d="m4 12.5 5 5L20 6.5"/>',
  unresolve: '<path d="M3 4v6h6"/><path d="M3.6 10a9 9 0 1 1-.1 5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  chevDown: '<path d="m6 9 6 6 6-6"/>',
  chevRight: '<path d="m9 6 6 6-6 6"/>',
  chevLeft: '<path d="m15 6-6 6 6 6"/>',
  chevUp: '<path d="m18 15-6-6-6 6"/>',
  chevsLeft: '<path d="m11 17-5-5 5-5M18 17l-5-5 5-5"/>',
  chevsRight: '<path d="m13 17 5-5-5-5M6 17l5-5-5-5"/>',
  arrowLeft: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  trash: '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/>',
  pencil: '<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7L11 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.2 9a2.9 2.9 0 0 1 5.6 1c0 1.8-2.8 2.2-2.8 4"/><path d="M12 17.5v.5"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  validate: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.7 2.7L16.5 9"/>',
  nameBox: '<path d="M4 5h13a3 3 0 0 1 0 6H4z"/><path d="M20 13H7a3 3 0 0 0 0 6h13z" stroke-dasharray="2.5 2"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  tag: '<path d="M12 2H2v10l9.3 9.3a2 2 0 0 0 2.8 0l7.2-7.2a2 2 0 0 0 0-2.8z"/><circle cx="7" cy="7" r="1.3"/>',
  dots: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  calculate: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h.01M16 19h.01"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  styles: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 17.5h7M17.5 14v7"/>',
  palette: '<path d="M12 2a10 10 0 1 0 0 20c1.2 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.2 0-1.1.9-2 2-2H18a4 4 0 0 0 4-4c0-5.5-4.5-10-10-10z"/><circle cx="7.5" cy="10.5" r="0.5" fill="currentColor"/><circle cx="12" cy="7.5" r="0.5" fill="currentColor"/><circle cx="16.5" cy="10.5" r="0.5" fill="currentColor"/>',
  import: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  export: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  pdf: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 16v-4h1.5a1.5 1.5 0 0 1 0 3H8M13 16v-4h1a2 2 0 0 1 2 2s0 2-2 2z" stroke-width="1.2"/>',
  csv: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13.5h8M8 17h5"/><path d="M8 10h2.5"/>',
  xlsx: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M6.5 12h11M6.5 16h11M10 12v8M14.2 12v8"/>',
  selectAll: '<rect x="4" y="4" width="16" height="16" rx="1.5" stroke-dasharray="3 2"/><path d="m8.5 12.5 2.5 2.5 5-5"/>',
  fontColor: '<path d="m7.2 16.5 3.9-10.6h1.8l3.9 10.6M8.9 12.7h6.2"/><rect x="4" y="19" width="16" height="3" rx="1" fill="currentColor" stroke="none"/>',
  dup: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 4H5a2 2 0 0 0-2 2v11"/><path d="M14.5 11v7M11 14.5h7"/>',
  eyeOff: '<path d="M2 12s3.5-7 10-7c2 0 3.8.6 5.3 1.5M22 12s-3.5 7-10 7c-2 0-3.8-.6-5.3-1.5"/><path d="M4 4l16 16"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>',
  text: '<path d="M4 7V5h16v2M9 5v14M7 19h4"/>',
  datamodel: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7"/>',
  auditPrec: '<rect x="3" y="9" width="7" height="6" rx="1"/><rect x="15" y="9" width="7" height="6" rx="1"/><path d="M10 12h5"/><path d="m13 9.5 2.5 2.5-2.5 2.5"/>',
  auditDep: '<rect x="2" y="9" width="7" height="6" rx="1"/><rect x="14" y="9" width="7" height="6" rx="1"/><path d="M9 12h5"/><path d="m12 9.5 2.5 2.5-2.5 2.5"/>',
  comment: '<path d="' + COMMENT_ICON_PATH + '"/>',
  commentRibbon: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
  reply: '<path d="M9 14 4 9l5-5"/><path d="M4 9h9a7 7 0 0 1 7 7v4"/>',
  auditAll: '<circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="5.5" r="2.2"/><circle cx="12" cy="18.5" r="2.2"/><circle cx="19" cy="12" r="2.2"/><path d="M7 11l3.2-4M7 13l3.2 4M14.2 6.5 17 10M14.2 17.5 17 14"/>',
  gauge: '<path d="M5 19a9 9 0 1 1 14 0"/><path d="M12 13l3.5-3.5"/><circle cx="12" cy="13" r="1.4"/><path d="M8 19h8"/>',
  history: '<path d="M3.5 12a8.5 8.5 0 1 1 2.5 6"/><path d="M3.5 12H1.8M3.5 12l1.8-2.2"/><path d="M12 7.5V12l3 2"/>',
  command: '<path d="M9 9h6v6H9z"/><path d="M9 9H7.5A2.25 2.25 0 1 1 9.75 6.75V9zM15 9h1.5A2.25 2.25 0 1 0 14.25 6.75V9zM9 15H7.5a2.25 2.25 0 1 0 2.25 2.25V15zM15 15h1.5a2.25 2.25 0 1 1-2.25 2.25V15z"/>',
  sparkle: '<path d="M12 4.5 13.6 9l4.4 1.6-4.4 1.6L12 16.7l-1.6-4.5L6 10.6 10.4 9z"/><path d="m18.6 15.4.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z"/>'
};
function icon(name, cls) {
  const p = ICONS[name] || ICONS.dots;
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="' + (cls || '') + '">' + p + '</svg>';
}

function borderIcon(edges, style) {
  const X0 = 3.5, Y0 = 5, X1 = 20.5, Y1 = 19, MX = 12, MY = 12;
  let g = '<rect x="' + X0 + '" y="' + Y0 + '" width="' + (X1 - X0) + '" height="' + (Y1 - Y0) + '" rx="1" stroke-dasharray="1.5 1.6" opacity=".38"/>' +
          '<path d="M' + MX + ' ' + Y0 + 'v' + (Y1 - Y0) + 'M' + X0 + ' ' + MY + 'h' + (X1 - X0) + '" stroke-dasharray="1.5 1.6" opacity=".38"/>';
  if (style === 'none') return g + '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11" stroke-width="1.6" opacity=".75"/>';
  const put = d => '<path d="' + d + '" stroke-width="' + (style === 'thick' ? 3.2 : style === 'medium' ? 2.2 : 1.5) + '" stroke-linecap="butt"/>';
  let s = '';
  if (style === 'double') {
    const o = 1.7;
    if (edges.includes('t')) s += put('M' + X0 + ' ' + (Y0 - o) + 'h' + (X1 - X0)) + put('M' + X0 + ' ' + (Y0 + o) + 'h' + (X1 - X0));
    if (edges.includes('b')) s += put('M' + X0 + ' ' + (Y1 - o) + 'h' + (X1 - X0)) + put('M' + X0 + ' ' + (Y1 + o) + 'h' + (X1 - X0));
    if (edges.includes('l')) s += put('M' + (X0 - o) + ' ' + Y0 + 'v' + (Y1 - Y0)) + put('M' + (X0 + o) + ' ' + Y0 + 'v' + (Y1 - Y0));
    if (edges.includes('r')) s += put('M' + (X1 - o) + ' ' + Y0 + 'v' + (Y1 - Y0)) + put('M' + (X1 + o) + ' ' + Y0 + 'v' + (Y1 - Y0));
  } else {
    if (edges.includes('t')) s += put('M' + X0 + ' ' + Y0 + 'h' + (X1 - X0));
    if (edges.includes('b')) s += put('M' + X0 + ' ' + Y1 + 'h' + (X1 - X0));
    if (edges.includes('l')) s += put('M' + X0 + ' ' + Y0 + 'v' + (Y1 - Y0));
    if (edges.includes('r')) s += put('M' + X1 + ' ' + Y0 + 'v' + (Y1 - Y0));
  }
  return g + s;
}
ICONS.bdAll = borderIcon('trbl', 'thin');
ICONS.bdOut = borderIcon('trbl', 'medium');
ICONS.bdThick = borderIcon('trbl', 'thick');
ICONS.bdTop = borderIcon('t', 'thin');
ICONS.bdBottom = borderIcon('b', 'thin');
ICONS.bdDblBottom = borderIcon('b', 'double');
ICONS.bdLeft = borderIcon('l', 'thin');
ICONS.bdRight = borderIcon('r', 'thin');
ICONS.bdNone = borderIcon('', 'none');
function setIcon(elm, name) { if (elm) elm.innerHTML = icon(name); }

const IO = (() => {
  // Workbooks live in the shared Suite storage (one key per workbook:
  // `emerald.sheets.workbook.<id>`) exactly like Notes, Docs and Slides.
  // There is no separate local Sheets database; the shared store already
  // caches locally in IndexedDB and syncs to the account.
  const SHARED_PREFIX = 'emerald.sheets.workbook.';
  const SHARED_RECENT_KEY = 'emerald.sheets.recent';
  const SHARED_INDEX_KEY = 'emerald.sheets.index';

  function sharedStorage() {
    return window.EmeraldIDBStorage || null;
  }
  async function sharedTombstoned(id) {
    const s = sharedStorage();
    if (!s || typeof s.getSyncMeta !== 'function') return false;
    try {
      const meta = await s.getSyncMeta();
      return !!(meta && meta.deleted && Number(meta.deleted[SHARED_PREFIX + id]) > 0);
    } catch (_) {
      return false;
    }
  }
  async function loadSharedDoc(id) {
    const s = sharedStorage();
    if (!s || !s.getJSON) return null;
    try {
      const doc = await s.getJSON(SHARED_PREFIX + id);
      return doc && typeof doc === 'object' ? doc : null;
    } catch (_) {
      return null;
    }
  }
  // Lightweight workbook index ({id,title,updatedAt}[]) so workbook lists
  // can show lazy (not yet downloaded) workbooks without fetching them.
  async function readSharedIndex() {
    const s = sharedStorage();
    if (!s || !s.getJSON) return [];
    try {
      const ix = await s.getJSON(SHARED_INDEX_KEY, undefined, { noFetch: true });
      return Array.isArray(ix) ? ix : [];
    } catch (_) { return []; }
  }
  async function updateSharedIndex(id, doc) {
    const s = sharedStorage();
    if (!s || !s.setJSON || !id) return;
    try {
      const ix = await readSharedIndex();
      const rec = { id: String(id), title: (doc && doc.data && doc.data.title) || '', updatedAt: Number(doc && doc.savedAt) || 0 };
      const at = ix.findIndex(r => r && String(r.id) === String(id));
      if (at >= 0) ix[at] = rec; else ix.push(rec);
      await s.setJSON(SHARED_INDEX_KEY, ix);
    } catch (_) {}
  }
  async function removeFromSharedIndex(id) {
    const s = sharedStorage();
    if (!s || !s.setJSON || !id) return;
    try {
      const ix = await readSharedIndex();
      const next = ix.filter(r => r && String(r.id) !== String(id));
      if (next.length !== ix.length) await s.setJSON(SHARED_INDEX_KEY, next);
    } catch (_) {}
  }

  async function saveDoc(id, doc) {
    const s = sharedStorage();
    if (!s || !s.setJSON) throw new Error('Browser storage is unavailable.');
    await s.setJSON(SHARED_PREFIX + id, doc);
    await updateSharedIndex(id, doc);
    return true;
  }
  async function loadDoc(id) {
    if (!id) return null;
    if (await sharedTombstoned(id)) return null;
    return loadSharedDoc(id);
  }
  // Drive trash state for workbooks, as a map of bare id -> true. Legacy
  // shared trash map is the base; per-file Drive flags
  // (`emerald.drive.flags.sheets:<id>`) are authoritative (a restore
  // writes trashed:false there, hiding stale map entries).
  async function driveTrashIds() {
    const out = Object.create(null);
    const s = sharedStorage();
    if (!s || !s.getJSON) return out;
    try {
      const map = await s.getJSON('emerald.drive.trash');
      if (map && typeof map === 'object' && !Array.isArray(map)) {
        Object.keys(map).forEach(k => {
          if (k.indexOf('sheets:') === 0) out[k.slice('sheets:'.length)] = true;
        });
      }
    } catch (_) {}
    if (typeof s.listKeys === 'function') {
      try {
        const flagPrefix = 'emerald.drive.flags.sheets:';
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
  // Move a workbook to Drive Trash (legacy map + per-file flag). The
  // workbook record and its index entry stay untouched for Drive
  // preview/restore. Returns false when sync storage is unavailable
  // (callers then fall back to deleteDoc's permanent delete).
  async function trashDoc(id) {
    const s = sharedStorage();
    if (!s || !s.setJSON || !id) return false;
    try {
      const ts = Date.now();
      const key = 'sheets:' + id;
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
  async function deleteDoc(id) {
    const s = sharedStorage();
    if (s && typeof s.delete === 'function') {
      try { await s.delete(SHARED_PREFIX + id); } catch (_) {}
    }
    await removeFromSharedIndex(id);
    return true;
  }
  async function allDocs() {
    const s = sharedStorage();
    const byId = new Map();
    if (s && typeof s.listKeys === 'function' && s.getJSON) {
      try {
        const keys = await s.listKeys();
        const ids = keys.filter(k => typeof k === 'string' && k.startsWith(SHARED_PREFIX))
          .map(k => k.slice(SHARED_PREFIX.length));
        const fetched = await Promise.all(ids.map(async (id) => {
          try { return { id, doc: await s.getJSON(SHARED_PREFIX + id, undefined, { noFetch: true }) }; } catch (_) { return null; }
        }));
        fetched.forEach(x => { if (x && x.doc) byId.set(x.id, x); });
      } catch (_) {}
    }
    // Lazy workbooks: known from the index but not downloaded yet.
    const indexRecords = await readSharedIndex();
    indexRecords.forEach(rec => {
      if (!rec || !rec.id || byId.has(String(rec.id))) return;
      byId.set(String(rec.id), { id: String(rec.id), doc: { savedAt: Number(rec.updatedAt) || 0, data: { title: rec.title || '' } } });
    });
    const result = [];
    const indexIds = new Set(indexRecords.map(r => String(r && r.id)));
    const trashIds = await driveTrashIds();
    for (const x of byId.values()) {
      if (trashIds[String(x.id)]) continue;
      if (await sharedTombstoned(x.id)) continue;
      result.push(x);
      // Backfill the index for workbooks that predate it.
      if (x.doc && x.doc.data && Array.isArray(x.doc.data.sheets) && !indexIds.has(String(x.id))) {
        await updateSharedIndex(x.id, x.doc);
        indexIds.add(String(x.id));
      }
    }
    return result;
  }
  async function saveRecent(id) {
    const s = sharedStorage();
    if (!s || !s.setJSON) return false;
    try { await s.setJSON(SHARED_RECENT_KEY, id); return true; } catch (_) { return false; }
  }
  async function loadRecent() {
    const s = sharedStorage();
    if (!s || !s.getJSON) return null;
    try {
      const val = await s.getJSON(SHARED_RECENT_KEY);
      return typeof val === 'string' && val ? val : null;
    } catch (_) { return null; }
  }
  return { saveDoc, loadDoc, deleteDoc, trashDoc, driveTrashIds, allDocs, saveRecent, loadRecent };
})();

const DATE_EPOCH = Date.UTC(1899, 11, 30);
const DAY_MS = 86400000;
const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DAY_NAMES = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
function serialToDate(serial) { return new Date(DATE_EPOCH + Math.round(serial * DAY_MS)); }
function dateToSerial(d) {
  return (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()) - DATE_EPOCH) / DAY_MS;
}
const errObj = code => ({ err: code });
const isErr = v => v && typeof v === 'object' && typeof v.err === 'string';
function generalNum(v) {
  if (!isFinite(v)) return v > 0 ? '1E+308' : '-1E+308';
  if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v);
  const r = parseFloat(v.toPrecision(11));
  return String(r);
}

function splitSections(code) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (ch === '"') { q = !q; cur += ch; }
    else if (ch === '\\' && i + 1 < code.length) { cur += ch + code[i + 1]; i++; }
    else if (ch === ';' && !q) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}
function stripColor(sec) {
  const m = /^\[(Red|Blue|Green|Black|White|Yellow|Magenta|Cyan)\]/i.exec(sec);
  if (m) return { sec: sec.slice(m[0].length), color: m[1].toLowerCase() };
  return { sec, color: null };
}
function tokenizeFmt(sec) {
  const toks = []; let i = 0;
  while (i < sec.length) {
    const ch = sec[i];
    if (ch === '"') { const j = sec.indexOf('"', i + 1); const end = j === -1 ? sec.length : j; toks.push({ t: 'lit', v: sec.slice(i + 1, end) }); i = end + 1; continue; }
    if (ch === '\\') { toks.push({ t: 'lit', v: sec[i + 1] || '' }); i += 2; continue; }
    if (ch === '_') { toks.push({ t: 'pad', v: sec[i + 1] || ' ' }); i += 2; continue; }
    if (ch === '*') { toks.push({ t: 'fill', v: sec[i + 1] || ' ' }); i += 2; continue; }
    if (/[0#?]/.test(ch)) { let j = i; while (j < sec.length && /[0#?]/.test(sec[j])) j++; toks.push({ t: 'digits', v: sec.slice(i, j) }); i = j; continue; }
    if (ch === '.') { toks.push({ t: 'dot' }); i++; continue; }
    if (ch === ',') { toks.push({ t: 'comma' }); i++; continue; }
    if (ch === '%') { toks.push({ t: 'pct' }); i++; continue; }
    if (ch === '@') { toks.push({ t: 'at' }); i++; continue; }
    if (ch === '[') { const j = sec.indexOf(']', i); toks.push({ t: 'cond', v: sec.slice(i + 1, j === -1 ? sec.length : j) }); i = (j === -1 ? sec.length : j) + 1; continue; }
    if (/[yYdDhHsS]/.test(ch) || /m/i.test(ch)) {

      let j = i; const lower = sec.toLowerCase();
      const c = lower[i];
      while (j < sec.length && lower[j] === c) j++;
      const n = j - i;
      if (c === 'm' || c === 'a' || c === 'p') {

        let prevMeaning = '';
        for (let k = i - 1; k >= 0; k--) { if (/[ymdhs]/i.test(sec[k])) { prevMeaning = sec[k].toLowerCase(); break; } if (!/[\"a-z ]/i.test(sec[k]) === false) continue; break; }
        let nextMeaning = '';
        for (let k = j; k < sec.length; k++) { if (/[ymdhs]/i.test(sec[k])) { nextMeaning = sec[k].toLowerCase(); break; } }
        const isMinute = (prevMeaning === 'h') || (!prevMeaning && nextMeaning === 's');
        toks.push({ t: c === 'm' ? (isMinute ? 'min' : 'mon') : 'ampm', v: n, raw: sec.slice(i, j) });
      } else {
        const map = { y: 'year', d: 'day', h: 'hour', s: 'sec' };
        toks.push({ t: map[c], v: n, raw: sec.slice(i, j) });
      }
      i = j; continue;
    }
    if (/[eE]$/.test(ch) && /[+|-]/.test(sec[i + 1] || '')) { toks.push({ t: 'exp', v: sec[i + 1] }); i += 2; const j = i; while (j < sec.length && /[0#]/.test(sec[j])) i++; toks.push({ t: 'digits', v: sec.slice(j, i) || '0' }); continue; }
    if (ch === '/') { toks.push({ t: 'slash' }); i++; continue; }
    if (ch === '$') { toks.push({ t: 'lit', v: '$' }); i++; continue; }
    toks.push({ t: 'lit', v: ch }); i++;
  }
  return toks;
}
function isDateFormat(toks) { return toks.some(t => ['year', 'mon', 'min', 'day', 'hour', 'sec', 'ampm'].includes(t.t)); }

function fmtDateTokens(toks, serial) {
  const d = serialToDate(serial);
  let out = '', ampm = null;

  const hasAMPM = toks.some(t => t.t === 'ampm');
  for (const t of toks) {
    if (t.t === 'lit') { out += t.v; continue; }
    if (t.t === 'pad') { out += ' '; continue; }
    if (t.t === 'fill') { out += t.v; continue; }
    const n = t.v | 0;
    switch (t.t) {
      case 'year': out += n >= 4 ? String(d.getUTCFullYear()).padStart(4, '0') : ('' + d.getUTCFullYear()).slice(-2); break;
      case 'mon': out += n >= 4 ? MONTH_NAMES[d.getUTCMonth()] : n === 3 ? MONTH_NAMES[d.getUTCMonth()].slice(0, 3) : String(d.getUTCMonth() + 1).padStart(n, '0'); break;
      case 'min': out += String(d.getUTCMinutes()).padStart(Math.max(2, n), '0'); break;
      case 'day': out += n >= 4 ? DAY_NAMES[d.getUTCDay()] : n === 3 ? DAY_NAMES[d.getUTCDay()].slice(0, 3) : String(d.getUTCDate()).padStart(n, '0'); break;
      case 'hour': {
        let h = d.getUTCHours();
        if (hasAMPM) { ampm = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; }
        out += String(h).padStart(Math.max(2, n), '0'); break;
      }
      case 'sec': out += String(d.getUTCSeconds()).padStart(Math.max(2, n), '0'); break;
      case 'ampm': out += (ampm || (d.getUTCHours() >= 12 ? 'PM' : 'AM')); break;
      case 'slash': out += '/'; break;
      default: break;
    }
  }
  return out;
}

function applyDigits(intDigits, decDigits, v, opts) {

  const neg = v < 0;
  const abs = Math.abs(v);
  let decPlaces = (decDigits.match(/[0#?]/g) || []).length;
  let scaled = abs;
  let s = scaled.toFixed(Math.min(decPlaces, 100));
  let [si, sd] = s.split('.');
  if (sd === undefined) sd = '';

  const intTok = intDigits.replace(/,/g, '');
  const minInt = (intTok.match(/0/g) || []).length;
  while (si.length < minInt) si = '0' + si;

  let decOut = '';
  const decTok = decDigits;
  for (let i = 0; i < decTok.length; i++) {
    const ph = decTok[decTok.length - 1 - i];
    const dg = sd[decTok.length - 1 - i] || '';
    if (ph === '0') decOut = (dg || '0') + decOut;
    else if (ph === '#') decOut = (dg && (dg !== '0' || /[1-9]/.test(sd.slice(0, decTok.length - i)) || decOut !== '')) ? dg + decOut : (/[1-9]/.test(sd.slice(0, decTok.length - i)) ? '0' + decOut : decOut);
    else decOut = (dg || ' ') + decOut;
  }

  const useSep = intDigits.includes(',');
  if (useSep) si = si.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return { int: si, dec: decOut, neg };
}

function formatValue(v, code) {
  if (v == null) return '';
  if (isErr(v)) return v.err;
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (code === undefined || code === null || code === 'General' || code === '') return typeof v === 'number' ? generalNum(v) : String(v);
  if (typeof v === 'string') {
    const secs = splitSections(code);
    const textSec = secs[3];
    if (textSec === undefined) return v;
    return textSec.replace(/@/g, v).replace(/"/g, '');
  }
  if (typeof v !== 'number') return String(v);
  const secs = splitSections(code).map(stripColor);
  let sec, negOverride = null;
  if (v > 0) sec = secs[0];
  else if (v < 0) sec = secs[1] || secs[0];
  else sec = secs[2] !== undefined ? secs[2] : secs[0];
  const secStr = sec.sec;
  if (secs[1]) negOverride = v < 0;
  const toks = tokenizeFmt(secStr);
  if (!toks.length) return generalNum(v);

  let scale = 1;
  let pctCount = 0, commaTrail = 0, hasExp = false;
  for (const t of toks) { if (t.t === 'pct') pctCount++; }

  const lastDig = toks.map(t => t.t).lastIndexOf('digits');
  for (let i = lastDig + 1; i < toks.length; i++) { if (toks[i].t === 'comma') commaTrail++; else break; }
  scale = Math.pow(100, pctCount) * Math.pow(1000, -commaTrail);
  if (isDateFormat(toks)) {
    if (pctCount) v = v * scale;
    return fmtDateTokens(toks, v);
  }
  if (secs[3] !== undefined && typeof v === 'number') {  }

  const expIdx = toks.findIndex(t => t.t === 'exp');
  if (expIdx !== -1) {
    const mantToks = toks.slice(0, expIdx);
    const mantDigits = mantToks.filter(t => t.t === 'digits').map(t => t.v).join('');
    const dotBefore = mantToks.some(t => t.t === 'dot');
    const decCount = dotBefore ? Math.max((mantDigits.match(/[0#?]/g) || []).length - 1, 0) : 0;
    const expZeros = Math.max((toks.slice(expIdx + 1).map(t => t.t === 'digits' ? t.v : '').join('').match(/0/g) || []).length, 1);
    let expv = v === 0 ? 0 : Math.floor(Math.log10(Math.abs(v)));
    let mant = v / Math.pow(10, expv);
    const str = mant.toFixed(decCount);
    const [mi, md] = str.split('.');
    const sign = expv >= 0 ? '+' : '-';
    return (v < 0 ? '-' : '') + mi + (md ? '.' + md : '') + 'E' + toks[expIdx].v + sign + String(Math.abs(expv)).padStart(expZeros, '0');
  }

  if (toks.some(t => t.t === 'slash') && !toks.some(t => t.t === 'dot')) {
    const digToks = toks.filter(t => t.t === 'digits');
    const scaled = v * scale;
    const preToks = toks.slice(0, toks.findIndex(t => t.t === 'digits'));
    const numTokStr = toks.filter(t => t.t === 'digits')[0];
    const numPart = digToks[0] ? digToks[0].v : '#';
    const denPart = digToks[1] ? digToks[1].v : '?';
    let prefix = '';
    for (const t of toks) { if (t.t === 'lit' || t.t === 'pad') prefix += t.t === 'pad' ? ' ' : t.v; if (t.t === 'digits') break; }
    const whole = Math.floor(Math.abs(scaled));
    const frac = Math.abs(scaled) - whole;
    const qCount = (denPart.match(/\?/g) || []).length;
    let D = qCount === 0 ? 2 : qCount === 1 ? 9 : Math.pow(10, qCount);
    let bestD = 1, bestN = 0, bestErr = Infinity;
    const tryD = d => { const n = Math.round(frac * d); const err = Math.abs(frac - n / d); if (err + 1e-15 < bestErr) { bestErr = err; bestD = d; bestN = n; } };
    if (D === 9) { for (let d = 2; d <= 64; d++) tryD(d); } else { for (let d = 1; d <= D; d++) tryD(d); }
    const sign = scaled < 0 ? '-' : '';
    let res;
    if (bestN === 0) res = String(whole);
    else if (whole === 0) res = bestN + '/' + bestD;
    else res = whole + ' ' + bestN + '/' + bestD;
    return prefix + sign + res;
  }

  let intTok = '', decTok = '', dotSeen = false;
  const digitToks = [];
  for (const t of toks) if (t.t === 'digits') digitToks.push(t.v);

  const dotIdx = toks.findIndex(t => t.t === 'dot');
  let intPart = '', decPart = '';
  if (dotIdx === -1) intPart = digitToks.join('');
  else {
    for (let i = 0; i < toks.length; i++) {
      if (toks[i].t === 'digits') { if (i < dotIdx) intPart += toks[i].v; else decPart += toks[i].v; }
    }
  }
  const scaled = v * scale;
  const r = applyDigits(intPart || '0', decPart, scaled, {});

  let out = '';
  let placedDec = false;
  for (const t of toks) {
    switch (t.t) {
      case 'lit': out += t.v; break;
      case 'pad': out += ' '; break;
      case 'fill': out += t.v; break;
      case 'digits': {
        if (!placedDec) out += r.int;
        else {  }
        placedDec = true; break;
      }
      case 'dot': { if (!placedDec) { out += r.int; placedDec = true; } if (r.dec) out += '.' + r.dec; break; }
      case 'pct': out += '%'; break;
      case 'comma': break;
      case 'at': out += String(v); break;
      default: break;
    }
  }
  if (!placedDec) out = out.replace(/(^|[^\d,])0*$/, (m, p1) => p1);
  if (dotIdx === -1 && decPart) {  }

  if (r.neg) {
    if (secs[1]) {  }
    else if (!/-/.test(out) && !/\(/.test(out)) out = '-' + out;
  }
  return out;
}

const NUMCAT = {
  general: 'General',
  number: d => '#,##0' + (d > 0 ? '.' + '0'.repeat(d) : ''),
  currency: d => '"$"#,##0' + (d > 0 ? '.' + '0'.repeat(d) : ''),
  accounting: d => '_("$"* #,##0' + (d > 0 ? '.' + '0'.repeat(d) : '') + '_);_("$"* \\(#,##0' + (d > 0 ? '.' + '0'.repeat(d) : '') + '\\);_("$"* "-"??_);_(@_)',
  shortDate: 'm/d/yyyy',
  longDate: 'dddd, mmmm d, yyyy',
  time: 'h:mm:ss AM/PM',
  percent: d => '0' + (d > 0 ? '.' + '0'.repeat(d) : '') + '%',
  fraction: '# ?/?',
  text: '@'
};

const styleCache = new Map();
function normStyle(s) {

  const o = {
    fontFamily: s.fontFamily || DEF.fontFamily,
    fontSize: s.fontSize == null ? DEF.fontPt : s.fontSize,
    bold: !!s.bold, italic: !!s.italic,
    underline: s.underline || 0,
    strike: !!s.strike,
    color: s.color || null,
    backgroundColor: s.backgroundColor || null,
    halign: s.halign || null,
    valign: s.valign || null,
    wrap: !!s.wrap,
    numberFormat: s.numberFormat && s.numberFormat !== 'General' ? s.numberFormat : null,
    numFmtCat: s.numFmtCat || null,
    decimals: s.decimals == null ? null : s.decimals,
    indent: s.indent || 0,
    border: s.border && (s.border.t || s.border.r || s.border.b || s.border.l) ? { t: s.border.t || null, r: s.border.r || null, b: s.border.b || null, l: s.border.l || null } : null
  };
  let k = ''; for (const p in o) k += (o[p] ? (typeof o[p] === 'object' ? JSON.stringify(o[p]) : o[p]) : '~') + '|';
  let cached = styleCache.get(k);
  if (!cached) { cached = Object.freeze(o); styleCache.set(k, cached); }
  return cached;
}
const EMPTY_STYLE = normStyle({});
const DEFAULT_BORDER = { style: 'thin', color: '#d4d4d4' };

const ERR_LITS = ['#NULL!', '#DIV/0!', '#VALUE!', '#REF!', '#NAME?', '#NUM!', '#CIRCULAR!', '#N/A'];
const BOOL_LITS = { TRUE: true, FALSE: false };

function lexFormula(src) {
  const toks = [];
  let i = 0; const n = src.length;
  const slice = from => src.slice(from);
  function trySheet() {
    if (src[i] === "'") {
      let k = i + 1, name = '';
      while (k < n) {
        if (src[k] === "'") { if (src[k + 1] === "'") { name += "'"; k += 2; } else break; }
        else name += src[k++];
      }
      if (src[k] === '!') return { name, end: k + 1 };
      return null;
    }
    const m = /^[A-Za-z_][A-Za-z0-9_.]*!/.exec(slice(i));
    if (m) return { name: m[0].slice(0, -1), end: i + m[0].length };
    return null;
  }
  function lexCell() {
    const m = /^(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})/.exec(slice(i));
    if (!m) return null;
    return { ac: !!m[1], c: colIndex(m[2]), ar: !!m[3], r: parseInt(m[4], 10) - 1, len: m[0].length };
  }
  function lexColSpan() {
    const m = /^(\$?)([A-Za-z]{1,3}):(\$?)([A-Za-z]{1,3})(?![A-Za-z0-9_(])/.exec(slice(i));
    if (!m) return null;
    return { ac1: !!m[1], c1: colIndex(m[2]), ac2: !!m[3], c2: colIndex(m[4]), len: m[0].length };
  }
  function lexRowSpan() {
    const m = /^(\$?)(\d{1,7}):(\$?)(\d{1,7})(?![0-9])/.exec(slice(i));
    if (!m) return null;
    return { ar1: !!m[1], r1: parseInt(m[2], 10) - 1, ar2: !!m[3], r2: parseInt(m[4], 10) - 1, len: m[0].length };
  }
  while (i < n) {
    const ch = src[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {

      while (i < n && (src[i] === ' ' || src[i] === '\t' || src[i] === '\n' || src[i] === '\r')) i++;
      toks.push({ t: 'ws' });
      continue;
    }
    if (ch === '"') {
      let j = i + 1, s = '';
      while (j < n) { if (src[j] === '"') { if (src[j + 1] === '"') { s += '"'; j += 2; } else { j++; break; } } else s += src[j++]; }
      toks.push({ t: 'str', v: s }); i = j; continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      const m = /^(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(slice(i));
      toks.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue;
    }
    if (ch === '#') {
      const up = src.toUpperCase();
      const hit = ERR_LITS.find(e => up.startsWith(e, i));
      if (hit) { toks.push({ t: 'err', v: hit }); i += hit.length; continue; }
      throw new Error('Unknown error literal at position ' + i);
    }
    if (ch === '(') { toks.push({ t: 'lp' }); i++; continue; }
    if (ch === ')') { toks.push({ t: 'rp' }); i++; continue; }
    if (ch === ',') { toks.push({ t: 'comma' }); i++; continue; }
    if (ch === '{') { toks.push({ t: 'lb' }); i++; continue; }
    if (ch === '}') { toks.push({ t: 'rb' }); i++; continue; }
    if (ch === ';') { toks.push({ t: 'semi' }); i++; continue; }
    if (ch === ':') { toks.push({ t: 'colon' }); i++; continue; }
    if (ch === '<') {
      if (src[i + 1] === '=') { toks.push({ t: 'op', v: '<=' }); i += 2; } else if (src[i + 1] === '>') { toks.push({ t: 'op', v: '<>' }); i += 2; } else { toks.push({ t: 'op', v: '<' }); i++; }
      continue;
    }
    if (ch === '>') { if (src[i + 1] === '=') { toks.push({ t: 'op', v: '>=' }); i += 2; } else { toks.push({ t: 'op', v: '>' }); i++; } continue; }
    if ('=+-*/^&%'.includes(ch)) { toks.push({ t: 'op', v: ch }); i++; continue; }
    if (ch === '$' || /[A-Za-z_]/.test(ch)) {
      const sp = trySheet();
      if (sp) {
        const saveI = i; i = sp.end;
        const cell = lexCell();
        if (cell) {
          i += cell.len;
          if (src[i] === ':') {
            i++;
            const cell2 = lexCell();
            if (cell2) { i += cell2.len; toks.push({ t: 'range', sheet: sp.name, r1: cell.r, c1: cell.c, r2: cell2.r, c2: cell2.c, ar1: cell.ar, ac1: cell.ac, ar2: cell2.ar, ac2: cell2.ac }); continue; }
            throw new Error('Expected cell after : at position ' + i);
          }
          toks.push({ t: 'ref', sheet: sp.name, r: cell.r, c: cell.c, ar: cell.ar, ac: cell.ac }); continue;
        }
        const cs = lexColSpan();
        if (cs) { i += cs.len; toks.push({ t: 'colrange', sheet: sp.name, c1: cs.c1, c2: cs.c2, ac1: cs.ac1, ac2: cs.ac2 }); continue; }
        const rs = lexRowSpan();
        if (rs) { i += rs.len; toks.push({ t: 'rowrange', sheet: sp.name, r1: rs.r1, r2: rs.r2, ar1: rs.ar1, ar2: rs.ar2 }); continue; }
        i = saveI;
        throw new Error('Expected cell reference after sheet name at position ' + i);
      }
      const cell = lexCell();
      if (cell) {
        i += cell.len;
        if (src[i] === ':') {
          i++;
          const cell2 = lexCell();
          if (cell2) { i += cell2.len; toks.push({ t: 'range', sheet: null, r1: cell.r, c1: cell.c, r2: cell2.r, c2: cell2.c, ar1: cell.ar, ac1: cell.ac, ar2: cell2.ar, ac2: cell2.ac }); continue; }
          throw new Error('Expected cell after : at position ' + i);
        }
        toks.push({ t: 'ref', sheet: null, r: cell.r, c: cell.c, ar: cell.ar, ac: cell.ac }); continue;
      }
      const cs = lexColSpan();
      if (cs) { i += cs.len; toks.push({ t: 'colrange', sheet: null, c1: cs.c1, c2: cs.c2, ac1: cs.ac1, ac2: cs.ac2 }); continue; }
      const rs = lexRowSpan();
      if (rs) { i += rs.len; toks.push({ t: 'rowrange', sheet: null, r1: rs.r1, r2: rs.r2, ar1: rs.ar1, ar2: rs.ar2 }); continue; }
      const idm = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(slice(i));
      if (!idm) throw new Error('Unexpected character "' + ch + '" at position ' + i);
      const word = idm[0]; i += word.length;
      let k = i; while (k < n && (src[k] === ' ' || src[k] === '\t')) k++;
      if (src[k] === '(') { toks.push({ t: 'func', v: word.toUpperCase() }); i = k; continue; }
      const upw = word.toUpperCase();
      if (upw in BOOL_LITS) { toks.push({ t: 'bool', v: BOOL_LITS[upw] }); continue; }
      toks.push({ t: 'name', v: word }); continue;
    }
    throw new Error('Unexpected character "' + ch + '" at position ' + i);
  }

  const REFISH_TOK = new Set(['ref', 'range', 'colrange', 'rowrange', 'name', 'rp', 'lp']);
  const out = [];
  for (let t = 0; t < toks.length; t++) {
    if (toks[t].t !== 'ws') { out.push(toks[t]); continue; }
    let q = t;
    while (q < toks.length && toks[q].t === 'ws') q++;
    const prev = out[out.length - 1], nxt = toks[q];
    if (prev && nxt && REFISH_TOK.has(prev.t) && REFISH_TOK.has(nxt.t)) out.push({ t: 'op', v: ' ' });
    t = q - 1;
  }
  return out;
}

const REFISH_AST = new Set(['ref', 'range', 'colrange', 'rowrange', 'union', 'name']);
const isRefishAST = n => !!(n && REFISH_AST.has(n.t));
function parseTokens(toks) {
  let p = 0;
  const peek = () => toks[p];
  const next = () => toks[p++];
  const expect = t => { const tok = toks[p]; if (!tok || tok.t !== t) throw new Error('Expected ' + t); p++; return tok; };
  const atOp = (...vs) => { const tk = peek(); return tk && tk.t === 'op' && vs.includes(tk.v) ? tk.v : null; };

  function parseExpr() { return parseCompare(); }
  function parseCompare() {
    let l = parseConcat();
    let op;
    while ((op = atOp('=', '<>', '<', '>', '<=', '>='))) { next(); const r = parseConcat(); l = { t: 'bin', op, l, r }; }
    return l;
  }
  function parseConcat() {
    let l = parseAdd();
    while (atOp('&')) { next(); const r = parseAdd(); l = { t: 'bin', op: '&', l, r }; }
    return l;
  }
  function parseAdd() {
    let l = parseMul();
    let op;
    while ((op = atOp('+', '-'))) { next(); const r = parseMul(); l = { t: 'bin', op, l, r }; }
    return l;
  }
  function parseMul() {
    let l = parsePower();
    let op;
    while ((op = atOp('*', '/'))) { next(); const r = parsePower(); l = { t: 'bin', op, l, r }; }
    return l;
  }

  function parsePower() {
    let l = parseUnary();
    while (atOp('^')) { next(); const r = parseUnary(); l = { t: 'bin', op: '^', l, r }; }
    return l;
  }
  function parseUnary() {
    const op = atOp('-', '+');
    if (op) { next(); return { t: 'un', op, e: parseUnary() }; }
    return parsePostfix();
  }
  function parsePostfix() {
    let e = parsePrimary();
    while (atOp('%')) { next(); e = { t: 'pct', e }; }

    while (atOp(' ')) { next(); const r = parseUnary(); e = { t: 'bin', op: ' ', l: e, r }; }
    return e;
  }
  function parsePrimary() {
    const tk = peek();
    if (!tk) throw new Error('Unexpected end of formula');
    if (tk.t === 'num') { next(); return { t: 'num', v: tk.v }; }
    if (tk.t === 'str') { next(); return { t: 'str', v: tk.v }; }
    if (tk.t === 'bool') { next(); return { t: 'bool', v: tk.v }; }
    if (tk.t === 'err') { next(); return { t: 'err', v: tk.v }; }
    if (tk.t === 'ref') { next(); return { t: 'ref', sheet: tk.sheet, r: tk.r, c: tk.c, ar: tk.ar, ac: tk.ac }; }
    if (tk.t === 'range') { next(); return { t: 'range', sheet: tk.sheet, r1: tk.r1, c1: tk.c1, r2: tk.r2, c2: tk.c2, ar1: tk.ar1, ac1: tk.ac1, ar2: tk.ar2, ac2: tk.ac2 }; }
    if (tk.t === 'colrange') { next(); return { t: 'colrange', sheet: tk.sheet, c1: tk.c1, c2: tk.c2, ac1: tk.ac1, ac2: tk.ac2 }; }
    if (tk.t === 'rowrange') { next(); return { t: 'rowrange', sheet: tk.sheet, r1: tk.r1, r2: tk.r2, ar1: tk.ar1, ar2: tk.ar2 }; }
    if (tk.t === 'name') { next(); return { t: 'name', v: tk.v }; }
    if (tk.t === 'func') {
      next(); expect('lp');
      const args = [];
      if (peek() && peek().t === 'rp') { next(); return { t: 'func', name: tk.v, args }; }
      while (true) {

        if (peek() && (peek().t === 'comma' || peek().t === 'semi' || peek().t === 'rp')) args.push({ t: 'empty' });
        else args.push(parseExpr());
        const nx = next();
        if (!nx) throw new Error('Unterminated function call');
        if (nx.t === 'rp') break;
        if (nx.t !== 'comma' && nx.t !== 'semi') throw new Error("Expected ',', ';' or ')' in function call");
      }
      return { t: 'func', name: tk.v, args };
    }
    if (tk.t === 'lp') {
      next();
      const e = parseExpr();

      if (peek() && (peek().t === 'comma' || peek().t === 'semi') && isRefishAST(e)) {
        const parts = [e];
        while (peek() && (peek().t === 'comma' || peek().t === 'semi')) {
          next();
          const part = parseExpr();
          if (!isRefishAST(part)) throw new Error('Expected reference in union');
          parts.push(part);
        }
        expect('rp');
        return { t: 'union', parts };
      }
      expect('rp');
      return e;
    }
    if (tk.t === 'lb') {
      next();
      const rows = [];
      let cur = [];
      while (true) {
        const tk2 = peek();
        if (!tk2) throw new Error('Unterminated array literal');
        if (tk2.t === 'rb') { next(); break; }
        if (tk2.t === 'semi') { next(); rows.push(cur); cur = []; continue; }
        if (tk2.t === 'comma') { next(); continue; }
        cur.push(parsePrimary());
      }
      if (cur.length) rows.push(cur);
      return { t: 'array', rows };
    }
    if (tk.t === 'colon') { next(); return parsePrimary(); }
    throw new Error('Unexpected token "' + (tk.v !== undefined ? tk.v : tk.t) + '"');
  }
  const ast = parseExpr();
  if (p < toks.length) throw new Error('Unexpected input at token ' + p);
  return ast;
}

const astCache = new Map();

function cloneAST(n) {
  if (n === null || typeof n !== 'object') return n;
  if (Array.isArray(n)) return n.map(cloneAST);
  const out = {};
  for (const k in n) out[k] = cloneAST(n[k]);
  return out;
}
function parseFormula(src) {
  if (typeof src !== 'string' || !src) throw new Error('Empty formula');
  const body = src[0] === '=' ? src.slice(1) : src;
  const hit = astCache.get(body);
  if (hit) return cloneAST(hit);
  const ast = parseTokens(lexFormula(body));
  if (astCache.size > 8000) astCache.clear();
  astCache.set(body, ast);
  return ast;
}

function needsQuote(name) { return !/^[A-Za-z_][A-Za-z0-9_.]*$/.test(name); }
function serRef(n) {
  const sheet = n.sheet ? (needsQuote(n.sheet) ? "'" + n.sheet.replace(/'/g, "''") + "'" : n.sheet) + '!' : '';
  return sheet + (n.ac ? '$' : '') + colName(n.c) + (n.ar ? '$' : '') + (n.r + 1);
}
function serRangeFull(n) {
  const sheet = n.sheet ? (needsQuote(n.sheet) ? "'" + n.sheet.replace(/'/g, "''") + "'" : n.sheet) + '!' : '';
  if (n.t === 'colrange') return sheet + (n.ac1 ? '$' : '') + colName(n.c1) + ':' + (n.ac2 ? '$' : '') + colName(n.c2);
  if (n.t === 'rowrange') return sheet + (n.ar1 ? '$' : '') + (n.r1 + 1) + ':' + (n.ar2 ? '$' : '') + (n.r2 + 1);
  return sheet + (n.ac1 ? '$' : '') + colName(n.c1) + (n.ar1 ? '$' : '') + (n.r1 + 1) + ':' +
    (n.ac2 ? '$' : '') + colName(n.c2) + (n.ar2 ? '$' : '') + (n.r2 + 1);
}
const PREC = { ' ': 7, '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4, '^': 6 };
function serializeAST(n) {
  switch (n.t) {
    case 'num': { const s = String(n.v); return s; }
    case 'str': return '"' + n.v.replace(/"/g, '""') + '"';
    case 'bool': return n.v ? 'TRUE' : 'FALSE';
    case 'err': return n.v;
    case 'empty': return '';
    case 'ref': return serRef(n);
    case 'range': case 'colrange': case 'rowrange': return serRangeFull(n);
    case 'name': return n.v;
    case 'un': {
      const inner = serializeAST(n.e);
      return n.op + (PREC['^'] >= 5 && (n.e.t === 'bin' && n.e.op === '^') ? '(' + inner + ')' : inner);
    }
    case 'pct': return serializeAST(n.e) + '%';
    case 'bin': {
      const myP = PREC[n.op];
      const wrapL = n.l.t === 'bin' && PREC[n.l.op] < myP;
      const wrapR = n.r.t === 'bin' && (PREC[n.r.op] < myP || (PREC[n.r.op] === myP && (n.op === '-' || n.op === '/')));
      if (n.op === '^' && (n.l.t === 'un' || n.r.t === 'un')) {

      }
      return (wrapL ? '(' + serializeAST(n.l) + ')' : serializeAST(n.l)) + n.op + (wrapR ? '(' + serializeAST(n.r) + ')' : serializeAST(n.r));
    }
    case 'union': return '(' + n.parts.map(serializeAST).join(',') + ')';
    case 'func': return n.name + '(' + n.args.map(serializeAST).join(',') + ')';
    case 'array': return '{' + n.rows.map(r => r.map(serializeAST).join(',')).join(';') + '}';
    default: return '';
  }
}

function walkAST(n, fn) {
  if (!n || typeof n !== 'object') return;
  fn(n);
  switch (n.t) {
    case 'un': walkAST(n.e, fn); break;
    case 'pct': walkAST(n.e, fn); break;
    case 'bin': walkAST(n.l, fn); walkAST(n.r, fn); break;
    case 'func': n.args.forEach(a => walkAST(a, fn)); break;
    case 'union': n.parts.forEach(p => walkAST(p, fn)); break;
    case 'array': n.rows.forEach(r => r.forEach(c => walkAST(c, fn))); break;
    default: break;
  }
}

function shiftFormulaRefs(src, dr, dc) {
  try {
    const ast = parseFormula(src);
    walkAST(ast, n => {
      if (n.t === 'ref') {
        if (!n.ar) { const r = n.r + dr; if (r < 0 || r >= MAX_ROWS) { n.t = 'err'; n.v = '#REF!'; return; } n.r = r; }
        if (!n.ac) { const c = n.c + dc; if (c < 0 || c >= MAX_COLS) { n.t = 'err'; n.v = '#REF!'; return; } n.c = c; }
      } else if (n.t === 'range') {
        if (!n.ar1 && !n.ar2) {
          const r1 = n.r1 + dr, r2 = n.r2 + dr;
          if (r1 < 0 || r2 < 0 || r1 >= MAX_ROWS || r2 >= MAX_ROWS) { n.t = 'err'; n.v = '#REF!'; return; }
          n.r1 = Math.min(r1, r2); n.r2 = Math.max(r1, r2);
        } else if (!n.ar1) { const r1 = n.r1 + dr; if (r1 < 0) { n.t = 'err'; n.v = '#REF!'; return; } n.r1 = r1; }
        else if (!n.ar2) { const r2 = n.r2 + dr; if (r2 < 0) { n.t = 'err'; n.v = '#REF!'; return; } n.r2 = r2; }
        if (!n.ac1 && !n.ac2) {
          const c1 = n.c1 + dc, c2 = n.c2 + dc;
          if (c1 < 0 || c2 < 0 || c1 >= MAX_COLS || c2 >= MAX_COLS) { n.t = 'err'; n.v = '#REF!'; return; }
          n.c1 = Math.min(c1, c2); n.c2 = Math.max(c1, c2);
        } else if (!n.ac1) { const c1 = n.c1 + dc; if (c1 < 0) { n.t = 'err'; n.v = '#REF!'; return; } n.c1 = c1; }
        else if (!n.ac2) { const c2 = n.c2 + dc; if (c2 < 0) { n.t = 'err'; n.v = '#REF!'; return; } n.c2 = c2; }
      }
    });
    return (src[0] === '=' ? '=' : '') + serializeAST(ast);
  } catch (e) { return src; }
}

function adjustFormulaStructure(src, ownSheetName, targetSheetName, kind, at, count, isDelete, spanFilter) {
  try {
    const ast = parseFormula(src);
    let changed = false;
    walkAST(ast, n => {
      const nodeSheet = n.sheet === null ? ownSheetName : n.sheet;
      if (nodeSheet !== targetSheetName) return;
      const isRow = kind === 'rows';

      if (spanFilter) {
        if (isRow) {
          let cLo, cHi;
          if (n.t === 'ref') { cLo = cHi = n.c; }
          else if (n.t === 'colrange') { cLo = n.c1; cHi = n.c2; }
          else if (n.t === 'range') { cLo = n.c1; cHi = n.c2; }
          else if (n.t === 'rowrange') { cLo = 0; cHi = MAX_COLS - 1; }
          else return;
          if (cLo === 0 && cHi >= MAX_COLS - 1) {  }
          else if (cHi < spanFilter.c1 || cLo > spanFilter.c2) return;
        } else {
          let rLo, rHi;
          if (n.t === 'ref') { rLo = rHi = n.r; }
          else if (n.t === 'rowrange') { rLo = n.r1; rHi = n.r2; }
          else if (n.t === 'range') { rLo = n.r1; rHi = n.r2; }
          else if (n.t === 'colrange') { rLo = 0; rHi = MAX_ROWS - 1; }
          else return;
          if (rLo === 0 && rHi >= MAX_ROWS - 1) { }
          else if (rHi < spanFilter.r1 || rLo > spanFilter.r2) return;
        }
      }
      const applyRef = (obj, prop) => {
        let v = obj[prop];
        if (isDelete) { if (v >= at + count) { obj[prop] = v - count; } else if (v >= at) { n.t = 'err'; n.v = '#REF!'; } }
        else if (v >= at) obj[prop] = v + count;
      };
      const applySpan = (obj, p1, p2) => {
        let a = obj[p1], b = obj[p2];
        if (isDelete) {
          if (a >= at + count) { a -= count; b -= count; }
          else if (b >= at + count) { b -= count; if (a >= at) a = at; }
          else if (b >= at) { b = at - 1; if (a > b) { n.t = 'err'; n.v = '#REF!'; return; } }
          obj[p1] = a; obj[p2] = b;
        } else {
          if (a >= at) { a += count; b += count; }
          else if (b >= at) b += count;
          obj[p1] = a; obj[p2] = b;
        }
      };
      if (isRow) {
        if (n.t === 'ref') { changed = true; applyRef(n, 'r'); }
        else if (n.t === 'range' && !(n.r1 === 0 && n.r2 >= MAX_ROWS - 1)) { changed = true; applySpan(n, 'r1', 'r2'); }
        else if (n.t === 'rowrange') { changed = true; applySpan(n, 'r1', 'r2'); }
      } else {
        if (n.t === 'ref') { changed = true; applyRef(n, 'c'); }
        else if (n.t === 'range' && !(n.c1 === 0 && n.c2 >= MAX_COLS - 1)) { changed = true; applySpan(n, 'c1', 'c2'); }
        else if (n.t === 'colrange') { changed = true; applySpan(n, 'c1', 'c2'); }
      }
    });
    return changed ? ((src[0] === '=' ? '=' : '') + serializeAST(ast)) : src;
  } catch (e) { return src; }
}

function extractDeps(ast) {
  const cells = [], ranges = [], names = new Set();
  walkAST(ast, n => {
    if (n.t === 'ref') cells.push({ sheet: n.sheet, r: n.r, c: n.c });
    else if (n.t === 'range') ranges.push({ sheet: n.sheet, r1: n.r1, c1: n.c1, r2: n.r2, c2: n.c2 });
    else if (n.t === 'colrange') ranges.push({ sheet: n.sheet, r1: 0, c1: n.c1, r2: MAX_ROWS - 1, c2: n.c2 });
    else if (n.t === 'rowrange') ranges.push({ sheet: n.sheet, r1: n.r1, c1: 0, r2: n.r2, c2: MAX_COLS - 1 });
    else if (n.t === 'name') names.add(n.v);
  });
  return { cells, ranges, names: [...names] };
}

const Calc = {
  mode: 'auto',
  dirty: new Set(),
  volatileKeys: new Set(),
  evalStack: new Set(),
  depth: 0
};
const VOLATILE_FN = new Set(['NOW', 'TODAY', 'RAND', 'RANDBETWEEN', 'INDIRECT']);

const depKeyOf = (sid, r, c) => sid + '|' + r + ',' + c;

const DepGraph = {
  cellDeps: new Map(),
  rangeDeps: new Map(),
  fDeps: new Map(),
  register(fkey, sid, deps, nameResolver) {
    this.unregister(fkey);
    const rec = { cells: [], ranges: [] };
    for (const d of deps.cells) {
      const tsid = d.sheet == null ? sid : (sheetIdByName(d.sheet));
      if (tsid == null) continue;
      const dk = depKeyOf(tsid, d.r, d.c);
      let set = this.cellDeps.get(dk);
      if (!set) { set = new Set(); this.cellDeps.set(dk, set); }
      set.add(fkey); rec.cells.push(dk);
    }
    for (const d of deps.ranges) {
      const tsid = d.sheet == null ? sid : (sheetIdByName(d.sheet));
      if (tsid == null) continue;
      let arr = this.rangeDeps.get(tsid);
      if (!arr) { arr = []; this.rangeDeps.set(tsid, arr); }
      arr.push({ r1: d.r1, c1: d.c1, r2: d.r2, c2: d.c2, fkey });
      rec.ranges.push(tsid);
    }
    for (const nm of deps.names) {
      const def = WB.names[nm.toLowerCase()];
      if (def) {
        const tsid = def.sheetId;
        let arr = this.rangeDeps.get(tsid);
        if (!arr) { arr = []; this.rangeDeps.set(tsid, arr); }
        arr.push({ r1: def.r1, c1: def.c1, r2: def.r2, c2: def.c2, fkey });
        rec.ranges.push(tsid);
      }
    }
    this.fDeps.set(fkey, rec);
  },
  unregister(fkey) {
    const rec = this.fDeps.get(fkey);
    if (!rec) return;
    for (const dk of rec.cells) {
      const set = this.cellDeps.get(dk);
      if (set) { set.delete(fkey); if (!set.size) this.cellDeps.delete(dk); }
    }
    for (const sid of rec.ranges) {
      const arr = this.rangeDeps.get(sid);
      if (arr) {
        for (let i = arr.length - 1; i >= 0; i--) if (arr[i].fkey === fkey) arr.splice(i, 1);
      }
    }
    this.fDeps.delete(fkey);
  },
  dependentsOf(sid, r, c) {
    const out = new Set();
    const set = this.cellDeps.get(depKeyOf(sid, r, c));
    if (set) for (const k of set) out.add(k);
    const arr = this.rangeDeps.get(sid);
    if (arr) for (const d of arr) { if (r >= d.r1 && r <= d.r2 && c >= d.c1 && c <= d.c2) out.add(d.fkey); }
    return out;
  },
  clearAll() { this.cellDeps.clear(); this.rangeDeps.clear(); this.fDeps.clear(); }
};

function rebuildAllDeps() {
  DepGraph.clearAll();
  Calc.volatileKeys.clear();
  for (const sh of WB.sheets) {
    for (const [k, cell] of sh.cells) {
      if (!cell.f) continue;
      const [rs, cs] = k.split(',');
      const fkey = depKeyOf(sh.id, +rs, +cs);
      try {
        const ast = parseFormula(cell.f);
        cell.ast = ast;
        const deps = extractDeps(ast);
        DepGraph.register(fkey, sh.id, deps);
        if (new Set(deps.cells.length ? [] : []).size === 0) {

          let vol = false;
          walkAST(ast, n => { if (n.t === 'func' && VOLATILE_FN.has(n.name)) vol = true; });
          if (vol) Calc.volatileKeys.add(fkey);
        }
      } catch (e) { cell.ast = null; cell.cv = errObj('#NAME?'); }
    }
  }
}

function markDirty(sid, r, c) {

  const queue = [[sid, r, c]];
  const seen = new Set();
  while (queue.length) {
    const [s, rr, cc] = queue.shift();
    const k = depKeyOf(s, rr, cc);
    if (seen.has(k)) continue;
    seen.add(k);
    const cell = getRawCell(s, rr, cc);
    if (cell && cell.f) Calc.dirty.add(k);
    for (const fk of DepGraph.dependentsOf(s, rr, cc)) {
      const barIdx = fk.indexOf('|');
      const fsid = fk.slice(0, barIdx);
      const [fr, fc] = fk.slice(barIdx + 1).split(',');
      queue.push([fsid, +fr, +fc]);
    }
  }

  for (const fk of Calc.volatileKeys) Calc.dirty.add(fk);
}
function markAllDirty() {
  for (const sh of WB.sheets) for (const [k, cell] of sh.cells) if (cell.f) Calc.dirty.add(depKeyOf(sh.id, +k.split(',')[0], +k.split(',')[1]));
  for (const fk of Calc.volatileKeys) Calc.dirty.add(fk);
}

function getComputedCell(sid, r, c) {
  const cell = getRawCell(sid, r, c);
  if (!cell) return null;
  if (cell.f) {
    const k = depKeyOf(sid, r, c);
    if (cell.cv !== undefined && !Calc.dirty.has(k)) return cell.cv;
    if (Calc.mode === 'manual' && cell.cv !== undefined) return cell.cv;
    if (Calc.evalStack.has(k)) return errObj('#CIRCULAR!');
    if (Calc.depth > 2500) return errObj('#VALUE!');
    if (!cell.ast) {
      try { cell.ast = parseFormula(cell.f); } catch (e) { cell.ast = null; }
      if (!cell.ast) { cell.cv = errObj('#NAME?'); return cell.cv; }
      const deps = extractDeps(cell.ast);
      DepGraph.register(k, sid, deps);
      let vol = false; walkAST(cell.ast, n => { if (n.t === 'func' && VOLATILE_FN.has(n.name)) vol = true; });
      if (vol) Calc.volatileKeys.add(k);
    }
    Calc.evalStack.add(k); Calc.depth++;
    let v;
    try { v = evalAST(cell.ast, { sid, r, c }); }
    catch (e) { v = errObj(e && e.__xlerr ? e.__xlerr : '#VALUE!'); }
    Calc.depth--; Calc.evalStack.delete(k);
    cell.cv = v; Calc.dirty.delete(k);
    return v;
  }
  return cell.v;
}

function evalFormulaText(src, ctxSheetId, r, c) {
  try {
    const ast = parseFormula(src);
    return evalAST(ast, { sid: ctxSheetId, r: r == null ? 0 : r, c: c == null ? 0 : c });
  } catch (e) { return errObj(e && e.__xlerr ? e.__xlerr : '#NAME?'); }
}

function rangeValue(sid, r1, c1, r2, c2) {
  r1 = clamp(r1, 0, MAX_ROWS - 1); r2 = clamp(r2, 0, MAX_ROWS - 1);
  c1 = clamp(c1, 0, MAX_COLS - 1); c2 = clamp(c2, 0, MAX_COLS - 1);
  return {
    __r: true, sid, r1, c1, r2, c2,
    get h() { return this.r2 - this.r1 + 1; },
    get w() { return this.c2 - this.c1 + 1; },
    at(i, j) { return getComputedCell(this.sid, this.r1 + i, this.c1 + j); },
    eachRow(fn) { for (let i = 0; i < this.h; i++) fn(i, j => this.at(i, j)); }
  };
}
const isRange = v => v && v.__r === true;

function unionRangeValue(list) {
  const h = list.reduce((s, r) => s + r.h, 0);
  const w = Math.max(...list.map(r => r.w));
  return {
    __r: true, sid: list[0].sid,
    r1: Math.min(...list.map(r => r.r1)), c1: Math.min(...list.map(r => r.c1)),
    r2: Math.max(...list.map(r => r.r2)), c2: Math.max(...list.map(r => r.c2)),
    get h() { return h; },
    get w() { return w; },
    at(i, j) {
      for (const r of list) {
        if (i < r.h) return j < r.w ? r.at(i, j) : null;
        i -= r.h;
      }
      return null;
    },
    eachRow(fn) {
      let off = 0;
      for (const r of list) {
        for (let i = 0; i < r.h; i++) fn(off + i, j => r.at(i, j));
        off += r.h;
      }
    }
  };
}

function xlerr(code) { const e = new Error(code); e.__xlerr = code; throw e; }
function checkErr(v) { if (isErr(v)) xlerr(v.err); return v; }

function intersectScalar(rv, ctx) {
  if (rv.h === 1 && rv.w === 1) return rv.at(0, 0);
  if (rv.h === 1 && ctx.r === rv.r1) return rv.at(0, clamp(ctx.c - rv.c1, 0, rv.w - 1));
  if (rv.w === 1 && ctx.c === rv.c1) return rv.at(clamp(ctx.r - rv.r1, 0, rv.h - 1), 0);
  if (ctx.r >= rv.r1 && ctx.r <= rv.r2 && ctx.c >= rv.c1 && ctx.c <= rv.c2) return rv.at(ctx.r - rv.r1, ctx.c - rv.c1);
  return rv.at(0, 0);
}

function toNum(v, ctx) {
  v = checkErr(v);
  if (isRange(v)) v = intersectScalar(v, ctx);
  if (v == null) return 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    const s = v.trim();
    if (s === '') return 0;
    const n = Number(s.replace(/,/g, ''));
    if (!isNaN(n) && /^-?[\d,.]+(e[+-]?\d+)?%?$/i.test(s)) return n;
    const d = tryParseDateStr(s);
    if (d != null) return d;
    xlerr('#VALUE!');
  }
  if (typeof v === 'object' && v.rows) {
    const first = v.rows[0] && v.rows[0][0];
    return toNum(first, ctx);
  }
  xlerr('#VALUE!');
}
function toStr(v, ctx) {
  v = checkErr(v);
  if (isRange(v)) v = intersectScalar(v, ctx);
  if (v == null) return '';
  if (typeof v === 'number') return generalNum(v);
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return String(v);
}
function toBool(v, ctx) {
  v = checkErr(v);
  if (isRange(v)) v = intersectScalar(v, ctx);
  if (v == null) return false;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') { const s = v.trim().toUpperCase(); if (s === 'TRUE') return true; if (s === 'FALSE') return false; return s !== ''; }
  return Boolean(v);
}
function toInt(v, ctx) { return Math.trunc(toNum(v, ctx)); }

function compareVals(a, b) {
  const rank = v => v == null ? 0 : typeof v === 'number' ? 1 : typeof v === 'string' ? 2 : typeof v === 'boolean' ? 3 : 0;
  let ra = rank(a), rb = rank(b);
  if (ra !== rb) return ra - rb;
  if (ra === 0) return 0;
  if (ra === 1) return cmpNum(a, b);
  if (ra === 2) { const x = a.toLowerCase(), y = b.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; }
  return (a === b) ? 0 : (a ? 1 : -1);
}

function evalRefLike(n, ctx) {
  if (n.t === 'ref') {
    const sid = n.sheet == null ? ctx.sid : sheetIdByName(n.sheet);
    if (sid == null) return errObj('#REF!');
    return rangeValue(sid, n.r, n.c, n.r, n.c);
  }
  return evalAST(n, ctx);
}

function evalAST(n, ctx) {
  switch (n.t) {
    case 'num': return n.v;
    case 'str': return n.v;
    case 'bool': return n.v;
    case 'err': return errObj(n.v);
    case 'empty': return null;
    case 'ref': {
      const sid = n.sheet == null ? ctx.sid : sheetIdByName(n.sheet);
      if (sid == null) return errObj('#REF!');
      return getComputedCell(sid, n.r, n.c);
    }
    case 'range': case 'colrange': case 'rowrange': {
      const sid = n.sheet == null ? ctx.sid : sheetIdByName(n.sheet);
      if (sid == null) return errObj('#REF!');
      if (n.t === 'colrange') return rangeValue(sid, 0, n.c1, MAX_ROWS - 1, n.c2);
      if (n.t === 'rowrange') return rangeValue(sid, n.r1, 0, n.r2, MAX_COLS - 1);
      return rangeValue(sid, n.r1, n.c1, n.r2, n.c2);
    }
    case 'union': {
      const list = [];
      for (const p of n.parts) {
        const v = evalRefLike(p, ctx);
        if (!isRange(v)) return v;
        list.push(v);
      }
      if (!list.length) xlerr('#VALUE!');
      if (list.length === 1) return list[0];
      return unionRangeValue(list);
    }
    case 'name': {
      const def = WB.names[n.v.toLowerCase()];
      if (!def) xlerr('#NAME?');
      return rangeValue(def.sheetId, def.r1, def.c1, def.r2, def.c2);
    }
    case 'un': {
      const v = evalAST(n.e, ctx);
      if (n.op === '-') return -toNum(v, ctx);
      return toNum(v, ctx);
    }
    case 'pct': return toNum(evalAST(n.e, ctx), ctx) / 100;
    case 'bin': {
      const op = n.op;
      if (op === ' ') {

        const ia = evalRefLike(n.l, ctx), ib = evalRefLike(n.r, ctx);
        checkErr(ia); checkErr(ib);
        if (!isRange(ia) || !isRange(ib) || ia.sid !== ib.sid) xlerr('#NULL!');
        const ir1 = Math.max(ia.r1, ib.r1), ic1 = Math.max(ia.c1, ib.c1);
        const ir2 = Math.min(ia.r2, ib.r2), ic2 = Math.min(ia.c2, ib.c2);
        if (ir1 > ir2 || ic1 > ic2) xlerr('#NULL!');
        return rangeValue(ia.sid, ir1, ic1, ir2, ic2);
      }
      if (op === '&' ) { return toStr(evalAST(n.l, ctx), ctx) + toStr(evalAST(n.r, ctx), ctx); }
      if (['=', '<>', '<', '>', '<=', '>='].includes(op)) {
        const a = evalAST(n.l, ctx), b = evalAST(n.r, ctx);
        checkErr(a); checkErr(b);
        let av = isRange(a) ? intersectScalar(a, ctx) : a;
        let bv = isRange(b) ? intersectScalar(b, ctx) : b;

        if (typeof av === 'string' && typeof bv === 'number' && av.trim() !== '' && !isNaN(Number(av))) av = Number(av);
        if (typeof bv === 'string' && typeof av === 'number' && bv.trim() !== '' && !isNaN(Number(bv))) bv = Number(bv);
        const c = compareVals(av, bv);
        switch (op) { case '=': return c === 0; case '<>': return c !== 0; case '<': return c < 0; case '>': return c > 0; case '<=': return c <= 0; case '>=': return c >= 0; }
      }
      const a = toNum(evalAST(n.l, ctx), ctx), b = toNum(evalAST(n.r, ctx), ctx);
      switch (op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': if (b === 0) xlerr('#DIV/0!'); return a / b;
        case '^': return Math.pow(a, b);
      }
      xlerr('#VALUE!');
      break;
    }
    case 'array': return { rows: n.rows.map(row => row.map(x => evalAST(x, ctx))) };
    case 'func': {
      const f = FUNCS[n.name];
      if (!f) xlerr('#NAME?');
      return f.impl(n.args, ctx);
    }
    default: xlerr('#VALUE!');
  }
}

const FUNCS = {};
const FUNC_META = [];
function defFn(name, cat, args, desc, impl) {
  FUNCS[name] = { impl, cat };
  FUNC_META.push({ name, cat, args, desc });
}

const _ev = (a, ctx) => a === undefined ? null : evalAST(a, ctx);
const _num = (a, ctx) => toNum(_ev(a, ctx), ctx);
const _int = (a, ctx) => Math.trunc(_num(a, ctx));
const _str = (a, ctx) => toStr(_ev(a, ctx), ctx);
const _bool = (a, ctx) => toBool(_ev(a, ctx), ctx);
function _range(a, ctx) {
  const v = _ev(a, ctx);
  if (isRange(v)) return v;
  if (v && v.rows) {
    const h = v.rows.length, w = v.rows[0].length;
    const vals = v.rows.map(r => r.slice());
    return { __r: true, arr: vals, h, w, at(i, j) { return this.arr[i][j]; }, r1: 0, c1: 0, r2: h - 1, c2: w - 1, sid: ctx.sid };
  }
  return null;
}

function flatten(args, ctx, opts) {
  const out = [];
  for (const a of args) {
    const v = _ev(a, ctx);
    if (isRange(v)) {
      const h = v.h, w = v.w;
      if (h * w > 3e6) xlerr('#VALUE!');
      for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) {
        const cv = v.at(i, j);
        if (cv == null || cv === '') { continue; }
        out.push(cv);
      }
    } else if (v && v.rows) {
      for (const row of v.rows) for (const x of row) if (x != null) out.push(x);
    } else if (v != null) out.push(v);
  }
  return out;
}
function numbersOf(args, ctx, opts = {}) {
  const vals = flatten(args, ctx, opts);
  const nums = [];
  for (const v of vals) {
    if (isErr(v)) xlerr(v.err);
    if (typeof v === 'number') nums.push(v);
    else if (typeof v === 'boolean' && opts.bools) nums.push(v ? 1 : 0);
    else if (typeof v === 'string' && opts.text) { const n = Number(v.replace(/,/g, '')); if (!isNaN(n) && v.trim() !== '') nums.push(n); }
  }
  return nums;
}

function wildcardToRegex(pat) {
  let out = '';
  for (const ch of pat) {
    if (ch === '*') out += '.*';
    else if (ch === '?') out += '.';
    else if (ch === '~' ) { out += '~'; }
    else out += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  out = out.replace(/~\*/g, '\\*').replace(/~\?/g, '\\?').replace(/~~/g, '~');
  return new RegExp('^' + out + '$', 'i');
}
function makeCriteria(crit, ctx) {
  let v = crit;
  if (isRange(v)) v = intersectScalar(v, ctx);
  checkErr(v);
  if (typeof v === 'number') return x => typeof x === 'number' && cmpNum(x, v) === 0;
  if (typeof v === 'boolean') return x => typeof x === 'boolean' && x === v;
  if (v == null) return x => x == null || x === '';
  const s = String(v);
  const m = /^(<=|>=|<>|=|<|>)([\s\S]*)$/.exec(s);
  if (m) {
    const op = m[1], rest = m[2].trim();
    const num = Number(rest.replace(/,/g, ''));
    const isNum = rest !== '' && !isNaN(num);
    const isDate = !isNum && tryParseDateStr(rest);
    const dval = isDate;
    const cmpWith = x => {
      let xv = x;
      if (typeof xv === 'string') { const nx = Number(xv.replace(/,/g, '')); if (!isNaN(nx) && xv.trim() !== '') xv = nx; else if (dval) xv = tryParseDateStr(xv); }
      if (dval && typeof xv === 'number') { switch (op) { case '=': return xv === dval; case '<>': return xv !== dval; case '<': return xv < dval; case '>': return xv > dval; case '<=': return xv <= dval; case '>=': return xv >= dval; } }
      if (isNum) {
        if (typeof xv !== 'number') return op === '<>';
        switch (op) { case '=': return xv === num; case '<>': return xv !== num; case '<': return xv < num; case '>': return xv > num; case '<=': return xv <= num; case '>=': return xv >= num; }
      }
      const xs = toStr(xv, ctx).toLowerCase(), ys = rest.toLowerCase();
      switch (op) { case '=': case '': return xs === ys; case '<>': return xs !== ys; case '<': return xs < ys; case '>': return xs > ys; case '<=': return xs <= ys; case '>=': return xs >= ys; }
      return false;
    };
    if (op === '=') { const eq = makeCriteria(rest === '' ? '' : rest, ctx); if (typeof rest === 'string' && /[*?]/.test(rest)) return x => typeof x === 'string' && wildcardToRegex(rest).test(x); return x => !isErr(x) && eq(x); }
    return x => { if (isErr(x)) return false; return cmpWith(x); };
  }
  if (/[*?]/.test(s)) return x => !isErr(x) && typeof x === 'string' && wildcardToRegex(s).test(x);
  const low = s.toLowerCase();
  const numLow = Number(low.replace(/,/g, ''));
  return x => {
    if (isErr(x)) return false;
    if (x == null) return low === '';
    if (typeof x === 'number') return !isNaN(numLow) && low !== '' && cmpNum(x, numLow) === 0;
    return String(x).toLowerCase() === low;
  };
}
function range1D(a, ctx) {
  const rv = _range(a, ctx);
  if (!rv) return null;
  if (rv.h === 1 && rv.w >= 1) return { vals: Array.from({ length: rv.w }, (_, j) => rv.at(0, j)), dim: 'row' };
  if (rv.w === 1) return { vals: Array.from({ length: rv.h }, (_, i) => rv.at(i, 0)), dim: 'col' };
  return null;
}

defFn('SUM', 'Math & Trig', 'SUM(number1, [number2], ...)', 'Adds its arguments.', (a, ctx) => numbersOf(a, ctx, { text: false }).reduce((s, x) => s + x, 0));
defFn('AVERAGE', 'Math & Trig', 'AVERAGE(number1, ...)', 'Arithmetic mean of the arguments.', (a, ctx) => { const n = numbersOf(a, ctx); return n.length ? n.reduce((s, x) => s + x, 0) / n.length : xlerr('#DIV/0!'); });
defFn('COUNT', 'Math & Trig', 'COUNT(value1, ...)', 'Counts how many numbers are in the list of arguments.', (a, ctx) => numbersOf(a, ctx, { bools: false, text: false }).length);
defFn('COUNTA', 'Math & Trig', 'COUNTA(value1, ...)', 'Counts how many values are not empty.', (a, ctx) => flatten(a, ctx).length);
defFn('COUNTBLANK', 'Math & Trig', 'COUNTBLANK(range)', 'Counts the number of empty cells in a range.', (a, ctx) => {
  const rv = _range(a, ctx);
  if (!rv) return _ev(a, ctx) == null ? 1 : 0;
  let cnt = 0;
  for (let i = 0; i < rv.h; i++) for (let j = 0; j < rv.w; j++) { const v = rv.at(i, j); if (v == null || v === '') cnt++; }
  return cnt;
});
defFn('COUNTIF', 'Math & Trig', 'COUNTIF(range, criteria)', 'Counts cells that meet a criterion.', (a, ctx) => {
  const rv = _range(a[0], ctx); if (!rv) return 0;
  const test = makeCriteria(_ev(a[1], ctx), ctx);
  let cnt = 0;
  for (let i = 0; i < rv.h; i++) for (let j = 0; j < rv.w; j++) { const v = rv.at(i, j); if (v != null && test(v)) cnt++; }
  return cnt;
});
defFn('COUNTIFS', 'Math & Trig', 'COUNTIFS(range1, criteria1, ...)', 'Counts cells that meet multiple criteria.', (a, ctx) => {
  if (a.length < 2 || a.length % 2) return xlerr('#VALUE!');
  const pairs = [];
  for (let i = 0; i < a.length; i += 2) {
    const rv = _range(a[i], ctx);
    if (!rv) return xlerr('#VALUE!');
    pairs.push({ rv, test: makeCriteria(_ev(a[i + 1], ctx), ctx) });
  }
  const h = pairs[0].rv.h, w = pairs[0].rv.w;
  let cnt = 0;
  for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) {
    let ok = true;
    for (const p of pairs) { if (p.rv.h !== h || p.rv.w !== w) return xlerr('#VALUE!'); const v = p.rv.at(i, j); if (v == null || !p.test(v)) { ok = false; break; } }
    if (ok) cnt++;
  }
  return cnt;
});
defFn('SUMIF', 'Math & Trig', 'SUMIF(range, criteria, [sum_range])', 'Adds the cells specified by a criterion.', (a, ctx) => {
  const rv = _range(a[0], ctx); if (!rv) return 0;
  const test = makeCriteria(_ev(a[1], ctx), ctx);
  const sumRv = a[2] ? _range(a[2], ctx) : rv;
  let sum = 0;
  for (let i = 0; i < rv.h; i++) for (let j = 0; j < rv.w; j++) {
    const v = rv.at(i, j);
    if (v != null && test(v)) {
      const sv = sumRv ? (sumRv.at(Math.min(i, sumRv.h - 1), Math.min(j, sumRv.w - 1))) : null;
      if (typeof sv === 'number') sum += sv;
      else if (typeof sv === 'string' && sv.trim() !== '' && !isNaN(Number(sv))) sum += Number(sv);
    }
  }
  return sum;
});
defFn('SUMIFS', 'Math & Trig', 'SUMIFS(sum_range, range1, criteria1, ...)', 'Adds cells that meet multiple criteria.', (a, ctx) => {
  if (a.length < 3 || (a.length - 1) % 2) return xlerr('#VALUE!');
  const sumRv = _range(a[0], ctx); if (!sumRv) return 0;
  const pairs = [];
  for (let i = 1; i < a.length; i += 2) {
    const rv = _range(a[i], ctx);
    if (!rv) return xlerr('#VALUE!');
    pairs.push({ rv, test: makeCriteria(_ev(a[i + 1], ctx), ctx) });
  }
  let sum = 0;
  for (let i = 0; i < sumRv.h; i++) for (let j = 0; j < sumRv.w; j++) {
    let ok = true;
    for (const p of pairs) { const v = p.rv.at(i, j); if (v == null || !p.test(v)) { ok = false; break; } }
    if (ok) { const sv = sumRv.at(i, j); if (typeof sv === 'number') sum += sv; }
  }
  return sum;
});
defFn('SUMPRODUCT', 'Math & Trig', 'SUMPRODUCT(array1, [array2], ...)', 'Multiplies arrays and returns the sum of products.', (a, ctx) => {
  const arrs = a.map(x => { const rv = _range(x, ctx); if (!rv) return null; const m = []; for (let i = 0; i < rv.h; i++) { const row = []; for (let j = 0; j < rv.w; j++) row.push(rv.at(i, j)); m.push(row); } return m; });
  if (arrs.some(x => x === null)) return xlerr('#VALUE!');
  const h = arrs[0].length, w = arrs[0][0].length;
  let sum = 0;
  for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) {
    let prod = 1;
    for (const m of arrs) {
      if (m.length !== h || m[0].length !== w) return xlerr('#VALUE!');
      let v = m[i][j];
      if (isErr(v)) xlerr(v.err);
      prod *= typeof v === 'number' ? v : (typeof v === 'boolean' ? (v ? 1 : 0) : 0);
    }
    sum += prod;
  }
  return sum;
});
defFn('MIN', 'Math & Trig', 'MIN(number1, ...)', 'Smallest value.', (a, ctx) => { const n = numbersOf(a, ctx); return n.length ? Math.min(...n) : 0; });
defFn('MAX', 'Math & Trig', 'MAX(number1, ...)', 'Largest value.', (a, ctx) => { const n = numbersOf(a, ctx); return n.length ? Math.max(...n) : 0; });
defFn('MEDIAN', 'Math & Trig', 'MEDIAN(number1, ...)', 'Median of the numbers.', (a, ctx) => { const n = numbersOf(a, ctx).sort(cmpNum); return n.length ? (n.length % 2 ? n[(n.length - 1) / 2] : (n[n.length / 2 - 1] + n[n.length / 2]) / 2) : xlerr('#NUM!'); });
defFn('ABS', 'Math & Trig', 'ABS(number)', 'Absolute value.', (a, ctx) => Math.abs(_num(a[0], ctx)));
defFn('SIGN', 'Math & Trig', 'SIGN(number)', 'Sign of a number.', (a, ctx) => Math.sign(_num(a[0], ctx)));
defFn('SQRT', 'Math & Trig', 'SQRT(number)', 'Square root.', (a, ctx) => { const v = _num(a[0], ctx); if (v < 0) return xlerr('#NUM!'); return Math.sqrt(v); });
defFn('POWER', 'Math & Trig', 'POWER(number, power)', 'Number raised to a power.', (a, ctx) => Math.pow(_num(a[0], ctx), _num(a[1], ctx)));
defFn('EXP', 'Math & Trig', 'EXP(number)', 'e raised to a power.', (a, ctx) => Math.exp(_num(a[0], ctx)));
defFn('LN', 'Math & Trig', 'LN(number)', 'Natural logarithm.', (a, ctx) => { const v = _num(a[0], ctx); if (v <= 0) return xlerr('#NUM!'); return Math.log(v); });
defFn('LOG', 'Math & Trig', 'LOG(number, [base])', 'Logarithm to a base.', (a, ctx) => { const v = _num(a[0], ctx); const b = a[1] ? _num(a[1], ctx) : 10; if (v <= 0 || b <= 0) return xlerr('#NUM!'); return Math.log(v) / Math.log(b); });
defFn('LOG10', 'Math & Trig', 'LOG10(number)', 'Base-10 logarithm.', (a, ctx) => Math.log10(_num(a[0], ctx)));
defFn('MOD', 'Math & Trig', 'MOD(number, divisor)', 'Remainder after division.', (a, ctx) => { const d = _num(a[1], ctx); if (d === 0) return xlerr('#DIV/0!'); const n = _num(a[0], ctx); return n - d * Math.floor(n / d); });
defFn('INT', 'Math & Trig', 'INT(number)', 'Rounds down to nearest integer.', (a, ctx) => Math.floor(_num(a[0], ctx)));
defFn('TRUNC', 'Math & Trig', 'TRUNC(number, [digits])', 'Truncates to an integer.', (a, ctx) => { const d = a[1] ? _int(a[1], ctx) : 0; const f = Math.pow(10, d); return Math.trunc(_num(a[0], ctx) * f) / f; });
defFn('ROUND', 'Math & Trig', 'ROUND(number, digits)', 'Rounds to a specified number of digits.', (a, ctx) => { const d = a[1] ? _int(a[1], ctx) : 0; const f = Math.pow(10, d); return Math.sign(_num(a[0], ctx)) * Math.round(Math.abs(_num(a[0], ctx)) * f) / f; });
defFn('ROUNDUP', 'Math & Trig', 'ROUNDUP(number, digits)', 'Rounds away from zero.', (a, ctx) => { const d = a[1] ? _int(a[1], ctx) : 0; const f = Math.pow(10, d); const v = _num(a[0], ctx); return v > 0 ? Math.ceil(v * f) / f : -Math.ceil(-v * f) / f; });
defFn('ROUNDDOWN', 'Math & Trig', 'ROUNDDOWN(number, digits)', 'Rounds toward zero.', (a, ctx) => { const d = a[1] ? _int(a[1], ctx) : 0; const f = Math.pow(10, d); return Math.trunc(_num(a[0], ctx) * f) / f; });
defFn('PRODUCT', 'Math & Trig', 'PRODUCT(number1, ...)', 'Multiplies its arguments.', (a, ctx) => { const n = numbersOf(a, ctx); return n.length ? n.reduce((p, x) => p * x, 1) : 0; });
function secureRandomInt(maxExclusive) {
  if (!(maxExclusive > 1)) return 0;
  const max = Math.floor(4294967296 / maxExclusive) * maxExclusive;
  const values = new Uint32Array(1);
  let x;
  do { crypto.getRandomValues(values); x = values[0]; } while (x >= max);
  return x % maxExclusive;
}
defFn('RAND', 'Math & Trig', 'RAND()', 'Random number between 0 and 1.', () => (crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296));
defFn('RANDBETWEEN', 'Math & Trig', 'RANDBETWEEN(bottom, top)', 'Random integer between two values.', (a, ctx) => { const lo = Math.ceil(_num(a[0], ctx)), hi = Math.floor(_num(a[1], ctx)); return lo + secureRandomInt(hi - lo + 1); });
defFn('PI', 'Math & Trig', 'PI()', 'Value of pi.', () => Math.PI);
defFn('LARGE', 'Math & Trig', 'LARGE(array, k)', 'k-th largest value.', (a, ctx) => { const n = numbersOf([a[0]], ctx).sort((x, y) => y - x); const k = _int(a[1], ctx); if (k < 1 || k > n.length) return xlerr('#NUM!'); return n[k - 1]; });
defFn('SMALL', 'Math & Trig', 'SMALL(array, k)', 'k-th smallest value.', (a, ctx) => { const n = numbersOf([a[0]], ctx).sort(cmpNum); const k = _int(a[1], ctx); if (k < 1 || k > n.length) return xlerr('#NUM!'); return n[k - 1]; });

defFn('IF', 'Logical', 'IF(test, value_if_true, [value_if_false])', 'Returns one value if a condition is TRUE and another if FALSE.', (a, ctx) => {
  if (!a.length) return xlerr('#VALUE!');
  return _bool(a[0], ctx) ? (a[1] !== undefined ? _ev(a[1], ctx) : true) : (a[2] !== undefined ? _ev(a[2], ctx) : false);
});
defFn('AND', 'Logical', 'AND(logical1, ...)', 'TRUE if all arguments are TRUE.', (a, ctx) => { const vals = flatten(a, ctx); if (!vals.length) return xlerr('#VALUE!'); return vals.every(v => toBool(v, ctx)); });
defFn('OR', 'Logical', 'OR(logical1, ...)', 'TRUE if any argument is TRUE.', (a, ctx) => { const vals = flatten(a, ctx); if (!vals.length) return xlerr('#VALUE!'); return vals.some(v => toBool(v, ctx)); });
defFn('XOR', 'Logical', 'XOR(logical1, ...)', 'TRUE if an odd number of arguments are TRUE.', (a, ctx) => flatten(a, ctx).filter(v => toBool(v, ctx)).length % 2 === 1);
defFn('NOT', 'Logical', 'NOT(logical)', 'Reverses the logic of its argument.', (a, ctx) => !_bool(a[0], ctx));
defFn('TRUE', 'Logical', 'TRUE()', 'Logical value TRUE.', () => true);
defFn('FALSE', 'Logical', 'FALSE()', 'Logical value FALSE.', () => false);
defFn('IFERROR', 'Logical', 'IFERROR(value, value_if_error)', 'Returns value_if_error if the first argument is an error; otherwise the value.', (a, ctx) => {
  let v;
  try { v = _ev(a[0], ctx); } catch (e) { return a[1] !== undefined ? _ev(a[1], ctx) : null; }
  if (isErr(v)) return a[1] !== undefined ? _ev(a[1], ctx) : null;
  if (isRange(v)) return v;
  return v;
});
defFn('IFS', 'Logical', 'IFS(test1, value1, ...)', 'Checks conditions in order and returns the value for the first TRUE condition.', (a, ctx) => {
  if (!a.length || a.length % 2) return xlerr('#VALUE!');
  for (let i = 0; i < a.length; i += 2) if (_bool(a[i], ctx)) return _ev(a[i + 1], ctx);
  return xlerr('#N/A');
});
defFn('SWITCH', 'Logical', 'SWITCH(expr, value1, result1, ..., [default])', 'Compares an expression against a list of values.', (a, ctx) => {
  if (a.length < 3) return xlerr('#VALUE!');
  const expr = _ev(a[0], ctx);
  let i = 1;
  for (; i + 1 < a.length; i += 2) {
    const cand = _ev(a[i], ctx);
    if (compareVals(isRange(cand) ? intersectScalar(cand, ctx) : cand, isRange(expr) ? intersectScalar(expr, ctx) : expr) === 0) return _ev(a[i + 1], ctx);
  }
  return i < a.length ? _ev(a[i], ctx) : xlerr('#N/A');
});

defFn('CONCATENATE', 'Text', 'CONCATENATE(text1, ...)', 'Joins several text items into one.', (a, ctx) => a.map(x => _str(x, ctx)).join(''));
defFn('CONCAT', 'Text', 'CONCAT(text1, ...)', 'Combines text from multiple ranges.', (a, ctx) => flatten(a, ctx).map(v => toStr(v, ctx)).join(''));
defFn('TEXTJOIN', 'Text', 'TEXTJOIN(delimiter, ignore_empty, text1, ...)', 'Concatenates with a delimiter.', (a, ctx) => {
  const delim = _str(a[0], ctx), ign = a[1] === undefined ? true : _bool(a[1], ctx);
  const parts = flatten(a.slice(2), ctx).map(v => toStr(v, ctx));
  return (ign ? parts.filter(p => p !== '') : parts).join(delim);
});
defFn('LEFT', 'Text', 'LEFT(text, [num_chars])', 'Leftmost characters.', (a, ctx) => _str(a[0], ctx).slice(0, a[1] === undefined ? 1 : Math.max(0, _int(a[1], ctx))));
defFn('RIGHT', 'Text', 'RIGHT(text, [num_chars])', 'Rightmost characters.', (a, ctx) => { const n = a[1] === undefined ? 1 : Math.max(0, _int(a[1], ctx)); const s = _str(a[0], ctx); return n === 0 ? '' : s.slice(-n); });
defFn('MID', 'Text', 'MID(text, start, num_chars)', 'Characters from the middle of text.', (a, ctx) => { const st = _int(a[1], ctx); if (st < 1) return xlerr('#VALUE!'); return _str(a[0], ctx).substr(st - 1, Math.max(0, _int(a[2], ctx))); });
defFn('LEN', 'Text', 'LEN(text)', 'Length of text.', (a, ctx) => _str(a[0], ctx).length);
defFn('UPPER', 'Text', 'UPPER(text)', 'Converts text to uppercase.', (a, ctx) => _str(a[0], ctx).toUpperCase());
defFn('LOWER', 'Text', 'LOWER(text)', 'Converts text to lowercase.', (a, ctx) => _str(a[0], ctx).toLowerCase());
defFn('PROPER', 'Text', 'PROPER(text)', 'Capitalizes the first letter of each word.', (a, ctx) => _str(a[0], ctx).replace(/\w\S*/g, w => w[0].toUpperCase() + w.slice(1).toLowerCase()));
defFn('TRIM', 'Text', 'TRIM(text)', 'Removes leading/trailing spaces and collapses doubles.', (a, ctx) => _str(a[0], ctx).replace(/\s+/g, ' ').trim());
defFn('REPLACE', 'Text', 'REPLACE(old_text, start, num_chars, new_text)', 'Replaces part of a text string.', (a, ctx) => {
  const s = _str(a[0], ctx), st = _int(a[1], ctx);
  if (st < 1) return xlerr('#VALUE!');
  return s.slice(0, st - 1) + _str(a[3], ctx) + s.slice(st - 1 + Math.max(0, _int(a[2], ctx)));
});
defFn('SUBSTITUTE', 'Text', 'SUBSTITUTE(text, old, new, [instance])', 'Substitutes new text for old text.', (a, ctx) => {
  const s = _str(a[0], ctx), old = _str(a[1], ctx), neu = _str(a[2], ctx);
  if (old === '') return s;
  if (a[3] === undefined) return s.split(old).join(neu);
  const inst = _int(a[3], ctx);
  if (inst < 1) return xlerr('#VALUE!');
  let idx = -1;
  for (let k = 0; k < inst; k++) { idx = s.indexOf(old, idx + 1); if (idx === -1) return s; }
  return s.slice(0, idx) + neu + s.slice(idx + old.length);
});
defFn('FIND', 'Text', 'FIND(find_text, within_text, [start])', 'Finds one text inside another (case-sensitive).', (a, ctx) => {
  const idx = _str(a[1], ctx).indexOf(_str(a[0], ctx), Math.max(0, (a[2] ? _int(a[2], ctx) : 1) - 1));
  return idx === -1 ? xlerr('#VALUE!') : idx + 1;
});
defFn('SEARCH', 'Text', 'SEARCH(find_text, within_text, [start])', 'Finds one text inside another (case-insensitive, wildcards).', (a, ctx) => {
  const needle = _str(a[0], ctx), hay = _str(a[1], ctx).toLowerCase();
  const pat = wildcardToRegex(needle.replace(/[*?]/g, m => m)).source.replace(/^\^|\$$/g, '');
  const m = new RegExp(pat, 'i').exec(hay.slice(Math.max(0, (a[2] ? _int(a[2], ctx) : 1) - 1)));
  return m ? m.index + (a[2] ? _int(a[2], ctx) : 1) : xlerr('#VALUE!');
});
defFn('EXACT', 'Text', 'EXACT(text1, text2)', 'Case-sensitive comparison.', (a, ctx) => _str(a[0], ctx) === _str(a[1], ctx));
defFn('REPT', 'Text', 'REPT(text, number_times)', 'Repeats text a given number of times.', (a, ctx) => { const n = _int(a[1], ctx); if (n < 0) return xlerr('#VALUE!'); return _str(a[0], ctx).repeat(Math.min(n, 50000)); });
defFn('TEXT', 'Text', 'TEXT(value, format_text)', 'Formats a value using a number format.', (a, ctx) => formatValue(_ev(a[0], ctx), _str(a[1], ctx)));
defFn('VALUE', 'Text', 'VALUE(text)', 'Converts a text string to a number.', (a, ctx) => {
  const s = _str(a[0], ctx).trim();
  if (s === '') return 0;
  if (/^-?\$?[\d,]*\.?\d+%$/.test(s)) { const n = Number(s.replace(/[$,%]/g, '')); return isNaN(n) ? xlerr('#VALUE!') : n / 100; }
  if (/^-?\$?[\d,]*\.?\d+$/.test(s)) { const n = Number(s.replace(/[$,]/g, '')); return isNaN(n) ? xlerr('#VALUE!') : n; }
  const d = tryParseDateStr(s);
  if (d != null) return d;
  return xlerr('#VALUE!');
});

defFn('VLOOKUP', 'Lookup & Reference', 'VLOOKUP(lookup_value, table_array, col_index, [range_lookup])', 'Looks in the first column and returns a value from another column.', (a, ctx) => {
  const lookup = _ev(a[0], ctx);
  const rv = _range(a[1], ctx);
  if (!rv) return xlerr('#VALUE!');
  const ci = _int(a[2], ctx);
  if (ci < 1) return xlerr('#VALUE!');
  if (ci > rv.w) return xlerr('#REF!');
  const approx = a[3] === undefined ? true : _bool(a[3], ctx);
  let found = -1;
  if (!approx) {
    const test = typeof lookup === 'string' && /[*?]/.test(lookup) ? x => typeof x === 'string' && wildcardToRegex(lookup).test(x)
      : x => compareVals(x, isRange(lookup) ? intersectScalar(lookup, ctx) : lookup) === 0 && !(x == null);
    for (let i = 0; i < rv.h; i++) { const v = rv.at(i, 0); if (v != null && test(v)) { found = i; break; } }
  } else {
    let best = null;
    const lv = isRange(lookup) ? intersectScalar(lookup, ctx) : lookup;
    for (let i = 0; i < rv.h; i++) {
      const v = rv.at(i, 0);
      if (v == null || typeof v !== typeof lv && !(typeof v === 'number' && typeof lv === 'number')) continue;
      if (compareVals(v, lv) <= 0) { if (best === null || compareVals(v, best) >= 0) { best = v; found = i; } }
    }
  }
  if (found === -1) return xlerr('#N/A');
  return rv.at(found, ci - 1);
});
defFn('HLOOKUP', 'Lookup & Reference', 'HLOOKUP(lookup_value, table_array, row_index, [range_lookup])', 'Looks in the first row and returns a value from another row.', (a, ctx) => {
  const lookup = _ev(a[0], ctx);
  const rv = _range(a[1], ctx);
  if (!rv) return xlerr('#VALUE!');
  const ri = _int(a[2], ctx);
  if (ri < 1) return xlerr('#VALUE!');
  if (ri > rv.h) return xlerr('#REF!');
  const approx = a[3] === undefined ? true : _bool(a[3], ctx);
  let found = -1;
  if (!approx) {
    for (let j = 0; j < rv.w; j++) { const v = rv.at(0, j); if (v != null && compareVals(v, isRange(lookup) ? intersectScalar(lookup, ctx) : lookup) === 0) { found = j; break; } }
  } else {
    let best = null;
    const lv = isRange(lookup) ? intersectScalar(lookup, ctx) : lookup;
    for (let j = 0; j < rv.w; j++) {
      const v = rv.at(0, j);
      if (v == null) continue;
      if (compareVals(v, lv) <= 0) { if (best === null || compareVals(v, best) >= 0) { best = v; found = j; } }
    }
  }
  if (found === -1) return xlerr('#N/A');
  return rv.at(ri - 1, found);
});
defFn('XLOOKUP', 'Lookup & Reference', 'XLOOKUP(lookup_value, lookup_array, return_array, [if_not_found], [match_mode])', 'Searches a range and returns a matching value.', (a, ctx) => {
  const lookup = _ev(a[0], ctx);
  const lk = range1D(a[1], ctx), rt = range1D(a[2], ctx);
  if (!lk || !rt) return xlerr('#VALUE!');
  if (lk.vals.length !== rt.vals.length) return xlerr('#VALUE!');
  const mode = a[4] === undefined ? 0 : _int(a[4], ctx);
  const lv = isRange(lookup) ? intersectScalar(lookup, ctx) : lookup;
  let found = -1;
  if (mode === 0 || mode === 2) {
    const test = (mode === 2 || (typeof lv === 'string' && /[*?]/.test(lv)))
      ? x => typeof x === 'string' && wildcardToRegex(String(lv)).test(x)
      : x => x != null && compareVals(x, lv) === 0;
    for (let i = 0; i < lk.vals.length; i++) if (test(lk.vals[i])) { found = i; break; }
    if (found === -1 && a[3] !== undefined) return _ev(a[3], ctx);
  } else if (mode === -1 || mode === 1) {
    let bestIdx = -1, bestV = null;
    for (let i = 0; i < lk.vals.length; i++) {
      const v = lk.vals[i];
      if (v == null) continue;
      const c = compareVals(v, lv);
      if (c === 0) { bestIdx = i; bestV = v; break; }
      if (mode === -1 && c < 0) { if (bestV === null || compareVals(v, bestV) >= 0) { bestV = v; bestIdx = i; } }
      if (mode === 1 && c > 0) { if (bestV === null || compareVals(v, bestV) <= 0) { bestV = v; bestIdx = i; } }
    }
    if (bestIdx === -1 && a[3] !== undefined) return _ev(a[3], ctx);
    found = bestIdx;
  }
  if (found === -1) return xlerr('#N/A');
  return rt.vals[found];
});
defFn('INDEX', 'Lookup & Reference', 'INDEX(array, row_num, [column_num])', 'Returns a value at the intersection of a row and column.', (a, ctx) => {
  const rv = _range(a[0], ctx);
  if (!rv) return _ev(a[0], ctx);
  let r = a[1] === undefined ? 0 : _int(a[1], ctx);
  let c = a[2] === undefined ? (rv.h === 1 ? 0 : -1) : _int(a[2], ctx);
  if (c === -1 && rv.h > 1 && rv.w > 1) c = 0;
  if (rv.h === 1 && a[2] === undefined && r > 0) { c = r; r = 1; }
  if (rv.w === 1 && a[2] === undefined) {  }
  if (r < 0 || c < 0 || r > rv.h || c > rv.w) return xlerr('#REF!');
  if ((r === 0 || c === 0)) {
    if (r === 0 && c === 0) return rv;
    if (r === 0) return rangeValue(rv.sid, rv.r1, rv.c1 + c - 1, rv.r2, rv.c1 + c - 1);
    return rangeValue(rv.sid, rv.r1 + r - 1, rv.c1, rv.r1 + r - 1, rv.c2);
  }
  return rv.at(r - 1, c - 1);
});
defFn('MATCH', 'Lookup & Reference', 'MATCH(lookup_value, lookup_array, [match_type])', 'Position of an item in a range.', (a, ctx) => {
  const lv = isRange(_ev(a[0], ctx)) ? intersectScalar(_ev(a[0], ctx), ctx) : _ev(a[0], ctx);
  const arr = range1D(a[1], ctx);
  if (!arr) return xlerr('#N/A');
  const type = a[2] === undefined ? 1 : _int(a[2], ctx);
  if (type === 0) {
    const test = typeof lv === 'string' && /[*?]/.test(lv) ? x => typeof x === 'string' && wildcardToRegex(lv).test(x) : x => x != null && compareVals(x, lv) === 0;
    for (let i = 0; i < arr.vals.length; i++) if (test(arr.vals[i])) return i + 1;
    return xlerr('#N/A');
  }
  if (type === 1) {
    let best = -1;
    for (let i = 0; i < arr.vals.length; i++) { const v = arr.vals[i]; if (v == null) continue; if (compareVals(v, lv) <= 0) { if (best === -1 || compareVals(v, arr.vals[best]) >= 0) best = i; } }
    return best === -1 ? xlerr('#N/A') : best + 1;
  }
  let best = -1;
  for (let i = 0; i < arr.vals.length; i++) { const v = arr.vals[i]; if (v == null) continue; if (compareVals(v, lv) >= 0) { if (best === -1 || compareVals(v, arr.vals[best]) <= 0) best = i; } }
  return best === -1 ? xlerr('#N/A') : best + 1;
});
defFn('INDIRECT', 'Lookup & Reference', 'INDIRECT(ref_text)', 'Returns a reference specified by a text string.', (a, ctx) => {
  const s = _str(a[0], ctx).trim();
  if (!s) return xlerr('#REF!');
  try {
    const toks = lexFormula(s);
    const tk = toks[0];
    if (!tk) return xlerr('#REF!');
    if (tk.t === 'ref') { const sid = tk.sheet == null ? ctx.sid : sheetIdByName(tk.sheet); if (sid == null) return xlerr('#REF!'); return getComputedCell(sid, tk.r, tk.c); }
    if (tk.t === 'range') { const sid = tk.sheet == null ? ctx.sid : sheetIdByName(tk.sheet); if (sid == null) return xlerr('#REF!'); return rangeValue(sid, tk.r1, tk.c1, tk.r2, tk.c2); }
    if (tk.t === 'colrange') { const sid = tk.sheet == null ? ctx.sid : sheetIdByName(tk.sheet); if (sid == null) return xlerr('#REF!'); return rangeValue(sid, 0, tk.c1, MAX_ROWS - 1, tk.c2); }
    if (tk.t === 'rowrange') { const sid = tk.sheet == null ? ctx.sid : sheetIdByName(tk.sheet); if (sid == null) return xlerr('#REF!'); return rangeValue(sid, tk.r1, 0, tk.r2, MAX_COLS - 1); }
    return xlerr('#REF!');
  } catch (e) { return xlerr('#REF!'); }
});
defFn('ROW', 'Lookup & Reference', 'ROW([reference])', 'Row number of a reference.', (a, ctx) => {
  if (a[0] && a[0].t === 'ref') return a[0].r + 1;
  if (a[0] && a[0].t === 'range') return a[0].r1 + 1;
  return ctx.r + 1;
});
defFn('COLUMN', 'Lookup & Reference', 'COLUMN([reference])', 'Column number of a reference.', (a, ctx) => {
  if (a[0] && a[0].t === 'ref') return a[0].c + 1;
  if (a[0] && a[0].t === 'range') return a[0].c1 + 1;
  return ctx.c + 1;
});
defFn('ROWS', 'Lookup & Reference', 'ROWS(array)', 'Number of rows in a reference.', (a, ctx) => { const rv = _range(a[0], ctx); return rv ? rv.h : 1; });
defFn('COLUMNS', 'Lookup & Reference', 'COLUMNS(array)', 'Number of columns in a reference.', (a, ctx) => { const rv = _range(a[0], ctx); return rv ? rv.w : 1; });
defFn('ADDRESS', 'Lookup & Reference', 'ADDRESS(row, column, [abs_num], [a1], [sheet_text])', 'Creates a cell address as text.', (a, ctx) => {
  const r = _int(a[0], ctx), c = _int(a[1], ctx);
  const abs = a[2] === undefined ? 1 : _int(a[2], ctx);
  if (r < 1 || c < 1) return xlerr('#VALUE!');
  const rp = (abs === 1 || abs === 3) ? '$' : '';
  const cp = (abs === 1 || abs === 2) ? '$' : '';
  let out = cp + colName(c - 1) + rp + r;
  if (a[4] !== undefined) out = _str(a[4], ctx) + '!' + out;
  return out;
});
defFn('CHOOSE', 'Lookup & Reference', 'CHOOSE(index_num, value1, ...)', 'Chooses a value from a list.', (a, ctx) => {
  const i = _int(a[0], ctx);
  if (i < 1 || i > a.length - 1) return xlerr('#VALUE!');
  return _ev(a[i], ctx);
});

defFn('TODAY', 'Date & Time', 'TODAY()', 'Current date as a serial number.', () => dateToSerial(new Date()) - (dateToSerial(new Date()) % 1));
defFn('NOW', 'Date & Time', 'NOW()', 'Current date and time as a serial number.', () => dateToSerial(new Date()));
defFn('DATE', 'Date & Time', 'DATE(year, month, day)', 'Serial number of a date.', (a, ctx) => {
  let y = _int(a[0], ctx), m = _int(a[1], ctx), d = _int(a[2], ctx);
  if (y < 0 || y > 9999) return xlerr('#NUM!');
  if (y < 1900) y += 1900;
  return dateToSerial(new Date(Date.UTC(y, m - 1, d)));
});
defFn('TIME', 'Date & Time', 'TIME(hour, minute, second)', 'Serial number of a time.', (a, ctx) => {
  const h = _int(a[0], ctx), m = _int(a[1], ctx), s = _int(a[2], ctx);
  const frac = (h * 3600 + m * 60 + s) / 86400;
  return frac % 1;
});
defFn('DAY', 'Date & Time', 'DAY(serial_number)', 'Day of the month.', (a, ctx) => serialToDate(_num(a[0], ctx)).getUTCDate());
defFn('MONTH', 'Date & Time', 'MONTH(serial_number)', 'Month of the year.', (a, ctx) => serialToDate(_num(a[0], ctx)).getUTCMonth() + 1);
defFn('YEAR', 'Date & Time', 'YEAR(serial_number)', 'Year of a date.', (a, ctx) => serialToDate(_num(a[0], ctx)).getUTCFullYear());
defFn('HOUR', 'Date & Time', 'HOUR(serial_number)', 'Hour of the time.', (a, ctx) => serialToDate(_num(a[0], ctx)).getUTCHours());
defFn('MINUTE', 'Date & Time', 'MINUTE(serial_number)', 'Minute of the time.', (a, ctx) => serialToDate(_num(a[0], ctx)).getUTCMinutes());
defFn('SECOND', 'Date & Time', 'SECOND(serial_number)', 'Second of the time.', (a, ctx) => serialToDate(_num(a[0], ctx)).getUTCSeconds());
defFn('WEEKDAY', 'Date & Time', 'WEEKDAY(serial_number, [type])', 'Day of the week as a number.', (a, ctx) => {
  const d = serialToDate(_num(a[0], ctx)).getUTCDay();
  const type = a[1] === undefined ? 1 : _int(a[1], ctx);
  if (type === 1) return d + 1;
  if (type === 2) return d === 0 ? 7 : d;
  if (type === 3) return d === 0 ? 6 : d - 1;
  return d + 1;
});
defFn('WEEKNUM', 'Date & Time', 'WEEKNUM(serial_number)', 'Week number of the year.', (a, ctx) => {
  const d = serialToDate(_num(a[0], ctx));
  const start = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.floor((d - start) / (7 * DAY_MS)) + 1;
});
defFn('DATEDIF', 'Date & Time', 'DATEDIF(start, end, unit)', 'Difference between two dates.', (a, ctx) => {
  const s = serialToDate(_num(a[0], ctx)), e = serialToDate(_num(a[1], ctx));
  const unit = _str(a[2], ctx).toUpperCase();
  if (e < s) return xlerr('#NUM!');
  const y = e.getUTCFullYear() - s.getUTCFullYear();
  const mo = e.getUTCMonth() - s.getUTCMonth();
  const dy = e.getUTCDate() - s.getUTCDate();
  if (unit === 'Y') return dy < 0 ? y - 1 : y;
  if (unit === 'M') return dy < 0 ? y * 12 + mo - 1 : y * 12 + mo;
  if (unit === 'D') return Math.round((_num(a[1], ctx)) - (_num(a[0], ctx)));
  if (unit === 'MD') return dy < 0 ? e.getUTCDate() - serialToDate(Date.UTC(e.getUTCFullYear(), e.getUTCMonth() - 1, s.getUTCDate()) / DAY_MS) : dy;
  if (unit === 'YM') return (mo - (dy < 0 ? 1 : 0) + 12) % 12;
  if (unit === 'YD') {
    let anchor = new Date(Date.UTC(e.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate()));
    if (anchor > e) anchor = new Date(Date.UTC(e.getUTCFullYear() - 1, s.getUTCMonth(), s.getUTCDate()));
    return Math.round(_num(a[1], ctx) - dateToSerial(anchor));
  }
  return xlerr('#NUM!');
});
defFn('EDATE', 'Date & Time', 'EDATE(start_date, months)', 'Date that is the given number of months before/after.', (a, ctx) => {
  const s = serialToDate(_num(a[0], ctx));
  const m = _int(a[1], ctx);
  return dateToSerial(new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + m, s.getUTCDate())));
});
defFn('EOMONTH', 'Date & Time', 'EOMONTH(start_date, months)', 'Last day of the month after the start date.', (a, ctx) => {
  const s = serialToDate(_num(a[0], ctx));
  const m = _int(a[1], ctx);
  return dateToSerial(new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + m + 1, 0)));
});
defFn('DATEVALUE', 'Date & Time', 'DATEVALUE(date_text)', 'Converts a date string to a serial number.', (a, ctx) => {
  const d = tryParseDateStr(_str(a[0], ctx));
  return d == null ? xlerr('#VALUE!') : Math.floor(d);
});

defFn('PMT', 'Financial', 'PMT(rate, nper, pv, [fv], [type])', 'Payment for a loan based on constant payments.', (a, ctx) => {
  const r = _num(a[0], ctx), n = _num(a[1], ctx), pv = _num(a[2], ctx);
  const fv = a[3] === undefined ? 0 : _num(a[3], ctx);
  const type = a[4] === undefined ? 0 : _int(a[4], ctx);
  if (n === 0) return xlerr('#DIV/0!');
  let pmt;
  if (r === 0) pmt = -(pv + fv) / n;
  else { const f = Math.pow(1 + r, n); pmt = -(pv * f + fv) * r / ((f - 1) * (1 + r * type)); }
  return pmt;
});
defFn('FV', 'Financial', 'FV(rate, nper, pmt, [pv], [type])', 'Future value of an investment.', (a, ctx) => {
  const r = _num(a[0], ctx), n = _num(a[1], ctx), pmt = _num(a[2], ctx);
  const pv = a[3] === undefined ? 0 : _num(a[3], ctx);
  const type = a[4] === undefined ? 0 : _int(a[4], ctx);
  if (r === 0) return -(pv + pmt * n);
  const f = Math.pow(1 + r, n);
  return -(pv * f + pmt * (1 + r * type) * (f - 1) / r);
});
defFn('PV', 'Financial', 'PV(rate, nper, pmt, [fv], [type])', 'Present value of an investment.', (a, ctx) => {
  const r = _num(a[0], ctx), n = _num(a[1], ctx), pmt = _num(a[2], ctx);
  const fv = a[3] === undefined ? 0 : _num(a[3], ctx);
  const type = a[4] === undefined ? 0 : _int(a[4], ctx);
  if (r === 0) return -(fv + pmt * n);
  const f = Math.pow(1 + r, n);
  return -(fv + pmt * (1 + r * type) * (f - 1) / r) / f;
});
defFn('NPV', 'Financial', 'NPV(rate, value1, ...)', 'Net present value of an investment.', (a, ctx) => {
  const r = _num(a[0], ctx);
  const vals = flatten(a.slice(1), ctx).filter(v => typeof v === 'number');
  let npv = 0;
  vals.forEach((v, i) => { npv += v / Math.pow(1 + r, i + 1); });
  return npv;
});
defFn('IRR', 'Financial', 'IRR(values, [guess])', 'Internal rate of return.', (a, ctx) => {
  const vals = flatten([a[0]], ctx).map(v => toNum(v, ctx));
  if (vals.length < 2) return xlerr('#NUM!');
  let guess = a[1] === undefined ? 0.1 : _num(a[1], ctx);
  const npvAt = r => vals.reduce((s, v, i) => s + v / Math.pow(1 + r, i), 0);
  let r = guess;
  for (let it = 0; it < 60; it++) {
    const f = npvAt(r);
    const d = (npvAt(r + 1e-6) - f) / 1e-6;
    if (Math.abs(d) < 1e-12) break;
    const nr = r - f / d;
    if (!isFinite(nr)) break;
    if (Math.abs(nr - r) < 1e-9) return nr;
    r = nr <= -1 ? (r - 1) / 2 - 1e-6 : nr;
  }

  let lo = -0.9999, hi = 10;
  if (npvAt(lo) * npvAt(hi) > 0) return xlerr('#NUM!');
  for (let it = 0; it < 200; it++) {
    const mid = (lo + hi) / 2;
    if (npvAt(lo) * npvAt(mid) <= 0) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
});

defFn('SPARKLINE', 'Sparkline', 'SPARKLINE(range, [type])', 'Draws a mini chart in the cell from numeric values. Type: "line" (default), "bar", or "winloss".', (a, ctx) => {
  const vals = numbersOf([a[0]], ctx, { text: false, bools: false });
  if (!vals.length) return xlerr('#VALUE!');
  let type = 'line';
  if (a[1] !== undefined) {
    const t = String(_str(a[1], ctx)).toLowerCase();
    if (t.startsWith('b')) type = 'bar';
    else if (t.startsWith('w')) type = 'winloss';
  }
  return { __spark: { values: vals, type } };
});

let WB = null;

const UI = {};
const R = { canvas: null, ctx: null, dpr: 1, w: 0, h: 0, layout: null };
const SEL = { ranges: [], active: { r: 0, c: 0 }, activeIdx: 0, sheetId: null };
let remotePresence = [];

const ZOOM_MIN = 0.3, ZOOM_MAX = 4;
const VIEW = { zoom: 1, showFormulaBar: true, showHeadings: true, showFormulas: false };
const Clip = { cells: null, cut: null, marquee: null, formats: null, src: null, text: null };
const Edit = { active: false, r: 0, c: 0, cursorMode: false, fromFormulaBar: false, refMode: false, lastRef: null, dirty: false };
const Mouse = { mode: null, startCell: null, anchor: null, baseSel: null, data: null };
const Hover = { col: -1, row: -1, handle: false, sb: null };
const FillState = { last: null };
const PaintState = { active: false, sticky: false, style: null, ranges: null };
const DragState = { active: false, from: null, to: null };

class AxisModel {
  constructor(defSize, max, hardMax) {
    this.def = defSize; this.max = max; this.hardMax = hardMax != null ? hardMax : max;
    this.meta = new Map();
    this._sorted = []; this._prefix = []; this._dirty = true; this._total = 0;
  }
  sizeOf(i) {
    const m = this.meta.get(i);
    if (!m) return this.def;
    if (m.hidden || m.fhidden) return 0;
    return m.size == null ? this.def : m.size;
  }
  visible(i) { const m = this.meta.get(i); return !(m && (m.hidden || m.fhidden)); }
  set(i, patch) {
    const cur = this.meta.get(i) || {};
    const next = Object.assign({}, cur, patch);
    if ((next.size == null || next.size === this.def) && !next.hidden && !next.fhidden) this.meta.delete(i);
    else this.meta.set(i, next);
    this._dirty = true;
  }
  get(i) { return this.meta.get(i) || {}; }
  _rebuild() {
    this._sorted = [...this.meta.keys()].sort((a, b) => a - b);
    this._prefix = new Array(this._sorted.length + 1);
    this._prefix[0] = 0;
    for (let k = 0; k < this._sorted.length; k++) {
      const m = this.meta.get(this._sorted[k]);
      const s = (m.hidden || m.fhidden) ? 0 : (m.size == null ? this.def : m.size);
      this._prefix[k + 1] = this._prefix[k] + s;
    }
    const lastIdx = this._sorted.length ? this._sorted[this._sorted.length - 1] + 1 : 0;
    const cap = Math.max(this.max, lastIdx);
    this._total = lastIdx * this.def - (this._sorted.length * this.def) + this._prefix[this._sorted.length] + (cap - lastIdx) * this.def;
    this._dirty = false;
  }
  offsetOf(i) {
    if (this._dirty) this._rebuild();
    let lo = 0, hi = this._sorted.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this._sorted[mid] < i) lo = mid + 1; else hi = mid; }
    return (i - lo) * this.def + this._prefix[lo];
  }
  indexAt(y) {
    if (this._dirty) this._rebuild();
    let lo = 0, hi = this.max - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.offsetOf(mid) <= y) lo = mid; else hi = mid - 1;
    }
    return lo;
  }
  total() { if (this._dirty) this._rebuild(); return this._total; }
  invalidate() { this._dirty = true; }

  setMax(n) {
    if (n <= this.max) return false;
    this.max = Math.min(n, this.hardMax);
    this._dirty = true;
    return true;
  }
}

function makeSheet(name, id) {
  return {
    id: id || uid(), name, tabColor: null,
    cells: new Map(),
    notes: new Map(),
    rows: new AxisModel(DEF.rowH, GRID_INIT, MAX_ROWS),
    cols: new AxisModel(DEF.colW, GRID_INIT, MAX_COLS),
    merges: [],
    mergeMap: new Map(),
    freeze: { r: 0, c: 0 },
    charts: [],
    showGridlines: true,
    usedMax: { r: 0, c: 0 }
  };
}

function growExtent(sh, needR, needC) {
  if (!sh) return false;
  let changed = false;
  if (needR > sh.rows.max && sh.rows.max < MAX_ROWS) {
    let t = Math.ceil(needR / GRID_STEP) * GRID_STEP;
    if (t < sh.rows.max + GRID_STEP) t = sh.rows.max + GRID_STEP;
    changed = sh.rows.setMax(Math.min(t, MAX_ROWS)) || changed;
  }
  if (needC > sh.cols.max && sh.cols.max < MAX_COLS) {
    let t = Math.ceil(needC / GRID_STEP) * GRID_STEP;
    if (t < sh.cols.max + GRID_STEP) t = sh.cols.max + GRID_STEP;
    changed = sh.cols.setMax(Math.min(t, MAX_COLS)) || changed;
  }
  return changed;
}
function rebuildMergeMap(sh) {
  sh.mergeMap = new Map();
  for (const m of sh.merges) {
    for (let r = m.r1; r <= m.r2; r++) for (let c = m.c1; c <= m.c2; c++) sh.mergeMap.set(key(r, c), m);
  }
}
function mergeAt(sh, r, c) { return sh.mergeMap.get(key(r, c)) || null; }
function sheetById(id) { return WB.sheets.find(s => s.id === id) || null; }
function sheetByName(name) { const low = name.toLowerCase(); return WB.sheets.find(s => s.name.toLowerCase() === low) || null; }
function sheetIdByName(name) { const s = sheetByName(name); return s ? s.id : null; }
function activeSheet() { return sheetById(WB.activeSheetId) || WB.sheets[0]; }

function visibleSheets() { return WB.sheets.slice(); }
function getRawCell(sid, r, c) {
  const sh = sheetById(sid);
  if (!sh) return undefined;
  return sh.cells.get(key(r, c));
}
function ensureCell(sh, r, c) {
  const k = key(r, c);
  let cell = sh.cells.get(k);
  if (!cell) { cell = { v: null, f: null, s: null, cv: undefined, ast: undefined }; sh.cells.set(k, cell); }
  return cell;
}
function isCellEmpty(cell) { return cell && cell.v == null && !cell.f && !cell.s; }

function usedRange(sh) {
  let mr = 0, mc = 0;
  for (const [k, cell] of sh.cells) { const [rs, cs] = k.split(','); const r = +rs, c = +cs; if (cell.v != null || cell.f || cell.s) { if (r > mr) mr = r; if (c > mc) mc = c; } }
  for (const m of sh.merges) { if (m.r2 > mr) mr = m.r2; if (m.c2 > mc) mc = m.c2; }
  for (const ch of sh.charts) { mr = Math.max(mr, Math.floor((ch.y + ch.h) / DEF.rowH)); mc = Math.max(mc, Math.floor((ch.x + ch.w) / DEF.colW)); }
  return { r1: 0, c1: 0, r2: Math.min(mr, MAX_ROWS - 1), c2: Math.min(mc, MAX_COLS - 1) };
}

function writeCell(sh, r, c, patch) {
  if (r >= sh.rows.max || c >= sh.cols.max) growExtent(sh, r + 1, c + 1);
  const k = key(r, c);
  let cell = sh.cells.get(k);
  const hadFormula = !!(cell && cell.f);

  if (cell && !cell.f && typeof cell.v === 'number' && patch && !patch.f &&
      'v' in patch && typeof patch.v === 'number' && patch.v !== cell.v)
    glideNumber(sh, r, c, cell.v, patch.v, (patch.s && patch.s.numberFormat) || (cell.s && cell.s.numberFormat) || 'General');
  if (patch == null) patch = { v: null, f: null, s: null };
  if (!cell) cell = ensureCell(sh, r, c);
  if ('v' in patch) cell.v = patch.v;
  if ('f' in patch) {
    cell.f = patch.f;
    cell.cv = undefined; cell.ast = undefined;
  }
  if ('s' in patch) cell.s = patch.s;
  if (('f' in patch) && patch.f == null && hadFormula) {
    DepGraph.unregister(depKeyOf(sh.id, r, c));
    Calc.dirty.delete(depKeyOf(sh.id, r, c));
    Calc.volatileKeys.delete(depKeyOf(sh.id, r, c));
  }
  if (isCellEmpty(cell)) {

    markDirty(sh.id, r, c);
    sh.cells.delete(k);
    if (hadFormula) { DepGraph.unregister(depKeyOf(sh.id, r, c)); Calc.dirty.delete(depKeyOf(sh.id, r, c)); Calc.volatileKeys.delete(depKeyOf(sh.id, r, c)); }
  } else if (cell.f) {
    if ('f' in patch) {
      try {
        cell.ast = parseFormula(cell.f);
        const deps = extractDeps(cell.ast);
        DepGraph.register(depKeyOf(sh.id, r, c), sh.id, deps);
        let vol = false; walkAST(cell.ast, n => { if (n.t === 'func' && VOLATILE_FN.has(n.name)) vol = true; });
        if (vol) Calc.volatileKeys.add(depKeyOf(sh.id, r, c)); else Calc.volatileKeys.delete(depKeyOf(sh.id, r, c));
      } catch (e) { cell.ast = null; }
    }
    markDirty(sh.id, r, c);
  } else if ('v' in patch) {
    markDirty(sh.id, r, c);
  }
  if (r > sh.usedMax.r) sh.usedMax.r = r;
  if (c > sh.usedMax.c) sh.usedMax.c = c;
}

function clearCellContent(sh, r, c, what) {

  const cell = sh.cells.get(key(r, c));
  if (!cell) return;
  const patch = {};
  if (what !== 'formats') { patch.v = null; patch.f = null; }
  if (what !== 'contents') patch.s = null;
  writeCell(sh, r, c, patch);
}

const H = { undo: [], redo: [], limit: 150, batching: null };
function pushHistory(entry) {
  if (H.batching) { H.batching.push(entry); return; }
  H.undo.push(entry);
  if (H.undo.length > H.limit) H.undo.shift();
  H.redo.length = 0;
  updateUndoRedoUI();
  Persistence.markDirty();
}
function batchHistory(fn, label) {
  H.batching = [];
  try { fn(); } finally { const ops = H.batching; H.batching = null; if (ops.length) pushHistory({ label, undo: () => { for (let i = ops.length - 1; i >= 0; i--) ops[i].undo(); }, redo: () => { for (const o of ops) o.redo(); } });  }
}
function undo() {
  if (Edit.active) commitEditor(true);
  const entry = H.undo.pop();
  if (!entry) { toast('Nothing to undo', 'info'); return; }
  try { entry.undo(); } catch (e) { console.error(e); }
  H.redo.push(entry);
  updateUndoRedoUI();
  Persistence.markDirty();
  repaintAll();
  updateStatusBar();
  updateNameBox();
  updateFormulaBar();
}
function redo() {
  const entry = H.redo.pop();
  if (!entry) { toast('Nothing to redo', 'info'); return; }
  try { entry.redo(); } catch (e) { console.error(e); }
  H.undo.push(entry);
  updateUndoRedoUI();
  Persistence.markDirty();
  repaintAll();
  updateStatusBar();
  updateNameBox();
  updateFormulaBar();
}

function snapOf(cell) {
  if (!cell) return null;
  return { v: cell.v, f: cell.f, s: cell.s };
}
function histCellChange(sh, r, c, before, after, label) {
  return {
    label: label || 'Edit cell',
    undo() { writeCell(sh, r, c, before || { v: null, f: null, s: null }); },
    redo() { writeCell(sh, r, c, after || { v: null, f: null, s: null }); }
  };
}
function snapshotSheet(sh) {
  const cells = {};
  for (const [k, cell] of sh.cells) {
    cells[k] = { v: cell.v, f: cell.f, s: cell.s ? Object.assign({}, cell.s) : null };
  }
  const rows = {}, cols = {};
  for (const [i, m] of sh.rows.meta) rows[i] = Object.assign({}, m);
  for (const [i, m] of sh.cols.meta) cols[i] = Object.assign({}, m);
  return {
    cells, rows, cols,
    merges: deepClone(sh.merges),
    charts: deepClone(sh.charts),
    showGridlines: sh.showGridlines,
    usedMax: Object.assign({}, sh.usedMax), name: sh.name, tabColor: sh.tabColor,
    notes: sh.notes ? new Map([...sh.notes].map(([k, stored]) => [k, deepClone(noteThreadsFromValue(stored))])) : new Map()
  };
}
function restoreSheet(sh, snap) {
  sh.cells = new Map();
  let maxR = 0, maxC = 0;
  for (const k in snap.cells) {
    const c = snap.cells[k];
    sh.cells.set(k, { v: c.v, f: c.f, s: c.s ? normStyle(c.s) : null, cv: undefined, ast: undefined });
    const ci = k.indexOf(',');
    const r = +k.slice(0, ci), cc = +k.slice(ci + 1);
    if (r > maxR) maxR = r; if (cc > maxC) maxC = cc;
  }
  sh.rows = new AxisModel(DEF.rowH, GRID_INIT, MAX_ROWS);
  for (const i in snap.rows) { sh.rows.set(+i, snap.rows[i]); if (+i > maxR) maxR = +i; }
  sh.cols = new AxisModel(DEF.colW, GRID_INIT, MAX_COLS);
  for (const i in snap.cols) { sh.cols.set(+i, snap.cols[i]); if (+i > maxC) maxC = +i; }
  growExtent(sh, maxR + 1, maxC + 1);
  const um = snap.usedMax || { r: 0, c: 0 };
  growExtent(sh, um.r + 1, um.c + 1);
  sh.merges = deepClone(snap.merges); rebuildMergeMap(sh);
  sh.freeze = { r: 0, c: 0 };
  sh.charts = deepClone(snap.charts);
  sh.showGridlines = snap.showGridlines;
  sh.usedMax = Object.assign({}, snap.usedMax);
  sh.notes = snap.notes ? new Map([...snap.notes].map(([k, stored]) => [k, deepClone(noteThreadsFromValue(stored))])) : new Map();
  rebuildAllDeps();
  renderChartsLayer();
  updateSheetTabBar();
}
function histSheet(sh, label, mutate) {
  const before = snapshotSheet(sh);
  mutate();
  const after = snapshotSheet(sh);
  pushHistory({ label, undo: () => restoreSheet(sh, before), redo: () => restoreSheet(sh, after) });
}

function normalizeSelRange(r1, c1, r2, c2) { return normRange(clamp(r1,0,MAX_ROWS-1), clamp(c1,0,MAX_COLS-1), clamp(r2,0,MAX_ROWS-1), clamp(c2,0,MAX_COLS-1)); }
function setSelection(r1, c1, r2, c2, opts = {}) {
  SEL.ranges = [normalizeSelRange(r1, c1, r2, c2)];
  SEL.active = { r: opts.activeR != null ? opts.activeR : r1, c: opts.activeC != null ? opts.activeC : c1 };
  SEL.activeIdx = 0;
  if (!opts.keepScroll) ensureVisible(SEL.active.r, SEL.active.c);
  onSelectionChanged();
}
function addSelectionRange(r1, c1, r2, c2, activeR, activeC) {
  SEL.ranges.push(normalizeSelRange(r1, c1, r2, c2));
  SEL.activeIdx = SEL.ranges.length - 1;
  SEL.active = { r: activeR != null ? activeR : r1, c: activeC != null ? activeC : c1 };
  onSelectionChanged();
}
function activeSelRange() { return SEL.ranges[SEL.activeIdx] || SEL.ranges[0]; }
function selIsSingleCell() {
  const rg = activeSelRange();
  return SEL.ranges.length === 1 && rg.r1 === rg.r2 && rg.c1 === rg.c2;
}
function forEachSelectedCell(cb) {
  const sh = activeSheet();
  const seen = new Set();
  let ur = null;
  for (const rg of SEL.ranges) {
    let r1 = rg.r1, c1 = rg.c1, r2 = rg.r2, c2 = rg.c2;
    if (isRowSelection(rg) || isColSelection(rg)) {
      if (!ur) ur = usedRange(sh);
      if (isRowSelection(rg)) c2 = Math.min(c2, ur.c2);
      if (isColSelection(rg)) r2 = Math.min(r2, ur.r2);
      if (r1 > r2 || c1 > c2) continue;
    }
    const h = r2 - r1, w = c2 - c1;
    if (h * w > 2e6 && SEL.ranges.length > 1) continue;
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        const k = key(r, c);
        if (seen.has(k)) continue;
        seen.add(k);
        if (cb(r, c) === false) return;
      }
    }
    if (seen.size > 2e6) return;
  }
}
function isRowSelection(rg) { return rg.c1 === 0 && rg.c2 >= MAX_COLS - 1; }
function isColSelection(rg) { return rg.r1 === 0 && rg.r2 >= MAX_ROWS - 1; }
function selectEntireRow(r, extend) {
  if (extend && SEL.ranges.length) { const rg = SEL.ranges[SEL.activeIdx]; SEL.ranges[SEL.activeIdx] = normalizeSelRange(rg.r1, 0, Math.max(rg.r2, r), MAX_COLS - 1); }
  else SEL.ranges = [normalizeSelRange(r, 0, r, MAX_COLS - 1)];
  SEL.active = { r, c: SEL.active.c };
  onSelectionChanged();
}
function selectEntireCol(c, extend) {
  if (extend && SEL.ranges.length) { const rg = SEL.ranges[SEL.activeIdx]; SEL.ranges[SEL.activeIdx] = normalizeSelRange(0, rg.c1, MAX_ROWS - 1, Math.max(rg.c2, c)); }
  else SEL.ranges = [normalizeSelRange(0, c, MAX_ROWS - 1, c)];
  SEL.active = { r: SEL.active.r, c };
  onSelectionChanged();
}
function selectAll() {
  SEL.ranges = [normalizeSelRange(0, 0, MAX_ROWS - 1, MAX_COLS - 1)];
  SEL.active = { r: 0, c: 0 }; SEL.activeIdx = 0;
  onSelectionChanged();
}
function nextVisibleRow(sh, r, dir) {
  let guard = 0;
  while (!sh.rows.visible(r) && guard++ < 100000) r += dir;
  return clamp(r, 0, MAX_ROWS - 1);
}
function nextVisibleCol(sh, c, dir) {
  let guard = 0;
  while (!sh.cols.visible(c) && guard++ < 100000) c += dir;
  return clamp(c, 0, MAX_COLS - 1);
}
function moveActive(dr, dc, extend) {
  const sh = activeSheet();
  let r = SEL.active.r + dr, c = SEL.active.c + dc;
  if (r < 0 || r >= MAX_ROWS || c < 0 || c >= MAX_COLS) return;
  r = nextVisibleRow(sh, r, dr || 1); c = nextVisibleCol(sh, c, dc || 1);
  const curM = mergeAt(sh, SEL.active.r, SEL.active.c);
  let targetM = mergeAt(sh, r, c);
  if (targetM && curM === targetM) {
    r = dr > 0 ? targetM.r2 + 1 : dr < 0 ? targetM.r1 - 1 : SEL.active.r;
    c = dc > 0 ? targetM.c2 + 1 : dc < 0 ? targetM.c1 - 1 : SEL.active.c;
    if (r < 0 || r >= MAX_ROWS || c < 0 || c >= MAX_COLS) return;
    r = nextVisibleRow(sh, r, dr || 1); c = nextVisibleCol(sh, c, dc || 1);
    targetM = mergeAt(sh, r, c);
  }
  if (!extend && targetM) {
    SEL.ranges = [normalizeSelRange(targetM.r1, targetM.c1, targetM.r2, targetM.c2)];
    SEL.active = { r: targetM.r1, c: targetM.c1 }; SEL.activeIdx = 0;
    ensureVisible(targetM.r1, targetM.c1);
    onSelectionChanged();
    return;
  }
  if (extend && targetM) {
    if (dr > 0) r = targetM.r2; else if (dr < 0) r = targetM.r1;
    if (dc > 0) c = targetM.c2; else if (dc < 0) c = targetM.c1;
  }
  if (extend) {
    const rg = SEL.ranges[SEL.activeIdx];
    SEL.ranges[SEL.activeIdx] = normalizeSelRange(
      Math.min(rg.r1, r) === rg.r1 && rg.r1 !== r ? r : rg.r1,
      rg.c1, rg.r2, rg.c2);

    let r1 = rg.r1, c1 = rg.c1, r2 = rg.r2, c2 = rg.c2;
    const ar = SEL.active.r, ac = SEL.active.c;
    r1 = Math.min(ar, r); r2 = Math.max(ar, r);
    c1 = Math.min(ac, c); c2 = Math.max(ac, c);
    SEL.ranges[SEL.activeIdx] = normalizeSelRange(r1, c1, r2, c2);
    SEL.active = { r, c };
  } else {
    SEL.ranges = [normalizeSelRange(r, c, r, c)];
    SEL.active = { r, c }; SEL.activeIdx = 0;
  }
  ensureVisible(r, c);
  onSelectionChanged();
}
function jumpTo(r, c, extend) {
  moveActive(r - SEL.active.r, c - SEL.active.c, extend);
}
let LastSelRange = null;
function onSelectionChanged() {
  const shNow = activeSheet();
  const curRg = SEL.sheetId === shNow.id ? activeSelRange() : null;
  const cur = curRg ? { r1: curRg.r1, c1: curRg.c1, r2: curRg.r2, c2: curRg.c2 } : null;
  const prev = LastSelRange;
  LastSelRange = cur;
  if (SelAnim.pending) {
    SelAnim.pending = false;
    if (cur && prev) beginSelAnim(prev, cur);
  }
  hideNotePopover();
  updateNameBox();
  updateFormulaBar();
  updateStatusBar();
  updateRibbonState();
  requestPaint();
}

function ensureVisible(r, c, opts) {
  const sh = activeSheet();
  const L = R.layout;
  if (!L) return;
  if (r < MAX_ROWS && c < MAX_COLS) growExtent(sh, r + 2, c + 2);
  const zm = VIEW.zoom;
  const rowH = sh.rows, cols = sh.cols;
  const frzH = sh.freeze.r ? sumFrozen(rowH, sh.freeze.r) : 0;
  const frzW = sh.freeze.c ? sumFrozen(cols, sh.freeze.c) : 0;
  const viewH = L.gridH - (L.scrollbarVisibleV ? L.sb : 0);
  const viewW = L.gridW - (L.scrollbarVisibleH ? L.sb : 0);
  const y0 = rowH.offsetOf(r), y1 = rowH.offsetOf(r + 1);
  const x0 = cols.offsetOf(c), x1 = cols.offsetOf(c + 1);
  const visTop = Scroll.y + frzH, visBot = Scroll.y + viewH;
  const visLeft = Scroll.x + frzW, visRight = Scroll.x + viewW;
  let tX = Scroll.x, tY = Scroll.y, moved = false;
  if (y0 < visTop) { tY = Math.max(0, y0 - frzH); moved = true; }
  else if (y1 > visBot) { tY = y1 - viewH; moved = true; }
  if (x0 < visLeft) { tX = Math.max(0, x0 - frzW); moved = true; }
  else if (x1 > visRight) { tX = x1 - viewW; moved = true; }
  if (moved && opts && opts.smooth) { smoothScrollTo(tX, tY); sbActivity(); return; }
  Scroll.x = tX; Scroll.y = tY;
  if (moved) sbActivity();
  cancelSmoothScroll();
  clampScroll();
  scheduleScrollUI();
}
function sumFrozen(axis, n) { let s = 0; for (let i = 0; i < n; i++) s += axis.sizeOf(i); return s; }

const Scroll = { x: 0, y: 0 };
function clampScroll() {
  const L = R.layout;
  if (!L) return;
  const sh = activeSheet();
  const frzH = sh.freeze.r ? sumFrozen(sh.rows, sh.freeze.r) : 0;
  const frzW = sh.freeze.c ? sumFrozen(sh.cols, sh.freeze.c) : 0;

  let maxH = sh.rows.total(), maxW = sh.cols.total();
  if (Scroll.y > maxH - L.gridH && sh.rows.max < MAX_ROWS) { growExtent(sh, sh.rows.max + GRID_STEP, 0); maxH = sh.rows.total(); }
  if (Scroll.x > maxW - L.gridW && sh.cols.max < MAX_COLS) { growExtent(sh, 0, sh.cols.max + GRID_STEP); maxW = sh.cols.total(); }
  Scroll.y = clamp(Scroll.y, 0, Math.max(0, maxH - frzH - L.gridH + frzH));
  Scroll.x = clamp(Scroll.x, 0, Math.max(0, maxW - frzW - L.gridW + frzW));
}
function scheduleScrollUI() {  }

function tryParseDateStr(s) {
  if (!s || typeof s !== 'string') return null;
  s = s.trim();
  let m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s))) {
    const [, y, mo, d, h, mi, se] = m;
    const dt = new Date(Date.UTC(+y, +mo - 1, +d, +(h || 0), +(mi || 0), +(se || 0)));
    if (dt.getUTCMonth() !== +mo - 1 || dt.getUTCDate() !== +d) return null;
    return dateToSerial(dt);
  }
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s))) {
    let [, mo, d, y] = m; y = +y; if (y < 100) y += 2000;
    const dt = new Date(Date.UTC(y, +mo - 1, +d));
    if (dt.getUTCMonth() !== +mo - 1 || dt.getUTCDate() !== +d) return null;
    return dateToSerial(dt);
  }
  if ((m = /^(\d{1,2})\/(\d{1,2})$/.exec(s))) {
    const y = new Date().getUTCFullYear();
    const dt = new Date(Date.UTC(y, +m[1] - 1, +m[2]));
    if (dt.getUTCMonth() !== +m[1] - 1 || dt.getUTCDate() !== +m[2]) return null;
    return dateToSerial(dt);
  }
  if ((m = /^([A-Za-z]{3,9})\s+(\d{1,2}),?\s*(\d{4})$/.exec(s))) {
    const mi = MONTH_NAMES.findIndex(x => x.toLowerCase().startsWith(m[1].toLowerCase()));
    if (mi === -1) return null;
    const dt = new Date(Date.UTC(+m[3], mi, +m[2]));
    if (dt.getUTCDate() !== +m[2]) return null;
    return dateToSerial(dt);
  }
  if ((m = /^(\d{1,2})-([A-Za-z]{3,9})-(\d{2,4})$/.exec(s))) {
    const mi = MONTH_NAMES.findIndex(x => x.toLowerCase().startsWith(m[2].toLowerCase()));
    if (mi === -1) return null;
    let y = +m[3]; if (y < 100) y += 2000;
    const dt = new Date(Date.UTC(y, mi, +m[1]));
    if (dt.getUTCDate() !== +m[1]) return null;
    return dateToSerial(dt);
  }
  return null;
}
function parseUserInput(text) {
  const t = text;
  if (t === '') return { v: null };
  if (t[0] === '=') return { f: t };
  if (/^[+-](?![0-9(])/.test(t)) return { f: '=' + t };
  const up = t.trim().toUpperCase();
  if (up === 'TRUE') return { v: true };
  if (up === 'FALSE') return { v: false };
  const trimmed = t.trim();
  if (/^-?(\d{1,3}(,\d{3})*|\d+)(\.\d+)?([eE][+-]?\d+)?$/.test(trimmed) && /\d/.test(trimmed)) return { v: Number(trimmed.replace(/,/g, '')) };
  if (/^-?\d+(\.\d+)?%$/.test(trimmed)) return { v: Number(trimmed.slice(0, -1)) / 100, s: { numberFormat: '0' + (trimmed.includes('.') ? '.00' : '') + '%', numFmtCat: 'percent' } };
  if (/^\$\s?-?(\d{1,3}(,\d{3})*|\d+)(\.\d+)?$/.test(trimmed)) return { v: Number(trimmed.replace(/[$,\s]/g, '')), s: { numberFormat: NUMCAT.currency(2), numFmtCat: 'currency' } };
  const d = tryParseDateStr(trimmed);
  if (d != null) return { v: d, s: { numberFormat: NUMCAT.shortDate, numFmtCat: 'shortDate' } };
  const tm = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(trimmed);
  if (tm) {
    let h = +tm[1]; const mi = +tm[2], se = tm[3] ? +tm[3] : 0;
    const pm = tm[4] && /pm/i.test(tm[4]);
    if (pm && h < 12) h += 12;
    if (/am/i.test(tm[4] || '') && h === 12) h = 0;
    if (h >= 0 && h < 24 && mi < 60 && se < 60) return { v: (h * 3600 + mi * 60 + se) / 86400, s: { numberFormat: se ? 'h:mm:ss AM/PM' : 'h:mm AM/PM', numFmtCat: 'time' } };
  }
  return { v: t };
}

const Persistence = {
  timer: 0, state: 'saved', docId: null,
  markDirty() {
    if (!WB) return;
    this.state = 'dirty';
    updateSaveStatus();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 900);
  },
  async flush() {
    if (!WB) return;
    clearTimeout(this.timer);
    if (this.state === 'saving') return;
    if (WB._persist === false) { this.state = 'saved'; updateSaveStatus(); return; }
    this.state = 'saving';
    updateSaveStatus();
    try {
      const data = serializeWorkbook();
      await IO.saveDoc(WB.id, { id: WB.id, data, savedAt: nowTs() });
      this.state = 'saved';
      WB.savedAt = nowTs();
      updateSaveStatus();
    } catch (e) {
      console.error('Save failed', e);
      this.state = 'error';
      updateSaveStatus();
      toast('Could not save to browser storage: ' + e.message, 'error');
    }
  },
  setDocId(id) { this.docId = id; IO.saveRecent(id); }
};

function updateSaveStatus() {
  const btn = $('#saveIndicator') || $('#save-status');
  if (!btn) return;
  const txt = btn.querySelector('.save-text') || btn;
  const st = Persistence.state;
  btn.classList.remove('saving', 'saved', 'dirty', 'error');
  if (st === 'saving' || st === 'dirty') { txt.textContent = 'Saving…'; btn.classList.add('saving'); }
  else if (st === 'error') { txt.textContent = 'Save failed'; btn.classList.add('error'); }
  else { txt.textContent = 'All changes saved'; btn.classList.add('saved'); }
}

function serializeSheet(sh) {
  const cells = {};
  for (const [k, cell] of sh.cells) {
    if (isCellEmpty(cell)) continue;
    cells[k] = { v: cell.v === undefined ? null : cell.v, f: cell.f, s: cell.s ? Object.assign({}, cell.s) : null };
  }
  const rows = {}, cols = {};
  for (const [i, m] of sh.rows.meta) if (m.size != null || m.hidden || m.fhidden) rows[i] = { s: m.size, h: m.hidden ? 1 : 0, fh: m.fhidden ? 1 : 0 };
  for (const [i, m] of sh.cols.meta) if (m.size != null || m.hidden || m.fhidden) cols[i] = { s: m.size, h: m.hidden ? 1 : 0, fh: m.fhidden ? 1 : 0 };
  return {
    id: sh.id, name: sh.name, tabColor: sh.tabColor,
    cells, rows, cols,
    merges: sh.merges.map(m => [m.r1, m.c1, m.r2, m.c2]),
    notes: [...sh.notes.entries()].map(([k, stored]) => [k, noteThreadsFromValue(stored).map(n => ({ id: n.id, t: n.text, a: n.author, ts: n.ts, r: noteReplies(n), rs: n.resolved ? 1 : 0 }))]),
    charts: sh.charts,
    freeze: { r: (sh.freeze && sh.freeze.r) || 0, c: (sh.freeze && sh.freeze.c) || 0 },
    showGridlines: sh.showGridlines
  };
}
function deserializeSheet(d) {
  const sh = makeSheet(d.name, d.id);
  sh.tabColor = d.tabColor || null;
  let maxR = 0, maxC = 0;
  for (const k in d.cells) {
    const c = d.cells[k];
    sh.cells.set(k, { v: c.v === undefined ? null : c.v, f: c.f || null, s: c.s ? normStyle(c.s) : null, cv: undefined, ast: undefined });
    const ci = k.indexOf(',');
    const r = +k.slice(0, ci), cc = +k.slice(ci + 1);
    if (r > maxR) maxR = r; if (cc > maxC) maxC = cc;
  }
  let extR = maxR, extC = maxC;
  for (const i in d.rows) { const m = d.rows[i]; sh.rows.set(+i, { size: m.s, hidden: !!m.h, fhidden: !!m.fh }); if (+i > extR) extR = +i; }
  for (const i in d.cols) { const m = d.cols[i]; sh.cols.set(+i, { size: m.s, hidden: !!m.h, fhidden: !!m.fh }); if (+i > extC) extC = +i; }
  sh.merges = (d.merges || []).map(a => ({ r1: a[0], c1: a[1], r2: a[2], c2: a[3] }));
  for (const m of sh.merges) { if (m.r2 > extR) extR = m.r2; if (m.c2 > extC) extC = m.c2; }
  rebuildMergeMap(sh);

  sh.freeze = {
    r: Math.max(0, Math.min(extR, Math.floor(+((d.freeze && d.freeze.r) || 0)))),
    c: Math.max(0, Math.min(extC, Math.floor(+((d.freeze && d.freeze.c) || 0))))
  };
  sh.charts = d.charts || [];
  sh.showGridlines = d.showGridlines !== false;
  sh.notes = new Map();
  for (const entry of (d.notes || [])) {
    if (!entry || !entry[0]) continue;
    const stored = entry[1];
    const threads = Array.isArray(stored) ? stored : stored ? [stored] : [];
    sh.notes.set(entry[0], threads.map(n => ({
      id: String(n.id || uid()), text: String(n.t || ''), author: n.a || '', ts: n.ts || null,
      resolved: !!n.rs, replies: Array.isArray(n.r) ? n.r.map(rp => ({ a: String(rp.a || 'Me'), t: String(rp.t || ''), ts: rp.ts || null })) : []
    })));
  }

  growExtent(sh, extR + 1, extC + 1);
  sh.usedMax = { r: maxR, c: maxC };
  return sh;
}
function serializeWorkbook() {
  return {
    v: 1, id: WB.id, title: WB.title, createdAt: WB.createdAt,
    sheets: WB.sheets.map(serializeSheet),
    activeSheetId: WB.activeSheetId,
    names: WB.names,
    calcMode: Calc.mode,
    view: { zoom: VIEW.zoom, showFormulaBar: VIEW.showFormulaBar, showHeadings: VIEW.showHeadings, showFormulas: VIEW.showFormulas }
  };
}
function deserializeWorkbook(d) {
  WB = {
    id: d.id || uid(), title: d.title || 'Untitled workbook',
    createdAt: d.createdAt || nowTs(), savedAt: d.savedAt || null,
    sheets: (d.sheets && d.sheets.length ? d.sheets : [serializeSheet(makeSheet('Sheet1'))]).map(deserializeSheet),
    activeSheetId: null,
    names: d.names || {}
  };
  Calc.mode = d.calcMode === 'manual' ? 'manual' : 'auto';
  const v = d.view || {};
  VIEW.zoom = clamp(v.zoom || 1, ZOOM_MIN, ZOOM_MAX);
  VIEW.showFormulaBar = v.showFormulaBar !== false;
  VIEW.showHeadings = v.showHeadings !== false;
  VIEW.showFormulas = !!v.showFormulas;
  const act = WB.sheets.find(s => s.id === d.activeSheetId) || WB.sheets[0];
  WB.activeSheetId = act.id;
  return WB;
}

function generateSecureId(length) {
  const arr = new Uint8Array(Math.ceil(length / 2));
  crypto.getRandomValues(arr);
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('').slice(0, length);
}
function newWorkbookId() { return 'book_' + Date.now() + '_' + generateSecureId(9); }
function newWorkbookData(title) {
  return { id: newWorkbookId(), title: title || 'Untitled workbook', createdAt: nowTs(), sheets: null, activeSheetId: null, names: {}, calcMode: 'auto', view: {} };
}

async function loadLastOrNew() {
  let lastId = null;
  try { lastId = await IO.loadRecent(); } catch (e) {}
  if (lastId) {
    try {
      const trashIds = await IO.driveTrashIds();
      if (trashIds[String(lastId)]) lastId = null;
    } catch (e) {}
  }
  if (lastId) {
    try {
      const doc = await IO.loadDoc(lastId);
      if (doc && doc.data) { deserializeWorkbook(Object.assign({ savedAt: doc.savedAt }, doc.data)); Persistence.setDocId(WB.id); return true; }
    } catch (e) { console.warn('restore failed', e); }
  }
  deserializeWorkbook(newWorkbookData());
  WB._persist = false;
  Persistence.setDocId(WB.id);
  return false;
}

R.canvas = null; R.ctx = null; R.dpr = Math.max(1, window.devicePixelRatio || 1);

function computeLayout() {
  const w = R.canvas.clientWidth || R.canvas.parentElement.clientWidth;
  const h = R.canvas.clientHeight || R.canvas.parentElement.clientHeight;
  const zm = VIEW.zoom;
  const sh = activeSheet();
  const lastRow = Math.min(MAX_ROWS - 1, Math.max(sh.usedMax.r, Math.floor((Scroll.y + h / zm) / DEF.rowH) + Math.ceil(h / zm / DEF.rowH)));
  const digits = String(lastRow + 1).length;
  const hdrW = VIEW.showHeadings ? clamp(16 + digits * 8, 46, 86) : 0;
  const hdrH = VIEW.showHeadings ? Math.round(DEF.headerH * zm) : 0;
  const sb = 12;
  const frzC = sh.freeze.c | 0, frzR = sh.freeze.r | 0;
  const frzW = frzC ? sumFrozen(sh.cols, frzC) * zm : 0;
  const frzH = frzR ? sumFrozen(sh.rows, frzR) * zm : 0;
  const gridW = w - hdrW, gridH = h - hdrH;
  const visibleUnzoomedW = (gridW - frzW) / zm;
  const visibleUnzoomedH = (gridH - frzH) / zm;

  if (sh.rows.total() - frzH / zm <= visibleUnzoomedH + 0.5 && sh.rows.max < MAX_ROWS) growExtent(sh, sh.rows.max + GRID_STEP, 0);
  if (sh.cols.total() - frzW / zm <= visibleUnzoomedW + 0.5 && sh.cols.max < MAX_COLS) growExtent(sh, 0, sh.cols.max + GRID_STEP);
  const totalW = sh.cols.total();
  const totalH = sh.rows.total();
  const L = {
    w, h, zoom: zm, hdrW, hdrH, gridX: hdrW, gridY: hdrH, gridW, gridH, sb,
    frzC, frzR, frzW, frzH,
    scrollVisibleH: totalW - frzW > visibleUnzoomedW + 0.5,
    scrollVisibleV: totalH - frzH > visibleUnzoomedH + 0.5
  };
  R.layout = L;
  return L;
}

function colScreenX(sh, c) {
  const L = R.layout;
  const off = sh.cols.offsetOf(c);
  if (c < L.frzC) return L.gridX + off * L.zoom;
  return L.gridX + L.frzW + (off - sumFrozen(sh.cols, L.frzC) - Scroll.x) * L.zoom;
}
function rowScreenY(sh, r) {
  const L = R.layout;
  const off = sh.rows.offsetOf(r);
  if (r < L.frzR) return L.gridY + off * L.zoom;
  return L.gridY + L.frzH + (off - sumFrozen(sh.rows, L.frzR) - Scroll.y) * L.zoom;
}
function colScreenW(sh, c) { return sh.cols.sizeOf(c) * R.layout.zoom; }
function rowScreenH(sh, r) { return sh.rows.sizeOf(r) * R.layout.zoom; }
function cellScreenRect(sh, r, c) {
  const m = mergeAt(sh, r, c);
  let x = colScreenX(sh, c), y = rowScreenY(sh, r), w = colScreenW(sh, c), h = rowScreenH(sh, r);
  if (m && m.r1 === r && m.c1 === c) {
    x = colScreenX(sh, m.c1); y = rowScreenY(sh, m.r1);
    w = (sh.cols.offsetOf(m.c2 + 1) - sh.cols.offsetOf(m.c1)) * R.layout.zoom;
    h = (sh.rows.offsetOf(m.r2 + 1) - sh.rows.offsetOf(m.r1)) * R.layout.zoom;
  }
  return { x, y, w, h };
}

function pointToCellPx(x, y) {
  const sh = activeSheet();
  const L = R.layout;
  if (x < L.gridX || y < L.gridY) return null;
  let r, c;
  const frzRight = L.gridX + L.frzW, frzBottom = L.gridY + L.frzH;
  if (x < frzRight) c = sh.cols.indexAt((x - L.gridX) / L.zoom);
  else {
    const unz = (x - frzRight) / L.zoom + sumFrozen(sh.cols, L.frzC) + Scroll.x;
    c = sh.cols.indexAt(unz);
  }
  if (y < frzBottom) r = sh.rows.indexAt((y - L.gridY) / L.zoom);
  else {
    const unz = (y - frzBottom) / L.zoom + sumFrozen(sh.rows, L.frzR) + Scroll.y;
    r = sh.rows.indexAt(unz);
  }
  return { r: clamp(r, 0, MAX_ROWS - 1), c: clamp(c, 0, MAX_COLS - 1) };
}
function hitTest(x, y) {
  const L = R.layout;
  const out = { zone: 'none', x, y };
  if (x < L.gridX && y < L.gridY) { out.zone = 'corner'; return out; }
  if (y < L.gridY) { out.zone = 'colhdr'; const pc = pointToCellPx(Math.max(x, L.gridX + 0.01), y + L.gridY); out.c = pc ? pc.c : 0; out.px = x; return out; }
  if (x < L.gridX) { out.zone = 'rowhdr'; const pr = pointToCellPx(x + L.gridX, Math.max(y, L.gridY + 0.01)); out.r = pr ? pr.r : 0; out.py = y; return out; }

  const sbx0 = L.w - L.sb, sby0 = L.h - L.sb;
  if (L.scrollVisibleV && x >= sbx0 && y >= L.gridY) { out.zone = 'vscroll'; out.py = y; return out; }
  if (L.scrollVisibleH && y >= sby0 && x >= L.gridX) { out.zone = 'hscroll'; out.px = x; return out; }
  const pc = pointToCellPx(x, y);
  if (!pc) return out;
  out.zone = 'grid'; out.r = pc.r; out.c = pc.c;

  const sh = activeSheet();
  if (y < L.gridY) {}

  return out;
}
function hitHeaderEdge(x, y) {

  const L = R.layout;
  const sh = activeSheet();
  const tol = 4;
  if (y < L.gridY && x >= L.gridX) {
    const pc = pointToCellPx(x, y + L.gridY + 0.01);
    if (!pc) return null;
    const rx = colScreenX(sh, pc.c), rw = colScreenW(sh, pc.c);
    if (Math.abs(rx + rw - x) <= tol) return { kind: 'col', index: pc.c };
    if (Math.abs(rx - x) <= tol && pc.c > 0) return { kind: 'col', index: pc.c - 1 };
    return null;
  }
  if (x < L.gridX && y >= L.gridY) {
    const pr = pointToCellPx(x + L.gridX + 0.01, y);
    if (!pr) return null;
    const ry = rowScreenY(sh, pr.r), rh = rowScreenH(sh, pr.r);
    if (Math.abs(ry + rh - y) <= tol) return { kind: 'row', index: pr.r };
    if (Math.abs(ry - y) <= tol && pr.r > 0) return { kind: 'row', index: pr.r - 1 };
    return null;
  }
  return null;
}

let paintQueued = false;
function requestPaint() {
  if (paintQueued) return;
  paintQueued = true;
  requestAnimationFrame(() => { paintQueued = false; try { paint(); } catch (e) { console.error('paint error', e); } });
}
function repaintAll() { requestPaint(); renderChartsLayer(); syncActiveCellStyle(); }

function displayValue(sh, r, c) {
  const cell = sh.cells.get(key(r, c));
  if (!cell) return { text: '', v: null, isNum: false, isErr: false, isBool: false, style: EMPTY_STYLE };
  const style = cell.s || EMPTY_STYLE;
  let v;
  if (cell.f) v = VIEW.showFormulas ? cell.f : getComputedCell(sh.id, r, c);
  else v = cell.v;
  if (cell.f && VIEW.showFormulas) return { text: cell.f, v, isNum: false, isErr: false, isBool: false, style };
  if (v && typeof v === 'object' && v.__spark) return { text: '', v, isNum: false, isErr: false, isBool: false, style, spark: v.__spark };
  if (isRange(v)) v = intersectScalar(v, { sid: sh.id, r, c });
  if (v && typeof v === 'object' && v.__spark) return { text: '', v, isNum: false, isErr: false, isBool: false, style, spark: v.__spark };
  if (v == null || v === '') return { text: '', v: null, isNum: false, isErr: false, isBool: false, style };
  if (isErr(v)) return { text: v.err, v, isNum: false, isErr: true, isBool: false, style };
  if (typeof v === 'boolean') return { text: v ? 'TRUE' : 'FALSE', v, isNum: false, isErr: false, isBool: true, style };
  if (typeof v === 'number') return { text: formatValue(v, style.numberFormat || 'General'), v, isNum: true, isErr: false, isBool: false, style };
  return { text: String(v), v, isNum: false, isErr: false, isBool: false, style };
}

const BORDER_W = { thin: 1, medium: 2, thick: 3, double: 3 };
function drawBorderSide(ctx, x1, y1, x2, y2, b, zoom) {
  ctx.strokeStyle = b.color || '#333';
  ctx.lineWidth = Math.max(1, Math.round(BORDER_W[b.style || 'thin'] * Math.min(zoom, 1.4)));
  ctx.setLineDash([]);
  if ((b.style || 'thin') === 'double') {
    const horiz = y1 === y2;
    const o = Math.max(1.5, 1.5 * zoom);
    ctx.beginPath();
    if (horiz) { ctx.moveTo(x1, y1 - o); ctx.lineTo(x2, y2 - o); ctx.moveTo(x1, y1 + o); ctx.lineTo(x2, y2 + o); }
    else { ctx.moveTo(x1 - o, y1); ctx.lineTo(x2 - o, y2); ctx.moveTo(x1 + o, y1); ctx.lineTo(x2 + o, y2); }
    ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
}
function sideStrength(b) { return b ? (BORDER_W[b.style || 'thin'] || 1) : 0; }

const DRAG_DOT = '#2f9e63';
const DRAG_GLOW = a => 'rgba(47,158,99,' + a + ')';

const REF_STRIPE = '#239a4d';
const REF_GLOW = a => 'rgba(35,154,77,' + a + ')';
const REF_CRAWL = 62;
const DragGhost = { kind: null, rect: null, alpha: 0, last: 0, raf: 0 };
function dragGhostStep() { DragGhost.raf = 0; requestPaint(); }
function stepDragGhost(tx, ty, tw, th, active, now) {
  const g = DragGhost;
  const dt = Math.min(64, Math.max(1, now - (g.last || now)));
  g.last = now;
  if (!g.rect) g.rect = { x: tx, y: ty, w: tw, h: th };
  const r = g.rect;
  if (SmoothScroll.reduced) { r.x = tx; r.y = ty; r.w = tw; r.h = th; g.alpha = active ? 1 : 0; }
  else {
    const k = 1 - Math.exp(-dt / 60);
    r.x += (tx - r.x) * k; r.y += (ty - r.y) * k;
    r.w += (tw - r.w) * k; r.h += (th - r.h) * k;
    g.alpha = clamp(g.alpha + (active ? 1 : -1) * dt / (active ? 130 : 190), 0, 1);
  }
  const dist = Math.abs(tx - r.x) + Math.abs(ty - r.y) + Math.abs(tw - r.w) + Math.abs(th - r.h);
  const busy = active || dist > 0.3 || (g.alpha > 0.004 && g.alpha < 0.996);
  if (busy && !g.raf) g.raf = requestAnimationFrame(dragGhostStep);
}

function drawDragDots(ctx, r, now, alpha, opts) {
  const reduced = SmoothScroll.reduced;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = DRAG_GLOW(((opts && opts.tint != null) ? opts.tint : 0.08) * alpha);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.shadowColor = DRAG_GLOW(0.5 * alpha);
  ctx.shadowBlur = 7;
  ctx.strokeStyle = (opts && opts.color) || DRAG_DOT;
  ctx.lineWidth = (opts && opts.lw) || 2.4;
  ctx.lineCap = 'round';
  const period = (opts && opts.period) || 7;
  ctx.setLineDash([0.1, period - 0.1]);
  ctx.lineDashOffset = reduced ? 0 : -((now / 18) % period);
  ctx.strokeRect(Math.round(r.x) + 1, Math.round(r.y) + 1, Math.round(r.w) - 2, Math.round(r.h) - 2);
  ctx.restore();
}

let refStripePat = null;
function refStripePattern(c) {
  if (refStripePat) return refStripePat;
  const t = document.createElement('canvas');
  t.width = t.height = 8;
  const g = t.getContext('2d');
  g.fillStyle = REF_STRIPE;
  g.fillRect(0, 0, 8, 8);
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-2, 10); g.lineTo(10, -2);
  g.moveTo(2, 14); g.lineTo(14, 2);
  g.stroke();
  refStripePat = c.createPattern(t, 'repeat');
  return refStripePat;
}
function drawRefStripes(ctx, r, now, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = REF_GLOW(0.09 * alpha);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  const pat = refStripePattern(ctx);
  if (pat && pat.setTransform && !SmoothScroll.reduced) {
    const o = (now / REF_CRAWL) % 8;
    pat.setTransform(new DOMMatrix().translateSelf(o, o));
  }
  ctx.lineWidth = 3;
  ctx.strokeStyle = pat || REF_STRIPE;
  ctx.strokeRect(Math.round(r.x) + 1.5, Math.round(r.y) + 1.5, Math.round(r.w) - 3, Math.round(r.h) - 3);
  ctx.restore();
}

const ResizeFx = { alpha: 0, last: 0, raf: 0 };
function resizeFxStep() { ResizeFx.raf = 0; requestPaint(); }
function stepResizeFx(active, now) {
  const dt = Math.min(64, Math.max(1, now - (ResizeFx.last || now)));
  ResizeFx.last = now;
  if (SmoothScroll.reduced) ResizeFx.alpha = active ? 1 : 0;
  else ResizeFx.alpha = clamp(ResizeFx.alpha + (active ? 1 : -1) * dt / (active ? 120 : 180), 0, 1);
  const busy = active || (ResizeFx.alpha > 0.004 && ResizeFx.alpha < 0.996);
  if (busy && !ResizeFx.raf) ResizeFx.raf = requestAnimationFrame(resizeFxStep);
}

function paint() {
  const canvas = R.canvas, ctx = R.ctx;
  if (!canvas || !WB) return;
  const sh = activeSheet();
  const L = computeLayout();
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  ctx.clearRect(0, 0, L.w, L.h);

  const vbw = L.scrollVisibleV ? L.sb : 0, hbh = L.scrollVisibleH ? L.sb : 0;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(L.gridX, L.gridY, L.gridW - vbw, L.gridH - hbh);
  ctx.fillRect(L.w - vbw, L.gridY, vbw, L.gridH - hbh);
  ctx.fillRect(L.gridX, L.h - hbh, L.gridW - vbw, hbh);
  ctx.fillRect(L.w - vbw, L.h - hbh, vbw, hbh);

  const zm = L.zoom;
  const sbW = L.scrollVisibleV ? L.sb : 0, sbH = L.scrollVisibleH ? L.sb : 0;

  const frozenWUnz = sumFrozen(sh.cols, L.frzC);
  const frozenHUnz = sumFrozen(sh.rows, L.frzR);
  const scrollColsX0 = frozenWUnz + Scroll.x;
  const scrollRowsY0 = frozenHUnz + Scroll.y;
  const colsScrollW = (L.gridW - L.frzW - sbW) / zm;
  const rowsScrollH = (L.gridH - L.frzH - sbH) / zm;
  const c0 = sh.cols.indexAt(scrollColsX0);
  const c1 = Math.min(MAX_COLS - 1, sh.cols.indexAt(scrollColsX0 + colsScrollW) + 1);
  const r0 = sh.rows.indexAt(scrollRowsY0);
  const r1 = Math.min(MAX_ROWS - 1, sh.rows.indexAt(scrollRowsY0 + rowsScrollH) + 1);

  function paintBand(clip, rowsFrom, rowsTo, colsFrom, colsTo, offsetX, offsetY, originRow, originCol) {
    if (clip.w <= 0 || clip.h <= 0) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(clip.x, clip.y, clip.w, clip.h); ctx.clip();
    ctx.translate(offsetX, offsetY);
    const drawRows = [], drawCols = [];
    for (let r = rowsFrom; r <= rowsTo && drawRows.length < 400; r++) { if (sh.rows.visible(r)) drawRows.push(r); if (r >= MAX_ROWS - 1) break; }
    for (let c = colsFrom; c <= colsTo && drawCols.length < 120; c++) { if (sh.cols.visible(c)) drawCols.push(c); if (c >= MAX_COLS - 1) break; }
    if (!drawRows.length || !drawCols.length) { ctx.restore(); return; }

    drawSelectionFill(ctx, sh, L);

    const noted = [];
    for (const r of drawRows) {
      const y = rowScreenY(sh, r), hh = rowScreenH(sh, r);
      if (hh <= 0) continue;
      for (const c of drawCols) {
        const w = colScreenW(sh, c);
        if (w <= 0) continue;
        const m = mergeAt(sh, r, c);
        if (m && !(m.r1 === r && m.c1 === c)) continue;
        const rect = m ? cellScreenRect(sh, r, c) : { x: colScreenX(sh, c), y, w, h: hh };
        if (rect.x + rect.w < clip.x - offsetX - 4 || rect.x > clip.x - offsetX + clip.w + 4) continue;
        drawCellContent(sh, ctx, r, c, rect, L, clip);
        if (sh.notes && sh.notes.has(key(r, c))) noted.push(r, c, rect);
      }
    }

    if (sh.showGridlines) {
      ctx.strokeStyle = GRID_COLOR; ctx.lineWidth = 1; ctx.setLineDash([]);
      ctx.beginPath();
      for (let i = 0; i <= drawCols.length; i++) {
        const bc = i < drawCols.length ? drawCols[i] : drawCols[drawCols.length - 1] + 1;
        const x = Math.round(i < drawCols.length ? colScreenX(sh, bc) : colScreenX(sh, drawCols[drawCols.length - 1]) + colScreenW(sh, drawCols[drawCols.length - 1])) + 0.5;
        for (const r of drawRows) {
          const ml = bc > 0 ? mergeAt(sh, r, bc - 1) : null;
          if (ml && mergeAt(sh, r, bc) === ml) continue;
          ctx.moveTo(x, rowScreenY(sh, r)); ctx.lineTo(x, rowScreenY(sh, r) + rowScreenH(sh, r));
        }
      }
      for (const r of drawRows) {
        const y = Math.round(rowScreenY(sh, r)) + 0.5;
        for (const c of drawCols) {
          const mu = r > 0 ? mergeAt(sh, r - 1, c) : null;
          if (mu && mergeAt(sh, r, c) === mu) continue;
          ctx.moveTo(colScreenX(sh, c), y); ctx.lineTo(colScreenX(sh, c) + colScreenW(sh, c), y);
        }
      }
      ctx.stroke();
    }

    ctx.setLineDash([]);
    for (const r of drawRows) {
      for (const c of drawCols) {
        const m = mergeAt(sh, r, c);
        if (m && !(m.r1 === r && m.c1 === c)) continue;
        const cell = sh.cells.get(key(r, c));
        if (!cell || !cell.s || !cell.s.border) continue;
        const b = cell.s.border;
        const rect = m ? cellScreenRect(sh, r, c) : { x: colScreenX(sh, c), y: rowScreenY(sh, r), w: colScreenW(sh, c), h: rowScreenH(sh, r) };
        const rightIdx = m ? m.c2 + 1 : c + 1, botIdx = m ? m.r2 + 1 : r + 1;
        if (b.t) drawBorderSide(ctx, rect.x, Math.round(rect.y) + 0.5, rect.x + rect.w, Math.round(rect.y) + 0.5, b.t, zm);
        if (b.b) drawBorderSide(ctx, rect.x, Math.round(rect.y + rect.h) - 0.5, rect.x + rect.w, Math.round(rect.y + rect.h) - 0.5, b.b, zm);
        if (b.l) drawBorderSide(ctx, Math.round(rect.x) + 0.5, rect.y, Math.round(rect.x) + 0.5, rect.y + rect.h, b.l, zm);
        if (b.r) drawBorderSide(ctx, Math.round(rect.x + rect.w) - 0.5, rect.y, Math.round(rect.x + rect.w) - 0.5, rect.y + rect.h, b.r, zm);
        void rightIdx; void botIdx;
      }
    }

    drawCellFlashes(ctx, sh, L);

    drawSelection(ctx, sh, L);
    drawRemotePresence(ctx, sh, L, drawRows, drawCols);

    for (let i = 0; i < noted.length; i += 3) drawNotePin(sh, ctx, noted[i], noted[i + 1], noted[i + 2], clip);
    ctx.restore();
  }

  const gridRight = L.gridX + L.gridW - sbW;
  const gridBottom = L.gridY + L.gridH - sbH;

  paintBand({ x: L.gridX + L.frzW, y: L.gridY + L.frzH, w: gridRight - (L.gridX + L.frzW), h: gridBottom - (L.gridY + L.frzH) },
    r0, r1, c0, c1, 0, 0, r0, c0);

  if (L.frzC) paintBand({ x: L.gridX, y: L.gridY + L.frzH, w: L.frzW, h: gridBottom - (L.gridY + L.frzH) }, r0, r1, 0, L.frzC - 1, 0, 0, r0, 0);

  if (L.frzR) paintBand({ x: L.gridX + L.frzW, y: L.gridY, w: gridRight - (L.gridX + L.frzW), h: L.frzH }, 0, L.frzR - 1, c0, c1, 0, 0, 0, c0);

  if (L.frzC && L.frzR) paintBand({ x: L.gridX, y: L.gridY, w: L.frzW, h: L.frzH }, 0, L.frzR - 1, 0, L.frzC - 1, 0, 0, 0, 0);

  {
    const now = performance.now();
    let kind = null, rc = null;
    if (DragState.active && DragState.to) {
      kind = 'move';
      const t = DragState.to;
      rc = { x: colScreenX(sh, t.c1), y: rowScreenY(sh, t.r1),
             w: (sh.cols.offsetOf(t.c2 + 1) - sh.cols.offsetOf(t.c1)) * zm,
             h: (sh.rows.offsetOf(t.r2 + 1) - sh.rows.offsetOf(t.r1)) * zm };
    } else if (Mouse.mode === 'fill' && Mouse.data && Mouse.data.target) {
      kind = 'fill';
      const t = Mouse.data.target;
      rc = { x: colScreenX(sh, t.c1), y: rowScreenY(sh, t.r1),
             w: (sh.cols.offsetOf(t.c2 + 1) - sh.cols.offsetOf(t.c1)) * zm,
             h: (sh.rows.offsetOf(t.r2 + 1) - sh.rows.offsetOf(t.r1)) * zm };
    } else if (Mouse.mode === 'refSel' && Mouse.data && Mouse.data.anchor) {

      const d = Mouse.data;
      if (d.baseSheet === sh.id && d.cur) {
        kind = 'ref';
        const a = d.anchor;
        rc = { x: colScreenX(sh, Math.min(a.c, d.cur.c)), y: rowScreenY(sh, Math.min(a.r, d.cur.r)),
               w: (sh.cols.offsetOf(Math.max(a.c, d.cur.c) + 1) - sh.cols.offsetOf(Math.min(a.c, d.cur.c))) * zm,
               h: (sh.rows.offsetOf(Math.max(a.r, d.cur.r) + 1) - sh.rows.offsetOf(Math.min(a.r, d.cur.r))) * zm };
      }
    } else if (Mouse.mode === 'chartRef' && Mouse.data && Mouse.data.anchor) {

      const d = Mouse.data;
      if (d.baseSheet === sh.id && d.cur) {
        kind = 'ref';
        const a = d.anchor;
        rc = { x: colScreenX(sh, Math.min(a.c, d.cur.c)), y: rowScreenY(sh, Math.min(a.r, d.cur.r)),
               w: (sh.cols.offsetOf(Math.max(a.c, d.cur.c) + 1) - sh.cols.offsetOf(Math.min(a.c, d.cur.c))) * zm,
               h: (sh.rows.offsetOf(Math.max(a.r, d.cur.r) + 1) - sh.rows.offsetOf(Math.min(a.r, d.cur.r))) * zm };
      }
    } else if (PaintState.active && Mouse.mode === 'paint' && Mouse.data && Mouse.data.target) {
      kind = 'paint';
      const t = Mouse.data.target;
      rc = { x: colScreenX(sh, t.c1), y: rowScreenY(sh, t.r1),
             w: (sh.cols.offsetOf(t.c2 + 1) - sh.cols.offsetOf(t.c1)) * zm,
             h: (sh.rows.offsetOf(t.r2 + 1) - sh.rows.offsetOf(t.r1)) * zm };
    }
    if (kind) {
      if (DragGhost.kind !== kind) { DragGhost.kind = kind; DragGhost.rect = null; }
      stepDragGhost(rc.x, rc.y, rc.w, rc.h, true, now);
    } else if (DragGhost.rect && DragGhost.alpha > 0) {

      stepDragGhost(DragGhost.rect.x, DragGhost.rect.y, DragGhost.rect.w, DragGhost.rect.h, false, now);
    } else { DragGhost.kind = null; DragGhost.rect = null; }
    if (DragGhost.rect && DragGhost.alpha > 0.01) {
      if (DragGhost.kind === 'ref') drawRefStripes(ctx, DragGhost.rect, now, DragGhost.alpha);
      else drawDragDots(ctx, DragGhost.rect, now, DragGhost.alpha,
        DragGhost.kind === 'move' ? { lw: 2.6, tint: 0.09 } : { lw: 2.2, tint: 0.07 });
    }
  }

  if (Mouse.mode !== 'refSel') {
    const selRef = selectedRefRange();
    if (selRef) {
      drawRefStripes(ctx, {
        x: colScreenX(sh, selRef.c1), y: rowScreenY(sh, selRef.r1),
        w: (sh.cols.offsetOf(selRef.c2 + 1) - sh.cols.offsetOf(selRef.c1)) * zm,
        h: (sh.rows.offsetOf(selRef.r2 + 1) - sh.rows.offsetOf(selRef.r1)) * zm
      }, performance.now(), 1);
    }
  }

  if (Mouse.mode !== 'chartRef' && ChartPane.picking && ChartPane.draft) {
    const cpRange = chartPaneRange();
    if (cpRange && ChartPane.draft.sheetId === sh.id) {
      drawRefStripes(ctx, {
        x: colScreenX(sh, cpRange.c1), y: rowScreenY(sh, cpRange.r1),
        w: (sh.cols.offsetOf(cpRange.c2 + 1) - sh.cols.offsetOf(cpRange.c1)) * zm,
        h: (sh.rows.offsetOf(cpRange.r2 + 1) - sh.rows.offsetOf(cpRange.r1)) * zm
      }, performance.now(), 1);
    }
  }

  drawAuditArrows(ctx, sh, L, sbW, sbH);

  if (VIEW.showHeadings) {
    drawColHeaders(ctx, sh, L, c0, c1, r0, r1);
    drawRowHeaders(ctx, sh, L, r0, r1, c0, c1);

    ctx.strokeStyle = HDR_BORDER; ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, L.gridX - 0.5, L.gridY - 0.5);
    ctx.fillStyle = HDR_TXT;
    ctx.beginPath();
    const cx = L.gridX / 2, cy = L.gridY / 2, rr = Math.min(4, L.gridY / 5);
    ctx.moveTo(cx - rr, cy - rr); ctx.lineTo(cx + rr, cy - rr); ctx.lineTo(cx, cy + rr * 0.6); ctx.closePath();
    ctx.fill();
  }

  {
    const now = performance.now();
    const resizing = (Mouse.mode === 'resizeCol' || Mouse.mode === 'resizeRow') && Mouse.data;
    let lx = null, ly = null;
    if (resizing) {
      if (Mouse.mode === 'resizeCol') { lx = colScreenX(sh, Mouse.data.index) + colScreenW(sh, Mouse.data.index); }
      else { ly = rowScreenY(sh, Mouse.data.index) + rowScreenH(sh, Mouse.data.index); }
    }
    stepResizeFx(!!resizing, now);
    if (ResizeFx.alpha > 0.01 && (lx != null || ly != null)) {
      ctx.save();
      ctx.globalAlpha = ResizeFx.alpha;
      ctx.shadowColor = DRAG_GLOW(0.55 * ResizeFx.alpha);
      ctx.shadowBlur = 8;
      ctx.strokeStyle = DRAG_DOT;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.setLineDash([1, 5]);
      if (!SmoothScroll.reduced) ctx.lineDashOffset = -((now / 20) % 6);
      ctx.beginPath();
      if (lx != null) { ctx.moveTo(lx + 0.5, L.gridY); ctx.lineTo(lx + 0.5, gridBottom); }
      else { ctx.moveTo(L.gridX, ly + 0.5); ctx.lineTo(gridRight, ly + 0.5); }
      ctx.stroke();
      ctx.restore();
    }
  }

  if (L.frzC) { ctx.strokeStyle = '#b8bcc2'; ctx.lineWidth = 1.5; ctx.beginPath(); const x = L.gridX + L.frzW; ctx.moveTo(x, L.gridY); ctx.lineTo(x, L.gridY + L.gridH - sbH); ctx.stroke(); }
  if (L.frzR) { ctx.strokeStyle = '#b8bcc2'; ctx.lineWidth = 1.5; ctx.beginPath(); const y = L.gridY + L.frzH; ctx.moveTo(L.gridX, y); ctx.lineTo(L.gridX + L.gridW - sbW, y); ctx.stroke(); }

  if ((Mouse.mode === 'resizeCol' || Mouse.mode === 'resizeRow') && Mouse.data) {
    ctx.save();
    ctx.strokeStyle = 'rgba(33,115,70,0.18)'; ctx.lineWidth = 5;
    ctx.beginPath();
    if (Mouse.mode === 'resizeCol') {
      const gx = colScreenX(sh, Mouse.data.index) + colScreenW(sh, Mouse.data.index);
      ctx.moveTo(gx, L.gridY); ctx.lineTo(gx, L.gridY + L.gridH - sbH);
    } else {
      const gy = rowScreenY(sh, Mouse.data.index) + rowScreenH(sh, Mouse.data.index);
      ctx.moveTo(L.gridX, gy); ctx.lineTo(L.gridX + L.gridW - sbW, gy);
    }
    ctx.stroke();
    ctx.strokeStyle = '#217346'; ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  ctx.strokeStyle = '#e3e5e8'; ctx.lineWidth = 1;
  ctx.strokeRect(L.gridX + 0.5, L.gridY + 0.5, L.gridW - sbW - 1, L.gridH - sbH - 1);

  if (L.scrollVisibleV) drawVScrollbar(ctx, L);
  if (L.scrollVisibleH) drawHScrollbar(ctx, L);

  updateOverlayLayers();
}

function drawSparkline(ctx, rect, spark) {
  const vals = (spark.values || []).filter(v => typeof v === 'number');
  if (vals.length < 2) return;
  const pad = 3;
  const x0 = rect.x + pad, y0 = rect.y + pad, w0 = rect.w - pad * 2, h0 = rect.h - pad * 2;
  if (w0 <= 4 || h0 <= 4) return;
  const min = Math.min(...vals), max = Math.max(...vals);
  const span = (max - min) || 1;
  const vx = i => x0 + (w0 * i / (vals.length - 1));
  const vy = v => y0 + h0 - ((v - min) / span) * h0;
  const zeroY = y0 + h0 - ((0 - min) / span) * h0;
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
  ctx.clip();
  if (spark.type === 'bar' || spark.type === 'winloss') {
    const slot = w0 / vals.length;
    const bw = Math.max(1.5, slot - Math.min(2, slot * 0.3));
    vals.forEach((v, i) => {
      const bx = x0 + slot * i + (slot - bw) / 2;
      ctx.fillStyle = v >= 0 ? '#217346' : '#c4314b';
      if (spark.type === 'bar') {
        const by = vy(v);
        if (v >= 0) ctx.fillRect(bx, by, bw, Math.max(1, zeroY - by));
        else ctx.fillRect(bx, zeroY, bw, Math.max(1, by - zeroY));
      } else {

        if (v >= 0) ctx.fillRect(bx, y0 + 1, bw, Math.max(1, zeroY - y0 - 1));
        else ctx.fillRect(bx, zeroY + 1, bw, Math.max(1, y0 + h0 - zeroY - 2));
      }
    });
  } else {

    ctx.beginPath();
    vals.forEach((v, i) => { if (i === 0) ctx.moveTo(vx(i), vy(v)); else ctx.lineTo(vx(i), vy(v)); });
    ctx.lineTo(vx(vals.length - 1), y0 + h0);
    ctx.lineTo(vx(0), y0 + h0);
    ctx.closePath();
    ctx.fillStyle = 'rgba(33,115,70,0.10)';
    ctx.fill();

    ctx.beginPath();
    vals.forEach((v, i) => { if (i === 0) ctx.moveTo(vx(i), vy(v)); else ctx.lineTo(vx(i), vy(v)); });
    ctx.strokeStyle = '#217346';
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    ctx.stroke();

    const mi = vals.indexOf(min), ma = vals.indexOf(max);
    ctx.fillStyle = '#c4314b';
    ctx.beginPath(); ctx.arc(vx(mi), vy(min), 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#185c37';
    ctx.beginPath(); ctx.arc(vx(ma), vy(max), 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(vx(vals.length - 1), vy(vals[vals.length - 1]), 2.1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function clippedCellRect(rect, clip) {
  const x = Math.max(rect.x, clip.x), y = Math.max(rect.y, clip.y);
  const right = Math.min(rect.x + rect.w, clip.x + clip.w);
  const bottom = Math.min(rect.y + rect.h, clip.y + clip.h);
  return { x, y, w: Math.max(0, right - x), h: Math.max(0, bottom - y) };
}
let commentPinPath = null;

const NOTE_PIN_HOVER_SCALE = 0.15;

function notePinGeom(sh, r, c, rect, clip, grow) {
  const L = R.layout;
  const visible = clip ? clippedCellRect(rect, clip) : rect;
  const size = Math.min(32, Math.max(6, 17 * (L.zoom || 1)), visible.w - 2, visible.h - 2);
  if (size < 8) return null;
  const inset = Math.min(2, (visible.w - size) / 2, (visible.h - size) / 2);
  const drawn = size * (1 + NOTE_PIN_HOVER_SCALE * (grow || 0));
  return {
    cx: visible.x + visible.w - size - inset + size / 2,
    cy: visible.y + inset + size / 2,
    size: drawn,
    zoom: L.zoom || 1
  };
}

function onNotePin(sh, r, c, x, y) {
  if (!sh.notes || !sh.notes.has(key(r, c))) return false;
  const g = notePinGeom(sh, r, c, cellScreenRect(sh, r, c), null, 0);
  if (!g) return false;
  const pad = 2;
  return x >= g.cx - g.size / 2 - pad && x <= g.cx + g.size / 2 + pad &&
         y >= g.cy - g.size / 2 - pad && y <= g.cy + g.size / 2 + pad;
}

function drawNotePin(sh, ctx, r, c, rect, clip) {
  if (!sh.notes || !sh.notes.has(key(r, c))) return;
  const note = noteAt(sh, r, c);
  const cellK = sh.id + ':' + r + ':' + c;
  const hoverP = notePinScaleFor(cellK);
  const g = notePinGeom(sh, r, c, rect, clip, hoverP);
  if (!g) return;
  const size = g.size;
  if (!commentPinPath) {
    commentPinPath = new Path2D();
    commentPinPath.roundRect(0, 0, 24, 24, [12, 12, 12, 4]);
  }
  const face = note.resolved ? '#8a8a8a' : '#217346';
  const place = (cx, cy) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-Math.PI / 4);
    ctx.scale(size / 24, size / 24);
    ctx.translate(-12, -12);
    ctx.fill(commentPinPath);
    ctx.restore();
  };
  ctx.fillStyle = face;
  place(g.cx, g.cy);

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 ' + Math.max(6, Math.round(g.size * 0.5)) + 'px "DM Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(avatarLetter(note.author || 'You'), g.cx, g.cy);
  ctx.restore();
}

const NOTE_PIN_TWEEN_MS = 150;
const NotePinAnim = { hover: null, scales: new Map(), raf: 0 };
function notePinScaleFor(k) {
  const m = NotePinAnim.scales;
  const t = m.get(k);
  if (!t) return 0;
  const p = (performance.now() - t.t0) / NOTE_PIN_TWEEN_MS;
  if (p >= 1) {

    if (t.to === 0) m.delete(k); else { t.from = 1; t.t0 = performance.now(); }
    return t.to;
  }
  return t.from + (t.to - t.from) * (1 - Math.pow(1 - p, 3));
}
function retargetNotePin(k, to) {
  const from = notePinScaleFor(k);

  if (Math.abs(from - to) < 0.001) return;
  if (SmoothScroll.reduced) {
    if (to === 0) NotePinAnim.scales.delete(k); else NotePinAnim.scales.set(k, { from: 1, to: 1, t0: performance.now() });
    requestPaint();
    return;
  }
  NotePinAnim.scales.set(k, { from, to, t0: performance.now() });
  requestPaint();
  if (NotePinAnim.raf) return;
  const step = () => {
    NotePinAnim.raf = 0;

    const now = performance.now();
    let busy = false;
    for (const [k2, t] of NotePinAnim.scales) {
      if (now - t.t0 < NOTE_PIN_TWEEN_MS) { busy = true; continue; }
      if (t.to === 0) NotePinAnim.scales.delete(k2); else { t.from = 1; t.t0 = now; }
    }
    if (document.hidden) { NotePinAnim.scales.clear(); return; }
    requestPaint();
    if (busy) NotePinAnim.raf = requestAnimationFrame(step);
  };
  NotePinAnim.raf = requestAnimationFrame(step);
}
function setNotePinHover(k) {
  if (NotePinAnim.hover === k) return;
  const prev = NotePinAnim.hover;
  NotePinAnim.hover = k;
  if (prev) retargetNotePin(prev, 0);
  if (k) retargetNotePin(k, 1);
}
function drawCellContent(sh, ctx, r, c, rect, L, clip) {
  let info = displayValue(sh, r, c);
  {
    const gt = glideTextFor(sh, r, c);
    if (gt != null) info = Object.assign({}, info, { text: gt, isNum: true, isErr: false, isBool: false });
  }
  const style = info.style;
  const bg = style.backgroundColor, fg = style.color;
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(rect.x, rect.y, rect.w, rect.h); }
  if (info.spark) { drawSparkline(ctx, rect, info.spark); return; }
  if (info.text === '') return;
  const zm = L.zoom;
  const fs = Math.max(6, (style.fontSize || DEF.fontPt) * (96 / 72) * zm);
  const fontFam = style.fontFamily || DEF.fontFamily;
  ctx.font = (style.italic ? 'italic ' : '') + (style.bold ? '700 ' : '400 ') + fs + 'px "' + fontFam + '", Calibri, "Segoe UI", sans-serif';
  let color = info.isErr ? '#d13438' : (fg || '#1a1a1a');
  ctx.fillStyle = color;
  if (info.isBool) ctx.fillStyle = fg || '#1a1a1a';
  ctx.textBaseline = 'middle';

  const va = style.valign || 'middle';
  const pad = 3 * zm;
  let textY = rect.y + rect.h / 2;
  if (va === 'top') textY = rect.y + pad + fs * 0.55;
  else if (va === 'bottom') textY = rect.y + rect.h - pad - fs * 0.55;

  let align = style.halign || (info.isNum ? 'right' : info.isBool ? 'center' : 'left');
  if (info.isErr) align = style.halign || 'right';

  if (style.wrap && rect.w > 12) {
    const lines = wrapText(ctx, info.text, rect.w - pad * 2);
    const lh = fs * 1.25;
    const maxLines = Math.max(1, Math.floor((rect.h - pad) / lh));
    let startY = va === 'top' ? rect.y + pad + lh * 0.5 : va === 'bottom' ? rect.y + rect.h - pad - (Math.min(lines.length, maxLines) - 0.5) * lh : rect.y + rect.h / 2 - (Math.min(lines.length, maxLines) - 1) * lh / 2;
    ctx.save();
    ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.w, rect.h); ctx.clip();
    for (let i = 0; i < Math.min(lines.length, maxLines); i++) {
      ctx.textAlign = align === 'right' ? 'right' : align === 'center' ? 'center' : 'left';
      const tx = align === 'right' ? rect.x + rect.w - pad : align === 'center' ? rect.x + rect.w / 2 : rect.x + pad;
      ctx.fillText(lines[i], tx + (align === 'left' ? (style.indent || 0) * 8 * zm : 0), startY + i * lh);
    }
    ctx.restore();
    return;
  }

  ctx.textAlign = align === 'right' ? 'right' : align === 'center' ? 'center' : 'left';
  const tw = ctx.measureText(info.text).width;
  const avail = rect.w - pad * 2;
  let tx = align === 'right' ? rect.x + rect.w - pad : align === 'center' ? rect.x + rect.w / 2 : rect.x + pad + (style.indent || 0) * 8 * zm;

  if (tw > avail) {
    if (info.isNum) {

      ctx.save();
      ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.w, rect.h); ctx.clip();
      const cw = Math.max(4, ctx.measureText('#').width);
      const n = Math.max(1, Math.floor((rect.w - pad * 2) / cw));
      ctx.fillText('#'.repeat(n), rect.x + rect.w - pad, textY);
      ctx.restore();
      return;
    }
    if (info.isBool || align === 'center') {
      ctx.save();
      ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.w, rect.h); ctx.clip();
      ctx.fillText(info.text, tx, textY);
      ctx.restore();
      return;
    }

    let extW = rect.w;
    const dir = align === 'right' ? -1 : 1;
    let edge = align === 'right' ? rect.x : rect.x + rect.w;
    let cc = c;
    for (let k = 0; k < 50; k++) {
      cc += dir;
      if (cc < 0 || cc >= MAX_COLS) break;
      const nb = sh.cells.get(key(r, cc));
      const nm = mergeAt(sh, r, cc);
      if (nb && (nb.v != null || nb.f)) break;
      if (nm) break;
      if (!sh.cols.visible(cc)) continue;
      extW += colScreenW(sh, cc);
    }
    const spill = Math.max(0, extW - rect.w);
    const clipX = align === 'right' ? rect.x - spill : rect.x;
    const clipW = rect.w + spill;
    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX, rect.y, clipW, rect.h);
    ctx.clip();
    ctx.textAlign = align;
    ctx.fillText(info.text, tx, textY);
    ctx.restore();
    return;
  }

  if (style.underline || style.strike) {
    ctx.save();
    const ty = textY + fs * 0.42;
    if (style.underline === 2) {
      ctx.fillRect(tx - (align === 'right' ? tw : 0), ty, tw, 1);
      ctx.fillRect(tx - (align === 'right' ? tw : 0), ty + 2.5, tw, 1);
    } else if (style.underline === 1) {
      ctx.fillRect(tx - (align === 'right' ? tw : 0), ty + 0.5, tw, 1);
    }
    if (style.strike) ctx.fillRect(tx - (align === 'right' ? tw : 0), textY - fs * 0.12, tw, 1);
    ctx.restore();
  }
  ctx.fillText(info.text, tx, textY);
}

function wrapText(ctx, text, maxW) {
  const words = String(text).split(/\r?\n/);
  const lines = [];
  for (const w0 of words) {
    const words2 = w0.split(' ');
    let line = '';
    for (const wd of words2) {
      const test = line ? line + ' ' + wd : wd;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = wd; }
      else line = test;
    }
    lines.push(line);
  }
  return lines;
}

function rangeIntersectsHeaders(rg, kind, idx) {
  if (kind === 'col') return rg.c1 <= idx && idx <= rg.c2 && (isColSelection(rg) || (rg.r1 === 0 && rg.r2 >= MAX_ROWS - 1));
  return rg.r1 <= idx && idx <= rg.r2 && (isRowSelection(rg) || (rg.c1 === 0 && rg.c2 >= MAX_COLS - 1));
}
function headerSelected(sh, kind, idx) {
  if (SEL.sheetId !== sh.id) return { sel: false, act: false };
  for (let i = 0; i < SEL.ranges.length; i++) {
    const rg = SEL.ranges[i];
    if (rangeIntersectsHeaders(rg, kind, idx)) return { sel: true, act: i === SEL.activeIdx };
  }
  return { sel: false, act: false };
}

function drawColHeaders(ctx, sh, L, c0, c1, r0, r1) {
  ctx.save();
  ctx.beginPath(); ctx.rect(L.gridX, 0, L.gridW, L.gridY); ctx.clip();
  ctx.font = Math.round(11 * Math.min(L.zoom, 1.4)) + 'px "Segoe UI", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const one = c => {
    if (!sh.cols.visible(c)) return;
    const w = colScreenW(sh, c);
    if (w <= 0) return;
    const x = colScreenX(sh, c);
    const hs = headerSelected(sh, 'col', c);
    if (hs.sel) { ctx.fillStyle = hs.act ? '#9dc3ae' : LHdrSel; ctx.fillRect(x, 0, w, L.gridY); }
    else if (c === Hover.col) { ctx.fillStyle = LHdrHover; ctx.fillRect(x, 0, w, L.gridY); }
    ctx.strokeStyle = HDR_BORDER; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, L.gridY);
    ctx.moveTo(x, L.gridY - 0.5); ctx.lineTo(x + w, L.gridY - 0.5);
    ctx.stroke();
    ctx.fillStyle = hs.sel ? '#1c5233' : (c === Hover.col ? '#3b6e52' : HDR_TXT);
    ctx.fillText(colName(c), x + w / 2, L.gridY / 2 + 0.5);
  };

  for (let c = 0; c < L.frzC; c++) one(c);
  let c = c0;
  let guard = 0;
  while (c <= c1 && guard++ < 300) { one(c); c++; }
  ctx.restore();
}
const LHdrSel = '#cde5d7';
const LHdrHover = '#e3f0e8';
function drawRowHeaders(ctx, sh, L, r0, r1, c0, c1) {
  ctx.save();
  ctx.beginPath(); ctx.rect(0, L.gridY, L.gridX, L.gridH); ctx.clip();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const one = r => {
    if (!sh.rows.visible(r)) return;
    const h = rowScreenH(sh, r);
    if (h <= 0) return;
    const y = rowScreenY(sh, r);
    const hs = headerSelected(sh, 'row', r);
    if (hs.sel) { ctx.fillStyle = hs.act ? '#9dc3ae' : LHdrSel; ctx.fillRect(0, y, L.gridX, h); }
    else if (r === Hover.row) { ctx.fillStyle = LHdrHover; ctx.fillRect(0, y, L.gridX, h); }
    ctx.strokeStyle = HDR_BORDER; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(L.gridX, Math.round(y) + 0.5);
    ctx.moveTo(L.gridX - 0.5, y); ctx.lineTo(L.gridX - 0.5, y + h);
    ctx.stroke();
    ctx.fillStyle = hs.sel ? '#1c5233' : (r === Hover.row ? '#3b6e52' : HDR_TXT);
    ctx.font = Math.round(11 * Math.min(L.zoom, 1.4)) + 'px "Segoe UI", sans-serif';
    ctx.fillText(String(r + 1), L.gridX / 2, y + h / 2 + 0.5);
  };

  for (let r = 0; r < L.frzR; r++) one(r);
  let r = r0;
  let guard = 0;
  while (r <= r1 && guard++ < 400) { one(r); r++; }
  ctx.restore();
}

function drawSelectionFill(ctx, sh, L) {
  if (SEL.sheetId !== sh.id) return;
  const zm = L.zoom;
  const animP = selAnimP();
  for (let i = 0; i < SEL.ranges.length; i++) {
    const rg = SEL.ranges[i];
    const isActive = i === SEL.activeIdx;
    const multi = SEL.ranges.length > 1 || rg.r1 !== rg.r2 || rg.c1 !== rg.c2;
    if (!multi || isErrViewport(rg)) continue;
    ctx.fillStyle = 'rgba(33,115,70,' + (0.10 * (isActive ? animP : 1)).toFixed(3) + ')';
    ctx.fillRect(colScreenX(sh, rg.c1), rowScreenY(sh, rg.r1),
      (sh.cols.offsetOf(rg.c2 + 1) - sh.cols.offsetOf(rg.c1)) * zm,
      (sh.rows.offsetOf(rg.r2 + 1) - sh.rows.offsetOf(rg.r1)) * zm);
  }
  const act = SEL.ranges[SEL.activeIdx];
  if (!act || SEL.ranges.length === 1 && act.r1 === act.r2 && act.c1 === act.c2) return;
  const am = mergeAt(sh, SEL.active.r, SEL.active.c);
  const arect = am ? cellScreenRect(sh, SEL.active.r, SEL.active.c) : { x: colScreenX(sh, SEL.active.c), y: rowScreenY(sh, SEL.active.r), w: colScreenW(sh, SEL.active.c), h: rowScreenH(sh, SEL.active.r) };
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(arect.x, arect.y, arect.w, arect.h);
}

function drawSelection(ctx, sh, L) {
  if (SEL.sheetId !== sh.id) return;
  const zm = L.zoom;
  const animP = selAnimP();
  const fromRg = (SelAnim.active && SelAnim.from) ? SelAnim.from : null;
  for (let i = 0; i < SEL.ranges.length; i++) {
    const rg = SEL.ranges[i];
    const isActive = i === SEL.activeIdx;
    const x = colScreenX(sh, rg.c1), y = rowScreenY(sh, rg.r1);
    const w = (sh.cols.offsetOf(rg.c2 + 1) - sh.cols.offsetOf(rg.c1)) * zm;
    const h = (sh.rows.offsetOf(rg.r2 + 1) - sh.rows.offsetOf(rg.r1)) * zm;
    const multi = SEL.ranges.length > 1 || rg.r1 !== rg.r2 || rg.c1 !== rg.c2;

    let bx = x, by = y, bw = w, bh = h;
    if (isActive && fromRg && animP < 1) {
      const fx = colScreenX(sh, fromRg.c1), fy = rowScreenY(sh, fromRg.r1);
      const fw = (sh.cols.offsetOf(fromRg.c2 + 1) - sh.cols.offsetOf(fromRg.c1)) * zm;
      const fh = (sh.rows.offsetOf(fromRg.r2 + 1) - sh.rows.offsetOf(fromRg.r1)) * zm;
      const t = lerpRangeRect({ sx: fx, sy: fy, sw: fw, sh: fh }, { sx: x, sy: y, sw: w, sh: h }, animP);
      bx = t.x; by = t.y; bw = t.w; bh = t.h;
    }
    ctx.strokeStyle = SEL_COLOR;
    if (i === SEL.activeIdx || SEL.ranges.length > 1) {
      ctx.save();
      if (isActive) { ctx.shadowColor = 'rgba(33,115,70,0.28)'; ctx.shadowBlur = 5; }
      ctx.lineWidth = multi ? 1.4 : 2;
      roundRect(ctx, Math.round(bx) + 0.5, Math.round(by) + 0.5, Math.max(2, Math.round(bw) - 1), Math.max(2, Math.round(bh) - 1), 2);
      ctx.stroke();
      ctx.restore();
    }
    if (isActive && multi) {
      const arect2 = mergeAt(sh, SEL.active.r, SEL.active.c) ? cellScreenRect(sh, SEL.active.r, SEL.active.c)
        : { x: colScreenX(sh, SEL.active.c), y: rowScreenY(sh, SEL.active.r), w: colScreenW(sh, SEL.active.c), h: rowScreenH(sh, SEL.active.r) };
      ctx.lineWidth = 2;
      ctx.strokeRect(arect2.x + 0.5, arect2.y + 0.5, arect2.w - 1, arect2.h - 1);
    }

    if (isActive && !Edit.active && !(rg.r1 === 0 && rg.c1 === 0 && rg.r2 >= MAX_ROWS - 1)) {
      const fr = activeSelRange();
      const hx0 = colScreenX(sh, fr.c2) + colScreenW(sh, fr.c2);
      const hy0 = rowScreenY(sh, fr.r2) + rowScreenH(sh, fr.r2);
      const handleHot = Hover.handle || Mouse.mode === 'fill';
      const hs = handleHot ? 9 : 7;
      const hx = hx0 - hs / 2, hy = hy0 - hs / 2;
      ctx.save();
      if (handleHot) { ctx.shadowColor = 'rgba(47,158,99,0.55)'; ctx.shadowBlur = 8; }
      ctx.fillStyle = SEL_COLOR;
      roundRect(ctx, hx, hy, hs, hs, 1.5);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      roundRect(ctx, hx + 0.5, hy + 0.5, hs - 1, hs - 1, 1);
      ctx.stroke();
      ctx.restore();
    }
  }

  if (Clip.marquee) {
    const rg = Clip.marquee.range;
    const x = colScreenX(sh, rg.c1), y = rowScreenY(sh, rg.r1);
    const w = (sh.cols.offsetOf(rg.c2 + 1) - sh.cols.offsetOf(rg.c1)) * zm;
    const h = (sh.rows.offsetOf(rg.r2 + 1) - sh.rows.offsetOf(rg.r1)) * zm;
    ctx.strokeStyle = '#e8a33d';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.lineDashOffset = -(Date.now() / 60 % 9);
    ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
    ctx.setLineDash([]);
  }

}
function drawRemotePresence(ctx, sh, L, drawRows, drawCols) {
  if (!sh || !L || !remotePresence.length) return;
  if (WB && WB.activeSheetId && sh.id !== WB.activeSheetId) return;
  if (!drawRows || !drawCols || !drawRows.length || !drawCols.length) return;
  const zm = L.zoom;
  const rMin = drawRows[0], rMax = drawRows[drawRows.length - 1];
  const cMin = drawCols[0], cMax = drawCols[drawCols.length - 1];
  const maxR = MAX_ROWS - 1, maxC = MAX_COLS - 1;
  const safeColor = raw => /^#[0-9a-f]{3,8}$/i.test(String(raw || '')) ? String(raw) : '#2563eb';
  const toNum = v => typeof v === 'number' && isFinite(v) ? Math.trunc(v) : (typeof v === 'string' && v.trim() !== '' ? Math.trunc(Number(v)) : NaN);

  for (let ui = 0; ui < remotePresence.length; ui++) {
    const u = remotePresence[ui];
    const p = u && u.presence;
    if (!p || p.sheetId !== sh.id) continue;
    const color = safeColor(u.color);
    const ranges = [];
    if (Array.isArray(p.ranges)) {
      for (let i = 0; i < p.ranges.length && ranges.length < 8; i++) {
        const rg = p.ranges[i];
        if (rg && typeof rg === 'object') ranges.push(rg);
      }
    }
    const pr = toNum(p.r), pc = toNum(p.c);
    if (!ranges.length && isFinite(pr) && isFinite(pc)) ranges.push({ r1: pr, r2: pr, c1: pc, c2: pc });

    ctx.save();
    for (let i = 0; i < ranges.length; i++) {
      const rg = ranges[i];
      let r1 = toNum(rg.r1), r2 = toNum(rg.r2), c1 = toNum(rg.c1), c2 = toNum(rg.c2);
      if (!isFinite(r1) || !isFinite(r2) || !isFinite(c1) || !isFinite(c2)) continue;
      if (r1 > r2) { const t = r1; r1 = r2; r2 = t; }
      if (c1 > c2) { const t = c1; c1 = c2; c2 = t; }
      r1 = Math.max(r1, 0, rMin); r2 = Math.min(r2, maxR, rMax);
      c1 = Math.max(c1, 0, cMin); c2 = Math.min(c2, maxC, cMax);
      if (r1 > r2 || c1 > c2) continue;
      const x = colScreenX(sh, c1), y = rowScreenY(sh, r1);
      const w = (sh.cols.offsetOf(c2 + 1) - sh.cols.offsetOf(c1)) * zm;
      const h = (sh.rows.offsetOf(r2 + 1) - sh.rows.offsetOf(r1)) * zm;
      if (!(w > 0) || !(h > 0)) continue;
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.max(1, Math.round(w) - 1), Math.max(1, Math.round(h) - 1));
    }
    if (isFinite(pr) && isFinite(pc) && pr >= 0 && pc >= 0 && pr <= maxR && pc <= maxC && pr >= rMin && pr <= rMax && pc >= cMin && pc <= cMax && sh.rows.visible(pr) && sh.cols.visible(pc)) {
      const rect = cellScreenRect(sh, pr, pc);
      if (rect && rect.w > 0 && rect.h > 0) {
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = color;
        ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.strokeRect(Math.round(rect.x) + 1, Math.round(rect.y) + 1, Math.max(1, Math.round(rect.w) - 2), Math.max(1, Math.round(rect.h) - 2));
      }
    }
    ctx.restore();
  }
}
function isErrViewport() { return false; }

function vThumbMetrics(L) {
  const sh = activeSheet();
  const total = sh.rows.total();
  const frzH = sumFrozen(sh.rows, L.frzR);
  const view = (L.gridH - (L.scrollVisibleH ? L.sb : 0)) - L.frzH;
  const maxScroll = Math.max(1, total - frzH - view / L.zoom);
  const y = clamp(Scroll.y, 0, maxScroll);
  const frac = view / L.zoom / Math.max(total - frzH, 1);
  const trackY = L.gridY, trackH = L.gridH - (L.scrollVisibleH ? L.sb : 0);
  const thumbH = clamp(trackH * frac, 28, trackH);
  const thumbY = trackY + L.frzH + (trackH - L.frzH - thumbH) * (y / maxScroll);
  return { trackY, trackH, thumbY, thumbH, maxScroll };
}
function hThumbMetrics(L) {
  const sh = activeSheet();
  const total = sh.cols.total();
  const frzW = sumFrozen(sh.cols, L.frzC);
  const view = (L.gridW - (L.scrollVisibleV ? L.sb : 0)) - L.frzW;
  const maxScroll = Math.max(1, total - frzW - view / L.zoom);
  const x = clamp(Scroll.x, 0, maxScroll);
  const frac = view / L.zoom / Math.max(total - frzW, 1);
  const trackX = L.gridX, trackW = L.gridW - (L.scrollVisibleV ? L.sb : 0);
  const thumbW = clamp(trackW * frac, 28, trackW);
  const thumbX = trackX + L.frzW + (trackW - L.frzW - thumbW) * (x / maxScroll);
  return { trackX, trackW, thumbX, thumbW, maxScroll };
}
function drawVScrollbar(ctx, L) {
  const m = vThumbMetrics(L);
  ctx.save();
  if (!SmoothScroll.reduced) ctx.globalAlpha = Math.max(0, Math.min(1, SbFade.alpha));
  ctx.fillStyle = '#f1f2f3';
  ctx.fillRect(L.w - L.sb, L.gridY, L.sb, L.gridH - (L.scrollVisibleH ? L.sb : 0));
  const drag = Mouse.mode === 'vscrollDrag';
  ctx.fillStyle = drag ? '#969ca3' : (Hover.sb === 'vscroll' ? '#aab0b6' : '#c4c7cb');
  roundRect(ctx, L.w - L.sb + 2, m.thumbY, L.sb - 4, m.thumbH, 3);
  ctx.fill();
  ctx.restore();
}
function drawHScrollbar(ctx, L) {
  const m = hThumbMetrics(L);
  ctx.save();
  if (!SmoothScroll.reduced) ctx.globalAlpha = Math.max(0, Math.min(1, SbFade.alpha));
  ctx.fillStyle = '#f1f2f3';
  ctx.fillRect(L.gridX, L.h - L.sb, L.gridW - (L.scrollVisibleV ? L.sb : 0), L.sb);
  const drag = Mouse.mode === 'hscrollDrag';
  ctx.fillStyle = drag ? '#969ca3' : (Hover.sb === 'hscroll' ? '#aab0b6' : '#c4c7cb');
  roundRect(ctx, m.thumbX, L.h - L.sb + 2, m.thumbW, L.sb - 4, 3);
  ctx.fill();
  ctx.restore();
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function scrollByPx(dx, dy) {
  cancelSmoothScroll();
  Scroll.x += dx; Scroll.y += dy;
  clampScroll();
  sbActivity();
  requestPaint();
}

const SmoothScroll = { tx: 0, ty: 0, raf: 0, active: false,
  reduced: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches };
function smoothScrollBy(dx, dy) {
  sbActivity();
  if (SmoothScroll.reduced) { scrollByPx(dx, dy); return; }
  if (!SmoothScroll.active) {
    SmoothScroll.tx = Scroll.x; SmoothScroll.ty = Scroll.y; SmoothScroll.active = true;
  }
  SmoothScroll.tx += dx; SmoothScroll.ty += dy;
  if (!SmoothScroll.raf) SmoothScroll.raf = requestAnimationFrame(smoothScrollStep);
}
function smoothScrollStep() {
  SmoothScroll.raf = 0;
  if (!SmoothScroll.active) return;
  const k = 0.26;
  Scroll.x += (SmoothScroll.tx - Scroll.x) * k;
  Scroll.y += (SmoothScroll.ty - Scroll.y) * k;
  clampScroll();
  sbActivity();
  requestPaint();
  if (Math.abs(SmoothScroll.tx - Scroll.x) < 0.5 && Math.abs(SmoothScroll.ty - Scroll.y) < 0.5) {
    Scroll.x = SmoothScroll.tx; Scroll.y = SmoothScroll.ty;
    clampScroll();
    SmoothScroll.active = false;
    requestPaint();
  } else {
    SmoothScroll.raf = requestAnimationFrame(smoothScrollStep);
  }
}
function cancelSmoothScroll() {
  SmoothScroll.active = false;
  if (SmoothScroll.raf) { cancelAnimationFrame(SmoothScroll.raf); SmoothScroll.raf = 0; }
}

function smoothScrollTo(tx, ty) {
  if (SmoothScroll.reduced) {
    cancelSmoothScroll();
    Scroll.x = tx; Scroll.y = ty; clampScroll(); scheduleScrollUI(); requestPaint();
    return;
  }
  cancelSmoothScroll();
  SmoothScroll.tx = tx; SmoothScroll.ty = ty; SmoothScroll.active = true;
  SmoothScroll.raf = requestAnimationFrame(smoothScrollStep);
}

const SbFade = { alpha: 1, last: performance.now(), raf: 0 };
let sbIdleTimer = 0;
function sbActivity() {
  if (SmoothScroll.reduced) return;
  SbFade.last = performance.now();
  if (sbIdleTimer) { clearTimeout(sbIdleTimer); sbIdleTimer = 0; }
  if (SbFade.alpha < 1 && !SbFade.raf) SbFade.raf = requestAnimationFrame(sbFadeStep);
  sbIdleTimer = setTimeout(() => { sbIdleTimer = 0; if (!SbFade.raf) SbFade.raf = requestAnimationFrame(sbFadeStep); }, 1450);
}
function sbFadeTarget() {
  const dragging = Mouse.mode === 'vscrollDrag' || Mouse.mode === 'hscrollDrag';
  return (dragging || Hover.sb || performance.now() - SbFade.last < 1400) ? 1 : 0;
}
function sbFadeStep() {
  SbFade.raf = 0;
  const t = sbFadeTarget();
  if (Math.abs(t - SbFade.alpha) < 0.02) {
    if (SbFade.alpha !== t) { SbFade.alpha = t; requestPaint(); }
    return;
  }
  SbFade.alpha += (t - SbFade.alpha) * 0.15;
  requestPaint();
  SbFade.raf = requestAnimationFrame(sbFadeStep);
}

const CellFlashes = { list: [], raf: 0 };
function flashCell(sh, r, c) {
  if (SmoothScroll.reduced) return;
  CellFlashes.list = CellFlashes.list.filter(f => !(f.sid === sh.id && f.r === r && f.c === c));
  CellFlashes.list.push({ sid: sh.id, r, c, t0: performance.now() });
  if (CellFlashes.list.length > 240) CellFlashes.list.splice(0, CellFlashes.list.length - 240);
  if (!CellFlashes.raf) CellFlashes.raf = requestAnimationFrame(flashStep);
}
function flashStep() {
  CellFlashes.raf = 0;
  const now = performance.now();
  CellFlashes.list = CellFlashes.list.filter(f => now - f.t0 < 420);
  requestPaint();
  if (CellFlashes.list.length) CellFlashes.raf = requestAnimationFrame(flashStep);
}
function drawCellFlashes(ctx, sh, L) {
  if (!CellFlashes.list.length) return;
  const now = performance.now();
  ctx.save();
  for (const f of CellFlashes.list) {
    if (f.sid !== sh.id) continue;
    const p = Math.min(1, (now - f.t0) / 420);
    const a = (1 - p) * 0.30;
    if (a <= 0.01) continue;
    const m = mergeAt(sh, f.r, f.c);
    const rect = m ? cellScreenRect(sh, f.r, f.c)
      : { x: colScreenX(sh, f.c), y: rowScreenY(sh, f.r), w: colScreenW(sh, f.c), h: rowScreenH(sh, f.r) };
    if (rect.x > L.w || rect.y > L.h || rect.x + rect.w < L.gridX || rect.y + rect.h < L.gridY) continue;
    ctx.fillStyle = 'rgba(33,115,70,' + a.toFixed(3) + ')';
    roundRect(ctx, rect.x + 0.5, rect.y + 0.5, Math.max(1, rect.w - 1), Math.max(1, rect.h - 1), 2);
    ctx.fill();
  }
  ctx.restore();
}

const CellGlides = { map: new Map(), raf: 0 };
function glideNumber(sh, r, c, fromV, toV, fmt) {
  if (SmoothScroll.reduced || document.hidden) return;
  if (typeof fromV !== 'number' || typeof toV !== 'number' || !isFinite(fromV) || !isFinite(toV) || fromV === toV) return;
  const k = sh.id + ':' + r + ':' + c;
  let from = fromV;
  const cur = CellGlides.map.get(k);
  if (cur) {
    const p = Math.min(1, (performance.now() - cur.t0) / cur.dur);
    if (p < 1) from = cur.from + (cur.to - cur.from) * (1 - Math.pow(1 - p, 3));
  }
  CellGlides.map.set(k, { from, to: toV, fmt: fmt || 'General', t0: performance.now(), dur: 360 });
  if (CellGlides.map.size > 400) {
    let n = CellGlides.map.size - 400;
    for (const k2 of CellGlides.map.keys()) { if (n-- <= 0) break; CellGlides.map.delete(k2); }
  }
  if (!CellGlides.raf) CellGlides.raf = requestAnimationFrame(glideStep);
}
function glideStep() {
  CellGlides.raf = 0;
  const now = performance.now();
  for (const [k, g] of CellGlides.map) if (now - g.t0 >= g.dur) CellGlides.map.delete(k);
  requestPaint();
  if (CellGlides.map.size) CellGlides.raf = requestAnimationFrame(glideStep);
}
function glideTextFor(sh, r, c) {
  if (!CellGlides.map.size) return null;
  const k = sh.id + ':' + r + ':' + c;
  const g = CellGlides.map.get(k);
  if (!g) return null;
  const p = Math.min(1, (performance.now() - g.t0) / g.dur);
  if (p >= 1) { CellGlides.map.delete(k); return null; }
  const e = 1 - Math.pow(1 - p, 3);
  let val = g.from + (g.to - g.from) * e;
  if (Number.isInteger(g.from) && Number.isInteger(g.to)) val = Math.round(val);
  return formatValue(val, g.fmt);
}

const MarqueeAnim = { raf: 0, last: 0 };
function startMarqueeAnim() {
  if (SmoothScroll.reduced || MarqueeAnim.raf) return;
  const step = ts => {
    MarqueeAnim.raf = 0;
    if (!Clip.marquee || document.hidden) return;
    if (ts - MarqueeAnim.last > 48) { MarqueeAnim.last = ts; requestPaint(); }
    MarqueeAnim.raf = requestAnimationFrame(step);
  };
  MarqueeAnim.raf = requestAnimationFrame(step);
}

const SelAnim = { t0: 0, dur: 120, active: false, raf: 0, from: null, pending: false };
function selAnimEase(p) { return 1 - Math.pow(1 - p, 3); }
function beginSelAnim(from, to) {
  if (SmoothScroll.reduced || !from || !to) return;
  if (from.r1 === to.r1 && from.c1 === to.c1 && from.r2 === to.r2 && from.c2 === to.c2) return;
  SelAnim.from = from;
  SelAnim.t0 = performance.now();
  SelAnim.active = true;
  if (!SelAnim.raf) {
    const step = () => {
      SelAnim.raf = 0;
      if (!SelAnim.active) return;
      if (performance.now() - SelAnim.t0 >= SelAnim.dur) { SelAnim.active = false; requestPaint(); return; }
      requestPaint();
      SelAnim.raf = requestAnimationFrame(step);
    };
    SelAnim.raf = requestAnimationFrame(step);
  }
}
function selAnimP() {
  if (!SelAnim.active) return 1;
  const p = (performance.now() - SelAnim.t0) / SelAnim.dur;
  if (p >= 1) { SelAnim.active = false; return 1; }
  return selAnimEase(Math.max(0, p));
}
function lerpRangeRect(a, b, p) {
  const L = (x, y) => x + (y - x) * p;
  return {
    x: L(a.sx, b.sx), y: L(a.sy, b.sy),
    w: L(a.sw, b.sw), h: L(a.sh, b.sh)
  };
}

let overlaySig = '';
function updateOverlayLayers() {
  const sh = activeSheet();
  const sig = [WB.activeSheetId, Math.round(Scroll.x), Math.round(Scroll.y), VIEW.zoom, VIEW.showHeadings ? 1 : 0, SEL.active.r, SEL.active.c, Edit.active ? 1 : 0].join('|');
  if (sig === overlaySig) return;
  overlaySig = sig;
  repositionCharts();
}
function repositionCharts() {
  const sh = activeSheet();
  const L = R.layout;
  if (!L) return;
  document.querySelectorAll('.chart-frame[data-cid]').forEach(frame => {
    const chart = sh.charts.find(c => c.id === frame.dataset.cid);
    if (!chart) return;
    const x = L.gridX + L.frzW + (chart.x - sumFrozen(sh.cols, L.frzC) - Scroll.x) * VIEW.zoom;
    const y = L.gridY + L.frzH + (chart.y - sumFrozen(sh.rows, L.frzR) - Scroll.y) * VIEW.zoom;
    frame.style.left = x + 'px';
    frame.style.top = y + 'px';
  });
}

function gridPos(e) {
  const rect = R.canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function setupGridEvents() {
R.canvas.addEventListener('mousedown', e => {
  if (e.button !== 0 && e.button !== 2) return;
  const p = gridPos(e);

  if (e.button === 0 && Audit.mode) {
    const chip = auditChipAt(p.x, p.y);
    if (chip) { if (Edit.active) finishEdit(); jumpToAuditChip(chip); e.preventDefault(); return; }
  }
  const hit = hitTest(p.x, p.y);
  closePopups();

  if (Edit.active) {
    if (Edit.refMode && hit.zone === 'grid') { startRefSelect(e, hit.r, hit.c); e.preventDefault(); return; }
    finishEdit();
  }
  if (PaintState.active) { startPaint(e, hit); e.preventDefault(); return; }
  if (e.button === 2) { e.preventDefault(); return; }

  if (e.button === 0 && ChartPane.picking && ChartPane.draft && hit.zone === 'grid' && activeSheet().id === ChartPane.draft.sheetId) {
    startChartRefSelect(hit.r, hit.c); e.preventDefault(); return;
  }
  if (hit.zone === 'corner') { selectAll(); e.preventDefault(); return; }
  if (hit.zone === 'vscroll' || hit.zone === 'hscroll') { startScrollbarDrag(e, hit); e.preventDefault(); return; }
  if (hit.zone === 'colhdr' || hit.zone === 'rowhdr') {
    const edge = hitHeaderEdge(p.x, p.y);
    if (edge) { startResize(e, edge); e.preventDefault(); return; }
    if (hit.zone === 'colhdr') { startHeaderDrag(e, hit, 'col'); }
    else startHeaderDrag(e, hit, 'row');
    e.preventDefault(); return;
  }
  if (hit.zone !== 'grid') return;
  const { r, c } = hit;

  if (e.button === 0 && onNotePin(activeSheet(), r, c, p.x, p.y)) {
    e.preventDefault();
    toggleNotePopover(r, c, e);
    return;
  }

  if (onFillHandle(p.x, p.y)) { startFill(e, p); e.preventDefault(); return; }

  if (!e.shiftKey && !e.ctrlKey && !e.metaKey && nearSelectionBorder(p.x, p.y)) { startMove(e, p); e.preventDefault(); return; }

  startSelect(e, r, c);
  e.preventDefault();
});

R.canvas.addEventListener('mousemove', e => {
  const p = gridPos(e);
  if (!Mouse.mode) {

    const hit = hitTest(p.x, p.y);
    let cur = 'default';
    if (Audit.mode && auditChipAt(p.x, p.y)) cur = 'pointer';
    else if (PaintState.active) cur = 'crosshair';
    else if (hit.zone === 'colhdr' || hit.zone === 'rowhdr') {
      const edge = hitHeaderEdge(p.x, p.y);
      cur = edge ? (edge.kind === 'col' ? 'col-resize' : 'row-resize') : (hit.zone === 'colhdr' ? 'default' : 'default');
      if (hit.zone === 'colhdr' && !edge && p.y <= R.layout.gridY) cur = 'default';
    } else if (hit.zone === 'vscroll') cur = 'default';
    else if (hit.zone === 'hscroll') cur = 'default';
    let handleHover = false;
    let pinKey = null;
    if (hit.zone === 'grid') {
      if (onFillHandle(p.x, p.y)) { cur = 'crosshair'; handleHover = true; }
      else if (!Edit.active && nearSelectionBorder(p.x, p.y)) cur = 'move';
      else if (Edit.active && Edit.refMode) cur = 'crosshair';
      else if (ChartPane.picking && ChartPane.draft && activeSheet().id === ChartPane.draft.sheetId) cur = 'crosshair';
      else if (onNotePin(activeSheet(), hit.r, hit.c, p.x, p.y)) { cur = 'pointer'; pinKey = activeSheet().id + ':' + hit.r + ':' + hit.c; }
    }
    R.canvas.style.cursor = cur;

    setNotePinHover(pinKey);
    const sbHover = (hit.zone === 'vscroll' || hit.zone === 'hscroll') ? hit.zone : null;
    if (handleHover !== Hover.handle || sbHover !== Hover.sb) {
      Hover.handle = handleHover; Hover.sb = sbHover;
      if (sbHover) sbActivity();
      if (!Edit.active && !Mouse.mode) requestPaint();
    }

    const newHover = { col: -1, row: -1 };
    if (hit.zone === 'colhdr') {
      const pc = pointToCellPx(p.x, R.layout.gridY + 0.01);
      if (pc) newHover.col = pc.c;
    } else if (hit.zone === 'rowhdr') {
      const pr = pointToCellPx(R.layout.gridX + 0.01, p.y);
      if (pr) newHover.row = pr.r;
    }
    if (newHover.col !== Hover.col || newHover.row !== Hover.row) {
      Hover.col = newHover.col; Hover.row = newHover.row;
      if (!Edit.active && !Mouse.mode) requestPaint();
    }
    return;
  }
  setNotePinHover(null);
  switch (Mouse.mode) {
    case 'select': {
      autoScroll(p);
      const cell = pointToCellPx(p.x, p.y);
      if (!cell) return;
      const a = Mouse.anchor;
      setSelection(a.r, a.c, cell.r, cell.c, { activeR: a.r, activeC: a.c, keepScroll: true });
      break;
    }
    case 'colSelect': {
      autoScroll(p);
      const cell = pointToCellPx(p.x, p.y + 1);
      if (!cell) return;
      selectEntireColRange(Mouse.anchor.c, cell.c, Mouse.extend);
      break;
    }
    case 'rowSelect': {
      autoScroll(p);
      const cell = pointToCellPx(p.x + 1, p.y);
      if (!cell) return;
      selectEntireRowRange(Mouse.anchor.r, cell.r, Mouse.extend);
      break;
    }
    case 'chartRef': {
      const cell = pointToCellPx(p.x, p.y);
      if (!cell) break;
      Mouse.data.cur = cell;
      updateChartRefSelect(true);
      break;
    }
    case 'resizeCol': {
      const sh = activeSheet();
      const w = clamp(Mouse.data.orig + (p.x - Mouse.data.start) / VIEW.zoom, 24, 600);
      sh.cols.set(Mouse.data.index, { size: Math.round(w) });
      showResizeTip('col', Math.round(w), e);
      requestPaint();
      break;
    }
    case 'resizeRow': {
      const sh = activeSheet();
      const h = clamp(Mouse.data.orig + (p.y - Mouse.data.start) / VIEW.zoom, 14, 420);
      sh.rows.set(Mouse.data.index, { size: Math.round(h) });
      showResizeTip('row', Math.round(h), e);
      requestPaint();
      break;
    }
    case 'fill': {
      updateFillDrag(p);
      break;
    }
    case 'move': {
      autoScroll(p);
      const cell = pointToCellPx(p.x, p.y);
      if (!cell) return;
      const dr = cell.r - Mouse.data.grabR, dc = cell.c - Mouse.data.grabC;
      DragState.active = true;
      DragState.to = shiftRange(Mouse.data.from, dr, dc);
      requestPaint();
      break;
    }
    case 'paint': {
      const cell = pointToCellPx(p.x, p.y);
      if (!cell) return;
      Mouse.data.target = normRange(Mouse.data.anchor.r, Mouse.data.anchor.c, cell.r, cell.c);
      requestPaint();
      break;
    }
    case 'refSel': {
      const cell = pointToCellPx(p.x, p.y);
      if (!cell) return;
      Mouse.data.cur = cell;
      updateEditorFromRefSelect();
      break;
    }
    case 'vscrollDrag': {
      sbActivity();
      const shV = activeSheet();
      let m = vThumbMetrics(R.layout);
      const frac = (p.y - Mouse.data.grabOffset - R.layout.gridY - R.layout.frzH) / Math.max(1, m.trackH - R.layout.frzH - m.thumbH);
      if (frac >= 1 && shV.rows.max < MAX_ROWS) { growExtent(shV, shV.rows.max + GRID_STEP, 0); m = vThumbMetrics(R.layout); }
      Scroll.y = clamp(frac * m.maxScroll, 0, m.maxScroll);
      requestPaint();
      break;
    }
    case 'hscrollDrag': {
      sbActivity();
      const shH = activeSheet();
      let m2 = hThumbMetrics(R.layout);
      const fracX = (p.x - Mouse.data.grabOffset - R.layout.gridX - R.layout.frzW) / Math.max(1, m2.trackW - R.layout.frzW - m2.thumbW);
      if (fracX >= 1 && shH.cols.max < MAX_COLS) { growExtent(shH, 0, shH.cols.max + GRID_STEP); m2 = hThumbMetrics(R.layout); }
      Scroll.x = clamp(fracX * m2.maxScroll, 0, m2.maxScroll);
      requestPaint();
      break;
    }
  }
});

window.addEventListener('mouseup', e => {
  const mode = Mouse.mode;
  if (!mode) return;
  const p = gridPos(e);
  switch (mode) {
    case 'select': break;
    case 'colSelect': case 'rowSelect': break;
    case 'resizeCol': {
      const sh = activeSheet();

      const idx = Mouse.data.index, origMeta = Mouse.data.origMeta;
      const after = sh.cols.get(idx).size;
      pushHistory({
        label: 'Column width',
        undo: () => { sh.cols.set(idx, origMeta); requestPaint(); },
        redo: () => { sh.cols.set(idx, { size: after }); requestPaint(); }
      });
      break;
    }
    case 'resizeRow': {
      const sh = activeSheet();
      const idx = Mouse.data.index, origMeta = Mouse.data.origMeta;
      const after = sh.rows.get(idx).size;
      pushHistory({
        label: 'Row height',
        undo: () => { sh.rows.set(idx, origMeta); requestPaint(); },
        redo: () => { sh.rows.set(idx, { size: after }); requestPaint(); }
      });
      break;
    }
    case 'fill': finishFill(); break;
    case 'move': finishMove(); break;
    case 'paint': finishPaint(); break;
    case 'refSel': finishRefSelect(); break;
    case 'chartRef': finishChartRefSelect(); break;
    case 'vscrollDrag': case 'hscrollDrag': break;
  }
  Mouse.mode = null; Mouse.data = null;
  hideResizeTip();
  if (!DragState.keep) { DragState.active = false; DragState.to = null; }
  R.canvas.style.cursor = 'default';
  requestPaint();
});

R.canvas.addEventListener('mouseleave', () => { setNotePinHover(null); });

R.canvas.addEventListener('dblclick', e => {
  const p = gridPos(e);
  const hit = hitTest(p.x, p.y);
  if (hit.zone === 'colhdr' || hit.zone === 'rowhdr') {
    const edge = hitHeaderEdge(p.x, p.y);
    if (edge) { autoFitSize(edge.kind, edge.index); }
    return;
  }
  if (hit.zone !== 'grid') return;
  const m = mergeAt(activeSheet(), hit.r, hit.c);
  beginEdit(hit.r, hit.c, { cursorMode: true });
});

R.canvas.addEventListener('wheel', e => {
  e.preventDefault();
  hideNotePopover();
  if (e.ctrlKey || e.metaKey) {
    const zm = clamp(VIEW.zoom * (e.deltaY < 0 ? 1.1 : 0.9), ZOOM_MIN, ZOOM_MAX);
    setZoom(zm);
    return;
  }
  const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey ? (e.shiftKey ? e.deltaY : e.deltaX) : 0;
  const dy = dx ? 0 : e.deltaY;
  smoothScrollBy(dx * 1.1, dy * 1.1);
}, { passive: false });

R.canvas.addEventListener('contextmenu', e => {
  e.preventDefault();
  e.stopPropagation();
  const p = gridPos(e);
  const hit = hitTest(p.x, p.y);
  closePopups();
  hideGlobalContextMenu();
  handleRightClick(e, hit);
});
}

function handleRightClick(e, hit) {
  if (hit.zone === 'grid') {
    const inside = SEL.ranges.some(rg => hit.r >= rg.r1 && hit.r <= rg.r2 && hit.c >= rg.c1 && hit.c <= rg.c2);
    if (!inside) {
      if (Edit.active) finishEdit();
      setSelection(hit.r, hit.c, hit.r, hit.c);
    }
    showCellContextMenu(e.clientX, e.clientY);
  } else if (hit.zone === 'rowhdr') {
    if (!SEL.ranges.some(rg => isRowSelection(rg) && hit.r >= rg.r1 && hit.r <= rg.r2)) selectEntireRow(hit.r, false);
    showRowContextMenu(e.clientX, e.clientY);
  } else if (hit.zone === 'colhdr') {
    if (!SEL.ranges.some(rg => isColSelection(rg) && hit.c >= rg.c1 && hit.c <= rg.c2)) selectEntireCol(hit.c, false);
    showColContextMenu(e.clientX, e.clientY);
  }
}

function autoScroll(p) {
  const L = R.layout;
  const m = 26, speed = 18;
  if (p.y > L.gridY && p.y < L.h - L.sb && p.x > L.gridX && p.x < L.w - L.sb) {
    let dx = 0, dy = 0;
    if (p.x < L.gridX + L.frzW + m) dx = -speed; else if (p.x > L.w - L.sb - m) dx = speed;
    if (p.y < L.gridY + L.frzH + m) dy = -speed; else if (p.y > L.h - L.sb - m) dy = speed;
    if (dx || dy) { scrollByPx(dx, dy); }
  }
}

function onFillHandle(px, py) {
  if (Edit.active) return false;
  const sh = activeSheet();
  const fr = activeSelRange();
  if (fr.r1 === 0 && fr.c1 === 0 && fr.r2 >= MAX_ROWS - 1) return false;
  const hx = colScreenX(sh, fr.c2) + colScreenW(sh, fr.c2);
  const hy = rowScreenY(sh, fr.r2) + rowScreenH(sh, fr.r2);
  return Math.abs(px - hx) <= 6 && Math.abs(py - hy) <= 6;
}
function nearSelectionBorder(px, py) {
  if (Edit.active || SEL.ranges.length !== 1) return false;
  const sh = activeSheet();
  const rg = activeSelRange();
  if (rg.r1 === 0 && rg.c1 === 0 && rg.r2 >= MAX_ROWS - 1 && rg.c2 >= MAX_COLS - 1) return false;
  const x0 = colScreenX(sh, rg.c1), y0 = rowScreenY(sh, rg.r1);
  const x1 = colScreenX(sh, rg.c2) + colScreenW(sh, rg.c2), y1 = rowScreenY(sh, rg.r2) + rowScreenH(sh, rg.r2);
  const tol = 4;
  const inside = px > x0 + tol && px < x1 - tol && py > y0 + tol && py < y1 - tol;
  if (inside) return false;
  const nearX = (px >= x0 - tol && px <= x1 + tol);
  const nearY = (py >= y0 - tol && py <= y1 + tol);
  return (nearX && nearY);
}
function shiftRange(rg, dr, dc) {
  return normalizeSelRange(rg.r1 + dr, rg.c1 + dc, rg.r2 + dr, rg.c2 + dc);
}
function startSelect(e, r, c) {
  const sh = activeSheet();
  const m = mergeAt(sh, r, c);
  if (m) { r = m.r1; c = m.c1; }
  r = nextVisibleRow(sh, r, 1); c = nextVisibleCol(sh, c, 1);
  SelAnim.pending = true;
  if (e.shiftKey && SEL.ranges.length) {
    const a = SEL.active;
    let er = r, ec = c;
    if (m) { er = m.r1 >= a.r ? m.r2 : m.r1; ec = m.c1 >= a.c ? m.c2 : m.c1; }
    setSelection(a.r, a.c, er, ec, { activeR: a.r, activeC: a.c, keepScroll: true });
    Mouse.mode = 'select'; Mouse.anchor = a;
  } else if (e.ctrlKey || e.metaKey) {
    if (m) addSelectionRange(m.r1, m.c1, m.r2, m.c2, m.r1, m.c1);
    else addSelectionRange(r, c, r, c, r, c);
    Mouse.mode = 'select'; Mouse.anchor = { r, c };
    Mouse.extendCtrl = true;
  } else if (m) {
    setSelection(m.r1, m.c1, m.r2, m.c2, { activeR: m.r1, activeC: m.c1, keepScroll: e.detail > 0 ? true : false });
    Mouse.mode = 'select'; Mouse.anchor = { r, c };
  } else {
    setSelection(r, c, r, c, { keepScroll: e.detail > 0 ? true : false });
    Mouse.mode = 'select'; Mouse.anchor = { r, c };
  }
}
function startHeaderDrag(e, hit, kind) {
  const idx = kind === 'col' ? hit.c : hit.r;
  const extend = e.shiftKey;
  SelAnim.pending = true;
  if (e.ctrlKey || e.metaKey) {
    if (kind === 'col') addSelectionRange(0, idx, MAX_ROWS - 1, idx, 0, idx);
    else addSelectionRange(idx, 0, idx, MAX_COLS - 1, idx, 0);
  } else if (kind === 'col') selectEntireCol(idx, extend);
  else selectEntireRow(idx, extend);
  Mouse.mode = kind === 'col' ? 'colSelect' : 'rowSelect';
  Mouse.anchor = { r: idx, c: idx };
  Mouse.extend = extend;
}
function selectEntireColRange(c1, c2, extend) {
  const n = normRange(c1, 0, c2, 0);
  if (extend && SEL.ranges.length) {
    const rg = SEL.ranges[SEL.activeIdx];
    SEL.ranges[SEL.activeIdx] = normalizeSelRange(rg.r1, Math.min(rg.c1, n.c1, n.c2), rg.r2, Math.max(rg.c2, n.c1, n.c2));
  } else SEL.ranges = [normalizeSelRange(0, n.c1, MAX_ROWS - 1, n.c2)];
  onSelectionChanged();
}
function selectEntireRowRange(r1, r2, extend) {
  const n = normRange(r1, 0, r2, 0);
  if (extend && SEL.ranges.length) {
    const rg = SEL.ranges[SEL.activeIdx];
    SEL.ranges[SEL.activeIdx] = normalizeSelRange(Math.min(rg.r1, n.r1, n.r2), rg.c1, Math.max(rg.r2, n.r1, n.r2), rg.c2);
  } else SEL.ranges = [normalizeSelRange(n.r1, 0, n.r2, MAX_COLS - 1)];
  onSelectionChanged();
}
function startResize(e, edge) {
  const sh = activeSheet();
  const p = gridPos(e);
  if (edge.kind === 'col') {
    const meta = sh.cols.get(edge.index);
    Mouse.mode = 'resizeCol';
    Mouse.data = { index: edge.index, start: p.x, orig: meta.size == null ? DEF.colW : meta.size, origMeta: meta.size == null ? {} : { size: meta.size } };
  } else {
    const meta = sh.rows.get(edge.index);
    Mouse.mode = 'resizeRow';
    Mouse.data = { index: edge.index, start: p.y, orig: meta.size == null ? DEF.rowH : meta.size, origMeta: meta.size == null ? {} : { size: meta.size } };
  }
}
function startScrollbarDrag(e, hit) {
  cancelSmoothScroll();
  sbActivity();
  const p = gridPos(e);
  if (hit.zone === 'vscroll') {
    const m = vThumbMetrics(R.layout);
    if (p.y >= m.thumbY && p.y <= m.thumbY + m.thumbH) { Mouse.mode = 'vscrollDrag'; Mouse.data = { grabOffset: p.y - m.thumbY }; }
    else {
      const page = (p.y < m.thumbY ? -1 : 1) * (R.layout.gridH / VIEW.zoom) * 0.9;
      smoothScrollBy(0, page);
    }
  } else {
    const m = hThumbMetrics(R.layout);
    if (p.x >= m.thumbX && p.x <= m.thumbX + m.thumbW) { Mouse.mode = 'hscrollDrag'; Mouse.data = { grabOffset: p.x - m.thumbX }; }
    else {
      const page = (p.x < m.thumbX ? -1 : 1) * (R.layout.gridW / VIEW.zoom) * 0.9;
      smoothScrollBy(page, 0);
    }
  }
}
function startMove(e, p) {
  const rg = activeSelRange();
  const cell = pointToCellPx(p.x, p.y);
  Mouse.mode = 'move';
  Mouse.data = { from: Object.assign({}, rg), grabR: cell.r, grabC: cell.c };
  DragState.active = false; DragState.to = null;
}
function startPaint(e, hit) {
  if (hit.zone !== 'grid') { cancelPaint(); return; }
  Mouse.mode = 'paint';
  const m = mergeAt(activeSheet(), hit.r, hit.c);
  Mouse.data = { anchor: m ? { r: m.r1, c: m.c1 } : { r: hit.r, c: hit.c }, target: null };
}
function finishPaint() {
  if (!Mouse.data || !Mouse.data.target) { cancelPaint(); return; }
  applyPaint(Mouse.data.target);
  if (!PaintState.sticky) cancelPaint();
  Mouse.data.target = null;
}
function cancelPaint() {
  PaintState.active = false; PaintState.sticky = false; PaintState.style = null; PaintState.ranges = null;
  $('#grid-area').classList.remove('painting');
}
function startFill(e, p) {
  const rg = activeSelRange();
  Mouse.mode = 'fill';
  Mouse.data = { source: Object.assign({}, rg), start: p, target: null, dir: null };
  $('#fill-tip').style.display = 'none';
}

function showResizeTip(kind, size, e) {
  const tip = $('#size-tip');
  if (!tip) return;
  tip.innerHTML = (kind === 'col' ? 'Width: ' : 'Height: ') + '<b>' + size + '</b> px';
  tip.style.display = 'block';
  const area = $('#grid-area').getBoundingClientRect();
  const x = (e.clientX ? e.clientX - area.left : 0) + 14;
  const y = (e.clientY ? e.clientY - area.top : 0) + 16;
  tip.style.left = Math.min(x, area.width - tip.offsetWidth - 8) + 'px';
  tip.style.top = Math.min(y, area.height - 26) + 'px';
}
function hideResizeTip() {
  const tip = $('#size-tip');
  if (tip) tip.style.display = 'none';
}
function updateFillDrag(p) {
  const sh = activeSheet();
  const src = Mouse.data.source;
  const cell = pointToCellPx(p.x, p.y);
  if (!cell) return;
  const dr = cell.r - src.r2, dc = cell.c - src.c2;
  let dir;
  if (Math.abs(dr) >= Math.abs(dc)) dir = dr > 0 ? 'down' : dr < 0 ? 'up' : null;
  else dir = dc > 0 ? 'right' : dc < 0 ? 'left' : null;
  if (!dir && cell.r >= src.r1 && cell.r <= src.r2 && cell.c >= src.c1 && cell.c <= src.c2) { Mouse.data.target = null; $('#fill-tip').style.display = 'none'; requestPaint(); return; }
  let target = null;
  if (dir === 'down') target = normalizeSelRange(src.r2 + 1, src.c1, cell.r, src.c2);
  else if (dir === 'up') target = normalizeSelRange(cell.r, src.c1, src.r1 - 1, src.c2);
  else if (dir === 'right') target = normalizeSelRange(src.r1, src.c2 + 1, src.r2, cell.c);
  else if (dir === 'left') target = normalizeSelRange(src.r1, cell.c, src.r2, src.c1 - 1);
  Mouse.data.dir = dir;
  Mouse.data.target = (target && target.r1 <= target.r2 && target.c1 <= target.c2) ? target : null;

  if (Mouse.data.target) {
    const preview = previewFillValue(src, Mouse.data.target, dir);
    const tip = $('#fill-tip');
    tip.textContent = preview == null ? '' : String(preview);
    tip.style.display = preview == null ? 'none' : 'block';
    const tr = cellScreenRect(sh, cell.r, cell.c);
    tip.style.left = (tr.x + tr.w + 8) + 'px';
    tip.style.top = (tr.y + (tr.h - 18) / 2) + 'px';
  } else $('#fill-tip').style.display = 'none';
  requestPaint();
}
function finishFill() {
  $('#fill-tip').style.display = 'none';
  if (!Mouse.data || !Mouse.data.target || !Mouse.data.dir) { Mouse.data = null; return; }
  performFill(Mouse.data.source, Mouse.data.target, Mouse.data.dir, 'smart');
}

function previewFillValue(src, target, dir) {
  const sh = activeSheet();
  const vertical = dir === 'up' || dir === 'down';
  const srcLine = vertical ? collectLine(sh, src.r1, src.c1, src.r2 - src.r1 + 1, 0) : collectLine(sh, src.r1, src.c1, src.c2 - src.c1 + 1, 1);
  const next = extrapolateNext(srcLine, dir === 'up' || dir === 'left' ? -1 : 1);
  return next;
}
function collectLine(sh, r, c, len, axis) {
  const out = [];
  for (let i = 0; i < len; i++) {
    const rr = axis === 0 ? r + i : r, cc = axis === 1 ? c + i : c;
    const cell = sh.cells.get(key(rr, cc));
    out.push(cell ? (cell.f ? '=' + cell.f : cell.v) : null);
  }
  return out;
}
function extrapolateNext(line, dirSign) {
  const vals = line;
  const nums = vals.filter(v => typeof v === 'number');
  if (vals.length === 1) {
    const v = vals[0];
    if (typeof v === 'number') return dirSign > 0 ? v : v;
    if (typeof v === 'string') {
      const m = /^(.*?)(\d+)(\D*)$/.exec(v);
      if (m && m[2].length < 9) return m[1] + (parseInt(m[2], 10) + dirSign) + m[3];
      return v;
    }
    return v;
  }
  if (nums.length === vals.length && nums.length >= 2) {
    const step = (nums[nums.length - 1] - nums[0]) / (nums.length - 1);
    const last = dirSign > 0 ? nums[nums.length - 1] : nums[0];
    return Math.round((last + step * dirSign) * 1e10) / 1e10;
  }
  if (vals.every(v => typeof v === 'string')) {
    const v = dirSign > 0 ? vals[vals.length - 1] : vals[0];
    const m = /^(.*?)(\d+)(\D*)$/.exec(v);
    if (m) return m[1] + (parseInt(m[2], 10) + dirSign) + m[3];
    return v;
  }
  return dirSign > 0 ? vals[vals.length - 1] : vals[0];
}
function performFill(src, target, dir, mode) {
  const sh = activeSheet();
  const vertical = dir === 'up' || dir === 'down';
  const forward = dir === 'down' || dir === 'right';
  const srcLen = vertical ? src.r2 - src.r1 + 1 : src.c2 - src.c1 + 1;
  const tgtLen = vertical ? target.r2 - target.r1 + 1 : target.c2 - target.c1 + 1;
  const changes = [];
  const before = snapshotRegion(sh, target);
  const srcData = [];
  for (let i = 0; i < srcLen; i++) {
    const rr = vertical ? (forward ? src.r1 + i : src.r2 - i) : src.r1;
    const cc = vertical ? src.c1 : (forward ? src.c1 + i : src.c2 - i);
    const cell = sh.cells.get(key(rr, cc));
    srcData.push(cell ? { v: cell.v, f: cell.f, s: cell.s } : null);
  }
  const lineVals = srcData.map(d => d ? (d.f ? d.f : d.v) : null);
  const allNums = lineVals.every(v => typeof v === 'number') && lineVals.length >= 2;
  const step = allNums ? (lineVals[lineVals.length - 1] - lineVals[0]) / (lineVals.length - 1) : 0;

  for (let i = 0; i < tgtLen; i++) {
    const rr = vertical ? (forward ? target.r1 + i : target.r2 - i) : target.r1;
    const cc = vertical ? target.c1 : (forward ? target.c1 + i : target.c2 - i);
    const srcIdx = forward ? (i % srcLen) : (srcLen - 1 - (i % srcLen));
    const sd = srcData[srcIdx];
    if (mode === 'formats') { changes.push({ r: rr, c: cc, cell: sd ? { v: null, f: null, s: sd.s } : { v: null, f: null, s: null } }); continue; }
    if (!sd) { changes.push({ r: rr, c: cc, cell: null }); continue; }
    let v = sd.v, f = sd.f;
    if (mode === 'smart' && f) {

      const sr = vertical ? (forward ? src.r1 + (srcIdx % srcLen) : src.r2 - (srcIdx % srcLen)) : src.r1;
      const sc = vertical ? src.c1 : (forward ? src.c1 + (srcIdx % srcLen) : src.c2 - (srcIdx % srcLen));
      f = shiftFormulaRefs(sd.f, rr - sr, cc - sc);
      v = sd.v;
    } else if (mode === 'smart' && typeof sd.v === 'number') {
      if (srcLen === 1) { v = sd.v; }
      else if (allNums) {
        const base = forward ? lineVals[lineVals.length - 1] : lineVals[0];
        const n = forward ? i + 1 : tgtLen - i;
        v = Math.round((base + step * n) * 1e10) / 1e10;
      }
    } else if (mode === 'smart' && typeof sd.v === 'string' && srcLen === 1) {
      const m = /^(.*?)(\d+)(\D*)$/.exec(sd.v);
      if (m) {
        const n = parseInt(m[2], 10) + (forward ? i + 1 : -(i + 1));
        v = m[1] + n + m[3];
      }
    } else if (mode === 'series' && typeof sd.v === 'number' && srcLen === 1) {
      v = forward ? sd.v + (i + 1) : sd.v - (i + 1);
    }
    changes.push({ r: rr, c: cc, cell: { v, f: f || null, s: sd.s } });
  }
  applyRegionChanges(sh, target, changes, before, 'Fill');
  FillState.last = { source: src, target, dir };
  showFillOptionsChip(src, target, dir);
}
function snapshotRegion(sh, rg) {
  const out = {};
  for (let r = rg.r1; r <= rg.r2; r++) for (let c = rg.c1; c <= rg.c2; c++) {
    const cell = sh.cells.get(key(r, c));
    if (cell && !isCellEmpty(cell)) out[key(r, c)] = snapOf(cell);
  }
  return out;
}
function clampSelectionToSheet() {
  for (let i = 0; i < SEL.ranges.length; i++) {
    const rg = SEL.ranges[i];
    SEL.ranges[i] = normalizeSelRange(rg.r1, rg.c1, rg.r2, rg.c2);
  }
  SEL.active.r = clamp(SEL.active.r, 0, MAX_ROWS - 1);
  SEL.active.c = clamp(SEL.active.c, 0, MAX_COLS - 1);
}
function applyRegionChanges(sh, rg, changes, before, label) {
  batchHistory(() => {
    for (const ch of changes) {
      const afterCell = ch.cell ? snapOf(Object.assign({}, ch.cell, { s: ch.cell.s })) : null;
      const prev = sh.cells.get(key(ch.r, ch.c));
      const prevSnap = prev ? snapOf(prev) : null;
      if (ch.cell) writeCell(sh, ch.r, ch.c, { v: ch.cell.v, f: ch.cell.f, s: ch.cell.s });
      else writeCell(sh, ch.r, ch.c, { v: null, f: null, s: null });
      pushHistory(histCellChange(sh, ch.r, ch.c, prevSnap, afterCell));
    }
  }, label || 'Edit');
  clampSelectionToSheet();
  requestPaint(); updateStatusBar(); updateFormulaBar(); renderChartsLayer(); Persistence.markDirty();
}
function showFillOptionsChip(src, target, dir) {
  const sh = activeSheet();
  const old = $('#fill-options-chip');
  if (old) old.remove();
  const x = colScreenX(sh, target.c2) + colScreenW(sh, target.c2) + 6;
  const y = rowScreenY(sh, target.r2) + rowScreenH(sh, target.r2) + 4;
  const chip = el('<div id="fill-options-chip" role="menu" aria-label="Auto Fill Options"><button class="foc-btn" data-m="smart" title="Fill Series">▤</button><button class="foc-btn" data-m="copy" title="Copy Cells">⧉</button><button class="foc-btn" data-m="formats" title="Fill Formatting Only">༚</button><button class="foc-btn" data-m="noFormats" title="Fill Without Formatting">༚؎</button><button class="foc-btn foc-x" title="Close">✕</button></div>');
  $('#grid-area').appendChild(chip);
  chip.style.left = clamp(x, 0, R.layout.w - 120) + 'px';
  chip.style.top = clamp(y, 0, R.layout.h - 30) + 'px';
  chip.addEventListener('click', e => {
    const m = e.target.getAttribute && e.target.getAttribute('data-m');
    if (m) {
      performFill(FillState.last.source, FillState.last.target, FillState.last.dir, m);
      chip.remove();
    } else chip.remove();
    e.stopPropagation();
  });
  setTimeout(() => {
    const close = ev => { if (!chip.contains(ev.target)) { chip.remove(); document.removeEventListener('mousedown', close); } };
    document.addEventListener('mousedown', close);
  }, 0);
}

function finishMove() {
  if (!DragState.active || !DragState.to) { DragState.active = false; DragState.to = null; return; }
  const from = DragState.from, to = DragState.to;
  DragState.active = false; DragState.to = null;
  if (from.r1 === to.r1 && from.c1 === to.c1) return;
  performMove(from, to);
}
function performMove(from, to) {
  const sh = activeSheet();
  const before = { src: snapshotRegion(sh, from), dst: snapshotRegion(sh, to) };
  const srcCells = [];
  for (let r = from.r1; r <= from.r2; r++) for (let c = from.c1; c <= from.c2; c++) {
    const cell = sh.cells.get(key(r, c));
    srcCells.push({ r, c, cell: cell ? { v: cell.v, f: cell.f, s: cell.s } : null });
  }
  batchHistory(() => {
    for (const s of srcCells) {
      if (s.cell) writeCell(sh, s.r, s.c, { v: null, f: null, s: null });
    }
    for (const s of srcCells) {
      const tr = to.r1 + (s.r - from.r1), tc = to.c1 + (s.c - from.c1);
      if (!s.cell) continue;
      const f = s.cell.f ? shiftFormulaRefs(s.cell.f, to.r1 - from.r1, to.c1 - from.c1) : null;
      writeCell(sh, tr, tc, { v: s.cell.v, f, s: s.cell.s });
    }
  }, 'Move cells');
  const after = { src: snapshotRegion(sh, from), dst: snapshotRegion(sh, to) };
  pushHistory({
    label: 'Move cells',
    undo() { restoreRegion(sh, from, before.src); restoreRegion(sh, to, before.dst); },
    redo() { restoreRegion(sh, from, after.src); restoreRegion(sh, to, after.dst); }
  });
  setSelection(to.r1, to.c1, to.r2, to.c2);
  renderChartsLayer();
  Persistence.markDirty();
}
function restoreRegion(sh, rg, snap) {
  for (let r = rg.r1; r <= rg.r2; r++) for (let c = rg.c1; c <= rg.c2; c++) {
    const s = snap[key(r, c)];
    if (s) writeCell(sh, r, c, s);
    else writeCell(sh, r, c, { v: null, f: null, s: null });
  }
  rebuildAllDeps();
}

function startFormatPainter(sticky) {
  const sh = activeSheet();
  const rg = activeSelRange();
  const styles = [];
  for (let r = rg.r1; r <= Math.min(rg.r2, rg.r1 + 99); r++) {
    const row = [];
    for (let c = rg.c1; c <= Math.min(rg.c2, rg.c1 + 99); c++) {
      const cell = sh.cells.get(key(r, c));
      row.push(cell && cell.s ? Object.assign({}, cell.s) : null);
    }
    styles.push(row);
  }
  PaintState.active = true; PaintState.sticky = !!sticky;
  PaintState.style = styles; PaintState.ranges = rg;
  $('#grid-area').classList.add('painting');
  toast(sticky ? 'Format Painter is sticky — press Esc to stop' : 'Click cells to paste the formatting', 'info');
}
function applyPaint(target) {
  const sh = activeSheet();
  const styles = PaintState.style;
  const shH = styles.length, shW = styles[0].length;
  batchHistory(() => {
    for (let r = target.r1; r <= target.r2; r++) {
      for (let c = target.c1; c <= target.c2; c++) {
        const s = styles[(r - target.r1) % shH][(c - target.c1) % shW];
        const prev = sh.cells.get(key(r, c));
        const prevSnap = prev ? snapOf(prev) : null;
        writeCell(sh, r, c, { s: s ? normStyle(s) : null });
        const nowC = sh.cells.get(key(r, c));
        pushHistory(histCellChange(sh, r, c, prevSnap, nowC ? snapOf(nowC) : null));
      }
    }
  }, 'Format painter');
}

function beginEdit(r, c, opts = {}) {
  if (ecSheetsViewOnly()) return;
  const sh = activeSheet();
  const mergeTopLeft = mergeAt(sh, r, c);
  if (mergeTopLeft) { r = mergeTopLeft.r1; c = mergeTopLeft.c1; }
  const cell = sh.cells.get(key(r, c));
  const info = displayValue(sh, r, c);
  const rect = cellScreenRect(sh, r, c);
  const ed = UI.editor;
  Edit.active = true; Edit.r = r; Edit.c = c;
  Edit.cursorMode = !!opts.cursorMode;
  Edit.fromFormulaBar = !!opts.fromFormulaBar;
  let initial = opts.initial != null ? opts.initial : (cell ? (cell.f != null ? cell.f : rawValueText(cell)) : '');
  ed.value = initial;

  ed.classList.add('no-anim');
  ed.style.display = 'block';
  positionEditor(rect, initial);
  ed.style.font = cellFontCss(cell && cell.s, VIEW.zoom);
  ed.style.color = (cell && cell.s && cell.s.color) || '#1a1a1a';
  ed.style.background = '#fff';
  ed.style.textAlign = (cell && cell.s && cell.s.halign) || 'left';
  void ed.offsetWidth;
  ed.classList.remove('no-anim');
  ed.classList.remove('ed-pop'); void ed.offsetWidth; ed.classList.add('ed-pop');
  Edit.refMode = false;
  Edit.lastRef = null;

  Edit.dirty = opts.initial != null;

  if (opts.initial != null && initial.startsWith('=')) setRefMode(true);
  if (!Edit.cursorMode) { ed.setSelectionRange(initial.length, initial.length); ed.focus(); }
  else { ed.setSelectionRange(initial.length, initial.length); ed.focus(); }
  updateFormulaBarForEdit(initial);
  requestPaint();
  updateRibbonState();
}
function rawValueText(cell) {
  if (!cell) return '';
  if (cell.f != null) return cell.f;
  if (cell.v == null) return '';
  if (typeof cell.v === 'boolean') return cell.v ? 'TRUE' : 'FALSE';
  if (typeof cell.v === 'number') return generalNum(cell.v);
  return String(cell.v);
}
function cellFontCss(style, zoom) {
  const s = style || {};
  const fs = Math.max(6, (s.fontSize || DEF.fontPt) * (96 / 72) * zoom);
  return (s.italic ? 'italic ' : '') + (s.bold ? '700 ' : '400 ') + fs + 'px "' + (s.fontFamily || DEF.fontFamily) + '", Calibri, sans-serif';
}
function positionEditor(rect, text) {
  const ed = UI.editor;
  const minW = Math.max(rect.w, 60);
  ed.style.left = rect.x + 'px';
  ed.style.top = rect.y + 'px';
  ed.style.minWidth = minW + 'px';
  ed.style.height = rect.h + 'px';
  ed.style.lineHeight = (rect.h - 4) + 'px';

  const meas = UI.measureCtx;
  meas.font = ed.style.font;
  const lines = text.split('\n');
  let w = 0;
  for (const ln of lines) w = Math.max(w, meas.measureText(ln || ' ').width + 14);
  ed.style.width = Math.min(Math.max(w, minW), Math.max(minW, R.layout.w - rect.x - 8)) + 'px';
}
function setRefMode(on) {
  Edit.refMode = on;
  UI.editor.classList.toggle('ref-mode', on);
}

function inStringLiteral(v, upTo) {
  let open = false;
  for (let i = 0; i < upTo; i++) {
    if (v[i] !== '"') continue;
    if (open && v[i + 1] === '"') { i++; continue; }
    open = !open;
  }
  return open;
}
function autoParen(ed, e) {
  if (!e || e.inputType !== 'insertText' || !e.data) return false;
  const v = ed.value;
  if (v.charAt(0) !== '=') return false;
  const s = ed.selectionStart;
  if (s != null && s !== ed.selectionEnd) return false;
  if (inStringLiteral(v, s == null ? v.length : s)) return false;
  if (e.data === '(') {

    const at = s == null ? v.length : s;
    ed.value = v.slice(0, at) + ')' + v.slice(at);
    ed.setSelectionRange(at, at);
    return true;
  }
  if (e.data === ')') {
    const at = s == null ? v.length : s;
    if (v.charAt(at) !== ')') return false;
    ed.value = v.slice(0, at) + v.slice(at + 1);
    ed.setSelectionRange(at, at);
    return true;
  }
  return false;
}
function updateEditorFromRefSelect() {
  const d = Mouse.data;
  const a = d.anchor, cur = d.cur;
  const rg = normRange(a.r, a.c, cur.r, cur.c);
  const sh = activeSheet();

  const txt = (d.baseSheet === sh.id ? '' : (needsQuote(sh.name) ? "'" + sh.name + "'" : sh.name) + '!') + addr(rg.r1, rg.c1) + (rg.r1 === rg.r2 && rg.c1 === rg.c2 ? '' : ':' + addr(rg.r2, rg.c2));
  d.refText = txt;
  d.refStart = d.pre.length;
  const ed = UI.editor;
  ed.value = d.pre + txt + d.post;
  const caret = d.refStart + txt.length;
  ed.setSelectionRange(caret, caret);
  Edit.dirty = true;
  positionEditor(cellScreenRect(sh, Edit.r, Edit.c), ed.value);
  updateFormulaBarForEdit(ed.value);
  requestPaint();
}

function refTokenAt(text, caret) {
  const re = /(?:(?:'[^']*'|[A-Za-z_][A-Za-z0-9_.]*)!)?\$?[A-Za-z]{1,3}\$?\d{1,7}(?::\$?[A-Za-z]{1,3}\$?\d{1,7})?/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const s = m.index, e = s + m[0].length;
    if (caret <= s || caret > e) continue;

    if (m[0].indexOf('!') < 0 && FUNCS[m[0].toUpperCase()]) continue;
    return { start: s, len: m[0].length };
  }
  return null;
}

function selectedRefRange() {
  if (!Edit.active) return null;
  const ed = document.activeElement === UI.formulaInput ? UI.formulaInput : UI.editor;
  if (ed !== UI.editor && ed !== UI.formulaInput) return null;

  if (!ed.value.startsWith('=')) return null;
  const s = ed.selectionStart, t = ed.selectionEnd;
  if (s == null || t == null || s === t) return null;
  const txt = ed.value.slice(s, t).trim();
  if (!txt || txt.indexOf('\n') >= 0) return null;
  if (txt.indexOf('!') >= 0) return null;
  const parts = txt.split(':');
  if (parts.length > 2) return null;
  const a = parseAddr(parts[0]);
  if (!a) return null;
  if (parts.length === 1) return { r1: a.r, c1: a.c, r2: a.r, c2: a.c };
  const b = parseAddr(parts[1]);
  if (!b) return null;
  return normRange(a.r, a.c, b.r, b.c);
}

let refSelRaf = 0;
function refSelStep() {
  refSelRaf = 0;
  if (Edit.active && selectedRefRange() && !SmoothScroll.reduced) {
    requestPaint();
    refSelRaf = requestAnimationFrame(refSelStep);
  }
}
function watchRefSelection() {
  for (const fld of [UI.editor, UI.formulaInput]) {
    for (const ev of ['keyup', 'mouseup', 'click', 'select', 'input']) {
      fld.addEventListener(ev, () => {
        if (!Edit.active) return;
        requestPaint();
        if (!refSelRaf && selectedRefRange() && !SmoothScroll.reduced) refSelRaf = requestAnimationFrame(refSelStep);
      });
    }
  }
}
function startRefSelect(e, r, c) {
  const ed = UI.editor;
  let pos = ed.selectionStart == null ? ed.value.length : ed.selectionStart;
  let end = ed.selectionEnd == null ? pos : ed.selectionEnd;
  Mouse.mode = 'refSel';
  if (pos === end) {
    const tok = refTokenAt(ed.value, pos);
    if (tok) { pos = tok.start; end = tok.start + tok.len; }
  }
  let pre = ed.value.slice(0, pos), post = ed.value.slice(end);

  const tok = currentFnToken(pre, pre.length);
  if (tok && FUNCS[tok.token.toUpperCase()] && post.charAt(0) !== '(') {
    pre += '(';
    const cp = closeParenPos(post);
    if (!cp.already) post = post.slice(0, cp.at) + ')' + post.slice(cp.at);
  }

  Mouse.data = { pre, post, anchor: { r, c }, cur: { r, c }, baseSheet: WB.activeSheetId, refText: '', refStart: pos };
  updateEditorFromRefSelect();
}
function finishRefSelect() {
  if (Mouse.data && Mouse.data.refText) {
    const d = Mouse.data;
    UI.editor.value = d.pre + d.refText + d.post;
    UI.editor.focus();
    const caret = d.refStart + d.refText.length;
    UI.editor.setSelectionRange(caret, caret);

    Edit.lastRef = { start: d.refStart, len: d.refText.length };
    Edit.dirty = true;
  }
}
function cancelEdit() {
  if (!Edit.active) return;
  Edit.active = false;
  Edit.dirty = false;
  UI.editor.style.display = 'none';
  UI.editor.value = '';
  setRefMode(false);
  hideFormulaAC();
  hideArgTip();
  updateFormulaBar();
  requestPaint();
  if (!Edit.fromFormulaBar) UI.formulaInput.blur();
  updateRibbonState();
}

function finishEdit() {
  if (!Edit.active) return;
  if (Edit.dirty) commitEditor(); else cancelEdit();
}

function closeParenPos(post) {
  let depth = 0, opAt = -1;
  for (let i = 0; i < post.length; i++) {
    const ch = post.charAt(i);
    if (ch === '(') { depth++; continue; }
    if (ch === ')') {
      if (depth === 0) return { at: i, already: true };
      depth--; continue;
    }
    if (depth === 0 && opAt < 0 && '+-*/^&<>='.indexOf(ch) >= 0) opAt = i;
  }
  return { at: opAt >= 0 ? opAt : post.length, already: false };
}

function balanceParens(text) {
  if (text.charAt(0) !== '=') return text;
  const drop = [];
  let depth = 0, inStr = false;
  for (let i = 1; i < text.length; i++) {
    const ch = text.charAt(i);
    if (ch === '"') {
      if (inStr && text.charAt(i + 1) === '"') { i++; continue; }
      inStr = !inStr; continue;
    }
    if (inStr) continue;
    if (ch === '(') depth++;
    else if (ch === ')') { if (depth > 0) depth--; else drop.push(i); }
  }
  if (inStr || (!drop.length && depth === 0)) return text;
  let out = '';
  for (let i = 0; i < text.length; i++) if (drop.indexOf(i) < 0) out += text.charAt(i);
  if (depth > 0) out += ')'.repeat(depth);
  return out;
}
function commitEditor(move) {
  if (!Edit.active) return;
  const sh = activeSheet();
  const r = Edit.r, c = Edit.c;
  const text = balanceParens(UI.editor.value);
  const wasDirty = Edit.dirty;
  Edit.active = false;
  Edit.dirty = false;
  UI.editor.style.display = 'none';
  UI.editor.value = '';
  setRefMode(false);
  hideFormulaAC();
  hideArgTip();
  updateRibbonState();
  if (wasDirty) commitCellValue(sh, r, c, text);
  if (move === 'down' || move === true) jumpRelative(1, 0);
  else if (move === 'up') jumpRelative(-1, 0);
  else if (move === 'right') jumpRelative(0, 1);
  else if (move === 'left') jumpRelative(0, -1);
  updateFormulaBar();
  requestPaint();
  if (!Edit.fromFormulaBar) UI.formulaInput.blur();
}
function commitCellValue(sh, r, c, text) {
  flashCell(sh, r, c);
  const prev = sh.cells.get(key(r, c));
  const prevSnap = prev ? snapOf(prev) : null;
  if (text === '' ) {

    writeCell(sh, r, c, { v: null, f: null });
    pushHistory(histCellChange(sh, r, c, prevSnap, sh.cells.get(key(r, c)) ? snapOf(sh.cells.get(key(r, c))) : null));
    afterCellCommit(sh, r, c);
    return;
  }
  const parsed = parseUserInput(text);
  const existing = prev && prev.s ? prev.s : null;
  let sPatch;
  if (parsed.s) sPatch = normStyle(Object.assign({}, existing ? Object.assign({}, existing) : {}, parsed.s));
  else sPatch = existing;
  const snapAfter = { v: parsed.f !== undefined ? null : (parsed.v !== undefined ? parsed.v : null), f: parsed.f !== undefined ? parsed.f : null, s: sPatch };
  writeCell(sh, r, c, { v: snapAfter.v, f: snapAfter.f, s: snapAfter.s });
  pushHistory(histCellChange(sh, r, c, prevSnap, snapAfter));
  afterCellCommit(sh, r, c);
}
function afterCellCommit(sh, r, c) {
  updateStatusBar();
  renderChartsLayer();
  requestPaint();
}
function jumpRelative(dr, dc) {
  const sh = activeSheet();
  let r = SEL.active.r + dr, c = SEL.active.c + dc;
  r = nextVisibleRow(sh, clamp(r, 0, MAX_ROWS - 1), dr || 1);
  c = nextVisibleCol(sh, clamp(c, 0, MAX_COLS - 1), dc || 1);
  setSelection(r, c, r, c);
}

const FxAC = { el: null, open: false, items: [], idx: 0, host: null };
function ensureFormulaAC() {
  if (FxAC.el) return FxAC.el;
  const el = document.createElement('div');
  el.id = 'formula-ac';
  el.setAttribute('role', 'listbox');
  el.setAttribute('aria-label', 'Formula suggestions — Ctrl+click to insert');
  document.getElementById('grid-area').appendChild(el);
  el.addEventListener('mousedown', e => {
    const it = e.target.closest('.fx-ac-item');
    if (!it) return;

    e.preventDefault();
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey) acceptFormulaAC(+it.dataset.i);
  });
  FxAC.el = el;
  return el;
}
function hideFormulaAC() {
  if (FxAC.el) { FxAC.el.classList.remove('open'); FxAC.el.innerHTML = ''; }
  FxAC.open = false; FxAC.items = []; FxAC.idx = 0; FxAC.host = null;
}
function currentFnToken(text, pos) {
  if (!text || !text.startsWith('=')) return null;
  const upto = text.slice(0, pos == null ? text.length : pos);
  const m = /([A-Za-z][A-Za-z0-9.]*)$/.exec(upto);
  if (!m) return null;
  const before = upto.slice(0, upto.length - m[1].length);
  if (before.endsWith("'")) return null;
  if (/[0-9]$/.test(before) && /^[0-9]/.test(m[1]) === false && /(?:^|[^A-Za-z0-9])$/.test(before) === false) return null;
  return { token: m[1], start: upto.length - m[1].length };
}
function updateFormulaAC(host) {
  const ed = host || FxAC.host || UI.editor;
  FxAC.host = ed;
  if (ed === UI.formulaInput) {
    if (document.activeElement !== UI.formulaInput) { hideFormulaAC(); return; }
  } else if (!Edit.active || !ed.value.startsWith('=')) { hideFormulaAC(); return; }
  if (!ed.value.startsWith('=')) { hideFormulaAC(); return; }
  const t = currentFnToken(ed.value, ed.selectionStart);
  if (!t) { hideFormulaAC(); return; }
  const upper = t.token.toUpperCase();
  const nextCh = ed.value.slice(ed.selectionStart, ed.selectionStart + 1);
  const starts = [], contains = [];
  for (const f of FUNC_META) {
    if (f.name === upper && nextCh === '(') { hideFormulaAC(); return; }
    if (f.name.startsWith(upper)) starts.push({ kind: 'fn', name: f.name, args: f.args, desc: f.desc });
    else if (f.name.includes(upper)) contains.push({ kind: 'fn', name: f.name, args: f.args, desc: f.desc });
  }
  for (const k in WB.names) {
    const def = WB.names[k];
    if (!def || !def.name) continue;
    if (def.name.toUpperCase() === upper && nextCh === '(') continue;
    const ref = (def.sheetName ? def.sheetName + '!' : '') + addrAbs(def.r1, def.c1) + (def.r1 === def.r2 && def.c1 === def.c2 ? '' : ':' + addrAbs(def.r2, def.c2));
    if (def.name.toUpperCase().startsWith(upper)) starts.push({ kind: 'name', name: def.name, args: ref, desc: 'Defined name' });
    else if (def.name.toUpperCase().includes(upper)) contains.push({ kind: 'name', name: def.name, args: ref, desc: 'Defined name' });
  }
  const items = starts.concat(contains).slice(0, 9);
  if (!items.length || (items.length === 1 && items[0].name.toUpperCase() === upper && nextCh === '(')) { hideFormulaAC(); return; }
  FxAC.items = items; FxAC.idx = 0; FxAC.open = true;
  renderFormulaAC();
  positionFormulaAC();
}
function renderFormulaAC() {
  const el = ensureFormulaAC();
  el.innerHTML = FxAC.items.map((f, i) => {
    const argsTxt = f.kind === 'fn' ? f.args.split('(').slice(1).join('(').replace(/\)$/, '') : f.args;
    const badge = f.kind === 'name' ? '<span class="fx-ac-badge">Name</span>' : '';
    return '<div class="fx-ac-item' + (i === FxAC.idx ? ' active' : '') + (f.kind === 'name' ? ' is-name' : '') + '" role="option" aria-selected="' + (i === FxAC.idx) + '" data-i="' + i + '" title="Ctrl+click to insert">' +
      '<span class="fx-ac-name">' + badge + escapeHtml(f.name) + '</span>' +
      '<span class="fx-ac-args">' + escapeHtml(argsTxt) + '</span>' +
      '<span class="fx-ac-desc">' + escapeHtml(f.desc) + '</span>' +
    '</div>';
  }).join('');
  el.classList.add('open');
  const act = el.querySelector('.fx-ac-item.active');
  if (act) act.scrollIntoView({ block: 'nearest' });
}
function positionFormulaAC() {
  const el = ensureFormulaAC();
  const ed = FxAC.host || UI.editor;
  const area = document.getElementById('grid-area');
  if (ed === UI.formulaInput) {
    const fr = UI.formulaInput.getBoundingClientRect();
    const ar = area.getBoundingClientRect();
    el.style.left = Math.round(fr.left - ar.left) + 'px';
    el.style.top = '4px';
    return;
  }
  const top = ed.offsetTop + ed.offsetHeight + 1;
  const left = ed.offsetLeft;
  el.style.left = left + 'px';
  const maxH = 218;
  const spaceBelow = area.clientHeight - top - 6;
  let placeTop = false;
  if (spaceBelow < Math.min(maxH, 90) && ed.offsetTop > maxH) placeTop = true;
  if (placeTop) el.style.top = Math.max(2, ed.offsetTop - 6 - Math.min(maxH, 218)) + 'px';
  else el.style.top = top + 'px';
}
function moveFormulaAC(d) {
  if (!FxAC.items.length) return;
  FxAC.idx = (FxAC.idx + d + FxAC.items.length) % FxAC.items.length;
  renderFormulaAC();
}
function acceptFormulaAC(i) {
  const f = FxAC.items[i];
  if (!f) { hideFormulaAC(); return; }
  const ed = FxAC.host || UI.editor;
  const pos = ed.selectionStart;
  const t = currentFnToken(ed.value, pos);
  const ins = f.kind === 'name' ? f.name : f.name + '(';
  if (t) {
    ed.value = ed.value.slice(0, t.start) + ins + ed.value.slice(pos);
    const np = t.start + ins.length;
    ed.setSelectionRange(np, np);
  }
  hideFormulaAC();
  ed.focus();
  if (Edit.active) Edit.dirty = true;
  if (ed === UI.editor) {
    positionEditor(cellScreenRect(activeSheet(), Edit.r, Edit.c), ed.value);
    updateFormulaBarForEdit(ed.value);
  } else {
    UI.editor.value = ed.value;
    if (Edit.active) Edit.dirty = true;
  }
}

const FXAT = { el: null, open: false, host: null };
function ensureArgTip() {
  if (FXAT.el) return FXAT.el;
  const elx = document.createElement('div');
  elx.id = 'fx-argtip';
  elx.setAttribute('role', 'tooltip');
  elx.setAttribute('aria-label', 'Function argument hint');
  document.getElementById('grid-area').appendChild(elx);
  FXAT.el = elx;
  return elx;
}
function hideArgTip() {
  if (FXAT.el) FXAT.el.classList.remove('open');
  FXAT.open = false;
}
function currentFnContext(text, pos) {
  if (!text || !text.startsWith('=')) return null;
  let depth = 0;
  for (let i = pos - 1; i >= 0; i--) {
    const ch = text[i];
    if (ch === ')') depth++;
    else if (ch === '(') {
      if (depth === 0) {
        let j = i - 1, name = '';
        while (j >= 0 && /[A-Za-z0-9.]/.test(text[j])) { name = text[j] + name; j--; }
        if (!/^[A-Za-z]/.test(name)) return null;
        const upper = name.toUpperCase();
        if (!FUNCS[upper]) return null;

        let d2 = 0, args = 0, inQ = false;
        for (let k = i + 1; k < pos; k++) {
          const c2 = text[k];
          if (c2 === '"') inQ = !inQ;
          else if (!inQ) {
            if (c2 === '(' || c2 === '{') d2++;
            else if (c2 === ')' || c2 === '}') { if (d2 === 0) break; d2--; }
            else if (c2 === ',' && d2 === 0) args++;
          }
        }
        return { name: upper, argIndex: args };
      }
      depth--;
    }
  }
  return null;
}
function updateFormulaArgTip(host) {
  const ed = host || FXAT.host || FxAC.host || UI.editor;
  FXAT.host = ed;
  if (FxAC.open) { hideArgTip(); return; }
  const ctx = currentFnContext(ed.value, ed.selectionStart);
  if (!ctx) { hideArgTip(); return; }
  const meta = FUNC_META.find(f => f.name === ctx.name);
  if (!meta) { hideArgTip(); return; }
  const elx = ensureArgTip();
  const inner = meta.args.slice(meta.args.indexOf('(') + 1, meta.args.lastIndexOf(')'));
  const parts = inner.split(',');
  const sig = escapeHtml(ctx.name) + '(' + parts.map((p, i) => (i === ctx.argIndex ? '<b class="fxa-on">' + escapeHtml(p.trim()) + '</b>' : escapeHtml(p.trim()))).join(', ') + ')';
  elx.innerHTML = '<code class="fxa-sig">' + sig + '</code><span class="fxa-desc">' + escapeHtml(meta.desc) + '</span>';
  elx.classList.add('open');
  FXAT.open = true;

  const area = document.getElementById('grid-area');
  if (ed === UI.formulaInput) {
    const fr = UI.formulaInput.getBoundingClientRect();
    const ar = area.getBoundingClientRect();
    elx.style.left = Math.round(fr.left - ar.left) + 'px';
    elx.style.top = '4px';
  } else {
    elx.style.left = ed.offsetLeft + 'px';
    const top = ed.offsetTop + ed.offsetHeight + 1;
    const tipH = elx.offsetHeight || 46;
    if (top + tipH > area.clientHeight - 4 && ed.offsetTop > tipH + 8) elx.style.top = Math.max(2, ed.offsetTop - tipH - 5) + 'px';
    else elx.style.top = top + 'px';
  }
}

function setupEditorEvents() {
  const ed = UI.editor;
  ed.addEventListener('keydown', e => {

    if (FxAC.open) {
      if (e.key === 'ArrowDown') { e.preventDefault(); moveFormulaAC(1); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); moveFormulaAC(-1); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { hideFormulaAC();  }
      if (e.key === 'Escape') { e.preventDefault(); hideFormulaAC(); return; }
    }
    if (Edit.refMode) {
      if (e.key === 'F4') {
        e.preventDefault();
        cycleRefAbs();
        return;
      }
      if (e.key === 'Escape') { e.preventDefault(); cancelEdit(); return; }
      if (e.key === 'Enter') { e.preventDefault(); commitEditor('down'); return; }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.altKey) {
        const s = ed.selectionStart;
        ed.value = ed.value.slice(0, s) + '\n' + ed.value.slice(ed.selectionEnd);
        ed.setSelectionRange(s + 1, s + 1);
        Edit.dirty = true;
        return;
      }
      commitEditor(e.shiftKey ? 'up' : 'down');
    } else if (e.key === 'Tab') {
      e.preventDefault();
      commitEditor(e.shiftKey ? 'left' : 'right');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelEdit();
    } else if (e.key === 'F2') {
      e.preventDefault();
      Edit.cursorMode = true;
    } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !Edit.cursorMode) {
      e.preventDefault();
      commitEditor(e.key === 'ArrowUp' ? 'up' : e.key === 'ArrowDown' ? 'down' : e.key === 'ArrowLeft' ? 'left' : 'right');
    }

    setTimeout(() => {
      if (!Edit.active) return;
      positionEditor(cellScreenRect(activeSheet(), Edit.r, Edit.c), ed.value);
      updateFormulaBarForEdit(ed.value);

      if (Edit.refMode && !ed.value.startsWith('=')) setRefMode(false);
      updateFormulaAC();
      updateFormulaArgTip();
    }, 0);
  });
  ed.addEventListener('input', e => {
    autoParen(ed, e);
    Edit.dirty = true;
    positionEditor(cellScreenRect(activeSheet(), Edit.r, Edit.c), ed.value);
    updateFormulaBarForEdit(ed.value);

    if (ed.value.startsWith('=')) setRefMode(true); else if (Edit.refMode) setRefMode(false);
    updateFormulaAC();
    updateFormulaArgTip();
  });
  ed.addEventListener('blur', () => {

    setTimeout(() => {
      if (!Edit.active || Edit.refMode) return;
      const a = document.activeElement;
      if (a === ed || a === UI.formulaInput) return;

      if (a && a.closest && a.closest('#formula-row')) return;
      finishEdit();
    }, 0);
  });
}
function cycleRefAbs() {
  const ed = UI.editor;
  const v = ed.value;
  let token = null, tokenStart = -1;

  const lr = Edit.lastRef;
  if (lr) {
    const cand = v.slice(lr.start, lr.start + lr.len);
    if (/^\$?[A-Za-z]{1,3}\$?\d{1,7}(?::\$?[A-Za-z]{1,3}\$?\d{1,7})?$/.test(cand)) { token = cand; tokenStart = lr.start; }
  }
  if (token == null) {
    const m = /(\$?[A-Za-z]{1,3}\$?\d{1,7}(?::\$?[A-Za-z]{1,3}\$?\d{1,7})?)$/.exec(v);
    if (!m) return;
    token = m[1]; tokenStart = v.length - token.length;
  }
  const parts = token.split(':');
  const cyc = p => {
    const mm = /^(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})$/.exec(p);
    if (!mm) return p;

    const states = [mm[2] + mm[4], '$' + mm[2] + '$' + mm[4], '$' + mm[2] + mm[4], mm[2] + '$' + mm[4]];
    const i = states.indexOf(p);
    return states[(i + 1) % 4];
  };
  const nextToken = parts.map(cyc).join(':');
  ed.value = v.slice(0, tokenStart) + nextToken + v.slice(tokenStart + token.length);
  const caret = tokenStart + nextToken.length;
  ed.setSelectionRange(caret, caret);
  Edit.dirty = true;
  Edit.lastRef = { start: tokenStart, len: nextToken.length };
}

function edgeOf(r, c, dr, dc) {
  const sh = activeSheet();
  const has = (rr, cc) => { const cell = sh.cells.get(key(rr, cc)); return cell && (cell.v != null || cell.f); };
  let rr = r, cc = c;
  if (has(rr, cc)) {
    while (true) {
      const nr = rr + dr, nc = cc + dc;
      if (nr < 0 || nc < 0 || nr >= MAX_ROWS || nc >= MAX_COLS) break;
      if (!has(nr, nc)) break;
      rr = nr; cc = nc;
    }
  } else {
    while (true) {
      const nr = rr + dr, nc = cc + dc;
      if (nr < 0 || nc < 0 || nr >= MAX_ROWS || nc >= MAX_COLS) break;
      if (has(nr, nc)) { rr = nr; cc = nc; break; }
      rr = nr; cc = nc;
    }
  }
  return { r: rr, c: cc };
}

document.addEventListener('keydown', e => {
  if (!WB) return;
  if (fileModalOpen()) {
    if (e.key === 'Escape') { closeFileModal(); e.preventDefault(); }
    return;
  }
  const tag = (document.activeElement && document.activeElement.tagName) || '';
  const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement && document.activeElement.isContentEditable;
  if (document.querySelector('.modal-overlay')) return;
  const _fb = $('#findBar');
  if (_fb && _fb.style.display !== 'none' && inInput && document.activeElement.closest('#findBar')) {
    if (e.key === 'Escape') { toggleFindPanel(false); e.preventDefault(); }
    return;
  }
  if (Edit.active && document.activeElement === UI.editor) return;
  if (FxAC.open && document.activeElement === UI.formulaInput) {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveFormulaAC(1); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); moveFormulaAC(-1); return; }

    if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') hideFormulaAC();
    if (e.key === 'Escape') { e.preventDefault(); hideFormulaAC(); return; }
  }
  if (inInput && document.activeElement.id === 'name-box') {
    if (e.key === 'Enter') { commitNameBox(); e.preventDefault(); }
    else if (e.key === 'Escape') { $('#name-box').value = addrLabel(); $('#name-box').classList.remove('error'); $('#name-box').blur(); e.preventDefault(); }
    return;
  }
  if (inInput && document.activeElement.id === 'formula-input') {
    if (e.key === 'Enter' && !e.shiftKey) { commitFormulaBar(e.shiftKey ? 'up' : 'down'); e.preventDefault(); }
    else if (e.key === 'Escape') { cancelFormulaBar(); e.preventDefault(); }
    return;
  }
  if (inInput) {
    if (e.key === 'Escape') document.activeElement.blur();
    return;
  }
  if (e.key === 'Escape' && ChartPane.open) { closeChartPane(); e.preventDefault(); return; }
  if (e.key === 'Escape' && notePopOpen()) { hideNotePopover(); e.preventDefault(); return; }
  if (popupOpen()) {
    if (e.key === 'Escape') { closePopups(); e.preventDefault(); }
    return;
  }
  const mod = e.ctrlKey || e.metaKey;
  const sh = activeSheet();
  const k = e.key;

  if (mod) {
    switch (k.toLowerCase()) {
      case 'z': e.preventDefault(); if (e.shiftKey) redo(); else undo(); return;
      case 'y': e.preventDefault(); redo(); return;
      case 'x': e.preventDefault(); doCopy(true); return;
      case 'c': e.preventDefault(); doCopy(false); return;
      case 'v': armPaste(); return;
      case 'b': e.preventDefault(); toggleStyle('bold'); return;
      case 'i': e.preventDefault(); toggleStyle('italic'); return;
      case 'u': e.preventDefault(); toggleStyleUnderline(); return;
      case 'a': e.preventDefault(); selectAll(); return;
      case 'f': e.preventDefault(); toggleFindPanel(true, 'find'); return;
      case 'h': e.preventDefault(); toggleFindPanel(true, 'replace'); return;
      case 'g': e.preventDefault(); toggleFindPanel(true, 'goto'); return;
      case 's': e.preventDefault(); Persistence.flush(); toast('Autosaved to this browser', 'success', 1300); return;
      case 'p': e.preventDefault(); printWorksheet(); return;
      case 'o': e.preventDefault(); openDocumentsDialog(); return;
      case 'n': e.preventDefault(); fileNew(); return;
      case '`': e.preventDefault(); VIEW.showFormulas = !VIEW.showFormulas; requestPaint(); return;
      case 'k': e.preventDefault(); openCommandPalette(); return;
      case ';': {
        e.preventDefault();
        const now = new Date();
        const txt = e.shiftKey
          ? now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })
          : now.toLocaleDateString([], { year: 'numeric', month: 'numeric', day: 'numeric' });
        beginEdit(SEL.active.r, SEL.active.c, { initial: txt, cursorMode: false });
        return;
      }
      case 'home': e.preventDefault(); setSelection(0, 0, 0, 0); return;
      case 'end': { const ur = usedRange(sh); e.preventDefault(); setSelection(ur.r2, ur.c2, ur.r2, ur.c2); return; }
      case 'pageup': e.preventDefault(); switchSheetDelta(-1); return;
      case 'pagedown': e.preventDefault(); switchSheetDelta(1); return;
    }
    if (e.key === 'ArrowUp') { e.preventDefault(); const t = edgeOf(SEL.active.r, SEL.active.c, -1, 0); jumpTo(0, SEL.active.c, e.shiftKey); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); jumpTo(lastUsedRowBelow(), SEL.active.c, e.shiftKey); return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); jumpTo(SEL.active.r, 0, e.shiftKey); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); jumpTo(SEL.active.r, lastUsedColRight(), e.shiftKey); return; }
    return;
  }
  switch (k) {
    case 'ArrowUp': e.preventDefault(); moveActive(-1, 0, e.shiftKey); return;
    case 'ArrowDown': e.preventDefault(); moveActive(1, 0, e.shiftKey); return;
    case 'ArrowLeft': e.preventDefault(); moveActive(0, -1, e.shiftKey); return;
    case 'ArrowRight': e.preventDefault(); moveActive(0, 1, e.shiftKey); return;
    case 'PageUp': e.preventDefault(); pageMove(-1, e.shiftKey); return;
    case 'PageDown': e.preventDefault(); pageMove(1, e.shiftKey); return;
    case 'Home': e.preventDefault(); if (e.ctrlKey) setSelection(0, 0, 0, 0); else jumpTo(SEL.active.r, 0, e.shiftKey); return;
    case 'End': e.preventDefault(); { const ur = usedRange(sh); jumpTo(e.ctrlKey ? ur.r2 : SEL.active.r, e.ctrlKey ? ur.c2 : ur.c2, e.shiftKey); } return;
    case 'Enter': e.preventDefault(); if (e.shiftKey) moveActive(-1, 0, false); else moveActive(1, 0, false); return;
    case 'Tab': e.preventDefault(); moveActive(0, e.shiftKey ? -1 : 1, false); return;
    case 'F2': e.preventDefault(); if (e.shiftKey) openCommentDialog(SEL.active.r, SEL.active.c); else beginEdit(SEL.active.r, SEL.active.c, { cursorMode: true }); return;
    case 'F4': e.preventDefault(); repeatLastCmd(); return;
    case 'F9': e.preventDefault(); recalcWorkbook(true); return;
    case 'Delete': case 'Backspace': {
      e.preventDefault();
      const sh = activeSheet();
      const before = snapshotSheet(sh);
      let changed = false;
      forEachSelectedCell((r, c) => {
        const m = mergeAt(sh, r, c);
        if (m && !(m.r1 === r && m.c1 === c)) return;
        const prev = sh.cells.get(key(r, c));
        if (!prev || (prev.v == null && prev.f == null)) return;
        writeCell(sh, r, c, { v: null, f: null });
        changed = true;
      });
      if (changed) {
        const after = snapshotSheet(sh);
        pushHistory({ label: 'Clear contents', undo: () => restoreSheet(sh, before), redo: () => restoreSheet(sh, after) });
        updateStatusBar(); updateFormulaBar(); renderChartsLayer(); requestPaint(); Persistence.markDirty();
      }
      return;
    }
    case 'Escape':

      if (Clip.marquee) { Clip.marquee = null; requestPaint(); }
      else if (PaintState.active) cancelPaint();
      else if (SEL.ranges.length > 1) { SEL.ranges = [activeSelRange()]; SEL.activeIdx = 0; onSelectionChanged(); }
      return;
    case ' ':
      e.preventDefault();
      if (e.shiftKey) selectEntireRow(SEL.active.r, true);
      else selectEntireRow(SEL.active.r, false);
      return;
  }
  if (k.length === 1 && !e.altKey) {

    e.preventDefault();
    beginEdit(SEL.active.r, SEL.active.c, { initial: k, cursorMode: false });
  }
});
function pageMove(dir, extend) {
  const L = R.layout;
  const rows = Math.max(1, Math.floor((L.gridH / VIEW.zoom) / DEF.rowH) - 2);
  moveActive(dir * rows, 0, extend);
}
function lastUsedRowBelow() {
  const sh = activeSheet();
  const ur = usedRange(sh);
  return Math.max(SEL.active.r, ur.r2);
}
function lastUsedColRight() {
  const sh = activeSheet();
  const ur = usedRange(sh);
  return Math.max(SEL.active.c, ur.c2);
}
let lastCmd = null;
function repeatLastCmd() { if (lastCmd) lastCmd(); }

function toggleStyle(prop) {
  const sh = activeSheet();
  const rg = activeSelRange();
  let anyOn = false, total = 0, on = 0;
  forEachSelectedCell((r, c) => {
    total++;
    const cell = sh.cells.get(key(r, c));
    if (cell && cell.s && cell.s[prop]) on++;
  });
  anyOn = on > 0;
  applyStyleToSelection({ [prop]: !anyOn });
}
function toggleStyleUnderline() {
  const sh = activeSheet();
  let on = 0, total = 0;
  forEachSelectedCell((r, c) => {
    total++;
    const cell = sh.cells.get(key(r, c));
    if (cell && cell.s && cell.s.underline) on++;
  });
  applyStyleToSelection({ underline: on > 0 ? 0 : 1 });
}
function applyStyleToSelection(patch, opts = {}) {
  const sh = activeSheet();
  const changes = [];
  forEachSelectedCell((r, c) => {
    const prev = sh.cells.get(key(r, c));
    const baseStyle = prev && prev.s ? Object.assign({}, prev.s) : {};
    const merged = Object.assign(baseStyle, patch);
    if (patch.numberFormat === null) merged.numberFormat = null;
    const newStyle = normStyle(merged);
    const prevSnap = prev ? snapOf(prev) : null;
    writeCell(sh, r, c, { s: newStyle });
    const nowC = sh.cells.get(key(r, c));
    changes.push({ sh, r, c, before: prevSnap, after: nowC ? snapOf(nowC) : null });
  });
  if (changes.length) {
    pushHistory({
      label: opts.label || 'Formatting',
      undo() { for (const ch of changes) writeCell(ch.sh, ch.r, ch.c, ch.before || { v: null, f: null, s: null }); },
      redo() { for (const ch of changes) writeCell(ch.sh, ch.r, ch.c, ch.after || { v: null, f: null, s: null }); }
    });
  }
  updateRibbonState();
  renderChartsLayer();
  requestPaint();
  Persistence.markDirty();
}

function noteThreadsFromValue(value) {
  if (!value) return [];
  const threads = Array.isArray(value) ? value : [value];
  for (const thread of threads) if (thread && !thread.id) thread.id = uid();
  return threads.filter(Boolean);
}
function noteThreadsAt(sh, r, c) { return noteThreadsFromValue(sh.notes && sh.notes.get(key(r, c))); }
function noteAt(sh, r, c, threadId) {
  const threads = noteThreadsAt(sh, r, c);
  return threadId == null ? threads[threads.length - 1] : threads.find(thread => thread.id === threadId);
}
function noteReplies(n) { return n && Array.isArray(n.replies) ? n.replies : []; }

function noteSnap(sh, r, c) { return deepClone(noteThreadsAt(sh, r, c)); }
function applyNoteSnap(sh, r, c, snap) {
  if (!sh.notes) sh.notes = new Map();
  const k = key(r, c);
  const threads = deepClone(noteThreadsFromValue(snap));
  if (!threads.length) sh.notes.delete(k);
  else sh.notes.set(k, threads);
  Persistence.markDirty();
  requestPaint();
}
function noteHistoryEntry(sh, r, c, before, after, label) {
  const same = JSON.stringify(before) === JSON.stringify(after);
  if (same) return null;
  return {
    label,
    undo() { applyNoteSnap(sh, r, c, before); },
    redo() { applyNoteSnap(sh, r, c, after); }
  };
}
function setNote(sh, r, c, text, author) {
  const before = noteSnap(sh, r, c);
  const threads = deepClone(noteThreadsAt(sh, r, c));
  const existing = threads[threads.length - 1];
  const t = String(text || '').trim();
  if (!t) {
    if (existing) {
      const after = threads.slice(0, -1);
      const entry = noteHistoryEntry(sh, r, c, before, after, 'Delete comment');
      if (entry) pushHistory(entry);
      applyNoteSnap(sh, r, c, after);
    }
    return;
  }
  if (existing) {
    existing.text = t;
    existing.author = author || existing.author || '';
    existing.ts = existing.ts || Date.now();
  } else {
    threads.push({ id: uid(), text: t, author: author || 'You', ts: Date.now(), replies: [], resolved: false });
  }
  const entry = noteHistoryEntry(sh, r, c, before, threads, 'Edit note');
  if (entry) pushHistory(entry);
  applyNoteSnap(sh, r, c, threads);
}
function addNoteThread(sh, r, c, text, author) {
  const t = String(text || '').trim();
  if (!t) return false;
  const before = noteSnap(sh, r, c);
  const threads = deepClone(noteThreadsAt(sh, r, c));
  threads.push({ id: uid(), text: t, author: author || 'You', ts: Date.now(), replies: [], resolved: false });
  const entry = noteHistoryEntry(sh, r, c, before, threads, 'Add comment');
  if (entry) pushHistory(entry);
  applyNoteSnap(sh, r, c, threads);
  return true;
}
function addNoteReply(sh, r, c, threadId, text) {
  if (text === undefined) { text = threadId; threadId = null; }
  const n = noteAt(sh, r, c, threadId);
  if (!n || !String(text || '').trim()) return false;
  const before = noteSnap(sh, r, c);
  const threads = deepClone(noteThreadsAt(sh, r, c));
  const target = threads.find(thread => thread.id === n.id);
  if (!target) return false;
  if (!Array.isArray(target.replies)) target.replies = [];
  target.replies.push({ a: 'Me', t: String(text).trim(), ts: Date.now() });
  const entry = noteHistoryEntry(sh, r, c, before, threads, 'Reply to comment');
  if (entry) pushHistory(entry);
  applyNoteSnap(sh, r, c, threads);
  return true;
}

let notePopCloserBound = false;
let notePopOpenEvent = null;
const NotePop = { cell: null };
function notePopOpen() { const pop = document.getElementById('note-pop'); return !!pop && !pop.hidden; }
function notePopCloser(e) {
  const pop = document.getElementById('note-pop');
  if (!pop || pop.hidden) return;
  if (notePopOpenEvent) {
    if (e === notePopOpenEvent) return;
    notePopOpenEvent = null;
  }
  if (e && e.target && pop.contains(e.target)) return;
  hideNotePopover();
}
function notePopoverEl() {
  let pop = document.getElementById('note-pop');
  if (!pop) {
    pop = el('<div id="note-pop" class="note-pop note-thread" role="dialog" aria-label="Comment thread" hidden></div>');
    $('#grid-area').appendChild(pop);

    if (!notePopCloserBound) {
      notePopCloserBound = true;
      document.addEventListener('mousedown', notePopCloser);
    }
  }
  return pop;
}
function fmtNoteTs(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const isToday = d.toDateString() === new Date().toDateString();
  return (isToday ? '' : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' · ') + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
function highlightFindText(text, q) {

  const escd = escapeHtml(text);
  if (!q) return escd;
  let qRe;
  try { qRe = new RegExp('(' + String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', Find.matchCase ? 'g' : 'gi'); } catch (e) { return escd; }
  return escd.replace(qRe, '<mark class="nt-hl">$1</mark>');
}

function noteThreadHtml(threads, hl) {
  const hi = t => hl ? highlightFindText(t, hl) : escapeHtml(t);
  return threads.map((n, index) => {
    const replies = noteReplies(n);
    let html = '<section class="nt-item' + (n.resolved ? ' is-resolved' : '') + '" data-thread-id="' + escapeHtml(n.id) + '">' +
      '<div class="nt-head"><div class="nt-avatar">' + escapeHtml(avatarLetter(n.author || 'You')) + '</div>' +
      '<span class="nt-author">' + escapeHtml(n.author || 'You') + '</span>' +
      '<span class="nt-ts">' + escapeHtml(fmtNoteTs(n.ts)) + '</span>' +
      (index === 0 ? '<button class="nt-close" type="button" aria-label="Close">&times;</button>' : '<span class="nt-head-spacer" aria-hidden="true"></span>') + '</div>' +
      '<div class="nt-body">' + hi(n.text) + '</div>';
    if (replies.length) {
      html += '<div class="nt-replies">';
      for (const rp of replies) {
        html += '<div class="nt-reply"><span class="nt-author">' + escapeHtml(rp.a || 'Me') + '</span> ' + hi(rp.t) +
          '<span class="nt-ts">' + escapeHtml(fmtNoteTs(rp.ts)) + '</span></div>';
      }
      html += '</div>';
    }
    html += '<div class="nt-actions"><button class="nt-btn nt-reply-btn" type="button">Reply</button>' +
      '<button class="nt-btn nt-resolve-btn" type="button">' + (n.resolved ? 'Unresolve' : 'Resolve') + '</button>' +
      '<button class="nt-btn nt-delete-btn" type="button">Delete</button></div></section>';
    return html;
  }).join('');
}
function avatarLetter(name) { return (String(name || 'You').trim().charAt(0) || 'Y').toUpperCase(); }

function setNoteResolved(sh, r, c, threadId, v) {
  const n = noteAt(sh, r, c, threadId);
  if (!n || !!n.resolved === !!v) return;
  const before = noteSnap(sh, r, c);
  const threads = deepClone(noteThreadsAt(sh, r, c));
  const target = threads.find(thread => thread.id === n.id);
  if (!target) return;
  target.resolved = !!v;
  const entry = noteHistoryEntry(sh, r, c, before, threads, v ? 'Resolve comment' : 'Unresolve comment');
  if (entry) pushHistory(entry);
  applyNoteSnap(sh, r, c, threads);
}
function deleteNote(sh, r, c, threadId) {
  const before = noteSnap(sh, r, c);
  if (!before.length) return;
  const threads = threadId == null ? [] : before.filter(thread => thread.id !== threadId);
  if (threads.length === before.length) return;
  const entry = noteHistoryEntry(sh, r, c, before, threads, 'Delete comment');
  if (entry) pushHistory(entry);
  applyNoteSnap(sh, r, c, threads);
  if (!threads.length) hideNotePopover();
}
function showNoteThreadPopover(sh, r, c, anchorRect, focusReply) {
  const threads = noteThreadsAt(sh, r, c);
  if (!threads.length) { hideNotePopover(); return; }
  const pop = notePopoverEl();
  NotePop.cell = sh.id + ':' + r + ':' + c;
  const hl = (Find.hlCell === key(r, c) && Find.text) ? Find.text : null;
  pop.innerHTML = noteThreadHtml(threads, hl);
  pop.classList.toggle('is-resolved', threads.every(thread => !!thread.resolved));
  pop.hidden = false;
  pop.querySelector('.nt-close').addEventListener('click', hideNotePopover);
  for (const item of pop.querySelectorAll('.nt-item')) {
    const threadId = item.dataset.threadId;
    item.querySelector('.nt-reply-btn').addEventListener('click', () => openNoteReplyDialog(sh, r, c, threadId, anchorRect));
    item.querySelector('.nt-resolve-btn').addEventListener('click', () => {
      const thread = noteAt(sh, r, c, threadId);
      if (!thread) return;
      setNoteResolved(sh, r, c, threadId, !thread.resolved);
      showNoteThreadPopover(sh, r, c, anchorRect, false);
    });
    item.querySelector('.nt-delete-btn').addEventListener('click', () => {
      deleteNote(sh, r, c, threadId);
      if (noteThreadsAt(sh, r, c).length) showNoteThreadPopover(sh, r, c, anchorRect, false);
      toast('Comment deleted', 'success', 1200);
    });
  }
  const ga = $('#grid-area').getBoundingClientRect();
  const viewport = window.visualViewport;
  const viewLeft = viewport ? viewport.offsetLeft : 0;
  const viewTop = viewport ? viewport.offsetTop : 0;
  const viewRight = viewLeft + (viewport ? viewport.width : document.documentElement.clientWidth);
  const viewBottom = viewTop + (viewport ? viewport.height : document.documentElement.clientHeight);
  const left = Math.max(8, viewLeft - ga.left + 8);
  const right = Math.min(ga.width - 8, viewRight - ga.left - 8);
  const top = Math.max(8, viewTop - ga.top + 8);
  const bottom = Math.min(ga.height - 8, viewBottom - ga.top - 8);
  pop.style.left = '0px'; pop.style.top = '0px';
  pop.style.width = Math.max(1, Math.min(250, right - left)) + 'px';
  pop.style.maxHeight = Math.max(1, Math.min(340, bottom - top)) + 'px';
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  let x = anchorRect.x + anchorRect.w + 6;
  if (x + pw > right) x = anchorRect.x - pw - 6;
  x = Math.max(left, Math.min(x, right - pw));
  let y = anchorRect.y;
  if (y + ph > bottom) y = anchorRect.y - ph - 6;
  y = Math.max(top, Math.min(y, bottom - ph));
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
  if (focusReply) setTimeout(() => openNoteReplyDialog(sh, r, c, threads[threads.length - 1].id, anchorRect), 0);
}
function hideNotePopover() { const pop = document.getElementById('note-pop'); if (pop) pop.hidden = true; NotePop.cell = null; notePopOpenEvent = null; }

function toggleNotePopover(r, c, e) {
  const sh = activeSheet();
  if (!noteAt(sh, r, c)) return;
  if (notePopOpen() && NotePop.cell === sh.id + ':' + r + ':' + c) { hideNotePopover(); return; }
  setSelection(r, c, r, c, { keepScroll: true });
  notePopOpenEvent = e || null;
  showNoteThreadPopover(sh, r, c, cellScreenRect(sh, r, c), false);
}
function openNoteReplyDialog(sh, r, c, threadId, anchorRect) {
  if (!noteAt(sh, r, c, threadId)) {
    hideNotePopover();
    toast('This comment was deleted. Add a new comment to continue.', 'warn');
    return;
  }
  const body = el('<div class="cmt-body"><div class="field"><textarea class="cmt-text" rows="3" placeholder="Write a reply..." aria-label="Reply text"></textarea></div></div>');
  const ta = body.querySelector('.cmt-text');
  const dlg = openModal({
    title: 'Reply', icon: 'comment', width: 380, noCloseX: true, centerFoot: true, content: body,
    buttons: [
      { label: 'Cancel', onClick: () => true },
      { label: 'Reply', primary: true, onClick: () => {
          const text = ta.value.trim();
          if (!text) { toast('Write a reply first', 'error'); return false; }
          if (!noteAt(sh, r, c, threadId)) {
            hideNotePopover();
            toast('This comment was deleted. Add a new comment to continue.', 'warn');
            return true;
          }
          if (!addNoteReply(sh, r, c, threadId, text)) { toast('Could not add reply to this comment', 'error'); return false; }
          showNoteThreadPopover(sh, r, c, anchorRect, false);
          toast('Reply added', 'success', 1100);
          return true;
        } }
    ]
  });
  if (dlg) dlg.modal.classList.add('cmt');
}

function openCommentDialog(r, c) {
  if (ecSheetsViewOnly()) return;
  const sh = activeSheet();
  const body = el('<div class="cmt-body"><div class="field"><textarea class="cmt-text" rows="3" placeholder="Write a comment..." aria-label="Comment text"></textarea></div></div>');
  const ta = body.querySelector('.cmt-text');

  const dlg = openModal({
    title: 'New Comment',
    icon: 'comment',
    width: 380,
    noCloseX: true,
    centerFoot: true,
    content: body,
    buttons: [
      { label: 'Cancel', onClick: () => true },
        { label: 'Add Comment', primary: true, onClick: () => {
          const text = ta.value.trim();
          if (!text) { toast('Write a comment first', 'error'); return false; }
          addNoteThread(sh, r, c, text);
          hideNotePopover();
          toast('Comment added', 'success', 1200);
          return true;
        } }
    ]
  });
  if (dlg) dlg.modal.classList.add('cmt');
}

const Audit = { mode: null, arrows: [], target: null, chips: 0, chipRects: [] };
const AUDIT_MAX_ARROWS = 400, AUDIT_MAX_DEPTH = 10, AUDIT_MAX_CHIPS = 8;

function auditSheetOf(dep) {

  if (dep.sheet == null) return activeSheet().id;
  return sheetIdByName(dep.sheet);
}

function formulaDepsOf(shLocal, r, c) {
  const cell = shLocal.cells.get(key(r, c));
  if (!cell || !cell.f) return null;
  let deps = null;
  try { const ast = cell.ast || parseFormula(cell.f); deps = extractDeps(ast); } catch (e) { return null; }
  const out = { cells: [], ranges: [] };
  const sid = shLocal.id;
  for (const d of deps.cells) {
    const tsid = auditSheetOf(d);
    if (tsid == null) continue;
    out.cells.push({ r: d.r, c: d.c, sid: tsid });
  }
  for (const d of deps.ranges) {
    const tsid = auditSheetOf(d);
    if (tsid == null) continue;
    out.ranges.push({ r1: d.r1, c1: d.c1, r2: d.r2, c2: d.c2, sid: tsid });
  }
  for (const nm of deps.names) {
    const def = WB.names[nm.toLowerCase()];
    if (def) out.ranges.push({ r1: def.r1, c1: def.c1, r2: def.r2, c2: def.c2, sid: def.sheetId });
  }
  return out;
}
function pushChip(sh, dir, label, jump) {
  if (Audit.chips >= AUDIT_MAX_CHIPS) return;
  Audit.arrows.push({ kind: 'xsheet', dir, label, jump: jump || null, slot: Audit.chips++ });
}
function computeAuditArrows() {
  Audit.arrows = []; Audit.target = null; Audit.chips = 0;
  if (!Audit.mode) return;
  const sh = activeSheet();
  const r = SEL.active.r, c = SEL.active.c;
  const sid = sh.id;
  Audit.target = { r, c };
  const multi = Audit.mode === 'all';
  const doPrec = Audit.mode === 'prec' || Audit.mode === 'both' || multi;
  const doDep = Audit.mode === 'dep' || Audit.mode === 'both' || multi;
  const nameOf = s => { const x = sheetById(s); return x ? x.name : ('Sheet' + s); };

  if (doPrec) {
    const visited = new Set();
    let frontier = [{ r, c, sid, depth: 0 }];
    visited.add(key(r, c));
    while (frontier.length && Audit.arrows.length < AUDIT_MAX_ARROWS) {
      const next = [];
      for (const node of frontier) {
        if (Audit.arrows.length >= AUDIT_MAX_ARROWS) break;
        if (node.depth >= (multi ? AUDIT_MAX_DEPTH : 1)) continue;
        const nsh = node.sid === sid ? sh : sheetById(node.sid);
        if (!nsh) continue;

        if (node.depth > 0 && node.sid !== sid) continue;
        const deps = formulaDepsOf(nsh, node.r, node.c);
        if (!deps) continue;
        for (const d of deps.cells) {
          if (Audit.arrows.length >= AUDIT_MAX_ARROWS) break;
          if (d.sid !== sid) { pushChip(sh, 'in', nameOf(d.sid) + '!' + colName(d.c) + (d.r + 1), { sid: d.sid, r: d.r, c: d.c }); continue; }
          if (d.r === node.r && d.c === node.c) continue;
          Audit.arrows.push({ kind: 'prec', from: { r: d.r, c: d.c }, to: { r: node.r, c: node.c }, depth: node.depth });
          const fk = key(d.r, d.c);
          if (multi && !visited.has(fk)) { visited.add(fk); next.push({ r: d.r, c: d.c, sid: d.sid, depth: node.depth + 1 }); }
        }
        for (const d of deps.ranges) {
          if (Audit.arrows.length >= AUDIT_MAX_ARROWS) break;
          if (d.sid !== sid) { pushChip(sh, 'in', nameOf(d.sid) + '!' + colName(Math.min(d.c1, d.c2)) + (Math.min(d.r1, d.r2) + 1), { sid: d.sid, r: Math.min(d.r1, d.r2), c: Math.min(d.c1, d.c2) }); continue; }
          Audit.arrows.push({ kind: 'precRange', range: { r1: d.r1, c1: d.c1, r2: d.r2, c2: d.c2 }, to: { r: node.r, c: node.c }, depth: node.depth });
        }
      }
      if (!multi) break;
      frontier = next;
    }
  }

  if (doDep) {
    const visited = new Set();
    let frontier = [{ r, c, sid, depth: 0 }];
    visited.add(sid + '|' + key(r, c));
    while (frontier.length && Audit.arrows.length < AUDIT_MAX_ARROWS) {
      const next = [];
      for (const node of frontier) {
        if (Audit.arrows.length >= AUDIT_MAX_ARROWS) break;
        if (node.depth >= (multi ? AUDIT_MAX_DEPTH : 1)) continue;
        const fks = DepGraph.dependentsOf(node.sid, node.r, node.c);
        for (const fk of fks) {
          if (Audit.arrows.length >= AUDIT_MAX_ARROWS) break;
          const ix = fk.indexOf('|');
          const dsid = +fk.slice(0, ix);
          const rest = fk.slice(ix + 1);
          const comma = rest.indexOf(',');
          const dr = +rest.slice(0, comma), dc = +rest.slice(comma + 1);
          if (dr === node.r && dc === node.c && dsid === node.sid) continue;
          if (dsid !== sid) { pushChip(sh, 'out', nameOf(dsid) + '!' + colName(dc) + (dr + 1), { sid: dsid, r: dr, c: dc }); continue; }
          Audit.arrows.push({ kind: 'dep', from: { r: node.r, c: node.c }, to: { r: dr, c: dc }, depth: node.depth });
          const vk = dsid + '|' + key(dr, dc);
          if (multi && !visited.has(vk)) { visited.add(vk); next.push({ r: dr, c: dc, sid: dsid, depth: node.depth + 1 }); }
        }
      }
      if (!multi) break;
      frontier = next;
    }
  }
}
function tracePrecedents() {
  Audit.mode = Audit.mode === 'prec' ? null : (Audit.mode === 'both' ? 'dep' : (Audit.mode ? 'both' : 'prec'));
  requestPaint();
  updateStatusBar();
  if (Audit.mode) toast(Audit.mode === 'both' ? 'Tracing precedents and dependents' : 'Tracing precedents', 'info', 1400);
  updateRibbonState();
}
function traceDependents() {
  Audit.mode = Audit.mode === 'dep' ? null : (Audit.mode === 'both' ? 'prec' : (Audit.mode ? 'both' : 'dep'));
  requestPaint();
  updateStatusBar();
  if (Audit.mode) toast(Audit.mode === 'both' ? 'Tracing precedents and dependents' : 'Tracing dependents', 'info', 1400);
  updateRibbonState();
}
function traceAll() {
  Audit.mode = Audit.mode === 'all' ? null : 'all';
  requestPaint();
  updateStatusBar();
  toast(Audit.mode ? 'Tracing full dependency chain (multi-level)' : 'Arrows removed', 'info', 1500);
  updateRibbonState();
}
function auditChipAt(x, y) {
  if (!Audit.mode || !Audit.chipRects) return null;
  for (const cr of Audit.chipRects) {
    if (x >= cr.x - 2 && x <= cr.x + cr.w + 2 && y >= cr.y - 2 && y <= cr.y + cr.h + 2) return cr;
  }
  return null;
}
function jumpToAuditChip(cr) {
  if (!cr || !cr.jump) return;
  const t = cr.jump;
  const target = sheetById(t.sid);
  if (!target) return;
  const sameSheet = target.id === activeSheet().id;
  Audit.mode = null; Audit.arrows = []; Audit.chips = 0; Audit.chipRects = [];
  if (!sameSheet) setActiveSheet(target.id);
  setSelection(t.r, t.c, t.r, t.c);
  ensureVisible(t.r, t.c);
  requestPaint();
  updateStatusBar();
  toast('Jumped to ' + target.name + '!' + addr(t.r, t.c) + (sameSheet ? '' : ' — auditing cleared'), 'info', 1600);
}

function rectEdgeToward(rect, tx, ty) {
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
  let dx = tx - cx, dy = ty - cy;
  if (!dx && !dy) return { x: cx, y: cy };
  const sx = dx !== 0 ? (rect.w / 2) / Math.abs(dx) : Infinity;
  const sy = dy !== 0 ? (rect.h / 2) / Math.abs(dy) : Infinity;
  const s = Math.min(sx, sy);
  return { x: cx + dx * s, y: cy + dy * s };
}
function drawArrowHead(ctx, x, y, dirX, dirY, color) {
  const len = 7, wid = 3.4;
  const nx = -dirY, ny = dirX;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - dirX * len + nx * wid, y - dirY * len + ny * wid);
  ctx.lineTo(x - dirX * len - nx * wid, y - dirY * len - ny * wid);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}
function drawAuditArrows(ctx, sh, L, sbW, sbH) {
  if (!Audit.mode) return;
  computeAuditArrows();
  Audit.chipRects = [];
  if (!Audit.arrows.length) return;
  const gridR = L.gridX + L.gridW - sbW, gridB = L.gridY + L.gridH - sbH;
  const cellRect = (r, c) => {
    const m = mergeAt(sh, r, c);
    if (m) return cellScreenRect(sh, m.r1, m.c1);
    return { x: colScreenX(sh, c), y: rowScreenY(sh, r), w: colScreenW(sh, c), h: rowScreenH(sh, r) };
  };
  const PREC = '#2b579a', DEP = '#b7474c', XSID = '#6b6b6b';
  ctx.save();
  ctx.lineWidth = 1.6;
  ctx.font = '10px "Segoe UI", system-ui, sans-serif';
  for (const a of Audit.arrows) {
    if (a.kind === 'xsheet') {

      const tr = cellRect(Audit.target.r, Audit.target.c);
      const label = a.label;
      const tw = Math.min(ctx.measureText(label).width, 118);
      const chipW = Math.max(34, tw + 22), chipH = 15;
      let bx = Math.min(tr.x + tr.w + 16, gridR - chipW - 4);
      let by = tr.y - chipH - 3 + a.slot * (chipH + 3);
      if (by < L.gridY + 4) by = L.gridY + 4 + a.slot * (chipH + 3);
      if (by + chipH > gridB) by = gridB - chipH;
      const anchorX = tr.x + tr.w / 2, anchorY = tr.y;
      const chipAnchorX = bx + chipW / 2, chipAnchorY = by + chipH;
      ctx.strokeStyle = XSID; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY);
      ctx.lineTo(chipAnchorX, chipAnchorY);
      ctx.stroke();
      const dirX = (chipAnchorX - anchorX), dirY = (chipAnchorY - anchorY);
      const dl = Math.hypot(dirX, dirY) || 1;

      if (a.dir === 'in') drawArrowHead(ctx, anchorX, anchorY, -dirX / dl, -dirY / dl, XSID);
      else drawArrowHead(ctx, chipAnchorX, chipAnchorY, dirX / dl, dirY / dl, XSID);

      ctx.setLineDash([]);
      ctx.fillStyle = '#f4f4f0';
      ctx.strokeStyle = XSID; ctx.lineWidth = 1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, chipW, chipH, 2.5); else ctx.rect(bx, by, chipW, chipH);
      ctx.fill(); ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(bx + chipW - 5, by);
      ctx.lineTo(bx + chipW, by + 5);
      ctx.lineTo(bx + chipW - 5, by + 5);
      ctx.closePath();
      ctx.fillStyle = '#d9d9d2'; ctx.fill();

      ctx.fillStyle = XSID;
      ctx.fillRect(bx + 3.5, by + 3, 5, 9);
      ctx.fillRect(bx + 9.5, by + 3, 2.5, 9);

      ctx.fillStyle = '#3d3d3d';
      ctx.save();
      ctx.beginPath(); ctx.rect(bx + 14, by, chipW - 18, chipH); ctx.clip();
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + 14, by + chipH / 2 + 0.5);
      ctx.restore();

      if (a.jump) Audit.chipRects.push({ x: bx, y: by, w: chipW, h: chipH, jump: a.jump, label });
      continue;
    }
    const color = a.kind === 'dep' ? DEP : PREC;
    let sx, sy, tx, ty;
    if (a.kind === 'precRange') {
      const rr = a.range;
      const r1 = Math.max(0, Math.min(rr.r1, rr.r2)), r2 = Math.min(MAX_ROWS - 1, Math.max(rr.r1, rr.r2));
      const c1 = Math.max(0, Math.min(rr.c1, rr.c2)), c2 = Math.min(MAX_COLS - 1, Math.max(rr.c1, rr.c2));
      const rect = {
        x: colScreenX(sh, c1),
        y: rowScreenY(sh, r1),
        w: colScreenX(sh, c2) + colScreenW(sh, c2) - colScreenX(sh, c1),
        h: rowScreenY(sh, r2) + rowScreenH(sh, r2) - rowScreenY(sh, r1)
      };

      ctx.save();
      ctx.strokeStyle = color; ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
      ctx.strokeRect(rect.x + 1.5, rect.y + 1.5, rect.w - 3, rect.h - 3);
      ctx.restore();
      const dest = a.to || Audit.target;
      const tr = dest ? cellRect(dest.r, dest.c) : null;
      if (!tr || (rr.r1 <= dest.r && dest.r <= rr.r2 && rr.c1 <= dest.c && dest.c <= rr.c2)) continue;
      const tEdge = rectEdgeToward(tr, rect.x + rect.w / 2, rect.y + rect.h / 2);
      const rEdge = rectEdgeToward(rect, tEdge.x, tEdge.y);
      sx = rEdge.x; sy = rEdge.y; tx = tEdge.x; ty = tEdge.y;
      if (Math.hypot(tx - sx, ty - sy) < 2) { sx = rect.x + rect.w / 2; sy = rect.y + rect.h / 2; }
    } else {
      const srcPt = a.kind === 'dep' ? (a.from || Audit.target) : a.from;
      const dstPt = a.kind === 'dep' ? a.to : (a.to || Audit.target);
      const tr = cellRect(dstPt.r, dstPt.c);
      const sr = cellRect(srcPt.r, srcPt.c);
      const tEdge = rectEdgeToward(tr, sr.x + sr.w / 2, sr.y + sr.h / 2);
      const sEdge = rectEdgeToward(sr, tEdge.x, tEdge.y);
      sx = sEdge.x; sy = sEdge.y; tx = tEdge.x; ty = tEdge.y;

      if (Math.hypot(tx - sx, ty - sy) < 2) { sx = sr.x + sr.w / 2; sy = sr.y + sr.h / 2; }
    }

    if (Math.max(sy, ty) < L.gridY || Math.min(sy, ty) > gridB) continue;
    if (Math.max(sx, tx) < L.gridX || Math.min(sx, tx) > gridR) continue;
    const dx = tx - sx, dy = ty - sy;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) continue;
    const dirX = dx / dist, dirY = dy / dist;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx - dirX * 6, ty - dirY * 6);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(sx, sy, 2.4, 0, Math.PI * 2);
    ctx.fill();
    drawArrowHead(ctx, tx, ty, dirX, dirY, color);
  }

  if (Audit.target) {
    const tr = cellRect(Audit.target.r, Audit.target.c);
    ctx.strokeStyle = '#5b6bb5'; ctx.setLineDash([2, 2]); ctx.lineWidth = 1.2;
    ctx.strokeRect(tr.x + 0.75, tr.y + 0.75, tr.w - 1.5, tr.h - 1.5);
  }
  ctx.restore();
}

function selMatrixText() {
  const sh = activeSheet();
  const rg = activeSelRange();
  const lines = [];
  const h = Math.min(rg.r2 - rg.r1 + 1, 100000), w = Math.min(rg.c2 - rg.c1 + 1, 1000);
  for (let r = 0; r < h; r++) {
    const cols = [];
    for (let c = 0; c < w; c++) {
      const info = displayValue(sh, rg.r1 + r, rg.c1 + c);
      cols.push(info.text.replace(/\r?\n/g, ' '));
    }
    lines.push(cols.join('\t'));
  }
  return lines.join('\n');
}
function buildInternalClipboard(cut) {
  const sh = activeSheet();
  const rg = activeSelRange();
  const h = Math.min(rg.r2 - rg.r1 + 1, 100000), w = Math.min(rg.c2 - rg.c1 + 1, 1000);
  const matrix = [];
  for (let r = 0; r < h; r++) {
    const row = [];
    for (let c = 0; c < w; c++) {
      const cell = sh.cells.get(key(rg.r1 + r, rg.c1 + c));
      row.push(cell ? { v: cell.v, f: cell.f, s: cell.s } : null);
    }
    matrix.push(row);
  }
  Clip.cells = matrix;
  Clip.src = { r: rg.r1, c: rg.c1 };
  Clip.cut = cut ? { sid: sh.id, range: Object.assign({}, rg) } : null;
  Clip.marquee = cut ? { range: Object.assign({}, rg), cut: true } : null;
  if (cut) startMarqueeAnim();
  Clip.formats = null;
}
function doCopy(cut) {
  if (Edit.active) { document.execCommand('copy'); return; }
  buildInternalClipboard(cut);
  const text = selMatrixText();
  Clip.text = text;
  const html = selMatrixHtml();
  copyToSystemClipboard(text, html);
  if (!Edit.active) UI.canvasFocus();
  requestPaint();
  updateRibbonState();
  toast(cut ? 'Cut — press Ctrl+V to paste' : 'Copied to clipboard', 'info', 1400);
}
function selMatrixHtml() {
  const sh = activeSheet();
  const rg = activeSelRange();
  const hMax = Math.min(rg.r2 - rg.r1 + 1, 100000), wMax = Math.min(rg.c2 - rg.c1 + 1, 1000);
  let html = '<table>';
  for (let r = 0; r < hMax; r++) {
    html += '<tr>';
    for (let c = 0; c < wMax; c++) {
      const info = displayValue(sh, rg.r1 + r, rg.c1 + c);
      const st = info.style;
      const style = [];
      if (st.bold) style.push('font-weight:700');
      if (st.italic) style.push('font-style:italic');
      if (st.backgroundColor) style.push('background:' + st.backgroundColor);
      if (st.color) style.push('color:' + st.color);
      html += '<td style="' + style.join(';') + '">' + escapeHtml(info.text) + '</td>';
    }
    html += '</tr>';
  }
  return html + '</table>';
}
async function copyToSystemClipboard(text, html) {
  try {
    if (navigator.clipboard && window.ClipboardItem) {
      const item = new ClipboardItem({
        'text/plain': new Blob([text], { type: 'text/plain' }),
        'text/html': new Blob([html], { type: 'text/html' })
      });
      await navigator.clipboard.write([item]);
      return;
    }
  } catch (e) {  }
  try {
    const helper = $('#clip-helper');
    helper.value = text;
    helper.style.left = '0';
    helper.focus();
    helper.select();
    document.execCommand('copy');
    helper.value = '';
    helper.style.left = '-9999px';
    window.focus();
  } catch (e) {  }
}
function armPaste() {
  const helper = $('#clip-helper');
  helper.value = '';
  helper.style.left = '0';
  helper.focus();
  setTimeout(() => { if (!Edit.active) helper.style.left = '-9999px'; }, 400);
}
function pasteFromSystem(text, html) {
  let matrix;
  if (html) {
    const parsed = parseHtmlTable(html);
    if (parsed && parsed.length) matrix = parsed;
  }
  if (!matrix) matrix = parseTsv(text || '');
  if (!matrix.length) return;
  const sh = activeSheet();
  const r0 = SEL.active.r, c0 = SEL.active.c;
  const h = matrix.length, w = Math.max(...matrix.map(r => r.length));
  const before = snapshotRegion(sh, normalizeSelRange(r0, c0, r0 + h - 1, c0 + w - 1));
  batchHistory(() => {
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        const txt = matrix[r][c];
        const rr = r0 + r, cc = c0 + c;
        if (rr >= MAX_ROWS || cc >= MAX_COLS) continue;
        const prev = sh.cells.get(key(rr, cc));
        const prevSnap = prev ? snapOf(prev) : null;
        if (txt == null || txt === '') { writeCell(sh, rr, cc, { v: null, f: null }); continue; }
        const parsed = parseUserInput(String(txt));
        writeCell(sh, rr, cc, { v: parsed.f !== undefined ? null : parsed.v, f: parsed.f !== undefined ? parsed.f : null });
        const nowC = sh.cells.get(key(rr, cc));
        pushHistory(histCellChange(sh, rr, cc, prevSnap, nowC ? snapOf(nowC) : null));
      }
    }
  }, 'Paste');
  setSelection(r0, c0, r0 + h - 1, c0 + w - 1);
  Persistence.markDirty();
}
function parseTsv(text) {
  const rows = [];
  let row = [], field = '', i = 0, inQ = false;
  text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (text.endsWith('\n')) text = text.slice(0, -1);
  while (i < text.length) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i += 2; continue; } inQ = false; i++; continue; }
      field += ch; i++; continue;
    }
    if (ch === '"' && field === '') { inQ = true; i++; continue; }
    if (ch === '\t') { row.push(field); field = ''; i++; continue; }
    if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
    field += ch; i++;
  }
  row.push(field); rows.push(row);
  return rows;
}
function parseHtmlTable(html) {
  try {

    let src = String(html || '');
    if (typeof DOMPurify !== 'undefined') {
      src = DOMPurify.sanitize(src, { FORCE_BODY: true });
    }
    const doc = new DOMParser().parseFromString(src, 'text/html');
    const table = doc.querySelector('table');
    if (!table) return null;
    const out = [];
    for (const tr of table.querySelectorAll('tr')) {
      const row = [];
      for (const td of tr.querySelectorAll('td,th')) {
        row.push(td.textContent.replace(/\u00a0/g, ' ').trim());
      }
      out.push(row);
    }
    return out;
  } catch (e) { return null; }
}
function doPaste(mode) {

  if (!Clip.cells) { toast('Clipboard is empty', 'warn'); return; }
  finishEdit();
  const sh = activeSheet();
  const src = Clip.cells;
  const h = src.length, w = Math.max(...src.map(r => r.length));
  const r0 = SEL.active.r, c0 = SEL.active.c;
  if (Clip.cut && Clip.cut.sid === sh.id && mode === undefined) {

    const cutRg = Clip.cut.range;
    const before = { src: snapshotRegion(sh, cutRg), dst: snapshotRegion(sh, normalizeSelRange(r0, c0, r0 + h - 1, c0 + w - 1)) };
    batchHistory(() => {
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
        const cell = src[r][c];
        writeCell(sh, cutRg.r1 + r, cutRg.c1 + c, { v: null, f: null, s: null });
      }
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
        const cell = src[r][c];
        const rr = r0 + r, cc = c0 + c;
        if (rr >= MAX_ROWS || cc >= MAX_COLS) continue;
        if (cell) writeCell(sh, rr, cc, { v: cell.v, f: cell.f, s: cell.s });
        else writeCell(sh, rr, cc, { v: null, f: null, s: null });
      }
      rebuildAllDeps();
    }, 'Cut & paste');
    const after = { src: snapshotRegion(sh, cutRg), dst: snapshotRegion(sh, normalizeSelRange(r0, c0, r0 + h - 1, c0 + w - 1)) };
    pushHistory({
      label: 'Cut & paste',
      undo() { restoreRegion(sh, cutRg, before.src); restoreRegion(sh, normalizeSelRange(r0, c0, r0 + h - 1, c0 + w - 1), before.dst); },
      redo() { restoreRegion(sh, cutRg, after.src); restoreRegion(sh, normalizeSelRange(r0, c0, r0 + h - 1, c0 + w - 1), after.dst); }
    });
    Clip.cells = null; Clip.cut = null; Clip.marquee = null; Clip.text = null;
    setSelection(r0, c0, r0 + h - 1, c0 + w - 1);
    Persistence.markDirty();
    return;
  }
  const dr = Clip.src ? r0 - Clip.src.r : 0, dc = Clip.src ? c0 - Clip.src.c : 0;
  const before = snapshotRegion(sh, normalizeSelRange(r0, c0, r0 + h - 1, c0 + w - 1));
  batchHistory(() => {
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        const cell = mode === 'transpose' ? (src[c] ? src[c][r] : null) : src[r][c];
        const rr = r0 + r, cc = c0 + c;
        if (rr >= MAX_ROWS || cc >= MAX_COLS) continue;
        const prev = sh.cells.get(key(rr, cc));
        const prevSnap = prev ? snapOf(prev) : null;
        if (!cell) {
          if (mode === undefined || mode === 'values' || mode === 'formulas') writeCell(sh, rr, cc, { v: null, f: null });
          if (mode === undefined || mode === 'formats') writeCell(sh, rr, cc, { s: null });
          continue;
        }
        const patch = {};
        if (mode === undefined || mode === 'values' || mode === 'formulas' || mode === 'transpose') {
          if (cell.f && (mode === undefined || mode === 'formulas')) {

            patch.v = null;
            const tdr = mode === 'transpose' ? dr + (r - c) : dr;
            const tdc = mode === 'transpose' ? dc + (c - r) : dc;
            patch.f = shiftFormulaRefs(cell.f, tdr, tdc);
          }
          else if (cell.f && mode === 'values') patch.v = cell.cv !== undefined ? cell.cv : evalFormulaText(cell.f, sh.id, rr, cc);
          else patch.v = cell.v;
        }
        if (mode === undefined || mode === 'formats') patch.s = cell.s;
        writeCell(sh, rr, cc, patch);
      }
    }
  }, 'Paste');
  const th = mode === 'transpose' ? w : h, tw = mode === 'transpose' ? h : w;
  const after = snapshotRegion(sh, normalizeSelRange(r0, c0, r0 + th - 1, c0 + tw - 1));
  pushHistory({
    label: 'Paste',
    undo() { restoreRegion(sh, normalizeSelRange(r0, c0, r0 + th - 1, c0 + tw - 1), before); },
    redo() { restoreRegion(sh, normalizeSelRange(r0, c0, r0 + th - 1, c0 + tw - 1), after); }
  });
  setSelection(r0, c0, r0 + th - 1, c0 + tw - 1);
  Persistence.markDirty();
  requestPaint();
}
document.addEventListener('paste', e => {
  if (!WB) return;
  if (Edit.active && document.activeElement === UI.editor) return;
  const tag = document.activeElement && document.activeElement.tagName;
  if (tag === 'INPUT' || (tag === 'TEXTAREA' && document.activeElement.id !== 'clip-helper')) return;
  if (document.querySelector('.modal-overlay')) return;
  e.preventDefault();
  const dt = e.clipboardData;
  const html = dt.getData('text/html');
  const text = dt.getData('text/plain');

  if (Clip.cells && Clip.text === text) { doPaste(); UI.canvasFocus(); return; }
  pasteFromSystem(text, html);
  UI.canvasFocus();
});
document.addEventListener('copy', e => {
  if (!WB) return;
  if (Edit.active) return;
  const tag = document.activeElement && document.activeElement.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (document.querySelector('.modal-overlay')) return;
  e.preventDefault();
  const t = selMatrixText();
  Clip.text = t;
  e.clipboardData.setData('text/plain', t);
  e.clipboardData.setData('text/html', selMatrixHtml());
  buildInternalClipboard(false);
  requestPaint();
});
document.addEventListener('cut', e => {
  if (!WB) return;
  if (Edit.active) return;
  const tag = document.activeElement && document.activeElement.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  e.preventDefault();
  const t = selMatrixText();
  Clip.text = t;
  e.clipboardData.setData('text/plain', t);
  e.clipboardData.setData('text/html', selMatrixHtml());
  buildInternalClipboard(true);
  requestPaint();
});

function updateStatusBar() {
  const el1 = $('#sb-stats');
  if (!el1) return;
  const sh = activeSheet();
  let count = 0;
  if (SEL.sheetId === sh.id) {
    let cells = 0;
    for (const rg of SEL.ranges) cells += (rg.r2 - rg.r1 + 1) * (rg.c2 - rg.c1 + 1);
    if (cells <= 250000) {
      forEachSelectedCell((r, c) => {
        const cell = sh.cells.get(key(r, c));
        if (!cell || (cell.v == null && !cell.f)) return;
        count++;
      });
      el1.textContent = 'Count: ' + count.toLocaleString();
    } else {
      el1.textContent = 'Count: —';
    }
  } else {
    el1.textContent = 'Count: 0';
  }
}

function addrLabel() {
  const sh = activeSheet();
  if (SEL.sheetId !== sh.id) return '';
  const rg = activeSelRange();
  const a = addr(SEL.active.r, SEL.active.c);
  if (SEL.ranges.length > 1) return a;
  if (rg.r1 === 0 && rg.r2 >= MAX_ROWS - 1 && !(rg.c1 === 0 && rg.c2 >= MAX_COLS - 1)) return colName(rg.c1) + (rg.c2 !== rg.c1 ? ':' + colName(rg.c2) : '');
  if (rg.c1 === 0 && rg.c2 >= MAX_COLS - 1 && !(rg.r1 === 0 && rg.r2 >= MAX_ROWS - 1)) return (rg.r1 + 1) + (rg.r2 !== rg.r1 ? ':' + (rg.r2 + 1) : '');
  if (rg.r1 === 0 && rg.r2 >= MAX_ROWS - 1 && rg.c1 === 0 && rg.c2 >= MAX_COLS - 1) return 'A1';
  if (rg.r1 === rg.r2 && rg.c1 === rg.c2) return a;
  return addr(rg.r1, rg.c1) + ':' + addr(rg.r2, rg.c2);
}
function updateNameBox() {
  if (document.activeElement === UI.nameBox) return;
  const v = addrLabel();
  if (UI.nameBox.value !== v) {
    UI.nameBox.value = v;
    if (!SmoothScroll.reduced) {
      UI.nameBox.classList.remove('addr-flash'); void UI.nameBox.offsetWidth; UI.nameBox.classList.add('addr-flash');
    }
  }
  UI.nameBox.classList.remove('error');
}
function commitNameBox() {
  const txt = UI.nameBox.value.trim();
  const sh = activeSheet();
  const gotoSel = (sid, rg) => {
    if (Edit.active) finishEdit();
    if (sid && sid !== WB.activeSheetId) setActiveSheet(sid);
    SEL.ranges = [rg]; SEL.active = { r: rg.r1, c: rg.c1 }; SEL.activeIdx = 0;
    ensureVisible(rg.r1, rg.c1, { smooth: true });
    onSelectionChanged();
    UI.nameBox.blur();
    if (UI.canvasFocus) UI.canvasFocus();
  };
  if (!txt) { UI.nameBox.value = addrLabel(); return; }
  const nameDef = WB.names[txt.toLowerCase()];
  if (nameDef) {
    const rg = normalizeSelRange(nameDef.r1, nameDef.c1, nameDef.r2, nameDef.c2);
    gotoSel(nameDef.sheetId, rg);
    return;
  }
  let sheetPart = null, refPart = txt;
  const bang = txt.lastIndexOf('!');
  if (bang > 0) {
    sheetPart = txt.slice(0, bang).replace(/^'|'$/g, '').replace(/''/g, "'");
    refPart = txt.slice(bang + 1);
  }
  if (sheetPart != null) {
    const target = sheetByName(sheetPart);
    if (!target) { nameBoxError(); return; }
    var sid = target.id;
  }
  const rm = /^\s*([A-Za-z]{1,3}\d{1,7})\s*:\s*([A-Za-z]{1,3}\d{1,7})\s*$/.exec(refPart);
  if (rm) {
    const a = parseAddr(rm[1]), b = parseAddr(rm[2]);
    if (a && b) { gotoSel(sid || null, normalizeSelRange(a.r, a.c, b.r, b.c)); return; }
    nameBoxError(); return;
  }
  const cm = /^\s*([A-Za-z]{1,3})\s*:\s*([A-Za-z]{1,3})\s*$/.exec(refPart);
  if (cm) { gotoSel(sid || null, normalizeSelRange(0, colIndex(cm[1]), MAX_ROWS - 1, colIndex(cm[2]))); return; }
  const rw = /^\s*(\d{1,7})\s*:\s*(\d{1,7})\s*$/.exec(refPart);
  if (rw) { gotoSel(sid || null, normalizeSelRange(+rw[1] - 1, 0, +rw[2] - 1, MAX_COLS - 1)); return; }
  const single = parseAddr(refPart);
  if (single) { gotoSel(sid || null, normalizeSelRange(single.r, single.c, single.r, single.c)); return; }
  nameBoxError();
}
function nameBoxError() {
  UI.nameBox.classList.add('error');
  setTimeout(() => UI.nameBox.classList.remove('error'), 1200);
}

function updateFormulaBar() {
  if (Edit.active) return;
  const sh = activeSheet();
  const cell = sh.cells.get(key(SEL.active.r, SEL.active.c));
  UI.formulaInput.value = cell ? (cell.f != null ? cell.f : rawValueText(cell)) : '';
}
function updateFormulaBarForEdit(text) {
  UI.formulaInput.value = text;
}
function commitFormulaBar(move) {
  if (Edit.active) { commitEditor(move); return; }
  hideFormulaAC();
  hideArgTip();
  const sh = activeSheet();
  const text = UI.formulaInput.value;
  commitCellValue(sh, SEL.active.r, SEL.active.c, text);
  updateFormulaBar();
  requestPaint();
  if (move === 'down') moveActive(1, 0, false);
  else if (move === 'up') moveActive(-1, 0, false);
  UI.canvasFocus();
}
function cancelFormulaBar() {
  if (Edit.active) { cancelEdit(); return; }
  hideFormulaAC();
  hideArgTip();
  updateFormulaBar();
  UI.canvasFocus();
}

function selRows() {
  const rows = new Set();
  for (const rg of SEL.ranges) for (let r = rg.r1; r <= rg.r2 && rows.size < 10000; r++) rows.add(r);
  return [...rows].sort((a, b) => a - b);
}
function selCols() {
  const cols = new Set();
  for (const rg of SEL.ranges) for (let c = rg.c1; c <= rg.c2 && cols.size < 10000; c++) cols.add(c);
  return [...cols].sort((a, b) => a - b);
}
function insertRows(at, count) {
  const sh = activeSheet();
  if (at + count > MAX_ROWS) { toast('Cannot insert that many rows', 'warn'); return; }
  histSheet(sh, 'Insert rows', () => {
    shiftCellsRows(sh, at, count, false);
    adjustAllFormulas(sh.name, 'rows', at, count, false);
    for (const m of sh.merges) { if (m.r1 >= at) { m.r1 += count; m.r2 += count; } else if (m.r2 >= at) m.r2 += count; }
    const rm = sh.rows.meta; const entries = [...rm.entries()].sort((a, b) => b[0] - a[0]);
    for (const [i, m] of entries) { if (i >= at) { rm.delete(i); rm.set(i + count, m); } }

    sh.rows.invalidate();

    if (sh.freeze.r > 0 && sh.freeze.r >= at) sh.freeze.r += count;
    for (const ch of sh.charts) { if (ch.y >= at * DEF.rowH) ch.y += count * DEF.rowH; }
    rebuildMergeMap(sh);
    rebuildAllDeps();
  });
  requestPaint(); renderChartsLayer(); updateStatusBar(); updateFormulaBar(); Persistence.markDirty();
}
function deleteRows(at, count) {
  const sh = activeSheet();
  histSheet(sh, 'Delete rows', () => {
    shiftCellsRows(sh, at, count, true);
    adjustAllFormulas(sh.name, 'rows', at, count, true);
    sh.merges = sh.merges.filter(m => !(m.r2 >= at && m.r1 <= Math.min(at + count - 1, m.r2) && m.r1 >= at) || true).map(m => {
      if (m.r1 >= at + count) { m.r1 -= count; m.r2 -= count; }
      else if (m.r2 >= at) { m.r2 = Math.max(at - 1, m.r1 - 1); if (m.r2 < m.r1) m.r2 = m.r1; }
      return m;
    }).filter(m => m.r2 >= m.r1);
    const rm = sh.rows.meta; const entries = [...rm.entries()].sort((a, b) => b[0] - a[0]);
    for (const [i, m] of entries) {
      if (i >= at + count) { rm.delete(i); rm.set(i - count, m); }
      else if (i >= at) rm.delete(i);
    }
    sh.rows.invalidate();

    if (sh.freeze.r > 0 && sh.freeze.r >= at) sh.freeze.r = Math.max(0, sh.freeze.r - count);
    rebuildMergeMap(sh);
    rebuildAllDeps();
    });
  requestPaint(); renderChartsLayer(); Persistence.markDirty();
}
function shiftCellsRows(sh, at, count, isDelete) {
  const out = new Map();
  for (const [k, cell] of sh.cells) {
    const [rs, cs] = k.split(',');
    let r = +rs; const c = +cs;
    if (isDelete) {
      if (r < at) out.set(k, cell);
      else if (r >= at + count) out.set(key(r - count, c), cell);

    } else {
      if (r >= at) out.set(key(r + count, c), cell);
      else out.set(k, cell);
    }
  }
  sh.cells = out;
  if (sh.notes && sh.notes.size) {
    const nout = new Map();
    for (const [k, n] of sh.notes) {
      const parts = k.split(',');
      let r = +parts[0]; const c = +parts[1];
      if (isDelete) { if (r < at) nout.set(k, n); else if (r >= at + count) nout.set(key(r - count, c), n); }
      else { if (r >= at) nout.set(key(r + count, c), n); else nout.set(k, n); }
    }
    sh.notes = nout;
  }
  sh.usedMax = { r: Math.max(0, sh.usedMax.r + (isDelete ? -count : count)), c: sh.usedMax.c };
}
function insertCols(at, count) {
  const sh = activeSheet();
  if (at + count > MAX_COLS) { toast('Cannot insert that many columns', 'warn'); return; }
  histSheet(sh, 'Insert columns', () => {
    shiftCellsCols(sh, at, count, false);
    adjustAllFormulas(sh.name, 'cols', at, count, false);
    for (const m of sh.merges) { if (m.c1 >= at) { m.c1 += count; m.c2 += count; } else if (m.c2 >= at) m.c2 += count; }
    const cm = sh.cols.meta; const entries = [...cm.entries()].sort((a, b) => b[0] - a[0]);
    for (const [i, m] of entries) { if (i >= at) { cm.delete(i); cm.set(i + count, m); } }

    sh.cols.invalidate();

    if (sh.freeze.c > 0 && sh.freeze.c >= at) sh.freeze.c += count;
    for (const ch of sh.charts) { if (ch.x >= at * DEF.colW) ch.x += count * DEF.colW; }
    rebuildMergeMap(sh);
    rebuildAllDeps();
  });
  requestPaint(); renderChartsLayer(); updateStatusBar(); updateFormulaBar(); Persistence.markDirty();
}

function insertRowsAt(dir) {
  const rows = selRows();
  if (!rows.length) return;
  const rg = SEL.ranges[SEL.activeIdx] || SEL.ranges[0];
  const wholeCol = !!rg && isColSelection(rg);
  if (wholeCol) { insertRows(dir === 'above' ? 0 : 1, 1); return; }
  insertRows(dir === 'above' ? rows[0] : rows[rows.length - 1] + 1, rows.length);
}
function insertColsAt(dir) {
  const cols = selCols();
  if (!cols.length) return;
  const rg = SEL.ranges[SEL.activeIdx] || SEL.ranges[0];
  const wholeRow = !!rg && isRowSelection(rg);
  if (wholeRow) { insertCols(dir === 'left' ? 0 : 1, 1); return; }
  insertCols(dir === 'left' ? cols[0] : cols[cols.length - 1] + 1, cols.length);
}
function deleteCols(at, count) {
  const sh = activeSheet();
  histSheet(sh, 'Delete columns', () => {
    shiftCellsCols(sh, at, count, true);
    adjustAllFormulas(sh.name, 'cols', at, count, true);
    sh.merges = sh.merges.map(m => {
      if (m.c1 >= at + count) { m.c1 -= count; m.c2 -= count; }
      else if (m.c2 >= at) { m.c2 = Math.max(at - 1, m.c1 - 1); if (m.c2 < m.c1) m.c2 = m.c1; }
      return m;
    }).filter(m => m.c2 >= m.c1);
    const cm = sh.cols.meta; const entries = [...cm.entries()].sort((a, b) => b[0] - a[0]);
    for (const [i, m] of entries) {
      if (i >= at + count) { cm.delete(i); cm.set(i - count, m); }
      else if (i >= at) cm.delete(i);
    }
    sh.cols.invalidate();
    if (sh.freeze.c > 0 && sh.freeze.c >= at) sh.freeze.c = Math.max(0, sh.freeze.c - count);
    rebuildMergeMap(sh);
    rebuildAllDeps();
    });
  requestPaint(); renderChartsLayer(); updateStatusBar(); updateFormulaBar(); Persistence.markDirty();
}
function shiftCellsCols(sh, at, count, isDelete) {
  const out = new Map();
  for (const [k, cell] of sh.cells) {
    const [rs, cs] = k.split(',');
    const r = +rs; let c = +cs;
    if (isDelete) {
      if (c < at) out.set(k, cell);
      else if (c >= at + count) out.set(key(r, c - count), cell);
    } else {
      if (c >= at) out.set(key(r, c + count), cell);
      else out.set(k, cell);
    }
  }
  sh.cells = out;
  if (sh.notes && sh.notes.size) {
    const nout = new Map();
    for (const [k, n] of sh.notes) {
      const parts = k.split(',');
      const r = +parts[0]; let c = +parts[1];
      if (isDelete) { if (c < at) nout.set(k, n); else if (c >= at + count) nout.set(key(r, c - count), n); }
      else { if (c >= at) nout.set(key(r, c + count), n); else nout.set(k, n); }
    }
    sh.notes = nout;
  }
  sh.usedMax = { r: sh.usedMax.r, c: Math.max(0, sh.usedMax.c + (isDelete ? -count : count)) };
}
function adjustAllFormulas(targetSheetName, kind, at, count, isDelete, spanFilter) {
  for (const sheet of WB.sheets) {
    for (const [k, cell] of sheet.cells) {
      if (!cell.f) continue;
      const nf = adjustFormulaStructure(cell.f, sheet.name, targetSheetName, kind, at, count, isDelete, spanFilter);
      if (nf !== cell.f) {
        cell.f = nf; cell.cv = undefined; cell.ast = undefined;
        try { cell.ast = parseFormula(nf); } catch (e) { cell.ast = null; }
      }
    }
  }
}

function setRowsHidden(rows, hidden) {
  const sh = activeSheet();
  const changes = rows.map(r => ({ r, before: Object.assign({}, sh.rows.get(r)), after: Object.assign({}, sh.rows.get(r), { hidden }) }));
  for (const ch of changes) sh.rows.set(ch.r, { hidden });
  pushHistory({
    label: hidden ? 'Hide rows' : 'Unhide rows',
    undo() { for (const ch of changes) sh.rows.set(ch.r, ch.before); requestPaint(); },
    redo() { for (const ch of changes) sh.rows.set(ch.r, ch.after); requestPaint(); }
  });
  requestPaint(); Persistence.markDirty();
}
function setColsHidden(cols, hidden) {
  const sh = activeSheet();
  const changes = cols.map(c => ({ c, before: Object.assign({}, sh.cols.get(c)), after: Object.assign({}, sh.cols.get(c), { hidden }) }));
  for (const ch of changes) sh.cols.set(ch.c, { hidden });
  pushHistory({
    label: hidden ? 'Hide columns' : 'Unhide columns',
    undo() { for (const ch of changes) sh.cols.set(ch.c, ch.before); requestPaint(); },
    redo() { for (const ch of changes) sh.cols.set(ch.c, ch.after); requestPaint(); }
  });
  requestPaint(); Persistence.markDirty();
}

function mergeSelection(mode) {
  const sh = activeSheet();
  const rg = activeSelRange();
  const singleMerge = (mode === 'merge' && rg.r1 === rg.r2 && rg.c1 === rg.c2) ? sh.merges.find(m => m.r1 === rg.r1 && m.c1 === rg.c1) : null;
  if (rg.r1 === rg.r2 && rg.c1 === rg.c2 && mode !== 'unmerge' && !singleMerge) { toast('Select more than one cell to merge', 'warn'); return; }
  if (mode === 'unmerge') { unmergeSelection(); return; }
  if (mode === 'merge') {
    const exact = sh.merges.find(m => m.r1 === rg.r1 && m.c1 === rg.c1 && m.r2 === rg.r2 && m.c2 === rg.c2);
    if (exact || singleMerge) { unmergeSelection(); return; }
  }

  let nonEmpty = 0, topLeft = null;
  for (let r = rg.r1; r <= rg.r2; r++) for (let c = rg.c1; c <= rg.c2; c++) {
    const cell = sh.cells.get(key(r, c));
    if (cell && (cell.v != null || cell.f)) { nonEmpty++; if (!topLeft) topLeft = { r, c, cell }; }
  }
  const doMerge = () => {
    const before = snapshotSheet(sh);
    const merges = [];
    if (mode === 'across') {
      for (let r = rg.r1; r <= rg.r2; r++) if (rg.c2 > rg.c1) merges.push({ r1: r, c1: rg.c1, r2: r, c2: rg.c2 });
    } else {
      merges.push({ r1: rg.r1, c1: rg.c1, r2: rg.r2, c2: rg.c2 });
    }

    for (let r = rg.r1; r <= rg.r2; r++) for (let c = rg.c1; c <= rg.c2; c++) {
      if (r === rg.r1 && c === rg.c1) continue;
      writeCell(sh, r, c, { v: null, f: null });
    }
    sh.merges = sh.merges.filter(m => !overlaps(m, rg)).concat(merges);
    rebuildMergeMap(sh);
    rebuildAllDeps();
    const after = snapshotSheet(sh);
    pushHistory({ label: 'Merge cells', undo: () => restoreSheet(sh, before), redo: () => restoreSheet(sh, after) });
    requestPaint(); Persistence.markDirty(); updateRibbonState();
  };
  if (nonEmpty > 1) {
    confirmDialog('Merge Cells', 'Merging keeps only the upper-left value and discards ' + (nonEmpty - 1) + ' other value(s). Continue?', () => doMerge());
  } else doMerge();
}
function overlaps(a, b) { return !(a.r2 < b.r1 || b.r2 < a.r1 || a.c2 < b.c1 || b.c2 < a.c1); }
function unmergeSelection() {
  const sh = activeSheet();
  const rg = activeSelRange();
  const affected = sh.merges.filter(m => overlaps(m, rg));
  if (!affected.length) return;
  const before = snapshotSheet(sh);
  sh.merges = sh.merges.filter(m => !overlaps(m, rg));
  rebuildMergeMap(sh);
  const after = snapshotSheet(sh);
  pushHistory({ label: 'Unmerge', undo: () => restoreSheet(sh, before), redo: () => restoreSheet(sh, after) });
  requestPaint(); Persistence.markDirty(); updateRibbonState();
}

function autoFitSize(kind, index) {
  const sh = activeSheet();
  const meas = UI.measureCtx;
  let max = 0;
  const ur = usedRange(sh);
  if (kind === 'col') {
    const limit = Math.min(ur.r2 + 40, MAX_ROWS - 1);
    for (let r = 0; r <= limit; r++) {
      const cell = sh.cells.get(key(r, index));
      if (!cell) continue;
      const info = displayValue(sh, r, index);
      if (!info.text) continue;
      meas.font = cellFontCss(cell.s, 1);
      const w = meas.measureText(info.text).width + 14;
      if (w > max) max = w;
    }
    max = clamp(max, 30, 500);
    const before = sh.cols.get(index);
    const prevMeta = before.size == null ? {} : { size: before.size };
    sh.cols.set(index, { size: Math.round(max) });
    const afterM = sh.cols.get(index);
    pushHistory({
      label: 'AutoFit column',
      undo: () => { sh.cols.set(index, prevMeta); requestPaint(); },
      redo: () => { sh.cols.set(index, { size: Math.round(max) }); requestPaint(); }
    });
  } else {
    const limit = Math.min(ur.c2 + 20, MAX_COLS - 1);
    for (let c = 0; c <= limit; c++) {
      const cell = sh.cells.get(key(index, c));
      if (!cell) continue;
      const info = displayValue(sh, index, c);
      if (!info.text) continue;
      meas.font = cellFontCss(cell.s, 1);
      const fs = (cell.s ? cell.s.fontSize || DEF.fontPt : DEF.fontPt) * (96 / 72);
      const lines = cell.s && cell.s.wrap ? Math.ceil(meas.measureText(info.text).width / Math.max(20, sh.cols.sizeOf(c) - 8)) : 1;
      const h = Math.max(DEF.rowH, lines * fs * 1.3 + 6);
      if (h > max) max = h;
    }
    max = clamp(max || DEF.rowH, 14, 420);
    const before = sh.rows.get(index);
    const prevMeta = before.size == null ? {} : { size: before.size };
    sh.rows.set(index, { size: Math.round(max) });
    pushHistory({
      label: 'AutoFit row',
      undo: () => { sh.rows.set(index, prevMeta); requestPaint(); },
      redo: () => { sh.rows.set(index, { size: Math.round(max) }); requestPaint(); }
    });
  }
  requestPaint();
}
function promptRowHeight() {
  const sh = activeSheet();
  const rows = selRows();
  const cur = sh.rows.get(rows[0]).size == null ? DEF.rowH : sh.rows.get(rows[0]).size;
  promptDialog('Row Height', 'Row height (points):', String(Math.round(cur * 0.75)), v => {
    const h = parseFloat(v);
    if (!isFinite(h) || h < 4) return 'Enter a height of at least 4 points.';
    setRowsHeightPx(rows, Math.round(h * 4 / 3));
  });
}
function promptColWidth() {
  const sh = activeSheet();
  const cols = selCols();
  const cur = sh.cols.get(cols[0]).size == null ? DEF.colW : sh.cols.get(cols[0]).size;
  promptDialog('Column Width', 'Column width (characters):', String((cur / 7).toFixed(2)), v => {
    const w = parseFloat(v);
    if (!isFinite(w) || w < 2) return 'Enter a width of at least 2 characters.';
    setColsWidthPx(cols, Math.round(w * 7));
  });
}
function setRowsHeightPx(rows, px) {
  const sh = activeSheet();
  const changes = rows.map(r => ({ r, before: sh.rows.get(r).size == null ? {} : { size: sh.rows.get(r).size }, after: { size: px } }));
  for (const ch of changes) sh.rows.set(ch.r, ch.after);
  pushHistory({
    label: 'Row height',
    undo() { for (const ch of changes) sh.rows.set(ch.r, ch.before); requestPaint(); },
    redo() { for (const ch of changes) sh.rows.set(ch.r, ch.after); requestPaint(); }
  });
  requestPaint(); Persistence.markDirty();
}
function setColsWidthPx(cols, px) {
  const sh = activeSheet();
  const changes = cols.map(c => ({ c, before: sh.cols.get(c).size == null ? {} : { size: sh.cols.get(c).size }, after: { size: px } }));
  for (const ch of changes) sh.cols.set(ch.c, ch.after);
  pushHistory({
    label: 'Column width',
    undo() { for (const ch of changes) sh.cols.set(ch.c, ch.before); requestPaint(); },
    redo() { for (const ch of changes) sh.cols.set(ch.c, ch.after); requestPaint(); }
  });
  requestPaint(); Persistence.markDirty();
}

function uniqueSheetName(base) {
  let name = base, i = 1;
  while (sheetByName(name)) { i++; name = base + i; }
  return name;
}

const SHEET_NAME_MAX = 30;
function validateSheetName(name) {
  if (!name || !name.trim()) return 'Sheet name cannot be empty.';
  if (name.length > SHEET_NAME_MAX) return 'Sheet names are limited to ' + SHEET_NAME_MAX + ' characters.';
  if (/[[\]:*?/\\]/.test(name)) return 'Sheet names cannot contain any of: [ ] : * ? / \\';
  if (/^'|'$/.test(name)) return 'Sheet names cannot start or end with an apostrophe.';
  return null;
}
function addSheet(afterId) {
  if (ecSheetsViewOnly()) return;
  if (WB.sheets.length >= 10) { toast('Workbooks are limited to 10 sheets', 'warn'); return; }
  const name = uniqueSheetName('Sheet' + (WB.sheets.length + 1));
  const sh = makeSheet(name);
  const idx = afterId ? WB.sheets.findIndex(s => s.id === afterId) + 1 : WB.sheets.length;
  const beforeOrder = WB.sheets.map(s => s.id), beforeActive = WB.activeSheetId;
  WB.sheets.splice(idx, 0, sh);
  const afterOrder = WB.sheets.map(s => s.id);
  pushHistory({
    label: 'New sheet',
    undo() { WB.sheets = WB.sheets.filter(s => s.id !== sh.id); WB.activeSheetId = beforeActive; rebuildAllDeps(); updateSheetTabBar(); setActiveSheet(beforeActive); },
    redo() { WB.sheets.splice(WB.sheets.findIndex(s => s.id === (afterOrder[afterOrder.indexOf(sh.id) - 1] || afterOrder[0])) + (afterOrder.indexOf(sh.id) === 0 ? 0 : 1), 0, sh); rebuildAllDeps(); updateSheetTabBar(); setActiveSheet(sh.id); }
  });
  setActiveSheet(sh.id);
  Persistence.markDirty();
  return sh;
}
function deleteSheetById(id) {
  if (ecSheetsViewOnly()) return;
  if (WB.sheets.length <= 1) { toast('A workbook must contain at least one sheet', 'warn'); return; }
  const sh = sheetById(id);
  if (!sh) return;
  confirmDialog('Delete Sheet', 'Delete sheet "' + sh.name + '"? You can restore it right after with Ctrl+Z.', () => {
    const idx = WB.sheets.findIndex(s => s.id === id);
    const beforeOrder = WB.sheets.slice(), beforeActive = WB.activeSheetId;
    WB.sheets.splice(idx, 1);
    const next = WB.sheets[Math.min(idx, WB.sheets.length - 1)];
    pushHistory({
      label: 'Delete sheet',
      undo() { WB.sheets = beforeOrder.slice(); rebuildAllDeps(); updateSheetTabBar(); setActiveSheet(beforeActive); },
      redo() { WB.sheets = WB.sheets.filter(s => s.id !== id); rebuildAllDeps(); updateSheetTabBar(); setActiveSheet(next.id); }
    });
    setActiveSheet(next.id);
    Persistence.markDirty();
  });
}
function renameSheetById(id, newName) {
  if (ecSheetsViewOnly()) return false;
  const sh = sheetById(id);
  if (!sh) return;
  const err = validateSheetName(newName);
  if (err) { toast(err, 'error'); return false; }
  const lower = newName.toLowerCase();
  if (WB.sheets.some(s => s.id !== id && s.name.toLowerCase() === lower)) { toast('A sheet with that name already exists', 'error'); return false; }
  const oldName = sh.name;
  if (oldName === newName) return true;
  for (const sheet of WB.sheets) {
    for (const [k, cell] of sheet.cells) {
      if (!cell.f) continue;
      const nf = renameSheetInFormula(cell.f, oldName, newName);
      if (nf !== cell.f) { cell.f = nf; cell.ast = undefined; cell.cv = undefined; try { cell.ast = parseFormula(nf); } catch (e) { cell.ast = null; } }
    }
  }
  sh.name = newName;
  for (const nk in WB.names) { if (WB.names[nk].sheetName === oldName) WB.names[nk].sheetName = newName; }
  rebuildAllDeps();
  updateSheetTabBar();
  updateNameBox();
  Persistence.markDirty();
  return true;
}
function renameSheetInFormula(src, oldName, newName) {
  try {
    const ast = parseFormula(src);
    let changed = false;
    walkAST(ast, n => {
      if ((n.t === 'ref' || n.t === 'range' || n.t === 'colrange' || n.t === 'rowrange') && n.sheet === oldName) { n.sheet = newName; changed = true; }
    });
    return changed ? ((src[0] === '=' ? '=' : '') + serializeAST(ast)) : src;
  } catch (e) { return src; }
}
function duplicateSheetById(id) {
  if (ecSheetsViewOnly()) return;
  const src = sheetById(id);
  if (!src) return;
  const snap = serializeSheet(src);
  snap.id = uid();
  snap.name = uniqueSheetName(src.name);
  snap.charts = deepClone(src.charts);
  const copy = deserializeSheet(snap);
  const idx = WB.sheets.findIndex(s => s.id === id) + 1;
  const before = WB.sheets.slice();
  WB.sheets.splice(idx, 0, copy);
  pushHistory({
    label: 'Duplicate sheet',
    undo() { WB.sheets = before.slice(); setActiveSheet(id); updateSheetTabBar(); },
    redo() { if (!sheetById(copy.id)) { WB.sheets.splice(idx, 0, copy); } setActiveSheet(copy.id); updateSheetTabBar(); }
  });
  setActiveSheet(copy.id);
  Persistence.markDirty();
}
function moveSheetDelta(id, delta) {
  if (ecSheetsViewOnly()) return;
  const idx = WB.sheets.findIndex(s => s.id === id);
  const ni = idx + delta;
  if (ni < 0 || ni >= WB.sheets.length) return;
  const before = WB.sheets.slice();
  const [sh] = WB.sheets.splice(idx, 1);
  WB.sheets.splice(ni, 0, sh);
  pushHistory({
    label: 'Move sheet',
    undo() { WB.sheets = before.slice(); updateSheetTabBar(); },
    redo() { const b2 = WB.sheets.slice(); const [s2] = WB.sheets.splice(WB.sheets.findIndex(s => s.id === id), 1); WB.sheets.splice(ni, 0, s2); updateSheetTabBar(); }
  });
  updateSheetTabBar();
  Persistence.markDirty();
}
function activeSheetTabEl() {
  return document.querySelector('.sheet-tab[data-sheet-id="' + WB.activeSheetId + '"]');
}
function renameActiveSheetFromRibbon() {
  const sh = activeSheet();
  const tab = activeSheetTabEl();
  if (sh && tab) beginTabRename(sh, tab);
}

function setSheetTabColor(id, c) {
  const sh = sheetById(id);
  if (!sh) return;
  sh.tabColor = (c === 'none' || !c) ? null : c;
  updateSheetTabBar();
  updateRibbonState();
  Persistence.markDirty();
}
function setActiveSheet(id) {
  if (Edit.active) commitEditor();
  const sh = sheetById(id);
  if (!sh) return;
  WB.activeSheetId = id;
  SEL.sheetId = id;
  SEL.ranges = [normalizeSelRange(0, 0, 0, 0)];
  SEL.active = { r: 0, c: 0 }; SEL.activeIdx = 0;
  Scroll.x = 0; Scroll.y = 0;
  cancelSmoothScroll();
  const ga = $('#grid-area');
  if (ga && !SmoothScroll.reduced) { ga.classList.remove('sheet-fade'); void ga.offsetWidth; ga.classList.add('sheet-fade'); }
  updateSheetTabBar();
  onSelectionChanged();
  renderChartsLayer();
  requestPaint();
  Persistence.markDirty();
}
function switchSheetDelta(d) {
  const vis = visibleSheets();
  if (!vis.length) return;
  const cur = vis.findIndex(s => s.id === WB.activeSheetId);
  if (cur < 0) { setActiveSheet((d > 0 ? vis[0] : vis[vis.length - 1]).id); return; }
  const ni = clamp(cur + d, 0, vis.length - 1);
  if (ni === cur) return;
  setActiveSheet(vis[ni].id);
}
function switchSheetEdge(toEnd) {
  const vis = visibleSheets();
  if (!vis.length) return;
  setActiveSheet((toEnd ? vis[vis.length - 1] : vis[0]).id);
}

function recalcWorkbook(evaluateAll) {
  if (evaluateAll || Calc.mode === 'manual') {
    markAllDirty();
    for (const sh of WB.sheets) {
      for (const [k, cell] of sh.cells) {
        if (!cell.f) continue;
        const [rs, cs] = k.split(',');
        getComputedCell(sh.id, +rs, +cs);
      }
    }
  }
  requestPaint();
  renderChartsLayer();
  updateStatusBar();
  toast('Workbook recalculated', 'success', 1200);
}

function detectRegionAround(r, c) {
  const sh = activeSheet();
  let r1 = r, r2 = r, c1 = c, c2 = c;
  const has = (rr, cc) => { const cell = sh.cells.get(key(rr, cc)); return cell && (cell.v != null || cell.f || cell.s); };
  while (r1 > 0 && (has(r1 - 1, c) || has(r1 - 1, c1) || has(r1 - 1, c2))) r1--;
  while (r2 < MAX_ROWS - 1 && (has(r2 + 1, c) || has(r2 + 1, c1) || has(r2 + 1, c2))) r2++;
  while (c1 > 0 && (has(r1, c1 - 1) || has(r, c1 - 1) || has(r2, c1 - 1))) c1--;
  while (c2 < MAX_COLS - 1 && (has(r1, c2 + 1) || has(r, c2 + 1) || has(r2, c2 + 1))) c2++;
  return { r1, c1, r2, c2 };
}
function sortRange(rg, keys, opts) {

  const sh = activeSheet();
  const dataR1 = rg.r1 + (opts.header ? 1 : 0);
  if (rg.r2 <= dataR1) { toast('Nothing to sort', 'warn'); return; }
  const before = snapshotSheet(sh);
  const rows = [];
  for (let r = dataR1; r <= rg.r2; r++) {
    const rowData = [];
    for (let c = rg.c1; c <= rg.c2; c++) {
      const cell = sh.cells.get(key(r, c));
      rowData.push(cell ? { v: cell.v, f: cell.f, s: cell.s } : null);
    }
    rows.push({ r, data: rowData });
  }
  const keyVal = (row, colIdx) => {
    const idx = colIdx - rg.c1;
    const d = row.data[idx];
    if (!d) return null;
    if (d.f) { const v = getComputedCell(sh.id, row.r, colIdx); return v; }
    return d.v;
  };
  rows.sort((A, B) => {
    for (const k of keys) {
      let a = keyVal(A, k.col), b = keyVal(B, k.col);
      if (isErr(a)) a = null; if (isErr(b)) b = null;
      let res;
      const aEmpty = a == null || a === '', bEmpty = b == null || b === '';
      if (aEmpty && bEmpty) res = 0;
      else if (aEmpty) res = 1;
      else if (bEmpty) res = -1;
      else {
        const an = typeof a === 'number' ? a : (typeof a === 'string' && a.trim() !== '' && !isNaN(Number(a)) ? Number(a) : null);
        const bn = typeof b === 'number' ? b : (typeof b === 'string' && b.trim() !== '' && !isNaN(Number(b)) ? Number(b) : null);
        if (an != null && bn != null) res = cmpNum(an, bn);
        else res = String(a).toLowerCase() < String(b).toLowerCase() ? -1 : String(a).toLowerCase() > String(b).toLowerCase() ? 1 : 0;
      }
      if (res !== 0) return k.desc ? -res : res;
    }
    return A.r - B.r;
  });

  let i = 0;
  for (let r = dataR1; r <= rg.r2; r++, i++) {
    for (let c = rg.c1; c <= rg.c2; c++) {
      const d = rows[i].data[c - rg.c1];
      writeCell(sh, r, c, d ? { v: d.v, f: d.f, s: d.s } : { v: null, f: null, s: null });
    }
  }

  if (sh.notes && sh.notes.size) {
    const perm = new Map();
    let j = 0;
    for (let r = dataR1; r <= rg.r2; r++, j++) perm.set(rows[j].r, r);
    const nn = new Map();
    for (const [k, note] of sh.notes) {
      const sep = k.indexOf(',');
      const r = +k.slice(0, sep), c = +k.slice(sep + 1);
      if (r >= dataR1 && r <= rg.r2 && c >= rg.c1 && c <= rg.c2 && perm.has(r)) nn.set(key(perm.get(r), c), note);
      else nn.set(k, note);
    }
    sh.notes = nn;
  }
  const after = snapshotSheet(sh);
  pushHistory({ label: 'Sort', undo: () => restoreSheet(sh, before), redo: () => restoreSheet(sh, after) });
  requestPaint(); updateStatusBar(); updateFormulaBar(); Persistence.markDirty();
}
function quickSort(desc) {
  const sh = activeSheet();
  const rg = activeSelRange();
  let region;
  if (SEL.ranges.length === 1 && rg.r2 > rg.r1 && rg.c2 > rg.c1 && !isColSelection(rg) && !isRowSelection(rg)) region = rg;
  else region = detectRegionAround(SEL.active.r, SEL.active.c);
  if (region.r2 - region.r1 < 1) { toast('Nothing to sort', 'warn'); return; }

  const firstCell = sh.cells.get(key(region.r1, SEL.active.c));
  const secondCell = sh.cells.get(key(region.r1 + 1, SEL.active.c));
  const header = firstCell && secondCell && typeof firstCell.v === 'string' && typeof secondCell.v === 'number';
  sortRange(region, [{ col: SEL.active.c, desc }], { header });
}
function parseRangeText(txt) {
  try {
    let sheetName = null, ref = txt;
    const bang = txt.lastIndexOf('!');
    if (bang > 0) { sheetName = txt.slice(0, bang).replace(/^'|'$/g, ''); ref = txt.slice(bang + 1); }
    const parts = ref.split(':');
    if (parts.length === 1) { const a = parseAddr(parts[0]); return a ? { r1: a.r, c1: a.c, r2: a.r, c2: a.c } : null; }
    if (parts.length === 2) {
      if (/^[A-Za-z]{1,3}$/.test(parts[0]) && /^[A-Za-z]{1,3}$/.test(parts[1])) return { r1: 0, c1: colIndex(parts[0]), r2: MAX_ROWS - 1, c2: colIndex(parts[1]) };
      const a = parseAddr(parts[0]), b = parseAddr(parts[1]);
      if (a && b) return normRange(a.r, a.c, b.r, b.c);
    }
    return null;
  } catch (e) { return null; }
}

const CELL_STYLES = [
  { name: 'Normal', style: {} },
  { name: 'Good', style: { backgroundColor: '#e2efda', color: '#375623' } },
  { name: 'Bad', style: { backgroundColor: '#fce4e4', color: '#9c0006' } },
  { name: 'Neutral', style: { backgroundColor: '#ffefc0', color: '#9c6500' } },
  { name: 'Input', style: { backgroundColor: '#fffbe6', border: { t: { style: 'thin', color: '#a6a6a6' }, b: { style: 'thin', color: '#a6a6a6' }, l: { style: 'thin', color: '#a6a6a6' }, r: { style: 'thin', color: '#a6a6a6' } } } },
  { name: 'Output', style: { backgroundColor: '#375623', color: '#ffffff', bold: true } },
  { name: 'Heading 1', style: { bold: true, fontSize: 14, color: '#1c5233', border: { b: { style: 'medium', color: '#217346' } } } },
  { name: 'Heading 2', style: { bold: true, fontSize: 12, color: '#3b3a39', border: { b: { style: 'thin', color: '#8a8886' } } } },
  { name: 'Total', style: { bold: true, border: { t: { style: 'double', color: '#217346' }, b: { style: 'thin', color: '#217346' } } } },
  { name: 'Warning', style: { backgroundColor: '#fff2cc', color: '#7f6000', bold: true } },
  { name: 'Note', style: { italic: true, color: '#605e5c', backgroundColor: '#f3f2f1' } },
  { name: 'Currency', style: { numberFormat: '"$"#,##0.00', numFmtCat: 'currency' } }
];
const CELL_STYLE_RESET = { fontFamily: DEF.fontFamily, fontSize: DEF.fontPt, bold: false, italic: false, underline: 0, strike: false, color: null, backgroundColor: null, halign: null, valign: null, wrap: false, numberFormat: null, numFmtCat: null, decimals: null, indent: 0, border: null };
const CELL_STYLE_FOLLOWING_KEYS = ['fontFamily', 'fontSize', 'bold', 'italic', 'underline', 'strike', 'numberFormat', 'numFmtCat', 'decimals'];
function cellStyleContentPatch(presetStyle) {
  const patch = deepClone(CELL_STYLE_RESET);
  if (presetStyle) for (const k of CELL_STYLE_FOLLOWING_KEYS) if (k in presetStyle) patch[k] = deepClone(presetStyle[k]);
  return patch;
}
function applyCellStylePreset(preset) {
  // First row is the styled top bar; below it, font/number-format follow, color/fill/borders do not.
  const topPatch = Object.assign(deepClone(CELL_STYLE_RESET), preset.style && Object.keys(preset.style).length ? deepClone(preset.style) : {});
  const contentPatch = cellStyleContentPatch(preset.style);
  const sh = activeSheet();
  const changes = [];
  const seen = new Set();
  let ur = null;
  for (const rg0 of SEL.ranges) {
    let r1 = rg0.r1, c1 = rg0.c1, r2 = rg0.r2, c2 = rg0.c2;
    if (isRowSelection(rg0) || isColSelection(rg0)) {
      if (!ur) ur = usedRange(sh);
      if (isRowSelection(rg0)) c2 = Math.min(c2, ur.c2);
      if (isColSelection(rg0)) r2 = Math.min(r2, ur.r2);
      if (r1 > r2 || c1 > c2) continue;
    }
    const h = r2 - r1, w = c2 - c1;
    if (h * w > 2e6 && SEL.ranges.length > 1) continue;
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        const k = key(r, c);
        if (seen.has(k)) continue;
        seen.add(k);
        const patch = r === r1 ? topPatch : contentPatch;
        const prev = sh.cells.get(k);
        const baseStyle = prev && prev.s ? Object.assign({}, prev.s) : {};
        const merged = Object.assign(baseStyle, patch);
        if (patch.numberFormat === null) merged.numberFormat = null;
        const newStyle = normStyle(merged);
        const prevSnap = prev ? snapOf(prev) : null;
        writeCell(sh, r, c, { s: newStyle });
        const nowC = sh.cells.get(k);
        changes.push({ sh, r, c, before: prevSnap, after: nowC ? snapOf(nowC) : null });
      }
    }
  }
  if (changes.length) {
    pushHistory({
      label: 'Cell style: ' + preset.name,
      undo() { for (const ch of changes) writeCell(ch.sh, ch.r, ch.c, ch.before || { v: null, f: null, s: null }); },
      redo() { for (const ch of changes) writeCell(ch.sh, ch.r, ch.c, ch.after || { v: null, f: null, s: null }); }
    });
  }
  updateRibbonState();
  renderChartsLayer();
  requestPaint();
  Persistence.markDirty();
}

let _activeCellStyleName = null;
let _styleGalleryMenu = null;
function markActiveCellStyle(name) {
  _activeCellStyleName = name;
  const nodes = new Set(document.querySelectorAll('.style-thumb[data-name], .style-gallery-card[data-name]'));
  if (_styleGalleryMenu) _styleGalleryMenu.querySelectorAll('.style-gallery-card[data-name]').forEach(x => nodes.add(x));
  nodes.forEach(x => {
    x.classList.toggle('active', !!name && x.dataset.name === name);
  });
}
const CELL_STYLE_EXPECTED = CELL_STYLES.map(p => ({ name: p.name, style: normStyle(Object.assign({}, CELL_STYLE_RESET, deepClone(p.style || {}))) }));
const CELL_STYLE_CONTENT_EXPECTED = CELL_STYLES.map(p => ({ name: p.name, style: normStyle(cellStyleContentPatch(p.style || {})) }));
function cellStyleMatchesPreset(cellStyle, expected) {
  const a = normStyle(cellStyle || {});
  const keys = ['fontFamily', 'fontSize', 'bold', 'italic', 'underline', 'strike', 'color', 'backgroundColor', 'halign', 'valign', 'wrap', 'numberFormat', 'numFmtCat', 'decimals', 'indent'];
  for (const k of keys) {
    let va = a[k], vb = expected[k];
    if (typeof va === 'string') va = va.toLowerCase();
    if (typeof vb === 'string') vb = vb.toLowerCase();
    if (va !== vb) return false;
  }
  const ba = a.border, bb = expected.border;
  for (const side of ['t', 'r', 'b', 'l']) {
    const sa = ba ? ba[side] : null;
    const sb = bb ? bb[side] : null;
    if (!sa || !sb) { if (sa || sb) return false; continue; }
    if (sa.style !== sb.style) return false;
    if (String(sa.color || '').toLowerCase() !== String(sb.color || '').toLowerCase()) return false;
  }
  return true;
}
function syncActiveCellStyle() {
  try {
    const sh = activeSheet();
    if (!sh || !SEL.active) return;
    const cell = sh.cells.get(key(SEL.active.r, SEL.active.c));
    const rgAll = SEL.ranges || [];
    let rg = rgAll[SEL.activeIdx] || rgAll[0];
    if (!rg || SEL.active.r < rg.r1 || SEL.active.r > rg.r2 || SEL.active.c < rg.c1 || SEL.active.c > rg.c2) {
      rg = rgAll.find(x => SEL.active.r >= x.r1 && SEL.active.r <= x.r2 && SEL.active.c >= x.c1 && SEL.active.c <= x.c2) || { r1: SEL.active.r, r2: SEL.active.r, c1: SEL.active.c, c2: SEL.active.c };
    }
    const cs = cell && cell.s ? cell.s : null;
    let found = null;
    if (SEL.active.r === rg.r1) {
      found = CELL_STYLE_EXPECTED.find(p => cellStyleMatchesPreset(cs, p.style)) || null;
    } else {
      const normal = CELL_STYLE_EXPECTED.find(p => p.name === 'Normal');
      if (normal && cellStyleMatchesPreset(cs, normal.style)) {
        found = normal;
      } else {
        const contentMatches = CELL_STYLE_CONTENT_EXPECTED.filter(p => p.name !== 'Normal' && cellStyleMatchesPreset(cs, p.style));
        found = contentMatches.length === 1 ? contentMatches[0] : null;
      }
    }
    markActiveCellStyle(found ? found.name : null);
  } catch (e) {}
}
function styleBorderSide(b) {
  if (!b) return '';
  const map = { thin: ['1px', 'solid'], medium: ['2px', 'solid'], thick: ['3px', 'solid'], double: ['3px', 'double'], dashed: ['1px', 'dashed'], dotted: ['1px', 'dotted'], hair: ['1px', 'solid'] };
  const m = map[b.style] || ['1px', 'solid'];
  return m[0] + ' ' + m[1] + ' ' + (b.color || '#000000');
}
function buildCellStylePreview(preset) {
  const wrap = el('<div class="st-preview"></div>');
  const st = preset.style || {};
  const sampleTexts = st.numberFormat && /currency|\$/.test(st.numberFormat) ? ['$1,234', '$56.00', '$7.99'] : ['Abc', '123', 'X9'];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const cell = el('<div class="st-cell"></div>');
      if (r === 0) {
        cell.classList.add('st-hot');
        cell.textContent = sampleTexts[c];
        if (st.backgroundColor) cell.style.background = st.backgroundColor;
        if (st.color) cell.style.color = st.color;
        if (st.bold) cell.style.fontWeight = '700';
        if (st.italic) cell.style.fontStyle = 'italic';
        if (st.fontSize) cell.style.fontSize = '7px';
        if (st.border) {
          if (st.border.t) cell.style.borderTop = styleBorderSide(st.border.t);
          if (st.border.b) cell.style.borderBottom = styleBorderSide(st.border.b);
          if (st.border.l) cell.style.borderLeft = styleBorderSide(st.border.l);
          if (st.border.r) cell.style.borderRight = styleBorderSide(st.border.r);
        }
      }
      wrap.appendChild(cell);
    }
  }
  return wrap;
}
function buildStyleThumb(preset, idx) {
  const b = el('<button class="style-thumb" type="button" data-name="' + escapeHtml(preset.name) + '" title="' + escapeHtml(preset.name) + '"></button>');
  b.appendChild(buildCellStylePreview(preset));
  b.addEventListener('click', () => { applyCellStylePreset(preset); });
  return b;
}
function buildStyleGalleryMenu() {
  const menu = el('<div class="ms-dropdown-menu style-gallery-menu"></div>');
  _styleGalleryMenu = menu;
  const header = el('<div class="style-gallery-header">All Cell Styles</div>');
  menu.appendChild(header);
  const grid = el('<div class="style-gallery-grid"></div>');
  CELL_STYLES.forEach((p, i) => {
    const card = el('<button class="style-gallery-card" type="button" data-name="' + escapeHtml(p.name) + '" title="' + escapeHtml(p.name) + '"></button>');
    const thumb = el('<div class="style-thumb style-thumb-lg"></div>');
    thumb.appendChild(buildCellStylePreview(p));
    const label = el('<div class="style-gallery-label">' + escapeHtml(p.name) + '</div>');
    card.appendChild(thumb);
    card.appendChild(label);
    card.addEventListener('click', e => {
      e.stopPropagation();
      applyCellStylePreset(p);
      closeMsMenus();
    });
    grid.appendChild(card);
  });
  menu.appendChild(grid);
  return menu;
}

const CHART_TYPES = [
  { id: 'column', name: 'Column', icon: 'chartCol', hint: 'Compare values across categories' },
  { id: 'bar', name: 'Bar', icon: 'chartBar', hint: 'Compare values across long labels' },
  { id: 'line', name: 'Line', icon: 'chartLine', hint: 'Track change over time' },
  { id: 'pie', name: 'Pie', icon: 'chartPie', hint: 'Show parts of a whole' },
  { id: 'scatter', name: 'Scatter', icon: 'chartScatter', hint: 'Plot two numeric columns' }
];

function chartColorAt(chart, si) {
  return (chart && Array.isArray(chart.colors) && chart.colors[si]) || SERIES_COLORS[si % SERIES_COLORS.length];
}
function seriesNameAt(chart, si, fallback) {
  return (chart && Array.isArray(chart.seriesNames) && chart.seriesNames[si]) || fallback;
}

function chartOrderOf(chart, n) {

  if (!chart || !Array.isArray(chart.seriesOrder) || chart.seriesOrder.length !== n) return null;
  const o = chart.seriesOrder;
  for (const ix of o) if (!Number.isInteger(ix) || ix < 0 || ix >= n) return null;
  return o;
}
function chartMetaIndex(chart, di, n) {

  const o = chartOrderOf(chart, n);
  return o ? o[di] : di;
}
function seriesTypeAt(chart, si) {
  const t = chart && Array.isArray(chart.seriesTypes) ? chart.seriesTypes[si] : null;
  return (t === 'column' || t === 'line') ? t : null;
}
function chartEffTypes(chart, data) {

  const n = data.series.length;
  const base = chart.type === 'bar' ? 'bar' : (chart.type === 'line' ? 'line' : 'column');
  if (base === 'pie' || base === 'scatter') return data.series.map(() => base);
  const out = [];
  for (let di = 0; di < n; di++) {
    const st = seriesTypeAt(chart, chartMetaIndex(chart, di, n));
    out.push(st === 'line' ? 'line' : base);
  }
  return out;
}
function chartExtractData(chart) {

  const parsed = parseRangeText(chart.range);
  const out = { categories: [], series: [] };
  if (!parsed) return out;
  const sid = chart.sheetId || WB.activeSheetId;
  const sh = sheetById(sid) || activeSheet();
  const h = parsed.r2 - parsed.r1 + 1, w = parsed.c2 - parsed.c1 + 1;
  if (h * w > 250000) return out;
  const val = (r, c) => {
    const cell = sh.cells.get(key(r, c));
    if (!cell) return null;
    return cell.f ? getComputedCell(sh.id, r, c) : cell.v;
  };
  const fmt = (r, c) => { const cell = sh.cells.get(key(r, c)); return cell && cell.s && cell.s.numberFormat ? cell.s.numberFormat : null; };
  const seriesInRows = !!chart.seriesInRows;
  if (!seriesInRows && w === 1 && h > 0) {

    const values = [], fmts = [];
    for (let r = parsed.r1; r <= parsed.r2; r++) { const v = val(r, parsed.c1); values.push(typeof v === 'number' ? v : 0); fmts.push(fmt(r, parsed.c1)); }
    out.series.push({ name: chart.title || 'Series 1', values, fmts });
    for (let r = parsed.r1; r <= parsed.r2; r++) out.categories.push(r - parsed.r1 + 1);
    return out;
  }
  if (seriesInRows && h === 1 && w > 0) {
    const values = [], fmts = [];
    for (let c = parsed.c1; c <= parsed.c2; c++) { const v = val(parsed.r1, c); values.push(typeof v === 'number' ? v : 0); fmts.push(fmt(parsed.r1, c)); }
    out.series.push({ name: chart.title || 'Series 1', values, fmts });
    for (let c = parsed.c1; c <= parsed.c2; c++) out.categories.push(c - parsed.c1 + 1);
    return out;
  }
  if (!seriesInRows) {
    const hasHeader = w > 1 && h > 1 && typeof val(parsed.r1, parsed.c1 + 1) === 'string';
    const hasCats = h > 1;
    if (hasCats) for (let r = parsed.r1 + (hasHeader ? 1 : 0); r <= parsed.r2; r++) out.categories.push(val(r, parsed.c1));
    for (let c = parsed.c1 + (hasCats ? 1 : 0); c <= parsed.c2; c++) {
      const name = hasHeader ? String(val(parsed.r1, c) == null ? 'Series ' + (out.series.length + 1) : val(parsed.r1, c)) : 'Series ' + (out.series.length + 1);
      const values = [], fmts = [];
      for (let r = parsed.r1 + (hasHeader ? 1 : 0); r <= parsed.r2; r++) {
        const v = val(r, c);
        values.push(typeof v === 'number' ? v : 0);
        fmts.push(fmt(r, c));
      }
      out.series.push({ name, values, fmts });
    }
  } else {
    const hasHeader = h > 1 && w > 1 && typeof val(parsed.r1 + 1, parsed.c1) === 'string';
    const hasCats = w > 1;
    if (hasCats) for (let c = parsed.c1 + (hasHeader ? 1 : 0); c <= parsed.c2; c++) out.categories.push(val(parsed.r1, c));
    for (let r = parsed.r1 + (hasCats ? 1 : 0); r <= parsed.r2; r++) {
      const name = hasHeader ? String(val(r, parsed.c1) == null ? 'Series ' + (out.series.length + 1) : val(r, parsed.c1)) : 'Series ' + (out.series.length + 1);
      const values = [], fmts = [];
      for (let c = parsed.c1 + (hasCats ? 1 : 0); c <= parsed.c2; c++) {
        const v = val(r, c);
        values.push(typeof v === 'number' ? v : 0);
        fmts.push(fmt(r, c));
      }
      out.series.push({ name, values, fmts });
    }
  }

  const ord = chartOrderOf(chart, out.series.length);
  if (ord) out.series = ord.map(ix => out.series[ix]);
  return out;
}

const ChartSeen = { ids: new Set() };
function renderChartsLayer() {
  const layer = $('#chart-layer');
  if (!layer) return;
  layer.innerHTML = '';
  const sh = activeSheet();
  const L = R.layout || computeLayout();
  if (!L) return;
  for (const chart of sh.charts) {
    const frame = el('<div class="chart-frame" data-cid="' + chart.id + '" role="img" aria-label="Chart: ' + escapeHtml(chart.title || chart.type) + '" tabindex="0">' +
      '<div class="chart-head"><span class="chart-title">' + escapeHtml(chart.title || (CHART_TYPES.find(t => t.id === chart.type) || {}).name || 'Chart') + '</span>' +
      '<button class="iconbtn" data-act="edit" title="Edit chart" aria-label="Edit chart">' + icon('pencil') + '</button>' +
      '<button class="iconbtn" data-act="del" title="Delete chart" aria-label="Delete chart">' + icon('trash') + '</button></div>' +
      '<div class="chart-canvas-wrap"><canvas></canvas></div><div class="chart-resize" title="Resize"></div></div>');
    const w = chart.w * VIEW.zoom, h = chart.h * VIEW.zoom;
    const x = L.gridX + L.frzW + (chart.x - sumFrozen(sh.cols, L.frzC) - Scroll.x) * VIEW.zoom;
    const y = L.gridY + L.frzH + (chart.y - sumFrozen(sh.rows, L.frzR) - Scroll.y) * VIEW.zoom;
    frame.style.width = w + 'px';
    frame.style.height = h + 'px';
    frame.style.left = x + 'px';
    frame.style.top = y + 'px';
    if (ChartSeen.ids.has(chart.id) || SmoothScroll.reduced) frame.style.animation = 'none';
    else {
      frame.classList.add('ch-enter');
      ChartSeen.ids.add(chart.id);
    }
    layer.appendChild(frame);
    drawChartCanvas(chart, frame.querySelector('canvas'));
    attachChartEvents(chart, frame);
  }
}
function drawChartCanvas(chart, canvas) {
  const wrap = canvas.parentElement;
  const w = wrap.clientWidth || chart.w * VIEW.zoom, h = wrap.clientHeight || chart.h * VIEW.zoom;
  const dpr = R.dpr;
  canvas.width = Math.max(10, w * dpr);
  canvas.height = Math.max(10, h * dpr);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  paintChart(ctx, w, h, chart);
}

function paintChart(ctx, w, h, chart) {
  const data = chartExtractData(chart);
  try {
    if (chart.type === 'pie') drawPieChart(ctx, w, h, data, chart);
    else if (chart.type === 'bar') drawBarChart(ctx, w, h, data, chart, true);
    else if (chart.type === 'line') drawLineChart(ctx, w, h, data, chart);
    else if (chart.type === 'scatter') drawScatterChart(ctx, w, h, data, chart);
    else drawBarChart(ctx, w, h, data, chart, false);
  } catch (e) { console.error('chart draw', e); }
  if (!data.series.length) {
    ctx.fillStyle = '#8a8886';
    ctx.font = '12px "Segoe UI"';
    ctx.textAlign = 'center';
    ctx.fillText('No data — edit the chart to choose a range', w / 2, h / 2);
  }
}

function chartTitlePads(chart) {
  const t = chart && chart.axisTitles;
  return { padL: (t && t.y) ? 18 : 0, padB: (t && t.x) ? 16 : 0 };
}
function drawAxisTitles(ctx, chart, padL, padT, padB, plotW, plotH) {
  const t = chart && chart.axisTitles;
  if (!t || (!t.x && !t.y)) return;
  ctx.fillStyle = '#323130';
  ctx.font = '11px "Segoe UI"';
  if (t.x) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(t.x, padL + plotW / 2, padT + plotH + 24);
  }
  if (t.y) {
    ctx.save();
    ctx.translate(14, padT + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(t.y, 0, 0);
    ctx.restore();
  }
}
function chartLabelFmt(v) { return typeof v === 'number' ? generalNum(Math.round(v * 100) / 100) : String(v); }

function chartLabelFor(chart, s, i, v) {
  let fmt = chart && chart.labelFmt ? String(chart.labelFmt) : null;
  if (!fmt && s && s.fmts && s.fmts[i]) fmt = s.fmts[i];
  if (fmt && fmt !== 'General' && typeof v === 'number') {
    try { const t = formatValue(v, fmt); if (t) return t; } catch (e) {  }
  }
  return chartLabelFmt(v);
}

function drawLinePointLabel(ctx, chart, label, x, y) {
  const pos = chart.labelPos || 'out';
  ctx.fillStyle = pos === 'out' ? '#323130' : '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = pos === 'out' ? 'bottom' : pos === 'in' ? 'top' : 'middle';
  ctx.fillText(label, x, pos === 'out' ? y - 5 : pos === 'in' ? y + 5 : y);
}
function niceTicks(min, max, count) {
  if (min === max) { if (min === 0) { max = 1; } else { min -= 1; max += 1; } }
  const span = max - min;
  const step0 = span / Math.max(1, count);
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  let step = mag;
  for (const m of [1, 2, 2.5, 5, 10]) { if (step0 <= m * mag) { step = m * mag; break; } }
  const t0 = Math.floor(min / step) * step;
  const ticks = [];
  for (let t = t0; t <= max + step * 0.5; t += step) ticks.push(Math.round(t * 1e9) / 1e9);
  return ticks;
}
function chartAxes(ctx, w, h, data, horizontal) {

  const all = [];
  data.series.forEach(s => all.push(...s.values));
  let max = all.length ? Math.max(...all, 0) : 1;
  let min = all.length ? Math.min(...all, 0) : 0;
  const ticks = niceTicks(min, max, 5);
  return ticks;
}
function drawBarChart(ctx, w, h, data, chart, horizontal) {
  const tp = chartTitlePads(chart);
  const showLbl = !!chart.dataLabels;
  if (horizontal) {

    const padL = 70 + tp.padL, padR = 14, padT = 10, padB = 42 + tp.padB;
    const plotW = w - padL - padR, plotH = h - padT - padB;
    if (plotW <= 10 || plotH <= 10) return;
    const ticks = chartAxes(ctx, w, h, data, horizontal);
    const vmin = ticks[0], vmax = ticks[ticks.length - 1];
    const catCount = Math.max(1, (data.categories.length || (data.series[0] ? data.series[0].values.length : 1)));
    const groupH = plotH / catCount;
    const vx = v => padL + ((v - vmin) / (vmax - vmin || 1)) * plotW;
    ctx.strokeStyle = '#e8eaed'; ctx.fillStyle = '#605e5c'; ctx.font = '10px "Segoe UI"'; ctx.lineWidth = 1;
    for (const t of ticks) {
      const x = Math.round(vx(t)) + 0.5;
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + plotH); ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(generalNum(t), x, padT + plotH + 6);
    }

    const effT = chartEffTypes(chart, data);
    const barIdxs = [], lineIdxs = [];
    effT.forEach((t, di) => (t === 'line' ? lineIdxs : barIdxs).push(di));
    const bCount = Math.max(1, barIdxs.length);
    const barH = Math.max(2, Math.min(40, (groupH * 0.7) / bCount));
    barIdxs.forEach((di, slot) => {
      const s = data.series[di];
      ctx.fillStyle = chartColorAt(chart, chartMetaIndex(chart, di, data.series.length));
      s.values.forEach((v, i) => {
        const y0 = padT + groupH * i + (groupH - barH * bCount) / 2 + slot * barH;
        const x1 = vx(Math.max(vmin, Math.min(vmax, v)));
        const xz = vx(Math.max(vmin, Math.min(vmax, 0)));
        ctx.fillRect(Math.min(x1, xz), y0, Math.max(0, Math.abs(xz - x1)), barH - 1);
        if (showLbl && catCount * bCount <= 60) {
          ctx.font = '9px "Segoe UI"'; ctx.textBaseline = 'middle';
          const label = chartLabelFor(chart, s, i, v);
          const pos = chart.labelPos || 'out';
          const cy = y0 + (barH - 1) / 2;
          if (pos === 'ctr' && x1 - padL > 26) {
            ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
            ctx.fillText(label, (padL + x1) / 2, cy);
          } else if (pos === 'in' && x1 - padL > 30) {
            ctx.textAlign = 'right'; ctx.fillStyle = '#ffffff';
            ctx.fillText(label, x1 - 4, cy);
          } else if (x1 + 4 + ctx.measureText(label).width <= w - padR - 2) {
            ctx.textAlign = 'left'; ctx.fillStyle = '#323130';
            ctx.fillText(label, x1 + 4, cy);
          } else if (x1 - padL > 34) {
            ctx.textAlign = 'right'; ctx.fillStyle = '#ffffff';
            ctx.fillText(label, x1 - 4, cy);
          }
          ctx.fillStyle = chartColorAt(chart, chartMetaIndex(chart, di, data.series.length));
        }
      });
    });

    if (lineIdxs.length) {
      lineIdxs.forEach(di => {
        const s = data.series[di];
        const color = chartColorAt(chart, chartMetaIndex(chart, di, data.series.length));
        ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2;
        const ly = i => padT + groupH * i + groupH / 2;
        ctx.beginPath();
        s.values.forEach((v, i) => { const x = vx(v), y = ly(i); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        ctx.stroke();
        s.values.forEach((v, i) => { ctx.beginPath(); ctx.arc(vx(v), ly(i), 2.5, 0, Math.PI * 2); ctx.fill(); });
        if (showLbl && catCount <= 25) {
          ctx.font = '9px "Segoe UI"';
          s.values.forEach((v, i) => drawLinePointLabel(ctx, chart, chartLabelFor(chart, s, i, v), vx(v), ly(i)));
        }
      });
    }
    const cats = data.categories.length ? data.categories : (data.series[0] ? data.series[0].values.map((_, i) => i + 1) : []);
    const skipY = Math.ceil(cats.length * 14 / plotH);
    cats.forEach((cv, i) => {
      if (i % Math.max(1, skipY) !== 0) return;
      ctx.fillStyle = '#605e5c'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      let label = String(cv == null ? '' : cv);
      ctx.fillText(label.length > 9 ? label.slice(0, 8) + '…' : label, padL - 6, padT + groupH * i + groupH / 2);
    });
    ctx.strokeStyle = '#a19f9d';
    ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + plotH); ctx.stroke();
    drawAxisTitles(ctx, chart, padL, padT, padB, plotW, plotH);
    drawLegend(ctx, w, h, data, chart);
    return;
  }
  const padL = 46 + tp.padL, padR = 12, padT = 10, padB = 42 + tp.padB;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  if (plotW <= 10 || plotH <= 10) return;
  const ticks = chartAxes(ctx, w, h, data, horizontal);
  const vmin = ticks[0], vmax = ticks[ticks.length - 1];
  const catCount = Math.max(1, (data.categories.length || (data.series[0] ? data.series[0].values.length : 1)));

  ctx.strokeStyle = '#e8eaed'; ctx.fillStyle = '#605e5c'; ctx.font = '10px "Segoe UI"'; ctx.lineWidth = 1;
  const vy = v => padT + plotH - ((v - vmin) / (vmax - vmin || 1)) * plotH;
  for (const t of ticks) {
    const y = Math.round(vy(t)) + 0.5;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText(generalNum(t), padL - 6, y);
  }

  const effT = chartEffTypes(chart, data);
  const barIdxs = [], lineIdxs = [];
  effT.forEach((t, di) => (t === 'line' ? lineIdxs : barIdxs).push(di));
  const sCount = Math.max(1, barIdxs.length);
  const groupW = plotW / catCount;
  const barW = Math.max(2, Math.min(40, (groupW * 0.7) / sCount));
  barIdxs.forEach((di, slot) => {
    const s = data.series[di];
    ctx.fillStyle = chartColorAt(chart, chartMetaIndex(chart, di, data.series.length));
    s.values.forEach((v, i) => {
      const x0 = padL + groupW * i + (groupW - barW * sCount) / 2 + slot * barW;
      const y0 = vy(Math.max(vmin, Math.min(vmax, v)));
      const yz = vy(Math.max(vmin, Math.min(vmax, 0)));
      ctx.fillRect(x0, Math.min(y0, yz), barW - 1, Math.max(0, Math.abs(yz - y0)));
      if (showLbl && catCount * sCount <= 60) {
        ctx.font = '9px "Segoe UI"'; ctx.textAlign = 'center';
        const label = chartLabelFor(chart, s, i, v);
        const pos = chart.labelPos || 'out';
        const bx = x0 + (barW - 1) / 2;
        const barH0 = padT + plotH - y0;
        if (pos === 'ctr' && barH0 > 12) {
          ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
          ctx.fillText(label, bx, (y0 + padT + plotH) / 2);
        } else if (pos === 'in' && barH0 > 14) {
          ctx.textBaseline = 'top'; ctx.fillStyle = '#ffffff';
          ctx.fillText(label, bx, y0 + 3);
        } else {
          ctx.textBaseline = 'bottom'; ctx.fillStyle = '#323130';
          ctx.fillText(label, bx, y0 - 2);
        }
        ctx.fillStyle = chartColorAt(chart, chartMetaIndex(chart, di, data.series.length));
      }
    });
  });

  if (lineIdxs.length) {
    lineIdxs.forEach(di => {
      const s = data.series[di];
      const color = chartColorAt(chart, chartMetaIndex(chart, di, data.series.length));
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2;
      const lx = i => padL + groupW * i + groupW / 2;
      ctx.beginPath();
      s.values.forEach((v, i) => { const x = lx(i), y = vy(v); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.stroke();
      s.values.forEach((v, i) => { ctx.beginPath(); ctx.arc(lx(i), vy(v), 2.5, 0, Math.PI * 2); ctx.fill(); });
      if (showLbl && catCount <= 25) {
        ctx.font = '9px "Segoe UI"';
        s.values.forEach((v, i) => drawLinePointLabel(ctx, chart, chartLabelFor(chart, s, i, v), lx(i), vy(v)));
      }
    });
  }

  ctx.fillStyle = '#605e5c';
  const cats = data.categories.length ? data.categories : (data.series[0] ? data.series[0].values.map((_, i) => i + 1) : []);
  const skip = Math.ceil(cats.length * (ctx.measureText('W').width * 8) / plotW);
  cats.forEach((cv, i) => {
    if (i % Math.max(1, skip) !== 0) return;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.save();
    ctx.translate(padL + groupW * i + groupW / 2, padT + plotH + 6);
    const label = String(cv == null ? '' : cv);
    ctx.fillText(label.length > 9 ? label.slice(0, 8) + '…' : label, 0, 0);
    ctx.restore();
  });

  ctx.strokeStyle = '#a19f9d';
  ctx.beginPath(); ctx.moveTo(padL, padT + plotH); ctx.lineTo(padL + plotW, padT + plotH); ctx.stroke();
  drawAxisTitles(ctx, chart, padL, padT, padB, plotW, plotH);

  drawLegend(ctx, w, h, data, chart);
}
function drawLineChart(ctx, w, h, data, chart) {
  const tp = chartTitlePads(chart);
  const showLbl = !!chart.dataLabels;
  const padL = 46 + tp.padL, padR = 12, padT = 10, padB = 42 + tp.padB;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  if (plotW <= 10 || plotH <= 10) return;
  const ticks = chartAxes(ctx, w, h, data);
  const vmin = ticks[0], vmax = ticks[ticks.length - 1];
  ctx.strokeStyle = '#e8eaed'; ctx.fillStyle = '#605e5c'; ctx.font = '10px "Segoe UI"';
  const vy = v => padT + plotH - ((v - vmin) / (vmax - vmin || 1)) * plotH;
  for (const t of ticks) {
    const y = Math.round(vy(t)) + 0.5;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText(generalNum(t), padL - 6, y);
  }
  const catCount = Math.max(1, (data.categories.length || (data.series[0] ? data.series[0].values.length : 1)));
  const vx = i => padL + (catCount <= 1 ? plotW / 2 : (plotW * i / (catCount - 1)));

  const effT = chartEffTypes(chart, data);
  const barIdxs = [], lineIdxs = [];
  effT.forEach((t, di) => (t === 'line' ? lineIdxs : barIdxs).push(di));
  if (barIdxs.length) {
    const bCount = Math.max(1, barIdxs.length);
    const barW = Math.max(2, Math.min(40, (plotW / catCount) * 0.5 / bCount));
    barIdxs.forEach((di, slot) => {
      const s = data.series[di];
      ctx.fillStyle = chartColorAt(chart, chartMetaIndex(chart, di, data.series.length));
      s.values.forEach((v, i) => {
        const x0 = vx(i) - (barW * bCount) / 2 + slot * barW;
        const y0 = vy(Math.max(vmin, Math.min(vmax, v)));
        const yz = vy(Math.max(vmin, Math.min(vmax, 0)));
        ctx.fillRect(x0, Math.min(y0, yz), barW - 1, Math.max(0, Math.abs(yz - y0)));
        if (showLbl && catCount * bCount <= 60) {
          ctx.font = '9px "Segoe UI"'; ctx.textAlign = 'center';
          const label = chartLabelFor(chart, s, i, v);
          const pos = chart.labelPos || 'out';
          const bx = x0 + (barW - 1) / 2;
          const barH0 = padT + plotH - y0;
          if (pos === 'ctr' && barH0 > 12) {
            ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
            ctx.fillText(label, bx, (y0 + padT + plotH) / 2);
          } else if (pos === 'in' && barH0 > 14) {
            ctx.textBaseline = 'top'; ctx.fillStyle = '#ffffff';
            ctx.fillText(label, bx, y0 + 3);
          } else {
            ctx.textBaseline = 'bottom'; ctx.fillStyle = '#323130';
            ctx.fillText(label, bx, y0 - 2);
          }
          ctx.fillStyle = chartColorAt(chart, chartMetaIndex(chart, di, data.series.length));
        }
      });
    });
  }
  lineIdxs.forEach(di => {
    const s = data.series[di];
    const color = chartColorAt(chart, chartMetaIndex(chart, di, data.series.length));
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    s.values.forEach((v, i) => { const x = vx(i), y = vy(v); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.stroke();
    ctx.fillStyle = color;
    s.values.forEach((v, i) => { ctx.beginPath(); ctx.arc(vx(i), vy(v), 2.5, 0, Math.PI * 2); ctx.fill(); });
    if (showLbl && catCount <= 25) {
      ctx.font = '9px "Segoe UI"';
      s.values.forEach((v, i) => drawLinePointLabel(ctx, chart, chartLabelFor(chart, s, i, v), vx(i), vy(v)));
    }
  });
  ctx.strokeStyle = '#a19f9d';
  ctx.beginPath(); ctx.moveTo(padL, padT + plotH); ctx.lineTo(padL + plotW, padT + plotH); ctx.stroke();
  drawAxisTitles(ctx, chart, padL, padT, padB, plotW, plotH);
  drawLegend(ctx, w, h, data, chart);
}
function drawPieChart(ctx, w, h, data, chart) {
  const vals = data.series[0] ? data.series[0].values : [];
  const total = vals.reduce((s, v) => s + Math.abs(v), 0);
  if (!total) return;
  const cx = w / 2, cy = h / 2 - 8, r = Math.min(w, h) / 2 - 30;
  let angle = -Math.PI / 2;
  vals.forEach((v, i) => {
    const slice = Math.abs(v) / total * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, angle, angle + slice);
    ctx.closePath();
    ctx.fillStyle = chartColorAt(chart, i);
    ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    if (slice > 0.35) {
      const mid = angle + slice / 2;
      ctx.fillStyle = '#fff';
      ctx.font = '10px "Segoe UI"';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(Math.round(Math.abs(v) / total * 100) + '%', cx + Math.cos(mid) * r * 0.65, cy + Math.sin(mid) * r * 0.65);
    }
    angle += slice;
  });
  drawLegend(ctx, w, h, data, chart);
}
function drawScatterChart(ctx, w, h, data, chart) {
  const tp = chartTitlePads(chart);
  const padL = 46 + tp.padL, padR = 12, padT = 10, padB = 42 + tp.padB;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  if (plotW <= 10 || plotH <= 10) return;
  const xs = [], ys = [];
  const first = data.categories.map(v => typeof v === 'number' ? v : 0);
  xs.push(...first);
  data.series.forEach(s => ys.push(...s.values));
  if (!xs.length || !ys.length) return;
  const xticks = niceTicks(Math.min(...xs), Math.max(...xs), 5);
  const yticks = niceTicks(Math.min(...ys, 0), Math.max(...ys, 0), 5);
  const xmin = xticks[0], xmax = xticks[xticks.length - 1], ymin = yticks[0], ymax = yticks[yticks.length - 1];
  const px = x => padL + ((x - xmin) / (xmax - xmin || 1)) * plotW;
  const py = y => padT + plotH - ((y - ymin) / (ymax - ymin || 1)) * plotH;
  ctx.strokeStyle = '#e8eaed'; ctx.fillStyle = '#605e5c'; ctx.font = '10px "Segoe UI"';
  for (const t of xticks) { const x = Math.round(px(t)) + 0.5; ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + plotH); ctx.stroke(); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(generalNum(t), x, padT + plotH + 6); }
  for (const t of yticks) { const y = Math.round(py(t)) + 0.5; ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke(); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(generalNum(t), padL - 6, y); }
  data.series.forEach((s, si) => {
    ctx.fillStyle = chartColorAt(chart, si);
    s.values.forEach((v, i) => { ctx.beginPath(); ctx.arc(px(xs[i] || 0), py(v), 3.5, 0, Math.PI * 2); ctx.fill(); });
  });
  drawAxisTitles(ctx, chart, padL, padT, padB, plotW, plotH);
  drawLegend(ctx, w, h, data, chart);
}
function drawLegend(ctx, w, h, data, chart) {
  if (!data.series.length) return;
  ctx.font = '10px "Segoe UI"';
  ctx.textBaseline = 'middle';
  let x = 10;
  const y = h - 12;
  const isCartesian = chart.type === 'column' || chart.type === 'bar' || chart.type === 'line';
  const effT = isCartesian ? chartEffTypes(chart, data) : null;
  data.series.slice(0, 6).forEach((s, i) => {
    const mi = chartMetaIndex(chart, i, data.series.length);
    const color = chartColorAt(chart, mi);
    if (effT && effT[i] === 'line') {

      ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 13, y); ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x + 6.5, y, 2.4, 0, Math.PI * 2); ctx.fill();
      x += 17;
    } else {
      ctx.fillStyle = color;
      ctx.fillRect(x, y - 4, 9, 9);
      x += 13;
    }
    ctx.fillStyle = '#3b3a39';
    ctx.textAlign = 'left';
    const fname = String(seriesNameAt(chart, mi, s.name));
    const label = fname.length > 14 ? fname.slice(0, 13) + '…' : fname;
    ctx.fillText(label, x + 2, y);
    x += 4 + ctx.measureText(label).width + 10;
  });
}
function attachChartEvents(chart, frame) {
  frame.addEventListener('mousedown', e => {
    e.stopPropagation();
    if (ecSheetsViewOnly()) return;
    document.querySelectorAll('.chart-frame.selected').forEach(f => f.classList.remove('selected'));
    frame.classList.add('selected');
    const act = e.target.closest('[data-act]');
    if (act) {
      if (act.dataset.act === 'del') deleteChart(chart);
      else if (act.dataset.act === 'edit') openChartPane(chart);
      return;
    }
    if (e.target.classList.contains('chart-resize')) {
      startChartResize(e, chart, frame);
    } else if (e.target.closest('.chart-head')) {
      startChartMove(e, chart, frame);
    }
  });
  frame.addEventListener('contextmenu', e => {
    e.preventDefault();
  });
  frame.addEventListener('dblclick', e => { e.stopPropagation(); if (!ecSheetsViewOnly()) openChartPane(chart); });

  const cvs = frame.querySelector('canvas');
  cvs.addEventListener('mousemove', e => {
    const rect = cvs.getBoundingClientRect();
    const hit = chartHitTest(chart, cvs, e.clientX - rect.left, e.clientY - rect.top);
    showChartTip(e.clientX, e.clientY, hit);
  });
  cvs.addEventListener('mouseleave', () => hideChartTip());
}
function chartHitTest(chart, canvas, mx, my) {
  let data;
  try { data = chartExtractData(chart); } catch (e) { return null; }
  if (!data || !data.series.length) return null;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (chart.type === 'pie') {
    const vals = data.series[0] ? data.series[0].values : [];
    const total = vals.reduce((s, v) => s + Math.abs(v), 0);
    if (!total) return null;
    const cx = w / 2, cy = h / 2 - 8, r = Math.max(4, Math.min(w, h) / 2 - 30);
    const dx = mx - cx, dy = my - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > r) return null;
    let ang = Math.atan2(dy, dx);
    if (ang < -Math.PI / 2) ang += Math.PI * 2;
    let a = -Math.PI / 2;
    for (let i = 0; i < vals.length; i++) {
      const slice = Math.abs(vals[i]) / total * Math.PI * 2;
      if (ang >= a && ang < a + slice) {
        return { title: data.categories[i] != null ? String(data.categories[i]) : 'Item ' + (i + 1), series: seriesNameAt(chart, 0, data.series[0].name), value: vals[i], pct: Math.round(Math.abs(vals[i]) / total * 100), color: chartColorAt(chart, i) };
      }
      a += slice;
    }
    return null;
  }
  if (chart.type === 'scatter') {

    const padL = 46, padR = 12, padT = 10, padB = 42;
    const plotW = w - padL - padR, plotH = h - padT - padB;
    if (plotW <= 10 || plotH <= 10) return null;
    const xs = data.categories.map(v => typeof v === 'number' ? v : 0);
    const ys = [];
    data.series.forEach(s => ys.push(...s.values));
    if (!xs.length || !ys.length) return null;
    const xticks = niceTicks(Math.min(...xs), Math.max(...xs), 5);
    const yticks = niceTicks(Math.min(...ys, 0), Math.max(...ys, 0), 5);
    const xmin = xticks[0], xmax = xticks[xticks.length - 1], ymin = yticks[0], ymax = yticks[yticks.length - 1];
    const px = x => padL + ((x - xmin) / (xmax - xmin || 1)) * plotW;
    const py = y => padT + plotH - ((y - ymin) / (ymax - ymin || 1)) * plotH;
    const best = { d: Infinity, si: -1, i: -1, v: null };
    data.series.forEach((s, si) => {
      s.values.forEach((v, i) => {
        const d = Math.sqrt((mx - px(xs[i] || 0)) ** 2 + (my - py(v)) ** 2);
        if (d < best.d) { best.d = d; best.si = si; best.i = i; best.v = v; }
      });
    });
    if (best.si < 0 || best.d > 12) return null;
    const mi = chartMetaIndex(chart, best.si, data.series.length);
    return { title: generalNum(xs[best.i] || 0), series: seriesNameAt(chart, mi, data.series[best.si].name), value: best.v, color: chartColorAt(chart, mi) };
  }
  if (chart.type === 'bar') {

    const padL = 70, padR = 14, padT = 10, padB = 42;
    const plotW = w - padL - padR, plotH = h - padT - padB;
    if (plotW <= 10 || plotH <= 10) return null;
    const all = [];
    data.series.forEach(s => all.push(...s.values));
    if (!all.length) return null;
    const ticks = niceTicks(Math.min(...all, 0), Math.max(...all, 0), 5);
    const vmin = ticks[0], vmax = ticks[ticks.length - 1];
    const catCount = Math.max(1, (data.categories.length || (data.series[0] ? data.series[0].values.length : 1)));
    const catLabel = i => data.categories[i] != null ? String(data.categories[i]) : 'Item ' + (i + 1);
    const vx = v => padL + ((v - vmin) / (vmax - vmin || 1)) * plotW;

    const effT = chartEffTypes(chart, data);
    const lineIdxs = [];
    effT.forEach((t, di) => { if (t === 'line') lineIdxs.push(di); });
    if (lineIdxs.length) {
      const ly = i => padT + plotH / catCount * i + plotH / catCount / 2;
      let bestL = null;
      lineIdxs.forEach(di => {
        const s = data.series[di];
        for (let i = 0; i < s.values.length - 1; i++) {
          const d = distToSegment(mx, my, vx(s.values[i]), ly(i), vx(s.values[i + 1]), ly(i + 1));
          if (!bestL || d < bestL.d) bestL = { d, di, i, v: s.values[i] };
        }
      });
      if (bestL && bestL.d <= 8) {
        const mi = chartMetaIndex(chart, bestL.di, data.series.length);
        return { title: catLabel(bestL.i), series: seriesNameAt(chart, mi, data.series[bestL.di].name), value: bestL.v, color: chartColorAt(chart, mi) };
      }
    }
    const barIdxs = [];
    effT.forEach((t, di) => { if (t !== 'line') barIdxs.push(di); });
    const i = Math.floor((my - padT) / (plotH / catCount));
    if (i < 0 || i >= catCount) return null;
    const sCount = Math.max(1, barIdxs.length);
    const groupH = plotH / catCount;
    const barH = Math.max(2, Math.min(40, (groupH * 0.7) / sCount));
    const rel = my - padT - groupH * i - (groupH - barH * sCount) / 2;
    const slot = Math.floor(rel / barH);
    if (rel < 0 || slot < 0 || slot >= barIdxs.length || (rel % barH) > barH - 1) return null;
    const di = barIdxs[slot];
    const s = data.series[di];
    const v = s.values[i];
    if (v == null) return null;
    const x1 = Math.max(padL, vx(Math.max(vmin, Math.min(vmax, v))));
    if (mx < padL || mx > x1) return null;
    const mi = chartMetaIndex(chart, di, data.series.length);
    return { title: catLabel(i), series: seriesNameAt(chart, mi, s.name), value: v, color: chartColorAt(chart, mi) };
  }
  const padL = 46, padR = 12, padT = 10, padB = 42;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  if (plotW <= 10 || plotH <= 10) return null;
  const all = [];
  data.series.forEach(s => all.push(...s.values));
  if (!all.length) return null;
  const ticks = niceTicks(Math.min(...all, 0), Math.max(...all, 0), 5);
  const vmin = ticks[0], vmax = ticks[ticks.length - 1];
  const catCount = Math.max(1, (data.categories.length || (data.series[0] ? data.series[0].values.length : 1)));
  const catLabel = i => data.categories[i] != null ? String(data.categories[i]) : 'Item ' + (i + 1);
  const groupW = plotW / catCount;
  const i = Math.floor((mx - padL) / groupW);
  if (i < 0 || i >= catCount) return null;
  const effT = chartEffTypes(chart, data);
  const barIdxs = [], lineIdxs = [];
  effT.forEach((t, di) => (t === 'line' ? lineIdxs : barIdxs).push(di));
  const vy = v => padT + plotH - ((v - vmin) / (vmax - vmin || 1)) * plotH;
  const isLineBase = chart.type === 'line';

  if (lineIdxs.length) {

    const vx = isLineBase
      ? padL + (catCount <= 1 ? plotW / 2 : (plotW * i / (catCount - 1)))
      : padL + groupW * i + groupW / 2;
    let best = { d: Infinity, di: -1, v: null };
    lineIdxs.forEach(di => {
      const s = data.series[di];
      const v = s.values[i];
      if (v == null) return;
      const d = Math.abs(mx - vx) + Math.abs(my - vy(v));
      if (d < best.d) { best = { d, di, v }; }
    });
    if (best.di >= 0 && best.d <= 14) {
      const mi = chartMetaIndex(chart, best.di, data.series.length);
      return { title: catLabel(i), series: seriesNameAt(chart, mi, data.series[best.di].name), value: best.v, color: chartColorAt(chart, mi) };
    }
  }
  if (barIdxs.length) {
    const sCount = Math.max(1, barIdxs.length);
    let barW;
    if (isLineBase) {

      barW = Math.max(2, Math.min(40, (plotW / catCount) * 0.5 / sCount));
      const vx = i2 => padL + (catCount <= 1 ? plotW / 2 : (plotW * i2 / (catCount - 1)));
      const rel = mx - (vx(i) - (barW * sCount) / 2);
      const slot = Math.floor(rel / barW);
      if (rel < 0 || slot < 0 || slot >= sCount || (rel % barW) > barW - 1) return null;
      const di = barIdxs[slot];
      const s = data.series[di];
      const v = s.values[i];
      if (v == null) return null;
      const yTop = vy(Math.max(vmin, Math.min(vmax, v)));
      if (my < yTop) return null;
      const mi = chartMetaIndex(chart, di, data.series.length);
      return { title: catLabel(i), series: seriesNameAt(chart, mi, s.name), value: v, color: chartColorAt(chart, mi) };
    }
    barW = Math.max(2, Math.min(40, (groupW * 0.7) / sCount));
    const rel = mx - padL - groupW * i - (groupW - barW * sCount) / 2;
    const slot = Math.floor(rel / barW);
    if (rel < 0 || slot < 0 || slot >= barIdxs.length || (rel % barW) > barW - 1) return null;
    const di = barIdxs[slot];
    const s = data.series[di];
    const v = s.values[i];
    if (v == null) return null;
    const yTop = vy(Math.max(vmin, Math.min(vmax, v)));
    if (my < yTop) return null;
    const mi = chartMetaIndex(chart, di, data.series.length);
    return { title: catLabel(i), series: seriesNameAt(chart, mi, s.name), value: v, color: chartColorAt(chart, mi) };
  }
  return null;
}
function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}
function showChartTip(x, y, hit) {
  let tip = document.getElementById('chart-tip');
  if (!hit) { hideChartTip(); return; }
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'chart-tip';
    tip.setAttribute('aria-hidden', 'true');
    document.body.appendChild(tip);
  }
  tip.innerHTML = '<span class="ct-swatch" style="background:' + (hit.color || '#217346') + '"></span>' +
    '<span class="ct-title">' + escapeHtml(hit.title) + '</span>' +
    (hit.series ? '<span class="ct-series">' + escapeHtml(hit.series) + '</span>' : '') +
    '<span class="ct-value">' + escapeHtml(generalNum(hit.value)) + (hit.pct != null ? ' · ' + hit.pct + '%' : '') + '</span>';
  tip.classList.add('open');
  const tw = tip.offsetWidth || 140;
  tip.style.left = Math.min(window.innerWidth - tw - 8, x + 14) + 'px';
  tip.style.top = Math.max(4, y - 34) + 'px';
}
function hideChartTip() {
  const tip = document.getElementById('chart-tip');
  if (tip) tip.classList.remove('open');
}
function startChartMove(e, chart, frame) {
  if (ecSheetsViewOnly()) return;
  const startX = e.clientX, startY = e.clientY;
  const ox = chart.x, oy = chart.y;
  function mm(ev) {
    chart.x = Math.max(0, ox + (ev.clientX - startX) / VIEW.zoom);
    chart.y = Math.max(0, oy + (ev.clientY - startY) / VIEW.zoom);
    renderChartsLayer();
  }
  function mu() {
    window.removeEventListener('mousemove', mm);
    window.removeEventListener('mouseup', mu);
    Persistence.markDirty();
  }
  window.addEventListener('mousemove', mm);
  window.addEventListener('mouseup', mu);
}
function startChartResize(e, chart, frame) {
  if (ecSheetsViewOnly()) return;
  const startX = e.clientX, startY = e.clientY;
  const ow = chart.w, oh = chart.h;
  function mm(ev) {
    chart.w = clamp(ow + (ev.clientX - startX) / VIEW.zoom, 160, 1600);
    chart.h = clamp(oh + (ev.clientY - startY) / VIEW.zoom, 120, 1200);
    renderChartsLayer();
  }
  function mu() {
    window.removeEventListener('mousemove', mm);
    window.removeEventListener('mouseup', mu);
    Persistence.markDirty();
  }
  window.addEventListener('mousemove', mm);
  window.addEventListener('mouseup', mu);
}
function deleteChart(chart) {
  if (ecSheetsViewOnly()) return;
  const sh = activeSheet();
  const before = sh.charts.slice();
  sh.charts = sh.charts.filter(c => c.id !== chart.id);
  const after = sh.charts.slice();
  pushHistory({ label: 'Delete chart', undo: () => { sh.charts = before.slice(); renderChartsLayer(); }, redo: () => { sh.charts = after.slice(); renderChartsLayer(); } });
  renderChartsLayer();
  Persistence.markDirty();
}

const ChartPane = { open: false, existing: null, picking: false, draft: null };
function closeChartPane() {
  const pane = $('#chart-pane');
  if (!pane || !ChartPane.open) return;
  if (Mouse.mode === 'chartRef') { Mouse.mode = null; Mouse.data = null; R.canvas.style.cursor = 'default'; }
  ChartPane.open = false;
  ChartPane.existing = null;
  ChartPane.picking = false;
  ChartPane.draft = null;
  pane.hidden = true;
  pane.innerHTML = '';
  const btn = document.querySelector('[data-cmd="chart"]');
  if (btn) btn.classList.remove('active');
  resizeCanvas();
  requestPaint();
}
function toggleChartPane(existing, presetType) {
  if (ecSheetsViewOnly()) return;
  if (ChartPane.open && !(existing && existing !== ChartPane.existing)) { closeChartPane(); return; }
  if (ChartPane.open) closeChartPane();
  openChartPane(existing, presetType);
}

function chartRangeText(r1, c1, r2, c2) {
  const body = (r1 === r2 && c1 === c2) ? addr(r1, c1) : addr(r1, c1) + ':' + addr(r2, c2);
  return activeSheet().name + '!' + body;
}
function chartPaneRange() {
  const d = ChartPane.draft;
  if (!d) return null;
  const v = d.rangeInput.value.trim();
  if (!v) return null;
  const bang = v.lastIndexOf('!');
  if (bang > 0) {
    const sid = sheetByName(v.slice(0, bang).replace(/^'(.*)'$/, '$1'));
    if (!sid || sid.id !== d.sheetId) return null;
  }
  return parseRangeText(v);
}
let chartRefRaf = 0;
function chartPaneStep() {
  chartRefRaf = 0;
  if (ChartPane.open && ChartPane.picking && chartPaneRange() && !SmoothScroll.reduced) {
    requestPaint();
    chartRefRaf = requestAnimationFrame(chartPaneStep);
  }
}
function kickChartPaneStep() {
  if (!chartRefRaf && ChartPane.open && ChartPane.picking && chartPaneRange() && !SmoothScroll.reduced) {
    chartRefRaf = requestAnimationFrame(chartPaneStep);
  }
}
function startChartRefSelect(r, c) {
  const d = ChartPane.draft;
  if (!d) return;
  Mouse.mode = 'chartRef';
  Mouse.data = { anchor: { r, c }, cur: { r, c }, baseSheet: d.sheetId };
  d.setRange(chartRangeText(r, c, r, c), false);
  kickChartPaneStep();
}

function updateChartRefSelect(live) {
  const d = ChartPane.draft;
  const a = Mouse.data && Mouse.data.anchor, cur = Mouse.data && Mouse.data.cur;
  if (!d || !a || !cur) return;
  d.setRange(chartRangeText(Math.min(a.r, cur.r), Math.min(a.c, cur.c), Math.max(a.r, cur.r), Math.max(a.c, cur.c)), live);
}
function finishChartRefSelect() {
  const d = ChartPane.draft;
  if (!d) return;
  updateChartRefSelect(false);

  d.rangeInput.focus();
}
function openChartPane(existing, presetType) {
  if (ecSheetsViewOnly()) return;
  const sh = activeSheet();
  const rg = activeSelRange();
  const defaultRange = (SEL.sheetId === sh.id && (rg.r2 > rg.r1 || rg.c2 > rg.c1)) ? sh.name + '!' + addr(rg.r1, rg.c1) + ':' + addr(rg.r2, rg.c2) : (existing ? existing.range : sh.name + '!A1:B4');
  const startType = existing ? existing.type : (presetType || 'column');
  const state = {
    type: startType,
    title: existing ? existing.title : '',
    range: defaultRange,
    seriesInRows: existing ? !!existing.seriesInRows : false,
    colors: existing && Array.isArray(existing.colors) ? existing.colors.slice() : [],
    seriesNames: existing && Array.isArray(existing.seriesNames) ? existing.seriesNames.slice() : [],
    seriesTypes: existing && Array.isArray(existing.seriesTypes) ? existing.seriesTypes.slice() : [],
    order: existing && Array.isArray(existing.seriesOrder) ? existing.seriesOrder.slice() : null,
    dataLabels: existing ? !!existing.dataLabels : false,
    labelPos: existing && existing.labelPos ? existing.labelPos : 'out',
    labelFmt: existing && existing.labelFmt ? String(existing.labelFmt) : '',
    xTitle: existing && existing.axisTitles ? String(existing.axisTitles.x || '') : '',
    yTitle: existing && existing.axisTitles ? String(existing.axisTitles.y || '') : ''
  };
  ChartPane.open = true;
  ChartPane.existing = existing || null;
  const content = el('<div class="chart-pane-in">' +
    '<div class="cp-head">' +
      '<div class="cp-head-text"><div class="cp-title">' + (existing ? 'Edit Chart' : 'Create Chart') + '</div></div>' +
      '<button class="cp-x" title="Close" aria-label="Close chart pane">' + icon('x') + '</button>' +
    '</div>' +
    '<div class="cp-body">' +
      '<div class="cp-sec-title">Chart type</div>' +
      '<div class="chart-type-grid" role="radiogroup" aria-label="Chart type"></div>' +
      '<div class="cp-sec-title cp-sec-title-gap">Preview</div>' +
      '<div class="ch-preview"><canvas id="ch-preview"></canvas><div class="ch-preview-empty" id="ch-preview-empty">Enter a data range to see a preview</div></div>' +
      '<p class="cp-hint ch-preview-hint">The preview is drawn with the same renderer the sheet uses.</p>' +
      '<div class="cp-sec-title cp-sec-title-gap">Data</div>' +
      '<div class="cp-field"><label for="ch-title">Title</label><input type="text" id="ch-title" placeholder="Optional chart title"></div>' +
      '<div class="cp-field"><label for="ch-range">Data range</label><input type="text" id="ch-range" spellcheck="false" autocomplete="off">' +
        '<div class="cp-pick-tip" id="ch-pick-tip" hidden>' + icon('crosshair') + 'Click or drag on the sheet to set the range</div></div>' +
      '<div class="cp-field"><label class="cp-check"><input type="checkbox" id="ch-rows"> Series in rows</label></div>' +
      '<div class="cp-field" data-cart><label class="cp-check"><input type="checkbox" id="ch-labels"> Show values on bars and points</label></div>' +
      '<div class="cp-field" data-lbl style="display:none"><label>Label options</label><div class="ch-lbl-inputs"><select id="ch-lblpos" aria-label="Data label position"><option value="out">Outside end</option><option value="in">Inside end</option><option value="ctr">Center</option></select><input type="text" id="ch-lblfmt" placeholder="Blank = source cells" aria-label="Data label number format"></div></div>' +
      '<div class="cp-field" data-cart><label>Axis titles</label><div class="ch-axis-inputs"><input type="text" id="ch-xt" placeholder="X axis title" aria-label="X axis title"><input type="text" id="ch-yt" placeholder="Y axis title" aria-label="Y axis title"></div></div>' +
      '<div class="cp-sec-title cp-sec-title-gap">Series</div>' +
      '<div class="ch-series-list" id="ch-series" aria-label="Series colors, names, types and order"></div>' +
      '<p class="cp-hint">Include headers in the range: the first row/column becomes series names, the first column becomes category labels. Column, Line and Bar charts accept per-series type overrides and reordering.</p>' +
    '</div>' +
    '<div class="cp-foot">' +
      '<button class="cp-btn" id="ch-cancel">Cancel</button>' +
      '<button class="cp-btn primary" id="ch-apply">' + (existing ? 'Apply' : 'Insert') + '</button>' +
    '</div>' +
  '</div>');
  const grid = content.querySelector('.chart-type-grid');
  CHART_TYPES.forEach(t => {
    const cell = el('<button class="chart-type-cell' + (t.id === state.type ? ' active' : '') + '" data-t="' + t.id + '" role="radio" aria-checked="' + (t.id === state.type) + '" title="' + escapeHtml(t.hint) + '">' + icon(t.icon) + '<span>' + t.name + '</span></button>');
    cell.addEventListener('click', () => {
      state.type = t.id;
      grid.querySelectorAll('.chart-type-cell').forEach(x => {
        const on = x === cell;
        x.classList.toggle('active', on);
        x.setAttribute('aria-checked', String(on));
      });
      updateCartesianVis();
      setTimeout(refreshSeriesEditor, 0);
    });
    grid.appendChild(cell);
  });
  content.querySelector('#ch-title').value = state.title;
  content.querySelector('#ch-range').value = state.range;
  content.querySelector('#ch-rows').checked = state.seriesInRows;
  content.querySelector('#ch-labels').checked = state.dataLabels;
  content.querySelector('#ch-lblpos').value = state.labelPos;
  content.querySelector('#ch-lblfmt').value = state.labelFmt;
  content.querySelector('#ch-xt').value = state.xTitle;
  content.querySelector('#ch-yt').value = state.yTitle;

  function updateLblVis() {
    const row = content.querySelector('[data-lbl]');
    if (row) row.style.display = (state.type !== 'pie' && content.querySelector('#ch-labels').checked) ? '' : 'none';
  }
  content.querySelector('#ch-labels').addEventListener('change', updateLblVis);
  function updateCartesianVis() {
    const cart = state.type !== 'pie';
    content.querySelectorAll('[data-cart]').forEach(rowEl => { rowEl.style.display = cart ? '' : 'none'; });
    updateLblVis();
  }
  updateCartesianVis();

  const previewCv = content.querySelector('#ch-preview');
  const previewEmpty = content.querySelector('#ch-preview-empty');
  function draftChart() {
    const cart = state.type !== 'pie';
    const labelsOn = cart && content.querySelector('#ch-labels').checked;
    const lblPos = content.querySelector('#ch-lblpos').value;
    const lblFmt = content.querySelector('#ch-lblfmt').value.trim();
    const xt = content.querySelector('#ch-xt').value.trim();
    const yt = content.querySelector('#ch-yt').value.trim();
    return {
      type: state.type,
      title: content.querySelector('#ch-title').value.trim(),
      range: content.querySelector('#ch-range').value.trim(),
      seriesInRows: content.querySelector('#ch-rows').checked,
      sheetId: sh.id,
      colors: state.colors, seriesNames: state.seriesNames,
      seriesTypes: comboCapable() ? state.seriesTypes : null,
      seriesOrder: comboCapable() ? state.order : null,
      dataLabels: labelsOn || null,
      labelPos: labelsOn && lblPos !== 'out' ? lblPos : null,
      labelFmt: labelsOn && lblFmt ? lblFmt : null,
      axisTitles: cart && (xt || yt) ? { x: xt || null, y: yt || null } : null
    };
  }
  let previewRaf = 0, lastW = 0, lastH = 0;
  function refreshPreview() {
    if (previewRaf) return;
    previewRaf = requestAnimationFrame(() => {
      previewRaf = 0;
      const wrap = previewCv.parentElement;
      const w = wrap.clientWidth, h = wrap.clientHeight;
      if (!w || !h) return;
      lastW = w; lastH = h;
      const dpr = R.dpr || (window.devicePixelRatio || 1);
      previewCv.width = Math.max(10, Math.round(w * dpr));
      previewCv.height = Math.max(10, Math.round(h * dpr));
      previewCv.style.width = w + 'px';
      previewCv.style.height = h + 'px';
      const pctx = previewCv.getContext('2d');
      pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      pctx.clearRect(0, 0, w, h);
      pctx.fillStyle = '#ffffff';
      pctx.fillRect(0, 0, w, h);
      let ok = true;
      try {
        const d = chartExtractData(draftChart());
        ok = !!(d && d.series.length && d.series[0].values.length);
      } catch (e) { ok = false; }
      previewEmpty.style.display = ok ? 'none' : '';
      if (!ok) return;
      try { paintChart(pctx, w, h, draftChart()); }
      catch (e) {
        pctx.clearRect(0, 0, w, h);
        pctx.fillStyle = '#8a8886';
        pctx.font = '12px "Segoe UI", system-ui, sans-serif';
        pctx.textAlign = 'center';
        pctx.fillText('No data — check the data range', w / 2, h / 2);
      }
    });
  }

  content.addEventListener('input', refreshPreview);
  content.addEventListener('change', refreshPreview);

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      const wrap = previewCv.parentElement;
      if (wrap.clientWidth !== lastW || wrap.clientHeight !== lastH) refreshPreview();
    }).observe(previewCv.parentElement);
  }

  const seriesBox = content.querySelector('#ch-series');
  const comboCapable = () => state.type === 'column' || state.type === 'bar' || state.type === 'line';
  function refreshSeriesEditor() {
    seriesBox.innerHTML = '';
    const probe = { range: content.querySelector('#ch-range').value.trim(), seriesInRows: content.querySelector('#ch-rows').checked, sheetId: sh.id, type: state.type, seriesOrder: state.order };
    let data;
    try { data = chartExtractData(probe); } catch (e) { data = null; }
    if (!data || !data.series.length || !data.series[0].values.length) {
      state.order = null;
      seriesBox.innerHTML = '<div class="ch-series-empty">Enter a valid data range to customize series</div>';
      return;
    }
    const n = data.series.length;

    let order = state.order && state.order.length === n && state.order.every(ix => Number.isInteger(ix) && ix >= 0 && ix < n)
      ? state.order.slice()
      : Array.from({ length: n }, (_, i) => i);
    const isCombo = comboCapable();
    const wireColors = () => seriesBox.querySelectorAll('input[type=color]').forEach(inp =>
      inp.addEventListener('input', () => { state.colors[+inp.dataset.ci] = inp.value; }));
    if (state.type === 'pie') {

      const vals = data.series[0].values;
      vals.slice(0, 12).forEach((v, i) => {
        const def = SERIES_COLORS[i % SERIES_COLORS.length];
        const lbl = String(data.categories[i] != null ? data.categories[i] : 'Point ' + (i + 1));
        const row = el('<div class="ch-series-row"><span class="ch-series-idx">' + (i + 1) + '</span>' +
          '<input type="color" value="' + (state.colors[i] || def) + '" data-ci="' + i + '" aria-label="Color for slice ' + (i + 1) + '">' +
          '<input type="text" class="ch-series-name" value="" disabled title="Pie labels come from the category cells" placeholder="' + escapeHtml(lbl) + '" aria-label="Label for slice ' + (i + 1) + '"></div>');
        seriesBox.appendChild(row);
      });
      if (vals.length > 12) seriesBox.appendChild(el('<div class="ch-series-empty">…' + (vals.length - 12) + ' more slices</div>'));
    } else {

      order.forEach((orig, j) => {
        const s = data.series[j];
        const def = SERIES_COLORS[orig % SERIES_COLORS.length];
        const curType = state.seriesTypes[orig] || '';
        const typeSel = isCombo
          ? '<select class="ch-type-sel" data-ti="' + orig + '" aria-label="Chart type for series ' + (orig + 1) + '" title="Override this series\' chart type (combo)">' +
            '<option value=""' + (curType === '' ? ' selected' : '') + '>' + (state.type === 'line' ? 'Line' : state.type === 'bar' ? 'Bar' : 'Column') + '</option>' +
            (state.type === 'line' ? '<option value="column"' + (curType === 'column' ? ' selected' : '') + '>Column</option>' : '<option value="line"' + (curType === 'line' ? ' selected' : '') + '>Line</option>') +
            '</select>'
          : '';
        const upDown = n > 1
          ? '<span class="ch-order-btns"><button type="button" class="ch-order" data-j="' + j + '" data-d="-1" title="Move series up" aria-label="Move series ' + (j + 1) + ' up"' + (j === 0 ? ' disabled' : '') + '>▲</button>' +
            '<button type="button" class="ch-order" data-j="' + j + '" data-d="1" title="Move series down" aria-label="Move series ' + (j + 1) + ' down"' + (j === n - 1 ? ' disabled' : '') + '>▼</button></span>'
          : '';
        const row = el('<div class="ch-series-row' + (isCombo ? ' has-type' : '') + '"><span class="ch-series-idx">' + (j + 1) + '</span>' +
          '<input type="color" value="' + (state.colors[orig] || def) + '" data-ci="' + orig + '" aria-label="Color for series ' + (orig + 1) + '">' +
          '<input type="text" class="ch-series-name" value="' + escapeHtml(String(state.seriesNames[orig] || '')) + '" data-ni="' + orig + '" placeholder="' + escapeHtml(String(s.name || ('Series ' + (orig + 1)))) + '" aria-label="Name for series ' + (orig + 1) + '">' +
          typeSel + upDown + '</div>');
        seriesBox.appendChild(row);
      });
      if (n > 8) seriesBox.appendChild(el('<div class="ch-series-empty">…' + (n - 8) + ' more series</div>'));
      seriesBox.querySelectorAll('.ch-series-name').forEach(inp =>
        inp.addEventListener('input', () => { state.seriesNames[+inp.dataset.ni] = inp.value.trim(); }));
      seriesBox.querySelectorAll('.ch-type-sel').forEach(sel =>
        sel.addEventListener('change', () => { state.seriesTypes[+sel.dataset.ti] = sel.value || null; }));
      seriesBox.querySelectorAll('.ch-order').forEach(btn =>
        btn.addEventListener('click', () => {
          const j = +btn.dataset.j, d = +btn.dataset.d;
          const k = j + d;
          if (k < 0 || k >= order.length) return;
          const tmp = order[j]; order[j] = order[k]; order[k] = tmp;
          state.order = order.slice();
          refreshSeriesEditor();
        }));
    }
    wireColors();
  }
  refreshSeriesEditor();
  const rangeInput = content.querySelector('#ch-range');
  const pickTip = content.querySelector('#ch-pick-tip');
  rangeInput.addEventListener('change', () => { refreshSeriesEditor(); syncPickArm(); });
  content.querySelector('#ch-rows').addEventListener('change', refreshSeriesEditor);

  function syncPickArm() {
    ChartPane.picking = ChartPane.open && document.activeElement === rangeInput;
    rangeInput.classList.toggle('cp-armed', ChartPane.picking);
    if (pickTip) pickTip.hidden = !ChartPane.picking;
    if (ChartPane.picking) kickChartPaneStep();
    requestPaint();
  }
  rangeInput.addEventListener('focus', syncPickArm);
  rangeInput.addEventListener('blur', () => { if (ChartPane.open) syncPickArm(); });
  ChartPane.draft = {
    sheetId: sh.id,
    rangeInput: rangeInput,
    setRange: (txt, live) => {
      rangeInput.value = txt;
      refreshPreview();
      if (!live) refreshSeriesEditor();
      kickChartPaneStep();
    }
  };
  content.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.activeElement === rangeInput) { rangeInput.blur(); e.stopPropagation(); }
  });
  content.querySelector('.cp-x').addEventListener('click', closeChartPane);
  content.querySelector('#ch-cancel').addEventListener('click', closeChartPane);
  const applyBtn = content.querySelector('#ch-apply');
  applyBtn.addEventListener('click', () => {
    const rangeTxt = rangeInput.value.trim();
    if (!parseRangeText(rangeTxt)) { toast('Invalid data range', 'error'); rangeInput.focus(); return; }
    state.title = content.querySelector('#ch-title').value.trim();
    state.range = rangeTxt;
    state.seriesInRows = content.querySelector('#ch-rows').checked;
    const isCart = state.type !== 'pie';
    const labelsOn = isCart && content.querySelector('#ch-labels').checked;
    const lblPosSel = content.querySelector('#ch-lblpos').value;
    const lblFmtVal = content.querySelector('#ch-lblfmt').value.trim();
    const labelPosOut = labelsOn && lblPosSel && lblPosSel !== 'out' ? lblPosSel : null;
    const labelFmtOut = labelsOn && lblFmtVal ? lblFmtVal : null;
    const xt = content.querySelector('#ch-xt').value.trim();
    const yt = content.querySelector('#ch-yt').value.trim();
    const axisTitlesOut = isCart && (xt || yt) ? { x: xt || null, y: yt || null } : null;
    const typesClean = comboCapable() ? (state.seriesTypes || []).map(t => (t === 'column' || t === 'line') ? t : null) : [];
    const typesAny = typesClean.some(Boolean);
    const orderClean = comboCapable() && Array.isArray(state.order) ? state.order.slice() : null;
    const orderIsIdentity = orderClean ? orderClean.every((ix, j) => ix === j) : true;
    const orderOut = orderClean && !orderIsIdentity ? orderClean : null;
    if (existing) {
      const colorsClean = (state.colors || []).map(c => c || null);
      const namesClean = (state.seriesNames || []).map(n => n || null);
      Object.assign(existing, { type: state.type, title: state.title, range: state.range, seriesInRows: state.seriesInRows,
        colors: colorsClean.some(Boolean) ? colorsClean : null, seriesNames: namesClean.some(Boolean) ? namesClean : null,
        seriesTypes: typesAny ? typesClean : null, seriesOrder: orderOut,
        dataLabels: labelsOn || null, labelPos: labelPosOut, labelFmt: labelFmtOut, axisTitles: axisTitlesOut });
      renderChartsLayer(); Persistence.markDirty();
      closeChartPane();
      return;
    }
    const L = R.layout;
    const colorsClean = (state.colors || []).map(c => c || null);
    const namesClean = (state.seriesNames || []).map(n => n || null);
    const chart = {
      id: uid(), type: state.type, title: state.title, range: state.range,
      seriesInRows: state.seriesInRows, sheetId: sh.id,
      colors: colorsClean.some(Boolean) ? colorsClean : null,
      seriesNames: namesClean.some(Boolean) ? namesClean : null,
      seriesTypes: typesAny ? typesClean : null,
      seriesOrder: orderOut,
      dataLabels: labelsOn || null,
      labelPos: labelPosOut,
      labelFmt: labelFmtOut,
      axisTitles: axisTitlesOut,
      x: (Scroll.x + (L.gridW / VIEW.zoom) / 2 - 220),
      y: (Scroll.y + 60),
      w: 440, h: 300
    };
    if (chart.x < 0) chart.x = Scroll.x + 40;
    const before = sh.charts.slice();
    sh.charts.push(chart);
    const after = sh.charts.slice();
    pushHistory({ label: 'Insert chart', undo: () => { sh.charts = before.slice(); renderChartsLayer(); }, redo: () => { sh.charts = after.slice(); renderChartsLayer(); } });
    renderChartsLayer();
    Persistence.markDirty();
    closeChartPane();
  });

  const pane = $('#chart-pane');
  pane.innerHTML = '';
  pane.appendChild(content);
  pane.hidden = false;
  const btn = document.querySelector('[data-cmd="chart"]');
  if (btn) btn.classList.add('active');
  resizeCanvas();
  requestPaint();
  refreshPreview();
  syncPickArm();
}

const XLSX_INDEXED = [
  '000000', 'ffffff', 'ff0000', '00ff00', '0000ff', 'ffff00', 'ff00ff', '00ffff',
  '000000', 'ffffff', 'ff0000', '00ff00', '0000ff', 'ffff00', 'ff00ff', '00ffff',
  '800000', '008000', '000080', '808000', '800080', '008080', 'c0c0c0', '808080',
  '9999ff', '993366', 'ffffcc', 'ccffff', '660066', 'ff8080', '0066cc', 'ccccff',
  '000080', 'ff00ff', 'ffff00', '00ffff', '800080', '800000', '008080', '0000ff',
  '00ccff', 'ccffff', 'ccffcc', 'ffff99', '99ccff', 'ff99cc', 'cc99ff',
  'ffcc99', '3366ff', '33cccc', '99cc00', 'ff00ff', 'ff6600', '666699', '969696',
  '003366', '339966', '003300', '333300', '993300', '993366', '333399', '333333'
];

const XLSX_THEME = ['ffffff', '000000', 'e7e6e6', '44546a', '5b9bd5', 'ed7d31', 'a5a5a5', 'ffc000',
  '4472c4', '70ad47', '0563c1', '954f72'];

function applyTint(hex, tint) {
  if (!tint) return hex;
  const n = parseInt(hex, 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const mix = (c) => Math.round(tint > 0 ? c + (255 - c) * tint : c * (1 + tint));
  r = clamp(mix(r), 0, 255); g = clamp(mix(g), 0, 255); b = clamp(mix(b), 0, 255);
  return (r << 16 | g << 8 | b).toString(16).padStart(6, '0');
}
function xlsxColorToHex(col) {
  if (!col || typeof col !== 'object') return null;
  if (col.rgb != null) {
    let s = String(col.rgb).replace(/[^0-9a-fA-F]/g, '');
    if (s.length === 8) s = s.slice(2);
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    return s.length === 6 ? '#' + s.toLowerCase() : null;
  }
  if (col.theme != null) {
    const base = XLSX_THEME[col.theme];
    return base ? '#' + applyTint(base, col.tint) : null;
  }
  if (col.indexed != null) {
    const base = XLSX_INDEXED[col.indexed];
    return base ? '#' + base : null;
  }
  return null;
}

function hexNorm(c) {
  if (!c) return null;
  if (typeof c === 'object') return xlsxColorToHex(c);
  let s = String(c).trim();
  if (s[0] === '#') s = s.slice(1);
  s = s.replace(/[^0-9a-fA-F]/g, '');
  if (s.length === 8) s = s.slice(2);
  if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  if (s.length !== 6) return null;
  return '#' + s.toLowerCase();
}
function hexToArgb(hex) {
  const h = hexNorm(hex);
  return h ? ('FF' + h.slice(1).toUpperCase()) : null;
}

const BORDER_FROM_XLSX = {
  thin: 'thin', medium: 'medium', thick: 'thick', double: 'double',
  hair: 'thin', dotted: 'thin', dashed: 'thin', dashDot: 'thin', dashDotDot: 'thin',
  slantDashDot: 'thin', mediumDashed: 'medium', mediumDashDot: 'medium',
  mediumDashDotDot: 'medium', mediumDouble: 'double'
};
const BORDER_TO_XLSX = { thin: 'thin', medium: 'medium', thick: 'thick', double: 'double' };

function xlsxStyleToApp(s, numFmt) {
  const fmt = numFmt || (s && s.numFmt) || null;
  if (!s && !fmt) return null;
  const patch = {};
  let any = false;
  if (s) {
    const f = s.font;
    if (f) {
      if (f.name) { patch.fontFamily = String(f.name); any = true; }
      if (f.sz) { patch.fontSize = clamp(Math.round(+f.sz), 1, 409); any = true; }
      if (f.bold) { patch.bold = true; any = true; }
      if (f.italic) { patch.italic = true; any = true; }
      if (f.strike) { patch.strike = true; any = true; }

      if (f.underline || f.u) {
        const raw = f.underline || f.u;
        patch.underline = /double/i.test(String(raw)) ? 2 : 1;
        any = true;
      }
      const fc = hexNorm(f.color);

      if (fc && fc !== '#000000') { patch.color = fc; any = true; }
    }

    const fill = s.fill;
    if (fill && (!fill.patternType || fill.patternType === 'solid')) {
      const bg = hexNorm(fill.fgColor) || hexNorm(fill.bgColor);
      if (bg) { patch.backgroundColor = bg; any = true; }
    }
    const a = s.alignment;
    if (a) {
      const h = a.horizontal ? String(a.horizontal).toLowerCase() : null;
      if (h === 'left' || h === 'center' || h === 'centre' || h === 'right') { patch.halign = (h === 'centre' ? 'center' : h); any = true; }
      const v = a.vertical ? String(a.vertical).toLowerCase() : null;
      if (v === 'top' || v === 'bottom' || v === 'center' || v === 'centre' || v === 'justify' || v === 'distributed') { patch.valign = (v === 'centre' ? 'middle' : v === 'center' ? 'middle' : v); any = true; }
      if (a.wrapText) { patch.wrap = true; any = true; }
      if (a.indent) { patch.indent = clamp(+a.indent || 0, 0, 250); any = true; }
    }
    const b = s.border;
    if (b) {
      const side = (sd) => {
        if (!sd || !sd.style) return null;
        const style = BORDER_FROM_XLSX[sd.style];
        if (!style) return null;
        return { style, color: hexNorm(sd.color) || DEFAULT_BORDER.color };
      };
      const border = { t: side(b.top), r: side(b.right), b: side(b.bottom), l: side(b.left) };
      if (border.t || border.r || border.b || border.l) { patch.border = border; any = true; }
    }
  }
  if (fmt && fmt !== 'General') { patch.numberFormat = fmt; any = true; }
  if (!any) return null;
  return patch;
}

function appStyleToXlsx(s) {
  if (!s) return null;
  const out = {};
  const font = {};
  if (s.fontFamily) font.name = s.fontFamily;
  if (s.fontSize) font.sz = +s.fontSize;
  if (s.bold) font.bold = true;
  if (s.italic) font.italic = true;
  if (s.strike) font.strike = true;

  if (s.underline === 1 || s.underline === 2) font.underline = true;
  const fc = hexToArgb(s.color);
  if (fc) font.color = { rgb: fc };
  out.font = font;

  const bg = hexToArgb(s.backgroundColor);
  if (bg) out.fill = { patternType: 'solid', fgColor: { rgb: bg } };

  const al = {};
  if (s.halign) al.horizontal = s.halign;
  if (s.valign) al.vertical = s.valign === 'middle' ? 'center' : s.valign;
  if (s.wrap) al.wrapText = true;
  if (s.indent) al.indent = s.indent;
  out.alignment = al;

  if (s.border) {
    const bd = {};
    const side = (sd) => {
      if (!sd || !sd.style) return null;
      const style = BORDER_TO_XLSX[sd.style];
      if (!style) return null;
      const col = hexToArgb(sd.color);
      return col ? { style, color: { rgb: col } } : { style };
    };
    const t = side(s.border.t), r = side(s.border.r), b = side(s.border.b), l = side(s.border.l);
    if (t) bd.top = t;
    if (r) bd.right = r;
    if (b) bd.bottom = b;
    if (l) bd.left = l;
    if (t || r || b || l) out.border = bd;
  }
  if (s.numberFormat && s.numberFormat !== 'General') out.numFmt = s.numberFormat;
  return out;
}

let XLSX_STYLE_WRITE = false;
const XLSX_CDN = [
  'https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js',
  'https://unpkg.com/xlsx-js-style@1.2.0/dist/xlsx.bundle.js',
  'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'
];
function detectXlsxStyleWriter() {

  try {
    const X = window.XLSX || {};
    XLSX_STYLE_WRITE = !!(X.style_version || /js-style/i.test(String(X.version || '')));
  } catch (e) { XLSX_STYLE_WRITE = false; }
  return XLSX_STYLE_WRITE;
}
function ensureXlsxLib() {
  return new Promise((resolve) => {
    if (window.XLSX) { detectXlsxStyleWriter(); resolve(true); }
    let i = 0;
    const tryLoad = () => {
      if (i >= XLSX_CDN.length) { resolve(false); return; }
      const s = document.createElement('script');
      s.src = XLSX_CDN[i++];
      s.onload = () => {
        if (window.XLSX) { detectXlsxStyleWriter(); resolve(true); }
        else tryLoad();
      };
      s.onerror = tryLoad;
      document.head.appendChild(s);
    };
    tryLoad();
  });
}

const decodeXml = s => String(s == null ? '' : s)
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d))
  .replace(/&amp;/g, '&');
const xmlAttr = (attrs, name) => {
  const m = new RegExp('\\s' + name + '="([^"]*)"').exec(attrs || '');
  return m ? decodeXml(m[1]) : null;
};

function xmlElements(xml, tag) {
  const out = [];
  const open = new RegExp('<' + tag + '(\\s[^>]*?)?(/?)>', 'g');
  let m;
  while ((m = open.exec(xml))) {
    if (m[2] === '/') { out.push({ attrs: m[1] || '', inner: '' }); continue; }
    const close = xml.indexOf('</' + tag + '>', open.lastIndex);
    if (close === -1) break;
    out.push({ attrs: m[1] || '', inner: xml.slice(open.lastIndex, close) });
    open.lastIndex = close + tag.length + 3;
  }
  return out;
}

function xmlBlock(xml, tag) {
  const open = xml.indexOf('<' + tag);
  if (open === -1) return '';
  const gt = xml.indexOf('>', open);
  if (gt === -1 || xml[gt - 1] === '/') return '';
  const close = xml.indexOf('</' + tag + '>', gt);
  return close === -1 ? '' : xml.slice(gt + 1, close);
}

function xmlColorNode(attrs) {
  if (!attrs) return null;
  const rgb = xmlAttr(attrs, 'rgb');
  const theme = xmlAttr(attrs, 'theme');
  const indexed = xmlAttr(attrs, 'indexed');
  const tint = xmlAttr(attrs, 'tint');
  if (rgb == null && theme == null && indexed == null) return null;
  return { rgb: rgb || undefined, theme: theme != null ? +theme : undefined, indexed: indexed != null ? +indexed : undefined, tint: tint != null ? +tint : undefined };
}
function readColorTable(xml, names) {
  const out = {};
  for (const n of names) {
    const e = xmlElements(xml, n)[0];
    out[n] = xmlColorNode(e ? e.attrs : null);
  }
  return out;
}

function readStyleTable(stylesXml) {
  const numFmts = {};
  for (const nf of xmlElements(xmlBlock(stylesXml, 'numFmts'), 'numFmt')) {
    const id = xmlAttr(nf.attrs, 'numFmtId'), code = xmlAttr(nf.attrs, 'formatCode');
    if (id != null && code != null) numFmts[id] = code;
  }
  const fonts = xmlElements(xmlBlock(stylesXml, 'fonts'), 'font').map(f => {
    const o = {};
    const nm = xmlElements(f.inner, 'name')[0], sz = xmlElements(f.inner, 'sz')[0];
    if (nm) { const v = xmlAttr(nm.attrs, 'val'); if (v) o.name = v; }
    if (sz) { const v = xmlAttr(sz.attrs, 'val'); if (v) o.sz = +v; }
    if (xmlElements(f.inner, 'b').length) o.bold = true;
    if (xmlElements(f.inner, 'i').length) o.italic = true;
    if (xmlElements(f.inner, 'u').length) o.underline = true;
    if (xmlElements(f.inner, 'strike').length) o.strike = true;
    Object.assign(o, readColorTable(f.inner, ['color']));
    return o;
  });
  const fills = xmlElements(xmlBlock(stylesXml, 'fills'), 'fill').map(f => {
    const pf = xmlElements(f.inner, 'patternFill')[0];
    if (!pf) return null;
    return Object.assign({ patternType: xmlAttr(pf.attrs, 'patternType') }, readColorTable(pf.inner, ['fgColor', 'bgColor']));
  });
  const borders = xmlElements(xmlBlock(stylesXml, 'borders'), 'border').map(b => {
    const o = {};
    for (const side of ['left', 'right', 'top', 'bottom']) {
      const e = xmlElements(b.inner, side)[0];
      const style = e ? xmlAttr(e.attrs, 'style') : null;
      if (!style) continue;
      const col = xmlElements(e.inner, 'color')[0];
      o[side] = { style, color: xmlColorNode(col ? col.attrs : null) };
    }
    return o;
  });
  const cellXfs = xmlElements(xmlBlock(stylesXml, 'cellXfs'), 'xf').map(x => {
    const al = xmlElements(x.inner, 'alignment')[0];
    return {
      numFmtId: +(xmlAttr(x.attrs, 'numFmtId') || 0),
      fontId: +(xmlAttr(x.attrs, 'fontId') || 0),
      fillId: +(xmlAttr(x.attrs, 'fillId') || 0),
      borderId: +(xmlAttr(x.attrs, 'borderId') || 0),
      alignment: al ? {
        horizontal: xmlAttr(al.attrs, 'horizontal'),
        vertical: xmlAttr(al.attrs, 'vertical'),
        wrapText: xmlAttr(al.attrs, 'wrapText') === '1' || xmlAttr(al.attrs, 'wrapText') === 'true',
        indent: +(xmlAttr(al.attrs, 'indent') || 0)
      } : null
    };
  });
  return { numFmts, fonts, fills, borders, cellXfs };
}

function builtinNumFmtCode(id, table) {
  try {
    if (window.XLSX && window.XLSX.SSF && window.XLSX.SSF._table && window.XLSX.SSF._table[id]) return window.XLSX.SSF._table[id];
  } catch (e) {  }
  if (id === 0) return null;
  if (id === 14) return 'm/d/yyyy';
  if (id === 9) return '0%';
  if (id === 10) return '0.00%';
  if (id === 2) return '0.00';
  return (table && table.numFmts[id]) || null;
}

function xfToStyle(xf, table) {
  const font = table.fonts[xf.fontId] || null;
  const rawFill = table.fills[xf.fillId] || null;

  const fill = rawFill && rawFill.patternType === 'solid'
    ? { patternType: 'solid', fgColor: rawFill.fgColor || rawFill.bgColor || null }
    : null;
  const border = table.borders[xf.borderId] || null;
  const emphasised = !!(font && (font.bold || font.italic || font.underline || font.strike || font.color));

  const fontOut = font && (emphasised || xf.fontId !== 0) ? font : null;
  const numFmt = builtinNumFmtCode(xf.numFmtId, table) || table.numFmts[xf.numFmtId] || null;
  if (!fontOut && !fill && !border && !xf.alignment && !numFmt) return null;
  return {
    font: fontOut,
    fill,
    border: border && (border.top || border.right || border.bottom || border.left) ? border : null,
    alignment: xf.alignment,
    numFmt: numFmt === 'General' ? null : numFmt
  };
}

function readSheetStyleIndexes(sheetXml) {
  const map = new Map();
  const re = /<c r="([A-Z]{1,3}\d{1,7})"([^>]*)>/g;
  let m;
  while ((m = re.exec(sheetXml))) {
    const s = /\ss="(\d+)"/.exec(m[2]);
    if (s) map.set(m[1], +s[1]);
  }
  return map;
}

function parseRelTargets(relsXml) {
  const relMap = {};
  const relRe = /<Relationship\b([^>]*?)\/?>/g;
  let m;
  while ((m = relRe.exec(relsXml))) {
    const id = /Id="([^"]+)"/.exec(m[1]), tgt = /Target="([^"]+)"/.exec(m[1]);
    if (id && tgt) relMap[id[1]] = 'xl/' + tgt[1].replace(/^\.?\/?xl\//, '').replace(/^\//, '');
  }
  return relMap;
}

async function xlsxSheetParts(zip) {
  const wbEntry = zip.file('xl/workbook.xml');
  if (!wbEntry) return null;
  const wbXml = await wbEntry.async('text');
  const relsEntry = zip.file('xl/_rels/workbook.xml.rels');
  if (!relsEntry) return null;
  const relMap = parseRelTargets(await relsEntry.async('text'));
  const order = [];
  const sheetRe = /<sheet\b([^>]*?)\/?>/g;
  let m;
  while ((m = sheetRe.exec(wbXml))) {
    const rid = /(?:r:)?id="([^"]+)"/.exec(m[1]);
    const p = rid && relMap[rid[1]];
    if (p) order.push({ path: p, name: (/\bname="([^"]*)"/.exec(m[1]) || [])[1] || '' });
  }
  return order.length ? order : null;
}

async function readXlsxStyles(buf) {
  if (typeof openZipBuffer !== 'function') return null;
  try {
    const zip = openZipBuffer(buf);
    const parts = await xlsxSheetParts(zip);
    const stylesEntry = zip.file('xl/styles.xml');
    if (!parts || !stylesEntry) return null;
    const table = readStyleTable(await stylesEntry.async('text'));

    const byXf = new Map();
    const sheets = [];
    for (const part of parts) {
      const entry = zip.file(part.path);
      const map = new Map();
      if (entry) {
        const xml = await entry.async('text');
        for (const [a, xi] of readSheetStyleIndexes(xml)) {
          if (!xi || xi >= table.cellXfs.length) continue;
          let patch = byXf.get(xi);
          if (patch === undefined) {
            patch = xlsxStyleToApp(xfToStyle(table.cellXfs[xi], table), null);
            byXf.set(xi, patch);
          }
          if (patch) map.set(a, patch);
        }
      }
      sheets.push(map);
    }
    return { table, sheets };
  } catch (e) {
    console.warn('style import skipped', e);
    return null;
  }
}

function importFileDialog() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.csv,.txt,.tsv,.xlsx,.xlsm';
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      if (/\.xlsx$|\.xlsm$/i.test(file.name)) {
        const ok = await ensureXlsxLib();
        if (!ok) { toast('XLSX support could not be loaded (no internet?). CSV import still works.', 'error', 5000); return; }
        await importXlsx(file);
      } else {
        await importCsv(file);
      }
      if (isWelcomeVisible()) activateEditor();
      updateOwnedUrl();
    } catch (e) {
      console.error(e);
      toast('Import failed: ' + (e && e.message ? e.message : 'unknown error'), 'error', 5000);
    }
  });
  input.click();
}
function typeFromText(txt) {
  const t = String(txt).trim();
  if (t === '') return { v: null };
  if (/^-?(\d{1,3}(,\d{3})*|\d+)(\.\d+)?([eE][+-]?\d+)?$/.test(t) && /\d/.test(t)) return { v: Number(t.replace(/,/g, '')) };
  const d = tryParseDateStr(t);
  if (d != null) return { v: d, s: { numberFormat: NUMCAT.shortDate, numFmtCat: 'shortDate' } };
  return { v: txt };
}
function parseDelimited(text, delim) {
  const rows = [];
  let row = [], field = '', inQ = false;
  text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === delim) { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}
async function importCsv(file) {
  const text = (await file.text()).replace(/^\uFEFF/, '');
  const sample = text.slice(0, 5000);
  const counts = { ',': 0, ';': 0, '\t': 0, '|': 0 };
  let inQ = false;
  for (const ch of sample) { if (ch === '"') inQ = !inQ; else if (!inQ && counts[ch] != null) counts[ch]++; }
  let delim = ',';
  let best = 0;
  for (const d in counts) if (counts[d] > best) { best = counts[d]; delim = d; }
  const rows = parseDelimited(text, delim);
  if (!rows.length) { toast('The file appears to be empty', 'warn'); return; }
  const base = file.name.replace(/\.[^.]+$/, '') || 'Imported';
  const sh = makeSheet(uniqueSheetName(base.slice(0, 24)));
  const maxCols = Math.min(1000, Math.max(...rows.map(r => r.length)));
  const rowLimit = Math.min(rows.length, MAX_ROWS);
  for (let r = 0; r < rowLimit; r++) {
    for (let c = 0; c < Math.min(rows[r].length, maxCols); c++) {
      const tv = typeFromText(rows[r][c]);
      if (tv.v != null) writeCell(sh, r, c, tv);
    }
  }
  sh.usedMax = { r: Math.max(0, rowLimit - 1), c: Math.max(0, maxCols - 1) };
  WB.sheets.push(sh);
  setActiveSheet(sh.id);
  updateSheetTabBar();
  rebuildAllDeps();
  Persistence.markDirty();
  toast('Imported "' + file.name + '" — ' + rowLimit + ' rows into sheet "' + sh.name + '"', 'success', 4200);
  try { window.EmeraldHistory.action('Imported spreadsheet'); } catch (_) {}
}
async function importXlsx(file) {
  const buf = await file.arrayBuffer();

  const wb = XLSX.read(buf, { type: 'array', cellFormula: true, cellStyles: false, cellNF: true, cellDates: false, sheetStubs: false });
  if (!wb.SheetNames.length) { toast('The workbook has no sheets', 'warn'); return; }
  const styleSrc = await readXlsxStyles(buf);
  let styled = 0;
  for (let si = 0; si < wb.SheetNames.length; si++) {
    const name = wb.SheetNames[si];
    const ws = wb.Sheets[name];
    const sh = makeSheet(uniqueSheetName(name.slice(0, 28)));
    const ref = ws['!ref'] || 'A1';
    const range = XLSX.utils.decode_range(ref);

    const patchByAddr = styleSrc ? styleSrc.sheets[si] || new Map() : new Map();
    for (let R0 = range.s.r; R0 <= Math.min(range.e.r, 100000); R0++) {
      for (let C0 = range.s.c; C0 <= Math.min(range.e.c, 1000); C0++) {
        const cell = ws[XLSX.utils.encode_cell({ r: R0, c: C0 })];
        const addrKey = key(R0, C0);
        const patch = {};
        if (cell) {
          if (cell.f) { patch.f = '=' + cell.f; if (cell.v !== undefined) patch.v = cell.v; }
          else if (cell.t === 'n') patch.v = cell.v;
          else if (cell.t === 'b') patch.v = !!cell.v;
          else if (cell.t === 's' || cell.t === 'str') patch.v = cell.w != null && cell.v == null ? cell.w : cell.v;
          else if (cell.t === 'd') patch.v = dateToSerial(cell.v);
          else if (cell.w != null) patch.v = cell.w;
        }
        const st = patchByAddr.get(XLSX.utils.encode_cell({ r: R0, c: C0 }));
        if (st) { patch.s = st; styled++; }
        if (patch.v !== undefined || patch.f) writeCell(sh, R0, C0, patch);
        else if (patch.s) writeCell(sh, R0, C0, { s: patch.s });

        if (cell && cell.c && cell.c.length) {
          if (!sh.notes) sh.notes = new Map();
          const main = cell.c[0] || {};
          const replies = cell.c.slice(1).filter(cm => cm && (cm.t != null)).map(cm => ({ a: String(cm.a || 'Me'), t: String(cm.t || ''), ts: null }));
          if (String(main.t || '').trim() || replies.length) {
            sh.notes.set(addrKey, [{ id: uid(), text: String(main.t || '').trim(), author: String(main.a || ''), ts: null, replies, resolved: false }]);
          }
        }
      }
    }
    if (ws['!merges']) {
      sh.merges = ws['!merges'].map(m => ({ r1: m.s.r, c1: m.s.c, r2: m.e.r, c2: m.e.c }));
      rebuildMergeMap(sh);
    }
    if (ws['!cols']) {
      ws['!cols'].forEach((cd, i) => {
        if (!cd) return;
        const patch = {};
        if (cd.wpx) patch.size = Math.round(cd.wpx);
        else if (cd.wch) patch.size = Math.round(cd.wch * 7);
        if (cd.hidden) patch.hidden = true;
        if (patch.size != null || patch.hidden) sh.cols.set(i, patch);
      });
    }
    if (ws['!rows']) {
      ws['!rows'].forEach((rd, i) => {
        if (!rd) return;
        const patch = {};
        if (rd.hpx) patch.size = Math.round(rd.hpx);
        else if (rd.hpt) patch.size = Math.round(rd.hpt * 4 / 3);
        if (rd.hidden) patch.hidden = true;
        if (patch.size != null || patch.hidden) sh.rows.set(i, patch);
      });
    }

    const meta = (wb.Workbook && wb.Workbook.Sheets || [])[wb.SheetNames.indexOf(name)] || null;
    if (meta) {
      const pane = meta.Panes || ws['!freeze'];
      if (pane && (pane.ySplit || pane.xSplit)) {
        sh.freeze = { r: pane.ySplit || 0, c: pane.xSplit || 0 };
        if (pane.topLeftCell) {
          const tl = parseAddr(String(pane.topLeftCell).replace(/\$/g, ''));
          if (tl) { sh.freeze.r = tl.r; sh.freeze.c = tl.c; }
        }
      }
    }
    if (ws['!gridlines'] === false) sh.showGridlines = false;
    sh.usedMax = { r: Math.min(range.e.r, 100000), c: Math.min(range.e.c, 1000) };
    WB.sheets.push(sh);
  }
  setActiveSheet((visibleSheets().pop() || WB.sheets[WB.sheets.length - 1]).id);
  updateSheetTabBar();
  rebuildAllDeps();
  Persistence.markDirty();
  const bits = [];
  if (styled) bits.push(styled.toLocaleString() + ' formatted cell(s)');
  toast('Imported workbook with ' + wb.SheetNames.length + ' sheet(s)' + (bits.length ? ' — ' + bits.join(', ') : ''), 'success', 4200);
  try { window.EmeraldHistory.action('Imported spreadsheet'); } catch (_) {}
}
async function exportXlsx() {
  const ok = await ensureXlsxLib();
  if (!ok) { toast('XLSX export needs the SheetJS library (internet). Try CSV export instead.', 'error', 5000); return; }
  const wb = XLSX.utils.book_new();
  let styledTotal = 0;
  for (const sh of WB.sheets) {
    const ws = {};
    const ur = usedRange(sh);
    const range = { s: { r: 0, c: 0 }, e: { r: Math.min(ur.r2, 100000), c: Math.min(ur.c2, 1000) } };

    const xstyleCache = new Map();
    const xstyleFor = (s) => {
      if (!s) return null;
      let hit = xstyleCache.get(s);
      if (hit === undefined) { hit = appStyleToXlsx(s); xstyleCache.set(s, hit); }
      return hit;
    };
    let styled = 0;
    for (let r = range.s.r; r <= range.e.r; r++) {
      for (let c = range.s.c; c <= range.e.c; c++) {
        const cell = sh.cells.get(key(r, c));
        if (!cell) continue;
        const o = {};
        if (cell.f) { o.f = cell.f.slice(1); const v = cell.f ? getComputedCell(sh.id, r, c) : cell.v; if (isErr(v)) o.v = v.err; else if (v == null) o.v = null; else if (typeof v === 'object' && v.__spark) { continue; } else o.v = v; o.t = typeof o.v === 'number' ? 'n' : typeof o.v === 'boolean' ? 'b' : 's'; if (o.v == null) { o.t = 's'; o.v = ''; } }
        else {
          if (cell.v && typeof cell.v === 'object' && cell.v.__spark) continue;
          o.v = cell.v;
          o.t = typeof cell.v === 'number' ? 'n' : typeof cell.v === 'boolean' ? 'b' : 's';
          if (cell.v == null) continue;
        }
        if (XLSX_STYLE_WRITE && cell.s) { const xs = xstyleFor(cell.s); if (xs) { o.s = xs; styled++; } }

        if (cell.s && cell.s.numberFormat) o.z = cell.s.numberFormat;
        ws[XLSX.utils.encode_cell({ r, c })] = o;
      }
    }

    for (const [k, stored] of sh.notes) {
      const threads = noteThreadsFromValue(stored).filter(n => n.text);
      if (!threads.length) continue;
      const ix = k.indexOf(',');
      const nr = +k.slice(0, ix), nc = +k.slice(ix + 1);
      if (!isFinite(nr) || !isFinite(nc)) continue;
      if (nr > range.e.r) range.e.r = Math.min(nr, 100000);
      if (nc > range.e.c) range.e.c = Math.min(nc, 1000);
      const aStr = XLSX.utils.encode_cell({ r: nr, c: nc });
      if (!ws[aStr]) ws[aStr] = { t: 's', v: '' };
      const cmts = [];
      for (const n of threads) {
        cmts.push({ a: n.author || 'You', t: n.text });
        for (const rp of noteReplies(n)) cmts.push({ a: rp.a || 'Me', t: rp.t });
      }
      ws[aStr].c = cmts;
    }
    ws['!ref'] = XLSX.utils.encode_range(range);
    if (sh.merges.length) ws['!merges'] = sh.merges.map(m => ({ s: { r: m.r1, c: m.c1 }, e: { r: m.r2, c: m.c2 } }));
    const cols = [];
    for (let c = 0; c <= range.e.c; c++) cols.push({ wpx: sh.cols.sizeOf(c), hidden: sh.cols.get(c).hidden ? 1 : 0 });
    ws['!cols'] = cols;
    const rowsA = [];
    for (let r = 0; r <= range.e.r; r++) rowsA.push({ hpx: sh.rows.sizeOf(r), hidden: sh.rows.get(r).hidden ? 1 : 0 });
    ws['!rows'] = rowsA;
    if (sh.freeze.r || sh.freeze.c) {
      ws['!freeze'] = sh.freeze.c ? 'C' + (sh.freeze.r + 1) : 'A' + (sh.freeze.r + 1);
      ws['!margins'] = { left: 0.7, right: 0.7, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 };
    }
    if (!sh.showGridlines) ws['!gridlines'] = false;
    XLSX.utils.book_append_sheet(wb, ws, sh.name.slice(0, SHEET_NAME_MAX));
    styledTotal += styled;
  }
  const fname = (WB.title || 'workbook').replace(/[\\/:*?"<>|]/g, '_') + '.xlsx';
  try {

    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    downloadBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), fname);
    const notes = ['values', 'formulas', 'widths', 'merges', 'comments'];
    if (XLSX_STYLE_WRITE && styledTotal) notes.splice(1, 0, styledTotal.toLocaleString() + ' formatted cell(s)');
    else if (!XLSX_STYLE_WRITE) notes.push('no colours — the styling library did not load');
    toast('Workbook exported as XLSX (' + notes.join(', ') + ')', 'success', 4000);
    try { window.EmeraldHistory.action('Exported spreadsheet as XLSX'); } catch (_) {}
  } catch (e) {
    console.error(e);
    toast('XLSX export failed: ' + (e && e.message ? e.message : 'unknown error'), 'error', 5000);
  }
}
function exportCsv() {
  const sh = activeSheet();
  const ur = usedRange(sh);
  const lines = [];
  for (let r = 0; r <= Math.min(ur.r2, 100000); r++) {
    const cols = [];
    for (let c = 0; c <= Math.min(ur.c2, 1000); c++) {
      const info = displayValue(sh, r, c);
      let t = info.text;
      if (/[",\n]/.test(t)) t = '"' + t.replace(/"/g, '""') + '"';
      cols.push(t);
    }
    lines.push(cols.join(','));
  }
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  downloadBlob(blob, (WB.title || 'sheet').replace(/[\\/:*?"<>|]/g, '_') + ' - ' + sh.name.replace(/[\\/:*?"<>|]/g, '_') + '.csv');
  toast('Active sheet exported as CSV', 'success', 3000);
  try { window.EmeraldHistory.action('Exported spreadsheet as CSV'); } catch (_) {}
}

function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

function rasterizeChartDataUrl(chart, scale) {
  const w = Math.max(40, Math.round(chart.w)), h = Math.max(30, Math.round(chart.h));
  const sc = scale || 2;
  const cv = document.createElement('canvas');
  cv.width = w * sc; cv.height = h * sc;
  const ctx = cv.getContext('2d');
  ctx.setTransform(sc, 0, 0, sc, 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  paintChart(ctx, w, h, chart);
  return cv.toDataURL('image/png');
}
function buildPrintHtml(sh) {
  const ur = usedRange(sh);
  let html = '<div class="print-sheet-title">' + escapeHtml(WB.title) + ' — ' + escapeHtml(sh.name) + '</div>';
  html += '<div class="print-grid-wrap">';
  html += '<table class="print-grid">';
  for (let r = 0; r <= Math.min(ur.r2, 5000); r++) {
    html += '<tr style="height:' + sh.rows.sizeOf(r) + 'px">';
    for (let c = 0; c <= Math.min(ur.c2, 200); c++) {
      const info = displayValue(sh, r, c);
      const st = info.style;
      const css = [];
      if (st.bold) css.push('font-weight:700');
      if (st.italic) css.push('font-style:italic');
      if (st.backgroundColor) css.push('background:' + st.backgroundColor);
      if (st.color) css.push('color:' + st.color);
      if (st.halign) css.push('text-align:' + st.halign);
      if (st.numberFormat && info.isNum) {  }
      css.push('width:' + sh.cols.sizeOf(c) + 'px');
      let span = '';
      const m = mergeAt(sh, r, c);
      if (m && m.r1 === r && m.c1 === c) { span = ' rowspan="' + (m.r2 - m.r1 + 1) + '" colspan="' + (m.c2 - m.c1 + 1) + '"'; }
      else if (m) { continue; }
      html += '<td' + span + ' style="' + css.join(';') + '">' + escapeHtml(info.text) + '</td>';
    }
    html += '</tr>';
  }
  html += '</table>';

  const charts = (sh.charts || []).slice(0, 20);
  for (const chart of charts) {
    try {
      const url = rasterizeChartDataUrl(chart, 2);
      if (!url) continue;
      html += '<div class="print-chart" style="left:' + Math.round(chart.x) + 'px;top:' + Math.round(chart.y) + 'px;width:' + Math.round(chart.w) + 'px;height:' + Math.round(chart.h) + 'px">' +
        '<img src="' + url + '" alt="' + escapeHtml(chart.title || 'Chart') + '"></div>';
    } catch (e) {  }
  }
  html += '</div>';
  return html;
}
function printWorksheet() {
  const sh = activeSheet();
  const ur = usedRange(sh);
  if (ur.r2 === 0 && ur.c2 === 0 && !sh.cells.get('0,0')) { toast('The sheet is empty — nothing to print', 'warn'); return; }
  const root = $('#print-root');
  root.innerHTML = buildPrintHtml(sh);
  window.print();
}

function fileNew() {
  confirmDialog('New Workbook', 'Create a new workbook? Unsaved changes to "' + (WB.title || 'this workbook') + '" are kept in browser storage, but the new workbook becomes active.', async () => {
    if (ecSheetsSharedActive()) await suspendSheetsSharing();
    await flushIfDirty();
    const wb = newWorkbookData('Untitled workbook');
    deserializeWorkbook(wb);
    Persistence.setDocId(WB.id);
    H.undo.length = 0; H.redo.length = 0;
    updateUndoRedoUI();
    rebuildAllDeps();
    bootChrome();
    setActiveSheet(WB.activeSheetId);
    updateOwnedUrl();
    Persistence.markDirty();
    Persistence.flush();
    try { window.EmeraldHistory.action('Created spreadsheet'); } catch (_) {}
  });
}

function flushIfDirty() {
  if (Persistence.state === 'dirty') { try { return Persistence.flush(); } catch (e) {} }
  return Promise.resolve();
}
function activateEditor() {
  showWelcomeScreen(false);
  bootChrome();
  rebuildAllDeps();
  resizeCanvas();
  setActiveSheet(WB.activeSheetId);
  updateStatusBar();
  updateNameBox();
  updateFormulaBar();
  try { positionRibbonIndicator(); } catch (_) {}
  try { requestAnimationFrame(positionRibbonIndicator); } catch (_) {}
  setTimeout(function () { try { positionRibbonIndicator(); } catch (_) {} }, 120);
}
function showWelcomeScreen(show) {
  const ws = $('#welcomeScreen');
  if (!ws) return;
  const alreadyVisible = getComputedStyle(ws).display !== 'none';
  ws.style.display = show ? 'flex' : 'none';
  document.body.classList.toggle('no-active-wb', show);
  if (show) renderWelcomeCards();
  const targets = show
    ? (alreadyVisible ? [] : [ws])
    : [$('#ribbon'), $('#formula-row'), $('#grid-area')];
  targets.forEach(t => { if (!t) return; t.classList.remove('screen-fade'); void t.offsetWidth; t.classList.add('screen-fade'); });
}
function isWelcomeVisible() {
  const ws = $('#welcomeScreen');
  return !!(ws && ws.style.display === 'flex');
}
function fmtCardDate(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function wbMiniGrid(data) {
  const sheets = data.sheets || [];
  const hasPreviewContent = s => Object.values((s && s.cells) || {}).some(cell => cell && (cell.v != null || cell.f || cell.s));
  const sh = sheets.find(s => s.id === data.activeSheetId && hasPreviewContent(s)) || sheets.find(hasPreviewContent) || sheets.find(s => s.id === data.activeSheetId) || sheets[0];
  const cells = (sh && sh.cells) ? sh.cells : {};
  const COLS = 8, ROWS = 12;
  // Center the tiny preview around the densest row. Real sheets often have
  // title blocks or margins above the table, so a fixed A1 crop can be blank.
  const rowCounts = Object.create(null);
  const rowFirstCols = Object.create(null);
  for (const k in cells) {
    const m = /^(\d+),(\d+)$/.exec(k);
    if (!m) continue;
    const rr = +m[1], cc = +m[2], cell = cells[k];
    if (!cell || (cell.v == null && !cell.f && !cell.s)) continue;
    rowCounts[rr] = (rowCounts[rr] || 0) + 1;
    rowFirstCols[rr] = rowFirstCols[rr] == null ? cc : Math.min(rowFirstCols[rr], cc);
  }
  let anchorRow = 0, bestCount = 0;
  for (const r in rowCounts) {
    if (rowCounts[r] > bestCount) { bestCount = rowCounts[r]; anchorRow = +r; }
  }
  const startRow = Math.max(0, anchorRow - 2);
  const startCol = rowFirstCols[anchorRow] || 0;
  let html = '<div class="wb-axis wb-axis-corner"></div>';
  for (let c = 0; c < COLS; c++) {
    let n = startCol + c + 1, label = '';
    while (n) { n--; label = String.fromCharCode(65 + n % 26) + label; n = Math.floor(n / 26); }
    html += '<div class="wb-axis">' + label + '</div>';
  }
  for (let r = 0; r < ROWS; r++) {
    html += '<div class="wb-axis">' + (startRow + r + 1) + '</div>';
    for (let c = 0; c < COLS; c++) {
      const cell = cells[(startRow + r) + ',' + (startCol + c)];
      const filled = !!(cell && (cell.v != null || cell.f));
      const style = cell && cell.s ? cell.s : {};
      const value = cell ? (cell.v == null ? (cell.f ? '=' + cell.f : '') : String(cell.v)) : '';
      let css = '';
      if (style.backgroundColor) css += 'background-color:' + escapeHtml(style.backgroundColor) + ';';
      else if (filled && (r === 0 || c === 0)) css += 'background-color:rgba(35,154,77,.2);';
      if (style.color) css += 'color:' + escapeHtml(style.color) + ';';
      if (style.bold || (filled && (r === 0 || c === 0))) css += 'font-weight:700;';
      if (style.italic) css += 'font-style:italic;';
      if (style.halign) css += 'text-align:' + escapeHtml(style.halign) + ';';
      html += '<div class="wb-cell' + (filled ? ' filled' : '') + '"' + (css ? ' style="' + css + '"' : '') + ' title="' + escapeHtml(value) + '">' + escapeHtml(value) + '</div>';
    }
  }
  return html;
}
let welcomeRenderToken = 0;
let _welcomeCollabSignature = '';
async function renderWelcomeCards() {
  const container = $('#workbooksDisplay');
  const noContainer = $('#noSheetsContainer');
  if (!container) return;
  const myToken = ++welcomeRenderToken;
  _welcomeCollabSignature = ecSheetsCollabSignature();
  let docs = [];
  try { docs = await IO.allDocs(); } catch (e) { docs = []; }
  if (myToken !== welcomeRenderToken) return;
  docs.sort((a, b) => (b.doc.savedAt || 0) - (a.doc.savedAt || 0));
  let guestEntry = null;
  try { guestEntry = ecSheetsSharedGuestEntry(); } catch (_) {}
  if (!docs.length && !guestEntry) {
    container.innerHTML = '';
    container.removeAttribute('aria-busy');
    container.style.display = 'none';
    if (noContainer) noContainer.style.display = 'flex';
    return;
  }
  container.style.display = '';
  if (noContainer) noContainer.style.display = 'none';
  const frag = document.createDocumentFragment();
  if (guestEntry) {
    const card = el('<div class="workbook-card"></div>');
    card.innerHTML =
      '<div class="workbook-card-thumb"><div class="workbook-card-shared-preview">Shared workbook</div></div>' +
      '<div class="workbook-card-info">' +
      '<div class="workbook-card-title"></div>' +
      '<div class="workbook-card-meta"></div>' +
      '</div>';
    card.querySelector('.workbook-card-title').textContent = guestEntry.title || 'Shared workbook';
    const meta = card.querySelector('.workbook-card-meta');
    const dot = document.createElement('span');
    dot.className = 'workbook-live-dot';
    dot.setAttribute('aria-label', 'Live collaboration');
    dot.title = 'Live collaboration';
    meta.appendChild(dot);
    meta.appendChild(document.createTextNode('Shared workbook' + (guestEntry.updatedAt ? ' \u00B7 ' + fmtCardDate(guestEntry.updatedAt) : '')));
    card.addEventListener('click', () => openSharedWorkbookEntry(guestEntry));
    frag.appendChild(card);
  }
  const localSlots = Math.max(0, 50 - (guestEntry ? 1 : 0));
  for (const d of docs.slice(0, localSlots)) {
    const data = d.doc.data || {};
    const sheetCount = (data.sheets || []).length;
    const live = ecSheetsWorkbookIsLive({ id: d.id });
    const card = el('<div class="workbook-card"></div>');
    card.innerHTML =
      '<div class="workbook-card-thumb"><div class="wb-mini">' + wbMiniGrid(data) + '</div></div>' +
      '<div class="workbook-card-info">' +
      '<div class="workbook-card-title"></div>' +
      '<div class="workbook-card-meta"></div>' +
      '</div>';
    card.querySelector('.workbook-card-title').textContent = data.title || 'Untitled workbook';
    const meta = card.querySelector('.workbook-card-meta');
    if (live) {
      const dot = document.createElement('span');
      dot.className = 'workbook-live-dot';
      dot.setAttribute('aria-label', 'Live collaboration');
      dot.title = 'Live collaboration';
      meta.appendChild(dot);
    }
    meta.appendChild(document.createTextNode(
      sheetCount + (sheetCount === 1 ? ' sheet' : ' sheets') + ' \u00B7 ' + fmtCardDate(d.doc.savedAt || data.createdAt)
    ));
    card.addEventListener('click', () => openWorkbook(d.id));
    frag.appendChild(card);
  }
  container.innerHTML = '';
  container.appendChild(frag);
  container.removeAttribute('aria-busy');
}
function sheetsCollab() {
  try { return window.__ecSheetsCollab || (window.EmeraldCollab && window.EmeraldCollab.getActive && window.EmeraldCollab.getActive('sheets')) || null; } catch (_) { return null; }
}
function ecSheetsSharedActive() {
  try { return !!(window.__ecSheetsCollab && window.__ecSheetsCollab.isShared()); } catch (_) { return false; }
}
function ecSheetsSharedGuest() {
  try {
    const c = sheetsCollab();
    if (!c || !c.isShared || !c.isShared()) return false;
    const info = c.getRoomInfo ? c.getRoomInfo() : {};
    return !info.isOwner;
  } catch (_) { return false; }
}
function ecSheetsViewOnly() {
  try {
    const c = sheetsCollab();
    if (!c || !c.isShared || !c.isShared()) return false;
    return !!(c.getRole && c.getRole() !== 'edit');
  } catch (_) { return false; }
}
// Sheets welcome collaboration parity with Docs/Notes/Slides: the collab
// client's durable owner/member records and live entries drive the green dot
// and the guest's shared workbook card. Shared workbooks are never written to
// the local workbook index.
function ecSheetsLiveRecord() {
  let rec = null;
  try {
    if (window.EmeraldCollab && typeof window.EmeraldCollab.liveRoomFor === 'function') {
      rec = window.EmeraldCollab.liveRoomFor('sheets');
    }
  } catch (_) { rec = null; }
  if (!rec) {
    const c = sheetsCollab();
    try {
      if (c && c.isShared && c.isShared() && c.getRoomInfo) {
        const info = c.getRoomInfo();
        if (info && info.roomId) {
          rec = {
            roomId: info.roomId, docId: info.docId || '', localDocId: info.docId || '',
            title: (WB && WB.title) || 'Shared workbook', isOwner: !!info.isOwner,
            at: Date.now()
          };
        }
      }
    } catch (_) {}
  }
  return rec;
}
function ecSheetsWorkbookIsLive(meta) {
  if (!meta || !meta.id) return false;
  const rec = ecSheetsLiveRecord();
  if (rec && !(rec.member || rec.isOwner === false)) {
    if (String(rec.docId || '') === String(meta.id) || String(rec.localDocId || '') === String(meta.id)) return true;
  }
  const c = sheetsCollab();
  if (c && c.isShared && c.isShared()) {
    try {
      const info = c.getRoomInfo ? c.getRoomInfo() : {};
      if (info && info.isOwner && String(info.docId || '') === String(meta.id)) return true;
    } catch (_) {}
  }
  return false;
}
function ecSheetsSharedGuestEntry() {
  const rec = ecSheetsLiveRecord();
  if (!rec || !rec.roomId) return null;
  if (!(rec.member || rec.isOwner === false)) return null;
  const roomId = String(rec.roomId);
  const resumeId = String(rec.docId || rec.localDocId || ('_collab_' + roomId));
  return {
    id: '_collab_' + roomId,
    title: String(rec.title || 'Shared workbook').slice(0, 180),
    updatedAt: Number(rec.at) || Date.now(),
    _isCollabWorkbook: true,
    _collabSessionId: roomId,
    _resumeDocId: resumeId
  };
}
function ecSheetsCollabSignature() {
  const rec = ecSheetsLiveRecord();
  let active = '';
  try {
    const c = sheetsCollab();
    if (c && c.isShared && c.isShared()) {
      const info = c.getRoomInfo ? c.getRoomInfo() : {};
      active = [info.roomId || '', info.docId || '', info.role || '', info.isOwner ? '1' : '0'].join(':');
    }
  } catch (_) {}
  return JSON.stringify({
    rec: rec ? [rec.roomId || '', rec.docId || '', rec.localDocId || '', rec.title || '', !!rec.isOwner, !!rec.member] : null,
    active
  });
}
function syncSheetsWelcomeCollabState() {
  if (!isWelcomeVisible()) return;
  const sig = ecSheetsCollabSignature();
  if (sig === _welcomeCollabSignature) return;
  renderWelcomeCards();
}
let _sheetsSharedOpening = false;
async function openSharedWorkbookEntry(entry) {
  if (!entry || !entry._isCollabWorkbook || _sheetsSharedOpening) return;
  const c = sheetsCollab();
  if (!c) return;
  _sheetsSharedOpening = true;
  try {
    if (ecSheetsSharedActive()) await suspendSheetsSharing();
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
    if (!ok) syncSheetsWelcomeCollabState();
  } finally { _sheetsSharedOpening = false; }
}
async function suspendSheetsSharing() {
  const c = sheetsCollab();
  if (!c || !c.isShared || !c.isShared() || !c.suspend) return false;
  try { await flushIfDirty(); } catch (_) {}
  try { return await c.suspend(); } catch (_) { return false; }
}
async function openWorkbook(id, logOpen) {
  if (ecSheetsSharedActive()) await suspendSheetsSharing();
  try {
    await flushIfDirty();
    const doc = await IO.loadDoc(id);
    if (!doc || !doc.data) { toast('Workbook not found', 'error'); return; }
    deserializeWorkbook(Object.assign({ savedAt: doc.savedAt }, doc.data));
    Persistence.setDocId(WB.id);
    H.undo.length = 0; H.redo.length = 0;
    updateUndoRedoUI();
    activateEditor();
    const suspended = sheetsCollab();
    if (suspended && suspended.resumeFor) {
      try { await suspended.resumeFor(id); } catch (_) {}
    } else if (suspended && suspended.isSuspendedFor && suspended.isSuspendedFor(id) && suspended.resume) {
      try { await suspended.resume(); } catch (_) {}
    }
    updateOwnedUrl();
    toast('Opened "' + (WB.title || 'Untitled workbook') + '"', 'success');
    if (logOpen !== false) {
      try { window.EmeraldHistory.action('Opened spreadsheet \u201C' + (WB.title || 'Untitled workbook') + '\u201D'); } catch (_) {}
    }
  } catch (e) { toast('Could not open workbook', 'error'); }
}
async function welcomeNew() {
  if (ecSheetsSharedActive()) await suspendSheetsSharing();
  await flushIfDirty();
  const wb = newWorkbookData('Untitled workbook');
  deserializeWorkbook(wb);
  Persistence.setDocId(WB.id);
  H.undo.length = 0; H.redo.length = 0;
  updateUndoRedoUI();
  activateEditor();
  updateOwnedUrl();
  Persistence.markDirty();
  Persistence.flush();
  try { window.EmeraldHistory.action('Created spreadsheet'); } catch (_) {}
}
async function welcomeImport() {
  if (ecSheetsSharedActive()) await suspendSheetsSharing();
  await flushIfDirty();
  deserializeWorkbook(newWorkbookData('Untitled workbook'));
  Persistence.setDocId(WB.id);
  H.undo.length = 0; H.redo.length = 0;
  importFileDialog();
}
async function closeWorkbookToWelcome() {
  if (ecSheetsSharedActive()) await suspendSheetsSharing();
  else flushIfDirty();
  updateOwnedUrl(true);
  showWelcomeScreen(true);
}

function updateOwnedUrl(forceClear) {
  try {
    if (window.EmeraldCollab && window.EmeraldCollab.hasSharedIntent && window.EmeraldCollab.hasSharedIntent('sheets')) {
      const sharedUrl = new URL(location.href);
      if (sharedUrl.searchParams.has('owned')) {
        sharedUrl.searchParams.delete('owned');
        history.replaceState({}, document.title, sharedUrl.pathname + sharedUrl.search + sharedUrl.hash);
      }
      return;
    }
    if (!forceClear && WB && WB.id && WB._persist !== false) {
      const url = new URL(location.href);
      url.searchParams.set('owned', WB.id);
      history.replaceState({}, document.title, url);
    } else if (location.search) {
      history.replaceState({}, document.title, location.pathname);
    }
  } catch (e) {}
}

function fileModalOpen() { const m = $('#fileModal'); return !!(m && m.classList.contains('show')); }
function syncFileModalNameInput() {
  const n = $('#fileModalNameInput');
  if (n) n.value = WB.title || 'Untitled workbook';
}
function openFileModal() {
  const modal = $('#fileModal');
  if (!modal) return;
  syncFileModalNameInput();
  modal.classList.add('show');
}
function commitFileModalRename() {
  const n = $('#fileModalNameInput');
  if (!n) return;
  const t = n.value.trim() || 'Untitled workbook';
  if (t !== WB.title) {
    WB.title = t;
    Persistence.markDirty();
  }
}
function closeFileModal() {
  const modal = $('#fileModal');
  if (!modal) return;
  if (!ecSheetsViewOnly()) commitFileModalRename();
  modal.classList.add('closing');
  setTimeout(() => { modal.classList.remove('show'); modal.classList.remove('closing'); }, 250);
  returnToHomeTab();
}
function returnToHomeTab() {
  if (activeRibbonTab === 'Home') return;
  activeRibbonTab = 'Home';
  const tabsBar = $('#ribbon-tabs');
  tabsBar.querySelectorAll('.ribbon-tab').forEach(t => {
    const on = t.dataset.tab === 'home';
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', on);
  });
  positionRibbonIndicator();
  swapRibbonBody();
}
function deleteCurrentWorkbook() {
  if (ecSheetsSharedGuest()) { toast('Only the owner can delete this workbook', 'info'); return; }
  const deletedTitle = WB.title || 'Untitled workbook';
  confirmDialog('Delete Workbook', 'Delete "' + deletedTitle + '"? It will move to Drive Trash and be deleted forever after 30 days.', async () => {
    if (ecSheetsSharedGuest()) return;
    const deletedId = WB.id;
    // Deleting a shared workbook ends live collaboration for everyone; the
    // owner's local copy is then trashed and the editor resets to welcome.
    const sc = sheetsCollab();
    let endCollabForDelete = null;
    if (sc && sc.endForDelete && ((sc.isShared && sc.isShared()) || (sc.isSuspendedFor && sc.isSuspendedFor(deletedId)))) {
      try { endCollabForDelete = sc.endForDelete(deletedId); } catch (e) {}
    }
    try { await Persistence.flush(); } catch (e) {}
    let trashedOk = false;
    try { trashedOk = await IO.trashDoc(deletedId); } catch (e) {}
    if (!trashedOk) { try { await IO.deleteDoc(deletedId); } catch (e) {} }

    clearTimeout(Persistence.timer); Persistence.timer = 0;
    Persistence.state = 'saved';
    updateSaveStatus();
    deserializeWorkbook(newWorkbookData());
    WB._persist = false;
    Persistence.setDocId(WB.id);
    H.undo.length = 0; H.redo.length = 0;
    updateUndoRedoUI();
    showWelcomeScreen(true);
    updateOwnedUrl();
    if (endCollabForDelete) { try { await endCollabForDelete; } catch (e) {} }
    toast(trashedOk ? 'Workbook moved to Drive Trash' : 'Workbook deleted', 'success');
    try { window.EmeraldHistory.action('Deleted spreadsheet \u201C' + deletedTitle + '\u201D'); } catch (_) {}
  });
}
async function openDocumentsDialog() {
  let docs = [];
  try { docs = await IO.allDocs(); } catch (e) { toast('Could not read browser storage', 'error'); return; }
  docs.sort((a, b) => (b.doc.savedAt || 0) - (a.doc.savedAt || 0));
  const content = el('<div><div class="listbox" id="doc-list"></div><div class="hint">Spreadsheets are stored in this browser and synced to your account.</div></div>');
  const list = content.querySelector('#doc-list');
  if (!docs.length) list.innerHTML = '<div class="list-row"><span class="sub">No saved documents yet.</span></div>';
  for (const d of docs) {
    const data = d.doc.data || {};
    const sheetCount = (data.sheets || []).length;
    const active = d.id === WB.id;
    const row = el('<div class="list-row' + (active ? ' selected' : '') + '"><span class="grow"><b>' + escapeHtml(data.title || 'Untitled') + '</b>' + (active ? ' <span class="sub">(open)</span>' : '') + '<div class="sub">' + sheetCount + ' sheet(s) · saved ' + (d.doc.savedAt ? new Date(d.doc.savedAt).toLocaleString() : 'never') + '</div></span>' +
      (active ? '' : '<button class="btn small" data-open>Open</button>') +
      '<button class="btn small" data-del title="Delete document">' + icon('trash') + '</button></div>');
    const openBtn = row.querySelector('[data-open]');
    if (openBtn) openBtn.addEventListener('click', async () => {
      try {
        await Persistence.flush();
        const doc = await IO.loadDoc(d.id);
        deserializeWorkbook(Object.assign({ savedAt: doc.savedAt }, doc.data));
        H.undo.length = 0; H.redo.length = 0;
        updateUndoRedoUI();
        rebuildAllDeps();
        bootChrome();
        setActiveSheet(WB.activeSheetId);
        Persistence.setDocId(WB.id);
        Persistence.markDirty();
        updateOwnedUrl();
        closeModalStack();
        toast('Opened "' + WB.title + '"', 'success');
        try { window.EmeraldHistory.action('Opened spreadsheet \u201C' + (WB.title || 'Untitled workbook') + '\u201D'); } catch (_) {}
      } catch (e) { toast('Could not open document', 'error'); }
    });
    row.querySelector('[data-del]').addEventListener('click', async () => {
      if (ecSheetsSharedGuest()) { toast('Only the owner can delete this workbook', 'info'); return; }
      confirmDialog('Delete Document', 'Delete "' + escapeHtml(data.title || 'Untitled') + '"? It will move to Drive Trash and be deleted forever after 30 days.', async () => {
        if (ecSheetsSharedGuest()) return;
        const sc = sheetsCollab();
        let endCollabForDelete = null;
        if (sc && sc.endForDelete && ((sc.isShared && sc.isShared()) || (sc.isSuspendedFor && sc.isSuspendedFor(d.id)))) {
          try { endCollabForDelete = sc.endForDelete(d.id); } catch (e) {}
        }
        if (d.id === WB.id) { try { await Persistence.flush(); } catch (e) {} }
        const trashedOk = await IO.trashDoc(d.id).catch(() => false);
        if (!trashedOk) await IO.deleteDoc(d.id);
        if (endCollabForDelete) { try { await endCollabForDelete; } catch (e) {} }
        try { window.EmeraldHistory.action('Deleted spreadsheet \u201C' + (data.title || 'Untitled workbook') + '\u201D'); } catch (_) {}
        if (d.id === WB.id) {
          clearTimeout(Persistence.timer); Persistence.timer = 0;
          Persistence.state = 'saved';
          updateSaveStatus();
          deserializeWorkbook(newWorkbookData());
          WB._persist = false;
          Persistence.setDocId(WB.id);
          H.undo.length = 0; H.redo.length = 0;
          updateUndoRedoUI();
          closeModalStack();
          showWelcomeScreen(true);
          updateOwnedUrl();
          return;
        }
        try {
          const du = new URL(location.href);
          let changed = false;
          if (du.searchParams.get('owned') === String(d.id)) { du.searchParams.delete('owned'); changed = true; }
          if (du.searchParams.has('shared') && !ecSheetsSharedActive()) { du.searchParams.delete('shared'); changed = true; }
          if (changed) history.replaceState({}, document.title, du.pathname + du.search + du.hash);
        } catch (_) {}
        openDocumentsDialog();
      });
    });
    list.appendChild(row);
  }
  openModal({ title: 'Saved Documents', width: 520, content, buttons: [{ label: 'Close' }] });
}

let activePopup = null;
let activeSheetTabContextMenu = null;
function popupOpen() { return !!activePopup; }
function closePopups() {
  closeSheetTabContextMenu();
  if (activePopup) {
    const p = activePopup;
    activePopup = null;
    if (SmoothScroll.reduced) p.remove();
    else { p.classList.add('closing'); p.style.pointerEvents = 'none'; setTimeout(() => p.remove(), 110); }
  }
}
function showPopup(content, anchor, opts = {}) {
  closePopups();
  const root = $('#popup-root');
  let pop;
  if (content instanceof Element && content.classList.contains('popup')) pop = content;
  else { pop = el('<div class="popup"></div>'); if (typeof content === 'string') pop.innerHTML = content; else if (content instanceof Element) pop.appendChild(content); }
  if (opts.width) pop.style.width = opts.width + 'px';
  root.appendChild(pop);
  const rect = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: opts.x || 0, bottom: opts.y || 0, top: opts.y || 0, right: opts.x || 0, width: 0, height: 0 };
  let x = opts.x != null ? opts.x : rect.left;
  let y = opts.y != null ? opts.y : rect.bottom + 2;
  if (anchor && !opts.x) { x = rect.left; y = rect.bottom + 2; }
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  x = clamp(x, 4, window.innerWidth - pw - 6);
  y = clamp(y, 4, window.innerHeight - ph - 6);
  pop.style.left = x + 'px';
  pop.style.top = y + 'px';
  activePopup = pop;
  setTimeout(() => {
    const closer = ev => {
      if (activePopup && !activePopup.contains(ev.target)) { closePopups(); }
      document.removeEventListener('mousedown', closer);
    };
    document.addEventListener('mousedown', closer);
  }, 0);
  return pop;
}
function buildMenuItems(items) {
  const frag = document.createDocumentFragment();
  for (const it of items) {
    if (!it) continue;
    if (it.sep) { frag.appendChild(el('<div class="popup-sep"></div>')); continue; }
    if (it.title) { frag.appendChild(el('<div class="popup-title">' + escapeHtml(it.title) + '</div>')); continue; }
    const row = el('<div class="popup-item' + (it.disabled ? ' disabled' : '') + (it.checked ? ' checked' : '') + (it.danger ? ' danger' : '') + '" role="menuitem' + (it.disabled ? 'disabled' : '') + '" tabindex="-1">' +
      (it.checked !== undefined ? '<span class="pi-check">' + (it.checked ? icon('check') : '') + '</span>' : '<span class="pi-icon">' + (it.icon ? icon(it.icon) : '') + '</span>') +
      '<span class="pi-label">' + escapeHtml(it.label) + '</span>' +
      (it.submenu ? '<span class="pi-sub">▸</span>' : '') +
      (it.shortcut ? '<span class="pi-shortcut">' + escapeHtml(it.shortcut) + '</span>' : '') +
      '</div>');
    if (it.submenu && !it.disabled) {
      row.addEventListener('mouseenter', () => {
        let sub = row.querySelector('.popup.sub');
        if (!sub) {
          sub = el('<div class="popup sub"></div>');
          sub.appendChild(buildMenuItems(it.submenu));
          row.appendChild(sub);
          const rr = row.getBoundingClientRect();
          sub.style.position = 'fixed';
          sub.style.left = Math.min(rr.right - 4, window.innerWidth - sub.offsetWidth - 8) + 'px';
          sub.style.top = Math.min(rr.top, window.innerHeight - sub.offsetHeight - 8) + 'px';
          sub.style.zIndex = '95';
          const leave = () => { setTimeout(() => { if (!sub.matches(':hover')) { sub.remove(); row.removeEventListener('mouseleave', leave); } }, 60); };
          row.addEventListener('mouseleave', leave);
        }
      });
    } else if (!it.disabled) {
      row.addEventListener('click', () => { closePopups(); if (it.action) it.action(); });
    }
    frag.appendChild(row);
  }
  return frag;
}
function showPopupMenu(items, x, y) {
  closePopups();
  closeSheetTabContextMenu();
  const pop = el('<div class="popup" role="menu"></div>');
  pop.appendChild(buildMenuItems(items));
  const root = $('#popup-root');
  root.appendChild(pop);
  pop.style.left = clamp(x, 4, window.innerWidth - pop.offsetWidth - 6) + 'px';
  pop.style.top = clamp(y, 4, window.innerHeight - pop.offsetHeight - 6) + 'px';
  activePopup = pop;
  setTimeout(() => {
    const closer = ev => { if (activePopup && !activePopup.contains(ev.target)) closePopups(); document.removeEventListener('mousedown', closer); };
    document.addEventListener('mousedown', closer);
  }, 0);
  return pop;
}

const CTX_TITLE_ICON = {
  sheet: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="3" x2="9" y2="21"/>',
  col: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M9 4v16M15 4v16"/>',
  row: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M4 9h16M4 15h16"/>',
  cell: '<rect x="4" y="4" width="16" height="16" rx="1"/><rect x="9" y="9" width="6" height="6" rx=".6" fill="currentColor" stroke="none" opacity=".32"/>'
};
function hideGlobalContextMenu() {
  try { if (typeof hideContextMenu === 'function') hideContextMenu(); } catch (_) {}
}
function rangeLabel(r1, c1, r2, c2) {
  const a = colName(c1) + (r1 + 1), b = colName(c2) + (r2 + 1);
  return a === b ? a : a + ':' + b;
}
function showContextMenuPanel(opts) {
  if (ecSheetsViewOnly()) return null;
  closePopups();
  closeSheetTabContextMenu();
  hideGlobalContextMenu();
  const menu = el('<div class="rightclick-menu sheet-context-menu" role="menu" style="display:block;pointer-events:auto;"></div>');
  const section = el('<div class="context-section"></div>');
  const title = el('<span class="context-title"></span>');
  const shapes = CTX_TITLE_ICON[opts.icon] || CTX_TITLE_ICON.sheet;
  title.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:none">' + shapes + '</svg><span></span>';
  title.lastChild.textContent = opts.title;
  section.appendChild(title);
  for (const it of opts.items) {
    if (!it || it.sep) continue;
    const a = el('<a></a>');
    const label = el('<span class="ctx-label"></span>');
    label.textContent = it.label;
    a.appendChild(label);
    if (it.danger) a.classList.add('ctx-danger');
    if (it.disabled) a.classList.add('ctx-disabled');
    a.setAttribute('role', 'menuitem');
    if (it.disabled) a.setAttribute('aria-disabled', 'true');
    else a.addEventListener('click', ev => { ev.stopPropagation(); closeSheetTabContextMenu(); if (it.action) it.action(); });
    section.appendChild(a);
  }
  menu.appendChild(section);
  document.body.appendChild(menu);
  menu.style.left = clamp(opts.x, 4, window.innerWidth - menu.offsetWidth - 6) + 'px';
  menu.style.top = clamp(opts.y, 4, window.innerHeight - menu.offsetHeight - 6) + 'px';
  activeSheetTabContextMenu = menu;
  setTimeout(() => {
    const closer = ev => { if (activeSheetTabContextMenu && !activeSheetTabContextMenu.contains(ev.target)) closeSheetTabContextMenu(); };
    document.addEventListener('mousedown', closer, true);
    menu._closer = closer;
  }, 0);
  return menu;
}
function showSheetTabContextMenu(x, y, sh, tab) {
  if (ecSheetsViewOnly()) return;
  showContextMenuPanel({
    x, y, icon: 'sheet', title: 'Sheet',
    items: [
      { label: 'Insert Sheet', action: () => addSheet(sh.id) },
      { label: 'Delete Sheet', danger: true, action: () => deleteSheetById(sh.id) },
      { label: 'Rename', action: () => beginTabRename(sh, tab) },
      { label: 'Duplicate', action: () => duplicateSheetById(sh.id) },
      { label: 'Move Left', action: () => moveSheetDelta(sh.id, -1) },
      { label: 'Move Right', action: () => moveSheetDelta(sh.id, 1) }
    ]
  });
}
function closeSheetTabContextMenu() {
  if (activeSheetTabContextMenu) {
    const m = activeSheetTabContextMenu;
    activeSheetTabContextMenu = null;
    if (m._closer) document.removeEventListener('mousedown', m._closer, true);
    m.remove();
  }
}
function showCellContextMenu(x, y) {
  const shCtx = activeSheet();
  const rg = activeSelRange();
  const hasNote = !!noteAt(shCtx, SEL.active.r, SEL.active.c);
  const cell = shCtx.cells.get(key(SEL.active.r, SEL.active.c));
  const isFormula = !!(cell && cell.f);
  const multi = rg.r1 !== rg.r2 || rg.c1 !== rg.c2;
  showContextMenuPanel({
    x, y, icon: 'cell',
    title: (multi ? 'Cells ' : 'Cell ') + rangeLabel(rg.r1, rg.c1, rg.r2, rg.c2),
    items: [
      { label: 'Cut', action: () => doCopy(true) },
      { label: 'Copy', action: () => doCopy(false) },
      { label: 'Paste', action: () => { armPaste(); toast('Press Ctrl+V to paste', 'info', 1600); } },
      { label: 'Insert Row Above', action: () => insertRowsAt('above') },
      { label: 'Insert Row Below', action: () => insertRowsAt('below') },
      { label: 'Insert Column Before', action: () => insertColsAt('left') },
      { label: 'Insert Column After', action: () => insertColsAt('right') },
      { label: 'Delete Rows', danger: true, action: () => { const rows = selRows(); deleteRows(rows[0], rows.length); } },
      { label: 'Delete Columns', danger: true, action: () => { const cols = selCols(); deleteCols(cols[0], cols.length); } },
      { label: 'New Comment', action: () => openCommentDialog(SEL.active.r, SEL.active.c) },
      hasNote ? { label: 'Reply to Comment…', action: () => { showNoteThreadPopover(shCtx, SEL.active.r, SEL.active.c, cellScreenRect(shCtx, SEL.active.r, SEL.active.c), true); } } : null,
      hasNote ? { label: 'Delete Note', action: () => { setNote(shCtx, SEL.active.r, SEL.active.c, ''); toast('Note deleted', 'info', 1200); } } : null,
      { label: 'Merge Across', action: () => mergeSelection('across') },
      { label: 'Unmerge', action: () => mergeSelection('unmerge') },
      { label: 'Trace Precedents', disabled: !isFormula, action: () => { Audit.mode = 'prec'; requestPaint(); } },
      { label: 'Trace Dependents', action: () => { Audit.mode = Audit.mode === 'dep' ? null : 'dep'; requestPaint(); } }
    ]
  });
}
function showRowContextMenu(x, y) {
  const rows = selRows();
  const multi = rows.length > 1;
  showContextMenuPanel({
    x, y, icon: 'row',
    title: (multi ? 'Rows ' : 'Row ') + (multi ? (rows[0] + 1) + ':' + (rows[rows.length - 1] + 1) : (rows[0] + 1)),
    items: [
      { label: 'Insert Rows Above', action: () => insertRowsAt('above') },
      { label: 'Insert Rows Below', action: () => insertRowsAt('below') },
      { label: 'Delete Rows', danger: true, action: () => deleteRows(rows[0], rows.length) },
      { label: 'Row Height…', action: () => promptRowHeight() },
      { label: 'AutoFit Row Height', action: () => { rows.forEach(r => autoFitSize('row', r)); } },
      { label: 'Hide Rows', action: () => setRowsHidden(rows, true) },
      { label: 'Unhide Rows', action: () => unhideRowsMenu(x, y) }
    ]
  });
}
function showColContextMenu(x, y) {
  const cols = selCols();
  const multi = cols.length > 1;
  showContextMenuPanel({
    x, y, icon: 'col',
    title: (multi ? 'Columns ' : 'Column ') + (multi ? colName(cols[0]) + ':' + colName(cols[cols.length - 1]) : colName(cols[0])),
    items: [
      { label: 'Insert Columns Left', action: () => insertColsAt('left') },
      { label: 'Insert Columns Right', action: () => insertColsAt('right') },
      { label: 'Delete Columns', danger: true, action: () => deleteCols(cols[0], cols.length) },
      { label: 'Column Width…', action: () => promptColWidth() },
      { label: 'AutoFit Column Width', action: () => { cols.forEach(c => autoFitSize('col', c)); } },
      { label: 'Hide Columns', action: () => setColsHidden(cols, true) },
      { label: 'Unhide Columns', action: () => unhideColsMenu(x, y) }
    ]
  });
}
function unhideRowsMenu(x, y) {
  const sh = activeSheet();
  const hidden = [];
  for (const [i, m] of sh.rows.meta) if (m.hidden) hidden.push(+i);
  if (!hidden.length) { toast('No hidden rows on this sheet', 'info'); return; }
  showPopupMenu(hidden.slice(0, 40).map(r => ({ label: 'Row ' + (r + 1), action: () => setRowsHidden([r], false) })), x, y);
}
function unhideColsMenu(x, y) {
  const sh = activeSheet();
  const hidden = [];
  for (const [i, m] of sh.cols.meta) if (m.hidden) hidden.push(+i);
  if (!hidden.length) { toast('No hidden columns on this sheet', 'info'); return; }
  showPopupMenu(hidden.slice(0, 40).map(c => ({ label: 'Column ' + colName(c), action: () => setColsHidden([c], false) })), x, y);
}

let toastTimer = 0;

function _toastIcon(rawMsg, type) {
  const msg = String(rawMsg || '').replace(/^\s*[\u2705\u2714\u2716\u2728\u26a0\ufe0f\u2757\u2753\u2139]+\s*/u, '').trim();
  const m = msg.toLowerCase();
  const INK = '#111';
  const svg = paths => '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="' + INK + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>';

  if (m.indexOf('reconnected') !== -1) return { icon: svg('<polyline points="20 6 9 17 4 12"/>'), msg };
  if (m.indexOf('reconnect') !== -1) return { icon: svg('<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>'), msg };

  if (m.indexOf('generating') === 0 || m.indexOf('importing') === 0 || m.indexOf('reading') === 0 ||
      m.indexOf('loading') === 0 || m.indexOf('tracing') === 0 || m.indexOf('this may take') !== -1) {
    return { icon: svg('<line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/>'), msg };
  }

  if (m.indexOf('clipboard') !== -1 || m.indexOf('copied') !== -1 || m.indexOf('pasted') !== -1 || m.indexOf('paste ') !== -1) {
    return { icon: svg('<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'), msg };
  }

  if (m.indexOf('failed') !== -1 || m.indexOf('error') !== -1 || m.indexOf('could not') !== -1 ||
      m.indexOf('couldn') !== -1 || m.indexOf('not supported') !== -1 || m.indexOf('unavailable') !== -1 ||
      m.indexOf('not found') !== -1 || m.indexOf('denied') !== -1 || m.indexOf('invalid') !== -1 ||
      m.indexOf('skipping') !== -1 || m.indexOf('import failed') !== -1) {
    return { icon: svg('<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>'), msg };
  }

  if (m.indexOf('must have') !== -1 || m.indexOf('must be') !== -1 || m.indexOf('must start') !== -1 ||
      m.indexOf('must contain') !== -1 || m.indexOf('cannot') !== -1 ||
      m.indexOf('can\'t') !== -1 || m.indexOf('select ') !== -1 || m.indexOf('nothing to') !== -1 ||
      m.indexOf('no headings') !== -1 || m.indexOf('no text') !== -1 || m.indexOf('no image') !== -1 ||
      m.indexOf('no matches') !== -1 || m.indexOf('no hidden') !== -1 || m.indexOf('no duplicate') !== -1 ||
      m.indexOf('no list') !== -1 || m.indexOf('no sheets') !== -1 || m.indexOf('no data') !== -1 ||
      m.indexOf('enter a ') !== -1 || m.indexOf('enter at least') !== -1 || m.indexOf('provide a url') !== -1 ||
      m.indexOf('at least one') !== -1 || m.indexOf('at least two') !== -1 || m.indexOf('is empty') !== -1 ||
      m.indexOf('is part of') !== -1 || m.indexOf('outside the filtered') !== -1 || m.indexOf('only visible') !== -1 ||
      m.indexOf('limited to') !== -1 || m.indexOf('must contain') !== -1 || m.indexOf('coming soon') !== -1) {
    return { icon: svg('<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>'), msg };
  }

  if (m.indexOf('deleted') !== -1 || m.indexOf('removed') !== -1) {
    return { icon: svg('<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>'), msg };
  }

  if (m.indexOf('%') !== -1 || m.indexOf('halfway') !== -1 || m.indexOf('goal') !== -1 || m.indexOf('well done') !== -1 || m.indexOf('benchmark') !== -1) {
    return { icon: svg('<circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/>'), msg };
  }

  if (m.indexOf('mode') !== -1 || m.indexOf('calculation') !== -1 || m.indexOf('read-only') !== -1 || m.indexOf('final') !== -1) {
    return { icon: svg('<circle cx="12" cy="12" r="3"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/><path d="M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12"/>'), msg };
  }

  if (m.indexOf('saved') !== -1 || m.indexOf('inserted') !== -1 ||
      m.indexOf('applied') !== -1 || m.indexOf('added') !== -1 || m.indexOf('created') !== -1 || m.indexOf('restored') !== -1 ||
      m.indexOf('exported') !== -1 || m.indexOf('imported') !== -1 || m.indexOf('merged') !== -1 || m.indexOf('complete') !== -1 ||
      m.indexOf('finished') !== -1 || m.indexOf('fixed') !== -1 || m.indexOf('cleared') !== -1 || m.indexOf('unlocked') !== -1 ||
      m.indexOf('updated') !== -1 || m.indexOf('jumped to') !== -1 || m.indexOf('toggled') !== -1 || m.indexOf('stopped') !== -1 ||
      m.indexOf('reset') !== -1 || m.indexOf('protected') !== -1 || m.indexOf('marked') !== -1 || m.indexOf('defined') !== -1 ||
      m.indexOf('recalculated') !== -1 || m.indexOf('replaced') !== -1 || m.indexOf('rebuilt') !== -1 || m.indexOf('used') !== -1 ||
      m.indexOf('hidden') !== -1 || m.indexOf('split into') !== -1 || m.indexOf('opened') !== -1 || m.indexOf('reverted') !== -1 ||
      m.indexOf('replayed') !== -1 || m.indexOf('enabled') !== -1 || m.indexOf('formatted as table') !== -1) {
    return { icon: svg('<polyline points="20 6 9 17 4 12"/>'), msg };
  }

  return { icon: svg('<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>'), msg };
}
function toast(msg, type = 'info', ms = 2600) {
  const t = $('#toast');
  if (!t) return;
  const pair = _toastIcon(msg, type);
  const outer = document.createElement('span');
  outer.style.cssText = 'display:flex;align-items:center;gap:10px;';
  const iconSpan = document.createElement('span');
  iconSpan.style.cssText = 'display:inline-flex;flex-shrink:0;';
  iconSpan.innerHTML = pair.icon;
  const msgSpan = document.createElement('span');
  msgSpan.textContent = pair.msg;
  outer.appendChild(iconSpan);
  outer.appendChild(msgSpan);
  t.replaceChildren(outer);
  t.className = 'toast show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = 'toast'; }, ms);
}

let _sheetsDisconnected = false;
let _sheetsReconnectTimer = null;
let _sheetsDisconnectDialog = null;
function setupConnectionMonitor() {
  const onOffline = () => {
    if (_sheetsDisconnected) return;
    _sheetsDisconnected = true;
    toast('Reconnecting…', 'info', 99999);
    _sheetsReconnectTimer = setTimeout(() => {
      if (_sheetsDisconnected) showDisconnectModal();
    }, 15000);
  };
  const onOnline = () => {
    if (!_sheetsDisconnected) return;
    _sheetsDisconnected = false;
    clearTimeout(_sheetsReconnectTimer);
    _sheetsReconnectTimer = null;

    if (!_sheetsDisconnectDialog) toast('Reconnected!', 'success', 4000);
  };
  window.addEventListener('offline', onOffline);
  window.addEventListener('online', onOnline);
}
function showDisconnectModal() {
  if (_sheetsDisconnectDialog) return;
  const body = el('<div><p style="font-size:14px;color:#383838;text-align:center;margin:0;font-family:\'DM Sans\',sans-serif;line-height:1.6;">Your internet connection was lost. Check your connection then reload to continue working.</p></div>');
  _sheetsDisconnectDialog = openModal({
    title: 'Connection Lost',
    width: 380,
    confirm: true,
    content: body,
    buttons: [{ label: 'Reload', primary: true, onClick: () => { window.location.reload(); return true; } }]
  });
  const iconEl = _sheetsDisconnectDialog && _sheetsDisconnectDialog.modal
    ? _sheetsDisconnectDialog.modal.querySelector('.modal-icon') : null;
  if (iconEl) {
    iconEl.style.background = '#ee5a52';
    iconEl.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.56 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>';
  }
}
function hideDisconnectModal() {
  if (_sheetsDisconnectDialog) {
    try { _sheetsDisconnectDialog.close(); } catch (e) {  }
    _sheetsDisconnectDialog = null;
  }
}

const modalStack = [];
function modalIconFor(title) {
  const t = (title || '').toLowerCase();
  const map = [
    ['delete', 'trash'], ['function', 'sigma'], ['chart', 'chartCol'],
    ['sort', 'sort'], ['filter', 'filter'], ['saved documents', 'folder'],
    ['document', 'file'], ['workbook', 'file'], ['import', 'import'], ['export', 'export'],
    ['print', 'print'], ['save', 'save'], ['named range', 'nameBox'], ['insert', 'plus'],
    ['merge', 'merge'], ['format', 'styles'], ['cells', 'grid'], ['rows', 'rowInsert'],
    ['columns', 'colInsert'], ['new sheet', 'plusSheet'], ['sheet', 'plusSheet'], ['name', 'text']
  ];
  for (const [k, v] of map) if (t.indexOf(k) !== -1) return v;
  return null;
}
function openModal({ title, width, content, buttons, onClose, icon: iconOverride = null, confirm = false, noCloseX = false, centerFoot = false }) {
  const overlay = el('<div class="modal-overlay"><div class="modal" role="dialog" aria-modal="true" aria-label="' + escapeHtml(title) + '"></div></div>');
  const modal = overlay.querySelector('.modal');
  if (width) modal.style.width = width + 'px';
  const iconName = iconOverride || modalIconFor(title) || 'info';
  const danger = (buttons || []).some(b => b.danger) || iconName === 'trash';
  modal.classList.add(confirm ? 'confirm' : 'form');
  if (danger) modal.classList.add('danger');

  const head = el('<div class="modal-head"><div class="modal-icon">' + icon(iconName) + '</div><div class="modal-title">' + escapeHtml(title) + '</div>' + ((confirm || noCloseX) ? '' : '<button class="modal-x" aria-label="Close dialog">' + icon('x') + '</button>') + '</div>');
  if (danger) head.querySelector('.modal-icon').classList.add('danger');
  const body = el('<div class="modal-body"></div>');
  if (typeof content === 'string') body.innerHTML = content;
  else if (content instanceof Element) body.appendChild(content);
  const foot = el('<div class="modal-foot' + (centerFoot ? ' center' : '') + '"></div>');
  (buttons || [{ label: 'Close' }]).forEach(b => {
    if (!confirm && !b.onClick && (b.label === 'Cancel' || b.label === 'Close') && !b.primary && !b.danger) return;
    const btn = el('<button class="btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : '') + (b.ghost ? ' ghost' : '') + (b.sm ? ' sm' : '') + '">' + escapeHtml(b.label) + '</button>');
    btn.addEventListener('click', async () => {
      let ok = true;
      if (b.onClick) ok = await b.onClick() !== false;
      if (ok !== false && b.label !== 'Add Rule') closeModal(overlay);
    });
    foot.appendChild(btn);
  });
  modal.appendChild(head); modal.appendChild(body); modal.appendChild(foot);
  $('#modal-root').appendChild(overlay);
  modalStack.push(overlay);
  const close = () => closeModal(overlay);
  const xBtn = head.querySelector('.modal-x');
  if (xBtn) xBtn.addEventListener('click', close);
  overlay.addEventListener('mousedown', e => { if (e.target === overlay) close(); });

  overlay.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    else if (e.key === 'Tab') {
      const focusables = modal.querySelectorAll('button, input, select, textarea, [tabindex]');
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  const firstInput = modal.querySelector('input, select, textarea, button.primary');
  if (firstInput) setTimeout(() => firstInput.focus(), 30);
  return { close, modal, body };
}
function closeModal(overlay) {
  const i = modalStack.indexOf(overlay);
  if (i !== -1) modalStack.splice(i, 1);
  if (SmoothScroll.reduced) { overlay.remove(); return; }
  overlay.classList.add('closing');
  const mdl = overlay.querySelector('.modal');
  if (mdl) mdl.classList.add('closing');
  setTimeout(() => overlay.remove(), 140);
}
function closeModalStack() { while (modalStack.length) closeModal(modalStack[modalStack.length - 1]); }
function confirmDialog(title, message, onOk, onCancel) {
  const body = el('<div style="white-space:pre-wrap">' + escapeHtml(message) + '</div>');
  const danger = modalIconFor(title) === 'trash';
  openModal({
    title, width: 420, content: body, confirm: true,
    buttons: [
      { label: 'Cancel', onClick: () => { if (onCancel) onCancel(); return true; } },
      danger
        ? { label: 'Delete', danger: true, primary: true, onClick: () => { onOk(); return true; } }
        : { label: 'OK', primary: true, onClick: () => { onOk(); return true; } }
    ]
  });
}
function promptDialog(title, label, value, onOk) {
  const content = el('<div><div class="form-row"><label>' + escapeHtml(label) + '</label><div class="fr-input"><input type="text" id="pd-input"></div></div><div class="error-text" id="pd-err"></div></div>');
  const input = content.querySelector('#pd-input');
  input.value = value == null ? '' : value;
  openModal({
    title, width: 420, content,
    buttons: [{ label: 'Cancel' }, { label: 'OK', primary: true, onClick: () => {
      const err = onOk(input.value);
      if (err) { content.querySelector('#pd-err').textContent = err; return false; }
      return true;
    } }]
  });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const btns = document.querySelectorAll('.modal-foot .btn.primary'); if (btns.length) btns[btns.length - 1].click(); } });
}

function openDefineNameDialog() {
  if (ecSheetsViewOnly()) return;
  const sh = activeSheet();
  const rg = activeSelRange();
  const content = el('<div class="define-name-content"><div class="define-name-fields"><div class="form-row"><label for="nm-name">Name</label><div class="fr-input"><input type="text" id="nm-name" placeholder="e.g. Sales2024"></div></div><div class="form-row"><label for="nm-ref">Refers to</label><div class="fr-input"><input type="text" id="nm-ref" value="' + sh.name + '!' + addr(rg.r1, rg.c1) + ':' + addr(rg.r2, rg.c2) + '"></div></div><div class="hint">Names can be used in formulas (e.g. =SUM(Sales2024)) and in the Name Box.</div></div><aside class="define-name-panel" aria-label="Defined names"><h3 class="define-name-list-heading">Defined names</h3><div id="nm-list" class="define-name-list"></div></aside></div>');
  const listBox = content.querySelector('#nm-list');
  function renderNames() {
    listBox.innerHTML = '';
    const keys = Object.keys(WB.names).sort((a, b) => WB.names[a].name.localeCompare(WB.names[b].name));
    if (!keys.length) {
      listBox.appendChild(el('<div class="define-name-empty">No defined names yet</div>'));
      return;
    }
    const list = el('<div class="define-name-listbox" role="list"></div>');
    for (const k of keys) {
      const def = WB.names[k];

      const ref = escapeHtml((def.sheetName || '') + '!' + addr(def.r1, def.c1) + ':' + addr(def.r2, def.c2));
      const row = el('<div class="define-name-row" role="listitem"><span class="define-name-info"><span class="define-name-label">' + escapeHtml(def.name) + '</span><span class="define-name-ref">=' + ref + '</span></span><button class="define-name-delete" type="button" data-del title="Delete named range" aria-label="Delete named range ' + escapeHtml(def.name) + '">' + icon('trash') + '</button></div>');
      row.querySelector('[data-del]').addEventListener('click', () => { delete WB.names[k]; rebuildAllDeps(); renderNames(); updateNameBox(); Persistence.markDirty(); });
      list.appendChild(row);
    }
    listBox.appendChild(list);
  }
  renderNames();
  const dlg = openModal({
    title: 'Define Name', width: 680, icon: 'nameBox', noCloseX: true, centerFoot: true, content,
    buttons: [{ label: 'Close', onClick: () => true }, { label: 'Add', primary: true, onClick: () => {
      const name = content.querySelector('#nm-name').value.trim();
      if (!/^[A-Za-z_][A-Za-z0-9_.]*$/.test(name)) { toast('Names must start with a letter or underscore and contain no spaces', 'error'); return false; }
      const refTxt = content.querySelector('#nm-ref').value.trim();
      let sheetName = sh.name, ref = refTxt;
      const bang = refTxt.lastIndexOf('!');
      if (bang > 0) { sheetName = refTxt.slice(0, bang).replace(/^'|'$/g, ''); ref = refTxt.slice(bang + 1); }
      const target = sheetByName(sheetName);
      if (!target) { toast('Unknown sheet "' + sheetName + '"', 'error'); return false; }
      const parsed = parseRangeText(ref);
      if (!parsed) { toast('Invalid range', 'error'); return false; }
      WB.names[name.toLowerCase()] = { name, sheetId: target.id, sheetName: target.name, r1: parsed.r1, c1: parsed.c1, r2: parsed.r2, c2: parsed.c2 };
      rebuildAllDeps();
      renderNames();
      Persistence.markDirty();
      toast('Named range "' + name + '" defined', 'success');
      return false;
    } }]
  });
  if (dlg) dlg.modal.classList.add('define-name');
}

const RIBBON_FONT_GROUPS = [
  ['Sans-Serif', 'sans-serif', ['DM Sans', 'Arial', 'Helvetica', 'Verdana', 'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Poppins', 'Raleway', 'Nunito', 'Nunito Sans', 'Ubuntu', 'Mulish', 'Noto Sans', 'IBM Plex Sans', 'Fira Sans', 'Karla', 'Oswald', 'Work Sans', 'Quicksand', 'Comfortaa', 'Righteous', 'Josefin Sans', 'Teko', 'Yanone Kaffeesatz', 'Trebuchet MS', 'Tahoma', 'Segoe UI', 'Calibri', 'Helvetica Neue', 'Avenir Next', 'Gill Sans', 'Futura', 'Arial Black', 'Impact', 'Source Sans 3', 'Titillium Web', 'Varela Round', 'Dosis', 'Oxygen', 'Fredoka One']],
  ['Serif', 'serif', ['Georgia', 'Times New Roman', 'Merriweather', 'Lora', 'Libre Baskerville', 'Noto Serif', 'PT Serif', 'Crimson Text', 'Vollkorn', 'Spectral', 'DM Serif Display', 'Abril Fatface', 'Cambria', 'Garamond', 'Palatino Linotype', 'Book Antiqua', 'Josefin Slab']],
  ['Monospace', 'monospace', ['Courier New', 'Courier Prime', 'Fira Code', 'Inconsolata', 'IBM Plex Mono', 'DM Mono', 'Source Code Pro', 'Consolas', 'Lucida Console', 'Menlo', 'Monaco']],
  ['Handwriting', 'cursive', ['Dancing Script', 'Pacifico', 'Lobster', 'Caveat', 'Kalam', 'Permanent Marker', 'Indie Flower', 'Shadows Into Light', 'Architects Daughter', 'Cookie', 'Great Vibes', 'Kaushan Script', 'Sacramento', 'Brush Script MT', 'Comic Sans MS', 'Courgette']]
];
const RIBBON_FONTS = [];
for (const [head, fallback, names] of RIBBON_FONT_GROUPS) {
  RIBBON_FONTS.push({ head });
  for (const n of names) RIBBON_FONTS.push({ value: n, dataLabel: n, html: escapeHtml(n), style: 'font-family:' + n + ',' + fallback + ';' });
}

function openInsertFunctionDialog() {
  if (ecSheetsViewOnly()) return;
  const cats = ['All', ...[...new Set(FUNC_META.map(f => f.cat))]];
  let curCat = 'All', curSel = FUNC_META.find(f => f.name === 'SUM'), lastInsert = 0, items = [];
  const content = el(
    '<div class="fn">' +
      '<div class="fn-side">' +
        '<input type="search" id="fn-search" class="fn-search" placeholder="Search functions" spellcheck="false" autocomplete="off" aria-label="Search functions">' +
        '<div class="fn-cats" id="fn-cats" role="listbox" aria-label="Function categories"></div>' +
      '</div>' +
      '<div class="fn-main">' +
        '<div class="fn-list" id="fn-list" role="listbox" aria-label="Functions"></div>' +
        '<div class="fn-detail">' +
          '<div class="fn-name" id="fn-name"></div>' +
          '<div class="fn-sig" id="fn-sig"></div>' +
          '<div class="fn-desc" id="fn-desc"></div>' +
        '</div>' +
      '</div>' +
    '</div>'
  );
  const catBox = content.querySelector('#fn-cats');
  const listBox = content.querySelector('#fn-list');
  const search = content.querySelector('#fn-search');
  const nameEl = content.querySelector('#fn-name');
  const sigEl = content.querySelector('#fn-sig');
  const descEl = content.querySelector('#fn-desc');

  const argList = f => f.args.slice(f.name.length + 1, -1);

  const catPill = el('<div class="fn-pill" aria-hidden="true"></div>');
  const listPill = el('<div class="fn-pill" aria-hidden="true"></div>');
  const catHov = el('<div class="fn-hov" aria-hidden="true"></div>');
  const listHov = el('<div class="fn-hov" aria-hidden="true"></div>');
  catBox.append(catHov, catPill);
  listBox.append(listHov, listPill);
  let hoverRow = null;
  function syncPill(box, pill) {
    const on = box.querySelector('.selected');
    if (!on) { pill.classList.remove('on'); return; }
    pill.classList.add('on');
    pill.style.height = Math.max(8, on.offsetHeight - 10) + 'px';
    pill.style.transform = 'translateY(' + (on.offsetTop + 5) + 'px)';
  }
  function syncHov(box, hov) {
    const active = box.querySelector('.selected');
    const on = hoverRow && hoverRow.parentElement === box ? hoverRow : null;

    if (!on || on === active) { hov.classList.remove('on'); return; }
    hov.classList.add('on');
    hov.style.height = Math.max(8, on.offsetHeight - 10) + 'px';
    hov.style.transform = 'translateY(' + (on.offsetTop + 5) + 'px)';
  }
  function syncAll() { syncPill(catBox, catPill); syncHov(catBox, catHov); syncPill(listBox, listPill); syncHov(listBox, listHov); }
  function trackHover(box) {
    box.addEventListener('mouseover', e => {
      const r = e.target.closest('.fn-cat, .fn-item');
      if (r === hoverRow) return;
      hoverRow = r;
      syncAll();
    });
    box.addEventListener('mouseleave', () => {
      if (!hoverRow) return;
      hoverRow = null;
      syncAll();
    });
  }

  function renderCats() {
    if (!catBox.querySelector('.fn-cat')) {
      for (const c of cats) {
        const row = el('<div class="fn-cat" role="option">' + escapeHtml(c) + '</div>');
        row.addEventListener('click', () => { if (curCat === c) return; curCat = c; renderCats(); renderList(true); });
        catBox.appendChild(row);
      }
    }

    let i = 0;
    for (const row of catBox.querySelectorAll('.fn-cat')) {
      const on = cats[i++] === curCat;
      row.classList.toggle('selected', on);
      row.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    syncAll();
  }
  function renderList(resetScroll) {
    let list = FUNC_META;
    if (curCat !== 'All') list = FUNC_META.filter(f => f.cat === curCat);
    const q = search.value.trim().toLowerCase();
    if (q) list = list.filter(f => f.name.toLowerCase().includes(q) || f.desc.toLowerCase().includes(q));
    items = list;
    for (const n of Array.from(listBox.children)) if (n !== listHov && n !== listPill) n.remove();
    for (const f of items) {
      const row = el('<div class="fn-item" role="option" title="' + escapeHtml(f.args) + '">' +
        '<span class="fn-nm">' + escapeHtml(f.name) + '</span><span class="fn-arg">' + escapeHtml(argList(f)) + '</span></div>');

      row.addEventListener('click', () => { if (curSel && curSel.name === f.name) { insertFunction(); return; } curSel = f; syncSelection(); });
      listBox.appendChild(row);
    }
    if (!items.length) listBox.insertBefore(el('<div class="fn-empty">No matching functions</div>'), listHov);

    if (hoverRow && !hoverRow.isConnected) hoverRow = null;

    if (!curSel || !items.some(f => f.name === curSel.name)) curSel = items[0] || null;
    if (resetScroll) listBox.scrollTop = 0;
    syncSelection();
  }
  function syncSelection() {
    const rows = listBox.querySelectorAll('.fn-item');
    for (let i = 0; i < rows.length; i++) {
      const on = !!(curSel && items[i] && items[i].name === curSel.name);
      rows[i].classList.toggle('selected', on);
      rows[i].setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) rows[i].scrollIntoView({ block: 'nearest' });
    }
    syncAll();
    if (!curSel) { nameEl.textContent = ''; sigEl.textContent = ''; descEl.textContent = ''; return; }
    nameEl.textContent = curSel.name;
    sigEl.textContent = curSel.args;
    descEl.textContent = curSel.desc;
  }
  function moveSelection(dir) {
    if (!items.length) return;
    const i = items.findIndex(f => curSel && f.name === curSel.name);
    const j = Math.max(0, Math.min(items.length - 1, i < 0 ? (dir > 0 ? 0 : items.length - 1) : i + dir));
    if (items[j] === curSel) return;
    curSel = items[j];
    syncSelection();
  }
  function insertFunction() {
    const now = Date.now();
    if (now - lastInsert < 450) return;
    lastInsert = now;
    if (!curSel) return;
    if (!Edit.active) beginEdit(SEL.active.r, SEL.active.c, { cursorMode: true });
    const ed = UI.editor;
    const v = ed.value;
    if (!v.startsWith('=')) ed.value = '=' + curSel.name + '()';
    else ed.value = v + curSel.name + '(';
    Edit.dirty = true;
    ed.focus();
    ed.setSelectionRange(ed.value.length, ed.value.length);
    updateFormulaBarForEdit(ed.value);
  }
  search.addEventListener('input', () => renderList(true));
  search.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveSelection(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveSelection(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); insertFunction(); }
  });
  openModal({
    title: 'Insert Function', width: 700, content, noCloseX: true, centerFoot: true,
    buttons: [{ label: 'Close', onClick: () => true }, { label: 'Insert', primary: true, onClick: () => { insertFunction(); return true; } }]
  });

  trackHover(catBox);
  trackHover(listBox);
  renderCats();
  renderList(true);
}

function openPasteSpecial() {
  if (!Clip.cells) { toast('Clipboard is empty', 'warn'); return; }
  openModal({
    title: 'Paste Special', width: 380,
    content: '<div class="form-row"><label></label><div class="fr-input"><label><input type="radio" name="ps" value="values" checked> Values only</label></div></div>' +
      '<div class="form-row"><label></label><div class="fr-input"><label><input type="radio" name="ps" value="formats"> Formats only</label></div></div>' +
      '<div class="form-row"><label></label><div class="fr-input"><label><input type="radio" name="ps" value="formulas"> Formulas (no formats)</label></div></div>' +
      '<div class="form-row"><label></label><div class="fr-input"><label><input type="radio" name="ps" value="transpose"> Transpose</label></div></div>',
    buttons: [{ label: 'Cancel' }, { label: 'Paste', primary: true, onClick: () => {
      const v = document.querySelector('input[name="ps"]:checked').value;
      doPaste(v);
      return true;
    } }]
  });
}

function colorPaletteItems(onPick, allowNone) {
  const colors = ['#000000', '#404040', '#7f7f7f', '#bfbfbf', '#ffffff', '#843c0c', '#c55a11', '#ed7d31', '#f4b183', '#fbe5d5',
    '#5b3b29', '#a0522d', '#d2691e', '#e8a33d', '#ffe4c4', '#264438', '#217346', '#4ea072', '#a9d5bb', '#e2efda',
    '#1e3a2f', '#2e5e4e', '#388573', '#9dc3ae', '#d7e8de', '#1f3864', '#2f5597', '#4472c4', '#8faadc', '#d9e2f3',
    '#5c2d5c', '#8b5e83', '#b57edc', '#d9b3e6', '#f0e1f7', '#7f1d1d', '#c0392b', '#e74c3c', '#f1948a', '#fadbd8'];
  const items = [{ custom: 'colors', colors, onPick, allowNone }];
  return items;
}
function ribbonConfig() {
  const cmd = (iconName, label, action, opts = {}) => Object.assign({ icon: iconName, label, action, title: opts.title || label }, opts);
  const effCellStyle = () => {
    const sh = activeSheet();
    const m = mergeAt(sh, SEL.active.r, SEL.active.c);
    const cell = m ? sh.cells.get(key(m.r1, m.c1)) : sh.cells.get(key(SEL.active.r, SEL.active.c));
    return cell && cell.s ? cell.s : null;
  };
  const alignOn = (prop, val) => () => { const s = effCellStyle(); return !!(s && s[prop] === val); };
  const mergedOn = () => {
    const sh = activeSheet();
    return !!mergeAt(sh, SEL.active.r, SEL.active.c);
  };
  return {
    File: [],
    Home: [
      { label: 'History', items: [
        cmd('undo', 'Undo', () => undo(), { id: 'rbn-undo', title: 'Undo (Ctrl+Z)' }),
        cmd('redo', 'Redo', () => redo(), { id: 'rbn-redo', title: 'Redo (Ctrl+Y)' })
      ]},
      { label: 'Clipboard', items: [
        cmd('cut', 'Cut', () => doCopy(true), { cmd: 'cut', title: 'Cut (Ctrl+X)' }),
        cmd('copy', 'Copy', () => doCopy(false), { cmd: 'copy', title: 'Copy (Ctrl+C)' }),
        cmd('paste', 'Paste', () => doPaste(), { cmd: 'paste', title: 'Paste (Ctrl+V)' })
      ]},
      { label: 'Font', items: [
        { custom: 'fontFamily' }, { custom: 'fontSize' },
        { custom: 'fontChips', items: [
          cmd('bold', '', () => toggleStyle('bold'), { small: true, toggleKey: 'bold', cmd: 'bold', title: 'Bold (Ctrl+B)' }),
          cmd('italic', '', () => toggleStyle('italic'), { small: true, toggleKey: 'italic', cmd: 'italic', title: 'Italic (Ctrl+I)' }),
          cmd('underline', '', () => toggleStyleUnderline(), { small: true, cmd: 'underline', toggleFn: () => { const sh = activeSheet(); let on = false; forEachSelectedCell((r, c) => { const cell = sh.cells.get(key(r, c)); if (cell && cell.s && cell.s.underline) on = true; }); return on; }, title: 'Underline (Ctrl+U)' }),
          cmd('strike', '', () => toggleStyle('strike'), { small: true, toggleKey: 'strike', cmd: 'strike', title: 'Strikethrough' })
        ]},
        { custom: 'fontColor' }, { custom: 'fillColor' },
        { custom: 'borders' }
      ]},
      { label: 'Arrange', items: [
        { custom: 'arrange', items: [
          cmd('alignTop', '', () => applyStyleToSelection({ valign: 'top' }), { cmd: 'align', title: 'Align top', toggleFn: alignOn('valign', 'top') }),
          cmd('alignMiddle', '', () => applyStyleToSelection({ valign: 'middle' }), { cmd: 'align', title: 'Align middle', toggleFn: alignOn('valign', 'middle') }),
          cmd('alignBottom', '', () => applyStyleToSelection({ valign: 'bottom' }), { cmd: 'align', title: 'Align bottom', toggleFn: alignOn('valign', 'bottom') })
        ]},
        { custom: 'arrange', items: [
          cmd('alignLeft', '', () => applyStyleToSelection({ halign: 'left' }), { cmd: 'align', title: 'Align left', toggleFn: alignOn('halign', 'left') }),
          cmd('alignCenter', '', () => applyStyleToSelection({ halign: 'center' }), { cmd: 'align', title: 'Align center', toggleFn: alignOn('halign', 'center') }),
          cmd('alignRight', '', () => applyStyleToSelection({ halign: 'right' }), { cmd: 'align', title: 'Align right', toggleFn: alignOn('halign', 'right') })
        ]},
        cmd('merge', '', () => mergeSelection('merge'), { cmd: 'merge', title: 'Merge', toggleFn: mergedOn })
      ]}
    ],
    Insert: [
      { label: 'Charts', items: [
        cmd('chartPlus', 'Create Chart', () => toggleChartPane(), { cmd: 'chart', title: 'Create Chart' })
      ] },
      { label: 'Cells', items: [
        cmd('rowInsert', 'Insert Rows', () => insertRowsAt('above'), { cmd: 'insRows', title: 'Insert rows above the selection' }),
        cmd('colInsert', 'Insert Columns', () => insertColsAt('left'), { cmd: 'insCols', title: 'Insert columns left of the selection' }),
        cmd('rowDelete', 'Delete Rows', () => { const rows = selRows(); deleteRows(rows[0], rows.length); }, { cmd: 'delRows', title: 'Delete the selected rows' }),
        cmd('colDelete', 'Delete Columns', () => { const cols = selCols(); deleteCols(cols[0], cols.length); }, { cmd: 'delCols', title: 'Delete the selected columns' })
      ]},
      { label: 'Sheets', items: [
        cmd('plusSheet', 'New Sheet', () => addSheet(WB.activeSheetId), { title: 'Add a sheet after the active one' }),
        cmd('dup', 'Duplicate', () => duplicateSheetById(WB.activeSheetId), { title: 'Duplicate the active sheet' }),
        cmd('pencil', 'Rename', () => renameActiveSheetFromRibbon(), { title: 'Rename the active sheet' }),
        cmd('trash', 'Delete Sheet', () => deleteSheetById(WB.activeSheetId), { cmd: 'delSheet', title: 'Delete the active sheet' }),
        { custom: 'tabColor' }
      ]},
      { label: 'Comments', items: [
        cmd('commentRibbon', 'Comment', () => openCommentDialog(SEL.active.r, SEL.active.c), { cmd: 'comment', title: 'Add a comment to the active cell (Shift+F2)' }),
      ]},
      { label: 'Names', items: [
        cmd('nameBox', 'Define Name', () => openDefineNameDialog(), { title: 'Create a named range usable in formulas and the Name Box' })
      ]}
    ],
    Layout: [
      { label: 'Number', items: [
        { custom: 'numFmt' },
        { custom: 'stack', items: [
          cmd('comma', '', () => applyStyleToSelection({ numberFormat: NUMCAT.number(2), numFmtCat: 'number' }), { cmd: 'numfmt', title: 'Comma style' })
        ]},
        { custom: 'stack', items: [
          cmd('decInc', '', () => changeDecimals(1), { cmd: 'decimals', title: 'Increase decimals' }),
          cmd('decDec', '', () => changeDecimals(-1), { cmd: 'decimals', title: 'Decrease decimals' })
        ]}
      ]},
      { label: 'Styles', items: [
        { custom: 'styleGallery' }
      ]}
    ],
    Data: [
      { label: 'Sort', items: [
        cmd('sortAsc', 'Sort A→Z', () => quickSort(false), { cmd: 'sort' }),
        cmd('sortDesc', 'Sort Z→A', () => quickSort(true), { cmd: 'sort' }),
      ]},
      { label: 'Data Tools', items: [
        cmd('dedupe', 'Remove Duplicates', () => openRemoveDuplicates(), { cmd: 'dataTools' })
      ]},
      { label: 'Editing', items: [
        cmd('search', 'Find', () => toggleFindPanel(true, 'find'), { title: 'Find — Ctrl+F' }),
        cmd('arrowRight', 'Go To', () => toggleFindPanel(true, 'goto'), { title: 'Go To cell — Ctrl+G' })
      ]},
      { label: 'Formula Auditing', items: [
        cmd('auditPrec', 'Trace Precedents', () => tracePrecedents(), { cmd: 'trace', toggleFn: () => Audit.mode === 'prec' || Audit.mode === 'both', title: 'Trace Precedents — arrows from cells used by this formula' }),
        cmd('auditDep', 'Trace Dependents', () => traceDependents(), { cmd: 'trace', toggleFn: () => Audit.mode === 'dep' || Audit.mode === 'both', title: 'Trace Dependents — arrows to formulas that use this cell' }),
        cmd('auditAll', 'Trace All', () => traceAll(), { cmd: 'traceAll', toggleFn: () => Audit.mode === 'all', title: 'Trace All — multi-level dependency chain across the whole graph, with cross-sheet connectors' }),
      ]}
    ],
    View: [
      { label: 'Show', items: [
        cmd('grid', 'Gridlines', () => toggleGridlines(), { toggleFn: () => activeSheet().showGridlines }),
        cmd('fxBar', 'Formula Bar', () => toggleFormulaBar(), { toggleFn: () => VIEW.showFormulaBar }),
        cmd('headerCells', 'Headings', () => toggleHeadings(), { toggleFn: () => VIEW.showHeadings }),
        cmd('lineHead', 'Show Formulas', () => { VIEW.showFormulas = !VIEW.showFormulas; requestPaint(); }, { toggleFn: () => VIEW.showFormulas, title: 'Show formulas instead of results (Ctrl+`)' }),
      ]},
      { label: 'Zoom', items: [
        cmd('fitWindow', 'Fit to Window', () => zoomFitToWindow(), { title: 'Fit to window' }),
        cmd('zoom100', '100%', () => animateZoom(1), { title: 'Zoom to 100%' }),
        cmd('zoomIn', 'Zoom In', () => animateZoom(VIEW.zoom * 1.15), { title: 'Zoom in' }),
        cmd('zoomOut', 'Zoom Out', () => animateZoom(VIEW.zoom / 1.15), { title: 'Zoom out' })
      ]},
    ]
  };
}
function changeFontSize(delta) {
  const sh = activeSheet();
  const cell = sh.cells.get(key(SEL.active.r, SEL.active.c));
  const cur = cell && cell.s && cell.s.fontSize ? cell.s.fontSize : DEF.fontPt;
  applyStyleToSelection({ fontSize: clamp(cur + delta * 2, 6, 96) });
}
function changeDecimals(delta) {
  const sh = activeSheet();
  forEachSelectedCell((r, c) => {
    const cell = sh.cells.get(key(r, c));
    const s = cell && cell.s ? cell.s : {};
    const cat = s.numFmtCat || (s.numberFormat ? 'number' : 'number');
    const dec = s.decimals != null ? s.decimals : (s.numberFormat && /\.(0+)/.test(s.numberFormat) ? s.numberFormat.match(/\.?(0+)/)[1].length : 2);
    const nd = clamp(dec + delta, 0, 10);
    let code;
    if (cat === 'currency') code = NUMCAT.currency(nd);
    else if (cat === 'percent') code = NUMCAT.percent(nd);
    else if (cat === 'accounting') code = NUMCAT.accounting(nd);
    else code = NUMCAT.number(nd);
    const prev = cell;
    const prevSnap = prev ? snapOf(prev) : null;
    writeCell(sh, r, c, { s: normStyle(Object.assign({}, s, { numberFormat: code, numFmtCat: cat === 'number' ? 'number' : cat, decimals: nd })) });
    const nowC = sh.cells.get(key(r, c));
    pushHistory(histCellChange(sh, r, c, prevSnap, nowC ? snapOf(nowC) : null));
  });
  requestPaint();
}
function applyBorders(preset) {
  const sh = activeSheet();
  const rg = activeSelRange();
  const color = '#4a4a4a';
  const mk = st => ({ style: st, color });
  const side = {};
  if (preset === 'all') {
    for (let r = rg.r1; r <= rg.r2; r++) for (let c = rg.c1; c <= rg.c2; c++) {
      const cell = sh.cells.get(key(r, c));
      const s = cell && cell.s ? Object.assign({}, cell.s) : {};
      const b = Object.assign({}, s.border);
      b.t = b.t || mk('thin'); b.b = b.b || mk('thin'); b.l = b.l || mk('thin'); b.r = b.r || mk('thin');
      applyStyleToSelectionAt(sh, r, c, s, { border: b });
    }
    requestPaint(); return;
  }
  if (preset === 'none') { applyStyleToSelection({ border: { t: null, r: null, b: null, l: null } }); return; }
  if (preset === 'top') side.t = mk('thin');
  if (preset === 'bottom') side.b = mk('thin');
  if (preset === 'dblbottom') side.b = mk('double');
  if (preset === 'left') side.l = mk('thin');
  if (preset === 'right') side.r = mk('thin');
  if (preset === 'out' || preset === 'thick') {
    const st = preset === 'thick' ? 'thick' : 'medium';
    side.t = mk(st); side.b = mk(st); side.l = mk(st); side.r = mk(st);
  }
  for (let r = rg.r1; r <= rg.r2; r++) {
    for (let c = rg.c1; c <= rg.c2; c++) {
      const cell = sh.cells.get(key(r, c));
      const s = cell && cell.s ? Object.assign({}, cell.s) : {};
      const b = Object.assign({}, s.border);
      if (side.t && r === rg.r1) b.t = side.t;
      if (side.b && r === rg.r2) b.b = side.b;
      if (side.l && c === rg.c1) b.l = side.l;
      if (side.r && c === rg.c2) b.r = side.r;
      const hasAny = b.t || b.b || b.l || b.r;
      applyStyleToSelectionAt(sh, r, c, s, { border: hasAny ? b : null });
    }
  }
  requestPaint();
}
function applyStyleToSelectionAt(sh, r, c, existingStyle, patch) {
  const merged = normStyle(Object.assign({}, existingStyle, patch));
  const prev = sh.cells.get(key(r, c));
  const prevSnap = prev ? snapOf(prev) : null;
  writeCell(sh, r, c, { s: merged });
  const nowC = sh.cells.get(key(r, c));
  pushHistory(histCellChange(sh, r, c, prevSnap, nowC ? snapOf(nowC) : null));
}
function insertFormulaText(text) {
  beginEdit(SEL.active.r, SEL.active.c, { initial: text, cursorMode: false });
}

let activeRibbonTab = 'Home';
function buildRibbon() {
  const tabsBar = $('#ribbon-tabs');
  const body = $('#ribbon-body');
  const shareBtn = document.getElementById('ec-share-btn');
  if (shareBtn) shareBtn.remove();
  tabsBar.innerHTML = '';
  body.innerHTML = '';
  closeMsMenus();
  tabsBar.appendChild(el('<span class="ribbon-tab-indicator" aria-hidden="true"></span>'));
  tabsBar.appendChild(el('<span class="rb-tabs-sep" aria-hidden="true"></span>'));
  const cfg = ribbonConfig();
  for (const tabName in cfg) {
    const btn = el('<button class="ribbon-tab' + (tabName === activeRibbonTab ? ' active' : '') + '" role="tab" data-tab="' + tabName.toLowerCase() + '" aria-selected="' + (tabName === activeRibbonTab) + '">' + tabName + '</button>');
    btn.addEventListener('click', () => {
      if (tabName === 'File') {
        if (activeRibbonTab !== 'File') {
          activeRibbonTab = 'File';
          tabsBar.querySelectorAll('.ribbon-tab').forEach(t => {
            const on = t === btn;
            t.classList.toggle('active', on);
            t.setAttribute('aria-selected', on);
          });
          positionRibbonIndicator();
          blurOutActivePanel();
        }
        openFileModal();
        return;
      }
      if (activeRibbonTab === tabName) return;
      activeRibbonTab = tabName;
      tabsBar.querySelectorAll('.ribbon-tab').forEach(t => {
        const on = t === btn;
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', on);
      });
      positionRibbonIndicator();
      swapRibbonBody();
    });
    tabsBar.appendChild(btn);
  }
  const act = el('<div class="ribbon-tabs-right"><button class="ribbon-tab-action" title="Export the active sheet as CSV" type="button">' + icon('csv') + '<span>Export</span></button></div>');
  act.querySelector('.ribbon-tab-action').addEventListener('click', () => exportCsv());
  if (shareBtn) act.insertBefore(shareBtn, act.firstChild);
  tabsBar.appendChild(act);
  buildRibbonPanels();
  updateRibbonState();
  updateUndoRedoUI();
  positionRibbonIndicator();
}
function buildRibbonPanels() {
  const body = $('#ribbon-body');
  if (!body) return;
  body.innerHTML = '';
  const cfg = ribbonConfig();
  for (const tabName in cfg) {
    const panel = el('<div class="ribbon-panel" data-panel="' + tabName.toLowerCase() + '" aria-hidden="true"></div>');
    const groups = cfg[tabName] || [];
    for (const g of groups) {
      const gEl = el('<div class="ribbon-group"><div class="group-label">' + escapeHtml(g.label) + '</div><div class="ribbon-controls"></div></div>');
      const ctr = gEl.querySelector('.ribbon-controls');
      for (const item of g.items) {
        ctr.appendChild(buildRibbonItem(item));
      }
      panel.appendChild(gEl);
    }
    body.appendChild(panel);
  }
  const active = body.querySelector('.ribbon-panel[data-panel="' + activeRibbonTab.toLowerCase() + '"]');
  if (active) {
    active.classList.add('active');
    active.setAttribute('aria-hidden', 'false');
  }
  updateRibbonState();
  updateUndoRedoUI();
}
function swapRibbonBody() {
  const body = $('#ribbon-body');
  if (!body) return;
  const target = body.querySelector('.ribbon-panel[data-panel="' + activeRibbonTab.toLowerCase() + '"]');
  if (!target) return;
  const current = body.querySelector('.ribbon-panel.active');
  if (target === current) { updateRibbonState(); return; }
  const finishSwitch = () => {
    body.querySelectorAll('.ribbon-panel').forEach(p => {
      p.classList.remove('active', 'blur-out');
      p.setAttribute('aria-hidden', 'true');
    });
    target.classList.add('active');
    target.setAttribute('aria-hidden', 'false');
    updateRibbonState();
  };
  if (SmoothScroll.reduced || !current) { finishSwitch(); return; }
  current.classList.add('blur-out');
  current.classList.remove('active');
  const onBlurred = (e) => {
    if (e.propertyName !== 'opacity') return;
    current.removeEventListener('transitionend', onBlurred);
    current.classList.remove('blur-out');
    finishSwitch();
  };
  current.addEventListener('transitionend', onBlurred);
  setTimeout(() => {
    if (current.classList.contains('blur-out')) {
      current.removeEventListener('transitionend', onBlurred);
      current.classList.remove('blur-out');
      finishSwitch();
    }
  }, 220);
}
function blurOutActivePanel() {
  const activePanel = $('#ribbon-body .ribbon-panel.active');
  if (!activePanel) return;
  activePanel.classList.add('blur-out');
  activePanel.classList.remove('active');
  activePanel.setAttribute('aria-hidden', 'true');
  const finish = (e) => {
    if (e && e.propertyName !== 'opacity') return;
    activePanel.removeEventListener('transitionend', finish);
    activePanel.classList.remove('blur-out');
  };
  activePanel.addEventListener('transitionend', finish);
  setTimeout(() => {
    if (activePanel.classList.contains('blur-out')) {
      activePanel.removeEventListener('transitionend', finish);
      activePanel.classList.remove('blur-out');
    }
  }, 220);
}
function positionRibbonIndicator() {
  const ind = $('#ribbon-tabs .ribbon-tab-indicator');
  const active = $('#ribbon-tabs .ribbon-tab.active');
  if (!ind) return;
  if (!active || !active.offsetWidth) { ind.classList.remove('visible'); return; }
  const left = active.offsetLeft;
  const width = active.offsetWidth;
  ind.style.width = width + 'px';
  ind.style.transform = 'translateX(' + left + 'px)';
  ind.classList.add('visible');
}
function buildRibbonItem(item) {
  if (item.custom) return buildCustomRibbonControl(item);
  const big = !item.small;

  const btn = el('<button class="ribbon-btn' + (big ? '' : ' ribbon-btn-icon') + (item.split ? ' split' : '') + '" title="' + escapeHtml(item.title || item.label) + '" aria-label="' + escapeHtml(item.title || item.label) + '">' + icon(item.icon) + (big && item.label ? '<span>' + escapeHtml(item.label) + '</span>' : '') + '</button>');

  if (item.action || item.menu) {
    btn.addEventListener('click', e => {
      if (item.menu && item.split) {

        const r = btn.getBoundingClientRect();
        if (e.clientX - r.left > r.width - 12) { toggleRibbonMenu(item.menu, btn); return; }
      }
      if (item.action) { item.action(); updateRibbonState(); return; }
      toggleRibbonMenu(item.menu, btn);
    });
  }
  if (item.dblclick) btn.addEventListener('dblclick', item.dblclick);
  if (item.toggleKey || item.toggleFn) btn.dataset.toggle = item.toggleKey || '';

  if (item.cmd) btn.dataset.cmd = item.cmd;
  if (item.id) btn.id = item.id;
  if (item.menu) { btn.setAttribute('aria-haspopup', 'menu'); btn.setAttribute('aria-expanded', 'false'); }
  btn._item = item;
  return btn;
}
let _msMenu = null, _msMenuBtn = null;
const MS_MENU_EXIT_MS = 220;

function closeMsMenus(immediate) {
  const p = _msMenu;
  _msMenu = null;
  if (_msMenuBtn) { _msMenuBtn.setAttribute('aria-expanded', 'false'); _msMenuBtn = null; }
  if (!p || !p.parentNode) return;
  const done = () => {
    if (p._msDone) return;
    p._msDone = true;
    clearTimeout(p._msTimer);
    p.classList.remove('ms-portal-closing');
    p.style.cssText = '';
    if (p.parentNode) p.remove();
  };
  p._msDone = false;
  if (immediate) { done(); return; }
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { done(); return; }

  p.classList.add('ms-portal-closing');
  p._msTimer = setTimeout(done, MS_MENU_EXIT_MS);
}
function portalMsMenu(menu, btn) {
  document.body.appendChild(menu);

  clearTimeout(menu._msTimer);
  menu._msDone = false;
  menu.classList.remove('ms-portal-closing');
  const isColorList = menu.classList.contains('color-list-menu');
  const cap = isColorList ? 240 : 320;
  const maxH = Math.min(cap, window.innerHeight * 0.6);
  menu.style.cssText = 'position:fixed;visibility:hidden;display:block;z-index:999999;margin:0;max-height:' + maxH + 'px;overflow-y:auto;';
  const r = btn.getBoundingClientRect();
  const mW = menu.offsetWidth || 200;
  const mH = menu.offsetHeight || 280;
  const vW = window.innerWidth, vH = window.innerHeight;
  let top = r.bottom + 4;
  if (top + mH > vH - 8) top = r.top - mH - 4;
  if (top < 8) top = r.bottom + 4;
  let left = r.left;
  if (left + mW > vW - 8) left = vW - mW - 8;
  if (left < 8) left = 8;

  menu.style.cssText = 'position:fixed;display:block;visibility:visible;z-index:999999;margin:0;left:' + left + 'px;top:' + top + 'px;max-height:' + maxH + 'px;overflow-y:auto;animation:dropdownFadeIn 0.18s ease;';
  _msMenu = menu; _msMenuBtn = btn;
  btn.setAttribute('aria-expanded', 'true');
  return menu;
}
function openMsMenu(menuItems, btn) {
  closeMsMenus();
  if (typeof menuItems === 'function') menuItems = menuItems();
  const menu = el('<div class="ms-dropdown-menu"></div>');
  for (const it of menuItems) {
    if (!it) continue;
    if (it.sep) { menu.appendChild(el('<div class="ms-dropdown-sep"></div>')); continue; }
    if (it.section) { menu.appendChild(el('<div class="ms-dropdown-section-label">' + escapeHtml(it.section) + '</div>')); continue; }
    if (it.custom === 'styleChip') {
      const chip = el('<button class="style-chip" style="background:' + (it.preset.style.backgroundColor || '#fff') + ';color:' + (it.preset.style.color || '#3b3a39') + ';font-weight:' + (it.preset.style.bold ? '700' : '400') + ';font-style:' + (it.preset.style.italic ? 'italic' : 'normal') + ';border-width:' + (it.preset.style.border ? '1px' : '0') + ';border-style:' + (it.preset.style.border ? 'solid' : 'none') + ';border-color:' + (it.preset.style.border || 'transparent') + ';box-shadow:' + (it.preset.style.shadow ? '0 1px 2px rgba(0,0,0,.08)' : 'none') + '">' + escapeHtml(it.preset.name) + '</button>');
      chip.addEventListener('click', () => { applyCellStylePreset(it.preset); closeMsMenus(); });
      menu.appendChild(chip);
      continue;
    }
    const chk = typeof it.checked === 'function' ? it.checked() : it.checked;
    const row = el('<div class="ms-dropdown-item' + (it.disabled ? ' disabled' : '') + (chk ? ' checked' : '') + '" role="menuitem">' +
      (it.color ? '<span class="color-preview" style="background:' + it.color + (it.color === 'transparent' ? ';border:1px solid #ccc' : '') + '"></span>' : '') +
      (it.icon ? '<span class="mi-icon">' + icon(it.icon) + '</span>' : '') +
      '<span class="ms-dd-label' + (chk ? ' checked' : '') + '">' + escapeHtml(it.label) + '</span>' +
      (chk ? '<span class="mi-check">' + icon('check') + '</span>' : '') +
      (it.shortcut ? '<span class="mi-shortcut">' + escapeHtml(it.shortcut) + '</span>' : '') +
      '</div>');
    if (!it.disabled) row.addEventListener('click', () => { closeMsMenus(); if (it.action) it.action(); });
    menu.appendChild(row);
  }
  return portalMsMenu(menu, btn);
}

document.addEventListener('scroll', e => {
  if (_msMenu && e.target && _msMenu.contains(e.target)) return;
  closeMsMenus();
}, true);
window.addEventListener('resize', () => closeMsMenus());
document.addEventListener('mousedown', e => {
  if (!_msMenu) return;
  if (_msMenu.contains(e.target)) return;

  const b = _msMenuBtn;
  if (b && (b === e.target || b.contains(e.target))) return;
  closeMsMenus();
});
function openRibbonMenu(menu, anchor) {
  openMsMenu(menu, anchor);
}

function toggleRibbonMenu(menu, anchor) {
  if (_msMenuBtn === anchor) { closeMsMenus(); return; }
  openRibbonMenu(menu, anchor);
}
function msDropdownCtrl(opts) {
  const dd = el('<div class="ms-dropdown" data-rbsync="1"' + (opts.id ? ' id="' + escapeHtml(opts.id) + '"' : '') + '></div>');
  const btn = el('<button type="button" class="ms-dropdown-btn" aria-haspopup="listbox" aria-expanded="false" title="' + escapeHtml(opts.title || '') + '" style="' + (opts.minWidth ? 'min-width:' + opts.minWidth + 'px;' : '') + '">' + opts.render(opts.value()) + '</button>');
  const menu = el('<div class="ms-dropdown-menu' + (opts.menuClass ? ' ' + opts.menuClass : '') + '"' + (opts.maxHeight ? ' style="max-height:' + opts.maxHeight + 'px"' : '') + '></div>');
  let filterInput = null, sizeInput = null;
  const firstVisible = () => Array.from(menu.querySelectorAll('.ms-dropdown-item[data-value]'))
    .find(item => item.style.display !== 'none') || null;
  const applyFilter = q => {
    const query = String(q || '').trim().toLowerCase();
    menu.querySelectorAll('.ms-dropdown-category').forEach(el => { el.style.display = query ? 'none' : ''; });
    menu.querySelectorAll('.ms-dropdown-item[data-value]').forEach(item => {
      if (!query) { item.style.display = ''; return; }
      const haystack = (item.dataset.value || '') + ' ' + (item.textContent || '');
      item.style.display = haystack.toLowerCase().includes(query) ? '' : 'none';
    });
  };
  if (opts.search) {
    const wrap = el('<div class="ms-dropdown-filter"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><input class="ms-dropdown-filter-input" type="text" autocomplete="off" spellcheck="false" aria-label="Search fonts"></div>');
    filterInput = wrap.querySelector('input');
    filterInput.addEventListener('input', () => applyFilter(filterInput.value));
    filterInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const first = firstVisible();
        if (first) first.click();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeMsMenus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const first = firstVisible();
        if (first) first.focus();
      }
    });
    menu.appendChild(wrap);
  }
  if (opts.sizeInput) {
    const wrap = el('<div class="ms-dropdown-size-custom"><input class="ms-size-input" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" aria-label="Custom font size"></div>');
    sizeInput = wrap.querySelector('input');
    const applyCustomSize = () => {
      const parsed = parseFloat(String(sizeInput.value).replace(',', '.'));
      if (!isFinite(parsed) || parsed <= 0) return;
      const size = Math.max(1, Math.min(400, Math.round(parsed * 10) / 10));
      opts.pick(String(size));
      closeMsMenus();
    };
    sizeInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyCustomSize();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeMsMenus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const first = firstVisible();
        if (first) first.focus();
      }
    });
    menu.appendChild(wrap);
  }
  for (const it of opts.items) {
    if (it.head) {
      menu.appendChild(el('<div class="ms-dropdown-item ms-dropdown-category"' +
        (it.inlineHead ? ' style="font-size:10px;color:#9ca3af;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;cursor:default;pointer-events:none;padding:4px 8px 2px 12px;"' : '') +
        '>' + escapeHtml(it.head) + '</div>'));
      continue;
    }
    const row = el('<div class="ms-dropdown-item' + (it.cls ? ' ' + escapeHtml(it.cls) : '') + '"' +
      (it.value !== undefined ? ' data-value="' + escapeHtml(it.value) + '"' : '') +
      (it.dataLabel ? ' data-label="' + escapeHtml(it.dataLabel) + '"' : '') +
      (it.dataAction ? ' data-action="' + escapeHtml(it.dataAction) + '"' : '') +
      (it.style ? ' style="' + it.style + '"' : '') + '>' +
      (it.html || escapeHtml(it.label)) + '</div>');
    row.addEventListener('click', () => {
      if (it.onClick) { it.onClick(); return; }
      opts.pick(it.value);
      closeMsMenus();
    });
    menu.appendChild(row);
  }
  btn.addEventListener('click', () => {
    if (_msMenuBtn === btn) { closeMsMenus(); return; }

    closeMsMenus();
    portalMsMenu(dd._ddMenu, btn);
    if (filterInput) {
      filterInput.value = '';
      applyFilter('');
      filterInput.focus();
    } else if (sizeInput) {
      sizeInput.value = String(opts.value());
      sizeInput.focus();
      try { sizeInput.select(); } catch (e) {}
    }
  });
  dd.appendChild(btn);
  dd.appendChild(menu);
  dd._sync = () => { btn.innerHTML = opts.render(opts.value()); };
  dd._ddMenu = menu;
  return dd;
}
const TEXT_THEME_COLORS = [
  ['#FFFFFF', 'White'], ['#000000', 'Black'], ['#E7D8C9', 'Beige'], ['#1F3864', 'Dark Blue'],
  ['#2E75B6', 'Blue'], ['#C0504D', 'Brick Red'], ['#77933C', 'Olive Green'], ['#8064A2', 'Purple'],
  ['#4BACC6', 'Teal'], ['#F79646', 'Orange']
];
const TEXT_SHADE_COLORS = [
  ['#F2F2F2', 'Gray 1'], ['#000000', 'Black 1'], ['#E7D8C9', 'Beige 1'], ['#B4C7E7', 'Blue 1'],
  ['#D6E4F0', 'Blue 2'], ['#F4CCCC', 'Red 1'], ['#E2EFDA', 'Green 1'], ['#E5DFEC', 'Purple 1'],
  ['#DAEEF3', 'Teal 1'], ['#FCE4D6', 'Orange 1'], ['#D9D9D9', 'Gray 2'], ['#262626', 'Black 2'],
  ['#D0BFA5', 'Beige 2'], ['#8FAADC', 'Blue 3'], ['#BDD7EE', 'Blue 4'], ['#E6B8B7', 'Red 2'],
  ['#C6E0B4', 'Green 2'], ['#CCC0DA', 'Purple 2'], ['#B7DDE8', 'Teal 2'], ['#F8CBAD', 'Orange 2'],
  ['#BFBFBF', 'Gray 3'], ['#404040', 'Black 3'], ['#B8A37F', 'Beige 3'], ['#4472C4', 'Blue 5'],
  ['#9DC3E6', 'Blue 6'], ['#C97C7C', 'Red 3'], ['#A9D08E', 'Green 3'], ['#B4A7D6', 'Purple 3'],
  ['#7FC6D9', 'Teal 3'], ['#F4B183', 'Orange 3'], ['#A6A6A6', 'Gray 4'], ['#595959', 'Black 4'],
  ['#9C855E', 'Beige 4'], ['#2F5597', 'Blue 7'], ['#2E75B6', 'Blue 8'], ['#A64D4D', 'Red 4'],
  ['#70AD47', 'Green 4'], ['#8064A2', 'Purple 4'], ['#31859B', 'Teal 4'], ['#C55A11', 'Orange 4'],
  ['#808080', 'Gray 5'], ['#000000', 'Black 5'], ['#6F5B3E', 'Beige 5'], ['#1F3864', 'Blue 9'],
  ['#1F4E79', 'Blue 10'], ['#7E2A2A', 'Red 5'], ['#385723', 'Green 5'], ['#5E3C58', 'Purple 5'],
  ['#1F4E5F', 'Teal 5'], ['#843C0C', 'Orange 5']
];
const TEXT_STANDARD_COLORS = [
  ['#C00000', 'Dark Red'], ['#FF0000', 'Red'], ['#FFC000', 'Gold'], ['#FFFF00', 'Yellow'],
  ['#92D050', 'Light Green'], ['#00B050', 'Green'], ['#00B0F0', 'Light Blue'], ['#0070C0', 'Blue'],
  ['#002060', 'Dark Blue'], ['#7030A0', 'Purple']
];
const HIGHLIGHT_COLORS = [
  ['#FFFF00', 'Yellow'], ['#00FF00', 'Bright Green'], ['#00FFFF', 'Turquoise'], ['#FF00FF', 'Pink'],
  ['#0000FF', 'Blue'], ['#FF0000', 'Red'], ['#000080', 'Dark Blue'], ['#008080', 'Teal'],
  ['#008000', 'Green'], ['#800080', 'Purple'], ['#800000', 'Dark Red'], ['#808000', 'Olive'],
  ['#808080', 'Gray'], ['#C0C0C0', 'Light Gray'], ['#000000', 'Black']
];
function normalizeHexKey(hex) {
  if (!hex || hex === 'transparent') return '';
  let h = String(hex).trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(h)) h = h.split('').map(c => c + c).join('');
  return /^[0-9a-fA-F]{6}$/.test(h) ? ('#' + h).toUpperCase() : String(hex).toUpperCase();
}
function colorSwatchHtml(hex) {
  if (hex === 'transparent') {
    return '<span class="color-preview" style="background:transparent;width:12px;height:12px;border:1px solid #ccc;border-radius:2px;display:inline-flex;align-items:center;justify-content:center;font-size:10px;color:#888;margin-right:6px;">&#10005;</span>';
  }
  const border = (hex === '#FFFFFF' || hex === '#F2F2F2') ? 'border:1px solid #ccc;' : '';
  return '<span class="color-preview" style="background:' + escapeHtml(hex) + ';width:12px;height:12px;border-radius:2px;display:inline-block;margin-right:6px;' + border + '"></span>';
}
function colorButtonSwatchHtml(hex) {
  return '<span class="color-preview" style="background:' + escapeHtml(hex) + ';width:12px;height:12px;border-radius:2px;display:inline-block;margin-right:6px;"></span>';
}
const COLOR_REST_HIGHLIGHT_SWATCH = '<span class="color-preview" style="background:transparent;width:12px;height:12px;border-radius:2px;border:1px solid #ccc;display:inline-block;margin-right:6px;"></span>';
function colorButtonHtml(current, palette, restLabel, restSwatch) {
  const cur = normalizeHexKey(current);
  const match = cur ? palette.find(c => normalizeHexKey(c[0]) === cur) : null;
  if (match) return colorButtonSwatchHtml(match[0]) + '<span class="dropdown-value">' + escapeHtml(match[1]) + '</span>';
  if (cur) return colorButtonSwatchHtml(cur) + '<span class="dropdown-value">' + escapeHtml(restLabel) + '</span>';
  return restSwatch + '<span class="dropdown-value">' + escapeHtml(restLabel) + '</span>';
}
function colorMenuItems(list) {
  return list.map(c => ({ value: c[0], dataLabel: c[1], html: colorSwatchHtml(c[0]) + escapeHtml(c[1]) }));
}

const TAB_COLORS = [
  { value: '#C00000', label: 'Dark Red' },
  { value: '#FF0000', label: 'Red' },
  { value: '#FFC000', label: 'Orange' },
  { value: '#FFFF00', label: 'Yellow' },
  { value: '#92D050', label: 'Light Green' },
  { value: '#00B050', label: 'Green' },
  { value: '#00B0F0', label: 'Light Blue' },
  { value: '#0070C0', label: 'Blue' },
  { value: '#002060', label: 'Dark Blue' },
  { value: '#7030A0', label: 'Purple' }
];
function buildCustomRibbonControl(item) {
  switch (item.custom) {
    case 'fontFamily': {
      return msDropdownCtrl({
        id: 'rbnFontFamily',
        minWidth: 110,
        title: 'Font',
        search: true,
        value: () => { const sh = activeSheet(); const cell = sh.cells.get(key(SEL.active.r, SEL.active.c)); return (cell && cell.s && cell.s.fontFamily) || DEF.fontFamily; },
        render: v => '<span class="dropdown-value">' + escapeHtml(v) + '</span>',
        items: RIBBON_FONTS.map(f => f.head ? { head: f.head, inlineHead: true } : { value: f.value, dataLabel: f.dataLabel, html: f.html, style: f.style }),
        pick: v => applyStyleToSelection({ fontFamily: v })
      });
    }
    case 'fontSize': {
      return msDropdownCtrl({
        id: 'rbnFontSize',
        minWidth: 60,
        title: 'Font size',
        sizeInput: true,
        value: () => { const sh = activeSheet(); const cell = sh.cells.get(key(SEL.active.r, SEL.active.c)); return (cell && cell.s && cell.s.fontSize ? cell.s.fontSize : DEF.fontPt) + ''; },
        render: v => '<span class="dropdown-value">' + escapeHtml(v) + '</span>',
        items: [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72].map(s => ({ value: s + '', dataLabel: s + '', label: s + '' })),
        pick: v => applyStyleToSelection({ fontSize: +v })
      });
    }
    case 'numFmt': {
      const opts = [['General', 'General'], ['number', 'Number'], ['currency', 'Currency'], ['accounting', 'Accounting'], ['shortDate', 'Short Date'], ['longDate', 'Long Date'], ['time', 'Time'], ['percent', 'Percentage'], ['fraction', 'Fraction'], ['text', 'Text']];
      return msDropdownCtrl({
        id: 'rbnNumFmt',
        minWidth: 100,
        title: 'Number format',
        value: () => {
          const sh = activeSheet();
          const cell = sh.cells.get(key(SEL.active.r, SEL.active.c));
          const cat = cell && cell.s && cell.s.numFmtCat ? cell.s.numFmtCat : 'General';
          return ['number', 'currency', 'accounting', 'shortDate', 'longDate', 'time', 'percent', 'fraction', 'text'].includes(cat) ? cat : 'General';
        },
        render: v => {
          const o = opts.find(x => x[0] === v);
          return '<span class="dropdown-value">' + escapeHtml(o ? o[1] : 'General') + '</span>';
        },
        items: opts.map(o => ({ value: o[0], label: o[1] })),
        pick: v => {
          const dec = 2;
          let code = 'General', cat = null;
          if (v === 'number') { code = NUMCAT.number(dec); cat = 'number'; }
          else if (v === 'currency') { code = NUMCAT.currency(dec); cat = 'currency'; }
          else if (v === 'accounting') { code = NUMCAT.accounting(dec); cat = 'accounting'; }
          else if (v === 'shortDate') { code = NUMCAT.shortDate; cat = 'shortDate'; }
          else if (v === 'longDate') { code = NUMCAT.longDate; cat = 'longDate'; }
          else if (v === 'time') { code = NUMCAT.time; cat = 'time'; }
          else if (v === 'percent') { code = NUMCAT.percent(2); cat = 'percent'; }
          else if (v === 'fraction') { code = NUMCAT.fraction; cat = 'fraction'; }
          else if (v === 'text') { code = '@'; cat = 'text'; }
          applyStyleToSelection(code === 'General' ? { numberFormat: null, numFmtCat: null } : { numberFormat: code, numFmtCat: cat });
        }
      });
    }
    case 'fontColor': {
      const getCurrent = () => {
        const sh = activeSheet();
        const cell = sh.cells.get(key(SEL.active.r, SEL.active.c));
        return (cell && cell.s && cell.s.color) || null;
      };
      const palette = TEXT_THEME_COLORS.concat(TEXT_SHADE_COLORS, TEXT_STANDARD_COLORS);
      const moreSwatch = '<span class="color-preview" style="background:conic-gradient(#ff0000,#ffff00,#00ff00,#00ffff,#0000ff,#ff00ff,#ff0000);width:12px;height:12px;border-radius:50%;display:inline-block;margin-right:6px;"></span>';
      const items = [
        { value: 'transparent', dataLabel: 'Automatic', html: colorSwatchHtml('transparent') + 'Automatic' },
        { head: 'Theme Colors' }, ...colorMenuItems(TEXT_THEME_COLORS),
        { head: 'Shades' }, ...colorMenuItems(TEXT_SHADE_COLORS),
        { head: 'Standard Colors' }, ...colorMenuItems(TEXT_STANDARD_COLORS),
        {
          cls: 'ms-dropdown-more-colors', dataAction: 'custom-color', dataLabel: 'More Colors',
          html: moreSwatch + 'More Colors',
          onClick: () => {
            const initial = normalizeHexKey(getCurrent()) || '#000000';
            closeMsMenus(true);
            openCustomColorPicker(initial, hex => applyStyleToSelection({ color: hex }));
          }
        }
      ];
      return msDropdownCtrl({
        id: 'rbnFontColor',
        minWidth: 80,
        title: 'Text color',
        value: getCurrent,
        render: v => colorButtonHtml(v, palette, 'Text', colorButtonSwatchHtml('#000000')),
        items,
        pick: v => {
          if (v === 'transparent' || (normalizeHexKey(v) && normalizeHexKey(v) === normalizeHexKey(getCurrent()))) applyStyleToSelection({ color: null });
          else applyStyleToSelection({ color: v });
        }
      });
    }
    case 'fillColor': {
      const getCurrent = () => {
        const sh = activeSheet();
        const cell = sh.cells.get(key(SEL.active.r, SEL.active.c));
        return (cell && cell.s && cell.s.backgroundColor) || null;
      };
      const items = colorMenuItems(HIGHLIGHT_COLORS).concat([
        { value: 'transparent', dataLabel: 'No Color', html: colorSwatchHtml('transparent') + 'No Color' }
      ]);
      return msDropdownCtrl({
        id: 'rbnFillColor',
        minWidth: 90,
        title: 'Highlight color',
        value: getCurrent,
        render: v => colorButtonHtml(v, HIGHLIGHT_COLORS, 'Highlight', COLOR_REST_HIGHLIGHT_SWATCH),
        items,
        pick: v => {
          if (v === 'transparent' || (normalizeHexKey(v) && normalizeHexKey(v) === normalizeHexKey(getCurrent()))) applyStyleToSelection({ backgroundColor: null });
          else applyStyleToSelection({ backgroundColor: v });
        }
      });
    }
    case 'tabColor': {
      return msDropdownCtrl({
        id: 'rbnTabColor',
        minWidth: 86,
        title: 'Tab color',
        menuClass: 'color-list-menu',
        value: () => (activeSheet() || {}).tabColor || 'none',
        render: v => (v === 'none' ? COLOR_REST_HIGHLIGHT_SWATCH : colorButtonSwatchHtml(v)) + '<span class="dropdown-value">Tab</span>',
        items: [{ value: 'none', dataLabel: 'No Color', html: colorSwatchHtml('transparent') + 'No Color' }].concat(
          TAB_COLORS.map(c => ({ value: c.value, dataLabel: c.label, html: colorSwatchHtml(c.value) + escapeHtml(c.label) }))
        ),
        pick: v => setSheetTabColor(WB.activeSheetId, v)
      });
    }
    case 'fontChips': {
      const wrap = el('<div class="font-controls"></div>');
      for (const sub of item.items) { if (!sub.custom) sub.small = true; wrap.appendChild(buildRibbonItem(sub)); }
      return wrap;
    }
    case 'arrange': {
      const wrap = el('<div class="rb-arrange"></div>');
      for (const sub of item.items) { if (!sub.custom) wrap.appendChild(buildRibbonItem(sub)); }
      return wrap;
    }
    case 'stack': {
      const wrap = el('<div class="rb-stack"></div>');
      for (const sub of item.items) { if (!sub.custom) sub.small = true; wrap.appendChild(buildRibbonItem(sub)); }
      return wrap;
    }
    case 'borders': {
      const btn = el('<button class="ms-dropdown-btn borders-btn" data-cmd="borders" title="Border" aria-label="Border">' + icon('borders') + '<span class="dropdown-value">Border</span></button>');
      btn.setAttribute('aria-haspopup', 'menu');
      btn.setAttribute('aria-expanded', 'false');
      btn.addEventListener('click', () => {
        if (_msMenuBtn === btn) { closeMsMenus(); return; }
        closeMsMenus();
        openMsMenu([
          { label: 'All Borders', icon: 'bdAll', action: () => applyBorders('all') },
          { label: 'Outside Borders', icon: 'bdOut', action: () => applyBorders('out') },
          { label: 'Thick Outside Border', icon: 'bdThick', action: () => applyBorders('thick') },
          { label: 'Top Border', icon: 'bdTop', action: () => applyBorders('top') },
          { label: 'Bottom Border', icon: 'bdBottom', action: () => applyBorders('bottom') },
          { label: 'Double Bottom Border', icon: 'bdDblBottom', action: () => applyBorders('dblbottom') },
          { label: 'Left Border', icon: 'bdLeft', action: () => applyBorders('left') },
          { label: 'Right Border', icon: 'bdRight', action: () => applyBorders('right') },
          { label: 'No Border', icon: 'bdNone', action: () => applyBorders('none') }
        ], btn);
        btn.setAttribute('aria-expanded', 'true');
      });
      return btn;
    }
    case 'colors': return document.createElement('div');
    case 'styleGallery': {
      const wrap = el('<div class="style-gallery"></div>');
      const row = el('<div class="style-thumb-row"></div>');
      CELL_STYLES.slice(0, 6).forEach((p, i) => row.appendChild(buildStyleThumb(p, i)));
      const dd = el('<div class="ms-dropdown style-more-dd"></div>');
      const moreBtn = el('<button type="button" class="more-thumb ms-dropdown-btn" aria-haspopup="listbox" aria-expanded="false" title="Browse all cell styles" aria-label="More cell styles"><span class="more-thumb-preview"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg></span><span class="more-thumb-label">More</span></button>');
      const gmenu = buildStyleGalleryMenu();
      moreBtn.addEventListener('click', () => {
        if (_msMenuBtn === moreBtn) { closeMsMenus(); return; }
        closeMsMenus();
        portalMsMenu(gmenu, moreBtn);
      });
      dd.appendChild(moreBtn);
      dd.appendChild(gmenu);
      wrap.appendChild(row);
      wrap.appendChild(dd);
      return wrap;
    }
    case 'styleChip': {
      const chip = el('<button class="style-chip">' + escapeHtml(item.preset.name) + '</button>');
      const st = item.preset.style;
      chip.style.background = st.backgroundColor || '#fff';
      chip.style.color = st.color || '#3b3a39';
      chip.style.fontWeight = st.bold ? '700' : '400';
      chip.style.fontStyle = st.italic ? 'italic' : 'normal';
      chip.addEventListener('click', () => { applyCellStylePreset(item.preset); closePopups(); });
      return chip;
    }
  }
  return document.createElement('div');
}
function wrapControl(sel) {
  const wrap = el('<div style="display:flex;flex-direction:column;justify-content:center;height:62px"></div>');
  wrap.appendChild(sel);
  return wrap;
}
function openCustomColorPicker(initialHex, applyFn) {
  if (ecSheetsViewOnly()) return;
  const content = el('<div class="cc-picker">' +
    '<div class="cc-sv" id="ccSaturationValue" tabindex="0" role="slider" aria-label="Saturation and brightness" aria-valuemin="0" aria-valuemax="100" title="Drag, or use arrow keys"><div class="cc-thumb" id="ccSvThumb"></div></div>' +
    '<div class="cc-hue" id="ccHue" tabindex="0" role="slider" aria-label="Hue" aria-valuemin="0" aria-valuemax="360" title="Drag, or use arrow keys"><div class="cc-thumb cc-thumb-sm" id="ccHueThumb"></div></div>' +
    '<div class="cc-fields">' +
      '<div class="cc-previews">' +
        '<div class="cc-preview-col"><div class="cc-preview" id="ccPreviewNew"></div><span>New</span></div>' +
        '<div class="cc-preview-col"><div class="cc-preview" id="ccPreviewOld"></div><span>Old</span></div>' +
      '</div>' +
      '<div class="cc-inputs">' +
        '<div class="cc-field cc-hex-field"><label for="ccHex">Hex</label><input class="cc-input" id="ccHex" type="text" maxlength="7" spellcheck="false" autocomplete="off" value="#000000"></div>' +
        '<div class="cc-rgb-row">' +
          '<div class="cc-field"><label for="ccR">R</label><input class="cc-input" id="ccR" type="number" min="0" max="255"></div>' +
          '<div class="cc-field"><label for="ccG">G</label><input class="cc-input" id="ccG" type="number" min="0" max="255"></div>' +
          '<div class="cc-field"><label for="ccB">B</label><input class="cc-input" id="ccB" type="number" min="0" max="255"></div>' +
        '</div>' +
      '</div>' +
    '</div>' +
  '</div>');
  const sv = content.querySelector('#ccSaturationValue');
  const hue = content.querySelector('#ccHue');
  const svThumb = content.querySelector('#ccSvThumb');
  const hueThumb = content.querySelector('#ccHueThumb');
  const previewNew = content.querySelector('#ccPreviewNew');
  const previewOld = content.querySelector('#ccPreviewOld');
  const hexEl = content.querySelector('#ccHex');
  const rEl = content.querySelector('#ccR'), gEl = content.querySelector('#ccG'), bEl = content.querySelector('#ccB');

  const clamp01 = n => Math.max(0, Math.min(1, n));
  const hexToRgb = hex => {
    const h = String(hex || '').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  };
  const rgbToHex = (r, g, b) => '#' + [r, g, b].map(n => {
    const v = Math.max(0, Math.min(255, Math.round(n)));
    return v.toString(16).padStart(2, '0');
  }).join('').toUpperCase();
  const rgbToHsv = (r, g, b) => {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return { h, s: max ? d / max : 0, v: max };
  };
  const hsvToRgb = (h, s, v) => {
    const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
  };
  const normalizeHexInput = value => {
    let h = String(value || '').trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(h)) h = h.split('').map(c => c + c).join('');
    return /^[0-9a-fA-F]{6}$/.test(h) ? '#' + h.toUpperCase() : null;
  };

  const state = { h: 0, s: 0, v: 0, oldHex: '#000000' };
  const currentHex = () => {
    const rgb = hsvToRgb(state.h, state.s, state.v);
    return rgbToHex(rgb.r, rgb.g, rgb.b);
  };
  const render = source => {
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
    if (source !== 'hex') hexEl.value = hex;
    if (source !== 'rgb') {
      const rgb = hsvToRgb(state.h, state.s, state.v);
      rEl.value = rgb.r;
      gEl.value = rgb.g;
      bEl.value = rgb.b;
    }
  };

  const initialRgb = hexToRgb(initialHex) || { r: 0, g: 0, b: 0 };
  const initialHsv = rgbToHsv(initialRgb.r, initialRgb.g, initialRgb.b);
  state.h = initialHsv.h;
  state.s = initialHsv.s;
  state.v = initialHsv.v;
  state.oldHex = rgbToHex(initialRgb.r, initialRgb.g, initialRgb.b);
  render('');

  const drag = (area, onMove) => {
    area.addEventListener('pointerdown', e => {
      e.preventDefault();
      try { area.focus({ preventScroll: true }); } catch (err) { try { area.focus(); } catch (err2) {} }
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
  hexEl.addEventListener('input', () => {
    const hex = normalizeHexInput(hexEl.value);
    if (!hex) return;
    const rgb = hexToRgb(hex);
    const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
    state.h = hsv.h; state.s = hsv.s; state.v = hsv.v;
    render('hex');
  });
  hexEl.addEventListener('blur', () => { hexEl.value = normalizeHexInput(hexEl.value) || currentHex(); });
  [rEl, gEl, bEl].forEach(input => {
    input.addEventListener('input', () => {
      const channel = el => {
        const n = parseInt(el.value, 10);
        return isNaN(n) ? 0 : Math.max(0, Math.min(255, n));
      };
      const hsv = rgbToHsv(channel(rEl), channel(gEl), channel(bEl));
      state.h = hsv.h; state.s = hsv.s; state.v = hsv.v;
      render('rgb');
    });
    input.addEventListener('blur', () => render(''));
  });

  const dlg = openModal({
    title: 'More Colors', width: 380, icon: 'palette', content, noCloseX: true, centerFoot: true,
    buttons: [
      { label: 'Cancel', ghost: true, sm: true, onClick: () => true },
      { label: 'OK', primary: true, sm: true, onClick: () => { const hex = currentHex(); try { applyFn(hex); } catch (e) {} return true; } }
    ]
  });
  dlg.modal.classList.add('custom-color');
  content.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target && e.target.classList && e.target.classList.contains('cc-input')) {
      e.preventDefault();
      const hex = currentHex();
      dlg.close();
      try { applyFn(hex); } catch (err) {}
    }
  });
  setTimeout(() => { hexEl.focus(); hexEl.select(); }, 90);
}

function showColorPalette(x, y, onPick, allowNone) {
  if (ecSheetsViewOnly()) return;
  const pop = el('<div class="popup" style="min-width:0"></div>');
  const grid = el('<div class="popup-colors"></div>');
  const colors = ['#000000', '#404040', '#7f7f7f', '#bfbfbf', '#ffffff', '#843c0c', '#c55a11', '#ed7d31', '#f4b183', '#fbe5d5',
    '#5b3b29', '#a0522d', '#d2691e', '#e8a33d', '#ffe4c4', '#264438', '#217346', '#4ea072', '#a9d5bb', '#e2efda',
    '#1e3a2f', '#2e5e4e', '#388573', '#9dc3ae', '#d7e8de', '#1f3864', '#2f5597', '#4472c4', '#8faadc', '#d9e2f3',
    '#5c2d5c', '#8b5e83', '#b57edc', '#d9b3e6', '#f0e1f7', '#7f1d1d', '#c0392b', '#e74c3c', '#f1948a', '#fadbd8'];
  if (allowNone) {
    const none = el('<button class="sw none" title="No color"></button>');
    none.addEventListener('click', () => { onPick('none'); closePopups(); });
    grid.appendChild(none);
  }
  for (const c of colors) {
    const sw = el('<button class="sw" style="background:' + c + '" title="' + c + '" aria-label="' + c + '"></button>');
    sw.addEventListener('click', () => { onPick(c); closePopups(); });
    grid.appendChild(sw);
  }
  pop.appendChild(grid);
  const more = el('<div class="popup-foot"><input type="color" value="#217346" aria-label="Custom color" style="width:34px;height:24px;border:1px solid #d4d4d4;border-radius:3px;padding:1px"><span style="font-size:11px;color:#605e5c">More colors…</span></div>');
  more.querySelector('input').addEventListener('change', e => { onPick(e.target.value); closePopups(); });
  pop.appendChild(more);
  showPopup(pop, null, { x, y });
}

function getRibbonAvailability() {
  const sh = WB ? activeSheet() : null;
  const rg = activeSelRange() || { r1: 0, c1: 0, r2: 0, c2: 0 };

  const hasSelection = !!sh && SEL.ranges.length > 0 && SEL.sheetId === sh.id;

  const formattingContext = hasSelection || (!!sh && Edit.active);
  let hasContent = false;
  if (sh) forEachSelectedCell((r, c) => {
    const cell = sh.cells.get(key(r, c));
    if (cell && (cell.v != null || cell.f)) { hasContent = true; return false; }
  });
  const active = sh ? sh.cells.get(key(SEL.active.r, SEL.active.c)) : null;

  let regionRows = 0;
  if (sh) {
    let region;
    if (SEL.ranges.length === 1 && rg.r2 > rg.r1 && rg.c2 > rg.c1 && !isColSelection(rg) && !isRowSelection(rg)) region = rg;
    else region = detectRegionAround(SEL.active.r, SEL.active.c);
    regionRows = region.r2 - region.r1;
  }
  return {
    formattingContext: formattingContext,
    hasSelection: hasSelection,

    rowCtx: hasSelection && SEL.ranges.every(isRowSelection),
    colCtx: hasSelection && SEL.ranges.every(isColSelection),
    hasContent: hasContent,
    multiCell: SEL.ranges.length > 1 || rg.r1 !== rg.r2 || rg.c1 !== rg.c2,
    inMerge: !!(sh && SEL.active && mergeAt(sh, SEL.active.r, SEL.active.c)),
    hasFormula: !!(active && active.f),
    clipboard: !!Clip.cells,
    auditOn: !!Audit.mode,
    multiRowRegion: regionRows >= 1
  };
}
function setRibbonControlDisabled(control, disabled) {
  if (!control) return;
  control.disabled = !!disabled;
  control.setAttribute('aria-disabled', disabled ? 'true' : 'false');
  control.classList.toggle('is-unavailable', !!disabled);
}
function setRibbonCommandsDisabled(cmd, disabled) {
  const body = $('#ribbon-body');
  if (!body) return;
  body.querySelectorAll('[data-cmd="' + cmd + '"]').forEach(control => setRibbonControlDisabled(control, disabled));
}
function setRibbonDropdownDisabled(id, disabled) {
  const wrap = document.getElementById(id);
  if (!wrap) return;
  const btn = wrap.querySelector('.ms-dropdown-btn');
  if (btn) setRibbonControlDisabled(btn, disabled);
  wrap.classList.toggle('is-unavailable', !!disabled);
}
function updateRibbonAvailability() {
  const s = getRibbonAvailability();

  setRibbonCommandsDisabled('cut', !s.hasContent);
  setRibbonCommandsDisabled('copy', !s.hasContent);
  setRibbonCommandsDisabled('paste', !s.clipboard);

  ['bold', 'italic', 'underline', 'strike', 'borders', 'align', 'numfmt', 'decimals'].forEach(cmd => {
    setRibbonCommandsDisabled(cmd, !s.formattingContext);
  });
  ['rbnFontFamily', 'rbnFontSize', 'rbnFontColor', 'rbnFillColor', 'rbnNumFmt'].forEach(id => {
    setRibbonDropdownDisabled(id, !s.formattingContext);
  });

  setRibbonCommandsDisabled('merge', !(s.multiCell || s.inMerge));

  setRibbonCommandsDisabled('trace', !s.hasFormula);
  setRibbonCommandsDisabled('traceAll', false);

  setRibbonCommandsDisabled('sort', !s.multiRowRegion);
  setRibbonCommandsDisabled('dataTools', !s.multiRowRegion);

  updateUndoRedoUI();
}
function setSheetViewOnlyLocks(viewer) {
  const controls = [];
  document.querySelectorAll('#ribbon-body .ribbon-panel:not([data-panel="view"]) button, #ribbon-body .ribbon-panel:not([data-panel="view"]) input, #ribbon-body .ribbon-panel:not([data-panel="view"]) select, #ribbon-body .ribbon-panel:not([data-panel="view"]) .ms-dropdown-btn, #add-sheet, #fx-cancel, #fx-confirm, #fx-insert').forEach(c => controls.push(c));
  if (!viewer) {
    controls.forEach(c => {
      if (c.dataset.ecViewLocked == null) return;
      delete c.dataset.ecViewLocked;
      c.disabled = false;
      c.setAttribute('aria-disabled', 'false');
      c.classList.remove('is-unavailable');
    });
    return;
  }
  controls.forEach(c => {
    c.dataset.ecViewLocked = '1';
    c.disabled = true;
    c.setAttribute('aria-disabled', 'true');
    c.classList.add('is-unavailable');
  });
}
function updateRibbonState() {
  const body = $('#ribbon-body');
  if (!body) return;
  const sh = activeSheet();
  const viewer = ecSheetsViewOnly();
  if (!viewer) setSheetViewOnlyLocks(false);
  updateRibbonAvailability();
  if (viewer) setSheetViewOnlyLocks(true);
  body.querySelectorAll('.ribbon-btn[data-toggle]').forEach(btn => {
    const item = btn._item;
    if (!item) return;
    let on = false;
    if (item.toggleFn) on = !!item.toggleFn();
    else if (item.toggleKey) {
      const cell = sh.cells.get(key(SEL.active.r, SEL.active.c));
      on = !!(cell && cell.s && cell.s[item.toggleKey]);
      if (item.toggleKey === 'bold' && SEL.ranges.length) {
        let anyOn = false;
        forEachSelectedCell((r, c) => { const cl = sh.cells.get(key(r, c)); if (cl && cl.s && cl.s.bold) anyOn = true; });
        on = anyOn;
      }
    }
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  body.querySelectorAll('[data-rbsync]').forEach(c => { if (c._sync) try { c._sync(); } catch (e) {} });
  body.querySelectorAll('select[_sync]').forEach(s => { if (s._sync) try { s._sync(); } catch (e) {} });
  syncActiveCellStyle();
}

function toggleGridlines() {
  const sh = activeSheet();
  sh.showGridlines = !sh.showGridlines;
  requestPaint();
  Persistence.markDirty();
}
function toggleFormulaBar() {
  VIEW.showFormulaBar = !VIEW.showFormulaBar;
  $('#formula-row').style.display = VIEW.showFormulaBar ? '' : 'none';
  resizeCanvas();
  Persistence.markDirty();
}
function toggleHeadings() {
  VIEW.showHeadings = !VIEW.showHeadings;
  requestPaint();
  Persistence.markDirty();
}
function setZoom(z) {
  VIEW.zoom = clamp(z, ZOOM_MIN, ZOOM_MAX);
  $('#sb-zoom-pct').textContent = Math.round(VIEW.zoom * 100) + '%';
  hideEditor();
  cancelSmoothScroll();
  requestPaint();
  renderChartsLayer();
  Persistence.markDirty();
}

const ZoomAnim = { raf: 0, from: 0, to: 0, t0: 0, dur: 220 };
function animateZoom(target) {
  const to = clamp(target, ZOOM_MIN, ZOOM_MAX);
  if (SmoothScroll.reduced) { setZoom(to); return; }
  if (ZoomAnim.raf) cancelAnimationFrame(ZoomAnim.raf);
  ZoomAnim.raf = 0;
  ZoomAnim.from = VIEW.zoom; ZoomAnim.to = to; ZoomAnim.t0 = performance.now();
  const step = () => {
    ZoomAnim.raf = 0;
    const p = Math.min(1, (performance.now() - ZoomAnim.t0) / ZoomAnim.dur);
    const e = 1 - Math.pow(1 - p, 3);
    setZoom(ZoomAnim.from + (ZoomAnim.to - ZoomAnim.from) * e);
    if (p < 1) ZoomAnim.raf = requestAnimationFrame(step);
    else pulseZoomPct();
  };
  step();
}
function pulseZoomPct() {
  const zp = $('#sb-zoom-pct');
  if (!zp || SmoothScroll.reduced || zp.classList.contains('pulse')) return;
  zp.classList.add('pulse');
  setTimeout(() => zp.classList.remove('pulse'), 500);
}
function zoomFitToWindow() {
  const sh = activeSheet();
  const cv = sh.cols.total();
  const rv = sh.rows.total();
  const host = $('#grid-canvas');
  const w = host ? host.clientWidth : window.innerWidth;
  const h = host ? host.clientHeight : window.innerHeight;
  if (!w || !h || !cv || !rv) return;
  const hdrW = VIEW.showHeadings ? 48 : 0;
  const hdrH = VIEW.showHeadings ? DEF.headerH : 0;
  const z = clamp(Math.min((w - hdrW - 24) / cv, (h - hdrH - 24) / rv), ZOOM_MIN, ZOOM_MAX);
  animateZoom(z);
  toast('Fit to window · ' + Math.round(z * 100) + '%', 'success');
}
function hideEditor() {
  if (Edit.active) finishEdit();
}
function updateUndoRedoUI() {
  const u = $('#hdr-undo'), r = $('#hdr-redo');
  if (u) u.disabled = !H.undo.length;
  if (r) r.disabled = !H.redo.length;
  const ru = $('#rbn-undo'), rr = $('#rbn-redo');
  if (ru) ru.disabled = !H.undo.length;
  if (rr) rr.disabled = !H.redo.length;
}

const TabSeen = { ids: new Set() };
const SheetDrag = { id: null, overId: null, before: true };
function clearSheetDropMarks() {
  document.querySelectorAll('#sheet-tabs .sheet-tab.drop-before, #sheet-tabs .sheet-tab.drop-after')
    .forEach(t => t.classList.remove('drop-before', 'drop-after'));
}

function applySheetReorder(dragId, targetId, before) {
  if (ecSheetsViewOnly()) return;
  const vis = visibleSheets();
  const from = vis.findIndex(s => s.id === dragId);
  const to = vis.findIndex(s => s.id === targetId);

  if (from < 0 || to < 0 || from === to) return;
  const moved = vis.splice(from, 1)[0];
  const at = vis.findIndex(s => s.id === targetId);
  vis.splice(before ? at : at + 1, 0, moved);
  const slots = [];
  WB.sheets.forEach((s, i) => { slots.push(i); });
  const prevOrder = WB.sheets.slice();
  slots.forEach((slot, k) => { WB.sheets[slot] = vis[k]; });
  const nextOrder = WB.sheets.slice();
  if (prevOrder.every((s, i) => s === nextOrder[i])) return;
  pushHistory({
    label: 'Reorder sheets',
    undo() { WB.sheets = prevOrder.slice(); updateSheetTabBar(); },
    redo() { WB.sheets = nextOrder.slice(); updateSheetTabBar(); }
  });
  updateSheetTabBar();
  Persistence.markDirty();
}
function wireSheetTabDrag(tab, sh) {
  tab.draggable = !ecSheetsViewOnly();
  const mark = el('<i class="drop-mark"></i>');
  tab.appendChild(mark);
  tab.addEventListener('dragstart', e => {
    if (ecSheetsViewOnly()) { e.preventDefault(); return; }
    SheetDrag.id = sh.id; SheetDrag.overId = null; SheetDrag.before = true;
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', sh.name); } catch (_) {  }
    tab.classList.add('dragging');
  });
  tab.addEventListener('dragend', () => {
    tab.classList.remove('dragging');
    clearSheetDropMarks();
    SheetDrag.id = null; SheetDrag.overId = null;
  });
  tab.addEventListener('dragover', e => {
    if (!SheetDrag.id || SheetDrag.id === sh.id) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const r = tab.getBoundingClientRect();
    const before = (e.clientX - r.left) < r.width / 2;
    if (SheetDrag.overId === sh.id && SheetDrag.before === before) return;
    clearSheetDropMarks();
    SheetDrag.overId = sh.id; SheetDrag.before = before;
    tab.classList.add(before ? 'drop-before' : 'drop-after');
  });
  tab.addEventListener('dragleave', () => tab.classList.remove('drop-before', 'drop-after'));
  tab.addEventListener('drop', e => {
    e.preventDefault();
    e.stopPropagation();
    if (ecSheetsViewOnly()) { clearSheetDropMarks(); SheetDrag.id = null; SheetDrag.overId = null; return; }
    const id = SheetDrag.id, before = SheetDrag.before;
    clearSheetDropMarks();
    SheetDrag.id = null; SheetDrag.overId = null;
    if (id && id !== sh.id) applySheetReorder(id, sh.id, before);
  });
}

function wireSheetStripDrop(bar) {
  bar.addEventListener('dragover', e => {
    if (!SheetDrag.id) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  });
  bar.addEventListener('drop', e => {
    if (!SheetDrag.id) return;
    e.preventDefault();
    const id = SheetDrag.id;
    clearSheetDropMarks();
    SheetDrag.id = null; SheetDrag.overId = null;
    const vis = visibleSheets();
    if (!vis.length) return;
    const last = vis[vis.length - 1];
    if (id !== last.id) applySheetReorder(id, last.id, false);
  });
}
function updateSheetTabBar() {
  const bar = $('#sheet-tabs');
  bar.innerHTML = '';
  for (const sh of WB.sheets) {
    const tab = el('<button class="sheet-tab' + (sh.id === WB.activeSheetId ? ' active' : '') + (sh.tabColor ? ' has-color' : '') + '" role="tab" aria-selected="' + (sh.id === WB.activeSheetId) + '" tabindex="0" title="' + escapeHtml(sh.name) + '">' +
      (sh.tabColor ? '<span class="tab-dot" style="background:' + sh.tabColor + '"></span>' : '') +
      '<span class="tab-label">' + escapeHtml(sh.name) + '</span></button>');
    tab.dataset.sheetId = sh.id;
    if (!TabSeen.ids.has(sh.id)) { tab.classList.add('tab-enter'); TabSeen.ids.add(sh.id); }
    tab.addEventListener('click', () => setActiveSheet(sh.id));
    tab.addEventListener('dblclick', () => { if (!ecSheetsViewOnly()) beginTabRename(sh, tab); });

    tab.addEventListener('keydown', e => {
      if (ecSheetsViewOnly()) return;
      if (e.key === 'F2' || (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey)) {
        e.preventDefault(); e.stopPropagation();
        beginTabRename(sh, tab);
      }
    });
    tab.addEventListener('contextmenu', e => {
      e.preventDefault();
      e.stopPropagation();
      if (ecSheetsViewOnly()) return;
      showSheetTabContextMenu(e.clientX, e.clientY, sh, tab);
    });
    bar.appendChild(tab);
    wireSheetTabDrag(tab, sh);
  }

  const vis = visibleSheets();
  const idx = vis.findIndex(s => s.id === WB.activeSheetId);
  [['#tab-home', idx <= 0], ['#tab-prev', idx <= 0], ['#tab-next', idx < 0 || idx >= vis.length - 1], ['#tab-end', idx < 0 || idx >= vis.length - 1]]
    .forEach(([sel, off]) => {
      const b = $(sel);
      if (b) { b.disabled = vis.length < 2 || off; b.setAttribute('aria-disabled', String(vis.length < 2 || off)); }
    });
  const activeTab = bar.querySelector('.sheet-tab.active');
  if (activeTab && typeof activeTab.scrollIntoView === 'function') {
    try { activeTab.scrollIntoView({ inline: 'nearest', block: 'nearest' }); } catch (_) {}
  }
}
function beginTabRename(sh, tab) {
  if (ecSheetsViewOnly()) return;
  const input = el('<input type="text" value="' + escapeHtml(sh.name) + '" aria-label="Sheet name">');
  tab.innerHTML = '';
  tab.draggable = false;
  tab.appendChild(input);
  input.focus();
  input.select();
  let done = false, flagged = false;

  input.addEventListener('input', () => {
    if (input.value.length <= SHEET_NAME_MAX) { flagged = false; return; }
    const caret = input.selectionStart;
    const appending = caret === input.value.length;
    input.value = input.value.slice(0, SHEET_NAME_MAX);
    const keep = Math.min(caret, SHEET_NAME_MAX);
    input.setSelectionRange(keep, keep);
    if (flagged || !appending) return;
    flagged = true;
    toast('Sheet names are limited to ' + SHEET_NAME_MAX + ' characters', 'warn');
  });
  const finish = save => {
    if (done) return;
    done = true;
    if (save) {
      if (!renameSheetById(sh.id, input.value.trim())) { updateSheetTabBar(); return; }
    }
    updateSheetTabBar();
  };
  input.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') finish(true);
    else if (e.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));
}

const Find = { text: '', replace: '', matchCase: false, inNotes: false, pos: -1, matches: [], hlCell: null };
let _findBarWired = false;
function toggleFindPanel(show, tab) {
  const bar = $('#findBar');
  if (!show) { bar.style.display = 'none'; Find.hlCell = null; hideNotePopover(); return; }
  if (ecSheetsViewOnly() && tab === 'replace') tab = 'find';
  bar.style.display = 'block';
  wireFindBar();
  if (tab === 'goto') { setTimeout(() => $('#gt-ref').focus(), 40); return; }
  $('#fp-find').focus(); $('#fp-find').select();
  if (Find.text) updateFindCount();
}
function wireFindBar() {
  if (_findBarWired) return;
  _findBarWired = true;
  $('#frCloseBtn').addEventListener('click', () => toggleFindPanel(false));
  const fin = $('#fp-find');
  fin.value = Find.text;
  fin.addEventListener('input', e => { Find.text = e.target.value; Find.matches = []; Find.pos = -1; updateFindCount(); });
  fin.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); findNext(e.shiftKey ? -1 : 1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); findNext(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); findNext(-1); }
  });
  $('#fp-case').addEventListener('change', e => { Find.matchCase = e.target.checked; Find.matches = []; Find.pos = -1; updateFindCount(); });
  $('#fp-notes').addEventListener('change', e => { Find.inNotes = e.target.checked; Find.matches = []; Find.pos = -1; updateFindCount(); });
  $('#fp-next').addEventListener('click', () => findNext(1));
  $('#fp-prev').addEventListener('click', () => findNext(-1));
  $('#fp-replace').addEventListener('input', e => { Find.replace = e.target.value; });
  $('#fp-r1').addEventListener('click', replaceOne);
  $('#fp-ra').addEventListener('click', replaceAll);
  $('#gtGoBtn').addEventListener('click', () => {
    const v = $('#gt-ref').value.trim();
    if (!v) return;
    UI.nameBox.value = v;
    commitNameBox();
  });
  $('#gt-ref').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); $('#gtGoBtn').click(); }
  });
}
function collectMatches() {
  const sh = activeSheet();
  const q = Find.matchCase ? Find.text : Find.text.toLowerCase();
  if (!q) return [];
  const ur = usedRange(sh);
  const out = [];
  for (let r = 0; r <= ur.r2; r++) {
    for (let c = 0; c <= ur.c2; c++) {
      const cell = sh.cells.get(key(r, c));
      if (!cell) continue;
      let text;
      if (cell.f) text = cell.f;
      else if (cell.v != null) text = typeof cell.v === 'number' ? generalNum(cell.v) : String(cell.v);
      else continue;
      const hay = Find.matchCase ? text : text.toLowerCase();
      if (hay.includes(q)) out.push({ r, c });
    }
  }

  if (Find.inNotes && sh.notes && sh.notes.size) {
    for (const [k, stored] of sh.notes) {
      const parts = noteThreadsFromValue(stored).flatMap(n => [String(n.text || ''), ...noteReplies(n).map(rp => String(rp.t || ''))]);
      const hay = Find.matchCase ? parts.join('\n') : parts.join('\n').toLowerCase();
      if (!hay.includes(q)) continue;
      const seg = k.split(',');
      out.push({ r: +seg[0], c: +seg[1], note: true });
    }
  }
  return out;
}
function updateFindCount() {
  const elc = $('#fp-count');
  if (!elc) return;
  Find.matches = collectMatches();
  elc.textContent = Find.text ? Find.matches.length + ' match(es) on this sheet' : '';
}
function findNext(dir) {
  if (!Find.text) return;
  if (!Find.matches.length) Find.matches = collectMatches();
  if (!Find.matches.length) { toast('No matches found for "' + Find.text + '"', 'warn'); return; }

  const cur = { r: SEL.active.r, c: SEL.active.c };
  let idx;
  if (dir > 0) idx = Find.matches.findIndex(m => m.r > cur.r || (m.r === cur.r && m.c > cur.c));
  else { for (let i = Find.matches.length - 1; i >= 0; i--) { const m = Find.matches[i]; if (m.r < cur.r || (m.r === cur.r && m.c < cur.c)) { idx = i; break; } } }
  if (idx === -1) idx = dir > 0 ? 0 : Find.matches.length - 1;
  const m = Find.matches[idx];
  setSelection(m.r, m.c, m.r, m.c);
  Find.hlCell = m.note ? key(m.r, m.c) : null;
  if (m.note) {
    const sh2 = activeSheet();
    if (noteAt(sh2, m.r, m.c)) showNoteThreadPopover(sh2, m.r, m.c, cellScreenRect(sh2, m.r, m.c), false);
  } else hideNotePopover();
}
function replaceOne() {
  if (ecSheetsViewOnly()) return;
  if (!Find.matches.length) Find.matches = collectMatches();
  const cur = Find.matches.find(m => m.r === SEL.active.r && m.c === SEL.active.c);
  if (!cur) { findNext(1); return; }
  replaceAt(activeSheet(), cur.r, cur.c);
  updateFindCount();
  requestPaint();
}
function replaceAll() {
  if (ecSheetsViewOnly()) return;
  const sh = activeSheet();
  const matches = collectMatches();
  if (!matches.length) { toast('No matches found', 'warn'); return; }
  batchHistory(() => {
    for (const m of matches) replaceAt(sh, m.r, m.c);
  }, 'Replace all');
  updateFindCount();
  requestPaint(); updateStatusBar(); updateFormulaBar();
  toast('Replaced ' + matches.length + ' occurrence(s)', 'success');
}
function replaceAt(sh, r, c) {
  const cell = sh.cells.get(key(r, c));
  if (!cell) return;
  const q = Find.matchCase ? Find.text : Find.text.toLowerCase();
  const doRepl = text => {
    if (!Find.matchCase) {
      let out = '', i = 0;
      const low = text.toLowerCase();
      while (i < text.length) {
        const idx = low.indexOf(q, i);
        if (idx === -1) { out += text.slice(i); break; }
        out += text.slice(i, idx) + Find.replace;
        i = idx + Find.text.length;
      }
      return out;
    }
    return text.split(Find.text).join(Find.replace);
  };
  if (cell.f) {
    commitCellValue(sh, r, c, doRepl(cell.f));
  } else if (cell.v != null) {
    if (typeof cell.v === 'number') {
      const t = doRepl(generalNum(cell.v));
      commitCellValue(sh, r, c, t);
    } else {
      commitCellValue(sh, r, c, doRepl(String(cell.v)));
    }
  }

  if (Find.inNotes) {
    const note = noteAt(sh, r, c);
    if (note) {
      const nt = doRepl(String(note.text || ''));
      if (nt !== note.text) setNote(sh, r, c, nt);
    }
  }
}

function openRemoveDuplicates() {
  if (ecSheetsViewOnly()) return;
  const sh = activeSheet();
  const rg = activeSelRange();
  if (SEL.ranges.length !== 1 || rg.r2 === rg.r1 || isColSelection(rg) || isRowSelection(rg)) {
    toast('Select a range with at least two rows first', 'warn'); return;
  }
  const cols = [];
  for (let c = rg.c1; c <= rg.c2; c++) cols.push(c);
  const before = snapshotSheet(sh);
  const seen = new Set();
  const keepRows = [];
  let removed = 0;
  for (let r = rg.r1; r <= rg.r2; r++) {
    const keySig = cols.map(c => {
      const cell = sh.cells.get(key(r, c));
      const v = cell ? (cell.f ? getComputedCell(sh.id, r, c) : cell.v) : null;
      return String(v == null ? '' : v).toLowerCase();
    }).join('');
    if (seen.has(keySig)) { removed++; continue; }
    seen.add(keySig);
    keepRows.push(r);
  }
  if (removed === 0) { toast('No duplicate rows found', 'info'); return; }
  let w = 0;
  for (let r = rg.r1; r <= rg.r2; r++) {
    const keep = keepRows.includes(r);
    for (let c = rg.c1; c <= rg.c2; c++) {
      if (!keep) continue;
      const src = sh.cells.get(key(r, c));
      writeCell(sh, rg.r1 + w, c, src ? { v: src.v, f: src.f, s: src.s } : { v: null, f: null, s: null });
    }
    if (keep) w++;
  }
  for (let r = rg.r1 + w; r <= rg.r2; r++) for (let c = rg.c1; c <= rg.c2; c++) writeCell(sh, r, c, { v: null, f: null, s: null });
  const after = snapshotSheet(sh);
  pushHistory({ label: 'Remove duplicates', undo: () => restoreSheet(sh, before), redo: () => restoreSheet(sh, after) });
  requestPaint(); Persistence.markDirty();
  updateStatusBar(); updateFormulaBar(); renderChartsLayer();
  toast(removed + ' duplicate row(s) removed', 'success');
}

function paletteCommands() {
  const cmds = [];
  const seen = new Set();
  const add = (label, iconName, group, action) => {
    if (!label || typeof action !== 'function') return;
    const id = String(label).toLowerCase();
    if (seen.has(id)) return;
    seen.add(id);
    cmds.push({ label: String(label), icon: iconName || 'dots', group: group || 'Commands', action });
  };

  add('Undo', 'undo', 'Edit', () => undo());
  add('Redo', 'redo', 'Edit', () => redo());
  add('Save Now', 'save', 'Document', () => { Persistence.flush(); toast('Autosaved to this browser', 'success', 1300); });

  add('Merge Across', 'merge', 'Home', () => mergeSelection('across'));
  add('Unmerge', 'unmerge', 'Home', () => mergeSelection('unmerge'));
  try {
    const cfg = ribbonConfig();
    for (const tabName in cfg) {
      for (const g of cfg[tabName]) {
        for (const item of g.items) {
          if (item.custom === 'stack' || item.custom === 'arrange') {
            for (const sub of item.items) add(sub.title || sub.label, sub.icon, tabName, sub.action);
            continue;
          }
          if (item.action) add(item.title || item.label, item.icon, tabName, item.action);

          if (item.menu) {
            const menu = typeof item.menu === 'function' ? item.menu() : item.menu;
            for (const sub of menu) {
              if (!sub || sub.sep || sub.custom) continue;
              const label = item.action ? sub.label : (item.label + ' — ' + sub.label);
              add(label, sub.icon || item.icon, tabName, sub.action);
              if (sub.submenu) {
                for (const s2 of sub.submenu) { if (s2 && !s2.sep) add(item.label + ' — ' + s2.label, s2.icon || item.icon, tabName, s2.action); }
              }
            }
          }
        }
      }
    }
  } catch (err) {  }
  return cmds;
}
let PAL = null;
function openCommandPalette() {
  if (PAL) { closeCommandPalette(); return; }
  closePopups();
  const overlay = el('<div class="palette-overlay" role="dialog" aria-modal="true" aria-label="Command palette"></div>');
  const box = el('<div class="palette">' +
    '<div class="palette-head">' + icon('search', 'pal-search') +
    '<input class="palette-input" type="text" placeholder="Type a command…" aria-label="Search commands" spellcheck="false" autocomplete="off">' +
    '<span class="palette-esc" aria-hidden="true">esc</span></div>' +
    '<div class="palette-list" role="listbox" aria-label="Commands"></div>' +
    '<div class="palette-foot"><span>' + icon('command', 'pal-cmd') + ' Type to filter · ↑↓ to navigate · Enter to run</span><span class="palette-count"></span></div>' +
    '</div>');
  overlay.appendChild(box);
  document.body.appendChild(overlay);
  PAL = { overlay, box, input: box.querySelector('.palette-input'), list: box.querySelector('.palette-list'), cmds: paletteCommands(), sel: 0, filtered: [] };
  requestAnimationFrame(() => { if (PAL) PAL.overlay.classList.add('open'); });
  renderPaletteList('');
  PAL.input.addEventListener('input', () => { PAL.sel = 0; renderPaletteList(PAL.input.value); });
  PAL.input.addEventListener('keydown', e => {
    if (!PAL) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); movePaletteSel(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); movePaletteSel(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); runPaletteSel(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeCommandPalette(); }
  });
  const backdropDismiss = e => { if (PAL && e.target === overlay) closeCommandPalette(); };
  overlay.addEventListener('pointerdown', backdropDismiss);
  overlay.addEventListener('mousedown', backdropDismiss);
  overlay.addEventListener('click', backdropDismiss);
  setTimeout(() => { if (PAL) PAL.input.focus(); }, 0);
}
function renderPaletteList(q) {
  if (!PAL) return;
  const query = (q || '').trim().toLowerCase();
  let items = PAL.cmds;
  if (query) {
    const tokens = query.split(/\s+/).filter(Boolean);
    const scored = [];
    for (const c of items) {
      const hay = (c.label + ' ' + c.group).toLowerCase();
      let total = 0, ok = true;
      for (const tok of tokens) {
        const idx = hay.indexOf(tok);
        if (idx >= 0) { total += idx === 0 ? 0 : idx; continue; }

        const words = c.label.toLowerCase().split(/[^a-z0-9%]+/).filter(Boolean);
        let best = -1;
        for (const w of words) {
          if (w.indexOf(tok) >= 0) { best = Math.min(best < 0 ? 1e9 : best, w.indexOf(tok)); continue; }
          if (tok.length >= 3 && w.length > 2) {
            let pi = 0;
            for (let i = 0; i < w.length && pi < tok.length; i++) if (w[i] === tok[pi]) pi++;
            if (pi === tok.length) best = Math.min(best < 0 ? 1e9 : best, 200 + (w.length - tok.length));
          }
        }
        if (best < 0) { ok = false; break; }
        total += best;
      }
      if (ok) scored.push({ c, score: total + (c.group === 'Home' ? -0.4 : 0) });
    }
    scored.sort((a, b) => a.score - b.score);
    items = scored.map(s => s.c);
  }
  PAL.filtered = items.slice(0, 60);
  const list = PAL.list;
  list.innerHTML = '';
  if (!PAL.filtered.length) {
    list.appendChild(el('<div class="palette-empty">No matching commands</div>'));
  } else {
    PAL.filtered.forEach((c, i) => {
      const row = el('<div class="palette-item' + (i === PAL.sel ? ' sel' : '') + '" role="option" aria-selected="' + (i === PAL.sel) + '">' +
        '<span class="palette-ic">' + icon(c.icon) + '</span>' +
        '<span class="palette-label">' + escapeHtml(c.label) + '</span>' +
        '<span class="palette-group">' + escapeHtml(c.group) + '</span></div>');
      row.addEventListener('mouseenter', () => setPaletteSel(i));
      row.addEventListener('click', () => { PAL.sel = i; runPaletteSel(); });
      list.appendChild(row);
    });
  }
  const cnt = PAL.overlay.querySelector('.palette-count');
  if (cnt) cnt.textContent = query ? (PAL.filtered.length + ' / ' + PAL.cmds.length) : (PAL.cmds.length + ' commands');
  const selEl = list.querySelector('.palette-item.sel');
  if (selEl) selEl.scrollIntoView({ block: 'nearest' });
}
function setPaletteSel(i) {
  if (!PAL) return;
  PAL.sel = i;
  PAL.list.querySelectorAll('.palette-item').forEach((n, j) => {
    n.classList.toggle('sel', j === i);
    n.setAttribute('aria-selected', j === i ? 'true' : 'false');
  });
}
function movePaletteSel(d) {
  if (!PAL || !PAL.filtered.length) return;
  setPaletteSel((PAL.sel + d + PAL.filtered.length) % PAL.filtered.length);
  const rows = PAL.list.querySelectorAll('.palette-item');
  if (rows[PAL.sel]) rows[PAL.sel].scrollIntoView({ block: 'nearest' });
}
function runPaletteSel() {
  if (!PAL || !PAL.filtered[PAL.sel]) return;
  const c = PAL.filtered[PAL.sel];
  closeCommandPalette();
  try { c.action(); } catch (err) { console.error(err); }
  updateRibbonState();
}
function closeCommandPalette() {
  if (!PAL) return;
  const p = PAL; PAL = null;
  const ov = p.overlay;
  if (SmoothScroll.reduced) { ov.remove(); return; }
  ov.classList.remove('open');
  ov.classList.add('closing');
  setTimeout(() => ov.remove(), 150);
}

function bootChrome() {
  buildRibbon();
  updateSheetTabBar();
  updateSaveStatus();
  $('#sb-zoom-pct').textContent = Math.round(VIEW.zoom * 100) + '%';
  $('#formula-row').style.display = VIEW.showFormulaBar ? '' : 'none';
  updateUndoRedoUI();
}
function resizeCanvas() {
  const area = $('#grid-area');
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  R.dpr = dpr;
  const w = area.clientWidth, h = area.clientHeight;
  R.canvas.width = Math.max(10, Math.round(w * dpr));
  R.canvas.height = Math.max(10, Math.round(h * dpr));
  R.canvas.style.width = w + 'px';
  R.canvas.style.height = h + 'px';
  requestPaint();
}
function setupChrome() {
  R.canvas = $('#grid-canvas');
  R.ctx = R.canvas.getContext('2d');
  refStripePat = null;
  UI.editor = $('#cell-editor');
  UI.formulaInput = $('#formula-input');
  UI.nameBox = $('#name-box');
  UI.measureCtx = document.createElement('canvas').getContext('2d');
  UI.canvasFocus = () => { try { R.canvas.focus(); } catch (e) {} };
  R.canvas.tabIndex = 0;
  setupGridEvents();

  $('#fx-cancel').innerHTML = icon('x');
  $('#fx-confirm').innerHTML = icon('check');
  $('#name-box-dd').innerHTML = icon('chevDown');
  $('#formula-expand').innerHTML = icon('chevDown');
  $('#fx-cancel').addEventListener('click', () => { if (Edit.active) cancelEdit(); else cancelFormulaBar(); UI.canvasFocus(); });
  $('#fx-confirm').addEventListener('click', () => { if (Edit.active) commitEditor(); else commitFormulaBar(); UI.canvasFocus(); });
  $('#fx-insert').addEventListener('click', () => openInsertFunctionDialog());

  ['#fx-cancel', '#fx-confirm', '#fx-insert', '#name-box-dd', '#formula-expand'].forEach(sel => {
    $(sel).addEventListener('mousedown', e => e.preventDefault());
  });
  $('#name-box-dd').addEventListener('click', e => {
    const names = Object.keys(WB.names);
    const items = names.length ? names.map(n => ({ label: WB.names[n].name, action: () => { UI.nameBox.value = WB.names[n].name; commitNameBox(); } })) : [{ label: '(no named ranges)', disabled: true }];
    showPopupMenu(items, e.currentTarget.getBoundingClientRect().left, e.currentTarget.getBoundingClientRect().bottom + 2);
  });
  UI.formulaInput.addEventListener('focus', () => {
    if (!Edit.active) {
      beginEdit(SEL.active.r, SEL.active.c, { fromFormulaBar: true, cursorMode: true });
      UI.formulaInput.focus();
    }
  });
  UI.formulaInput.addEventListener('input', e => { autoParen(UI.formulaInput, e); if (Edit.active) { UI.editor.value = UI.formulaInput.value;  UI.editor.setSelectionRange(UI.formulaInput.selectionStart, UI.formulaInput.selectionEnd); Edit.dirty = true; } updateFormulaAC(UI.formulaInput); updateFormulaArgTip(UI.formulaInput); });
  UI.formulaInput.addEventListener('keydown', () => { if (FxAC.open) FxAC.host = UI.formulaInput; });
  UI.nameBox.addEventListener('focus', () => UI.nameBox.select());
  watchRefSelection();
  $('#formula-expand').addEventListener('click', () => $('#formula-row').classList.toggle('expanded'));

  $('#fileModalCloseXBtn').addEventListener('click', closeFileModal);
  $('#fileModal').addEventListener('click', e => { if (e.target.id === 'fileModal') closeFileModal(); });
  $('#fileCloseBtn').addEventListener('click', () => { closeFileModal(); closeWorkbookToWelcome(); });
  const leaveCollabBtn = $('#leaveCollabBtn');
  if (leaveCollabBtn) leaveCollabBtn.addEventListener('click', () => {
    closeFileModal();
    const c = sheetsCollab();
    if (c && typeof c.leave === 'function') c.leave();
  });
  $('#fileDeleteBtn').addEventListener('click', () => {
    if (ecSheetsSharedGuest()) { toast('Only the owner can delete this workbook', 'info'); return; }
    closeFileModal(); deleteCurrentWorkbook();
  });
  $('#fileImportBtn').addEventListener('click', () => { closeFileModal(); importFileDialog(); });
  $('#fileExportXlsxBtn').addEventListener('click', () => { closeFileModal(); exportXlsx(); });
  $('#fileExportCsvBtn').addEventListener('click', () => { closeFileModal(); exportCsv(); });
  $('#filePrintBtn').addEventListener('click', () => { closeFileModal(); printWorksheet(); });
  const welcomeNewBtn = $('#welcomeNewBtn');
  if (welcomeNewBtn) welcomeNewBtn.addEventListener('click', welcomeNew);
  const welcomeImportBtn = $('#welcomeImportBtn');
  if (welcomeImportBtn) welcomeImportBtn.addEventListener('click', welcomeImport);
  const fileNameInput = $('#fileModalNameInput');
  fileNameInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); fileNameInput.blur(); closeFileModal(); }
  });
  fileNameInput.addEventListener('input', () => {
    const t = fileNameInput.value.trim() || 'Untitled workbook';
    if (t !== WB.title) { WB.title = t; Persistence.markDirty(); }
  });
  $('#add-sheet').innerHTML = icon('plus');
  $('#add-sheet').addEventListener('click', () => addSheet(WB.activeSheetId));
  wireSheetStripDrop($('#sheet-tabs'));
  $('#tab-home').innerHTML = icon('chevsLeft');
  $('#tab-prev').innerHTML = icon('chevLeft');
  $('#tab-next').innerHTML = icon('chevRight');
  $('#tab-end').innerHTML = icon('chevsRight');

  $('#tab-home').addEventListener('click', () => switchSheetEdge(false));
  $('#tab-prev').addEventListener('click', () => switchSheetDelta(-1));
  $('#tab-next').addEventListener('click', () => switchSheetDelta(1));
  $('#tab-end').addEventListener('click', () => switchSheetEdge(true));
  $('#sb-zoom-pct').addEventListener('click', () => animateZoom(1));
  setupEditorEvents();
  window.addEventListener('resize', rafThrottle(() => { resizeCanvas(); positionRibbonIndicator(); }));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => positionRibbonIndicator());
  document.addEventListener('mousedown', e => {
    if (Edit.active && !Edit.refMode) {
      const t = e.target;
      if (t !== UI.editor && !t.closest('#formula-row') && !t.closest('.popup') && !t.closest('.modal-overlay') && t.id !== 'grid-canvas') {
        finishEdit();
      }
    }
  });
  window.addEventListener('beforeunload', () => { try { Persistence.flush(); } catch (e) {} });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') Persistence.flush(); });
}

let booted = false;
async function boot() {
  if (booted) return;
  booted = true;
  if (window.EmeraldAuth && window.EmeraldAuth.ready) await window.EmeraldAuth.ready();
  setupChrome();
  setupConnectionMonitor();
  const sharedStartup = !!(window.EmeraldCollab && window.EmeraldCollab.hasSharedIntent && window.EmeraldCollab.hasSharedIntent('sheets'));
  if (sharedStartup) {
    // A shared-room join is about to replace the editor state. Keep a neutral
    // placeholder workbook so local boot cannot overwrite the shared snapshot
    // or push stale local data back to the room.
    deserializeWorkbook(newWorkbookData());
    WB._persist = false;
    Persistence.docId = WB.id;
  } else {
    await loadLastOrNew();
    showWelcomeScreen(true);
  }

  if (window.EmeraldIDBStorage && window.EmeraldIDBStorage.subscribe) {
    window.EmeraldIDBStorage.subscribe(({ key }) => {
      if (typeof key === 'string' && (key.indexOf('emerald.sheets.workbook.') === 0 || key === 'emerald.sheets.index' || key === 'emerald.drive.trash' || key.indexOf('emerald.drive.flags.sheets:') === 0)) {
        renderWelcomeCards();
      }
    });
  }

  const ownedParam = sharedStartup ? null : (() => { try { return new URLSearchParams(location.search).get('owned'); } catch (e) { return null; } })();
  if (ownedParam) {
    try {
      const doc = await IO.loadDoc(ownedParam);
      if (doc && doc.data) { await openWorkbook(ownedParam, false); }
      else { history.replaceState({}, document.title, location.pathname); }
    } catch (e) { history.replaceState({}, document.title, location.pathname); }
  }

  setInterval(() => { if (Clip.marquee) requestPaint(); }, 120);

  setInterval(() => { if (Calc.dirty.size === 0) return; }, 5000);
  console.log('EmeraldSheets ready — sheets:', WB.sheets.length);

  window.ZS = {
    historyLen: () => H.undo.length,
    redoLen: () => H.redo.length,
    historyLabels: () => H.undo.map(e => e.label || '?'),
    redoLabels: () => H.redo.map(e => e.label || '?'),
    auditState: () => ({ mode: Audit.mode, target: Audit.target, count: Audit.arrows.length, arrows: Audit.arrows.map(a => a.kind === 'xsheet' ? 'xsheet:' + a.dir + ':' + a.label : a.kind + (a.from ? ' from ' + a.from.r + ',' + a.from.c : '') + (a.to ? ' to ' + a.to.r + ',' + a.to.c : '') + (a.range ? ' rng ' + JSON.stringify(a.range) : '')) }),
    cell: (addr) => { try { const sh = activeSheet(); const p = parseAddr(addr); const m = sh.cells.get(key(p.r, p.c)); if (!m) return null; const raw = getComputedCell(sh.id, p.r, p.c); const cv = raw == null ? null : (typeof raw === 'object' ? (isErr(raw) ? raw.err : (raw.__r ? 'range' : 'obj')) : raw); return { v: m.v, f: m.f, cv }; } catch (e) { return 'err:' + e.message; } },
    xy: (addr) => { try { const sh = activeSheet(); const p = parseAddr(addr); const x = colScreenX(sh, p.c) + colScreenW(sh, p.c) / 2; const y = rowScreenY(sh, p.r) + rowScreenH(sh, p.r) / 2; const cv = document.getElementById('grid-canvas').getBoundingClientRect(); return { x: Math.round(cv.left + x), y: Math.round(cv.top + y), corner: { x: Math.round(cv.left + colScreenX(sh, p.c) + colScreenW(sh, p.c) - 2), y: Math.round(cv.top + rowScreenY(sh, p.r) + rowScreenH(sh, p.r) - 2) } }; } catch (e) { return 'err:' + e.message; } },
    view: () => ({ zoom: VIEW.zoom, headings: VIEW.showHeadings, gridlines: activeSheet().showGridlines, scrollX: Scroll.x, scrollY: Scroll.y, sheet: activeSheet().name, cells: activeSheet().cells.size, notes: activeSheet().notes ? activeSheet().notes.size : -1 }),
    extent: () => { const sh = activeSheet(); return { rows: sh.rows.max, cols: sh.cols.max, totalRowPx: Math.round(sh.rows.total()), totalColPx: Math.round(sh.cols.total()), usedMax: Object.assign({}, sh.usedMax) }; },
    layout: () => R.layout ? { gridX: R.layout.gridX, gridY: R.layout.gridY, w: R.layout.w, h: R.layout.h, zoom: R.layout.zoom, frzR: R.layout.frzR, frzC: R.layout.frzC, scrollVisibleV: R.layout.scrollVisibleV } : null,
    repaint: () => { paint(); return 'painted'; },
    chartData: (idx) => { try { const ch = activeSheet().charts[idx]; return ch ? chartExtractData(ch) : null; } catch (e) { return 'err:' + e.message; } },
    notes: () => { const sh = activeSheet(); return sh.notes ? [...sh.notes.entries()].flatMap(([k, stored]) => noteThreadsFromValue(stored).map(n => ({ key: k, id: n.id, text: n.text }))) : []; },
    bench: (rows) => {
      rows = Math.min(Math.max(rows || 10000, 100), 50000);
      const sh = activeSheet();
      const t0 = performance.now();
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < 8; c++) sh.cells.set(key(r, c), { v: (r * 8 + c) % 977, f: null, s: null, cv: undefined, ast: undefined });
      }
      if (rows - 1 > sh.usedMax.r) sh.usedMax.r = rows - 1;
      if (7 > sh.usedMax.c) sh.usedMax.c = 7;
      growExtent(sh, rows, 8);
      sh.rows.invalidate();
      const t1 = performance.now();
      paint();
      const t2 = performance.now();
      const oy = Scroll.y;
      Scroll.y = Math.min(oy + 600, sh.rows.total());
      paint();
      Scroll.y = oy;
      paint();
      const t3 = performance.now();
      return { filledCells: rows * 8, fillMs: Math.round(t1 - t0), firstPaintMs: Math.round(t2 - t1), scrollRepaintMs: Math.round(t3 - t2) };
    },
    benchClear: () => {
      const sh = activeSheet();
      const n = sh.cells.size;
      sh.cells.clear(); sh.rows.invalidate();
      paint();
      return { cleared: n };
    },
    chartInfo: (idx) => { try { const ch = activeSheet().charts[idx]; return ch ? { type: ch.type, range: ch.range, x: ch.x, y: ch.y, w: ch.w, h: ch.h, labels: !!ch.dataLabels, labelPos: ch.labelPos || 'out', labelFmt: ch.labelFmt || null, axisTitles: ch.axisTitles || null } : null; } catch (e) { return 'err:' + e.message; } },
    printDry: () => { try { const html = buildPrintHtml(activeSheet()); return { len: html.length, charts: (html.match(/class="print-chart"/g) || []).length, hasWrap: html.indexOf('print-grid-wrap') !== -1 }; } catch (e) { return 'err:' + e.message; } },
    importBuffer: async (buf, name) => { try { await importXlsx(new File([buf], name || 'import.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); return ZS.stats(); } catch (e) { return 'err:' + e.message; } },
    formula: (addr, f) => { try { const p = parseAddr(addr); writeCell(activeSheet(), p.r, p.c, { v: null, f }); rebuildAllDeps(); const v = getComputedCell(activeSheet().id, p.r, p.c); return { v: isErr(v) ? v.err : v }; } catch (e) { return 'err:' + e.message; } },
    undo: () => { undo(); return ZS.historyLabels(); },
    redo: () => { redo(); return ZS.redoLabels(); },
    sortRange: (rg, keys, opts) => { sortRange(rg, keys, opts || { header: false }); return true; },
    newSheet: () => { const sh = makeSheet(uniqueSheetName('Sheet')); WB.sheets.push(sh); setActiveSheet(sh.id); updateSheetTabBar(); requestPaint(); return sh.name; },
    sheets: () => WB.sheets.map(s => ({ name: s.name, cells: s.cells.size })),
    stats: () => ({ sheets: WB.sheets.length, active: activeSheet().name, cells: activeSheet().cells.size }),
    style: (addr) => { try { const p = parseAddr(addr); const cell = activeSheet().cells.get(key(p.r, p.c)); return cell && cell.s ? Object.assign({}, cell.s) : null; } catch (e) { return 'err:' + e.message; } },

    persistRoundTrip: () => {
      const before = serializeWorkbook();
      const json = JSON.parse(JSON.stringify(before));
      deserializeWorkbook(json);
      rebuildAllDeps();
      return ZS.features();
    },

    exportBytes: async () => { try { const ok = await ensureXlsxLib(); if (!ok) return 'err:no library'; detectXlsxStyleWriter(); const wb = XLSX.utils.book_new(); for (const sh of WB.sheets) { const ws = {}; const ur = usedRange(sh); const range = { s: { r: 0, c: 0 }, e: { r: Math.min(ur.r2, 100000), c: Math.min(ur.c2, 1000) } }; const cache = new Map(); for (let r = range.s.r; r <= range.e.r; r++) for (let c = range.s.c; c <= range.e.c; c++) { const cell = sh.cells.get(key(r, c)); if (!cell) continue; const o = { v: cell.v, t: typeof cell.v === 'number' ? 'n' : typeof cell.v === 'boolean' ? 'b' : 's' }; if (cell.v == null) continue; if (XLSX_STYLE_WRITE && cell.s) { let xs = cache.get(cell.s); if (xs === undefined) { xs = appStyleToXlsx(cell.s); cache.set(cell.s, xs); } if (xs) o.s = xs; } if (cell.s && cell.s.numberFormat) o.z = cell.s.numberFormat; ws[XLSX.utils.encode_cell({ r, c })] = o; } ws['!ref'] = XLSX.utils.encode_range(range); ws['!merges'] = sh.merges.map(m => ({ s: { r: m.r1, c: m.c1 }, e: { r: m.r2, c: m.c2 } })); XLSX.utils.book_append_sheet(wb, ws, sh.name.slice(0, SHEET_NAME_MAX)); } const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }); return { bytes: out, styleWriter: XLSX_STYLE_WRITE, version: String((window.XLSX && window.XLSX.version) || ''), styleVersion: String((window.XLSX && window.XLSX.style_version) || '') }; } catch (e) { return 'err:' + e.message; } },
    importBytes: async (buf) => ZS.importBuffer(buf, 'roundtrip.xlsx'),

    fresh: () => {

      deserializeWorkbook(newWorkbookData(WB.title));
      WB._persist = false;
      H.undo.length = 0; H.redo.length = 0;
      updateUndoRedoUI();
      rebuildAllDeps();
      Persistence.setDocId(WB.id);
      updateSheetTabBar();
      SEL.ranges = [{ r1: 0, c1: 0, r2: 0, c2: 0 }];
      SEL.active = { r: 0, c: 0 }; SEL.activeIdx = 0;
      requestPaint();
      return ZS.stats();
    },
    reset: () => {
      const sh = activeSheet();
      for (const k of [...sh.cells.keys()]) writeCell(sh, +k.split(',')[0], +k.split(',')[1], { v: null, f: null, s: null });
      for (const [i] of [...sh.rows.meta]) sh.rows.set(+i, { hidden: false, fhidden: false, size: null });
      for (const [i] of [...sh.cols.meta]) sh.cols.set(+i, { hidden: false, fhidden: false, size: null });
      SEL.ranges = [{ r1: 0, c1: 0, r2: 0, c2: 0 }];
      SEL.active = { r: 0, c: 0 }; SEL.activeIdx = 0;
      requestPaint();
      return ZS.stats();
    },
    styleCell: (addr, st) => { try { const p = parseAddr(addr); writeCell(activeSheet(), p.r, p.c, { s: normStyle(st) }); return ZS.style(addr); } catch (e) { return 'err:' + e.message; } },
    display: (addr) => { try { const p = parseAddr(addr); return displayValue(activeSheet(), p.r, p.c).text; } catch (e) { return 'err:' + e.message; } },
    write: (addr, v) => { try { const p = parseAddr(addr); writeCell(activeSheet(), p.r, p.c, { v: typeof v === 'number' ? v : String(v) }); rebuildAllDeps(); return true; } catch (e) { return 'err:' + e.message; } },
    errors: () => window.__errs || []
  };
}
document.addEventListener('DOMContentLoaded', () => { boot(); });
if (document.readyState !== 'loading') { try { boot(); } catch (e) { console.error(e); } }

/* EmeraldSuite live collaboration (Sheets adapter). */
(function () {
  if (!window.EmeraldCollab) return;
  var collab = null, applying = false, bootedAdapter = false, guestSession = false, endedApplied = false;
  var origMarkDirty = Persistence.markDirty.bind(Persistence);
  var origFlush = Persistence.flush.bind(Persistence);
  Persistence.markDirty = function () {
    if (collab && collab.isShared() && !applying && collab.canEdit()) {
      try { collab.refresh(); } catch (_) {}
    }
    if (guestSession) { Persistence.state = 'saved'; try { updateSaveStatus(); } catch (_) {} return; }
    return origMarkDirty();
  };
  Persistence.flush = function () {
    if (guestSession) { Persistence.state = 'saved'; try { updateSaveStatus(); } catch (_) {} return Promise.resolve(); }
    return origFlush();
  };
  function isViewer() { return !!(collab && collab.isShared() && collab.getRole() !== 'edit'); }
  function stateFromWorkbook() {
    if (!WB) return null;
    var wb = serializeWorkbook();
    var sheets = {}, order = [];
    (wb.sheets || []).forEach(function (sh) { sheets[sh.id] = JSON.parse(JSON.stringify(sh)); order.push(sh.id); });
    return { title: wb.title || 'Untitled workbook', sheets: sheets, order: order, names: JSON.parse(JSON.stringify(wb.names || {})), calcMode: wb.calcMode || 'auto', createdAt: wb.createdAt || nowTs() };
  }
  function dataFromState(state, id) {
    var active = (WB && WB.activeSheetId) || null;
    if (!active || !state.sheets || !state.sheets[active]) active = (state.order || [])[0] || null;
    var oldView = WB ? { zoom: VIEW.zoom, showFormulaBar: VIEW.showFormulaBar, showHeadings: VIEW.showHeadings, showFormulas: VIEW.showFormulas } : {};
    return { v: 1, id: id || (WB && WB.id) || newWorkbookId(), title: state.title || 'Untitled workbook', createdAt: state.createdAt || nowTs(), sheets: (state.order || []).map(function (sid) { return state.sheets[sid]; }).filter(Boolean), activeSheetId: active, names: state.names || {}, calcMode: state.calcMode || 'auto', view: oldView };
  }
  function axisEntriesFromModel(axis) {
    return Array.from(axis.meta.entries())
      .filter(function (e) { var m = e[1]; return m && (m.size != null || m.hidden || m.fhidden); })
      .map(function (e) { var m = e[1]; return [e[0], m.size == null ? null : m.size, m.hidden ? 1 : 0, m.fhidden ? 1 : 0]; })
      .sort(function (a, b) { return a[0] - b[0]; });
  }
  function axisEntriesFromSpec(spec) {
    return Object.keys(spec || {}).map(function (k) {
      var m = spec[k] || {};
      return [+k, m.s == null ? null : m.s, m.h ? 1 : 0, m.fh ? 1 : 0];
    }).filter(function (e) { return e[1] != null || e[2] || e[3]; })
      .sort(function (a, b) { return a[0] - b[0]; });
  }
  function applyAxisEntries(axis, entries) {
    axis.meta.clear();
    entries.forEach(function (e) { axis.set(e[0], { size: e[1] == null ? undefined : e[1], hidden: !!e[2], fhidden: !!e[3] }); });
    axis._dirty = true;
  }
  function cellEqual(local, rc) {
    if (!local) return false;
    var lv = local.v === undefined ? null : local.v;
    var rv = rc.v === undefined ? null : rc.v;
    if (lv !== rv) return false;
    if ((local.f || null) !== (rc.f || null)) return false;
    var ls = local.s || null, rs = rc.s || null;
    if (ls === rs) return true;
    if (!ls || !rs) return false;
    try { return JSON.stringify(ls) === JSON.stringify(rs); } catch (_) { return false; }
  }
  function currentNotesSpec(sh) {
    return Array.from(sh.notes.entries()).map(function (e) {
      return [e[0], noteThreadsFromValue(e[1]).map(function (n) {
        return { id: n.id, t: n.text, a: n.author, ts: n.ts, r: noteReplies(n), rs: n.resolved ? 1 : 0 };
      })];
    });
  }
  function parseNotesSpec(notesList) {
    var m = new Map();
    (notesList || []).forEach(function (entry) {
      if (!entry || !entry[0]) return;
      var stored = entry[1];
      var threads = Array.isArray(stored) ? stored : stored ? [stored] : [];
      m.set(entry[0], threads.map(function (n) {
        return {
          id: String(n.id || uid()), text: String(n.t || ''), author: n.a || '', ts: n.ts || null,
          resolved: !!n.rs, replies: Array.isArray(n.r) ? n.r.map(function (rp) { return { a: String(rp.a || 'Me'), t: String(rp.t || ''), ts: rp.ts || null }; }) : []
        };
      }));
    });
    return m;
  }
  function reconcileCells(sh, remoteCells, stats) {
    var rc = remoteCells || {};
    var any = false, usedDirty = false;
    var maxR = 0, maxC = 0;
    Object.keys(rc).forEach(function (k) {
      var ci = k.indexOf(','); if (ci < 0) return;
      var r = +k.slice(0, ci), c = +k.slice(ci + 1);
      if (!(r >= 0) || !(c >= 0)) return;
      if (r > maxR) maxR = r; if (c > maxC) maxC = c;
      var spec = rc[k] || {};
      var local = sh.cells.get(k);
      if (cellEqual(local, spec)) return;
      var existed = !!local;
      if (!local) local = { v: null, f: null, s: null, cv: undefined, ast: undefined };
      var rv = spec.v === undefined ? null : spec.v;
      var rf = spec.f || null;
      var rs = spec.s ? normStyle(spec.s) : null;
      var fChanged = (local.f || null) !== rf;
      if (local.v !== rv) local.v = rv;
      if (fChanged) { local.f = rf; local.cv = undefined; local.ast = undefined; stats.formulaTouched = true; }
      if (local.s !== rs) local.s = rs;
      if (isCellEmpty(local)) {
        sh.cells.delete(k);
        if (r === sh.usedMax.r || c === sh.usedMax.c) usedDirty = true;
      } else {
        sh.cells.set(k, local);
        if (r > sh.usedMax.r) sh.usedMax.r = r;
        if (c > sh.usedMax.c) sh.usedMax.c = c;
        if (!existed || fChanged) stats.dirty.push([sh.id, r, c]);
        else stats.dirty.push([sh.id, r, c]);
      }
      any = true;
    });
    var remove = [];
    sh.cells.forEach(function (_cell, k) {
      if (!Object.prototype.hasOwnProperty.call(rc, k)) remove.push(k);
    });
    if (remove.length) {
      remove.forEach(function (k) {
        var ci = k.indexOf(','); if (ci < 0) return;
        var r = +k.slice(0, ci), c = +k.slice(ci + 1);
        var cell = sh.cells.get(k);
        if (cell && cell.f) stats.formulaTouched = true;
        sh.cells.delete(k);
        if (r === sh.usedMax.r || c === sh.usedMax.c) usedDirty = true;
        stats.dirty.push([sh.id, r, c]);
      });
      any = true;
    }
    if (maxR + 2 > sh.rows.max || maxC + 2 > sh.cols.max) { growExtent(sh, maxR + 2, maxC + 2); stats.layout = true; }
    if (usedDirty) {
      var ur = 0, uc = 0;
      sh.cells.forEach(function (_cell, k) {
        var ci = k.indexOf(','); if (ci < 0) return;
        var r = +k.slice(0, ci), c = +k.slice(ci + 1);
        if (r > ur) ur = r; if (c > uc) uc = c;
      });
      sh.usedMax = { r: ur, c: uc };
    }
    return any;
  }
  function reconcileSheet(sh, spec, stats) {
    var changed = reconcileCells(sh, spec.cells, stats);
    var extR = sh.usedMax.r, extC = sh.usedMax.c;
    var remMerges = Array.isArray(spec.merges) ? spec.merges.map(function (a) { return [+a[0], +a[1], +a[2], +a[3]]; }) : [];
    remMerges.forEach(function (a) { if (a[2] > extR) extR = a[2]; if (a[3] > extC) extC = a[3]; });
    var rowEntries = axisEntriesFromSpec(spec.rows);
    rowEntries.forEach(function (e) { if (e[0] > extR) extR = e[0]; });
    var colEntries = axisEntriesFromSpec(spec.cols);
    colEntries.forEach(function (e) { if (e[0] > extC) extC = e[0]; });
    if (extR + 2 > sh.rows.max || extC + 2 > sh.cols.max) { growExtent(sh, extR + 2, extC + 2); stats.layout = true; }
    var curRows = axisEntriesFromModel(sh.rows);
    if (!(typeof Mouse !== 'undefined' && Mouse.mode === 'resizeRow') && JSON.stringify(rowEntries) !== JSON.stringify(curRows)) {
      applyAxisEntries(sh.rows, rowEntries);
      changed = true; stats.layout = true;
    }
    var curCols = axisEntriesFromModel(sh.cols);
    if (!(typeof Mouse !== 'undefined' && Mouse.mode === 'resizeCol') && JSON.stringify(colEntries) !== JSON.stringify(curCols)) {
      applyAxisEntries(sh.cols, colEntries);
      changed = true; stats.layout = true;
    }
    var curMerges = sh.merges.map(function (m) { return [m.r1, m.c1, m.r2, m.c2]; });
    if (JSON.stringify(remMerges) !== JSON.stringify(curMerges)) {
      sh.merges = remMerges.map(function (a) { return { r1: a[0], c1: a[1], r2: a[2], c2: a[3] }; });
      rebuildMergeMap(sh);
      changed = true; stats.layout = true;
    }
    if ((spec.name != null) && spec.name !== sh.name) {
      sh.name = String(spec.name);
      changed = true; stats.tabs = true; stats.recalcAll = true; stats.formulaTouched = true;
    }
    if ((spec.tabColor || null) !== (sh.tabColor || null)) { sh.tabColor = spec.tabColor || null; changed = true; stats.tabs = true; }
    if (!!spec.showGridlines !== !!sh.showGridlines) { sh.showGridlines = spec.showGridlines !== false; changed = true; stats.layout = true; }
    var fr = Math.max(0, Math.min(extR, Math.floor(+((spec.freeze && spec.freeze.r) || 0))));
    var fc = Math.max(0, Math.min(extC, Math.floor(+((spec.freeze && spec.freeze.c) || 0))));
    if (!sh.freeze || sh.freeze.r !== fr || sh.freeze.c !== fc) { sh.freeze = { r: fr, c: fc }; changed = true; stats.layout = true; }
    var remCharts = Array.isArray(spec.charts) ? spec.charts : [];
    if (JSON.stringify(sh.charts || []) !== JSON.stringify(remCharts)) { sh.charts = JSON.parse(JSON.stringify(remCharts)); changed = true; stats.charts = true; }
    var remNotes = Array.isArray(spec.notes) ? spec.notes : [];
    if (JSON.stringify(currentNotesSpec(sh)) !== JSON.stringify(remNotes)) { sh.notes = parseNotesSpec(remNotes); changed = true; }
    return changed;
  }
  function reconcileState(state) {
    if (!state || !WB) return false;
    applying = true;
    var stats = { any: false, tabs: false, layout: false, charts: false, formulaTouched: false, recalcAll: false, dirty: [] };
    try {
      if (state.title != null && state.title !== WB.title) {
        WB.title = String(state.title); stats.any = true;
        var nameInput = document.getElementById('fileModalNameInput');
        if (nameInput && document.activeElement !== nameInput) nameInput.value = WB.title || 'Untitled workbook';
      }
      if (JSON.stringify(state.names || {}) !== JSON.stringify(WB.names || {})) {
        WB.names = JSON.parse(JSON.stringify(state.names || {})); stats.any = true; stats.recalcAll = true; stats.formulaTouched = true;
      }
      var mode = state.calcMode === 'manual' ? 'manual' : 'auto';
      if (Calc.mode !== mode) { Calc.mode = mode; stats.any = true; stats.recalcAll = true; }
      var remoteOrder = Array.isArray(state.order) ? state.order.map(String) : [];
      var remoteSheets = state.sheets || {};
      var existing = {};
      WB.sheets.forEach(function (sh) { existing[sh.id] = sh; });
      var next = [];
      remoteOrder.forEach(function (sid) {
        var spec = remoteSheets[sid]; if (!spec) return;
        var sh = existing[sid];
        if (!sh) {
          try { sh = deserializeSheet(spec); } catch (e) { return; }
          next.push(sh); stats.any = true; stats.tabs = true; stats.layout = true;
          stats.recalcAll = true; stats.formulaTouched = true;
        } else {
          if (reconcileSheet(sh, spec, stats)) stats.any = true;
          next.push(sh);
        }
        delete existing[sid];
      });
      if (!next.length) next = WB.sheets.slice();
      if (next.length && (next.length !== WB.sheets.length || next.some(function (sh, i) { return WB.sheets[i] !== sh; }))) {
        WB.sheets = next; stats.any = true; stats.tabs = true; stats.layout = true;
        stats.recalcAll = true; stats.formulaTouched = true;
      }
      if (WB.sheets.length && !WB.sheets.some(function (sh) { return sh.id === WB.activeSheetId; })) {
        WB.activeSheetId = WB.sheets[0].id;
        SEL.sheetId = WB.activeSheetId;
        SEL.ranges = [normalizeSelRange(0, 0, 0, 0)]; SEL.active = { r: 0, c: 0 }; SEL.activeIdx = 0;
        Scroll.x = 0; Scroll.y = 0;
        stats.any = true; stats.tabs = true; stats.layout = true;
      }
      if (stats.any) {
        if (stats.formulaTouched) { try { rebuildAllDeps(); } catch (_) {} }
        try {
          if (stats.recalcAll) markAllDirty();
          else for (var di = 0; di < stats.dirty.length; di++) { var d = stats.dirty[di]; markDirty(d[0], d[1], d[2]); }
        } catch (_) {}
        if (stats.tabs) { try { updateSheetTabBar(); } catch (_) {} }
        if (stats.layout) { try { resizeCanvas(); } catch (_) {} }
        try { requestPaint(); } catch (_) {}
        try { renderChartsLayer(); } catch (_) {}
        try { updateStatusBar(); } catch (_) {}
        try { updateRibbonState(); } catch (_) {}
        try { updateNameBox(); } catch (_) {}
        if (!Edit.active) { try { updateFormulaBar(); } catch (_) {} }
        try { document.body.classList.remove('no-active-wb'); } catch (_) {}
        try { if (isWelcomeVisible()) showWelcomeScreen(false); } catch (_) {}
      }
    } catch (e) { console.warn('[Collab sheets] reconcile', e); }
    applying = false;
    if (stats.any && !guestSession && WB && WB._persist !== false) {
      try { origMarkDirty(); } catch (_) {}
    }
    return stats.any;
  }
  function initialSnapshot(state, meta) {
    if (!state) return;
    applying = true;
    try {
      if (meta && Object.prototype.hasOwnProperty.call(meta, 'isOwner')) guestSession = !meta.isOwner;
      endedApplied = false;
      var id = (meta && meta.docId) ? meta.docId : ((WB && WB.id) || newWorkbookId());
      var doc = dataFromState(state, id);
      var view = { zoom: VIEW.zoom, showFormulaBar: VIEW.showFormulaBar, showHeadings: VIEW.showHeadings, showFormulas: VIEW.showFormulas };
      try { deserializeWorkbook(doc); } catch (e) { console.warn('[Collab sheets] snapshot', e); }
      if (!WB) return;
      VIEW.zoom = clamp(view.zoom || 1, ZOOM_MIN, ZOOM_MAX);
      VIEW.showFormulaBar = view.showFormulaBar !== false;
      VIEW.showHeadings = view.showHeadings !== false;
      VIEW.showFormulas = !!view.showFormulas;
      if (guestSession) {
        WB._persist = false;
        if (Persistence.timer) { clearTimeout(Persistence.timer); Persistence.timer = 0; }
        Persistence.state = 'saved';
      } else {
        WB._persist = true;
        try { Persistence.setDocId(WB.id); origMarkDirty(); } catch (_) {}
      }
      try { H.undo.length = 0; H.redo.length = 0; updateUndoRedoUI(); } catch (_) {}
      try { Calc.dirty.clear(); } catch (_) {}
      try { activateEditor(); } catch (e) { console.warn('[Collab sheets] activate', e); }
      try {
        document.body.classList.remove('no-active-wb');
        showWelcomeScreen(false);
        updateSheetTabBar();
        updateStatusBar();
        updateNameBox();
        updateRibbonState();
        updateUndoRedoUI();
        requestPaint();
        resizeCanvas();
      } catch (_) {}
      try { updateSaveStatus(); updateOwnedUrl(guestSession ? true : false); } catch (_) {}
      var nameInput = document.getElementById('fileModalNameInput');
      if (nameInput && document.activeElement !== nameInput) nameInput.value = (WB && WB.title) || 'Untitled workbook';
    } finally {
      setTimeout(function () { applying = false; }, 0);
    }
  }
  function snapshot(state, meta) {
    meta = meta || {};
    if (Object.prototype.hasOwnProperty.call(meta, 'isOwner')) guestSession = !meta.isOwner;
    if (!WB || (meta.initial && !meta.reconnect)) { initialSnapshot(state, meta); return; }
    if (meta.initial && meta.reconnect) {
      reconcileState(state);
    } else {
      reconcileState(state);
    }
    if (meta.reconnect) {
      if (guestSession) {
        WB._persist = false;
        if (Persistence.timer) { clearTimeout(Persistence.timer); Persistence.timer = 0; }
        Persistence.state = 'saved';
        try { updateSaveStatus(); updateOwnedUrl(true); } catch (_) {}
      } else {
        WB._persist = true;
        try { Persistence.setDocId(WB.id); updateOwnedUrl(); } catch (_) {}
      }
    }
  }
  function applyActiveView() {
    var view = isViewer();
    var shared = !!(collab && collab.isShared());
    var info = {};
    try { info = collab && collab.getRoomInfo ? collab.getRoomInfo() : {}; } catch (_) {}
    document.body.classList.toggle('ec-view-only', view);
    document.body.classList.toggle('collab-non-owner', shared && !info.isOwner);
    var leaveBtn = document.getElementById('leaveCollabBtn');
    if (leaveBtn) leaveBtn.classList.toggle('visible', !!(shared && !info.isOwner));
    var nameInput = document.getElementById('fileModalNameInput');
    if (nameInput) nameInput.disabled = view;
    if (UI.formulaInput) UI.formulaInput.readOnly = view;
    if (view) {
      try { closePopups(); } catch (_) {}
      try { closeMsMenus(true); } catch (_) {}
      try { hideGlobalContextMenu(); } catch (_) {}
      try { hideNotePopover(); } catch (_) {}
      try { if (PAL) closeCommandPalette(); } catch (_) {}
      try { if (ChartPane.open) closeChartPane(); } catch (_) {}
      try { if (modalStack.length) closeModalStack(); } catch (_) {}
      try { if (Edit.active) cancelEdit(); } catch (_) {}
      if (UI.editor) UI.editor.style.display = 'none';
    }
    try { updateRibbonState(); } catch (_) {}
  }
  var adapter = {
    app: 'sheets', apiBase: window.EMERALD_COLLAB_BASES && window.EMERALD_COLLAB_BASES.sheets,
    buttonHost: function () {
      var host = document.querySelector('#ribbon .ribbon-tabs-right');
      if (host) return host;
      var fallback = document.getElementById('ecSheetsShareFallback');
      if (!fallback) {
        fallback = document.createElement('div');
        fallback.id = 'ecSheetsShareFallback';
        fallback.className = 'ribbon-tabs-right';
        fallback.style.display = 'none';
        (document.getElementById('ribbon') || document.body).appendChild(fallback);
      }
      return fallback;
    },
    canShare: function () { return !!(WB && WB.id && !guestSession); },
    shareUnavailableMessage: 'Open a workbook before sharing',
    toast: function (m, k) { try { toast(m, k || 'info'); } catch (_) {} },
    getTitle: function () { return (WB && WB.title) || 'Untitled workbook'; },
    getDocId: function () { return (WB && WB.id) || ''; },
    getState: function () { return stateFromWorkbook(); },
    applySnapshot: function (state, meta) { snapshot(state, meta || {}); applyActiveView(); },
    applyRemote: function (ctx) {
      if (!ctx || !ctx.state) return;
      if (!WB) { initialSnapshot(ctx.state, { initial: false }); }
      else reconcileState(ctx.state);
      if (isViewer()) applyActiveView();
    },
    setRole: function () { applyActiveView(); },
    saveFinal: async function (state) {
      endedApplied = false;
      try {
        if (state && WB) reconcileState(state);
        if (!WB) return false;
        guestSession = false;
        WB._persist = true;
        try { Persistence.setDocId(WB.id); } catch (_) {}
        var data = serializeWorkbook();
        await IO.saveDoc(WB.id, { id: WB.id, data: data, savedAt: nowTs() });
        WB.savedAt = nowTs();
        if (Persistence.timer) { clearTimeout(Persistence.timer); Persistence.timer = 0; }
        Persistence.state = 'saved';
        try { updateSaveStatus(); updateOwnedUrl(); document.body.classList.remove('ec-view-only'); } catch (_) {}
        return true;
      } catch (e) { console.warn('[Collab sheets] final save', e); return false; }
    },
    onShareOpened: async function (meta) {
      meta = meta || {};
      endedApplied = false;
      if (!meta.isOwner) {
        if (!guestSession && WB && WB._persist !== false) { try { await flushIfDirty(); } catch (_) {} }
        guestSession = true;
        if (WB) WB._persist = false;
        if (Persistence.timer) { clearTimeout(Persistence.timer); Persistence.timer = 0; }
        Persistence.state = 'saved';
        try { updateSaveStatus(); } catch (_) {}
      } else {
        guestSession = false;
        if (WB) {
          if (meta.docId && WB.id !== meta.docId) WB.id = meta.docId;
          WB._persist = true;
          try { Persistence.setDocId(WB.id); } catch (_) {}
          try { updateOwnedUrl(); } catch (_) {}
          // Save the local workspace copy only after the opening snapshot is
          // in place (or when sharing started from an already-open workbook),
          // never while the placeholder document is waiting for the room.
          if (meta.ready) { try { origMarkDirty(); } catch (_) {} }
        }
      }
      try { syncSheetsWelcomeCollabState(); } catch (_) {}
    },
    onEnded: function (meta) {
      if (endedApplied) return;
      endedApplied = true;
      meta = meta || {};
      applying = false;
      try { if (Edit.active) cancelEdit(); } catch (_) {}
      document.body.classList.remove('ec-view-only', 'collab-non-owner');
      var leaveBtn = document.getElementById('leaveCollabBtn'); if (leaveBtn) leaveBtn.classList.remove('visible');
      if (meta.wasOwner) {
        guestSession = false;
        if (WB) { WB._persist = true; try { origMarkDirty(); } catch (_) {} }
        try { document.body.classList.remove('no-active-wb'); showWelcomeScreen(false); updateSaveStatus(); updateOwnedUrl(); } catch (_) {}
        applyActiveView();
        try { syncSheetsWelcomeCollabState(); } catch (_) {}
        return;
      }
      guestSession = false;
      remotePresence = [];
      try {
        if (Persistence.timer) { clearTimeout(Persistence.timer); Persistence.timer = 0; }
        Persistence.state = 'saved';
        Persistence.docId = null;
        deserializeWorkbook(newWorkbookData('Untitled workbook'));
        WB._persist = false;
        H.undo.length = 0; H.redo.length = 0; updateUndoRedoUI();
        try { Calc.dirty.clear(); } catch (_) {}
        rebuildAllDeps();
        updateSheetTabBar(); resizeCanvas(); requestPaint(); updateStatusBar(); updateNameBox(); updateRibbonState(); updateSaveStatus();
        updateOwnedUrl(true);
        showWelcomeScreen(true);
      } catch (e) { console.warn('[Collab sheets] ended', e); }
      applyActiveView();
      try { syncSheetsWelcomeCollabState(); } catch (_) {}
    },
    syncPresence: function (list) {
      var next = [];
      if (Array.isArray(list)) {
        for (var i = 0; i < list.length; i++) {
          var u = list[i];
          var p = u && u.presence;
          if (!u || !p || !p.sheetId) continue;
          next.push({
            id: String(u.accountId || u.connId || i),
            name: String(u.name || 'Collaborator'),
            color: String(u.color || '#2563eb'),
            presence: p
          });
        }
      }
      remotePresence = next;
      requestPaint();
    },
    getPresence: function () {
      if (!WB) return null;
      return { sheetId: WB.activeSheetId, r: SEL.active.r, c: SEL.active.c, ranges: SEL.ranges.slice(0, 8) };
    },
    getCursorRect: function (p) {
      if (!p || !WB || p.sheetId !== WB.activeSheetId) return null;
      try {
        var sh = sheetById(p.sheetId); if (!sh || !R.layout) return null;
        var rc = cellScreenRect(sh, p.r || 0, p.c || 0);
        var cv = document.getElementById('grid-canvas'); if (!cv) return null;
        var cr = cv.getBoundingClientRect();
        if (rc.x < 0 || rc.y < 0 || rc.x > cr.width || rc.y > cr.height) return null;
        return { x: cr.left + rc.x + 5, y: cr.top + rc.y + 2 };
      } catch (_) { return null; }
    }
  };
  function mutationSurface(t) {
    if (!t || !t.closest) return false;
    return !!(
      t.closest('#grid-area') ||
      t.closest('#formula-input') ||
      t.closest('#cell-editor') ||
      t.closest('#fileModalNameInput') ||
      t.closest('.popup') ||
      t.closest('.modal-overlay') ||
      t.closest('#sheet-tabs')
    );
  }
  function bootAdapter() {
    if (bootedAdapter || !window.EmeraldCollab) return; bootedAdapter = true;
    collab = window.EmeraldCollab.mount(adapter);
    if (!collab) return;
    document.addEventListener('input', function (e) {
      if (isViewer()) return;
      if (!applying && collab.isShared() && e.target && e.target.closest && (e.target.closest('#formula-row') || e.target.closest('#fileModal'))) collab.refresh();
    }, true);
    document.addEventListener('keyup', function () { if (collab.isShared()) collab.notifyPresence(); }, true);
    document.addEventListener('pointerup', function () { if (collab.isShared()) collab.notifyPresence(); }, true);
    document.addEventListener('pointermove', function () { if (collab.isShared()) collab.notifyPresence(); }, { passive: true });
    document.addEventListener('selectionchange', function () { if (collab.isShared()) collab.notifyPresence(); });
    document.addEventListener('focus', function (e) {
      if (!isViewer()) return;
      if (e.target === UI.formulaInput || e.target === UI.editor) { e.stopPropagation(); try { e.target.blur(); } catch (_) {} }
    }, true);
    document.addEventListener('focusin', function (e) {
      if (!isViewer()) return;
      if (e.target === UI.formulaInput || e.target === UI.editor) {
        try { if (Edit.active) cancelEdit(); } catch (_) {}
        try { e.target.blur(); } catch (_) {}
        e.stopPropagation();
      }
    }, true);
    document.addEventListener('beforeinput', function (e) {
      if (isViewer() && mutationSurface(e.target)) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    document.addEventListener('paste', function (e) {
      if (isViewer() && mutationSurface(e.target)) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    document.addEventListener('cut', function (e) {
      if (isViewer()) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    document.addEventListener('drop', function (e) {
      if (isViewer() && e.target && e.target.closest && (e.target.closest('#grid-area') || e.target.closest('#sheet-tabs'))) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    document.addEventListener('dragstart', function (e) {
      if (isViewer() && e.target && e.target.closest && e.target.closest('#sheet-tabs, #grid-area')) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    document.addEventListener('dblclick', function (e) {
      if (isViewer() && e.target && e.target.closest && (e.target.closest('#grid-area') || e.target.closest('#sheet-tabs'))) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    document.addEventListener('contextmenu', function (e) {
      if (isViewer() && e.target && e.target.closest && (e.target.closest('#grid-area') || e.target.closest('#sheet-tabs'))) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    document.addEventListener('mousedown', function (e) {
      if (!isViewer()) return;
      if (e.target === R.canvas) {
        var p = gridPos(e);
        var hit = hitTest(p.x, p.y);
        if (e.button === 2) { e.preventDefault(); e.stopPropagation(); return; }
        if (hit.zone === 'colhdr' || hit.zone === 'rowhdr') {
          if (hitHeaderEdge(p.x, p.y)) { e.preventDefault(); e.stopPropagation(); }
          return;
        }
        if (hit.zone === 'grid') {
          if (onFillHandle(p.x, p.y)) { e.preventDefault(); e.stopPropagation(); return; }
          if (!e.shiftKey && !e.ctrlKey && !e.metaKey && nearSelectionBorder(p.x, p.y)) { e.preventDefault(); e.stopPropagation(); }
        }
      }
    }, true);
    document.addEventListener('keydown', function (e) {
      if (!isViewer()) return;
      var t = e.target;
      if (t && t.closest && (t.closest('#ec-share-btn') || t.closest('.ec-modal'))) return;
      if (t && t.id === 'name-box') return;
      var k = e.key || '';
      if (e.ctrlKey || e.metaKey) {
        if (/^(z|y|x|v|d|b|i|u|r|m|k|h)$/i.test(k)) { e.preventDefault(); e.stopPropagation(); }
        return;
      }
      if (e.altKey) { e.preventDefault(); e.stopPropagation(); return; }
      if (k === 'Delete' || k === 'Backspace' || k === 'F2' || k === 'Enter') { e.preventDefault(); e.stopPropagation(); return; }
      if (k.length === 1) {
        var typing = !!(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable));
        if (!typing || t.id !== 'name-box') { e.preventDefault(); e.stopPropagation(); }
      }
    }, true);
    document.addEventListener('click', function (e) {
      if (!collab.isShared()) return;
      var t = e.target; if (!t || !t.closest) return;
      if (t.closest('#ec-share-btn') || t.closest('.ec-modal')) return;
      if (t.closest('#fileImportBtn')) {
        e.preventDefault(); e.stopPropagation();
        try { toast('Stop sharing before changing this workbook', 'info'); } catch (_) {}
        return;
      }
      if (!isViewer()) return;
      if (t.closest('#fileDeleteBtn')) { e.preventDefault(); e.stopPropagation(); return; }
      if (t.closest('#ribbon .ribbon-tab, #ribbon .ribbon-tab-action, .navbar .nav-links, #saveIndicator, #fileModalCloseXBtn, .file-overlay-action-btn')) return;
      if (t.closest('#ribbon-body .ribbon-panel:not([data-panel="view"]) .ribbon-btn, #ribbon-body .ribbon-panel:not([data-panel="view"]) .ms-dropdown-btn, #ribbon-body .ribbon-panel:not([data-panel="view"]) input, #ribbon-body .ribbon-panel:not([data-panel="view"]) select, #ribbon-body .ribbon-panel:not([data-panel="view"]) .style-chip, .ms-dropdown-menu, .popup .popup-colors, .popup .popup-foot, .popup .sw, .rightclick-menu, .sheet-context-menu, #add-sheet, #fx-cancel, #fx-confirm, #fx-insert, #fileModalNameInput, .modal-overlay button, .modal-overlay input, .modal-overlay select, .modal-overlay textarea')) {
        e.preventDefault(); e.stopPropagation();
      }
    }, true);
    window.addEventListener('resize', function () { if (collab.isShared()) collab.notifyPresence(); });
    document.addEventListener('scroll', function () { if (collab.isShared()) collab.notifyPresence(); }, true);
    window.__ecSheetsCollab = collab;
    window.addEventListener('storage', function (e) {
      var key = e && e.key;
      if (!key || (key.indexOf('emerald.collab.live.sheets.') !== 0 &&
                   key.indexOf('emerald.collab.share.sheets.') !== 0 &&
                   key.indexOf('emerald.collab.member.sheets.') !== 0)) return;
      try { syncSheetsWelcomeCollabState(); } catch (_) {}
    });
    window.addEventListener('emerald-auth-changed', function () { try { syncSheetsWelcomeCollabState(); } catch (_) {} });
    setInterval(function () { try { syncSheetsWelcomeCollabState(); } catch (_) {} }, 5000);
    try { syncSheetsWelcomeCollabState(); } catch (_) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootAdapter); else bootAdapter();
})();
})();
