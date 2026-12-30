import * as ts from "typescript/ast";
import { describe, expect, it } from "vitest";
import { ORGANISATIONS, servesApi } from "@/lib/organisations";
import { pathInApp } from "@/lib/site-hosts";
import { siteSources } from "./server-code";
import { parse, repoPath } from "../../scripts/parse.mjs";

// A webhook's route is its spec handed to webhookRoute()
// (lib/server/webhook-route.server.ts), which owns the order of the steps
// and what each failure answers, so no service's webhook answers a bad
// body, an unknown event or a failure its own way. This fails on a route
// that checks an outside service's signature or secret anywhere but in
// such a spec's `verify`, as far as the code shows it: a check is whatever
// reaches Node's timingSafeEqual or createHmac, however many functions
// away. And it holds each spec's answer to whose call it is against the
// addresses that serve the route (lib/site-hosts.ts).

const SHARED = "lib/server/webhook-route.server.ts";

/** Node's own, which every check of a secret or a signature comes down to. */
const PRIMITIVES = ["timingSafeEqual", "createHmac"];

/** The checks that aren't of an outside service calling with what happened there, with why. */
const NOT_A_SERVICE = new Map([
  [
    "isCronRequest",
    "our own scheduled functions' secret: a job's route is jobRoute()'s (lib/jobs/job-route.server.ts)",
  ],
  ["isBackupRequest", "our own backup's secret, on a route that only reads"],
]);

/** The name a function is declared by, if `node` declares one: a function, or a constant that is one. */
function declaredFunction(node: ts.Node): { name: string; body: ts.Node } | undefined {
  if (ts.isFunctionDeclaration(node) && node.name && node.body) return { name: node.name.text, body: node.body };
  const made = ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) ? node.initializer : undefined;
  if (made && (ts.isArrowFunction(made) || ts.isFunctionExpression(made)))
    return { name: (node as ts.VariableDeclaration).name.getText(), body: made.body };
  return undefined;
}

/** Whether `node` is a name used, rather than one declared, imported, or a property's. */
function isUse(node: ts.Node): node is ts.Identifier {
  if (!ts.isIdentifier(node)) return false;
  const parent = node.parent;
  if (ts.isImportSpecifier(parent) || ts.isImportClause(parent)) return false;
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) return false;
  if (ts.isPropertyAssignment(parent) && parent.name === node) return false;
  return !(
    (ts.isFunctionDeclaration(parent) || ts.isVariableDeclaration(parent) || ts.isParameterDeclaration(parent)) &&
    parent.name === node
  );
}

/** Each use in `node` of one of `names`. */
function usesOf(node: ts.Node, names: ReadonlySet<string>): ts.Identifier[] {
  const found: ts.Identifier[] = [];
  const visit = (each: ts.Node) => {
    if (isUse(each) && names.has(each.text)) found.push(each);
    each.forEachChild(visit);
  };
  visit(node);
  return found;
}

/**
 * The names that check a secret or a signature in `sources`: Node's own,
 * and each function that uses one of them, or another that does. A check
 * in `stops` is one, but what uses it isn't, as that's no outside service's.
 */
export function secretChecks(sources: ts.SourceFile[], stops: ReadonlySet<string>): Set<string> {
  const functions: { name: string; body: ts.Node }[] = [];
  for (const source of sources) {
    const visit = (node: ts.Node) => {
      const declared = declaredFunction(node);
      if (declared) functions.push(declared);
      node.forEachChild(visit);
    };
    visit(source);
  }
  const checks = new Set(PRIMITIVES);
  for (let before = -1; before !== checks.size;) {
    before = checks.size;
    const spreading = new Set([...checks].filter((name) => !stops.has(name)));
    for (const { name, body } of functions) if (usesOf(body, spreading).length) checks.add(name);
  }
  return checks;
}

/** The spec a route hands webhookRoute(), if it does: the object, and its `verify`. */
function specOf(source: ts.SourceFile): { spec: ts.ObjectLiteralExpression; verify: ts.Node | undefined } | undefined {
  let spec: ts.ObjectLiteralExpression | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "webhookRoute") {
      const [handed] = node.arguments;
      if (handed && ts.isObjectLiteralExpression(handed)) spec = handed;
    }
    node.forEachChild(visit);
  };
  visit(source);
  if (!spec) return undefined;
  const verify = spec.properties.find(
    (property): property is ts.PropertyAssignment =>
      ts.isPropertyAssignment(property) && property.name.getText() === "verify",
  );
  return { spec, verify: verify?.initializer };
}

/** Whether `node` is inside `within`. */
function isInside(node: ts.Node, within: ts.Node | undefined): boolean {
  for (let up: ts.Node | undefined = node; up; up = up.parent) if (up === within) return true;
  return false;
}

/**
 * Each check of an outside service's secret or signature that a route in
 * `sources` makes outside the `verify` of a spec it hands webhookRoute(),
 * as "file  name".
 */
export function handWrittenChecks(sources: ts.SourceFile[], notAService: ReadonlySet<string>): string[] {
  const all = secretChecks(sources, notAService);
  const services = new Set([...all].filter((name) => !notAService.has(name)));
  return sources
    .filter((source) => /(^|\/)route\.ts$/.test(repoPath(source)))
    .flatMap((source) => {
      const verify = specOf(source)?.verify;
      return usesOf(source, services)
        .filter((use) => !isInside(use, verify))
        .map((use) => `${repoPath(source)}  ${use.text}`);
    });
}

/** Whether a spec's `verify` says the call is for the organisation whose address it came to. */
function saysWhoseAddress(verify: ts.Node | undefined): boolean {
  return verify !== undefined && usesOf(verify, new Set(["WHOSE_ADDRESS"])).length > 0;
}

describe("webhook routes", { timeout: 60_000 }, () => {
  it("finds a check however many functions from Node's own, but not through one that's no outside service's", () => {
    const lib = parse(
      "lib/example/checks.server.ts",
      `import { createHmac, timingSafeEqual } from "node:crypto";
       function hasSecret(request, secret) { return timingSafeEqual(a, b); }
       export function isCronRequest(request) { return hasSecret(request, config.cronSecret); }
       export function jobRoute(job) { return (request) => isCronRequest(request) && run(job); }
       const signedWith = (secret, body) => createHmac("sha256", secret).update(body).digest("hex");
       export async function signedByExample(request, body) { return signedWith(key, body) === given; }
       export function isExample(request) { return signedByExample(request, ""); }
       export function unrelated(request) { return request.headers.get("x"); }`,
    );
    expect([...secretChecks([lib], new Set(["isCronRequest"]))].sort()).toEqual([
      "createHmac",
      "hasSecret",
      "isCronRequest",
      "isExample",
      "signedByExample",
      "signedWith",
      "timingSafeEqual",
    ]);
    const routes = [
      // A handler written out, and one that hands the check to something of its own.
      ["app/api/a/route.ts", `export async function POST(request) { if (!isExample(request)) return no(); }`],
      ["app/api/b/route.ts", `export const POST = ownRoute({ verify: signedByExample });`],
      // The check outside the spec's verify, and Node's own used in place.
      ["app/api/c/route.ts", `const ok = isExample; export const POST = webhookRoute({ verify: () => ok, id: null });`],
      ["app/api/d/route.ts", `export const POST = (request) => timingSafeEqual(a, b);`],
      // The spec's verify, by name or called; a job's route; and a route that checks nothing.
      ["app/api/e/route.ts", `export const POST = webhookRoute({ verify: signedByExample, id: null });`],
      ["app/api/f/route.ts", `export const POST = webhookRoute({ verify: (r) => isExample(r) ? {} : undefined });`],
      ["app/api/g/route.ts", `export const POST = jobRoute("tidy-logs", tidyLogs);`],
      ["app/api/h/route.ts", `export function GET(request) { return isCronRequest(request) && unrelated(request); }`],
    ].map(([file, code]) => parse(file, code));
    expect(handWrittenChecks([lib, ...routes], new Set(["isCronRequest"]))).toEqual([
      "app/api/a/route.ts  isExample",
      "app/api/b/route.ts  signedByExample",
      "app/api/c/route.ts  isExample",
      "app/api/d/route.ts  timingSafeEqual",
    ]);
  });

  it("reads whether a spec says its call is for the organisation whose address it came to", () => {
    const says = (code: string) => saysWhoseAddress(specOf(parse("app/api/a/route.ts", code))?.verify);
    expect(
      says(`export const POST = webhookRoute({ verify: (r) => (ok(r) ? { organisation: WHOSE_ADDRESS } : no) });`),
    ).toBe(true);
    expect(says(`export const POST = webhookRoute({ verify: signedByExample });`)).toBe(false);
    expect(says(`export const POST = webhookRoute({ id: null });`)).toBe(false);
    expect(says(`export const POST = jobRoute("tidy-logs", tidyLogs);`)).toBe(false);
  });

  const sources = siteSources();
  const routes = sources.filter((source) => /(^|\/)route\.ts$/.test(repoPath(source)) && specOf(source));

  it("a route that checks an outside service's signature or secret is a spec handed to webhookRoute()", () => {
    const checks = secretChecks(sources, new Set(NOT_A_SERVICE.keys()));
    // The services' own checks are found, so the rule below has something to hold.
    expect([...checks]).toEqual(expect.arrayContaining(["isPostmark", "signedByLuma", "signedByMeta", "isMeta"]));
    expect(
      handWrittenChecks(sources, new Set(NOT_A_SERVICE.keys())),
      `hand the route's spec to webhookRoute() (${SHARED}), with the check as the spec's \`verify\`: it answers 401, a body it can't read, an event it doesn't handle and a failure the same way for every service; a check that's of no outside service joins NOT_A_SERVICE with why`,
    ).toEqual([]);
    // A check that has gone is one to take off the list.
    expect([...NOT_A_SERVICE.keys()].filter((name) => !checks.has(name))).toEqual([]);
  });

  it("every webhook's route is its spec, exported as POST", () => {
    expect(routes.map((source) => repoPath(source))).toContain("app/api/luma/webhook/route.ts");
    for (const source of routes) {
      expect(source.text, repoPath(source)).toContain("export const POST = webhookRoute({");
      expect(source.text, repoPath(source)).not.toMatch(/export (async )?function POST/);
    }
  });

  it("only a route's spec says a call is for the organisation whose address it came to", () => {
    const elsewhere = sources
      .filter((source) => repoPath(source) !== SHARED)
      .flatMap((source) => {
        const verify = specOf(source)?.verify;
        return usesOf(source, new Set(["WHOSE_ADDRESS"]))
          .filter((use) => !isInside(use, verify))
          .map(() => repoPath(source));
      });
    expect(
      elsewhere,
      "say it in the route's spec, in `verify`, where the check against the addresses that serve the route reads it",
    ).toEqual([]);
  });

  it("a webhook that goes by the address it came to is served only where the rest of the API is, and one that goes by who signed it at every organisation's address", () => {
    for (const source of routes) {
      const path = `/${repoPath(source)
        .replace(/^app\//, "")
        .replace(/\/route\.ts$/, "")}`;
      const byAddress = saysWhoseAddress(specOf(source)!.verify);
      for (const organisation of ORGANISATIONS) {
        const served = pathInApp(organisation, path, true) === path;
        expect(
          served,
          `${path} at ${organisation.id}'s address: a webhook whose spec says WHOSE_ADDRESS is one only the addresses that serve the API serve (servesApi() in lib/organisations.ts), and one whose signer names the organisation is in EVERY_ADDRESS (lib/site-hosts.ts)`,
        ).toBe(byAddress ? servesApi(organisation) : true);
      }
    }
    // Both kinds are there, so neither half of the rule is idle.
    const kinds = routes.map((source) => saysWhoseAddress(specOf(source)!.verify));
    expect([kinds.includes(true), kinds.includes(false)]).toEqual([true, true]);
  });
});
