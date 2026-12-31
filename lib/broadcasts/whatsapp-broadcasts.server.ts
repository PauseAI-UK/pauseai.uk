import "server-only";
import type { Purpose } from "@/lib/email/purposes";
import type { ChannelResult } from "@/lib/letters/channels.server";
import { checkMailingDoc, fieldsIn, type MailingDoc, type MailingRecipientValues } from "@/lib/mailings/doc";
import { query } from "@/lib/server/db.server";
import type { TemplateSend } from "@/lib/server/outside-services/whatsapp.server";
import { currentSite, type Site } from "@/lib/site-url.server";
import type { TextPlace } from "./text-parts";
import { pictureAddress } from "./text-pictures.server";
import { templateParams } from "./whatsapp-texts.server";
import type { WrittenBroadcast } from "./written.server";

// A broadcast's texts as WhatsApp sends them: each person gets its
// template, or its second version's, for someone who meets that version's
// condition, filled in with their fields, and with its place or picture,
// where its top has one. A template goes only once WhatsApp has approved it.

/** Sends a template, filled in, to a number, as copy `copyId`, or none for a test (COPY_PROVIDERS' WhatsApp). */
export type SendTemplate = (
  to: string,
  template: TemplateSend,
  purpose: Purpose,
  copyId: number | null,
) => Promise<ChannelResult>;

/** A copy of a text, as its provider sends it: its ID, the number it goes to, and the conditions its reader meets. */
export type TextCopy = { id: number; address: string; meets: readonly string[] };

/**
 * A broadcast's texts, ready to send: the merge fields the words a copy's
 * reader gets have, which the sending fills in for them, links to write to
 * their MP among them; and each copy's send, with those fields' values.
 */
export type TextCopies = {
  fieldsOf(copy: Pick<TextCopy, "meets">): string[];
  send(copy: TextCopy, values: MailingRecipientValues): Promise<ChannelResult>;
};

/** A version of a text as it's sent: its words, its template's name, and its top. */
type Version = {
  body: MailingDoc;
  name: string | null;
  header: string | null;
  place: TextPlace | null;
  pictureId: string | null;
};

/** A version filled in for one person, as WhatsApp takes it. */
function templateOf(site: Site, version: Version, values: MailingRecipientValues): TemplateSend {
  return {
    name: version.name!,
    params: templateParams(version.body, values),
    ...(version.header === "location" && version.place && { place: version.place }),
    ...(version.header === "image" && version.pictureId && { picture: pictureAddress(site, version.pictureId) }),
  };
}

/**
 * Broadcast `broadcastId`'s texts, each copy its version's template, by
 * `send`; "not-ready" where a template of its isn't approved now, as
 * WhatsApp paused or disabled it, which stops the broadcast.
 */
export async function whatsAppCopies(broadcastId: number, send: SendTemplate): Promise<TextCopies | "not-ready"> {
  const rows = await query<Omit<Version, "body"> & { condition: string | null; status: string; body: unknown }>(
    `SELECT NULL AS condition, coalesce(d.meta_name, d.name) AS name, d.status, d.body, h.place, d.header,
       h.picture_id AS "pictureId", 1 AS place_in_order
     FROM mailings m JOIN whatsapp_templates t ON t.id = m.template_id
       JOIN whatsapp_template_variants d ON d.id = t.default_variant_id
       LEFT JOIN broadcast_headers h ON h.mailing_id = m.id AND h.variant = 'default'
     WHERE m.id = $1
     UNION ALL
     SELECT t.condition, coalesce(c.meta_name, c.name), c.status, c.body, h.place, c.header, h.picture_id, 2
     FROM mailings m JOIN whatsapp_templates t ON t.id = m.template_id
       JOIN whatsapp_template_variants c ON c.id = t.conditional_variant_id
       LEFT JOIN broadcast_headers h ON h.mailing_id = m.id AND h.variant = 'conditional'
     WHERE m.id = $1
     ORDER BY place_in_order`,
    [broadcastId],
  );
  if (!rows.length || rows.some((row) => row.status !== "approved")) return "not-ready";
  // Its fields are each template's, as WhatsApp has them.
  const [own, other] = rows.map((row) => ({ ...row, body: checkMailingDoc(row.body)! }));
  const versionFor = (copy: Pick<TextCopy, "meets">) =>
    other && copy.meets.includes(rows[1].condition!) ? other : own;
  return {
    fieldsOf: (copy) => fieldsIn(versionFor(copy).body),
    send: async (copy, values) =>
      send(copy.address, templateOf(await currentSite(), versionFor(copy), values), "broadcast", copy.id),
  };
}

/**
 * Sends a test of a written broadcast to `to`, with `values`, its fields
 * filled in: the version someone who meets those conditions would get, as
 * the sending chooses it (whatsAppCopies), by `send`; nothing where that
 * version's template isn't approved, or WhatsApp can't send now (`ready`).
 */
export async function whatsAppTest(
  broadcast: WrittenBroadcast,
  values: MailingRecipientValues,
  to: string,
  ready: () => Promise<boolean>,
  send: SendTemplate,
): Promise<ChannelResult | undefined> {
  const version = broadcast.textVersion;
  const theirs = version && values.meets.includes(version.condition) ? version : broadcast;
  if (theirs.variant?.status !== "approved") return undefined;
  if (!(await ready())) return undefined;
  const template = theirs.variant;
  const sent = {
    body: template.body,
    name: template.metaName ?? template.name,
    header: theirs.header,
    place: theirs.place,
    pictureId: theirs.pictureId,
  };
  return send(to, templateOf(await currentSite(), sent, values), "mailing-test", null);
}
