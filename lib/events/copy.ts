// The words of staff events that the server or pure code uses, as well as
// the staff pages: the events page and its lists, which every staff list's
// saved filters read. What's emailed about events, and the problems the Luma
// import and its webhooks report, are in ./sent-copy.ts, so that rewording
// them reaches none of the lists.
import { count } from "@/lib/content/plural";
import type { EventVisibility } from "@/lib/server/outside-services/luma-calendar.server";

export const eventsCopy = {
  // The events page (/staff/outreach/events): our events on Luma, as the Luma import has them, and who on staff owns each.
  events: {
    title: "Events",
    // Under the title: what the page lists, ending in a link to our calendar on Luma.
    intro: { before: "Events we're running taken from our ", link: "Luma calendar" },
    none: "No events yet.",
    // The tabs over the list, and their name, for a screen reader: those still to come, soonest first, and those
    // past, latest first.
    tabs: { label: "When", future: "Future", past: "Past" },
    // A chip in the filter bar, after + Filter: what it and its menu's heading say, and, after a colon while the
    // list is grouped, which; then its menu's choices: none (a table), or lists by owner or by tag. A saved filter's
    // summary names the lists as `owner` and `tag` say.
    group: {
      chip: "Group by",
      choices: { table: "None", owner: "Owner", tag: "Tag" },
      owner: "By owner",
      tag: "By tag",
    },
    // In the lists by owner and by tag: the list of those with no tag; the fold of a list's later events; and how
    // many are going to an event.
    lists: {
      noTag: "No tag",
      more: (n: number) => `${n} more`,
      going: (n: number) => `${n} going`,
    },
    // Over the list: how many the tab and filters find; and what it says when they find none.
    total: (n: number) => count(n, "event", "events"),
    noneFound: "No events match.",
    // Under it, when a search finds none, but would among those taken off Luma, linked to them.
    removedMatches: (n: number) => `${count(n, "match", "matches")} found for events taken off Luma`,
    // The table's headings; the owner's and Google Doc's are `owner` and `doc` below. Venue is where it is, as
    // Luma's event page says it: the venue and its city, or Online. Tags are its tags on Luma, as the calendar
    // shows them. Going is how many registered and were approved. Hosts are its hosts on Luma, for staff who see
    // supporters.
    columns: { when: "When", name: "Event", venue: "Venue", tags: "Tags", going: "Going", hosts: "Hosts" },
    // The list's search box, which finds an event by its name, venue or city, or its hosts' or owner's names or
    // emails; and its filters but Owner's: each Luma tag; and On Luma, the marks beside an event's name, taken off
    // Luma among them, which finds only those, as they're left out otherwise.
    filters: {
      // When it was held: the last so many days.
      held: "Held",
      search: "Name, place, host or email",
      tag: "Tag",
      mark: "On Luma",
    },
    // Where an event online is, in the Venue column.
    online: "Online",
    // An event with no tag on Luma, in the Tags column: in red, with a warning, on one coming up, as for no owner.
    noTag: "No tag",
    // The link to change an event on Luma, its tags and venue among the rest: a button at its page's top right, beside
    // Edit, and a link in its Edit bubble.
    editOnLuma: "Edit on Luma",
    // An event gone from our Luma calendar, kept for its history.
    removed: "Taken off Luma",
    // An event not open to everyone on Luma: one only the calendar's members see, and one only those invited or
    // given its link see. Beside its name, as for one taken off Luma.
    visibility: { "members-only": "Member-only", private: "Private" } satisfies Record<
      Exclude<EventVisibility, "public">,
      string
    >,
    // An event whose hosts approve each guest, beside its name, as Luma's own pages for hosts say it.
    requireApproval: "Approval required",
    // An event whose location Luma shows only to those registered, often as it's someone's home. Beside its name,
    // as for one that needs approval.
    locationGuestsOnly: "Guests-only location",
    // An event that asks those who register questions of its own on Luma, beyond their name and email. Beside its
    // name, as for one that needs approval. Its page lists the questions.
    customQuestions: "Custom questions",
    // No owner: in red, with a warning, on one coming up, as someone must take it; the edit form's select's first choice.
    noOwner: "No owner",
    // An event's Google Doc: the link to it, in its column after the owner; with none, in red, with a warning,
    // on one coming up, as for no owner.
    doc: "Google Doc",
    // The button at a row's right, and its name for a screen reader, which opens the form to change its owner and doc.
    edit: "Edit",
    editLabel: (event: string) => `Edit ${event}`,
    // The edit form's fields and buttons.
    owner: "Owner",
    docField: "Google Doc",
    // In the empty box: the start of the link it takes (Google Drive's are taken too).
    docPlaceholder: "https://docs.google.com/…",
    save: "Save",
    // After a save that emailed anyone, in a note under the event: whom, and why. Its × closes it.
    emailed: (to: string[], owner: string) =>
      `Emailed ${to.join(" and ")} to let them know ${owner} now owns this event.`,
    closeEmailed: "Close",
    cancel: "Cancel",
  },
};
