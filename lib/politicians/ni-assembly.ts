// The Northern Ireland Assembly's members, from its open data
// (https://data.niassembly.gov.uk/members.asmx, no key needed): those
// sitting now, and their addresses, in two lists keyed by the member's
// PersonId. ./body-imports.server.ts asks for them, through the binding
// (lib/server/outside-services/devolved-bodies.server.ts).

import { z } from "zod";
import { BodyDefinition } from "./body-definition";
import { listedEmails, photoAddress, type OfficialMember } from "./import-changes";
import { BODY_PHOTO_HOSTS } from "./photo-hosts";
import { personalSalutation, READ_TITLE, type TitlePlace } from "./salutation";

const NI_ASSEMBLY_API = "https://data.niassembly.gov.uk/members.asmx";
const NI_MEMBERS_URL = `${NI_ASSEMBLY_API}/GetAllCurrentMembers_JSON`;
const NI_CONTACTS_URL = `${NI_ASSEMBLY_API}/GetAllMemberContactDetails_JSON`;

/** Where the Assembly's list has a member's title: its MemberPrefix. */
const TITLES = "own-field" satisfies TitlePlace;

/** A member's page on the Assembly's site, by their PersonId. */
export const mlaProfile = (id: number) => `https://aims.niassembly.gov.uk/mlas/details.aspx?per=${id}`;

/** One of the Assembly's lists, which nest their rows as AllMembersList.Member. */
const listOf = <T>(row: z.ZodType<T>) => z.object({ AllMembersList: z.object({ Member: z.array(row) }) });

const MEMBERS = listOf(
  z.object({
    PersonId: z.string(),
    MemberFirstName: z.string(),
    MemberLastName: z.string(),
    MemberPrefix: z.string().nullable(),
    PartyName: z.string(),
    ConstituencyName: z.string(),
    MemberImgUrl: z.string().nullable(),
  }),
);

/** The email's field is spelt so in the Assembly's data. */
const CONTACTS = listOf(z.object({ PersonId: z.string(), EmaiAddress: z.string().nullable() }));

type Answers = readonly [z.infer<typeof MEMBERS>, z.infer<typeof CONTACTS>];

/** The sitting members, from the members list and the contacts list. */
function niAssemblyMembers([members, contactsList]: Answers): OfficialMember[] {
  const contacts = contactsList.AllMembersList.Member;
  return members.AllMembersList.Member.map((m) => {
    const surname = m.MemberLastName.trim();
    const title = READ_TITLE[TITLES](m.MemberPrefix ?? "");
    return {
      officialId: Number(m.PersonId),
      house: "ni-assembly",
      name: `${m.MemberFirstName.trim()} ${surname}`,
      constituency: m.ConstituencyName.trim() || null,
      party: m.PartyName.trim(),
      country: "northern-ireland",
      emails: listedEmails(contacts.filter((c) => c.PersonId === m.PersonId).map((c) => c.EmaiAddress)),
      websites: [],
      photo: photoAddress(m.MemberImgUrl, BODY_PHOTO_HOSTS["ni-assembly"]),
      salutation: personalSalutation(
        { title: title ?? undefined, first: m.MemberFirstName.trim(), surname },
        undefined,
      ),
      // The Assembly records an MLA's title, as its Official Report uses it.
      ...(title ? { titled: true as const } : {}),
    };
  });
}

/** The Northern Ireland Assembly: its members, read from a list of them and one of their addresses. */
export class NiAssembly extends BodyDefinition<Answers> {
  readonly body = "ni-assembly";
  readonly job = "import-ni-assembly";
  readonly lists = [
    { url: NI_MEMBERS_URL, as: "json", shape: MEMBERS },
    { url: NI_CONTACTS_URL, as: "json", shape: CONTACTS },
  ] as const;
  /** By the ID the Assembly gives a member (P5870). */
  readonly wikidata = { property: "P5870", theyWorkForYouScheme: null };
  /** Its list records a member's title, in a field of its own, and no gender, for one it records none for. */
  readonly salutations = { titles: TITLES, genders: "wikidata" } as const;

  members(answers: Answers): OfficialMember[] {
    return niAssemblyMembers(answers);
  }

  profile({ officialId }: { officialId: number }): string {
    return mlaProfile(officialId);
  }
}
