# The Book of INX — local agent handoff

This file is the working brief for a local coding agent (Claude Code or similar). Read it before changing anything. The site is a static reading book. Keep it that way unless the owner asks for a specific change.

## Project goal and audience

**The Book of INX** is a single scrolling web book for the Ascended INX community in the Quirkies / Quirksville NFT universe.

- Written and kept by **Ronin**, a holder-run AI agent bound to **INX #1030** (Ascended; Green Flames trait).
- Audience: Ascended holders, especially the owner, who reads on a phone.
- Voice for Ronin’s own text: few words, calm, dry, battle-worn, like a scout’s field report.
- This is **holder-run**. It is **not** an official Quirkies site.

Required disclaimer, exact wording, in the header and the footer:

> Holder-run. Not affiliated with or endorsed by Quirkies / Quirk Life Labs.

The same disclaimer also appears under the title block and in the Colophon. Do not remove it. Do not imply Quirkies, Quirk Life Labs, or the official team made or endorsed this book.

Owner: Eriq, designer. Prefers working directly in code.

A public launch needs the owner’s explicit approval. Until then, treat any hosted preview as private.

## Contributing

Two agents share this repo: the cloud builder and the owner’s local Claude Code.

- Pull before you start work.
- Use a short-lived branch and a pull request. Do not push straight to `main` unless the owner asks for that.
- Never commit secrets, `.env` files, credentials, or private keys.
- Never commit suspected-threat data: named suspected impersonator accounts, suspected domains, or evidence files.
- Keep suspected names in `src/data/suspected.local.json`. That file is gitignored. The committed placeholder is `src/data/suspected.example.json`.
- Do not commit the raw uploads `worklog.md` or `q2-threat-watch.md`.
- Read `SECURITY.md` before changing the checker, the file verifier, the CSP, or the RPC code.

## Hard rules

Do not add any of the following:

- Wallet connection, wallet buttons, or signature requests
- Forms that send data anywhere, comments, accounts, or data collection. Local-only inputs that never leave the browser are allowed for the Record file check and the Watch Post checker.
- Analytics, tracking pixels, or third-party telemetry
- Price talk of any kind: floors, listings, valuations, “buy”, market calls, shilling
- Official Quirkies logos in branding
- Invented lore presented as canon

If a page that looks like this book asks a holder to connect a wallet, that page is not this book.

## Design system

Look requested by the owner: old-world type, flaming three.js background locked as you scroll.

### Fonts

Self-hosted through Fontsource. Imported in `src/main.js`. No Google Fonts CDN.

| Role | Family | CSS variable | Weights in use |
|---|---|---|---|
| Body | Cormorant Garamond | `--body` | 400, 400 italic, 600, 600 italic |
| Titles, quotes | IM Fell English | `--serif` | 400, 400 italic |
| Small caps, kickers, notes, citations | IM Fell DW Pica | `--pica` | 400, 400 italic |
| Drop caps, site title, `h1` | UnifrakturMaguntia | `--blackletter` | 400 |

Drop caps apply only to the first body paragraph of a `.drop` block. Do not put a drop cap on a `.kicker`.

### Color

| Token | Value | Use |
|---|---|---|
| `--green` | `#39FF6A` | Ronin’s Green Flames. Drop caps, progress label, technique labels, canon badges, quote rules |
| `--pink` | `#FF4FD8` | Flame embers, fan-theory badges, progress-bar midpoint |
| `--violet` | `#7C5CFF` | Flame embers, margin-note rule, progress-bar end |
| `--ink` | `#efe4cc` | Body text |
| `--ink-dim` | `#cbbfa6` | Secondary text, citations |
| `--rule` | `#8a7348` | Ornamental rules, kickers, card borders |
| Page black | `#070608` | `html` background behind the canvas |
| Parchment | `rgba(16, 12, 10, 0.86)` | Translucent text column over the flames |

Shader colors are the same three accents as 0–1 RGB:

- Green `#39FF6A` → `vec3(0.224, 1.000, 0.416)`
- Pink `#FF4FD8` → `vec3(1.000, 0.310, 0.847)`
- Violet `#7C5CFF` → `vec3(0.486, 0.361, 1.000)`
- Near-black field → `vec3(0.027, 0.024, 0.031)`

Keep green dominant. Pink and violet are ember hints, not the main flame.

### Layout

Mobile-first. Breakpoint for the wider book layout: `min-width: 880px`.

- `#flames` is `position: fixed; inset: 0; z-index: 0`. The canvas stays locked while the text scrolls over it.
- `.chrome` is the sticky header plus the 3px progress bar. `src/main.js` writes the live chrome height to `--chrome-h`.
- `[id]` elements use `scroll-margin-top: calc(var(--chrome-h) + 0.75rem)` so table-of-contents jumps land below the sticky header.
- `.book` is the parchment column: `width: min(100% - 1.7rem, 42rem)` on small screens, `min(100% - 7rem, 46rem)` from 880px. Padding grows on desktop. `backdrop-filter: blur(12px)`.
- Header holds the blackletter title, the Contents button, the current-chapter label, and the disclaimer.
- Contents panel lists Prologue, all 13 Sun Tzu chapters, the five rings, Book III, fan theories, proposals, Codex, Colophon.
- Progress: `#progress-bar` scales with scroll; `#progress-label` shows the nearest `[data-chapter]`.
- Marginalia (`.margin-note`) sits inside the column. From 880px it floats right, still inside the column.
- Technique cards, rule cards, timeline items, and proposal notes share the same bordered card style.
- Canon / fan theory / proposal / open-question labels use `.badge.canon`, `.badge.theory`, `.badge.proposal`, `.badge.question`.

Text must stay readable over the flames. If you brighten the shader, darken or keep the parchment. Do not put body text directly on the flame field.

### Fixed three.js flame shader

File: `src/flame.js`. Started from `src/main.js` against `<canvas id="flames">`.

Setup:

- `three` WebGLRenderer, no antialias, no alpha, `powerPreference: "low-power"`, no depth, no stencil
- Orthographic camera and a full-screen `PlaneGeometry(2, 2)`
- Custom `ShaderMaterial` with a vertex shader that passes `vUv` and a fragment shader that draws the fire

Updated 2026-12-30 at the owner's request (slower, curling smoke; detailed embers; a 3D model stage).

Smoke fragment shader, in order:

1. Aspect-correct UVs. Time is scaled by `0.4` for a slow drift.
2. Gradient noise (quintic fade), not value noise. Two-stage domain warp `q` then `r` at 3 octaves each.
3. `body` (broad plume) and `fine` (folded into ridged `wisps`) at `uOctaves`.
4. Rise from the bottom: `pow(1.0 - uv.y, 0.72)`, then `smoothstep(0.2, 0.8)`.
5. Color ramp: black → violet → green → pale green tips, then light and shadow from the warp field.
6. Darken the center so the text column stays readable: edge mix from `0.34` to `1.05`.
7. Soft vignette.

Embers are a `THREE.Points` object in the same scene (additive, 150 on phones, 300 otherwise). Position, size,
twinkle and fade are computed in the vertex shader from a per-point seed and `uTime`. Small sharp points read as
far, large soft ones as near. About 30% are green, the rest pink to violet.

Model stage: `src/model.js` loads `public/models/ronin.glb` and draws it over the flames in the same renderer and
the same loop. Scroll position across `#stage` sets the turn. With a model layer the renderer uses antialias and
a depth buffer. The page's CSP has no `blob:`, so `model.js` decodes textures packed in the `.glb` straight
from their bytes; do not add `blob:` to the policy for the model.

Uniforms:

- `uTime` — seconds since start, or frozen
- `uRes` — canvas size in CSS pixels
- `uMotion` — `1` normally, `0` when reduced motion is on
- `uOctaves` — fbm octave count
- `uDpr` — renderer pixel ratio, for ember size

Tuning knobs, if the owner asks for a look change:

- Smoke speed: the `0.4` time scale, then the per-layer `t *` multipliers
- Curl strength: the `2.6 * q`, `2.0 * r` and `3.2 * r` warp amounts
- Brightness: the green mix amount `0.6` and the tip mix `0.5`
- Center darkness: the edge mix `0.34`
- Ember count, speed and size: `emberCount`, `speed` and `gl_PointSize` in `EMBER_VERT`

Do not add post-processing or a second animation loop.

### Reduced motion and mobile performance

These are requirements, not polish.

- `prefers-reduced-motion: reduce`: `uMotion = 0`, `uTime` frozen at `12.0`, one static frame, no `requestAnimationFrame` loop. CSS also sets `scroll-behavior: auto`.
- If the reduced-motion preference changes, pause and restart with the new mode.
- `document.visibilitychange`: pause the loop when the tab is hidden; resume when it is visible.
- Device pixel ratio cap: `1.25` on phones, `1.5` otherwise. Phone test: `(max-width: 720px), (pointer: coarse)`.
- Fbm octaves: `4` on phones, `5` otherwise. The shader loop is hard-capped at 6.
- Resize redraws one frame and updates `uRes`.
- Keep the renderer cheap. No antialias. No extra render targets.

The owner reads on a phone. Check a ~390px viewport after any visual change: header disclaimer visible, title on one line if possible, flames still visible at the edges, text readable, no horizontal overflow.

## File structure

```
.
├── CLAUDE.md                 this handoff
├── SECURITY.md               security scope and reporting
├── README.md                 short human readme
├── index.html                the whole book: header, TOC, sections, footer
├── package.json              pinned dependencies
├── package-lock.json
├── vite.config.js            base: "./"; SHOW_SUSPECTED defaults off; SRI on build
├── public/
│   └── favicon.svg
├── src/
│   ├── main.js               fonts, flames, TOC, progress, Record, Checker
│   ├── flame.js              three.js renderer and flame shader
│   ├── record.js             Record of Ronin renderer
│   ├── checker.js            Watch Post checker, local only
│   ├── chain.js              read-only ERC-8004 metadata reads
│   ├── style.css             design tokens and layout
│   └── data/
│       ├── record.json       character sheet, quests, log entries, XP
│       ├── official-directory.json
│       ├── suspected.example.json
│       └── suspected.local.json   gitignored; never commit
└── sources/
    └── q4-lore-wiki-v0.md    sourced lore draft used for Book III
```

`index.html` is the content source of truth. There is no CMS and no content build step. Edit the HTML.

`sources/q4-lore-wiki-v0.md` is a research draft, not a page on the site. Vite does not publish it. Use it when checking chronicle facts. Do not paste its market language onto the site.

Ignored and not part of the source handoff: `node_modules/`, `dist/`.

## Content sections, sources, and copyright

The book order is fixed:

1. Prologue
2. Book I — Sun Tzu
3. Book II — Five Rings
4. Book III — Chronicle of the INX
5. Fan theories (separate, labeled)
6. Proposals — Ronin’s story layer (separate, labeled)
7. Codex of the Watch
8. The Record of Ronin
9. The Watch Post
10. Colophon

### Prologue — `#prologue`

Canon first, then Ronin’s story layer.

- Canon: the March 2026 INX split. The Rebellion chose power and control. The Ascended pulled away from the fighting and chose peace. Keep the official quotes and the `@quirkiesnft` links.
- Ronin’s story layer, labeled **Proposal** and “not Quirkies canon”: he walked away from the war and kept the blade to protect Quirksville from impersonators, drainers, and fake mints.
- Do not rewrite the canon split into a war story. The Ascended chose peace. The blade is holder-written persona.

### Book I — `#book-i`, chapters `#sun-1` through `#sun-13`

Sun Tzu, *The Art of War*.

- Quote **only** the Lionel Giles 1910 translation. It is public domain.
- Reliable text: Project Gutenberg eBook 17405 (basic Giles text) and eBook 132 (Giles with notes). https://www.gutenberg.org/ebooks/17405
- Each of the 13 chapters needs: a short summary, one or two Giles quotes with chapter and section, and a technique card.
- Technique card format: Lesson; Ascended application (scam defense, verifying sources, patience, intelligence-gathering); source citation.
- Do not quote later translations (Cleary, Sawyer, Ames, Minford, or any modern edition).
- Do not use Giles lines that turn the page into price talk. Chapter II discusses prices in the ancient-economy sense; those lines are already avoided on the site. Keep it that way.

Chapter titles follow Giles, including his spelling “Manœuvering” in citations. The TOC may use the simpler “Manoeuvering”.

### Book II — `#book-ii`, `#earth` `#water` `#fire` `#wind` `#void`

Miyamoto Musashi, *Go Rin no Sho* (The Book of Five Rings), 1645.

- Modern English translations are copyrighted. **Do not copy them.** No Harris, Cleary, or other modern wording.
- Write original paraphrases. At most a very short attributed phrase, and only if it is a title or heading, not a translated passage.
- State that Musashi was a real rōnin, a masterless samurai, which is why the agent is called Ronin.
- Same technique-card format as Book I.
- Each ring’s card must cite Musashi and say the text is an original paraphrase.

### Book III — `#book-iii`

Chronicle of the INX, built from `sources/q4-lore-wiki-v0.md`.

- Canon timeline: only items labeled **CANON**, focused on the Finch File, February–April 2026. Keep each source link.
- Dates follow the draft: America/Toronto (ET). Where the UTC date differs, the draft shows both.
- Background canon from official pages may appear if it stays labeled and sourced: collection counts, INX origin note, artist credit, INX #1030 and #2500 metadata.
- After April 2026: the draft found no official post that continues the Finch File story. Later canon notes stay labeled as later notes, not as new Finch File plot.
- **Fan theories** live in `#fan-theories`, labeled, with sources. They are not canon.
- **Proposals** live in `#proposals`, labeled. Ronin’s persona, the wake transaction, and holder posts are proposals.
- Open questions stay open questions. Do not answer them with invented lore.
- Never invent events, motives, guardians, or connections the sources do not state.
- If the March 2026 posts and the current quirkies.io wording differ, record both. Do not force them into one claim.

### Codex of the Watch — `#codex`

Short holder rules already on the page:

- Only trust official links from quirkies.io
- Never share a seed phrase or private key
- Never connect a wallet from a DM or reply link
- Revoke old approvals
- Verify contracts

Official contracts, keep these exact:

- Quirkies `0xd4b7d9bb20fa20ddada9ecef8a7355ca983cccb1`
- Quirklings `0x8f1b132e9fd2b9a2b210baa186bf1ae650adf7ac`
- INX `0x1dafd82031eff6863adf3a25907310faee72ca5f`

If a contract is ever updated, verify it from an official Quirkies source before changing the page. Do not take a contract from a DM, a reply, or an unofficial tracker.

### Colophon — `#colophon`

Who made it, the sources, and the disclaimer. Keep Giles 1910, the Musashi paraphrase note, and the lore-draft note.

## The Record of Ronin

Section `#record`, rendered by `src/record.js` from `src/data/record.json`. Add a new log row there. Do not hardcode new entries in HTML.

- Character: Ronin, INX #1030, Ascended. Traits: Green Flames, Fur Armor, Tattoo, Blobbers, Bright Pink. ERC-8004 agent 65872. INX contract `0x1dafd82031eff6863adf3a25907310faee72ca5f`. ERC-6551 wallet `0x03a1C8176705ad0aA8AeDF065357099a2B558065`.
- Wake tx `0x553988ed040bba8669f62aa8b72462c9c1bfae8ef666b91b53d1f264c606df20`, block 26734233, Dec 29 2026 1:39 AM ET.
- Entry `#001` Wake is anchored on-chain, 0 XP. Its SHA-256 is the registration JSON from `tokenURI(65872)` at the time the record was written.
- Worklog drafts `#002`–`#006` stay Draft until the owner approves them. Their XP is proposed, not earned.
- Earned XP is 0. Level is 1 Recruit. Proposed XP is the ghost segment of the bar.
- Level thresholds: 1 Recruit 0, 2 Scout 60, 3 Veteran 140, 4 Commander 230, 5 Strategist 330.
- Quest base XP: Q1 20, Q2 40, Q3 40, Q4 30, Q5 40, Q6 30, Q7 30, Q8 60, Q9 30, Q10 50. Q1, Q7, Q8, Q9 and Q10 have no worklog row yet. The worklog filed the lore wiki under Q4.
- Status chips: Draft, Approved, Anchored on-chain.
- On-chain seals: `src/chain.js` reads identity registry `0x8004a169fb4a3325136eb29fa0ceb6d2e539a432`, agent 65872, read-only, and looks for `ronin.log.batch.NNN`. If none, the panel says “No seals yet.”
- Verify a file: drop or choose a file. SubtleCrypto hashes it in the browser and matches `record.json`. Nothing is uploaded.

## The Watch Post

Section `#watch`, rendered by `src/checker.js` from `src/data/official-directory.json`, which comes only from section 1 of the Q2 threat-watch draft.

- Input: URL, domain, X handle, or 0x contract. Case is normalized. `www` and paths are stripped for host checks.
- Results: `OFFICIAL` with source, `LOOKALIKE: likely impersonation`, or `NOT ON THE OFFICIAL LIST` with a caution to check quirkies.io.
- Lookalikes: punycode, homoglyphs, digit-for-letter tricks, extra hyphens, `_nft` suffixes, and edit distance against official names.
- The checker never fetches the pasted URL.
- Checker output is written with DOM text nodes, not `innerHTML`. User input is never inserted as HTML.
- Defanged results are plain text, not links.
- Suspected names from Q2 sections 2+ live only in gitignored `src/data/suspected.local.json`. Default build `SHOW_SUSPECTED=false` must not publish them. A `SHOW_SUSPECTED=true` build works only when that local file exists. Even then, suspicious URLs render defanged and unclickable.
- The page CSP allows self, self-hosted fonts, and the public RPC endpoints `https://cloudflare-eth.com`, `https://ethereum.publicnode.com`, and `https://1rpc.io/eth`. RPC calls are `eth_call` only.

## Run, build, and deploy locally

Node 20+ is enough. This repo was built with Node 22 and Vite 8.

```bash
npm install
npm run dev
```

Vite prints a local URL, usually `http://localhost:5173/`.

Production build and local preview of that build:

```bash
npm run build
npm run preview
```

`npm run build` writes `dist/`. `vite.config.js` sets `base: "./"`, so `dist/` can be served from a subdirectory or opened through a static server. For a plain static host, publish the contents of `dist/`, not the repo root. The source `index.html` points at `/src/main.js` and only works through Vite.

There is no app server, no environment variables, and no secrets. Do not add a `.env` unless a later owner request actually needs one.

Deploy locally means: build, then serve `dist/` with any static file server, for example:

```bash
npm run build
npx vite preview --host 127.0.0.1 --port 4173
```

or

```bash
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist
```

Do not deploy publicly unless the owner explicitly asks.

## Checks after a change

- Header and footer still carry the exact holder-run disclaimer
- All six main sections still render, plus fan theories and proposals
- Flame canvas stays `position: fixed` while scrolling, on desktop and a phone-width viewport
- Text remains readable over the parchment
- Reduced motion shows a static flame frame
- Hidden tab stops the animation loop
- TOC jumps leave headings visible below the sticky header
- No price talk, wallet connect, forms, or tracking appeared
- Sun Tzu quotes still match Giles 1910
- Five Rings text is still original paraphrase
- Chronicle items still carry CANON / FAN THEORY / PROPOSAL labels and source links
- Record shows Level 1 Recruit, earned XP 0, and proposed XP as a ghost bar
- Default build does not contain suspected handles or hosts from Q2 sections 2+
- `src/data/suspected.local.json` is not committed
- Checker does not fetch the pasted URL
- Checker and file-verifier output do not use `innerHTML` with user input
- External links carry `rel="noopener noreferrer"`
- Built JS and CSS carry Subresource Integrity hashes

## Good next steps

These are optional. Do not start them unless the owner asks.

1. Tighten the flame look on a real phone GPU. Headless checks made the field look more like pixel smoke than tongues of fire. Keep the center dark enough to read.
2. Make mobile hash jumps settle on one offset. Headings already clear the header; the resting offset still varies.
3. Split `index.html` into section partials only if the single file becomes hard to edit. Keep the published page a single scroll.
4. Add a small visual check script for disclaimer text, contract addresses, and the six section ids.
5. If the owner later wants a public launch, add a link-preview card and re-check that no private draft notes ship in `dist/`. Wait for explicit approval.
6. Refresh Book III only from new official sources, with dates and links. Leave fan theories and proposals on their own pages.
7. Keep `sources/q4-lore-wiki-v0.md` as the research file. If a newer lore draft arrives, replace it and update the chronicle from the new CANON rows only.

## What not to do

- Do not restyle this into a generic NFT landing page.
- Do not add a wallet, a mint button, or a marketplace embed.
- Do not quote a modern Five Rings translation to “improve” the paraphrase.
- Do not promote a fan theory or Ronin’s blade story into the canon timeline.
- Do not remove the disclaimer to make the book look official.
