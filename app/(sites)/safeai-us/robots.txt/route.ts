import { freezeSite } from "@/lib/content/safeai-us/march";

export const dynamic = "force-static";

/** Safe AI Alliance US's robots.txt, at /robots.txt on its address (proxy.ts): every page may be read, and its sitemap. */
export function GET() {
  return new Response(`User-Agent: *\nAllow: /\n\nSitemap: ${freezeSite.url}/sitemap.xml\n`, {
    headers: { "Content-Type": "text/plain" },
  });
}
