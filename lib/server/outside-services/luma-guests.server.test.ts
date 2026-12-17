import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import {
  addLumaGuest,
  addLumaGuests,
  decideLumaGuest,
  getEventGuest,
  getEventGuestCount,
  getRaceCounts,
  getSourceCounts,
  listEventGuests,
  questionKept,
} from "./luma-guests.server";
import { inRun } from "../run-store.server";
import { inOrganisation } from "../organisation.server";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { lumaProblems } from "./luma-copy";
import { WAITS } from "./outside-binding.server";

const { organisationKey } = vi.hoisted(() => ({ organisationKey: vi.fn() }));
// The key as a test gives it, else the environment's, as every other test reads it.
vi.mock("@/lib/server/organisation-keys.server", async (importOriginal) => {
  const keys = await importOriginal<typeof import("@/lib/server/organisation-keys.server")>();
  organisationKey.mockImplementation(async (service: Parameters<typeof keys.environmentKey>[0]) =>
    keys.environmentKey(service),
  );
  return { ...keys, organisationKey };
});

const TAGS = ["stratford", "brixton"] as const;
const GUESTS = "https://public-api.luma.com/v1/events/guests/list";
const EVENT = "https://public-api.luma.com/v1/events/get";

// The page shows its "check the Luma access settings" note whenever this is null.
describe("getSourceCounts", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns null without an API key, without calling Luma", async () => {
    vi.stubEnv("LUMA_API_KEY", "");
    let called = false;
    server.use(
      http.get(GUESTS, () => {
        called = true;
        return HttpResponse.json({});
      }),
    );
    expect(await getSourceCounts("evt-x", TAGS)).toBeNull();
    expect(called).toBe(false);
  });

  it("returns null when Luma rejects the key", async () => {
    vi.stubEnv("LUMA_API_KEY", "revoked");
    server.use(http.get(GUESTS, () => new HttpResponse(null, { status: 401 })));
    expect(await getSourceCounts("evt-x", TAGS)).toBeNull();
  });

  it("returns null when the request throws", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    server.use(http.get(GUESTS, () => HttpResponse.error()));
    expect(await getSourceCounts("evt-x", TAGS)).toBeNull();
  });

  it("pages through the guest list with the key, a counted status at a time, each page kept a minute, accepting both entry shapes", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const requests: URLSearchParams[] = [];
    server.use(
      http.get(GUESTS, ({ request }) => {
        const params = new URL(request.url).searchParams;
        requests.push(params);
        expect(request.headers.get("x-luma-api-key")).toBe("k");
        if (params.get("approval_status") === "waitlist")
          return HttpResponse.json({ entries: [{ utm_source: "brixton" }], has_more: false });
        if (params.get("approval_status") !== "approved") return HttpResponse.json({});
        // A page that ends with someone who never registered isn't the last.
        return params.get("pagination_cursor") === null
          ? HttpResponse.json({
              entries: [
                { api_id: "g1", guest: { utm_source: "brixton", registered_at: "2026-10-01T10:00:00.000Z" } },
                null,
                { registered_at: null },
              ],
              has_more: true,
              next_cursor: "c2",
            })
          : HttpResponse.json({ entries: [{ utm_source: "stratford" }], has_more: false });
      }),
    );

    expect(await getSourceCounts("evt-x", TAGS)).toEqual({ counts: { stratford: 1, brixton: 2 }, other: 1, total: 4 });
    expect(requests.map((p) => [p.get("approval_status"), p.get("pagination_cursor")])).toEqual([
      ["approved", null],
      ["approved", "c2"],
      ["pending_approval", null],
      ["waitlist", null],
    ]);
    expect(requests[0].get("event_id")).toBe("evt-x");
    expect(requests[0].get("pagination_limit")).toBe("50");
    expect(fetchSpy.mock.calls[0][1]).toMatchObject({ next: { revalidate: 60 } });
    fetchSpy.mockRestore();
  });

  it("treats a response with no entries as nobody registered", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    server.use(http.get(GUESTS, () => HttpResponse.json({ has_more: false })));
    expect(await getSourceCounts("evt-x", TAGS)).toEqual({ counts: { stratford: 0, brixton: 0 }, other: 0, total: 0 });
  });

  it("reads the shared fixture by default", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    expect(await getSourceCounts("evt-x", TAGS)).toEqual({ counts: { stratford: 1, brixton: 2 }, other: 1, total: 4 });
  });
});

describe("getRaceCounts", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("counts the race window and everything after it", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    const open = new Date("2026-10-10T12:00:00Z");
    const close = new Date("2026-10-10T12:45:00Z");
    // Fixture guests registered at 12:00, 12:30, 13:00 (one declined) on 10 October.
    const [during, after] = await getRaceCounts("evt-x", TAGS, open, close);
    expect(during).toEqual({ counts: { stratford: 0, brixton: 1 }, other: 0, total: 1 });
    expect(after).toEqual({ counts: { stratford: 0, brixton: 0 }, other: 1, total: 1 });
  });

  it("returns nulls without an API key", async () => {
    vi.stubEnv("LUMA_API_KEY", "");
    expect(await getRaceCounts("evt-x", TAGS, new Date(0), new Date(1))).toEqual([null, null]);
  });
});

describe("listEventGuests", () => {
  beforeEach(() => vi.stubEnv("LUMA_API_KEY", "k"));
  afterEach(() => vi.unstubAllEnvs());

  it("reads each guest as the import keeps them, from the fixture, afresh each time", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const page = await listEventGuests("evt-1", "approved");
    expect(fetchSpy.mock.calls[0][1]).toMatchObject({ cache: "no-store" });
    fetchSpy.mockRestore();
    expect(page.nextCursor).toBe("page-2");
    expect(page.entries[0]).toEqual({
      id: "gst-1-evt-1",
      userId: "usr-fixture-1",
      email: "Jane.Fixture@example.com",
      name: "Jane Fixture",
      approvalStatus: "approved",
      registeredAt: "2026-09-26T12:00:00.000Z",
      invitedAt: null,
      phone: "+447700900001",
      postcode: "M1 1AE",
      addressFirstLine: "1 Example Street",
      utmSource: "brixton",
    });
    // Nobody's phone, and an answer to another question.
    expect(page.entries[2]).toMatchObject({
      phone: null,
      postcode: null,
      addressFirstLine: null,
      utmSource: "brixton",
    });
    // The fixture's approved guests, the declined one left out.
    expect((await listEventGuests("evt-1", "approved", "page-2")).entries.map((g) => g.id)).toEqual(["gst-5-evt-1"]);
    expect((await listEventGuests("evt-1", "declined")).entries.map((g) => g.id)).toEqual(["gst-4-evt-1"]);
  });

  it("takes the older field names, a wrapped guest, an empty answer, and skips a guest with no ID, user or email", async () => {
    server.use(
      http.get(GUESTS, () =>
        HttpResponse.json({
          entries: [
            {
              api_id: "gst-a",
              guest: {
                api_id: "gst-a",
                user_api_id: "usr-a",
                email: "a@example.com",
                name: null,
                approval_status: "invited",
                invited_at: "2026-09-02T21:11:48.424Z",
                phone_number: "",
                utm_source: "",
                registration_answers: [
                  { answer: "no label" },
                  { label: "Postcode", answer: " " },
                  { label: "Your postcode", value: "SW1A 1AA" },
                  { label: "FIRST LINE OF YOUR ADDRESS (MPs' offices ask)", value: " 1 High Street " },
                  { label: "First line of your address, again", value: "2 Low Street" },
                ],
              },
            },
            {
              id: "gst-b",
              user_id: "usr-b",
              user_email: "b@example.com",
              registration_answers: [{ label: "Postcode", answer: 3 }],
            },
            { id: "gst-c", user_id: "usr-c" },
            { id: "gst-d", user_email: "d@example.com" },
            { user_id: "usr-e", user_email: "e@example.com" },
          ],
          has_more: false,
        }),
      ),
    );
    expect((await listEventGuests("evt-x", "approved")).entries).toEqual([
      {
        id: "gst-a",
        userId: "usr-a",
        email: "a@example.com",
        name: "",
        approvalStatus: "invited",
        registeredAt: null,
        invitedAt: "2026-09-02T21:11:48.424Z",
        phone: null,
        postcode: "SW1A 1AA",
        addressFirstLine: "1 High Street",
        utmSource: null,
      },
      {
        id: "gst-b",
        userId: "usr-b",
        email: "b@example.com",
        name: "",
        approvalStatus: "",
        registeredAt: null,
        invitedAt: null,
        phone: null,
        postcode: null,
        addressFirstLine: null,
        utmSource: null,
      },
    ]);
  });

  it("finds the postal code question by the organisation's country's word for it, and keeps the code as the country does", async () => {
    const answering = (label: string, answer: string) =>
      server.use(
        http.get(GUESTS, () =>
          HttpResponse.json({
            entries: [
              { id: "gst-a", user_id: "usr-a", user_email: "a@example.com", registration_answers: [{ label, answer }] },
            ],
            has_more: false,
          }),
        ),
      );
    const postcode = async () => (await listEventGuests("evt-x", "approved")).entries[0].postcode;
    answering("What's your ZIP code?", "94103-1234");
    expect(await inOrganisation(ALLIANCE_ORGANISATION, postcode)).toBe("94103");
    expect(await postcode()).toBeNull();
    answering("Your postcode", " sw1a 1aa ");
    expect(await postcode()).toBe("SW1A 1AA");
    expect(await inOrganisation(ALLIANCE_ORGANISATION, postcode)).toBeNull();
    // An answer that can't be one of the country's codes isn't kept.
    answering("Your postcode", "London");
    expect(await postcode()).toBeNull();
  });
});

describe("getEventGuest", () => {
  const GUEST = "https://public-api.luma.com/v1/events/guests/get";
  beforeEach(() => vi.stubEnv("LUMA_API_KEY", "k"));
  afterEach(() => vi.unstubAllEnvs());

  it("reads one guest by their ID as a page of one, with Luma's requests left", async () => {
    let asked: URLSearchParams | undefined;
    server.use(
      http.get(GUEST, ({ request }) => {
        asked = new URL(request.url).searchParams;
        return HttpResponse.json(
          { id: "gst-1", user_id: "usr-1", user_email: "a@example.com", approval_status: "declined" },
          { headers: { "x-ratelimit-remaining": "120" } },
        );
      }),
    );
    expect(await getEventGuest("evt-1", "gst-1")).toEqual({
      entries: [expect.objectContaining({ id: "gst-1", approvalStatus: "declined", registeredAt: null })],
      remaining: 120,
    });
    expect(asked && Object.fromEntries(asked)).toEqual({ event_id: "evt-1", id: "gst-1" });
  });

  it("gives a page of none for a guest Luma doesn't have, with Luma's requests left, and throws on any other failure", async () => {
    server.use(
      http.get(GUEST, () =>
        HttpResponse.json(
          { message: "Not found", code: null },
          { status: 404, headers: { "x-ratelimit-remaining": "48" } },
        ),
      ),
    );
    expect(await getEventGuest("evt-1", "gst-gone")).toEqual({ entries: [], remaining: 48 });
    server.use(http.get(GUEST, () => new HttpResponse(null, { status: 500 })));
    await expect(getEventGuest("evt-1", "gst-1")).rejects.toMatchObject({ kind: "server-error", status: 500 });
  });
});

describe("questionKept", () => {
  it("keeps a postcode and an address's first line by the question's label, in any case, and no other answer", () => {
    expect(questionKept("Postcode (so we know who your MP is)", "GB")).toBe("postcode");
    expect(questionKept("what's your POSTCODE?", "GB")).toBe("postcode");
    expect(questionKept("First line of your address (MP offices need it)", "GB")).toBe("addressFirstLine");
    expect(questionKept("FIRST LINE OF YOUR ADDRESS", "GB")).toBe("addressFirstLine");
    // Worded another way, it isn't known for an address.
    expect(questionKept("Address line 1", "GB")).toBeNull();
    expect(questionKept("Discord handle", "GB")).toBeNull();
    expect(questionKept("", "GB")).toBeNull();
  });

  it("knows the postal code question by the country's words for it", () => {
    expect(questionKept("What's your ZIP code?", "US")).toBe("postcode");
    expect(questionKept("Zipcode", "US")).toBe("postcode");
    expect(questionKept("Postal code", "US")).toBe("postcode");
    expect(questionKept("Postcode", "US")).toBeNull();
    expect(questionKept("ZIP code", "GB")).toBeNull();
  });
});

describe("addLumaGuest", () => {
  const ADD = "https://public-api.luma.com/v1/events/guests/add";
  const guest = (email: string) => ({ name: "Testy McTestface", email });
  /** What adding a guest came to, and the errors' words of the problems it reported. */
  const addingReports = (who: { name: string; email: string }, timeoutMs?: number) =>
    inRun(async (run) => ({
      result: await addLumaGuest("evt-test", who, timeoutMs),
      said: run.problems.map((problem) => problem.said),
    }));

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sends the event and the guest with the key, and reports them added", async () => {
    vi.stubEnv("LUMA_API_KEY", " key ");
    let sent: { key: string | null; body: unknown } | undefined;
    server.use(
      http.post(ADD, async ({ request }) => {
        sent = { key: request.headers.get("x-luma-api-key"), body: await request.json() };
        return HttpResponse.json({ skipped: [] });
      }),
    );
    expect(await addLumaGuest("evt-test", guest("testy@example.org"))).toEqual({ status: "added" });
    expect(sent).toEqual({
      key: "key",
      body: { event_id: "evt-test", guests: [{ email: "testy@example.org", name: "Testy McTestface" }] },
    });
  });

  it("sends a guest with no name by their email alone", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    let sent: unknown;
    server.use(
      http.post(ADD, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ skipped: [] });
      }),
    );
    await addLumaGuest("evt-test", { ...guest("testy@example.org"), name: "" });
    expect(sent).toEqual({ event_id: "evt-test", guests: [{ email: "testy@example.org" }] });
  });

  it("reports a guest Luma skipped, whatever the case of their email", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    expect(await addLumaGuest("evt-test", guest("luma-skips@example.org"))).toEqual({ status: "skipped" });
    server.use(http.post(ADD, () => HttpResponse.json({ skipped: [{ email: "TESTY@example.org" }, {}] })));
    expect(await addLumaGuest("evt-test", guest("testy@example.org"))).toEqual({ status: "skipped" });
  });

  it("counts a guest added when Luma lists no one skipped", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    server.use(http.post(ADD, () => HttpResponse.json({})));
    expect(await addLumaGuest("evt-test", guest("testy@example.org"))).toEqual({ status: "added" });
  });

  it("says the key isn't set, without calling Luma", async () => {
    vi.stubEnv("LUMA_API_KEY", " ");
    let called = false;
    server.use(
      http.post(ADD, () => {
        called = true;
        return HttpResponse.json({ skipped: [] });
      }),
    );
    expect(await addLumaGuest("evt-test", guest("testy@example.org"))).toEqual({ status: "not-configured" });
    expect(called).toBe(false);
  });

  it("fails, reporting Luma's status and what it said", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    expect(await addingReports(guest("luma-fails@example.org"))).toEqual({
      result: { status: "failed" },
      said: ["Luma answered 500: Fixture failure"],
    });
    server.use(http.post(ADD, () => new HttpResponse(null, { status: 401 })));
    expect(await addingReports(guest("testy@example.org"))).toEqual({
      result: { status: "failed" },
      said: ["Luma answered 401"],
    });
  });

  it("fails when the request does", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    server.use(http.post(ADD, () => HttpResponse.error()));
    expect(await addingReports(guest("testy@example.org"))).toEqual({
      result: { status: "failed" },
      said: [expect.stringContaining("Luma couldn't be reached (fetch failed)") as string],
    });
  });

  it("sends answers to the questions the event asks for a postcode and an address's first line, and to no other", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    let sent: unknown;
    server.use(
      http.get(EVENT, () =>
        HttpResponse.json({
          registration_questions: [
            { id: "q-postcode", label: "Your Postcode" },
            { id: "q-address", label: "First line of your address" },
            { id: "q-why", label: "Why are you coming?" },
            { id: 7, label: "postcode, with no ID Luma would take" },
          ],
        }),
      ),
      http.post(ADD, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ skipped: [] });
      }),
    );
    const jane = { ...guest("jane.smith@example.com"), postcode: " sw1a 1aa ", addressFirstLine: "1 Test Street" };
    expect(await addLumaGuest("evt-test", jane)).toEqual({ status: "added" });
    expect(sent).toEqual({
      event_id: "evt-test",
      guests: [
        {
          email: "jane.smith@example.com",
          name: "Testy McTestface",
          registration_answers: [
            { question_id: "q-postcode", value: "sw1a 1aa" },
            { question_id: "q-address", value: "1 Test Street" },
          ],
        },
      ],
    });
    // A blank or missing answer is no answer.
    await addLumaGuest("evt-test", { ...guest("jane.smith@example.com"), postcode: " " });
    expect(sent).toEqual({
      event_id: "evt-test",
      guests: [{ email: "jane.smith@example.com", name: "Testy McTestface" }],
    });
  });

  it("answers the organisation's country's postal code question", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    let sent: unknown;
    server.use(
      http.get(EVENT, () => HttpResponse.json({ registration_questions: [{ id: "q-zip", label: "ZIP code" }] })),
      http.post(ADD, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ skipped: [] });
      }),
    );
    const jane = { ...guest("jane.smith@example.com"), postcode: "94103" };
    await inOrganisation(ALLIANCE_ORGANISATION, () => addLumaGuest("evt-test", jane));
    expect(sent).toMatchObject({ guests: [{ registration_answers: [{ question_id: "q-zip", value: "94103" }] }] });
  });

  it("adds them as waiting for approval to an event that needs it", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    let sent: unknown;
    server.use(
      http.get(EVENT, () => HttpResponse.json({ require_approval: true, registration_questions: null })),
      http.post(ADD, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ skipped: [] });
      }),
    );
    expect(await addLumaGuest("evt-test", guest("testy@example.org"))).toEqual({ status: "added" });
    expect(sent).toMatchObject({ approval_status: "pending_approval" });
  });

  it("adds them as going when Luma says nothing of the event", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    let sent: unknown;
    server.use(
      http.get(EVENT, () => HttpResponse.json(null)),
      http.post(ADD, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ skipped: [] });
      }),
    );
    expect(await addLumaGuest("evt-test", guest("testy@example.org"))).toEqual({ status: "added" });
    expect(sent).toEqual({ event_id: "evt-test", guests: [{ email: "testy@example.org", name: "Testy McTestface" }] });
  });

  it("fails without adding them when Luma won't say what the event needs", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    let added = false;
    server.use(
      http.get(EVENT, () => new HttpResponse("Event not found", { status: 404 })),
      http.post(ADD, () => {
        added = true;
        return HttpResponse.json({ skipped: [] });
      }),
    );
    expect(await addingReports(guest("testy@example.org"))).toEqual({
      result: { status: "failed" },
      said: ["Luma answered 404: Event not found"],
    });
    expect(added).toBe(false);
  });

  // Luma blocks the key for a minute once it's over its limit, and its Retry-After counts down to the block's end.
  it("tries again when Luma is over its limit and the wait it asks ends in time", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    let gets = 0;
    let posts = 0;
    const overLimit = () => new HttpResponse("rate limit", { status: 429, headers: { "retry-after": "0" } });
    server.use(
      http.get(EVENT, () => (++gets === 1 ? overLimit() : HttpResponse.json({}))),
      http.post(ADD, () => (++posts < 3 ? overLimit() : HttpResponse.json({ skipped: [] }))),
    );
    expect(await addLumaGuest("evt-test", guest("testy@example.org"))).toEqual({ status: "added" });
    expect([gets, posts]).toEqual([2, 3]);
  });

  it("gives up when Luma is over its limit a few times running, or asks a wait past the time allowed", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    let posts = 0;
    server.use(
      http.post(ADD, () => {
        posts++;
        return new HttpResponse("rate limit", { status: 429, headers: { "retry-after": "0" } });
      }),
    );
    expect((await addingReports(guest("testy@example.org"))).result).toEqual({ status: "failed" });
    // Once, and again after each of the binding's waits.
    expect(posts).toBe(WAITS.length + 1);

    posts = 0;
    server.use(
      http.post(ADD, () => {
        posts++;
        return new HttpResponse("rate limit", { status: 429, headers: { "retry-after": "60" } });
      }),
    );
    expect(await addingReports(guest("testy@example.org"))).toEqual({
      result: { status: "failed" },
      said: ["Luma's rate limit reached: retry after 60s"],
    });
    expect(posts).toBe(1);

    // A refusal with no wait given isn't tried again.
    posts = 0;
    server.use(
      http.post(ADD, () => {
        posts++;
        return new HttpResponse("rate limit", { status: 429 });
      }),
    );
    expect((await addingReports(guest("testy@example.org"))).result).toEqual({ status: "failed" });
    expect(posts).toBe(1);
  });

  it("gives up on a Luma that doesn't answer in time", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    server.use(http.post(ADD, () => new Promise<Response>(() => {})));
    expect(await addingReports(guest("testy@example.org"), 20)).toEqual({
      result: { status: "failed" },
      said: [expect.stringContaining("Luma didn't answer in time") as string],
    });
  });
});

describe("getEventGuestCount", () => {
  afterEach(() => vi.unstubAllEnvs());

  /** How many are going, and the codes of the problems it reported. */
  const counted = () =>
    inRun(async (run) => ({
      count: await getEventGuestCount("evt-x"),
      reported: run.problems.map((problem) => problem.code),
    }));

  it("counts the guests Luma has approved, asking for the event with the key", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    const requests: Request[] = [];
    server.use(
      http.get(EVENT, ({ request }) => {
        requests.push(request);
        return HttpResponse.json({
          guest_counts: { approved: { guests: 42, tickets: 45 }, pending_approval: { guests: 3, tickets: 3 } },
        });
      }),
    );
    expect(await getEventGuestCount("evt-x")).toBe(42);
    expect(new URL(requests[0].url).searchParams.get("event_id")).toBe("evt-x");
    expect(requests[0].headers.get("x-luma-api-key")).toBe("k");
  });

  it("reads the shared fixture by default", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    expect(await getEventGuestCount("evt-x")).toBe(1234);
  });

  it("returns null without an API key, without calling Luma", async () => {
    vi.stubEnv("LUMA_API_KEY", "");
    let called = false;
    server.use(
      http.get(EVENT, () => {
        called = true;
        return HttpResponse.json({});
      }),
    );
    expect(await counted()).toEqual({ count: null, reported: [lumaProblems.lumaGuestsDown().code] });
    expect(called).toBe(false);
  });

  it("returns null when Luma errs, refuses the key or the request throws, and reports each", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    const failed = { count: null, reported: [lumaProblems.lumaGuestsDown().code] };
    server.use(http.get(EVENT, () => new HttpResponse(null, { status: 404 })));
    expect(await counted()).toEqual(failed);
    server.use(http.get(EVENT, () => new HttpResponse(null, { status: 401 })));
    expect(await counted()).toEqual(failed);
    server.use(http.get(EVENT, () => HttpResponse.error()));
    expect(await counted()).toEqual(failed);
  });

  // Luma gives the counts only for an event our calendar manages.
  it("returns null when Luma gives no count", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    server.use(http.get(EVENT, () => HttpResponse.json({ access: "view" })));
    expect(await getEventGuestCount("evt-x")).toBeNull();
    server.use(http.get(EVENT, () => HttpResponse.json({ guest_counts: { approved: {} } })));
    expect(await getEventGuestCount("evt-x")).toBeNull();
    server.use(http.get(EVENT, () => HttpResponse.json({ guest_counts: {} })));
    expect(await getEventGuestCount("evt-x")).toBeNull();
  });
});

describe("addLumaGuests", () => {
  const ADD = "https://public-api.luma.com/v1/events/guests/add";
  const guests = (...emails: string[]) => emails.map((email) => ({ name: "Testy", email }));

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("says what became of each, whatever the case of their email", async () => {
    vi.stubEnv("LUMA_API_KEY", " key ");
    let sent: { key: string | null; body: unknown } | undefined;
    server.use(
      http.post(ADD, async ({ request }) => {
        sent = { key: request.headers.get("x-luma-api-key"), body: await request.json() };
        return HttpResponse.json({ skipped: [{ email: "SKIP@example.org" }, {}] });
      }),
    );
    const statuses = await addLumaGuests("evt-test", guests("Took@example.org", "skip@example.org"));
    expect([...statuses]).toEqual([
      ["took@example.org", "added"],
      ["skip@example.org", "skipped"],
    ]);
    expect(sent).toEqual({
      key: "key",
      body: {
        event_id: "evt-test",
        guests: [
          { email: "Took@example.org", name: "Testy" },
          { email: "skip@example.org", name: "Testy" },
        ],
      },
    });
  });

  it("counts everyone added when Luma lists no one skipped", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    server.use(http.post(ADD, () => HttpResponse.json({})));
    expect([...(await addLumaGuests("evt-test", guests("a@example.org")))]).toEqual([["a@example.org", "added"]]);
  });

  it("calls Luma a batch at a time, a failed batch failing only its own guests", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    const sizes: number[] = [];
    server.use(
      http.post(ADD, async ({ request }) => {
        const { guests: batch } = (await request.json()) as { guests: unknown[] };
        sizes.push(batch.length);
        return sizes.length === 1 ? new HttpResponse("refused", { status: 400 }) : HttpResponse.json({ skipped: [] });
      }),
    );
    const emails = Array.from({ length: 101 }, (_, i) => `g${i}@example.org`);
    const statuses = await addLumaGuests("evt-test", guests(...emails));
    expect(sizes).toEqual([100, 1]);
    expect(statuses.get("g0@example.org")).toBe("failed");
    expect(statuses.get("g100@example.org")).toBe("added");
  });

  it("says a call that doesn't arrive failed", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    let posts = 0;
    server.use(http.post(ADD, () => (posts++, HttpResponse.error())));
    const adding = addLumaGuests("evt-test", guests("a@example.org"));
    await vi.runAllTimersAsync();
    expect((await adding).get("a@example.org")).toBe("failed");
    // Asked again, as many times as there was time for.
    expect(posts).toBeGreaterThan(1);
    vi.useRealTimers();
  });

  it("says the key isn't set, without calling Luma", async () => {
    vi.stubEnv("LUMA_API_KEY", " ");
    expect((await addLumaGuests("evt-test", guests("a@example.org"))).get("a@example.org")).toBe("not-configured");
  });

  it("says each failed, and reports it, when the key can't be read", async () => {
    organisationKey.mockRejectedValueOnce(new Error("ORG_KEYS_KEY can't decrypt it"));
    expect(
      await inRun(async (run) => ({
        statuses: [...(await addLumaGuests("evt-test", guests("a@example.org", "b@example.org")))],
        reported: run.problems.map((problem) => problem.code),
      })),
    ).toEqual({
      statuses: [
        ["a@example.org", "failed"],
        ["b@example.org", "failed"],
      ],
      reported: [lumaProblems.lumaRefusedGuest().code],
    });
  });
});

describe("decideLumaGuest", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("sends Luma the decision on a guest's place, leaving Luma to email them", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    const sent: unknown[] = [];
    server.use(
      http.post("https://public-api.luma.com/v1/events/guests/update-status", async ({ request }) => {
        sent.push({ key: request.headers.get("x-luma-api-key"), body: await request.json() });
        return HttpResponse.json({});
      }),
    );
    await decideLumaGuest("evt-panel", "gst-jane", "approved");
    expect(sent).toEqual([{ key: "key", body: { event_id: "evt-panel", guest_id: "gst-jane", status: "approved" } }]);
  });

  it("throws when Luma refuses it", async () => {
    vi.stubEnv("LUMA_API_KEY", "key");
    server.use(
      http.post("https://public-api.luma.com/v1/events/guests/update-status", () =>
        HttpResponse.json({ message: "Guest not found" }, { status: 404 }),
      ),
    );
    await expect(decideLumaGuest("evt-panel", "gst-gone", "declined")).rejects.toMatchObject({ service: "luma" });
  });
});
