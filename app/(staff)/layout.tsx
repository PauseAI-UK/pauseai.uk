import type { Metadata } from "next";
import { cookies } from "next/headers";
import StaffShell from "@/components/layout/StaffShell";
import { analyticsEnabled } from "@/lib/analytics.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { NAV_FOLD_KEY, navFoldOf } from "@/lib/staff-nav";

// The staff interface (/staff): no site header or footer, no analytics,
// kept out of search, in the accent of the organisation whose address the
// request was made to (StaffShell). Every page here calls requireStaff().
// Whether the sidebar is folded is drawn on the server, from its cookie
// (lib/staff-nav.ts).
export const metadata: Metadata = {
  title: { default: staffVocabulary.metaTitle, template: staffVocabulary.tabTitle("%s") },
  robots: { index: false, follow: false },
};

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <StaffShell
      organisation={await currentOrganisation()}
      analytics={analyticsEnabled()}
      fold={navFoldOf((await cookies()).get(NAV_FOLD_KEY))}
    >
      {children}
    </StaffShell>
  );
}
