import SiteChrome from "@/components/layout/SiteChrome";
import SiteFrame from "@/components/layout/SiteFrame";
import { analyticsEnabled } from "@/lib/analytics.server";
import { m } from "../../_components/classes";
import MarchSignupFrame from "../../_components/MarchSignupFrame";

// The marches' pages: the site's header and footer around the marches'
// frame, in what every PauseAI UK page has around it. A skip link comes
// first, past the header's links to the page.
export default function MarchLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteChrome analytics={analyticsEnabled()}>
      <SiteFrame
        before={
          <a className={m("skip-link")} href="#main">
            Skip to content
          </a>
        }
      >
        <MarchSignupFrame>{children}</MarchSignupFrame>
      </SiteFrame>
    </SiteChrome>
  );
}
