// Damage-type vs armor-class effectiveness. This is the core counter system:
//  - antiCav (spears, pikes, lancers) shreds mounted units
//  - antiArmor (AT teams, tank guns, ATGMs) is what kills heavy armor
//  - antiAir (flak, SAMs, fighters) is what kills aircraft
//  - melee/pierce/explosive cannot reach aircraft at all
//  - torpedoes only hit ships
// Values are multipliers on base damage. 0 = this weapon cannot engage that class.
export const ARMOR_CLASSES = ['light', 'mounted', 'heavy', 'siege', 'air', 'ship'];

export const DAMAGE_MATRIX = {
  melee:     { light: 1.0,  mounted: 0.8,  heavy: 0.2,  siege: 1.5, air: 0,    ship: 0.1 },
  antiCav:   { light: 0.85, mounted: 2.2,  heavy: 0.3,  siege: 1.1, air: 0,    ship: 0.1 },
  pierce:    { light: 1.0,  mounted: 0.7,  heavy: 0.1,  siege: 0.5, air: 0.15, ship: 0.15 },
  bullet:    { light: 1.0,  mounted: 1.15, heavy: 0.1,  siege: 0.7, air: 0.3,  ship: 0.1 },
  explosive: { light: 1.25, mounted: 1.0,  heavy: 0.75, siege: 1.4, air: 0,    ship: 1.0 },
  antiArmor: { light: 0.35, mounted: 0.8,  heavy: 1.9,  siege: 1.2, air: 0,    ship: 1.0 },
  antiAir:   { light: 0.4,  mounted: 0.4,  heavy: 0.12, siege: 0.45, air: 2.2, ship: 0.15 },
  naval:     { light: 0.9,  mounted: 0.9,  heavy: 0.85, siege: 1.0, air: 0.35, ship: 1.3 },
  energy:    { light: 1.0,  mounted: 1.0,  heavy: 0.85, siege: 1.0, air: 0.6,  ship: 0.9 },
  torpedo:   { light: 0,    mounted: 0,    heavy: 0,    siege: 0,   air: 0,    ship: 2.4 },
  none:      { light: 0,    mounted: 0,    heavy: 0,    siege: 0,   air: 0,    ship: 0 },
};

export function effectiveness(dmgType, armorClass) {
  return DAMAGE_MATRIX[dmgType]?.[armorClass] ?? 0;
}

// Armor gives diminishing percentage reduction.
export function armorReduction(armor) {
  return Math.max(0, armor) / (Math.max(0, armor) + 100);
}

// Formation modifiers. dealt = multiplier on damage dealt, taken = multiplier on damage received,
// vsMounted = extra multiplier on damage taken from mounted attackers, splashTaken, speed.
export const FORMATIONS = {
  line:      { name: 'Line',      dealt: 1.08, taken: 1.0,  vsMounted: 1.0,  splashTaken: 1.0, speed: 1.0 },
  column:    { name: 'Column',    dealt: 0.9,  taken: 1.1,  vsMounted: 1.15, splashTaken: 1.2, speed: 1.2 },
  wedge:     { name: 'Wedge',     dealt: 1.15, taken: 1.05, vsMounted: 1.0,  splashTaken: 1.1, speed: 1.08 },
  square:    { name: 'Square',    dealt: 0.95, taken: 0.92, vsMounted: 0.55, splashTaken: 1.25, speed: 0.8 },
  dispersed: { name: 'Dispersed', dealt: 0.95, taken: 1.0,  vsMounted: 1.1,  splashTaken: 0.6, speed: 1.0 },
};

export const BEHAVIORS = {
  aggressive: { name: 'Aggressive', desc: 'Hunts the nearest enemies and chases freely.' },
  advance:    { name: 'Advance',    desc: 'Marches in formation toward the enemy or objective, engaging what it meets.' },
  defensive:  { name: 'Defensive',  desc: 'Guards its anchor; engages enemies inside its engagement range, then returns.' },
  hold:       { name: 'Hold Position', desc: 'Never moves; fires at anything in weapon range.' },
  flank:      { name: 'Flank',      desc: 'Swings wide around the enemy side before attacking.' },
};

export const TARGET_PRIORITIES = {
  nearest:   'Nearest',
  weakest:   'Weakest (lowest HP)',
  strongest: 'Most valuable',
  effective: 'Best counter match',
  infantry:  'Infantry first',
  cavalry:   'Cavalry first',
  armor:     'Armor first',
  artillery: 'Artillery first',
  air:       'Aircraft first',
  naval:     'Ships first',
};
