import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { broadcastsPage } from "@/lib/broadcasts/pages.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { stripsOf } from "@/lib/email/notify.server";
import { broadcastReplies } from "@/lib/broadcasts/reply-notifications.server";
import {
  broadcastGaveUp,
  broadcastWaiting,
  templateApproved,
  templateRejected,
  templateStopped,
  templateSubmitted,
  whatsAppAlert,
} from "@/lib/broadcasts/broadcast-notifications.server";
import BroadcastsOverview from "../../_components/broadcasts/BroadcastsOverview";
import { dismissNotificationNow } from "../../_components/oversight/actions";
import NotificationStrips from "../../_components/email/NotificationStrips";
import Page from "../../_components/ui/Page";
import PageHead from "../../_components/ui/PageHead";
import { broadcastsCopy } from "@/lib/broadcasts/copy";

export const metadata: Metadata = { title: broadcastsCopy.broadcastPages.title };

/**
 * What waits on the broadcasts for someone, a strip for each: replies to
 * check, a broadcast waiting or stopped, a template's news, and what
 * WhatsApp says of our number; then broadcasts, emails and texts to supporters, together. New
 * broadcast asks
 * which Consent it goes under, as that says how it goes and what it's about.
 */
export default async function BroadcastsPage() {
  const { email } = await requireStaff("supporters");
  const [overview, strips] = await Promise.all([
    broadcastsPage(),
    stripsOf(
      [
        broadcastReplies,
        broadcastWaiting,
        broadcastGaveUp,
        templateSubmitted,
        templateApproved,
        templateRejected,
        templateStopped,
        whatsAppAlert,
      ],
      email,
    ),
  ]);
  return (
    <Page kind="month-list">
      <PageHead
        intro={broadcastsCopy.broadcastPages.intro}
        action={
          <ButtonLink variant="primary" fit href="/staff/broadcasts/new">
            {broadcastsCopy.broadcastPages.newBroadcast}
          </ButtonLink>
        }
      >
        {broadcastsCopy.broadcastPages.title}
      </PageHead>
      <NotificationStrips strips={strips} dismiss={dismissNotificationNow} />
      <BroadcastsOverview {...overview} />
    </Page>
  );
}
