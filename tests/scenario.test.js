import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankScenario, party, run } from './helpers.js';
import { validateScenario, serializeScenario, parseScenario, migrateV1, SCHEMA_VERSION } from '../src/sim/scenario.js';
import { Simulation, DT } from '../src/sim/simulation.js';
import { SAMPLE_SCENARIOS } from '../src/data/samples.js';
import { formationSlots } from '../src/sim/formations.js';
import { FORMATIONS } from '../src/data/combat.js';

test('serialize → parse round-trips exactly', () => {
  const s = blankScenario();
  s.parties = [party('f1', 300, 300, { knight: 3, pikeman: 5 }), party('f2', 900, 300, { longbowman: 4 })];
  s.objectives = [{ id: 'o1', name: 'Hill', x: 600, y: 400, r: 90 }];
  s.relations = { 'f1|f2': 'hostile' };
  const a = validateScenario(s).scenario;
  const b = parseScenario(serializeScenario(a)).scenario;
  const strip = x => ({ ...x, updated: 0 });
  assert.deepEqual(strip(b), strip(a));
  assert.equal(b.schema, SCHEMA_VERSION);
});

test('validation sanitizes hostile input', () => {
  const { scenario, warnings } = validateScenario({
    schema: 2, name: '<b>x</b>'.repeat(30), age: 'nonsense', seed: 'abc',
    map: { w: 99999, h: -4, terrain: 42 },
    factions: [{ id: 'a', name: '', color: 'red' }],
    parties: [
      { id: 'p', factionId: 'zzz', x: NaN, y: Infinity, composition: { knight: 1e9, laser_shark: 4, pikeman: -3 }, formation: 'blob', behavior: 'HOLD POSITION' },
      { id: 'p', factionId: 'a', x: 1e9, y: -1e9, composition: {} },
    ],
    objective: { type: 'capture' },
  });
  assert.ok(scenario.name.length <= 60);
  assert.equal(scenario.age, 'medieval');
  assert.ok(scenario.map.w <= 160 && scenario.map.h >= 12);
  assert.equal(scenario.map.terrain.length, scenario.map.w * scenario.map.h);
  assert.ok(scenario.factions.length >= 2, 'missing faction added');
  assert.ok(/^#[0-9a-f]{6}$/i.test(scenario.factions[0].color));
  const [p1, p2] = scenario.parties;
  assert.notEqual(p1.id, p2.id, 'duplicate ids fixed');
  assert.equal(p1.factionId, 'a');
  assert.ok(Number.isFinite(p1.x) && Number.isFinite(p1.y));
  assert.ok(p1.composition.knight <= 300);
  assert.equal(p1.composition.laser_shark, undefined);
  assert.equal(p1.composition.pikeman, undefined);
  assert.equal(p1.formation, 'line');
  assert.equal(p1.behavior, 'hold');
  const W = scenario.map.w * 32, H = scenario.map.h * 32;
  assert.ok(p2.x <= W && p2.y >= 0);
  assert.ok(scenario.objectives.length === 1, 'capture mode gets a default point');
  assert.ok(warnings.length > 0);
  assert.throws(() => validateScenario(null));
  assert.throws(() => parseScenario('{not json'));
});

test('v1 prototype saves migrate to schema v2', () => {
  const v1 = {
    version: 1, name: 'Old', age: 'Medieval Age', mode: 'annihilation',
    factions: [{ id: 1, name: 'Blue', color: '#75a9e5' }, { id: 2, name: 'Red', color: '#df776b' }],
    parties: [{ id: 1, name: 'Army', factionId: 1, composition: { knight: 2 }, x: 300, y: 300, formation: 'Wedge', behavior: 'Aggressive' }],
    units: [{ id: 1, type: 'longbow', partyId: 1, alive: true }],
    terrain: Array.from({ length: 17 }, () => Array.from({ length: 28 }, () => 'grass')),
  };
  const { scenario } = validateScenario(v1);
  assert.equal(scenario.schema, 2);
  assert.equal(scenario.age, 'medieval');
  assert.equal(scenario.parties[0].factionId, 'f1');
  assert.equal(scenario.parties[0].composition.knight, 2);
  assert.equal(scenario.parties[0].composition.longbowman, 1);
  assert.equal(scenario.parties[0].formation, 'wedge');
  assert.ok(migrateV1(v1).map.terrain.length > 0);
});

test('reset: simulation never mutates the scenario, and re-creating restores deployment exactly', () => {
  const s = blankScenario();
  s.parties = [party('f1', 400, 480, { knight: 5 }), party('f2', 1100, 480, { pikeman: 8 })];
  const { scenario } = validateScenario(s);
  const before = JSON.stringify(scenario);
  const a = new Simulation(scenario);
  const spawn = a.units.map(u => [u.x, u.y, u.hp]);
  for (let i = 0; i < 30 * 40; i++) a.step(DT);
  assert.equal(JSON.stringify(scenario), before, 'scenario untouched');
  assert.ok(a.units.some(u => u.hp < u.maxHp || !u.alive), 'battle happened');
  const b = new Simulation(scenario);
  assert.deepEqual(b.units.map(u => [u.x, u.y, u.hp]), spawn, 'fresh sim = original deployment');
});

test('determinism: same seed ⇒ identical battle; different seed ⇒ different details', () => {
  const s = blankScenario({ seed: 7 });
  s.parties = [party('f1', 400, 480, { longbowman: 8, man_at_arms: 6 }), party('f2', 1100, 480, { crossbowman: 8, pikeman: 6 })];
  const a = run(s, 120), b = run(s, 120);
  assert.equal(a.fingerprint(), b.fingerprint());
  assert.equal(a.t, b.t);
  s.seed = 8;
  const c = run(s, 120);
  assert.notEqual(c.fingerprint(), a.fingerprint());
});

test('empty parties and factions without units are handled', () => {
  const s = blankScenario();
  s.parties = [party('f1', 400, 480, {}), party('f2', 1100, 480, { knight: 1 })];
  const sim = run(s, 2);
  assert.equal(sim.units.length, 1);
  assert.ok(sim.ended, 'no hostile pair alive ⇒ ends immediately');
});

test('formations produce one finite slot per unit', () => {
  for (const f of Object.keys(FORMATIONS)) {
    const slots = formationSlots({ knight: 7, longbowman: 13, trebuchet: 2 }, f);
    assert.equal(slots.length, 22, f);
    assert.ok(slots.every(s => Number.isFinite(s.dx) && Number.isFinite(s.dy)), f);
  }
  assert.deepEqual(formationSlots({}, 'line'), []);
});

test('every sample scenario validates and resolves without NaN', () => {
  assert.ok(SAMPLE_SCENARIOS.length >= 3);
  for (const sm of SAMPLE_SCENARIOS) {
    const { scenario, warnings } = validateScenario(sm.build());
    assert.deepEqual(warnings, [], sm.name);
    const sim = run(scenario, 900);
    assert.ok(sim.ended, `${sm.name} ended`);
    assert.ok(sim.result.winnerName);
    assert.ok(sim.units.every(u => Number.isFinite(u.x) && Number.isFinite(u.y)));
  }
});

test('time-limited battles end at the limit and pick the stronger side', () => {
  const s = blankScenario();
  s.objective = { type: 'timed', timeLimit: 20, scoreLimit: 150, holdTime: 30, defenderTeam: 1 };
  s.parties = [party('f1', 200, 200, { knight: 5 }, { behavior: 'hold' }), party('f2', 1300, 800, { knight: 2 }, { behavior: 'hold' })];
  const sim = run(s, 60);
  assert.ok(sim.ended);
  assert.ok(Math.abs(sim.t - 20) < 1);
  assert.deepEqual(sim.result.winners, ['f1']);
});

test('capture point: a side holding the objective wins', () => {
  const s = blankScenario();
  s.objective = { type: 'capture', timeLimit: 0, scoreLimit: 150, holdTime: 10, defenderTeam: 1 };
  s.objectives = [{ id: 'o1', name: 'A', x: 400, y: 480, r: 120 }];
  s.parties = [party('f1', 400, 480, { pikeman: 6 }, { behavior: 'hold' }), party('f2', 1400, 900, { pikeman: 2 }, { behavior: 'hold' })];
  const sim = run(s, 60);
  assert.ok(sim.ended);
  assert.deepEqual(sim.result.winners, ['f1']);
  assert.ok(sim.t < 30);
});

test('performance: 600 units simulate at well under real-time cost', () => {
  const s = blankScenario({ age: 'ww2' });
  s.map.size = 'large';
  const big = validateScenario({ ...s, map: { w: 96, h: 60, preset: 'blank', seed: 1 } }).scenario;
  big.parties = [];
  for (let i = 0; i < 10; i++) {
    big.parties.push(party('f1', 300, 150 + i * 170, { rifle_infantry: 20, mg_team: 4, medium_tank: 3, at_team: 3 }));
    big.parties.push(party('f2', 2700, 150 + i * 170, { rifle_infantry: 20, mg_team: 4, medium_tank: 3, at_team: 3 }));
  }
  const { scenario } = validateScenario(big);
  const sim = new Simulation(scenario);
  assert.equal(sim.units.length, 600);
  const t0 = performance.now();
  const steps = 30 * 30;
  for (let i = 0; i < steps && !sim.ended; i++) sim.step(DT);
  const ms = (performance.now() - t0) / steps;
  assert.ok(ms < 12, `avg ${ms.toFixed(2)} ms/step`);
});
