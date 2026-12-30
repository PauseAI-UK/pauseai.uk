import { staffHref } from "@/lib/staff-links";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { exampleSupporterSignups } from "./Conference.examples";
import { supportersCopy } from "../supporters/copy";
import { eventsCopy } from "../events/copy";
import { conferencesCopy } from "./copy";
import SupporterSignups, { BedMark, NightsHeading, NightsTotal, SignupNights } from "./SupporterSignups";

const copy = conferencesCopy.conference.signups;
/** The nights a conference offers beds for. */
const OFFERS = ["2027-02-26", "2027-02-27", "2027-02-28"];
const rows = () =>
  [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent));

describe("SupporterSignups", () => {
  it("says each conference they signed up for, with their bed and nights, over the events of it they chose", async () => {
    const [first, other] = exampleSupporterSignups;
    // A second sign-up to the first conference, as someone under two addresses has: its bed approved, no nights yet.
    const again = { ...first, at: new Date("2027-01-05T09:00:00.000Z"), nights: null };
    const { container } = await render(
      <SupporterSignups organisation={PAUSEAI_UK_ORGANISATION} signups={[again, first, other]} />,
    );
    await expect.element(page.getByRole("heading", { level: 2, name: conferencesCopy.supporter.title })).toBeVisible();
    // Each sign-up is a part of its own: the conference, leading to its page, with what else the sign-up says.
    expect([...container.querySelectorAll("section p")].map((p) => p.textContent)).toEqual([
      `PauseCon 2027 · ${copy.at} 5 Jan 2027 · ${copy.bed}: ${copy.beds.approved} · ${copy.nights}: ${copy.nightsNotSent}`,
      `PauseCon 2027 · ${copy.at} 2 Jan 2027 · ${copy.bed}: ${copy.beds.approved} · 2 nights: 26, 27 Feb`,
      `PauseCon 2026 · ${copy.at} 3 Aug 2026`,
    ]);
    await expect
      .element(page.getByRole("link", { name: "PauseCon 2026" }).first())
      .toHaveAttribute("href", staffHref.conference(3));
    // Under each, the events of it they chose, as their events' card lists events: Luma's status for it, or
    // what the form asked until the import has it. One they didn't choose isn't listed.
    const status = eventsCopy.event.statuses;
    const tables = [...container.querySelectorAll("table")];
    expect(tables).toHaveLength(3);
    const headings = supportersCopy.supporters.detail.columns;
    expect([...tables[1].querySelectorAll("thead th")].map((th) => th.textContent)).toEqual([
      headings.status,
      headings.event,
      headings.eventDate,
    ]);
    expect(rows().slice(2)).toEqual([
      [status.approved, "PauseCon: training and canvassing", "27 Feb 2027, 10:00"],
      [status.pending_approval, "PauseCon: special guest panel", "28 Feb 2027, 18:30"],
      [status.approved, "PauseCon 2026", "12 Sept 2026, 11:00"],
    ]);
    await expect
      .element(page.getByRole("link", { name: "PauseCon 2026" }).nth(1))
      .toHaveAttribute("href", staffHref.event("evt-2026"));
  });

  it("shows nothing for a supporter who has signed up for none", async () => {
    const { container } = await render(<SupporterSignups organisation={PAUSEAI_UK_ORGANISATION} signups={[]} />);
    expect(container.textContent).toBe("");
  });

  it("marks where a bed stands, named for a screen reader and on hover, and nothing for none asked for", async () => {
    const { container } = await render(
      <>
        <BedMark bed="approved" />
        <BedMark bed="waiting" />
        <BedMark bed="declined" />
        <BedMark bed={null} />
      </>,
    );
    const marks = [...container.querySelectorAll("svg")];
    expect(marks.map((mark) => mark.getAttribute("aria-label"))).toEqual([
      copy.beds.approved,
      copy.beds.waiting,
      copy.beds.declined,
    ]);
    // Each its own shape and colour: a tick, a clock and a cross.
    expect(new Set(marks.map((mark) => mark.querySelector("path")!.getAttribute("d"))).size).toBe(3);
    expect(new Set(marks.map((mark) => getComputedStyle(mark).color)).size).toBe(3);
    await page.getByRole("img", { name: copy.beds.waiting }).hover();
    await expect.element(page.getByText(copy.beds.waiting)).toBeVisible();
  });

  it("says nights aren't sent yet only once the bed is approved", async () => {
    const { container } = await render(
      <>
        <SignupNights organisation={PAUSEAI_UK_ORGANISATION} bed="approved" nights={null} offers={OFFERS} />
        <SignupNights organisation={PAUSEAI_UK_ORGANISATION} bed="waiting" nights={null} offers={OFFERS} />
        <SignupNights organisation={PAUSEAI_UK_ORGANISATION} bed={null} nights={null} offers={OFFERS} />
      </>,
    );
    expect(container.textContent).toBe(copy.nightsNotSent);
  });

  it("shows the nights sent as a square for each night offered, filled for those chosen, named for a screen reader", async () => {
    await render(
      <SignupNights
        organisation={PAUSEAI_UK_ORGANISATION}
        bed="approved"
        nights={["2027-02-26", "2027-02-28"]}
        offers={OFFERS}
      />,
    );
    const strip = page.getByRole("img", { name: "Fri 26 Feb, Sun 28 Feb" });
    await expect.element(strip).toBeVisible();
    const squares = [...strip.element().children].map((square) => getComputedStyle(square).backgroundColor);
    expect(squares).toHaveLength(3);
    expect(squares[0]).toBe(squares[2]);
    expect(squares[1]).not.toBe(squares[0]);
  });
});

describe("NightsHeading", () => {
  it("heads the nights with each night offered, its weekday over its day", async () => {
    await render(
      <table>
        <thead>
          <tr>
            <NightsHeading organisation={PAUSEAI_UK_ORGANISATION} offers={OFFERS} />
          </tr>
        </thead>
      </table>,
    );
    const days = [...document.querySelectorAll("th > span > span")].map((day) =>
      [...day.children].map((part) => part.textContent),
    );
    expect(days).toEqual([
      ["Fri", "26"],
      ["Sat", "27"],
      ["Sun", "28"],
    ]);
  });
});

describe("NightsTotal", () => {
  it("says how many beds each night offered needs, none as 0, in full on hover", async () => {
    const { container } = await render(<NightsTotal offers={OFFERS} beds={{ "2027-02-26": 2, "2027-02-28": 1 }} />);
    expect(container.textContent).toBe("201");
    await page.getByText("2", { exact: true }).hover();
    await expect.element(page.getByText(copy.bedsOn(2))).toBeVisible();
  });
});
