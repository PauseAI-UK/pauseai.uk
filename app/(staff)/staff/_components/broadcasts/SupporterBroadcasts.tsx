import { staffHref } from "@/lib/staff-links";
import { hasPart, type Organisation } from "@/lib/organisations";
import { Muted } from "@/components/ui/Text";
import type { SupporterBroadcastRow } from "@/lib/broadcasts/supporter-pages.server";
import { staffDate } from "@/lib/staff-time";
import ChannelIcon from "@/components/ui/ChannelIcon";
import { copyWent } from "./BroadcastView";
import IconText from "../ui/IconText";
import { CopyStatus } from "../letters/CopyStatus";
import Empty from "../ui/Empty";
import { Card } from "../ui/Grid";
import { ListTable, type ListColumn } from "../ui/ListFrame";
import StaffLink from "../ui/StaffLink";
import styles from "./Broadcasts.module.css";
import { broadcastsCopy } from "@/lib/broadcasts/copy";

const copy = broadcastsCopy.broadcastPages;

const COLUMNS = (organisation: Organisation): ListColumn<SupporterBroadcastRow>[] => [
  {
    key: "message",
    label: copy.supporterColumns.message,
    cell: (m) => (
      <span className={styles.stack}>
        {/* Its channel's picture before its name, as on the list of broadcasts; the line under says it in words. */}
        <IconText tall icon={<ChannelIcon channel={m.channel} size={16} />}>
          <StaffLink href={staffHref.broadcast(m.messageId)}>{m.title || copy.untitled}</StaffLink>
        </IconText>
        <Muted>
          {copy.channels[m.channel]}
          {m.sentAt && ` · ${staffDate(m.sentAt, organisation)}`}
        </Muted>
      </span>
    ),
  },
  {
    key: "status",
    label: copy.supporterColumns.status,
    short: true,
    cell: (m) => {
      return (
        <span className={styles.stack}>
          <CopyStatus copyOf={m} />
          {copyWent(m) && (
            <StaffLink href={staffHref.broadcastCopy(m.messageId, m.copyId)}>{copy.threadLink}</StaffLink>
          )}
        </span>
      );
    },
  },
];

/** The broadcasts a supporter was sent, a card of their page, newest first: each name leads to the broadcast, and its link to this supporter's copy. Nothing where the organisation has no broadcasts. */
export default function SupporterBroadcasts({
  broadcasts,
  organisation,
}: {
  broadcasts: SupporterBroadcastRow[];
  organisation: Organisation;
}) {
  if (!hasPart(organisation, "supporters/broadcasts")) return null;
  return (
    <Card title={copy.supporterTitle} id="broadcasts">
      {broadcasts.length ? (
        <ListTable columns={COLUMNS(organisation)} rows={broadcasts} rowKey={(m) => m.copyId} />
      ) : (
        <Empty>{copy.supporterNone}</Empty>
      )}
    </Card>
  );
}
