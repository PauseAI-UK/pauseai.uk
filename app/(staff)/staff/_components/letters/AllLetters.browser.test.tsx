import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import type { AnyLetter } from "@/lib/letters/all-letters.server";
import { toJson } from "@/lib/staff-list";
import AllLetters, { allLetterColumns, allLetterWords } from "./AllLetters";
import { lettersCopy } from "./copy";

const copy = lettersCopy.allLetters;

const SUPPORTER: AnyLetter = {
  id: 1,
  kind: "supporter",
  status: "sent",
  sentAt: new Date("2026-10-20T10:00:00Z"),
  repliedAt: new Date("2026-10-21T10:00:00Z"),
  replies: 2,
  people: [{ id: 4, name: "Polly Placeholder" }],
  campaign: "regulate-letter-pm",
  campaignTitle: "Regulate AI",
};
const PAUSEAI: AnyLetter = {
  id: 2,
  kind: "pauseai",
  status: "other",
  sentAt: null,
  repliedAt: null,
  replies: 0,
  people: [{ id: 5, name: "Peter Placeholder" }],
  mailingId: 3,
  mailingTitle: "About the march",
};
const THREAD: AnyLetter = {
  id: 2,
  kind: "one-off",
  status: "one-off",
  sentAt: new Date("2026-10-19T10:00:00Z"),
  repliedAt: null,
  replies: 0,
  people: [
    { id: 4, name: "Polly Placeholder" },
    { id: 5, name: "Peter Placeholder" },
  ],
  senderName: "Sam Jones",
  senderEmail: "sam@example.com",
  fromUs: false,
  recipients: [
    { name: "", politicianId: null, pauseai: true },
    { name: "Polly Placeholder", politicianId: 4, pauseai: false },
    { name: "Vera Volunteer", politicianId: null, pauseai: false },
  ],
  subject: "Coffee next week?",
};
const SEARCH = { q: "", from: [], type: [], to: [], sent: "", replied: "", flag: [], sort: "", dir: "", page: "" };
const PEOPLE = [
  { id: 4, name: "Polly Placeholder", constituency: "Testford" },
  { id: 5, name: "Lord Example", constituency: null },
];
const PROPS = { search: SEARCH, people: PEOPLE, inbox: "policy@example.org" };
const link = (name: string) => page.getByRole("link", { name });
const found = (letters: AnyLetter[]) => ({ letters, total: letters.length, pages: 1 });

describe("AllLetters", () => {
  it("lists a supporter's letter, PauseAI's and a thread, each leading to its own pages", async () => {
    await render(
      <AllLetters organisation={PAUSEAI_UK_ORGANISATION} {...PROPS} found={found([SUPPORTER, PAUSEAI, THREAD])} />,
    );
    expect(page.getByText(copy.intro("policy@example.org")).query()).toBeNull();
    const rows = page.getByRole("row");
    await expect
      .element(rows.nth(1).getByRole("link", { name: staffVocabulary.letterAndReplies(2) }))
      .toHaveAttribute("href", "/staff/supporters/campaigns/letters/1");
    await expect
      .element(rows.nth(2).getByRole("link", { name: staffVocabulary.theLetter }))
      .toHaveAttribute("href", "/staff/politicians/mailings/3/letters/2");
    // A supporter's letter is a constituent's, never named.
    expect(rows.nth(1).element().textContent).toContain(lettersCopy.letters.constituent);
    await expect.element(link("About the march")).toHaveAttribute("href", "/staff/politicians/mailings/3");
    await expect.element(link(copy.theThread)).toHaveAttribute("href", "/staff/politicians/correspondence/one-off/2");
    // Its subject is only words: the first column opens it.
    await expect.element(link("Coffee next week?")).not.toBeInTheDocument();
    expect(rows.nth(3).element().textContent).toContain("Coffee next week?");
    // After a topic, plain, what kind it is.
    expect(rows.nth(1).element().textContent).toContain(copy.topicKinds.campaign);
    const pauseai = rows.nth(2).element().textContent;
    expect(pauseai).toContain(copy.topicKinds.mailing);
    expect(rows.nth(3).element().textContent).toContain(copy.topicKinds.oneOff);
    expect(link(copy.topicKinds.mailing).query()).toBeNull();
    expect(pauseai).toContain(lettersCopy.letters.fromPauseai);
    // A status with no words of its own shows as stored; nothing sent or replied, a dash.
    expect(pauseai).toContain("other");
    expect(pauseai).toContain("–");
    // A thread: its kind in place of a status, who started it, and who its first message was to.
    const thread = rows.nth(3).element();
    expect(thread.textContent).toContain(copy.oneOff);
    expect(thread.textContent).toContain("Sam Jones");
    expect(thread.textContent).toContain(lettersCopy.letters.fromPauseai);
    expect(thread.textContent).toContain("Vera Volunteer");
    expect(thread.querySelectorAll('a[href^="/staff/politicians/people/"]')).toHaveLength(1);
  });

  it("names a thread PauseAI started as PauseAI's, whoever at PauseAI sent it", async () => {
    await render(
      <AllLetters organisation={PAUSEAI_UK_ORGANISATION} {...PROPS} found={found([{ ...THREAD, fromUs: true }])} />,
    );
    const row = page.getByRole("row").nth(1).element().textContent;
    expect(row).toContain(lettersCopy.letters.fromPauseai);
    expect(row).not.toContain("Sam Jones");
  });

  it("names a thread's sender by address with no name, says so with no subject, and a dash with no To line", async () => {
    await render(
      <AllLetters
        organisation={PAUSEAI_UK_ORGANISATION}
        {...PROPS}
        found={found([{ ...THREAD, senderName: "", subject: "", recipients: [] }])}
      />,
    );
    await expect.element(page.getByText("sam@example.com")).toBeVisible();
    await expect.element(page.getByText(lettersCopy.oneOff.noSubject)).toBeVisible();
    expect(page.getByRole("row").nth(1).element().querySelectorAll("td")[2].textContent).toBe("–");
  });

  it("downloads what the filters find, in their order, and each row in words with its page on the site", async () => {
    await render(
      <AllLetters
        organisation={PAUSEAI_UK_ORGANISATION}
        {...PROPS}
        found={found([SUPPORTER])}
        search={{ ...SEARCH, sent: "30", sort: "to" }}
      />,
    );
    await page.getByRole("button", { name: staffVocabulary.lists.download }).click();
    await expect
      .element(link(staffVocabulary.lists.formats.csv))
      .toHaveAttribute("href", "/staff/politicians/correspondence/download?sent=30&sort=to&format=csv");
    const rows = (letters: AnyLetter[]) =>
      JSON.parse(toJson(allLetterColumns("https://pauseai.uk", PAUSEAI_UK_ORGANISATION), letters)) as Record<
        string,
        unknown
      >[];
    const [supporter, pauseai, thread, nameless, ours, unknown] = rows([
      SUPPORTER,
      PAUSEAI,
      THREAD,
      { ...THREAD, senderName: "", subject: "" },
      { ...THREAD, fromUs: true },
      { ...SUPPORTER, campaign: "gone-campaign", campaignTitle: "An old campaign" },
    ]);
    expect(supporter).toMatchObject({
      status: lettersCopy.letters.status.sent,
      from: lettersCopy.letters.constituent,
      to: "Polly Placeholder",
      sent: "2026-10-20T10:00:00.000Z",
      replied: "2026-10-21T10:00:00.000Z",
      page: "https://pauseai.uk/staff/supporters/campaigns/letters/1",
    });
    expect(pauseai).toMatchObject({
      from: lettersCopy.letters.fromPauseai,
      topic: "About the march",
      sent: null,
      page: "https://pauseai.uk/staff/politicians/mailings/3/letters/2",
    });
    expect(thread).toMatchObject({
      status: copy.oneOff,
      from: "Sam Jones",
      to: `${lettersCopy.letters.fromPauseai}; Polly Placeholder; Vera Volunteer`,
      topic: "Coffee next week?",
      page: "https://pauseai.uk/staff/politicians/correspondence/one-off/2",
    });
    expect(nameless).toMatchObject({ from: "sam@example.com", topic: lettersCopy.oneOff.noSubject });
    expect(ours.from).toBe(lettersCopy.letters.fromPauseai);
    expect(unknown.topic).toBe("An old campaign");
    // Named for the filters that are on.
    expect(allLetterWords({ ...SEARCH, sent: "30" }, PEOPLE)).toHaveLength(1);
    expect(allLetterWords(SEARCH, PEOPLE)).toEqual([]);
  });

  it("keeps the filters across pages", async () => {
    await render(
      <AllLetters
        organisation={PAUSEAI_UK_ORGANISATION}
        {...PROPS}
        found={{ letters: [SUPPORTER], total: 150, pages: 2 }}
        search={{ ...SEARCH, sent: "30", from: ["supporter", "pauseai"], page: "1" }}
      />,
    );
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.paging.next }))
      .toHaveAttribute("href", "/staff/politicians/correspondence?from=supporter&from=pauseai&sent=30&page=2");
  });

  it("sorts by each column's heading, keeping the filters, and keeps the sort across pages", async () => {
    await render(
      <AllLetters
        organisation={PAUSEAI_UK_ORGANISATION}
        {...PROPS}
        found={{ letters: [SUPPORTER], total: 150, pages: 2 }}
        search={{ ...SEARCH, replied: "yes", sort: "replied", dir: "desc", page: "1" }}
      />,
    );
    await expect
      .element(page.getByRole("link", { name: lettersCopy.letters.columns.replied }))
      .toHaveAttribute("href", "/staff/politicians/correspondence?replied=yes&sort=replied&dir=asc");
    await expect
      .element(page.getByRole("link", { name: copy.from, exact: true }))
      .toHaveAttribute("href", "/staff/politicians/correspondence?replied=yes&sort=from&dir=asc");
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.paging.next }))
      .toHaveAttribute("href", "/staff/politicians/correspondence?replied=yes&sort=replied&dir=desc&page=2");
  });

  it("finds who it's to by a box, an MP with their seat and a peer by name, a chip for one chosen", async () => {
    await render(
      <AllLetters
        organisation={PAUSEAI_UK_ORGANISATION}
        {...PROPS}
        found={found([SUPPORTER])}
        search={{ ...SEARCH, to: ["5"] }}
      />,
    );
    await expect
      .element(page.getByRole("button", { name: new RegExp(`^${lettersCopy.letters.columns.to}: Lord Example`) }))
      .toBeVisible();
    await page.getByRole("button", { name: staffVocabulary.filters.add }).click();
    const group = [...document.querySelectorAll<HTMLElement>("#filter-add details > summary")];
    group.find((summary) => summary.textContent === lettersCopy.letters.columns.to)!.click();
    await page.getByRole("searchbox").last().fill("poll");
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.mpChoice("Polly Placeholder", "Testford") }))
      .toHaveAttribute("href", "/staff/politicians/correspondence?to=5&to=4");
  });

  it("filters by what a row is, a chip for each chosen", async () => {
    await render(
      <AllLetters
        organisation={PAUSEAI_UK_ORGANISATION}
        {...PROPS}
        found={found([THREAD])}
        search={{ ...SEARCH, type: ["one-off"] }}
      />,
    );
    await expect
      .element(page.getByRole("button", { name: new RegExp(`^${copy.topic}: ${copy.types["one-off"]}`) }))
      .toBeVisible();
    // Under the filters, what one-offs are, only with them chosen.
    await expect.element(page.getByText(copy.intro("policy@example.org"))).toBeVisible();
  });

  it("says when none are found", async () => {
    await render(<AllLetters organisation={PAUSEAI_UK_ORGANISATION} {...PROPS} found={found([])} />);
    await expect.element(page.getByText(copy.noneFound)).toBeVisible();
  });

  it("offers every sender and every kind as a choice", async () => {
    await render(<AllLetters organisation={PAUSEAI_UK_ORGANISATION} {...PROPS} found={found([PAUSEAI])} />);
    await page.getByRole("button", { name: staffVocabulary.filters.add }).click();
    await page.getByText(copy.from, { exact: true }).first().click();
    const add = document.querySelector("#filter-add")!;
    for (const kind of Object.values(copy.fromKinds)) expect(add.textContent).toContain(kind);
    await page.getByText(copy.topic, { exact: true }).first().click();
    for (const type of Object.values(copy.types)) expect(add.textContent).toContain(type);
  });
});
