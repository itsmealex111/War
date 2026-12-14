// Entry point. Architecture:
//   data/    — ages, unit roster, terrain, combat tables, sample scenarios (pure data)
//   sim/     — deterministic simulation, scenario schema, pathfinding, formations (no DOM)
//   render/  — canvas renderer, SVG sprite library, terrain baking, particle effects
//   ui/      — app controller, panels, modals, persistence
import { App } from './ui/app.js';

const app = new App();
window.__aow = app; // handy for debugging in the console
try {
  app.init();
} catch (e) {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;inset:auto 20px 20px 20px;background:#5a1e18;color:#fff;padding:12px;border-radius:6px;z-index:999;font:12px monospace">Startup error: ${String(e.message).replace(/</g, '&lt;')}</div>`);
}
