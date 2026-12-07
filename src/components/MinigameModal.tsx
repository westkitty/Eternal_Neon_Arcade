import React, { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../game/audio';
import { MINIGAME_META } from '../game/catalog';
import { ArcadeSimulationEngine } from '../game/engine';
import { MinigameId, TournamentRecord } from '../game/types';
import { createMicrogameInstance } from '../minigames/registry';
import {
  GAME_H,
  GAME_W,
  MicrogameAction,
  MicrogameEngine,
  MicrogameInputState,
  MicrogameStatus,
} from '../minigames/types';
import { RotateCcw, Trophy, X } from 'lucide-react';
import { FullscreenButton } from './FullscreenButton';
import { CabinetEffects } from '../minigames/cabinetEffects';

interface MinigameModalProps {
  minigameId: MinigameId;
  facilityUid?: string;
  tournamentId?: string;
  tournamentName?: string;
  testMode?: boolean;
  returnAudioMode?: 'silent' | 'floor';
  engine: ArcadeSimulationEngine;
  onExit: () => void;
}

export const MinigameModal: React.FC<MinigameModalProps> = ({
  minigameId,
  facilityUid,
  tournamentId,
  tournamentName,
  testMode = false,
  returnAudioMode = 'floor',
  engine,
  onExit,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<MicrogameEngine | null>(null);
  const inputRef = useRef<MicrogameInputState>({
    left: false,
    right: false,
    up: false,
    down: false,
    action: false,
    lane0: false,
    lane1: false,
    lane2: false,
    lane3: false,
  });
  const effectsRef = useRef<CabinetEffects | null>(null);
  const reportedOverRef = useRef(false);
  const activeCanvasPointerRef = useRef<number | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const [status, setStatus] = useState<MicrogameStatus>({
    score: 0,
    level: 1,
    hudRight: '',
    isOver: false,
    summary: '',
  });
  const [rewardInfo, setRewardInfo] = useState<{
    isNewRecord: boolean;
    cashReward: number;
    repReward: number;
    cabinetBonusAdded: number;
    tournamentResult?: TournamentRecord;
  } | null>(null);

  const meta = MINIGAME_META[minigameId];
  const scheme = meta.controlScheme;
  const highScores = engine.state.highScores[minigameId] || [];
  const topScore = highScores[0]?.score || 0;

  // Clean lifecycle: pause management simulation & switch audio on mount, fully tear down on unmount
  useEffect(() => {
    engine.setModalPaused(true);
    // Keep synth note games crystal clear without conflicting auto-music
    const muteMusic = minigameId === 'beat_pulse' || minigameId === 'simon_synth';
    audioEngine.setMode('minigame', muteMusic);

    const instance = createMicrogameInstance(minigameId);
    gameRef.current = instance;
    const effects = new CabinetEffects(meta.accent, window.matchMedia('(pointer: coarse)').matches ? 96 : 160);
    effects.reset(instance);
    effectsRef.current = effects;
    reportedOverRef.current = false;
    setRewardInfo(null);

    let rafId = 0;
    let lastTime = performance.now();
    let hudAccum = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const game = gameRef.current;
      if (game && !document.hidden) {
        game.update(dt, inputRef.current);
        const st = game.getStatus();
        effects.step(game, st, dt, window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (ctx) {
          game.render(ctx);
          effects.draw(ctx);
        }
        hudAccum += dt;
        if (hudAccum >= 0.08 || (st.isOver && !reportedOverRef.current)) {
          hudAccum = 0;
          setStatus(st);
        }

        if (st.isOver && !reportedOverRef.current) {
          reportedOverRef.current = true;
          if (!testMode) {
            const res = engine.recordMinigameResult(minigameId, st.score, facilityUid, tournamentId);
            setRewardInfo(res);
          }
        }
      }
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    const isFourLane = scheme === 'lanes4';

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'Escape') {
        onExit();
        return;
      }

      const inp = inputRef.current;
      const g = gameRef.current;

      if (isFourLane) {
        if (e.code === 'KeyD' || e.code === 'ArrowLeft') {
          if (!inp.lane0) g?.onAction('lane0');
          inp.lane0 = true;
          return;
        }
        if (e.code === 'KeyF' || e.code === 'ArrowDown') {
          if (!inp.lane1) g?.onAction('lane1');
          inp.lane1 = true;
          return;
        }
        if (e.code === 'KeyJ' || e.code === 'ArrowUp') {
          if (!inp.lane2) g?.onAction('lane2');
          inp.lane2 = true;
          return;
        }
        if (e.code === 'KeyK' || e.code === 'ArrowRight') {
          if (!inp.lane3) g?.onAction('lane3');
          inp.lane3 = true;
          return;
        }
      }

      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        if (!inp.left) g?.onAction('left');
        inp.left = true;
      }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        if (!inp.right) g?.onAction('right');
        inp.right = true;
      }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        if (!inp.up) g?.onAction(minigameId === 'stack_matrix' ? 'rotate' : 'up');
        inp.up = true;
      }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        if (!inp.down) g?.onAction('down');
        inp.down = true;
      }
      if (e.code === 'KeyX' || (e.code === 'KeyZ' && minigameId === 'warehouse_wizard')) {
        g?.onAction('rotate');
      }
      if (e.code === 'KeyF' && minigameId === 'mine_sweep') {
        g?.onAction('flagToggle');
      }
      if (e.code === 'Space') {
        if (!inp.action) {
          if (minigameId === 'stack_matrix') g?.onAction('hardDrop');
          else if (minigameId === 'mine_sweep') g?.onAction('flagToggle');
          else g?.onAction('fire');
        }
        inp.action = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const inp = inputRef.current;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        inp.left = false;
        inp.lane0 = false;
      }
      if (e.code === 'ArrowRight') {
        inp.right = false;
        inp.lane3 = false;
      }
      if (e.code === 'KeyD') {
        inp.right = false;
        inp.lane0 = false;
      }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        inp.up = false;
        inp.lane2 = false;
      }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        inp.down = false;
        inp.lane1 = false;
      }
      if (e.code === 'Space') inp.action = false;
      if (e.code === 'KeyF') inp.lane1 = false;
      if (e.code === 'KeyJ') inp.lane2 = false;
      if (e.code === 'KeyK') inp.lane3 = false;
    };

    const clearInputs = () => {
      gameRef.current?.onPointer?.(0, 0, false);
      activeCanvasPointerRef.current = null;
      swipeStartRef.current = null;
      inputRef.current = {
        left: false,
        right: false,
        up: false,
        down: false,
        action: false,
        lane0: false,
        lane1: false,
        lane2: false,
        lane3: false,
      };
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    const onVisibility = () => { if (document.hidden) clearInputs(); };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInputs();
      effects.reset(instance);
      effectsRef.current = null;
      gameRef.current = null;
      engine.setModalPaused(false);
      audioEngine.setMode(returnAudioMode);
    };
  }, [minigameId, facilityUid, tournamentId, engine, onExit, scheme, testMode, returnAudioMode]);

  const handleRestart = () => {
    if (!gameRef.current) return;
    gameRef.current.reset();
    effectsRef.current?.reset(gameRef.current);
    reportedOverRef.current = false;
    setRewardInfo(null);
    setStatus(gameRef.current.getStatus());
    audioEngine.playSfx('click');
  };

  const holdKey = (key: keyof MicrogameInputState, action?: MicrogameAction) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      inputRef.current[key] = true;
      if (action) gameRef.current?.onAction(action);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      inputRef.current[key] = false;
    },
    onLostPointerCapture: () => {
      inputRef.current[key] = false;
    },
    onPointerCancel: () => {
      inputRef.current[key] = false;
    },
  });

  const handleCanvasPointer = (e: React.PointerEvent<HTMLCanvasElement>, isDown: boolean) => {
    if (e.type === 'pointerdown') {
      if (activeCanvasPointerRef.current !== null) return;
      activeCanvasPointerRef.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
    } else if (activeCanvasPointerRef.current !== e.pointerId &&
      !(activeCanvasPointerRef.current === null && e.pointerType === 'mouse' && e.type === 'pointermove')) {
      return;
    }
    const ending = e.type === 'pointerup' || e.type === 'pointercancel' || e.type === 'lostpointercapture';
    if (ending) activeCanvasPointerRef.current = null;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    gameRef.current?.onPointer?.(nx, ny, ending ? false : isDown);

    if (e.type === 'pointerdown') {
      gameRef.current?.onClick?.(nx, ny, e.button === 2);
    }

    // Swipe direction detection for all D-Pad games (Pixel Chomp, Neon Viper, Crossway Rush, Neon 2048)
    if (scheme === 'dpad') {
      if (e.type === 'pointerdown') {
        swipeStartRef.current = { x: e.clientX, y: e.clientY };
      } else if (e.type === 'pointermove' && swipeStartRef.current && isDown) {
        const dx = e.clientX - swipeStartRef.current.x;
        const dy = e.clientY - swipeStartRef.current.y;
        if (Math.hypot(dx, dy) > 18) {
          if (Math.abs(dx) > Math.abs(dy)) {
            gameRef.current?.onAction(dx > 0 ? 'right' : 'left');
          } else {
            gameRef.current?.onAction(dy > 0 ? 'down' : 'up');
          }
          swipeStartRef.current = { x: e.clientX, y: e.clientY };
        }
      } else if (ending) {
        swipeStartRef.current = null;
      }
    }
  };

  return (
    <div className="arcade-game-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5">
      <div data-testid="minigame-shell" className="arcade-game-shell w-full max-w-[680px] rounded-xl bg-[#101625] border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[96vh]">
        {/* Cabinet Marquee Header */}
        <div className="arcade-game-header flex items-center justify-between px-4 py-2.5 bg-[#161f33] border-b border-white/10">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display font-bold text-base sm:text-lg text-white truncate">
                {meta.title}
              </h2>
              <span className="text-xs text-slate-400 hidden sm:inline">· {meta.genre}</span>
              {testMode && <span className="text-[10px] font-semibold text-emerald-300" data-testid="test-mode-indicator">DEV TEST</span>}
              {tournamentName && (
                <span className="text-xs font-semibold text-amber-300">· {tournamentName}</span>
              )}
            </div>
            <p className="arcade-desktop-instructions text-[11px] text-slate-400 truncate">{meta.controlsDesktop}</p>
            <p className="arcade-touch-instructions text-[11px] text-slate-300">{meta.controlsTouch}</p>
          </div>
          <div className="arcade-game-actions flex items-center gap-2 shrink-0">
            <FullscreenButton />
            <button
              type="button"
              onClick={handleRestart}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restart</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-900 text-xs font-medium text-rose-100 transition-colors whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              <span>Exit</span>
            </button>
          </div>
        </div>

        {/* Live Score Bar */}
        <div className="arcade-game-score flex items-center justify-between px-4 py-1.5 bg-[#0b101d] border-b border-white/10 text-xs font-mono-num">
          <div className="flex items-center gap-4">
            <span className="text-amber-300 font-bold">
              SCORE {status.score.toLocaleString()}
            </span>
            <span className="text-slate-400">
              RECORD {Math.max(topScore, status.score).toLocaleString()}
            </span>
          </div>
          <span className="text-sky-300 font-semibold">{status.hudRight}</span>
        </div>

        {/* Game Screen */}
        <div className="arcade-game-screen relative bg-black flex items-center justify-center p-2">
          <canvas
            ref={canvasRef}
            data-testid="minigame-canvas"
            width={GAME_W}
            height={GAME_H}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => handleCanvasPointer(e, true)}
            onPointerMove={(e) =>
              handleCanvasPointer(
                e,
                activeCanvasPointerRef.current === e.pointerId || e.buttons > 0 || (scheme === 'paddle' && e.pointerType === 'mouse')
              )
            }
            onPointerUp={(e) => handleCanvasPointer(e, false)}
            onPointerCancel={(e) => handleCanvasPointer(e, false)}
            onLostPointerCapture={(e) => handleCanvasPointer(e, false)}
            className="w-full max-w-[580px] aspect-[4/3] rounded-md border border-white/10 touch-none pixelated cursor-crosshair"
          />

          {/* Game Over / Tournament Result Overlay */}
          {status.isOver && (
            <div className="arcade-result-overlay absolute inset-2 flex items-center justify-center bg-[#090d16]/88 rounded-md p-4">
              <div className="w-full max-w-sm rounded-xl bg-[#141c2e] border border-white/15 p-5 text-center space-y-3 shadow-xl">
                <div className="text-xs font-semibold tracking-wider text-amber-400">
                  {rewardInfo?.tournamentResult ? 'TOURNAMENT COMPLETE' : 'GAME OVER'}
                </div>
                <div className="font-mono-num text-3xl font-bold text-white">
                  {status.score.toLocaleString()} pts
                </div>
                <p className="text-xs text-slate-300">{status.summary}</p>

                {rewardInfo && (
                  <div className="py-2.5 px-3 rounded-lg bg-[#0d1322] border border-white/10 text-xs space-y-1.5">
                    {rewardInfo.isNewRecord && (
                      <div className="text-amber-300 font-semibold flex items-center justify-center gap-1.5">
                        <Trophy className="w-3.5 h-3.5" />
                        <span>New Cabinet Floor Record!</span>
                      </div>
                    )}
                    <div className="text-slate-300 font-mono-num">
                      Earned +${rewardInfo.cashReward} · +{rewardInfo.repReward} Rep
                      {rewardInfo.cabinetBonusAdded > 0 &&
                        ` · +${rewardInfo.cabinetBonusAdded}% Machine Hype`}
                    </div>

                    {rewardInfo.tournamentResult && (
                      <div className="pt-2 mt-2 border-t border-white/10 text-left space-y-1">
                        <div className="text-amber-300 font-semibold text-center mb-1">
                          Standings ({rewardInfo.tournamentResult.name})
                        </div>
                        {rewardInfo.tournamentResult.standings.map((st) => (
                          <div
                            key={`${st.rank}_${st.name}`}
                            className={`flex justify-between text-[11px] font-mono-num ${
                              st.isPlayer ? 'text-amber-300 font-bold' : 'text-slate-300'
                            }`}
                          >
                            <span>
                              #{st.rank} {st.name}
                            </span>
                            <span>{st.score.toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-center gap-2 pt-1">
                  {!tournamentId && (
                    <button
                      type="button"
                      onClick={handleRestart}
                      className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap"
                    >
                      Play Again
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onExit}
                    className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-semibold text-xs transition-colors whitespace-nowrap"
                  >
                    Return to Floor
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Dedicated Touch & Quick Controls tailored to all 10 ControlSchemes */}
        <div data-testid="minigame-controls" className="arcade-game-controls px-4 py-3 bg-[#141c2e] border-t border-white/10">
          {scheme === 'lanes4' && (
            <div className="grid grid-cols-4 gap-2">
              {(['D', 'F', 'J', 'K'] as const).map((label, idx) => {
                const colors = [
                  'bg-sky-500/20 border-sky-400/60 text-sky-200 active:bg-sky-400/50',
                  'bg-rose-500/20 border-rose-400/60 text-rose-200 active:bg-rose-400/50',
                  'bg-amber-500/20 border-amber-400/60 text-amber-200 active:bg-amber-400/50',
                  'bg-fuchsia-500/20 border-fuchsia-400/60 text-fuchsia-200 active:bg-fuchsia-400/50',
                ];
                const act = `lane${idx}` as MicrogameAction;
                const key = `lane${idx}` as keyof MicrogameInputState;
                return (
                  <button
                    key={label}
                    type="button"
                    {...holdKey(key, act)}
                    className={`h-12 rounded-lg border font-mono-num font-bold text-sm select-none touch-none ${colors[idx]}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          {scheme === 'paddle' && (
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                {...holdKey('left')}
                className="h-11 rounded-lg bg-slate-800 active:bg-slate-700 border border-white/10 text-sm font-semibold text-white touch-none whitespace-nowrap"
              >
                {minigameId === 'cyber_pong' ? 'Up' : 'Left'}
              </button>
              <button
                type="button"
                {...holdKey('action', 'fire')}
                className="h-11 rounded-lg bg-amber-500/25 active:bg-amber-500/50 border border-amber-400/50 text-sm font-semibold text-amber-200 touch-none whitespace-nowrap"
              >
                {minigameId === 'claw_crane_game'
                  ? 'Drop Claw'
                  : minigameId === 'bubble_pop'
                  ? 'Shoot'
                  : minigameId === 'neon_breaker'
                  ? 'Launch'
                  : 'Fire / Action'}
              </button>
              <button
                type="button"
                {...holdKey('right')}
                className="h-11 rounded-lg bg-slate-800 active:bg-slate-700 border border-white/10 text-sm font-semibold text-white touch-none whitespace-nowrap"
              >
                {minigameId === 'cyber_pong' ? 'Down' : 'Right'}
              </button>
            </div>
          )}

          {scheme === 'pinball' && (
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                {...holdKey('left', 'left')}
                className="h-12 rounded-lg bg-purple-500/25 active:bg-purple-500/50 border border-purple-400/50 text-sm font-semibold text-purple-200 touch-none whitespace-nowrap"
              >
                Left Flipper
              </button>
              <button
                type="button"
                {...holdKey('action', 'fire')}
                className="h-12 rounded-lg bg-amber-500/25 active:bg-amber-500/50 border border-amber-400/50 text-sm font-semibold text-amber-200 touch-none whitespace-nowrap"
              >
                Plunger
              </button>
              <button
                type="button"
                {...holdKey('right', 'right')}
                className="h-12 rounded-lg bg-purple-500/25 active:bg-purple-500/50 border border-purple-400/50 text-sm font-semibold text-purple-200 touch-none whitespace-nowrap"
              >
                Right Flipper
              </button>
            </div>
          )}

          {scheme === 'dpad' && (
            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                {...holdKey('left', 'left')}
                className="h-11 rounded-lg bg-slate-800 active:bg-amber-500/30 border border-white/10 text-sm font-semibold text-white touch-none"
              >
                Left
              </button>
              <button
                type="button"
                {...holdKey('up', 'up')}
                className="h-11 rounded-lg bg-slate-800 active:bg-amber-500/30 border border-white/10 text-sm font-semibold text-white touch-none"
              >
                Up
              </button>
              <button
                type="button"
                {...holdKey('down', 'down')}
                className="h-11 rounded-lg bg-slate-800 active:bg-amber-500/30 border border-white/10 text-sm font-semibold text-white touch-none"
              >
                Down
              </button>
              <button
                type="button"
                {...holdKey('right', 'right')}
                className="h-11 rounded-lg bg-slate-800 active:bg-amber-500/30 border border-white/10 text-sm font-semibold text-white touch-none"
              >
                Right
              </button>
            </div>
          )}

          {(scheme === 'arrows_fire' || scheme === 'platform') && (
            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                {...holdKey('left', 'left')}
                className="h-11 rounded-lg bg-slate-800 active:bg-slate-700 border border-white/10 text-xs font-semibold text-white touch-none"
              >
                Left
              </button>
              <button
                type="button"
                {...holdKey('up', 'up')}
                className="h-11 rounded-lg bg-slate-800 active:bg-slate-700 border border-white/10 text-xs font-semibold text-white touch-none"
              >
                Up
              </button>
              <button
                type="button"
                {...holdKey('down', 'down')}
                className="h-11 rounded-lg bg-slate-800 active:bg-slate-700 border border-white/10 text-xs font-semibold text-white touch-none"
              >
                Down
              </button>
              <button
                type="button"
                {...holdKey('right', 'right')}
                className="h-11 rounded-lg bg-slate-800 active:bg-slate-700 border border-white/10 text-xs font-semibold text-white touch-none"
              >
                Right
              </button>
              <button
                type="button"
                {...holdKey('action', 'fire')}
                className="h-11 rounded-lg bg-amber-500/25 active:bg-amber-500/50 border border-amber-400/50 text-xs font-semibold text-amber-200 touch-none whitespace-nowrap"
              >
                {minigameId === 'warehouse_wizard' ? 'Undo' : minigameId === 'garden_guardians' ? 'Plant' : minigameId === 'pocket_putt' ? 'Putt' : scheme === 'platform' ? 'Jump' : 'Fire'}
              </button>
            </div>
          )}

          {scheme === 'racer' && (
            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                {...holdKey('left')}
                className="h-11 rounded-lg bg-slate-800 active:bg-slate-700 border border-white/10 text-sm font-semibold text-white touch-none whitespace-nowrap"
              >
                {minigameId === 'meteor_salvage' ? 'Rotate Left' : minigameId === 'lunar_lander' ? 'Tilt Left' : 'Steer Left'}
              </button>
              <button
                type="button"
                {...holdKey('right')}
                className="h-11 rounded-lg bg-slate-800 active:bg-slate-700 border border-white/10 text-sm font-semibold text-white touch-none whitespace-nowrap"
              >
                {minigameId === 'meteor_salvage' ? 'Rotate Right' : minigameId === 'lunar_lander' ? 'Tilt Right' : 'Steer Right'}
              </button>
              <button
                type="button"
                {...holdKey('down')}
                className="h-11 rounded-lg bg-rose-950/70 active:bg-rose-800 border border-rose-500/40 text-sm font-semibold text-rose-200 touch-none whitespace-nowrap"
              >
                {minigameId === 'lunar_lander' ? 'Coast' : 'Brake'}
              </button>
              <button
                type="button"
                {...holdKey('up')}
                className="h-11 rounded-lg bg-amber-500/25 active:bg-amber-500/50 border border-amber-400/50 text-sm font-semibold text-amber-200 touch-none whitespace-nowrap"
              >
                {minigameId === 'meteor_salvage' ? 'Thrust' : minigameId === 'lunar_lander' ? 'Thruster' : 'Gas'}
              </button>
            </div>
          )}

          {scheme === 'puzzle_drop' && (
            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                {...holdKey('left', 'left')}
                className="h-11 rounded-lg bg-slate-800 active:bg-slate-700 border border-white/10 text-xs font-semibold text-white touch-none"
              >
                Left
              </button>
              <button
                type="button"
                {...holdKey('right', 'right')}
                className="h-11 rounded-lg bg-slate-800 active:bg-slate-700 border border-white/10 text-xs font-semibold text-white touch-none"
              >
                Right
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  gameRef.current?.onAction('rotate');
                }}
                className="h-11 rounded-lg bg-sky-500/20 active:bg-sky-500/45 border border-sky-400/50 text-xs font-semibold text-sky-200 touch-none"
              >
                Rotate
              </button>
              <button
                type="button"
                {...holdKey('down', 'down')}
                className="h-11 rounded-lg bg-slate-800 active:bg-slate-700 border border-white/10 text-xs font-semibold text-white touch-none"
              >
                Soft
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  gameRef.current?.onAction('hardDrop');
                }}
                className="h-11 rounded-lg bg-emerald-500/25 active:bg-emerald-500/50 border border-emerald-400/50 text-xs font-semibold text-emerald-200 touch-none"
              >
                Drop
              </button>
            </div>
          )}

          {scheme === 'one_tap' && (
            <button
              type="button"
              {...holdKey('action', 'fire')}
              className="w-full h-12 rounded-lg bg-amber-500/25 active:bg-amber-500/50 border border-amber-400/60 text-sm font-bold text-amber-200 touch-none"
            >
              {minigameId === 'skyline_stacker' ? 'Drop Floor' : minigameId === 'sunset_fishing' ? 'Cast / Catch' : minigameId === 'jetpack_dash'
                ? 'Hold to Ignite Jetpack'
                : minigameId === 'flappy_drone'
                ? 'Tap to Boost Altitude'
                : minigameId === 'fishing_reel'
                ? 'Hold / Release to Cast & Reel'
                : minigameId === 'neon_bowling'
                ? 'Tap to Lock Aim / Power'
                : minigameId === 'hoop_fever'
                ? 'Tap to Shoot in Sweet Spot'
                : 'Tap to Swing!'}
            </button>
          )}

          {scheme === 'pointer' && (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-slate-300">{meta.controlsTouch}</p>
              {minigameId === 'mine_sweep' && (
                <button
                  type="button"
                  onClick={() => gameRef.current?.onAction('flagToggle')}
                  className="shrink-0 px-3.5 h-10 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 text-xs font-semibold text-amber-200 whitespace-nowrap"
                >
                  Toggle Flag Mode
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
