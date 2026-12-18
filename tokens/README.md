# Design tokens

`tokens.json` is the source of truth, in the [W3C Design Tokens Community Group](https://www.designtokens.org/) format
(`$value`, `$type`, `$description`). `npm run tokens` turns it into `public/tokens.css`, which loads before
`styles.css`. The dev and build scripts run it first. Never edit `tokens.css` by hand.

## Two tiers

- **Primitives** (`primitive.*`) are raw values on numeric scales: `neutral.{L* × 10}` grays (1000 is white),
  the five brand colors, alpha steps keyed by percent, font stacks, dimensions. They are never emitted as CSS
  variables and never used directly in CSS or components.
- **Semantic tokens** (everything else) are named for purpose, never for appearance, and each one points at a
  primitive. Only these become CSS variables. Each has a `$description` with one "Use for:" and one
  "Don't use for:" sentence; the generator fails without them, or if a semantic token holds a raw value or
  points at another semantic token.
- **Text styles** (`text.*`) are the one exception: each part of a style points at a purpose token in `font.*`
  (see [Text styles](#text-styles)).

## Naming

`--ba-{category}-{property}-{variant}`, the token's path joined with `-`:

| Token path | CSS variable |
| --- | --- |
| `color.background.page` | `--ba-color-background-page` |
| `color.content.secondary` | `--ba-color-content-secondary` |
| `color.border.subtle` | `--ba-color-border-subtle` |
| `font.family.display` | `--ba-font-family-display` |
| `text.reading` | `--ba-text-reading` |

Surfaces with their own palette are their own sets, with the same `{property}-{variant}` inside:
`color.inverse.*` (dark surfaces: the black home sections and the title band at the top of a case study),
`color.overlay.*` (the zoom dialog and clip controls), `color.diagram.*`, `color.voice.*`.

**Dark theme.** A color token can carry its dark value in `$extensions["com.banuakman.theme"]` (`{ "dark": primitive }`).
The generator emits those under `:root[data-theme="dark"]`, so the theme switch only sets `data-theme` on `<html>`.
`npm run check:contrast` checks a pair in the dark theme when it is marked `"theme": "dark"`. The dark page is Smoky
Black (`primitive.color.soft-dark.smoky-black`, #101720), which is also the logo letters' color in the light theme
(`color.logo.letters`). The `color.inverse.*` set stays for the old black sections and the case-study band until those
pages are rebuilt.

**Menu squares.** `color.indicator.nav-*` mark the current section or page in the home's left column. They share the
brand values, but they mark a state, so they are their own tokens; `nav-rest` is the gray square.

Brand colors (`color.brand.*`) are identity only. They carry no functional meaning; a functional role that shares
a value, such as the focus ring, gets its own token.

## Type scale

Ten sizes, as primitives in `primitive.font.size`: 11, 12, 15, 17, 22, 26, 32, 36, 52, 68px.
Every font size on the site uses a `--ba-font-size-*` token; no raw px font sizes in the stylesheet or components.

- Mono: `label` (11) for short uppercase labels, `meta` (12) for all other mono text.
- Body: `body-compact` (15) for interface and card text, `body-reading` (17) for reading text and the page default.
- Headings: `heading-small` (22), `heading-medium` (26), `heading-large` (32).
- Display sizes scale with the viewport between two steps of the scale, through
  `$extensions["com.banuakman.fluid"]` (`min`, `preferred`), emitted as `clamp(min, preferred, $value)`.
- The share image (1200 × 630) is laid out at 600 × 315 and saved at double resolution, so its sizes are steps of
  the scale shown twice as large. It has its own tokens: `share-headline` (52, for the home page and the colophon),
  `share-headline-long` (36, for the longer headlines of the case studies and /system) and `share-meta` (17, the uppercase label).

## Font weight

Four weights, as primitives in `primitive.font.weight` keyed by their CSS value: 400, 500, 600, 700. Every font weight
on the site uses a `--ba-font-weight-*` token or comes with a text style.

- `regular` (400) for running text, card and interface text, and all mono text.
- `medium` (500) for the hero greeting, the brand name in the nav and lead lines.
- `semibold` (600) for titles and headings in the display typeface, small headings in Barlow, and emphasis in text.
- `bold` (700) for the hero claim, the Let's talk sign-off and card titles.

## Line height and letter spacing

Six line heights, unitless, as primitives in `primitive.font.line-height` (keyed by percent): 0.95, 1, 1.05, 1.2, 1.5,
1.6. Every line height on the site uses a `--ba-font-line-height-*` token, including the one inside a `font:` shorthand.

- `single` (1) for text that never wraps: buttons, nav links, single-line labels, numbers.
- `display` (0.95) for the two largest display lines: the home hero claim and the Let's talk sign-off.
- `title` (1.05) for page titles and section headings in the display typeface.
- `heading` (1.2) for small headings, card titles and pull-lines.
- `control` (1.2, the same primitive as `heading`) for single-line interface text: nav and footer links, buttons,
  pills, labels, counts and legend lines.
- `body` (1.5) for interface and card text, captions and labels that wrap, and lead lines at 22px.
- `reading` (1.6) for all reading text at 17px and the page default.

Four letter spacings, in em, as primitives in `primitive.font.letter-spacing` (keyed by hundredths of an em): `display`
(-0.01em) for large display headings, `caption` (0.02em) for mono captions, `meta` (0.06em) for nav links, buttons and
metadata, `label` (0.08em) for short uppercase mono labels. Sans text keeps the typeface's own spacing.

## Text styles

A size token does not say which typeface or weight goes with it. A text style does: `text.*` holds twenty-five styles
in the typography composite type of the Design Tokens format, each naming its `fontFamily`, `fontSize`, `fontWeight`, `lineHeight` and, where
it has one, `letterSpacing`. A style that is set in capitals says so in `$extensions["com.banuakman.text-transform"]`
(`"uppercase"`). This is the one place a token points at purpose tokens instead of primitives: each part must point at
an existing token in `font.family`, `font.size`, `font.weight`, `font.line-height` or `font.letter-spacing`, and the
generator and `validate` fail otherwise.

The generator emits each style as a `font` shorthand value, with companions where the style has them:

```css
--ba-text-label: var(--ba-font-weight-regular) var(--ba-font-size-label)/var(--ba-font-line-height-control) var(--ba-font-family-meta);
--ba-text-label-letter-spacing: var(--ba-font-letter-spacing-label);
--ba-text-label-transform: uppercase;
```

Apply a style with `font: var(--ba-text-{name})`, plus `letter-spacing` and `text-transform` from its companions when
it has them. `validate` fails a rule that applies a style but leaves out one of its companions.

| Style | Typeface | Size | Weight | Line height | Letter spacing | Caps |
| --- | --- | --- | --- | --- | --- | --- |
| `display-hero` | display | display-large | bold | display | display | |
| `page-title` | display | display-medium | semibold | title | display | |
| `section-title` | display | display-small | semibold | title | display | |
| `section-heading` | display | heading-large | semibold | title | | |
| `figure-heading` | display | heading-small | semibold | heading | | |
| `greeting` | body | heading-medium | medium | heading | | |
| `card-title` | body | heading-medium | bold | heading | | |
| `lead` | body | heading-small | medium | body | | |
| `item-heading` | body | body-reading | semibold | heading | | |
| `reading` | body | body-reading | regular | reading | | |
| `compact` | body | body-compact | regular | body | | |
| `section-label` | meta | body-compact | regular | single | label | yes |
| `label` | meta | label | regular | control | label | yes |
| `control` | meta | meta | regular | control | meta | yes |
| `meta` | meta | meta | regular | body | | |
| `tag` | meta | meta | regular | control | | |
| `link` | meta | meta | regular | control | | |
| `home-claim` | display | heading-large | bold | title | display | |
| `card-headline` | display | heading-medium | regular | title | | |
| `talk-question` | display | body-reading | medium | heading | | |
| `product-name` | body | body-compact | semibold | heading | | |
| `case-title` | display | heading-large | medium | title | | |
| `case-section-title` | display | heading-medium | medium | title | | |
| `case-pull` | display | heading-small | regular | heading | | |
| `caption` | body | meta | regular | body | | |

Small mono text is split by behavior: `meta` for lines that can wrap, `tag` for single-line pieces, `link` for short link labels in normal case. A text style may
step down one size on small screens, and each case is listed in the allowlist. Each style's
"Use for" and "Don't use for" sentences are in `tokens.json` and on the design-system page.

## Spacing

**Spacing: a named space between things, a scale step inside them.**

Three rules: space shows relationship (the closer two pieces sit, the more they belong together); each level is about
three times the one below it; and nothing between two pieces of content is larger than 96px. The one exception is
`space.home-section` (144px, 96 on phones), between the sections of the one-page home, three times `space.block`. The colophon is the model:
48px between blocks, half a line between paragraphs.

The scale is eleven steps, as primitives in `primitive.space`: 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96px, plus half a
reading line (`0.5lh`) and its fallback (`0.8em`).

**Scale steps** (`space.4` … `space.96`, emitted as `--ba-space-4` … `--ba-space-96`) are for space inside a thing:
padding in pills, buttons, boxes, cards and the case-study title band and facts strip, and gaps inside a component.
They are ordinary semantic tokens whose names are their values, each pointing at its primitive, so the generator
needs nothing special.

**Named spaces** are for space between things:

| Token | Value | Job |
| --- | --- | --- |
| `space.label` | 8 | A label and its own text; an icon, swatch or dot and its text; pills and tags in a row |
| `space.tight` | 16 | A tight group: rows of a list, links in a row, buttons side by side |
| `space.group` | 24 | A group, and a heading and what it introduces |
| `space.paragraph` | 0.5lh | Between paragraphs of reading text (13.6px at 17px) |
| `space.block` | 48 | Between blocks |
| `space.section` | 96 | Between sections with headings, and the bottom of a band |
| `space.columns` | 96 (64 below 1280px) | The gutter between two columns side by side |
| `space.band` | 64 | The top of a band inside a page |
| `space.page-end` | 96 | The bottom of the last content on a page, before Let's talk; nowhere else |
| `space.home-section` | 144 (96 on phones) | Between the sections of the one-page home and after the last one |

Every gap, margin and padding on the site uses a named space or a scale step, `0` or `auto`; a `calc()` of space tokens
is allowed where two jobs add up (the plain layout's group gap plus the rest of a block). Pick a named space by job, never
by value, and a scale step only for space inside a thing.

- **Half a line.** `space.paragraph` is `0.5lh`, so it follows the line height of the text it sits in. The `lh` unit
  works in Chrome and Edge 109, Safari 16.4 and Firefox 120 and later. Older browsers would drop the declaration, so the
  generator emits `@supports not (margin: 1lh)` with `0.8em`, which is exactly half a line at the 1.6 reading line
  height. The fallback comes from `$extensions["com.banuakman.supports"]`.
- **Inside a case-study section** the gap is the paragraph space; a heading's first block, and the space around figures,
  pull-lines, lists and the closing note, add `calc(group − paragraph)` to reach 24px.
- **Step-downs.** On small screens a few spaces step down: a diagram frame
  (24 to 16 at 760px), and the /system sections (section 96 to block 48 in a narrow container). Each is marked
  `step-down` in `styles.css`.
- **Tap targets.** `size.target` (44px) is the minimum height of buttons and controls people tap: buttons, the clip play
  buttons, Enlarge, rail links and the /system disclosure rows. It is a size, not a space.
- **Hairline.** `size.hairline` (1px) is the thickness of thin rules such as underlines. It is a size, not a space.

## Motion

Three tokens, for quick state changes on hover and focus: `motion.duration.fast` (150ms), `motion.easing.standard`
(the CSS `ease` curve, written as its cubic-bezier) and `motion.distance.nudge` (4px, how far a small mark moves).
They point at `primitive.motion.duration.150`, `primitive.motion.easing.ease` and `primitive.dimension.4`. Anything that
moves stays still under `prefers-reduced-motion: reduce`. A fourth, `motion.duration.moderate` (250ms, pointing at
`primitive.motion.duration.250`), is for motion that grows, opens or moves across part of the screen; it uses
`motion.easing.standard` too. The key-phrase marker in What I bring sweeps in with them. The nav shrink, the zoom dialog and the voice pulse still use
their own timings, and `validate` does not check timing values yet.

## Layout

- `layout.gutter.page` (56px, narrower on small screens): the space between the screen edge and content.
- `layout.content.width` (1280px): the widest the content box gets. The one-page home does not use it: it runs the
  full width of the window.
- `layout.side.width` (302px): the home page's left column from 1024px up; the cards and sections take the rest.
- `layout.case.width` (880px): the widest a case study's column gets (headline, facts, figures, clips); reading text inside stays at `layout.measure.reading`.
- `layout.measure.reading` (560px): the width of reading text and callouts in the text flow, about 72 to 75
  characters per line at `body-reading`. Headings, figures, diagrams, clips and rows that pair text with an image
  keep the wider column.

## Checks

Both run on every pull request (`.github/workflows/checks.yml`), after `npm run tokens` and before the build.

- `npm run validate` (`scripts/validate.mjs`) scans what the site ships, `src/` and `public/`, and fails with file and
  line when:
  - a `var(--ba-…)` is not a generated token;
  - a raw color (hex, `rgb()`/`hsl()` and the like, `0xRRGGBB`, or a named color) appears anywhere but `tokens.json`;
  - a font size is not a `--ba-font-size-*` token;
  - a line height is not a `--ba-font-line-height-*` token, including the one inside a `font:` shorthand (a shorthand
    without one fails too, because it resets the line height to `normal`);
  - a letter spacing is not a `--ba-font-letter-spacing-*` token or a text style's `-letter-spacing` companion;
  - a rule applies a text style (`font: var(--ba-text-…)`) but leaves out its letter spacing or uppercase companion;
  - type is set by hand instead of with a text style: a `font-family`, `font-size`, `font-weight` or `line-height`
    declaration, or a `font` shorthand that is not `var(--ba-text-…)` (`hand-set-type`; keywords such as `inherit`
    are allowed). The agreed exceptions, such as icon glyphs, emphasis and the share image, are in the allowlist;
  - a gap, margin or padding is not made of a named space or a scale step, `0` and `auto` (`spacing`; a `calc()` of
    space tokens is allowed). The agreed exceptions, such as the nav height, optical nudges, the zoom dialog and diagram
    internals, are in the allowlist;
  - a semantic token lacks "Use for:" and "Don't use for:", or does not point at a primitive; or a text style's part
    does not point at a `font.*` purpose token of its kind;
  - `public/tokens.css` is out of date with `tokens.json`.
  Semantic tokens that nothing uses are reported as warnings, unless the allowlist names them (`unused-token`).
- `npm run check:contrast` (`scripts/contrast.mjs`) checks the text-and-background pairs in `contrast-pairs.json`
  against WCAG AA: 4.5:1 for text, 3:1 for large text and interface marks. Add a row whenever a new token pair
  appears on the site.

**Adding an exception.** For `validate`, add an entry to `checks-allowlist.json` with the `rule` (such as `raw-color`,
`font-size`, `line-height`, `letter-spacing`, `hand-set-type` or `spacing`), the `file` (a path or glob), an optional `match` (text on the reported line, or a list of texts, any of which may
appear) and the `reason`. An entry
that stops matching anything fails, so remove it when the exception goes away. For contrast, give the failing pair a
`covered` note (another cue carries the same information, such as a shape or a label) or an `accepted` note (a
reasoned exception). Anything not listed fails.

## Notes

- Opaque colors are written as hex strings; colors with alpha use the object form
  (`colorSpace`, `components`, `alpha`) so the alpha is exact.
- `layout.gutter.page` narrows on smaller screens through `$extensions["com.banuakman.responsive"]`, which the
  generator emits as `@media` overrides.
- `space.paragraph` has a fallback for browsers without the `lh` unit in `$extensions["com.banuakman.supports"]`
  (`{ condition: primitive }`), which the generator emits as an `@supports` override.
