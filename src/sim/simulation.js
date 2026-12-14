// Autonomous battle simulation. Pure logic: no DOM, no rendering, deterministic per seed.
// Rendering reads `units`, `projectiles`, `objectives` and drains `fx`; UI reads `events`, `stats`.
import { UNIT_BY_ID } from '../data/units.js';
import { TERRAIN, TERRAIN_IDS, WEATHER, TIME_OF_DAY } from '../data/terrain.js';
import { effectiveness, armorReduction, FORMATIONS } from '../data/combat.js';
import { createRng } from './rng.js';
import { TILE, decodeTerrain } from './mapgen.js';
import { NavGrid } from './pathfinding.js';
import { formationSlots, rotate } from './formations.js';
import { isHostile } from './scenario.js';

export const DT = 1 / 30;
const DEG = Math.PI / 180;
const PROJ_SPEED = { arrow: 330, stone: 270, javelin: 260, bolt: 400, boulder: 210, ball: 380, shell: 560, tracer: 950, musket: 750, grenade: 190, rocket: 400, missile: 480, torpedo: 130, bomb: 150, flak: 650, laser: 2400, plasma: 620, strike: 320 };
const PATH_BUDGET = 40;
const CAPTURE_TIME = 8;
const MAX_TIME = 3600;

export class Simulation {
  constructor(scenario) {
    this.scn = scenario;
    this.rng = createRng(`${scenario.seed}:battle`);
    this.t = 0;
    this.tick = 0;
    this.ended = false;
    this.result = null;
    this.events = [];
    this.fx = [];
    this.projectiles = [];
    this.lastDamageT = 0;
    this.weather = WEATHER[scenario.weather] || WEATHER.clear;
    this.tod = TIME_OF_DAY[scenario.timeOfDay] || TIME_OF_DAY.day;
    this.moraleOn = scenario.morale !== false;

    // Map
    const { w, h } = scenario.map;
    this.w = w; this.h = h;
    this.W = w * TILE; this.H = h * TILE;
    const terr = decodeTerrain(scenario.map.terrain, w, h);
    this.terrainIdx = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) this.terrainIdx[i] = TERRAIN_IDS.indexOf(terr[i]);
    this.nav = new NavGrid(w, h, this.terrainIdx);

    // Factions / hostility
    this.factions = scenario.factions.map((f, i) => ({ ...f, idx: i }));
    this.fIndex = Object.fromEntries(this.factions.map(f => [f.id, f.idx]));
    const F = this.factions.length;
    this.hostile = Array.from({ length: F }, (_, a) => Array.from({ length: F }, (_, b) => isHostile(scenario, this.factions[a].id, this.factions[b].id)));
    this.allyMask = this.factions.map((_, a) => this.factions.reduce((m, _f, b) => (this.hostile[a][b] ? m : m | (1 << b)), 0));

    this.stats = {
      factions: this.factions.map(f => ({ id: f.id, name: f.name, color: f.color, team: f.team, deployed: 0, alive: 0, lost: 0, kills: 0, dmgDealt: 0, dmgTaken: 0, healed: 0, strength0: 0, strength: 0 })),
      types: {},
      samples: [],
      teamScore: {},
    };

    // Objectives
    this.objectives = (scenario.objectives || []).map(o => ({ ...o, owner: null, capTeam: null, progress: 0, contested: false }));
    this.holdTimers = {};

    this.units = [];
    this.parties = [];
    this.spawnWarnings = [];
    this.spawnAll();
    this.cellSize = 96;
    this.grid = new Map();
    this.sample();
    this.logEvent('start', `Battle begins — ${this.units.length} units across ${this.parties.length} parties.`);
  }

  // ── Setup ────────────────────────────────────────────────
  spawnAll() {
    let uid = 1;
    for (const p of this.scn.parties) {
      const fi = this.fIndex[p.factionId];
      if (fi === undefined) continue;
      const slots = formationSlots(p.composition, p.formation);
      if (!slots.length) continue;
      const heading = (p.facing || 0) * DEG;
      const party = {
        id: p.id, name: p.name, def: p, fi, team: this.factions[fi].team,
        ax: p.x, ay: p.y, homeX: p.x, homeY: p.y, heading, units: [],
        brainT: this.rng.range(0, 0.5), goal: null, phase: 'approach', flankSide: 0,
        path: null, pathT: 0, destroyed: false, initial: 0, engagedFrac: 0,
        mobility: 'foot', speed: 1e9, formation: FORMATIONS[p.formation] || FORMATIONS.line,
      };
      // Party anchor mobility = most restrictive ground mobility among members.
      const order = ['wheeled', 'tracked', 'mounted', 'foot', 'hover', 'naval', 'air'];
      let mi = order.length - 1;
      for (const s of slots) mi = Math.min(mi, order.indexOf(s.def.mobility));
      party.mobility = order[mi];
      for (const s of slots) {
        const def = s.def;
        const o = rotate(s.dx, s.dy, heading);
        let x = Math.max(4, Math.min(this.W - 4, p.x + o.x));
        let y = Math.max(4, Math.min(this.H - 4, p.y + o.y));
        if (def.mobility !== 'air') {
          const np = this.nav.nearestPassable(def.mobility, x, y, 14);
          if (!np) { this.spawnWarnings.push(`${def.name} in ${p.name} had no valid ground and was not deployed`); continue; }
          if (np.x !== x || np.y !== y) { x = np.x + this.rng.range(-6, 6); y = np.y + this.rng.range(-6, 6); if (!this.nav.passable(def.mobility, x, y)) { x = np.x; y = np.y; } }
        }
        const u = {
          id: uid++, def, type: def.id, party, partyId: p.id, fi, team: party.team,
          x, y, px: x, py: y, heading, hp: def.hp, maxHp: def.hp, alive: true,
          state: 'idle', target: null, cd: this.rng.range(0, def.cd), slot: { dx: s.dx, dy: s.dy },
          morale: 100, retreatT: 0, path: null, pathGoal: null, pathT: 0, retargetT: this.rng.range(0, 0.4),
          chaseT: 0, bestD: Infinity, ignore: null, ignoreUntil: 0, moved: 0, lastHitT: -99,
          kills: 0, dmgDealt: 0, visionEff: def.vision, spot: 0, deathT: 0, air: def.mobility === 'air',
          stealth: def.tags.includes('stealth'), fearless: def.tags.includes('fearless') || def.mobility === 'air' || def.mobility === 'naval',
          orbit: this.rng.next() < 0.5 ? 1 : -1, healT: 0,
        };
        this.units.push(u);
        party.units.push(u);
        party.speed = Math.min(party.speed, def.speed);
        const fs = this.stats.factions[fi];
        fs.deployed++; fs.alive++; fs.strength0 += def.cost;
        const ts = this.stats.types[def.id] || (this.stats.types[def.id] = { id: def.id, name: def.name, cls: def.cls, count: 0, lost: 0, kills: 0, dmgDealt: 0, cost: def.cost, factions: {} });
        ts.count++;
        ts.factions[p.factionId] = (ts.factions[p.factionId] || 0) + 1;
      }
      party.initial = party.units.length;
      if (party.units.length) this.parties.push(party);
    }
    this.stats.factions.forEach(f => (f.strength = f.strength0));
  }

  // ── Helpers ──────────────────────────────────────────────
  logEvent(kind, text, extra = {}) {
    const e = { t: this.t, kind, text, ...extra };
    this.events.push(e);
    if (this.events.length > 600) this.events.splice(0, this.events.length - 600);
  }
  terrainAt(x, y) {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return TERRAIN.grass;
    return TERRAIN[TERRAIN_IDS[this.terrainIdx[ty * this.w + tx]]];
  }
  buildGrid() {
    const g = this.grid;
    g.clear();
    const cs = this.cellSize;
    for (const u of this.units) {
      if (!u.alive) continue;
      const k = Math.floor(u.x / cs) + Math.floor(u.y / cs) * 4096;
      let arr = g.get(k);
      if (!arr) g.set(k, (arr = []));
      arr.push(u);
    }
  }
  forEachNear(x, y, r, fn) {
    const cs = this.cellSize;
    const x0 = Math.floor((x - r) / cs), x1 = Math.floor((x + r) / cs);
    const y0 = Math.floor((y - r) / cs), y1 = Math.floor((y + r) / cs);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const arr = this.grid.get(cx + cy * 4096);
      if (arr) for (let i = 0; i < arr.length; i++) fn(arr[i]);
    }
  }
  canEngage(u, v) {
    return v.alive && this.hostile[u.fi][v.fi] && effectiveness(u.def.dmgType, v.def.armorClass) > 0;
  }
  detectRange(viewer, target) {
    let r = viewer.visionEff;
    if (!target.air) r *= this.terrainAt(target.x, target.y).conceal;
    if (target.stealth) r = Math.min(r, 170);
    return r;
  }
  isVisible(u, v, d) {
    if (d <= this.detectRange(u, v)) return true;
    return (v.spot & this.allyMask[u.fi]) !== 0;
  }

  // ── Main step ────────────────────────────────────────────
  step(dt = DT) {
    if (this.ended) return;
    this.t += dt;
    this.tick++;
    this.pathBudget = PATH_BUDGET;
    for (const u of this.units) { u.px = u.x; u.py = u.y; }
    this.buildGrid();
    if (this.tick % 15 === 1) this.updateSpotting();
    for (const p of this.parties) {
      p.brainT -= dt;
      if (p.brainT <= 0) { p.brainT = 0.5; this.partyBrain(p); }
      this.moveAnchor(p, dt);
    }
    for (const u of this.units) if (u.alive) this.updateUnit(u, dt);
    this.separate();
    this.updateProjectiles(dt);
    this.updateObjectives(dt);
    if (this.tick % 30 === 0) this.sample();
    if (this.tick % 15 === 0) this.checkEnd();
  }

  updateSpotting() {
    const wv = this.weather.vision * this.tod.vision;
    for (const u of this.units) {
      if (!u.alive) continue;
      u.spot = 0;
      const sight = u.air ? 1.15 : this.terrainAt(u.x, u.y).sight;
      u.visionEff = u.def.vision * wv * sight;
    }
    for (const u of this.units) {
      if (!u.alive) continue;
      const bit = 1 << u.fi;
      this.forEachNear(u.x, u.y, u.visionEff, v => {
        if (v.fi === u.fi || !this.hostile[u.fi][v.fi]) return;
        const d = Math.hypot(v.x - u.x, v.y - u.y);
        if (d <= this.detectRange(u, v)) v.spot |= bit;
      });
    }
  }

  // ── Party AI ────────────────────────────────────────────
  partyBrain(p) {
    const alive = p.units.filter(u => u.alive);
    if (!alive.length) {
      if (!p.destroyed) {
        p.destroyed = true;
        this.logEvent('party', `${p.name} (${this.factions[p.fi].name}) has been wiped out.`, { fi: p.fi });
      }
      return;
    }
    p.engagedFrac = alive.filter(u => u.state === 'attacking' || u.state === 'engaging').length / alive.length;
    const beh = p.def.behavior;
    // Nearest enemy cluster to the anchor
    let ne = null, nd = Infinity;
    for (const v of this.units) {
      if (!v.alive || !this.hostile[p.fi][v.fi]) continue;
      const d = (v.x - p.ax) ** 2 + (v.y - p.ay) ** 2;
      if (d < nd) { nd = d; ne = v; }
    }
    nd = Math.sqrt(nd);
    const objType = this.scn.objective.type;
    const objMode = ['capture', 'territory', 'defend'].includes(objType) && this.objectives.length;
    const isDefender = objType === 'defend' && p.team === this.scn.objective.defenderTeam;

    let goal = null;
    if (beh === 'hold') goal = null;
    else if (beh === 'defensive') {
      if (isDefender || (objMode && objType !== 'defend')) {
        const ob = this.nearestObjective(p.homeX, p.homeY, () => true);
        goal = ob && Math.hypot(ob.x - p.homeX, ob.y - p.homeY) < 700 ? { x: ob.x, y: ob.y } : { x: p.homeX, y: p.homeY };
      } else goal = { x: p.homeX, y: p.homeY };
    } else {
      // Offensive behaviors
      let objGoal = null;
      if (objMode) {
        const ob = isDefender
          ? this.nearestObjective(p.ax, p.ay, o => o.owner !== p.team || o.contested)
          : this.nearestObjective(p.ax, p.ay, o => o.owner !== p.team || o.contested);
        if (ob) objGoal = { x: ob.x, y: ob.y };
        else if (isDefender) { const any = this.nearestObjective(p.ax, p.ay, () => true); if (any) objGoal = { x: any.x, y: any.y }; }
      }
      const enemyGoal = ne ? { x: ne.x, y: ne.y } : null;
      // Prefer objective unless enemies are close.
      goal = objGoal && (!enemyGoal || nd > 450) ? objGoal : enemyGoal || objGoal;
      if (beh === 'flank' && ne && p.phase === 'approach') {
        const ec = this.centroidOfFaction(ne.fi);
        const dx = ec.x - p.ax, dy = ec.y - p.ay;
        const dist = Math.hypot(dx, dy) || 1;
        if (!p.flankSide) {
          const oc = this.centroidOfTeam(p.team);
          const cross = (ec.x - oc.x) * (p.ay - oc.y) - (ec.y - oc.y) * (p.ax - oc.x);
          p.flankSide = cross >= 0 ? 1 : -1;
        }
        const off = Math.min(600, dist * 0.65);
        let fx = ec.x - (dx / dist) * dist * 0.15 + (-dy / dist) * off * p.flankSide;
        let fy = ec.y - (dy / dist) * dist * 0.15 + (dx / dist) * off * p.flankSide;
        fx = Math.max(40, Math.min(this.W - 40, fx)); fy = Math.max(40, Math.min(this.H - 40, fy));
        goal = { x: fx, y: fy };
        if (Math.hypot(fx - p.ax, fy - p.ay) < 120 || nd < 220 || p.engagedFrac > 0.25) {
          p.phase = 'attack';
          this.logEvent('flank', `${p.name} completes its flanking maneuver.`, { fi: p.fi });
        }
      }
    }
    p.goal = goal;
  }

  nearestObjective(x, y, pred) {
    let best = null, bd = Infinity;
    for (const o of this.objectives) {
      if (!pred(o)) continue;
      const d = Math.hypot(o.x - x, o.y - y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  centroidOfFaction(fi) {
    let x = 0, y = 0, n = 0;
    for (const u of this.units) if (u.alive && u.fi === fi) { x += u.x; y += u.y; n++; }
    return n ? { x: x / n, y: y / n } : { x: this.W / 2, y: this.H / 2 };
  }
  centroidOfTeam(team) {
    let x = 0, y = 0, n = 0;
    for (const u of this.units) if (u.alive && u.team === team) { x += u.x; y += u.y; n++; }
    return n ? { x: x / n, y: y / n } : { x: this.W / 2, y: this.H / 2 };
  }

  moveAnchor(p, dt) {
    if (p.destroyed || !p.goal) return;
    const beh = p.def.behavior;
    // Pause the march while a large share of the party is fighting (except aggressive charges).
    if (beh !== 'aggressive' && p.engagedFrac > 0.35) return;
    if (beh === 'aggressive' && p.engagedFrac > 0.6) return;
    // Don't outrun the troops.
    let lag = 0, n = 0;
    for (const u of p.units) {
      if (!u.alive || u.air || u.state === 'attacking' || u.state === 'engaging') continue;
      const s = this.slotPos(u);
      lag += Math.hypot(s.x - u.x, s.y - u.y); n++;
    }
    if (n && lag / n > 70) return;
    const gx = p.goal.x, gy = p.goal.y;
    const dist = Math.hypot(gx - p.ax, gy - p.ay);
    const stopAt = beh === 'defensive' ? 10 : 50;
    if (dist < stopAt) return;
    let tx = gx, ty = gy, onPath = false;
    if (p.mobility !== 'air' && !this.nav.lineClear(p.mobility, p.ax, p.ay, gx, gy)) {
      p.pathT -= dt;
      if (!p.path || p.pathT <= 0 || !p.pathGoal || Math.hypot(p.pathGoal.x - gx, p.pathGoal.y - gy) > 96) {
        p.path = this.nav.findPath(p.mobility, p.ax, p.ay, gx, gy, 9000);
        p.pathGoal = { x: gx, y: gy };
        p.pathT = 3;
      }
      if (p.path && p.path.length) {
        while (p.path.length > 1 && Math.hypot(p.path[0].x - p.ax, p.path[0].y - p.ay) < 24) p.path.shift();
        tx = p.path[0].x; ty = p.path[0].y;
        onPath = true;
      }
    }
    const dx = tx - p.ax, dy = ty - p.ay;
    const d = Math.hypot(dx, dy) || 1;
    const sp = p.speed * 0.92 * p.formation.speed * this.weather.speed * Math.max(0.35, this.nav.speedAt(p.mobility, p.ax, p.ay) || 0.35);
    const step = Math.min(d, sp * dt);
    const nx = p.ax + (dx / d) * step, ny = p.ay + (dy / d) * step;
    // The anchor is virtual: along a computed path it may clip corners; off-path it respects terrain.
    if (onPath || p.mobility === 'air' || this.nav.passable(p.mobility, nx, ny) || !this.nav.passable(p.mobility, p.ax, p.ay)) { p.ax = nx; p.ay = ny; }
    else if (this.nav.passable(p.mobility, nx, p.ay)) p.ax = nx;
    else if (this.nav.passable(p.mobility, p.ax, ny)) p.ay = ny;
    else p.pathT = 0;
    // Turn formation toward travel direction.
    const want = Math.atan2(dy, dx);
    p.heading = turnToward(p.heading, want, 0.8 * dt);
  }

  slotPos(u) {
    const p = u.party;
    const o = rotate(u.slot.dx, u.slot.dy, p.heading);
    return { x: p.ax + o.x, y: p.ay + o.y };
  }

  // ── Unit AI ─────────────────────────────────────────────
  updateUnit(u, dt) {
    const def = u.def;
    const p = u.party;
    const beh = p.def.behavior;
    u.cd -= dt;

    // Morale recovery & retreat
    if (this.moraleOn && !u.fearless) {
      const calm = this.t - u.lastHitT > 3;
      if (u.state === 'retreating') {
        u.morale = Math.min(100, u.morale + 7 * dt);
        u.retreatT -= dt;
        if (u.retreatT <= 0 && u.morale >= 55) { u.state = 'idle'; this.fx.push({ k: 'rally', x: u.x, y: u.y }); }
        else {
          this.moveTo(u, p.homeX + u.slot.dx * 0.6, p.homeY + u.slot.dy * 0.6, dt, 1.1);
          return;
        }
      } else if (calm) u.morale = Math.min(100, u.morale + 3 * dt);
      const threshold = 12 + (100 - p.def.aggression) * 0.18;
      if (u.morale < threshold && u.state !== 'retreating') {
        u.state = 'retreating'; u.retreatT = 5; u.target = null; u.path = null;
        if (!p.routLogged || this.t - p.routLogged > 10) {
          p.routLogged = this.t;
          this.logEvent('morale', `Morale breaks in ${p.name} — troops fall back.`, { fi: u.fi });
        }
        return;
      }
    }

    // Support units heal instead of fighting.
    if (def.heal > 0 && def.dmg <= 0) return this.updateHealer(u, dt);

    // Target acquisition
    u.retargetT -= dt;
    if (u.target && (!u.target.alive || u.target.state === 'destroyed')) u.target = null;
    if (!u.target || u.retargetT <= 0) {
      u.retargetT = 0.35 + this.rng.next() * 0.2;
      const t = this.acquire(u);
      if (t !== u.target) { u.target = t; u.chaseT = 0; u.chaseX = u.x; u.chaseY = u.y; }
    }
    if (def.heal > 0) this.passiveHeal(u, dt);

    const tgt = u.target;
    if (tgt) {
      const d = Math.hypot(tgt.x - u.x, tgt.y - u.y);
      const reach = def.range + (def.range < 40 ? (def.size + tgt.def.size) * 0.45 : 0);
      if (u.air) return this.airAttack(u, tgt, d, reach, dt);
      if (def.minRange > 0 && d < def.minRange) {
        // Too close: back off to firing distance (artillery is vulnerable up close).
        u.state = 'engaging';
        if (beh !== 'hold') {
          const ax = u.x - (tgt.x - u.x) / (d || 1) * 60, ay = u.y - (tgt.y - u.y) / (d || 1) * 60;
          this.moveTo(u, ax, ay, dt, 1);
        }
        return;
      }
      if (d > reach) {
        if (beh === 'hold') { u.target = null; u.state = 'idle'; return; }
        u.state = 'engaging';
        // Give up on unreachable targets.
        // Give up only if we are genuinely stuck (barely moved for 4s), not when detouring.
        u.chaseT += dt;
        if (u.chaseT > 4) {
          const moved = Math.hypot(u.x - u.chaseX, u.y - u.chaseY);
          u.chaseT = 0; u.chaseX = u.x; u.chaseY = u.y;
          if (moved < 12) { u.ignore = tgt; u.ignoreUntil = this.t + 10; u.target = null; return; }
        }
        this.moveTo(u, tgt.x, tgt.y, dt, 1);
        return;
      }
      // In range: fire.
      u.state = 'attacking';
      u.heading = turnToward(u.heading, Math.atan2(tgt.y - u.y, tgt.x - u.x), 6 * dt);
      if (u.cd <= 0) this.fire(u, tgt, d);
      return;
    }

    // No target: follow formation slot (or orbit for aircraft).
    if (u.air) return this.airIdle(u, dt);
    const s = this.slotPos(u);
    const ds = Math.hypot(s.x - u.x, s.y - u.y);
    if (ds > 5) {
      u.state = p.goal && Math.hypot(p.goal.x - p.ax, p.goal.y - p.ay) > 60 ? 'searching' : 'moving';
      this.moveTo(u, s.x, s.y, dt, ds > 60 ? 1.15 : 0.9);
    } else {
      u.state = 'idle';
      u.heading = turnToward(u.heading, p.heading, 2 * dt);
    }
  }

  acquire(u) {
    const def = u.def, p = u.party, beh = p.def.behavior;
    const pri = p.def.priority;
    const leash = beh === 'hold' ? 0 : beh === 'defensive' ? p.def.engageRange : beh === 'aggressive' ? Infinity : p.def.engageRange * (0.6 + p.def.aggression / 100);
    const searchR = Math.max(def.range + 20, beh === 'hold' ? 0 : Math.min(u.visionEff * (0.7 + p.def.aggression / 200), u.air ? 900 : 700));
    let best = null, bestScore = Infinity, curScore = Infinity;
    this.forEachNear(u.x, u.y, searchR, v => {
      if (!this.canEngage(u, v)) return;
      if (v === u.ignore && this.t < u.ignoreUntil) return;
      if (!u.air && v.air === false && def.mobility === 'naval' && false) return;
      const d = Math.hypot(v.x - u.x, v.y - u.y);
      if (d > searchR) return;
      if (beh === 'hold' && d > def.range + 6) return;
      if (!this.isVisible(u, v, d)) return;
      if (leash !== Infinity && d > def.range && Math.hypot(v.x - p.ax, v.y - p.ay) > leash) return;
      // Ground units that cannot reach the target's medium only engage within weapon range.
      if (!u.air && d > def.range && !v.air && v.def.mobility !== def.mobility && !this.nav.passable(def.mobility, v.x, v.y)) return;
      if (!u.air && v.air && d > def.range * 1.05) return;
      const eff = effectiveness(def.dmgType, v.def.armorClass);
      let score = d / (0.5 + eff);
      switch (pri) {
        case 'weakest': score = (v.hp / v.maxHp) * 400 + d * 0.4; break;
        case 'strongest': score = d * 0.6 - v.def.cost * 1.5; break;
        case 'effective': score = d / (0.2 + eff * eff); break;
        case 'infantry': if (v.def.cls === 'infantry' || v.def.cls === 'ranged') score *= 0.25; break;
        case 'cavalry': if (v.def.cls === 'cavalry') score *= 0.25; break;
        case 'armor': if (v.def.cls === 'armor') score *= 0.25; break;
        case 'artillery': if (v.def.cls === 'artillery') score *= 0.25; break;
        case 'air': if (v.air) score *= 0.25; break;
        case 'naval': if (v.def.cls === 'naval') score *= 0.25; break;
        default: break;
      }
      if (d <= def.range) score *= 0.7; // prefer what we can already hit
      if (v === u.target) curScore = score;
      if (score < bestScore) { bestScore = score; best = v; }
    });
    // Stickiness: keep current target unless the new one is clearly better.
    if (u.target && u.target.alive && curScore < Infinity && bestScore > curScore * 0.6) return u.target;
    return best;
  }

  moveTo(u, tx, ty, dt, mul = 1) {
    const def = u.def;
    const mob = def.mobility;
    tx = Math.max(2, Math.min(this.W - 2, tx));
    ty = Math.max(2, Math.min(this.H - 2, ty));
    let wx = tx, wy = ty;
    if (mob !== 'air' && !this.nav.lineClear(mob, u.x, u.y, tx, ty)) {
      u.pathT -= dt;
      const stale = !u.path || !u.path.length || u.pathT <= 0 || !u.pathGoal || Math.hypot(u.pathGoal.x - tx, u.pathGoal.y - ty) > 64;
      if (stale && this.pathBudget > 0) {
        this.pathBudget--;
        u.path = this.nav.findPath(mob, u.x, u.y, tx, ty);
        u.pathGoal = { x: tx, y: ty };
        u.pathT = 2 + this.rng.next();
      }
      if (u.path && u.path.length) {
        while (u.path.length > 1 && Math.hypot(u.path[0].x - u.x, u.path[0].y - u.y) < 10) u.path.shift();
        wx = u.path[0].x; wy = u.path[0].y;
      }
    } else u.path = null;
    const dx = wx - u.x, dy = wy - u.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.5) return;
    const terr = this.nav.speedAt(mob, u.x, u.y) || 0.3;
    let sp = def.speed * terr * this.weather.speed * mul;
    if (u.state !== 'attacking' && u.state !== 'engaging') sp *= u.party.formation.speed;
    const step = Math.min(d, sp * dt);
    let nx = u.x + (dx / d) * step, ny = u.y + (dy / d) * step;
    if (mob !== 'air' && !this.nav.passable(mob, nx, ny)) {
      // Slide along an axis.
      if (this.nav.passable(mob, nx, u.y)) ny = u.y;
      else if (this.nav.passable(mob, u.x, ny)) nx = u.x;
      else { u.pathT = 0; return; }
    }
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) return;
    u.moved += Math.hypot(nx - u.x, ny - u.y);
    u.x = nx; u.y = ny;
    u.heading = turnToward(u.heading, Math.atan2(dy, dx), 5 * dt);
  }

  airAttack(u, tgt, d, reach, dt) {
    const def = u.def;
    u.state = d <= reach ? 'attacking' : 'engaging';
    // Fly toward target; once close, swing around in an orbit.
    const want = Math.atan2(tgt.y - u.y, tgt.x - u.x);
    const orbitR = Math.max(50, reach * 0.55);
    const desired = d < orbitR ? want + u.orbit * Math.PI * 0.5 : want;
    this.flyForward(u, desired, dt, def.speed);
    if (d <= reach && u.cd <= 0) {
      const ang = Math.abs(angDiff(u.heading, want));
      if (ang < 1.3 || def.proj === 'bomb' || def.proj === 'missile') this.fire(u, tgt, d);
    }
  }
  airIdle(u, dt) {
    const p = u.party;
    const cx = p.ax, cy = p.ay;
    const d = Math.hypot(cx - u.x, cy - u.y);
    const want = Math.atan2(cy - u.y, cx - u.x);
    const desired = d < 120 ? want + u.orbit * Math.PI * 0.5 : want;
    u.state = p.goal ? 'searching' : 'idle';
    this.flyForward(u, desired, dt, u.def.speed * 0.75);
  }
  flyForward(u, desired, dt, speed) {
    const turnRate = 2.6 * (110 / Math.max(60, speed)) * (u.def.size > 40 ? 0.4 : 1);
    u.heading = turnToward(u.heading, desired, turnRate * dt);
    const nx = u.x + Math.cos(u.heading) * speed * this.weather.speed * dt;
    const ny = u.y + Math.sin(u.heading) * speed * this.weather.speed * dt;
    u.x = Math.max(10, Math.min(this.W - 10, nx));
    u.y = Math.max(10, Math.min(this.H - 10, ny));
    if (u.x !== nx || u.y !== ny) u.heading += Math.PI * 0.5 * u.orbit * dt * 4;
  }

  updateHealer(u, dt) {
    const p = u.party;
    u.healT -= dt;
    if (u.healT <= 0 || (u.target && (!u.target.alive || u.target.hp >= u.target.maxHp))) {
      u.healT = 0.5;
      let best = null, bs = Infinity;
      this.forEachNear(u.x, u.y, 260, v => {
        if (!v.alive || v === u || v.air || this.hostile[u.fi][v.fi] || v.hp >= v.maxHp) return;
        if (v.def.armorClass === 'heavy' || v.def.cls === 'naval') return;
        const s = Math.hypot(v.x - u.x, v.y - u.y) * (0.3 + v.hp / v.maxHp);
        if (s < bs) { bs = s; best = v; }
      });
      u.target = best;
    }
    const t = u.target;
    if (t) {
      const d = Math.hypot(t.x - u.x, t.y - u.y);
      if (d > u.def.range) { u.state = 'engaging'; this.moveTo(u, t.x, t.y, dt, 1); }
      else {
        u.state = 'attacking';
        const amt = Math.min(t.maxHp - t.hp, u.def.heal * dt);
        t.hp += amt;
        this.stats.factions[u.fi].healed += amt;
        if (this.tick % 20 === 0) this.fx.push({ k: 'heal', x: t.x, y: t.y });
      }
      return;
    }
    const s = this.slotPos(u);
    if (Math.hypot(s.x - u.x, s.y - u.y) > 5) { u.state = 'moving'; this.moveTo(u, s.x, s.y, dt, 1); }
    else u.state = 'idle';
  }
  passiveHeal() { /* combat units with heal tag could self-repair; reserved */ }

  // ── Combat ──────────────────────────────────────────────
  fire(u, tgt, d) {
    const def = u.def;
    u.cd = def.cd * this.rng.range(0.92, 1.08);
    let acc = def.acc * this.weather.accuracy;
    const melee = def.range < 40 && def.proj === 'none';
    if (!melee) {
      if (!tgt.air) acc *= 1 - Math.max(0, this.terrainAt(tgt.x, tgt.y).defense) * 0.6;
      if (tgt.air && def.dmgType !== 'antiAir') acc *= 0.55;
      if (u.state === 'attacking' && u.moved > 0 && !u.air) acc *= 1;
    }
    acc = Math.max(0.05, Math.min(0.98, acc));
    const hit = this.rng.next() < acc;
    let charge = 1;
    if (def.tags.includes('charge') && u.moved > 60) charge = 1.6;
    u.moved = 0;
    const base = def.dmg * charge;
    if (charge > 1) this.fx.push({ k: 'charge', x: tgt.x, y: tgt.y });
    if (melee || def.proj === 'none') {
      this.fx.push({ k: 'melee', x: tgt.x, y: tgt.y, fi: u.fi });
      if (hit) this.applyDamage(u, u.fi, def, tgt, base, 1, tgt.x, tgt.y);
      if (def.splash) this.splash(u, u.fi, def, tgt.x, tgt.y, base, tgt);
      return;
    }
    // Projectile
    let tx = tgt.x, ty = tgt.y;
    if (!hit) {
      const a = this.rng.range(0, Math.PI * 2), r = this.rng.range(14, 30) + d * 0.04;
      tx += Math.cos(a) * r; ty += Math.sin(a) * r;
    }
    const speed = PROJ_SPEED[def.proj] || 500;
    const dist = Math.hypot(tx - u.x, ty - u.y);
    const ox = u.x + Math.cos(u.heading) * def.size * 0.5, oy = u.y + Math.sin(u.heading) * def.size * 0.5;
    this.projectiles.push({
      kind: def.proj, x0: ox, y0: oy, x: ox, y: oy, tx, ty, t: 0, dur: Math.max(0.05, dist / speed),
      target: hit ? tgt : null, src: u, fi: u.fi, def, base, hit, arc: ['boulder', 'ball', 'shell', 'grenade', 'javelin', 'stone', 'arrow', 'strike'].includes(def.proj) && !u.air,
    });
    this.fx.push({ k: 'muzzle', x: ox, y: oy, a: u.heading, kind: def.proj, size: def.size });
  }

  updateProjectiles(dt) {
    const keep = [];
    for (const pr of this.projectiles) {
      pr.t += dt;
      if (pr.target && pr.target.alive) { pr.tx = pr.target.x; pr.ty = pr.target.y; }
      const k = Math.min(1, pr.t / pr.dur);
      pr.x = pr.x0 + (pr.tx - pr.x0) * k;
      pr.y = pr.y0 + (pr.ty - pr.y0) * k;
      if (k < 1) { keep.push(pr); continue; }
      // Impact
      if (pr.hit && pr.target && pr.target.alive) this.applyDamage(pr.src, pr.fi, pr.def, pr.target, pr.base, 1, pr.tx, pr.ty);
      if (pr.def.splash > 0) this.splash(pr.src, pr.fi, pr.def, pr.tx, pr.ty, pr.base, pr.hit ? pr.target : null);
      this.fx.push({ k: 'impact', x: pr.tx, y: pr.ty, kind: pr.kind, splash: pr.def.splash, hit: pr.hit, water: !this.nav.passable('foot', pr.tx, pr.ty) && this.nav.passable('naval', pr.tx, pr.ty) });
    }
    this.projectiles = keep;
  }

  splash(src, fi, def, x, y, base, exclude) {
    const R = def.splash;
    if (!R) return;
    this.forEachNear(x, y, R, v => {
      if (v === exclude || !v.alive || !this.hostile[fi][v.fi]) return;
      if (v.air && !['antiAir', 'energy', 'naval'].includes(def.dmgType)) return;
      const d = Math.hypot(v.x - x, v.y - y);
      if (d > R) return;
      const fall = 0.65 * (1 - d / R) + 0.1;
      this.applyDamage(src, fi, def, v, base, fall * (v.party.formation.splashTaken || 1), x, y);
    });
  }

  applyDamage(src, fi, def, v, base, mul, x, y) {
    if (!v.alive) return;
    const eff = effectiveness(def.dmgType, v.def.armorClass);
    if (eff <= 0) return;
    let dmg = base * eff * mul * (1 - armorReduction(v.def.armor));
    if (!v.air) {
      const tdef = this.terrainAt(v.x, v.y).defense;
      dmg *= 1 - tdef * (def.splash ? 0.5 : 1);
    }
    const sp = src?.party, vp = v.party;
    if (sp) dmg *= sp.formation.dealt;
    dmg *= vp.formation.taken;
    if (def.cls === 'cavalry' || def.mobility === 'mounted') dmg *= vp.formation.vsMounted;
    dmg *= this.rng.range(0.85, 1.15);
    if (!(dmg > 0)) return;
    dmg = Math.min(dmg, v.hp);
    v.hp -= dmg;
    v.lastHitT = this.t;
    this.lastDamageT = this.t;
    const fs = this.stats.factions[fi], vs = this.stats.factions[v.fi];
    fs.dmgDealt += dmg; vs.dmgTaken += dmg;
    const ts = this.stats.types[def.id];
    if (ts) ts.dmgDealt += dmg;
    if (src) src.dmgDealt += dmg;
    if (this.moraleOn && !v.fearless) v.morale -= (dmg / v.maxHp) * 55;
    if (!this.firstBlood) { this.firstBlood = true; this.logEvent('first', `First blood: ${this.factions[fi].name}'s ${def.name} strikes ${this.factions[v.fi].name}.`, { fi }); }
    if (v.hp <= 0.01) this.kill(v, src, fi, def);
  }

  kill(v, src, fi, def) {
    v.alive = false;
    v.hp = 0;
    v.state = 'destroyed';
    v.deathT = this.t;
    v.target = null;
    const fs = this.stats.factions[fi], vs = this.stats.factions[v.fi];
    fs.kills++; vs.lost++; vs.alive--;
    const ts = this.stats.types[def.id];
    if (ts) ts.kills++;
    const vts = this.stats.types[v.def.id];
    if (vts) vts.lost++;
    if (src) src.kills++;
    this.fx.push({ k: 'death', x: v.x, y: v.y, cls: v.def.cls, size: v.def.size, air: v.air, fi: v.fi, heading: v.heading, sprite: v.def.sprite, type: v.def.id });
    if (v.def.cost >= 250) this.logEvent('kill', `${this.factions[fi].name} destroyed a ${v.def.name} (${this.factions[v.fi].name}).`, { fi });
    // Nearby allies lose heart.
    if (this.moraleOn) this.forEachNear(v.x, v.y, 110, w => { if (w.alive && w.fi === v.fi && !w.fearless) w.morale -= 5; });
    if (vs.alive === 0) this.logEvent('eliminated', `${this.factions[v.fi].name} has been eliminated!`, { fi: v.fi });
  }

  separate() {
    // Push overlapping ground/naval units apart (one cheap pass).
    for (const u of this.units) {
      if (!u.alive || u.air) continue;
      const r0 = u.def.size * 0.42;
      let px = 0, py = 0;
      this.forEachNear(u.x, u.y, 40, v => {
        if (v === u || !v.alive || v.air) return;
        const rr = r0 + v.def.size * 0.42;
        const dx = u.x - v.x, dy = u.y - v.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr) return;
        const d = Math.sqrt(d2) || 0.01;
        const push = (rr - d) * 0.25;
        px += (d2 > 0.0001 ? dx / d : (u.id % 2 ? 1 : -1)) * push;
        py += (d2 > 0.0001 ? dy / d : (u.id % 3 ? 1 : -1)) * push;
      });
      if (px || py) {
        const nx = u.x + Math.max(-2, Math.min(2, px)), ny = u.y + Math.max(-2, Math.min(2, py));
        if (this.nav.passable(u.def.mobility, nx, ny) && nx > 0 && ny > 0 && nx < this.W && ny < this.H) { u.x = nx; u.y = ny; }
      }
    }
  }

  // ── Objectives & end conditions ─────────────────────────
  updateObjectives(dt) {
    if (!this.objectives.length) return;
    for (const o of this.objectives) {
      const present = {};
      this.forEachNear(o.x, o.y, o.r, v => {
        if (!v.alive || v.air || v.state === 'retreating') return;
        if (Math.hypot(v.x - o.x, v.y - o.y) > o.r) return;
        present[v.team] = (present[v.team] || 0) + 1;
      });
      const teams = Object.keys(present).map(Number);
      o.contested = teams.length > 1;
      if (teams.length !== 1) continue;
      const team = teams[0];
      const rate = dt / CAPTURE_TIME * Math.min(1.5, 0.5 + present[team] / 6);
      if (o.owner === team) { o.progress = Math.min(1, o.progress + rate); o.capTeam = team; continue; }
      if (o.owner !== null && o.owner !== team) {
        o.progress -= rate;
        if (o.progress <= 0) {
          this.logEvent('objective', `${o.name} has been neutralized.`, { team: o.owner });
          o.owner = null; o.progress = 0; o.capTeam = team;
        }
        continue;
      }
      if (o.capTeam !== team) { o.capTeam = team; o.progress = 0; }
      o.progress += rate;
      if (o.progress >= 1) {
        o.progress = 1; o.owner = team;
        this.logEvent('objective', `${this.teamName(team)} captured ${o.name}.`, { team });
      }
    }
    const type = this.scn.objective.type;
    if (type === 'territory') {
      for (const o of this.objectives) if (o.owner !== null) this.stats.teamScore[o.owner] = (this.stats.teamScore[o.owner] || 0) + dt;
    }
    if (type === 'capture' || type === 'defend') {
      const owners = new Set(this.objectives.map(o => o.owner));
      const sole = owners.size === 1 ? [...owners][0] : null;
      for (const k of Object.keys(this.holdTimers)) if (Number(k) !== sole) this.holdTimers[k] = 0;
      if (sole !== null) this.holdTimers[sole] = (this.holdTimers[sole] || 0) + dt;
    }
  }

  teamName(team) {
    const fs = this.factions.filter(f => f.team === team);
    return fs.length === 1 ? fs[0].name : fs.length ? fs.map(f => f.name).join(' & ') : `Team ${team}`;
  }

  teamStrength() {
    const s = {};
    for (const u of this.units) if (u.alive) s[u.team] = (s[u.team] || 0) + u.def.cost * (u.hp / u.maxHp);
    return s;
  }

  sample() {
    const str = new Array(this.factions.length).fill(0);
    for (const u of this.units) if (u.alive) str[u.fi] += u.def.cost * (u.hp / u.maxHp);
    this.stats.factions.forEach((f, i) => (f.strength = str[i]));
    this.stats.samples.push({ t: Math.round(this.t), s: str.map(v => Math.round(v)) });
  }

  checkEnd() {
    const o = this.scn.objective;
    const aliveF = this.factions.filter(f => this.stats.factions[f.idx].alive > 0);
    let hostilePair = false;
    for (let i = 0; i < aliveF.length && !hostilePair; i++) for (let j = i + 1; j < aliveF.length; j++) if (this.hostile[aliveF[i].idx][aliveF[j].idx]) { hostilePair = true; break; }
    if (!hostilePair) {
      if (!aliveF.length) return this.finish([], 'Mutual destruction — no survivors.');
      return this.finish(aliveF.map(f => f.id), aliveF.length === this.factions.length && this.stats.factions.every(f => f.lost === 0) ? 'No hostile factions on the field.' : 'All hostile forces destroyed.');
    }
    const byTeam = team => this.factions.filter(f => f.team === team && this.stats.factions[f.idx].alive > 0).map(f => f.id);
    if (o.type === 'capture') {
      for (const [team, t] of Object.entries(this.holdTimers)) if (t >= o.holdTime) return this.finish(byTeam(Number(team)), `Held every objective for ${o.holdTime}s.`);
    }
    if (o.type === 'territory') {
      for (const [team, sc] of Object.entries(this.stats.teamScore)) if (sc >= o.scoreLimit) return this.finish(byTeam(Number(team)), `Reached ${o.scoreLimit} territory points.`);
    }
    if (o.type === 'defend') {
      const D = o.defenderTeam;
      for (const [team, t] of Object.entries(this.holdTimers)) if (Number(team) !== D && t >= Math.min(20, o.holdTime)) return this.finish(byTeam(Number(team)), 'Attackers seized every objective.');
      if (!byTeam(D).length) {
        const att = this.factions.filter(f => f.team !== D && this.stats.factions[f.idx].alive > 0);
        return this.finish(att.map(f => f.id), 'Defenders annihilated.');
      }
      if (o.timeLimit && this.t >= o.timeLimit) return this.finish(byTeam(D), 'Defenders held until the time limit.');
    }
    if (o.timeLimit && this.t >= o.timeLimit) return this.finishByStrength('Time limit reached');
    if (this.t - this.lastDamageT > 120 && this.t > 90) return this.finishByStrength('Stalemate — no fighting for two minutes');
    if (this.t >= MAX_TIME) return this.finishByStrength('Maximum battle duration reached');
    return null;
  }

  finishByStrength(reason) {
    const o = this.scn.objective;
    let scores;
    if (o.type === 'territory') scores = { ...this.stats.teamScore };
    else scores = this.teamStrength();
    let bestTeam = null, best = -1, tie = false;
    for (const [team, v] of Object.entries(scores)) {
      if (v > best + 1e-6) { best = v; bestTeam = Number(team); tie = false; } else if (Math.abs(v - best) < 1e-6) tie = true;
    }
    if (bestTeam === null || tie) return this.finish([], `${reason} — draw.`);
    return this.finish(this.factions.filter(f => f.team === bestTeam && this.stats.factions[f.idx].alive > 0).map(f => f.id), `${reason}; ${o.type === 'territory' ? 'most territory points' : 'strongest remaining force'}.`);
  }

  finish(winnerIds, reason) {
    if (this.ended) return this.result;
    this.ended = true;
    this.sample();
    const winners = this.factions.filter(f => winnerIds.includes(f.id));
    const winnerName = winners.length ? winners.map(f => f.name).join(' & ') : 'Draw';
    this.logEvent('end', winners.length ? `Victory: ${winnerName}. ${reason}` : `Battle ends in a draw. ${reason}`);
    const types = Object.values(this.stats.types);
    let mostEffective = null, topDamage = null, topKills = null;
    for (const ty of types) {
      const value = ty.dmgDealt / Math.max(1, ty.count * ty.cost);
      if (ty.dmgDealt > 0 && (!mostEffective || value > mostEffective.value)) mostEffective = { ...ty, value };
      if (!topDamage || ty.dmgDealt > topDamage.dmgDealt) topDamage = ty;
      if (!topKills || ty.kills > topKills.kills) topKills = ty;
    }
    this.result = {
      winners: winners.map(f => f.id), winnerName, reason, duration: this.t,
      factions: this.stats.factions.map(f => ({ ...f })),
      types: types.map(t => ({ ...t })),
      mostEffective, topDamage, topKills,
      timeline: this.events.filter(e => e.kind !== 'start' || true).slice(),
      samples: this.stats.samples.slice(),
      objectives: this.objectives.map(o => ({ name: o.name, owner: o.owner })),
      teamScore: { ...this.stats.teamScore },
      seed: this.scn.seed,
    };
    return this.result;
  }

  // Snapshot used by tests to check determinism.
  fingerprint() {
    let h = 0;
    for (const u of this.units) h = (h * 31 + Math.round(u.x * 10) + Math.round(u.y * 10) * 7 + Math.round(u.hp * 10)) % 2147483647;
    return h;
  }
}

export function turnToward(a, b, maxStep) {
  const d = angDiff(a, b);
  if (Math.abs(d) <= maxStep) return b;
  return a + Math.sign(d) * maxStep;
}
export function angDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Run headless until finished (used by tests and balance checks).
export function runHeadless(scenario, maxSeconds = 900) {
  const sim = new Simulation(scenario);
  const steps = Math.ceil(maxSeconds / DT);
  for (let i = 0; i < steps && !sim.ended; i++) sim.step(DT);
  return sim;
}
