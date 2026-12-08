import { query } from "@/lib/server/db.server";
import { sql } from "@/tests/build";
import { addRow, importFromLuma } from "@/tests/database";
import { lumaContact, lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import { flowLuma, type FlowLumaEvent, type FlowLumaGuest } from "@/lib/server/fixtures/flow-luma";
import { getWrittenBroadcast } from "@/lib/broadcasts/written.server";
import { supporterAudience } from "@/lib/broadcasts/recipients.server";

// Supporters for the tests of broadcasts: each a guest of one event on Luma,
// evt-1 in Manchester, and a contact of the calendar, so following it says
// yes to emails about it, and a number given says yes to its texts.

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

/** evt-1, the followers' event, as on the test's calendar so far: with no guests before the first follower. */
export function followersEvent(): FlowLumaEvent {
  return (
    flowLuma().events.find((event) => event.id === "evt-1") ??
    lumaEvent(
      "evt-1",
      "evt-1",
      "2026-10-01T18:00:00Z",
      { city: "Manchester" },
      {
        url: "https://luma.com/evt-1",
        coordinate: { latitude: 53.48, longitude: -2.24 },
      },
    )
  );
}

/** Someone for addFollowers: their Luma ID, address and name, and what more they gave. */
type Follower = {
  id: string;
  email: string;
  name: string;
  phone?: string;
  postcode?: string;
  addressFirstLine?: string;
  follows?: boolean;
};

/**
 * Supporters who follow the calendar, by their Luma IDs, from one run of
 * the Luma import: each a guest of evt-1, with a number as they typed it,
 * and a postcode and first line of an address as they answered evt-1's
 * questions; a guest who never followed it where `follows` is false.
 * Returns their supporters' IDs, in order.
 */
export async function addFollowers(people: Follower[]): Promise<number[]> {
  const event = followersEvent();
  const guests = people.map((one): FlowLumaGuest => {
    const answers = [
      ...(one.postcode ? [{ label: "What's your postcode?", answer: one.postcode }] : []),
      ...(one.addressFirstLine ? [{ label: "First line of your address", answer: one.addressFirstLine }] : []),
    ];
    return {
      ...lumaGuest("evt-1", { name: one.name, email: one.email, user: one.id }, "2026-09-20T10:00:00Z"),
      ...(one.phone ? { phone_number: one.phone } : {}),
      registration_answers: answers,
    };
  });
  await importFromLuma({
    events: [{ ...event, guests: [...event.guests, ...guests] }],
    contacts: people
      .filter((one) => one.follows !== false)
      .map((one) => lumaContact({ name: one.name, email: one.email, user: one.id }, "2026-09-01T00:00:00Z")),
  });
  const links = await query<{ user: string; supporter: number }>(
    "SELECT luma_user_id AS user, supporter_id::int AS supporter FROM supporter_links WHERE luma_user_id = ANY($1::text[])",
    [people.map((one) => one.id)],
  );
  return people.map((one) => links.find((link) => link.user === one.id)!.supporter);
}

/** One supporter who follows the calendar, as addFollowers makes them; their supporter's ID. */
export async function addFollower(
  id: string,
  email: string,
  name: string,
  more: Omit<Follower, "id" | "email" | "name"> = {},
): Promise<number> {
  const [supporter] = await addFollowers([{ id, email, name, ...more }]);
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
