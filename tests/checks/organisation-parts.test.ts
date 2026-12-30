import { describe, expect, it } from "vitest";
import { hasPart, ORGANISATIONS, type Organisation } from "@/lib/organisations";
import { STAFF_PARTS, type StaffPartId } from "@/lib/staff-sections";
import { WITH_BROADCASTS } from "@/tests/organisations";

// An organisation given a part of the staff pages has the parts it needs
// (lib/organisations.ts): those its pages link to whatever else the
// organisation has, and those that show what it makes. Without one, a link
// leads to a page that isn't there, or staff can't see or undo what the part
// did, and nothing else says so.

/**
 * What each part needs. A link that shows only for what another part makes,
 * as a supporter's page links to their letters, is that other part's need,
 * if anyone's.
 */
const NEEDS: Record<StaffPartId, StaffPartId[]> = {
  "supporters/people": [],
  "supporters/campaigns": [
    "supporters/people",
    "supporters/blocked-addresses",
    "politicians/people",
    "politicians/asks",
  ],
  // A copy that bounces, or is marked as spam, blocks its address.
  "supporters/broadcasts": ["supporters/people", "supporters/blocked-addresses"],
  "supporters/blocked-addresses": ["supporters/people"],
  "supporters/import-sign-ups": ["supporters/people"],
  "supporters/waiting-room": ["supporters/people"],
  "politicians/people": [],
  "politicians/asks": ["politicians/people"],
  "politicians/mailings": ["politicians/people", "politicians/asks", "politicians/addresses-to-fix"],
  "politicians/correspondence": ["politicians/people"],
  "politicians/addresses-to-fix": ["politicians/people"],
  "outreach/events": ["supporters/people"],
  "outreach/conferences": ["supporters/people"],
  "outreach/press": [],
  // Admin's pages link only to what other parts made, or leave out a link to a part that isn't there.
  "admin/scheduled-jobs": [],
  "admin/sent-emails": [],
  "admin/audit-log": [],
  "admin/errors": [],
  "admin/keys": [],
  "admin/accounts": [],
};

/** Each part `organisation` has without one it needs, in words. */
const lacking = (organisation: Organisation) =>
  STAFF_PARTS.filter((part) => hasPart(organisation, part)).flatMap((part) =>
    NEEDS[part]
      .filter((need) => !hasPart(organisation, need))
      .map((need) => `${organisation.name} has ${part} without ${need}`),
  );

describe("an organisation's parts", () => {
  it("each come with the parts they need", () => {
    expect(ORGANISATIONS.flatMap(lacking)).toEqual([]);
  });

  it("are refused without one, saying which", () => {
    const parts: StaffPartId[] = ["supporters/people", "supporters/broadcasts"];
    expect(lacking({ ...WITH_BROADCASTS, parts })).toEqual([
      "March to Freeze AI has supporters/broadcasts without supporters/blocked-addresses",
    ]);
  });
});
