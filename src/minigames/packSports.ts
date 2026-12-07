import { cabinetImpact } from './cabinetEffects';
import { audioEngine } from '../game/audio';
import { GAME_H, GAME_W, MicrogameAction, MicrogameEngine, MicrogameInputState, MicrogameStatus } from './types';

// 14. COSMIC PINBALL
export class CosmicPinballGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;
  private bx = 330;
  private by = 300;
  private vx = 0;
  private vy = 0;
  private inLane = true;
  private balls = 3;
  private score = 0;
  private isOver = false;
  private leftUp = false;
  private rightUp = false;
  private bumpers = [
    { x: 195, y: 115, r: 22, flash: 0, color: '#f43f5e' },
    { x: 275, y: 115, r: 22, flash: 0, color: '#38bdf8' },
    { x: 235, y: 175, r: 24, flash: 0, color: '#facc15' },
    { x: 175, y: 215, r: 16, flash: 0, color: '#c084fc' },
    { x: 295, y: 215, r: 16, flash: 0, color: '#34d399' },
  ];

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.balls = 3;
    this.score = 0;
    this.isOver = false;
    this.resetBall();
  }

  private resetBall(): void {
    this.bx = 342;
    this.by = 308;
    this.vx = 0;
    this.vy = 0;
    this.inLane = true;
  }

  public onAction(action: MicrogameAction): void {
    if (this.isOver) return;
    if (action === 'fire' || action === 'up') {
      if (this.inLane) {
        this.inLane = false;
        this.vy = -510 - Math.random() * 60;
        this.vx = -65 - Math.random() * 40;
        audioEngine.playSfx('powerup');
      }
    }
  }

  public update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    this.leftUp = input.left;
    this.rightUp = input.right;
    if (input.action && this.inLane) this.onAction('fire');

    for (const b of this.bumpers) {
      if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 4);
    }

    if (this.inLane) return;

    this.vy += 460 * dt;
    this.bx += this.vx * dt;
    this.by += this.vy * dt;

    // Table walls (playfield x = 120..356)
    const leftWall = 126;
    const rightWall = 350;
    if (this.bx < leftWall) {
      this.bx = leftWall;
      this.vx = Math.abs(this.vx) * 0.85;
    } else if (this.bx > rightWall) {
      this.bx = rightWall;
      this.vx = -Math.abs(this.vx) * 0.85;
    }
    if (this.by < 22) {
      this.by = 22;
      this.vy = Math.abs(this.vy) * 0.85;
      this.vx += (Math.random() - 0.5) * 80;
    }

    // Slanted lower apron walls feeding flippers
    if (this.by > 270 && this.bx < 176) {
      const slopeY = 270 + (this.bx - 126) * 0.72;
      if (this.by > slopeY) {
        this.by = slopeY;
        this.vx += 130 * dt + 40;
        this.vy = -Math.abs(this.vy) * 0.5;
      }
    }
    if (this.by > 270 && this.bx > 296) {
      const slopeY = 270 + (350 - this.bx) * 0.72;
      if (this.by > slopeY) {
        this.by = slopeY;
        this.vx -= 130 * dt + 40;
        this.vy = -Math.abs(this.vy) * 0.5;
      }
    }

    // Bumper collisions
    for (const bmp of this.bumpers) {
      const dx = this.bx - bmp.x;
      const dy = this.by - bmp.y;
      const dist = Math.hypot(dx, dy);
      if (dist < bmp.r + 7 && dist > 0.01) {
        const nx = dx / dist;
        const ny = dy / dist;
        this.bx = bmp.x + nx * (bmp.r + 7.5);
        this.by = bmp.y + ny * (bmp.r + 7.5);
        const speed = Math.max(290, Math.hypot(this.vx, this.vy) * 1.08);
        this.vx = nx * speed;
        this.vy = ny * speed;
        bmp.flash = 1;
        cabinetImpact(this, bmp.x, bmp.y, '#c084fc', 1.2);
        this.score += 120;
        audioEngine.playSfx('brick');
      }
    }

    // Flipper hitboxes (left: 170..226, right: 246..302 at y ~314)
    if (this.by >= 302 && this.by <= 326 && this.vy > 0) {
      if (this.bx >= 166 && this.bx <= 230) {
        this.by = 301;
        this.vy = this.leftUp ? -440 : -180;
        this.vx = this.leftUp ? (this.bx - 185) * 4.2 + 55 : this.vx * 0.7 + 40;
        this.score += 25;
        audioEngine.playSfx('paddle');
      } else if (this.bx >= 242 && this.bx <= 306) {
        this.by = 301;
        this.vy = this.rightUp ? -440 : -180;
        this.vx = this.rightUp ? (this.bx - 287) * 4.2 - 55 : this.vx * 0.7 - 40;
        this.score += 25;
        audioEngine.playSfx('paddle');
      }
    }

    // Drain
    if (this.by > GAME_H + 14) {
      this.balls -= 1;
      audioEngine.playSfx('explosion');
      if (this.balls <= 0) {
        this.isOver = true;
        audioEngine.playSfx('gameOver');
      } else {
        this.resetBall();
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#090714';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Pinball cabinet table frame
    ctx.fillStyle = '#181036';
    ctx.fillRect(118, 12, 242, GAME_H - 20);
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 3;
    ctx.strokeRect(118, 12, 242, GAME_H - 20);

    // Bumpers
    for (const b of this.bumpers) {
      ctx.fillStyle = b.flash > 0 ? '#ffffff' : b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + b.flash * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Flippers
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(172, 314);
    ctx.lineTo(224, this.leftUp ? 298 : 326);
    ctx.moveTo(300, 314);
    ctx.lineTo(248, this.rightUp ? 298 : 326);
    ctx.stroke();

    // Silverball
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(this.bx, this.by, 7, 0, Math.PI * 2);
    ctx.fill();

    if (this.inLane && !this.isOver) {
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PRESS LAUNCH / SPACE', 238, 260);
    }
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + Math.floor(this.score / 1200),
      hudRight: `BALLS ${this.balls}`,
      isOver: this.isOver,
      summary: `Silverball run finished with ${this.score.toLocaleString()} pts.`,
    };
  }
}

// 15. LASER AIR HOCKEY
export class LaserHockeyGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;
  private px = 90;
  private py = GAME_H / 2;
  private ax = GAME_W - 90;
  private ay = GAME_H / 2;
  private bx = GAME_W / 2;
  private by = GAME_H / 2;
  private bvx = 180;
  private bvy = 95;
  private playerGoals = 0;
  private aiGoals = 0;
  private score = 0;
  private isOver = false;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.playerGoals = 0;
    this.aiGoals = 0;
    this.score = 0;
    this.isOver = false;
    this.resetPuck(1);
  }

  private resetPuck(dir: number): void {
    this.bx = GAME_W / 2;
    this.by = GAME_H / 2;
    this.bvx = 170 * dir;
    this.bvy = (Math.random() - 0.5) * 140;
  }

  public onAction(_action: MicrogameAction): void {}

  public onPointer(normX: number, normY: number, isDown: boolean): void {
    if (!isDown || this.isOver) return;
    this.px = Math.max(24, Math.min(GAME_W / 2 - 22, normX * GAME_W));
    this.py = Math.max(24, Math.min(GAME_H - 24, normY * GAME_H));
  }

  public update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    const spd = 290;
    if (input.left) this.px -= spd * dt;
    if (input.right) this.px += spd * dt;
    if (input.up) this.py -= spd * dt;
    if (input.down) this.py += spd * dt;
    this.px = Math.max(24, Math.min(GAME_W / 2 - 22, this.px));
    this.py = Math.max(24, Math.min(GAME_H - 24, this.py));

    // AI mallet tracks puck smoothly
    const targetY = this.bx > GAME_W * 0.35 ? this.by : GAME_H / 2;
    this.ay += Math.sign(targetY - this.ay) * Math.min(Math.abs(targetY - this.ay), 210 * dt);
    this.ax = GAME_W - 65;

    this.bx += this.bvx * dt;
    this.by += this.bvy * dt;

    if (this.by < 14) {
      this.by = 14;
      this.bvy = Math.abs(this.bvy);
      audioEngine.playSfx('paddle');
    } else if (this.by > GAME_H - 14) {
      this.by = GAME_H - 14;
      this.bvy = -Math.abs(this.bvy);
      audioEngine.playSfx('paddle');
    }

    // Goals (center vertical opening y = 120..240)
    const inGoalY = this.by > 120 && this.by < 240;
    if (this.bx < 10) {
      if (inGoalY) {
        this.aiGoals += 1;
        audioEngine.playSfx('explosion');
        if (this.aiGoals >= 5) {
          this.isOver = true;
          audioEngine.playSfx('gameOver');
        } else {
          this.resetPuck(1);
        }
        return;
      } else {
        this.bx = 10;
        this.bvx = Math.abs(this.bvx);
      }
    } else if (this.bx > GAME_W - 10) {
      if (inGoalY) {
        this.playerGoals += 1;
        cabinetImpact(this, GAME_W-18, this.by, '#38bdf8', 2.2);
        this.score += 350;
        audioEngine.playSfx('coin');
        if (this.playerGoals >= 7) {
          this.score += 600;
          this.isOver = true;
          audioEngine.playSfx('fanfare');
        } else {
          this.resetPuck(-1);
        }
        return;
      } else {
        this.bx = GAME_W - 10;
        this.bvx = -Math.abs(this.bvx);
      }
    }

    // Mallet collisions
    for (const [mx, my, isPlayer] of [
      [this.px, this.py, true],
      [this.ax, this.ay, false],
    ] as const) {
      const dx = this.bx - mx;
      const dy = this.by - my;
      const d = Math.hypot(dx, dy);
      if (d < 28 && d > 0.01) {
        const nx = dx / d;
        const ny = dy / d;
        this.bx = mx + nx * 29;
        this.by = my + ny * 29;
        const s = Math.min(430, Math.max(250, Math.hypot(this.bvx, this.bvy) * 1.07));
        this.bvx = nx * s;
        this.bvy = ny * s;
        if (isPlayer) this.score += 20;
        audioEngine.playSfx('paddle');
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#071b22';
    ctx.fillRect(0, 0, GAME_W, GAME_H);
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, GAME_W - 16, GAME_H - 16);

    // Center line & circle
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(GAME_W / 2, 8);
    ctx.lineTo(GAME_W / 2, GAME_H - 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(GAME_W / 2, GAME_H / 2, 42, 0, Math.PI * 2);
    ctx.stroke();

    // Goals
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 120, 10, 120);
    ctx.fillRect(GAME_W - 10, 120, 10, 120);

    // Player & AI Mallets
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(this.px, this.py, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(this.ax, this.ay, 18, 0, Math.PI * 2);
    ctx.fill();

    // Glowing puck
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(this.bx, this.by, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + this.playerGoals,
      hudRight: `YOU ${this.playerGoals} - ${this.aiGoals} CPU`,
      isOver: this.isOver,
      summary: `Final match score ${this.playerGoals}-${this.aiGoals} (${this.score.toLocaleString()} pts).`,
    };
  }
}

// 16. FIGHTER CLASH (1v1 Fighting Game)
export class FighterClashGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;
  private px = 140;
  private py = 270;
  private pvy = 0;
  private php = 100;
  private patk = 0;
  private ex = 340;
  private ey = 270;
  private ehp = 100;
  private eatk = 0;
  private ecd = 0.8;
  private round = 1;
  private score = 0;
  private isOver = false;
  private hitFlash = 0;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.round = 1;
    this.score = 0;
    this.isOver = false;
    this.startRound();
  }

  private startRound(): void {
    this.px = 140;
    this.py = 270;
    this.pvy = 0;
    this.php = 100;
    this.patk = 0;
    this.ex = 340;
    this.ey = 270;
    this.ehp = 90 + this.round * 15;
    this.eatk = 0;
    this.ecd = 0.7;
  }

  public onAction(action: MicrogameAction): void {
    if (this.isOver) return;
    if (action === 'up' && this.py >= 269) {
      this.pvy = -340;
    } else if (action === 'fire' && this.patk <= 0) {
      this.patk = 0.24;
      audioEngine.playSfx('laser');
      if (Math.abs(this.px - this.ex) < 64 && Math.abs(this.py - this.ey) < 42) {
        const dmg = 14 + (this.py < 250 ? 6 : 0);
        this.ehp = Math.max(0, this.ehp - dmg);
        this.ex += Math.sign(this.ex - this.px || 1) * 20;
        this.score += dmg * 10;
        cabinetImpact(this, this.ex, this.py-20, '#fb7185', 1.6);
        this.hitFlash = 0.16;
        audioEngine.playSfx('brick');
        if (this.ehp <= 0) {
          this.score += 500;
          this.round += 1;
          audioEngine.playSfx('fanfare');
          this.startRound();
        }
      }
    }
  }

  public update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    if (this.patk > 0) this.patk -= dt;
    if (this.eatk > 0) this.eatk -= dt;
    if (this.hitFlash > 0) this.hitFlash -= dt;

    const blocking = input.down;
    if (!blocking) {
      if (input.left) this.px -= 210 * dt;
      if (input.right) this.px += 210 * dt;
    }
    if (input.up && this.py >= 269) this.pvy = -340;
    this.pvy += 880 * dt;
    this.py = Math.min(270, this.py + this.pvy * dt);
    this.px = Math.max(36, Math.min(GAME_W - 36, this.px));

    // Rival AI
    const dist = this.px - this.ex;
    if (Math.abs(dist) > 52) {
      this.ex += Math.sign(dist) * (120 + this.round * 14) * dt;
    }
    this.ex = Math.max(36, Math.min(GAME_W - 36, this.ex));

    this.ecd -= dt;
    if (this.ecd <= 0 && Math.abs(dist) < 62) {
      this.eatk = 0.25;
      this.ecd = Math.max(0.45, 1.15 - this.round * 0.09);
      const dmg = blocking ? 3 : 12 + this.round * 2;
      this.php = Math.max(0, this.php - dmg);
      audioEngine.playSfx(blocking ? 'paddle' : 'explosion');
      if (this.php <= 0) {
        this.isOver = true;
        audioEngine.playSfx('gameOver');
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    // Sunset dojo backdrop
    const g = ctx.createLinearGradient(0, 0, 0, GAME_H);
    g.addColorStop(0, '#1f102e');
    g.addColorStop(0.75, '#4c1d2e');
    g.addColorStop(1, '#1e293b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, GAME_W, GAME_H);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 290, GAME_W, 70);

    // Health bars
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(20, 18, 180, 16);
    ctx.fillRect(GAME_W - 200, 18, 180, 16);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(22, 20, 176 * (this.php / 100), 12);
    ctx.fillStyle = '#f43f5e';
    const maxEhp = 90 + this.round * 15;
    ctx.fillRect(GAME_W - 198, 20, 176 * (this.ehp / maxEhp), 12);

    // Player fighter
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(this.px - 14, this.py - 32, 28, 46);
    ctx.fillStyle = '#f5cfa0';
    ctx.fillRect(this.px - 10, this.py - 48, 20, 16);
    if (this.patk > 0) {
      ctx.fillStyle = '#fde047';
      ctx.fillRect(this.px + (this.ex >= this.px ? 14 : -38), this.py - 26, 24, 10);
    }

    // Rival fighter
    ctx.fillStyle = this.hitFlash > 0 ? '#ffffff' : '#f43f5e';
    ctx.fillRect(this.ex - 14, this.ey - 32, 28, 46);
    ctx.fillStyle = '#f1c27d';
    ctx.fillRect(this.ex - 10, this.ey - 48, 20, 16);
    if (this.eatk > 0) {
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(this.ex + (this.px >= this.ex ? 14 : -38), this.ey - 26, 24, 10);
    }
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.round,
      hudRight: `ROUND ${this.round} · HP ${this.php}%`,
      isOver: this.isOver,
      summary: `Reached Dojo Round ${this.round} (${this.score.toLocaleString()} pts).`,
    };
  }
}

// 17. NEON STRIKE BOWLING (5-frame bowling)
export class NeonBowlingGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;
  private phase: 'aim' | 'power' | 'roll' = 'aim';
  private aimX = GAME_W / 2;
  private aimDir = 1;
  private power = 0.5;
  private powerDir = 1;
  private bx = GAME_W / 2;
  private by = 320;
  private bvx = 0;
  private bvy = 0;
  private frame = 1;
  private score = 0;
  private isOver = false;
  private pins: Array<{ x: number; y: number; down: boolean }> = [];

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.frame = 1;
    this.score = 0;
    this.isOver = false;
    this.setupFrame();
  }

  private setupFrame(): void {
    this.phase = 'aim';
    this.aimX = GAME_W / 2;
    this.bx = GAME_W / 2;
    this.by = 320;
    this.pins = [];
    const rows = [1, 2, 3, 4];
    rows.forEach((count, r) => {
      const y = 94 - r * 18;
      const startX = GAME_W / 2 - ((count - 1) * 22) / 2;
      for (let c = 0; c < count; c++) {
        this.pins.push({ x: startX + c * 22, y, down: false });
      }
    });
  }

  public onClick(): void {
    this.onAction('fire');
  }

  public onAction(action: MicrogameAction): void {
    if (this.isOver || (action !== 'fire' && action !== 'up')) return;
    if (this.phase === 'aim') {
      this.phase = 'power';
      audioEngine.playSfx('click');
    } else if (this.phase === 'power') {
      this.phase = 'roll';
      this.bx = this.aimX;
      this.by = 320;
      this.bvx = (GAME_W / 2 - this.aimX) * 0.25;
      this.bvy = -(220 + this.power * 210);
      audioEngine.playSfx('drop');
    }
  }

  public update(dt: number, _input: MicrogameInputState): void {
    if (this.isOver) return;
    if (this.phase === 'aim') {
      this.aimX += this.aimDir * 175 * dt;
      if (this.aimX > GAME_W / 2 + 72) this.aimDir = -1;
      if (this.aimX < GAME_W / 2 - 72) this.aimDir = 1;
    } else if (this.phase === 'power') {
      this.power += this.powerDir * 1.65 * dt;
      if (this.power >= 1) {
        this.power = 1;
        this.powerDir = -1;
      } else if (this.power <= 0.15) {
        this.power = 0.15;
        this.powerDir = 1;
      }
    } else if (this.phase === 'roll') {
      this.bx += this.bvx * dt;
      this.by += this.bvy * dt;
      for (const p of this.pins) {
        if (!p.down && Math.hypot(this.bx - p.x, this.by - p.y) < 19) {
          p.down = true;
          cabinetImpact(this, p.x, p.y, '#fbbf24', .9);
          this.score += 35;
          audioEngine.playSfx('brick');
          // Chain knock nearby pins
          for (const nb of this.pins) {
            if (!nb.down && Math.hypot(nb.x - p.x, nb.y - p.y) < 28 && Math.random() < 0.5 + this.power * 0.45) {
              nb.down = true;
              this.score += 35;
            }
          }
        }
      }

      if (this.by < 26) {
        const downed = this.pins.filter((p) => p.down).length;
        if (downed === 10) {
          this.score += 250;
          audioEngine.playSfx('fanfare');
        }
        if (this.frame >= 5) {
          this.isOver = true;
        } else {
          this.frame += 1;
          this.setupFrame();
        }
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#0c0a20';
    ctx.fillRect(0, 0, GAME_W, GAME_H);
    // UV Bowling lane
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(GAME_W / 2 - 86, 20, 172, GAME_H - 30);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.strokeRect(GAME_W / 2 - 86, 20, 172, GAME_H - 30);

    for (const p of this.pins) {
      if (p.down) continue;
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(p.x - 4, p.y - 1, 8, 2);
    }

    // Ball
    const drawX = this.phase === 'roll' ? this.bx : this.aimX;
    const drawY = this.phase === 'roll' ? this.by : 320;
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(drawX, drawY, 12, 0, Math.PI * 2);
    ctx.fill();

    // Power meter
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(GAME_W - 44, 70, 18, 200);
    ctx.fillStyle = '#34d399';
    ctx.fillRect(GAME_W - 42, 70 + 200 * (1 - this.power), 14, 200 * this.power);

    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      this.phase === 'aim' ? 'TAP TO LOCK AIM' : this.phase === 'power' ? 'TAP TO ROLL!' : 'ROLLING!',
      GAME_W / 2,
      GAME_H - 8
    );
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.frame,
      hudRight: `FRAME ${this.frame}/5`,
      isOver: this.isOver,
      summary: `Bowled 5 frames for ${this.score.toLocaleString()} pts.`,
    };
  }
}

// 18. ARCADE HOOP FEVER (Basketball Shootout)
export class HoopFeverGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;
  private hoopX = GAME_W / 2;
  private hoopDir = 1;
  private meter = 0;
  private meterDir = 1;
  private ball: { x: number; y: number; vx: number; vy: number } | null = null;
  private timeLeft = 40;
  private streak = 0;
  private score = 0;
  private isOver = false;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.hoopX = GAME_W / 2;
    this.meter = 0;
    this.ball = null;
    this.timeLeft = 40;
    this.streak = 0;
    this.score = 0;
    this.isOver = false;
  }

  public onClick(): void {
    this.onAction('fire');
  }

  public onAction(action: MicrogameAction): void {
    if (this.isOver || this.ball || (action !== 'fire' && action !== 'up')) return;
    // Sweet spot is meter 0.42..0.64
    const accuracy = 1 - Math.abs(this.meter - 0.53) * 3.1;
    const vx = (this.hoopX - GAME_W / 2) * 1.15 + (1 - Math.max(0, accuracy)) * (Math.random() > 0.5 ? 70 : -70);
    this.ball = { x: GAME_W / 2, y: 318, vx, vy: -460 };
    audioEngine.playSfx('paddle');
  }

  public update(dt: number, _input: MicrogameInputState): void {
    if (this.isOver) return;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    this.hoopX += this.hoopDir * (75 + this.streak * 10) * dt;
    if (this.hoopX > GAME_W - 86) this.hoopDir = -1;
    if (this.hoopX < 86) this.hoopDir = 1;

    this.meter += this.meterDir * 1.55 * dt;
    if (this.meter >= 1) {
      this.meter = 1;
      this.meterDir = -1;
    } else if (this.meter <= 0) {
      this.meter = 0;
      this.meterDir = 1;
    }

    if (this.ball) {
      this.ball.vy += 650 * dt;
      this.ball.x += this.ball.vx * dt;
      this.ball.y += this.ball.vy * dt;
      if (this.ball.vy > 0 && Math.abs(this.ball.y - 110) < 14 && Math.abs(this.ball.x - this.hoopX) < 30) {
        this.streak += 1;
        this.score += 100 + this.streak * 40;
        cabinetImpact(this, this.hoopX, 110, '#fb923c', 1.6);
        this.ball = null;
        audioEngine.playSfx('coin');
      } else if (this.ball.y > GAME_H + 15) {
        this.streak = 0;
        this.ball = null;
        audioEngine.playSfx('noteMiss');
      }
    }

    if (this.timeLeft <= 0) {
      this.isOver = true;
      audioEngine.playSfx('fanfare');
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#140f24';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Backboard & glowing rim
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(this.hoopX - 36, 56, 72, 48);
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 3;
    ctx.strokeRect(this.hoopX - 18, 72, 36, 26);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(this.hoopX - 24, 102, 48, 6);

    // Timing bar at bottom
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(90, 332, 300, 14);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(90 + 300 * 0.41, 332, 300 * 0.24, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(90 + this.meter * 294, 329, 6, 20);

    // Basketball
    const bx = this.ball ? this.ball.x : GAME_W / 2;
    const by = this.ball ? this.ball.y : 302;
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(bx, by, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#431407';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + Math.floor(this.streak / 3),
      hudRight: `STREAK ${this.streak} · ${this.timeLeft.toFixed(1)}s`,
      isOver: this.isOver,
      summary: `Shot clock finished with ${this.score.toLocaleString()} pts.`,
    };
  }
}

// 19. HYPER RALLY (Arcade Pong)
export class CyberPongGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;
  private py = GAME_H / 2;
  private ay = GAME_H / 2;
  private bx = GAME_W / 2;
  private by = GAME_H / 2;
  private vx = -210;
  private vy = 110;
  private lives = 4;
  private rally = 0;
  private score = 0;
  private isOver = false;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.py = GAME_H / 2;
    this.ay = GAME_H / 2;
    this.lives = 4;
    this.rally = 0;
    this.score = 0;
    this.isOver = false;
    this.serve();
  }

  private serve(): void {
    this.bx = GAME_W / 2;
    this.by = GAME_H / 2;
    this.vx = -205;
    this.vy = (Math.random() - 0.5) * 180;
  }

  public onAction(_action: MicrogameAction): void {}

  public onPointer(_nx: number, ny: number, isDown: boolean): void {
    if (isDown) this.py = Math.max(38, Math.min(GAME_H - 38, ny * GAME_H));
  }

  public update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    if (input.up || input.left) this.py -= 310 * dt;
    if (input.down || input.right) this.py += 310 * dt;
    this.py = Math.max(38, Math.min(GAME_H - 38, this.py));

    this.ay += Math.sign(this.by - this.ay) * Math.min(Math.abs(this.by - this.ay), (210 + this.rally * 8) * dt);
    this.bx += this.vx * dt;
    this.by += this.vy * dt;

    if (this.by < 10) {
      this.by = 10;
      this.vy = Math.abs(this.vy);
      audioEngine.playSfx('paddle');
    } else if (this.by > GAME_H - 10) {
      this.by = GAME_H - 10;
      this.vy = -Math.abs(this.vy);
      audioEngine.playSfx('paddle');
    }

    if (this.vx < 0 && this.bx <= 34 && this.bx >= 18 && Math.abs(this.by - this.py) < 42) {
      this.vx = Math.min(430, Math.abs(this.vx) * 1.07);
      this.vy += (this.by - this.py) * 4.5;
      this.rally += 1;
      this.score += 60 + this.rally * 10;
      cabinetImpact(this, this.bx, this.by, '#38bdf8', .75);
      audioEngine.playSfx('paddle');
    } else if (this.vx > 0 && this.bx >= GAME_W - 34 && this.bx <= GAME_W - 18 && Math.abs(this.by - this.ay) < 42) {
      this.vx = -Math.abs(this.vx);
      audioEngine.playSfx('paddle');
    }

    if (this.bx < 0) {
      this.lives -= 1;
      this.rally = 0;
      audioEngine.playSfx('explosion');
      if (this.lives <= 0) {
        this.isOver = true;
        audioEngine.playSfx('gameOver');
      } else {
        this.serve();
      }
    } else if (this.bx > GAME_W) {
      this.score += 300;
      audioEngine.playSfx('coin');
      this.serve();
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#07111a';
    ctx.fillRect(0, 0, GAME_W, GAME_H);
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.25)';
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(GAME_W / 2, 0);
    ctx.lineTo(GAME_W / 2, GAME_H);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#06b6d4';
    ctx.fillRect(18, this.py - 36, 10, 72);
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(GAME_W - 28, this.ay - 36, 10, 72);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(this.bx - 5, this.by - 5, 10, 10);
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + Math.floor(this.rally / 5),
      hudRight: `RALLY ${this.rally} · LIVES ${this.lives}`,
      isOver: this.isOver,
      summary: `Hyper Rally ended with ${this.score.toLocaleString()} pts.`,
    };
  }
}

// 20. PIXEL SLUGGER (Home Run Derby)
export class HomeRunDerbyGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;
  private pitchesLeft = 10;
  private ballY = 72;
  private ballX = GAME_W / 2;
  private pitchSpd = 210;
  private curve = 0;
  private hitState: 'pitch' | 'flight' = 'pitch';
  private flightVx = 0;
  private flightVy = 0;
  private swingTimer = 0;
  private banner = 'SWING AT THE PLATE!';
  private score = 0;
  private homeRuns = 0;
  private isOver = false;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.pitchesLeft = 10;
    this.score = 0;
    this.homeRuns = 0;
    this.isOver = false;
    this.banner = 'SWING AT THE PLATE!';
    this.nextPitch();
  }

  private nextPitch(): void {
    if (this.pitchesLeft <= 0) {
      this.isOver = true;
      audioEngine.playSfx('fanfare');
      return;
    }
    this.hitState = 'pitch';
    this.ballX = GAME_W / 2;
    this.ballY = 66;
    this.pitchSpd = 185 + Math.random() * 145;
    this.curve = (Math.random() - 0.5) * 45;
  }

  public onClick(): void {
    this.onAction('fire');
  }

  public onAction(action: MicrogameAction): void {
    if (this.isOver || this.hitState !== 'pitch' || (action !== 'fire' && action !== 'up')) return;
    this.swingTimer = 0.2;
    const delta = Math.abs(this.ballY - 285);
    this.pitchesLeft -= 1;
    if (delta < 16) {
      this.score += 450;
      this.homeRuns += 1;
      this.banner = 'HOME RUN! +450';
      this.hitState = 'flight';
      this.flightVx = (Math.random() - 0.5) * 90;
      this.flightVy = -390;
      audioEngine.playSfx('fanfare');
    } else if (delta < 36) {
      this.score += 180;
      this.banner = 'LINE DRIVE! +180';
      this.hitState = 'flight';
      this.flightVx = (Math.random() - 0.5) * 180;
      this.flightVy = -260;
      audioEngine.playSfx('brick');
    } else {
      this.banner = 'STRIKE!';
      audioEngine.playSfx('noteMiss');
      this.nextPitch();
    }
  }

  public update(dt: number, _input: MicrogameInputState): void {
    if (this.isOver) return;
    if (this.swingTimer > 0) this.swingTimer -= dt;

    if (this.hitState === 'pitch') {
      this.ballY += this.pitchSpd * dt;
      this.ballX += Math.sin(this.ballY * 0.03) * this.curve * dt;
      if (this.ballY > 336) {
        this.pitchesLeft -= 1;
        this.banner = 'CALLED STRIKE!';
        audioEngine.playSfx('noteMiss');
        this.nextPitch();
      }
    } else {
      this.ballX += this.flightVx * dt;
      this.ballY += this.flightVy * dt;
      if (this.ballY < -10) {
        this.nextPitch();
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#0d2617';
    ctx.fillRect(0, 0, GAME_W, GAME_H);
    // Outfield wall & diamond dirt
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(GAME_W / 2, 310, 250, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    // Strike plate zone
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
    ctx.lineWidth = 2;
    ctx.strokeRect(GAME_W / 2 - 28, 272, 56, 26);

    // Pitcher mound
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.arc(GAME_W / 2, 72, 16, 0, Math.PI * 2);
    ctx.fill();

    // Bat swing arc
    ctx.strokeStyle = this.swingTimer > 0 ? '#fde047' : '#d97706';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(GAME_W / 2 - 44, 294);
    ctx.lineTo(this.swingTimer > 0 ? GAME_W / 2 + 24 : GAME_W / 2 - 28, this.swingTimer > 0 ? 276 : 318);
    ctx.stroke();

    // Baseball
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(this.ballX, this.ballY, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 12px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(this.banner, GAME_W / 2, 342);
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + this.homeRuns,
      hudRight: `HR ${this.homeRuns} · PITCHES ${this.pitchesLeft}`,
      isOver: this.isOver,
      summary: `Crushed ${this.homeRuns} Home Runs for ${this.score.toLocaleString()} pts!`,
    };
  }
}
