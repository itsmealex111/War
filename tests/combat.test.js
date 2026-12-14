import { test } from 'node:test';
import assert from 'node:assert/strict';
import { effectiveness, armorReduction, DAMAGE_MATRIX } from '../src/data/combat.js';
import { UNITS, UNIT_BY_ID, validateUnitDefs } from '../src/data/units.js';
import { duel } from './helpers.js';

test('unit definitions are complete and positive', () => {
  assert.deepEqual(validateUnitDefs(), []);
  assert.ok(UNITS.length >= 70);
  for (const age of ['prehistoric', 'ancient', 'classical', 'medieval', 'renaissance', 'industrial', 'ww1', 'ww2', 'modern', 'future']) {
    assert.ok(UNITS.filter(u => u.age === age).length >= 6, `${age} roster`);
  }
  for (const u of UNITS) assert.ok(DAMAGE_MATRIX[u.dmgType], `${u.id} damage type`);
});

test('counter table: spears beat cavalry, AT beats armor, AA beats air', () => {
  assert.ok(effectiveness('antiCav', 'mounted') > effectiveness('melee', 'mounted') * 2);
  assert.ok(effectiveness('antiArmor', 'heavy') > effectiveness('bullet', 'heavy') * 10);
  assert.ok(effectiveness('antiAir', 'air') > 2);
  assert.equal(effectiveness('melee', 'air'), 0);
  assert.equal(effectiveness('explosive', 'air'), 0);
  assert.equal(effectiveness('torpedo', 'heavy'), 0);
  assert.ok(armorReduction(100) === 0.5 && armorReduction(0) === 0);
});

test('pikemen defeat an equal-cost knight charge', () => {
  const pike = UNIT_BY_ID.pikeman, knight = UNIT_BY_ID.knight;
  const nPike = 16, nKnight = Math.round((nPike * pike.cost) / knight.cost);
  const sim = duel({ pikeman: nPike }, { knight: nKnight });
  assert.ok(sim.ended, 'battle ended');
  assert.deepEqual(sim.result.winners, ['f1']);
});

test('knights defeat equal-cost archers (cavalry counters ranged)', () => {
  const sim = duel({ longbowman: 14 }, { knight: Math.round((14 * 42) / 100) });
  assert.deepEqual(sim.result.winners, ['f2']);
});

test('anti-tank teams beat an equal-cost medium tank group', () => {
  const sim = duel({ at_team: 12 }, { medium_tank: Math.round((12 * 90) / 280) }, 300, { age: 'ww2' });
  assert.deepEqual(sim.result.winners, ['f1']);
});

test('flak guns shoot down an equal-cost bomber force; bombers cannot hit fighters', () => {
  const sim = duel({ flak_gun: 4 }, { bomber: Math.round((4 * 140) / 380) + 0 }, 300, { age: 'ww2' });
  assert.deepEqual(sim.result.winners, ['f1']);
  assert.equal(effectiveness(UNIT_BY_ID.bomber.dmgType, UNIT_BY_ID.fighter.armorClass), 0);
});

test('melee infantry cannot damage aircraft (battle times out, aircraft untouched)', () => {
  const sim = duel({ man_at_arms: 6 }, { biplane: 2 }, 40, { age: 'ww1' });
  const planes = sim.units.filter(u => u.def.id === 'biplane');
  assert.ok(planes.every(p => p.hp === p.maxHp));
});

test('artillery is weak at close range: cavalry overruns unescorted cannons', () => {
  const sim = duel({ bronze_cannon: 4 }, { cuirassier: Math.round((4 * 112) / 96) }, 300, { age: 'renaissance' });
  assert.deepEqual(sim.result.winners, ['f2']);
});

test('heavy tank beats an equal-cost group of riflemen (bullets barely scratch armor)', () => {
  const sim = duel({ heavy_tank: 1 }, { rifle_infantry: Math.round(460 / 60) }, 400, { age: 'ww2' });
  assert.deepEqual(sim.result.winners, ['f1']);
});

test('no single unit type dominates every matchup', () => {
  // For each strong unit we name a cheaper or equal counter that beats it.
  const pairs = [['knight', 'pikeman'], ['medium_tank', 'at_team'], ['bomber', 'flak_gun'], ['mbt', 'atgm_team'], ['attack_heli', 'manpads_team']];
  for (const [strong, counter] of pairs) {
    const a = UNIT_BY_ID[strong], c = UNIT_BY_ID[counter];
    const nA = 3, nC = Math.max(1, Math.round((nA * a.cost) / c.cost));
    const sim = duel({ [counter]: nC }, { [strong]: nA }, 400, { age: a.age });
    assert.deepEqual(sim.result?.winners, ['f1'], `${counter} should counter ${strong}`);
  }
});
