// A copy `c` of a broadcast's email that's delayed, as SQL: where the page
// says how each copy stands (COPY_STATE in pages.server.ts), and where
// stopping one all sent but for those gives up on them (stopBroadcast).
import { SILENT_MINUTES } from "./days";
import { providersWhere, sqlList } from "@/lib/providers";

/** Its mailing's provider is one of those for which `fact` holds (PROVIDERS). */
const byProviderWhere = (fact: Parameters<typeof providersWhere>[0]) =>
  `EXISTS (SELECT 1 FROM mailings g WHERE g.id = c.mailing_id AND g.provider IN (${sqlList(providersWhere(fact))}))`;

// Its provider soft-bounced it and is trying again, and says whether it arrives (softBounceResolves). A delay
// notice from a provider that never says, Gmail, is only history: the copy may have arrived since.
export const SOFT_BOUNCED = `(EXISTS (SELECT 1 FROM broadcast_message_events e WHERE e.message_id = c.id AND e.kind = 'soft-bounced')
  AND ${byProviderWhere((provider) => provider.softBounceResolves)})`;

// Its provider took it SILENT_MINUTES ago or more and has said nothing of it since: no delivery, bounce, soft bounce
// or complaint, from one that would have (delayedWhenSilent).
const SILENT = `c.sent_at <= now() - make_interval(mins => ${SILENT_MINUTES})
  AND ${byProviderWhere((provider) => provider.delayedWhenSilent)}
  AND NOT EXISTS (SELECT 1 FROM broadcast_message_events e WHERE e.message_id = c.id AND e.kind <> 'sent')`;

/** Sent, and not there yet, as its provider is still trying it (a soft bounce) or has said nothing of it (SILENT). */
export const DELAYED = `c.status = 'sent' AND (${SOFT_BOUNCED} OR (${SILENT}))`;
