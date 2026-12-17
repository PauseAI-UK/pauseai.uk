import type { ReactNode } from "react";
import { preload } from "react-dom";
import "@/styles/tokens.css";
import "@/styles/base.css";
import ErrorReporter from "@/components/layout/ErrorReporter";
import { siteMetadata } from "@/lib/content/pauseai-uk/site-metadata";

// PauseAI UK's, which Safe AI Alliance US's layout replaces key by key
// (app/(sites)/safeai-us/layout.tsx).
export const metadata = siteMetadata;

// Inter, the text font, and Lato, the display font, are declared in
// styles/tokens.css, each in Latin files, which every page needs, and files of
// accented letters, which a browser fetches only for a page that has them.
const LATIN_FONTS = [
  "/fonts/inter-latin-wght-normal.woff2",
  "/fonts/lato-subset-latin-700.woff2",
  "/fonts/lato-subset-latin-900.woff2",
];

/**
 * The document every page of both sites is in, and the 404 for an address no
 * page has (global-not-found.tsx): its fonts, styles and error reporting.
 * What PauseAI UK's pages have around them, its analytics and cookie consent
 * among it, is SiteChrome, which each of its sections' layouts draws and Safe
 * AI Alliance US's page hasn't.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  // Fetched with the page rather than once the stylesheet has asked for it. A
  // font is always fetched without credentials, which `crossOrigin` matches.
  LATIN_FONTS.forEach((font) => preload(font, { as: "font", type: "font/woff2", crossOrigin: "anonymous" }));
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body suppressHydrationWarning>
        {children}
        <ErrorReporter />
      </body>
    </html>
  );
}
