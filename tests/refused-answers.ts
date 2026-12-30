import { OutsideFailure } from "@/lib/server/outside-services/outside-failure.server";

// An outside service's answer that a test wrote, which the site refused for
// not being the shape it reads (shaped() in
// lib/server/outside-services/outside-failure.server.ts), and carried on
// without. A test that expects nothing back from the service would pass on
// it, whatever it's about, so tests/vitest.setup.node.ts fails the test it
// happens in. A test that's about such an answer takes it. One the code throws
// on, to whatever called it, isn't kept, as the test sees that for itself.

let refused: string[] = [];

/** Keeps `error` if it's a refusal for an answer's shape: called with every error the site reports or keeps. */
export function seeRefused(error: unknown): void {
  if (error instanceof OutsideFailure && error.message.includes("isn't the shape we read")) refused.push(error.message);
}

/** What was refused since this was last asked, each naming the service and the fields that were wrong. */
export function takeRefused(): string[] {
  const taken = refused;
  refused = [];
  return taken;
}
