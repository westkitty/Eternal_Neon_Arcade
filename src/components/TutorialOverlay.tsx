import React from 'react';
import { GameState } from '../game/types';
import { X, Compass } from 'lucide-react';

interface TutorialOverlayProps {
  state: GameState;
  onOpenBuild: () => void;
  onOpenStaff: () => void;
  onDismiss: () => void;
}

const STEPS = [
  {
    title: '1. Expand Your Floor',
    body: 'Open Build and place a new cabinet—like Pixel Chomp or Soda Vending—next to your starter machines.',
    cta: 'Open Build Menu',
  },
  {
    title: '2. Discover a Floor Combo',
    body: 'Place Star Vanguard next to Neon Breaker (or Cosmic Pinball beside Neon Palm) to trigger a glowing Synergy Combo bonus!',
    cta: 'Open Build Menu',
  },
  {
    title: '3. Hire Your First Staff',
    body: 'Open Staff and hire a Technician or Attendant so machines stay repaired and queues stay happy.',
    cta: 'Open Staff Menu',
  },
  {
    title: '4. Step Up & Play a Machine',
    body: 'Click any glowing PLAY cabinet on your floor (like Star Vanguard or Neon Breaker) and press "Play This Machine"—or skip ahead as a pure manager.',
    cta: null,
  },
  {
    title: '5. Reach Neighborhood Favorite',
    body: 'Hit 110 Reputation to unlock Beat Pulse DX, Turbo Apex, Snack Bars, and new tournaments!',
    cta: null,
  },
];

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  state,
  onOpenBuild,
  onOpenStaff,
  onDismiss,
}) => {
  if (state.tutorialDismissed || state.tutorialStep >= STEPS.length) return null;
  const step = STEPS[state.tutorialStep];

  return (
    <div className="arcade-tutorial pointer-events-auto fixed left-3 bottom-16 z-10 w-[calc(100vw-24px)] max-w-xs rounded-xl bg-[#111828]/94 border border-amber-400/35 p-3.5 shadow-xl backdrop-blur-md">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 text-amber-300 font-semibold text-xs">
          <Compass className="w-3.5 h-3.5 shrink-0" />
          <span>{step.title}</span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss guide"
          className="text-slate-400 hover:text-white p-0.5"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <p className="mt-1.5 text-[11px] text-slate-300 leading-relaxed">{step.body}</p>
      <div className="mt-2.5 flex items-center justify-between gap-2">
        {step.cta ? (
          <button
            type="button"
            onClick={state.tutorialStep === 2 ? onOpenStaff : onOpenBuild}
            className="px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-[11px] transition-colors"
          >
            {step.cta}
          </button>
        ) : (
          <span className="text-[10px] text-slate-400 font-mono-num">
            Guide {state.tutorialStep + 1}/{STEPS.length}
          </span>
        )}
        <button
          type="button"
          onClick={onDismiss}
          className="text-[11px] text-slate-400 hover:text-slate-200"
        >
          Skip Guide
        </button>
      </div>
    </div>
  );
};
