import { createScenario, makeParty, validateScenario } from '../src/sim/scenario.js';
import { Simulation, DT } from '../src/sim/simulation.js';
import { encodeTerrain } from '../src/sim/mapgen.js';

// Small blank battlefield with two hostile factions.
export function blankScenario(opts = {}) {
  const s = createScenario({ size: 'small', preset: 'blank', seed: opts.seed ?? 42, age: opts.age || 'medieval' });
  s.morale = opts.morale ?? false;
  if (opts.terrain) s.map.terrain = encodeTerrain(opts.terrain(s.map.w, s.map.h));
  return s;
}

export function party(factionId, x, y, composition, extra = {}) {
  return makeParty({ factionId, x, y, composition, facing: x < 700 ? 0 : 180, behavior: 'aggressive', ...extra });
}

export function run(scn, seconds = 300) {
  const { scenario } = validateScenario(JSON.parse(JSON.stringify(scn)));
  const sim = new Simulation(scenario);
  const steps = Math.ceil(seconds / DT);
  for (let i = 0; i < steps && !sim.ended; i++) sim.step(DT);
  return sim;
}

export function duel(a, b, seconds = 300, opts = {}) {
  const s = blankScenario(opts);
  s.parties = [party('f1', 400, 480, a), party('f2', 1100, 480, b)];
  return run(s, seconds);
}
