// Pure helpers for the Email your MP tool: picking a campaign and writing
// the letter. Used by the form in the browser and by the server, which
// checks what it's sent against the same campaigns. The campaigns in the
// code, and finding one, are content (lib/content/pauseai-uk/email-your-mp.ts); an MP
// as the form finds them is politicians' (lib/politicians/mp-lookup.ts).
import { ASK_KINDS, type AskKind, type AskStatus } from "@/lib/asks/asks";
import { kindHas, type CampaignKind } from "@/lib/campaign-kinds";
import {
  campaignBySlug,
  type Campaign,
  type CodeCampaign,
  type MoveStep,
  type MpStatuses,
} from "@/lib/content/pauseai-uk/email-your-mp";
import type { SpamReason } from "@/lib/content/spam-check";
import type { FormResult } from "@/lib/form-result";
import type { NotSent } from "@/lib/letters/sending.server";
import type { Inline, LetterDoc } from "@/lib/letters/format";
import { isBlankMailing, letterFor, type MailingDoc, type MailingRecipientValues } from "@/lib/mailings/doc";
import { politicianValues, type FieldPolitician, type PoliticianFields } from "@/lib/politicians/letter-fields";
import { normalisePostcode } from "@/lib/postcodes";

export type { MpStatuses };

/**
 * What /api/email-your-mp/letters answers: the letter kept, and sent, or
 * what became of it instead (`queued`: why it waits, or that its send broke
 * off, so staff check it); or why it's refused, and nothing kept.
 */
export type LetterSubmitted = FormResult<
  | SpamReason
  | "missing-fields"
  | "check-name"
  | "invalid-email"
  | "our-address"
  | "unknown-campaign"
  | "no-recipient"
  | "test-mp-only"
  | "already-sent"
  | "failed",
  {
    queued?: NotSent["reason"];
    /** What the thank-you page asks about the letter by (letters_from_supporters.writer_key); none for one dropped as spam. */
    writerKey?: string;
  }
>;

/** What the code says of one of its campaigns, by its slug: thrown for none, a mistake in the code. */
export function codeCampaign(slug: string): CodeCampaign {
  const campaign = campaignBySlug(slug);
  if (!campaign) throw new Error(`No campaign in the code has the slug "${slug}"`);
  return campaign;
}

/** A campaign's row, as its pages and the form need it, with its ask's kind. */
export type CampaignRow = {
  slug: string;
  title: string;
  ask: string | null;
  askKind: AskKind | null;
  kind: CampaignKind;
  secondSendAt: Date | null;
};

/**
 * A campaign as its pages and the form take it, from its row and, for a
 * kind the code says more of (CAMPAIGN_KINDS), the code: its attachments,
 * and, for one in the order the site moves on in that makes an ask and has
 * words for moving on, the answer that means the MP has done it and that
 * order, `order`, each in it from its row.
 */
export function campaignOf(row: CampaignRow, order: readonly CampaignRow[]): Campaign {
  const campaign = {
    slug: row.slug,
    title: row.title,
    ...(row.ask && { ask: row.ask }),
    attachments: kindHas(row.kind, "attachments") ? codeCampaign(row.slug).attachments : [],
    ...(row.secondSendAt && { secondSendAt: row.secondSendAt.toISOString() }),
  };
  const done = doneBy(row);
  if (!done) return campaign;
  const steps = order.map((step): MoveStep => {
    const stepDone = doneBy(step);
    return stepDone ? { slug: step.slug, ask: stepDone.ask, done: stepDone.done } : { slug: step.slug };
  });
  return { ...campaign, ...done, order: steps };
}

/**
 * What the MP does to have done a campaign, agree to its ask, and the
 * code's words for it: for one in the order the site moves on in with an
 * ask and words for moving on; undefined for any other.
 */
function doneBy({ slug, kind, ask, askKind }: CampaignRow) {
  if (!kindHas(kind, "movesOn") || !ask || !askKind) return undefined;
  const { alreadyDone, movedOn } = codeCampaign(slug);
  if (alreadyDone === null) return undefined;
  return { ask, done: ASK_KINDS[askKind].agreed as AskStatus, alreadyDone, movedOn };
}

/** Whether the MP has met the campaign's ask. Nobody has done a campaign without `done`. */
export function isDone(campaign: MoveStep, statuses: MpStatuses): boolean {
  return campaign.done !== undefined && statuses[campaign.ask] === campaign.done;
}

/**
 * The first campaign, in `order`, that this MP hasn't done. There's always
 * one: the last campaign is one nobody has done.
 */
export function chooseCampaign(statuses: MpStatuses, order: readonly MoveStep[]): MoveStep {
  return order.find((campaign) => !isDone(campaign, statuses))!;
}

/**
 * Where a campaign's page sends someone whose MP has already done it: the
 * first campaign they haven't. None if they haven't done this one.
 */
export function campaignToMoveTo(campaign: Campaign, statuses: MpStatuses): MoveStep | undefined {
  return campaign.done !== undefined && isDone(campaign, statuses)
    ? chooseCampaign(statuses, campaign.order)
    : undefined;
}

/**
 * A campaign's letter as staff publish it (campaign_letters): the subject,
 * and the letter, with the MP's fields (CAMPAIGN_MP) and the sender's name,
 * and parts only for MPs at some level of an ask.
 */
export type CampaignLetter = { id: number; subject: string; body: MailingDoc };

/** Why a campaign's draft letter can't be published as it is: no subject, or no letter. */
export type UnpublishableReason = "no-subject" | "no-letter";

/** What stops a campaign's draft letter being published, if anything. */
export function unpublishable(draft: { subject: string; body: MailingDoc }): UnpublishableReason | undefined {
  if (!draft.subject.trim()) return "no-subject";
  if (isBlankMailing(draft.body)) return "no-letter";
  return undefined;
}

/**
 * The fields about the MP a campaign's letter offers, by their own names, as
 * the letter is to them: their salutation, name and constituency. Then comes
 * the sender's name, so the MP's says whose it is.
 */
export const CAMPAIGN_MP = {
  fields: ["salutation", "name", "constituency"],
  othersNamed: true,
} as const satisfies PoliticianFields;

/** The field of the sender's name in a campaign's letter, after the MP's. */
export const SENDER_FIELD = "sender";

/** What a letter needs to know about who it's from and who it's to. */
export type LetterDetails = {
  mp: Pick<FieldPolitician, (typeof CAMPAIGN_MP.fields)[number]>;
  senderName: string;
  /** The conditions the MP meets (lib/mailings/doc.ts), so a letter can have parts only for MPs who stand so on an ask. */
  meets: string[];
};

/** What a campaign's letter is filled in with for one sender to one MP. */
export function letterValues(details: LetterDetails): MailingRecipientValues {
  return {
    values: { ...politicianValues(CAMPAIGN_MP, details.mp), [SENDER_FIELD]: details.senderName },
    meets: details.meets,
  };
}

/**
 * The letter the form starts with: the campaign's, filled in for the MP,
 * which ends with the sender's name, then a paragraph of their address, a
 * line each. All of it is theirs to edit, a town added, say, and it's sent
 * as they leave it.
 */
export function draftLetter(letter: MailingDoc, details: LetterDetails, address: string[]): LetterDoc {
  const body = letterFor(letter, letterValues(details));
  const lines = address.flatMap((line, i): Inline[] => [
    ...(i > 0 ? [{ type: "hardBreak" } as const] : []),
    { type: "text", text: line },
  ]);
  return { type: "doc", content: [...body.content, { type: "paragraph", content: lines }] };
}

/**
 * The address the letter starts with, under the sender's name: their first
 * line, then the postcode their MP was found from, unless they typed it.
 */
export function signatureAddress(address: string, postcode: string): string[] {
  const lines = addressLines(address);
  const typed = lines.some((line) => normalisePostcode(line).endsWith(normalisePostcode(postcode)));
  return typed ? lines : [...lines, postcode.trim().toUpperCase()];
}

/** A typed address, as signature lines: trimmed, without blank lines. */
export function addressLines(address: string): string[] {
  return address
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}
