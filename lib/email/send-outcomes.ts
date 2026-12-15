/**
 * How a send went, as the send log keeps it (email_sends.outcome): sent;
 * refused by us, as the address is blocked or doesn't want it; or failed,
 * as what sends it wouldn't take it or couldn't be reached.
 */
export const SEND_OUTCOMES = ["sent", "refused", "failed"] as const;
export type SendOutcome = (typeof SEND_OUTCOMES)[number];
