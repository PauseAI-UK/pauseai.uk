// The words of asks that the server or pure code uses, as well as the staff
// pages: the asks list, an ask's page and its form, and how an ask leads
// into a politician's answer to it.
import { count, plural } from "@/lib/content/plural";
import { isAnswer, type AskKind, type RecordedStatus } from "./asks";

const INVITED_WORDS = { letter: "Asked", event: "Invited" };
const NO_REPLY = "(no reply)";

/** How someone stands on an ask, in words, which asks', politicians' and mailings' pages and the audit log all say. */
const answerWords = {
  // A person's answer to an ask (./asks.ts): a letter's yes, an event's yes, then either's other answer
  // (what it was is in its note) and no.
  statuses: {
    signed: "Signed",
    going: "Going",
    other: "Other reply",
    declined: "Declined",
  } as Record<string, string>,
  // Someone asked who hasn't answered, by the ask's kind (standingWord).
  invited: INVITED_WORDS as Record<string, string>,
  // The same, as a choice beside the answers, which has room to say they haven't answered: the politicians list's
  // filter, a politician's form and its asks card, and the columns of an ask's page. The card breaks the line before
  // the words after it.
  noReplyYet: {
    letter: `${INVITED_WORDS.letter} ${NO_REPLY}`,
    event: `${INVITED_WORDS.event} ${NO_REPLY}`,
  } as Record<string, string>,
  noReplyYetAfter: NO_REPLY,
  // Someone never asked: no letter put the ask to them, and nothing's recorded. By the ask's kind, as above.
  neverAsked: { letter: "Never asked", event: "Never invited" } as Record<string, string>,
  // Everyone asked, answered or not: the politicians list's ask filter before one way is chosen.
  everyoneAsked: { letter: "Everyone asked", event: "Everyone invited" } as Record<string, string>,
};

/**
 * Where someone stands on an ask (standing(), lib/asks/asks.ts), in words:
 * their answer, or that they were asked, or with null never were, each of
 * the last two in the words of the ask's `kind`.
 */
export function standingWord(status: RecordedStatus | null, kind: AskKind): string {
  if (isAnswer(status)) return answerWords.statuses[status];
  return (status ? answerWords.invited : answerWords.neverAsked)[kind];
}

/**
 * What can't be done to an ask, said on its form and, the same words, when a
 * save or a delete is refused for it (asksCopy.asks).
 */
const askLimits = {
  kindFixed: "Kind can't be changed now, as politicians have answered it.",
  named: "The site's own code uses this ask, so it can't be deleted.",
  notDeletable: "Asks can't be deleted while answers, campaigns or mailings refer to them.",
};

export const asksCopy = {
  ...answerWords,
  // The asks page: each ask, its kind and date, and how many gave each answer.
  asks: {
    title: "Asks",
    intro: "What we ask notable people to do, either by writing to them or by meeting them",
    edit: "Edit",
    // The form, adding an ask or editing one; the new one's title is the asks page's button to it, too.
    newTitle: "New ask",
    editTitle: (title: string) => `Edit the ask “${title}”`,
    fields: {
      kind: "We ask them to",
    },
    // The rest of the form's fields, by the kind of ask: the title reads on from "sign" or "attend".
    byKind: {
      letter: {
        title: "What to sign",
        titleExample: "Giant pause button funding request to the Chancellor",
        date: "When it was started",
        url: "Where to read it",
      },
      event: {
        title: "Which event",
        titleExample: "Tea, biscuits and existential risk conference",
        date: "When the event is",
        url: "Where to learn more about the event",
      },
    } as Record<string, { title: string; titleExample: string; date: string; url: string }>,
    // Under the link, in red, while what's in it isn't a whole one.
    badLink: "Give a full link beginning https://",
    kindFixed: askLimits.kindFixed,
    named: askLimits.named,
    // Beside the form: the ask as it will show on a politician's page.
    previewTitle: "What the ask will look like on a politician's page",
    save: "Save ask",
    delete: "Delete ask",
    // After Delete ask's first press, asking for a second.
    deleteAgain: "⁂ Press again to delete the ask",
    notDeletable: askLimits.notDeletable,
    // After saving or deleting.
    notices: { added: "Ask added.", saved: "Ask saved.", deleted: "Ask deleted." } as Record<string, string>,
    // Why a save or a delete was refused: the same as the form says beforehand, where it can.
    refusals: {
      named: askLimits.named,
      "kind-in-use": askLimits.kindFixed,
      "in-use": askLimits.notDeletable,
      gone: "That ask has been deleted.",
    },
    none: "No asks yet.",
    // Over the list's upcoming events; the rest go under their months and years.
    comingUp: "Coming up",
    kinds: { letter: "Sign something", event: "Attend an event" } as Record<string, string>,
    // Over a mailing's or campaign's ask, and before it on their lists.
    askTo: { letter: "Ask to sign", event: "Ask to attend" } as Record<string, string>,
    noAsk: "No ask",
    // An ask's own page.
    page: {
      readIt: { letter: "Read it", event: "Find out more" } as Record<string, string>,
      writtenTo: "written to",
      lettersWord: (n: number) => plural(n, "letter", "letters"),
      replied: "replies",
      howWeAsked: "How we asked",
      answersTitle: "Answers",
      // At the foot of a column: leads to all of them on the politicians list. With more than it shows, how many;
      // with every one shown, where it leads.
      allOf: (n: number) => `Open all ${n.toLocaleString("en-GB")} as a list →`,
      asList: "Open as a list →",
      none: "No answers yet.",
      noWay: "No mailing or campaign has put this.",
      letters: (n: number) => count(n, "letter", "letters"),
    },
    // Over an ask's title on the list of asks, before its date.
    askedTo: { event: "Asked to attend", letter: "Asked to sign" } as Record<string, string>,
    // On an ask's own page, the words over its date. An event's is its day; a letter's the months its letters went in.
    toDoWhen: { event: "Asked to attend on", letter: "Asked to sign" } as Record<string, string>,
    // Over an ask's title on a politician's page, leading into it: what they were asked to do.
    askedThem: (kind: string) => `Asked them to ${kind === "letter" ? "sign" : "attend"}`,
    // Over the campaigns and mailings that asked it, on the list of asks.
    waysOf: { campaign: "Supporter campaigns", mailing: "PauseAI mailings" },
    noAnswers: "No answers yet",
  },
};
