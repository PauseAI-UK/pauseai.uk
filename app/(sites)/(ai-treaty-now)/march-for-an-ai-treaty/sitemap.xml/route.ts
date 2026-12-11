import { treatySite } from "@/lib/content/ai-treaty-now/march";

export const dynamic = "force-static";

/** AI Treaty Now's sitemap, at /sitemap.xml on its address (proxy.ts): its one page. */
export function GET() {
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url>\n<loc>${treatySite.url}/</loc>\n</url>\n</urlset>\n`;
  return new Response(xml, { headers: { "Content-Type": "application/xml" } });
}
