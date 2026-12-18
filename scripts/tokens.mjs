// Generates public/tokens.css from tokens/tokens.json. Run with `npm run tokens` (the dev and build scripts run it first).
// Only semantic tokens become CSS variables (--ba-{path joined by -}); the `primitive` group is resolved but never emitted.
// Fails if a semantic token is missing its "Use for:" / "Don't use for:" description, or points anywhere but a primitive.
// The exception is a text style (text.*): its parts point at purpose tokens (font.family, size, weight, line-height,
// letter-spacing), and it is emitted as a font shorthand of their variables.
// scripts/validate.mjs imports generate() to check that the committed tokens.css is up to date.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const SRC = new URL('../tokens/tokens.json', import.meta.url);
const OUT = new URL('../public/tokens.css', import.meta.url);
const RESPONSIVE = 'com.banuakman.responsive';
const FLUID = 'com.banuakman.fluid'; // { min, preferred }: emitted as clamp(min, preferred, $value)
const TRANSFORM = 'com.banuakman.text-transform'; // on a text style: "uppercase", emitted as --ba-text-{name}-transform
const SUPPORTS = 'com.banuakman.supports'; // { condition: fallback }: emitted as @supports overrides (space-paragraph's lh fallback)
const THEME = 'com.banuakman.theme'; // { dark: primitive }: the token's value in the dark theme, emitted under :root[data-theme="dark"]

// A color $value as CSS: hex when opaque, rgba() with the exact alpha otherwise. Also used by the design-system page
// (src/tokens-data.mjs), so the page shows each value as tokens.css writes it.
const hex2 = (n) => Math.round(n * 255);
export function color(v) {
  if (typeof v === 'string') return v.toUpperCase();
  const [r, g, b] = v.hex ? [1, 3, 5].map((i) => parseInt(v.hex.slice(i, i + 2), 16)) : v.components.map(hex2);
  const a = v.alpha ?? 1;
  if (a === 1) return '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `rgba(${r}, ${g}, ${b}, ${String(a).replace(/^0\./, '.')})`;
}

// Builds the CSS text without writing it. Returns { css, errors, count }.
export async function generate() {
  const tokens = JSON.parse(await readFile(SRC, 'utf8'));
  const errors = [];

  const isToken = (n) => n && typeof n === 'object' && '$value' in n;
  const lookup = (path) => path.split('.').reduce((n, k) => n?.[k], tokens);
  const ref = (v) => typeof v === 'string' && /^\{[^}]+\}$/.test(v) ? v.slice(1, -1) : null;

  // Walk the tree, carrying $type down from groups.
  function walk(node, path, type, visit) {
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith('$') || !v || typeof v !== 'object') continue;
      const t = v.$type || type;
      if (isToken(v)) visit([...path, k], v, t);
      else walk(v, [...path, k], t, visit);
    }
  }

  const family = (list) => list.map((f) => (/\s/.test(f) ? `'${f}'` : f)).join(', ');
  const dimension = (v) => typeof v === 'string' ? v : `${v.value}${v.unit}`;
  const duration = (v) => typeof v === 'string' ? v : `${v.value}${v.unit}`;
  const cubicBezier = (v) => Array.isArray(v) ? `cubic-bezier(${v.join(', ')})` : v;
  const format = { color, fontFamily: family, dimension, number: String, fontWeight: String, duration, cubicBezier };

  // A semantic token's value must be a reference to a primitive token.
  function resolve(value, name) {
    const p = ref(value);
    if (!p) { errors.push(`${name}: semantic tokens must point at a primitive, got a raw value`); return null; }
    if (!p.startsWith('primitive.')) { errors.push(`${name}: points at ${p}, which is not a primitive`); return null; }
    const target = lookup(p);
    if (!isToken(target)) { errors.push(`${name}: ${p} does not exist`); return null; }
    return target.$value;
  }

  // A text style (text.*, $type typography) is the one place a token points at purpose tokens: each part must name a
  // font.* token of its kind. It is emitted as a font shorthand value made of those tokens' variables, plus
  // -letter-spacing and -transform companions where the style has them.
  function textStyle(tok, name) {
    const v = tok.$value;
    if (!v || typeof v !== 'object') { errors.push(`${name}: a text style's $value must be a typography object`); return null; }
    const part = (key, group, required = true) => {
      if (v[key] == null) { if (required) errors.push(`${name}: ${key} is missing`); return null; }
      const p = ref(v[key]);
      if (!p || !p.startsWith(`font.${group}.`)) { errors.push(`${name}: ${key} must point at a font.${group}.* token, got ${v[key]}`); return null; }
      if (!isToken(lookup(p))) { errors.push(`${name}: ${p} does not exist`); return null; }
      return `var(--ba-${p.split('.').join('-')})`;
    };
    const [family, size, weight, lh] = [part('fontFamily', 'family'), part('fontSize', 'size'), part('fontWeight', 'weight'), part('lineHeight', 'line-height')];
    const ls = part('letterSpacing', 'letter-spacing', false);
    const extra = Object.keys(v).filter((k) => !['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing'].includes(k));
    if (extra.length) errors.push(`${name}: unexpected ${extra.join(', ')}`);
    const transform = tok.$extensions?.[TRANSFORM];
    if (transform != null && transform !== 'uppercase') errors.push(`${name}: ${TRANSFORM} must be "uppercase"`);
    if (![family, size, weight, lh].every(Boolean)) return null;
    return [`  ${name}: ${weight} ${size}/${lh} ${family};`, ls && `  ${name}-letter-spacing: ${ls};`, transform && `  ${name}-transform: ${transform};`].filter(Boolean);
  }

  const root = [];
  const media = {};
  const supports = {};
  const themes = {};
  let group = null;
  walk(Object.fromEntries(Object.entries(tokens).filter(([k]) => k !== 'primitive')), [], undefined, (path, tok, type) => {
    const name = `--ba-${path.join('-')}`;
    const d = tok.$description || '';
    if (!/Use for:/.test(d) || !/Don't use for:/.test(d)) errors.push(`${name}: $description needs a "Use for:" and a "Don't use for:" sentence`);
    const head = path.length > 2 ? path.slice(0, 2).join('-') : path[0];
    if (type === 'typography') {
      const lines = textStyle(tok, name);
      if (!lines) return;
      if (path[0] !== group) { root.push(`\n  /* ${path[0]} */`); group = path[0]; }
      root.push(...lines);
      return;
    }
    const fmt = format[type];
    if (!fmt) { errors.push(`${name}: unknown $type ${type}`); return; }
    const value = resolve(tok.$value, name);
    if (value == null) return;
    if (head !== group) { root.push(`\n  /* ${head} */`); group = head; }
    const fluid = tok.$extensions?.[FLUID];
    if (fluid) {
      const min = resolve(fluid.min, `${name} fluid min`);
      if (min != null) root.push(`  ${name}: clamp(${fmt(min)}, ${fluid.preferred}, ${fmt(value)});`);
    } else root.push(`  ${name}: ${fmt(value)};`);
    for (const [query, v] of Object.entries(tok.$extensions?.[RESPONSIVE] || {})) {
      const r = resolve(v, `${name} @ ${query}`);
      if (r != null) (media[query] ||= []).push(`    ${name}: ${fmt(r)};`);
    }
    for (const [theme, v] of Object.entries(tok.$extensions?.[THEME] || {})) {
      if (theme !== 'dark') { errors.push(`${name}: ${THEME} only knows "dark", got "${theme}"`); continue; }
      const r = resolve(v, `${name} @ ${theme} theme`);
      if (r != null) (themes[theme] ||= []).push(`  ${name}: ${fmt(r)};`);
    }
    for (const [cond, v] of Object.entries(tok.$extensions?.[SUPPORTS] || {})) {
      const r = resolve(v, `${name} @supports ${cond}`);
      if (r != null) (supports[cond] ||= []).push(`    ${name}: ${fmt(r)};`);
    }
  });

  const css = `/* GENERATED FILE. Do not edit by hand.
   Source: tokens/tokens.json. Regenerate with \`npm run tokens\` (scripts/tokens.mjs). */
:root {${root.join('\n')}
}
${Object.entries(media).map(([q, lines]) => `@media ${q} {\n  :root {\n${lines.join('\n')}\n  }\n}`).join('\n')}
${Object.entries(supports).map(([q, lines]) => `@supports ${q} {\n  :root {\n${lines.join('\n')}\n  }\n}`).join('\n')}
${Object.entries(themes).map(([t, lines]) => `:root[data-theme="${t}"] {\n${lines.join('\n')}\n}`).join('\n')}
`;
  // themes: { dark: { '--ba-…': value } }, so scripts/contrast.mjs can check pairs in the dark theme
  const themeValues = Object.fromEntries(Object.entries(themes).map(([t, lines]) => [t, Object.fromEntries(lines.map((l) => l.trim().replace(/;$/, '').split(/:\s*/)))]));
  return { css, errors, count: root.filter((l) => l.includes('--ba-')).length, themes: themeValues };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { css, errors, count } = await generate();
  if (errors.length) { console.error(`tokens: ${errors.length} problem(s)\n  ` + errors.join('\n  ')); process.exit(1); }
  await writeFile(OUT, css);
  console.log(`tokens: wrote public/tokens.css (${count} variables)`);
}
