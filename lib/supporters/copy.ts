// The supporters list's words that its filters, which are pure code, use as
// well as the staff pages. The staff pages' own, a supporter's page among
// them, are in app/(staff)/staff/_components/supporters/copy.ts, those most
// code reads in ./shared-copy.ts, and the problems in ./problems-copy.ts.
import type { List, Way } from "./contact-permissions";
import type { NearTakes } from "@/lib/organisations";

export const supportersCopy = {
  // The supporters list (/staff/supporters/people).
  supporters: {
    filters: {
      search: "Name, email or phone",
      // The date filters: when they were first seen, last registered for an event, and opted out of any consent.
      first: "First seen",
      registered: "Registered for an event",
      unsubscribed: "Opted out",
      // Whether we have a phone number, or an email, for them.
      // The Near filter: a postcode or a town, and how far from it.
      near: "Near",
      // As the organisation's country calls a postal code, with what else the filter takes.
      nearPlaceholder: (postalCode: string, takes: NearTakes) =>
        `${postalCode[0].toUpperCase()}${postalCode.slice(1)} ${{ "code or town": "or town", "code or city": "or city" }[takes]}`,
      miles: (n: number) => `${n} miles`,
      // The MP filter's choice before anything's typed: those whose postcode finds an MP in office.
      anyMp: "Has any MP",
      // The MP filter's chip leaving out those with any MP: "MP: none".
      noMp: "none",
      // In the Near chip, when what was typed couldn't be placed.
      notFound: (text: string) => `${text} (not found)`,
      failed: (text: string) => `${text} (couldn't look it up)`,
      // The Event filter's choices: an event and its day.
      event: "Event",
      // The Campaign filter, and its second half: whether they wrote in it.
      campaign: "Campaign",
      wrote: { "": "Wrote", no: "Didn't write" } satisfies Record<"" | "no", string>,
      // The other filters are named after their columns.
      // The Consent filter: its lists under their way's heading; each way's chip named for it, before the lists it
      // finds or "not" and those it leaves out. Broadcasts name the list they go to the same way.
      lists: {
        updates: "Updates",
        "updates-luma": "Updates + Luma",
        "updates-events": "Updates",
        volunteering: "Volunteering",
      } satisfies Record<List, string>,
      ways: { email: "Email", text: "Text", call: "Call" } satisfies Record<Way, string>,
      wayChips: {
        email: "Email consent",
        text: "Text consent",
        call: "Call consent",
      } satisfies Record<Way, string>,
    },
    columns: {
      name: "Name",
      email: "Email",
      phone: "Phone",
      place: "Place",
      badges: "Activities",
      subscriptions: "Consent",
      // With the Consent filter: why each answer it finds is what it is.
      consentReason: "Consent reason",
      firstSeen: "First sign-up",
      lastActive: "Last activity",
      events: "Events",
      letters: "Letters to MP",
      // How many broadcasts each was sent a copy of, as their page's card of them lists them.
      broadcasts: "Broadcasts",
      // How many notes staff have written on each.
      notes: "Notes",
      // Added by the Event filter: how their registration for the event stands, each event named when there are several.
      registrations: "At the event",
      mp: "MP",
      // Added by the Campaign filter: when they first wrote in the campaign.
      wrote: "Wrote",
    },
    // The badges: the sources a supporter is in, and what they did there.
    badges: {
      lumaContact: "Luma contact",
      registered: "Luma events",
      letter: "Wrote to MP",
      member: "Member",
      march: "March sign-up",
      marchNearby: "Wants a march nearby",
      paper: "Paper sign-up",
      whatsapp: "WhatsApp group",
    },
  },
};
