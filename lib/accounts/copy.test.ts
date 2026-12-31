import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { expect, it } from "vitest";
import { accountsCopy, staffDomainsInWords } from "./copy";

const copy = accountsCopy.accounts;

it("names an organisation's staff domain in a sentence, or several", () => {
  expect(staffDomainsInWords(["pauseai.uk"])).toBe("pauseai.uk");
  expect(staffDomainsInWords(["pauseai.uk"], "@")).toBe("@pauseai.uk");
  expect(staffDomainsInWords(["pauseai.uk", ALLIANCE_HOST], "@")).toBe(`@pauseai.uk or @${ALLIANCE_HOST}`);
  expect(copy.addTitle(["pauseai.uk"])).toBe("@pauseai.uk email address");
  expect(copy.notPauseai(["pauseai.uk"])).toBe("Only addresses @pauseai.uk can have an account.");
});

it("says everyone else at the staff domains can log in, and sees nothing private", () => {
  expect(copy.everyone(["pauseai.uk"])).toBe("*@pauseai.uk");
  expect(copy.everyone(["pauseai.uk", ALLIANCE_HOST])).toBe(`*@pauseai.uk, *@${ALLIANCE_HOST}`);
  expect(copy.everyoneNote(["pauseai.uk"])).toBe(
    "Anyone with a @pauseai.uk address can log in, and can see only general pages by default.",
  );
  expect(copy.everyoneNote(["pauseai.uk", ALLIANCE_HOST])).toContain(`a @pauseai.uk or @${ALLIANCE_HOST} address`);
});
