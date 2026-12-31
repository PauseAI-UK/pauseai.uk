import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { inOrganisation } from "@/lib/server/organisation.server";
import { afterEach, expect, it, onTestFinished, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { addFollower, copyEvents } from "@/tests/broadcast-fixtures";
import { sql } from "@/tests/build";
import { addRow, connectTestGmail, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { query } from "@/lib/server/db.server";
import { GMAIL_DAILY_LIMIT } from "@/lib/email/gmail-accounts.server";
import { PROVIDER_NAMES } from "@/lib/providers";
import type { DidNotGo } from "@/lib/letters/channels.server";
import { createBroadcastDraft } from "./new-draft.server";
import {
  byProvider,
  COPY_PROVIDERS,
  NUMBER_KEPT_MS,
  channelSends,
  providerSends,
  textBackend,
  textSenderNumber,
  whatsAppKeys,
  forgetNumbers,
  sendWhatsAppTemplate,
  textsBy,
} from "./providers.server";

// Each test sets Meta's answers its own way, so none sees our number as another's Meta said it.
afterEach(() => {
  vi.unstubAllEnvs();
  forgetNumbers();
});

/** WhatsApp's keys set, as on the live site. */
function keysSet() {
  vi.stubEnv("WHATSAPP_TOKEN", "token");
  vi.stubEnv("WHATSAPP_ACCOUNT_ID", "fixture-account");
}

it("sends no text where WhatsApp's keys aren't set, as on a deploy preview", async () => {
  vi.stubEnv("DATA_FIXTURES", "");
  vi.stubEnv("WHATSAPP_TOKEN", "");
  vi.stubEnv("WHATSAPP_ACCOUNT_ID", "fixture-account");
  expect(await whatsAppKeys()).toBeUndefined();
  expect(await providerSends("whatsapp")).toBe(false);
  expect(await COPY_PROVIDERS.whatsapp.ready("")).toBe(false);
  expect(await textBackend()).toBeUndefined();
  expect(await textSenderNumber()).toBeNull();
});

it("uses the fake's keys in a fixture build where none are set, as the dev server", async () => {
  vi.stubEnv("DATA_FIXTURES", "1");
  vi.stubEnv("WHATSAPP_TOKEN", "");
  vi.stubEnv("WHATSAPP_ACCOUNT_ID", "");
  expect(await whatsAppKeys()).toEqual({ token: "fixture", accountId: "fixture-account" });
  expect(await providerSends("whatsapp")).toBe(true);
});

it("has no WhatsApp keys at an organisation that doesn't read its keys from the environment", async () => {
  keysSet();
  const atAlliance = <T>(work: () => Promise<T>) => inOrganisation(ALLIANCE_ORGANISATION, work);
  expect(await atAlliance(() => whatsAppKeys())).toBeUndefined();
  expect(await atAlliance(() => channelSends("text"))).toBe(false);
  expect(await atAlliance(() => channelSends("email"))).toBe(true);
});

it("sends texts by WhatsApp from our number there, where its keys are set", async () => {
  keysSet();
  expect(await providerSends("whatsapp")).toBe(true);
  expect(await textBackend()).toEqual({
    keys: { token: "token", accountId: "fixture-account" },
    number: { id: "fixture-phone", number: "+447700900000", dailyLimit: 250 },
  });
  expect(await textSenderNumber()).toBe("+447700900000");
});

it("sends no text, reporting it, while WhatsApp doesn't answer", async () => {
  keysSet();
  vi.spyOn(console, "error").mockImplementation(() => {});
  server.use(
    http.get(/graph\.facebook\.com/, () => HttpResponse.json({ error: { message: "Down" } }, { status: 500 })),
  );
  expect(await textBackend()).toBeUndefined();
  expect(console.error).toHaveBeenCalled();
});

it("asks Meta for our number once in a while, those asking at once sharing the question, and again once it fails", async () => {
  keysSet();
  vi.spyOn(console, "error").mockImplementation(() => {});
  let asked = 0;
  let down = false;
  server.use(
    http.get(/graph\.facebook\.com\/.*phone_numbers/, () => {
      asked++;
      return down
        ? HttpResponse.json({ error: { message: "Down" } }, { status: 500 })
        : HttpResponse.json({ data: [{ id: "fixture-phone", display_phone_number: "+44 7700 900000" }] });
    }),
  );
  vi.useFakeTimers({ toFake: ["Date"] });
  onTestFinished(() => void vi.useRealTimers());
  // Asked by the page's parts at once: one question.
  await Promise.all([textSenderNumber(), textSenderNumber(), textBackend()]);
  expect(asked).toBe(1);
  // Kept a while: no question.
  vi.advanceTimersByTime(NUMBER_KEPT_MS - 1);
  expect(await textSenderNumber()).toBe("+447700900000");
  expect(asked).toBe(1);
  // Then asked again, and Meta fails each time the binding asks, here at once: none kept, so the next asks once more.
  vi.advanceTimersByTime(1);
  down = true;
  expect(await textSenderNumber()).toBeNull();
  down = false;
  expect(await textSenderNumber()).toBe("+447700900000");
  expect(asked).toBe(5);
});

it("sends an email by Postmark or Gmail anywhere", async () => {
  expect(await providerSends("postmark")).toBe(true);
  expect(await providerSends("gmail")).toBe(true);
});

it("hands each provider to what's done on its channel", () => {
  const each = { email: () => "email", text: () => "text" };
  expect(PROVIDER_NAMES.map((provider) => byProvider(provider, each))).toEqual(["email", "email", "text"]);
});

it("lifts a block only at Postmark, which keeps its own list", () => {
  expect(COPY_PROVIDERS.postmark.unsuppress).toBeTypeOf("function");
  expect(COPY_PROVIDERS.gmail.unsuppress).toBeNull();
  expect(COPY_PROVIDERS.whatsapp.unsuppress).toBeNull();
});

it("says a text can't go for now, asking nothing of WhatsApp, while it hasn't said our number", async () => {
  vi.stubEnv("DATA_FIXTURES", "");
  vi.stubEnv("WHATSAPP_TOKEN", "");
  expect(await sendWhatsAppTemplate("+447700900123", { name: "march_day_1", params: [] }, "broadcast", 1)).toEqual({
    sent: false,
    why: "later",
    fixNeeded: false,
    detail: "WhatsApp didn't answer",
  });
  // Nor words of our own, or an emoji.
  const whatsapp = textsBy("whatsapp");
  expect(await whatsapp.sendWords("+447700900123", "Hello", "broadcast-answer", null)).toBeUndefined();
  expect(await whatsapp.react!("+447700900123", "wamid.theirs", "👍", null)).toBeUndefined();
});

describeWithDatabase("what each provider can send", () => {
  useTestDatabase();

  it("sends by Postmark with no limit of ours, at its own pace", async () => {
    const postmark = COPY_PROVIDERS.postmark;
    expect([await postmark.ready("hello@pauseai.uk"), await postmark.dailyLimit()]).toEqual([true, null]);
    expect(await postmark.remainingToday("hello@pauseai.uk")).toBeNull();
    expect(postmark.gapMs).toBeGreaterThan(0);
  });

  it("sends by a Gmail only while it's connected, up to its daily limit", async () => {
    const gmail = COPY_PROVIDERS.gmail;
    expect(await gmail.ready("hello@pauseai.uk")).toBe(false);
    await connectTestGmail("hello@pauseai.uk");
    expect(await gmail.ready("hello@pauseai.uk")).toBe(true);
    expect([await gmail.dailyLimit(), await gmail.remainingToday("hello@pauseai.uk")]).toEqual([
      GMAIL_DAILY_LIMIT,
      GMAIL_DAILY_LIMIT,
    ]);
  });

  it("texts as many people a day as our number's limit allows, counting those texted in the last day", async () => {
    keysSet();
    const whatsapp = COPY_PROVIDERS.whatsapp;
    expect([await whatsapp.ready(""), await whatsapp.dailyLimit()]).toEqual([true, 250]);
    const supporter = await addFollower("usr-1", "jane@example.com", "Jane", { phone: "+447700900001" });
    const text = (await createBroadcastDraft("jo@pauseai.uk", { contact: "text:events:yes" }))!;
    await addRow("broadcast_messages", {
      mailing_id: text,
      supporter_id: supporter,
      address: "+447700900001",
      sent_at: sql("now() - interval '1 hour'"),
    });
    expect(await whatsapp.remainingToday("")).toBe(249);
    // Where WhatsApp doesn't send, no limit is known: it can send none anyway (ready).
    vi.stubEnv("DATA_FIXTURES", "");
    vi.stubEnv("WHATSAPP_TOKEN", "");
    expect([await whatsapp.dailyLimit(), await whatsapp.remainingToday("")]).toEqual([null, null]);
  });
});

describeWithDatabase("a refusal of a copy", () => {
  useTestDatabase();

  /** A copy of a text to Jane's number, taken to go; its ID. */
  async function copy(): Promise<number> {
    keysSet();
    const jane = await addFollower("usr-jane", "jane@example.com", "Jane Smith", { phone: "+447700900123" });
    const text = (await createBroadcastDraft("jo@pauseai.uk", { contact: "text:events:yes" }))!;
    const { id } = await addRow("broadcast_messages", {
      mailing_id: text,
      supporter_id: jane,
      address: "+447700900123",
      status: "sending",
      sending_since: sql("now()"),
    });
    return id;
  }

  /**
   * What became of a copy refused so, while its broadcast is sending or not,
   * with what WhatsApp said of it, where a report says.
   */
  async function refused(unsent: DidNotGo, sending = true, said: Record<string, unknown> | null = null) {
    const id = await copy();
    const at = new Date("2026-11-02T10:00:00Z");
    await COPY_PROVIDERS.whatsapp.applyRefusal(
      { id, address: "+447700900123", sending, at, ref: "wamid.1", said },
      unsent,
    );
    const [row] = await query<{ status: string; skip: string | null; held: boolean }>(
      "SELECT status, skip_reason AS skip, not_before IS NOT NULL AS held FROM broadcast_messages WHERE id = $1",
      [id],
    );
    const events = await copyEvents(id);
    // Each when its provider said it.
    expect(events.map((event) => event.at)).toEqual(events.map(() => at));
    return { ...row, events: events.map((event) => [event.kind, event.details]) };
  }

  it("skips one blocked, not on WhatsApp, or stopped, keeping why", async () => {
    expect(await refused({ why: "blocked" })).toEqual({ status: "skipped", skip: "blocked", held: false, events: [] });
    expect(await refused({ why: "unreachable" })).toMatchObject({
      status: "skipped",
      skip: "unreachable",
      events: [],
    });
    // What WhatsApp said, where it says, is in its history.
    const undeliverable = { code: 131026, title: "Message undeliverable" };
    expect(await refused({ why: "unreachable" }, true, undeliverable)).toMatchObject({
      status: "skipped",
      events: [["failed", undeliverable]],
    });
    expect(await query("SELECT count(*)::int AS n FROM unreachable_numbers")).toEqual([{ n: 1 }]);
    expect(await refused({ why: "stopped" })).toMatchObject({ status: "skipped", skip: "unsubscribed" });
    expect(await query("SELECT source_ref AS ref FROM opt_outs WHERE address = '+447700900123'")).toEqual([
      { ref: "refused wamid.1 all" },
    ]);
  });

  it("skips an email refused as stopped, keeping no stop of texts", async () => {
    const id = await copy();
    await COPY_PROVIDERS.postmark.applyRefusal(
      { id, address: "+447700900123", sending: true, at: new Date(), ref: "pm-1", said: null },
      { why: "stopped" },
    );
    expect(await query("SELECT skip_reason AS skip FROM broadcast_messages WHERE id = $1", [id])).toEqual([
      { skip: "unsubscribed" },
    ]);
    expect(await query("SELECT count(*)::int AS n FROM opt_outs WHERE address = '+447700900123'")).toEqual([{ n: 0 }]);
  });

  it("holds one a day while its broadcast is sending, and fails it once it isn't", async () => {
    expect(await refused({ why: "held" })).toEqual({ status: "scheduled", skip: null, held: true, events: [] });
    expect(await refused({ why: "held" }, false)).toEqual({
      status: "failed",
      skip: null,
      held: false,
      events: [["failed", {}]],
    });
  });

  it("fails one refused, or reported as unable to go after it was taken, with what the provider said", async () => {
    expect((await refused({ why: "refused", detail: "No" })).events).toEqual([["failed", { reason: "No" }]]);
    const said = { code: 130429, title: null };
    expect((await refused({ why: "later", fixNeeded: false, detail: "" }, true, said)).events).toEqual([
      ["failed", said],
    ]);
    expect((await refused({ why: "held" }, false, said)).events).toEqual([["failed", said]]);
  });
});
