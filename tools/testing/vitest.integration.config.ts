/**
 * Separate Vitest config for INTEGRATION tests (hit the ephemeral local DB) — Pattern A/B of
 * testing-strategy.md §3. Copy to project root as vitest.integration.config.ts.
 *
 * Kept apart from the unit config on purpose:
 *   - unit (`npm test`)          → fast, no DB, `*.test.ts` (must EXCLUDE `*.integration.test.ts`)
 *   - integration (`test:integration`) → this file, needs `supa start` first (`supabase start` in CI), `*.integration.test.ts`
 *
 * package.json:
 *   "test:integration": "vitest run --config vitest.integration.config.ts"
 * And in the UNIT vitest config add:  exclude: ["**\/*.integration.test.ts", ...]
 */
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['**/*.integration.test.ts'],
    environment: 'node', // hits the DB directly; ⊥ jsdom
    fileParallelism: false, // serial — every file shares ONE ephemeral DB
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // [FILL PER PROJECT] optional: globalSetup to start/seed the DB if not started externally.
    // globalSetup: "./tools/testing/global-setup.ts",
  },
})
