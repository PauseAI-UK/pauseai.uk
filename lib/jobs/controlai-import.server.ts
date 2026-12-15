import "server-only";
import { CONTROLAI_LETTER_ASK } from "@/lib/asks/asks";
import { CONTROLAI, matchSignatories, signatoriesIn } from "@/lib/server/outside-services/controlai-letter";
import { fetchLetter } from "@/lib/server/outside-services/controlai.server";
import { publicText } from "@/lib/problems";
import { defineAskImport, type SignedOn } from "./ask-import.server";
import { jobProblems } from "./copy";

// Copies the signatories of ControlAI's letter to the PM into the statuses
// of its ask (CONTROLAI_LETTER_ASK), nightly (/api/cron/import-controlai) or when staff ask, and
// keeps each run, failures included, in the import log (import-runs.server.ts, as
// "import-controlai") for /staff/admin/scheduled-jobs.
// The table is made to match the letter: statuses it set for names no
// longer there go (./ask-import.server.ts). A name it can't place, as
// nobody here or as more than one, is a problem of the run, and listed
// under it.

/** Reads the letter and makes the bill's statuses match it. Keeps the result, or the failure, then throws it on. */
export const importControlAiLetter = defineAskImport({
  job: "import-controlai",
  ask: CONTROLAI_LETTER_ASK,
  by: CONTROLAI,
  fetch: fetchLetter,
  parse: ({ text }) => signatoriesIn(text),
  // Fewer names than this means the page or the PDF has changed shape.
  minimum: 5,
  tooFew: (found, { pdfUrl }) => `Only ${found} signatories found in ${pdfUrl}: has the letter changed shape?`,
  // MPs in office and peers.
  among: "(p.house = 'commons' AND n.status = 'in_office') OR p.house = 'lords'",
  match: (signatories, candidates) => {
    const { matched, problems } = matchSignatories(signatories, candidates);
    // Dated the letter's day for those who signed it before it was delivered, and today, London's, for those added since.
    const signed = new Map<number, SignedOn>(
      [...matched].map(([id, signatory]) => [id, signatory.addedLater ? "today" : "the ask's day"]),
    );
    return { signed, unmatched: problems };
  },
  summary: "import ControlAI letter",
  unplaced: (problems) =>
    jobProblems.controlAiLetterUnmatched({ names: problems.map((unplaced) => publicText(unplaced.name)) }),
  result: ({ found, matched, added, removed }, problems, { pdfUrl }) => ({
    pdfUrl,
    signatories: found,
    matched,
    added,
    removed,
    problems,
  }),
});
