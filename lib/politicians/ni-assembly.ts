// The Northern Ireland Assembly's members, from its open data
// (https://data.niassembly.gov.uk/members.asmx, no key needed): those
// sitting now, and their addresses, in two lists keyed by the member's
// PersonId. ./body-imports.server.ts asks for them, through the binding
// (lib/server/outside-services/devolved-bodies.server.ts).

import { BodyDefinition, type BodyList } from "./body-definition";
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

type Member = {
  PersonId: string;
  MemberFirstName: string;
  MemberLastName: string;
  MemberPrefix?: string | null;
  PartyName?: string | null;
  ConstituencyName?: string | null;
  MemberImgUrl?: string | null;
};

/** The field is spelt so in the Assembly's data. */
type Contact = { PersonId: string; EmaiAddress?: string | null };

/** The rows of one of the Assembly's lists, which nest them as AllMembersList.Member. */
function membersOf<T>(data: unknown, name: string): T[] {
  const rows = (data as { AllMembersList?: { Member?: T[] } } | null)?.AllMembersList?.Member;
  if (!Array.isArray(rows)) throw new Error(`The NI Assembly's ${name} has no members`);
  return rows;
}

/** The sitting members, from the members list and the contacts list. */
export function niAssemblyMembers(membersData: unknown, contactsData: unknown): OfficialMember[] {
  const contacts = membersOf<Contact>(contactsData, "contacts");
  return membersOf<Member>(membersData, "members").map((m) => {
    const surname = m.MemberLastName.trim();
    const title = READ_TITLE[TITLES](m.MemberPrefix ?? "");
    return {
      officialId: Number(m.PersonId),
      house: "ni-assembly",
      name: `${m.MemberFirstName.trim()} ${surname}`,
      constituency: m.ConstituencyName?.trim() || null,
      party: m.PartyName?.trim() ?? "",
      country: "northern-ireland",
      emails: listedEmails(contacts.filter((c) => c.PersonId === m.PersonId).map((c) => c.EmaiAddress)),
      websites: [],
      photo: photoAddress(m.MemberImgUrl, BODY_PHOTO_HOSTS["ni-assembly"]),
      salutation: personalSalutation({ title: title?.title, first: m.MemberFirstName.trim(), surname }, undefined),
      // The Assembly records an MLA's title, as its Official Report uses it. One a salutation doesn't use is kept
      // as it's listed, for staff to check, and isn't taken as how they asked to be addressed.
      ...(title?.known ? { titled: true as const } : {}),
      ...(title && !title.known ? { toCheck: true as const } : {}),
    };
  });
}

/** The Northern Ireland Assembly: its members, read from a list of them and one of their addresses. */
export class NiAssembly extends BodyDefinition {
  readonly body = "ni-assembly";
  readonly job = "import-ni-assembly";
  readonly lists: readonly BodyList[] = [
    { url: NI_MEMBERS_URL, as: "json" },
    { url: NI_CONTACTS_URL, as: "json" },
  ];
  /** By the ID the Assembly gives a member (P5870). */
  readonly wikidata = { property: "P5870", theyWorkForYouScheme: null };
  /** Its list records a member's title, in a field of its own, and no gender, for one it records none for. */
  readonly salutations = { titles: TITLES, genders: "wikidata" } as const;

  members([members, contacts]: readonly unknown[]): OfficialMember[] {
    return niAssemblyMembers(members, contacts);
  }

  profile({ officialId }: { officialId: number }): string {
    return mlaProfile(officialId);
  }
}
