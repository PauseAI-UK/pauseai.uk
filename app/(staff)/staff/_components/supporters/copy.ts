// Every word of supporters that only the staff pages show: a supporter's
// page, with their consents and history, importing paper sign-ups, the
// bounced emails page and the dev links to a supporter's contact
// preferences, with those the list's filters and the server use too
// (lib/supporters/copy.ts, lib/supporters/shared-copy.ts).
import { supportersCopy as wordsTheServerUses } from "@/lib/supporters/copy";
import { NO_NAME, PAST_IMPORTS, registrationWords, SOURCE_NAMES } from "@/lib/supporters/shared-copy";
import { count, plural } from "@/lib/content/plural";
import type { AddingList, Channel, List, Reason, Send, Topic, Way } from "@/lib/supporters/contact-permissions";
import type { OptOutList } from "@/lib/supporters/opt-out-lists";
import { formOf, formWords, type RegisteringStatus } from "@/lib/supporters/forms";
import type { SupporterActivity, SupporterPlaceName, SupporterSource } from "@/lib/supporters/supporters";
import type { SignupField, SignupRowProblem, SignupRowWarning } from "@/lib/supporters/signup-csv";

/** What puts someone on Volunteering, by any way. */
const VOLUNTEERED = ["Offered to volunteer or lead when joining"];

/** The supporters list (/staff/supporters/people) and a supporter's page. */
const supporters = {
  ...wordsTheServerUses.supporters,
  title: "Supporters",
  // Under the title.
  intro: "Everyone who has signed up or taken part",
  none: "Nobody found.",
  // Over the list: how many there are.
  total: (total: number) => count(total, "supporter", "supporters"),
  noName: NO_NAME,
  sources: SOURCE_NAMES,
  // In a download, each list they're on and the ways it reaches them, as the Consent column's lozenges say.
  subscriptions: {
    listBy: (list: string, ways: string[]) => `${list} by ${ways.join(", ").toLowerCase()}`,
  },
  // A supporter's page: one box of what we know, then the history.
  detail: {
    ...registrationWords,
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
  },
};

const { lists } = supporters.filters;
const { luma, adding, recordOptOut } = supporters.detail.permissions;

/** What holds back a row of someone erased, by their number or by their email. */
const forgotten = "Asked to be forgotten";

export const supportersCopy = {
  supporters,
  // What an opt-out is from, by the channel of its address or number, as a supporter's history and the menu of
  // "Unsubscribe them" name it. Events by email is Luma's own messages, as opting out takes them off our Luma
  // calendar; by text, our texts to a number only Updates + Luma reaches. Every bulk email is by email alone. All,
  // by email, is "Do not email"; by a number, every text or every call, which the history can't tell apart.
  optOutLists: {
    newsletter: { email: lists.updates, phone: lists.updates },
    events: { email: luma.name, phone: adding["updates-luma"].name },
    volunteering: { email: lists.volunteering, phone: lists.volunteering },
    bulk: { email: recordOptOut.bulk, phone: recordOptOut.bulk },
    all: { email: "Do not email (PauseAI Global)", phone: "Every text or call" },
  } satisfies Record<OptOutList, Record<Channel, string>>,
  // At the foot of a supporter's consents in a fixture build: a button per address that opens their contact preferences.
  devPreferences: {
    title: "Dev: links in our emails to them",
    // An address's contact preferences, as the email with a link to them opens them.
    preferences: (address: string) => `Contact preferences: ${address}`,
    // The unsubscribe page of the latest broadcast email of theirs under these topics.
    unsubscribe: (topics: string) => `Unsubscribe page: their latest ${topics} email`,
    // The same, for an email too old for the page to show more than its button.
    oldUnsubscribe: "Unsubscribe page: an email over 30 days old",
  },
  // Uploading a CSV of paper sign-ups (/staff/supporters/import-sign-ups).
  signupUpload: {
    title: "Import sign-ups",
    intro: "Import people from a spreadsheet",
    // At the top, what the file is of, a button each, with an icon; with the same icon, each past import's kind.
    kind: {
      label: "Where they signed up",
      paper: "Paper sign-ups",
      whatsapp: "WhatsApp community",
      bulk: "Bulk upload",
      // Under each button's name, what that kind of file is.
      about: {
        paper: "Forms from canvasing, which you've already photographed, OCRd into a spreadsheet, and checked.",
        whatsapp:
          "Exports of people in WhatsApp groups, just name and phone number, already converted to a spreadsheet.",
        bulk: "Email addresses from another sign-up list, with names and places if it has them. Only used for email.",
      },
    },
    steps: { file: "Choose a file", check: "What will happen" },
    drop: {
      title: "Drop a CSV file here",
      or: "or click to choose one",
      label: "CSV file",
      another: "Choose a different file",
      read: (rows: number, columns: number) => `${rows} rows, ${columns} columns.`,
      tooBig: "This file is over 4 MB. Choose a smaller one.",
      notCsv: (name: string) => `${name} isn't a CSV file. Save it as CSV from your spreadsheet and try again.`,
    },
    refused: {
      empty: "This file is empty.",
      missing: (fields: string, headings: string) => `This file has no ${fields} column. Its columns are: ${headings}.`,
      clash: (field: string, headings: string) =>
        `More than one column could be ${field}: ${headings}. Remove or rename one and try again.`,
      badChoice: "The event or column you chose can't be used any more. Go back and choose again.",
    },
    help: {
      title: "What the file needs",
      short: {
        // Paper forms' and a bulk upload's, with the columns each can take as the organisation names them: "Name, Phone,
        // Postcode and Town"; and for paper forms, which can sign people up for an event, a column for it.
        forms: (optional: string, event: boolean) => [
          "Fix any mistakes before you upload it",
          "One row per person, with column names in the first row",
          "Email column (required)",
          `${optional} columns (optional)`,
          ...(event ? ["A yes/no column for an event (optional)"] : []),
          "Other columns are ignored",
        ],
        whatsapp: [
          "The group's members, exported by an admin",
          "One row per person, with column names in the first row",
          "Phone column (required), with country codes",
          "Name and Town columns (optional)",
          "Other columns are ignored",
        ],
      },
      more: "All column names and values",
      less: "Hide column names and values",
      intro: "Columns can be in any order, and capitals, spaces and punctuation in their names don't matter.",
      columns: { field: "Column", names: "Names it accepts", values: "Values" },
      fields: {
        name: { label: "Name", values: "Full name" },
        email: { label: "Email", values: "Email address" },
        phone: { label: "Phone", values: "Any format" },
        town: { label: "Town", values: "Town or city" },
      } satisfies Record<Exclude<SignupField, "postcode" | "state">, { label: string; values: string }>,
      // What a postal code's column holds, by the organisation's country. Its label is the country's name for one.
      postcodeValues: {
        GB: "Full postcode, or just the first half (such as SE15). Partial is less good as can't find MP with it.",
        US: "A five-digit ZIP code, or ZIP+4. Tolerant of missing leading zeros.",
      },
      // What a column for the town's region holds, where a country finds a town with one. The column is named
      // as the country names a region.
      stateValues: "A US state, in full",
      // A WhatsApp group's columns, where they differ. Partial, as every other column's words are those above.
      whatsappFields: {
        name: { label: "Name", values: "Their WhatsApp profile name. Can be blank." },
        phone: { label: "Phone", values: "Any format, with the country code for a number outside the UK" },
      } satisfies Partial<Record<SignupField, { label: string; values: string }>>,
      event: { label: "Event sign-up", names: "Any name. You choose it after uploading.", values: "yes" },
      yes: (words: string) => `Yes: ${words}.`,
      no: "No: blank, n, no, false or 0. Anything else holds the row back.",
    },
    columns: {
      heading: "Column",
      goes: "Imported as",
      filled: "Rows filled in",
      ignored: "Ignored",
      event: "Event sign-up",
    },
    form: {
      formsTitle: "About these forms",
      eventTitle: "Event to sign up to",
      event: "Event",
      findEvent: "Find an event",
      removeEvent: "Remove event",
      eventColumn: "Column for event sign-up",
      noColumn: "None",
      noEventColumn: "This file has no yes/no column to use for the event.",
      signedOn: "Date collected",
      note: "Where collected",
      noteHint: "Camden Town flyering",
      // A WhatsApp group's: its name.
      groupTitle: "About this group",
      group: "Group name",
      groupHint: "PauseAI UK Oxford",
      // A bulk upload's, in place of the forms' words above.
      bulk: {
        formsTitle: "About this list",
        note: "Description",
        noteHint: "Sign-ups from Nightingale",
      },
    },
    preview: {
      title: "Preview import",
      back: "Import sign-ups",
      needsFile: "Choose a file for a preview of what will happen.",
      // Under the import button, each what stops it.
      blockers: {
        file: "Choose a file",
        note: "Add where collected",
        group: "Add the group's name",
        bulk: "Add a description",
        event: "Choose the event, or set the column to None",
      },
      loading: "Working out what will happen…",
      failed: "Something went wrong and nothing was imported. Please try again.",
      changed:
        "Some details changed after the preview loaded, so nothing was imported. Check the updated preview below.",
      summary: {
        entries: (n: number) => `${n} people will be imported.`,
        held: (n: number) => `${n} won't be imported.`,
        supporters: (fresh: number, known: number) => `${fresh} new, ${known} already on the supporters list.`,
        event: (name: string, n: number) =>
          `${n} will be registered for "${name}". Luma will email them a confirmation.`,
        // Signing the form is joining the list, but "No bulk emails" stops it, so each is emailed once, saying
        // where they signed (`where`, as the email says it) and how to lift it. "Do not email" stops even that.
        notices: (n: number, where: string) =>
          `${count(n, "person has", "people have")} “No bulk emails”, so will be emailed once, saying they signed up on ${where} and how to lift it.`,
        noEmail: (n: number) =>
          `${count(n, "person has", "people have")} “Do not email”, so won't hear from us at all.`,
      },
      table: { row: "Row", happens: "What will happen" },
      happens: {
        notImported: "Not imported",
        alreadyImported: "Already imported",
        known: { email: "Existing (same email)", mobile: "Existing (same mobile)" },
        register: "Register on Luma",
        going: "Already on Luma",
        mailing: "Updates by email",
        phone: "Updates by text",
        texts: "Updates by text",
        notice: "Emailed: “No bulk emails”",
        noEmail: "“Do not email”",
      },
      // What holds a row back, after "Not imported", saying what's wrong: "Invalid email". Each is the row's
      // SignupRowProblem.
      problems: {
        "long-name": "Name too long",
        "no-email": "No email",
        "bad-email": "Invalid email",
        "bad-phone": "Invalid phone number",
        "same-email": "Email used on another row",
        blocked: "Email blocked after a bounce or complaint",
        "no-phone": "No phone number",
        "same-phone": "Phone number used on another row",
        erased: forgotten,
        "erased-email": forgotten,
      } satisfies Record<Exclude<SignupRowProblem["kind"], "unread-yes-no">, string>,
      // What's left out of a row that still goes in, saying it's ignored rather than that the row is refused: each is
      // the row's SignupRowWarning, with a postal code named as the organisation's country names one.
      warnings: {
        "bad-postcode": (postcode: string) => `Ignoring bad ${postcode}`,
      } satisfies Record<SignupRowWarning["kind"], (postcode: string) => string>,
      unread: (value: string, column: string) => `Unclear answer in ${column}: "${value}"`,
      importNow: (people: number, luma: number) => `Import ${people} people and register ${luma} on Luma`,
      importOnly: (people: number) => `Import ${people} people`,
      nothing: "There's nothing new to import from this file.",
    },
    result: {
      title: (filename: string) => `Import: ${filename}`,
      back: "Import sign-ups",
      // Under the title, a fact each, on one line with a dot between them.
      summary: (imported: number, held: number) => `${imported} imported, ${held} were not`,
      by: (who: string, when: string) => `Imported by ${who} on ${when}`,
      signedOn: (day: string) => `Collected on ${day}`,
      // Before the event's name, which links to it on Luma.
      event: "Event signed-up to:",
      note: (note: string) => `Where collected: ${note}`,
      group: (name: string) => `WhatsApp group: ${name}`,
      // A bulk upload's, in place of the forms' words above.
      bulk: {
        note: (note: string) => `Description: ${note}`,
      },
      columns: {
        person: "Name",
        phone: "Phone",
        happened: "What happened",
      },
      none: "Everyone from this upload has since been erased.",
      // While the Luma import the upload started is still to copy its event's guests, by a spinner.
      lumaReading: "Importing from Luma",
      luma: {
        added: "Registered on Luma",
        skipped: "Not registered: unsubscribed from our Luma calendar",
        "not-configured": "Not registered: Luma isn't set up",
        failed: "Not registered: Luma had an error. Upload the file again to retry.",
      } satisfies Record<RegisteringStatus, string>,
    },
    uploads: {
      title: PAST_IMPORTS,
      see: "See past imports",
      none: "No imports yet.",
      imported: "imported",
      heldBack: "held back",
      by: (who: string) => `imported by ${who}`,
    },
  },
  // The page of supporters' blocked addresses and numbers (/staff/supporters/blocked-addresses), whose title is
  // the sidebar's (shellCopy.nav.parts["supporters/blocked-addresses"]); the rest of its words are every blocked address's (emailCopy.emails).
  blockedAddresses: {
    // Under the title, what the page is.
    intro: "Supporters' emails and numbers we can't send to, unblock them here",
  },
  // Hovering the Consent's chip while the list chooses who a broadcast goes to, where it can't be changed.
  consentLocked: "To change the consent, go back to the broadcast page.",
};
