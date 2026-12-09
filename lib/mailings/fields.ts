import { ASK_STATUSES, INVITED, NEVER_ASKED, REPLIED, type AskKind } from "@/lib/asks/asks";
import { POLITICIAN_FIELDS, type PoliticianFields } from "@/lib/politicians/letter-fields";
import { answerCondition, ASKED, NOT_CONDITION, plainCondition } from "./doc";
import { mailingsCopy } from "./copy";

// What a mailing's letter can be filled in with (lib/mailings/doc.ts): the
// merge fields each audience's recipients have, and the conditions a part
// only some get can be for.

/** The merge fields of a mailing to politicians: every field of the politician it's to, by its own name. */
export const MAILING_FIELDS: PoliticianFields = { fields: POLITICIAN_FIELDS };

/**
 * A merge field or a condition, as the editor offers it: those not every
 * recipient has a value for are ghosted, saying how many lack one; a
 * condition says how many it covers.
 */
export type MailingChoice = {
  id: string;
  label: string;
  lacking?: number;
  /** A field with a word for those lacking a value, so it can be used all the same. */
  fallback?: boolean;
  /** A field with no fallback, usable all the same in a part only for those who have it, as scheduling checks. */
  onlyInPart?: boolean;
  covers?: number;
  /** For a condition: the ask it's an answer to, and the answer, as a menu offers them, ask then answer. */
  group?: string;
  option?: string;
  /** Said quietly after its option in its group's menu, as a filter's choice's detail is: a campaign's latest letter's day, an event's. */
  optionDetail?: string;
  /**
   * For a condition: the row its group is in, which opens to that group and
   * the others in it, as each ask about a broadcast reader's MP is in one.
   */
  parent?: string;
  /** For a condition: the one it's set in under in its group's menu, as the Ask filter sets an answer under any reply. */
  under?: string;
  /**
   * For a condition only some recipients can meet or not, as one about a
   * broadcast reader's MP is said only of those with one: how many those
   * are, and so how many Except takes in, with those it covers left out.
   */
  among?: number;
  /** For a condition such as that: who Except is for, after "Only for those who", in place of "Except those who…". */
  notLabel?: string;
  /** One of many, as events are: its group's menu has a search box over them, showing none until something's typed, as a searchable filter's has. */
  searchable?: boolean;
};

/**
 * Who a part is for, as its box says it: "Only for those who signed…", or
 * for a condition marked NOT_CONDITION (lib/mailings/doc.ts), "Except
 * those who…"; by the condition's label in `labels`, or its ID with none.
 * One marked NOT_CONDITION with words of its own in `labels`
 * (conditionLabels()) is "Only for those who" and those.
 */
export function partFor(condition: string, labels: Record<string, string>): string {
  const not = condition.startsWith(NOT_CONDITION);
  if (not && labels[condition]) return mailingsCopy.mailingEditor.onlyForLabel(labels[condition]);
  const id = plainCondition(condition);
  const who = labels[id] ?? id;
  return not ? mailingsCopy.mailingEditor.exceptLabel(who) : mailingsCopy.mailingEditor.onlyForLabel(who);
}

/** Each of `conditions`' words, by its ID, as partFor() reads them; and Except's, for one with its own (`notLabel`). */
export function conditionLabels(conditions: MailingChoice[]): Record<string, string> {
  return Object.fromEntries(
    conditions.flatMap((condition) => [
      [condition.id, condition.label],
      ...(condition.notLabel ? [[`${NOT_CONDITION}${condition.id}`, condition.notLabel]] : []),
    ]),
  );
}

/** The levels of an ask that aren't answers, as the Ask filter sets them in under one another. */
const LEVELS = [ASKED, INVITED, REPLIED, NEVER_ASKED] as const;

/**
 * Each level of each ask, as the editor says a part is for it: "signed the
 * Frontier AI letter", by its condition's ID (answerCondition()), whether
 * anyone stands there or not. An ask's answers are those of its kind.
 */
export function answerLabels(asks: { slug: string; title: string; kind: AskKind }[]): Record<string, string> {
  const copy = mailingsCopy.mailingEditor;
  return Object.fromEntries(
    asks.flatMap((ask) => [
      ...ASK_STATUSES[ask.kind].map((status) => [
        answerCondition(ask.slug, status),
        copy.answered(copy.answerWords[status], ask.title),
      ]),
      ...LEVELS.map((level) => [
        answerCondition(ask.slug, level),
        copy.answered(copy.levelWords[ask.kind][level], ask.title),
      ]),
    ]),
  );
}
