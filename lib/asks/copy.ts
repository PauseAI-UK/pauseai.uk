// The words of asks that the server or pure code uses, as well as the staff
// pages: the asks list, an ask's page and its form, and how an ask leads
// into a politician's answer to it.
import { STAFF_WORDS_LOCALE } from "@/lib/staff-vocabulary";
import { count, plural } from "@/lib/content/plural";
import {
  ASK_KIND_LIST,
  ASK_STATUSES,
  byAskKind,
  isAnswer,
  type AskKind,
  type AskStatus,
  type RecordedStatus,
} from "./asks";
import type { AskNotice } from "./forms";

const NO_REPLY = "(no reply)";

/** What each kind of ask (ASK_KINDS, lib/asks/asks.ts) says where the words differ by kind. */
type AskKindWords = {
  /** Someone asked who hasn't answered (standingWord). */
  invited: string;
  /** Someone never asked: no letter put the ask to them, and nothing's recorded. */
  neverAsked: string;
  /** Everyone asked, answered or not: the politicians list's ask filter before one way is chosen. */
  everyoneAsked: string;
  /** The kind as the asks' form offers it. */
  kind: string;
  /** Over a mailing's or campaign's ask, and before it on their lists. */
  askTo: string;
  /** Over an ask's title on the list of asks, before its date. */
  askedTo: string;
  /** On an ask's own page, the words over its date. */
  toDoWhen: string;
  /** Over an ask's title on a politician's page, leading into it: what they were asked to do. */
  askedThem: string;
  /** On an ask's own page, the link to it. */
  readIt: string;
  /** The rest of the asks' form's fields: the title reads on from "sign" or "attend". */
  form: { title: string; titleExample: string; date: string; url: string };
};

const KIND_WORDS = {
  letter: {
    invited: "Asked",
    neverAsked: "Never asked",
    everyoneAsked: "Everyone asked",
    kind: "Sign something",
    askTo: "Ask to sign",
    askedTo: "Asked to sign",
    // A letter's date is the months its letters went in.
    toDoWhen: "Asked to sign",
    askedThem: "Asked them to sign",
    readIt: "Read it",
    form: {
      title: "What to sign",
      titleExample: "Giant pause button funding request to the Chancellor",
      date: "When it was started",
      url: "Where to read it",
    },
  },
  event: {
    invited: "Invited",
    neverAsked: "Never invited",
    everyoneAsked: "Everyone invited",
    kind: "Attend an event",
    askTo: "Ask to attend",
    askedTo: "Asked to attend",
    // An event's date is its day.
    toDoWhen: "Asked to attend on",
    askedThem: "Asked them to attend",
    readIt: "Find out more",
    form: {
      title: "Which event",
      titleExample: "Tea, biscuits and existential risk conference",
      date: "When the event is",
      url: "Where to learn more about the event",
    },
  },
} satisfies Record<AskKind, AskKindWords>;

/** One of each kind's words, as a table by kind. */
const eachKind = <K extends keyof AskKindWords>(key: K): Record<AskKind, AskKindWords[K]> =>
  byAskKind((kind) => KIND_WORDS[kind][key]);

/** How someone stands on an ask, in words, which asks', politicians' and mailings' pages and the audit log all say. */
const answerWords = {
  // A person's answer to an ask (./asks.ts): a letter's yes, an event's yes, then either's other answer
  // (what it was is in its note) and no.
  statuses: {
    signed: "Signed",
    going: "Going",
    other: "Other reply",
    declined: "Declined",
  } satisfies Record<AskStatus, string>,
  invited: eachKind("invited"),
  // The same, as a choice beside the answers, which has room to say they haven't answered: the politicians list's
  // filter, a politician's form and its asks card, and the columns of an ask's page. The card breaks the line before
  // the words after it.
  noReplyYet: byAskKind((kind) => `${KIND_WORDS[kind].invited} ${NO_REPLY}`),
  noReplyYetAfter: NO_REPLY,
  neverAsked: eachKind("neverAsked"),
  everyoneAsked: eachKind("everyoneAsked"),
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
 * An answer as the audit log recorded it, in words; one no ask allows, such
 * as a campaign's "supports", as it was recorded.
 */
export function recordedAnswerWord(status: string): string {
  const answer = ASK_KIND_LIST.flatMap((kind) => ASK_STATUSES[kind]).find((one) => one === status);
  return answer ? answerWords.statuses[answer] : status;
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
    // The rest of the form's fields, by the kind of ask.
    byKind: eachKind("form"),
    // Under the link, in red, while what's in it isn't a whole one.
    badLink: "Give a full link beginning https://",
    kindFixed: askLimits.kindFixed,
    named: askLimits.named,
    // Beside the form: the ask as it will show on a politician's page.
    previewTitle: "What the ask will look like on a politician's page",
    save: "Save ask",
    delete: "Delete ask",
    notDeletable: askLimits.notDeletable,
    // After saving or deleting.
    notices: { added: "Ask added.", saved: "Ask saved.", deleted: "Ask deleted." } satisfies Record<AskNotice, string>,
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
    kinds: eachKind("kind"),
    askTo: eachKind("askTo"),
    noAsk: "No ask",
    // An ask's own page.
    page: {
      readIt: eachKind("readIt"),
      writtenTo: "written to",
      lettersWord: (n: number) => plural(n, "letter", "letters"),
      replied: "replies",
      howWeAsked: "How we asked",
      answersTitle: "Answers",
      // At the foot of a column: leads to all of them on the politicians list. With more than it shows, how many;
      // with every one shown, where it leads.
      allOf: (n: number) => `Open all ${n.toLocaleString(STAFF_WORDS_LOCALE)} as a list →`,
      asList: "Open as a list →",
      none: "No answers yet.",
      noWay: "No mailing or campaign has put this.",
      letters: (n: number) => count(n, "letter", "letters"),
    },
    askedTo: eachKind("askedTo"),
    toDoWhen: eachKind("toDoWhen"),
    askedThem: eachKind("askedThem"),
    // Over the campaigns and mailings that asked it, on the list of asks.
    waysOf: { campaign: "Supporter campaigns", mailing: "PauseAI mailings" },
    noAnswers: "No answers yet",
  },
};
