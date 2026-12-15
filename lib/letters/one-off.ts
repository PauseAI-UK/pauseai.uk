import { addressesIn } from "@/lib/email-parsing/addresses";
import { quotedHeaders } from "@/lib/email-parsing/quoted";
import { ADDRESS_FORMS, houseDefinition, SHARED_INBOXES, type House } from "@/lib/politician-houses";
import { HONOUR_LETTERS, MEMBER_LETTERS, oneOf, RANK_WORDS, STYLE_WORDS, TITLE_WORDS } from "@/lib/politician-names";

// One-off emails: threads with a politician that aren't a letter of a
// campaign or mailing. What counts as one, and who a thread's people are
// (lib/letters/one-off-emails.server.ts keeps them).

/** The mailboxes whose threads with politicians the regular read keeps: the shared one, and Joseph's, as he's agreed. */
const KEPT_MAILBOXES: readonly string[] = ["policy@pauseai.uk", "joseph@pauseai.uk"];

/** Whether the regular read keeps an account's threads with politicians. */
export function keepsPoliticianThreads(account: string): boolean {
  return KEPT_MAILBOXES.includes(account.toLowerCase());
}

/**
 * Parliaments' own domains, each house's (lib/politician-houses.ts): an
 * address on one, or a subdomain of one, counts whoever it is.
 */
export const PARLIAMENT_DOMAINS: readonly string[] = [...new Set(ADDRESS_FORMS.flatMap((form) => form.domains))];

/**
 * Whether an address is an inbox a house's members share
 * (SHARED_INBOXES in lib/politician-houses.ts): the House of Lords', which
 * most Lords list as their only address.
 */
export function isSharedInbox(address: string): boolean {
  return SHARED_INBOXES.includes(address.trim().toLowerCase());
}

/**
 * PauseAI's addresses besides the connected Gmails: kept by hand, as Gmail's
 * API can't tell an alias from another address.
 */
const PAUSEAI_ALIASES: readonly string[] = ["joseph@pauseai.info", "info@pauseai.info"];

/**
 * What the site knows of politicians' addresses: each they have or have had,
 * each domain of one's own, and the forms of parliament address each one's
 * name or seat makes (addressForms), with whose.
 */
export type PoliticianBook = {
  addresses: Map<string, number[]>;
  domains: Map<string, number>;
  forms: Map<string, number>;
};

const domainOf = (address: string) => address.slice(address.lastIndexOf("@") + 1);

/** Whether `domain` is one of `domains`, or a subdomain of one. */
const within = (domain: string, domains: readonly string[]) =>
  domains.some((d) => domain === d || domain.endsWith(`.${d}`));

/** Whether an address is on a parliament's domain or a subdomain of one. */
export function onParliamentDomain(address: string): boolean {
  return within(domainOf(address), PARLIAMENT_DOMAINS);
}

/** A politician as the book needs them to make their address forms. */
export type FormPerson = { id: number; name: string; house: House; constituency: string | null; inOffice: boolean };

/** A word's letters alone, lowercased, without accents: "Allin-Khan" is allinkhan, "Ynys Môn" ynysmon. */
export const lettersOf = (word: string) =>
  word
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");

/** A word before a name that isn't part of it: how they're styled, a title, or a peer's rank, with or without a dot. */
const NAME_TITLES = new RegExp(`^(?:${oneOf([...STYLE_WORDS, ...TITLE_WORDS, ...RANK_WORDS])})\\.?\\s+`, "i");

/** The letters after a name: a member's, whichever house's, and honours. */
const NAME_LETTERS = new RegExp(`(\\s+(${oneOf([...MEMBER_LETTERS, ...HONOUR_LETTERS])}))+$`);

/**
 * A name's first name and the ways its surname is written in an address:
 * whole ("duncansmith") and its last word ("smith"). Undefined for a name of
 * one word once its titles and honours are gone, such as a peer's.
 */
export function nameParts(name: string): { first: string; surnames: string[] } | undefined {
  let plain = name.trim().replace(/\s+of\s+.*$/i, "");
  plain = plain.replace(NAME_LETTERS, "");
  while (NAME_TITLES.test(plain)) plain = plain.replace(NAME_TITLES, "");
  const words = plain.split(/\s+/).map(lettersOf).filter(Boolean);
  if (words.length < 2) return undefined;
  return { first: words[0], surnames: [...new Set([words.slice(1).join(""), words.at(-1)!])] };
}

/**
 * The forms of parliament address each politician's name and seat make, by
 * key, each held by only one of them, as a key two share says nothing:
 *   name: first name and surname ("meghillier"), as in meg.hillier.mp@,
 *         meghilliermp@, officeofmeghilliermp@ or meg.hillier.msp@;
 *   seat: the seat of a member in office, where a seat has one member, as
 *         an MP's has ("romford"), as in romford.mp@, the office's.
 */
export function addressForms(people: FormPerson[]): Map<string, number> {
  const holders = new Map<string, Set<number>>();
  const hold = (key: string, id: number) => holders.set(key, (holders.get(key) ?? new Set()).add(id));
  for (const person of people) {
    const parts = nameParts(person.name);
    for (const surname of parts?.surnames ?? []) hold(`name:${parts!.first}${surname}`, person.id);
    if (houseDefinition(person.house).seat === "one-member" && person.inOffice && person.constituency) {
      hold(`seat:${lettersOf(person.constituency)}`, person.id);
    }
  }
  return new Map([...holders].filter(([, ids]) => ids.size === 1).map(([key, ids]) => [key, [...ids][0]]));
}

/** The words that mark an address as a politician's or their office's, after their name: each house's mark, and their office's. */
const MARKS = [...ADDRESS_FORMS.map((form) => form.mark), "casework", "office", "private", "constituency"];

/** A name run together with its mark (meghilliermp@), of the marks a name needs. */
const RUN_TOGETHER = new RegExp(
  `^(.+?)(${oneOf(ADDRESS_FORMS.filter((form) => form.markNeeded).map((form) => form.mark))})$`,
);

/** The domains where a member's name needs no mark. */
const UNMARKED_DOMAINS = ADDRESS_FORMS.filter((form) => !form.markNeeded).flatMap((form) => form.domains);

/**
 * Whose a parliament address is by its form (addressForms). Where a house's
 * address form needs a mark (lib/politician-houses.ts), as at parliament.uk
 * and parliament.scot, a name or seat counts only with one (meg.hillier.mp@,
 * meghilliermp@, officeofmeghillier@, carla.denyer.casework@, romford.mp@), as
 * staff have first.last@ too; a name followed by its own seat
 * (mel.stride.centraldevon@) is marked by it. Where it needs none, as at the
 * Senedd and the Assembly, members have first.last@ alone.
 */
export function formOwner(forms: Map<string, number>, address: string): number | undefined {
  if (!onParliamentDomain(address)) return undefined;
  let marked = within(domainOf(address), UNMARKED_DOMAINS);
  let words = address
    .slice(0, address.lastIndexOf("@"))
    .split(/[._-]+/)
    .map(lettersOf)
    .filter(Boolean);
  if (words[0]?.startsWith("officeof") && words[0].length > 8) {
    words = [words[0].slice(8), ...words.slice(1)];
    marked = true;
  }
  if (words.length > 1 && MARKS.includes(words.at(-1)!)) {
    words = words.slice(0, -1);
    marked = true;
  }
  let joined = words.join("");
  const run = words.length === 1 ? RUN_TOGETHER.exec(joined)?.[1] : undefined;
  if (run) {
    joined = run;
    marked = true;
  }
  const seat = words.length > 2 ? forms.get(`seat:${words.at(-1)}`) : undefined;
  if (seat !== undefined && forms.get(`name:${words.slice(0, -1).join("")}`) === seat) return seat;
  if (!marked) return undefined;
  return forms.get(`name:${joined}`) ?? forms.get(`seat:${joined}`);
}

/** The politicians an address is: one of theirs, on their own domain, or by its form at a parliament. */
export function politiciansOf(book: PoliticianBook, address: string): number[] {
  const known = book.addresses.get(address);
  if (known) return known;
  const owner = book.domains.get(domainOf(address)) ?? formOwner(book.forms, address);
  return owner === undefined ? [] : [owner];
}

/**
 * The politicians named with no address on a quoted message's lines, as
 * Outlook writes a colleague in Parliament: "HILLIER, Meg".
 */
export function politiciansNamed(book: PoliticianBook, names: string[]): number[] {
  const ids = names.flatMap((name) => {
    const [surname, given] = name.split(",").map((part) => part.trim());
    const first = lettersOf(given?.split(/\s+/)[0] ?? "");
    const owner = first ? book.forms.get(`name:${first}${lettersOf(surname)}`) : undefined;
    return owner === undefined ? [] : [owner];
  });
  return [...new Set(ids)];
}

/** What a message's addresses say of it: whether it counts as a thread with a politician, and whose. */
export function politiciansIn(book: PoliticianBook, addresses: string[]): { counts: boolean; people: number[] } {
  const people = [...new Set(addresses.flatMap((address) => politiciansOf(book, address)))];
  return { counts: people.length > 0 || addresses.some(onParliamentDomain), people };
}

/** The addresses in the blocks a message quotes or forwards: From, To and Cc. */
export function quotedAddresses(text: string): string[] {
  return [...new Set(quotedHeaders(text).flatMap((quote) => addressesIn(`${quote.from} ${quote.to} ${quote.cc}`)))];
}

/**
 * The names with no address in the blocks a message quotes or forwards, as
 * Outlook writes someone in the same organisation, surname in capitals first:
 * "HILLIER, Meg".
 */
export function quotedNames(text: string): string[] {
  const entries = quotedHeaders(text).flatMap((quote) => `${quote.from};${quote.to};${quote.cc}`.split(";"));
  const names = entries.flatMap((entry) => {
    const match = /^\s*"?([A-Z][A-Z' -]*[A-Z]),\s*([A-Z][\p{L}'-]+)/u.exec(entry);
    return match && !entry.includes("@") ? [`${match[1]}, ${match[2]}`] : [];
  });
  return [...new Set(names)];
}

/** Whether a politician or a parliament's address wrote after a thread's first message, given its senders in order. */
export function politicianAnswered(book: PoliticianBook, senders: string[]): boolean {
  return politiciansIn(book, senders.slice(1)).counts;
}

/** Who wrote in a thread, each once, in the order they first wrote, given its senders in order. */
export function participants(senders: { name: string; address: string }[]): string[] {
  return [...new Set(senders.map(({ name, address }) => name || address))];
}

/** Which politician each address is, leaving out one that several share, as it can't say whose. */
export function politicianAddresses(book: PoliticianBook, addresses: string[]): Record<string, number> {
  const known = addresses.map((address) => [address, politiciansOf(book, address)] as const);
  return Object.fromEntries(known.filter(([, ids]) => ids.length === 1).map(([address, [id]]) => [address, id]));
}

/** Whether an address is one of PauseAI's: a connected Gmail or an alias. */
export function isPauseaiAddress(address: string, connected: readonly string[]): boolean {
  return connected.includes(address) || PAUSEAI_ALIASES.includes(address);
}

/** Whether an address is anyone's at PauseAI, connected or not. */
export function isAtPauseai(address: string): boolean {
  return /@pauseai\.(uk|info)$/.test(address);
}

/** Whether a sender is someone else on a thread: neither a politician, nor on a parliament's domain, nor PauseAI's. */
export function isSomeoneElse(book: PoliticianBook, address: string, connected: readonly string[]): boolean {
  return !isPauseaiAddress(address, connected) && !politiciansIn(book, [address]).counts;
}

/**
 * Mail the site recognises as nothing a person need look at, in a shared
 * mailbox: its own forwards and sign-in codes, bounces, spam and Gmail's own
 * mail.
 */
export function isRecognisedMail(from: string, labels: readonly string[]): boolean {
  if (labels.includes("SPAM") || labels.includes("TRASH")) return true;
  return (
    /^(mailer-daemon|postmaster)@/.test(from) ||
    /@(notify\.pauseai\.uk|google\.com|accounts\.google\.com|googlegroups\.com)$/.test(from) ||
    /^noreply@/.test(from)
  );
}

const LORD_FOR = new RegExp(
  `^(?:\\s*(?:re|fwd?)\\s*:)*\\s*for\\s+((?:the\\s+)?(?:${oneOf(RANK_WORDS)})\\b[^:]*):`,
  "i",
);

/**
 * The Lord a message to the House of Lords' shared inbox is for, as the
 * House asks it be named at the start of the subject: "For Baroness Verma:
 * Request to co-sign…", after any "Re:" or "Fwd:", by any rank a peer's
 * name starts with. Null for a subject that names none.
 */
export function lordFor(subject: string): string | null {
  const match = LORD_FOR.exec(subject);
  // The spaces before the colon are trimmed after the match: a lazy name then `\s*` would backtrack over them.
  return match ? match[1].trimEnd() : null;
}

/** A Lord's name for comparing: no accents, case, extra spaces or "The" in front. */
const lordName = (name: string) =>
  name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim().replace(/^the /, "");

/**
 * The one sitting Lord `name` is (lordFor), by their name as we have it, or
 * that name less its territorial part ("Lord Seedling" for "Lord Seedling of
 * Example"); null for none, or more than one.
 */
export function lordNamed(lords: { id: number; name: string }[], name: string): number | null {
  const wanted = lordName(name);
  const ids = lords
    .filter((lord) => {
      const theirs = lordName(lord.name);
      return theirs === wanted || theirs.startsWith(`${wanted} of `);
    })
    .map((lord) => lord.id);
  return ids.length === 1 ? ids[0] : null;
}
