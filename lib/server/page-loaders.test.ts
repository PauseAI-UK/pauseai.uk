import { beforeEach, expect, it, vi } from "vitest";
import { eventsFilterProblems } from "@/lib/events/filter-problems.server";
import { EVENTS_LIST, eventsSearch } from "@/lib/events/list-search";
import { politiciansFilterProblems } from "@/lib/politicians/filter-problems.server";
import { POLITICIANS_LIST } from "@/lib/politicians/list-search";
import { supportersFilterProblems } from "@/lib/supporters/filter-problems.server";
import { SUPPORTERS_LIST } from "@/lib/supporters/supporters-list";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { newRequest } from "@/tests/request-cache";
import { askToEdit, listAsks } from "@/lib/asks/records.server";
import { getCampaignSummary } from "@/lib/campaigns/campaigns.server";
import { query } from "./db.server";
import { getPauseaiLetter, getSupporterLetter } from "@/lib/letters/records.server";
import { getPolitician, listParties } from "@/lib/politicians/records.server";
import { politicianAliases } from "@/lib/politicians/aliases.server";
import { politicianBook } from "@/lib/letters/book.server";
import { savedFiltersState } from "./saved-filters.server";
import { eventsPage } from "@/lib/events/list-page.server";
import { getSupporter, supporterChoices } from "@/lib/supporters/records.server";

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache: (await import("@/tests/request-cache")).cache,
}));
vi.mock("./db.server", async (original) => {
  const db = await original<typeof import("./db.server")>();
  return { ...db, query: vi.fn(db.query) };
});

const queries = () => vi.mocked(query).mock.calls.length;

// What each staff page loads both for its metadata and for itself, each call
// with its own objects, as Next passes each its own search parameters.
const PAGES: [string, () => Promise<unknown>][] = [
  ["a politician's", () => getPolitician(1)],
  ["an ask's form", () => askToEdit("deepmind-letter")],
  ["a campaign's", () => getCampaignSummary("deepmind-letter")],
  ["a supporter's, their letters' and their erasure's", () => getSupporter(1)],
  ["a supporter's letter's", () => getSupporterLetter(1)],
  ["a mailing's letter's", () => getPauseaiLetter(1, 1)],
  [
    "the supporters list's",
    () => Promise.all([savedFiltersState(SUPPORTERS_LIST, supportersFilterProblems, {}), supporterChoices()]),
  ],
  [
    "the politicians list's",
    () => Promise.all([savedFiltersState(POLITICIANS_LIST, politiciansFilterProblems, {}), listAsks(), listParties()]),
  ],
  [
    "the events page's",
    async () => {
      await savedFiltersState(EVENTS_LIST, eventsFilterProblems, {});
      return eventsPage(eventsSearch({}).filter, true);
    },
  ],
];

describeWithDatabase("the staff pages' loaders", () => {
  useTestDatabase();
  beforeEach(newRequest);

  it.each(PAGES)("query %s data once a request, for its metadata and the page both", async (_, load) => {
    const before = queries();
    await load();
    const once = queries() - before;
    expect(once).toBeGreaterThan(0);
    await load();
    expect(queries() - before).toBe(once);
    newRequest();
    await load();
    expect(queries() - before).toBe(2 * once);
  });

  it("reads the politician book once a request, for a politician's correspondence and aliases both", async () => {
    await politicianBook();
    const before = queries();
    await politicianAliases({ id: 1, name: "Jane Smith", house: "commons", constituency: null, email: null });
    const asked = vi
      .mocked(query)
      .mock.calls.slice(before)
      .map(([statement]) => String(statement));
    expect(asked.filter((sql) => sql.includes("FROM politician_domains") && !sql.includes("WHERE"))).toEqual([]);
  });
});
