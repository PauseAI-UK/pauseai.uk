import { staffHref } from "@/lib/staff-links";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { broadcastsPage } from "@/lib/broadcasts/pages.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { staffNameOf } from "@/lib/organisation-names";
import { stripsOnPage } from "@/lib/notifications/records.server";
import { broadcastReplies } from "@/lib/broadcasts/reply-notifications.server";
import { BROADCAST_KINDS } from "@/lib/broadcasts/broadcast-notifications.server";
import BroadcastsOverview from "../../../_components/broadcasts/BroadcastsOverview";
import PageStrips from "../../../_components/oversight/PageStrips";
import { watchBroadcastNow } from "../../../_components/broadcasts/actions";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";
import { broadcastsCopy } from "@/lib/broadcasts/copy";

export const metadata: Metadata = { title: broadcastsCopy.broadcastPages.title };

/**
 * Broadcasts, emails and texts to supporters, together, under what waits on
 * them for someone: replies to check, a broadcast waiting or stopped, a
 * template's news, and what WhatsApp says of our number. New broadcast asks
 * which Consent it goes under, as that says how it goes and what it's about.
 */
export default async function BroadcastsPage() {
  const { organisation } = await requireStaff("supporters/broadcasts");
  const overview = await broadcastsPage();
  return (
    <Page
      kind="month-list"
      head={
        <PageHead
          intro={broadcastsCopy.broadcastPages.intro(staffNameOf(organisation))}
          action={
            <ButtonLink variant="primary" fit href={staffHref.newBroadcast}>
              {broadcastsCopy.broadcastPages.newBroadcast}
            </ButtonLink>
          }
        >
          {broadcastsCopy.broadcastPages.title}
        </PageHead>
      }
      strips={
        <PageStrips
          shown={stripsOnPage("supporters/broadcasts", [broadcastReplies, ...BROADCAST_KINDS])}
          watch={{ mailing: watchBroadcastNow }}
        />
      }
    >
      <BroadcastsOverview organisation={organisation} {...overview} />
    </Page>
  );
}
