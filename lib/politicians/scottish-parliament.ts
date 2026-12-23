// The Scottish Parliament's members, from its open data
// (https://data.parliament.scot/api/, no key needed): who sits now, from
// separate lists of members, their emails, websites, parties and seats, each
// keyed by the member's PersonID. ./body-imports.server.ts asks for them,
// through the binding (lib/server/outside-services/devolved-bodies.server.ts).

import { z } from "zod";
import { nameSlug } from "@/lib/server/outside-services/controlai-statement";
import { BodyDefinition } from "./body-definition";
import { listedEmails, photoAddress, type OfficialMember } from "./import-changes";
import { BODY_PHOTO_HOSTS } from "./photo-hosts";

const SCOTTISH_PARLIAMENT_API = "https://data.parliament.scot/api";

/** A member's page on the Scottish Parliament's site, by the name in it ("emma-roddick"). */
const MSP_PAGES = "https://www.parliament.scot/msps/current-and-previous-msps/";

/** A row that holds until a date, or has no end. */
const DATED = z.object({ PersonID: z.number(), ValidUntilDate: z.string().nullable() });
const PLACE = z.object({ ID: z.number(), Name: z.string() });

/** The lists an import reads, by their path under the API, each a list of rows. */
const LISTS = {
  members: z.array(
    z.object({
      PersonID: z.number(),
      ParliamentaryName: z.string(),
      PreferredName: z.string().nullable(),
      IsCurrent: z.boolean(),
      PhotoURL: z.string().nullable(),
    }),
  ),
  emailaddresses: z.array(z.object({ PersonID: z.number(), Address: z.string().nullable(), IsDefault: z.boolean() })),
  websites: z.array(z.object({ PersonID: z.number(), WebURL: z.string().nullable() })),
  memberparties: z.array(DATED.extend({ PartyID: z.number() })),
  parties: z.array(
    z.object({ ID: z.number(), PreferredName: z.string().nullable(), ActualName: z.string().nullable() }),
  ),
  MemberElectionConstituencyStatuses: z.array(DATED.extend({ ConstituencyID: z.number() })),
  constituencies: z.array(PLACE),
  MemberElectionregionStatuses: z.array(DATED.extend({ RegionID: z.number() })),
  regions: z.array(PLACE),
};
type Lists = { [List in keyof typeof LISTS]: z.infer<(typeof LISTS)[List]> };
type Member = Lists["members"][number];
type Dated = z.infer<typeof DATED>;

/** One of the lists, by its path. */
const listAt = <List extends keyof typeof LISTS>(path: List) => ({
  url: `${SCOTTISH_PARLIAMENT_API}/${path}`,
  as: "json" as const,
  shape: LISTS[path],
});

/** Whether a dated row holds now: it has no end, or ends later. */
const holds = (row: Dated, now: Date) => !row.ValidUntilDate || new Date(row.ValidUntilDate) > now;

/** "Constance, Angela" with a preferred name of "Angela": Angela Constance, and her surname. */
export function mspName(member: Pick<Member, "ParliamentaryName" | "PreferredName">): {
  name: string;
  surname: string;
} {
  const [surname, given = ""] = member.ParliamentaryName.split(/,\s*/);
  const first = member.PreferredName?.trim() || given.trim();
  return { name: [first, surname.trim()].filter(Boolean).join(" "), surname: surname.trim() };
}

/** The sitting members, from each list (LISTS), as of `now`. Salutations are made from their genders later. */
function scottishParliamentMembers(lists: Lists, now: Date): OfficialMember[] {
  const parties = new Map(lists.parties.map((p) => [p.ID, p]));
  const memberParties = lists.memberparties.filter((p) => holds(p, now));
  const constituencies = new Map(lists.constituencies.map((c) => [c.ID, c.Name]));
  const regions = new Map(lists.regions.map((r) => [r.ID, r.Name]));
  const constituencySeats = lists.MemberElectionConstituencyStatuses.filter((s) => holds(s, now));
  const regionSeats = lists.MemberElectionregionStatuses.filter((s) => holds(s, now));
  return lists.members
    .filter((m) => m.IsCurrent)
    .map((m) => {
      const party = parties.get(memberParties.find((p) => p.PersonID === m.PersonID)?.PartyID ?? -1);
      const theirs = (row: { PersonID: number }) => row.PersonID === m.PersonID;
      const constituency = constituencies.get(constituencySeats.find(theirs)?.ConstituencyID ?? -1);
      const region = regions.get(regionSeats.find(theirs)?.RegionID ?? -1);
      const theirEmails = lists.emailaddresses.filter(theirs).sort((a, b) => Number(b.IsDefault) - Number(a.IsDefault));
      return {
        officialId: m.PersonID,
        house: "scottish-parliament",
        name: mspName(m).name,
        surname: mspName(m).surname,
        constituency: constituency ?? region ?? null,
        party: (party?.PreferredName ?? party?.ActualName ?? "").trim(),
        country: "scotland",
        emails: listedEmails(theirEmails.map((e) => e.Address)),
        websites: lists.websites.filter(theirs).flatMap((w) => (w.WebURL?.trim() ? [w.WebURL.trim()] : [])),
        salutation: null,
        photo: photoAddress(m.PhotoURL, BODY_PHOTO_HOSTS["scottish-parliament"]),
      } satisfies OfficialMember;
    });
}

/** What the lists answer, in the order the import asks for them. */
type Answers = readonly [
  Lists["members"],
  Lists["emailaddresses"],
  Lists["websites"],
  Lists["memberparties"],
  Lists["parties"],
  Lists["MemberElectionConstituencyStatuses"],
  Lists["constituencies"],
  Lists["MemberElectionregionStatuses"],
  Lists["regions"],
];

/** The Scottish Parliament: its members, constituency and regional, in one house. */
export class ScottishParliament extends BodyDefinition<Answers> {
  readonly body = "scottish-parliament";
  readonly job = "import-scottish-parliament";
  readonly lists = [
    listAt("members"),
    listAt("emailaddresses"),
    listAt("websites"),
    listAt("memberparties"),
    listAt("parties"),
    listAt("MemberElectionConstituencyStatuses"),
    listAt("constituencies"),
    listAt("MemberElectionregionStatuses"),
    listAt("regions"),
  ] as const;
  /**
   * By TheyWorkForYou's ID for a member (P2171), as Wikidata doesn't keep
   * the ID the Scottish Parliament gives them.
   */
  readonly wikidata = { property: "P2171", theyWorkForYouScheme: "scotparl_id" };
  /** Its lists give neither a title nor a gender. */
  readonly salutations = { titles: null, genders: "wikidata" } as const;

  members(answers: Answers, now: Date): OfficialMember[] {
    const [
      members,
      emailaddresses,
      websites,
      memberparties,
      parties,
      MemberElectionConstituencyStatuses,
      constituencies,
      MemberElectionregionStatuses,
      regions,
    ] = answers;
    return scottishParliamentMembers(
      {
        members,
        emailaddresses,
        websites,
        memberparties,
        parties,
        MemberElectionConstituencyStatuses,
        constituencies,
        MemberElectionregionStatuses,
        regions,
      },
      now,
    );
  }

  /** By their name, as the Scottish Parliament's addresses are. */
  profile({ name }: { name: string }): string {
    return `${MSP_PAGES}${nameSlug(name)}`;
  }
}
