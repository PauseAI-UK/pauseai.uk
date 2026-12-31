import { globSync } from "node:fs";
import { matchesGlob } from "node:path";
import { defineConfig, type OxlintConfig } from "oxlint";

type Override = NonNullable<OxlintConfig["overrides"]>[number];
type Rules = NonNullable<Override["rules"]>;

// The database's connection string: only lib/server/db.server.ts connects, and the
// test helper points it at a fresh database.
const DATABASE_URL_RULE = {
  selector: "MemberExpression[property.name='NETLIFY_DB_URL']",
  message: "Only lib/server/db.server.ts connects to the database. Query through it.",
};
// Only lib/server/db.server.ts imports the driver, Postgres.js. pg, which
// @netlify/database brings in, is banned everywhere.
const DRIVER_IMPORT = {
  name: "postgres",
  message: "Only lib/server/db.server.ts connects to the database. Query through it.",
};
const PG_IMPORT = {
  name: "pg",
  message: "The site's driver is Postgres.js, in lib/server/db.server.ts. Query through it.",
};

// Next keeps jsdom out of the server's bundle, and Node loads it, which on
// Netlify (AWS Lambda) fails: part of it is an ES module loaded with
// require(), which Lambda's Node refuses (tests/checks/lambda-require.test.ts).
const JSDOM_IMPORT = {
  name: "jsdom",
  message:
    'jsdom can\'t load on Netlify. Parse HTML with linkedom, as lib/press/page.ts does (docs/code-rules.md, "Server code").',
};

// A test runs on the schema the migrations make, so what it proves holds for
// the site's. Changing the schema to force an error proves only that a
// changed schema errs, and can leave the change behind for the next test.
const SCHEMA_CHANGE = String.raw`/\b(?:ALTER|DROP|CREATE)\s+(?:TABLE|CONSTRAINT|INDEX|TRIGGER|FUNCTION|VIEW)\b|DISABLE\s+TRIGGER|session_replication_role/i`;
const SCHEMA_CHANGE_MESSAGE =
  "Tests use the schema the migrations make. To reach a failure, inject it at a seam (mock the module with the real functions passed through); for old data, use an entry the schema allows.";
const SCHEMA_CHANGE_RULES = [
  { selector: `Literal[value=${SCHEMA_CHANGE}]`, message: SCHEMA_CHANGE_MESSAGE },
  { selector: `TemplateElement[value.raw=${SCHEMA_CHANGE}]`, message: SCHEMA_CHANGE_MESSAGE },
];

// A storyboard flow opens a bubble or a menu with openBubble
// (tests/storyboard/settle.ts), which waits for the scroll a bubble starts as
// it opens and returns what's open. A flow that presses the button and finds
// the popover by its selector can take its frame, or press inside the bubble,
// while the page still scrolls, so the selector is kept to settle.ts, and to
// frame.ts, which only asks whether one is open.
const OPEN_BUBBLE_MESSAGE =
  "Open a bubble with openBubble (tests/storyboard/settle.ts), which waits for the scroll it starts, and returns the open bubble.";
const OPEN_BUBBLE_RULES = [
  { selector: "Literal[value=/:popover-open/]", message: OPEN_BUBBLE_MESSAGE },
  { selector: "TemplateElement[value.raw=/:popover-open/]", message: OPEN_BUBBLE_MESSAGE },
];

// A flow reloads a page with reload (tests/storyboard/settle.ts), from the
// top. The browser puts a reloaded page back where it was scrolled, at a
// moment that depends on how far the page has loaded, so a frame after a
// reload of a scrolled page landed a few dozen pixels apart between runs.
const RELOAD_RULE = {
  selector: "CallExpression[callee.property.name='reload']",
  message:
    "Reload with reload (tests/storyboard/settle.ts), which scrolls to the top first, so the frame lands the same.",
};

// A flow scrolls to something with inView (tests/storyboard/settle.ts), which
// waits for the page to be at rest, puts it in the same place in the window
// wherever the page was, and lands on a whole pixel. Playwright's
// scrollIntoViewIfNeeded does nothing when it's on screen already, so a frame
// after it showed wherever the steps before left the page, which a full
// review's load moved by hundreds of pixels now and then. The DOM's own
// scrollIntoView, aimed while something above was still growing by a
// fraction of a pixel, put the frame a pixel off now and then.
const SCROLL_INTO_VIEW_RULE = {
  selector: "CallExpression[callee.property.name=/^scrollIntoView(IfNeeded)?$/]",
  message:
    "Scroll with inView (tests/storyboard/settle.ts), which waits for the page to be still and lands in the same place every time, so the frame does too.",
};

// A flow waits for the thing it's waiting for (tests/storyboard/settle.ts),
// never for a fixed time: a wait long enough on a quiet machine is too short
// under a full review's load. A timer with no delay only waits for the tasks
// already queued, the same on any machine, so it's allowed. A wait a flow
// makes on purpose, to outlast a delay of the site's own, says why in an
// eslint-disable comment.
const FIXED_WAIT_MESSAGE =
  "Wait for what the page does, not for a time: atRest, scrollSettled, hydrated and the rest in tests/storyboard/settle.ts, or expect.poll.";
const FIXED_WAIT_RULES = [
  { selector: "CallExpression[callee.property.name='waitForTimeout']", message: FIXED_WAIT_MESSAGE },
  {
    selector: "CallExpression[callee.name='setTimeout'][arguments.length>1]:not([arguments.1.value=0])",
    message: FIXED_WAIT_MESSAGE,
  },
];

// A flow puts the caret at the start or end of an editor with caretAtStart or
// caretAtEnd (tests/storyboard/editor-steps.ts), which wait until it's there.
// Ctrl+Home pressed by itself, straight after a click, lost to ProseMirror
// putting back the click's caret, and the words typed next went at the end.
const CARET_KEYS_RULE = {
  selector: "CallExpression[callee.property.name='press'] Literal[value=/^(Control|Meta|ControlOrMeta)\\+(Home|End)$/]",
  message:
    "Put the caret at an editor's start or end with caretAtStart or caretAtEnd (tests/storyboard/editor-steps.ts), which wait until it's there.",
};

// The site's settings are read from the environment only in
// lib/server/config.server.ts, which gives each one shape for every caller. The
// database's connection string has its own rule, above.
const PROCESS_ENV_RULE = {
  selector: "MemberExpression[object.name='process'][property.name='env'][parent.property.name!='NETLIFY_DB_URL']",
  message:
    "Read settings from config (lib/server/config.server.ts), which reads and normalises each environment variable.",
};

// React's cache() remembers only while React draws a page. In a Server
// Action or a route handler it does nothing, and each call is the first
// (https://react.dev/reference/react/cache). So it wraps a read that's safe
// to ask again, an async function, and never holds what later code depends
// on, which would be there in a page and missing in an action.
const REQUEST_STATE_RULE = {
  selector: "CallExpression[callee.name='cache'] > :matches(ArrowFunctionExpression, FunctionExpression)[async!=true]",
  message:
    "React's cache() remembers nothing in a Server Action or a route handler, so nothing kept in it can be depended on: hand the value to what needs it. It's for an async read that's safe to repeat.",
};

// The site's own address: every absolute URL on it, in an email or a
// redirect, comes from a Site (lib/site-url.server.ts), which uses the deploy's
// address. A request's own URL or Host is the wrong one on Netlify
// (main--pauseaiuk.netlify.app), and whoever sends the request can set it.
const SITE_URL_RULE = {
  selector: [
    "MemberExpression[property.name=/^(SITE_ORIGIN|siteOrigin)$/]",
    "MemberExpression[property.name='url'][object.name=/^req(uest)?$/]",
    "MemberExpression[property.name=/^(origin|host|hostname)$/][object.property.name='nextUrl']",
    "CallExpression[callee.property.name='get'][arguments.0.value=/^(host|origin|x-forwarded-host)$/i]",
  ].join(", "),
  message:
    "Build URLs on this site with a Site, from currentSite() in lib/site-url.server.ts. The request's own URL and Host are netlify.app on Netlify, and can be forged.",
};

// Outside services are called only from their bindings in
// lib/server/outside-services/, through outsideFetch, so a fixture build
// answers from lib/server/fixtures/ instead. Nothing else imports outsideFetch,
// and server code never calls fetch() itself.
const OUTSIDE = "lib/server/outside-services";
const OUTSIDE_FETCH_IMPORT = {
  group: ["**/outside-fetch.server"],
  importNames: ["outsideFetch"],
  message: `Outside services are called only from their bindings in ${OUTSIDE}/, each an OutsideBinding (outside-binding.server.ts there), which asks through outsideFetch. Use one, or add one there.`,
};
// An error's words go into the database by three ways: with a problem
// (problem()), as an error on the Errors page (errors-seen.server.ts), and
// in a column, with what kind of failure it was (keptError()). So what
// reads one back can tell a rate limit from an outage without reading the
// words. describeError(), which writes the words alone, is kept to the
// files allowed it below, each with why.
const DESCRIBE_ERROR_IMPORT = {
  group: ["**/problems.server"],
  importNames: ["describeError"],
  message:
    "To keep an error in a column, use keptError(), which keeps what kind of failure it was with its words. To report it, hand it to problem(). To log it, hand it to note().",
};
// console reaches only Netlify's logs, where nobody looks, so a failure
// written there is lost. Both of the ways to the log are in
// lib/server/problems.server.ts.
const CONSOLE_RULE = {
  selector: "MemberExpression[object.name='console']",
  message:
    "Report a failure with problem(), which keeps it, and write anything else to the log with note() (lib/server/problems.server.ts). In the browser, report an error with reportBrowserError (lib/browser-errors.ts).",
};

// A save that calls the server from an event, not a form's own action, goes
// through useSave, which says when it has failed. An async function written
// in place as an event's handler, or handed to a transition, is how one
// that doesn't gets written: what it throws is lost, or replaces the page.
const SAVE_MESSAGE =
  "Call the server from an event with useSave (components/ui/useSave.ts), which says when a save has failed; what an async function here throws is lost, or replaces the whole page.";
const SAVE_RULES = [
  {
    selector:
      "JSXAttribute[name.name=/^on[A-Z]/] > JSXExpressionContainer > :matches(ArrowFunctionExpression, FunctionExpression)[async=true]",
    message: SAVE_MESSAGE,
  },
  {
    selector:
      "CallExpression[callee.name=/^start/] > :matches(ArrowFunctionExpression, FunctionExpression)[async=true]",
    message: SAVE_MESSAGE,
  },
];

// A Server Action answers the one result shape (lib/form-result.ts), or
// always redirects, and says which where it's declared, so none returns
// nothing, a boolean or a shape of its own for its form to guess at. The
// selector reads the annotation as written, so the result isn't hidden
// behind a type alias; the reasons can be.
const ACTION =
  "Program:has(> ExpressionStatement[directive='use server']) > ExportNamedDeclaration > FunctionDeclaration";
const ACTION_ANSWERS = "returnType.typeAnnotation.typeArguments.params.0";
const ACTION_RULE = {
  selector: `${ACTION}:not([returnType.typeAnnotation.typeName.name='Promise']:matches([${ACTION_ANSWERS}.typeName.name='FormResult'], [${ACTION_ANSWERS}.type='TSNeverKeyword']))`,
  message:
    'A Server Action declares what it answers: Promise<FormResult<…>> (lib/form-result.ts), or Promise<never> for one that always redirects (docs/code-rules.md, "Errors").',
};

// A staff form that sends a Server Action is the kit's ResultForm, which
// says a refusal, and an action that threw, where the person is looking. A
// plain form loses the page to the error page, and has nowhere to say why.
// One with a `method` posts to an address, as logging in does, and is left.
const STAFF_FORM_RULES = [
  {
    selector:
      "JSXOpeningElement[name.name=/^(form|FormStack|FilterForm)$/]:not(:has(JSXAttribute[name.name='method'])) > JSXAttribute[name.name='action'] > JSXExpressionContainer",
    message:
      'A staff form that sends a Server Action is a ResultForm (ui/ResultForm), which says why it was refused, or that it failed (docs/code-rules.md, "Errors").',
  },
  {
    selector: "JSXElement[openingElement.name.name='ResultForm']:not(:has(JSXOpeningElement[name.name='Refusal']))",
    message: "A ResultForm has a <Refusal /> in it, where it says why it wasn't done.",
  },
];

// What an outside service's binding throws is an OutsideFailure, or its own
// subclass of it, so a caller can ask what kind of failure it was the same
// way for every service, and orFallback() can tell a service failing from a
// bug of ours.
const OUTSIDE_THROW_RULE = {
  selector: "ThrowStatement > NewExpression[callee.name='Error']",
  message: `An outside service's binding throws an OutsideFailure (${OUTSIDE}/outside-failure.server.ts): refusal() for an answer that isn't ok, notSet() for a key of ours that's missing, or new OutsideFailure() with its kind.`,
};

// A binding never takes an answer that isn't ok for an empty one: its ask()
// throws for it, so orFallback() reports the service failing, and a status
// that's an answer, such as a 404 for something that isn't there, is named in
// `answers`.
const NOT_OK_RULES = [
  {
    selector:
      "IfStatement[test.operator='!'][test.argument.property.name='ok'] > ReturnStatement, IfStatement[test.operator='!'][test.argument.property.name='ok'] > BlockStatement > ReturnStatement",
    message:
      "A binding doesn't return for an answer that isn't ok: ask() throws for it, so the service failing is reported, and a status the caller takes as an answer is named in `answers` (OutsideBinding, outside-binding.server.ts).",
  },
  {
    selector: "ConditionalExpression[test.property.name='ok']",
    message:
      "A binding doesn't give a value for an answer that isn't ok: ask() throws for it, so the service failing is reported, and a status the caller takes as an answer is named in `answers` (OutsideBinding, outside-binding.server.ts).",
  },
];

// Every field a binding reads of an answer is one its shape describes (the
// class's json(), outside-binding.server.ts), so a service that renames one
// fails as it's read, naming the field, rather than reading as empty. So
// nothing in a binding reads JSON past the class, or tells TypeScript what
// an answer has. The three files a binding asks
// through are where that's done, once (`trusted`).
const ANSWER_RULES = [
  {
    selector: "CallExpression[callee.property.name='json'][arguments.length=0]",
    message: "Read an answer's JSON with the binding's json(res, shape), which checks it has the fields we read.",
  },
  {
    selector: "CallExpression[callee.object.name='JSON'][callee.property.name='parse']",
    message:
      "Read an answer's JSON with the binding's json(res, shape), which checks it has the fields we read, or, for JSON inside an answer, parseJsonIfAny() and a shape (shaped(), outside-failure.server.ts).",
  },
  {
    selector: "TSAsExpression:not([typeAnnotation.typeName.name='const'])",
    message:
      "A binding doesn't say what an answer has with `as`: describe its fields in a shape, which checks they're there (json(), outside-binding.server.ts).",
  },
];

// A shape that takes anything as a type of our choosing checks nothing.
// z.unknown() takes anything too, but as unknown, so the code has to look.
const SHAPE_RULE = {
  selector: "MemberExpression[object.name='z'][property.name=/^(any|custom)$/]",
  message: "Say what the field holds: z.any() and z.custom() check nothing. For one that can be anything, z.unknown().",
};

// Nothing calls fetch() itself. The server calls an outside service through
// its binding, so a fixture build can answer instead. The browser asks the
// site's own routes through lib/ask-server.ts, which throws on an answer
// that isn't ok, so no form takes a failure for an answer.
const FETCH_RULE = {
  selector: "CallExpression[callee.name='fetch']",
  message: `In the browser, ask the site's own routes with getJson() or postJson() (lib/ask-server.ts), which check the answer's status. On the server, call outside services from a binding in ${OUTSIDE}/, through outsideFetch, so fixture builds can answer instead.`,
};

// Each service's API is named only in its own binding. `service` is its
// binding's (OUTSIDE_SERVICES), and `host` a regular expression over strings
// in the code, where "." also stands for "/", which names every host the
// binding asks (tests/checks/outside-bindings.test.ts). A binding whose
// hosts are named elsewhere too, as Parliament's are by the pages that link
// to it, has none here, and is fetched only from its binding like every
// other service.
type Service = { service: string; name: string; files: string[]; host: string; why?: string };
export const SERVICES: Service[] = [
  // Luma's API, and the data an event's page loads, not its event pages, which are ordinary links.
  {
    service: "luma",
    name: "Luma's API",
    files: ["luma-api.server.ts", "luma-calendar.server.ts", "luma-guests.server.ts", "luma-public.server.ts"],
    host: "api2\\.luma\\.com|public-api\\.luma\\.com|api\\.lu\\.ma",
    why: "and its key stays on the server",
  },
  {
    service: "postmark",
    name: "Postmark",
    files: ["postmark.server.ts"],
    host: "api\\.postmarkapp\\.com",
    why: "and email is sent with send() from lib/email/sending.server.ts",
  },
  {
    service: "gmail",
    name: "Google's OAuth and Gmail",
    files: ["gmail.server.ts"],
    host: "oauth2\\.googleapis\\.com|gmail\\.googleapis\\.com|openidconnect\\.googleapis\\.com|accounts\\.google\\.com.o.oauth2",
    why: "and email is sent with send() from lib/email/sending.server.ts",
  },
  { service: "postcodes", name: "postcodes.io", files: ["postcodes.server.ts"], host: "api\\.postcodes\\.io" },
  { service: "photon", name: "Photon", files: ["photon.server.ts"], host: "photon\\.komoot\\.io" },
  // GeoNames' files of postal codes, not links to geonames.org in pages.
  {
    service: "geonames",
    name: "GeoNames' postal codes",
    files: ["geonames.server.ts"],
    host: "download\\.geonames\\.org",
  },
  {
    service: "anthropic",
    name: "Anthropic's API",
    files: ["anthropic.server.ts"],
    host: "api\\.anthropic\\.com",
    why: "and its key stays on the server",
  },
  // Google News's search and its article links, not links to news.google.com in pages.
  {
    service: "google-news",
    name: "Google News",
    files: ["google-news.server.ts"],
    host: "news\\.google\\.com.(?:rss|articles|_)",
  },
  // Stripe's API, not the donate links, which are payment pages on donate.stripe.com.
  {
    service: "stripe",
    name: "Stripe's API",
    files: ["stripe.server.ts"],
    host: "api\\.stripe\\.com",
    why: "and its key stays on the server",
  },
  // Turnstile's server-side check, not the widget's script, which the browser loads.
  {
    service: "turnstile",
    name: "Turnstile",
    files: ["turnstile.server.ts"],
    host: "challenges\\.cloudflare\\.com.turnstile.v0.siteverify",
  },
  {
    service: "map-tiles",
    name: "OpenStreetMap's tiles",
    files: ["map-tiles.server.ts"],
    host: "tile\\.openstreetmap\\.org",
  },
  {
    service: "whatsapp",
    name: "WhatsApp's Cloud API",
    files: ["whatsapp.server.ts"],
    host: "graph\\.facebook\\.com",
    why: "and its token stays on the server",
  },
  // CiviCRM's API, not its contacts' pages, which staff are linked to.
  {
    service: "civicrm",
    name: "CiviCRM's API",
    files: ["civicrm.server.ts"],
    host: "crm\\.pauseai\\.info.civicrm.ajax",
    why: "and its key stays on the server",
  },
].map((service) => ({ ...service, files: service.files.map((file) => `${OUTSIDE}/${file}`) }));

const hostRule = ({ name, files, host, why }: Service) => ({
  selector: `Literal[value=/${host}/], TemplateElement[value.raw=/${host}/]`,
  message: `${name} is called only from ${files.join(" and ")}${why ? `, ${why}` : ""}.`,
});

// Email goes out only through sendWith() in lib/email/email.server.ts, which skips
// blocked addresses and records each send, so a bounce can be traced to
// what was sent. Only it uses Postmark's binding to send or unblock.
const POSTMARK_IMPORT = {
  group: ["**/postmark.server"],
  importNames: ["sendEmail", "unsuppress"],
  message:
    "Send email with send() from lib/email/sending.server.ts, which skips blocked addresses and records each send; unblock with unblock() from lib/oversight/delivery-problems.server.ts.",
};
const GMAIL_IMPORT = {
  group: ["**/gmail.server"],
  importNames: ["sendGmail"],
  message:
    "Send email with send() from lib/email/sending.server.ts, which skips blocked addresses and records each send.",
};

// Packages that make their own requests, which a fixture build can't
// answer: Node's network modules, HTTP clients, and services' own SDKs.
// Postmark and Airtable are called over their HTTP APIs, not their SDKs.
// From Node's net, what only reads addresses, and asks nothing, is allowed.
const NET_ADDRESSES = ["BlockList", "isIP", "isIPv4", "isIPv6"];
const NETWORK_IMPORTS = [
  "http",
  "https",
  "net",
  "tls",
  "node:http",
  "node:https",
  "node:net",
  "node:tls",
  "undici",
  "axios",
  "node-fetch",
  "got",
  "ky",
  "postmark",
  "airtable",
].map((name) => ({
  name,
  ...(name === "net" || name === "node:net" ? { allowImportNames: NET_ADDRESSES } : {}),
  message: `Call outside services from a binding in ${OUTSIDE}/, through outsideFetch, so fixture builds can answer instead.`,
}));

/**
 * no-restricted-syntax and no-restricted-imports for the site's own code:
 * everything above, but for what the file is allowed. `service` may name
 * its own API; `fetch` may call fetch() (the browser's one helper for it, and
 * the server's); `outsideFetch` may import it; `sendEmail`
 * may use Postmark's binding to send. `describeError` may import it. `fakes` may name every service's API,
 * as the fixtures answer for each. `env` may read process.env. `console` may write to the log. `binding` is an
 * outside service's, which throws only an OutsideFailure. `asyncHandlers`
 * may write an async function in place as a handler or a transition. `staff` adds the staff pages' rules for links
 * that look like buttons, and for forms that send a Server Action. `undici` may import undici, the library Node's
 * fetch is built on, for a pool to give fetch.
 */
function siteCodeRules({
  service,
  fakes = false,
  env = false,
  siteUrl = false,
  requestState = false,
  database = false,
  fetch = false,
  outsideFetch = false,
  sendEmail = false,
  describeError = false,
  console = false,
  asyncHandlers = false,
  staff = false,
  binding = false,
  trusted = false,
  undici = false,
}: Allowances): Rules {
  return {
    "site/no-restricted-syntax": [
      "error",
      ...(database ? [] : [DATABASE_URL_RULE]),
      ...(env ? [] : [PROCESS_ENV_RULE]),
      ...(siteUrl ? [] : [SITE_URL_RULE]),
      ...(requestState ? [] : [REQUEST_STATE_RULE]),
      ...(fakes ? [] : SERVICES.filter((other) => other !== service).map(hostRule)),
      ...(fetch ? [] : [FETCH_RULE]),
      ...(console ? [] : [CONSOLE_RULE]),
      ...(asyncHandlers ? [] : SAVE_RULES),
      ...(binding ? [OUTSIDE_THROW_RULE, ...NOT_OK_RULES] : []),
      ...(binding && !trusted ? ANSWER_RULES : []),
      SHAPE_RULE,
      ACTION_RULE,
      ...EXTERNAL_LINK_RULES,
      ...(staff ? [...STAFF_BUTTON_LINK_RULES, ...STAFF_FORM_RULES] : []),
    ],
    "site/no-restricted-imports": [
      "error",
      {
        paths: [
          PG_IMPORT,
          ...(database ? [] : [DRIVER_IMPORT]),
          JSDOM_IMPORT,
          ...NETWORK_IMPORTS.filter((path) => !(undici && path.name === "undici")),
        ],
        patterns: [
          ...(sendEmail ? [] : [POSTMARK_IMPORT, GMAIL_IMPORT]),
          ...(outsideFetch ? [] : [OUTSIDE_FETCH_IMPORT]),
          ...(describeError ? [] : [DESCRIBE_ERROR_IMPORT]),
        ],
      },
    ],
  };
}

/** What a set of the site's files is allowed (siteCodeRules()), and which files. */
type Allowances = {
  service?: Service;
  fakes?: boolean;
  env?: boolean;
  siteUrl?: boolean;
  requestState?: boolean;
  database?: boolean;
  fetch?: boolean;
  outsideFetch?: boolean;
  sendEmail?: boolean;
  describeError?: boolean;
  console?: boolean;
  asyncHandlers?: boolean;
  staff?: boolean;
  binding?: boolean;
  /** One of the files a binding asks through, which alone read an answer as it comes (ANSWER_RULES). */
  trusted?: boolean;
  undici?: boolean;
};
export type SiteCodeBlock = Allowances & { files: string[] };

/** The site's own tests, which siteCodeRules() leaves out. */
const TESTS = "**/*.test.{ts,tsx}";

/**
 * What a file is allowed (siteCodeRules()'s options): what every one of
 * `blocks` whose `files` cover it allows, together. A `service` is the last
 * one's that names one.
 *
 * @param file relative to the repo, with forward slashes
 */
export function allowancesOf(blocks: SiteCodeBlock[], file: string): Allowances {
  const allowed: Record<string, unknown> = {};
  for (const { files, ...allowances } of blocks) {
    if (!files.some((glob) => matchesGlob(file, glob))) continue;
    for (const [name, value] of Object.entries(allowances)) if (value) allowed[name] = value;
  }
  return allowed;
}

/** A key that's the same for two files with the same allowances. */
const allowanceKey = (allowed: Allowances) =>
  JSON.stringify(
    Object.entries(allowed)
      .map(([name, value]): [string, unknown] => [name, name === "service" ? (value as Service).name : value])
      .sort(([a], [b]) => a.localeCompare(b)),
  );

/** A path as a glob that matches only it. */
const exactly = (path: string) => path.replace(/[[\]{}*?!]/g, (c) => `[${c}]`);

/**
 * The overrides that give the site's own code siteCodeRules(), each file
 * with what every block covering it allows (allowancesOf), so a block adds
 * to a file's allowances and never replaces another's: a list of files
 * drawn from several blocks can be one more block. The first of `blocks`
 * covers every file and allows nothing.
 *
 * Oxlint gives a rule the options of the last override that sets it, so
 * each file has one override of its own allowances: one for each set some
 * file in `files` (the site's code as it is when Oxlint loads this) has,
 * naming the files with that set.
 *
 * @param files relative to the repo, with forward slashes
 */
export function siteCodeOverrides(blocks: SiteCodeBlock[], files: string[]): Override[] {
  const sets = new Map<string, { allowed: Allowances; files: string[] }>();
  for (const file of files) {
    const allowed = allowancesOf(blocks, file);
    if (!Object.keys(allowed).length) continue;
    const key = allowanceKey(allowed);
    if (!sets.has(key)) sets.set(key, { allowed, files: [] });
    sets.get(key)!.files.push(exactly(file));
  }
  return [
    { files: blocks[0].files, excludeFiles: [TESTS], rules: siteCodeRules({}) },
    ...[...sets.values()].map(({ allowed, files }) => ({ files, rules: siteCodeRules(allowed) })),
  ];
}

// Components show state through what they render. Finding the page's
// elements and editing them directly goes behind React's back: it can
// re-render over the change, and the page's state ends up split between
// React and the DOM. Hold the state in React (useState, context) instead,
// and use a ref for an element an effect has to measure or observe.
const DOM_EDIT_MESSAGE =
  "Render this from React state, not by editing the page directly. See DIRECT_DOM_EDITS in oxlint.config.ts.";
const DIRECT_DOM_EDITS = [
  // Looking elements up across the page. Inside a ref's element is fine.
  ...[
    "querySelector",
    "querySelectorAll",
    "getElementById",
    "getElementsByClassName",
    "getElementsByTagName",
    "getElementsByName",
  ].map((property) => ({ object: "document", property, message: DOM_EDIT_MESSAGE })),
  // Changing elements, wherever they came from.
  ...[
    "classList",
    "setAttribute",
    "removeAttribute",
    "toggleAttribute",
    "innerHTML",
    "outerHTML",
    "insertAdjacentHTML",
  ].map((property) => ({ property, message: DOM_EDIT_MESSAGE })),
];
// Written before the rule, and still editing the page directly. Take a file
// off this list when it's converted; don't add to it.
const UNCONVERTED_DOM_EDITS = [
  "app/(sites)/pauseai-uk/(site)/_components/HeroMarqueeEffects.tsx",
  "app/(sites)/pauseai-uk/(site)/future-of-workforce-inquiry/_components/FootnoteTooltips.tsx",
  "components/layout/FooterYear.tsx",
  "components/layout/NoAnalytics.tsx",
];

// Every link out of the site opens in a new tab, and sends no referrer: the
// visitor keeps their place here (docs/style-guide.md, "Links"). The first
// catches an <a> with a literal outside URL and no target="_blank"; the second
// any <a target="_blank"> whose rel lacks noreferrer. An href that's an
// expression (href={site.shopUrl}) can't be checked here, so it's on the
// writer. Component tests are exempt below.
const EXTERNAL_LINK_RULES = [
  {
    selector:
      "JSXOpeningElement[name.name='a']:has(JSXAttribute[name.name='href'] > Literal[value=/^https?:/]):not(:has(JSXAttribute[name.name='target'] > Literal[value='_blank']))",
    message:
      'A link out of the site opens in a new tab: add target="_blank" rel="noreferrer" (docs/style-guide.md, "Links").',
  },
  {
    selector:
      "JSXOpeningElement[name.name='a']:has(JSXAttribute[name.name='target'] > Literal[value='_blank']):not(:has(JSXAttribute[name.name='rel'] > Literal[value=/noreferrer/]))",
    message: 'A link that opens in a new tab sends no referrer: add rel="noreferrer" (docs/style-guide.md, "Links").',
  },
];

// The staff pages' links show they're waiting for the next page: a link is
// ui/StaffLink, which runs its navigation as a transition and shows the line
// along the top, never next/link alone; and one that looks like a button is
// a StaffLink with buttonClass, not a plain <a> (docs/style-guide.md,
// "Buttons that wait"). StaffLink itself, and tests, are exempt below.
const STAFF_LINK_IMPORT = {
  name: "next/link",
  message:
    'In the staff pages, link with ui/StaffLink, which shows the line along the top while the next page comes (docs/style-guide.md, "Buttons that wait").',
};
const STAFF_BUTTON_LINK_RULES = [
  {
    selector:
      "JSXOpeningElement[name.name=/^(a|Link)$/]:has(JSXAttribute[name.name='className'] CallExpression[callee.name='buttonClass'])",
    message:
      'A link that looks like a button is a StaffLink with buttonClass, so it shows it\'s waiting for the next page (docs/style-guide.md, "Buttons that wait").',
  },
];

// Which folders may import which (docs/code-rules.md, "Imports"). lib/ is logic
// and data, so it imports neither components nor routes; the site's
// content in lib/content/ is written partly in JSX, so it may use
// components. Code is shared between routes from components/ or lib/, or
// from a _components/ folder above both, by a relative path: never from
// another route's folder, by the @/app/ alias or by a relative path that
// climbs into one. The component gallery imports every route's components
// to show them. Tests may reach across, to load what they test. These use
// no-restricted-imports under a name of their own (oxlint-plugin.mjs), so
// they're independent of the per-file lists in siteCodeRules().
const ROUTE_IMPORTS = [
  {
    group: ["@/app", "@/app/**"],
    message:
      "Share code between routes from components/ or lib/, or from a _components/ folder above both. See LAYERS in oxlint.config.ts.",
  },
  {
    regex: "^(\\./|(\\.\\./)+)(?!_components/|\\.\\./)[^/]+/(.*/)?_components(/|$)",
    message:
      "That's another route's _components/. Share code between routes from components/ or lib/, or from a _components/ folder above both.",
  },
];
// What the organisations' sites share, the sections in app/(sites)/_components/,
// has no organisation's content of its own: each site's page hands a section
// its words and pictures (docs/code-rules.md, "Organisations"). A type
// from an organisation's content costs nothing at run time.
const ORGANISATION_CONTENT = {
  regex: "^@/lib/content/[^/]+/",
  allowTypeImports: true,
  message:
    "What two sites share reads no organisation's content: the page that draws it hands it in. See LAYERS in oxlint.config.ts.",
};
// The site's code never imports tests/, which isn't part of the site: what a
// fixture build answers with instead of the outside services is in
// lib/server/fixtures/. The component gallery, a page of the site, is held
// to it too.
const TESTS_IMPORTS = [
  {
    group: ["@/tests", "@/tests/**"],
    message: "The site's code doesn't import tests/. What a fixture build needs goes in lib/server/fixtures/.",
  },
  {
    regex: "^(\\.\\./)+tests(/|$)",
    message: "The site's code doesn't import tests/. What a fixture build needs goes in lib/server/fixtures/.",
  },
];
const COMPONENT_IMPORTS = {
  group: ["@/components", "@/components/**"],
  message: "lib/ is logic and data, without React components. See LAYERS in oxlint.config.ts.",
};
// A page that sends people elsewhere does it in its organisation's
// redirects (lib/redirects.ts), not with redirect() while rendering: on a click within the
// site, a page that redirects leaves the layout's header and footer with
// nothing between them for a moment.
const PAGE_REDIRECT = {
  name: "next/navigation",
  importNames: ["redirect", "permanentRedirect"],
  message:
    "Send people elsewhere from the organisation's redirects in lib/redirects.ts, or, for a redirect that depends on the request, a lib/ helper the page calls first: a page that redirects while rendering shows the layout empty for a moment on a client-side navigation.",
};

// The staff interface's features (docs/code-structure.md, "Feature folders").
// Each has a folder of components, app/(staff)/staff/_components/<feature>/,
// and a folder of logic, lib/<feature>/, and is listed here with the features
// it may use. A feature's files may import the staff kit (ui/) and frame
// (shell/), their own folders, the listed features' folders, and what every
// feature stands on: lib/'s top-level files, lib/server/, lib/content/ and
// lib/email-parsing/, and components/. Of the folders beside theirs, they
// may import only those. Their tests and gallery examples may reach across.
const STAFF_COMPONENTS = "app/(staff)/staff/_components";
/** Each staff feature, with the features it may use. */
export type Features = Record<string, string[]>;
export const FEATURES: Features = {
  // What a notification is, its strips and who watches what. Opening one emails it, so that's in email, above.
  notifications: [],
  email: ["notifications"],
  accounts: ["email", "notifications"],
  notes: ["accounts"],
  events: ["accounts", "email", "notifications", "supporters", "keys"],
  conferences: ["accounts", "email", "notifications", "events", "supporters", "mailings"],
  "open-letters": ["accounts", "email", "supporters"],
  supporters: ["accounts", "email", "politicians", "letters"],
  erasure: ["accounts", "email", "supporters", "letters"],
  politicians: ["accounts", "email", "notifications", "notes", "letters", "asks"],
  asks: ["accounts"],
  mailings: ["accounts", "email", "notifications", "asks", "politicians", "letters"],
  campaigns: ["accounts", "email", "notifications", "asks", "politicians", "letters", "mailings"],
  letters: ["accounts", "email", "notifications", "asks"],
  broadcasts: [
    "accounts",
    "email",
    "notifications",
    "asks",
    "supporters",
    "politicians",
    "letters",
    "mailings",
    "campaigns",
  ],
  oversight: ["accounts", "email", "notifications", "asks", "supporters", "politicians", "letters", "broadcasts"],
  dashboard: ["accounts", "asks", "supporters", "letters"],
  press: ["accounts", "email", "notifications"],
  // The Keys page, whose cards show a job's mark and how its run stands.
  keys: ["accounts", "jobs"],
  jobs: [
    "accounts",
    "email",
    "notifications",
    "asks",
    "events",
    "conferences",
    "supporters",
    "politicians",
    "letters",
    "mailings",
    "campaigns",
    "broadcasts",
    "open-letters",
    "oversight",
    "press",
  ],
};
/** Each feature's folder of logic, lib/<feature>, where its server code is, beside lib/server/. */
export const featureLibFolders = () => Object.keys(FEATURES).map((feature) => `lib/${feature}`);
// lib/'s folders that every feature stands on.
const SHARED_LIB = ["server", "content", "email-parsing"];
// The staff kit and the staff pages' frame, which every feature's components use.
const SHARED_COMPONENTS = ["ui", "shell"];

/** A regular expression for any of `names` as a whole folder name. */
const anyOf = (names: string[]) => names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");

/**
 * The imports a feature's files may not make: a folder of lib/, or a folder
 * beside its own, that's neither shared nor one of the features it uses.
 * lib/'s top-level files, and the top of _components/, are open to all.
 */
function featureImports(feature: string, uses: string[]) {
  const why = `${feature} may use only ${uses.length ? uses.join(", ") : "no other feature"} (FEATURES in oxlint.config.ts). Move what it needs into a folder it may use, or list the feature it needs there.`;
  const libFolders = anyOf([...SHARED_LIB, feature, ...uses]);
  return [
    { regex: `^@/lib/(?!(${libFolders})/)[^/]+/`, message: `That's another feature's lib/ folder. ${why}` },
    {
      // A relative path from lib/<feature>/ or _components/<feature>/ to a folder beside it.
      regex: `^\\.\\./(?!(${anyOf([...SHARED_LIB, ...SHARED_COMPONENTS, ...uses])})/)[^/]+/`,
      message: `That's another feature's folder. ${why}`,
    },
  ];
}

/**
 * The blocks that hold each feature to the features it uses: one for its
 * components and one for its logic. Each repeats the lists of the LAYERS
 * blocks above it, which it would otherwise replace.
 */
export function featureLayers(features: Features): Layer[] {
  return Object.entries(features).flatMap(([feature, uses]) => [
    {
      files: [`${STAFF_COMPONENTS}/${feature}/**/*.{ts,tsx}`],
      patterns: [...ROUTE_IMPORTS, ...featureImports(feature, uses)],
      paths: [STAFF_LINK_IMPORT],
    },
    {
      files: [`lib/${feature}/**/*.{ts,tsx}`],
      patterns: [...ROUTE_IMPORTS, COMPONENT_IMPORTS, ...featureImports(feature, uses)],
    },
  ]);
}

/**
 * The block that holds what every feature stands on, lib/'s top-level files
 * and lib/server/, to no feature's code: of a feature's folder it may import
 * only types, which cost nothing at run time. It repeats the lists of the
 * LAYERS blocks above it, which it would otherwise replace.
 */
export function belowFeaturesLayer(features: Features): Layer {
  const folders = anyOf(Object.keys(features));
  const message =
    'What every feature stands on imports no feature\'s code, only its types (docs/code-structure.md, "What every feature stands on"). Move what it needs into the feature, or have the feature hand it in.';
  return {
    files: ["lib/*.{ts,tsx}", "lib/server/**/*.{ts,tsx}"],
    patterns: [
      ...ROUTE_IMPORTS,
      COMPONENT_IMPORTS,
      { regex: `^@/lib/(${folders})/`, allowTypeImports: true, message },
      // A relative path from lib/ or from a folder of lib/server/ to a feature's folder.
      { regex: `^(\\./|(\\.\\./)+)(${folders})/`, allowTypeImports: true, message },
    ],
  };
}

// A component's gallery examples, beside it (docs/testing.md, "The component gallery"): part of the gallery.
const GALLERY_BESIDE = "**/*.gallery{,.client}.tsx";

/** A set of files, and the imports they may not make: no-restricted-imports' options. */
export type Layer = { files: string[]; ignores?: string[]; patterns: object[]; paths?: object[] };

/**
 * site/layer-imports for each of `layers`, leaving out tests and the
 * gallery, which may reach across; and the gallery's own.
 */
export function importRules(layers: Layer[]): Override[] {
  return layers
    .map(({ files, ignores = [], patterns, paths = [] }): Override => ({
      files,
      excludeFiles: ["**/*.test.{ts,tsx}", "app/(sites)/pauseai-uk/(tools)/gallery/**", GALLERY_BESIDE, ...ignores],
      rules: {
        "site/layer-imports": ["error", { patterns: [...patterns, ...TESTS_IMPORTS], paths }],
      },
    }))
    .concat({
      files: ["app/(sites)/pauseai-uk/(tools)/gallery/**/*.{ts,tsx}", GALLERY_BESIDE],
      excludeFiles: ["**/*.test.{ts,tsx}"],
      rules: { "site/layer-imports": ["error", { patterns: TESTS_IMPORTS }] },
    });
}
const LAYERS: Layer[] = [
  { files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}", "lib/**/*.{ts,tsx}"], patterns: ROUTE_IMPORTS },
  { files: ["app/**/page.tsx"], patterns: ROUTE_IMPORTS, paths: [PAGE_REDIRECT] },
  // The sites' shared sections', after the first, whose list they'd replace, so they keep it.
  { files: ["app/(sites)/_components/**/*.{ts,tsx}"], patterns: [...ROUTE_IMPORTS, ORGANISATION_CONTENT] },
  { files: ["lib/**/*.{ts,tsx}"], ignores: ["lib/content/**"], patterns: [...ROUTE_IMPORTS, COMPONENT_IMPORTS] },
  // The staff pages', after the two above, whose lists they'd replace, so they keep them.
  {
    files: ["app/(staff)/**/*.{ts,tsx}"],
    ignores: ["app/(staff)/staff/_components/ui/StaffLink.tsx"],
    patterns: ROUTE_IMPORTS,
    paths: [STAFF_LINK_IMPORT],
  },
  { files: ["app/(staff)/**/page.tsx"], patterns: ROUTE_IMPORTS, paths: [PAGE_REDIRECT, STAFF_LINK_IMPORT] },
  // What every feature stands on, and then each feature's, after all of the above.
  belowFeaturesLayer(FEATURES),
  ...featureLayers(FEATURES),
];

// The rules for what goes wrong that need the types, which Oxlint's
// type-aware mode gives from tsconfig (docs/code-rules.md, "Errors"). None
// refuses a promise used where its value was meant, as in
// `Boolean(promise)`, and a rule of our own in oxlint-plugin.mjs isn't given
// the types, so the type check finds it (scripts/typecheck.mjs, which says
// when to move it here).
const TYPED_RULES: Rules = {
  // A promise nobody waits for fails silently: its rejection reaches only
  // the console, where nobody looks. One that's meant to run on its own says
  // so with `void`.
  "typescript/no-floating-promises": "error",
};

// The backup is a package of its own (backup/README.md), with its own way of
// saying what went wrong, so these leave it out.
const TYPED_SITE_RULES: Rules = {
  // A promise handed to something that takes none, such as a timer or a
  // prop typed to return nothing, fails as silently as one nobody waits for.
  // An async handler that's meant to run on its own says so:
  // `onClick={() => void copy()}`.
  "typescript/no-misused-promises": "error",
  // A switch over a set of codes handles every one, or says with a default
  // that the rest are alike, so a new code fails here at each place that
  // must decide what to do about it.
  "typescript/switch-exhaustiveness-check": ["error", { considerDefaultExhaustiveForUnions: true }],
  // What's thrown, or rejected with, is an Error, so whatever catches it has
  // a message, a stack and a cause; and what a .catch() is handed is unknown
  // until it's checked, as a catch block's is.
  "typescript/only-throw-error": "error",
  "typescript/prefer-promise-reject-errors": "error",
  "typescript/use-unknown-in-catch-callback-variable": "error",
  // An error put into a sentence as it is loses its cause, and an object
  // becomes "[object Object]": describeError() says an error in words.
  "typescript/restrict-template-expressions": "error",
};

// The rules of Next's lint presets (core web vitals, and TypeScript's), as
// Oxlint names them: React's, the React Compiler's, Next's, accessibility's
// and typescript-eslint's recommended. Next's no-html-link-for-pages is left
// out, as it's for a pages/ folder, which the site hasn't got.
const NEXT_RULES: Rules = {
  "react/display-name": "error",
  "react/jsx-key": "error",
  "react/jsx-no-comment-textnodes": "error",
  "react/jsx-no-duplicate-props": "error",
  "react/jsx-no-undef": "error",
  "react/no-children-prop": "error",
  "react/no-danger-with-children": "error",
  "react/no-direct-mutation-state": "error",
  "react/no-find-dom-node": "error",
  "react/no-is-mounted": "error",
  "react/no-render-return-value": "error",
  "react/no-string-refs": "error",
  "react/no-unescaped-entities": "error",
  "react/require-render-return": "error",
  "react/rules-of-hooks": "error",
  "react/exhaustive-deps": "error",
  "react/static-components": "error",
  "react/use-memo": "error",
  "react/preserve-manual-memoization": "error",
  "react/incompatible-library": "error",
  "react/immutability": "error",
  "react/globals": "error",
  "react/refs": "error",
  "react/set-state-in-effect": "error",
  "react/error-boundaries": "error",
  "react/purity": "error",
  "react/set-state-in-render": "error",
  "react/unsupported-syntax": "error",
  "nextjs/google-font-display": "error",
  "nextjs/google-font-preconnect": "error",
  "nextjs/next-script-for-ga": "error",
  "nextjs/no-async-client-component": "error",
  "nextjs/no-before-interactive-script-outside-document": "error",
  "nextjs/no-css-tags": "error",
  "nextjs/no-head-element": "error",
  "nextjs/no-img-element": "error",
  "nextjs/no-page-custom-font": "error",
  "nextjs/no-styled-jsx-in-document": "error",
  "nextjs/no-sync-scripts": "error",
  "nextjs/no-title-in-document-head": "error",
  "nextjs/no-typos": "error",
  "nextjs/no-unwanted-polyfillio": "error",
  "nextjs/inline-script-id": "error",
  "nextjs/no-assign-module-variable": "error",
  "nextjs/no-document-import-in-page": "error",
  "nextjs/no-duplicate-head": "error",
  "nextjs/no-head-import-in-document": "error",
  "nextjs/no-script-component-in-head": "error",
  "import/no-anonymous-default-export": "error",
  "jsx-a11y/alt-text": ["error", { elements: ["img"], img: ["Image"] }],
  "jsx-a11y/aria-props": "error",
  "jsx-a11y/aria-proptypes": "error",
  "jsx-a11y/aria-unsupported-elements": "error",
  "jsx-a11y/role-has-required-aria-props": "error",
  "jsx-a11y/role-supports-aria-props": "error",
  "typescript/ban-ts-comment": "error",
  "eslint/no-array-constructor": "error",
  "typescript/no-duplicate-enum-values": "error",
  "typescript/no-empty-object-type": "error",
  "typescript/no-explicit-any": "error",
  "typescript/no-extra-non-null-assertion": "error",
  "typescript/no-namespace": "error",
  "typescript/no-non-null-asserted-optional-chain": "error",
  "typescript/no-require-imports": "error",
  "typescript/no-this-alias": "error",
  "typescript/no-unnecessary-type-constraint": "error",
  "typescript/no-unsafe-declaration-merging": "error",
  "typescript/no-unsafe-function-type": "error",
  "eslint/no-unused-expressions": [
    "error",
    { allowShortCircuit: false, allowTaggedTemplates: false, allowTernary: false },
  ],
  "eslint/no-unused-vars": "error",
  "typescript/no-wrapper-object-types": "error",
  "typescript/prefer-as-const": "error",
  "typescript/prefer-namespace-keyword": "error",
  "typescript/triple-slash-reference": "error",
  // Two of those that Oxlint lacks, from ESLint's plugins (oxlint-plugin.mjs).
  "site/no-deprecated": "error",
  "site/no-location-assign-relative-destination": "error",
};

// What typescript-eslint's recommended turns on for TypeScript's files only.
const TS_FILE_RULES: Rules = {
  "eslint/no-var": "error",
  "eslint/prefer-const": ["error", { destructuring: "any", ignoreReadBeforeAssign: false }],
  "eslint/prefer-rest-params": "error",
  "eslint/prefer-spread": "error",
};

// The site's own code, and what each set of its files is allowed
// (siteCodeRules()'s options). A file gets what every block covering it
// allows (siteCodeOverrides), so the order doesn't matter, and a list of files
// can be a block of its own whichever blocks they're in already. The first
// covers every file and allows nothing.
const SITE_CODE = [
  { files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}", "lib/**/*.{ts,tsx}", "proxy.ts"] },
  // The server's clock runs in the browser too, where config can't go.
  { files: ["lib/now.ts"], env: true },
  // Whether the build is on fixture data, which the build writes into the browser's code too (next.config.ts).
  { files: ["lib/organisations.ts"], env: true },
  // The browser's one way to ask the site's routes, and its telling the site of an error, which outlives the page.
  { files: ["lib/ask-server.ts", "lib/browser-errors.ts"], fetch: true },
  { files: ["app/(staff)/**/*.tsx"], staff: true },
  // The gallery's example of a Server Action the site no longer has, which it asks for by hand.
  { files: ["app/(staff)/staff/_components/shell/SiteUpdated.gallery.client.tsx"], fetch: true },
  // The hook itself, whose transition is the one the rest go through.
  { files: ["components/ui/useSave.ts"], asyncHandlers: true },
  // The fakes read the fixture build's own settings, as the storyboard loads them outside the site.
  { files: ["lib/server/fixtures/*.ts", "lib/server/fixtures/fakes/*.ts"], fakes: true, env: true },
  { files: ["lib/server/config.server.ts"], env: true, siteUrl: true },
  // Every binding, each service's with its own API below.
  { files: [`${OUTSIDE}/*.ts`], binding: true },
  // The class every binding asks through, and what it reads an answer with.
  { files: ["binding", "failure", "fetch"].map((part) => `${OUTSIDE}/outside-${part}.server.ts`), trusted: true },
  // The one way a binding asks, and outsideFetch's own tests.
  { files: [`${OUTSIDE}/outside-binding.server.ts`, `${OUTSIDE}/*.test.ts`], outsideFetch: true },
  ...SERVICES.map((service) => ({ files: service.files, service })),
  { files: [`${OUTSIDE}/outside-fetch.server.ts`], fetch: true },
  // The pool outsideFetch gives fetch for an answer with large headers.
  { files: [`${OUTSIDE}/large-header-pool.server.ts`], undici: true },
  // What the provider said of a send that failed, which the letter's or copy's own record keeps for its page.
  { files: ["lib/email/email.server.ts"], sendEmail: true, describeError: true },
  // The Errors page's record of an error, and why a mailbox couldn't be read, in the run's own account of it.
  { files: ["lib/oversight/errors-seen.server.ts", "lib/jobs/gmail-reading.server.ts"], describeError: true },
  { files: ["lib/site-url.server.ts"], siteUrl: true },
  // A page's timing, which says nothing where React's cache() remembers nothing: logTiming() checks that it does.
  { files: ["lib/server/request-timing.server.ts"], requestState: true },
  // Which site a request is for, by its Host, which only chooses between the two sites' pages and is never a
  // URL: one the CDN routes and caches by, so a forged one gets only the page that address would.
  { files: ["lib/site-hosts.ts"], siteUrl: true },
  { files: ["lib/server/db.server.ts"], database: true },
  { files: ["lib/server/problems.server.ts"], console: true },
];

export default defineConfig({
  plugins: ["eslint", "typescript", "react", "nextjs", "jsx-a11y", "import"],
  jsPlugins: ["./oxlint-plugin.mjs"],
  // Only the rules named here, none of Oxlint's by category.
  categories: {
    correctness: "off",
    suspicious: "off",
    pedantic: "off",
    perf: "off",
    style: "off",
    restriction: "off",
    nursery: "off",
  },
  ignorePatterns: [
    ".next/**",
    ".next-serve/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated test output and local scratch files.
    "playwright-report/**",
    "test-results/**",
    "coverage/**",
    ".vitest/**",
    "tmp/**",
    "blob-report/**",
    // Agents' worktrees: whole checkouts of other branches.
    ".claude/**",
    // Netlify's build folder: its plugins, and the Deno and Node code they
    // bring with them.
    ".netlify/**",
  ],
  rules: {
    ...NEXT_RULES,
    "site/no-restricted-syntax": ["error", DATABASE_URL_RULE, ...EXTERNAL_LINK_RULES],
    "site/no-restricted-imports": [
      "error",
      { paths: [PG_IMPORT, DRIVER_IMPORT], patterns: [POSTMARK_IMPORT, GMAIL_IMPORT, OUTSIDE_FETCH_IMPORT] },
    ],
  },
  // A file gets each rule's options from the last override that sets it.
  overrides: [
    { files: ["**/*.{ts,tsx,mts,cts}"], rules: TS_FILE_RULES },
    // Tests keep to the schema. Component tests link to example.org to exercise
    // a component, not to send anyone there. Only .tsx has JSX, so .ts tests
    // keep the link rules.
    {
      files: ["**/*.test.ts"],
      rules: {
        "site/no-restricted-syntax": ["error", DATABASE_URL_RULE, ...EXTERNAL_LINK_RULES, ...SCHEMA_CHANGE_RULES],
      },
    },
    {
      files: ["**/*.test.tsx"],
      rules: { "site/no-restricted-syntax": ["error", DATABASE_URL_RULE, ...SCHEMA_CHANGE_RULES] },
    },
    // The tests whose subject is a schema, not the site's: the backup's, which
    // fill throwaway databases to back up; the migration runner's check, which
    // makes the ledger it reads; and the checks on migration files and the
    // schema's dump, whose SQL is only text. lib/server/db.server.test.ts, the
    // runner's own, has every rule off, below.
    {
      files: [
        "backup/container/*.test.ts",
        "lib/server/migrations-check.server.test.ts",
        "netlify/database/schema.test.ts",
        "scripts/migrations-unchanged.test.ts",
      ],
      rules: { "site/no-restricted-syntax": ["error", DATABASE_URL_RULE, ...EXTERNAL_LINK_RULES] },
    },
    // The storyboard's flows and their steps, which open bubbles with openBubble.
    {
      files: ["tests/storyboard/**/*.ts"],
      excludeFiles: ["tests/storyboard/settle.ts", "tests/storyboard/frame.ts", "**/*.test.ts"],
      rules: {
        "site/no-restricted-syntax": [
          "error",
          DATABASE_URL_RULE,
          ...EXTERNAL_LINK_RULES,
          ...OPEN_BUBBLE_RULES,
          CARET_KEYS_RULE,
          RELOAD_RULE,
          SCROLL_INTO_VIEW_RULE,
          ...FIXED_WAIT_RULES,
        ],
      },
    },
    // The editor's steps, which press those keys and wait for the caret.
    {
      files: ["tests/storyboard/editor-steps.ts"],
      rules: {
        "site/no-restricted-syntax": [
          "error",
          DATABASE_URL_RULE,
          ...EXTERNAL_LINK_RULES,
          ...OPEN_BUBBLE_RULES,
          RELOAD_RULE,
          SCROLL_INTO_VIEW_RULE,
          ...FIXED_WAIT_RULES,
        ],
      },
    },
    // The bindings' tests, which call outsideFetch and Postmark's binding directly.
    {
      files: [`${OUTSIDE}/**/*.test.ts`],
      rules: { "site/no-restricted-imports": ["error", { paths: [PG_IMPORT, DRIVER_IMPORT] }] },
    },
    // The database's one connection, the test helper that gives each test
    // file its own database, and the scripts that make the local ones.
    {
      files: [
        "lib/server/db.server.ts",
        "lib/server/db.server.test.ts",
        "tests/database.ts",
        "scripts/db-migrate.mjs",
        "scripts/db-reset.mjs",
        "scripts/serve-fixture.mjs",
        "scripts/serve-main.mjs",
        "scripts/serve.mjs",
      ],
      rules: { "site/no-restricted-imports": ["error", { paths: [PG_IMPORT] }], "site/no-restricted-syntax": "off" },
    },
    // The site's own code, not its tests, each file with what every block
    // covering it allows (siteCodeOverrides).
    ...siteCodeOverrides(SITE_CODE, globSync(SITE_CODE[0].files, { cwd: import.meta.dirname, exclude: [TESTS] })),
    {
      files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
      excludeFiles: ["**/*.test.{ts,tsx}", ...UNCONVERTED_DOM_EDITS],
      rules: { "eslint/no-restricted-properties": ["error", ...DIRECT_DOM_EDITS] },
    },
    ...importRules(LAYERS),
    { files: ["**/*.{ts,tsx}"], rules: TYPED_RULES },
    {
      files: ["**/*.{ts,tsx}"],
      excludeFiles: ["backup/**"],
      rules: {
        ...TYPED_SITE_RULES,
        // An error thrown in place of one caught names it as its cause.
        "eslint/preserve-caught-error": ["error", { requireCatchParameter: false }],
      },
    },
  ],
});
