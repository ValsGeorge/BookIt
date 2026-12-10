import { config } from 'dotenv';
import { defineConfig } from 'vitest/config';

// Load .env.test into process.env before anything else reads it.
// override: values here win over anything already set (for example from .env).
// In CI the file is missing and the workflow's env vars are used instead.
config({ path: '.env.test', override: true, quiet: true });

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: ['./test/global-setup.ts'],
  },
});
