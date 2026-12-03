import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { exampleSupporterSignups } from "./Conference.examples";
import { conferencesCopy } from "./copy";
import SupporterSignups, { BedTag, SignupNights } from "./SupporterSignups";

const copy = conferencesCopy.conference.signups;
const rows = () =>
  [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent));

describe("SupporterSignups", () => {
  it("lists each conference they signed up for, leading to its page, with their bed and nights", async () => {
    await render(<SupporterSignups signups={exampleSupporterSignups} />);
    await expect.element(page.getByRole("heading", { level: 2, name: conferencesCopy.supporter.title })).toBeVisible();
    expect(rows()).toEqual([
      ["PauseCon 2027", copy.beds.approved, "Fri 26 Feb – Sat 27 Feb", "2 Jan 2027"],
      ["PauseCon 2026", "", "", "3 Aug 2026"],
    ]);
    await expect
      .element(page.getByRole("link", { name: "PauseCon 2027" }))
      .toHaveAttribute("href", "/staff/conferences/pausecon-2027");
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
