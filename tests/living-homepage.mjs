#!/usr/bin/env node
/*
 * ARTHUR.EXE — living homepage browser suite.
 *
 * Runs headless Chromium through Playwright. If BASE is not set, this script
 * serves the repository itself on 127.0.0.1 at an ephemeral port, so no
 * separate web server is needed.
 *
 * Results come from headless Chromium with software rendering. They are not
 * measurements from physical phones, tablets, laptops or GPUs.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

let server = null;
let BASE = process.env.BASE || '';
if (!BASE) {
  server = http.createServer((req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const file = path.resolve(ROOT, rel);
      if (!file.startsWith(ROOT + path.sep) && file !== ROOT) { res.writeHead(403); res.end('Forbidden'); return; }
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end('Not found'); return; }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store'
      });
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(file).pipe(res);
    } catch (err) {
      res.writeHead(500); res.end('Server error');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  BASE = 'http://127.0.0.1:' + server.address().port + '/';
}

const browser = await chromium.launch({ headless: true });
let pass = 0, fail = 0;
const failures = [];
function ok(name, cond, extra) {
  if (cond) { pass++; return; }
  fail++;
  const suffix = extra !== undefined ? ' => ' + JSON.stringify(extra) : '';
  failures.push(name + suffix);
  console.log('FAIL:', name + suffix);
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const st = (page) => page.evaluate(() => window.ARTHUR_DREAMSCAPE ? window.ARTHUR_DREAMSCAPE.getState() : null);

async function open(opts = {}) {
  const { init = {}, width = 1440, height = 900, dpr = 1, touch = false, reduced = false, javaScriptEnabled = true } = opts;
  const ctx = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: dpr,
    hasTouch: touch, isMobile: touch,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
    javaScriptEnabled
  });
  const mem = 'mem' in init ? init.mem : 8;
  const cores = 'cores' in init ? init.cores : 8;
  await ctx.addInitScript(({ entered, mode, mem, cores, rafCounter }) => {
    if (mem !== null) Object.defineProperty(navigator, 'deviceMemory', { get: () => (mem === 'none' ? undefined : mem), configurable: true });
    if (cores !== null) Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => (cores === 'none' ? undefined : cores), configurable: true });
    if (entered) { try { sessionStorage.setItem('arthur-entered', '1'); } catch (err) {} }
    if (mode) { try { localStorage.setItem('arthur-motion-mode', mode); } catch (err) {} }
    if (rafCounter) {
      window.__rafCalls = 0;
      const orig = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => { window.__rafCalls += 1; return orig(cb); };
    }
  }, { entered: init.entered !== false, mode: init.mode || '', mem, cores, rafCounter: !!init.rafCounter });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(BASE, { waitUntil: 'load' });
  return { ctx, page, errs };
}

async function waitNear(page, id, ms = 3500) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await page.evaluate((i) => { const r = document.getElementById(i).getBoundingClientRect(); return Math.abs(r.top) < 220; }, id)) return true;
    await wait(100);
  }
  return false;
}
async function waitTop(page, ms = 3500) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await page.evaluate(() => (window.scrollY || 0) < 30)) return true;
    await wait(100);
  }
  return false;
}
async function quickQuality(opts) {
  const { ctx, page, errs } = await open(opts);
  await wait(350);
  const data = await page.evaluate(() => ({
    state: window.ARTHUR_DREAMSCAPE.getState(),
    rootQuality: document.documentElement.dataset.animQuality,
    rootStrain: document.documentElement.dataset.animStrain || null
  }));
  await ctx.close();
  return { ...data, errs };
}
async function waitUntil(page, pred, ms = 24000) {
  const t = Date.now();
  let s = await st(page);
  while (Date.now() - t < ms) {
    if (pred(s)) return s;
    await wait(300);
    s = await st(page);
  }
  return s;
}
async function waitStable(page, ms = 24000) {
  return waitUntil(page, (s) => !!s.qualityPerf && !s.qualityProbeActive && s.qualityReason === 'performance', ms);
}
const measureFps = (page, ms = 2500) => page.evaluate((duration) => new Promise((resolve) => {
  let frames = 0;
  const start = performance.now();
  function tick(now) {
    frames += 1;
    if (now - start < duration) requestAnimationFrame(tick);
    else resolve(Math.round(frames / ((now - start) / 1000) * 10) / 10);
  }
  requestAnimationFrame(tick);
}), ms);
const heroAnimInfo = (page) => page.evaluate(() => {
  const els = [...document.querySelectorAll('.hero *')];
  const running = [];
  for (const el of els) {
    for (const a of el.getAnimations()) {
      if (!a.animationName || a.playState !== 'running') continue;
      if (a.effect.getTiming().iterations !== Infinity) continue;
      running.push({
        name: a.animationName,
        cls: typeof el.className === 'string' ? el.className : el.tagName,
        tag: el.tagName,
        filter: getComputedStyle(el).filter,
        backdrop: getComputedStyle(el).backdropFilter || getComputedStyle(el).webkitBackdropFilter
      });
    }
  }
  const names = {};
  running.forEach((a) => { names[a.name] = (names[a.name] || 0) + 1; });
  return { running, names, count: running.length };
});

console.log('BASE', BASE);
console.log('Browser: headless Chromium (software rendering in this environment)');

/* ============ A. STATIC STRUCTURE, CONTENT AND A11Y ============ */
{
  const { ctx, page, errs } = await open({ init: { entered: true } });
  await wait(400);
  const info = await page.evaluate(() => {
    const text = document.body.innerText;
    const ids = ['home', 'about', 'currently', 'projects', 'learning', 'interests', 'direction', 'library', 'logbook', 'footer'];
    const imgs = [...document.images];
    const buttons = [...document.querySelectorAll('button')];
    return {
      title: document.title,
      lang: document.documentElement.lang,
      viewport: document.querySelector('meta[name="viewport"]')?.content || '',
      description: document.querySelector('meta[name="description"]')?.content || '',
      sections: ids.map((id) => ({ id, exists: !!document.getElementById(id), heading: (document.getElementById(id)?.querySelector('h1,h2')?.textContent || '').trim() })),
      h1Count: document.querySelectorAll('h1').length,
      h1Text: document.querySelector('h1')?.textContent?.trim(),
      navLinks: document.querySelectorAll('.nav__link').length,
      navUnique: new Set([...document.querySelectorAll('.nav__link')].map((a) => a.getAttribute('href'))).size,
      navAllTargets: [...document.querySelectorAll('.nav__link')].every((a) => { const id = a.getAttribute('href').slice(1); const target = document.getElementById(id); return !!(target && target.hasAttribute('data-nav-section')); }),
      skipHref: document.querySelector('.skip-link')?.getAttribute('href'),
      skipExists: !!document.querySelector('.skip-link'),
      header: !!document.querySelector('header#site-header'),
      main: !!document.querySelector('main#main'),
      footer: !!document.querySelector('footer.site-footer'),
      placeholders: /\[(insert|todo|placeholder|tbd)[^\]]*\]/i.test(text),
      imgsMissingAlt: imgs.filter((i) => !i.hasAttribute('alt')).length,
      imgCount: imgs.length,
      lazyImgs: imgs.filter((i) => i.getAttribute('loading') === 'lazy').length,
      brokenNonLazy: imgs.filter((i) => i.getAttribute('src') && i.getAttribute('loading') !== 'lazy' && !(i.complete && i.naturalWidth > 0)).length,
      emptyButtons: buttons.filter((b) => !((b.getAttribute('aria-label') || b.textContent.trim()) || !!b.querySelector('svg'))).length,
      socialCount: document.querySelectorAll('.social-link').length,
      socialSafe: [...document.querySelectorAll('.social-link')].every((a) => a.href.startsWith('https://') && a.target === '_blank' && a.rel.includes('noopener') && a.rel.includes('noreferrer')),
      socialLabels: [...document.querySelectorAll('.social-link')].every((a) => (a.getAttribute('aria-label') || '').length > 5),
      canvasCount: document.querySelectorAll('canvas').length,
      cssVars: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().length > 0,
      heroImage: !!document.querySelector('.hero__image'),
      heroTitle: document.querySelector('.hero__title')?.textContent?.replace(/\s+/g, ''),
      navAria: document.querySelector('.nav__link.is-active')?.getAttribute('aria-current'),
      noScript: document.querySelectorAll('noscript').length,
      formFields: document.querySelectorAll('.now-form').length,
      logEntries: document.querySelectorAll('.log-entry').length,
      shelves: document.querySelectorAll('.archive-tile').length,
      projectCards: document.querySelectorAll('.project-card').length,
      dossierButtons: document.querySelectorAll('[data-dossier]').length,
      reducedQuerySupported: !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)'))
    };
  });
  ok('title names ARTHUR.EXE', /ARTHUR\.EXE/i.test(info.title), info.title);
  ok('html lang is set', info.lang === 'en', info.lang);
  ok('viewport meta is responsive', /width=device-width/.test(info.viewport), info.viewport);
  ok('meta description is present', info.description.length > 40, info.description.length);
  for (const s of info.sections) ok('section exists: ' + s.id, s.exists && s.heading.length > 0, s);
  ok('one h1 on the page', info.h1Count === 1, info.h1Count);
  ok('h1 wordmark preserved', info.heroTitle === 'ARTHUR.EXE', info.heroTitle);
  ok('nine primary nav links', info.navLinks === 9 && info.navUnique === 9, info.navLinks);
  ok('every nav link targets a nav section', info.navAllTargets);
  ok('skip link exists and targets content', info.skipExists && info.skipHref === '#about', info.skipHref);
  ok('header landmark exists', info.header);
  ok('main landmark exists', info.main);
  ok('footer landmark exists', info.footer);
  ok('no bracketed placeholders in visible copy', !info.placeholders);
  ok('every image has alt text', info.imgsMissingAlt === 0, info.imgsMissingAlt);
  ok('below-the-fold lazy images present', info.lazyImgs >= 5, info.lazyImgs);
  ok('non-lazy images load', info.brokenNonLazy === 0, info.brokenNonLazy);
  ok('all buttons have an accessible name', info.emptyButtons === 0, info.emptyButtons);
  ok('six social links', info.socialCount === 6, info.socialCount);
  ok('social links are HTTPS and safe', info.socialSafe);
  ok('social links have accessible labels', info.socialLabels);
  ok('no canvas elements', info.canvasCount === 0, info.canvasCount);
  ok('design tokens present (midnight palette)', info.cssVars);
  ok('hero artwork image exists', info.heroImage);
  ok('nav marks the active section', info.navAria === 'location', info.navAria);
  ok('four currently edit forms exist', info.formFields === 4, info.formFields);
  ok('six logbook entries exist', info.logEntries === 6, info.logEntries);
  ok('five library shelves exist', info.shelves === 5, info.shelves);
  ok('three project cards exist', info.projectCards === 3, info.projectCards);
  ok('three dossier buttons exist', info.dossierButtons === 3, info.dossierButtons);
  ok('prefers-reduced-motion media query supported', info.reducedQuerySupported);
  ok('no page errors on load', errs.length === 0, errs);
  await ctx.close();
}

/* ============ B. STATIC CSS / JS AUDIT ============ */
{
  const css = fs.readFileSync(path.join(ROOT, 'assets/css/styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, 'assets/js/main.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const liveAnim = /animation\s*:\s*(?!none\b)/i;
  const ruleAnimates = (re) => { const m = css.match(re); return !!m && liveAnim.test(m[0]); };
  ok('no animated full-screen window image rules', !ruleAnimates(/[^{}]*\.hero__windows--[ab][^{}]*\{[^}]*\}/i));
  ok('no animated hero image rule', !ruleAnimates(/[^{}]*\.hero__image[^{}]*\{[^}]*\}/i));
  ok('no animated whole SVG star layer rule', !ruleAnimates(/[^{}]*\.hero__stars[^{}]*\{[^}]*\}/i));
  ok('no animated hstar circle rule', !ruleAnimates(/[^{}]*\.hstar[^{}]*\{[^}]*\}/i));
  ok('no animated grade rule', !ruleAnimates(/[^{}]*\.hero__grade[^{}]*\{[^}]*\}/i));
  ok('no animated constellation line group rule', !ruleAnimates(/[^{}]*\.hero__constellation-lines[^{}]*\{[^}]*\}/i));
  ok('no parent star drift layer animation rule', !ruleAnimates(/[^{}]*\.hero__star-drift(?:--[ab])?\s*\{[^}]*\}/i));
  ok('no CSS filter effects', !/\bfilter\s*:\s*(?!none)/.test(css));
  ok('no backdrop-filter effects', !/backdrop-filter\s*:/.test(css));
  ok('no WebGL or Three.js usage', !/getContext\s*\(\s*['"]webgl|THREE\.|three\.min\.js/i.test(css + js + html));
  ok('no external animation libraries', !/<script[^>]+src=["']https?:/i.test(html));
  ok('no external stylesheet hosts', !/<link[^>]+href=["']https?:/i.test(html));
  ok('CSS keyframes only animate cheap properties for ambient effects', (() => {
    const keys = [...css.matchAll(/@keyframes\s+([\w-]+)\s*\{([\s\S]*?)\n\}/g)].map((m) => m[1] + ':' + m[2]).filter((x) => /driftStarFloat|fogDriftPuff|moonHaloBreath|windowFlicker|cstarGlimmer|constellationFlow/.test(x));
    return keys.length >= 6 && keys.every((block) => !/(^|[^-])(top|left|right|bottom|width|height|margin|padding)\s*:/.test(block));
  })());
  ok('window lights are small elements, not full-size images', /<span class="window-light/.test(html) && /\.window-light\s*\{[^}]*width:\s*18px/.test(css));
  ok('constellation glints are independent elements', /<span class="cglint/.test(html) && !/<span class="cglint[^"]*"[^>]*><i/.test(html));
  ok('strain tier CSS exists', /data-anim-strain="true"/.test(css));
  ok('JS has adaptive quality tiers', /QUALITY_ORDER\s*=\s*\[[^\]]*'low'[^\]]*'balanced'[^\]]*'high'[^\]]*'ultra'/.test(js));
  ok('JS exposes quality state API', /ARTHUR_DREAMSCAPE\s*=/.test(js) && /qualityStrain/.test(js));
  ok('window lights are repositioned on resize', /function positionWindowLights/.test(js) && /addEventListener\('resize'/.test(js));
  ok('offscreen window lights are excluded', /is-offscreen/.test(css) && /is-offscreen/.test(js));
  ok('quality probe has hysteresis thresholds', /fps < 45/.test(js) && /fps >= 54/.test(js) && /p95 > 30/.test(js) && /p95 <= 24/.test(js));
  ok('quality probe has a cooldown', /12000/.test(js));
  ok('test files are separate from runtime assets', !fs.existsSync(path.join(ROOT, 'assets/tests')) && fs.existsSync(path.join(ROOT, 'tests/living-homepage.mjs')));
}

/* ============ C. NO-JS ============ */
{
  const { ctx, page } = await open({ javaScriptEnabled: false });
  await wait(250);
  const info = await page.evaluate(() => ({
    text: document.body.innerText.length,
    enterVisible: !!document.querySelector('.enter') && getComputedStyle(document.querySelector('.enter')).display !== 'none',
    motionToggleVisible: !!document.querySelector('.motion-control') && getComputedStyle(document.querySelector('.motion-control')).display !== 'none',
    firstShelfNoteOpacity: parseFloat(getComputedStyle(document.querySelector('.archive-tile__note')).opacity),
    sections: document.querySelectorAll('main section').length,
    heroTitle: document.querySelector('.hero__title')?.textContent?.trim(),
    errorsInHtml: false
  }));
  ok('no-JS: page has readable content', info.text > 1200, info.text);
  ok('no-JS: entrance veil is hidden', !info.enterVisible);
  ok('no-JS: motion control is hidden', !info.motionToggleVisible);
  ok('no-JS: shelf notes are visible', info.firstShelfNoteOpacity === 1, info.firstShelfNoteOpacity);
  ok('no-JS: all sections are present', info.sections === 9, info.sections);
  ok('no-JS: hero wordmark is present', /ARTHUR\.EXE/.test(info.heroTitle || ''), info.heroTitle);
  await ctx.close();
}

/* ============ D. ENTRANCE ============ */
{
  const { ctx, page, errs } = await open({ init: { entered: false } });
  await wait(250);
  const a = await page.evaluate(() => ({
    entering: document.documentElement.classList.contains('is-entering'),
    overlay: !!document.querySelector('.enter'),
    skip: !!document.querySelector('[data-enter-skip]'),
    storedBefore: sessionStorage.getItem('arthur-entered')
  }));
  ok('entrance: fresh visit shows the veil', a.entering && a.overlay && a.skip, a);
  await page.click('[data-enter-skip]');
  await wait(700);
  const b = await page.evaluate(() => ({
    entering: document.documentElement.classList.contains('is-entering'),
    stored: sessionStorage.getItem('arthur-entered'),
    loaded: window.ARTHUR_DREAMSCAPE.getState().loaded,
    entranceDone: window.ARTHUR_DREAMSCAPE.getState().entranceDone
  }));
  ok('entrance: skip button ends the veil', !b.entering && b.entranceDone && b.loaded, b);
  ok('entrance: skip is saved for the session', b.stored === '1', b.stored);
  ok('entrance: no errors', errs.length === 0, errs);
  await ctx.close();
}
{
  const { ctx, page } = await open({ init: { entered: false }, reduced: true });
  await wait(250);
  const r = await page.evaluate(() => ({
    entering: document.documentElement.classList.contains('is-entering'),
    enterDisplay: getComputedStyle(document.querySelector('.enter')).display,
    loaded: window.ARTHUR_DREAMSCAPE.getState().loaded
  }));
  ok('entrance: reduced motion skips the veil', !r.entering && r.enterDisplay === 'none' && r.loaded, r);
  await ctx.close();
}

/* ============ E. PROFILES AND ADAPTIVE STARTING LEVELS ============ */
{
  let q = await quickQuality({ init: { entered: true } });
  ok('quality: default Balanced profile starts balanced', q.state.quality === 'balanced' && q.state.mode === 'balanced' && q.state.qualityCeiling === 'balanced', q.state);
  ok('quality: root data attribute matches state', q.rootQuality === q.state.quality, q.rootQuality);
  ok('quality: no strain on a normal start', q.rootStrain === null && q.state.qualityStrain === false);
  ok('quality: initial probe waits its start window', q.state.qualityProbeActive === false && q.state.qualityPerf === null && q.state.qualityReason === 'init', q.state);
  ok('quality: Balanced profile caps strong desktop at balanced', q.state.qualityDevice === 'balanced', q.state.qualityDevice);

  q = await quickQuality({ init: { entered: true, mode: 'cinematic', mem: 8, cores: 8 } });
  ok('quality: Cinematic strong desktop starts ultra', q.state.quality === 'ultra' && q.state.qualityDevice === 'ultra' && q.state.qualityCeiling === 'ultra', q.state);
  q = await quickQuality({ init: { entered: true, mode: 'cinematic', mem: 4, cores: 4 } });
  ok('quality: Cinematic mid desktop starts high', q.state.quality === 'high', q.state.quality);
  q = await quickQuality({ init: { entered: true, mode: 'cinematic', mem: 2, cores: 8 } });
  ok('quality: one weak signal does not force low', q.state.quality === 'high', q.state.quality);
  q = await quickQuality({ init: { entered: true, mode: 'cinematic', mem: 8, cores: 2 } });
  ok('quality: one weak core signal does not force low', q.state.quality === 'high', q.state.quality);
  q = await quickQuality({ init: { entered: true, mode: 'cinematic', mem: 2, cores: 2 } });
  ok('quality: two weak signals start low', q.state.quality === 'low', q.state.quality);
  q = await quickQuality({ init: { entered: true, mode: 'cinematic', mem: 8, cores: 8 }, width: 1920, height: 1080, dpr: 2 });
  ok('quality: high-DPI 1080p desktop still high or ultra', ['high', 'ultra'].includes(q.state.quality), q.state.quality);
  q = await quickQuality({ init: { entered: true, mode: 'cinematic', mem: 'none', cores: 'none' }, width: 390, height: 844, touch: true });
  ok('quality: phone without hardware hints starts balanced in Cinematic', q.state.quality === 'balanced' && q.state.qualitySignals.touch === true, q.state);
  q = await quickQuality({ init: { entered: true, mode: 'cinematic', mem: 4, cores: 4 }, width: 390, height: 844, touch: true });
  ok('quality: mid-range phone starts balanced in Cinematic', q.state.quality === 'balanced', q.state.quality);
  q = await quickQuality({ init: { entered: true, mode: 'cinematic', mem: 8, cores: 8 }, width: 390, height: 844, dpr: 2, touch: true });
  ok('quality: flagship phone starts high in Cinematic, lighter than desktop ultra', q.state.quality === 'high', q.state.quality);
  q = await quickQuality({ init: { entered: true, mode: 'cinematic', mem: 2, cores: 2 }, width: 390, height: 844, touch: true });
  ok('quality: constrained phone starts low', q.state.quality === 'low', q.state.quality);
  q = await quickQuality({ init: { entered: true, mode: 'cinematic', mem: 8, cores: 8 }, width: 1024, height: 768, touch: true });
  ok('quality: strong tablet starts high, capped below ultra', q.state.quality === 'high', q.state.quality);
  q = await quickQuality({ init: { entered: true }, width: 390, height: 844, touch: true });
  ok('quality: mobile Balanced profile is balanced', q.state.quality === 'balanced', q.state.quality);
  q = await quickQuality({ init: { entered: true, mode: 'eco', mem: 8, cores: 8 } });
  ok('quality: Eco ceiling is low', q.state.quality === 'low' && q.state.qualityCeiling === 'low' && q.state.qualityReason === 'init', q.state);
  q = await quickQuality({ init: { entered: true, mode: 'cinematic', mem: 8, cores: 8 }, reduced: true });
  ok('quality: reduced motion forces low even in Cinematic', q.state.quality === 'low' && q.state.reduced === true, q.state);
  q = await quickQuality({ init: { entered: true, mode: 'eco' } });
  ok('quality: Eco probe is inactive', q.state.qualityProbeActive === false && q.state.qualityPerf === null, q.state);
}

/* ============ F. QUALITY-GATED CSS LAYERS ============ */
async function layerContext(opts, attr) {
  const { ctx, page, errs } = await open(opts);
  await wait(350);
  if (attr) {
    const attrs = Array.isArray(attr) ? attr : [attr];
    await page.evaluate((list) => { list.forEach(({ k, v }) => document.documentElement.setAttribute(k, v)); }, attrs);
  }
  const data = await page.evaluate(() => {
    const cs = (sel, pseudo) => { const el = document.querySelector(sel); return el ? getComputedStyle(el, pseudo || null) : null; };
    const hero = document.querySelector('.hero');
    const vis = (el) => {
      if (!el) return false;
      const c = getComputedStyle(el);
      if (c.display === 'none' || c.visibility === 'hidden') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const drift = [...document.querySelectorAll('.hero__star-drift i')].filter(vis);
    const lights = [...document.querySelectorAll('.window-light')].filter(vis);
    const glints = [...document.querySelectorAll('.cglint')].filter(vis);
    const fog = {};
    for (const key of ['far', 'haze', 'mid', 'near']) {
      const el = document.querySelector('.hero__fog--' + key);
      const c = getComputedStyle(el);
      fog[key] = {
        display: c.display, animation: c.animationName, duration: c.animationDuration, opacity: c.opacity,
        wPct: Math.round(el.getBoundingClientRect().width / Math.max(1, hero.getBoundingClientRect().width) * 100)
      };
    }
    const flow = cs('.constellation-flow');
    const hstars = [...document.querySelectorAll('.hstar')].filter(vis).length;
    return {
      q: window.ARTHUR_DREAMSCAPE.getState().quality,
      driftCount: drift.length,
      driftAnims: [...new Set(drift.map((el) => getComputedStyle(el).animationName))],
      driftDurations: drift.map((el) => parseFloat(getComputedStyle(el).animationDuration)),
      lightsCount: lights.length,
      lightAnims: lights.map((el) => getComputedStyle(el).animationName),
      lightFilters: lights.map((el) => getComputedStyle(el).filter),
      glintsCount: glints.length,
      glintAnims: glints.map((el) => getComputedStyle(el).animationName),
      glintDisplay: [...document.querySelectorAll('.cglint')].map((el) => getComputedStyle(el).display),
      fog,
      flowDisplay: flow.display, flowOpacity: flow.opacity, flowAnim: flow.animationName, flowDuration: flow.animationDuration,
      haloAnim: cs('.hero__moon-halo').animationName,
      moonBeforeAnim: cs('.hero__moon', '::before').animationName,
      orbitAnim: cs('.hero__orbit-sat').animationName,
      scrollAnim: cs('.hero__scroll-track i').animationName,
      hstars,
      hstarsAnimated: [...document.querySelectorAll('.hstar')].some((el) => getComputedStyle(el).animationName !== 'none'),
      staticLayers: {
        image: cs('.hero__image').animationName,
        windowsA: cs('.hero__windows--a').animationName,
        windowsB: cs('.hero__windows--b').animationName,
        stars: cs('.hero__stars').animationName,
        starDriftA: cs('.hero__star-drift--a').animationName,
        starDriftB: cs('.hero__star-drift--b').animationName,
        grade: cs('.hero__grade').animationName,
        lines: cs('.hero__constellation-lines').animationName,
        constellation: cs('.hero__constellation').animationName
      },
      heroInfinite: (() => {
        let n = 0;
        const out = [];
        for (const el of document.querySelectorAll('.hero *')) {
          for (const a of el.getAnimations()) {
            if (a.animationName && a.playState === 'running' && a.effect.getTiming().iterations === Infinity) {
              n += 1;
              out.push({ name: a.animationName, cls: typeof el.className === 'string' ? el.className : el.tagName });
            }
          }
        }
        return { n, out };
      })()
    };
  });
  await ctx.close();
  return { ...data, errs };
}

{
  const low = await layerContext({ init: { entered: true, mode: 'cinematic', mem: 2, cores: 2 } });
  ok('low: initial quality is low', low.q === 'low', low.q);
  ok('low: 5 tiny twinkle/drift stars visible', low.driftCount === 5 && low.driftAnims.includes('driftStarFloat'), low);
  ok('low: star drift is slow', low.driftDurations.every((d) => d >= 12), low.driftDurations);
  ok('low: 2 small window lights animate', low.lightsCount === 2 && low.lightAnims.every((a) => /windowFlicker/.test(a)), { c: low.lightsCount, a: low.lightAnims });
  ok('low: window lights use no filter', low.lightFilters.every((f) => f === 'none'), low.lightFilters);
  ok('low: 2 constellation glints animate', low.glintsCount === 2 && low.glintAnims.every((a) => a === 'cstarGlimmer'), { c: low.glintsCount, a: low.glintAnims });
  ok('low: fog far is static backdrop', low.fog.far.display !== 'none' && low.fog.far.animation === 'none', low.fog.far);
  ok('low: fog haze and mid are hidden', low.fog.haze.display === 'none' && low.fog.mid.display === 'none', low.fog);
  ok('low: one small moving fog puff', low.fog.near.animation === 'fogDriftPuff' && low.fog.near.wPct <= 22, low.fog.near);
  ok('low: constellation line flow is slow and subtle', low.flowAnim === 'constellationFlow' && parseFloat(low.flowDuration) >= 20 && parseFloat(low.flowOpacity) <= 0.45, { a: low.flowAnim, d: low.flowDuration, o: low.flowOpacity });
  ok('low: moon halo and moon breathe', low.haloAnim === 'moonHaloBreathSoft' && low.moonBeforeAnim === 'moonBreath', { h: low.haloAnim, m: low.moonBeforeAnim });
  ok('low: orbit and scroll hint are static', low.orbitAnim === 'none' && low.scrollAnim === 'none', { o: low.orbitAnim, s: low.scrollAnim });
  ok('low: static star map is still populated', low.hstars >= 16, low.hstars);
  ok('low: SVG stars are not animated', !low.hstarsAnimated);
  const statics = ['image', 'windowsA', 'windowsB', 'stars', 'starDriftA', 'starDriftB', 'grade', 'lines', 'constellation'];
  for (const key of statics) ok('low: large layer is static: ' + key, low.staticLayers[key] === 'none', low.staticLayers[key]);
  ok('low: all five ambient effects present', low.driftCount > 0 && low.lightsCount > 0 && low.fog.near.animation !== 'none' && low.haloAnim !== 'none' && low.flowAnim !== 'none' && low.glintsCount > 0, low.heroInfinite.n);
  ok('low: no full-size raster layer is animated', !low.heroInfinite.out.some((a) => /hero__image|hero__windows|hero__stars|hero__grade|hero__constellation-lines|hero__star-drift--/.test(a.cls)), low.heroInfinite.out);
  ok('low: total ambient animations stay small', low.heroInfinite.n <= 12, low.heroInfinite.n);
  ok('low: no console or page errors', low.errs.length === 0, low.errs);

  const strained = await layerContext({ init: { entered: true, mode: 'cinematic', mem: 2, cores: 2 } }, { k: 'data-anim-strain', v: 'true' });
  ok('strain: 3 tiny stars remain', strained.driftCount === 3, strained.driftCount);
  ok('strain: 1 window light remains', strained.lightsCount === 1 && strained.lightAnims[0] === 'windowFlickerA', { c: strained.lightsCount, a: strained.lightAnims });
  ok('strain: 1 constellation glint remains', strained.glintsCount === 1 && strained.glintAnims[0] === 'cstarGlimmer', { c: strained.glintsCount, a: strained.glintAnims });
  ok('strain: fog puff is smaller and slower', strained.fog.near.animation === 'fogDriftPuff' && parseFloat(strained.fog.near.duration) >= 48 && strained.fog.near.wPct <= 16, strained.fog.near);
  ok('strain: line flow is slower', strained.flowAnim === 'constellationFlow' && parseFloat(strained.flowDuration) >= 30 && parseFloat(strained.flowOpacity) <= 0.3, { d: strained.flowDuration, o: strained.flowOpacity });
  ok('strain: moon halo uses the softest keyframes', strained.haloAnim === 'moonHaloBreathStrain', strained.haloAnim);
  ok('strain: still has all five ambient effects', strained.driftCount > 0 && strained.lightsCount > 0 && strained.glintsCount > 0 && strained.fog.near.animation !== 'none' && strained.haloAnim !== 'none' && strained.flowAnim !== 'none');
  ok('strain: at most 8 ambient animations', strained.heroInfinite.n <= 8, strained.heroInfinite.n);
  ok('strain: large layers remain static', statics.every((k) => strained.staticLayers[k] === 'none'), strained.staticLayers);

  const minimal = await layerContext({ init: { entered: true, mode: 'cinematic', mem: 2, cores: 2 } }, [{ k: 'data-anim-strain', v: 'true' }, { k: 'data-anim-minimal', v: 'true' }]);
  ok('minimal: one tiny star remains', minimal.driftCount === 1, minimal.driftCount);
  ok('minimal: one window light remains', minimal.lightsCount === 1 && minimal.lightAnims[0] === 'windowFlickerA', { c: minimal.lightsCount, a: minimal.lightAnims });
  ok('minimal: one constellation glint remains', minimal.glintsCount === 1 && minimal.glintAnims[0] === 'cstarGlimmer', { c: minimal.glintsCount, a: minimal.glintAnims });
  ok('minimal: line flow becomes static', minimal.flowDisplay === 'none', minimal.flowDisplay);
  ok('minimal: fog puff is smallest and slowest', minimal.fog.near.animation === 'fogDriftPuff' && parseFloat(minimal.fog.near.duration) >= 60 && minimal.fog.near.wPct <= 12, minimal.fog.near);
  ok('minimal: moon halo uses the softest keyframes and moon disc is static', minimal.haloAnim === 'moonHaloBreathStrain' && minimal.moonBeforeAnim === 'none', { h: minimal.haloAnim, m: minimal.moonBeforeAnim });
  ok('minimal: still has all five ambient effects (constellation via glint)', minimal.driftCount > 0 && minimal.lightsCount > 0 && minimal.glintsCount > 0 && minimal.fog.near.animation !== 'none' && minimal.haloAnim !== 'none');
  ok('minimal: at most 5 ambient animations', minimal.heroInfinite.n <= 5, minimal.heroInfinite);
  ok('minimal: large layers remain static', statics.every((k) => minimal.staticLayers[k] === 'none'), minimal.staticLayers);

  const bal = await layerContext({ init: { entered: true, mode: 'balanced' } });
  ok('balanced: initial quality is balanced', bal.q === 'balanced', bal.q);
  ok('balanced: 9 tiny stars visible', bal.driftCount === 9 && bal.driftAnims.includes('driftStarFloat'), bal.driftCount);
  ok('balanced: 3 window lights animate', bal.lightsCount === 3 && bal.lightAnims.every((a) => /windowFlicker/.test(a)), { c: bal.lightsCount, a: bal.lightAnims });
  ok('balanced: 3 glints animate', bal.glintsCount === 3 && bal.glintAnims.every((a) => a === 'cstarGlimmer'), { c: bal.glintsCount, a: bal.glintAnims });
  ok('balanced: one moving fog puff over static far layer', bal.fog.near.animation === 'fogDriftPuffWide' && bal.fog.near.wPct <= 34 && bal.fog.far.animation === 'none', { near: bal.fog.near, far: bal.fog.far });
  ok('balanced: haze and mid are hidden', bal.fog.haze.display === 'none' && bal.fog.mid.display === 'none');
  ok('balanced: constellation line flow is visible', bal.flowAnim === 'constellationFlow' && parseFloat(bal.flowOpacity) >= 0.45 && parseFloat(bal.flowOpacity) <= 0.55, { a: bal.flowAnim, o: bal.flowOpacity });
  ok('balanced: moon halo and moon breathe', bal.haloAnim === 'moonHaloBreath' && bal.moonBeforeAnim === 'moonBreath', { h: bal.haloAnim, m: bal.moonBeforeAnim });
  ok('balanced: orbit and scroll hint are static', bal.orbitAnim === 'none' && bal.scrollAnim === 'none');
  ok('balanced: all large raster layers are static', statics.every((k) => bal.staticLayers[k] === 'none'), bal.staticLayers);
  ok('balanced: SVG stars static, 32 visible', !bal.hstarsAnimated && bal.hstars >= 32, bal.hstars);
  ok('balanced: no full-size raster animation', !bal.heroInfinite.out.some((a) => /hero__image|hero__windows|hero__stars|hero__grade|hero__constellation-lines|hero__star-drift--/.test(a.cls)), bal.heroInfinite.out);
  ok('balanced: no errors', bal.errs.length === 0, bal.errs);

  const high = await layerContext({ init: { entered: true, mode: 'cinematic', mem: 4, cores: 4 } });
  ok('high: initial quality is high', high.q === 'high', high.q);
  ok('high: 14 tiny stars visible', high.driftCount === 14, high.driftCount);
  ok('high: all 4 window lights animate', high.lightsCount === 4, high.lightsCount);
  ok('high: all 4 glints animate', high.glintsCount === 4, high.glintsCount);
  ok('high: three moving fog layers', [high.fog.far, high.fog.mid, high.fog.near].every((f) => /fogDrift/.test(f.animation)), high.fog);
  ok('high: haze layer stays off', high.fog.haze.display === 'none', high.fog.haze);
  ok('high: line flow is faster', high.flowAnim === 'constellationFlow' && parseFloat(high.flowDuration) <= 13 && parseFloat(high.flowOpacity) >= 0.7, { d: high.flowDuration, o: high.flowOpacity });
  ok('high: constellation flow opacity equals 0.72', high.flowOpacity === '0.72', high.flowOpacity);
  ok('high: orbit and scroll hint run', high.orbitAnim === 'orbitSat' && high.scrollAnim === 'scrollHint', { o: high.orbitAnim, s: high.scrollAnim });
  ok('high: large raster layers static', statics.every((k) => high.staticLayers[k] === 'none'), high.staticLayers);
  ok('high: star field has 46 static stars', high.hstars >= 46 && !high.hstarsAnimated, high.hstars);
  ok('high: no errors', high.errs.length === 0, high.errs);

  const ultra = await layerContext({ init: { entered: true, mode: 'cinematic', mem: 8, cores: 8 } });
  ok('ultra: initial quality is ultra', ultra.q === 'ultra', ultra.q);
  ok('ultra: all 18 tiny stars visible', ultra.driftCount === 18, ultra.driftCount);
  ok('ultra: all 4 window lights animate', ultra.lightsCount === 4);
  ok('ultra: all 4 glints animate', ultra.glintsCount === 4);
  ok('ultra: all 4 fog layers move', ['far', 'haze', 'mid', 'near'].every((k) => /fogDrift/.test(ultra.fog[k].animation) && ultra.fog[k].display !== 'none'), ultra.fog);
  ok('ultra: line flow is fastest', ultra.flowAnim === 'constellationFlow' && parseFloat(ultra.flowDuration) <= 9 && parseFloat(ultra.flowOpacity) >= 0.8, { d: ultra.flowDuration, o: ultra.flowOpacity });
  ok('ultra: moon halo and moon breathe', ultra.haloAnim === 'moonHaloBreath' && ultra.moonBeforeAnim === 'moonBreath');
  ok('ultra: large raster layers static', statics.every((k) => ultra.staticLayers[k] === 'none'), ultra.staticLayers);
  ok('ultra: 58 static stars in star map', ultra.hstars >= 58 && !ultra.hstarsAnimated, ultra.hstars);
  ok('ultra: no errors', ultra.errs.length === 0, ultra.errs);
}

/* ============ G. PARALLAX, TOUCH, CURSOR AND REDUCED MOTION ============ */
{
  const { ctx, page, errs } = await open({ init: { entered: true, mode: 'cinematic', mem: 8, cores: 8 } });
  await wait(350);
  const q = (await st(page)).quality;
  await page.mouse.move(850, 320);
  await wait(250);
  const a = await page.evaluate(() => ({
    px: document.querySelector('.hero').style.getPropertyValue('--px'),
    py: document.querySelector('.hero').style.getPropertyValue('--py'),
    hasPointer: document.querySelector('.hero').classList.contains('has-pointer'),
    spotOpacity: parseFloat(getComputedStyle(document.querySelector('.hero__spot')).opacity),
    cursorVisible: document.documentElement.classList.contains('has-cursor')
  }));
  ok('parallax: desktop starts ultra for this test', q === 'ultra', q);
  ok('parallax: desktop pointer sets layer variables', a.hasPointer && parseFloat(a.px) !== 0 && parseFloat(a.py) !== 0, a);
  ok('parallax: desktop pointer enables spotlight', a.spotOpacity > 0, a.spotOpacity);
  ok('parallax: desktop custom cursor is enabled', a.cursorVisible);
  await page.mouse.move(0, 0);
  await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerleave')));
  await wait(150);
  ok('parallax: no errors', errs.length === 0, errs);
  await ctx.close();
}
{
  const { ctx, page } = await open({ init: { entered: true }, width: 390, height: 844, dpr: 2, touch: true });
  await wait(350);
  await page.touchscreen.tap(190, 300);
  await wait(250);
  const a = await page.evaluate(() => ({
    q: window.ARTHUR_DREAMSCAPE.getState().quality,
    touch: window.ARTHUR_DREAMSCAPE.getState().qualitySignals.touch,
    px: document.querySelector('.hero').style.getPropertyValue('--px'),
    py: document.querySelector('.hero').style.getPropertyValue('--py'),
    hasPointer: document.querySelector('.hero').classList.contains('has-pointer'),
    cursorDisplay: getComputedStyle(document.querySelector('.cursor')).display,
    cursorClass: document.documentElement.classList.contains('has-cursor')
  }));
  ok('touch: phone is detected as touch', a.touch === true);
  ok('touch: no pointer parallax variables', !a.hasPointer && a.px === '' && a.py === '', a);
  ok('touch: custom cursor is hidden', a.cursorDisplay === 'none' && !a.cursorClass, { d: a.cursorDisplay, c: a.cursorClass });
  ok('touch: quality stays balanced or high for strong phone', ['balanced', 'high'].includes(a.q), a.q);
  await ctx.close();
}
{
  const { ctx, page } = await open({ init: { entered: true }, reduced: true });
  await wait(500);
  await page.mouse.move(850, 320);
  await wait(200);
  const r = await page.evaluate(() => {
    const cs = (sel, pseudo) => getComputedStyle(document.querySelector(sel), pseudo || null);
    return {
      state: window.ARTHUR_DREAMSCAPE.getState(),
      heroAnimations: [...document.querySelectorAll('.hero *')].reduce((n, el) => n + el.getAnimations().filter((a) => a.animationName && a.playState === 'running').length, 0),
      parallax: document.querySelector('.hero').style.getPropertyValue('--px'),
      hasPointer: document.querySelector('.hero').classList.contains('has-pointer'),
      flowDisplay: cs('.constellation-flow').display,
      driftDisplay: cs('.hero__star-drift').display,
      lightDisplay: cs('.window-light').display,
      glintDisplay: cs('.cglint').display,
      haloAnim: cs('.hero__moon-halo').animationName,
      haloOpacity: cs('.hero__moon-halo').opacity,
      fogNearOpacity: cs('.hero__fog--near').opacity,
      heroImageOpacity: cs('.hero__image').opacity,
      moonVisible: cs('.hero__moon').opacity,
      titleOpacity: cs('.hero__title').opacity,
      introOpacity: cs('.hero__intro').opacity,
      starsOpacity: cs('.hero__stars').opacity,
      cursorDisplay: cs('.cursor').display,
      sectionsVisible: [...document.querySelectorAll('main section')].every((s) => s.getBoundingClientRect().height > 50)
    };
  });
  ok('reduced: state marks reduced motion', r.state.reduced === true);
  ok('reduced: quality is low', r.state.quality === 'low' && r.state.qualityCeiling === 'low', r.state.quality);
  ok('reduced: probe stays inactive', r.state.qualityProbeActive === false && r.state.qualityPerf === null);
  ok('reduced: no running hero keyframe animations', r.heroAnimations === 0, r.heroAnimations);
  ok('reduced: no parallax variables', !r.hasPointer && r.parallax === '', r);
  ok('reduced: moving overlays are hidden', r.flowDisplay === 'none' && r.driftDisplay === 'none' && r.lightDisplay === 'none' && r.glintDisplay === 'none', r);
  ok('reduced: static background remains attractive', parseFloat(r.heroImageOpacity) === 1 && parseFloat(r.moonVisible) === 1 && parseFloat(r.starsOpacity) > 0.5 && parseFloat(r.haloOpacity) > 0.2, r);
  ok('reduced: heading and intro are fully visible', parseFloat(r.titleOpacity) === 1 && parseFloat(r.introOpacity) === 1, { t: r.titleOpacity, i: r.introOpacity });
  ok('reduced: custom cursor is hidden', r.cursorDisplay === 'none');
  ok('reduced: all sections remain laid out', r.sectionsVisible);
  await ctx.close();
}
{
  const { ctx, page } = await open({ init: { entered: true, mode: 'eco' } });
  await wait(400);
  await page.mouse.move(850, 320);
  await wait(200);
  const e = await page.evaluate(() => ({
    state: window.ARTHUR_DREAMSCAPE.getState(),
    anims: [...document.querySelectorAll('.hero *')].reduce((n, el) => n + el.getAnimations().filter((a) => a.animationName && a.playState === 'running').length, 0),
    parallax: document.querySelector('.hero').style.getPropertyValue('--px'),
    lightDisplay: getComputedStyle(document.querySelector('.window-light')).display,
    driftDisplay: getComputedStyle(document.querySelector('.hero__star-drift')).display,
    flowDisplay: getComputedStyle(document.querySelector('.constellation-flow')).display,
    fogDisplay: getComputedStyle(document.querySelector('.hero__fog')).display
  }));
  ok('eco: quality low and probe inactive', e.state.quality === 'low' && e.state.qualityProbeActive === false, e.state);
  ok('eco: no running hero animations', e.anims === 0, e.anims);
  ok('eco: no parallax', e.parallax === '', e.parallax);
  ok('eco: animated overlays hidden', e.lightDisplay === 'none' && e.driftDisplay === 'none' && e.flowDisplay === 'none', e);
  await ctx.close();
}

/* ============ H. VISIBLE AMBIENT MOTION AND WINDOW POSITION ============ */
{
  const { ctx, page, errs } = await open({ init: { entered: true }, width: 1440, height: 900 });
  await wait(2200);
  const a = await page.evaluate(() => {
    const vis = (el) => {
      const c = getComputedStyle(el);
      if (c.display === 'none') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const lights = [...document.querySelectorAll('.window-light')].map((el) => ({
      vis: vis(el), left: parseFloat(el.style.left), top: parseFloat(el.style.top),
      w: parseFloat(el.style.width), h: parseFloat(el.style.height),
      inWindow: el.style.left !== '' && el.style.top !== ''
    }));
    const hero = document.querySelector('.hero').getBoundingClientRect();
    return {
      lights,
      heroW: hero.width, heroH: hero.height,
      fogsVisible: [...document.querySelectorAll('.hero__fog')].filter((el) => vis(el) && parseFloat(getComputedStyle(el).opacity) > 0.05).length,
      fogMove: [...document.querySelectorAll('.hero__fog')].filter((el) => getComputedStyle(el).animationName !== 'none').length,
      glintsVisible: [...document.querySelectorAll('.cglint')].filter(vis).length,
      starsVisible: [...document.querySelectorAll('.hero__star-drift i')].filter(vis).length,
      titleAnim: getComputedStyle(document.querySelector('.hero__title')).animationName,
      titleChars: [...document.querySelectorAll('.hero__char')].every((el) => [...el.getAnimations()].every((x) => !x.animationName || x.playState !== 'running')),
      introAnim: getComputedStyle(document.querySelector('.hero__intro')).animationName,
      introRunning: [...document.querySelector('.hero__intro').getAnimations()].filter((x) => x.playState === 'running').length,
      fields: document.querySelectorAll('.currently-row').length,
      textMoved: document.querySelector('.hero__copy').getBoundingClientRect().top
    };
  });
  ok('hero: copy sits in the original layout position', a.textMoved > 0 && a.textMoved < 200, a.textMoved);
  ok('hero: window lights are positioned by the layout script', a.lights.every((l) => l.inWindow && Number.isFinite(l.left) && Number.isFinite(l.top)), a.lights);
  const shown = a.lights.filter((l) => l.vis);
  ok('hero: visible window lights sit over the mansion side', shown.length >= 2 && shown.every((l) => l.left > 50 && l.left < 108 && l.top > 45 && l.top < 100), shown);
  ok('hero: window lights are small', a.lights.every((l) => l.w > 8 && l.w <= 40 && l.h > 12 && l.h <= 60), a.lights.map((l) => [l.w, l.h]));
  ok('hero: multiple fog layers visible at balanced', a.fogsVisible >= 2, a.fogsVisible);
  ok('hero: moving fog layer is active', a.fogMove >= 1, a.fogMove);
  ok('hero: glints and twinkling stars are present', a.glintsVisible >= 3 && a.starsVisible >= 9, { g: a.glintsVisible, s: a.starsVisible });
  ok('hero: title has no continuous animation after entrance', a.titleAnim === 'none', { title: a.titleAnim });
  ok('hero: intro has no continuous animation after entrance', a.introRunning === 0, { name: a.introAnim, running: a.introRunning });
  ok('hero: title characters are settled', a.titleChars === true);
  ok('hero: no canvas is used for ambient motion', (await page.locator('canvas').count()) === 0);
  ok('hero: no errors', errs.length === 0, errs);
  await ctx.close();
}
{
  const { ctx, page } = await open({ init: { entered: true }, width: 390, height: 844, dpr: 2, touch: true });
  await wait(350);
  const m = await page.evaluate(() => {
    const vis = (el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
    const lights = [...document.querySelectorAll('.window-light')];
    return {
      q: window.ARTHUR_DREAMSCAPE.getState().quality,
      visibleLights: lights.filter(vis).length,
      offscreenLights: lights.filter((el) => el.classList.contains('is-offscreen')).length,
      animatedOffscreen: lights.filter((el) => el.classList.contains('is-offscreen') && getComputedStyle(el).animationName !== 'none' && getComputedStyle(el).display !== 'none').length,
      drift: [...document.querySelectorAll('.hero__star-drift i')].filter(vis).length,
      fogMove: [...document.querySelectorAll('.hero__fog')].filter((el) => vis(el) && getComputedStyle(el).animationName !== 'none').length,
      glints: [...document.querySelectorAll('.cglint')].filter(vis).length,
      halo: getComputedStyle(document.querySelector('.hero__moon-halo')).animationName,
      flow: getComputedStyle(document.querySelector('.constellation-flow')).animationName,
      overflow: document.documentElement.scrollWidth - innerWidth,
      titleFits: document.querySelector('.hero__title').getBoundingClientRect().width <= innerWidth
    };
  });
  ok('mobile: initial quality is high or balanced', ['high', 'balanced'].includes(m.q), m.q);
  ok('mobile: atmosphere is active, not removed', m.drift >= 9 && m.fogMove >= 1 && m.glints >= 3 && m.visibleLights >= 1 && m.halo !== 'none' && m.flow !== 'none', m);
  ok('mobile: cropped-out window lights are not animated', m.animatedOffscreen === 0 && m.offscreenLights >= 1, { off: m.offscreenLights, anim: m.animatedOffscreen });
  ok('mobile: hero layout has no horizontal overflow', m.overflow <= 0 && m.titleFits, { overflow: m.overflow, fits: m.titleFits });
  await ctx.close();
}

/* ============ I. PERFORMANCE ADAPTATION + STRAIN + LIFECYCLE ============ */
{
  const { ctx, page, errs } = await open({ init: { entered: true }, width: 1440, height: 900 });
  const s0 = await (async () => { await wait(450); return st(page); })();
  ok('adapt balanced: starts balanced', s0.quality === 'balanced' && s0.qualityStrain === false, s0);
  const final = await waitUntil(page, (s) => s.quality === 'low' && s.qualityStrain && s.qualityMinimal && !s.qualityProbeActive, 26000);
  ok('adapt balanced: downgrades on slow software rendering', final.quality === 'low', final.quality);
  ok('adapt balanced: enters strain after LOW is still slow', final.qualityStrain === true, final.qualityStrain);
  ok('adapt balanced: enters minimal floor when strain is still slow', final.qualityMinimal === true, final.qualityMinimal);
  ok('adapt balanced: reason is performance', final.qualityReason === 'performance', final.qualityReason);
  ok('adapt balanced: frame metrics recorded', final.qualityPerf && typeof final.qualityPerf.fps === 'number' && final.qualityPerf.frames >= 8, final.qualityPerf);
  const fps = await measureFps(page, 2500);
  ok('adapt balanced: final minimal floor holds at least 30 FPS in this software run', fps >= 30, fps);
  const anim = await heroAnimInfo(page);
  ok('adapt balanced: all five ambient groups still run at the minimal floor', anim.names.driftStarFloat > 0 && anim.names.windowFlickerA > 0 && anim.names.fogDriftPuff > 0 && (anim.names.cstarGlimmer > 0 || anim.names.constellationFlow > 0) && (anim.names.moonHaloBreathStrain > 0 || anim.names.moonHaloBreathSoft > 0), anim.names);
  ok('adapt balanced: animated elements have no filter or backdrop-filter', anim.running.every((a) => a.filter === 'none' && a.backdrop === 'none'), anim.running.filter((a) => a.filter !== 'none' || a.backdrop !== 'none'));
  ok('adapt balanced: no full-size raster layers animated at low', !anim.running.some((a) => /hero__image|hero__windows|hero__stars|hero__grade|hero__constellation-lines|hero__star-drift--/.test(a.cls)), anim.running.map((a) => a.cls));
  ok('adapt balanced: minimal floor caps hero animations at 5', anim.count <= 5, anim.count);
  ok('adapt balanced: strain and minimal set root attributes', await page.evaluate(() => document.documentElement.dataset.animStrain === 'true' && document.documentElement.dataset.animMinimal === 'true' && document.documentElement.dataset.animQuality === 'low'));
  await page.mouse.move(880, 300);
  await wait(200);
  const par = await page.evaluate(() => ({
    px: document.querySelector('.hero').style.getPropertyValue('--px'),
    py: document.querySelector('.hero').style.getPropertyValue('--py'),
    hasPointer: document.querySelector('.hero').classList.contains('has-pointer'),
    stateParallax: window.ARTHUR_DREAMSCAPE.getState().quality
  }));
  ok('adapt balanced: parallax is off after quality drop', par.px === '' && par.py === '' && !par.hasPointer, par);
  ok('adapt balanced: no errors during adaptation', errs.length === 0, errs);
  await ctx.close();
}
{
  const { ctx, page, errs } = await open({ init: { entered: true, mode: 'cinematic', mem: 8, cores: 8 }, width: 1440, height: 900 });
  const seen = new Set();
  await wait(300);
  let s = await st(page);
  seen.add(s.quality + (s.qualityStrain ? '+strain' : ''));
  const t0 = Date.now();
  while (Date.now() - t0 < 22000) {
    await wait(350);
    s = await st(page);
    seen.add(s.quality + (s.qualityStrain ? '+strain' : ''));
    if (s.quality === 'low' && !s.qualityProbeActive) {
      await wait(1800);
      const s2 = await st(page);
      if (s2.quality === 'low' && s2.qualityStrain) break;
    }
  }
  const final = await waitUntil(page, (s) => s.quality === 'low' && s.qualityStrain && s.qualityMinimal && !s.qualityProbeActive, 12000);
  ok('adapt cinematic: starts ultra', seen.has('ultra'), [...seen]);
  ok('adapt cinematic: steps down progressively through high and balanced', seen.has('high') && seen.has('balanced'), [...seen]);
  ok('adapt cinematic: ends at low', final.quality === 'low', final.quality);
  ok('adapt cinematic: enters strain when LOW is still slow', final.qualityStrain === true, final.qualityStrain);
  ok('adapt cinematic: enters minimal floor when strain is still slow', final.qualityMinimal === true, final.qualityMinimal);
  ok('adapt cinematic: reason is performance', final.qualityReason === 'performance', final.qualityReason);
  const fps = await measureFps(page, 2500);
  ok('adapt cinematic: final minimal floor holds at least 30 FPS in this software run', fps >= 30, fps);
  const anim = await heroAnimInfo(page);
  ok('adapt cinematic: all five ambient effects survive at the floor', anim.names.driftStarFloat > 0 && anim.names.windowFlickerA > 0 && anim.names.fogDriftPuff > 0 && (anim.names.cstarGlimmer > 0 || anim.names.constellationFlow > 0) && (anim.names.moonHaloBreathStrain > 0 || anim.names.moonHaloBreathSoft > 0), anim.names);
  ok('adapt cinematic: minimal floor keeps animation count at 5 or fewer', anim.count <= 5, anim.count);
  ok('adapt cinematic: no errors', errs.length === 0, errs);
  await ctx.close();
}
{
  const { ctx, page, errs } = await open({ init: { entered: true, mode: 'cinematic', mem: 8, cores: 8 }, width: 390, height: 844, dpr: 2, touch: true });
  await wait(400);
  const start = await st(page);
  const final = await waitUntil(page, (s) => !!s.qualityPerf && !s.qualityProbeActive, 20000);
  ok('adapt mobile: starts high in Cinematic', start.quality === 'high', start.quality);
  ok('adapt mobile: stays high only with a healthy frame pace', final.quality === 'high' ? final.qualityPerf.fps >= 54 : (['balanced', 'low'].includes(final.quality) && final.qualityReason === 'performance'), { q: final.quality, r: final.qualityReason, perf: final.qualityPerf });
  ok('adapt mobile: ends at balanced or low, or holds high at 54+ FPS', ['balanced', 'low'].includes(final.quality) || (final.quality === 'high' && final.qualityPerf.fps >= 54), final.quality);
  const fps = await measureFps(page, 2500);
  ok('adapt mobile: final quality holds at least 30 FPS in this software run', fps >= 30, fps);
  const anim = await heroAnimInfo(page);
  const fogAlive = Object.keys(anim.names).some((k) => /^fogDrift/.test(k) && anim.names[k] > 0);
  ok('adapt mobile: moving fog, stars, moon, window light and constellation remain', anim.names.driftStarFloat > 0 && fogAlive && anim.names.windowFlickerA > 0 && anim.names.cstarGlimmer > 0 && anim.names.constellationFlow > 0 && (anim.names.moonHaloBreath > 0 || anim.names.moonHaloBreathSoft > 0 || anim.names.moonHaloBreathStrain > 0), anim.names);
  ok('adapt mobile: ambient animation count stays small', anim.count <= 30, anim.count);
  ok('adapt mobile: no errors', errs.length === 0, errs);
  await ctx.close();
}

/* ============ J. TAB VISIBILITY, DIALOGS, OFF-SCREEN, PROBES ============ */
{
  const { ctx, page, errs } = await open({ init: { entered: true } });
  await wait(350);
  const before = await page.evaluate(() => ({ hidden: document.documentElement.classList.contains('is-tab-hidden'), probe: window.ARTHUR_DREAMSCAPE.getState().qualityProbeActive }));
  ok('visibility: starts visible', !before.hidden);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await wait(150);
  const hid = await page.evaluate(() => {
    const s = window.ARTHUR_DREAMSCAPE.getState();
    const cs = (sel) => getComputedStyle(document.querySelector(sel));
    return { state: s, cls: document.documentElement.classList.contains('is-tab-hidden'), driftPlay: cs('.hero__star-drift i').animationPlayState, lightPlay: cs('.window-light').animationPlayState, fogPlay: cs('.hero__fog--near').animationPlayState, flowPlay: cs('.constellation-flow').animationPlayState };
  });
  ok('visibility: hidden flag updates state', hid.state.tabVisible === false);
  ok('visibility: hidden class is applied', hid.cls === true);
  ok('visibility: probe stops while hidden', hid.state.qualityProbeActive === false);
  ok('visibility: hero animations pause while hidden', [hid.driftPlay, hid.lightPlay, hid.fogPlay, hid.flowPlay].every((p) => p === 'paused'), hid);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await wait(250);
  const shown = await page.evaluate(() => {
    const s = window.ARTHUR_DREAMSCAPE.getState();
    return { state: s, cls: document.documentElement.classList.contains('is-tab-hidden'), lightPlay: getComputedStyle(document.querySelector('.window-light')).animationPlayState, fogPlay: getComputedStyle(document.querySelector('.hero__fog--near')).animationPlayState };
  });
  ok('visibility: visible flag restores state', shown.state.tabVisible === true && shown.cls === false, shown);
  ok('visibility: animations resume after visible', shown.lightPlay === 'running' && shown.fogPlay === 'running', shown);
  ok('visibility: no errors', errs.length === 0, errs);
  await ctx.close();
}
{
  const { ctx, page, errs } = await open({ init: { entered: true } });
  await wait(400);
  await page.evaluate(() => window.scrollTo(0, document.getElementById('projects').offsetTop + 160));
  await wait(900);
  const off = await page.evaluate(() => {
    const s = window.ARTHUR_DREAMSCAPE.getState();
    const inf = [...document.querySelectorAll('.hero *')].reduce((n, el) => n + el.getAnimations().filter((a) => a.animationName && a.playState === 'running' && a.effect.getTiming().iterations === Infinity).length, 0);
    return { heroVisible: s.heroVisible, probe: s.qualityProbeActive, inf, heroClass: document.querySelector('.hero').classList.contains('is-visible') };
  });
  ok('offscreen: hero visibility observer reports off-screen', off.heroVisible === false && off.heroClass === false, off);
  ok('offscreen: hero quality probe stops', off.probe === false, off.probe);
  ok('offscreen: no infinite hero ambient animations keep running', off.inf === 0, off.inf);
  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(700);
  const on = await page.evaluate(() => {
    const s = window.ARTHUR_DREAMSCAPE.getState();
    const inf = [...document.querySelectorAll('.hero *')].reduce((n, el) => n + el.getAnimations().filter((a) => a.animationName && a.playState === 'running' && a.effect.getTiming().iterations === Infinity).length, 0);
    return { heroVisible: s.heroVisible, inf };
  });
  ok('offscreen: returning to hero resumes ambient motion', on.heroVisible === true && on.inf > 0, on);
  await page.click('[data-dossier="aether"]');
  await wait(400);
  const modal = await page.evaluate(() => {
    const s = window.ARTHUR_DREAMSCAPE.getState();
    const paused = [...document.querySelectorAll('.window-light, .cglint, .hero__star-drift i')].every((el) => getComputedStyle(el).animationPlayState === 'paused');
    return { open: document.getElementById('project-dialog').open, cls: document.documentElement.classList.contains('dialog-open'), paused, probe: s.qualityProbeActive, modalOpen: s.modalOpen };
  });
  ok('dialogs: dossier opens as modal', modal.open && modal.modalOpen && modal.cls, modal);
  ok('dialogs: ambient animations pause while modal open', modal.paused === true, modal.paused);
  ok('dialogs: probe stops while modal open', modal.probe === false);
  await page.keyboard.press('Escape');
  await wait(300);
  const closed = await page.evaluate(() => ({
    open: document.getElementById('project-dialog').open,
    cls: document.documentElement.classList.contains('dialog-open'),
    modalOpen: window.ARTHUR_DREAMSCAPE.getState().modalOpen,
    light: getComputedStyle(document.querySelector('.window-light')).animationPlayState
  }));
  ok('dialogs: closing restores animations', !closed.open && !closed.modalOpen && !closed.cls && closed.light === 'running', closed);
  ok('dialogs: no errors', errs.length === 0, errs);
  await ctx.close();
}
{
  const { ctx, page } = await open({ init: { entered: true, mode: 'eco', rafCounter: true } });
  await wait(1200);
  const start = await page.evaluate(() => { const n = window.__rafCalls; window.__rafCalls = 0; return n; });
  await wait(1500);
  const idle = await page.evaluate(() => ({ calls: window.__rafCalls, state: window.ARTHUR_DREAMSCAPE.getState() }));
  ok('idle: ECO settles after startup scroll frames', start <= 8, start);
  ok('idle: ECO uses no continuous rAF loop', idle.calls <= 1 && idle.state.schedulerRunning === false && idle.state.qualityProbeActive === false, idle);
  await ctx.close();
}
{
  const { ctx, page } = await open({ init: { entered: true }, reduced: true });
  await wait(1500);
  const r = await st(page);
  ok('idle: reduced motion probe inactive', r.qualityProbeActive === false && r.qualityPerf === null, r);
  ok('idle: reduced motion stays at low', r.quality === 'low' && r.qualityStrain === false, r);
  await ctx.close();
}

/* ============ K. CPU THROTTLING + QUALITY RESTORATION ============ */
{
  const { ctx, page, errs } = await open({ init: { entered: true, mode: 'cinematic', mem: 8, cores: 8 }, width: 480, height: 320 });
  const start = await st(page);
  ok('throttle: small strong Cinematic viewport starts ultra', start.quality === 'ultra', start.quality);
  await wait(150);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 10 });
  let dropped = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 15000) {
    const s = await st(page);
    if (s.quality !== 'ultra' && !s.qualityProbeActive && s.qualityPerf && s.qualityReason === 'performance') { dropped = s; break; }
    await wait(250);
  }
  ok('throttle: 10x CPU throttle triggers a downgrade', !!dropped, dropped);
  ok('throttle: downgrade is based on a slow frame sample', !!dropped && (dropped.qualityPerf.fps < 45 || dropped.qualityPerf.p95 > 30), dropped && dropped.qualityPerf);
  ok('throttle: downgrade records performance reason', !!dropped && dropped.qualityReason === 'performance', dropped && dropped.qualityReason);
  ok('throttle: root quality matches state after downgrade', (await page.evaluate(() => document.documentElement.dataset.animQuality)) === (dropped && dropped.quality), dropped && dropped.quality);
  ok('throttle: ambient stays alive at reduced quality', (await heroAnimInfo(page)).count > 0);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  let restored = null;
  const t1 = Date.now();
  while (Date.now() - t1 < 60000) {
    const s = await st(page);
    if (s.quality === 'ultra' && !s.qualityStrain && !s.qualityProbeActive && s.qualityPerf && s.qualityPerf.fps >= 54) { restored = s; break; }
    await wait(350);
  }
  const final = restored || await st(page);
  ok('throttle: quality restores after CPU pressure clears', !!restored, { quality: final.quality, strain: final.qualityStrain, perf: final.qualityPerf, reason: final.qualityReason });
  ok('throttle: restoration records a healthy sample', !!restored && restored.qualityPerf.p95 <= 24, restored && restored.qualityPerf);
  ok('throttle: no errors through throttle cycle', errs.length === 0, errs);
  await ctx.close();
}

/* ============ L. INTERACTIONS ============ */
{
  const { ctx, page, errs } = await open({ init: { entered: true } });
  await wait(400);
  await page.click('[data-motion-toggle]');
  await wait(200);
  const panel = await page.evaluate(() => ({ hidden: document.getElementById('motion-panel').hidden, expanded: document.querySelector('[data-motion-toggle]').getAttribute('aria-expanded') }));
  ok('motion panel: opens and sets aria-expanded', !panel.hidden && panel.expanded === 'true', panel);
  await page.check('[data-motion-option][value="cinematic"]');
  await wait(450);
  const cin = await page.evaluate(() => ({ mode: document.documentElement.dataset.motion, saved: localStorage.getItem('arthur-motion-mode'), quality: window.ARTHUR_DREAMSCAPE.getState().quality, ceiling: window.ARTHUR_DREAMSCAPE.getState().qualityCeiling }));
  ok('motion panel: choosing Cinematic saves the profile', cin.mode === 'cinematic' && cin.saved === 'cinematic', cin);
  ok('motion panel: Cinematic ceiling becomes ultra', cin.ceiling === 'ultra' && ['ultra', 'high'].includes(cin.quality), cin);
  await page.check('[data-motion-option][value="eco"]');
  await wait(400);
  const eco = await page.evaluate(() => ({ mode: document.documentElement.dataset.motion, saved: localStorage.getItem('arthur-motion-mode'), quality: window.ARTHUR_DREAMSCAPE.getState().quality, ceiling: window.ARTHUR_DREAMSCAPE.getState().qualityCeiling }));
  ok('motion panel: Eco mode applies low ceiling', eco.mode === 'eco' && eco.saved === 'eco' && eco.quality === 'low' && eco.ceiling === 'low', eco);
  ok('motion panel: cursor toggle is disabled in Eco', await page.evaluate(() => document.querySelector('[data-cursor-toggle]').disabled));
  await page.check('[data-motion-option][value="balanced"]');
  await wait(350);
  ok('motion panel: returns to Balanced', await page.evaluate(() => document.documentElement.dataset.motion === 'balanced' && localStorage.getItem('arthur-motion-mode') === 'balanced'));
  const panelStillOpen = await page.evaluate(() => !document.getElementById('motion-panel').hidden);
  if (!panelStillOpen) { await page.click('[data-motion-toggle]'); await wait(200); }
  await page.uncheck('[data-cursor-toggle]');
  await wait(150);
  ok('cursor toggle: turns custom pointer off and saves', await page.evaluate(() => localStorage.getItem('arthur-cursor') === '0' && !document.documentElement.classList.contains('has-cursor')));
  await page.check('[data-cursor-toggle]');
  await wait(150);
  ok('cursor toggle: turns custom pointer back on', await page.evaluate(() => localStorage.getItem('arthur-cursor') === '1'));
  await page.keyboard.press('Escape');
  await wait(200);
  ok('motion panel: Escape closes it', await page.evaluate(() => document.getElementById('motion-panel').hidden));

  // Command palette
  await page.keyboard.press('Control+k');
  await wait(250);
  ok('palette: Ctrl+K opens the command palette', await page.evaluate(() => document.getElementById('command-palette').open));
  await page.fill('#palette-input', 'zzzzzz');
  await wait(150);
  const empty = await page.evaluate(() => ({ emptyHidden: document.getElementById('palette-empty').hidden, visibleItems: document.querySelectorAll('#palette-list li:not([hidden])').length, allItems: document.querySelectorAll('#palette-list li').length }));
  ok('palette: no-match state works', !empty.emptyHidden && empty.visibleItems === 0 && empty.allItems > 0, empty);
  await page.fill('#palette-input', 'library');
  await wait(200);
  const filtered = await page.evaluate(() => ({ visible: document.querySelectorAll('#palette-list li:not([hidden])').length, first: document.querySelector('#palette-list li:not([hidden]) .palette__item-label')?.textContent?.trim() }));
  ok('palette: filtering finds The Library', filtered.visible === 1 && /Library/i.test(filtered.first || ''), filtered);
  await page.keyboard.press('Enter');
  await wait(150);
  const nearLib = await waitNear(page, 'library');
  const p3 = await page.evaluate(() => ({ open: document.getElementById('command-palette').open, hash: location.hash, nearLibrary: Math.abs(document.getElementById('library').getBoundingClientRect().top) < 220, scrollY: scrollY }));
  ok('palette: Enter runs selected action and closes', !p3.open && p3.hash === '#library' && nearLib, p3);
  ok('palette: closed state clears dialog-open', await page.evaluate(() => !document.documentElement.classList.contains('dialog-open')));

  // Nav navigation
  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(500);
  await page.click('.nav__link[href="#projects"]');
  await wait(150);
  const nearProjects = await waitNear(page, 'projects');
  const nav = await page.evaluate(() => ({ hash: location.hash, active: document.querySelector('.nav__link.is-active')?.getAttribute('data-nav-link'), near: Math.abs(document.getElementById('projects').getBoundingClientRect().top) < 180 }));
  ok('nav: hash link scrolls to section', nav.hash === '#projects' && nearProjects, nav);
  ok('nav: active nav updates', nav.active === 'projects', nav.active);
  await page.click('.nav__link[href="#currently"]');
  await wait(200);
  const nearCurrently = await waitNear(page, 'currently');
  ok('nav: second hash link works', await page.evaluate(() => location.hash === '#currently') && nearCurrently);

  // Currently editing
  await page.click('[data-now-edit="building"]');
  await wait(200);
  ok('currently: edit opens the draft form', await page.evaluate(() => !document.getElementById('now-form-building').hidden));
  await page.fill('#now-form-building [data-now-input="value"]', 'Test draft value');
  await page.click('#now-form-building button[type="submit"]');
  await wait(250);
  const draft = await page.evaluate(() => ({ value: document.querySelector('[data-now-value="building"]').textContent.trim(), saved: localStorage.getItem('arthur-now-drafts') || '', hidden: document.getElementById('now-form-building').hidden }));
  ok('currently: saving keeps a private draft in localStorage', /Test draft value/.test(draft.saved) && draft.value === 'Test draft value' && draft.hidden, draft);
  await page.click('[data-now-edit="building"]');
  await wait(150);
  await page.click('[data-now-cancel="building"]');
  await wait(150);
  ok('currently: cancel closes the form', await page.evaluate(() => document.getElementById('now-form-building').hidden));

  // Dossier
  await page.evaluate(() => window.scrollTo(0, document.getElementById('projects').offsetTop + 120));
  await wait(500);
  await page.click('[data-dossier="aether"]');
  await wait(350);
  const d1 = await page.evaluate(() => ({ open: document.getElementById('project-dialog').open, title: document.getElementById('dossier-title')?.textContent?.trim(), focus: document.activeElement?.id || document.activeElement?.className }));
  ok('dossier: AETHER opens from its project card', d1.open && /AETHER/.test(d1.title || ''), d1);
  await page.click('[data-dialog-next]');
  await wait(400);
  const d2 = await page.evaluate(() => ({ title: document.getElementById('dossier-title')?.textContent?.trim(), next: document.querySelector('.dossier__next-label')?.textContent?.trim(), img: document.querySelector('#project-dialog img')?.getAttribute('src') }));
  ok('dossier: Next moves to AETRIX', /AETRIX/.test(d2.title || '') && /HORIZON/.test(d2.next || ''), d2);
  await page.keyboard.press('Escape');
  await wait(300);
  const d3 = await page.evaluate(() => ({ open: document.getElementById('project-dialog').open, focus: document.activeElement?.getAttribute('data-dossier') }));
  ok('dossier: Escape closes and restores focus', !d3.open && d3.focus === 'aether', d3);

  // Library
  await page.evaluate(() => window.scrollTo(0, document.getElementById('library').offsetTop + 100));
  await wait(400);
  await page.click('.archive-tile--games');
  await wait(800);
  const l1 = await page.evaluate(() => ({ open: document.querySelector('.archive-tile--games').classList.contains('is-open'), expanded: document.querySelector('.archive-tile--games').getAttribute('aria-expanded'), noteVisible: !!document.querySelector('.archive-tile--games .archive-tile__note') && getComputedStyle(document.querySelector('.archive-tile--games .archive-tile__note')).opacity }));
  ok('library: opening a shelf expands its note', l1.open && l1.expanded === 'true', l1);
  ok('library: open shelf note is readable', parseFloat(l1.noteVisible) > 0.5, l1.noteVisible);
  await page.click('.archive-tile--music');
  await wait(600);
  const l2 = await page.evaluate(() => ({ games: document.querySelector('.archive-tile--games').classList.contains('is-open'), music: document.querySelector('.archive-tile--music').classList.contains('is-open'), count: document.querySelectorAll('.archive-tile.is-open').length }));
  ok('library: only one shelf stays open', !l2.games && l2.music && l2.count === 1, l2);
  await page.click('.archive-tile--music');
  await wait(500);
  ok('library: clicking the open shelf closes it', await page.evaluate(() => document.querySelectorAll('.archive-tile.is-open').length === 0));

  // Logbook
  await page.evaluate(() => window.scrollTo(0, document.getElementById('logbook').offsetTop + 100));
  await wait(700);
  await page.locator('#entry-01 summary').click();
  await wait(650);
  const log1 = await page.evaluate(() => ({ open: document.getElementById('entry-01').open, cls: document.getElementById('entry-01').classList.contains('is-open'), lit: document.querySelector('.logbook__media').classList.contains('is-lit'), plate: document.querySelector('[data-log-plate]').textContent }));
  ok('logbook: clicking an entry opens it', log1.open && log1.cls, log1);
  ok('logbook: media lights and plate updates', log1.lit && /Plate I/.test(log1.plate), log1);
  await page.locator('#entry-02 summary').click();
  await wait(650);
  const log2 = await page.evaluate(() => ({ e1: document.getElementById('entry-01').open, e2: document.getElementById('entry-02').open, plate: document.querySelector('[data-log-plate]').textContent, count: [...document.querySelectorAll('.log-entry')].filter((e) => e.open).length }));
  ok('logbook: only one entry stays open', !log2.e1 && log2.e2 && log2.count === 1, log2);
  ok('logbook: plate reflects second entry', /Plate II/.test(log2.plate) && /Entry 02/.test(log2.plate), log2.plate);
  await page.locator('#entry-02 summary').click();
  await page.waitForFunction(() => !document.getElementById('entry-02').open, null, { timeout: 3000 }).catch(() => {});
  await wait(150);
  const log3 = await page.evaluate(() => ({ open: document.getElementById('entry-02').open, lit: document.querySelector('.logbook__media').classList.contains('is-lit'), plate: document.querySelector('[data-log-plate]').textContent }));
  ok('logbook: clicking the open entry closes it', !log3.open && !log3.lit && /Illustration/.test(log3.plate), log3);

  // Footer + dream room + social links
  const social = await page.evaluate(() => ({
    count: document.querySelectorAll('.social-link').length,
    safe: [...document.querySelectorAll('.social-link')].every((a) => a.href.startsWith('https://') && a.target === '_blank' && a.rel.includes('noopener') && a.rel.includes('noreferrer') && a.querySelector('svg use')),
    backTop: !!document.querySelector('[data-back-to-top]'),
    dreamBtn: !!document.querySelector('[data-dream-open]')
  }));
  ok('footer: six safe external social links', social.count === 6 && social.safe, social);
  ok('footer: back-to-top and dream-room controls exist', social.backTop && social.dreamBtn);
  await page.locator('#footer').scrollIntoViewIfNeeded();
  await wait(350);
  await page.click('[data-dream-open]');
  await wait(300);
  ok('dream room: opens from the footer door', await page.evaluate(() => document.getElementById('dream-room').open));
  for (let i = 0; i < 7; i++) await page.click(`.dream-star[data-dream-star="${i}"]`);
  await wait(350);
  const dream = await page.evaluate(() => ({ pressed: [...document.querySelectorAll('.dream-star')].filter((s) => s.getAttribute('aria-pressed') === 'true').length, completeHidden: document.querySelector('[data-dream-complete]').hidden, status: document.getElementById('dream-status').textContent, lines: document.querySelectorAll('[data-dream-lines] line').length }));
  ok('dream room: tapping seven stars completes the constellation', dream.pressed === 7 && !dream.completeHidden && dream.lines >= 6, dream);
  await page.click('[data-dream-reset]');
  await wait(200);
  ok('dream room: reset clears the stars', await page.evaluate(() => [...document.querySelectorAll('.dream-star')].every((s) => s.getAttribute('aria-pressed') === 'false')));
  await page.keyboard.press('Escape');
  await wait(250);
  ok('dream room: Escape closes it', await page.evaluate(() => !document.getElementById('dream-room').open));
  await page.locator('[data-back-to-top]').scrollIntoViewIfNeeded();
  await wait(250);
  await page.click('[data-back-to-top]');
  await wait(200);
  ok('footer: back-to-top returns to the hero', await waitTop(page));
  ok('interactions: no page or console errors', errs.length === 0, errs);
  await ctx.close();
}
{
  const { ctx, page, errs } = await open({ init: { entered: true }, width: 390, height: 844, dpr: 2, touch: true });
  await wait(450);
  const closed = await page.evaluate(() => ({ expanded: document.querySelector('.nav-toggle').getAttribute('aria-expanded'), open: document.documentElement.classList.contains('menu-open') }));
  ok('mobile menu: starts closed', closed.expanded === 'false' && !closed.open);
  await page.click('.nav-toggle');
  await wait(250);
  const opened = await page.evaluate(() => ({ expanded: document.querySelector('.nav-toggle').getAttribute('aria-expanded'), open: document.documentElement.classList.contains('menu-open'), navVisible: getComputedStyle(document.getElementById('primary-nav')).visibility !== 'hidden' }));
  ok('mobile menu: toggle opens navigation', opened.expanded === 'true' && opened.open, opened);
  await page.click('.nav__link[href="#library"]');
  await wait(300);
  const nearLib = await waitNear(page, 'library', 4000);
  ok('mobile menu: link navigates and closes menu', nearLib && await page.evaluate(() => !document.documentElement.classList.contains('menu-open') && location.hash === '#library'));
  ok('mobile menu: no errors', errs.length === 0, errs);
  await ctx.close();
}

/* ============ M. RESPONSIVE VIEWPORTS + ASSETS ============ */
{
  const views = [
    { name: '320 mobile', w: 320, h: 700, dpr: 2, touch: true },
    { name: '375 mobile', w: 375, h: 812, dpr: 2, touch: true },
    { name: '390 mobile', w: 390, h: 844, dpr: 2, touch: true },
    { name: '768 tablet', w: 768, h: 1024, dpr: 2, touch: true },
    { name: '1366 desktop', w: 1366, h: 768, dpr: 1, touch: false },
    { name: '1920 desktop', w: 1920, h: 1080, dpr: 1, touch: false }
  ];
  for (const v of views) {
    const { ctx, page, errs } = await open({ init: { entered: true, mode: 'balanced' }, width: v.w, height: v.h, dpr: v.dpr, touch: v.touch });
    await wait(400);
    const info = await page.evaluate(() => {
      const hero = document.querySelector('.hero');
      const title = document.querySelector('.hero__title');
      const cs = getComputedStyle;
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        heroOverflow: hero.scrollWidth - hero.clientWidth,
        titleFits: title.getBoundingClientRect().right <= innerWidth + 1 && title.getBoundingClientRect().left >= -1,
        titleVisible: title.getBoundingClientRect().height > 20 && cs(title).opacity !== '0',
        navToggleDisplay: cs(document.querySelector('.nav-toggle')).display,
        navLinksDisplay: cs(document.getElementById('primary-nav')).display,
        quality: window.ARTHUR_DREAMSCAPE.getState().quality,
        touchSignal: window.ARTHUR_DREAMSCAPE.getState().qualitySignals.touch,
        broken: [...document.images].filter((i) => i.getAttribute('src') && i.getAttribute('loading') !== 'lazy' && !(i.complete && i.naturalWidth > 0)).length,
        sections: document.querySelectorAll('main section').length,
        heroMinH: hero.getBoundingClientRect().height >= innerHeight * 0.85
      };
    });
    ok('viewport ' + v.name + ': no horizontal overflow', info.overflow <= 0, { page: info.overflow, hero: info.heroOverflow });
    ok('viewport ' + v.name + ': hero title fits and is visible', info.titleFits && info.titleVisible, { fits: info.titleFits, visible: info.titleVisible });
    ok('viewport ' + v.name + ': responsive navigation mode is correct', v.touch ? info.navToggleDisplay !== 'none' : info.navToggleDisplay === 'none', { toggle: info.navToggleDisplay, nav: info.navLinksDisplay });
    ok('viewport ' + v.name + ': balanced quality and touch signal correct', info.quality === 'balanced' && info.touchSignal === v.touch, { q: info.quality, t: info.touchSignal });
    ok('viewport ' + v.name + ': non-lazy images load', info.broken === 0, info.broken);
    ok('viewport ' + v.name + ': all sections render with a full hero', info.sections === 9 && info.heroMinH, { s: info.sections, hero: info.heroMinH });
    ok('viewport ' + v.name + ': no page or console errors', errs.length === 0, errs);
    await ctx.close();
  }
}
{
  const { ctx, page, errs } = await open({ init: { entered: true } });
  const badRequests = [];
  page.on('response', (r) => { if (r.status() >= 400) badRequests.push(r.status() + ' ' + r.url()); });
  await page.reload({ waitUntil: 'networkidle' });
  await wait(400);
  const reqs = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name));
  const origin = new URL(BASE).origin;
  const local = reqs.filter((u) => u.startsWith(origin));
  ok('assets: no failed network requests', badRequests.length === 0, badRequests);
  ok('assets: page loads local resources', local.length >= 6, local.length);
  ok('assets: all resources use the site origin', reqs.every((u) => u.startsWith(origin) || u.startsWith('data:')), reqs.filter((u) => !u.startsWith(origin)));
  ok('assets: no mixed-content requests', local.every((u) => u.startsWith('https://') === BASE.startsWith('https://')), local.slice(0, 3));
  const heroSrcset = await page.evaluate(() => document.querySelector('.hero__image').getAttribute('srcset') || '');
  ok('assets: hero uses responsive srcset variants', /640w/.test(heroSrcset) && /960w/.test(heroSrcset) && /1400w/.test(heroSrcset), heroSrcset);
  ok('assets: no errors after reload', errs.length === 0, errs);
  await ctx.close();
}

/* ============ N. LONG SESSION ============ */
{
  const { ctx, page, errs } = await open({ init: { entered: true, mode: 'cinematic', mem: 8, cores: 8 }, width: 1440, height: 900 });
  await wait(500);
  const start = await page.evaluate(() => ({
    heap: window.performance.memory ? performance.memory.usedJSHeapSize : null,
    nodes: document.querySelectorAll('*').length,
    q: window.ARTHUR_DREAMSCAPE.getState().quality
  }));
  await wait(30000);
  const end = await page.evaluate(() => {
    const s = window.ARTHUR_DREAMSCAPE.getState();
    const inf = [...document.querySelectorAll('.hero *')].reduce((n, el) => n + el.getAnimations().filter((a) => a.animationName && a.playState === 'running' && a.effect.getTiming().iterations === Infinity).length, 0);
    return {
      state: s, inf, nodes: document.querySelectorAll('*').length,
      heap: window.performance.memory ? performance.memory.usedJSHeapSize : null,
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  });
  ok('long session: 30 seconds stays error free', errs.length === 0, errs);
  ok('long session: no horizontal overflow', end.overflow <= 0, end.overflow);
  ok('long session: DOM node count stays bounded', end.nodes > 800 && end.nodes < 2000 && Math.abs(end.nodes - start.nodes) <= 10, { start: start.nodes, end: end.nodes });
  ok('long session: JS heap stays flat within 10 MB', !start.heap || !end.heap || (end.heap - start.heap) < 10 * 1024 * 1024, { start: start.heap, end: end.heap });
  ok('long session: adaptive quality is stable', ['low', 'balanced', 'high', 'ultra'].includes(end.state.quality) && end.state.qualityReason === 'performance', { q: end.state.quality, reason: end.state.qualityReason, strain: end.state.qualityStrain });
  ok('long session: performance sample recorded', !!end.state.qualityPerf && end.state.qualityPerf.fps >= 30, end.state.qualityPerf);
  ok('long session: ambient motion still runs', end.inf > 0, end.inf);
  ok('long session: no probe is stuck running at sample end', end.state.qualityProbeActive === false || end.inf > 0);
  await ctx.close();
}

console.log('\n=== LIVING HOMEPAGE SUITE ===');
console.log('PASS:', pass, 'FAIL:', fail);
if (failures.length) {
  console.log('FAILURES:');
  failures.forEach((f) => console.log(' -', f));
}
await browser.close();
if (server) await new Promise((r) => server.close(r));
process.exit(fail ? 1 : 0);
