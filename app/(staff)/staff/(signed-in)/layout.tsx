import { staffViewing } from "@/lib/accounts/auth.server";
import { newPartsFor } from "@/lib/accounts/nav-seen.server";
import { waitingByPart } from "@/lib/notifications/records.server";
import SiteUpdated from "../_components/shell/SiteUpdated";
import StaffNav from "../_components/shell/StaffNav";
import { RefusalPlace } from "../_components/ui/ResultForm";
import StaffPage from "../_components/ui/StaffPage";

/**
 * Every signed-in staff page: the page's frame, with the navigation beside
 * it, with how many notifications wait on each page, drawn once and kept
 * as staff move between pages, so only the page
 * changes, once the next one has arrived (StaffLink); and, over it, that the
 * site's been updated, once a button finds so (SiteUpdated); and at the
 * page's top, what a form in it says there (RefusalPlace). Each page still
 * calls requireStaff() for its part; this one asks only who is logged in,
 * for the navigation.
 */
export default async function SignedInLayout({ children }: { children: React.ReactNode }) {
  const { email, permissions } = await staffViewing();
  const [fresh, waiting] = await Promise.all([newPartsFor(email, permissions), waitingByPart(email)]);
  return (
    <StaffPage nav={<StaffNav email={email} permissions={permissions} fresh={fresh} waiting={waiting} />}>
      <RefusalPlace>{children}</RefusalPlace>
      <SiteUpdated />
    </StaffPage>
  );
}
