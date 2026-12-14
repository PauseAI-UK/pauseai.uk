import { expect, it } from "vitest";
import { query, transaction } from "@/lib/server/db.server";
import { migrate } from "@/scripts/db-migrate.mjs";
import { addStaff, describeWithDatabase, MAKES_DATABASES, useDatabaseUpTo, useTestDatabase } from "@/tests/database";
import { listStaffAccounts } from "./staff-accounts.server";
import {
  leavesNobody,
  lockDealers,
  notEmailedOf,
  notificationChoices,
  setDealsWith,
  setNotEmailed,
  whoDealsWith,
} from "./deals-with.server";

const JO = "jo@pauseai.uk";
const SAM = "sam@pauseai.uk";
const ADMIN = "admin@pauseai.uk";

const logged = () =>
  query<{ actor: string; details: unknown }>(
    "SELECT actor, details FROM audit_log WHERE action = 'set deals with' ORDER BY id",
  );

/** Gives `email` an account that opens `permissions`, or sets an existing one's. */
const account = addStaff;

describeWithDatabase("who deals with what", () => {
  useTestDatabase();

  it("sets what someone deals with, in order, logging each change, and nothing when it's the same", async () => {
    await account(JO, ["supporters", "outreach"]);
    await account(SAM, ["supporters", "outreach"]);
    expect(await setDealsWith(" Jo@PauseAI.uk ", ["outreach/press", "supporters/broadcasts"], JO)).toBe("changed");
    expect(await setDealsWith(JO, ["supporters/broadcasts", "outreach/press"], JO)).toBe("unchanged");
    await setDealsWith(SAM, ["supporters/broadcasts", "outreach/press"], SAM);
    expect(await setDealsWith(JO, ["supporters/campaigns"], ADMIN)).toBe("changed");
    expect((await logged()).filter(({ details }) => (details as { email: string }).email === JO)).toEqual([
      { actor: JO, details: { email: JO, from: [], to: ["supporters/broadcasts", "outreach/press"] } },
      {
        actor: ADMIN,
        details: { email: JO, from: ["supporters/broadcasts", "outreach/press"], to: ["supporters/campaigns"] },
      },
    ]);
    expect((await listStaffAccounts()).map(({ email, dealsWith }) => [email, dealsWith])).toEqual([
      [JO, ["supporters/campaigns"]],
      [SAM, ["supporters/broadcasts", "outreach/press"]],
    ]);
    expect(await whoDealsWith()).toEqual({
      "supporters/campaigns": [JO],
      "supporters/broadcasts": [SAM],
      "supporters/waiting-room": [],
      "politicians/mailings": [],
      "politicians/correspondence": [],
      "politicians/addresses-to-fix": [],
      "outreach/events": [],
      "outreach/conferences": [],
      "outreach/press": [SAM],
      "admin/scheduled-jobs": [],
      "admin/errors": [],
    });
  });

  it("puts someone on All for every part of a section they open whole, while it's ticked, keeping their parts' own", async () => {
    await account(JO, ["outreach", "politicians/mailings"]);
    expect(await setDealsWith(JO, ["outreach", "outreach/press", "politicians/mailings"], JO)).toBe("changed");
    expect(await whoDealsWith()).toMatchObject({
      "outreach/events": [JO],
      "outreach/conferences": [JO],
      "outreach/press": [JO],
      "politicians/mailings": [JO],
      "politicians/correspondence": [],
    });
    // With Outreach no longer whole, the section's All counts for nothing, the part's still does, and both are kept.
    await account(JO, ["outreach/press", "outreach/events", "politicians/mailings"]);
    expect(await whoDealsWith()).toMatchObject({
      "outreach/events": [],
      "outreach/conferences": [],
      "outreach/press": [JO],
    });
    expect((await listStaffAccounts()).find(({ email }) => email === JO)?.dealsWith).toEqual([
      "politicians/mailings",
      "outreach/press",
    ]);
    // Saving the card leaves what it doesn't offer, the section, as it was.
    expect(await setDealsWith(JO, ["outreach/press", "outreach/events", "politicians/mailings"], JO)).toBe("changed");
    await account(JO, ["outreach"]);
    expect(await whoDealsWith()).toMatchObject({
      "outreach/events": [JO],
      "outreach/conferences": [JO],
      "politicians/mailings": [],
    });
    expect(await query("SELECT part FROM deals_with WHERE email = $1 ORDER BY part", [JO])).toEqual([
      { part: "outreach" },
      { part: "outreach/events" },
      { part: "outreach/press" },
      { part: "politicians/mailings" },
    ]);
  });

  it("refuses to leave a part with nobody dealing with it, changing nothing, till someone else does", async () => {
    await account(JO, ["supporters", "outreach"]);
    await account(SAM, ["supporters", "outreach"]);
    await setDealsWith(JO, ["supporters/campaigns", "outreach/press"], JO);
    // Dropping press alone leaves it with nobody, so campaigns stays as it was too.
    expect(await setDealsWith(JO, ["supporters/campaigns", "outreach/events"], JO)).toBe("last");
    expect((await whoDealsWith())["outreach/events"]).toEqual([]);
    expect(await logged()).toHaveLength(1);
    // Someone on All for the whole section counts as on All for press.
    await setDealsWith(SAM, ["outreach"], SAM);
    expect(await setDealsWith(JO, ["supporters/campaigns", "outreach/events"], JO)).toBe("changed");
    expect(await whoDealsWith()).toMatchObject({
      "supporters/campaigns": [JO],
      "outreach/events": [JO, SAM],
      "outreach/press": [SAM],
    });
  });

  it("says whether a change to someone's account, or its removal, would leave a part with nobody", async () => {
    await account(JO, ["supporters", "outreach/press"]);
    await account(SAM, ["outreach/press"]);
    await setDealsWith(JO, ["supporters/campaigns", "outreach/press"], JO);
    await setDealsWith(SAM, ["outreach/press"], SAM);
    const leaves = (email: string, change: Parameters<typeof leavesNobody>[1]) =>
      transaction(async (db) => {
        await lockDealers(db);
        return leavesNobody(email, change, db);
      });
    expect(await leaves(JO, { dealsWith: ["supporters/campaigns"] })).toBe(false);
    expect(await leaves(JO, { dealsWith: ["outreach/press"] })).toBe(true);
    // Losing Campaigns, by its tick, leaves it with nobody too; and so does the account's removal.
    expect(await leaves(JO, { permissions: ["outreach/press", "supporters/people"] })).toBe(true);
    expect(await leaves(JO, { permissions: ["supporters/campaigns"] })).toBe(false);
    expect(await leaves(JO, null)).toBe(true);
    expect(await leaves(SAM, null)).toBe(false);
    // Someone without an account leaves nothing.
    expect(await leaves("lee@pauseai.uk", null)).toBe(false);
  });

  it("doesn't deadlock with a page load, which updates the person's row as the change waits for its lock", async () => {
    await account(JO, ["supporters", "outreach"]);
    await account(SAM, ["supporters", "outreach"]);
    /** Whether a query is waiting for a lock: the change, once it has got as far as one. */
    const waiting = async () =>
      (await query<{ n: number }>("SELECT count(*)::int AS n FROM pg_locks WHERE NOT granted"))[0].n > 0;
    let change: Promise<unknown> | undefined;
    // Another request has updated someone's row, as each page load does who it sees, holding the table's lock
    // that comes with that till it's done; and then updates the person's own.
    await transaction(async (other) => {
      await query("UPDATE staff_permissions SET last_seen_at = now() WHERE email = $1", [SAM], other);
      change = setDealsWith(JO, ["outreach/press"], JO);
      await expect.poll(waiting).toBe(true);
      await query("UPDATE staff_permissions SET last_seen_at = now() WHERE email = $1", [JO], other);
    });
    expect(await change).toBe("changed");
  });

  it("says an account removed since is gone, and throws on what it isn't offered", async () => {
    expect(await setDealsWith(SAM, ["outreach/press"], ADMIN)).toBe("gone");
    await account(SAM, ["outreach/press", "admin/accounts"]);
    await expect(setDealsWith(SAM, ["admin/errors"], ADMIN)).rejects.toThrow("can't deal with admin/errors");
    // A section's All is offered only to someone who opens the whole section.
    await expect(setDealsWith(SAM, ["outreach"], ADMIN)).rejects.toThrow("can't deal with outreach");
    expect(await query("SELECT part FROM deals_with WHERE email = $1", [SAM])).toEqual([]);
  });

  it("emails every part by default, keeping a row for each asked not to be, in their order", async () => {
    await account(JO, []);
    expect(await notEmailedOf(JO)).toEqual([]);
    await setNotEmailed("Jo@PauseAI.uk", ["outreach/press", "politicians/mailings"]);
    expect(await notEmailedOf("JO@pauseai.uk")).toEqual(["politicians/mailings", "outreach/press"]);
    await setNotEmailed(JO, ["outreach/press", "outreach/events"]);
    expect(await query("SELECT email, part FROM not_emailed ORDER BY part")).toEqual([
      { email: JO, part: "outreach/events" },
      { email: JO, part: "outreach/press" },
    ]);
    await setNotEmailed(JO, []);
    expect(await notEmailedOf(JO)).toEqual([]);
  });

  it("sets what's emailed of the parts someone can open, keeping what they asked of the rest", async () => {
    await account(JO, ["outreach/press", "outreach/events"]);
    await setNotEmailed(JO, ["outreach/press", "admin/errors"]);
    expect(await setDealsWith(JO, [], JO, ["outreach/press"])).toBe("unchanged");
    expect(await notEmailedOf(JO)).toEqual(["outreach/events", "admin/errors"]);
  });

  it("gives someone's card what they can deal with, what they do, who else does, and what isn't emailed to them", async () => {
    await account(JO, ["outreach", "politicians/mailings", "admin/errors"]);
    await account(SAM, ["politicians", "outreach/press"]);
    await setDealsWith(JO, ["politicians/mailings", "outreach"], JO);
    await setDealsWith(SAM, ["politicians", "outreach/press"], SAM);
    await setNotEmailed(JO, ["outreach/press"]);
    // A choice whose tick has gone is kept, but isn't on the card.
    await query("INSERT INTO deals_with (email, part) VALUES ($1, 'supporters/campaigns')", [JO]);
    expect(await notificationChoices("Jo@pauseai.uk", ["outreach", "politicians/mailings", "admin/errors"])).toEqual({
      allowed: ["politicians/mailings", "outreach/events", "outreach/conferences", "outreach/press", "admin/errors"],
      sections: ["outreach"],
      dealsWith: ["politicians/mailings", "outreach"],
      others: {
        "supporters/campaigns": [],
        "supporters/broadcasts": [],
        "supporters/waiting-room": [],
        "politicians/mailings": [SAM],
        "politicians/correspondence": [SAM],
        "politicians/addresses-to-fix": [SAM],
        "outreach/events": [],
        "outreach/conferences": [],
        "outreach/press": [SAM],
        "admin/scheduled-jobs": [],
        "admin/errors": [],
      },
      notEmailed: ["outreach/press"],
    });
  });
});

describeWithDatabase("migration 0193_staff_tree", MAKES_DATABASES, () => {
  const db = useDatabaseUpTo("0192");

  it("moves each category's choices to the parts its notifications belong to, gives a part with nobody to the admins, and renames the pages seen", async () => {
    // The migrations' admin is on All for mailings, events, press and technical; Jo, with the supporters permission,
    // for campaigns and the waiting room; Sam, with none, for mailings and press. Nobody is on All for broadcasts.
    await query(
      `INSERT INTO staff_accounts (email, permissions, added_by) VALUES ($1, '{supporters}', 'x'), ($2, '{}', 'x')`,
      [JO, SAM],
    );
    await query(`DELETE FROM deals_with WHERE email <> $1`, [ADMIN]);
    await query(
      `INSERT INTO deals_with (email, category) VALUES ($1, 'campaigns'), ($1, 'waiting-room'), ($2, 'mailings'), ($2, 'press')`,
      [JO, SAM],
    );
    await query(`INSERT INTO not_emailed (email, category) VALUES ($1, 'campaigns'), ($2, 'press')`, [JO, SAM]);
    await query(`INSERT INTO staff_nav_seen (email, page) VALUES ($1, 'supporters'), ($1, 'waitingRoom')`, [JO]);
    expect(migrate(db.url, { appliedUpTo: "0192" })).toContain("0193_staff_tree");
    const rows = (table: string) =>
      query<{ email: string; part: string }>(`SELECT email, part FROM ${table} ORDER BY email, part`);
    expect(await rows("deals_with")).toEqual([
      // Nobody was on All for broadcasts, so the admin is now.
      { email: ADMIN, part: "admin/errors" },
      { email: ADMIN, part: "admin/scheduled-jobs" },
      { email: ADMIN, part: "outreach/conferences" },
      { email: ADMIN, part: "outreach/events" },
      { email: ADMIN, part: "outreach/press" },
      { email: ADMIN, part: "politicians/addresses-to-fix" },
      { email: ADMIN, part: "politicians/correspondence" },
      { email: ADMIN, part: "politicians/mailings" },
      { email: ADMIN, part: "supporters/broadcasts" },
      { email: JO, part: "politicians/addresses-to-fix" },
      { email: JO, part: "supporters/campaigns" },
      { email: JO, part: "supporters/waiting-room" },
      { email: SAM, part: "outreach/press" },
      { email: SAM, part: "politicians/addresses-to-fix" },
      { email: SAM, part: "politicians/mailings" },
    ]);
    expect(await rows("not_emailed")).toEqual([
      { email: JO, part: "politicians/addresses-to-fix" },
      { email: JO, part: "supporters/campaigns" },
      { email: SAM, part: "outreach/press" },
    ]);
    expect(await query("SELECT page FROM staff_nav_seen WHERE email = $1 ORDER BY page", [JO])).toEqual([
      { page: "supporters/people" },
      { page: "supporters/waiting-room" },
    ]);
  });
});

describeWithDatabase("migration 0194_staff_permissions", MAKES_DATABASES, () => {
  const db = useDatabaseUpTo("0193");

  it("gives each account the sections it could open, a new account's ticks to one with neither, and a part left with nobody to the admins", async () => {
    // Jo, with the supporters permission, is on All for campaigns; Sam, with neither, for events and press, which
    // only Sam is on All for. The migrations' admin is on All for every other part (0193).
    await query(
      `INSERT INTO staff_accounts (email, permissions, added_by) VALUES ($1, '{supporters}', 'x'), ($2, '{}', 'x')`,
      [JO, SAM],
    );
    await query("DELETE FROM deals_with WHERE part IN ('outreach/events', 'outreach/press')");
    await query(
      `INSERT INTO deals_with (email, part) VALUES ($1, 'supporters/campaigns'), ($2, 'outreach/events'), ($2, 'outreach/press')`,
      [JO, SAM],
    );
    expect(migrate(db.url, { appliedUpTo: "0193" })).toContain("0194_staff_permissions");
    // What each can open is PauseAI UK's since 0199_staff_permissions.
    expect(await query("SELECT email, permissions FROM staff_permissions ORDER BY email")).toEqual([
      { email: ADMIN, permissions: ["admin", "outreach", "politicians", "supporters"] },
      { email: JO, permissions: ["outreach", "politicians", "supporters"] },
      { email: SAM, permissions: ["outreach/press", "politicians/asks"] },
    ]);
    // Sam can still open Press, so stays the one on All for it; Events goes to the admin.
    expect(await query("SELECT email, part FROM deals_with WHERE part LIKE 'outreach/%' ORDER BY part, email")).toEqual(
      [
        { email: ADMIN, part: "outreach/conferences" },
        { email: ADMIN, part: "outreach/events" },
        { email: SAM, part: "outreach/events" },
        { email: SAM, part: "outreach/press" },
      ],
    );
  });
});
