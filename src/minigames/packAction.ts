import { cabinetImpact } from './cabinetEffects';
import { audioEngine } from '../game/audio';
import { GAME_H, GAME_W, MicrogameAction, MicrogameEngine, MicrogameInputState, MicrogameStatus } from './types';

// 7. NEON VIPER (Snake)
export class CyberSnakeGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;
  private readonly cols = 24;
  private readonly rows = 18;
  private readonly cell = 20;
  private snake: Array<{ x: number; y: number }> = [];
  private dx = 1;
  private dy = 0;
  private nextDx = 1;
  private nextDy = 0;
  private food = { x: 16, y: 9 };
  private bonus: { x: number; y: number; timer: number } | null = null;
  private stepAccum = 0;
  private score = 0;
  private level = 1;
  private isOver = false;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.snake = [
      { x: 10, y: 9 },
      { x: 9, y: 9 },
      { x: 8, y: 9 },
      { x: 7, y: 9 },
    ];
    this.dx = 1;
    this.dy = 0;
    this.nextDx = 1;
    this.nextDy = 0;
    this.stepAccum = 0;
    this.score = 0;
    this.level = 1;
    this.isOver = false;
    this.bonus = null;
    this.spawnFood();
  }

  private spawnFood(): void {
    for (let tries = 0; tries < 80; tries++) {
      const fx = Math.floor(Math.random() * this.cols);
      const fy = Math.floor(Math.random() * this.rows);
      if (!this.snake.some((s) => s.x === fx && s.y === fy)) {
        this.food = { x: fx, y: fy };
        return;
      }
    }
  }

  public onAction(action: MicrogameAction): void {
    if (action === 'left' && this.dx !== 1) {
      this.nextDx = -1;
      this.nextDy = 0;
    } else if (action === 'right' && this.dx !== -1) {
      this.nextDx = 1;
      this.nextDy = 0;
    } else if (action === 'up' && this.dy !== 1) {
      this.nextDx = 0;
      this.nextDy = -1;
    } else if (action === 'down' && this.dy !== -1) {
      this.nextDx = 0;
      this.nextDy = 1;
    }
  }

  public update(dt: number, _input: MicrogameInputState): void {
    if (this.isOver) return;
    if (this.bonus) {
      this.bonus.timer -= dt;
      if (this.bonus.timer <= 0) this.bonus = null;
    }
    const interval = Math.max(0.065, 0.145 - (this.level - 1) * 0.01);
    this.stepAccum += dt;
    if (this.stepAccum < interval) return;
    this.stepAccum = 0;

    this.dx = this.nextDx;
    this.dy = this.nextDy;
    const head = { x: this.snake[0].x + this.dx, y: this.snake[0].y + this.dy };
    if (
      head.x < 0 ||
      head.x >= this.cols ||
      head.y < 0 ||
      head.y >= this.rows ||
      this.snake.some((s) => s.x === head.x && s.y === head.y)
    ) {
      this.isOver = true;
      audioEngine.playSfx('gameOver');
      return;
    }

    this.snake.unshift(head);
    if (head.x === this.food.x && head.y === this.food.y) {
      this.score += 100;
      this.level = 1 + Math.floor(this.snake.length / 6);
      audioEngine.playSfx('chomp');
      this.spawnFood();
      if (!this.bonus && Math.random() < 0.3) {
        this.bonus = {
          x: Math.floor(Math.random() * this.cols),
          y: Math.floor(Math.random() * this.rows),
          timer: 6,
        };
      }
    } else if (this.bonus && head.x === this.bonus.x && head.y === this.bonus.y) {
      this.score += 300;
      this.bonus = null;
      audioEngine.playSfx('powerup');
    } else {
      this.snake.pop();
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#06110d';
    ctx.fillRect(0, 0, GAME_W, GAME_H);
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.09)';
    for (let x = 0; x <= GAME_W; x += this.cell) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, GAME_H);
      ctx.stroke();
    }
    for (let y = 0; y <= GAME_H; y += this.cell) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(GAME_W, y);
      ctx.stroke();
    }

    // Food
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(this.food.x * this.cell + 3, this.food.y * this.cell + 3, this.cell - 6, this.cell - 6);
    if (this.bonus) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(this.bonus.x * this.cell + 10, this.bonus.y * this.cell + 10, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Snake
    this.snake.forEach((seg, i) => {
      ctx.fillStyle = i === 0 ? '#86efac' : i % 2 === 0 ? '#22c55e' : '#16a34a';
      ctx.fillRect(seg.x * this.cell + 2, seg.y * this.cell + 2, this.cell - 4, this.cell - 4);
    });
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.level,
      hudRight: `LEN ${this.snake.length} · SPD ${this.level}`,
      isOver: this.isOver,
      summary: `Grew to length ${this.snake.length} for ${this.score.toLocaleString()} pts.`,
    };
  }
}

// 8. ASTRO DRIFT (360-degree Asteroids)
interface Rock {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  tier: 1 | 2 | 3;
}

export class AstroDriftGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;
  private x = GAME_W / 2;
  private y = GAME_H / 2;
  private vx = 0;
  private vy = 0;
  private angle = -Math.PI / 2;
  private invuln = 0;
  private fireCd = 0;
  private lives = 3;
  private wave = 1;
  private score = 0;
  private isOver = false;
  private rocks: Rock[] = [];
  private shots: Array<{ x: number; y: number; vx: number; vy: number; life: number }> = [];

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.x = GAME_W / 2;
    this.y = GAME_H / 2;
    this.vx = 0;
    this.vy = 0;
    this.angle = -Math.PI / 2;
    this.invuln = 1.5;
    this.fireCd = 0;
    this.lives = 3;
    this.wave = 1;
    this.score = 0;
    this.isOver = false;
    this.shots = [];
    this.spawnWave(1);
  }

  private spawnWave(w: number): void {
    this.rocks = [];
    const count = 4 + Math.min(6, w);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = 120 + Math.random() * 100;
      const spd = 35 + w * 8 + Math.random() * 35;
      this.rocks.push({
        x: (GAME_W / 2 + Math.cos(a) * dist + GAME_W) % GAME_W,
        y: (GAME_H / 2 + Math.sin(a) * dist + GAME_H) % GAME_H,
        vx: Math.cos(a + 1.1) * spd,
        vy: Math.sin(a + 1.1) * spd,
        r: 22,
        tier: 3,
      });
    }
  }

  public onAction(action: MicrogameAction): void {
    if (this.isOver) return;
    if (action === 'fire') this.shoot();
  }

  private shoot(): void {
    if (this.fireCd > 0) return;
    this.fireCd = 0.17;
    audioEngine.playSfx('laser');
    this.shots.push({
      x: this.x + Math.cos(this.angle) * 12,
      y: this.y + Math.sin(this.angle) * 12,
      vx: Math.cos(this.angle) * 340 + this.vx * 0.25,
      vy: Math.sin(this.angle) * 340 + this.vy * 0.25,
      life: 1.15,
    });
  }

  public update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.fireCd > 0) this.fireCd -= dt;

    if (input.left) this.angle -= 3.8 * dt;
    if (input.right) this.angle += 3.8 * dt;
    if (input.up) {
      this.vx += Math.cos(this.angle) * 240 * dt;
      this.vy += Math.sin(this.angle) * 240 * dt;
    }
    if (input.action) this.shoot();

    this.vx *= Math.pow(0.55, dt);
    this.vy *= Math.pow(0.55, dt);
    this.x = (this.x + this.vx * dt + GAME_W) % GAME_W;
    this.y = (this.y + this.vy * dt + GAME_H) % GAME_H;

    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.x = (s.x + s.vx * dt + GAME_W) % GAME_W;
      s.y = (s.y + s.vy * dt + GAME_H) % GAME_H;
      s.life -= dt;
      if (s.life <= 0) {
        this.shots.splice(i, 1);
        continue;
      }
      for (let j = this.rocks.length - 1; j >= 0; j--) {
        const r = this.rocks[j];
        if (Math.hypot(s.x - r.x, s.y - r.y) < r.r + 3) {
          this.shots.splice(i, 1);
          this.rocks.splice(j, 1);
          this.score += r.tier === 3 ? 80 : r.tier === 2 ? 120 : 180;
          cabinetImpact(this, r.x, r.y, '#fbbf24', r.tier === 3 ? 2.1 : 1.2);
          audioEngine.playSfx('explosion');
          if (r.tier > 1) {
            const nt = (r.tier - 1) as 1 | 2;
            const nr = nt === 2 ? 14 : 8;
            for (const dir of [-1, 1]) {
              const a = Math.atan2(r.vy, r.vx) + dir * 0.6;
              const spd = Math.hypot(r.vx, r.vy) * 1.25;
              this.rocks.push({
                x: r.x,
                y: r.y,
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd,
                r: nr,
                tier: nt,
              });
            }
          }
          break;
        }
      }
    }

    for (const r of this.rocks) {
      r.x = (r.x + r.vx * dt + GAME_W) % GAME_W;
      r.y = (r.y + r.vy * dt + GAME_H) % GAME_H;
      if (this.invuln <= 0 && Math.hypot(r.x - this.x, r.y - this.y) < r.r + 9) {
        this.lives -= 1;
        this.invuln = 2.0;
        this.x = GAME_W / 2;
        this.y = GAME_H / 2;
        this.vx = 0;
        this.vy = 0;
        audioEngine.playSfx('explosion');
        if (this.lives <= 0) {
          this.isOver = true;
          audioEngine.playSfx('gameOver');
        }
        return;
      }
    }

    if (this.rocks.length === 0) {
      this.wave += 1;
      this.score += 300;
      audioEngine.playSfx('powerup');
      this.spawnWave(this.wave);
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#040711';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 1.8;
    for (const r of this.rocks) {
      ctx.beginPath();
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const rad = r.r * (k % 2 === 0 ? 1 : 0.78);
        const px = r.x + Math.cos(a) * rad;
        const py = r.y + Math.sin(a) * rad;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }

    ctx.fillStyle = '#fde047';
    for (const s of this.shots) {
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }

    if (!this.isOver && (this.invuln <= 0 || Math.floor(this.invuln * 14) % 2 === 0)) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(-9, -8);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-9, 8);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.wave,
      hudRight: `WAVE ${this.wave} · SHIPS ${this.lives}`,
      isOver: this.isOver,
      summary: `Blasted asteroids to Wave ${this.wave} for ${this.score.toLocaleString()} pts.`,
    };
  }
}

// 9. CROSSWAY RUSH (Frogger-style lane crosser)
interface LaneObj {
  x: number;
  w: number;
}

export class SkyHopperGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;
  private readonly rows = 12;
  private readonly rowH = 30;
  private px = GAME_W / 2;
  private row = 11;
  private highestRow = 11;
  private lives = 3;
  private level = 1;
  private score = 0;
  private isOver = false;
  private docks = [false, false, false, false, false];
  private lanes: Array<{ row: number; kind: 'car' | 'log'; speed: number; color: string; objs: LaneObj[] }> = [];

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.lives = 3;
    this.level = 1;
    this.score = 0;
    this.isOver = false;
    this.docks = [false, false, false, false, false];
    this.buildLanes(1);
    this.respawn();
  }

  private respawn(): void {
    this.px = GAME_W / 2;
    this.row = 11;
    this.highestRow = 11;
  }

  private buildLanes(lv: number): void {
    const mult = 1 + (lv - 1) * 0.16;
    const makeObjs = (count: number, w: number) =>
      Array.from({ length: count }, (_, i) => ({ x: (i * GAME_W) / count, w }));
    this.lanes = [
      { row: 1, kind: 'log', speed: 68 * mult, color: '#92400e', objs: makeObjs(3, 86) },
      { row: 2, kind: 'log', speed: -82 * mult, color: '#b45309', objs: makeObjs(3, 72) },
      { row: 3, kind: 'log', speed: 58 * mult, color: '#92400e', objs: makeObjs(3, 94) },
      { row: 4, kind: 'log', speed: -70 * mult, color: '#b45309', objs: makeObjs(4, 62) },
      { row: 6, kind: 'car', speed: 95 * mult, color: '#f43f5e', objs: makeObjs(3, 42) },
      { row: 7, kind: 'car', speed: -120 * mult, color: '#38bdf8', objs: makeObjs(3, 36) },
      { row: 8, kind: 'car', speed: 78 * mult, color: '#facc15', objs: makeObjs(3, 56) },
      { row: 9, kind: 'car', speed: -98 * mult, color: '#e879f9', objs: makeObjs(3, 40) },
      { row: 10, kind: 'car', speed: 85 * mult, color: '#fb923c', objs: makeObjs(4, 34) },
    ];
  }

  public onAction(action: MicrogameAction): void {
    if (this.isOver) return;
    if (action === 'left') this.px = Math.max(16, this.px - 28);
    else if (action === 'right') this.px = Math.min(GAME_W - 16, this.px + 28);
    else if (action === 'up') {
      if (this.row > 0) {
        this.row -= 1;
        audioEngine.playSfx('click');
        if (this.row < this.highestRow) {
          this.highestRow = this.row;
          this.score += 20;
        }
        if (this.row === 0) {
          const slot = Math.min(4, Math.max(0, Math.floor((this.px / GAME_W) * 5)));
          if (!this.docks[slot]) {
            this.docks[slot] = true;
            this.score += 220;
            audioEngine.playSfx('coin');
            if (this.docks.every(Boolean)) {
              this.level += 1;
              this.score += 500;
              this.docks = [false, false, false, false, false];
              this.buildLanes(this.level);
              audioEngine.playSfx('fanfare');
            }
            this.respawn();
          } else {
            this.loseLife();
          }
        }
      }
    } else if (action === 'down') {
      if (this.row < this.rows - 1) this.row += 1;
    }
  }

  private loseLife(): void {
    this.lives -= 1;
    audioEngine.playSfx('explosion');
    if (this.lives <= 0) {
      this.isOver = true;
      audioEngine.playSfx('gameOver');
    } else {
      this.respawn();
    }
  }

  public update(dt: number, _input: MicrogameInputState): void {
    if (this.isOver) return;
    for (const lane of this.lanes) {
      for (const o of lane.objs) {
        o.x += lane.speed * dt;
        if (lane.speed > 0 && o.x > GAME_W + 20) o.x = -o.w - 10;
        if (lane.speed < 0 && o.x + o.w < -20) o.x = GAME_W + 10;
      }
    }

    const curLane = this.lanes.find((l) => l.row === this.row);
    if (curLane) {
      if (curLane.kind === 'car') {
        if (curLane.objs.some((o) => this.px + 8 > o.x && this.px - 8 < o.x + o.w)) {
          this.loseLife();
        }
      } else {
        const onLog = curLane.objs.find((o) => this.px + 6 > o.x && this.px - 6 < o.x + o.w);
        if (onLog) {
          this.px += curLane.speed * dt;
          if (this.px < 6 || this.px > GAME_W - 6) this.loseLife();
        } else {
          this.loseLife();
        }
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    // Zones: dock(0), river(1-4), median(5), road(6-10), start(11)
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, 0, GAME_W, 5 * this.rowH);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 6 * this.rowH, GAME_W, 5 * this.rowH);
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, 5 * this.rowH, GAME_W, this.rowH);
    ctx.fillRect(0, 11 * this.rowH, GAME_W, this.rowH);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, GAME_W, this.rowH);

    // 5 Dock bays
    for (let i = 0; i < 5; i++) {
      const dx = i * (GAME_W / 5) + 12;
      ctx.fillStyle = this.docks[i] ? '#22c55e' : '#1e293b';
      ctx.fillRect(dx, 4, GAME_W / 5 - 24, this.rowH - 8);
      ctx.strokeStyle = '#4ade80';
      ctx.strokeRect(dx, 4, GAME_W / 5 - 24, this.rowH - 8);
    }

    for (const lane of this.lanes) {
      const y = lane.row * this.rowH + 4;
      for (const o of lane.objs) {
        ctx.fillStyle = lane.color;
        ctx.fillRect(o.x, y, o.w, this.rowH - 8);
        if (lane.kind === 'car') {
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(lane.speed > 0 ? o.x + o.w - 5 : o.x + 1, y + 4, 4, this.rowH - 16);
        }
      }
    }

    // Hopper sprite
    const hy = this.row * this.rowH + this.rowH / 2;
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(this.px, hy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#090d16';
    ctx.fillRect(this.px - 4, hy - 4, 2.5, 2.5);
    ctx.fillRect(this.px + 1.5, hy - 4, 2.5, 2.5);
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.level,
      hudRight: `LV.${this.level} · LIVES ${this.lives}`,
      isOver: this.isOver,
      summary: `Crossed to Level ${this.level} with ${this.score.toLocaleString()} pts.`,
    };
  }
}

// 10. SKYLINE DEFENSE (Missile Command)
export class MissileShieldGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;
  private cities = [true, true, true, true];
  private cityXs = [80, 185, 295, 400];
  private incoming: Array<{ sx: number; sy: number; x: number; y: number; tx: number; ty: number; spd: number }> = [];
  private blasts: Array<{ x: number; y: number; r: number; maxR: number; growing: boolean }> = [];
  private spawnTimer = 0.8;
  private score = 0;
  private wave = 1;
  private elapsed = 0;
  private isOver = false;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.cities = [true, true, true, true];
    this.incoming = [];
    this.blasts = [];
    this.spawnTimer = 0.6;
    this.score = 0;
    this.wave = 1;
    this.elapsed = 0;
    this.isOver = false;
  }

  public onClick(normX: number, normY: number): void {
    if (this.isOver) return;
    const tx = normX * GAME_W;
    const ty = Math.min(GAME_H - 36, normY * GAME_H);
    this.blasts.push({ x: tx, y: ty, r: 4, maxR: 38, growing: true });
    audioEngine.playSfx('laser');
  }

  public onAction(action: MicrogameAction): void {
    if (action === 'fire' && !this.isOver && this.incoming.length > 0) {
      const m = this.incoming[0];
      this.blasts.push({ x: m.x, y: m.y, r: 4, maxR: 38, growing: true });
      audioEngine.playSfx('laser');
    }
  }

  public update(dt: number, _input: MicrogameInputState): void {
    if (this.isOver) return;
    this.elapsed += dt;
    this.wave = 1 + Math.floor(this.elapsed / 14);

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = Math.max(0.42, 1.35 - this.wave * 0.12);
      const aliveIdx = this.cities.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
      if (aliveIdx.length > 0) {
        const ci = aliveIdx[Math.floor(Math.random() * aliveIdx.length)];
        const sx = 20 + Math.random() * (GAME_W - 40);
        this.incoming.push({
          sx,
          sy: 0,
          x: sx,
          y: 0,
          tx: this.cityXs[ci],
          ty: GAME_H - 22,
          spd: 52 + this.wave * 11,
        });
      }
    }

    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i];
      if (b.growing) {
        b.r += 115 * dt;
        if (b.r >= b.maxR) b.growing = false;
      } else {
        b.r -= 85 * dt;
        if (b.r <= 0) this.blasts.splice(i, 1);
      }
    }

    for (let i = this.incoming.length - 1; i >= 0; i--) {
      const m = this.incoming[i];
      const dx = m.tx - m.x;
      const dy = m.ty - m.y;
      const d = Math.hypot(dx, dy);
      if (d < 8) {
        this.incoming.splice(i, 1);
        const hitIdx = this.cityXs.findIndex((cx) => Math.abs(cx - m.tx) < 10);
        if (hitIdx >= 0) this.cities[hitIdx] = false;
        this.blasts.push({ x: m.tx, y: m.ty, r: 6, maxR: 28, growing: true });
        audioEngine.playSfx('explosion');
        if (this.cities.every((c) => !c)) {
          this.isOver = true;
          audioEngine.playSfx('gameOver');
        }
        continue;
      }
      m.x += (dx / d) * m.spd * dt;
      m.y += (dy / d) * m.spd * dt;

      if (this.blasts.some((b) => Math.hypot(b.x - m.x, b.y - m.y) <= b.r + 3)) {
        this.incoming.splice(i, 1);
        cabinetImpact(this, m.x, m.y, '#67e8f9', 1.5);
        this.score += 120;
        audioEngine.playSfx('brick');
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#09091a';
    ctx.fillRect(0, 0, GAME_W, GAME_H);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, GAME_H - 22, GAME_W, 22);

    // Cities
    this.cityXs.forEach((cx, i) => {
      if (!this.cities[i]) return;
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cx - 18, GAME_H - 36, 10, 14);
      ctx.fillRect(cx - 5, GAME_H - 44, 10, 22);
      ctx.fillRect(cx + 8, GAME_H - 34, 10, 12);
    });

    // Incoming trails
    for (const m of this.incoming) {
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(m.sx, m.sy);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.fillRect(m.x - 2, m.y - 2, 4, 4);
    }

    // Flak rings
    for (const b of this.blasts) {
      ctx.fillStyle = 'rgba(251, 146, 60, 0.48)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  public getStatus(): MicrogameStatus {
    const alive = this.cities.filter(Boolean).length;
    return {
      score: this.score,
      level: this.wave,
      hudRight: `WAVE ${this.wave} · CITIES ${alive}/4`,
      isOver: this.isOver,
      summary: `Defended skyline to Wave ${this.wave} (${this.score.toLocaleString()} pts).`,
    };
  }
}

// 11. MECHA CENTIPEDE
export class CentiBlasterGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;
  private px = GAME_W / 2;
  private py = GAME_H - 30;
  private lives = 3;
  private wave = 1;
  private score = 0;
  private isOver = false;
  private fireCd = 0;
  private shots: Array<{ x: number; y: number }> = [];
  private shrooms: Array<{ x: number; y: number; hp: number }> = [];
  private segs: Array<{ x: number; y: number; dir: number }> = [];

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.px = GAME_W / 2;
    this.py = GAME_H - 30;
    this.lives = 3;
    this.wave = 1;
    this.score = 0;
    this.isOver = false;
    this.shots = [];
    this.shrooms = [];
    for (let i = 0; i < 24; i++) {
      this.shrooms.push({
        x: 30 + Math.floor(Math.random() * 21) * 20,
        y: 40 + Math.floor(Math.random() * 11) * 20,
        hp: 3,
      });
    }
    this.spawnCentipede(1);
  }

  private spawnCentipede(w: number): void {
    this.segs = [];
    const len = Math.min(16, 9 + w);
    for (let i = 0; i < len; i++) {
      this.segs.push({ x: 80 + i * 18, y: 26, dir: 1 });
    }
  }

  public onAction(action: MicrogameAction): void {
    if (action === 'fire') this.shoot();
  }

  public onPointer(normX: number, normY: number, isDown: boolean): void {
    if (!isDown) return;
    this.px = Math.max(16, Math.min(GAME_W - 16, normX * GAME_W));
    this.py = Math.max(GAME_H - 96, Math.min(GAME_H - 16, normY * GAME_H));
  }

  private shoot(): void {
    if (this.fireCd > 0 || this.isOver) return;
    this.fireCd = 0.14;
    this.shots.push({ x: this.px, y: this.py - 10 });
    audioEngine.playSfx('laser');
  }

  public update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    if (this.fireCd > 0) this.fireCd -= dt;
    const spd = 230;
    if (input.left) this.px -= spd * dt;
    if (input.right) this.px += spd * dt;
    if (input.up) this.py -= spd * dt;
    if (input.down) this.py += spd * dt;
    this.px = Math.max(16, Math.min(GAME_W - 16, this.px));
    this.py = Math.max(GAME_H - 96, Math.min(GAME_H - 16, this.py));
    this.shoot(); // crisp arcade auto-fire

    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.y -= 420 * dt;
      if (s.y < 0) {
        this.shots.splice(i, 1);
        continue;
      }
      // Hit mushroom
      let hit = false;
      for (let m = this.shrooms.length - 1; m >= 0; m--) {
        if (Math.hypot(s.x - this.shrooms[m].x, s.y - this.shrooms[m].y) < 11) {
          this.shrooms[m].hp -= 1;
          this.shots.splice(i, 1);
          if (this.shrooms[m].hp <= 0) {
            this.shrooms.splice(m, 1);
            this.score += 15;
          }
          hit = true;
          break;
        }
      }
      if (hit) continue;

      // Hit centipede segment
      for (let c = this.segs.length - 1; c >= 0; c--) {
        const seg = this.segs[c];
        if (Math.hypot(s.x - seg.x, s.y - seg.y) < 12) {
          this.shots.splice(i, 1);
          this.shrooms.push({ x: seg.x, y: seg.y, hp: 3 });
          this.segs.splice(c, 1);
          this.score += 110;
          cabinetImpact(this, seg.x, seg.y, '#34d399', 1.1);
          audioEngine.playSfx('brick');
          break;
        }
      }
    }

    const cSpd = 105 + this.wave * 18;
    for (const seg of this.segs) {
      seg.x += seg.dir * cSpd * dt;
      const hitWall = seg.x < 14 || seg.x > GAME_W - 14;
      const hitShroom = this.shrooms.some(
        (m) => Math.abs(m.y - seg.y) < 12 && Math.abs(m.x - seg.x) < 13 && (m.x - seg.x) * seg.dir > 0
      );
      if (hitWall || hitShroom) {
        seg.dir = -seg.dir;
        seg.y += 18;
        if (seg.y > GAME_H - 18) seg.y = 40;
      }
      if (Math.hypot(seg.x - this.px, seg.y - this.py) < 14) {
        this.lives -= 1;
        audioEngine.playSfx('explosion');
        if (this.lives <= 0) {
          this.isOver = true;
          audioEngine.playSfx('gameOver');
        } else {
          this.spawnCentipede(this.wave);
        }
        return;
      }
    }

    if (this.segs.length === 0) {
      this.wave += 1;
      this.score += 350;
      audioEngine.playSfx('powerup');
      this.spawnCentipede(this.wave);
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#070e0a';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    for (const m of this.shrooms) {
      ctx.fillStyle = m.hp === 3 ? '#10b981' : m.hp === 2 ? '#f59e0b' : '#f43f5e';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 7, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(m.x - 4, m.y, 8, 5);
    }

    for (let i = 0; i < this.segs.length; i++) {
      const s = this.segs[i];
      ctx.fillStyle = i === 0 ? '#facc15' : '#a3e635';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }

    ctx.fillStyle = '#38bdf8';
    for (const s of this.shots) ctx.fillRect(s.x - 1.5, s.y - 5, 3, 10);

    // Player turret
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(this.px, this.py - 10);
    ctx.lineTo(this.px + 10, this.py + 8);
    ctx.lineTo(this.px - 10, this.py + 8);
    ctx.closePath();
    ctx.fill();
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.wave,
      hudRight: `WAVE ${this.wave} · LIVES ${this.lives}`,
      isOver: this.isOver,
      summary: `Cleared to Swarm Wave ${this.wave} (${this.score.toLocaleString()} pts).`,
    };
  }
}

// 12. JETPACK NEON (Endless side-scrolling jetpack runner)
export class JetpackDashGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;
  private py = GAME_H / 2;
  private vy = 0;
  private scroll = 0;
  private score = 0;
  private dist = 0;
  private isOver = false;
  private pointerHold = false;
  private zappers: Array<{ x: number; y: number; h: number }> = [];
  private coins: Array<{ x: number; y: number; taken: boolean }> = [];
  private spawnCd = 1.2;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.py = GAME_H / 2;
    this.vy = 0;
    this.scroll = 0;
    this.score = 0;
    this.dist = 0;
    this.isOver = false;
    this.pointerHold = false;
    this.zappers = [];
    this.coins = [];
    this.spawnCd = 0.9;
  }

  public onAction(action: MicrogameAction): void {
    if (action === 'fire' || action === 'up') this.vy = Math.min(this.vy, -135);
  }

  public onPointer(_nx: number, _ny: number, isDown: boolean): void {
    this.pointerHold = isDown;
  }

  public update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    const thrust = input.action || input.up || this.pointerHold;
    this.vy += (thrust ? -680 : 620) * dt;
    this.vy = Math.max(-260, Math.min(280, this.vy));
    this.py += this.vy * dt;
    if (this.py < 24) {
      this.py = 24;
      this.vy = 0;
    }
    if (this.py > GAME_H - 28) {
      this.py = GAME_H - 28;
      this.vy = 0;
    }

    const speed = 185 + Math.min(180, this.dist * 0.08);
    this.scroll += speed * dt;
    this.dist += speed * dt * 0.2;
    this.score = Math.max(this.score, Math.floor(this.dist * 2));

    this.spawnCd -= dt;
    if (this.spawnCd <= 0) {
      this.spawnCd = Math.max(0.65, 1.35 - this.dist * 0.0005);
      const zh = 62 + Math.random() * 58;
      const zy = 24 + Math.random() * (GAME_H - 48 - zh);
      this.zappers.push({ x: GAME_W + 24, y: zy, h: zh });
      // Arc of coins in open air
      const cy = zy > GAME_H / 2 ? 75 : GAME_H - 85;
      for (let k = 0; k < 4; k++) {
        this.coins.push({ x: GAME_W + 70 + k * 24, y: cy + Math.sin(k) * 14, taken: false });
      }
    }

    for (let i = this.zappers.length - 1; i >= 0; i--) {
      const z = this.zappers[i];
      z.x -= speed * dt;
      if (z.x < -20) {
        this.zappers.splice(i, 1);
        continue;
      }
      if (Math.abs(z.x - 90) < 13 && this.py + 9 > z.y && this.py - 9 < z.y + z.h) {
        this.isOver = true;
        audioEngine.playSfx('gameOver');
        return;
      }
    }

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.x -= speed * dt;
      if (!c.taken && Math.hypot(c.x - 90, c.y - this.py) < 18) {
        c.taken = true;
        cabinetImpact(this, c.x, c.y, '#facc15', .8);
        this.score += 50;
        audioEngine.playSfx('coin');
      }
      if (c.x < -20 || c.taken) this.coins.splice(i, 1);
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#0b1022';
    ctx.fillRect(0, 0, GAME_W, GAME_H);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, GAME_W, 14);
    ctx.fillRect(0, GAME_H - 16, GAME_W, 16);

    // Moving lab pillars
    const off = this.scroll % 64;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
    for (let x = -off; x < GAME_W; x += 64) {
      ctx.fillRect(x, 14, 16, GAME_H - 30);
    }

    for (const c of this.coins) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(c.x, c.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const z of this.zappers) {
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(z.x - 5, z.y, 10, z.h);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(z.x - 2, z.y + 4, 4, z.h - 8);
    }

    // Jetpack runner
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(82, this.py - 11, 16, 22);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(88, this.py - 9, 8, 7);
    if (this.vy < 10) {
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(79, this.py + 10, 6, 8 + Math.random() * 6);
    }
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + Math.floor(this.dist / 200),
      hudRight: `${Math.floor(this.dist)}M`,
      isOver: this.isOver,
      summary: `Flew ${Math.floor(this.dist)}m through the laser tunnel (${this.score.toLocaleString()} pts).`,
    };
  }
}

// 13. DEADEYE GALLERY (Light-Gun Shooting Gallery)
interface Target {
  x: number;
  y: number;
  vx: number;
  r: number;
  life: number;
  kind: 'normal' | 'gold' | 'decoy';
}

export class RailDeadeyeGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;
  private targets: Target[] = [];
  private timeLeft = 40;
  private score = 0;
  private streak = 0;
  private spawnCd = 0.4;
  private isOver = false;
  private flash: { x: number; y: number; timer: number; color: string } | null = null;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.targets = [];
    this.timeLeft = 40;
    this.score = 0;
    this.streak = 0;
    this.spawnCd = 0.25;
    this.isOver = false;
    this.flash = null;
  }

  public onClick(normX: number, normY: number): void {
    if (this.isOver) return;
    const x = normX * GAME_W;
    const y = normY * GAME_H;
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      if (Math.hypot(x - t.x, y - t.y) <= t.r + 6) {
        this.targets.splice(i, 1);
        if (t.kind === 'decoy') {
          this.streak = 0;
          this.score = Math.max(0, this.score - 120);
          this.flash = { x, y, timer: 0.25, color: '#38bdf8' };
          audioEngine.playSfx('error');
        } else {
          this.streak += 1;
          const mult = Math.min(4, 1 + Math.floor(this.streak / 5));
          this.score += (t.kind === 'gold' ? 220 : 100) * mult;
          cabinetImpact(this, x, y, '#facc15', t.kind === 'gold' ? 1.8 : .9);
          this.flash = { x, y, timer: 0.22, color: '#facc15' };
          audioEngine.playSfx('brick');
        }
        return;
      }
    }
    this.streak = 0;
    audioEngine.playSfx('laser');
  }

  public onAction(action: MicrogameAction): void {
    if (action === 'fire' && this.targets.length > 0 && !this.isOver) {
      const t = this.targets.find((tg) => tg.kind !== 'decoy');
      if (t) this.onClick(t.x / GAME_W, t.y / GAME_H);
    }
  }

  public update(dt: number, _input: MicrogameInputState): void {
    if (this.isOver) return;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.flash) {
      this.flash.timer -= dt;
      if (this.flash.timer <= 0) this.flash = null;
    }

    this.spawnCd -= dt;
    if (this.spawnCd <= 0 && this.targets.length < 7) {
      this.spawnCd = 0.55;
      const roll = Math.random();
      const kind: Target['kind'] = roll < 0.18 ? 'decoy' : roll < 0.36 ? 'gold' : 'normal';
      this.targets.push({
        x: 44 + Math.random() * (GAME_W - 88),
        y: 44 + Math.random() * (GAME_H - 88),
        vx: (Math.random() - 0.5) * (kind === 'gold' ? 140 : 75),
        r: kind === 'gold' ? 16 : 22,
        life: kind === 'gold' ? 2.2 : 3.2,
        kind,
      });
    }

    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      t.x += t.vx * dt;
      if (t.x < 30 || t.x > GAME_W - 30) t.vx = -t.vx;
      t.life -= dt;
      if (t.life <= 0) this.targets.splice(i, 1);
    }

    if (this.timeLeft <= 0) {
      this.isOver = true;
      audioEngine.playSfx('fanfare');
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#0e111f';
    ctx.fillRect(0, 0, GAME_W, GAME_H);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.14)';
    for (let y = 60; y < GAME_H; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(GAME_W, y);
      ctx.stroke();
    }

    for (const t of this.targets) {
      const col = t.kind === 'decoy' ? '#38bdf8' : t.kind === 'gold' ? '#facc15' : '#ef4444';
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r * 0.25, 0, Math.PI * 2);
      ctx.fill();
      if (t.kind === 'decoy') {
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('NO', t.x, t.y + 3.5);
      }
    }

    if (this.flash) {
      ctx.strokeStyle = this.flash.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(this.flash.x, this.flash.y, 24, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + Math.floor(this.streak / 5),
      hudRight: `STREAK ${this.streak} · ${this.timeLeft.toFixed(1)}s`,
      isOver: this.isOver,
      summary: `Range session complete with ${this.score.toLocaleString()} pts.`,
    };
  }
}
