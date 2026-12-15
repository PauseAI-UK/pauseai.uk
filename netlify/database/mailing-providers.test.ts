import { expect, it } from "vitest";
import { query } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";

// Each mailing's provider (mailings.provider, 0212_mailing_providers.sql), and
// the site deployed before it, which writes channel and send_by but no
// provider: its rows take their provider from those two.

/** The columns every written mailing has, as either site inserts them. */
const WRITTEN = `title, body, filter, created_by, state`;
const DRAFT = `'Hello', '{"type": "doc", "content": []}', '{}', 'jane.smith@pauseai.uk', 'draft'`;

/** Inserts a broadcast as the old site does, with no provider, and says the provider it took. */
async function oldBroadcast(channel: "email" | "text", sendBy?: string): Promise<{ id: number; provider: string }> {
  const [row] = await query<{ id: number; provider: string }>(
    `INSERT INTO mailings (${WRITTEN}, audience, channel, topic${sendBy ? ", send_by" : ""})
     VALUES (${DRAFT}, 'supporters', $1, 'newsletter'${sendBy ? ", $2" : ""}) RETURNING id::int AS id, provider`,
    sendBy ? [channel, sendBy] : [channel],
  );
  return row;
}

describeWithDatabase("a mailing's provider", () => {
  useTestDatabase();

  it("comes from the channel and send_by of a row the old site inserts", async () => {
    expect((await oldBroadcast("email", "postmark")).provider).toBe("postmark");
    expect((await oldBroadcast("email", "gmail")).provider).toBe("gmail");
    // send_by's default, which the old site leaves to the database for a text.
    expect((await oldBroadcast("text")).provider).toBe("whatsapp");
    const [politicians] = await query<{ provider: string }>(
      `INSERT INTO mailings (${WRITTEN}, audience, channel) VALUES (${DRAFT}, 'politicians', 'email') RETURNING provider`,
    );
    expect(politicians.provider).toBe("gmail");
  });

  it("follows a draft the old site moves to the other channel, or to another way of sending", async () => {
    const { id } = await oldBroadcast("email", "postmark");
    const provider = async () =>
      (await query<{ provider: string }>("SELECT provider FROM mailings WHERE id = $1", [id]))[0];
    await query("UPDATE mailings SET channel = 'text' WHERE id = $1", [id]);
    expect(await provider()).toEqual({ provider: "whatsapp" });
    await query("UPDATE mailings SET channel = 'email', send_by = 'gmail' WHERE id = $1", [id]);
    expect(await provider()).toEqual({ provider: "gmail" });
  });

  it("is what the site writes, where it writes one, with send_by in step", async () => {
    const [{ id, provider }] = await query<{ id: number; provider: string }>(
      `INSERT INTO mailings (${WRITTEN}, audience, channel, topic, provider, send_by)
       VALUES (${DRAFT}, 'supporters', 'email', 'newsletter', 'gmail', 'gmail') RETURNING id::int AS id, provider`,
    );
    expect(provider).toBe("gmail");
    await query("UPDATE mailings SET channel = 'text', provider = 'whatsapp' WHERE id = $1", [id]);
    expect(await query("SELECT provider FROM mailings WHERE id = $1", [id])).toEqual([{ provider: "whatsapp" }]);
  });

  it("goes with its channel, and a mailing to politicians goes by Gmail", async () => {
    await expect(
      query(
        `INSERT INTO mailings (${WRITTEN}, audience, channel, topic, provider)
         VALUES (${DRAFT}, 'supporters', 'text', 'newsletter', 'postmark')`,
      ),
    ).rejects.toThrow(/mailings_provider_channel/);
    await expect(
      query(
        `INSERT INTO mailings (${WRITTEN}, audience, channel, provider) VALUES (${DRAFT}, 'politicians', 'email', 'postmark')`,
      ),
    ).rejects.toThrow(/mailings_politicians_by_gmail/);
  });
});
