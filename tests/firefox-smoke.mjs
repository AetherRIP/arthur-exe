#!/usr/bin/env node
/*
 * ARTHUR.EXE — Firefox smoke check.
 *
 * Cross-browser check of layout, motion, adaptive quality, reduced motion,
 * interactions and pausing. Firefox on a headless Linux runner usually uses
 * software rendering, so frame-rate figures are simulated, not physical.
 * Serves the repository on 127.0.0.1 unless BASE is set.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { firefox } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon'
};
let server = null;
let BASE = process.env.BASE || '';
if (!BASE) {
  server = http.createServer((req, res) => {
    try {
      const p = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      const rel = p === '/' ? 'index.html' : p.replace(/^\/+/, '');
      const file = path.resolve(ROOT, rel);
      if (!file.startsWith(ROOT + path.sep) && file !== ROOT) { res.writeHead(403); res.end(); return; }
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(file).pipe(res);
    } catch (err) { res.writeHead(500); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  BASE = 'http://127.0.0.1:' + server.address().port + '/';
}

const browser = await firefox.launch({ headless: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const st = (page) => page.evaluate(() => window.ARTHUR_DREAMSCAPE ? window.ARTHUR_DREAMSCAPE.getState() : null);
let pass = 0, fail = 0;
const failures = [];
function ok(name, cond, extra) {
  if (cond) { pass++; return; }
  fail++;
  const suffix = extra !== undefined ? ' => ' + JSON.stringify(extra) : '';
  failures.push(name + suffix);
  console.log('FAIL:', name + suffix);
}

async function open(opts = {}) {
  const { mode = 'balanced', w = 1440, h = 900, dpr = 1, touch = false, reduced = false, mem = 8, cores = 8 } = opts;
  const ctx = await browser.newContext({
    viewport: { width: w, height: h }, deviceScaleFactor: dpr,
    hasTouch: touch, reducedMotion: reduced ? 'reduce' : 'no-preference'
  });
  await ctx.addInitScript(({ mode, mem, cores }) => {
    try { Object.defineProperty(navigator, 'deviceMemory', { get: () => mem, configurable: true }); } catch (err) {}
    try { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => cores, configurable: true }); } catch (err) {}
    try { sessionStorage.setItem('arthur-entered', '1'); localStorage.setItem('arthur-motion-mode', mode); } catch (err) {}
  }, { mode, mem, cores });
  const page = await ctx.newPage();
  const errs = [], bad = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  page.on('requestfailed', (r) => bad.push('FAILED ' + r.url()));
  await page.goto(BASE, { waitUntil: 'load' });
  return { ctx, page, errs, bad };
}

function animNames(page) {
  return page.evaluate(() => {
    const out = {};
    for (const el of document.querySelectorAll('.hero *')) {
      for (const a of el.getAnimations()) {
        if (a.animationName && a.playState === 'running' && a.effect.getTiming().iterations === Infinity) {
          out[a.animationName] = (out[a.animationName] || 0) + 1;
        }
      }
    }
    return out;
  });
}
function countRunning(page) {
  return page.evaluate(() => {
    let n = 0;
    for (const el of document.querySelectorAll('.hero *')) {
      for (const a of el.getAnimations()) {
        if (a.animationName && a.playState === 'running' && a.effect.getTiming().iterations === Infinity) n += 1;
      }
    }
    return n;
  });
}
async function waitFinal(page, max = 22000) {
  const t = Date.now();
  let s = await st(page);
  while (Date.now() - t < max) {
    s = await st(page);
    if (s.qualityPerf && !s.qualityProbeActive) {
      const healthy = s.qualityPerf.fps >= 54 && s.qualityPerf.p95 <= 24;
      if (healthy || s.qualityMinimal) return s;
    }
    await wait(250);
  }
  return s;
}
function hasAllEffects(names) {
  const keys = Object.keys(names);
  return names.driftStarFloat > 0 &&
    keys.some((k) => /^windowFlicker/.test(k)) &&
    keys.some((k) => /^fogDrift/.test(k)) &&
    (names.moonHaloBreath > 0 || names.moonHaloBreathSoft > 0 || names.moonHaloBreathStrain > 0) &&
    (names.cstarGlimmer > 0 || names.constellationFlow > 0);
}

console.log('BASE', BASE);
console.log('Browser: Playwright Firefox', browser.version(), '(headless; software rendering on this runner)');

/* Desktop Balanced */
{
  const { ctx, page, errs, bad } = await open({ mode: 'balanced' });
  await wait(400);
  const start = await st(page);
  ok('firefox balanced: starts balanced', start && start.quality === 'balanced', start && start.quality);
  const final = await waitFinal(page);
  const names = await animNames(page);
  const fps = await page.evaluate(() => new Promise((resolve) => {
    let n = 0; const s = performance.now();
    function t(now) { n += 1; if (now - s < 1500) requestAnimationFrame(t); else resolve(Math.round(n / ((now - s) / 1000) * 10) / 10); }
    requestAnimationFrame(t);
  }));
  ok('firefox balanced: frame probe recorded', !!final.qualityPerf && final.qualityPerf.frames >= 8, final.qualityPerf);
  ok('firefox balanced: adaptive quality is valid', ['balanced', 'low'].includes(final.quality), final.quality);
  ok('firefox balanced: all five ambient effects remain', hasAllEffects(names), names);
  ok('firefox balanced: no page or console errors', errs.length === 0, errs);
  ok('firefox balanced: no failed requests', bad.length === 0, bad);
  console.log('firefox balanced:', JSON.stringify({ initial: start.quality, final: final.quality + (final.qualityStrain ? ' + strain' : '') + (final.qualityMinimal ? ' + minimal' : ''), fps, probe: final.qualityPerf, animations: names }));
  await ctx.close();
}

/* Desktop Cinematic */
{
  const { ctx, page, errs, bad } = await open({ mode: 'cinematic' });
  await wait(400);
  const start = await st(page);
  ok('firefox cinematic: starts ultra', start && start.quality === 'ultra', start && start.quality);
  const final = await waitFinal(page);
  const names = await animNames(page);
  const fps = await page.evaluate(() => new Promise((resolve) => {
    let n = 0; const s = performance.now();
    function t(now) { n += 1; if (now - s < 1500) requestAnimationFrame(t); else resolve(Math.round(n / ((now - s) / 1000) * 10) / 10); }
    requestAnimationFrame(t);
  }));
  ok('firefox cinematic: frame probe recorded', !!final.qualityPerf && final.qualityPerf.frames >= 8, final.qualityPerf);
  ok('firefox cinematic: adaptive quality is valid', ['ultra', 'high', 'balanced', 'low'].includes(final.quality), final.quality);
  ok('firefox cinematic: star, window, fog, moon and constellation motion present', hasAllEffects(names), names);
  ok('firefox cinematic: no page or console errors', errs.length === 0, errs);
  ok('firefox cinematic: no failed requests', bad.length === 0, bad);
  console.log('firefox cinematic:', JSON.stringify({ initial: start.quality, final: final.quality + (final.qualityStrain ? ' + strain' : '') + (final.qualityMinimal ? ' + minimal' : ''), fps, probe: final.qualityPerf, animations: names }));
  await ctx.close();
}

/* Mobile layout and menu */
{
  const { ctx, page, errs, bad } = await open({ mode: 'balanced', w: 390, h: 844, dpr: 2, touch: true });
  await wait(500);
  const m = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    titleFits: document.querySelector('.hero__title').getBoundingClientRect().right <= innerWidth + 1,
    toggle: getComputedStyle(document.querySelector('.nav-toggle')).display,
    animations: Object.keys([...document.querySelectorAll('.hero *')].reduce((o, el) => { el.getAnimations().forEach((a) => { if (a.animationName && a.playState === 'running' && a.effect.getTiming().iterations === Infinity) o[a.animationName] = 1; }); return o; }, {})).length
  }));
  ok('firefox mobile: no horizontal overflow', m.overflow <= 0, m.overflow);
  ok('firefox mobile: hero title fits', m.titleFits, m.titleFits);
  ok('firefox mobile: menu toggle is visible', m.toggle !== 'none', m.toggle);
  ok('firefox mobile: ambient motion is active', m.animations >= 5, m.animations);
  await page.click('.nav-toggle');
  await wait(250);
  const menu = await page.evaluate(() => ({ expanded: document.querySelector('.nav-toggle').getAttribute('aria-expanded'), open: document.documentElement.classList.contains('menu-open') }));
  ok('firefox mobile: menu opens', menu.expanded === 'true' && menu.open, menu);
  await page.click('.nav__link[href="#library"]');
  await wait(950);
  const near = await page.evaluate(() => Math.abs(document.getElementById('library').getBoundingClientRect().top) < 240);
  ok('firefox mobile: menu link navigates and closes', near && await page.evaluate(() => !document.documentElement.classList.contains('menu-open') && location.hash === '#library'));
  ok('firefox mobile: no page or console errors', errs.length === 0, errs);
  ok('firefox mobile: no failed requests', bad.length === 0, bad);
  await ctx.close();
}

/* Reduced motion */
{
  const { ctx, page, errs } = await open({ mode: 'cinematic', reduced: true });
  await wait(700);
  const r = await page.evaluate(() => {
    const s = window.ARTHUR_DREAMSCAPE.getState();
    let n = 0;
    for (const el of document.querySelectorAll('.hero *')) {
      for (const a of el.getAnimations()) { if (a.animationName && a.playState === 'running') n += 1; }
    }
    return {
      s, n,
      titleOpacity: parseFloat(getComputedStyle(document.querySelector('.hero__title')).opacity),
      imageOpacity: parseFloat(getComputedStyle(document.querySelector('.hero__image')).opacity),
      flow: getComputedStyle(document.querySelector('.constellation-flow')).display,
      halo: getComputedStyle(document.querySelector('.hero__moon-halo')).animationName
    };
  });
  ok('firefox reduced: state is reduced and low', r.s.reduced === true && r.s.quality === 'low', r.s);
  ok('firefox reduced: no running hero animations', r.n === 0, r.n);
  ok('firefox reduced: static background and copy are visible', r.titleOpacity === 1 && r.imageOpacity === 1 && r.flow === 'none' && r.halo === 'none', r);
  ok('firefox reduced: no page or console errors', errs.length === 0, errs);
  await ctx.close();
}

/* Profile persistence, palette, library, dossier */
{
  const { ctx, page, errs, bad } = await open({ mode: 'balanced' });
  await wait(500);
  await page.click('[data-motion-toggle]');
  await wait(200);
  ok('firefox interactions: motion panel opens', await page.evaluate(() => !document.getElementById('motion-panel').hidden));
  await page.check('[data-motion-option][value="cinematic"]');
  await wait(450);
  ok('firefox interactions: profile switches and persists', await page.evaluate(() => document.documentElement.dataset.motion === 'cinematic' && localStorage.getItem('arthur-motion-mode') === 'cinematic'));
  await page.keyboard.press('Escape');
  await wait(150);
  await page.keyboard.press('Control+k');
  await wait(250);
  ok('firefox interactions: palette opens', await page.evaluate(() => document.getElementById('command-palette').open));
  await page.fill('#palette-input', 'library');
  await wait(200);
  await page.keyboard.press('Enter');
  await wait(900);
  const pstate = await page.evaluate(() => ({ open: document.getElementById('command-palette').open, hash: location.hash, near: Math.abs(document.getElementById('library').getBoundingClientRect().top) < 240 }));
  ok('firefox interactions: palette action navigates and closes', !pstate.open && pstate.hash === '#library' && pstate.near, pstate);
  await page.click('.archive-tile--games');
  await wait(600);
  ok('firefox interactions: library shelf opens', await page.evaluate(() => document.querySelector('.archive-tile--games').classList.contains('is-open')));
  await page.evaluate(() => window.scrollTo(0, document.getElementById('projects').offsetTop + 120));
  await wait(500);
  await page.click('[data-dossier="aether"]');
  await wait(450);
  ok('firefox interactions: dossier opens', await page.evaluate(() => document.getElementById('project-dialog').open));
  await page.keyboard.press('Escape');
  await wait(350);
  ok('firefox interactions: dossier closes with Escape', await page.evaluate(() => !document.getElementById('project-dialog').open));
  ok('firefox interactions: no page or console errors', errs.length === 0, errs);
  ok('firefox interactions: no failed requests', bad.length === 0, bad);
  await ctx.close();
}

/* Hidden tab and off-screen pause */
{
  const { ctx, page, errs } = await open({ mode: 'cinematic' });
  await wait(500);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await wait(180);
  const hid = await page.evaluate(() => ({
    tabVisible: window.ARTHUR_DREAMSCAPE.getState().tabVisible,
    probe: window.ARTHUR_DREAMSCAPE.getState().qualityProbeActive,
    cls: document.documentElement.classList.contains('is-tab-hidden'),
    fog: getComputedStyle(document.querySelector('.hero__fog--near')).animationPlayState,
    light: getComputedStyle(document.querySelector('.window-light--a1')).animationPlayState
  }));
  ok('firefox visibility: hidden state stops probe and pauses motion', hid.tabVisible === false && hid.probe === false && hid.cls === true && hid.fog === 'paused' && hid.light === 'paused', hid);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await wait(250);
  const shown = await page.evaluate(() => ({
    tabVisible: window.ARTHUR_DREAMSCAPE.getState().tabVisible,
    fog: getComputedStyle(document.querySelector('.hero__fog--near')).animationPlayState,
    light: getComputedStyle(document.querySelector('.window-light--a1')).animationPlayState
  }));
  ok('firefox visibility: visible state resumes motion', shown.tabVisible === true && shown.fog === 'running' && shown.light === 'running', shown);

  await page.evaluate(() => window.scrollTo(0, document.getElementById('projects').offsetTop + 200));
  await wait(950);
  const off = await page.evaluate(() => ({ heroVisible: window.ARTHUR_DREAMSCAPE.getState().heroVisible, probe: window.ARTHUR_DREAMSCAPE.getState().qualityProbeActive }));
  const offCount = await countRunning(page);
  ok('firefox off-screen: hero pauses animations and probe', off.heroVisible === false && offCount === 0 && off.probe === false, { ...off, count: offCount });
  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(850);
  const on = await page.evaluate(() => ({ heroVisible: window.ARTHUR_DREAMSCAPE.getState().heroVisible }));
  const onCount = await countRunning(page);
  ok('firefox off-screen: hero resumes when visible', on.heroVisible === true && onCount > 0, { ...on, count: onCount });
  ok('firefox lifecycle: no page or console errors', errs.length === 0, errs);
  await ctx.close();
}

console.log('\n=== FIREFOX SMOKE ===');
console.log('PASS:', pass, 'FAIL:', fail);
if (failures.length) { console.log('FAILURES:'); failures.forEach((f) => console.log(' -', f)); }
await browser.close();
if (server) await new Promise((r) => server.close(r));
process.exit(fail ? 1 : 0);
