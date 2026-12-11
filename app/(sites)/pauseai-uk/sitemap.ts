import { readdirSync } from "fs";
import { join } from "path";
import type { MetadataRoute } from "next";
import { BLOG, posts } from "@/lib/content/pauseai-uk/blog";
import { BRIEFINGS, briefings } from "@/lib/content/pauseai-uk/briefings";
import { people, personSlug } from "@/lib/content/pauseai-uk/people";
import type { BlogPost, PostSection } from "@/lib/content/pauseai-uk/posts";
import { site } from "@/lib/content/pauseai-uk/site";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";

// Walks a folder of app/ for page.tsx files, skipping api/ (not a page), dynamic
// segments like [slug] (those are added separately below, from the data
// that actually drives generateStaticParams), and private folders like
// _components (excluded from routing by Next). Route groups like
// (marketing) are recursed into but don't contribute a URL segment,
// matching how Next strips them from the real route.
export function discoverStaticRoutes(dir: string, base = ""): string[] {
  const routes: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "api" || entry.name.startsWith("[") || entry.name.startsWith(".") || entry.name.startsWith("_"))
      continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      const isRouteGroup = entry.name.startsWith("(") && entry.name.endsWith(")");
      routes.push(...discoverStaticRoutes(path, isRouteGroup ? base : `${base}/${entry.name}`));
    } else if (entry.name === "page.tsx") {
      routes.push(base);
    }
  }
  return routes;
}

// Real pages that should stay out of the sitemap: unlisted volunteer tools,
// each campaign's write, preview and sent pages, which only make sense after
// finding the MP, the component gallery and the page that breaks, which
// only fixture builds have.
export const HIDDEN_ROUTES = [
  "/broken",
  "/campaigns/regulate-letter-pm/preview",
  "/campaigns/regulate-letter-pm/sent",
  "/campaigns/regulate-letter-pm/write",
  "/campaigns/support-sobel-bill/preview",
  "/campaigns/support-sobel-bill/sent",
  "/campaigns/support-sobel-bill/write",
  "/gallery",
  "/tools",
  "/tools/collateral",
  "/tools/qr",
  "/trackers",
  "/trackers/2026-09-26-flyering",
  "/trackers/2026-10-10-flyering",
  "/trackers/2026-10-25-flyering",
  "/trackers/2026-10-31-flyering",
];

/** PauseAI UK's pages, the sitemap's (lib/site-hosts.ts, folderOf()). */
export const PAGES = join(process.cwd(), "app", "(sites)", PAUSEAI_UK_ORGANISATION.slug);

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes = discoverStaticRoutes(PAGES)
    .filter((path) => !HIDDEN_ROUTES.includes(path))
    .sort();

  const staticEntries: MetadataRoute.Sitemap = staticRoutes.map((path) => ({
    url: `${site.url}${path}`,
  }));

  const postEntries = (list: BlogPost[], section: PostSection): MetadataRoute.Sitemap =>
    list.map((post) => ({
      url: `${site.url}${section.path}/${post.slug}`,
      lastModified: new Date(post.date),
    }));

  const peopleEntries: MetadataRoute.Sitemap = people.map((person) => ({
    url: `${site.url}/people/${personSlug(person)}`,
  }));

  return [...staticEntries, ...postEntries(posts, BLOG), ...postEntries(briefings, BRIEFINGS), ...peopleEntries];
}
