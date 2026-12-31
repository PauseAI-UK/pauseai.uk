import { staffHref } from "@/lib/staff-links";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { type DownloadColumn } from "@/lib/staff-list";
import { politicianWords } from "./PoliticianFilters";
import PoliticianTable, { politicianColumns, politicianContact } from "./PoliticianTable";
import { emptyPoliticiansSearch, examplePolitician } from "./PoliticianTable.examples";
import { politiciansCopy } from "./copy";
import {
  PoliticianTableByAskExample,
  PoliticianTableEmptyExample,
  PoliticianTableExample,
} from "./PoliticianTable.gallery.client";
import { exampleAsks } from "../asks/AsksList.examples";
import { asksCopy } from "@/lib/asks/copy";
import { tipOf } from "@/tests/browser/tip";

const MP = examplePolitician;

const ask = (slug: string) => exampleAsks.find((a) => a.slug === slug)!;

describe("PoliticianTable headings", () => {
  it("sort the list, the current one marked, reversing on a second click", async () => {
    await render(
      <PoliticianTable
        organisation={PAUSEAI_UK_ORGANISATION}
        politicians={[MP]}
        asks={exampleAsks}
        search={{ q: "x", sort: "party", dir: "asc" }}
      />,
    );
    const party = page.getByRole("link", { name: politiciansCopy.fields.party });
    await expect.element(party).toHaveAttribute("href", `${staffHref.politicians}?q=x&sort=party&dir=desc`);
    expect(party.element().closest("th")!.getAttribute("aria-sort")).toBe("ascending");
    await expect
      .element(page.getByRole("link", { name: politiciansCopy.fields.name }))
      .toHaveAttribute("href", `${staffHref.politicians}?q=x&sort=name&dir=asc`);
  });

  it.each(["letters", "replies"])("show the list by name, A to Z, for a sort it doesn't have (%s)", async (sort) => {
    await render(
      <PoliticianTable
        organisation={PAUSEAI_UK_ORGANISATION}
        politicians={[MP]}
        asks={exampleAsks}
        search={{ sort, dir: "desc" }}
      />,
    );
    const name = page.getByRole("link", { name: politiciansCopy.fields.name });
    expect(name.element().closest("th")!.getAttribute("aria-sort")).toBe("ascending");
    expect(document.querySelectorAll("[aria-sort]")).toHaveLength(1);
    await expect
      .element(page.getByRole("link", { name: politiciansCopy.politicians.columns.emailsToThem }))
      .toHaveAttribute("href", `${staffHref.politicians}?sort=emailsToThem&dir=desc`);
  });
});

describe("PoliticianTable", () => {
  it("lists each politician with whether they're in office and their answer to each ask, and no buttons", async () => {
    const testMp = {
      ...MP,
      id: 8,
      name: "Testy McTestface MP",
      isTest: true,
      status: "retired" as const,
      emailBlocked: true,
      house: "lords" as const,
      constituency: null,
      party: "Crossbench",
      importantTarget: false,
    };
    await render(
      <PoliticianTable
        organisation={PAUSEAI_UK_ORGANISATION}
        asks={exampleAsks}
        politicians={[
          MP,
          {
            ...testMp,
            statuses: {
              "controlai-letter": { ...MP.statuses["frontier-ai-letter"], updatedBy: "controlai" },
              "frontier-ai-letter": { ...MP.statuses["frontier-ai-letter"], updatedBy: "airtable" },
            },
          },
          {
            ...testMp,
            id: 9,
            name: "Nora Nothing",
            statuses: {},
            personalConnection: true,
          },
        ]}
      />,
    );
    await expect
      .element(page.getByRole("link", { name: "Polly Placeholder" }))
      .toHaveAttribute("href", staffHref.politician(7));
    await expect.element(page.getByText(staffVocabulary.politicianFlags.test).first()).toBeVisible();
    await expect.element(page.getByText(politiciansCopy.politicians.emailBlocked).first()).toBeVisible();
    await expect.element(page.getByRole("cell", { name: politiciansCopy.houses.lords }).first()).toBeVisible();
    const cells = (name: string) =>
      page
        .getByRole("row")
        .filter({ hasText: name })
        .getByRole("cell")
        .all()
        .map((c) => c.element().textContent);
    // Whether they're in office, the counts of emails to them and from them, each heading a sort, and their answer to each
    // ask they've answered, a line each, in the asks' order.
    const flags = staffVocabulary.politicianFlags;
    expect(cells("Polly Placeholder").slice(4, 6)).toEqual([politiciansCopy.personStatuses.in_office, flags.important]);
    expect(cells("Polly Placeholder").slice(7, 9)).toEqual(["4", "1"]);
    // Airtable's markers as lozenges, and a test politician's.
    expect(cells("Nora Nothing")[5]).toBe(`${flags.connection}${flags.test}`);
    expect(cells("Testy McTestface MP")[5]).toBe(flags.test);
    const answers = (name: string) =>
      page
        .getByRole("row")
        .filter({ hasText: name })
        .getByRole("listitem")
        .all()
        .map((li) => li.element().textContent);
    expect(answers("Polly Placeholder")).toEqual([
      `${ask("edinburgh-conference-2026").title} ${asksCopy.statuses.declined}`,
      `${ask("frontier-ai-letter").title} ${asksCopy.statuses.signed}`,
    ]);
    // The answer plain, a no crossed and a yes ticked in green, each at its ask's right and level with the other.
    const pollys = page.getByRole("row").filter({ hasText: "Polly Placeholder" });
    const declined = pollys.getByText(asksCopy.statuses.declined).element();
    const signed = pollys.getByText(asksCopy.statuses.signed).element();
    expect(declined.closest("strong")).toBeNull();
    expect(getComputedStyle(declined, "::before").content).toContain("✕");
    expect(getComputedStyle(signed, "::before").content).toContain("✓");
    expect(getComputedStyle(signed).color).not.toBe(getComputedStyle(declined).color);
    expect(signed.getBoundingClientRect().left).toBe(declined.getBoundingClientRect().left);
    // The ask's title never wraps: a long one is cut off, and the whole of it is in its tip.
    const title = signed.closest("li")!.querySelector("[aria-describedby]")!;
    expect(tipOf(title)).toBe(ask("frontier-ai-letter").title);
    expect(title.getBoundingClientRect().right).toBeLessThanOrEqual(signed.getBoundingClientRect().left);
    expect(getComputedStyle(title).whiteSpace).toBe("nowrap");
    expect(getComputedStyle(title).textOverflow).toBe("ellipsis");
    expect(answers("Testy McTestface MP")).toEqual([
      `${ask("controlai-letter").title} ${asksCopy.statuses.signed}`,
      `${ask("frontier-ai-letter").title} ${asksCopy.statuses.signed}`,
    ]);
    expect(cells("Testy McTestface MP")[4]).toBe(politiciansCopy.personStatuses.retired);
    expect(cells("Nora Nothing")[6]).toBe(politiciansCopy.politicians.noAsks);
    expect(
      getComputedStyle(page.getByRole("cell", { name: politiciansCopy.personStatuses.retired }).first().element())
        .whiteSpace,
    ).toBe("nowrap");
    await expect
      .element(page.getByRole("link", { name: politiciansCopy.politicians.columns.emailsToThem }))
      .toHaveAttribute("href", `${staffHref.politicians}?sort=emailsToThem&dir=desc`);
    await expect
      .element(page.getByRole("link", { name: politiciansCopy.politicians.columns.emailsFromThem }))
      .toHaveAttribute("href", `${staffHref.politicians}?sort=emailsFromThem&dir=desc`);
    // A count's heading breaks only after its first word, however narrow its column: the rest stays on one line.
    for (const label of [
      politiciansCopy.politicians.columns.emailsToThem,
      politiciansCopy.politicians.columns.emailsFromThem,
    ]) {
      const together = page.getByRole("link", { name: label }).element().querySelector("span")!;
      expect(together.firstChild!.textContent).toBe(label.split(" ").slice(1).join(" "));
      expect(getComputedStyle(together).whiteSpace).toBe("nowrap");
    }
    // The other headings break where they like.
    expect(page.getByRole("link", { name: politiciansCopy.politicians.columns.first }).element().children).toHaveLength(
      1,
    );
    expect(page.getByRole("button").all()).toHaveLength(0);
  });

  it("lists only answers, but filtered by an ask has that ask's column, saying how each stands on it", async () => {
    const edinburgh = ask("edinburgh-conference-2026");
    const invited = { ...MP.statuses["frontier-ai-letter"], status: "invited" as const };
    const rows = [
      // Written to about it, with nothing recorded; and marked as asked to sign the letter to the PM.
      {
        ...MP,
        id: 1,
        name: "Wendy Written",
        statuses: { "frontier-ai-letter": invited },
        askedByLetter: { [edinburgh.slug]: new Date("2026-10-12T09:00:00Z") },
      },
      { ...MP, id: 2, name: "Neil Never", statuses: {} },
      { ...MP, id: 3, name: "Dee Declined" },
    ];
    const answers = (name: string) =>
      page
        .getByRole("row")
        .filter({ hasText: name })
        .getByRole("listitem")
        .all()
        .map((li) => li.element().textContent);
    const { rerender } = await render(
      <PoliticianTable organisation={PAUSEAI_UK_ORGANISATION} politicians={rows} asks={exampleAsks} />,
    );
    // With no ask chosen, being asked isn't an answer, by a letter or by staff's mark.
    expect(answers("Wendy Written")).toEqual([]);
    expect(answers("Neil Never")).toEqual([]);
    // Filtered by an ask, the column is headed with its title, unsorted, and says only how each stands on it.
    await rerender(
      <PoliticianTable
        organisation={PAUSEAI_UK_ORGANISATION}
        politicians={rows}
        asks={exampleAsks}
        search={{ ask: edinburgh.slug }}
      />,
    );
    const th = [...document.querySelectorAll("th")].find((one) => one.textContent === edinburgh.title)!;
    expect(th.querySelector("a")).toBeNull();
    const cell = (name: string) =>
      page.getByRole("row").filter({ hasText: name }).element().querySelectorAll("td")[th.cellIndex];
    expect(cell("Wendy Written").textContent).toBe(asksCopy.invited.event);
    expect(cell("Neil Never").textContent).toBe(asksCopy.neverAsked.event);
    expect(cell("Dee Declined").textContent).toBe(asksCopy.statuses.declined);
    expect(answers("Dee Declined")).toEqual([]);
    // Nothing in bold.
    expect(cell("Dee Declined").querySelector("strong")).toBeNull();
    // A download says the same, and a card has only answers.
    const column = politicianColumns(PAUSEAI_UK_ORGANISATION, exampleAsks, { ask: "frontier-ai-letter" }).find(
      (c) => c.key === "ask-frontier-ai-letter",
    )!;
    expect(column.label).toBe(ask("frontier-ai-letter").title);
    expect(column.text!(rows[0])).toBe(asksCopy.invited.letter);
    expect(politicianContact(exampleAsks)(rows[0]).note!.join()).not.toContain(asksCopy.invited.letter);
    // Filtered by several asks, a column for each, in the order chosen, the same ask chosen twice once.
    const keys = politicianColumns(PAUSEAI_UK_ORGANISATION, exampleAsks, {
      ask: [edinburgh.slug, "frontier-ai-letter", edinburgh.slug],
    })
      .map((c) => c.key)
      .filter((key) => key.startsWith("ask"));
    expect(keys).toEqual([`ask-${edinburgh.slug}`, "ask-frontier-ai-letter"]);
    // An ask that doesn't exist leaves the Asks column as it is.
    await rerender(
      <PoliticianTable
        organisation={PAUSEAI_UK_ORGANISATION}
        politicians={rows}
        asks={exampleAsks}
        search={{ ask: "gone" }}
      />,
    );
    await expect.element(page.getByRole("link", { name: politiciansCopy.politicians.columns.asks })).toBeVisible();
  });

  it("says when nobody matches", async () => {
    await render(<PoliticianTable organisation={PAUSEAI_UK_ORGANISATION} politicians={[]} asks={exampleAsks} />);
    await expect.element(page.getByText(politiciansCopy.politicians.none)).toBeVisible();
  });

  it("leaves out only a column the filters fix, however alike the rows are", async () => {
    const plain = { ...MP, importantTarget: false };
    const headings = () => [...document.querySelectorAll("th")].map((th) => th.textContent!.replace(/( [▲▼])+$/, ""));
    const { columns } = politiciansCopy.politicians;
    const after = [
      politiciansCopy.politicians.flag,
      columns.asks,
      columns.emailsToThem,
      columns.emailsFromThem,
      columns.first,
      columns.last,
    ];
    // Rows that agree on everything still show every column, with no filter fixing one.
    const rows = [plain, { ...plain, id: 8, name: "Other" }];
    const { rerender } = await render(
      <PoliticianTable
        organisation={PAUSEAI_UK_ORGANISATION}
        politicians={rows}
        asks={[]}
        search={{ status: "any" }}
      />,
    );
    const { fields } = politiciansCopy;
    expect(headings()).toEqual([
      fields.name,
      fields.house,
      fields.constituency,
      fields.party,
      columns.status,
      ...after,
    ]);
    // A house, one party found, and one status (those in office, with none chosen) are fixed.
    await rerender(
      <PoliticianTable
        organisation={PAUSEAI_UK_ORGANISATION}
        politicians={rows}
        asks={[]}
        search={{ house: "commons", party: "Labour (Co-op)", status: "" }}
      />,
    );
    expect(headings()).toEqual([fields.name, fields.constituency, ...after]);
    // Peers have no constituency. A party left out, or two found, fix nothing.
    await rerender(
      <PoliticianTable
        organisation={PAUSEAI_UK_ORGANISATION}
        politicians={rows}
        asks={[]}
        search={{ house: "lords", party: "!Reform UK" }}
      />,
    );
    expect(headings()).toEqual([fields.name, fields.party, columns.status, ...after]);
    await rerender(
      <PoliticianTable
        organisation={PAUSEAI_UK_ORGANISATION}
        politicians={rows}
        asks={[]}
        search={{ party: ["Labour", "Green"] }}
      />,
    );
    expect(headings()).toEqual([
      fields.name,
      fields.house,
      fields.constituency,
      fields.party,
      columns.status,
      ...after,
    ]);
  });
});

describe("PoliticianTable's examples in the gallery", () => {
  it("lists politicians with no buttons", async () => {
    await render(<PoliticianTableExample />);
    expect(page.getByRole("button").all()).toHaveLength(0);
  });

  it("says how each stands on the ask the list is filtered by", async () => {
    await render(<PoliticianTableByAskExample />);
    const row = (name: string) => page.getByRole("row").filter({ hasText: name }).element().textContent;
    expect(row("Wendy Written")).toContain(asksCopy.invited.event);
    expect(row("Neil Never")).toContain(asksCopy.neverAsked.event);
  });

  it("says when no politician matches", async () => {
    await render(<PoliticianTableEmptyExample />);
    await expect.element(page.getByText(politiciansCopy.politicians.none)).toBeVisible();
  });
});

describe("the politicians list in words: its downloads, cards and filters", () => {
  const values = <Row,>(columns: DownloadColumn<Row>[], row: Row) =>
    Object.fromEntries(columns.filter((c) => c.text).map((c) => [c.key, c.text!(row)]));

  it("politicians: every column, and as cards, with what they have", async () => {
    const rows = [
      {
        ...examplePolitician,
        firstActivityAt: new Date("2026-09-01T00:00:00Z"),
        lastActivityAt: new Date("2026-10-01T00:00:00Z"),
      },
      {
        ...examplePolitician,
        id: 8,
        constituency: null,
        house: "lords" as const,
        email: null,
        party: "",
        country: null,
        status: "retired" as const,
      },
    ];
    // The Nation filter leaving one out adds their nation, after the constituency.
    const byNation = politicianColumns(PAUSEAI_UK_ORGANISATION, exampleAsks, { status: "any", nation: ["!scotland"] });
    const keys = byNation.map((c) => c.key);
    expect(keys.indexOf("country")).toBe(keys.indexOf("constituency") + 1);
    const nation = byNation.find((c) => c.key === "country")!;
    expect(nation.text!(rows[0])).toBe(politiciansCopy.countries[examplePolitician.country!]);
    expect(nation.cell(rows[0])).toBe(politiciansCopy.countries[examplePolitician.country!]);
    expect(nation.text!(rows[1])).toBeNull();
    const columns = politicianColumns(PAUSEAI_UK_ORGANISATION, exampleAsks, { status: "any" });
    expect(values(columns, rows[0])).toMatchObject({
      house: politiciansCopy.houses.commons,
      party: examplePolitician.party,
      status: politiciansCopy.personStatuses.in_office,
      constituency: examplePolitician.constituency,
      emailsToThem: 4,
      emailsFromThem: 1,
      first: new Date("2026-09-01T00:00:00Z"),
      active: new Date("2026-10-01T00:00:00Z"),
    });
    // The markers in words, each one they have; none for one with none.
    const flags = staffVocabulary.politicianFlags;
    const marked = {
      ...rows[0],
      importantTarget: true,
      personalConnection: true,
      isTest: true,
    };
    expect(values(columns, marked).marked).toBe(`${flags.important}; ${flags.connection}; ${flags.test}`);
    expect(values(columns, { ...rows[0], importantTarget: false }).marked).toBe("");
    // On the page, the days of their first and last activity; none for one without.
    await render(
      <PoliticianTable
        organisation={PAUSEAI_UK_ORGANISATION}
        politicians={rows}
        asks={exampleAsks}
        search={{ status: "any" }}
      />,
    );
    await expect.element(page.getByRole("cell", { name: "1 Sept 2026" })).toBeVisible();
    await expect.element(page.getByRole("cell", { name: "1 Oct 2026" })).toBeVisible();
    expect(String(values(columns, rows[0]).asks)).toContain(": ");
    const card = politicianContact(exampleAsks);
    expect(card(rows[0])).toMatchObject({ emails: [examplePolitician.email], title: examplePolitician.party });
    const { emailsToThem, emailsFromThem } = politiciansCopy.politicians.columns;
    expect(card(rows[0]).note).toEqual(expect.arrayContaining([`${emailsToThem}: 4`, `${emailsFromThem}: 1`]));
    expect(card(rows[1])).toMatchObject({ emails: [], title: null, address: { country: null } });
  });

  it("says the politicians' house first, or nothing for all of them", () => {
    const parties = ["Labour"];
    expect(politicianWords({ ...emptyPoliticiansSearch, house: "lords", party: ["Labour"] }, parties, [])).toEqual([
      politiciansCopy.houses.lords,
      `${politiciansCopy.fields.party}: Labour`,
    ]);
    expect(politicianWords(emptyPoliticiansSearch, parties, [])).toEqual([""]);
  });
});
