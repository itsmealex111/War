// Scenario schema, defaults, validation/sanitization, migration and hostility rules.
import { AGES, AGE_BY_ID, ageIdFromAny } from '../data/ages.js';
import { UNIT_BY_ID } from '../data/units.js';
import { FORMATIONS, BEHAVIORS, TARGET_PRIORITIES } from '../data/combat.js';
import { WEATHER, TIME_OF_DAY, TERRAIN_IDS } from '../data/terrain.js';
import { MAP_SIZES, MAP_PRESETS, TILE, generateTerrain, encodeTerrain, decodeTerrain } from './mapgen.js';

export const SCHEMA_VERSION = 2;
export const MAX_FACTIONS = 8;
export const MIN_FACTIONS = 2;
export const MAX_UNITS_PER_PARTY = 300;
export const MAX_TOTAL_UNITS = 2500;

export const FACTION_COLORS = ['#5b9be6', '#e0604f', '#8cc265', '#e3b94f', '#a982e0', '#45c2b1', '#e07fb5', '#c9c3a8'];
export const FACTION_NAMES = ['Azure Dominion', 'Crimson Host', 'Verdant League', 'Golden Throne', 'Violet Order', 'Teal Republic', 'Rose Clans', 'Ivory Pact'];

export const OBJECTIVE_TYPES = {
  annihilation: { name: 'Annihilation', desc: 'Destroy every hostile unit.' },
  capture: { name: 'Capture Point', desc: 'Hold every objective point for the hold time.' },
  territory: { name: 'Hold Territory', desc: 'Earn 1 point per second per held point; first to the score limit wins.' },
  defend: { name: 'Defend', desc: 'Defender team must keep the objectives until the time limit.' },
  timed: { name: 'Timed Battle', desc: 'Strongest side when the clock runs out wins.' },
};

let uidCounter = 0;
export function uid(prefix = 'id') {
  uidCounter = (uidCounter + 1) % 1e6;
  return `${prefix}_${Date.now().toString(36)}${uidCounter.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
const str = (v, d, max = 80) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : d);
const oneOf = (v, obj, d) => (Object.prototype.hasOwnProperty.call(obj, v) ? v : d);

export function makeFaction(i, overrides = {}) {
  return { id: `f${i + 1}`, name: FACTION_NAMES[i % 8], color: FACTION_COLORS[i % 8], team: i + 1, ...overrides };
}

export function makeParty(overrides = {}) {
  return {
    id: uid('p'), name: 'New Party', factionId: 'f1', x: 400, y: 400, facing: 0,
    formation: 'line', behavior: 'advance', priority: 'nearest', aggression: 60, engageRange: 320,
    composition: {}, ...overrides,
  };
}

export function createScenario(opts = {}) {
  const sizeKey = opts.size || 'medium';
  const size = MAP_SIZES[sizeKey] || MAP_SIZES.medium;
  const preset = opts.preset || 'plains';
  const seed = opts.seed ?? Math.floor(Math.random() * 1e9);
  const terrain = generateTerrain(preset, size.w, size.h, seed);
  return {
    schema: SCHEMA_VERSION,
    id: uid('scn'),
    name: opts.name || 'Untitled Scenario',
    description: opts.description || '',
    age: opts.age || 'medieval',
    includeEarlier: opts.includeEarlier ?? false,
    seed,
    map: { size: sizeKey, w: size.w, h: size.h, preset, seed, terrain: encodeTerrain(terrain) },
    weather: 'clear',
    timeOfDay: 'day',
    morale: true,
    objective: { type: 'annihilation', timeLimit: 0, scoreLimit: 150, holdTime: 30, defenderTeam: 1 },
    objectives: [],
    factions: [makeFaction(0), makeFaction(1)],
    relations: {},
    parties: [],
    created: Date.now(),
    updated: Date.now(),
  };
}

export function relationKey(a, b) { return a < b ? `${a}|${b}` : `${b}|${a}`; }

// Hostility: explicit override wins, otherwise different team ⇒ hostile.
export function isHostile(scn, fa, fb) {
  if (fa === fb) return false;
  const o = scn.relations?.[relationKey(fa, fb)];
  if (o === 'hostile') return true;
  if (o === 'allied') return false;
  const A = scn.factions.find(f => f.id === fa), B = scn.factions.find(f => f.id === fb);
  if (!A || !B) return false;
  return A.team !== B.team;
}

export function partyUnitCount(p) {
  return Object.values(p.composition || {}).reduce((a, n) => a + (Number(n) || 0), 0);
}

export function partyStrength(p) {
  let cost = 0, hp = 0, dps = 0;
  for (const [id, n] of Object.entries(p.composition || {})) {
    const d = UNIT_BY_ID[id];
    if (!d) continue;
    cost += d.cost * n;
    hp += d.hp * n;
    dps += (d.dmg / d.cd) * n;
  }
  return { cost, hp, dps: Math.round(dps), units: partyUnitCount(p) };
}

// ── Validation ─────────────────────────────────────────────
// Accepts anything JSON-ish; returns { scenario, warnings }. Throws only if the input is unusable.
export function validateScenario(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Scenario must be an object');
  const warnings = [];
  let d = raw;
  if (!d.schema || d.schema < 2) {
    d = migrateV1(d);
    warnings.push('Migrated from schema v1');
  }
  if (d.schema > SCHEMA_VERSION) warnings.push(`Scenario schema v${d.schema} is newer than supported v${SCHEMA_VERSION}; loading best-effort`);

  const base = createScenario({ seed: 1, preset: 'blank' });
  const s = { ...base };
  s.id = str(d.id, base.id, 60);
  s.name = str(d.name, 'Untitled Scenario', 60);
  s.description = typeof d.description === 'string' ? d.description.slice(0, 600) : '';
  s.age = AGE_BY_ID[d.age] ? d.age : ageIdFromAny(d.age);
  s.includeEarlier = !!d.includeEarlier;
  s.seed = Number.isFinite(Number(d.seed)) ? Math.floor(Number(d.seed)) : 1;
  s.weather = oneOf(d.weather, WEATHER, 'clear');
  s.timeOfDay = oneOf(d.timeOfDay, TIME_OF_DAY, 'day');
  s.morale = d.morale !== false;
  s.created = num(d.created, Date.now());
  s.updated = num(d.updated, Date.now());

  // Map
  const m = d.map || {};
  const w = clamp(Math.floor(num(m.w, 72)), 16, 160);
  const h = clamp(Math.floor(num(m.h, 44)), 12, 120);
  let terrain;
  if (typeof m.terrain === 'string' && m.terrain.length >= w * h) terrain = m.terrain.slice(0, w * h);
  else {
    if (m.terrain) warnings.push('Terrain data invalid; regenerated');
    terrain = encodeTerrain(generateTerrain(oneOf(m.preset, MAP_PRESETS, 'plains'), w, h, Math.floor(num(m.seed, s.seed))));
  }
  // normalise unknown codes
  terrain = encodeTerrain(decodeTerrain(terrain, w, h));
  s.map = { size: MAP_SIZES[m.size] ? m.size : 'custom', w, h, preset: oneOf(m.preset, MAP_PRESETS, 'plains'), seed: Math.floor(num(m.seed, s.seed)), terrain };
  const W = w * TILE, H = h * TILE;

  // Factions
  let factions = Array.isArray(d.factions) ? d.factions : [];
  const seen = new Set();
  factions = factions.slice(0, MAX_FACTIONS).map((f, i) => {
    let id = str(String(f?.id ?? ''), `f${i + 1}`, 24);
    if (seen.has(id)) id = `f${i + 1}_${i}`;
    seen.add(id);
    return {
      id,
      name: str(f?.name, FACTION_NAMES[i % 8], 40),
      color: /^#[0-9a-f]{6}$/i.test(f?.color) ? f.color : FACTION_COLORS[i % 8],
      team: clamp(Math.floor(num(f?.team, i + 1)), 1, 8),
    };
  });
  while (factions.length < MIN_FACTIONS) {
    warnings.push('Added missing faction');
    let i = factions.length;
    let f = makeFaction(i);
    while (seen.has(f.id)) f = makeFaction(++i);
    seen.add(f.id);
    factions.push(f);
  }
  s.factions = factions;
  const fids = new Set(factions.map(f => f.id));

  // Relations
  s.relations = {};
  if (d.relations && typeof d.relations === 'object') {
    for (const [k, v] of Object.entries(d.relations)) {
      const [a, b] = k.split('|');
      if (fids.has(a) && fids.has(b) && a !== b && (v === 'hostile' || v === 'allied')) s.relations[relationKey(a, b)] = v;
    }
  }

  // Objective
  const o = d.objective || {};
  s.objective = {
    type: oneOf(o.type, OBJECTIVE_TYPES, 'annihilation'),
    timeLimit: clamp(Math.floor(num(o.timeLimit, 0)), 0, 7200),
    scoreLimit: clamp(Math.floor(num(o.scoreLimit, 150)), 10, 10000),
    holdTime: clamp(Math.floor(num(o.holdTime, 30)), 3, 600),
    defenderTeam: clamp(Math.floor(num(o.defenderTeam, 1)), 1, 8),
  };
  if ((s.objective.type === 'timed' || s.objective.type === 'defend') && !s.objective.timeLimit) s.objective.timeLimit = 300;
  s.objectives = (Array.isArray(d.objectives) ? d.objectives : []).slice(0, 12).map((ob, i) => ({
    id: str(String(ob?.id ?? ''), `o${i + 1}`, 24),
    name: str(ob?.name, `Point ${String.fromCharCode(65 + i)}`, 30),
    x: clamp(num(ob?.x, W / 2), 0, W),
    y: clamp(num(ob?.y, H / 2), 0, H),
    r: clamp(num(ob?.r, 90), 30, 400),
  }));
  if (['capture', 'territory', 'defend'].includes(s.objective.type) && !s.objectives.length) {
    warnings.push('Objective mode needs a point; added one at map center');
    s.objectives.push({ id: 'o1', name: 'Point A', x: W / 2, y: H / 2, r: 110 });
  }

  // Parties
  let total = 0;
  const pseen = new Set();
  s.parties = (Array.isArray(d.parties) ? d.parties : []).slice(0, 200).map((p, i) => {
    let id = str(String(p?.id ?? ''), `p${i + 1}`, 40);
    if (pseen.has(id)) id = `${id}_${i}`;
    pseen.add(id);
    let factionId = String(p?.factionId ?? '');
    if (!fids.has(factionId)) {
      // v1 used numeric ids
      const byIdx = factions[Math.floor(num(p?.factionId, 1)) - 1];
      factionId = byIdx ? byIdx.id : factions[0].id;
      if (p?.factionId !== undefined && !fids.has(String(p.factionId))) warnings.push(`Party "${p?.name}" faction remapped`);
    }
    const composition = {};
    for (const [uidk, n] of Object.entries(p?.composition || {})) {
      if (!UNIT_BY_ID[uidk]) { warnings.push(`Unknown unit "${uidk}" removed`); continue; }
      let c = clamp(Math.floor(num(n, 0)), 0, MAX_UNITS_PER_PARTY);
      if (total + c > MAX_TOTAL_UNITS) { c = Math.max(0, MAX_TOTAL_UNITS - total); warnings.push('Unit cap reached'); }
      total += c;
      if (c > 0) composition[uidk] = c;
    }
    let behavior = String(p?.behavior ?? '').toLowerCase().replace(' position', '');
    let formation = String(p?.formation ?? '').toLowerCase();
    return {
      id,
      name: str(p?.name, `Party ${i + 1}`, 40),
      factionId,
      x: clamp(num(p?.x, W / 2), 0, W),
      y: clamp(num(p?.y, H / 2), 0, H),
      facing: ((num(p?.facing, 0) % 360) + 360) % 360,
      formation: oneOf(formation, FORMATIONS, 'line'),
      behavior: oneOf(behavior, BEHAVIORS, 'advance'),
      priority: oneOf(p?.priority, TARGET_PRIORITIES, 'nearest'),
      aggression: clamp(Math.floor(num(p?.aggression, 60)), 0, 100),
      engageRange: clamp(Math.floor(num(p?.engageRange, 320)), 60, 2000),
      composition,
    };
  });
  s.schema = SCHEMA_VERSION;
  return { scenario: s, warnings };
}

// v1 prototype format: { version:1, name, age:"Medieval Age", mode, factions:[{id:1,...}], parties:[{composition,...}], units:[...], terrain: 17x28 grid }
export function migrateV1(d) {
  const ageId = ageIdFromAny(d.age);
  const factions = (Array.isArray(d.factions) ? d.factions : []).map((f, i) => ({
    id: `f${i + 1}`, name: f?.name, color: f?.color, team: i + 1, _old: f?.id,
  }));
  const oldToNew = Object.fromEntries(factions.map(f => [String(f._old), f.id]));
  factions.forEach(f => delete f._old);
  const units = Array.isArray(d.units) ? d.units : [];
  const V1_MAP = { club: 'club_warrior', spear: 'stone_spearman', slinger: 'slinger', legion: 'legionary', hoplite: 'hoplite', archer: 'composite_archer', chariot: 'war_chariot', ballista: 'ballista', legion2: 'legionary', cata: 'cataphract', cross: 'crossbowman', onager: 'onager', sword: 'man_at_arms', pike: 'pikeman', longbow: 'longbowman', knight: 'knight', treb: 'trebuchet', musk: 'musketeer', pike2: 'tercio_pikeman', hussar: 'hussar', cannon: 'bronze_cannon', rifle: 'rifleman', dragoon: 'hussar', fieldgun: 'field_gun', ironclad: 'ironclad', ww1inf: 'trench_infantry', mg: 'mg_team_ww1', earlytank: 'early_tank', biplane: 'biplane', ww2inf: 'rifle_infantry', antitank: 'at_team', medium: 'medium_tank', heavy: 'heavy_tank', fighter: 'fighter', bomber: 'bomber', destroyer: 'destroyer', moderninf: 'modern_infantry', sniper: 'sniper', mbt: 'mbt', ifv: 'ifv', mlrs: 'mlrs', jet: 'fighter_jet', heli: 'attack_heli', sub: 'submarine_modern', cyber: 'cyber_infantry', robot: 'combat_robot', hover: 'hover_tank', drone: 'drone_swarm', mech: 'assault_mech', cruiser: 'space_cruiser' };
  // v1 map was 28x17 tiles of 50px on a 1400x850 canvas → scale to 44x27 tiles of 32px.
  const w = 44, h = 27;
  const scale = (w * TILE) / 1400;
  let terrain = null;
  if (Array.isArray(d.terrain) && Array.isArray(d.terrain[0])) {
    const arr = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = d.terrain[Math.min(d.terrain.length - 1, Math.floor((y / h) * d.terrain.length))]?.[Math.min(27, Math.floor((x / w) * 28))];
      arr.push(t === 'water' ? 'river' : TERRAIN_IDS.includes(t) ? t : 'grass');
    }
    terrain = encodeTerrain(arr);
  }
  const parties = (Array.isArray(d.parties) ? d.parties : []).map(p => {
    const comp = {};
    for (const [k, n] of Object.entries(p?.composition || {})) if (V1_MAP[k]) comp[V1_MAP[k]] = (comp[V1_MAP[k]] || 0) + n;
    for (const u of units) if (u?.partyId === p?.id && u.alive !== false && V1_MAP[u.type]) comp[V1_MAP[u.type]] = (comp[V1_MAP[u.type]] || 0) + 1;
    return { id: `p${p?.id}`, name: p?.name, factionId: oldToNew[String(p?.factionId)], x: num(p?.x, 600) * scale, y: num(p?.y, 400) * scale, formation: p?.formation, behavior: p?.behavior, composition: comp };
  });
  return {
    schema: 2, name: d.name, age: ageId, factions, parties, seed: 1,
    map: { w, h, size: 'custom', preset: 'plains', terrain },
    objective: { type: d.mode === 'timed' ? 'timed' : 'annihilation', timeLimit: d.mode === 'timed' ? 600 : 0 },
  };
}

export function serializeScenario(s) {
  return JSON.stringify({ ...s, schema: SCHEMA_VERSION, updated: Date.now() });
}

export function parseScenario(json) {
  return validateScenario(typeof json === 'string' ? JSON.parse(json) : json);
}

export function cloneScenario(s) {
  return JSON.parse(JSON.stringify(s));
}

export { AGES };
