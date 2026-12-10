import { afterEach, expect, it, vi } from "vitest";
import { query } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { devLoginAccounts, NOBODY } from "./dev-login.server";
import { accountOnLogin, addStaffAccount, setPermissions } from "./staff-accounts.server";
import { accountsCopy } from "./copy";

afterEach(() => vi.unstubAllEnvs());

describeWithDatabase("devLoginAccounts", () => {
  useTestDatabase();

  it("lists each account with what it can open, then an address with none yet, in a fixture build; nothing anywhere else", async () => {
    await addStaffAccount("jo@pauseai.uk", "admin@pauseai.uk");
    await setPermissions("jo@pauseai.uk", ["admin", "supporters"], "admin@pauseai.uk");
    await addStaffAccount("samuel.whitlock@pauseai.uk", "admin@pauseai.uk");
    await query("UPDATE staff_permissions SET permissions = '{}' WHERE email = 'samuel.whitlock@pauseai.uk'");
    vi.stubEnv("DATA_FIXTURES", "1");
    vi.stubEnv("LETTERS_INBOX", "");
    expect(await devLoginAccounts()).toEqual([
      { email: "jo@pauseai.uk", role: undefined, permissions: ["admin", "supporters"] },
      { email: "samuel.whitlock@pauseai.uk", role: undefined, permissions: [] },
      { email: NOBODY, role: undefined },
    ]);
    // Once logged in, it's an account like the others.
    await accountOnLogin(NOBODY);
    expect((await devLoginAccounts())!.filter((choice) => choice.email === NOBODY)).toEqual([
      { email: NOBODY, role: undefined, permissions: ["outreach/press", "politicians/asks"] },
    ]);
    vi.stubEnv("DATA_FIXTURES", "");
    expect(await devLoginAccounts()).toBeUndefined();
  });

  it("offers the shared inboxes at pauseai.uk, saying which they are, with an account or not yet", async () => {
    vi.stubEnv("DATA_FIXTURES", "1");
    vi.stubEnv("LETTERS_INBOX", " Letters@pauseai.uk ");
    vi.stubEnv("POLICY_INBOX", "policy@pauseai.uk");
    await addStaffAccount("letters@pauseai.uk", "admin@pauseai.uk");
    await setPermissions("letters@pauseai.uk", ["supporters"], "admin@pauseai.uk");
    const copy = accountsCopy.devLogin;
    expect(await devLoginAccounts()).toEqual([
      { email: "letters@pauseai.uk", role: copy.lettersInbox, permissions: ["supporters"] },
      { email: "policy@pauseai.uk", role: copy.policyInbox },
      { email: NOBODY, role: undefined },
    ]);
    // One that isn't at pauseai.uk can't log in, so isn't offered.
    vi.stubEnv("POLICY_INBOX", "policy@example.org");
    vi.stubEnv("LETTERS_INBOX", "");
    expect((await devLoginAccounts())!.map((choice) => choice.email)).toEqual(["letters@pauseai.uk", NOBODY]);
  });
});
