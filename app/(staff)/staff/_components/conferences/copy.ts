// Every word of the conferences' staff pages: the list of conferences, a
// conference's page, and its form. An event's words, which these pages
// share, are the events' own (../events/copy.ts).
import { count } from "@/lib/content/plural";

export const conferencesCopy = {
  // The conferences page (/staff/conferences): every conference, and the button to make one.
  conferences: {
    title: "⁂ Conferences",
    intro: "⁂ Groups of Luma events that people sign up for together",
    // Over the list, how many there are; and what it says with none.
    total: (n: number) => `⁂ ${count(n, "conference", "conferences")}`,
    none: "⁂ No conferences yet.",
    // The table's headings: the days its events span, its name, and how many events it has.
    columns: { when: "⁂ When", name: "⁂ Conference", events: "⁂ Events" },
    // In the When column of one with no events.
    noEvents: "⁂ No events yet",
  },
  // A conference's page (/staff/conferences/<slug>): its nights, and its events with how many are going to each.
  conference: {
    // The button at its top right, to its form.
    edit: "⁂ Edit",
    // The band's facts: the days its events span, how many events it has, and the nights it offers beds for.
    when: "⁂ When",
    events: "⁂ Events",
    nights: "⁂ Nights with beds",
    noNights: "⁂ No beds offered",
    // The card of its events, and what it says with none.
    eventsTitle: "⁂ Events",
    noEvents: "⁂ This conference has no events yet. Edit it to add some.",
  },
  // A conference's form, adding one or editing one. The new one's title is the conferences page's button to it, too.
  conferenceForm: {
    newTitle: "⁂ New conference",
    editTitle: (name: string) => `⁂ Edit the conference “${name}”`,
    name: "⁂ Name",
    nameExample: "⁂ PauseCon 2027",
    // The slug of a new one, which the name suggests until staff type their own, and what's under its box.
    slug: "⁂ Identifier",
    slugHint: "⁂ This appears in the conference's web addresses. It can't be changed later.",
    // The tick boxes of our events still to come on Luma, and what's there with none.
    events: "⁂ Luma events",
    noEvents: "⁂ There are no events to come on Luma.",
    // Under the events: what to set on Luma by hand for each, as the site can't.
    reminders:
      "⁂ Turn off Luma's automatic reminders for each event, or someone coming to them all gets two for every one. On the event's Luma page, open Blasts, then System Messages, then Event Reminders.",
    // The tick boxes of nights, from the night before the first event to the night of the last; and what's there
    // before any event is ticked.
    nights: "⁂ Nights people can ask for a bed",
    nightsHint: "⁂ Tick none if the conference offers no beds.",
    nightsNeedEvents: "⁂ Tick the events first.",
    save: "⁂ Save conference",
    refusals: {
      "no-name": "⁂ Give the conference a name.",
      "bad-slug": "⁂ Use only lower-case letters, numbers and hyphens in the identifier.",
      "slug-taken": "⁂ Another conference has this identifier already.",
      gone: "⁂ This conference has been deleted.",
    },
  },
};
