import "server-only";
import { query } from "@/lib/server/db.server";
import { defineKind, ended } from "@/lib/email/notify.server";
import { type ErrorKind, isBrowserKind } from "./error-key";
import { ERRORS_LIST } from "./list-search";
import { oversightCopy } from "./copy";

// An error seen on the site (errors-seen.server.ts), as a notification: open
// while it's to do, so it ends when an admin marks it done, and opens again
// when it happens again. The Errors page lists them, so it shows no strip.

const words = oversightCopy.errorsSeen.notification;

/** An error seen, as its words need it. Null once it's marked done, or deleted. */
async function errorOf({ errorId }: { errorId: number | null }) {
  const [error] = await query<{ id: number; kind: ErrorKind; route: string; words: string; count: number }>(
    "SELECT id::int AS id, kind, route, words, count FROM errors_seen WHERE id = $1 AND done_at IS NULL",
    [errorId],
  );
  return error;
}

/**
 * An error to do: what it is and where, new or with how many times it's
 * happened since the last email. A browser's error is described by its page
 * alone, as its words are whatever was posted.
 */
export const errorSeenKind = defineKind({
  kind: "error-seen",
  look: errorOf,
  words: (error, { happenings }) => {
    const where = [oversightCopy.errorsSeen.kinds[error.kind], error.route].filter(Boolean).join(" ");
    const said = isBrowserKind(error.kind) ? words.browser : words.server;
    return {
      title: isBrowserKind(error.kind) ? words.browser.title(error.route) : words.server.title(error.words),
      detail: happenings === undefined ? said.first : said.again(happenings, error.count),
      action: words.action,
      href: `${ERRORS_LIST.path}/${error.id}`,
      extra: isBrowserKind(error.kind) ? [where] : [where, error.words],
    };
  },
  /** Ends each whose error is marked done, as marking it does by itself. */
  async sweep(open) {
    for (const { errorId } of open) {
      if (!(await errorOf({ errorId }))) await ended("error-seen", { error: errorId! });
    }
  },
});
