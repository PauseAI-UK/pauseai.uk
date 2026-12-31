import "server-only";
import { hasWay, TOPICS, type Topic } from "@/lib/supporters/contact-permissions";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import { recordOptOut, recordSourceResume } from "@/lib/supporters/opt-outs.server";
import type { ProviderOf } from "@/lib/providers";

// Stops given to a text provider, whichever way: a setting of its own, as
// WhatsApp's "Offers and announcements"; a reply asking to stop; or a text
// it refused as the person had stopped. A reply stops the topics the text
// it answers went under, the texts its stop line means (stopLine,
// lib/providers.ts); a setting is for the whole number, so it and a refusal
// stop every text: one opt-out of `all` by text, whatever topics texts go
// under now or later. Each is an opt-out, its source the provider, and
// stays ours, as every stop by text does (civicrm-updates.server.ts). A
// resume in the setting closes only the stops the setting made, leaving
// any other in force.

/** How a stop was given to a text provider. */
export type StopKind = "setting" | "reply" | "refused";

/** The topics a text goes under: every one. */
const TEXT_TOPICS = TOPICS.filter((topic) => hasWay(topic, "text"));

/**
 * The topics a reply to copy `copyId` stops, the copy's; null for any other
 * stop, or a copy that doesn't say what it went under, which stops every
 * text, to be safe.
 */
async function copyTopics(kind: StopKind, copyId: number | undefined, db?: Queryable): Promise<Topic[] | null> {
  if (kind !== "reply" || !copyId) return null;
  const [copy] = await query<{ topics: Topic[] }>("SELECT topics FROM broadcast_messages WHERE id = $1", [copyId], db);
  const its = TEXT_TOPICS.filter((topic) => copy!.topics.includes(topic));
  return its.length ? its : null;
}

/** The topics a stop given by `kind` stops, in words' order: every text's, where it stops them all. */
export async function stoppedTopics(kind: StopKind, copyId?: number, db?: Queryable): Promise<Topic[]> {
  return (await copyTopics(kind, copyId, db)) ?? TEXT_TOPICS;
}

/**
 * Records a stop of texts to `number`, given to `provider` by `kind`, `ref`
 * being the provider's ID for what said it, so the same stop told twice is kept once,
 * and `copyId` the copy it came from, if any, whose history then says
 * Stopped: a reply to a copy stops its topics; anything else, or a copy
 * that doesn't say its topics, every text (`all`), whatever topics a text
 * goes under now or later.
 * Says whether it was new.
 */
export async function recordTextStop(
  provider: ProviderOf<"text">,
  number: string,
  kind: StopKind,
  ref: string,
  at: Date,
  copyId?: number,
  db?: Queryable,
): Promise<boolean> {
  if (!db) return transaction((tx) => recordTextStop(provider, number, kind, ref, at, copyId, tx));
  const lists = (await copyTopics(kind, copyId, db)) ?? (["all"] as const);
  let recorded = false;
  for (const topic of lists) {
    const made = await recordOptOut(
      {
        address: number,
        list: topic,
        way: "text",
        source: provider,
        sourceRef: `${kind} ${ref} ${topic}`,
        unsubscribedAt: at,
        ...(copyId && { messageId: copyId }),
      },
      db,
    );
    recorded ||= made;
  }
  if (recorded && copyId) {
    await query(
      "INSERT INTO broadcast_message_events (message_id, kind, at) VALUES ($1, 'opted-out', $2)",
      [copyId, at],
      db,
    );
  }
  return recorded;
}

/**
 * Closes the stops `provider`'s setting made for `number`, as the person
 * turned it back on. Says whether any were open.
 */
export function recordTextResume(provider: ProviderOf<"text">, number: string, at: Date): Promise<boolean> {
  return recordSourceResume(number, provider, "setting ", at);
}
