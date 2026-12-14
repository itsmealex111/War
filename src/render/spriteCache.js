// Rasterizes SVG sprites per faction colour into canvases. Supports an asset manifest
// (public/assets/manifest.json) whose SVG/PNG files override the built-in library.
import { spriteSVG, tintSVG, EXPORT_TINT } from './spriteLibrary.js';

const RES = 128; // raster px for the 72-unit sprite box
export const BOX_SCALE = { infantry: 4.2, ranged: 4.2, support: 4.2, cavalry: 2.35, armor: 1.9, artillery: 2.15, naval: 1.45, air: 1.55 };

export class SpriteCache {
  constructor() {
    this.cache = new Map();
    this.templates = new Map(); // sprite key → svg template with tint tokens
    this.images = new Map();    // unit id → HTMLImageElement (png overrides, untinted)
    this.manifest = null;
    this.onReady = null;
  }

  async loadManifest(url = '/assets/manifest.json') {
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) return;
      const m = await res.json();
      this.manifest = m;
      const base = url.replace(/manifest\.json$/, '');
      const jobs = Object.entries(m.sprites || {}).map(async ([key, file]) => {
        try {
          if (/\.svg$/i.test(file)) {
            const r = await fetch(base + file);
            if (!r.ok) return;
            let txt = await r.text();
            const tint = m.tint || EXPORT_TINT;
            txt = txt.replaceAll(tint.C, '{{C}}').replaceAll(tint.D, '{{D}}').replaceAll(tint.L, '{{L}}');
            if (txt.includes('<svg')) this.templates.set(key, txt);
          } else if (/\.(png|webp)$/i.test(file)) {
            const img = new Image();
            img.src = base + file;
            await img.decode();
            this.images.set(key, img);
          }
        } catch { /* fall back to built-in */ }
      });
      await Promise.all(jobs);
      this.cache.clear();
      this.onReady?.();
    } catch { /* no manifest: built-in procedural sprites */ }
  }

  template(key) {
    if (!this.templates.has(key)) this.templates.set(key, spriteSVG(key));
    return this.templates.get(key);
  }

  // Returns a canvas (RES×RES) or null while loading.
  get(key, color, variant = 'normal') {
    const ck = `${key}|${color}|${variant}`;
    const hit = this.cache.get(ck);
    if (hit) return hit.ready ? hit.canvas : null;
    const entry = { ready: false, canvas: document.createElement('canvas') };
    entry.canvas.width = entry.canvas.height = RES;
    this.cache.set(ck, entry);
    const png = this.images.get(key);
    const finish = img => {
      const c = entry.canvas.getContext('2d');
      c.drawImage(img, 0, 0, RES, RES);
      if (variant === 'wreck') {
        c.globalCompositeOperation = 'source-atop';
        c.fillStyle = 'rgba(28,24,20,0.82)';
        c.fillRect(0, 0, RES, RES);
      }
      entry.ready = true;
    };
    if (png) { finish(png); return entry.canvas; }
    const svg = tintSVG(this.template(key), color);
    const img = new Image();
    img.onload = () => finish(img);
    img.onerror = () => { this.cache.delete(ck); this.templates.set(key, spriteSVG('sword')); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    return null;
  }

  // Preload everything for the given sprite keys and colours.
  warm(keys, colors) {
    for (const k of keys) for (const c of colors) this.get(k, c);
  }
}

export function boxSize(def) {
  return def.size * (BOX_SCALE[def.cls] || 2);
}
