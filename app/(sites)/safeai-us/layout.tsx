import type { Metadata } from "next";
import { freezeDescription, freezeSite } from "@/lib/content/safeai-us/march";
import { marchNow } from "@/lib/events/march.server";
import { iconsOf } from "@/lib/organisation-icons";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { m } from "../_components/classes";
import MarchSignupFrame from "../_components/MarchSignupFrame";
import FreezeHeader from "./_components/FreezeHeader";
import styles from "./freeze.module.css";

// Every key of the root layout's, which are PauseAI UK's, replaced with Safe
// AI Alliance US's or emptied, so nothing of PauseAI UK's is in the page's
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
    },
    twitter: { card: "summary", title: march.name, description },
    icons: iconsOf(ALLIANCE_ORGANISATION),
    manifest: null,
    other: { "apple-mobile-web-app-title": freezeSite.name },
  };
}

// Safe AI Alliance US's site, at the root of its own address (proxy.ts): its own
// bar across the top, with the march's name, then the marches' frame, in its own
// colours. Nothing of PauseAI UK's, whose pages have their header, footer,
// analytics and cookie consent from their own sections' layouts. A skip link
// comes first, to the page.
export default function FreezeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.colours}>
      <a className={m("skip-link")} href="#main">
        Skip to content
      </a>
      <FreezeHeader />
      <MarchSignupFrame>{children}</MarchSignupFrame>
    </div>
  );
}
