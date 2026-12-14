import { makeNoise, createRng } from './rng.js';
import { TERRAIN_CODE, CODE_TERRAIN } from '../data/terrain.js';

export const TILE = 32;

export const MAP_SIZES = {
  small: { name: 'Small (48×30)', w: 48, h: 30 },
  medium: { name: 'Medium (72×44)', w: 72, h: 44 },
  large: { name: 'Large (96×60)', w: 96, h: 60 },
  huge: { name: 'Huge (128×80)', w: 128, h: 80 },
};

export const MAP_PRESETS = {
  plains: 'Open Plains',
  river: 'River Valley',
  coastal: 'Coastal Front',
  desert: 'Desert Expanse',
  winter: 'Winter Front',
  urban: 'Urban Sprawl',
  archipelago: 'Archipelago',
  pass: 'Mountain Pass',
  blank: 'Blank Grassland',
};

// Returns array of terrain ids (row-major).
export function generateTerrain(preset, w, h, seed = 1) {
  const n = makeNoise(`${seed}:${preset}`);
  const n2 = makeNoise(`${seed}:${preset}:b`);
  const rng = createRng(`${seed}:${preset}:r`);
  const t = new Array(w * h).fill('grass');
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < w && y < h) t[y * w + x] = v; };
  const get = (x, y) => t[y * w + x];
  const sc = 0.09;

  const scatter = (kind, threshold, scale = sc, noise = n) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (noise(x * scale, y * scale) > threshold) set(x, y, kind);
    }
  };
  const riverAlong = (vertical, width = 2, bridges = 3) => {
    const len = vertical ? h : w;
    const span = vertical ? w : h;
    let c = span * (0.45 + rng.range(-0.05, 0.05));
    const path = [];
    for (let i = 0; i < len; i++) {
      c += (n2(i * 0.08, 3.3) - 0.5) * 1.4;
      c = Math.max(span * 0.25, Math.min(span * 0.75, c));
      path.push(c);
      for (let k = -Math.floor(width / 2); k < Math.ceil(width / 2); k++) {
        const a = Math.round(c) + k;
        vertical ? set(a, i, 'river') : set(i, a, 'river');
      }
    }
    for (let b = 0; b < bridges; b++) {
      const i = Math.floor(((b + 1) / (bridges + 1)) * len);
      for (let k = -width; k <= width; k++) {
        const a = Math.round(path[i]) + k;
        const [x, y] = vertical ? [a, i] : [i, a];
        if (x >= 0 && y >= 0 && x < w && y < h && get(x, y) === 'river') set(x, y, 'bridge');
      }
    }
  };
  const town = (cx, cy, r) => {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      if (Math.hypot(x - cx, y - cy) <= r && (x % 3 !== 0 || y % 4 === 0) && rng.chance(0.85)) set(x, y, 'urban');
    }
  };

  switch (preset) {
    case 'blank':
      break;
    case 'plains':
      scatter('forest', 0.64);
      scatter('mountain', 0.74, 0.06, n2);
      town(Math.floor(w / 2), Math.floor(h / 2), 2);
      break;
    case 'river':
      scatter('forest', 0.62);
      scatter('mountain', 0.78, 0.07, n2);
      riverAlong(true, 2, 3);
      break;
    case 'coastal': {
      for (let y = 0; y < h; y++) {
        const shore = Math.floor(w * 0.68 + (n2(y * 0.1, 0) - 0.5) * 8);
        for (let x = 0; x < w; x++) {
          if (x > shore + 1) set(x, y, 'ocean');
          else if (x >= shore - 1) set(x, y, 'beach');
        }
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (get(x, y) === 'grass' && n(x * sc, y * sc) > 0.63) set(x, y, 'forest');
      }
      town(Math.floor(w * 0.5), Math.floor(h * 0.3), 3);
      town(Math.floor(w * 0.52), Math.floor(h * 0.72), 2);
      break;
    }
    case 'desert':
      t.fill('desert');
      scatter('mountain', 0.7, 0.07);
      scatter('beach', 0.66, 0.11, n2);
      {
        const ox = Math.floor(w * 0.36), oy = Math.floor(h * 0.24);
        for (let y = oy - 2; y <= oy + 2; y++) for (let x = ox - 3; x <= ox + 3; x++) set(x, y, Math.hypot((x - ox) / 1.5, y - oy) < 1.6 ? 'river' : 'grass');
        town(ox + 6, oy - 4, 2);
      }
      break;
    case 'winter':
      t.fill('snow');
      scatter('forest', 0.6);
      scatter('mountain', 0.72, 0.07, n2);
      riverAlong(false, 2, 2);
      break;
    case 'urban':
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const street = x % 7 === 0 || y % 6 === 0;
        if (!street && n(x * 0.05, y * 0.05) > 0.38) set(x, y, 'urban');
      }
      scatter('forest', 0.74, 0.12, n2);
      break;
    case 'archipelago':
      t.fill('ocean');
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const edge = Math.min(x, y, w - 1 - x, h - 1 - y) / Math.min(w, h);
        const v = n(x * 0.07, y * 0.07) + Math.min(0.12, edge * 0.5);
        if (v > 0.62) set(x, y, n2(x * 0.15, y * 0.15) > 0.6 ? 'forest' : 'grass');
        else if (v > 0.58) set(x, y, 'beach');
      }
      break;
    case 'pass':
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const mid = h / 2 + (n2(x * 0.06, 1) - 0.5) * 8;
        const gap = 4 + n2(x * 0.1, 7) * 3;
        const d = Math.abs(y - mid);
        if (d > gap + 6 && n(x * 0.1, y * 0.1) > 0.3) set(x, y, 'mountain');
        else if (d > gap + 2 && n(x * 0.12, y * 0.12) > 0.55) set(x, y, 'forest');
        else if (d > gap + 3) set(x, y, 'snow');
      }
      // keep deployment zones on the flanks open
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x < 6 || x > w - 7) && get(x, y) === 'mountain') set(x, y, 'snow');
      break;
    default:
      break;
  }
  return t;
}

export function encodeTerrain(arr) {
  return arr.map(t => TERRAIN_CODE[t] || 'g').join('');
}

export function decodeTerrain(str, w, h) {
  const out = new Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = CODE_TERRAIN[str?.[i]] || 'grass';
  return out;
}
