import "server-only";
import { query } from "@/lib/server/db.server";
import { defineKind, ended, notify } from "@/lib/email/notify.server";
import { pressCopy } from "./copy";
import { hostOf } from "./urls";

// The press survey's finds waiting for staff to judge, as one notification,
// counting them, about the survey's job. Counted again after each survey
// that has read everything it found, each find added or turned down, and
// the sweep; it ends once none waits.

const JOB = "import-press";

/** The finds waiting: each one's outlet, headline and address. */
const waiting = () =>
  query<{ outlet: string; title: string; url: string }>(
    `SELECT COALESCE(outlet_name, '') AS outlet, title, COALESCE(url, google_link) AS url
     FROM press_finds WHERE state = 'waiting' ORDER BY id`,
  );

const words = pressCopy.waiting;

/** The finds waiting: each one's outlet, headline and address, and a link to the Press page. */
export const pressFinds = defineKind({
  kind: "press-finds",
  look: async () => {
    const finds = await waiting();
    return finds.length > 0 ? finds : null;
  },
  words: (finds) => ({
    title: words.title(finds.length),
    detail: words.detail,
    action: words.action,
    href: "/staff/press",
    extra: finds.flatMap((find) => words.find({ ...find, outlet: find.outlet || hostOf(find.url) })),
  }),
  sweep: (_open, request) => countPressFinds(request),
});

/**
 * Counts the finds waiting: opening the notification of them, emailed with
 * links to the site `request` came to, or updating how many; or ending it
 * when none waits.
 */
export async function countPressFinds(request: Request | undefined): Promise<void> {
  const [{ finds }] = await query<{ finds: number }>(
    "SELECT count(*)::int AS finds FROM press_finds WHERE state = 'waiting'",
  );
  if (finds > 0) await notify(pressFinds, { job: JOB }, { finds }, request);
  else await ended("press-finds", { job: JOB });
}
