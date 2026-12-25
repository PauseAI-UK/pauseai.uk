import type { Metadata } from "next";
import { freezeDescription, freezeSite } from "@/lib/content/safeai-us/march";
import { marchNow } from "@/lib/events/march.server";
import { iconsOf } from "@/lib/organisation-icons";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { ALLIANCE_IMAGES } from "@/lib/site-hosts";
import { m } from "../_components/classes";
import MarchSignupFrame from "../_components/MarchSignupFrame";
import FreezeFooter from "./_components/FreezeFooter";
import FreezeHeader from "./_components/FreezeHeader";
import styles from "./freeze.module.css";

// Every key of the root layout's, which are PauseAI UK's, replaced with March to Freeze
// AI's or emptied, so nothing of PauseAI UK's is in the page's
// head: its address, name, icons, preview pictures and web app's manifest.
// Its icons are the Freeze AI logo. Its title and description say when the
// march is as it stands, by its Luma event (marchNow()).
export async function generateMetadata(): Promise<Metadata> {
  const march = await marchNow("freeze-2027-02");
  const description = freezeDescription(march);
  return {
    metadataBase: new URL(freezeSite.url),
    title: { absolute: `${march.name} — ${march.dateShort}, ${march.city}` },
    description,
    alternates: { canonical: "/" },
    openGraph: {
      title: `${march.name} — ${march.dateLong}`,
      description,
      type: "website",
      url: "/",
      siteName: freezeSite.name,
      // The wide one first, as that's the one an app takes if it shows only one.
      images: [previewPicture(1200, 630), previewPicture(1080, 1080)],
    },
    twitter: { card: "summary_large_image", title: march.name, description, images: [previewPicture(1600, 840)] },
    icons: iconsOf(ALLIANCE_ORGANISATION),
    manifest: null,
    other: { "apple-mobile-web-app-title": freezeSite.name },
  };
}

// March to Freeze AI's site, at the root of its own address (proxy.ts): its own
// bar across the top, with the march's name, then the marches' frame, in its own
// colours, and its own footer. Nothing of PauseAI UK's, whose pages have their header, footer,
// analytics and cookie consent from their own sections' layouts. A skip link
// comes first, to the page.
export default function FreezeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${styles.colours} ${styles.site}`}>
      <a className={m("skip-link")} href="#main">
        Skip to content
      </a>
      <FreezeHeader />
      <MarchSignupFrame>{children}</MarchSignupFrame>
      <FreezeFooter />
    </div>
  );
}

// The link preview's picture at each size, all crops of one 1920×1080 picture:
// the whole width for Open Graph's 1200×630 and X's 1600×840, and the middle
// for a square. The march's name, date and cities are drawn in it, so it
// doesn't follow Luma.
function previewPicture(width: number, height: number) {
  return {
    url: `${ALLIANCE_IMAGES}/open-graph/open-graph-${width}-${height}.jpg`,
    width,
    height,
    alt: "March to Freeze AI. March 13th. Join us in San Francisco, London and more.",
  };
}
