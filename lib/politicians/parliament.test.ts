import { describe, expect, it } from "vitest";
import { PARLIAMENT_MEMBERS } from "@/lib/server/fixtures/politician-lists";
import { memberUrl, Parliament, parliamentEnding, parliamentMembersUrl, parliamentProfile } from "./parliament";

const parliament = new Parliament();
const [{ shape }] = parliament.lists;

/** The members in one House's answer, once it's of its shape. */
const parliamentMembers = (answer: unknown) => parliament.members([shape.parse(answer), { Members: { Member: [] } }]);

/** An MP as Parliament lists one, but for what `more` says. */
const mp = (more: object) => ({
  "@Member_Id": "1",
  DisplayAs: "Sam Example",
  ListAs: "Example, Sam",
  Gender: "",
  Party: { "#text": "" },
  House: "Commons",
  MemberFrom: "Nowhere",
  Addresses: null,
  ...more,
});
/** One of their addresses, but for what `more` says. */
const address = (more: object) => ({ "@Type_Id": "4", IsPreferred: "False", Address1: null, Email: null, ...more });

describe("parliamentMembers", () => {
  it("reads each MP: name, seat, party, nation, emails trimmed and lowercased, websites, salutation by rule, any title recorded", () => {
    const [dora, polly, mo] = parliamentMembers(PARLIAMENT_MEMBERS.Commons);
    expect(dora).toEqual({
      officialId: 90001,
      house: "commons",
      name: "Ms Dora Dummy",
      constituency: "Hackney North and Stoke Newington",
      party: "Labour",
      country: "england",
      emails: ["mp90001.office@parliament.uk"],
      websites: [],
      salutation: "Ms Dummy",
      titled: true,
      photo: "https://members-api.parliament.uk/api/Members/90001/Thumbnail",
    });
    expect(polly).toMatchObject({ websites: ["https://www.polly.example"], salutation: "Ms Placeholder" });
    expect(polly).not.toHaveProperty("titled");
    expect(mo).toMatchObject({ salutation: "Mx Example", titled: true });
  });

  it("records a peer's title, which their displayed name is, unless it has no rank the rule knows", () => {
    const [lord] = parliamentMembers(PARLIAMENT_MEMBERS.Lords);
    expect(lord).toMatchObject({ salutation: "Lord Seedling", titled: true });
    const [unknown] = parliamentMembers({
      Members: { Member: { ...PARLIAMENT_MEMBERS.Lords.Members.Member, DisplayAs: "Sam Example" } },
    });
    expect(unknown.salutation).toBeNull();
    expect(unknown).not.toHaveProperty("titled");
  });

  it("reads a Lord, alone in their House's answer, without a seat or nation", () => {
    expect(parliamentMembers(PARLIAMENT_MEMBERS.Lords)).toEqual([
      {
        officialId: 90101,
        house: "lords",
        name: "Lord Seedling of Example",
        constituency: null,
        party: "Crossbench",
        country: null,
        emails: ["contactholmember@parliament.uk"],
        websites: [],
        salutation: "Lord Seedling",
        titled: true,
        photo: "https://members-api.parliament.uk/api/Members/90101/Thumbnail",
      },
    ]);
  });

  it("puts the email a member prefers first, then their parliamentary office's, and drops what isn't an address", () => {
    const Address = [
      address({ Email: "constituency@example.org" }),
      address({ "@Type_Id": "1", Email: "office@parliament.uk" }),
      address({ IsPreferred: "True", Email: "Preferred@Example.org" }),
      address({ Email: "not an address" }),
      // A website's address has no email.
      { "@Type_Id": "6", IsPreferred: "False", Address1: "Not a link" },
    ];
    const [member] = parliamentMembers({ Members: { Member: mp({ Addresses: { Address } }) } });
    expect(member).toMatchObject({
      emails: ["preferred@example.org", "office@parliament.uk", "constituency@example.org"],
      websites: [],
      party: "",
      country: null,
      salutation: null,
    });
  });

  it("keeps only what's an email address", () => {
    const Address = ["n/a", "x@", "@", "a@senedd.wales; b@senedd.wales", " Sam@Parliament.uk "].map((Email) =>
      address({ "@Type_Id": "1", Email }),
    );
    const [member] = parliamentMembers({ Members: { Member: mp({ Addresses: { Address } }) } });
    expect(member.emails).toEqual(["sam@parliament.uk"]);
  });

  it("reads a member with no addresses, and refuses an answer with no members, or a field renamed", () => {
    const [member] = parliamentMembers({ Members: { Member: [mp({ House: "Lords" })] } });
    expect(member).toMatchObject({ emails: [], websites: [], constituency: null });
    expect(() => parliamentMembers({})).toThrow("Members");
    expect(() => parliamentMembers({ Members: { Member: [mp({ Party: undefined })] } })).toThrow("Party");
  });

  it("knows where each House's list is, a member's page, and where to ask why they left", () => {
    expect(parliamentMembersUrl("Lords")).toContain("/house=Lords%7CMembership=current/Addresses/");
    expect(parliamentProfile(8)).toBe("https://members.parliament.uk/member/8");
    expect(memberUrl(8)).toBe("https://members-api.parliament.uk/api/Members/8");
  });
});

describe("parliamentEnding", () => {
  const ending = (reason: string | null, date: string | null = "2026-10-01T00:00:00") =>
    parliamentEnding({ value: { latestHouseMembership: { membershipEndDate: date, membershipEndReason: reason } } });

  it("is died, retired or left, with the day and Parliament's words", () => {
    expect(ending("Death")).toEqual({ status: "died", date: "2026-10-01", reason: "Death" });
    expect(ending("Retirement")).toEqual({ status: "retired", date: "2026-10-01", reason: "Retirement" });
    expect(ending("Resignation (Chiltern)")).toMatchObject({ status: "left_office" });
  });

  it("is simply left, when Parliament doesn't say", () => {
    expect(ending(null, null)).toEqual({ status: "left_office", date: null, reason: null });
  });
});
