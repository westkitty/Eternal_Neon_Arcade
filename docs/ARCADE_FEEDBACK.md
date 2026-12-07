# Arcade feedback and camera contract

- The four map headings are camera projections, not changes to saved world coordinates, construction rules, paths, customer state, or facility orientation. The wall and marquee are a camera-facing cutaway presentation; cabinet artwork remains readable at each heading.
- Native browser fullscreen is available from the title, floor and cabinet screen. Unsupported or denied fullscreen requests explain the browser limitation rather than pretending the browser chrome disappeared.
- Favor generous, event-local particles and readable score/level feedback for cabinet improvements. Add actual gameplay-event hooks before relying on generic score feedback. Keep presentation randomness separate from simulation randomness; cap particle and ring counts; do not change scoring, timing or rewards for an effect.
- Respect reduced-motion preferences with stationary score feedback and no new bursts. Retain touch targets, portrait and landscape play, and existing desktop inputs.
- Butter & Neon Popcorn Cart is a tier-zero food facility; existing guest hunger/energy and revenue rules apply. The existing snack bar also visibly serves popcorn. Preserve the 40 playable microgame registry.
