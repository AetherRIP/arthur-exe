# ARTHUR.EXE

> A personal archive — things I build, things I enjoy, and everything in between.

ARTHUR.EXE is a single-page personal website: a gothic, celestial "midnight archive" written in plain HTML, CSS and JavaScript. There is no build step and no external dependency. Every font, illustration and script is served from this repository.

## Sections

- **Hero** — multi-layer night scene with a depth starfield, drifting fog, moon glow, flickering window light, staggered title entrance and an index of the archive.
- **02 / Currently** — a small snapshot panel, left ready for real notes (`[Add …]` placeholders).
- **03 / The Projects** — AETHER, AETRIX and HORIZON cards, each with its own animated identity and an in-page dossier dialog.
- **04 / The Library** — five shelf tiles (Games, Fiction, Music, Mathematics, Technology) with animated icons and notes left as placeholders.
- **05 / The Logbook** — journal illustration, rain and constellation details, and two template entries.
- **Footer** — armillary illustration, orbit rings, a status card and social slots left pending.

## Motion and interaction

All animation is custom CSS, SVG and canvas — no libraries.

- Scroll-driven reveals, masked image curtains, staggered cards and section "scenes".
- 3D tilt on project and library cards, magnetic buttons, a custom desktop cursor and a pointer spotlight in the hero.
- Smooth in-page scrolling, a header reading-progress bar and a floating progress orb.
- Project dossiers open, close and swap with transitions; the logbook accordion expands and switches smoothly.
- Small Easter eggs in the hero: the moon button, typing `moon` or `arthur`, and clicking the brand star five times.
- `prefers-reduced-motion` turns motion off, and the site works with JavaScript disabled.
- Off-screen and hidden-tab animations pause; the canvas renders at a reduced rate and resolution; mobile hides the heavier effects.

## Project structure

```text
index.html                  Page markup, content and inline SVG icons
assets/
  css/styles.css            Styles: design tokens, layout and the cinematic layer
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
- `assets/css/styles.css` — design tokens at the top (`:root`); the cinematic layer starts at section 11.
- `assets/js/main.js` — behaviour. Nothing in the page depends on a framework.

## Deployment

Hosted with GitHub Pages from the `main` branch, repository root, at <https://aetherrip.github.io/arthur-exe/>. No workflow or build step is needed.

## Credits and licences

- **Typefaces:** Libre Baskerville, DM Sans and IBM Plex Mono, self-hosted from `assets/fonts/` and distributed under the [SIL Open Font License 1.1](https://openfontlicense.org/).
- **Illustrations, icons and code:** part of this project and stored locally in `assets/img/`, `assets/css/` and `assets/js/`. The site makes no third-party requests and uses no trackers.

## Status

Placeholders marked with `[brackets]` are waiting for the owner's real information. They are shown as editable placeholders, not as completed facts.
