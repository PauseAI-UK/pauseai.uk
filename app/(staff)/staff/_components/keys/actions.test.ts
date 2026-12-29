import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { forgetKeys } from "@/lib/server/organisation-keys.server";
import { createSession } from "@/lib/accounts/auth.server";
import { query } from "@/lib/server/db.server";
import { addStaff, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { expectForbidden, expectRedirect, requestCookies } from "@/tests/next-headers";
import { pasteKeyNow, setUpKeyNow } from "./actions";

vi.mock("next/headers", () => import("@/tests/next-headers"));
// revalidatePath needs a Next request; here it only needs to have been asked.
const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath }));

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

const keys = () => query<{ service: string; set_by: string }>("SELECT service, set_by FROM organisation_keys");

describeWithDatabase("the Keys page's Server Actions", () => {
  useTestDatabase();

  beforeEach(async () => {
    vi.stubEnv("ORG_KEYS_KEY", Buffer.alloc(32, 2).toString("base64"));
    requestCookies.clear();
    revalidatePath.mockClear();
    requestCookies.set("staff_session", await createSession("jo@pauseai.uk"));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    forgetKeys();
  });

  it("keep nothing without a session, or for someone who can't open Keys", async () => {
    requestCookies.clear();
    expect(await expectRedirect(() => pasteKeyNow(form({ service: "luma", key: "k" })))).toBe("/staff/login");
    expect(await expectRedirect(() => setUpKeyNow(form({ service: "luma-webhook" })))).toBe("/staff/login");
    requestCookies.set("staff_session", await createSession("jo@pauseai.uk"));
    await expectForbidden(() => pasteKeyNow(form({ service: "luma", key: "k" })));
    await expectForbidden(() => setUpKeyNow(form({ service: "luma-webhook" })));
    expect(await keys()).toEqual([]);
  });

  it("keep the key pasted, as the admin, and refresh the staff pages", async () => {
    await addStaff("jo@pauseai.uk", ["admin"]);
    expect(await pasteKeyNow(form({ service: "luma", key: " the-key " }))).toEqual({ ok: true });
    expect(await keys()).toEqual([{ service: "luma", set_by: "jo@pauseai.uk" }]);
    expect(revalidatePath).toHaveBeenCalled();
  });

  it("refuse a key left blank, and throw for a service the page doesn't ask for, or a key that isn't pasted", async () => {
    await addStaff("jo@pauseai.uk", ["admin"]);
    expect(await pasteKeyNow(form({ service: "luma", key: "  " }))).toEqual({ ok: false, reason: "blank" });
    await expect(pasteKeyNow(form({ service: "civicrm", key: "k" }))).rejects.toThrow(
      "The Keys page asks for no key to civicrm",
    );
    await expect(pasteKeyNow(form({ service: "postmark-webhook", key: "k" }))).rejects.toThrow(
      "The Keys page asks for no key to postmark-webhook",
    );
    await expect(pasteKeyNow(form({ service: "luma-webhook", key: "k" }))).rejects.toThrow(
      "The Keys page asks for no key to luma-webhook",
    );
    expect(await keys()).toEqual([]);
  });

  it("set up a key its service gives, as the admin, and refresh the staff pages", async () => {
    await addStaff("jo@pauseai.uk", ["admin"]);
    vi.stubEnv("LUMA_API_KEY", "k");
    server.use(
      http.get("https://public-api.luma.com/v1/webhooks/list", () =>
        HttpResponse.json({ entries: [], has_more: false }),
      ),
      http.post("https://public-api.luma.com/v2/webhooks/create", () =>
        HttpResponse.json({ id: "wh-new", url: "", event_types: [], status: "active", secret: "made-secret" }),
      ),
    );
    expect(await setUpKeyNow(form({ service: "luma-webhook" }))).toEqual({ ok: true });
    expect(await keys()).toEqual([{ service: "luma-webhook", set_by: "jo@pauseai.uk" }]);
    expect(revalidatePath).toHaveBeenCalled();
  });

  it("throw for setting up a service the page doesn't ask for, or a key its service doesn't give", async () => {
    await addStaff("jo@pauseai.uk", ["admin"]);
    await expect(setUpKeyNow(form({ service: "civicrm" }))).rejects.toThrow("The Keys page sets up no key to civicrm");
    await expect(setUpKeyNow(form({ service: "luma" }))).rejects.toThrow("The Keys page sets up no key to luma");
    expect(await keys()).toEqual([]);
  });
});
