// The Senedd's members, from its ModernGov web service
// (GetCouncillorsByWard, XML, no key needed): each of its constituencies
// with the members it elected, their party, email and terms of office. It
// lists only the current term. ./body-imports.server.ts asks for them,
// through the binding (lib/server/outside-services/devolved-bodies.server.ts),
// with a User-Agent of our own, as the Senedd refuses some others.

import { HOUSE_DEFINITIONS } from "@/lib/politician-houses";
import { withoutLetters } from "@/lib/politician-names";
import { BodyDefinition, type BodyList } from "./body-definition";
import { listedEmails, photoAddress, type OfficialMember } from "./import-changes";
import { BODY_PHOTO_HOSTS } from "./photo-hosts";

/** The Senedd's ModernGov site, which has its web service and its members' pages. */
const SENEDD_BUSINESS = "business.senedd.wales";

const SENEDD_MEMBERS_URL = `https://${SENEDD_BUSINESS}/mgwebservice.asmx/GetCouncillorsByWard`;

/** A member's page on the Senedd's ModernGov site, by the ID it gives them. */
const seneddProfile = (id: number) => `https://${SENEDD_BUSINESS}/mgUserInfo.aspx?UID=${id}`;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** Text from XML, its entities decoded and its spacing trimmed. */
function text(xml: string): string {
  return xml
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, entity: string) =>
      entity.startsWith("#x")
        ? String.fromCodePoint(parseInt(entity.slice(2), 16))
        : entity.startsWith("#")
          ? String.fromCodePoint(Number(entity.slice(1)))
          : (ENTITIES[entity.toLowerCase()] ?? whole),
    )
    .trim();
}

/** Each element named `tag` in `xml`, as its inner XML. */
const elements = (xml: string, tag: string) =>
  [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g"))].map((m) => m[1]);

/** The text of the first element named `tag` in `xml`, or "". */
const field = (xml: string, tag: string) => text(elements(xml, tag)[0] ?? "");

/** "Steve Bayliss MS" or "… AS", as the Senedd lists a member: their name without the letters after it, its house's. */
export const seneddName = (listed: string) => withoutLetters(listed, HOUSE_DEFINITIONS.senedd.letters);

/** The sitting members, from the web service's XML. Salutations are made from their genders later. */
export function seneddMembers(xml: string): OfficialMember[] {
  const wards = elements(xml, "ward");
  if (wards.length === 0) throw new Error("The Senedd's members list has no constituencies");
  return wards.flatMap((ward) => {
    const constituency = field(ward, "wardtitle") || null;
    return elements(ward, "councillor").map((member) => ({
      officialId: Number(field(member, "councillorid")),
      house: "senedd" as const,
      name: seneddName(field(member, "fullusername")),
      constituency,
      party: field(member, "politicalpartytitle"),
      country: "wales" as const,
      emails: listedEmails([field(member, "email")]),
      websites: [],
      salutation: null,
      photo: photoAddress(field(member, "photobigurl"), BODY_PHOTO_HOSTS.senedd),
    }));
  });
}

/** The Senedd: its members, read from one list of them by constituency. */
export class Senedd extends BodyDefinition {
  readonly body = "senedd";
  readonly job = "import-senedd";
  readonly lists: readonly BodyList[] = [{ url: SENEDD_MEMBERS_URL, as: "xml" }];
  /** By the ID the Senedd gives a member (P4651). */
  readonly wikidata = { property: "P4651", theyWorkForYouScheme: null };
  /** Its list gives neither a title nor a gender. */
  readonly salutations = { titles: "none", genders: "wikidata" } as const;

  members([xml]: readonly unknown[]): OfficialMember[] {
    return seneddMembers(String(xml));
  }

  profile({ officialId }: { officialId: number }): string {
    return seneddProfile(officialId);
  }
}
