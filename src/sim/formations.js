// Formation slot layout. Slots are in party-local space: +x = forward (facing), +y = right.
// Front ranks: melee infantry, cavalry, armor. Then ranged, support, artillery, then aircraft.
import { UNIT_BY_ID } from '../data/units.js';

const RANK = { infantry: 0, cavalry: 0, armor: 0, naval: 0, ranged: 1, support: 2, artillery: 3, air: 4 };

export function expandComposition(composition) {
  const list = [];
  for (const [id, n] of Object.entries(composition || {})) {
    const def = UNIT_BY_ID[id];
    if (!def) continue;
    const count = Math.max(0, Math.min(500, Math.floor(Number(n) || 0)));
    for (let i = 0; i < count; i++) list.push(def);
  }
  // Stable sort by rank then by original order.
  return list.map((d, i) => ({ d, i })).sort((a, b) => (RANK[a.d.cls] - RANK[b.d.cls]) || (a.i - b.i)).map(x => x.d);
}

// Returns [{def, dx, dy}] centered on the anchor.
export function formationSlots(composition, formation = 'line') {
  const defs = expandComposition(composition);
  const n = defs.length;
  if (!n) return [];
  const gap = formation === 'dispersed' ? 2.3 : 1.35;
  const slots = [];

  const placeRows = (rowWidths) => {
    let idx = 0, x = 0, prevHalf = 0;
    for (let r = 0; idx < n; r++) {
      const cnt = Math.min(rowWidths(r), n - idx);
      const row = defs.slice(idx, idx + cnt);
      const maxS = Math.max(...row.map(d => d.size));
      if (r > 0) x -= (prevHalf + maxS / 2) * gap;
      const lat = maxS * gap;
      row.forEach((d, c) => {
        const off = formation === 'wedge' ? 0 : 0;
        slots.push({ def: d, dx: x + off, dy: (c - (cnt - 1) / 2) * lat });
      });
      prevHalf = maxS / 2;
      idx += cnt;
    }
  };

  switch (formation) {
    case 'column': {
      const cols = Math.max(2, Math.ceil(Math.sqrt(n / 5)));
      placeRows(() => cols);
      // column marches along facing: rows already go backward along -x.
      break;
    }
    case 'wedge': {
      placeRows(r => 2 * r + 1);
      break;
    }
    case 'square': {
      // Hollow square: outer ring of front-rank troops, others inside.
      const maxS = Math.max(...defs.map(d => d.size)) * gap;
      const side = Math.max(2, Math.ceil(n / 4) + 1);
      const ring = [];
      for (let i = 0; i < side; i++) ring.push([i, 0]);
      for (let i = 1; i < side; i++) ring.push([side - 1, i]);
      for (let i = side - 2; i >= 0; i--) ring.push([i, side - 1]);
      for (let i = side - 2; i >= 1; i--) ring.push([0, i]);
      // Interleave around the perimeter so every face is manned evenly.
      const order = [];
      const faces = 4, per = Math.ceil(ring.length / faces);
      for (let k = 0; k < per; k++) for (let f = 0; f < faces; f++) { const j = f * per + k; if (j < ring.length) order.push(ring[j]); }
      defs.forEach((d, i) => {
        if (i < order.length) {
          const [a, b] = order[i];
          slots.push({ def: d, dx: (side - 1) / 2 * maxS - a * maxS, dy: (b - (side - 1) / 2) * maxS });
        } else {
          const k = i - order.length, inner = Math.max(1, side - 2);
          slots.push({ def: d, dx: ((inner - 1) / 2 - (k % inner)) * maxS * 0.8, dy: (Math.floor(k / inner) % inner - (inner - 1) / 2) * maxS * 0.8 });
        }
      });
      break;
    }
    case 'dispersed': {
      const cols = Math.max(3, Math.ceil(Math.sqrt(n * 2)));
      placeRows(() => cols);
      // deterministic jitter
      slots.forEach((s, i) => {
        const a = Math.sin(i * 12.9898) * 43758.5453, b = Math.sin(i * 78.233) * 12543.123;
        s.dx += ((a - Math.floor(a)) - 0.5) * s.def.size * 1.4;
        s.dy += ((b - Math.floor(b)) - 0.5) * s.def.size * 1.4;
      });
      break;
    }
    case 'line':
    default: {
      const cols = Math.max(4, Math.ceil(Math.sqrt(n * 5)));
      placeRows(() => cols);
    }
  }
  // Center on anchor.
  let mx = 0, my = 0;
  for (const s of slots) { mx += s.dx; my += s.dy; }
  mx /= slots.length; my /= slots.length;
  for (const s of slots) { s.dx -= mx; s.dy -= my; }
  return slots;
}

export function rotate(dx, dy, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

export function formationRadius(slots) {
  let r = 0;
  for (const s of slots) r = Math.max(r, Math.hypot(s.dx, s.dy) + s.def.size / 2);
  return r;
}
