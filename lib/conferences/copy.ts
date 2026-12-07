// The words of conferences that the server uses, as well as the staff
// pages: the notification of people waiting for staff to decide their
// place or bed. The staff pages' own are in
// app/(staff)/staff/_components/conferences/copy.ts.

export const conferenceCopy = {
  // The notification of people waiting for a place at a conference's events or a bed, in its email and its strip on
  // the conference's page: its title, after which the email's subject has how many, what clears it, and its link to
  // the review.
  waitingNotification: {
    title: (name: string) => `People waiting for approval to go to ${name}`,
    detail: "⁂ Approve or decline each person's place and accommodation.",
    action: "⁂ Decide places and accommodation",
  },
};
