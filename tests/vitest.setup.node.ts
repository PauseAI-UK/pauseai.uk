// Setup for the "node" Vitest project: fixture responses for outside
// services, and an error for any request without one.
// First, as Next's server does: the AsyncLocalStorage its own modules keep the request or page in hand in, which
// they take from the global as they load.
import "next/dist/server/node-environment-baseline";
import { afterAll, afterEach, beforeAll, inject, vi } from "vitest";
import { server } from "./fixtures/msw";
import { count, JIT_ABOVE_COST, keepTally, priceQueries, tooCostly, type Priced, type Tally } from "./query-costs";
import { LETTERS_INBOX } from "@/lib/server/fixtures/fixture-env.mjs";
import { resetFlowLuma } from "@/lib/server/fixtures/flow-luma";
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import { setOrganisationOutsideRequests } from "@/lib/server/organisation.server";
import type { KeyService } from "@/lib/keys/keys";
import { waiting } from "@/lib/server/outside-services/outside-binding.server";

// Unit tests choose their responses through MSW, and their clock with fake
// timers. A DATA_FIXTURES=1 or FIXTURE_NOW inherited from a Playwright build
// (which runs these tests first) would bypass that.
delete process.env.DATA_FIXTURES;
delete process.env.FIXTURE_NOW;
// Mail to the letters inbox goes straight into the fake's mailbox in this
// process (lib/server/fixtures/letters-inbox.ts), which every test has.
delete process.env.LETTERS_INBOX_DIR;
process.env.LETTERS_INBOX = LETTERS_INBOX;
// A test's part of the fake Luma calendar is in this process's memory (lib/server/fixtures/flow-luma.ts).
delete process.env.LUMA_DIR;
// Next sets this from next.config.ts's experimental.authInterrupts, which
// forbidden() needs, as requireStaff() calls it for a part someone can't open.
process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = "true";
// The tests run outside a request, as PauseAI UK unless they say otherwise
// with inOrganisation(); the storyboard is what tests that the site's own
// work outside a request is given its organisation.
setOrganisationOutsideRequests(DEFAULT_ORGANISATION);
// On a build whose own address is PauseAI UK's, as the live site's is, so a
// link in an email can be built (lib/site-url.server.ts); a test of another
// build stubs its own (SITE_ORIGIN).
process.env.SITE_ORIGIN = "https://pauseai.uk";
// A binding asks a failing service again without waiting the seconds it
// would, so a test of what a run does when a service is down doesn't wait
// them. The bindings' own tests wait, on fake timers.
waiting.for = async () => undefined;

// A test reads an organisation's key to an outside service from the
// environment it stubs, whichever organisation it works as, with no
// database. The keys' own tests unmock this, to read them from the table
// (lib/server/organisation-keys.server.test.ts).
vi.mock("@/lib/server/organisation-keys.server", async (importOriginal) => {
  const keys = await importOriginal<typeof import("@/lib/server/organisation-keys.server")>();
  return { ...keys, organisationKey: async (service: KeyService) => keys.environmentKey(service) };
});

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  server.resetHandlers();
  // Each test starts with the fixture's calendar alone, whatever the one before gave the fake or added to it.
  resetFlowLuma();
});
afterAll(() => server.close());

// Every query a test runs is priced, and one over JIT's threshold fails it
// (tests/query-costs.ts). A query in a file's hooks fails the file. Each
// file's tally goes to the run's summary (tests/vitest.global-setup.node.ts).
// Not on Netlify's build, which runs the tests with no Postgres. A mock in
// a setup file is every test file's.
vi.mock("postgres", async (importOriginal) => {
  const { pricingDriver } = await import("./query-costs");
  const postgres = await importOriginal<typeof import("postgres")>();
  return { ...postgres, default: pricingDriver(postgres.default) };
});
const tallies = inject("queryCostsDir");
if (tallies) {
  let tally: Tally = { queries: 0 };
  let found: Priced[] = [];
  priceQueries((priced) => {
    tally = count(tally, priced);
    if (priced.cost > JIT_ABOVE_COST) found.push(priced);
  });
  const fail = () => {
    if (found.length === 0) return;
    const costly = found;
    found = [];
    throw new Error(tooCostly(costly));
  };
  afterEach(fail);
  afterAll(() => {
    keepTally(tallies, tally);
    fail();
  });
}
