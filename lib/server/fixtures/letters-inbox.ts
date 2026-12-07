// The fake Gmail's mailboxes: the letters inbox (LETTERS_INBOX), which
// keeps what's sent to its addresses, the plain one and every proxy, and
// serves it to the site's reading of it, so letters can be relayed end to
// end on fixture data; and any other account a test delivers mail to, such
// as a politician's reply to a mailing from a staff member's Gmail. An
// account nobody delivers to has an empty mailbox (fakes/google.ts).
//
// One set of mailboxes for each storyboard flow, by the database it names
// (`scope`), as flows run at once against one server; one for each Vitest
// process. Mail from outside, an MP's reply or a bounce, is a file a test
// writes in LETTERS_INBOX_DIR/<scope>/ (deliverToGmail), which the server
// picks up the next time it looks, or in Vitest, put straight in. A file's
// name says the account it's for, after a ~, the letters inbox if none; one
// whose name ends .spam.eml arrives in Spam; one that ends .empty empties
// every mailbox of the scope (emptyLettersInbox).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { historyIdNow } from "./inbox-clock";

export type InboxMessage = { id: string; raw: string; labels: Set<string>; historyId: number };

type Mailbox = { messages: InboxMessage[] };

/** A scope's mailboxes, by account, and the files of theirs already picked up. */
type Mailboxes = { accounts: Map<string, Mailbox>; files: Set<string> };

/** The history ID of a mailbox with nothing in it, as the fake profile says for any account. */
const FIRST_HISTORY = 1000;

/**
 * A history ID for a message arriving now: later than any before it, and
 * than historyIdNow() when a flow's database was made, so a flow run again
 * on a database of the same name reads only what arrived since.
 */
let lastHistory = 0;
function nextHistoryId(): number {
  lastHistory = Math.max(lastHistory + 1, historyIdNow());
  return lastHistory;
}

const MAILBOXES = ((globalThis as { fixtureGmail?: Map<string, Mailboxes> }).fixtureGmail ??= new Map());

/** The letters inbox's account, as the fake Gmail names it. */
const lettersAccount = () => process.env.LETTERS_INBOX!.toLowerCase();

/** `account`'s mailbox among `mailboxes`, made empty if it has none yet. */
function mailboxIn(mailboxes: Mailboxes, account: string): Mailbox {
  let mailbox = mailboxes.accounts.get(account);
  if (!mailbox) {
    mailbox = { messages: [] };
    mailboxes.accounts.set(account, mailbox);
  }
  return mailbox;
}

/** `account`'s mailbox in `scope`, with any files written for the scope since it was last looked at. */
export function mailboxOf(scope = "default", account = lettersAccount()): Mailbox {
  let mailboxes = MAILBOXES.get(scope);
  if (!mailboxes) {
    mailboxes = { accounts: new Map(), files: new Set() };
    MAILBOXES.set(scope, mailboxes);
  }
  // Each turbopackIgnore here and below: a path known only when it runs, in a folder of fixture builds alone, which
  // left to itself Turbopack answers by tracing the whole project into every build's server code.
  const dir = process.env.LETTERS_INBOX_DIR && join(/*turbopackIgnore: true*/ process.env.LETTERS_INBOX_DIR, scope);
  if (dir && existsSync(/*turbopackIgnore: true*/ dir)) {
    for (const file of readdirSync(/*turbopackIgnore: true*/ dir).sort()) {
      if (mailboxes.files.has(file)) continue;
      mailboxes.files.add(file);
      if (file.endsWith(".empty")) mailboxes.accounts.clear();
      else {
        const to = /~(.+?)(?:\.spam)?\.eml$/.exec(file)?.[1] ?? lettersAccount();
        receive(mailboxIn(mailboxes, to), readFileSync(join(dir, file), "latin1"), file.endsWith(".spam.eml"));
      }
    }
  }
  return mailboxIn(mailboxes, account.toLowerCase());
}

/** The letters inbox of `scope` (mailboxOf). */
export function lettersMailbox(scope = "default"): Mailbox {
  return mailboxOf(scope);
}

/**
 * Puts a message in a mailbox, unread, in its Inbox or Spam; or one it
 * sent, under the ID it was sent with, in Sent, and in the Inbox too if it
 * was to itself.
 */
function receive(mailbox: Mailbox, raw: string, spam: boolean, sent?: { id: string; toSelf: boolean }): InboxMessage {
  const historyId = nextHistoryId();
  // The same every run: from where it is in its own mailbox, and what it says but the UUIDs each run makes
  // afresh and testMail's Message-ID, which counts what its worker has sent; not the history ID, which counts
  // every mailbox's messages. Those two count in whatever order the flows run.
  const steady = raw
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "uuid")
    .replace(/<test-\d+@parliament\.example>/g, "<test>");
  const id =
    sent?.id ?? createHash("sha256").update(`${mailbox.messages.length}\n${steady}`).digest("hex").slice(0, 16);
  const labels = sent ? ["SENT", ...(sent.toSelf ? ["INBOX", "UNREAD"] : [])] : [spam ? "SPAM" : "INBOX", "UNREAD"];
  const message = { id, raw, labels: new Set(labels), historyId };
  // One message to an ID, as in Gmail. A sent one's ID is the same every run, and a flow run again on one
  // server sends its letter again into the mailbox of the same name: the newest takes the old one's place,
  // so what's served under the ID is what the flow has just sent.
  mailbox.messages = mailbox.messages.filter((other) => other.id !== id);
  mailbox.messages.push(message);
  return message;
}

/** The mailbox's history ID now: its newest message's. */
export function historyIdOf(mailbox: Mailbox): number {
  return mailbox.messages.at(-1)?.historyId ?? FIRST_HISTORY;
}

/**
 * Keeps a message the letters inbox sent in its mailbox, as Gmail does:
 * in Sent, under the ID it was sent with, and if it was to one of its own
 * addresses, in the Inbox too, one message.
 */
export function keepSent(raw: string, id: string, toSelf: boolean, scope?: string): void {
  receive(lettersMailbox(scope), raw, false, { id, toSelf });
}

let written = 0;

/**
 * Empties every mailbox of `scope` in the server that reads `dir`
 * (LETTERS_INBOX_DIR), by a file it picks up the next time it looks: a
 * storyboard flow's database is new each run but has the same name, and
 * mail the server kept from a run before would change the IDs it gives
 * what arrives now, which the staff pages show.
 */
export function emptyLettersInbox(scope: string, dir: string): void {
  mkdirSync(join(/*turbopackIgnore: true*/ dir, scope), { recursive: true });
  writeFileSync(join(dir, scope, `${Date.now()}-${process.pid}-${String(++written).padStart(4, "0")}.empty`), "");
}

/**
 * Delivers `raw`, a whole message, to `account`'s mailbox in `scope`: a
 * file for the server to pick up in `dir` (LETTERS_INBOX_DIR, unless a
 * storyboard flow names the build's), else straight into this process's
 * mailbox. In Spam if `spam`.
 */
export function deliverToGmail(
  account: string,
  raw: string,
  { scope = "default", spam = false, dir = process.env.LETTERS_INBOX_DIR } = {},
): void {
  if (!dir) {
    receive(mailboxOf(scope, account), raw, spam);
    return;
  }
  mkdirSync(join(/*turbopackIgnore: true*/ dir, scope), { recursive: true });
  const name = `${Date.now()}-${process.pid}-${String(++written).padStart(4, "0")}~${account.toLowerCase()}${spam ? ".spam" : ""}.eml`;
  writeFileSync(join(dir, scope, name), raw, "latin1");
}

/** Delivers `raw` to the letters inbox of `scope`, as deliverToGmail does. */
export function deliverToLettersInbox(
  raw: string,
  options: { scope?: string; spam?: boolean; dir?: string | undefined } = {},
): void {
  deliverToGmail(lettersAccount(), raw, options);
}

/** A message's headers, by name as written, unfolded. */
function headersOf(raw: string): { name: string; value: string }[] {
  const end = raw.search(/\r?\n\r?\n/);
  return (end < 0 ? raw : raw.slice(0, end))
    .replace(/\r?\n[ \t]+/g, " ")
    .split(/\r?\n/)
    .filter((line) => line.includes(":"))
    .map((line) => ({
      name: line.slice(0, line.indexOf(":")).trim(),
      value: line.slice(line.indexOf(":") + 1).trim(),
    }));
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
}

/** The labels a mailbox has made, by name. */
const LABELS = ((globalThis as { fixtureInboxLabels?: Map<string, string> }).fixtureInboxLabels ??= new Map());

/**
 * The Gmail API, for a mailbox here, the letters inbox's unless `account`
 * names another: its history, its messages' headers and whole, labelling
 * and trashing them, and its labels. Undefined for a call it doesn't
 * answer, which the fake for every account does.
 */
export function lettersInboxResponse(
  path: string,
  params: URLSearchParams,
  init: RequestInit | undefined,
  scope: string | undefined,
  account?: string,
): Response | undefined {
  const mailbox = mailboxOf(scope, account);
  const body = () => JSON.parse(String(init!.body)) as Record<string, unknown>;
  if (path === "/profile") return undefined;
  if (path === "/history") {
    const start = Number(params.get("startHistoryId"));
    const added = mailbox.messages.filter((m) => m.historyId > start);
    return json({
      historyId: String(historyIdOf(mailbox)),
      ...(added.length && {
        history: added.map((m) => ({ id: String(m.historyId), messagesAdded: [{ message: { id: m.id } }] })),
      }),
    });
  }
  if (path === "/labels") {
    if (init?.method === "POST") {
      const name = String(body().name);
      const id = `Label_${LABELS.size + 1}`;
      LABELS.set(name, id);
      return json({ id, name });
    }
    return json({
      labels: [
        { id: "INBOX", name: "INBOX", type: "system" },
        ...[...LABELS].map(([name, id]) => ({ id, name, type: "user" })),
      ],
    });
  }
  // A thread: each message here is one of its own, under its ID.
  const thread = /^\/threads\/(\w+)$/.exec(path)?.[1];
  if (thread)
    return json({ id: thread, messages: mailbox.messages.filter((m) => m.id === thread).map(({ id }) => ({ id })) });
  const match = /^\/messages\/(\w+)(\/modify|\/trash)?$/.exec(path);
  const message = match && mailbox.messages.find((m) => m.id === match[1]);
  if (!message) return undefined;
  if (match[2] === "/modify") {
    const { addLabelIds = [], removeLabelIds = [] } = body() as { addLabelIds?: string[]; removeLabelIds?: string[] };
    for (const label of removeLabelIds) message.labels.delete(label);
    for (const label of addLabelIds) message.labels.add(label);
    return json({ id: message.id, labelIds: [...message.labels] });
  }
  if (match[2] === "/trash") {
    message.labels.add("TRASH");
    return json({ id: message.id });
  }
  if (params.get("format") === "raw") {
    return json({
      id: message.id,
      threadId: message.id,
      raw: Buffer.from(message.raw, "latin1").toString("base64url"),
    });
  }
  const wanted = params.getAll("metadataHeaders").map((name) => name.toLowerCase());
  const headers = headersOf(message.raw);
  const date = Date.parse(headers.find((h) => h.name.toLowerCase() === "date")?.value ?? "");
  return json({
    id: message.id,
    threadId: message.id,
    labelIds: [...message.labels],
    internalDate: String(Number.isNaN(date) ? 0 : date),
    payload: { headers: headers.filter((h) => wanted.includes(h.name.toLowerCase())) },
  });
}

/** Empties every mailbox and forgets the labels made, for a test that starts afresh. */
export function resetLettersInbox(): void {
  MAILBOXES.clear();
  LABELS.clear();
}

/** A message's labels, by name: a system label's ID is its name, and the labels the site made are named as it made them. */
export function labelNames(message: InboxMessage): string[] {
  const names = new Map([...LABELS].map(([name, id]) => [id, name]));
  return [...message.labels].map((id) => names.get(id) ?? id).sort();
}
