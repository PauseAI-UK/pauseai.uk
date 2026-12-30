// MSW server for the "node" Vitest project (started in tests/vitest.setup.node.ts).
// Every outside request gets its fixture from outside-services.ts. One
// without gets a network error, and fails the test it was made in, whatever
// the code under test does about the error: no test can reach a real API. A
// server a test starts on this machine answers for itself.
import { http, HttpResponse, passthrough } from "msw";
import { setupServer } from "msw/node";
import { fixtureResponse } from "@/lib/server/fixtures/outside-services";

const THIS_MACHINE = new Set(["127.0.0.1", "localhost"]);

let unanswered: string[] = [];

/** The requests made since this was last asked that no fixture or handler answered, each as its method and address. */
export function takeUnanswered(): string[] {
  const taken = unanswered;
  unanswered = [];
  return taken;
}

export const server = setupServer(
  http.all("*", async ({ request }) => {
    if (THIS_MACHINE.has(new URL(request.url).hostname)) return passthrough();
    const answer = fixtureResponse(request.url, {
      method: request.method,
      headers: request.headers,
      // A PUT stores bytes (Netlify Blobs); everything else sends text.
      body: request.method === "PUT" ? await request.arrayBuffer() : await request.text(),
    });
    if (answer) return answer;
    unanswered.push(`${request.method} ${request.url}`);
    return HttpResponse.error();
  }),
);
