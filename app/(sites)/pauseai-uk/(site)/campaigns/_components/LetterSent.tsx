"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { copy, type Campaign } from "@/lib/content/pauseai-uk/email-your-mp";
import { campaignPath } from "@/lib/content/pauseai-uk/campaigns";
import { readSent, type Sent } from "./draft.client";
import AfterSending from "./AfterSending";
import PauseConLobby from "./PauseConLobby";
import { Column } from "./FormParts";
import styles from "./LetterSent.module.css";

/** What the page says, of the MP named, about a letter that didn't go at once, by what became of it (SENT_LATER). */
const NOT_YET: Record<NonNullable<Sent["queued"]>, (mpName: string) => string> = {
  soon: copy.sent.queued,
  blocked: copy.sent.waiting,
  unconfirmed: copy.sent.unconfirmed,
};

/** Thanks for the letter just sent, under the page's heading, then its second send (AfterSending) and PauseCon's lobby day. */
export default function LetterSent({ campaign }: { campaign: Campaign }) {
  const campaignSlug = campaign.slug;
  // undefined until it's been read from sessionStorage, null if there's none.
  const [sent, setSent] = useState<Sent | null>();
  // When the page loaded, by the browser's clock, for what's still to come.
  const [loaded] = useState(() => new Date());

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- once, on load, from sessionStorage, which the server render couldn't read
    setSent(readSent(campaignSlug));
  }, [campaignSlug]);

  if (sent === undefined) return null;
  if (sent === null) {
    return (
      <Column>
        <p>{copy.sent.none}</p>
        <p>
          <Link href={`${campaignPath(campaign)}#email-your-mp`}>{copy.preview.backToForm}</Link>
        </p>
      </Column>
    );
  }
  return (
    <>
      <p className={styles.success} role="status">
        {sent.queued ? NOT_YET[sent.queued](sent.mpName) : copy.sent.body(sent.mpName)}
      </p>
      <p className={styles.sentMore}>{copy.sent.more}</p>
      {sent.writerKey && <AfterSending writerKey={sent.writerKey} />}
      <PauseConLobby at={loaded} />
    </>
  );
}
