import "server-only";

// A broadcast's draft as it's stored, and the WhatsApp templates it can go
// on, read: apart from writing, scheduling and sending it
// (./drafts.server.ts), so that the supporters list, which reads a draft
// while choosing who it's for, doesn't reach what sends.
import { checkMailingDoc, type MailingDoc } from "@/lib/mailings/doc";
import { getWrittenMailing, openWrittenMailing, type WrittenMailing } from "@/lib/mailings/drafts.server";
import { query, type Queryable } from "@/lib/server/db.server";
import type { Topic } from "@/lib/supporters/contact-permissions";
import { SUPPORTERS_LIST } from "@/lib/supporters/supporters-list";
import type { BroadcastChannel, BroadcastSendBy } from "./broadcasts";
import type { TextButton, TextHeader, TextPlace, TextVersion } from "./text-parts";
import type { AfterWhat } from "./rolling";

/**
 * A template variant: its words, the kind of header it has and its buttons,
 * as WhatsApp approves them. One row at WhatsApp, or words not yet sent
 * there (a draft).
 */
export type WhatsAppVariant = {
  id: number;
  /** What it went to WhatsApp as, for staff to read; none for a draft. */
  name: string | null;
  body: MailingDoc;
  /**
   * Not yet sent (draft); waiting for WhatsApp, approved, rejected; or, once
   * approved, paused or disabled by WhatsApp for its quality, or deleted by
   * staff.
   */
  status: "draft" | "pending" | "approved" | "rejected" | "paused" | "disabled" | "deleted";
  /** What WhatsApp approved it as, which may not be what it was sent as; null till it has. */
  category: "MARKETING" | "UTILITY" | "AUTHENTICATION" | null;
  /** The name WhatsApp has it by, for one sent from here; one made in WhatsApp Manager has its own name there. */
  metaName: string | null;
  /** Who sent it for approval, or wrote a draft; none for one made in WhatsApp Manager. */
  createdBy: string | null;
  approvedAt: Date | null;
  /** When it was sent to WhatsApp for approval, or made in WhatsApp Manager. */
  requestedAt: Date;
  rejectedAt: Date | null;
  rejectedReason: string | null;
  /** Its footer as it went to WhatsApp, or none for one made in WhatsApp Manager. */
  footer: string | null;
  /** The kind of header it has, a place or a picture, or none (text-parts.ts); and its buttons. */
  header: TextHeader | null;
  buttons: TextButton[];
};

/**
 * A WhatsApp template, as staff name and pick it: one variant for everyone;
 * or, with a condition, a conditional variant for those who meet it and the
 * default one for everyone else. The two may be the same variant, where
 * only what their headers show differs.
 */
export type WhatsAppTemplate = {
  id: number;
  name: string;
  condition: string | null;
  default: WhatsAppVariant;
  conditional: WhatsAppVariant | null;
  /** Who made it, or none for one made in WhatsApp Manager. */
  createdBy: string | null;
  /** When WhatsApp approved the last of its variants. */
  approvedAt: Date | null;
  /** When it last went, and to how many; none if it never has. */
  lastUsedAt: Date | null;
  lastUsedTo: number;
  /** When the soonest broadcast scheduled with it goes; none if none is. */
  nextScheduledAt: Date | null;
  /** How many broadcasts have it: sent, or stopped once sending; scheduled or sending; and drafts. */
  uses: TemplateUses;
};

/** How many broadcasts have a template, by how far they've got. */
export type TemplateUses = { sent: number; scheduled: number; drafts: number };

export type WrittenBroadcast = WrittenMailing & {
  /** The subject, for an email; for a WhatsApp broadcast, its template's name. */
  title: string;
  channel: BroadcastChannel;
  /** The topics whose yes it goes under, in TOPICS' order (BroadcastTerms). */
  topics: Topic[];
  /**
   * A WhatsApp broadcast's template, which has its words; none till it has
   * any. `listed` once WhatsApp has approved every variant, so it can be
   * chosen for other broadcasts and no longer changes.
   */
  template: { id: number; name: string; condition: string | null; listed: boolean } | null;
  /** Its default variant, and that variant's words, header kind and buttons (text-parts.ts). */
  variant: WhatsAppVariant | null;
  header: TextHeader | null;
  buttons: TextButton[];
  /** What the default variant's header shows in this broadcast: a place, or a picture. */
  place: TextPlace | null;
  pictureId: string | null;
  /** Its conditional variant, for those who meet the condition, the same; none for a template with one variant. */
  textVersion: (TextVersion & { variant: WhatsAppVariant }) | null;
  /** What sends it, for an email (lib/broadcasts/broadcasts.ts, BROADCAST_SEND_BY). */
  sendBy: BroadcastSendBy;
  /** When it stops if it hasn't all gone, in minutes after its time; none for the most (sendingStopsAt). */
  finishMinutes: number | null;
  /** A rolling one's days after, what they count from, and its end (lib/broadcasts/rolling.ts); none for one that goes once. */
  afterDays: number | null;
  afterWhat: AfterWhat | null;
  endsAt: Date | null;
  /**
   * Since when it's waited for CiviCRM, and why; or that it stopped by
   * itself, and why (StopReason in broadcast-sending.server.ts).
   */
  waitingSince: Date | null;
  waitReason: "civicrm" | "pull" | "approval" | "limit" | "template" | "late" | "failing" | null;
  /**
   * What CiviCRM's check last said, as it failed, while it waits for it; null otherwise. The words of how it failed
   * (wait_failure, a keptError), or for a wait from before that was kept, the words alone (wait_said).
   */
  waitSaid: string | null;
  gaveUp: boolean;
};

/** A variant's columns, from table alias `v`, each named with `prefix` (variantFrom). */
const variantColumns = (v: string, prefix: string): string =>
  `${v}.id::int AS "${prefix}Id", ${v}.name AS "${prefix}Name", ${v}.body AS "${prefix}Body", ${v}.status AS "${prefix}Status",
   ${v}.category AS "${prefix}Category", ${v}.meta_name AS "${prefix}MetaName", ${v}.created_by AS "${prefix}CreatedBy",
   ${v}.approved_at AS "${prefix}ApprovedAt", ${v}.created_at AS "${prefix}RequestedAt", ${v}.rejected_at AS "${prefix}RejectedAt",
   ${v}.rejected_reason AS "${prefix}RejectedReason", ${v}.footer AS "${prefix}Footer", ${v}.header AS "${prefix}Header",
   ${v}.buttons AS "${prefix}Buttons"`;

const VARIANT_FIELDS = [
  "id",
  "name",
  "body",
  "status",
  "category",
  "metaName",
  "createdBy",
  "approvedAt",
  "requestedAt",
  "rejectedAt",
  "rejectedReason",
  "footer",
  "header",
  "buttons",
] as const;

/** The variant a row has under `prefix` (variantColumns), or none where the row has none there. */
function variantFrom(row: Record<string, unknown>, prefix: string): WhatsAppVariant | null {
  if (row[`${prefix}Id`] === null) return null;
  return Object.fromEntries(
    VARIANT_FIELDS.map((name) => [name, row[`${prefix}${name[0].toUpperCase()}${name.slice(1)}`]]),
  ) as WhatsAppVariant;
}

/** Whether template `t`, with its variants `d` and `c`, is one WhatsApp has approved every variant of. */
const LISTED = "d.status = 'approved' AND (c.id IS NULL OR c.status = 'approved')";

const SELECT_TEMPLATES = `
  SELECT t.id::int AS id, t.name, t.condition, t.created_by AS "createdBy",
    ${variantColumns("d", "default")}, ${variantColumns("c", "conditional")},
    CASE WHEN ${LISTED} THEN greatest(d.approved_at, c.approved_at) END AS "approvedAt",
    u.at AS "lastUsedAt", coalesce(u.n, 0)::int AS "lastUsedTo",
    (SELECT min(m.due_at) FROM mailings m WHERE m.template_id = t.id AND m.state = 'scheduled') AS "nextScheduledAt",
    (SELECT json_build_object(
       'sent', count(*) FILTER (WHERE m.state IN ('sent', 'cancelled')),
       'scheduled', count(*) FILTER (WHERE m.state IN ('scheduled', 'sending')),
       'drafts', count(*) FILTER (WHERE m.state = 'draft'))
     FROM mailings m WHERE m.template_id = t.id) AS uses
  FROM whatsapp_templates t JOIN whatsapp_template_variants d ON d.id = t.default_variant_id
    LEFT JOIN whatsapp_template_variants c ON c.id = t.conditional_variant_id
    LEFT JOIN LATERAL (
      SELECT m.due_at AS at, (SELECT count(*) FROM broadcast_messages b WHERE b.mailing_id = m.id) AS n
      FROM mailings m WHERE m.template_id = t.id AND m.state IN ('sending', 'sent', 'cancelled')
      ORDER BY m.due_at DESC LIMIT 1) u ON true`;

export type TemplateRow = Omit<WhatsAppTemplate, "default" | "conditional"> & Record<string, unknown>;

/** A template as a row of SELECT_TEMPLATES has it. */
function templateFrom(row: TemplateRow): WhatsAppTemplate {
  const { id, name, condition, createdBy, approvedAt, lastUsedAt, lastUsedTo, nextScheduledAt, uses } = row;
  return {
    id,
    name,
    condition,
    createdBy,
    approvedAt,
    lastUsedAt,
    lastUsedTo,
    nextScheduledAt,
    uses,
    default: variantFrom(row, "default")!,
    conditional: variantFrom(row, "conditional"),
  };
}

/**
 * The templates WhatsApp has approved, every variant, by the later of when
 * each was approved and last used, the latest first: so one just approved,
 * such as a template's words edited, is first, as is one just used.
 */
export async function approvedTemplates(): Promise<WhatsAppTemplate[]> {
  const rows = await query<TemplateRow>(
    `${SELECT_TEMPLATES} WHERE ${LISTED} ORDER BY greatest(u.at, d.approved_at, c.approved_at) DESC, t.id DESC`,
  );
  return rows.map(templateFrom);
}

/** Template `id`, whatever its variants' states; undefined for none. */
export async function getTemplate(id: number, db?: Queryable): Promise<WhatsAppTemplate | undefined> {
  const [row] = await query<TemplateRow>(`${SELECT_TEMPLATES} WHERE t.id = $1`, [id], db);
  return row && templateFrom(row);
}

/** Whether WhatsApp has approved every variant of a template, so it's one to choose, which no longer changes. */
export const isListed = (template: Pick<WhatsAppTemplate, "default" | "conditional">): boolean =>
  template.default.status === "approved" && (!template.conditional || template.conditional.status === "approved");

/** A broadcast's topics, in a query of `mailings`: its first (`topic`), then the others (`also_topics`); none for an event message. */
export const TOPICS_OF = "array_remove(array_prepend(topic, also_topics), NULL)";

/**
 * A broadcast written here, as stored; undefined for none, or a mailing to
 * politicians. A WhatsApp broadcast's words, header kind and buttons are its
 * template's variants', and what each header shows its own (broadcast_headers).
 */
export async function getWrittenBroadcast(id: number, opening = false): Promise<WrittenBroadcast | undefined> {
  const written = await (opening ? openWrittenMailing : getWrittenMailing)(id, SUPPORTERS_LIST);
  if (!written) return undefined;
  const [{ templateId, ...own }] = await query<
    Pick<
      WrittenBroadcast,
      | "title"
      | "channel"
      | "topics"
      | "sendBy"
      | "finishMinutes"
      | "afterDays"
      | "afterWhat"
      | "endsAt"
      | "waitingSince"
      | "waitReason"
      | "waitSaid"
      | "gaveUp"
    > & {
      templateId: number | null;
    }
  >(
    `SELECT title, channel, ${TOPICS_OF} AS topics, template_id::int AS "templateId", send_by AS "sendBy",
       finish_minutes AS "finishMinutes", after_days AS "afterDays", after_what AS "afterWhat", ends_at AS "endsAt",
       waiting_since AS "waitingSince",
       wait_reason AS "waitReason", coalesce(wait_failure->>'said', wait_said) AS "waitSaid", gave_up AS "gaveUp"
     FROM mailings WHERE id = $1`,
    [id],
  );
  const template = templateId === null ? undefined : await getTemplate(templateId);
  const shown = await query<{ variant: "default" | "conditional"; place: TextPlace | null; pictureId: string | null }>(
    `SELECT variant, place, picture_id AS "pictureId" FROM broadcast_headers WHERE mailing_id = $1`,
    [id],
  );
  const headerOf = (variant: "default" | "conditional") => {
    const one = shown.find((row) => row.variant === variant);
    return { place: one?.place ?? null, pictureId: one?.pictureId ?? null };
  };
  const text = {
    template: null,
    variant: null,
    header: null,
    buttons: [],
    textVersion: null,
    ...headerOf("default"),
  };
  if (!template) return { ...written, ...own, ...text };
  const { default: first, conditional } = template;
  return {
    ...written,
    ...own,
    ...text,
    body: checkMailingDoc(first.body)!,
    template: { id: template.id, name: template.name, condition: template.condition, listed: isListed(template) },
    variant: first,
    header: first.header,
    buttons: first.buttons,
    textVersion: conditional && {
      condition: template.condition!,
      body: checkMailingDoc(conditional.body)!,
      header: conditional.header,
      buttons: conditional.buttons,
      ...headerOf("conditional"),
      variant: conditional,
    },
  };
}
