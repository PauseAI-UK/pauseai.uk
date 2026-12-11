import type { Metadata } from "next";
import { treatyDescription, treatyMarch, treatySite } from "@/lib/content/ai-treaty-now/march";
import { TREATY_IMAGES } from "@/lib/site-hosts";
import { m } from "../_components/classes";
import MarchSignupFrame from "../_components/MarchSignupFrame";
import TreatyHeader from "./_components/TreatyHeader";
import styles from "./treaty.module.css";

// Every key of the root layout's, which are PauseAI UK's, replaced with AI
// Treaty Now's or emptied, so nothing of PauseAI UK's is in the page's head:
// its address, name, icons, preview pictures and web app's manifest.
export const metadata: Metadata = {
  metadataBase: new URL(treatySite.url),
  title: { absolute: `${treatyMarch.name} — ${treatyMarch.dateShort}, ${treatyMarch.city}` },
  description: treatyDescription,
  alternates: { canonical: "/" },
  openGraph: {
    title: `${treatyMarch.name} — ${treatyMarch.dateLong}`,
    description: treatyDescription,
    type: "website",
    url: "/",
    siteName: treatySite.name,
  },
  twitter: { card: "summary", title: treatyMarch.name, description: treatyDescription },
  icons: {
    icon: [
      { url: `${TREATY_IMAGES}/favicon/favicon-96x96.png`, sizes: "96x96", type: "image/png" },
      { url: `${TREATY_IMAGES}/favicon/favicon.svg`, type: "image/svg+xml" },
      { url: `${TREATY_IMAGES}/favicon/favicon.ico` },
    ],
    apple: { url: `${TREATY_IMAGES}/favicon/apple-touch-icon.png`, sizes: "180x180" },
  },
  manifest: null,
  other: { "apple-mobile-web-app-title": treatySite.name },
};

// AI Treaty Now's site, at the root of its own address (proxy.ts): its own
// bar across the top, with its logo, then the marches' frame, in its own
// colours. Nothing of PauseAI UK's, whose pages have their header, footer,
// analytics and cookie consent from their own sections' layouts. A skip link
// comes first, to the page.
export default function TreatyLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.colours}>
      <a className={m("skip-link")} href="#main">
        Skip to content
      </a>
      <TreatyHeader />
      <MarchSignupFrame>{children}</MarchSignupFrame>
    </div>
  );
}
