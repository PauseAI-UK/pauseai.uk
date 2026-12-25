import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { serverProblems } from "@/lib/server/copy";
import { query } from "@/lib/server/db.server";
import { addFormEntry } from "@/lib/supporters/form-entries.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { server } from "@/tests/fixtures/msw";
import { answerSignupForm, type SignupForm } from "./signup-form.server";

const ADD = "https://public-api.luma.com/v1/events/guests/add";

type Answer = { ok: true; said: string[] } | { ok: false; reason: string };

/** A form each person sends once, which signs them up for two events, past Turnstile, and keeps their entry with `keep`. */
function form(
  keep: SignupForm<{ name: string; email: string }, Answer>["keep"],
): SignupForm<{ name: string; email: string }, Answer> {
  return {
    form: "march-2027-04",
    called: "test",
    guard: { kind: "turnstile" },
    check: async (raw) =>
      typeof raw.email === "string"
        ? { ok: true, kept: { name: "Jane Smith", email: raw.email } }
        : { ok: false, answer: { ok: false, reason: "invalid" } },
    onceEach: {
      sentBefore: async ({ email }, db) =>
        (await query("SELECT 1 FROM form_entries WHERE email_lower = $1", [email], db)).length > 0,
      email: ({ email }) => email,
      answer: { ok: false, reason: "already" },
    },
    lumaEvents: () => ["evt-one", "evt-two"],
    guest: ({ name, email }) => ({ name, email }),
    lumaNotConfigured: serverProblems.lumaNotConfigured(),
    keep,
    ifNotKept: "error",
    bulkNotice: null,
    answer: async (_, luma) => ({ ok: true, said: luma.map(({ eventId, status }) => `${eventId} ${status}`) }),
  };
}

const keepEntry: Parameters<typeof form>[0] = (kept, luma, db) =>
  addFormEntry(
    "march-2027-04",
    { ...kept, phone: null, city: null, postcode: null, consent: false, utmSource: null },
    luma,
    db,
  );

beforeEach(() => {
  vi.stubEnv("LUMA_API_KEY", "key");
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describeWithDatabase("a public form that signs someone up for Luma events", () => {
  useTestDatabase();

  it("checks it, registers them for each event, keeps it, then answers with what Luma said", async () => {
    expect(await answerSignupForm(form(keepEntry), { email: "jane.smith@example.com", turnstileToken: "t" })).toEqual({
      ok: true,
      said: ["evt-one added", "evt-two added"],
    });
    expect(console.info).toHaveBeenCalledWith(
      expect.stringMatching(/^\[test\] Kept sign-up \d+: Luma added, added\.$/),
    );
    expect(await answerSignupForm(form(keepEntry), { turnstileToken: "t" })).toEqual({ ok: false, reason: "invalid" });
  });

  it("asks Luma nothing for someone who has sent it before, nor keeps them twice", async () => {
    const asked: unknown[] = [];
    server.use(
      http.post(ADD, async ({ request }) => {
        asked.push(await request.json());
        return HttpResponse.json({ skipped: [] });
      }),
    );
    const jane = { email: "jane.smith@example.com", turnstileToken: "t" };
    await answerSignupForm(form(keepEntry), jane);
    expect(await answerSignupForm(form(keepEntry), jane)).toEqual({ ok: false, reason: "already" });
    expect(asked).toHaveLength(2);
    // Two sent at the same moment: one is kept, and the other told it's been sent.
    const both = await Promise.all([
      answerSignupForm(form(keepEntry), { ...jane, email: "sam@example.com" }),
      answerSignupForm(form(keepEntry), { ...jane, email: "sam@example.com" }),
    ]);
    expect(both).toContainEqual({ ok: false, reason: "already" });
    expect(await query("SELECT 1 FROM form_entries WHERE email_lower = 'sam@example.com'")).toHaveLength(1);
  });

  it("throws, for the error page, when a form that says so can't keep it", async () => {
    const down = form(() => Promise.reject(new Error("The database is down")));
    await expect(answerSignupForm(down, { email: "jane.smith@example.com", turnstileToken: "t" })).rejects.toThrow(
      "The database is down",
    );
  });
});
