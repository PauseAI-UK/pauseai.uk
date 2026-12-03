import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import ConferencesList, { conferenceHref } from "./ConferencesList";
import { exampleConferenceNow, exampleConferences } from "./Conference.examples";
import { eventsCopy } from "../events/copy";
import { conferencesCopy } from "./copy";

const copy = conferencesCopy.conferences;
const NOW = exampleConferenceNow.toISOString();
/** The row of the conference named `name`. */
const row = (name: string) => [...document.querySelectorAll("li")].find((li) => li.textContent!.includes(name))!;

describe("ConferencesList", () => {
  it("puts one with no events first, and the rest under the month their first event starts in", async () => {
    await render(<ConferencesList conferences={exampleConferences} now={NOW} />);
    await expect.element(page.getByRole("heading", { level: 2, name: "February 2027" })).toBeVisible();
    const names = [...document.querySelectorAll("li a[href^='/staff/conferences/']")].map((a) => a.textContent);
    expect(names).toEqual(["PauseCon 2028", "PauseCon 2027"]);
    // The one with no events is under no heading.
    expect(row("PauseCon 2028").closest("section")).toBeNull();
    expect(row("PauseCon 2027").closest("section")).not.toBeNull();
  });

  it("says the days a conference's events span, how many events and nights it has, and how many are going", async () => {
    await render(<ConferencesList conferences={exampleConferences} now={NOW} />);
    const words = row("PauseCon 2027").textContent;
    expect(words).toContain("27 Feb – 28 Feb 2027");
    // How many are going is in the line under the name, so the counts at the right sit level with the name.
    expect(words).toContain(`${copy.made(3, 3)} · ${eventsCopy.events.lists.going(268)}`);
    expect(row("PauseCon 2027").querySelector("[class*=counts]")!.parentElement!.textContent).not.toContain(
      eventsCopy.events.lists.going(268),
    );
    await expect
      .element(page.getByRole("link", { name: "PauseCon 2027" }))
      .toHaveAttribute("href", "/staff/conferences/pausecon-2027");
  });

  it("counts those going to each event, named by when it starts, the conference's name the row's one link", async () => {
    await render(<ConferencesList conferences={exampleConferences} now={NOW} />);
    const counts = [...row("PauseCon 2027").querySelectorAll("[class*=counts] > *")];
    expect(counts.map((count) => count.textContent)).toEqual(["212 Sat 10:00", "240 Sun 10:00", "96 Sun 18:30"]);
    expect([...row("PauseCon 2027").querySelectorAll("a")].map((a) => a.textContent)).toEqual(["PauseCon 2027"]);
  });

  it("says one with no events has none yet and offers no beds, with nothing at its right", async () => {
    await render(<ConferencesList conferences={exampleConferences} now={NOW} />);
    const words = row("PauseCon 2028").textContent;
    expect(words).toContain(copy.noEvents);
    expect(words).toContain(copy.made(0, 0));
    expect(words).not.toContain(eventsCopy.events.lists.going(0));
    expect(row("PauseCon 2028").querySelector("[class*=counts]")).toBeNull();
  });

  it("says so with none", async () => {
    await render(<ConferencesList conferences={[]} now={NOW} />);
    await expect.element(page.getByText(copy.none)).toBeVisible();
  });

  it("names a conference's page by its slug", () => {
    expect(conferenceHref("pausecon-2027")).toBe("/staff/conferences/pausecon-2027");
  });
});
