import { cabinetImpact } from './cabinetEffects';
import { audioEngine } from '../game/audio';
import { GAME_H, GAME_W, MicrogameAction, MicrogameEngine, MicrogameInputState, MicrogameStatus } from './types';

// 19 cols x 15 rows symmetrical wrap-around maze
// '#' wall, '.' dot, 'o' power orb, ' ' empty
const MAZE_TEMPLATE = [
  '###################',
  '#o.......#.......o#',
  '#.##.###.#.###.##.#',
  '#.................#',
  '#.##.#.#####.#.##.#',
  '#....#...#...#....#',
  '####.### # ###.####',
  '   #.#       #.#   ',
  '####.# ## ## #.####',
  '#........ ........#',
  '#.##.###.#.###.##.#',
  '#o.#.....P.....#.o#',
  '##.#.#.#####.#.#.##',
  '#....#...#...#....#',
  '###################',
];

const COLS = 19;
const ROWS = 15;
const CELL = 22;
const OFF_X = Math.floor((GAME_W - COLS * CELL) / 2);
const OFF_Y = Math.floor((GAME_H - ROWS * CELL) / 2);

interface Chaser {
  x: number;
  y: number;
  dx: number;
  dy: number;
  color: string;
  personality: 'chase' | 'ambush' | 'patrol' | 'random';
  eaten: boolean;
}

export class PixelChompGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;

  private grid: string[][] = [];
  private score = 0;
  private level = 1;
  private lives = 3;
  private isOver = false;
  private px = 9;
  private py = 11;
  private dx = -1;
  private dy = 0;
  private nextDx = -1;
  private nextDy = 0;
  private mouthPhase = 0;
  private powerTimer = 0;
  private chasers: Chaser[] = [];
  private dotsRemaining = 0;
  private fruitTimer = 0;
  private fruitActive = false;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.score = 0;
    this.level = 1;
    this.lives = 3;
    this.isOver = false;
    this.loadLevel();
  }

  private loadLevel(): void {
    this.grid = MAZE_TEMPLATE.map((row) => row.split(''));
    this.dotsRemaining = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (this.grid[r][c] === '.' || this.grid[r][c] === 'o') {
          this.dotsRemaining += 1;
        } else if (this.grid[r][c] === 'P') {
          this.grid[r][c] = ' ';
        }
      }
    }
    this.fruitTimer = 8;
    this.fruitActive = false;
    this.resetPositions();
  }

  private resetPositions(): void {
    this.px = 9;
    this.py = 11;
    this.dx = -1;
    this.dy = 0;
    this.nextDx = -1;
    this.nextDy = 0;
    this.powerTimer = 0;
    this.chasers = [
      { x: 9, y: 7, dx: 1, dy: 0, color: '#f43f5e', personality: 'chase', eaten: false },
      { x: 8, y: 7, dx: -1, dy: 0, color: '#f472b6', personality: 'ambush', eaten: false },
      { x: 10, y: 7, dx: 0, dy: -1, color: '#38bdf8', personality: 'patrol', eaten: false },
      { x: 9, y: 6, dx: 1, dy: 0, color: '#fb923c', personality: 'random', eaten: false },
    ];
  }

  private isWall(cx: number, cy: number): boolean {
    if (cy < 0 || cy >= ROWS) return true;
    const wx = ((cx % COLS) + COLS) % COLS;
    return this.grid[cy][wx] === '#';
  }

  public onAction(action: MicrogameAction): void {
    if (action === 'left') {
      this.nextDx = -1;
      this.nextDy = 0;
    } else if (action === 'right') {
      this.nextDx = 1;
      this.nextDy = 0;
    } else if (action === 'up') {
      this.nextDx = 0;
      this.nextDy = -1;
    } else if (action === 'down') {
      this.nextDx = 0;
      this.nextDy = 1;
    }
  }

  public update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;

    if (input.left) {
      this.nextDx = -1;
      this.nextDy = 0;
    } else if (input.right) {
      this.nextDx = 1;
      this.nextDy = 0;
    } else if (input.up) {
      this.nextDx = 0;
      this.nextDy = -1;
    } else if (input.down) {
      this.nextDx = 0;
      this.nextDy = 1;
    }

    this.mouthPhase += dt * 14;
    if (this.powerTimer > 0) this.powerTimer -= dt;

    // Bonus fruit spawn
    if (!this.fruitActive) {
      this.fruitTimer -= dt;
      if (this.fruitTimer <= 0) {
        this.fruitActive = true;
      }
    }

    // Move hero smoothly on grid with crisp corner alignment
    const heroSpd = 5.4 + Math.min(2.2, (this.level - 1) * 0.35);
    this.movePlayer(heroSpd * dt);

    // Eat dot/orb/fruit at center tile
    const tx = ((Math.round(this.px) % COLS) + COLS) % COLS;
    const ty = Math.max(0, Math.min(ROWS - 1, Math.round(this.py)));
    const cell = this.grid[ty][tx];
    if (cell === '.') {
      this.grid[ty][tx] = ' ';
      this.score += 20;
      cabinetImpact(this, OFF_X + (tx+.5)*CELL, OFF_Y + (ty+.5)*CELL, '#fde047', .35);
      this.dotsRemaining -= 1;
      audioEngine.playSfx('chomp');
    } else if (cell === 'o') {
      this.grid[ty][tx] = ' ';
      this.score += 100;
      cabinetImpact(this, OFF_X + (tx+.5)*CELL, OFF_Y + (ty+.5)*CELL, '#fde68a', 1.8);
      this.dotsRemaining -= 1;
      this.powerTimer = Math.max(4.5, 7.5 - this.level * 0.4);
      audioEngine.playSfx('powerup');
    }

    if (this.fruitActive && Math.hypot(this.px - 9, this.py - 9) < 0.55) {
      this.fruitActive = false;
      this.fruitTimer = 14;
      this.score += 300;
      audioEngine.playSfx('coin');
    }

    // Move chasers
    const baseGhostSpd = 4.1 + Math.min(2.0, (this.level - 1) * 0.32);
    for (const g of this.chasers) {
      const spd = this.powerTimer > 0 ? baseGhostSpd * 0.65 : baseGhostSpd;
      this.moveChaser(g, spd * dt);

      if (Math.hypot(g.x - this.px, g.y - this.py) < 0.62) {
        if (this.powerTimer > 0) {
          this.score += 250;
          cabinetImpact(this, OFF_X + (g.x+.5)*CELL, OFF_Y + (g.y+.5)*CELL, '#a78bfa', 1.8);
          audioEngine.playSfx('explosion');
          g.x = 9;
          g.y = 7;
        } else {
          this.lives -= 1;
          audioEngine.playSfx('explosion');
          if (this.lives <= 0) {
            this.isOver = true;
            audioEngine.playSfx('gameOver');
          } else {
            this.resetPositions();
          }
          return;
        }
      }
    }

    if (this.dotsRemaining <= 0) {
      this.level += 1;
      this.score += 500;
      audioEngine.playSfx('fanfare');
      this.loadLevel();
    }
  }

  private movePlayer(step: number): void {
    const cx = Math.round(this.px);
    const cy = Math.round(this.py);
    const nearCenter = Math.abs(this.px - cx) < 0.18 && Math.abs(this.py - cy) < 0.18;

    // Immediate reverse is always allowed
    if (this.nextDx === -this.dx && this.nextDy === -this.dy) {
      this.dx = this.nextDx;
      this.dy = this.nextDy;
    } else if (nearCenter && !this.isWall(cx + this.nextDx, cy + this.nextDy)) {
      this.px = cx;
      this.py = cy;
      this.dx = this.nextDx;
      this.dy = this.nextDy;
    }

    const nx = this.px + this.dx * step;
    const ny = this.py + this.dy * step;
    const aheadX = Math.round(nx + this.dx * 0.42);
    const aheadY = Math.round(ny + this.dy * 0.42);
    if (!this.isWall(aheadX, aheadY)) {
      this.px = nx;
      this.py = ny;
      if (this.px < 0) this.px += COLS;
      if (this.px >= COLS) this.px -= COLS;
    } else {
      this.px = cx;
      this.py = cy;
    }
  }

  private moveChaser(g: Chaser, step: number): void {
    const cx = Math.round(g.x);
    const cy = Math.round(g.y);
    const distCenter = Math.hypot(g.x - cx, g.y - cy);
    if (distCenter < step + 0.08) {
      // Pick direction at intersection
      const dirs = [
        { dx: 1, dy: 0 },
        { dx: -1, dy: 0 },
        { dx: 0, dy: 1 },
        { dx: 0, dy: -1 },
      ].filter((d) => !this.isWall(cx + d.dx, cy + d.dy));

      const nonReverse = dirs.filter((d) => !(d.dx === -g.dx && d.dy === -g.dy));
      const choices = nonReverse.length > 0 ? nonReverse : dirs;
      if (choices.length > 0) {
        let tx = this.px;
        let ty = this.py;
        if (g.personality === 'ambush') {
          tx += this.dx * 3;
          ty += this.dy * 3;
        } else if (g.personality === 'patrol') {
          tx = this.powerTimer > 0 ? 1 : 17 - this.px;
          ty = 13 - this.py;
        }

        let best = choices[0];
        if (g.personality === 'random' || Math.random() < 0.16) {
          best = choices[Math.floor(Math.random() * choices.length)];
        } else {
          let bestVal = this.powerTimer > 0 ? -9999 : 9999;
          for (const ch of choices) {
            const d = Math.hypot(cx + ch.dx - tx, cy + ch.dy - ty);
            if (this.powerTimer > 0 ? d > bestVal : d < bestVal) {
              bestVal = d;
              best = ch;
            }
          }
        }
        if (best.dx !== g.dx || best.dy !== g.dy) {
          g.x = cx;
          g.y = cy;
          g.dx = best.dx;
          g.dy = best.dy;
        }
      }
    }
    g.x += g.dx * step;
    g.y += g.dy * step;
    if (g.x < 0) g.x += COLS;
    if (g.x >= COLS) g.x -= COLS;
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#070b17';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Draw maze walls & dots
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = this.grid[r][c];
        const x = OFF_X + c * CELL;
        const y = OFF_Y + r * CELL;
        if (ch === '#') {
          ctx.fillStyle = '#1e3a8a';
          ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 2, y + 2, CELL - 4, CELL - 4);
        } else if (ch === '.') {
          ctx.fillStyle = '#fde68a';
          ctx.fillRect(x + CELL / 2 - 2, y + CELL / 2 - 2, 4, 4);
        } else if (ch === 'o') {
          const pulse = 5 + Math.sin(this.mouthPhase * 0.7) * 1.5;
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(x + CELL / 2, y + CELL / 2, pulse, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Bonus arcade cherry
    if (this.fruitActive) {
      const fx = OFF_X + 9 * CELL + CELL / 2;
      const fy = OFF_Y + 9 * CELL + CELL / 2;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(fx - 3, fy + 2, 4, 0, Math.PI * 2);
      ctx.arc(fx + 3, fy + 3, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(fx - 3, fy - 2);
      ctx.lineTo(fx, fy - 7);
      ctx.lineTo(fx + 3, fy - 1);
      ctx.stroke();
    }

    // Chomp hero
    const hx = OFF_X + this.px * CELL + CELL / 2;
    const hy = OFF_Y + this.py * CELL + CELL / 2;
    const baseAngle = Math.atan2(this.dy, this.dx);
    const mouth = 0.15 + Math.abs(Math.sin(this.mouthPhase)) * 0.55;
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.arc(hx, hy, 9, baseAngle + mouth, baseAngle + Math.PI * 2 - mouth);
    ctx.closePath();
    ctx.fill();

    // Chasers
    for (const g of this.chasers) {
      const gx = OFF_X + g.x * CELL + CELL / 2;
      const gy = OFF_Y + g.y * CELL + CELL / 2;
      const vuln = this.powerTimer > 0;
      const flash = vuln && this.powerTimer < 2 && Math.floor(this.mouthPhase * 2) % 2 === 0;
      ctx.fillStyle = vuln ? (flash ? '#f8fafc' : '#2563eb') : g.color;
      ctx.beginPath();
      ctx.arc(gx, gy - 2, 8, Math.PI, 0);
      ctx.lineTo(gx + 8, gy + 7);
      ctx.lineTo(gx + 4, gy + 4);
      ctx.lineTo(gx, gy + 7);
      ctx.lineTo(gx - 4, gy + 4);
      ctx.lineTo(gx - 8, gy + 7);
      ctx.closePath();
      ctx.fill();
      // Eyes
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx - 4.5, gy - 4, 3, 3.5);
      ctx.fillRect(gx + 1.5, gy - 4, 3, 3.5);
      ctx.fillStyle = vuln ? '#f43f5e' : '#0f172a';
      ctx.fillRect(gx - 3.5 + g.dx, gy - 3 + g.dy, 1.5, 2);
      ctx.fillRect(gx + 2.5 + g.dx, gy - 3 + g.dy, 1.5, 2);
    }
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.level,
      hudRight: `MAZE ${this.level} · LIVES ${this.lives}`,
      isOver: this.isOver,
      summary: `Navigated to Maze ${this.level} with ${this.score.toLocaleString()} pts.`,
    };
  }
}
