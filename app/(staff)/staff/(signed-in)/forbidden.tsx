import { admins } from "@/lib/accounts/staff-accounts.server";
import StaffForbidden from "../_components/shell/StaffForbidden";

// In place of a signed-in page in a part someone can't open (requireStaff()), inside this layout, so the navigation
// stays, at the page's own address: the admins who can tick the part for them, which the page finds from its address.
export default async function PageForbidden() {
  return <StaffForbidden admins={await admins()} />;
}
