import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankScenario, party, run } from './helpers.js';
import { Simulation, DT } from '../src/sim/simulation.js';
import { validateScenario } from '../src/sim/scenario.js';
import { NavGrid } from '../src/sim/pathfinding.js';
import { TERRAIN_IDS } from '../src/data/terrain.js';
import { TILE } from '../src/sim/mapgen.js';

const riverMap = (bridgeRow) => (w, h) => {
  const t = new Array(w * h).fill('grass');
  for (let y = 0; y < h; y++) for (let x = 23; x <= 24; x++) t[y * w + x] = y === bridgeRow ? 'bridge' : 'river';
  return t;
};

test('units move toward enemies they cannot yet see and close distance', () => {
  const s = blankScenario();
  s.parties = [party('f1', 200, 480, { man_at_arms: 4 }), party('f2', 1300, 480, { man_at_arms: 4 }, { behavior: 'hold' })];
  const { scenario } = validateScenario(s);
  const sim = new Simulation(scenario);
  const x0 = sim.units[0].x;
  for (let i = 0; i < 300; i++) sim.step(DT);
  assert.ok(sim.units[0].x > x0 + 150, 'advanced toward the enemy');
});

test('tanks cannot ford a river: they path across the bridge', () => {
  const s = blankScenario({ age: 'ww2', terrain: riverMap(25) });
  s.parties = [party('f1', 300, 300, { medium_tank: 1 }), party('f2', 1200, 300, { rifle_infantry: 1 }, { behavior: 'hold' })];
  const { scenario } = validateScenario(s);
  const sim = new Simulation(scenario);
  const tank = sim.units[0];
  let crossed = false, onRiver = false;
  for (let i = 0; i < 30 * 120 && !sim.ended; i++) {
    sim.step(DT);
    const tx = Math.floor(tank.x / TILE), ty = Math.floor(tank.y / TILE);
    const tt = TERRAIN_IDS[sim.terrainIdx[ty * sim.w + tx]];
    if (tt === 'river') onRiver = true;
    if (tank.x > 25 * TILE) crossed = true;
  }
  assert.equal(onRiver, false, 'tank never entered river tiles');
  assert.ok(crossed, 'tank reached the far bank via the bridge');
});

test('infantry may ford rivers (slowly)', () => {
  const s = blankScenario({ terrain: riverMap(-1) });
  s.parties = [party('f1', 400, 480, { man_at_arms: 2 }), party('f2', 1200, 480, { man_at_arms: 2 }, { behavior: 'hold' })];
  const sim = run(s, 200);
  assert.ok(sim.ended, 'infantry crossed and fought');
});

test('naval units stay on water; land units never enter ocean', () => {
  const s = blankScenario({ age: 'ww2', terrain: (w, h) => { const t = new Array(w * h).fill('grass'); for (let y = 0; y < h; y++) for (let x = 30; x < w; x++) t[y * w + x] = 'ocean'; return t; } });
  s.parties = [party('f1', 400, 480, { rifle_infantry: 6 }), party('f2', 1300, 480, { destroyer: 1 })];
  const { scenario } = validateScenario(s);
  const sim = new Simulation(scenario);
  for (let i = 0; i < 30 * 60 && !sim.ended; i++) {
    sim.step(DT);
    for (const u of sim.units) {
      if (!u.alive) continue;
      const pass = sim.nav.passable(u.def.mobility, u.x, u.y);
      assert.ok(pass, `${u.def.id} on impassable terrain at ${u.x.toFixed(0)},${u.y.toFixed(0)}`);
    }
  }
});

test('units spawned on impassable terrain are relocated; none outside the map; no NaN', () => {
  const s = blankScenario({ terrain: (w, h) => new Array(w * h).fill('grass').map((g, i) => (i % w < 10 ? 'ocean' : g)) });
  s.parties = [party('f1', 50, 400, { knight: 6 }), party('f2', 99999, -500, { pikeman: 6 })];
  const { scenario } = validateScenario(s);
  const sim = new Simulation(scenario);
  for (const u of sim.units) {
    assert.ok(u.x >= 0 && u.y >= 0 && u.x <= sim.W && u.y <= sim.H);
    assert.ok(sim.nav.passable(u.def.mobility, u.x, u.y));
  }
  for (let i = 0; i < 30 * 30; i++) sim.step(DT);
  assert.ok(sim.units.every(u => Number.isFinite(u.x) && Number.isFinite(u.y) && Number.isFinite(u.hp)));
});

test('A* finds a path around an obstacle and returns null-free waypoints', () => {
  const w = 20, h = 10;
  const idx = new Uint8Array(w * h).fill(TERRAIN_IDS.indexOf('grass'));
  for (let y = 0; y < 8; y++) idx[y * w + 10] = TERRAIN_IDS.indexOf('mountain');
  const nav = new NavGrid(w, h, idx);
  const path = nav.findPath('tracked', 2 * TILE, 2 * TILE, 18 * TILE, 2 * TILE);
  assert.ok(path && path.length >= 2);
  for (const p of path) assert.ok(nav.passable('tracked', p.x, p.y));
  assert.ok(path.some(p => p.y > 8 * TILE), 'detours below the wall');
});

test('hold-position parties never move', () => {
  const s = blankScenario();
  s.parties = [party('f1', 400, 480, { longbowman: 5 }, { behavior: 'hold' }), party('f2', 1200, 480, { man_at_arms: 5 })];
  const { scenario } = validateScenario(s);
  const sim = new Simulation(scenario);
  const start = sim.units.filter(u => u.fi === 0).map(u => [u.x, u.y]);
  for (let i = 0; i < 30 * 10; i++) sim.step(DT);
  sim.units.filter(u => u.fi === 0).forEach((u, i) => assert.ok(Math.hypot(u.x - start[i][0], u.y - start[i][1]) < 25));
});
