import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { query } from "@/lib/server/db.server";
import { createSession } from "@/lib/accounts/auth.server";
import { saveStaffAccount } from "@/lib/accounts/staff-accounts.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { requestCookies } from "@/tests/next-headers";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { docFromText } from "@/lib/letters/format";
import { answerWaitingNow, dismissNow, letInNow, nothingToDoNow, setLinkNow } from "./waiting-room-actions";

vi.mock("next/headers", () => import("@/tests/next-headers"));
// revalidatePath needs a Next request; here it only needs to have been asked.
const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath }));

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

/** A draft's ID, as the reply box gives one. */
const DRAFT = "00000000-0000-4000-8000-000000000000";

/** Jane, held in the waiting room; her ID. */
async function janeHeld(): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO waiting_room (number, profile_name, asked_at, state, held_why)
     VALUES ('+447700900123', 'Jane', now(), 'held', 'It gives no reason for joining.') RETURNING id::int AS id`,
  );
  return id;
}

describeWithDatabase("the waiting room's Server Actions", () => {
  useTestDatabase();

  beforeEach(async () => {
    requestCookies.clear();
    revalidatePath.mockClear();
    requestCookies.set("staff_session", await createSession("jo@pauseai.uk"));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("change nothing for someone without the Supporters permission", async () => {
    const id = await janeHeld();
    await expect(dismissNow(form({ id: String(id) }))).rejects.toThrow();
    await expect(letInNow(form({ id: String(id) }))).rejects.toThrow();
    await expect(setLinkNow(form({ link: "https://chat.whatsapp.com/TestInvite" }))).rejects.toThrow();
    const [{ state }] = await query<{ state: string }>("SELECT state FROM waiting_room");
    expect(state).toBe("held");
  });

  it("set the link, let someone in and dismiss someone, as the staff member, and refresh the pages", async () => {
    await saveStaffAccount("jo@pauseai.uk", ["supporters"], "test");
    const id = await janeHeld();
    expect(await letInNow(form({ id: String(id) }))).toEqual({ ok: false, reason: "no-link" });
    expect(await setLinkNow(form({ link: "not a link" }))).toEqual({ ok: false, reason: "not-a-link" });
    expect(await setLinkNow(form({}))).toEqual({ ok: false, reason: "not-a-link" });
    expect(await setLinkNow(form({ link: "https://chat.whatsapp.com/TestInvite" }))).toEqual({ ok: true });
    expect(await dismissNow(form({ id: String(id) }))).toEqual({ ok: true });
    const [{ state, by }] = await query<{ state: string; by: string }>(
      "SELECT state, decided_by AS by FROM waiting_room",
    );
    expect({ state, by }).toEqual({ state: "dismissed", by: "jo@pauseai.uk" });
    expect(revalidatePath).toHaveBeenCalledWith("/staff/supporters", "layout");
  });

  it("throw on a form without its own id", async () => {
    await saveStaffAccount("jo@pauseai.uk", ["supporters"], "test");
    await expect(dismissNow(form({}))).rejects.toThrow();
    await expect(answerWaitingNow(0, DRAFT, docFromText("Hi"))).rejects.toThrow();
  });

  it("answer someone, or say there's nothing to do, as the staff member, refused for someone it can't be done for", async () => {
    const id = await janeHeld();
    await expect(answerWaitingNow(id, DRAFT, docFromText("Hi"))).rejects.toThrow();
    await expect(nothingToDoNow(form({ id: String(id) }))).rejects.toThrow();
    await saveStaffAccount("jo@pauseai.uk", ["supporters"], "test");
    // Jane has written nothing, so WhatsApp won't take ours; and isn't let in, so there's nothing to say nothing to.
    expect(await answerWaitingNow(id, DRAFT, docFromText("Hi"))).toEqual({ ok: false, reason: "window" });
    expect(await nothingToDoNow(form({ id: String(id) }))).toEqual({ ok: false, reason: "gone" });
    await query("UPDATE waiting_room SET state = 'let-in', decided_at = now() WHERE id = $1", [id]);
    expect(await nothingToDoNow(form({ id: String(id) }))).toEqual({ ok: true });
    const [{ by }] = await query<{ by: string }>("SELECT dealt_by AS by FROM waiting_room");
    expect(by).toBe("jo@pauseai.uk");
    // Once she writes, ours goes, and the page is left as it is, so her row stays where it was.
    vi.stubEnv("WHATSAPP_TOKEN", "token");
    vi.stubEnv("WHATSAPP_ACCOUNT_ID", "fixture-account");
    server.use(
      http.post(/graph\.facebook\.com\/.*\/messages$/, () => HttpResponse.json({ messages: [{ id: "wamid.ours" }] })),
    );
    await query("INSERT INTO waiting_room_messages (person_id, at, ours, body) VALUES ($1, now(), false, 'Hello?')", [
      id,
    ]);
    revalidatePath.mockClear();
    expect(await answerWaitingNow(id, DRAFT, docFromText("Hi"))).toEqual({ ok: true });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
