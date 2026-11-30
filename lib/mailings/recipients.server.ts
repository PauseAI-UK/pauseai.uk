import "server-only";
import { ASK_STATUSES } from "@/lib/asks/asks";
import { POLITICIAN_FIELDS, type MailingChoice } from "./fields";
import { answerCondition, type MailingRecipientValues } from "./doc";
import { listAsks, type Ask } from "@/lib/asks/records.server";
import { mailingPoliticians, type MailingPolitician } from "@/lib/politicians/records.server";
import { politiciansSearch } from "@/lib/politicians/list-search";
import type { StoredFilter } from "@/lib/stored-filters";
import { mailingsCopy } from "./copy";
import { politiciansCopy } from "@/lib/politicians/copy";
import { asksCopy } from "@/lib/asks/copy";

// Who a mailing to politicians goes to: those ticked for it, or, for one
// from before ticks, everyone its filter finds; of them, those with an
// address we can write to. Those with none, or with one that's blocked,
// are left out from the start, and the page says who.

const copy = mailingsCopy.mailingEditor;

/** A politician a mailing goes to, with their merge fields' values and the conditions they meet. */
export type PoliticianRecipient = MailingPolitician & MailingRecipientValues;

/** Someone a mailing's filter finds whom it can't go to. */
export type LeftOut = { id: number; name: string; reason: "no-address" | "blocked" };

export type PoliticianAudience = {
  recipients: PoliticianRecipient[];
  leftOut: LeftOut[];
  /** The merge fields, with how many recipients lack a value for each. */
  fields: MailingChoice[];
  /** Each answer to each ask, with how many recipients gave it. */
  conditions: MailingChoice[];
};

/** A politician's value for each merge field: blank for one they have none for. */
function fieldValues(politician: MailingPolitician): Record<string, string> {
  return {
    salutation: politician.salutation,
    name: politician.name,
    constituency: politician.constituency ?? "",
    party: politician.party,
    house: politiciansCopy.houses[politician.house],
  };
}

/** Who a mailing to politicians with this filter, or these ticks, goes to and who it leaves out, and what its letter can use. */
export async function politicianAudience(filter: StoredFilter): Promise<PoliticianAudience> {
  const who = filter.picked ? { ids: filter.picked.ids } : politiciansSearch(filter.params).filter;
  const [found, asks] = await Promise.all([mailingPoliticians(who), listAsks()]);
  const leftOut: LeftOut[] = [];
  const recipients: PoliticianRecipient[] = [];
  for (const politician of found) {
    if (!politician.email?.trim()) leftOut.push({ id: politician.id, name: politician.name, reason: "no-address" });
    else if (politician.blocked) leftOut.push({ id: politician.id, name: politician.name, reason: "blocked" });
    else recipients.push({ ...politician, values: fieldValues(politician), meets: politician.answers });
  }
  const fields = POLITICIAN_FIELDS.map((id) => ({
    id,
    label: copy.fields[id],
    lacking: recipients.filter((recipient) => !recipient.values[id].trim()).length,
  }));
  return { recipients, leftOut, fields, conditions: answerChoices(asks, recipients) };
}

/** Each answer to each ask, as a part of a letter can be for, with how many of `recipients` gave it. */
export function answerChoices(asks: Ask[], recipients: MailingRecipientValues[]): MailingChoice[] {
  const covers = new Map<string, number>();
  for (const answer of recipients.flatMap((recipient) => recipient.meets)) {
    covers.set(answer, (covers.get(answer) ?? 0) + 1);
  }
  // Every answer to every ask, the asks newest first, each kind's answers in order.
  return asks.flatMap((ask) =>
    (ASK_STATUSES[ask.kind] as readonly string[]).map((status) => {
      const id = answerCondition(ask.slug, status);
      return {
        id,
        label: copy.answered(copy.answerWords[status], ask.title),
        covers: covers.get(id) ?? 0,
        group: ask.title,
        option: asksCopy.statuses[status],
      };
    }),
  );
}
