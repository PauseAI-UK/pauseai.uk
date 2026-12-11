"use client";

// CampaignReplyThread's examples, which log what's pressed (CampaignReplyThread.gallery.tsx).
import { Logged } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import type { SupporterLetterDetails } from "@/lib/letters/records.server";
import { exampleAsks } from "../asks/AsksList.examples";
import { exampleProxiedLetterDetails } from "../letters/LettersTable.examples";
import { examplePolitician } from "../politicians/PoliticianTable.examples";
import CampaignReplyThread from "./CampaignReplyThread";

/** The letter's ask: a letter, which staff record by hand. */
export const exampleCampaignAsk = exampleAsks.find((ask) => ask.slug === "frontier-ai-letter")!;

/** Jane's letter, the MP's reply to which Sam said needed nothing. */
export const exampleDealtLetter: SupporterLetterDetails = {
  ...exampleProxiedLetterDetails,
  messages: exampleProxiedLetterDetails.messages.map((message, i) =>
    i === 0 ? { ...message, dealtBy: "sam@pauseai.uk", dealtAt: new Date("2026-10-13T11:00:00Z") } : message,
  ),
};

/**
 * A supporter's letter's thread: with the MP's reply waiting, Set answer
 * for the campaign's ask beside Nothing to do, or for a campaign with no
 * ask (`noAsk`) Nothing to do alone; or with none waiting (`dealt`), saying
 * who dealt with it.
 */
export function CampaignReplyThreadExample({ noAsk = false, dealt = false }: { noAsk?: boolean; dealt?: boolean }) {
  return (
    <Logged>
      {(log) => (
        <CampaignReplyThread
          letter={dealt ? exampleDealtLetter : exampleProxiedLetterDetails}
          waiting={dealt ? null : 1}
          politician={{ ...examplePolitician, statuses: {} }}
          ask={noAsk ? undefined : exampleCampaignAsk}
          setStatus={(form) => {
            log("set answer")(form);
            return Promise.resolve({ ok: true });
          }}
          deal={(form) => {
            log("deal")(form);
            return Promise.resolve({ ok: true });
          }}
        />
      )}
    </Logged>
  );
}
