import type { Shape } from "@/lib/server/outside-services/outside-failure.server";
import type { PoliticianImportJob } from "@/lib/import-runs";
import { housesOf, type Body, type House } from "@/lib/politician-houses";
import type { OfficialMember } from "./import-changes";
import { BODY_PHOTO_HOSTS } from "./photo-hosts";
import type { TitlePlace } from "./salutation";

// What a body is, beyond its name and its houses (lib/politician-houses.ts):
// the bodies' contract (docs/code-rules.md, "Kinds of a thing"), a
// class each body extends in its own file, which has to say every part, as
// none has a default. Its houses and its photo hosts are said elsewhere
// for every body, and read here. ./bodies.ts holds the four, by name, and
// ./body-imports.server.ts each one's own steps of its import, which only
// the server runs.

/**
 * One of the lists a body publishes: where it is, whether it answers JSON or
 * XML, and the shape of its answer, which for XML is its text.
 */
export type BodyList<Answer = unknown> = { url: string; as: "json" | "xml"; shape: Shape<Answer> };

/** A body, whose lists answer with `Answers`, in their order. */
export abstract class BodyDefinition<Answers extends readonly unknown[] = readonly unknown[]> {
  /** Which body this is. */
  abstract readonly body: Body;

  /** Its import's job in the import log. */
  abstract readonly job: PoliticianImportJob;

  /** The lists its import reads, each asked of its own site (BODY_IMPORTS' `answer`). */
  abstract readonly lists: { readonly [Each in keyof Answers]: BodyList<Answers[Each]> };

  /**
   * Its sitting members as of `now`, from what each of `lists` answered,
   * in their order: JSON of its shape, XML as text.
   */
  abstract members(answers: Answers, now: Date): OfficialMember[];

  /** A member's page on its site, which staff follow from theirs: by the ID it gives them, or by their name. */
  abstract profile(member: { officialId: number; name: string }): string;

  /**
   * How Wikidata finds its members: its property for the ID they're found
   * by. That's the ID the body gives them, where `theyWorkForYouScheme` is
   * null. Otherwise it's TheyWorkForYou's ID for them, which its people
   * data gives beside the body's, under that scheme (./wikidata.ts).
   */
  abstract readonly wikidata: { property: string; theyWorkForYouScheme: string | null };

  /**
   * What a member's salutation is made from (./salutation.ts): where its
   * list has the title they're addressed by, which is how one is read
   * (READ_TITLE), or null if it records none; and where the gender of one
   * with no title comes from, its list or Wikidata.
   */
  abstract readonly salutations: { titles: TitlePlace | null; genders: "listed" | "wikidata" };

  /** Its houses, which each say they're its own (HOUSE_DEFINITIONS). */
  get houses(): House[] {
    return housesOf(this.body);
  }

  /**
   * The hosts it serves its members' photos from, which next.config.ts
   * reads too, so they're kept where it can (BODY_PHOTO_HOSTS in
   * ./photo-hosts.ts), every body having to say its own. A member's photo
   * is kept only from one of them (photoAddress in ./import-changes.ts),
   * and they're the hosts a page may show a photo from.
   */
  get photoHosts(): readonly string[] {
    return BODY_PHOTO_HOSTS[this.body];
  }
}
