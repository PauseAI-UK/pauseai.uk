import type { Organisation } from "@/lib/organisations";
import type { Permission } from "@/lib/staff-sections";
import type { Dashboard } from "@/lib/dashboard/dashboard";
import { staffDay } from "@/lib/staff-time";
import StaffDashboard from "./StaffDashboard";
import PageHead from "../ui/PageHead";
import { dashboardCopy } from "./copy";

/**
 * The home page's body: its title, the day under it, and the dashboard of
 * the tiles `permissions` open. The pages they open are in the sidebar.
 */
export default function StaffHome({
  dashboard,
  organisation,
  permissions,
}: {
  dashboard: Dashboard;
  organisation: Organisation;
  permissions: readonly Permission[];
}) {
  return (
    <>
      <PageHead intro={staffDay(dashboard.asOf, organisation)}>{dashboardCopy.home.title}</PageHead>
      <StaffDashboard organisation={organisation} dashboard={dashboard} permissions={permissions} />
    </>
  );
}
