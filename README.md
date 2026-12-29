# ARTHUR.EXE

> A personal archive — things I build, things I enjoy, and everything in between.

ARTHUR.EXE is a single-page personal website with a **Digital Dreamscape** visual identity: a gothic mansion under a moonlit sky, midnight violet, electric lavender, warm ivory, editorial serif display type and celestial environments. It is written in plain HTML, CSS, SVG and vanilla JavaScript. There is no build step and no external dependency. Every font, illustration and script is served from this repository.

## Sections

- **01 / Hero — Enter the digital world** — large editorial ARTHUR.EXE wordmark, the original gothic mansion under a moonlit sky, layered stars (inline SVG, no canvas), drifting fog, glowing mansion windows, a breathing moon with orbit rings, an interactive constellation, a momentum meteor shower button, an archive index and a short entrance that can be skipped.
- **02 / The Current State** — a personal dashboard (Building, Learning, Playing, Reading) with honest defaults about Arthur's projects and interests. Each row stays editable; private drafts are stored only in your browser under `arthur-now-drafts`.
- **03 / Project Universe** — AETHER (celestial orbit), AETRIX (computational scan and data links) and HORIZON (atmospheric skyline). Each environment wakes on hover, focus or tap; the button opens a dossier dialog with the supplied project copy.
- **04 / The Library** — an interactive archive of five shelves (Games, Fiction, Music, Mathematics, Technology), each with its own drawn illustration and an expandable note that describes the kind of thing on that shelf. No favourite titles or authors are invented.
- **05 / The Logbook** — a scroll-drawn timeline with six dated milestones from the site's Git history and the public AetherRIP repositories, accordion entries and a constellation that lights while an entry is open.
- **06 / Ending** — an armillary plate, a footer constellation, a hidden dream-room door, six social links under **Find me elsewhere** and a back-to-top control.

## Motion profiles

The header **Motion** control (or the command palette) selects one of three profiles. The choice is saved in `localStorage` under `arthur-motion-mode`:

| Profile | What it does |
| --- | --- |
| **ECO** | Static backgrounds, no ambient loops, no custom cursor, only short interaction transitions. |
| **BALANCED** (default) | Moderate atmosphere: varied star twinkle, soft moon and fog motion, flickering mansion windows, antenna-like project motion only while visible, gentle shelf motion, scroll-linked timeline glow and slow armillary orbits. |
| **CINEMATIC** | Full atmosphere: slow star-field drift, constellation light flow, more star twinkle, aurora, fog and light beams, moving blueprint grids, data links, extra city lights and birds. |

`prefers-reduced-motion` always wins over the saved profile: ambient and keyframe animation stop, transitions collapse, the custom cursor is disabled and all content is shown immediately.

## Social links

The footer **Find me elsewhere** panel links to six accounts. Each link opens in a new tab with `rel="noopener noreferrer"`, has a descriptive accessible label and shows a matching inline SVG icon.

| Platform | Destination |
| --- | --- |
| YouTube | <https://www.youtube.com/@shino_asada> |
| Instagram | <https://www.instagram.com/r.p_aether/> |
| TikTok | <https://www.tiktok.com/@shino_asada002> |
| Spotify | <https://spotify.link/UphHBLeuf9b> (short link kept as supplied) |
| X | <https://x.com/Aether_RIP_002> |
| GitHub | <https://github.com/AetherRIP> |

## Interactions and shortcuts

- **Command palette** — `Ctrl+K` (or `Cmd+K`, or the header Command button). Type to filter; `↑`/`↓` to move, `Enter` to run, `Esc` to close. Actions cover section jumps, dossier links, motion profiles, cursor toggle, dream room, meteor shower and back to top.
- **Motion panel** — header Motion button; `Esc` closes it. Contains the ECO / BALANCED / CINEMATIC choice and the custom cursor switch.
- **Projects** — hover, focus or tap once on touch to wake an environment (tap the artwork again to stop). Tilt and pointer light are desktop-only. Dossier supports Next (cycles AETHER → AETRIX → HORIZON), `Esc` closes and focus returns to the trigger.
- **Library** — open one shelf at a time; each note expands in place with its own drawn plate.
- **Currently** — Edit opens a small form; Save (or `Ctrl+Enter`/`Cmd+Enter`) stores drafts under `arthur-now-drafts`; Cancel or `Esc` closes.
- **Logbook** — the rail fills and constellation draw as the list scrolls; entries open one at a time.
- **Easter eggs** — type `dream` anywhere to open the hidden dream room, type `moon` (or click the hero moon) to release meteors, type `arthur` for a small greeting, or open the dream room from the star door in the footer. In the dream room, tap the seven stars in any order to connect them; connect all seven to finish the figure.
- **No JavaScript** — every section, note and fallback remains readable; the motion control and entrance are hidden.

## Performance architecture

- **One shared scheduler** (`assets/js/main.js`): a single `requestAnimationFrame` runs only while a job is pending. Scroll updates, pointer coalescing and layout jobs share it, and it pauses when the tab is hidden.
- **Pointer work is coalesced** to one frame and uses pointer events, not mouse-move storms. Tilt and pointer light run only on fine pointers and never in ECO or reduced motion.
- **No canvas and no WebGL / Three.js.** Stars, constellations, project environments and illustrations are inline SVG and CSS transforms/opacity.
- **Ambient loops are gated**: hero twinkle, aurora, fog and beams run only while the hero is visible, in BALANCED or CINEMATIC, with the tab visible and no dialog/menu open. There are no idle rAF loops.
- **Interaction-only motion**: project, library, logbook and pointer effects animate only while hovered, focused, open or tapped.
- **Hidden work pauses**: off-screen sections and open dialogs or hidden tabs pause animations through `animation-play-state` and body classes.
- **Images**: responsive WebP sources with `srcset`/`sizes`, explicit `width`/`height`, below-the-fold `loading="lazy"` and `decoding="async"`. No autoplay video. The new hero image is available at 640 / 960 / 1400 px (9.1 / 16.7 / 28.2 KB).
- **No expensive continuous effects**: no animated backdrop-filter, blur, large shadows, gradients or layout properties; `will-change` is limited to the custom cursor and a few transform-only layers.

## Project structure

```text
index.html                  Page markup, content and inline SVG
assets/
  css/styles.css            Tokens, fonts, layout, motion system, responsive and reduced-motion rules
  fonts/                    Self-hosted WOFF2 fonts (5 files)
  img/                      Illustrations, project art, generated hero, favicon
  js/main.js                Scheduler, motion profiles, interactions, dialogs, palette, Easter eggs
  js/projects.js            Project dossier copy
README.md
.gitignore
```

## Run locally

There is no build step. Serve the folder with any static server:

```bash
python3 -m http.server 4173
```

Then open <http://127.0.0.1:4173/>.

## Editing content

- `index.html` — section copy, the four Currently defaults, five shelf notes, six logbook entries and the footer social links. Comments mark the spots to edit. Logbook dates use `<time datetime="YYYY-MM-DD">`.
- `assets/js/projects.js` — project dossiers (kicker, lede, text, facts, tags, image and alt text, optional `url` and `links`). Any `https://` link in `links` (or `url` as a fallback) renders a safe external button. AETHER and HORIZON currently have no public links, so they show no button.
- `assets/css/styles.css` — design tokens at the top (`:root`); the motion system and mode gating follow the layout rules.
- `assets/js/main.js` — behaviour. Nothing depends on a framework.

## Performance notes and benchmarks

Benchmarks use headless Chromium through Playwright at 1920×1080 plus 320/390/768 viewports. The GPU could not create a GL context during the final measurement (`X_GLXCreateNewContext`), so Chromium fell back to **SwiftShader (software rendering)**. These numbers are software-rendered, not physical-hardware results for the target laptop. Measure again in a normal browser on the actual laptop before drawing hardware conclusions. Scripts live outside the repository (not shipped).

| Measurement (software-rendered, final build) | ECO | BALANCED (default) | CINEMATIC | Reduced motion |
| --- | --- | --- | --- | --- |
| Hero FPS / p95 frame | 60.2 / 16.7 ms | 9–11 / 150 ms | 7.8 / 216.6 ms | 60.2 / 16.7 ms |
| Hero CPU (1 core) / renderer PSS | 3.6% / 188.9 MB | 107–118% / 229 MB | 115.7% / 255.1 MB | 2.7% / ~165 MB |
| Projects FPS / CPU | 60.2 / 3.6% | 55.7 / 122.4% | 48.9 / 122.9% | 60.2 / ~3% |
| Logbook FPS / CPU | 60.2 / 3.5% | 60.2 / 123.3% | 59.6 / 93.1% | 60.2 / ~3% |
| Running animations, idle hero | 0 | 9 | 32 | 0 |
| rAF calls per second, idle hero/projects | 0 | 0 | 0 | 0 |
| Viewport FPS 320 / 390 / 768 / 1920 | 60.5 / 60.5 / 60.6 / 60.5 | 60 / 59 / 29.5 / 11.3 | 59.8 / 52.4 / 22.5 / 8.5 | 60.5 across |
| Overflow at any viewport | none | none | none | none |
| JS / console errors | 0 | 0 | 0 | 0 |

Balanced deliberately keeps full-scene motion light: the heavy star-field drift, constellation light flow, extra twinkles, moving blueprint grid, data links, birds and horizon light pulse are reserved for Cinematic. Project ambient loops run only while the projects section is on screen and stop while a card is hovered, focused or active so the full interactive effect takes over. The hero ambient loops pause when it leaves the viewport or the tab is hidden. ECO has no keyframe animations. Reduced motion disables all keyframes and immediately reveals content.

## Deployment

GitHub Pages is configured from the `main` branch, repository root, and currently serves <https://aetherrip.github.io/arthur-exe/>. The restoration and animation overhaul live on the dedicated `feat/original-restoration` branch for inspection and approval. That branch also contains the root `CNAME` file for the planned custom domain <https://arthurrip.is-a.dev> and updates the social-preview metadata to that domain. The custom domain is not active until the `is-a.dev` registration is accepted, the restoration commit is published, the GitHub Pages custom domain is saved, and HTTPS is enforced. Nothing on `main` has been changed, pushed or deployed yet.

## Credits and licences

- **Typefaces:** Libre Baskerville, DM Sans and IBM Plex Mono, self-hosted from `assets/fonts/` and distributed under the [SIL Open Font License 1.1](https://openfontlicense.org/).
- **Illustrations, icons and code:** part of this project and stored locally in `assets/img/`, `assets/css/` and `assets/js/`. The site makes no third-party requests and uses no trackers.

## Content notes and status

The site no longer uses bracketed content placeholders.

- **AETHER** has no public repository or build yet, so its card and dossier use only the confirmed personal-project description. Add verified details and links in `assets/js/projects.js` when they are public.
- **AETRIX** copy, facts and links come from `github.com/AetherRIP/Aetrix_V5.5` and the public app at <https://aetrix.pages.dev/> (checked 29 December 2026). The site states clearly that it is pre-release, live AI marking is unverified and no marking-accuracy figure is claimed.
- **HORIZON** has no public repository or server address to publish. Its copy stays with the confirmed community direction and does not claim the server is open.
- **Currently** defaults are editable; use Edit on any row to keep a private draft in that browser. The Playing and Reading rows state interests only, not a specific current game or book.
- **Logbook** entries use verified dates from this site's Git history and public repository metadata (12 Oct 2026, 3 Nov 2026, 9 Dec 2026, 28 Dec 2026 and 29 Dec 2026). There is no verified public date for HORIZON, so it has no timeline entry yet.
- **Spotify** keeps the supplied short URL. On 29 December 2026 it resolved to an `open.spotify.com` profile link; all six social URLs returned HTTP 200 during the check. If you later want the long destination instead of the short link, replace it in the footer.

