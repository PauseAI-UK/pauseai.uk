import { expect, it } from "vitest";
import { query } from "@/lib/server/db.server";
import { migrate } from "@/scripts/db-migrate.mjs";
import { addRow, describeWithDatabase, useDatabaseUpTo, useTestDatabase } from "@/tests/database";
import { addSendEvent, keepTextSend, textSendBy } from "./sends.server";

describeWithDatabase("the send log's texts", () => {
  useTestDatabase();

  it("keeps a text's send with the message it sent, sent with WhatsApp's ID or failed without, and finds it by that ID", async () => {
    const person = await addRow("waiting_room", {
      number: "+447700900123",
      profile_name: "Jane",
      asked_at: "2026-12-01",
    });
    const { id: message } = await addRow("waiting_room_messages", { person_id: person.id, ours: true, body: "Hi" });
    const sent = await keepTextSend({
      purpose: "waiting-room",
      provider: "whatsapp",
      from: "+447700900000",
      to: "+447700900123",
      messageId: "wamid.1",
      of: { kind: "waiting-room", id: message },
    });
    await keepTextSend({
      purpose: "broadcast-answer",
      provider: "whatsapp",
      from: "+447700900000",
      to: "+447700900123",
      messageId: null,
      of: null,
    });
    expect(
      await query(
        "SELECT purpose, provider, went_as, from_address, address, outcome, message_id FROM sends ORDER BY id",
      ),
    ).toEqual([
      {
        purpose: "waiting-room",
        provider: "whatsapp",
        went_as: "whatsapp",
        from_address: "+447700900000",
        address: "+447700900123",
        outcome: "sent",
        message_id: "wamid.1",
      },
      {
        purpose: "broadcast-answer",
        provider: "whatsapp",
        went_as: "whatsapp",
        from_address: "+447700900000",
        address: "+447700900123",
        outcome: "failed",
        message_id: null,
      },
    ]);
    expect(await textSendBy("wamid.1")).toEqual({ id: sent, of: { kind: "waiting-room", id: message } });
    expect(await textSendBy("wamid.unknown")).toBeUndefined();
  });

  it("finds a text that sent no message of ours as having none", async () => {
    const id = await keepTextSend({
      purpose: "broadcast-answer",
      provider: "whatsapp",
      from: "+447700900000",
      to: "+447700900123",
      messageId: "wamid.2",
      of: null,
    });
    expect(await textSendBy("wamid.2")).toEqual({ id, of: null });
  });

  it("keeps each kind of event on a send once, as a provider may say it twice", async () => {
    const id = await keepTextSend({
      purpose: "broadcast-answer",
      provider: "whatsapp",
      from: "+447700900000",
      to: "+447700900123",
      messageId: "wamid.3",
      of: null,
    });
    const at = new Date("2026-12-01T10:00:00Z");
    await addSendEvent(id, "delivered", at);
    await addSendEvent(id, "delivered", at);
    await addSendEvent(id, "failed", at, { code: 131047 });
    await addSendEvent(id, "failed", at, { code: 131026 });
    expect(await query("SELECT kind, details FROM send_events ORDER BY id")).toEqual([
      { kind: "delivered", details: {} },
      { kind: "failed", details: { code: 131047 } },
    ]);
  });
});

describeWithDatabase("migration 0229_sends", () => {
  const db = useDatabaseUpTo("0228");

  /** A row added as the old tables take it: its ID. */
  async function added(sql: string, values: unknown[] = []): Promise<number> {
    const [{ id }] = await query<{ id: number }>(`${sql} RETURNING id::int AS id`, values);
    return id;
  }

  /** A broadcast by `provider`, as one was kept before: its ID. */
  const broadcast = (provider: "postmark" | "whatsapp") =>
    added(
      `INSERT INTO mailings (title, audience, channel, provider, topic, filter, body, created_by, state)
       VALUES ('', 'supporters', $1, $2, 'newsletter', '{}', '{}', 'jo@pauseai.uk', 'draft')`,
      [provider === "whatsapp" ? "text" : "email", provider],
    );

  /**
   * A copy of `mailing` to a supporter of its own at `address`, or, with
   * none, one erased since, sent with the provider's ID for it where
   * there's one: its ID.
   */
  const copy = async (mailing: number, address: string | null, ref: string | null, at: string) =>
    added(
      `INSERT INTO broadcast_messages (mailing_id, supporter_id, address, status, provider_message_id, sent_at)
       VALUES ($1, $2, $3, 'sent', $4, $5)`,
      [mailing, address === null ? null : (await addRow("supporters", {})).id, address, ref, at],
    );

  /** What happened to a copy, or to an answer, as it was kept on the copy's history. */
  const event = (on: { message: number } | { answer: number }, kind: string, at: string, details = {}) =>
    added(
      `INSERT INTO broadcast_message_events (message_id, answer_id, kind, at, details) VALUES ($1, $2, $3, $4, $5)`,
      ["message" in on ? on.message : null, "answer" in on ? on.answer : null, kind, at, details],
    );

  it("keeps every email and text sent before in the send log, with what became of each, and each copy's history its own", async () => {
    const text = await broadcast("whatsapp");
    const email = await broadcast("postmark");

    // An email already logged: its email's own fields move to email_sends.
    await added(
      `INSERT INTO email_sends (at, purpose, address, outcome, message_id, backend, sender, rfc_message_id,
         gmail_thread_id, subject, imported)
       VALUES ('2026-11-01T09:00Z', 'mailing', 'mp@parliament.uk', 'sent', 'gmail-1', 'gmail', 'jo@pauseai.uk',
         '<a@mail.gmail.com>', 'thread-1', 'Our letter', true)`,
    );
    // An email copy logged with its send, and one whose send wasn't logged.
    const logged = await copy(email, "jane@example.com", "pm-1", "2026-11-02T09:00Z");
    await added(
      `INSERT INTO email_sends (at, purpose, address, outcome, message_id, backend, broadcast_message_id)
       VALUES ('2026-11-02T09:00Z', 'broadcast', 'jane@example.com', 'sent', 'pm-1', 'postmark', $1)`,
      [logged],
    );
    const unlogged = await copy(email, "jane.smith@example.com", "pm-2", "2026-11-02T09:05Z");
    await event({ message: unlogged }, "bounced", "2026-11-02T09:06Z", { type: "HardBounce" });

    // A text copy, delivered and read, and replied to; and one erased since.
    const read = await copy(text, "+447700900123", "wamid.1", "2026-11-03T10:00Z");
    await event({ message: read }, "sent", "2026-11-03T10:00Z");
    await event({ message: read }, "delivered", "2026-11-03T10:01Z");
    await event({ message: read }, "read", "2026-11-03T10:02Z");
    await event({ message: read }, "replied", "2026-11-03T10:05Z");
    const erased = await copy(text, null, "wamid.2", "2026-11-03T10:00Z");

    // A text copy WhatsApp took, then failed by its webhook; and one refused at the send, with no ID.
    const later = await copy(text, "+447700900124", "wamid.3", "2026-11-03T11:00Z");
    await event({ message: later }, "failed", "2026-11-03T11:00:30Z", { code: 131047 });
    const refused = await copy(text, "+447700900125", null, "2026-11-03T12:00Z");
    await query("UPDATE broadcast_messages SET status = 'failed', sent_at = NULL WHERE id = $1", [refused]);
    await event({ message: refused }, "failed", "2026-11-03T12:00Z", { reason: "No" });

    // Our answer to a reply to the text, delivered.
    const reply = await added(
      `INSERT INTO broadcast_replies (message_id, received_at, from_address, subject, automatic, provider_message_id, body)
       VALUES ($1, '2026-11-03T10:05Z', '+447700900123', '', false, 'wamid.reply', 'Where?')`,
      [read],
    );
    const answer = await added(
      `INSERT INTO broadcast_answers (reply_id, draft_id, sent_by, body, status, sent_at, provider_message_id)
       VALUES ($1, gen_random_uuid(), 'jo@pauseai.uk', '{}', 'sent', '2026-11-03T10:10Z', 'wamid.answer')`,
      [reply],
    );
    await event({ answer }, "delivered", "2026-11-03T10:11Z");

    // Our message in the waiting room, and theirs.
    const person = await added(
      `INSERT INTO waiting_room (number, profile_name, asked_at) VALUES ('+447700900126', 'Jane', '2026-11-04')`,
    );
    const ours = await added(
      `INSERT INTO waiting_room_messages (person_id, at, ours, body, provider_message_id, sent_by)
       VALUES ($1, '2026-11-04T09:00Z', true, 'Welcome', 'wamid.ours', 'jo@pauseai.uk')`,
      [person],
    );
    await added(
      `INSERT INTO waiting_room_messages (person_id, at, ours, kind, body, provider_message_id)
       VALUES ($1, '2026-11-04T09:05Z', false, 'text', 'Thanks', 'wamid.theirs')`,
      [person],
    );

    // A number WhatsApp couldn't reach, and a copy skipped for one.
    await query("INSERT INTO whatsapp_unreachable (number, message_id) VALUES ('+447700900127', $1)", [later]);
    const skipped = await added(
      `INSERT INTO broadcast_messages (mailing_id, supporter_id, address, status, skip_reason)
       VALUES ($1, $2, '+447700900127', 'skipped', 'not-on-whatsapp')`,
      [text, (await addRow("supporters", {})).id],
    );

    expect(migrate(db.url, { appliedUpTo: "0228" })).toContain("0229_sends");

    const sends = await query<Record<string, unknown>>(
      `SELECT s.purpose, s.provider, s.went_as, s.address, s.outcome, s.message_id, s.at::text AS at,
         num_nonnulls(s.broadcast_message_id, s.broadcast_answer_id, s.waiting_room_message_id) AS of,
         coalesce(s.broadcast_message_id, s.broadcast_answer_id, s.waiting_room_message_id) AS "ofId",
         e.subject, e.sender, e.gmail_thread_id AS thread, e.imported,
         (SELECT jsonb_agg(jsonb_build_array(v.kind, v.details) ORDER BY v.at) FROM send_events v WHERE v.send_id = s.id)
           AS events
       FROM sends s LEFT JOIN email_sends e ON e.send_id = s.id ORDER BY s.at, s.id`,
    );
    const at = (when: string) => new Date(when).toISOString();
    expect(sends.map((send) => ({ ...send, at: at(String(send.at)) }))).toEqual([
      expect.objectContaining({
        purpose: "mailing",
        provider: "gmail",
        went_as: "email",
        message_id: "gmail-1",
        subject: "Our letter",
        sender: "jo@pauseai.uk",
        thread: "thread-1",
        imported: true,
        of: 0,
        events: null,
      }),
      // The logged copy's send isn't doubled.
      expect.objectContaining({ provider: "postmark", went_as: "email", message_id: "pm-1", ofId: String(logged) }),
      // The unlogged one gets its send, an email's, with its bounce.
      expect.objectContaining({
        provider: "postmark",
        went_as: "email",
        message_id: "pm-2",
        ofId: String(unlogged),
        subject: null,
        imported: false,
        events: [["bounced", { type: "HardBounce" }]],
      }),
      expect.objectContaining({
        purpose: "broadcast",
        provider: "whatsapp",
        went_as: "whatsapp",
        address: "+447700900123",
        message_id: "wamid.1",
        ofId: String(read),
        subject: null,
        events: [
          ["delivered", {}],
          ["read", {}],
        ],
      }),
      // An erased copy's send keeps no address.
      expect.objectContaining({ address: null, message_id: "wamid.2", ofId: String(erased), events: null }),
      expect.objectContaining({
        purpose: "broadcast-answer",
        address: "+447700900123",
        message_id: "wamid.answer",
        ofId: String(answer),
        events: [["delivered", {}]],
      }),
      // Failed after WhatsApp took it: the failure is its send's.
      expect.objectContaining({
        outcome: "sent",
        message_id: "wamid.3",
        ofId: String(later),
        events: [["failed", { code: 131047 }]],
      }),
      // Refused at the send: a failed send, kept for it then.
      expect.objectContaining({
        address: "+447700900125",
        outcome: "failed",
        message_id: null,
        ofId: String(refused),
        events: [["failed", { reason: "No" }]],
      }),
      expect.objectContaining({
        purpose: "waiting-room",
        address: "+447700900126",
        message_id: "wamid.ours",
        ofId: String(ours),
      }),
    ]);
    // Each text's send is when it was sent.
    expect(at(String(sends[3].at))).toBe(at("2026-11-03T10:00Z"));

    // Each copy's history keeps only that someone replied.
    expect(await query("SELECT message_id::int AS copy, kind FROM broadcast_message_events")).toEqual([
      { copy: read, kind: "replied" },
    ]);
    // WhatsApp's ID for a message of ours is its send's; theirs keep their own.
    expect(await query("SELECT ours, provider_message_id AS ref FROM waiting_room_messages ORDER BY at")).toEqual([
      { ours: true, ref: null },
      { ours: false, ref: "wamid.theirs" },
    ]);
    expect(await query("SELECT provider, number FROM unreachable_numbers")).toEqual([
      { provider: "whatsapp", number: "+447700900127" },
    ]);
    expect(await query("SELECT skip_reason AS skip FROM broadcast_messages WHERE id = $1", [skipped])).toEqual([
      { skip: "unreachable" },
    ]);
  });
});
