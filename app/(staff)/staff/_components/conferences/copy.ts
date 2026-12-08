// Every word of the conferences' staff pages: the list of conferences, a
// conference's page, and its form. An event's words, which these pages
// share, are the events' own (../events/copy.ts).
import { count, plural } from "@/lib/content/plural";

export const conferencesCopy = {
  // The conferences page (/staff/outreach/conferences): every conference, and the button to make one.
  conferences: {
    title: "Conferences",
    intro: "Multiple events with accommodation",
    // What the page says with none.
    none: "No conferences yet.",
    // At a row's left, for one with no events, where the days they span would be.
    noEvents: "No events yet",
    // Under a conference's name: how many events it has, and how many nights it offers beds for; then, for one with
    // events, how many people are going to any of them, in the events' own words.
    // At a row's right, how it stands: how many have signed up, or once its last event has started, that it's over;
    // under that, those waiting for staff, a lozenge each, and those going to each event, named by when it starts,
    // folded behind how many that is.
    signedUp: (n: number) => `${count(n, "person", "people")} signed up`,
    over: (n: number) => `Over, ${count(n, "person", "people")} signed up`,
    placesToDecide: (n: number) => plural(n, "place to decide", "places to decide"),
    bedsToDecide: (n: number) => plural(n, "bed to decide", "beds to decide"),
    goingTo: (when: string) => `going ${when}`,
    made: (events: number, nights: number) =>
      `${count(events, "event", "events")} · ${nights > 0 ? count(nights, "night of accommodation", "nights of accommodation") : "no accommodation"}`,
  },
  // A conference's page (/staff/outreach/conferences/<id>): its nights, its events, and its sign-ups.
  conference: {
    // The button at its top right, to its form.
    edit: "Edit",
    // The last of its band's facts: a link to its page on the site, as a campaign's page has.
    publicPage: "Public page",
    seePublicPage: "See it",
    // At the band's right, each under its number: how many have signed up, how many wait for staff to decide a
    // place at an event, and how many wait for them to decide a bed.
    counts: {
      signedUp: "signed up",
      places: "places to decide",
      beds: "beds to decide",
    },
    // The band's facts: the days its events span, how many events it has, and the nights it offers beds for.
    when: "When",
    events: "Events",
    nights: "Accommodation",
    // Its nights: how many, then their dates, "5 nights: 4, 5, 6, 7, 8 Mar".
    nightsOffered: (nights: number, dates: string) => `${count(nights, "night", "nights")}: ${dates}`,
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
      // Over the column of where a request for a bed stands, under the group of columns headed Accommodation (bed).
      bedHeading: "⁂ Bed",
      // In the row of totals under the headings, at the left: how many sign-ups the totals count, on every page.
      all: (n: number) => `⁂ All ${count(n, "sign-up", "sign-ups")}`,
      nights: "Nights",
      // Under each night the conference offers, in the nights' heading, how many approved beds it needs, said in full
      // to a screen reader and on hover.
      bedsOn: (beds: number) => count(beds, "bed", "beds"),
      at: "Signed up",
      // In the download alone: the email and number they gave, and in a night's column, for a night they chose.
      email: "Email",
      phone: "Phone",
      chosen: "Yes",
      // In a fixture build alone: the last column, and in it, for an approved bed, the link to its nights form.
      dev: "Dev",
      devNights: "Nights form",
      // Where a request for a bed stands.
      beds: { waiting: "Waiting", approved: "Approved", declined: "Declined" },
      // In the nights' column, for someone whose bed is approved and who hasn't sent their nights.
      nightsNotSent: "Not sent yet",
      // For an event they ticked that Luma failed to register them for, which the Luma import tries again.
      notOnLumaYet: "Not on Luma yet",
      // For an event they ticked that Luma declined them for, or that the Luma import has stopped trying to register them for.
      notOnLuma: "Not on Luma",
      // The last column, and in it, for someone waiting for a place, the button to their review.
      approval: "Approval",
      review: "Decide",
    },
  },
  // A conference's approvals (/staff/outreach/conferences/<id>/review), its places and accommodation, one person at a time:
  // its title, where the person is in the queue, and when they asked; their card, each place they wait for with its
  // buttons, their bed, and their answers to the form, or that they registered on Luma without it; beside it what they've done
  // with us, as the supporters list counts it, or that they're new, and who's next. And what it says with nobody
  // waiting.
  review: {
    title: "Approvals",
    position: (at: number, of: number) => `${at} of ${of} waiting`,
    none: "Nobody is waiting for approval.",
    // For staff who don't see supporters, in place of the people.
    withheld: "Only staff who can see supporters can see who's waiting.",
    // The queue, at the left, or on a phone folded under where they are in it: its name, for a screen reader; and
    // under each name, what they ask for and when they applied.
    queue: "Everyone waiting",
    queueLine: (places: number, bed: boolean, when: string) =>
      `${[...(places > 0 ? [count(places, "place", "places")] : []), ...(bed ? ["a bed"] : [])].join(", ")} · applied ${when}`,
    // The arrows beside their name, for a screen reader.
    previous: (name: string) => `Previous: ${name}`,
    next: (name: string) => `Next: ${name}`,
    // Their band's facts: when they applied, then what they've done with us, as their supporter page says it. Their
    // address comes first, headed as in the sign-ups' download (conference.signups.email).
    applied: "Applied",
    events: "Events",
    letters: "Letters to MPs",
    member: "Member",
    yes: "Yes",
    notes: "Notes from staff",
    // What they ask for, a row each: the event, with under it that it's a place there and when it starts; their bed,
    // with under it that they choose its nights once it's approved. The card's title, and the list's name.
    requestsTitle: "What they ask for",
    place: (when: string) => `A place at the event · ${when}`,
    decide: { approved: "Approve", declined: "Decline" },
    bed: "Accommodation",
    bedLine: "They choose their nights once it's approved",
    // Under it instead, for a conference with no nights form for the email approving it to link to, and why Approve
    // was refused for one.
    noForm: "This conference has no nights form yet, so its accommodation can't be approved",
    // The card under their answers, of the big events to come that aren't this conference's (tagged Big events on Luma), such
    // as a march: its title, and beside each event, for someone not registered for it, in place of their status.
    bigEventsTitle: "Are they signed up to future big events?",
    notRegistered: "Not registered",
    // The card of their answers to the form, under what they ask for, titled as the form's part of questions about
    // them is; what it says when the form asked them nothing but what everyone answers the same; or, for someone who
    // registered on Luma alone, that there are none.
    answersTitle: "Getting to know you",
    noAnswers: "The form didn't ask them extra questions.",
    onLumaOnly: "Registered on Luma without the sign-up form, so we didn't ask them the questions.",
    // Why Approve or Decline didn't go through.
    refused: {
      gone: "Someone already decided this place since the page loaded.",
      luma: "Luma gave an error when we marked the approval. Try again in a minute.",
    },
    bedGone: "Someone already decided this accommodation since the page loaded.",
    // At the top of the review once staff have decided something, by the person's name: what, and who has emailed
    // them about it.
    decided: {
      place: {
        approved: (name: string) => `${name}'s place is approved. Luma has emailed them to say so.`,
        declined: (name: string) => `${name}'s place is declined. Luma has emailed them to say so.`,
      },
      bed: {
        approved: (name: string) =>
          `${name}'s accommodation is approved. We've emailed them the form to choose their nights.`,
        declined: (name: string) => `${name}'s accommodation is declined. We've emailed them to say so.`,
      },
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
    // What's under the box of a new one's slug, its Public URL, which the name suggests until staff type their own.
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
