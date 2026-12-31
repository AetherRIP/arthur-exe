#!/usr/bin/env node
/*
 * ARTHUR.EXE — adaptive animation benchmark.
 *
 * Measures initial quality, final adaptive quality and frame pace in headless
 * Chromium. In this environment Chromium uses SwiftShader software rendering:
 * these numbers are simulated and do NOT prove performance on physical devices
 * or GPUs. A short static server is started automatically unless BASE is set.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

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

const GPU = process.env.BENCH_GPU === '1';
const browser = await chromium.launch({
  headless: true,
  args: GPU ? ['--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl'] : []
});
const rendererPage = await browser.newPage();
await rendererPage.goto('about:blank');
const webglRenderer = await rendererPage.evaluate(() => {
  const c = document.createElement('canvas');
  const g = c.getContext('webgl') || c.getContext('experimental-webgl');
  if (!g) return 'WebGL unavailable';
  const ext = g.getExtension('WEBGL_debug_renderer_info');
  return ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER);
});
await rendererPage.close();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const st = (page) => page.evaluate(() => window.ARTHUR_DREAMSCAPE.getState());
const results = [];

async function open(opts) {
  const { init = {}, width = 1440, height = 900, dpr = 1, touch = false, reduced = false } = opts;
  const ctx = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: dpr,
    hasTouch: touch, isMobile: touch,
    reducedMotion: reduced ? 'reduce' : 'no-preference'
  });
  await ctx.addInitScript(({ mode, mem, cores }) => {
    if (mem !== undefined) Object.defineProperty(navigator, 'deviceMemory', { get: () => mem, configurable: true });
    if (cores !== undefined) Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => cores, configurable: true });
    try { sessionStorage.setItem('arthur-entered', '1'); } catch (err) {}
    if (mode) { try { localStorage.setItem('arthur-motion-mode', mode); } catch (err) {} }
  }, { mode: init.mode || '', mem: init.mem, cores: init.cores });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(BASE, { waitUntil: 'load' });
  return { ctx, page, errs };
}

function heroAnimNames(page) {
  return page.evaluate(() => {
    const names = {};
    let count = 0;
    for (const el of document.querySelectorAll('.hero *')) {
      for (const a of el.getAnimations()) {
        if (!a.animationName || a.playState !== 'running' || a.effect.getTiming().iterations !== Infinity) continue;
        names[a.animationName] = (names[a.animationName] || 0) + 1;
        count += 1;
      }
    }
    return { count, names };
  });
}

async function measure(page, cdp, ms = 2500) {
  const metricsBefore = cdp ? await cdp.send('Performance.getMetrics') : null;
  const fpsPromise = page.evaluate((duration) => new Promise((resolve) => {
    let frames = 0;
    const start = performance.now();
    let last = start;
    const deltas = [];
    function tick(now) {
      frames += 1;
      if (now - last < 250) deltas.push(now - last);
      last = now;
      if (now - start < duration) requestAnimationFrame(tick);
      else {
        deltas.sort((a, b) => a - b);
        const avg = (now - start) / frames;
        const p95 = deltas.length ? deltas[Math.min(deltas.length - 1, Math.floor(deltas.length * 0.95))] : 0;
        resolve({ fps: Math.round(frames / ((now - start) / 1000) * 10) / 10, avg: Math.round(avg * 10) / 10, p95: Math.round(p95 * 10) / 10 });
      }
    }
    requestAnimationFrame(tick);
  }), ms);
  const fps = await fpsPromise;
  let cpuPct = null;
  if (cdp) {
    const metricsAfter = await cdp.send('Performance.getMetrics');
    const pick = (m, k) => (m.metrics.find((x) => x.name === k) || {}).value || 0;
    const task = pick(metricsAfter, 'TaskDuration') - pick(metricsBefore, 'TaskDuration');
    const dur = pick(metricsAfter, 'Timestamp') - pick(metricsBefore, 'Timestamp');
    cpuPct = dur > 0 ? Math.round((task / dur) * 1000) / 10 : null;
  }
  return { ...fps, cpuPct };
}

async function runScenario(name, opts, timeout = 24000) {
  const { ctx, page, errs } = await open(opts);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  await wait(350);
  const initial = await st(page);
  const mode = initial.mode;
  let final = initial;
  if (mode === 'eco' || initial.reduced) {
    await wait(1400);
    final = await st(page);
  } else {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const s = await st(page);
      if (s.qualityPerf && !s.qualityProbeActive) {
        const healthy = s.qualityPerf.fps >= 54 && s.qualityPerf.p95 <= 24;
        if (healthy || s.qualityMinimal) { final = s; break; }
      }
      await wait(250);
    }
    if (!final.qualityPerf || final.qualityProbeActive) final = await st(page);
  }
  await wait(500);
  const fps = await measure(page, cdp, 2500);
  const anim = await heroAnimNames(page);
  const finalState = await st(page);
  const heap = await page.evaluate(() => window.performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1024 / 10) / 10 : null);
  const row = {
    name,
    graphics: webglRenderer,
    viewport: `${opts.width || 1440}x${opts.height || 900}${(opts.dpr || 1) > 1 ? '@' + (opts.dpr || 1) + 'x' : ''}${opts.touch ? ' touch' : ''}`,
    profile: mode + (finalState.reduced ? ' + reduced' : ''),
    initialQuality: initial.quality,
    finalQuality: finalState.quality + (finalState.qualityStrain ? ' + strain' : '') + (finalState.qualityMinimal ? ' + minimal' : ''),
    reason: finalState.qualityReason,
    probeFps: finalState.qualityPerf ? finalState.qualityPerf.fps : null,
    probeP95: finalState.qualityPerf ? finalState.qualityPerf.p95 : null,
    measuredFps: fps.fps,
    measuredP95: fps.p95,
    rendererCpuPct: fps.cpuPct,
    heroAnimations: anim.count,
    animationNames: anim.names,
    heapMB: heap,
    errors: errs.length
  };
  results.push(row);
  console.log(JSON.stringify(row));
  await ctx.close();
  return row;
}

console.log('BASE', BASE);
console.log('Browser: headless Chromium');
console.log('WebGL renderer:', webglRenderer);
console.log(GPU ? 'Mode: BENCH_GPU=1 (physical GPU request)' : 'Mode: default (software/SwiftShader simulation)');

await runScenario('desktop balanced', { init: { mode: 'balanced', mem: 8, cores: 8 }, width: 1440, height: 900 });
await runScenario('desktop cinematic', { init: { mode: 'cinematic', mem: 8, cores: 8 }, width: 1440, height: 900 });
await runScenario('desktop eco', { init: { mode: 'eco', mem: 8, cores: 8 }, width: 1440, height: 900 });
await runScenario('desktop reduced motion', { init: { mode: 'cinematic', mem: 8, cores: 8 }, width: 1440, height: 900, reduced: true });
await runScenario('mobile cinematic', { init: { mode: 'cinematic', mem: 8, cores: 8 }, width: 390, height: 844, dpr: 2, touch: true });
await runScenario('mobile balanced', { init: { mode: 'balanced', mem: 8, cores: 8 }, width: 390, height: 844, dpr: 2, touch: true });
await runScenario('mobile eco', { init: { mode: 'eco', mem: 8, cores: 8 }, width: 390, height: 844, dpr: 2, touch: true });
await runScenario('phone 320 balanced', { init: { mode: 'balanced', mem: 8, cores: 8 }, width: 320, height: 700, dpr: 2, touch: true });
await runScenario('phone 375 balanced', { init: { mode: 'balanced', mem: 8, cores: 8 }, width: 375, height: 812, dpr: 2, touch: true });
await runScenario('tablet 768 cinematic', { init: { mode: 'cinematic', mem: 8, cores: 8 }, width: 768, height: 1024, dpr: 2, touch: true });
await runScenario('desktop 1366 balanced', { init: { mode: 'balanced', mem: 8, cores: 8 }, width: 1366, height: 768 });
await runScenario('desktop 1920 balanced', { init: { mode: 'balanced', mem: 8, cores: 8 }, width: 1920, height: 1080 });

/* 10x CPU throttle on a small strong viewport: starts ULTRA, must drop, then restore. */
{
  const { ctx, page, errs } = await open({ init: { mode: 'cinematic', mem: 8, cores: 8 }, width: 480, height: 320 });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  const initial = await st(page);
  await wait(150);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 10 });
  let dropped = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 15000) {
    const s = await st(page);
    if (s.quality !== 'ultra' && !s.qualityProbeActive && s.qualityPerf && s.qualityReason === 'performance') { dropped = s; break; }
    await wait(250);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  let restored = null;
  const t1 = Date.now();
  while (Date.now() - t1 < 60000) {
    const s = await st(page);
    if (s.quality === 'ultra' && !s.qualityStrain && !s.qualityProbeActive && s.qualityPerf && s.qualityPerf.fps >= 54) { restored = s; break; }
    await wait(350);
  }
  const fps = await measure(page, cdp, 2500);
  const row = {
    name: '10x CPU throttle',
    graphics: webglRenderer,
    viewport: '480x320',
    profile: 'cinematic',
    initialQuality: initial.quality,
    finalQuality: (restored ? restored.quality : (await st(page)).quality),
    droppedTo: dropped ? dropped.quality : null,
    droppedProbe: dropped ? dropped.qualityPerf : null,
    restoredProbe: restored ? restored.qualityPerf : null,
    restoreSeconds: restored ? Math.round((Date.now() - t0) / 100) / 10 : null,
    measuredFps: fps.fps,
    measuredP95: fps.p95,
    rendererCpuPct: fps.cpuPct,
    errors: errs.length
  };
  results.push(row);
  console.log(JSON.stringify(row));
  await ctx.close();
}

/* 30-second session on desktop CINEMATIC. */
{
  const { ctx, page, errs } = await open({ init: { mode: 'cinematic', mem: 8, cores: 8 }, width: 1440, height: 900 });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  await wait(1500);
  const before = await page.evaluate(() => ({
    heap: window.performance.memory ? performance.memory.usedJSHeapSize : null,
    nodes: document.querySelectorAll('*').length
  }));
  const m0 = await cdp.send('Performance.getMetrics');
  const start = Date.now();
  await wait(30000);
  const m1 = await cdp.send('Performance.getMetrics');
  const after = await page.evaluate(() => ({
    heap: window.performance.memory ? performance.memory.usedJSHeapSize : null,
    nodes: document.querySelectorAll('*').length,
    state: window.ARTHUR_DREAMSCAPE.getState(),
    overflow: document.documentElement.scrollWidth - innerWidth
  }));
  const pick = (m, k) => (m.metrics.find((x) => x.name === k) || {}).value || 0;
  const elapsed = pick(m1, 'Timestamp') - pick(m0, 'Timestamp');
  const task = pick(m1, 'TaskDuration') - pick(m0, 'TaskDuration');
  const row = {
    name: '30s long session',
    graphics: webglRenderer,
    viewport: '1440x900',
    profile: 'cinematic',
    finalQuality: after.state.quality + (after.state.qualityStrain ? ' + strain' : '') + (after.state.qualityMinimal ? ' + minimal' : ''),
    seconds: Math.round((Date.now() - start) / 100) / 10,
    heapBeforeMB: before.heap === null ? null : Math.round(before.heap / 1024 / 10) / 10,
    heapAfterMB: after.heap === null ? null : Math.round(after.heap / 1024 / 10) / 10,
    heapGrowthMB: before.heap === null ? null : Math.round((after.heap - before.heap) / 1024 / 10) / 10,
    rendererCpuPct: elapsed > 0 ? Math.round((task / elapsed) * 1000) / 10 : null,
    nodesBefore: before.nodes,
    nodesAfter: after.nodes,
    overflow: after.overflow,
    errors: errs.length
  };
  results.push(row);
  console.log(JSON.stringify(row));
  await ctx.close();
}

await browser.close();
if (server) await new Promise((r) => server.close(r));
console.log('\n=== SUMMARY ===');
for (const r of results) {
  if (r.name === '10x CPU throttle') {
    console.log(`${r.name} [${r.viewport} ${r.profile}]: ${r.initialQuality} -> ${r.droppedTo} -> ${r.finalQuality}; drop probe ${JSON.stringify(r.droppedProbe)}; restored probe ${JSON.stringify(r.restoredProbe)}; measured ${r.measuredFps} FPS / p95 ${r.measuredP95} ms`);
  } else if (r.name === '30s long session') {
    console.log(`${r.name}: final ${r.finalQuality}; heap ${r.heapBeforeMB} -> ${r.heapAfterMB} MB (growth ${r.heapGrowthMB} MB); CPU ${r.rendererCpuPct}%; nodes ${r.nodesBefore} -> ${r.nodesAfter}; overflow ${r.overflow}; errors ${r.errors}`);
  } else {
    console.log(`${r.name} [${r.viewport} ${r.profile}]: ${r.initialQuality} -> ${r.finalQuality}; probe ${r.probeFps} FPS / p95 ${r.probeP95} ms; measured ${r.measuredFps} FPS / p95 ${r.measuredP95} ms; CPU ${r.rendererCpuPct}%; hero animations ${r.heroAnimations}; errors ${r.errors}`);
  }
}
