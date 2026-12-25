import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION, type Organisation } from "@/lib/organisations";
import { serverProblems } from "./copy";
import { currentOrganisation } from "./organisation.server";
import { oneEvent, webhookRoute, WHOSE_ADDRESS } from "./webhook-route.server";

const EVENT = z.object({ n: z.number().optional() });
const SHAPES = { made: EVENT, ended: EVENT };
const UNREADABLE = serverProblems.badBody({ from: "Postmark" });

/** What a handler was called with, and for which organisation. */
type Handled = { type: string; event: unknown; id: string | null; organisation: Organisation };
let handled: Handled[];

beforeEach(() => {
  handled = [];
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

/** A handler that keeps what it was called with, and answers the event's `n`. */
const keep =
  (type: string) =>
  async (event: { n?: number }, call: { id: string | null }): Promise<number> => {
    handled.push({ type, event, id: call.id, organisation: await currentOrganisation() });
    return event.n ?? 0;
  };

/** A service whose body carries a list of events, sent with the header "secret: yes", and with no ID for a call. */
const POST = webhookRoute({
  from: "Example",
  service: "luma",
  verify: (request: Request) => (request.headers.get("secret") === "yes" ? { organisation: WHOSE_ADDRESS } : undefined),
  id: null,
  body: "json",
  events: (body: object) =>
    (body as { events: { type: unknown; n?: number }[] }).events.map((event) => ({ type: event.type, event })),
  shapes: SHAPES,
  handlers: { made: keep("made"), ended: keep("ended") },
  problems: { unreadable: UNREADABLE },
  answer: (did: number[]) => ({ did }),
});

/** The same service's call, with these headers. */
const call = (body: unknown, headers: Record<string, string> = { secret: "yes" }) =>
  new Request("https://pauseai.uk/api/example", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("webhookRoute", () => {
  it("answers 401 to a call its service didn't send, reading nothing of it", async () => {
    const res = await POST(call({ events: [{ type: "made" }] }, {}));
    expect(res.status).toBe(401);
    expect(handled).toEqual([]);
    expect(console.info).not.toHaveBeenCalled();
  });

  it("hands each event to its type's handler, in the body's order, and answers what they did, noting it", async () => {
    const res = await POST(
      call({
        events: [
          { type: "ended", n: 2 },
          { type: "made", n: 1 },
        ],
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ did: [2, 1] });
    expect(handled.map(({ type, id }) => [type, id])).toEqual([
      ["ended", null],
      ["made", null],
    ]);
    expect(console.info).toHaveBeenCalledExactlyOnceWith('Example webhook, ended, made: {"did":[2,1]}');
  });

  it("notes an event of a type it has no handler for, by its type, and passes over it", async () => {
    const res = await POST(call({ events: [{ type: "moved" }, { type: "made", n: 1 }, {}, { type: ["made"] }] }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ did: [1] });
    expect(handled.map(({ type }) => type)).toEqual(["made"]);
    expect(vi.mocked(console.info).mock.calls.flat()).toEqual([
      "Example webhook: no handler for moved",
      "Example webhook: no handler for undefined",
      'Example webhook: no handler for ["made"]',
      'Example webhook, moved, made, undefined, ["made"]: {"did":[1]}',
    ]);
  });

  it("reports a body it can't read, with why, and answers 200 as having done nothing, so it isn't sent again", async () => {
    // Not JSON, and JSON that's no object.
    for (const body of ["not json", "5", "null"]) {
      const res = await POST(call(body));
      expect(res.status, JSON.stringify(body)).toBe(200);
      expect(await res.json()).toEqual({ did: [] });
    }
    expect(handled).toEqual([]);
    const said = vi.mocked(console.error).mock.calls;
    expect(said.map(([what]) => what)).toEqual(Array(3).fill(UNREADABLE.what));
    expect(said.map(([, why]) => why)).toEqual([
      expect.stringContaining("JSON"),
      "Not a JSON object",
      "Not a JSON object",
    ]);
    expect(console.info).toHaveBeenLastCalledWith('Example webhook: {"did":[]}');
  });

  it("throws for an event that isn't the shape its type should be, once the rest are handled, so it's sent again", async () => {
    const events = [{ type: "made", n: "one" }, { type: "ended", n: 2 }, { type: "made" }];
    await expect(POST(call({ events }))).rejects.toMatchObject({
      service: "luma",
      kind: "unreadable",
      message: expect.stringContaining("for a made webhook isn't the shape we read: n:"),
    });
    expect(handled.map(({ type }) => type)).toEqual(["ended", "made"]);
  });

  it("throws on what a handler throws, reporting nothing, so Next answers 500 and keeps the error", async () => {
    const failing = webhookRoute({
      from: "Example",
      service: "luma",
      verify: () => ({ organisation: WHOSE_ADDRESS }),
      id: null,
      body: "json",
      events: oneEvent("type"),
      shapes: SHAPES,
      handlers: {
        made: () => {
          throw new Error("The database is down");
        },
        ended: () => 0,
      },
      problems: { unreadable: UNREADABLE },
      answer: (did: number[]) => ({ did }),
    });
    await expect(failing(call({ type: "made" }))).rejects.toThrow("The database is down");
    expect(console.error).not.toHaveBeenCalled();
    expect(await (await failing(call({ type: "ended" }))).json()).toEqual({ did: [0] });
  });

  it("does a call's work for the organisation whose address it came to, where its spec says that", async () => {
    await POST(call({ events: [{ type: "made" }] }));
    expect(handled[0].organisation).toBe(PAUSEAI_UK_ORGANISATION);
  });

  describe("with an ID for each call, signed for an organisation", () => {
    /** A service that signs for March to Freeze AI, whatever address the call came to, and gives each call an ID. */
    const signed = webhookRoute({
      from: "Example",
      service: "luma",
      verify: () => ({ organisation: ALLIANCE_ORGANISATION, at: 5 }),
      id: (request: Request) => request.headers.get("call-id"),
      body: "json",
      events: oneEvent("type"),
      shapes: SHAPES,
      handlers: {
        made: (event, { id, by }) => keep("made")({ n: by.at }, { id }),
        ended: keep("ended"),
      },
      problems: { unreadable: UNREADABLE },
      // What it answers is worked out for the organisation too.
      answer: async (did: number[]) => ({ did, organisation: (await currentOrganisation()).id }),
    });

    it("does the work for the organisation that signed it, and hands the handler the ID and who signed", async () => {
      const res = await signed(call({ type: "made" }, { "call-id": "call_1" }));
      expect(await res.json()).toEqual({ did: [5], organisation: ALLIANCE_ORGANISATION.id });
      expect(handled).toEqual([{ type: "made", event: { n: 5 }, id: "call_1", organisation: ALLIANCE_ORGANISATION }]);
      expect(console.info).toHaveBeenLastCalledWith(
        `Example webhook call_1, made: {"did":[5],"organisation":${ALLIANCE_ORGANISATION.id}}`,
      );
    });

    it("answers 400 to a call without its ID, reading nothing of it", async () => {
      for (const headers of [{}, { "call-id": "" }] as Record<string, string>[]) {
        const res = await signed(call({ type: "made" }, headers));
        expect(res.status).toBe(400);
      }
      expect(handled).toEqual([]);
      expect(console.error).not.toHaveBeenCalled();
    });
  });

  it("refuses, as it's compiled, a spec whose handlers miss a type it says it handles", () => {
    const spec = {
      from: "Example",
      service: "luma",
      verify: () => ({ organisation: WHOSE_ADDRESS }),
      id: null,
      body: "json",
      events: oneEvent("type"),
      shapes: SHAPES,
      problems: { unreadable: UNREADABLE },
      answer: (did: number[]) => ({ did }),
    } as const;
    // @ts-expect-error -- no handler for "ended"
    expect(webhookRoute({ ...spec, handlers: { made: () => 0 } })).toBeTypeOf("function");
    // @ts-expect-error -- a spec says how a call's ID is read, or that there's none
    expect(webhookRoute({ ...spec, id: undefined, handlers: { made: () => 0, ended: () => 0 } })).toBeTypeOf(
      "function",
    );
  });
});
