import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import ConferenceView from "./ConferenceView";
import { exampleConference, exampleConferenceEmpty, exampleConferenceNow, exampleSignups } from "./Conference.examples";
import { eventsCopy } from "../events/copy";
import { conferencesCopy } from "./copy";

const copy = conferencesCopy.conference;
/** A card's table's headings and rows: the events' unless `card` says the sign-ups'. */
const table = (card = "#conference-events") => document.querySelector(card)!.closest("section")!;
const headings = (card?: string) => [...table(card).querySelectorAll("thead th")].map((th) => th.textContent);
const rows = (card?: string) =>
  [...table(card).querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent));
const SIGNUPS = "#conference-signups";
/** The band's fact labelled `label`. */
const fact = (label: string) =>
  [...document.querySelectorAll("dt")].find((dt) => dt.textContent === label)?.nextElementSibling?.textContent;

const view = (more: Partial<Parameters<typeof ConferenceView>[0]> = {}) => (
  <ConferenceView
    conference={exampleConference}
    now={exampleConferenceNow}
    people
    signups={exampleSignups}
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

  it("lists its events as the events list does, without the counts the sign-ups' table has at its foot", async () => {
    await render(view());
    const words = eventsCopy.events.columns;
    expect(headings()).toEqual([words.when, words.name, words.place]);
    expect(rows()[2]).toEqual([
      "28 Feb 2027, 18:30",
      `PauseCon: special guest panel${eventsCopy.events.visibility.private}${eventsCopy.events.requireApproval}`,
      "London",
    ]);
    await expect
      .element(page.getByRole("link", { name: "PauseCon: special guest panel" }))
      .toHaveAttribute("href", "/staff/events/evt-panel");
    await expect.element(page.getByRole("button", { name: "Email them" })).toBeVisible();
  });

  it("lists its sign-ups, each with where they stand for every event, their bed and their nights", async () => {
    await render(view());
    const words = copy.signups;
    const status = eventsCopy.event.statuses;
    // Each event's column is headed by its day over its time, and says its name on hover.
    expect(headings(SIGNUPS)).toEqual([
      eventsCopy.event.columns.name,
      "Sat10:00",
      "Sun10:00",
      "Sun18:30",
      words.bed,
      words.nights,
      words.at,
    ]);
    const panel = table(SIGNUPS).querySelectorAll("thead th")[3];
    expect(panel.getAttribute("title")).toBe("PauseCon: special guest panel");
    expect(panel.querySelector("br")).not.toBeNull();
    expect(rows(SIGNUPS)).toEqual([
      // Just signed up: what the form asked of Luma, and the day Luma didn't take.
      ["Tom Brown", status.approved, words.notOnLuma, status.pending_approval, words.beds.waiting, "", "4 Jan 2027"],
      [
        "Jane Smith",
        status.approved,
        "",
        status.pending_approval,
        words.beds.approved,
        "Fri 26 Feb – Sat 27 Feb",
        "2 Jan 2027",
      ],
      ["Ali Khan", "", status.approved, status.waitlist, "", "", "2 Jan 2027"],
      ["Priya Patel", "", "", status.declined, words.beds.declined, "", "1 Jan 2027"],
      // A bed approved, and no nights sent yet.
      ["Sam Jones", status.approved, "", "", words.beds.approved, words.nightsNotSent, "30 Dec 2026"],
    ]);
    await expect
      .element(page.getByRole("link", { name: "Jane Smith" }))
      .toHaveAttribute("href", "/staff/supporters/14");
    // At the foot, the tags above added up: how many are going to each event, and how many wait for approval,
    // by Luma's status or the form's. Someone on a waiting list, declined or not on Luma is neither.
    const foot = [...table(SIGNUPS).querySelectorAll("tfoot tr")].map((tr) =>
      [...tr.querySelectorAll("td")].map((td) => td.textContent),
    );
    expect(foot).toEqual([
      [eventsCopy.events.columns.going, "3", "1", "0", "", "", ""],
      [status.pending_approval, "0", "0", "2", "", "", ""],
    ]);
  });

  it("says so when nobody has signed up, and counts those going in the events' card instead", async () => {
    await render(view({ signups: [] }));
    await expect.element(page.getByText(copy.signups.none)).toBeVisible();
    expect(headings().slice(3)).toEqual([eventsCopy.events.columns.going, eventsCopy.event.statuses.pending_approval]);
    expect(rows()[2].slice(3)).toEqual(["96", "31"]);
  });

  it("has no button to email those going, and no sign-ups, for staff who don't see supporters", async () => {
    await render(view({ people: false, signups: null }));
    await expect.element(page.getByRole("heading", { level: 2, name: copy.eventsTitle })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Email them" })).not.toBeInTheDocument();
    expect(document.querySelector(SIGNUPS)).toBeNull();
    // With no sign-ups' table, the events' card says how many are going to each.
    expect(headings()).toHaveLength(5);
    expect(rows()[2].slice(3)).toEqual(["96", "31"]);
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
