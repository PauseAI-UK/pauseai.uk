import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  appRoutes,
  folderRank,
  closure,
  flowReach,
  flowsReached,
  flowsToRun,
  folderPattern,
  handOvers,
  importGraph,
  importsOf,
  NAMED,
  changedFlows,
  changedOrganisations,
  reachContext,
  RECORDING,
  readByNoFlow,
  reachedFlows,
  resolveImport,
  routeFiles,
  sqlWithoutComments,
  unresolvedImports,
} from "./storyboard-reach.mjs";
import { asOrganisation } from "./storyboard-opened.mjs";

const COPY = [
  `const shared = "Staff";`,
  `export const staffCopy = {`,
  `  nav: {`,
  `    title: shared,`,
  `  },`,
  `  events: {`,
  `    title: "Events",`,
  `  },`,
  `  filters: {`,
  `    any: "Any",`,
  `  },`,
  `};`,
  `export const jobTitles = {`,
  `  events: staffCopy.events.title,`,
  `};`,
].join("\n");

// A checkout of a few files: public pages, staff pages behind a layout, the gallery with two groups, the
// specs that open them, and what the build and the server run whatever is opened.
// The organisations' entries, as lib/organisations.ts holds them, which a post's page reads.
const ORGANISATIONS = [
  `const shared = "Staff";`,
  `export const ORGANISATIONS = [`,
  `  { id: 1, slug: "pauseai-uk", parts: "all" },`,
  `  { id: 2, slug: "safeai-us", parts: ["supporters/people"] },`,
  `];`,
].join("\n");

const FILES: Record<string, string> = {
  "app/layout.tsx": `import "@/styles/globals.css";\nimport "@/lib/font";\nexport default function Root() {}`,
  "app/global-not-found.tsx": `export default function NotFound() {}`,
  "app/(sites)/pauseai-uk/(site)/page.tsx": `import { Hero } from "@/components/Hero";\nexport default Hero;`,
  "app/(sites)/pauseai-uk/(site)/blog/[slug]/page.tsx": `import "@/lib/posts";\nexport default function Post() {}`,
  "app/(sites)/pauseai-uk/(site)/blog/feed.xml/route.ts": `import "@/lib/feed";\nexport function GET() {}`,
  "app/(sites)/pauseai-uk/(site)/people/[[...name]]/page.tsx": `export default function People() {}`,
  "app/(sites)/pauseai-uk/(site)/docs/[...path]/page.tsx": `export default function Docs() {}`,
  "app/(sites)/pauseai-uk/(site)/_private/page.tsx": `export default function Hidden() {}`,
  "app/sitemap.ts": `export default function sitemap() {\n  return readdirSync(join(process.cwd(), "app"));\n}`,
  "app/(staff)/staff/layout.tsx": `import { Nav } from "../_nav";\nexport default Nav;`,
  "app/(staff)/_nav.tsx": `import { staffCopy } from "@/lib/content/staff-interface";\nexport const Nav = () => staffCopy.nav.title;`,
  "app/(staff)/staff/supporters/campaigns/letters/page.tsx": `import { Letters } from "@/components/Letters";\nimport "@/lib/attach";\nexport default Letters;`,
  "app/(staff)/staff/outreach/events/page.tsx": `import { staffCopy } from "@/lib/content/staff-interface";\nconst { events, filters: f } = staffCopy;\nexport default () => events;`,
  "app/(staff)/staff/jobs/page.tsx": `import { jobTitles } from "@/lib/content/staff-interface";\nexport default () => jobTitles;`,
  "app/(sites)/pauseai-uk/(tools)/gallery/page.tsx": `import { GROUPS } from "./_examples";\nexport default GROUPS;`,
  "app/(sites)/pauseai-uk/(tools)/gallery/[group]/page.tsx": `import { GROUPS } from "../_examples";\nexport default GROUPS;`,
  "app/(sites)/pauseai-uk/(tools)/gallery/_examples/index.ts": `import { ui } from "./ui";\nimport { staff } from "./staff";\nimport { kit } from "./kit";\nexport const GROUPS = [ui, staff, kit];`,
  "app/(sites)/pauseai-uk/(tools)/gallery/_examples/kit.tsx": `import { bandGallery } from "@/components/kit/Band.gallery";\nimport { tabsGallery } from "@/components/kit/Tabs.gallery";\nimport { Hero } from "@/components/Hero";\nexport const kit = [...bandGallery, ...tabsGallery, Hero];`,
  "components/kit/Band.gallery.tsx": `import { Band } from "./Band";\nexport const bandGallery = [Band];`,
  "components/kit/Band.tsx": `import { Frame } from "./Frame";\nimport styles from "./Band.module.css";\nexport const Band = [Frame, styles];`,
  "components/kit/Band.module.css": `.band { margin: 0; }`,
  "components/kit/Tabs.gallery.tsx": `import { Tabs } from "./Tabs";\nexport const tabsGallery = [Tabs];`,
  "components/kit/Tabs.tsx": `import { Frame } from "./Frame";\nimport "./tabs.css";\nexport const Tabs = Frame;`,
  "components/kit/tabs.css": `.tabs { margin: 0; }`,
  "components/kit/Frame.tsx": `export const Frame = 1;`,
  "app/(sites)/pauseai-uk/(tools)/gallery/_examples/ui.tsx": `import { Hero } from "@/components/Hero";\nexport const ui = Hero;`,
  "app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff.tsx": `import { Letters } from "@/components/Letters";\nimport { more } from "./staff.client";\nexport const staff = [Letters, more];`,
  "app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff.client.tsx": `export const more = 1;`,
  "components/Hero.tsx": `import type { Letter } from "@/lib/letters";\nimport styles from "./Hero.module.css";\nexport const Hero = styles;`,
  "components/Hero.module.css": `.hero { composes: box from "./box.module.css"; }`,
  "components/box.module.css": `.box { margin: 0; }`,
  "components/Letters.tsx": `import { type Letter, sortLetters } from "@/lib/letters";\nexport const Letters = sortLetters;`,
  "lib/letters.ts": `export type Letter = string;\nexport const sortLetters = () => require("./sort");`,
  "lib/sort.ts": `export default 1;`,
  "lib/posts.ts": `import "@/lib/server/problems.server";\nimport "@/lib/organisations";\nexport default 1;`,
  "lib/organisations.ts": ORGANISATIONS,
  "lib/feed.ts": `export default 1;`,
  "lib/redirects.ts": `export default [];`,
  "lib/session.ts": `export default 1;`,
  "lib/broken.ts": `import "./nowhere";\nimport "react";\nconst late = await import(name);`,
  "lib/attach.ts": `export const briefing = (file: string) => join(process.cwd(), "public", "pdfs", file);`,
  "lib/font.ts": `export const font = localFont({ src: "./fonts/inter.woff2" });`,
  "lib/fonts/inter.woff2": `font`,
  "lib/content/notes.md": `Read by nothing.`,
  "lib/README.md": `About lib.`,
  "public/pdfs/briefing.pdf": `pdf`,
  "lib/content/staff-interface.ts": COPY,
  "lib/server/errors.ts": `export const keep = 1;`,
  "lib/server/problems.server.ts": `export const registerRunStore = (find: () => void) => find;\nconst held = globalThis;`,
  "lib/server/run-store.server.ts": `import * as storage from "node:async_hooks";\nimport register, { registerRunStore } from "./problems.server";\nconst find = () => storage;\nregisterRunStore(find);\nawait register.late(find);\nfind();\nnew Map();`,
  "lib/posts.test.ts": `import { check } from "./posts";\ncheck(globalThis);`,
  "lib/server/inbox.ts": `export const folder = "lib/server/replies/";`,
  "lib/server/replies/jane.eml": `From: jane.smith@example.com`,
  "styles/globals.css": `@import "./tokens.css";`,
  "styles/tokens.css": `:root {}`,
  "public/images/logo.svg": `<svg/>`,
  "tests/storyboard/fixtures.ts": `export const test = 1;\nconst standIn = "public/images/stand-in.jpeg";`,
  "public/images/stand-in.jpeg": `jpeg`,
  "tests/storyboard/home.spec.ts": `import { test } from "./fixtures";`,
  "tests/storyboard/staff.spec.ts": `import { test } from "./fixtures";\nimport { steps } from "./staff-steps";\nimport { addRowTo } from "./rows";`,
  "tests/storyboard/rows.ts": `import { insert } from "../build";\nexport const addRowTo = insert;`,
  "tests/build.ts": `import { JSON_COLUMNS, type Insert } from "./columns.generated";\nexport const insert = JSON_COLUMNS;`,
  "tests/columns.generated.ts": `export const JSON_COLUMNS = { mailings: ["filter"] };`,
  "tests/storyboard/staff-steps.ts": `export const steps = 1;`,
  "tests/storyboard/gallery.spec.ts": `import { test } from "./fixtures";`,
  "tests/storyboard/uploads.spec.ts": `import { test } from "./fixtures";\nconst file = "uploads/list.csv";`,
  "tests/fixtures/uploads/list.csv": `name\nJane Smith`,
  "next.config.ts": `import redirects from "./lib/redirects";\nexport default { redirects };`,
  "proxy.ts": `import "@/lib/session";\nexport const config = {};`,
  "instrumentation.ts": `export async function register() {\n  await import("@/lib/server/errors");\n}`,
  "node_modules/pkg/index.ts": `export const ignored = 1;`,
  "tmp/scratch.ts": `export const ignored = 1;`,
};

let root: string;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "storyboard-reach-"));
  for (const [path, text] of Object.entries(FILES)) {
    mkdirSync(join(root, dirname(path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

const run = (key: string, opened: string[] = []) => {
  const [, section, flow] = key.split("|");
  return { key, section, flow, opened };
};
const home = run("desktop|home|The home page", ["/pauseai-uk", "/images/logo.svg"]);
const post = run("desktop|home|A post", ["/pauseai-uk/blog/a-post", "/images/gone.svg"]);
const sitemap = run("desktop|home|The sitemap", ["/sitemap.xml"]);
const letters = run("desktop|staff|The letters", ["/staff/supporters/campaigns/letters"]);
const events = run("desktop|staff|The events", ["/staff/outreach/events"]);
const jobs = run("desktop|staff|The jobs", ["/staff/jobs"]);
const broken = run("desktop|staff|A letter that fails", ["/staff/supporters/campaigns/letters", "instrumentation.ts"]);
const galleryUi = run("desktop|gallery|gallery: ui", ["/pauseai-uk/gallery/ui"]);
const galleryStaff = run("desktop|gallery|gallery: staff", ["/pauseai-uk/gallery/staff"]);
const galleryIndex = run("desktop|gallery|gallery: index", ["/pauseai-uk/gallery"]);
const upload = run("desktop|uploads|Uploading a list", ["/staff/supporters/campaigns/letters"]);
const phoneHome = { ...home, key: "phone|home|The home page" };
const runs = [home, post, sitemap, letters, events, jobs, broken, galleryUi, galleryStaff, galleryIndex, upload];
const keysOf = (...some: { key: string }[]) => new Set(some.map((r) => r.key));
const everyRun = keysOf(...runs);
// The kit's group: a frame of each component, two with their examples beside them, one in the group's own file.
const band = { caption: "Band", file: "components/kit/Band.tsx" };
const tabs = { caption: "Tabs", file: "components/kit/Tabs.tsx" };
const hero = { caption: "Hero", file: "components/Hero.tsx" };
const galleryKit = { ...run("desktop|gallery|gallery: kit", ["/pauseai-uk/gallery/kit"]), frames: [band, tabs, hero] };
const nothingReached = { keys: new Set(), carried: new Map(), everything: [], unknown: [] };

describe("sqlWithoutComments", () => {
  it("takes out comments of both kinds, nested ones too, and makes the space between tokens one space", () => {
    expect(
      sqlWithoutComments(
        "-- Jo's list\nSELECT 1,   -- the first\n  2 /* two /* nested */ still */ FROM t;\n\n/* to the end",
      ),
    ).toBe("SELECT 1, 2 FROM t;");
    expect(sqlWithoutComments("SELECT 1 -- no newline")).toBe("SELECT 1");
  });

  it("keeps what's in quotes as it is, a comment's marks and space included", () => {
    const quoted = [
      "'Jo''s note\n-- signed\n  Jo'",
      `"odd -- name"`,
      "E'it\\'s -- not a comment'",
      "e'\\\\'",
      "$$ -- a function's own comment $$",
      "$body$ it's /* kept */ $body$",
    ];
    for (const text of quoted) expect(sqlWithoutComments(`SELECT ${text}`)).toBe(`SELECT ${text}`);
    // Only E or e on its own opens backslash escapes: here the backslash is the text's, and the quote after it ends it.
    expect(sqlWithoutComments("SELECT name'\\' -- gone")).toBe("SELECT name'\\'");
  });

  it("reads to the end what isn't closed", () => {
    expect(sqlWithoutComments("SELECT 'open -- still text")).toBe("SELECT 'open -- still text");
    expect(sqlWithoutComments("SELECT E'open\\")).toBe("SELECT E'open\\");
    expect(sqlWithoutComments("SELECT $x$ open")).toBe("SELECT $x$ open");
  });
});

describe("importsOf", () => {
  it("lists the imports that run, not those of types alone", () => {
    const text = [
      `import a from "./a";`,
      `import type { B } from "./b";`,
      `import { type C, type D } from "./c";`,
      `import { type E, f } from "./e";`,
      `import "./side-effect";`,
      `export { g } from "./g";`,
      `export type { H } from "./h";`,
      `export { type I } from "./i";`,
      `export * from "./j";`,
      `const k = await import("./k");`,
      `const l = require("./l");`,
      `const m = require(name);`,
      `import * as n from "./n";`,
      `type O = import("./o").O;`,
    ].join("\n");
    expect(importsOf("x.tsx", text)).toEqual([
      "./a",
      "./e",
      "./side-effect",
      "./g",
      "./j",
      "./k",
      "./l",
      "(not a plain string)",
      "./n",
    ]);
  });

  it("follows a stylesheet's @import and composes, and a JSON file imports nothing", () => {
    const css = `@import "./a.css";\n@import url('./b.css');\n.x { composes: y z from "./c.module.css"; }`;
    expect(importsOf("x.css", css)).toEqual(["./a.css", "./b.css", "./c.module.css"]);
    expect(importsOf("x.json", `{}`)).toEqual([]);
  });
});

describe("resolveImport and unresolvedImports", () => {
  it("finds the repo's file from @/ or beside the importer, trying each ending, and not a package's", () => {
    expect(resolveImport(root, "app/(sites)/pauseai-uk/(site)/page.tsx", "@/components/Hero")).toBe(
      "components/Hero.tsx",
    );
    expect(resolveImport(root, "components/Hero.tsx", "./Hero.module.css")).toBe("components/Hero.module.css");
    expect(resolveImport(root, "app/(sites)/pauseai-uk/(tools)/gallery/[group]/page.tsx", "../_examples")).toBe(
      "app/(sites)/pauseai-uk/(tools)/gallery/_examples/index.ts",
    );
    expect(resolveImport(root, "x.ts", "react")).toBeUndefined();
    expect(resolveImport(root, "x.ts", "./missing")).toBeUndefined();
  });

  it("lists the imports the map can't follow, in the folders asked for: a repo file that isn't there, and one that isn't a plain string", () => {
    expect(unresolvedImports(root, ["lib", "components"])).toEqual([
      "lib/broken.ts: ./nowhere",
      "lib/broken.ts: (not a plain string)",
    ]);
    expect(unresolvedImports(root, ["components"])).toEqual([]);
  });
});

describe("readByNoFlow", () => {
  it("says which files no flow runs or reads: docs and unit tests, not the site's code", () => {
    expect(["docs/testing.md", "lib/x.test.ts", "AGENTS.md"].map(readByNoFlow)).toEqual([true, true, true]);
    expect(["lib/x.ts", "scripts/storyboard.mjs", "package.json"].map(readByNoFlow)).toEqual([false, false, false]);
  });
});

describe("handOvers", () => {
  it("finds where code could be handed over without an import: a call of an imported function as a module loads, and globalThis", () => {
    expect(handOvers(root, ["lib", "components"])).toEqual([
      "lib/server/problems.server.ts: uses globalThis",
      "lib/server/run-store.server.ts: calls registerRunStore() as it loads",
      "lib/server/run-store.server.ts: calls register() as it loads",
    ]);
  });

  it("joins what's handed over to the module it's handed to, so a flow that reaches the one reaches the other", () => {
    const graph = importGraph(root);
    expect(graph.get("lib/server/problems.server.ts")).toEqual(["lib/server/run-store.server.ts"]);
    expect(closure(graph, ["app/(sites)/pauseai-uk/(site)/blog/[slug]/page.tsx"])).toContain(
      "lib/server/run-store.server.ts",
    );
    expect(closure(graph, ["app/(sites)/pauseai-uk/(site)/blog/[slug]/page.tsx"])).not.toContain(
      "lib/server/errors.ts",
    );
    expect(importGraph(join(root, "components")).has("lib/server/problems.server.ts")).toBe(false);
  });

  it("leaves them out when asked for the imports alone", () => {
    const graph = importGraph(root, { handedOver: false });
    expect(graph.get("lib/server/problems.server.ts")).toEqual([]);
    expect(graph.get("instrumentation.ts")).toEqual(["lib/server/errors.ts"]);
  });
});

describe("importGraph and closure", () => {
  it("joins what each file imports, so a page reaches what its components import, but not through types", () => {
    const graph = importGraph(root);
    expect(graph.get("components/Hero.tsx")).toEqual(["components/Hero.module.css"]);
    expect(graph.get("lib/broken.ts")).toEqual([]);
    expect(graph.get("instrumentation.ts")).toEqual(["lib/server/errors.ts"]);
    expect(graph.has("node_modules/pkg/index.ts")).toBe(false);
    expect(graph.has("tmp/scratch.ts")).toBe(false);
    expect(closure(graph, ["app/(sites)/pauseai-uk/(site)/page.tsx"])).toEqual(
      new Set([
        "app/(sites)/pauseai-uk/(site)/page.tsx",
        "components/Hero.tsx",
        "components/Hero.module.css",
        "components/box.module.css",
      ]),
    );
    expect(closure(graph, ["components/Letters.tsx"])).toContain("lib/sort.ts");
    expect(closure(graph, ["not/a/file.ts"])).toEqual(new Set(["not/a/file.ts"]));
  });
});

describe("folderPattern", () => {
  it("matches a folder's URLs, leaving out groups and slots, with dynamic segments, catch-alls and optional ones", () => {
    expect(folderPattern("app/(sites)/pauseai-uk/(site)/blog/[slug]").test("/pauseai-uk/blog/a-post")).toBe(true);
    expect(folderPattern("app/(sites)/pauseai-uk/(site)/blog/[slug]").test("/pauseai-uk/blog/a/b")).toBe(false);
    expect(folderPattern("app/(sites)/pauseai-uk/(site)/docs/[...path]").test("/pauseai-uk/docs/a/b")).toBe(true);
    expect(folderPattern("app/(sites)/pauseai-uk/(site)/docs/[...path]").test("/pauseai-uk/docs")).toBe(false);
    expect(folderPattern("app/(sites)/pauseai-uk/(site)/people/[[...name]]").test("/pauseai-uk/people")).toBe(true);
    expect(folderPattern("app/(sites)/pauseai-uk/(site)/people/[[...name]]").test("/pauseai-uk/people/jane")).toBe(
      true,
    );
    expect(folderPattern("app/@modal/(site)").test("/")).toBe(true);
    expect(folderPattern("app/(sites)/pauseai-uk/(site)/blog/feed.xml").test("/pauseai-uk/blog/feedxxml")).toBe(false);
    expect(folderPattern("app/(staff)/staff", true).test("/staff/supporters/campaigns/letters")).toBe(true);
    expect(folderPattern("app/(staff)/staff", true).test("/staffing")).toBe(false);
    expect(folderPattern("app", true).test("/anything/at/all")).toBe(true);
  });
});

describe("folderRank", () => {
  it("ranks each URL segment as Next tries them: a name, [id], [...rest], [[...rest]], groups and slots left out", () => {
    expect(folderRank("app/(sites)/pauseai-uk/(site)/blog/[slug]")).toEqual([0, 0, 1]);
    expect(folderRank("app/@modal/(staff)/staff/[...path]")).toEqual([0, 2]);
    expect(folderRank("app/(sites)/pauseai-uk/(site)/people/[[...name]]")).toEqual([0, 0, 3]);
    expect(folderRank("app")).toEqual([]);
  });
});

describe("appRoutes and routeFiles", () => {
  it("renders a URL with its page or route and every layout above it, and a metadata route from its file", () => {
    const routes = appRoutes(root);
    expect(routeFiles(routes, "/staff/supporters/campaigns/letters")).toEqual([
      "app/layout.tsx",
      "app/(staff)/staff/layout.tsx",
      "app/(staff)/staff/supporters/campaigns/letters/page.tsx",
    ]);
    expect(routeFiles(routes, "/pauseai-uk/blog/a-post")).toContain(
      "app/(sites)/pauseai-uk/(site)/blog/[slug]/page.tsx",
    );
    expect(routeFiles(routes, "/pauseai-uk/blog/a-post")).not.toContain(
      "app/(sites)/pauseai-uk/(site)/blog/feed.xml/route.ts",
    );
    expect(routeFiles(routes, "/sitemap.xml")).toContain("app/sitemap.ts");
  });

  it("gives the files of the route Next picks for a URL, its own name before [slug], and the not-found page's for one none serves", () => {
    const routes = appRoutes(root);
    const feed = routeFiles(routes, "/pauseai-uk/blog/feed.xml");
    expect(feed).toContain("app/(sites)/pauseai-uk/(site)/blog/feed.xml/route.ts");
    expect(feed).not.toContain("app/(sites)/pauseai-uk/(site)/blog/[slug]/page.tsx");
    expect(feed.filter((file) => file === "app/layout.tsx")).toHaveLength(1);
    expect(routeFiles(routes, "/private")).toEqual(["app/global-not-found.tsx"]);
  });

  it("finds no routes in a checkout without an app", () => {
    expect(appRoutes(join(root, "lib"))).toEqual([]);
  });
});

describe("flowReach", () => {
  it("reaches the spec and its imports, each page's files and theirs, the public files fetched, and what every flow runs", () => {
    const reach = flowReach(home, reachContext(root));
    for (const file of [
      "tests/storyboard/home.spec.ts",
      "tests/storyboard/fixtures.ts",
      "components/box.module.css",
      "styles/tokens.css",
      "public/images/logo.svg",
      "proxy.ts",
      "lib/session.ts",
    ])
      expect(reach).toContain(file);
    expect(reach).not.toContain("next.config.ts");
    expect(reach).not.toContain("lib/redirects.ts");
    expect(reach).not.toContain("components/Letters.tsx");
    expect(reach).not.toContain("lib/server/errors.ts");
  });

  it("takes a flow that opened nothing to reach its spec and what every flow runs", () => {
    const { opened, ...nothing } = home;
    void opened;
    expect(flowReach(nothing, reachContext(root))).toEqual(
      new Set(["tests/storyboard/home.spec.ts", "tests/storyboard/fixtures.ts", "proxy.ts", "lib/session.ts"]),
    );
  });

  it("takes an entry that isn't a path as a file whose code ran: where the server hands over an error it keeps", () => {
    expect(flowReach(broken, reachContext(root))).toContain("lib/server/errors.ts");
    expect(flowReach(letters, reachContext(root))).not.toContain("lib/server/errors.ts");
  });

  it("takes a gallery group to reach its own examples, not the other groups'", () => {
    const ui = flowReach(galleryUi, reachContext(root));
    expect(ui).toContain("app/(sites)/pauseai-uk/(tools)/gallery/_examples/ui.tsx");
    expect(ui).not.toContain("app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff.tsx");
    const staff = flowReach(galleryStaff, reachContext(root));
    expect(staff).toContain("app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff.client.tsx");
    expect(staff).not.toContain("components/Hero.tsx");
  });

  it("reaches every group's files when asked for the imports as they are, as a plain stylesheet is", () => {
    const context = reachContext(root);
    expect(flowReach(galleryUi, context, true)).toContain("app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff.tsx");
    expect(flowReach(galleryUi, context)).not.toContain("app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff.tsx");
    const styled = {
      ...context,
      reaches: new Map(),
      graph: new Map([
        ...context.graph,
        [
          "app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff.tsx",
          ["components/print.css", "components/Staff.module.css"],
        ],
      ]),
    };
    const reached = (file: string) => reachedFlows({ files: [file], runs, context: styled }).keys;
    expect(reached("components/print.css")).toEqual(keysOf(galleryUi, galleryStaff, galleryIndex));
    expect(reached("components/Staff.module.css")).toEqual(keysOf(galleryStaff, galleryIndex));
  });

  it("takes a gallery flow with no examples file of its name, or a checkout without the gallery, to reach every example", () => {
    const index = flowReach(galleryIndex, reachContext(root));
    expect(index).toContain("app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff.tsx");
    expect(index).toContain("app/(sites)/pauseai-uk/(tools)/gallery/_examples/ui.tsx");
    const without = { ...reachContext(root), graph: new Map<string, string[]>() };
    expect(flowReach(galleryUi, without)).toContain("tests/storyboard/gallery.spec.ts");
  });

  it("works a flow's reach out once for a context, and afresh without the context's memory", () => {
    const context = reachContext(root);
    expect(flowReach(home, context)).toBe(flowReach({ ...home }, context));
    const { reaches, ...forgetful } = context;
    void reaches;
    expect(flowReach(home, forgetful)).not.toBe(flowReach(home, forgetful));
  });
});

describe("changedFlows", () => {
  const spec = (...parts: string[]) => [`import { test } from "./fixtures";`, ...parts].join("\n");
  const one = `test("One", async ({ page }) => { await page.goto("/"); });`;
  const two = `test("Two", async ({ page }) => { await page.goto("/two"); });`;

  it("names each flow whose own test changed, was added or went", () => {
    expect(changedFlows(spec(one, two), spec(one, two))).toEqual(new Set());
    expect(changedFlows(spec(one, two), spec(one, two.replace("/two", "/2")))).toEqual(new Set(["Two"]));
    expect(changedFlows(spec(one), spec(one, two))).toEqual(new Set(["Two"]));
    expect(changedFlows(spec(one, two), spec(two))).toEqual(new Set(["One"]));
  });

  it("opens a describe with a fixed title, its flows named by their own titles", () => {
    const within = (test: string) => spec(`test.describe("menu", () => {`, `  test.beforeEach(() => {});`, test, `});`);
    expect(changedFlows(within(one), within(one.replace('"/"', '"/home"')))).toEqual(new Set(["One"]));
    // A hook inside it changed: every flow.
    expect(changedFlows(within(one), within(one).replace("beforeEach(() => {})", "beforeEach(() => go())"))).toBe(
      undefined,
    );
  });

  it("is undefined for any other change: an import, a helper, or a test whose title isn't fixed text", () => {
    expect(changedFlows(spec(one), spec(one).replace("{ test }", "{ test, expect }"))).toBe(undefined);
    expect(changedFlows(spec(one), spec("const help = 1;", one))).toBe(undefined);
    const looped = (path: string) => `for (const p of ["${path}"]) test(p, async () => {});`;
    expect(changedFlows(spec(looped("/a")), spec(looped("/b")))).toBe(undefined);
    const named = (title: string) => `test(TITLE, async () => { go("${title}"); });`;
    expect(changedFlows(spec(named("a")), spec(named("b")))).toBe(undefined);
    // A describe whose body isn't a block is left whole too.
    expect(changedFlows(spec(`test.describe("x", () => go(1));`), spec(`test.describe("x", () => go(2));`))).toBe(
      undefined,
    );
  });
});

describe("changedOrganisations", () => {
  const alliance = `{ id: 2, slug: "safeai-us", parts: ["supporters/people"] }`;
  const uk = `{ id: 1, slug: "pauseai-uk", parts: "all" }`;
  const given = (from: string, to: string) => ORGANISATIONS.replace(from, to);

  it("names each organisation whose entry changed, and none for a change between them", () => {
    expect(changedOrganisations(ORGANISATIONS, ORGANISATIONS)).toEqual(new Set());
    const moreParts = given(`["supporters/people"]`, `["supporters/people", "admin/errors"]`);
    expect(changedOrganisations(ORGANISATIONS, moreParts)).toEqual(new Set(["safeai-us"]));
    const both = given(uk, uk.replace("all", "none")).replace(`"supporters/people"`, `"admin/errors"`);
    expect(changedOrganisations(ORGANISATIONS, both)).toEqual(new Set(["pauseai-uk", "safeai-us"]));
    expect(changedOrganisations(ORGANISATIONS, given("},\n  {", "},\n  // Ours.\n  {"))).toEqual(new Set());
  });

  it("is undefined for any other change: outside the entries, an entry come or gone, or a slug changed", () => {
    expect(changedOrganisations(ORGANISATIONS, given(`"Staff"`, `"Team"`))).toBe(undefined);
    expect(changedOrganisations(ORGANISATIONS, given(`${alliance},\n`, ""))).toBe(undefined);
    expect(changedOrganisations(ORGANISATIONS, given("safeai-us", "alliance"))).toBe(undefined);
  });

  it("is undefined for entries it can't read a slug of, and a file without them as a list", () => {
    const named = (slug: string) => ORGANISATIONS.replace(alliance, `{ ...BASE, slug: ${slug} }`);
    expect(changedOrganisations(named("SLUG"), named("OTHER_SLUG"))).toBe(undefined);
    const held = (name: string) => ORGANISATIONS.replace(alliance, name);
    expect(changedOrganisations(held("ALLIANCE"), held("ALLIANCE_US"))).toBe(undefined);
    expect(changedOrganisations(held("ALLIANCE"), held("ALLIANCE"))).toEqual(new Set());
    const made = `export const ORGANISATIONS = make();`;
    expect(changedOrganisations(made, made)).toBe(undefined);
    expect(changedOrganisations(`export const NONE = [];`, ORGANISATIONS)).toBe(undefined);
  });
});

describe("reachedFlows", () => {
  const reached = (files: string[]) => reachedFlows({ files, runs, context: reachContext(root) });

  it("reruns the flows whose reach has a changed file, and none for code no flow reaches", () => {
    expect(reached(["components/Letters.tsx"]).keys).toEqual(
      keysOf(letters, broken, galleryStaff, galleryIndex, upload),
    );
    expect(reached(["lib/server/inbox.ts"])).toEqual(nothingReached);
    expect(reached(["components/box.module.css"]).keys).toEqual(keysOf(home, galleryUi, galleryIndex));
    // Whatever kind of file: a test file that a spec imports is reached like any other.
    const context = reachContext(root);
    const imported = {
      ...context,
      graph: new Map([...context.graph, ["tests/storyboard/home.spec.ts", ["lib/x.test.ts"]]]),
    };
    expect(reachedFlows({ files: ["lib/x.test.ts"], runs, context: imported }).keys).toEqual(
      keysOf(home, post, sitemap),
    );
  });

  it("reruns, for a spec file changed only in some flows, those flows, and every flow in it for any other change", () => {
    const now = `import { test } from "./fixtures";`;
    const reachedFrom = (before: string | undefined, addedOrDeleted: string[] = []) =>
      reachedFlows({
        files: ["tests/storyboard/home.spec.ts"],
        addedOrDeleted,
        before: () => before,
        runs,
        context: reachContext(root),
      }).keys;
    // "A post" was there before and has gone: only it.
    expect(reachedFrom(`${now}\ntest("A post", async () => {});`)).toEqual(keysOf(post));
    // An import changed: every flow in the file.
    expect(reachedFrom(`import { test, expect } from "./fixtures";`)).toEqual(keysOf(home, post, sitemap));
    // Nothing known of it before, or a spec added: every flow in it, as a review runs a new one anyway.
    expect(reachedFrom(undefined)).toEqual(keysOf(home, post, sitemap));
    expect(reachedFrom(`${now}\ntest("A post", async () => {});`, ["tests/storyboard/home.spec.ts"])).toEqual(
      keysOf(home, post, sitemap),
    );
  });

  it("reruns, for a change to only some organisations' entries, the flows that made a request as one of them", () => {
    const asAlliance = run("desktop|staff|Safe AI Alliance US's jobs", ["/staff/jobs", asOrganisation("safeai-us")]);
    const asUk = { ...post, opened: [...post.opened, asOrganisation("pauseai-uk")] };
    const reachedFrom = (before: string | undefined, addedOrDeleted: string[] = []) =>
      reachedFlows({
        files: ["lib/organisations.ts"],
        addedOrDeleted,
        before: () => before,
        runs: [...runs, asAlliance, asUk],
        context: reachContext(root),
      }).keys;
    const allianceWas = ORGANISATIONS.replace(`["supporters/people"]`, `[]`);
    expect(reachedFrom(allianceWas)).toEqual(keysOf(asAlliance));
    // Anything else in the file changed, or nothing known of it before, or it's new: the flows whose reach has it.
    expect(reachedFrom(allianceWas.replace(`"Staff"`, `"Team"`))).toEqual(keysOf(post, asUk));
    expect(reachedFrom(undefined)).toEqual(keysOf(post, asUk));
    expect(reachedFrom(allianceWas, ["lib/organisations.ts"])).toEqual(keysOf(post, asUk));
    // An organisation a flow made requests as is no door into the code.
    expect(flowReach(asAlliance, reachContext(root))).not.toContain(asOrganisation("safeai-us"));
  });

  it("reruns every flow for what the proxy imports, and none for what only the build's settings import", () => {
    expect(reached(["lib/session.ts"]).keys).toEqual(everyRun);
    expect(reached(["lib/redirects.ts"])).toEqual(nothingReached);
  });

  it("reruns, for what keeps an error, the flows that kept one, and for the run store, those that reach where problems are reported", () => {
    expect(reached(["lib/server/errors.ts"]).keys).toEqual(keysOf(broken));
    expect(reached(["lib/server/run-store.server.ts"]).keys).toEqual(keysOf(post));
  });

  it("reruns the flows that fetched a public file, there or not, and none for one nothing fetches or names", () => {
    expect(reached(["public/images/logo.svg"]).keys).toEqual(keysOf(home));
    expect(reached(["public/images/gone.svg"]).keys).toEqual(keysOf(post));
    expect(reached(["public/images/unused.svg"])).toEqual(nothingReached);
  });

  it("reruns the flows reaching a file that names a public file, or reads from its folder", () => {
    expect(reached(["public/images/stand-in.jpeg"]).keys).toEqual(everyRun);
    expect(reached(["public/pdfs/briefing.pdf"]).keys).toEqual(keysOf(letters, broken, upload));
  });

  it("takes a link to a page for no reader of a public folder of the same name, nor lister of it", () => {
    const photo = "public/images/people/jo.jpg";
    const write = (text: string) => writeFileSync(join(root, "app/sitemap.ts"), text);
    const reach = () => reachedFlows({ files: [photo], addedOrDeleted: [photo], runs, context: reachContext(root) });
    try {
      write(
        `readdirSync(join(process.cwd(), "app"));\nconst links = ["/people/", \`/people/\${slug}\`];\ncount(n, "person", "people");`,
      );
      expect(reach()).toEqual(nothingReached);
      // Its served path, or its name as a part of a path, is a reader's.
      write(`readdirSync(join(process.cwd(), "app"));\nconst src = \`/images/people/\${slug}\`;`);
      expect(reach().keys).toEqual(keysOf(sitemap));
      write(`readdirSync(join(process.cwd(), "public", "images", "people"));`);
      expect(reach().keys).toEqual(keysOf(sitemap));
      write(`readdirSync(join(process.cwd(), "public"));`);
      expect(reach().keys).toEqual(keysOf(sitemap));
    } finally {
      write(FILES["app/sitemap.ts"]);
    }
  });

  it("reruns the flows reaching a file that names a font, a picture or other data beside the code", () => {
    expect(reached(["lib/fonts/inter.woff2"]).keys).toEqual(everyRun);
  });

  it("says which files reach every flow, and reruns nothing for docs, tests, types, the set-up and the review's own code", () => {
    expect(reached(["proxy.ts", "instrumentation-client.ts", "docs/testing.md"])).toEqual({
      keys: everyRun,
      carried: new Map(),
      everything: ["proxy.ts", "instrumentation-client.ts"],
      unknown: [],
    });
    expect(
      reached([
        "netlify/database/migrations/0200_x.sql",
        "netlify/database/schema.sql",
        "tests/columns.generated.ts",
        "tests/fixtures/staff-data.sql",
        "package.json",
        "package-lock.json",
        ".nvmrc",
        "tsconfig.json",
        "next.config.ts",
        "playwright.config.ts",
        "tests/storyboard/global-setup.ts",
        "scripts/fresh-database.mjs",
      ]),
    ).toEqual(nothingReached);
    expect(
      reached([
        "docs/testing.md",
        "AGENTS.md",
        "lib/README.md",
        "lib/x.test.ts",
        "tests/storyboard/report/page.ts",
        "next-env.d.ts",
        "netlify.toml",
        "oxlint.config.mts",
        "oxlint-plugin.mjs",
        "eslint.config.mjs",
      ]),
    ).toEqual(nothingReached);
  });

  it("can't place a file at the top that nothing imports, data that no file names, or a file Next serves at an address of its own", () => {
    expect(
      reached([
        "postcss.config.mjs",
        "Makefile",
        "somewhere/else.txt",
        "lib/content/notes.md",
        "app/(sites)/pauseai-uk/(site)/opengraph-image.tsx",
        "app/icon.png",
      ]).unknown,
    ).toEqual([
      "postcss.config.mjs",
      "Makefile",
      "somewhere/else.txt",
      "lib/content/notes.md",
      "app/(sites)/pauseai-uk/(site)/opengraph-image.tsx",
      "app/icon.png",
    ]);
    const context = reachContext(root);
    const imported = { ...context, graph: new Map([...context.graph, ["lib/x.ts", ["settings.ts"]]]) };
    expect(reachedFlows({ files: ["settings.ts"], runs, context: imported }).unknown).toEqual([]);
  });

  it("reruns the flows that opened a route whose page or layout was added or deleted", () => {
    expect(reached(["app/(staff)/staff/new/page.tsx"]).keys).toEqual(new Set());
    expect(reached(["app/(staff)/staff/supporters/campaigns/letters/page.tsx"]).keys).toEqual(
      keysOf(letters, broken, upload),
    );
    expect(reached(["app/(staff)/staff/outreach/events/layout.tsx"]).keys).toEqual(keysOf(events));
    expect(reached(["app/(sites)/pauseai-uk/(site)/blog/layout.tsx"]).keys).toEqual(keysOf(post));
    expect(reached(["app/error.tsx"]).keys).toEqual(everyRun);
    expect(reached(["app/global-error.tsx"]).keys).toEqual(everyRun);
    const { opened, ...without } = letters;
    void opened;
    expect(
      reachedFlows({
        files: ["app/(staff)/staff/supporters/campaigns/letters/page.tsx"],
        runs: [without],
        context: reachContext(root),
      }).keys,
    ).toEqual(new Set());
  });

  it("reruns the flows reaching what lists a folder, when a file in or under it is added or deleted", () => {
    const added = (files: string[], addedOrDeleted: string[]) =>
      reachedFlows({ files, addedOrDeleted, runs, context: reachContext(root) }).keys;
    expect(
      added(["app/(sites)/pauseai-uk/(site)/new/page.tsx"], ["app/(sites)/pauseai-uk/(site)/new/page.tsx"]),
    ).toEqual(keysOf(sitemap));
    expect(added(["app/(sites)/pauseai-uk/(site)/new/page.tsx"], [])).toEqual(new Set());
    expect(added(["lib/new.ts"], ["lib/new.ts"])).toEqual(new Set());
    // Under app/, what lists it finds the routes: a file that's no route's adds none.
    expect(added([], ["app/(sites)/pauseai-uk/(site)/_components/New.tsx"])).toEqual(new Set());
    expect(added([], ["app/(sites)/pauseai-uk/(site)/new/layout.tsx"])).toEqual(keysOf(sitemap));
    // A file that reaches every flow by rule isn't followed to what lists its folder.
    writeFileSync(join(root, "app/sitemap.ts"), `readdirSync(join(process.cwd(), "netlify", "database"));`);
    try {
      const listing = (file: string) =>
        reachedFlows({ files: [file], addedOrDeleted: [file], runs, context: reachContext(root) }).keys;
      expect(listing("netlify/database/migrations/0200_new.sql")).toEqual(new Set());
      expect(listing("netlify/database-notes/new.ts")).toEqual(keysOf(sitemap));
    } finally {
      writeFileSync(join(root, "app/sitemap.ts"), FILES["app/sitemap.ts"]);
    }
  });

  it("follows no set-up file to what it lists, though every flow reaches it and it names the folder", () => {
    const setUp = "scripts/fresh-database.mjs";
    mkdirSync(join(root, "scripts"), { recursive: true });
    writeFileSync(
      join(root, setUp),
      `readdirSync(join(process.cwd(), "netlify", "database"));\nreadFileSync(join(process.cwd(), "lib", "mps.json"));`,
    );
    writeFileSync(
      join(root, "tests/storyboard/fixtures.ts"),
      `import "../../${setUp}";\n${FILES["tests/storyboard/fixtures.ts"]}`,
    );
    try {
      const context = reachContext(root);
      expect(flowReach(home, context)).toContain(setUp);
      expect(reachedFlows({ files: ["lib/new.ts"], addedOrDeleted: ["lib/new.ts"], runs, context }).keys).toEqual(
        new Set(),
      );
    } finally {
      rmSync(join(root, setUp));
      writeFileSync(join(root, "tests/storyboard/fixtures.ts"), FILES["tests/storyboard/fixtures.ts"]);
    }
  });

  it("reruns the flows reaching what reads a data file: a spec naming it, or code naming its folder", () => {
    expect(reached(["tests/fixtures/uploads/list.csv"])).toEqual({
      keys: keysOf(upload),
      carried: new Map(),
      everything: [],
      unknown: [],
    });
    expect(reached(["lib/server/replies/jane.eml"])).toEqual(nothingReached);
  });
});

describe("reachedFlows, in the gallery's frames", () => {
  const kit = (files: string[], frames: { caption: string; file?: string }[] = galleryKit.frames) =>
    reachedFlows({ files, runs: [{ ...galleryKit, frames }], context: reachContext(root) });

  it("carries the frames of a group whose examples beside their components a change can't reach", () => {
    expect(kit(["components/kit/Band.tsx"])).toEqual({
      keys: keysOf(galleryKit),
      carried: new Map([[galleryKit.key, [tabs, hero]]]),
      everything: [],
      unknown: [],
    });
    expect(kit(["components/kit/Band.module.css"]).carried.get(galleryKit.key)).toEqual([tabs, hero]);
    expect(kit(["components/kit/Tabs.gallery.tsx"]).carried.get(galleryKit.key)).toEqual([band, hero]);
    expect(kit(["components/kit/Frame.tsx"]).carried.get(galleryKit.key)).toEqual([hero]);
  });

  it("pictures every frame of a group for its page and its own file, what they import, or a plain stylesheet", () => {
    for (const file of [
      "components/Hero.tsx",
      "app/(sites)/pauseai-uk/(tools)/gallery/_examples/kit.tsx",
      "app/(sites)/pauseai-uk/(tools)/gallery/[group]/page.tsx",
      "components/kit/tabs.css",
    ])
      expect(kit([file]).carried, file).toEqual(new Map());
    // A file the flow doesn't reach changes nothing of it.
    expect(kit(["components/Letters.tsx", "components/kit/Band.tsx"]).carried.get(galleryKit.key)).toEqual([
      tabs,
      hero,
    ]);
  });

  it("pictures every frame of a group when the change reaches them all, or one recorded no file, or none were recorded", () => {
    expect(kit(["components/kit/Frame.tsx"], [band, tabs]).carried).toEqual(new Map());
    expect(kit(["components/kit/Band.tsx"], [band, { caption: "Tabs" }]).carried).toEqual(new Map());
    expect(kit(["components/kit/Band.tsx"], []).keys).toEqual(keysOf(galleryKit));
    expect(kit(["components/kit/Band.tsx"], []).carried).toEqual(new Map());
  });

  it("takes a frame to show its group's own file when its examples aren't beside it, or the group doesn't import them", () => {
    const tokens = { caption: "Tokens", file: "styles/tokens.css" };
    const letters = { caption: "Letters", file: "components/Letters.tsx" };
    expect(kit(["components/kit/Band.tsx"], [band, band, tokens, letters]).carried.get(galleryKit.key)).toEqual([
      tokens,
      letters,
    ]);
    expect(kit(["components/Hero.tsx"], [band, tokens]).carried).toEqual(new Map());
  });

  it("works out a group's own reach apart from its whole reach", () => {
    const context = reachContext(root);
    const own = flowReach(galleryKit, context, false, new Set(["components/kit/Band.gallery.tsx"]));
    expect(own).not.toContain("components/kit/Band.tsx");
    expect(own).toContain("components/kit/Tabs.tsx");
    expect(flowReach(galleryKit, context)).toContain("components/kit/Band.tsx");
  });
});

describe("flowsToRun", () => {
  const passed = (r: ReturnType<typeof run>, tree = "t1") => ({ ...r, status: "passed", tree, recording: RECORDING });
  const fresh = "desktop|home|A new flow";
  const suite = new Set([home.key, letters.key, events.key, phoneHome.key, fresh]);
  const carried = [passed(home), passed(letters), passed(events), passed(phoneHome)];
  const since = (files: string[]) => ({ files, addedOrDeleted: [] });
  const choose = (
    changedSince: (tree: string) => { files: string[]; addedOrDeleted: string[] } | undefined,
    from: (ReturnType<typeof passed> | Record<string, unknown>)[] = carried,
    phoneTagged = new Set<string>(),
  ) =>
    flowsToRun({
      suite,
      carried: from as never,
      phoneTagged,
      context: reachContext(root),
      changedSince,
    });

  it("runs the flows new to the suite, and those a change since their tree reaches", () => {
    const chosen = choose(() => since(["components/Letters.tsx"]));
    expect(chosen.run).toEqual(new Set([fresh, letters.key]));
    expect(chosen).toMatchObject({
      fresh: 1,
      reached: 1,
      swept: 0,
      everything: [],
      unknown: [],
      changed: ["components/Letters.tsx"],
    });
  });

  it("runs a flow that failed, or that recorded no tree or nothing opened, or recorded it another way", () => {
    const chosen = choose(
      () => since([]),
      [
        { ...passed(home), status: "failed" },
        { ...passed(letters), tree: undefined },
        { ...passed(events), opened: undefined },
        { ...passed(phoneHome), recording: RECORDING - 1 },
      ],
    );
    expect(chosen.run).toEqual(new Set([home.key, letters.key, events.key, phoneHome.key, fresh]));
    expect(chosen).toMatchObject({ fresh: 5, reached: 0, swept: 0 });
  });

  it("runs a flow whose tree git no longer has", () => {
    const chosen = choose(
      (tree) => (tree === "gone" ? undefined : since([])),
      [passed(home, "gone"), passed(letters), passed(events), passed(phoneHome)],
    );
    expect(chosen.run).toEqual(new Set([home.key, fresh]));
    expect(chosen.fresh).toBe(2);
  });

  it("runs every desktop flow, and the phone's tagged ones, when a file that reaches everything changed", () => {
    const untagged = run("phone|staff|Untagged", ["/staff/supporters/campaigns/letters"]);
    const chosen = flowsToRun({
      suite: new Set([...suite, untagged.key]),
      carried: [...carried, passed(untagged)],
      phoneTagged: new Set([phoneHome.key]),
      context: reachContext(root),
      changedSince: () => since(["instrumentation.ts"]),
    });
    expect(chosen.run).toEqual(suite);
    expect(chosen).toMatchObject({ swept: 4, everything: ["instrumentation.ts"] });
  });

  it("runs no more flows for a changed file the map can't place, and says which it was", () => {
    const chosen = choose(() => since(["postcss.config.mjs"]));
    expect(chosen.run).toEqual(new Set([fresh]));
    expect(chosen.unknown).toEqual(["postcss.config.mjs"]);
  });

  it("works out each tree's changes once, for the flows that ran on it, and leaves out flows gone from the suite", () => {
    const asked: string[] = [];
    const chosen = choose(
      (tree) => {
        asked.push(tree);
        return since(tree === "t2" ? ["components/Hero.tsx"] : []);
      },
      [
        passed(home, "t1"),
        passed(letters, "t2"),
        passed(events, "t2"),
        passed(phoneHome, "t1"),
        passed(run("desktop|gone|Gone"), "t3"),
      ],
    );
    expect(asked).toEqual(["t1", "t2"]);
    expect(chosen.run).toEqual(new Set([fresh]));
  });

  it("runs a flow that ran on other installed dependencies, and passes on which files were added or deleted", () => {
    const chosen = flowsToRun({
      suite: new Set([home.key, sitemap.key, letters.key]),
      carried: [
        { ...passed(home), setup: "old" },
        { ...passed(sitemap), setup: "now" },
        { ...passed(letters), setup: "now" },
      ],
      phoneTagged: new Set(),
      context: reachContext(root),
      setup: "now",
      changedSince: () => ({
        files: ["app/(sites)/pauseai-uk/(site)/new/page.tsx"],
        addedOrDeleted: ["app/(sites)/pauseai-uk/(site)/new/page.tsx"],
      }),
    });
    expect(chosen.run).toEqual(new Set([home.key, sitemap.key]));
    expect(chosen).toMatchObject({ fresh: 1, reached: 1 });
  });

  it("runs a gallery flow a change reaches only some frames of, saying which it carries, unless it runs whole anyway", () => {
    const choose = (files: string[]) =>
      flowsToRun({
        suite: new Set([galleryKit.key, home.key]),
        carried: [passed(galleryKit), passed(home)],
        phoneTagged: new Set(),
        context: reachContext(root),
        changedSince: () => since(files),
      });
    const part = choose(["components/kit/Band.tsx"]);
    expect(part.run).toEqual(keysOf(galleryKit));
    expect(part.carried).toEqual(new Map([[galleryKit.key, [tabs, hero]]]));
    expect(part.reached).toBe(1);
    expect(choose(["components/kit/Band.tsx", "proxy.ts"]).carried).toEqual(new Map());
  });

  it("asks what changed since a review last carried a flow, not since it ran", () => {
    const asked: string[] = [];
    choose(
      (tree) => {
        asked.push(tree);
        return since([]);
      },
      [{ ...passed(home, "t1"), seen: "t5" }, passed(letters, "t1"), passed(events, "t5"), passed(phoneHome, "t5")],
    );
    expect(asked).toEqual(["t5", "t1"]);
  });
});

describe("flowsReached", () => {
  const recorded = (r: ReturnType<typeof run>, more: Record<string, unknown> = {}) => ({
    ...r,
    status: "passed",
    recording: RECORDING,
    ...more,
  });
  const fresh = "desktop|home|A new flow";
  const suite = new Set([home.key, letters.key, events.key, fresh]);
  const reach = (records: Record<string, unknown>[], files: string[]) =>
    flowsReached({
      suite,
      records: records as never,
      phoneTagged: new Set(),
      context: reachContext(root),
      changed: { files, addedOrDeleted: [] },
    });

  it("pictures the flows this branch's files reach, and those with no record of what they open", () => {
    const chosen = reach([recorded(home), recorded(letters), recorded(events)], ["components/Letters.tsx"]);
    expect(chosen.run).toEqual(new Set([fresh, letters.key]));
    expect(chosen).toMatchObject({ fresh: 1, reached: 1, changed: ["components/Letters.tsx"] });
  });

  it("reads what a flow opened from the first run that passed and recorded it this way, whatever tree, review or dependencies it was on", () => {
    const chosen = reach(
      [
        { ...recorded(letters), status: "failed", opened: ["/pauseai-uk"] },
        { ...recorded(letters), opened: undefined },
        { ...recorded(letters), recording: RECORDING - 1, opened: ["/pauseai-uk"] },
        recorded(letters, { tree: "t1", seen: "t9", setup: "old" }),
        recorded(letters, { opened: ["/pauseai-uk"] }),
        recorded(home, { tree: "t2" }),
        recorded(events),
      ],
      ["components/Letters.tsx"],
    );
    expect(chosen.run).toEqual(new Set([fresh, letters.key]));
  });

  it("pictures none when the branch changes nothing", () => {
    const chosen = reach(
      [recorded(home), recorded(letters), recorded(events), recorded(run(fresh, ["/pauseai-uk"]))],
      [],
    );
    expect(chosen.run).toEqual(new Set());
  });
});

// Each reads the whole of the site's code, which takes a slow machine many seconds.
describe("this repo", { timeout: 120_000 }, () => {
  const repo = join(import.meta.dirname, "..");

  it("has every file the map names by its path", () => {
    expect(NAMED.filter((path) => !existsSync(join(repo, path)))).toEqual([]);
  });

  it("has no code handed over without an import that the map doesn't know of", () => {
    expect(handOvers(repo, ["app", "components", "lib"])).toEqual([
      // The links a local build prints, kept across the dev server's reloads of the module: no code, and never in
      // the storyboard's build, a fixture build.
      "lib/accounts/local-login.server.ts: uses globalThis",
      // Checks of the posts' authors as the lists load: no code is handed over.
      "lib/content/pauseai-uk/blog/index.ts: calls checkPostAuthors() as it loads",
      "lib/content/pauseai-uk/briefings/index.ts: calls checkPostAuthors() as it loads",
      // The fakes' mail, answers and Luma calendars, kept for each flow's database or test across the build's copies of a
      // module: no code.
      "lib/server/fixtures/fakes/blobs.ts: uses globalThis",
      "lib/server/fixtures/fakes/google.ts: uses globalThis",
      "lib/server/fixtures/flow-luma.ts: uses globalThis",
      "lib/server/fixtures/letters-inbox.ts: uses globalThis",
      // Handed the work's deadline by deadlines.server.ts (HANDED_OVER).
      "lib/server/outside-services/deadlines.server.ts: calls registerDeadlines() as it loads",
      // Handed the run in progress by run-store.server.ts (HANDED_OVER), and the keeper of errors by
      // instrumentation.ts, which a flow that kept an error records as opened (ERRORS_KEPT).
      "lib/server/problems.server.ts: uses globalThis",
      "lib/server/run-store.server.ts: calls registerRunStore() as it loads",
    ]);
  });

  it("has no import that the map can't follow, in what the site and its flows run", () => {
    expect(
      unresolvedImports(repo, ["app", "components", "lib", "styles", "tests/storyboard", "tests/fixtures"]),
    ).toEqual([]);
  });
});
