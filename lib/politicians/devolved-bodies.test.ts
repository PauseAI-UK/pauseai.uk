import { describe, expect, it } from "vitest";
import { NI_ASSEMBLY, SCOTTISH_PARLIAMENT, SENEDD_MEMBERS } from "@/lib/server/fixtures/politician-lists";
import { mlaProfile, niAssemblyMembers } from "./ni-assembly";
import { mspName, scottishParliamentMembers, type ScottishParliamentLists } from "./scottish-parliament";
import { seneddMembers, seneddName } from "./senedd";

const NOW = new Date("2026-11-13T12:00:00Z");

/** What a list can have where an email goes that isn't one address. */
const NOT_ADDRESSES = ["n/a", "x@", "@", "a@senedd.wales; b@senedd.wales"];
const lists = (changes: Partial<ScottishParliamentLists> = {}) =>
  ({ ...SCOTTISH_PARLIAMENT, ...changes }) as ScottishParliamentLists;

describe("the Scottish Parliament's members", () => {
  it("are those sitting now, with their seat, party, emails and websites, and no salutation yet", () => {
    expect(scottishParliamentMembers(lists(), NOW)).toEqual([
      {
        officialId: 91001,
        house: "scottish-parliament",
        name: "Morag Example",
        surname: "Example",
        constituency: "Exampleshire North",
        party: "Example Party",
        country: "scotland",
        emails: ["morag.example.msp@parliament.example"],
        websites: ["https://www.parliament.scot/msps/current-and-previous-msps/morag-example"],
        salutation: null,
        photo: "https://scottishparliament.chorus-mk.thirdlight.com/file/24/Example91001/_Morag%20Example.jpg",
      },
    ]);
  });

  it("gives a regional member their region, and drops a party or seat that has ended", () => {
    const [morag] = scottishParliamentMembers(
      lists({
        MemberElectionConstituencyStatuses: [
          { PersonID: 91001, ConstituencyID: 1, ValidUntilDate: "2026-05-01T00:00:00" },
        ],
        MemberElectionregionStatuses: [{ PersonID: 91001, RegionID: 7, ValidUntilDate: null }],
        regions: [{ ID: 7, Name: "Example Region" }],
        memberparties: [{ PersonID: 91001, PartyID: 1, ValidUntilDate: "2026-05-01T00:00:00" }],
        websites: [
          { PersonID: 91001, WebURL: "  " },
          { PersonID: 91002, WebURL: "https://someone.else.example" },
        ],
        emailaddresses: [
          { PersonID: 91001, Address: "", IsDefault: false },
          { PersonID: 91001, Address: "second@parliament.scot", IsDefault: false },
          { PersonID: 91001, Address: "first@parliament.scot", IsDefault: true },
        ],
      }),
      NOW,
    );
    expect(morag).toMatchObject({
      constituency: "Example Region",
      party: "",
      emails: ["first@parliament.scot", "second@parliament.scot"],
      websites: [],
    });
  });

  it("has no seat for someone with none, and refuses a list that isn't one", () => {
    const [morag] = scottishParliamentMembers(lists({ MemberElectionConstituencyStatuses: [] }), NOW);
    expect(morag.constituency).toBeNull();
    expect(() => scottishParliamentMembers(lists({ members: {} }), NOW)).toThrow("members isn't a list");
  });

  it("keeps only what's an email address, trimmed and lowercased", () => {
    const [morag] = scottishParliamentMembers(
      lists({
        emailaddresses: [
          ...NOT_ADDRESSES.map((Address) => ({ PersonID: 91001, Address, IsDefault: true })),
          { PersonID: 91001, Address: " Morag.Example.msp@Parliament.scot ", IsDefault: false },
        ],
      }),
      NOW,
    );
    expect(morag.emails).toEqual(["morag.example.msp@parliament.scot"]);
  });

  it("keeps a photo only from a host the Scottish Parliament serves them from", () => {
    const [{ PhotoURL: _, ...member }] = SCOTTISH_PARLIAMENT.members as { PhotoURL?: string }[];
    const [morag] = scottishParliamentMembers(
      lists({ members: [{ ...member, PhotoURL: "https://elsewhere.example/morag.jpg" }] }),
      NOW,
    );
    expect(morag.photo).toBeUndefined();
  });

  it("writes a member's name first name first, preferring the name they go by", () => {
    expect(mspName({ ParliamentaryName: "Constance, Angela", PreferredName: null })).toEqual({
      name: "Angela Constance",
      surname: "Constance",
    });
    expect(mspName({ ParliamentaryName: "Harvie, Patrick", PreferredName: "Paddy" }).name).toBe("Paddy Harvie");
    expect(mspName({ ParliamentaryName: "Mononym" }).name).toBe("Mononym");
  });
});

describe("the Senedd's members", () => {
  it("are each constituency's members, without the letters after their names", () => {
    expect(seneddMembers(SENEDD_MEMBERS)).toEqual([
      {
        officialId: 92001,
        house: "senedd",
        name: "Gwen Example",
        constituency: "Exampleshire Valleys",
        party: "Example Party",
        country: "wales",
        emails: ["gwen.example-ms@senedd.wales"],
        websites: [],
        salutation: null,
        // The larger of the two it lists.
        photo: "https://business.senedd.wales/UserData/1/0/0/Info00092001/bigpic.jpg",
      },
    ]);
  });

  it("decodes the XML's entities, and has no email or seat where it gives none", () => {
    const [member] = seneddMembers(`<wards><ward><wardtitle></wardtitle><councillor><councillorid>1</councillorid>
      <fullusername>Siân O&#39;Brien &amp; Co &#x41; &lt;x&gt; &nbsp;AS</fullusername>
      <politicalpartytitle>Plaid Cymru</politicalpartytitle></councillor></ward></wards>`);
    expect(member).toMatchObject({ name: "Siân O'Brien & Co A <x> &nbsp;AS", constituency: null, emails: [] });
    expect(seneddName("Rhun ap Iorwerth AS")).toBe("Rhun ap Iorwerth");
    expect(() => seneddMembers("<html>Forbidden</html>")).toThrow("no constituencies");
  });

  it("keeps only what's an email address, and a photo only from the Senedd's own site", () => {
    const member = (email: string) =>
      `<ward><wardtitle>A</wardtitle><councillor><councillorid>1</councillorid><fullusername>Sam Example MS</fullusername>
        <workaddress><email>${email}</email></workaddress>
        <photobigurl>https://elsewhere.example/sam.jpg</photobigurl></councillor></ward>`;
    for (const listed of NOT_ADDRESSES) {
      expect(seneddMembers(`<wards>${member(listed)}</wards>`)[0].emails, listed).toEqual([]);
    }
    const [sam] = seneddMembers(`<wards>${member(" Sam.Example@Senedd.Wales ")}</wards>`);
    expect(sam.emails).toEqual(["sam.example@senedd.wales"]);
    expect(sam.photo).toBeUndefined();
  });
});

describe("the NI Assembly's members", () => {
  it("are those sitting now, with their emails and a salutation from the title it records", () => {
    expect(niAssemblyMembers(NI_ASSEMBLY.members, NI_ASSEMBLY.contacts)).toEqual([
      {
        officialId: 93001,
        house: "ni-assembly",
        name: "Aoife Example",
        constituency: "Example Glens",
        party: "Example Party",
        country: "northern-ireland",
        emails: ["aoife.example@mla.niassembly.gov.uk"],
        websites: [],
        salutation: "Ms Example",
        titled: true,
        // Secure, though it lists it as http.
        photo: "https://aims.niassembly.gov.uk/images/mla/93001_s.jpg",
      },
    ]);
  });

  it("has no salutation without a title, no party or seat where it gives none, and drops what isn't an address", () => {
    const [member] = niAssemblyMembers(
      { AllMembersList: { Member: [{ PersonId: "5", MemberFirstName: "Sam", MemberLastName: "Example" }] } },
      {
        AllMembersList: {
          Member: [
            { PersonId: "5", EmaiAddress: null },
            { PersonId: "5", EmaiAddress: "none" },
          ],
        },
      },
    );
    expect(member).toMatchObject({ salutation: null, party: "", constituency: null, emails: [] });
    expect(member).not.toHaveProperty("titled");
    expect(() => niAssemblyMembers({}, NI_ASSEMBLY.contacts)).toThrow("members has no members");
    expect(() => niAssemblyMembers(NI_ASSEMBLY.members, null)).toThrow("contacts has no members");
    expect(mlaProfile(93001)).toBe("https://aims.niassembly.gov.uk/mlas/details.aspx?per=93001");
  });

  it("keeps only what's an email address, and a photo only from the Assembly's own site", () => {
    const [sam] = niAssemblyMembers(
      {
        AllMembersList: {
          Member: [
            {
              PersonId: "5",
              MemberFirstName: "Sam",
              MemberLastName: "Example",
              MemberImgUrl: "http://elsewhere.example/sam.jpg",
            },
          ],
        },
      },
      {
        AllMembersList: {
          Member: [
            ...NOT_ADDRESSES.map((EmaiAddress) => ({ PersonId: "5", EmaiAddress })),
            { PersonId: "5", EmaiAddress: " Sam.Example@mla.niassembly.gov.uk " },
          ],
        },
      },
    );
    expect(sam.emails).toEqual(["sam.example@mla.niassembly.gov.uk"]);
    expect(sam.photo).toBeUndefined();
  });

  it("reads the title it records as a salutation does: no dot after it, as it's capitalised, Professor in full", () => {
    const titled = (MemberPrefix: string) =>
      niAssemblyMembers(
        {
          AllMembersList: {
            Member: [{ PersonId: "5", MemberFirstName: "Sam", MemberLastName: "Example", MemberPrefix }],
          },
        },
        { AllMembersList: { Member: [] } },
      )[0];
    expect(titled("Mr.")).toMatchObject({ salutation: "Mr Example", titled: true });
    expect(titled("sir")).toMatchObject({ salutation: "Sir Sam", titled: true });
    expect(titled("Prof")).toMatchObject({ salutation: "Professor Example", titled: true });
    expect(titled(" Dr ")).toMatchObject({ salutation: "Dr Example", titled: true });
    expect(titled("Mr.")).not.toHaveProperty("toCheck");
  });

  it("keeps a title it records that isn't one a salutation uses, as it's listed, for staff to check", () => {
    const titled = (MemberPrefix: string | null) =>
      niAssemblyMembers(
        {
          AllMembersList: {
            Member: [{ PersonId: "5", MemberFirstName: "Sam", MemberLastName: "Example", MemberPrefix }],
          },
        },
        { AllMembersList: { Member: [] } },
      )[0];
    expect(titled("Rev")).toMatchObject({ salutation: "Rev Example", toCheck: true });
    expect(titled(" Lord. ")).toMatchObject({ salutation: "Lord Example", toCheck: true });
    expect(titled("Cllr")).toMatchObject({ salutation: "Cllr Example", toCheck: true });
    // Not recorded as how they asked to be addressed, so it never replaces a salutation of ours.
    expect(titled("Rev")).not.toHaveProperty("titled");
    // With no title at all there's nothing to keep: their salutation is left to be made from their gender.
    for (const none of [null, "", "  ", "."]) {
      expect(titled(none)).toMatchObject({ salutation: null });
      expect(titled(none)).not.toHaveProperty("toCheck");
    }
  });
});
