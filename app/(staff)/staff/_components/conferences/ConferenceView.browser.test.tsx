import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import ConferenceView, { ConferenceBand } from "./ConferenceView";
import {
  exampleConference,
  exampleConferenceEmpty,
  exampleConferenceNow,
  exampleSignupCounts,
  exampleSignupsPage,
} from "./Conference.examples";
import { emailCopy } from "../email/copy";
import { exampleWatchers } from "../email/Watching.gallery.client";
import { eventsCopy } from "../events/copy";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { conferencesCopy } from "./copy";

const copy = conferencesCopy.conference;
/** A card's table's headings and rows: the events' unless `card` says the sign-ups'. */
const table = (card = "#conference-events") => document.querySelector(card)!.closest("section")!;
const headings = (card?: string) => [...table(card).querySelectorAll("thead th")].map((th) => th.textContent);
const rows = (card?: string) =>
  [...table(card).querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent));
const SIGNUPS = "#conference-signups";
/** The rows' cells, each a mark's name where it has one (StatusMark), else its words. */
const marked = (card: string) =>
  [...table(card).querySelectorAll("tbody tr")].map((tr) =>
    [...tr.querySelectorAll("td")].map(
      (td) => td.querySelector("svg[aria-label]")?.getAttribute("aria-label") ?? td.textContent,
    ),
  );
/** The band's fact labelled `label`. */
const fact = (label: string) =>
  [...document.querySelectorAll("dt")].find((dt) => dt.textContent === label)?.nextElementSibling?.textContent;

type Props = Parameters<typeof ConferenceBand>[0] & Parameters<typeof ConferenceView>[0];

/** The band and the rest of the page under it, as the conference's page has them, with `more` in place of the example's props. */
const view = (more: Partial<Props> = {}) => {
  const props: Props = {
    conference: exampleConference,
    now: exampleConferenceNow,
    people: true,
    signups: exampleSignupsPage,
    placesWaiting: 2,
    counts: exampleSignupCounts,
    watch: {
      watchers: exampleWatchers,
      you: "sam@pauseai.uk",
      name: "id",
      value: 1,
      action: async () => ({ ok: true }),
    },
    broadcast: <button>Email them</button>,
    ...more,
  };
  return (
    <>
      <ConferenceBand {...props} />
      <ConferenceView {...props} />
    </>
  );
};

describe("ConferenceView", () => {
  it("shows the days its events span, how many it has, its nights and its public page, with Watch and the way to its form", async () => {
    await render(view());
    await expect.element(page.getByRole("heading", { level: 1, name: "PauseCon 2027" })).toBeVisible();
    expect(fact(copy.when)).toBe("27 Feb – 28 Feb 2027");
    expect(fact(copy.events)).toBe("3");
    expect(fact(copy.nights)).toBe("3 nights: 26, 27, 28 Feb");
    // Its public page, at the top of the site under its slug, in a new tab, as it may not be built yet.
    await expect
      .element(page.getByRole("link", { name: copy.seePublicPage }))
      .toHaveAttribute("href", "/pausecon-2027");
    // At the band's right, how its sign-ups stand: how many, and how many wait for a place or a bed.
    const counts = document.querySelector("[class*=counts]")!.textContent;
    expect(counts).toContain(`268 ${copy.counts.signedUp}`);
    expect(counts).toContain(`2 ${copy.counts.places}`);
    // Those waiting for a place lead to their review.
    await expect
      .element(page.getByRole("link", { name: new RegExp(`^2 ${copy.counts.places}`) }))
      .toHaveAttribute("href", "/staff/outreach/conferences/1/review");
    expect(counts).toContain(`12 ${copy.counts.beds}`);
    await expect
      .element(page.getByRole("link", { name: new RegExp(`^12 ${copy.counts.beds.split("\n")[0]}`) }))
      .toHaveAttribute("href", "/staff/outreach/conferences/1/review");
    // At its top right, who's watching, then Edit, as a campaign's page has them.
    await expect
      .element(page.getByRole("button", { name: emailCopy.watching.name(true, exampleWatchers.length) }))
      .toBeVisible();
    await expect
      .element(page.getByRole("link", { name: copy.edit }))
      .toHaveAttribute("href", "/staff/outreach/conferences/1/edit");
  });

  it("lists its events as the events list does, for staff who don't see the people signed up", async () => {
    await render(view({ people: false, signups: null }));
    const words = eventsCopy.events.columns;
    expect(headings()).toEqual([
      words.when,
      words.name,
      words.venue,
      words.tags,
      words.going,
      eventsCopy.event.statuses.pending_approval,
    ]);
    expect(rows()[2]).toEqual([
      "28 Feb 2027, 18:30",
      `PauseCon: special guest panel${eventsCopy.events.visibility.private}${eventsCopy.events.requireApproval}`,
      "Friends House, London",
      "London",
      "96",
      "31",
    ]);
    // An event that needs no approval has a dash where nobody can wait.
    expect(rows()[0].at(-1)).toBe("–");
    await expect
      .element(page.getByRole("link", { name: "PauseCon: special guest panel" }))
      .toHaveAttribute("href", "/staff/outreach/events/evt-panel");
  });

  it("lists its sign-ups, each with where they stand for every event, their bed and their nights", async () => {
    await render(view());
    const words = copy.signups;
    const status = eventsCopy.event.statuses;
    // The events are grouped under one heading, the bed and its nights under another. Each event's column is
    // headed by its day over its time, leading to it, with its name as a tip. Who and when sort the list: when has
    // the arrow of how it's sorted, newest first, then each the arrow a click on it gives.
    expect(headings(SIGNUPS)).toEqual([
      copy.events,
      words.bed,
      `${eventsCopy.event.columns.name} ▲`,
      "Sat10:00",
      "Sun10:00",
      "Sun18:30",
      // No words over the bed's marks, which the group's heading says are of accommodation.
      "",
      // The nights' heading: each night the conference offers, its weekday over its day.
      `${words.nights}Fri26Sat27Sun28`,
      `${words.at} ▼ ▲`,
      words.approval,
    ]);
    // Under the headings, totals of every sign-up: how many going to each event, and how many beds each night needs.
    expect([...table(SIGNUPS).querySelectorAll("thead tr:last-child td")].map((td) => td.textContent)).toEqual([
      "",
      "212 going",
      "240 going",
      "96 going",
      "",
      "110",
      "",
      "",
    ]);
    await expect
      .element(page.getByRole("link", { name: eventsCopy.event.columns.name, exact: true }))
      .toHaveAttribute("href", "/staff/outreach/conferences/1?sort=name&dir=asc");
    await expect
      .element(page.getByRole("link", { name: words.at }))
      .toHaveAttribute("href", "/staff/outreach/conferences/1?sort=at&dir=asc");
    // The card's title says how many there are, and Download and Email sit at its right; one page of them has no
    // pages to go to.
    await expect.element(page.getByRole("heading", { name: words.titled(6) })).toBeVisible();
    expect(table(SIGNUPS).querySelector("thead th[aria-label]")!.getAttribute("aria-label")).toBe(words.bed);
    expect(page.getByRole("navigation", { name: staffVocabulary.paging.label }).query()).toBeNull();
    const panel = table(SIGNUPS).querySelectorAll("thead th")[5];
    expect(panel.querySelector("br")).not.toBeNull();
    const tip = panel.querySelector("[aria-describedby]")!.getAttribute("aria-describedby")!;
    await expect.poll(() => document.getElementById(tip)?.textContent).toBe("PauseCon: special guest panel");
    // Where each stands for an event, and for a bed, is a mark, named for a screen reader.
    expect(marked(SIGNUPS)).toEqual([
      // Just signed up: what the form asked of Luma, and the day Luma failed, which the import tries again.
      [
        "Tom Brown",
        status.approved,
        words.notOnLumaYet,
        status.pending_approval,
        words.beds.waiting,
        "",
        "4 Jan 2027",
        words.review,
      ],
      ["Jane Smith", status.approved, "", status.pending_approval, words.beds.approved, "", "2 Jan 2027", words.review],
      ["Ali Khan", "", status.approved, status.waitlist, "", "", "2 Jan 2027", ""],
      ["Priya Patel", "", "", status.declined, words.beds.declined, "", "1 Jan 2027", ""],
      // A bed approved, and no nights sent yet.
      ["Sam Jones", status.approved, "", "", words.beds.approved, words.nightsNotSent, "30 Dec 2026", ""],
      // Registered on Luma alone, with no supporter yet: no link, no bed.
      ["Lee Chen", "", status.approved, "", "", "", "29 Dec 2026", ""],
    ]);
    // Jane's nights are a strip of the conference's, named for a screen reader.
    await expect.element(page.getByRole("img", { name: "Fri 26 Feb, Sat 27 Feb" })).toBeVisible();
    expect(page.getByRole("link", { name: "Lee Chen" }).query()).toBeNull();
    await expect
      .element(page.getByRole("link", { name: /^Sat/ }))
      .toHaveAttribute("href", "/staff/outreach/events/evt-saturday");
    await expect.element(page.getByRole("button", { name: "Email them" })).toBeVisible();
    // Review, beside each waiting for a place, goes straight to them.
    await expect
      .element(page.getByRole("row", { name: /Tom Brown/ }).getByRole("link", { name: words.review }))
      .toHaveAttribute("href", "/staff/outreach/conferences/1/review?who=f5");
    await expect
      .element(page.getByLabelText(copy.signups.titled(6)).getByRole("link", { name: "Jane Smith" }))
      .toHaveAttribute("href", "/staff/supporters/people/14");
  });

  it("in a fixture build, links each approved bed to its nights form, and only then", async () => {
    await render(view({ fixtures: true }));
    const links = page.getByRole("link", { name: copy.signups.devNights }).all();
    // Jane's and Sam's beds are approved; Tom's waits and Priya's was declined.
    expect(links.map((link) => link.element().getAttribute("href"))).toEqual([
      "/staff/api/dev-nights?signup=4",
      "/staff/api/dev-nights?signup=1",
    ]);
    await render(view());
    expect(page.getByRole("columnheader", { name: copy.signups.dev }).query()).toBeNull();
  });

  it("gives Decide to someone waiting for a bed alone", async () => {
    const [tom] = exampleSignupsPage.signups;
    const bedAlone = { ...tom, events: {} };
    await render(view({ signups: { ...exampleSignupsPage, signups: [bedAlone], total: 1 } }));
    await expect
      .element(page.getByRole("row", { name: /Tom Brown/ }).getByRole("link", { name: copy.signups.review }))
      .toHaveAttribute("href", "/staff/outreach/conferences/1/review?who=f5");
  });

  it("gives the way to the sign-ups' other pages, keeping a sort that isn't the list's own", async () => {
    const more = { ...exampleSignupsPage, total: 250, page: 2, pages: 3 };
    const { rerender } = await render(view({ signups: more }));
    const pages = page.getByRole("navigation", { name: staffVocabulary.paging.label });
    await expect
      .element(pages.getByRole("link", { name: staffVocabulary.paging.next }))
      .toHaveAttribute("href", "/staff/outreach/conferences/1?page=3");
    await expect
      .element(pages.getByRole("link", { name: staffVocabulary.paging.previous }))
      .toHaveAttribute("href", "/staff/outreach/conferences/1");
    // Sorted by name, the other pages are too, and name's heading leads the other way.
    await rerender(view({ signups: { ...more, sort: { key: "name", dir: "asc" } } }));
    await expect
      .element(pages.getByRole("link", { name: staffVocabulary.paging.next }))
      .toHaveAttribute("href", "/staff/outreach/conferences/1?sort=name&dir=asc&page=3");
    await expect
      .element(page.getByRole("link", { name: eventsCopy.event.columns.name, exact: false }).first())
      .toHaveAttribute("href", "/staff/outreach/conferences/1?sort=name&dir=desc");
    // Oldest first isn't the list's own sort either.
    await rerender(view({ signups: { ...more, sort: { key: "at", dir: "asc" } } }));
    await expect
      .element(pages.getByRole("link", { name: staffVocabulary.paging.next }))
      .toHaveAttribute("href", "/staff/outreach/conferences/1?sort=at&dir=asc&page=3");
  });

  it("says so when nobody has signed up", async () => {
    await render(view({ signups: { ...exampleSignupsPage, signups: [], total: 0 } }));
    await expect.element(page.getByText(copy.signups.none)).toBeVisible();
    await expect.element(page.getByRole("heading", { name: copy.signups.titled(0) })).toBeVisible();
  });

  it("has no button to email those going, no sign-ups and no way to the review, for staff who don't see supporters", async () => {
    await render(view({ people: false, signups: null }));
    await expect.element(page.getByRole("heading", { level: 2, name: copy.eventsTitle })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Email them" })).not.toBeInTheDocument();
    expect(document.querySelector(SIGNUPS)).toBeNull();
    expect(document.querySelector('a[href$="/review"]')).toBeNull();
  });

  it("says one just made has no events and offers no beds, with no one to email", async () => {
    await render(view({ conference: exampleConferenceEmpty }));
    await expect.element(page.getByText(copy.noEvents)).toBeVisible();
    expect(fact(copy.nights)).toBe(copy.noNights);
    expect(fact(copy.when)).toBeUndefined();
    expect(document.querySelector("[class*=counts]")).toBeNull();
    await expect.element(page.getByRole("button", { name: "Email them" })).not.toBeInTheDocument();
  });

  it("says one just made has no events to staff who don't see the people signed up, too", async () => {
    await render(view({ conference: exampleConferenceEmpty, people: false, signups: null }));
    await expect.element(page.getByText(copy.noEvents)).toBeVisible();
  });
});
