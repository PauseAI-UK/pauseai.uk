// Parliament's members, both Houses, from its Members Data Platform, which
// gives each House's sitting members with their addresses in one answer
// (https://data.parliament.uk/membersdataplatform/, no key needed), and why
// a membership ended from its Members API (https://members-api.parliament.uk/).
// ./body-imports.server.ts asks for them, through Parliament's binding
// (lib/server/outside-services/parliament.server.ts).

import { z } from "zod";
import { BodyDefinition } from "./body-definition";
import { constituencyCountry } from "./constituencies";
import { listedEmails, photoAddress, type Ending, type OfficialMember } from "./import-changes";
import { BODY_PHOTO_HOSTS } from "./photo-hosts";
import { mpSalutation, mpTitled, peerSalutation, type Gender } from "./salutation";

const MEMBERS_API = "https://members-api.parliament.uk/api";
const MEMBERS_DATA = "https://data.parliament.uk/membersdataplatform/services/mnis/members/query";

/** A member's page on Parliament's site, which staff follow from theirs. */
export const parliamentProfile = (id: number) => `https://members.parliament.uk/member/${id}`;

/** Where each House's sitting members are listed, with their addresses: those on leave too, who are still members. */
export function parliamentMembersUrl(house: "Commons" | "Lords"): string {
  return `${MEMBERS_DATA}/house=${house}%7CMembership=current/Addresses/`;
}

/** A list, which the platform gives as its item alone when there's one. */
const listed = <T>(item: z.ZodType<T>) =>
  z.preprocess((given) => (given === undefined || Array.isArray(given) ? given : [given]), z.array(item));

const ADDRESS = z.object({
  "@Type_Id": z.string(),
  IsPreferred: z.string(),
  Address1: z.string().nullable(),
  /** None for an address that's a website. */
  Email: z.string().nullish(),
});
type Address = z.infer<typeof ADDRESS>;

const MEMBER = z.object({
  "@Member_Id": z.string(),
  DisplayAs: z.string(),
  ListAs: z.string(),
  Gender: z.string(),
  Party: z.object({ "#text": z.string() }),
  House: z.string(),
  MemberFrom: z.string(),
  /** Null for a member with no addresses, as some peers are. */
  Addresses: z.object({ Address: listed(ADDRESS) }).nullable(),
});

/** One House's members, as the platform answers (parliamentMembersUrl). */
const MEMBERS = z.object({ Members: z.object({ Member: listed(MEMBER) }) });

const GENDERS: Record<string, Gender> = { M: "male", F: "female" };

/** A member's emails, the one to write to first: the one they prefer, then their parliamentary office's. */
function emailsOf(addresses: Address[]): string[] {
  const rank = (a: Address) => (a.IsPreferred === "True" ? 0 : a["@Type_Id"] === "1" ? 1 : 2);
  return listedEmails([...addresses].sort((a, b) => rank(a) - rank(b)).map((a) => a.Email));
}

/** One House's members, from the platform's answer (parliamentMembersUrl). */
function parliamentMembers({ Members }: z.infer<typeof MEMBERS>): OfficialMember[] {
  return Members.Member.map((m) => {
    const commons = m.House === "Commons";
    const addresses = m.Addresses?.Address ?? [];
    const constituency = commons ? m.MemberFrom.trim() : null;
    const salutation = commons ? mpSalutation(m.ListAs, GENDERS[m.Gender]) : peerSalutation(m.DisplayAs);
    // A peer's displayed name is their title, so the salutation it makes is recorded as an MP's title is.
    const titled = commons ? mpTitled(m.ListAs) : salutation !== null;
    return {
      officialId: Number(m["@Member_Id"]),
      house: commons ? "commons" : "lords",
      name: m.DisplayAs.trim(),
      constituency,
      party: m.Party["#text"].trim(),
      country: (constituency && constituencyCountry(constituency)) || null,
      emails: emailsOf(addresses),
      websites: addresses.flatMap((a) => (/^https?:\/\//i.test(a.Address1 ?? "") ? [a.Address1!.trim()] : [])),
      salutation,
      ...(titled ? { titled: true as const } : {}),
      photo: photoAddress(parliamentPhoto(Number(m["@Member_Id"])), BODY_PHOTO_HOSTS.parliament),
    };
  });
}

/** Where the Members API says why someone's membership ended. */
export const memberUrl = (id: number) => `${MEMBERS_API}/Members/${id}`;

/** A member's photo, by their ID: the Members API's, which it has for each of them. */
const parliamentPhoto = (id: number) => `${memberUrl(id)}/Thumbnail`;

/** What the Members API says of a member (memberUrl): when and why their membership ended, null for one that hasn't. */
export const MEMBER_ENDING = z.object({
  value: z.object({
    latestHouseMembership: z.object({
      membershipEndDate: z.string().nullable(),
      membershipEndReason: z.string().nullable(),
    }),
  }),
});

/**
 * Why a membership ended, from the Members API's answer (memberUrl): died,
 * retired or otherwise left, with the day and Parliament's words.
 */
export function parliamentEnding(answer: z.infer<typeof MEMBER_ENDING>): Ending {
  const { membershipEndDate, membershipEndReason: reason } = answer.value.latestHouseMembership;
  return {
    status: /death|died/i.test(reason ?? "") ? "died" : /retire/i.test(reason ?? "") ? "retired" : "left_office",
    date: membershipEndDate?.slice(0, 10) ?? null,
    reason,
  };
}

/** Parliament: the Commons and the Lords, read from one list each. */
type HouseAnswer = z.infer<typeof MEMBERS>;

export class Parliament extends BodyDefinition<readonly [HouseAnswer, HouseAnswer]> {
  readonly body = "parliament";
  readonly job = "import-parliament";
  readonly lists = [
    { url: parliamentMembersUrl("Commons"), as: "json", shape: MEMBERS },
    { url: parliamentMembersUrl("Lords"), as: "json", shape: MEMBERS },
  ] as const;
  /** By the ID Parliament gives a member (P10428). */
  readonly wikidata = { property: "P10428", theyWorkForYouScheme: null };
  /** An MP's title is in Parliament's list name for them, with their gender beside it; a peer's is their displayed name. */
  readonly salutations = { titles: "in-name", genders: "listed" } as const;

  members(answers: readonly [HouseAnswer, HouseAnswer]): OfficialMember[] {
    return answers.flatMap(parliamentMembers);
  }

  profile({ officialId }: { officialId: number }): string {
    return parliamentProfile(officialId);
  }
}
