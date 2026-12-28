/* ==========================================================================
   ARTHUR.EXE — interactions and observatory motion
   Vanilla JavaScript, no dependencies. Every feature checks for its elements
   first, so editing the HTML cannot break the rest of the page.

   Performance notes:
   - Three motion profiles: eco, balanced (default) and cinematic. The profile
     is stored in localStorage and mirrored on <html data-motion="...">.
   - The hero starfield is a single loop that updates and draws at 30 fps,
     and only while the hero is visible, the tab is open and no dialog is up.
   - No project, library, logbook or footer effect runs while idle: CSS moves
     them only on hover, focus or an explicit tap.
   - Scroll work is coalesced into one rAF; section positions are cached and
     refreshed on resize, font load and content changes (no per-frame
     getBoundingClientRect calls).
   - One pointer engine drives the hero parallax, reticle, tilt, magnetic
     controls, armillary and cursor. It runs only while values are settling.
   - prefers-reduced-motion overrides every profile.
   ========================================================================== */
(function () {
  'use strict';

  var docEl = document.documentElement;
  var MOTION_KEY = 'arthur-motion-mode';
  var mediaReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var mediaFine = window.matchMedia('(min-width: 861px) and (hover: hover) and (pointer: fine)');
  var mediaCursor = window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)');
  var mediaDesktop = window.matchMedia('(min-width: 861px)');
  var mediaHover = window.matchMedia('(hover: hover) and (pointer: fine)');

  var PROFILES = {
    eco: { stars: 0, starScale: 0.8, maxPixels: 0, cursor: false, parallax: 0, pointer: false, tilt: 0, magnetic: 0, logParallax: false, links: 0 },
    balanced: { stars: 26, starScale: 0.8, maxPixels: 1400000, cursor: true, parallax: 0.55, pointer: true, tilt: 2.4, magnetic: 0.65, logParallax: true, links: 2 },
    cinematic: { stars: 38, starScale: 0.92, maxPixels: 2300000, cursor: true, parallax: 1, pointer: true, tilt: 4.2, magnetic: 1, logParallax: true, links: 3 }
  };

  function normalizeMode(value) { return value === 'eco' || value === 'balanced' || value === 'cinematic' ? value : null; }
  function readSavedMode() { try { return normalizeMode(window.localStorage.getItem(MOTION_KEY)); } catch (err) { return null; } }
  function saveMode(mode) { try { window.localStorage.setItem(MOTION_KEY, mode); } catch (err) {} }
  function clamp(value, min, max) { return value < min ? min : (value > max ? max : value); }
  function find(selector, root) { return (root || document).querySelector(selector); }
  function findAll(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function onMediaChange(query, handler) {
    if (typeof query.addEventListener === 'function') query.addEventListener('change', handler);
    else if (typeof query.addListener === 'function') query.addListener(handler);
  }
  function prefersReducedMotion() { return mediaReduce.matches; }

  var currentMode = normalizeMode(docEl.getAttribute('data-motion')) || readSavedMode() || 'balanced';
  var motionListeners = [];
  var resizeListeners = [];
  var state = { pageHidden: document.hidden, heroVisible: true };
  var menuOpen = false;
  var dialogOpen = false;

  function profile() { return PROFILES[currentMode] || PROFILES.balanced; }
  function motionActive() { return !prefersReducedMotion() && currentMode !== 'eco'; }

  /* ------------------------------------------------------------------
     Motion profile control (Eco / Balanced / Cinematic)
     ------------------------------------------------------------------ */
  var motionToggle = find('[data-motion-toggle]');
  var motionPanel = document.getElementById('motion-panel');
  var motionValue = find('[data-motion-value]');
  var motionStatus = document.getElementById('motion-status');
  var motionRadios = findAll('[data-motion-option]');
  var MOTION_LABELS = { eco: 'Eco', balanced: 'Balanced', cinematic: 'Cinematic' };

  function syncMotionUI() {
    var label = MOTION_LABELS[currentMode] || 'Balanced';
    if (motionValue) motionValue.textContent = label;
    if (motionToggle) motionToggle.setAttribute('aria-label', 'Motion mode: ' + label + '. Open motion settings.');
    motionRadios.forEach(function (radio) { radio.checked = radio.value === currentMode; });
  }

  function setMotionPanel(open) {
    if (!motionToggle || !motionPanel) return;
    motionToggle.setAttribute('aria-expanded', String(open));
    if (open) {
      motionPanel.removeAttribute('hidden');
      var checked = motionRadios.filter(function (radio) { return radio.checked; })[0] || motionRadios[0];
      if (checked) checked.focus();
    } else {
      motionPanel.setAttribute('hidden', '');
    }
  }

  function applyMode(mode, options) {
    options = options || {};
    var next = normalizeMode(mode) || 'balanced';
    var changed = next !== currentMode;
    currentMode = next;
    docEl.setAttribute('data-motion', currentMode);
    if (options.save) saveMode(currentMode);
    syncMotionUI();
    if (changed) {
      motionListeners.forEach(function (fn) {
        try { fn(currentMode); } catch (err) {}
      });
    }
    if (options.announce && motionStatus) {
      motionStatus.textContent = 'Motion mode set to ' + (MOTION_LABELS[currentMode] || currentMode) + '.';
    }
  }

  if (motionToggle && motionPanel) {
    motionToggle.addEventListener('click', function () {
      var open = motionToggle.getAttribute('aria-expanded') !== 'true';
      if (open) setMenu(false);
      setMotionPanel(open);
    });
    motionRadios.forEach(function (radio) {
      radio.addEventListener('change', function () {
        if (radio.checked) applyMode(radio.value, { save: true, announce: true });
      });
    });
    document.addEventListener('click', function (event) {
      if (motionToggle.getAttribute('aria-expanded') !== 'true') return;
      if (motionToggle.parentNode && motionToggle.parentNode.contains(event.target)) return;
      setMotionPanel(false);
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && motionToggle.getAttribute('aria-expanded') === 'true') {
        setMotionPanel(false);
        motionToggle.focus();
      }
    });
  }

  /* ------------------------------------------------------------------
     Page-load entrance and tab visibility
     ------------------------------------------------------------------ */
  var hasLoaded = false;
  function markLoaded() {
    if (hasLoaded) return;
    hasLoaded = true;
    requestAnimationFrame(function () { docEl.classList.add('is-loaded'); });
  }
  requestAnimationFrame(function () { requestAnimationFrame(markLoaded); });
  window.addEventListener('load', markLoaded, { once: true });

  document.addEventListener('visibilitychange', function () {
    state.pageHidden = document.hidden;
    docEl.classList.toggle('is-tab-hidden', state.pageHidden);
    if (state.pageHidden) resetPointerEffects();
    syncStarfield();
  });
  if (state.pageHidden) docEl.classList.add('is-tab-hidden');

  /* ------------------------------------------------------------------
     Shared element references and layout cache
     ------------------------------------------------------------------ */
  var header = document.getElementById('site-header');
  var progressBar = header ? find('.header-progress', header) : null;
  var navLinks = findAll('[data-nav-link]');
  var navSections = findAll('[data-nav-section]');
  var heroSection = document.getElementById('home');
  var heroTitle = document.getElementById('hero-title');
  var footer = document.getElementById('footer');
  var logbookFrame = find('.logbook__frame');
  var logEntriesEl = document.getElementById('log-entries');
  var progressOrb = find('[data-progress-orb]');
  var orbFill = progressOrb ? find('.progress-orb__fill', progressOrb) : null;
  var ORB_CIRC = orbFill ? 2 * Math.PI * orbFill.r.baseVal.value : 0;
  var starfield = null;

  if (orbFill) {
    orbFill.style.strokeDasharray = ORB_CIRC.toFixed(2);
    orbFill.style.strokeDashoffset = ORB_CIRC.toFixed(2);
  }

  var layout = { vw: window.innerWidth || 1, vh: 1, docH: 1, heroH: 1, footerTop: 1e9, logTop: 0, logH: 0, frameTop: 0, frameH: 0, sections: [] };

  function measureLayout() {
    var y = window.scrollY || window.pageYOffset || 0;
    layout.vh = window.innerHeight || 1;
    layout.docH = docEl.scrollHeight;
    if (heroSection) {
      var hr = heroSection.getBoundingClientRect();
      layout.heroH = hr.height;
    }
    if (footer) layout.footerTop = footer.getBoundingClientRect().top + y;
    if (logEntriesEl) {
      var lr = logEntriesEl.getBoundingClientRect();
      layout.logTop = lr.top + y;
      layout.logH = lr.height;
    }
    if (logbookFrame) {
      var fr = logbookFrame.getBoundingClientRect();
      layout.frameTop = fr.top + y;
      layout.frameH = fr.height;
    }
    layout.sections = navSections.map(function (el) {
      var rect = el.getBoundingClientRect();
      return { el: el, top: rect.top + y, height: rect.height };
    });
  }

  var layoutTick = false;
  function requestLayout() {
    if (layoutTick) return;
    layoutTick = true;
    requestAnimationFrame(function () {
      layoutTick = false;
      measureLayout();
      requestScrollFrame();
      for (var i = 0; i < resizeListeners.length; i++) resizeListeners[i]();
    });
  }

  /* ------------------------------------------------------------------
     Scroll engine: header state, progress, orb, hero parallax,
     section scenes, logbook timeline and image parallax.
     ------------------------------------------------------------------ */
  var scrollTicking = false;
  var lastOrbOffset = -1;
  var orbVisible = false;
  var lastScrolled = null;
  var lastHeroShift = null;
  var lastLogProgress = -1;
  var lastFrameShift = null;
  var sceneState = [];

  function setActiveNav(id) {
    navLinks.forEach(function (link) {
      var active = link.getAttribute('data-nav-link') === id;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }

  function updateScrollFrame() {
    scrollTicking = false;
    var y = window.scrollY || window.pageYOffset || 0;
    var vh = layout.vh;
    var max = Math.max(1, layout.docH - vh);
    var progress = clamp(y / max, 0, 1);

    var scrolled = y > 24;
    if (header && scrolled !== lastScrolled) {
      lastScrolled = scrolled;
      header.classList.toggle('is-scrolled', scrolled);
    }
    if (progressBar) progressBar.style.transform = 'scaleX(' + progress.toFixed(4) + ')';

    if (progressOrb) {
      var offset = ORB_CIRC * (1 - progress);
      if (Math.abs(offset - lastOrbOffset) > 0.2) {
        lastOrbOffset = offset;
        if (orbFill) orbFill.style.strokeDashoffset = offset.toFixed(2);
      }
      var showOrb = y > vh * 0.85 && (layout.footerTop - y) > vh * 0.72 && !dialogOpen && !menuOpen;
      if (showOrb !== orbVisible) {
        orbVisible = showOrb;
        progressOrb.classList.toggle('is-visible', showOrb);
      }
    }

    /* Hero image parallax (off in Eco and reduced motion) */
    if (heroSection) {
      var parallax = motionActive() ? profile().parallax : 0;
      if (parallax > 0 && y < layout.heroH + 200) {
        var hp = clamp(y / Math.max(1, layout.heroH), 0, 1);
        var shift = (hp * 44 * parallax).toFixed(2);
        if (shift !== lastHeroShift) {
          lastHeroShift = shift;
          heroSection.style.setProperty('--hero-shift', shift);
        }
      } else if (lastHeroShift !== null) {
        lastHeroShift = null;
        heroSection.style.removeProperty('--hero-shift');
      }
    }

    /* Section scenes: watermark and orbit drift */
    for (var i = 0; i < layout.sections.length; i++) {
      var s = layout.sections[i];
      var top = s.top - y;
      var bottom = top + s.height;
      if (bottom < -80 || top > vh + 80) continue;
      var span = vh / 2 + s.height / 2;
      var sp = clamp((top + s.height / 2 - vh / 2) / Math.max(1, span), -1, 1);
      var sa = 1 - Math.abs(sp);
      var prev = sceneState[i];
      if (!prev || Math.abs(sp - prev.p) > 0.004 || Math.abs(sa - prev.a) > 0.004) {
        sceneState[i] = { p: sp, a: sa };
        s.el.style.setProperty('--scene-p', sp.toFixed(3));
        s.el.style.setProperty('--scene-a', sa.toFixed(3));
      }
    }

    /* Logbook: timeline rail draws with scroll; image drifts slightly */
    if (logEntriesEl && layout.logH > 0) {
      var logNear = y + vh > layout.logTop - 200 && y < layout.logTop + layout.logH + 200;
      if (logNear && motionActive()) {
        var lp = clamp((y + vh * 0.75 - layout.logTop) / Math.max(1, layout.logH + vh * 0.3), 0, 1);
        var lpR = Math.round(lp * 1000) / 1000;
        if (lpR !== lastLogProgress) {
          lastLogProgress = lpR;
          logEntriesEl.style.setProperty('--log-progress', lpR.toFixed(3));
        }
      } else if (lastLogProgress !== -1) {
        lastLogProgress = -1;
        logEntriesEl.style.removeProperty('--log-progress');
      }
    }
    if (logbookFrame && layout.frameH > 0) {
      var frameTop = layout.frameTop - y;
      var frameNear = frameTop + layout.frameH > -120 && frameTop < vh + 120;
      if (motionActive() && profile().logParallax && frameNear) {
        var center = (frameTop + layout.frameH / 2 - vh / 2) / Math.max(1, vh);
        var fshift = (clamp(center, -1, 1) * 12).toFixed(1);
        if (fshift !== lastFrameShift) {
          lastFrameShift = fshift;
          logbookFrame.style.setProperty('--log-shift', fshift);
        }
      } else if (lastFrameShift !== null) {
        lastFrameShift = null;
        logbookFrame.style.removeProperty('--log-shift');
      }
    }
  }

  function requestScrollFrame() {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(updateScrollFrame);
  }

  window.addEventListener('scroll', requestScrollFrame, { passive: true });
  window.addEventListener('resize', requestLayout, { passive: true });
  if ('ResizeObserver' in window) {
    var layoutObserver = new ResizeObserver(requestLayout);
    layoutObserver.observe(document.body);
  }
  if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
    document.fonts.ready.then(requestLayout);
  }

  if ('IntersectionObserver' in window && navSections.length) {
    var navObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) setActiveNav(entry.target.id);
      });
    }, { rootMargin: '-40% 0px -55% 0px', threshold: 0 });
    navSections.forEach(function (section) { navObserver.observe(section); });
  }

  /* Pause CSS ambience inside off-screen scenes */
  var pauseTargets = findAll('[data-pause-offscreen]');
  if ('IntersectionObserver' in window && pauseTargets.length) {
    var pauseObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        entry.target.classList.toggle('is-offscreen', !entry.isIntersecting);
      });
    }, { threshold: 0.01 });
    pauseTargets.forEach(function (el) { pauseObserver.observe(el); });
  }

  /* ------------------------------------------------------------------
     Scroll reveals (reveal once). Reduced motion shows everything.
     ------------------------------------------------------------------ */
  var revealEls = findAll('[data-reveal]');
  var revealObserver = null;

  function showAllReveals() {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }

  function setupReveals() {
    if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
      showAllReveals();
      if (revealObserver) { revealObserver.disconnect(); revealObserver = null; }
      return;
    }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(function (entries, observer) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      }, { rootMargin: '0px 0px -7% 0px', threshold: 0.12 });
    }
    revealEls.forEach(function (el) {
      if (!el.classList.contains('is-visible')) revealObserver.observe(el);
    });
  }
  docEl.classList.add('js-ready');
  setupReveals();

  /* ------------------------------------------------------------------
     Smooth in-page scrolling (rAF, cancellable, instant when reduced)
     ------------------------------------------------------------------ */
  var scrollAnim = null;
  var scrollOffsetCache = null;

  function cancelScrollAnim() {
    if (!scrollAnim) return;
    cancelAnimationFrame(scrollAnim.raf);
    scrollAnim = null;
    docEl.classList.remove('is-scrolling');
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function scrollOffsetTop() {
    if (scrollOffsetCache === null) {
      var pad = parseFloat(getComputedStyle(docEl).scrollPaddingTop);
      scrollOffsetCache = isNaN(pad) ? 84 : pad;
    }
    return scrollOffsetCache;
  }

  function scrollToY(targetY, options) {
    options = options || {};
    cancelScrollAnim();
    var startY = window.scrollY || window.pageYOffset || 0;
    var maxY = Math.max(0, docEl.scrollHeight - window.innerHeight);
    targetY = clamp(targetY, 0, maxY);
    var distance = Math.abs(targetY - startY);

    if (prefersReducedMotion() || options.instant || distance < 2) {
      window.scrollTo(0, targetY);
      if (options.onComplete) options.onComplete();
      return;
    }

    var duration = clamp(distance * 0.5, 420, 950);
    var startTime = 0;
    docEl.classList.add('is-scrolling');
    scrollAnim = { raf: 0 };

    function step(now) {
      if (!scrollAnim) return;
      if (!startTime) startTime = now;
      var t = clamp((now - startTime) / duration, 0, 1);
      window.scrollTo(0, startY + (targetY - startY) * easeInOutCubic(t));
      if (t < 1) {
        scrollAnim.raf = requestAnimationFrame(step);
      } else {
        scrollAnim = null;
        docEl.classList.remove('is-scrolling');
        window.scrollTo(0, targetY);
        if (options.onComplete) options.onComplete();
      }
    }
    scrollAnim.raf = requestAnimationFrame(step);
  }

  window.addEventListener('wheel', cancelScrollAnim, { passive: true });
  window.addEventListener('touchstart', cancelScrollAnim, { passive: true });
  document.addEventListener('keydown', function (event) {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].indexOf(event.key) !== -1) {
      cancelScrollAnim();
    }
  });

  function focusAfterScroll(target, hash) {
    var focusEl = null;
    if (hash === 'top' || hash === 'home') {
      focusEl = heroTitle || heroSection;
    } else if (target) {
      if (target.matches('[data-nav-section]')) {
        focusEl = target.querySelector('h2[id], .hero__title') || target;
      } else {
        focusEl = target;
      }
    }
    if (!focusEl) return;
    if (!focusEl.hasAttribute('tabindex') && !/^(a|button|input|select|textarea)$/i.test(focusEl.tagName)) {
      focusEl.setAttribute('tabindex', '-1');
    }
    try { focusEl.focus({ preventScroll: true }); }
    catch (err) { focusEl.focus(); }
  }

  document.addEventListener('click', function (event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!link) return;
    if (link.target && link.target !== '_self') return;
    if (link.hasAttribute('download')) return;
    var href = link.getAttribute('href');
    if (!href || href.charAt(0) !== '#' || href.length < 2) return;
    var hash = href.slice(1);
    var target = document.getElementById(hash);
    if (!target) return;

    event.preventDefault();
    var isTop = hash === 'top' || hash === 'home';
    var top = isTop ? 0 : target.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0) - scrollOffsetTop();
    var instant = link.classList.contains('skip-link');
    scrollToY(top, {
      instant: instant,
      onComplete: function () {
        if (window.history && typeof window.history.replaceState === 'function') {
          var clean = window.location.pathname + window.location.search;
          window.history.replaceState(null, '', isTop ? clean : '#' + hash);
        }
        focusAfterScroll(target, hash);
        requestScrollFrame();
      }
    });
  });

  /* ------------------------------------------------------------------
     Mobile navigation
     ------------------------------------------------------------------ */
  var navToggle = find('.nav-toggle');
  var primaryNav = document.getElementById('primary-nav');
  var navScrim = find('.nav-scrim');

  function setMenu(open) {
    if (!navToggle || !primaryNav || !header) return;
    menuOpen = open;
    primaryNav.classList.toggle('is-open', open);
    header.classList.toggle('menu-open', open);
    docEl.classList.toggle('menu-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    var navLabel = find('.nav-toggle__label', navToggle);
    if (navLabel) navLabel.textContent = open ? 'Close' : 'Menu';
    if (open) setMotionPanel(false);
    requestScrollFrame();
    syncStarfield();
  }

  if (navToggle && primaryNav && header) {
    navToggle.addEventListener('click', function () {
      setMenu(navToggle.getAttribute('aria-expanded') !== 'true');
    });
    primaryNav.addEventListener('click', function (event) {
      if (event.target.closest('a')) setMenu(false);
    });
    if (navScrim) {
      navScrim.addEventListener('click', function () {
        setMenu(false);
        navToggle.focus();
      });
    }
    document.addEventListener('click', function (event) {
      if (menuOpen && !header.contains(event.target)) setMenu(false);
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && menuOpen) {
        setMenu(false);
        navToggle.focus();
      }
    });
    onMediaChange(mediaDesktop, function (event) {
      if (event.matches) setMenu(false);
    });
  }

  /* ------------------------------------------------------------------
     Library shelf notes (click to pin, hover peeks, one open at a time)
     ------------------------------------------------------------------ */
  var tiles = findAll('.archive-tile');

  function closeTile(tile) {
    tile.classList.remove('is-open');
    tile.setAttribute('aria-expanded', 'false');
  }
  function closeAllTiles(except) {
    tiles.forEach(function (tile) {
      if (tile !== except) closeTile(tile);
    });
  }

  tiles.forEach(function (tile) {
    tile.addEventListener('click', function () {
      var willOpen = !tile.classList.contains('is-open');
      closeAllTiles(tile);
      tile.classList.toggle('is-open', willOpen);
      tile.setAttribute('aria-expanded', String(willOpen));
    });
  });

  document.addEventListener('click', function (event) {
    if (!event.target.closest('.archive-tile')) closeAllTiles();
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeAllTiles();
  });

  /* ------------------------------------------------------------------
     Pointer engine: hero parallax + reticle, tilt, magnetic pull,
     armillary and custom cursor share one pointermove listener and one
     rAF loop that stops as soon as the values settle.
     ------------------------------------------------------------------ */
  var heroPointer = { active: false, x: 0, y: 0 };
  var pointerState = {
    clientX: 0, clientY: 0, target: null, hasEvent: false, seen: false,
    hx: 0, hy: 0, nx: 0, ny: 0, chx: 0, chy: 0, cnx: 0, cny: 0,
    ringX: -100, ringY: -100, dotX: -100, dotY: -100, seenCursor: false,
    heroInside: false, raf: 0
  };
  var activeTilt = null;
  var activeMag = null;
  var activeArmFigure = null;
  var cursorEl = find('.cursor');
  var cursorRing = cursorEl ? find('.cursor__ring', cursorEl) : null;
  var cursorDot = cursorEl ? find('.cursor__dot', cursorEl) : null;
  var cursorOn = false;

  function pointerFxAllowed() { return motionActive() && profile().pointer && mediaFine.matches; }
  function cursorAllowed() { return pointerFxAllowed() && profile().cursor && mediaCursor.matches && !dialogOpen; }

  function resetTilt(el) {
    if (!el) return;
    el.classList.remove('is-tilting');
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--gx', '50%');
    el.style.setProperty('--gy', '40%');
  }
  function resetMagnetic(el) {
    if (!el) return;
    el.classList.remove('is-magnet');
    el.style.setProperty('--mag-x', '0px');
    el.style.setProperty('--mag-y', '0px');
  }
  function resetArmillary(figure) {
    if (!figure) return;
    figure.classList.remove('is-touching');
    figure.style.removeProperty('--arm-ry');
    figure.style.removeProperty('--arm-rx');
    figure.style.removeProperty('--arm-tx');
    figure.style.removeProperty('--arm-ty');
  }

  function setCursorState(enabled) {
    if (enabled === cursorOn) return;
    cursorOn = enabled;
    docEl.classList.toggle('has-cursor', enabled);
    if (!enabled && cursorEl) cursorEl.classList.remove('is-link', 'is-down', 'is-active');
  }

  function resetPointerEffects() {
    if (pointerState.raf) { cancelAnimationFrame(pointerState.raf); pointerState.raf = 0; }
    if (activeTilt) { resetTilt(activeTilt); activeTilt = null; }
    if (activeMag) { resetMagnetic(activeMag); activeMag = null; }
    if (activeArmFigure) { resetArmillary(activeArmFigure); activeArmFigure = null; }
    setCursorState(false);
    pointerState.hasEvent = false;
    pointerState.seenCursor = false;
    pointerState.heroInside = false;
    pointerState.hx = pointerState.hy = pointerState.nx = pointerState.ny = 0;
    pointerState.chx = pointerState.chy = pointerState.cnx = pointerState.cny = 0;
    heroPointer.active = false;
    if (heroSection) {
      heroSection.classList.remove('has-pointer');
      heroSection.style.removeProperty('--lx');
      heroSection.style.removeProperty('--ly');
      heroSection.style.removeProperty('--px');
      heroSection.style.removeProperty('--py');
    }
  }

  function pointerFrame() {
    pointerState.raf = 0;
    if (!pointerFxAllowed()) {
      if (pointerState.hasEvent) resetPointerEffects();
      return;
    }
    var cfg = profile();
    var evTarget = pointerState.target;
    var cx = pointerState.clientX;
    var cy = pointerState.clientY;
    var y = window.scrollY || window.pageYOffset || 0;

    /* ---- tilt, magnetic and armillary targets ---- */
    var tiltEl = !dialogOpen && evTarget && evTarget.closest ? evTarget.closest('[data-tilt]') : null;
    var magEl = evTarget && evTarget.closest ? evTarget.closest('[data-magnetic]') : null;
    var armBtn = !dialogOpen && evTarget && evTarget.closest ? evTarget.closest('[data-armillary-button]') : null;
    var armFigure = armBtn ? armBtn.closest('[data-armillary]') : null;

    if (tiltEl !== activeTilt) {
      if (activeTilt) resetTilt(activeTilt);
      activeTilt = tiltEl;
    }
    if (magEl !== activeMag) {
      if (activeMag) resetMagnetic(activeMag);
      activeMag = magEl;
    }
    if (armFigure !== activeArmFigure) {
      if (activeArmFigure) resetArmillary(activeArmFigure);
      activeArmFigure = armFigure;
    }

    if (activeTilt) {
      var tr = activeTilt.getBoundingClientRect();
      var tnx = clamp((cx - tr.left) / Math.max(1, tr.width), 0, 1);
      var tny = clamp((cy - tr.top) / Math.max(1, tr.height), 0, 1);
      var maxTilt = cfg.tilt;
      activeTilt.classList.add('is-tilting');
      activeTilt.style.setProperty('--ry', ((tnx - 0.5) * 2 * maxTilt).toFixed(2) + 'deg');
      activeTilt.style.setProperty('--rx', ((0.5 - tny) * 2 * maxTilt).toFixed(2) + 'deg');
      activeTilt.style.setProperty('--gx', (tnx * 100).toFixed(1) + '%');
      activeTilt.style.setProperty('--gy', (tny * 100).toFixed(1) + '%');
    }
    if (activeMag) {
      var mr = activeMag.getBoundingClientRect();
      var mdx = cx - (mr.left + mr.width / 2);
      var mdy = cy - (mr.top + mr.height / 2);
      var mk = cfg.magnetic;
      activeMag.classList.add('is-magnet');
      activeMag.style.setProperty('--mag-x', clamp(mdx * 0.3 * mk, -8, 8).toFixed(1) + 'px');
      activeMag.style.setProperty('--mag-y', clamp(mdy * 0.34 * mk, -6, 6).toFixed(1) + 'px');
    }
    if (activeArmFigure) {
      var ar = activeArmFigure.getBoundingClientRect();
      var anx = clamp((cx - ar.left) / Math.max(1, ar.width), 0, 1);
      var any = clamp((cy - ar.top) / Math.max(1, ar.height), 0, 1);
      activeArmFigure.classList.add('is-touching');
      activeArmFigure.style.setProperty('--arm-ry', ((anx - 0.5) * 2 * 14).toFixed(2) + 'deg');
      activeArmFigure.style.setProperty('--arm-rx', ((any - 0.5) * 2 * -10).toFixed(2) + 'deg');
      activeArmFigure.style.setProperty('--arm-tx', ((anx - 0.5) * 2 * 4).toFixed(2) + 'px');
      activeArmFigure.style.setProperty('--arm-ty', ((any - 0.5) * 2 * 3).toFixed(2) + 'px');
    }

    /* ---- hero parallax, spotlight and reticle ---- */
    var dyHero = cy + y;
    var heroInside = !!heroSection && state.heroVisible && !dialogOpen && !menuOpen &&
      dyHero >= 0 && dyHero <= layout.heroH && cx >= 0 && cx <= layout.vw;
    if (heroInside) {
      pointerState.hx = cx;
      pointerState.hy = dyHero;
      pointerState.nx = clamp((cx / Math.max(1, layout.vw)) * 2 - 1, -1, 1);
      pointerState.ny = clamp((dyHero / Math.max(1, layout.heroH)) * 2 - 1, -1, 1);
      if (!pointerState.heroInside) {
        pointerState.heroInside = true;
        heroSection.classList.add('has-pointer');
      }
    } else {
      pointerState.nx = 0;
      pointerState.ny = 0;
      if (pointerState.heroInside) {
        pointerState.heroInside = false;
        heroSection.classList.remove('has-pointer');
      }
    }
    heroPointer.active = heroInside;
    if (heroInside) { heroPointer.x = cx; heroPointer.y = dyHero; }

    if (state.heroVisible) {
      var hk = 0.16;
      pointerState.chx += (pointerState.hx - pointerState.chx) * hk;
      pointerState.chy += (pointerState.hy - pointerState.chy) * hk;
      pointerState.cnx += (pointerState.nx - pointerState.cnx) * 0.1;
      pointerState.cny += (pointerState.ny - pointerState.cny) * 0.1;
      heroSection.style.setProperty('--lx', pointerState.chx.toFixed(1) + 'px');
      heroSection.style.setProperty('--ly', pointerState.chy.toFixed(1) + 'px');
      heroSection.style.setProperty('--px', pointerState.cnx.toFixed(3));
      heroSection.style.setProperty('--py', pointerState.cny.toFixed(3));
    }

    /* ---- custom cursor ---- */
    var wantCursor = cursorAllowed();
    setCursorState(wantCursor);
    if (wantCursor && cursorEl) {
      if (!pointerState.seenCursor) {
        pointerState.seenCursor = true;
        pointerState.ringX = pointerState.dotX = cx;
        pointerState.ringY = pointerState.dotY = cy;
      }
      pointerState.ringX += (cx - pointerState.ringX) * 0.2;
      pointerState.ringY += (cy - pointerState.ringY) * 0.2;
      pointerState.dotX += (cx - pointerState.dotX) * 0.55;
      pointerState.dotY += (cy - pointerState.dotY) * 0.55;
      if (cursorRing) cursorRing.style.transform = 'translate3d(' + pointerState.ringX.toFixed(1) + 'px,' + pointerState.ringY.toFixed(1) + 'px,0)';
      if (cursorDot) cursorDot.style.transform = 'translate3d(' + pointerState.dotX.toFixed(1) + 'px,' + pointerState.dotY.toFixed(1) + 'px,0)';
      cursorEl.classList.add('is-active');
    }

    /* ---- continue only while values are still settling ---- */
    var heroSettling = state.heroVisible && (
      Math.abs(pointerState.hx - pointerState.chx) + Math.abs(pointerState.hy - pointerState.chy) > 0.35 ||
      Math.abs(pointerState.nx - pointerState.cnx) + Math.abs(pointerState.ny - pointerState.cny) > 0.004
    );
    var cursorSettling = wantCursor && (
      Math.abs(cx - pointerState.ringX) + Math.abs(cy - pointerState.ringY) > 0.2 ||
      Math.abs(cx - pointerState.dotX) + Math.abs(cy - pointerState.dotY) > 0.2
    );
    if (heroSettling || cursorSettling) {
      pointerState.raf = requestAnimationFrame(pointerFrame);
    }
  }

  window.addEventListener('pointermove', function (event) {
    if (event.pointerType === 'touch') return;
    pointerState.clientX = event.clientX;
    pointerState.clientY = event.clientY;
    pointerState.target = event.target;
    pointerState.hasEvent = true;
    if (!pointerFxAllowed()) {
      if (cursorOn || activeTilt || activeMag || activeArmFigure || pointerState.heroInside) resetPointerEffects();
      return;
    }
    if (!pointerState.raf) pointerState.raf = requestAnimationFrame(pointerFrame);
  }, { passive: true });

  document.addEventListener('pointerover', function (event) {
    if (!cursorOn || !cursorEl) return;
    var interactive = event.target && event.target.closest
      ? event.target.closest('a, button, summary, [data-tilt], label, input')
      : null;
    cursorEl.classList.toggle('is-link', !!interactive);
  }, { passive: true });
  window.addEventListener('pointerdown', function (event) {
    if (cursorOn && event.pointerType !== 'touch' && cursorEl) cursorEl.classList.add('is-down');
  }, { passive: true });
  window.addEventListener('pointerup', function () {
    if (cursorEl) cursorEl.classList.remove('is-down');
  }, { passive: true });
  document.addEventListener('pointerleave', function () {
    if (cursorEl) cursorEl.classList.remove('is-active', 'is-down');
  });
  document.addEventListener('pointerenter', function () {
    if (cursorOn && pointerState.seenCursor && cursorEl) cursorEl.classList.add('is-active');
  });
  window.addEventListener('blur', function () {
    if (pointerState.raf) { cancelAnimationFrame(pointerState.raf); pointerState.raf = 0; }
    if (activeTilt) { resetTilt(activeTilt); activeTilt = null; }
    if (activeMag) { resetMagnetic(activeMag); activeMag = null; }
    if (activeArmFigure) { resetArmillary(activeArmFigure); activeArmFigure = null; }
    pointerState.heroInside = false;
    pointerState.nx = 0;
    pointerState.ny = 0;
    heroPointer.active = false;
    if (heroSection) heroSection.classList.remove('has-pointer');
  });

  /* ------------------------------------------------------------------
     Hero starfield: 30 fps simulation and drawing, 20-26 stars in
     Balanced (28-38 in Cinematic), sprite-based drawing, no loop while
     hidden, off-screen, in a dialog or in Eco / reduced motion.
     ------------------------------------------------------------------ */
  function createStarfield() {
    var canvas = document.getElementById('hero-particles');
    if (!canvas) return { sync: function () {}, resize: function () {}, refresh: function () {}, trigger: function () {} };
    var ctx = canvas.getContext('2d');
    if (!ctx) return { sync: function () {}, resize: function () {}, refresh: function () {}, trigger: function () {} };

    var TAU = Math.PI * 2;
    var FRAME_MS = 1000 / 30;
    var SPRITE = 32;
    var COLORS = ['232, 223, 201', '185, 163, 227', '214, 202, 240'];
    var width = 0;
    var height = 0;
    var sprites = [];
    var stars = [];
    var running = false;
    var rafId = 0;
    var timerId = 0;
    var lastTs = 0;
    var elapsed = 0;
    var meteor = null;
    var meteorQueue = 0;
    var nextMeteorAt = 6;
    var nextQueueAt = 0;
    var seed = 20261228;
    var resizeRaf = 0;
    var visible = true;

    function rand() {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    }

    function buildSprites() {
      sprites = [];
      for (var c = 0; c < COLORS.length; c++) {
        var sprite = document.createElement('canvas');
        sprite.width = sprite.height = SPRITE;
        var g = sprite.getContext('2d');
        var half = SPRITE / 2;
        var grad = g.createRadialGradient(half, half, 0, half, half, half);
        grad.addColorStop(0, 'rgba(255, 250, 238, 1)');
        grad.addColorStop(0.16, 'rgba(' + COLORS[c] + ', 0.95)');
        grad.addColorStop(0.34, 'rgba(' + COLORS[c] + ', 0.28)');
        grad.addColorStop(1, 'rgba(' + COLORS[c] + ', 0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(half, half, half, 0, TAU);
        g.fill();
        sprites.push(sprite);
      }
    }

    function desiredCount() {
      if (!motionActive() || profile().stars === 0 || width === 0) return 0;
      var narrow = width < 700;
      if (currentMode === 'cinematic') return narrow ? 28 : 38;
      return narrow ? 20 : 26;
    }

    function seedStars(count) {
      seed = 20261228;
      stars = [];
      for (var i = 0; i < count; i++) {
        var depth = i % 3;
        var r = depth === 0 ? 0.8 + rand() * 0.4 : depth === 1 ? 1.1 + rand() * 0.5 : 1.5 + rand() * 0.8;
        stars.push({
          x: rand() * width,
          y: rand() * height,
          r: r,
          alpha: depth === 0 ? 0.42 + rand() * 0.26 : depth === 1 ? 0.6 + rand() * 0.28 : 0.8 + rand() * 0.2,
          phase: rand() * TAU,
          twinkle: 0.4 + rand() * 1.0,
          vx: (rand() - 0.5) * (2 + depth * 1.5),
          vy: -(0.4 + depth * 0.65 + rand() * 0.45),
          color: rand() > 0.62 ? 0 : (rand() > 0.45 ? 1 : 2),
          size: r * 8.5
        });
      }
    }

    function spawnMeteor() {
      var fromLeft = Math.random() < 0.35;
      var speed = width * 0.24 + 150;
      meteor = {
        x: fromLeft ? width * (0.1 + Math.random() * 0.22) : width * (0.46 + Math.random() * 0.38),
        y: height * (0.05 + Math.random() * 0.16),
        vx: fromLeft ? speed : -speed,
        vy: 80 + Math.random() * 55,
        age: 0,
        life: 0.85 + Math.random() * 0.3
      };
    }

    function draw() {
      if (!width || !height) return;
      ctx.clearRect(0, 0, width, height);
      var wrapW = width + 20;
      var wrapH = height + 20;
      var links = profile().links || 0;
      var pointerOn = motionActive() && heroPointer.active && !dialogOpen;
      var px = heroPointer.x;
      var py = heroPointer.y;
      var near = [];

      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var x = ((s.x % wrapW) + wrapW) % wrapW - 10;
        var y = ((s.y % wrapH) + wrapH) % wrapH - 10;
        var tw = 0.72 + 0.28 * Math.sin(elapsed * s.twinkle + s.phase);
        var alpha = s.alpha * tw;
        if (pointerOn) {
          var dx = x - px;
          var dy = y - py;
          var d2 = dx * dx + dy * dy;
          if (d2 < 22500) {
            var d = Math.sqrt(d2);
            alpha = Math.min(1, alpha + (1 - d / 150) * 0.55);
            near.push({ x: x, y: y, d: d2 });
          }
        }
        var size = s.size;
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.drawImage(sprites[s.color], x - size / 2, y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;

      if (pointerOn && links > 0 && near.length) {
        near.sort(function (a, b) { return a.d - b.d; });
        var n = Math.min(links, near.length);
        ctx.strokeStyle = 'rgba(185, 163, 227, 0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (var k = 0; k < n; k++) {
          ctx.moveTo(px, py);
          ctx.lineTo(near[k].x, near[k].y);
        }
        ctx.stroke();
        ctx.beginPath();
        ctx.fillStyle = 'rgba(232, 223, 201, 0.9)';
        ctx.arc(px, py, 2, 0, TAU);
        ctx.fill();
      }

      if (meteor) {
        var remain = 1 - meteor.age / meteor.life;
        if (remain > 0) {
          var hx = meteor.x;
          var hy = meteor.y;
          var tx = hx - meteor.vx * 0.26;
          var ty = hy - meteor.vy * 0.26;
          var fade = Math.sin(clamp(remain, 0, 1) * Math.PI);
          var grad = ctx.createLinearGradient(hx, hy, tx, ty);
          grad.addColorStop(0, 'rgba(232, 223, 201, ' + (0.9 * fade).toFixed(3) + ')');
          grad.addColorStop(1, 'rgba(185, 163, 227, 0)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(hx, hy);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.beginPath();
          ctx.fillStyle = 'rgba(242, 235, 216, ' + (0.95 * fade).toFixed(3) + ')';
          ctx.arc(hx, hy, 1.7, 0, TAU);
          ctx.fill();
        }
      }
    }

    function update(dt) {
      var wrapW = width + 20;
      var wrapH = height + 20;
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        s.x = (s.x + s.vx * dt) % wrapW;
        s.y = (s.y + s.vy * dt) % wrapH;
      }
      if (meteor) {
        meteor.x += meteor.vx * dt;
        meteor.y += meteor.vy * dt;
        meteor.age += dt;
        if (meteor.age >= meteor.life) meteor = null;
      }
      if (!meteor && meteorQueue > 0 && elapsed >= nextQueueAt) {
        meteorQueue -= 1;
        spawnMeteor();
        nextQueueAt = elapsed + 0.9;
      } else if (!meteor && elapsed >= nextMeteorAt) {
        spawnMeteor();
        nextMeteorAt = elapsed + (currentMode === 'cinematic' ? 6 + Math.random() * 5 : 10 + Math.random() * 7);
      }
    }

    function frame(ts) {
      rafId = 0;
      if (!running) return;
      if (!lastTs) lastTs = ts;
      var dt = Math.min(0.1, (ts - lastTs) / 1000);
      lastTs = ts;
      elapsed += dt;
      update(dt);
      draw();
      var wait = Math.max(0, FRAME_MS - (performance.now() - ts));
      timerId = window.setTimeout(function () {
        timerId = 0;
        if (!running) return;
        rafId = requestAnimationFrame(frame);
      }, wait);
    }

    function canRun() {
      return motionActive() && desiredCount() > 0 && visible && state.heroVisible &&
        !state.pageHidden && !dialogOpen && !menuOpen;
    }

    function start() {
      if (running || !canRun()) return;
      running = true;
      lastTs = 0;
      rafId = requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
      if (timerId) { clearTimeout(timerId); timerId = 0; }
      rafId = 0;
    }

    function sync() {
      var want = desiredCount();
      if (want === 0) {
        stop();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }
      if (stars.length !== want && width > 0) {
        seedStars(want);
        draw();
      }
      if (canRun()) start(); else stop();
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      width = rect.width;
      height = rect.height;
      layout.vw = window.innerWidth || 1;
      var cfg = profile();
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5) * cfg.starScale;
      var area = width * height;
      if (cfg.maxPixels > 0 && area * dpr * dpr > cfg.maxPixels) dpr = Math.sqrt(cfg.maxPixels / area);
      if (!(dpr > 0.4)) dpr = 0.8;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seedStars(desiredCount());
      draw();
    }

    function requestResize() {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(function () {
        resizeRaf = 0;
        resize();
        sync();
      });
    }

    function refresh() {
      resize();
      sync();
    }

    function trigger(count) {
      if (!motionActive() || profile().stars === 0) return;
      meteorQueue = Math.min(3, meteorQueue + (count || 1));
      nextQueueAt = elapsed;
      if (canRun()) start();
    }

    buildSprites();
    layout.vw = window.innerWidth || 1;
    resize();

    if ('IntersectionObserver' in window) {
      var heroObserver = new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (!visible) {
          if (pointerState.heroInside) {
            pointerState.heroInside = false;
            pointerState.nx = 0;
            pointerState.ny = 0;
            heroPointer.active = false;
            if (heroSection) heroSection.classList.remove('has-pointer');
          }
        }
        sync();
      }, { threshold: 0.01 });
      heroObserver.observe(canvas);
    }

    if ('ResizeObserver' in window) {
      var canvasObserver = new ResizeObserver(requestResize);
      canvasObserver.observe(canvas);
    } else {
      resizeListeners.push(requestResize);
    }

    return { sync: sync, resize: requestResize, refresh: refresh, trigger: trigger };
  }

  function syncStarfield() { if (starfield) starfield.sync(); }
  starfield = createStarfield();
  starfield.sync();

  /* ------------------------------------------------------------------
     Project dossiers: staggered content, swap transition, smooth close
     ------------------------------------------------------------------ */
  var dialog = document.getElementById('project-dialog');
  var projects = window.ARTHUR_PROJECTS || {};
  var projectKeys = Object.keys(projects);
  var currentProjectKey = null;
  var lastDossierTrigger = null;

  if (dialog && projectKeys.length) {
    var q = function (selector) { return dialog.querySelector(selector); };
    var refs = {
      kicker: q('#dossier-kicker'),
      title: q('#dossier-title'),
      lede: q('#dossier-lede'),
      text: q('#dossier-text'),
      facts: q('#dossier-facts'),
      tags: q('#dossier-tags'),
      externalSlot: q('#dossier-external-slot'),
      nextLabel: q('.dossier__next-label'),
      next: q('[data-dialog-next]'),
      close: q('[data-dialog-close]'),
      image: q('#dossier-image')
    };

    var externalLink = null;
    var closeTimer = 0;

    var ensureExternalLink = function () {
      if (externalLink) return externalLink;
      externalLink = document.createElement('a');
      externalLink.className = 'button button--primary dossier__external';
      externalLink.id = 'dossier-external';
      externalLink.target = '_blank';
      externalLink.rel = 'noopener noreferrer';
      var label = document.createElement('span');
      label.textContent = 'Visit project';
      var icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      icon.setAttribute('aria-hidden', 'true');
      use.setAttribute('href', '#icon-arrow-up-right');
      icon.appendChild(use);
      externalLink.appendChild(label);
      externalLink.appendChild(icon);
      if (refs.externalSlot) refs.externalSlot.appendChild(externalLink);
      return externalLink;
    };

    var renderProject = function (key) {
      var project = projects[key];
      if (!project) return;
      currentProjectKey = key;

      refs.kicker.textContent = project.kicker || '';
      refs.title.textContent = project.title || '';
      refs.lede.textContent = project.lede || '';
      refs.text.textContent = project.text || '';

      refs.facts.textContent = '';
      (project.facts || []).forEach(function (fact) {
        var item = document.createElement('li');
        var term = document.createElement('span');
        var detail = document.createElement('span');
        term.textContent = fact[0];
        detail.textContent = fact[1];
        item.appendChild(term);
        item.appendChild(detail);
        refs.facts.appendChild(item);
      });

      refs.tags.textContent = '';
      (project.tags || []).forEach(function (tag) {
        var item = document.createElement('li');
        item.textContent = tag;
        refs.tags.appendChild(item);
      });

      if (project.image && refs.image) {
        if (refs.image.getAttribute('src') !== project.image) refs.image.src = project.image;
        refs.image.alt = project.alt || '';
      }

      if (project.url && /^https?:\/\//i.test(project.url)) {
        var link = ensureExternalLink();
        link.href = project.url;
        link.setAttribute('aria-label', 'Visit ' + (project.title || 'project') + ' (opens in a new tab)');
      } else if (externalLink) {
        externalLink.remove();
        externalLink = null;
      }

      var nextKey = projectKeys[(projectKeys.indexOf(key) + 1) % projectKeys.length];
      if (refs.nextLabel) refs.nextLabel.textContent = 'Next: ' + ((projects[nextKey] && projects[nextKey].title) || nextKey);
      dialog.dataset.project = key;
      dialog.scrollTop = 0;
    };

    var finishClose = function () {
      if (closeTimer) { window.clearTimeout(closeTimer); closeTimer = 0; }
      dialog.classList.remove('is-closing');
      if (dialog.open) {
        if (typeof dialog.close === 'function') dialog.close();
        else {
          dialog.removeAttribute('open');
          dialog.dispatchEvent(new Event('close'));
        }
      }
    };

    var closeDossier = function () {
      if (!dialog.open || dialog.classList.contains('is-closing')) return;
      if (prefersReducedMotion()) { finishClose(); return; }
      dialog.classList.add('is-closing');
      var done = false;
      var onEnd = function (event) {
        if (event && event.target !== dialog) return;
        if (done) return;
        done = true;
        dialog.removeEventListener('animationend', onEnd);
        finishClose();
      };
      dialog.addEventListener('animationend', onEnd);
      closeTimer = window.setTimeout(function () {
        if (done) return;
        done = true;
        dialog.removeEventListener('animationend', onEnd);
        finishClose();
      }, 250);
    };

    var openDossier = function (key, trigger) {
      if (!projects[key]) return;
      if (closeTimer) { window.clearTimeout(closeTimer); closeTimer = 0; }
      dialog.classList.remove('is-closing', 'is-swapping');
      lastDossierTrigger = trigger || document.activeElement;
      renderProject(key);
      if (typeof dialog.showModal === 'function') {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
      dialogOpen = true;
      resetPointerEffects();
      docEl.classList.add('dialog-open');
      syncStarfield();
      requestAnimationFrame(function () {
        if (refs.close) refs.close.focus();
        requestScrollFrame();
      });
    };

    var swapProject = function (nextKey) {
      renderProject(nextKey);
      dialog.classList.remove('is-swapping');
      void dialog.offsetWidth;
      dialog.classList.add('is-swapping');
    };

    findAll('[data-dossier]').forEach(function (button) {
      button.addEventListener('click', function () {
        openDossier(button.getAttribute('data-dossier'), button);
      });
    });

    if (refs.close) refs.close.addEventListener('click', closeDossier);
    if (refs.next) {
      refs.next.addEventListener('click', function () {
        var index = projectKeys.indexOf(currentProjectKey);
        var nextKey = projectKeys[(index + 1) % projectKeys.length];
        swapProject(nextKey);
        refs.next.focus();
      });
    }

    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) closeDossier();
    });
    dialog.addEventListener('close', function () {
      dialogOpen = false;
      dialog.classList.remove('is-closing', 'is-swapping');
      docEl.classList.remove('dialog-open');
      if (lastDossierTrigger && document.contains(lastDossierTrigger)) {
        lastDossierTrigger.focus({ preventScroll: true });
      }
      syncStarfield();
      requestScrollFrame();
    });
    dialog.addEventListener('cancel', function (event) {
      event.preventDefault();
      closeDossier();
    });
  }

  /* ------------------------------------------------------------------
     Logbook: one smooth accordion, timeline stagger and constellation
     that lights up while an entry is open
     ------------------------------------------------------------------ */
  var logEntries = findAll('.log-entry');
  var logOpenTimer = 0;
  var logMedia = find('.logbook__media');

  function syncLogLit() {
    if (!logMedia) return;
    var anyOpen = logEntries.some(function (entry) { return entry.open && !entry._logClosing; });
    logMedia.classList.toggle('is-lit', anyOpen);
  }

  if (logEntries.length) {
    logEntries.forEach(function (entry, index) { entry.style.setProperty('--i', index); });
    var logBody = function (entry) { return entry.querySelector('.log-entry__body'); };

    var closeEntry = function (entry, instant) {
      if (!entry.open || entry._logClosing) return;
      var body = logBody(entry);
      if (instant || prefersReducedMotion() || !body || typeof body.animate !== 'function') {
        if (entry._logAnim) { entry._logAnim.cancel(); entry._logAnim = null; }
        entry.open = false;
        entry.classList.remove('is-open');
        syncLogLit();
        return;
      }
      if (entry._logAnim) { entry._logAnim.cancel(); entry._logAnim = null; }
      entry._logClosing = true;
      var height = body.offsetHeight;
      var anim = body.animate([
        { height: height + 'px', opacity: 1, transform: 'translate3d(0, 0, 0)' },
        { height: '0px', opacity: 0, transform: 'translate3d(0, -6px, 0)' }
      ], { duration: 280, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' });
      entry._logAnim = anim;
      anim.onfinish = function () {
        if (entry._logAnim === anim) entry._logAnim = null;
        entry._logClosing = false;
        entry.open = false;
        entry.classList.remove('is-open');
        syncLogLit();
      };
      anim.oncancel = function () {
        if (entry._logAnim === anim) entry._logAnim = null;
        entry._logClosing = false;
        syncLogLit();
      };
    };

    var openEntry = function (entry) {
      var body = logBody(entry);
      if (entry._logAnim) { entry._logAnim.cancel(); entry._logAnim = null; }
      entry._logClosing = false;
      entry.open = true;
      entry.classList.add('is-open');
      syncLogLit();
      if (prefersReducedMotion() || !body || typeof body.animate !== 'function') return;
      var height = body.scrollHeight;
      var anim = body.animate([
        { height: '0px', opacity: 0, transform: 'translate3d(0, -8px, 0)' },
        { height: height + 'px', opacity: 1, transform: 'translate3d(0, 0, 0)' }
      ], { duration: 380, easing: 'cubic-bezier(0.22, 0.8, 0.28, 1)' });
      entry._logAnim = anim;
      anim.onfinish = function () { if (entry._logAnim === anim) entry._logAnim = null; };
      anim.oncancel = function () { if (entry._logAnim === anim) entry._logAnim = null; };
    };

    logEntries.forEach(function (entry) {
      var summary = entry.querySelector('summary');
      if (!summary) return;
      summary.addEventListener('click', function (event) {
        event.preventDefault();
        if (logOpenTimer) { window.clearTimeout(logOpenTimer); logOpenTimer = 0; }

        if (entry.open && !entry._logClosing) {
          closeEntry(entry);
          return;
        }
        var others = logEntries.filter(function (other) { return other !== entry && other.open; });
        others.forEach(function (other) { closeEntry(other); });
        if (others.length && !prefersReducedMotion()) {
          logOpenTimer = window.setTimeout(function () {
            logOpenTimer = 0;
            openEntry(entry);
          }, 80);
        } else {
          openEntry(entry);
        }
      });
    });
  }

  /* ------------------------------------------------------------------
     Footer armillary: tap to align, pointer rotation handled above
     ------------------------------------------------------------------ */
  var armillaryButton = find('[data-armillary-button]');
  var footerStatus = document.getElementById('footer-status');

  if (armillaryButton) {
    armillaryButton.addEventListener('click', function () {
      var figure = armillaryButton.closest('[data-armillary]');
      if (!figure) return;
      figure.classList.remove('is-aligned');
      void figure.offsetWidth;
      figure.classList.add('is-aligned');
      if (figure._alignTimer) window.clearTimeout(figure._alignTimer);
      figure._alignTimer = window.setTimeout(function () {
        figure.classList.remove('is-aligned');
        figure._alignTimer = 0;
      }, 2400);
      if (footerStatus) footerStatus.textContent = 'Armillary aligned.';
    });
  }

  /* ------------------------------------------------------------------
     Touch / tap activation for project effects (hover devices use :hover)
     ------------------------------------------------------------------ */
  var projectCards = findAll('.project-card');

  function clearCardFx(card) {
    if (card._fxTimer) { window.clearTimeout(card._fxTimer); card._fxTimer = 0; }
    card.classList.remove('is-active');
  }

  projectCards.forEach(function (card) {
    card.addEventListener('click', function (event) {
      if (mediaHover.matches) return;
      if (event.target.closest('[data-dossier]')) return;
      var wasActive = card.classList.contains('is-active');
      projectCards.forEach(function (other) { if (other !== card) clearCardFx(other); });
      if (wasActive) {
        clearCardFx(card);
        return;
      }
      card.classList.add('is-active');
      card._fxTimer = window.setTimeout(function () {
        card.classList.remove('is-active');
        card._fxTimer = 0;
      }, 4500);
    });
  });

  /* Mouse-only hover state for project effects: CSS :hover alone sticks
     after a touch tap, so hover is mirrored to a class on fine pointers. */
  document.addEventListener('pointerover', function (event) {
    if (event.pointerType === 'touch') return;
    var card = event.target && event.target.closest ? event.target.closest('.project-card') : null;
    if (card) card.classList.add('is-hover');
  }, { passive: true });
  document.addEventListener('pointerout', function (event) {
    if (event.pointerType === 'touch') return;
    var card = event.target && event.target.closest ? event.target.closest('.project-card') : null;
    if (card && !(event.relatedTarget && card.contains(event.relatedTarget))) card.classList.remove('is-hover');
  }, { passive: true });
  window.addEventListener('blur', function () {
    projectCards.forEach(function (card) { card.classList.remove('is-hover'); });
  });

  /* ------------------------------------------------------------------
     Subtle Easter eggs:
     1. The moon button (or typing "moon") pulses the moonlight and a meteor.
     2. Typing "arthur" sends shooting stars across the hero.
     3. Tapping the brand star five times reveals a hidden constellation.
     ------------------------------------------------------------------ */
  var heroStatus = document.getElementById('hero-status');
  var moonButton = find('[data-moon-pulse]');
  var pulseTimer = 0;
  var constellationTimer = 0;

  function announce(message) {
    if (heroStatus) heroStatus.textContent = message;
  }

  function triggerHeroMeteor(count) {
    if (starfield) starfield.trigger(count);
  }

  function pulseMoon() {
    if (!heroSection) return;
    heroSection.classList.remove('is-moon-pulse');
    void heroSection.offsetWidth;
    heroSection.classList.add('is-moon-pulse');
    if (pulseTimer) window.clearTimeout(pulseTimer);
    pulseTimer = window.setTimeout(function () {
      heroSection.classList.remove('is-moon-pulse');
      pulseTimer = 0;
    }, 1900);
    triggerHeroMeteor(2);
    announce('Moonlight pulse.');
  }

  if (moonButton) moonButton.addEventListener('click', pulseMoon);

  var brandMark = find('.brand__mark');
  if (brandMark) {
    var starTaps = 0;
    var starTapTimer = 0;
    brandMark.addEventListener('click', function () {
      starTaps += 1;
      if (starTapTimer) window.clearTimeout(starTapTimer);
      starTapTimer = window.setTimeout(function () { starTaps = 0; starTapTimer = 0; }, 2400);
      if (starTaps >= 5) {
        starTaps = 0;
        if (constellationTimer) window.clearTimeout(constellationTimer);
        if (heroSection) heroSection.classList.add('is-constellation');
        constellationTimer = window.setTimeout(function () {
          if (heroSection) heroSection.classList.remove('is-constellation');
          constellationTimer = 0;
        }, 9000);
        triggerHeroMeteor(4);
        announce('Constellation revealed.');
      }
    });
  }

  var typedBuffer = '';
  document.addEventListener('keydown', function (event) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    var target = event.target;
    var tag = target && target.tagName ? target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (target && target.isContentEditable)) return;
    if (typeof event.key !== 'string' || event.key.length !== 1) return;
    typedBuffer = (typedBuffer + event.key.toLowerCase()).slice(-12);
    if (typedBuffer.slice(-4) === 'moon') {
      typedBuffer = '';
      pulseMoon();
    } else if (typedBuffer.slice(-6) === 'arthur') {
      typedBuffer = '';
      triggerHeroMeteor(3);
      announce('Shooting stars cross the sky.');
    }
  });

  /* ------------------------------------------------------------------
     Motion profile changes and system reduced-motion changes
     ------------------------------------------------------------------ */
  motionListeners.push(function () {
    projectCards.forEach(function (card) { card.classList.remove('is-hover'); });
    resetPointerEffects();
    setupReveals();
    requestScrollFrame();
    if (starfield) starfield.refresh();
  });

  onMediaChange(mediaReduce, function () {
    cancelScrollAnim();
    resetPointerEffects();
    setupReveals();
    requestScrollFrame();
    if (starfield) starfield.refresh();
  });
  onMediaChange(mediaFine, function () { resetPointerEffects(); });
  onMediaChange(mediaCursor, function () { resetPointerEffects(); });
  onMediaChange(mediaDesktop, function () { resetPointerEffects(); });

  /* First paint */
  syncMotionUI();
  docEl.setAttribute('data-motion', currentMode);
  measureLayout();
  syncLogLit();
  requestScrollFrame();
  requestLayout();
})();
