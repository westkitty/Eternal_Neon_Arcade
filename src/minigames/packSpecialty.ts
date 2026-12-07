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
// 35. OUTRUN SUNSET (highway_outrun) — Pseudo-3D Horizon Highway Racer
// ============================================================================
interface RoadCar {
  lane: number; // -0.75 to 0.75
  z: number; // 0 (horizon) -> 1 (player)
  color: string;
}

export class HighwayOutrunGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private playerX = 0; // -1 to 1
  private speed = 1.0;
  private roadPhase = 0;
  private curve = 0;
  private cars: RoadCar[] = [];
  private spawnTimer = 0.6;
  private timeLeft = 45;
  private crashes = 0;
  private invuln = 0;
  private distance = 0;
  private score = 0;
  private isOver = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.playerX = 0;
    this.speed = 1.0;
    this.roadPhase = 0;
    this.curve = 0;
    this.cars = [];
    this.spawnTimer = 0.7;
    this.timeLeft = 45;
    this.crashes = 0;
    this.invuln = 0;
    this.distance = 0;
    this.score = 0;
    this.isOver = false;
  }

  onAction(_action: MicrogameAction): void {
    // Continuous driving
  }

  update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.isOver = true;
      audioEngine.playSfx('fanfare');
      return;
    }

    this.invuln = Math.max(0, this.invuln - dt);
    const targetSpeed = input.up ? 1.85 : input.down ? 0.6 : 1.25;
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 4);
    this.roadPhase += this.speed * dt * 6;
    this.distance += this.speed * dt * 110;
    this.score = Math.floor(this.distance);

    this.curve = Math.sin(this.distance * 0.0022) * 0.55;
    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    this.playerX = Math.max(-0.92, Math.min(0.92, this.playerX + steer * 1.65 * dt - this.curve * 0.22 * dt));

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const lanes = [-0.62, 0, 0.62];
      const colors = ['#38bdf8', '#facc15', '#34d399', '#c084fc'];
      this.cars.push({
        lane: lanes[Math.floor(Math.random() * lanes.length)],
        z: 0.04,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
      this.spawnTimer = Math.max(0.38, 0.95 / this.speed);
    }

    for (let i = this.cars.length - 1; i >= 0; i--) {
      const car = this.cars[i];
      car.z += dt * (0.48 * this.speed + car.z * 0.55);
      if (car.z > 0.88 && car.z < 1.02 && Math.abs(car.lane - this.playerX) < 0.34 && this.invuln <= 0) {
        this.crashes += 1;
        this.invuln = 1.4;
        this.speed = 0.5;
        audioEngine.playSfx('error');
        this.cars.splice(i, 1);
        if (this.crashes >= 3) {
          this.isOver = true;
          return;
        }
        continue;
      }
      if (car.z > 1.12) {
        this.score += 35;
        this.cars.splice(i, 1);
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    const horizon = 136;
    // Sunset gradient sky
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#130b2e');
    sky.addColorStop(0.65, '#7c1d5f');
    sky.addColorStop(1, '#fb7185');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, GAME_W, horizon);

    // Striped retro sun
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(GAME_W / 2 + this.curve * 40, horizon - 12, 42, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#7c1d5f';
    for (let s = 0; s < 4; s++) {
      ctx.fillRect(GAME_W / 2 - 50 + this.curve * 40, horizon - 28 + s * 6, 100, 2);
    }

    // Ground
    ctx.fillStyle = '#0c1022';
    ctx.fillRect(0, horizon, GAME_W, GAME_H - horizon);

    // Pseudo-3D road strips
    const strips = 36;
    for (let i = 0; i < strips; i++) {
      const z0 = i / strips;
      const z1 = (i + 1) / strips;
      const y0 = horizon + z0 * z0 * (GAME_H - horizon);
      const y1 = horizon + z1 * z1 * (GAME_H - horizon);
      const cx0 = GAME_W / 2 + this.curve * (1 - z0) * (1 - z0) * 140;
      const cx1 = GAME_W / 2 + this.curve * (1 - z1) * (1 - z1) * 140;
      const w0 = 24 + z0 * 210;
      const w1 = 24 + z1 * 210;
      const alt = Math.floor(z0 * 14 - this.roadPhase) % 2 === 0;

      // Rumble strips
      ctx.fillStyle = alt ? '#f43f5e' : '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(cx0 - w0 * 1.12, y0);
      ctx.lineTo(cx0 + w0 * 1.12, y0);
      ctx.lineTo(cx1 + w1 * 1.12, y1);
      ctx.lineTo(cx1 - w1 * 1.12, y1);
      ctx.closePath();
      ctx.fill();

      // Asphalt
      ctx.fillStyle = alt ? '#1e293b' : '#172033';
      ctx.beginPath();
      ctx.moveTo(cx0 - w0, y0);
      ctx.lineTo(cx0 + w0, y0);
      ctx.lineTo(cx1 + w1, y1);
      ctx.lineTo(cx1 - w1, y1);
      ctx.closePath();
      ctx.fill();

      // Center dashes
      if (alt) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(cx0 - 2, y0, 4, Math.max(1, y1 - y0));
      }
    }

    // Traffic cars sorted far -> near
    const sorted = [...this.cars].sort((a, b) => a.z - b.z);
    for (const car of sorted) {
      const y = horizon + car.z * car.z * (GAME_H - horizon);
      const cx = GAME_W / 2 + this.curve * (1 - car.z) * (1 - car.z) * 140;
      const roadW = 24 + car.z * 210;
      const x = cx + car.lane * roadW * 0.78;
      const cw = 12 + car.z * 48;
      const ch = 8 + car.z * 26;
      ctx.fillStyle = car.color;
      ctx.fillRect(x - cw / 2, y - ch, cw, ch);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x - cw * 0.34, y - ch * 0.85, cw * 0.68, ch * 0.32);
    }

    // Player sports coupe
    const px = GAME_W / 2 + this.playerX * 155;
    const py = GAME_H - 36;
    if (this.invuln <= 0 || Math.floor(this.invuln * 12) % 2 === 0) {
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(px - 28, py - 18, 56, 22);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(px - 18, py - 24, 36, 9);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(px - 24, py - 8, 9, 5);
      ctx.fillRect(px + 15, py - 8, 9, 5);
    }
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + Math.floor(this.distance / 1500),
      hudRight: `${Math.round(this.speed * 140)} MPH · ${Math.ceil(this.timeLeft)}s`,
      isOver: this.isOver,
      summary: `Cruised ${Math.round(this.distance)}m down the sunset neon highway.`,
    };
  }
}

// ============================================================================
// 36. LUNAR TOUCHDOWN (lunar_lander) — Precision Thruster Moon Lander
// ============================================================================
export class LunarLanderGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private x = 90;
  private y = 55;
  private vx = 38;
  private vy = 0;
  private angle = 0;
  private fuel = 100;
  private terrain: Array<{ x: number; y: number }> = [];
  private pads: Array<{ x1: number; x2: number; y: number; mult: number }> = [];
  private stage = 1;
  private score = 0;
  private thrusting = false;
  private isOver = false;
  private statusMsg = '';

  constructor() {
    this.reset();
  }

  reset(): void {
    this.stage = 1;
    this.score = 0;
    this.isOver = false;
    this.statusMsg = '';
    this.setupStage();
  }

  private setupStage(): void {
    this.x = 76;
    this.y = 48;
    this.vx = 28 + this.stage * 8;
    this.vy = 0;
    this.angle = 0;
    this.fuel = 100;
    this.thrusting = false;

    const p1x = 150 + Math.floor(Math.random() * 60);
    const p2x = 330 + Math.floor(Math.random() * 60);
    const p1y = 285 + Math.floor(Math.random() * 35);
    const p2y = 250 + Math.floor(Math.random() * 55);
    this.pads = [
      { x1: p1x, x2: p1x + 56, y: p1y, mult: 1 },
      { x1: p2x, x2: p2x + 42, y: p2y, mult: 2 },
    ];
    this.terrain = [
      { x: 0, y: 260 },
      { x: 60, y: 225 },
      { x: 115, y: 295 },
      { x: p1x, y: p1y },
      { x: p1x + 56, y: p1y },
      { x: p1x + 90, y: 230 },
      { x: p2x, y: p2y },
      { x: p2x + 42, y: p2y },
      { x: 430, y: 210 },
      { x: GAME_W, y: 270 },
    ];
  }

  private terrainHeightAt(px: number): number {
    for (let i = 0; i < this.terrain.length - 1; i++) {
      const a = this.terrain[i];
      const b = this.terrain[i + 1];
      if (px >= a.x && px <= b.x) {
        const t = (px - a.x) / Math.max(1, b.x - a.x);
        return a.y + (b.y - a.y) * t;
      }
    }
    return 300;
  }

  onAction(_action: MicrogameAction): void {
    // Continuous physics
  }

  update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    const rot = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    this.angle = Math.max(-1.2, Math.min(1.2, this.angle + rot * 2.2 * dt));

    this.thrusting = (input.up || input.action) && this.fuel > 0;
    if (this.thrusting) {
      const thrust = 115;
      this.vx += Math.sin(this.angle) * thrust * dt;
      this.vy -= Math.cos(this.angle) * thrust * dt;
      this.fuel = Math.max(0, this.fuel - 20 * dt);
    }

    // Moon gravity
    this.vy += 42 * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (this.x < 12) {
      this.x = 12;
      this.vx = Math.abs(this.vx) * 0.5;
    } else if (this.x > GAME_W - 12) {
      this.x = GAME_W - 12;
      this.vx = -Math.abs(this.vx) * 0.5;
    }

    const groundY = this.terrainHeightAt(this.x);
    if (this.y + 11 >= groundY) {
      const onPad = this.pads.find((p) => this.x >= p.x1 + 6 && this.x <= p.x2 - 6);
      const safe = onPad && Math.abs(this.vy) < 62 && Math.abs(this.vx) < 48 && Math.abs(this.angle) < 0.35;
      if (safe && onPad) {
        const pts = Math.round((350 + this.fuel * 4) * onPad.mult);
        this.score += pts;
        cabinetImpact(this, this.x, this.y, '#67e8f9', 2.0);
        this.stage += 1;
        this.statusMsg = `Clean touchdown +${pts}`;
        audioEngine.playSfx('fanfare');
        this.setupStage();
      } else {
        this.isOver = true;
        this.statusMsg = 'Hull impact on lunar ridge.';
        audioEngine.playSfx('error');
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Stars
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 32; i++) {
      ctx.fillRect((i * 71) % GAME_W, (i * 41) % 210, 2, 2);
    }

    // Terrain polygon
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(0, GAME_H);
    for (const pt of this.terrain) ctx.lineTo(pt.x, pt.y);
    ctx.lineTo(GAME_W, GAME_H);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Landing pads
    for (const p of this.pads) {
      ctx.strokeStyle = p.mult > 1 ? '#fbbf24' : '#34d399';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(p.x1, p.y);
      ctx.lineTo(p.x2, p.y);
      ctx.stroke();
      ctx.fillStyle = p.mult > 1 ? '#fbbf24' : '#34d399';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${p.mult}X`, (p.x1 + p.x2) / 2, p.y + 14);
    }

    // Lander craft
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    if (this.thrusting) {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(-5, 9);
      ctx.lineTo(0, 22 + Math.random() * 7);
      ctx.lineTo(5, 9);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-8, -8, 16, 14);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-4, -5, 8, 5);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, 6);
    ctx.lineTo(-11, 11);
    ctx.moveTo(6, 6);
    ctx.lineTo(11, 11);
    ctx.stroke();
    ctx.restore();

    // Telemetry strip
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`FUEL ${Math.round(this.fuel)}%`, 14, 20);
    ctx.fillStyle = Math.abs(this.vy) < 58 ? '#34d399' : '#f43f5e';
    ctx.fillText(`V-SPD ${Math.round(this.vy)}`, 110, 20);
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.stage,
      hudRight: `FUEL ${Math.round(this.fuel)}% · PAD ${this.stage}`,
      isOver: this.isOver,
      summary: this.statusMsg || `Completed ${this.stage - 1} safe lunar touchdowns.`,
    };
  }
}

// ============================================================================
// 37. VECTOR TANK (tank_duel) — Ricochet Arena Tank Combat
// ============================================================================
interface TankShell {
  x: number;
  y: number;
  vx: number;
  vy: number;
  bounces: number;
  fromPlayer: boolean;
}
interface EnemyTank {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fireCd: number;
}

export class TankDuelGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private px = 72;
  private py = 180;
  private angle = 0;
  private fireCd = 0;
  private lives = 3;
  private wave = 1;
  private score = 0;
  private shells: TankShell[] = [];
  private enemies: EnemyTank[] = [];
  private walls = [
    { x: 165, y: 78, w: 22, h: 90 },
    { x: 165, y: 200, w: 22, h: 90 },
    { x: 295, y: 115, w: 22, h: 130 },
  ];
  private isOver = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.px = 72;
    this.py = 180;
    this.angle = 0;
    this.fireCd = 0;
    this.lives = 3;
    this.wave = 1;
    this.score = 0;
    this.shells = [];
    this.isOver = false;
    this.spawnWave();
  }

  private spawnWave(): void {
    this.enemies = [];
    const count = 2 + this.wave;
    for (let i = 0; i < count; i++) {
      this.enemies.push({
        x: 370 + (i % 2) * 56,
        y: 65 + ((i * 75) % 235),
        vx: (Math.random() < 0.5 ? 1 : -1) * 55,
        vy: (Math.random() < 0.5 ? 1 : -1) * 55,
        fireCd: 1.0 + i * 0.4,
      });
    }
  }

  onAction(action: MicrogameAction): void {
    if (this.isOver) return;
    if (action === 'fire' && this.fireCd <= 0) {
      this.fireCd = 0.28;
      this.shells.push({
        x: this.px + Math.cos(this.angle) * 16,
        y: this.py + Math.sin(this.angle) * 16,
        vx: Math.cos(this.angle) * 280,
        vy: Math.sin(this.angle) * 280,
        bounces: 2,
        fromPlayer: true,
      });
      audioEngine.playSfx('laser');
    }
  }

  private hitsWall(x: number, y: number, r: number): boolean {
    for (const w of this.walls) {
      if (x + r > w.x && x - r < w.x + w.w && y + r > w.y && y - r < w.y + w.h) return true;
    }
    return false;
  }

  update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    this.fireCd = Math.max(0, this.fireCd - dt);

    const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (dx !== 0 || dy !== 0) {
      this.angle = Math.atan2(dy, dx);
      const nx = Math.max(20, Math.min(GAME_W - 20, this.px + Math.cos(this.angle) * 135 * dt));
      const ny = Math.max(20, Math.min(GAME_H - 20, this.py + Math.sin(this.angle) * 135 * dt));
      if (!this.hitsWall(nx, this.py, 13)) this.px = nx;
      if (!this.hitsWall(this.px, ny, 13)) this.py = ny;
    }

    for (const e of this.enemies) {
      const nx = e.x + e.vx * dt;
      const ny = e.y + e.vy * dt;
      if (nx < 22 || nx > GAME_W - 22 || this.hitsWall(nx, e.y, 13)) e.vx = -e.vx;
      else e.x = nx;
      if (ny < 22 || ny > GAME_H - 22 || this.hitsWall(e.x, ny, 13)) e.vy = -e.vy;
      else e.y = ny;

      e.fireCd -= dt;
      if (e.fireCd <= 0) {
        e.fireCd = Math.max(1.2, 2.2 - this.wave * 0.15);
        const ang = Math.atan2(this.py - e.y, this.px - e.x);
        this.shells.push({
          x: e.x + Math.cos(ang) * 15,
          y: e.y + Math.sin(ang) * 15,
          vx: Math.cos(ang) * 195,
          vy: Math.sin(ang) * 195,
          bounces: 1,
          fromPlayer: false,
        });
      }
    }

    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      const nx = s.x + s.vx * dt;
      const ny = s.y + s.vy * dt;
      let bounced = false;
      if (nx < 10 || nx > GAME_W - 10 || this.hitsWall(nx, s.y, 4)) {
        s.vx = -s.vx;
        bounced = true;
      } else {
        s.x = nx;
      }
      if (ny < 10 || ny > GAME_H - 10 || this.hitsWall(s.x, ny, 4)) {
        s.vy = -s.vy;
        bounced = true;
      } else {
        s.y = ny;
      }
      if (bounced) {
        s.bounces -= 1;
        if (s.bounces < 0) {
          this.shells.splice(i, 1);
          continue;
        }
      }

      if (s.fromPlayer) {
        let hit = false;
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          if (Math.hypot(s.x - this.enemies[j].x, s.y - this.enemies[j].y) < 16) {
            cabinetImpact(this, this.enemies[j].x, this.enemies[j].y, '#fb923c', 2.0);
            this.enemies.splice(j, 1);
            this.score += 180;
            hit = true;
            audioEngine.playSfx('combo');
            break;
          }
        }
        if (hit) {
          this.shells.splice(i, 1);
          if (this.enemies.length === 0) {
            this.wave += 1;
            this.spawnWave();
          }
          continue;
        }
      } else if (Math.hypot(s.x - this.px, s.y - this.py) < 14) {
        this.shells.splice(i, 1);
        this.lives -= 1;
        audioEngine.playSfx('error');
        if (this.lives <= 0) {
          this.isOver = true;
          return;
        }
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#09110d';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Arena walls
    ctx.strokeStyle = '#4d7c0f';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, GAME_W - 16, GAME_H - 16);
    ctx.fillStyle = '#1e293b';
    for (const w of this.walls) {
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.strokeStyle = '#84cc16';
      ctx.lineWidth = 2;
      ctx.strokeRect(w.x, w.y, w.w, w.h);
    }

    // Enemies
    for (const e of this.enemies) {
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(e.x - 11, e.y - 11, 22, 22);
      ctx.fillStyle = '#fda4af';
      ctx.fillRect(e.x - 5, e.y - 5, 10, 10);
    }

    // Player tank
    ctx.save();
    ctx.translate(this.px, this.py);
    ctx.rotate(this.angle);
    ctx.fillStyle = '#84cc16';
    ctx.fillRect(-12, -10, 24, 20);
    ctx.fillStyle = '#ecfccb';
    ctx.fillRect(0, -3, 17, 6);
    ctx.restore();

    // Shells
    for (const s of this.shells) {
      ctx.fillStyle = s.fromPlayer ? '#fef08a' : '#fb7185';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.wave,
      hudRight: `WAVE ${this.wave} · LIVES ${this.lives}`,
      isOver: this.isOver,
      summary: `Battled enemy armor to Wave ${this.wave} in the ricochet arena.`,
    };
  }
}

// ============================================================================
// 38. DEEP SONAR (sub_hunter) — Destroyer Depth-Charge Naval Arcade
// ============================================================================
interface SubUnit {
  x: number;
  y: number;
  vx: number;
  pts: number;
  mineCd: number;
}
interface DepthObj {
  x: number;
  y: number;
  vy: number;
  isMine: boolean;
}

export class SubHunterGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private shipX = 240;
  private dropCd = 0;
  private subs: SubUnit[] = [];
  private objs: DepthObj[] = [];
  private spawnTimer = 0.8;
  private lives = 3;
  private sunk = 0;
  private score = 0;
  private isOver = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.shipX = 240;
    this.dropCd = 0;
    this.subs = [];
    this.objs = [];
    this.spawnTimer = 0.5;
    this.lives = 3;
    this.sunk = 0;
    this.score = 0;
    this.isOver = false;
  }

  onAction(action: MicrogameAction): void {
    if (this.isOver) return;
    if ((action === 'fire' || action === 'down') && this.dropCd <= 0) {
      this.dropCd = 0.35;
      this.objs.push({ x: this.shipX, y: 92, vy: 115, isMine: false });
      audioEngine.playSfx('click');
    }
  }

  update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    this.dropCd = Math.max(0, this.dropCd - dt);
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    this.shipX = Math.max(36, Math.min(GAME_W - 36, this.shipX + dir * 215 * dt));

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.subs.length < 6) {
      const depthIdx = Math.floor(Math.random() * 3);
      const fromLeft = Math.random() < 0.5;
      const spd = (55 + depthIdx * 24 + this.sunk * 2.5) * (fromLeft ? 1 : -1);
      this.subs.push({
        x: fromLeft ? -30 : GAME_W + 30,
        y: 155 + depthIdx * 68,
        vx: spd,
        pts: 100 + depthIdx * 75,
        mineCd: 2.2 + Math.random() * 2.0,
      });
      this.spawnTimer = Math.max(0.75, 1.8 - this.sunk * 0.04);
    }

    for (let i = this.subs.length - 1; i >= 0; i--) {
      const s = this.subs[i];
      s.x += s.vx * dt;
      s.mineCd -= dt;
      if (s.mineCd <= 0 && s.x > 40 && s.x < GAME_W - 40) {
        s.mineCd = 3.2;
        this.objs.push({ x: s.x, y: s.y - 10, vy: -82, isMine: true });
      }
      if (s.x < -55 || s.x > GAME_W + 55) this.subs.splice(i, 1);
    }

    for (let i = this.objs.length - 1; i >= 0; i--) {
      const o = this.objs[i];
      o.y += o.vy * dt;
      if (!o.isMine) {
        if (o.y > GAME_H + 10) {
          this.objs.splice(i, 1);
          continue;
        }
        let hit = false;
        for (let j = this.subs.length - 1; j >= 0; j--) {
          const s = this.subs[j];
          if (Math.abs(o.x - s.x) < 26 && Math.abs(o.y - s.y) < 14) {
            this.score += s.pts;
            cabinetImpact(this, s.x, s.y, '#38bdf8', 1.8);
            this.sunk += 1;
            this.subs.splice(j, 1);
            hit = true;
            audioEngine.playSfx('combo');
            break;
          }
        }
        if (hit) this.objs.splice(i, 1);
      } else {
        if (o.y <= 82) {
          if (Math.abs(o.x - this.shipX) < 28) {
            this.lives -= 1;
            audioEngine.playSfx('error');
            if (this.lives <= 0) {
              this.isOver = true;
              return;
            }
          }
          this.objs.splice(i, 1);
        }
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    // Night sky & deep ocean layers
    ctx.fillStyle = '#091022';
    ctx.fillRect(0, 0, GAME_W, 82);
    const sea = ctx.createLinearGradient(0, 82, 0, GAME_H);
    sea.addColorStop(0, '#0c4a6e');
    sea.addColorStop(1, '#082038');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 82, GAME_W, GAME_H - 82);

    // Destroyer ship
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(this.shipX - 28, 72, 56, 12);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(this.shipX - 10, 62, 20, 10);

    // Submarines
    for (const s of this.subs) {
      ctx.fillStyle = s.pts >= 250 ? '#fbbf24' : '#f43f5e';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, 24, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(s.x - 5, s.y - 14, 10, 7);
    }

    // Depth charges & mines
    for (const o of this.objs) {
      ctx.fillStyle = o.isMine ? '#ef4444' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.isMine ? 6 : 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + Math.floor(this.sunk / 5),
      hudRight: `SUNK ${this.sunk} · HULL ${this.lives}`,
      isOver: this.isOver,
      summary: `Neutralized ${this.sunk} deep-sea subs with sonar depth charges.`,
    };
  }
}

// ============================================================================
// 39. PIXEL ANGLER (fishing_reel) — Neon Reef Tension Reel
// ============================================================================
interface ReefFish {
  x: number;
  y: number;
  vx: number;
  size: number;
  pts: number;
  color: string;
}

export class FishingReelGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private phase: 'cast' | 'sink' | 'hooked' = 'cast';
  private hookY = 92;
  private fish: ReefFish[] = [];
  private hookedFish: ReefFish | null = null;
  private tension = 30;
  private timeLeft = 50;
  private catches = 0;
  private score = 0;
  private holding = false;
  private isOver = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.phase = 'cast';
    this.hookY = 92;
    this.hookedFish = null;
    this.tension = 30;
    this.timeLeft = 50;
    this.catches = 0;
    this.score = 0;
    this.holding = false;
    this.isOver = false;
    this.fish = [];
    for (let i = 0; i < 7; i++) this.spawnFish();
  }

  private spawnFish(): void {
    const tier = Math.random();
    const isRare = tier > 0.78;
    const fromLeft = Math.random() < 0.5;
    this.fish.push({
      x: fromLeft ? -24 : GAME_W + 24,
      y: 135 + Math.random() * 195,
      vx: (fromLeft ? 1 : -1) * (isRare ? 95 : 52 + Math.random() * 35),
      size: isRare ? 16 : 12,
      pts: isRare ? 320 : 120 + Math.floor(Math.random() * 60),
      color: isRare ? '#fbbf24' : Math.random() < 0.5 ? '#38bdf8' : '#f472b6',
    });
  }

  onAction(action: MicrogameAction): void {
    if (this.isOver) return;
    if (action === 'fire' && this.phase === 'cast') {
      this.phase = 'sink';
      audioEngine.playSfx('click');
    }
  }

  onPointer(_nx: number, _ny: number, isDown: boolean): void {
    this.holding = isDown;
    if (isDown && this.phase === 'cast' && !this.isOver) {
      this.phase = 'sink';
      audioEngine.playSfx('click');
    }
  }

  update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.isOver = true;
      audioEngine.playSfx('fanfare');
      return;
    }

    const reeling = input.action || input.up || this.holding;

    for (let i = this.fish.length - 1; i >= 0; i--) {
      const f = this.fish[i];
      if (f === this.hookedFish) continue;
      f.x += f.vx * dt;
      if (f.x < -40 || f.x > GAME_W + 40) {
        this.fish.splice(i, 1);
        this.spawnFish();
      }
    }

    const hookX = GAME_W / 2;
    if (this.phase === 'sink') {
      this.hookY += 135 * dt;
      for (const f of this.fish) {
        if (Math.hypot(f.x - hookX, f.y - this.hookY) < f.size + 12) {
          this.hookedFish = f;
          this.phase = 'hooked';
          this.tension = 35;
          audioEngine.playSfx('pickup');
          break;
        }
      }
      if (this.hookY > GAME_H - 24) {
        this.hookY = 92;
        this.phase = 'cast';
      }
    } else if (this.phase === 'hooked' && this.hookedFish) {
      if (reeling) {
        this.hookY -= 120 * dt;
        this.tension += 52 * dt;
      } else {
        this.hookY += 28 * dt;
        this.tension -= 64 * dt;
      }
      this.hookedFish.x = hookX + Math.sin(performance.now() * 0.02) * 8;
      this.hookedFish.y = this.hookY + 8;

      if (this.tension >= 100) {
        // Line snapped!
        this.hookedFish = null;
        this.hookY = 92;
        this.phase = 'cast';
        audioEngine.playSfx('error');
      } else if (this.tension < 0) {
        this.tension = 0;
      } else if (this.hookY <= 96) {
        // Landed catch!
        this.score += this.hookedFish.pts;
        this.catches += 1;
        this.fish = this.fish.filter((f) => f !== this.hookedFish);
        this.spawnFish();
        this.hookedFish = null;
        this.hookY = 92;
        this.phase = 'cast';
        audioEngine.playSfx('combo');
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#0c162d';
    ctx.fillRect(0, 0, GAME_W, 88);
    const water = ctx.createLinearGradient(0, 88, 0, GAME_H);
    water.addColorStop(0, '#075985');
    water.addColorStop(1, '#082032');
    ctx.fillStyle = water;
    ctx.fillRect(0, 88, GAME_W, GAME_H - 88);

    // Dock & angler rod
    ctx.fillStyle = '#78350f';
    ctx.fillRect(190, 74, 100, 14);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(222, 74);
    ctx.lineTo(240, 46);
    ctx.stroke();

    // Fishing line & hook
    ctx.strokeStyle = this.tension > 78 ? '#ef4444' : '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(240, 46);
    ctx.lineTo(240, this.hookY);
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(237, this.hookY, 6, 8);

    // Reef fish
    for (const f of this.fish) {
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, f.size, f.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      const tailDir = f.vx >= 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(f.x + tailDir * f.size, f.y);
      ctx.lineTo(f.x + tailDir * (f.size + 8), f.y - 6);
      ctx.lineTo(f.x + tailDir * (f.size + 8), f.y + 6);
      ctx.closePath();
      ctx.fill();
    }

    // Tension bar when hooked
    if (this.phase === 'hooked') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(140, 16, 200, 16);
      ctx.fillStyle = this.tension > 78 ? '#ef4444' : '#34d399';
      ctx.fillRect(142, 18, 196 * (this.tension / 100), 12);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('HOLD/RELEASE TO REEL WITHOUT SNAPPING', GAME_W / 2, 44);
    } else if (this.phase === 'cast') {
      ctx.fillStyle = '#e0f2fe';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('TAP / SPACE TO DROP HOOK INTO NEON REEF', GAME_W / 2, 28);
    }
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + Math.floor(this.catches / 3),
      hudRight: `CATCH ${this.catches} · ${Math.ceil(this.timeLeft)}s`,
      isOver: this.isOver,
      summary: `Reeled in ${this.catches} glowing reef fish.`,
    };
  }
}

// ============================================================================
// 40. HOLO SLICER (vr_holo_slice) — VR Cyber Orb Slasher
// ============================================================================
interface HoloOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  isBomb: boolean;
  color: string;
}

export class VrHoloSliceGame implements MicrogameEngine {
  readonly width = GAME_W;
  readonly height = GAME_H;
  private orbs: HoloOrb[] = [];
  private trail: Array<{ x: number; y: number; life: number }> = [];
  private spawnTimer = 0.6;
  private score = 0;
  private sliced = 0;
  private misses = 0;
  private isOver = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.orbs = [];
    this.trail = [];
    this.spawnTimer = 0.5;
    this.score = 0;
    this.sliced = 0;
    this.misses = 0;
    this.isOver = false;
  }

  onAction(action: MicrogameAction): void {
    // Allow keyboard slash across center for accessibility
    if (action === 'fire' && !this.isOver) {
      this.slashAt(GAME_W / 2, GAME_H / 2, 120);
    }
  }

  onPointer(nx: number, ny: number, isDown: boolean): void {
    if (!isDown || this.isOver) return;
    const x = nx * GAME_W;
    const y = ny * GAME_H;
    this.trail.push({ x, y, life: 0.22 });
    if (this.trail.length > 22) this.trail.shift();
    this.slashAt(x, y, 26);
  }

  onClick(nx: number, ny: number): void {
    this.onPointer(nx, ny, true);
  }

  private slashAt(x: number, y: number, radius: number): void {
    let comboHits = 0;
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      if (Math.hypot(o.x - x, o.y - y) < o.r + radius) {
        if (o.isBomb) {
          this.isOver = true;
          audioEngine.playSfx('error');
          return;
        }
        cabinetImpact(this, o.x, o.y, '#e879f9', 1.3);
        this.orbs.splice(i, 1);
        this.sliced += 1;
        comboHits += 1;
        this.score += 85;
      }
    }
    if (comboHits > 0) {
      if (comboHits >= 2) this.score += comboHits * 40;
      audioEngine.playSfx(comboHits >= 2 ? 'combo' : 'hit');
    }
  }

  update(dt: number, _input: MicrogameInputState): void {
    if (this.isOver) return;
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= dt;
      if (this.trail[i].life <= 0) this.trail.splice(i, 1);
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const burst = 1 + (Math.random() < 0.45 ? 1 : 0) + (this.sliced > 14 ? 1 : 0);
      const colors = ['#22d3ee', '#34d399', '#fbbf24', '#e879f9'];
      for (let b = 0; b < burst; b++) {
        const isBomb = Math.random() < 0.2;
        const sx = 65 + Math.random() * (GAME_W - 130);
        this.orbs.push({
          x: sx,
          y: GAME_H + 18,
          vx: (GAME_W / 2 - sx) * (0.45 + Math.random() * 0.45),
          vy: -(390 + Math.random() * 115),
          r: isBomb ? 18 : 20,
          isBomb,
          color: isBomb ? '#ef4444' : colors[Math.floor(Math.random() * colors.length)],
        });
      }
      this.spawnTimer = Math.max(0.62, 1.35 - this.sliced * 0.015);
    }

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.vy += 430 * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      if (o.y > GAME_H + 40 && o.vy > 0) {
        if (!o.isBomb) {
          this.misses += 1;
          audioEngine.playSfx('error');
          if (this.misses >= 3) {
            this.isOver = true;
            return;
          }
        }
        this.orbs.splice(i, 1);
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#060a18';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // VR holo grid floor
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.14)';
    ctx.lineWidth = 1;
    for (let y = 200; y < GAME_H; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(GAME_W, y);
      ctx.stroke();
    }

    // Orbs
    for (const o of this.orbs) {
      ctx.fillStyle = o.color;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
      ctx.fill();
      if (o.isBomb) {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(o.x - 8, o.y - 8);
        ctx.lineTo(o.x + 8, o.y + 8);
        ctx.moveTo(o.x + 8, o.y - 8);
        ctx.lineTo(o.x - 8, o.y + 8);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Laser saber slash trail
    if (this.trail.length > 1) {
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(this.trail[0].x, this.trail[0].y);
      for (let i = 1; i < this.trail.length; i++) {
        ctx.lineTo(this.trail[i].x, this.trail[i].y);
      }
      ctx.stroke();
    }
  }

  getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: 1 + Math.floor(this.sliced / 8),
      hudRight: `SLICED ${this.sliced} · MISS ${this.misses}/3`,
      isOver: this.isOver,
      summary: `Slashed ${this.sliced} flying holographic orbs in the VR arena.`,
    };
  }
}
