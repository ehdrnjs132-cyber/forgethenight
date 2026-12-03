import { defineConfig } from 'vitest/config';

// Every build gets an id (2026-12-03, user: "패치되면 유저들에게 패치 내역이 있습니다 하고 자동 새로고침"): the game
// carries it as __BUILD_ID__ and the build writes it to version.json; a running game that sees a different id
// in version.json knows a patch is out (src/online/patch.ts).
const BUILD_ID = String(Date.now());

export default defineConfig({
  base: './',
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 2000,
  },
  plugins: [
    {
      name: 'ftn-version',
      apply: 'build',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) });
      },
    },
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
