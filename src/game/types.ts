export type MinigameId =
  | 'star_vanguard'
  | 'neon_breaker'
  | 'pixel_chomp'
  | 'beat_pulse'
  | 'turbo_apex'
  | 'stack_matrix'
  | 'cyber_snake'
  | 'astro_drift'
  | 'sky_hopper'
  | 'missile_shield'
  | 'centi_blaster'
  | 'jetpack_dash'
  | 'rail_deadeye'
  | 'cosmic_pinball'
  | 'laser_hockey'
  | 'fighter_clash'
  | 'neon_bowling'
  | 'hoop_fever'
  | 'cyber_pong'
  | 'home_run_derby'
  | 'claw_crane_game'
  | 'mole_bop'
  | 'flappy_drone'
  | 'tower_climber'
  | 'barrel_climb'
  | 'bullet_dodge'
  | 'coop_brawler_game'
  | 'gem_cascade'
  | 'bubble_pop'
  | 'slide_2048'
  | 'memory_grid'
  | 'simon_synth'
  | 'mine_sweep'
  | 'pipe_flux'
  | 'highway_outrun'
  | 'lunar_lander'
  | 'tank_duel'
  | 'sub_hunter'
  | 'fishing_reel'
  | 'vr_holo_slice'
  | 'skyline_stacker'
  | 'warehouse_wizard'
  | 'moon_courier'
  | 'meteor_salvage'
  | 'garden_guardians'
  | 'sunset_fishing'
  | 'pocket_putt';

export type ControlScheme =
  | 'arrows_fire'
  | 'dpad'
  | 'paddle'
  | 'lanes4'
  | 'racer'
  | 'puzzle_drop'
  | 'pinball'
  | 'platform'
  | 'one_tap'
  | 'pointer';

export type FacilityCategory =
  | 'classic'
  | 'sim_rhythm'
  | 'pinball_prize'
  | 'food_lounge'
  | 'venues'
  | 'ops_decor';

export interface FacilityDef {
  id: string;
  name: string;
  shortName: string;
  category: FacilityCategory;
  description: string;
  width: number; // grid tiles in X
  height: number; // grid tiles in Y
  cost: number;
  dailyUpkeep: number;
  defaultPrice: number;
  minPrice: number;
  maxPrice: number;
  capacity: number; // simultaneous users
  maxQueue: number;
  playDuration: number; // in-game seconds per session
  popularity: number; // base attraction pull (1-100)
  appealRadius: number; // tile aura radius for decor/boosters
  appealBonus: number; // % popularity boost to nearby attractions
  wearPerUse: number; // condition lost per play
  unlockTier: number; // 0..4
  minigameId?: MinigameId;
  satisfiesHunger?: number;
  restoresEnergy?: number;
  isDecor?: boolean;
  isRepairStation?: boolean;
  isTournamentVenue?: boolean;
  palette: {
    primary: string;
    secondary: string;
    accent: string;
    screen: string;
  };
  spriteKind:
    | 'upright_shooter'
    | 'upright_breaker'
    | 'upright_maze'
    | 'upright_puzzle'
    | 'upright_fighter'
    | 'upright_coop'
    | 'rhythm_stage'
    | 'racing_rig'
    | 'lightgun_cab'
    | 'air_hockey'
    | 'pinball'
    | 'claw_crane'
    | 'gashapon'
    | 'ticket_desk'
    | 'console_sofa'
    | 'pc_pods'
    | 'snack_bar'
    | 'vending'
    | 'boba_bar'
    | 'bowling_lane'
    | 'mini_theater'
    | 'tournament_stage'
    | 'vr_pod'
    | 'repair_bench'
    | 'neon_palm'
    | 'trophy_case';
}

export interface PlacedFacility {
  uid: string;
  defId: string;
  x: number;
  y: number;
  rotation: 0 | 1; // 0 = default, 1 = flipped/swapped footprint
  price: number;
  level: number; // 1..5 upgrade level
  condition: number; // 0..100
  broken: boolean;
  totalRevenue: number;
  totalPlays: number;
  reputationBonus: number; // bounded bonus earned from player minigame performance
  goldenSkin: boolean; // unlocked via tournaments
  activeComboIds: string[];
  activeUsers: string[]; // customer uids currently using
  queue: string[]; // customer uids waiting in line
  lastPlayTime: number;
}

export interface ComboDef {
  id: string;
  name: string;
  facilityA: string;
  facilityB: string;
  description: string;
  popularityBonus: number; // % bonus
  revenueBonus: number; // % bonus
  discoveryRewardCash: number;
  discoveryRewardRep: number;
}

export type CustomerArchetype =
  | 'Retro Purist'
  | 'Rhythm Ace'
  | 'Speedrunner'
  | 'Casual Teen'
  | 'High Roller'
  | 'Prize Hunter'
  | 'Fighting Pro'
  | 'Cozy Gamer'
  | 'Arcade Critic';

export interface CustomerProfile {
  id: string;
  name: string;
  archetype: CustomerArchetype;
  favoriteCategories: FacilityCategory[];
  favoriteMinigame?: MinigameId;
  baseBudget: number;
  skill: number; // 10..98
  patience: number; // 20..95
  unlockTier: number;
  visits: number;
  lifetimeSpent: number;
  loyalty: number; // 0..100
  personalBest: Partial<Record<MinigameId, number>>;
  appearance: {
    skin: string;
    hair: string;
    shirt: string;
    pants: string;
    accent: string;
  };
  bio: string;
}

export type CustomerState =
  | 'entering'
  | 'walking'
  | 'queuing'
  | 'playing'
  | 'leaving';

export interface ActiveCustomer {
  uid: string;
  profileId: string;
  name: string;
  x: number; // continuous grid coords
  y: number;
  targetX: number;
  targetY: number;
  path: Array<{ x: number; y: number }>;
  state: CustomerState;
  targetFacilityUid: string | null;
  playTimer: number;
  queueWaitTimer: number;
  cash: number;
  mood: number; // 0..100
  hunger: number; // 0..100
  energy: number; // 0..100
  ridesCompleted: number;
  facing: 'se' | 'sw' | 'ne' | 'nw';
  animPhase: number;
  emote?: { kind: 'coin' | 'heart' | 'angry' | 'trophy' | 'music' | 'snack'; timer: number; text?: string };
}

export type StaffRole = 'technician' | 'attendant' | 'host' | 'promoter';

export interface StaffMember {
  uid: string;
  name: string;
  role: StaffRole;
  dailySalary: number;
  hireCost: number;
  speed: number; // 1..10
  skill: number; // 1..10
  charm: number; // 1..10
  level: number;
  xp: number;
  x: number;
  y: number;
  path: Array<{ x: number; y: number }>;
  state: 'idle' | 'walking' | 'working';
  targetFacilityUid: string | null;
  workTimer: number;
  facing: 'se' | 'sw' | 'ne' | 'nw';
  animPhase: number;
  color: string;
}

export interface StaffCandidate {
  id: string;
  name: string;
  role: StaffRole;
  dailySalary: number;
  hireCost: number;
  speed: number;
  skill: number;
  charm: number;
  bio: string;
  color: string;
}

export interface HighScoreEntry {
  minigameId: MinigameId;
  holderName: string;
  isPlayer: boolean;
  score: number;
  day: number;
}

export interface TournamentDef {
  id: string;
  name: string;
  minigameId: MinigameId;
  description: string;
  entryFee: number;
  prizeCash: number;
  prizeRep: number;
  unlockTier: number;
  cooldownDays: number;
  rewardFacilityId: string; // gets golden cabinet skin on 1st place
  difficulty: number; // 1..5
}

export interface TournamentStanding {
  name: string;
  isPlayer: boolean;
  skill: number;
  score: number;
  rank: number;
}

export interface TournamentRecord {
  id: string;
  tournamentId: string;
  name: string;
  minigameId: MinigameId;
  day: number;
  standings: TournamentStanding[];
  playerEntered: boolean;
  winnerName: string;
  prizeEarned: number;
  repEarned: number;
}

export interface DailyFinanceRecord {
  day: number;
  admissionIncome: number;
  machineIncome: number;
  foodIncome: number;
  tournamentIncome: number;
  upkeepExpense: number;
  salaryExpense: number;
  buildExpense: number;
  net: number;
  visitors: number;
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  rewardCash: number;
  rewardRep: number;
}

export interface ObjectiveItem {
  id: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  completed: boolean;
  rewardCash: number;
  rewardRep: number;
}

export interface FloatingPopup {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  duration: number;
}

export interface NotificationItem {
  id: string;
  day: number;
  title: string;
  body: string;
  kind: 'info' | 'success' | 'warning' | 'trophy';
  timestamp: number;
}

export interface AudioSettings {
  master: number; // 0..1
  music: number; // 0..1
  sfx: number; // 0..1
  ambience: number; // 0..1
  muted: boolean;
}

export interface TierDef {
  tier: number;
  name: string;
  repRequired: number;
  maxVisitors: number;
  maxStaff: number;
  baseAdmission: number;
  description: string;
  unlockSummary: string;
}

export interface GameState {
  version: number;
  arcadeName: string;
  day: number;
  timeOfDay: number; // 0..1 (0.0 = 8:00 AM, 0.5 = 4:00 PM, 0.75 = 8:00 PM, 1.0 = Midnight)
  totalPlaySeconds: number;
  cash: number;
  reputation: number;
  tier: number;
  admissionFee: number;
  satisfaction: number; // 0..100
  speed: 0 | 1 | 2 | 3;
  facilities: PlacedFacility[];
  customers: ActiveCustomer[];
  customerProfiles: Record<string, CustomerProfile>;
  staff: StaffMember[];
  staffCandidates: StaffCandidate[];
  discoveredCombos: string[];
  collectedFacilityIds: string[];
  goldenCabinetIds: string[];
  highScores: Record<MinigameId, HighScoreEntry[]>;
  tournamentCooldowns: Record<string, number>; // day when next available
  tournamentHistory: TournamentRecord[];
  trophies: string[];
  finances: DailyFinanceRecord[];
  todayFinance: DailyFinanceRecord;
  unlockedAchievements: string[];
  claimedObjectives: string[];
  notifications: NotificationItem[];
  tutorialStep: number; // 0..5, 6 = completed/dismissed
  tutorialDismissed: boolean;
  specialEvent: {
    name: string;
    description: string;
    remainingSeconds: number;
    visitorMultiplier: number;
    revenueMultiplier: number;
  } | null;
  playerMinigamePlays: number;
  totalCustomersServed: number;
  totalMachinesRepaired: number;
  seededRngState: number;
}

export interface SaveSlotMeta {
  slotId: string;
  arcadeName: string;
  day: number;
  cash: number;
  tierName: string;
  savedAt: number;
}
