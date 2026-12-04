// Every word of the conferences' staff pages: the list of conferences, a
// conference's page, and its form. An event's words, which these pages
// share, are the events' own (../events/copy.ts).
import { count } from "@/lib/content/plural";

export const conferencesCopy = {
  // The conferences page (/staff/conferences): every conference, and the button to make one.
  conferences: {
    title: "Conferences",
    intro: "Multiple events with accommodation",
    // What the page says with none.
    none: "No conferences yet.",
    // At a row's left, for one with no events, where the days they span would be.
    noEvents: "No events yet",
    // Under a conference's name: how many events it has, and how many nights it offers beds for; then, for one with
    // events, how many people are going to any of them, in the events' own words.
    made: (events: number, nights: number) =>
      `${count(events, "event", "events")} · ${nights > 0 ? count(nights, "night of accommodation", "nights of accommodation") : "no accommodation"}`,
  },
  // A conference's page (/staff/conferences/<slug>): its nights, its events, and its sign-ups.
  conference: {
    // The button at its top right, to its form.
    edit: "Edit",
    // At the band's right, each under its number: how many have signed up, how many wait for staff to decide a
    // place at an event, and how many wait for them to decide a bed, each of those in two rows.
    counts: {
      signedUp: "signed up",
      places: "awaiting approval\nfor an event",
      beds: "awaiting approval\nfor accommodation",
    },
    // The band's facts: the days its events span, how many events it has, and the nights it offers beds for.
    when: "When",
    events: "Events",
    nights: "Accommodation",
    noNights: "None",
    // The card of its events, and what it says with none.
    eventsTitle: "Events",
    noEvents: "This conference has no events yet. Edit it to add some.",
    // The card of its sign-ups, for staff who see supporters: everyone who has sent its form, and what it says with
    // none. Its columns, between the name and a column for each event: whether they asked for a bed and where that
    // stands, the nights they chose, and when they signed up.
    signups: {
      title: "Sign-ups",
      // Over the table, how many there are.
      count: (n: number) => count(n, "sign-up", "sign-ups"),
      none: "Nobody has signed up yet.",
      bed: "Accommodation",
      nights: "Nights",
      at: "Signed up",
      // Where a request for a bed stands.
      beds: { waiting: "Waiting", approved: "Approved", declined: "Declined" },
      // In the nights' column, for someone whose bed is approved and who hasn't sent their nights.
      nightsNotSent: "Not sent yet",
      // For an event they ticked that Luma didn't take them for.
      notOnLuma: "Not on Luma",
      // In the last column, for someone waiting for a place: the button to their review.
      review: "⁂ Review",
    },
    // For staff who see supporters, while anyone waits for a place: the strip at the top saying how many, and its
    // button to the review of places.
    waiting: {
      title: (people: number) => `⁂ ${count(people, "person is", "people are")} waiting for a place`,
      detail: "⁂ Approve or decline each person's place, one at a time.",
      review: "⁂ Review",
    },
  },
  // The review of a conference's places (/staff/conferences/<slug>/review), one person at a time: its title, where
  // the person is in the queue, and when they asked; their card, each place they wait for with its buttons, their
  // bed, and their answers to the form, or that they registered on Luma without it; beside it what they've done
  // with us, as the supporters list counts it, or that they're new, and who's next. And what it says with nobody
  // waiting.
  review: {
    title: "⁂ Decide places",
    position: (at: number, of: number) => `⁂ ${at} of ${of} waiting`,
    asked: (when: string) => `⁂ Asked ${when}`,
    none: "⁂ Nobody is waiting for a place.",
    place: (event: string) => `⁂ A place at ${event}`,
    decide: { approved: "⁂ Approve", declined: "⁂ Decline" },
    bed: "⁂ Accommodation",
    // Beside a bed's buttons, which can't be pressed yet.
    bedLater: "⁂ Coming later",
    onLumaOnly: "⁂ Registered on Luma without the sign-up form, so there are no answers.",
    history: "⁂ What they've done with us",
    newToUs: "⁂ New to us",
    supporterPage: "⁂ Their supporter page",
    next: "⁂ Next",
    // Why Approve or Decline didn't go through.
    refused: {
      gone: "⁂ Someone has decided this place since the page loaded.",
      luma: "⁂ Luma didn't take the decision. Try again in a minute.",
    },
  },
  // The card of a supporter's sign-ups to conferences, on their page: its title. Its tables' headings are the
  // conference's own sign-ups' (conference.signups).
  supporter: {
    title: "Conferences",
  },
  // A conference's form, adding one or editing one. The new one's title is the conferences page's button to it, too.
  conferenceForm: {
    newTitle: "New conference",
    editTitle: (name: string) => `Edit the conference “${name}”`,
    name: "Name",
    nameExample: "Pausetonbury 2027",
    // The slug of a new one, which the name suggests until staff type their own, and what's under its box.
    slug: "Identifier",
    slugHint: "This is used in the conference's web address. It can't be changed later.",
    // The tick boxes of our events still to come on Luma, and what's there with none.
    events: "Luma events",
    noEvents: "There are no future events on Luma.",
    // Under the events: what to set on Luma by hand for each, as the site can't.
    reminders:
      "Luma reminds each guest a day before every event and again an hour before, so someone coming to all of these gets lots of mail. To send your own reminders instead, turn Luma's reminders off in each event. On the event's Luma page, open Blasts, then System Messages, then Event Reminders.",
    // The tick boxes of nights, from the night before the first event to the night of the last; and what's there
    // before any event is ticked.
    nights: "Nights people can ask for a bed",
    nightsHint: "Choose none if there's no accommodation.",
    nightsNeedEvents: "Choose the events first.",
    save: "Save conference",
    refusals: {
      "no-name": "Give the conference a name.",
      "bad-slug": "Use only lower-case letters, numbers and hyphens in the identifier.",
      "slug-taken": "Another conference has this identifier already.",
      gone: "This conference has been deleted.",
    },
  },
};
