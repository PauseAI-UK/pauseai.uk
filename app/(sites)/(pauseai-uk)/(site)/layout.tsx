import SiteChrome from "@/components/layout/SiteChrome";
import SiteFrame from "@/components/layout/SiteFrame";
import { analyticsEnabled } from "@/lib/analytics.server";

// Public pages: the site header, then the page, then the footer, in what
// every PauseAI UK page has around it.
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteChrome analytics={analyticsEnabled()}>
      <SiteFrame>{children}</SiteFrame>
    </SiteChrome>
  );
}
