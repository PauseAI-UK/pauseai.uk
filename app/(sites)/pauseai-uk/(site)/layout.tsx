import MarchBanner from "@/components/layout/MarchBanner";
import SiteChrome from "@/components/layout/SiteChrome";
import SiteFrame from "@/components/layout/SiteFrame";
import { analyticsEnabled } from "@/lib/analytics.server";
import { marchBanner } from "@/lib/content/pauseai-uk/march";

// Public pages: the site header, the march banner, then the page, then the footer, in what
// every PauseAI UK page has around it.
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteChrome analytics={analyticsEnabled()}>
      <SiteFrame after={<MarchBanner {...marchBanner} />}>{children}</SiteFrame>
    </SiteChrome>
  );
}
