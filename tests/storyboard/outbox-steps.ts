// The emails the build under test has sent, from its outbox
// (lib/server/fixtures/outbox.ts). A flow pictures one with emailFrame
// (./email-frame.ts).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "@playwright/test";
import { OUTBOX_DIR } from "../checkout.mjs";
import { fromEml, type OutboxEmail, readOutbox } from "@/lib/server/fixtures/outbox";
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

/**
 * The emails the build has sent for the flow on `database` since `since`, a
 * time in milliseconds, oldest first. A file in the outbox is named by when
 * it was sent (lib/server/fixtures/outbox.ts), so the many from before,
 * other flows', aren't read.
 */
export function emailsSince(since: number, database: string): OutboxEmail[] {
  let files: string[];
  try {
    files = readdirSync(OUTBOX_DIR);
  } catch {
    // Nothing has been sent yet.
    return [];
  }
  return files
    .filter((file) => file.endsWith(".eml") && Number(file.split("-")[0]) >= since)
    .sort()
    .map((file) => fromEml(readFileSync(join(OUTBOX_DIR, file), "utf8")))
    .filter((email) => email.FlowDatabase === database);
}

/** The newest email sent to `to`, an address, with a name or without. */
export function newestEmailTo(to: string): OutboxEmail | undefined {
  return newestEmail((email) => email.To === to || email.To.endsWith(`<${to}>`));
}
