# banuakman-design-system

The design system behind [banuakman.com](https://banuakman.com): the working rules, the token file and the checks.

I built it to find out what a design system needs when an agent is applying it, so every rule is written for both a designer and an agent to read.

The site's code is private. These files are copied here automatically after every change, so they always match what the site uses.

## What is here

- `CLAUDE.md`: the working rules the agent follows on every task.
- `tokens/tokens.json`: every color, type size, text style and space, in the W3C Design Tokens format, in two layers: raw values and jobs.
- `tokens/README.md`: the token rules.
- `tokens/contrast-pairs.json` and `tokens/checks-allowlist.json`: what the checks test, and the exceptions they allow.
- `public/tokens.css`: the CSS the site loads, generated from the token file and never edited by hand.
- `scripts/`: `tokens.mjs` builds `tokens.css`; `validate.mjs` checks that the site's code uses only named tokens; `contrast.mjs` checks text and background pairs against WCAG AA.

How it works and why: [banuakman.com/system](https://banuakman.com/system/)
