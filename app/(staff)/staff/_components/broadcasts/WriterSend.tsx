"use client";

import { useState } from "react";
import { useOrganisation } from "@/components/layout/Organisation";
import { textCost } from "@/lib/broadcasts/broadcasts";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import type { AfterWhat } from "@/lib/broadcasts/rolling";
import type { WrittenBroadcast } from "@/lib/broadcasts/written.server";
import { shortDay } from "@/lib/calendar-days";
import { localeOf } from "@/lib/organisations";
import { PROVIDERS, type Provider } from "@/lib/providers";
import { staffWhen } from "@/lib/staff-time";
import { mailingsCopy } from "../mailings/copy";
import { ProblemList, ScheduleButton } from "../mailings/DraftWriter";
import { DeleteDraft } from "../mailings/MailingButtons";
import styles from "../mailings/MailingWriter.module.css";
import Alert from "../ui/Alert";
import { BandFact, Facts } from "../ui/Band";
import { useTellPage } from "../ui/ResultForm";
import type { BroadcastDraft, BroadcastWriterActions } from "./useBroadcastDraft";

const copy = broadcastsCopy.broadcastPages;

/**
 * What a draft will do once scheduled, and the button that schedules it,
 * greyed while anything stops it (`disabled`), with why under it.
 */
export default function WriterSend({
  id,
  channel,
  count,
  atOnce,
  rolling,
  dueAt,
  endsOn,
  cost,
  from,
  provider,
  problems,
  toSubmit,
  disabled,
  saveNow,
  schedule,
  stale,
  conflicted,
  deleteDraft,
}: {
  id: number;
  channel: WrittenBroadcast["channel"];
  /** How many it's to, and of them how many it goes to as it starts. */
  count: number;
  atOnce: number;
  rolling: { afterDays: number; afterWhat: AfterWhat } | null;
  dueAt: Date | null;
  endsOn: string | null;
  /** What it costs, or null where what sends it costs nothing for each. */
  cost: ReturnType<typeof textCost> | null;
  /** The address or number it's from, once there is one, and the name. */
  from: { address: string | null; name: string };
  provider: Provider;
  /** What stops it being scheduled, but what's said further up the page. */
  problems: (keyof typeof copy.problems)[];
  /** How many of its variants scheduling sends to WhatsApp for approval. */
  toSubmit: number;
  disabled: boolean;
  schedule: () => ReturnType<BroadcastWriterActions["schedule"]>;
  deleteDraft: BroadcastWriterActions["deleteDraft"];
} & Pick<BroadcastDraft, "saveNow" | "stale" | "conflicted">) {
  const organisation = useOrganisation();
  const tell = useTellPage();
  // Why Schedule didn't just now, where the draft doesn't say it elsewhere: an alert under the button.
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  // Schedule: whether it's scheduled. Not scheduled, why: a draft that's gone, or no longer one, at the top of the
  // page, as its page takes this one's place; one changed elsewhere as a save refused for that says it; and the
  // rest under the button, as under Send for approval, with what WhatsApp said if it didn't take the new words.
  const trySchedule = async () => {
    setScheduleError(null);
    const result = await schedule();
    if (!result.ok) {
      if (result.reason === "gone" || result.reason === "not-draft") tell(copy.refusals.draft.gone);
      else if (result.reason === "conflict") conflicted();
      else if (result.reason === "not-taken") setScheduleError(copy.submitFailed(result.said));
      else setScheduleError(copy.submitRefused[result.reason]);
    }
    return { ok: result.ok };
  };
  return (
    <>
      <Facts>
        {/* A rolling one sends to more as people come, so it says how many go immediately, and who after. */}
        {!rolling && (
          <BandFact label={mailingsCopy.mailingPages.sendFacts.what}>
            {mailingsCopy.mailingPages.sendFacts.count(count, channel)}
          </BandFact>
        )}
        {rolling ? (
          <>
            {/* In the order they go: those past their days as it starts, then each person after. */}
            <BandFact label={copy.rolling.atOnce}>
              {mailingsCopy.mailingPages.sendFacts.count(atOnce, channel)}
            </BandFact>
            <BandFact
              label={copy.rolling.afterThat}
              detail={
                endsOn ? copy.rolling.untilDay(shortDay(endsOn, localeOf(organisation))) : copy.rolling.untilStopped
              }
            >
              {copy.rolling.thenWho(rolling.afterWhat, rolling.afterDays)}
            </BandFact>
          </>
        ) : (
          <BandFact label={mailingsCopy.mailingPages.sendFacts.when}>
            {dueAt ? staffWhen(dueAt, organisation, "short") : mailingsCopy.mailingPages.sendFacts.noTime}
          </BandFact>
        )}
        {cost && (
          <BandFact label={mailingsCopy.mailingPages.sendFacts.cost} detail={cost.rate}>
            {cost.about}
          </BandFact>
        )}
        {/* Last, as Sent from above has chosen them already. */}
        <BandFact label={mailingsCopy.mailingPages.sendFacts.from} detail={from.address ? from.name : undefined}>
          {from.address || from.name}
        </BandFact>
        <BandFact label={mailingsCopy.mailingPages.sendFacts.via}>{PROVIDERS[provider].words.name}</BandFact>
      </Facts>
      <div className={styles.send}>
        <ScheduleButton
          label={rolling ? copy.rolling.schedule : copy.schedule(atOnce, channel)}
          disabled={disabled}
          saveNow={saveNow}
          schedule={trySchedule}
          stale={stale}
        />
        <DeleteDraft id={id} action={deleteDraft} says={{}} />
      </div>
      {scheduleError && <Alert>{scheduleError}</Alert>}
      {/* Then, a bullet as they are but in the words' own colour, that new words go to WhatsApp for approval as
          it's scheduled, the text's own or its second version's, unless they're with it already. */}
      <ProblemList
        problems={problems.map((problem) => copy.problems[problem])}
        notes={toSubmit > 0 ? [copy.schedulesForApproval(toSubmit)] : []}
      />
    </>
  );
}
