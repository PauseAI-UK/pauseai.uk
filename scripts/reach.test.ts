import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  doorLines,
  doorsTo,
  importPath,
  isSiteCode,
  keepFor,
  mostReaching,
  newestRuns,
  parseCuts,
  pathLines,
  reachLines,
  reachWithout,
  withoutLines,
} from "./reach.mjs";
import { reachContext } from "./storyboard-reach.mjs";

// A checkout of a few files: two pages that share a component and a loader, and the specs that open them.
const FILES: Record<string, string> = {
  "app/layout.tsx": `export default function Root() {}`,
  "app/(staff)/staff/supporters/campaigns/letters/page.tsx": `import { Table } from "@/components/Table";\nimport "@/lib/letters";\nexport default Table;`,
  "app/(staff)/staff/outreach/events/page.tsx": `import { Table } from "@/components/Table";\nexport default Table;`,
  "components/Table.tsx": `import "@/lib/format";\nexport function Table() {}`,
  "lib/format.ts": `export const format = 1;`,
  "lib/letters.ts": `export const letters = 1;`,
  "lib/letters.test.ts": `import "./letters";`,
  "tests/storyboard/letters.spec.ts": `import "../steps";`,
  "tests/storyboard/events.spec.ts": `import "../steps";`,
  "tests/steps.ts": `export const step = 1;`,
  "public/logo.svg": `<svg/>`,
};

let root: string;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "reach-"));
  for (const [path, text] of Object.entries(FILES)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

const run = (section: string, flow: string, opened: string[]) => ({
  key: `desktop|${section}|${flow}`,
  section,
  flow,
  opened,
});
const letters = run("letters", "A letter", ["/staff/supporters/campaigns/letters"]);
const events = run("events", "An event", ["/staff/outreach/events"]);

describe("isSiteCode", () => {
  it("is the site's files, not tests, specs or scripts", () => {
    expect(["lib/format.ts", "app/layout.tsx", "components/Table.tsx"].every(isSiteCode)).toBe(true);
    expect(["lib/letters.test.ts", "tests/steps.ts", "scripts/reach.mjs", "x.spec.ts"].some(isSiteCode)).toBe(false);
  });
});

describe("mostReaching", () => {
  it("counts the flows that reach each of the site's files, most first, then by path", () => {
    expect(mostReaching([letters, events], reachContext(root))).toEqual([
      { path: "app/layout.tsx", flows: 2 },
      { path: "components/Table.tsx", flows: 2 },
      { path: "lib/format.ts", flows: 2 },
      { path: "app/(staff)/staff/outreach/events/page.tsx", flows: 1 },
      { path: "app/(staff)/staff/supporters/campaigns/letters/page.tsx", flows: 1 },
      { path: "lib/letters.ts", flows: 1 },
    ]);
  });

  it("keeps to the files under a folder, if asked", () => {
    expect(
      mostReaching(
        [letters, events],
        reachContext(root),
        keepFor("lib/", () => []),
      ).map(({ path }) => path),
    ).toEqual(["lib/format.ts", "lib/letters.ts"]);
  });

  it("keeps to the files a branch changes, if asked, a spec among them", () => {
    const branch = () => ["lib/letters.ts", "tests/storyboard/events.spec.ts", "docs/testing.md"];
    expect(mostReaching([letters, events], reachContext(root), keepFor("--branch", branch))).toEqual([
      { path: "lib/letters.ts", flows: 1 },
      { path: "tests/storyboard/events.spec.ts", flows: 1 },
    ]);
  });

  it("keeps to the site's files for a count", () => {
    expect(keepFor("100", () => [])("lib/letters.ts")).toBe(true);
    expect(keepFor("100", () => [])("lib/letters.test.ts")).toBe(false);
  });
});

describe("reachLines", () => {
  it("says each file's flows of all of them, as many as asked", () => {
    const found = [
      { path: "lib/format.ts", flows: 12 },
      { path: "lib/letters.ts", flows: 3 },
    ];
    expect(reachLines(found, 120, 1)).toEqual([" 12/120  lib/format.ts"]);
    expect(reachLines(found, 120, Infinity)).toEqual([" 12/120  lib/format.ts", "  3/120  lib/letters.ts"]);
  });
});

describe("doorsTo and doorLines", () => {
  const both = run("letters", "Letters and events", [
    "/staff/supporters/campaigns/letters",
    "/staff/outreach/events",
    "/staff/nowhere",
  ]);
  const LETTERS = "app/(staff)/staff/supporters/campaigns/letters/page.tsx";
  const EVENTS = "app/(staff)/staff/outreach/events/page.tsx";

  it("counts the doors each flow reaching a file came in by, most first, and only those leading there", () => {
    const another = run("letters", "Another letter", ["/staff/supporters/campaigns/letters"]);
    const answer = doorsTo([letters, events, both, another], reachContext(root), "lib/format.ts");
    expect(answer).toEqual({
      flows: 4,
      doors: [
        { door: LETTERS, flows: 3 },
        { door: EVENTS, flows: 2 },
      ],
      onlyNamed: 0,
    });
    expect(doorLines("lib/format.ts", answer, 5)).toEqual([
      "4/5 flows reach lib/format.ts, through:",
      `3  ${LETTERS}`,
      `2  ${EVENTS}`,
    ]);
  });

  it("names a page with no file of its own by its address, and a spec by its file", () => {
    expect(doorsTo([both], reachContext(root), "app/layout.tsx").doors.map((d) => d.door)).toEqual([EVENTS, LETTERS]);
    expect(doorsTo([both], reachContext(root), "app/global-not-found.tsx").doors.map((d) => d.door)).toEqual([
      "/staff/nowhere",
    ]);
    expect(doorsTo([both], reachContext(root), "tests/steps.ts").doors).toEqual([
      { door: "tests/storyboard/letters.spec.ts", flows: 1 },
    ]);
  });

  it("counts the flows that reach a file only through the doors named", () => {
    const answer = doorsTo([letters, events, both], reachContext(root), "lib/format.ts", [LETTERS]);
    expect(answer.onlyNamed).toBe(1);
    expect(doorLines("lib/format.ts", answer, 3, [LETTERS]).at(-1)).toBe(`1 of them reach it only through ${LETTERS}.`);
  });

  it("finds a public file through the door that fetched it, and says when no flow reaches a file", () => {
    const fetched = run("events", "A picture", ["/logo.svg"]);
    expect(doorsTo([fetched], reachContext(root), "public/logo.svg").doors).toEqual([
      { door: "public/logo.svg", flows: 1 },
    ]);
    const none = doorsTo([events], reachContext(root), "lib/letters.ts");
    expect(none).toEqual({ flows: 0, doors: [], onlyNamed: 0 });
    expect(doorLines("lib/letters.ts", none, 1)).toEqual(["No flow reaches lib/letters.ts."]);
  });
});

describe("parseCuts, reachWithout and withoutLines", () => {
  const TABLE = "components/Table.tsx";
  const LETTERS = "app/(staff)/staff/supporters/campaigns/letters/page.tsx";

  it("reads each import to leave out as <from>:<to>, and nothing else", () => {
    expect(parseCuts([`${TABLE}:lib/format.ts`])).toEqual([{ from: TABLE, to: "lib/format.ts" }]);
    expect(parseCuts([])).toBeUndefined();
    expect(parseCuts([TABLE])).toBeUndefined();
    expect(parseCuts([`${TABLE}:`])).toBeUndefined();
    expect(parseCuts([`:lib/format.ts`])).toBeUndefined();
    expect(parseCuts([`${TABLE}:lib/format.ts:more`])).toBeUndefined();
  });

  it("counts the flows that reach a file now, and with those imports gone", () => {
    const context = reachContext(root);
    const table = [{ from: TABLE, to: "lib/format.ts" }];
    const counts = reachWithout([letters, events], context, "lib/format.ts", table);
    expect(counts).toEqual({ now: 2, without: 0 });
    expect(withoutLines("lib/format.ts", counts, 2, table)).toEqual([
      "2/2 flows reach lib/format.ts, and 0 would without:",
      `  ${TABLE} importing lib/format.ts`,
    ]);
    // Only the import named goes: the letters page's own import of lib/letters.ts.
    expect(
      reachWithout([letters, events], context, "lib/letters.ts", [{ from: LETTERS, to: "lib/letters.ts" }]),
    ).toEqual({ now: 1, without: 0 });
    // An import the map hasn't got changes nothing, and the map itself is left as it was.
    expect(reachWithout([letters, events], context, "lib/format.ts", [{ from: "lib/nowhere.ts", to: TABLE }])).toEqual({
      now: 2,
      without: 2,
    });
    expect(context.graph.get(TABLE)).toContain("lib/format.ts");
  });
});

describe("importPath and pathLines", () => {
  it("finds the shortest chain of imports, and says when there's none", () => {
    const { graph } = reachContext(root);
    const chain = importPath(graph, "app/(staff)/staff/supporters/campaigns/letters/page.tsx", "lib/format.ts");
    expect(chain).toEqual([
      "app/(staff)/staff/supporters/campaigns/letters/page.tsx",
      "components/Table.tsx",
      "lib/format.ts",
    ]);
    expect(pathLines("a", "b", chain)).toEqual([
      "app/(staff)/staff/supporters/campaigns/letters/page.tsx",
      "  components/Table.tsx",
      "    lib/format.ts",
    ]);
    expect(importPath(graph, "lib/format.ts", "components/Table.tsx")).toBeUndefined();
    expect(pathLines("lib/format.ts", "components/Table.tsx", undefined)).toEqual([
      "lib/format.ts doesn't import components/Table.tsx, directly or through other files.",
    ]);
  });
});

describe("newestRuns", () => {
  it("takes the desktop flows that say what they opened, from the kept tree with the most", () => {
    const store = join(root, "store");
    const keep = (tree: string, frames: object[]) => {
      mkdirSync(join(store, "trees"), { recursive: true });
      writeFileSync(join(store, "trees", `${process.platform}-${tree}.json`), JSON.stringify({ frames }));
    };
    keep("t1", [{ section: "letters", flow: "A letter", viewport: "desktop", opened: [] }]);
    keep("t2", [
      { section: "letters", flow: "A letter", viewport: "desktop", opened: ["/staff/supporters/campaigns/letters"] },
      { section: "events", flow: "An event", opened: ["/staff/outreach/events"] },
      { section: "events", flow: "An event", viewport: "phone", opened: ["/staff/outreach/events"] },
      { section: "events", flow: "Not recorded", viewport: "desktop" },
    ]);
    expect(newestRuns(store).map((r) => r.key)).toEqual(["desktop|letters|A letter", "desktop|events|An event"]);
    expect(newestRuns(join(root, "none"))).toEqual([]);
  });
});
