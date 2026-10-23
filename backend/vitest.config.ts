import { defineConfig } from 'vitest/config';

// Pruebas unitarias: no necesitan base de datos.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts'],
  },
});
