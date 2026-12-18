// Design-system checks. Run with `npm run validate`; exits 1 on any error. Scans what the site ships: src/ and public/
// (except the generated public/tokens.css). Build tooling in scripts/ is out of scope. Errors:
//   unknown-token   var(--ba-…) that is not in the generated tokens
//   raw-color       a hex, rgb()/hsl()/…, 0xRRGGBB or named color outside tokens/tokens.json
//   font-size       a font size that is not a var(--ba-font-size-…) token
//   line-height     a line height that is not a var(--ba-font-line-height-…) token, including the one inside a font
//                   shorthand; a shorthand without one fails too, because it resets the line height to normal
//   letter-spacing  a letter spacing that is not a var(--ba-font-letter-spacing-…) token (normal is allowed)
//   spacing         a gap, margin or padding that is not made of space tokens, 0 and auto: a named space between
//                   things (var(--ba-space-group)) or a scale step inside them (var(--ba-space-24)). A calc() of space
//                   tokens is allowed. Agreed exceptions are in the allowlist.
//   hand-set-type   type set by hand instead of with a text style: a font-family, font-size, font-weight or
//                   line-height declaration, or a font shorthand that is not var(--ba-text-…). Keywords such as
//                   inherit are allowed. Agreed exceptions are in the allowlist.
//   text-style      a font shorthand set to a text style (var(--ba-text-…)) in a rule that leaves out the style's
//                   letter spacing or uppercase companion
//   token-meta      a semantic token without "Use for:" and "Don't use for:", or not pointing at a primitive; a text
//                   style (text.*) whose parts do not point at font.* purpose tokens of the right kind
//   stale-tokens    public/tokens.css differs from what tokens/tokens.json generates
//   allowlist       an allowlist entry that is malformed or no longer matches anything
// Warning: semantic tokens that nothing uses (unused-token), unless the allowlist names them.
// Exceptions live in tokens/checks-allowlist.json, each with a reason.
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate } from './tokens.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const rel = (p) => relative(ROOT, p).split('\\').join('/');
const EXT = new Set(['.css', '.js', '.mjs', '.astro', '.html', '.svg']);
const GENERATED = 'public/tokens.css';

// CSS named colors (CSS Color 4). transparent and currentColor are keywords, not colors, and are allowed.
const NAMED = 'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'.split(' ');
const NAMED_RE = new RegExp(`(?<![\\w-])(${NAMED.join('|')})(?![\\w-])`, 'gi');
const HEX_RE = /(?<![\w&#/$-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g;
const FN_RE = /(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/gi;
const NUM_RE = /(?<![\w])0x[0-9a-fA-F]{6}(?![\w])/g;
const COLOR_PROPS = /^(?:color|background(?:-color|-image)?|border(?:-[\w-]+)?|outline(?:-color)?|fill|stroke|stop-color|flood-color|lighting-color|caret-color|accent-color|text-decoration(?:-color)?|column-rule(?:-color)?|box-shadow|text-shadow|mask(?:-image)?|-webkit-mask-image|filter)$/i;
const ATTR_COLOR = /\b(fill|stroke|stop-color|flood-color|lighting-color|color|bgcolor)="([^"]*)"/g;

const errors = [];
const warnings = [];
const findings = []; // raw-color, font-size, line-height, letter-spacing, text-style, hand-set-type and spacing findings, checked against the allowlist before they become errors

async function files(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await files(p));
    else if (EXT.has(extname(e.name))) out.push(p);
  }
  return out;
}

// Replace comments with spaces so positions and line numbers stay true.
const blank = (s) => s.replace(/[^\n]/g, ' ');
function mask(text, ext) {
  let t = text.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/<!--[\s\S]*?-->/g, blank);
  if (['.js', '.mjs', '.astro'].includes(ext)) t = t.replace(/(^|[\s;{}(,])\/\/[^\n]*/g, (m, pre) => pre + blank(m.slice(pre.length)));
  return t;
}
const lineOf = (text, i) => text.slice(0, i).split('\n').length;
const lineText = (text, i) => text.split('\n')[lineOf(text, i) - 1];

const seen = new Set();
function report(rule, file, text, index, message) {
  const key = `${file}:${index}:${rule}`;
  if (seen.has(key)) return; // a style attribute in .astro is scanned as markup and as a string
  seen.add(key);
  findings.push({ rule, file, line: lineOf(text, index), col: index - text.lastIndexOf('\n', index - 1), text: lineText(text, index), message });
}

// spacing: "a named space between things, a scale step inside them." A gap, margin or padding is made only of space
// tokens (a named space such as var(--ba-space-group), or a scale step such as var(--ba-space-24)), 0 and auto. A
// calc() may combine space tokens with + - * / and plain numbers (calc(var(--ba-space-block) - var(--ba-space-group))),
// but no lengths of its own. Whether a name exists is checked by unknown-token.
const SPACE_PROPS = /^(?:gap|row-gap|column-gap|margin|padding)(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?$/;
// The layout grid's gutter (var(--ba-layout-grid-gutter)) is allowed as the column gap of a gap or column-gap.
function spaceValue(v, prop = '') {
  let w = v.replace(/!important/, '').trim();
  const G = 'var(--ba-layout-grid-gutter)';
  if (prop === 'column-gap' && w === G) return true;
  if (prop === 'gap' && (w === G || w.endsWith(' ' + G))) w = w === G ? '0' : w.slice(0, -G.length).trim() + ' 0';
  const t = w.replace(/var\(--ba-space-[\w-]+\)/g, 'T')
    .replace(/calc\(([T\s+\-*/\d.()]*)\)/g, (m, inner) => (/T/.test(inner) ? 'T' : m));
  return t.trim().split(/\s+/).every((x) => /^(T|0|auto)$/.test(x));
}

// Scan a run of CSS declarations (a stylesheet, a <style> block or a style attribute) starting at `offset` in `text`.
function scanDeclarations(file, text, css, offset) {
  const decl = /([\w-]+)\s*:\s*([^;{}]+)/g;
  let m;
  while ((m = decl.exec(css))) {
    const [, prop, value] = m;
    const at = offset + m.index + m[0].indexOf(value, prop.length);
    const clean = value.replace(/var\([^()]*(?:\([^()]*\)[^()]*)*\)/g, (v) => ' '.repeat(v.length)).replace(/url\([^)]*\)/g, (v) => ' '.repeat(v.length)).replace(/(['"])[^'"]*\1/g, (v) => ' '.repeat(v.length));
    if (COLOR_PROPS.test(prop) || /gradient\(/.test(value)) {
      for (const n of clean.matchAll(NAMED_RE)) report('raw-color', file, text, at + n.index, `named color "${n[1]}"`);
    }
    const p = prop.toLowerCase();
    const bare = value.replace(/!important/, '').trim();
    const KEYWORD = /^(inherit|initial|unset|revert|revert-layer)$/;
    if (['font-family', 'font-size', 'font-weight', 'line-height'].includes(p) && !KEYWORD.test(bare)) report('hand-set-type', file, text, at, `${p} set by hand; use a text style (font: var(--ba-text-…))`);
    if (p === 'font' && !KEYWORD.test(bare) && !/^var\(--ba-text-[\w-]+\)$/.test(bare)) report('hand-set-type', file, text, at, `font shorthand "${bare}" set by hand; use a text style (font: var(--ba-text-…))`);
    if (SPACE_PROPS.test(p) && !KEYWORD.test(bare) && !spaceValue(bare, p)) report('spacing', file, text, at, `${p} "${bare}" is not a space token; use a named space between things or a scale step inside them (var(--ba-space-…)), 0 or auto`);
    if (p === 'line-height') {
      if (!/^var\(--ba-font-line-height-[\w-]+\)$/.test(bare)) report('line-height', file, text, at, `line-height "${bare}" is not a line-height token`);
    } else if (p === 'letter-spacing') {
      if (!/^(var\(--ba-font-letter-spacing-[\w-]+\)|var\(--ba-text-[\w-]+-letter-spacing\)|normal)$/.test(bare)) report('letter-spacing', file, text, at, `letter-spacing "${bare}" is not a letter-spacing token`);
    } else if (p === 'font-size') {
      if (!/^\s*var\(--ba-font-size-[\w-]+\)\s*(!important)?\s*$/.test(value)) report('font-size', file, text, at, `font-size "${value.trim()}" is not a type token`);
    } else if (p === 'font') {
      const v = value.trim();
      if (/^(inherit|initial|unset|revert|revert-layer|caption|icon|menu|message-box|small-caption|status-bar)$/.test(v)) continue;
      // a text style carries its own size and line height
      if (/^var\(--ba-text-[\w-]+\)(\s*!important)?$/.test(v)) continue;
      const sizeVars = v.match(/var\(--ba-font-size-[\w-]+\)/g) || [];
      // drop var()s, then the line height after the slash; any length left is a raw size
      const rest = v.replace(/var\([^)]*\)/g, ' ').replace(/\/\s*[\d.]+[a-z%]*/gi, ' ');
      if (sizeVars.length !== 1 || /(^|\s)[\d.]+(px|rem|em|%|vw|vh|vmin|vmax|pt|ch)\b|clamp\(|calc\(|min\(|max\(/i.test(rest)) {
        report('font-size', file, text, at, `font shorthand "${v}" does not take its size from a type token`);
      }
      // the line height after the slash must be a token; without one the shorthand resets it to normal
      const lh = v.match(/var\(--ba-font-size-[\w-]+\)\s*\/\s*(var\([^)]*\)|[^\s]+)/);
      if (!lh) report('line-height', file, text, at, `font shorthand "${v}" has no line height, so it resets to normal; add a line-height token after the size`);
      else if (!/^var\(--ba-font-line-height-[\w-]+\)$/.test(lh[1])) report('line-height', file, text, at, `font shorthand line height "${lh[1]}" is not a line-height token`);
    }
  }
}

// A rule that applies a text style with `font: var(--ba-text-NAME)` must also apply the style's letter spacing and
// uppercase, where the style has them, so the style arrives whole.
let companions = {};
function checkCompanions(file, text) {
  for (const m of text.matchAll(/\{([^{}]*)\}/g)) {
    const body = m[1];
    for (const f of body.matchAll(/(?<![\w-])font\s*:\s*var\(--ba-text-([\w-]+)\)/g)) {
      const at = m.index + 1 + f.index;
      for (const [prop, suffix] of [['letter-spacing', 'letter-spacing'], ['text-transform', 'transform']]) {
        const v = `--ba-text-${f[1]}-${suffix}`;
        if (companions[v] && !new RegExp(`(?<![\\w-])${prop}\\s*:\\s*var\\(${v}\\)`).test(body)) report('text-style', file, text, at, `text style ${f[1]} has a ${prop}; add ${prop}: var(${v}) to this rule`);
      }
    }
  }
}

function scanFile(file, raw) {
  const ext = extname(file);
  const text = mask(raw, ext);
  // hex, color functions and 0x numbers: anywhere
  for (const m of text.matchAll(HEX_RE)) report('raw-color', file, text, m.index, `hex color ${m[0]}`);
  for (const m of text.matchAll(FN_RE)) report('raw-color', file, text, m.index, `color function ${m[0]}`);
  if (ext === '.js' || ext === '.mjs') for (const m of text.matchAll(NUM_RE)) report('raw-color', file, text, m.index, `color number ${m[0]}`);

  if (ext === '.css') { scanDeclarations(file, text, text, 0); checkCompanions(file, text); }
  if (['.astro', '.html', '.svg'].includes(ext)) {
    for (const m of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) scanDeclarations(file, text, m[1], m.index + m[0].indexOf(m[1]));
    for (const m of text.matchAll(/\sstyle=(?:"([^"]*)"|\{`([^`]*)`\})/g)) { const v = m[1] ?? m[2]; scanDeclarations(file, text, v, m.index + m[0].indexOf(v)); }
    for (const m of text.matchAll(ATTR_COLOR)) for (const n of m[2].matchAll(NAMED_RE)) report('raw-color', file, text, m.index, `named color "${n[1]}" in ${m[1]}=`);
    for (const m of text.matchAll(/\sfont-size="([^"]*)"/g)) report('font-size', file, text, m.index + 1, `font-size="${m[1]}" attribute is not a type token`);
    for (const m of text.matchAll(/\sletter-spacing="([^"]*)"/g)) report('letter-spacing', file, text, m.index + 1, `letter-spacing="${m[1]}" attribute is not a letter-spacing token`);
  }
  if (['.js', '.mjs', '.astro'].includes(ext)) {
    // string literals: a named color on its own, or a CSS declaration with one
    for (const m of text.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g)) {
      const s = m[2];
      if (new RegExp(`^\\s*(${NAMED.join('|')})\\s*$`, 'i').test(s)) report('raw-color', file, text, m.index, `named color "${s.trim()}" in a string`);
      else if (/[\w-]+\s*:\s*[^;]+/.test(s) && /;|^[\w-]+\s*:/.test(s.trim())) scanDeclarations(file, text, s, m.index + 1);
    }
    for (const m of text.matchAll(/\bfontSize\s*[=:]\s*(?!['"`]?var\(--ba-font-size-)/g)) report('font-size', file, text, m.index, 'fontSize set in script is not a type token');
    for (const m of text.matchAll(/\blineHeight\s*[=:]\s*(?!['"`]?var\(--ba-font-line-height-)/g)) report('line-height', file, text, m.index, 'lineHeight set in script is not a line-height token');
    for (const m of text.matchAll(/\bletterSpacing\s*[=:]\s*(?!['"`]?var\(--ba-font-letter-spacing-)/g)) report('letter-spacing', file, text, m.index, 'letterSpacing set in script is not a letter-spacing token');
  }
}

// Allowlist
const allow = JSON.parse(await readFile(join(ROOT, 'tokens/checks-allowlist.json'), 'utf8')).entries || [];
const glob = (g) => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\//g, '(?:.*/)?').replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*') + '$');
const used = new Set();
allow.forEach((e, i) => { if (!e.rule || !e.file || !e.reason) errors.push(`tokens/checks-allowlist.json  allowlist  entry ${i + 1} needs rule, file and reason`); });
const allowed = (f) => allow.findIndex((e) => e.rule === f.rule && glob(e.file).test(f.file) && (!e.match || [].concat(e.match).some((m) => f.text.includes(m))));

// Tokens
const tokensText = await readFile(join(ROOT, 'tokens/tokens.json'), 'utf8');
const tokens = JSON.parse(tokensText);
const { css, errors: genErrors } = await generate();
const defined = new Set([...css.matchAll(/^\s*(--ba-[\w-]+):/gm)].map((m) => m[1]));
// The variables each generated token is made of (a text style's parts), so using a style counts as using its parts.
const madeOf = Object.fromEntries([...css.matchAll(/^\s*(--ba-[\w-]+):([^;]*);/gm)].map((m) => [m[1], [...m[2].matchAll(/var\((--ba-[\w-]+)\)/g)].map((x) => x[1])]));
companions = Object.fromEntries([...defined].filter((n) => /^--ba-text-.*-(letter-spacing|transform)$/.test(n)).map((n) => [n, true]));

// token-meta: checked here on its own, not only by the generator, with line numbers in tokens.json
function tokenLine(path) {
  let i = 0;
  for (const k of path) { const j = tokensText.indexOf(`"${k}":`, i); if (j < 0) return 1; i = j + 1; }
  return lineOf(tokensText, i);
}
const isToken = (n) => n && typeof n === 'object' && '$value' in n;
const lookup = (p) => p.split('.').reduce((n, k) => n?.[k], tokens);
function checkRef(v, path, what) {
  const m = typeof v === 'string' && v.match(/^\{([^}]+)\}$/);
  const name = `--ba-${path.join('-')}`;
  if (!m) return errors.push(`tokens/tokens.json:${tokenLine(path)}  token-meta  ${name}: ${what} is a raw value; point it at a primitive`);
  if (!m[1].startsWith('primitive.')) return errors.push(`tokens/tokens.json:${tokenLine(path)}  token-meta  ${name}: ${what} points at ${m[1]}, which is not a primitive`);
  if (!isToken(lookup(m[1]))) errors.push(`tokens/tokens.json:${tokenLine(path)}  token-meta  ${name}: ${what} points at ${m[1]}, which does not exist`);
}
(function walk(node, path) {
  for (const [k, v] of Object.entries(node)) {
    if (k.startsWith('$') || !v || typeof v !== 'object' || (path.length === 0 && k === 'primitive')) continue;
    const p = [...path, k];
    if (!isToken(v)) { walk(v, p); continue; }
    const d = v.$description || '';
    if (!/Use for:[^.]*\S/.test(d) || !/Don't use for:[^.]*\S/.test(d)) errors.push(`tokens/tokens.json:${tokenLine(p)}  token-meta  --ba-${p.join('-')}: $description needs a "Use for:" and a "Don't use for:" sentence`);
    if (p[0] === 'text') {
      const parts = { fontFamily: 'family', fontSize: 'size', fontWeight: 'weight', lineHeight: 'line-height', letterSpacing: 'letter-spacing' };
      for (const [key, group] of Object.entries(parts)) {
        const r = v.$value?.[key];
        if (r == null) { if (key !== 'letterSpacing') errors.push(`tokens/tokens.json:${tokenLine(p)}  token-meta  --ba-${p.join('-')}: ${key} is missing`); continue; }
        const m = typeof r === 'string' && r.match(/^\{([^}]+)\}$/);
        if (!m || !m[1].startsWith(`font.${group}.`) || !isToken(lookup(m[1]))) errors.push(`tokens/tokens.json:${tokenLine(p)}  token-meta  --ba-${p.join('-')}: ${key} must point at an existing font.${group}.* token, got ${r}`);
      }
      continue;
    }
    checkRef(v.$value, p, '$value');
    for (const [q, r] of Object.entries(v.$extensions?.['com.banuakman.responsive'] || {})) checkRef(r, p, `responsive value at ${q}`);
    for (const [q, r] of Object.entries(v.$extensions?.['com.banuakman.supports'] || {})) checkRef(r, p, `@supports value at ${q}`);
    const fl = v.$extensions?.['com.banuakman.fluid'];
    if (fl) checkRef(fl.min, p, 'fluid min');
  }
})(tokens, []);

// stale-tokens
const current = await readFile(join(ROOT, GENERATED), 'utf8').catch(() => null);
if (genErrors.length) errors.push(`tokens/tokens.json  stale-tokens  the generator reports ${genErrors.length} problem(s); run npm run tokens`);
else if (current !== css) {
  const a = (current || '').split('\n'), b = css.split('\n');
  const i = b.findIndex((l, n) => l !== a[n]);
  errors.push(`${GENERATED}:${i + 1}  stale-tokens  out of date with tokens/tokens.json (first difference on this line); run npm run tokens`);
}

// Scan sources
const sources = [...await files(join(ROOT, 'src')), ...await files(join(ROOT, 'public'))].filter((p) => rel(p) !== GENERATED).sort();
const usedVars = new Set();
for (const p of sources) {
  const file = rel(p);
  const raw = await readFile(p, 'utf8');
  scanFile(file, raw);
  const text = mask(raw, extname(p));
  for (const m of text.matchAll(/var\(\s*(--ba-[\w-]+)/g)) {
    usedVars.add(m[1]);
    if (!defined.has(m[1])) errors.push(`${file}:${lineOf(text, m.index)}  unknown-token  ${m[1]} is not a generated token`);
  }
}
let allowedCount = 0;
for (const f of findings) {
  const i = allowed(f);
  if (i >= 0) { used.add(i); allowedCount++; }
  else errors.push(`${f.file}:${f.line}:${f.col}  ${f.rule}  ${f.message}`);
}
// unused-token: a warning, unless the allowlist names the token (rule unused-token, file public/tokens.css, match the
// variable name), for tokens the source uses only through a name built at build time.
for (const name of [...usedVars]) for (const part of madeOf[name] || []) usedVars.add(part);
for (const name of defined) {
  if (usedVars.has(name)) continue;
  const i = allowed({ rule: 'unused-token', file: GENERATED, text: name });
  if (i >= 0) { used.add(i); allowedCount++; } else warnings.push(`${GENERATED}  unused-token  ${name} is not used anywhere`);
}
allow.forEach((e, i) => { if (!used.has(i)) errors.push(`tokens/checks-allowlist.json  allowlist  entry ${i + 1} (${e.rule}, ${e.file}${e.match ? `, "${[].concat(e.match).join('", "')}"` : ''}) matches nothing; remove it`); });


for (const w of warnings) console.log(`warning  ${w}`);
for (const e of errors) console.log(`error    ${e}`);
console.log(`\nvalidate: ${sources.length} files, ${defined.size} tokens, ${allowedCount} allowlisted, ${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
