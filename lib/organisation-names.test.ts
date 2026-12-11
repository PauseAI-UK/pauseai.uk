import { expect, it } from "vitest";
import { PAUSEAI_UK_ORGANISATION, TREATY_ORGANISATION } from "./organisations";
import { addressOf, staffNameOf } from "./organisation-names";

it("gives an organisation's address without its scheme", () => {
  expect(addressOf(PAUSEAI_UK_ORGANISATION)).toBe("pauseai.uk");
  expect(addressOf(TREATY_ORGANISATION)).toBe("aitreaty.now");
});

it("names an organisation as its staff title does in words, else by its own name", () => {
  expect(staffNameOf(PAUSEAI_UK_ORGANISATION)).toBe("PauseAI");
  expect(staffNameOf(TREATY_ORGANISATION)).toBe("AI Treaty Now");
});
