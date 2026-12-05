# GRAVITY CHART

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/YA0King/space-exploration-game/rank.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/YA0King/space-exploration-game/reward.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)

Chart the Kestrel system. You fly the survey ship *Meridian* out of Kestrel
Station and chart all seven worlds, then come home. The trick is the
gravity: every planet pulls, so a close flyby bends your path and flings you
onward for free — burn fuel to go straight, or ride the wells and save it.

## How to play

Open `game/index.html` in a desktop browser. No network, no install.

| Key | Does |
| --- | --- |
| WASD / arrow keys | Thrust (8 directions) |
| Space | Scan — reveals the nearest uncharted world in range |
| Click a planet | Set it as your navigation target |
| P / Esc | Pause |
| M | Mute |
| R | Restart the run |

**Win:** chart all 7 worlds — SYSTEM CHARTED. Your score is credits +
data × 2 + fuel left + a time bonus for finishing under 3 minutes.
**Lose:** hull reaches 0 (meteors, planet strikes, brushing the star), or
you run dry, drift slow and far from the station for 8 seconds — lost to the
dark.

## The three systems

- **Fuel and route planning.** Thrust burns fuel; gravity is free. A direct
  burn to a far world costs a tank, a slingshot past a giant costs almost
  nothing. Only Kestrel Station refuels you — park inside its ring, slow,
  and it tops you up.
- **Scanning.** A scan costs 3 fuel and takes 1.2 seconds to resolve. It
  locks the strongest uncharted signal in range, so where you scan from
  decides what you find. Relics permanently extend your scan range.
- **Discoveries.** Three kinds, each paying differently: ore veins pay
  credits (further worlds pay more), ancient relics pay data and scan range,
  and biosignatures pay both. The log keeps every find with its mission time.

## The seven worlds

Cinder (rust desert, ore), Thalassa (ocean, life), Aurelia (the ringed gas
giant, relic), Glacier (ice, ore), Umbra (dark violet, relic), Ember
(volcanic, ore), Halcyon (green garden, life). Each has its own orbit,
gravity, and look.

## Screenshots

`shots.json` lists the four staged scenes, each played forward from a fresh
world by the same autopilot under the real rules — no frame is posed:

1. `1-cover.jpg` — mid-mission: three worlds charted, the ship holding off
   ringed Aurelia with the discovery card up.
2. `2-route.jpg` — a route decision: Thalassa charted, the ship in transit
   to Glacier with the fuel question open.
3. `3-scan.jpg` — a scan landing: the pulse ring fading, the relic card up.
4. `4-return.jpg` — the whole survey done, the win screen.

## Files

- `main.ts` — entry point for the scorer: copies `game/` and `screenshots/`
  to the output directory and writes `dossier.json` with the vendored library.
- `game/` — the game itself, plain static files. `index.html` loads
  `src/main.js`; the rest is split by responsibility: `config.js` (tuning and
  the seven worlds), `planets.js` (orbits and gravity), `ship.js` (flight),
  `fuel.js` (fuel, hull, credits, data), `scan.js` (the scanner), `log.js`
  (the discovery log), `world.js` (the rules), `input.js`, `audio.js`
  (synthesised sound, no audio files), `render.js` (all drawing), `shots.js`
  (the four staged scenes).
- `vendor/makefun-game.ts` — make.fun's dossier library, copied verbatim
  from the competition kit.
- `screenshots/` — the four renders, first by name the cover.
