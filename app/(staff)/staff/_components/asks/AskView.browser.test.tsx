import { staffHref } from "@/lib/staff-links";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { asksCopy } from "@/lib/asks/copy";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import AskView from "./AskView";
import { exampleAskPage, exampleEventAskPage } from "./AsksList.examples";

const link = (name: string) => page.getByRole("link", { name, exact: true });
/** Whether the page says `text`, whichever element it's in and however its line wraps. */
const says = (text: string) => expect.poll(() => document.body.textContent).toContain(text);

describe("AskView", () => {
  const path = staffHref.ask(exampleAskPage.slug);
  const words = asksCopy.asks.page;
  const list = (answer: string, anyStatus = false) =>
    `${staffHref.politicians}?ask=${exampleAskPage.slug}&answer=${answer}${anyStatus ? "&status=any" : ""}`;

  it("sizes its kind's picture as its title's words, at whatever size they are", async () => {
    // Words larger than the page's own: the title, a heading of 2em, grows with them, and its picture with it.
    await render(
      <div style={{ fontSize: "24px" }}>
        <AskView organisation={PAUSEAI_UK_ORGANISATION} ask={exampleAskPage} />
      </div>,
    );
    const title = page.getByRole("heading", { level: 1 }).element();
    const picture = title.querySelector("svg")!;
    expect(picture.getBoundingClientRect().height).toBeCloseTo(parseFloat(getComputedStyle(title).fontSize));
    expect(parseFloat(getComputedStyle(title).fontSize)).toBe(48);
  });

  it("leads with what they were asked to do and when, then its answers, then how we asked and its counts", async () => {
    await render(<AskView organisation={PAUSEAI_UK_ORGANISATION} ask={exampleAskPage} />);
    // Said once, with its date: not "Asked them to sign" as well.
    expect(document.body.textContent).toContain(asksCopy.asks.toDoWhen.letter);
    expect(document.body.textContent).not.toContain(asksCopy.asks.askedThem.letter);
    await expect.element(link(exampleAskPage.ways[0].title)).toHaveAttribute("href", exampleAskPage.ways[0].href);
    // Each kind under its own heading, with how many letters each sent.
    await says(asksCopy.asks.waysOf.campaign);
    await says(asksCopy.asks.waysOf.mailing);
    expect(document.body.textContent).toContain(`${exampleAskPage.ways[0].title}${words.letters(19)}`);
    await expect.element(link(asksCopy.asks.edit)).toHaveAttribute("href", `${path}/edit`);
    await says(`5 ${words.replied}`);
    await says(`40 ${words.lettersWord(40)}`);
    await expect.element(link("Polly Placeholder")).toHaveAttribute("href", staffHref.politician(10));
  });

  it("gives a letter the months of its letters, or with none the month typed, and an event its day", async () => {
    const { rerender } = await render(<AskView organisation={PAUSEAI_UK_ORGANISATION} ask={exampleAskPage} />);
    await says(asksCopy.asks.toDoWhen.letter);
    await says("Jun–Nov 2026");
    await rerender(
      <AskView
        organisation={PAUSEAI_UK_ORGANISATION}
        ask={{ ...exampleAskPage, date: "2026-06-01", firstLetter: null, lastLetter: null }}
      />,
    );
    await says("Jun 2026");
    await rerender(
      <AskView organisation={PAUSEAI_UK_ORGANISATION} ask={{ ...exampleAskPage, kind: "event", date: "2026-11-01" }} />,
    );
    await says(asksCopy.asks.toDoWhen.event);
    await says("1 Nov 2026");
  });

  it("gives those asked a column first, then each answer, each leading to them on the politicians list", async () => {
    await render(<AskView organisation={PAUSEAI_UK_ORGANISATION} ask={exampleAskPage} />);
    const heads = [...document.querySelectorAll("h2")].map((h) => h.textContent);
    expect(heads.slice(0, 4)).toEqual([
      `${asksCopy.noReplyYet.letter} 37`,
      `${asksCopy.statuses.signed} 7`,
      `${asksCopy.statuses.other} 0`,
      `${asksCopy.statuses.declined} 1`,
    ]);
    // Those asked are in the words of its kind, a letter. One of them is out of office, so their list is too.
    await expect.element(link(`${asksCopy.noReplyYet.letter} 37`)).toHaveAttribute("href", list("invited", true));
    await expect.element(link(words.allOf(37))).toHaveAttribute("href", list("invited", true));
    // Those who signed are all in office, so their list is of those in office, as the list is unless told.
    await expect.element(link(`${asksCopy.statuses.signed} 7`)).toHaveAttribute("href", list("signed"));
    await expect.element(link(words.allOf(7))).toHaveAttribute("href", list("signed"));
    // Every one of a column shown: the way to them says so, with no count.
    await expect.element(link(words.asList)).toHaveAttribute("href", list("declined"));
    // Someone out of office says how they left, after their party.
    await says(`Example Party · ${staffVocabulary.personStatuses.retired}`);
    expect(document.body.textContent).not.toContain(staffVocabulary.personStatuses.in_office);
    // Nobody in a yes or no column is tagged: the column's name says their answer.
    expect(page.getByText(asksCopy.statuses.signed, { exact: true }).all()).toHaveLength(1);
    // Nobody gave it: no link, and it says so.
    expect(link(`${asksCopy.statuses.other} 0`).query()).toBeNull();
    await says(words.none);
  });

  it("tags each other answer with what it was, and has no column of those asked when there are none", async () => {
    await render(<AskView organisation={PAUSEAI_UK_ORGANISATION} ask={exampleEventAskPage} />);
    await says(`${asksCopy.statuses.other} 2`);
    await says("Tentatively said yes");
    expect(document.body.textContent).not.toContain(asksCopy.noReplyYet.event);
  });

  it("an event: Edit, a link on our site or another's, and when there's nothing", async () => {
    const { rerender } = await render(
      <AskView organisation={PAUSEAI_UK_ORGANISATION} ask={{ ...exampleEventAskPage, url: "/events" }} />,
    );
    await expect.element(link(asksCopy.asks.edit)).toHaveAttribute("href", `${path}/edit`);
    // A link on our site is its page's name.
    await expect.element(link("events")).toHaveAttribute("href", "/events");
    await rerender(
      <AskView
        organisation={PAUSEAI_UK_ORGANISATION}
        ask={{
          ...exampleAskPage,
          url: "https://example.org/letter",
          counts: {},
          invited: 0,
          ways: [],
          groups: [],
          writtenTo: 0,
        }}
      />,
    );
    // A link to another site is the site's name.
    await expect.element(link("example.org")).toHaveAttribute("target", "_blank");
    await says(words.noWay);
    await says(words.none);
    // Nobody has answered, but some were asked: their column still shows, and for an event says they're invited.
    await rerender(<AskView organisation={PAUSEAI_UK_ORGANISATION} ask={{ ...exampleAskPage, counts: {} }} />);
    await expect.element(link(`${asksCopy.noReplyYet.letter} 37`)).toBeVisible();
    await rerender(
      <AskView organisation={PAUSEAI_UK_ORGANISATION} ask={{ ...exampleAskPage, kind: "event", counts: {} }} />,
    );
    await expect.element(link(`${asksCopy.noReplyYet.event} 37`)).toBeVisible();
  });
});
