import { createHash } from "node:crypto";
import { basename } from "node:path";
import { test } from "@playwright/test";

/**
 * A short ID of the flow running, `length` hex digits, for an address or
 * token of its own, as flows run alongside each other. It's made from what
 * names the flow wherever its suite runs, its spec file's name, its title
 * and its viewport, so main's run of a flow gives the same ID as a branch's,
 * and a frame that shows it is the same in both. Playwright's own test ID
 * depends on where the suite is.
 */
export function flowId(length = 8): string {
  const { file, titlePath, project } = test.info();
  const flow = [basename(file), ...titlePath.slice(1), project.name].join("|");
  return createHash("sha256").update(flow).digest("hex").slice(0, length);
}
