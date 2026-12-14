// Exports the built-in SVG sprite library to public/assets/units/<age>/<sprite>.svg and writes
// public/assets/manifest.json. The renderer loads the manifest at startup; edit or replace any
// SVG/PNG listed there to reskin units. SVGs keep faction tinting if they use the EXPORT_TINT colours.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPRITES, spriteSVG, tintSVG, EXPORT_TINT } from '../src/render/spriteLibrary.js';
import { UNITS } from '../src/data/units.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets');
const sprites = {};
const units = {};
for (const u of UNITS) {
  units[u.id] = u.sprite;
  if (sprites[u.sprite]) continue;
  const rel = `units/${u.age}/${u.sprite}.svg`;
  mkdirSync(join(root, 'units', u.age), { recursive: true });
  writeFileSync(join(root, rel), tintSVG(spriteSVG(u.sprite), EXPORT_TINT.C) + '\n');
  sprites[u.sprite] = rel;
}
const unused = Object.keys(SPRITES).filter(k => !sprites[k]);
const manifest = {
  version: 1,
  note: 'Sprite overrides. Keys are sprite ids from src/render/spriteLibrary.js. SVGs drawn with the tint colours below are re-coloured per faction; PNG/WebP files are drawn as-is. Sprites face +x (right) in a 72x72 box.',
  tint: EXPORT_TINT,
  sprites,
  units,
};
writeFileSync(join(root, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`Exported ${Object.keys(sprites).length} sprites${unused.length ? ` (unused: ${unused.join(', ')})` : ''}`);
