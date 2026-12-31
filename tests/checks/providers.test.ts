import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import * as ts from "typescript/ast";
import { describe, expect, it } from "vitest";
import { SKIP_DIRS } from "@/scripts/skip-dirs.mjs";
import { CHANNELS, PROVIDER_NAMES } from "@/lib/providers";
import { parse, switchedOn } from "../../scripts/parse.mjs";

// No code asks which provider sends a mailing or a broadcast, or which
// channel it's on, by its name (lib/providers.ts; docs/code-rules.md,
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
  const source = parse(file, text);
  /** Whether `node` is a provider's or a channel's name written out, compared with something named as one. */
  const naming = (node: ts.Node, against: ts.Node) => {
    if (!ts.isStringLiteralLikeNode(node)) return false;
    const other = against.getText(source);
    if (PROVIDER_WORDS.includes(node.text) && NAMED_PROVIDER.test(other)) return true;
    return mailingCode && CHANNEL_WORDS.includes(node.text) && NAMED_CHANNEL.test(other);
  };
  const found: ts.Node[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isBinaryExpression(node) && COMPARING.has(node.operatorToken.kind)) {
      if (naming(node.left, node.right) || naming(node.right, node.left)) found.push(node);
    } else if (ts.isCaseClause(node) && naming(node.expression, switchedOn(node))) found.push(node);
    else if (
      ts.isStringLiteralLikeNode(node) ||
      ts.isTemplateExpression(node) ||
      ts.isNoSubstitutionTemplateLiteral(node)
    ) {
      const code = node.getText(source);
      const sqlChannel = SQL_CHANNEL.test(code) && (mailingCode || READS_MAILINGS.test(code));
      if (SQL_PROVIDER.test(code) || sqlChannel || SEND_BY.test(code)) found.push(node);
    } else if (ts.isIdentifier(node) && SEND_BY.test(node.text)) found.push(node);
    node.forEachChild(visit);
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
  it("happens nowhere but in the providers' own modules", () => {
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

// Every message the site sends is kept in the send log (sends), so nothing
// sends one but what keeps it: an email by the sending layer
// (lib/email/email.server.ts), and a text by handing its send to textSent
// (lib/broadcasts/whatsapp-texts.server.ts). This fails on a call to an
// outside service's send anywhere else, outside the services' own modules.

/** Each outside service's sends, and how a call to one is allowed. */
const SENDS = [
  {
    names: /\b(?:sendEmail|sendGmail|sendRawGmail)\(/g,
    allowed: (file: string) => file === "lib/email/email.server.ts",
  },
  { names: /\b(?:sendTemplate|sendText|sendReaction)\(/g, allowed: (_: string, before: string) => HANDED.test(before) },
];

/** What comes just before a text's send handed to textSent: `textSent(text, () => `. */
const HANDED = /\btextSent\(\s*\w+,\s*\(\)\s*=>\s*$/;

/** Where the outside services' sends are defined, and faked. */
const SERVICES = ["lib/server/outside-services/", "lib/server/fixtures/"];

/** Each send in `code` that isn't kept in the send log, as `file:line  code`. */
function unkeptSends(file: string, code: string): string[] {
  return SENDS.flatMap(({ names, allowed }) =>
    [...code.matchAll(names)]
      .filter((match) => !allowed(file, code.slice(0, match.index)))
      .map((match) => {
        const line = code.slice(0, match.index).split("\n").length;
        return `${file}:${line}  ${code.split("\n")[line - 1].trim()}`;
      }),
  );
}

describe("sending a message", () => {
  it("goes through what keeps it in the send log", () => {
    const files = SITE.flatMap(siteFiles).filter((file) => !SERVICES.some((dir) => file.startsWith(dir)));
    expect(
      files.flatMap((file) => unkeptSends(file, readFileSync(file, "utf8"))),
      "Send an email by the sending layer (sendWith in lib/email/email.server.ts), and a text by handing its send " +
        "to textSent (lib/broadcasts/whatsapp-texts.server.ts), so it's kept in the send log.",
    ).toEqual([]);
  });

  it("would spot a send outside them, and leave one handed to textSent", () => {
    const code = [
      'await sendEmail({ To: "jane.smith@example.com" });',
      "await sendText(keys, from, to, words);",
      "await textSent(text, () => sendText(keys, from, to, words));",
      "await textSent(text, () =>\n  sendReaction(keys, from, to, id, emoji),\n);",
    ];
    expect(unkeptSends("lib/broadcasts/a.ts", code.join("\n")).map((one) => one.split("  ")[0])).toEqual([
      "lib/broadcasts/a.ts:1",
      "lib/broadcasts/a.ts:2",
    ]);
    expect(unkeptSends("lib/email/email.server.ts", code[0])).toEqual([]);
  });
});

/**
 * What may call WhatsApp's API (lib/server/outside-services/whatsapp.server.ts):
 * WhatsApp's own modules, which its entry in COPY_PROVIDERS and its webhook
 * use; the waiting room, which is WhatsApp's alone, as it sends a WhatsApp
 * community's link; WhatsApp's alerts to staff, which link to WhatsApp
 * Manager; and the Keys page, which asks each service with its key.
 * Everything else asks a text provider by its entry, so texts by another
 * provider need nothing changed there.
 */
const CALLS_WHATSAPP = [
  /^lib\/broadcasts\/whatsapp-[a-z-]+\.server\.ts$/,
  /^lib\/broadcasts\/providers\.server\.ts$/,
  /^lib\/broadcasts\/waiting-room[a-z-]*\.server\.ts$/,
  /^lib\/broadcasts\/broadcast-notifications\.server\.ts$/,
  /^lib\/keys\/checks\.server\.ts$/,
];

/** Whether `code` in `file` calls WhatsApp's API where it may not (CALLS_WHATSAPP). */
function callsWhatsApp(file: string, code: string): boolean {
  return (
    /from "@\/lib\/server\/outside-services\/whatsapp\.server"/.test(code) &&
    !CALLS_WHATSAPP.some((allowed) => allowed.test(file))
  );
}

describe("calling WhatsApp", () => {
  it("is done only by WhatsApp's own code", () => {
    const files = SITE.flatMap(siteFiles).filter((file) => !SERVICES.some((dir) => file.startsWith(dir)));
    expect(
      files.filter((file) => callsWhatsApp(file, readFileSync(file, "utf8"))),
      "Ask the text provider's entry (textsBy in lib/broadcasts/providers.server.ts) rather than calling WhatsApp, " +
        "so texts by another provider work there too.",
    ).toEqual([]);
  });

  it("would spot a call from elsewhere", () => {
    const code = 'import { sendText } from "@/lib/server/outside-services/whatsapp.server";';
    expect(callsWhatsApp("lib/broadcasts/answers.server.ts", code)).toBe(true);
    expect(callsWhatsApp("lib/broadcasts/whatsapp-texts.server.ts", code)).toBe(false);
    expect(callsWhatsApp("lib/broadcasts/answers.server.ts", 'import { textsBy } from "./providers.server";')).toBe(
      false,
    );
  });
});
