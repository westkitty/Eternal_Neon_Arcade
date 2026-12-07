import React from 'react';
import { COMBO_MAP, FACILITY_MAP } from '../game/catalog';
import { ArcadeSimulationEngine } from '../game/engine';
import { MinigameId, PlacedFacility } from '../game/types';
import { FacilityThumb } from './FacilityThumb';
import {
  ArrowUpCircle,
  Gamepad2,
  Move,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';

interface InspectorPanelProps {
  facility: PlacedFacility;
  engine: ArcadeSimulationEngine;
  onClose: () => void;
  onStartRelocate: (uid: string) => void;
  onPlayMinigame: (minigameId: MinigameId, facilityUid: string) => void;
  onActionFeedback: (msg: string) => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  facility,
  engine,
  onClose,
  onStartRelocate,
  onPlayMinigame,
  onActionFeedback,
}) => {
  const def = FACILITY_MAP[facility.defId];
  if (!def) return null;

  const stats = engine.getEffectiveFacilityStats(facility);
  const upgradeCost = Math.round((def.cost * 0.45 + 50) * facility.level);
  const repairCost = Math.max(15, Math.round((100 - facility.condition) * 0.6));
  const refund = Math.round(def.cost * 0.6 + (facility.level - 1) * 40);

  return (
    <aside className="arcade-inspector pointer-events-auto fixed right-3 top-16 z-20 w-[calc(100vw-24px)] sm:w-[330px] max-h-[calc(100vh-136px)] rounded-xl bg-[#111828]/96 border border-white/15 shadow-2xl flex flex-col overflow-hidden backdrop-blur-md">
      <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <FacilityThumb def={def} golden={facility.goldenSkin} size={48} />
          <div className="min-w-0">
            <h3 className="font-display font-bold text-sm text-white truncate">
              {def.name}
            </h3>
            <div className="text-[11px] text-slate-400 font-mono-num">
              Lv.{facility.level} · {facility.broken ? 'Broken' : `${Math.round(facility.condition)}% Cond`}
              {facility.goldenSkin ? ' · Golden' : ''}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-300 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
        {/* Primary CTA: Play Cabinet! */}
        {def.minigameId && (
          <button
            type="button"
            disabled={facility.broken}
            onClick={() => onPlayMinigame(def.minigameId!, facility.uid)}
            className="w-full h-11 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-md shadow-amber-500/20"
          >
            <Gamepad2 className="w-4 h-4" />
            <span>{facility.broken ? 'Repair Cabinet to Play' : 'Play This Machine'}</span>
          </button>
        )}

        {/* Live Telemetry Grid */}
        <div className="grid grid-cols-2 gap-2 font-mono-num">
          <div className="p-2.5 rounded-lg bg-[#172033] border border-white/5">
            <div className="text-[10px] text-slate-400">Active / Queue</div>
            <div className="text-sm font-bold text-white mt-0.5">
              {facility.activeUsers.length}/{def.capacity} · Q:{facility.queue.length}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-[#172033] border border-white/5">
            <div className="text-[10px] text-slate-400">Effective Appeal</div>
            <div className="text-sm font-bold text-sky-300 mt-0.5">
              {stats.popularity} pts
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-[#172033] border border-white/5">
            <div className="text-[10px] text-slate-400">Total Revenue</div>
            <div className="text-sm font-bold text-emerald-300 mt-0.5">
              ${facility.totalRevenue.toLocaleString()}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-[#172033] border border-white/5">
            <div className="text-[10px] text-slate-400">Total Plays</div>
            <div className="text-sm font-bold text-white mt-0.5">
              {facility.totalPlays.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Condition Gauge & Repair */}
        {def.wearPerUse > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Machine Condition</span>
              <span
                className={`font-mono-num font-semibold ${
                  facility.broken
                    ? 'text-rose-400'
                    : facility.condition < 45
                    ? 'text-amber-300'
                    : 'text-emerald-300'
                }`}
              >
                {facility.broken ? 'BROKEN' : `${Math.round(facility.condition)}%`}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all ${
                  facility.broken
                    ? 'bg-rose-500'
                    : facility.condition < 45
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.round(facility.condition)}%` }}
              />
            </div>
            {(facility.broken || facility.condition < 90) && (
              <button
                type="button"
                onClick={() => {
                  const res = engine.repairFacilityManual(facility.uid);
                  if (!res.ok && res.error) onActionFeedback(res.error);
                }}
                className="w-full h-9 mt-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Repair Now (${repairCost})</span>
              </button>
            )}
          </div>
        )}

        {/* Pricing Control */}
        {def.capacity > 0 && (
          <div className="space-y-1.5 pt-1 border-t border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-medium">Play / Service Fee</span>
              <span className="font-mono-num font-bold text-amber-300">
                ${facility.price} / play
              </span>
            </div>
            <input
              type="range"
              min={def.minPrice}
              max={def.maxPrice}
              value={facility.price}
              onChange={(e) => engine.setFacilityPrice(facility.uid, Number(e.target.value))}
              className="w-full accent-amber-400"
            />
            <div className="flex justify-between text-[10px] text-slate-400 font-mono-num">
              <span>${def.minPrice}</span>
              <span>Rec ${def.defaultPrice} · Upkeep ${def.dailyUpkeep}/day</span>
              <span>${def.maxPrice}</span>
            </div>
          </div>
        )}

        {/* Active Floor Combos */}
        {facility.activeComboIds.length > 0 && (
          <div className="pt-2 border-t border-white/10 space-y-1.5">
            <div className="text-[11px] font-semibold text-amber-300">
              Active Floor Combos
            </div>
            {facility.activeComboIds.map((cid) => {
              const c = COMBO_MAP[cid];
              if (!c) return null;
              return (
                <div
                  key={cid}
                  className="p-2 rounded-lg bg-amber-500/10 border border-amber-400/25"
                >
                  <div className="font-semibold text-amber-200">{c.name}</div>
                  <div className="text-[11px] text-slate-300 font-mono-num">
                    +{c.popularityBonus}% Appeal · +{c.revenueBonus}% Revenue
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {facility.reputationBonus > 0 && (
          <div className="text-[11px] text-sky-300 font-mono-num">
            Owner Play Bonus: +{facility.reputationBonus}% Popularity (max +30%)
          </div>
        )}

        {/* Management Actions */}
        <div className="pt-2 border-t border-white/10 grid grid-cols-2 gap-2">
          {facility.level < 5 ? (
            <button
              type="button"
              onClick={() => {
                const res = engine.upgradeFacility(facility.uid);
                if (!res.ok && res.error) onActionFeedback(res.error);
              }}
              className="col-span-2 h-9 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowUpCircle className="w-3.5 h-3.5" />
              <span>Upgrade to Lv.{facility.level + 1} (${upgradeCost})</span>
            </button>
          ) : (
            <div className="col-span-2 text-center py-1.5 text-[11px] font-semibold text-amber-300">
              Maximum Upgrade Level Reached
            </div>
          )}

          <button
            type="button"
            onClick={() => onStartRelocate(facility.uid)}
            className="h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <Move className="w-3.5 h-3.5" />
            <span>Move</span>
          </button>
          <button
            type="button"
            onClick={() => {
              engine.sellFacility(facility.uid);
              onClose();
            }}
            className="h-9 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-200 font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Sell (+${refund})</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
