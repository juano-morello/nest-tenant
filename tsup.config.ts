import { defineConfig } from 'tsup';

export default defineConfig({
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
});

