import { expect, it } from "vitest";
import { addTestLetter, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { query } from "@/lib/server/db.server";
import { POST } from "./route";

const SLUG = "pause-superintelligence";
const AT = "2099-01-05T08:00:00.000Z";

async function ask(body: unknown) {
  const request = new Request("http://localhost:3000/api/email-your-mp/thank-you", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return (await POST(request)).json();
}

describeWithDatabase("POST /api/email-your-mp/thank-you", () => {
  useTestDatabase();

  /** A letter for the campaign, whose second send is `state`: says its writer's key. */
  async function letter(state: string | null): Promise<string> {
    await query("UPDATE campaigns SET second_send_at = $1, second_send_opening = 'Again.' WHERE slug = $2", [AT, SLUG]);
    await addTestLetter({ politicianId: await addTestPolitician(), campaign: SLUG, senderEmail: "jane@example.com" });
    const [{ key }] = await query<{ key: string }>(
      "UPDATE letters_from_supporters SET second_send = $1 RETURNING writer_key AS key",
      [state],
    );
    return key;
  }

  it("says what became of a letter's second send, and when it goes", async () => {
    const key = await letter("wanted");
    expect(await ask({ key, ask: "read" })).toEqual({ secondSend: { state: "wanted", at: AT } });
  });

  it("says there's none for a letter that wasn't offered it, or a campaign that has none", async () => {
    const key = await letter(null);
    expect(await ask({ key })).toEqual({ secondSend: null });
    await query("UPDATE letters_from_supporters SET second_send = 'wanted'");
    await query("UPDATE campaigns SET second_send_at = NULL, second_send_opening = NULL");
    expect(await ask({ key })).toEqual({ secondSend: null });
  });

  it("cancels it, and asks for it again, only until it's taken to send", async () => {
    const key = await letter("wanted");
    expect(await ask({ key, ask: "second-send", wanted: false })).toEqual({ state: "cancelled" });
    expect(await ask({ key, ask: "second-send", wanted: true })).toEqual({ state: "wanted" });
    await query("UPDATE letters_from_supporters SET second_send = 'sending'");
    expect(await ask({ key, ask: "second-send", wanted: false })).toEqual({ state: "sending" });
  });

  it("answers nothing for a key that's none, a guess that isn't a key, a letter with no second send, or no body", async () => {
    const key = await letter(null);
    expect(await ask({ key, ask: "second-send", wanted: false })).toEqual({ state: null });
    for (const stranger of ["00000000-0000-4000-8000-000000000000", "not-a-key", 42]) {
      expect(await ask({ key: stranger })).toBeNull();
      expect(await ask({ key: stranger, ask: "second-send", wanted: true })).toEqual({ state: null });
    }
    expect(await ask("not json")).toBeNull();
  });
});
