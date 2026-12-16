import { beforeEach, expect, it, vi } from "vitest";
import { createSession } from "@/lib/accounts/auth.server";
import { query } from "@/lib/server/db.server";
import { addStaff, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { expectForbidden, expectRedirect, requestCookies } from "@/tests/next-headers";
import { pasteKeyNow } from "./actions";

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

describeWithDatabase("the Keys page's Server Action", () => {
  useTestDatabase();

  beforeEach(async () => {
    vi.stubEnv("ORG_KEYS_KEY", Buffer.alloc(32, 2).toString("base64"));
    requestCookies.clear();
    revalidatePath.mockClear();
    requestCookies.set("staff_session", await createSession("jo@pauseai.uk"));
  });

  it("keeps nothing without a session, or for someone who can't open Keys", async () => {
    requestCookies.clear();
    expect(await expectRedirect(() => pasteKeyNow(form({ service: "luma", key: "k" })))).toBe("/staff/login");
    requestCookies.set("staff_session", await createSession("jo@pauseai.uk"));
    await expectForbidden(() => pasteKeyNow(form({ service: "luma", key: "k" })));
    expect(await keys()).toEqual([]);
  });

  it("keeps the key pasted, as the admin, and refreshes the staff pages", async () => {
    await addStaff("jo@pauseai.uk", ["admin"]);
    expect(await pasteKeyNow(form({ service: "luma", key: " the-key " }))).toEqual({ ok: true });
    expect(await keys()).toEqual([{ service: "luma", set_by: "jo@pauseai.uk" }]);
    expect(revalidatePath).toHaveBeenCalled();
  });

  it("refuses a key left blank, and throws for a service the page doesn't ask for, or a key the site makes", async () => {
    await addStaff("jo@pauseai.uk", ["admin"]);
    expect(await pasteKeyNow(form({ service: "luma", key: "  " }))).toEqual({ ok: false, reason: "blank" });
    await expect(pasteKeyNow(form({ service: "civicrm", key: "k" }))).rejects.toThrow(
      "The Keys page asks for no key to civicrm",
    );
    await expect(pasteKeyNow(form({ service: "postmark-webhook", key: "k" }))).rejects.toThrow(
      "The Keys page asks for no key to postmark-webhook",
    );
    expect(await keys()).toEqual([]);
  });
});
