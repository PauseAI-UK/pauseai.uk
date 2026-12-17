// The settings for a build on fixture data (DATA_FIXTURES=1): every outside
// service faked, and the keys set so pages that check for them don't show
// their "not configured" fallback. Shared by playwright.config.ts (this
// branch's build), scripts/serve-main.mjs (main's build), scripts/storyboard.mjs
// and the storyboard's tests, so every side is built and driven the same way.
//
// Plain JavaScript, not TypeScript, so the scripts can import it with Node.

/** The test MPs' inbox in a fixture build. */
export const TEST_MP_EMAIL = "test-mp@parliament.example";

/**
 * The letters inbox in a fixture build, and the tests (LETTERS_INBOX,
 * lib/letters/letters-inbox.server.ts): made up, as the real one's address isn't
 * in the repo, but at pauseai.uk, as it has a staff account.
 */
export const LETTERS_INBOX = "fixture-letters@pauseai.uk";

/**
 * The moment a fixture build thinks it is: the server (lib/now.ts and the
 * database's now(), tests/storyboard/global-setup.ts) and every page's clock
 * (tests/storyboard/fixtures.ts). After both flyering trackers' races, before
 * the march, and before the Luma fixture's upcoming events.
 */
export const FIXTURE_NOW = "2026-10-16T12:00:00.000Z";

/**
 * The storyboard gives each flow its own database, a copy of the template,
 * and names it in this cookie. A fixture build's lib/server/db.server.ts queries the
 * database the cookie names, if it has this prefix.
 */
export const FLOW_DATABASE_COOKIE = "storyboard_database";
export const FLOW_DATABASE_PREFIX = "pauseai_sb_";

/**
 * The request header by which `npm run serve`'s proxy says which
 * organisation's address a request was made to, such as marchtofreezeai.org
 * (scripts/serve.mjs; requestHost(), lib/site-hosts.ts): `next dev` behind
 * it has to be asked as localhost, so the request's own Host can't say.
 * Only a fixture build reads it.
 */
export const FIXTURE_HOST_HEADER = "x-fixture-host";

/**
 * Each organisation's address but the one any address works as
 * (lib/organisations.ts, which lib/site-hosts.test.ts checks this
 * against). A fixture build serves each at an address of its own, as the
 * live site does, which whoever starts the build tells it (FIXTURE_ORIGINS,
 * fixtureEnv()): `npm run serve` at a port each (scripts/serve.mjs), and
 * the storyboard's server at a loopback address each (loopbackOrigins()).
 */
export const FIXTURE_HOSTS = ["marchtofreezeai.org"];

/**
 * Where a build whose own address is `origin`, on this machine, serves each
 * of FIXTURE_HOSTS, by that host: the same port at the next loopback
 * address, 127.0.0.2 for the first. Each is a host of its own, so a browser
 * keeps its cookies apart, as it does the live sites', and with no name to
 * look up, so a browser, Playwright's requests and fetch all reach it.
 *
 * @param {string} origin
 * @returns {Record<string, string>}
 */
export function loopbackOrigins(origin) {
  return Object.fromEntries(
    FIXTURE_HOSTS.map((host, nth) => {
      const address = new URL(origin);
      address.hostname = `127.0.0.${nth + 2}`;
      return [host, address.origin];
    }),
  );
}

/** The response header a storyboard build names the checkout it was built from in (FIXTURE_CHECKOUT, next.config.ts). */
export const CHECKOUT_HEADER = "X-Fixture-Checkout";

/**
 * The response header a storyboard build names the tree it was built from in, the git hash of the checkout's
 * files as they were, uncommitted and untracked ones too (FIXTURE_TREE, next.config.ts).
 */
export const TREE_HEADER = "X-Fixture-Tree";

/** @param {{ outboxDir: string, origin?: string, origins?: Record<string, string> }} options */
export function fixtureEnv({ outboxDir, origin = "", origins = {} }) {
  return {
    DATA_FIXTURES: "1",
    // The address the build is served at, which its links and redirects use, as the live site's do its own
    // (SITE_ORIGIN, next.config.ts).
    FIXTURE_ORIGIN: origin,
    // Where it serves each other organisation, by the organisation's own host (FIXTURE_HOSTS), as JSON.
    FIXTURE_ORIGINS: JSON.stringify(origins),
    FIXTURE_NOW,
    // Analytics loads only on the live site (lib/analytics.server.ts). The
    // storyboard turns it on to drive the cookie consent flow, and blocks
    // every request to Google (tests/storyboard/fixtures.ts).
    ANALYTICS: "1",
    // The fake WhatsApp (lib/server/fixtures/whatsapp.ts). tests/whatsapp-webhooks.ts signs the storyboard's
    // webhooks with the secret.
    WHATSAPP_TOKEN: "fixture",
    WHATSAPP_ACCOUNT_ID: "fixture-account",
    WHATSAPP_APP_SECRET: "fixture-whatsapp-secret",
    WHATSAPP_APP_ID: "fixture-app",
    LUMA_API_KEY: "fixture",
    // The fake Anthropic (lib/server/fixtures/fakes/anthropic.ts).
    ANTHROPIC_API_KEY: "fixture",
    // tests/luma-webhooks.ts signs the storyboard's webhooks with it.
    LUMA_WEBHOOK_SECRET: "fixture-luma-webhook-secret",
    CIVICRM_CHAPTER_KEY: "fixture",
    CIVICRM_ACCESS_CLIENT_ID: "fixture",
    CIVICRM_ACCESS_CLIENT_SECRET: "fixture",
    STRIPE_WALL_OF_THANKS_KEY: "fixture",
    // Not one of Cloudflare's test secrets, which are refused outside
    // development. The Turnstile fixture passes every token.
    TURNSTILE_SECRET_KEY: "fixture",
    // Draws the widget, from a stand-in script the tests serve.
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "fixture",
    TEST_MP_EMAIL,
    CRON_SECRET: "fixture-cron-secret",
    // Encrypts the fixture Gmail's tokens when a flow connects it.
    GMAIL_TOKEN_KEY: Buffer.alloc(32, 1).toString("base64"),
    // Encrypts the keys a flow pastes into an organisation's Keys page.
    ORG_KEYS_KEY: Buffer.alloc(32, 2).toString("base64"),
    POSTMARK_SERVER_TOKEN: "fixture",
    POSTMARK_WEBHOOK_USER: "postmark",
    POSTMARK_WEBHOOK_PASSWORD: "fixture-webhook-password",
    POLICY_INBOX: "policy@example.org",
    // Each email sent is also written here (lib/server/fixtures/outbox.ts).
    OUTBOX_DIR: outboxDir,
    LETTERS_INBOX,
    // Mail to the letters inbox that a flow writes, for the fake Gmail to pick up (lib/server/fixtures/letters-inbox.ts).
    LETTERS_INBOX_DIR: `${outboxDir}/letters-inbox`,
    // The outside services a flow has made fail for itself (lib/server/fixtures/failing-services.ts).
    FAILING_DIR: `${outboxDir}/failing`,
    // The events a flow has put on the fake Luma calendar, with their guests (lib/server/fixtures/flow-luma.ts).
    LUMA_DIR: `${outboxDir}/luma`,
  };
}
