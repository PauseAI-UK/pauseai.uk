import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { expect, it } from "vitest";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "./organisations";
import { addressOf, staffNameOf } from "./organisation-names";

it("gives an organisation's address without its scheme", () => {
  expect(addressOf(PAUSEAI_UK_ORGANISATION)).toBe("pauseai.uk");
  expect(addressOf(ALLIANCE_ORGANISATION)).toBe(ALLIANCE_HOST);
});

it("names an organisation as its staff title does", () => {
  expect(staffNameOf(PAUSEAI_UK_ORGANISATION)).toBe("PauseAI");
  expect(staffNameOf(ALLIANCE_ORGANISATION)).toBe("March to Freeze AI");
});
