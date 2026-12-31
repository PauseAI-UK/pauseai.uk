"use client";

import { staffHref } from "@/lib/staff-links";
import type { ReactNode } from "react";
import { useOrganisation } from "@/components/layout/Organisation";
import { ButtonAnchor } from "@/components/ui/Button";
import { useLeaving } from "@/components/ui/useLeaving";
import { useSave } from "@/components/ui/useSave";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import type { BroadcastWriterData } from "@/lib/broadcasts/pages.server";
import type { WrittenBroadcast } from "@/lib/broadcasts/written.server";
import { leavePage } from "@/lib/leave-page.client";
import { filtersPath } from "@/lib/list-params";
import { mailingsCopy } from "../mailings/copy";
import styles from "../mailings/MailingWriter.module.css";
import { othersThanConsent } from "../supporters/SupporterFilters";
import IconText from "../ui/IconText";
import Strip from "../ui/Strip";
import own from "./Broadcasts.module.css";

const copy = broadcastsCopy.broadcastPages;

/** How many a broadcast goes to as it starts, and whether it keeps adding people (rolling); and an event message's events. */
type Audience = { atOnce: number; rolling: boolean; eventMessage: boolean; events: number };

/**
 * Who else a draft is to, after its Consent: its filters, as pills (`who`),
 * with the button to change them; any the site no longer knows; and how many
 * will get it.
 */
export default function WriterWho({
  data,
  draft,
  who,
  audience,
  blank,
  calculating,
  saveNow,
}: {
  data: Pick<BroadcastWriterData, "filter" | "choices" | "unknown" | "offLists">;
  draft: Pick<WrittenBroadcast, "id" | "channel">;
  who: ReactNode;
  audience: Audience;
  /** With no Consent chosen, it's to no one yet. */
  blank: boolean;
  /** While a change of Consent is under way. */
  calculating: boolean;
  saveNow: () => Promise<boolean>;
}) {
  const organisation = useOrganisation();
  const { atOnce, rolling, eventMessage, events } = audience;
  const path = filtersPath(staffHref.supporters, { ...data.filter.params, broadcast: String(draft.id) });
  const [choosing, choose, stayChoosing] = useLeaving();
  // To the list, to change who: what's typed is saved first, so going there loses none of it; stays while it won't save.
  const [toList] = useSave(async () => {
    if (await saveNow()) leavePage(path);
    else stayChoosing();
  });
  return (
    <>
      <div className={styles.who}>
        {who}
        <ButtonAnchor
          variant="primary"
          size="small"
          fit
          href={path}
          pending={choosing}
          onClick={(event) => {
            event.preventDefault();
            choose();
            toList();
          }}
        >
          {eventMessage && events === 0
            ? copy.chooseEvents
            : othersThanConsent(data.filter.params, data.choices, organisation).length > 0
              ? mailingsCopy.mailingPages.changeWho
              : copy.narrowDown}
        </ButtonAnchor>
      </div>
      {data.unknown.length > 0 && (
        <Strip tone="amber">{mailingsCopy.mailingPages.unknownFilter(data.unknown.join(", "))}</Strip>
      )}
      {/* While who it's to is worked out, a spinner, not the count
          from before, which would mislead. */}
      {!blank && (
        <p className={styles.count} aria-busy={calculating || undefined}>
          {calculating ? (
            <span className={own.counting}>
              <IconText icon={<span className={own.spinner} aria-hidden="true" />}>{copy.counting}</IconText>
            </span>
          ) : eventMessage ? (
            copy.willGetGoing(atOnce, data.offLists, draft.channel, events, rolling)
          ) : (
            copy.willGet(atOnce, draft.channel, rolling)
          )}
        </p>
      )}
    </>
  );
}
