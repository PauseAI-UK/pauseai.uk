import "server-only";
import { EDM_ASK } from "@/lib/asks/asks";
import { EDM_ANSWER, EDM_API, edmSigners } from "@/lib/asks/edm";
import { BODY_HOUSES } from "@/lib/politicians/import-changes";
import { parliamentJson } from "@/lib/server/outside-services/parliament.server";
import { publicText } from "@/lib/problems";
import { defineAskImport, type SignedOn } from "./ask-import.server";
import { jobProblems } from "./copy";

// Copies the signers of the superintelligence EDM (lib/asks/edm.ts) into the
// statuses of its ask (EDM_ASK), nightly (/api/cron/import-edm) or when
// staff ask, as the ControlAI imports do for theirs
// (./ask-import.server.ts). Each signer is matched by Parliament's ID for
// them, among Parliament's members in office or not, as a signer stays one
// after leaving. As every MP is on our list, one who matches no one is a
// fault, reported as a problem of the run.

/** Reads the EDM's signers and makes its ask's statuses match them. Keeps the result, or the failure, then throws it on. */
export const importEdm = defineAskImport({
  job: "import-edm",
  ask: EDM_ASK,
  by: "parliament",
  fetch: () => parliamentJson(EDM_API, EDM_ANSWER),
  parse: edmSigners,
  // The sponsor signs it as it's tabled, so none means the answer has changed shape.
  minimum: 1,
  tooFew: () => "No one has signed the EDM: has Parliament's answer changed shape?",
  // Whatever their status: a signer stays one after leaving.
  among: `p.house IN (${BODY_HOUSES.parliament.map((house) => `'${house}'`).join(", ")})`,
  match: (signers, candidates) => {
    const byOfficialId = new Map(candidates.map((candidate) => [candidate.officialId, candidate.id]));
    const signed = new Map<number, SignedOn>();
    const unmatched: string[] = [];
    for (const signer of signers) {
      const id = byOfficialId.get(signer.id);
      if (id === undefined) unmatched.push(`${signer.name} (${signer.id})`);
      else signed.set(id, { day: signer.date });
    }
    return { signed, unmatched };
  },
  summary: null,
  unplaced: (signers) => jobProblems.edmUnmatched({ signers: signers.map(publicText) }),
  result: ({ found, matched, added, removed }, unmatched) => ({ signers: found, matched, added, removed, unmatched }),
});
