// The Scottish Parliament's members, from its open data
// (https://data.parliament.scot/api/, no key needed): who sits now, from
// separate lists of members, their emails, websites, parties and seats, each
// keyed by the member's PersonID. ./body-imports.server.ts asks for them,
// through the binding (lib/server/outside-services/devolved-bodies.server.ts).

import { nameSlug } from "@/lib/server/outside-services/controlai-statement";
import { BodyDefinition, type BodyList } from "./body-definition";
import { listedEmails, photoAddress, type OfficialMember } from "./import-changes";
import { BODY_PHOTO_HOSTS } from "./photo-hosts";

const SCOTTISH_PARLIAMENT_API = "https://data.parliament.scot/api";

/** The lists an import reads, by their path under the API. */
const SCOTTISH_PARLIAMENT_LISTS = [
  "members",
  "emailaddresses",
  "websites",
  "memberparties",
  "parties",
  "MemberElectionConstituencyStatuses",
  "constituencies",
  "MemberElectionregionStatuses",
  "regions",
] as const;
export type ScottishParliamentLists = Record<(typeof SCOTTISH_PARLIAMENT_LISTS)[number], unknown>;

/** A member's page on the Scottish Parliament's site, by the name in it ("emma-roddick"). */
const MSP_PAGES = "https://www.parliament.scot/msps/current-and-previous-msps/";

type Member = {
  PersonID: number;
  ParliamentaryName: string;
  PreferredName?: string | null;
  IsCurrent: boolean;
  PhotoURL?: string | null;
};
type Email = { PersonID: number; Address?: string | null; IsDefault?: boolean };
type Website = { PersonID: number; WebURL?: string | null };
type Dated = { PersonID: number; ValidUntilDate?: string | null };
type MemberParty = Dated & { PartyID: number };
type Party = { ID: number; PreferredName?: string | null; ActualName?: string | null };
type Seat = Dated & { ConstituencyID?: number; RegionID?: number };
type Place = { ID: number; Name: string };

const rows = <T>(data: unknown, name: string): T[] => {
  if (!Array.isArray(data)) throw new Error(`The Scottish Parliament's ${name} isn't a list`);
  return data as T[];
};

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

/** The sitting members, from each list (SCOTTISH_PARLIAMENT_LISTS), as of `now`. Salutations are made from their genders later. */
export function scottishParliamentMembers(lists: Readonly<Record<string, unknown>>, now: Date): OfficialMember[] {
  const emails = rows<Email>(lists.emailaddresses, "emailaddresses");
  const websites = rows<Website>(lists.websites, "websites");
  const parties = new Map(rows<Party>(lists.parties, "parties").map((p) => [p.ID, p]));
  const memberParties = rows<MemberParty>(lists.memberparties, "memberparties").filter((p) => holds(p, now));
  const constituencies = new Map(rows<Place>(lists.constituencies, "constituencies").map((c) => [c.ID, c.Name]));
  const regions = new Map(rows<Place>(lists.regions, "regions").map((r) => [r.ID, r.Name]));
  const seats = [
    ...rows<Seat>(lists.MemberElectionConstituencyStatuses, "constituency seats"),
    ...rows<Seat>(lists.MemberElectionregionStatuses, "region seats"),
  ].filter((s) => holds(s, now));
  return rows<Member>(lists.members, "members")
    .filter((m) => m.IsCurrent)
    .map((m) => {
      const party = parties.get(memberParties.find((p) => p.PersonID === m.PersonID)?.PartyID ?? -1);
      const seat = seats.find((s) => s.PersonID === m.PersonID);
      const theirEmails = emails
        .filter((e) => e.PersonID === m.PersonID)
        .sort((a, b) => Number(Boolean(b.IsDefault)) - Number(Boolean(a.IsDefault)));
      return {
        officialId: m.PersonID,
        house: "scottish-parliament",
        name: mspName(m).name,
        surname: mspName(m).surname,
        constituency:
          (seat?.ConstituencyID !== undefined
            ? constituencies.get(seat.ConstituencyID)
            : regions.get(seat?.RegionID ?? -1)) ?? null,
        party: (party?.PreferredName ?? party?.ActualName ?? "").trim(),
        country: "scotland",
        emails: listedEmails(theirEmails.map((e) => e.Address)),
        websites: websites.flatMap((w) => (w.PersonID === m.PersonID && w.WebURL?.trim() ? [w.WebURL.trim()] : [])),
        salutation: null,
        photo: photoAddress(m.PhotoURL, BODY_PHOTO_HOSTS["scottish-parliament"]),
      } satisfies OfficialMember;
    });
}

/** The Scottish Parliament: its members, constituency and regional, in one house. */
export class ScottishParliament extends BodyDefinition {
  readonly body = "scottish-parliament";
  readonly job = "import-scottish-parliament";
  readonly lists: readonly BodyList[] = SCOTTISH_PARLIAMENT_LISTS.map((list) => ({
    url: `${SCOTTISH_PARLIAMENT_API}/${list}`,
    as: "json",
  }));
  /**
   * By TheyWorkForYou's ID for a member (P2171), as Wikidata doesn't keep
   * the ID the Scottish Parliament gives them.
   */
  readonly wikidata = { property: "P2171", theyWorkForYouScheme: "scotparl_id" };
  /** Its lists give neither a title nor a gender. */
  readonly salutations = { titles: "none", genders: "wikidata" } as const;

  members(answers: readonly unknown[], now: Date): OfficialMember[] {
    return scottishParliamentMembers(
      Object.fromEntries(SCOTTISH_PARLIAMENT_LISTS.map((list, i) => [list, answers[i]])),
      now,
    );
  }

  /** By their name, as the Scottish Parliament's addresses are. */
  profile({ name }: { name: string }): string {
    return `${MSP_PAGES}${nameSlug(name)}`;
  }
}
