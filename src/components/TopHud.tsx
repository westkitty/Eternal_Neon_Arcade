import React from 'react';
import { REPUTATION_TIERS, MINIGAME_LIST } from '../game/catalog';
import { SecretSparkle } from './SecretSparkle';
import { formatTimeOfDay } from '../game/engine';
import { getDayNightLighting } from '../game/renderer';
import { GameState } from '../game/types';
import {
  Award,
  Bell,
  BookOpen,
  DollarSign,
  Gamepad2,
  Hammer,
  Pause,
  Play,
  FastForward,
  Settings,
  Trophy,
  Users,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';

export type ActivePanel =
  | null
  | 'build'
  | 'staff'
  | 'customers'
  | 'finances'
  | 'tournaments'
  | 'collection'
  | 'highscores'
  | 'achievements'
  | 'notifications'
  | 'settings';

interface TopHudProps {
  state: GameState;
  activePanel: ActivePanel;
  onSelectPanel: (p: ActivePanel) => void;
  onSetSpeed: (s: 0 | 1 | 2 | 3) => void;
  muted: boolean;
  onToggleMute: () => void;
  claimableObjectives: number;
  onOpenDev: () => void;
}

export const TopHud: React.FC<TopHudProps> = ({
  state,
  activePanel,
  onSelectPanel,
  onSetSpeed,
  muted,
  onToggleMute,
  claimableObjectives,
  onOpenDev,
}) => {
  const tierDef = REPUTATION_TIERS[Math.min(state.tier, REPUTATION_TIERS.length - 1)];
  const nextTier = REPUTATION_TIERS[state.tier + 1];
  const lighting = getDayNightLighting(state.timeOfDay);
  const brokenCount = state.facilities.filter((f) => f.broken).length;

  const dockItems: Array<{
    id: Exclude<ActivePanel, null>;
    label: string;
    icon: React.ReactNode;
    alert?: number;
  }> = [
    { id: 'build', label: 'Build', icon: <Hammer className="w-4 h-4" /> },
    { id: 'staff', label: 'Staff', icon: <UserCheck className="w-4 h-4" /> },
    { id: 'customers', label: 'Guests', icon: <Users className="w-4 h-4" /> },
    { id: 'tournaments', label: 'Events', icon: <Trophy className="w-4 h-4" /> },
    { id: 'finances', label: 'Finances', icon: <DollarSign className="w-4 h-4" /> },
    { id: 'collection', label: 'Combos', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'highscores', label: MINIGAME_LIST.length + ' Games', icon: <Gamepad2 className="w-4 h-4" /> },
    {
      id: 'achievements',
      label: 'Goals',
      icon: <Award className="w-4 h-4" />,
      alert: claimableObjectives,
    },
    { id: 'notifications', label: 'Log', icon: <Bell className="w-4 h-4" /> },
    { id: 'settings', label: 'System', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <>
      {/* Top Single-Row Status Bar */}
      <header className="arcade-hud pointer-events-auto fixed top-0 left-0 right-0 z-30 h-13 px-3 sm:px-4 bg-[#0d1322]/92 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-3">
        {/* Left: Cash, Reputation & Tier */}
        <div className="arcade-hud-left flex items-center gap-3 sm:gap-5 min-w-0">
          <div className="flex items-baseline gap-1.5 shrink-0">
            <span className="text-[11px] text-slate-400">Cash</span>
            <span
              className={`font-mono-num font-bold text-sm sm:text-base ${
                state.cash < 50 ? 'text-rose-400' : 'text-amber-300'
              }`}
            >
              ${Math.round(state.cash).toLocaleString()}
            </span>
          </div>

          <div className="arcade-hud-compact text-[11px] text-slate-300">
            <span>Rep {state.reputation}{nextTier ? '/' + nextTier.repRequired : ''}</span>
            <span>Guests {state.customers.length} · Mood {state.satisfaction}%</span>
            {brokenCount > 0 && <span className="text-rose-400">{brokenCount} broken</span>}
          </div>
          <div className="arcade-hud-tier hidden md:flex items-baseline gap-1.5 min-w-0">
            <span className="text-xs font-semibold text-white truncate">{tierDef.name}</span>
            <span className="text-[11px] text-slate-400 font-mono-num shrink-0">
              · {state.reputation}
              {nextTier ? `/${nextTier.repRequired}` : ''} Rep
            </span>
          </div>

          <div className="arcade-hud-detail hidden lg:flex items-center gap-3 text-xs text-slate-300 font-mono-num shrink-0">
            <span>
              Guests {state.customers.length}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              Mood {state.satisfaction}%
            </span>
            {brokenCount > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-rose-400 font-semibold">
                  {brokenCount} Broken
                </span>
              </>
            )}
          </div>
        </div>

        {/* Center/Right: Day, Time, Speed & Audio Mute */}
        <div className="arcade-hud-right flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="arcade-day text-right font-mono-num leading-tight">
            <div className="text-xs font-semibold text-white">
              Day {state.day} · {formatTimeOfDay(state.timeOfDay)}
            </div>
            <div className="text-[10px] text-slate-400 hidden sm:block">
              {lighting.phaseLabel}
              {state.specialEvent ? ` · ${state.specialEvent.name}` : ''}
            </div>
          </div>

          {/* Speed Segmented Control */}
          <div className="arcade-speed flex items-center bg-[#182236] rounded-lg p-0.5 border border-white/10">
            {([0, 1, 2, 3] as const).map((spd) => {
              const active = state.speed === spd;
              return (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onSetSpeed(spd)}
                  aria-pressed={active} aria-label={spd === 0 ? 'Pause simulation' : `Speed ${spd}x`}
                  className={`h-8 px-2 rounded-md text-xs font-mono-num font-semibold flex items-center justify-center transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {spd === 0 ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : spd === 1 ? (
                    <Play className="w-3.5 h-3.5" />
                  ) : spd === 2 ? (
                    '2x'
                  ) : (
                    <span className="flex items-center gap-0.5">
                      <FastForward className="w-3 h-3" />3x
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="w-9 h-9 rounded-lg bg-[#182236] hover:bg-slate-700 border border-white/10 flex items-center justify-center text-slate-200 transition-colors"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Bottom Action Dock */}
      <nav
        aria-label="Arcade management menu"
        className="arcade-dock pointer-events-auto fixed bottom-0 left-0 right-0 z-30 bg-[#0d1322]/94 backdrop-blur-md border-t border-white/10 px-2 py-1.5"
      >
        <div className="arcade-dock-items max-w-5xl mx-auto flex items-center justify-start sm:justify-center gap-1 overflow-x-auto">
          {dockItems.map((item) => {
            const isOpen = activePanel === item.id;
            const control = (
              <button
                key={item.id}
                type="button"
                aria-pressed={isOpen} onClick={() => onSelectPanel(isOpen ? null : item.id)}
                className={`relative shrink-0 h-11 px-3 rounded-lg flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  isOpen
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.alert && item.alert > 0 ? (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded bg-rose-500 text-white text-[10px] font-mono-num font-bold">
                    {item.alert}
                  </span>
                ) : null}
              </button>
            );
            return item.id === 'highscores' ? (
              <div key={item.id} className="arcade-library-slot">{control}<SecretSparkle onUnlock={onOpenDev} /></div>
            ) : control;
          })}
        </div>
      </nav>
    </>
  );
};
