import "server-only";
import { ARRIVED, MAILING_FAILED, statusIn } from "@/lib/letters/status";
import {
  LETTER_STATES,
  letterStateSql,
  MAILING_TO_CHECK,
  type CountedLetterState,
  type SkipReason,
} from "@/lib/letters/copy-states";
import type { AskStatus } from "@/lib/asks/asks";
import { answerSql } from "@/lib/asks/invited";
import { mailingGroups, type MailingGroup } from "./groups";
import { now } from "@/lib/now";
import { query } from "@/lib/server/db.server";
import { checkStoredFilter } from "@/lib/server/stored-filters.server";
import { politicianAudience } from "./recipients.server";
import type { MailingState } from "./drafts.server";
import { mailingsCopy } from "./copy";
import { POLITICIANS_LIST } from "@/lib/politicians/list-search";

// PauseAI's mailings to politicians: one mail to many, each recipient's a
// PauseAI letter (letters_from_pauseai). Those sent before the site could send
// them are copied from Airtable's Emails table, which keeps only who got
// each one, and whether it was personalised: no text, sender or attachments.
// Those written here are drafts until they're scheduled (mailing-drafts.ts).

/** What a mailing to politicians and a broadcast to supporters both have; each counts its own states. */
export type MailingBase = {
  id: number;
  title: string;
  /** The ask it makes, if any: its slug and title. */
  ask: string | null;
  askTitle: string | null;
  askKind: string | null;
  /** Its text from before the site could send, if the import rebuilt one, and whether it's only approximately that. */
  importedText: unknown;
  importedSubject: string;
  importedTextApproximate: boolean;
  /** Copied from Airtable, so with no text, sender or attachments. */
  imported: boolean;
  /** Whether the import of old letters made or matched it, so Airtable didn't say who it's from. */
  oldLetters?: boolean;
  state: MailingState;
  /** Who wrote it, and the name it's from, or with none the Gmail it goes from; neither for one imported. */
  createdBy: string | null;
  fromName: string | null;
  /** The Gmail it goes, or went, from. */
  sentFrom: string | null;
  /** When it goes, or went. */
  dueAt: Date | null;
  updatedAt: Date;
  /** How many it goes to: its letters, or for a draft, who its filter finds now. */
  to: number;
  /** The first of its letters sent, or none yet. */
  sentAt: Date | null;
  /** For how far one sending has got: letters that arrived, sent and not bounced; and those that didn't, skipped, refused by Gmail, or bounced. */
  sent: number;
  failed: number;
  /** Recipients who have answered its ask, whatever became of their letter. */
  answered: number;
};

export type MailingSummary = MailingBase & {
  /** How many of its letters are in each state (LETTER_STATES). */
  states: Record<CountedLetterState, number>;
};

export type MailingRecipient = {
  letterId: number;
  politicianId: number;
  name: string;
  isTest: boolean;
  /** Their seat and party, as the politicians list has them. */
  constituency: string | null;
  party: string | null;
  status: string;
  sentAt: Date | null;
  repliedAt: Date | null;
  /** Whether an automatic reply came back, such as an out-of-office. */
  autoReplied: boolean;
  /** How many replies of theirs we keep; none for one recorded only as replied, as Airtable did. */
  replies: number;
  personalised: boolean;
  /** Their answer to the mailing's ask, if any. */
  answer: AskStatus | null;
  /** Why it wasn't sent, if it was skipped. */
  skipReason: SkipReason | null;
  /** Whether a reply of theirs waits for staff (MAILING_TO_CHECK). */
  toCheck: boolean;
};

/** Which of a mailing's recipients its page lists: everyone, or those whose letter is in one state. */
export const RECIPIENT_TABS = ["all", ...LETTER_STATES] as const;
export type RecipientTab = (typeof RECIPIENT_TABS)[number];

/** Whether the politician of the letter `l` has answered the ask `ask`, an SQL expression. */
const answeredAsk = (ask: string) =>
  `EXISTS (SELECT 1 FROM ask_statuses st
    WHERE st.notable_person_id = l.notable_person_id AND st.ask = ${ask} AND ${answerSql("st.status")})`;

/** A mailing's letter's state (letterStateSql), its mailing `m`. */
const LETTER_STATE = letterStateSql(answeredAsk("m.ask"), MAILING_TO_CHECK);

/** A mailing with a page of its recipients in a tab, of `recipientsTotal`, on `pages` pages of `pageSize`. */
export type Mailing = MailingSummary & {
  tab: RecipientTab;
  recipients: MailingRecipient[];
  recipientsTotal: number;
  page: number;
  pages: number;
  pageSize: number;
};

const RECIPIENTS_PAGE_SIZE = 100;

const SELECT_MAILINGS = `
  SELECT m.id::int AS id, m.title, m.ask, a.title AS "askTitle", a.kind AS "askKind", m.imported_text AS "importedText", m.subject AS "importedSubject",
    m.imported_text_approximate AS "importedTextApproximate", m.old_letters_key IS NOT NULL AS "oldLetters", (m.airtable_field IS NOT NULL OR m.airtable_sent_between IS NOT NULL) AS imported,
    m.state, m.created_by AS "createdBy", coalesce(nullif(m.from_name, ''), m.sent_from) AS "fromName", m.sent_from AS "sentFrom", m.due_at AS "dueAt",
    m.updated_at AS "updatedAt",
    min(l.sent_at) AS "sentAt",
    count(l.id)::int AS "to",
    count(l.id) FILTER (WHERE ${statusIn("l.status", ARRIVED)})::int AS sent,
    count(l.id) FILTER (WHERE ${statusIn("l.status", MAILING_FAILED)})::int AS failed,
    count(l.id) FILTER (WHERE ${answeredAsk("m.ask")})::int AS answered,
    json_build_object(${LETTER_STATES.map((one) => `'${one}', count(l.id) FILTER (WHERE ls.state = '${one}')`).join(", ")}) AS states
  FROM mailings m LEFT JOIN asks a ON a.slug = m.ask
    LEFT JOIN letters_from_pauseai p ON p.mailing_id = m.id LEFT JOIN letters l ON l.id = p.id
    LEFT JOIN LATERAL (SELECT ${LETTER_STATE} AS state) ls ON true`;

/** Every mailing to politicians but the drafts, newest first, those not yet sent at the top. */
export async function listMailings(): Promise<MailingSummary[]> {
  return query<MailingSummary>(
    `${SELECT_MAILINGS} WHERE m.state <> 'draft' AND m.audience = 'politicians' GROUP BY m.id, a.title, a.kind
     ORDER BY min(l.sent_at) DESC NULLS FIRST, m.id DESC`,
  );
}

/**
 * The mailings page's parts, of the mailings to politicians: those
 * scheduled, and those sending, each soonest first; the drafts, newest
 * edited first, each with how many its filter finds now; and those done
 * with, as listMailings has them.
 */
export async function mailingsOverview(): Promise<{
  scheduled: MailingSummary[];
  sending: MailingSummary[];
  drafts: MailingSummary[];
  done: MailingSummary[];
}> {
  const [drafts, all] = await Promise.all([
    query<MailingSummary & { filter: unknown }>(
      `SELECT * FROM (${SELECT_MAILINGS} WHERE m.state = 'draft' AND m.audience = 'politicians' GROUP BY m.id, a.title, a.kind) d
       JOIN (SELECT id::int AS id, filter FROM mailings) f USING (id) ORDER BY "updatedAt" DESC, id DESC`,
    ),
    listMailings(),
  ]);
  const counted = await Promise.all(
    drafts.map(async ({ filter, ...draft }) => ({
      ...draft,
      to: (await politicianAudience(checkStoredFilter(POLITICIANS_LIST, filter)!)).recipients.length,
    })),
  );
  const soonest = (state: string) =>
    all.filter((m) => m.state === state).sort((a, b) => a.dueAt!.getTime() - b.dueAt!.getTime());
  return {
    scheduled: soonest("scheduled"),
    sending: soonest("sending"),
    drafts: counted,
    done: all.filter((m) => m.state !== "scheduled" && m.state !== "sending"),
  };
}

/** The mailings page: its groups (mailingGroups), and now, which says which year needn't be written. */
export async function mailingsPage(): Promise<{ groups: MailingGroup[]; now: string }> {
  const at = now();
  return { groups: mailingGroups(await mailingsOverview(), at), now: at.toISOString() };
}

/** Who a mailing is to, or undefined for no such mailing. */
export async function mailingAudience(id: number): Promise<"politicians" | "supporters" | undefined> {
  const [mailing] = await query<{ audience: "politicians" | "supporters" }>(
    "SELECT audience FROM mailings WHERE id = $1",
    [id],
  );
  return mailing?.audience;
}

/** A mailing's title, for its page's title, a draft's with none said so; or undefined for no such mailing. */
export async function mailingTitle(id: number): Promise<string | undefined> {
  const [mailing] = await query<{ title: string }>(
    "SELECT title FROM mailings WHERE id = $1 AND audience = 'politicians'",
    [id],
  );
  return mailing && (mailing.title || mailingsCopy.mailingPages.untitled);
}

/**
 * A mailing's step of the trail above its page: its title, or for a draft,
 * whose title changes as it's written, that it's a draft; or undefined for
 * no such mailing.
 */
export async function mailingCrumb(id: number): Promise<string | undefined> {
  const [mailing] = await query<{ title: string; draft: boolean }>(
    "SELECT title, state = 'draft' AS draft FROM mailings WHERE id = $1 AND audience = 'politicians'",
    [id],
  );
  return mailing && (mailing.draft ? mailingsCopy.mailingPages.draftCrumb : mailing.title);
}

/** One mailing to politicians, with a page, from 1, of its recipients in `tab`, by name, with their outcomes. */
export async function getMailing(id: number, page = 1, tab: RecipientTab = "all"): Promise<Mailing | undefined> {
  const [mailing] = await query<MailingSummary>(
    `${SELECT_MAILINGS} WHERE m.id = $1 AND m.audience = 'politicians' GROUP BY m.id, a.title, a.kind`,
    [id],
  );
  if (!mailing) return undefined;
  const from = `FROM letters_from_pauseai p JOIN letters l USING (id) JOIN notable_people n ON n.id = l.notable_person_id
    JOIN mailings m ON m.id = p.mailing_id LEFT JOIN politicians seat ON seat.id = n.id
    WHERE p.mailing_id = $1 AND ${tab === "all" ? "true" : `(${LETTER_STATE}) = '${tab}'`}`;
  const [recipients, [{ total }]] = await Promise.all([
    query<MailingRecipient>(
      `SELECT l.id::int AS "letterId", n.id::int AS "politicianId", n.name, coalesce(seat.is_test, false) AS "isTest", seat.constituency, seat.party, l.status, l.sent_at AS "sentAt",
         l.replied_at AS "repliedAt",
         EXISTS (SELECT 1 FROM letter_events e WHERE e.letter_id = l.id AND e.status = 'auto_reply') AS "autoReplied",
         (SELECT count(*)::int FROM letter_replies r WHERE r.letter_id = l.id AND NOT r.from_us) AS replies, p.personalised, p.skip_reason AS "skipReason",
         ${MAILING_TO_CHECK} AS "toCheck",
         (SELECT s.status FROM ask_statuses s WHERE s.notable_person_id = n.id AND s.ask = $4 AND ${answerSql("s.status")}) AS answer
       ${from} ORDER BY n.name COLLATE english, l.id LIMIT $2 OFFSET $3`,
      [id, RECIPIENTS_PAGE_SIZE, (page - 1) * RECIPIENTS_PAGE_SIZE, mailing.ask],
    ),
    query<{ total: number }>(`SELECT count(*)::int AS total ${from}`, [id]),
  ]);
  return {
    ...mailing,
    tab,
    recipients,
    recipientsTotal: total,
    page,
    pages: Math.max(1, Math.ceil(total / RECIPIENTS_PAGE_SIZE)),
    pageSize: RECIPIENTS_PAGE_SIZE,
  };
}
