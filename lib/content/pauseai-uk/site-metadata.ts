import type { Metadata } from "next";

// PauseAI UK's metadata, every page's unless the page says otherwise: the
// root layout's, and the 404 for an address no page has (app/global-not-found.tsx).
// AI Treaty Now's layout replaces it key by key (app/(sites)/(ai-treaty-now)/layout.tsx).
export const siteMetadata: Metadata = {
  metadataBase: new URL("https://pauseai.uk"),
  title: {
    template: "%s | PauseAI UK",
    default: "PauseAI UK",
  },
  description: "Community-led action for safe and accountable AI across the UK.",
  openGraph: {
    title: "PauseAI UK",
    description: "Community-led action for safe and accountable AI across the UK.",
    images: [{ url: "/images/pauseai-uk/open-graph/open-graph-1200-630.jpg", width: 1200, height: 630 }],
    type: "website",
    url: "https://pauseai.uk/",
  },
  twitter: {
    card: "summary_large_image",
    title: "PauseAI UK",
    description: "Community-led action for safe and accountable AI across the UK.",
    images: ["/images/pauseai-uk/open-graph/open-graph-1600-840.jpg"],
  },
  icons: {
    icon: [
      { url: "/images/pauseai-uk/favicon/favicon-96x96.png", sizes: "96x96", type: "image/png" },
      { url: "/images/pauseai-uk/favicon/favicon.svg", type: "image/svg+xml" },
      { url: "/images/pauseai-uk/favicon/favicon.ico" },
    ],
    apple: { url: "/images/pauseai-uk/favicon/apple-touch-icon.png", sizes: "180x180" },
  },
  manifest: "/images/pauseai-uk/favicon/site.webmanifest",
  other: {
    "apple-mobile-web-app-title": "PauseAI UK",
  },
};
