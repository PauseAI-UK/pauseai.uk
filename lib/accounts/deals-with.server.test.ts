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
    expect(await setDealsWith(" Jo@PauseAI.uk ", ["press", "broadcasts"], JO)).toBe("changed");
    expect(await setDealsWith(JO, ["broadcasts", "press"], JO)).toBe("unchanged");
    await setDealsWith(SAM, ["broadcasts", "press"], SAM);
    expect(await setDealsWith(JO, ["campaigns"], ADMIN)).toBe("changed");
    expect((await logged()).filter(({ details }) => (details as { email: string }).email === JO)).toEqual([
      { actor: JO, details: { email: JO, from: [], to: ["broadcasts", "press"] } },
      { actor: ADMIN, details: { email: JO, from: ["broadcasts", "press"], to: ["campaigns"] } },
    ]);
    expect((await listStaffAccounts()).map(({ email, dealsWith }) => [email, dealsWith])).toEqual([
      [JO, ["campaigns"]],
      [SAM, ["broadcasts", "press"]],
    ]);
    expect(await whoDealsWith()).toEqual({
      broadcasts: [SAM],
      "waiting-room": [],
      campaigns: [JO],
      mailings: [],
      events: [],
      press: [SAM],
      technical: [],
    });
  });

  it("refuses to leave a category with nobody dealing with it, changing nothing, till someone else does", async () => {
    await saveStaffAccount(JO, ["supporters"], ADMIN);
    await saveStaffAccount(SAM, ["supporters"], ADMIN);
    await setDealsWith(JO, ["campaigns", "press"], JO);
    // Dropping press alone leaves it with nobody, so campaigns stays as it was too.
    expect(await setDealsWith(JO, ["campaigns", "events"], JO)).toBe("last");
    expect((await whoDealsWith()).events).toEqual([]);
    expect(await logged()).toHaveLength(1);
    await setDealsWith(SAM, ["press"], SAM);
    expect(await setDealsWith(JO, ["campaigns", "events"], JO)).toBe("changed");
    expect(await whoDealsWith()).toMatchObject({ campaigns: [JO], events: [JO], press: [SAM] });
  });

  it("says whether someone keeping only some of theirs would leave a category with nobody", async () => {
    await saveStaffAccount(JO, ["supporters"], ADMIN);
    await saveStaffAccount(SAM, [], ADMIN);
    await setDealsWith(JO, ["campaigns", "press"], JO);
    await setDealsWith(SAM, ["press"], SAM);
    const leaves = (email: string, keeps: string[]) =>
      transaction((db) => leavesNobody(email, (category) => keeps.includes(category), db));
    expect(await leaves(JO, ["campaigns"])).toBe(false);
    expect(await leaves(JO, ["press"])).toBe(true);
    expect(await leaves(SAM, [])).toBe(false);
    // Someone who deals with nothing leaves nothing.
    expect(await leaves("lee@pauseai.uk", [])).toBe(false);
  });

  it("says an account removed since is gone, and throws on a category its permissions don't allow", async () => {
    expect(await setDealsWith(SAM, ["press"], ADMIN)).toBe("gone");
    await saveStaffAccount(SAM, [], ADMIN);
    await expect(setDealsWith(SAM, ["technical"], ADMIN)).rejects.toThrow("can't deal with technical");
    expect(await whoDealsWith()).toMatchObject({ technical: [] });
  });

  it("takes away the categories a permission gave when it's lost, logging it, and nothing else", async () => {
    await saveStaffAccount(JO, ["supporters", "admin"], ADMIN);
    await saveStaffAccount(SAM, ["admin"], ADMIN);
    await setDealsWith(JO, ["waiting-room", "campaigns", "mailings", "technical"], JO);
    await setDealsWith(SAM, ["waiting-room", "campaigns", "technical"], SAM);
    // The waiting room and campaigns both need the supporters permission, technical admin; mailings needs none.
    await saveStaffAccount(JO, [], ADMIN);
    expect(await whoDealsWith()).toMatchObject({
      "waiting-room": [SAM],
      campaigns: [SAM],
      mailings: [JO],
      technical: [SAM],
    });
    // Gaining what they don't deal with takes nothing, and logs nothing more.
    await saveStaffAccount(JO, ["supporters"], ADMIN);
    expect((await logged()).filter(({ details }) => (details as { email: string }).email === JO)).toEqual([
      expect.objectContaining({
        details: { email: JO, from: [], to: ["campaigns", "waiting-room", "mailings", "technical"] },
      }),
      {
        actor: ADMIN,
        details: {
          email: JO,
          from: ["campaigns", "waiting-room", "mailings", "technical"],
          to: ["mailings"],
        },
      },
    ]);
  });

  it("emails every category by default, keeping a row for each asked not to be, in their order", async () => {
    await saveStaffAccount(JO, [], ADMIN);
    expect(await notEmailedOf(JO)).toEqual([]);
    await setNotEmailed("Jo@PauseAI.uk", ["press", "mailings"]);
    expect(await notEmailedOf("JO@pauseai.uk")).toEqual(["mailings", "press"]);
    await setNotEmailed(JO, ["press", "events"]);
    expect(await query("SELECT email, category FROM not_emailed ORDER BY category")).toEqual([
      { email: JO, category: "events" },
      { email: JO, category: "press" },
    ]);
    await setNotEmailed(JO, []);
    expect(await notEmailedOf(JO)).toEqual([]);
  });

  it("gives someone's card what they can deal with, what they do, who else does, and what isn't emailed to them", async () => {
    await saveStaffAccount(JO, ["supporters"], ADMIN);
    await saveStaffAccount(SAM, ["supporters"], ADMIN);
    await setDealsWith(JO, ["mailings"], JO);
    await setDealsWith(SAM, ["mailings", "press"], SAM);
    await setNotEmailed(JO, ["press"]);
    expect(await notificationChoices("Jo@pauseai.uk", ["supporters"])).toEqual({
      allowed: ["campaigns", "broadcasts", "waiting-room", "mailings", "events", "press"],
      dealsWith: ["mailings"],
      others: {
        broadcasts: [],
        "waiting-room": [],
        campaigns: [],
        mailings: [SAM],
        events: [],
        press: [SAM],
        technical: [],
      },
      notEmailed: ["press"],
    });
  });
});

describeWithDatabase("migration 0179_parts_of_the_site", MAKES_DATABASES, () => {
  const db = useDatabaseUpTo("0178");

  it("splits letters into mailings, and campaigns for those who can open it; makes supporters the waiting room; and keeps someone on All for each", async () => {
    // The migrations' admin is on All for letters, events, press and technical; Jo, with the supporters permission, for letters and
    // supporters; Sam, with none, for letters and press.
    await query(
      `INSERT INTO staff_accounts (email, permissions, added_by) VALUES ($1, '{supporters}', 'x'), ($2, '{}', 'x')`,
      [JO, SAM],
    );
    await query(
      `INSERT INTO deals_with (email, category) VALUES ($1, 'letters'), ($1, 'supporters'), ($2, 'letters'), ($2, 'press')`,
      [JO, SAM],
    );
    await query(`INSERT INTO not_emailed (email, category) VALUES ($1, 'letters'), ($1, 'supporters'), ($2, 'press')`, [
      JO,
      SAM,
    ]);
    expect(migrate(db.url, { appliedUpTo: "0178" })).toContain("0179_parts_of_the_site");
    const rows = (table: string) =>
      query<{ email: string; category: string }>(`SELECT email, category FROM ${table} ORDER BY email, category`);
    expect(await rows("deals_with")).toEqual([
      // Nobody could open broadcasts' pages but Jo, who wasn't on All for it, so Jo is now.
      { email: ADMIN, category: "events" },
      { email: ADMIN, category: "mailings" },
      { email: ADMIN, category: "press" },
      { email: ADMIN, category: "technical" },
      { email: JO, category: "broadcasts" },
      { email: JO, category: "campaigns" },
      { email: JO, category: "mailings" },
      { email: JO, category: "waiting-room" },
      { email: SAM, category: "mailings" },
      { email: SAM, category: "press" },
    ]);
    expect(await rows("not_emailed")).toEqual([
      { email: JO, category: "campaigns" },
      { email: JO, category: "mailings" },
      { email: JO, category: "waiting-room" },
      { email: SAM, category: "press" },
    ]);
  });
});
