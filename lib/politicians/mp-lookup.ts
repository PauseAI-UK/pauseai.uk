// An MP as the Email your MP form finds them, by the postcode of the
// person writing, and what the lookup answers.
import type { AskStatuses } from "@/lib/asks/asks";
import type { FormResult } from "@/lib/form-result";
import type { Place } from "@/lib/site-events";

/** An MP as the form sees them. */
export type Mp = {
  name: string;
  /** "Ms Dummy", or built from the name when Parliament has none. */
  salutation: string;
  constituency: string;
  /** null when Parliament lists no email for them. */
  email: string | null;
  /** Their address bounced, so letters can't reach them: the lookup then gives no email. */
  unreachable?: boolean;
};

/**
 * What /api/email-your-mp/lookup answers: the MP for a postcode, what
 * they've done for each campaign, the conditions they meet that a
 * campaign's letter has parts for, and where the postcode is, if known; or
 * why there's none.
 */
export type MpLookup = FormResult<
  "postcode-required" | "not-found" | "no-constituency" | "no-mp" | "failed",
  { mp: Mp; statuses: AskStatuses; meets: string[]; place: Place | null }
>;
