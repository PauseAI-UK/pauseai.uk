import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// The staff pages are every organisation's (plans/organisations.md), so
// their words name the organisation whose pages they are, never PauseAI UK:
// its name (`organisation.name`, or staffNameOf()), its address (addressOf())
// and its staff domains (`organisation.staffDomains`), which a copy
// function takes from its caller (lib/organisation-names.ts). This fails on
// "PauseAI UK" or "pauseai.uk" written in the staff pages' words: a string
// or JSX text in a copy file or a staff component. A comment may say either.

const ROOT = join(__dirname, "..", "..");

/** What names PauseAI UK: its name, or its address, an email address at it among them. */
const NAMES_IT = /PauseAI UK|pauseai\.uk/i;

/**
 * The files whose words are PauseAI UK's own still, each with why. The check
 * fails on one that no longer names it, so the list stays true.
 */
const ITS_OWN: Record<string, string> = {
  // Features only PauseAI UK has, as they're about the UK's politicians and press.
  "lib/letters/copy.ts": "who a letter to a UK politician is from",
  "lib/mailings/copy.ts": "who a test of a mailing to UK politicians is from",
  "app/(staff)/staff/_components/press/PressFinds.tsx": "which PauseAI a piece of UK press coverage is about",
  // Who an organisation's messages are from, and what they say, become its own with its emails and texts.
  "lib/broadcasts/copy.ts": "a new broadcast's signature, and who a copy of one is from",
  "lib/broadcasts/waiting-room-copy.ts": "the WhatsApp waiting room's texts to people",
  "lib/conferences/sent-copy.ts": "the emails to people who signed up for a conference",
  "lib/email/copy.ts": "the name the policy inbox goes by on emails to it",
  "lib/supporters/copy.ts": "the consent topics and membership, which are PauseAI UK's rules",
  // An example in a field of the sign-up import, which is of the UK's local groups.
  "app/(staff)/staff/_components/supporters/copy.ts": "the example of a local WhatsApp group's name",
};

/** Whether a file holds the staff pages' words: a copy file, the shared vocabulary, or a staff component. */
function hasStaffWords(path: string): boolean {
  if (/\.(test|gallery|gallery\.client|examples)\.tsx?$/.test(path)) return false;
  if (/(^|[/-])copy\.ts$/.test(path) || path === "lib/staff-vocabulary.ts") return true;
  return path.startsWith("app/(staff)/") && path.endsWith(".tsx");
}

function files(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return files(path);
    return hasStaffWords(path) ? [path] : [];
  });
}

/** Each place in `text`, a file's code, whose words name PauseAI UK, as `file:line  words`. */
function named(file: string, text: string): string[] {
  if (!NAMES_IT.test(text)) return [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: ts.Node[] = [];
  const visit = (node: ts.Node) => {
    const words =
      ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node) || ts.isJsxText(node) ? node.text : undefined;
    if (words !== undefined && NAMES_IT.test(words)) found.push(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found.map((node) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    return `${file}:${line + 1}  ${node.getText(source).slice(0, 80)}`;
  });
}

const MESSAGE =
  "The staff pages' words name the organisation whose pages they are: take its name, address or staff domains as an argument (lib/organisation-names.ts), or list the file in ITS_OWN with why its words are PauseAI UK's own.";

describe("the staff pages' words", () => {
  const all = ["lib", "app/(staff)"].flatMap(files);

  it("name PauseAI UK only where they're its own", () => {
    expect(all.length).toBeGreaterThan(100);
    const found = all
      .filter((file) => !(file in ITS_OWN))
      .flatMap((file) => named(file, readFileSync(join(ROOT, file), "utf8")));
    expect(found, MESSAGE).toEqual([]);
  });

  it("still name it in each file listed as its own", () => {
    const stale = Object.keys(ITS_OWN).filter(
      (file) => !all.includes(file) || named(file, readFileSync(join(ROOT, file), "utf8")).length === 0,
    );
    expect(stale).toEqual([]);
  });

  it("would spot its name or address in a string, a template or JSX text, and leaves a comment alone", () => {
    const code = [
      'const a = { title: "Error on pauseai.uk server" };',
      "const b = (who: string) => `${who} from PauseAI UK`;",
      "const c = <p>Sign in with your pauseai.uk account</p>;",
      "// Everyone else at pauseai.uk, who works for PauseAI UK.",
      "const d = (site: string) => `Error on ${site} server`;",
    ];
    expect(named("a.tsx", code.join("\n")).map((one) => one.split("  ")[0])).toEqual(["a.tsx:1", "a.tsx:2", "a.tsx:3"]);
  });

  it("reads the copy files, the shared vocabulary and the staff components, and not their tests or examples", () => {
    expect(
      [
        "lib/oversight/copy.ts",
        "lib/broadcasts/waiting-room-copy.ts",
        "lib/staff-vocabulary.ts",
        "app/(staff)/staff/_components/accounts/copy.ts",
        "app/(staff)/staff/_components/accounts/LoginForm.tsx",
      ].filter(hasStaffWords),
    ).toHaveLength(5);
    expect(
      [
        "lib/oversight/copy.test.ts",
        "lib/accounts/permissions.ts",
        "app/(staff)/staff/_components/accounts/LoginForm.browser.test.tsx",
        "app/(staff)/staff/_components/accounts/LoginForm.gallery.tsx",
        "app/(staff)/staff/_components/letters/LettersTable.examples.ts",
        "app/(staff)/staff/api/dev-login/route.ts",
        "app/(sites)/(pauseai-uk)/(site)/page.tsx",
      ].filter(hasStaffWords),
    ).toEqual([]);
  });
});
