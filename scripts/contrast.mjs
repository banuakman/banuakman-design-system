// WCAG AA contrast check for the token pairs in tokens/contrast-pairs.json. Run with `npm run check:contrast`;
// exits 1 if any pair fails. Colors come from what tokens/tokens.json generates (the same values as public/tokens.css).
// AA: text 4.5:1; large text and interface marks 3:1. A pair below its threshold passes only when it is marked
// `covered` (another cue carries the information) or `accepted` (a reasoned exception); both need a reason.
import { readFile } from 'node:fs/promises';
import { generate } from './tokens.mjs';

const NEED = { text: 4.5, large: 3, ui: 3 };
const { css, errors, themes } = await generate();
if (errors.length) { console.error('contrast: the tokens do not generate; run npm run validate'); process.exit(1); }
// Root values only: the dark theme's overrides come from generate().themes, for pairs marked "theme": "dark".
const rootCss = css.slice(0, css.indexOf('\n}') + 2);
const base = Object.fromEntries([...rootCss.matchAll(/^\s*(--ba-[\w-]+):\s*([^;]+);/gm)].map((m) => [m[1], m[2].trim()]));
let values = base;
const { pairs } = JSON.parse(await readFile(new URL('../tokens/contrast-pairs.json', import.meta.url), 'utf8'));

function parse(name) {
  const v = values[name];
  if (!v) throw new Error(`${name} is not a token`);
  let m = v.match(/^#([0-9a-f]{6})$/i);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).concat(1);
  m = v.match(/^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)$/);
  if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
  throw new Error(`${name}: cannot read color "${v}"`);
}
// Resolve a color expression to an opaque sRGB color [r, g, b].
function solid(expr) {
  if (typeof expr === 'string') {
    const c = parse(expr);
    if (c[3] !== 1) throw new Error(`${expr} is translucent; give it a base with { over: [...] }`);
    return c.slice(0, 3);
  }
  if (expr.over) {
    const layers = expr.over.map((x, i) => (i === expr.over.length - 1 ? [...solid(x), 1] : typeof x === 'string' ? parse(x) : [...solid(x), 1]));
    return layers.slice(0, -1).reduceRight((base, top) => base.map((b, i) => top[i] * top[3] + b * (1 - top[3])), layers.at(-1).slice(0, 3));
  }
  if (expr.mix) {
    const [c, pct, base] = expr.mix; const a = solid(c), b = solid(base), p = pct / 100;
    return a.map((x, i) => x * p + b[i] * (1 - p));
  }
  throw new Error(`cannot read ${JSON.stringify(expr)}`);
}
const lum = (rgb) => { const [r, g, b] = rgb.map((v) => { v = Math.round(v) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const label = (e) => (typeof e === 'string' ? e.replace('--ba-color-', '') : e.over ? e.over.map(label).join(' over ') : `${label(e.mix[0])} ${e.mix[1]}% in ${label(e.mix[2])}`);

const rows = pairs.map((p) => {
  values = p.theme ? { ...base, ...(themes[p.theme] || {}) } : base;
  // a translucent foreground token is drawn over its own background
  const fg = typeof p.fg === 'string' && parse(p.fg)[3] !== 1 ? { over: [p.fg, p.bg] } : p.fg;
  const r = ratio(solid(fg), solid(p.bg));
  const meets = r >= NEED[p.kind];
  const status = meets ? 'pass' : p.covered ? 'covered' : p.accepted ? 'accepted' : 'FAIL';
  if (meets && (p.covered || p.accepted)) console.log(`note: "${p.where}" passes on its own; its covered/accepted note can go`);
  return { ...p, r, need: NEED[p.kind], ok: status !== 'FAIL', status };
});
const w = (s, n) => String(s).padEnd(n);
const W1 = Math.max(...rows.map((r) => label(r.fg).length)) + 2, W2 = Math.max(...rows.map((r) => label(r.bg).length)) + 2;
let group = null;
console.log(`${w('Foreground', W1)}${w('Background', W2)}${w('Ratio', 8)}${w('Needs', 12)}Result    Where`);
for (const r of rows) {
  if (r.group !== group) { console.log(`\n${r.group}`); group = r.group; }
  console.log(`${w(label(r.fg), W1)}${w(label(r.bg), W2)}${w(r.r.toFixed(2), 8)}${w(`${r.need}:1 ${r.kind}`, 12)}${w(r.status, 10)}${r.where}${r.covered ? `  [covered: ${r.covered}]` : r.accepted ? `  [accepted: ${r.accepted}]` : ''}`);
}
const failed = rows.filter((r) => !r.ok);
const n = (st) => rows.filter((r) => r.status === st).length;
console.log(`\ncontrast: ${rows.length} pairs, ${n('pass')} pass, ${n('covered')} covered by another cue, ${n('accepted')} accepted exceptions, ${failed.length} fail`);
process.exit(failed.length ? 1 : 0);
