/* ==========================================================================
   ARTHUR.EXE — interactions & cinematic motion
   Vanilla JavaScript, no dependencies. Every feature checks for its elements
   first, so editing the HTML cannot break the rest of the page.

   Performance notes:
   - rAF loops run only while they have work (scroll frames, pointer lerp,
     starfield while the hero is visible).
   - Canvas, CSS scenes and the footer pause off-screen and in hidden tabs.
   - Pointer effects, tilt, magnetic controls and the custom cursor require a
     fine pointer on desktop and are disabled by prefers-reduced-motion.
   ========================================================================== */
(function () {
  'use strict';

  var docEl = document.documentElement;
  var reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var pointerFxQuery = window.matchMedia('(min-width: 861px) and (hover: hover) and (pointer: fine)');
  var cursorQuery = window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)');
  var desktopParallaxQuery = window.matchMedia('(min-width: 861px)');

  function prefersReducedMotion() { return reduceMotionQuery.matches; }
  function onMediaChange(query, handler) {
    if (typeof query.addEventListener === 'function') query.addEventListener('change', handler);
    else if (typeof query.addListener === 'function') query.addListener(handler);
  }
  function clamp(value, min, max) { return value < min ? min : (value > max ? max : value); }
  function find(selector, root) { return (root || document).querySelector(selector); }
  function findAll(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }

  /* Shared element references */
  var header = document.getElementById('site-header');
  var progressBar = header ? find('.header-progress', header) : null;
  var navLinks = findAll('[data-nav-link]');
  var navSections = findAll('[data-nav-section]');
  var heroSection = document.getElementById('home');
  var heroTitle = document.getElementById('hero-title');
  var footer = document.getElementById('footer');
  var logbookFrame = find('.logbook__frame');
  var progressOrb = find('[data-progress-orb]');
  var orbFill = progressOrb ? find('.progress-orb__fill', progressOrb) : null;
  var ORB_CIRC = orbFill ? 2 * Math.PI * orbFill.r.baseVal.value : 0;
  var dialogOpen = false;
  var menuOpen = false;
  var pageHidden = document.hidden;
  var visibilityCallbacks = [];

  if (orbFill) {
    orbFill.style.strokeDasharray = ORB_CIRC.toFixed(2);
    orbFill.style.strokeDashoffset = ORB_CIRC.toFixed(2);
  }

  /* ------------------------------------------------------------------
     Page-load entrance
     ------------------------------------------------------------------ */
  var hasLoaded = false;
  function markLoaded() {
    if (hasLoaded) return;
    hasLoaded = true;
    requestAnimationFrame(function () { docEl.classList.add('is-loaded'); });
  }
  requestAnimationFrame(function () { requestAnimationFrame(markLoaded); });
  window.addEventListener('load', markLoaded, { once: true });

  /* ------------------------------------------------------------------
     Tab visibility: pause CSS ambience and canvas work in hidden tabs
     ------------------------------------------------------------------ */
  document.addEventListener('visibilitychange', function () {
    pageHidden = document.hidden;
    docEl.classList.toggle('is-tab-hidden', pageHidden);
    visibilityCallbacks.forEach(function (cb) { cb(pageHidden); });
  });
  if (pageHidden) docEl.classList.add('is-tab-hidden');

  /* ------------------------------------------------------------------
     Header: scrolled state, reading progress, active navigation
     ------------------------------------------------------------------ */
  function setActiveNav(id) {
    navLinks.forEach(function (link) {
      var active = link.getAttribute('data-nav-link') === id;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }

  var sceneEls = findAll('[data-scene]');
  var scrollTicking = false;
  var lastOrbOffset = -1;
  var orbVisible = false;

  function updateHeroFrame(vh) {
    if (!heroSection) return;
    if (prefersReducedMotion()) {
      heroSection.style.removeProperty('--hero-shift');
      return;
    }
    var rect = heroSection.getBoundingClientRect();
    if (rect.bottom > -120 && rect.top < vh) {
      var p = clamp(-rect.top / Math.max(1, rect.height), 0, 1);
      heroSection.style.setProperty('--hero-shift', (p * 44).toFixed(2));
    }
  }

  function updateScenes(vh) {
    for (var i = 0; i < sceneEls.length; i++) {
      var el = sceneEls[i];
      var rect = el.getBoundingClientRect();
      if (rect.bottom < -80 || rect.top > vh + 80) continue;
      var span = vh / 2 + rect.height / 2;
      var p = clamp((rect.top + rect.height / 2 - vh / 2) / Math.max(1, span), -1, 1);
      var a = 1 - Math.abs(p);
      el.style.setProperty('--scene-p', p.toFixed(3));
      el.style.setProperty('--scene-a', a.toFixed(3));
    }
  }

  function updateLogParallax(vh) {
    if (!logbookFrame) return;
    if (prefersReducedMotion() || !desktopParallaxQuery.matches) {
      logbookFrame.style.removeProperty('--log-shift');
      docEl.classList.remove('has-parallax');
      return;
    }
    var rect = logbookFrame.getBoundingClientRect();
    if (rect.bottom > -120 && rect.top < vh + 120) {
      docEl.classList.add('has-parallax');
      var center = (rect.top + rect.height / 2 - vh / 2) / vh;
      var shift = clamp(center, -1, 1) * 15;
      logbookFrame.style.setProperty('--log-shift', shift.toFixed(1));
    } else {
      docEl.classList.remove('has-parallax');
    }
  }

  function updateScrollFrame() {
    scrollTicking = false;
    var y = window.scrollY || window.pageYOffset || 0;
    var vh = window.innerHeight || 1;
    var max = Math.max(1, docEl.scrollHeight - vh);
    var progress = clamp(y / max, 0, 1);

    if (header) header.classList.toggle('is-scrolled', y > 24);
    if (progressBar) progressBar.style.transform = 'scaleX(' + progress.toFixed(4) + ')';

    if (progressOrb) {
      var offset = ORB_CIRC * (1 - progress);
      if (Math.abs(offset - lastOrbOffset) > 0.2) {
        lastOrbOffset = offset;
        if (orbFill) orbFill.style.strokeDashoffset = offset.toFixed(2);
      }
      var footerTop = footer ? footer.getBoundingClientRect().top : Infinity;
      var showOrb = y > vh * 0.85 && footerTop > vh * 0.72 && !dialogOpen && !menuOpen;
      if (showOrb !== orbVisible) {
        orbVisible = showOrb;
        progressOrb.classList.toggle('is-visible', showOrb);
      }
    }

    updateHeroFrame(vh);
    updateScenes(vh);
    updateLogParallax(vh);
  }

  function requestScrollFrame() {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(updateScrollFrame);
  }

  window.addEventListener('scroll', requestScrollFrame, { passive: true });
  window.addEventListener('resize', requestScrollFrame, { passive: true });

  if ('IntersectionObserver' in window && navSections.length) {
    var navObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) setActiveNav(entry.target.id);
      });
    }, { rootMargin: '-40% 0px -55% 0px', threshold: 0 });
    navSections.forEach(function (section) { navObserver.observe(section); });
  }

  /* ------------------------------------------------------------------
     Pause CSS ambience when a scene leaves the viewport
     ------------------------------------------------------------------ */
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
     Smooth section-to-section scrolling (rAF, cancellable, instant when
     reduced motion is requested). Native hash links still work without JS.
     ------------------------------------------------------------------ */
  var scrollAnim = null;

  function cancelScrollAnim() {
    if (!scrollAnim) return;
    cancelAnimationFrame(scrollAnim.raf);
    scrollAnim = null;
    docEl.classList.remove('is-scrolling');
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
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
  window.addEventListener('keydown', function (event) {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].indexOf(event.key) !== -1) {
      cancelScrollAnim();
    }
  });

  function scrollOffsetTop() {
    var pad = parseFloat(getComputedStyle(docEl).scrollPaddingTop);
    return isNaN(pad) ? 84 : pad;
  }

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

  if (navToggle && primaryNav && header) {
    var navLabel = find('.nav-toggle__label', navToggle);
    var desktopQuery = window.matchMedia('(min-width: 861px)');

    var setMenu = function (open) {
      menuOpen = open;
      primaryNav.classList.toggle('is-open', open);
      header.classList.toggle('menu-open', open);
      docEl.classList.toggle('menu-open', open);
      navToggle.setAttribute('aria-expanded', String(open));
      navToggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
      if (navLabel) navLabel.textContent = open ? 'Close' : 'Menu';
      requestScrollFrame();
    };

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
    onMediaChange(desktopQuery, function (event) {
      if (event.matches) setMenu(false);
    });
  }

  /* ------------------------------------------------------------------
     Scroll reveals
     ------------------------------------------------------------------ */
  var revealEls = findAll('[data-reveal]');
  function showAllReveals() {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }
  docEl.classList.add('js-ready');

  if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
    showAllReveals();
  } else {
    var revealObserver = new IntersectionObserver(function (entries, observer) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.12 });

    revealEls.forEach(function (el) {
      if (el.classList.contains('section-rule') || el.classList.contains('logbook__media')) {
        revealObserver.observe(el);
      } else {
        revealObserver.observe(el);
      }
    });

    onMediaChange(reduceMotionQuery, function (event) {
      if (event.matches) {
        showAllReveals();
        revealObserver.disconnect();
      }
    });
  }

  /* ------------------------------------------------------------------
     Pointer spotlight + hero depth parallax (desktop, fine pointer only).
     The rAF loop runs only while the pointer moves or values settle.
     ------------------------------------------------------------------ */
  var pointerTarget = { x: 0, y: 0, px: 0, py: 0 };
  var pointerCurrent = { x: 0, y: 0, px: 0, py: 0 };
  var pointerActive = false;
  var pointerRaf = 0;

  function pointerFxAllowed() { return pointerFxQuery.matches && !prefersReducedMotion(); }

  function pointerTick() {
    pointerRaf = 0;
    var c = pointerCurrent, t = pointerTarget;
    c.x += (t.x - c.x) * 0.14;
    c.y += (t.y - c.y) * 0.14;
    c.px += (t.px - c.px) * 0.08;
    c.py += (t.py - c.py) * 0.08;

    if (heroSection) {
      heroSection.style.setProperty('--lx', c.x.toFixed(1) + 'px');
      heroSection.style.setProperty('--ly', c.y.toFixed(1) + 'px');
      heroSection.style.setProperty('--px', c.px.toFixed(3));
      heroSection.style.setProperty('--py', c.py.toFixed(3));
    }

    var dx = Math.abs(t.x - c.x) + Math.abs(t.y - c.y);
    var dp = Math.abs(t.px - c.px) + Math.abs(t.py - c.py);
    if ((pointerActive && dx > 0.6) || dp > 0.004) {
      pointerRaf = requestAnimationFrame(pointerTick);
    }
  }

  function stopPointerLight(clearVars) {
    pointerActive = false;
    if (!heroSection) return;
    heroSection.classList.remove('has-pointer');
    if (clearVars) {
      heroSection.style.removeProperty('--lx');
      heroSection.style.removeProperty('--ly');
      heroSection.style.removeProperty('--px');
      heroSection.style.removeProperty('--py');
    }
  }

  function resetPointerFx() {
    stopPointerLight(true);
    if (pointerRaf) { cancelAnimationFrame(pointerRaf); pointerRaf = 0; }
    pointerTarget.x = pointerTarget.y = pointerTarget.px = pointerTarget.py = 0;
    pointerCurrent.x = pointerCurrent.y = pointerCurrent.px = pointerCurrent.py = 0;
  }

  if (heroSection) {
    heroSection.addEventListener('pointermove', function (event) {
      if (event.pointerType === 'touch' || !pointerFxAllowed()) return;
      var rect = heroSection.getBoundingClientRect();
      var x = event.clientX - rect.left;
      var y = event.clientY - rect.top;
      pointerTarget.x = x;
      pointerTarget.y = y;
      pointerTarget.px = clamp((x / Math.max(1, rect.width)) * 2 - 1, -1, 1);
      pointerTarget.py = clamp((y / Math.max(1, rect.height)) * 2 - 1, -1, 1);
      if (!pointerActive) {
        pointerActive = true;
        heroSection.classList.add('has-pointer');
      }
      if (!pointerRaf) pointerRaf = requestAnimationFrame(pointerTick);
    }, { passive: true });

    heroSection.addEventListener('pointerleave', function () {
      stopPointerLight(false);
      pointerTarget.px = 0;
      pointerTarget.py = 0;
      if (!pointerRaf && pointerFxAllowed()) pointerRaf = requestAnimationFrame(pointerTick);
    });
  }

  /* ------------------------------------------------------------------
     Hero starfield: depth layers, small canvas, low particle count,
     pauses off-screen and in hidden tabs. Reduced motion draws one frame.
     ------------------------------------------------------------------ */
  var triggerHeroMeteor = function () {};

  function initStarfield(canvas) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var TAU = Math.PI * 2;
    var width = 0;
    var height = 0;
    var dpr = 1;
    var stars = [];
    var rafId = 0;
    var running = false;
    var heroVisible = true;
    var lastTime = 0;
    var elapsed = 0;
    var reduce = prefersReducedMotion();
    var meteor = null;
    var meteorQueue = 0;
    var nextMeteorAt = 5 + Math.random() * 6;
    var nextBonusAt = 0;
    var lastDraw = 0;
    var seed = 20261228;

    function rand() {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    }

    function spawnMeteor() {
      meteor = {
        x: width * (0.35 + Math.random() * 0.45),
        y: height * (0.04 + Math.random() * 0.22),
        vx: width * 0.26 + 170,
        vy: 120 + Math.random() * 70,
        age: 0,
        life: 0.95 + Math.random() * 0.35
      };
    }

    function seedStars() {
      var count = clamp(Math.round((width * height) / 26000), 26, 66);
      if (width < 700) count = Math.round(count * 0.58);
      stars = [];
      for (var i = 0; i < count; i++) {
        var roll = rand();
        var depth = roll < 0.5 ? 0 : (roll < 0.86 ? 1 : 2);
        var dust = depth === 2 && rand() < 0.45;
        var r = depth === 0 ? 0.4 + rand() * 0.5 : depth === 1 ? 0.7 + rand() * 0.7 : 1.1 + rand() * 0.9;
        if (dust) r = 1.4 + rand() * 1.8;
        stars.push({
          nx: rand(),
          ny: rand(),
          px: 0,
          py: 0,
          depth: depth,
          dust: dust,
          r: r,
          alpha: dust ? 0.1 + rand() * 0.12 : depth === 0 ? 0.28 + rand() * 0.32 : depth === 1 ? 0.42 + rand() * 0.34 : 0.62 + rand() * 0.3,
          phase: rand() * TAU,
          twinkle: 0.3 + rand() * (depth === 0 ? 0.5 : 0.9),
          vx: (rand() - 0.5) * (2 + depth * 1.8),
          vy: dust ? -(3 + rand() * 4) : -(0.45 + depth * 0.75 + rand() * 0.5),
          parallax: depth === 0 ? 0.35 : depth === 1 ? 0.75 : dust ? 0.5 : 1.25,
          warm: rand() > 0.66
        });
      }
    }

    function draw(time, forceStatic) {
      ctx.clearRect(0, 0, width, height);
      var t = forceStatic ? 0 : time;
      var maxW = width + 24;
      var maxH = height + 24;
      var offX = forceStatic ? 0 : pointerCurrent.px * 16;
      var offY = forceStatic ? 0 : pointerCurrent.py * 10;

      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var x = (((s.nx * width + s.px + offX * s.parallax) % maxW) + maxW) % maxW - 12;
        var y = (((s.ny * height + s.py + offY * s.parallax) % maxH) + maxH) % maxH - 12;
        var tw = forceStatic ? 0.85 : 0.62 + 0.38 * Math.sin(t * s.twinkle + s.phase);
        var alpha = clamp(s.alpha * tw, 0, 1);
        var rgb = s.warm ? '232, 223, 201' : '185, 163, 227';

        if (!s.dust) {
          ctx.beginPath();
          ctx.fillStyle = 'rgba(' + rgb + ', ' + (alpha * 0.13).toFixed(3) + ')';
          ctx.arc(x, y, s.r * 3.1, 0, TAU);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.fillStyle = 'rgba(' + rgb + ', ' + alpha.toFixed(3) + ')';
        ctx.arc(x, y, s.r, 0, TAU);
        ctx.fill();
      }

      if (!forceStatic && meteor) {
        var remaining = 1 - meteor.age / meteor.life;
        if (remaining <= 0) {
          meteor = null;
        } else {
          var hx = meteor.x;
          var hy = meteor.y;
          var tx = hx - meteor.vx * 0.22;
          var ty = hy - meteor.vy * 0.22;
          var fade = Math.sin(clamp(remaining, 0, 1) * Math.PI);
          var grad = ctx.createLinearGradient(hx, hy, tx, ty);
          grad.addColorStop(0, 'rgba(232, 223, 201, ' + (0.85 * fade).toFixed(3) + ')');
          grad.addColorStop(1, 'rgba(185, 163, 227, 0)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(hx, hy);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.beginPath();
          ctx.fillStyle = 'rgba(232, 223, 201, ' + (0.9 * fade).toFixed(3) + ')';
          ctx.arc(hx, hy, 1.6, 0, TAU);
          ctx.fill();
        }
      }
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      // Render slightly below CSS resolution: the softness suits the small stars
      // and keeps the fill cost low on modest integrated or mobile GPUs.
      dpr = Math.min(window.devicePixelRatio || 1, 1.5) * 0.8;
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seedStars();
      draw(elapsed, true);
      if (running) draw(elapsed, false);
    }

    function tick(now) {
      if (!running) return;
      if (!lastTime) lastTime = now;
      var dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      var maxW = width + 24;
      var maxH = height + 24;
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        s.px = (s.px + s.vx * dt) % maxW;
        s.py = (s.py + s.vy * dt) % maxH;
      }

      if (!meteor && elapsed > nextBonusAt && meteorQueue > 0) {
        meteorQueue -= 1;
        spawnMeteor();
        nextBonusAt = elapsed + 0.7;
      } else if (!meteor && elapsed > nextMeteorAt) {
        spawnMeteor();
        nextMeteorAt = elapsed + 9 + Math.random() * 11;
      }
      if (meteor) {
        meteor.x += meteor.vx * dt;
        meteor.y += meteor.vy * dt;
        meteor.age += dt;
      }

      // Cap starfield painting at ~30 fps; the rAF loop still keeps time smoothly.
      if (!lastDraw || now - lastDraw >= 30) {
        lastDraw = now;
        draw(elapsed, false);
      }
      rafId = requestAnimationFrame(tick);
    }

    function start() {
      if (reduce) {
        stop();
        draw(0, true);
        return;
      }
      if (running || !heroVisible || document.hidden) return;
      running = true;
      lastTime = 0;
      lastDraw = 0;
      rafId = requestAnimationFrame(tick);
    }

    function stop() {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
    }

    var resizeRaf = 0;
    function requestResize() {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(resize);
    }

    if ('ResizeObserver' in window) {
      new ResizeObserver(requestResize).observe(canvas);
    } else {
      window.addEventListener('resize', requestResize, { passive: true });
    }

    if ('IntersectionObserver' in window) {
      var heroObserver = new IntersectionObserver(function (entries) {
        heroVisible = entries[0].isIntersecting;
        if (heroVisible) start();
        else stop();
      }, { threshold: 0.01 });
      heroObserver.observe(canvas);
    }

    visibilityCallbacks.push(function (isHidden) {
      if (isHidden) stop();
      else start();
    });

    onMediaChange(reduceMotionQuery, function (event) {
      reduce = event.matches;
      if (reduce) {
        stop();
        draw(0, true);
      } else {
        start();
      }
    });

    triggerHeroMeteor = function (count) {
      if (reduce) return;
      meteorQueue = Math.min(4, meteorQueue + (count || 1));
      nextBonusAt = elapsed;
      if (!running) start();
    };

    resize();
    start();
  }

  initStarfield(document.getElementById('hero-particles'));

  /* ------------------------------------------------------------------
     Magnetic controls (subtle pull toward the pointer)
     ------------------------------------------------------------------ */
  var magnetics = findAll('[data-magnetic]');

  function clearMagnetic(el) {
    el.classList.remove('is-magnet');
    el.style.setProperty('--mag-x', '0px');
    el.style.setProperty('--mag-y', '0px');
  }

  magnetics.forEach(function (el) {
    el.addEventListener('pointermove', function (event) {
      if (event.pointerType === 'touch' || !pointerFxAllowed()) return;
      var rect = el.getBoundingClientRect();
      var dx = event.clientX - (rect.left + rect.width / 2);
      var dy = event.clientY - (rect.top + rect.height / 2);
      el.classList.add('is-magnet');
      el.style.setProperty('--mag-x', clamp(dx * 0.28, -8, 8).toFixed(1) + 'px');
      el.style.setProperty('--mag-y', clamp(dy * 0.32, -6, 6).toFixed(1) + 'px');
    });
    el.addEventListener('pointerleave', function () { clearMagnetic(el); });
    el.addEventListener('pointercancel', function () { clearMagnetic(el); });
  });

  function resetMagnetics() { magnetics.forEach(clearMagnetic); }

  /* ------------------------------------------------------------------
     Tilt cards and tiles + pointer-relative lighting
     ------------------------------------------------------------------ */
  var tiltEls = findAll('[data-tilt]');

  function resetTilt(el) {
    el.classList.remove('is-tilting');
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--gx', '50%');
    el.style.setProperty('--gy', '40%');
  }

  tiltEls.forEach(function (el) {
    el.addEventListener('pointermove', function (event) {
      if (event.pointerType === 'touch' || !pointerFxAllowed()) return;
      var rect = el.getBoundingClientRect();
      var nx = clamp((event.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      var ny = clamp((event.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
      var maxTilt = el.classList.contains('archive-tile') ? 3.2 : 4.6;
      el.classList.add('is-tilting');
      el.style.setProperty('--ry', ((nx - 0.5) * 2 * maxTilt).toFixed(2) + 'deg');
      el.style.setProperty('--rx', ((0.5 - ny) * 2 * maxTilt).toFixed(2) + 'deg');
      el.style.setProperty('--gx', (nx * 100).toFixed(1) + '%');
      el.style.setProperty('--gy', (ny * 100).toFixed(1) + '%');
    });
    el.addEventListener('pointerleave', function () { resetTilt(el); });
    el.addEventListener('pointercancel', function () { resetTilt(el); });
  });

  function resetAllTilt() { tiltEls.forEach(resetTilt); }

  /* ------------------------------------------------------------------
     Custom cursor (desktop, fine pointer, motion allowed). Native cursor
     stays when any of those conditions is not met, and inside the dialog.
     ------------------------------------------------------------------ */
  function initCursor() {
    var cursorEl = find('.cursor');
    if (!cursorEl) return { refresh: function () {} };
    var ring = find('.cursor__ring', cursorEl);
    var dot = find('.cursor__dot', cursorEl);
    var enabled = false;
    var seenPointer = false;
    var tx = -100, ty = -100, rx = -100, ry = -100, dx = -100, dy = -100;
    var raf = 0;

    function allowed() { return cursorQuery.matches && !prefersReducedMotion(); }

    function frame() {
      raf = 0;
      rx += (tx - rx) * 0.2;
      ry += (ty - ry) * 0.2;
      dx += (tx - dx) * 0.6;
      dy += (ty - dy) * 0.6;
      if (ring) ring.style.transform = 'translate3d(' + rx.toFixed(1) + 'px,' + ry.toFixed(1) + 'px,0)';
      if (dot) dot.style.transform = 'translate3d(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px,0)';
      if (Math.abs(tx - rx) + Math.abs(ty - ry) > 0.15) raf = requestAnimationFrame(frame);
    }

    function kick() {
      if (!raf && enabled) raf = requestAnimationFrame(frame);
    }

    window.addEventListener('pointermove', function (event) {
      if (!enabled || event.pointerType === 'touch') return;
      tx = event.clientX;
      ty = event.clientY;
      if (!seenPointer) {
        seenPointer = true;
        rx = tx; ry = ty; dx = tx; dy = ty;
      }
      cursorEl.classList.add('is-active');
      kick();
    }, { passive: true });

    document.addEventListener('pointerover', function (event) {
      if (!enabled) return;
      var interactive = event.target && event.target.closest
        ? event.target.closest('a, button, summary, [data-tilt], label')
        : null;
      cursorEl.classList.toggle('is-link', !!interactive);
    });
    window.addEventListener('pointerdown', function (event) {
      if (enabled && event.pointerType !== 'touch') cursorEl.classList.add('is-down');
    }, { passive: true });
    window.addEventListener('pointerup', function () {
      cursorEl.classList.remove('is-down');
    }, { passive: true });
    document.addEventListener('pointerleave', function () {
      cursorEl.classList.remove('is-active', 'is-down');
    });
    document.addEventListener('pointerenter', function () {
      if (enabled && seenPointer) cursorEl.classList.add('is-active');
    });

    function apply() {
      enabled = allowed() && !dialogOpen;
      docEl.classList.toggle('has-cursor', enabled);
      if (!enabled) {
        cursorEl.classList.remove('is-link', 'is-down', 'is-active');
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      } else if (seenPointer) {
        cursorEl.classList.add('is-active');
        kick();
      }
    }

    onMediaChange(cursorQuery, apply);
    onMediaChange(reduceMotionQuery, apply);
    apply();
    return { refresh: apply };
  }

  var cursorFx = initCursor();

  /* ------------------------------------------------------------------
     Library shelf notes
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
     Project dossier dialog: staggered content, swap transition and a
     JS-managed smooth close (native dialog semantics kept intact)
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

      if (project.image) {
        refs.image.src = project.image;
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
      docEl.classList.add('dialog-open');
      docEl.classList.remove('has-cursor');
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
      if (cursorFx) cursorFx.refresh();
      if (lastDossierTrigger && document.contains(lastDossierTrigger)) {
        lastDossierTrigger.focus({ preventScroll: true });
      }
      requestScrollFrame();
    });
    dialog.addEventListener('cancel', function (event) {
      event.preventDefault();
      closeDossier();
    });
  }

  /* ------------------------------------------------------------------
     Logbook: one smooth accordion with animated open and close
     (native <details> still works when JavaScript is unavailable)
     ------------------------------------------------------------------ */
  var logEntries = findAll('.log-entry');
  var logOpenTimer = 0;

  if (logEntries.length) {
    var logBody = function (entry) { return entry.querySelector('.log-entry__body'); };

    var closeEntry = function (entry, instant) {
      if (!entry.open || entry._logClosing) return;
      var body = logBody(entry);
      if (instant || prefersReducedMotion() || !body || typeof body.animate !== 'function') {
        if (entry._logAnim) { entry._logAnim.cancel(); entry._logAnim = null; }
        entry.open = false;
        entry.classList.remove('is-open');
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
      };
      anim.oncancel = function () {
        if (entry._logAnim === anim) entry._logAnim = null;
        entry._logClosing = false;
      };
    };

    var openEntry = function (entry) {
      var body = logBody(entry);
      if (entry._logAnim) { entry._logAnim.cancel(); entry._logAnim = null; }
      entry._logClosing = false;
      entry.open = true;
      entry.classList.add('is-open');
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
     Reduced-motion changes at runtime: stop loops, clear inline vars
     ------------------------------------------------------------------ */
  onMediaChange(reduceMotionQuery, function () {
    if (prefersReducedMotion()) {
      cancelScrollAnim();
      resetPointerFx();
      resetMagnetics();
      resetAllTilt();
      if (logbookFrame) logbookFrame.style.removeProperty('--log-shift');
      docEl.classList.remove('has-parallax');
      if (cursorFx) cursorFx.refresh();
      if (window.clearTimeout) { window.clearTimeout(pulseTimer); pulseTimer = 0; }
      if (heroSection) {
        heroSection.classList.remove('has-pointer', 'is-moon-pulse', 'is-constellation');
      }
    }
    requestScrollFrame();
  });

  /* First paint */
  requestScrollFrame();
})();
