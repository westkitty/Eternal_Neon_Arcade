import { cabinetImpact } from './cabinetEffects';
import { audioEngine } from '../game/audio';
import { GAME_H, GAME_W, MicrogameAction, MicrogameEngine, MicrogameInputState, MicrogameStatus } from './types';

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  color: string;
  explosive?: boolean;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  stuck: boolean;
  trail: Array<{ x: number; y: number }>;
}

interface Drop {
  x: number;
  y: number;
  kind: 'wide' | 'multi' | 'life';
}

export class NeonBreakerGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;

  private score = 0;
  private stage = 1;
  private lives = 3;
  private isOver = false;
  private paddleX = GAME_W / 2;
  private paddleW = 84;
  private wideTimer = 0;
  private bricks: Brick[] = [];
  private balls: Ball[] = [];
  private drops: Drop[] = [];
  private sparks: Array<{ x: number; y: number; vx: number; vy: number; life: number; color: string }> = [];

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.score = 0;
    this.stage = 1;
    this.lives = 3;
    this.isOver = false;
    this.paddleX = GAME_W / 2;
    this.paddleW = 84;
    this.wideTimer = 0;
    this.drops = [];
    this.sparks = [];
    this.buildStage(1);
    this.spawnBall(true);
  }

  private buildStage(stageNum: number): void {
    this.bricks = [];
    const cols = 10;
    const rows = 5 + Math.min(2, stageNum - 1);
    const pad = 4;
    const marginX = 24;
    const bw = (GAME_W - marginX * 2 - pad * (cols - 1)) / cols;
    const bh = 16;
    const palette = ['#f43f5e', '#fb923c', '#facc15', '#34d399', '#38bdf8', '#c084fc', '#e879f9'];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Distinct stage pattern variations
        if (stageNum % 3 === 2 && (r + c) % 4 === 0 && r > 0) continue;
        if (stageNum % 3 === 0 && (c === 4 || c === 5) && r > 1 && r < rows - 1) continue;
        const armored = r === 0 && stageNum >= 2;
        const explosive = r === 2 && (c === 2 || c === 7);
        this.bricks.push({
          x: marginX + c * (bw + pad),
          y: 42 + r * (bh + pad),
          w: bw,
          h: bh,
          hp: armored ? 2 : 1,
          maxHp: armored ? 2 : 1,
          color: explosive ? '#f8fafc' : palette[r % palette.length],
          explosive,
        });
      }
    }
  }

  private spawnBall(stuck: boolean): void {
    const speed = 250 + this.stage * 18;
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.65;
    this.balls.push({
      x: this.paddleX,
      y: GAME_H - 36,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      stuck,
      trail: [],
    });
  }

  public onAction(action: MicrogameAction): void {
    if (this.isOver) return;
    if (action === 'fire' || action === 'up') {
      for (const b of this.balls) {
        b.stuck = false;
      }
    }
  }

  public onPointer(normX: number, _normY: number, isDown: boolean): void {
    if (this.isOver) return;
    this.paddleX = Math.max(this.paddleW / 2 + 8, Math.min(GAME_W - this.paddleW / 2 - 8, normX * GAME_W));
    if (isDown) {
      for (const b of this.balls) b.stuck = false;
    }
  }

  private emitSparks(x: number, y: number, color: string): void {
    cabinetImpact(this, x, y, color, 1.15);
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 110;
      this.sparks.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 0.35, color });
    }
  }

  public update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;

    if (this.wideTimer > 0) {
      this.wideTimer -= dt;
      this.paddleW = this.wideTimer > 0 ? 118 : 84;
    }

    const pSpd = 340;
    if (input.left) this.paddleX -= pSpd * dt;
    if (input.right) this.paddleX += pSpd * dt;
    this.paddleX = Math.max(this.paddleW / 2 + 8, Math.min(GAME_W - this.paddleW / 2 - 8, this.paddleX));

    if (input.action) {
      for (const b of this.balls) b.stuck = false;
    }

    const paddleY = GAME_H - 24;

    for (let bi = this.balls.length - 1; bi >= 0; bi--) {
      const b = this.balls[bi];
      if (b.stuck) {
        b.x = this.paddleX;
        b.y = paddleY - 9;
        continue;
      }

      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 7) b.trail.shift();

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // Wall bounces
      if (b.x < 7) {
        b.x = 7;
        b.vx = Math.abs(b.vx);
        audioEngine.playSfx('paddle');
      } else if (b.x > GAME_W - 7) {
        b.x = GAME_W - 7;
        b.vx = -Math.abs(b.vx);
        audioEngine.playSfx('paddle');
      }
      if (b.y < 7) {
        b.y = 7;
        b.vy = Math.abs(b.vy);
        audioEngine.playSfx('paddle');
      }

      // Paddle bounce with angle control
      if (
        b.vy > 0 &&
        b.y >= paddleY - 8 &&
        b.y <= paddleY + 8 &&
        b.x >= this.paddleX - this.paddleW / 2 - 5 &&
        b.x <= this.paddleX + this.paddleW / 2 + 5
      ) {
        const hitRel = (b.x - this.paddleX) / (this.paddleW / 2);
        const speed = Math.min(430, Math.hypot(b.vx, b.vy) * 1.015);
        const angle = -Math.PI / 2 + hitRel * 1.08;
        b.vx = Math.cos(angle) * speed;
        b.vy = Math.sin(angle) * speed;
        b.y = paddleY - 9;
        audioEngine.playSfx('paddle');
      }

      // Brick collisions
      for (let i = this.bricks.length - 1; i >= 0; i--) {
        const br = this.bricks[i];
        if (
          b.x + 6 > br.x &&
          b.x - 6 < br.x + br.w &&
          b.y + 6 > br.y &&
          b.y - 6 < br.y + br.h
        ) {
          const overlapX = Math.min(b.x + 6 - br.x, br.x + br.w - (b.x - 6));
          const overlapY = Math.min(b.y + 6 - br.y, br.y + br.h - (b.y - 6));
          if (overlapX < overlapY) b.vx = -b.vx;
          else b.vy = -b.vy;

          br.hp -= 1;
          if (br.hp <= 0) {
            this.destroyBrick(i);
          } else {
            this.score += 30;
            audioEngine.playSfx('paddle');
          }
          break;
        }
      }

      // Fell out bottom
      if (b.y > GAME_H + 14) {
        this.balls.splice(bi, 1);
      }
    }

    if (this.balls.length === 0) {
      this.lives -= 1;
      audioEngine.playSfx('explosion');
      if (this.lives <= 0) {
        this.isOver = true;
        audioEngine.playSfx('gameOver');
      } else {
        this.spawnBall(true);
      }
    }

    // Power-up drops
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.y += 120 * dt;
      if (
        d.y >= paddleY - 10 &&
        d.y <= paddleY + 12 &&
        Math.abs(d.x - this.paddleX) <= this.paddleW / 2 + 10
      ) {
        audioEngine.playSfx('powerup');
        this.score += 100;
        if (d.kind === 'wide') {
          this.wideTimer = 11;
          this.paddleW = 118;
        } else if (d.kind === 'multi' && this.balls.length < 4) {
          this.spawnBall(false);
          this.spawnBall(false);
        } else if (d.kind === 'life') {
          this.lives = Math.min(5, this.lives + 1);
        }
        this.drops.splice(i, 1);
      } else if (d.y > GAME_H + 20) {
        this.drops.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;
      if (sp.life <= 0) this.sparks.splice(i, 1);
    }

    // Stage clear!
    if (this.bricks.length === 0) {
      this.stage += 1;
      this.score += 400;
      audioEngine.playSfx('fanfare');
      this.balls = [];
      this.buildStage(this.stage);
      this.spawnBall(true);
    }
  }

  private destroyBrick(index: number): void {
    const br = this.bricks[index];
    if (!br) return;
    this.bricks.splice(index, 1);
    this.score += br.maxHp > 1 ? 120 : 65;
    audioEngine.playSfx('brick');
    this.emitSparks(br.x + br.w / 2, br.y + br.h / 2, br.color);

    if (Math.random() < 0.16) {
      const r = Math.random();
      const kind: Drop['kind'] = r < 0.45 ? 'wide' : r < 0.85 ? 'multi' : 'life';
      this.drops.push({ x: br.x + br.w / 2, y: br.y + br.h / 2, kind });
    }

    if (br.explosive) {
      audioEngine.playSfx('explosion');
      for (let j = this.bricks.length - 1; j >= 0; j--) {
        const nb = this.bricks[j];
        if (Math.hypot(nb.x - br.x, nb.y - br.y) < 62) {
          this.emitSparks(nb.x + nb.w / 2, nb.y + nb.h / 2, '#facc15');
          this.score += 65;
          this.bricks.splice(j, 1);
        }
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#0d0a1a';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Subtle synth grid background
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < GAME_W; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, GAME_H);
      ctx.stroke();
    }
    for (let y = 0; y < GAME_H; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(GAME_W, y);
      ctx.stroke();
    }

    // Bricks
    for (const br of this.bricks) {
      ctx.fillStyle = br.color;
      ctx.fillRect(br.x, br.y, br.w, br.h);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(br.x, br.y, br.w, 3);
      if (br.hp > 1) {
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(br.x + 1, br.y + 1, br.w - 2, br.h - 2);
      }
      if (br.explosive) {
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(br.x + br.w / 2 - 4, br.y + 4, 8, 8);
      }
    }

    // Drops
    for (const d of this.drops) {
      ctx.fillStyle = d.kind === 'wide' ? '#38bdf8' : d.kind === 'multi' ? '#facc15' : '#34d399';
      ctx.fillRect(d.x - 9, d.y - 6, 18, 12);
      ctx.fillStyle = '#090d16';
      ctx.font = 'bold 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(d.kind === 'wide' ? 'W' : d.kind === 'multi' ? 'M' : '+', d.x, d.y + 3);
    }

    // Paddle
    const py = GAME_H - 24;
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(this.paddleX - this.paddleW / 2, py - 5, this.paddleW, 10);
    ctx.fillStyle = '#fda4af';
    ctx.fillRect(this.paddleX - this.paddleW / 2 + 4, py - 4, this.paddleW - 8, 3);

    // Balls + trail
    for (const b of this.balls) {
      b.trail.forEach((pt, idx) => {
        ctx.fillStyle = `rgba(251, 113, 133, ${(idx / b.trail.length) * 0.45})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const sp of this.sparks) {
      ctx.fillStyle = sp.color;
      ctx.globalAlpha = Math.max(0, sp.life * 2.6);
      ctx.fillRect(sp.x, sp.y, 3, 3);
    }
    ctx.globalAlpha = 1;

    if (this.balls.some((b) => b.stuck) && !this.isOver) {
      ctx.fillStyle = 'rgba(254, 240, 138, 0.9)';
      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PRESS SPACE OR TAP TO LAUNCH', GAME_W / 2, GAME_H - 54);
    }
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.stage,
      hudRight: `STAGE ${this.stage} · BALLS ${this.lives}`,
      isOver: this.isOver,
      summary: `Cleared up to Stage ${this.stage} with ${this.score.toLocaleString()} pts.`,
    };
  }
}
