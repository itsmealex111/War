# Terrain assets

Terrain is rendered procedurally by `src/render/terrainRenderer.js` (baked once per map into an
offscreen canvas: base colours, blended borders, trees, peaks, dunes, waves, buildings, bridges,
shoreline foam). Terrain colours and gameplay rules live in `src/data/terrain.js`.

To use bitmap tiles instead, add files here and draw them in `TerrainLayer.detail()`.
