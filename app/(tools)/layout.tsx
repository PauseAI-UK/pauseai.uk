import NoAnalytics from "@/components/layout/NoAnalytics";
import SiteChrome from "@/components/layout/SiteChrome";
import SiteFrame from "@/components/layout/SiteFrame";
import { analyticsEnabled } from "@/lib/analytics.server";

// Unlisted volunteer tools and trackers (hidden from the sitemap): the site
// header and footer, and no analytics, in what every PauseAI UK page has
// around it.
export default function ToolsLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteChrome analytics={analyticsEnabled()}>
      <SiteFrame after={<NoAnalytics />}>{children}</SiteFrame>
    </SiteChrome>
  );
}
