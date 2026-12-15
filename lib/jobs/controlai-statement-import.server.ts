import "server-only";
import { CONTROLAI_STATEMENT_ASK } from "@/lib/asks/asks";
import { CONTROLAI } from "@/lib/server/outside-services/controlai-letter";
import {
  nameSlug,
  statementSupporters,
  type StatementSupporter,
} from "@/lib/server/outside-services/controlai-statement";
import { BODY_HOUSES, type Body } from "@/lib/politicians/import-changes";
import { fetchStatement } from "@/lib/server/outside-services/controlai.server";
import { publicText } from "@/lib/problems";
import { defineAskImport, type AskCandidate, type SignedOn } from "./ask-import.server";
import { jobProblems } from "./copy";

// Copies the supporters of ControlAI's statement into the statuses of its
// ask (CONTROLAI_STATEMENT_ASK), nightly (/api/cron/import-controlai-statement)
// or when staff ask, as the ControlAI import does for its letter
// (./ask-import.server.ts). Each supporter is matched by their body's ID
// for them, or by the name in their page's address, among the politicians
// in office. As every sitting politician is on our list, one who matches
// no one is a fault, reported as a problem of the run.

/** The body a house is in. */
const bodyOf = (house: string) =>
  (Object.keys(BODY_HOUSES) as Body[]).find((body) => (BODY_HOUSES[body] as string[]).includes(house));

/** The politician a supporter's link is to, if exactly one. */
function matchSupporter(supporter: StatementSupporter, candidates: AskCandidate[]): number | undefined {
  const found = candidates.filter(
    (c) =>
      bodyOf(c.house) === supporter.body &&
      ("id" in supporter ? c.officialId === supporter.id : nameSlug(c.name) === supporter.slug),
  );
  return found.length === 1 ? found[0].id : undefined;
}

/** Reads the statement's page and makes its ask's statuses match it. Keeps the result, or the failure, then throws it on. */
export const importControlAiStatement = defineAskImport({
  job: "import-controlai-statement",
  ask: CONTROLAI_STATEMENT_ASK,
  by: CONTROLAI,
  fetch: fetchStatement,
  parse: statementSupporters,
  // Fewer supporters than this means the page has changed shape.
  minimum: 5,
  tooFew: (found) => `Only ${found} supporters linked from ControlAI's statement: has its page changed shape?`,
  among: "n.status = 'in_office'",
  match: (supporters, candidates) => {
    const signed = new Map<number, SignedOn>();
    const unmatched: string[] = [];
    for (const supporter of supporters) {
      const id = matchSupporter(supporter, candidates);
      if (id === undefined) unmatched.push(supporter.link);
      else signed.set(id, "today");
    }
    return { signed, unmatched };
  },
  summary: null,
  unplaced: (links) => jobProblems.controlAiUnmatched({ supporters: links.map(publicText) }),
  result: ({ found, matched, added, removed }, unmatched) => ({
    supporters: found,
    matched,
    added,
    removed,
    unmatched,
  }),
});
