// The words of conferences that the server uses, as well as the staff
// pages: the notification of people waiting for staff to decide their
// place. The staff pages' own are in
// app/(staff)/staff/_components/conferences/copy.ts.
import { count } from "@/lib/content/plural";

export const conferenceCopy = {
  // The notification of people waiting for a place at a conference's events, in its email and the sidebar's count:
  // its title, what clears it, and its link to the conference's page.
  waitingNotification: {
    title: (name: string, people: number) => `⁂ ${count(people, "person", "people")} waiting at ${name}`,
    detail: "⁂ Approve or decline each person's place.",
    action: "⁂ See who's waiting",
  },
};
