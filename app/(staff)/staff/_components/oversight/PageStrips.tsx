import { staffViewing } from "@/lib/accounts/auth.server";
import { stripsOf, type StripsShown } from "@/lib/email/notify.server";
import NotificationStrips, { type StripWatch } from "../email/NotificationStrips";
import { dismissNotificationNow } from "./actions";

/**
 * The strips of what waits on a staff page, under its head (Page's
 * `strips`): the notifications `shown` open now, as the viewer sees them,
 * with Dismiss on news, and with `watch`, the page's feature's Server
 * Actions, Watch or Stop watching on those about something watched. The
 * only way a page shows a notification's strip.
 */
export default async function PageStrips({ shown, watch }: { shown: StripsShown; watch?: StripWatch }) {
  const { email } = await staffViewing();
  return <NotificationStrips strips={await stripsOf(shown, email)} dismiss={dismissNotificationNow} watch={watch} />;
}
