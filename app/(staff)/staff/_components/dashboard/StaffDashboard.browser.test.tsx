import { PAUSEAI_UK_ORGANISATION, permissionsAt, TREATY_ORGANISATION, type Organisation } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { exampleCampaigns } from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/campaigns.examples";
import { staffDate } from "@/lib/staff-time";
import { spanClass } from "../ui/Grid";
import StaffDashboard, { barParts } from "./StaffDashboard";
import { EVERY_PART, exampleDashboard, exampleManyCampaigns, exampleQuietDashboard } from "./StaffDashboard.examples";
import { shellCopy } from "../shell/copy";
import { supportersCopy } from "../supporters/copy";
import { dashboardCopy } from "./copy";

const [pm, bill] = exampleCampaigns;

describe("StaffDashboard", () => {
  const copy = dashboardCopy.home.dashboard;

  it("heads the numbers with the windows as tabs", async () => {
    const { rerender } = await render(
      <StaffDashboard organisation={PAUSEAI_UK_ORGANISATION} dashboard={exampleDashboard} permissions={EVERY_PART} />,
    );
    const tabs = page.getByRole("navigation", { name: copy.windows });
    await expect.element(tabs.getByRole("link", { name: copy.window(7) })).toHaveAttribute("aria-current", "page");
    await expect.element(tabs.getByRole("link", { name: copy.window(7) })).toHaveAttribute("href", "/staff");
    await expect.element(tabs.getByRole("link", { name: copy.window(30) })).toHaveAttribute("href", "/staff?days=30");
    await expect.element(tabs.getByRole("link", { name: copy.window(90) })).toHaveAttribute("href", "/staff?days=90");

    await rerender(
      <StaffDashboard
        organisation={PAUSEAI_UK_ORGANISATION}
        dashboard={exampleQuietDashboard}
        permissions={EVERY_PART}
      />,
    );
    await expect.element(tabs.getByRole("link", { name: copy.window(30) })).toHaveAttribute("aria-current", "page");
    await expect.element(tabs.getByRole("link", { name: copy.window(7) })).not.toHaveAttribute("aria-current");
  });

  const headings = () =>
    page
      .getByRole("heading", { level: 2 })
      .all()
      .map((heading) => heading.element().textContent);
  const group = (section: "supporters" | "politicians" | "outreach") =>
    page.getByRole("list", { name: shellCopy.nav.sections[section] }).getByRole("listitem").all();

  it("shows only the tiles of the parts the organisation has, for someone who may open every part", async () => {
    const few: Organisation = { ...TREATY_ORGANISATION, parts: ["supporters/people", "admin"] };
    await render(
      <StaffDashboard organisation={few} dashboard={exampleDashboard} permissions={permissionsAt(few, EVERY_PART)} />,
    );
    expect(headings()).toEqual([shellCopy.nav.sections.supporters, shellCopy.nav.sections.outreach]);
    expect(group("outreach")).toHaveLength(1);
  });

  it("shows each tile only to someone who may open its page, and no group with none", async () => {
    await render(
      <StaffDashboard
        organisation={PAUSEAI_UK_ORGANISATION}
        dashboard={exampleDashboard}
        permissions={["politicians/correspondence"]}
      />,
    );
    expect(headings()).toEqual([shellCopy.nav.sections.politicians]);
    const mps = group("politicians");
    expect(mps).toHaveLength(2);
    expect(mps[0].element().textContent).toContain(copy.metrics.lettersSent(12));
    expect(mps[1].element().textContent).toContain(copy.metrics.lettersReplied(3));
    await expect.element(page.getByText(copy.noTiles)).not.toBeInTheDocument();
  });

  it("says there's nothing for someone who may open none of the tiles' pages, as a new account", async () => {
    await render(
      <StaffDashboard
        organisation={PAUSEAI_UK_ORGANISATION}
        dashboard={exampleDashboard}
        permissions={["outreach/press", "politicians/asks"]}
      />,
    );
    await expect.element(page.getByText(copy.noTiles)).toBeVisible();
    expect(headings()).toEqual([]);
    expect(page.getByRole("navigation", { name: copy.windows }).query()).toBeNull();
  });

  it("bars every campaign that counted, those staff made too, so the legend adds up to the number", async () => {
    const made = { slug: "stop-the-race", title: "Stop the race", count: 3 };
    await render(
      <StaffDashboard
        organisation={PAUSEAI_UK_ORGANISATION}
        dashboard={{
          ...exampleDashboard,
          byCampaign: {
            ...exampleDashboard.byCampaign,
            lettersSent: [{ slug: pm.slug, title: pm.title, count: 9 }, made],
          },
        }}
        permissions={EVERY_PART}
      />,
    );
    await expect
      .element(group("politicians")[0])
      .toHaveTextContent(`12${copy.metrics.lettersSent(12)} ${pm.title} · 9 ${made.title} · 3${copy.change.up(4, 7)}`);
  });

  it("puts the campaigns past the bar's colours together as one part", () => {
    const parts = barParts(exampleManyCampaigns);
    expect(parts.map(({ title, count }) => [title, count])).toEqual([
      [pm.title, 9],
      ["Stop the race", 4],
      [copy.otherCampaigns(3), 6],
    ]);
    expect(parts.reduce((sum, part) => sum + part.count, 0)).toBe(19);
    expect(barParts(exampleManyCampaigns.slice(0, 3))).toEqual(exampleManyCampaigns.slice(0, 3));
  });

  it("shows each number in its group with its change on the window before, each a link to the list it counts", async () => {
    const { rerender } = await render(
      <StaffDashboard organisation={PAUSEAI_UK_ORGANISATION} dashboard={exampleDashboard} permissions={EVERY_PART} />,
    );
    const mps = group("politicians");
    const events = group("outreach");
    const supporters = group("supporters");
    expect(mps).toHaveLength(3);
    expect(events).toHaveLength(2);
    expect(supporters).toHaveLength(2);
    // The letters tile: the number, the label, the bar's legend, then the change.
    await expect
      .element(mps[0])
      .toHaveTextContent(`12${copy.metrics.lettersSent(12)} ${pm.title} · 9 ${bill.title} · 3${copy.change.up(4, 7)}`);
    await expect.element(mps[1]).toHaveTextContent(`3${copy.metrics.lettersReplied(3)}${copy.change.down(2, 7)}`);
    await expect
      .element(mps[2])
      .toHaveTextContent(
        `5${copy.metrics.politiciansAgreed(5)} ${pm.title} · 3 ${bill.title} · 2${copy.change.up(2, 7)}`,
      );
    await expect.element(events[1]).toHaveTextContent(`9${copy.metrics.eventsHeld(9)}${copy.change.up(3, 7)}`);
    // With a bar, the letters tile takes a third of the grid, so its legend fits; the rest a sixth.
    expect(mps[0].element().className).toBe(spanClass(2));
    expect(mps[1].element().className).toBe(spanClass(1));
    // The bar's segments are as wide as each campaign's share.
    const segments = mps[0].element().querySelectorAll("[data-campaign]");
    expect([...segments].map((segment) => (segment as HTMLElement).style.flexGrow)).toEqual(["9", "3", "", ""]);
    // Up is green for letters, red for unsubscribes; down is red for replies, green for unsubscribes.
    const changeClass = (item: ReturnType<typeof page.getByRole>) =>
      item.element().querySelector(":scope > * > span:last-child")!.className;
    expect(changeClass(mps[0])).toMatch(/good/);
    expect(changeClass(mps[1])).toMatch(/bad/);
    expect(changeClass(supporters[1])).toMatch(/good/);
    // A sparkline on registrations, with the week's count on each point.
    const sparkline = (label: string) => page.getByRole("img", { name: copy.series(label, 7, 8) });
    await expect.element(sparkline(copy.metrics.eventRegistrations(277))).toBeVisible();
    // New supporters in bars by source, with the week's count of each source in the legend, and half the grid to fit them.
    const sourceBars = page.getByRole("img", { name: copy.bySourceName(copy.metrics.supportersAdded(176), 7, 8) });
    await expect.element(sourceBars).toBeVisible();
    expect(supporters[0].element().textContent).toContain(`${supportersCopy.supporters.sources.luma} · 115`);
    expect(supporters[0].element().textContent).toContain(`${supportersCopy.supporters.sources.civicrm} · 44`);
    expect(supporters[0].element().textContent).not.toContain(copy.sourceGroups.whatsapp);
    expect(supporters[0].element().className).toBe(spanClass(3));
    // Pointing at a bar says its week's count and what it's made of.
    const barsBox = sourceBars.element().getBoundingClientRect();
    sourceBars
      .element()
      .dispatchEvent(
        new PointerEvent("pointermove", { clientX: barsBox.right - 1, clientY: barsBox.top, bubbles: true }),
      );
    await expect
      .element(page.getByRole("status"))
      .toHaveTextContent(
        `${copy.seriesPoint(7, staffDate(exampleDashboard.supportersBySource[7].from, PAUSEAI_UK_ORGANISATION), 176)} ${supportersCopy.supporters.sources.luma}115 ${supportersCopy.supporters.sources.civicrm}44 ${copy.sourceGroups.letters}17`,
      );
    sourceBars.element().dispatchEvent(new PointerEvent("pointerout", { bubbles: true, relatedTarget: document.body }));
    await expect.element(page.getByRole("status")).not.toBeInTheDocument();
    // Pointing at a point names its week by the day it begins.
    const line = sparkline(copy.metrics.eventRegistrations(277)).element();
    const box = line.getBoundingClientRect();
    line.dispatchEvent(new PointerEvent("pointermove", { clientX: box.right - 1, clientY: box.top, bubbles: true }));
    await expect
      .element(page.getByRole("status"))
      .toHaveTextContent(
        copy.seriesPoint(
          7,
          staffDate(exampleDashboard.series.eventRegistrations[7].from, PAUSEAI_UK_ORGANISATION),
          277,
        ),
      );
    expect(page.getByRole("img").all()).toHaveLength(2);
    // The whole tile is the link, to the page that lists what it counts.
    const tileLink = (text: string) => page.getByText(text).element().closest("a");
    const lands = (text: string) => tileLink(text)?.getAttribute("href");
    expect(lands(copy.metrics.lettersSent(12))).toBe("/staff/politicians/correspondence?type=campaign&sent=7");
    expect(lands(copy.metrics.lettersReplied(3))).toBe(
      "/staff/politicians/correspondence?type=campaign&type=mailing&replied=7",
    );
    expect(lands(copy.metrics.supportersAdded(176))).toBe("/staff/supporters/people?first=7&sort=first&dir=desc");
    expect(lands(copy.metrics.eventRegistrations(277))).toBe("/staff/supporters/people?registered=7");
    expect(lands(copy.metrics.unsubscribes(1))).toBe("/staff/supporters/people?unsubscribed=7");
    expect(lands(copy.metrics.eventsHeld(9))).toBe("/staff/outreach/events?when=past&held=7");

    // Several signed: those who signed in the window, newest first.
    expect(tileLink(copy.metrics.politiciansAgreed(5))?.getAttribute("href")).toBe(
      "/staff/politicians/people?agreed=7&status=any&sort=asks",
    );
    // One signed: their page.
    await rerender(
      <StaffDashboard
        organisation={PAUSEAI_UK_ORGANISATION}
        permissions={EVERY_PART}
        dashboard={{
          ...exampleDashboard,
          counts: { ...exampleDashboard.counts, politiciansAgreed: { current: 1, previous: 3 } },
          byCampaign: {
            ...exampleDashboard.byCampaign,
            politiciansAgreed: [{ slug: bill.slug, title: bill.title, count: 1 }],
          },
          agreedMp: 7,
        }}
      />,
    );
    expect(tileLink(copy.metrics.politiciansAgreed(1))?.getAttribute("href")).toBe("/staff/politicians/people/7");

    // A quiet month: nothing reads "No", with no test letters and no bar; the change is over 30 days.
    await rerender(
      <StaffDashboard
        organisation={PAUSEAI_UK_ORGANISATION}
        dashboard={exampleQuietDashboard}
        permissions={EVERY_PART}
      />,
    );
    const month = page.getByRole("img", { name: copy.series(copy.metrics.eventRegistrations(4), 30, 8) }).element();
    const monthBox = month.getBoundingClientRect();
    month.dispatchEvent(
      new PointerEvent("pointermove", { clientX: monthBox.right - 1, clientY: monthBox.top, bubbles: true }),
    );
    await expect
      .element(page.getByRole("status"))
      .toHaveTextContent(
        copy.seriesPoint(
          30,
          staffDate(exampleQuietDashboard.series.eventRegistrations[7].from, PAUSEAI_UK_ORGANISATION),
          4,
        ),
      );
    const quiet = group("politicians");
    await expect
      .element(quiet[0])
      .toHaveTextContent(`${copy.none}${copy.metrics.lettersSent(0)}${copy.change.same(30)}`);
    await expect
      .element(quiet[1])
      .toHaveTextContent(`${copy.none}${copy.metrics.lettersReplied(0)}${copy.change.down(1, 30)}`);
    expect(quiet[0].element().querySelectorAll("[data-campaign]")).toHaveLength(0);
    // With no signature in the window: its list, empty, as the tile says none.
    expect(tileLink(copy.metrics.politiciansAgreed(0))?.getAttribute("href")).toBe(
      "/staff/politicians/people?agreed=30&status=any&sort=asks",
    );
    // With no bar the letters tile takes a sixth like the rest; a line of nothing but zeros isn't drawn.
    expect(quiet[0].element().className).toBe(spanClass(1));
    const flat = {
      ...exampleQuietDashboard,
      supportersBySource: exampleQuietDashboard.supportersBySource.map((point) => ({
        ...point,
        count: 0,
        sources: {},
      })),
    };
    await rerender(<StaffDashboard organisation={PAUSEAI_UK_ORGANISATION} dashboard={flat} permissions={EVERY_PART} />);
    await expect
      .element(page.getByRole("img", { name: copy.bySourceName(copy.metrics.supportersAdded(0), 30, 8) }))
      .not.toBeInTheDocument();
    await expect
      .element(page.getByRole("img", { name: copy.series(copy.metrics.eventRegistrations(4), 30, 8) }))
      .toBeVisible();
  });
});
