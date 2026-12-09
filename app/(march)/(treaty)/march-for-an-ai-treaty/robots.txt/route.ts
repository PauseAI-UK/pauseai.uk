import { treatySite } from "@/lib/content/treaty-march";

export const dynamic = "force-static";

/** AI Treaty Now's robots.txt, at /robots.txt on its address (proxy.ts): every page may be read, and its sitemap. */
export function GET() {
  return new Response(`User-Agent: *\nAllow: /\n\nSitemap: ${treatySite.url}/sitemap.xml\n`, {
    headers: { "Content-Type": "text/plain" },
  });
}
