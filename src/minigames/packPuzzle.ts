import { cabinetImpact } from './cabinetEffects';
import { audioEngine } from '../game/audio';
import {
  GAME_H,
  GAME_W,
  MicrogameAction,
  MicrogameEngine,
  MicrogameInputState,
  MicrogameStatus,
} from './types';

// ============================================================================
// 28. PRISM MATCH (gem_cascade) — 8×8 Timed Match-3 Gem Swapper
// ============================================================================
const GEM_COLORS = ['#38bdf8', '#f43f5e', '#facc15', '#34d399', '#c084fc', '#fb923c'];

export class GemCascadeGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private grid: number[][] = [];
  private selected: { r: number; c: number } | null = null;
  private score = 0;
  private timeLeft = 60;
  private matches = 0;
  private isOver = false;
  private readonly cell = 38;
  private readonly ox = (GAME_W - 8 * 38) / 2;
  private readonly oy = 28;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.score = 0;
    this.timeLeft = 60;
    this.matches = 0;
    this.selected = null;
    this.isOver = false;
    this.grid = Array.from({ length: 8 }, () =>
      Array.from({ length: 8 }, () => Math.floor(Math.random() * GEM_COLORS.length))
    );
    // Clear initial accidental matches silently
    for (let guard = 0; guard < 10; guard++) {
      if (!this.resolveMatches(false)) break;
    }
  }

  onAction(_action: MicrogameAction): void {
    // Pointer click driven
  }

  onClick(nx: number, ny: number): void {
    if (this.isOver) return;
    const x = nx * GAME_W;
    const y = ny * GAME_H;
    const c = Math.floor((x - this.ox) / this.cell);
    const r = Math.floor((y - this.oy) / this.cell);
    if (r < 0 || r >= 8 || c < 0 || c >= 8) return;

    if (!this.selected) {
      this.selected = { r, c };
      audioEngine.playSfx('click');
      return;
    }
    const dr = Math.abs(this.selected.r - r);
    const dc = Math.abs(this.selected.c - c);
    if (dr + dc === 1) {
      const a = this.selected;
      const tmp = this.grid[a.r][a.c];
      this.grid[a.r][a.c] = this.grid[r][c];
      this.grid[r][c] = tmp;

      let chain = 0;
      while (this.resolveMatches(true, chain + 1)) {
        chain += 1;
      }
      if (chain === 0) {
        // Swap back
        const t2 = this.grid[a.r][a.c];
        this.grid[a.r][a.c] = this.grid[r][c];
        this.grid[r][c] = t2;
        audioEngine.playSfx('error');
      } else {
        audioEngine.playSfx(chain > 1 ? 'combo' : 'pickup');
      }
      this.selected = null;
    } else {
      this.selected = { r, c };
      audioEngine.playSfx('click');
    }
  }

  private resolveMatches(award: boolean, mult = 1): boolean {
    const mark = Array.from({ length: 8 }, () => Array(8).fill(false));
    let found = 0;
    // Horizontal
    for (let r = 0; r < 8; r++) {
      let run = 1;
      for (let c = 1; c <= 8; c++) {
        if (c < 8 && this.grid[r][c] === this.grid[r][c - 1]) {
          run++;
        } else {
          if (run >= 3) {
            for (let k = c - run; k < c; k++) {
              mark[r][k] = true;
              found++;
            }
          }
          run = 1;
        }
      }
    }
    // Vertical
    for (let c = 0; c < 8; c++) {
      let run = 1;
      for (let r = 1; r <= 8; r++) {
        if (r < 8 && this.grid[r][c] === this.grid[r - 1][c]) {
          run++;
        } else {
          if (run >= 3) {
            for (let k = r - run; k < r; k++) {
              mark[k][c] = true;
              found++;
            }
          }
          run = 1;
        }
      }
    }
    if (found === 0) return false;
    if (award) {
      for (let r=0;r<8;r++) for (let c=0;c<8;c++) if(mark[r][c]) cabinetImpact(this, this.ox+(c+.5)*this.cell, this.oy+(r+.5)*this.cell, GEM_COLORS[this.grid[r][c]], .65);
      this.matches += 1;
      this.score += found * 35 * mult;
    }
    // Collapse columns
    for (let c = 0; c < 8; c++) {
      const col: number[] = [];
      for (let r = 7; r >= 0; r--) {
        if (!mark[r][c]) col.push(this.grid[r][c]);
      }
      while (col.length < 8) {
        col.push(Math.floor(Math.random() * GEM_COLORS.length));
      }
      for (let r = 7; r >= 0; r--) {
        this.grid[r][c] = col[7 - r];
      }
    }
    return true;
  }

  update(dt: number, _input: MicrogameInputState): void {
    if (this.isOver) return;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.isOver = true;
      audioEngine.playSfx('fanfare');
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#0b1022';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    ctx.fillStyle = '#151e36';
    ctx.fillRect(this.ox - 6, this.oy - 6, 8 * this.cell + 12, 8 * this.cell + 12);

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const x = this.ox + c * this.cell;
        const y = this.oy + r * this.cell;
        const isSel = this.selected && this.selected.r === r && this.selected.c === c;
        ctx.fillStyle = isSel ? 'rgba(251, 191, 36, 0.25)' : '#0f172a';
        ctx.fillRect(x + 2, y + 2, this.cell - 4, this.cell - 4);
        if (isSel) {
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 2, y + 2, this.cell - 4, this.cell - 4);
        }
        const g = this.grid[r][c];
        const cx = x + this.cell / 2;
        const cy = y + this.cell / 2;
        ctx.fillStyle = GEM_COLORS[g];
        if (g % 3 === 0) {
          // Diamond
          ctx.beginPath();
          ctx.moveTo(cx, cy - 12);
          ctx.lineTo(cx + 12, cy);
          ctx.lineTo(cx, cy + 12);
          ctx.lineTo(cx - 12, cy);
          ctx.closePath();
          ctx.fill();
        } else if (g % 3 === 1) {
          // Circle orb
          ctx.beginPath();
          ctx.arc(cx, cy, 11, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Cut square
          ctx.fillRect(cx - 10, cy - 10, 20, 20);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(cx - 4, cy - 5, 4, 4);
      }
    }
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + Math.floor(this.matches / 6),
      hudRight: `TIME ${Math.ceil(this.timeLeft)}s · MATCH ${this.matches}`,
      isOver: this.isOver,
      summary: `Chained ${this.matches} neon gem cascades in 60 seconds.`,
    };
  }
}

// ============================================================================
// 29. BUBBLE ORBIT (bubble_pop) — Aimed Color Cluster Shooter
// ============================================================================
const BUBBLE_COLORS = ['#38bdf8', '#f43f5e', '#facc15', '#34d399', '#c084fc'];

export class BubblePopGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private readonly cols = 12;
  private readonly rows = 11;
  private readonly rad = 14;
  private readonly ox = 72;
  private readonly oy = 24;
  private board: number[][] = [];
  private aimAngle = -Math.PI / 2;
  private currColor = 0;
  private nextColor = 1;
  private shot: { x: number; y: number; vx: number; vy: number; color: number } | null = null;
  private shotsFired = 0;
  private score = 0;
  private cleared = 0;
  private isOver = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.board = Array.from({ length: this.rows }, (_, r) =>
      Array.from({ length: this.cols }, () =>
        r < 4 ? Math.floor(Math.random() * BUBBLE_COLORS.length) : -1
      )
    );
    this.aimAngle = -Math.PI / 2;
    this.currColor = Math.floor(Math.random() * BUBBLE_COLORS.length);
    this.nextColor = Math.floor(Math.random() * BUBBLE_COLORS.length);
    this.shot = null;
    this.shotsFired = 0;
    this.score = 0;
    this.cleared = 0;
    this.isOver = false;
  }

  private cellPos(r: number, c: number): { x: number; y: number } {
    const offset = r % 2 === 1 ? this.rad : 0;
    return {
      x: this.ox + c * (this.rad * 2) + offset,
      y: this.oy + r * (this.rad * 1.82),
    };
  }

  private fire(): void {
    if (this.isOver || this.shot) return;
    this.shot = {
      x: GAME_W / 2,
      y: GAME_H - 28,
      vx: Math.cos(this.aimAngle) * 420,
      vy: Math.sin(this.aimAngle) * 420,
      color: this.currColor,
    };
    this.currColor = this.nextColor;
    this.nextColor = Math.floor(Math.random() * BUBBLE_COLORS.length);
    audioEngine.playSfx('laser');
  }

  onAction(action: MicrogameAction): void {
    if (action === 'fire') this.fire();
  }

  onPointer(nx: number, ny: number, _isDown: boolean): void {
    if (this.isOver) return;
    const dx = nx * GAME_W - GAME_W / 2;
    const dy = ny * GAME_H - (GAME_H - 28);
    if (dy < -12) {
      this.aimAngle = Math.max(-Math.PI + 0.22, Math.min(-0.22, Math.atan2(dy, dx)));
    }
  }

  onClick(nx: number, ny: number): void {
    this.onPointer(nx, ny, true);
    this.fire();
  }

  update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    const turn = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (turn !== 0) {
      this.aimAngle = Math.max(-Math.PI + 0.22, Math.min(-0.22, this.aimAngle + turn * 2.1 * dt));
    }

    if (this.shot) {
      this.shot.x += this.shot.vx * dt;
      this.shot.y += this.shot.vy * dt;
      if (this.shot.x < this.ox - 8) {
        this.shot.x = this.ox - 8;
        this.shot.vx = Math.abs(this.shot.vx);
      } else if (this.shot.x > this.ox + this.cols * this.rad * 2 - 4) {
        this.shot.x = this.ox + this.cols * this.rad * 2 - 4;
        this.shot.vx = -Math.abs(this.shot.vx);
      }

      let hit = this.shot.y <= this.oy + 4;
      if (!hit) {
        for (let r = 0; r < this.rows && !hit; r++) {
          for (let c = 0; c < this.cols && !hit; c++) {
            if (this.board[r][c] === -1) continue;
            const pos = this.cellPos(r, c);
            if (Math.hypot(this.shot.x - pos.x, this.shot.y - pos.y) < this.rad * 1.85) {
              hit = true;
            }
          }
        }
      }

      if (hit) {
        this.snapShot();
      }
    }
  }

  private snapShot(): void {
    if (!this.shot) return;
    let bestR = 0;
    let bestC = 0;
    let bestD = Infinity;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.board[r][c] !== -1) continue;
        const pos = this.cellPos(r, c);
        const d = Math.hypot(this.shot.x - pos.x, this.shot.y - pos.y);
        if (d < bestD) {
          bestD = d;
          bestR = r;
          bestC = c;
        }
      }
    }

    const colVal = this.shot.color;
    this.board[bestR][bestC] = colVal;
    this.shot = null;
    this.shotsFired += 1;

    // Flood-fill matching cluster
    const visited = new Set<string>();
    const cluster: Array<[number, number]> = [];
    const stack: Array<[number, number]> = [[bestR, bestC]];
    while (stack.length > 0) {
      const [r, c] = stack.pop()!;
      const k = `${r},${c}`;
      if (visited.has(k)) continue;
      visited.add(k);
      if (this.board[r][c] !== colVal) continue;
      cluster.push([r, c]);
      const p1 = this.cellPos(r, c);
      for (let nr = Math.max(0, r - 1); nr <= Math.min(this.rows - 1, r + 1); nr++) {
        for (let nc = Math.max(0, c - 1); nc <= Math.min(this.cols - 1, c + 1); nc++) {
          if (this.board[nr][nc] === colVal && !visited.has(`${nr},${nc}`)) {
            const p2 = this.cellPos(nr, nc);
            if (Math.hypot(p1.x - p2.x, p1.y - p2.y) < this.rad * 2.3) {
              stack.push([nr, nc]);
            }
          }
        }
      }
    }

    if (cluster.length >= 3) {
      for (const [r, c] of cluster) {
        const p = this.cellPos(r,c);
        cabinetImpact(this, p.x, p.y, BUBBLE_COLORS[colVal], .65);
        this.board[r][c] = -1;
      }
      this.cleared += cluster.length;
      this.score += cluster.length * 45 + (cluster.length > 4 ? 120 : 0);
      audioEngine.playSfx('combo');
    } else {
      audioEngine.playSfx('hit');
    }

    // Periodic ceiling drop every 6 shots
    if (this.shotsFired % 6 === 0) {
      this.board.pop();
      this.board.unshift(
        Array.from({ length: this.cols }, () => Math.floor(Math.random() * BUBBLE_COLORS.length))
      );
    }

    // Check overflow on bottom row
    if (this.board[this.rows - 1].some((v) => v !== -1)) {
      this.isOver = true;
      audioEngine.playSfx('error');
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#0a0f1f';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Playfield walls
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(this.ox - 20, 8, this.cols * this.rad * 2 + 28, GAME_H - 16);

    // Danger line
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(this.ox - 18, GAME_H - 64);
    ctx.lineTo(this.ox + this.cols * this.rad * 2 + 6, GAME_H - 64);
    ctx.stroke();
    ctx.setLineDash([]);

    // Bubbles
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const val = this.board[r][c];
        if (val === -1) continue;
        const pos = this.cellPos(r, c);
        ctx.fillStyle = BUBBLE_COLORS[val];
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, this.rad - 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(pos.x - 4, pos.y - 4, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Aim line
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(GAME_W / 2, GAME_H - 28);
    ctx.lineTo(GAME_W / 2 + Math.cos(this.aimAngle) * 110, GAME_H - 28 + Math.sin(this.aimAngle) * 110);
    ctx.stroke();
    ctx.setLineDash([]);

    // Flying shot
    if (this.shot) {
      ctx.fillStyle = BUBBLE_COLORS[this.shot.color];
      ctx.beginPath();
      ctx.arc(this.shot.x, this.shot.y, this.rad - 1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Launcher bubble + next preview
    ctx.fillStyle = BUBBLE_COLORS[this.currColor];
    ctx.beginPath();
    ctx.arc(GAME_W / 2, GAME_H - 28, this.rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = BUBBLE_COLORS[this.nextColor];
    ctx.beginPath();
    ctx.arc(GAME_W / 2 + 44, GAME_H - 24, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + Math.floor(this.cleared / 15),
      hudRight: `POPPED ${this.cleared}`,
      isOver: this.isOver,
      summary: `Burst ${this.cleared} glowing neon orbit bubbles.`,
    };
  }
}

// ============================================================================
// 30. NEON 2048 (slide_2048) — 4×4 Power-of-Two Tile Merger
// ============================================================================
const TILE_COLORS: Record<number, { bg: string; fg: string }> = {
  2: { bg: '#1e293b', fg: '#e2e8f0' },
  4: { bg: '#1d4ed8', fg: '#eff6ff' },
  8: { bg: '#0284c7', fg: '#f0f9ff' },
  16: { bg: '#0d9488', fg: '#f0fdfa' },
  32: { bg: '#16a34a', fg: '#f0fdf4' },
  64: { bg: '#ca8a04', fg: '#fefce8' },
  128: { bg: '#ea580c', fg: '#fff7ed' },
  256: { bg: '#dc2626', fg: '#fef2f2' },
  512: { bg: '#db2777', fg: '#fdf2f8' },
  1024: { bg: '#9333ea', fg: '#faf5ff' },
  2048: { bg: '#f59e0b', fg: '#0f172a' },
};

export class Slide2048Game implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private grid: number[][] = [];
  private score = 0;
  private maxTile = 2;
  private isOver = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.grid = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    this.score = 0;
    this.maxTile = 2;
    this.isOver = false;
    this.spawnTile();
    this.spawnTile();
  }

  private spawnTile(): void {
    const empty: Array<[number, number]> = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (this.grid[r][c] === 0) empty.push([r, c]);
      }
    }
    if (empty.length === 0) return;
    const [r, c] = empty[Math.floor(Math.random() * empty.length)];
    this.grid[r][c] = Math.random() < 0.88 ? 2 : 4;
  }

  onAction(action: MicrogameAction): void {
    if (this.isOver) return;
    if (action === 'left' || action === 'right' || action === 'up' || action === 'down') {
      const moved = this.slide(action);
      if (moved) {
        this.spawnTile();
        audioEngine.playSfx('click');
        if (!this.hasMoves()) {
          this.isOver = true;
          audioEngine.playSfx('error');
        }
      }
    }
  }

  private compressLine(line: number[]): { out: number[]; gained: number; changed: boolean } {
    const nums = line.filter((v) => v !== 0);
    const out: number[] = [];
    let gained = 0;
    for (let i = 0; i < nums.length; i++) {
      if (i + 1 < nums.length && nums[i] === nums[i + 1]) {
        const merged = nums[i] * 2;
        out.push(merged);
        gained += merged;
        if (merged > this.maxTile) this.maxTile = merged;
        i++;
      } else {
        out.push(nums[i]);
      }
    }
    while (out.length < 4) out.push(0);
    const changed = out.some((v, idx) => v !== line[idx]);
    return { out, gained, changed };
  }

  private slide(dir: 'left' | 'right' | 'up' | 'down'): boolean {
    let anyMoved = false;
    let totalGained = 0;
    for (let i = 0; i < 4; i++) {
      let line: number[] = [];
      for (let j = 0; j < 4; j++) {
        if (dir === 'left') line.push(this.grid[i][j]);
        else if (dir === 'right') line.push(this.grid[i][3 - j]);
        else if (dir === 'up') line.push(this.grid[j][i]);
        else line.push(this.grid[3 - j][i]);
      }
      const res = this.compressLine(line);
      if (res.changed) anyMoved = true;
      totalGained += res.gained;
      for (let j = 0; j < 4; j++) {
        if (dir === 'left') this.grid[i][j] = res.out[j];
        else if (dir === 'right') this.grid[i][3 - j] = res.out[j];
        else if (dir === 'up') this.grid[j][i] = res.out[j];
        else this.grid[3 - j][i] = res.out[j];
      }
    }
    if (totalGained > 0) {
      this.score += totalGained;
      audioEngine.playSfx('pickup');
    }
    return anyMoved;
  }

  private hasMoves(): boolean {
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const v = this.grid[r][c];
        if (v === 0) return true;
        if (c < 3 && this.grid[r][c + 1] === v) return true;
        if (r < 3 && this.grid[r + 1][c] === v) return true;
      }
    }
    return false;
  }

  update(_dt: number, _input: MicrogameInputState): void {
    // Turn-based discrete slides
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#090e1d';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    const size = 288;
    const ox = (GAME_W - size) / 2;
    const oy = (GAME_H - size) / 2;
    const gap = 8;
    const cell = (size - gap * 5) / 4;

    ctx.fillStyle = '#141d33';
    ctx.fillRect(ox, oy, size, size);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(ox, oy, size, size);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const v = this.grid[r][c];
        const x = ox + gap + c * (cell + gap);
        const y = oy + gap + r * (cell + gap);
        const theme = TILE_COLORS[v] || { bg: '#f59e0b', fg: '#0f172a' };
        ctx.fillStyle = v === 0 ? '#0d1424' : theme.bg;
        ctx.fillRect(x, y, cell, cell);
        if (v > 0) {
          ctx.fillStyle = theme.fg;
          ctx.font = `bold ${v >= 1024 ? 19 : v >= 128 ? 22 : 26}px monospace`;
          ctx.fillText(String(v), x + cell / 2, y + cell / 2 + 1);
        }
      }
    }
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: Math.max(1, Math.floor(Math.log2(this.maxTile)) - 1),
      hudRight: `MAX TILE ${this.maxTile}`,
      isOver: this.isOver,
      summary: `Forged a ${this.maxTile} neon tile on the 4×4 synth board.`,
    };
  }
}

// ============================================================================
// 31. CIRCUIT MEMORY (memory_grid) — Timed Neon Pair Matcher
// ============================================================================
interface MemCard {
  icon: number;
  revealed: boolean;
  matched: boolean;
}

export class MemoryGridGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private cards: MemCard[] = [];
  private cols = 4;
  private rows = 3;
  private stage = 1;
  private picked: number[] = [];
  private hideTimer = 0;
  private timeLeft = 55;
  private score = 0;
  private pairs = 0;
  private isOver = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.stage = 1;
    this.timeLeft = 55;
    this.score = 0;
    this.pairs = 0;
    this.isOver = false;
    this.setupStage();
  }

  private setupStage(): void {
    this.cols = this.stage === 1 ? 4 : this.stage === 2 ? 4 : 5;
    this.rows = this.stage === 1 ? 3 : 4;
    const total = this.cols * this.rows;
    const vals: number[] = [];
    for (let i = 0; i < total / 2; i++) {
      vals.push(i, i);
    }
    for (let i = vals.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [vals[i], vals[j]] = [vals[j], vals[i]];
    }
    this.cards = vals.map((icon) => ({ icon, revealed: false, matched: false }));
    this.picked = [];
    this.hideTimer = 0;
  }

  onAction(_action: MicrogameAction): void {
    // Pointer click driven
  }

  onClick(nx: number, ny: number): void {
    if (this.isOver || this.hideTimer > 0) return;
    const padX = 56;
    const padY = 26;
    const cw = (GAME_W - padX * 2) / this.cols;
    const ch = (GAME_H - padY * 2) / this.rows;
    const c = Math.floor((nx * GAME_W - padX) / cw);
    const r = Math.floor((ny * GAME_H - padY) / ch);
    if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) return;
    const idx = r * this.cols + c;
    const card = this.cards[idx];
    if (!card || card.revealed || card.matched) return;

    card.revealed = true;
    this.picked.push(idx);
    audioEngine.playSfx('click');

    if (this.picked.length === 2) {
      const [a, b] = this.picked;
      if (this.cards[a].icon === this.cards[b].icon) {
        this.cards[a].matched = true;
        this.cards[b].matched = true;
        this.picked = [];
        this.pairs += 1;
        this.score += 120 * this.stage;
        audioEngine.playSfx('pickup');

        if (this.cards.every((cd) => cd.matched)) {
          this.score += 300;
          this.timeLeft = Math.min(60, this.timeLeft + 18);
          this.stage += 1;
          audioEngine.playSfx('combo');
          this.setupStage();
        }
      } else {
        this.hideTimer = 0.55;
      }
    }
  }

  update(dt: number, _input: MicrogameInputState): void {
    if (this.isOver) return;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.isOver = true;
      audioEngine.playSfx('fanfare');
      return;
    }
    if (this.hideTimer > 0) {
      this.hideTimer -= dt;
      if (this.hideTimer <= 0) {
        for (const idx of this.picked) {
          this.cards[idx].revealed = false;
        }
        this.picked = [];
      }
    }
  }

  private drawGlyph(ctx: CanvasRenderingContext2D, icon: number, cx: number, cy: number): void {
    const colors = ['#38bdf8', '#f43f5e', '#facc15', '#34d399', '#c084fc', '#fb923c', '#2dd4bf', '#f472b6', '#a3e635', '#60a5fa'];
    ctx.fillStyle = colors[icon % colors.length];
    ctx.strokeStyle = colors[icon % colors.length];
    ctx.lineWidth = 3;
    const shape = icon % 5;
    if (shape === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fill();
    } else if (shape === 1) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 15);
      ctx.lineTo(cx + 15, cy + 13);
      ctx.lineTo(cx - 15, cy + 13);
      ctx.closePath();
      ctx.fill();
    } else if (shape === 2) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 15);
      ctx.lineTo(cx + 15, cy);
      ctx.lineTo(cx, cy + 15);
      ctx.lineTo(cx - 15, cy);
      ctx.closePath();
      ctx.fill();
    } else if (shape === 3) {
      ctx.fillRect(cx - 13, cy - 5, 26, 10);
      ctx.fillRect(cx - 5, cy - 13, 10, 26);
    } else {
      ctx.strokeRect(cx - 12, cy - 12, 24, 24);
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (icon >= 5) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(cx - 4, cy - 4, 8, 8);
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#090d1c';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    const padX = 56;
    const padY = 26;
    const cw = (GAME_W - padX * 2) / this.cols;
    const ch = (GAME_H - padY * 2) / this.rows;

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const card = this.cards[r * this.cols + c];
        if (!card) continue;
        const x = padX + c * cw + 5;
        const y = padY + r * ch + 5;
        const w = cw - 10;
        const h = ch - 10;

        if (card.revealed || card.matched) {
          ctx.fillStyle = card.matched ? '#132a24' : '#1b2640';
          ctx.fillRect(x, y, w, h);
          ctx.strokeStyle = card.matched ? '#34d399' : '#a78bfa';
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, w, h);
          this.drawGlyph(ctx, card.icon, x + w / 2, y + h / 2);
        } else {
          ctx.fillStyle = '#172033';
          ctx.fillRect(x, y, w, h);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x, y, w, h);
          ctx.fillStyle = 'rgba(167, 139, 250, 0.22)';
          ctx.fillRect(x + w / 2 - 5, y + h / 2 - 5, 10, 10);
        }
      }
    }
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.stage,
      hudRight: `STG ${this.stage} · ${Math.ceil(this.timeLeft)}s`,
      isOver: this.isOver,
      summary: `Matched ${this.pairs} neon circuit pairs up to Stage ${this.stage}.`,
    };
  }
}

// ============================================================================
// 32. SYNTH ECHO (simon_synth) — 4-Pad Musical Sequence Memory
// ============================================================================
export class SimonSynthGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private sequence: number[] = [];
  private phase: 'watch' | 'input' | 'pause' = 'pause';
  private stepIdx = 0;
  private timer = 0.5;
  private litPad = -1;
  private litTimer = 0;
  private score = 0;
  private round = 1;
  private isOver = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.sequence = [Math.floor(Math.random() * 4)];
    this.phase = 'pause';
    this.stepIdx = 0;
    this.timer = 0.55;
    this.litPad = -1;
    this.litTimer = 0;
    this.score = 0;
    this.round = 1;
    this.isOver = false;
  }

  private pressLane(lane: number): void {
    if (this.isOver || this.phase !== 'input') return;
    this.litPad = lane;
    this.litTimer = 0.25;
    audioEngine.playBeatNote(lane);

    if (this.sequence[this.stepIdx] === lane) {
      this.score += 50 + this.round * 15;
      this.stepIdx += 1;
      if (this.stepIdx >= this.sequence.length) {
        this.round += 1;
        this.score += 120;
        this.sequence.push(Math.floor(Math.random() * 4));
        this.phase = 'pause';
        this.timer = 0.75;
        this.stepIdx = 0;
      }
    } else {
      this.isOver = true;
      audioEngine.playSfx('error');
    }
  }

  onAction(action: MicrogameAction): void {
    if (action === 'lane0') this.pressLane(0);
    if (action === 'lane1') this.pressLane(1);
    if (action === 'lane2') this.pressLane(2);
    if (action === 'lane3') this.pressLane(3);
  }

  onClick(nx: number, ny: number): void {
    if (this.isOver || this.phase !== 'input') return;
    const x = nx * GAME_W;
    const y = ny * GAME_H;
    const col = x < GAME_W / 2 ? 0 : 1;
    const row = y < GAME_H / 2 ? 0 : 1;
    this.pressLane(row * 2 + col);
  }

  update(dt: number, _input: MicrogameInputState): void {
    if (this.isOver) return;
    if (this.litTimer > 0) {
      this.litTimer -= dt;
      if (this.litTimer <= 0) this.litPad = -1;
    }

    if (this.phase === 'pause') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.phase = 'watch';
        this.stepIdx = 0;
        this.timer = 0.15;
      }
    } else if (this.phase === 'watch') {
      this.timer -= dt;
      if (this.timer <= 0) {
        if (this.stepIdx < this.sequence.length) {
          const pad = this.sequence[this.stepIdx];
          this.litPad = pad;
          this.litTimer = Math.max(0.24, 0.44 - this.round * 0.015);
          audioEngine.playBeatNote(pad);
          this.stepIdx += 1;
          this.timer = Math.max(0.36, 0.62 - this.round * 0.02);
        } else {
          this.phase = 'input';
          this.stepIdx = 0;
        }
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#090d1b';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    const pads = [
      { x: 96, y: 44, w: 132, h: 122, color: '#38bdf8', label: 'D' },
      { x: 252, y: 44, w: 132, h: 122, color: '#f43f5e', label: 'F' },
      { x: 96, y: 190, w: 132, h: 122, color: '#fbbf24', label: 'J' },
      { x: 252, y: 190, w: 132, h: 122, color: '#e879f9', label: 'K' },
    ];

    pads.forEach((p, idx) => {
      const lit = this.litPad === idx;
      ctx.fillStyle = lit ? p.color : `${p.color}2b`;
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = lit ? 4 : 2;
      ctx.strokeRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = lit ? '#0f172a' : p.color;
      ctx.font = 'bold 26px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.label, p.x + p.w / 2, p.y + p.h / 2);
    });

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      this.phase === 'input'
        ? `YOUR TURN (${this.stepIdx}/${this.sequence.length})`
        : 'LISTEN & WATCH SEQUENCE...',
      GAME_W / 2,
      24
    );
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.round,
      hudRight: `ROUND ${this.round} · LEN ${this.sequence.length}`,
      isOver: this.isOver,
      summary: `Memorized a ${this.sequence.length}-note synth sequence.`,
    };
  }
}

// ============================================================================
// 33. LASER SWEEPER (mine_sweep) — 10×8 Arcade Minesweeper
// ============================================================================
interface SweepCell {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  adj: number;
}

export class MineSweepGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private readonly cols = 10;
  private readonly rows = 8;
  private readonly mineCount = 12;
  private readonly cell = 36;
  private readonly ox = (GAME_W - 10 * 36) / 2;
  private readonly oy = 42;
  private board: SweepCell[][] = [];
  private firstClick = true;
  private flagMode = false;
  private score = 0;
  private boardsCleared = 0;
  private isOver = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.score = 0;
    this.boardsCleared = 0;
    this.flagMode = false;
    this.isOver = false;
    this.setupBoard();
  }

  private setupBoard(): void {
    this.firstClick = true;
    this.board = Array.from({ length: this.rows }, () =>
      Array.from({ length: this.cols }, () => ({
        mine: false,
        revealed: false,
        flagged: false,
        adj: 0,
      }))
    );
  }

  private plantMines(safeR: number, safeC: number): void {
    let placed = 0;
    while (placed < this.mineCount) {
      const r = Math.floor(Math.random() * this.rows);
      const c = Math.floor(Math.random() * this.cols);
      if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
      if (this.board[r][c].mine) continue;
      this.board[r][c].mine = true;
      placed++;
    }
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        let cnt = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < this.rows && nc >= 0 && nc < this.cols && this.board[nr][nc].mine) {
              cnt++;
            }
          }
        }
        this.board[r][c].adj = cnt;
      }
    }
  }

  onAction(action: MicrogameAction): void {
    if (action === 'flagToggle' || action === 'fire') {
      this.flagMode = !this.flagMode;
      audioEngine.playSfx('click');
    }
  }

  onClick(nx: number, ny: number, isSecondary = false): void {
    if (this.isOver) return;
    const c = Math.floor((nx * GAME_W - this.ox) / this.cell);
    const r = Math.floor((ny * GAME_H - this.oy) / this.cell);
    if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) return;

    const tile = this.board[r][c];
    if (tile.revealed) return;

    if (this.flagMode || isSecondary) {
      tile.flagged = !tile.flagged;
      audioEngine.playSfx('click');
      return;
    }

    if (tile.flagged) return;

    if (this.firstClick) {
      this.firstClick = false;
      this.plantMines(r, c);
    }

    if (tile.mine) {
      tile.revealed = true;
      this.isOver = true;
      audioEngine.playSfx('error');
      return;
    }

    this.revealFlood(r, c);
    audioEngine.playSfx('pickup');

    // Check board victory
    let unrevealedSafe = 0;
    for (let rr = 0; rr < this.rows; rr++) {
      for (let cc = 0; cc < this.cols; cc++) {
        if (!this.board[rr][cc].mine && !this.board[rr][cc].revealed) unrevealedSafe++;
      }
    }
    if (unrevealedSafe === 0) {
      this.boardsCleared += 1;
      this.score += 650;
      audioEngine.playSfx('fanfare');
      this.setupBoard();
    }
  }

  private revealFlood(sr: number, sc: number): void {
    const stack: Array<[number, number]> = [[sr, sc]];
    while (stack.length > 0) {
      const [r, c] = stack.pop()!;
      const t = this.board[r][c];
      if (t.revealed || t.mine || t.flagged) continue;
      t.revealed = true;
      cabinetImpact(this, this.ox+(c+.5)*this.cell, this.oy+(r+.5)*this.cell, '#67e8f9', .25);
      this.score += 20;
      if (t.adj === 0) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < this.rows && nc >= 0 && nc < this.cols) {
              stack.push([nr, nc]);
            }
          }
        }
      }
    }
  }

  update(_dt: number, _input: MicrogameInputState): void {
    // Discrete puzzle
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#090e1c';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    ctx.fillStyle = this.flagMode ? '#fbbf24' : '#94a3b8';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      this.flagMode ? 'MODE: FLAG MINES (Space/F to Reveal)' : 'MODE: REVEAL SAFE (Space/F to Flag)',
      GAME_W / 2,
      24
    );

    const numColors = ['', '#38bdf8', '#34d399', '#f43f5e', '#c084fc', '#fb923c', '#2dd4bf', '#ffffff', '#94a3b8'];

    ctx.textBaseline = 'middle';
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const t = this.board[r][c];
        const x = this.ox + c * this.cell;
        const y = this.oy + r * this.cell;

        if (t.revealed) {
          ctx.fillStyle = t.mine ? '#7f1d1d' : '#10182b';
          ctx.fillRect(x + 1, y + 1, this.cell - 2, this.cell - 2);
          ctx.strokeStyle = '#1e293b';
          ctx.strokeRect(x + 1, y + 1, this.cell - 2, this.cell - 2);
          if (t.mine) {
            ctx.fillStyle = '#ef4444';
            ctx.beginPath();
            ctx.arc(x + this.cell / 2, y + this.cell / 2, 9, 0, Math.PI * 2);
            ctx.fill();
          } else if (t.adj > 0) {
            ctx.fillStyle = numColors[t.adj];
            ctx.font = 'bold 18px monospace';
            ctx.fillText(String(t.adj), x + this.cell / 2, y + this.cell / 2 + 1);
          }
        } else {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(x + 2, y + 2, this.cell - 4, this.cell - 4);
          ctx.strokeStyle = '#334155';
          ctx.strokeRect(x + 2, y + 2, this.cell - 4, this.cell - 4);
          if (t.flagged) {
            ctx.fillStyle = '#facc15';
            ctx.fillRect(x + 12, y + 9, 3, 18);
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath();
            ctx.moveTo(x + 15, y + 9);
            ctx.lineTo(x + 27, y + 14);
            ctx.lineTo(x + 15, y + 19);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + this.boardsCleared,
      hudRight: `${this.flagMode ? 'FLAG' : 'DIG'} · CLEARED ${this.boardsCleared}`,
      isOver: this.isOver,
      summary: `Cleared ${this.boardsCleared} full laser minefields.`,
    };
  }
}

// ============================================================================
// 34. NEON CONDUIT (pipe_flux) — Rotating Power Pipe Circuit Rush
// ============================================================================
// Bitmask ports: N=1, E=2, S=4, W=8
const PIPE_SHAPES = [
  5,  // straight N-S
  3,  // corner N-E
  7,  // tee N-E-S
  15, // cross
];

function rotateMask(mask: number, times: number): number {
  let m = mask;
  for (let i = 0; i < (times % 4); i++) {
    m = ((m << 1) & 15) | ((m & 8) ? 1 : 0);
  }
  return m;
}

export class PipeFluxGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private readonly cols = 7;
  private readonly rows = 5;
  private readonly cell = 54;
  private readonly ox = (GAME_W - 7 * 54) / 2;
  private readonly oy = 52;
  private masks: number[][] = [];
  private powered: boolean[][] = [];
  private stage = 1;
  private timeLeft = 45;
  private score = 0;
  private isOver = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.stage = 1;
    this.score = 0;
    this.isOver = false;
    this.generateStage();
  }

  private generateStage(): void {
    this.timeLeft = Math.max(24, 48 - this.stage * 3);
    this.masks = Array.from({ length: this.rows }, () =>
      Array.from({ length: this.cols }, () =>
        rotateMask(PIPE_SHAPES[Math.floor(Math.random() * PIPE_SHAPES.length)], Math.floor(Math.random() * 4))
      )
    );
    // Carve a guaranteed random path from (2,0) to (2,6) then scramble each tile's rotation
    let r = 2;
    let c = 0;
    const path: Array<[number, number]> = [[r, c]];
    const visited = new Set<string>(['2,0']);
    while (c < this.cols - 1) {
      const choices: Array<[number, number]> = [[r, c + 1]];
      if (r > 0 && !visited.has(`${r - 1},${c}`)) choices.push([r - 1, c]);
      if (r < this.rows - 1 && !visited.has(`${r + 1},${c}`)) choices.push([r + 1, c]);
      const pick = choices[Math.floor(Math.random() * choices.length)];
      r = pick[0];
      c = pick[1];
      visited.add(`${r},${c}`);
      path.push([r, c]);
    }
    while (r !== 2) {
      r += r < 2 ? 1 : -1;
      path.push([r, c]);
    }

    for (let i = 0; i < path.length; i++) {
      const [pr, pc] = path[i];
      let needed = 0;
      if (i === 0) needed |= 8; // W entry
      if (i === path.length - 1) needed |= 2; // E exit
      if (i > 0) {
        const [lr, lc] = path[i - 1];
        if (lr < pr) needed |= 1;
        if (lc > pc) needed |= 2;
        if (lr > pr) needed |= 4;
        if (lc < pc) needed |= 8;
      }
      if (i + 1 < path.length) {
        const [nr, nc] = path[i + 1];
        if (nr < pr) needed |= 1;
        if (nc > pc) needed |= 2;
        if (nr > pr) needed |= 4;
        if (nc < pc) needed |= 8;
      }
      // Scramble rotation by 1..3 steps so player actually solves it
      const scramble = 1 + Math.floor(Math.random() * 3);
      this.masks[pr][pc] = rotateMask(needed, scramble);
    }
    this.recomputePower();
  }

  private recomputePower(): boolean {
    this.powered = Array.from({ length: this.rows }, () => Array(this.cols).fill(false));
    const stack: Array<[number, number]> = [];
    if ((this.masks[2][0] & 8) !== 0) {
      stack.push([2, 0]);
    }
    while (stack.length > 0) {
      const [r, c] = stack.pop()!;
      if (this.powered[r][c]) continue;
      this.powered[r][c] = true;
      const m = this.masks[r][c];
      if ((m & 1) && r > 0 && (this.masks[r - 1][c] & 4)) stack.push([r - 1, c]);
      if ((m & 2) && c < this.cols - 1 && (this.masks[r][c + 1] & 8)) stack.push([r, c + 1]);
      if ((m & 4) && r < this.rows - 1 && (this.masks[r + 1][c] & 1)) stack.push([r + 1, c]);
      if ((m & 8) && c > 0 && (this.masks[r][c - 1] & 2)) stack.push([r, c - 1]);
    }
    return this.powered[2][this.cols - 1] && (this.masks[2][this.cols - 1] & 2) !== 0;
  }

  onAction(_action: MicrogameAction): void {
    // Pointer click driven
  }

  onClick(nx: number, ny: number): void {
    if (this.isOver) return;
    const c = Math.floor((nx * GAME_W - this.ox) / this.cell);
    const r = Math.floor((ny * GAME_H - this.oy) / this.cell);
    if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) return;

    this.masks[r][c] = rotateMask(this.masks[r][c], 1);
    audioEngine.playSfx('click');

    if (this.recomputePower()) {
      this.score += 350 + Math.round(this.timeLeft * 12);
      this.stage += 1;
      audioEngine.playSfx('combo');
      this.generateStage();
    }
  }

  update(dt: number, _input: MicrogameInputState): void {
    if (this.isOver) return;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.isOver = true;
      audioEngine.playSfx('error');
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#080d1b';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // IN and OUT markers
    ctx.fillStyle = '#22d3ee';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('IN', this.ox - 22, this.oy + 2 * this.cell + this.cell / 2 + 4);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('OUT', this.ox + this.cols * this.cell + 24, this.oy + 2 * this.cell + this.cell / 2 + 4);

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const x = this.ox + c * this.cell;
        const y = this.oy + r * this.cell;
        const cx = x + this.cell / 2;
        const cy = y + this.cell / 2;
        const m = this.masks[r][c];
        const on = this.powered[r][c];

        ctx.fillStyle = '#111a2e';
        ctx.fillRect(x + 2, y + 2, this.cell - 4, this.cell - 4);
        ctx.strokeStyle = on ? 'rgba(34, 211, 238, 0.5)' : '#1e293b';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 2, y + 2, this.cell - 4, this.cell - 4);

        ctx.strokeStyle = on ? '#22d3ee' : '#64748b';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (m & 1) {
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx, y + 4);
        }
        if (m & 2) {
          ctx.moveTo(cx, cy);
          ctx.lineTo(x + this.cell - 4, cy);
        }
        if (m & 4) {
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx, y + this.cell - 4);
        }
        if (m & 8) {
          ctx.moveTo(cx, cy);
          ctx.lineTo(x + 4, cy);
        }
        ctx.stroke();

        ctx.fillStyle = on ? '#e0f2fe' : '#475569';
        ctx.beginPath();
        ctx.arc(cx, cy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.stage,
      hudRight: `CIRCUIT ${this.stage} · ${Math.ceil(this.timeLeft)}s`,
      isOver: this.isOver,
      summary: `Completed ${this.stage - 1} high-voltage neon conduit circuits.`,
    };
  }
}
