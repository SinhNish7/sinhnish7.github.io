(() => {
  'use strict';
  const root = document.querySelector('[data-breakout]');
  const canvas = document.getElementById('breakoutCanvas');
  if (!root || !canvas) return;
  const ctx = canvas.getContext('2d');
  const livesNode = document.getElementById('gameLives');
  const overlay = document.getElementById('gameOverlay');
  const W = 960, H = 440;
  const paddle = {w: 132, h: 11, x: W / 2 - 66, y: H - 36, target: W / 2};
  const ball = {x: W / 2, y: H - 58, r: 7, vx: 3.2, vy: -4.25};

  // The bricks spell "ENGG." in a 5x7 pixel font. Each '1' is one brick.
  // A two-column gap before the full stop gives the "ENGG ." spacing.
  const GLYPHS = {
    E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
    N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
    G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
    '.': ['00', '00', '00', '00', '00', '11', '11']
  };
  const LAYOUT = [['E'], ['N'], ['G'], ['G'], null, ['.']]; // null = wider gap
  const brickGap = 4, brickLeft = 36, brickTop = 48, brickH = 22, letterGap = 1, wordGap = 2;

  let bricks = [], lives = 3, state = 'waiting', lastTime = 0, autoStarted = false, loopId = 0;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function seedBricks() {
    // Work out the column span of the whole word first so it fills the canvas width.
    let cols = 0;
    LAYOUT.forEach((item, i) => {
      if (item === null) { cols += wordGap; return; }
      cols += GLYPHS[item[0]][0].length;
      const next = LAYOUT[i + 1];
      if (next !== undefined && next !== null) cols += letterGap;
    });
    const brickW = (W - brickLeft * 2 - brickGap * (cols - 1)) / cols;
    bricks = [];
    let col = 0;
    LAYOUT.forEach((item, i) => {
      if (item === null) { col += wordGap; return; }
      const glyph = GLYPHS[item[0]];
      glyph.forEach((line, r) => {
        for (let c = 0; c < line.length; c++) {
          if (line[c] !== '1') continue;
          bricks.push({
            x: brickLeft + (col + c) * (brickW + brickGap),
            y: brickTop + r * (brickH + brickGap),
            w: brickW, h: brickH, alive: true, row: r, accent: item[0] === '.'
          });
        }
      });
      col += glyph[0].length;
      const next = LAYOUT[i + 1];
      if (next !== undefined && next !== null) col += letterGap;
    });
  }

  function updateHud() {
    if (!livesNode) return;
    const dots = Array.from(livesNode.querySelectorAll('.life-dot'));
    dots.forEach((dot, index) => dot.classList.toggle('lost', index >= lives));
    livesNode.setAttribute('aria-label', `${lives} ${lives === 1 ? 'ball' : 'balls'} remaining`);
  }
  function resetBall() { ball.x = W / 2; ball.y = H - 58; ball.vx = (Math.random() > .5 ? 1 : -1) * 3.1; ball.vy = -4.2; paddle.x = W / 2 - paddle.w / 2; paddle.target = W / 2; }
  function resetAll() { lives = 3; state = 'running'; seedBricks(); resetBall(); updateHud(); if (overlay) overlay.classList.add('is-hidden'); lastTime = performance.now(); startLoop(); }
  function startLoop() { if (loopId) cancelAnimationFrame(loopId); loopId = requestAnimationFrame(tick); }
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    // subtle instrument-grid marks
    ctx.strokeStyle = 'rgba(198,229,160,.075)'; ctx.lineWidth = 1;
    for (let x = 40; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 40; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    bricks.forEach(brick => {
      if (!brick.alive) return;
      if (brick.accent) {
        ctx.fillStyle = 'rgba(198,229,160,.96)';
      } else {
        const alpha = .46 + (7 - brick.row) * .07;
        ctx.fillStyle = `rgba(178,211,139,${alpha})`;
      }
      roundRect(brick.x, brick.y, brick.w, brick.h, 3); ctx.fill();
      ctx.fillStyle = 'rgba(245,248,235,.18)'; ctx.fillRect(brick.x + 5, brick.y + 3, Math.max(8, brick.w * .28), 1);
    });
    // paddle
    const grad = ctx.createLinearGradient(paddle.x, 0, paddle.x + paddle.w, 0);
    grad.addColorStop(0, '#8fae6d'); grad.addColorStop(.5, '#e0f0c5'); grad.addColorStop(1, '#8fae6d');
    ctx.fillStyle = grad; roundRect(paddle.x, paddle.y, paddle.w, paddle.h, 7); ctx.fill();
    ctx.shadowColor = 'rgba(198,229,160,.55)'; ctx.shadowBlur = 16;
    ctx.fillStyle = '#e5f5cf'; ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    if (state === 'won' || state === 'over') {
      ctx.fillStyle = 'rgba(5,8,5,.45)'; ctx.fillRect(0, 0, W, H);
    }
  }
  function tick(now) {
    loopId = 0;
    if (state !== 'running') { draw(); return; }
    const dt = Math.min(2, Math.max(.4, (now - (lastTime || now)) / 16.67)); lastTime = now;
    // Smoothly follow mouse/touch/keyboard target. When idle, paddle stays centered.
    paddle.x += (paddle.target - paddle.w / 2 - paddle.x) * Math.min(1, .23 * dt);
    paddle.x = Math.max(12, Math.min(W - paddle.w - 12, paddle.x));
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    if (ball.x < ball.r + 4) { ball.x = ball.r + 4; ball.vx = Math.abs(ball.vx); }
    if (ball.x > W - ball.r - 4) { ball.x = W - ball.r - 4; ball.vx = -Math.abs(ball.vx); }
    if (ball.y < ball.r + 4) { ball.y = ball.r + 4; ball.vy = Math.abs(ball.vy); }
    if (ball.vy > 0 && ball.y + ball.r >= paddle.y && ball.y - ball.r <= paddle.y + paddle.h && ball.x >= paddle.x && ball.x <= paddle.x + paddle.w) {
      const hit = (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2);
      ball.vx = hit * 5.2; ball.vy = -Math.max(3.7, Math.sqrt(34 - ball.vx * ball.vx)); ball.y = paddle.y - ball.r - 1;
    }
    for (const brick of bricks) {
      if (!brick.alive) continue;
      if (ball.x + ball.r > brick.x && ball.x - ball.r < brick.x + brick.w && ball.y + ball.r > brick.y && ball.y - ball.r < brick.y + brick.h) {
        brick.alive = false;
        const overlapX = Math.min(ball.x + ball.r - brick.x, brick.x + brick.w - (ball.x - ball.r));
        const overlapY = Math.min(ball.y + ball.r - brick.y, brick.y + brick.h - (ball.y - ball.r));
        if (overlapX < overlapY) ball.vx *= -1; else ball.vy *= -1;
        break;
      }
    }
    if (ball.y > H + ball.r) {
      lives -= 1; updateHud();
      if (lives <= 0) { state = 'over'; showOverlay('over'); draw(); return; }
      resetBall();
    }
    if (bricks.every(brick => !brick.alive)) { state = 'won'; showOverlay('won'); draw(); return; }
    draw();
    loopId = requestAnimationFrame(tick);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }
  function replayButton() {
    const button = el('button', 'game-replay', 'REPLAY ');
    button.type = 'button';
    button.appendChild(el('span', '', '↻'));
    button.addEventListener('click', () => { autoStarted = true; resetAll(); });
    return button;
  }
  function showOverlay(kind) {
    if (!overlay) return;
    overlay.textContent = '';
    if (kind === 'won') {
      overlay.append(
        el('span', 'game-overlay-kicker', 'VERIFICATION COMPLETE'),
        el('strong', '', 'SYSTEM VERIFIED'),
        el('span', 'game-overlay-note', 'All targets cleared. Run it again?'),
        replayButton()
      );
    } else {
      overlay.append(
        el('span', 'game-overlay-kicker', 'BUILT ON CURIOSITY'),
        replayButton(),
        el('span', 'game-overlay-note', 'Three runs used.')
      );
    }
    overlay.classList.remove('is-hidden');
  }

  function setPointer(clientX) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = W / rect.width;
    paddle.target = (clientX - rect.left) * scaleX;
  }
  canvas.addEventListener('pointermove', event => setPointer(event.clientX));
  canvas.addEventListener('pointerdown', event => { setPointer(event.clientX); canvas.setPointerCapture?.(event.pointerId); });
  window.addEventListener('keydown', event => {
    if (!root.matches(':hover') && !root.contains(document.activeElement)) return;
    if (event.key === 'ArrowLeft') { paddle.target = Math.max(0, paddle.target - 65); event.preventDefault(); }
    if (event.key === 'ArrowRight') { paddle.target = Math.min(W, paddle.target + 65); event.preventDefault(); }
  });

  // Auto-run the playable demo the first time it scrolls into view.
  const startObserver = new IntersectionObserver(entries => {
    if (autoStarted || !entries.some(entry => entry.isIntersecting)) return;
    autoStarted = true;
    if (overlay) overlay.classList.add('is-hidden');
    setTimeout(() => { if (state === 'waiting') resetAll(); }, reduced ? 100 : 550);
    startObserver.disconnect();
  }, {threshold: .28});
  startObserver.observe(root);
  seedBricks(); updateHud(); draw();
})();
