// Who a mailing is to (mailings.audience): politicians, as a mailing is, or
// supporters, as a broadcast is. The CHECK lists the same, and
// netlify/database/check-constraints.test.ts compares the two.

export const MAILING_AUDIENCES = ["politicians", "supporters"] as const;
export type MailingAudience = (typeof MAILING_AUDIENCES)[number];
