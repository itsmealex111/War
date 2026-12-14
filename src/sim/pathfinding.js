// Grid A* with octile heuristic, binary heap, expansion cap and nearest-reachable fallback.
import { terrainSpeed, TERRAIN_IDS } from '../data/terrain.js';
import { TILE } from './mapgen.js';

export class NavGrid {
  constructor(w, h, terrainIdx) {
    this.w = w;
    this.h = h;
    this.terrain = terrainIdx; // Uint8Array of indices into TERRAIN_IDS
    this.speedCache = {};
  }
  // Per-mobility speed field (Float32Array). Rebuilt lazily when terrain changes.
  speedField(mobility) {
    let f = this.speedCache[mobility];
    if (!f) {
      f = new Float32Array(this.w * this.h);
      for (let i = 0; i < f.length; i++) f[i] = terrainSpeed(TERRAIN_IDS[this.terrain[i]], mobility);
      this.speedCache[mobility] = f;
    }
    return f;
  }
  invalidate() { this.speedCache = {}; }
  speedAt(mobility, x, y) {
    if (mobility === 'air') return 1;
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return 0;
    return this.speedField(mobility)[ty * this.w + tx];
  }
  passable(mobility, x, y) { return this.speedAt(mobility, x, y) > 0; }

  // Is a straight segment traversable? Samples every third of a tile.
  lineClear(mobility, x0, y0, x1, y1) {
    if (mobility === 'air') return true;
    const d = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.ceil(d / (TILE / 4));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (!this.passable(mobility, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
    }
    return true;
  }

  // Nearest passable world point (tile center) to (x,y), searching outward ring by ring.
  nearestPassable(mobility, x, y, maxR = 12) {
    if (this.passable(mobility, x, y)) return { x, y };
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    for (let r = 1; r <= maxR; r++) {
      let best = null, bd = Infinity;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = tx + dx, ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= this.w || ny >= this.h) continue;
        if (this.speedField(mobility)[ny * this.w + nx] <= 0) continue;
        const cx = (nx + 0.5) * TILE, cy = (ny + 0.5) * TILE;
        const d = (cx - x) ** 2 + (cy - y) ** 2;
        if (d < bd) { bd = d; best = { x: cx, y: cy }; }
      }
      if (best) return best;
    }
    return null;
  }

  findPath(mobility, sx, sy, gx, gy, maxExpand = 7000) {
    const w = this.w, h = this.h;
    const field = this.speedField(mobility);
    const clampT = (v, m) => Math.max(0, Math.min(m - 1, v));
    const s = clampT(Math.floor(sy / TILE), h) * w + clampT(Math.floor(sx / TILE), w);
    const g = clampT(Math.floor(gy / TILE), h) * w + clampT(Math.floor(gx / TILE), w);
    if (s === g) return [{ x: gx, y: gy }];
    const gxT = g % w, gyT = (g / w) | 0;
    const N = w * h;
    const gScore = new Float32Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const heap = new MinHeap();
    const hfun = i => {
      const dx = Math.abs((i % w) - gxT), dy = Math.abs(((i / w) | 0) - gyT);
      return (dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy));
    };
    gScore[s] = 0;
    heap.push(s, hfun(s));
    let best = s, bestH = hfun(s), expanded = 0, found = false;
    while (heap.size) {
      const cur = heap.pop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === g) { found = true; break; }
      if (++expanded > maxExpand) break;
      const cx = cur % w, cy = (cur / w) | 0;
      const hc = hfun(cur);
      if (hc < bestH) { bestH = hc; best = cur; }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        const sp = field[ni];
        if (sp <= 0 || closed[ni]) continue;
        if (dx && dy && (field[cy * w + nx] <= 0 || field[ny * w + cx] <= 0)) continue; // no corner cutting
        const cost = (dx && dy ? Math.SQRT2 : 1) / sp;
        const ng = gScore[cur] + cost;
        if (ng < gScore[ni]) {
          gScore[ni] = ng;
          came[ni] = cur;
          heap.push(ni, ng + hfun(ni));
        }
      }
    }
    const end = found ? g : best;
    if (end === s) return null;
    const tiles = [];
    for (let c = end; c !== -1 && c !== s; c = came[c]) tiles.push(c);
    tiles.reverse();
    let pts = tiles.map(i => ({ x: ((i % w) + 0.5) * TILE, y: (((i / w) | 0) + 0.5) * TILE }));
    if (found) pts[pts.length - 1] = { x: gx, y: gy };
    // String-pulling: skip waypoints while the straight line stays clear.
    const out = [];
    let ax = sx, ay = sy, i = 0;
    while (i < pts.length) {
      let j = i;
      while (j + 1 < pts.length && j - i < 12 && this.lineClear(mobility, ax, ay, pts[j + 1].x, pts[j + 1].y)) j++;
      out.push(pts[j]);
      ax = pts[j].x; ay = pts[j].y;
      i = j + 1;
    }
    return out;
  }
}

class MinHeap {
  constructor() { this.k = []; this.p = []; }
  get size() { return this.k.length; }
  push(key, pri) {
    const k = this.k, p = this.p;
    let i = k.length;
    k.push(key); p.push(pri);
    while (i > 0) {
      const par = (i - 1) >> 1;
      if (p[par] <= pri) break;
      k[i] = k[par]; p[i] = p[par];
      i = par;
    }
    k[i] = key; p[i] = pri;
  }
  pop() {
    const k = this.k, p = this.p;
    const top = k[0];
    const lk = k.pop(), lp = p.pop();
    if (k.length) {
      let i = 0;
      const n = k.length;
      for (;;) {
        let l = 2 * i + 1, r = l + 1, m = i;
        let mp = lp;
        if (l < n && p[l] < mp) { m = l; mp = p[l]; }
        if (r < n && p[r] < mp) { m = r; }
        if (m === i) break;
        k[i] = k[m]; p[i] = p[m];
        i = m;
      }
      k[i] = lk; p[i] = lp;
    }
    return top;
  }
}
