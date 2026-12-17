import RootLayout from "./layout";
import NotFoundMain from "@/components/layout/NotFoundMain";
import SiteChrome from "@/components/layout/SiteChrome";
import SiteFrame from "@/components/layout/SiteFrame";
import { analyticsEnabled } from "@/lib/analytics.server";
import { siteMetadata } from "@/lib/content/pauseai-uk/site-metadata";

export const metadata = siteMetadata;

// An address no page has: PauseAI UK's 404. Next sends it without any
// layout, so it draws the root layout itself. It isn't a root not-found.tsx, which Next
// would send with every page, Safe AI Alliance US's among them. Safe AI Alliance US's
// addresses never get here: its proxy sends them to its own 404 (proxy.ts).
export default function GlobalNotFound() {
  return (
    <RootLayout>
      <SiteChrome analytics={analyticsEnabled()}>
        <SiteFrame>
          <NotFoundMain />
        </SiteFrame>
      </SiteChrome>
    </RootLayout>
  );
}
