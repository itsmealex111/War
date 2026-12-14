// Original top-down SVG unit silhouettes. All sprites face +x (right) in a 64×64 box centred at 0,0.
// Faction tint tokens: {{C}} main, {{D}} dark, {{L}} light — substituted at load time.
// These are also exported to /public/assets/units/<age>/<id>.svg by scripts/export-assets.mjs.

const O = '#12160f';          // outline
const SKIN = '#cfa27a';
const WOOD = '#8a5a2e';
const WOOD2 = '#5e3c1e';
const METAL = '#a9b1b5';
const STEEL = '#59626a';
const DARK = '#2a2f2c';
const HORSE = '#7a5233';
const HORSE2 = '#4a3020';
const CANVAS = '#e6dcc0';
const GLOW = '#9ff3ff';

const C = '{{C}}', D = '{{D}}', L = '{{L}}';
const sw = (w = 1.4) => `stroke="${O}" stroke-width="${w}" stroke-linejoin="round"`;
const line = (x1, y1, x2, y2, col, w = 2, cap = 'round') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${w}" stroke-linecap="${cap}"/>`;
const F = (fill, s) => (s.includes('fill=') ? '' : `fill="${fill}"`);
const circ = (cx, cy, r, fill, s = sw()) => `<circle cx="${cx}" cy="${cy}" r="${r}" ${F(fill, s)} ${s}/>`;
const ell = (cx, cy, rx, ry, fill, s = sw()) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${F(fill, s)} ${s}/>`;
const rect = (x, y, w, h, fill, r = 1, s = sw()) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ${F(fill, s)} ${s}/>`;
const path = (d, fill, s = sw()) => `<path d="${d}" ${F(fill, s)} ${s}/>`;

// ── Infantry ──────────────────────────────────────────────
function soldier(o = {}) {
  const { weapon = 'none', shield = null, helmet = STEEL, body = C, pack = false, extra = '' } = o;
  let back = '', front = '';
  if (pack) back += rect(-12, -6, 6, 12, D, 2);
  switch (weapon) {
    case 'club': front += line(4, 9, 17, 10, WOOD, 3.2) + circ(18, 10, 3.4, WOOD2); break;
    case 'spear': front += line(-10, 8, 26, 7, WOOD, 2) + path('M26,4.5 L32,7 L26,9.5 Z', METAL); break;
    case 'pike': front += line(-16, 8, 30, 7, WOOD, 2) + path('M29,5 L33,7 L29,9 Z', METAL); break;
    case 'sword': front += line(5, 9, 18, 11, METAL, 2.4) + line(4, 7.5, 6, 11, WOOD2, 2); break;
    case 'bow': front += path('M8,-12 Q18,0 8,12', 'none', `stroke="${WOOD2}" stroke-width="2.4" fill="none"`) + line(8, -12, 8, 12, '#ddd', 0.7); break;
    case 'longbow': front += path('M7,-16 Q19,0 7,16', 'none', `stroke="${WOOD2}" stroke-width="2.6" fill="none"`) + line(7, -16, 7, 16, '#ddd', 0.7); break;
    case 'crossbow': front += line(4, 0, 20, 0, WOOD, 3) + path('M16,-9 Q19,0 16,9', 'none', `stroke="${STEEL}" stroke-width="2.4" fill="none"`); break;
    case 'sling': front += line(4, 8, 12, 12, '#a08660', 1.2) + circ(13, 12.5, 2, '#888'); break;
    case 'javelin': front += line(-6, -9, 24, -7, WOOD, 1.8) + path('M24,-9 L29,-7 L24,-5 Z', METAL); break;
    case 'musket': front += line(0, 6, 24, 4, WOOD2, 2.6) + line(14, 4.6, 26, 3.8, STEEL, 1.6); break;
    case 'rifle': front += line(0, 6, 22, 4, WOOD2, 2.4) + line(12, 4.6, 25, 3.8, DARK, 1.6); break;
    case 'smg': front += line(2, 5, 16, 4, DARK, 3); break;
    case 'sniper': front += line(-4, 5, 30, 3, DARK, 2) + rect(6, 1.5, 8, 2.5, STEEL, 1, ''); break;
    case 'bazooka': front += line(-12, -5, 20, -5, '#4e5a3a', 4.6, 'butt') + circ(20, -5, 2.6, DARK, ''); break;
    case 'manpads': front += line(-12, -5, 20, -5, '#5d6650', 4, 'butt') + path('M20,-7.5 L25,-5 L20,-2.5 Z', '#ddd'); break;
    case 'staff': front += line(-2, 9, 18, 10, WOOD, 2); break;
    case 'grenade': front += line(0, 6, 18, 5, WOOD2, 2.2) + circ(10, -9, 2.6, '#3a4030'); break;
    case 'energy': front += line(0, 6, 24, 5, '#2d3640', 3.4) + line(14, 5.2, 27, 5, GLOW, 1.4); break;
    case 'lance_inf': front += line(-10, 7, 28, 6, '#2d3640', 4) + circ(28, 6, 2.6, '#c38cff', ''); break;
    default: break;
  }
  let sh = '';
  if (shield === 'round') sh = circ(7, -7, 7.5, D) + circ(7, -7, 2.5, METAL, '');
  if (shield === 'hoplon') sh = circ(8, -5, 9, '#b98b3a') + circ(8, -5, 6, D, '') + circ(8, -5, 2, METAL, '');
  if (shield === 'scutum') sh = rect(8, -12, 6, 22, D, 2) + rect(9.8, -3, 2.4, 4, '#d9b55a', 0.5, '');
  if (shield === 'kite') sh = path('M8,-13 L14,-10 L14,2 L10,8 L8,2 Z', D) + line(11, -11, 11, 4, L, 1);
  if (shield === 'buckler') sh = circ(9, -7, 4.5, METAL);
  if (shield === 'pavise') sh = rect(14, -11, 5, 20, D, 1.5);
  const head = helmet === 'none'
    ? circ(1, 0, 4.6, SKIN) + path('M-3,-3 Q1,-6 5,-2 L1,0 Z', '#3d2b1d', '')
    : circ(1, 0, 4.8, helmet);
  return back + ell(-1, 0, 6, 10, body) + circ(-1, -9, 2.4, body) + circ(-1, 9, 2.4, body) + front + head + sh + extra;
}

const cross = (x, y, s, col = '#ffffff') => `<path d="M${x - s / 3},${y - s} h${s * 2 / 3} v${s * 2 / 3} h${s * 2 / 3} v${s * 2 / 3} h-${s * 2 / 3} v${s * 2 / 3} h-${s * 2 / 3} v-${s * 2 / 3} h-${s * 2 / 3} v-${s * 2 / 3} h${s * 2 / 3} Z" fill="${col}" stroke="${O}" stroke-width="0.6"/>`;

function team(inner, offsets) {
  // Several soldiers grouped (crew-served weapons).
  return offsets.map(([x, y]) => `<g transform="translate(${x} ${y}) scale(0.62)">${inner}</g>`).join('');
}

// ── Mounted ───────────────────────────────────────────────
function horse(col = HORSE, barding = null) {
  let s = '';
  s += path('M-20,0 Q-24,-1 -27,2', 'none', `stroke="${HORSE2}" stroke-width="3" fill="none" stroke-linecap="round"`); // tail
  s += ell(-3, 0, 16, 6.4, barding || col);
  s += path('M10,-3.4 Q18,-3 23,-1.5 Q25,0 23,1.5 Q18,3 10,3.4 Z', col);
  s += line(11, 0, 18, 0, HORSE2, 1.6); // mane
  if (barding) s += path('M-14,-5.8 L6,-5.8 M-14,5.8 L6,5.8', 'none', `stroke="${L}" stroke-width="1.2"`);
  return s;
}
function rider(o = {}) {
  const { weapon = 'sword', barding = null, helmet = STEEL, horseCol = HORSE } = o;
  let w = '';
  if (weapon === 'lance') w = line(-8, 6, 32, 5, WOOD, 2.2) + path('M31,3.6 L35,5 L31,6.4 Z', METAL);
  if (weapon === 'sword') w = line(0, 7, 12, 10, METAL, 2.2);
  if (weapon === 'bow') w = path('M4,-10 Q12,0 4,10', 'none', `stroke="${WOOD2}" stroke-width="2.2" fill="none"`);
  if (weapon === 'pistol') w = line(0, 6, 9, 6, DARK, 2.4);
  if (weapon === 'saber') w = path('M0,7 Q8,10 14,8', 'none', `stroke="${METAL}" stroke-width="2" fill="none"`);
  return horse(horseCol, barding) + ell(-3, 0, 5, 7.5, C) + w + circ(-2, 0, 4, helmet);
}

function chariot() {
  return `<g transform="translate(10 -6) scale(0.8)">${horse(HORSE)}</g><g transform="translate(10 6) scale(0.8)">${horse('#6a4630')}</g>` +
    line(-4, -6, 2, -6, WOOD2, 1.5) + line(-4, 6, 2, 6, WOOD2, 1.5) +
    rect(-20, -11, 4, 22, DARK, 1) + rect(-18, -8, 13, 16, D, 3) +
    circ(-12, -3, 3.4, METAL) + circ(-12, 4, 3.4, SKIN) + line(-12, 4, -4, 10, WOOD2, 1.2);
}
function elephant() {
  return path('M-24,0 Q-27,1 -29,3', 'none', `stroke="#5f5a52" stroke-width="2.5" fill="none"`) +
    ell(-4, 0, 19, 13, '#8f897f') +
    ell(12, -10, 7, 9, '#7d776e') + ell(12, 10, 7, 9, '#7d776e') +
    ell(16, 0, 8, 7, '#8f897f') +
    path('M22,-1 Q30,0 31,6 Q29,8 27,5 Q26,2 22,2 Z', '#8f897f') +
    path('M20,-4 Q27,-6 29,-9', 'none', `stroke="#f2ead8" stroke-width="2.2" fill="none" stroke-linecap="round"`) +
    path('M20,4 Q27,6 29,9', 'none', `stroke="#f2ead8" stroke-width="2.2" fill="none" stroke-linecap="round"`) +
    rect(-14, -8, 16, 16, D, 3) + rect(-12, -6, 12, 12, C, 2) + circ(-6, 0, 3, METAL);
}

// ── Artillery & engines ───────────────────────────────────
function gun(o = {}) {
  const { len = 26, w = 4.5, wheels = true, col = '#3b3b36', trail = true, crew = 2, carriage = WOOD } = o;
  let s = '';
  if (trail) s += path('M-4,-3 L-24,-1 L-24,1 L-4,3 Z', carriage);
  if (wheels) s += rect(-6, -13, 8, 3.4, WOOD2, 1) + rect(-6, 9.6, 8, 3.4, WOOD2, 1);
  s += rect(-6, -6, 10, 12, carriage, 2);
  s += rect(-2, -w / 2, len, w, col, w / 2);
  s += rect(-5, -4, 7, 8, D, 2);
  const crewPos = [[-16, -12], [-16, 12], [-26, 0]].slice(0, crew);
  s += crewPos.map(([x, y]) => `<g transform="translate(${x} ${y}) scale(0.55)">${soldier({ helmet: D })}</g>`).join('');
  return s;
}
function ballista() {
  return path('M-16,-3 L8,-3 L8,3 L-16,3 Z', WOOD) +
    path('M2,-14 Q10,0 2,14', 'none', `stroke="${WOOD2}" stroke-width="3" fill="none"`) +
    line(2, -14, -10, 0, '#ddd', 0.8) + line(2, 14, -10, 0, '#ddd', 0.8) +
    line(-10, 0, 20, 0, WOOD2, 2) + path('M20,-2 L25,0 L20,2 Z', METAL) +
    rect(-22, -8, 6, 16, D, 1.5) + `<g transform="translate(-22 -14) scale(0.5)">${soldier({ helmet: D })}</g>`;
}
function catapult() {
  return rect(-18, -10, 32, 20, WOOD, 2) + rect(-16, -12, 28, 3, WOOD2, 1) + rect(-16, 9, 28, 3, WOOD2, 1) +
    line(-12, 0, 14, 0, WOOD2, 3.4) + circ(15, 0, 4.5, '#8d8576') + rect(-6, -10, 4, 20, D, 1) +
    `<g transform="translate(-24 12) scale(0.5)">${soldier({ helmet: D })}</g>`;
}
function trebuchet() {
  return rect(-14, -12, 26, 24, WOOD, 2) + line(-14, -12, 12, 12, WOOD2, 1.4) + line(-14, 12, 12, -12, WOOD2, 1.4) +
    line(-26, 0, 24, 0, WOOD2, 3.6) + rect(-30, -6, 8, 12, '#55524b', 1.5) + circ(26, 0, 3, '#8d8576') +
    rect(-4, -14, 4, 28, D, 1) + `<g transform="translate(18 -15) scale(0.5)">${soldier({ helmet: D })}</g>`;
}
function aagun(o = {}) {
  const { col = '#3d4238' } = o;
  return path('M-16,-16 L16,16 M-16,16 L16,-16', 'none', `stroke="${WOOD2}" stroke-width="3"`) +
    circ(0, 0, 9, D) + rect(-4, -5, 26, 3, col, 1) + rect(-4, 2, 26, 3, col, 1) + circ(0, 0, 4.5, C) +
    `<g transform="translate(-12 -12) scale(0.5)">${soldier({ helmet: D })}</g>`;
}

// ── Vehicles ──────────────────────────────────────────────
function tank(o = {}) {
  const { L: len = 40, W = 24, turret = 8.5, barrel = 24, bw = 3, angular = false, muzzle = true, hull = D, top = C, tracks = DARK, extra = '' } = o;
  const hx = -len / 2, hy = -W / 2;
  let s = '';
  s += rect(hx - 1, hy - 1, len + 2, 6, tracks, 2) + rect(hx - 1, -hy - 5, len + 2, 6, tracks, 2);
  for (let i = 0; i < len; i += 4) s += line(hx + i + 1, hy, hx + i + 1, hy + 4, '#555c58', 0.8) + line(hx + i + 1, -hy - 4, hx + i + 1, -hy, '#555c58', 0.8);
  s += angular
    ? path(`M${hx + 2},${hy + 4} L${-hx - 6},${hy + 4} L${-hx},${hy + 9} L${-hx},${-hy - 9} L${-hx - 6},${-hy - 4} L${hx + 2},${-hy - 4} Z`, hull)
    : rect(hx + 1, hy + 4, len - 2, W - 8, hull, 3);
  s += rect(hx + 3, -2, 6, 4, '#20231f', 1, '');
  s += extra;
  s += line(2, 0, 2 + barrel, 0, '#2d322c', bw + 1.4, 'butt') + line(2, 0, 2 + barrel, 0, STEEL, bw, 'butt');
  if (muzzle) s += rect(barrel - 1, -bw / 2 - 1, 5, bw + 2, '#2d322c', 1);
  s += angular
    ? path(`M${-turret - 3},${-turret} L${turret},${-turret + 2} L${turret + 4},0 L${turret},${turret - 2} L${-turret - 3},${turret} Z`, top)
    : circ(0, 0, turret, top);
  s += circ(-2, -3, 2.4, L, '');
  return s;
}
function tankWW1() {
  return path('M-24,-14 L18,-14 L26,-8 L26,8 L18,14 L-24,14 L-28,8 L-28,-8 Z', DARK) +
    rect(-22, -10, 40, 20, D, 2) + rect(-12, -6, 18, 12, C, 2) +
    rect(-4, -17, 8, 5, D, 1) + line(0, -17, 0, -23, STEEL, 2.6) + rect(-4, 12, 8, 5, D, 1) + line(0, 17, 0, 23, STEEL, 2.6) +
    line(-28, 0, -34, 0, WOOD2, 2.4);
}
function armoredCar() {
  return [[-11, -11], [9, -11], [-11, 11], [9, 11]].map(([x, y]) => ell(x, y, 5, 2.6, DARK)).join('') +
    path('M-17,-9 L12,-9 L19,-4 L19,4 L12,9 L-17,9 Z', D) + circ(-2, 0, 6, C) + line(2, 0, 16, 0, DARK, 2.4);
}
function truck(o = {}) {
  const { bed = '', cab = C, len = 40 } = o;
  const hx = -len / 2;
  let s = [[hx + 6, -10], [hx + 16, -10], [len / 2 - 8, -10], [hx + 6, 10], [hx + 16, 10], [len / 2 - 8, 10]].map(([x, y]) => ell(x, y, 4, 2.2, DARK)).join('');
  s += rect(hx, -9, len - 10, 18, D, 2) + rect(len / 2 - 12, -8, 12, 16, cab, 2) + rect(len / 2 - 4, -6, 3, 12, '#9cc3d8', 1, '');
  return s + bed;
}
function hoverTank() {
  return ell(0, 0, 24, 16, 'none', `stroke="${GLOW}" stroke-width="2.4" opacity="0.7" fill="none"`) +
    path('M-22,-12 L14,-12 L24,-4 L24,4 L14,12 L-22,12 L-25,0 Z', D) +
    path('M-18,-8 L10,-8 L16,0 L10,8 L-18,8 Z', C) +
    line(2, -3, 30, -3, STEEL, 2.4) + line(2, 3, 30, 3, STEEL, 2.4) +
    path('M-10,-7 L6,-5 L10,0 L6,5 L-10,7 Z', D) + circ(-4, 0, 2.6, GLOW, '') +
    line(-25, -6, -25, 6, '#ff9d3b', 2.4);
}
function mech() {
  return rect(-14, -17, 14, 8, DARK, 2) + rect(-6, 9, 14, 8, DARK, 2) +
    path('M-12,-12 L8,-14 L14,0 L8,14 L-12,12 L-16,0 Z', D) + path('M-8,-8 L6,-9 L10,0 L6,9 L-8,8 Z', C) +
    rect(0, -20, 24, 7, STEEL, 2) + rect(0, 13, 24, 7, STEEL, 2) + rect(22, -19, 6, 5, DARK, 1) + rect(22, 14, 6, 5, DARK, 1) +
    circ(2, 0, 3.6, GLOW, '') + rect(-20, -6, 6, 12, '#3a3f44', 1.5);
}
function robot() {
  return rect(-10, -13, 10, 6, DARK, 2) + rect(-2, 7, 10, 6, DARK, 2) +
    ell(0, 0, 9, 11, D) + rect(-5, -7, 10, 14, C, 3) + line(2, -11, 20, -11, STEEL, 3) + line(2, 11, 20, 11, STEEL, 3) +
    circ(3, 0, 3.5, '#20252a') + circ(4.5, 0, 1.4, '#ff5a4a', '');
}

// ── Ships ─────────────────────────────────────────────────
function hull(len, beam, fill, deck = null) {
  const h = len / 2, b = beam / 2;
  return path(`M${-h},${-b * 0.8} Q${-h + 2},${-b} ${-h * 0.2},${-b} L${h * 0.45},${-b} Q${h * 0.85},${-b * 0.8} ${h},0 Q${h * 0.85},${b * 0.8} ${h * 0.45},${b} L${-h * 0.2},${b} Q${-h + 2},${b} ${-h},${b * 0.8} Z`, fill) +
    (deck ? path(`M${-h + 3},${-b * 0.55} L${h * 0.45},${-b * 0.6} Q${h * 0.75},${-b * 0.4} ${h - 4},0 Q${h * 0.75},${b * 0.4} ${h * 0.45},${b * 0.6} L${-h + 3},${b * 0.55} Z`, deck, '') : '');
}
function sail(x, w, col = CANVAS) { return path(`M${x - 2},${-w} Q${x + 4},0 ${x - 2},${w} L${x - 4},${w} L${x - 4},${-w} Z`, col) + line(x - 3, -w - 1, x - 3, w + 1, WOOD2, 1.4); }
function oars(len, beam, n) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + 6 + (i * (len - 12)) / (n - 1);
    s += line(x, -beam / 2, x - 3, -beam / 2 - 6, WOOD, 1.1) + line(x, beam / 2, x - 3, beam / 2 + 6, WOOD, 1.1);
  }
  return s;
}
function turret(x, r = 4, bl = 9, double = true) {
  return (double ? line(x, -1.4, x + bl, -1.4, STEEL, 1.6) + line(x, 1.4, x + bl, 1.4, STEEL, 1.6) : line(x, 0, x + bl, 0, STEEL, 2)) + circ(x, 0, r, '#7a8086');
}

const SHIP = {
  canoe: () => oars(40, 8, 5) + hull(46, 9, WOOD) + [-12, -3, 6].map(x => circ(x, 0, 2.6, C)).join('') + circ(14, 0, 2.6, D),
  galley: () => oars(50, 13, 8) + hull(56, 14, WOOD, '#a77a46') + path('M26,-2 L33,0 L26,2 Z', METAL) + sail(2, 10, C) + circ(-20, 0, 3, D),
  cog: () => hull(50, 22, WOOD, '#a77a46') + rect(-24, -8, 9, 16, WOOD2, 1) + rect(14, -6, 7, 12, WOOD2, 1) + sail(0, 15, C) + circ(-1, 0, 1.6, D, ''),
  frigate: () => hull(58, 18, '#4a3523', '#a07a4c') + [-14, 0, 14].map(x => sail(x, 13, x === 0 ? C : CANVAS)).join('') + line(26, 0, 36, 0, WOOD2, 1.6) + [-20, -8, 4, 16].map(x => rect(x, -10.5, 3, 2, DARK, 0, '') + rect(x, 8.5, 3, 2, DARK, 0, '')).join(''),
  galleon: () => hull(66, 24, '#3f2b1b', '#9a7448') + rect(-33, -10, 12, 20, '#5a3b22', 2) + [-16, 0, 16].map(x => sail(x, 16, x === 0 ? C : CANVAS)).join('') + line(30, 0, 42, 0, WOOD2, 2) + [-22, -10, 2, 14].map(x => rect(x, -13, 3, 2, DARK, 0, '') + rect(x, 11, 3, 2, DARK, 0, '')).join(''),
  ironclad: () => hull(60, 20, '#3d4247', '#5f666b') + path('M-14,-8 L12,-8 L16,0 L12,8 L-14,8 L-18,0 Z', D) + rect(-3, -3, 6, 6, DARK, 3) + line(10, 0, 26, 0, STEEL, 2.4) + rect(-24, -3, 6, 6, C, 1),
  battleship: () => hull(84, 22, '#4d5459', '#6d757a') + turret(24, 5, 12) + turret(12, 5, 12) + turret(-24, 5, -12) + rect(-12, -6, 18, 12, C, 2) + circ(-4, 0, 3, DARK) + circ(4, 0, 3, DARK),
  destroyer: () => hull(64, 14, '#565d62', '#778086') + turret(20, 3.6, 9, false) + turret(-20, 3.6, -9, false) + rect(-8, -4.5, 16, 9, C, 2) + circ(2, 0, 2.4, DARK),
  destroyer_modern: () => hull(70, 16, '#5d6670', '#7c8690') + path('M-6,-6 L12,-5 L14,0 L12,5 L-6,6 Z', C) + rect(18, -4, 8, 8, '#3d444b', 1) + [0, 1, 2].map(i => [0, 1].map(j => rect(19 + i * 2.4, -3 + j * 3.4, 1.8, 2.4, '#20262b', 0, '')).join('')).join('') + rect(-32, -6, 12, 12, '#6b747d', 1) + circ(-26, 0, 4, 'none', `stroke="#eee" stroke-width="0.8" fill="none"`) + turret(28, 2.6, 6, false),
  submarine: () => path('M-30,0 Q-26,-6 -10,-6 L20,-6 Q32,-4 32,0 Q32,4 20,6 L-10,6 Q-26,6 -30,0 Z', '#2b3136') + rect(-2, -3.4, 10, 6.8, C, 3) + line(-30, -6, -30, 6, '#2b3136', 2) + line(-6, 0, 4, 0, DARK, 1),
  carrier: () => path('M-44,-14 L36,-14 L46,-6 L46,6 L36,14 L-44,14 Z', '#59616a') + rect(-42, -12, 84, 24, '#4a5158', 1, '') + line(-40, 0, 40, 0, '#e6e6e6', 0.8) + path('M-40,-10 L30,-4', 'none', `stroke="#e6e6e6" stroke-width="0.8" stroke-dasharray="3 3"`) + rect(-10, 12, 18, 6, C, 1.5) + [-30, -18, 18].map(x => `<g transform="translate(${x} -6) scale(0.32)">${AIR.fighter()}</g>`).join(''),
};

// ── Aircraft ──────────────────────────────────────────────
const AIR = {
  biplane: () => rect(-4, -24, 10, 48, CANVAS, 2) + rect(-2, -22, 8, 44, C, 2, '') + path('M-22,-2 L14,-3 Q18,0 14,3 L-22,2 Z', D) + rect(-22, -8, 6, 16, C, 1.5) + line(18, -7, 18, 7, '#ddd', 1.6) + circ(-1, 0, 2.4, SKIN),
  biplanebomber: () => rect(-6, -30, 14, 60, CANVAS, 2) + rect(-4, -28, 10, 56, C, 2, '') + path('M-28,-3 L18,-4 Q22,0 18,4 L-28,3 Z', D) + rect(-28, -10, 8, 20, C, 1.5) + line(22, -8, 22, 8, '#ddd', 1.6) + line(10, -14, 10, -2, '#ddd', 1.2) + line(10, 14, 10, 2, '#ddd', 1.2) + circ(2, -10, 2.4, DARK) + circ(2, 10, 2.4, DARK),
  fighter: () => path('M-4,-26 L6,-26 L10,-4 L10,4 L6,26 L-4,26 L0,4 L0,-4 Z', C) + path('M-26,-2 L18,-3 Q24,0 18,3 L-26,2 Z', D) + path('M-26,-9 L-20,-9 L-18,9 L-26,9 Z', C) + circ(8, 0, 2.6, '#9cc3d8') + line(24, -6, 24, 6, '#ddd', 1.4),
  bomber: () => path('M-6,-36 L8,-36 L12,-6 L12,6 L8,36 L-6,36 L-2,6 L-2,-6 Z', C) + path('M-32,-3.6 L24,-4 Q32,0 24,4 L-32,3.6 Z', D) + path('M-32,-12 L-24,-12 L-22,12 L-32,12 Z', C) + [-24, -12, 12, 24].map(y => ell(10, y, 5, 2.2, DARK)).join('') + circ(22, 0, 2.6, '#9cc3d8'),
  jet: () => path('M28,0 L4,-5 L-6,-24 L-12,-24 L-8,-5 L-22,-4 L-28,-12 L-31,-12 L-28,0 L-31,12 L-28,12 L-22,4 L-8,5 L-12,24 L-6,24 L4,5 Z', C) + path('M24,0 L-26,-2.6 L-26,2.6 Z', D, '') + ell(10, 0, 5, 1.8, '#9cc3d8', ''),
  heli: () => path('M-30,-1.6 L-6,-2.6 L-6,2.6 L-30,1.6 Z', D) + rect(-32, -6, 4, 12, D, 1) + ell(4, 0, 13, 6.5, C) + ell(12, 0, 4, 3.6, '#9cc3d8') + rect(-2, -10, 10, 3, STEEL, 1) + rect(-2, 7, 10, 3, STEEL, 1) + circ(2, 0, 26, 'rgba(220,230,230,0.13)', `stroke="rgba(230,240,240,0.35)" stroke-width="0.8"`) + line(-22, 2, 26, -2, '#25292b', 1.6) + line(2, -24, 2, 24, '#25292b', 1.6),
  drone: () => [[0, 0], [-14, -14], [-14, 14], [12, -12], [12, 12]].map(([x, y]) => `<g transform="translate(${x} ${y})">${line(-5, -5, 5, 5, DARK, 1.6)}${line(-5, 5, 5, -5, DARK, 1.6)}${[[-5, -5], [5, 5], [-5, 5], [5, -5]].map(([a, b]) => circ(a, b, 2.6, 'rgba(200,220,230,0.35)', '')).join('')}${rect(-3, -3, 6, 6, C, 1.5)}${circ(1.5, 0, 1, GLOW, '')}</g>`).join(''),
  interceptor: () => path('M30,0 L8,-6 L-4,-22 L-14,-22 L-10,-6 L-26,-6 L-26,6 L-10,6 L-14,22 L-4,22 L8,6 Z', C) + path('M26,0 L-24,-3 L-24,3 Z', D, '') + rect(-30, -5, 4, 3, '#ff9d3b', 1, '') + rect(-30, 2, 4, 3, '#ff9d3b', 1, '') + ell(12, 0, 5, 2, GLOW, ''),
  cruiser: () => path('M34,0 L10,-14 L-22,-22 L-34,-16 L-30,0 L-34,16 L-22,22 L10,14 Z', D) + path('M26,0 L6,-9 L-20,-14 L-24,0 L-20,14 L6,9 Z', C) + rect(-12, -5, 16, 10, '#3a4047', 2) + [-26, -26].map((x, i) => rect(x - 8, i ? 8 : -12, 6, 4, GLOW, 1, '')).join('') + turret(14, 3, 9) + circ(-2, 0, 3, GLOW, ''),
};

// ── Registry: sprite key → svg body ───────────────────────
export const SPRITES = {
  club: () => soldier({ weapon: 'club', helmet: 'none' }),
  spear: () => soldier({ weapon: 'spear', helmet: 'none' }),
  sling: () => soldier({ weapon: 'sling', helmet: 'none' }),
  javelin: () => soldier({ weapon: 'javelin', helmet: 'none' }),
  healer: () => soldier({ weapon: 'staff', helmet: '#e8e2cf', body: C, extra: cross(-2, 0, 4.2) }),
  hoplite: () => soldier({ weapon: 'spear', shield: 'hoplon', helmet: '#c9a24a' }),
  sword: () => soldier({ weapon: 'sword', shield: 'round', helmet: METAL }),
  archer: () => soldier({ weapon: 'bow', helmet: '#7a5a3a', pack: true }),
  legion: () => soldier({ weapon: 'sword', shield: 'scutum', helmet: '#b9a35a' }),
  pike: () => soldier({ weapon: 'pike', helmet: METAL }),
  longbow: () => soldier({ weapon: 'longbow', helmet: '#6a5a3a', pack: true }),
  crossbow: () => soldier({ weapon: 'crossbow', shield: 'pavise', helmet: METAL }),
  musket: () => soldier({ weapon: 'musket', helmet: '#3b3026', pack: true }),
  rifle: () => soldier({ weapon: 'rifle', helmet: D, pack: true }),
  grenadier: () => soldier({ weapon: 'grenade', helmet: '#3b3026', pack: true }),
  smg: () => soldier({ weapon: 'smg', helmet: D, pack: true }),
  mg: () => team(soldier({ helmet: D }), [[-10, -8], [-10, 8]]) + line(-2, 0, 24, 0, DARK, 3) + path('M-4,-6 L2,0 L-4,6', 'none', `stroke="${STEEL}" stroke-width="1.6" fill="none"`) + rect(4, -4, 6, 8, STEEL, 1),
  bazooka: () => soldier({ weapon: 'bazooka', helmet: D, pack: true }),
  medic: () => soldier({ weapon: 'none', helmet: '#e8e8e8', body: C, pack: true, extra: cross(-2, 0, 4.2) }),
  modern_inf: () => soldier({ weapon: 'rifle', helmet: '#5c604a', pack: true, extra: rect(-6, -6, 4, 12, D, 1.5, '') }),
  sniper: () => soldier({ weapon: 'sniper', helmet: '#56603f', body: '#56603f', extra: circ(-4, -4, 3, '#4b5737', '') + circ(-5, 5, 3, '#4b5737', '') }),
  atgm: () => team(soldier({ helmet: '#5c604a' }), [[-12, -8], [-12, 8]]) + path('M-4,-8 L-4,8', 'none', `stroke="${STEEL}" stroke-width="1.6"`) + line(-6, 0, 20, 0, '#4f5a44', 5, 'butt') + rect(-8, -4, 6, 8, DARK, 1),
  manpads: () => soldier({ weapon: 'manpads', helmet: '#5c604a', pack: true }),
  cyber_inf: () => soldier({ weapon: 'energy', helmet: '#2f3a44', body: C, extra: line(-6, -9, -6, 9, GLOW, 1) + circ(3.5, 0, 1.6, GLOW, '') }),
  lancer_inf: () => soldier({ weapon: 'lance_inf', helmet: '#2f3a44', body: C, extra: circ(3.5, 0, 1.6, '#c38cff', '') }),
  horse: () => rider({ weapon: 'saber', helmet: '#4a3a2a' }),
  knight: () => rider({ weapon: 'lance', barding: C, helmet: METAL }),
  horsearcher: () => rider({ weapon: 'bow', helmet: '#7a5a3a', horseCol: '#8a6a44' }),
  lancer: () => rider({ weapon: 'lance', helmet: '#3b3026', horseCol: '#5b3d26' }),
  chariot: () => chariot(),
  elephant: () => elephant(),
  ballista: () => ballista(),
  catapult: () => catapult(),
  trebuchet: () => trebuchet(),
  cannon: () => gun({ len: 24, w: 5, col: '#a07a3a' }),
  mortar: () => gun({ len: 10, w: 9, col: '#3a3a36', trail: false }),
  fieldgun: () => gun({ len: 28, w: 4, col: '#454a40', carriage: '#5d5a48' }) + rect(-6, -9, 4, 18, STEEL, 1),
  howitzer: () => gun({ len: 32, w: 5, col: '#4a5040', carriage: '#4e5244', crew: 3 }) + rect(-6, -10, 5, 20, STEEL, 1),
  gatling: () => gun({ len: 18, w: 6, col: '#6b6252', crew: 1 }) + [-1.8, 0, 1.8].map(y => line(6, y, 22, y, '#2d2d2a', 1)).join(''),
  aagun: () => aagun(),
  wagon: () => line(14, 0, 30, 0, WOOD2, 1.6) + `<g transform="translate(24 0) scale(0.7)">${horse(HORSE)}</g>` + rect(-18, -11, 26, 22, CANVAS, 6) + line(-12, -11, -12, 11, WOOD2, 1) + line(-2, -11, -2, 11, WOOD2, 1) + circ(-7, 0, 3.5, C),
  ambulance: () => truck({ bed: rect(-18, -8, 22, 16, '#d8d8d0', 2) + cross(-7, 0, 5, C) }),
  tank_ww1: () => tankWW1(),
  armoredcar: () => armoredCar(),
  tank_medium: () => tank({ L: 38, W: 24, turret: 8.5, barrel: 24, bw: 3 }),
  tank_heavy: () => tank({ L: 46, W: 28, turret: 10.5, barrel: 30, bw: 4, angular: true }),
  mbt: () => tank({ L: 46, W: 28, turret: 10, barrel: 34, bw: 3.4, angular: true, extra: rect(-20, -9, 6, 6, '#333830', 1, '') }),
  ifv: () => tank({ L: 42, W: 24, turret: 6, barrel: 20, bw: 1.8, muzzle: false, extra: rect(-20, -6, 12, 12, '#3a3f36', 1.5, '') }),
  mlrs: () => truck({ len: 46, bed: rect(-20, -9, 24, 18, '#4a5040', 1) + [0, 1, 2].map(i => [0, 1, 2].map(j => circ(-16 + i * 7, -5 + j * 5, 2, '#22261f', '')).join('')).join('') }),
  sam: () => truck({ len: 46, bed: [-7, -2.5, 2.5, 7].map(y => rect(-22, y - 1.8, 26, 3.6, '#d9d9d0', 1.5) + path(`M4,${y - 1.8} L8,${y} L4,${y + 1.8} Z`, '#c44')).join('') }),
  hovertank: () => hoverTank(),
  mech: () => mech(),
  robot: () => robot(),
  aegis: () => robot().replace(/#ff5a4a/g, GLOW) + circ(0, 0, 6, GLOW, `stroke="${O}" stroke-width="1" opacity="0.6"`) + line(0, 0, 22, 0, GLOW, 2.4),
  plasma_art: () => ell(0, 0, 24, 15, 'none', `stroke="${GLOW}" stroke-width="2.2" opacity="0.6" fill="none"`) + path('M-22,-11 L16,-11 L22,0 L16,11 L-22,11 L-25,0 Z', D) + rect(-16, -6, 40, 12, C, 5) + rect(-6, -9, 10, 18, '#3a4047', 2) + circ(24, 0, 4.5, '#c38cff') + circ(24, 0, 2, '#fff', '') + line(-25, -6, -25, 6, '#ff9d3b', 2.4),
  canoe: SHIP.canoe, galley: SHIP.galley, cog: SHIP.cog, frigate: SHIP.frigate, galleon: SHIP.galleon,
  ironclad: SHIP.ironclad, battleship: SHIP.battleship, destroyer: SHIP.destroyer, destroyer_modern: SHIP.destroyer_modern,
  submarine: SHIP.submarine, carrier: SHIP.carrier,
  biplane: AIR.biplane, biplanebomber: AIR.biplanebomber, fighter: AIR.fighter, bomber: AIR.bomber,
  jet: AIR.jet, heli: AIR.heli, drone: AIR.drone, interceptor: AIR.interceptor, cruiser: AIR.cruiser,
};

export function spriteSVG(key) {
  const body = (SPRITES[key] || SPRITES.sword)();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-36 -36 72 72" width="72" height="72">${body}</svg>`;
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const ch = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) + amt * 255)));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

export function tintSVG(svg, color) {
  return svg.replaceAll('{{C}}', color).replaceAll('{{D}}', shade(color, -0.22)).replaceAll('{{L}}', shade(color, 0.25));
}

// Neutral export tint used for files on disk (and recognised again when loading them).
const EXC = '#3a7bd5';
export const EXPORT_TINT = { C: EXC, D: shade(EXC, -0.22), L: shade(EXC, 0.25) };
