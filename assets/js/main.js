/* ==========================================================================
   ARTHUR.EXE — DIGITAL DREAMSCAPE
   Shared scheduler, motion profiles, entrance and scroll engine first;
   pointer, meteors, sections, dialogs, palette and dream room after.
   No canvas, no WebGL, no external libraries.
   ========================================================================== */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var $ = function (sel, scope) { return (scope || doc).querySelector(sel); };
  var $$ = function (sel, scope) { return Array.prototype.slice.call((scope || doc).querySelectorAll(sel)); };

  var reduceQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var finePointerQuery = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : null;
  var coarsePointerQuery = window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;

  var STORE_MOTION = 'arthur-motion-mode';
  var STORE_CURSOR = 'arthur-cursor';
  var STORE_NOW = 'arthur-now-drafts';
  var MODE_LABELS = { eco: 'Eco', balanced: 'Balanced', cinematic: 'Cinematic' };
  var MODES = ['eco', 'balanced', 'cinematic'];
  var QUALITY_ORDER = ['low', 'balanced', 'high', 'ultra'];
  var QUALITY_LABELS = { low: 'Low', balanced: 'Balanced', high: 'High', ultra: 'Ultra' };
  var PROJECT_ORDER = ['aether', 'aetrix', 'horizon'];

  var state = {
    mode: 'balanced',
    reduced: false,
    cursorPref: true,
    finePointer: false,
    tabVisible: true,
    heroVisible: false,
    modalOpen: false,
    menuOpen: false,
    paletteOpen: false,
    dreamOpen: false,
    dossierOpen: false,
    pointerSeen: false,
    loaded: false,
    quality: 'balanced',
    qualityDevice: 'balanced',
    qualityPerfCap: 'ultra',
    qualityCeiling: 'balanced',
    qualityReason: 'initial',
    lastPerf: null,
    qualityProbeActive: false,
    qualityStrain: false,
    qualityMinimal: false
  };

  function rand(min, max) { return min + Math.random() * (max - min); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function safeGet(key, fallback) {
    try { var v = window.localStorage.getItem(key); return v === null ? fallback : v; } catch (err) { return fallback; }
  }
  function safeSet(key, value) {
    try { window.localStorage.setItem(key, value); return true; } catch (err) { return false; }
  }
  function setStatus(el, message) {
    if (!el) return;
    el.textContent = '';
    window.setTimeout(function () { el.textContent = message; }, 40);
  }
  function isTypingTarget(target) {
    return !!(target && target.closest && target.closest('input, textarea, select, [contenteditable="true"]'));
  }
  function motionActive() { return !state.reduced && state.mode !== 'eco'; }
  function motionLoops() { return !state.reduced && (state.mode === 'balanced' || state.mode === 'cinematic'); }
  function cursorAllowed() {
    return state.cursorPref && state.finePointer && !state.reduced && state.mode !== 'eco' && !state.modalOpen && !state.menuOpen;
  }
  function onDialogChange() { updateModalState(); }

  /* ------------------------------------------------------------------
     Device-adaptive animation quality
     Internal levels: low -> balanced -> high -> ultra.
     Hints choose a starting level; measured frame pacing adapts it.
     No single hardware hint can force a device to low by itself.
     ------------------------------------------------------------------ */
  function qualityRank(q) {
    var i = QUALITY_ORDER.indexOf(q);
    return i === -1 ? 0 : i;
  }
  function qualityMin(a, b) {
    return qualityRank(a) <= qualityRank(b) ? a : b;
  }
  function qualityCeilingFor(mode, reduced) {
    if (reduced || mode === 'eco') return 'low';
    if (mode === 'cinematic') return 'ultra';
    return 'balanced';
  }
  function deviceSignals() {
    var mem = (typeof navigator.deviceMemory === 'number' && isFinite(navigator.deviceMemory)) ? navigator.deviceMemory : null;
    var cores = (typeof navigator.hardwareConcurrency === 'number' && isFinite(navigator.hardwareConcurrency)) ? navigator.hardwareConcurrency : null;
    var w = window.innerWidth || doc.documentElement.clientWidth || 1280;
    var h = window.innerHeight || doc.documentElement.clientHeight || 720;
    var dpr = window.devicePixelRatio || 1;
    var coarse = !!(coarsePointerQuery && coarsePointerQuery.matches);
    var fine = !!(finePointerQuery && finePointerQuery.matches);
    var touch = coarse && !fine;
    if (!touch && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 0 && !fine) touch = true;
    return {
      memory: mem,
      cores: cores,
      touch: touch,
      width: w,
      height: h,
      dpr: dpr,
      pixels: w * h * dpr * dpr
    };
  }
  function deviceTargetQuality() {
    if (state.reduced || state.mode === 'eco') return 'low';
    var s = deviceSignals();
    var score = 2;
    var lowFlags = 0;
    if (!s.touch && s.width >= 1200) score += 1;
    if (s.cores !== null) {
      if (s.cores >= 8) score += 2;
      else if (s.cores >= 4) score += 1;
      else if (s.cores <= 2) score -= 1;
      if (s.cores <= 2) lowFlags += 1;
    }
    if (s.memory !== null) {
      if (s.memory >= 8) score += 2;
      else if (s.memory >= 4) score += 1;
      else if (s.memory <= 2) score -= 1;
      if (s.memory <= 2) lowFlags += 1;
    }
    if (s.cores !== null && s.memory !== null && s.cores <= 2 && s.memory <= 2) score -= 2;
    if (s.pixels > 8500000) score -= 1;
    if (s.pixels > 14000000) lowFlags += 1;
    var target;
    if (score >= 6) target = 'ultra';
    else if (score >= 3) target = 'high';
    else if (score >= 2) target = 'balanced';
    else target = 'low';
    // One weak hint alone is not enough to start in the lowest level.
    if (target === 'low' && lowFlags < 2) target = 'balanced';
    if (s.touch) {
      // Touch lowers the ceiling to protect battery and thermals, but a flagship
      // phone with strong memory/core hints can still use the HIGH tier.
      var touchCap = 'balanced';
      if (s.width >= 900) touchCap = 'high';
      else if (s.memory !== null && s.memory >= 8 && s.cores !== null && s.cores >= 8 && s.pixels <= 2500000) touchCap = 'high';
      target = qualityMin(target, touchCap);
    }
    return qualityMin(target, qualityCeilingFor(state.mode, state.reduced));
  }
  function effectiveQuality() {
    var ceiling = qualityCeilingFor(state.mode, state.reduced);
    state.qualityCeiling = ceiling;
    return qualityMin(qualityMin(state.qualityDevice, state.qualityPerfCap), ceiling);
  }
  function parallaxAllowed() {
    return !state.reduced && state.mode !== 'eco' && state.finePointer &&
      state.quality !== 'low' && !state.modalOpen && !state.menuOpen && state.heroVisible;
  }
  function parallaxFactor() {
    if (!parallaxAllowed()) return 0;
    if (state.quality === 'ultra') return 1;
    if (state.quality === 'high') return 0.78;
    return 0.36;
  }
  function clearHeroParallax() {
    var hero = heroEl || $('#home');
    if (!hero) return;
    ['--px', '--py', '--lx', '--ly'].forEach(function (p) { hero.style.removeProperty(p); });
    hero.classList.remove('has-pointer');
    setNearStar(null);
  }
  function applyQualityAttrs() {
    root.setAttribute('data-anim-quality', state.quality);
    if (state.qualityStrain) root.setAttribute('data-anim-strain', 'true');
    else root.removeAttribute('data-anim-strain');
    if (state.qualityMinimal) root.setAttribute('data-anim-minimal', 'true');
    else root.removeAttribute('data-anim-minimal');
  }
  function syncQuality(reason) {
    var next = effectiveQuality();
    var changed = next !== state.quality;
    state.quality = next;
    state.qualityReason = reason || state.qualityReason;
    if (next !== 'low' || state.mode === 'eco' || state.reduced) {
      state.qualityStrain = false;
      state.qualityMinimal = false;
    }
    applyQualityAttrs();
    if (state.quality === 'low' || !parallaxAllowed()) clearHeroParallax();
    if (changed) {
      state.qualityProbeActive = false;
      if (state.mode === 'eco' || state.reduced) resetPointerEffects();
    }
    return changed;
  }
  function refreshDeviceQuality(reason) {
    var prev = state.quality;
    state.qualityDevice = deviceTargetQuality();
    state.qualityCeiling = qualityCeilingFor(state.mode, state.reduced);
    if (!state.qualityPerfCap) state.qualityPerfCap = 'ultra';
    state.quality = effectiveQuality();
    state.qualityReason = reason || state.qualityReason;
    if (state.quality !== 'low' || state.mode === 'eco' || state.reduced || reason === 'mode' || reason === 'reduced' || reason === 'reduced-off') {
      state.qualityStrain = false;
      state.qualityMinimal = false;
    }
    applyQualityAttrs();
    if (state.quality === 'low' || !parallaxAllowed()) clearHeroParallax();
    return prev !== state.quality;
  }

  /* Frame-pacing probe: short rAF bursts, never a permanent loop. */
  var QUALITY_PROBE = {
    raf: 0,
    timer: 0,
    active: false,
    startedAt: 0,
    lastAt: 0,
    deltas: [],
    healthy: 0,
    lastChangeAt: -1e9
  };
  var PROBE_MS = 1700;
  var PROBE_MAX_MS = 5000;
  var PROBE_MIN_DELTAS = 4;

  function qualityAnimationsActive() {
    return state.loaded && state.tabVisible && state.heroVisible && !state.modalOpen &&
      !state.reduced && state.mode !== 'eco' && !doc.hidden;
  }
  function qualityProbeNeeded() {
    // Keep sampling whenever ambient motion is active. Even at LOW (or the
    // device's own cap) a slow device can enter strain, and a recovered
    // device can climb back up.
    return qualityAnimationsActive();
  }
  function nowMs() {
    return (window.performance && window.performance.now) ? window.performance.now() : Date.now();
  }
  function stopQualityProbe() {
    if (QUALITY_PROBE.timer) {
      window.clearTimeout(QUALITY_PROBE.timer);
      QUALITY_PROBE.timer = 0;
    }
    if (QUALITY_PROBE.raf) {
      window.cancelAnimationFrame(QUALITY_PROBE.raf);
      QUALITY_PROBE.raf = 0;
    }
    QUALITY_PROBE.active = false;
    state.qualityProbeActive = false;
  }
  function scheduleQualityProbe(delay) {
    if (QUALITY_PROBE.active) return;
    if (QUALITY_PROBE.timer) window.clearTimeout(QUALITY_PROBE.timer);
    QUALITY_PROBE.timer = 0;
    if (!qualityProbeNeeded()) return;
    var wait = typeof delay === 'number' ? delay : 900;
    QUALITY_PROBE.timer = window.setTimeout(beginQualityProbe, Math.max(0, wait));
  }
  function beginQualityProbe() {
    QUALITY_PROBE.timer = 0;
    if (QUALITY_PROBE.active || !qualityProbeNeeded()) return;
    QUALITY_PROBE.active = true;
    state.qualityProbeActive = true;
    QUALITY_PROBE.startedAt = nowMs();
    QUALITY_PROBE.lastAt = 0;
    QUALITY_PROBE.deltas = [];
    QUALITY_PROBE.raf = window.requestAnimationFrame(qualityProbeFrame);
  }
  function qualityProbeFrame(now) {
    if (!QUALITY_PROBE.active) return;
    if (!qualityProbeNeeded()) {
      stopQualityProbe();
      return;
    }
    if (!QUALITY_PROBE.lastAt) {
      QUALITY_PROBE.lastAt = now;
    } else {
      var dt = now - QUALITY_PROBE.lastAt;
      QUALITY_PROBE.lastAt = now;
      // Keep very slow frames too: a device at 2-5 FPS must still be seen as
      // overloaded instead of hiding in a discarded delta.
      if (dt > 0 && dt < 1200) QUALITY_PROBE.deltas.push(dt);
    }
    var elapsed = now - QUALITY_PROBE.startedAt;
    var enough = elapsed >= PROBE_MS && QUALITY_PROBE.deltas.length >= PROBE_MIN_DELTAS;
    if (!enough && elapsed < PROBE_MAX_MS) {
      QUALITY_PROBE.raf = window.requestAnimationFrame(qualityProbeFrame);
    } else {
      finishQualityProbe(now);
    }
  }
  function finishQualityProbe(now) {
    QUALITY_PROBE.active = false;
    state.qualityProbeActive = false;
    QUALITY_PROBE.raf = 0;
    var deltas = QUALITY_PROBE.deltas;
    var healthyPace = false;
    var canRestore = false;
    var action = 'none';
    if (deltas.length >= 2) {
      var sum = 0;
      for (var i = 0; i < deltas.length; i++) sum += deltas[i];
      var avg = sum / deltas.length;
      var sorted = deltas.slice().sort(function (a, b) { return a - b; });
      var p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
      var fps = 1000 / Math.max(1, avg);
      state.lastPerf = {
        fps: Math.round(fps * 10) / 10,
        avgFrame: Math.round(avg * 10) / 10,
        p95: Math.round(p95 * 10) / 10,
        frames: deltas.length
      };
      // Wide hysteresis: drop below 45 FPS / p95 30 ms, restore only above
      // 54 FPS / p95 24 ms after two healthy samples and a 12 s cooldown.
      var severe = fps < 30 || p95 > 50;
      var slow = fps < 45 || p95 > 30;
      var currentRank = qualityRank(state.quality);
      var maxAllowed = qualityMin(state.qualityDevice, qualityCeilingFor(state.mode, state.reduced));
      canRestore = currentRank < qualityRank(maxAllowed);
      healthyPace = fps >= 54 && p95 <= 24;
      if (severe || slow) {
        if (currentRank > 0) {
          state.qualityPerfCap = QUALITY_ORDER[currentRank - 1];
          state.qualityStrain = false;
          state.qualityMinimal = false;
          QUALITY_PROBE.healthy = 0;
          QUALITY_PROBE.lastChangeAt = now;
          syncQuality('performance');
          action = 'drop';
        } else if (!state.qualityStrain) {
          state.qualityStrain = true;
          state.qualityMinimal = false;
          QUALITY_PROBE.healthy = 0;
          QUALITY_PROBE.lastChangeAt = now;
          syncQuality('performance');
          action = 'strain';
        } else if (!state.qualityMinimal) {
          state.qualityMinimal = true;
          QUALITY_PROBE.healthy = 0;
          QUALITY_PROBE.lastChangeAt = now;
          syncQuality('performance');
          action = 'minimal';
        } else {
          action = 'floor';
        }
      } else if (healthyPace) {
        if (state.qualityMinimal) {
          if (now - QUALITY_PROBE.lastChangeAt >= 12000) {
            QUALITY_PROBE.healthy += 1;
            if (QUALITY_PROBE.healthy >= 2) {
              state.qualityMinimal = false;
              QUALITY_PROBE.healthy = 0;
              syncQuality('performance');
              action = 'restore-minimal';
            }
          } else {
            QUALITY_PROBE.healthy = 0;
          }
        } else if (state.qualityStrain) {
          if (now - QUALITY_PROBE.lastChangeAt >= 12000) {
            QUALITY_PROBE.healthy += 1;
            if (QUALITY_PROBE.healthy >= 2) {
              state.qualityStrain = false;
              QUALITY_PROBE.healthy = 0;
              syncQuality('performance');
              action = 'restore-strain';
            }
          } else {
            QUALITY_PROBE.healthy = 0;
          }
        } else if (canRestore) {
          if (now - QUALITY_PROBE.lastChangeAt >= 12000) {
            QUALITY_PROBE.healthy += 1;
            if (QUALITY_PROBE.healthy >= 2) {
              var nextRank = Math.min(qualityRank(maxAllowed), currentRank + 1);
              state.qualityPerfCap = QUALITY_ORDER[nextRank];
              QUALITY_PROBE.healthy = 0;
              syncQuality('performance');
              action = 'restore';
            }
          } else {
            QUALITY_PROBE.healthy = 0;
          }
        } else {
          QUALITY_PROBE.healthy = 0;
        }
      } else {
        QUALITY_PROBE.healthy = 0;
      }
    }
    // Step down quickly while a device is overloaded; settle to a slow
    // cadence once stable or once the floor is reached.
    var nextDelay = 9000;
    if (action === 'drop' || action === 'strain' || action === 'minimal') nextDelay = 1500;
    else if (QUALITY_PROBE.healthy > 0 || (healthyPace && (state.qualityMinimal || state.qualityStrain || canRestore))) nextDelay = 4000;
    else if (state.quality === 'low') nextDelay = 15000;
    scheduleQualityProbe(nextDelay);
  }

  /* ------------------------------------------------------------------
     Shared animation scheduler
     One requestAnimationFrame at a time, only while jobs are pending.
     Jobs return false (or nothing) to finish, true to keep going.
     ------------------------------------------------------------------ */
  var Scheduler = (function () {
    var jobs = new Map();
    var rafId = 0;
    var paused = false;

    function frame(now) {
      rafId = 0;
      if (paused) return;
      jobs.forEach(function (meta, fn) {
        var keep = false;
        try { keep = fn(now, meta) === true; } catch (err) { keep = false; }
        if (!keep) jobs.delete(fn);
      });
      if (jobs.size && !rafId && !paused) rafId = window.requestAnimationFrame(frame);
    }
    function schedule() {
      if (paused || rafId || !jobs.size) return;
      rafId = window.requestAnimationFrame(frame);
    }
    function add(fn, meta) {
      jobs.set(fn, meta || {});
      schedule();
    }
    function remove(fn) {
      jobs.delete(fn);
      if (!jobs.size && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }
    function setPaused(value) {
      paused = !!value;
      if (paused) {
        if (rafId) window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else {
        schedule();
      }
    }
    return {
      add: add,
      remove: remove,
      has: function (fn) { return jobs.has(fn); },
      setPaused: setPaused,
      size: function () { return jobs.size; },
      running: function () { return !!rafId; }
    };
  })();

  /* Motion profiles --------------------------------------------------- */
  var modeSubscribers = [];

  function readMode() {
    var saved = root.getAttribute('data-motion') || safeGet(STORE_MOTION, 'balanced');
    return MODES.indexOf(saved) !== -1 ? saved : 'balanced';
  }

  function syncModeUI() {
    $$('[data-motion-option]').forEach(function (radio) { radio.checked = radio.value === state.mode; });
    var val = $('[data-motion-value]');
    if (val) val.textContent = MODE_LABELS[state.mode];
    var toggle = $('[data-motion-toggle]');
    if (toggle) toggle.setAttribute('aria-label', 'Motion mode: ' + MODE_LABELS[state.mode] + '. Open motion settings.');
  }

  function applyMode(mode, announce) {
    if (MODES.indexOf(mode) === -1) mode = 'balanced';
    state.mode = mode;
    root.setAttribute('data-motion', mode);
    safeSet(STORE_MOTION, mode);
    syncModeUI();
    if (announce) {
      setStatus($('#motion-status'), 'Motion mode: ' + MODE_LABELS[mode] + (state.reduced ? '. System reduced motion is on.' : '.'));
    }
    stopQualityProbe();
    state.qualityPerfCap = 'ultra';
    state.qualityStrain = false;
    state.qualityMinimal = false;
    if (typeof QUALITY_PROBE !== 'undefined') QUALITY_PROBE.healthy = 0;
    refreshDeviceQuality('mode');
    syncCursorUI();
    modeSubscribers.forEach(function (fn) { try { fn(mode); } catch (err) {} });
    if (mode === 'eco' || state.reduced) {
      resetPointerEffects();
      closeEntranceInstant();
    }
    updateMeteorSchedule();
    scheduleQualityProbe(1200);
    measureScroll();
    requestScrollFrame();
  }

  function readCursorPref() {
    return safeGet(STORE_CURSOR, '1') !== '0';
  }

  function setCursorPref(value, announce) {
    state.cursorPref = !!value;
    safeSet(STORE_CURSOR, state.cursorPref ? '1' : '0');
    syncCursorUI();
    resetPointerEffects();
    if (announce) {
      setStatus($('#motion-status'), state.cursorPref ? 'Custom pointer on.' : 'Custom pointer off.');
    }
  }

  function syncCursorUI() {
    var checkbox = $('[data-cursor-toggle]');
    if (!checkbox) return;
    checkbox.checked = state.cursorPref;
    checkbox.disabled = state.reduced || state.mode === 'eco';
    var row = checkbox.closest('.motion-toggle-row');
    if (row) row.classList.toggle('is-disabled', checkbox.disabled);
    if (!cursorAllowed()) hideCursor();
  }

  function setupMotionUI() {
    var toggle = $('[data-motion-toggle]');
    var panel = $('#motion-panel');
    if (toggle && panel) {
      var setPanel = function (open) {
        panel.hidden = !open;
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      };
      toggle.addEventListener('click', function () {
        setPanel(panel.hidden);
      });
      doc.addEventListener('pointerdown', function (e) {
        if (panel.hidden) return;
        if (panel.contains(e.target) || toggle.contains(e.target)) return;
        setPanel(false);
      });
      doc.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !panel.hidden) {
          e.preventDefault();
          setPanel(false);
          toggle.focus();
        }
      });
      doc.addEventListener('motion:close-panel', function () {
        if (!panel.hidden) setPanel(false);
      });
    }
    $$('[data-motion-option]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        if (radio.checked) applyMode(radio.value, true);
      });
    });
    var cursorToggle = $('[data-cursor-toggle]');
    if (cursorToggle) {
      cursorToggle.addEventListener('change', function () {
        setCursorPref(cursorToggle.checked, true);
      });
    }
  }

  /* Optional intro veil ---------------------------------------------- */
  var entranceDone = false;
  var entranceTimer = 0;
  var entranceFinishTimer = 0;

  function markLoaded() {
    if (state.loaded) return;
    state.loaded = true;
    root.classList.add('is-loaded');
    positionWindowLights();
    updateMeteorSchedule();
    scheduleQualityProbe(1000);
  }

  function finishEntrance(instant) {
    if (entranceDone) return;
    entranceDone = true;
    window.clearTimeout(entranceTimer);
    var enter = $('#enter');
    var wasEntering = root.classList.contains('is-entering');
    if (!wasEntering || instant || state.reduced) {
      if (enter) enter.classList.remove('is-leaving');
      root.classList.remove('is-entering');
      markLoaded();
      return;
    }
    if (enter) enter.classList.add('is-leaving');
    try { window.sessionStorage.setItem('arthur-entered', '1'); } catch (err) {}
    entranceFinishTimer = window.setTimeout(function () {
      root.classList.remove('is-entering');
      if (enter) enter.classList.remove('is-leaving');
      markLoaded();
    }, 430);
  }

  function closeEntranceInstant() {
    if (entranceDone) return;
    finishEntrance(true);
  }

  function setupEntrance() {
    var enter = $('#enter');
    if (!enter) { finishEntrance(true); return; }
    var skip = $('[data-enter-skip]', enter);
    if (skip) {
      skip.addEventListener('click', function (e) {
        e.stopPropagation();
        finishEntrance(false);
      });
    }
    enter.addEventListener('click', function (e) {
      if (e.target.closest('button')) return;
      finishEntrance(false);
    });
    if (!root.classList.contains('is-entering') || state.reduced || state.mode === 'eco') {
      finishEntrance(true);
      return;
    }
    try { window.sessionStorage.setItem('arthur-entered', '1'); } catch (err) {}
    entranceTimer = window.setTimeout(function () { finishEntrance(false); }, 1650);
  }

  /* Scroll engine ----------------------------------------------------- */
  var scrollQueued = false;
  var metrics = { vh: 0, max: 1, heroH: 1, logTop: 0, logHeight: 1, mediaTop: 0, mediaH: 1, sections: [] };
  var activeSectionId = '';
  var measureTimer = 0;

  function measureScroll() {
    var vh = window.innerHeight || 1;
    metrics.vh = vh;
    metrics.max = Math.max(1, doc.documentElement.scrollHeight - vh);
    var hero = $('#home');
    metrics.heroH = hero ? Math.max(1, hero.offsetHeight) : vh;
    var entries = $('#log-entries');
    if (entries) {
      var r = entries.getBoundingClientRect();
      metrics.logTop = r.top + (window.scrollY || window.pageYOffset || 0);
      metrics.logHeight = Math.max(1, r.height);
    }
    var media = $('.logbook__media');
    if (media) {
      var mr = media.getBoundingClientRect();
      metrics.mediaTop = mr.top + (window.scrollY || window.pageYOffset || 0);
      metrics.mediaH = Math.max(1, mr.height);
    }
    metrics.sections = $$('[data-nav-section]').map(function (el) {
      var rect = el.getBoundingClientRect();
      return { id: el.id, top: rect.top + (window.scrollY || window.pageYOffset || 0), el: el };
    });
  }

  function scheduleMeasure() {
    window.clearTimeout(measureTimer);
    measureTimer = window.setTimeout(function () {
      measureScroll();
      requestScrollFrame();
    }, 180);
  }

  function requestScrollFrame() {
    if (scrollQueued) return;
    scrollQueued = true;
    Scheduler.add(scrollJob);
  }

  function scrollJob() {
    scrollQueued = false;
    var y = window.scrollY || window.pageYOffset || 0;
    var vh = metrics.vh || window.innerHeight || 1;
    var max = Math.max(1, doc.documentElement.scrollHeight - vh);
    var progress = clamp(y / max, 0, 1);

    var header = $('#site-header');
    if (header) header.classList.toggle('is-scrolled', y > 24);

    var hp = $('.header-progress');
    if (hp) hp.style.transform = 'scaleX(' + progress.toFixed(4) + ')';

    var orb = $('[data-progress-orb]');
    var orbFill = $('.progress-orb__fill');
    if (orbFill) orbFill.style.strokeDashoffset = (131.95 * (1 - progress)).toFixed(2);
    if (orb) {
      var showOrb = y > vh * 0.7;
      orb.classList.toggle('is-visible', showOrb);
      orb.setAttribute('aria-label', 'Back to top — ' + Math.round(progress * 100) + '% of the archive read');
    }

    var hero = $('#home');
    if (hero) {
      if (motionActive()) {
        var shift = clamp(y / metrics.heroH, 0, 1) * 26;
        hero.style.setProperty('--hero-shift', shift.toFixed(2));
      } else {
        hero.style.setProperty('--hero-shift', '0');
      }
    }

    var entries = $('#log-entries');
    if (entries) {
      var span = Math.max(1, metrics.logHeight + vh * 0.75);
      var linkProgress = clamp((y + vh - metrics.logTop) / span, 0, 1);
      entries.style.setProperty('--log-progress', linkProgress.toFixed(4));
    }

    var media = $('.logbook__media');
    if (media) {
      if (motionActive()) {
        var center = (metrics.mediaTop + metrics.mediaH / 2 - (y + vh / 2)) / vh;
        media.style.setProperty('--log-shift', (clamp(center, -1, 1) * -14).toFixed(2));
      } else {
        media.style.setProperty('--log-shift', '0');
      }
    }

    updateActiveNav(y, vh);
    return false;
  }

  function updateActiveNav(y, vh) {
    if (!metrics.sections.length) return;
    var header = $('#site-header');
    var offset = (header ? header.offsetHeight : 68) + vh * 0.28;
    var current = metrics.sections[0].id;
    for (var i = 0; i < metrics.sections.length; i++) {
      if (y + offset >= metrics.sections[i].top) current = metrics.sections[i].id;
    }
    if (current === activeSectionId) return;
    activeSectionId = current;
    $$('[data-nav-link]').forEach(function (link) {
      var on = link.getAttribute('data-nav-link') === current;
      link.classList.toggle('is-active', on);
      if (on) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }

  function scrollBehavior() {
    return state.reduced ? 'auto' : 'smooth';
  }

  function scrollToTop(focusHero) {
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    if (focusHero) {
      var title = $('#hero-title');
      if (title) title.focus({ preventScroll: true });
    }
  }

  function scrollToSection(id, updateHash) {
    var target = id === 'top' ? null : doc.getElementById(id);
    if (id !== 'top' && !target) return;
    var header = $('#site-header');
    var offset = (header ? header.offsetHeight : 68) + 16;
    var top = 0;
    if (target && id !== 'home') {
      top = Math.round(target.getBoundingClientRect().top + (window.scrollY || 0) - offset);
    }
    window.scrollTo({ top: Math.max(0, top), behavior: scrollBehavior() });
    if (updateHash && window.history && window.history.replaceState) {
      window.history.replaceState(null, '', '#' + id);
    }
  }

  function setupScroll() {
    window.addEventListener('scroll', function () {
      requestScrollFrame();
    }, { passive: true });
    var qualityResizeTimer = 0;
    window.addEventListener('resize', function () {
      scheduleMeasure();
      positionWindowLights();
      if (state.menuOpen && window.innerWidth > 1060) setMenu(false);
      window.clearTimeout(qualityResizeTimer);
      qualityResizeTimer = window.setTimeout(function () {
        stopQualityProbe();
        if (typeof QUALITY_PROBE !== 'undefined') QUALITY_PROBE.healthy = 0;
        refreshDeviceQuality('resize');
        scheduleQualityProbe(1200);
      }, 300);
    }, { passive: true });
    $$('a[href^="#"]').forEach(function (link) {
      link.addEventListener('click', function (e) {
        var href = link.getAttribute('href');
        if (!href || href === '#') return;
        var id = href.slice(1);
        if (id !== 'top' && !doc.getElementById(id)) return;
        e.preventDefault();
        if (state.menuOpen) setMenu(false);
        doc.dispatchEvent(new CustomEvent('motion:close-panel'));
        if (id === 'top' || link.hasAttribute('data-back-to-top') || link.matches('.progress-orb')) {
          scrollToTop(true);
          return;
        }
        scrollToSection(id, true);
      });
    });
  }

  /* Reveal system ----------------------------------------------------- */
  var revealEls = [];
  var revealObserver = null;

  function revealAllImmediately() {
    revealEls.forEach(function (el) {
      el.classList.add('is-visible');
      if (revealObserver) revealObserver.unobserve(el);
    });
  }

  function refreshReveals() {
    if (state.reduced || state.mode === 'eco') { revealAllImmediately(); return; }
    if (!revealObserver) return;
    revealEls.forEach(function (el) {
      if (el.classList.contains('is-visible')) return;
      var rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.94 && rect.bottom > 0) {
        el.classList.add('is-visible');
        revealObserver.unobserve(el);
      } else {
        revealObserver.observe(el);
      }
    });
  }

  function setupReveals() {
    revealEls = $$('[data-reveal]');
    revealEls.forEach(function (el) {
      var delay = el.getAttribute('data-reveal-delay');
      if (delay) el.style.setProperty('--rd', delay + 'ms');
    });
    if (!('IntersectionObserver' in window)) { revealAllImmediately(); return; }
    revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -5% 0px' });
    if (state.reduced || state.mode === 'eco') {
      revealAllImmediately();
      return;
    }
    revealEls.forEach(function (el) { revealObserver.observe(el); });
  }

  /* Off-screen visibility (pause hero loops and meteor timers) -------- */
  function setupPause() {
    var pauseEls = $$('[data-pause-offscreen]');
    if (!('IntersectionObserver' in window)) {
      pauseEls.forEach(function (el) { el.classList.add('is-onscreen'); if (el.id === 'home') el.classList.add('is-visible'); });
      state.heroVisible = true;
      updateMeteorSchedule();
      scheduleQualityProbe(1200);
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var el = entry.target;
        var on = entry.isIntersecting;
        el.classList.toggle('is-onscreen', on);
        if (el.id === 'home') {
          el.classList.toggle('is-visible', on);
          state.heroVisible = on;
          updateMeteorSchedule();
          if (on) {
            scheduleQualityProbe(1200);
          } else {
            stopQualityProbe();
            hideSpot();
          }
        }
      });
    }, { threshold: 0.02 });
    pauseEls.forEach(function (el) { io.observe(el); });
  }

  /* Mobile navigation ------------------------------------------------ */
  function setMenu(open) {
    open = !!open;
    if (state.menuOpen === open) return;
    state.menuOpen = open;
    root.classList.toggle('menu-open', open);
    var toggle = $('.nav-toggle');
    if (toggle) {
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    }
    if (open) hideCursor();
    syncCursorUI();
    resetPointerEffects();
  }

  function setupNav() {
    var toggle = $('.nav-toggle');
    var nav = $('#primary-nav');
    var scrim = $('.nav-scrim');
    if (toggle) {
      toggle.addEventListener('click', function () { setMenu(!state.menuOpen); });
    }
    if (scrim) scrim.addEventListener('click', function () { setMenu(false); });
    if (nav) {
      nav.addEventListener('click', function (e) {
        if (e.target.closest('a')) setMenu(false);
      });
    }
    doc.addEventListener('pointerdown', function (e) {
      if (!state.menuOpen) return;
      if (nav && nav.contains(e.target)) return;
      if (toggle && toggle.contains(e.target)) return;
      if (scrim && scrim.contains(e.target)) return;
      setMenu(false);
    });
  }

  /* Back to top + footer statuses are wired per section below. -------- */

  /* ==================================================================
     POINTER ENGINE, CUSTOM CURSOR, TILT, MAGNETIC BUTTONS
     ================================================================== */
  var heroEl = $('#home');
  var cursorEl = $('.cursor');
  var cursorRing = $('.cursor__ring');
  var cursorDot = $('.cursor__dot');
  var pointer = {
    x: -100, y: -100, queued: false, tiltEl: null, magEl: null, armEl: null, nearStar: null
  };
  var STAR_POSITIONS = [[8, 74], [22, 52], [34, 60], [48, 30], [62, 40], [78, 14], [92, 22], [42, 82], [28, 22]];
  var constellationStars = $$('[data-cstar]').map(function (el, i) {
    el._x = STAR_POSITIONS[i] ? STAR_POSITIONS[i][0] : 50;
    el._y = STAR_POSITIONS[i] ? STAR_POSITIONS[i][1] : 50;
    return el;
  });

  function hideCursor() {
    root.classList.remove('has-cursor');
    if (cursorEl) cursorEl.classList.remove('is-active', 'is-link', 'is-down');
  }

  function hideSpot() {
    if (heroEl) heroEl.classList.remove('has-pointer');
    setNearStar(null);
  }

  function setNearStar(star) {
    if (pointer.nearStar === star) return;
    if (pointer.nearStar) pointer.nearStar.classList.remove('is-near');
    pointer.nearStar = star || null;
    if (pointer.nearStar) pointer.nearStar.classList.add('is-near');
  }

  function updateConstellation(lx, ly, rect) {
    var threshold = Math.max(58, rect.width * 0.075);
    var bestD = threshold * threshold;
    var best = null;
    for (var i = 0; i < constellationStars.length; i++) {
      var star = constellationStars[i];
      var dx = lx - (star._x / 100) * rect.width;
      var dy = ly - (star._y / 100) * rect.height;
      var d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = star; }
    }
    setNearStar(best);
  }

  function clearTilt(el) {
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    var card = el.closest('.project-card');
    if (card) {
      card.style.removeProperty('--mx');
      card.style.removeProperty('--my');
    }
  }

  function updateTilt() {
    var el = pointer.tiltEl;
    if (!el) return;
    if (!motionActive()) {
      clearTilt(el);
      pointer.tiltEl = null;
      return;
    }
    var r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var nx = clamp((pointer.x - r.left) / r.width, 0, 1);
    var ny = clamp((pointer.y - r.top) / r.height, 0, 1);
    el.style.setProperty('--rx', ((ny - 0.5) * -7).toFixed(2) + 'deg');
    el.style.setProperty('--ry', ((nx - 0.5) * 9).toFixed(2) + 'deg');
    var card = el.closest('.project-card');
    if (card && card.classList.contains('project-card--aetrix')) {
      card.style.setProperty('--mx', (nx * 100).toFixed(2));
      card.style.setProperty('--my', (ny * 100).toFixed(2));
    }
  }

  function updateMagnetic() {
    var el = pointer.magEl;
    if (!el) return;
    if (!motionActive()) {
      el.style.removeProperty('transform');
      return;
    }
    var r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var dx = clamp(((pointer.x - (r.left + r.width / 2)) / (r.width / 2)) * 4, -5, 5);
    var dy = clamp(((pointer.y - (r.top + r.height / 2)) / (r.height / 2)) * 3, -3, 3);
    el.style.transform = 'translate3d(' + dx.toFixed(2) + 'px, ' + dy.toFixed(2) + 'px, 0)';
  }

  function resetArmVars(fig) {
    if (!fig) return;
    ['--arm-rx', '--arm-ry', '--arm-tx', '--arm-ty'].forEach(function (p) { fig.style.removeProperty(p); });
  }

  function updateArmillary() {
    var fig = pointer.armEl;
    if (!fig) return;
    if (!motionActive()) {
      resetArmVars(fig);
      return;
    }
    var btn = $('[data-armillary-button]', fig);
    if (!btn) return;
    var r = btn.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var nx = clamp((pointer.x - r.left) / r.width, 0, 1);
    var ny = clamp((pointer.y - r.top) / r.height, 0, 1);
    fig.style.setProperty('--arm-ry', ((nx - 0.5) * 13).toFixed(2) + 'deg');
    fig.style.setProperty('--arm-rx', ((0.5 - ny) * 9).toFixed(2) + 'deg');
    fig.style.setProperty('--arm-tx', ((nx - 0.5) * 10).toFixed(2) + 'px');
    fig.style.setProperty('--arm-ty', ((ny - 0.5) * 8).toFixed(2) + 'px');
  }

  function pointerJob() {
    pointer.queued = false;
    var x = pointer.x;
    var y = pointer.y;

    if (cursorAllowed()) {
      root.classList.add('has-cursor');
      if (cursorEl) cursorEl.classList.add('is-active');
      if (cursorRing) cursorRing.style.transform = 'translate3d(' + x + 'px, ' + y + 'px, 0)';
      if (cursorDot) cursorDot.style.transform = 'translate3d(' + x + 'px, ' + y + 'px, 0)';
    } else {
      hideCursor();
    }

    if (heroEl && motionActive()) {
      var r = heroEl.getBoundingClientRect();
      var inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      if (inside) {
        var lx = x - r.left;
        var ly = y - r.top;
        var rx = lx / Math.max(1, r.width);
        var ry = ly / Math.max(1, r.height);
        var pf = parallaxFactor();
        var showSpot = state.finePointer && state.quality !== 'low' && !state.modalOpen && !state.menuOpen;
        heroEl.classList.toggle('has-pointer', showSpot);
        if (pf > 0) {
          heroEl.style.setProperty('--px', ((rx - 0.5) * 2 * pf).toFixed(3));
          heroEl.style.setProperty('--py', ((ry - 0.5) * 2 * pf).toFixed(3));
        } else {
          heroEl.style.removeProperty('--px');
          heroEl.style.removeProperty('--py');
        }
        if (showSpot) {
          heroEl.style.setProperty('--lx', lx.toFixed(0) + 'px');
          heroEl.style.setProperty('--ly', ly.toFixed(0) + 'px');
          if (constellationStars.length) updateConstellation(lx, ly, r);
        } else {
          heroEl.style.removeProperty('--lx');
          heroEl.style.removeProperty('--ly');
          setNearStar(null);
        }
      } else {
        heroEl.classList.remove('has-pointer');
        heroEl.style.removeProperty('--px');
        heroEl.style.removeProperty('--py');
        setNearStar(null);
      }
    }

    updateTilt();
    updateMagnetic();
    updateArmillary();
    return false;
  }

  function onPointerMove(e) {
    if (e.pointerType === 'touch') return;
    if (!state.finePointer) return;
    state.pointerSeen = true;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    if (pointer.queued) return;
    pointer.queued = true;
    Scheduler.add(pointerJob);
  }

  function resetPointerEffects() {
    if (pointer.queued) {
      pointer.queued = false;
      Scheduler.remove(pointerJob);
    }
    hideCursor();
    if (heroEl) {
      heroEl.classList.remove('has-pointer');
      ['--px', '--py', '--lx', '--ly'].forEach(function (p) { heroEl.style.removeProperty(p); });
    }
    setNearStar(null);
    if (pointer.tiltEl) {
      clearTilt(pointer.tiltEl);
      pointer.tiltEl = null;
    }
    if (pointer.magEl) {
      pointer.magEl.style.removeProperty('transform');
      pointer.magEl = null;
    }
    if (pointer.armEl) {
      resetArmVars(pointer.armEl);
      pointer.armEl = null;
    }
  }

  function clearTransientHover() {
    $$('.project-card.is-hover').forEach(function (card) { card.classList.remove('is-hover'); });
    if (pointer.tiltEl) { clearTilt(pointer.tiltEl); pointer.tiltEl = null; }
    if (pointer.magEl) { pointer.magEl.style.removeProperty('transform'); pointer.magEl = null; }
  }

  function setupPointer() {
    doc.addEventListener('pointermove', onPointerMove, { passive: true });
    doc.addEventListener('pointerover', function (e) {
      if (e.pointerType === 'touch' || !cursorEl) return;
      var interactive = e.target.closest && e.target.closest('a, button, summary, input, select, textarea, label');
      cursorEl.classList.toggle('is-link', !!interactive);
    });
    doc.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch') return;
      if (cursorEl) cursorEl.classList.add('is-down');
    }, true);
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (evt) {
      doc.addEventListener(evt, function () {
        if (cursorEl) cursorEl.classList.remove('is-down');
        if (evt === 'pointerleave') hideCursor();
      }, true);
    });
    window.addEventListener('blur', function () {
      resetPointerEffects();
      clearTransientHover();
    });

    $$('[data-tilt]').forEach(function (el) {
      el.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'touch' || !motionActive()) return;
        if (pointer.tiltEl && pointer.tiltEl !== el) clearTilt(pointer.tiltEl);
        pointer.tiltEl = el;
      });
      el.addEventListener('pointerleave', function () {
        if (pointer.tiltEl === el) {
          clearTilt(el);
          pointer.tiltEl = null;
        }
      });
    });

    $$('[data-magnetic]').forEach(function (el) {
      el.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'touch') return;
        pointer.magEl = el;
      });
      el.addEventListener('pointerleave', function () {
        if (pointer.magEl === el) {
          el.style.removeProperty('transform');
          pointer.magEl = null;
        }
      });
    });

    var artFig = $('[data-armillary]');
    var artBtn = $('[data-armillary-button]');
    if (artFig && artBtn) {
      artBtn.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'touch' || !motionActive()) return;
        pointer.armEl = artFig;
      });
      artBtn.addEventListener('pointerleave', function () {
        if (pointer.armEl === artFig) {
          resetArmVars(artFig);
          pointer.armEl = null;
        }
      });
    }
  }

  /* ==================================================================
     METEORS + EASTER EGGS
     Timed with setTimeout; only short Web Animations runs, no idle rAF.
     ================================================================== */
  var meteorEls = $$('[data-meteor]');
  var meteorIndex = 0;
  var meteorTimer = 0;
  var burstTimers = [];
  var moonTimer = 0;

  function clearMeteorTimer() {
    if (meteorTimer) {
      window.clearTimeout(meteorTimer);
      meteorTimer = 0;
    }
  }
  function clearBurstTimers() {
    burstTimers.forEach(function (id) { window.clearTimeout(id); });
    burstTimers = [];
  }
  function canMeteor() {
    return motionActive() && state.heroVisible && state.tabVisible && !state.modalOpen && !doc.hidden;
  }

  function launchMeteor() {
    if (!canMeteor() || !meteorEls.length) return;
    var el = meteorEls[meteorIndex % meteorEls.length];
    meteorIndex += 1;
    if (!el.animate) return;
    var vw = window.innerWidth || 1280;
    var vh = window.innerHeight || 720;
    var sx = rand(vw * 0.38, vw * 0.98);
    var sy = rand(-vh * 0.04, vh * 0.2);
    var len = rand(190, 340);
    var angle = rand(24, 38);
    var rad = angle * Math.PI / 180;
    var ex = sx - Math.cos(rad) * len;
    var ey = sy + Math.sin(rad) * len;
    var rot = 180 - angle;
    var duration = rand(950, 1400);
    try {
      el.animate([
        { transform: 'translate3d(' + sx.toFixed(1) + 'px, ' + sy.toFixed(1) + 'px, 0) rotate(' + rot.toFixed(1) + 'deg)', opacity: 0 },
        { opacity: 1, offset: 0.12 },
        { opacity: 0.92, offset: 0.72 },
        { transform: 'translate3d(' + ex.toFixed(1) + 'px, ' + ey.toFixed(1) + 'px, 0) rotate(' + rot.toFixed(1) + 'deg)', opacity: 0 }
      ], { duration: duration, easing: 'cubic-bezier(0.25, 0.5, 0.35, 1)' });
    } catch (err) {}
  }

  function updateMeteorSchedule() {
    if (!canMeteor() || !root.classList.contains('is-loaded')) {
      clearMeteorTimer();
      return;
    }
    if (meteorTimer) return;
    var delay = state.mode === 'cinematic' ? 1900 : 3500;
    meteorTimer = window.setTimeout(function () {
      meteorTimer = 0;
      if (!canMeteor()) return;
      launchMeteor();
      updateMeteorSchedule();
    }, delay + rand(0, 1400));
  }

  function triggerMeteorShower(count, announce) {
    var n = typeof count === 'number' ? count : 5;
    clearBurstTimers();
    if (!motionActive()) {
      if (announce) setStatus($('#hero-status'), announce);
      return;
    }
    if (!canMeteor()) {
      if (announce) setStatus($('#hero-status'), 'Scroll to the top of the dreamscape to see the meteor shower.');
      return;
    }
    for (var i = 0; i < n; i++) {
      (function (idx) {
        var id = window.setTimeout(function () {
          if (canMeteor()) launchMeteor();
        }, idx * 150);
        burstTimers.push(id);
      })(i);
    }
    if (announce) setStatus($('#hero-status'), announce);
  }

  function triggerMoonPulse(announce) {
    if (!heroEl) return;
    window.clearTimeout(moonTimer);
    if (motionActive()) {
      heroEl.classList.remove('is-moon-pulse');
      void heroEl.offsetWidth;
      heroEl.classList.add('is-moon-pulse');
      moonTimer = window.setTimeout(function () { heroEl.classList.remove('is-moon-pulse'); }, 1950);
      triggerMeteorShower(5);
    }
    if (announce) setStatus($('#hero-status'), announce || 'Meteor shower released.');
  }

  function setupMeteorsAndEggs() {
    var moon = $('[data-moon-pulse]');
    if (moon) {
      moon.addEventListener('click', function () {
        triggerMoonPulse(motionActive() ? 'Meteor shower released.' : 'Meteor shower requested. Motion is reduced, so the sky stays still.');
      });
    }

    var buffer = '';
    var lastKeyAt = 0;
    doc.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(e.target) || state.modalOpen) return;
      if (typeof e.key !== 'string' || e.key.length !== 1) return;
      var now = (window.performance && performance.now) ? performance.now() : Date.now();
      if (now - lastKeyAt > 1400) buffer = '';
      lastKeyAt = now;
      buffer = (buffer + e.key.toLowerCase()).slice(-14);
      if (!isTypingTarget(e.target)) { buffer = buffer.replace(/[^a-z]/g, ''); }
      if (buffer.slice(-5) === 'dream') {
        buffer = '';
        openDreamRoom();
      } else if (buffer.slice(-4) === 'moon') {
        buffer = '';
        triggerMoonPulse('Meteor shower released. You whispered to the moon.');
      } else if (buffer.slice(-6) === 'arthur') {
        buffer = '';
        if (!state.heroVisible) scrollToTop(false);
        window.setTimeout(function () { triggerMeteorShower(4, 'Meteor shower released. ARTHUR.EXE hears you.'); }, state.reduced ? 0 : 260);
      }
    });
  }

  /* Modal state (shared by dossier, palette and dream room) ----------- */
  function updateModalState() {
    var dossier = $('#project-dialog');
    var palette = $('#command-palette');
    var dream = $('#dream-room');
    var open = !!((dossier && dossier.open) || (palette && palette.open) || (dream && dream.open));
    state.dossierOpen = !!(dossier && dossier.open);
    state.paletteOpen = !!(palette && palette.open);
    state.dreamOpen = !!(dream && dream.open);
    state.modalOpen = open;
    root.classList.toggle('dialog-open', open);
    if (open) {
      resetPointerEffects();
      clearMeteorTimer();
      clearBurstTimers();
      stopQualityProbe();
    } else {
      updateMeteorSchedule();
      scheduleQualityProbe(1200);
    }
    syncCursorUI();
  }

  /* ==================================================================
     THE CURRENT STATE — local drafts, never sent anywhere
     ================================================================== */
  var NOW_FIELDS = ['building', 'learning', 'playing', 'reading'];
  var NOW_LABELS = { building: 'Building', learning: 'Learning', playing: 'Playing', reading: 'Reading' };
  var nowDefaults = {};
  var nowDrafts = {};

  function readNowDrafts() {
    var raw = safeGet(STORE_NOW, '');
    if (!raw) return {};
    var parsed = null;
    try { parsed = JSON.parse(raw); } catch (err) { return {}; }
    if (!parsed || typeof parsed !== 'object') return {};
    var clean = {};
    NOW_FIELDS.forEach(function (key) {
      var entry = parsed[key];
      if (!entry || typeof entry !== 'object') return;
      var out = {};
      if (typeof entry.value === 'string') {
        var v = entry.value.trim().slice(0, 80);
        if (v) out.value = v;
      }
      if (typeof entry.note === 'string') {
        var n = entry.note.trim().slice(0, 120);
        if (n) out.note = n;
      }
      if (out.value || out.note) clean[key] = out;
    });
    return clean;
  }

  function persistNowDrafts() {
    var hasAny = Object.keys(nowDrafts).length > 0;
    if (!hasAny) {
      try { window.localStorage.removeItem(STORE_NOW); } catch (err) {}
    } else {
      safeSet(STORE_NOW, JSON.stringify(nowDrafts));
    }
  }

  function renderNow() {
    $$('.now-field').forEach(function (field) {
      var key = field.getAttribute('data-now-field');
      if (!key || !nowDefaults[key]) return;
      var def = nowDefaults[key];
      var draft = nowDrafts[key] || {};
      var valueEl = $('[data-now-value]', field);
      var noteEl = $('[data-now-note]', field);
      var hasValue = typeof draft.value === 'string' && draft.value.trim() !== '';
      var hasNote = typeof draft.note === 'string' && draft.note.trim() !== '';
      if (valueEl) {
        var nextValue = hasValue ? draft.value : def.value;
        var valueChanged = valueEl.textContent !== nextValue;
        valueEl.textContent = nextValue;
        valueEl.classList.toggle('currently-row__placeholder', !(hasValue || def.value));
        if (valueChanged && motionActive()) {
          valueEl.classList.remove('is-swapping');
          void valueEl.offsetWidth;
          valueEl.classList.add('is-swapping');
        }
      }
      if (noteEl) {
        var nextNote = hasNote ? draft.note : def.note;
        var noteChanged = noteEl.textContent !== nextNote;
        noteEl.textContent = nextNote;
        noteEl.classList.toggle('currently-row__placeholder', !(hasNote || def.note));
        if (noteChanged && motionActive()) {
          noteEl.classList.remove('is-swapping');
          void noteEl.offsetWidth;
          noteEl.classList.add('is-swapping');
        }
      }
    });
  }

  function closeNowForm(field, focusEdit) {
    var key = field.getAttribute('data-now-field');
    var form = $('[data-now-form="' + key + '"]', field);
    var btn = $('[data-now-edit="' + key + '"]', field);
    if (form) form.hidden = true;
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
      if (focusEdit) btn.focus();
    }
  }

  function openNowForm(field) {
    var key = field.getAttribute('data-now-field');
    if (!key) return;
    $$('.now-field').forEach(function (other) {
      if (other !== field) {
        var otherKey = other.getAttribute('data-now-field');
        var otherForm = $('[data-now-form="' + otherKey + '"]', other);
        if (otherForm && !otherForm.hidden) closeNowForm(other, false);
      }
    });
    var form = $('[data-now-form="' + key + '"]', field);
    var btn = $('[data-now-edit="' + key + '"]', field);
    if (!form) return;
    var draft = nowDrafts[key] || {};
    var valueInput = $('[data-now-input="value"]', form);
    var noteInput = $('[data-now-input="note"]', form);
    if (valueInput) valueInput.value = draft.value || '';
    if (noteInput) noteInput.value = draft.note || '';
    form.hidden = false;
    if (btn) btn.setAttribute('aria-expanded', 'true');
    if (valueInput) valueInput.focus();
  }

  function setupCurrently() {
    $$('.now-field').forEach(function (field) {
      var key = field.getAttribute('data-now-field');
      var valueEl = $('[data-now-value]', field);
      var noteEl = $('[data-now-note]', field);
      if (key) nowDefaults[key] = { value: valueEl ? valueEl.textContent : '', note: noteEl ? noteEl.textContent : '' };

      var btn = $('[data-now-edit="' + key + '"]', field);
      var form = $('[data-now-form="' + key + '"]', field);
      var cancel = $('[data-now-cancel="' + key + '"]', field);
      if (btn) {
        btn.addEventListener('click', function () {
          if (form && form.hidden) openNowForm(field);
          else closeNowForm(field, true);
        });
      }
      if (cancel) {
        cancel.addEventListener('click', function () {
          closeNowForm(field, true);
          setStatus($('#now-status'), NOW_LABELS[key] + ' edit cancelled. Showing the saved version.');
        });
      }
      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var valueInput = $('[data-now-input="value"]', form);
          var noteInput = $('[data-now-input="note"]', form);
          var value = valueInput ? valueInput.value.trim().slice(0, 80) : '';
          var note = noteInput ? noteInput.value.trim().slice(0, 120) : '';
          if (!value && !note) {
            delete nowDrafts[key];
          } else {
            nowDrafts[key] = {};
            if (value) nowDrafts[key].value = value;
            if (note) nowDrafts[key].note = note;
          }
          persistNowDrafts();
          renderNow();
          closeNowForm(field, true);
          setStatus($('#now-status'), NOW_LABELS[key] + ' draft saved in this browser only.');
        });
        form.addEventListener('keydown', function (e) {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            closeNowForm(field, true);
            setStatus($('#now-status'), NOW_LABELS[key] + ' edit cancelled.');
          }
        });
      }
    });
    nowDrafts = readNowDrafts();
    renderNow();
  }

  /* ==================================================================
     PROJECT UNIVERSE — hover, focus, tap and tilt
     ================================================================== */
  var projectCards = $$('.project-card');
  var cardTimers = new Map();

  function clearCardTimer(card) {
    var id = cardTimers.get(card);
    if (id) {
      window.clearTimeout(id);
      cardTimers.delete(card);
    }
  }

  function setCardActive(card, on) {
    clearCardTimer(card);
    card.classList.toggle('is-active', on);
    if (on) {
      cardTimers.set(card, window.setTimeout(function () {
        cardTimers.delete(card);
        card.classList.remove('is-active');
      }, 4500));
    }
  }

  function clearAllCardStates() {
    projectCards.forEach(function (card) {
      clearCardTimer(card);
      card.classList.remove('is-hover', 'is-active');
    });
  }

  function setupProjects() {
    projectCards.forEach(function (card) {
      card.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'touch') return;
        card.classList.add('is-hover');
      });
      card.addEventListener('pointerleave', function () {
        card.classList.remove('is-hover');
      });
      var media = $('.project-card__media', card);
      if (media) {
        media.addEventListener('click', function (e) {
          if (e.target.closest && e.target.closest('[data-dossier]')) return;
          if (card.classList.contains('is-active')) setCardActive(card, false);
          else setCardActive(card, true);
        });
      }
    });
  }

  /* ==================================================================
     THE LIBRARY — one open shelf at a time
     ================================================================== */
  var archiveTiles = $$('.archive-tile');

  function closeTile(tile) {
    if (!tile) return;
    tile.classList.remove('is-open');
    tile.setAttribute('aria-expanded', 'false');
  }

  function openTile(tile) {
    archiveTiles.forEach(function (other) {
      if (other !== tile) closeTile(other);
    });
    tile.classList.add('is-open');
    tile.setAttribute('aria-expanded', 'true');
    scheduleMeasure();
  }

  function setupLibrary() {
    archiveTiles.forEach(function (tile) {
      tile.addEventListener('click', function () {
        if (tile.classList.contains('is-open')) {
          closeTile(tile);
          scheduleMeasure();
        } else {
          openTile(tile);
        }
      });
    });
  }

  /* ==================================================================
     THE LOGBOOK — animated timeline and smooth entry expansion
     ================================================================== */
  var logEntries = $$('.log-entry');
  var logMedia = $('.logbook__media');
  var logPlate = $('[data-log-plate]');
  var LOG_PLATE_DEFAULT = logPlate ? logPlate.textContent : 'Plate I · Illustration';
  var LOG_ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  var logShiftTimer = 0;

  function setLogMediaLit(on) {
    if (logMedia) logMedia.classList.toggle('is-lit', !!on);
  }

  function flashLogPlate(entry) {
    if (!logPlate) return;
    var idx = logEntries.indexOf(entry);
    logPlate.textContent = idx >= 0 ? 'Plate ' + (LOG_ROMAN[idx] || String(idx + 1)) + ' · Entry ' + String(idx + 1).padStart(2, '0') : LOG_PLATE_DEFAULT;
  }

  function shiftLogMedia(entry) {
    if (!logMedia) return;
    flashLogPlate(entry);
    logMedia.classList.remove('is-shifting');
    void logMedia.offsetWidth;
    logMedia.classList.add('is-shifting');
    window.clearTimeout(logShiftTimer);
    logShiftTimer = window.setTimeout(function () {
      if (logMedia) logMedia.classList.remove('is-shifting');
    }, 680);
  }

  function closeLogEntry(entry, instant) {
    if (!entry || !entry.open) return;
    var body = $('.log-entry__body', entry);
    var finish = function () {
      entry.open = false;
      entry.classList.remove('is-open');
      var anyOpen = logEntries.some(function (other) { return other.open; });
      if (!anyOpen) {
        setLogMediaLit(false);
        if (logPlate) logPlate.textContent = LOG_PLATE_DEFAULT;
      }
      scheduleMeasure();
    };
    if (entry._anim) {
      try { entry._anim.cancel(); } catch (err) {}
      entry._anim = null;
    }
    if (instant || state.reduced || !body || !body.animate) {
      finish();
      return;
    }
    var h = body.offsetHeight;
    if (h <= 0) {
      finish();
      return;
    }
    var anim = body.animate(
      [{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: 0 }],
      { duration: 240, easing: 'cubic-bezier(0.4, 0, 0.8, 0.3)' }
    );
    entry._anim = anim;
    anim.onfinish = function () {
      if (entry._anim === anim) {
        entry._anim = null;
        finish();
      }
    };
    anim.oncancel = function () {
      if (entry._anim === anim) entry._anim = null;
    };
  }

  function openLogEntry(entry) {
    logEntries.forEach(function (other) {
      if (other !== entry && other.open) closeLogEntry(other, true);
    });
    entry.open = true;
    entry.classList.remove('is-open');
    var body = $('.log-entry__body', entry);
    var reveal = function () {
      entry.classList.add('is-open');
      scheduleMeasure();
    };
    setLogMediaLit(true);
    shiftLogMedia(entry);
    if (state.reduced || !body || !body.animate) {
      reveal();
      return;
    }
    var h = body.scrollHeight;
    var anim = body.animate(
      [{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }],
      { duration: 360, easing: 'cubic-bezier(0.22, 0.8, 0.24, 1)' }
    );
    entry._anim = anim;
    anim.onfinish = function () {
      if (entry._anim === anim) {
        entry._anim = null;
        reveal();
      }
    };
    anim.oncancel = function () {
      if (entry._anim === anim) entry._anim = null;
    };
  }

  function closeOpenLogEntry() {
    var open = logEntries.filter(function (entry) { return entry.open; });
    if (!open.length) return false;
    open.forEach(function (entry) { closeLogEntry(entry, false); });
    return true;
  }

  function setupLogbook() {
    logEntries.forEach(function (entry, i) {
      entry.style.setProperty('--i', i);
      var summary = $('summary', entry);
      if (!summary) return;
      summary.addEventListener('click', function (e) {
        e.preventDefault();
        if (entry._anim) {
          var wasOpen = entry.open;
          try { entry._anim.cancel(); } catch (err) {}
          entry._anim = null;
          if (wasOpen && bodyHeightSafe(entry)) {
            /* interrupted close: stay open and start the open animation again below */
          }
        }
        if (entry.open) closeLogEntry(entry, false);
        else openLogEntry(entry);
      });
    });
  }

  function bodyHeightSafe(entry) {
    var body = $('.log-entry__body', entry);
    return !!(body && body.offsetHeight > 0);
  }

  /* ==================================================================
     THE ENDING — armillary alignment
     ================================================================== */
  var armFig = $('[data-armillary]');
  var armBtn = $('[data-armillary-button]');
  var armTimer = 0;

  function setupArmillary() {
    if (!armFig || !armBtn) return;
    armBtn.addEventListener('click', function () {
      window.clearTimeout(armTimer);
      armFig.classList.remove('is-aligned');
      if (motionActive()) {
        void armFig.offsetWidth;
        armFig.classList.add('is-aligned');
        armTimer = window.setTimeout(function () {
          if (armFig) armFig.classList.remove('is-aligned');
        }, 2900);
        setStatus($('#footer-status'), 'Armillary aligned. The orbits swing back into line.');
      } else {
        setStatus($('#footer-status'), 'Armillary aligned. Motion is reduced, so the plate stays still.');
      }
    });
  }

  modeSubscribers.push(function (mode) {
    if (mode === 'eco' || state.reduced) {
      clearAllCardStates();
      if (armFig) {
        window.clearTimeout(armTimer);
        armFig.classList.remove('is-aligned');
      }
      logMedia && logMedia.classList.remove('is-shifting');
    }
  });

  /* ==================================================================
     PROJECT DOSSIER DIALOG
     ================================================================== */
  var dossier = $('#project-dialog');
  var DOSSIER = window.ARTHUR_PROJECTS || {};
  var dossierState = { key: null, lastTrigger: null, closeTimer: 0, swapTimer: 0 };

  function makeEl(tag, className, text) {
    var node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function isSafeUrl(url) {
    return typeof url === 'string' && /^https:\/\/[^\s]+$/i.test(url);
  }
  function nextProjectKey(key) {
    var idx = PROJECT_ORDER.indexOf(key);
    if (idx === -1) return PROJECT_ORDER[0];
    return PROJECT_ORDER[(idx + 1) % PROJECT_ORDER.length];
  }

  function populateDossier(key, swap) {
    if (!dossier || !DOSSIER[key]) return;
    var project = DOSSIER[key];
    var wasSwapping = dossier.classList.contains('is-swapping');
    dossierState.key = key;
    dossier.setAttribute('data-project', key);
    if (swap && wasSwapping) {
      dossier.classList.remove('is-swapping');
      void dossier.offsetWidth;
    }
    var kicker = $('#dossier-kicker');
    var title = $('#dossier-title');
    var lede = $('#dossier-lede');
    var text = $('#dossier-text');
    var facts = $('#dossier-facts');
    var tags = $('#dossier-tags');
    var externalSlot = $('#dossier-external-slot');
    var nextBtn = $('[data-dialog-next]', dossier);
    var nextLabel = $('.dossier__next-label', dossier);
    var image = $('#dossier-image');
    var figureLabel = $('.dossier__figure-label', dossier);

    if (kicker) kicker.textContent = project.kicker || '';
    if (title) title.textContent = project.title || 'Project dossier';
    if (lede) lede.textContent = project.lede || '';
    if (text) text.textContent = project.text || '';

    if (facts) {
      facts.textContent = '';
      (project.facts || []).forEach(function (pair) {
        if (!pair || pair.length < 2) return;
        var li = makeEl('li');
        li.appendChild(makeEl('span', '', String(pair[0])));
        li.appendChild(makeEl('span', '', String(pair[1])));
        facts.appendChild(li);
      });
    }
    if (tags) {
      tags.textContent = '';
      (project.tags || []).forEach(function (tag) {
        if (!tag) return;
        tags.appendChild(makeEl('li', '', String(tag)));
      });
    }
    if (externalSlot) {
      externalSlot.textContent = '';
      var projectLinks = [];
      if (Array.isArray(project.links)) {
        project.links.forEach(function (item) {
          if (Array.isArray(item) && isSafeUrl(item[1])) projectLinks.push({ label: String(item[0] || 'Visit project'), url: item[1] });
        });
      } else if (isSafeUrl(project.url)) {
        projectLinks.push({ label: 'Visit project', url: project.url });
      }
      projectLinks.forEach(function (item) {
        var link = makeEl('a', 'button button--small button--ghost dossier__external');
        link.href = item.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.appendChild(makeEl('span', '', item.label));
        var svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('aria-hidden', 'true');
        var use = doc.createElementNS('http://www.w3.org/2000/svg', 'use');
        use.setAttribute('href', '#icon-arrow-up-right');
        svg.appendChild(use);
        link.appendChild(svg);
        externalSlot.appendChild(link);
      });
    }
    var nextKey = nextProjectKey(key);
    var nextProject = DOSSIER[nextKey];
    if (nextBtn) nextBtn.setAttribute('data-next', nextKey);
    if (nextLabel) nextLabel.textContent = nextProject ? 'Next: ' + nextProject.title : 'Next project';
    if (image) {
      image.alt = project.alt || '';
      if (image.getAttribute('src') !== project.image) image.src = project.image;
    }
    if (figureLabel) figureLabel.textContent = 'Field record · ' + (project.title || 'Project');
    if (swap) {
      dossier.classList.add('is-swapping');
      window.clearTimeout(dossierState.swapTimer);
      dossierState.swapTimer = window.setTimeout(function () {
        if (dossier) dossier.classList.remove('is-swapping');
      }, 780);
    }
  }

  function openDossier(key, trigger) {
    if (!dossier || !DOSSIER[key]) return;
    if (state.paletteOpen) closePalette(false);
    if (state.dreamOpen) closeDreamRoom(false);
    if (!dossier.open) {
      dossierState.lastTrigger = trigger || doc.activeElement;
      populateDossier(key, false);
      if (typeof dossier.showModal === 'function') {
        if (!dossier.open) dossier.showModal();
      } else {
        dossier.setAttribute('open', '');
      }
      updateModalState();
    } else {
      populateDossier(key, true);
    }
  }

  function closeDossier(restoreFocus) {
    if (!dossier || !dossier.open || dossier.classList.contains('is-closing')) return;
    window.clearTimeout(dossierState.closeTimer);
    var finish = function () {
      dossier.classList.remove('is-closing', 'is-swapping');
      if (dossier.open) dossier.close();
      updateModalState();
      var trigger = dossierState.lastTrigger;
      dossierState.lastTrigger = null;
      if (restoreFocus !== false && trigger && doc.contains(trigger) && typeof trigger.focus === 'function') {
        trigger.focus({ preventScroll: true });
      }
    };
    if (state.reduced) {
      finish();
      return;
    }
    dossier.classList.add('is-closing');
    dossierState.closeTimer = window.setTimeout(finish, 200);
  }

  function setupDossier() {
    if (!dossier) return;
    dossier.addEventListener('cancel', function (e) {
      e.preventDefault();
      closeDossier();
    });
    dossier.addEventListener('close', function () {
      dossier.classList.remove('is-closing', 'is-swapping');
      updateModalState();
    });
    dossier.addEventListener('click', function (e) {
      if (e.target === dossier) closeDossier();
    });
    var closeBtn = $('[data-dialog-close]', dossier);
    if (closeBtn) closeBtn.addEventListener('click', function () { closeDossier(); });
    var nextBtn = $('[data-dialog-next]', dossier);
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        var key = nextBtn.getAttribute('data-next') || nextProjectKey(dossierState.key);
        if (key) populateDossier(key, true);
      });
    }
    $$('[data-dossier]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openDossier(btn.getAttribute('data-dossier'), btn);
      });
    });
  }

  /* ==================================================================
     HIDDEN DREAM ROOM — tap stars to draw a constellation
     ================================================================== */
  var dreamRoom = $('#dream-room');
  var dreamSky = $('[data-dream-sky]');
  var dreamLines = $('[data-dream-lines]');
  var dreamStars = $$('[data-dream-star]');
  var dreamStatus = $('#dream-status');
  var dreamComplete = $('[data-dream-complete]');
  var dreamReset = $('[data-dream-reset]');
  var dreamOrder = [];
  var dreamLastTrigger = null;
  var DREAM_POS = [[10, 65], [26, 38], [42, 55], [55, 22], [70, 42], [84, 18], [92, 60]];

  function drawDreamLines() {
    if (!dreamLines) return;
    while (dreamLines.firstChild) dreamLines.removeChild(dreamLines.firstChild);
    for (var i = 1; i < dreamOrder.length; i++) {
      var a = DREAM_POS[dreamOrder[i - 1]];
      var b = DREAM_POS[dreamOrder[i]];
      if (!a || !b) continue;
      var line = doc.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', ((a[0] / 100) * 600).toFixed(1));
      line.setAttribute('y1', ((a[1] / 100) * 320).toFixed(1));
      line.setAttribute('x2', ((b[0] / 100) * 600).toFixed(1));
      line.setAttribute('y2', ((b[1] / 100) * 320).toFixed(1));
      line.setAttribute('class', 'is-drawn');
      dreamLines.appendChild(line);
    }
  }

  function updateDreamRoom() {
    dreamStars.forEach(function (star) {
      var idx = Number(star.getAttribute('data-dream-star'));
      var on = dreamOrder.indexOf(idx) !== -1;
      star.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    drawDreamLines();
    var count = dreamOrder.length;
    var total = dreamStars.length || 7;
    var complete = count === total;
    if (dreamSky) dreamSky.classList.toggle('is-complete', complete);
    if (dreamComplete) dreamComplete.hidden = !complete;
    if (dreamStatus) {
      dreamStatus.textContent = complete
        ? count + ' / ' + total + ' stars lit — constellation complete'
        : count + ' / ' + total + ' stars lit';
    }
  }

  function openDreamRoom(trigger) {
    if (!dreamRoom || dreamRoom.open) return;
    if (state.paletteOpen) closePalette(false);
    if (dossier && dossier.open) {
      window.clearTimeout(dossierState.closeTimer);
      dossier.classList.remove('is-closing', 'is-swapping');
      dossier.close();
    }
    dreamLastTrigger = trigger || doc.activeElement;
    dreamRoom.classList.remove('is-complete');
    if (typeof dreamRoom.showModal === 'function') {
      if (!dreamRoom.open) dreamRoom.showModal();
    } else {
      dreamRoom.setAttribute('open', '');
    }
    updateDreamRoom();
    updateModalState();
    if (dreamStars.length) dreamStars[0].focus();
  }

  function closeDreamRoom(restoreFocus) {
    if (!dreamRoom || !dreamRoom.open) return;
    dreamRoom.close();
    updateModalState();
    var trigger = dreamLastTrigger;
    dreamLastTrigger = null;
    if (restoreFocus !== false && trigger && doc.contains(trigger) && typeof trigger.focus === 'function') {
      trigger.focus({ preventScroll: true });
    }
  }

  function setupDreamRoom() {
    if (!dreamRoom) return;
    dreamRoom.addEventListener('cancel', function (e) {
      e.preventDefault();
      closeDreamRoom();
    });
    dreamRoom.addEventListener('close', function () { updateModalState(); });
    dreamRoom.addEventListener('click', function (e) {
      if (e.target === dreamRoom) closeDreamRoom();
    });
    var closeBtn = $('[data-dream-close]', dreamRoom);
    if (closeBtn) closeBtn.addEventListener('click', function () { closeDreamRoom(); });
    dreamStars.forEach(function (star) {
      star.addEventListener('click', function () {
        var idx = Number(star.getAttribute('data-dream-star'));
        var at = dreamOrder.indexOf(idx);
        if (at === -1) dreamOrder.push(idx);
        else dreamOrder.splice(at, 1);
        updateDreamRoom();
      });
    });
    if (dreamReset) {
      dreamReset.addEventListener('click', function () {
        dreamOrder = [];
        updateDreamRoom();
      });
    }
    $$('[data-dream-open]').forEach(function (btn) {
      btn.addEventListener('click', function () { openDreamRoom(btn); });
    });
    updateDreamRoom();
  }

  /* ==================================================================
     COMMAND PALETTE (Ctrl+K / Cmd+K)
     ================================================================== */
  var palette = $('#command-palette');
  var paletteInput = $('#palette-input');
  var paletteList = $('#palette-list');
  var paletteEmpty = $('#palette-empty');
  var paletteStatus = $('#palette-status');
  var paletteLastFocus = null;
  var paletteActions = [];
  var paletteFiltered = [];

  function getPaletteActions() {
    var actions = [
      { id: 'section-home', label: 'Go to Home', hint: 'Section 01', keywords: 'home hero top start', run: function () { closePalette(true); scrollToTop(false); } },
      { id: 'section-about', label: 'Jump to About', hint: 'Section 02', keywords: 'about arthur identity who mindset principles', run: function () { closePalette(true); scrollToSection('about', true); } },
      { id: 'section-currently', label: 'Jump to Currently', hint: 'Section 03', keywords: 'currently now state dashboard snapshot', run: function () { closePalette(true); scrollToSection('currently', true); } },
      { id: 'section-projects', label: 'Jump to Project universe', hint: 'Section 04', keywords: 'projects worlds aether aetrix horizon', run: function () { closePalette(true); scrollToSection('projects', true); } },
      { id: 'section-learning', label: 'Jump to Learning', hint: 'Section 05', keywords: 'learning a-levels a levels maths mathematics physics computer science study', run: function () { closePalette(true); scrollToSection('learning', true); } },
      { id: 'section-interests', label: 'Jump to Interests', hint: 'Section 06', keywords: 'interests fiction reading gaming minecraft books music science technology ai', run: function () { closePalette(true); scrollToSection('interests', true); } },
      { id: 'section-direction', label: 'Jump to Direction', hint: 'Section 07', keywords: 'direction goals ambitions future hopes plans', run: function () { closePalette(true); scrollToSection('direction', true); } },
      { id: 'section-library', label: 'Jump to The Library', hint: 'Section 08', keywords: 'library shelves games fiction music mathematics technology', run: function () { closePalette(true); scrollToSection('library', true); } },
      { id: 'section-logbook', label: 'Jump to The Logbook', hint: 'Section 09', keywords: 'logbook log timeline notes', run: function () { closePalette(true); scrollToSection('logbook', true); } },
      { id: 'dossier-aether', label: 'Open dossier: AETHER', hint: 'Project I', keywords: 'aether project dossier celestial orbital', run: function (trigger) { closePalette(false); openDossier('aether', trigger); } },
      { id: 'dossier-aetrix', label: 'Open dossier: AETRIX', hint: 'Project II', keywords: 'aetrix project dossier signal', run: function (trigger) { closePalette(false); openDossier('aetrix', trigger); } },
      { id: 'dossier-horizon', label: 'Open dossier: HORIZON', hint: 'Project III', keywords: 'horizon project dossier city skyline', run: function (trigger) { closePalette(false); openDossier('horizon', trigger); } },
      { id: 'motion-eco', label: 'Motion profile: Eco', hint: 'Profile', keywords: 'motion eco static minimal animation settings', run: function () { closePalette(true); applyMode('eco', true); } },
      { id: 'motion-balanced', label: 'Motion profile: Balanced', hint: 'Profile', keywords: 'motion balanced default animation settings', run: function () { closePalette(true); applyMode('balanced', true); } },
      { id: 'motion-cinematic', label: 'Motion profile: Cinematic', hint: 'Profile', keywords: 'motion cinematic full animation settings', run: function () { closePalette(true); applyMode('cinematic', true); } },
      { id: 'toggle-cursor', label: state.cursorPref ? 'Turn custom pointer off' : 'Turn custom pointer on', hint: 'Pointer', keywords: 'cursor pointer reticle mouse settings', run: function () { closePalette(true); setCursorPref(!state.cursorPref, true); } },
      { id: 'open-dream', label: 'Open the dream room', hint: 'Hidden', keywords: 'dream room hidden secret stars constellation', run: function (trigger) { closePalette(false); openDreamRoom(trigger); } },
      { id: 'send-meteor', label: 'Send a meteor shower', hint: 'Sky', keywords: 'meteor shower moon sky stars', run: function () {         closePalette(true); scrollToTop(false); window.setTimeout(function () { triggerMeteorShower(5, 'Meteor shower released.'); }, state.reduced ? 0 : 850); } },
      { id: 'back-to-top', label: 'Back to top', hint: 'Top', keywords: 'top home start scroll up', run: function () { closePalette(true); scrollToTop(true); } }
    ];
    return actions;
  }

  function buildPaletteItems() {
    if (!paletteList) return;
    paletteList.textContent = '';
    paletteActions.forEach(function (action, i) {
      var li = doc.createElement('li');
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'palette__item';
      btn.setAttribute('data-action', action.id);
      btn.setAttribute('data-index', String(i));
      btn.appendChild(makeEl('span', 'palette__item-idx', String(i + 1).padStart(2, '0')));
      btn.appendChild(makeEl('span', 'palette__item-label', action.label));
      btn.appendChild(makeEl('span', 'palette__item-hint', action.hint || ''));
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-index'));
        runPaletteAction(idx);
      });
      li.appendChild(btn);
      paletteList.appendChild(li);
    });
  }

  function filterPalette() {
    if (!paletteInput || !paletteList) return;
    var query = paletteInput.value.trim().toLowerCase();
    var terms = query.split(/\s+/).filter(Boolean);
    var visible = [];
    $$('.palette__item', paletteList).forEach(function (btn) {
      var idx = Number(btn.getAttribute('data-index'));
      var action = paletteActions[idx];
      if (!action) return;
      var haystack = (action.label + ' ' + (action.hint || '') + ' ' + (action.keywords || '')).toLowerCase();
      var match = terms.every(function (term) { return haystack.indexOf(term) !== -1; });
      if (btn.parentNode) btn.parentNode.hidden = !match;
      btn.tabIndex = match ? 0 : -1;
      if (match) visible.push(btn);
    });
    paletteFiltered = visible;
    if (paletteEmpty) paletteEmpty.hidden = visible.length > 0;
    if (paletteStatus) {
      paletteStatus.textContent = visible.length
        ? visible.length + ' command' + (visible.length === 1 ? '' : 's') + ' available'
        : 'No command matches that.';
    }
  }

  function runPaletteAction(index) {
    var action = paletteActions[index];
    if (!action) return;
    var trigger = paletteLastFocus;
    action.run(trigger);
  }

  function openPalette(trigger) {
    if (!palette) return;
    if (state.dreamOpen || state.dossierOpen) return;
    if (state.menuOpen) setMenu(false);
    doc.dispatchEvent(new CustomEvent('motion:close-panel'));
    paletteLastFocus = trigger || doc.activeElement;
    paletteActions = getPaletteActions();
    buildPaletteItems();
    if (paletteInput) paletteInput.value = '';
    filterPalette();
    if (!palette.open) {
      if (typeof palette.showModal === 'function') palette.showModal();
      else palette.setAttribute('open', '');
    }
    updateModalState();
    if (paletteInput) paletteInput.focus();
    setStatus(paletteStatus, paletteActions.length + ' commands available.');
  }

  function closePalette(restoreFocus) {
    if (!palette || !palette.open) return;
    palette.close();
    updateModalState();
    var trigger = paletteLastFocus;
    paletteLastFocus = null;
    if (restoreFocus !== false && trigger && doc.contains(trigger) && typeof trigger.focus === 'function') {
      trigger.focus({ preventScroll: true });
    }
  }

  function setupPalette() {
    if (!palette) return;
    $$('[data-palette-open]').forEach(function (btn) {
      btn.addEventListener('click', function () { openPalette(btn); });
    });
    var closeBtn = $('[data-palette-close]', palette);
    if (closeBtn) closeBtn.addEventListener('click', function () { closePalette(true); });
    palette.addEventListener('cancel', function (e) {
      e.preventDefault();
      closePalette(true);
    });
    palette.addEventListener('close', function () { updateModalState(); });
    palette.addEventListener('click', function (e) {
      if (e.target === palette) closePalette(true);
    });
    if (paletteInput) {
      paletteInput.addEventListener('input', filterPalette);
      paletteInput.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          if (!paletteFiltered.length) return;
          e.preventDefault();
          var target = e.key === 'ArrowDown' ? paletteFiltered[0] : paletteFiltered[paletteFiltered.length - 1];
          target.focus();
        } else if (e.key === 'Enter') {
          if (!paletteFiltered.length) return;
          e.preventDefault();
          runPaletteAction(Number(paletteFiltered[0].getAttribute('data-index')));
        }
      });
    }
    if (paletteList) {
      paletteList.addEventListener('keydown', function (e) {
        var btn = e.target.closest && e.target.closest('.palette__item');
        if (!btn) return;
        var idx = paletteFiltered.indexOf(btn);
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (paletteFiltered.length) paletteFiltered[(idx + 1) % paletteFiltered.length].focus();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (idx <= 0) { if (paletteInput) paletteInput.focus(); }
          else paletteFiltered[idx - 1].focus();
        } else if (e.key === 'Home') {
          e.preventDefault();
          if (paletteInput) paletteInput.focus();
        }
      });
    }
  }

  /* ==================================================================
     GLOBAL KEYS, PREFERENCES, LIFECYCLE AND INIT
     ================================================================== */
  function handleGlobalKeydown(e) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      if (state.paletteOpen) {
        closePalette(true);
        return;
      }
      if (state.dossierOpen || state.dreamOpen) return;
      openPalette(doc.activeElement);
      return;
    }
    if (e.key === 'Escape' && !e.defaultPrevented) {
      if (root.classList.contains('is-entering')) {
        finishEntrance(false);
        return;
      }
      if (state.menuOpen) {
        setMenu(false);
        var navToggle = $('.nav-toggle');
        if (navToggle) navToggle.focus();
        return;
      }
      if (state.modalOpen) return;
      var active = doc.activeElement;
      if (active && active.closest && active.closest('.log-entry')) {
        var entry = active.closest('.log-entry');
        var summary = $('summary', entry);
        closeLogEntry(entry, false);
        if (summary) summary.focus();
        return;
      }
      var openTile = $('.archive-tile.is-open');
      if (openTile && active && openTile.contains(active)) {
        closeTile(openTile);
        scheduleMeasure();
      }
    }
  }

  function setupGlobalKeys() {
    doc.addEventListener('keydown', handleGlobalKeydown);
  }

  function handleMotionPreferenceChange() {
    var wasReduced = state.reduced;
    state.reduced = !!(reduceQuery && reduceQuery.matches);
    if (wasReduced === state.reduced) return;
    stopQualityProbe();
    state.qualityPerfCap = 'ultra';
    state.qualityStrain = false;
    state.qualityMinimal = false;
    if (typeof QUALITY_PROBE !== 'undefined') QUALITY_PROBE.healthy = 0;
    if (state.reduced) {
      finishEntrance(true);
      resetPointerEffects();
      revealAllImmediately();
      refreshDeviceQuality('reduced');
      syncCursorUI();
      modeSubscribers.forEach(function (fn) { try { fn(state.mode); } catch (err) {} });
      updateMeteorSchedule();
      setStatus($('#motion-status'), 'Reduced motion is on. Animations are off.');
    } else {
      refreshDeviceQuality('reduced-off');
      refreshReveals();
      syncCursorUI();
      modeSubscribers.forEach(function (fn) { try { fn(state.mode); } catch (err) {} });
      updateMeteorSchedule();
      scheduleQualityProbe(1200);
      scheduleMeasure();
    }
  }

  function handleFinePointerChange() {
    state.finePointer = !!(finePointerQuery && finePointerQuery.matches);
    syncCursorUI();
    if (!state.finePointer) resetPointerEffects();
    stopQualityProbe();
    if (typeof QUALITY_PROBE !== 'undefined') QUALITY_PROBE.healthy = 0;
    refreshDeviceQuality('pointer');
    scheduleQualityProbe(1200);
  }

  function handleVisibility() {
    state.tabVisible = !doc.hidden;
    root.classList.toggle('is-tab-hidden', !state.tabVisible);
    Scheduler.setPaused(!state.tabVisible);
    if (!state.tabVisible) {
      clearMeteorTimer();
      clearBurstTimers();
      stopQualityProbe();
    } else {
      updateMeteorSchedule();
      requestScrollFrame();
      scheduleQualityProbe(1500);
    }
  }

  function setupLifecycleListeners() {
    if (reduceQuery) {
      if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', handleMotionPreferenceChange);
      else if (reduceQuery.addListener) reduceQuery.addListener(handleMotionPreferenceChange);
    }
    if (finePointerQuery) {
      if (finePointerQuery.addEventListener) finePointerQuery.addEventListener('change', handleFinePointerChange);
      else if (finePointerQuery.addListener) finePointerQuery.addListener(handleFinePointerChange);
    }
    doc.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('load', function () {
      measureScroll();
      requestScrollFrame();
      updateMeteorSchedule();
    });
    if (doc.fonts && doc.fonts.ready && typeof doc.fonts.ready.then === 'function') {
      doc.fonts.ready.then(function () {
        positionWindowLights();
        scheduleMeasure();
        refreshReveals();
      }).catch(function () {});
    }
    window.addEventListener('pageshow', function () {
      measureScroll();
      requestScrollFrame();
      updateMeteorSchedule();
    });
  }

  /* Map the warm window lights onto the same object-fit cover crop as the
     hero artwork. Source coordinates are in the 1400 x 756 scene image. */
  var WINDOW_LIGHT_SOURCES = [[985, 585], [1105, 500], [1120, 610], [1240, 545]];
  function positionWindowLights() {
    var hero = $('#home');
    var lights = $$('.window-light');
    if (!hero || !lights.length) return;
    var W = hero.clientWidth || 1;
    var H = hero.clientHeight || 1;
    var iw = 1400;
    var ih = 756;
    var scale = Math.max(W / iw, H / ih);
    var rw = iw * scale;
    var rh = ih * scale;
    var offX = (W - rw) * 0.62;
    var offY = (H - rh) * 0.44;
    var zoom = 1.06;
    lights.forEach(function (el, i) {
      var src = WINDOW_LIGHT_SOURCES[i % WINDOW_LIGHT_SOURCES.length];
      var x = offX + src[0] * scale;
      var y = offY + src[1] * scale;
      x = W / 2 + (x - W / 2) * zoom;
      y = H / 2 + (y - H / 2) * zoom;
      el.style.left = (x / W * 100).toFixed(3) + '%';
      el.style.top = (y / H * 100).toFixed(3) + '%';
      el.style.width = (18 * scale * zoom).toFixed(1) + 'px';
      el.style.height = (28 * scale * zoom).toFixed(1) + 'px';
      // Cropped-out window lights must not keep animating off screen.
      el.classList.toggle('is-offscreen', x < -12 || x > W + 12 || y < -12 || y > H + 12);
    });
  }

  function setupHeroStars() {
    var stars = $$('.hero__stars .hstar');
    stars.forEach(function (star, i) {
      var a = Math.sin((i + 1) * 12.9898) * 43758.5453;
      var b = a - Math.floor(a);
      var c = Math.sin((i + 19) * 78.233) * 12543.123;
      var d = c - Math.floor(c);
      var e = Math.sin((i + 47) * 39.346) * 23719.77;
      var f = e - Math.floor(e);
      var tier = i < 16 ? 1 : (i < 32 ? 2 : (i < 46 ? 3 : 4));
      star.classList.add('hstar--tier-' + tier);
      star.style.setProperty('--tw-dur', (6.4 + b * 5.6).toFixed(2) + 's');
      star.style.setProperty('--tw-delay', (-(d * 9.5)).toFixed(2) + 's');
      star.style.setProperty('--tw-lo', (0.24 + f * 0.2).toFixed(2));
      star.style.setProperty('--tw-mid', (0.56 + b * 0.2).toFixed(2));
      star.style.setProperty('--tw-hi', (0.78 + d * 0.2).toFixed(2));
      star.style.setProperty('--tw-lo2', (0.38 + f * 0.28).toFixed(2));
    });
  }

  function init() {
    state.reduced = !!(reduceQuery && reduceQuery.matches);
    state.finePointer = !!(finePointerQuery && finePointerQuery.matches);
    state.tabVisible = !doc.hidden;
    state.mode = readMode();
    state.cursorPref = readCursorPref();
    state.qualityPerfCap = 'ultra';
    state.qualityStrain = false;
    state.qualityMinimal = false;
    root.setAttribute('data-motion', state.mode);
    state.qualityDevice = deviceTargetQuality();
    state.quality = effectiveQuality();
    state.qualityReason = 'init';
    applyQualityAttrs();
    setupHeroStars();
    positionWindowLights();
    syncModeUI();
    root.classList.add('js-ready');
    if (state.tabVisible === false) root.classList.add('is-tab-hidden');

    syncCursorUI();
    setupMotionUI();
    setupEntrance();
    setupScroll();
    setupNav();
    setupReveals();
    setupPause();
    setupPointer();
    setupMeteorsAndEggs();
    setupCurrently();
    setupProjects();
    setupLibrary();
    setupLogbook();
    setupDossier();
    setupArmillary();
    setupDreamRoom();
    setupPalette();
    setupGlobalKeys();
    setupLifecycleListeners();

    measureScroll();
    requestScrollFrame();
    if (!root.classList.contains('is-entering')) markLoaded();

    window.ARTHUR_DREAMSCAPE = {
      version: '1.0',
      getState: function () {
        return {
          mode: state.mode,
          reduced: state.reduced,
          cursorPref: state.cursorPref,
          modalOpen: state.modalOpen,
          menuOpen: state.menuOpen,
          heroVisible: state.heroVisible,
          tabVisible: state.tabVisible,
          schedulerJobs: Scheduler.size(),
          schedulerRunning: Scheduler.running(),
          loaded: state.loaded,
          entranceDone: entranceDone,
          quality: state.quality,
          qualityDevice: state.qualityDevice,
          qualityPerfCap: state.qualityPerfCap,
          qualityCeiling: state.qualityCeiling,
          qualityReason: state.qualityReason,
          qualityPerf: state.lastPerf,
          qualityProbeActive: state.qualityProbeActive,
          qualityStrain: state.qualityStrain,
          qualityMinimal: state.qualityMinimal,
          qualitySignals: deviceSignals()
        };
      },
      openPalette: openPalette,
      closePalette: closePalette,
      openDossier: openDossier,
      closeDossier: closeDossier,
      openDreamRoom: openDreamRoom,
      closeDreamRoom: closeDreamRoom,
      applyMode: applyMode
    };
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})();
