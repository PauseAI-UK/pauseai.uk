import "server-only";
import { watch } from "@/lib/notifications/watchers.server";
import { listAsks, type Ask } from "@/lib/asks/records.server";
import {
  unpublishable,
  type CampaignLetter,
  type LetterDetails,
  type UnpublishableReason,
} from "@/lib/campaigns/email-your-mp";
import { letterByStaff } from "./made-campaigns.server";
import { mailingsCopy } from "@/lib/mailings/copy";
import {
  checkMailingDoc,
  conditionsIn,
  greetingLetter,
  plainCondition,
  standingConditions,
  type MailingDoc,
  type MailingRecipientValues,
} from "@/lib/mailings/doc";
import type { SaveResult } from "@/lib/mailings/drafts.server";
import type { MailingChoice } from "@/lib/mailings/fields";
import { answerChoices } from "@/lib/mailings/recipients.server";
import { askStandings, mailingPoliticians } from "@/lib/politicians/records.server";
import { query, transaction, type Queryable } from "@/lib/server/db.server";

// Each campaign's letter, as staff write it (campaign_letters): the
// versions published, the latest of which supporters start from, and the
// draft staff are working on. Publishing stamps the draft, which the
// database then keeps from changing.

/** A version, published or the draft, as the staff pages show it. */
export type CampaignLetterRow = CampaignLetter & {
  campaign: string;
  version: number;
  updatedAt: Date;
  updatedBy: string | null;
  publishedAt: Date | null;
  publishedBy: string | null;
};

const COLUMNS = `id::int AS id, campaign, subject, body, version, updated_at AS "updatedAt", updated_by AS "updatedBy",
  published_at AS "publishedAt", published_by AS "publishedBy"`;

function checked(row: CampaignLetterRow): CampaignLetterRow {
  return { ...row, body: checkMailingDoc(row.body)! };
}

/** The version supporters start from: the campaign's latest published; null before its first. */
export async function publishedLetter(campaign: string): Promise<CampaignLetter | null> {
  const [row] = await query<CampaignLetterRow>(
    `SELECT ${COLUMNS} FROM campaign_letters WHERE campaign = $1 AND published_at IS NOT NULL
     ORDER BY published_at DESC, id DESC LIMIT 1`,
    [campaign],
  );
  return row ? { id: row.id, subject: row.subject, body: checkMailingDoc(row.body)! } : null;
}

/** A published version of the campaign's letter, by its ID; none for a draft, or another campaign's. */
export async function publishedVersion(campaign: string, id: number): Promise<CampaignLetter | undefined> {
  const [row] = await query<CampaignLetterRow>(
    `SELECT ${COLUMNS} FROM campaign_letters WHERE id = $1 AND campaign = $2 AND published_at IS NOT NULL`,
    [id, campaign],
  );
  return row && { id: row.id, subject: row.subject, body: checkMailingDoc(row.body)! };
}

/** A published version, with how many letters started from it. */
export type PublishedVersion = CampaignLetterRow & { letters: number };

/**
 * The campaign's published versions, newest first, each with its letters;
 * and how many of its letters are from before there were versions.
 */
export async function publishedVersions(campaign: string): Promise<{ versions: PublishedVersion[]; before: number }> {
  const [versions, [{ before }]] = await Promise.all([
    query<PublishedVersion>(
      `SELECT ${COLUMNS},
         (SELECT count(*)::int FROM letters_from_supporters s WHERE s.campaign_letter_id = campaign_letters.id) AS letters
       FROM campaign_letters WHERE campaign = $1 AND published_at IS NOT NULL
       ORDER BY published_at DESC, id DESC`,
      [campaign],
    ),
    query<{ before: number }>(
      "SELECT count(*)::int AS before FROM letters_from_supporters WHERE campaign = $1 AND campaign_letter_id IS NULL",
      [campaign],
    ),
  ]);
  return { versions: versions.map((row) => ({ ...row, body: checkMailingDoc(row.body)! })), before };
}

/** A draft with changes that aren't published: who last saved it, and when. */
export type UnpublishedDraft = { id: number; updatedAt: Date; updatedBy: string | null };

/**
 * The draft of a campaign whose letter staff write, if it says something
 * the latest version doesn't, so it's work waiting to be published; null if
 * there's none, or one opened and left as it was. For one of pauseai.info's
 * old campaigns, whose letter isn't staff's, undefined.
 */
export async function unpublishedDraft(campaign: string): Promise<UnpublishedDraft | null | undefined> {
  if (!(await letterByStaff(campaign))) return undefined;
  const [row] = await query<UnpublishedDraft>(
    `SELECT d.id::int AS id, d.updated_at AS "updatedAt", d.updated_by AS "updatedBy"
     FROM campaign_letters d
       LEFT JOIN LATERAL (
         SELECT p.subject, p.body FROM campaign_letters p WHERE p.campaign = $1 AND p.published_at IS NOT NULL
         ORDER BY p.published_at DESC, p.id DESC LIMIT 1) latest ON true
     WHERE d.campaign = $1 AND d.published_at IS NULL
       AND (d.subject, d.body) IS DISTINCT FROM (latest.subject, latest.body)`,
    [campaign],
  );
  return row ?? null;
}

/** The campaign's draft, if staff have one open. */
export async function campaignDraft(campaign: string): Promise<CampaignLetterRow | undefined> {
  const [row] = await query<CampaignLetterRow>(
    `SELECT ${COLUMNS} FROM campaign_letters WHERE campaign = $1 AND published_at IS NULL`,
    [campaign],
  );
  return row && checked(row);
}

/**
 * A campaign's letter before anything's written: no subject, and a letter
 * to an MP, `greeting` and their salutation, a line to write on, then the
 * sign-off and the sender's name, as the code's letters end; the form puts
 * their address under it.
 */
function firstLetter(greeting: string): { subject: string; body: MailingDoc } {
  const { content } = greetingLetter(greeting, "salutation");
  const signed: MailingDoc["content"] = [
    { type: "paragraph", content: [{ type: "text", text: mailingsCopy.mailingPages.signOff }] },
    { type: "paragraph", content: [{ type: "field", attrs: { field: "sender" } }] },
  ];
  return { subject: "", body: { type: "doc", content: [...content, ...signed] } };
}

/**
 * The campaign's draft, opened by `by` if there's none: a copy of the
 * latest version, or for a campaign with none, its first letter.
 */
export async function openDraft(campaign: string, by: string, greeting: string): Promise<CampaignLetterRow> {
  const start = (await publishedLetter(campaign)) ?? firstLetter(greeting);
  await query(
    `INSERT INTO campaign_letters (campaign, subject, body, updated_by) VALUES ($1, $2, $3, $4)
     ON CONFLICT (org_id, campaign) WHERE published_at IS NULL DO NOTHING`,
    [campaign, start.subject, JSON.stringify(start.body), by],
  );
  return (await campaignDraft(campaign))!;
}

/** What a save changes in a draft. */
export type CampaignLetterChanges = { subject?: string; body?: MailingDoc };

/** Why a change to the draft `id` at a version didn't happen: it's been published, discarded, or saved since. */
async function notSaved(id: number, db?: Queryable): Promise<SaveResult & { saved: false }> {
  const [row] = await query<{ published: boolean }>(
    `SELECT published_at IS NOT NULL AS published FROM campaign_letters WHERE id = $1`,
    [id],
    db,
  );
  return { saved: false, reason: !row ? "gone" : row.published ? "not-draft" : "conflict" };
}

/** Saves changes to the draft, if it's still at `version`: no one else has saved it since. */
export async function saveCampaignDraft(
  id: number,
  version: number,
  changes: CampaignLetterChanges,
  by: string,
): Promise<SaveResult> {
  const [row] = await query<{ version: number }>(
    `UPDATE campaign_letters SET subject = coalesce($3, subject), body = coalesce($4, body), version = version + 1,
       updated_at = now(), updated_by = $5
     WHERE id = $1 AND version = $2 AND published_at IS NULL RETURNING version`,
    [id, version, changes.subject ?? null, changes.body ? JSON.stringify(changes.body) : null, by],
  );
  return row ? { saved: true, version: row.version } : notSaved(id);
}

/**
 * Publishes the draft as it is at `version`, by `by`: from then on it's
 * the version supporters start from, and never changes.
 */
export async function publishCampaignDraft(
  id: number,
  version: number,
  by: string,
): Promise<SaveResult | { saved: false; reason: UnpublishableReason }> {
  return transaction(async (db) => {
    // Locked, so no save comes between checking it and publishing it.
    const [draft] = await query<CampaignLetterRow>(
      `SELECT ${COLUMNS} FROM campaign_letters WHERE id = $1 AND version = $2 AND published_at IS NULL FOR UPDATE`,
      [id, version],
      db,
    );
    if (!draft) return notSaved(id, db);
    const reason = unpublishable(checked(draft));
    if (reason) return { saved: false, reason };
    await query("UPDATE campaign_letters SET published_at = now(), published_by = $2 WHERE id = $1", [id, by], db);
    await watch({ campaign: draft.campaign }, by, "published", db);
    return { saved: true, version };
  });
}

/** Throws the draft away; whether there was one to. A published version is never deleted. */
export async function discardCampaignDraft(id: number): Promise<boolean> {
  const rows = await query("DELETE FROM campaign_letters WHERE id = $1 AND published_at IS NULL RETURNING id", [id]);
  return rows.length > 0;
}

/** What saving a draft can change, as the writer sends it; undefined for anything else. */
export function campaignLetterChangesFrom(value: unknown): CampaignLetterChanges | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const changes: CampaignLetterChanges = {};
  for (const [name, one] of Object.entries(value)) {
    if (name === "subject" && typeof one === "string") changes.subject = one;
    else if (name === "body" && checkMailingDoc(one)) changes.body = checkMailingDoc(one);
    else return undefined;
  }
  return changes;
}

/**
 * An MP the preview can show the draft for: what their fields are filled in
 * from (CAMPAIGN_MP), as the sender's name can't be known until someone
 * writes, and the conditions they meet by where they stand on the asks.
 */
export type PreviewMp = LetterDetails["mp"] & Pick<MailingRecipientValues, "meets"> & { id: number };

/** What writing a campaign's letter needs: every MP in office, test ones too, and the asks a part can be for. */
export async function campaignWriterData(): Promise<{ mps: PreviewMp[]; asks: Ask[]; conditions: MailingChoice[] }> {
  const [found, asks] = await Promise.all([mailingPoliticians({ house: "commons", status: "in_office" }), listAsks()]);
  const slugs = asks.map((ask) => ask.slug);
  const mps = found.map((mp) => ({
    id: mp.id,
    salutation: mp.salutation,
    name: mp.name,
    constituency: mp.constituency,
    meets: standingConditions(slugs, mp.standings),
  }));
  return { mps, asks, conditions: answerChoices(asks, mps) };
}

/** The conditions an MP meets by where they stand on each ask (standingConditions()), for a letter to them. */
export async function mpConditions(id: number): Promise<string[]> {
  const [asks, standings] = await Promise.all([listAsks(), askStandings([id])]);
  return standingConditions(
    asks.map((ask) => ask.slug),
    standings.get(id)!,
  );
}

/**
 * Those of an MP's conditions (mpConditions()) that a published version
 * of a campaign's letter has a part for: what the form needs to start a
 * letter to them, and no more of where they stand than a letter shows.
 */
export async function formConditions(id: number): Promise<string[]> {
  const [theirs, versions] = await Promise.all([
    mpConditions(id),
    query<{ body: unknown }>("SELECT body FROM campaign_letters WHERE published_at IS NOT NULL"),
  ]);
  const used = new Set(versions.flatMap((version) => conditionsIn(checkMailingDoc(version.body)!).map(plainCondition)));
  return theirs.filter((condition) => used.has(condition));
}
