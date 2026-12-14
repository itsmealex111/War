// Terrain rules. Speed multipliers are per mobility type; 0 = impassable.
// defense: fraction of incoming damage absorbed (ground units only).
// conceal: multiplier applied to an enemy's vision when looking at a unit standing here.
// sight: multiplier on the vision of a unit standing here.
export const MOBILITY = ['foot', 'mounted', 'wheeled', 'tracked', 'hover', 'naval', 'air'];

export const TERRAIN = {
  grass:    { name: 'Grassland', color: '#3d5a37', defense: 0.0,  conceal: 1.0,  sight: 1.0,  speed: { foot: 1, mounted: 1, wheeled: 1, tracked: 1, hover: 1, naval: 0, air: 1 } },
  forest:   { name: 'Forest',    color: '#28432c', defense: 0.25, conceal: 0.6,  sight: 0.8,  speed: { foot: 0.7, mounted: 0.55, wheeled: 0.4, tracked: 0.5, hover: 0.6, naval: 0, air: 1 } },
  desert:   { name: 'Desert',    color: '#a38d5c', defense: 0.0,  conceal: 1.1,  sight: 1.1,  speed: { foot: 0.8, mounted: 0.9, wheeled: 0.85, tracked: 0.95, hover: 1, naval: 0, air: 1 } },
  mountain: { name: 'Mountain',  color: '#6c6d64', defense: 0.35, conceal: 0.8,  sight: 1.35, speed: { foot: 0.45, mounted: 0.35, wheeled: 0, tracked: 0, hover: 0.5, naval: 0, air: 1 } },
  snow:     { name: 'Snowfield', color: '#c9d3d4', defense: 0.05, conceal: 1.0,  sight: 1.0,  speed: { foot: 0.65, mounted: 0.6, wheeled: 0.55, tracked: 0.8, hover: 1, naval: 0, air: 1 } },
  river:    { name: 'River',     color: '#3f7087', defense: -0.1, conceal: 1.0,  sight: 1.0,  speed: { foot: 0.35, mounted: 0.4, wheeled: 0, tracked: 0, hover: 0.9, naval: 0.8, air: 1 } },
  ocean:    { name: 'Ocean',     color: '#22475c', defense: 0.0,  conceal: 1.0,  sight: 1.0,  speed: { foot: 0, mounted: 0, wheeled: 0, tracked: 0, hover: 0.9, naval: 1, air: 1 } },
  urban:    { name: 'Urban',     color: '#5d605b', defense: 0.35, conceal: 0.65, sight: 0.8,  speed: { foot: 0.85, mounted: 0.7, wheeled: 0.9, tracked: 0.7, hover: 0.8, naval: 0, air: 1 } },
  beach:    { name: 'Beach',     color: '#c2ad78', defense: -0.05, conceal: 1.1, sight: 1.0,  speed: { foot: 0.8, mounted: 0.8, wheeled: 0.7, tracked: 0.85, hover: 1, naval: 0, air: 1 } },
  bridge:   { name: 'Bridge',    color: '#7a6347', defense: 0.0,  conceal: 1.0,  sight: 1.0,  speed: { foot: 1, mounted: 1, wheeled: 1, tracked: 0.9, hover: 1, naval: 0.6, air: 1 } },
};

export const TERRAIN_IDS = Object.keys(TERRAIN);
// Compact single-char codes for serialization.
export const TERRAIN_CODE = { grass: 'g', forest: 'f', desert: 'd', mountain: 'm', snow: 's', river: 'r', ocean: 'o', urban: 'u', beach: 'b', bridge: 'k' };
export const CODE_TERRAIN = Object.fromEntries(Object.entries(TERRAIN_CODE).map(([k, v]) => [v, k]));

export function terrainSpeed(terrainId, mobility) {
  const t = TERRAIN[terrainId] || TERRAIN.grass;
  return t.speed[mobility] ?? 0;
}

export const WEATHER = {
  clear:     { name: 'Clear',      vision: 1.0,  accuracy: 1.0,  speed: 1.0 },
  rain:      { name: 'Rain',       vision: 0.8,  accuracy: 0.85, speed: 0.9 },
  fog:       { name: 'Fog',        vision: 0.6,  accuracy: 0.9,  speed: 1.0 },
  snow:      { name: 'Snowstorm',  vision: 0.75, accuracy: 0.85, speed: 0.8 },
  sandstorm: { name: 'Sandstorm',  vision: 0.55, accuracy: 0.75, speed: 0.85 },
};

export const TIME_OF_DAY = {
  day:   { name: 'Day',   vision: 1.0 },
  dusk:  { name: 'Dusk',  vision: 0.85 },
  night: { name: 'Night', vision: 0.65 },
};
