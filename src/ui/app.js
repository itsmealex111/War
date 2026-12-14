// Application controller: owns the scenario being edited, the camera, tools, input, undo history
// and the simulation lifecycle. Rendering lives in render/, simulation in sim/, DOM panels in panels.js.
import { $, $$, toast, fmtTime, download, slug, hideTooltip } from './dom.js';
import { store } from './store.js';
import { Panels } from './panels.js';
import { showReport, showLibrary, showNewScenario, showHelp, confirmModal } from './modals.js';
import { Renderer } from '../render/renderer.js';
import { Simulation, DT } from '../sim/simulation.js';
import { NavGrid } from '../sim/pathfinding.js';
import { TILE, decodeTerrain, encodeTerrain } from '../sim/mapgen.js';
import { validateScenario, serializeScenario, cloneScenario, makeParty, isHostile, partyUnitCount, uid } from '../sim/scenario.js';
import { formationSlots, formationRadius } from '../sim/formations.js';
import { UNIT_BY_ID } from '../data/units.js';
import { TERRAIN, TERRAIN_IDS, WEATHER, TIME_OF_DAY } from '../data/terrain.js';
import { OBJECTIVE_TYPES } from '../sim/scenario.js';
import { AGE_BY_ID } from '../data/ages.js';
import { buildSample } from '../data/samples.js';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export class App {
  constructor() {
    this.canvas = $('#battlefield');
    this.wrap = $('#canvasWrap');
    this.renderer = new Renderer(this.canvas, $('#minimap'));
    this.scn = null;
    this.sim = null;
    this.running = false;
    this.paused = false;
    this.speed = 1;
    this.acc = 0;
    this.cam = { x: 0, y: 0, zoom: 1 };
    this.tool = 'select';
    this.paintTerrain = 'forest';
    this.brushSize = 2;
    this.selection = new Set();
    this.selectedObjective = null;
    this.selectedUnit = null;
    this.hoverParty = null;
    this.armedUnit = null;
    this.mouse = { x: 0, y: 0, wx: 0, wy: 0, inside: false };
    this.showGrid = true;
    this.showRanges = true;
    this.showLabels = true;
    this.undoStack = [];
    this.redoStack = [];
    this.lastUndoKey = null;
    this.lastUndoT = 0;
    this.drag = null;
    this.keys = new Set();
    this.reportShown = false;
    this.perf = { frames: 0, t: 0, stepMs: 0, fps: 0 };
    this.uiTimer = 0;
    this.panels = new Panels(this);
  }

  // ── Boot ─────────────────────────────────────────────
  init() {
    const prefs = store.prefs();
    this.showGrid = prefs.grid ?? true;
    this.showRanges = prefs.ranges ?? true;
    this.showLabels = prefs.labels ?? true;
    this.renderer.resize();
    new ResizeObserver(() => { this.renderer.resize(); }).observe(this.wrap);
    this.renderer.sprites.loadManifest();
    this.bindCanvas();
    this.bindKeys();
    this.panels.bindStatic();
    const auto = store.loadAutosave();
    if (auto && auto.scenario) {
      this.loadScenario(auto.scenario, auto.warnings, { quiet: !auto.warnings.length });
      toast(`Restored "${auto.scenario.name}"`);
    } else {
      const { scenario } = validateScenario(buildSample('ancient'));
      this.loadScenario(scenario, [], { quiet: true });
      toast('Welcome, Commander. Sample "Ancient Clash" loaded — press RUN BATTLE.');
    }
    this.last = performance.now();
    requestAnimationFrame(t => this.frame(t));
  }

  // ── Scenario management ─────────────────────────────
  loadScenario(scn, warnings = [], opts = {}) {
    this.stopSim(true);
    this.scn = scn;
    this.syncTerrain();
    this.selection.clear();
    this.selectedObjective = null;
    this.selectedUnit = null;
    this.armedUnit = null;
    if (!opts.keepHistory) { this.undoStack = []; this.redoStack = []; }
    if (!this.scn.factions.some(f => f.id === this.activeFaction)) this.activeFaction = this.scn.factions[0].id;
    if (opts.fit !== false) this.fit();
    this.panels.renderAll();
    this.autosave();
    if (warnings.length && !opts.quiet) toast(warnings.slice(0, 3).join(' · '), 'warn');
  }

  syncTerrain() {
    const { w, h } = this.scn.map;
    this.terrainArr = decodeTerrain(this.scn.map.terrain, w, h);
    this.terrainIdx = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) this.terrainIdx[i] = TERRAIN_IDS.indexOf(this.terrainArr[i]);
    this.nav = new NavGrid(w, h, this.terrainIdx);
    this.renderer.setMap(w, h, this.terrainArr);
    this.W = w * TILE; this.H = h * TILE;
  }

  get editing() { return !this.sim; }

  pushUndo(key = null) {
    const now = performance.now();
    if (key && key === this.lastUndoKey && now - this.lastUndoT < 900) { this.lastUndoT = now; return; }
    this.lastUndoKey = key;
    this.lastUndoT = now;
    this.undoStack.push(serializeScenario(this.scn));
    if (this.undoStack.length > 80) this.undoStack.shift();
    this.redoStack.length = 0;
    this.panels.updateUndoButtons();
  }

  // Apply an edit to the scenario with undo + autosave + UI refresh.
  mutate(fn, opts = {}) {
    if (!this.editing) { toast('Reset the battle to edit the scenario', 'warn'); return false; }
    this.pushUndo(opts.key);
    fn(this.scn);
    this.scn.updated = Date.now();
    if (opts.terrain) this.syncTerrain();
    if (opts.render !== false) this.panels.render(opts.render || 'all');
    this.autosave();
    return true;
  }

  restore(json) {
    const { scenario } = validateScenario(JSON.parse(json));
    const terrainChanged = scenario.map.terrain !== this.scn.map.terrain || scenario.map.w !== this.scn.map.w;
    const sel = new Set([...this.selection].filter(id => scenario.parties.some(p => p.id === id)));
    this.scn = scenario;
    if (terrainChanged) this.syncTerrain();
    this.selection = sel;
    this.panels.renderAll();
    this.autosave();
  }
  undo() {
    if (!this.editing || !this.undoStack.length) return;
    this.redoStack.push(serializeScenario(this.scn));
    this.restore(this.undoStack.pop());
    this.lastUndoKey = null;
    this.panels.updateUndoButtons();
    toast('Undo');
  }
  redo() {
    if (!this.editing || !this.redoStack.length) return;
    this.undoStack.push(serializeScenario(this.scn));
    this.restore(this.redoStack.pop());
    this.lastUndoKey = null;
    this.panels.updateUndoButtons();
    toast('Redo');
  }

  autosave() {
    clearTimeout(this._autoT);
    this._autoT = setTimeout(() => {
      const ok = store.autosave(this.scn);
      $('#saveState').textContent = ok ? `AUTOSAVED ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'AUTOSAVE FAILED — STORAGE FULL?';
    }, 400);
  }

  saveToLibrary() {
    if (store.save(this.scn)) toast(`Saved "${this.scn.name}" to your scenario library`);
    else toast('Could not save — browser storage unavailable or full', 'err');
  }

  exportJSON() {
    download(`${slug(this.scn.name)}.aow.json`, JSON.stringify({ ...JSON.parse(serializeScenario(this.scn)) }, null, 1));
    toast('Scenario exported as JSON');
  }

  async importFile(file) {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) return toast('File too large (max 8 MB)', 'err');
    try {
      const raw = JSON.parse(await file.text());
      const { scenario, warnings } = validateScenario(raw);
      scenario.id = uid('scn');
      this.loadScenario(scenario, warnings);
      toast(`Imported "${scenario.name}"${warnings.length ? ` with ${warnings.length} fix-up(s)` : ''}`, warnings.length ? 'warn' : '');
    } catch (e) {
      toast(`Invalid scenario file: ${e.message}`, 'err');
    }
  }

  // ── Party helpers ───────────────────────────────────
  party(id) { return this.scn.parties.find(p => p.id === id); }
  faction(id) { return this.scn.factions.find(f => f.id === id); }
  factionColor(id) { return this.faction(id)?.color || '#cccccc'; }
  selectedParties() { return this.scn.parties.filter(p => this.selection.has(p.id)); }

  clampToMap(p) {
    p.x = Math.max(16, Math.min(this.W - 16, p.x));
    p.y = Math.max(16, Math.min(this.H - 16, p.y));
  }

  nextPartyName(base, factionId) {
    const n = this.scn.parties.filter(p => p.factionId === factionId).length;
    return `${base} ${ROMAN[n % ROMAN.length]}`;
  }

  createParty(x, y, composition = {}, extra = {}) {
    const fid = this.activeFaction || this.scn.factions[0].id;
    const firstId = Object.keys(composition)[0];
    const def = UNIT_BY_ID[firstId];
    let behavior = 'advance', formation = 'line', priority = 'nearest';
    if (def) {
      if (def.cls === 'artillery') { behavior = def.dmgType === 'antiAir' ? 'defensive' : 'hold'; }
      if (def.cls === 'air') { behavior = 'aggressive'; formation = 'dispersed'; }
      if (def.cls === 'cavalry') formation = 'wedge';
      if (def.cls === 'naval') { behavior = 'aggressive'; formation = 'column'; }
      if (def.dmgType === 'antiAir') priority = 'air';
      if (def.dmgType === 'antiArmor') priority = 'armor';
      if (def.dmgType === 'torpedo') priority = 'naval';
    }
    const facing = x < this.W / 2 ? 0 : 180;
    const p = makeParty({
      name: extra.name || this.nextPartyName(def ? plural(def.name) : 'Battle Group', fid),
      factionId: fid, x, y, facing, formation, behavior, priority, composition: { ...composition }, ...extra,
    });
    this.clampToMap(p);
    this.mutate(s => s.parties.push(p));
    this.selection = new Set([p.id]);
    this.selectedObjective = null;
    this.panels.setTab('inspector');
    this.panels.render('all');
    return p;
  }

  duplicateSelection() {
    const ps = this.selectedParties();
    if (!ps.length) return toast('Select a party to duplicate');
    const ids = [];
    this.mutate(s => {
      for (const p of ps) {
        const c = { ...cloneScenario(p), id: uid('p'), name: `${p.name} (copy)`, x: p.x + 60, y: p.y + 60 };
        this.clampToMap(c);
        s.parties.push(c);
        ids.push(c.id);
      }
    });
    this.selection = new Set(ids);
    this.panels.render('all');
    toast(`Duplicated ${ids.length} part${ids.length > 1 ? 'ies' : 'y'}`);
  }

  deleteSelection() {
    if (this.selectedObjective) {
      const id = this.selectedObjective;
      this.mutate(s => { s.objectives = s.objectives.filter(o => o.id !== id); });
      this.selectedObjective = null;
      this.panels.render('all');
      return;
    }
    const ids = [...this.selection];
    if (!ids.length) return;
    this.mutate(s => { s.parties = s.parties.filter(p => !this.selection.has(p.id)); });
    this.selection.clear();
    this.panels.render('all');
    toast(`Deleted ${ids.length} part${ids.length > 1 ? 'ies' : 'y'} — Ctrl+Z to undo`);
  }

  rotateSelection(deg) {
    const ps = this.selectedParties();
    if (!ps.length) return;
    this.mutate(() => ps.forEach(p => { p.facing = ((Math.round(p.facing + deg) % 360) + 360) % 360; }), { key: 'rotate', render: 'inspector' });
  }

  addUnitToSelected(unitId, n = 1) {
    const ps = this.selectedParties();
    if (!ps.length) { toast('Select a party first, or click the unit and then the map'); return; }
    this.mutate(() => ps.forEach(p => { p.composition[unitId] = Math.min(300, (p.composition[unitId] || 0) + n); }), { key: 'add:' + unitId });
  }

  addObjective(x, y) {
    if (this.scn.objectives.length >= 12) return toast('Maximum 12 objective points', 'warn');
    const n = this.scn.objectives.length;
    const o = { id: uid('o'), name: `Point ${String.fromCharCode(65 + n)}`, x, y, r: 110 };
    this.mutate(s => {
      s.objectives.push(o);
      if (s.objective.type === 'annihilation' || s.objective.type === 'timed') s.objective.type = 'capture';
    });
    this.selectedObjective = o.id;
    this.selection.clear();
    this.panels.setTab('inspector');
    this.panels.render('all');
    if (n === 0) toast(`Objective placed — battle mode set to ${OBJECTIVE_TYPES[this.scn.objective.type].name}`);
  }

  // ── Simulation lifecycle ────────────────────────────
  canRun() {
    const counts = {};
    for (const p of this.scn.parties) counts[p.factionId] = (counts[p.factionId] || 0) + partyUnitCount(p);
    const armed = Object.keys(counts).filter(k => counts[k] > 0);
    for (let i = 0; i < armed.length; i++) for (let j = i + 1; j < armed.length; j++) if (isHostile(this.scn, armed[i], armed[j])) return null;
    if (armed.length < 2) return 'Deploy units for at least two factions before running the battle.';
    return 'The deployed factions are all allied — set at least two to different teams or hostile.';
  }

  run() {
    if (this.sim && !this.sim.ended) { this.paused = !this.paused; this.panels.updateSimControls(); return; }
    if (this.sim && this.sim.ended) this.stopSim();
    const err = this.canRun();
    if (err) return toast(err, 'warn');
    const { scenario, warnings } = validateScenario(cloneScenario(this.scn));
    this.sim = new Simulation(scenario);
    this.running = true;
    this.paused = false;
    this.acc = 0;
    this.reportShown = false;
    this.selectedUnit = null;
    this.selectedObjective = null;
    this.armedUnit = null;
    this.setTool(this.tool === 'pan' ? 'pan' : 'select');
    this.renderer.clearBattleLayers();
    this.logCursor = 0;
    document.body.classList.add('sim-active');
    this.panels.renderAll();
    const sw = [...warnings, ...this.sim.spawnWarnings];
    toast(sw.length ? `Battle started — ${sw[0]}` : `Battle started: ${this.sim.units.length} units engaged`, sw.length ? 'warn' : '');
  }

  stopSim(silent = false) {
    if (!this.sim) return;
    this.sim = null;
    this.running = false;
    this.paused = false;
    this.selectedUnit = null;
    this.renderer.clearBattleLayers();
    document.body.classList.remove('sim-active');
    $('#bannerOverlay').hidden = true;
    if (!silent) { this.panels.renderAll(); toast('Battle reset — deployment restored'); }
  }

  reset() { if (this.sim) this.stopSim(); }

  setSpeed(s) {
    this.speed = s;
    $$('#speedSeg button').forEach(b => b.classList.toggle('active', Number(b.dataset.speed) === s));
  }

  onBattleEnd() {
    this.reportShown = true;
    this.panels.updateSimControls();
    this.panels.render('bottom');
    const r = this.sim.result;
    const ov = $('#bannerOverlay');
    const col = r.winners.length ? this.sim.factions.find(f => f.id === r.winners[0]).color : '#ccc';
    ov.innerHTML = `<h3 style="color:${col}">${r.winners.length ? 'VICTORY — ' : ''}${escapeHtml(r.winnerName)}</h3><p>${escapeHtml(r.reason)} · ${fmtTime(r.duration)}</p><div class="btn-row" style="justify-content:center"><button class="btn primary" id="ovReport">View Battle Report</button><button class="btn ghost" id="ovReset">Reset Deployment</button></div>`;
    ov.hidden = false;
    $('#ovReport').onclick = () => showReport(this, r);
    $('#ovReset').onclick = () => this.reset();
    setTimeout(() => { if (this.sim && this.sim.result === r) showReport(this, r); }, 900);
  }

  // ── Camera ───────────────────────────────────────────
  fit() {
    const r = this.renderer;
    const z = Math.min(r.cw / (this.W + 80), r.ch / (this.H + 80));
    this.cam = { x: this.W / 2, y: this.H / 2, zoom: Math.max(0.15, Math.min(3, z)) };
    this.panels.updateZoom();
  }
  zoomAt(factor, sx, sy) {
    const before = this.renderer.toWorld(this.cam, sx, sy);
    this.cam.zoom = Math.max(0.15, Math.min(3.5, this.cam.zoom * factor));
    const after = this.renderer.toWorld(this.cam, sx, sy);
    this.cam.x += before.x - after.x;
    this.cam.y += before.y - after.y;
    this.clampCam();
    this.panels.updateZoom();
  }
  clampCam() {
    this.cam.x = Math.max(0, Math.min(this.W, this.cam.x));
    this.cam.y = Math.max(0, Math.min(this.H, this.cam.y));
  }
  centerOn(x, y) { this.cam.x = x; this.cam.y = y; this.clampCam(); }

  setTool(t) {
    if (!this.editing && (t === 'paint' || t === 'objective')) { toast('Reset the battle to edit the map', 'warn'); return; }
    this.tool = t;
    if (t !== 'place') this.armedUnit = null;
    $$('#toolGroup .tool').forEach(b => b.classList.toggle('active', b.dataset.tool === t));
    $('#paintBar').hidden = t !== 'paint';
    $('#mapTitle').style.display = t === 'paint' ? 'none' : '';
    this.wrap.className = 'canvas-wrap tool-' + t;
    this.panels.renderLibrary();
    this.panels.updateHint();
  }

  // ── Hit testing ─────────────────────────────────────
  partyRadius(p) {
    const s = formationSlots(p.composition, p.formation);
    return Math.max(26, formationRadius(s) + 10);
  }
  hitParty(wx, wy) {
    let best = null, bestR = Infinity;
    for (const p of this.scn.parties) {
      const R = this.renderer.slots(p).radius ?? 20;
      const rr = Math.max(26, R + 10);
      const d = Math.hypot(wx - p.x, wy - p.y);
      if (d <= rr && rr < bestR) { best = p; bestR = rr; }
      // banner hit
      if (!best && Math.abs(wx - p.x) < 50 && wy < p.y - rr + 4 && wy > p.y - rr - 26) { best = p; bestR = rr; }
    }
    return best;
  }
  hitHandle(wx, wy) {
    if (this.selection.size !== 1) return null;
    const p = this.party([...this.selection][0]);
    if (!p || !p._handle) return null;
    return Math.hypot(wx - p._handle.x, wy - p._handle.y) < 10 / this.cam.zoom ? p : null;
  }
  hitObjective(wx, wy) {
    for (const o of this.scn.objectives) {
      if (Math.hypot(wx - o.x, wy - o.y) < Math.max(22, 26 / this.cam.zoom) || (Math.abs(wx - o.x - 8) < 12 && wy > o.y - 28 && wy < o.y)) return o;
    }
    return null;
  }
  hitUnit(wx, wy) {
    if (!this.sim) return null;
    let best = null, bd = Infinity;
    for (const u of this.sim.units) {
      if (!u.alive) continue;
      const d = Math.hypot(u.x - wx, u.y - wy);
      const r = Math.max(u.def.size * 0.8, 9 / this.cam.zoom);
      if (d < r && d < bd) { bd = d; best = u; }
    }
    return best;
  }

  // ── Terrain painting ────────────────────────────────
  paintAt(wx, wy, bounds) {
    const r = this.brushSize - 0.5;
    const cx = wx / TILE, cy = wy / TILE;
    const t = this.paintTerrain;
    const x0 = Math.floor(cx - r), x1 = Math.floor(cx + r), y0 = Math.floor(cy - r), y1 = Math.floor(cy + r);
    let changed = false;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (this.brushSize > 1 && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r) continue;
      if (this.brushSize === 1 && (x !== Math.floor(cx) || y !== Math.floor(cy))) continue;
      if (this.renderer.terrain.setTile(x, y, t)) {
        this.terrainIdx[y * this.scn.map.w + x] = TERRAIN_IDS.indexOf(t);
        changed = true;
        bounds.x0 = Math.min(bounds.x0, x); bounds.y0 = Math.min(bounds.y0, y);
        bounds.x1 = Math.max(bounds.x1, x); bounds.y1 = Math.max(bounds.y1, y);
      }
    }
    return changed;
  }
  paintStroke(ax, ay, bx, by) {
    const bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const d = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.ceil(d / (TILE / 2)));
    let changed = false;
    for (let i = 0; i <= n; i++) changed = this.paintAt(ax + (bx - ax) * i / n, ay + (by - ay) * i / n, bounds) || changed;
    if (changed) {
      this.renderer.terrain.bakeRegion(bounds.x0, bounds.y0, bounds.x1, bounds.y1);
      this.nav.invalidate();
    }
  }
  finishPaint() {
    this.scn.map.terrain = encodeTerrain(this.renderer.terrain.terrain);
    this.scn.map.preset = this.scn.map.preset;
    this.autosave();
  }

  // ── Input ────────────────────────────────────────────
  bindCanvas() {
    const c = this.canvas;
    const screen = e => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('pointerdown', e => {
      hideTooltip();
      c.setPointerCapture(e.pointerId);
      const s = screen(e);
      const w = this.renderer.toWorld(this.cam, s.x, s.y);
      this.downAt = { ...s, t: performance.now() };
      if (e.button === 1 || e.button === 2 || this.tool === 'pan' || this.keys.has(' ')) {
        this.drag = { kind: 'pan', sx: s.x, sy: s.y, cx: this.cam.x, cy: this.cam.y, button: e.button };
        this.wrap.classList.add('dragging');
        return;
      }
      if (e.button !== 0) return;
      if (!this.editing) {
        const u = this.hitUnit(w.x, w.y);
        this.selectedUnit = u;
        this.selection = u ? new Set([u.partyId]) : new Set();
        this.panels.setTab('inspector');
        this.panels.render('inspector');
        this.panels.render('bottom');
        if (!u) this.drag = { kind: 'pan', sx: s.x, sy: s.y, cx: this.cam.x, cy: this.cam.y, button: 0 };
        return;
      }
      if (this.tool === 'place' && this.armedUnit) {
        const n = Math.max(1, Math.min(100, Number($('#placeCount').value) || 1));
        this.createParty(w.x, w.y, { [this.armedUnit]: n });
        if (!e.shiftKey) this.setTool('select');
        return;
      }
      if (this.tool === 'paint') {
        this.pushUndo();
        this.drag = { kind: 'paint', lx: w.x, ly: w.y };
        this.paintStroke(w.x, w.y, w.x, w.y);
        return;
      }
      if (this.tool === 'objective') {
        const o = this.hitObjective(w.x, w.y);
        if (o) {
          this.selectedObjective = o.id; this.selection.clear();
          this.drag = { kind: 'objective', id: o.id, ox: o.x - w.x, oy: o.y - w.y, moved: false };
          this.panels.render('inspector');
        } else this.addObjective(w.x, w.y);
        return;
      }
      // select tool
      const hp = this.hitHandle(w.x, w.y);
      if (hp) { this.drag = { kind: 'rotate', id: hp.id, moved: false }; return; }
      const obj = this.hitObjective(w.x, w.y);
      const p = this.hitParty(w.x, w.y);
      if (p) {
        if (e.shiftKey || e.ctrlKey || e.metaKey) {
          if (this.selection.has(p.id)) this.selection.delete(p.id); else this.selection.add(p.id);
        } else if (!this.selection.has(p.id)) this.selection = new Set([p.id]);
        this.selectedObjective = null;
        this.drag = { kind: 'move', sx: w.x, sy: w.y, start: this.selectedParties().map(q => ({ id: q.id, x: q.x, y: q.y })), moved: false };
        this.panels.setTab('inspector');
        this.panels.render('inspector');
        this.panels.render('bottom');
        return;
      }
      if (obj) {
        this.selectedObjective = obj.id; this.selection.clear();
        this.drag = { kind: 'objective', id: obj.id, ox: obj.x - w.x, oy: obj.y - w.y, moved: false };
        this.panels.setTab('inspector');
        this.panels.render('inspector');
        this.panels.render('bottom');
        return;
      }
      this.drag = { kind: 'rect', x0: w.x, y0: w.y, x1: w.x, y1: w.y, add: e.shiftKey };
    });
    c.addEventListener('pointermove', e => {
      const s = screen(e);
      const w = this.renderer.toWorld(this.cam, s.x, s.y);
      Object.assign(this.mouse, { x: s.x, y: s.y, wx: w.x, wy: w.y, inside: true });
      this.panels.updateCoords(w.x, w.y);
      const d = this.drag;
      if (!d) {
        if (this.editing && this.tool === 'select') {
          const hp = this.hitParty(w.x, w.y);
          this.hoverParty = hp ? hp.id : null;
          c.style.cursor = this.hitHandle(w.x, w.y) ? 'alias' : hp ? 'move' : '';
        } else c.style.cursor = '';
        return;
      }
      if (d.kind === 'pan') {
        this.cam.x = d.cx - (s.x - d.sx) / this.cam.zoom;
        this.cam.y = d.cy - (s.y - d.sy) / this.cam.zoom;
        this.clampCam();
      } else if (d.kind === 'paint') {
        this.paintStroke(d.lx, d.ly, w.x, w.y);
        d.lx = w.x; d.ly = w.y;
      } else if (d.kind === 'move') {
        const dx = w.x - d.sx, dy = w.y - d.sy;
        if (!d.moved && Math.hypot(dx, dy) * this.cam.zoom < 3) return;
        if (!d.moved) { this.pushUndo(); d.moved = true; }
        for (const st of d.start) {
          const p = this.party(st.id);
          if (!p) continue;
          p.x = st.x + dx; p.y = st.y + dy;
          this.clampToMap(p);
        }
        this.wrap.classList.add('dragging');
      } else if (d.kind === 'rotate') {
        const p = this.party(d.id);
        if (!p) return;
        if (!d.moved) { this.pushUndo(); d.moved = true; }
        let a = Math.atan2(w.y - p.y, w.x - p.x) * 180 / Math.PI;
        if (e.shiftKey) a = Math.round(a / 15) * 15;
        p.facing = ((Math.round(a) % 360) + 360) % 360;
        this.panels.render('inspector-light');
      } else if (d.kind === 'objective') {
        const o = this.scn.objectives.find(x => x.id === d.id);
        if (!o) return;
        if (!d.moved) { this.pushUndo(); d.moved = true; }
        o.x = Math.max(0, Math.min(this.W, w.x + d.ox));
        o.y = Math.max(0, Math.min(this.H, w.y + d.oy));
      } else if (d.kind === 'rect') {
        d.x1 = w.x; d.y1 = w.y;
      }
    });
    const up = e => {
      const d = this.drag;
      this.drag = null;
      this.wrap.classList.remove('dragging');
      if (!d) return;
      const s = screen(e);
      if (d.kind === 'pan' && d.button === 2 && this.downAt && Math.hypot(s.x - this.downAt.x, s.y - this.downAt.y) < 4) {
        // right-click without drag cancels tool / clears selection
        if (this.tool === 'place') this.setTool('select');
        else if (this.editing) { this.selection.clear(); this.selectedObjective = null; this.panels.render('all'); }
      }
      if (d.kind === 'paint') this.finishPaint();
      if (d.kind === 'move' && d.moved) { this.scn.updated = Date.now(); this.autosave(); this.panels.render('inspector'); }
      if ((d.kind === 'rotate' || d.kind === 'objective') && d.moved) { this.autosave(); this.panels.render('inspector'); }
      if (d.kind === 'rect') {
        const x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1);
        const tiny = (x1 - x0) * this.cam.zoom < 4 && (y1 - y0) * this.cam.zoom < 4;
        if (!d.add) this.selection.clear();
        if (!tiny) for (const p of this.scn.parties) if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) this.selection.add(p.id);
        this.selectedObjective = null;
        this.panels.render('inspector');
        this.panels.render('bottom');
        if (this.selection.size > 1) toast(`${this.selection.size} parties selected`);
      }
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', () => { this.mouse.inside = false; this.hoverParty = null; });
    c.addEventListener('wheel', e => {
      e.preventDefault();
      const s = screen(e);
      const f = Math.exp(-Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120) / 600);
      this.zoomAt(f, s.x, s.y);
    }, { passive: false });
    c.addEventListener('dblclick', e => {
      const s = screen(e);
      const w = this.renderer.toWorld(this.cam, s.x, s.y);
      if (this.editing && this.hitParty(w.x, w.y)) { this.centerOn(w.x, w.y); if (this.cam.zoom < 1.2) this.zoomAt(1.6, this.renderer.cw / 2, this.renderer.ch / 2); }
    });
    // minimap navigation
    const mm = $('#minimap');
    const mmJump = e => {
      const r = mm.getBoundingClientRect();
      const m = this.renderer.miniXform;
      if (!m) return;
      const x = ((e.clientX - r.left) * (mm.width / r.width) - m.ox) / m.s;
      const y = ((e.clientY - r.top) * (mm.height / r.height) - m.oy) / m.s;
      this.centerOn(x, y);
    };
    mm.addEventListener('pointerdown', e => { mm.setPointerCapture(e.pointerId); mmJump(e); mm._down = true; });
    mm.addEventListener('pointermove', e => { if (mm._down) mmJump(e); });
    mm.addEventListener('pointerup', () => { mm._down = false; });
  }

  bindKeys() {
    const typing = e => ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox';
    window.addEventListener('keydown', e => {
      if (!$('#modalRoot').hidden) { if (e.key === 'Escape') $('#modalRoot').dispatchEvent(new Event('close')); return; }
      if (typing(e)) { if (e.key === 'Escape') e.target.blur(); return; }
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); return; }
      if (mod && k === 'y') { e.preventDefault(); this.redo(); return; }
      if (mod && k === 's') { e.preventDefault(); this.saveToLibrary(); return; }
      if (mod && k === 'd') { e.preventDefault(); if (this.editing) this.duplicateSelection(); return; }
      if (mod) return;
      this.keys.add(k === ' ' ? ' ' : k);
      switch (k) {
        case ' ': e.preventDefault(); this.run(); this.panels.updateSimControls(); break;
        case 'r': if (this.sim) this.reset(); break;
        case 'delete': case 'backspace': if (this.editing) { e.preventDefault(); this.deleteSelection(); } break;
        case 'q': if (this.editing) this.rotateSelection(-15); break;
        case 'e': if (this.editing) this.rotateSelection(15); break;
        case 'v': this.setTool('select'); break;
        case 'b': this.setTool('paint'); break;
        case 'o': this.setTool('objective'); break;
        case 'h': this.setTool('pan'); break;
        case 'g': this.panels.toggle('grid'); break;
        case 'f': this.fit(); break;
        case 'escape': this.setTool('select'); this.selection.clear(); this.selectedObjective = null; this.selectedUnit = null; this.panels.render('all'); break;
        case '1': this.setSpeed(1); break;
        case '2': this.setSpeed(2); break;
        case '3': this.setSpeed(4); break;
        case '4': this.setSpeed(8); break;
        case '?': showHelp(); break;
        default: break;
      }
    });
    window.addEventListener('keyup', e => { this.keys.delete(e.key === ' ' ? ' ' : e.key.toLowerCase()); });
    window.addEventListener('blur', () => this.keys.clear());
  }

  // ── Frame loop ───────────────────────────────────────
  frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    // keyboard panning
    const pan = 600 * dt / this.cam.zoom;
    if (this.keys.has('arrowleft') || this.keys.has('a')) this.cam.x -= pan;
    if (this.keys.has('arrowright') || this.keys.has('d')) this.cam.x += pan;
    if (this.keys.has('arrowup') || this.keys.has('w')) this.cam.y -= pan;
    if (this.keys.has('arrowdown') || this.keys.has('s')) this.cam.y += pan;
    if (this.keys.size) this.clampCam();

    const sim = this.sim;
    let stepped = 0;
    if (sim && !this.paused && !sim.ended) {
      this.acc += dt * this.speed;
      const t0 = performance.now();
      const maxSteps = Math.ceil(this.speed * 4);
      while (this.acc >= DT && stepped < maxSteps && !sim.ended) {
        sim.step(DT);
        this.acc -= DT;
        stepped++;
        if (performance.now() - t0 > 18) { this.acc = Math.min(this.acc, DT); break; }
      }
      const ms = performance.now() - t0;
      if (stepped) this.perf.stepMs = this.perf.stepMs * 0.9 + (ms / stepped) * 0.1;
    }
    if (sim) {
      this.renderer.consume(sim, fi => sim.factions[fi]?.color || '#ccc');
      if (stepped) this.renderer.trails(sim);
      if (this.selectedUnit && !this.selectedUnit.alive) this.selectedUnit = null;
      if (sim.ended && !this.reportShown) this.onBattleEnd();
    }
    const view = this.view(stepped ? Math.min(1, this.acc / DT) : 1);
    this.renderer.draw(view, dt);

    // throttled DOM updates
    this.uiTimer += dt;
    this.perf.frames++;
    this.perf.t += dt;
    if (this.uiTimer > 0.25) {
      this.uiTimer = 0;
      if (sim) this.panels.liveUpdate();
      if (this.perf.t > 1) {
        this.perf.fps = Math.round(this.perf.frames / this.perf.t);
        this.perf.frames = 0; this.perf.t = 0;
        $('#perfText').textContent = sim ? `${this.perf.fps} FPS · SIM ${this.perf.stepMs.toFixed(2)} MS/STEP · ${sim.units.filter(u => u.alive).length} UNITS` : `${this.perf.fps} FPS · ${this.scn.map.w}×${this.scn.map.h} TILES`;
      }
    }
    requestAnimationFrame(t => this.frame(t));
  }

  view(alpha) {
    const m = this.mouse;
    let ghost = null, brush = null, ghostObjective = null;
    if (this.editing && m.inside) {
      if (this.tool === 'place' && this.armedUnit) ghost = { def: UNIT_BY_ID[this.armedUnit], count: Math.max(1, Math.min(100, Number($('#placeCount').value) || 1)), x: m.wx, y: m.wy, color: this.factionColor(this.activeFaction) };
      if (this.tool === 'paint') brush = { x: m.wx, y: m.wy, size: this.brushSize };
      if (this.tool === 'objective' && !this.drag) ghostObjective = { x: m.wx, y: m.wy };
    }
    const d = this.drag;
    const teamColor = team => {
      const fs = (this.sim ? this.sim.factions : this.scn.factions).filter(f => f.team === team);
      return fs[0]?.color || '#ddd';
    };
    return {
      cam: this.cam, scn: this.scn, sim: this.sim, alpha,
      selection: this.selection, hoverParty: this.hoverParty, selectedUnit: this.selectedUnit, selectedObjective: this.selectedObjective,
      ghost, brush, ghostObjective,
      dragRect: d && d.kind === 'rect' ? { x0: Math.min(d.x0, d.x1), y0: Math.min(d.y0, d.y1), x1: Math.max(d.x0, d.x1), y1: Math.max(d.y0, d.y1) } : null,
      showGrid: this.showGrid, showRanges: this.showRanges, showLabels: this.showLabels,
      passable: (mob, x, y) => this.nav.passable(mob, x, y),
      factionColor: id => this.factionColor(id),
      factionColorIdx: fi => this.sim?.factions[fi]?.color || '#ccc',
      teamColor,
      weather: this.scn.weather, timeOfDay: this.scn.timeOfDay,
    };
  }

  // Convenience for modals
  loadSample(key) {
    const { scenario, warnings } = validateScenario(buildSample(key));
    this.loadScenario(scenario, warnings);
    toast(`Loaded sample "${scenario.name}"`);
  }
  newScenario(opts) {
    const { scenario } = validateScenario(opts);
    this.loadScenario(scenario);
  }
  openLibrary() { showLibrary(this); }
  openNew() { showNewScenario(this); }
  confirm(msg, ok) { confirmModal(msg, ok); }
}

function plural(name) {
  const w = name.split(' ');
  const last = w.pop();
  let p = last;
  if (/man$/.test(last)) p = last.replace(/man$/, 'men');
  else if (/(ry|s|Swarm|Team)$/.test(last)) p = last;
  else if (/y$/.test(last)) p = last.replace(/y$/, 'ies');
  else p = last + 's';
  return [...w, p].join(' ');
}

function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

export { TERRAIN, WEATHER, TIME_OF_DAY, AGE_BY_ID };
