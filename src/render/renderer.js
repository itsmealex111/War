// Canvas 2D battlefield renderer. Reads scenario (edit mode) or simulation (battle mode) state.
import { TILE } from '../sim/mapgen.js';
import { formationSlots, rotate, formationRadius } from '../sim/formations.js';
import { UNIT_BY_ID } from '../data/units.js';
import { SpriteCache, boxSize } from './spriteCache.js';
import { TerrainLayer } from './terrainRenderer.js';
import { Effects } from './effects.js';

const DEG = Math.PI / 180;
const STATE_COLORS = { attacking: '#ff7a5a', engaging: '#ffc35a', retreating: '#ffffff', moving: '#9fd06a', searching: '#9fd06a', idle: '#9ab' };

export class Renderer {
  constructor(canvas, minimap) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimap = minimap;
    this.sprites = new SpriteCache();
    this.terrain = new TerrainLayer();
    this.fx = new Effects();
    this.slotCache = new Map();
    this.weather = { drops: [], fogT: 0 };
    this.dpr = 1;
    this.time = 0;
  }

  resize() {
    const r = this.canvas.parentElement.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cw = Math.max(200, r.width);
    this.ch = Math.max(200, r.height);
    this.canvas.width = Math.round(this.cw * this.dpr);
    this.canvas.height = Math.round(this.ch * this.dpr);
    this.canvas.style.width = this.cw + 'px';
    this.canvas.style.height = this.ch + 'px';
  }

  setMap(w, h, terrainIds) {
    this.terrain.setMap(w, h, terrainIds);
    this.fx.resetDecals(w * TILE, h * TILE, this.terrain.scale);
    this.W = w * TILE; this.H = h * TILE;
  }

  clearBattleLayers() {
    this.fx.resetDecals(this.W, this.H, this.terrain.scale);
  }

  slots(party) {
    const key = party.formation + '|' + JSON.stringify(party.composition);
    let s = this.slotCache.get(key);
    if (!s) {
      s = formationSlots(party.composition, party.formation);
      s.radius = formationRadius(s);
      if (this.slotCache.size > 400) this.slotCache.clear();
      this.slotCache.set(key, s);
    }
    return s;
  }

  // world ↔ screen
  toScreen(cam, x, y) { return { x: (x - cam.x) * cam.zoom + this.cw / 2, y: (y - cam.y) * cam.zoom + this.ch / 2 }; }
  toWorld(cam, sx, sy) { return { x: (sx - this.cw / 2) / cam.zoom + cam.x, y: (sy - this.ch / 2) / cam.zoom + cam.y }; }

  // Translate simulation fx events into particles/decals.
  consume(sim, factionColor) {
    const F = this.fx;
    for (const e of sim.fx) {
      switch (e.k) {
        case 'muzzle': {
          const k = e.kind;
          if (['shell', 'ball', 'musket', 'tracer', 'flak'].includes(k)) {
            const big = k === 'shell' || k === 'ball';
            F.add({ x: e.x, y: e.y, sprite: 'flash', add: true, size: big ? 16 : 7, max: 0.08 });
            if (big || k === 'musket') F.add({ x: e.x + Math.cos(e.a) * 4, y: e.y + Math.sin(e.a) * 4, vx: Math.cos(e.a) * 12, vy: Math.sin(e.a) * 12, sprite: 'smoke', size: big ? 10 : 6, grow: big ? 14 : 10, max: big ? 1.4 : 1, alpha: 0.5 });
          } else if (k === 'laser' || k === 'plasma') F.add({ x: e.x, y: e.y, sprite: k === 'laser' ? 'energy' : 'plasma', add: true, size: 10, max: 0.12 });
          else if (k === 'rocket' || k === 'missile') F.burst(e.x - Math.cos(e.a) * 8, e.y - Math.sin(e.a) * 8, 3, { sprite: 'smoke', size: 7, grow: 12, speed: 14, max: 1.3, alpha: 0.6 });
          break;
        }
        case 'impact': {
          const k = e.kind;
          if (e.splash >= 10 || ['shell', 'rocket', 'missile', 'bomb', 'strike', 'boulder', 'grenade', 'torpedo', 'plasma'].includes(k)) {
            const r = Math.max(e.splash || 0, k === 'missile' ? 14 : k === 'rocket' ? 12 : k === 'shell' ? 10 : 8);
            if (k === 'plasma') { F.add({ x: e.x, y: e.y, sprite: 'plasma', add: true, size: r * 2.4, grow: r, max: 0.35 }); F.add({ x: e.x, y: e.y, kind: 'ring', color: 'rgba(200,150,255,0.7)', size: r * 0.3, grow: r * 2, max: 0.4 }); if (r > 14) F.scorch(e.x, e.y, r * 0.7, 0.3); }
            else if (k === 'boulder') { F.burst(e.x, e.y, 6, { sprite: 'dust', size: r * 0.7, grow: r, speed: r * 1.5, max: 1.4, alpha: 0.7 }); F.burst(e.x, e.y, 5, { kind: 'debris', color: '#5a5448', size: 2, speed: r * 3, max: 0.5 }); F.scorch(e.x, e.y, r * 0.5, 0.25); }
            else F.explosion(e.x, e.y, r, e.water);
          } else if (e.water) {
            F.add({ x: e.x, y: e.y, kind: 'ring', color: 'rgba(230,245,255,0.6)', size: 1, grow: 8, max: 0.5 });
          } else if (k === 'laser') {
            F.add({ x: e.x, y: e.y, sprite: 'energy', add: true, size: 9, max: 0.15 });
          } else if (['tracer', 'musket', 'ball', 'flak'].includes(k)) {
            if (e.hit) F.burst(e.x, e.y, 2, { kind: 'spark', color: '#ffd27a', size: 1, speed: 60, max: 0.18 });
            else F.add({ x: e.x, y: e.y, sprite: 'dust', size: 4, grow: 6, max: 0.6, alpha: 0.6 });
            if (k === 'flak') F.add({ x: e.x, y: e.y, sprite: 'dark', size: 8, grow: 8, max: 1, alpha: 0.6 });
          } else if (!e.hit) F.add({ x: e.x, y: e.y, sprite: 'dust', size: 3, grow: 5, max: 0.5, alpha: 0.5 });
          break;
        }
        case 'melee':
          if (Math.random() < 0.6) F.burst(e.x + (Math.random() - 0.5) * 6, e.y + (Math.random() - 0.5) * 6, 2, { kind: 'spark', color: '#ffeebb', size: 1, speed: 50, max: 0.15 });
          break;
        case 'charge':
          F.burst(e.x, e.y, 5, { sprite: 'dust', size: 8, grow: 10, speed: 30, max: 1, alpha: 0.6 });
          break;
        case 'heal':
          F.add({ x: e.x + (Math.random() - 0.5) * 6, y: e.y - 6, vy: -16, kind: 'plus', max: 0.9, drag: 1 });
          break;
        case 'death': {
          const col = factionColor(e.fi);
          if (e.air) {
            F.explosion(e.x, e.y, Math.max(14, e.size * 0.6));
            F.burst(e.x, e.y, 6, { kind: 'debris', color: '#333', size: 2, speed: 90, max: 0.9 });
            F.scorch(e.x + 6, e.y + 10, e.size * 0.4, 0.35);
          } else if (['armor', 'artillery', 'naval'].includes(e.cls) || e.size >= 18) {
            const r = Math.max(14, e.size * 0.75);
            F.explosion(e.x, e.y, r, e.cls === 'naval');
            if (e.cls !== 'naval') {
              const wreck = this.sprites.get(e.sprite, col, 'wreck');
              const def = UNIT_BY_ID[e.type];
              F.stamp(wreck, e.x, e.y, def ? boxSize(def) : e.size * 2, e.heading, 0.95);
              F.smokeColumn(e.x, e.y, 9 + Math.random() * 6, Math.max(6, e.size * 0.35));
            } else F.smokeColumn(e.x, e.y, 6, e.size * 0.3, false);
          } else {
            F.burst(e.x, e.y, 3, { sprite: 'dust', size: 5, grow: 6, speed: 16, max: 0.8, alpha: 0.6 });
            F.mark(e.x, e.y, col, e.cls === 'cavalry' ? 4.5 : 2.6);
          }
          break;
        }
        default: break;
      }
    }
    sim.fx.length = 0;
  }

  // Spawn trail particles for rockets/missiles/torpedoes each rendered frame.
  trails(sim) {
    for (const p of sim.projectiles) {
      if (p.kind === 'rocket' || p.kind === 'missile') this.fx.add({ x: p.x, y: p.y, sprite: 'smoke', size: 4, grow: 9, max: 0.9, alpha: 0.45 });
      else if (p.kind === 'torpedo') this.fx.add({ x: p.x, y: p.y, kind: 'ring', color: 'rgba(230,245,255,0.35)', size: 1, grow: 4, max: 0.6 });
      else if (p.kind === 'plasma' && Math.random() < 0.5) this.fx.add({ x: p.x, y: p.y, sprite: 'plasma', add: true, size: 6, max: 0.2 });
    }
  }

  draw(view, dt) {
    this.time += dt;
    const { ctx } = this;
    const cam = view.cam;
    const z = cam.zoom;
    this.fx.update(dt);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#0b0f0b';
    ctx.fillRect(0, 0, this.cw, this.ch);
    const ox = this.cw / 2 - cam.x * z, oy = this.ch / 2 - cam.y * z;
    const W = this.W, H = this.H;
    // world transform
    const wt = (a = 1) => ctx.setTransform(this.dpr * z * a, 0, 0, this.dpr * z * a, this.dpr * ox, this.dpr * oy);
    wt();
    // map shadow edge
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-6 / z, -6 / z, W + 12 / z, H + 12 / z);
    ctx.imageSmoothingEnabled = true;
    const ts = this.terrain.scale;
    ctx.drawImage(this.terrain.canvas, 0, 0, this.terrain.canvas.width / ts, this.terrain.canvas.height / ts);
    ctx.drawImage(this.fx.decal, 0, 0, this.fx.decal.width / ts, this.fx.decal.height / ts);

    // visible world rect for culling
    const vx0 = -ox / z - 60, vy0 = -oy / z - 60, vx1 = (this.cw - ox) / z + 60, vy1 = (this.ch - oy) / z + 60;
    const inView = (x, y) => x > vx0 && x < vx1 && y > vy0 && y < vy1;

    if (view.showGrid && z > 0.35) {
      ctx.strokeStyle = 'rgba(220,235,200,0.08)';
      ctx.lineWidth = 1 / z;
      ctx.beginPath();
      const step = z < 0.7 ? TILE * 4 : TILE;
      for (let x = Math.max(0, Math.floor(vx0 / step) * step); x <= Math.min(W, vx1); x += step) { ctx.moveTo(x, Math.max(0, vy0)); ctx.lineTo(x, Math.min(H, vy1)); }
      for (let y = Math.max(0, Math.floor(vy0 / step) * step); y <= Math.min(H, vy1); y += step) { ctx.moveTo(Math.max(0, vx0), y); ctx.lineTo(Math.min(W, vx1), y); }
      ctx.stroke();
      if (z > 0.5) {
        ctx.strokeStyle = 'rgba(220,235,200,0.14)';
        ctx.beginPath();
        for (let x = 0; x <= W; x += TILE * 8) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
        for (let y = 0; y <= H; y += TILE * 8) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
        ctx.stroke();
      }
    }

    this.drawObjectives(view, z);
    if (view.sim) this.drawSim(view, z, inView, wt);
    else this.drawEdit(view, z, inView);

    // Overlays in world space
    if (view.dragRect) {
      const r = view.dragRect;
      ctx.fillStyle = 'rgba(190,230,140,0.08)';
      ctx.strokeStyle = 'rgba(200,240,150,0.85)';
      ctx.lineWidth = 1 / z;
      ctx.setLineDash([5 / z, 4 / z]);
      ctx.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
      ctx.strokeRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
      ctx.setLineDash([]);
    }
    if (view.brush) {
      const b = view.brush;
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.5 / z;
      const r = (b.size - 0.5) * TILE;
      ctx.beginPath();
      if (b.size <= 1) ctx.rect(Math.floor(b.x / TILE) * TILE, Math.floor(b.y / TILE) * TILE, TILE, TILE);
      else ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (view.ghostObjective) {
      ctx.strokeStyle = 'rgba(255,230,140,0.8)';
      ctx.setLineDash([6 / z, 5 / z]);
      ctx.lineWidth = 1.5 / z;
      ctx.beginPath(); ctx.arc(view.ghostObjective.x, view.ghostObjective.y, 110, 0, 7); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Screen-space atmosphere
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const tod = view.timeOfDay;
    if (tod === 'night' || tod === 'dusk') {
      ctx.fillStyle = tod === 'night' ? 'rgba(8,16,40,0.5)' : 'rgba(60,30,40,0.22)';
      ctx.fillRect(0, 0, this.cw, this.ch);
      if (view.sim) { wt(); this.fx.draw(ctx, true); ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); }
    }
    this.drawWeather(view.weather, dt, !!view.sim);
    // vignette
    const g = ctx.createRadialGradient(this.cw / 2, this.ch / 2, Math.min(this.cw, this.ch) * 0.45, this.cw / 2, this.ch / 2, Math.max(this.cw, this.ch) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.cw, this.ch);
    this.drawMinimap(view);
  }

  drawObjectives(view, z) {
    const ctx = this.ctx;
    const objs = view.sim ? view.sim.objectives : view.scn.objectives;
    const teamColor = view.teamColor;
    objs.forEach((o, i) => {
      const owner = view.sim ? o.owner : null;
      const col = owner != null ? teamColor(owner) : '#e9d98a';
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 2 + i);
      ctx.fillStyle = hexA(col, 0.08 + pulse * 0.04);
      ctx.strokeStyle = hexA(col, 0.75);
      ctx.lineWidth = 2 / z;
      ctx.setLineDash([10 / z, 6 / z]);
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      if (view.sim && o.capTeam != null && o.progress > 0 && o.progress < 1) {
        ctx.strokeStyle = teamColor(o.capTeam);
        ctx.lineWidth = 5 / z;
        ctx.beginPath(); ctx.arc(o.x, o.y, o.r + 6 / z, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * o.progress); ctx.stroke();
      }
      // flag
      ctx.fillStyle = '#2b2b26';
      ctx.fillRect(o.x - 1, o.y - 26, 2, 26);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(o.x + 1, o.y - 26); ctx.lineTo(o.x + 16, o.y - 21); ctx.lineTo(o.x + 1, o.y - 16); ctx.fill();
      const fs = Math.max(10, 11 / z);
      ctx.font = `700 ${fs}px Manrope, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillText(o.name.toUpperCase(), o.x + 1, o.y + o.r + fs + 1);
      ctx.fillStyle = col;
      ctx.fillText(o.name.toUpperCase(), o.x, o.y + o.r + fs);
      if (view.selectedObjective === o.id) {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / z;
        ctx.beginPath(); ctx.arc(o.x, o.y, o.r + 4 / z, 0, 7); ctx.stroke();
      }
    });
  }

  drawUnitSprite(def, color, x, y, heading, alpha = 1, z = 1) {
    const ctx = this.ctx;
    const b = boxSize(def);
    const px = b * z;
    if (px < 7) {
      // LOD: simple faction-coloured chevron
      ctx.save();
      ctx.translate(x, y); ctx.rotate(heading);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1 / z;
      const s = Math.max(def.size * 0.55, 3 / z);
      ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * 0.7, -s * 0.75); ctx.lineTo(-s * 0.4, 0); ctx.lineTo(-s * 0.7, s * 0.75); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      return;
    }
    const img = this.sprites.get(def.sprite, color);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);
    ctx.globalAlpha = alpha;
    if (img) ctx.drawImage(img, -b / 2, -b / 2, b, b);
    else { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, def.size / 2, 0, 7); ctx.fill(); }
    ctx.restore();
  }

  baseMarker(def, color, x, y, z, strong = false) {
    const ctx = this.ctx;
    const r = def.size * 0.62 + 1.5;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(x + 1.5, y + 2, r, r * 0.75, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = hexA(color, strong ? 1 : 0.8);
    ctx.lineWidth = Math.max(1.2, (strong ? 2.4 : 1.4) / Math.max(z, 0.6));
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.75, 0, 0, 7); ctx.stroke();
  }

  drawEdit(view, z, inView) {
    const ctx = this.ctx;
    const scn = view.scn;
    const colorOf = view.factionColor;
    for (const p of scn.parties) {
      const slots = this.slots(p);
      const col = colorOf(p.factionId);
      const sel = view.selection.has(p.id);
      const hov = view.hoverParty === p.id;
      const ang = (p.facing || 0) * DEG;
      const R = Math.max(26, (slots.radius || 20) + 10);
      if (!inView(p.x, p.y) && !inView(p.x + R, p.y) && !inView(p.x - R, p.y)) continue;
      // footprint
      ctx.fillStyle = hexA(col, sel ? 0.14 : hov ? 0.1 : 0.05);
      ctx.strokeStyle = hexA(col, sel ? 0.95 : 0.4);
      ctx.lineWidth = (sel ? 2 : 1) / z;
      if (sel) ctx.setLineDash([7 / z, 5 / z]);
      ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      if (sel && view.showRanges) {
        ctx.strokeStyle = hexA(col, 0.35);
        ctx.setLineDash([3 / z, 6 / z]);
        ctx.beginPath(); ctx.arc(p.x, p.y, p.engageRange, 0, 7); ctx.stroke();
        ctx.setLineDash([]);
      }
      // units
      for (const s of slots) {
        const o = rotate(s.dx, s.dy, ang);
        const ux = p.x + o.x, uy = p.y + o.y;
        const bad = s.def.mobility !== 'air' && view.passable && !view.passable(s.def.mobility, ux, uy);
        if (s.def.mobility === 'air') { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(ux + 10, uy + 14, s.def.size * 0.5, s.def.size * 0.3, 0, 0, 7); ctx.fill(); }
        else this.baseMarker(s.def, col, ux, uy, z, sel);
        this.drawUnitSprite(s.def, col, ux, uy, ang, bad ? 0.45 : 1, z);
        if (bad) {
          ctx.strokeStyle = '#ff5a4a'; ctx.lineWidth = 1.6 / z;
          const k = s.def.size * 0.4;
          ctx.beginPath(); ctx.moveTo(ux - k, uy - k); ctx.lineTo(ux + k, uy + k); ctx.moveTo(ux + k, uy - k); ctx.lineTo(ux - k, uy + k); ctx.stroke();
        }
      }
      if (!slots.length) {
        ctx.fillStyle = hexA(col, 0.6);
        ctx.font = `600 ${Math.max(9, 10 / z)}px Manrope, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('EMPTY PARTY', p.x, p.y + 4);
      }
      // facing arrow / rotate handle
      const hx = p.x + Math.cos(ang) * (R + 14), hy = p.y + Math.sin(ang) * (R + 14);
      ctx.strokeStyle = hexA(col, sel ? 1 : 0.5);
      ctx.lineWidth = 2 / z;
      ctx.beginPath(); ctx.moveTo(p.x + Math.cos(ang) * R, p.y + Math.sin(ang) * R); ctx.lineTo(hx, hy); ctx.stroke();
      if (sel && view.selection.size === 1) {
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(hx, hy, 6 / z, 0, 7); ctx.fill();
        ctx.strokeStyle = col; ctx.stroke();
        p._handle = { x: hx, y: hy };
      } else {
        ctx.fillStyle = hexA(col, 0.8);
        ctx.beginPath(); ctx.moveTo(hx + Math.cos(ang) * 7, hy + Math.sin(ang) * 7); ctx.lineTo(hx + Math.cos(ang + 2.4) * 6, hy + Math.sin(ang + 2.4) * 6); ctx.lineTo(hx + Math.cos(ang - 2.4) * 6, hy + Math.sin(ang - 2.4) * 6); ctx.fill();
        p._handle = null;
      }
      this.banner(p.name, col, p.x, p.y - R - 6, z, sel);
    }
    // ghost placement preview
    if (view.ghost) {
      const g = view.ghost;
      const slots = this.slots({ composition: { [g.def.id]: g.count }, formation: 'line' });
      for (const s of slots) {
        const ux = g.x + s.dx, uy = g.y + s.dy;
        const bad = s.def.mobility !== 'air' && view.passable && !view.passable(s.def.mobility, ux, uy);
        this.drawUnitSprite(s.def, bad ? '#d24a3c' : g.color, ux, uy, 0, 0.55, z);
      }
    }
  }

  banner(text, col, x, y, z, strong) {
    const ctx = this.ctx;
    const fs = Math.min(14, Math.max(9, 11 / Math.max(z, 0.55)));
    ctx.font = `700 ${fs}px Manrope, system-ui, sans-serif`;
    const w = ctx.measureText(text).width + 10;
    ctx.fillStyle = strong ? 'rgba(12,16,12,0.9)' : 'rgba(12,16,12,0.65)';
    ctx.fillRect(x - w / 2, y - fs - 3, w, fs + 6);
    ctx.fillStyle = col;
    ctx.fillRect(x - w / 2, y - fs - 3, 3, fs + 6);
    ctx.fillStyle = strong ? '#fff' : '#dfe6d6';
    ctx.textAlign = 'center';
    ctx.fillText(text, x + 1.5, y - 1);
  }

  drawSim(view, z, inView, wt) {
    const ctx = this.ctx;
    const sim = view.sim;
    const a = view.alpha ?? 1;
    const colorOf = fi => view.factionColorIdx(fi);
    const lerp = u => ({ x: u.px + (u.x - u.px) * a, y: u.py + (u.y - u.py) * a });
    const selected = view.selectedUnit;

    // ranges of selected unit
    if (selected && selected.alive) {
      const p = lerp(selected);
      ctx.strokeStyle = 'rgba(255,200,120,0.6)';
      ctx.lineWidth = 1.2 / z;
      ctx.setLineDash([4 / z, 4 / z]);
      ctx.beginPath(); ctx.arc(p.x, p.y, selected.def.range, 0, 7); ctx.stroke();
      ctx.strokeStyle = 'rgba(160,210,255,0.35)';
      ctx.beginPath(); ctx.arc(p.x, p.y, selected.visionEff, 0, 7); ctx.stroke();
      ctx.setLineDash([]);
      if (selected.target?.alive) {
        ctx.strokeStyle = 'rgba(255,120,90,0.7)';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(selected.target.x, selected.target.y); ctx.stroke();
      }
    }
    // selected party highlight
    const selParties = view.selection;
    // Ground & naval units
    for (const u of sim.units) {
      if (!u.alive || u.air) continue;
      const p = lerp(u);
      if (!inView(p.x, p.y)) continue;
      const col = colorOf(u.fi);
      const strong = selParties.has(u.partyId) || u === selected;
      this.baseMarker(u.def, col, p.x, p.y, z, strong);
      this.drawUnitSprite(u.def, col, p.x, p.y, u.heading, 1, z);
    }
    // projectiles (ground)
    this.drawProjectiles(sim, z, inView, false);
    // particles (non-additive below aircraft)
    this.fx.draw(ctx, false);
    // aircraft with shadows
    for (const u of sim.units) {
      if (!u.alive || !u.air) continue;
      const p = lerp(u);
      if (!inView(p.x, p.y)) continue;
      const alt = 16 + u.def.size * 0.3;
      ctx.save();
      ctx.translate(p.x + alt * 0.6, p.y + alt);
      ctx.rotate(u.heading);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(0, 0, u.def.size * 0.55, u.def.size * 0.4, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
    for (const u of sim.units) {
      if (!u.alive || !u.air) continue;
      const p = lerp(u);
      if (!inView(p.x, p.y)) continue;
      const col = colorOf(u.fi);
      this.drawUnitSprite(u.def, col, p.x, p.y, u.heading, 1, z);
      if (selParties.has(u.partyId) || u === selected) {
        ctx.strokeStyle = col; ctx.lineWidth = 1.5 / z;
        ctx.beginPath(); ctx.arc(p.x, p.y, u.def.size * 0.7, 0, 7); ctx.stroke();
      }
    }
    this.drawProjectiles(sim, z, inView, true);
    this.fx.draw(ctx, true);
    // Health bars & status
    if (z > 0.45) {
      for (const u of sim.units) {
        if (!u.alive) continue;
        const show = u.hp < u.maxHp || u === selected || selParties.has(u.partyId);
        if (!show && u.state !== 'retreating') continue;
        const p = lerp(u);
        if (!inView(p.x, p.y)) continue;
        const w = Math.max(10, u.def.size * 1.1), y = p.y - u.def.size * 0.75 - 5;
        const f = u.hp / u.maxHp;
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(p.x - w / 2 - 0.5, y - 0.5, w + 1, 3.4);
        ctx.fillStyle = f > 0.6 ? '#8fd86a' : f > 0.3 ? '#e8c24a' : '#e0583f';
        ctx.fillRect(p.x - w / 2, y, w * f, 2.4);
        if (u.state === 'retreating') {
          ctx.fillStyle = '#fff';
          ctx.fillRect(p.x + w / 2 + 2, y - 6, 1, 8);
          ctx.fillRect(p.x + w / 2 + 3, y - 6, 5, 3);
        }
        if (u === selected) {
          ctx.fillStyle = STATE_COLORS[u.state] || '#fff';
          ctx.beginPath(); ctx.arc(p.x - w / 2 - 4, y + 1.2, 2, 0, 7); ctx.fill();
        }
      }
    }
    // Party banners (alive parties) at moderate zoom
    if (z > 0.3 && view.showLabels) {
      for (const party of sim.parties) {
        if (party.destroyed) continue;
        let x = 0, y = 0, n = 0, minY = Infinity;
        for (const u of party.units) if (u.alive && !u.air) { x += u.x; y += u.y; n++; minY = Math.min(minY, u.y); }
        if (!n) continue;
        x /= n;
        if (!inView(x, minY)) continue;
        this.banner(party.name, colorOf(party.fi), x, minY - 18, z, selParties.has(party.id));
      }
    }
  }

  drawProjectiles(sim, z, inView, airLayer) {
    const ctx = this.ctx;
    for (const p of sim.projectiles) {
      const isAir = p.src?.air || p.kind === 'flak' || p.kind === 'missile';
      if (isAir !== airLayer) continue;
      if (!inView(p.x, p.y)) continue;
      const k = Math.min(1, p.t / p.dur);
      const dist = Math.hypot(p.tx - p.x0, p.ty - p.y0);
      const lift = p.arc ? Math.sin(k * Math.PI) * Math.min(80, dist * 0.18) : 0;
      const x = p.x, y = p.y - lift;
      const hmax = p.arc ? Math.min(80, dist * 0.18) : 0;
      const ang = Math.atan2((p.ty - p.y0) - Math.cos(k * Math.PI) * Math.PI * hmax, p.tx - p.x0);
      switch (p.kind) {
        case 'arrow': case 'bolt': case 'javelin': {
          const L = p.kind === 'javelin' ? 9 : p.kind === 'bolt' ? 6 : 7;
          ctx.strokeStyle = '#3b2a1a'; ctx.lineWidth = 1.1;
          ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * L, y - Math.sin(ang) * L); ctx.lineTo(x, y); ctx.stroke();
          ctx.fillStyle = '#ccc'; ctx.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
          if (p.arc) { ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(p.x - 1, p.y - 1, 2, 2); }
          break;
        }
        case 'stone': case 'grenade': ctx.fillStyle = '#4a463e'; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 7); ctx.fill(); break;
        case 'boulder': case 'ball': {
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, 7); ctx.fill();
          ctx.fillStyle = p.kind === 'ball' ? '#1d1d1b' : '#7d776a'; ctx.beginPath(); ctx.arc(x, y, p.kind === 'ball' ? 2.4 : 4, 0, 7); ctx.fill();
          break;
        }
        case 'shell': case 'strike': {
          ctx.strokeStyle = 'rgba(255,220,150,0.9)'; ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * 8, y - Math.sin(ang) * 8); ctx.lineTo(x, y); ctx.stroke();
          break;
        }
        case 'tracer': case 'musket': case 'flak': {
          ctx.strokeStyle = p.kind === 'musket' ? 'rgba(230,230,210,0.7)' : 'rgba(255,230,120,0.95)'; ctx.lineWidth = 1.2;
          const L = p.kind === 'musket' ? 4 : 10;
          ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * L, y - Math.sin(ang) * L); ctx.lineTo(x, y); ctx.stroke();
          break;
        }
        case 'rocket': case 'missile': {
          ctx.strokeStyle = '#e8e8e0'; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * 6, y - Math.sin(ang) * 6); ctx.lineTo(x, y); ctx.stroke();
          ctx.globalCompositeOperation = 'lighter';
          ctx.drawImage(this.fx.sprites.fire, x - Math.cos(ang) * 7 - 4, y - Math.sin(ang) * 7 - 4, 8, 8);
          ctx.globalCompositeOperation = 'source-over';
          break;
        }
        case 'torpedo': ctx.fillStyle = '#20262a'; ctx.fillRect(x - 2, y - 1, 4, 2); break;
        case 'bomb': ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(x, y, 2.4 * (1.2 - k * 0.6), 0, 7); ctx.fill(); break;
        case 'laser': {
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(120,240,255,0.85)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(p.x0, p.y0); ctx.lineTo(p.tx, p.ty); ctx.stroke();
          ctx.globalCompositeOperation = 'source-over';
          break;
        }
        case 'plasma': {
          ctx.globalCompositeOperation = 'lighter';
          ctx.drawImage(this.fx.sprites.plasma, x - 7, y - 7, 14, 14);
          ctx.globalCompositeOperation = 'source-over';
          break;
        }
        default: ctx.fillStyle = '#ddd'; ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }
  }

  drawWeather(kind, dt, animate) {
    const ctx = this.ctx;
    const w = this.weather;
    if (!kind || kind === 'clear') return;
    const N = kind === 'rain' ? 260 : kind === 'snow' ? 180 : kind === 'sandstorm' ? 140 : 0;
    while (w.drops.length < N) w.drops.push({ x: Math.random() * this.cw, y: Math.random() * this.ch, s: 0.5 + Math.random() });
    if (w.drops.length > N) w.drops.length = N;
    const sp = animate ? 1 : 0.35;
    if (kind === 'rain') {
      ctx.strokeStyle = 'rgba(190,210,230,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (const d of w.drops) {
        d.x += -120 * dt * d.s * sp; d.y += 620 * dt * d.s * sp;
        if (d.y > this.ch) { d.y = -10; d.x = Math.random() * (this.cw + 100); }
        if (d.x < -10) d.x = this.cw + 10;
        ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 3 * d.s, d.y - 14 * d.s);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(40,55,70,0.16)'; ctx.fillRect(0, 0, this.cw, this.ch);
    } else if (kind === 'snow') {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (const d of w.drops) {
        d.x += Math.sin(this.time + d.s * 9) * 18 * dt * sp; d.y += 40 * dt * d.s * sp;
        if (d.y > this.ch) { d.y = -5; d.x = Math.random() * this.cw; }
        ctx.beginPath(); ctx.arc(d.x, d.y, 1.1 + d.s, 0, 7); ctx.fill();
      }
      ctx.fillStyle = 'rgba(220,230,240,0.1)'; ctx.fillRect(0, 0, this.cw, this.ch);
    } else if (kind === 'sandstorm') {
      ctx.fillStyle = 'rgba(190,150,90,0.22)'; ctx.fillRect(0, 0, this.cw, this.ch);
      ctx.strokeStyle = 'rgba(230,200,150,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (const d of w.drops) {
        d.x += 520 * dt * d.s * sp; d.y += 40 * dt * sp;
        if (d.x > this.cw) { d.x = -20; d.y = Math.random() * this.ch; }
        if (d.y > this.ch) d.y = 0;
        ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 18 * d.s, d.y - 1.4);
      }
      ctx.stroke();
    } else if (kind === 'fog') {
      w.fogT += dt * sp;
      for (let i = 0; i < 5; i++) {
        const x = ((i * 0.27 + w.fogT * 0.012 * (1 + i * 0.2)) % 1.4 - 0.2) * this.cw, y = (0.2 + 0.15 * i) * this.ch;
        const r = Math.max(this.cw, this.ch) * 0.45;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(215,222,220,0.32)'); g.addColorStop(1, 'rgba(215,222,220,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, this.cw, this.ch);
      }
    }
  }

  drawMinimap(view) {
    const mc = this.minimap;
    if (!mc) return;
    const g = mc.getContext('2d');
    const mw = mc.width, mh = mc.height;
    g.fillStyle = '#0b0f0b';
    g.fillRect(0, 0, mw, mh);
    const s = Math.min(mw / this.W, mh / this.H);
    const ox = (mw - this.W * s) / 2, oy = (mh - this.H * s) / 2;
    this.miniXform = { s, ox, oy };
    g.imageSmoothingEnabled = true;
    g.drawImage(this.terrain.mini, ox, oy, this.W * s, this.H * s);
    const objs = view.sim ? view.sim.objectives : view.scn.objectives;
    for (const o of objs) {
      g.strokeStyle = o.owner != null ? view.teamColor(o.owner) : '#e9d98a';
      g.lineWidth = 1.5;
      g.beginPath(); g.arc(ox + o.x * s, oy + o.y * s, Math.max(3, o.r * s), 0, 7); g.stroke();
    }
    if (view.sim) {
      for (const u of view.sim.units) {
        if (!u.alive) continue;
        g.fillStyle = view.factionColorIdx(u.fi);
        const r = u.def.size > 20 ? 2.2 : 1.4;
        g.fillRect(ox + u.x * s - r / 2, oy + u.y * s - r / 2, r, r);
      }
    } else {
      for (const p of view.scn.parties) {
        g.fillStyle = view.factionColor(p.factionId);
        g.beginPath(); g.arc(ox + p.x * s, oy + p.y * s, view.selection.has(p.id) ? 3.5 : 2.5, 0, 7); g.fill();
      }
    }
    // camera rect
    const tl = this.toWorld(view.cam, 0, 0), br = this.toWorld(view.cam, this.cw, this.ch);
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 1;
    g.strokeRect(ox + tl.x * s, oy + tl.y * s, (br.x - tl.x) * s, (br.y - tl.y) * s);
  }
}

export function hexA(hex, a) {
  if (!hex || hex[0] !== '#') return `rgba(255,255,255,${a})`;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
