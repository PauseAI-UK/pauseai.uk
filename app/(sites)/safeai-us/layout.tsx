import type { Metadata } from "next";
import { freezeDescription, freezeMarch, freezeSite } from "@/lib/content/safeai-us/march";
import { iconsOf } from "@/lib/organisation-icons";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { m } from "../_components/classes";
import MarchSignupFrame from "../_components/MarchSignupFrame";
import FreezeHeader from "./_components/FreezeHeader";
import styles from "./freeze.module.css";

// Every key of the root layout's, which are PauseAI UK's, replaced with Safe
// AI Alliance US's or emptied, so nothing of PauseAI UK's is in the page's
// head: its address, name, icons, preview pictures and web app's manifest.
// Its icons are the Freeze AI logo.
export const metadata: Metadata = {
  metadataBase: new URL(freezeSite.url),
  title: { absolute: `${freezeMarch.name} — ${freezeMarch.dateShort}, ${freezeMarch.city}` },
  description: freezeDescription,
  alternates: { canonical: "/" },
  openGraph: {
    title: `${freezeMarch.name} — ${freezeMarch.dateLong}`,
    description: freezeDescription,
    type: "website",
    url: "/",
    siteName: freezeSite.name,
  },
  twitter: { card: "summary", title: freezeMarch.name, description: freezeDescription },
  icons: iconsOf(ALLIANCE_ORGANISATION),
  manifest: null,
  other: { "apple-mobile-web-app-title": freezeSite.name },
};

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
