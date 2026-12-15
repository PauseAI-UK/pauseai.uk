import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { SKIP_DIRS } from "@/scripts/skip-dirs.mjs";
import { CHANNELS, PROVIDER_NAMES } from "@/lib/providers";

// No code asks which provider sends a mailing or a broadcast, or which
// channel it's on, by its name (lib/providers.ts; docs/code-structure.md,
// "Kinds of a thing"): it asks the provider's entry, in PROVIDERS or
// COPY_PROVIDERS (lib/broadcasts/providers.server.ts), or picks by channel
// with byChannel() or byProvider(), each of which names every member. So a
// new provider, such as one for SMS, needs only its entries, and whatever it
// lacks is a type error. This fails on code anywhere else that compares a
// provider by name (`provider === "gmail"`, `case "whatsapp":`,
// `m.provider = 'postmark'`), reads send_by, which provider replaced, or
// compares a mailing's channel by name (`broadcast.channel === "text"`,
// `m.channel = 'email'`). A permission's channel ("email" or "phone") and a
// notification's are other things, and left alone, as is setting a value.

/** The site's code, and what tests share: everything that runs a query or draws a page. */
const SITE = ["app", "components", "lib", "netlify", "tests"];

/** The two files that may name them, and the schema's types, which list every column. */
const MODULES = ["lib/providers.ts", "lib/broadcasts/providers.server.ts", "tests/columns.generated.ts"];

/** Where a channel compared by name is a mailing's: the code of broadcasts, mailings and letters, and their pages. */
const MAILING_CODE = [
  "lib/broadcasts/",
  "lib/mailings/",
  "lib/letters/",
  "app/(staff)/staff/_components/broadcasts/",
  "app/(staff)/staff/_components/mailings/",
];

const PROVIDER_WORDS: readonly string[] = PROVIDER_NAMES;
const CHANNEL_WORDS: readonly string[] = CHANNELS;

/** Something named as a provider, or as what one was before (send_by). */
const NAMED_PROVIDER = /provider|send_?by/i;

/** Something named as a channel. */
const NAMED_CHANNEL = /channel$/i;

/** send_by, read or written, which provider replaced. */
const SEND_BY = /\bsend_by\b|\bsendBy\b/;

/** A provider compared with one written out, in SQL, after the word that makes it a test rather than a setting. */
const SQL_PROVIDER = new RegExp(
  `\\b(?:WHERE|AND|OR|WHEN|ON|NOT)\\s+(?:\\w+\\.)?provider\\s*(?:=|<>|!=|(?:NOT\\s+)?IN\\b)\\s*\\(?\\s*'(?:${PROVIDER_WORDS.join("|")})'`,
  "i",
);

/** A mailing's channel compared with one written out, in SQL: in a statement that reads mailings. */
const SQL_CHANNEL = new RegExp(`\\bchannel\\s*(?:=|<>|!=)\\s*'(?:${CHANNEL_WORDS.join("|")})'`, "i");
const READS_MAILINGS = /\bmailings\b/;

const COMPARING = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
]);

/** Each place in `text`, a file's code, that names a provider or a mailing's channel to tell them apart, as `file:line  code`. */
function comparisons(file: string, text: string): string[] {
  const mailingCode = MAILING_CODE.some((folder) => file.startsWith(folder));
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  /** Whether `node` is a provider's or a channel's name written out, compared with something named as one. */
  const naming = (node: ts.Node, against: ts.Node) => {
    if (!ts.isStringLiteralLike(node)) return false;
    const other = against.getText(source);
    if (PROVIDER_WORDS.includes(node.text) && NAMED_PROVIDER.test(other)) return true;
    return mailingCode && CHANNEL_WORDS.includes(node.text) && NAMED_CHANNEL.test(other);
  };
  const found: ts.Node[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isBinaryExpression(node) && COMPARING.has(node.operatorToken.kind)) {
      if (naming(node.left, node.right) || naming(node.right, node.left)) found.push(node);
    } else if (ts.isCaseClause(node) && naming(node.expression, node.parent.parent.expression)) found.push(node);
    else if (
      ts.isStringLiteralLike(node) ||
      ts.isTemplateExpression(node) ||
      ts.isNoSubstitutionTemplateLiteral(node)
    ) {
      const code = node.getText(source);
      const sqlChannel = SQL_CHANNEL.test(code) && (mailingCode || READS_MAILINGS.test(code));
      if (SQL_PROVIDER.test(code) || sqlChannel || SEND_BY.test(code)) found.push(node);
    } else if (ts.isIdentifier(node) && SEND_BY.test(node.text)) found.push(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return [...new Set(found)].map((node) => {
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

const INSTEAD =
  "Don't compare a provider or a mailing's channel with its name, or read send_by. Ask the provider's entry: " +
  "PROVIDERS in lib/providers.ts for what it is, COPY_PROVIDERS in lib/broadcasts/providers.server.ts for what it " +
  "does; pick by channel with byChannel() or byProvider(); or for a query, providersWhere(fact) or onChannel(). If " +
  "what the code needs isn't there, add it to the entries, for every provider.";

describe("telling providers and channels apart by name", () => {
  // Parsing every file takes over Vitest's five seconds on a loaded CI runner.
  it("happens nowhere but in the providers' own modules", { timeout: 60_000 }, () => {
    const files = SITE.flatMap(siteFiles).filter((file) => !MODULES.includes(file));
    expect(files.length).toBeGreaterThan(100);
    expect(
      files.flatMap((file) => comparisons(file, readFileSync(file, "utf8"))),
      INSTEAD,
    ).toEqual([]);
  });

  it("would spot each way of asking which provider or channel it is", () => {
    const code = [
      'if (broadcast.provider === "gmail") a();',
      'if ("postmark" !== provider) a();',
      'switch (copy.provider) { case "whatsapp": a(); }',
      "query(\"SELECT 1 FROM mailings m WHERE m.provider = 'postmark'\");",
      "query(\"SELECT CASE WHEN provider <> 'gmail' THEN 1 END FROM mailings\");",
      "query(\"SELECT 1 FROM mailings WHERE provider IN ('gmail', 'postmark')\");",
      "const by = row.sendBy;",
      'query("SELECT send_by FROM mailings");',
      'if (broadcast.channel === "text") a();',
      'const words = channel !== "email" ? a : b;',
      "query(\"SELECT 1 FROM broadcast_messages c JOIN mailings m ON m.id = c.mailing_id WHERE m.channel = 'text'\");",
    ];
    expect(comparisons("lib/broadcasts/a.ts", code.join("\n")).map((one) => one.split("  ")[0])).toEqual(
      code.map((_, i) => `lib/broadcasts/a.ts:${i + 1}`),
    );
  });

  it("leaves alone what sets one, asks its entry, or compares another kind of channel", () => {
    const code = [
      'const row = { provider: "gmail", channel: "email" };',
      "query(\"UPDATE mailings SET provider = 'postmark' WHERE id = $1\");",
      "if (PROVIDERS[broadcast.provider].receipts.delivered) a();",
      'query("SELECT 1 FROM mailings WHERE provider = ANY($1)", [providersWhere((p) => p.softBounceResolves)]);',
      'if (permission.channel === "phone") a();',
      "query(\"SELECT 1 FROM notification_sends WHERE channel = 'email'\");",
      'if (block.backend === "gmail") a();',
    ];
    expect(comparisons("lib/supporters/a.ts", code.join("\n"))).toEqual([]);
  });
});
