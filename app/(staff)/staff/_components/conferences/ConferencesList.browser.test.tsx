import { staffHref } from "@/lib/staff-links";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import ConferencesList, { conferenceHref } from "./ConferencesList";
import { exampleConferenceNow, exampleConferences } from "./Conference.examples";
import { conferencesCopy } from "./copy";

const copy = conferencesCopy.conferences;
const NOW = exampleConferenceNow.toISOString();
/** The row of the conference named `name`. */
const row = (name: string) => [...document.querySelectorAll("li")].find((li) => li.textContent!.includes(name))!;

describe("ConferencesList", () => {
  it("puts one with no events first, and the rest under the month their first event starts in", async () => {
    await render(<ConferencesList organisation={PAUSEAI_UK_ORGANISATION} conferences={exampleConferences} now={NOW} />);
    await expect.element(page.getByRole("heading", { level: 2, name: "February 2027" })).toBeVisible();
    // Each row's title, not the lozenges at its right, which lead to the conference too.
    const names = [...document.querySelectorAll(`li a[href^='${staffHref.conferences}/']`)]
      .map((a) => a.textContent!)
      .filter((name) => name.startsWith("PauseCon"));
    expect(names).toEqual(["PauseCon 2028", "PauseCon 2027", "PauseCon 2026"]);
    // The one with no events is under no heading.
    expect(row("PauseCon 2028").closest("section")).toBeNull();
    expect(row("PauseCon 2027").closest("section")).not.toBeNull();
  });

  it("says the days a conference's events span, and how many events and nights it has", async () => {
    await render(<ConferencesList organisation={PAUSEAI_UK_ORGANISATION} conferences={exampleConferences} now={NOW} />);
    const words = row("PauseCon 2027").textContent;
    expect(words).toContain("27 Feb – 28 Feb 2027");
    expect(words).toContain(copy.made(3, 3));
    await expect
      .element(page.getByRole("link", { name: "PauseCon 2027" }))
      .toHaveAttribute("href", staffHref.conference(1));
  });

  it("says at the right how many signed up, those waiting for staff, and those going to each event folded away", async () => {
    await render(<ConferencesList organisation={PAUSEAI_UK_ORGANISATION} conferences={exampleConferences} now={NOW} />);
    const pausecon = page.getByRole("listitem").filter({ hasText: "PauseCon 2027" });
    await expect.element(pausecon.getByText(copy.signedUp(268))).toBeVisible();
    await expect
      .element(pausecon.getByRole("link", { name: `2 ${copy.placesToDecide(2)}` }))
      .toHaveAttribute("href", staffHref.reviewConference(1));
    await expect
      .element(pausecon.getByRole("link", { name: `12 ${copy.bedsToDecide(12)}` }))
      .toHaveAttribute("href", staffHref.reviewConference(1));
    // Those going to each event unfold, each leading to its event.
    await pausecon.getByRole("button", { expanded: false }).click();
    await expect
      .element(pausecon.getByRole("link", { name: `212 ${copy.goingTo("Sat 10:00")}` }))
      .toHaveAttribute("href", staffHref.event("evt-saturday"));
  });

  it("says a conference whose last event has started is over, with nothing waiting", async () => {
    await render(<ConferencesList organisation={PAUSEAI_UK_ORGANISATION} conferences={exampleConferences} now={NOW} />);
    const past = page.getByRole("listitem").filter({ hasText: "PauseCon 2026" });
    await expect.element(past.getByText(copy.over(151))).toBeVisible();
    expect(past.getByRole("link", { name: /to decide/ }).query()).toBeNull();
  });

  it("says one with no events has none yet and offers no beds, with nothing at its right", async () => {
    await render(<ConferencesList organisation={PAUSEAI_UK_ORGANISATION} conferences={exampleConferences} now={NOW} />);
    const words = row("PauseCon 2028").textContent;
    expect(words).toContain(copy.noEvents);
    expect(words).toContain(copy.made(0, 0));
    expect(words).not.toContain(copy.signedUp(0));
  });

  it("says so with none", async () => {
    await render(<ConferencesList organisation={PAUSEAI_UK_ORGANISATION} conferences={[]} now={NOW} />);
    await expect.element(page.getByText(copy.none)).toBeVisible();
  });

  it("names a conference's page by its ID", () => {
    expect(conferenceHref(1)).toBe(staffHref.conference(1));
  });
});
