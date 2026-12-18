(() => {
  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  // Starfield: small, slow-moving points to echo the reference hero.
  const canvas = document.getElementById('starfield');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    let width = 0, height = 0, stars = [];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.7);
      width = canvas.clientWidth; height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.min(260, Math.floor(width * height / 4300));
      stars = Array.from({length: count}, () => ({x:Math.random()*width,y:Math.random()*height,r:Math.random()*1.2+.25,a:Math.random()*.55+.15,s:(Math.random()*.16+.025)*(Math.random()>.5?1:-1)}));
    }
    function draw() {
      ctx.clearRect(0,0,width,height);
      for (const star of stars) {
        ctx.beginPath(); ctx.fillStyle = `rgba(235,235,235,${star.a})`; ctx.arc(star.x,star.y,star.r,0,Math.PI*2); ctx.fill();
        if (!reducedMotion) { star.y += star.s; if (star.y < 0) star.y = height; if (star.y > height) star.y = 0; }
      }
      if (!reducedMotion) requestAnimationFrame(draw);
    }
    resize(); draw(); window.addEventListener('resize', resize);
  }

  // Single-open accordion. Activating the open row closes it.
  document.querySelectorAll('.service-trigger').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const row = trigger.closest('.service-row');
      const wasOpen = row.classList.contains('open');
      document.querySelectorAll('.service-row').forEach((item) => {
        item.classList.remove('open');
        item.querySelector('.service-trigger')?.setAttribute('aria-expanded','false');
      });
      if (!wasOpen) {
        row.classList.add('open');
        trigger.setAttribute('aria-expanded','true');
      }
    });
  });

  // Compact mobile menu.
  const menuButton = document.querySelector('.menu-toggle');
  const nav = document.querySelector('.main-nav');
  menuButton?.addEventListener('click', () => {
    const expanded = menuButton.getAttribute('aria-expanded') === 'true';
    menuButton.setAttribute('aria-expanded', String(!expanded));
    nav?.classList.toggle('open', !expanded);
  });
  nav?.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => {
    nav.classList.remove('open'); menuButton?.setAttribute('aria-expanded','false');
  }));

  // Highlight the section currently in view.
  const sections = [...document.querySelectorAll('main section[id]')];
  const navLinks = [...document.querySelectorAll('.main-nav a')];
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((link) => link.classList.toggle('active', link.getAttribute('href') === `#${entry.target.id}`));
      });
    }, {rootMargin:'-40% 0px -50% 0px', threshold:0});
    sections.forEach((section) => observer.observe(section));
  }
})();
