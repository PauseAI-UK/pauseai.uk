import { describe, expect, it } from "vitest";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { ruleOwner } from "./owners";

const uk = PAUSEAI_UK_ORGANISATION.events;

describe("ruleOwner", () => {
  it("gives an event in a rule's place, by its city or a tag in any case, to the rule's owner, and any other to the default owner", () => {
    expect(ruleOwner({ city: "Oxford", tags: [] }, uk)).toBe("sean@pauseai.uk");
    expect(ruleOwner({ city: null, tags: ["Big events", "oxford"] }, uk)).toBe("sean@pauseai.uk");
    expect(ruleOwner({ city: "London", tags: ["London"] }, uk)).toBe("joseph@pauseai.uk");
    expect(ruleOwner({ city: null, tags: [] }, uk)).toBe("joseph@pauseai.uk");
  });

  it("follows the organisation's own rules: Safe AI Alliance US has none, so an event in Oxford is its default owner's", () => {
    expect(ruleOwner({ city: "Oxford", tags: [] }, ALLIANCE_ORGANISATION.events)).toBe(
      ALLIANCE_ORGANISATION.events.owners.default,
    );
  });
});
