import { describe, expect, it } from "vitest";
import config, { belowFeaturesLayer, featureLayers, importRules } from "../../oxlint.config.mts";
import { type Finding, lintMadeUp } from "./oxlint";

// The rule that holds each staff feature to the features it uses (FEATURES
// in oxlint.config.mts), on made-up files of two features: events, which
// may use supporters, and supporters, which may use none. The repo's other
// import rules still apply to a feature's files. And the rule that holds
// what every feature stands on, lib/'s top-level files and lib/server/, to
// no feature's code.
const FEATURES = { events: ["supporters"], supporters: [] };
const CONFIG = {
  ...config,
  overrides: [...(config.overrides ?? []), ...importRules([belowFeaturesLayer(FEATURES), ...featureLayers(FEATURES)])],
};

// Every case's lines go into one made-up file per path, linted together once.
const files = new Map<string, string[]>();
let found: Finding[] | undefined;

/** Adds `code` to the made-up file at `path`; returns a way to get oxlint's import findings on its lines. */
function add(path: string, code: string): () => Finding[] {
  const lines = files.get(path) ?? [];
  const first = lines.length + 1;
  lines.push(...code.split("\n"));
  files.set(path, lines);
  const last = lines.length;
  return () => {
    found ??= lintMadeUp(CONFIG, Object.fromEntries([...files].map(([file, text]) => [file, `${text.join("\n")}\n`])));
    return found.filter(
      (finding) =>
        finding.file === path &&
        finding.line >= first &&
        finding.line <= last &&
        /^site\/(no-restricted|layer)-imports$/.test(finding.rule),
    );
  };
}

let names = 0;

/** Which of `imports` Oxlint refuses in a file at `path`, once all the cases are linted. */
function refused(path: string, imports: string[]): () => string[] {
  const code = imports.map(
    (from) => `import { x as x${++names} } from "${from}";\nexport const y${names} = x${names};`,
  );
  const findings = add(path, code.join("\n"));
  const first = files.get(path)!.length - imports.length * 2 + 1;
  return () => [...new Set(findings().map((finding) => imports[Math.floor((finding.line - first) / 2)]))];
}

const UI = "app/(staff)/staff/_components/events/EventRow.tsx";
const LIB = "lib/events/owners.ts";

const uiAllowed = [
  "../ui/Band",
  "../shell/StaffNav",
  "./EventTags",
  "../supporters/SupporterLink",
  "../SupporterBadges",
  "@/lib/events/owners",
  "@/lib/supporters/places.server",
  "@/lib/server/db.server",
  "@/lib/content/plural",
  "@/lib/email-parsing/addresses",
  "@/lib/staff-vocabulary",
  "@/lib/found",
  "@/components/ui/Button",
];
const uiWrong = [
  "../politicians/PoliticianTable",
  "../../politicians/page",
  "@/lib/politicians/edits.server",
  "@/lib/collateral/draw",
  "@/app/(staff)/staff/_components/ui/Band",
  "next/link",
  "@/tests/fixtures/x",
];
const libAllowed = [
  "./tags",
  "../supporters/places.server",
  "../server/db.server",
  "../found",
  "@/lib/supporters/places.server",
];
const libWrong = [
  "../politicians/edits.server",
  "@/lib/politicians/edits.server",
  "@/components/ui/Button",
  "@/app/api/x/route",
];
const reachingAcross = [
  "app/(staff)/staff/_components/events/EventRow.browser.test.tsx",
  "app/(staff)/staff/_components/events/EventRow.gallery.tsx",
  "lib/events/owners.test.ts",
];
const BELOW = [
  "lib/staff-lists.ts",
  "lib/server/saved-filters.server.ts",
  "lib/server/outside-services/luma.server.ts",
];

const cases = {
  uiAllowed: refused(UI, uiAllowed),
  uiWrong: refused(UI, uiWrong),
  fetching: add(
    UI,
    `import { outsideFetch } from "@/lib/server/outside-services/outside-fetch.server";\nexport const f = outsideFetch;`,
  ),
  describing: [
    LIB,
    "lib/events/luma-import.server.ts",
    "lib/oversight/errors-seen.server.ts",
    "lib/events/owners.test.ts",
  ].map((path) =>
    add(path, `import { describeError } from "@/lib/server/problems.server";\nexport const d = describeError;`),
  ),
  libAllowed: refused(LIB, libAllowed),
  libWrong: refused(LIB, libWrong),
  usesNone: refused("lib/supporters/places.server.ts", ["../events/owners", "@/lib/events/owners"]),
  across: reachingAcross.map((path) =>
    refused(path, ["../politicians/edits.server", "@/lib/politicians/edits.server"]),
  ),
  belowAlias: refused("lib/staff-lists.ts", ["@/lib/events/owners", "./events/owners"]),
  belowServer: refused("lib/server/saved-filters.server.ts", ["@/lib/supporters/places.server", "../events/owners"]),
  belowDeep: refused("lib/server/outside-services/luma.server.ts", ["../../events/owners"]),
  types: BELOW.map((path) =>
    add(
      path,
      [
        `import type { Owner } from "@/lib/events/owners";`,
        `import { type Place } from "../supporters/places.server";`,
        `export type Both = Owner | Place;`,
      ].join("\n"),
    ),
  ),
  shared: refused("lib/staff-lists.ts", [
    "./found",
    "./server/db.server",
    "@/lib/content/plural",
    "@/lib/email-parsing/addresses",
  ]),
  serverShared: refused("lib/server/audit.server.ts", ["./db.server", "../found", "./fixtures/fakes/luma"]),
  belowWrong: refused("lib/staff-lists.ts", ["@/components/ui/Button", "@/app/api/x/route"]),
  says: add("lib/staff-lists.ts", `import { x as said } from "@/lib/events/owners";\nexport const y = said;`),
  belowTests: refused("lib/server/saved-filters.server.test.ts", ["@/lib/events/owners"]),
};

// The first test runs oxlint on every made-up file, which takes over Vitest's five seconds on a loaded machine.
describe("feature imports", { timeout: 60_000 }, () => {
  it("lets a feature's components use the kit, the frame, their own folder, the features listed and what all share", () => {
    expect(cases.uiAllowed()).toEqual([]);
  });

  it("refuses a feature's components another feature's folders, and what the other rules refuse", () => {
    expect(cases.uiWrong()).toEqual(uiWrong);
    expect(cases.fetching().map((finding) => finding.rule)).toContain("site/no-restricted-imports");
  });

  it("keeps describeError() to the files named for it, and tests", () => {
    expect(
      cases.describing.map((findings) => findings().some((finding) => finding.message.includes("keptError()"))),
    ).toEqual([true, true, false, false]);
  });

  it("lets a feature's logic use its own folder, the features listed and what all share", () => {
    expect(cases.libAllowed()).toEqual([]);
  });

  it("refuses a feature's logic another feature's folders, components and routes", () => {
    expect(cases.libWrong()).toEqual(libWrong);
  });

  it("holds a feature that uses none to its own folders", () => {
    expect(cases.usesNone()).toEqual(["../events/owners", "@/lib/events/owners"]);
  });

  it("lets a feature's tests and gallery examples reach across", () => {
    expect(cases.across.map((refusals) => refusals())).toEqual([[], [], []]);
  });
});

describe("what every feature stands on", () => {
  it("imports no feature's code, by the alias or a relative path", () => {
    expect(cases.belowAlias()).toEqual(["@/lib/events/owners", "./events/owners"]);
    expect(cases.belowServer()).toEqual(["@/lib/supporters/places.server", "../events/owners"]);
    expect(cases.belowDeep()).toEqual(["../../events/owners"]);
  });

  it("may import a feature's types, lib/'s own files and folders that aren't features, and nothing of components or routes", () => {
    expect(cases.types.map((findings) => findings())).toEqual([[], [], []]);
    expect(cases.shared()).toEqual([]);
    expect(cases.serverShared()).toEqual([]);
    expect(cases.belowWrong()).toEqual(["@/components/ui/Button", "@/app/api/x/route"]);
  });

  it("says where the code should go", () => {
    expect(cases.says()[0].message).toContain("Move what it needs into the feature, or have the feature hand it in");
  });

  it("lets its tests reach across", () => {
    expect(cases.belowTests()).toEqual([]);
  });
});
