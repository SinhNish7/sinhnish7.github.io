(() => {
  'use strict';
  const root = document.querySelector('[data-breakout]');
  const canvas = document.getElementById('breakoutCanvas');
  if (!root || !canvas) return;
  const ctx = canvas.getContext('2d');
  const scoreNode = document.getElementById('gameScore');
  const livesNode = document.getElementById('gameLives');
  const overlay = document.getElementById('gameOverlay');
  const replayButton = document.getElementById('gameReplay');
  const W = 960, H = 440;
  const paddle = {w: 132, h: 11, x: W / 2 - 66, y: H - 36, target: W / 2};
  const ball = {x: W / 2, y: H - 58, r: 7, vx: 3.2, vy: -4.25};
  const cols = 12, rows = 5, brickGap = 8, brickLeft = 36, brickTop = 42, brickH = 17;
  const brickW = (W - brickLeft * 2 - brickGap * (cols - 1)) / cols;
  let bricks = [], score = 0, lives = 3, state = 'waiting', frame = 0, lastTime = 0, autoStarted = false, loopId = 0, pointerActive = false;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function seedBricks() {
    bricks = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      bricks.push({x: brickLeft + c * (brickW + brickGap), y: brickTop + r * (brickH + brickGap), w: brickW, h: brickH, alive: true, shade: r});
    }
  }
  function updateHud() {
    if (scoreNode) scoreNode.textContent = String(score).padStart(4, '0');
    if (livesNode) {
      const dots = Array.from(livesNode.querySelectorAll('.life-dot'));
      dots.forEach((dot, index) => dot.classList.toggle('lost', index >= lives));
      livesNode.setAttribute('aria-label', `${lives} balls remaining`);
    }
  }
  function resetBall() { ball.x = W / 2; ball.y = H - 58; ball.vx = (Math.random() > .5 ? 1 : -1) * 3.1; ball.vy = -4.2; paddle.x = W / 2 - paddle.w / 2; paddle.target = W / 2; }
  function resetAll() { score = 0; lives = 3; state = 'running'; seedBricks(); resetBall(); updateHud(); if (overlay) overlay.classList.add('is-hidden'); lastTime = performance.now(); startLoop(); }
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
      const alpha = .42 + (rows - brick.shade) * .095;
      ctx.fillStyle = `rgba(178,211,139,${alpha})`;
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
    let hitBrick = false;
    for (const brick of bricks) {
      if (!brick.alive) continue;
      if (ball.x + ball.r > brick.x && ball.x - ball.r < brick.x + brick.w && ball.y + ball.r > brick.y && ball.y - ball.r < brick.y + brick.h) {
        brick.alive = false; score += 10; updateHud();
        const overlapX = Math.min(ball.x + ball.r - brick.x, brick.x + brick.w - (ball.x - ball.r));
        const overlapY = Math.min(ball.y + ball.r - brick.y, brick.y + brick.h - (ball.y - ball.r));
        if (overlapX < overlapY) ball.vx *= -1; else ball.vy *= -1;
        hitBrick = true; break;
      }
    }
    if (ball.y > H + ball.r) {
      lives -= 1; updateHud();
      if (lives <= 0) { state = 'over'; showOverlay('SYSTEM PAUSED', 'Three runs used. Re-enter when ready.'); draw(); return; }
      resetBall();
    }
    if (bricks.every(brick => !brick.alive)) { state = 'won'; showOverlay('SYSTEM VERIFIED', 'All targets cleared. Run it again?'); draw(); return; }
    draw();
    frame++;
    loopId = requestAnimationFrame(tick);
  }
  function showOverlay(title, message) {
    if (!overlay) return;
    overlay.innerHTML = `<span class="game-overlay-kicker">${title === 'SYSTEM VERIFIED' ? 'VERIFICATION COMPLETE' : 'BUILT ON CURIOSITY'}</span><strong>${title}</strong><span>${message}</span>`;
    overlay.classList.remove('is-hidden');
  }
  function setPointer(clientX) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = W / rect.width;
    paddle.target = (clientX - rect.left) * scaleX;
  }
  canvas.addEventListener('pointermove', event => { pointerActive = true; setPointer(event.clientX); });
  canvas.addEventListener('pointerdown', event => { pointerActive = true; setPointer(event.clientX); canvas.setPointerCapture?.(event.pointerId); });
  canvas.addEventListener('pointerleave', () => { pointerActive = false; });
  window.addEventListener('keydown', event => {
    if (!root.matches(':hover') && !root.contains(document.activeElement)) return;
    if (event.key === 'ArrowLeft') { paddle.target = Math.max(0, paddle.target - 65); event.preventDefault(); }
    if (event.key === 'ArrowRight') { paddle.target = Math.min(W, paddle.target + 65); event.preventDefault(); }
  });
  replayButton?.addEventListener('click', () => { autoStarted = true; resetAll(); });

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
