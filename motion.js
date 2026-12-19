/* Motion layer — scroll reveals, word-by-word highlight, parallax, magnetic
   buttons and a scroll progress bar. Plain JavaScript, no libraries.
   It only runs when the page's <head> script has set the .motion class, which
   is skipped for visitors who prefer reduced motion. */
(() => {
  'use strict';

  const root = document.documentElement;
  if (!root.classList.contains('motion')) return;
  clearTimeout(window.__motionGuard);

  try {
    init();
  } catch (err) {
    // If anything goes wrong, fall back to the plain site rather than leave content hidden.
    root.classList.remove('motion');
    if (window.console) console.warn('Motion layer disabled:', err);
  }

  function init() {
    const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

    /* ---------- 1. Scroll progress bar ---------- */
    const bar = document.createElement('div');
    bar.className = 'scroll-progress';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);

    /* ---------- 2. Scroll reveals ---------- */
    // More specific selectors come first: an element only gets its first match.
    const REVEALS = [
      ['.intro-heading h2', 'wipe'],
      ['.section-display', 'wipe'],
      ['.projects-intro h2', 'wipe'],
      ['.project-info h3', 'wipe'],
      ['.contact-left h2', 'wipe'],
      ['.intro-portrait', 'curtain'],
      ['.project-visual', 'curtain'],
      ['.section-meta', 'up'],
      ['.intro-heading .eyebrow', 'up'],
      ['.intro-copy .glass-card', 'up'],
      ['.intro-facts > div', 'up'],
      ['.stack-block', 'up'],
      ['.service-row', 'up'],
      ['.projects-intro > div', 'up'],
      ['.project-info > *', 'up'],
      ['.rnd-hud', 'up'],
      ['.rnd-board', 'up'],
      ['.rnd-hint', 'up'],
      ['.contact-left > *', 'up'],
      ['.contact-card', 'up'],
      ['.site-footer', 'up']
    ];
    REVEALS.forEach(([selector, kind]) => {
      $$(selector).forEach((el) => {
        if (el.hasAttribute('data-reveal')) return;
        // Transforms are ignored on plain inline elements, so make those inline-block.
        if (getComputedStyle(el).display === 'inline') el.classList.add('rv-ib');
        el.setAttribute('data-reveal', kind);
      });
    });

    function show(el, delay, instant) {
      io.unobserve(el);
      if (instant) el.style.transition = 'none';
      else el.style.setProperty('--d', delay + 'ms');
      el.classList.add('in');
      // Hand the element back to its normal hover transitions once it has settled.
      setTimeout(() => {
        el.removeAttribute('data-reveal');
        el.style.removeProperty('--d');
        el.style.removeProperty('transition');
      }, instant ? 60 : 1800 + delay);
    }

    const io = new IntersectionObserver((entries) => {
      // Elements that already scrolled past (e.g. after an anchor jump) appear instantly.
      entries.forEach((entry) => {
        if (!entry.isIntersecting && entry.boundingClientRect.top < 0) show(entry.target, 0, true);
      });
      // Elements arriving together are staggered in reading order.
      entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left)
        .forEach((entry, i) => show(entry.target, i * 90));
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.1 });
    $$('[data-reveal]').forEach((el) => io.observe(el));

    /* ---------- 3. Word-by-word highlight (About copy) ---------- */
    function splitWords(el) {
      const words = [];
      (function walk(node) {
        [...node.childNodes].forEach((child) => {
          if (child.nodeType === Node.TEXT_NODE) {
            const frag = document.createDocumentFragment();
            child.textContent.split(/(\s+)/).forEach((part) => {
              if (!part) return;
              if (/^\s+$/.test(part)) {
                frag.appendChild(document.createTextNode(part));
              } else {
                const span = document.createElement('span');
                span.className = 'w';
                span.textContent = part;
                words.push(span);
                frag.appendChild(span);
              }
            });
            child.replaceWith(frag);
          } else if (child.nodeType === Node.ELEMENT_NODE) {
            walk(child);
          }
        });
      })(el);
      return words;
    }
    const wordBlocks = $$('.intro-lead, .intro-copy .glass-card > p:not(.intro-lead)').map((el) => ({
      el,
      words: splitWords(el),
      lit: -1
    }));

    /* ---------- 4. Parallax frames ---------- */
    const parallax = [...$$('.intro-portrait img'), ...$$('.project-visual img')].map((img) => ({
      img,
      frame: img.parentElement
    }));
    const heroWrap = document.querySelector('.hero-title-wrap');

    /* ---------- 5. One scroll-driven update loop ---------- */
    let vh = window.innerHeight;
    let ticking = false;

    function update() {
      ticking = false;
      const y = window.scrollY || window.pageYOffset || 0;
      const max = document.documentElement.scrollHeight - vh;
      bar.style.transform = 'scaleX(' + (max > 0 ? clamp(y / max, 0, 1) : 0).toFixed(4) + ')';

      if (heroWrap && y < vh * 1.5) {
        const t = clamp(y / (vh * 0.8), 0, 1);
        heroWrap.style.setProperty('--hero-y', (y * 0.16).toFixed(1) + 'px');
        heroWrap.style.setProperty('--hero-o', (1 - t * 0.85).toFixed(3));
      }

      wordBlocks.forEach((block) => {
        const r = block.el.getBoundingClientRect();
        const start = vh * 0.9;
        const end = vh * 0.5;
        const p = clamp((start - r.top) / (start - end + r.height), 0, 1);
        const n = Math.round(p * block.words.length);
        if (n !== block.lit) {
          block.words.forEach((w, i) => w.classList.toggle('lit', i < n));
          block.lit = n;
        }
      });

      parallax.forEach(({ img, frame }) => {
        const r = frame.getBoundingClientRect();
        if (r.bottom < -120 || r.top > vh + 120) return;
        const p = clamp(((r.top + r.height / 2) - vh / 2) / (vh / 2 + r.height / 2), -1, 1);
        img.style.setProperty('--py', (-p * r.height * 0.05).toFixed(1) + 'px');
      });
    }
    const request = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', () => { vh = window.innerHeight; request(); });
    update();

    /* ---------- 6. Magnetic buttons (mouse and trackpad only) ---------- */
    if (window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      $$('.pill-link, .button-light, .button-outline, .round-arrow')
        .filter((el) => !el.closest('.rnd-overlay'))
        .forEach((el) => {
          el.classList.add('magnetic');
          el.addEventListener('pointermove', (e) => {
            const r = el.getBoundingClientRect();
            const dx = e.clientX - (r.left + r.width / 2);
            const dy = e.clientY - (r.top + r.height / 2);
            el.style.translate = clamp(dx * 0.22, -10, 10).toFixed(1) + 'px ' + clamp(dy * 0.3, -8, 8).toFixed(1) + 'px';
          });
          ['pointerleave', 'blur'].forEach((type) => el.addEventListener(type, () => { el.style.translate = ''; }));
        });
    }
  }
})();
