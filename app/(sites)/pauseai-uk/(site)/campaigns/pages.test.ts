import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CODE_CAMPAIGNS } from "@/lib/content/pauseai-uk/campaigns";
import { OTHER_CAMPAIGN_PAGES } from "@/lib/campaigns/campaign-slug";

// A campaign's page can move on to another's, and goes on to writing the
// letter, its preview and then "sent". Each of the code's campaigns has a
// page of its own, with its own words, and every campaign with a page on
// the site shares the other three, at [slug].
describe("campaign pages", () => {
  it("exist for every campaign in the code, and the steps after it for every campaign", () => {
    for (const slug of CODE_CAMPAIGNS) expect(existsSync(join(import.meta.dirname, slug, "page.tsx")), slug).toBe(true);
    for (const page of ["page.tsx", "write/page.tsx", "preview/page.tsx", "sent/page.tsx"])
      expect(existsSync(join(import.meta.dirname, "[slug]", page)), page).toBe(true);
  });

  // A campaign staff make takes its page from app/(sites)/pauseai-uk/(site)/campaigns/[slug], and its staff pages from
  // /staff/supporters/campaigns/[slug], so never a name a page in the code has beside them (lib/campaigns/campaign-slug.ts).
  it("name every page beside a campaign's, so a campaign staff make doesn't take its name", () => {
    const staff = join(process.cwd(), "app", "(staff)", "staff", "(signed-in)", "supporters", "campaigns");
    const beside = [import.meta.dirname, staff].flatMap((dir) =>
      readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !/^[_[(]/.test(entry.name))
        .map((entry) => entry.name),
    );
    const named = new Set<string>([...CODE_CAMPAIGNS, ...OTHER_CAMPAIGN_PAGES]);
    expect(beside.filter((name) => !named.has(name))).toEqual([]);
    expect(OTHER_CAMPAIGN_PAGES.filter((name) => !beside.includes(name))).toEqual([]);
  });
});
