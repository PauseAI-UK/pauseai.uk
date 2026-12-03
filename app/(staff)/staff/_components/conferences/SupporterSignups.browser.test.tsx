import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { exampleSupporterSignups } from "./Conference.examples";
import { eventsCopy } from "../events/copy";
import { conferencesCopy } from "./copy";
import SupporterSignups, { BedTag, SignupNights } from "./SupporterSignups";

const copy = conferencesCopy.conference.signups;
const rows = () =>
  [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent));

describe("SupporterSignups", () => {
  it("names each conference they signed up for over a table of where they stand for its events, their bed and nights", async () => {
    await render(<SupporterSignups signups={exampleSupporterSignups} />);
    await expect.element(page.getByRole("heading", { level: 2, name: conferencesCopy.supporter.title })).toBeVisible();
    // Each conference's name heads its table, and leads to its page.
    expect([...document.querySelectorAll("h3")].map((h3) => h3.textContent)).toEqual([
      "PauseCon 2027",
      "PauseCon 2026",
    ]);
    await expect
      .element(page.getByRole("link", { name: "PauseCon 2027" }))
      .toHaveAttribute("href", "/staff/conferences/pausecon-2027");
    const status = eventsCopy.event.statuses;
    // A column for every one of its events: Luma's status for it, what the form asked until the import has it, and
    // nothing for one they didn't choose.
    expect(rows()).toEqual([
      ["2 Jan 2027", status.approved, "", status.pending_approval, copy.beds.approved, "Fri 26 Feb – Sat 27 Feb"],
      ["3 Aug 2026", status.approved, "", ""],
    ]);
    const tables = [...document.querySelectorAll("table")];
    expect(tables.map((table) => [...table.querySelectorAll("thead th")].map((th) => th.textContent))).toEqual([
      [copy.at, "Sat10:00", "Sun10:00", "Sun18:30", copy.bed, copy.nights],
      [copy.at, "Sat11:00", copy.bed, copy.nights],
    ]);
    // Each event's heading says its name on hover.
    expect(tables[0].querySelectorAll("thead th")[3].getAttribute("title")).toBe("PauseCon: special guest panel");
  });

  it("puts two sign-ups to one conference in its one table, a row each, so their columns line up", async () => {
    const [first, other] = exampleSupporterSignups;
    const again = { ...first, at: new Date("2027-01-05T09:00:00.000Z"), bed: null, nights: null };
    await render(<SupporterSignups signups={[again, first, other]} />);
    const tables = [...document.querySelectorAll("table")];
    expect(tables.map((table) => table.querySelectorAll("tbody tr").length)).toEqual([2, 1]);
    expect(rows().map((row) => row[0])).toEqual(["5 Jan 2027", "2 Jan 2027", "3 Aug 2026"]);
  });

  it("shows nothing for a supporter who has signed up for none", async () => {
    const { container } = await render(<SupporterSignups signups={[]} />);
    expect(container.textContent).toBe("");
  });

  it("says where a bed stands, and nothing for none asked for", async () => {
    const { container } = await render(
      <>
        <BedTag bed="waiting" />
        <BedTag bed="declined" />
        <BedTag bed={null} />
      </>,
    );
    expect(container.textContent).toBe(`${copy.beds.waiting}${copy.beds.declined}`);
  });

  it("says nights aren't sent yet only once the bed is approved", async () => {
    const { container } = await render(
      <>
        <SignupNights bed="approved" nights={null} />
        <SignupNights bed="waiting" nights={null} />
        <SignupNights bed={null} nights={null} />
      </>,
    );
    expect(container.textContent).toBe(copy.nightsNotSent);
  });
});
