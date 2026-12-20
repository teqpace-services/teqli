// Teqons renderer: turns one drawing into an SVG string in any style.
// A drawing is { b: body path, i: inner details, o: outer (accent) parts } plus optional hints:
//   l  centre line used by Line/Mono        lo / li  outer / inner parts used by Line/Mono
//   c  black mask markup that makes gaps    lc       the same for Line/Mono        m  use the gaps in Line/Mono too
//   k  outer parts sit behind the body      t        a thin sign                   g  no gap around the accent (Aurora)
//   w  the body is a thick stroke of this width      a  accent stroke width        f  Frost disc [x, y, r]
//   x  colours for Sticker and Duo outline: body, accent, details, tint and badge, one letter each (icons/colours.mjs)
//   y  where the corner badge or slash starts in o (when something comes before it)
// packages/flutter/lib/teqons.dart is a port of this file: change both together.

export const DEFAULTS = Object.freeze({
  size: 24,
  primary: '#011B33',   // Teqpace navy
  secondary: '#BC2229', // Teqpace red
  style: 'line',        // line | mono | solid | duo | duo-outline | sticker | sticker-duo | aurora | frost | gel  (old names still work, see VALUES)
  tile: false,          // put the icon on a rounded tile
  weight: 'regular',    // thin | regular | bold, or a number (2 = regular)
  corners: 'round',     // round | sharp
  title: undefined,
  id: undefined,        // prefix for the ids inside the SVG; unique automatically, set it for server rendering
});

export const STYLES = ['line', 'mono', 'solid', 'duo', 'duo-outline', 'sticker', 'sticker-duo', 'aurora', 'frost', 'gel'];
export const STYLE_SHORT = { line: 'l', mono: 'm', solid: 's', duo: 'd', 'duo-outline': 'do', sticker: 'st', 'sticker-duo': 'sd', aurora: 'a', frost: 'f', gel: 'g' };
export const WEIGHTS = { thin: 1.5, regular: 2, bold: 2.5 };
const W = 1.75; // stroke width of the drawings at regular weight

// Every option has a long and a short name: { variant | style | v, tile | t, size | sz, primary | p, secondary | s,
// weight | w, corners | c, title | l }. Short values work too: v 'l' 'm' 's' 'd' 'do' 'st' 'sd' 'a' 'f' 'g', w 't' 'r' 'b', c 'r' 's'.
const SHORT = { v: 'style', variant: 'style', t: 'tile', sz: 'size', p: 'primary', s: 'secondary', w: 'weight', c: 'corners', l: 'title', label: 'title' };
const VALUES = {
  // 'soft3d', '3d', 'duotone' and 'puffy' are names from earlier versions.
  style: { ...Object.fromEntries(Object.entries(STYLE_SHORT).map(([k, v]) => [v, k])), '3d': 'gel', soft3d: 'gel', duotone: 'line', puffy: 'line' },
  weight: { t: 'thin', r: 'regular', b: 'bold' },
  corners: { r: 'round', s: 'sharp' },
};
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export function normalise(options = {}) {
  const o = {};
  // Short names first, so a long name given alongside its short one wins.
  const entries = Object.entries(options).sort(([a], [b]) => (own(SHORT, a) ? 0 : 1) - (own(SHORT, b) ? 0 : 1));
  for (const [k, v] of entries) {
    if (v === undefined || v === null) continue;
    const key = own(SHORT, k) ? SHORT[k] : k;
    o[key] = VALUES[key] && own(VALUES[key], v) ? VALUES[key][v] : v;
  }
  return o;
}

// ---- colour ----
function hexToRgb(hex) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return null;
  const n = parseInt(m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (rgb) => '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export function mix(colour, other, t) {
  const a = hexToRgb(colour), b = hexToRgb(other);
  if (!a || !b) return `color-mix(in srgb, ${colour}, ${other} ${Math.round(t * 100)}%)`; // 'teal', 'var(--x)', 'currentColor'…
  return toHex(a.map((v, i) => v + (b[i] - v) * t));
}
function toHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const x = Math.max(r, g, b), n = Math.min(r, g, b), d = x - n, l = (x + n) / 2;
  if (!d) return [0, 0, l];
  const h = x === r ? ((g - b) / d + 6) % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}
function fromHsl([h, s, l]) {
  const f = (n) => { const k = (n + (((h % 360) + 360) % 360) / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return toHex([f(0), f(8), f(4)]);
}
const clamp = (v) => Math.max(0, Math.min(1, v));
// The styles are tuned in Teqpace navy and red. tone() moves a tuned shade to any other colour:
// same step in hue, saturation and lightness, so the default colours give back exactly the tuned shade.
function tone(colour, base, shade) {
  const c = hexToRgb(colour), b = toHsl(hexToRgb(base)), s = toHsl(hexToRgb(shade));
  if (!c) return s[2] >= b[2] ? mix(colour, '#ffffff', (s[2] - b[2]) / (1 - b[2])) : mix(colour, '#000000', 1 - s[2] / b[2]);
  const h = toHsl(c);
  return fromHsl([h[0] + s[0] - b[0], clamp(h[1] * (s[1] / b[1])), clamp(s[2] + (h[2] - b[2]) * 0.4)]);
}

// Sticker colours. 'n' is the outline colour (primary).
const PAL = { r: '#E23A41', o: '#FF8A1F', y: '#FFB81C', g: '#34A866', t: '#1E9FC2', b: '#3B7BEA', v: '#7B61E0', p: '#F0588F', w: '#C07A3E', c: '#FFF0C7', k: '#BFE0F5', s: '#B4C3D3', h: '#ffffff', d: '#4A5F78' };
// Soft shapes behind Duo outline.
const TINTS = { p: '#FCE1EA', o: '#FFE8D1', y: '#FFF3C4', g: '#DDF3E6', k: '#DCEEF6', v: '#EDE6F7' };
const BLOB = 'M12 -.9C18.500 -1.300 24.300 3.900 24.900 11.500C25.300 18.800 19.500 24.500 12 24.900C4.800 25.200 -.6 19.500 -.9 12.300C-1.100 4.800 4.800 -.6 12 -.9Z';

// ---- SVG pieces ----
const ALL = 'x="-1" y="-1" width="26" height="26"';
const DIAGONAL = 'x1="4" y1="2" x2="20" y2="22"';
const n = (v) => +v.toFixed(3);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const grad = (id, stops, v = DIAGONAL) =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" ${v}>${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('')}</linearGradient>`;
const mask = (id, inner) => `<mask id="${id}" maskUnits="userSpaceOnUse" ${ALL}>${inner}</mask>`;
const blur = (id, s) => `<filter id="${id}" filterUnits="userSpaceOnUse" ${ALL}><feGaussianBlur stdDeviation="${s}"/></filter>`;
const drop = (id, dy, s, c, a) => `<filter id="${id}" filterUnits="userSpaceOnUse" ${ALL}><feDropShadow dx="0" dy="${dy}" stdDeviation="${s}" flood-color="${c}" flood-opacity="${a}"/></filter>`;
const paint = (fill, m) => `<rect ${ALL} fill="${fill}" mask="url(#${m})"/>`;

let uid = 0;

export function renderTeqon(d, options = {}) {
  const o = { ...DEFAULTS, ...normalise(options) };
  let { style, tile } = o;
  if (style === 'badge') { style = 'line'; tile = true; }
  if (!STYLES.includes(style)) style = DEFAULTS.style;
  tile = tile === true || tile === '' || tile === 'true';

  const given = typeof o.weight === 'number' ? o.weight : WEIGHTS[o.weight] ?? Number(o.weight);
  const k = (given > 0 ? given : 2) / 2;
  const ends = o.corners === 'sharp' ? 'stroke-linecap="square" stroke-linejoin="miter"' : 'stroke-linecap="round" stroke-linejoin="round"';
  const P = esc(o.primary), S = esc(o.secondary), id = o.id ? esc(o.id) : `tq${++uid}`;
  const p = (shade) => tone(P, DEFAULTS.primary, shade), s = (shade) => tone(S, DEFAULTS.secondary, shade);

  const scaled = (m) => (k === 1 ? m : m.replace(/stroke-width="([\d.]+)"/g, (_, v) => `stroke-width="${n(v * k)}"`));
  // strokes, with the parts marked data-solid also filled
  const ln = (m, c, w = W) => (m ? `<g fill="none" stroke="${c}" stroke-width="${n(w * k)}" ${ends}>${scaled(m).replace(/data-solid="\d"/g, `fill="${c}"`)}</g>` : '');
  const aw = d.a || (d.t ? d.w || 2.1 : W);
  const shape = (c, w) => (d.w
    ? `<path d="${d.l}" fill="none" stroke="${c}" stroke-width="${n(d.w * k + w - W)}" ${ends}/>`
    : `<path d="${d.b}" fill="${c}" stroke="${c}" stroke-width="${w}" stroke-linejoin="${o.corners === 'sharp' ? 'miter' : 'round'}"/>`);
  const cut = d.c || '';
  const body = (extra = '') => mask(id, shape('#fff', W) + cut + extra);
  const outer = (c) => ln(d.o, c, aw);
  const inner = (c = '#fff') => (d.m && d.i ? `<g mask="url(#${id})">${ln(d.i, c)}</g>` : ln(d.i, c));
  const stack = (under, over, top) => (d.k ? over + under + top : under + top + over);

  let defs = '', art = '';
  if (style === 'line' || style === 'mono') {
    const accent = style === 'mono' ? P : S, cuts = d.m && cut;
    const main = `<path d="${d.l || d.b}" fill="none" stroke="${P}" stroke-width="${n(W * k)}" ${ends}${cuts ? ` mask="url(#${id})"` : ''}/>`;
    const acc = ln((d.lo ?? d.o).replaceAll('data-solid="1"', ''), accent), det = ln(d.li ?? d.i, accent);
    if (cuts) defs = mask(id, `<rect ${ALL} fill="#fff"/>${d.lc || cut}`);
    art = d.k ? acc + main + det : main + (cuts && det ? `<g mask="url(#${id})">${det}</g>` : det) + acc;
  } else if (style === 'solid') {
    defs = body(); art = stack(paint(P, id), outer(S), inner());
  } else if (style === 'duo') {
    defs = body(); art = stack(paint(p('#C9D3E0'), id), outer(S), inner(S));
  } else if (style === 'duo-outline' || style === 'sticker' || style === 'sticker-duo') {
    const [xb, xa, xi, xt, xm] = d.x || 'tohk', pick = (c) => PAL[c] || P, full = style === 'sticker';
    // grow (or shrink) every stroke in a piece of markup by g, whatever the weight
    const part = (m, c, g) => ln(m.replace(/ ?opacity="[^"]*"/g, '').replace(/stroke-width="([\d.]+)"/g, (_, v) => `stroke-width="${n(+v + g / k)}"`), c, aw + g / k);
    const round = (c, g) => (d.w
      ? `<path d="${d.l}" fill="none" stroke="${c}" stroke-width="${n(d.w * k + g)}" ${ends}/>`
      : `<path d="${d.b}" fill="${c}" stroke="${c}" stroke-width="${n(W + g)}" ${ends}/>`);
    if (style === 'duo-outline') {
      // Thin lines on a soft shape. Filled accents get an outline, accent lines stay plain.
      const tint = TINTS[xt], cuts = d.m && cut, solids = d.o.replace(/<(path|circle)(?![^>]*data-solid)[^>]*\/>/g, '');
      if (cuts) defs = mask(id, `<rect ${ALL} fill="#fff"/>${d.lc || cut}`);
      const main = `<g${cuts ? ` mask="url(#${id})"` : ''}>${d.b && !d.w ? `<path d="${d.b}" fill="${tint}"/>` : ''}<path d="${d.l || d.b}" fill="none" stroke="${P}" stroke-width="${n(1.55 * k)}" ${ends}/></g>`;
      const acc = (/data-solid/.test(solids) ? part(solids, P, 0) : '') + part(d.o, S, -0.3).replaceAll(` fill="${S}"`, ` fill="${S}" stroke="none"`);
      const det = ln(d.li ?? d.i, P, 1.5);
      art = `${tile ? '' : `<path d="${BLOB}" fill="${tint}"/>`}<g transform="translate(12 12) scale(${tile ? 1 : 0.8}) translate(-12 -12)">${stack(main, acc, cuts && det ? `<g mask="url(#${id})">${det}</g>` : det)}</g>`;
    } else {
      // Every part is a wide stroke in the outline colour with its own colour on top.
      const line = 1.5 * k, rim = line + 2.5, sil = (c) => round(c, rim) + part(d.o, c, rim);
      const piece = (m, c) => part(m, P, line) + part(m, c, -0.1), cutAt = xm && d.y ? d.y : 0;
      const acc = full ? (cutAt ? piece(d.o.slice(0, cutAt), pick(xa)) : '') + piece(d.o.slice(cutAt), pick(xm || xa)) : piece(d.o, s('#E23A41'));
      defs = mask(id, round('#fff', -0.1) + `<g transform="translate(-1.1 -1.3)">${round('#000', -0.1)}</g>`);
      const main = round(P, line) + round(full ? pick(xb) : p('#DCE6F1'), -0.1) + `<g opacity=".16">${paint(P, id)}</g>`;
      // A cut with no accent in it (a crack, a hole) is drawn dark.
      const crack = cut && !d.o ? `<g mask="url(#${id}c)">${cut.replaceAll('#000', P)}</g>` : '';
      if (crack) defs += mask(`${id}c`, round('#fff', 0));
      const det = ln(d.i, full ? pick(xi) : P) + crack;
      art = `<g transform="translate(12 12) scale(${tile ? 0.98 : 0.81}) rotate(-5) translate(-12 -12)"><g transform="translate(.7 1.1)"><g opacity=".18">${sil(P)}</g></g>${sil('#fff')}${stack(main, acc, det)}</g>`;
    }
  } else if (style === 'aurora') {
    const u = tile ? '#fff' : `url(#${id}g)`;
    defs = body(d.t && !d.g ? ln(d.o, '#000', aw + (d.w ? 1.5 : 0.8)) : '');
    if (!tile) defs += grad(`${id}g`, [[0, s('#FF4D5E')], [0.5, s('#8B5CF6')], [1, s('#22B8FF')]]);
    art = stack(paint(u, id), outer(u), inner(tile ? s('#8B5CF6') : '#fff'));
  } else if (style === 'frost') {
    const deep = p('#2E5C92'), warm = grad(`${id}b`, [[0, s('#FF6B74')], [1, S]]);
    if (d.t) {
      defs = body() + mask(`${id}r`, `<rect ${ALL} fill="#fff"/>${shape('#000', W - 0.55)}`) + warm +
        grad(`${id}g`, [[0, p('#A9C8EA'), 0.8], [1, deep, 0.88]]) + grad(`${id}h`, [[0, '#fff', 0.85], [1, '#fff', 0.1]]);
      art = `<g mask="url(#${id})"><rect ${ALL} fill="url(#${id}g)"/>${paint(`url(#${id}h)`, `${id}r`)}</g><g opacity=".88">${outer(`url(#${id}b)`)}</g>`;
    } else {
      const [x, y, r] = d.f || [17.2, 7, 5.9], disc = `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id}b)"/>`, acc = outer(deep);
      defs = body() + mask(`${id}e`, shape('#fff', W) + cut + shape('#000', W - 1.1)) + warm +
        grad(`${id}g`, [[0, p('#8FB4DC'), 0.62], [1, deep, 0.78]]) + grad(`${id}w`, [[0, '#fff', 0.9], [1, '#fff', 0.15]]) + blur(`${id}s`, 1.5);
      art = `${disc}${d.k ? acc : ''}<g mask="url(#${id})"><rect ${ALL} fill="${p('#EAF1F9')}"/><g filter="url(#${id}s)">${disc}</g><rect ${ALL} fill="url(#${id}g)"/></g>` +
        `${paint(`url(#${id}w)`, `${id}e`)}${inner()}${d.k ? '' : acc}`;
    }
  } else if (d.t) { // gel, thin sign
    const q = d.w ? 1.25 : 1, shine = n(0.7 * q * k);
    defs = body() + grad(`${id}g`, [[0, s('#FF6570')], [0.5, s('#E5303B')], [1, s('#B3141F')]]) +
      grad(`${id}n`, tile ? [[0, p('#E3EEFA')], [1, p('#8FB4DC')]] : [[0, p('#3F74AE')], [1, p('#0B2C50')]]) + drop(`${id}s`, 0.7, 0.6, p('#0B1526'), 0.35) + blur(`${id}b`, 0.28);
    art = `<g filter="url(#${id}s)">${paint(`url(#${id}g)`, id)}</g>` +
      `<g mask="url(#${id})"><g filter="url(#${id}b)"><path d="${d.l}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="${shine}" ${ends} transform="translate(${n(-0.45 * q)} ${n(-0.45 * q)})"/></g></g>` +
      `<g filter="url(#${id}s)">${ln(d.o, `url(#${id}n)`, d.w ? aw : 2.3)}</g>` +
      `<g opacity=".5" transform="translate(${d.w ? -0.4 : 0} -.5)" filter="url(#${id}b)">${ln(d.o, '#fff', 0.5 * q)}</g>`;
  } else { // gel
    const edge = (c, w, at) => `<path d="${d.b}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" transform="translate(${at})" filter="url(#${id}b)"/>`;
    const acc = outer(`url(#${id}n)`), dark = s('#7A0B14');
    defs = body() + grad(`${id}g`, [[0, s('#FF9297')], [0.45, s('#E5303B')], [1, s('#A3121D')]]) +
      grad(`${id}n`, tile ? [[0, p('#E3EEFA')], [1, p('#8FB4DC')]] : [[0, p('#5E8FC4')], [1, p('#0B2C50')]]) +
      grad(`${id}h`, [[0, '#fff', 0.8], [1, '#fff', 0]], 'x1="12" y1="3" x2="12" y2="14"') +
      blur(`${id}b`, 0.65) + drop(`${id}s`, 1.2, 1, s('#A3121D'), 0.38) + drop(`${id}d`, 0.5, 0.35, dark, 0.55) +
      (cut ? mask(`${id}k`, `<rect ${ALL} fill="#fff"/>${cut}`) : '');
    art = `${d.k ? acc : ''}<g${cut ? ` mask="url(#${id}k)"` : ''}><g filter="url(#${id}s)">${paint(`url(#${id}g)`, id)}</g></g>` +
      `<g mask="url(#${id})">${edge(`${dark}" stroke-opacity=".533`, 2.6, '-.3 -.8')}${edge(`url(#${id}h)`, 2.4, '.3 .7')}</g>` +
      `${d.i ? `<g filter="url(#${id}d)">${inner()}</g>` : ''}${d.k ? '' : acc}`;
  }

  const a11y = o.title ? 'role="img"' : 'aria-hidden="true"';
  const svg = (box, dd, inside) => `<svg xmlns="http://www.w3.org/2000/svg" width="${esc(o.size)}" height="${esc(o.size)}" viewBox="${box}" ${a11y}>` +
    `${o.title ? `<title>${esc(o.title)}</title>` : ''}${dd ? `<defs>${dd}</defs>` : ''}${inside}</svg>`;
  if (!tile) return svg('-1 -1 26 26', defs, art);

  // Tile: a 32-unit canvas with the icon in the middle.
  const rx = o.corners === 'sharp' ? 7 : 10, back = `<rect width="32" height="32" rx="${rx}" fill="`, t = `url(#${id}t)`;
  const corner = 'x1="2" y1="0" x2="30" y2="32"';
  const sheen = `<rect x=".75" y=".75" width="30.5" height="14" rx="${rx - 1}" fill="#fff" fill-opacity=".1"/>`;
  let ground;
  if (style === 'aurora') {
    defs += grad(`${id}t`, [[0, s('#FF4D5E')], [0.5, s('#8B5CF6')], [1, s('#22B8FF')]], corner); ground = `${back}${t}"/>${sheen}`;
  } else if (style === 'gel') {
    defs += grad(`${id}t`, [[0, mix(P, '#ffffff', 0.18)], [1, mix(P, '#000000', 0.25)]], corner); ground = `${back}${t}"/>${sheen}`;
  } else if (style === 'duo-outline' || style === 'sticker') ground = `${back}${TINTS[(d.x || 'tohk')[3]]}"/>`;
  else ground = `${back}${mix(S, '#ffffff', 0.86)}"/>`;
  return svg('0 0 32 32', defs, `${ground}<g transform="translate(5 5) scale(.9167)">${art}</g>`);
}
