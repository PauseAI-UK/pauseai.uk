import type { Metadata } from "next";
import { cookies } from "next/headers";
import StaffShell from "@/components/layout/StaffShell";
import { analyticsEnabled } from "@/lib/analytics.server";
import type { Organisation } from "@/lib/organisations";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { staffTabTitles } from "@/lib/staff-vocabulary";
import { NAV_FOLD_KEY, navFoldOf } from "@/lib/staff-nav";

// The staff interface (/staff): no site header or footer, no analytics,
// kept out of search, in the accent, under the name and with the icons of
// the organisation whose address the request was made to (StaffShell,
// staffTabTitles()). Every page here calls requireStaff().
// Whether the sidebar is folded is drawn on the server, from its cookie
// (lib/staff-nav.ts).
export async function generateMetadata(): Promise<Metadata> {
  const organisation = await currentOrganisation();
  return {
    title: staffTabTitles(organisation),
    robots: { index: false, follow: false },
    icons: iconsOf(organisation),
  };
}

/** The organisation's own icons, in its pictures' favicon/ folder, over the root layout's, which are PauseAI UK's. */
function iconsOf(organisation: Organisation): Metadata["icons"] {
  const folder = `/${organisation.slug}/images/favicon`;
  return {
    icon: [
      { url: `${folder}/favicon-96x96.png`, sizes: "96x96", type: "image/png" },
      { url: `${folder}/favicon.svg`, type: "image/svg+xml" },
      { url: `${folder}/favicon.ico` },
    ],
    apple: { url: `${folder}/apple-touch-icon.png`, sizes: "180x180" },
  };
}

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
