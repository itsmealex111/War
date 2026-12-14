// Bakes the terrain grid into a textured, softly blended offscreen canvas.
import { TERRAIN, TERRAIN_IDS } from '../data/terrain.js';
import { TILE } from '../sim/mapgen.js';

const WATER = new Set(['river', 'ocean']);

function h2(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function hex(c) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgb(a, k = 0) { return `rgb(${Math.max(0, Math.min(255, a[0] + k)) | 0},${Math.max(0, Math.min(255, a[1] + k)) | 0},${Math.max(0, Math.min(255, a[2] + k)) | 0})`; }
const BASE = Object.fromEntries(TERRAIN_IDS.map(t => [t, hex(TERRAIN[t].color)]));

export class TerrainLayer {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.small = document.createElement('canvas');
    this.mini = document.createElement('canvas');
    this.scale = 1;
  }

  setMap(w, h, terrain /* array of ids */) {
    this.w = w; this.h = h; this.terrain = terrain;
    const W = w * TILE, H = h * TILE;
    this.scale = Math.min(1, 4096 / Math.max(W, H));
    this.canvas.width = Math.ceil(W * this.scale);
    this.canvas.height = Math.ceil(H * this.scale);
    this.small.width = w; this.small.height = h;
    this.mini.width = w * 2; this.mini.height = h * 2;
    this.bakeRegion(0, 0, w - 1, h - 1);
  }

  at(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.terrain[y * this.w + x];
  }

  setTile(x, y, t) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    if (this.terrain[y * this.w + x] === t) return false;
    this.terrain[y * this.w + x] = t;
    return true;
  }

  bakeRegion(x0, y0, x1, y1) {
    const { w, h } = this;
    x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(w - 1, x1 + 2); y1 = Math.min(h - 1, y1 + 2);
    // small colour map (1px per tile) for smooth blending + minimap
    const sc = this.small.getContext('2d');
    const img = sc.createImageData(x1 - x0 + 1, y1 - y0 + 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      // Water/bridge pixels borrow a neighbouring land colour so blending never bleeds blue onto land.
      let t = this.at(x, y);
      if (WATER.has(t) || t === 'bridge') {
        let land = null;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const n = this.at(x + dx, y + dy); if (n && !WATER.has(n) && n !== 'bridge') { land = n; break; } }
        t = land || t;
      }
      const c = BASE[t] || BASE.grass;
      const v = (h2(x, y, 7) - 0.5) * 14;
      const i = ((y - y0) * (x1 - x0 + 1) + (x - x0)) * 4;
      img.data[i] = c[0] + v; img.data[i + 1] = c[1] + v; img.data[i + 2] = c[2] + v; img.data[i + 3] = 255;
    }
    sc.putImageData(img, x0, y0);

    const ctx = this.canvas.getContext('2d');
    ctx.save();
    ctx.scale(this.scale, this.scale);
    ctx.beginPath();
    ctx.rect(x0 * TILE, y0 * TILE, (x1 - x0 + 1) * TILE, (y1 - y0 + 1) * TILE);
    ctx.clip();
    // 1. crisp tiles
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      ctx.fillStyle = rgb(BASE[this.at(x, y)], (h2(x, y, 7) - 0.5) * 14);
      ctx.fillRect(x * TILE, y * TILE, TILE + 0.5, TILE + 0.5);
    }
    // 2. smooth blended overlay softens borders
    ctx.globalAlpha = 0.55;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.small, -0.5 * TILE, -0.5 * TILE, w * TILE, h * TILE);
    ctx.drawImage(this.small, 0.5 * TILE, 0.5 * TILE, w * TILE, h * TILE);
    ctx.globalAlpha = 1;
    // water stays crisp (with a soft darker edge toward its centre)
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const t = this.at(x, y);
      if (!WATER.has(t) && t !== 'bridge') continue;
      ctx.fillStyle = rgb(BASE[t === 'bridge' ? 'river' : t], (h2(x, y, 7) - 0.5) * 8);
      ctx.fillRect(x * TILE, y * TILE, TILE + 0.5, TILE + 0.5);
    }
    // 3. details
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.detail(ctx, x, y, this.at(x, y));
    // 4. canopy pass so trees overlap neighbours nicely
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const t = this.at(x, y);
      if (t === 'forest') this.trees(ctx, x, y);
      else if (t === 'mountain') this.peak(ctx, x, y);
    }
    ctx.restore();
    // minimap
    const mc = this.mini.getContext('2d');
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { mc.fillStyle = rgb(BASE[this.at(x, y)] || BASE.grass); mc.fillRect(x * 2, y * 2, 2, 2); }
  }

  detail(ctx, x, y, t) {
    const X = x * TILE, Y = y * TILE;
    const r = k => h2(x, y, k);
    switch (t) {
      case 'grass': {
        ctx.strokeStyle = 'rgba(20,40,15,0.35)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 5; i++) {
          const gx = X + r(i) * TILE, gy = Y + r(i + 10) * TILE;
          ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 1.5, gy - 3); ctx.moveTo(gx, gy); ctx.lineTo(gx + 1.5, gy - 3); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(160,190,110,0.25)';
        for (let i = 0; i < 3; i++) ctx.fillRect(X + r(i + 20) * TILE, Y + r(i + 30) * TILE, 2, 2);
        if (r(40) > 0.93) { ctx.fillStyle = r(41) > 0.5 ? '#e4d66a' : '#d9d2e8'; ctx.beginPath(); ctx.arc(X + r(42) * TILE, Y + r(43) * TILE, 1.4, 0, 7); ctx.fill(); }
        break;
      }
      case 'forest': {
        ctx.fillStyle = 'rgba(10,25,12,0.35)';
        ctx.fillRect(X, Y, TILE, TILE);
        break;
      }
      case 'desert': {
        ctx.strokeStyle = 'rgba(255,235,190,0.28)';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 2; i++) {
          const dy = Y + (0.25 + i * 0.45 + r(i) * 0.15) * TILE;
          ctx.beginPath(); ctx.moveTo(X, dy); ctx.quadraticCurveTo(X + TILE / 2, dy - 4 - r(i + 3) * 3, X + TILE, dy); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(110,80,40,0.2)';
        ctx.beginPath(); ctx.moveTo(X, Y + TILE * 0.55); ctx.quadraticCurveTo(X + TILE / 2, Y + TILE * 0.45, X + TILE, Y + TILE * 0.6); ctx.stroke();
        break;
      }
      case 'mountain': {
        // rocky ground texture; peaks are drawn in a later pass so they overlap neighbours
        ctx.fillStyle = 'rgba(30,28,24,0.18)';
        ctx.fillRect(X, Y, TILE, TILE);
        ctx.fillStyle = 'rgba(200,195,180,0.12)';
        for (let i = 0; i < 4; i++) ctx.fillRect(X + r(i) * TILE, Y + r(i + 9) * TILE, 2.5, 1.5);
        break;
      }
      case 'snow': {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        for (let i = 0; i < 4; i++) ctx.fillRect(X + r(i) * TILE, Y + r(i + 9) * TILE, 1.6, 1.6);
        ctx.fillStyle = 'rgba(120,140,170,0.12)';
        ctx.beginPath(); ctx.ellipse(X + r(30) * TILE, Y + r(31) * TILE, 9, 4, 0, 0, 7); ctx.fill();
        break;
      }
      case 'river':
      case 'ocean': {
        ctx.strokeStyle = t === 'ocean' ? 'rgba(170,210,230,0.16)' : 'rgba(190,225,240,0.22)';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 2; i++) {
          const wy = Y + (0.3 + i * 0.4 + r(i) * 0.1) * TILE, wx = X + r(i + 5) * TILE * 0.4;
          ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 6, wy - 3, wx + 12, wy); ctx.stroke();
        }
        if (t === 'ocean') { ctx.fillStyle = 'rgba(5,20,35,0.18)'; ctx.fillRect(X, Y, TILE, TILE); }
        // shoreline foam
        ctx.strokeStyle = 'rgba(235,245,240,0.55)';
        ctx.lineWidth = 2;
        const land = (dx, dy) => { const n = this.at(x + dx, y + dy); return n && !WATER.has(n) && n !== 'bridge'; };
        ctx.beginPath();
        if (land(0, -1)) { ctx.moveTo(X, Y + 1); ctx.lineTo(X + TILE, Y + 1); }
        if (land(0, 1)) { ctx.moveTo(X, Y + TILE - 1); ctx.lineTo(X + TILE, Y + TILE - 1); }
        if (land(-1, 0)) { ctx.moveTo(X + 1, Y); ctx.lineTo(X + 1, Y + TILE); }
        if (land(1, 0)) { ctx.moveTo(X + TILE - 1, Y); ctx.lineTo(X + TILE - 1, Y + TILE); }
        ctx.stroke();
        break;
      }
      case 'urban': {
        ctx.fillStyle = 'rgba(40,42,38,0.35)';
        ctx.fillRect(X, Y, TILE, TILE);
        const n = 1 + Math.floor(r(1) * 3);
        for (let i = 0; i < n; i++) {
          const bw = TILE * (0.35 + r(i + 2) * 0.35), bh = TILE * (0.3 + r(i + 4) * 0.35);
          const bx = X + 2 + r(i + 6) * (TILE - bw - 4), by = Y + 2 + r(i + 8) * (TILE - bh - 4);
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(bx + 3, by + 3, bw, bh);
          const roofs = ['#8c5a44', '#6f7072', '#9a8c74', '#5b6670', '#7d4a3a'];
          ctx.fillStyle = roofs[Math.floor(r(i + 12) * roofs.length)];
          ctx.fillRect(bx, by, bw, bh);
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(bx, by, bw, bh / 2);
          ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.8;
          ctx.strokeRect(bx, by, bw, bh);
        }
        break;
      }
      case 'beach': {
        ctx.fillStyle = 'rgba(120,95,55,0.3)';
        for (let i = 0; i < 6; i++) ctx.fillRect(X + r(i) * TILE, Y + r(i + 9) * TILE, 1.2, 1.2);
        break;
      }
      case 'bridge': {
        const wl = n => WATER.has(this.at(x + n[0], y + n[1]) || '');
        const vertical = wl([-1, 0]) || wl([1, 0]); // river flows vertically → bridge spans horizontally
        ctx.fillStyle = BASE.river ? rgb(BASE.river) : '#3f7087';
        ctx.fillRect(X, Y, TILE, TILE);
        ctx.fillStyle = '#7a5a38';
        if (vertical) ctx.fillRect(X - 1, Y + 6, TILE + 2, TILE - 12); else ctx.fillRect(X + 6, Y - 1, TILE - 12, TILE + 2);
        ctx.strokeStyle = 'rgba(40,25,10,0.6)'; ctx.lineWidth = 1;
        for (let i = 0; i <= 6; i++) {
          ctx.beginPath();
          if (vertical) { ctx.moveTo(X + i * TILE / 6, Y + 6); ctx.lineTo(X + i * TILE / 6, Y + TILE - 6); }
          else { ctx.moveTo(X + 6, Y + i * TILE / 6); ctx.lineTo(X + TILE - 6, Y + i * TILE / 6); }
          ctx.stroke();
        }
        ctx.strokeStyle = '#3e2a16'; ctx.lineWidth = 2;
        ctx.beginPath();
        if (vertical) { ctx.moveTo(X, Y + 6); ctx.lineTo(X + TILE, Y + 6); ctx.moveTo(X, Y + TILE - 6); ctx.lineTo(X + TILE, Y + TILE - 6); }
        else { ctx.moveTo(X + 6, Y); ctx.lineTo(X + 6, Y + TILE); ctx.moveTo(X + TILE - 6, Y); ctx.lineTo(X + TILE - 6, Y + TILE); }
        ctx.stroke();
        break;
      }
      default: break;
    }
  }

  peak(ctx, x, y) {
    const X = x * TILE, Y = y * TILE;
    const r = k => h2(x, y, k);
    const cx = X + (0.35 + r(2) * 0.3) * TILE, base = Y + TILE * (0.95 + r(4) * 0.2);
    const ht = TILE * (0.85 + r(6) * 0.75), wd = TILE * (0.6 + r(8) * 0.35);
    const skew = (r(12) - 0.5) * wd * 0.5;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.moveTo(cx - wd + 6, base + 4); ctx.lineTo(cx + skew + 8, base - ht + 6); ctx.lineTo(cx + wd + 8, base + 4); ctx.fill();
    const g = 112 + Math.floor(r(14) * 22);
    ctx.fillStyle = `rgb(${g + 6},${g + 4},${g - 6})`;
    ctx.beginPath(); ctx.moveTo(cx - wd, base); ctx.lineTo(cx + skew, base - ht); ctx.lineTo(cx + skew * 0.4 + wd * 0.1, base); ctx.fill();
    ctx.fillStyle = `rgb(${g - 38},${g - 38},${g - 44})`;
    ctx.beginPath(); ctx.moveTo(cx + skew, base - ht); ctx.lineTo(cx + wd, base); ctx.lineTo(cx + skew * 0.4 + wd * 0.1, base); ctx.fill();
    ctx.strokeStyle = 'rgba(20,18,15,0.35)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(cx + skew, base - ht); ctx.lineTo(cx + skew * 0.4 + wd * 0.1, base); ctx.stroke();
    if (ht > TILE * 1.05) {
      const k = 0.32;
      ctx.fillStyle = '#eef1ee';
      ctx.beginPath();
      ctx.moveTo(cx + skew - (wd + skew) * k, base - ht + ht * k);
      ctx.lineTo(cx + skew, base - ht);
      ctx.lineTo(cx + skew + (wd - skew) * k * 0.8, base - ht + ht * k * 0.8);
      ctx.lineTo(cx + skew, base - ht + ht * k * 0.55);
      ctx.fill();
    }
  }

  trees(ctx, x, y) {
    const X = x * TILE, Y = y * TILE;
    const n = 3 + Math.floor(h2(x, y, 50) * 3);
    const snowy = ['snow', 'mountain'].includes(this.at(x, y - 1)) || ['snow'].includes(this.at(x + 1, y));
    for (let i = 0; i < n; i++) {
      const cx = X + (0.15 + h2(x, y, 60 + i) * 0.7) * TILE, cy = Y + (0.15 + h2(x, y, 70 + i) * 0.7) * TILE;
      const rr = 6 + h2(x, y, 80 + i) * 5;
      ctx.fillStyle = 'rgba(0,10,0,0.35)';
      ctx.beginPath(); ctx.arc(cx + 3, cy + 4, rr, 0, 7); ctx.fill();
      const g = 60 + Math.floor(h2(x, y, 90 + i) * 30);
      ctx.fillStyle = `rgb(${g - 30},${g + 30},${g - 25})`;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 7); ctx.fill();
      ctx.fillStyle = snowy ? 'rgba(240,245,245,0.55)' : `rgba(150,190,110,0.35)`;
      ctx.beginPath(); ctx.arc(cx - rr * 0.3, cy - rr * 0.3, rr * 0.5, 0, 7); ctx.fill();
    }
  }
}
