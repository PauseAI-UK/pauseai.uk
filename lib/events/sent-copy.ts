// What's emailed about staff events: to an event's new owner, and about a tag
// the Luma import couldn't tell; and the problems the import and its webhooks
// report. Apart from the events page's words (./copy.ts), which every staff
// list reads.
import { plural } from "@/lib/content/plural";
import { defineProblems, type SafeText } from "@/lib/problems";

export const eventEmailsCopy = {
  // An upcoming event the Luma import couldn't tell the tags of, as a notification (tag-notifications.server.ts):
  // the event; what to do; for the email, its name, when and where, and its page on Luma; the button, to the
  // calendar's management page on Luma, the only place its tags are set.
  untagged: {
    title: (name: string) => `Which Luma tag for ${name}?`,
    detail:
      "The Luma import couldn't tell which tag this event should have, so it left it untagged. Set it by hand in Luma.",
    page: (link: string) => `Event page on Luma: ${link}`,
    action: "Tag events on Luma",
  },
  // The email when an event's owner changes: to the new owner, whoever chose them, copied to the one before, saying who
  // gave it to them and from whom; or, when the import gives events their owners by the rules, to each new owner,
  // listing them.
  ownerEmail: {
    subject: (n: number, first: string, owner: string) =>
      plural(n, `You're now owner for ${first}, ${owner}`, `You're now owner for ${n} events, ${owner}`),
    // `link`: the events page, showing the event, or for several, the owner's events.
    body: ({
      events,
      owner,
      previous,
      by,
      link,
    }: {
      events: { name: string; when: string; url: string }[];
      owner: string;
      previous: string | null;
      by: string | null;
      link: string;
    }) =>
      `${by ? `You're now the owner of this event, ${owner}. ${by === owner ? "You took it on" : `${by} gave it to you`}${previous ? `, from ${previous}` : ""}.` : `You're now the owner of ${plural(events.length, "this event", "these events")}, ${owner}, by the rules for who owns which events.`}\n\n${plural(events.length, "This event in the staff interface:", "Your events in the staff interface:")}\n${link}\n\n${events
        .map((event) => `${event.name}\n${event.when}\n${event.url}`)
        .join(
          "\n\n",
        )}\n\nAs the owner, you make sure the event is exceptional:\n- Be chronically early: arrive before anyone else to get everything ready, and leave last\n- Spot early what could go wrong, like an entrance that's hard to find\n- Make sure enough people come\n- Have everyone leave feeling it was better than they expected`,
  },
};

// What went wrong without stopping the work (lib/problems.ts). All but the last are on the Luma import's run, so
// on its page and in the email: something it carried on past.
export const eventProblems = defineProblems(
  "events",
  {
    // Luma errored on one event's guests. Its other events carry on.
    eventGuests: (p: { event: SafeText }) => `Couldn't read the guests of an event: ${p.event}`,
    // Luma errored on one event's hosts. Its other events carry on.
    eventHosts: (p: { event: SafeText }) => `Couldn't read the hosts of an event: ${p.event}`,
    // Some guests' phone numbers couldn't be read as numbers, so they came in without them: how many, and on which
    // event.
    numbersUnread: (p: { unread: number; event: SafeText }) =>
      `Some guests' phone numbers were badly formatted, so they were imported without them. Fix them in Luma: ${p.unread} on event ${p.event}`,
    // Luma's rate limit stopped the run early. The next run carries on.
    lumaRefused: "Luma rate limit reached",
    // The calendar's tags couldn't be read, so nothing was tagged this run.
    lumaTagsUnread: "Luma wouldn't list its event tags, so no events were tagged",
    // The tag wouldn't go on one event, named as the public calendar names it; the next run tries again.
    lumaTagRefused: (p: { event: SafeText }) => `Luma wouldn't tag ${p.event}`,
    // No job reaches this: it's kept as an error (lib/oversight/errors-seen.server.ts), on the errors page and emailed
    // to staff. Luma gets an error, so it sends the webhook again.
    webhookNotRecorded: "A Luma webhook couldn't be recorded",
  },
  { amber: ["numbersUnread", "lumaRefused"] },
);
