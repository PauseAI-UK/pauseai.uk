// EDM 1133, "Global pause on superintelligent AI", which MPs sign, and its
// list of signers from Parliament's API for motions
// (https://oralquestionsandmotions-api.parliament.uk/, no key needed). Its web
// page refuses scripts, so the import (lib/jobs/edm-import.server.ts) reads
// the API, through Parliament's binding
// (lib/server/outside-services/parliament.server.ts).

import { z } from "zod";

/** The motion's number in that API, which its page's address uses too. */
const EDM_ID = 66900;

/** The motion's page on Parliament's site, which staff follow. */
export const EDM_PAGE = `https://edm.parliament.uk/early-day-motion/${EDM_ID}`;

/** The motion, with its signers, from Parliament's API. */
export const EDM_API = `https://oralquestionsandmotions-api.parliament.uk/EarlyDayMotion/${EDM_ID}`;

/** An MP who signed: Parliament's ID for them, their name, and the day they signed. */
export type EdmSigner = { id: number; name: string; date: string };

/** The motion, as the API answers, as far as we read it. */
export const EDM_ANSWER = z.object({
  Response: z.object({
    Sponsors: z.array(
      z.object({
        MemberId: z.number(),
        Member: z.object({ Name: z.string() }),
        CreatedWhen: z.string(),
        IsWithdrawn: z.boolean(),
      }),
    ),
  }),
});

/**
 * The motion's signers, sponsors included, from the API's answer, leaving
 * out those who withdrew. The API gives each the time they signed in
 * London's time, so its day is London's.
 */
export function edmSigners({ Response: { Sponsors } }: z.infer<typeof EDM_ANSWER>): EdmSigner[] {
  return Sponsors.filter((s) => !s.IsWithdrawn).map((s) => ({
    id: s.MemberId,
    name: s.Member.Name,
    date: s.CreatedWhen.slice(0, 10),
  }));
}
