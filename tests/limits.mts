/**
 * How long each Vitest test, and each hook, may take, in both projects
 * (vitest.config.mts). It's there to end a test that waits for what never
 * comes, not to say how fast one should be: a machine running several
 * checkouts' gates at once has taken over 25 times as long as a quiet one, on
 * tests that take two seconds. So no test sets a shorter one of its own. A
 * test that timed out also goes on running while the next begins, which can
 * then fail on its rows.
 */
export const TEST_LIMIT_MS = 3 * 60_000;
