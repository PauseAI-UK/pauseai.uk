// What a provider says of a message after taking it, kept on its send
// (send_events): that it arrived, was read, failed, or bounced, for good or
// for now.

/** What a provider said of a message it took (send_events.kind). */
export const SEND_EVENTS = ["delivered", "read", "failed", "bounced", "soft-bounced"] as const;
export type SendEventKind = (typeof SEND_EVENTS)[number];
