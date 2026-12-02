import { expect, it } from "vitest";
import { query, transaction } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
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
    expect(await setDealsWith(JO, ["letters"], ADMIN)).toBe("changed");
    expect((await logged()).filter(({ details }) => (details as { email: string }).email === JO)).toEqual([
      { actor: JO, details: { email: JO, from: [], to: ["broadcasts", "press"] } },
      { actor: ADMIN, details: { email: JO, from: ["broadcasts", "press"], to: ["letters"] } },
    ]);
    expect((await listStaffAccounts()).map(({ email, dealsWith }) => [email, dealsWith])).toEqual([
      [JO, ["letters"]],
      [SAM, ["broadcasts", "press"]],
    ]);
    expect(await whoDealsWith()).toEqual({
      broadcasts: [SAM],
      supporters: [],
      letters: [JO],
      events: [],
      press: [SAM],
      technical: [],
    });
  });

  it("refuses to leave a category with nobody dealing with it, changing nothing, till someone else does", async () => {
    await saveStaffAccount(JO, ["supporters"], ADMIN);
    await saveStaffAccount(SAM, ["supporters"], ADMIN);
    await setDealsWith(JO, ["letters", "press"], JO);
    // Dropping press alone leaves it with nobody, so letters stays as it was too.
    expect(await setDealsWith(JO, ["letters", "events"], JO)).toBe("last");
    expect((await whoDealsWith()).events).toEqual([]);
    expect(await logged()).toHaveLength(1);
    await setDealsWith(SAM, ["press"], SAM);
    expect(await setDealsWith(JO, ["letters", "events"], JO)).toBe("changed");
    expect(await whoDealsWith()).toMatchObject({ letters: [JO], events: [JO], press: [SAM] });
  });

  it("says whether someone keeping only some of theirs would leave a category with nobody", async () => {
    await saveStaffAccount(JO, ["supporters"], ADMIN);
    await saveStaffAccount(SAM, [], ADMIN);
    await setDealsWith(JO, ["letters", "press"], JO);
    await setDealsWith(SAM, ["press"], SAM);
    const leaves = (email: string, keeps: string[]) =>
      transaction((db) => leavesNobody(email, (category) => keeps.includes(category), db));
    expect(await leaves(JO, ["letters"])).toBe(false);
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
    await saveStaffAccount(SAM, ["supporters"], ADMIN);
    await setDealsWith(JO, ["supporters", "letters", "technical"], JO);
    await setDealsWith(SAM, ["supporters", "letters"], SAM);
    // Supporters and letters both need the supporters permission.
    await saveStaffAccount(JO, ["admin"], ADMIN);
    expect(await whoDealsWith()).toMatchObject({ supporters: [SAM], letters: [SAM], technical: [JO] });
    // Losing nothing they deal with takes nothing, and logs nothing more.
    await saveStaffAccount(JO, ["admin", "supporters"], ADMIN);
    expect((await logged()).filter(({ details }) => (details as { email: string }).email === JO)).toEqual([
      expect.objectContaining({ details: { email: JO, from: [], to: ["supporters", "letters", "technical"] } }),
      {
        actor: ADMIN,
        details: { email: JO, from: ["supporters", "letters", "technical"], to: ["technical"] },
      },
    ]);
  });

  it("emails every category by default, keeping a row for each asked not to be, in their order", async () => {
    await saveStaffAccount(JO, [], ADMIN);
    expect(await notEmailedOf(JO)).toEqual([]);
    await setNotEmailed("Jo@PauseAI.uk", ["press", "letters"]);
    expect(await notEmailedOf("JO@pauseai.uk")).toEqual(["letters", "press"]);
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
    await setDealsWith(JO, ["letters"], JO);
    await setDealsWith(SAM, ["letters", "press"], SAM);
    await setNotEmailed(JO, ["press"]);
    expect(await notificationChoices("Jo@pauseai.uk", ["supporters"])).toEqual({
      allowed: ["broadcasts", "supporters", "letters", "events", "press"],
      dealsWith: ["letters"],
      others: { broadcasts: [], supporters: [], letters: [SAM], events: [], press: [SAM], technical: [] },
      notEmailed: ["press"],
    });
  });
});
