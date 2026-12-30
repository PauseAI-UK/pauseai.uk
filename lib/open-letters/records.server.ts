import "server-only";
import { openLetterCopy as copy } from "@/lib/content/pauseai-uk/open-letters/copy";
import type { Email } from "@/lib/server/outside-services/postmark.server";
import { send } from "@/lib/email/sending.server";
import { refused } from "@/lib/form-result";
import { siteMailbox } from "@/lib/organisations";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import { randomId } from "@/lib/server/random-id.server";
import { currentSite } from "@/lib/site-url.server";
import { addFormEntry } from "@/lib/supporters/form-entries.server";
import { hashOf, sendBulkNotice } from "@/lib/supporters/preference-links.server";
import {
  checkSigning,
  SIGN_LINK_DAYS,
  signedWhere,
  signPath,
  type OpenLetter,
  type Signatures,
  type SigningAsked,
  type SigningDone,
  type SigningInput,
  type SigningRequest,
} from "./open-letters";

// Signing an open letter (docs/concepts/supporters.md, "Open letters"): the
// form keeps a request and emails its link, and the link's page turns the
// request into a signature, a form entry with its row of
// open_letter_signatures.

/** How many emails about signing an address is sent in a day, so the form can't be used to fill someone's inbox. */
export const EMAILS_A_DAY = 5;

/** Whether `email` has signed `letter`. */
async function hasSigned(letter: OpenLetter, email: string, db: Queryable): Promise<boolean> {
  const rows = await query(
    `SELECT 1 FROM open_letter_signatures s JOIN form_entries f ON f.id = s.entry_id
     WHERE f.form = $1 AND f.email_lower = $2`,
    [letter.form, email],
    db,
  );
  return rows.length > 0;
}

/** Keeps `request` until its link runs out: the link's token. */
async function keepRequest(letter: OpenLetter, request: SigningRequest): Promise<string> {
  const token = (
    await randomId(24, async () => {
      const [{ count }] = await query<{ count: number }>(
        "SELECT count(*)::int AS count FROM open_letter_requests WHERE email = $1",
        [request.email],
      );
      return `open letter ${letter.form} ${request.email} ${count}`;
    })
  ).toString("base64url");
  await query(
    `INSERT INTO open_letter_requests
       (token_hash, form, name, email, college, role, show_name, contact_consent, utm_source, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now() + make_interval(days => $10))`,
    [
      hashOf(token),
      letter.form,
      request.name,
      request.email,
      request.college,
      request.role,
      request.showName,
      request.consent,
      request.utmSource,
      SIGN_LINK_DAYS,
    ],
  );
  return token;
}

/** Sends the email with a link. Says whether it went, or may have. */
async function emailSigner(email: Email): Promise<boolean> {
  const result = await send(email, "open-letter-link");
  if (result.sent) return true;
  switch (result.why) {
    case "may-have-gone":
      return true;
    case "blocked":
    case "refused":
    case "later":
      return false;
  }
}

/**
 * Takes the form of `letter`, past the spam check: emails the
 * address a link to confirm with. One that has signed, or that has had
 * EMAILS_A_DAY and is sent nothing, gets the same answer, as whether
 * someone has signed is theirs to know.
 */
export async function askToSign(letter: OpenLetter, input: SigningInput): Promise<SigningAsked> {
  const checked = checkSigning(letter, input);
  if ("faults" in checked) return refused("invalid", { fields: checked.faults });
  const { request } = checked;
  const [{ sent }] = await query<{ sent: number }>(
    `SELECT count(*)::int AS sent FROM email_sends
     WHERE purpose = 'open-letter-link' AND address = $1 AND at > now() - interval '1 day'`,
    [request.email],
  );
  if (sent >= EMAILS_A_DAY) return { ok: true, sent: request.email };
  const site = await currentSite();
  const { organisation } = site;
  const { university } = letter;
  const link = site.url(signPath(letter, await keepRequest(letter, request))).toString();
  const went = await emailSigner({
    From: `${organisation.name} <${siteMailbox(organisation, "hello")}>`,
    To: request.email,
    Subject: copy.linkEmail.subject(university),
    TextBody: copy.linkEmail.body(university, link, SIGN_LINK_DAYS),
  });
  return went ? { ok: true, sent: request.email } : refused("not-sent");
}

/** Whether a link with `token` still works. */
export async function linkWorks(letter: OpenLetter, token: string): Promise<boolean> {
  const rows = await query(
    "SELECT 1 FROM open_letter_requests WHERE token_hash = $1 AND form = $2 AND expires_at > now()",
    [hashOf(token), letter.form],
  );
  return rows.length > 0;
}

/**
 * Signs `letter` with a link's token. The link goes on working until it runs
 * out, as a mail system may open it before the person does, but an address
 * signs once, however many links it was sent and however often they're opened.
 */
export async function sign(letter: OpenLetter, token: string): Promise<SigningDone> {
  const signed = await transaction(async (db) => {
    const [request] = await query<SigningRequest>(
      `SELECT name, email, college, role, show_name AS "showName", contact_consent AS consent, utm_source AS "utmSource"
       FROM open_letter_requests WHERE token_hash = $1 AND form = $2 AND expires_at > now()`,
      [hashOf(token), letter.form],
      db,
    );
    if (!request) return undefined;
    const { name, email, consent, utmSource } = request;
    // One at a time for an address, so that the second finds the first's signature.
    await query("SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))", [letter.form, email], db);
    if (await hasSigned(letter, email, db)) return { entryId: null };
    const entry = { name, email, consent, utmSource, phone: null, city: null, postcode: null };
    const entryId = await addFormEntry(letter.form, entry, [], db);
    await query(
      "INSERT INTO open_letter_signatures (entry_id, college, role, show_name) VALUES ($1, $2, $3, $4)",
      [entryId, request.college, request.role, request.showName],
      db,
    );
    return { entryId };
  });
  if (!signed) return refused("link-expired");
  if (signed.entryId) await sendBulkNotice(signed.entryId, signedWhere(letter));
  return { ok: true };
}

/** Who has signed `letter`. Those who didn't choose to be named are only counted. */
export async function signaturesOn(letter: OpenLetter): Promise<Signatures> {
  const [row] = await query<Signatures>(
    `SELECT count(*)::int AS count,
       coalesce(json_agg(json_build_object('number', number, 'name', name, 'college', college) ORDER BY number)
         FILTER (WHERE show_name), '[]') AS named
     FROM (SELECT row_number() OVER (ORDER BY f.id)::int AS number, f.name, s.college, s.show_name
           FROM open_letter_signatures s JOIN form_entries f ON f.id = s.entry_id WHERE f.form = $1) signed`,
    [letter.form],
  );
  return row;
}

/** A supporter's signature, for their page. */
export type SupporterSignature = Pick<SigningRequest, "college" | "role" | "showName"> & {
  form: OpenLetter["form"];
  at: Date;
};

/** Supporter `id`'s signatures on open letters, newest first. */
export async function signaturesOf(id: number): Promise<SupporterSignature[]> {
  return query<SupporterSignature>(
    `SELECT f.form, f.created_at AS at, s.college, s.role, s.show_name AS "showName"
     FROM supporter_links k JOIN open_letter_signatures s ON s.entry_id = k.form_entry_id
       JOIN form_entries f ON f.id = s.entry_id
     WHERE k.supporter_id = $1 ORDER BY f.created_at DESC, f.id DESC`,
    [id],
  );
}

/** Deletes the requests whose links have run out. Returns how many. */
export async function deleteExpiredRequests(): Promise<number> {
  return (await query("DELETE FROM open_letter_requests WHERE expires_at < now() RETURNING 1")).length;
}
