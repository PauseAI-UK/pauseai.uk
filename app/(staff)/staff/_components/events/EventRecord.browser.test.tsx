import { staffHref } from "@/lib/staff-links";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import EventRecord from "./EventRecord";
import { exampleCounts, exampleGuests, exampleGuestsAnsweringNothing, exampleQuestions } from "./EventRecord.examples";
import { exampleEvents, exampleEventsNow } from "./EventsTable.examples";
import { eventsCopy } from "./copy";

const copy = eventsCopy.events;
const words = eventsCopy.event;
const protest = exampleEvents.find((event) => event.id === "evt-protest")!;
const removed = exampleEvents.find((event) => event.id === "evt-social")!;

/** The guests' table's headings. */
const headings = () =>
  [...document.querySelectorAll("[aria-labelledby=event-guests] thead th")].map((th) => th.textContent);
/** The fold of the questions, at the page's foot. */
const questionsFold = () => document.getElementById("event-questions")!.closest("details")!;
const row = (name: string) => [...document.querySelectorAll("tbody tr")].find((tr) => tr.textContent!.includes(name))!;
const cells = (name: string) => [...row(name).querySelectorAll("td")].map((td) => td.textContent);

describe("EventRecord", () => {
  it("shows the event's facts, its hosts and its page on Luma, and how many have each status", async () => {
    await render(
      <EventRecord
        organisation={PAUSEAI_UK_ORGANISATION}
        event={protest}
        questions={[]}
        guests={exampleGuests}
        counts={exampleCounts(exampleGuests)}
        now={exampleEventsNow}
        edit={null}
        broadcast={null}
      />,
    );
    await expect.element(page.getByRole("heading", { level: 1, name: protest.name })).toBeVisible();
    // Its venue, as Luma's event page says it, and its tags, Big events among them, with no mark of its own beside the title.
    await expect.element(page.getByText("Parliament Square, London", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Big events, London", { exact: true })).toBeVisible();
    expect(page.getByText("Big events", { exact: true }).elements()).toEqual([]);
    expect(document.body.textContent).not.toContain(copy.noTag);
    await expect.element(page.getByRole("link", { name: copy.doc })).toHaveAttribute("href", protest.doc!);
    await expect.element(page.getByRole("link", { name: "Jane Smith" }).first()).toBeVisible();
    await expect.element(page.getByRole("link", { name: words.lumaLink })).toHaveAttribute("href", protest.url);
    await expect
      .element(page.getByRole("link", { name: copy.editOnLuma }))
      .toHaveAttribute("href", "https://luma.com/event/manage/evt-protest");
    const counts = document.querySelector("[class*=counts]")!.textContent;
    expect(counts).toContain(`2 ${words.counted.approved}`);
    expect(counts).toContain(`1 ${words.counted.pending_approval}`);
    expect(counts).toContain(`1 ${words.counted.waitlist}`);
    expect(counts).toContain(`1 ${words.counted.declined}`);
    expect(document.body.textContent).not.toContain(copy.removed);
  });

  it("calls no tag an error only where the organisation's calendar tags its events", async () => {
    const record = (event: typeof protest, organisation = PAUSEAI_UK_ORGANISATION) => (
      <EventRecord
        organisation={organisation}
        event={event}
        questions={[]}
        guests={[]}
        counts={exampleCounts([])}
        now={exampleEventsNow}
        edit={null}
        broadcast={null}
      />
    );
    const untagged = { ...protest, tags: [], taggedOnline: false };
    const { rerender } = await render(record(untagged));
    await expect.element(page.getByText(copy.noTag)).toHaveClass(/missing/);
    await rerender(record({ ...untagged, calendarTagged: false }, ALLIANCE_ORGANISATION));
    await expect.element(page.getByText(copy.noTag)).not.toHaveClass(/missing/);
  });

  it("puts its Edit at the band's top right, beside the title", async () => {
    await render(
      <EventRecord
        organisation={PAUSEAI_UK_ORGANISATION}
        event={protest}
        questions={[]}
        guests={[]}
        counts={exampleCounts([])}
        now={exampleEventsNow}
        edit={<button>Edit it</button>}
        broadcast={null}
      />,
    );
    const heading = page.getByRole("heading", { level: 1, name: protest.name }).element().parentElement!;
    expect(heading.querySelector("button")!.textContent).toBe("Edit it");
    // Beside it, the button to change it on Luma, which opens in a new tab.
    const luma = heading.querySelector<HTMLAnchorElement>("a")!;
    expect(luma.textContent).toContain(copy.editOnLuma);
    expect(luma.getAttribute("href")).toBe("https://luma.com/event/manage/evt-protest");
    expect(luma.target).toBe("_blank");
  });

  it("lists each guest with their status and dates, and the postcode, address, phone and Came from columns some have", async () => {
    await render(
      <EventRecord
        organisation={PAUSEAI_UK_ORGANISATION}
        event={protest}
        questions={[]}
        guests={exampleGuests}
        counts={exampleCounts(exampleGuests)}
        now={exampleEventsNow}
        edit={null}
        broadcast={<button>Email</button>}
      />,
    );
    await expect.element(page.getByRole("heading", { name: words.guests })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Email" })).toBeVisible();
    // Who they are, then how they stand, with the dates that date it.
    expect(headings()).toEqual([
      words.columns.name,
      words.columns.postcode("postcode"),
      words.columns.addressFirstLine,
      words.columns.phone,
      words.columns.cameFrom,
      words.columns.status,
      words.columns.registered,
      words.columns.changed,
    ]);
    expect(cells("Jane Smith")).toEqual([
      "Jane Smith",
      "SW1A 1AA",
      "1 High Street",
      "07700 900123",
      "newsletter",
      words.statuses.approved,
      "20 Oct 2026",
      "20 Oct 2026",
    ]);
    // Linked to their supporter, or not yet.
    expect(row("Jane Smith").querySelector("a")!.getAttribute("href")).toBe(staffHref.supporter(12));
    expect(row("John Smith").querySelector("a")).toBeNull();
    // No name on Luma: their email.
    expect(cells("no.name@example.com")[5]).toBe(words.statuses.pending_approval);
    expect(cells("Ann Lee")[7]).toBe("28 Oct 2026");
    expect(cells("Sam Jones")[4]).toBe("brixton");
  });

  it("leaves out the postcode, address, phone and Came from columns when no guest has one, and the questions when it asks none", async () => {
    await render(
      <EventRecord
        organisation={PAUSEAI_UK_ORGANISATION}
        event={protest}
        questions={[]}
        guests={exampleGuestsAnsweringNothing}
        counts={exampleCounts(exampleGuestsAnsweringNothing)}
        now={exampleEventsNow}
        edit={null}
        broadcast={null}
      />,
    );
    expect(headings()).toEqual([
      words.columns.name,
      words.columns.status,
      words.columns.registered,
      words.columns.changed,
    ]);
    await expect.element(page.getByRole("heading", { name: words.questions.title })).not.toBeInTheDocument();
  });

  it("lists the questions it asks on Luma in a fold under its guests, each with what the site keeps of its answers", async () => {
    await render(
      <EventRecord
        organisation={PAUSEAI_UK_ORGANISATION}
        event={protest}
        questions={exampleQuestions}
        guests={exampleGuests}
        counts={exampleCounts(exampleGuests)}
        now={exampleEventsNow}
        edit={null}
        broadcast={null}
      />,
    );
    await expect.element(page.getByRole("heading", { name: words.questions.title })).toBeVisible();
    // Folded, with how many it asks, until its title is pressed.
    expect(questionsFold().open).toBe(false);
    expect(questionsFold().querySelector("summary")!.textContent).toBe(`${words.questions.title} 3`);
    await page.getByRole("heading", { name: words.questions.title }).click();
    expect(questionsFold().open).toBe(true);
    expect([...questionsFold().querySelectorAll("thead th")].map((th) => th.textContent)).toEqual([
      words.questions.columns.question,
      words.questions.columns.kept,
    ]);
    expect(cells("What's your postcode?")).toEqual([
      "What's your postcode?",
      words.questions.kept.postcode("postcode"),
    ]);
    expect(cells("First line of your address")).toEqual([
      "First line of your address",
      words.questions.kept.addressFirstLine,
    ]);
    // One whose answers stay on Luma: nothing beside it.
    expect(cells("Have you met your MP before?")).toEqual(["Have you met your MP before?", ""]);
    const titles = [...document.querySelectorAll("#event-questions, #event-guests")].map((title) => title.id);
    expect(titles).toEqual(["event-guests", "event-questions"]);
  });

  it("calls a postal code what the organisation's country calls one, in its column and beside its question", async () => {
    await render(
      <EventRecord
        organisation={ALLIANCE_ORGANISATION}
        event={protest}
        questions={[{ label: "What's your ZIP code?", kept: "postcode" }]}
        guests={[{ ...exampleGuests[0], postcode: "94103" }]}
        counts={exampleCounts(exampleGuests)}
        now={exampleEventsNow}
        edit={null}
        broadcast={null}
      />,
    );
    expect(headings()[1]).toBe("ZIP code");
    expect(cells(exampleGuests[0].name)[1]).toBe("94103");
    await page.getByRole("heading", { name: words.questions.title }).click();
    expect(cells("What's your ZIP code?")).toEqual(["What's your ZIP code?", "Their ZIP code"]);
  });

  it("says when no one has registered, and tags an event taken off Luma", async () => {
    await render(
      <EventRecord
        organisation={PAUSEAI_UK_ORGANISATION}
        event={removed}
        questions={[]}
        guests={[]}
        counts={exampleCounts([])}
        now={exampleEventsNow}
        edit={null}
        broadcast={null}
      />,
    );
    await expect.element(page.getByText(words.noGuests)).toBeVisible();
    await expect.element(page.getByText(copy.removed)).toBeVisible();
    await expect.element(page.getByText(copy.online)).not.toBeInTheDocument();
    expect(document.querySelector("table")).toBeNull();
  });

  it("says nothing of hosts for an event with none", async () => {
    await render(
      <EventRecord
        organisation={PAUSEAI_UK_ORGANISATION}
        event={{ ...protest, venue: null, city: null, locationType: "meet", tags: ["Online"], hosts: [] }}
        questions={[]}
        guests={[]}
        counts={exampleCounts([])}
        now={exampleEventsNow}
        edit={null}
        broadcast={<button>Email</button>}
      />,
    );
    // Online, its venue and its tag.
    expect(page.getByText(copy.online, { exact: true }).all()).toHaveLength(2);
    expect(document.body.textContent).not.toContain(copy.columns.hosts);
  });
});
