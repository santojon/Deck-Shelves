import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

// The @host/api shim reads globals that only exist in the live renderer, so tests alias it to a stub.
export default defineConfig({
  define: {
    __DEV__: JSON.stringify(true),
    __QA__: JSON.stringify({}),
    __QA_ON__: JSON.stringify(false),
  },
  resolve: {
    // The linked packages would otherwise load the React copies in their own node_modules.
    dedupe: ['react', 'react-dom'],
    alias: {
      '@host/api': fileURLToPath(new URL('./src/test/stubs/host-api.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/test/**/*.test.ts'],
    // A test that starts the whole plugin takes seconds on a busy machine.
    testTimeout: 20_000,
  },
})
