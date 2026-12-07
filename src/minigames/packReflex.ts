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
// 21. NEON CLAW MASTER (claw_crane_game) — Gantry plushie & capsule grabber
// ============================================================================
interface ClawPrize {
  x: number;
  y: number;
  vx: number;
  r: number;
  kind: 'plush' | 'capsule' | 'gold' | 'star';
  color: string;
  pts: number;
  grabbed: boolean;
  collected: boolean;
}

export class ClawCraneGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private score = 0;
  private grabsLeft = 6;
  private clawX = 240;
  private clawY = 58;
  private phase: 'aim' | 'drop' | 'grab' | 'raise' | 'return' | 'release' = 'aim';
  private phaseTimer = 0;
  private prizes: ClawPrize[] = [];
  private heldPrize: ClawPrize | null = null;
  private flash = 0;
  private isOver = false;
  private caughtCount = 0;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.score = 0;
    this.grabsLeft = 6;
    this.clawX = 240;
    this.clawY = 58;
    this.phase = 'aim';
    this.phaseTimer = 0;
    this.heldPrize = null;
    this.flash = 0;
    this.isOver = false;
    this.caughtCount = 0;
    this.spawnPrizes();
  }

  private spawnPrizes(): void {
    this.prizes = [];
    const specs: Array<{ kind: ClawPrize['kind']; color: string; pts: number; r: number }> = [
      { kind: 'plush', color: '#f472b6', pts: 180, r: 16 },
      { kind: 'capsule', color: '#38bdf8', pts: 140, r: 14 },
      { kind: 'plush', color: '#a78bfa', pts: 200, r: 16 },
      { kind: 'gold', color: '#fbbf24', pts: 420, r: 13 },
      { kind: 'star', color: '#34d399', pts: 280, r: 15 },
      { kind: 'capsule', color: '#fb7185', pts: 150, r: 14 },
      { kind: 'plush', color: '#22d3ee', pts: 190, r: 16 },
      { kind: 'gold', color: '#facc15', pts: 460, r: 12 },
      { kind: 'star', color: '#c084fc', pts: 300, r: 15 },
    ];
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      const row = i % 2;
      this.prizes.push({
        x: 130 + ((i * 38) % 310),
        y: row === 0 ? 278 : 308,
        vx: (i % 3 === 0 ? 1 : -1) * (24 + (i % 4) * 14),
        r: s.r,
        kind: s.kind,
        color: s.color,
        pts: s.pts,
        grabbed: false,
        collected: false,
      });
    }
  }

  onAction(action: MicrogameAction): void {
    if (this.isOver) return;
    if (action === 'fire' && this.phase === 'aim') {
      this.phase = 'drop';
      audioEngine.playSfx('click');
    }
  }

  onPointer(nx: number, _ny: number, isDown: boolean): void {
    if (this.isOver || this.phase !== 'aim') return;
    if (isDown) {
      this.clawX = Math.max(115, Math.min(GAME_W - 36, nx * GAME_W));
    }
  }

  onClick(nx: number, ny: number): void {
    if (this.isOver || this.phase !== 'aim') return;
    if (ny > 0.25) {
      this.clawX = Math.max(115, Math.min(GAME_W - 36, nx * GAME_W));
      this.phase = 'drop';
      audioEngine.playSfx('click');
    }
  }

  update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    this.flash = Math.max(0, this.flash - dt * 2.5);

    // Conveyor-like subtle prize drift inside glass cabinet
    for (const p of this.prizes) {
      if (p.grabbed || p.collected) continue;
      p.x += p.vx * dt;
      if (p.x < 120) {
        p.x = 120;
        p.vx = Math.abs(p.vx);
      } else if (p.x > GAME_W - 36) {
        p.x = GAME_W - 36;
        p.vx = -Math.abs(p.vx);
      }
    }

    if (this.phase === 'aim') {
      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      this.clawX = Math.max(115, Math.min(GAME_W - 36, this.clawX + dir * 210 * dt));
    } else if (this.phase === 'drop') {
      this.clawY += 230 * dt;
      // Check prize contact
      for (const p of this.prizes) {
        if (p.collected) continue;
        if (Math.hypot(p.x - this.clawX, p.y - (this.clawY + 18)) < p.r + 12) {
          this.heldPrize = p;
          p.grabbed = true;
          this.phase = 'grab';
          this.phaseTimer = 0.25;
          audioEngine.playSfx('pickup');
          break;
        }
      }
      if (this.phase === 'drop' && this.clawY >= 304) {
        this.phase = 'grab';
        this.phaseTimer = 0.22;
      }
    } else if (this.phase === 'grab') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = 'raise';
      }
    } else if (this.phase === 'raise') {
      this.clawY -= 195 * dt;
      if (this.heldPrize) {
        this.heldPrize.x = this.clawX;
        this.heldPrize.y = this.clawY + 20;
      }
      if (this.clawY <= 58) {
        this.clawY = 58;
        this.phase = this.heldPrize ? 'return' : 'release';
        this.phaseTimer = 0.25;
      }
    } else if (this.phase === 'return') {
      const targetX = 62;
      const dx = targetX - this.clawX;
      if (Math.abs(dx) < 220 * dt) {
        this.clawX = targetX;
        this.phase = 'release';
        this.phaseTimer = 0.3;
      } else {
        this.clawX += Math.sign(dx) * 220 * dt;
      }
      if (this.heldPrize) {
        this.heldPrize.x = this.clawX;
        this.heldPrize.y = this.clawY + 20;
      }
    } else if (this.phase === 'release') {
      if (this.heldPrize) {
        this.heldPrize.y += 320 * dt;
        if (this.heldPrize.y >= 310) {
          this.heldPrize.collected = true;
          cabinetImpact(this, this.heldPrize.x, this.heldPrize.y, '#fbbf24', 1.5);
          this.score += this.heldPrize.pts;
          this.caughtCount += 1;
          this.flash = 1;
          audioEngine.playSfx('combo');
          this.heldPrize = null;
          this.finishGrab();
        }
      } else {
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.finishGrab();
        }
      }
    }
  }

  private finishGrab(): void {
    this.grabsLeft -= 1;
    if (this.prizes.every((p) => p.collected)) {
      this.score += 500;
      this.spawnPrizes();
    }
    if (this.grabsLeft <= 0) {
      this.isOver = true;
      audioEngine.playSfx('fanfare');
    } else {
      this.clawX = Math.max(130, this.clawX);
      this.phase = 'aim';
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    // Cabinet backdrop
    ctx.fillStyle = '#0e1124';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Neon cabinet lights
    ctx.strokeStyle = 'rgba(244, 114, 182, 0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, GAME_W - 28, GAME_H - 28);

    // Top rail
    ctx.fillStyle = '#334155';
    ctx.fillRect(24, 34, GAME_W - 48, 8);
    ctx.fillStyle = '#f472b6';
    ctx.fillRect(24, 34, GAME_W - 48, 2);

    // Prize chute (left)
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(24, 210, 74, 130);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 210, 74, 130);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PRIZE', 61, 232);
    ctx.fillText('CHUTE', 61, 246);

    // Glass floor deck
    ctx.fillStyle = '#172038';
    ctx.fillRect(102, 260, GAME_W - 122, 80);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.fillRect(102, 260, GAME_W - 122, 3);

    // Prizes
    for (const p of this.prizes) {
      if (p.collected) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      ctx.fill();
      if (p.kind === 'plush') {
        // Cute pixel ears + eyes
        ctx.beginPath();
        ctx.arc(-p.r * 0.65, -p.r * 0.72, 5, 0, Math.PI * 2);
        ctx.arc(p.r * 0.65, -p.r * 0.72, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-5, -3, 3, 3);
        ctx.fillRect(2, -3, 3, 3);
      } else if (p.kind === 'capsule') {
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.beginPath();
        ctx.arc(0, 0, p.r, Math.PI, 0);
        ctx.fill();
      } else if (p.kind === 'gold') {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.strokeRect(-7, -7, 14, 14);
      } else {
        ctx.fillStyle = '#ecfeff';
        ctx.fillRect(-3, -8, 6, 16);
        ctx.fillRect(-8, -3, 16, 6);
      }
      ctx.restore();
    }

    // Gantry trolley & cable
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(this.clawX - 14, 28, 28, 16);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(this.clawX, 44);
    ctx.lineTo(this.clawX, this.clawY);
    ctx.stroke();

    // Claw prongs
    const closed = this.phase === 'grab' || this.phase === 'raise' || this.phase === 'return';
    const spread = closed ? 10 : 19;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(this.clawX, this.clawY);
    ctx.lineTo(this.clawX - spread, this.clawY + 14);
    ctx.lineTo(this.clawX - spread * 0.55, this.clawY + 26);
    ctx.moveTo(this.clawX, this.clawY);
    ctx.lineTo(this.clawX + spread, this.clawY + 14);
    ctx.lineTo(this.clawX + spread * 0.55, this.clawY + 26);
    ctx.stroke();

    if (this.flash > 0) {
      ctx.fillStyle = `rgba(250, 204, 21, ${this.flash * 0.22})`;
      ctx.fillRect(0, 0, GAME_W, GAME_H);
    }
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + Math.floor(this.caughtCount / 3),
      hudRight: `GRABS ${this.grabsLeft} · WON ${this.caughtCount}`,
      isOver: this.isOver,
      summary: `Hauled ${this.caughtCount} glowing prizes from the neon gantry.`,
    };
  }
}

// ============================================================================
// 22. CYBER WHACK (mole_bop) — 3×3 Neon Pod Bot Bopper
// ============================================================================
interface PodSlot {
  cx: number;
  cy: number;
  active: boolean;
  kind: 'bot' | 'gold' | 'bomb';
  timer: number;
  maxTimer: number;
  pop: number;
  hitFlash: number;
}

export class MoleBopGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private pods: PodSlot[] = [];
  private score = 0;
  private combo = 0;
  private timeLeft = 40;
  private spawnTimer = 0.4;
  private bops = 0;
  private isOver = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.pods = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        this.pods.push({
          cx: 120 + c * 120,
          cy: 96 + r * 92,
          active: false,
          kind: 'bot',
          timer: 0,
          maxTimer: 1,
          pop: 0,
          hitFlash: 0,
        });
      }
    }
    this.score = 0;
    this.combo = 0;
    this.timeLeft = 40;
    this.spawnTimer = 0.3;
    this.bops = 0;
    this.isOver = false;
  }

  onAction(action: MicrogameAction): void {
    if (this.isOver) return;
    // Allow keyboard fire to hit the oldest active safe bot for accessibility
    if (action === 'fire') {
      const target = this.pods.find((p) => p.active && p.kind !== 'bomb');
      if (target) this.whackPod(target);
    }
  }

  onClick(nx: number, ny: number): void {
    if (this.isOver) return;
    const x = nx * GAME_W;
    const y = ny * GAME_H;
    for (const p of this.pods) {
      if (p.active && Math.hypot(x - p.cx, y - (p.cy - 10)) < 42) {
        this.whackPod(p);
        return;
      }
    }
  }

  private whackPod(p: PodSlot): void {
    p.active = false;
    p.hitFlash = 1;
    if (p.kind === 'bomb') {
      this.score = Math.max(0, this.score - 120);
      this.combo = 0;
      audioEngine.playSfx('error');
    } else {
      this.combo += 1;
      this.bops += 1;
      const base = p.kind === 'gold' ? 180 : 75;
      cabinetImpact(this, p.cx, p.cy, p.kind === 'gold' ? '#facc15' : '#f472b6', p.kind === 'gold' ? 2 : 1);
      this.score += base + Math.min(120, this.combo * 12);
      audioEngine.playSfx(p.kind === 'gold' ? 'combo' : 'hit');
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

    const pace = 1 + (40 - this.timeLeft) / 36;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const idle = this.pods.filter((p) => !p.active);
      if (idle.length > 0) {
        const pick = idle[Math.floor(Math.random() * idle.length)];
        const roll = Math.random();
        pick.active = true;
        pick.kind = roll < 0.16 ? 'gold' : roll < 0.34 ? 'bomb' : 'bot';
        pick.maxTimer = Math.max(0.58, (pick.kind === 'gold' ? 0.9 : 1.35) / pace);
        pick.timer = pick.maxTimer;
        pick.pop = 0;
      }
      this.spawnTimer = Math.max(0.24, 0.72 / pace);
    }

    for (const p of this.pods) {
      p.hitFlash = Math.max(0, p.hitFlash - dt * 3.5);
      if (p.active) {
        p.pop = Math.min(1, p.pop + dt * 8);
        p.timer -= dt;
        if (p.timer <= 0) {
          p.active = false;
          if (p.kind !== 'bomb') this.combo = 0;
        }
      } else {
        p.pop = Math.max(0, p.pop - dt * 8);
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#0d1020';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Subtle deck grid
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.12)';
    ctx.lineWidth = 1;
    for (let x = 40; x < GAME_W; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, GAME_H);
      ctx.stroke();
    }

    for (const p of this.pods) {
      // Pod well
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.ellipse(p.cx, p.cy + 16, 40, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.hitFlash > 0 ? '#fbbf24' : '#334155';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (p.pop > 0.02) {
        const lift = p.pop * 32;
        const y = p.cy + 14 - lift;
        ctx.save();
        if (p.kind === 'bomb') {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(p.cx, y, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(p.cx - 8, y - 8);
          ctx.lineTo(p.cx + 8, y + 8);
          ctx.moveTo(p.cx + 8, y - 8);
          ctx.lineTo(p.cx - 8, y + 8);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.kind === 'gold' ? '#fbbf24' : '#38bdf8';
          ctx.fillRect(p.cx - 20, y - 18, 40, 34);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(p.cx - 14, y - 10, 28, 12);
          ctx.fillStyle = p.kind === 'gold' ? '#fef08a' : '#fb7185';
          ctx.fillRect(p.cx - 9, y - 6, 5, 5);
          ctx.fillRect(p.cx + 4, y - 6, 5, 5);
          // Antenna
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(p.cx - 2, y - 26, 4, 8);
        }
        ctx.restore();
      }
    }
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + Math.floor(this.bops / 10),
      hudRight: `TIME ${Math.ceil(this.timeLeft)}s · x${Math.max(1, this.combo)}`,
      isOver: this.isOver,
      summary: `Bopped ${this.bops} cyber bots on the 9-pod neon deck.`,
    };
  }
}

// ============================================================================
// 23. HOVER DRONE (flappy_drone) — One-tap Skyline Pylon Flyer
// ============================================================================
interface PylonPair {
  x: number;
  gapY: number;
  gapH: number;
  passed: boolean;
}

export class FlappyDroneGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private y = 175;
  private vy = 0;
  private pylons: PylonPair[] = [];
  private score = 0;
  private gates = 0;
  private speed = 155;
  private started = false;
  private isOver = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.y = 175;
    this.vy = 0;
    this.pylons = [];
    this.score = 0;
    this.gates = 0;
    this.speed = 155;
    this.started = false;
    this.isOver = false;
    for (let i = 0; i < 4; i++) {
      this.pylons.push({
        x: 320 + i * 165,
        gapY: 95 + Math.random() * 155,
        gapH: 108,
        passed: false,
      });
    }
  }

  private flap(): void {
    if (this.isOver) return;
    this.started = true;
    this.vy = -255;
    audioEngine.playSfx('laser');
  }

  onAction(action: MicrogameAction): void {
    if (action === 'fire' || action === 'up') this.flap();
  }

  onClick(): void {
    this.flap();
  }

  update(dt: number, _input: MicrogameInputState): void {
    if (this.isOver) return;
    if (!this.started) {
      this.y = 175 + Math.sin(performance.now() * 0.006) * 8;
      return;
    }

    this.vy += 680 * dt;
    this.y += this.vy * dt;
    this.speed = Math.min(260, 155 + this.gates * 4.5);

    if (this.y < 14 || this.y > GAME_H - 18) {
      this.isOver = true;
      audioEngine.playSfx('error');
      return;
    }

    const droneX = 128;
    for (const p of this.pylons) {
      p.x -= this.speed * dt;
      if (!p.passed && p.x + 24 < droneX) {
        p.passed = true;
        this.gates += 1;
        this.score += 100;
        audioEngine.playSfx('pickup');
      }
      if (droneX + 12 > p.x - 20 && droneX - 12 < p.x + 20) {
        if (this.y - 10 < p.gapY - p.gapH / 2 || this.y + 10 > p.gapY + p.gapH / 2) {
          this.isOver = true;
          audioEngine.playSfx('error');
          return;
        }
      }
    }

    if (this.pylons[0] && this.pylons[0].x < -40) {
      this.pylons.shift();
      const lastX = this.pylons[this.pylons.length - 1].x;
      this.pylons.push({
        x: lastX + 165,
        gapY: 88 + Math.random() * 170,
        gapH: Math.max(82, 108 - this.gates * 1.1),
        passed: false,
      });
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    const grad = ctx.createLinearGradient(0, 0, 0, GAME_H);
    grad.addColorStop(0, '#070b1a');
    grad.addColorStop(1, '#171c3a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Distant skyline silhouettes
    ctx.fillStyle = '#0f172a';
    for (let i = 0; i < 12; i++) {
      const h = 45 + ((i * 37) % 85);
      ctx.fillRect(i * 44, GAME_H - h, 36, h);
    }

    // Pylons
    for (const p of this.pylons) {
      const topH = p.gapY - p.gapH / 2;
      const botY = p.gapY + p.gapH / 2;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(p.x - 20, 0, 40, topH);
      ctx.fillRect(p.x - 20, botY, 40, GAME_H - botY);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(p.x - 22, topH - 6, 44, 6);
      ctx.fillRect(p.x - 22, botY, 44, 6);
    }

    // Hover drone
    const dx = 128;
    ctx.save();
    ctx.translate(dx, this.y);
    ctx.rotate(Math.max(-0.45, Math.min(0.65, this.vy / 420)));
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-14, -8, 28, 16);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(6, -4, 8, 8);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(-18, -12, 12, 3);
    ctx.fillRect(-18, 9, 12, 3);
    ctx.restore();

    if (!this.started) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('TAP / SPACE TO LAUNCH DRONE', GAME_W / 2, 70);
    }
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + Math.floor(this.gates / 5),
      hudRight: `GATES ${this.gates}`,
      isOver: this.isOver,
      summary: `Threaded ${this.gates} neon skyline pylons.`,
    };
  }
}

// ============================================================================
// 24. SKY JUMP (tower_climber) — Infinite Spring Ascent
// ============================================================================
interface JumpPad {
  x: number;
  y: number;
  w: number;
  moving: boolean;
  vx: number;
  spring: boolean;
}

export class TowerClimberGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private px = 240;
  private py = 270;
  private vx = 0;
  private vy = -380;
  private pads: JumpPad[] = [];
  private maxHeight = 0;
  private score = 0;
  private isOver = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.px = 240;
    this.py = 285;
    this.vx = 0;
    this.vy = -400;
    this.maxHeight = 0;
    this.score = 0;
    this.isOver = false;
    this.pads = [{ x: 200, y: 325, w: 96, moving: false, vx: 0, spring: false }];
    for (let i = 1; i < 10; i++) {
      this.pads.push(this.makePad(325 - i * 44, i));
    }
  }

  private makePad(y: number, index: number): JumpPad {
    const moving = index > 4 && Math.random() < 0.3;
    const spring = Math.random() < 0.16;
    return {
      x: 30 + Math.random() * (GAME_W - 125),
      y,
      w: Math.max(54, 78 - Math.floor(this.score / 500) * 3),
      moving,
      vx: moving ? (Math.random() < 0.5 ? 75 : -75) : 0,
      spring,
    };
  }

  onAction(_action: MicrogameAction): void {
    // Continuous steering
  }

  onPointer(nx: number, _ny: number, isDown: boolean): void {
    if (isDown && !this.isOver) {
      const target = nx * GAME_W;
      this.vx = Math.max(-280, Math.min(280, (target - this.px) * 7));
    }
  }

  update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir !== 0) {
      this.vx = dir * 245;
    } else {
      this.vx *= Math.pow(0.08, dt);
    }

    this.px += this.vx * dt;
    if (this.px < 0) this.px += GAME_W;
    if (this.px > GAME_W) this.px -= GAME_W;

    const prevY = this.py;
    this.vy += 760 * dt;
    this.py += this.vy * dt;

    for (const pad of this.pads) {
      if (pad.moving) {
        pad.x += pad.vx * dt;
        if (pad.x < 16) {
          pad.x = 16;
          pad.vx = Math.abs(pad.vx);
        } else if (pad.x + pad.w > GAME_W - 16) {
          pad.x = GAME_W - 16 - pad.w;
          pad.vx = -Math.abs(pad.vx);
        }
      }

      if (
        this.vy > 0 &&
        prevY + 12 <= pad.y + 4 &&
        this.py + 12 >= pad.y - 2 &&
        this.px + 10 >= pad.x &&
        this.px - 10 <= pad.x + pad.w
      ) {
        this.py = pad.y - 12;
        this.vy = pad.spring ? -620 : -430;
        audioEngine.playSfx(pad.spring ? 'combo' : 'hit');
      }
    }

    // Scroll camera upward
    if (this.py < 155) {
      const shift = 155 - this.py;
      this.py = 155;
      this.maxHeight += shift;
      this.score = Math.floor(this.maxHeight * 0.8);
      for (const pad of this.pads) {
        pad.y += shift;
      }
      this.pads = this.pads.filter((p) => p.y < GAME_H + 24);
      while (this.pads.length < 10) {
        const highest = Math.min(...this.pads.map((p) => p.y));
        this.pads.push(this.makePad(highest - (38 + Math.random() * 20), 10));
      }
    }

    if (this.py > GAME_H + 24) {
      this.isOver = true;
      audioEngine.playSfx('error');
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#081021';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Stars
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < 24; i++) {
      const sy = ((i * 53 + this.maxHeight * 0.25) % GAME_H);
      ctx.fillRect((i * 89) % GAME_W, sy, 2, 2);
    }

    for (const pad of this.pads) {
      ctx.fillStyle = pad.moving ? '#38bdf8' : '#34d399';
      ctx.fillRect(pad.x, pad.y, pad.w, 8);
      if (pad.spring) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(pad.x + pad.w / 2 - 8, pad.y - 6, 16, 6);
      }
    }

    // Climber bot
    ctx.fillStyle = '#f472b6';
    ctx.fillRect(this.px - 10, this.py - 12, 20, 22);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(this.px - 6, this.py - 7, 4, 4);
    ctx.fillRect(this.px + 2, this.py - 7, 4, 4);
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + Math.floor(this.score / 400),
      hudRight: `ALT ${Math.floor(this.maxHeight / 10)}m`,
      isOver: this.isOver,
      summary: `Climbed ${Math.floor(this.maxHeight / 10)}m up the neon tower.`,
    };
  }
}

// ============================================================================
// 25. GIRDER DASH (barrel_climb) — Classic Steel Girder & Ladder Rescue
// ============================================================================
interface RollingBarrel {
  x: number;
  y: number;
  vx: number;
  tier: number;
  jumped: boolean;
}

export class BarrelClimbGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private px = 56;
  private py = 316;
  private vy = 0;
  private onGround = true;
  private climbing = false;
  private barrels: RollingBarrel[] = [];
  private spawnTimer = 1.1;
  private stage = 1;
  private lives = 3;
  private score = 0;
  private invuln = 0;
  private isOver = false;

  private readonly tiers = [328, 250, 172, 94];
  private readonly ladders = [
    { x: 390, bottom: 328, top: 250 },
    { x: 96, bottom: 250, top: 172 },
    { x: 382, bottom: 172, top: 94 },
    { x: 238, bottom: 250, top: 172 },
  ];

  constructor() {
    this.reset();
  }

  reset(): void {
    this.px = 56;
    this.py = 316;
    this.vy = 0;
    this.onGround = true;
    this.climbing = false;
    this.barrels = [];
    this.spawnTimer = 0.8;
    this.stage = 1;
    this.lives = 3;
    this.score = 0;
    this.invuln = 0;
    this.isOver = false;
  }

  onAction(action: MicrogameAction): void {
    if (this.isOver) return;
    if (action === 'fire' && this.onGround && !this.climbing) {
      this.vy = -275;
      this.onGround = false;
      audioEngine.playSfx('laser');
    }
  }

  update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    this.invuln = Math.max(0, this.invuln - dt);

    // Check ladder overlap
    const nearLadder = this.ladders.find(
      (l) => Math.abs(this.px - l.x) < 18 && this.py + 12 >= l.top - 4 && this.py + 12 <= l.bottom + 8
    );
    if (nearLadder && (input.up || input.down)) {
      this.climbing = true;
      this.px += (nearLadder.x - this.px) * Math.min(1, dt * 12);
      this.vy = 0;
    } else if (!nearLadder) {
      this.climbing = false;
    }

    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (this.climbing) {
      const vdir = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      this.py += vdir * 125 * dt;
      if (nearLadder) {
        if (this.py + 12 <= nearLadder.top) {
          this.py = nearLadder.top - 12;
          this.climbing = false;
          this.onGround = true;
        } else if (this.py + 12 >= nearLadder.bottom) {
          this.py = nearLadder.bottom - 12;
          this.climbing = false;
          this.onGround = true;
        }
      }
    } else {
      this.px = Math.max(24, Math.min(GAME_W - 24, this.px + dir * 165 * dt));
      const prevFoot = this.py + 12;
      this.vy += 680 * dt;
      this.py += this.vy * dt;
      this.onGround = false;

      for (const ty of this.tiers) {
        if (this.vy >= 0 && prevFoot <= ty + 5 && this.py + 12 >= ty) {
          this.py = ty - 12;
          this.vy = 0;
          this.onGround = true;
          break;
        }
      }
      if (this.py + 12 > 328) {
        this.py = 316;
        this.vy = 0;
        this.onGround = true;
      }
    }

    // Reached golden cartridge at top-left!
    if (Math.hypot(this.px - 74, this.py - 80) < 24) {
      this.score += 500 * this.stage;
      cabinetImpact(this, 74, 80, '#fde047', 2.2);
      this.stage += 1;
      this.px = 56;
      this.py = 316;
      this.barrels = [];
      audioEngine.playSfx('fanfare');
      return;
    }

    // Spawn barrels from top boss dropper
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.barrels.push({
        x: 110,
        y: 84,
        vx: 105 + this.stage * 18,
        tier: 3,
        jumped: false,
      });
      this.spawnTimer = Math.max(1.05, 2.35 - this.stage * 0.22);
    }

    for (let i = this.barrels.length - 1; i >= 0; i--) {
      const b = this.barrels[i];
      b.x += b.vx * dt;
      const targetY = this.tiers[b.tier] - 10;
      if (b.y < targetY) {
        b.y = Math.min(targetY, b.y + 220 * dt);
      }
      if (b.x > GAME_W - 24 && b.vx > 0) {
        if (b.tier > 0) {
          b.tier -= 1;
          b.vx = -Math.abs(b.vx);
        } else {
          this.barrels.splice(i, 1);
          continue;
        }
      } else if (b.x < 24 && b.vx < 0) {
        if (b.tier > 0) {
          b.tier -= 1;
          b.vx = Math.abs(b.vx);
        } else {
          this.barrels.splice(i, 1);
          continue;
        }
      }

      // Jump-over bonus
      if (
        !b.jumped &&
        !this.onGround &&
        Math.abs(b.x - this.px) < 12 &&
        this.py < b.y - 12 &&
        this.py > b.y - 62
      ) {
        b.jumped = true;
        this.score += 100;
        audioEngine.playSfx('pickup');
      }

      // Collision
      if (this.invuln <= 0 && Math.hypot(b.x - this.px, b.y - this.py) < 17) {
        this.lives -= 1;
        this.invuln = 1.6;
        audioEngine.playSfx('error');
        if (this.lives <= 0) {
          this.isOver = true;
        } else {
          this.px = 56;
          this.py = 316;
          this.vy = 0;
          this.climbing = false;
        }
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#090b16';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Girders
    for (const ty of this.tiers) {
      ctx.fillStyle = '#be123c';
      ctx.fillRect(16, ty, GAME_W - 32, 10);
      ctx.strokeStyle = '#fda4af';
      ctx.lineWidth = 1;
      for (let x = 20; x < GAME_W - 24; x += 16) {
        ctx.beginPath();
        ctx.moveTo(x, ty);
        ctx.lineTo(x + 8, ty + 10);
        ctx.lineTo(x + 16, ty);
        ctx.stroke();
      }
    }

    // Ladders
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    for (const l of this.ladders) {
      ctx.beginPath();
      ctx.moveTo(l.x - 9, l.top);
      ctx.lineTo(l.x - 9, l.bottom);
      ctx.moveTo(l.x + 9, l.top);
      ctx.lineTo(l.x + 9, l.bottom);
      for (let y = l.top + 8; y < l.bottom; y += 12) {
        ctx.moveTo(l.x - 9, y);
        ctx.lineTo(l.x + 9, y);
      }
      ctx.stroke();
    }

    // Golden Cartridge goal at top-left
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(62, 68, 22, 24);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(66, 73, 14, 10);

    // Barrels
    for (const b of this.barrels) {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Runner hero
    if (this.invuln <= 0 || Math.floor(this.invuln * 12) % 2 === 0) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(this.px - 8, this.py - 10, 16, 22);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(this.px - 8, this.py - 12, 16, 5);
    }
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.stage,
      hudRight: `STG ${this.stage} · LIVES ${this.lives}`,
      isOver: this.isOver,
      summary: `Reached Girder Stage ${this.stage} dodging rolling barrels.`,
    };
  }
}

// ============================================================================
// 26. PRISM DODGE (bullet_dodge) — Neon Orb Survival Arena
// ============================================================================
interface DodgeOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
}

export class BulletDodgeGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private px = 240;
  private py = 180;
  private orbs: DodgeOrb[] = [];
  private shard = { x: 340, y: 120 };
  private spawnTimer = 0.7;
  private elapsed = 0;
  private score = 0;
  private shards = 0;
  private isOver = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.px = 240;
    this.py = 180;
    this.orbs = [];
    this.shard = { x: 100 + Math.random() * 280, y: 70 + Math.random() * 220 };
    this.spawnTimer = 0.5;
    this.elapsed = 0;
    this.score = 0;
    this.shards = 0;
    this.isOver = false;
  }

  onAction(_action: MicrogameAction): void {
    // Movement via keys or pointer
  }

  onPointer(nx: number, ny: number, isDown: boolean): void {
    if (isDown && !this.isOver) {
      this.px = Math.max(16, Math.min(GAME_W - 16, nx * GAME_W));
      this.py = Math.max(16, Math.min(GAME_H - 16, ny * GAME_H));
    }
  }

  update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    this.elapsed += dt;
    this.score += Math.floor(dt * 30);

    const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      this.px = Math.max(16, Math.min(GAME_W - 16, this.px + (dx / len) * 230 * dt));
      this.py = Math.max(16, Math.min(GAME_H - 16, this.py + (dy / len) * 230 * dt));
    }

    // Collect prism shard
    if (Math.hypot(this.px - this.shard.x, this.py - this.shard.y) < 20) {
      this.shards += 1;
      this.score += 140;
      cabinetImpact(this, this.shard.x, this.shard.y, '#a78bfa', 1.2);
      audioEngine.playSfx('pickup');
      this.shard = {
        x: 42 + Math.random() * (GAME_W - 84),
        y: 42 + Math.random() * (GAME_H - 84),
      };
    }

    // Spawn neon bullets from edges
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const side = Math.floor(Math.random() * 4);
      let x = 0;
      let y = 0;
      if (side === 0) {
        x = Math.random() * GAME_W;
        y = -10;
      } else if (side === 1) {
        x = GAME_W + 10;
        y = Math.random() * GAME_H;
      } else if (side === 2) {
        x = Math.random() * GAME_W;
        y = GAME_H + 10;
      } else {
        x = -10;
        y = Math.random() * GAME_H;
      }
      const ang = Math.atan2(this.py - y, this.px - x) + (Math.random() - 0.5) * 0.45;
      const spd = 95 + Math.min(130, this.elapsed * 3.2);
      this.orbs.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 6 + (Math.random() < 0.25 ? 3 : 0),
        color: Math.random() < 0.5 ? '#f43f5e' : '#e879f9',
      });
      this.spawnTimer = Math.max(0.18, 0.58 - this.elapsed * 0.008);
    }

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      if (o.x < -30 || o.x > GAME_W + 30 || o.y < -30 || o.y > GAME_H + 30) {
        this.orbs.splice(i, 1);
        continue;
      }
      if (Math.hypot(o.x - this.px, o.y - this.py) < o.r + 7) {
        this.isOver = true;
        audioEngine.playSfx('error');
        return;
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#080716';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Arena pulse rings
    ctx.strokeStyle = 'rgba(232, 121, 249, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(GAME_W / 2, GAME_H / 2, 110, 0, Math.PI * 2);
    ctx.stroke();

    // Prism shard
    ctx.save();
    ctx.translate(this.shard.x, this.shard.y);
    ctx.rotate(this.elapsed * 3);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-8, -8, 16, 16);
    ctx.restore();

    // Bullets
    for (const o of this.orbs) {
      ctx.fillStyle = o.color;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player core
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(this.px, this.py, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + Math.floor(this.elapsed / 12),
      hudRight: `${Math.floor(this.elapsed)}s · SHARDS ${this.shards}`,
      isOver: this.isOver,
      summary: `Survived ${Math.floor(this.elapsed)}s and gathered ${this.shards} prism shards.`,
    };
  }
}

// ============================================================================
// 27. CYBER STREETS (coop_brawler_game) — 2.5D Neon Beat-Em-Up
// ============================================================================
interface StreetEnemy {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  stun: number;
  attackCd: number;
  color: string;
}

export class CoopBrawlerGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private px = 140;
  private py = 250;
  private facing = 1;
  private hp = 100;
  private punchTimer = 0;
  private enemies: StreetEnemy[] = [];
  private wave = 1;
  private koCount = 0;
  private score = 0;
  private isOver = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.px = 140;
    this.py = 250;
    this.facing = 1;
    this.hp = 100;
    this.punchTimer = 0;
    this.enemies = [];
    this.wave = 1;
    this.koCount = 0;
    this.score = 0;
    this.isOver = false;
    this.spawnWave();
  }

  private spawnWave(): void {
    const count = 3 + this.wave;
    const palette = ['#f43f5e', '#a855f7', '#fb923c', '#eab308'];
    for (let i = 0; i < count; i++) {
      const fromRight = i % 2 === 0;
      this.enemies.push({
        x: fromRight ? GAME_W + 20 + i * 32 : -20 - i * 32,
        y: 185 + Math.random() * 135,
        hp: 2 + Math.floor(this.wave / 2),
        maxHp: 2 + Math.floor(this.wave / 2),
        stun: 0,
        attackCd: 0.7 + Math.random() * 0.6,
        color: palette[i % palette.length],
      });
    }
  }

  onAction(action: MicrogameAction): void {
    if (this.isOver) return;
    if (action === 'fire' && this.punchTimer <= 0.05) {
      this.punchTimer = 0.2;
      audioEngine.playSfx('hit');
      let landed = false;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const dx = (e.x - this.px) * this.facing;
        const dy = Math.abs(e.y - this.py);
        if (dx >= -10 && dx <= 52 && dy <= 28) {
          e.hp -= 1;
          e.stun = 0.28;
          e.x += this.facing * 24;
          landed = true;
          this.score += 45;
          cabinetImpact(this, e.x, e.y-15, '#fb923c', e.hp<=0?1.9:.85);
          if (e.hp <= 0) {
            this.enemies.splice(i, 1);
            this.koCount += 1;
            this.score += 120;
            audioEngine.playSfx('combo');
          }
        }
      }
      if (landed && this.enemies.length === 0) {
        this.wave += 1;
        this.hp = Math.min(100, this.hp + 15);
        this.spawnWave();
      }
    }
  }

  update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    this.punchTimer = Math.max(0, this.punchTimer - dt);

    const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (dx !== 0) this.facing = dx > 0 ? 1 : -1;
    this.px = Math.max(24, Math.min(GAME_W - 24, this.px + dx * 175 * dt));
    this.py = Math.max(175, Math.min(330, this.py + dy * 130 * dt));

    for (const e of this.enemies) {
      if (e.stun > 0) {
        e.stun -= dt;
        continue;
      }
      const ex = this.px - e.x;
      const ey = this.py - e.y;
      const dist = Math.hypot(ex, ey);
      if (dist > 34) {
        const spd = 62 + this.wave * 7;
        e.x += (ex / dist) * spd * dt;
        e.y += (ey / dist) * spd * 0.7 * dt;
      } else {
        e.attackCd -= dt;
        if (e.attackCd <= 0) {
          e.attackCd = 0.95;
          this.hp -= 9;
          audioEngine.playSfx('error');
          if (this.hp <= 0) {
            this.hp = 0;
            this.isOver = true;
            return;
          }
        }
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    // Neon night street backdrop
    ctx.fillStyle = '#0c1024';
    ctx.fillRect(0, 0, GAME_W, 165);
    // Storefront neon signs
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(20, 48, 120, 117);
    ctx.fillRect(170, 34, 140, 131);
    ctx.fillRect(340, 56, 120, 109);
    ctx.fillStyle = '#ec4899';
    ctx.fillRect(36, 66, 86, 10);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(190, 56, 100, 12);

    // Asphalt lane
    ctx.fillStyle = '#1e2436';
    ctx.fillRect(0, 165, GAME_W, GAME_H - 165);
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 165, GAME_W, 6);

    // Depth-sorted characters
    const drawables: Array<{ y: number; draw: () => void }> = [];
    for (const e of this.enemies) {
      drawables.push({
        y: e.y,
        draw: () => {
          ctx.fillStyle = 'rgba(0,0,0,0.4)';
          ctx.beginPath();
          ctx.ellipse(e.x, e.y + 4, 14, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = e.stun > 0 ? '#ffffff' : e.color;
          ctx.fillRect(e.x - 10, e.y - 34, 20, 34);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(e.x - 7, e.y - 28, 14, 6);
          // HP bar
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(e.x - 12, e.y - 42, 24 * (e.hp / e.maxHp), 3);
        },
      });
    }
    drawables.push({
      y: this.py,
      draw: () => {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.ellipse(this.px, this.py + 4, 15, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(this.px - 11, this.py - 36, 22, 36);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(this.px - 11, this.py - 38, 22, 6);
        if (this.punchTimer > 0) {
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(this.px + this.facing * 10, this.py - 26, this.facing * 26, 9);
        }
      },
    });

    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();

    // Player HP bar
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(16, 14, 150, 12);
    ctx.fillStyle = this.hp > 35 ? '#22c55e' : '#ef4444';
    ctx.fillRect(18, 16, 146 * (this.hp / 100), 8);
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.wave,
      hudRight: `HP ${this.hp}% · WAVE ${this.wave}`,
      isOver: this.isOver,
      summary: `Cleared ${this.koCount} street bots across ${this.wave} waves.`,
    };
  }
}
