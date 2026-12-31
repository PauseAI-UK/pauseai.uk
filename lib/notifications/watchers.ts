/** What started someone watching a broadcast, mailing, campaign or conference, as `watchers.why` keeps it. */
export type WatchReason =
  "created" | "submitted" | "scheduled" | "answered" | "published" | "decided" | "pressed watch";

/** What can be watched: a broadcast or mailing by its ID, a campaign by its slug, or a conference by its ID. */
export type Watched = { mailing: number } | { campaign: string } | { conference: number };

/**
 * Where a page's Watch goes: on a draft, which has no band, at the right of
 * the trail above its title; on anything else, at its band's top right.
 */
export function watchPlace<Watch>(draft: boolean, watch: Watch): { trail?: Watch; band?: Watch } {
  return draft ? { trail: watch } : { band: watch };
}
