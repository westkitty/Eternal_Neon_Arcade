import { audioEngine } from './audio';
import {
  ACHIEVEMENTS,
  ALL_MINIGAME_IDS,
  COMBOS,
  COMBO_MAP,
  DAY_DURATION_SECONDS,
  ENTRANCE_TILE,
  FACILITIES,
  FACILITY_MAP,
  GRID_SIZE,
  INITIAL_CUSTOMER_PROFILES,
  MAX_TOTAL_AGENTS,
  MINIGAME_META,
  REPUTATION_TIERS,
  STAFF_NAME_POOL,
  TOURNAMENTS,
} from './catalog';
import { saveAutosave } from './storage';
import {
  ActiveCustomer,
  CustomerProfile,
  DailyFinanceRecord,
  FloatingPopup,
  GameState,
  HighScoreEntry,
  MinigameId,
  NotificationItem,
  ObjectiveItem,
  PlacedFacility,
  StaffCandidate,
  StaffMember,
  StaffRole,
  TournamentRecord,
  TournamentStanding,
} from './types';

let uidSeq = 1;
function makeUid(prefix: string): string {
  uidSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidSeq.toString(36)}`;
}

// Deterministic Mulberry32 PRNG step for seeded tournaments & reproducible rolls
export function nextSeededRandom(seed: number): { value: number; nextSeed: number } {
  let t = (seed + 0x6d2b79f5) | 0;
  const nextSeed = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextSeed };
}

function emptyFinance(day: number): DailyFinanceRecord {
  return {
    day,
    admissionIncome: 0,
    machineIncome: 0,
    foodIncome: 0,
    tournamentIncome: 0,
    upkeepExpense: 0,
    salaryExpense: 0,
    buildExpense: 0,
    net: 0,
    visitors: 0,
  };
}

function buildInitialHighScores(): Record<MinigameId, HighScoreEntry[]> {
  const map = {} as Record<MinigameId, HighScoreEntry[]>;
  for (const id of ALL_MINIGAME_IDS) {
    map[id] = [];
  }
  for (const p of INITIAL_CUSTOMER_PROFILES) {
    for (const [mg, score] of Object.entries(p.personalBest) as Array<[MinigameId, number]>) {
      if (score > 0 && map[mg]) {
        map[mg].push({
          minigameId: mg,
          holderName: p.name,
          isPlayer: false,
          score,
          day: 1,
        });
      }
    }
  }
  for (const key of ALL_MINIGAME_IDS) {
    map[key].sort((a, b) => b.score - a.score);
    map[key] = map[key].slice(0, 8);
  }
  return map;
}

export function generateStaffCandidates(tier: number, seed: number): {
  candidates: StaffCandidate[];
  nextSeed: number;
} {
  let s = seed;
  const rand = () => {
    const r = nextSeededRandom(s);
    s = r.nextSeed;
    return r.value;
  };
  const roles: StaffRole[] = ['technician', 'attendant', 'host', 'promoter'];
  const roleColors: Record<StaffRole, string> = {
    technician: '#f59e0b',
    attendant: '#38bdf8',
    host: '#ec4899',
    promoter: '#34d399',
  };
  const roleBios: Record<StaffRole, string> = {
    technician: 'Fixes broken cabinets fast and keeps electronics humming.',
    attendant: 'Keeps queues cheerful, cleans glass, and boosts play tips.',
    host: 'Welcomes guests at the floor, raising satisfaction and loyalty.',
    promoter: 'Draws larger evening crowds and sparks surprise hype events.',
  };

  const usedNames = new Set<string>();
  const candidates: StaffCandidate[] = [];
  for (let i = 0; i < 4; i++) {
    const role = roles[i % roles.length];
    let name = STAFF_NAME_POOL[Math.floor(rand() * STAFF_NAME_POOL.length)];
    while (usedNames.has(name) && usedNames.size < STAFF_NAME_POOL.length) {
      name = STAFF_NAME_POOL[Math.floor(rand() * STAFF_NAME_POOL.length)];
    }
    usedNames.add(name);
    const baseStat = 3 + Math.min(tier, 3);
    const speed = Math.min(10, baseStat + Math.floor(rand() * 4));
    const skill = Math.min(10, baseStat + (role === 'technician' ? 2 : 0) + Math.floor(rand() * 3));
    const charm = Math.min(10, baseStat + (role === 'host' || role === 'promoter' ? 2 : 0) + Math.floor(rand() * 3));
    const hireCost = 90 + (speed + skill + charm) * 10;
    const dailySalary = 22 + Math.round((speed + skill + charm) * 2.2);
    candidates.push({
      id: makeUid('cand'),
      name,
      role,
      dailySalary,
      hireCost,
      speed,
      skill,
      charm,
      bio: roleBios[role],
      color: roleColors[role],
    });
  }
  return { candidates, nextSeed: s };
}

export function createInitialGameState(arcadeName = 'The Eternal Arcade'): GameState {
  const profiles: Record<string, CustomerProfile> = {};
  for (const p of INITIAL_CUSTOMER_PROFILES) {
    profiles[p.id] = {
      ...p,
      favoriteCategories: [...p.favoriteCategories],
      personalBest: { ...p.personalBest },
      appearance: { ...p.appearance },
    };
  }

  const starterFacilities: PlacedFacility[] = [
    {
      uid: makeUid('fac'),
      defId: 'star_vanguard',
      x: 9,
      y: 13,
      rotation: 0,
      price: FACILITY_MAP['star_vanguard'].defaultPrice,
      level: 1,
      condition: 74,
      broken: false,
      totalRevenue: 0,
      totalPlays: 0,
      reputationBonus: 0,
      goldenSkin: false,
      activeComboIds: [],
      activeUsers: [],
      queue: [],
      lastPlayTime: 0,
    },
    {
      uid: makeUid('fac'),
      defId: 'neon_breaker',
      x: 12,
      y: 13,
      rotation: 0,
      price: FACILITY_MAP['neon_breaker'].defaultPrice,
      level: 1,
      condition: 70,
      broken: false,
      totalRevenue: 0,
      totalPlays: 0,
      reputationBonus: 0,
      goldenSkin: false,
      activeComboIds: [],
      activeUsers: [],
      queue: [],
      lastPlayTime: 0,
    },
    {
      uid: makeUid('fac'),
      defId: 'retro_pinball',
      x: 14,
      y: 15,
      rotation: 0,
      price: FACILITY_MAP['retro_pinball'].defaultPrice,
      level: 1,
      condition: 68,
      broken: false,
      totalRevenue: 0,
      totalPlays: 0,
      reputationBonus: 0,
      goldenSkin: false,
      activeComboIds: [],
      activeUsers: [],
      queue: [],
      lastPlayTime: 0,
    },
  ];

  const seedInit = 19840715;
  const { candidates, nextSeed } = generateStaffCandidates(0, seedInit);

  const state: GameState = {
    version: 1,
    arcadeName,
    day: 1,
    timeOfDay: 0.14, // Morning opening ~10:15 AM
    totalPlaySeconds: 0,
    cash: 880,
    reputation: 15,
    tier: 0,
    admissionFee: 2,
    satisfaction: 76,
    speed: 1,
    facilities: starterFacilities,
    customers: [],
    customerProfiles: profiles,
    staff: [],
    staffCandidates: candidates,
    discoveredCombos: [],
    collectedFacilityIds: ['star_vanguard', 'neon_breaker', 'retro_pinball'],
    goldenCabinetIds: [],
    highScores: buildInitialHighScores(),
    tournamentCooldowns: {},
    tournamentHistory: [],
    trophies: [],
    finances: [],
    todayFinance: emptyFinance(1),
    unlockedAchievements: [],
    claimedObjectives: [],
    notifications: [
      {
        id: makeUid('notif'),
        day: 1,
        title: 'Doors Open!',
        body: 'You inherited three classic machines. Place adjacent cabinets to discover combos and draw regulars!',
        kind: 'info',
        timestamp: Date.now(),
      },
    ],
    tutorialStep: 0,
    tutorialDismissed: false,
    specialEvent: null,
    playerMinigamePlays: 0,
    totalCustomersServed: 0,
    totalMachinesRepaired: 0,
    seededRngState: nextSeed,
  };

  return state;
}

export function getFacilityFootprint(defId: string, rotation: 0 | 1): { w: number; h: number } {
  const def = FACILITY_MAP[defId];
  if (!def) return { w: 1, h: 1 };
  return rotation === 0 ? { w: def.width, h: def.height } : { w: def.height, h: def.width };
}

export function getQueueTileForFacility(fac: PlacedFacility, occupied: Set<string>): { x: number; y: number } {
  const { w, h } = getFacilityFootprint(fac.defId, fac.rotation);
  // Prefer front-south tile (+y) first, then east (+x), west (-x), north (-y)
  const candidates: Array<{ x: number; y: number }> = [];
  for (let dx = 0; dx < w; dx++) {
    candidates.push({ x: fac.x + dx, y: fac.y + h });
  }
  for (let dy = 0; dy < h; dy++) {
    candidates.push({ x: fac.x + w, y: fac.y + dy });
  }
  for (let dy = 0; dy < h; dy++) {
    candidates.push({ x: fac.x - 1, y: fac.y + dy });
  }
  for (let dx = 0; dx < w; dx++) {
    candidates.push({ x: fac.x + dx, y: fac.y - 1 });
  }

  for (const c of candidates) {
    if (c.x >= 0 && c.x < GRID_SIZE && c.y >= 0 && c.y < GRID_SIZE) {
      if (!occupied.has(`${c.x},${c.y}`)) {
        return c;
      }
    }
  }
  return {
    x: Math.max(0, Math.min(GRID_SIZE - 1, fac.x)),
    y: Math.max(0, Math.min(GRID_SIZE - 1, fac.y + h)),
  };
}

export class ArcadeSimulationEngine {
  public state: GameState;
  public popups: FloatingPopup[] = [];
  private listeners = new Set<() => void>();
  private spawnCooldown = 1.2;
  private isPausedByModal = false;
  private uiNotifyAccum = 0;
  private occupiedCache = new Set<string>();

  constructor(initialState?: GameState) {
    this.state = initialState ? this.hydrateState(initialState) : createInitialGameState();
    this.rebuildOccupiedCache();
    this.recalculateCombos(false);
    // Spawn 2 early neighborhood visitors immediately so the floor feels alive within seconds
    if (this.state.customers.length === 0 && this.state.day === 1) {
      this.spawnCustomer(10, 21);
      this.spawnCustomer(12, 22);
    }
  }

  private hydrateState(raw: GameState): GameState {
    // Ensure safe defaults for older/imported saves
    const base = createInitialGameState(raw.arcadeName || 'The Eternal Arcade');
    const merged: GameState = {
      ...base,
      ...raw,
      highScores: { ...base.highScores, ...raw.highScores },
      customerProfiles: { ...base.customerProfiles, ...raw.customerProfiles },
      todayFinance: raw.todayFinance || emptyFinance(raw.day || 1),
      notifications: Array.isArray(raw.notifications) ? raw.notifications.slice(0, 30) : base.notifications,
    };
    // Ensure every registered minigame has a high-score table on migrated saves
    for (const mgId of ALL_MINIGAME_IDS) {
      if (!Array.isArray(merged.highScores[mgId])) {
        merged.highScores[mgId] = [...(base.highScores[mgId] || [])];
      }
    }
    // Validate facility queues/activeUsers against active customers
    const activeIds = new Set(merged.customers.map((c) => c.uid));
    for (const f of merged.facilities) {
      f.activeUsers = (f.activeUsers || []).filter((id) => activeIds.has(id));
      f.queue = (f.queue || []).filter((id) => activeIds.has(id));
    }
    return merged;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  public setModalPaused(paused: boolean): void {
    this.isPausedByModal = paused;
  }

  public getModalPaused(): boolean {
    return this.isPausedByModal;
  }

  public loadState(nextState: GameState): void {
    this.state = this.hydrateState(nextState);
    this.popups = [];
    this.rebuildOccupiedCache();
    this.recalculateCombos(false);
    this.emit();
  }

  public resetNewArcade(arcadeName = 'The Eternal Arcade'): void {
    this.state = createInitialGameState(arcadeName);
    this.popups = [];
    this.rebuildOccupiedCache();
    this.recalculateCombos(false);
    this.spawnCustomer(10, 21);
    this.spawnCustomer(12, 22);
    saveAutosave(this.state);
    this.emit();
  }

  private rand(): number {
    const r = nextSeededRandom(this.state.seededRngState);
    this.state.seededRngState = r.nextSeed;
    return r.value;
  }

  public rebuildOccupiedCache(): void {
    this.occupiedCache.clear();
    for (const f of this.state.facilities) {
      const { w, h } = getFacilityFootprint(f.defId, f.rotation);
      for (let dx = 0; dx < w; dx++) {
        for (let dy = 0; dy < h; dy++) {
          this.occupiedCache.add(`${f.x + dx},${f.y + dy}`);
        }
      }
    }
  }

  public canPlaceFacility(
    defId: string,
    x: number,
    y: number,
    rotation: 0 | 1,
    ignoreUid?: string
  ): { ok: boolean; reason?: string } {
    const def = FACILITY_MAP[defId];
    if (!def) return { ok: false, reason: 'Unknown facility' };
    const { w, h } = getFacilityFootprint(defId, rotation);
    // Keep outer 1-tile perimeter wall at x=0, y=0 clear for clean arcade walls & entrance buffer
    if (x < 1 || y < 1 || x + w > GRID_SIZE - 1 || y + h > GRID_SIZE - 1) {
      return { ok: false, reason: 'Keep clear of outer walls' };
    }
    // Keep entrance walkway clear (x=10..13, y=21..23)
    for (let dx = 0; dx < w; dx++) {
      for (let dy = 0; dy < h; dy++) {
        const tx = x + dx;
        const ty = y + dy;
        if (tx >= 10 && tx <= 13 && ty >= 21) {
          return { ok: false, reason: 'Keep entrance walkway clear' };
        }
      }
    }
    for (const f of this.state.facilities) {
      if (f.uid === ignoreUid) continue;
      const fp = getFacilityFootprint(f.defId, f.rotation);
      const overlap =
        x < f.x + fp.w &&
        x + w > f.x &&
        y < f.y + fp.h &&
        y + h > f.y;
      if (overlap) {
        return { ok: false, reason: 'Tile already occupied' };
      }
    }
    return { ok: true };
  }

  public getPotentialCombosAt(defId: string, x: number, y: number, rotation: 0 | 1): string[] {
    const { w, h } = getFacilityFootprint(defId, rotation);
    const matching: string[] = [];
    for (const other of this.state.facilities) {
      const ofp = getFacilityFootprint(other.defId, other.rotation);
      if (this.areRectsAdjacent(x, y, w, h, other.x, other.y, ofp.w, ofp.h)) {
        for (const c of COMBOS) {
          const match =
            (c.facilityA === defId && c.facilityB === other.defId) ||
            (c.facilityB === defId && c.facilityA === other.defId);
          if (match && !matching.includes(c.id)) {
            matching.push(c.id);
          }
        }
      }
    }
    return matching;
  }

  private areRectsAdjacent(
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    bx: number,
    by: number,
    bw: number,
    bh: number
  ): boolean {
    // Within 1 tile Chebyshev distance (orthogonally or diagonally touching, or 1-tile spacing)
    const gapX = Math.max(0, Math.max(bx - (ax + aw), ax - (bx + bw)));
    const gapY = Math.max(0, Math.max(by - (ay + ah), ay - (by + bh)));
    return gapX <= 1 && gapY <= 1 && (gapX === 0 || gapY === 0);
  }

  public placeFacility(defId: string, x: number, y: number, rotation: 0 | 1): { ok: boolean; error?: string; facility?: PlacedFacility } {
    const def = FACILITY_MAP[defId];
    if (!def) return { ok: false, error: 'Facility not found.' };
    if (def.unlockTier > this.state.tier) {
      return { ok: false, error: `Requires ${REPUTATION_TIERS[def.unlockTier].name}.` };
    }
    if (this.state.cash < def.cost) {
      audioEngine.playSfx('error');
      return { ok: false, error: `Need $${def.cost} to build ${def.name}.` };
    }
    const check = this.canPlaceFacility(defId, x, y, rotation);
    if (!check.ok) {
      audioEngine.playSfx('error');
      return { ok: false, error: check.reason };
    }

    this.state.cash -= def.cost;
    this.state.todayFinance.buildExpense += def.cost;
    this.recomputeTodayNet();

    const fac: PlacedFacility = {
      uid: makeUid('fac'),
      defId,
      x,
      y,
      rotation,
      price: def.defaultPrice,
      level: 1,
      condition: 100,
      broken: false,
      totalRevenue: 0,
      totalPlays: 0,
      reputationBonus: 0,
      goldenSkin: this.state.goldenCabinetIds.includes(defId),
      activeComboIds: [],
      activeUsers: [],
      queue: [],
      lastPlayTime: 0,
    };

    this.state.facilities.push(fac);
    if (!this.state.collectedFacilityIds.includes(defId)) {
      this.state.collectedFacilityIds.push(defId);
      this.addReputation(8);
    }

    this.rebuildOccupiedCache();
    audioEngine.playSfx('build');
    this.addPopup(x + 0.5, y + 0.5, `-$${def.cost}`, '#fb923c');

    if (this.state.tutorialStep === 0) {
      this.state.tutorialStep = 1;
    }

    this.recalculateCombos(true);
    this.checkAchievementsAndTiers();
    this.emit();
    return { ok: true, facility: fac };
  }

  public relocateFacility(uid: string, x: number, y: number, rotation: 0 | 1): { ok: boolean; error?: string } {
    const fac = this.state.facilities.find((f) => f.uid === uid);
    if (!fac) return { ok: false, error: 'Facility not found.' };
    const check = this.canPlaceFacility(fac.defId, x, y, rotation, uid);
    if (!check.ok) {
      audioEngine.playSfx('error');
      return { ok: false, error: check.reason };
    }
    // Release active users/queues cleanly
    this.releaseFacilityUsers(fac);
    fac.x = x;
    fac.y = y;
    fac.rotation = rotation;
    this.rebuildOccupiedCache();
    audioEngine.playSfx('build');
    this.recalculateCombos(true);
    this.emit();
    return { ok: true };
  }

  public sellFacility(uid: string): { ok: boolean; refund: number } {
    const idx = this.state.facilities.findIndex((f) => f.uid === uid);
    if (idx === -1) return { ok: false, refund: 0 };
    const fac = this.state.facilities[idx];
    const def = FACILITY_MAP[fac.defId];
    this.releaseFacilityUsers(fac);
    const refund = Math.round((def?.cost || 100) * 0.6 + (fac.level - 1) * 40);
    this.state.cash += refund;
    this.state.facilities.splice(idx, 1);
    this.rebuildOccupiedCache();
    this.recalculateCombos(false);
    audioEngine.playSfx('demolish');
    this.addPopup(fac.x + 0.5, fac.y + 0.5, `+$${refund}`, '#34d399');
    this.emit();
    return { ok: true, refund };
  }

  public upgradeFacility(uid: string): { ok: boolean; error?: string } {
    const fac = this.state.facilities.find((f) => f.uid === uid);
    if (!fac) return { ok: false, error: 'Not found' };
    if (fac.level >= 5) return { ok: false, error: 'Already at Max Level 5' };
    const def = FACILITY_MAP[fac.defId];
    const cost = Math.round((def.cost * 0.45 + 50) * fac.level);
    if (this.state.cash < cost) {
      audioEngine.playSfx('error');
      return { ok: false, error: `Need $${cost} to upgrade.` };
    }
    this.state.cash -= cost;
    this.state.todayFinance.buildExpense += cost;
    this.recomputeTodayNet();
    fac.level += 1;
    fac.condition = 100;
    fac.broken = false;
    this.addReputation(6);
    audioEngine.playSfx('combo');
    this.addPopup(fac.x + 0.5, fac.y + 0.5, `LV.${fac.level}!`, '#fbbf24');
    this.checkAchievementsAndTiers();
    this.emit();
    return { ok: true };
  }

  public repairFacilityManual(uid: string): { ok: boolean; error?: string } {
    const fac = this.state.facilities.find((f) => f.uid === uid);
    if (!fac) return { ok: false, error: 'Not found' };
    if (fac.condition >= 98 && !fac.broken) return { ok: false, error: 'Already in great shape.' };
    const repairCost = Math.max(15, Math.round((100 - fac.condition) * 0.6));
    if (this.state.cash < repairCost) {
      audioEngine.playSfx('error');
      return { ok: false, error: `Need $${repairCost} for parts.` };
    }
    this.state.cash -= repairCost;
    this.state.todayFinance.upkeepExpense += repairCost;
    this.recomputeTodayNet();
    fac.condition = 100;
    fac.broken = false;
    this.state.totalMachinesRepaired += 1;
    audioEngine.playSfx('repair');
    this.addPopup(fac.x + 0.5, fac.y + 0.5, 'REPAIRED', '#34d399');
    this.emit();
    return { ok: true };
  }

  public setFacilityPrice(uid: string, price: number): void {
    const fac = this.state.facilities.find((f) => f.uid === uid);
    if (!fac) return;
    const def = FACILITY_MAP[fac.defId];
    fac.price = Math.max(def.minPrice, Math.min(def.maxPrice, Math.round(price)));
    this.emit();
  }

  public setAdmissionFee(fee: number): void {
    this.state.admissionFee = Math.max(0, Math.min(40, Math.round(fee)));
    this.emit();
  }

  public setSpeed(speed: 0 | 1 | 2 | 3): void {
    this.state.speed = speed;
    this.emit();
  }

  public dismissTutorial(): void {
    this.state.tutorialDismissed = true;
    this.state.tutorialStep = 6;
    this.emit();
  }

  public advanceTutorialIf(step: number): void {
    if (this.state.tutorialStep === step) {
      this.state.tutorialStep = step + 1;
      this.emit();
    }
  }

  private releaseFacilityUsers(fac: PlacedFacility): void {
    const affected = new Set([...fac.activeUsers, ...fac.queue]);
    for (const c of this.state.customers) {
      if (affected.has(c.uid) || c.targetFacilityUid === fac.uid) {
        c.targetFacilityUid = null;
        c.state = 'walking';
        c.path = [];
      }
    }
    fac.activeUsers = [];
    fac.queue = [];
  }

  public recalculateCombos(announceNew: boolean): void {
    for (const f of this.state.facilities) {
      f.activeComboIds = [];
    }

    const newlyDiscovered: string[] = [];

    for (let i = 0; i < this.state.facilities.length; i++) {
      const a = this.state.facilities[i];
      const fpA = getFacilityFootprint(a.defId, a.rotation);
      for (let j = i + 1; j < this.state.facilities.length; j++) {
        const b = this.state.facilities[j];
        const fpB = getFacilityFootprint(b.defId, b.rotation);
        if (!this.areRectsAdjacent(a.x, a.y, fpA.w, fpA.h, b.x, b.y, fpB.w, fpB.h)) continue;

        for (const combo of COMBOS) {
          const match =
            (combo.facilityA === a.defId && combo.facilityB === b.defId) ||
            (combo.facilityB === a.defId && combo.facilityA === b.defId);
          if (match) {
            if (!a.activeComboIds.includes(combo.id)) a.activeComboIds.push(combo.id);
            if (!b.activeComboIds.includes(combo.id)) b.activeComboIds.push(combo.id);
            if (!this.state.discoveredCombos.includes(combo.id)) {
              this.state.discoveredCombos.push(combo.id);
              newlyDiscovered.push(combo.id);
              if (announceNew) {
                this.state.cash += combo.discoveryRewardCash;
                this.addReputation(combo.discoveryRewardRep);
                this.addPopup(
                  (a.x + b.x) / 2 + 0.5,
                  (a.y + b.y) / 2 + 0.5,
                  `COMBO: ${combo.name}!`,
                  '#facc15'
                );
              }
            }
          }
        }
      }
    }

    if (announceNew && newlyDiscovered.length > 0) {
      audioEngine.playSfx('combo');
      for (const id of newlyDiscovered) {
        const c = COMBO_MAP[id];
        this.pushNotification(
          `Combo Discovered: ${c.name}`,
          `${c.description} (+$${c.discoveryRewardCash}, +${c.discoveryRewardRep} Rep)`,
          'trophy'
        );
      }
      if (this.state.tutorialStep <= 1) {
        this.state.tutorialStep = 2;
      }
    }
  }

  public getEffectiveFacilityStats(fac: PlacedFacility): {
    popularity: number;
    revenueMultiplier: number;
    wearMultiplier: number;
  } {
    const def = FACILITY_MAP[fac.defId];
    let popBonusPct = (fac.level - 1) * 14 + fac.reputationBonus;
    let revBonusPct = (fac.level - 1) * 12 + (fac.goldenSkin ? 25 : 0);
    let wearMult = Math.max(0.45, 1 - (fac.level - 1) * 0.08);

    // Active combo bonuses
    for (const cid of fac.activeComboIds) {
      const c = COMBO_MAP[cid];
      if (c) {
        popBonusPct += c.popularityBonus;
        revBonusPct += c.revenueBonus;
      }
    }

    // Nearby decor / repair workshop auras
    for (const other of this.state.facilities) {
      if (other.uid === fac.uid || other.broken) continue;
      const odef = FACILITY_MAP[other.defId];
      if (odef.appealRadius > 0) {
        const dist = Math.hypot(other.x - fac.x, other.y - fac.y);
        if (dist <= odef.appealRadius) {
          if (odef.appealBonus > 0) {
            popBonusPct += odef.appealBonus;
          }
          if (odef.isRepairStation) {
            wearMult *= 0.65;
          }
        }
      }
    }

    const popularity = Math.round(def.popularity * (1 + popBonusPct / 100));
    const revenueMultiplier = 1 + revBonusPct / 100;
    return { popularity, revenueMultiplier, wearMultiplier: Math.max(0.35, wearMult) };
  }

  // --- STAFF MANAGEMENT ---
  public hireStaff(candidateId: string): { ok: boolean; error?: string } {
    const tierDef = REPUTATION_TIERS[this.state.tier];
    if (this.state.staff.length >= tierDef.maxStaff) {
      audioEngine.playSfx('error');
      return { ok: false, error: `Staff limit (${tierDef.maxStaff}) reached for ${tierDef.name}.` };
    }
    const idx = this.state.staffCandidates.findIndex((c) => c.id === candidateId);
    if (idx === -1) return { ok: false, error: 'Candidate unavailable.' };
    const cand = this.state.staffCandidates[idx];
    if (this.state.cash < cand.hireCost) {
      audioEngine.playSfx('error');
      return { ok: false, error: `Need $${cand.hireCost} hiring bonus.` };
    }

    this.state.cash -= cand.hireCost;
    this.state.todayFinance.salaryExpense += cand.hireCost;
    this.recomputeTodayNet();
    this.state.staffCandidates.splice(idx, 1);

    const member: StaffMember = {
      uid: makeUid('staff'),
      name: cand.name,
      role: cand.role,
      dailySalary: cand.dailySalary,
      hireCost: cand.hireCost,
      speed: cand.speed,
      skill: cand.skill,
      charm: cand.charm,
      level: 1,
      xp: 0,
      x: ENTRANCE_TILE.x + (this.rand() - 0.5) * 2,
      y: ENTRANCE_TILE.y - 2,
      path: [],
      state: 'idle',
      targetFacilityUid: null,
      workTimer: 0,
      facing: 'nw',
      animPhase: 0,
      color: cand.color,
    };

    this.state.staff.push(member);
    audioEngine.playSfx('build');
    this.pushNotification('New Staff Hired', `${member.name} joined as ${member.role}.`, 'success');
    if (this.state.tutorialStep === 2) {
      this.state.tutorialStep = 3;
    }
    this.checkAchievementsAndTiers();
    this.emit();
    return { ok: true };
  }

  public trainStaff(uid: string): { ok: boolean; error?: string } {
    const s = this.state.staff.find((m) => m.uid === uid);
    if (!s) return { ok: false, error: 'Staff not found.' };
    if (s.level >= 5) return { ok: false, error: 'Already Max Level 5.' };
    const cost = 90 * s.level;
    if (this.state.cash < cost) {
      audioEngine.playSfx('error');
      return { ok: false, error: `Need $${cost} to train.` };
    }
    this.state.cash -= cost;
    this.state.todayFinance.salaryExpense += cost;
    this.recomputeTodayNet();
    s.level += 1;
    s.speed = Math.min(10, s.speed + 1);
    s.skill = Math.min(10, s.skill + 1);
    s.charm = Math.min(10, s.charm + 1);
    audioEngine.playSfx('combo');
    this.addPopup(s.x, s.y, `LV.${s.level}!`, '#38bdf8');
    this.emit();
    return { ok: true };
  }

  public fireStaff(uid: string): void {
    const idx = this.state.staff.findIndex((m) => m.uid === uid);
    if (idx === -1) return;
    const removed = this.state.staff[idx];
    this.state.staff.splice(idx, 1);
    this.pushNotification('Staff Departed', `${removed.name} left the arcade team.`, 'info');
    this.emit();
  }

  public refreshStaffCandidates(): void {
    const cost = 35;
    if (this.state.cash < cost) {
      audioEngine.playSfx('error');
      return;
    }
    this.state.cash -= cost;
    const res = generateStaffCandidates(this.state.tier, this.state.seededRngState);
    this.state.staffCandidates = res.candidates;
    this.state.seededRngState = res.nextSeed;
    audioEngine.playSfx('click');
    this.emit();
  }

  // --- MINIGAME COMPLETION & BOUNDED REWARDS ---
  public recordMinigameResult(
    minigameId: MinigameId,
    score: number,
    facilityUid?: string,
    tournamentId?: string
  ): {
    isNewRecord: boolean;
    cashReward: number;
    repReward: number;
    cabinetBonusAdded: number;
    tournamentResult?: TournamentRecord;
  } {
    const cleanScore = Math.max(0, Math.round(score));
    this.state.playerMinigamePlays += 1;

    // Update persistent leaderboard
    const board = this.state.highScores[minigameId] || [];
    const prevTop = board.length > 0 ? board[0].score : 0;
    const isNewRecord = cleanScore > prevTop && cleanScore > 0;
    if (cleanScore > 0) {
      board.push({
        minigameId,
        holderName: 'YOU (Owner)',
        isPlayer: true,
        score: cleanScore,
        day: this.state.day,
      });
      board.sort((a, b) => b.score - a.score);
      this.state.highScores[minigameId] = board.slice(0, 8);
    }

    // Bounded management rewards (optional & capped so management stays balanced)
    const cashReward = Math.min(120, Math.round(cleanScore / 45));
    const repReward = Math.min(24, Math.round(cleanScore / 200)) + (isNewRecord ? 10 : 0);
    let cabinetBonusAdded = 0;

    if (cashReward > 0) {
      this.state.cash += cashReward;
      this.state.todayFinance.machineIncome += cashReward;
      this.recomputeTodayNet();
    }
    if (repReward > 0) {
      this.addReputation(repReward);
    }

    if (facilityUid) {
      const fac = this.state.facilities.find((f) => f.uid === facilityUid);
      if (fac && cleanScore >= 300) {
        const gain = Math.min(6, Math.max(1, Math.floor(cleanScore / 600)));
        const nextBonus = Math.min(30, fac.reputationBonus + gain);
        cabinetBonusAdded = nextBonus - fac.reputationBonus;
        fac.reputationBonus = nextBonus;
        if (cabinetBonusAdded > 0) {
          this.addPopup(fac.x + 0.5, fac.y + 0.5, `+${cabinetBonusAdded}% HYPE`, '#38bdf8');
        }
      }
    }

    if (this.state.tutorialStep === 3) {
      this.state.tutorialStep = 4;
    }

    let tournamentResult: TournamentRecord | undefined;
    if (tournamentId) {
      tournamentResult = this.resolveTournament(tournamentId, true, cleanScore) || undefined;
    } else if (isNewRecord) {
      this.pushNotification(
        `New ${MINIGAME_META[minigameId].title} Record!`,
        `You set a floor record of ${cleanScore.toLocaleString()} pts (+$${cashReward}, +${repReward} Rep).`,
        'trophy'
      );
    }

    this.checkAchievementsAndTiers();
    saveAutosave(this.state);
    this.emit();
    return { isNewRecord, cashReward, repReward, cabinetBonusAdded, tournamentResult };
  }

  // --- TOURNAMENTS ---
  public canStartTournament(tournamentId: string): { ok: boolean; reason?: string } {
    const def = TOURNAMENTS.find((t) => t.id === tournamentId);
    if (!def) return { ok: false, reason: 'Tournament not found' };
    if (def.unlockTier > this.state.tier) {
      return { ok: false, reason: `Requires ${REPUTATION_TIERS[def.unlockTier].name}` };
    }
    const nextDay = this.state.tournamentCooldowns[tournamentId] || 1;
    if (this.state.day < nextDay) {
      return { ok: false, reason: `Available again on Day ${nextDay}` };
    }
    const hasMachine = this.state.facilities.some(
      (f) => f.defId === def.rewardFacilityId && !f.broken
    );
    if (!hasMachine) {
      const mName = FACILITY_MAP[def.rewardFacilityId]?.name || 'matching cabinet';
      return { ok: false, reason: `Place a working ${mName} first` };
    }
    if (this.state.cash < def.entryFee) {
      return { ok: false, reason: `Need $${def.entryFee} hosting budget` };
    }
    return { ok: true };
  }

  public resolveTournament(
    tournamentId: string,
    playerEntered: boolean,
    playerScore?: number
  ): TournamentRecord | null {
    const def = TOURNAMENTS.find((t) => t.id === tournamentId);
    if (!def) return null;
    if (!playerEntered) {
      const check = this.canStartTournament(tournamentId);
      if (!check.ok) {
        audioEngine.playSfx('error');
        return null;
      }
    }

    // Deduct hosting budget
    this.state.cash = Math.max(0, this.state.cash - def.entryFee);
    this.state.todayFinance.upkeepExpense += def.entryFee;
    this.state.tournamentCooldowns[tournamentId] = this.state.day + def.cooldownDays;

    // Pick 5 recurring NPC competitors using seeded randomness
    const pool = Object.values(this.state.customerProfiles).filter(
      (p) => p.unlockTier <= this.state.tier + 1
    );
    const shuffled = [...pool].sort((a, b) => {
      const bonusA = a.favoriteMinigame === def.minigameId ? 25 : 0;
      const bonusB = b.favoriteMinigame === def.minigameId ? 25 : 0;
      return b.skill + bonusB - (a.skill + bonusA) + (this.rand() - 0.5) * 40;
    });
    const competitors = shuffled.slice(0, playerEntered ? 4 : 5);

    const standings: TournamentStanding[] = competitors.map((npc) => {
      const favBoost = npc.favoriteMinigame === def.minigameId ? 1.16 : 0.96;
      const variance = 0.78 + this.rand() * 0.44;
      const baseScale = 14 + def.difficulty * 9;
      const score = Math.round(npc.skill * baseScale * favBoost * variance);
      // Record NPC personal best if higher
      const prevBest = npc.personalBest[def.minigameId] || 0;
      if (score > prevBest) {
        npc.personalBest[def.minigameId] = score;
      }
      return {
        name: npc.name,
        isPlayer: false,
        skill: npc.skill,
        score,
        rank: 0,
      };
    });

    if (playerEntered) {
      standings.push({
        name: 'YOU (Owner)',
        isPlayer: true,
        skill: 85,
        score: Math.max(0, Math.round(playerScore || 0)),
        rank: 0,
      });
    }

    standings.sort((a, b) => b.score - a.score);
    standings.forEach((s, idx) => {
      s.rank = idx + 1;
    });

    // Check if an Esports Arena Stage exists for +40% tournament reward boost
    const hasArena = this.state.facilities.some(
      (f) => FACILITY_MAP[f.defId]?.isTournamentVenue && !f.broken
    );
    const stageMult = hasArena ? 1.4 : 1.0;

    let prizeEarned = Math.round(def.prizeCash * 0.55 * stageMult); // Host crowd ticket revenue
    let repEarned = Math.round(def.prizeRep * 0.65 * stageMult);
    const playerStanding = standings.find((s) => s.isPlayer);

    if (playerStanding) {
      if (playerStanding.rank === 1) {
        prizeEarned = Math.round(def.prizeCash * stageMult);
        repEarned = Math.round(def.prizeRep * stageMult);
        if (!this.state.trophies.includes(def.name)) {
          this.state.trophies.push(def.name);
        }
        if (!this.state.goldenCabinetIds.includes(def.rewardFacilityId)) {
          this.state.goldenCabinetIds.push(def.rewardFacilityId);
          for (const f of this.state.facilities) {
            if (f.defId === def.rewardFacilityId) {
              f.goldenSkin = true;
            }
          }
          this.pushNotification(
            'Golden Cabinet Unlocked!',
            `Winning ${def.name} unlocked the Golden Collector Skin for ${FACILITY_MAP[def.rewardFacilityId]?.name} (+25% revenue)!`,
            'trophy'
          );
        }
      } else if (playerStanding.rank === 2) {
        prizeEarned = Math.round(def.prizeCash * 0.78 * stageMult);
        repEarned = Math.round(def.prizeRep * 0.85 * stageMult);
      }
    } else {
      // Hosting-only still awards a Host Trophy on first run
      const hostTrophy = `${def.name} Host`;
      if (!this.state.trophies.includes(hostTrophy)) {
        this.state.trophies.push(hostTrophy);
      }
    }

    this.state.cash += prizeEarned;
    this.state.todayFinance.tournamentIncome += prizeEarned;
    this.recomputeTodayNet();
    this.addReputation(repEarned);

    // Trigger post-tournament publicity surge!
    this.state.specialEvent = {
      name: `${def.name} Publicity Buzz`,
      description: 'Spectators & competitors are flooding the floor!',
      remainingSeconds: 45,
      visitorMultiplier: 1.5,
      revenueMultiplier: 1.2,
    };

    const record: TournamentRecord = {
      id: makeUid('trec'),
      tournamentId: def.id,
      name: def.name,
      minigameId: def.minigameId,
      day: this.state.day,
      standings,
      playerEntered,
      winnerName: standings[0]?.name || 'Champion',
      prizeEarned,
      repEarned,
    };

    this.state.tournamentHistory.unshift(record);
    this.state.tournamentHistory = this.state.tournamentHistory.slice(0, 20);

    audioEngine.playSfx('fanfare');
    this.pushNotification(
      `${def.name} Complete`,
      `Winner: ${record.winnerName} (${standings[0]?.score.toLocaleString()} pts). Earned +$${prizeEarned} & +${repEarned} Rep!`,
      'trophy'
    );
    this.checkAchievementsAndTiers();
    saveAutosave(this.state);
    this.emit();
    return record;
  }

  // --- SIMULATION STEP ---
  public step(realDt: number): void {
    // Update floating popups even when paused at low speed, freeze only when modal paused
    if (this.isPausedByModal) return;

    // Advance floating popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].age += realDt;
      if (this.popups[i].age >= this.popups[i].duration) {
        this.popups.splice(i, 1);
      }
    }

    if (this.state.speed === 0) return;

    const dt = Math.min(realDt, 0.1) * this.state.speed;
    this.state.totalPlaySeconds += dt;

    // Special event countdown
    if (this.state.specialEvent) {
      this.state.specialEvent.remainingSeconds -= dt;
      if (this.state.specialEvent.remainingSeconds <= 0) {
        this.state.specialEvent = null;
      }
    }

    // Time of day progression
    this.state.timeOfDay += dt / DAY_DURATION_SECONDS;
    if (this.state.timeOfDay >= 1.0) {
      this.state.timeOfDay -= 1.0;
      this.endOfDayRollover();
    }

    // Spawn customers up to tier & 30-agent cap
    this.spawnCooldown -= dt;
    if (this.spawnCooldown <= 0) {
      const tierDef = REPUTATION_TIERS[this.state.tier];
      const promoterBonus = this.state.staff.filter((s) => s.role === 'promoter').length * 2;
      const eventMult = this.state.specialEvent ? this.state.specialEvent.visitorMultiplier : 1;
      const eveningBoost = this.state.timeOfDay >= 0.55 && this.state.timeOfDay <= 0.92 ? 1.25 : 1.0;
      const targetMax = Math.min(
        MAX_TOTAL_AGENTS - this.state.staff.length,
        Math.round((tierDef.maxVisitors + promoterBonus) * eventMult)
      );
      const workingMachines = this.state.facilities.filter((f) => {
        const d = FACILITY_MAP[f.defId];
        return !f.broken && d.capacity > 0;
      }).length;

      if (this.state.customers.length < targetMax && workingMachines > 0) {
        // Price resistance check on admission fee
        const fairAdmission = tierDef.baseAdmission + Math.floor(workingMachines * 0.7);
        const overcharge = Math.max(0, this.state.admissionFee - fairAdmission);
        const acceptProb = Math.max(0.15, 1 - overcharge * 0.14);
        if (this.rand() < acceptProb) {
          this.spawnCustomer();
        }
      }
      const baseInterval = Math.max(1.8, 5.2 - this.state.tier * 0.65 - workingMachines * 0.12);
      this.spawnCooldown = baseInterval / (eventMult * eveningBoost);
    }

    // Update all customers
    this.updateCustomers(dt);

    // Update all staff
    this.updateStaff(dt);

    // Slowly update arcade satisfaction rolling average
    if (this.state.customers.length > 0) {
      const avgMood =
        this.state.customers.reduce((acc, c) => acc + c.mood, 0) / this.state.customers.length;
      this.state.satisfaction = Math.round(this.state.satisfaction * 0.97 + avgMood * 0.03);
    }

    // Throttle React HUD sync to ~5Hz during active simulation
    this.uiNotifyAccum += realDt;
    if (this.uiNotifyAccum >= 0.22) {
      this.uiNotifyAccum = 0;
      this.emit();
    }
  }

  private endOfDayRollover(): void {
    // Charge daily upkeep & staff salaries
    let totalUpkeep = 0;
    for (const f of this.state.facilities) {
      totalUpkeep += FACILITY_MAP[f.defId]?.dailyUpkeep || 0;
    }
    let totalSalaries = 0;
    for (const s of this.state.staff) {
      totalSalaries += s.dailySalary;
    }

    this.state.cash -= totalUpkeep + totalSalaries;
    this.state.todayFinance.upkeepExpense += totalUpkeep;
    this.state.todayFinance.salaryExpense += totalSalaries;
    this.recomputeTodayNet();

    // Bailout safety cushion in Tier 0 so player never soft-locks early
    if (this.state.cash < 40 && this.state.tier === 0) {
      const grant = 120;
      this.state.cash += grant;
      this.pushNotification(
        'Neighborhood Revitalization Grant',
        `Local fans chipped in $${grant} to keep the lights glowing!`,
        'info'
      );
    }

    this.state.finances.unshift({ ...this.state.todayFinance });
    this.state.finances = this.state.finances.slice(0, 30);

    const net = this.state.todayFinance.net;
    this.pushNotification(
      `Day ${this.state.day} Summary`,
      `Net ${net >= 0 ? '+' : '-'}$${Math.abs(Math.round(net))} · ${this.state.todayFinance.visitors} visitors · Upkeep $${totalUpkeep + totalSalaries}`,
      net >= 0 ? 'success' : 'warning'
    );

    this.state.day += 1;
    this.state.todayFinance = emptyFinance(this.state.day);

    // Refresh candidate pool every 3 days
    if (this.state.day % 3 === 0) {
      const res = generateStaffCandidates(this.state.tier, this.state.seededRngState);
      this.state.staffCandidates = res.candidates;
      this.state.seededRngState = res.nextSeed;
    }

    // Occasional special event on day start
    if (!this.state.specialEvent && this.state.day >= 2 && this.rand() < 0.28) {
      const events = [
        {
          name: 'Retro Night Rush',
          description: 'Neighborhood regulars flock in for glowing cabinet streaks!',
          remainingSeconds: 50,
          visitorMultiplier: 1.4,
          revenueMultiplier: 1.15,
        },
        {
          name: 'After-School Wave',
          description: 'Students arrive with fresh allowance money!',
          remainingSeconds: 45,
          visitorMultiplier: 1.35,
          revenueMultiplier: 1.1,
        },
        {
          name: 'High-Score Fever',
          description: 'Competitive players pay extra to chase the top leaderboard!',
          remainingSeconds: 50,
          visitorMultiplier: 1.25,
          revenueMultiplier: 1.25,
        },
      ];
      const ev = events[Math.floor(this.rand() * events.length)];
      this.state.specialEvent = ev;
      this.pushNotification(`Special Event: ${ev.name}`, ev.description, 'info');
    }

    this.checkAchievementsAndTiers();
    saveAutosave(this.state);
    this.emit();
  }

  private spawnCustomer(startX?: number, startY?: number): void {
    const activeProfileIds = new Set(this.state.customers.map((c) => c.profileId));
    const eligible = Object.values(this.state.customerProfiles).filter(
      (p) => p.unlockTier <= this.state.tier && !activeProfileIds.has(p.id)
    );
    if (eligible.length === 0) return;

    // Weight by loyalty so recurring regulars visit frequently
    const chosen = eligible[Math.floor(this.rand() * eligible.length)];
    chosen.visits += 1;

    // Pay admission fee upon entry
    const adm = this.state.admissionFee;
    const budget = Math.round(chosen.baseBudget * (1 + this.state.tier * 0.22 + chosen.loyalty * 0.004));
    const actualAdm = Math.min(adm, Math.max(0, budget - 6));

    if (actualAdm > 0) {
      this.state.cash += actualAdm;
      this.state.todayFinance.admissionIncome += actualAdm;
      this.recomputeTodayNet();
      chosen.lifetimeSpent += actualAdm;
      this.addPopup(ENTRANCE_TILE.x + 0.5, ENTRANCE_TILE.y - 0.5, `+$${actualAdm}`, '#34d399');
    }
    this.state.todayFinance.visitors += 1;

    const sx = startX ?? ENTRANCE_TILE.x + (this.rand() > 0.5 ? 1 : 0);
    const sy = startY ?? ENTRANCE_TILE.y;

    const cust: ActiveCustomer = {
      uid: makeUid('c'),
      profileId: chosen.id,
      name: chosen.name,
      x: sx,
      y: sy,
      targetX: sx,
      targetY: sy - 2,
      path: [],
      state: 'walking',
      targetFacilityUid: null,
      playTimer: 0,
      queueWaitTimer: 0,
      cash: Math.max(8, budget - actualAdm),
      mood: 76 + Math.min(18, Math.floor(chosen.loyalty / 5)),
      hunger: 20 + Math.floor(this.rand() * 35),
      energy: 82 + Math.floor(this.rand() * 18),
      ridesCompleted: 0,
      facing: 'nw',
      animPhase: this.rand() * 6.28,
    };

    // Host welcome bonus
    if (this.state.staff.some((s) => s.role === 'host')) {
      cust.mood = Math.min(100, cust.mood + 10);
      cust.emote = { kind: 'heart', timer: 1.5 };
    }

    this.state.customers.push(cust);
    this.assignNextDestination(cust);
  }

  private assignNextDestination(cust: ActiveCustomer): void {
    const profile = this.state.customerProfiles[cust.profileId];
    // Leave if broke, exhausted, angry, or already had a full visit
    if (
      cust.cash < 3 ||
      cust.energy < 14 ||
      cust.mood < 22 ||
      cust.ridesCompleted >= 4 + Math.floor(this.state.tier * 1.1)
    ) {
      this.sendCustomerToExit(cust);
      return;
    }

    let bestFac: PlacedFacility | null = null;
    let bestScore = -999;

    for (const fac of this.state.facilities) {
      const def = FACILITY_MAP[fac.defId];
      if (fac.broken || def.capacity <= 0) continue;
      if (fac.price > cust.cash) continue;
      if (fac.queue.length >= def.maxQueue && fac.activeUsers.length >= def.capacity) continue;

      const stats = this.getEffectiveFacilityStats(fac);
      let score = stats.popularity;

      // Category preference
      if (profile && profile.favoriteCategories.includes(def.category)) {
        score += 30;
      }
      if (profile && def.minigameId && profile.favoriteMinigame === def.minigameId) {
        score += 24;
      }

      // Hunger & energy urgency
      if (cust.hunger > 62 && def.satisfiesHunger) {
        score += 55;
      }
      if (cust.energy < 42 && def.restoresEnergy) {
        score += 48;
      }

      // Price fairness
      const priceDiff = fac.price - def.defaultPrice * (1 + (fac.level - 1) * 0.15);
      if (priceDiff > 0) {
        score -= priceDiff * 6;
      }

      // Queue penalty so customers spread out naturally
      score -= fac.queue.length * 14;
      if (fac.activeUsers.length < def.capacity) score += 16;

      // Condition penalty
      if (fac.condition < 40) score -= 18;

      // Small variety noise
      score += this.rand() * 24;

      if (score > bestScore) {
        bestScore = score;
        bestFac = fac;
      }
    }

    if (!bestFac || bestScore < 5) {
      this.sendCustomerToExit(cust);
      return;
    }

    cust.targetFacilityUid = bestFac.uid;
    const standTile = getQueueTileForFacility(bestFac, this.occupiedCache);
    cust.path = this.findPath(Math.round(cust.x), Math.round(cust.y), standTile.x, standTile.y);
    cust.state = 'walking';
  }

  private sendCustomerToExit(cust: ActiveCustomer): void {
    cust.targetFacilityUid = null;
    cust.state = 'leaving';
    cust.path = this.findPath(
      Math.round(cust.x),
      Math.round(cust.y),
      ENTRANCE_TILE.x,
      ENTRANCE_TILE.y
    );
  }

  private updateCustomers(dt: number): void {
    const moveSpeed = 2.45;
    for (let i = this.state.customers.length - 1; i >= 0; i--) {
      const c = this.state.customers[i];
      c.animPhase += dt * 7;
      if (c.emote) {
        c.emote.timer -= dt;
        if (c.emote.timer <= 0) c.emote = undefined;
      }

      if (c.state === 'walking' || c.state === 'leaving') {
        const reached = this.moveAgentAlongPath(c, moveSpeed * dt);
        if (reached) {
          if (c.state === 'leaving') {
            // Update loyalty based on final mood
            const prof = this.state.customerProfiles[c.profileId];
            if (prof) {
              const delta = c.mood >= 72 ? 4 : c.mood >= 50 ? 1 : -3;
              prof.loyalty = Math.max(0, Math.min(100, prof.loyalty + delta));
              if (c.mood >= 78 && prof.archetype === 'Arcade Critic') {
                this.addReputation(12);
                this.pushNotification(
                  `${prof.name}'s Rave Review`,
                  `Critic left thrilled! (+12 Reputation)`,
                  'success'
                );
              }
            }
            this.state.customers.splice(i, 1);
            continue;
          }

          // Arrived at target facility
          const fac = this.state.facilities.find((f) => f.uid === c.targetFacilityUid);
          if (!fac || fac.broken) {
            c.mood = Math.max(0, c.mood - 6);
            this.assignNextDestination(c);
            continue;
          }
          const def = FACILITY_MAP[fac.defId];
          if (fac.activeUsers.length < def.capacity) {
            this.beginUsingFacility(c, fac);
          } else if (fac.queue.length < def.maxQueue) {
            if (!fac.queue.includes(c.uid)) fac.queue.push(c.uid);
            c.state = 'queuing';
            c.queueWaitTimer = 0;
          } else {
            c.mood = Math.max(0, c.mood - 5);
            c.emote = { kind: 'angry', timer: 1.4 };
            this.assignNextDestination(c);
          }
        }
      } else if (c.state === 'queuing') {
        const fac = this.state.facilities.find((f) => f.uid === c.targetFacilityUid);
        if (!fac || fac.broken) {
          c.state = 'walking';
          this.assignNextDestination(c);
          continue;
        }
        const def = FACILITY_MAP[fac.defId];
        const qIndex = fac.queue.indexOf(c.uid);
        if (qIndex === -1) {
          this.assignNextDestination(c);
          continue;
        }

        // Smoothly stand in visible ordered queue formation
        const frontTile = getQueueTileForFacility(fac, this.occupiedCache);
        const qx = Math.max(1, Math.min(GRID_SIZE - 2, frontTile.x + (qIndex % 2 === 0 ? 0 : 0.42)));
        const qy = Math.max(1, Math.min(GRID_SIZE - 2, frontTile.y + qIndex * 0.42));
        c.x += (qx - c.x) * Math.min(1, dt * 6);
        c.y += (qy - c.y) * Math.min(1, dt * 6);

        // If a spot opens and we're first in line, start playing!
        if (qIndex === 0 && fac.activeUsers.length < def.capacity) {
          fac.queue.shift();
          this.beginUsingFacility(c, fac);
          continue;
        }

        c.queueWaitTimer += dt;
        const prof = this.state.customerProfiles[c.profileId];
        const patienceSec = 10 + (prof?.patience || 60) * 0.16;
        if (c.queueWaitTimer > patienceSec) {
          fac.queue.splice(qIndex, 1);
          c.mood = Math.max(0, c.mood - 12);
          c.emote = { kind: 'angry', timer: 1.8 };
          this.assignNextDestination(c);
        }
      } else if (c.state === 'playing') {
        const fac = this.state.facilities.find((f) => f.uid === c.targetFacilityUid);
        if (!fac || fac.broken) {
          if (fac) {
            fac.activeUsers = fac.activeUsers.filter((id) => id !== c.uid);
          }
          c.mood = Math.max(0, c.mood - 10);
          c.emote = { kind: 'angry', timer: 1.5 };
          this.assignNextDestination(c);
          continue;
        }

        c.playTimer -= dt;
        if (c.playTimer <= 0) {
          this.finishUsingFacility(c, fac);
        }
      }
    }
  }

  private beginUsingFacility(c: ActiveCustomer, fac: PlacedFacility): void {
    const def = FACILITY_MAP[fac.defId];
    const stats = this.getEffectiveFacilityStats(fac);
    const eventRev = this.state.specialEvent ? this.state.specialEvent.revenueMultiplier : 1;
    const attendantTip = this.state.staff.some((s) => s.role === 'attendant') ? 1.08 : 1.0;

    const paid = Math.min(
      c.cash,
      Math.max(1, Math.round(fac.price * stats.revenueMultiplier * eventRev * attendantTip))
    );
    c.cash -= paid;
    this.state.cash += paid;
    fac.totalRevenue += paid;
    fac.totalPlays += 1;
    fac.lastPlayTime = this.state.totalPlaySeconds;

    if (def.category === 'food_lounge' && def.satisfiesHunger) {
      this.state.todayFinance.foodIncome += paid;
    } else {
      this.state.todayFinance.machineIncome += paid;
    }
    this.recomputeTodayNet();

    const prof = this.state.customerProfiles[c.profileId];
    if (prof) {
      prof.lifetimeSpent += paid;
    }

    fac.activeUsers.push(c.uid);
    c.state = 'playing';
    c.playTimer = def.playDuration * (0.85 + this.rand() * 0.3);

    // Position right in front of the machine facing it
    const stand = getQueueTileForFacility(fac, this.occupiedCache);
    const slotOffset = (fac.activeUsers.length - 1) * 0.32 - 0.12;
    c.x = stand.x + slotOffset;
    c.y = stand.y - 0.15;
    c.facing = stand.y > fac.y ? 'nw' : 'se';

    c.emote = {
      kind: def.satisfiesHunger ? 'snack' : def.minigameId === 'beat_pulse' ? 'music' : 'coin',
      timer: 1.3,
      text: `+$${paid}`,
    };
    this.addPopup(fac.x + 0.5, fac.y + 0.2, `+$${paid}`, '#fbbf24');
    if (this.rand() < 0.35) {
      audioEngine.playSfx('coin');
    }
  }

  private finishUsingFacility(c: ActiveCustomer, fac: PlacedFacility): void {
    const def = FACILITY_MAP[fac.defId];
    const stats = this.getEffectiveFacilityStats(fac);
    fac.activeUsers = fac.activeUsers.filter((id) => id !== c.uid);

    // Apply wear to machine
    fac.condition = Math.max(0, fac.condition - def.wearPerUse * stats.wearMultiplier);
    if (fac.condition <= 1) {
      fac.broken = true;
      fac.condition = 0;
      this.pushNotification(
        `${def.name} Needs Repair`,
        `Cabinet broke down from heavy play. Click it to repair or let a Technician fix it.`,
        'warning'
      );
    }

    // Update customer needs & mood
    c.ridesCompleted += 1;
    this.state.totalCustomersServed += 1;
    if (def.satisfiesHunger) {
      c.hunger = Math.max(0, c.hunger - def.satisfiesHunger);
    } else {
      c.hunger = Math.min(100, c.hunger + 16);
    }
    if (def.restoresEnergy) {
      c.energy = Math.min(100, c.energy + def.restoresEnergy);
    } else {
      c.energy = Math.max(0, c.energy - 14);
    }

    const moodGain = 6 + Math.min(10, Math.round(stats.popularity / 18));
    c.mood = Math.min(100, c.mood + moodGain);
    this.addReputation(1 + (fac.activeComboIds.length > 0 ? 1 : 0));

    // Skilled NPCs occasionally set personal bests or challenge the cabinet leaderboard
    const prof = this.state.customerProfiles[c.profileId];
    if (def.minigameId && prof && this.rand() < 0.22) {
      const npcScore = Math.round(prof.skill * (28 + fac.level * 5) * (0.75 + this.rand() * 0.5));
      const prevBest = prof.personalBest[def.minigameId] || 0;
      if (npcScore > prevBest) {
        prof.personalBest[def.minigameId] = npcScore;
        const board = this.state.highScores[def.minigameId];
        const prevTop = board.length > 0 ? board[0].score : 0;
        board.push({
          minigameId: def.minigameId,
          holderName: prof.name,
          isPlayer: false,
          score: npcScore,
          day: this.state.day,
        });
        board.sort((a, b) => b.score - a.score);
        this.state.highScores[def.minigameId] = board.slice(0, 8);
        if (npcScore > prevTop) {
          c.emote = { kind: 'trophy', timer: 2.0 };
          this.addPopup(fac.x + 0.5, fac.y, 'NEW RECORD!', '#f472b6');
        }
      }
    }

    this.checkAchievementsAndTiers();
    this.assignNextDestination(c);
  }

  private updateStaff(dt: number): void {
    for (const s of this.state.staff) {
      s.animPhase += dt * 7;
      const moveSpeed = 2.0 + s.speed * 0.24;

      if (s.state === 'working') {
        s.workTimer -= dt;
        if (s.workTimer <= 0) {
          const fac = this.state.facilities.find((f) => f.uid === s.targetFacilityUid);
          if (fac && s.role === 'technician') {
            fac.condition = 100;
            fac.broken = false;
            this.state.totalMachinesRepaired += 1;
            this.addPopup(fac.x + 0.5, fac.y + 0.2, 'FIXED!', '#34d399');
            audioEngine.playSfx('repair');
          } else if (fac && s.role === 'attendant') {
            // Soothe queued customers & clean glass
            for (const qid of fac.queue) {
              const cust = this.state.customers.find((c) => c.uid === qid);
              if (cust) {
                cust.mood = Math.min(100, cust.mood + 8);
                cust.queueWaitTimer = Math.max(0, cust.queueWaitTimer - 5);
              }
            }
            this.addPopup(s.x, s.y, 'TIDY +MOOD', '#38bdf8');
          } else if (s.role === 'host' || s.role === 'promoter') {
            this.addReputation(1);
          }

          // Staff XP gain & automatic level-up
          s.xp += 18;
          if (s.xp >= s.level * 100 && s.level < 5) {
            s.xp = 0;
            s.level += 1;
            s.speed = Math.min(10, s.speed + 1);
            s.skill = Math.min(10, s.skill + 1);
            this.addPopup(s.x, s.y, `${s.name} LV.${s.level}!`, '#fbbf24');
          }
          s.state = 'idle';
          s.targetFacilityUid = null;
        }
        continue;
      }

      if (s.state === 'walking') {
        const reached = this.moveAgentAlongPath(s, moveSpeed * dt);
        if (reached) {
          if (s.targetFacilityUid) {
            s.state = 'working';
            const hasWorkshop = this.state.facilities.some(
              (f) => FACILITY_MAP[f.defId]?.isRepairStation
            );
            const workBase = s.role === 'technician' ? (hasWorkshop ? 2.4 : 3.6) : 2.2;
            s.workTimer = Math.max(1.1, workBase - s.skill * 0.16);
          } else {
            s.state = 'idle';
          }
        }
        continue;
      }

      // Idle: pick next task based on role
      if (s.role === 'technician') {
        // Priority 1: broken machines; Priority 2: condition < 65%
        const damaged = [...this.state.facilities]
          .filter((f) => FACILITY_MAP[f.defId].wearPerUse > 0 && (f.broken || f.condition < 65))
          .sort((a, b) => (a.broken ? -100 : a.condition) - (b.broken ? -100 : b.condition));
        if (damaged.length > 0) {
          const target = damaged[0];
          const stand = getQueueTileForFacility(target, this.occupiedCache);
          s.targetFacilityUid = target.uid;
          s.path = this.findPath(Math.round(s.x), Math.round(s.y), stand.x, stand.y);
          s.state = 'walking';
          continue;
        }
      } else if (s.role === 'attendant') {
        const busy = [...this.state.facilities]
          .filter((f) => f.queue.length > 0)
          .sort((a, b) => b.queue.length - a.queue.length);
        if (busy.length > 0) {
          const target = busy[0];
          const stand = getQueueTileForFacility(target, this.occupiedCache);
          s.targetFacilityUid = target.uid;
          s.path = this.findPath(Math.round(s.x), Math.round(s.y), stand.x, stand.y);
          s.state = 'walking';
          continue;
        }
      }

      // Patrol around arcade floor
      if (this.rand() < 0.04) {
        const rx = 3 + Math.floor(this.rand() * (GRID_SIZE - 6));
        const ry = 3 + Math.floor(this.rand() * (GRID_SIZE - 6));
        if (!this.occupiedCache.has(`${rx},${ry}`)) {
          s.targetFacilityUid = null;
          s.path = this.findPath(Math.round(s.x), Math.round(s.y), rx, ry);
          s.state = 'walking';
        }
      }
    }
  }

  private moveAgentAlongPath(
    agent: { x: number; y: number; path: Array<{ x: number; y: number }>; facing: 'se' | 'sw' | 'ne' | 'nw' },
    stepDist: number
  ): boolean {
    if (agent.path.length === 0) return true;
    const next = agent.path[0];
    const dx = next.x - agent.x;
    const dy = next.y - agent.y;
    const dist = Math.hypot(dx, dy);

    if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) {
      if (dx >= 0 && dy >= 0) agent.facing = 'se';
      else if (dx < 0 && dy >= 0) agent.facing = 'sw';
      else if (dx >= 0 && dy < 0) agent.facing = 'ne';
      else agent.facing = 'nw';
    }

    if (dist <= stepDist) {
      agent.x = next.x;
      agent.y = next.y;
      agent.path.shift();
      return agent.path.length === 0;
    } else {
      agent.x += (dx / dist) * stepDist;
      agent.y += (dy / dist) * stepDist;
      return false;
    }
  }

  // Fast grid BFS pathfinder on 24x24 grid
  private findPath(
    sx: number,
    sy: number,
    gx: number,
    gy: number
  ): Array<{ x: number; y: number }> {
    const startX = Math.max(0, Math.min(GRID_SIZE - 1, sx));
    const startY = Math.max(0, Math.min(GRID_SIZE - 1, sy));
    const goalX = Math.max(0, Math.min(GRID_SIZE - 1, gx));
    const goalY = Math.max(0, Math.min(GRID_SIZE - 1, gy));
    if (startX === goalX && startY === goalY) return [];

    const startKey = startY * GRID_SIZE + startX;
    const goalKey = goalY * GRID_SIZE + goalX;
    const queue: number[] = [startKey];
    const cameFrom = new Int32Array(GRID_SIZE * GRID_SIZE).fill(-1);
    cameFrom[startKey] = startKey;

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    let head = 0;
    let found = false;
    while (head < queue.length) {
      const curr = queue[head++];
      if (curr === goalKey) {
        found = true;
        break;
      }
      const cx = curr % GRID_SIZE;
      const cy = (curr - cx) / GRID_SIZE;
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) continue;
        const nk = ny * GRID_SIZE + nx;
        if (cameFrom[nk] !== -1) continue;
        if (nk !== goalKey && this.occupiedCache.has(`${nx},${ny}`)) continue;
        cameFrom[nk] = curr;
        queue.push(nk);
      }
    }

    if (!found) {
      return [{ x: goalX, y: goalY }];
    }

    const path: Array<{ x: number; y: number }> = [];
    let cur = goalKey;
    while (cur !== startKey && cur !== -1) {
      const cx = cur % GRID_SIZE;
      const cy = (cur - cx) / GRID_SIZE;
      path.push({ x: cx, y: cy });
      cur = cameFrom[cur];
    }
    path.reverse();
    return path;
  }

  private addReputation(amount: number): void {
    this.state.reputation = Math.max(0, Math.round(this.state.reputation + amount));
  }

  private recomputeTodayNet(): void {
    const f = this.state.todayFinance;
    f.net =
      f.admissionIncome +
      f.machineIncome +
      f.foodIncome +
      f.tournamentIncome -
      f.upkeepExpense -
      f.salaryExpense -
      f.buildExpense;
  }

  public addPopup(x: number, y: number, text: string, color: string): void {
    this.popups.push({
      id: makeUid('pop'),
      x,
      y,
      text,
      color,
      age: 0,
      duration: 1.45,
    });
    if (this.popups.length > 40) {
      this.popups.shift();
    }
  }

  public pushNotification(
    title: string,
    body: string,
    kind: NotificationItem['kind'] = 'info'
  ): void {
    this.state.notifications.unshift({
      id: makeUid('notif'),
      day: this.state.day,
      title,
      body,
      kind,
      timestamp: Date.now(),
    });
    this.state.notifications = this.state.notifications.slice(0, 35);
  }

  public getObjectives(): ObjectiveItem[] {
    const s = this.state;
    const raw: Array<Omit<ObjectiveItem, 'completed'>> = [
      {
        id: 'obj_build_5',
        title: 'Expand the Arcade Floor',
        description: 'Have at least 5 facilities placed on your floor.',
        progress: Math.min(5, s.facilities.length),
        target: 5,
        rewardCash: 140,
        rewardRep: 25,
      },
      {
        id: 'obj_combo_1',
        title: 'Discover a Floor Combo',
        description: 'Place two compatible attractions side by side (e.g. Star Vanguard + Neon Breaker).',
        progress: Math.min(1, s.discoveredCombos.length),
        target: 1,
        rewardCash: 120,
        rewardRep: 25,
      },
      {
        id: 'obj_hire_1',
        title: 'Build Your Team',
        description: 'Hire your first staff member from the Staff panel.',
        progress: Math.min(1, s.staff.length),
        target: 1,
        rewardCash: 110,
        rewardRep: 20,
      },
      {
        id: 'obj_tier_1',
        title: 'Reach Neighborhood Favorite',
        description: 'Earn 110 Reputation to unlock Beat Pulse DX, Turbo Apex & Snack Bars.',
        progress: Math.min(110, s.reputation),
        target: 110,
        rewardCash: 250,
        rewardRep: 35,
      },
      {
        id: 'obj_tourney_1',
        title: 'Host an Arcade Tournament',
        description: 'Host or enter any competition from the Tournaments calendar.',
        progress: Math.min(1, s.tournamentHistory.length),
        target: 1,
        rewardCash: 220,
        rewardRep: 40,
      },
      {
        id: 'obj_combos_6',
        title: 'Synergy Specialist',
        description: 'Discover 6 different attraction combinations.',
        progress: Math.min(6, s.discoveredCombos.length),
        target: 6,
        rewardCash: 360,
        rewardRep: 65,
      },
      {
        id: 'obj_tier_3',
        title: 'Legendary Complex',
        description: 'Reach Tier 4 (920 Rep) to unlock Bowling, Theater & Esports Stage.',
        progress: Math.min(920, s.reputation),
        target: 920,
        rewardCash: 800,
        rewardRep: 90,
      },
      {
        id: 'obj_tier_4',
        title: 'Ascend to Eternal Arcade',
        description: 'Reach 1,750 Reputation and build the ultimate entertainment shrine.',
        progress: Math.min(1750, s.reputation),
        target: 1750,
        rewardCash: 2000,
        rewardRep: 150,
      },
    ];
    return raw.map((o) => ({
      ...o,
      completed: s.claimedObjectives.includes(o.id),
    }));
  }

  public claimObjective(id: string): boolean {
    const obj = this.getObjectives().find((o) => o.id === id);
    if (!obj || obj.completed || obj.progress < obj.target) return false;
    this.state.claimedObjectives.push(id);
    this.state.cash += obj.rewardCash;
    this.addReputation(obj.rewardRep);
    audioEngine.playSfx('combo');
    this.pushNotification(
      `Objective Claimed: ${obj.title}`,
      `Earned +$${obj.rewardCash} and +${obj.rewardRep} Reputation!`,
      'success'
    );
    this.checkAchievementsAndTiers();
    this.emit();
    return true;
  }

  public checkAchievementsAndTiers(): void {
    // Check Reputation Tier advancement
    let nextTier = this.state.tier;
    for (const t of REPUTATION_TIERS) {
      if (this.state.reputation >= t.repRequired) {
        nextTier = Math.max(nextTier, t.tier);
      }
    }
    if (nextTier > this.state.tier) {
      this.state.tier = nextTier;
      const td = REPUTATION_TIERS[nextTier];
      this.state.admissionFee = Math.max(this.state.admissionFee, td.baseAdmission);
      audioEngine.playSfx('tierUp');
      this.pushNotification(
        `Tier Up: ${td.name}!`,
        td.unlockSummary,
        'trophy'
      );
      if (this.state.tutorialStep < 5) {
        this.state.tutorialStep = 5;
      }
    }

    // Evaluate achievements
    const s = this.state;
    const playerGamesPlayedSet = new Set<MinigameId>();
    for (const [mg, list] of Object.entries(s.highScores) as Array<[MinigameId, HighScoreEntry[]]>) {
      if (list.some((e) => e.isPlayer)) playerGamesPlayedSet.add(mg);
    }

    const checks: Record<string, boolean> = {
      ach_first_build: s.facilities.length >= 4,
      ach_first_combo: s.discoveredCombos.length >= 1,
      ach_five_combos: s.discoveredCombos.length >= 5,
      ach_twelve_combos: s.discoveredCombos.length >= 12,
      ach_first_play: s.playerMinigamePlays >= 1,
      ach_all_six_played: playerGamesPlayedSet.size >= 6,
      ach_twenty_played: playerGamesPlayedSet.size >= 20,
      ach_first_staff: s.staff.length >= 1,
      ach_first_tourney: s.tournamentHistory.length >= 1,
      ach_tourney_win: s.goldenCabinetIds.length >= 1,
      ach_tier_1: s.tier >= 1,
      ach_tier_2: s.tier >= 2,
      ach_tier_3: s.tier >= 3,
      ach_tier_4: s.tier >= 4,
      ach_collector_10: s.collectedFacilityIds.length >= 10,
      ach_collector_20: s.collectedFacilityIds.length >= 20,
      ach_100_served: s.totalCustomersServed >= 100,
    };

    for (const ach of ACHIEVEMENTS) {
      if (!s.unlockedAchievements.includes(ach.id) && checks[ach.id]) {
        s.unlockedAchievements.push(ach.id);
        s.cash += ach.rewardCash;
        this.addReputation(ach.rewardRep);
        this.pushNotification(
          `Achievement: ${ach.name}`,
          `${ach.description} (+$${ach.rewardCash}, +${ach.rewardRep} Rep)`,
          'trophy'
        );
      }
    }
  }
}

export function formatTimeOfDay(t: number): string {
  // 0.0 = 8:00 AM, 1.0 = 12:00 AM (16-hour arcade day)
  const totalMinutes = Math.floor(t * 16 * 60) + 8 * 60;
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${m < 10 ? '0' : ''}${m} ${ampm}`;
}
