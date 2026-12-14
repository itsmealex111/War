// Built-in playable sample scenarios. Generated fresh each time so ids are unique.
import { createScenario, makeParty } from '../sim/scenario.js';
import { TILE } from '../sim/mapgen.js';

function party(o) { return makeParty(o); }

export const SAMPLE_SCENARIOS = [
  {
    key: 'ancient',
    name: 'Ancient Clash',
    blurb: 'Republic legions cross a river valley against a Hellenic phalanx and allied steppe riders.',
    build() {
      const s = createScenario({ name: 'Ancient Clash', age: 'classical', includeEarlier: true, size: 'medium', preset: 'river', seed: 1201 });
      s.description = 'Legions, onagers and cataphracts versus hoplites, chariots, war elephants and horse archers. Bridges matter — chariots and siege engines cannot ford the river.';
      s.factions = [
        { id: 'f1', name: 'Aurelian Republic', color: '#d9564a', team: 1 },
        { id: 'f2', name: 'Hellenic League', color: '#4f8fe0', team: 2 },
        { id: 'f3', name: 'Steppe Riders', color: '#e2b44a', team: 2 },
      ];
      const W = s.map.w * TILE, H = s.map.h * TILE;
      s.parties = [
        party({ name: 'Legio I', factionId: 'f1', x: W * 0.2, y: H * 0.4, facing: 0, formation: 'line', behavior: 'advance', composition: { legionary: 24, auxiliary_archer: 12, capsarius: 2 } }),
        party({ name: 'Legio II', factionId: 'f1', x: W * 0.2, y: H * 0.68, facing: 0, formation: 'line', behavior: 'advance', composition: { legionary: 20, phalangite: 8 } }),
        party({ name: 'Equites', factionId: 'f1', x: W * 0.14, y: H * 0.18, facing: 0, formation: 'wedge', behavior: 'flank', aggression: 80, composition: { cataphract: 10 } }),
        party({ name: 'Siege Train', factionId: 'f1', x: W * 0.08, y: H * 0.52, facing: 0, formation: 'line', behavior: 'hold', priority: 'infantry', composition: { onager: 3, ballista: 3 } }),
        party({ name: 'Grand Phalanx', factionId: 'f2', x: W * 0.8, y: H * 0.5, facing: 180, formation: 'line', behavior: 'advance', composition: { hoplite: 26, phalangite: 12, composite_archer: 16 } }),
        party({ name: 'Chariot Corps', factionId: 'f2', x: W * 0.84, y: H * 0.22, facing: 180, formation: 'wedge', behavior: 'aggressive', priority: 'infantry', composition: { war_chariot: 8 } }),
        party({ name: 'Elephant Guard', factionId: 'f2', x: W * 0.86, y: H * 0.74, facing: 180, formation: 'line', behavior: 'advance', composition: { war_elephant: 4, bronze_swordsman: 9, temple_priest: 2 } }),
        party({ name: 'Horse Archers', factionId: 'f3', x: W * 0.9, y: H * 0.88, facing: 180, formation: 'dispersed', behavior: 'flank', priority: 'artillery', aggression: 75, composition: { horse_archer: 16 } }),
      ];
      return s;
    },
  },
  {
    key: 'ww2',
    name: 'WWII Armored Encounter',
    blurb: 'Two armored divisions race for a desert crossroads under contested skies.',
    build() {
      const s = createScenario({ name: 'WWII Armored Encounter', age: 'ww2', size: 'medium', preset: 'desert', seed: 1944 });
      s.description = 'Capture the crossroads and hold it for 60 seconds. Anti-tank teams and heavy tanks decide the ground war; flak and fighters decide the air.';
      s.factions = [
        { id: 'f1', name: 'Iron Coalition', color: '#7fa95a', team: 1 },
        { id: 'f2', name: 'Steel Federation', color: '#d9763f', team: 2 },
      ];
      const W = s.map.w * TILE, H = s.map.h * TILE;
      s.objective = { type: 'capture', timeLimit: 600, scoreLimit: 150, holdTime: 60, defenderTeam: 1 };
      s.objectives = [{ id: 'o1', name: 'Crossroads', x: W * 0.5, y: H * 0.5, r: 130 }];
      s.parties = [
        party({ name: 'Armored Spearhead', factionId: 'f1', x: W * 0.15, y: H * 0.35, facing: 0, formation: 'wedge', behavior: 'advance', priority: 'armor', composition: { medium_tank: 8 } }),
        party({ name: 'Heavy Company', factionId: 'f1', x: W * 0.1, y: H * 0.55, facing: 0, formation: 'line', behavior: 'advance', priority: 'armor', composition: { heavy_tank: 3 } }),
        party({ name: '1st Rifle Battalion', factionId: 'f1', x: W * 0.16, y: H * 0.7, facing: 0, formation: 'line', behavior: 'advance', composition: { rifle_infantry: 18, mg_team: 3, at_team: 5, medic: 2 } }),
        party({ name: 'Field Artillery', factionId: 'f1', x: W * 0.05, y: H * 0.5, facing: 0, formation: 'line', behavior: 'hold', composition: { howitzer_ww2: 3 } }),
        party({ name: 'Flak Battery', factionId: 'f1', x: W * 0.09, y: H * 0.42, facing: 0, formation: 'line', behavior: 'defensive', priority: 'air', composition: { flak_gun: 3 } }),
        party({ name: 'Fighter Wing', factionId: 'f1', x: W * 0.06, y: H * 0.2, facing: 0, formation: 'dispersed', behavior: 'aggressive', priority: 'air', composition: { fighter: 4 } }),
        party({ name: 'Bomber Group', factionId: 'f1', x: W * 0.04, y: H * 0.85, facing: 0, formation: 'line', behavior: 'advance', priority: 'artillery', composition: { bomber: 2 } }),
        party({ name: 'Panzer Group', factionId: 'f2', x: W * 0.86, y: H * 0.45, facing: 180, formation: 'wedge', behavior: 'advance', priority: 'armor', composition: { heavy_tank: 3, medium_tank: 5 } }),
        party({ name: 'Recon Flank', factionId: 'f2', x: W * 0.85, y: H * 0.15, facing: 180, formation: 'column', behavior: 'flank', aggression: 80, composition: { medium_tank: 4 } }),
        party({ name: 'Grenadier Regiment', factionId: 'f2', x: W * 0.84, y: H * 0.68, facing: 180, formation: 'line', behavior: 'advance', composition: { rifle_infantry: 20, at_team: 6, mg_team: 3, medic: 2 } }),
        party({ name: 'Heavy Battery', factionId: 'f2', x: W * 0.95, y: H * 0.55, facing: 180, formation: 'line', behavior: 'hold', composition: { howitzer_ww2: 3 } }),
        party({ name: 'Air Defense', factionId: 'f2', x: W * 0.9, y: H * 0.6, facing: 180, formation: 'line', behavior: 'defensive', priority: 'air', composition: { flak_gun: 2 } }),
        party({ name: 'Jagd Squadron', factionId: 'f2', x: W * 0.94, y: H * 0.25, facing: 180, formation: 'dispersed', behavior: 'aggressive', priority: 'air', composition: { fighter: 5 } }),
      ];
      return s;
    },
  },
  {
    key: 'modern',
    name: 'Modern Combined Arms',
    blurb: 'Armor, missiles, helicopters, jets and warships fight for a coastline.',
    build() {
      const s = createScenario({ name: 'Modern Combined Arms', age: 'modern', size: 'large', preset: 'coastal', seed: 2024 });
      s.description = 'Hold Territory: three strategic points along the coast. First side to 400 points wins. SAMs and MANPADS keep helicopters honest; destroyers and submarines duel offshore.';
      s.factions = [
        { id: 'f1', name: 'Northwind Alliance', color: '#4d9be8', team: 1 },
        { id: 'f2', name: 'Southern Bloc', color: '#e0614c', team: 2 },
      ];
      s.weather = 'clear';
      s.timeOfDay = 'dusk';
      const W = s.map.w * TILE, H = s.map.h * TILE;
      s.objective = { type: 'territory', timeLimit: 900, scoreLimit: 400, holdTime: 30, defenderTeam: 1 };
      s.objectives = [
        { id: 'o1', name: 'Harbor Town', x: W * 0.5, y: H * 0.3, r: 120 },
        { id: 'o2', name: 'Ridge Line', x: W * 0.4, y: H * 0.55, r: 110 },
        { id: 'o3', name: 'South Port', x: W * 0.52, y: H * 0.74, r: 120 },
      ];
      s.parties = [
        party({ name: '1st Armored Bde', factionId: 'f1', x: W * 0.12, y: H * 0.32, facing: 0, formation: 'wedge', behavior: 'advance', priority: 'armor', composition: { mbt: 5, ifv: 3 } }),
        party({ name: 'Mech Infantry', factionId: 'f1', x: W * 0.12, y: H * 0.58, facing: 0, formation: 'line', behavior: 'advance', composition: { modern_infantry: 16, atgm_team: 4, manpads_team: 2, combat_medic: 2, sniper: 2 } }),
        party({ name: 'Fires Battery', factionId: 'f1', x: W * 0.04, y: H * 0.5, facing: 0, formation: 'line', behavior: 'hold', composition: { mlrs: 2 } }),
        party({ name: 'Air Defense North', factionId: 'f1', x: W * 0.08, y: H * 0.42, facing: 0, formation: 'line', behavior: 'defensive', priority: 'air', composition: { sam_launcher: 2 } }),
        party({ name: 'Viper Flight', factionId: 'f1', x: W * 0.05, y: H * 0.15, facing: 0, formation: 'dispersed', behavior: 'aggressive', priority: 'air', composition: { fighter_jet: 3 } }),
        party({ name: 'Gunship Troop', factionId: 'f1', x: W * 0.06, y: H * 0.8, facing: 0, formation: 'line', behavior: 'flank', priority: 'armor', composition: { attack_heli: 3 } }),
        party({ name: 'North Fleet', factionId: 'f1', x: W * 0.88, y: H * 0.12, facing: 90, formation: 'column', behavior: 'aggressive', priority: 'naval', composition: { destroyer_modern: 2, submarine_modern: 1 } }),
        party({ name: 'Guards Tank Rgt', factionId: 'f2', x: W * 0.62, y: H * 0.5, facing: 180, formation: 'wedge', behavior: 'advance', priority: 'armor', composition: { mbt: 5, ifv: 2 } }),
        party({ name: 'Coastal Rifles', factionId: 'f2', x: W * 0.58, y: H * 0.3, facing: 180, formation: 'line', behavior: 'advance', engageRange: 420, composition: { modern_infantry: 18, atgm_team: 4, manpads_team: 3, combat_medic: 2 } }),
        party({ name: 'Rocket Brigade', factionId: 'f2', x: W * 0.64, y: H * 0.85, facing: 180, formation: 'line', behavior: 'hold', composition: { mlrs: 2 } }),
        party({ name: 'SAM Site', factionId: 'f2', x: W * 0.6, y: H * 0.65, facing: 180, formation: 'line', behavior: 'defensive', priority: 'air', composition: { sam_launcher: 2 } }),
        party({ name: 'Falcon Flight', factionId: 'f2', x: W * 0.66, y: H * 0.1, facing: 180, formation: 'dispersed', behavior: 'aggressive', priority: 'air', composition: { fighter_jet: 3 } }),
        party({ name: 'Hind Squadron', factionId: 'f2', x: W * 0.66, y: H * 0.7, facing: 180, formation: 'line', behavior: 'advance', priority: 'armor', composition: { attack_heli: 2 } }),
        party({ name: 'South Fleet', factionId: 'f2', x: W * 0.9, y: H * 0.86, facing: 270, formation: 'column', behavior: 'aggressive', priority: 'naval', composition: { destroyer_modern: 2, submarine_modern: 1 } }),
      ];
      return s;
    },
  },
  {
    key: 'pass',
    name: 'Medieval: Hold the Pass',
    blurb: 'Wardens must hold a snowy mountain pass for four minutes against a knightly host.',
    build() {
      const s = createScenario({ name: 'Medieval: Hold the Pass', age: 'medieval', size: 'medium', preset: 'pass', seed: 1346 });
      s.description = 'Defend mode. Pikes stop knights; longbows thin the column; the attacker trebuchets try to break the line.';
      s.factions = [
        { id: 'f1', name: 'Pass Wardens', color: '#5aa7d6', team: 1 },
        { id: 'f2', name: 'Iron Crusade', color: '#c94b3b', team: 2 },
      ];
      s.weather = 'snow';
      const W = s.map.w * TILE, H = s.map.h * TILE;
      s.objective = { type: 'defend', timeLimit: 240, scoreLimit: 150, holdTime: 20, defenderTeam: 1 };
      s.objectives = [{ id: 'o1', name: 'The Gate', x: W * 0.62, y: H * 0.5, r: 110 }];
      s.parties = [
        party({ name: 'Pike Wall', factionId: 'f1', x: W * 0.58, y: H * 0.5, facing: 180, formation: 'line', behavior: 'defensive', engageRange: 200, composition: { pikeman: 22, man_at_arms: 8 } }),
        party({ name: 'Longbow Line', factionId: 'f1', x: W * 0.66, y: H * 0.5, facing: 180, formation: 'line', behavior: 'hold', composition: { longbowman: 18, crossbowman: 8, field_surgeon: 2 } }),
        party({ name: 'Warden Trebuchets', factionId: 'f1', x: W * 0.76, y: H * 0.5, facing: 180, formation: 'line', behavior: 'hold', composition: { trebuchet: 2 } }),
        party({ name: 'Knights of the Rose', factionId: 'f2', x: W * 0.12, y: H * 0.45, facing: 0, formation: 'wedge', behavior: 'advance', aggression: 85, composition: { knight: 14 } }),
        party({ name: 'Crusader Foot', factionId: 'f2', x: W * 0.1, y: H * 0.58, facing: 0, formation: 'column', behavior: 'advance', composition: { man_at_arms: 22, crossbowman: 10, field_surgeon: 2 } }),
        party({ name: 'Light Horse', factionId: 'f2', x: W * 0.18, y: H * 0.5, facing: 0, formation: 'dispersed', behavior: 'aggressive', priority: 'infantry', composition: { hobelar: 10 } }),
        party({ name: 'Siege Engines', factionId: 'f2', x: W * 0.4, y: H * 0.5, facing: 0, formation: 'line', behavior: 'hold', priority: 'infantry', composition: { trebuchet: 2 } }),
      ];
      return s;
    },
  },
];

export function buildSample(key) {
  const sm = SAMPLE_SCENARIOS.find(x => x.key === key) || SAMPLE_SCENARIOS[0];
  return sm.build();
}
