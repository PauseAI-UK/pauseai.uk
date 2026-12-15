import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { query } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase, withDatabaseDown } from "@/tests/database";
import { LUMA_WEBHOOK_SECRET, lumaPersonWebhook, lumaWebhookHeaders } from "@/tests/luma-webhooks";
import { POST } from "./route";
import { eventProblems } from "@/lib/events/sent-copy";

const NOW = new Date("2026-10-21T12:00:00Z");

beforeEach(() => {
  vi.stubEnv("LUMA_WEBHOOK_SECRET", LUMA_WEBHOOK_SECRET);
  vi.stubEnv("FIXTURE_NOW", NOW.toISOString());
});
afterEach(() => vi.unstubAllEnvs());

/** A webhook as Luma posts it: signed over the body at `at`, with its ID. */
function post(payload: unknown, headers: Partial<Record<string, string | null>> = {}) {
  const body = typeof payload === "string" ? payload : JSON.stringify(payload);
  const all: Record<string, string> = { ...lumaWebhookHeaders(body, NOW) };
  for (const [name, value] of Object.entries(headers)) {
    if (value === null) delete all[name];
    else all[name] = value!;
  }
  return POST(new Request("https://pauseai.uk/api/luma/webhook", { method: "POST", headers: all, body }));
}

describeWithDatabase("POST /api/luma/webhook", () => {
  useTestDatabase();

  it("records an unsubscribe, and the address subscribing again, saying so in the log", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const res = await post(lumaPersonWebhook("calendar.person.unsubscribed", "jane@example.com"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ recorded: true });
    expect(console.info).toHaveBeenLastCalledWith(
      'Luma webhook msg_1, calendar.person.unsubscribed: {"recorded":true}',
    );
    expect(await query("SELECT address, resubscribed_at FROM opt_outs")).toEqual([
      { address: "jane@example.com", resubscribed_at: null },
    ]);
    // Luma sends a webhook again unless it's answered 2xx; the same one changes nothing.
    expect(await (await post(lumaPersonWebhook("calendar.person.unsubscribed", "jane@example.com"))).json()).toEqual({
      recorded: false,
    });
    expect(console.info).toHaveBeenLastCalledWith(
      'Luma webhook msg_1, calendar.person.unsubscribed: {"recorded":false}',
    );
    const back = await post(lumaPersonWebhook("calendar.person.subscribed", "jane@example.com"), {
      "webhook-id": "msg_2",
    });
    expect(await back.json()).toEqual({ recorded: true });
    expect(await query("SELECT resubscribed_at FROM opt_outs")).toEqual([{ resubscribed_at: NOW }]);
  });

  it("refuses a request that isn't signed by Luma, or has no ID", async () => {
    const payload = lumaPersonWebhook("calendar.person.unsubscribed", "jane@example.com");
    expect((await post(payload, { "webhook-signature": null })).status).toBe(401);
    expect((await post(payload, { "webhook-signature": "t=1,v1=0" })).status).toBe(401);
    expect((await post(payload, { "webhook-id": null })).status).toBe(400);
    expect(await query("SELECT 1 FROM opt_outs")).toEqual([]);
  });

  it("notes a webhook of a type it doesn't handle, by the type, and answers 200", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const res = await post({ type: "guest.registered", data: { email: "jane@example.com" } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ recorded: false });
    expect(console.info).toHaveBeenCalledWith("Luma webhook msg_1: no handler for guest.registered");
    expect(await query("SELECT 1 FROM opt_outs")).toEqual([]);
  });

  it("reports a signed body it can't read, and answers 200, so Luma doesn't send it again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
    // Not JSON, and JSON that's no webhook's body.
    for (const body of ["not json", "null"]) {
      const res = await post(body);
      expect(res.status, body).toBe(200);
      expect(await res.json()).toEqual({ recorded: false });
    }
    expect(console.error).toHaveBeenCalledTimes(2);
    expect(console.error).toHaveBeenCalledWith(eventProblems.webhookNotRecorded().what, expect.any(String));
    expect(await query("SELECT 1 FROM opt_outs")).toEqual([]);
  });

  it("throws what goes wrong as it records one, for Next to answer 500, so Luma tries again, and keep as an error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      withDatabaseDown(() => post(lumaPersonWebhook("calendar.person.unsubscribed", "jane@example.com"))),
    ).rejects.toThrow();
    expect(console.error).not.toHaveBeenCalled();
  });
});
