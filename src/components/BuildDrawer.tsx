import React, { useState } from 'react';
import { CATEGORY_LABELS, FACILITIES, REPUTATION_TIERS } from '../game/catalog';
import { FacilityCategory, GameState } from '../game/types';
import { FacilityThumb } from './FacilityThumb';
import { Gamepad2, Lock, X } from 'lucide-react';

interface BuildDrawerProps {
  state: GameState;
  selectedBuildId: string | null;
  onSelectBuild: (defId: string) => void;
  onClose: () => void;
}

const CATEGORIES: Array<{ id: 'all' | FacilityCategory; label: string }> = [
  { id: 'all', label: `All (${FACILITIES.length})` },
  { id: 'classic', label: 'Classic' },
  { id: 'sim_rhythm', label: 'Sim & Rhythm' },
  { id: 'pinball_prize', label: 'Pinball & Prizes' },
  { id: 'food_lounge', label: 'Food & Lounge' },
  { id: 'venues', label: 'Major Venues' },
  { id: 'ops_decor', label: 'Staff & Decor' },
];

export const BuildDrawer: React.FC<BuildDrawerProps> = ({
  state,
  selectedBuildId,
  onSelectBuild,
  onClose,
}) => {
  const [category, setCategory] = useState<'all' | FacilityCategory>('all');

  const items = FACILITIES.filter(
    (f) => category === 'all' || f.category === category
  );

  return (
    <aside data-testid="build-drawer" className="arcade-build-drawer pointer-events-auto fixed left-3 top-16 bottom-16 z-20 w-[calc(100vw-24px)] sm:w-[370px] rounded-xl bg-[#111828]/96 border border-white/15 shadow-2xl flex flex-col overflow-hidden backdrop-blur-md">
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div>
          <h2 className="font-display font-bold text-sm text-white">Construction Catalog</h2>
          <p className="text-[11px] text-slate-400">
            Select a facility, then tap the arcade floor to place
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close construction menu"
          className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-300"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div className="px-3 py-2 border-b border-white/10 flex gap-1 overflow-x-auto shrink-0">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={`shrink-0 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              category === cat.id
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Facility List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {items.map((def) => {
          const locked = def.unlockTier > state.tier;
          const canAfford = state.cash >= def.cost;
          const isSelected = selectedBuildId === def.id;
          const isGolden = state.goldenCabinetIds.includes(def.id);

          return (
            <button
              key={def.id}
              type="button"
              disabled={locked}
              onClick={() => onSelectBuild(def.id)}
              className={`w-full text-left p-2.5 rounded-lg border transition-colors flex gap-3 items-start ${
                locked
                  ? 'bg-[#0b101d]/60 border-white/5 opacity-60'
                  : isSelected
                  ? 'bg-amber-500/15 border-amber-400'
                  : 'bg-[#172033]/85 border-white/10 hover:border-amber-400/50 hover:bg-[#1c2840]'
              }`}
            >
              <FacilityThumb def={def} golden={isGolden} size={54} />

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-xs text-white truncate">
                    {def.name}
                  </span>
                  <span
                    className={`font-mono-num text-xs font-bold shrink-0 ${
                      locked
                        ? 'text-slate-500'
                        : canAfford
                        ? 'text-amber-300'
                        : 'text-rose-400'
                    }`}
                  >
                    ${def.cost}
                  </span>
                </div>

                <div className="mt-0.5 text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                  <span>{CATEGORY_LABELS[def.category]}</span>
                  <span>·</span>
                  <span className="font-mono-num">
                    {def.width}×{def.height}
                  </span>
                  {def.capacity > 0 && (
                    <>
                      <span>·</span>
                      <span className="font-mono-num">Cap {def.capacity}</span>
                    </>
                  )}
                  {def.minigameId && (
                    <>
                      <span>·</span>
                      <span className="text-sky-300 inline-flex items-center gap-0.5 font-medium">
                        <Gamepad2 className="w-3 h-3" /> Playable
                      </span>
                    </>
                  )}
                </div>

                <p className="mt-1 text-[11px] text-slate-300 leading-snug line-clamp-2">
                  {def.description}
                </p>

                {locked && (
                  <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-rose-300 font-medium">
                    <Lock className="w-3 h-3" />
                    <span>Unlocks at {REPUTATION_TIERS[def.unlockTier].name}</span>
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
};
