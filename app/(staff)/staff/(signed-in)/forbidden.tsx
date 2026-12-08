import { headers } from "next/headers";
import { STAFF_PATH_HEADER } from "@/lib/accounts/session";
import { admins } from "@/lib/accounts/staff-accounts.server";
import { staffPartAt } from "@/lib/staff-sections";
import StaffForbidden from "../_components/shell/StaffForbidden";

// In place of a signed-in page in a part someone can't open (requireStaff()), inside this layout, so the navigation
// stays, at the page's own address: the part, found from it, and the admins who can tick it for them.
export default async function PageForbidden() {
  const path = String((await headers()).get(STAFF_PATH_HEADER));
  const part = staffPartAt(path.split("?")[0]);
  return <StaffForbidden part={part!.id} admins={await admins()} />;
}
