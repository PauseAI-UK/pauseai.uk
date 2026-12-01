// The supporters' letters to politicians the letters inbox can send: queued,
// to a politician with an address that isn't blocked, as one that is waits
// for staff. The queue sends them oldest first (queue.server.ts), and the
// "letters-queue" health check asks how long the oldest has waited
// (lib/oversight/health.server.ts).

/** Each sendable letter's ID, as `l` a row of `letters`, for a query to order or narrow. */
export const SENDABLE = `SELECT l.id::int AS id FROM letters l JOIN letters_from_supporters s USING (id) JOIN notable_people n ON n.id = l.notable_person_id
     WHERE l.status = 'queued' AND n.email IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM email_blocks b WHERE b.address = lower(n.email))`;
