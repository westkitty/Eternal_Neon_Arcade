import { cabinetImpact } from './cabinetEffects';
import { audioEngine } from '../game/audio';
import { GAME_H, GAME_W, MicrogameAction, MicrogameEngine, MicrogameInputState, MicrogameStatus } from './types';

const WELL_COLS = 10;
const WELL_ROWS = 18;
const CELL = 18;
const WELL_X = Math.floor((GAME_W - WELL_COLS * CELL) / 2);
const WELL_Y = Math.floor((GAME_H - WELL_ROWS * CELL) / 2);

interface PieceDef {
  shape: number[][];
  color: string;
}

const PIECES: PieceDef[] = [
  { shape: [[1, 1, 1, 1]], color: '#38bdf8' }, // I
  { shape: [[1, 1], [1, 1]], color: '#facc15' }, // O
  { shape: [[0, 1, 0], [1, 1, 1]], color: '#c084fc' }, // T
  { shape: [[0, 1, 1], [1, 1, 0]], color: '#34d399' }, // S
  { shape: [[1, 1, 0], [0, 1, 1]], color: '#f43f5e' }, // Z
  { shape: [[1, 0, 0], [1, 1, 1]], color: '#60a5fa' }, // J
  { shape: [[0, 0, 1], [1, 1, 1]], color: '#fb923c' }, // L
];

export class StackMatrixGame implements MicrogameEngine {
  public readonly width = GAME_W;
  public readonly height = GAME_H;

  private board: Array<Array<string | null>> = [];
  private curShape: number[][] = [];
  private curColor = '#38bdf8';
  private curX = 3;
  private curY = 0;
  private nextPieceIdx = 0;
  private score = 0;
  private lines = 0;
  private level = 1;
  private isOver = false;
  private dropAccum = 0;
  private moveRepeatTimer = 0;
  private clearFlashTimer = 0;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.board = Array.from({ length: WELL_ROWS }, () => Array(WELL_COLS).fill(null));
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.isOver = false;
    this.dropAccum = 0;
    this.moveRepeatTimer = 0;
    this.clearFlashTimer = 0;
    this.nextPieceIdx = Math.floor(Math.random() * PIECES.length);
    this.spawnPiece();
  }

  private spawnPiece(): void {
    const def = PIECES[this.nextPieceIdx];
    this.nextPieceIdx = Math.floor(Math.random() * PIECES.length);
    this.curShape = def.shape.map((r) => [...r]);
    this.curColor = def.color;
    this.curX = Math.floor((WELL_COLS - this.curShape[0].length) / 2);
    this.curY = 0;
    if (!this.canFit(this.curShape, this.curX, this.curY)) {
      this.isOver = true;
      audioEngine.playSfx('gameOver');
    }
  }

  private canFit(shape: number[][], ox: number, oy: number): boolean {
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const nx = ox + c;
        const ny = oy + r;
        if (nx < 0 || nx >= WELL_COLS || ny >= WELL_ROWS) return false;
        if (ny >= 0 && this.board[ny][nx] !== null) return false;
      }
    }
    return true;
  }

  private rotateCurrent(): void {
    const rows = this.curShape.length;
    const cols = this.curShape[0].length;
    const rotated: number[][] = Array.from({ length: cols }, (_, c) =>
      Array.from({ length: rows }, (_, r) => this.curShape[rows - 1 - r][c])
    );
    // Wall kicks
    for (const kick of [0, -1, 1, -2, 2]) {
      if (this.canFit(rotated, this.curX + kick, this.curY)) {
        this.curShape = rotated;
        this.curX += kick;
        audioEngine.playSfx('click');
        return;
      }
    }
  }

  private lockPiece(): void {
    for (let r = 0; r < this.curShape.length; r++) {
      for (let c = 0; c < this.curShape[r].length; c++) {
        if (!this.curShape[r][c]) continue;
        const ny = this.curY + r;
        const nx = this.curX + c;
        if (ny >= 0 && ny < WELL_ROWS && nx >= 0 && nx < WELL_COLS) {
          this.board[ny][nx] = this.curColor;
        }
      }
    }
    audioEngine.playSfx('drop');

    // Clear full lines
    let cleared = 0;
    for (let r = WELL_ROWS - 1; r >= 0; r--) {
      if (this.board[r].every((cell) => cell !== null)) {
        for (let c = 1; c < WELL_COLS; c += 3) cabinetImpact(this, WELL_X + c * CELL, WELL_Y + (r + .5) * CELL, '#67e8f9', .85);
        this.board.splice(r, 1);
        this.board.unshift(Array(WELL_COLS).fill(null));
        cleared += 1;
        r += 1;
      }
    }

    if (cleared > 0) {
      const pts = [0, 120, 320, 620, 1100][cleared] || 1200;
      this.score += pts * this.level;
      this.lines += cleared;
      this.level = 1 + Math.floor(this.lines / 8);
      this.clearFlashTimer = 0.22;
      audioEngine.playSfx('lineClear');
    } else {
      this.score += 15;
    }

    this.spawnPiece();
  }

  public onAction(action: MicrogameAction): void {
    if (this.isOver) return;
    if (action === 'left') {
      if (this.canFit(this.curShape, this.curX - 1, this.curY)) {
        this.curX -= 1;
        audioEngine.playSfx('click');
      }
    } else if (action === 'right') {
      if (this.canFit(this.curShape, this.curX + 1, this.curY)) {
        this.curX += 1;
        audioEngine.playSfx('click');
      }
    } else if (action === 'rotate' || action === 'up') {
      this.rotateCurrent();
    } else if (action === 'down') {
      if (this.canFit(this.curShape, this.curX, this.curY + 1)) {
        this.curY += 1;
        this.score += 2;
      }
    } else if (action === 'hardDrop' || action === 'fire') {
      let dropped = 0;
      while (this.canFit(this.curShape, this.curX, this.curY + 1)) {
        this.curY += 1;
        dropped += 1;
      }
      this.score += dropped * 3;
      this.lockPiece();
    }
  }

  public update(dt: number, input: MicrogameInputState): void {
    if (this.isOver) return;
    if (this.clearFlashTimer > 0) this.clearFlashTimer -= dt;

    // Gentle auto-repeat for held left/right/down
    this.moveRepeatTimer -= dt;
    if (this.moveRepeatTimer <= 0) {
      if (input.left && this.canFit(this.curShape, this.curX - 1, this.curY)) {
        this.curX -= 1;
        this.moveRepeatTimer = 0.11;
      } else if (input.right && this.canFit(this.curShape, this.curX + 1, this.curY)) {
        this.curX += 1;
        this.moveRepeatTimer = 0.11;
      } else if (input.down) {
        if (this.canFit(this.curShape, this.curX, this.curY + 1)) {
          this.curY += 1;
          this.score += 1;
          this.moveRepeatTimer = 0.055;
        }
      }
    }

    const gravityStep = Math.max(0.11, 0.72 - (this.level - 1) * 0.075);
    this.dropAccum += dt;
    if (this.dropAccum >= gravityStep) {
      this.dropAccum = 0;
      if (this.canFit(this.curShape, this.curX, this.curY + 1)) {
        this.curY += 1;
      } else {
        this.lockPiece();
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#071316';
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Well background
    ctx.fillStyle = this.clearFlashTimer > 0 ? '#113038' : '#0b1822';
    ctx.fillRect(WELL_X, WELL_Y, WELL_COLS * CELL, WELL_ROWS * CELL);

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.1)';
    ctx.lineWidth = 1;
    for (let c = 0; c <= WELL_COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(WELL_X + c * CELL, WELL_Y);
      ctx.lineTo(WELL_X + c * CELL, WELL_Y + WELL_ROWS * CELL);
      ctx.stroke();
    }
    for (let r = 0; r <= WELL_ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(WELL_X, WELL_Y + r * CELL);
      ctx.lineTo(WELL_X + WELL_COLS * CELL, WELL_Y + r * CELL);
      ctx.stroke();
    }

    // Locked blocks
    for (let r = 0; r < WELL_ROWS; r++) {
      for (let c = 0; c < WELL_COLS; c++) {
        const col = this.board[r][c];
        if (!col) continue;
        this.drawBlock(ctx, WELL_X + c * CELL, WELL_Y + r * CELL, col, 1);
      }
    }

    // Ghost landing preview
    if (!this.isOver) {
      let gy = this.curY;
      while (this.canFit(this.curShape, this.curX, gy + 1)) gy += 1;
      for (let r = 0; r < this.curShape.length; r++) {
        for (let c = 0; c < this.curShape[r].length; c++) {
          if (!this.curShape[r][c]) continue;
          this.drawBlock(
            ctx,
            WELL_X + (this.curX + c) * CELL,
            WELL_Y + (gy + r) * CELL,
            this.curColor,
            0.22
          );
        }
      }

      // Active falling piece
      for (let r = 0; r < this.curShape.length; r++) {
        for (let c = 0; c < this.curShape[r].length; c++) {
          if (!this.curShape[r][c]) continue;
          this.drawBlock(
            ctx,
            WELL_X + (this.curX + c) * CELL,
            WELL_Y + (this.curY + r) * CELL,
            this.curColor,
            1
          );
        }
      }
    }

    // Well border
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.strokeRect(WELL_X - 1, WELL_Y - 1, WELL_COLS * CELL + 2, WELL_ROWS * CELL + 2);

    // Side Next Piece Box
    const boxX = WELL_X + WELL_COLS * CELL + 22;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(boxX, WELL_Y + 12, 92, 86);
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
    ctx.strokeRect(boxX, WELL_Y + 12, 92, 86);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('NEXT', boxX + 46, WELL_Y + 28);

    const nextDef = PIECES[this.nextPieceIdx];
    const nw = nextDef.shape[0].length * 14;
    const nh = nextDef.shape.length * 14;
    const sx = boxX + (92 - nw) / 2;
    const sy = WELL_Y + 38 + (52 - nh) / 2;
    for (let r = 0; r < nextDef.shape.length; r++) {
      for (let c = 0; c < nextDef.shape[r].length; c++) {
        if (!nextDef.shape[r][c]) continue;
        ctx.fillStyle = nextDef.color;
        ctx.fillRect(sx + c * 14 + 1, sy + r * 14 + 1, 12, 12);
      }
    }

    // Left panel stats
    const leftBoxX = WELL_X - 114;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(leftBoxX, WELL_Y + 12, 92, 108);
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
    ctx.strokeRect(leftBoxX, WELL_Y + 12, 92, 108);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px ui-monospace, monospace';
    ctx.fillText('LINES', leftBoxX + 46, WELL_Y + 34);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 18px ui-monospace, monospace';
    ctx.fillText(String(this.lines), leftBoxX + 46, WELL_Y + 56);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px ui-monospace, monospace';
    ctx.fillText('LEVEL', leftBoxX + 46, WELL_Y + 82);
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 18px ui-monospace, monospace';
    ctx.fillText(String(this.level), leftBoxX + 46, WELL_Y + 104);
  }

  private drawBlock(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    alpha: number
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(x + 1, y + 1, CELL - 2, 3);
    ctx.restore();
  }

  public getStatus(): MicrogameStatus {
    return {
      score: this.score,
      level: this.level,
      hudRight: `LV.${this.level} · LINES ${this.lines}`,
      isOver: this.isOver,
      summary: `Cleared ${this.lines} lines (Lv.${this.level}) for ${this.score.toLocaleString()} pts.`,
    };
  }
}
