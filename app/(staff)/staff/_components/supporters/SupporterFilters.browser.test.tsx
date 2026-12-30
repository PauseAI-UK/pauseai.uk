import { staffHref } from "@/lib/staff-links";
import { SUPPORTER_BADGES } from "@/lib/supporters/supporters";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { listOrder } from "@/lib/supporters/list-filters";
import SupporterFilters from "./SupporterFilters";
import { supportersSearch } from "@/lib/supporters/list-search";
import { chips, menu } from "@/tests/browser/staff";
import { supportersCopy } from "./copy";
import { politiciansCopy } from "../politicians/copy";
import { tipOf } from "@/tests/browser/tip";

describe("SupporterFilters", () => {
  const copy = supportersCopy.supporters;
  const events = [
    { id: "evt-1", name: "Leeds social", startAt: new Date("2026-10-20T18:00:00Z"), timeZone: null },
    { id: "evt-2", name: "Oxford talk", startAt: new Date("2026-10-12T18:00:00Z"), timeZone: null },
  ];
  const mps = [{ id: 7, name: "Mo Manchester", constituency: "Manchester Central" }];
  const campaigns = [
    { slug: "made-by-staff", title: "Made by staff", lastLetterAt: new Date("2026-11-03T10:00:00Z"), onSite: true },
    { slug: "no-letters", title: "No letters", lastLetterAt: null, onSite: true },
  ];
  const choices = { badges: SUPPORTER_BADGES, events, campaigns, mps };
  const none = { badges: SUPPORTER_BADGES, events: [], campaigns: [], mps: [] };

  // A list's value by text: a yes to each of its topics that goes by it.
  const textLuma = "text:newsletter:yes text:events:yes";
  const textLumaParam = "text%3Anewsletter%3Ayes+text%3Aevents%3Ayes";

  it("has a chip for each way Consent finds and each it leaves out, the way's icon before its lists", async () => {
    const { filter, ...search } = supportersSearch({
      activity: "registered",
      contact: ["email:newsletter:yes", `!${textLuma}`, "email:volunteering:yes", "email:newsletter:asked"],
      erased: "1",
    });
    void filter;
    await render(<SupporterFilters organisation={PAUSEAI_UK_ORGANISATION} search={search} choices={choices} />);
    const { lists, wayChips } = copy.filters;
    const label = copy.columns.subscriptions;
    // Consent's chips first, in its own place, each named for its way: those it finds, then those it leaves out; a
    // value it doesn't know, alone, by the filter's name. Then the "?" of what each list means.
    expect(chips()).toEqual([
      `${wayChips.email}: ${staffVocabulary.filters.anyOf([lists.updates, lists.volunteering])}`,
      `${label}: email:newsletter:asked`,
      staffVocabulary.filters.notChip(wayChips.text, lists["updates-luma"]),
      `${copy.columns.badges}: ${copy.badges.registered}`,
    ]);
    const emails = [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith(wayChips.email))!;
    expect(emails.querySelector("svg")).not.toBeNull();
    // Several, from a link, so its menu opens as boxes: email's lists alone. It can turn them all to left out, but
    // offers no "+ Add" or "Just one", as each list includes those it should.
    const found = await menu(new RegExp(`^${wayChips.email}:\\s+${lists.updates} or`));
    const box = document.querySelector("[popover]:popover-open")!;
    expect(
      [...box.querySelectorAll("input[type=checkbox]")].map((input) => (input as HTMLInputElement).checked),
    ).toEqual([true, false, true]);
    expect(box.textContent).not.toContain(staffVocabulary.filters.justOne);
    expect(found).toContainEqual([
      staffVocabulary.filters.exceptThese,
      `${staffHref.supporters}?activity=registered&contact=%21${textLumaParam}&contact=email%3Anewsletter%3Aasked&contact=%21email%3Anewsletter%3Ayes&contact=%21email%3Avolunteering%3Ayes`,
    ]);
    // The one left out swaps to any list no other chip has, still left out, and can turn to found.
    const out = await menu(staffVocabulary.filters.notChip(wayChips.text, lists["updates-luma"]));
    const keeping = `${staffHref.supporters}?activity=registered&contact=email%3Anewsletter%3Ayes&contact=email%3Avolunteering%3Ayes&contact=email%3Anewsletter%3Aasked`;
    expect(out).toContainEqual([lists.updates, `${keeping}&contact=%21text%3Anewsletter%3Ayes`]);
    expect(out.map(([words]) => words)).toContain(staffVocabulary.filters.onlyThis);
    expect(out.map(([words]) => words)).not.toContain(staffVocabulary.filters.addChoice);
    expect(out.at(-1)).toEqual([staffVocabulary.filters.remove, keeping]);
    // + Filter doesn't offer it; Except does, but for those it has.
    expect((await menu(staffVocabulary.filters.add)).map(([words]) => words)).not.toContain(lists.volunteering);
    const except = await menu(staffVocabulary.filters.except);
    expect(except).toContainEqual([
      lists["updates-luma"],
      `${keeping}&contact=%21${textLumaParam}&contact=%21email%3Anewsletter%3Ayes+email%3Aevents%3Ayes`,
    ]);
  });

  it("keeps Consent's own button while it only leaves out, a list chosen there keeping those", async () => {
    const { filter, ...search } = supportersSearch({ contact: `!${textLuma}` });
    void filter;
    await render(<SupporterFilters organisation={PAUSEAI_UK_ORGANISATION} search={search} choices={none} />);
    const label = copy.columns.subscriptions;
    const { lists, wayChips } = copy.filters;
    expect(chips()).toEqual([staffVocabulary.filters.notChip(wayChips.text, lists["updates-luma"])]);
    expect(await menu(new RegExp(`^${label}$`))).toContainEqual([
      lists.updates,
      `${staffHref.supporters}?contact=%21${textLumaParam}&contact=email%3Anewsletter%3Ayes`,
    ]);
  });

  it("puts what Consent finds before what it leaves out, whichever came first", async () => {
    const { filter, ...search } = supportersSearch({ contact: [`!${textLuma}`, "email:newsletter:yes"] });
    void filter;
    await render(<SupporterFilters organisation={PAUSEAI_UK_ORGANISATION} search={search} choices={none} />);
    const { lists, wayChips } = copy.filters;
    expect(chips()).toEqual([
      `${wayChips.email}: ${lists.updates}`,
      staffVocabulary.filters.notChip(wayChips.text, lists["updates-luma"]),
    ]);
  });

  it("while choosing who a broadcast goes to, locks the lists it finds, not those it leaves out", async () => {
    const { lists, wayChips } = copy.filters;
    const { filter, ...search } = supportersSearch({
      contact: ["email:newsletter:yes", `!${textLuma}`],
      near: "LS1",
      broadcast: "3",
    });
    void filter;
    await render(
      <SupporterFilters organisation={PAUSEAI_UK_ORGANISATION} search={search} choices={choices} lockConsent />,
    );
    const locked = [...document.querySelectorAll("[class*=locked]")];
    expect(locked.map((chip) => chip.textContent)).toEqual([`${wayChips.email}: ${lists.updates}`]);
    expect(locked[0].tagName).toBe("SPAN");
    expect(tipOf(locked[0])).toBe(supportersCopy.consentLocked);
    // Its padlock at the end.
    expect(locked[0].querySelector("svg:last-child[class*=lockIcon]")).not.toBeNull();
    // The one left out opens, with no turning to found, and goes on its own.
    const out = await menu(staffVocabulary.filters.notChip(wayChips.text, lists["updates-luma"]));
    expect(out.map(([words]) => words)).not.toContain(staffVocabulary.filters.onlyThis);
    expect(out.at(-1)).toEqual([
      staffVocabulary.filters.remove,
      `${staffHref.supporters}?contact=email%3Anewsletter%3Ayes&near=LS1&broadcast=3`,
    ]);
    // + Filter doesn't offer Consent; Except does.
    expect((await menu(staffVocabulary.filters.add)).map(([words]) => words)).not.toContain(lists.volunteering);
    expect((await menu(staffVocabulary.filters.except)).map(([words]) => words)).toContain(lists.volunteering);
    // Clear filters keeps what it finds, not what it leaves out.
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.resetFilters }))
      .toHaveAttribute("href", `${staffHref.supporters}?contact=email%3Anewsletter%3Ayes`);
  });

  it("starts with the Event filter's choices open, ready to search, for an event message with no event yet", async () => {
    const { filter, ...search } = supportersSearch({});
    void filter;
    await render(
      <SupporterFilters
        organisation={PAUSEAI_UK_ORGANISATION}
        search={search}
        choices={choices}
        lockConsent
        openEvents
      />,
    );
    const group = document.querySelector<HTMLDetailsElement>('details[name="filter-add"][data-value="event"]')!;
    expect(group.open).toBe(true);
    expect(group.closest("[popover]")!.matches(":popover-open")).toBe(true);
    expect(document.activeElement).toBe(group.querySelector("input"));
    // No other filter's row is open, and without it, none is.
    expect(document.querySelectorAll('details[name="filter-add"][open]')).toHaveLength(1);
  });

  it("opens nothing by itself otherwise", async () => {
    const { filter, ...search } = supportersSearch({});
    void filter;
    await render(<SupporterFilters organisation={PAUSEAI_UK_ORGANISATION} search={search} choices={choices} />);
    expect(document.querySelectorAll("details[open]")).toHaveLength(0);
    expect(document.querySelector(":popover-open")).toBeNull();
  });

  it("while locked, leaves a value it doesn't know open when it's left out, marked as a not", async () => {
    const { filter, ...search } = supportersSearch({ contact: ["email:newsletter:yes", "!email:newsletter:asked"] });
    void filter;
    await render(
      <SupporterFilters organisation={PAUSEAI_UK_ORGANISATION} search={search} choices={choices} lockConsent />,
    );
    const label = copy.columns.subscriptions;
    const out = [...document.querySelectorAll("button")].find((button) =>
      button.textContent?.startsWith(staffVocabulary.filters.notChip(label, "email:newsletter:asked")),
    )!;
    expect(out.querySelector("svg")).not.toBeNull();
    expect(document.querySelectorAll("[class*=locked]")).toHaveLength(1);
  });

  it("offers each of the organisation's lists in the Consent filter, by email, then text, then call, which is Volunteering's alone", () => {
    expect(listOrder(PAUSEAI_UK_ORGANISATION.consent)).toEqual([
      ...(["email", "text"] as const).flatMap((way) =>
        (["updates", "updates-luma", "volunteering"] as const).map((list) => ({ list, way })),
      ),
      { list: "volunteering", way: "call" },
    ]);
    expect(listOrder(ALLIANCE_ORGANISATION.consent)).toEqual([
      { list: "updates-events", way: "email" },
      { list: "updates-events", way: "text" },
    ]);
  });

  it("has a chip for a filter only a link turns on, to change or remove, though + Filter doesn't offer it", async () => {
    const { filter, ...search } = supportersSearch({ registered: "30" });
    void filter;
    await render(<SupporterFilters organisation={PAUSEAI_UK_ORGANISATION} search={search} choices={choices} />);
    const chip = `${copy.filters.registered}: ${staffVocabulary.filters.lastDays(30)}`;
    const choicesOfChip = await menu(chip);
    expect(choicesOfChip.map(([text]) => text)).toContain(staffVocabulary.filters.lastDays(90));
    expect(choicesOfChip.find(([text]) => text === staffVocabulary.filters.remove)![1]).toBe(staffHref.supporters);
    await page.getByRole("button", { name: chip }).click();
    await page.getByRole("button", { name: staffVocabulary.filters.add }).click();
    const offered = [...document.querySelectorAll("#filter-add details > summary")].map((p) => p.textContent);
    expect(offered).not.toContain(copy.filters.registered);
    expect(offered).not.toContain(copy.filters.unsubscribed);
  });

  it("offers the filters named after a column in the columns' order, then where they are, events by name and day", async () => {
    const { filter, ...search } = supportersSearch({});
    void filter;
    await render(<SupporterFilters organisation={PAUSEAI_UK_ORGANISATION} search={search} choices={choices} />);
    await page.getByRole("button", { name: staffVocabulary.filters.add }).click();
    expect([...document.querySelectorAll("#filter-add details > summary")].map((p) => p.textContent)).toEqual([
      copy.columns.badges,
      copy.filters.event,
      copy.filters.campaign,
      copy.filters.first,
      copy.filters.near,
      politiciansCopy.politician.roles.commons,
      politiciansCopy.politician.country,
    ]);
    // Consent isn't among them: it has its own button, first, its lists under their channels.
    const consent = await menu(copy.columns.subscriptions);
    expect(consent).toContainEqual([
      copy.filters.lists["updates-luma"],
      `${staffHref.supporters}?contact=email%3Anewsletter%3Ayes+email%3Aevents%3Ayes`,
    ]);
    const links = await menu(staffVocabulary.filters.add);
    expect(links).toContainEqual(["Oxford talk 12 Oct 2026", `${staffHref.supporters}?event=evt-2`]);
    // Except offers the filters that repeat, each choice to leave out, Consent first, as on the bar.
    await menu(staffVocabulary.filters.except);
    expect([...document.querySelectorAll("#filter-except details > summary")].map((p) => p.textContent)).toEqual([
      copy.columns.subscriptions,
      copy.columns.badges,
      copy.filters.event,
      politiciansCopy.politician.roles.commons,
      politiciansCopy.politician.country,
    ]);
    expect(await menu(staffVocabulary.filters.except)).toContainEqual([
      "Oxford talk 12 Oct 2026",
      `${staffHref.supporters}?event=%21evt-2`,
    ]);
  });

  it("offers MPs by name and constituency, and has a chip for one chosen", async () => {
    const mo = staffVocabulary.mpChoice("Mo Manchester", "Manchester Central");
    const { filter, ...search } = supportersSearch({ mp: ["7", "x"] });
    void filter;
    const { rerender } = await render(
      <SupporterFilters organisation={PAUSEAI_UK_ORGANISATION} search={search} choices={choices} />,
    );
    expect(chips()).toEqual([
      `${politiciansCopy.politician.roles.commons}: ${staffVocabulary.filters.anyOf([mo, "x"])}`,
    ]);
    const { filter: unused, ...unfiltered } = supportersSearch({});
    void unused;
    await rerender(<SupporterFilters organisation={PAUSEAI_UK_ORGANISATION} search={unfiltered} choices={choices} />);
    expect(await menu(staffVocabulary.filters.add)).toContainEqual([mo, `${staffHref.supporters}?mp=7`]);
  });

  it("has a chip for the events they're at and one, marked, for those they're not", async () => {
    const { filter, ...search } = supportersSearch({ event: ["evt-1", "!evt-2"] });
    void filter;
    await render(<SupporterFilters organisation={PAUSEAI_UK_ORGANISATION} search={search} choices={choices} />);
    // A chip names an event; its menu's choices have its day after it.
    const leeds = "Leeds social";
    const oxford = "Oxford talk";
    expect(chips()).toEqual([
      `${copy.filters.event}: ${leeds}`,
      staffVocabulary.filters.notChip(copy.filters.event, oxford),
    ]);
    // A chip turns its choice the other way; a choice in a left-out chip stays left out.
    expect(await menu(`${copy.filters.event}: ${leeds}`)).toContainEqual([
      // Leaving out this one too would leave out every event, so it takes off the filter.
      staffVocabulary.filters.exceptThis,
      staffHref.supporters,
    ]);
    const out = await menu(staffVocabulary.filters.notChip(copy.filters.event, oxford));
    expect(out).toContainEqual([staffVocabulary.filters.onlyThis, `${staffHref.supporters}?event=evt-1&event=evt-2`]);
    // The one it finds isn't offered.
    expect(out.map(([text]) => text)).not.toContain("Leeds social 20 Oct 2026");
    expect(out.at(-1)).toEqual([staffVocabulary.filters.remove, `${staffHref.supporters}?event=evt-1`]);
  });

  it("says what Near found, or that it found nothing, or couldn't look", async () => {
    const near = (text: string) => {
      const { filter, ...search } = supportersSearch({ near: text, within: "25" });
      void filter;
      return search;
    };
    const { rerender } = await render(
      <SupporterFilters
        organisation={PAUSEAI_UK_ORGANISATION}
        search={near("LS1")}
        choices={none}
        near={{ latitude: 53.8, longitude: -1.55, place: "Leeds", region: "england" }}
      />,
    );
    expect(chips()).toEqual([`${copy.filters.near}: Leeds, ${copy.filters.miles(25)}`]);
    await rerender(
      <SupporterFilters organisation={PAUSEAI_UK_ORGANISATION} search={near("Atlantis")} choices={none} near={null} />,
    );
    expect(chips()).toEqual([`${copy.filters.near}: ${copy.filters.notFound("Atlantis")}, ${copy.filters.miles(25)}`]);
    await rerender(
      <SupporterFilters organisation={PAUSEAI_UK_ORGANISATION} search={near("Leeds")} choices={none} near="failed" />,
    );
    expect(chips()).toEqual([`${copy.filters.near}: ${copy.filters.failed("Leeds")}, ${copy.filters.miles(25)}`]);
  });

  it("joins a campaign, any the campaigns table has, and whether they wrote in it", async () => {
    const { filter, ...search } = supportersSearch({ campaign: "made-by-staff", wrote: "no" });
    void filter;
    await render(
      <SupporterFilters organisation={PAUSEAI_UK_ORGANISATION} search={search} choices={{ ...none, campaigns }} />,
    );
    expect(chips()).toEqual(["Made by staff", copy.filters.wrote.no]);
    // Each campaign has its latest letter's day after it, and one with none has none.
    expect(await menu("Made by staff")).toEqual(
      expect.arrayContaining([
        ["Made by staff 3 Nov 2026", expect.any(String)],
        ["No letters", expect.any(String)],
      ]),
    );
  });
});
