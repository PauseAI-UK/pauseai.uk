// Loaded into the fixture build's server before it starts
// (scripts/serve-fixture.mjs, with Node's --import): keeps, for each flow of
// the storyboard, the address of every request the server gets from it, and
// the host it was asked to answer as (FIXTURE_HOST_HEADER, blank for the
// build's own), a line each in a file named after the flow's database (REQUESTS_DIR,
// tests/checkout.mjs). tests/storyboard/fixtures.ts reads it as what the flow
// opened, for working out which flows a change can reach
// (scripts/storyboard-reach.mjs).
//
// The server sees what no browser's events do: each step of a redirect that
// a flow's own request follows, and a request from a browser the flow started
// for itself. Next's prefetches of the pages a link points to aren't kept:
// nothing of one is seen until the link is followed, which asks again or, if
// the page came whole, moves the address, which the flow's browser records.
import { appendFileSync, mkdirSync } from "node:fs";
import http from "node:http";
import { availableParallelism, loadavg } from "node:os";
import { join } from "node:path";
import {
  FIXTURE_HOST_HEADER,
  FLOW_DATABASE_COOKIE,
  FLOW_DATABASE_PREFIX,
} from "../lib/server/fixtures/fixture-env.mjs";

const dir = process.env.STORYBOARD_REQUESTS_DIR;
if (dir) {
  const flowOf = new RegExp(`(?:^|;\\s*)${FLOW_DATABASE_COOKIE}=(${FLOW_DATABASE_PREFIX}\\w+)`);
  /** Adds a request's line to its flow's file. The folder is made as needed: a run empties the one it's in as it starts. */
  const keep = (flow, line) => {
    const file = join(dir, `${flow}.txt`);
    try {
      appendFileSync(file, `${line}\n`);
    } catch {
      mkdirSync(dir, { recursive: true });
      appendFileSync(file, `${line}\n`);
    }
  };
  const emit = http.Server.prototype.emit;
  http.Server.prototype.emit = function (event, request, ...rest) {
    // A connection that goes wrong, said in the server's log beside the flows' failures, with the machine's load,
    // so a flow's request that's reset can be told from the server's side.
    if (event === "clientError") {
      console.error(
        `A connection to the fixture server failed: ${request?.code ?? request}, load ${loadavg()[0].toFixed(0)} on ${availableParallelism()} cores`,
      );
    }
    if (event === "request") {
      // Whatever goes wrong here, the request is still answered. A flow that finds none of its requests kept
      // records nothing of what it opened, so it's never carried (tests/storyboard/fixtures.ts).
      try {
        const flow = flowOf.exec(request.headers.cookie ?? "")?.[1];
        if (flow && !request.headers["next-router-prefetch"])
          keep(flow, `${request.url} ${request.headers[FIXTURE_HOST_HEADER] ?? ""}`);
      } catch (error) {
        console.error("Couldn't keep a flow's request:", error);
      }
    }
    return emit.call(this, event, request, ...rest);
  };
}
