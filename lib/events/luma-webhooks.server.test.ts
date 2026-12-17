import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { query } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { LUMA_WEBHOOK_SECRET, lumaPersonWebhook, lumaSignature } from "@/tests/luma-webhooks";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { type LumaWebhook, lumaWebhookHandlers, signedByLuma } from "./luma-webhooks.server";

// PauseAI UK's webhook secret is the environment's; Safe AI Alliance US's, pasted into its Keys page, another.
const ALLIANCE_SECRET = "alliance-webhook-secret";
vi.mock("@/lib/server/organisation-keys.server", async (importOriginal) => {
  const keys = await importOriginal<typeof import("@/lib/server/organisation-keys.server")>();
  const { currentOrganisation } = await import("@/lib/server/organisation.server");
  const { config } = await import("@/lib/server/config.server");
  return {
    ...keys,
    organisationKey: async () =>
      (await currentOrganisation()).environmentKeys ? config.lumaWebhookSecret : ALLIANCE_SECRET,
  };
});

const NOW = new Date("2026-10-21T12:00:00Z");
const BODY = '{"type":"calendar.person.unsubscribed"}';

beforeEach(() => {
  vi.stubEnv("LUMA_WEBHOOK_SECRET", LUMA_WEBHOOK_SECRET);
  vi.stubEnv("FIXTURE_NOW", NOW.toISOString());
});
afterEach(() => vi.unstubAllEnvs());

const request = (signature: string | null) =>
  new Request("https://pauseai.uk/api/luma/webhook", {
    method: "POST",
    headers: signature === null ? {} : { "webhook-signature": signature },
    body: BODY,
  });

describe("signedByLuma", () => {
  /** Who signed the request with `signature`, and when, if anyone did. */
  const signer = (signature: string | null) => signedByLuma(request(signature), BODY);

  it("accepts a signature over the timestamp and the body, and says whose secret signed it, and when", async () => {
    expect(await signer(lumaSignature(BODY, NOW))).toEqual({ organisation: PAUSEAI_UK_ORGANISATION, at: NOW });
    expect(await signer(lumaSignature(BODY, NOW, ALLIANCE_SECRET))).toEqual({
      organisation: ALLIANCE_ORGANISATION,
      at: NOW,
    });
    // Up to five minutes old, or ahead, for a clock that differs from Luma's.
    const old = new Date(NOW.getTime() - 5 * 60 * 1000);
    expect((await signer(lumaSignature(BODY, old)))?.at).toEqual(old);
    const ahead = new Date(NOW.getTime() + 5 * 60 * 1000);
    expect((await signer(lumaSignature(BODY, ahead)))?.at).toEqual(ahead);
  });

  it("refuses a missing or malformed signature, another secret's, another body's, or a stale one", async () => {
    expect(await signer(null)).toBeUndefined();
    expect(await signer("v1=abc")).toBeUndefined();
    expect(await signer("t=soon,v1=abc")).toBeUndefined();
    expect(await signer(`t=${NOW.getTime() / 1000}`)).toBeUndefined();
    expect(await signer(lumaSignature(BODY, NOW, "other"))).toBeUndefined();
    expect(await signedByLuma(request(lumaSignature("{}", NOW)), BODY)).toBeUndefined();
    const signed = lumaSignature(BODY, NOW);
    expect(await signer(signed.replace(/v1=.*/, "v1=0"))).toBeUndefined();
    const stale = new Date(NOW.getTime() - 5 * 60 * 1000 - 1000);
    expect(await signer(lumaSignature(BODY, stale))).toBeUndefined();
  });

  it("takes no secret where an organisation has none", async () => {
    vi.stubEnv("LUMA_WEBHOOK_SECRET", "");
    expect(await signer(lumaSignature(BODY, NOW))).toBeUndefined();
  });
});

describeWithDatabase("lumaWebhookHandlers", () => {
  useTestDatabase();
  /** What the handler for the webhook's type records of it, delivered as `id`, signed at `at`. */
  const recordLumaWebhook = (payload: LumaWebhook, id: string, at: Date) =>
    lumaWebhookHandlers[payload.type as keyof typeof lumaWebhookHandlers](payload, { id, by: { at } });
  const optOuts = () =>
    query<{ address: string; source_ref: string; unsubscribed_at: Date; resubscribed_at: Date | null }>(
      "SELECT address, source_ref, unsubscribed_at, resubscribed_at FROM opt_outs ORDER BY id",
    );

  it("records an unsubscribe as an opt-out from the calendar, once per webhook", async () => {
    const payload = lumaPersonWebhook("calendar.person.unsubscribed", "Jane@example.com");
    expect(await recordLumaWebhook(payload, "msg_1", NOW)).toBe(true);
    expect(await recordLumaWebhook(payload, "msg_1", NOW)).toBe(false);
    expect(await optOuts()).toEqual([
      { address: "jane@example.com", source_ref: "msg_1", unsubscribed_at: NOW, resubscribed_at: null },
    ]);
  });

  it("closes the opt-out when the address subscribes again, and does nothing for one that isn't opted out", async () => {
    const subscribed = lumaPersonWebhook("calendar.person.subscribed", "jane@example.com");
    expect(await recordLumaWebhook(subscribed, "msg_1", NOW)).toBe(false);
    await recordLumaWebhook(lumaPersonWebhook("calendar.person.unsubscribed", "jane@example.com"), "msg_2", NOW);
    const later = new Date("2026-10-22T12:00:00Z");
    expect(await recordLumaWebhook(subscribed, "msg_3", later)).toBe(true);
    expect((await optOuts())[0].resubscribed_at).toEqual(later);
  });

  it("reads the address from the user when the person has none, and records nothing of one with no address", async () => {
    const payload = lumaPersonWebhook("calendar.person.unsubscribed", "jane@example.com");
    delete (payload.data as { email?: string }).email;
    expect(await recordLumaWebhook(payload, "msg_1", NOW)).toBe(true);
    expect(await recordLumaWebhook({ type: "calendar.person.unsubscribed", data: {} }, "msg_2", NOW)).toBe(false);
    expect(await recordLumaWebhook({ type: "calendar.person.subscribed" }, "msg_3", NOW)).toBe(false);
    expect(await optOuts()).toHaveLength(1);
  });
});
