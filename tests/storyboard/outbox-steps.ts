// The emails the build under test has sent, from its outbox
// (lib/server/fixtures/outbox.ts). A flow pictures one with emailFrame
// (./email-frame.ts).
import { test } from "@playwright/test";
import { OUTBOX_DIR } from "../checkout.mjs";
import { type OutboxEmail, readOutbox } from "@/lib/server/fixtures/outbox";
import { flowDatabaseName } from "./flow-database-name";

/**
 * The newest email this flow has had the build send that `matches`. Every
 * flow's emails land in one outbox, and flows run at once, so it keeps to
 * those the build sent for this flow's database: another flow's can't match,
 * however alike.
 */
export function newestEmail(matches: (email: OutboxEmail) => boolean): OutboxEmail | undefined {
  const flow = flowDatabaseName(test.info());
  return readOutbox(OUTBOX_DIR)
    .filter((email) => email.FlowDatabase === flow && matches(email))
    .at(-1);
}

/** The newest email sent to `to`, an address, with a name or without. */
export function newestEmailTo(to: string): OutboxEmail | undefined {
  return newestEmail((email) => email.To === to || email.To.endsWith(`<${to}>`));
}
