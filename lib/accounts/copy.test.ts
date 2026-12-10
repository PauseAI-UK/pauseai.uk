import { expect, it } from "vitest";
import { accountsCopy, staffDomainsInWords } from "./copy";

const copy = accountsCopy.accounts;

it("names an organisation's staff domain in a sentence, and several as a list still to be worded", () => {
  expect(staffDomainsInWords(["pauseai.uk"])).toBe("pauseai.uk");
  expect(staffDomainsInWords(["pauseai.uk"], "@")).toBe("@pauseai.uk");
  expect(staffDomainsInWords(["pauseai.uk", "aitreaty.now"], "@")).toBe("⁂ @pauseai.uk or @aitreaty.now");
  expect(copy.addTitle(["pauseai.uk"])).toBe("@pauseai.uk email address");
  expect(copy.notPauseai(["pauseai.uk"])).toBe("Only addresses @pauseai.uk can have an account.");
});

it("says what everyone else at a staff domain can open: the parts a new account does, or none", () => {
  expect(copy.everyone("pauseai.uk")).toBe("*@pauseai.uk");
  expect(copy.everyoneNote("pauseai.uk", ["Press", "Asks"])).toBe(
    "Anyone with a @pauseai.uk address can log in, and can then open Press and Asks.",
  );
  expect(copy.everyoneNote("pauseai.uk", ["Press"])).toContain("can then open Press.");
  expect(copy.everyoneNote("pauseai.uk", ["Press", "Asks", "Events"])).toContain("open Press, Asks and Events.");
  expect(copy.everyoneNote("pauseai.uk", [])).toMatch(/^⁂ Anyone with a @pauseai.uk address can log in/);
});
