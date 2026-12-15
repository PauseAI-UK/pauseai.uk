import { expect, it } from "vitest";
import { channelOf, CONSENTS, consentKey } from "@/lib/supporters/contact-permissions";
import { queryAsOwner } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";

// The consent views write out which ways each topic goes by, as SQL can't
// read TOPIC_WAYS (lib/supporters/contact-permissions.ts): a topic and a way
// as literals, a topic with a list of ways, or a VALUES list of topics or of
// topic-by-way pairs. Each is read from the views' definitions here and
// compared with CONSENTS, so a way taken from a topic, or a topic or way
// added, fails here rather than as an answer for a consent there isn't, or
// none for one there is.

const VIEWS = ["consent_answers", "consent_stops", "contact_permissions"];

/** The literals in a run of SQL, as Postgres writes them: 'events'::text. */
const literals = (sql: string): string[] => [...sql.matchAll(/'([\w-]+)'::text/g)].map(([, value]) => value);

/** The pairs a VALUES list of topic-by-way gives, as "<way>:<topic>", and the alias Postgres gives it. */
const VALUE_PAIRS = /\( VALUES ((?:\('[\w-]+'::text,\s*'[\w-]+'::text\)(?:,\s*)?)+)\) \w+\(topic, way\)/g;
const VALUE_TOPICS = /\( VALUES ((?:\('[\w-]+'::text\)(?:,\s*)?)+)\) \w+\(topic\)/g;

/** The topic-by-way pairs one branch of a UNION gives, as "<way>:<topic>"; whether it's of an opt-out of everything. */
function branchPairs(branch: string): { pairs: string[]; all: boolean }[] {
  const found: { pairs: string[]; all: boolean }[] = [];
  const all = /\.list = 'all'::text/.test(branch);
  for (const [, values] of branch.matchAll(VALUE_PAIRS)) {
    const flat = literals(values);
    found.push({ pairs: flat.filter((_, i) => i % 2 === 0).map((topic, i) => `${flat[2 * i + 1]}:${topic}`), all });
  }
  const topics = [
    ...literals(/'[\w-]+'::text AS topic/.exec(branch)?.[0] ?? ""),
    ...[...branch.matchAll(VALUE_TOPICS)].flatMap(([, values]) => literals(values)),
  ];
  const ways = [
    ...literals(/'[\w-]+'::text AS way/.exec(branch)?.[0] ?? ""),
    ...literals(/\.way = ANY \(ARRAY\[([^\]]*)\]\)/.exec(branch)?.[1] ?? ""),
  ];
  if (topics.length && ways.length) {
    found.push({ pairs: topics.flatMap((topic) => ways.map((way) => `${way}:${topic}`)), all });
  }
  return found;
}

describeWithDatabase("the consent views' topics and ways", () => {
  useTestDatabase();

  it("are those of CONSENTS, each answered somewhere, and an opt-out of every text or call is of every one by a number", async () => {
    const rows = await queryAsOwner<{ definition: string }>(
      "SELECT pg_get_viewdef(view::regclass, true) AS definition FROM unnest($1::text[]) view",
      [VIEWS],
    );
    const found = rows.flatMap(({ definition }) => definition.split(/\bUNION ALL\b/).flatMap(branchPairs));
    const consents = CONSENTS.map(consentKey);
    const byNumber = CONSENTS.filter((c) => channelOf(c.way) === "phone").map(consentKey);
    for (const { pairs } of found) expect(consents).toEqual(expect.arrayContaining(pairs));
    expect([...new Set(found.flatMap(({ pairs }) => pairs))].sort()).toEqual([...consents].sort());
    const everything = found.filter(({ all }) => all);
    expect(everything).toHaveLength(1);
    expect([...everything[0].pairs].sort()).toEqual([...byNumber].sort());
  });
});
