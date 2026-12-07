import { cabinetImpact } from './cabinetEffects';
import { audioEngine } from '../game/audio';
import { GAME_H, GAME_W, MicrogameAction, MicrogameEngine, MicrogameInputState, MicrogameStatus } from './types';

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fromEnemy: boolean;
  color: string;
}

interface Enemy {
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  hp: number;
  maxHp: number;
  kind: 'scout' | 'sweeper' | 'boss';
  w: number;
  h: number;
  diving: boolean;
  divePhase: number;
  shootTimer: number;
}

interface PowerUp {
  x: number;
  y: number;
  kind: 'spread' | 'shield' | 'rapid';
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

export class StarVanguardGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;

  private score = 0;
  private wave = 1;
  private lives = 3;
  private isOver = false;
  private px = GAME_W / 2;
  private py = GAME_H - 36;
  private invulnTimer = 0;
  private fireCooldown = 0;
  private spreadTimer = 0;
  private rapidTimer = 0;
  private hasShield = false;
  private formationTime = 0;
  private bullets: Bullet[] = [];
  private enemies: Enemy[] = [];
  private powerUps: PowerUp[] = [];
  private particles: Particle[] = [];
  private stars: Array<{ x: number; y: number; spd: number; sz: number }> = [];
  private pointerTargetX: number | null = null;
  private autoFire = true;

  constructor() {
    for (let i = 0; i < 65; i++) {
      this.stars.push({
        x: Math.random() * GAME_W,
        y: Math.random() * GAME_H,
        spd: 25 + Math.random() * 85,
        sz: Math.random() > 0.75 ? 2 : 1,
      });
    }
    this.reset();
  }

  public reset(): void {
    this.score = 0;
    this.wave = 1;
    this.lives = 3;
    this.isOver = false;
    this.px = GAME_W / 2;
    this.py = GAME_H - 36;
    this.invulnTimer = 0;
    this.fireCooldown = 0;
    this.spreadTimer = 0;
    this.rapidTimer = 0;
    this.hasShield = false;
    this.formationTime = 0;
    this.bullets = [];
    this.enemies = [];
    this.powerUps = [];
    this.particles = [];
    this.pointerTargetX = null;
    this.spawnWave(1);
  }

  private spawnWave(waveNum: number): void {
    this.enemies = [];
    if (waveNum % 3 === 0) {
      // Boss dreadnought + escorts
      this.enemies.push({
        x: GAME_W / 2,
        y: 68,
        baseX: GAME_W / 2,
        baseY: 68,
        hp: 16 + waveNum * 4,
        maxHp: 16 + waveNum * 4,
        kind: 'boss',
        w: 64,
        h: 30,
        diving: false,
        divePhase: 0,
        shootTimer: 0.9,
      });
      for (let i = -2; i <= 2; i++) {
        if (i === 0) continue;
        this.enemies.push({
          x: GAME_W / 2 + i * 74,
          y: 112,
          baseX: GAME_W / 2 + i * 74,
          baseY: 112,
          hp: 2,
          maxHp: 2,
          kind: 'sweeper',
          w: 24,
          h: 18,
          diving: false,
          divePhase: 0,
          shootTimer: 1.5 + Math.random() * 1.5,
        });
      }
      return;
    }

    const rows = Math.min(4, 2 + Math.floor(waveNum / 2));
    const cols = Math.min(8, 6 + (waveNum > 2 ? 1 : 0));
    const spacingX = 48;
    const startX = GAME_W / 2 - ((cols - 1) * spacingX) / 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const isSweeper = r === 0;
        const bx = startX + c * spacingX;
        const by = 48 + r * 34;
        this.enemies.push({
          x: bx,
          y: by - 40,
          baseX: bx,
          baseY: by,
          hp: isSweeper ? 2 : 1,
          maxHp: isSweeper ? 2 : 1,
          kind: isSweeper ? 'sweeper' : 'scout',
          w: isSweeper ? 24 : 20,
          h: 16,
          diving: false,
          divePhase: 0,
          shootTimer: 1.2 + Math.random() * 3.5,
        });
      }
    }
  }

  public onAction(action: MicrogameAction): void {
    if (this.isOver) return;
    if (action === 'fire') {
      this.tryShoot();
    }
  }

  public onPointer(normX: number, _normY: number, isDown: boolean): void {
    if (isDown) {
      this.pointerTargetX = Math.max(24, Math.min(GAME_W - 24, normX * GAME_W));
    } else {
      this.pointerTargetX = null;
    }
  }

  private tryShoot(): void {
    if (this.fireCooldown > 0) return;
    this.fireCooldown = this.rapidTimer > 0 ? 0.11 : 0.2;
    audioEngine.playSfx('laser');
    if (this.spreadTimer > 0) {
      this.bullets.push(
        { x: this.px, y: this.py - 14, vx: 0, vy: -390, fromEnemy: false, color: '#38bdf8' },
        { x: this.px - 6, y: this.py - 10, vx: -85, vy: -375, fromEnemy: false, color: '#7dd3fc' },
        { x: this.px + 6, y: this.py - 10, vx: 85, vy: -375, fromEnemy: false, color: '#7dd3fc' }
      );
    } else {
      this.bullets.push(
        { x: this.px - 6, y: this.py - 12, vx: 0, vy: -400, fromEnemy: false, color: '#38bdf8' },
        { x: this.px + 6, y: this.py - 12, vx: 0, vy: -400, fromEnemy: false, color: '#38bdf8' }
      );
    }
  }

  private explode(x: number, y: number, color: string, count = 12): void {
    cabinetImpact(this, x, y, color, count >= 20 ? 2.4 : count >= 10 ? 1.3 : .45);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 130;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.35 + Math.random() * 0.25,
        color,
        size: 2 + Math.random() * 2.5,
      });
    }
  }

  public update(dt: number, input: MicrogameInputState): void {
    // Scroll stars always
    for (const s of this.stars) {
      s.y += s.spd * dt;
      if (s.y > GAME_H) {
        s.y = -2;
        s.x = Math.random() * GAME_W;
      }
    }

    if (this.isOver) return;

    this.formationTime += dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.spreadTimer > 0) this.spreadTimer -= dt;
    if (this.rapidTimer > 0) this.rapidTimer -= dt;

    // Player movement
    const speed = 250;
    if (input.left) {
      this.px -= speed * dt;
      this.pointerTargetX = null;
    }
    if (input.right) {
      this.px += speed * dt;
      this.pointerTargetX = null;
    }
    if (this.pointerTargetX !== null) {
      const diff = this.pointerTargetX - this.px;
      this.px += Math.sign(diff) * Math.min(Math.abs(diff), speed * 1.35 * dt);
    }
    this.px = Math.max(22, Math.min(GAME_W - 22, this.px));

    if (input.action || this.autoFire) {
      this.tryShoot();
    }

    // Update enemies
    const sway = Math.sin(this.formationTime * (1.2 + this.wave * 0.12)) * 38;
    for (const e of this.enemies) {
      if (e.kind === 'boss') {
        e.x = GAME_W / 2 + Math.sin(this.formationTime * 1.4) * 125;
        e.y += (e.baseY - e.y) * Math.min(1, dt * 3);
      } else if (e.diving) {
        e.divePhase += dt;
        e.y += (155 + this.wave * 10) * dt;
        e.x += Math.sin(e.divePhase * 5) * 95 * dt;
        if (e.y > GAME_H + 24) {
          e.y = -18;
          e.diving = false;
        }
      } else {
        e.x += (e.baseX + sway - e.x) * Math.min(1, dt * 6);
        e.y += (e.baseY - e.y) * Math.min(1, dt * 4);
        if (Math.random() < (0.08 + this.wave * 0.025) * dt) {
          e.diving = true;
          e.divePhase = 0;
        }
      }

      e.shootTimer -= dt;
      if (e.shootTimer <= 0) {
        if (e.kind === 'boss') {
          e.shootTimer = Math.max(0.48, 1.0 - this.wave * 0.05);
          for (const vx of [-95, 0, 95]) {
            this.bullets.push({
              x: e.x,
              y: e.y + 14,
              vx,
              vy: 195 + this.wave * 10,
              fromEnemy: true,
              color: '#f43f5e',
            });
          }
        } else {
          e.shootTimer = Math.max(1.2, 3.6 - this.wave * 0.2) + Math.random() * 2;
          const dx = this.px - e.x;
          const dy = Math.max(60, this.py - e.y);
          const len = Math.hypot(dx, dy);
          const spd = 155 + this.wave * 14;
          this.bullets.push({
            x: e.x,
            y: e.y + 8,
            vx: (dx / len) * spd * 0.45,
            vy: spd,
            fromEnemy: true,
            color: '#fb923c',
          });
        }
      }

      // Ship collision
      if (
        this.invulnTimer <= 0 &&
        Math.abs(e.x - this.px) < e.w / 2 + 10 &&
        Math.abs(e.y - this.py) < e.h / 2 + 10
      ) {
        this.hitPlayer();
      }
    }

    // Update bullets
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -15 || b.y > GAME_H + 15 || b.x < -15 || b.x > GAME_W + 15) {
        this.bullets.splice(i, 1);
        continue;
      }
      if (b.fromEnemy) {
        if (
          this.invulnTimer <= 0 &&
          Math.abs(b.x - this.px) < 12 &&
          Math.abs(b.y - this.py) < 12
        ) {
          this.bullets.splice(i, 1);
          this.hitPlayer();
        }
      } else {
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (Math.abs(b.x - e.x) < e.w / 2 + 4 && Math.abs(b.y - e.y) < e.h / 2 + 5) {
            this.bullets.splice(i, 1);
            e.hp -= 1;
            this.explode(b.x, b.y, '#38bdf8', 4);
            if (e.hp <= 0) {
              const pts = e.kind === 'boss' ? 800 : e.kind === 'sweeper' ? 160 : 100;
              this.score += pts;
              audioEngine.playSfx('explosion');
              this.explode(e.x, e.y, e.kind === 'boss' ? '#facc15' : '#f43f5e', e.kind === 'boss' ? 28 : 12);
              // Drop power-up chance
              if (Math.random() < (e.kind === 'boss' ? 0.9 : 0.14)) {
                const kinds: PowerUp['kind'][] = ['spread', 'shield', 'rapid'];
                this.powerUps.push({
                  x: e.x,
                  y: e.y,
                  kind: kinds[Math.floor(Math.random() * kinds.length)],
                });
              }
              this.enemies.splice(j, 1);
            } else {
              audioEngine.playSfx('brick');
            }
            break;
          }
        }
      }
    }

    // Power-ups
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const p = this.powerUps[i];
      p.y += 95 * dt;
      if (Math.abs(p.x - this.px) < 20 && Math.abs(p.y - this.py) < 20) {
        audioEngine.playSfx('powerup');
        if (p.kind === 'spread') this.spreadTimer = 9;
        if (p.kind === 'rapid') this.rapidTimer = 9;
        if (p.kind === 'shield') this.hasShield = true;
        this.score += 120;
        this.powerUps.splice(i, 1);
      } else if (p.y > GAME_H + 20) {
        this.powerUps.splice(i, 1);
      }
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    // Next wave
    if (this.enemies.length === 0) {
      this.wave += 1;
      this.score += 250;
      audioEngine.playSfx('powerup');
      this.spawnWave(this.wave);
    }
  }

  private hitPlayer(): void {
    if (this.hasShield) {
      this.hasShield = false;
      this.invulnTimer = 1.2;
      this.explode(this.px, this.py, '#38bdf8', 14);
      audioEngine.playSfx('explosion');
      return;
    }
    this.lives -= 1;
    this.invulnTimer = 1.8;
    this.explode(this.px, this.py, '#fbbf24', 20);
    audioEngine.playSfx('explosion');
    if (this.lives <= 0) {
      this.isOver = true;
      audioEngine.playSfx('gameOver');
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    // Deep space background
    ctx.fillStyle = '#070b18';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Stars
    for (const s of this.stars) {
      ctx.fillStyle = s.spd > 70 ? '#e0f2fe' : '#64748b';
      ctx.fillRect(s.x, s.y, s.sz, s.sz);
    }

    // Powerups
    for (const p of this.powerUps) {
      const col = p.kind === 'spread' ? '#38bdf8' : p.kind === 'shield' ? '#34d399' : '#facc15';
      ctx.fillStyle = col;
      ctx.fillRect(p.x - 8, p.y - 8, 16, 16);
      ctx.fillStyle = '#090d16';
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.kind === 'spread' ? 'S' : p.kind === 'shield' ? 'O' : 'R', p.x, p.y + 3.5);
    }

    // Enemies (pixel-art alien ships)
    for (const e of this.enemies) {
      if (e.kind === 'boss') {
        ctx.fillStyle = '#9f1239';
        ctx.fillRect(e.x - 32, e.y - 12, 64, 22);
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(e.x - 24, e.y - 16, 48, 12);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(e.x - 10, e.y - 6, 20, 8);
        // Boss HP bar
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(e.x - 30, e.y - 24, 60, 4);
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(e.x - 30, e.y - 24, 60 * (e.hp / e.maxHp), 4);
      } else if (e.kind === 'sweeper') {
        ctx.fillStyle = '#c084fc';
        ctx.fillRect(e.x - 11, e.y - 6, 22, 10);
        ctx.fillStyle = '#e879f9';
        ctx.fillRect(e.x - 6, e.y - 9, 12, 6);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(e.x - 7, e.y - 2, 4, 3);
        ctx.fillRect(e.x + 3, e.y - 2, 4, 3);
      } else {
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(e.x - 9, e.y - 6, 18, 9);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(e.x - 5, e.y + 2, 4, 4);
        ctx.fillRect(e.x + 1, e.y + 2, 4, 4);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(e.x - 4, e.y - 3, 2, 2);
        ctx.fillRect(e.x + 2, e.y - 3, 2, 2);
      }
    }

    // Player Starfighter
    if (!this.isOver && (this.invulnTimer <= 0 || Math.floor(this.invulnTimer * 16) % 2 === 0)) {
      // Thruster flame
      ctx.fillStyle = '#facc15';
      ctx.fillRect(this.px - 3, this.py + 10, 6, 5 + Math.random() * 4);
      // Wings
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(this.px, this.py - 16);
      ctx.lineTo(this.px + 16, this.py + 10);
      ctx.lineTo(this.px - 16, this.py + 10);
      ctx.closePath();
      ctx.fill();
      // Fuselage
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(this.px - 4, this.py - 12, 8, 20);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(this.px - 2, this.py - 6, 4, 6);
      if (this.hasShield) {
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(this.px, this.py, 20, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Bullets
    for (const b of this.bullets) {
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x - 2, b.y - 5, 4, 10);
    }

    // Particles
    for (const pt of this.particles) {
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = Math.max(0, pt.life * 2);
      ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.wave,
      hudRight: `WAVE ${this.wave} · SHIPS ${this.lives}`,
      isOver: this.isOver,
      summary: `Reached Wave ${this.wave} and scored ${this.score.toLocaleString()} pts.`,
    };
  }
}
