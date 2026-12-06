export interface MicrogameInputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  action: boolean;
  lane0: boolean;
  lane1: boolean;
  lane2: boolean;
  lane3: boolean;
}

export type MicrogameAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'rotate'
  | 'hardDrop'
  | 'fire'
  | 'flagToggle'
  | 'lane0'
  | 'lane1'
  | 'lane2'
  | 'lane3';

export interface MicrogameStatus {
  score: number;
  level: number;
  hudRight: string;
  isOver: boolean;
  summary: string;
}

export interface MicrogameEngine {
  readonly width: number;
  readonly height: number;
  reset(): void;
  update(dt: number, input: MicrogameInputState): void;
  render(ctx: CanvasRenderingContext2D): void;
  onAction(action: MicrogameAction): void;
  onPointer?(normX: number, normY: number, isDown: boolean): void;
  onClick?(normX: number, normY: number, isSecondary?: boolean): void;
  getStatus(): MicrogameStatus;
}

export const GAME_W = 480;
export const GAME_H = 360;
