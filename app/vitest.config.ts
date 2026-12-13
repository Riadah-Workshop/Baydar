import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit tests for the pure calculation modules (weather, advice, poultry, dairy, planting, geometry).
// Screens are covered by tests/e2e.py in a real browser.
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
  resolve: {
    alias: {
      'react-native': fileURLToPath(new URL('./tests/stubs/react-native.ts', import.meta.url)),
      '@react-native-async-storage/async-storage': fileURLToPath(new URL('./tests/stubs/async-storage.ts', import.meta.url)),
    },
  },
});
