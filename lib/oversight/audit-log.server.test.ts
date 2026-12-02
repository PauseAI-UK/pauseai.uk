import { expect, it } from "vitest";
import { addAuditEntry, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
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
    await query("INSERT INTO supporters DEFAULT VALUES");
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
    await query(
      `INSERT INTO audit_log (actor, action, details, at) VALUES
         ('jo@pauseai.uk', 'add note', '{"noteId": 1}', now() - interval '2 days'),
         ('jo@pauseai.uk', 'edit event', '{"owner": "sam@pauseai.uk"}', now() - interval '3 days'),
         ('sam@pauseai.uk', 'add note', '{"noteId": 2}', now() - interval '4 days'),
         ('sync', 'sync run', '{}', now() - interval '40 days')`,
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
    const [{ id: jane }] = await query<{ id: number }>("INSERT INTO supporters DEFAULT VALUES RETURNING id::int AS id");
    const [entry] = await query<{ id: number }>(
      `INSERT INTO form_entries (form, name, email, contact_consent)
       VALUES ('march-2026-11', 'Jane Smith', 'jane.smith@example.com', true) RETURNING id::int AS id`,
    );
    await query(
      "INSERT INTO supporter_links (supporter_id, form_entry_id, matched_by, matched_value) VALUES ($1, $2, 'email', 'jane.smith@example.com')",
      [jane, entry.id],
    );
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
