import type { Metadata } from "next";
import type { Organisation } from "./organisations";
import { folderOf } from "./site-hosts";

// An organisation's own icons, for a browser's tab and a phone's home
// screen: the same four files in each one's pictures, in favicon/. Its staff
// pages name them, and so does a public site whose pages aren't under the
// root layout's, which are PauseAI UK's. `npm run icons` makes them from a
// logo.

/** An organisation's icons, as a page's metadata names them. */
export function iconsOf(organisation: Organisation): NonNullable<Metadata["icons"]> {
  const folder = `${folderOf(organisation)}/images/favicon`;
  return {
    icon: [
      { url: `${folder}/favicon-96x96.png`, sizes: "96x96", type: "image/png" },
      { url: `${folder}/favicon.svg`, type: "image/svg+xml" },
      { url: `${folder}/favicon.ico` },
    ],
    apple: { url: `${folder}/apple-touch-icon.png`, sizes: "180x180" },
  };
}
