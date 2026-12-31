import "server-only";
import { JOBS } from "@/lib/import-runs";
import type { SendingResult } from "@/lib/import-run-types";
import { asRun } from "@/lib/server/import-runs.server";
import { alertStaffOfRun } from "@/lib/email/job-notifications.server";
import { sendLetterQueue } from "@/lib/letters/queue.server";
import { uncertainLetters } from "@/lib/letters/sending.server";
import { reportUncertain, sendDueLetters, startDueMailings } from "@/lib/mailings/sending.server";
import { sendDueBroadcasts, startDueBroadcasts } from "@/lib/broadcasts/sending.server";
import { checkTemplates } from "@/lib/broadcasts/whatsapp-templates.server";
import type { ProviderOf } from "@/lib/providers";
import { sweepEveryKind } from "./notification-sweep.server";

const JOB = "send-mailings";

/**
 * What each text provider learns before each sending, of what it was asked
 * to make ready: WhatsApp, what it has decided of our templates. Kept here,
 * not in COPY_PROVIDERS, as what it asks reaches the drafts and the sending,
 * which reach COPY_PROVIDERS.
 */
const BEFORE_SENDING: Record<ProviderOf<"text">, () => Promise<void>> = {
  whatsapp: checkTemplates,
};

/**
 * One run of the sending, kept in the import log: first marking letters a
 * stopped run left sending as uncertain (uncertainLetters), so a mailing
 * with one can finish; then the letters inbox's queue
 * (lib/letters/queue.server.ts), then the mailings due and their letters
 * (mailing-sending.ts), then what WhatsApp has decided of our templates
 * (whatsapp-templates.server.ts), then the broadcasts to supporters due and their
 * copies (lib/broadcasts/sending.server.ts), then the day's email about
 * who's held in the WhatsApp waiting room
 * (lib/broadcasts/waiting-room-count.server.ts), for its budget (JOBS) in all, short of what Netlify
 * gives a function, so a slow last send still finishes; then, as the job that sweeps the notifications
 * where it runs, the sweep (./notification-sweep.server.ts). The background
 * function that runs every job (netlify/functions/run-job-background) runs it again until
 * it's done.
 */
export async function runSending(startedBy: string): Promise<SendingResult> {
  const { result } = await asRun(
    JOB,
    startedBy,
    alertStaffOfRun,
    async () => {
      const until = Date.now() + JOBS[JOB].budgetMs;
      await uncertainLetters(reportUncertain);
      const queue = await sendLetterQueue(until);
      const started = await startDueMailings();
      const result: SendingResult = { started, ...(await sendDueLetters({ until })), queue };
      // What each text provider has decided first, as WhatsApp of our templates, so a text on one it has paused
      // doesn't go.
      for (const before of Object.values(BEFORE_SENDING)) await before();
      const broadcasts = { started: await startDueBroadcasts(), ...(await sendDueBroadcasts(until)) };
      result.broadcasts = broadcasts;
      const anything =
        started.length + result.sent + result.failed + queue.sent + broadcasts.started.length + broadcasts.sent > 0;
      return { status: anything ? "ok" : "unchanged", result } as const;
    },
    sweepEveryKind(),
  );
  return result;
}
