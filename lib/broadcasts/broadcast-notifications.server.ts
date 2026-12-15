import "server-only";
import { PROVIDERS, type Provider } from "@/lib/providers";
import { config } from "@/lib/server/config.server";
import { query } from "@/lib/server/db.server";
import { staffLink } from "@/lib/email/notifications.server";
import { defineKind, endWhenGone, sweepNotifications, type OpenNotification } from "@/lib/email/notify.server";
import type { MailingDoc } from "@/lib/mailings/doc";
import { managerLink } from "@/lib/server/outside-services/whatsapp.server";
import { staffTime } from "@/lib/staff-time";
import { siteCampaigns } from "./recipients.server";
import { approvalEndsAt, fieldWords, rejectionWords, sendingStopsAt, templateWords, waitEndsAt } from "./broadcasts";
import { broadcastsCopy } from "./copy";

// A broadcast's and a WhatsApp template's notifications, each news: a
// broadcast waiting or held back, open till it sends or stops; one that gave
// up; a template sent for approval, approved, rejected or stopped, each open
// while it's still so; and what WhatsApp says of our number or account.
// Each is about its broadcast or template, so it's for those watching the
// broadcast, or the broadcasts on the template.

const words = broadcastsCopy.notifications;
const rollingWords = broadcastsCopy.broadcastPages.rolling;

/** A broadcast's page. */
const broadcastPath = (id: number) => `/staff/supporters/broadcasts/${id}`;

/** A broadcast as its notifications need it: why it waits, since when, and when it stops. */
type Waiting = {
  id: number;
  title: string;
  provider: Provider;
  state: string;
  waitReason: "civicrm" | "pull" | "approval" | "limit" | "template" | "late" | "failing" | null;
  waitingSince: Date | null;
  waitSaid: string | null;
  heldBackTold: boolean;
  heldBackSince: Date | null;
  gaveUp: boolean;
  dueAt: Date;
  finishMinutes: number | null;
  endsAt: Date | null;
  afterDays: number | null;
};

/** A broadcast, by the mailing a notification is about. */
async function broadcastOf({ mailingId }: Pick<OpenNotification, "mailingId">): Promise<Waiting | undefined> {
  const [broadcast] = await query<Waiting>(
    `SELECT id::int AS id, coalesce(nullif(subject, ''), title) AS title, provider, state, wait_reason AS "waitReason",
       waiting_since AS "waitingSince", coalesce(wait_failure->>'said', wait_said) AS "waitSaid",
       held_back_told AS "heldBackTold", held_back_since AS "heldBackSince", gave_up AS "gaveUp",
       due_at AS "dueAt", finish_minutes AS "finishMinutes", ends_at AS "endsAt", after_days AS "afterDays"
     FROM mailings WHERE id = $1`,
    [mailingId],
  );
  return broadcast;
}

/** A broadcast that waits, or that its sender holds back: null once it sends, or stops. */
async function waiting(open: Pick<OpenNotification, "mailingId">): Promise<Waiting | null> {
  const broadcast = await broadcastOf(open);
  const going = broadcast && ["scheduled", "sending"].includes(broadcast.state);
  return going && (broadcast.waitingSince || broadcast.heldBackTold) ? broadcast : null;
}

/** A broadcast that waits for CiviCRM or WhatsApp, or that its sender holds back: why, and when it stops. */
export const broadcastWaiting = defineKind({
  kind: "broadcast-waiting",
  look: waiting,
  words: (broadcast, { said }, organisation) => {
    const href = broadcastPath(broadcast.id);
    const reason = broadcast.waitReason;
    if (broadcast.waitingSince && (reason === "civicrm" || reason === "pull" || reason === "approval")) {
      const stops =
        reason === "approval"
          ? approvalEndsAt(broadcast.waitingSince, broadcast)
          : waitEndsAt(broadcast.waitingSince, broadcast);
      return {
        title: words.broadcastWaiting.title(broadcast.title),
        detail: words.broadcastWaiting.detail(broadcast.title, reason),
        action: words.seeBroadcast,
        href,
        extra: words.broadcastWaiting.extra(reason, broadcast.waitSaid, staffTime(stops, organisation)),
      };
    }
    // A rolling one with no last day goes on till staff stop it, so it has no time to stop by.
    const stopsAt = sendingStopsAt(broadcast);
    return {
      title: words.broadcastHeldBack.title(broadcast.title),
      detail: words.broadcastHeldBack.detail(
        broadcast.title,
        PROVIDERS[broadcast.provider].words.name,
        staffTime(broadcast.heldBackSince ?? broadcast.dueAt, organisation),
        said ?? "",
      ),
      action: words.seeBroadcast,
      href,
      extra: stopsAt ? words.broadcastHeldBack.extra(staffTime(stopsAt, organisation)) : rollingWords.heldBackNoEnd,
    };
  },
  sweep: endWhenGone("broadcast-waiting", waiting, ({ mailingId }) => ({ mailing: mailingId! })),
});

/** A broadcast that gave up: null once it's resumed. */
async function gaveUp(open: Pick<OpenNotification, "mailingId">): Promise<Waiting | null> {
  const broadcast = await broadcastOf(open);
  return broadcast?.gaveUp ? broadcast : null;
}

/** A broadcast that stopped before everyone got it: why, and how many it didn't reach. */
export const broadcastGaveUp = defineKind({
  kind: "broadcast-gave-up",
  look: gaveUp,
  words: (broadcast, { people }) => ({
    title: words.broadcastGaveUp.title(broadcast.title, broadcast.waitReason!),
    detail: words.broadcastGaveUp.detail(broadcast.title, broadcast.waitReason!, broadcast.provider),
    action: words.broadcastGaveUp.action,
    href: broadcastPath(broadcast.id),
    extra: [words.broadcastGaveUp.notReached(people ?? 0)],
  }),
  sweep: endWhenGone("broadcast-gave-up", gaveUp, ({ mailingId }) => ({ mailing: mailingId! })),
});

/** One of a template's variants, as its notifications show it. */
type Variant = {
  id: number;
  name: string;
  status: string;
  body: MailingDoc;
  createdBy: string | null;
  rejectedReason: string | null;
  /** Whether it's one of the template's now, rather than one it had before it was sent again. */
  current: boolean;
};

/** A template: its variants now, and the variant `facts.variant` too, and the broadcasts on it, the drafts among them. */
/** A template, with the words of the fields its variants use (fieldWords). */
type Template = { id: number; variants: Variant[]; texts: number[]; drafts: number[]; fields: Record<string, string> };

/** A template, by the one a notification is about, or null once it's deleted or no broadcast is on it. */
async function templateOf({ templateId, facts }: Pick<OpenNotification, "templateId" | "facts">) {
  const variants = await query<Variant>(
    `SELECT v.id::int AS id, v.name, v.status, v.body, v.created_by AS "createdBy", v.rejected_reason AS "rejectedReason",
       v.id IN (t.default_variant_id, t.conditional_variant_id) AS current
     FROM whatsapp_templates t JOIN whatsapp_template_variants v
       ON v.id IN (t.default_variant_id, t.conditional_variant_id) OR v.id = $2
     WHERE t.id = $1 ORDER BY v.id`,
    [templateId, facts.variant ?? null],
  );
  const texts = await query<{ id: number; draft: boolean }>(
    "SELECT id::int AS id, state = 'draft' AS draft FROM mailings WHERE template_id = $1 ORDER BY id",
    [templateId],
  );
  if (!variants.length || !texts.length) return null;
  return {
    id: templateId!,
    variants,
    texts: texts.map((text) => text.id),
    drafts: texts.filter((text) => text.draft).map((text) => text.id),
    fields: fieldWords(await siteCampaigns()),
  } satisfies Template;
}

/** A link to each broadcast of `ids`, for the email. */
const links = (ids: number[]) => ids.map((id) => staffLink(broadcastPath(id), undefined));

/** A template's variants WhatsApp is still to decide on, or null once it's decided on them all. */
async function submitted(open: Pick<OpenNotification, "templateId" | "facts">) {
  const template = await templateOf(open);
  const pending = template?.variants.filter((variant) => variant.current && variant.status === "pending");
  return pending?.length ? { template: template!, pending } : null;
}

/** A text's new words sent to WhatsApp for approval: who sent them, and the words. */
export const templateSubmitted = defineKind({
  kind: "template-submitted",
  look: submitted,
  words: ({ template, pending }) => ({
    title: words.templateSubmitted.title(pending.map((variant) => variant.name).join(", ")),
    detail: words.templateSubmitted.detail(pending[0].createdBy ?? ""),
    action: words.templateSubmitted.action,
    href: broadcastPath(template.texts[0]),
    extra: pending.map((variant) => templateWords(variant.body, template.fields)),
  }),
  sweep: endWhenGone("template-submitted", submitted, ({ templateId }) => ({ template: templateId! })),
});

/**
 * The template and its variant `facts.variant`, while it has one of
 * `statuses` and is still the template's, or null; with `drafts`, only while
 * a draft is on the template.
 */
const decided =
  (statuses: string[], drafts = false) =>
  async (open: Pick<OpenNotification, "templateId" | "facts">) => {
    const template = await templateOf(open);
    const variant = template?.variants.find((one) => one.id === open.facts.variant);
    return variant?.current && statuses.includes(variant.status) && (!drafts || template!.drafts.length)
      ? { template: template!, variant }
      : null;
  };

const approved = decided(["approved"], true);

/** WhatsApp approved a template: the words, and each draft on it to schedule. Open while a draft on it waits. */
export const templateApproved = defineKind({
  kind: "template-approved",
  look: approved,
  words: ({ template, variant }) => ({
    title: words.templateApproved.title(variant.name),
    detail: words.templateApproved.detail,
    action: words.templateApproved.action,
    href: broadcastPath(template.drafts[0]),
    extra: [templateWords(variant.body, template.fields), ...links(template.drafts)],
  }),
  sweep: endWhenGone("template-approved", approved, ({ templateId }) => ({ template: templateId! })),
});

/** The rejected variant, while it's still the template's, so not yet sent again. */
const rejected = decided(["rejected"]);

/** WhatsApp rejected a template: why, the broadcasts on it that are drafts again, the words, and each text on it. */
export const templateRejected = defineKind({
  kind: "template-rejected",
  look: rejected,
  words: ({ template, variant }, { texts }) => ({
    title: words.templateRejected.title(variant.name),
    detail: words.templateRejected.detail(rejectionWords(variant.rejectedReason)),
    action: words.updateTemplate,
    href: broadcastPath(template.texts[0]),
    extra: [
      ...(texts ? [words.templateRejected.unscheduled(texts)] : []),
      templateWords(variant.body, template.fields),
      ...links(template.texts),
    ],
  }),
  sweep: endWhenGone("template-rejected", rejected, ({ templateId }) => ({ template: templateId! })),
});

const stopped = decided(["paused", "disabled"]);

/** WhatsApp paused or disabled a template: how many texts on it stopped. Open till WhatsApp allows it again. */
export const templateStopped = defineKind({
  kind: "template-stopped",
  look: stopped,
  words: ({ template, variant }, { texts }) => ({
    title: words.templatePaused.title(variant.name),
    detail: words.templatePaused.detail(variant.name, texts ?? 0),
    action: words.updateTemplate,
    href: broadcastPath(template.texts[0]),
  }),
  sweep: endWhenGone("template-stopped", stopped, ({ templateId }) => ({ template: templateId! })),
});

/** The variant whose quality dropped, while WhatsApp still allows it, and it's still the template's. */
const lowQuality = decided(["approved"]);

/**
 * WhatsApp's quality score for a template dropped, to medium or low, as
 * people blocked, reported or didn't read texts on it: a warning before it
 * pauses it. Open till the score is back to high (applyTemplateQuality),
 * or WhatsApp pauses it, when its stop takes over.
 */
export const templateQuality = defineKind({
  kind: "template-quality",
  look: lowQuality,
  words: ({ template, variant }, { quality }) => ({
    title: words.templateQuality.title(variant.name),
    detail: words.templateQuality.detail(quality === "RED"),
    action: words.seeBroadcast,
    href: broadcastPath(template.texts[0]),
  }),
  sweep: endWhenGone("template-quality", lowQuality, ({ templateId }) => ({ template: templateId! })),
});

/** Something WhatsApp says of our number or our account, as it said it. Only Dismiss ends it. */
export const whatsAppAlert = defineKind({
  kind: "whatsapp-alert",
  look: async ({ facts }) => facts.alert,
  words: (alert) => ({
    title: words.whatsAppAlert.title(alert.field),
    detail: words.whatsAppAlert.detail(alert.field),
    action: words.whatsAppAlert.action,
    href: managerLink(config.whatsappAccountId),
    extra: [JSON.stringify(alert.value, null, 2)],
  }),
  sweep: async () => undefined,
});

/** Every kind about a broadcast or a template but its replies, which are counted apart. */
export const BROADCAST_KINDS = [
  broadcastWaiting,
  broadcastGaveUp,
  templateSubmitted,
  templateApproved,
  templateRejected,
  templateStopped,
  templateQuality,
  whatsAppAlert,
] as const;

/**
 * Ends at once the broadcasts' and templates' notifications an action has
 * made no longer true, such as an approved template's once its last draft
 * is scheduled, so the sidebar's count goes with the strip rather than at
 * the next sweep.
 */
export const sweepBroadcastNotifications = () => sweepNotifications(BROADCAST_KINDS, undefined);
