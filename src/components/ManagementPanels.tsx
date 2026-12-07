import React, { useState } from 'react';
import { audioEngine } from '../game/audio';
import {
  ACHIEVEMENTS,
  CATEGORY_LABELS,
  COMBOS,
  FACILITIES,
  FACILITY_MAP,
  MINIGAME_LIST,
  MINIGAME_META,
  REPUTATION_TIERS,
  TOURNAMENTS,
} from '../game/catalog';
import { ArcadeSimulationEngine } from '../game/engine';
import {
  clearAllSaves,
  exportStateJson,
  getSaveSlotMetas,
  loadFromSlot,
  parseImportedState,
  SAVE_SLOTS,
  saveAutosave,
  saveToSlot,
} from '../game/storage';
import { AudioSettings, MinigameId } from '../game/types';
import { FacilityThumb } from './FacilityThumb';
import { ActivePanel } from './TopHud';
import {
  Award,
  Check,
  Copy,
  Download,
  Gamepad2,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trophy,
  Upload,
  X,
} from 'lucide-react';

interface ManagementPanelsProps {
  panel: Exclude<ActivePanel, null | 'build'>;
  engine: ArcadeSimulationEngine;
  audioSettings: AudioSettings;
  onUpdateAudio: (partial: Partial<AudioSettings>) => void;
  onClose: () => void;
  onPlayMinigame: (
    minigameId: MinigameId,
    facilityUid?: string,
    tournamentId?: string,
    tournamentName?: string
  ) => void;
  onToast: (msg: string) => void;
  onReturnTitle: () => void;
}

export const ManagementPanels: React.FC<ManagementPanelsProps> = ({
  panel,
  engine,
  audioSettings,
  onUpdateAudio,
  onClose,
  onPlayMinigame,
  onToast,
  onReturnTitle,
}) => {
  const { state } = engine;
  const [collectionTab, setCollectionTab] = useState<'combos' | 'cabinets'>('combos');
  const [goalsTab, setGoalsTab] = useState<'objectives' | 'achievements' | 'tiers'>('objectives');
  const [customerTab, setCustomerTab] = useState<'inside' | 'directory'>('inside');
  const [activeScoreGame, setActiveScoreGame] = useState<MinigameId>('star_vanguard');
  const [scoreGroup, setScoreGroup] = useState<
    'All' | 'Action & Shooters' | 'Sports & Fighting' | 'Reflex & Platform' | 'Puzzles & Brain' | 'Sims & Retro'
  >('All');
  const [scoreSearch, setScoreSearch] = useState('');
  const [slotRefreshKey, setSlotRefreshKey] = useState(0);
  const [importJson, setImportJson] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const panelTitles: Record<Exclude<ActivePanel, null | 'build'>, string> = {
    staff: 'Staff & Operations',
    customers: 'Customers & Regulars',
    finances: 'Finances & Admission',
    tournaments: 'Tournament Calendar',
    collection: 'Combos & Cabinet Collection',
    highscores: MINIGAME_LIST.length + '-Game Library & High Scores',
    achievements: 'Objectives, Achievements & Tiers',
    notifications: 'Arcade Activity Log',
    settings: 'Saves, Audio & Settings',
  };

  const slots = React.useMemo(() => getSaveSlotMetas(), [slotRefreshKey]);
  const objectives = engine.getObjectives();

  const handleCopyExport = async () => {
    const json = exportStateJson(state);
    try {
      await navigator.clipboard.writeText(json);
      onToast('Save JSON copied to clipboard.');
    } catch {
      setImportJson(json);
      onToast('Save JSON placed in box below for manual copy.');
    }
  };

  const handleDownloadExport = () => {
    const json = exportStateJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eternal-arcade-day-${state.day}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Downloaded save JSON file.');
  };

  const handleImportNow = () => {
    const res = parseImportedState(importJson);
    if (!res.state) {
      onToast(res.error || 'Invalid save JSON.');
      return;
    }
    engine.loadState(res.state);
    saveAutosave(engine.state);
    setImportJson('');
    onToast(`Loaded ${res.state.arcadeName} (Day ${res.state.day}).`);
    onClose();
  };

  return (
    <div className="arcade-management-overlay pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-6">
      <div data-testid="management-panel" className="arcade-management w-full max-w-3xl max-h-[84vh] rounded-xl bg-[#111828] border border-white/15 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#161f33] border-b border-white/10 shrink-0">
          <h2 className="font-display font-bold text-base text-white">
            {panelTitles[panel]}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="arcade-management-body flex-1 overflow-y-auto p-5 text-xs space-y-5">
          {/* --- STAFF --- */}
          {panel === 'staff' && (
            <>
              <div className="flex items-center justify-between">
                <div className="text-slate-300">
                  Team Size:{' '}
                  <span className="font-mono-num font-bold text-white">
                    {state.staff.length} / {REPUTATION_TIERS[state.tier].maxStaff}
                  </span>{' '}
                  · Daily Payroll:{' '}
                  <span className="font-mono-num font-bold text-amber-300">
                    ${state.staff.reduce((a, s) => a + s.dailySalary, 0)}/day
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => engine.refreshStaffCandidates()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Scout New ($35)</span>
                </button>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-300 mb-2">Active Team</h3>
                {state.staff.length === 0 ? (
                  <p className="text-slate-400 p-4 rounded-lg bg-[#0c1220] border border-white/5">
                    No employees hired yet. Hire a Technician to automatically repair worn cabinets, or an Attendant to soothe queues.
                  </p>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {state.staff.map((m) => (
                      <div
                        key={m.uid}
                        className="p-3 rounded-lg bg-[#172033] border border-white/10 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-semibold text-white">{m.name}</div>
                            <div className="text-[11px] text-slate-400 capitalize">
                              {m.role} · Lv.{m.level} · ${m.dailySalary}/day
                            </div>
                          </div>
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: m.color }}
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-1 font-mono-num text-[11px] text-slate-300">
                          <span>SPD {m.speed}</span>
                          <span>SKL {m.skill}</span>
                          <span>CHM {m.charm}</span>
                        </div>
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            disabled={m.level >= 5}
                            onClick={() => {
                              const r = engine.trainStaff(m.uid);
                              if (!r.ok && r.error) onToast(r.error);
                            }}
                            className="flex-1 h-8 rounded bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-40 border border-sky-400/30 text-sky-200 font-medium"
                          >
                            {m.level >= 5 ? 'Max Level' : `Train ($${90 * m.level})`}
                          </button>
                          <button
                            type="button"
                            onClick={() => engine.fireStaff(m.uid)}
                            className="px-3 h-8 rounded bg-rose-950/70 hover:bg-rose-900 text-rose-200 font-medium"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-300 mb-2">Available Applicants</h3>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {state.staffCandidates.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-lg bg-[#0d1424] border border-white/10 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-white">{c.name}</div>
                          <div className="text-[11px] text-amber-300 capitalize">
                            {c.role} · Salary ${c.dailySalary}/day
                          </div>
                        </div>
                        <span className="font-mono-num text-xs font-bold text-slate-200">
                          ${c.hireCost}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400">{c.bio}</p>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-mono-num text-[11px] text-slate-300">
                          SPD {c.speed} · SKL {c.skill} · CHM {c.charm}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const r = engine.hireStaff(c.id);
                            if (!r.ok && r.error) onToast(r.error);
                          }}
                          className="px-3.5 h-8 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors"
                        >
                          Hire
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* --- CUSTOMERS --- */}
          {panel === 'customers' && (
            <>
              <div className="flex items-center gap-1 p-1 bg-[#0b101d] rounded-lg w-fit border border-white/10">
                <button
                  type="button"
                  onClick={() => setCustomerTab('inside')}
                  className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                    customerTab === 'inside'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  On Floor Now ({state.customers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCustomerTab('directory')}
                  className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                    customerTab === 'directory'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Recurring Profiles ({Object.values(state.customerProfiles).filter((p) => p.unlockTier <= state.tier).length})
                </button>
              </div>

              {customerTab === 'inside' ? (
                state.customers.length === 0 ? (
                  <p className="text-slate-400">Waiting for visitors to enter from the street...</p>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {state.customers.map((c) => {
                      const prof = state.customerProfiles[c.profileId];
                      const fac = state.facilities.find((f) => f.uid === c.targetFacilityUid);
                      const facName = fac ? FACILITY_MAP[fac.defId]?.shortName : null;
                      return (
                        <div
                          key={c.uid}
                          className="p-3 rounded-lg bg-[#172033] border border-white/10 space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-white">{c.name}</span>
                            <span className="text-[11px] text-amber-300 capitalize">
                              {c.state}
                              {facName ? ` · ${facName}` : ''}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {prof?.archetype} · Skill {prof?.skill} · Cash ${Math.round(c.cash)}
                          </div>
                          <div className="grid grid-cols-3 gap-2 pt-1 font-mono-num text-[11px]">
                            <span className="text-emerald-300">Mood {Math.round(c.mood)}%</span>
                            <span className="text-sky-300">Energy {Math.round(c.energy)}%</span>
                            <span className="text-amber-200">Hunger {Math.round(c.hunger)}%</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : (
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {Object.values(state.customerProfiles)
                    .filter((p) => p.unlockTier <= state.tier)
                    .sort((a, b) => b.visits - a.visits)
                    .map((p) => (
                      <div
                        key={p.id}
                        className="p-3 rounded-lg bg-[#172033] border border-white/10 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-white">{p.name}</span>
                          <span className="text-[11px] text-sky-300">{p.archetype}</span>
                        </div>
                        <p className="text-[11px] text-slate-400">{p.bio}</p>
                        <div className="text-[11px] text-slate-300 font-mono-num">
                          Visits {p.visits} · Spent ${p.lifetimeSpent} · Skill {p.skill} · Loyalty {p.loyalty}%
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Likes: {p.favoriteCategories.map((c) => CATEGORY_LABELS[c]).join(', ')}
                        </div>
                        {p.favoriteMinigame && p.personalBest[p.favoriteMinigame] && (
                          <div className="text-[11px] text-amber-300 font-mono-num">
                            PB ({MINIGAME_META[p.favoriteMinigame].title}):{' '}
                            {p.personalBest[p.favoriteMinigame]?.toLocaleString()} pts
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </>
          )}

          {/* --- FINANCES --- */}
          {panel === 'finances' && (
            <>
              <div className="p-4 rounded-lg bg-[#172033] border border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-white">Arcade Admission Fee</div>
                    <div className="text-[11px] text-slate-400">
                      Charged once at the entrance. Fair price for your tier: $
                      {REPUTATION_TIERS[state.tier].baseAdmission +
                        Math.floor(state.facilities.length * 0.6)}
                    </div>
                  </div>
                  <span className="font-mono-num text-base font-bold text-amber-300">
                    ${state.admissionFee}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={35}
                  value={state.admissionFee}
                  onChange={(e) => engine.setAdmissionFee(Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono-num">
                <div className="p-3 rounded-lg bg-[#0d1424] border border-white/10">
                  <div className="text-[10px] text-slate-400">Today Machines</div>
                  <div className="text-base font-bold text-emerald-300 mt-0.5">
                    +${state.todayFinance.machineIncome}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#0d1424] border border-white/10">
                  <div className="text-[10px] text-slate-400">Today Food & Door</div>
                  <div className="text-base font-bold text-emerald-300 mt-0.5">
                    +${state.todayFinance.foodIncome + state.todayFinance.admissionIncome}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#0d1424] border border-white/10">
                  <div className="text-[10px] text-slate-400">Est. Daily Upkeep</div>
                  <div className="text-base font-bold text-rose-400 mt-0.5">
                    -$
                    {state.facilities.reduce(
                      (acc, f) => acc + (FACILITY_MAP[f.defId]?.dailyUpkeep || 0),
                      0
                    ) + state.staff.reduce((acc, s) => acc + s.dailySalary, 0)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#0d1424] border border-white/10">
                  <div className="text-[10px] text-slate-400">Today Visitors</div>
                  <div className="text-base font-bold text-white mt-0.5">
                    {state.todayFinance.visitors}
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-300 mb-2">Daily Ledger History</h3>
                {state.finances.length === 0 ? (
                  <p className="text-slate-400">Complete Day 1 to see closed daily statements.</p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-white/10">
                    <table className="w-full text-left font-mono-num text-[11px]">
                      <thead className="bg-[#172033] text-slate-400">
                        <tr>
                          <th className="px-3 py-2">Day</th>
                          <th className="px-3 py-2">Guests</th>
                          <th className="px-3 py-2">Revenue</th>
                          <th className="px-3 py-2">Upkeep/Pay</th>
                          <th className="px-3 py-2">Build</th>
                          <th className="px-3 py-2 text-right">Net</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {state.finances.map((r) => {
                          const rev =
                            r.admissionIncome + r.machineIncome + r.foodIncome + r.tournamentIncome;
                          return (
                            <tr key={r.day} className="bg-[#0d1424]">
                              <td className="px-3 py-2 text-white">Day {r.day}</td>
                              <td className="px-3 py-2 text-slate-300">{r.visitors}</td>
                              <td className="px-3 py-2 text-emerald-300">+${rev}</td>
                              <td className="px-3 py-2 text-rose-300">
                                -${r.upkeepExpense + r.salaryExpense}
                              </td>
                              <td className="px-3 py-2 text-amber-300">-${r.buildExpense}</td>
                              <td
                                className={`px-3 py-2 text-right font-bold ${
                                  r.net >= 0 ? 'text-emerald-300' : 'text-rose-400'
                                }`}
                              >
                                {r.net >= 0 ? '+' : '-'}${Math.abs(Math.round(r.net))}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {/* --- TOURNAMENTS --- */}
          {panel === 'tournaments' && (
            <>
              <p className="text-slate-300">
                Host competitions for your regulars—or enter directly by playing the cabinet minigame. Winning 1st place unlocks a permanent{' '}
                <span className="text-amber-300 font-semibold">Golden Collector Cabinet</span> (+25% revenue)!
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                {TOURNAMENTS.map((t) => {
                  const check = engine.canStartTournament(t.id);
                  const hasGolden = state.goldenCabinetIds.includes(t.rewardFacilityId);
                  return (
                    <div
                      key={t.id}
                      className="p-3.5 rounded-lg bg-[#172033] border border-white/10 space-y-2 flex flex-col justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">{t.name}</span>
                          <span className="text-[11px] font-mono-num text-amber-300">
                            Prize ${t.prizeCash} · +{t.prizeRep} Rep
                          </span>
                        </div>
                        <div className="text-[11px] text-sky-300">
                          Game: {MINIGAME_META[t.minigameId].title} · Budget ${t.entryFee}
                          {hasGolden ? ' · Golden Skin Owned' : ''}
                        </div>
                        <p className="text-[11px] text-slate-400">{t.description}</p>
                      </div>

                      {check.ok ? (
                        <div className="flex gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              const fac = state.facilities.find(
                                (f) => f.defId === t.rewardFacilityId && !f.broken
                              );
                              onPlayMinigame(t.minigameId, fac?.uid, t.id, t.name);
                            }}
                            className="flex-1 h-9 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Gamepad2 className="w-3.5 h-3.5" />
                            <span>Enter & Play</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const rec = engine.resolveTournament(t.id, false);
                              if (rec) {
                                onToast(`${rec.name}: Won by ${rec.winnerName}!`);
                              }
                            }}
                            className="px-3 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs transition-colors"
                          >
                            Host NPC
                          </button>
                        </div>
                      ) : (
                        <div className="pt-2 text-[11px] text-rose-300 font-medium">
                          {check.reason}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {state.tournamentHistory.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-300 mb-2">Recent Results</h3>
                  <div className="space-y-2">
                    {state.tournamentHistory.slice(0, 6).map((h) => (
                      <div
                        key={h.id}
                        className="p-3 rounded-lg bg-[#0d1424] border border-white/10 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-semibold text-white">{h.name}</span>
                          <span className="text-slate-400 ml-2">Day {h.day}</span>
                        </div>
                        <div className="font-mono-num text-[11px] text-amber-300">
                          Winner: {h.winnerName} · +${h.prizeEarned} · +{h.repEarned} Rep
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* --- COMBOS & CABINET COLLECTION --- */}
          {panel === 'collection' && (
            <>
              <div className="flex items-center gap-1 p-1 bg-[#0b101d] rounded-lg w-fit border border-white/10">
                <button
                  type="button"
                  onClick={() => setCollectionTab('combos')}
                  className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                    collectionTab === 'combos'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Attraction Combos ({state.discoveredCombos.length}/{COMBOS.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCollectionTab('cabinets')}
                  className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                    collectionTab === 'cabinets'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Cabinet Collection ({state.collectedFacilityIds.length}/{FACILITIES.length})
                </button>
              </div>

              {collectionTab === 'combos' ? (
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {COMBOS.map((c) => {
                    const found = state.discoveredCombos.includes(c.id);
                    const fa = FACILITY_MAP[c.facilityA]?.name || c.facilityA;
                    const fb = FACILITY_MAP[c.facilityB]?.name || c.facilityB;
                    return (
                      <div
                        key={c.id}
                        className={`p-3 rounded-lg border ${
                          found
                            ? 'bg-amber-500/10 border-amber-400/35'
                            : 'bg-[#0d1424] border-white/10 opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`font-semibold ${found ? 'text-amber-200' : 'text-slate-400'}`}>
                            {found ? c.name : 'Undiscovered Combo'}
                          </span>
                          <span className="font-mono-num text-[11px] text-emerald-300">
                            +{c.popularityBonus}% Pop · +{c.revenueBonus}% Rev
                          </span>
                        </div>
                        <div className="text-[11px] text-sky-300 mt-1">
                          {found ? `${fa} + ${fb}` : `Hint: ${fa} + ???`}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">
                          {found ? c.description : 'Place compatible attractions side by side to discover.'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {FACILITIES.map((def) => {
                    const owned = state.collectedFacilityIds.includes(def.id);
                    const golden = state.goldenCabinetIds.includes(def.id);
                    return (
                      <div
                        key={def.id}
                        className={`p-2.5 rounded-lg border flex items-center gap-2.5 ${
                          owned
                            ? 'bg-[#172033] border-white/15'
                            : 'bg-[#0b101d] border-white/5 opacity-50'
                        }`}
                      >
                        <FacilityThumb def={def} golden={golden} size={46} />
                        <div className="min-w-0">
                          <div className="font-semibold text-white text-[11px] truncate">
                            {owned ? def.name : 'Uncollected'}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {golden ? 'Golden Edition' : owned ? CATEGORY_LABELS[def.category] : `Tier ${def.unlockTier + 1}`}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* --- CABINET LIBRARY & HIGH SCORES --- */}
          {panel === 'highscores' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      'All',
                      'Action & Shooters',
                      'Sports & Fighting',
                      'Reflex & Platform',
                      'Puzzles & Brain',
                      'Sims & Retro',
                    ] as const
                  ).map((grp) => (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => setScoreGroup(grp)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        scoreGroup === grp
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'bg-[#172033] text-slate-300 hover:text-white'
                      }`}
                    >
                      {grp === 'All' ? `All (${MINIGAME_LIST.length})` : grp}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-52">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={scoreSearch}
                    onChange={(e) => setScoreSearch(e.target.value)}
                    placeholder={"Filter " + MINIGAME_LIST.length + " games..."}
                    className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#0d1424] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {(() => {
                const q = scoreSearch.trim().toLowerCase();
                const filteredGames = MINIGAME_LIST.filter((m) => {
                  const groupOk = scoreGroup === 'All' || m.group === scoreGroup;
                  const textOk =
                    !q ||
                    m.title.toLowerCase().includes(q) ||
                    m.genre.toLowerCase().includes(q) ||
                    m.subtitle.toLowerCase().includes(q);
                  return groupOk && textOk;
                });

                const meta = MINIGAME_META[activeScoreGame];
                const scores = state.highScores[activeScoreGame] || [];
                const workingCab = state.facilities.find(
                  (f) => f.defId === meta.facilityId && !f.broken
                );

                return (
                  <div className="space-y-4">
                    {/* Scrollable Cabinet Launcher Grid */}
                    <div className="arcade-library-grid grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
                      {filteredGames.map((g, idx) => {
                        const cab = state.facilities.find(
                          (f) => f.defId === g.facilityId && !f.broken
                        );
                        const best = (state.highScores[g.id] || [])[0]?.score || 0;
                        const selected = activeScoreGame === g.id;
                        return (
                          <div
                            key={g.id}
                            onClick={() => setActiveScoreGame(g.id)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setActiveScoreGame(g.id);
                              }
                            }}
                            className={`p-2.5 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                              selected
                                ? 'bg-amber-500/15 border-amber-400'
                                : 'bg-[#172033] border-white/10 hover:border-white/25'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: g.accent }}
                                />
                                <span className="font-semibold text-white text-xs truncate">
                                  {idx + 1}. {g.title}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 truncate mt-0.5 font-mono-num">
                                {g.genre} · {best > 0 ? `Top ${best.toLocaleString()}` : 'Unclaimed'}
                                {cab ? ' · On Floor' : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveScoreGame(g.id);
                                onPlayMinigame(g.id, cab?.uid);
                              }}
                              className="shrink-0 px-2.5 h-8 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] transition-colors whitespace-nowrap"
                            >
                              Play
                            </button>
                          </div>
                        );
                      })}
                      {filteredGames.length === 0 && (
                        <p className="col-span-full text-slate-400 py-4 text-center">
                          No games matched "{scoreSearch}".
                        </p>
                      )}
                    </div>

                    {/* Selected Game Details & Persistent Leaderboard */}
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-lg bg-[#172033] border border-white/10">
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-white">
                          {meta.title} <span className="text-xs font-normal text-slate-400">· {meta.genre}</span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {meta.subtitle} · {meta.controlsDesktop}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onPlayMinigame(activeScoreGame, workingCab?.uid)}
                        className="px-4 h-9 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Gamepad2 className="w-3.5 h-3.5" />
                        <span>{workingCab ? 'Play Floor Cabinet' : 'Launch Free Play'}</span>
                      </button>
                    </div>

                    <div className="rounded-lg border border-white/10 overflow-hidden">
                      <table className="w-full text-left font-mono-num">
                        <thead className="bg-[#172033] text-slate-400 text-[11px]">
                          <tr>
                            <th className="px-4 py-2">Rank</th>
                            <th className="px-4 py-2">Player</th>
                            <th className="px-4 py-2">Day</th>
                            <th className="px-4 py-2 text-right">Score</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 text-xs">
                          {scores.length === 0 ? (
                            <tr className="bg-[#0d1424]">
                              <td colSpan={4} className="px-4 py-4 text-center text-slate-400 font-sans">
                                No scores posted yet — step up and set the first record!
                              </td>
                            </tr>
                          ) : (
                            scores.map((entry, idx) => (
                              <tr
                                key={`${entry.holderName}_${entry.score}_${idx}`}
                                className={entry.isPlayer ? 'bg-amber-500/10' : 'bg-[#0d1424]'}
                              >
                                <td className="px-4 py-2 text-slate-400">#{idx + 1}</td>
                                <td
                                  className={`px-4 py-2 ${
                                    entry.isPlayer ? 'text-amber-300 font-bold' : 'text-white'
                                  }`}
                                >
                                  {entry.holderName}
                                </td>
                                <td className="px-4 py-2 text-slate-400">Day {entry.day}</td>
                                <td className="px-4 py-2 text-right font-bold text-sky-300">
                                  {entry.score.toLocaleString()}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </>
          )}

          {/* --- ACHIEVEMENTS, OBJECTIVES & TIERS --- */}
          {panel === 'achievements' && (
            <>
              <div className="flex items-center gap-1 p-1 bg-[#0b101d] rounded-lg w-fit border border-white/10">
                {(
                  [
                    ['objectives', 'Objectives'],
                    ['achievements', `Achievements (${state.unlockedAchievements.length}/${ACHIEVEMENTS.length})`],
                    ['tiers', 'Reputation Tiers'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setGoalsTab(id)}
                    className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                      goalsTab === id
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {goalsTab === 'objectives' && (
                <div className="space-y-2.5">
                  {objectives.map((obj) => {
                    const ready = !obj.completed && obj.progress >= obj.target;
                    const pct = Math.min(100, Math.round((obj.progress / obj.target) * 100));
                    return (
                      <div
                        key={obj.id}
                        className={`p-3.5 rounded-lg border flex flex-wrap items-center justify-between gap-3 ${
                          obj.completed
                            ? 'bg-[#0d1424] border-white/5 opacity-60'
                            : ready
                            ? 'bg-amber-500/12 border-amber-400/50'
                            : 'bg-[#172033] border-white/10'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="font-semibold text-white">{obj.title}</div>
                          <div className="text-[11px] text-slate-400">{obj.description}</div>
                          <div className="flex items-center gap-2 pt-1">
                            <div className="flex-1 max-w-[200px] h-1.5 rounded-full bg-slate-800 overflow-hidden">
                              <div
                                className="h-full bg-amber-400"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="font-mono-num text-[11px] text-slate-300">
                              {obj.progress}/{obj.target}
                            </span>
                          </div>
                        </div>
                        <div className="shrink-0">
                          {obj.completed ? (
                            <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                              <Check className="w-4 h-4" /> Claimed
                            </span>
                          ) : ready ? (
                            <button
                              type="button"
                              onClick={() => engine.claimObjective(obj.id)}
                              className="px-3.5 h-9 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
                            >
                              Claim +${obj.rewardCash} · +{obj.rewardRep} Rep
                            </button>
                          ) : (
                            <span className="font-mono-num text-[11px] text-amber-300">
                              +${obj.rewardCash} · +{obj.rewardRep} Rep
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {goalsTab === 'achievements' && (
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {ACHIEVEMENTS.map((a) => {
                    const done = state.unlockedAchievements.includes(a.id);
                    return (
                      <div
                        key={a.id}
                        className={`p-3 rounded-lg border flex items-start gap-2.5 ${
                          done
                            ? 'bg-emerald-500/10 border-emerald-400/35'
                            : 'bg-[#0d1424] border-white/10 opacity-70'
                        }`}
                      >
                        <Award
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            done ? 'text-emerald-300' : 'text-slate-500'
                          }`}
                        />
                        <div>
                          <div className="font-semibold text-white">{a.name}</div>
                          <div className="text-[11px] text-slate-400">{a.description}</div>
                          <div className="text-[10px] font-mono-num text-amber-300 mt-1">
                            +${a.rewardCash} · +{a.rewardRep} Rep
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {goalsTab === 'tiers' && (
                <div className="space-y-2.5">
                  {REPUTATION_TIERS.map((t) => {
                    const reached = state.tier >= t.tier;
                    const current = state.tier === t.tier;
                    return (
                      <div
                        key={t.tier}
                        className={`p-3.5 rounded-lg border ${
                          current
                            ? 'bg-amber-500/12 border-amber-400/50'
                            : reached
                            ? 'bg-[#172033] border-emerald-400/30'
                            : 'bg-[#0d1424] border-white/10 opacity-70'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="font-bold text-white flex items-center gap-2">
                            <Trophy className={`w-4 h-4 ${reached ? 'text-amber-400' : 'text-slate-600'}`} />
                            <span>
                              Tier {t.tier + 1}: {t.name}
                            </span>
                          </div>
                          <span className="font-mono-num text-xs text-amber-300">
                            {t.repRequired} Rep
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300 mt-1">{t.description}</p>
                        <p className="text-[11px] text-sky-300 mt-1">{t.unlockSummary}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* --- NOTIFICATIONS --- */}
          {panel === 'notifications' && (
            <div className="space-y-2">
              {state.notifications.map((n) => (
                <div
                  key={n.id}
                  className="p-3 rounded-lg bg-[#172033] border border-white/10 space-y-0.5"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-semibold ${
                        n.kind === 'trophy'
                          ? 'text-amber-300'
                          : n.kind === 'warning'
                          ? 'text-rose-300'
                          : n.kind === 'success'
                          ? 'text-emerald-300'
                          : 'text-white'
                      }`}
                    >
                      {n.title}
                    </span>
                    <span className="font-mono-num text-[10px] text-slate-400">Day {n.day}</span>
                  </div>
                  <p className="text-[11px] text-slate-300">{n.body}</p>
                </div>
              ))}
            </div>
          )}

          {/* --- SETTINGS / SAVES / AUDIO / RESET --- */}
          {panel === 'settings' && (
            <div className="space-y-5">
              {/* Independent Audio Mixer */}
              <div className="p-4 rounded-lg bg-[#172033] border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-white">Audio Mixer (Procedural Synth)</h3>
                  <button
                    type="button"
                    onClick={() => onUpdateAudio({ muted: !audioSettings.muted })}
                    className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                  >
                    {audioSettings.muted ? 'Unmute All' : 'Mute All'}
                  </button>
                </div>
                {(
                  [
                    ['master', 'Master Volume'],
                    ['music', 'Background Music'],
                    ['sfx', 'Arcade Sound Effects'],
                    ['ambience', 'Floor Ambience'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="flex items-center gap-3">
                    <span className="w-36 text-slate-300">{label}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(audioSettings[key] * 100)}
                      onChange={(e) => onUpdateAudio({ [key]: Number(e.target.value) / 100 })}
                      className="flex-1 accent-amber-400"
                    />
                    <span className="w-10 text-right font-mono-num text-slate-300">
                      {Math.round(audioSettings[key] * 100)}%
                    </span>
                  </div>
                ))}
              </div>

              {/* Manual Save Slots */}
              <div className="p-4 rounded-lg bg-[#172033] border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-white">Manual Save Slots</h3>
                  <button
                    type="button"
                    onClick={() => {
                      saveAutosave(state);
                      audioEngine.playSfx('click');
                      onToast('Auto-save updated.');
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Quick Save</span>
                  </button>
                </div>
                <div className="space-y-2">
                  {SAVE_SLOTS.map((slotId, idx) => {
                    const meta = slots[idx];
                    return (
                      <div
                        key={slotId}
                        className="p-2.5 rounded-lg bg-[#0d1424] border border-white/10 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-semibold text-white">Slot {idx + 1}</div>
                          <div className="text-[11px] text-slate-400 font-mono-num">
                            {meta
                              ? `${meta.arcadeName} · Day ${meta.day} · $${meta.cash.toLocaleString()} · ${meta.tierName}`
                              : 'Empty Slot'}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              saveToSlot(slotId, state);
                              setSlotRefreshKey((k) => k + 1);
                              onToast(`Saved to Slot ${idx + 1}.`);
                            }}
                            className="px-3 h-8 rounded bg-slate-800 hover:bg-slate-700 text-white font-medium"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            disabled={!meta}
                            onClick={() => {
                              const loaded = loadFromSlot(slotId);
                              if (loaded) {
                                engine.loadState(loaded);
                                onToast(`Loaded Slot ${idx + 1}.`);
                                onClose();
                              }
                            }}
                            className="px-3 h-8 rounded bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-35 text-sky-200 font-medium"
                          >
                            Load
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Export & Import */}
              <div className="p-4 rounded-lg bg-[#172033] border border-white/10 space-y-3">
                <h3 className="font-semibold text-white">Offline Export / Import JSON</h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCopyExport}
                    className="flex items-center gap-1.5 px-3 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadExport}
                    className="flex items-center gap-1.5 px-3 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download File</span>
                  </button>
                </div>
                <textarea
                  value={importJson}
                  onChange={(e) => setImportJson(e.target.value)}
                  rows={3}
                  placeholder="Paste exported JSON here to import..."
                  className="w-full p-2 rounded-lg bg-[#0d1424] border border-white/10 font-mono text-[11px] text-slate-200"
                />
                <button
                  type="button"
                  disabled={!importJson.trim()}
                  onClick={handleImportNow}
                  className="flex items-center gap-1.5 px-4 h-9 rounded-lg bg-sky-500/25 hover:bg-sky-500/35 disabled:opacity-40 border border-sky-400/40 text-sky-200 font-semibold"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import Save</span>
                </button>
              </div>

              {/* Danger Zone: Return to Title & Confirmed Reset */}
              <div className="p-4 rounded-lg bg-rose-950/25 border border-rose-500/25 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={onReturnTitle}
                  className="px-3.5 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium"
                >
                  Return to Title Screen
                </button>

                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-rose-900/70 hover:bg-rose-800 text-rose-100 font-semibold"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Arcade</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-rose-300 font-medium">Erase all progress?</span>
                    <button
                      type="button"
                      onClick={() => {
                        clearAllSaves();
                        engine.resetNewArcade();
                        setConfirmReset(false);
                        setSlotRefreshKey((k) => k + 1);
                        onToast('Arcade reset to Day 1.');
                        onClose();
                      }}
                      className="px-3 h-9 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold"
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-3 h-9 rounded-lg bg-slate-800 text-slate-200"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
