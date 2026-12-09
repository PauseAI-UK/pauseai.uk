import NotFoundMain from "@/components/layout/NotFoundMain";
import SiteFrame from "@/components/layout/SiteFrame";

// A tool's page that can't find what it's for, such as the gallery outside a
// fixture build: the site's header and footer around the 404, which the
// section's layout has drawn already (SiteFrame draws them once).
export default function ToolsNotFound() {
  return (
    <SiteFrame>
      <NotFoundMain />
    </SiteFrame>
  );
}
