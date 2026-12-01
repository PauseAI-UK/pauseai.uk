import { requireStaff } from "@/lib/accounts/auth.server";
import { newPagesFor } from "@/lib/accounts/nav-seen.server";
import { waitingByPage } from "@/lib/email/notify.server";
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
 * calls requireStaff() for what it needs; this one asks only for an account,
 * for the navigation.
 */
export default async function SignedInLayout({ children }: { children: React.ReactNode }) {
  const { email, permissions } = await requireStaff();
  const [fresh, waiting] = await Promise.all([newPagesFor(email, permissions), waitingByPage(email)]);
  return (
    <StaffPage nav={<StaffNav email={email} permissions={permissions} fresh={fresh} waiting={waiting} />}>
      <RefusalPlace>{children}</RefusalPlace>
      <SiteUpdated />
    </StaffPage>
  );
}
