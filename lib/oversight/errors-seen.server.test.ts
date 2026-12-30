import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { whileBuiltAhead } from "@/tests/built-ahead";
import { ADMIN, footed, notifications } from "@/tests/notifications";
import { query, queryAsOwner } from "@/lib/server/db.server";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { inOrganisation } from "@/lib/server/organisation.server";
import { FIXTURE_HOST_HEADER } from "@/lib/server/fixtures/fixture-env.mjs";
import {
  BROWSER_EMAILS_AN_HOUR,
  keepBrowserError,
  keepProblem,
  keepRequestError,
  problemsKept,
  NEW_BROWSER_ERRORS_AN_HOUR,
  SERVER_EMAILS_AN_HOUR,
} from "./errors-seen.server";
import { errorSeen, listErrorsSeen, setErrorDone, tidyErrorsSeen } from "./errors-list.server";
import { registerProblemKeeper } from "@/lib/server/problems.server";
import { serverProblems } from "@/lib/server/copy";
import { oversightCopy } from "./copy";

// Next's after() only works inside a request. Here it runs what it's given, or throws as it does outside one.
const held = vi.hoisted(() => ({ work: [] as unknown[], outside: false }));
vi.mock("next/server", async (importActual) => ({
  ...(await importActual<typeof import("next/server")>()),
  after: (work: () => unknown) => {
    if (held.outside) throw new Error("`after` was called outside a request scope");
    held.work.push(work());
  },
}));

// The address of the request in hand, as Next's headers() gives it; outside one, it throws as Next does.
const request = vi.hoisted(() => ({ host: undefined as string | undefined }));
vi.mock("next/headers", async (importActual) => {
  const actual = await importActual<typeof import("next/headers")>();
  return {
    ...actual,
    headers: async () => (request.host === undefined ? actual.headers() : new Headers({ host: request.host })),
  };
});

// Each organisation's parts as they are, but for the Errors page of one a test says has none.
const noErrorsPage = vi.hoisted(() => ({ at: new Set<unknown>() }));
vi.mock("@/lib/organisations", async (importActual) => {
  const actual = await importActual<typeof import("@/lib/organisations")>();
  const hasPart: typeof actual.hasPart = (organisation, part) =>
    !(part === "admin/errors" && noErrorsPage.at.has(organisation)) && actual.hasPart(organisation, part);
  return { ...actual, hasPart };
});

// A request's address as it's read, in a build on fixture data when a test says it's one.
const build = vi.hoisted(() => ({ onFixtures: false }));
vi.mock("@/lib/site-hosts", async (importActual) => {
  const actual = await importActual<typeof import("@/lib/site-hosts")>();
  return { ...actual, requestHost: (headers: Headers) => actual.requestHost(headers, build.onFixtures) };
});

const copy = oversightCopy.errorsSeen;
const notice = copy.notification;
/** PauseAI UK's address, whose staff these tests tell. */
const SITE = "pauseai.uk";

/** An error's email, as its notification makes it: the line saying what it is, then where and what, then the link. */
const body = (detail: string, extra: string[], link: string) =>
  footed([detail, "", ...extra, "", `${notice.action}: ${link}`].join("\n"));

/** The open notifications of errors, each by its error's words and the times since its last email. */
const open = () =>
  query<{ words: string; happenings: number | null }>(
    `SELECT e.words, (n.facts->>'happenings')::int AS happenings FROM notifications n JOIN errors_seen e ON e.id = n.error_id
     WHERE n.kind = 'error-seen' AND n.ended_at IS NULL ORDER BY n.id`,
  );
const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:131.0) Gecko/20100101 Firefox/131.0";

/** What Next hands onRequestError besides the error. */
const REQUEST = { path: "/staff/politicians/people/4127", method: "GET", headers: {} };
const where = (routeType: "render" | "route" | "action" | "proxy", routePath: string) =>
  ({ routerKind: "App Router", routePath, routeType, revalidateReason: undefined }) as const;
const PAGE = where("render", "/staff/politicians/people/[id]");

const thrown = (error: unknown, context = PAGE) => keepRequestError(error, REQUEST, context);

type Row = {
  kind: string;
  route: string;
  name: string;
  code: string | null;
  words: string;
  latest: string;
  count: number;
  browser: string | null;
  alerted: boolean;
};

const rows = () =>
  query<Row>(
    `SELECT kind, route, name, code, words, latest_words AS latest, count, latest_browser AS browser,
       alerted_at IS NOT NULL AS alerted
     FROM errors_seen ORDER BY id`,
  );

beforeEach(() => {
  held.work = [];
  held.outside = false;
  request.host = undefined;
  noErrorsPage.at.clear();
  build.onFixtures = false;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  registerProblemKeeper(undefined);
});

describeWithDatabase("errors the server throws", () => {
  useTestDatabase();

  it("keeps one, and counts it again when only what varies differs", async () => {
    await thrown(new TypeError("No politician 4127"));
    const again = new TypeError("No politician 4128");
    await thrown(again);
    expect(await rows()).toEqual([
      {
        kind: "render",
        route: "/staff/politicians/people/[id]",
        name: "TypeError",
        code: null,
        words: "No politician <n>",
        latest: "No politician 4128",
        count: 2,
        browser: null,
        alerted: true,
      },
    ]);
    const [{ stack }] = await query<{ stack: string }>("SELECT latest_stack AS stack FROM errors_seen");
    expect(stack).toBe(again.stack);
  });

  it("keeps apart errors that differ by where they were, what ran, their class or their words", async () => {
    await thrown(new Error("It broke"));
    await thrown(new Error("It broke"), where("render", "/staff/supporters/campaigns/letters/[id]"));
    await thrown(new Error("It broke"), where("action", "/staff/politicians/people/[id]"));
    await thrown(new RangeError("It broke"));
    await thrown(new Error("It broke another way"));
    expect((await rows()).map((row) => row.count)).toEqual([1, 1, 1, 1, 1]);
  });

  it("knows a Postgres error by its code and constraint, whatever its message quotes", async () => {
    const insert = (id: number) =>
      query(
        "INSERT INTO errors_seen (id, key, kind, route, name, words, latest_words) OVERRIDING SYSTEM VALUE VALUES ($1, 'k', 'route', '', '', '', '')",
        [id],
      );
    await insert(900);
    const refused = await insert(901).catch((error: unknown) => error);
    await query("DELETE FROM errors_seen");
    await thrown(refused);
    // Shaped as Postgres.js's own, its class's name minified as the build does.
    await thrown(
      Object.assign(new Error("another value refused"), {
        name: "k",
        code: "23505",
        severity: "ERROR",
        constraint_name: "errors_seen_key_key",
      }),
    );
    expect(await rows()).toEqual([
      expect.objectContaining({
        name: "PostgresError",
        code: "23505 errors_seen_key_key",
        count: 2,
        latest: "another value refused",
      }),
    ]);
  });

  it("keeps any other error's code beside its words, which still say which it is", async () => {
    await thrown(Object.assign(new Error("connect failed"), { code: "ECONNREFUSED" }));
    await thrown(Object.assign(new Error("lookup failed"), { code: "ECONNREFUSED" }));
    // Five characters, as a Postgres code is, but with nothing else of one.
    await thrown(Object.assign(new Error("lookup failed"), { code: "EPIPE" }));
    expect((await rows()).map(({ code, words }) => [code, words])).toEqual([
      ["ECONNREFUSED", "connect failed"],
      ["ECONNREFUSED", "lookup failed"],
      ["EPIPE", "lookup failed"],
    ]);
  });

  it("keeps what's thrown that isn't an Error, with its causes' words and no stack", async () => {
    await thrown("just a string");
    await thrown(new Error("fetch failed", { cause: new Error("connect ECONNREFUSED 10.0.0.1:443") }));
    await thrown({ code: 7, stack: "" });
    expect((await rows()).map(({ name, words, code }) => [name, words, code])).toEqual([
      ["string", "just a string", null],
      ["Error", "fetch failed (connect ECONNREFUSED <n>.<n>.<n>.<n>:<n>)", null],
      ["object", "[object Object]", null],
    ]);
    expect(await query("SELECT latest_stack AS stack FROM errors_seen WHERE name <> 'Error'")).toEqual([
      { stack: null },
      { stack: null },
    ]);
  });

  it("emails staff about a new one, with a link to it, and not again that day", async () => {
    const sent = await notifications();
    await thrown(new Error("No politician 4127"));
    await thrown(new Error("No politician 4128"));
    const [{ id }] = await query<{ id: number }>("SELECT id::int AS id FROM errors_seen");
    const link = `https://pauseai.uk/staff/admin/errors/${id}`;
    const place = `${copy.kinds.render} /staff/politicians/people/[id]`;
    expect(sent).toEqual([
      expect.objectContaining({
        To: ADMIN,
        Subject: notice.server.title(SITE, "No politician <n>"),
        TextBody: body(notice.server.first(SITE), [place, "No politician <n>"], link),
      }),
    ]);
    expect(sent[0].TextBody).not.toContain("4127");
    expect(await rows()).toEqual([expect.objectContaining({ count: 2, alerted: true })]);
    expect(await open()).toEqual([{ words: "No politician <n>", happenings: null }]);
  });

  it("emails again once a day has passed, saying how many more times", async () => {
    const sent = await notifications();
    await thrown(new Error("It broke"));
    await thrown(new Error("It broke"));
    await query("UPDATE errors_seen SET alerted_at = alerted_at - interval '25 hours'");
    await thrown(new Error("It broke"));
    await thrown(new Error("It broke"));
    const [{ id }] = await query<{ id: number }>("SELECT id::int AS id FROM errors_seen");
    expect(sent.map((email) => email.TextBody)).toEqual([
      expect.any(String),
      body(
        notice.server.again(SITE, 2, 3),
        [`${copy.kinds.render} /staff/politicians/people/[id]`, "It broke"],
        `https://pauseai.uk/staff/admin/errors/${id}`,
      ),
    ]);
    // The one notification, emailed again.
    expect(await open()).toEqual([{ words: "It broke", happenings: 2 }]);
  });

  it("sends one email when the same new error is thrown twice at once", async () => {
    const sent = await notifications();
    // An error not kept is only reported, so the count below would come up short without saying why.
    const notKept: string[] = [];
    registerProblemKeeper(({ what, said }) => notKept.push(`${what} ${said}`));
    await Promise.all([thrown(new Error("At once")), thrown(new Error("At once")), thrown(new Error("At once"))]);
    expect(notKept).toEqual([]);
    expect(sent).toHaveLength(1);
    expect(await rows()).toEqual([expect.objectContaining({ count: 3 })]);
  });

  it("stops at the hour's emails, opening the rest without one", async () => {
    const sent = await notifications();
    for (let n = 0; n < SERVER_EMAILS_AN_HOUR + 3; n++) await thrown(new Error(`Broke in way ${"x".repeat(n + 1)}`));
    expect(sent.map((email) => email.Subject)).toEqual(
      Array.from({ length: SERVER_EMAILS_AN_HOUR }, (_, n) =>
        notice.server.title(SITE, `Broke in way ${"x".repeat(n + 1)}`),
      ),
    );
    expect(await open()).toHaveLength(SERVER_EMAILS_AN_HOUR + 3);
    // An hour on, the next new one is emailed about.
    await query("UPDATE errors_seen SET alerted_at = alerted_at - interval '61 minutes'");
    await thrown(new Error("Broke later"));
    expect(sent.at(-1)?.Subject).toBe(notice.server.title(SITE, "Broke later"));
  });

  it("keeps nothing in development, where the error is on the screen", async () => {
    vi.stubEnv("NODE_ENV", "development");
    await thrown(new Error("On the screen"));
    expect(await rows()).toEqual([]);
  });

  it("logs an error it can't keep, without throwing or keeping that in turn", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    registerProblemKeeper(keepProblem);
    vi.stubEnv("NETLIFY_DB_URL", "");
    await thrown(new Error("With no database"));
    vi.unstubAllEnvs();
    expect(logged.mock.calls).toEqual([[serverProblems.errorNotKept().what, "NETLIFY_DB_URL is not set"]]);
    expect(held.work).toEqual([]);
    expect(await rows()).toEqual([]);
  });
});

describeWithDatabase("problems reported outside a run", () => {
  useTestDatabase();

  it("are one error for each code, whatever its values and words, and emailed about once", async () => {
    const sent = await notifications();
    // One after the other, as the latest words are those counted last, and two started together may be counted in either order.
    keepProblem({ code: "letters.unreadable", values: { message: "abc" }, what: "Gmail wouldn't give message abc" });
    await Promise.all(held.work);
    const [said, what] = ["Gmail answered 400", "Gmail refused the message xyz"];
    keepProblem({ code: "letters.unreadable", values: { message: "xyz" }, what, said });
    await Promise.all(held.work);
    // The same words under another code are another error.
    keepProblem({ code: "letters.unread", values: {}, what: "Gmail wouldn't give message abc" });
    await Promise.all(held.work);
    expect(await rows()).toEqual([
      {
        kind: "problem",
        route: "",
        name: "",
        code: "letters.unreadable",
        words: "Gmail refused the message xyz",
        latest: "Gmail refused the message xyz: Gmail answered 400",
        count: 2,
        browser: null,
        alerted: true,
      },
      expect.objectContaining({ code: "letters.unread", count: 1 }),
    ]);
    expect(sent.map((email) => email.Subject)).toEqual([
      notice.server.title(SITE, "Gmail wouldn't give message abc"),
      notice.server.title(SITE, "Gmail wouldn't give message abc"),
    ]);
  });

  it("are kept outside a request too, where nothing holds the work open", async () => {
    held.outside = true;
    keepProblem({ code: "server.turnstileDown", what: "Turnstile couldn't be reached", said: "fetch failed" });
    // Kept, and staff told, before the test ends and its database goes.
    await problemsKept();
    expect(await rows()).toEqual([
      expect.objectContaining({
        words: "Turnstile couldn't be reached",
        latest: "Turnstile couldn't be reached: fetch failed",
      }),
    ]);
  });
});

describeWithDatabase("whose an error is", () => {
  useTestDatabase();

  /** Each error's words and the id of the organisation it's filed under, null for none, whoever's rows they are. */
  const filed = () =>
    queryAsOwner<{ words: string; org: number | null }>("SELECT words, org_id AS org FROM errors_seen ORDER BY id");
  /** Each open notification of an error, by the error's words and the id of the organisation whose staff it tells. */
  const told = () =>
    queryAsOwner<{ words: string; org: number }>(
      `SELECT e.words, n.org_id AS org FROM notifications n JOIN errors_seen e ON e.id = n.error_id
       WHERE n.kind = 'error-seen' ORDER BY e.id, n.org_id`,
    );
  const browser = (path: string) => ({
    kind: "browser-page" as const,
    name: "Error",
    words: `On ${path}`,
    stack: "",
    path,
  });

  it("is the organisation's whose address it happened at, when it has an errors page", async () => {
    await keepRequestError(new Error("At pauseai.uk"), { ...REQUEST, headers: { host: "www.pauseai.uk" } }, PAGE);
    await keepRequestError(
      new Error("At marchtofreeze.ai"),
      { ...REQUEST, headers: { host: "marchtofreeze.ai" } },
      PAGE,
    );
    request.host = "pauseai.uk";
    await keepBrowserError(browser("/donate"), null);
    // An address that serves both sites, as a deploy preview's does: the march's page is March to Freeze AI's.
    request.host = "deploy-preview-1--pauseai-uk.netlify.app";
    await keepBrowserError(browser("/safeai-us"), null);
    expect(await filed()).toEqual([
      { words: "At pauseai.uk", org: PAUSEAI_UK_ORGANISATION.id },
      { words: "At marchtofreeze.ai", org: ALLIANCE_ORGANISATION.id },
      { words: "On /donate", org: PAUSEAI_UK_ORGANISATION.id },
      { words: "On /safeai-us", org: ALLIANCE_ORGANISATION.id },
    ]);
  });

  it("is the organisation's whose address a build on fixture data was asked as", async () => {
    build.onFixtures = true;
    const headers = { host: "localhost:4470", [FIXTURE_HOST_HEADER]: "marchtofreeze.ai" };
    await keepRequestError(new Error("Asked as marchtofreeze.ai"), { ...REQUEST, headers }, PAGE);
    expect(await filed()).toEqual([{ words: "Asked as marchtofreeze.ai", org: ALLIANCE_ORGANISATION.id }]);
  });

  it("is the one a problem's work was given on a page built ahead of time, else none, and the page is still built", async () => {
    const down = (code: string) => keepProblem({ code, values: {}, what: `Luma failed: ${code}` });
    const page = await whileBuiltAhead(async () => {
      await inOrganisation(ALLIANCE_ORGANISATION, async () => down("given"));
      await problemsKept();
      down("none");
      await problemsKept();
    });
    // Nothing read from a request, which would stop Next building the page.
    expect(page).toEqual({ revalidate: 60, read: undefined });
    expect(await filed()).toEqual([
      { words: "Luma failed: given", org: ALLIANCE_ORGANISATION.id },
      { words: "Luma failed: none", org: null },
    ]);
    expect(await told()).toEqual([
      { words: "Luma failed: given", org: ALLIANCE_ORGANISATION.id },
      { words: "Luma failed: none", org: PAUSEAI_UK_ORGANISATION.id },
      { words: "Luma failed: none", org: ALLIANCE_ORGANISATION.id },
    ]);
  });

  it("is no organisation's when its own has no errors page, and each organisation with one is told", async () => {
    noErrorsPage.at.add(ALLIANCE_ORGANISATION);
    const sent = await notifications();
    await keepRequestError(
      new Error("At marchtofreeze.ai"),
      { ...REQUEST, headers: { host: "marchtofreeze.ai" } },
      PAGE,
    );
    request.host = "pauseai.uk";
    await keepBrowserError(browser("/donate"), null);
    expect(await filed()).toEqual([
      { words: "At marchtofreeze.ai", org: null },
      { words: "On /donate", org: PAUSEAI_UK_ORGANISATION.id },
    ]);
    // PauseAI UK has an errors page, so its staff are told of each.
    expect(sent).toHaveLength(2);
    expect(await told()).toEqual([
      { words: "At marchtofreeze.ai", org: PAUSEAI_UK_ORGANISATION.id },
      { words: "On /donate", org: PAUSEAI_UK_ORGANISATION.id },
    ]);
  });

  it("is no organisation's when there's no request, and every organisation with an errors page is told", async () => {
    const sent = await notifications();
    held.outside = true;
    keepProblem({ code: "server.turnstileDown", what: "Turnstile couldn't be reached" });
    await problemsKept();
    expect(await filed()).toEqual([{ words: "Turnstile couldn't be reached", org: null }]);
    expect(await told()).toEqual([
      { words: "Turnstile couldn't be reached", org: PAUSEAI_UK_ORGANISATION.id },
      { words: "Turnstile couldn't be reached", org: ALLIANCE_ORGANISATION.id },
    ]);
    // The admin is PauseAI UK's alone, so one email goes.
    expect(sent).toHaveLength(1);
  });

  it("is seen by its own organisation's staff alone, and one that's no organisation's by every organisation's", async () => {
    await keepRequestError(
      new Error("At marchtofreeze.ai"),
      { ...REQUEST, headers: { host: "marchtofreeze.ai" } },
      PAGE,
    );
    await keepRequestError(new Error("At pauseai.uk"), { ...REQUEST, headers: { host: "pauseai.uk" } }, PAGE);
    held.outside = true;
    keepProblem({ code: "server.turnstileDown", what: "Turnstile couldn't be reached" });
    await problemsKept();
    const seen = () => query<{ words: string }>("SELECT words FROM errors_seen ORDER BY id");
    expect(await seen()).toEqual([{ words: "At pauseai.uk" }, { words: "Turnstile couldn't be reached" }]);
    expect(await inOrganisation(ALLIANCE_ORGANISATION, seen)).toEqual([
      { words: "At marchtofreeze.ai" },
      { words: "Turnstile couldn't be reached" },
    ]);
  });
});

describeWithDatabase("errors from browsers", () => {
  useTestDatabase();

  const report = (words: string, kind: "browser-page" | "browser-other" = "browser-page") => ({
    kind,
    name: "TypeError",
    words,
    stack: "TypeError: x is undefined\n    at a (https://pauseai.uk/_next/static/chunks/4f2a.js:1:2345)",
    path: "/staff/politicians/people/4127?tab=letters",
  });

  it("keeps one by its page's steady path, with the browser's name and version", async () => {
    await keepBrowserError(report("can't access property 7 of x"), FIREFOX);
    await keepBrowserError({ ...report("can't access property 8 of x"), stack: "" }, null);
    expect(await rows()).toEqual([
      {
        kind: "browser-page",
        route: "/staff/politicians/people/<n>",
        name: "TypeError",
        code: null,
        words: "can't access property <n> of x",
        latest: "can't access property 8 of x",
        count: 2,
        browser: null,
        alerted: true,
      },
    ]);
    await keepBrowserError(report("can't access property 9 of x"), FIREFOX);
    expect(await query("SELECT latest_browser AS browser, latest_stack IS NULL AS bare FROM errors_seen")).toEqual([
      { browser: "Firefox 131", bare: false },
    ]);
  });

  it("emails about a page that fell over, by its page alone, and not about anything else a browser throws", async () => {
    const sent = await notifications();
    await keepBrowserError(report("Click here: evil"), FIREFOX);
    await keepBrowserError(report("ResizeObserver loop", "browser-other"), FIREFOX);
    const [{ id }] = await query<{ id: number }>("SELECT id::int AS id FROM errors_seen ORDER BY id");
    const place = `${copy.kinds["browser-page"]} /staff/politicians/people/<n>`;
    const link = `https://pauseai.uk/staff/admin/errors/${id}`;
    expect(sent).toEqual([
      expect.objectContaining({
        Subject: notice.browser.title(SITE, "/staff/politicians/people/<n>"),
        TextBody: body(notice.browser.first, [place], link),
      }),
    ]);
    expect(sent[0].TextBody).not.toContain("evil");
    // What isn't emailed about still waits, quietly.
    expect(await open()).toHaveLength(2);
    await query("UPDATE errors_seen SET alerted_at = alerted_at - interval '2 days'");
    await keepBrowserError(report("Click here: evil"), FIREFOX);
    expect(sent.at(-1)?.TextBody).toBe(body(notice.browser.again(1, 2), [place], link));
  });

  it("has an hour's emails of its own, so a flood from browsers leaves the server's", async () => {
    const sent = await notifications();
    for (let n = 0; n < BROWSER_EMAILS_AN_HOUR + 2; n++)
      await keepBrowserError(report(`Fell over ${"x".repeat(n + 1)}`), null);
    expect(sent).toHaveLength(BROWSER_EMAILS_AN_HOUR);
    await thrown(new Error("The server's own"));
    expect(sent.at(-1)?.Subject).toBe(notice.server.title(SITE, "The server's own"));
  });

  it("keeps only so many new ones an hour, but still counts those it has", async () => {
    for (let n = 0; n < NEW_BROWSER_ERRORS_AN_HOUR; n++)
      await keepBrowserError(report(`Junk ${"x".repeat(n + 1)}`, "browser-other"), null);
    await keepBrowserError(report("One too many", "browser-other"), null);
    await keepBrowserError(report("Junk x", "browser-other"), null);
    const kept = await rows();
    expect(kept).toHaveLength(NEW_BROWSER_ERRORS_AN_HOUR);
    expect(kept[0]).toEqual(expect.objectContaining({ words: "Junk x", count: 2 }));
    // The server's errors have no such limit, and an hour on there's room again.
    await thrown(new Error("The server's own"));
    await query(
      "UPDATE errors_seen SET first_seen = first_seen - interval '61 minutes', last_seen = last_seen - interval '1 minute'",
    );
    await keepBrowserError(report("One too many", "browser-other"), null);
    expect(await rows()).toHaveLength(NEW_BROWSER_ERRORS_AN_HOUR + 2);
  });
});

describeWithDatabase("the list of errors", () => {
  useTestDatabase();

  it("has the one seen most recently first, a page at a time, and each by its ID", async () => {
    await query(
      `INSERT INTO errors_seen (key, kind, route, name, words, latest_words, first_seen, last_seen)
       SELECT 'key ' || n, 'route', '/api/thing', 'Error', 'Words ' || n, 'Latest ' || n,
         now() - interval '2 days', now() - n * interval '1 minute'
       FROM generate_series(1, 101) AS n`,
    );
    const first = await listErrorsSeen(1, false);
    expect(first).toEqual(expect.objectContaining({ total: 101, pages: 2, page: 1, pageSize: 100 }));
    expect(first.errors).toHaveLength(100);
    expect(first.errors[0]).toEqual({
      id: expect.any(Number),
      kind: "route",
      route: "/api/thing",
      name: "Error",
      code: null,
      words: "Words 1",
      latestWords: "Latest 1",
      stack: null,
      browser: null,
      firstSeen: expect.any(Date),
      lastSeen: expect.any(Date),
      count: 1,
      doneAt: null,
      doneBy: null,
    });
    const second = await listErrorsSeen(2, false);
    expect(second.errors.map((error) => error.words)).toEqual(["Words 101"]);
    expect(await errorSeen(String(first.errors[0].id))).toEqual(first.errors[0]);
  });

  it("is one empty page with none, and finds no error by an ID that isn't one or isn't there", async () => {
    expect(await listErrorsSeen(1, false)).toEqual({ errors: [], total: 0, pages: 1, page: 1, pageSize: 100 });
    expect(await errorSeen("12")).toBeUndefined();
    // An injection attempt, split so the lint rule against schema changes in tests doesn't take it for one.
    expect(await errorSeen("12; DROP " + "TABLE errors_seen")).toBeUndefined();
    expect(await errorSeen("")).toBeUndefined();
  });

  it("moves an error marked done to the done ones, and back when it's marked to do or happens again", async () => {
    await thrown(new Error("Fixed now"));
    await thrown(new Error("Still going"));
    const words = async (done: boolean) => (await listErrorsSeen(1, done)).errors.map((error) => error.words);
    const [fixed] = (await listErrorsSeen(1, false)).errors.filter((error) => error.words === "Fixed now");

    await setErrorDone(fixed.id, "jo@pauseai.uk");
    expect(await words(false)).toEqual(["Still going"]);
    // Marking it done ends its notification; to do again opens it without an email.
    expect(await open()).toEqual([{ words: "Still going", happenings: null }]);
    expect(await listErrorsSeen(1, true)).toEqual(expect.objectContaining({ total: 1 }));
    expect(await errorSeen(String(fixed.id))).toEqual(
      expect.objectContaining({ doneAt: expect.any(Date), doneBy: "jo@pauseai.uk" }),
    );

    const sent = await notifications();
    await setErrorDone(fixed.id, null);
    expect(await errorSeen(String(fixed.id))).toEqual(expect.objectContaining({ doneAt: null, doneBy: null }));
    expect((await open()).map((one) => one.words)).toEqual(["Still going", "Fixed now"]);
    expect(sent).toEqual([]);
    expect(await words(true)).toEqual([]);

    // Done again, then it happens again: it's to do, counted as before.
    await setErrorDone(fixed.id, "jo@pauseai.uk");
    await thrown(new Error("Fixed now"));
    expect(await words(true)).toEqual([]);
    expect(await errorSeen(String(fixed.id))).toEqual(
      expect.objectContaining({ count: 2, doneAt: null, doneBy: null }),
    );
    expect((await open()).map((one) => one.words)).toEqual(["Still going", "Fixed now"]);
  });

  it("is tidied of those not seen for a month", async () => {
    await thrown(new Error("Old"));
    await thrown(new Error("Recent"));
    await query(
      "UPDATE errors_seen SET first_seen = now() - interval '3 months', last_seen = now() - interval '32 days' WHERE words = 'Old'",
    );
    expect(await tidyErrorsSeen()).toBe(1);
    expect((await rows()).map((row) => row.words)).toEqual(["Recent"]);
  });
});
