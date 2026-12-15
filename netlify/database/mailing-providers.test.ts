import { expect, it } from "vitest";
import { query } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";

// Each mailing's provider (mailings.provider): what the site writes, held to
// the mailing's channel, and to Gmail for a mailing to politicians.

/** The columns every written mailing has. */
const WRITTEN = `title, body, filter, created_by, state`;
const DRAFT = `'Hello', '{"type": "doc", "content": []}', '{}', 'jane.smith@pauseai.uk', 'draft'`;

describeWithDatabase("a mailing's provider", () => {
  useTestDatabase();

  it("is what the site writes, and changes with its channel", async () => {
    const [{ id, provider }] = await query<{ id: number; provider: string }>(
      `INSERT INTO mailings (${WRITTEN}, audience, channel, topic, provider)
       VALUES (${DRAFT}, 'supporters', 'email', 'newsletter', 'gmail') RETURNING id::int AS id, provider`,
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
    // None is filled in for it.
    await expect(
      query(`INSERT INTO mailings (${WRITTEN}, audience, channel) VALUES (${DRAFT}, 'politicians', 'email')`),
    ).rejects.toThrow(/provider/);
  });
});
