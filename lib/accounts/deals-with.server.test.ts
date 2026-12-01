import { expect, it } from "vitest";
import { query } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { listStaffAccounts, saveStaffAccount } from "./staff-accounts.server";
import {
  emailSettingsOf,
  myNotificationChoices,
  setDealsWith,
  setEmailSettings,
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
    expect(await setDealsWith(" Jo@PauseAI.uk ", ["press", "broadcasts"], JO)).toBe("changed");
    expect(await setDealsWith(JO, ["broadcasts", "press"], JO)).toBe("unchanged");
    expect(await setDealsWith(JO, ["letters"], ADMIN)).toBe("changed");
    expect(await logged()).toEqual([
      { actor: JO, details: { email: JO, from: [], to: ["broadcasts", "press"] } },
      { actor: ADMIN, details: { email: JO, from: ["broadcasts", "press"], to: ["letters"] } },
    ]);
    expect((await listStaffAccounts()).map(({ email, dealsWith }) => [email, dealsWith])).toEqual([[JO, ["letters"]]]);
  });

  it("says an account removed since is gone, and throws on a category its permissions don't allow", async () => {
    expect(await setDealsWith(SAM, ["press"], ADMIN)).toBe("gone");
    await saveStaffAccount(SAM, [], ADMIN);
    await expect(setDealsWith(SAM, ["technical"], ADMIN)).rejects.toThrow("can't deal with technical");
    expect(await whoDealsWith()).toMatchObject({ technical: [] });
  });

  it("takes away the categories a permission gave when it's lost, logging it, and nothing else", async () => {
    await saveStaffAccount(JO, ["supporters", "admin"], ADMIN);
    await setDealsWith(JO, ["supporters", "letters", "technical"], JO);
    await saveStaffAccount(JO, ["admin"], ADMIN);
    expect((await whoDealsWith()).supporters).toEqual([]);
    // Losing nothing they deal with takes nothing, and logs nothing more.
    await saveStaffAccount(JO, ["admin", "supporters"], ADMIN);
    expect(await logged()).toEqual([
      expect.objectContaining({ details: { email: JO, from: [], to: ["supporters", "letters", "technical"] } }),
      {
        actor: ADMIN,
        details: { email: JO, from: ["supporters", "letters", "technical"], to: ["letters", "technical"] },
      },
    ]);
  });

  it("emails theirs by default, keeping a row only for another choice", async () => {
    await saveStaffAccount(JO, [], ADMIN);
    expect(Object.values(await emailSettingsOf(JO))).toEqual(Array(6).fill("yours"));
    await setEmailSettings("Jo@PauseAI.uk", { letters: "everything", press: "nothing", events: "yours" });
    expect(await emailSettingsOf(JO)).toMatchObject({ letters: "everything", press: "nothing", events: "yours" });
    await setEmailSettings(JO, { letters: "yours", press: "everything" });
    expect(await query("SELECT category, by_email FROM notification_settings ORDER BY category")).toEqual([
      { category: "press", by_email: "everything" },
    ]);
  });

  it("gives your own page what you can deal with, what you do, who else does, and what's emailed to you", async () => {
    await saveStaffAccount(JO, [], ADMIN);
    await saveStaffAccount(SAM, [], ADMIN);
    await setDealsWith(JO, ["letters"], JO);
    await setDealsWith(SAM, ["letters", "press"], SAM);
    await setEmailSettings(JO, { press: "everything" });
    const choices = await myNotificationChoices("Jo@pauseai.uk", []);
    expect(choices).toMatchObject({
      categories: ["letters", "press", "events"],
      dealsWith: ["letters"],
      others: { letters: [SAM], press: [SAM], events: [] },
      settings: { press: "everything", letters: "yours" },
    });
  });
});
