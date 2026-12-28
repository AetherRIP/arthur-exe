# ARTHUR.EXE

> A personal archive — things I build, things I enjoy, and everything in between.

ARTHUR.EXE is a single-page personal website: a gothic, celestial "midnight observatory" written in plain HTML, CSS and JavaScript. There is no build step and no external dependency. Every font, illustration and script is served from this repository.

## Sections

- **Hero** — multi-layer night scene with an animated celestial chart, a depth starfield, layered moonlight and fog, a staggered title entrance and an index of the archive.
- **02 / Currently** — a small snapshot panel, left ready for real notes (`[Add …]` placeholders).
- **03 / The Projects** — AETHER, AETRIX and HORIZON cards, each with its own instrument-style effects that start on hover, focus or tap, plus an in-page dossier dialog.
- **04 / The Library** — five shelf tiles (Games, Fiction, Music, Mathematics, Technology) with SVG glyphs that draw when a note opens. Notes are placeholders.
- **05 / The Logbook** — a scroll-drawn timeline, smooth accordion entries, a constellation that lights while an entry is open, and two template entries.
- **Footer** — an interactive armillary plate with pointer-driven rings and a short align sequence, a status card and social slots left pending.

## Motion and interaction

All animation is custom CSS, SVG and canvas — no libraries.

### Motion profiles

The header has a **Motion** control with three profiles, saved in `localStorage` under `arthur-motion-mode`:

| Profile | What it does |
| --- | --- |
| **ECO** | Static sky and chart. No canvas, no parallax, no custom cursor, only light transitions. |
| **BALANCED** (default) | 26 stars (20 on narrow screens) updated and drawn at 30 FPS, two subtle hero loops (moon glow and far fog), interactive project and library effects. |
| **CINEMATIC** | 38 stars (28 on narrow screens), more atmosphere (window flicker, light shafts, near fog), deeper pointer parallax and richer interactive sequences. |

`prefers-reduced-motion` always takes priority over the saved profile: motion stops and the static scene is shown.

### Interactions

- **Hero:** pointer depth, spotlight and star connections on desktop; clicking or tapping the moon pulses the moonlight; meteors occur at intervals.
- **Projects:** AETHER shows an orbital system, AETRIX a scanning interface with data links and node pings, HORIZON skyline lighting and horizon changes. Effects run only while hovered, focused or tapped (tap once on touch, tap again to stop).
- **Library:** opening a tile pins its note and plays a short SVG drawing sequence; icon gestures happen on hover or when opened.
- **Logbook:** the timeline rail draws as you scroll, entries appear in sequence, and opening an entry animates its height and lights the constellation.
- **Footer:** moving the pointer over the armillary plate tilts its rings; clicking or tapping aligns them for a short sequence.
- **Dossiers:** project dialogs open with staggered content, load their illustration on demand, swap with the Next control and close smoothly.
- **Easter eggs:** type `moon` or `arthur`, click the brand star five times, or use the moon button.
- **No JavaScript:** all content stays visible and the motion control is hidden.

### Rendering notes

- One shared pointer loop settles and then stops; pointer movement is read at most once per frame.
- One scroll engine handles the header, progress bar, timeline and parallax; section geometry is cached and refreshed on resize, font load and mode changes.
- The starfield throttles both its update and its draw to 30 FPS, uses pre-rendered sprites and a capped backing resolution, and stops completely when the hero is off-screen, the tab is hidden, a dialog or menu is open, or Eco / reduced motion is active.
- CSS animation is limited to transform and opacity; idle loops exist only for the subtle hero atmosphere. Project, library, logbook, footer and pointer effects run only during interaction.

## Project structure

```text
index.html                  Page markup, content and inline SVG icons
assets/
  css/styles.css            Styles: design tokens, layout and the motion system (section 11)
  fonts/                    Self-hosted WOFF2 fonts (5 files)
  img/                      Illustrations, project art, favicon
  js/main.js                Motion, navigation, dialog, progress, Easter eggs
  js/projects.js            Project dossier copy
README.md
.gitignore
```

## Run locally

There is no build step. Serve the folder with any static server, for example:

```bash
python3 -m http.server 4173
```

Then open <http://127.0.0.1:4173/>.

## Editing content

- `index.html` — section copy and placeholder rows. Placeholders look like `[Add project]`, `[Add book]` or `[Add profile URL]`. Comments mark the spots to edit.
- `assets/js/projects.js` — project dossiers (description, facts, image, optional `url`). A "Visit project" button appears only when `url` is set.
- `assets/css/styles.css` — design tokens at the top (`:root`); the midnight observatory motion system starts at section 11 (profiles, interactions, reduced-motion rules).
- `assets/js/main.js` — behaviour. Nothing in the page depends on a framework.

## Deployment

Hosted with GitHub Pages from the `main` branch, repository root, at <https://aetherrip.github.io/arthur-exe/>. No workflow or build step is needed.

## Credits and licences

- **Typefaces:** Libre Baskerville, DM Sans and IBM Plex Mono, self-hosted from `assets/fonts/` and distributed under the [SIL Open Font License 1.1](https://openfontlicense.org/).
- **Illustrations, icons and code:** part of this project and stored locally in `assets/img/`, `assets/css/` and `assets/js/`. The site makes no third-party requests and uses no trackers.

## Status

Placeholders marked with `[brackets]` are waiting for the owner's real information. They are shown as editable placeholders, not as completed facts.
