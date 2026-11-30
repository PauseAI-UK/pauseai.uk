/** What started someone watching a broadcast, mailing or campaign, as `watchers.why` keeps it. */
export type WatchReason = "created" | "submitted" | "scheduled" | "answered" | "published" | "pressed watch";

/** What can be watched: a broadcast or mailing by its ID, or a campaign by its slug. */
export type Watched = { mailing: number } | { campaign: string };
