import { defineConfig } from 'tsup';

export default defineConfig([
  // Library builds (ESM + CJS)
  {
    entry: [
      'src/index.ts',
      'src/adapters/typeorm/index.ts',
      'src/adapters/prisma/index.ts',
      'src/adapters/drizzle/index.ts',
      'src/policy-builder/index.ts',
    ],
    format: ['cjs', 'esm'],
    dts: true,
    splitting: false,
    sourcemap: true,
    clean: true,
    outDir: 'dist',
  },
  // CLI build (CJS only, with shebang)
  {
    entry: { 'cli/index': 'src/cli/index.ts' },
    format: ['cjs'],
    dts: false,
    splitting: false,
    sourcemap: true,
    clean: false,
    outDir: 'dist',
    banner: {
      js: '#!/usr/bin/env node',
    },
  },
]);

