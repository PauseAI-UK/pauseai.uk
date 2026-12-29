// Asks: what we ask notable people to do whose answer we record, such as
// signing a letter or coming to an event. Each is a row of the asks table,
// added by staff on /staff/politicians/asks or by a migration; a person's answer to one
// is a status (ask_statuses), and each kind of ask allows its own statuses,
// as the table ask_kind_statuses does, so a new status needs a migration.
// Someone asked who hasn't answered is invited (INVITED).

/** What a kind of ask is: the answers it allows, which of them agrees, and what its date is. */
type AskKindFacts = {
  /**
   * Its answers, in the order they're shown: a yes, "other", a no. What an
   * "other" answer was is its note, such as "Tentatively said yes".
   */
  statuses: readonly [string, "other", "declined"];
  /** Its answers in the order staff pick from them, on a politician's page: the yes, the no, then "other". */
  choices: readonly string[];
  /** The answer that agrees to what was asked, its yes (AGREED_STATUSES). */
  agreed: string;
  /**
   * What the ask's date is: the day of an event, a day to work towards that's
   * coming up until it's gone; or the day a letter was started, which runs
   * over the months its letters went in.
   */
  date: "day" | "start";
};

/**
 * Each kind of ask, and what it is. Every list of the kinds, their answers
 * and their yeses is made from this; a kind's words are the asks' copy's
 * (lib/asks/copy.ts).
 */
export const ASK_KINDS = {
  letter: {
    statuses: ["signed", "other", "declined"],
    choices: ["signed", "declined", "other"],
    agreed: "signed",
    date: "start",
  },
  event: {
    statuses: ["going", "other", "declined"],
    choices: ["going", "declined", "other"],
    agreed: "going",
    date: "day",
  },
} as const satisfies Record<string, AskKindFacts>;

export type AskKind = keyof typeof ASK_KINDS;

/** Every kind, in the order the asks' form offers them. */
export const ASK_KIND_LIST = Object.keys(ASK_KINDS) as AskKind[];

/**
 * A table with an entry for every kind of ask, each made from the kind:
 * where a kind's facts are needed as a list or a table of their own.
 */
export function byAskKind<T>(entry: (kind: AskKind) => T): Record<AskKind, T> {
  return { letter: entry("letter"), event: entry("event") };
}

export type AskStatus = (typeof ASK_KINDS)[AskKind]["statuses"][number];

/** Each kind's answers, in the order they're shown (ASK_KINDS). */
export const ASK_STATUSES: Record<AskKind, readonly AskStatus[]> = byAskKind((kind) => ASK_KINDS[kind].statuses);

/** Each kind's answers in the order staff pick from them (ASK_KINDS). */
export const ANSWER_CHOICES: Record<AskKind, readonly AskStatus[]> = byAskKind((kind) => ASK_KINDS[kind].choices);

/**
 * Asked, with no answer yet: a status either kind of ask allows, which staff
 * set for someone asked some other way than by a letter. A letter that put
 * the ask to them means the same with no status at all (standing(), and
 * lib/asks/invited.ts in SQL). It isn't an answer, so nothing that counts or
 * finds answers includes it.
 */
export const INVITED = "invited" as const;

/** What's recorded for someone against an ask (ask_statuses): their answer, or that they were asked. */
export type RecordedStatus = AskStatus | typeof INVITED;

/** Whether what's recorded, if anything, is an answer. */
export function isAnswer(status: RecordedStatus | null | undefined): status is AskStatus {
  return Boolean(status) && status !== INVITED;
}

/** In a filter of people by where they stand on an ask: those never asked, with nothing recorded and no letter. */
export const NEVER_ASKED = "never";

/** In the same filter: those who gave any answer. With none chosen, it finds everyone asked, answered or not. */
export const REPLIED = "replied";

/**
 * What an ask's slug can't be: the words that start a broadcast's other
 * conditions (lib/broadcasts/broadcasts.ts), as a condition about the
 * reader's MP's answer starts with its ask's slug, "<ask>:<answer>".
 */
export const NOT_ASK_SLUGS: readonly string[] = ["has", "wrote", "event"];

/** Someone's record against each ask, and the asks a letter put to them, each by the ask's slug. */
export type Asked = {
  statuses: Record<string, { status: RecordedStatus }>;
  askedByLetter: Record<string, unknown>;
};

/**
 * Where someone stands on an ask: what's recorded for them; with nothing
 * recorded, INVITED if a letter put it to them; else null, as they were
 * never asked.
 */
export function standing(person: Asked, slug: string): RecordedStatus | null {
  return person.statuses[slug]?.status ?? (person.askedByLetter[slug] ? INVITED : null);
}

/** Each ask's status for one person, keyed by the ask's slug: none for an ask they haven't answered. */
export type AskStatuses = Partial<Record<string, AskStatus>>;

/**
 * The answers that mean they agreed to what was asked: signed the letter, or
 * are going to the event. Nothing less counts, not an "other" such as a
 * tentative yes, wherever the site counts asks agreed.
 */
export const AGREED_STATUSES: readonly AskStatus[] = ASK_KIND_LIST.map((kind) => ASK_KINDS[kind].agreed);

/** How many asks someone agreed to, by their answers (AGREED_STATUSES). */
export function asksAgreed(statuses: Record<string, { status: RecordedStatus }>): number {
  return Object.values(statuses).filter((answer) => (AGREED_STATUSES as readonly string[]).includes(answer.status))
    .length;
}

/** Where an ask's name leads: its own page. */
export const askHref = (slug: string) => `/staff/politicians/asks/${slug}`;

/**
 * The politicians list of those who stand on an ask as `answer` says, an
 * answer or INVITED: those in office, as the list is unless told otherwise,
 * or with `anyStatus`, those out of office too.
 */
export const askAnswersHref = (slug: string, answer: string, anyStatus: boolean) =>
  `/staff/politicians/people?ask=${slug}&answer=${answer}${anyStatus ? "&status=any" : ""}`;

/** PauseAI's frontier AI letter to the Prime Minister. */
export const FRONTIER_AI_LETTER_ASK = "frontier-ai-letter";
/** Our open letter to Sir Demis Hassabis of August 2025, whose signatories its page lists. */
export const DEEPMIND_LETTER_ASK = "deepmind-letter";
/** ControlAI's letter to the Prime Minister backing the Artificial Superintelligence Bill. */
export const CONTROLAI_LETTER_ASK = "controlai-letter";
/** ControlAI's UK campaign statement, which politicians back on its page. */
export const CONTROLAI_STATEMENT_ASK = "controlai-statement";
/** The early day motion for a global pause on superintelligent AI, which MPs sign (lib/asks/edm.ts). */
export const EDM_ASK = "superintelligence-edm";

/**
 * The asks the code names, by slug, which staff can edit but never delete:
 * a campaign, the public list of signatories or an import depends on them.
 */
export const NAMED_ASKS: readonly string[] = [
  FRONTIER_AI_LETTER_ASK,
  DEEPMIND_LETTER_ASK,
  CONTROLAI_LETTER_ASK,
  CONTROLAI_STATEMENT_ASK,
  EDM_ASK,
];

/**
 * The asks an import answers, which staff can't: ControlAI's letter and
 * statement, and the EDM (lib/jobs/controlai-import.server.ts,
 * controlai-statement-import.server.ts, edm-import.server.ts).
 */
const IMPORTED_ASKS: readonly string[] = [CONTROLAI_LETTER_ASK, CONTROLAI_STATEMENT_ASK, EDM_ASK];

/** Whether staff record answers to an ask by hand: any no import fills. */
export function answeredByHand(ask: string): boolean {
  return !IMPORTED_ASKS.includes(ask);
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * A new ask's slug, from its title and, once its form has one, its date's month
 * and year: "Go to Parliament" on 2026-10-20 is go-to-parliament-oct-2026.
 * Letters and digits only, so the table's check takes it.
 */
export function askSlug(title: string, date: string | null): string {
  const words = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const when = date ? `${MONTHS[Number(date.slice(5, 7)) - 1]}-${date.slice(0, 4)}` : "";
  return [words || "ask", when].filter(Boolean).join("-");
}
