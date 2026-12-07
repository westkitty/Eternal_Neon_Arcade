import { cabinetImpact } from './cabinetEffects';
import { audioEngine } from '../game/audio';
import { GAME_H, GAME_W, MicrogameAction, MicrogameEngine, MicrogameInputState, MicrogameStatus } from './types';

// Closed oval-chicane neon circuit defined by centerline waypoints
const TRACK_POINTS: Array<{ x: number; y: number }> = [
  { x: 240, y: 298 }, // Start/finish straight
  { x: 370, y: 298 },
  { x: 422, y: 248 },
  { x: 422, y: 122 },
  { x: 368, y: 66 },
  { x: 266, y: 66 },
  { x: 235, y: 126 }, // Technical inner chicane!
  { x: 185, y: 126 },
  { x: 145, y: 68 },
  { x: 74, y: 82 },
  { x: 56, y: 165 },
  { x: 64, y: 256 },
  { x: 125, y: 298 },
];

const BOOST_PADS = [
  { x: 325, y: 298 },
  { x: 422, y: 182 },
  { x: 60, y: 212 },
];

const TRACK_HALF_WIDTH = 34;
const TOTAL_LAPS = 3;

export class TurboApexGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;

  private x = 225;
  private y = 298;
  private angle = 0;
  private speed = 0;
  private boostTimer = 0;
  private lap = 1;
  private checkpointIdx = 1;
  private timeLeft = 45;
  private elapsed = 0;
  private score = 0;
  private isOver = false;
  private finishedAllLaps = false;
  private skids: Array<{ x: number; y: number; life: number }> = [];

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.x = 218;
    this.y = 298;
    this.angle = 0;
    this.speed = 0;
    this.boostTimer = 0;
    this.lap = 1;
    this.checkpointIdx = 1;
    this.timeLeft = 45;
    this.elapsed = 0;
    this.score = 0;
    this.isOver = false;
    this.finishedAllLaps = false;
    this.skids = [];
  }

  public onAction(_action: MicrogameAction): void {
    // Driving uses continuous input state
  }

  private distanceToTrackCenter(px: number, py: number): number {
    let minD = 9999;
    for (let i = 0; i < TRACK_POINTS.length; i++) {
      const a = TRACK_POINTS[i];
      const b = TRACK_POINTS[(i + 1) % TRACK_POINTS.length];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const len2 = abx * abx + aby * aby;
      const t = Math.max(0, Math.min(1, ((px - a.x) * abx + (py - a.y) * aby) / len2));
      const cx = a.x + abx * t;
      const cy = a.y + aby * t;
      const d = Math.hypot(px - cx, py - cy);
      if (d < minD) minD = d;
    }
    return minD;
  }

  public update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;

    this.elapsed += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.boostTimer > 0) this.boostTimer -= dt;

    const onTrack = this.distanceToTrackCenter(this.x, this.y) <= TRACK_HALF_WIDTH + 4;
    const maxSpd = this.boostTimer > 0 ? 275 : onTrack ? 210 : 105;

    // Acceleration / Brake (auto-throttle when holding up or action, gentle coast otherwise)
    if (input.up || input.action) {
      this.speed += (onTrack ? 220 : 120) * dt;
    } else if (input.down) {
      this.speed -= 260 * dt;
    } else {
      this.speed *= Math.pow(0.28, dt);
    }

    if (this.speed > maxSpd) {
      this.speed += (maxSpd - this.speed) * Math.min(1, dt * 6);
    }
    this.speed = Math.max(-70, this.speed);

    // Steering responsiveness scales cleanly with speed
    const steerDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (steerDir !== 0 && Math.abs(this.speed) > 10) {
      const turnRate = 3.25 * (this.speed >= 0 ? 1 : -1);
      this.angle += steerDir * turnRate * dt;
      if (onTrack && this.speed > 135) {
        this.skids.push({ x: this.x, y: this.y, life: 0.7 });
      }
    }

    this.x += Math.cos(this.angle) * this.speed * dt;
    this.y += Math.sin(this.angle) * this.speed * dt;

    // Clamp to arena walls
    this.x = Math.max(16, Math.min(GAME_W - 16, this.x));
    this.y = Math.max(16, Math.min(GAME_H - 16, this.y));

    // Boost pads
    for (const pad of BOOST_PADS) {
      if (Math.hypot(this.x - pad.x, this.y - pad.y) < 20 && this.boostTimer <= 0.1) {
        this.boostTimer = 1.15;
        this.speed = Math.max(this.speed, 245);
        this.score += 75;
        cabinetImpact(this, this.x, this.y, '#22d3ee', 1.3);
        audioEngine.playSfx('powerup');
      }
    }

    // Checkpoints around the loop
    const nextPt = TRACK_POINTS[this.checkpointIdx];
    if (Math.hypot(this.x - nextPt.x, this.y - nextPt.y) < 48) {
      this.score += 65;
      this.checkpointIdx = (this.checkpointIdx + 1) % TRACK_POINTS.length;
      if (this.checkpointIdx === 1) {
        // Completed a full lap!
        audioEngine.playSfx('lap');
        this.score += 450 + Math.round(this.timeLeft * 12);
        cabinetImpact(this, this.x, this.y, '#fbbf24', 2.2);
        if (this.lap >= TOTAL_LAPS) {
          this.finishedAllLaps = true;
          this.score += Math.round(this.timeLeft * 45);
          this.isOver = true;
          audioEngine.playSfx('fanfare');
          return;
        }
        this.lap += 1;
        this.timeLeft = Math.min(45, this.timeLeft + 10);
      }
    }

    // Skid decay
    for (let i = this.skids.length - 1; i >= 0; i--) {
      this.skids[i].life -= dt;
      if (this.skids[i].life <= 0) this.skids.splice(i, 1);
    }

    if (this.timeLeft <= 0) {
      this.isOver = true;
      audioEngine.playSfx('gameOver');
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    // Deep emerald night infield grass
    ctx.fillStyle = '#0b2220';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Subtle infield stripe pattern
    ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
    for (let x = 0; x < GAME_W; x += 32) {
      ctx.fillRect(x, 0, 16, GAME_H);
    }

    const drawLoopPath = () => {
      ctx.beginPath();
      TRACK_POINTS.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
    };

    // Outer red/white apex border
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 8;
    drawLoopPath();
    ctx.stroke();

    // Asphalt road surface
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = TRACK_HALF_WIDTH * 2;
    drawLoopPath();
    ctx.stroke();

    // Dashed glowing racing centerline
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    drawLoopPath();
    ctx.stroke();
    ctx.setLineDash([]);

    // Checkered Start/Finish Line
    const sf = TRACK_POINTS[0];
    for (let r = -3; r <= 3; r++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
        ctx.fillRect(sf.x - 6 + c * 6, sf.y + r * 9 - 4, 6, 9);
      }
    }

    // Boost pads
    for (const pad of BOOST_PADS) {
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(pad.x, pad.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090d16';
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('>>', pad.x, pad.y + 3.5);
    }

    // Next checkpoint subtle beacon
    const cp = TRACK_POINTS[this.checkpointIdx];
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cp.x, cp.y, 14 + Math.sin(this.elapsed * 8) * 3, 0, Math.PI * 2);
    ctx.stroke();

    // Skid marks
    for (const sk of this.skids) {
      ctx.fillStyle = `rgba(15, 23, 42, ${sk.life * 0.65})`;
      ctx.fillRect(sk.x - 2, sk.y - 2, 4, 4);
    }

    // Racer car sprite
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    if (this.boostTimer > 0) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-19, -4, 9, 8);
    }
    // Wheels
    ctx.fillStyle = '#090d16';
    ctx.fillRect(-9, -8, 6, 3);
    ctx.fillRect(4, -8, 6, 3);
    ctx.fillRect(-9, 5, 6, 3);
    ctx.fillRect(4, 5, 6, 3);
    // Body
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(-11, -6, 22, 12);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-11, -2, 22, 4);
    // Windshield
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(1, -4, 5, 8);
    ctx.restore();

    // Speedometer bar bottom-left
    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.fillRect(12, GAME_H - 30, 118, 18);
    ctx.fillStyle = this.boostTimer > 0 ? '#22d3ee' : '#fb923c';
    const spdPct = Math.max(0, Math.min(1, this.speed / 260));
    ctx.fillRect(15, GAME_H - 27, Math.round(spdPct * 112), 12);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 9px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.max(0, Math.round(this.speed * 1.1))} KM/H`, 19, GAME_H - 18);
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.lap,
      hudRight: `LAP ${this.lap}/${TOTAL_LAPS} · ${this.timeLeft.toFixed(1)}s`,
      isOver: this.isOver,
      summary: this.finishedAllLaps
        ? `Finished 3 Laps in ${this.elapsed.toFixed(1)}s for ${this.score.toLocaleString()} pts!`
        : `Time expired on Lap ${this.lap}/${TOTAL_LAPS} (${this.score.toLocaleString()} pts).`,
    };
  }
}
