// The kinds of Email your MP campaign, and what each kind means. Each
// campaign's row says its kind (campaigns.kind), and nothing else does: no
// code compares a kind, asks who made a campaign or looks its slug up in the
// code to tell one kind from another, but asks its kind's entry here
// (tests/checks/campaign-kinds.test.ts).

/** What a kind of campaign is. */
type CampaignKindFacts = {
  /** It has a page on the site, /campaigns/<slug>, with the form for writing to an MP. */
  sitePage: boolean;
  /** Staff write and publish its letter (campaign_letters), rather than it being an old form's, kept in the code. */
  letterByStaff: boolean;
  /** Staff can change its title and ask, and delete it while it has no letters. */
  editable: boolean;
  /**
   * It's in the order the site moves people on in, from a campaign their MP
   * has done to the first they haven't, with its words for that in the code.
   */
  movesOn: boolean;
  /** Its letter goes with the code's attachments, which the form shows. */
  attachments: boolean;
};

/**
 * Each kind of campaign:
 * - `pauseai-info`, the old ones from pauseai.info, kept so their letters
 *   count, each with where its letter was read and no page here;
 * - `code`, those the code names (lib/content/pauseai-uk/email-your-mp.ts),
 *   with their pages, attachments and move-on words there, and their title
 *   and ask in their row;
 * - `staff`, those staff made on the staff site, each its title over the
 *   form.
 */
export const CAMPAIGN_KINDS = {
  "pauseai-info": { sitePage: false, letterByStaff: false, editable: false, movesOn: false, attachments: false },
  code: { sitePage: true, letterByStaff: true, editable: false, movesOn: true, attachments: true },
  staff: { sitePage: true, letterByStaff: true, editable: true, movesOn: false, attachments: false },
} as const satisfies Record<string, CampaignKindFacts>;

export type CampaignKind = keyof typeof CAMPAIGN_KINDS;

/** The kind a campaign staff make on the staff site is. */
export const MADE_BY_STAFF: CampaignKind = "staff";

/** The kinds that have `fact`, as a query asks for them: `kind = ANY($1)`. */
export function kindsWith(fact: keyof CampaignKindFacts): CampaignKind[] {
  return (Object.keys(CAMPAIGN_KINDS) as CampaignKind[]).filter((kind) => CAMPAIGN_KINDS[kind][fact]);
}

/** Whether a campaign of `kind` has `fact`. */
export function kindHas(kind: CampaignKind, fact: keyof CampaignKindFacts): boolean {
  return CAMPAIGN_KINDS[kind][fact];
}
