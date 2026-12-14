# MASTER BUILD PROMPT — AGE OF WAR: BATTLEFIELD SCENARIO SIMULATOR

You are a senior game developer, simulation engineer, JavaScript architect, and game UX designer. Continue developing the supplied project into a polished, genuinely playable browser-based historical RTS scenario simulator.

## Product vision
The player acts as a battlefield scenario designer and commander:
1. Choose a historical age and battlefield.
2. Create multiple factions.
3. Build independent army parties with different unit compositions.
4. Deploy parties anywhere on a map.
5. Configure each party's behavior and formation.
6. Press RUN and watch autonomous factions fight in real time.
7. Review the battle report and save/share the scenario.

This is a scenario construction and autonomous battle simulation game, not a conventional click-every-unit RTS.

Create an original product. Do not copy copyrighted game assets, names, maps, UI, or proprietary content from Empire Earth or any other game.

## First: inspect the existing project
- Read every source file before changing it.
- Run the project and identify current bugs.
- Preserve working features.
- Do not replace the project with a static mockup.
- Explain the architecture and provide a prioritized implementation plan, then implement it.

## Current stack
- Vite
- HTML, CSS, vanilla JavaScript ES modules
- Canvas 2D rendering
- LocalStorage
- Static deployment compatible with Vercel

Keep dependencies lightweight. Do not migrate to React unless there is a strong technical reason.

## Core requirements

### 1. Scenario setup
- Scenario name and description
- Map dimensions and terrain presets
- Age selection
- 2–8 factions
- Faction names, colors, teams, alliances and hostility matrix
- Battle objective: annihilation, hold territory, defend, capture point, timed battle
- Optional weather and day/night settings

### 2. Historical ages
Implement these eras:
1. Prehistoric
2. Ancient
3. Classical
4. Medieval
5. Renaissance
6. Industrial
7. World War I
8. World War II
9. Modern
10. Futuristic

Each age should unlock a suitable unit roster. Keep unit definitions data-driven so adding units does not require editing the simulation engine.

### 3. Unit classes
Infantry, ranged infantry, cavalry, armored vehicles, artillery, air force, naval forces, and support units.

Example units:
- Prehistoric: Club Warrior, Spearman, Slingers
- Ancient/Classical: Hoplite, Legionary, Archer, Chariot, Ballista
- Medieval: Swordsman, Pikeman, Longbowman, Crossbowman, Knight, Trebuchet
- Renaissance: Musketeer, Pikeman, Cavalry, Cannon, Frigate
- Industrial: Rifleman, Hussar, Field Gun, Ironclad
- WWI: Infantry, Machine Gun Team, Early Tank, Biplane, Battleship
- WWII: Rifleman, MG Team, Anti-Tank Team, Sherman-type medium tank, heavy tank, fighter, bomber, destroyer, carrier
- Modern: Infantry, Sniper, MBT, IFV, MLRS, fighter, attack helicopter, submarine, destroyer
- Futuristic: Cyber Infantry, Combat Robot, Hover Tank, Drone, Mech, Space Cruiser

Use historically inspired but original art and naming. Avoid copyrighted logos and exact game assets.

### 4. Party builder
Each party has:
- Unique name and faction
- Unit composition and quantities
- Deployment anchor and facing
- Formation: line, column, wedge, square, dispersed
- Behavior: aggressive, defensive, hold position, advance, flank
- Target priority
- Aggression and engagement range
- Party strength summary

Required actions:
- Create, duplicate, rename, delete party
- Add/remove units and change quantities
- Assign faction
- Deploy and reposition parties
- Set formation and behavior

### 5. Battlefield editor
- Large map canvas, pan and zoom
- Grass, forest, desert, mountain, snow, river, ocean, urban and beach terrain
- Terrain painting and map presets
- Grid toggle and coordinate readout
- Spawn markers and objective markers
- Drag selection rectangle and multi-select
- Party movement and rotation
- Unit placement preview
- Terrain affects speed, vision and defensive effectiveness
- Water/land traversal rules

### 6. Autonomous simulation
Implement a real simulation, not decorative animation.
- Stable fixed timestep or delta-time update
- Unit states: idle, moving, searching, engaging, attacking, retreating, destroyed
- Vision and attack ranges
- Target acquisition and target priority
- Movement toward targets
- Attack cooldown and damage resolution
- Armor and terrain modifiers
- Morale and retreat as an optional later feature
- Units cannot cross impassable terrain
- Friendly units do not attack each other
- Allied factions respect alliance settings
- Battle ends when a faction/team is eliminated or objective/time condition is met
- Reset restores exact scenario deployment and unit health
- Pause/resume and 1x/2x/4x/8x speed

### 7. Combat balance
Create readable, editable data for HP, damage, armor, range, speed, vision, cooldown, class, and cost.
Use counter relationships:
- Spearmen counter cavalry
- Anti-tank counters armor
- Anti-air counters aircraft
- Artillery outranges infantry but is vulnerable at close range
- Heavy armor is durable but slow
- Aircraft are mobile but fragile and need appropriate counters
- Terrain and formations affect outcomes

Avoid a universally dominant unit type. Add deterministic seeded randomness for reproducible scenarios.

### 8. Rendering and assets
- Consistent top-down or 3/4 top-down visual perspective
- Distinct silhouettes and faction color markers
- Readable unit scale at multiple zoom levels
- Transparent PNG/SVG sprite support
- Terrain tilesets and lightweight particle effects
- Projectile, muzzle flash, explosion, smoke, hit and destruction effects
- Asset manifest and fallback procedural sprites
- Never use emoji as the final unit artwork
- If no image assets exist, create polished original SVG silhouettes as placeholders

Suggested asset folders:
assets/units/{age}/
assets/terrain/
assets/effects/
assets/ui/

### 9. User interface
Design a polished dark military command interface:
- Top bar: scenario, age, faction selector, simulation controls
- Left panel: searchable age-filtered unit library
- Center: battlefield canvas (dominant area)
- Right panel: selected party/unit inspector and settings
- Bottom: party roster and faction overview
- Optional collapsible event log and battle statistics

Use compact readable typography, strong hierarchy, accessible contrast, tooltips, clear selected states, and responsive desktop-first layout.

### 10. Statistics and battle report
Live statistics:
- Units deployed, alive and destroyed by faction
- Damage inflicted and received
- Territory/objective control
- Battle duration
- Current faction strength

Final report:
- Winner
- Survivors and casualties
- Damage totals
- Most effective unit type
- Battle duration
- Timeline of major events
- Faction comparison chart

### 11. Scenario persistence
- Save/load/duplicate/delete scenarios
- LocalStorage persistence
- JSON import/export
- Schema versioning and validation
- Include 3 playable sample scenarios: Ancient Clash, WWII Armored Encounter, Modern Combined Arms

### 12. Quality and testing
- No dead buttons or fake controls
- Validate all user inputs
- Handle empty parties and missing factions
- Prevent units spawning outside the map
- Prevent NaN positions and infinite loops
- Optimize rendering and simulation for hundreds of units
- Separate simulation logic from rendering and UI
- Add basic tests for combat, movement, alliance logic, reset, and scenario serialization
- Run build and fix all errors before finishing

## Development sequence
Phase 1: playable editor + party creation + deployment + factions.
Phase 2: autonomous movement, targeting and combat.
Phase 3: battle effects, formations, terrain modifiers and statistics.
Phase 4: historical unit rosters and original sprite assets.
Phase 5: scenario persistence, objectives, import/export and sample scenarios.
Phase 6: polish, performance, testing and Vercel deployment.

## Important working method
- Work directly in the existing files.
- Make small, coherent changes.
- After each phase, run the app and verify the actual interaction.
- Do not claim a feature works unless you have tested it.
- If a feature is too large, implement a functional simplified version and document the limitation.
- Keep the project runnable after every milestone.

## Acceptance test
A user must be able to create at least two factions, create multiple parties, assign units, deploy them on a map, press RUN, watch autonomous units move and fight, pause the battle, reset it, and inspect the winner and casualty statistics.

Start by inspecting the project, then improve it. Do not stop at a plan or explanation.
