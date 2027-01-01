import { staffHref } from "@/lib/staff-links";
import "server-only";
import type { SentEmailSort } from "./list-search";
import type { SortSpec } from "@/lib/staff-sort";
import { query } from "@/lib/server/db.server";
import { sql, type Sql } from "@/lib/server/sql.server";
import type { Purpose } from "@/lib/email/email.server";
import { byChannel, channelOf, FROM_A_MAILBOX, sqlList, type Provider } from "@/lib/providers";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { phoneWords } from "@/lib/phone";
import type { SendOutcome } from "@/lib/email/send-outcomes";

// The send log, for the admins' list of every email and text the site has
// sent, and the letters Joseph sent that the import read from his Sent mail. A person
// outside PauseAI shows as their name, linked to their page: through the
// row's letter where it has one, otherwise by matching the address to one
// politician or supporter. If several match, the address alone. Staff and
// PauseAI's addresses stay plain, whoever else has them.

/** Someone a message's address or number is: their name, and their page, a politician's or a supporter's. */
export type SentPerson = { name: string; href: string | null };

/** What a row's outcome reads as (OUTCOME): as its send went, or bounced or complained of after it went. */
export type SentEmailOutcome = SendOutcome | "bounced" | "complaint";

export type SentEmail = {
  id: number;
  at: Date;
  purpose: Purpose;
  imported: boolean;
  /** None for a copy of a broadcast whose supporter was erased. */
  address: string | null;
  outcome: SentEmailOutcome;
  /** Bounced or complained of, by Postmark's report or a read of Gmail. */
  problem: "hard" | "soft" | "complaint" | null;
  provider: Provider;
  fromAddress: string | null;
  subject: string | null;
  letterId: number | null;
  letterHref: string | null;
  /** Its campaign's or mailing's page, through its letter. */
  campaignHref: string | null;
  mailingHref: string | null;
  to: SentPerson | null;
  from: SentPerson | null;
};

/** Which rows the list shows. */
export type SentEmailsFilter = {
  search?: string;
  purpose?: string[];
  outcome?: string[];
  provider?: string[];
  /** Has any of these to lead to. */
  link?: string[];
  not?: { purpose?: string[]; outcome?: string[]; provider?: string[]; link?: string[] };
  sort?: SortSpec<SentEmailSort>;
  page?: number;
};

const PAGE_SIZE = 100;

/** Each send `e`, with what an email has besides, `x`, which a text hasn't. */
const FROM_SENDS = "sends e LEFT JOIN email_sends x ON x.send_id = e.id";

/** What each row's problem is: its report by the provider's ID. */
const PROBLEM = `(SELECT p.kind FROM email_problems p WHERE p.message_id = e.message_id AND p.kind <> 'soft' ORDER BY p.at DESC LIMIT 1)`;
/** What a row's outcome reads as: a bounce or complaint on one that went. */
const OUTCOME = `coalesce((CASE ${PROBLEM} WHEN 'hard' THEN 'bounced' WHEN 'complaint' THEN 'complaint' END), e.outcome)`;

/** Whether a row leads to any of `kinds`: a letter, or through one, its campaign or mailing. */
function hasLink(kinds: string[]): Sql {
  const any = sql`${kinds}`;
  return sql`('letter' = ANY(${any}) AND e.letter_id IS NOT NULL)
    OR ('campaign' = ANY(${any}) AND EXISTS (SELECT 1 FROM letters_from_supporters c WHERE c.id = e.letter_id))
    OR ('mailing' = ANY(${any}) AND EXISTS (SELECT 1 FROM letters_from_pauseai m WHERE m.id = e.letter_id))`;
}

/** Each sort's column in the query. */
const SORT_COLUMNS: Record<SentEmailSort, string> = {
  when: "e.at",
  what: "e.purpose",
  to: "e.address",
  from: "coalesce(e.from_address, x.sender)",
  provider: "e.provider",
  subject: "lower(x.subject)",
  outcome: OUTCOME,
};

/** Who a row is to, and who it's from, by its letter, and failing that by its address when only one person has it. */
const ONE_POLITICIAN = (
  column: string,
) => `(SELECT CASE WHEN count(*) = 1 THEN json_build_object('name', min(n.name), 'href', '${staffHref.politicians}/' || min(n.id)) END
    FROM notable_people n WHERE n.email_lower = ${column})`;
const ONE_SUPPORTER = (column: string) => `(SELECT CASE WHEN count(DISTINCT k.supporter_id) = 1 THEN json_build_object(
      'name', (SELECT i.name FROM supporter_identity i WHERE i.supporter_id = min(k.supporter_id) AND i.name IS NOT NULL ORDER BY i.seen_at DESC LIMIT 1),
      'href', '${staffHref.supporters}/' || min(k.supporter_id)) END
    FROM supporter_links k WHERE k.matched_value = ${column} AND ${column} NOT LIKE '%@pauseai.%')`;

/** A page of the send log, newest first, and how many the filter finds. */
export async function listSentEmails({
  search,
  purpose,
  outcome,
  provider,
  link,
  not,
  sort = { key: "when", dir: "desc" },
  page = 1,
}: SentEmailsFilter): Promise<{ emails: SentEmail[]; total: number; pages: number; page: number; pageSize: number }> {
  const conditions: Sql[] = [];
  if (search) {
    const like = sql`${`%${search}%`}`;
    conditions.push(sql`e.address ILIKE ${like} OR x.subject ILIKE ${like} OR e.from_address ILIKE ${like}`);
  }
  if (purpose) conditions.push(sql`e.purpose = ANY(${purpose})`);
  if (outcome) conditions.push(sql`${sql.raw(OUTCOME)} = ANY(${outcome})`);
  if (provider) conditions.push(sql`e.provider = ANY(${provider})`);
  if (not?.purpose) conditions.push(sql`e.purpose <> ALL(${not.purpose})`);
  if (not?.outcome) conditions.push(sql`${sql.raw(OUTCOME)} <> ALL(${not.outcome})`);
  if (not?.provider) conditions.push(sql`e.provider <> ALL(${not.provider})`);
  if (link) conditions.push(hasLink(link));
  if (not?.link) conditions.push(sql`NOT (${hasLink(not.link)})`);
  const where = sql.where(conditions);
  const [emails, [{ total }]] = await Promise.all([
    query<SentEmail>(
      sql`${sql.raw(`SELECT e.id::int AS id, e.at, e.purpose, coalesce(x.imported, false) AS imported, e.address, ${OUTCOME} AS outcome,
         ${PROBLEM} AS problem, e.provider, coalesce(e.from_address, CASE WHEN e.provider IN (${sqlList(FROM_A_MAILBOX)}) THEN x.sender END) AS "fromAddress", x.subject,
         e.letter_id::int AS "letterId",
         CASE WHEN l.kind = 'supporter' THEN '${staffHref.campaigns}/letters/' || l.id
              WHEN l.kind = 'pauseai' THEN '${staffHref.mailings}/' || p.mailing_id || '/letters/' || l.id END AS "letterHref",
         CASE WHEN l.kind = 'supporter' THEN '${staffHref.campaigns}/' || s.campaign END AS "campaignHref",
         CASE WHEN l.kind = 'pauseai' THEN '${staffHref.mailings}/' || p.mailing_id END AS "mailingHref",
         -- The letter's own people where the address is theirs, else whoever has the address alone.
         coalesce(
           CASE WHEN n.email_lower = e.address OR e.purpose IN ('letter', 'mailing') THEN json_build_object('name', n.name, 'href', '${staffHref.politicians}/' || n.id) END,
           CASE WHEN f.email_lower = e.address THEN json_build_object('name', f.name, 'href', (SELECT '${staffHref.supporters}/' || k.supporter_id FROM supporter_links k WHERE k.form_entry_id = f.id)) END,
           ${ONE_POLITICIAN("e.address")}, ${ONE_SUPPORTER("e.address")}) AS "to",
         CASE WHEN l.kind = 'supporter' AND e.purpose IN ('letter', 'office-notice') THEN json_build_object('name', f.name, 'href', (SELECT '${staffHref.supporters}/' || k.supporter_id FROM supporter_links k WHERE k.form_entry_id = f.id))
              WHEN l.kind = 'supporter' AND e.purpose = 'relay' AND f.email_lower = e.address THEN json_build_object('name', n.name, 'href', '${staffHref.politicians}/' || n.id) END AS "from"
       FROM ${FROM_SENDS} LEFT JOIN letters l ON l.id = e.letter_id LEFT JOIN notable_people n ON n.id = l.notable_person_id
         LEFT JOIN letters_from_pauseai p ON p.id = l.id LEFT JOIN letters_from_supporters s ON s.id = l.id LEFT JOIN form_entries f ON f.id = s.entry_id`)}
       ${where} ORDER BY ${sql.raw(`${SORT_COLUMNS[sort.key]} ${sort.dir === "asc" ? "ASC" : "DESC"}`)} NULLS LAST, e.at DESC, e.id DESC
       LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
    ),
    query<{ total: number }>(sql`SELECT count(*)::int AS total FROM ${sql.raw(FROM_SENDS)} ${where}`),
  ]);
  // A text's numbers, written the organisation's country's way.
  const { country } = await currentOrganisation();
  const number = (address: string | null) => address && phoneWords(address, country);
  const written = emails.map((e) =>
    byChannel<() => SentEmail>(channelOf(e.provider), {
      email: () => e,
      text: () => ({ ...e, address: number(e.address), fromAddress: number(e.fromAddress) }),
    })(),
  );
  return { emails: written, total, page, pageSize: PAGE_SIZE, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}
