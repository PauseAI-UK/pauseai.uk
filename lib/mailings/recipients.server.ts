import "server-only";
import { answerLabels, MAILING_FIELDS, type MailingChoice } from "./fields";
import { answerCondition, ASKED, standingConditions, type MailingRecipientValues } from "./doc";
import { listAsks, type Ask } from "@/lib/asks/records.server";
import { unpaired } from "@/lib/list-params";
import { politicianFields, politicianValues } from "@/lib/politicians/letter-fields";
import { mailingPoliticians, type MailingPolitician } from "@/lib/politicians/records.server";
import { POLITICIAN_FILTERS } from "@/lib/politicians/list-filters";
import { politiciansSearch } from "@/lib/politicians/list-search";
import type { StoredFilter } from "@/lib/stored-filters";

// Who a mailing to politicians goes to: those ticked for it, or, for one
// from before ticks, everyone its filter finds; of them, those with an
// address we can write to. Those with none, or with one that's blocked,
// are left out from the start, and the page says who.

/** A politician a mailing goes to, with their merge fields' values and the conditions they meet. */
export type PoliticianRecipient = MailingPolitician & MailingRecipientValues;

/** Someone a mailing's filter finds whom it can't go to. */
export type LeftOut = { id: number; name: string; reason: "no-address" | "blocked" };

export type PoliticianAudience = {
  recipients: PoliticianRecipient[];
  leftOut: LeftOut[];
  /** The merge fields, with how many recipients lack a value for each. */
  fields: MailingChoice[];
  /** Each level of each ask, with how many recipients stand there. */
  conditions: MailingChoice[];
};

/** Who a mailing to politicians with this filter, or these ticks, goes to and who it leaves out, and what its letter can use. */
export async function politicianAudience(filter: StoredFilter): Promise<PoliticianAudience> {
  const who = filter.picked ? { ids: filter.picked.ids } : politiciansSearch(filter.params).filter;
  const [found, asks] = await Promise.all([mailingPoliticians(who), listAsks()]);
  const slugs = asks.map((ask) => ask.slug);
  const leftOut: LeftOut[] = [];
  const recipients: PoliticianRecipient[] = [];
  for (const politician of found) {
    if (!politician.email?.trim()) leftOut.push({ id: politician.id, name: politician.name, reason: "no-address" });
    else if (politician.blocked) leftOut.push({ id: politician.id, name: politician.name, reason: "blocked" });
    else {
      const meets = standingConditions(slugs, politician.standings);
      recipients.push({ ...politician, values: politicianValues(MAILING_FIELDS, politician), meets });
    }
  }
  const fields = politicianFields(MAILING_FIELDS).map(({ id, label }) => ({
    id,
    label,
    lacking: recipients.filter((recipient) => !recipient.values[id].trim()).length,
  }));
  return { recipients, leftOut, fields, conditions: answerChoices(asks, recipients) };
}

/** A condition about where a politician stands on an ask, as a menu offers it, but for how many it covers. */
export type AskChoice = Required<Pick<MailingChoice, "id" | "label" | "group" | "option">> &
  Pick<MailingChoice, "under">;

/**
 * Each level of each ask a part can be for, the politicians list's Ask
 * filter's choices with every ask chosen: in its order, each ask's in its
 * group, set in under one another as it sets them. Its words in a part's
 * box are answerLabels()'.
 */
export function askChoices(asks: Ask[]): AskChoice[] {
  const answer = POLITICIAN_FILTERS({ ask: asks.map((ask) => ask.slug), parties: [], asks }).find(
    (filter) => filter.name === "answer",
  )!;
  const labels = answerLabels(asks);
  // A choice's value is its level paired with its ask's slug, everyone asked's level blank.
  const condition = (value: string) => {
    const { of, value: level } = unpaired(value);
    return answerCondition(of!, level || ASKED);
  };
  return answer.options.map((option) => {
    const id = condition(option.value);
    const ask = asks.find((one) => one.slug === unpaired(option.value).of)!;
    return {
      id,
      label: labels[id],
      group: ask.title,
      option: option.label,
      ...(option.under !== undefined && { under: condition(option.under) }),
    };
  });
}

/** Each level of each ask, as a part of a letter can be for (askChoices()), with how many of `recipients` stand there. */
export function answerChoices(asks: Ask[], recipients: Pick<MailingRecipientValues, "meets">[]): MailingChoice[] {
  const covers = new Map<string, number>();
  for (const met of recipients.flatMap((recipient) => recipient.meets)) {
    covers.set(met, (covers.get(met) ?? 0) + 1);
  }
  return askChoices(asks).map((choice) => ({ ...choice, covers: covers.get(choice.id) ?? 0 }));
}
