// Cyberpunk Dog Contribution Eater Game Engine
class DogSnakeGame {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');

    // Grid configuration
    this.cols = 36;
    this.rows = 14;
    this.cellSize = 18;
    this.gap = 4;
    this.offsetX = 0;
    this.offsetY = 0;

    // Game state
    this.dog = [];
    this.direction = { x: 1, y: 0 };
    this.nextDirection = { x: 1, y: 0 };
    this.commitSquares = new Map(); // key "x,y" => { level, score, isBone }
    this.score = 0;
    this.highScore = parseInt(localStorage.getItem('dog_game_high_score') || '0', 10);
    this.combo = 1;
    this.chompedCount = 0;
    this.isPaused = false;
    this.isGameOver = false;
    this.speed = 110; // ms per tick
    this.lastTick = 0;
    this.particles = [];
    this.popups = [];
    this.wagAngle = 0;

    this.initCanvas();
    this.resetGame();
    this.bindEvents();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  initCanvas() {
    // High DPI Canvas Scaling
    const dpr = window.devicePixelRatio || 1;
    const totalW = this.cols * (this.cellSize + this.gap) + this.gap;
    const totalH = this.rows * (this.cellSize + this.gap) + this.gap;

    this.canvas.width = totalW * dpr;
    this.canvas.height = totalH * dpr;
    this.canvas.style.width = `${totalW}px`;
    this.canvas.style.height = `${totalH}px`;
    this.ctx.scale(dpr, dpr);
  }

  resetGame() {
    this.score = 0;
    this.combo = 1;
    this.chompedCount = 0;
    this.isGameOver = false;
    this.direction = { x: 1, y: 0 };
    this.nextDirection = { x: 1, y: 0 };

    // Initial Dog Body (Head + 3 trailing body segments)
    const startX = 6;
    const startY = 7;
    this.dog = [
      { x: startX, y: startY },
      { x: startX - 1, y: startY },
      { x: startX - 2, y: startY },
      { x: startX - 3, y: startY }
    ];

    this.generateContributionGrid();
    this.updateUI();
  }

  generateContributionGrid() {
    this.commitSquares.clear();
    // Populate with realistic GitHub contribution distribution
    for (let c = 0; c < this.cols; c++) {
      for (let r = 0; r < this.rows; r++) {
        const rand = Math.random();
        if (rand < 0.35) {
          // Inactive / No commits
          continue;
        }

        let level = 1;
        let pts = 5;
        if (rand > 0.88) {
          level = 4; // High commits (#39d353)
          pts = 40;
        } else if (rand > 0.70) {
          level = 3; // #26a641
          pts = 25;
        } else if (rand > 0.50) {
          level = 2; // #006d32
          pts = 15;
        }

        // Leave starting area clear for dog
        if (c < 8 && r >= 5 && r <= 9) continue;

        this.commitSquares.set(`${c},${r}`, {
          x: c,
          y: r,
          level: level,
          score: pts,
          isBone: Math.random() < 0.04
        });
      }
    }
  }

  spawnSingleCommit() {
    let attempts = 0;
    while (attempts < 50) {
      const rx = Math.floor(Math.random() * this.cols);
      const ry = Math.floor(Math.random() * this.rows);
      const key = `${rx},${ry}`;
      const onDog = this.dog.some(seg => seg.x === rx && seg.y === ry);

      if (!onDog && !this.commitSquares.has(key)) {
        const isBone = Math.random() < 0.08;
        const level = isBone ? 5 : Math.floor(Math.random() * 4) + 1;
        const pts = isBone ? 100 : level * 10;
        this.commitSquares.set(key, { x: rx, y: ry, level, score: pts, isBone });
        break;
      }
      attempts++;
    }
  }

  bindEvents() {
    window.addEventListener('keydown', (e) => {
      switch (e.key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
          if (this.direction.y === 0) this.nextDirection = { x: 0, y: -1 };
          e.preventDefault();
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          if (this.direction.y === 0) this.nextDirection = { x: 0, y: 1 };
          e.preventDefault();
          break;
        case 'ArrowLeft':
        case 'a':
        case 'A':
          if (this.direction.x === 0) this.nextDirection = { x: -1, y: 0 };
          e.preventDefault();
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          if (this.direction.x === 0) this.nextDirection = { x: 1, y: 0 };
          e.preventDefault();
          break;
        case ' ':
          this.togglePause();
          e.preventDefault();
          break;
      }
    });

    // Touch D-Pad buttons if present
    const btnUp = document.getElementById('btnUp');
    const btnDown = document.getElementById('btnDown');
    const btnLeft = document.getElementById('btnLeft');
    const btnRight = document.getElementById('btnRight');
    const btnRestart = document.getElementById('btnRestart');
    const btnPause = document.getElementById('btnPause');

    if (btnUp) btnUp.addEventListener('click', () => { if (this.direction.y === 0) this.nextDirection = { x: 0, y: -1 }; });
    if (btnDown) btnDown.addEventListener('click', () => { if (this.direction.y === 0) this.nextDirection = { x: 0, y: 1 }; });
    if (btnLeft) btnLeft.addEventListener('click', () => { if (this.direction.x === 0) this.nextDirection = { x: -1, y: 0 }; });
    if (btnRight) btnRight.addEventListener('click', () => { if (this.direction.x === 0) this.nextDirection = { x: 1, y: 0 }; });
    if (btnRestart) btnRestart.addEventListener('click', () => this.resetGame());
    if (btnPause) btnPause.addEventListener('click', () => this.togglePause());
  }

  togglePause() {
    this.isPaused = !this.isPaused;
    const btnPause = document.getElementById('btnPause');
    if (btnPause) {
      btnPause.textContent = this.isPaused ? '▶ Resume' : '⏸ Pause';
    }
  }

  setSpeed(speedVal) {
    this.speed = speedVal;
  }

  update(timestamp) {
    if (this.isPaused || this.isGameOver) return;

    if (timestamp - this.lastTick > this.speed) {
      this.lastTick = timestamp;
      this.tick();
    }

    // Update animations (particles, popups, tail wagging)
    this.wagAngle = Math.sin(timestamp * 0.015) * 0.4;

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.04;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.y -= 0.6;
      pop.life -= 0.03;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
  }

  tick() {
    this.direction = { ...this.nextDirection };
    const head = this.dog[0];

    // Screen Wrap mechanics for maximum fun
    let newX = (head.x + this.direction.x + this.cols) % this.cols;
    let newY = (head.y + this.direction.y + this.rows) % this.rows;

    const newHead = { x: newX, y: newY };

    // Self-collision check (can be disabled or soft penalty for arcade mode)
    const hitSelf = this.dog.some((seg, idx) => idx > 0 && seg.x === newHead.x && seg.y === newHead.y);
    if (hitSelf) {
      // Instead of brutal game over, trim body slightly and play alert
      if (this.dog.length > 5) {
        this.dog.splice(this.dog.length - 2, 2);
        this.combo = 1;
        this.createSparks(newHead.x, newHead.y, '#ef4444');
      }
    }

    this.dog.unshift(newHead);

    // Check if food eaten
    const key = `${newHead.x},${newHead.y}`;
    if (this.commitSquares.has(key)) {
      const item = this.commitSquares.get(key);
      this.commitSquares.delete(key);

      const earned = item.score * this.combo;
      this.score += earned;
      this.chompedCount++;
      if (this.score > this.highScore) {
        this.highScore = this.score;
        localStorage.setItem('dog_game_high_score', this.highScore.toString());
      }

      // SFX & Feedback
      if (item.isBone) {
        if (window.soundFX) window.soundFX.playBark();
        this.combo = Math.min(this.combo + 1, 8);
        this.createSparks(newHead.x, newHead.y, '#f59e0b', 18);
        this.addPopup(newHead.x, newHead.y, `🦴 BONE BONUS! +${earned}`, '#f59e0b');
      } else {
        if (window.soundFX) window.soundFX.playChomp();
        this.createSparks(newHead.x, newHead.y, '#39d353', 8);
        this.addPopup(newHead.x, newHead.y, `+${earned}`, '#39d353');
      }

      // Replenish square
      this.spawnSingleCommit();
      this.updateUI();
    } else {
      // Normal movement: pop tail
      this.dog.pop();
    }
  }

  createSparks(cellX, cellY, color, count = 8) {
    const px = this.gap + cellX * (this.cellSize + this.gap) + this.cellSize / 2;
    const py = this.gap + cellY * (this.cellSize + this.gap) + this.cellSize / 2;

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 2.5 + 0.8;
      this.particles.push({
        x: px,
        y: py,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: color,
        size: Math.random() * 2.5 + 1.5,
        life: 1.0
      });
    }
  }

  addPopup(cellX, cellY, text, color) {
    const px = this.gap + cellX * (this.cellSize + this.gap);
    const py = this.gap + cellY * (this.cellSize + this.gap);
    this.popups.push({ x: px, y: py, text, color, life: 1.0 });
  }

  updateUI() {
    const elScore = document.getElementById('liveScore');
    const elHigh = document.getElementById('highScore');
    const elChomped = document.getElementById('chompedCount');
    const elCombo = document.getElementById('comboMultiplier');

    if (elScore) elScore.textContent = this.score;
    if (elHigh) elHigh.textContent = this.highScore;
    if (elChomped) elChomped.textContent = this.chompedCount;
    if (elCombo) elCombo.textContent = `x${this.combo}`;
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // 1. Draw Background Contribution Grid
    for (let c = 0; c < this.cols; c++) {
      for (let r = 0; r < this.rows; r++) {
        const x = this.gap + c * (this.cellSize + this.gap);
        const y = this.gap + r * (this.cellSize + this.gap);
        const key = `${c},${r}`;

        if (this.commitSquares.has(key)) {
          const item = this.commitSquares.get(key);
          if (item.isBone) {
            // Golden Bone Item
            ctx.fillStyle = '#f59e0b';
            this.drawRoundedRect(ctx, x, y, this.cellSize, this.cellSize, 4);
            ctx.fillStyle = '#ffffff';
            ctx.font = '10px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🦴', x + this.cellSize / 2, y + this.cellSize / 2);
          } else {
            // Contribution Square Colors
            const colors = ['#161b22', '#0e4429', '#006d32', '#26a641', '#39d353'];
            ctx.fillStyle = colors[item.level] || '#26a641';
            this.drawRoundedRect(ctx, x, y, this.cellSize, this.cellSize, 3);
          }
        } else {
          // Empty inactive square
          ctx.fillStyle = '#161b22';
          this.drawRoundedRect(ctx, x, y, this.cellSize, this.cellSize, 3);
        }
      }
    }

    // 2. Draw Dog Snake Body
    for (let i = this.dog.length - 1; i >= 1; i--) {
      const seg = this.dog[i];
      const x = this.gap + seg.x * (this.cellSize + this.gap);
      const y = this.gap + seg.y * (this.cellSize + this.gap);

      // Fluffy Corgi Body Segment with Cyber Trim
      ctx.fillStyle = i % 2 === 0 ? '#f59e0b' : '#fbbf24';
      this.drawRoundedRect(ctx, x + 1, y + 1, this.cellSize - 2, this.cellSize - 2, 6);

      // Cyber Neon spine dots
      ctx.fillStyle = '#00f0ff';
      ctx.beginPath();
      ctx.arc(x + this.cellSize / 2, y + this.cellSize / 2, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Draw Dog Head
    if (this.dog.length > 0) {
      const head = this.dog[0];
      const hx = this.gap + head.x * (this.cellSize + this.gap);
      const hy = this.gap + head.y * (this.cellSize + this.gap);

      ctx.save();
      ctx.translate(hx + this.cellSize / 2, hy + this.cellSize / 2);

      // Rotate head based on direction
      let angle = 0;
      if (this.direction.x === 1) angle = 0;
      else if (this.direction.x === -1) angle = Math.PI;
      else if (this.direction.y === 1) angle = Math.PI / 2;
      else if (this.direction.y === -1) angle = -Math.PI / 2;
      ctx.rotate(angle);

      // Head shape (Golden Corgi)
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(-8, -8, 16, 16, 5);
      ctx.fill();

      // Cyber Glowing Collar
      ctx.fillStyle = '#00f0ff';
      ctx.fillRect(-8, -8, 3, 16);

      // Pointy Ears
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.moveTo(-4, -8);
      ctx.lineTo(0, -13);
      ctx.lineTo(4, -8);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(-4, 8);
      ctx.lineTo(0, 13);
      ctx.lineTo(4, 8);
      ctx.fill();

      // Pink Ear Centers
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.moveTo(-2, -8);
      ctx.lineTo(0, -11);
      ctx.lineTo(2, -8);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-2, 8);
      ctx.lineTo(0, 11);
      ctx.lineTo(2, 8);
      ctx.fill();

      // Cute Eyes
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(3, -4, 1.8, 0, Math.PI * 2);
      ctx.arc(3, 4, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Eye catchlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(3.5, -4.5, 0.7, 0, Math.PI * 2);
      ctx.arc(3.5, 3.5, 0.7, 0, Math.PI * 2);
      ctx.fill();

      // Nose / Snout
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(7, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(8.5, 0, 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // 4. Draw Particles
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    // 5. Draw Floating Text Popups
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    for (const pop of this.popups) {
      ctx.fillStyle = pop.color;
      ctx.globalAlpha = Math.max(0, pop.life);
      ctx.fillText(pop.text, pop.x + this.cellSize / 2, pop.y);
    }
    ctx.globalAlpha = 1.0;
  }

  drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }

  loop(timestamp) {
    this.update(timestamp);
    this.render();
    requestAnimationFrame(this.loop);
  }
}

window.DogSnakeGame = DogSnakeGame;

