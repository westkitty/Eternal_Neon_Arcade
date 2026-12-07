import { cabinetImpact } from './cabinetEffects';
import { audioEngine } from '../game/audio';
import { GAME_H, GAME_W, MicrogameAction, MicrogameEngine, MicrogameInputState, MicrogameStatus } from './types';

interface RhythmNote {
  id: number;
  lane: number; // 0..3
  hitTime: number; // seconds from start
  hit: boolean;
  missed: boolean;
}

const LANE_COLORS = ['#38bdf8', '#f43f5e', '#facc15', '#e879f9'];
const LANE_KEYS = ['D', 'F', 'J', 'K'];
const HIT_Y = GAME_H - 54;
const APPROACH_TIME = 1.55;

export class BeatPulseDXGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;

  private songTime = 0;
  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private hype = 75; // 0..100
  private level = 1;
  private isOver = false;
  private notes: RhythmNote[] = [];
  private nextSpawnTime = 1.0;
  private nextNoteId = 1;
  private laneFlash = [0, 0, 0, 0];
  private judgeText = '';
  private judgeColor = '#facc15';
  private judgeTimer = 0;
  private beatPulse = 0;
  private lastBeatIdx = -1;
  private patternStep = 0;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.songTime = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.hype = 75;
    this.level = 1;
    this.isOver = false;
    this.notes = [];
    this.nextSpawnTime = 1.05;
    this.nextNoteId = 1;
    this.laneFlash = [0, 0, 0, 0];
    this.judgeText = 'GET READY!';
    this.judgeColor = '#38bdf8';
    this.judgeTimer = 1.0;
    this.beatPulse = 0;
    this.lastBeatIdx = -1;
    this.patternStep = 0;
  }

  private getBeatInterval(): number {
    // Escalates smoothly from 118 BPM (0.508s) up to 164 BPM (0.365s)
    const bpm = Math.min(164, 118 + (this.level - 1) * 10);
    return 60 / bpm;
  }

  public onAction(action: MicrogameAction): void {
    if (this.isOver) return;
    if (action === 'lane0' || action === 'left') this.pressLane(0);
    else if (action === 'lane1' || action === 'down') this.pressLane(1);
    else if (action === 'lane2' || action === 'up') this.pressLane(2);
    else if (action === 'lane3' || action === 'right') this.pressLane(3);
  }

  private pressLane(lane: number): void {
    this.laneFlash[lane] = 1.0;

    // Find closest unhit note in this lane
    let best: RhythmNote | null = null;
    let bestDelta = 999;
    for (const n of this.notes) {
      if (n.lane !== lane || n.hit || n.missed) continue;
      const delta = Math.abs(n.hitTime - this.songTime);
      if (delta < bestDelta) {
        bestDelta = delta;
        best = n;
      }
    }

    if (best && bestDelta <= 0.19) {
      cabinetImpact(this, (GAME_W - 256) / 2 + (lane + .5) * 64, HIT_Y, LANE_COLORS[lane], bestDelta <= .068 ? 1.6 : .8);
      best.hit = true;
      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      const mult = Math.min(4, 1 + Math.floor(this.combo / 8));
      audioEngine.playBeatNote(lane);

      if (bestDelta <= 0.068) {
        this.score += 120 * mult;
        this.hype = Math.min(100, this.hype + 4.5);
        this.judgeText = `PERFECT ×${mult}`;
        this.judgeColor = '#facc15';
        audioEngine.playSfx('notePerfect');
      } else if (bestDelta <= 0.13) {
        this.score += 80 * mult;
        this.hype = Math.min(100, this.hype + 2.5);
        this.judgeText = `GREAT ×${mult}`;
        this.judgeColor = '#34d399';
        audioEngine.playSfx('noteGood');
      } else {
        this.score += 45 * mult;
        this.hype = Math.min(100, this.hype + 1);
        this.judgeText = 'GOOD';
        this.judgeColor = '#38bdf8';
        audioEngine.playSfx('noteGood');
      }
      this.judgeTimer = 0.55;
    } else {
      // Ghost tap penalty
      this.combo = 0;
      this.hype = Math.max(0, this.hype - 5);
      this.judgeText = 'MISS';
      this.judgeColor = '#f43f5e';
      this.judgeTimer = 0.45;
      audioEngine.playSfx('noteMiss');
    }
  }

  public update(dt: number, _input: MicrogameInputState): void {
    if (this.isOver) return;

    this.songTime += dt;
    this.level = 1 + Math.floor(this.songTime / 12);

    const beatInterval = this.getBeatInterval();
    const curBeat = Math.floor(this.songTime / beatInterval);
    if (curBeat !== this.lastBeatIdx) {
      this.lastBeatIdx = curBeat;
      this.beatPulse = 1.0;
    }
    this.beatPulse = Math.max(0, this.beatPulse - dt * 3.8);

    for (let i = 0; i < 4; i++) {
      this.laneFlash[i] = Math.max(0, this.laneFlash[i] - dt * 5.5);
    }
    if (this.judgeTimer > 0) this.judgeTimer -= dt;

    // Schedule musical rhythmic patterns ahead of approach window
    while (this.nextSpawnTime < this.songTime + APPROACH_TIME + 0.5) {
      const patterns = [
        [0, 1, 2, 3, 2, 1, 0, 2],
        [0, 3, 1, 2, 0, 1, 3, 2],
        [1, 2, 0, 3, 2, 1, 3, 0],
      ];
      const pat = patterns[(this.level - 1) % patterns.length];
      const lane = pat[this.patternStep % pat.length];
      this.notes.push({
        id: this.nextNoteId++,
        lane,
        hitTime: this.nextSpawnTime,
        hit: false,
        missed: false,
      });

      // Occasional crisp chord on Level 3+
      if (this.level >= 3 && this.patternStep % 4 === 0) {
        const secondLane = (lane + 2) % 4;
        this.notes.push({
          id: this.nextNoteId++,
          lane: secondLane,
          hitTime: this.nextSpawnTime,
          hit: false,
          missed: false,
        });
      }

      this.patternStep += 1;
      const stepDiv = this.level >= 4 && this.patternStep % 4 === 3 ? 0.5 : 1.0;
      this.nextSpawnTime += beatInterval * stepDiv;
    }

    // Check missed notes passing hit bar
    for (let i = this.notes.length - 1; i >= 0; i--) {
      const n = this.notes[i];
      if (!n.hit && !n.missed && this.songTime - n.hitTime > 0.19) {
        n.missed = true;
        this.combo = 0;
        this.hype = Math.max(0, this.hype - 11);
        this.judgeText = 'MISS';
        this.judgeColor = '#f43f5e';
        this.judgeTimer = 0.5;
        audioEngine.playSfx('noteMiss');
      }
      if (this.songTime - n.hitTime > 0.6) {
        this.notes.splice(i, 1);
      }
    }

    if (this.hype <= 0) {
      this.isOver = true;
      audioEngine.playSfx('gameOver');
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#0c071b';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Pulsing synth equalizer backdrop
    for (let i = 0; i < 16; i++) {
      const h = 18 + Math.abs(Math.sin(this.songTime * 5 + i * 0.7)) * 34 * (0.5 + this.beatPulse * 0.7);
      ctx.fillStyle = 'rgba(232, 121, 249, 0.14)';
      ctx.fillRect(i * 30 + 4, GAME_H - h, 22, h);
    }

    const highwayW = 256;
    const leftX = (GAME_W - highwayW) / 2;
    const laneW = highwayW / 4;

    // Highway background
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(leftX, 0, highwayW, GAME_H);

    // Beat measure horizontal lines
    const beatInt = this.getBeatInterval();
    const frac = (this.songTime % beatInt) / beatInt;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    for (let k = 0; k < 6; k++) {
      const y = ((k + frac) / 4) * HIT_Y;
      ctx.beginPath();
      ctx.moveTo(leftX, y);
      ctx.lineTo(leftX + highwayW, y);
      ctx.stroke();
    }

    // 4 lanes + flash overlays + receptor targets
    for (let l = 0; l < 4; l++) {
      const lx = leftX + l * laneW;
      if (this.laneFlash[l] > 0) {
        ctx.fillStyle = `${LANE_COLORS[l]}${Math.round(this.laneFlash[l] * 75).toString(16).padStart(2, '0')}`;
        ctx.fillRect(lx, 0, laneW, GAME_H);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.strokeRect(lx, 0, laneW, GAME_H);

      // Target receptor bar
      ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
      ctx.fillRect(lx + 6, HIT_Y - 11, laneW - 12, 22);
      ctx.strokeStyle = LANE_COLORS[l];
      ctx.lineWidth = 2 + this.laneFlash[l] * 2;
      ctx.strokeRect(lx + 6, HIT_Y - 11, laneW - 12, 22);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(LANE_KEYS[l], lx + laneW / 2, HIT_Y + 4);
    }

    // Falling glowing notes
    for (const n of this.notes) {
      if (n.hit) continue;
      const timeLeft = n.hitTime - this.songTime;
      const progress = 1 - timeLeft / APPROACH_TIME;
      if (progress < -0.05 || progress > 1.25) continue;
      const ny = progress * HIT_Y;
      const nx = leftX + n.lane * laneW;

      ctx.fillStyle = LANE_COLORS[n.lane];
      ctx.fillRect(nx + 8, ny - 8, laneW - 16, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(nx + 12, ny - 4, laneW - 24, 5);
    }

    // Side Hype Meter
    const meterX = leftX + highwayW + 20;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(meterX, 54, 16, 220);
    const fillH = Math.round((this.hype / 100) * 220);
    ctx.fillStyle = this.hype > 35 ? '#34d399' : '#f43f5e';
    ctx.fillRect(meterX, 54 + (220 - fillH), 16, fillH);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(meterX, 54, 16, 220);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('HYPE', meterX + 8, 44);

    // Left Combo Counter
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(this.combo), leftX / 2, 168);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px ui-monospace, monospace';
    ctx.fillText('COMBO', leftX / 2, 184);

    // Judgment Popup
    if (this.judgeTimer > 0) {
      ctx.fillStyle = this.judgeColor;
      ctx.font = 'bold 16px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(this.judgeText, GAME_W / 2, 128);
    }
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.level,
      hudRight: `LV.${this.level} · MAX COMBO ${this.maxCombo}`,
      isOver: this.isOver,
      summary: `Hit a ${this.maxCombo}x max combo and scored ${this.score.toLocaleString()} pts.`,
    };
  }
}
