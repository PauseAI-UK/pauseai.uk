import "server-only";
import { broadcastSenderOf } from "@/lib/organisations";
import { currentOrganisation } from "@/lib/server/organisation.server";

// Making a broadcast's draft from the supporters list, and changing who
// it's for: apart from writing, scheduling and sending it
// (./drafts.server.ts), so that the list, which starts a broadcast and
// keeps its filter, doesn't reach what sends.
import { byChannel, FIRST_PROVIDER } from "@/lib/providers";
import type { Params } from "@/lib/list-params";
import { logChange } from "@/lib/server/audit.server";
import { query, transaction } from "@/lib/server/db.server";
import { watch } from "@/lib/notifications/watchers.server";
import { storedFilter } from "@/lib/stored-filters";
import { consentLeftOut, type Topic } from "@/lib/supporters/contact-permissions";
import { SUPPORTERS_LIST } from "@/lib/supporters/supporters-list";
import { broadcastTerms, TEXT_SENDER_NAME, toGoing, type BroadcastChannel, type BroadcastTerms } from "./broadcasts";
import { channelSends, textSenderNumber } from "./providers.server";
import { getWrittenBroadcast } from "./written.server";

/** A broadcast's topics, as `mailings` keeps them: its first, and the others; an event message has none. */
export const topicColumns = (terms: BroadcastTerms): [Topic | null, Topic[]] => [
  terms.topics[0] ?? null,
  terms.topics.slice(1),
];

/**
 * Who a new broadcast appears from: for an email the address we write
 * from; for a text our WhatsApp number, or none where WhatsApp doesn't send.
 */
export const senderOf = (channel: BroadcastChannel): Promise<{ sentFrom: string; fromName: string }> =>
  byChannel(channel, {
    email: async () => {
      const { email, name } = broadcastSenderOf(await currentOrganisation());
      return { sentFrom: email, fromName: name };
    },
    text: async () => ({ sentFrom: (await textSenderNumber()) ?? "", fromName: TEXT_SENDER_NAME }),
  })();

/** The supporters list's `params` as an event message keeps them: without any consent answered yes, as it's under none. */
const withoutConsent = (params: Params): Params => ({ ...params, contact: consentLeftOut(params.contact) });

/**
 * Makes a draft to those the supporters list's `params` find, by `by`, its
 * channel and topics from their Consent filter; or, with `going` a channel,
 * an event message by it, to those of them going to their Event filter's
 * events. Returns its ID; undefined with no Consent filter answered yes
 * and no `going`, or on a channel the organisation can't send by, as texts
 * where it has no text sender (channelSends()).
 */
export async function createBroadcastDraft(
  by: string,
  params: Params,
  going?: BroadcastChannel,
): Promise<number | undefined> {
  const filter = storedFilter(SUPPORTERS_LIST, going ? withoutConsent(params) : params);
  const terms = going ? { channel: going, topics: [] } : broadcastTerms(filter.params.contact);
  if (!terms || !(await channelSends(terms.channel))) return undefined;
  const { sentFrom, fromName } = await senderOf(terms.channel);
  const provider = FIRST_PROVIDER[terms.channel];
  return transaction(async (db) => {
    const [{ id }] = await query<{ id: number }>(
      `INSERT INTO mailings (title, audience, channel, topic, also_topics, filter, body, created_by, sent_from, from_name, state,
         provider, to_going)
       VALUES ('', 'supporters', $1, $2, $8, $3, $4, $5, $6, $7, 'draft', $9, $10) RETURNING id::int AS id`,
      [
        terms.channel,
        topicColumns(terms)[0],
        JSON.stringify(filter),
        JSON.stringify({ type: "doc", content: [] }),
        by,
        sentFrom,
        fromName,
        topicColumns(terms)[1],
        provider,
        toGoing(terms),
      ],
      db,
    );
    await logChange(by, "create broadcast", { id, ...terms }, db);
    await watch({ mailing: id }, by, "created", db);
    return id;
  });
}

/**
 * Keeps who a draft goes to: the list's `params`, while their Consent filter
 * still says its channel and topics, as they're fixed; for an event message,
 * while it says none. Says whether it did.
 */
export async function changeBroadcastFilter(id: number, params: Params): Promise<boolean> {
  const broadcast = await getWrittenBroadcast(id);
  if (broadcast?.state !== "draft") return false;
  const filter = storedFilter(SUPPORTERS_LIST, params);
  const terms = broadcastTerms(filter.params.contact);
  if (toGoing(broadcast) ? terms : !sameTerms(terms, broadcast)) return false;
  await query("UPDATE mailings SET filter = $2, version = version + 1, updated_at = now() WHERE id = $1", [
    id,
    JSON.stringify(filter),
  ]);
  return true;
}

/** Whether a filter's terms are the broadcast's own. */
export function sameTerms(terms: BroadcastTerms | undefined, broadcast: BroadcastTerms): boolean {
  return terms?.channel === broadcast.channel && terms.topics.join() === broadcast.topics.join();
}
