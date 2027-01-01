// What a copy's provider said of it, as SQL: whether any of its sends has an
// event that meets a condition on `e`, the event (send_events). A copy sent
// again after a failure has a send for each time it went.

/** Whether copy `copy` (an alias of broadcast_messages) has, on any of its sends, an event `e` meeting `condition`. */
export function copyHasEvent(copy: string, condition: string): string {
  return `EXISTS (SELECT 1 FROM sends s JOIN send_events e ON e.send_id = s.id
    WHERE s.broadcast_message_id = ${copy}.id AND ${condition})`;
}

/**
 * A copy's history, as rows of at, kind and details, with `tier` and `ord`
 * to put those at one time in order: each time it went (its sends that went), what its provider said of
 * each (send_events), and what the person did (broadcast_message_events).
 */
export function copyHistory(copy: string): string {
  return `(SELECT s.at, 'sent' AS kind, '{}'::jsonb AS details, 0 AS tier, s.id AS ord FROM sends s
     WHERE s.broadcast_message_id = ${copy} AND s.outcome = 'sent'
   UNION ALL
   SELECT e.at, e.kind, e.details, 1, e.id FROM sends s JOIN send_events e ON e.send_id = s.id
     WHERE s.broadcast_message_id = ${copy}
   UNION ALL
   SELECT b.at, b.kind, b.details, 2, b.id FROM broadcast_message_events b WHERE b.message_id = ${copy})`;
}
