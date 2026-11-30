import { MAZE, COLS, ROWS, TILE, TUNNEL_ROW, baseTile, renderMaze } from './maze.js';
import { buildPizzaFrames, buildToppingFrames, buildStatic, TOPPINGS, BONUSES } from './sprites.js';

export const W = 224;
export const H = 288;
const MAZE_Y = 24; // 3 HUD rows on top
const STEP = 1 / 60;
const BASE_SPEED = 1.26; // px per tick at "100%"
const FONT = '"Press Start 2P", monospace';

const DIRS = {
  up: { x: 0, y: -1 },
  left: { x: -1, y: 0 },
  down: { x: 0, y: 1 },
  right: { x: 1, y: 0 },
};
const ORDER = ['up', 'left', 'down', 'right'];
const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };

const HOUSE_X = 112; // x between tiles 13 and 14
const HOUSE_EXIT_Y = 11 * TILE + 4; // just above the door
const HOUSE_MID_Y = 14 * TILE + 4;
const HOUSE_SLOTS = [HOUSE_X, 94, 106, 118, 130]; // x start for each topping
const SCATTER = [
  [25, -3],
  [2, -3],
  [27, 32],
  [0, 32],
  [13, 34],
];
const MODE_TABLE = [7, 20, 7, 20, 5, 20, 5, Infinity]; // scatter/chase alternation (seconds)

const isCenter = (v) => {
  const m = (((v - 4) % 8) + 8) % 8;
  return m < 1e-4 || m > 8 - 1e-4;
};
const snap = (v) => Math.round((v - 4) / 8) * 8 + 4;
const tileOf = (v) => Math.floor(v / TILE);

function levelSpec(level) {
  const L = level;
  const t = L === 1 ? 0 : L <= 4 ? 1 : 2;
  return {
    pac: [0.8, 0.9, 1.0][t] * BASE_SPEED,
    pacFright: [0.9, 0.95, 1.0][t] * BASE_SPEED,
    ghost: [0.75, 0.85, 0.95][t] * BASE_SPEED,
    ghostFright: [0.5, 0.55, 0.6][t] * BASE_SPEED,
    tunnel: [0.4, 0.45, 0.5][t] * BASE_SPEED,
    fright: [6, 5, 4, 3, 2, 5, 2, 2, 1, 5, 2, 1, 1, 3, 1, 1, 0][Math.min(L - 1, 16)],
    release: [0, 1, 4, 7, 10].map((s) => Math.max(0, s - (L - 1) * 1.2)),
  };
}

export class Game {
  constructor(canvas, audio, onEvent = () => {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = audio;
    this.onEvent = onEvent;
    this.scale = 1;
    this.mazeImg = renderMaze('#2a4cff', '#ffb0d0');
    this.mazeFlash = renderMaze('#ffffff', '#000000');
    this.pizza = buildPizzaFrames();
    this.toppingSprites = buildToppingFrames();
    this.statics = buildStatic();
    this.high = 0;
    try {
      this.high = parseInt(localStorage.getItem('pizzaman-high') || '0', 10) || 0;
    } catch {
      /* ignore */
    }
    this.state = 'title';
    this.time = 0;
    this.stateTime = 0;
    this.paused = false;
    this.acc = 0;
    this.last = 0;
    this.raf = 0;
    this.titleTime = 0;
  }

  /* ---------- lifecycle ---------- */

  start() {
    this.last = performance.now();
    const loop = (now) => {
      this.raf = requestAnimationFrame(loop);
      let dt = (now - this.last) / 1000;
      this.last = now;
      if (dt > 0.1) dt = 0.1;
      if (!this.paused) {
        this.acc += dt;
        while (this.acc >= STEP) {
          this.tick();
          this.acc -= STEP;
        }
      }
      this.render();
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.audio.setLoop('none');
  }

  resize(scale) {
    this.scale = scale;
    this.canvas.width = W * scale;
    this.canvas.height = H * scale;
  }

  setPaused(p) {
    if (this.state === 'title' || this.state === 'gameover') p = false;
    this.paused = p;
    if (p) this.audio.setLoop('none');
    this.onEvent({ type: 'pause', paused: p });
  }

  // Called on tap / Enter
  press() {
    if (this.state === 'title' || (this.state === 'gameover' && this.stateTime > 1.5)) this.newGame();
    else if (this.paused) this.setPaused(false);
  }

  input(dir) {
    if (this.pac) this.pac.next = dir;
  }

  /* ---------- game setup ---------- */

  newGame() {
    this.score = 0;
    this.lives = 3;
    this.level = 1;
    this.extraGiven = false;
    this.levelBonuses = [];
    this.setupLevel();
    this.resetActors();
    const len = this.audio.jingle() || 4;
    this.setState('ready', Math.max(len, 2.2));
    this.onEvent({ type: 'start' });
  }

  setupLevel() {
    this.grid = MAZE.map((r) => r.split(''));
    this.dotsLeft = 0;
    for (const row of this.grid) for (const ch of row) if (ch === '.' || ch === 'o') this.dotsLeft++;
    this.totalDots = this.dotsLeft;
    this.dotsEaten = 0;
    this.spec = levelSpec(this.level);
    this.bonus = null;
    this.bonusSpawned = 0;
    this.levelBonuses.push(Math.min(this.level - 1, BONUSES.length - 1));
    if (this.levelBonuses.length > 7) this.levelBonuses.shift();
  }

  resetActors() {
    this.pac = { x: HOUSE_X, y: 23 * TILE + 4, dir: 'left', next: 'left', face: 'left', moving: true, anim: 0 };
    this.ghosts = TOPPINGS.map((t, i) => ({
      i,
      x: HOUSE_SLOTS[i],
      y: i === 0 ? HOUSE_EXIT_Y : HOUSE_MID_Y,
      dir: i === 0 ? 'left' : i % 2 ? 'up' : 'down',
      state: i === 0 ? 'active' : 'house',
      frightened: false,
      release: this.spec.release[i],
    }));
    this.mode = 'scatter';
    this.modeIdx = 0;
    this.modeTime = 0;
    this.frightTime = 0;
    this.combo = 0;
    this.lifeTime = 0;
    this.popups = [];
    this.freeze = 0;
  }

  setState(s, dur = 0) {
    this.state = s;
    this.stateTime = 0;
    this.stateDur = dur;
  }

  /* ---------- tile helpers ---------- */

  cell(c, r) {
    if (r < 0 || r >= ROWS) return '#';
    if (c < 0 || c >= COLS) return r === TUNNEL_ROW ? ' ' : '#';
    return this.grid[r][c];
  }

  blocked(c, r, allowDoor) {
    const ch = baseTile(c, r);
    if (ch === '#') return true;
    if (ch === '-') return !allowDoor;
    return false;
  }

  /* ---------- update ---------- */

  tick() {
    this.time += STEP;
    this.stateTime += STEP;
    switch (this.state) {
      case 'title':
        this.titleTime += STEP;
        break;
      case 'ready':
        if (this.stateTime >= this.stateDur) this.setState('playing');
        break;
      case 'playing':
        this.tickPlaying();
        break;
      case 'dying':
        this.audio.setLoop('none');
        if (this.stateTime >= 1 && !this.deathSound) {
          this.deathSound = true;
          this.audio.death();
        }
        if (this.stateTime >= 3) {
          this.lives--;
          if (this.lives <= 0) {
            this.setState('gameover');
            this.saveHigh();
            this.onEvent({ type: 'gameover', score: this.score });
          } else {
            this.resetActors();
            this.setState('ready', 2);
          }
        }
        break;
      case 'levelComplete':
        this.audio.setLoop('none');
        if (this.stateTime >= 2.6) {
          this.level++;
          this.setupLevel();
          this.resetActors();
          this.setState('ready', 2);
        }
        break;
      case 'gameover':
        break;
    }
  }

  tickPlaying() {
    for (const p of this.popups) p.t -= STEP;
    this.popups = this.popups.filter((p) => p.t > 0);

    if (this.freeze > 0) {
      this.freeze -= STEP;
      // eyes keep moving during the freeze, like the arcade
      for (const g of this.ghosts) if (g.state === 'eaten' || g.state === 'entering') this.moveGhost(g);
      return;
    }

    this.lifeTime += STEP;

    // scatter / chase timer (paused while frightened)
    if (this.frightTime > 0) {
      this.frightTime -= STEP;
      if (this.frightTime <= 0) {
        this.frightTime = 0;
        for (const g of this.ghosts) g.frightened = false;
      }
    } else {
      this.modeTime += STEP;
      if (this.modeTime >= MODE_TABLE[this.modeIdx]) {
        this.modeTime = 0;
        this.modeIdx++;
        this.mode = this.modeIdx % 2 === 0 ? 'scatter' : 'chase';
        for (const g of this.ghosts) if (g.state === 'active') g.dir = OPP[g.dir];
      }
    }

    this.movePac();
    this.eat();
    if (this.state !== 'playing') return;

    for (const g of this.ghosts) {
      if (g.state === 'house' && this.lifeTime >= g.release) g.state = 'leaving';
      this.moveGhost(g);
    }
    this.collide();

    // bonus item
    if (this.bonus) {
      this.bonus.t -= STEP;
      if (this.bonus.t <= 0) this.bonus = null;
    }

    // sound loop
    if (this.ghosts.some((g) => g.state === 'eaten' || g.state === 'entering')) this.audio.setLoop('eyes');
    else if (this.frightTime > 0) this.audio.setLoop('fright');
    else this.audio.setLoop('siren', Math.round((this.dotsEaten / this.totalDots) * 4) / 4);
  }

  // Generic grid movement: advance `speed` px, calling decide() at each tile center.
  advance(e, speed, decide) {
    let rem = speed;
    let guard = 0;
    while (rem > 1e-6 && guard++ < 6) {
      if (isCenter(e.x) && isCenter(e.y)) {
        e.x = snap(e.x);
        e.y = snap(e.y);
        if (!decide()) return false;
      }
      const d = DIRS[e.dir];
      const c = d.x ? e.x : e.y;
      const s = d.x || d.y;
      let next;
      if (s > 0) next = Math.floor((c - 4) / 8) * 8 + 12;
      else next = Math.ceil((c - 4) / 8) * 8 - 4;
      const dist = Math.abs(next - c);
      const step = Math.min(rem, dist);
      e.x += d.x * step;
      e.y += d.y * step;
      rem -= step;
      if (Math.abs(e.x - snap(e.x)) < 1e-4) e.x = snap(e.x);
      if (Math.abs(e.y - snap(e.y)) < 1e-4) e.y = snap(e.y);
      // tunnel wrap
      if (e.x <= -12) e.x += 248;
      else if (e.x >= 236) e.x -= 248;
    }
    return true;
  }

  movePac() {
    const p = this.pac;
    // instant reverse
    if (p.next && p.next === OPP[p.dir]) {
      p.dir = p.next;
      p.face = p.dir;
      p.moving = true;
    }
    const speed = this.frightTime > 0 ? this.spec.pacFright : this.spec.pac;
    const moved = this.advance(p, speed, () => {
      const c = tileOf(p.x);
      const r = tileOf(p.y);
      if (p.next && !this.blocked(c + DIRS[p.next].x, r + DIRS[p.next].y, false)) p.dir = p.next;
      if (this.blocked(c + DIRS[p.dir].x, r + DIRS[p.dir].y, false)) {
        p.moving = false;
        return false;
      }
      p.moving = true;
      p.face = p.dir;
      return true;
    });
    if (moved && p.moving) p.anim += speed;
  }

  eat() {
    const p = this.pac;
    const c = tileOf(p.x);
    const r = tileOf(p.y);
    const ch = this.cell(c, r);
    if (ch === '.' || ch === 'o') {
      this.grid[r][c] = ' ';
      this.dotsLeft--;
      this.dotsEaten++;
      if (ch === '.') {
        this.addScore(10);
        this.audio.chomp();
      } else {
        this.addScore(50);
        this.audio.power();
        this.frighten();
      }
      if (this.dotsEaten === 70 || this.dotsEaten === 170) {
        const idx = Math.min(this.level - 1, BONUSES.length - 1);
        this.bonus = { idx, t: 9.5 };
      }
      if (this.dotsLeft === 0) {
        this.audio.setLoop('none');
        this.audio.levelUp();
        this.setState('levelComplete');
        return;
      }
    }
    if (this.bonus && Math.abs(p.x - HOUSE_X) < 6 && Math.abs(p.y - (17 * TILE + 4)) < 6) {
      const pts = BONUSES[this.bonus.idx].points;
      this.addScore(pts);
      this.popups.push({ x: HOUSE_X, y: 17 * TILE + 4, text: String(pts), t: 2, color: '#ffb0d0' });
      this.bonus = null;
      this.audio.bonus();
    }
  }

  frighten() {
    this.combo = 0;
    for (const g of this.ghosts) {
      if (g.state === 'active') g.dir = OPP[g.dir];
      if (this.spec.fright > 0 && g.state !== 'eaten' && g.state !== 'entering') g.frightened = true;
    }
    this.frightTime = this.spec.fright;
  }

  addScore(n) {
    const before = this.score;
    this.score += n;
    if (!this.extraGiven && before < 10000 && this.score >= 10000) {
      this.extraGiven = true;
      this.lives++;
      this.audio.extraLife();
    }
    if (this.score > this.high) this.high = this.score;
  }

  saveHigh() {
    try {
      localStorage.setItem('pizzaman-high', String(this.high));
    } catch {
      /* ignore */
    }
  }

  ghostTarget(g) {
    const p = this.pac;
    const pc = tileOf(p.x);
    const pr = tileOf(p.y);
    if (g.state === 'eaten') return [13, 11];
    if (this.mode === 'scatter' && !(g.i === 0 && this.dotsLeft <= 20)) return SCATTER[g.i];
    const fd = DIRS[p.face];
    switch (g.i) {
      case 0: // Pepperoni: straight for you
        return [pc, pr];
      case 1: // Olive: ambushes 4 tiles ahead
        return [pc + fd.x * 4, pr + fd.y * 4];
      case 2: {
        // Mushroom: pincer with Pepperoni
        const b = this.ghosts[0];
        const ax = pc + fd.x * 2;
        const ay = pr + fd.y * 2;
        return [ax * 2 - tileOf(b.x), ay * 2 - tileOf(b.y)];
      }
      case 3: {
        // Anchovy: chases when far, retreats when close
        const dx = tileOf(g.x) - pc;
        const dy = tileOf(g.y) - pr;
        return dx * dx + dy * dy > 64 ? [pc, pr] : SCATTER[3];
      }
      case 4: // Pineapple: sneaks up from behind
      default:
        return [pc - fd.x * 3, pr - fd.y * 3];
    }
  }

  moveGhost(g) {
    const sp = this.spec;
    if (g.state === 'house') {
      const s = 0.5;
      g.y += g.dir === 'up' ? -s : s;
      if (g.y <= HOUSE_MID_Y - 4) g.dir = 'down';
      if (g.y >= HOUSE_MID_Y + 4) g.dir = 'up';
      return;
    }
    if (g.state === 'leaving') {
      const s = 0.6;
      if (Math.abs(g.x - HOUSE_X) > s) {
        g.x += g.x < HOUSE_X ? s : -s;
        g.dir = g.x < HOUSE_X ? 'right' : 'left';
      } else {
        g.x = HOUSE_X;
        g.y -= s;
        g.dir = 'up';
        if (g.y <= HOUSE_EXIT_Y) {
          g.y = HOUSE_EXIT_Y;
          g.state = 'active';
          g.dir = 'left';
        }
      }
      return;
    }
    if (g.state === 'entering') {
      const s = 1.6;
      if (Math.abs(g.x - HOUSE_X) > s) {
        g.x += g.x < HOUSE_X ? s : -s;
      } else {
        g.x = HOUSE_X;
        g.y += s;
        g.dir = 'down';
        if (g.y >= HOUSE_MID_Y) {
          g.y = HOUSE_MID_Y;
          g.state = 'leaving';
        }
      }
      return;
    }

    let speed;
    const r = tileOf(g.y);
    const c = tileOf(g.x);
    if (g.state === 'eaten') speed = 2.4;
    else if (r === TUNNEL_ROW && (c <= 5 || c >= 22)) speed = sp.tunnel;
    else if (g.frightened) speed = sp.ghostFright;
    else {
      speed = sp.ghost;
      if (g.i === 0 && this.dotsLeft <= 20) speed += 0.1 * BASE_SPEED;
      else if (g.i === 0 && this.dotsLeft <= 40) speed += 0.05 * BASE_SPEED;
    }

    this.advance(g, speed, () => {
      const gc = tileOf(g.x);
      const gr = tileOf(g.y);
      if (g.state === 'eaten' && gr === 11 && (gc === 13 || gc === 14)) {
        g.state = 'entering';
        return false;
      }
      const opts = ORDER.filter(
        (d) => d !== OPP[g.dir] && !this.blocked(gc + DIRS[d].x, gr + DIRS[d].y, false)
      );
      if (opts.length === 0) {
        g.dir = OPP[g.dir];
        return true;
      }
      if (g.frightened) {
        g.dir = opts[Math.floor(Math.random() * opts.length)];
        return true;
      }
      const [tx, ty] = this.ghostTarget(g);
      let best = opts[0];
      let bd = Infinity;
      for (const d of opts) {
        const nx = gc + DIRS[d].x - tx;
        const ny = gr + DIRS[d].y - ty;
        const dd = nx * nx + ny * ny;
        if (dd < bd) {
          bd = dd;
          best = d;
        }
      }
      g.dir = best;
      return true;
    });
  }

  collide() {
    const p = this.pac;
    for (const g of this.ghosts) {
      if (g.state !== 'active') continue;
      if (Math.abs(g.x - p.x) < 6 && Math.abs(g.y - p.y) < 6) {
        if (g.frightened) {
          g.frightened = false;
          g.state = 'eaten';
          const pts = 200 * Math.pow(2, this.combo);
          this.combo++;
          this.addScore(pts);
          this.popups.push({ x: g.x, y: g.y, text: String(pts), t: 1, color: '#30e8ff', ghost: g });
          this.freeze = 0.9;
          this.audio.eatTopping();
        } else {
          this.deathSound = false;
          this.setState('dying');
          this.audio.setLoop('none');
          this.saveHigh();
          return;
        }
      }
    }
  }

  /* ---------- render ---------- */

  render() {
    const ctx = this.ctx;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'top';

    if (this.state === 'title') {
      this.renderTitle();
      return;
    }

    this.renderHud();

    // maze
    let mz = this.mazeImg;
    if (this.state === 'levelComplete' && this.stateTime > 0.8) {
      mz = Math.floor(this.stateTime * 4) % 2 ? this.mazeFlash : this.mazeImg;
    }
    ctx.drawImage(mz, 0, MAZE_Y);

    // crumbs and tomatoes
    const blinkOn = this.state !== 'playing' || Math.floor(this.time * 5) % 2 === 0;
    ctx.fillStyle = '#ffe2a8';
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = this.grid[r][c];
        if (ch === '.') ctx.fillRect(c * 8 + 3, MAZE_Y + r * 8 + 3, 2, 2);
        else if (ch === 'o' && blinkOn) ctx.drawImage(this.statics.tomato, c * 8, MAZE_Y + r * 8);
      }
    }

    if (this.bonus) {
      const img = this.statics.bonuses[this.bonus.idx % 4];
      ctx.drawImage(img, HOUSE_X - 6, MAZE_Y + 17 * 8 + 4 - 6);
    }

    const hideActors = this.state === 'levelComplete' && this.stateTime > 0.8;
    const showGhosts = !hideActors && !(this.state === 'dying' && this.stateTime > 1) && this.state !== 'gameover';
    if (showGhosts) for (const g of this.ghosts) this.drawGhost(g);

    if (!hideActors && this.state !== 'gameover') this.drawPac();

    for (const p of this.popups) {
      this.text(p.text, p.x, MAZE_Y + p.y - 4, p.color, 'center', 6);
    }

    if (this.state === 'ready') this.text('READY!', 112, MAZE_Y + 17 * 8, '#ffe600', 'center');
    if (this.state === 'gameover') {
      this.text('GAME  OVER', 112, MAZE_Y + 17 * 8, '#ff2020', 'center');
      if (this.stateTime > 1.5 && Math.floor(this.time * 2) % 2 === 0)
        this.text('TAP TO PLAY', 112, MAZE_Y + 20 * 8 - 2, '#ffffff', 'center');
    }
    if (this.paused) {
      this.text('PAUSED', 112, MAZE_Y + 17 * 8, '#ffffff', 'center');
    }

    // bottom HUD: lives as pizza slices, level bonus items
    const livesShown = this.lives - 1;
    for (let i = 0; i < Math.min(livesShown, 6); i++) ctx.drawImage(this.statics.slice, 16 + i * 16, H - 14);
    this.levelBonuses.forEach((b, i) => {
      ctx.drawImage(this.statics.bonuses[b % 4], W - 28 - i * 16, H - 14);
    });
  }

  text(str, x, y, color, align = 'left', size = 8) {
    const ctx = this.ctx;
    ctx.font = `${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(str, x, y);
    ctx.textAlign = 'left';
  }

  renderHud() {
    if (Math.floor(this.time * 3) % 2 === 0 || this.state !== 'playing') this.text('1UP', 24, 0, '#ffffff');
    this.text('HIGH SCORE', 112, 0, '#ffffff', 'center');
    this.text(String(this.score || '00'), 56, 9, '#ffffff', 'right');
    if (this.high) this.text(String(this.high), 152, 9, '#ffffff', 'right');
    this.text(`L${this.level}`, 216, 9, '#ffb0d0', 'right');
  }

  drawPac() {
    const p = this.pac;
    const ctx = this.ctx;
    const x = Math.round(p.x) - 6;
    const y = Math.round(p.y) + MAZE_Y - 6;
    if (this.state === 'dying') {
      if (this.stateTime < 1) {
        ctx.drawImage(this.pizza.frames[p.face][0], x, y);
        return;
      }
      const t = (this.stateTime - 1) / 1.4;
      if (t < 1) {
        const f = Math.min(this.pizza.death.length - 1, Math.floor(t * this.pizza.death.length));
        ctx.drawImage(this.pizza.death[f], x, y);
      } else if (t < 1.25) {
        // little crumb burst
        ctx.fillStyle = '#ffd23c';
        const k = 3 + (t - 1) * 20;
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          ctx.fillRect(Math.round(p.x + Math.cos(ang) * k) - 1, Math.round(p.y + MAZE_Y + Math.sin(ang) * k) - 1, 2, 2);
        }
      }
      return;
    }
    let frame = 0;
    if (this.state === 'playing' || this.state === 'levelComplete') frame = Math.floor(p.anim / 3) % 4;
    if (this.state === 'ready' || this.state === 'levelComplete') frame = 0;
    ctx.drawImage(this.pizza.frames[p.face][frame], x, y);
  }

  drawGhost(g) {
    const ctx = this.ctx;
    // hidden while its score popup is showing
    if (this.freeze > 0 && this.popups.some((p) => p.ghost === g)) return;
    const spr = this.toppingSprites[g.i];
    const f = Math.floor(this.time * 8) % 2;
    let img;
    if (g.state === 'eaten' || g.state === 'entering') img = spr.eyes[g.dir];
    else if (g.frightened) {
      const flashing = this.frightTime < 2 && Math.floor(this.frightTime * 5) % 2 === 0;
      img = flashing ? spr.flash[f] : spr.fright[f];
    } else img = spr.normal[g.dir][f];
    ctx.drawImage(img, Math.round(g.x) - 7, Math.round(g.y) + MAZE_Y - 7);
  }

  renderTitle() {
    const ctx = this.ctx;
    const t = this.titleTime;
    this.text('HIGH SCORE', 112, 0, '#ffffff', 'center');
    if (this.high) this.text(String(this.high), 112, 9, '#ffffff', 'center');

    // logo
    this.text('PIZZA-MAN', 112, 30, '#ffd23c', 'center', 16);
    ctx.drawImage(this.pizza.frames.right[Math.floor(t * 8) % 4], 105, 52);

    this.text('INGREDIENT / NICKNAME', 112, 76, '#ffffff', 'center');
    TOPPINGS.forEach((tp, i) => {
      const appear = 0.6 + i * 0.7;
      if (t < appear) return;
      const y = 92 + i * 20;
      ctx.drawImage(this.toppingSprites[i].normal.right[Math.floor(t * 6) % 2], 14, y - 3);
      if (t > appear + 0.35) this.text(tp.name, 36, y, tp.color);
      if (t > appear + 0.6) this.text(tp.nick, 214, y, tp.color, 'right');
    });

    if (t > 4.2) {
      ctx.fillStyle = '#ffe2a8';
      ctx.fillRect(83, 198, 2, 2);
      this.text('10 PTS', 92, 195, '#ffffff');
      ctx.drawImage(this.statics.tomato, 80, 208);
      this.text('50 PTS', 92, 209, '#ffffff');
    }

    // chase across the bottom
    const cycle = (t % 8) / 8;
    const cx = -20 + cycle * 270;
    const scared = cycle > 0.5;
    const py = 238;
    if (!scared) {
      ctx.drawImage(this.pizza.frames.right[Math.floor(t * 10) % 4], Math.round(cx), py);
      TOPPINGS.forEach((_, i) => {
        ctx.drawImage(this.toppingSprites[i].normal.right[Math.floor(t * 8) % 2], Math.round(cx - 20 - i * 16), py - 1);
      });
    } else {
      const bx = 250 - (cycle - 0.5) * 2 * 290;
      TOPPINGS.forEach((_, i) => {
        ctx.drawImage(this.toppingSprites[i].fright[Math.floor(t * 8) % 2], Math.round(bx + i * 16), py - 1);
      });
      ctx.drawImage(this.pizza.frames.left[Math.floor(t * 10) % 4], Math.round(bx - 24), py);
    }

    if (Math.floor(t * 2) % 2 === 0) this.text('TAP TO START', 112, 262, '#ffffff', 'center');
    this.text('SWIPE OR USE THE PAD', 112, 278, '#ffb0d0', 'center', 6);
  }
}
