import { MinigameId } from '../game/types';
import { BeatPulseDXGame } from './BeatPulseDX';
import { NeonBreakerGame } from './NeonBreaker';
import { PixelChompGame } from './PixelChomp';
import { StackMatrixGame } from './StackMatrix';
import { StarVanguardGame } from './StarVanguard';
import { TurboApexGame } from './TurboApex';
import {
  AstroDriftGame,
  CentiBlasterGame,
  CyberSnakeGame,
  JetpackDashGame,
  MissileShieldGame,
  RailDeadeyeGame,
  SkyHopperGame,
} from './packAction';
import {
  BubblePopGame,
  GemCascadeGame,
  MemoryGridGame,
  MineSweepGame,
  PipeFluxGame,
  SimonSynthGame,
  Slide2048Game,
} from './packPuzzle';
import {
  BarrelClimbGame,
  BulletDodgeGame,
  ClawCraneGame,
  CoopBrawlerGame,
  FlappyDroneGame,
  MoleBopGame,
  TowerClimberGame,
} from './packReflex';
import {
  FishingReelGame,
  HighwayOutrunGame,
  LunarLanderGame,
  SubHunterGame,
  TankDuelGame,
  VrHoloSliceGame,
} from './packSpecialty';
import {
  CosmicPinballGame,
  CyberPongGame,
  FighterClashGame,
  HomeRunDerbyGame,
  HoopFeverGame,
  LaserHockeyGame,
  NeonBowlingGame,
} from './packSports';
import { MicrogameEngine } from './types';
import { SkylineStackerGame, WarehouseWizardGame, MoonCourierGame, MeteorSalvageGame, GardenGuardiansGame, SunsetFishingGame, PocketPuttGame } from './packPlatinum';

export function createMicrogameInstance(id: MinigameId): MicrogameEngine {
  switch (id) {
    // Original 6
    case 'star_vanguard':
      return new StarVanguardGame();
    case 'neon_breaker':
      return new NeonBreakerGame();
    case 'pixel_chomp':
      return new PixelChompGame();
    case 'beat_pulse':
      return new BeatPulseDXGame();
    case 'turbo_apex':
      return new TurboApexGame();
    case 'stack_matrix':
      return new StackMatrixGame();

    // Pack 1: Action & Shooters (7)
    case 'cyber_snake':
      return new CyberSnakeGame();
    case 'astro_drift':
      return new AstroDriftGame();
    case 'sky_hopper':
      return new SkyHopperGame();
    case 'missile_shield':
      return new MissileShieldGame();
    case 'centi_blaster':
      return new CentiBlasterGame();
    case 'jetpack_dash':
      return new JetpackDashGame();
    case 'rail_deadeye':
      return new RailDeadeyeGame();

    // Pack 2: Sports & Fighting (7)
    case 'cosmic_pinball':
      return new CosmicPinballGame();
    case 'laser_hockey':
      return new LaserHockeyGame();
    case 'fighter_clash':
      return new FighterClashGame();
    case 'neon_bowling':
      return new NeonBowlingGame();
    case 'hoop_fever':
      return new HoopFeverGame();
    case 'cyber_pong':
      return new CyberPongGame();
    case 'home_run_derby':
      return new HomeRunDerbyGame();

    // Pack 3: Reflex & Platform (7)
    case 'claw_crane_game':
      return new ClawCraneGame();
    case 'mole_bop':
      return new MoleBopGame();
    case 'flappy_drone':
      return new FlappyDroneGame();
    case 'tower_climber':
      return new TowerClimberGame();
    case 'barrel_climb':
      return new BarrelClimbGame();
    case 'bullet_dodge':
      return new BulletDodgeGame();
    case 'coop_brawler_game':
      return new CoopBrawlerGame();

    // Pack 4: Puzzles & Brain (7)
    case 'gem_cascade':
      return new GemCascadeGame();
    case 'bubble_pop':
      return new BubblePopGame();
    case 'slide_2048':
      return new Slide2048Game();
    case 'memory_grid':
      return new MemoryGridGame();
    case 'simon_synth':
      return new SimonSynthGame();
    case 'mine_sweep':
      return new MineSweepGame();
    case 'pipe_flux':
      return new PipeFluxGame();

    // Pack 5: Sims & Retro Specialties (6)
    case 'highway_outrun':
      return new HighwayOutrunGame();
    case 'lunar_lander':
      return new LunarLanderGame();
    case 'tank_duel':
      return new TankDuelGame();
    case 'sub_hunter':
      return new SubHunterGame();
    case 'fishing_reel':
      return new FishingReelGame();
    case 'vr_holo_slice':
      return new VrHoloSliceGame();
    case 'skyline_stacker':
      return new SkylineStackerGame();
    case 'warehouse_wizard':
      return new WarehouseWizardGame();
    case 'moon_courier':
      return new MoonCourierGame();
    case 'meteor_salvage':
      return new MeteorSalvageGame();
    case 'garden_guardians':
      return new GardenGuardiansGame();
    case 'sunset_fishing':
      return new SunsetFishingGame();
    case 'pocket_putt':
      return new PocketPuttGame();
  }
}
