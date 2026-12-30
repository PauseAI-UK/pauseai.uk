import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import type { Instrumentation } from "next";
import { after } from "next/server";
import type { BrowserErrorBody } from "@/lib/browser-errors";
import { type ErrorKind, isBrowserKind, steadyPath, steadyWords } from "./error-key";
import { browserVersionOf } from "@/lib/user-agent";
import { config } from "@/lib/server/config.server";
import { query } from "@/lib/server/db.server";
import { inFlowDatabase } from "@/lib/server/flow-database.server";
import { DEFAULT_ORGANISATION, hasPart, ORGANISATIONS, type Organisation } from "@/lib/organisations";
import { givenOrganisation, inOrganisation, requestOrganisation } from "@/lib/server/organisation.server";
import { ADDRESS_HEADERS, organisationFor, requestHost } from "@/lib/site-hosts";
import { notify } from "@/lib/email/notify.server";
import { errorSeenKind } from "./error-notifications.server";
import type { ReportedProblem } from "@/lib/problems";
import { describeError, problem } from "@/lib/server/problems.server";
import { apartFromBuiltPage } from "@/lib/server/built-page.server";
import { serverProblems } from "@/lib/server/copy";

// What goes wrong on the site outside a job's run, kept so that it reaches
// someone: an error the server throws in a page, a route handler, a Server
// Action or the proxy (instrumentation.ts); a problem reported outside a run
// (problem(), lib/server/problems.server.ts); and an error in a visitor's browser
// (/api/browser-error). Each is a row of errors_seen, counted each time it
// happens, two happenings being one error when their key matches
// (lib/oversight/error-key.ts). Staff are emailed about a new one, and at most once a
// day while it goes on happening; admins see them all at /staff/admin/errors, and
// can mark one done, which it is until it happens again; and the nightly
// tidying deletes one not seen for a month. A job's failures are
// its run's (lib/server/import-runs.server.ts), not these.
//
// An error is its organisation's, which its staff see, if the organisation
// has an errors page; otherwise, as for one outside any request, it's no
// organisation's, and the staff of each organisation with an errors page
// see it.

/** How many emails about errors go in an hour, the browser's counted apart; past them, an error opens without one. */
export const SERVER_EMAILS_AN_HOUR = 5;
export const BROWSER_EMAILS_AN_HOUR = 3;
/** How many new errors from browsers are kept in an hour, as anyone can post one. */
export const NEW_BROWSER_ERRORS_AN_HOUR = 20;

/** How much of each part is kept. */
const NAME_KEPT = 100;
const CODE_KEPT = 100;
const LATEST_WORDS_KEPT = 2000;
const STACK_KEPT = 8000;

/** One happening, as it's kept: what makes its key, and what the row shows of the newest. */
type Happening = {
  kind: ErrorKind;
  route: string;
  name: string;
  code: string | null;
  /** Its words with what varies taken out. */
  words: string;
  /** Whether its code alone says which error it is, so its words stay out of the key. */
  byCode: boolean;
  latestWords: string;
  stack: string | null;
  browser: string | null;
};

/** Set while an error is being kept, so that a problem reported along the way isn't kept in turn. */
const keeping = new AsyncLocalStorage<true>();

/** The key two happenings of one error share. */
function keyOf({ kind, route, name, code, words, byCode }: Happening): string {
  return createHash("sha256")
    .update(JSON.stringify([kind, route, name, code, byCode ? "" : words]))
    .digest("hex");
}

/** A property of something thrown, if it's text. */
function textOf(thrown: unknown, property: string): string | undefined {
  const value =
    typeof thrown === "object" && thrown !== null ? (thrown as Record<string, unknown>)[property] : undefined;
  return typeof value === "string" && value ? value : undefined;
}

/**
 * What was thrown, as the parts of a happening. A Postgres error is known by
 * its code and constraint alone, as its message can quote the value it
 * refused, and is named PostgresError, as the build minifies its class's
 * name; any other by its words, causes included, and its code if it has
 * one (ECONNREFUSED).
 */
function thrownParts(thrown: unknown): Pick<Happening, "name" | "code" | "words" | "byCode" | "latestWords" | "stack"> {
  const code = textOf(thrown, "code");
  const postgres = code !== undefined && /^[0-9A-Z]{5}$/.test(code) && textOf(thrown, "severity") !== undefined;
  const constraint = postgres ? textOf(thrown, "constraint_name") : undefined;
  const latestWords = describeError(thrown);
  return {
    name: postgres ? "PostgresError" : (thrown instanceof Error ? thrown.name : typeof thrown).slice(0, NAME_KEPT),
    code: code === undefined ? null : [code, constraint].filter(Boolean).join(" ").slice(0, CODE_KEPT),
    words: steadyWords(latestWords),
    byCode: postgres,
    latestWords: latestWords.slice(0, LATEST_WORDS_KEPT),
    stack: textOf(thrown, "stack")?.slice(0, STACK_KEPT) ?? null,
  };
}

const VALUES = `($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::smallint)`;
// now() is when the statement's transaction began, so one that waited on another's new row may be earlier than its
// first_seen: last_seen never goes back.
const AGAIN = `ON CONFLICT (org_id, key) DO UPDATE SET count = errors_seen.count + 1,
  last_seen = greatest(errors_seen.last_seen, now()), words = EXCLUDED.words,
  latest_words = EXCLUDED.latest_words, latest_stack = EXCLUDED.latest_stack, latest_browser = EXCLUDED.latest_browser,
  done_at = NULL, done_by = NULL
  RETURNING id::int AS id`;

/**
 * Adds the happening's row, or counts it on the row it has. Returns the row's
 * ID, or undefined for a browser's new error past the hour's limit, which
 * isn't kept.
 */
async function count(happening: Happening, filedUnder: Organisation | undefined): Promise<number | undefined> {
  const { kind, route, name, code, words, latestWords, stack, browser } = happening;
  const values = [
    keyOf(happening),
    kind,
    route,
    name,
    code,
    words,
    latestWords,
    stack,
    browser,
    filedUnder?.id ?? null,
  ];
  const columns = "key, kind, route, name, code, words, latest_words, latest_stack, latest_browser, org_id";
  if (!isBrowserKind(kind)) {
    const [row] = await query<{ id: number }>(`INSERT INTO errors_seen (${columns}) VALUES ${VALUES} ${AGAIN}`, values);
    return row.id;
  }
  // A new row only while the hour has room; a row it already has is counted whatever the hour holds.
  const [row] = await query<{ id: number }>(
    `INSERT INTO errors_seen (${columns})
     SELECT * FROM (VALUES ${VALUES}) AS happening
     WHERE EXISTS (SELECT 1 FROM errors_seen WHERE key = $1)
       OR (SELECT count(*) FROM errors_seen
           WHERE kind IN ('browser-page', 'browser-other') AND first_seen > now() - interval '1 hour') < $11
     ${AGAIN}`,
    [...values, NEW_BROWSER_ERRORS_AN_HOUR],
  );
  return row?.id;
}

/**
 * The words of the browser's other errors that have earned an email. The
 * rest only show on the staff page, as much of what a browser throws isn't
 * ours: extensions, in-app browsers, other sites' scripts.
 */
const BROWSER_WORDS_EMAILED: readonly string[] = [];

/** Whether staff are emailed about this error at all. */
function emailed({ kind, words }: Happening): boolean {
  return kind !== "browser-other" || BROWSER_WORDS_EMAILED.includes(words);
}

/**
 * Opens the row's notification, or keeps it open, emailed if it's new or a
 * day has passed since it was last due an email, and the hour's emails
 * haven't run out; otherwise quietly, as for a browser's error that isn't
 * emailed at all. The row is taken before anything is sent, so two requests
 * failing at once send one email. Each organisation `told` gets the
 * notification, for its own staff.
 */
async function tell(id: number, happening: Happening, told: readonly Organisation[]): Promise<void> {
  const [taken] = emailed(happening)
    ? await query<{ first: boolean; since: number; hour: number }>(
        `WITH was AS (SELECT alerted_at, alerted_count FROM errors_seen WHERE id = $1 FOR UPDATE),
           took AS (
             UPDATE errors_seen e SET alerted_at = now(), alerted_count = e.count FROM was
             WHERE e.id = $1 AND (was.alerted_at IS NULL OR was.alerted_at <= now() - interval '1 day')
             RETURNING was.alerted_at IS NULL AS first, e.count - was.alerted_count AS since)
         SELECT took.first, took.since,
           (SELECT count(*)::int FROM errors_seen o
            WHERE o.id <> $1 AND o.alerted_at > now() - interval '1 hour'
              AND (o.kind IN ('browser-page', 'browser-other')) = $2) AS hour
         FROM took`,
        [id, isBrowserKind(happening.kind)],
      )
    : [];
  const limit = isBrowserKind(happening.kind) ? BROWSER_EMAILS_AN_HOUR : SERVER_EMAILS_AN_HOUR;
  const email = taken !== undefined && taken.hour < limit;
  for (const organisation of told) {
    await inOrganisation(organisation, () =>
      notify(errorSeenKind, { error: id }, taken?.first === false ? { happenings: taken.since } : {}, {
        quiet: !email,
        again: email,
      }),
    );
  }
}

/**
 * Keeps a happening and tells staff, never throwing: what goes wrong on the
 * way is logged, and not kept in turn. Nothing is kept in development, where
 * the error is on the screen.
 */
async function keep(happening: Happening, request?: ErrorRequest, path?: string): Promise<void> {
  if (config.nodeEnv === "development") return;
  const organisation = request
    ? organisationFor(requestHost(addressHeaders(request)), request.path)
    : (givenOrganisation() ?? (await requestOrganisation(path)));
  const filedUnder = organisation && hasPart(organisation, "admin/errors") ? organisation : undefined;
  const told = filedUnder ? [filedUnder] : ORGANISATIONS.filter((each) => hasPart(each, "admin/errors"));
  // Named once, as Next may end the request's scope while the error is kept.
  // An error that's no organisation's is kept with a null org_id, which any
  // organisation's transaction may write.
  await inFlowDatabase(
    () =>
      keeping.run(true, () =>
        inOrganisation(filedUnder ?? DEFAULT_ORGANISATION, async () => {
          try {
            const id = await count(happening, filedUnder);
            if (id !== undefined) await tell(id, happening, told);
          } catch (error) {
            problem(serverProblems.errorNotKept(), error);
          }
        }),
      ),
    request,
  );
}

/** The request an error was thrown in, as Next's onRequestError has it. */
type ErrorRequest = { headers: NodeJS.Dict<string | string[]>; path: string };

/** The headers of `request` that say which address it was made to, as requestHost() reads them. */
function addressHeaders(request: ErrorRequest): Headers {
  return new Headers(ADDRESS_HEADERS.map((name): [string, string] => [name, String(request.headers[name] ?? "")]));
}

/** Keeps an error the server threw: Next's onRequestError (instrumentation.ts). */
export const keepRequestError: Instrumentation.onRequestError = async (thrown, request, context) => {
  await keep({ kind: context.routeType, route: context.routePath, ...thrownParts(thrown), browser: null }, request);
};

/**
 * Keeps an error a Server Action caught so that its page carries on, as
 * Next would have had it been thrown: `route` is the page it's shown on.
 */
export async function keepCaught(thrown: unknown, route: string): Promise<void> {
  await keep({ kind: "action", route, ...thrownParts(thrown), browser: null });
}

/**
 * Keeps a problem reported outside a run, with the error's words if it came
 * with one: one row for each code, whatever its values and so its sentence.
 * Started at once, and where there's a request, the platform waits for it
 * after the response has gone. On a page being built ahead of time, there's
 * no address to say whose it is: it's the organisation's the work was given
 * (inOrganisation()), else none's.
 */
export function keepProblem(problem: ReportedProblem): void {
  if (keeping.getStore()) return;
  const happening: Happening = {
    kind: "problem",
    route: "",
    name: "",
    code: problem.code.slice(0, CODE_KEPT),
    words: steadyWords(problem.what),
    byCode: true,
    latestWords: [problem.what, problem.said].filter(Boolean).join(": ").slice(0, LATEST_WORDS_KEPT),
    stack: null,
    browser: null,
  };
  const kept = apartFromBuiltPage(() => keep(happening));
  heldOpen(kept);
  started.add(kept);
  void kept.finally(() => started.delete(kept));
}

/** The problems being kept (keepProblem), till each is kept and staff are told. */
const started = new Set<Promise<void>>();

/** Once every problem being kept now is kept, and staff told: what a test waits for before its database goes. */
export async function problemsKept(): Promise<void> {
  await Promise.all(started);
}

/** Has the platform wait for work already started, where there's a request to hold open. */
function heldOpen(work: Promise<void>): void {
  try {
    after(() => work);
  } catch {
    // Outside a request, as in a script: nothing to hold open, and the work goes on regardless.
  }
}

/**
 * What a browser posted (/api/browser-error) as an error, if it's shaped as
 * one: one of the browser's kinds, text in every field, some words, and a
 * path of the site's. Each field is still whatever was sent.
 */
export function browserReport(posted: unknown): BrowserErrorBody | undefined {
  const { kind, name, words, stack, path } = (typeof posted === "object" && posted !== null ? posted : {}) as Record<
    string,
    unknown
  >;
  if (!isBrowserKind(kind)) return undefined;
  if (typeof name !== "string" || typeof words !== "string" || typeof stack !== "string") return undefined;
  if (typeof path !== "string" || !path.startsWith("/") || !words) return undefined;
  return { kind, name, words, stack, path };
}

/** Keeps an error from a visitor's browser, with the browser's name and version from its User-Agent. */
export async function keepBrowserError(report: BrowserErrorBody, userAgent: string | null): Promise<void> {
  await keep(
    {
      kind: report.kind,
      route: steadyPath(report.path),
      name: report.name.slice(0, NAME_KEPT),
      code: null,
      words: steadyWords(report.words),
      byCode: false,
      latestWords: report.words.slice(0, LATEST_WORDS_KEPT),
      stack: report.stack.slice(0, STACK_KEPT) || null,
      browser: browserVersionOf(userAgent) ?? null,
    },
    undefined,
    // The page it happened on, whose organisation it is.
    report.path,
  );
}
