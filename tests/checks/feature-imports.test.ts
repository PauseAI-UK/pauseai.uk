import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import { belowFeaturesLayer, featureLayers, importRules, TYPED_RULES_OFF } from "../../eslint.config.mjs";

// The rule that holds each staff feature to the features it uses (FEATURES
// in eslint.config.mjs), on made-up files of two features: events, which
// may use supporters, and supporters, which may use none. The repo's other
// import rules still apply to a feature's files. And the rule that holds
// what every feature stands on, lib/'s top-level files and lib/server/, to
// no feature's code.
const FEATURES = { events: ["supporters"], supporters: [] };
const eslint = new ESLint({
  overrideConfig: [
    ...importRules([belowFeaturesLayer(FEATURES), ...featureLayers(FEATURES)]),
    // Made-up files have no types to check.
    {
      files: ["**/*.{ts,tsx}"],
      languageOptions: { parserOptions: { projectService: false } },
      rules: TYPED_RULES_OFF,
    },
  ],
});

/** Which of `imports` ESLint refuses in a file at `path`. */
async function refused(path: string, imports: string[]): Promise<string[]> {
  const code = imports.map((from) => `import { x } from "${from}";\nexport const y${imports.indexOf(from)} = x;`);
  const [result] = await eslint.lintText(code.join("\n"), { filePath: path });
  return result.messages
    .filter((message) => /no-restricted-imports$/.test(message.ruleId ?? ""))
    .map((message) => imports[Math.floor((message.line - 1) / 2)]);
}

const UI = "app/(staff)/staff/_components/events/EventRow.tsx";
const LIB = "lib/events/owners.ts";

describe("feature imports", () => {
  it("lets a feature's components use the kit, the frame, their own folder, the features listed and what all share", async () => {
    const allowed = [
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
    expect(await refused(UI, allowed)).toEqual([]);
  });

  it("refuses a feature's components another feature's folders, and what the other rules refuse", async () => {
    const wrong = [
      "../politicians/PoliticianTable",
      "../../politicians/page",
      "@/lib/politicians/edits.server",
      "@/lib/collateral/draw",
      "@/app/(staff)/staff/_components/ui/Band",
      "next/link",
      "@/tests/fixtures/x",
    ];
    expect(await refused(UI, wrong)).toEqual(wrong);
    const fetching = `import { outsideFetch } from "@/lib/server/outside-services/outside-fetch.server";\nexport const f = outsideFetch;`;
    const [result] = await eslint.lintText(fetching, { filePath: UI });
    expect(result.messages.map((message) => message.ruleId)).toContain("no-restricted-imports");
  });

  it("keeps describeError() to the files named for it, and tests", async () => {
    const describing = `import { describeError } from "@/lib/server/problems.server";\nexport const d = describeError;`;
    const refusedIn = async (path: string) =>
      (await eslint.lintText(describing, { filePath: path }))[0].messages.some(
        (message) => message.ruleId === "no-restricted-imports" && message.message.includes("keptError()"),
      );
    expect(await refusedIn(LIB)).toBe(true);
    expect(await refusedIn("lib/events/luma-import.server.ts")).toBe(true);
    expect(await refusedIn("lib/oversight/errors-seen.server.ts")).toBe(false);
    expect(await refusedIn("lib/events/owners.test.ts")).toBe(false);
  });

  it("lets a feature's logic use its own folder, the features listed and what all share", async () => {
    const allowed = [
      "./tags",
      "../supporters/places.server",
      "../server/db.server",
      "../found",
      "@/lib/supporters/places.server",
    ];
    expect(await refused(LIB, allowed)).toEqual([]);
  });

  it("refuses a feature's logic another feature's folders, components and routes", async () => {
    const wrong = [
      "../politicians/edits.server",
      "@/lib/politicians/edits.server",
      "@/components/ui/Button",
      "@/app/api/x/route",
    ];
    expect(await refused(LIB, wrong)).toEqual(wrong);
  });

  it("holds a feature that uses none to its own folders", async () => {
    expect(await refused("lib/supporters/places.server.ts", ["../events/owners", "@/lib/events/owners"])).toEqual([
      "../events/owners",
      "@/lib/events/owners",
    ]);
  });

  it("lets a feature's tests and gallery examples reach across", async () => {
    for (const path of [
      "app/(staff)/staff/_components/events/EventRow.browser.test.tsx",
      "app/(staff)/staff/_components/events/EventRow.gallery.tsx",
      "lib/events/owners.test.ts",
    ]) {
      expect(await refused(path, ["../politicians/edits.server", "@/lib/politicians/edits.server"])).toEqual([]);
    }
  });
});

describe("what every feature stands on", () => {
  const BELOW = [
    "lib/staff-lists.ts",
    "lib/server/saved-filters.server.ts",
    "lib/server/outside-services/luma.server.ts",
  ];

  it("imports no feature's code, by the alias or a relative path", async () => {
    expect(await refused("lib/staff-lists.ts", ["@/lib/events/owners", "./events/owners"])).toEqual([
      "@/lib/events/owners",
      "./events/owners",
    ]);
    expect(
      await refused("lib/server/saved-filters.server.ts", ["@/lib/supporters/places.server", "../events/owners"]),
    ).toEqual(["@/lib/supporters/places.server", "../events/owners"]);
    expect(await refused("lib/server/outside-services/luma.server.ts", ["../../events/owners"])).toEqual([
      "../../events/owners",
    ]);
  });

  it("may import a feature's types, lib/'s own files and folders that aren't features, and nothing of components or routes", async () => {
    const types = [
      `import type { Owner } from "@/lib/events/owners";`,
      `import { type Place } from "../supporters/places.server";`,
      `export type Both = Owner | Place;`,
    ];
    for (const path of BELOW) {
      const [result] = await eslint.lintText(types.join("\n"), { filePath: path });
      expect(result.messages.filter((message) => /no-restricted-imports$/.test(message.ruleId ?? ""))).toEqual([]);
    }
    const shared = ["./found", "./server/db.server", "@/lib/content/plural", "@/lib/email-parsing/addresses"];
    expect(await refused("lib/staff-lists.ts", shared)).toEqual([]);
    expect(await refused("lib/server/audit.server.ts", ["./db.server", "../found", "./fixtures/fakes/luma"])).toEqual(
      [],
    );
    expect(await refused("lib/staff-lists.ts", ["@/components/ui/Button", "@/app/api/x/route"])).toEqual([
      "@/components/ui/Button",
      "@/app/api/x/route",
    ]);
  });

  it("says where the code should go", async () => {
    const [result] = await eslint.lintText(`import { x } from "@/lib/events/owners";\nexport const y = x;`, {
      filePath: "lib/staff-lists.ts",
    });
    expect(result.messages[0].message).toContain("Move what it needs into the feature, or have the feature hand it in");
  });

  it("lets its tests reach across", async () => {
    expect(await refused("lib/server/saved-filters.server.test.ts", ["@/lib/events/owners"])).toEqual([]);
  });
});
