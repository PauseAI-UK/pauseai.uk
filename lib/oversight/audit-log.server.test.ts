import { expect, it } from "vitest";
import { sql } from "@/tests/build";
import {
  addAuditEntry,
  addRow,
  addRows,
  addStaff,
  addTestPolitician,
  describeWithDatabase,
  useTestDatabase,
} from "@/tests/database";
import { AUDIT_PAGE_SIZE, changeChoices, recentChanges, type ChangesFilter } from "./audit-log.server";
import { logChange } from "@/lib/server/audit.server";
import { query } from "@/lib/server/db.server";

describeWithDatabase("the change log", () => {
  useTestDatabase();

  it("lists changes, newest first, a page at a time", async () => {
    await logChange("jo@pauseai.uk", "create mailing", { id: 1 });
    await addAuditEntry("sync", "second", {});
    const { changes, pages } = await recentChanges();
    expect(changes.map(({ actor, action, details }) => ({ actor, action, details }))).toEqual([
      { actor: "sync", action: "second", details: {} },
      { actor: "jo@pauseai.uk", action: "create mailing", details: { id: 1 } },
    ]);
    expect(pages).toBe(1);
    await query(
      `INSERT INTO audit_log (actor, action, details) SELECT 'sync', 'filler', '{}' FROM generate_series(1, $1)`,
      [AUDIT_PAGE_SIZE],
    );
    expect((await recentChanges()).changes).toHaveLength(AUDIT_PAGE_SIZE);
    const last = await recentChanges({ page: 2 });
    expect(last.pages).toBe(2);
    expect(last.changes.map((c) => c.action)).toEqual(["second", "create mailing"]);
  });

  it("names the politician or supporter an entry is about, while they're here", async () => {
    const polly = await addTestPolitician();
    await addRow("supporters", {});
    await addAuditEntry("jo@pauseai.uk", "set status", { politicianId: polly });
    await addAuditEntry("sync", "edit politician", { id: polly, name: "Polly Placeholder" });
    await addAuditEntry("sync", "remove politician", { id: 999 });
    await addAuditEntry("jo@pauseai.uk", "view supporter", { id: 1 });
    await addAuditEntry("jo@pauseai.uk", "add note", { noteId: 1, supporterId: 1 });
    await addAuditEntry("jo@pauseai.uk", "erase supporter", { id: 1 });
    const about = (await recentChanges()).changes.map(({ action, politician, supporter }) => [
      action,
      politician,
      supporter,
    ]);
    expect(about).toEqual([
      ["erase supporter", null, null],
      ["add note", null, { id: 1, name: null }],
      ["view supporter", null, { id: 1, name: null }],
      ["remove politician", null, null],
      ["edit politician", { id: polly, name: "Polly Placeholder" }, null],
      ["set status", { id: polly, name: "Polly Placeholder" }, null],
    ]);
  });

  it("names someone in the waiting room an entry is about, while they're here, and finds them by name", async () => {
    // Priya's a supporter, by the form entry she became.
    const { id: becameSupporter } = await addRow("supporters", {});
    const entry = await addRow("form_entries", {
      form: "whatsapp-join",
      name: "Priya",
      email: "priya@example.com",
      contact_consent: true,
    });
    await addRow("supporter_links", { supporter_id: becameSupporter, form_entry_id: entry.id });
    const { id: priya } = await addRow("waiting_room", {
      number: "+447700900789",
      profile_name: "Priya",
      asked_at: sql("now()"),
      entry_id: entry.id,
    });
    const { id: unnamed } = await addRow("waiting_room", { number: "+447700900456", asked_at: sql("now()") });
    await addAuditEntry("jo@pauseai.uk", "answer in waiting room", { personId: priya, messageId: 36 });
    await addAuditEntry("jo@pauseai.uk", "let in from waiting room", { personId: unnamed });
    await addAuditEntry("jo@pauseai.uk", "dismiss from waiting room", { personId: unnamed + 1 });
    expect((await recentChanges()).changes.map(({ action, waiting }) => [action, waiting])).toEqual([
      ["dismiss from waiting room", null],
      ["let in from waiting room", { id: unnamed, name: null, number: "+447700900456", supporter: null }],
      ["answer in waiting room", { id: priya, name: "Priya", number: "+447700900789", supporter: becameSupporter }],
    ]);
    const found = async (search: string) => (await recentChanges({ search })).changes.map((c) => c.action);
    expect(await found("priya")).toEqual(["answer in waiting room"]);
    expect(await found("900456")).toEqual(["let in from waiting room"]);
  });

  it("finds what else an entry is about, while it's here, by what its page is called", async () => {
    const { id: broadcast } = await addRow("mailings", {
      title: "March reminder",
      topic: "newsletter",
      filter: {},
      body: {},
      created_by: "jo@pauseai.uk",
    });
    const { id: jane } = await addRow("supporters", {});
    const { id: sam } = await addRow("supporters", {});
    const { id: copy } = await addRow("broadcast_messages", {
      mailing_id: broadcast,
      supporter_id: jane,
      address: "jane.smith@example.com",
      merge_values: { name: "Jane Smith" },
    });
    const { id: unnamed } = await addRow("broadcast_messages", {
      mailing_id: broadcast,
      supporter_id: sam,
      address: "+447700900123",
    });
    const reply = async (message: number, gmail: string) =>
      (
        await addRow("broadcast_replies", {
          message_id: message,
          received_at: sql("now()"),
          from_address: "jane.smith@example.com",
          subject: "Re: March",
          account: "jo@pauseai.uk",
          gmail_message_id: gmail,
          gmail_thread_id: `t-${gmail}`,
          blob_key: gmail,
        })
      ).id;
    const fromJane = await reply(copy, "g1");
    const fromNumber = await reply(unnamed, "g2");
    const polly = await addTestPolitician();
    const { id: letter } = await addRow("letters", {
      kind: "pauseai",
      notable_person_id: polly,
      sent_at: sql("now()"),
    });
    const { id: mailing } = await addRow("mailings", {
      provider: "gmail",
      title: "Frontier AI letter",
      audience: "politicians",
      filter: {},
      created_by: "jo@pauseai.uk",
      state: "sent",
    });
    await addRow("letters_from_pauseai", { id: letter, mailing_id: mailing });
    await addRow("campaigns", {
      slug: "pm-letter",
      title: "Write to the PM",
      created_by: "jo@pauseai.uk",
      created_at: sql("now()"),
    });
    const { id: conference } = await addRow("conferences", {
      slug: "pausecon",
      name: "PauseCon",
      created_by: "jo@pauseai.uk",
    });
    // Ada signed up for a bed at PauseCon, and is a supporter by her sign-up's form entry.
    const { id: ada } = await addRow("supporters", {});
    const adas = await addRow("form_entries", {
      form: "pausecon-london-2027",
      name: "Ada Lovelace",
      email: "ada@example.com",
      contact_consent: true,
    });
    await addRow("supporter_links", { supporter_id: ada, form_entry_id: adas.id });
    const { id: signup } = await addRow("conference_signups", { conference_id: conference, entry_id: adas.id });
    await addRow("luma_events", { id: "evt-1", name: "Leeds meetup", url: "e", start_at: sql("now()") });
    await addStaff("sam@pauseai.uk", []);
    const entries: [string, object][] = [
      ["schedule broadcast", { id: broadcast }],
      ["create mailing", { id: mailing }],
      ["delete mailing", { id: mailing + 100 }],
      ["answer reply", { replyId: fromJane, answerId: 1 }],
      ["react to reply", { replyId: fromNumber, emoji: "👍" }],
      ["record opt-out", { address: "jane.smith@example.com", replyId: fromJane }],
      ["record opt-out", { address: "jane.smith@example.com" }],
      ["answer letter reply", { replyId: 1, letterId: letter, answerId: 2 }],
      ["edit ask", { slug: "frontier-ai-letter", title: "Old title" }],
      ["delete ask", { slug: "gone-ask", title: "Gone" }],
      ["edit campaign", { slug: "pm-letter", title: "Write to the PM" }],
      ["decide conference bed", { slug: "pausecon", signup, decision: "approved" }],
      ["set event doc", { eventId: "evt-1", url: null, previous: null }],
      // As typed, in any case.
      ["set staff permissions", { email: "Sam@pauseai.uk", from: [], to: [] }],
      ["remove staff account", { email: "gone@pauseai.uk", permissions: [] }],
    ];
    for (const [action, details] of entries) await addAuditEntry("jo@pauseai.uk", action, details);
    const linked = (await recentChanges()).changes.map((change) => change.linked).reverse();
    expect(linked).toEqual([
      { id: broadcast, name: "March reminder" },
      { id: mailing, name: "Frontier AI letter" },
      null,
      // Whom each reply is from, the copy's supporter or the letter's politician, as well as where it is.
      { id: broadcast, in: copy, name: "Jane Smith", who: { id: jane, name: null } },
      { id: broadcast, in: unnamed, name: "+447700900123", who: { id: sam, name: null } },
      { id: broadcast, in: copy, name: "Jane Smith", who: { id: jane, name: null } },
      null,
      { id: mailing, in: letter, name: "Polly Placeholder", who: { id: polly, name: "Polly Placeholder" } },
      { id: "frontier-ai-letter", name: expect.any(String) },
      null,
      { id: "pm-letter", name: "Write to the PM" },
      { id: conference, name: "PauseCon", who: { id: ada, name: "Ada Lovelace" } },
      { id: "evt-1", name: "Leeds meetup" },
      { id: "sam@pauseai.uk", name: "sam@pauseai.uk" },
      null,
    ]);
  });

  it("gives the title of each campaign an entry names by its slug, and none for one since gone", async () => {
    // As statuses were logged before asks, by campaign; and a campaign as a changed field, one of them since gone.
    await addAuditEntry("jo@pauseai.uk", "set status", {
      politicianId: 1,
      status: "signed",
      campaign: "regulate-letter-pm",
    });
    await addAuditEntry("jo@pauseai.uk", "edit politician", {
      id: 1,
      changed: { campaign: ["support-sobel-bill", "gone-campaign"] },
    });
    const { changes } = await recentChanges({});
    expect(changes.map((change) => change.campaignTitles)).toEqual([
      { "support-sobel-bill": "Support the Artificial Superintelligence Bill" },
      { "regulate-letter-pm": "Regulate AI developers now" },
    ]);
  });

  it("gives every entry and everyone in the log, with what they've done, for the filters", async () => {
    await addAuditEntry("jo@pauseai.uk", "erase supporter", { id: 1 });
    await addAuditEntry("postmark", "block address", { address: "jane@example.com" });
    await query("DELETE FROM audit_log WHERE action = 'add politician'");
    expect((await recentChanges()).total).toBe(2);
    expect(await changeChoices()).toEqual({
      actors: ["jo@pauseai.uk", "postmark"],
      actions: ["block address", "erase supporter"],
    });
  });

  it("finds by who, what and how recent, any of those chosen and none of those left out", async () => {
    await addRows(
      "audit_log",
      { action: "add note", details: { noteId: 1 }, at: sql("now() - interval '2 days'") },
      { action: "edit event", details: { owner: "sam@pauseai.uk" }, at: sql("now() - interval '3 days'") },
      { actor: "sam@pauseai.uk", action: "add note", details: { noteId: 2 }, at: sql("now() - interval '4 days'") },
      { actor: "sync", action: "sync run", at: sql("now() - interval '40 days'") },
    );
    const found = async (filter: ChangesFilter) =>
      (await recentChanges(filter)).changes.map((c) => `${c.actor.split("@")[0]} ${c.action}`);
    expect(await found({ actor: ["jo@pauseai.uk", "sync"] })).toEqual([
      "jo add note",
      "jo edit event",
      "sync sync run",
    ]);
    expect(await found({ action: ["add note"] })).toEqual(["jo add note", "sam add note"]);
    expect(await found({ not: { actor: ["jo@pauseai.uk"] } })).toEqual(["sam add note", "sync sync run"]);
    expect(await found({ not: { action: ["add note"] } })).toEqual(["jo edit event", "sync sync run"]);
    expect(await found({ days: 30 })).toEqual(["jo add note", "jo edit event", "sam add note"]);
    const { total } = await recentChanges({ actor: ["jo@pauseai.uk"], action: ["add note"] });
    expect(total).toBe(1);
    // In the order chosen, the newest first among those the same.
    expect(await found({ sort: { key: "actor", dir: "desc" } })).toEqual([
      "sync sync run",
      "sam add note",
      "jo add note",
      "jo edit event",
    ]);
    expect(await found({ sort: { key: "action", dir: "asc" } })).toEqual([
      "jo add note",
      "sam add note",
      "jo edit event",
      "sync sync run",
    ]);
    expect(await found({ sort: { key: "day", dir: "asc" } })).toEqual([
      "sync sync run",
      "sam add note",
      "jo edit event",
      "jo add note",
    ]);
  });

  it("searches who, what, the details as logged and the name of whom it's about, ignoring case", async () => {
    const polly = await addTestPolitician();
    const { id: jane } = await addRow("supporters", {});
    const entry = await addRow("form_entries", {
      form: "march-2026-11",
      name: "Jane Smith",
      email: "jane.smith@example.com",
      contact_consent: true,
    });
    await addRow("supporter_links", { supporter_id: jane, form_entry_id: entry.id });
    await addAuditEntry("jo@pauseai.uk", "edit event", { owner: "morag@pauseai.uk" });
    await addAuditEntry("sam@pauseai.uk", "add note", { noteId: 1, politicianId: polly });
    await addAuditEntry("sam@pauseai.uk", "view supporter", { id: jane });
    const found = async (search: string) => (await recentChanges({ search })).changes.map((c) => c.action);
    expect(await found("MORAG")).toEqual(["edit event"]);
    expect(await found("sam@")).toEqual(["view supporter", "add note"]);
    expect(await found("edit ev")).toEqual(["edit event"]);
    expect(await found("Polly")).toEqual(["add note"]);
    expect(await found("jane smith")).toEqual(["view supporter"]);
    expect(await found("nobody at all")).toEqual([]);
  });
});
