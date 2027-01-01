import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { query } from "@/lib/server/db.server";
import { addFollower } from "@/tests/broadcast-fixtures";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { createBroadcastDraft } from "./new-draft.server";
import { forgetUnreachable, markUnreachable, numberBlocks, numberRefusals, unreachable } from "./unreachable.server";

const NUMBER = "+447700900001";

/** A text broadcast titled `title`, due at `due`, with a copy to NUMBER for `supporter` in `status`; returns the copy's ID. */
async function copyTo(supporter: number, title: string, due: string, status = "sent", skip: string | null = null) {
  const broadcast = (await createBroadcastDraft("jo@pauseai.uk", { contact: "text:events:yes" }))!;
  await query("UPDATE mailings SET title = $2, due_at = $3 WHERE id = $1", [broadcast, title, due]);
  const { id } = await addRow("broadcast_messages", {
    mailing_id: broadcast,
    supporter_id: supporter,
    address: NUMBER,
    status,
    skip_reason: skip,
  });
  return { broadcast, id };
}

describeWithDatabase("numbers WhatsApp can't reach", () => {
  useTestDatabase();
  // The fake's WhatsApp keys, so texts can be written.
  beforeEach(() => vi.stubEnv("DATA_FIXTURES", "1"));
  afterEach(() => vi.unstubAllEnvs());

  it("marks a number once, by the newest copy WhatsApp refused, and stops texts to it for two months", async () => {
    const supporter = await addFollower("usr-1", "jane@example.com", "Jane", { phone: NUMBER });
    const first = await copyTo(supporter, "First", "2026-10-01T10:00:00Z");
    const second = await copyTo(supporter, "Second", "2026-10-08T10:00:00Z");
    await markUnreachable("whatsapp", NUMBER, first.id);
    await markUnreachable("whatsapp", NUMBER, second.id);
    expect(await query("SELECT number, message_id::int AS copy FROM unreachable_numbers")).toEqual([
      { number: NUMBER, copy: second.id },
    ]);
    expect(await unreachable("whatsapp", [NUMBER, "+447700900002"])).toEqual(new Set([NUMBER]));
    // Just short of two months on, it still stops texts; just past, the next text tries it again.
    await query("UPDATE unreachable_numbers SET at = now() - interval '2 months' + interval '1 minute'");
    expect(await unreachable("whatsapp", [NUMBER])).toEqual(new Set([NUMBER]));
    await query("UPDATE unreachable_numbers SET at = now() - interval '2 months' - interval '1 minute'");
    expect(await unreachable("whatsapp", [NUMBER])).toEqual(new Set());
  });

  it("lists a mark: when, when texts try it again, the copy refused, whose number it is, and how many were skipped", async () => {
    const supporter = await addFollower("usr-1", "jane@example.com", "Jane", { phone: NUMBER });
    const refused = await copyTo(supporter, "Refused", "2026-10-01T10:00:00Z", "skipped", "unreachable");
    const skipped = await copyTo(supporter, "Skipped", "2026-10-08T10:00:00Z", "skipped", "unreachable");
    // Skipped for another reason, so not counted.
    await copyTo(supporter, "Opted out", "2026-10-09T10:00:00Z", "skipped", "unsubscribed");
    await markUnreachable("whatsapp", NUMBER, refused.id);
    await query("UPDATE unreachable_numbers SET at = '2026-10-01T10:05:00Z'");
    expect(await numberBlocks([NUMBER, "+447700900002"])).toEqual([
      {
        number: NUMBER,
        since: new Date("2026-10-01T10:05:00Z"),
        triesFrom: new Date("2026-12-01T10:05:00Z"),
        copy: { id: refused.id, broadcast: refused.broadcast, title: "Refused" },
        supporters: [{ id: supporter, name: "Jane" }],
        refused: 1,
      },
    ]);
    // Only the copy refused: the one skipped is counted, not listed.
    expect(await numberRefusals([NUMBER, "+447700900002"])).toEqual([
      {
        number: NUMBER,
        at: new Date("2026-10-01T10:05:00Z"),
        copy: { id: refused.id, broadcast: refused.broadcast, title: "Refused" },
      },
    ]);
    expect(skipped.id).not.toBe(refused.id);
  });

  it("lists a mark whose copy has gone, every skip counted, and whose it is from the copies", async () => {
    // Jane's own record has no number: it's the copy to it that says it's hers.
    const supporter = await addFollower("usr-1", "jane@example.com", "Jane");
    const refused = await copyTo(supporter, "Refused", "2026-10-01T10:00:00Z", "skipped", "unreachable");
    await markUnreachable("whatsapp", NUMBER, refused.id);
    await query("UPDATE unreachable_numbers SET message_id = NULL");
    const [block] = await numberBlocks([NUMBER]);
    expect(block).toMatchObject({ copy: null, supporters: [{ id: supporter, name: "Jane" }], refused: 1 });
    // With its copy gone, there's no refusal to list.
    expect(await numberRefusals([NUMBER])).toEqual([]);
  });

  it("forgets a mark with a note of why, logged; not without one, nor a number with none", async () => {
    const supporter = await addFollower("usr-1", "jane@example.com", "Jane", { phone: NUMBER });
    const refused = await copyTo(supporter, "Refused", "2026-10-01T10:00:00Z");
    await markUnreachable("whatsapp", NUMBER, refused.id);
    expect(await forgetUnreachable(NUMBER, "jo@pauseai.uk", " ")).toBe(false);
    expect(await forgetUnreachable(NUMBER, "jo@pauseai.uk", "She's on WhatsApp now")).toBe(true);
    expect(await forgetUnreachable(NUMBER, "jo@pauseai.uk", "Again")).toBe(false);
    expect(await query("SELECT number FROM unreachable_numbers")).toEqual([]);
    expect(await query("SELECT actor, action, details FROM audit_log WHERE action = 'unblock address'")).toEqual([
      {
        actor: "jo@pauseai.uk",
        action: "unblock address",
        details: { address: NUMBER, note: "She's on WhatsApp now" },
      },
    ]);
  });
});
