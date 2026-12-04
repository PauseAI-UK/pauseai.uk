// Every page on the site, for the storyboard (tests/storyboard/): the public
// pages section loads each one; the staff section logs in first.
//
// Static routes come from the filesystem (the same walk app/sitemap.ts does),
// including the unlisted tools and trackers. Dynamic routes are represented by
// one example each: same template, so one instance catches template bugs.
// tests/routes.test.ts fails if a dynamic route has no example here.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { discoverStaticRoutes } from "../app/sitemap";
import { posts } from "@/lib/content/blog";
import { briefings } from "@/lib/content/briefings";
import { people, personSlug } from "@/lib/content/people";

const APP_DIR = join(__dirname, "..", "app");

export const DYNAMIC_EXAMPLES: Record<string, string> = {
  "/blog/[slug]": `/blog/${posts[0].slug}`,
  "/campaigns/briefings/[slug]": `/campaigns/briefings/${briefings[0].slug}`,
  // Jo's campaign, made on the staff site (tests/fixtures/staff-data.sql). The public pages section leaves
  // them out, as its database has no campaign staff made.
  "/campaigns/[slug]": "/campaigns/ban-superintelligence",
  "/campaigns/[slug]/write": "/campaigns/ban-superintelligence/write",
  "/campaigns/[slug]/preview": "/campaigns/ban-superintelligence/preview",
  "/campaigns/[slug]/sent": "/campaigns/ban-superintelligence/sent",
  "/people/[slug]": `/people/${personSlug(people[0])}`,
  // A link that's no one's: the page saying so, as the fixture build has no approved bed's token to show.
  "/pausecon-london-2027/nights/[token]": "/pausecon-london-2027/nights/no-such-link",
  // Without a session this redirects to the login page, which is what the
  // smoke test sees.
  // Jo's account, on All for broadcasts and supporters, with sessions open (tests/fixtures/staff-data.sql).
  "/staff/accounts/[email]": "/staff/accounts/jo%40pauseai.uk",
  "/staff/asks/[slug]": "/staff/asks/winter-reception-dec-2026",
  "/staff/asks/[slug]/edit": "/staff/asks/winter-reception-dec-2026/edit",
  "/staff/campaigns/[slug]": "/staff/campaigns/regulate-letter-pm",
  "/staff/campaigns/[slug]/letter": "/staff/campaigns/support-sobel-bill/letter",
  // Jo's campaign, made on the staff site (tests/fixtures/staff-data.sql).
  "/staff/campaigns/[slug]/edit": "/staff/campaigns/ban-superintelligence/edit",
  // Jo's conference (tests/fixtures/staff-data.sql).
  "/staff/conferences/[slug]": "/staff/conferences/pausecon-london-2027",
  "/staff/conferences/[slug]/edit": "/staff/conferences/pausecon-london-2027/edit",
  "/staff/conferences/[slug]/review": "/staff/conferences/pausecon-london-2027/review",
  "/staff/one-off/[id]": "/staff/one-off/1",
  // The Postgres error in a staff page (tests/fixtures/staff-data.sql).
  "/staff/errors/[id]": "/staff/errors/1",
  // The protest at Parliament, with guests of every kind (tests/fixtures/staff-data.sql).
  "/staff/events/[id]": "/staff/events/evt-fixture-london-protest",
  "/staff/scheduled-jobs/[job]": "/staff/scheduled-jobs/luma",
  "/staff/letters/[id]": "/staff/letters/1",
  "/staff/letters/supporter/[id]": "/staff/letters/supporter/1",
  "/staff/mailings/[id]": "/staff/mailings/1",
  // Edinburgh follow-up's letter to Polly, which she answered (tests/fixtures/staff-data.sql).
  "/staff/mailings/[id]/letters/[letter]": "/staff/mailings/11/letters/38",
  // The supporters mailing, and its first message (tests/fixtures/staff-data.sql).
  "/staff/broadcasts/[id]": "/staff/broadcasts/13",
  "/staff/broadcasts/[id]/[copy]": "/staff/broadcasts/13/1",
  "/staff/politicians/[id]": "/staff/politicians/1",
  "/staff/supporters/import/previous/[id]": "/staff/supporters/import/previous/1",
  "/staff/supporters/[id]": "/staff/supporters/1",
  "/staff/supporters/[id]/erase": "/staff/supporters/1/erase",
  // Jane's contact preferences, by a link she asked for, and by her copy of a broadcast's unsubscribe link
  // (tests/fixtures/staff-data.sql).
  "/contact-preferences/[token]": "/contact-preferences/seed-settings-jane",
  "/contact-preferences/m/[token]": "/contact-preferences/m/seed-unsubscribe-jane",
  // A group of the component gallery (fixture builds only).
  "/gallery/[group]": "/gallery/ui",
};

/** Route patterns with a dynamic segment, e.g. "/blog/[slug]". */
export function discoverDynamicRoutes(dir = APP_DIR, base = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (!entry.isDirectory() || entry.name === "api" || entry.name.startsWith("_")) return [];
    const isGroup = entry.name.startsWith("(") && entry.name.endsWith(")");
    const path = isGroup ? base : `${base}/${entry.name}`;
    // A page under a dynamic segment, such as /staff/supporters/[id]/erase, is dynamic too.
    const here = path.includes("[") && readdirSync(join(dir, entry.name)).includes("page.tsx") ? [path] : [];
    return [...here, ...discoverDynamicRoutes(join(dir, entry.name), path)];
  });
}

export const ROUTES: string[] = [
  ...discoverStaticRoutes(APP_DIR).map((route) => route || "/"),
  ...Object.values(DYNAMIC_EXAMPLES),
].sort();
