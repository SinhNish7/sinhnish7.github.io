(() => {
  'use strict';
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Footer year
  const year = $('#year');
  if (year) year.textContent = new Date().getFullYear();

  // Mobile navigation
  const menuToggle = $('#menuToggle');
  const nav = $('.main-nav');
  if (menuToggle && nav) {
    menuToggle.addEventListener('click', () => {
      const isOpen = nav.classList.toggle('is-open');
      menuToggle.setAttribute('aria-expanded', String(isOpen));
      menuToggle.setAttribute('aria-label', isOpen ? 'Close navigation' : 'Open navigation');
    });
    $$('.main-nav a').forEach(link => link.addEventListener('click', () => {
      nav.classList.remove('is-open');
      menuToggle.setAttribute('aria-expanded', 'false');
    }));
  }

  // Capability accordion: one panel open at a time; clicking the open one closes it.
  // Arrow points lower-right (↘) when closed and upper-right (↗) when open (see CSS).
  $$('.capability-toggle').forEach(button => {
    button.addEventListener('click', () => {
      const item = button.closest('.capability-item');
      const shouldOpen = !item.classList.contains('is-open');
      $$('.capability-item').forEach(other => {
        other.classList.remove('is-open');
        const toggle = $('.capability-toggle', other);
        if (toggle) toggle.setAttribute('aria-expanded', 'false');
      });
      if (shouldOpen) {
        item.classList.add('is-open');
        button.setAttribute('aria-expanded', 'true');
      }
    });
  });

  // ---------------------------------------------------------------------
  // Grain field
  // One fixed canvas does two jobs:
  //  1. Ambient grain: a sparse layer of specks that drift slowly everywhere.
  //  2. Hero portrait: thousands of grains that gather into the photo, then
  //     scatter as the visitor scrolls away from the hero.
  // ---------------------------------------------------------------------
  const grain = (() => {
    const canvas = $('#grainField');
    const stage = $('#heroStage');
    const image = $('#heroImage');
    const noop = {assembleFrom() {}, assembleInPlace() {}};
    if (!canvas || !stage || !image) return noop;
    const ctx = canvas.getContext('2d');
    const TAU = Math.PI * 2;
    const clamp01 = x => Math.max(0, Math.min(1, x));
    const smooth = t => t * t * (3 - 2 * t);
    const easeInOut = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const NB = 10; // tone buckets, drawn as one batched path each
    const palette = Array.from({length: NB}, (_, b) => {
      const t = (b + .5) / NB;
      return `rgb(${Math.round(52 + 188 * t)},${Math.round(66 + 182 * t)},${Math.round(50 + 172 * t)})`;
    });

    let vw = 0, vh = 0, dpr = 1;
    let parts = [], bucketEnd = [], sw = 0, sh = 0, lastStageW = 0;
    let cache = null, cacheDpr = 1;
    let phase = 'idle';            // idle -> flying -> settled
    let t0 = 0, flyEnd = 0, pending = null;
    let ambient = [];
    let raf = 0, rebuildTimer = 0;

    function sizeCanvas() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      vw = window.innerWidth; vh = window.innerHeight;
      canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.max(70, Math.min(170, (vw * vh) / 9000)));
      ambient = Array.from({length: count}, () => {
        const d = .25 + Math.random() * .75; // depth: nearer grains are bigger and move a little more
        return {
          x: Math.random() * vw, y: Math.random() * vh, d,
          r: .45 + d * .95, a: .07 + d * .24,
          vx: (Math.random() - .5) * 9 * d, vy: (Math.random() - .5) * 7 * d,
          amp: 4 + Math.random() * 10, fx: .6 + Math.random() * 1.4, ph: Math.random() * TAU
        };
      });
    }

    // Turn the portrait's pixels into grains. Brighter areas get denser, larger
    // grains, so the face reads clearly while the suit and hair stay quiet.
    function build() {
      try { return buildGrains(); }
      catch (e) { stage.classList.add('portrait-unavailable'); canvas.classList.add('is-on'); return false; }
    }
    function buildGrains() {
      const rect = stage.getBoundingClientRect();
      sw = Math.round(rect.width); sh = Math.round(rect.height);
      if (!sw || !sh || !image.naturalWidth) return false;
      lastStageW = sw;
      const off = document.createElement('canvas');
      off.width = sw; off.height = sh;
      const octx = off.getContext('2d', {willReadFrequently: true});
      octx.drawImage(image, 0, 0, sw, sh);
      const data = octx.getImageData(0, 0, sw, sh).data;
      const step = Math.max(3, sw / 190);
      const alphaAt = (x, y) => {
        if (x < 0 || y < 0 || x >= sw || y >= sh) return 0;
        return data[(Math.floor(y) * sw + Math.floor(x)) * 4 + 3];
      };
      const list = [];
      for (let cy = step / 2; cy < sh; cy += step) {
        for (let cx = step / 2; cx < sw; cx += step) {
          const i = (Math.floor(cy) * sw + Math.floor(cx)) * 4;
          const alpha = data[i + 3];
          if (alpha < 40) continue;
          const lum = (data[i] * .3 + data[i + 1] * .59 + data[i + 2] * .11) / 255;
          const tone = Math.max(.14, Math.pow(Math.min(1, lum * 1.15), .7));
          const edge = alphaAt(cx - step, cy) < 40 || alphaAt(cx + step, cy) < 40 || alphaAt(cx, cy - step) < 40 || alphaAt(cx, cy + step) < 40;
          // Grains dissolve toward the bottom and sides, where the photo is cropped.
          const sideFade = smooth(clamp01(Math.min(cx, sw - cx) / (sw * .14)));
          const bottomFade = (1 - smooth(clamp01((cy / sh - .84) / .16))) * sideFade;
          const keep = (edge ? .9 : .14 + .86 * Math.pow(tone, 1.1)) * bottomFade;
          if (Math.random() > keep) continue;
          list.push({
            x: cx + (Math.random() - .5) * step * .9, y: cy + (Math.random() - .5) * step * .9,
            r: (.42 + tone * .78 + Math.random() * .22) * (.6 + .4 * bottomFade),
            b: Math.min(NB - 1, Math.floor(tone * NB)),
            sx: 0, sy: 0, delay: 0, dur: 1, swirl: 0,
            ax: (Math.random() - .5) * sw * (.5 + Math.random() * .9),
            ay: (Math.random() - .75) * sh * (.4 + Math.random() * .8)
          });
        }
      }
      list.sort((a, b) => a.b - b.b);
      parts = list;
      bucketEnd = new Array(NB).fill(0);
      parts.forEach((p, idx) => { bucketEnd[p.b] = idx + 1; });
      for (let b = 1; b < NB; b++) if (!bucketEnd[b]) bucketEnd[b] = bucketEnd[b - 1];
      cache = null;
      return true;
    }

    // 0 at the top of the page, 1 once the visitor has scrolled well past the hero.
    function scrollProgress() {
      const dist = Math.max(260, sh * .9);
      return smooth(clamp01(window.scrollY / dist));
    }

    function drawPortrait(now, rect) {
      if (phase === 'idle' || !parts.length) return;
      const fade = scrollProgress();
      const scatter = reduceMotion ? 0 : fade;
      if (fade > .995) return;
      const flying = phase === 'flying';
      if (flying && now > flyEnd) { phase = 'settled'; canvas.classList.remove('over-intro'); }
      // Settled and not scrolled: blit a cached bitmap instead of drawing every grain.
      if (!flying && scatter < .001) {
        if (!cache) renderCache();
        if (cache) { ctx.globalAlpha = 1 - fade; ctx.drawImage(cache, rect.left, rect.top, sw, sh); ctx.globalAlpha = 1; return; }
      }
      const elapsed = now - t0;
      const ease = easeInOut(scatter);
      let from = 0;
      for (let b = 0; b < NB; b++) {
        const to = bucketEnd[b];
        if (to > from) {
          ctx.fillStyle = palette[b];
          ctx.globalAlpha = 1 - fade;
          ctx.beginPath();
          for (let i = from; i < to; i++) {
            const p = parts[i];
            let x = rect.left + p.x, y = rect.top + p.y, r = p.r;
            if (flying) {
              const t = clamp01((elapsed - p.delay) / p.dur);
              const e = easeInOut(t);
              const tx = x, ty = y;
              const dx = tx - p.sx, dy = ty - p.sy;
              const len = Math.hypot(dx, dy) || 1;
              const bend = Math.sin(Math.PI * t) * p.swirl;
              x = p.sx + dx * e - (dy / len) * bend;
              y = p.sy + dy * e + (dx / len) * bend;
              r *= .6 + .4 * Math.min(1, t * 5);
            }
            if (ease > 0) { x += p.ax * ease; y += p.ay * ease; }
            ctx.moveTo(x + r, y);
            ctx.arc(x, y, r, 0, TAU);
          }
          ctx.fill();
        }
        from = to;
      }
      ctx.globalAlpha = 1;
    }

    function renderCache() {
      cacheDpr = dpr;
      const c = document.createElement('canvas');
      c.width = Math.round(sw * cacheDpr); c.height = Math.round(sh * cacheDpr);
      const cctx = c.getContext('2d');
      cctx.setTransform(cacheDpr, 0, 0, cacheDpr, 0, 0);
      let from = 0;
      for (let b = 0; b < NB; b++) {
        const to = bucketEnd[b];
        if (to > from) {
          cctx.fillStyle = palette[b];
          cctx.beginPath();
          for (let i = from; i < to; i++) { const p = parts[i]; cctx.moveTo(p.x + p.r, p.y); cctx.arc(p.x, p.y, p.r, 0, TAU); }
          cctx.fill();
        }
        from = to;
      }
      cache = c;
    }

    function drawAmbient(now) {
      const time = reduceMotion ? 0 : now / 1000;
      const sy = reduceMotion ? 0 : window.scrollY;
      ctx.fillStyle = 'rgb(214,232,190)';
      for (const g of ambient) {
        const x = (((g.x + g.vx * time + Math.sin(time * .35 * g.fx + g.ph) * g.amp) % vw) + vw) % vw;
        const y = (((g.y + g.vy * time - sy * .1 * g.d + Math.cos(time * .3 * g.fx + g.ph) * g.amp) % vh) + vh) % vh;
        ctx.globalAlpha = g.a * (.72 + .28 * Math.sin(time * g.fx + g.ph));
        ctx.beginPath(); ctx.arc(x, y, g.r, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function frame(now) {
      raf = 0;
      ctx.clearRect(0, 0, vw, vh);
      drawAmbient(now);
      drawPortrait(now, stage.getBoundingClientRect());
      if (!reduceMotion) raf = requestAnimationFrame(frame);
    }
    function requestFrame() { if (!raf) raf = requestAnimationFrame(frame); }

    // Start positions for the fly-in. `origin` is either the intro's PORTFOLIO
    // word (viewport rect) or null, in which case grains drift in around the stage.
    function launch(origin) {
      if (!parts.length) { pending = {origin}; return; }
      const rect = stage.getBoundingClientRect();
      const now = performance.now();
      const quick = reduceMotion;
      for (const p of parts) {
        if (origin) { p.sx = origin.left + Math.random() * origin.width; p.sy = origin.top + Math.random() * origin.height; }
        else { p.sx = rect.left + p.x + (Math.random() - .5) * sw * 1.1; p.sy = rect.top + p.y + (Math.random() - .5) * sh * 1.2; }
        p.delay = quick ? 0 : Math.random() * (origin ? 600 : 500);
        p.dur = quick ? 1 : (origin ? 1700 : 1300) + Math.random() * 900;
        const span = Math.hypot(rect.left + p.x - p.sx, rect.top + p.y - p.sy);
        p.swirl = (Math.random() - .5) * span * .45;
      }
      t0 = now;
      flyEnd = now + (quick ? 5 : (origin ? 600 : 500) + (origin ? 1700 : 1300) + 900 + 60);
      phase = 'flying';
      if (origin) canvas.classList.add('over-intro');
      canvas.classList.add('is-on');
    }

    function tryBuild() {
      if (!build()) return false;
      if (pending) { const p = pending; pending = null; launch(p.origin); }
      return true;
    }

    function init() {
      sizeCanvas();
      if (image.complete && image.naturalWidth) tryBuild();
      else {
        image.addEventListener('load', tryBuild, {once: true});
        image.addEventListener('error', () => { stage.classList.add('portrait-unavailable'); canvas.classList.add('is-on'); }, {once: true});
      }
      if (reduceMotion) { requestFrame(); window.addEventListener('scroll', requestFrame, {passive: true}); }
      else requestFrame();
      window.addEventListener('resize', () => {
        clearTimeout(rebuildTimer);
        rebuildTimer = setTimeout(() => { sizeCanvas(); requestFrame(); }, 120);
      }, {passive: true});
      // Rebuild the grains only when the photo's own size changes.
      if ('ResizeObserver' in window) {
        new ResizeObserver(() => {
          const w = Math.round(stage.getBoundingClientRect().width);
          if (!w || Math.abs(w - lastStageW) < 3 || !image.naturalWidth) return;
          clearTimeout(rebuildTimer);
          rebuildTimer = setTimeout(() => {
            const wasIdle = phase === 'idle';
            if (!tryBuild()) return;
            if (!wasIdle && phase !== 'flying') { phase = 'settled'; canvas.classList.remove('over-intro'); }
            requestFrame();
          }, 150);
        }).observe(stage);
      }
    }
    init();

    return {
      assembleFrom(box) { launch({left: box.left, top: box.top, width: box.width, height: box.height}); requestFrame(); },
      assembleInPlace() { launch(null); requestFrame(); }
    };
  })();

  // ---------------------------------------------------------------------
  // Intro: HI -> NISHANK -> PORTFOLIO. The H and I are FLIP-animated from the
  // greeting into their positions in NISHANK. When PORTFOLIO dissolves, its
  // grains travel to the hero portrait and assemble it.
  // ---------------------------------------------------------------------
  function runIntro() {
    const screen = $('#introScreen');
    if (!screen) { grain.assembleInPlace(); return; }
    const replay = new URLSearchParams(window.location.search).has('intro');
    let seen = false;
    try { seen = sessionStorage.getItem('nishankIntroSeen') === '1'; } catch (e) { /* storage unavailable */ }
    if (reduceMotion || (seen && !replay)) {
      screen.classList.add('is-done');
      grain.assembleInPlace();
      return;
    }
    try { sessionStorage.setItem('nishankIntroSeen', '1'); } catch (e) { /* ignore */ }
    window.scrollTo({top: 0, left: 0, behavior: 'instant'});
    document.documentElement.classList.add('intro-lock');

    // Timings in ms. Longer than before so the HI -> NISHANK move can be followed.
    const HOLD_HI = 1100, FLY = 1800, HOLD_NAME = 1700, HOLD_WORD = 1100;

    const lockup = $('#introLockup');
    const sourceH = $('[data-hi-letter="H"]');
    const sourceI = $('[data-hi-letter="I"]');
    const targetH = $('[data-target-letter="H"]');
    const targetI = $('[data-target-letter="I"]');
    const fly = (source, target, char) => {
      const a = source.getBoundingClientRect();
      const b = target.getBoundingClientRect();
      const clone = document.createElement('span');
      clone.className = 'intro-flying-letter';
      clone.textContent = char;
      clone.style.left = `${a.left}px`;
      clone.style.top = `${a.top}px`;
      clone.style.width = `${a.width}px`;
      clone.style.height = `${a.height}px`;
      clone.style.fontSize = getComputedStyle(source).fontSize;
      screen.appendChild(clone);
      source.style.opacity = '0';
      const dx = b.left - a.left;
      const dy = b.top - a.top;
      const scale = b.width / Math.max(a.width, 1);
      const animation = clone.animate([
        {transform: 'translate(0,0) scale(1)'},
        {transform: `translate(${dx}px,${dy}px) scale(${scale})`}
      ], {duration: FLY, easing: 'cubic-bezier(.65,0,.2,1)', fill: 'forwards'});
      return animation.finished.then(() => {
        target.style.opacity = '1';
        clone.remove();
      });
    };

    setTimeout(async () => {
      lockup.classList.add('is-name');
      await Promise.all([fly(sourceH, targetH, 'H'), fly(sourceI, targetI, 'I')]);
      setTimeout(() => {
        lockup.classList.add('is-portfolio');
        setTimeout(() => {
          const box = $('#introPortfolio').getBoundingClientRect();
          grain.assembleFrom(box);
          lockup.style.opacity = '0';
          lockup.style.filter = 'blur(8px)';
          lockup.style.transform = 'scale(1.035)';
          lockup.style.transition = 'opacity .35s,filter .35s,transform .35s';
          setTimeout(() => {
            screen.classList.add('is-done');
            document.documentElement.classList.remove('intro-lock');
          }, 700);
        }, HOLD_WORD);
      }, HOLD_NAME);
    }, HOLD_HI);
  }
  runIntro();

  // Soft reveal for sections and cards.
  if (!reduceMotion && 'IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-visible'); revealObserver.unobserve(entry.target); }
    }), {threshold: .12});
    $$('.project-card,.capability-item,.contact-inner').forEach(el => { el.classList.add('reveal-on-scroll'); revealObserver.observe(el); });
  }
})();
