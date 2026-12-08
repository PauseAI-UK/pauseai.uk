import { expect, it } from "vitest";
import { query, transaction } from "@/lib/server/db.server";
import { migrate } from "@/scripts/db-migrate.mjs";
import { describeWithDatabase, MAKES_DATABASES, useDatabaseUpTo, useTestDatabase } from "@/tests/database";
import { listStaffAccounts, saveStaffAccount } from "./staff-accounts.server";
import {
  leavesNobody,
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

describeWithDatabase("who deals with what", () => {
  useTestDatabase();

  it("sets what someone deals with, in order, logging each change, and nothing when it's the same", async () => {
    await saveStaffAccount(JO, ["supporters"], ADMIN);
    await saveStaffAccount(SAM, ["supporters"], ADMIN);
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

  it("refuses to leave a part with nobody dealing with it, changing nothing, till someone else does", async () => {
    await saveStaffAccount(JO, ["supporters"], ADMIN);
    await saveStaffAccount(SAM, ["supporters"], ADMIN);
    await setDealsWith(JO, ["supporters/campaigns", "outreach/press"], JO);
    // Dropping press alone leaves it with nobody, so campaigns stays as it was too.
    expect(await setDealsWith(JO, ["supporters/campaigns", "outreach/events"], JO)).toBe("last");
    expect((await whoDealsWith())["outreach/events"]).toEqual([]);
    expect(await logged()).toHaveLength(1);
    await setDealsWith(SAM, ["outreach/press"], SAM);
    expect(await setDealsWith(JO, ["supporters/campaigns", "outreach/events"], JO)).toBe("changed");
    expect(await whoDealsWith()).toMatchObject({
      "supporters/campaigns": [JO],
      "outreach/events": [JO],
      "outreach/press": [SAM],
    });
  });

  it("says whether someone keeping only some of theirs would leave a part with nobody", async () => {
    await saveStaffAccount(JO, ["supporters"], ADMIN);
    await saveStaffAccount(SAM, [], ADMIN);
    await setDealsWith(JO, ["supporters/campaigns", "outreach/press"], JO);
    await setDealsWith(SAM, ["outreach/press"], SAM);
    const leaves = (email: string, keeps: string[]) =>
      transaction((db) => leavesNobody(email, (part) => keeps.includes(part), db));
    expect(await leaves(JO, ["supporters/campaigns"])).toBe(false);
    expect(await leaves(JO, ["outreach/press"])).toBe(true);
    expect(await leaves(SAM, [])).toBe(false);
    // Someone who deals with nothing leaves nothing.
    expect(await leaves("lee@pauseai.uk", [])).toBe(false);
  });

  it("says an account removed since is gone, and throws on a part its permissions don't allow", async () => {
    expect(await setDealsWith(SAM, ["outreach/press"], ADMIN)).toBe("gone");
    await saveStaffAccount(SAM, [], ADMIN);
    await expect(setDealsWith(SAM, ["admin/errors"], ADMIN)).rejects.toThrow("can't deal with admin/errors");
    expect(await whoDealsWith()).toMatchObject({ "admin/errors": [] });
  });

  it("takes away the parts a permission gave when it's lost, logging it, and nothing else", async () => {
    await saveStaffAccount(JO, ["supporters", "admin"], ADMIN);
    await saveStaffAccount(SAM, ["admin"], ADMIN);
    await setDealsWith(
      JO,
      ["supporters/waiting-room", "supporters/campaigns", "politicians/mailings", "admin/errors"],
      JO,
    );
    await setDealsWith(SAM, ["supporters/waiting-room", "supporters/campaigns", "admin/errors"], SAM);
    // The waiting room and campaigns both need the supporters permission, errors admin; mailings needs none.
    await saveStaffAccount(JO, [], ADMIN);
    expect(await whoDealsWith()).toMatchObject({
      "supporters/waiting-room": [SAM],
      "supporters/campaigns": [SAM],
      "politicians/mailings": [JO],
      "admin/errors": [SAM],
    });
    // Gaining what they don't deal with takes nothing, and logs nothing more.
    await saveStaffAccount(JO, ["supporters"], ADMIN);
    expect((await logged()).filter(({ details }) => (details as { email: string }).email === JO)).toEqual([
      expect.objectContaining({
        details: {
          email: JO,
          from: [],
          to: ["supporters/campaigns", "supporters/waiting-room", "politicians/mailings", "admin/errors"],
        },
      }),
      {
        actor: ADMIN,
        details: {
          email: JO,
          from: ["supporters/campaigns", "supporters/waiting-room", "politicians/mailings", "admin/errors"],
          to: ["politicians/mailings"],
        },
      },
    ]);
  });

  it("emails every part by default, keeping a row for each asked not to be, in their order", async () => {
    await saveStaffAccount(JO, [], ADMIN);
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

  it("gives someone's card what they can deal with, what they do, who else does, and what isn't emailed to them", async () => {
    await saveStaffAccount(JO, ["supporters"], ADMIN);
    await saveStaffAccount(SAM, ["supporters"], ADMIN);
    await setDealsWith(JO, ["politicians/mailings"], JO);
    await setDealsWith(SAM, ["politicians/mailings", "outreach/press"], SAM);
    await setNotEmailed(JO, ["outreach/press"]);
    expect(await notificationChoices("Jo@pauseai.uk", ["supporters"])).toEqual({
      allowed: [
        "supporters/campaigns",
        "supporters/broadcasts",
        "supporters/waiting-room",
        "politicians/mailings",
        "politicians/correspondence",
        "politicians/addresses-to-fix",
        "outreach/events",
        "outreach/conferences",
        "outreach/press",
        "admin/scheduled-jobs",
      ],
      dealsWith: ["politicians/mailings"],
      others: {
        "supporters/campaigns": [],
        "supporters/broadcasts": [],
        "supporters/waiting-room": [],
        "politicians/mailings": [SAM],
        "politicians/correspondence": [],
        "politicians/addresses-to-fix": [],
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
