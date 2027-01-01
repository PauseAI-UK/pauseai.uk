// Every page on the site, for the storyboard (tests/storyboard/): the public
// pages section loads each one; the staff section logs in first.
//
// Static routes come from the filesystem (the same walk PauseAI UK's sitemap does),
// each at the address a fixture build serves it at (pathOnAnyAddress()),
// including the unlisted tools and trackers. Dynamic routes are represented by
// one example each: same template, so one instance catches template bugs.
// tests/routes.test.ts fails if a dynamic route has no example here.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { discoverStaticRoutes } from "../app/(sites)/pauseai-uk/sitemap";
import { pathOnAnyAddress } from "@/lib/site-hosts";
import { posts } from "@/lib/content/pauseai-uk/blog";
import { briefings } from "@/lib/content/pauseai-uk/briefings";
import { people, personSlug } from "@/lib/content/pauseai-uk/people";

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
  "/pausecon-uk-2027/nights/[token]": "/pausecon-uk-2027/nights/no-such-link",
  // Without a session this redirects to the login page, which is what the
  // smoke test sees.
  // Jo's account, on All for broadcasts and supporters, with sessions open (tests/fixtures/staff-data.sql).
  "/staff/admin/accounts/[email]": "/staff/admin/accounts/jo%40pauseai.uk",
  "/staff/politicians/asks/[slug]": "/staff/politicians/asks/winter-reception-dec-2026",
  "/staff/politicians/asks/[slug]/edit": "/staff/politicians/asks/winter-reception-dec-2026/edit",
  "/staff/supporters/campaigns/[slug]": "/staff/supporters/campaigns/regulate-letter-pm",
  "/staff/supporters/campaigns/[slug]/letter": "/staff/supporters/campaigns/support-sobel-bill/letter",
  // Jo's campaign, made on the staff site (tests/fixtures/staff-data.sql).
  "/staff/supporters/campaigns/[slug]/edit": "/staff/supporters/campaigns/ban-superintelligence/edit",
  // Jo's conference (tests/fixtures/staff-data.sql).
  "/staff/outreach/conferences/[id]": "/staff/outreach/conferences/1",
  "/staff/outreach/conferences/[id]/edit": "/staff/outreach/conferences/1/edit",
  "/staff/outreach/conferences/[id]/review": "/staff/outreach/conferences/1/review",
  "/staff/politicians/correspondence/one-off/[id]": "/staff/politicians/correspondence/one-off/1",
  // The Postgres error in a staff page (tests/fixtures/staff-data.sql).
  "/staff/admin/errors/[id]": "/staff/admin/errors/1",
  // The protest at Parliament, with guests of every kind (tests/fixtures/staff-data.sql).
  "/staff/outreach/events/[id]": "/staff/outreach/events/evt-fixture-london-protest",
  "/staff/admin/scheduled-jobs/[job]": "/staff/admin/scheduled-jobs/luma",
  "/staff/supporters/campaigns/letters/[id]": "/staff/supporters/campaigns/letters/1",
  "/staff/supporters/people/[id]/letters": "/staff/supporters/people/1/letters",
  "/staff/politicians/mailings/[id]": "/staff/politicians/mailings/1",
  // Edinburgh follow-up's letter to Polly, which she answered (tests/fixtures/staff-data.sql).
  "/staff/politicians/mailings/[id]/letters/[letter]": "/staff/politicians/mailings/11/letters/38",
  // The supporters mailing, and its first message (tests/fixtures/staff-data.sql).
  "/staff/supporters/broadcasts/[id]": "/staff/supporters/broadcasts/13",
  "/staff/supporters/broadcasts/[id]/[copy]": "/staff/supporters/broadcasts/13/1",
  "/staff/politicians/people/[id]": "/staff/politicians/people/1",
  "/staff/supporters/import-sign-ups/previous/[id]": "/staff/supporters/import-sign-ups/previous/1",
  "/staff/supporters/people/[id]": "/staff/supporters/people/1",
  "/staff/supporters/people/[id]/erase": "/staff/supporters/people/1/erase",
  // Jane's contact preferences, by a link she asked for, and by her copy of a broadcast's unsubscribe link
  // (tests/fixtures/staff-data.sql).
  "/contact-preferences/[token]": "/contact-preferences/seed-settings-jane",
  "/contact-preferences/m/[token]": "/contact-preferences/m/seed-unsubscribe-jane",
  // Dana's contact preferences at March to Freeze AI, by a link she asked for, and by her copy of its email's unsubscribe
  // link (tests/fixtures/staff-data-linked.sql).
  "/safeai-us/contact-preferences/[token]": "/safeai-us/contact-preferences/seed-settings-treaty",
  "/safeai-us/contact-preferences/m/[token]": "/safeai-us/contact-preferences/m/seed-unsubscribe-treaty",
  // An address March to Freeze AI hasn't got: its own 404, under its header, which the proxy shows at its address.
  "/safeai-us/[...missing]": "/safeai-us/missing",
  // A link to sign the letter that's no one's: the page saying it no longer works.
  "/cambridge/open-letter/sign/[token]": "/cambridge/open-letter/sign/no-such-link",
  "/oxford/open-letter/sign/[token]": "/oxford/open-letter/sign/no-such-link",
  // A group of the component gallery (fixture builds only).
  "/gallery/[group]": "/gallery/ui",
};

/** Route patterns with a dynamic segment, e.g. "/blog/[slug]". */
export function discoverDynamicRoutes(dir = APP_DIR, base = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (!entry.isDirectory() || entry.name === "api" || entry.name.startsWith("_")) return [];
    const isGroup = entry.name.startsWith("(") && entry.name.endsWith(")");
    const path = isGroup ? base : `${base}/${entry.name}`;
    // A page under a dynamic segment, such as /staff/supporters/people/[id]/erase, is dynamic too.
    const here =
      path.includes("[") && readdirSync(join(dir, entry.name)).includes("page.tsx") ? [pathOnAnyAddress(path)] : [];
    return [...here, ...discoverDynamicRoutes(join(dir, entry.name), path)];
  });
}

export const ROUTES: string[] = [
  ...discoverStaticRoutes(APP_DIR).map((route) => pathOnAnyAddress(route || "/")),
  ...Object.values(DYNAMIC_EXAMPLES),
].sort();

/** The staff interface, which nothing links to. */
export function isStaffRoute(path: string): boolean {
  return path === "/staff" || path.startsWith("/staff/");
}
