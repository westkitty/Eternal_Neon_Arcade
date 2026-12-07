# Platinum Edition migration

Source: workspace-01a24c95-46a8-790d-ba45-c8003ec8b0b9.zip, eternal-arcade-platinum-edition.html (320639 bytes), EXTRA and GAME_REGISTRY definitions.

## Roster decisions

Ported: Skyline Stacker (timed overlap), Warehouse Wizard (three fixed Sokoban boards), Moon Courier (collect every cargo cell, reach airlock), Meteor Salvage (inertial cargo banking, not shooting), Garden Guardians (tower defense), Sunset Fishing (cast/wait/precision bite timing, unlike Pixel Angler tension reeling), Pocket Putt (three-hole obstacle golf). Source gameplay geometry is mapped to the current cabinet canvas; graphics, sound and controls adapted to the existing runtime. Each has a buildable catalog cabinet, unlock tier, touch controls and particles.

Already covered (Platinum -> incumbent): Star Blaster -> Star Vanguard; Brick Breaker -> Neon Breaker; Neon Maze -> Pixel Chomp; Rhythm Machine -> Beat Pulse DX; Racing Simulator -> Turbo Apex / Outrun Sunset; Block Drop -> Stack Matrix; Mole Mayhem -> Cyber Whack; Memory Monster -> Synth Echo; Paddle Duel -> Hyper Rally; River Run -> Crossway Rush; Circuit Doctor -> Neon Conduit; Bubble Burst -> Bubble Orbit; Neon Serpent -> Neon Viper; Mine Lantern -> Laser Sweeper.

The resulting collection is 47 mechanically distinct registered games, 60 total attraction definitions. The original 50-game target still needs three distinct games.

## Development menu

Click/tap the sparkle on the title screen or beside the game count in the bottom dock five times (less than four seconds between taps). The development menu lists every game irrespective of tier or ownership. Manual test sessions bypass campaign settlement completely. Automated smoke probes run separate game engine instances and an offscreen canvas, with scoped audio suppression; they do not prove complete playthroughs, balanced difficulty or physical-device performance.

CI verifies registration/cabinet linkage, representative core fixtures, five-tap activation, title/floor launch, isolation, 47-engine offscreen lifecycle probes, and existing mobile/desktop journeys.
