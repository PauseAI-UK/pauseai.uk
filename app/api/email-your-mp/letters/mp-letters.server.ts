import "server-only";
import { config } from "@/lib/server/config.server";
import { draftLetter, signatureAddress, type LetterSubmitted } from "@/lib/campaigns/email-your-mp";
import { looksLikeEmail } from "@/lib/email-address";
import { nameWrong } from "@/lib/form-fields";
import { refused } from "@/lib/form-result";
import { draftHash, ownWords } from "@/lib/letters/changes";
import { checkDoc, isBlank, toText, type LetterDoc } from "@/lib/letters/format";
import { query, transaction } from "@/lib/server/db.server";
import { mpConditions, publishedLetter, publishedVersion } from "@/lib/campaigns/campaign-letters.server";
import { findMp } from "@/lib/politicians/find-mp.server";
import { sendLetter } from "@/lib/letters/sending.server";
import { isLettersInboxAddress } from "@/lib/letters/letters-inbox.server";
import { checkNotSpam } from "@/lib/server/outside-services/turnstile.server";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import { sendBulkNotice } from "@/lib/supporters/email-settings.server";
import { politicianProxy, supporterProxy } from "@/lib/letters/proxies.server";
import { linkSupporters } from "@/lib/supporters/records.server";
import { problem } from "@/lib/server/problems.server";
import { now } from "@/lib/now";
import { offersSecondSend, type SecondSendState } from "@/lib/campaigns/second-send";
import { serverProblems } from "@/lib/server/copy";

// A letter from the form: checked, kept, then sent from the letters inbox
// at once if it can be (lib/letters/sending.server.ts), else queued.

export type LetterForm = {
  campaign: string;
  name: string;
  postcode: string;
  address: string;
  email: string;
  subject: string;
  /** The editor's document, if it holds only what a letter may. */
  letter: LetterDoc | undefined;
  /** The hash of the draft the form began with (draftHash), to tell whether the server's rebuild of it is the same. */
  draftHash: string;
  /** The version of the campaign's letter the form began with (campaign_letters), if it says. */
  campaignLetterId?: number;
  consent: boolean;
  /** They kept the campaign's second send, if it has one and offers it (lib/campaigns/second-send.ts). */
  secondSend: boolean;
  nickname: string;
  turnstileToken: string;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** The form's JSON, as strings, whatever was actually sent. */
export function parseLetterForm(body: unknown): LetterForm {
  const data = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  return {
    campaign: text(data.campaign),
    name: text(data.name),
    postcode: text(data.postcode),
    address: text(data.address),
    email: text(data.email),
    subject: text(data.subject),
    letter: checkDoc(data.letter),
    draftHash: text(data.draftHash),
    ...(Number.isSafeInteger(data.campaignLetterId) && { campaignLetterId: data.campaignLetterId as number }),
    consent: data.consent === true,
    secondSend: data.secondSend === true,
    nickname: text(data.nickname),
    turnstileToken: text(data.turnstileToken),
  };
}

/**
 * Whether a letter may go to this MP. Outside production (deploy previews,
 * local development) only to the test MP: previews have a copy of real data.
 * DEPLOY_CONTEXT is Netlify's CONTEXT, fixed at build time by next.config.ts.
 */
export function mayWriteTo(mp: { isTest: boolean }): boolean {
  return mp.isTest || config.production;
}

/** Whether `email` is one of ours, which a sender can't give: the letters inbox's, a proxy, or the policy team's. */
function isOurAddress(email: string): boolean {
  const policy = config.policyInbox;
  return isLettersInboxAddress(email) || (!!policy && email.trim().toLowerCase() === policy);
}

/**
 * Checks a letter, keeps it, queued, and tries to send it at once. Each
 * sender email gets one letter per campaign, except to the test MPs, so
 * they can be tried again and again. Once kept it's never deleted for
 * failing to send: what stops it waits in the queue, with its reason
 * (lib/letters/sending.server.ts), and the result says so. One whose send
 * broke off with no answer doesn't wait: it may have gone, so staff check
 * it, and the result says that.
 */
export async function submitLetter(form: LetterForm): Promise<LetterSubmitted> {
  const spam = await checkNotSpam(form);
  if (spam.drop) return { ok: true };
  if (spam.reason) return refused(spam.reason);

  if (
    !form.name ||
    !form.postcode ||
    !form.address ||
    !form.email ||
    !form.subject ||
    !form.letter ||
    isBlank(form.letter)
  ) {
    return refused("missing-fields");
  }
  if (nameWrong(form.name)) return refused("check-name");
  if (!looksLikeEmail(form.email)) return refused("invalid-email");
  if (isOurAddress(form.email)) return refused("our-address");
  // The version the form began with, or for a form that doesn't say, the latest. A campaign with none
  // published, one of pauseai.info's old ones or one staff haven't finished, takes no letters.
  const version =
    (form.campaignLetterId !== undefined && (await publishedVersion(form.campaign, form.campaignLetterId))) ||
    (await publishedLetter(form.campaign));
  if (!version) return refused("unknown-campaign");

  const found = await findMp(form.postcode);
  const mp = found.ok ? found.mp : undefined;
  if (!mp?.email) return refused("no-recipient");
  if (!mayWriteTo(mp)) return refused("test-mp-only");

  // The draft the form began with, rebuilt as it made it, and what the sender changed.
  const draft = toText(
    draftLetter(
      version.body,
      { mp, senderName: form.name, meets: await mpConditions(mp.id) },
      signatureAddress(form.address, form.postcode),
    ),
  );
  const letter = form.letter;
  const [{ secondSendAt }] = await query<{ secondSendAt: Date | null }>(
    'SELECT second_send_at AS "secondSendAt" FROM campaigns WHERE slug = $1',
    [form.campaign],
  );
  const secondSend: SecondSendState | null = offersSecondSend(secondSendAt?.toISOString(), now())
    ? form.secondSend
      ? "wanted"
      : "declined"
    : null;
  let id: number | undefined;
  try {
    id = await transaction(async (db) => {
      // Locks out a second request from the same address until this one is saved.
      await query("SELECT pg_advisory_xact_lock(hashtext(lower($1)))", [form.email], db);
      if (!mp.isTest) {
        const [{ count }] = await query<{ count: number }>(
          `SELECT count(*)::int AS count FROM letters_from_supporters s JOIN letters l ON l.id = s.id
             JOIN form_entries f ON f.id = s.entry_id JOIN politicians p ON p.id = l.notable_person_id
           WHERE f.email_lower = lower(trim($1)) AND s.campaign = $2 AND NOT p.is_test AND l.status <> 'not_sent'`,
          [form.email, form.campaign],
          db,
        );
        if (count > 0) return undefined;
      }
      const [{ id }] = await query<{ id: number }>(
        `INSERT INTO letters (kind, notable_person_id, status) VALUES ('supporter', $1, 'queued') RETURNING id::int AS id`,
        [mp.id],
        db,
      );
      const [entry] = await query<{ id: number }>(
        `INSERT INTO form_entries (form, name, email, address_first_line, postcode, contact_consent)
         VALUES ('email-your-mp', $1, $2, $3, $4, $5) RETURNING id::int AS id`,
        [form.name, form.email, form.address, form.postcode.toUpperCase(), form.consent],
        db,
      );
      const proxy = await supporterProxy(form.email, form.name, db);
      await politicianProxy(mp, db);
      await query(
        `INSERT INTO letters_from_supporters (id, entry_id, campaign, subject, proxy_id, letter, draft, draft_approximate,
           own_words, copy_state, campaign_letter_id, second_send)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'queued', $10, $11)`,
        [
          id,
          entry.id,
          form.campaign,
          form.subject,
          proxy.id,
          JSON.stringify(letter),
          draft,
          draftHash(draft) !== form.draftHash,
          ownWords(draft, toText(letter)),
          version.id,
          secondSend,
        ],
        db,
      );
      await linkSupporters(db);
      return id;
    });
  } catch (error) {
    problem(serverProblems.letterNotKept(), error);
    return refused("failed");
  }
  if (id === undefined) return refused("already-sent");
  const [{ entryId, writerKey }] = await query<{ entryId: number; writerKey: string }>(
    'SELECT entry_id::int AS "entryId", writer_key AS "writerKey" FROM letters_from_supporters WHERE id = $1',
    [id],
  );
  await sendBulkNotice(entryId, emailSettingsCopy.bulkNotice.where["email-your-mp"]);
  const sent = await sendLetter(id);
  return sent.sent ? { ok: true, writerKey } : { ok: true, writerKey, queued: sent.reason };
}
