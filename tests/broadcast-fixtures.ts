import { query } from "@/lib/server/db.server";
import { sql } from "@/tests/build";
import { addRow } from "@/tests/database";
import { getWrittenBroadcast } from "@/lib/broadcasts/written.server";
import { supporterAudience } from "@/lib/broadcasts/recipients.server";
import { refreshSupportersList } from "@/lib/supporters/facts.server";
import { linkSupporters } from "@/lib/supporters/records.server";
import { phoneNumber } from "@/lib/phone";

// Supporters for the tests of broadcasts: each a Luma guest of one event, so
// following the calendar says yes to emails about it, and a number given says
// yes to its texts.

export const EVENT_WORDS = {
  type: "doc" as const,
  content: [
    {
      type: "paragraph" as const,
      content: [
        { type: "text" as const, text: "Hi " },
        { type: "field" as const, attrs: { field: "firstName" } },
        { type: "text" as const, text: ", see you there." },
      ],
    },
  ],
};

/**
 * A supporter who follows the calendar, by their Luma ID, with a number as
 * they typed it, which is kept in international format as Luma's import
 * keeps it; returns their ID.
 */
export async function addFollower(
  id: string,
  email: string,
  name: string,
  more: { phone?: string; postcode?: string; addressFirstLine?: string } = {},
): Promise<number> {
  await addRow("luma_people", { user_id: id, email, name, contact_since: "2026-09-01T00:00:00Z" });
  await query(
    `INSERT INTO luma_events (id, name, url, start_at, access, location, latitude, longitude)
     VALUES ('evt-1', 'evt-1', 'evt-1', '2026-10-01T18:00:00Z', 'manage', '{"city": "Manchester"}', 53.48, -2.24) ON CONFLICT DO NOTHING`,
  );
  await addRow("luma_guests", {
    id: `gst-${id}`,
    event_id: "evt-1",
    user_id: id,
    registered_at: "2026-09-20T10:00:00Z",
    phone: more.phone ? phoneNumber(more.phone) : null,
    postcode: more.postcode ?? null,
    address_first_line: more.addressFirstLine ?? null,
  });
  await linkSupporters();
  await refreshSupportersList();
  const [{ supporter }] = await query<{ supporter: number }>(
    "SELECT supporter_id::int AS supporter FROM supporter_links WHERE luma_user_id = $1",
    [id],
  );
  return supporter;
}

/** What a variant made for a test may say of itself: its state, who made it, why it was rejected, and its words, header kind and buttons. */
type VariantMore = {
  status?: string;
  createdBy?: string | null;
  reason?: string;
  body?: object;
  header?: "location" | "image" | null;
  buttons?: { text: string; url?: string }[];
};

/** A template variant in `status`, with these words, or the event's; returns its ID. */
export async function addVariant(name: string, more: VariantMore = {}): Promise<number> {
  const status = more.status ?? "approved";
  const { id } = await addRow("whatsapp_template_variants", {
    name,
    body: more.body ?? EVENT_WORDS,
    status,
    created_by: more.createdBy === undefined ? "jo@pauseai.uk" : more.createdBy,
    approved_at: status === "approved" ? "2026-10-01T10:00:00Z" : null,
    rejected_at: status === "rejected" ? "2026-10-02T10:00:00Z" : null,
    rejected_reason: status === "rejected" ? (more.reason ?? "INVALID_FORMAT") : null,
    stopped_at: status === "paused" || status === "disabled" ? sql("now()") : null,
    header: more.header ?? null,
    buttons: more.buttons ?? [],
  });
  return id;
}

/**
 * A template of one variant, in `status`, with these words; or of two,
 * with `conditional`'s for those who meet `condition`. Returns its ID.
 */
export async function addTemplate(
  name: string,
  more: VariantMore & { condition?: string; conditional?: VariantMore } = {},
): Promise<number> {
  const { condition, conditional, ...first } = more;
  const one = await addVariant(name, first);
  const other = conditional ? await addVariant(`${name}, for some`, conditional) : null;
  const { id } = await addRow("whatsapp_templates", {
    name,
    condition: other ? condition : null,
    default_variant_id: one,
    conditional_variant_id: other,
    created_by: more.createdBy === undefined ? "jo@pauseai.uk" : more.createdBy,
  });
  return id;
}

/** The variants template `id` has: its default one's ID, and its conditional one's, if it has one. */
export async function variantsOf(id: number): Promise<{ first: number; second: number | null }> {
  const [row] = await query<{ first: number; second: number | null }>(
    `SELECT default_variant_id::int AS first, conditional_variant_id::int AS second FROM whatsapp_templates WHERE id = $1`,
    [id],
  );
  return row;
}

/**
 * Sets scheduled broadcast `id` going, `state`, with a message to each
 * recipient its filters find, not yet sent, as sending will make them.
 */
export async function startSending(id: number, state: "sending" | "sent" = "sending"): Promise<void> {
  const broadcast = (await getWrittenBroadcast(id))!;
  for (const r of (await supporterAudience(broadcast.filter, broadcast)).recipients) {
    await addRow("broadcast_messages", {
      mailing_id: id,
      supporter_id: r.id,
      address: r.address,
      status: "scheduled",
      merge_values: { name: r.name, place: r.place, values: r.values, meets: r.meets },
    });
  }
  await query("UPDATE mailings SET state = $2 WHERE id = $1", [id, state]);
}
