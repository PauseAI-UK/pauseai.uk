import { staffHref } from "@/lib/staff-links";
import type { ErrorSeen } from "@/lib/oversight/errors-list.server";

// Errors as the staff pages show them, for the gallery and the tests: a
// Postgres error in a page, known by its code; a problem our code reported;
// a page that fell over in a browser; and something else a browser threw.
export const exampleErrorsSeen: ErrorSeen[] = [
  {
    id: 4,
    kind: "render",
    route: `${staffHref.politicians}/[id]`,
    name: "error",
    code: "23505 notes_pkey",
    words: "duplicate key value violates unique constraint <text>",
    latestWords: 'duplicate key value violates unique constraint "notes_pkey"',
    stack: [
      'error: duplicate key value violates unique constraint "notes_pkey"',
      "    at async query (.next/server/chunks/ssr/lib_server_db_ts_4f2a._.js:1:2345)",
      "    at async addNote (.next/server/chunks/ssr/lib_server_notes_ts_9c1b._.js:1:678)",
    ].join("\n"),
    browser: null,
    firstSeen: new Date("2026-11-03T09:12:00Z"),
    lastSeen: new Date("2026-11-10T16:40:00Z"),
    count: 12,
    doneAt: null,
    doneBy: null,
  },
  {
    id: 3,
    kind: "problem",
    route: "",
    name: "",
    code: null,
    words: "Turnstile couldn't be reached",
    latestWords: "Turnstile couldn't be reached: fetch failed (connect ETIMEDOUT 192.0.2.7:443)",
    stack: null,
    browser: null,
    firstSeen: new Date("2026-11-09T11:05:00Z"),
    lastSeen: new Date("2026-11-09T11:31:00Z"),
    count: 7,
    doneAt: null,
    doneBy: null,
  },
  {
    id: 2,
    kind: "browser-page",
    route: "/campaigns/<id>/write",
    name: "TypeError",
    code: null,
    words: "can't access property <text>, draft is undefined",
    latestWords: `can't access property "content", draft is undefined`,
    stack: [
      "LetterEditor@https://pauseai.example.org/_next/static/chunks/4f2a.js:1:2345",
      "renderWithHooks@https://pauseai.example.org/_next/static/chunks/9c1b.js:1:678",
    ].join("\n"),
    browser: "Firefox 131",
    firstSeen: new Date("2026-11-08T19:22:00Z"),
    lastSeen: new Date("2026-11-08T19:22:00Z"),
    count: 1,
    doneAt: null,
    doneBy: null,
  },
  {
    id: 1,
    kind: "browser-other",
    route: "/",
    name: "Error",
    code: null,
    words: "ResizeObserver loop completed with undelivered notifications.",
    latestWords: "ResizeObserver loop completed with undelivered notifications.",
    stack: "onResize@https://pauseai.example.org/_next/static/chunks/77aa.js:1:91",
    browser: "Safari 18",
    firstSeen: new Date("2026-10-20T08:00:00Z"),
    lastSeen: new Date("2026-11-07T21:14:00Z"),
    count: 31,
    doneAt: null,
    doneBy: null,
  },
];

/** The problem, marked done by an admin. */
export const exampleErrorDone: ErrorSeen = {
  ...exampleErrorsSeen[1],
  doneAt: new Date("2026-11-09T12:00:00Z"),
  doneBy: "jane.smith@pauseai.uk",
};
