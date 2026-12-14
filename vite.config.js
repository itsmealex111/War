// Vite config. Built JS/CSS go to dist/_app so they never collide with public/assets (sprite overrides).
export default {
  build: {
    target: 'es2020',
    assetsDir: '_app',
    chunkSizeWarningLimit: 900,
  },
};
