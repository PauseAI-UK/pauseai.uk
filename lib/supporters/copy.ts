// The words of supporters that the server or pure code uses, as well as the
// staff pages: the supporters list, its filters and a supporter's page, with
// their consents and history, and the problems their contact preferences
// report. The staff pages' own are in app/(staff)/staff/_components/supporters/copy.ts.
import type { AddingList, List, Reason, Send, Topic, Way } from "./contact-permissions";
import { formOf, formWords, type RegisteringStatus } from "./forms";
import type { SupporterActivity, SupporterPlaceName, SupporterSource } from "./supporters";
import { count, plural } from "@/lib/content/plural";
import { defineProblems } from "@/lib/problems";
import type { NearTakes } from "@/lib/organisations";

/** What puts someone on Volunteering, by any way. */
const VOLUNTEERED = ["Offered to volunteer or lead when joining"];

export const supportersCopy = {
  // The supporters list (/staff/supporters/people) and a supporter's page.
  supporters: {
    title: "Supporters",
    // Under the title.
    intro: "Everyone who has signed up or taken part",
    none: "Nobody found.",
    // Over the list: how many there are.
    total: (total: number) => count(total, "supporter", "supporters"),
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
    noName: "(no name)",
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
    // In a download, each list they're on and the ways it reaches them, as the Consent column's lozenges say.
    subscriptions: {
      listBy: (list: string, ways: string[]) => `${list} by ${ways.join(", ").toLowerCase()}`,
    },
    // Where a supporter came from: one of our forms, by its name (./forms.ts), Luma or CiviCRM.
    sources: { luma: "Luma", ...formWords("name"), civicrm: "Member" } satisfies Record<SupporterSource, string>,
    // A supporter's page: one box of what we know, then the history.
    detail: {
      emails: "Email",
      phone: "Phone",
      // By a number no topic lets us use.
      unusable: "Don't use",
      postcode: "Postcode",
      addressFirstLine: "First line of address",
      city: "City",
      /**
       * What they chose on the join form, as CiviCRM says it. Partial, as "keep_informed" and "none" say nothing
       * more, so a joining's history line has no words after it for them.
       */
      intents: {
        volunteer: "wants to volunteer",
        lead: "wants to lead",
        act_now: "wants to act now",
      } as Partial<Record<string, string>>,
      // From when we first saw them to their last activity.
      active: "Active",
      // The box under the band: a row per topic and address, saying whether we'd contact them about it, and why.
      listsTitle: "Can we contact them?",
      // Folded at the foot of the page, after the history, a table: every value each source record gave, as it gave it.
      everythingTitle: "Everything we hold",
      held: {
        columns: { when: "When", what: "What", value: "Value", from: "From" },
        name: "Name",
        point: "Point",
      },
      permissions: {
        // By the way, so the answer says how.
        answers: {
          email: { yes: "Can email", no: "Can't email" },
          text: { yes: "Can text", no: "Can't text" },
          call: { yes: "Can call", no: "Can't call" },
        } satisfies Record<Way, Record<Send, string>>,
        // By the address or number, so a screen reader says what it is.
        email: "Email",
        phone: "Phone",
        why: "details",
        // The short reason under the answer, with when, where it came from in the words of `sources` below, and its
        // topic. CiviCRM gives no dates, so its are when we saw it, which is "by" then. A block's are what blocked
        // it (blockedBecause), so it has none here.
        reasons: {
          // A yes on one of our forms, in the form's own words (./forms.ts): "Agreed on…" is for a source the
          // forms don't list.
          asked: (when: string, source: string, _topic?: Topic, from?: string | null) =>
            formOf(from)?.yes(when) ?? `Agreed on ${source}, ${when}`,
          member: (when: string) => `A member in CiviCRM, since ${when}`,
          subscribed: (when: string) => `On volunteer list in CiviCRM, ${when}`,
          following: (when: string) => `Follows the Luma calendar, since ${when}`,
          "gave-number": (when: string, source: string) => `Gave it on ${source} for texts about events, ${when}`,
          "gave-email": (when: string, source: string) => `Gave it on ${source}, ${when}`,
          // From CiviCRM, a number given when joining; from the preferences page, volunteering chosen there.
          volunteered: (when: string, source: string) =>
            source === "CiviCRM"
              ? `Gave it when joining as a volunteer or lead, ${when}`
              : `Chose volunteering on ${source}, ${when}`,
          chose: (when: string) => `Chose it in their contact preferences, ${when}`,
          blocked: null,
          "do-not-email": (when: string, source: string) =>
            source === "CiviCRM" ? `“Do not email” in CiviCRM, ${when}` : `No email at all, via ${source}, ${when}`,
          "no-bulk-email": (when: string, source: string) =>
            source === "CiviCRM" ? `“No bulk emails” in CiviCRM, ${when}` : `No bulk email, via ${source}, ${when}`,
          "do-not-sms": (when: string) => `“Do not SMS” is set in CiviCRM, by ${when}`,
          "do-not-phone": (when: string) => `“Do not phone” is set in CiviCRM, by ${when}`,
          unsubscribed: (when: string, source: string) => `Unsubscribed via ${source}, ${when}`,
          declined: (when: string, source: string) => `Left the box unticked on ${source}, ${when}`,
          "not-volunteer": (when: string) => `Gave it when joining, not as a volunteer, ${when}`,
          "not-following": () => "Not a follower of the Luma calendar",
          left: (when: string, source: string) => `No longer shared with us by ${source}, ${when}`,
        } satisfies Record<
          Reason,
          ((when: string, source: string, topic?: Topic, from?: string | null) => string) | null
        >,
        // Where an answer came from, by its source: a form, Luma, its webhook or its list of the calendar's
        // contacts, CiviCRM, or how they opted out. Partial, as an answer may have no source, or one not here,
        // which otherSource names.
        sources: {
          ...formWords("from"),
          luma: "Luma",
          "luma-webhook": "Luma",
          "luma-contacts": "Luma",
          civicrm: "CiviCRM",
          link: "the link in our email",
          "list-unsubscribe": "their mail app's Unsubscribe button",
          "postmark-complaint": "marking our email as spam",
          reply: "staff, from their reply to our email",
          staff: "telling staff",
          preferences: "our contact preferences page",
          "civicrm-check": "PauseAI Global's records",
          whatsapp: "stopping our texts in WhatsApp",
        } as Partial<Record<string, string>>,
        otherSource: "their newest form",
        // Behind a list's "?", on a supporter's page, in the Consent filter's menus and beside a broadcast's list: the
        // list, who it's for, then what put them on it, by each way, as each reaches different people. Where a
        // supporter's page shows a list by ways whose "Who's on it" differ, each has its own, under whoIsOnBy.
        topicTitle: (list: string) => list,
        whoIsOn: "Who's on it",
        whoIsOnBy: {
          email: "Who's on it by email",
          text: "Who's on it by text",
          call: "Who's on it by call",
        } satisfies Record<Way, string>,
        details: {
          updates: {
            about: "Everyone who wants to hear from PauseAI UK.",
            on: {
              email: ["Joined PauseAI in the UK", "Emailed their MP", "Signed up on paper"],
              text: ["Joined PauseAI in the UK", "Signed up on paper", "Joined our WhatsApp (if imported)"],
              call: [],
            },
          },
          "updates-luma": {
            about: "Everyone on Updates, plus everyone on our Luma calendar.",
            on: { email: [], text: [], call: [] },
          },
          "updates-events": {
            about: "Everyone who wants to hear from us.",
            on: {
              email: ["Signed up for the march", "In a bulk upload", "Follows our Luma calendar"],
              text: ["Signed up for the march"],
              call: [],
            },
          },
          volunteering: {
            about: "Everyone who offered to help.",
            on: { email: VOLUNTEERED, text: VOLUNTEERED, call: VOLUNTEERED },
          },
        } satisfies Record<List, { about: string; on: Record<Way, string[]> }>,
        // Where a person's lists are shown, a list that adds to another is only where it reaches them and that one
        // doesn't, so it's named and explained for that.
        adding: {
          "updates-luma": {
            name: "Updates + Luma",
            about: "On our Luma calendar, but not a member or similar. Only Updates + Luma go to them.",
            on: { email: [], text: [], call: [] },
          },
        } satisfies Record<AddingList, { name: string; about: string; on: Record<Way, string[]> }>,
        // The last of a broadcast's lists, which is under no consent: an event message goes to it. Its name, and
        // behind its "?", what it means.
        going: {
          name: "Going to events",
          about:
            "Practical messages about specific events. Includes people who haven't agreed to our other emails or texts.",
          on: ["Registered for the event on Luma"],
        },
        // The "?" beside one list where a broadcast's is chosen, which opens what it means.
        listHelp: (name: string) => `What ${name} means`,
        // In place of the rows, when no list has an answer for them: we hold no address or number of theirs; or we
        // do, but nothing they've done is a yes or a no to any list.
        none: {
          noAddress: "No. We have no email address or phone number for them.",
          noAnswer: "No. They haven't said we can.",
        },
        // The last row: whether Luma's own emails go to each address that has joined our Luma calendar. Its name,
        // which "Unsubscribe them" offers too; what its "?" says; and the lozenge for an address on it now, or off.
        luma: {
          name: "Luma messages",
          // A paragraph each.
          about: [
            "Invitations and blasts that we send using Luma to people on our Luma calendar. Can be via email or text, depending on Luma settings.",
          ],
          on: "On calendar",
          off: "Off calendar",
        },
        // Why a blocked address is a no, under each of its topics: what blocked it, then the link to the list.
        // Partial, as a block's cause not here says nothing.
        blockedBecause: {
          hard: (when: string) => `An email to it bounced, ${when}`,
          complaint: (when: string) => `They marked an email as spam, ${when}`,
          hold: (when: string) => `On hold in CiviCRM, ${when}`,
        } as Partial<Record<string, (when: string) => string>>,
        seeBlocked: "See bounced emails",
        // Under the consents: staff record an opt-out the person told them of some way the site doesn't hear, what
        // of, and how they said it. Nothing staff record can opt someone back in.
        recordOptOut: {
          open: "Unsubscribe them",
          what: "What they opted out of",
          choose: "Choose…",
          bulk: "Every bulk email",
          how: "How they told us",
          howPlaceholder: "e.g. “at a stall”, “by phone”",
          global: "Email opt-outs go to PauseAI Global and Luma too. Only the supporter can opt back in.",
          record: "Record opt-out",
          cancel: "Cancel",
          already: "They were already opted out of that.",
          // Why an opt-out wasn't recorded.
          refused: {
            // Under how they told us, when it's only spaces.
            blank: "Say how they told us.",
            // At the top of the page, when the supporter was erased or merged after the page loaded.
            gone: "This supporter is no longer here, so nothing was recorded.",
          },
        },
      },
      activityTitle: "History",
      // Where they are, and what it's from: their postcode, a city they gave, or an event's place.
      place: "Place",
      placeFrom: {
        postcode: (given: string, postalCode: string) => `from their ${postalCode}, ${given}`,
        city: () => "from the city they gave",
        event: (given: string) => `from where ${given} was`,
      } satisfies Record<SupporterPlaceName["basis"], (given: string, postalCode: string) => string>,
      // In the band at the top: their MP, linked to their page, how they first came, under when they were active,
      // and how many events they registered for and letters they wrote, each linked to its table.
      theirMp: "Their MP",
      // Under when they were active, how they first came, by the source of their first record.
      firstCame: {
        civicrm: "first came by joining PauseAI",
        luma: "first came through Luma",
        ...formWords("firstCame"),
      } satisfies Record<SupporterSource, string>,
      eventsCounted: (n: number) => plural(n, "event", "events"),
      lettersCounted: (n: number) => plural(n, "letter to an MP", "letters to MPs"),
      broadcastsCounted: (n: number) => plural(n, "broadcast", "broadcasts"),
      notesCounted: (n: number) => plural(n, "note", "notes"),
      // Beside the box of what we hold: the events they registered for, and their letters, a table each.
      eventsTitle: "Events",
      noEvents: "No events.",
      lettersTitle: "Letters to MPs",
      noLetters: "No letters.",
      columns: {
        // The Events table's: when they registered or became host, their part in it, which event, and when it is.
        eventDate: "Event date",
        event: "Event",
        status: "Role",
        joined: "Joined",
        to: "To",
        campaign: "Campaign",
        letter: "Status",
        sent: "Sent",
      },
      // A registration that went through, where the status says nothing more.
      registered: "Registered",
      // In the Events table's status column, for an event they hosted.
      host: "Host",
      // Between the MP a letter went to, or who answered it, and its campaign.
      about: "about",
      noActivity: "Nothing yet.",
      kinds: {
        "luma-contact": "Became a contact of the Luma calendar",
        "luma-registered": "Registered for",
        "luma-hosted": "Became host for",
        letter: "Wrote to",
        "letter-replied": "Letter replied to by",
        "form-entry": "Filled in",
        "whatsapp-joined": "In the WhatsApp group",
        "member-joined": "Joined PauseAI",
        "member-left": "Left PauseAI UK",
        "opted-out": "Unsubscribed from",
        resubscribed: "Subscribed again to",
      } satisfies Record<SupporterActivity["kind"], string>,
      // After an opt-out staff recorded, in the history: who, and how the person told them, or that it was their reply.
      toldStaff: (by: string, how: string) => `recorded by ${by}: “${how}”`,
      // Before "their reply", which links to it.
      fromReply: (by: string) => `recorded by ${by}, from `,
      theirReply: "their reply",
      // After an opt-out from one of our broadcasts, in the history: a link to the email and what came of it.
      theEmail: "the email",
      // After a form entry's form: the link they came by, and what Luma said if the form adds people to an event.
      cameFrom: (source: string) => `came by “${source}”`,
      luma: {
        added: "added to Luma",
        skipped: "Luma skipped them",
        "not-configured": "not sent to Luma",
        failed: "Luma failed",
      } satisfies Record<RegisteringStatus, string>,
      // What Luma said of a march's sign-up, with the march's city.
      lumaFor: (said: string, city: string) => `${said} for ${city}`,
      // A registration's status, shown only when it isn't approved. Partial, as an approved one says nothing more,
      // which `registered` stands for where a cell needs words.
      statuses: {
        pending_approval: "awaiting approval",
        waitlist: "waitlisted",
        declined: "declined",
      } as Partial<Record<string, string>>,
    },
  },
};

// What went wrong without stopping the work (lib/problems.ts), each on a job's run, so on its page and in the email.
export const supporterProblems = defineProblems("supporters", {
  // On the Luma import's run: someone turned off events by email, or every bulk email, on the contact preferences
  // page or an email's unsubscribe link, Luma didn't take them off the calendar then, and the full pass over its
  // contacts, which still lists them, failed to as well. Luma goes on emailing them.
  lumaRemoveFailed:
    "Someone opted out of Luma messages but is still on our Luma calendar, so Luma will keep messaging them",
  // On the Luma import's run: looking up where supporters are failed when postcodes.io did partway. The next run
  // carries on.
  placesFailed: "Postcodes.io failed: the next run carries on.",
  // On the CiviCRM import's run: sending our opt-outs to CiviCRM failed, or it didn't answer some, or said some
  // were wrong, which follow, as CiviCRM named them. Each is tried again next hour, but a wrong one needs a
  // developer.
  civicrmUpdatesFailed: "Couldn't send opt-outs to CiviCRM. They'll go next hour",
  civicrmUpdatesUnanswered: (p: { count: number }) =>
    `${plural(p.count, "opt-out", "opt-outs")} got no answer from CiviCRM. They'll go again next hour`,
  civicrmUpdatesInvalid: (p: { count: number }) =>
    `CiviCRM rejected ${plural(p.count, "opt-out", "opt-outs")}. A developer needs to look at them:`,
});
