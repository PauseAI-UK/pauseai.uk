import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import ConferenceView from "./ConferenceView";
import { exampleConference, exampleConferenceEmpty, exampleConferenceNow } from "./Conference.examples";
import { eventsCopy } from "../events/copy";
import { conferencesCopy } from "./copy";

const copy = conferencesCopy.conference;
const headings = () => [...document.querySelectorAll("thead th")].map((th) => th.textContent);
const rows = () =>
  [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent));
/** The band's fact labelled `label`. */
const fact = (label: string) =>
  [...document.querySelectorAll("dt")].find((dt) => dt.textContent === label)?.nextElementSibling?.textContent;

const view = (more: Partial<Parameters<typeof ConferenceView>[0]> = {}) => (
  <ConferenceView
    conference={exampleConference}
    now={exampleConferenceNow}
    people
    watch={<button>Watch it</button>}
    broadcast={<button>Email them</button>}
    {...more}
  />
);

describe("ConferenceView", () => {
  it("shows the days its events span, how many it has and its nights, with Watch and the way to its form", async () => {
    await render(view());
    await expect.element(page.getByRole("heading", { level: 1, name: "PauseCon 2027" })).toBeVisible();
    expect(fact(copy.when)).toBe("27 Feb – 28 Feb 2027");
    expect(fact(copy.events)).toBe("3");
    expect(fact(copy.nights)).toBe("Fri 26 Feb – Sun 28 Feb");
    // At the band's right, how many people are going to any event, and how many wait for approval, as an event's band says.
    const counts = document.querySelector("[class*=counts]")!.textContent;
    expect(counts).toContain(`268 ${eventsCopy.event.counted.approved}`);
    expect(counts).toContain(`31 ${eventsCopy.event.counted.pending_approval}`);
    await expect.element(page.getByRole("button", { name: "Watch it" })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: copy.edit }))
      .toHaveAttribute("href", "/staff/conferences/pausecon-2027/edit");
  });

  it("lists its events as the events list does, each with how many are going and how many wait for approval", async () => {
    await render(view());
    const words = eventsCopy.events.columns;
    expect(headings()).toEqual([
      words.when,
      words.name,
      words.place,
      words.going,
      eventsCopy.event.statuses.pending_approval,
    ]);
    expect(rows()[2]).toEqual([
      "28 Feb 2027, 18:30",
      `PauseCon: special guest panel${eventsCopy.events.visibility.private}${eventsCopy.events.requireApproval}`,
      "London",
      "96",
      "31",
    ]);
    await expect
      .element(page.getByRole("link", { name: "PauseCon: special guest panel" }))
      .toHaveAttribute("href", "/staff/events/evt-panel");
    await expect.element(page.getByRole("button", { name: "Email them" })).toBeVisible();
  });

  it("has no button to email those going for staff who don't see supporters", async () => {
    await render(view({ people: false }));
    await expect.element(page.getByRole("heading", { level: 2, name: copy.eventsTitle })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Email them" })).not.toBeInTheDocument();
  });

  it("says one just made has no events and offers no beds, with no one to email", async () => {
    await render(view({ conference: exampleConferenceEmpty }));
    await expect.element(page.getByText(copy.noEvents)).toBeVisible();
    expect(fact(copy.nights)).toBe(copy.noNights);
    expect(fact(copy.when)).toBeUndefined();
    expect(document.querySelector("[class*=counts]")).toBeNull();
    await expect.element(page.getByRole("button", { name: "Email them" })).not.toBeInTheDocument();
  });
});
