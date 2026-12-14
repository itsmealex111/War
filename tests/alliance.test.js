import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankScenario, party, run } from './helpers.js';
import { isHostile, makeFaction } from '../src/sim/scenario.js';

test('same-team factions are allied; overrides take precedence', () => {
  const s = blankScenario();
  s.factions.push(makeFaction(2, { team: 1 }));
  assert.equal(isHostile(s, 'f1', 'f3'), false);
  assert.equal(isHostile(s, 'f1', 'f2'), true);
  s.relations['f1|f3'] = 'hostile';
  assert.equal(isHostile(s, 'f1', 'f3'), true);
  s.relations['f1|f2'] = 'allied';
  assert.equal(isHostile(s, 'f1', 'f2'), false);
  assert.equal(isHostile(s, 'f2', 'f2'), false);
});

test('friendly and allied units never damage each other', () => {
  const s = blankScenario({ age: 'renaissance' });
  s.factions.push(makeFaction(2, { team: 1 }));
  // Allies are intermixed with splash artillery firing into melee.
  s.parties = [
    party('f1', 500, 480, { bronze_cannon: 3, musketeer: 8 }),
    party('f3', 650, 480, { tercio_pikeman: 10 }),
    party('f2', 900, 480, { cuirassier: 6 }),
  ];
  const sim = run(s, 200);
  const st = sim.stats.factions;
  // Every point of damage taken by team 1 must come from f2.
  const team1Taken = st[0].dmgTaken + st[2].dmgTaken;
  assert.ok(Math.abs(team1Taken - st[1].dmgDealt) < 1e-6, 'all damage to team 1 came from the enemy');
  assert.ok(Math.abs(st[1].dmgTaken - (st[0].dmgDealt + st[2].dmgDealt)) < 1e-6);
});

test('battle ends when only allied factions remain', () => {
  const s = blankScenario();
  s.factions.push(makeFaction(2, { team: 1 }));
  s.parties = [party('f1', 400, 400, { knight: 6 }), party('f3', 400, 600, { knight: 6 }), party('f2', 1100, 480, { man_at_arms: 4 })];
  const sim = run(s, 300);
  assert.ok(sim.ended);
  assert.deepEqual(sim.result.winners.sort(), ['f1', 'f3']);
});

test('an "allied" override between different teams prevents fighting', () => {
  const s = blankScenario();
  s.relations['f1|f2'] = 'allied';
  s.parties = [party('f1', 600, 480, { knight: 3 }), party('f2', 700, 480, { knight: 3 })];
  const sim = run(s, 5);
  assert.ok(sim.ended, 'no hostile pair ⇒ immediate end');
  assert.equal(sim.stats.factions[0].dmgDealt + sim.stats.factions[1].dmgDealt, 0);
});

test('free-for-all: three hostile factions fight until one remains', () => {
  const s = blankScenario();
  s.factions.push(makeFaction(2, { team: 3 }));
  s.parties = [party('f1', 300, 300, { man_at_arms: 6 }), party('f2', 1200, 300, { man_at_arms: 6 }), party('f3', 750, 800, { man_at_arms: 10 })];
  const sim = run(s, 600);
  assert.ok(sim.ended);
  assert.ok(sim.result.winners.length <= 1);
});
