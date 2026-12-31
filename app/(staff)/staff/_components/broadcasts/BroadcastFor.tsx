import type { Organisation } from "@/lib/organisations";
import type { Watch } from "../notifications/Watching";
import type { BroadcastPageData } from "@/lib/broadcasts/pages.server";
import type { SupporterChoices } from "@/lib/supporters/records.server";
import { type Params } from "@/lib/list-params";
import { Muted } from "@/components/ui/Text";
import { toGoing, type BroadcastTerms } from "@/lib/broadcasts/broadcasts";
import { listFor, type ConsentSettings } from "@/lib/supporters/contact-permissions";
import { supportersCopy } from "../supporters/copy";
import BroadcastView, { type BroadcastAction, type RetimeAction } from "./BroadcastView";
import ChannelWriter from "./ChannelWriter";
import type { BroadcastWriterActions } from "./useBroadcastDraft";
import { othersThanConsent } from "../supporters/SupporterFilters";
import Pills from "../ui/Pills";
import { mailingsCopy } from "../mailings/copy";
import { broadcastsCopy } from "@/lib/broadcasts/copy";

/**
 * The organisation's list everyone a broadcast is to is on, in few words:
 * the list, then its channel; for an event message, that they're going to
 * events. Apart from the other filters, as it's what lets us send it.
 */
export function BroadcastContact({ terms, consent }: { terms: BroadcastTerms; consent: ConsentSettings }) {
  const list = toGoing(terms)
    ? supportersCopy.supporters.detail.permissions.going.name
    : supportersCopy.supporters.filters.lists[listFor(terms.topics, consent)];
  return <>{broadcastsCopy.broadcastPages.onList(list, terms.channel)}</>;
}

/**
 * Who else a broadcast is to, as pills that can't be changed here: the list's filters but Consent, which
 * BroadcastContact says. With none, everyone on its list; an event message (`eventMessage`) with none has no event
 * yet, so is to no one, and says nothing here.
 */
export function BroadcastWho({
  params,
  choices,
  eventMessage = false,
  organisation,
}: {
  params: Params;
  choices: SupporterChoices;
  eventMessage?: boolean;
  organisation: Organisation;
}) {
  const pills = othersThanConsent(params, choices, organisation);
  if (pills.length > 0) return <Pills pills={pills} label={mailingsCopy.mailingPages.whoLabel} />;
  return eventMessage ? null : <Muted>{broadcastsCopy.broadcastPages.everyoneOnList}</Muted>;
}

/** A broadcast's page, as it stands: a draft, to go on writing; one scheduled, sending or sent, where it's got to. */
export default function BroadcastFor({
  data,
  actions,
  watch,
  organisation,
}: {
  data: BroadcastPageData;
  /** Watch, at the top right of one scheduled or sent. */
  watch?: Watch;
  actions: BroadcastWriterActions & {
    stop: BroadcastAction;
    reschedule: RetimeAction;
    resume: BroadcastAction;
    copy?: BroadcastAction;
  };
  organisation: Organisation;
}) {
  if (data.kind === "draft") {
    const who = (
      <BroadcastWho
        organisation={organisation}
        params={data.filter.params}
        choices={data.choices}
        eventMessage={toGoing(data.draft)}
      />
    );
    // A new start on a change of channel, as an email's fields and a text's aren't the same.
    return <ChannelWriter key={data.draft.channel} data={data} draft={data.draft} who={who} actions={actions} />;
  }
  const params = data.written.filter.params;
  const who = (
    <BroadcastWho
      organisation={organisation}
      params={params}
      choices={data.choices}
      eventMessage={toGoing(data.written)}
    />
  );
  const contact = <BroadcastContact terms={data.written} consent={organisation.consent} />;
  return (
    <BroadcastView
      organisation={organisation}
      data={data}
      who={who}
      contact={contact}
      stop={actions.stop}
      reschedule={actions.reschedule}
      resume={actions.resume}
      copyIt={actions.copy}
      watch={watch}
    />
  );
}
