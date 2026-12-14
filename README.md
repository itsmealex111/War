# Age of War — Battlefield Scenario Simulator

A browser-based historical RTS **scenario designer and autonomous battle simulator**. Pick an age, create factions, build army parties, deploy them on a painted battlefield, set formations and behaviors — then press **RUN BATTLE** and watch every unit fight on its own. Finish with a full battle report.

Original project: all unit art is original SVG drawn for this project; no assets, names or UI from any commercial game are used.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 33 simulation / scenario tests (Node 18+, no extra deps)
npm run build      # production build → dist/
npm run preview    # serve the build
```

### Deploy to Vercel

Push the folder to a Git repo and import it in Vercel — `vercel.json` already sets the Vite framework preset, `npm run build`, and `dist` as the output. Or from the CLI: `npx vercel --prod`. The app is fully static (no server, no API keys). Scenarios are stored in the visitor's browser (LocalStorage).

## What you can do

| Area | Features |
|---|---|
| **Scenario** | Name, description, 10 ages (+ "include earlier ages"), map size (48×30 → 128×80 tiles), 9 terrain presets with seeds, weather (clear, rain, fog, snowstorm, sandstorm), day/dusk/night, morale toggle, battle seed |
| **Objectives** | Annihilation · Capture Point (hold all points for N s) · Hold Territory (score race) · Defend (defender team holds until time limit) · Timed Battle; optional time limit on any mode |
| **Factions** | 2–8 factions, names, colours, teams 1–8, clickable hostility matrix with per-pair overrides (auto / hostile / allied) |
| **Parties** | Create (place from library or "+ New Party"), rename, duplicate, delete, multi-select bulk edit, add/remove units with steppers, faction, formation (line, column, wedge, square, dispersed), behavior (aggressive, advance, defensive, hold, flank), target priority (10 options), aggression, engagement range, facing, X/Y, strength summary (units, points, HP, DPS, class mix), invalid-terrain warnings |
| **Map editor** | Pan (right/middle-drag, WASD, minimap), zoom at cursor, terrain brush (10 terrains, size 1–6), objective tool, grid, coordinate + terrain readout, drag-box multi-select, drag to move, rotate handle / Q-E, ghost placement preview, undo/redo (80 steps) |
| **Simulation** | Fixed 30 Hz timestep, pause/resume, 1×/2×/4×/8×, reset restores exact deployment, click units to inspect HP/morale/state/target/kills |
| **Report** | Winner + reason, duration, survivors/casualties/kills/damage/healing per faction, most-effective unit (damage per cost point), top damage/kills, unit-type table, strength-over-time chart, damage dealt vs taken chart, event timeline, JSON export |
| **Persistence** | Autosave of the working scenario, saved-scenario library (load, duplicate, delete, export), JSON import/export, schema v2 with validation + migration of the old v1 prototype saves |
| **Samples** | Ancient Clash · WWII Armored Encounter · Modern Combined Arms · Medieval: Hold the Pass |

## Simulation model

- **Units** have states `idle · moving · searching · engaging · attacking · retreating · destroyed`.
- **Party AI** (every 0.5 s) picks a goal by behavior: nearest enemy group, nearest uncaptured objective, home anchor, or a flanking waypoint (flank → attack phase). The party's virtual anchor path-finds (A\*) at the speed of its slowest member and pauses while the party is heavily engaged; units hold formation slots relative to the anchor until they engage.
- **Unit AI** acquires targets within vision (weather × time-of-day × terrain sight × target concealment), with **shared allied spotting** so artillery can fire at targets spotted by friends. Target score combines distance, counter effectiveness and the party's priority, with stickiness. Units give up on unreachable targets.
- **Combat**: projectiles travel in time (arrows arc, shells, rockets, torpedoes, lasers…). Hit chance = accuracy × weather × target cover. Damage = base × **damage-type vs armor-class matrix** × armor reduction × terrain defense × formation modifiers × charge bonus × seeded variance. Splash damage, minimum range for artillery, healers for support units.
- **Counters** (`src/data/combat.js`): spears/pikes/lancers 2.2× vs cavalry, anti-armor 1.9× vs heavy armor, anti-air 2.2× vs aircraft; melee/explosive can't hit aircraft; torpedoes only hit ships; bullets barely scratch tanks. Tests check that no strong unit lacks a cheaper counter.
- **Terrain** (`src/data/terrain.js`): per-mobility speed (foot, mounted, wheeled, tracked, hover, naval, air), defense, concealment and sight. Mountains block vehicles; rivers can be forded slowly by foot/horse but vehicles need bridges; ships stay on water; hover units cross both.
- **Morale**: taking damage and nearby deaths lower morale; broken units retreat to their start and rally. Machines, aircraft and ships are fearless.
- **Determinism**: seeded PRNG (mulberry32), stable iteration order — same scenario + seed ⇒ identical battle.
- **Safety**: units are spawned on the nearest valid tile and clamped inside the map; inputs are validated/clamped; a stalemate (2 min without damage) and a 60-minute cap end every battle.

## Architecture

```
src/
  data/     ages.js · units.js (96 units, data-driven) · terrain.js · combat.js · samples.js
  sim/      simulation.js (engine) · scenario.js (schema, validation, migration, hostility)
            pathfinding.js (A*, nav grid) · formations.js · mapgen.js · rng.js
  render/   renderer.js (canvas 2D) · spriteLibrary.js (original SVG units) · spriteCache.js
            terrainRenderer.js (baked terrain) · effects.js (particles, decals)
  ui/       app.js (controller, input, loop, undo) · panels.js · modals.js · store.js · dom.js · thumbs.js
public/assets/  manifest.json + units/<age>/*.svg (exported sprites; edit or replace to reskin)
scripts/export-assets.mjs   regenerates public/assets from the sprite library
tests/      node:test suites — combat, movement/terrain, alliances, scenario/serialization/reset/determinism/perf
```

`sim/` has no DOM dependencies and runs headless in Node (that is what the tests do). The renderer only reads simulation state and drains its `fx` queue for visual effects.

## Adding or editing units

Append a row to `ROWS` in `src/data/units.js`:

```js
['medieval', 'war_wagon', 'War Wagon', 'armor', 'wagon', { hp: 400, dmg: 20, dmgType: 'bullet', range: 150, mobility: 'wheeled', size: 18, cost: 120 }, 'Mobile fort.'],
```

Unspecified fields come from the class defaults at the top of the file. Use an existing `sprite` key or add a new one to `src/render/spriteLibrary.js` (then `npm run assets`). No engine changes are needed.

**Custom art:** put an SVG or PNG in `public/assets/units/...` and point the sprite key at it in `public/assets/manifest.json`. SVGs drawn with the tint colours listed in the manifest are recoloured per faction; PNG/WebP files are drawn as-is. Sprites face right (+x) in a 72×72 box. If a file fails to load, the built-in procedural sprite is used.

## Controls

| Action | Input |
|---|---|
| Run / pause | Space |
| Reset deployment | R |
| Speed 1× / 2× / 4× / 8× | 1 2 3 4 |
| Tools: select / paint / objective / pan | V / B / O / H |
| Pan | Right- or middle-drag, WASD/arrows, minimap |
| Zoom | Mouse wheel (at cursor), fit F |
| Multi-select | Drag a box, Shift-click |
| Rotate selection | Q / E or drag the white handle (Shift snaps 15°) |
| Duplicate / delete | Ctrl+D / Del |
| Undo / redo | Ctrl+Z / Ctrl+Shift+Z |
| Save | Ctrl+S |
| Cancel / deselect | Esc |

## Known limitations

- Desktop-first layout; below ~980 px wide the right panel is hidden. There is no touch pinch-zoom.
- Aircraft fly freely and orbit their targets; there is no altitude model, fuel or carrier landing (carriers launch abstracted "air strike" projectiles).
- Naval units can't enter beach/land tiles; there are no amphibious landings except via hover units.
- Formation movement is anchor-based; very large parties squeezing through 1-tile bridges will string out.
- Performance: ~800 units at 8× stays interactive on a typical laptop; beyond ~1,500 units the simulation automatically runs slower than the requested speed rather than dropping frames.
- Saves live in the browser's LocalStorage (≈5 MB). Export JSON to back scenarios up or share them.
