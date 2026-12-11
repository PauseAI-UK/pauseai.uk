import { site } from "@/lib/content/pauseai-uk/site";

export const dynamic = "force-static";

/** PauseAI UK's robots.txt, at /robots.txt on its address (proxy.ts): every page but the API may be read, and its sitemap. */
export function GET() {
  return new Response(`User-Agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${site.url}/sitemap.xml\n`, {
    headers: { "Content-Type": "text/plain" },
  });
}
