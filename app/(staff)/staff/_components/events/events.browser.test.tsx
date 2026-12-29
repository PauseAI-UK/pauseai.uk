import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import EventColumns, { EventsList } from "./EventColumns";
import type { SaveEvent } from "./EventEdit";
import EventFilters, { eventWords } from "./EventFilters";
import EventsTable, { EventGroups, EventsIntro, EventTabs } from "./EventsTable";
import {
  exampleEvents,
  exampleEventsNow,
  exampleEventsTab,
  exampleEventsToCome,
  exampleStaff,
} from "./EventsTable.examples";
import { EventColumnsExample, EventsListExample } from "./EventColumns.gallery.client";
import { EventsTableExample } from "./EventsTable.gallery.client";
import { eventsCopy } from "./copy";
import { supportersCopy } from "@/lib/supporters/copy";

const copy = eventsCopy.events;
const noAction: SaveEvent = async () => ({ ok: true, emailed: [], owner: null });

/** The events table on a tab, with filters as typed (`params`), saving with `save`. */
function renderTable(params: Parameters<typeof exampleEventsTab>[0] = {}, save: SaveEvent = noAction) {
  const { search, found } = exampleEventsTab(params);
  return render(
    <EventsTable
      organisation={PAUSEAI_UK_ORGANISATION}
      found={found}
      search={search}
      staff={exampleStaff}
      now={exampleEventsNow}
      save={save}
    />,
  );
}

const row = (name: string) => page.getByRole("row").filter({ hasText: name });
/** A column's heading, by its words. */
const th = (label: string) =>
  [...document.querySelectorAll("thead th")].find((cell) => cell.textContent!.startsWith(label))!;
/** The note over the table of whom a save emailed. */
const status = () => document.querySelector("[role=status]")!;
const names = () => [...document.querySelectorAll("tbody tr")].map((tr) => tr.querySelector("a")!.textContent);

/** An event's edit bubble's form, and its fields and buttons. */
const bubble = (name: string) => {
  const form = page.getByRole("form", { name: copy.editLabel(name) });
  return {
    form,
    owner: form.getByLabelText(copy.owner),
    doc: form.getByLabelText(copy.docField),
    save: form.getByRole("button", { name: copy.save }),
    cancel: form.getByRole("button", { name: copy.cancel }),
  };
};
/** Whether a form's bubble is open. */
const open = (label: string) =>
  document.querySelector(`form[aria-label="${label}"]`)!.closest("[popover]")!.matches(":popover-open");
/** The text of a row's cells, but its Edit's, whose bubble holds a form. */
const cells = (name: string) =>
  [...row(name).element().querySelectorAll("td")].slice(0, -1).map((td) => td.textContent);

describe("EventsTable", () => {
  it("lists those to come, soonest first, each with its day, name and marks, venue, tags, who's going, hosts, owner and doc", async () => {
    await renderTable();
    await expect.element(page.getByText(copy.total(2))).toBeVisible();
    expect(names()).toEqual(["PauseAI London: Protest at Parliament", "AI risk talk"]);
    const headings = [...document.querySelectorAll("thead th")].map((th) => th.textContent!.replace(/[▲▼ ]+$/, ""));
    expect(headings).toEqual([
      copy.columns.when,
      copy.columns.name,
      copy.columns.venue,
      copy.columns.tags,
      copy.columns.going,
      copy.columns.hosts,
      copy.owner,
      copy.doc,
      "",
    ]);
    expect(cells("Protest at Parliament")).toEqual([
      "21 Nov 2026",
      "PauseAI London: Protest at Parliament",
      "Parliament Square, London",
      "Big events, London",
      "42",
      `Jane Smith, John Smith, ${supportersCopy.supporters.noName}`,
      "joseph@pauseai.uk",
      copy.doc,
    ]);
    const protest = row("Protest at Parliament");
    await expect
      .element(protest.getByRole("link", { name: "PauseAI London: Protest at Parliament" }))
      .toHaveAttribute("href", "/staff/outreach/events/evt-protest");
    await expect
      .element(protest.getByRole("link", { name: copy.doc }))
      .toHaveAttribute("href", "https://docs.google.com/document/d/example-protest-plan/edit");
    // The owner's address, not in bold, may break before its @, so the column takes little room.
    const cell = protest.getByRole("cell").nth(6).element();
    expect(cell.querySelector("strong")).toBeNull();
    expect(cell.querySelector("span span")!.innerHTML).toBe("joseph<wbr>@pauseai.uk");
    // To come with no owner: an error. With no doc: only a dash.
    await expect.element(row("AI risk talk").getByRole("cell").nth(6).getByText(copy.noOwner)).toHaveClass(/missing/);
    expect(cells("AI risk talk")[2]).toBe("The Oxford Blue, Oxford");
    expect(cells("AI risk talk")[7]).toBe("–");
    // The venue sorts; the tags don't.
    expect(th(copy.columns.venue).querySelector("a")!.getAttribute("href")).toBe(
      "/staff/outreach/events?sort=venue&dir=asc",
    );
    expect(th(copy.columns.tags).querySelector("a")).toBeNull();
    // Sorted by when, soonest first: its heading says so, and leads to the other way; the doc's sorts too.
    const when = th(copy.columns.when);
    expect(when.getAttribute("aria-sort")).toBe("ascending");
    expect(when.querySelector("a")!.getAttribute("href")).toBe("/staff/outreach/events?sort=start&dir=desc");
    expect(th(copy.columns.going).querySelector("a")!.getAttribute("href")).toBe(
      "/staff/outreach/events?sort=going&dir=desc",
    );
    expect(th(copy.doc).querySelector("a")!.getAttribute("href")).toBe("/staff/outreach/events?sort=doc&dir=asc");
    // Only Edit on each; its bubble shut.
    expect(page.getByRole("button", { name: copy.edit, exact: true }).all()).toHaveLength(2);
    expect(open(copy.editLabel("AI risk talk"))).toBe(false);
  });

  it("lists those past, latest first, what they lack only said, and leaves out those taken off Luma", async () => {
    await renderTable({ when: "past" });
    expect(names()).toEqual(["Lobbying your MP (online training)", "PauseAI London March"]);
    expect(cells("online training")[2]).toBe(copy.online);
    expect(cells("London March")[7]).toBe("–");
    const when = th(copy.columns.when);
    expect(when.getAttribute("aria-sort")).toBe("descending");
    // Its links keep the tab.
    expect(when.querySelector("a")!.getAttribute("href")).toBe("/staff/outreach/events?when=past&sort=start&dir=asc");
  });

  it("marks one that isn't public, one whose guests need approval, one whose venue only they see, and one that asks questions of its own", async () => {
    await renderTable({ when: "past" });
    await expect.element(row("online training").getByText(copy.visibility.private)).toBeVisible();
    expect(row("London March").element().textContent).not.toContain(copy.visibility.private);
    await renderTable({});
    await expect.element(row("AI risk talk").getByText(copy.requireApproval)).toBeVisible();
    await expect.element(row("AI risk talk").getByText(copy.locationGuestsOnly)).toBeVisible();
    expect(row("Protest").element().textContent).not.toContain(copy.requireApproval);
    expect(row("Protest").element().textContent).not.toContain(copy.locationGuestsOnly);
    await expect.element(row("AI risk talk").getByText(copy.customQuestions)).toBeVisible();
    expect(row("Protest").element().textContent).not.toContain(copy.customQuestions);
  });

  it("lists only those taken off Luma, when asked, marked, what they lack only said", async () => {
    await renderTable({ when: "past", mark: "removed" });
    expect(names()).toEqual(["PauseAI Manchester Social"]);
    await expect.element(row("Manchester Social").getByText(copy.removed)).toBeVisible();
    await expect
      .element(row("Manchester Social").getByRole("cell").nth(6).getByText(copy.noOwner))
      .not.toHaveClass(/missing/);
    // No tag, said only, as it's past.
    expect(cells("Manchester Social").slice(2, 4)).toEqual(["Manchester", copy.noTag]);
    await expect
      .element(row("Manchester Social").getByRole("cell").nth(3).getByText(copy.noTag))
      .not.toHaveClass(/missing/);
  });

  it("doesn't call one to come with no owner an error once it's been taken off Luma", async () => {
    const [soon] = exampleEvents;
    const found = { events: [{ ...soon, owner: null, removed: true }], total: 1, pages: 1, removed: 0 };
    const { search } = exampleEventsTab({ mark: "removed" });
    await render(
      <EventsTable
        organisation={PAUSEAI_UK_ORGANISATION}
        found={found}
        search={search}
        staff={exampleStaff}
        now={exampleEventsNow}
        save={noAction}
      />,
    );
    await expect.element(row("Protest").getByRole("cell").nth(6).getByText(copy.noOwner)).not.toHaveClass(/missing/);
    await expect.element(row("Protest").getByText(copy.removed)).toBeVisible();
  });

  it("doesn't call one to come with no tag an error where the organisation's calendar has no tags", async () => {
    const [soon] = exampleEvents;
    const untagged = { ...soon, tags: [], taggedOnline: false, calendarTagged: false };
    await render(
      <EventsTable
        organisation={ALLIANCE_ORGANISATION}
        found={{ events: [untagged], total: 1, pages: 1, removed: 0 }}
        search={exampleEventsTab().search}
        staff={exampleStaff}
        now={exampleEventsNow}
        save={noAction}
      />,
    );
    await expect.element(row("Protest").getByRole("cell").nth(3).getByText(copy.noTag)).not.toHaveClass(/missing/);
  });

  it("calls one to come with no tag an error where the calendar tags its events", async () => {
    const [soon] = exampleEvents;
    const untagged = { ...soon, tags: [], taggedOnline: false };
    await render(
      <EventsTable
        organisation={PAUSEAI_UK_ORGANISATION}
        found={{ events: [untagged], total: 1, pages: 1, removed: 0 }}
        search={exampleEventsTab().search}
        staff={exampleStaff}
        now={exampleEventsNow}
        save={noAction}
      />,
    );
    await expect.element(row("Protest").getByRole("cell").nth(3).getByText(copy.noTag)).toHaveClass(/missing/);
  });

  it("still calls one earlier today with no owner an error", async () => {
    const [soon] = exampleEvents;
    const today = { ...soon, owner: null, startAt: new Date("2026-11-02T09:00:00.000Z") };
    await render(
      <EventsTable
        organisation={PAUSEAI_UK_ORGANISATION}
        found={{ events: [today], total: 1, pages: 1, removed: 0 }}
        search={exampleEventsTab().search}
        staff={exampleStaff}
        now={exampleEventsNow}
        save={noAction}
      />,
    );
    await expect.element(row("Protest").getByRole("cell").nth(6).getByText(copy.noOwner)).toHaveClass(/missing/);
  });

  it("shows each event's hosts before its owner, each linked to their supporter once linked, never by email", async () => {
    await renderTable();
    const headings = [...document.querySelectorAll("thead th")].map((th) => th.textContent!.replace(/[▲▼ ]+$/, ""));
    expect(headings.slice(5, 7)).toEqual([copy.columns.hosts, copy.owner]);
    const hosts = row("Protest at Parliament").getByRole("cell").nth(5);
    expect(hosts.element().textContent).toBe(`Jane Smith, John Smith, ${supportersCopy.supporters.noName}`);
    await expect
      .element(hosts.getByRole("link", { name: "Jane Smith" }))
      .toHaveAttribute("href", "/staff/supporters/people/12");
    expect(hosts.getByRole("link", { name: "John Smith" }).query()).toBeNull();
    await expect
      .element(hosts.getByRole("link", { name: supportersCopy.supporters.noName }))
      .toHaveAttribute("href", "/staff/supporters/people/14");
    expect(document.body.textContent).not.toContain("@example.com");
    // Its heading doesn't sort.
    expect(th(copy.columns.hosts).querySelector("a")).toBeNull();
  });

  it("leads to its other pages, keeping the tab and filters", async () => {
    const { search } = exampleEventsTab({ when: "past", tag: "London" });
    const found = { events: exampleEvents, total: 150, pages: 2, removed: 0 };
    await render(
      <EventsTable
        organisation={PAUSEAI_UK_ORGANISATION}
        found={found}
        search={search}
        staff={exampleStaff}
        now={exampleEventsNow}
        save={noAction}
      />,
    );
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.paging.next }))
      .toHaveAttribute("href", "/staff/outreach/events?when=past&tag=London&page=2");
  });

  it("says when the filters find none, and leads to a search's matches among those taken off Luma", async () => {
    await renderTable({ q: "nothing like this" });
    await expect.element(page.getByText(copy.noneFound)).toBeVisible();
    expect(page.getByRole("link", { name: copy.removedMatches(1) }).all()).toHaveLength(0);
    await renderTable({ when: "past", q: "social" });
    await expect
      .element(page.getByRole("link", { name: copy.removedMatches(1) }))
      .toHaveAttribute("href", "/staff/outreach/events?when=past&q=social&mark=removed");
  });

  it("opens a bubble from Edit with its owner and doc, Save off till one changes, Cancel closing it as it was", async () => {
    await renderTable();
    await row("AI risk talk").getByRole("button", { name: copy.edit }).click();
    const { form, owner, doc, save, cancel } = bubble("AI risk talk");
    await expect.element(form).toBeVisible();
    await expect.element(owner).toHaveValue("");
    // No owner can't be chosen back.
    await expect.element(form.getByRole("option", { name: copy.noOwner })).toBeDisabled();
    await expect.element(doc).toHaveAttribute("placeholder", copy.docPlaceholder);
    // Its tags, place and the rest are changed on Luma.
    await expect
      .element(form.getByRole("link", { name: copy.editOnLuma }))
      .toHaveAttribute("href", "https://luma.com/event/manage/evt-oxford-talk");
    await expect.element(save).toBeDisabled();
    await doc.fill("https://docs.google.com/document/d/abc/edit");
    await expect.element(save).toBeEnabled();
    // Back as it was, off again.
    await doc.fill("");
    await expect.element(save).toBeDisabled();
    await owner.selectOptions("sean@pauseai.uk");
    await expect.element(save).toBeEnabled();
    await cancel.click();
    await expect.poll(() => open(copy.editLabel("AI risk talk"))).toBe(false);
    // Opened again, as it was.
    await row("AI risk talk").getByRole("button", { name: copy.edit }).click();
    await expect.element(owner).toHaveValue("");
    await expect.element(save).toBeDisabled();
    // The table didn't change.
    expect(cells("AI risk talk")[6]).toBe(copy.noOwner);
  });

  it("begins with the owner and doc it has", async () => {
    await renderTable();
    await row("Protest at Parliament").getByRole("button", { name: copy.edit }).click();
    const { form, owner, doc } = bubble("PauseAI London: Protest at Parliament");
    await expect.element(owner).toHaveValue("joseph@pauseai.uk");
    await expect.element(doc).toHaveValue("https://docs.google.com/document/d/example-protest-plan/edit");
    await expect.element(form.getByRole("option", { name: copy.noOwner })).not.toBeInTheDocument();
  });

  it("saves the owner and doc together, only a link to Google, then closes", async () => {
    const save = vi.fn<SaveEvent>(async (form) => ({ ok: true, emailed: [], owner: form.get("owner") as string }));
    await renderTable({}, save);
    await row("AI risk talk").getByRole("button", { name: copy.edit }).click();
    const fields = bubble("AI risk talk");
    await fields.owner.selectOptions("sean@pauseai.uk");
    // Anywhere else, the browser won't send it.
    await fields.doc.fill("https://example.com/plan");
    await fields.save.click();
    expect(save).not.toHaveBeenCalled();
    const doc = "https://docs.google.com/document/d/abc/edit";
    await fields.doc.fill(doc);
    await fields.save.click();
    await vi.waitFor(() => expect(save).toHaveBeenCalledOnce());
    const form = save.mock.calls[0][0];
    expect([form.get("eventId"), form.get("owner"), form.get("doc")]).toEqual([
      "evt-oxford-talk",
      "sean@pauseai.uk",
      doc,
    ]);
    await expect.poll(() => open(copy.editLabel("AI risk talk"))).toBe(false);
    // Emailing no one, it says nothing.
    expect(status().textContent).toBe("");
  });

  it("says whom a save emailed, over the table, till its × closes it", async () => {
    const save: SaveEvent = async () => ({
      ok: true,
      emailed: ["sean@pauseai.uk", "joseph@pauseai.uk"],
      owner: "sean@pauseai.uk",
    });
    await renderTable({}, save);
    await row("AI risk talk").getByRole("button", { name: copy.edit }).click();
    const fields = bubble("AI risk talk");
    await fields.owner.selectOptions("sean@pauseai.uk");
    await fields.save.click();
    await vi.waitFor(() =>
      expect(status().textContent).toContain(copy.emailed(["sean@pauseai.uk", "joseph@pauseai.uk"], "sean@pauseai.uk")),
    );
    await page.getByRole("button", { name: copy.closeEmailed }).click();
    await expect.element(page.getByRole("button", { name: copy.closeEmailed })).not.toBeInTheDocument();
    expect(status().textContent).toBe("");
  });

  it("says under the buttons that a save failed, the bubble still open with the link as typed", async () => {
    // What a Server Action rejects with when the server threw: a digest, so the site isn't told of it again.
    const save = vi.fn<SaveEvent>().mockRejectedValue(Object.assign(new Error("Server"), { digest: "1" }));
    await renderTable({}, save);
    await row("AI risk talk").getByRole("button", { name: copy.edit }).click();
    const fields = bubble("AI risk talk");
    const doc = "https://docs.google.com/document/d/abc/edit";
    await fields.doc.fill(doc);
    await fields.save.click();
    await expect.element(fields.form.getByRole("alert")).toHaveTextContent(staffVocabulary.notDone);
    expect(open(copy.editLabel("AI risk talk"))).toBe(true);
    await expect.element(fields.doc).toHaveValue(doc);
    expect(status().textContent).toBe("");
  });
});

describe("EventColumns", () => {
  const renderColumns = (grouping: "owner" | "tag", save: SaveEvent = noAction) =>
    render(
      <EventColumns
        organisation={PAUSEAI_UK_ORGANISATION}
        events={exampleEventsToCome}
        grouping={grouping}
        staff={exampleStaff}
        now={exampleEventsNow}
        save={save}
      />,
    );
  /** A list's card's head: its title, then how many at its right. */
  const head = (card: Element) => card.querySelector("h2")!.parentElement!.textContent!;
  const headings = () => [...document.querySelectorAll("section")].map(head);
  /** A list, by its head's words, which end in its count. */
  const list = (title: string) =>
    [...document.querySelectorAll("section")].find((one) => new RegExp(`^${title}\\d+$`).test(head(one)))!;
  /** What a list's line for an event says, and the line. */
  const lineIn = (title: string, name: string) =>
    [...list(title).querySelectorAll("li")].find((li) => li.textContent!.includes(name))!;

  it("lists by owner, No owner first in red, each with its count, and on each line its venue, and No tag in red", async () => {
    await renderColumns("owner");
    expect(headings()).toEqual(["No owner2", "jo@pauseai.uk2", "joseph@pauseai.uk7"]);
    // Each a card, named by its title; No owner's in red, with its warning.
    await expect.element(page.getByRole("region", { name: "jo@pauseai.uk", exact: true })).toBeVisible();
    const title = (name: string) => list(name).querySelector("h2 > span")!;
    expect(list("No owner").querySelector("h2 svg")).not.toBeNull();
    expect(list("joseph@pauseai.uk").querySelector("h2 svg")).toBeNull();
    expect(getComputedStyle(title("No owner")).color).not.toBe(getComputedStyle(title("joseph@pauseai.uk")).color);
    // An event's date leads its row, before its name.
    expect(lineIn("No owner", "AI risk talk").textContent).toMatch(/^\d+ \w+ 2026AI risk talk/);
    expect(lineIn("No owner", "AI risk talk").textContent).toContain("Oxford");
    expect(lineIn("No owner", "Leeds first meet-up").textContent).toContain("Leeds");
    expect(lineIn("jo@pauseai.uk", "New volunteers' welcome").textContent).toContain(`${copy.online}${copy.noTag}`);
    expect(lineIn("jo@pauseai.uk", "New volunteers' welcome").querySelector("svg")).not.toBeNull();
    expect(lineIn("jo@pauseai.uk", "Scotland organisers' call").textContent).toContain(copy.online);
    expect(lineIn("jo@pauseai.uk", "Scotland organisers' call").textContent).not.toContain(copy.noTag);
    expect(lineIn("jo@pauseai.uk", "Scotland organisers' call").textContent).toContain("6 going");
    expect(lineIn("jo@pauseai.uk", "Scotland organisers' call").textContent).toContain(copy.visibility["members-only"]);
    expect(lineIn("jo@pauseai.uk", "Scotland organisers' call").textContent).toContain(copy.requireApproval);
    const links = (name: string) =>
      // Those on the line, not in its Edit bubble.
      [...lineIn("joseph@pauseai.uk", name).querySelectorAll("a:not([popover] a)")].map((a) => a.textContent);
    expect(links("London pub social")).toEqual(["London pub social", copy.doc]);
    expect(links("London stall")).toEqual(["London stall"]);
  });

  it("lists by tag, an event in a list for each, saying its others and who owns it, in red if no one does", async () => {
    await renderColumns("tag");
    expect(headings()).toEqual(["London7", "Oxford1", "Scotland1", "Big events1", "Online1", "No tag2"]);
    // The same line in each list: its venue, and who owns it; no other tags.
    expect(lineIn("Scotland", "Scotland organisers' call").textContent).toContain(copy.online);
    expect(lineIn("Scotland", "Scotland organisers' call").textContent).not.toContain("also");
    expect(lineIn("Scotland", "Scotland organisers' call").querySelector("strong")!.textContent).toBe("jo@pauseai.uk");
    expect(lineIn("Online", "Scotland organisers' call").textContent).toContain(copy.online);
    expect(lineIn("Oxford", "AI risk talk").textContent).toContain(copy.noOwner);
    expect(lineIn("Oxford", "AI risk talk").querySelector("svg")).not.toBeNull();
    expect(lineIn("Oxford", "AI risk talk").textContent).toContain("Oxford");
    expect(list("No tag").querySelector("h2 svg")).toBeNull();
  });

  it("opens each list's own Edit bubble for an event in two lists", async () => {
    await renderColumns("tag");
    lineIn("Online", "Scotland organisers' call").querySelector("button")!.click();
    const open = document.querySelectorAll("[popover]:popover-open");
    expect(open).toHaveLength(1);
    expect(list("Online").contains(open[0])).toBe(true);
    expect(list("Scotland").contains(open[0])).toBe(false);
  });

  it("folds a list after five, the later events opening under it", async () => {
    await renderColumns("owner");
    const fold = document.querySelector("details")!;
    expect(fold.open).toBe(false);
    await page.getByText(copy.lists.more(2)).click();
    expect(fold.open).toBe(true);
    await expect.element(page.getByRole("link", { name: "London panel" })).toBeVisible();
  });

  it("doesn't call one with no tag an error where the organisation's calendar has no tags", async () => {
    const [soon] = exampleEvents;
    await render(
      <EventColumns
        organisation={ALLIANCE_ORGANISATION}
        events={[{ ...soon, tags: [], taggedOnline: false, calendarTagged: false }]}
        grouping="owner"
        staff={exampleStaff}
        now={exampleEventsNow}
        save={noAction}
      />,
    );
    await expect.element(page.getByText(copy.noTag)).not.toHaveClass(/missing/);
  });

  it("has no fold on a list of five or fewer", async () => {
    await render(
      <EventColumns
        organisation={PAUSEAI_UK_ORGANISATION}
        events={exampleEventsToCome.slice(0, 5)}
        grouping="owner"
        staff={exampleStaff}
        now={exampleEventsNow}
        save={noAction}
      />,
    );
    expect(document.querySelector("details")).toBeNull();
  });

  it("says so when there are none", async () => {
    await render(
      <EventColumns
        organisation={PAUSEAI_UK_ORGANISATION}
        events={[]}
        grouping="tag"
        staff={exampleStaff}
        now={exampleEventsNow}
        save={noAction}
      />,
    );
    await expect.element(page.getByText(copy.noneFound)).toBeVisible();
  });

  it("says how many over the lists", async () => {
    await render(
      <EventColumns
        organisation={PAUSEAI_UK_ORGANISATION}
        events={exampleEventsToCome}
        grouping="tag"
        staff={exampleStaff}
        now={exampleEventsNow}
        save={noAction}
      />,
    );
    await expect.element(page.getByText(copy.total(exampleEventsToCome.length))).toBeVisible();
  });

  it("leaves No owner plain once its events have been held, as they no longer need one", async () => {
    const after = new Date("2027-01-01T12:00:00.000Z");
    await render(
      <EventColumns
        organisation={PAUSEAI_UK_ORGANISATION}
        events={exampleEventsToCome}
        grouping="owner"
        staff={exampleStaff}
        now={after}
        save={noAction}
      />,
    );
    expect(list("No owner").querySelector("h2 svg")).toBeNull();
    document.body.innerHTML = "";
    await render(
      <EventColumns
        organisation={PAUSEAI_UK_ORGANISATION}
        events={exampleEventsToCome}
        grouping="tag"
        staff={exampleStaff}
        now={after}
        save={noAction}
      />,
    );
    expect(lineIn("Oxford", "AI risk talk").textContent).toContain(copy.noOwner);
    expect(lineIn("Oxford", "AI risk talk").querySelector("svg")).toBeNull();
  });
});

describe("EventsList", () => {
  const renderList = (params: Parameters<typeof exampleEventsTab>[0]) => {
    const { search, found } = exampleEventsTab(params);
    return render(
      <EventsList
        organisation={PAUSEAI_UK_ORGANISATION}
        found={found}
        search={search}
        staff={exampleStaff}
        now={exampleEventsNow}
        save={noAction}
      />,
    );
  };

  it("is a table with no grouping", async () => {
    await renderList({});
    expect(document.querySelector("table")).not.toBeNull();
  });

  it("is lists by the grouping, of what the tab and filters find", async () => {
    await renderList({ group: "owner", owner: "!jo@pauseai.uk" });
    expect(document.querySelector("table")).toBeNull();
    expect([...document.querySelectorAll("h2")].map((h2) => h2.textContent)).toEqual(["No owner", "joseph@pauseai.uk"]);
  });
});

describe("EventGroups", () => {
  it("leads to the table and the lists by owner and by tag, keeping the tab and filters but the sort and page", async () => {
    await render(
      <EventGroups
        search={exampleEventsTab({ when: "past", group: "tag", tag: "!Online", sort: "going", page: "2" }).search}
      />,
    );
    await page.getByRole("button", { name: `${copy.group.chip}: ${copy.group.choices.tag}` }).click();
    const link = (name: string) => page.getByRole("link", { name, exact: true });
    const href = (name: string) => link(name).element().getAttribute("href");
    expect([...document.querySelectorAll("[popover] a")].map((a) => a.textContent)).toEqual([
      copy.group.choices.table,
      copy.group.choices.owner,
      copy.group.choices.tag,
    ]);
    expect(href(copy.group.choices.table)).toBe("/staff/outreach/events?when=past&tag=%21Online");
    expect(href(copy.group.choices.owner)).toBe("/staff/outreach/events?when=past&tag=%21Online&group=owner");
    expect(href(copy.group.choices.tag)).toBe("/staff/outreach/events?when=past&tag=%21Online&group=tag");
    await expect.element(link(copy.group.choices.tag)).toHaveAttribute("aria-current", "true");
    await expect.element(link(copy.group.choices.table)).not.toHaveAttribute("aria-current");
  });

  it("is plain, saying only Group by, with none marked, while the list is a table", async () => {
    await render(<EventGroups search={exampleEventsTab().search} />);
    await page.getByRole("button", { name: copy.group.chip, exact: true }).click();
    await expect
      .element(page.getByRole("link", { name: copy.group.choices.table, exact: true }))
      .toHaveAttribute("aria-current", "true");
  });
});

describe("EventTabs", () => {
  it("is Future and Past, each keeping the grouping", async () => {
    await render(<EventTabs search={exampleEventsTab({ group: "tag" }).search} />);
    expect([...document.querySelectorAll("nav a")].map((a) => a.textContent)).toEqual([
      copy.tabs.future,
      copy.tabs.past,
    ]);
    await expect
      .element(page.getByRole("link", { name: copy.tabs.past }))
      .toHaveAttribute("href", "/staff/outreach/events?when=past&group=tag");
  });

  it("leads to Future and Past, keeping the filters but the sort and page, the tab it's on marked", async () => {
    await render(
      <EventTabs search={exampleEventsTab({ when: "past", tag: "London", sort: "going", page: "2" }).search} />,
    );
    await expect
      .element(page.getByRole("link", { name: copy.tabs.future }))
      .toHaveAttribute("href", "/staff/outreach/events?tag=London");
    const past = page.getByRole("link", { name: copy.tabs.past });
    await expect.element(past).toHaveAttribute("href", "/staff/outreach/events?when=past&tag=London");
    await expect.element(past).toHaveAttribute("aria-current", "page");
  });

  it("is on Future with no tab chosen", async () => {
    await render(<EventTabs search={exampleEventsTab().search} />);
    await expect.element(page.getByRole("link", { name: copy.tabs.future })).toHaveAttribute("aria-current", "page");
  });
});

describe("EventFilters", () => {
  const choices = { staff: exampleStaff, tags: ["Big events", "London", "Online"] };

  it("offers a filter by tag, owner, and On Luma, each chosen as a chip, keeping the tab and grouping", async () => {
    const { search } = exampleEventsTab({
      when: "past",
      group: "owner",
      tag: ["London", "!Online"],
      owner: "none",
    });
    await render(<EventFilters organisation={PAUSEAI_UK_ORGANISATION} search={search} choices={choices} />);
    await expect.element(page.getByRole("searchbox", { name: copy.filters.search })).toBeVisible();
    // A chip each, by its words.
    const bar = document.querySelector("[class*=bar]")!.textContent;
    for (const words of ["London", staffVocabulary.filters.notChip(copy.filters.tag, "Online"), copy.noOwner]) {
      expect(bar).toContain(words);
    }
    // Clearing them keeps the tab and the grouping.
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.resetFilters }))
      .toHaveAttribute("href", "/staff/outreach/events?when=past&group=owner");
    // + Filter offers every one; a tag only those not chosen.
    const offered = document.getElementById("filter-add")!.textContent;
    for (const label of [copy.filters.tag, copy.owner, copy.filters.mark, copy.locationGuestsOnly]) {
      expect(offered).toContain(label);
    }
    expect(offered).toContain("Big events");
  });

  it("says the search and filters that are on, in words", () => {
    const { search } = exampleEventsTab({ q: "talk", owner: "none", mark: "removed" });
    expect(eventWords(search, choices)).toEqual([
      `${staffVocabulary.search}: talk`,
      `${copy.owner}: ${copy.noOwner}`,
      `${copy.filters.mark}: ${copy.removed}`,
    ]);
  });

  it("says the Past tab and the grouping first, for the page's title and a saved filter's name", () => {
    const { search } = exampleEventsTab({ when: "past", group: "owner", tag: "!Online" });
    expect(eventWords(search, choices)).toEqual([
      copy.tabs.past,
      copy.group.owner,
      staffVocabulary.filters.notChip(copy.filters.tag, "Online"),
    ]);
  });
});

describe("EventsIntro", () => {
  it("says what the page lists, and links to the organisation's calendar on Luma, where the events come from", async () => {
    const { container } = await render(<EventsIntro organisation={ALLIANCE_ORGANISATION} />);
    expect(container.textContent).toBe(`${copy.intro.before}${copy.intro.link}`);
    await expect
      .element(page.getByRole("link", { name: copy.intro.link }))
      .toHaveAttribute("href", ALLIANCE_ORGANISATION.lumaCalendar);
  });
});

// The gallery's examples log their Server Actions, not send them: pressing each adds its line to the event log.
describe("the events' gallery examples", () => {
  const log = () => page.getByRole("list", { name: "Event log" }).getByRole("listitem");

  it("logs an event's save in the lists, or says there are none", async () => {
    const { unmount } = await render(<EventColumnsExample grouping="owner" />);
    await page
      .getByRole("listitem")
      .filter({ hasText: "AI risk talk" })
      .getByRole("button", { name: copy.edit })
      .click();
    const form = page.getByRole("form", { name: copy.editLabel("AI risk talk") });
    await form.getByLabelText(copy.owner).selectOptions("sean@pauseai.uk");
    await form.getByRole("button", { name: copy.save }).click();
    await expect.poll(() => log().nth(0).query()?.textContent).toMatch(/^save\(/);
    await unmount();
    await render(<EventColumnsExample grouping="tag" none />);
    await expect.element(page.getByText(copy.noneFound)).toBeVisible();
  });

  it("logs an event's save in the lists of what the filters find", async () => {
    await render(<EventsListExample params={{ group: "tag" }} />);
    await page
      .getByRole("listitem")
      .filter({ hasText: "AI risk talk" })
      .getByRole("button", { name: copy.edit })
      .click();
    const form = page.getByRole("form", { name: copy.editLabel("AI risk talk") });
    await form.getByLabelText(copy.owner).selectOptions("sean@pauseai.uk");
    await form.getByRole("button", { name: copy.save }).click();
    await expect.poll(() => log().nth(0).query()?.textContent).toMatch(/^save\(/);
  });

  it("logs an event's save in the table", async () => {
    await render(<EventsTableExample />);
    await page.getByRole("row").filter({ hasText: "AI risk talk" }).getByRole("button", { name: copy.edit }).click();
    const form = page.getByRole("form", { name: copy.editLabel("AI risk talk") });
    await form.getByLabelText(copy.owner).selectOptions("sean@pauseai.uk");
    await form.getByRole("button", { name: copy.save }).click();
    await expect.poll(() => log().nth(0).query()?.textContent).toMatch(/^save\(/);
    expect(document.querySelector("[role=status]")!.textContent).toBe("");
  });

  it("logs an event's save, and says whom it emailed", async () => {
    await render(<EventsTableExample emailed />);
    await page.getByRole("row").filter({ hasText: "AI risk talk" }).getByRole("button", { name: copy.edit }).click();
    const form = page.getByRole("form", { name: copy.editLabel("AI risk talk") });
    await form.getByLabelText(copy.owner).selectOptions("sean@pauseai.uk");
    await form.getByRole("button", { name: copy.save }).click();
    await expect.poll(() => log().nth(0).query()?.textContent).toMatch(/^save\(/);
    await expect
      .poll(() => document.querySelector("[role=status]")?.textContent)
      .toContain(copy.emailed(["sean@pauseai.uk", "joseph@pauseai.uk"], "sean@pauseai.uk"));
  });
});
