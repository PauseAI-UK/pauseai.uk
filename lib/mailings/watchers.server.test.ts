import { expect, it } from "vitest";
import { migrate } from "@/scripts/db-migrate.mjs";
import { describeWithDatabase, MAKES_DATABASES, useDatabaseUpTo, useTestDatabase } from "@/tests/database";
import { saveStaffAccount } from "@/lib/accounts/staff-accounts.server";
import { query } from "@/lib/server/db.server";
import { stopWatching, watch, watchersOf, watchersOfAny } from "./watchers.server";

const JO = "jo@pauseai.uk";
const SAM = "sam@pauseai.uk";

/** A draft mailing to politicians, made by `by`: its ID. */
async function mailing(by = JO): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO mailings (title, audience, channel, filter, body, created_by, state)
     VALUES ('', 'politicians', 'email', '{}', '{}', $1, 'draft') RETURNING id::int AS id`,
    [by],
  );
  return id;
}

describeWithDatabase("watchers", () => {
  useTestDatabase();

  it("starts a staff member watching for their first reason, and stops them", async () => {
    await saveStaffAccount(JO, [], "test");
    await saveStaffAccount(SAM, [], "test");
    const id = await mailing();
    expect(await watch(id, "Jo@PauseAI.uk", "created")).toBe(true);
    // Acting again keeps why they started.
    expect(await watch(id, JO, "scheduled")).toBe(false);
    expect(await watch(id, SAM, "answered")).toBe(true);
    expect(await watchersOf(id)).toEqual([
      { email: JO, why: "created", since: expect.any(Date) },
      { email: SAM, why: "answered", since: expect.any(Date) },
    ]);
    expect(await stopWatching(id, JO)).toBe(true);
    expect(await stopWatching(id, JO)).toBe(false);
    expect((await watchersOf(id)).map((watcher) => watcher.email)).toEqual([SAM]);
  });

  it("starts nobody but a staff account watching: not a job, nor someone removed", async () => {
    const id = await mailing();
    expect(await watch(id, "whatsapp", "scheduled")).toBe(false);
    expect(await watch(id, JO, "created")).toBe(false);
    expect(await watchersOf(id)).toEqual([]);
  });

  it("names everyone watching any of several mailings once each, to copy an email to", async () => {
    await saveStaffAccount(JO, [], "test");
    await saveStaffAccount(SAM, [], "test");
    const [one, two, other] = [await mailing(), await mailing(), await mailing()];
    await watch(one, SAM, "created");
    await watch(one, JO, "scheduled");
    await watch(two, JO, "created");
    await watch(other, "lee@pauseai.uk", "created");
    expect(await watchersOfAny([one, two])).toEqual([JO, SAM]);
    expect(await watchersOfAny([])).toEqual([]);
  });
});

describeWithDatabase("migration 0171_watchers", MAKES_DATABASES, () => {
  const db = useDatabaseUpTo("0170");

  it("starts everyone today's emails copy watching: the maker, the template's submitter, the last scheduler", async () => {
    for (const email of [JO, SAM, "lee@pauseai.uk"])
      await query("INSERT INTO staff_accounts (email, added_by) VALUES ($1, 'test')", [email]);
    const written = await mailing(JO);
    // Made by someone who's no longer staff, so only its scheduler watches it.
    const left = await mailing("gone@pauseai.uk");
    const [{ variant }] = await query<{ variant: number }>(
      `INSERT INTO whatsapp_template_variants (body, status, created_by) VALUES ('{}', 'draft', $1)
       RETURNING id::int AS variant`,
      [SAM],
    );
    const [{ template }] = await query<{ template: number }>(
      `INSERT INTO whatsapp_templates (name, default_variant_id) VALUES ('Saturday', $1) RETURNING id::int AS template`,
      [variant],
    );
    const [{ text }] = await query<{ text: number }>(
      `INSERT INTO mailings (title, audience, channel, topic, filter, body, created_by, state, template_id)
       VALUES ('', 'supporters', 'text', 'newsletter', '{}', '{}', $1, 'draft', $2) RETURNING id::int AS text`,
      [JO, template],
    );
    // Scheduled twice: only the last scheduler is told today. A job's entry names no one.
    await query(
      `INSERT INTO audit_log (actor, action, details) VALUES
         ('sam@pauseai.uk', 'schedule mailing', jsonb_build_object('id', $1::bigint)),
         ('lee@pauseai.uk', 'schedule mailing', jsonb_build_object('id', $2::bigint)),
         ('jo@pauseai.uk', 'schedule broadcast', jsonb_build_object('id', $3::bigint)),
         ('lee@pauseai.uk', 'schedule broadcast', jsonb_build_object('id', $3::bigint)),
         ('whatsapp', 'schedule broadcast', jsonb_build_object('id', $3::bigint))`,
      [left, left, text],
    );

    expect(migrate(db.url, { appliedUpTo: "0170" })).toContain("0171_watchers");

    expect(await query(`SELECT mailing_id::int AS id, email, why FROM watchers ORDER BY mailing_id, email`)).toEqual([
      { id: written, email: JO, why: "created" },
      { id: left, email: "lee@pauseai.uk", why: "scheduled" },
      { id: text, email: JO, why: "created" },
      { id: text, email: "lee@pauseai.uk", why: "scheduled" },
      { id: text, email: SAM, why: "submitted" },
    ]);
  });
});
