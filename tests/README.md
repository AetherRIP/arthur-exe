# Browser tests and benchmark

This folder contains the Playwright tests for the living ARTHUR.EXE homepage. It is separate from the site: nothing in `tests/` is shipped or loaded by `index.html`.

## Setup

Playwright is the only development dependency. It is not needed to run or deploy the site.

```bash
cd tests
npm install
npx playwright install chromium firefox
```

If the browsers are already installed elsewhere, set `PLAYWRIGHT_BROWSERS_PATH` to that folder instead of downloading them again.

## Run

All scripts serve the repository on `127.0.0.1` at an ephemeral port, so no separate web server is needed. To test another server, set `BASE`, for example `BASE=https://example.test/ npm test`.

```bash
cd tests
npm test              # Chromium suite, 370 checks, exits non-zero on any failed check
npm run test:firefox  # Firefox smoke checks, 38 checks
npm run bench         # adaptive quality, frame pace, CPU-throttle and long-session report
BENCH_GPU=1 npm run bench   # optional: ask Chromium for the host GPU via ANGLE/OpenGL
```

- `living-homepage.mjs` covers static structure and accessibility, the CSS/JS performance audit, no-JS fallback, entrance, motion profiles, adaptive starting levels, quality-gated layers (LOW / BALANCED / HIGH / ULTRA / strain / minimal), parallax, touch, reduced motion, visible ambient motion, adaptive downgrade through strain and minimal, lifecycle pauses, dialogs and palette, library, logbook, currently, dream room, mobile menu, viewports 320 / 375 / 390 / 768 / 1366 / 1920, asset loading, a 30-second session, and 10x CPU throttling with quality restoration.
- `firefox-smoke.mjs` covers Firefox load, desktop and mobile layout, ambient effects, adaptive downgrade to the minimal floor, menu navigation, profile persistence, palette, library, dossier, reduced motion, hidden-tab pause, off-screen pause/resume, and failed requests.
- `benchmark.mjs` prints one JSON line per scenario and a final summary. It covers desktop ECO / BALANCED / CINEMATIC, reduced motion, mobile ECO / BALANCED / CINEMATIC, phone and tablet viewports, 10x CPU throttling, and a 30-second session. Adaptive quality has two deeper LOW sub-tiers: `data-anim-strain` (3 stars, 1 window light, 1 glint, 1 small fog puff, slow line flow, soft halo) and `data-anim-minimal` (1 star, 1 window light, 1 glint, smallest fog puff, static line flow, soft halo). Both keep moving fog, twinkling stars, moon glow, window flicker and constellation activity. The script prints the WebGL renderer and whether GPU mode was requested.

## Simulated versus physical results

- **Default (`npm run bench`, `npm test`):** headless Chromium on a Linux runner without GPU flags uses **SwiftShader software rasterization** (the benchmark prints the renderer). These frame rates are simulated and do not prove performance on physical devices. Renderer main-thread CPU from CDP excludes raster and compositor work in other Chromium processes.
- **`BENCH_GPU=1`:** asks Chromium for the host GPU through ANGLE/OpenGL and prints the actual WebGL renderer. On the test laptop this used the physical NVIDIA GeForce GTX 1050. Mobile widths and touch are still browser emulation, not physical phones.
- **Firefox:** Playwright Firefox headless on a Linux runner usually uses software rendering; its 38 checks are functional and layout validation, not physical-device performance.
- The probe, device-hint and CSS checks are deterministic. Frame-rate numbers vary with machine load. Synthetic device hints (`navigator.deviceMemory`, `navigator.hardwareConcurrency`), touch and reduced motion are set per browser context with `addInitScript` / context options.

## Files

```text
tests/
  package.json          scripts and the Playwright devDependency
  package-lock.json     exact npm resolution
  living-homepage.mjs   Chromium browser suite
  firefox-smoke.mjs     Firefox cross-browser smoke checks
  benchmark.mjs         reproducible benchmark report
  README.md             this file
```

`node_modules/` is ignored by the root `.gitignore`.
