# banuakman.com

Banu Akman's portfolio site: a static site built with Astro from a content file, with hand-written CSS and two plain scripts. Its colors, type sizes and layout widths come from a design-token file, and checks keep the code to those tokens.

- `npm run dev` — Astro dev server
- `npm run build` — build the site into `dist/`
- `npm run tokens` — generate `public/tokens.css` from `tokens/tokens.json`
- `npm run validate` — check tokens, raw colors and font sizes
- `npm run check:contrast` — check the token pairs against WCAG AA
- `npm run og` — render the share images

## Before changing anything visual

- Read tokens/README.md first.
- Use the purpose tokens only. Every color, font size and layout width comes from the token file.
- Spacing: a named space between things, a scale step inside them.
- Don't invent a new color, size, variant or component. If nothing fits, stop and ask.
- Never edit a generated file. Change tokens/tokens.json and run npm run tokens.

## While working

- Don't change page copy on your own. If you think the copy should change, propose it with your reason and wait for an answer.
- Ask before deleting, renaming or overwriting any file outside the task.
- Don't add dependencies without asking.
- Use American spelling in code and prose ("color").

## How the site looks

- A technical task must leave the site looking the same. Compare before and after screenshots at 390, 768 and 1440px and report any difference.
- When the task is to change the look, show before and after screenshots and list any line breaks that changed.
- A copy-only change needs no screenshots. Report which lines changed and how many lines each block has before and after; the designer checks the preview.
- A visual choice is the designer's. Propose, show the evidence, and wait for approval before applying.

## Before finishing

- Run npm run validate and npm run check:contrast. If a contrast pair fails, don't change the color: stop and show it.
- Never commit to main. Push a branch, open a pull request, and don't merge.
- End every report with what you did differently from the brief, and anything you invented.
