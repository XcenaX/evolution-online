import { defineConfig } from 'vitest/config';
export default defineConfig({
  // socket tests play whole games over real sockets; 5 s is too tight on a busy machine
  test: { include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'], testTimeout: 20000 },
});
