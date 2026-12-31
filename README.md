# ARTHUR.EXE

> A personal archive — things I build, things I enjoy, and everything in between.

ARTHUR.EXE is a single-page personal website with a **Digital Dreamscape** visual identity: a gothic mansion under a moonlit sky, midnight violet, electric lavender, warm ivory, editorial serif display type and celestial environments. It is written in plain HTML, CSS, SVG and vanilla JavaScript. There is no build step and no external dependency. Every font, illustration and script is served from this repository.

## Sections

- **01 / Hero — Enter the digital world** — large editorial ARTHUR.EXE wordmark, the original gothic mansion under a moonlit sky, layered stars (inline SVG, no canvas), drifting fog, glowing mansion windows, a breathing moon with orbit rings, an interactive constellation, a momentum meteor shower button, a personal introduction, an archive index of every section and a short entrance that can be skipped.
- **02 / About** — who Arthur is, how he thinks and what he is working on, with a field-notes card, a short personal introduction and four principles. It keeps the public/private line: no surname, age, location, school, grades or private records.
- **03 / The Current State** — a personal dashboard (Building, Learning, Playing, Reading) with honest defaults about Arthur's projects and interests. Each row stays editable; private drafts are stored only in your browser under `arthur-now-drafts`.
- **04 / Project Universe** — AETHER (celestial orbit), AETRIX (computational scan and data links) and HORIZON (atmospheric skyline). Each environment wakes on hover, focus or tap; the button opens a dossier dialog with the supplied project copy.
- **05 / Learning** — the four A-Level subjects Arthur is studying (Mathematics, Further Mathematics, Physics and Computer Science), why he cares about understanding over memorising, and a four-step learning method. No grades, school details or admissions claims.
- **06 / Interests** — life outside the terminal: fiction and reading, gaming and Minecraft, mathematics and physics beyond exams, and technology and AI as evolving interests. No invented favourite titles, games or achievements.
- **07 / Direction** — an honest ledger that separates what has been built, what Arthur is learning now, what he wants to build and what he hopes to achieve.
- **08 / The Library** — an interactive archive of five shelves (Games, Fiction, Music, Mathematics, Technology), each with its own drawn illustration and an expandable note that describes the kind of thing on that shelf. No favourite titles or authors are invented.
- **09 / The Logbook** — a scroll-drawn timeline with six dated milestones from the site's Git history and the public AetherRIP repositories, accordion entries and a constellation that lights while an entry is open.
- **10 / Ending** — an armillary plate, a footer constellation, a hidden dream-room door, six social links under **Find me elsewhere** and a back-to-top control.

The primary navigation lists nine sections (Home through Logbook). It stays inline on desktop, compresses below 1400 px and switches to the menu button below 1160 px.

## Motion profiles

The header **Motion** control (or the command palette) selects one of three profiles. The choice is saved in `localStorage` under `arthur-motion-mode`:

| Profile | What it does |
| --- | --- |
| **ECO** | Static atmosphere: no ambient keyframes, no custom cursor, no parallax, only short interaction transitions. |
| **BALANCED** (default) | Lightweight continuous atmosphere: small twinkling/drifting star sparks over the static star map, a breathing moon halo, a static far fog bank plus one small moving fog puff, occasional warm window flicker, subtle constellation line flow and glints, plus desktop-only mouse parallax. Existing project, shelf, timeline and armillary motion runs only while relevant to the viewport. |
| **CINEMATIC** | Richest atmosphere the device allows: four moving fog layers at different speeds and directions, the full static star map plus more drifting star sparks, halo and moon-disc breathing, aurora and light beams, flowing constellation lines and glints, stronger desktop parallax, plus the existing project, blueprint grid, data link, city light and bird effects. |

`prefers-reduced-motion` always wins over the saved profile: ambient and keyframe animation stop, parallax and particles are off, transitions collapse, the custom cursor is disabled and the static background and all content are shown immediately.

### Device-adaptive animation engine

The selected profile sets the **maximum** quality. Device hints and observed frame pace can lower it further. Four internal levels are written to `data-anim-quality` on `<html>`, with two deeper LOW sub-tiers written as `data-anim-strain="true"` and `data-anim-minimal="true"`:

| Internal level | Fog | Static SVG stars / drifting sparks | Windows / constellation | Desktop parallax |
| --- | --- | --- | --- | --- |
| **ULTRA** | 4 moving layers | 58 / 18 | 4 window lights; line flow 9 s + 4 glints | 100% |
| **HIGH** | 3 moving layers | 46 / 14 | 4 window lights; line flow 13 s + 4 glints | 78% |
| **BALANCED** | static far bank + 1 moving puff (30% × 16%) | 32 / 9 | 3 window lights; line flow 19 s + 3 glints | 36% |
| **LOW** | static far bank + 1 moving puff (18% × 12%, 38 s) | 16 / 5 | 2 window lights; line flow 26 s + 2 glints | Off |
| **LOW + strain** | static far bank + 1 moving puff (14% × 10%, 52 s) | 16 / 3 | 1 window light; line flow 34 s + 1 glint | Off |
| **LOW + strain + minimal** | static far bank + 1 moving puff (10% × 7%, 64 s) | 16 / 1 | 1 window light; line flow hidden (static); 1 glint carries constellation activity | Off |

Every tier keeps all five ambient effects: moving fog, twinkling stars, moon breathing glow, occasional window flicker and subtle constellation activity. The deeper tiers use fewer and smaller animated elements and slower cadences instead of removing an effect. In the minimal floor the moon halo still breathes, the moon disc and constellation lines become static, and one tiny glint carries the constellation activity. Aurora and light beams are Cinematic-only and run only at HIGH/ULTRA. Low and Balanced hide the orbit satellite and scroll hint loops.

Profile ceilings are **ECO → LOW**, **BALANCED → BALANCED** and **CINEMATIC → ULTRA**. Reduced motion always selects **LOW** without a probe. A device starts at a level from combined hints (`navigator.deviceMemory`, `navigator.hardwareConcurrency`, viewport size and pixel density, coarse/touch pointer). No single weak hint can force the lowest level; two weak hints or a constrained phone can. Touch caps the level at HIGH for strong flagship phones and tablets, and at BALANCED for other phones, so mobile keeps the atmosphere with fewer particles and fog layers.

After load, a short **1700 ms** `requestAnimationFrame` sample measures frame pace. On very slow devices the burst may last up to **5 seconds** to collect at least **4 frame gaps**; frame gaps up to **1200 ms** are kept, so a 2–5 FPS device is still seen as overloaded. It never runs in ECO, under reduced motion, while the tab is hidden, while the hero is off screen, or while a modal dialog, palette or dream room is open. The probe is a short burst, not a permanent loop. Cadence:

- first sample **1000 ms** after load;
- **9000 ms** between samples when stable;
- **1500 ms** after a drop, strain entry or minimal entry while the device is still slow;
- **4000 ms** after a healthy sample while degraded (to collect the second healthy sample);
- **15000 ms** once settled at LOW, strain or minimal.

It lowers one level when FPS is below **45** or p95 frame time is above **30 ms** (severe: below **30 FPS** or above **50 ms**). At LOW it enters **strain** on the next slow sample, and enters **minimal** if strain is still slow. Recovery needs two healthy samples (**FPS at least 54**, **p95 at most 24 ms**) and a **12-second cooldown** from the last downgrade. Recovery climbs one step at a time: minimal → strain → LOW → BALANCED → HIGH → ULTRA. Healthy samples never reset the cooldown, which prevents rapid quality oscillation. A resize repositions the window lights but keeps the adaptive cap and sub-tier; the cap and sub-tiers reset only on init, profile change or reduced-motion change.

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
- **Small animated elements, static large layers**: the full-screen hero artwork, window overlay images, SVG star map, constellation line art and grade all stay static. Ambient motion uses tiny DOM elements placed over them: `.window-light` spans over the mansion windows, `.hero__star-drift i` sparks for twinkle/drift, `.cglint` sparks for constellation glimmers, and a small fog puff over a static gradient bank. This avoids repainting full-screen rasters each frame.
- **Why it matters here**: profiling in headless Chromium with software rendering showed the JavaScript main thread was not the bottleneck. Animating the full-screen hero image, full-size window overlay images, the whole SVG star layer or whole constellation group collapsed frame pace to roughly 9–27 FPS, while static layers and small elements stayed near 60 FPS. At the minimal floor, renderer main-thread CPU measured about 3–5% on desktop.
- **Pointer work is coalesced** to one frame and uses pointer events, not mouse-move storms. Tilt and pointer light run only on fine pointers and never in ECO, reduced motion or LOW.
- **No canvas and no WebGL / Three.js.** Stars, constellations, project environments and illustrations are inline SVG and CSS transforms/opacity. No animation library and no per-frame JavaScript loop for ambient motion.
- **Ambient animation is CSS-first**: star twinkle/drift, moon halo breathing, fog puffs, window flicker and constellation glimmers/line flow use CSS keyframes on `transform` and `opacity`. No `filter`, `backdrop-filter`, blur or layout-property animation.
- **Adaptive quality tiers**: four levels (`ultra`, `high`, `balanced`, `low`) plus LOW sub-tiers (`strain`, `minimal`) gate particle count, fog size, window lights, constellation glimmers/flow and parallax through `data-anim-quality`, `data-anim-strain` and `data-anim-minimal`. Lower tiers hide extra layers with `display: none` or `animation: none` instead of leaving hidden work running; off-screen window lights are hidden and do not animate.
- **Short frame pacing probe**: one 1700 ms rAF burst (up to 5 s on very slow devices to gather at least 4 frame gaps, keeping gaps up to 1200 ms) after load and on the cadence described in **Device-adaptive animation engine**. It never runs while the hero is off screen, the tab is hidden, in ECO, under reduced motion, or with a modal dialog/palette/dream room open.
- **Parallax is desktop-only and gated**: fine pointer, not ECO/reduced/LOW, hero visible, no modal dialog, no mobile menu. Different layers use different strengths; touch devices, reduced motion, ECO and LOW clear all parallax variables. Hero text has no continuous movement after its staggered entrance.
- **Ambient loops are gated**: hero twinkle, drift, fog, halo, window flicker and constellation effects run only while the hero is visible, in BALANCED or CINEMATIC, with the tab visible and no modal/menu open. They respect the active quality tier and pause when the hero leaves the viewport or the tab is hidden.
- **Interaction-only motion**: project, library, logbook and pointer effects animate only while hovered, focused, open or tapped.
- **Images**: responsive WebP sources with `srcset`/`sizes`, explicit `width`/`height`, below-the-fold `loading="lazy"` and `decoding="async"`. No autoplay video. The hero image is available at 640 / 960 / 1400 px. No autoplay video and no external requests.

## Project structure

```text
index.html                  Page markup, content and inline SVG
assets/
  css/styles.css            Tokens, fonts, layout, motion system, responsive and reduced-motion rules
  fonts/                    Self-hosted WOFF2 fonts (5 files)
  img/                      Illustrations, project art, generated hero, favicon
  js/main.js                Scheduler, motion profiles, adaptive quality, interactions, dialogs, palette, Easter eggs
  js/projects.js            Project dossier copy
tests/
  package.json              Test scripts and Playwright devDependency
  package-lock.json         Exact npm resolution
  living-homepage.mjs       Playwright browser suite
  benchmark.mjs             Reproducible adaptive-quality and frame-pace benchmark
  firefox-smoke.mjs         Firefox cross-browser smoke checks
  README.md                 How to install and run the tests
README.md
.gitignore
```

## Run locally

There is no build step. Serve the folder with any static server:

```bash
python3 -m http.server 4173
```

Then open <http://127.0.0.1:4173/>.

### Run the tests

Playwright is a development-only dependency in `tests/`; the site itself has no dependencies and no build step.

```bash
cd tests
npm install
npx playwright install chromium firefox
npm test              # Chromium browser suite (375 checks)
npm run test:firefox  # Firefox smoke checks (38 checks)
npm run bench         # adaptive quality, frame pace, CPU-throttle and long-session report
# BENCH_GPU=1 npm run bench   # optional: request the host GPU through ANGLE/OpenGL
```

If the browsers are already installed, set `PLAYWRIGHT_BROWSERS_PATH` to that folder. All scripts start their own local static server (or use `BASE` when provided). Details and the simulation caveat are in `tests/README.md`.

## Editing content

- `index.html` — section copy for About, Learning, Interests and Direction, the four Currently defaults, the project card descriptions, five shelf notes, six logbook entries and the footer social links. Comments mark the spots to edit. Logbook dates use `<time datetime="YYYY-MM-DD">`. When adding a section, give it `data-nav-section`, a matching `data-nav-link` in the header, a palette action in `assets/js/main.js` and a link in the hero archive index.
- `assets/js/projects.js` — project dossiers (kicker, lede, text, facts, tags, image and alt text, optional `url` and `links`). Any `https://` link in `links` (or `url` as a fallback) renders a safe external button. AETHER and HORIZON currently have no public links, so they show no button.
- `assets/css/styles.css` — design tokens at the top (`:root`); the motion system and mode gating follow the layout rules.
- `assets/js/main.js` — behaviour. Nothing depends on a framework.

## Performance notes and benchmarks

Two kinds of measurements are reported. All runs used strong synthetic hints (`deviceMemory=8`, `hardwareConcurrency=8`) and waited for the adaptive result before measuring. FPS is the display pace seen by a 2.5-second rAF counter. CPU is renderer main-thread task time from CDP `TaskDuration`; it excludes raster and compositor work in other Chromium processes.

### Simulated software rendering

These use **headless Chromium through Playwright with SwiftShader software rasterization** on a Linux CPU. They are simulated results, **not** physical-device results. Software rasterization is slow at full-hero compositing, so the adaptive probe correctly downgrades and uses the strain/minimal sub-tiers here. The scripts live in `tests/` and are not loaded by the page. SwiftShader pace on this host also varies with CPU load: repeated 2.5-second measurements of the same 1440×900 build ranged from roughly 29 to 60 FPS, and the pre-expansion commit showed the same spread in a side-by-side check. Treat the software FPS figures below as one recorded run (31 December 2026) and compare within the same run, not across machines.

| Desktop 1440×900 (software-rendered) | ECO | BALANCED | CINEMATIC |
| --- | --- | --- | --- |
| Quality, initial → adaptive | low → low | balanced → low + strain + minimal | ultra → low + strain + minimal |
| Probe report (FPS / p95 frame) | — | 28.3 / 50.0 ms | 33.2 / 33.5 ms |
| Measured display pace FPS / p95 | 60.7 / 16.7 ms | 33.8 / 50.0 ms | 39.9 / 50.0 ms |
| Renderer main-thread CPU | 0.8% | 3.6% | 4.0% |
| Infinite ambient animations on hero | 0 | 5 | 5 |
| JS errors / console errors | 0 | 0 | 0 |

| Mobile 390×844 DPR 2, touch (software-rendered) | ECO | BALANCED | CINEMATIC |
| --- | --- | --- | --- |
| Quality, initial → adaptive | low → low | balanced → balanced | high → high |
| Probe report (FPS / p95 frame) | — | 60.0 / 16.8 ms | 58.2 / 16.8 ms |
| Measured display pace FPS / p95 | 60.7 / 16.8 ms | 60.3 / 16.8 ms | 59.9 / 16.7 ms |
| Renderer main-thread CPU | 0.7% | 8.4% | 11.8% |
| Infinite ambient animations on hero | 0 | 16 | 29 |
| JS errors / console errors | 0 | 0 | 0 |

**Reduced motion** (desktop Cinematic + `prefers-reduced-motion: reduce`, software): initial low → final low, 60.5 FPS, 0 ambient animations, 0 errors. The static hero background, moon, halo and all copy remain visible.

**Other viewports (Balanced profile unless noted, software):**

| Viewport | Initial → final | Measured FPS / p95 | Hero ambient animations |
| --- | --- | --- | --- |
| 320×700 DPR 2 touch | balanced → balanced | 60.3 / 16.7 ms | 15 |
| 375×812 DPR 2 touch | balanced → low | 60.3 / 16.7 ms | 11 |
| 768×1024 DPR 2 touch, Cinematic | balanced → low | 60.4 / 16.7 ms | 11 |
| 1366×768 desktop | balanced → low + strain + minimal | 55.2 / 33.4 ms | 5 |
| 1920×1080 desktop | balanced → low + strain + minimal | 21.8 / 83.4 ms | 5 |

The 1920×1080 software run still reports p95 above 30 ms at the minimal floor (21.8 FPS average, probe 23.3 / 50.1 ms). It improves over the strain result before the minimal sub-tier was added, but a full-HD software rasterizer remains a stress case; this is not a claim that every weak GPU holds 60 FPS.

**30-second session (software)** — desktop 1440×900, CINEMATIC profile, through the automatic drop to the minimal floor: JS heap **97.7 MB → 97.7 MB** (0.0 MB growth), DOM **1437 nodes** unchanged, renderer main-thread CPU **3.2%**, horizontal overflow **0**, errors **0**.

**10× CPU throttling (software)** — 480×320 with strong hints and CINEMATIC (starts ULTRA): 10× CDP CPU throttle produced a slow probe (**29.7 FPS / 50.1 ms p95**) and a drop to HIGH. After throttling was removed, two healthy samples restored ULTRA with a probe of **60.0 FPS / 16.8 ms p95**; total cycle time was about 26 seconds.

### Physical laptop GPU and Firefox

**Physical laptop GPU:** tested on the host laptop's **NVIDIA GeForce GTX 1050 3 GB Max-Q** (driver 580.196.11, Linux X11), with headless Chromium requesting the real GPU through ANGLE/OpenGL (`BENCH_GPU=1 npm run bench`; WebGL renderer reported `ANGLE (NVIDIA Corporation, NVIDIA GeForce GTX 1050/PCIe/SSE2, OpenGL 4.5.0)`). These are physical laptop GPU measurements; the mobile cases are responsive/touch emulation on the same laptop, not physical phones.

| Physical laptop GPU (Chromium + ANGLE/OpenGL) | Initial → final | Probe FPS / p95 | Measured FPS / p95 |
| --- | --- | --- | --- |
| Desktop 1440×900 BALANCED | balanced → balanced | 60.0 / 16.7 ms | 60.1 / 16.7 ms |
| Desktop 1440×900 CINEMATIC | ultra → ultra | 60.0 / 16.8 ms | 60.1 / 16.7 ms |
| Desktop 1440×900 ECO | low → low | — | 60.8 / 16.7 ms |
| Desktop reduced motion | low → low | — | 60.7 / 16.7 ms |
| Mobile 390×844 DPR 2 touch, CINEMATIC | high → high | 60.0 / 16.7 ms | 60.2 / 16.8 ms |
| Mobile 390×844 DPR 2 touch, BALANCED | balanced → balanced | 60.0 / 16.7 ms | 60.1 / 16.7 ms |
| Tablet 768×1024 DPR 2 touch, CINEMATIC | balanced → balanced | 60.0 / 16.8 ms | 60.4 / 16.8 ms |
| Desktop 1366×768 BALANCED | balanced → balanced | 60.0 / 16.8 ms | 60.1 / 16.7 ms |
| Desktop 1920×1080 BALANCED | balanced → balanced | 60.0 / 16.7 ms | 60.3 / 16.8 ms |

On the real GPU, healthy frame pace kept BALANCED at 18 hero animations, CINEMATIC at 39 and mobile CINEMATIC at 29, with no unnecessary downgrade. At 480×320 under 10× CPU throttle, ULTRA dropped to HIGH on a slow probe (44.9 FPS / 33.4 ms p95) and restored to ULTRA after about 26 seconds (60.0 / 16.7 ms). The 30-second CINEMATIC session stayed at ULTRA: heap 97.7 → 97.7 MB (0 growth), 1437 nodes unchanged, renderer main-thread CPU 14.6%, overflow 0, errors 0.

**Firefox:** Playwright Firefox 132 headless on the same Linux runner (software rendering) passed **38 smoke checks**: desktop load and ambient effects, adaptive downgrade from balanced/ultra to the minimal floor, all five ambient effects at the floor, mobile layout without overflow, mobile menu navigation, profile persistence, palette, library, dossier, reduced motion (static, 0 running hero animations), hidden-tab pause, off-screen pause/resume, no console errors and no failed requests. Headless Firefox uses software rendering here, so its FPS is simulated: on the latest run at the minimal floor it measured **39.0 FPS** after a balanced start (probe 9.4 FPS → minimal) and **49.9 FPS** after a Cinematic start (probe 9.6 FPS → minimal), both above 30 FPS and both varying with host load. This Firefox run also exposed a real weakness in the probe: very slow frame gaps were discarded, so an extremely slow renderer could avoid downgrading. The probe now accepts gaps up to 1200 ms and waits up to 5 s to collect at least 4 gaps.

ECO has no keyframe animations. Reduced motion disables all keyframes and immediately reveals a static background. In BALANCED, star twinkle/drift, moon halo, simplified fog, window flicker and subtle constellation glimmers run continuously while the hero is visible. CINEMATIC adds more stars, drift sparks, fog layers, aurora, beams and flowing constellation lines, but never exceeds the device/reduced-motion limit. In the minimal floor, one star, one window light, one constellation glint, one tiny fog puff and the moon halo remain; the constellation lines are static.

## Validation

- **Chromium Playwright suite:** **375 checks passed, 0 failed** via `tests/living-homepage.mjs` (`cd tests && npm test`). It covers static structure and accessibility (including the new About, Learning, Interests and Direction sections and the nine-link navigation), the CSS/JS performance audit, no-JS fallback, entrance, all motion profiles, cursor behavior, adaptive starting levels, quality-gated layers (LOW / BALANCED / HIGH / ULTRA / strain / minimal), parallax/touch/reduced motion, visible ambient motion, adaptive downgrade through strain and minimal, lifecycle pauses, interactions, dialogs, palette, dream room, mobile menu, 320/375/390/768/1366/1920 viewports, asset loading, ECO idle rAF, a 30-second session, and 10× CPU throttling with quality downgrade and restoration.
- **Firefox smoke:** **38 checks passed, 0 failed** via `tests/firefox-smoke.mjs` (`cd tests && npm run test:firefox`), on Playwright Firefox 132 headless.
- **Benchmarks:** `tests/benchmark.mjs` (`cd tests && npm run bench`) records software-rendered results by default; `BENCH_GPU=1 npm run bench` requests the host GPU and prints the WebGL renderer. It records initial/final quality, probe and measured FPS, renderer main-thread CPU, hero animation counts, heap/node stability and the throttle cycle.
- **Static checks:** JavaScript syntax checks for `assets/js/main.js`, `assets/js/projects.js`, `tests/living-homepage.mjs`, `tests/benchmark.mjs` and `tests/firefox-smoke.mjs`; CSS brace and parenthesis balance; HTML parse with no duplicate IDs, no missing local asset/anchor references and no root-relative asset paths (all asset URLs are relative, so GitHub Pages under `/arthur-exe/` resolves correctly); `git diff --check` clean. No external HTML/CSS validator was installed.
- **Visual review:** screenshots in `.backup/art-review/`: `living-{desktop,mobile}-{eco,balanced,cinematic}.png` (initial profile quality, 1850 ms), `living-{desktop,mobile}-adaptive-{low,strain,minimal,reduced}.png` (adaptive tiers and reduced motion), with matching `-preview.jpg` files, plus `personal-*` viewport screenshots of the About, Learning, Interests and Direction sections and the mobile menu (desktop 1440×900, mobile 390×844 DPR 2). The new sections were inspected at desktop and mobile widths, and the header and page showed no horizontal overflow at 320–1440 px. The tier screenshots were inspected visually, and motion sampling confirmed changing transforms/opacity for star, fog, window light, glint and halo at LOW, strain and minimal, with no visual change under reduced motion.
- **Not covered:** physical phones or tablets, Safari, real mobile network conditions, Windows/macOS browsers, or physical-device battery/thermal behavior. Software-rendered FPS figures are simulated; the laptop GPU results are physical for the host GPU, while its phone/tablet sizes are emulation.

## Deployment

Hosted with GitHub Pages from the `main` branch, repository root, at <https://aetherrip.github.io/arthur-exe/>. No workflow or build step is needed. The earlier restoration and animation overhaul is on `main`. The personal identity, learning, interests and direction expansion is prepared on the `feat/original-restoration` branch for review.

## Credits and licences

- **Typefaces:** Libre Baskerville, DM Sans and IBM Plex Mono, self-hosted from `assets/fonts/` and distributed under the [SIL Open Font License 1.1](https://openfontlicense.org/).
- **Illustrations, icons and code:** part of this project and stored locally in `assets/img/`, `assets/css/` and `assets/js/`. The site makes no third-party requests and uses no trackers.

## Content notes and status

The site no longer uses bracketed content placeholders.

- **Personal content** in About, Learning, Interests and Direction comes from the identity brief supplied on 31 December 2026. It states only public-safe facts: no surname, age, location, school, grades, private records, credentials or server details are published. Edit the copy in `index.html` as interests and plans change.
- **AETHER** has no public repository or build yet, so its card and dossier use only the confirmed personal-project description. Add verified details and links in `assets/js/projects.js` when they are public.
- **AETRIX** copy, facts and links come from `github.com/AetherRIP/Aetrix_V5.5` and the public app at <https://aetrix.pages.dev/> (checked 31 December 2026). The site states clearly that it is pre-release, live AI marking is unverified and no marking-accuracy figure is claimed.
- **HORIZON** has no public repository or server address to publish. Its copy stays with the confirmed community direction and does not claim the server is open.
- **Currently** defaults are editable; use Edit on any row to keep a private draft in that browser. The Playing and Reading rows state interests only, not a specific current game or book.
- **Interests** deliberately lists no favourite books, authors, games or achievements; add titles only when you want to publish them.
- **Logbook** entries use verified dates from this site's Git history and public repository metadata (12 Oct 2026, 3 Nov 2026, 9 Dec 2026, 28 Dec 2026 and 29 Dec 2026). There is no verified public date for HORIZON, so it has no timeline entry yet.
- **Spotify** keeps the supplied short URL. On 29 December 2026 it resolved to an `open.spotify.com` profile link; all six social URLs returned HTTP 200 during the check. If you later want the long destination instead of the short link, replace it in the footer.

