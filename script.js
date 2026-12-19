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

  // Capability accordion: keep one expanded panel at a time.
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

  // HI -> NISHANK -> PORTFOLIO intro. The H and I are FLIP-animated
  // from the greeting into their final letter positions in NISHANK.
  function runIntro() {
    const screen = $('#introScreen');
    if (!screen) return;
    if (reduceMotion || sessionStorage.getItem('nishankIntroSeen') === '1') {
      screen.classList.add('is-done');
      return;
    }
    sessionStorage.setItem('nishankIntroSeen', '1');
    const lockup = $('#introLockup');
    const hello = $('#introHi');
    const name = $('#introName');
    const canvas = $('#introParticles');
    const ctx = canvas?.getContext('2d');
    const sizeCanvas = () => {
      if (!canvas || !ctx) return;
      canvas.width = Math.round(innerWidth * Math.min(devicePixelRatio || 1, 1.6));
      canvas.height = Math.round(innerHeight * Math.min(devicePixelRatio || 1, 1.6));
      canvas.style.width = `${innerWidth}px`;
      canvas.style.height = `${innerHeight}px`;
      ctx.setTransform(Math.min(devicePixelRatio || 1, 1.6), 0, 0, Math.min(devicePixelRatio || 1, 1.6), 0, 0);
    };
    sizeCanvas();
    const particles = [];
    const makeBurst = () => {
      const word = $('#introPortfolio');
      const box = word.getBoundingClientRect();
      const count = 180;
      for (let i = 0; i < count; i++) {
        const x = box.left + Math.random() * box.width;
        const y = box.top + Math.random() * box.height;
        const angle = Math.atan2(y - (box.top + box.height / 2), x - (box.left + box.width / 2)) + (Math.random() - .5) * .9;
        const speed = 1.3 + Math.random() * 5;
        particles.push({x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, r: .7 + Math.random() * 1.8});
      }
    };
    let burstFrame = 0;
    const drawBurst = () => {
      if (!ctx) return;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of particles) {
        p.x += p.vx; p.y += p.vy; p.vx *= 1.006; p.vy *= 1.006; p.life -= .008;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = '#c6e5a0';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (particles.some(p => p.life > 0) && burstFrame++ < 170) requestAnimationFrame(drawBurst);
    };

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
        { transform: 'translate(0,0) scale(1)', filter: 'blur(0px)' },
        { transform: `translate(${dx}px,${dy}px) scale(${scale})`, filter: 'blur(0px)' }
      ], { duration: 900, easing: 'cubic-bezier(.18,.9,.22,1)', fill: 'forwards' });
      return animation.finished.then(() => {
        target.style.opacity = '1';
        clone.remove();
      });
    };

    setTimeout(async () => {
      lockup.classList.add('is-name');
      const moving = [fly(sourceH, targetH, 'H'), fly(sourceI, targetI, 'I')];
      await Promise.all(moving);
      setTimeout(() => {
        lockup.classList.add('is-portfolio');
        setTimeout(() => {
          makeBurst();
          lockup.style.opacity = '0';
          lockup.style.filter = 'blur(8px)';
          lockup.style.transform = 'scale(1.035)';
          lockup.style.transition = 'opacity .35s,filter .35s,transform .35s';
          requestAnimationFrame(drawBurst);
          setTimeout(() => screen.classList.add('is-done'), 420);
        }, 930);
      }, 650);
    }, 550);
    window.addEventListener('resize', sizeCanvas, {passive: true});
  }
  runIntro();

  // Scroll-reactive photo particles. Dots disperse, assemble the portrait,
  // then scatter again as the visitor scrolls past the portrait frame.
  function initPortraitParticles() {
    const stage = $('#portraitStage');
    const image = $('#profileImage');
    const canvas = $('#portraitParticles');
    if (!stage || !image || !canvas) return;
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    const offscreen = document.createElement('canvas');
    const offCtx = offscreen.getContext('2d', {willReadFrequently: true});
    let particles = [];
    let width = 0, height = 0, visible = false, raf = 0, progress = 0;
    const dpr = () => Math.min(window.devicePixelRatio || 1, 1.5);
    const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const cropDraw = (img, context, w, h) => {
      const ir = img.naturalWidth / img.naturalHeight;
      const cr = w / h;
      let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
      if (ir > cr) { sw = img.naturalHeight * cr; sx = (img.naturalWidth - sw) / 2; }
      else { sh = img.naturalWidth / cr; sy = (img.naturalHeight - sh) / 2; }
      context.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    };
    const build = () => {
      const rect = stage.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      const scale = dpr();
      canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      offscreen.width = width; offscreen.height = height;
      if (!image.complete || !image.naturalWidth) return;
      offCtx.clearRect(0, 0, width, height);
      cropDraw(image, offCtx, width, height);
      const pixels = offCtx.getImageData(0, 0, width, height).data;
      particles = [];
      const step = Math.max(5, Math.round(width / 68));
      for (let y = step / 2; y < height; y += step) {
        for (let x = step / 2; x < width; x += step) {
          const i = (Math.floor(y) * width + Math.floor(x)) * 4;
          const alpha = pixels[i + 3];
          const lum = (pixels[i] * .3 + pixels[i + 1] * .59 + pixels[i + 2] * .11) / 255;
          if (alpha > 20 && lum > .06) {
            particles.push({x, y, color: `rgba(${pixels[i]},${pixels[i+1]},${pixels[i+2]},${Math.max(.22, alpha/255)})`,
              ox: (Math.random() - .5) * width * .85, oy: (Math.random() - .5) * height * .9,
              dx: (Math.random() - .5) * width * .7, dy: (Math.random() - .5) * height * .85,
              r: .7 + lum * 1.15});
          }
        }
      }
      draw();
    };
    const updateProgress = () => {
      const rect = stage.getBoundingClientRect();
      const start = innerHeight * .92;
      const end = -rect.height * .15;
      progress = Math.max(0, Math.min(1, (start - rect.top) / (start - end)));
      if (progress > .34 && progress < .78) stage.classList.add('is-assembled'); else stage.classList.remove('is-assembled');
      if (visible && !raf) raf = requestAnimationFrame(draw);
    };
    const draw = () => {
      raf = 0;
      if (!ctx || !particles.length) return;
      ctx.clearRect(0, 0, width, height);
      const gather = smooth(.05, .38, progress);
      const scatter = smooth(.70, .98, progress);
      const baseAlpha = .15 + .85 * gather * (1 - scatter * .82);
      for (const p of particles) {
        const x = p.x + p.ox * (1 - gather) + p.dx * scatter;
        const y = p.y + p.oy * (1 - gather) + p.dy * scatter;
        const alpha = Math.max(0, baseAlpha * (1 - scatter * .4));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(x, y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    const observer = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      if (visible) { updateProgress(); if (!raf) raf = requestAnimationFrame(draw); }
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }, {threshold: 0, rootMargin: '120px'});
    observer.observe(stage);
    const onScroll = () => updateProgress();
    window.addEventListener('scroll', onScroll, {passive: true});
    window.addEventListener('resize', () => { build(); updateProgress(); }, {passive: true});
    if (image.complete && image.naturalWidth) build();
    else image.addEventListener('load', build, {once: true});
    image.addEventListener('error', () => { stage.classList.add('portrait-unavailable'); }, {once: true});
  }
  initPortraitParticles();

  // Soft reveal for sections and cards.
  if (!reduceMotion && 'IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-visible'); revealObserver.unobserve(entry.target); }
    }), {threshold: .12});
    $$('.project-card,.capability-item,.contact-inner').forEach(el => { el.classList.add('reveal-on-scroll'); revealObserver.observe(el); });
  }
})();
