/* R&D brick breaker — the bricks spell "R&D".
   Mouse / touch / arrow keys move the paddle. Click, tap or Space launches the ball. */
(() => {
  'use strict';

  const canvas = document.getElementById('rnd-canvas');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const board = document.getElementById('rnd-board');
  const overlay = document.getElementById('rnd-overlay');
  const message = document.getElementById('rnd-message');
  const action = document.getElementById('rnd-action');
  const actionLabel = document.getElementById('rnd-action-label');
  const scoreEl = document.getElementById('rnd-score');
  const leftEl = document.getElementById('rnd-left');
  const livesEl = document.getElementById('rnd-lives');

  // ---- Layout (logical units; the canvas scales to fit its container) ----
  const W = 900;
  let H = 600;
  const CELL = 46, GAP = 6, TOP = 48;

  // 5x7 pixel letters. Add more glyphs here to change the word.
  const GLYPHS = {
    'R': ['XXXX.', 'X...X', 'X...X', 'XXXX.', 'X.X..', 'X..X.', 'X...X'],
    '&': ['.XX...', 'X..X..', 'X..X..', '.XX.X.', 'X..XX.', 'X...X.', '.XXX.X'],
    'D': ['XXXX.', 'X...X', 'X...X', 'X...X', 'X...X', 'X...X', 'XXXX.']
  };
  const WORD = 'R&D';

  // ---- Tuning ----
  const LIVES = 3;
  const BASE_SPEED = 430, MAX_SPEED = 720, SPEED_STEP = 5;
  const PADDLE_SPEED = 760;
  const BRICK_FADE_MS = 220;

  // ---- State ----
  const paddle = { w: 120, h: 12, x: 0, y: 0 };
  const ball = { x: 0, y: 0, vx: 0, vy: 0, r: 9 };
  const keys = { left: false, right: false };
  let bricks = [];
  let remaining = 0, score = 0, lives = LIVES, speed = BASE_SPEED;
  let state = 'serve'; // serve | playing | paused | won | lost
  let raf = 0, last = 0;

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function buildBricks() {
    const rows = 7;
    let cols = 0;
    const placed = [];
    for (const ch of WORD) {
      const g = GLYPHS[ch];
      if (!g) continue;
      const gw = g[0].length;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < gw; c++) {
          if (g[r][c] === 'X') placed.push({ col: cols + c, row: r });
        }
      }
      cols += gw + 1;
    }
    cols -= 1;
    const left = (W - cols * CELL) / 2;
    bricks = placed.map(({ col, row }) => ({
      x: left + col * CELL + GAP / 2,
      y: TOP + row * CELL + GAP / 2,
      w: CELL - GAP,
      h: CELL - GAP,
      alive: true,
      hitAt: 0
    }));
    remaining = bricks.length;
  }

  // ---- Sizing ----
  const compactQuery = window.matchMedia ? window.matchMedia('(max-width: 680px)') : { matches: false };

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(1, Math.round(rect.width * dpr));
    const ch = Math.max(1, Math.round(cw * H / W));
    canvas.width = cw;
    canvas.height = ch;
    ctx.setTransform(cw / W, 0, 0, ch / H, 0, 0);
  }

  function applyLayout() {
    const compact = compactQuery.matches;
    const prevH = H;
    H = compact ? 780 : 600;
    paddle.w = compact ? 160 : 120;
    paddle.h = compact ? 18 : 12;
    paddle.y = H - (compact ? 56 : 44);
    ball.r = compact ? 14 : 9;
    canvas.style.aspectRatio = W + ' / ' + H;
    resizeCanvas();
    clampPaddle();
    if (prevH !== H && state === 'playing') serveBall(); // layout changed mid-rally: re-serve, no life lost
    if (state === 'serve') placeBall();
    draw(0);
  }

  // ---- Paddle & ball ----
  function clampPaddle() { paddle.x = clamp(paddle.x, 0, W - paddle.w); }
  function setPaddleCenter(x) { paddle.x = x - paddle.w / 2; clampPaddle(); }
  function placeBall() { ball.x = paddle.x + paddle.w / 2; ball.y = paddle.y - ball.r - 1; ball.vx = 0; ball.vy = 0; }

  function normalize() {
    const minVy = speed * 0.32;
    let vy = ball.vy;
    if (Math.abs(vy) < minVy) vy = (vy < 0 || vy === 0 ? -1 : 1) * minVy;
    const vx = (ball.vx < 0 ? -1 : 1) * Math.sqrt(Math.max(0, speed * speed - vy * vy));
    ball.vx = vx; ball.vy = vy;
  }

  // ---- State & overlay ----
  function setOverlay(text, label) {
    message.textContent = text;
    actionLabel.textContent = label;
    overlay.hidden = false;
  }

  function setState(next) {
    state = next;
    board.dataset.state = next;
    if (next === 'playing') overlay.hidden = true;
  }

  function updateHud() {
    scoreEl.textContent = String(score);
    leftEl.textContent = String(remaining);
    livesEl.textContent = String(lives);
  }

  function serveBall(text) {
    setState('serve');
    placeBall();
    setOverlay(text || 'Move the paddle, then launch the ball.', 'LAUNCH');
  }

  function restart() {
    buildBricks();
    score = 0; lives = LIVES; speed = BASE_SPEED;
    updateHud();
    serveBall();
    draw(0);
  }

  function launch() {
    if (state !== 'serve') return;
    const angle = (Math.random() * 2 - 1) * 0.35;
    ball.vx = speed * Math.sin(angle);
    ball.vy = -speed * Math.cos(angle);
    setState('playing');
    startLoop();
  }

  function pause() {
    if (state !== 'playing') return;
    setState('paused');
    keys.left = keys.right = false;
    setOverlay('Paused.', 'RESUME');
  }

  function resume() {
    if (state !== 'paused') return;
    last = 0;
    setState('playing');
    startLoop();
  }

  function finish(result) {
    setState(result);
    keys.left = keys.right = false;
    if (result === 'won') setOverlay('All bricks cleared. Score ' + score + '.', 'PLAY AGAIN');
    else setOverlay('Run ended with ' + remaining + ' bricks left. Score ' + score + '.', 'TRY AGAIN');
  }

  function loseBall() {
    lives -= 1;
    updateHud();
    if (lives <= 0) finish('lost');
    else serveBall('Ball lost. ' + lives + (lives === 1 ? ' ball' : ' balls') + ' left.');
  }

  // ---- Physics ----
  function step(dt, now) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // walls
    if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); }
    else if (ball.x > W - ball.r) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx); }
    if (ball.y < ball.r) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); }

    // paddle: the bounce angle depends on where the ball lands
    if (ball.vy > 0 &&
        ball.y + ball.r >= paddle.y &&
        ball.y < paddle.y + paddle.h * 0.6 &&
        ball.x >= paddle.x - ball.r * 0.6 &&
        ball.x <= paddle.x + paddle.w + ball.r * 0.6) {
      const hit = clamp((ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2), -1, 1);
      const angle = hit * Math.PI * 0.36;
      ball.vx = speed * Math.sin(angle);
      ball.vy = -speed * Math.cos(angle);
      ball.y = paddle.y - ball.r;
    }

    // bricks: nearest overlapping brick this step
    let target = null, best = Infinity, tcx = 0, tcy = 0;
    for (let i = 0; i < bricks.length; i++) {
      const b = bricks[i];
      if (!b.alive) continue;
      const cx = clamp(ball.x, b.x, b.x + b.w);
      const cy = clamp(ball.y, b.y, b.y + b.h);
      const dx = ball.x - cx, dy = ball.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 <= ball.r * ball.r && d2 < best) { best = d2; target = b; tcx = cx; tcy = cy; }
    }
    if (target) {
      target.alive = false;
      target.hitAt = now;
      remaining -= 1;
      score += 10;
      speed = Math.min(MAX_SPEED, speed + SPEED_STEP);
      const dx = ball.x - tcx, dy = ball.y - tcy;
      const adx = Math.abs(dx), ady = Math.abs(dy);
      if (adx === 0 && ady === 0) {
        ball.vy = -ball.vy;
      } else {
        if (adx >= ady) ball.vx = (dx > 0 ? 1 : -1) * Math.abs(ball.vx);
        if (ady >= adx) ball.vy = (dy > 0 ? 1 : -1) * Math.abs(ball.vy);
        const d = Math.sqrt(dx * dx + dy * dy);
        ball.x = tcx + (dx / d) * (ball.r + 0.1);
        ball.y = tcy + (dy / d) * (ball.r + 0.1);
      }
      normalize();
      updateHud();
      if (remaining <= 0) { finish('won'); return; }
    }

    if (ball.y - ball.r > H) loseBall();
  }

  function update(dt, now) {
    if (state === 'serve' || state === 'playing') {
      const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (dir) { paddle.x += dir * PADDLE_SPEED * dt; clampPaddle(); }
    }
    if (state === 'serve') { placeBall(); return; }
    if (state !== 'playing') return;
    const travel = Math.hypot(ball.vx, ball.vy) * dt;
    const steps = Math.max(1, Math.ceil(travel / 4));
    for (let i = 0; i < steps && state === 'playing'; i++) step(dt / steps, now);
  }

  // ---- Drawing ----
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function paintBrick(b, alpha, scale) {
    const w = b.w * scale, h = b.h * scale;
    const x = b.x + (b.w - w) / 2, y = b.y + (b.h - h) / 2;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ded9cb';
    roundRect(x, y, w, h, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.3)';
    roundRect(x + 5 * scale, y + 5 * scale, w - 10 * scale, 3, 1.5);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function draw(now) {
    ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < bricks.length; i++) {
      const b = bricks[i];
      if (b.alive) paintBrick(b, 1, 1);
      else if (b.hitAt) {
        const age = now - b.hitAt;
        if (age >= 0 && age < BRICK_FADE_MS) {
          const t = age / BRICK_FADE_MS;
          paintBrick(b, 1 - t, 1 - 0.35 * t);
        }
      }
    }

    ctx.save();
    ctx.shadowColor = 'rgba(255,255,255,.14)';
    ctx.shadowBlur = 20;
    ctx.fillStyle = '#e9e6dd';
    roundRect(paddle.x, paddle.y, paddle.w, paddle.h, paddle.h / 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.shadowColor = 'rgba(255,255,255,.55)';
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#f1efe8';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---- Loop (runs only while the game is on screen) ----
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(Math.max((now - last) / 1000, 0), 1 / 30) : 0;
    last = now;
    update(dt, now);
    draw(now);
  }
  function startLoop() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  // ---- Input ----
  function toLogicalX(clientX) {
    const r = canvas.getBoundingClientRect();
    return (clientX - r.left) * W / (r.width || W);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (state === 'serve' || state === 'playing') setPaddleCenter(toLogicalX(e.clientX));
  });
  canvas.addEventListener('pointermove', (e) => {
    if (state === 'serve' || state === 'playing') setPaddleCenter(toLogicalX(e.clientX));
  });
  // Mouse keeps steering even when the pointer drifts off the canvas edges mid-rally.
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && state === 'playing') setPaddleCenter(toLogicalX(e.clientX));
  });
  canvas.addEventListener('pointerup', (e) => {
    // Touch: drag to position, lift to launch.
    if (e.pointerType === 'touch' && state === 'serve') launch();
  });
  canvas.addEventListener('click', () => {
    if (state === 'serve') launch();
    else if (state === 'paused') resume();
    else if (state === 'won' || state === 'lost') restart();
  });

  action.addEventListener('click', () => {
    if (state === 'serve') launch();
    else if (state === 'paused') resume();
    else if (state === 'won' || state === 'lost') restart();
    canvas.focus({ preventScroll: true });
  });

  window.addEventListener('keydown', (e) => {
    const k = e.key;
    const live = state === 'playing' || (state === 'serve' && document.activeElement === canvas);
    if (live && (k === 'ArrowLeft' || k === 'a' || k === 'A')) { keys.left = true; e.preventDefault(); }
    else if (live && (k === 'ArrowRight' || k === 'd' || k === 'D')) { keys.right = true; e.preventDefault(); }
    else if ((k === ' ' || k === 'Spacebar') && e.target === canvas) {
      e.preventDefault();
      if (state === 'serve') launch();
      else if (state === 'playing') pause();
      else if (state === 'paused') resume();
      else restart();
    }
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = false;
    if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
  });
  window.addEventListener('blur', () => { keys.left = keys.right = false; pause(); });

  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  // Pause and stop animating when the game scrolls out of view.
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) { if (state === 'serve' || state === 'playing') startLoop(); }
        else { pause(); stopLoop(); }
      });
    }, { threshold: 0.15 }).observe(board);
  }

  // Keep the canvas sharp when its size changes.
  if ('ResizeObserver' in window) new ResizeObserver(() => { resizeCanvas(); draw(0); }).observe(canvas);
  else window.addEventListener('resize', () => { resizeCanvas(); draw(0); });
  if (compactQuery.addEventListener) compactQuery.addEventListener('change', applyLayout);

  // ---- Init ----
  buildBricks();
  updateHud();
  applyLayout();
  serveBall();
  draw(0);
  startLoop(); // idle in 'serve' so the paddle follows input; the observer stops it when off-screen
})();
