import { createHash } from "node:crypto";
import type { TestInfo } from "@playwright/test";
import { FLOW_DATABASES } from "../checkout.mjs";

/**
 * The name of a flow's own database (the flowDatabase fixture, ./fixtures.ts).
 * Named after the test, so a flow run twice, or alongside others, never
 * shares one: a hash, as the test's id and the checkout's are more than
 * Postgres's 63 characters. What the build sends for the flow is kept under
 * this name too, such as its emails in the outbox (./outbox-steps.ts).
 */
export function flowDatabaseName(testInfo: Pick<TestInfo, "testId" | "repeatEachIndex" | "retry">): string {
  const flow = `${testInfo.testId} ${testInfo.repeatEachIndex} ${testInfo.retry}`;
  return `${FLOW_DATABASES}${createHash("sha256").update(flow).digest("hex").slice(0, 24)}`;
}
