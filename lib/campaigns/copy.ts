// The words of campaigns that the server uses, as well as the staff pages:
// the notification of a campaign's replies waiting for staff. The staff
// pages' own are in app/(staff)/staff/_components/campaigns/copy.ts.

export const campaignsCopy = {
  // The notification of politicians' replies to a campaign's letters waiting for staff, on the campaigns page and
  // in its email: its title, what clears it, and its link to the campaign's replies to check.
  replyNotification: {
    title: (title: string) => `Check "${title}" replies`,
    detail: "Record each MP's answer to the ask, or say there's nothing to do.",
    action: "See replies",
  },
};
