import type { FoundBy } from "./block-filters";

// What a message the site sends can be for, by email or text, each once,
// with what the rest of the site needs to know of it. Every list of purposes is made from this one: the type, the
// emails that go whatever lists someone is on (lib/email/email.server.ts),
// what kind each counts as among the blocked addresses
// (lib/oversight/blocks.server.ts), and the sends erasing a supporter deletes
// (lib/erasure/erase.server.ts). The database's CHECK on
// sends.purpose is compared with it (netlify/database/check-constraints.test.ts),
// and each has a name for staff in lib/email/copy.ts.

type Facts = {
  /**
   * Whether it goes even to an address with "Do not email": what the person
   * just asked for, or that is about something they did, such as a login
   * link, their letter's copy, or their MP's reply to it, which to them is
   * mail from their MP that we pass on; and email to staff. Any other is
   * refused for such an address.
   */
  transactional: boolean;
  /** What kind of email it counts as, in the blocked addresses' filter of what found an address out. */
  foundBy: Exclude<FoundBy, "unrecorded" | "held" | "mailbox">;
  /**
   * Whether erasing a supporter deletes its sends to their addresses, and
   * to them as a broadcast's copy. The sends of their letters are erased
   * with the letter (lib/erasure/erase.server.ts).
   */
  erasedByAddress: boolean;
};

export const PURPOSES = {
  letter: { transactional: true, foundBy: "letter", erasedByAddress: false },
  "letter-copy": { transactional: true, foundBy: "letter", erasedByAddress: false },
  relay: { transactional: true, foundBy: "letter", erasedByAddress: false },
  "supporter-notice": { transactional: true, foundBy: "letter", erasedByAddress: false },
  "office-notice": { transactional: true, foundBy: "letter", erasedByAddress: false },
  "forwarded-reply": { transactional: true, foundBy: "letter", erasedByAddress: false },
  "staff-login": { transactional: true, foundBy: "other", erasedByAddress: false },
  "staff-alert": { transactional: true, foundBy: "other", erasedByAddress: false },
  "staff-report": { transactional: true, foundBy: "other", erasedByAddress: false },
  mailing: { transactional: false, foundBy: "mailing", erasedByAddress: false },
  "mailing-test": { transactional: true, foundBy: "mailing", erasedByAddress: false },
  broadcast: { transactional: false, foundBy: "broadcast", erasedByAddress: true },
  "preferences-link": { transactional: true, foundBy: "other", erasedByAddress: true },
  "bulk-notice": { transactional: true, foundBy: "other", erasedByAddress: true },
  // About the conference they signed up for.
  "conference-notice": { transactional: true, foundBy: "other", erasedByAddress: true },
  // The link that signs an open letter, or that the address has signed it.
  "open-letter-link": { transactional: true, foundBy: "other", erasedByAddress: true },
  // An answer to what the person wrote to us.
  "broadcast-answer": { transactional: true, foundBy: "broadcast", erasedByAddress: true },
  "mailing-answer": { transactional: true, foundBy: "mailing", erasedByAddress: false },
  // Our message to someone in the WhatsApp waiting room. Its sends go with the waiting room's messages.
  "waiting-room": { transactional: true, foundBy: "other", erasedByAddress: false },
} as const satisfies Record<string, Facts>;

/** What a message is for. Each has its own way of handling an email's bounce (delivery-problems.server.ts). */
export type Purpose = keyof typeof PURPOSES;

/** Every purpose with `fact` true. */
export function purposesWhere(fact: "transactional" | "erasedByAddress"): Purpose[] {
  return (Object.keys(PURPOSES) as Purpose[]).filter((purpose) => PURPOSES[purpose][fact]);
}
