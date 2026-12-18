import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { SKIP_DIRS } from "@/scripts/skip-dirs.mjs";
import { PURPOSES } from "@/lib/email/purposes";
import { NOTIFICATION_KINDS } from "@/lib/email/notification-kinds";
import { TILES } from "@/lib/dashboard/dashboard";
import { FREEZE_LOZENGES, FREEZE_SIGNUP_IDS } from "@/lib/events/freeze-signups";
import { KEY_COMES } from "@/lib/keys/keys";
import { MARCHES } from "@/lib/marches";
import { STOP_REASONS } from "@/lib/broadcasts/statuses";

// No code outside a kind's module asks which member it has by the member's
// name (docs/code-rules.md, "Kinds of a thing"): it asks the member's
// entry, so a new member needs only its entry, and whatever it lacks is a
// type error. This fails on code anywhere else that compares one of a kind's
// names, written out, with something named as that kind: with ===, !==, ==
// or !=, or as a `case`. Setting a value, as a row or a test does, isn't
// asking which it is. SQL isn't read: a feature's query picks its own rows
// by their purpose or kind, which is asking for those rows, not branching.
//
// Each kind here has names distinct enough to find. A kind whose names are
// everyday words ("letter", "email", "bulk") has its own check where one is
// practical (tests/checks/providers.test.ts, campaign-kinds.test.ts), or
// none.

/** The site's code, and what tests share: everything that runs a query or draws a page. */
const SITE = ["app", "components", "lib", "netlify", "tests"];

type Kind = {
  /** The file that may name them. */
  module: string;
  /** Its members' names. */
  names: readonly string[];
  /** Something named as one of the kind, which a name compared with it asks of. */
  named: RegExp;
  /** What to do instead, for the failure to say. */
  instead: string;
};

const KINDS: Record<string, Kind> = {
  "a purpose of an email": {
    module: "lib/email/purposes.ts",
    names: Object.keys(PURPOSES),
    named: /purpose/i,
    instead: "Ask the purpose's entry in PURPOSES (lib/email/purposes.ts), or a list made from it.",
  },
  "a kind of notification": {
    module: "lib/email/notification-kinds.ts",
    names: Object.keys(NOTIFICATION_KINDS),
    named: /kind/i,
    instead: "Ask the kind's entry in NOTIFICATION_KINDS (lib/email/notification-kinds.ts), or OPEN_KINDS.",
  },
  "a tile of the dashboard": {
    module: "lib/dashboard/dashboard.ts",
    names: Object.keys(TILES),
    named: /tile|metric/i,
    instead: "Ask the tile's entry in TILES (lib/dashboard/dashboard.ts).",
  },
  "a march": {
    module: "lib/marches.ts",
    names: Object.keys(MARCHES),
    named: /march/i,
    instead: "Ask the march's entry in MARCHES (lib/marches.ts).",
  },
  "a sign-up of the March to Freeze AI's form": {
    module: "lib/events/freeze-signups.ts",
    names: [...FREEZE_SIGNUP_IDS, ...FREEZE_LOZENGES.map((lozenge) => lozenge.id)],
    named: /signup|lozenge/i,
    instead:
      "Ask the sign-up's entry in FREEZE_SIGNUPS, or its lozenge's in FREEZE_LOZENGES (lib/events/freeze-signups.ts).",
  },
  "how a key comes to be": {
    module: "lib/keys/keys.ts",
    names: KEY_COMES,
    named: /comes/i,
    instead: "Ask thatCome() (lib/keys/keys.ts), or a table with an entry for each way (KeyComes).",
  },
  "why a broadcast waited or stopped": {
    module: "lib/broadcasts/statuses.ts",
    names: STOP_REASONS,
    named: /reason/i,
    instead:
      "Ask the reason's entry in lib/broadcasts/statuses.ts, or key a table by StopReason or WaitReason with satisfies, so each has its own.",
  },
};

const COMPARING = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
]);

/** Each place in `text`, a file's code, that asks `kind` which member it is by name, as `file:line  code`. */
function comparisons(kind: Kind, file: string, text: string): string[] {
  if (!kind.names.some((name) => text.includes(name))) return [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  /** Whether `node` is one of the kind's names written out, compared with something named as the kind. */
  const naming = (node: ts.Node, against: ts.Node) =>
    ts.isStringLiteralLike(node) && kind.names.includes(node.text) && kind.named.test(against.getText(source));
  const found: ts.Node[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isBinaryExpression(node) && COMPARING.has(node.operatorToken.kind)) {
      if (naming(node.left, node.right) || naming(node.right, node.left)) found.push(node);
    } else if (ts.isCaseClause(node) && naming(node.expression, node.parent.parent.expression)) found.push(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found.map((node) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    return `${file}:${line + 1}  ${node.getText(source).split("\n")[0]}`;
  });
}

/** Every file of the site's code but its tests, by its path from the repo's root. */
function siteFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : siteFiles(path);
    return /\.(tsx?|mjs)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [relative(process.cwd(), path)] : [];
  });
}

describe("asking a kind which member it is by name", () => {
  const files = SITE.flatMap(siteFiles).map((file) => ({ file, text: readFileSync(file, "utf8") }));

  for (const [name, kind] of Object.entries(KINDS)) {
    // Parsing every file that names a member takes over Vitest's five seconds on a loaded CI runner.
    it(`happens nowhere but in its module, for ${name}`, { timeout: 60_000 }, () => {
      expect(files.length).toBeGreaterThan(100);
      const elsewhere = files.filter(({ file }) => file !== kind.module);
      expect(
        elsewhere.flatMap(({ file, text }) => comparisons(kind, file, text)),
        `Don't compare ${name} with its name. ${kind.instead} If what the code needs isn't there, add it, for every member.`,
      ).toEqual([]);
    });
  }

  const example: Kind = {
    module: "lib/a.ts",
    names: ["staff-login", "mailing-test"],
    named: /purpose/i,
    instead: "",
  };

  it("would spot each way of asking which member it is", () => {
    const code = [
      'if (send.purpose === "staff-login") a();',
      'if ("mailing-test" !== purpose) a();',
      'switch (row.purpose) { case "staff-login": a(); }',
      'const found = purpose == "mailing-test" ? a : b;',
    ];
    expect(comparisons(example, "b.ts", code.join("\n")).map((one) => one.split("  ")[0])).toEqual(
      code.map((_, i) => `b.ts:${i + 1}`),
    );
  });

  it("leaves alone what sets one, asks its entry, or compares something else with a name it shares", () => {
    const code = [
      'const row = { purpose: "staff-login" };',
      'await sendEmail({ to, purpose: "mailing-test" });',
      "if (PURPOSES[send.purpose].staff) a();",
      'if (page.slug === "staff-login") a();',
      "query(\"SELECT 1 FROM email_sends WHERE purpose = 'staff-login'\");",
    ];
    expect(comparisons(example, "b.ts", code.join("\n"))).toEqual([]);
  });
});
