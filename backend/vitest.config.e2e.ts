import { defineConfig } from 'vitest/config';

// Pruebas de integración: levantan la API completa contra la base `ecosur_test`
// (TEST_DATABASE_URL). Se ejecutan en serie porque comparten la base.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: ['./test/global-setup.ts'],
    setupFiles: ['./test/setup-env.ts'],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
  },
});
