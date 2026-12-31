import { staffHref } from "@/lib/staff-links";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { ANSWER_CHOICES } from "@/lib/asks/asks";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import PoliticianFilters from "./PoliticianFilters";
import { emptyPoliticiansSearch } from "./PoliticianTable.examples";
import { chips, menu } from "@/tests/browser/staff";
import { politiciansCopy } from "./copy";
import { exampleAsks } from "../asks/AsksList.examples";
import { asksCopy } from "@/lib/asks/copy";

const ask = (slug: string) => exampleAsks.find((a) => a.slug === slug)!;

describe("PoliticianFilters", () => {
  const copy = politiciansCopy.politicians;

  it("is nothing where hidden, as on the tab of those ticked", async () => {
    const { container } = await render(
      <PoliticianFilters
        organisation={PAUSEAI_UK_ORGANISATION}
        search={emptyPoliticiansSearch}
        asks={exampleAsks}
        parties={[]}
        hidden
      />,
    );
    expect(container.innerHTML).toBe("");
  });

  const search = {
    ...emptyPoliticiansSearch,
    q: "blake",
    house: "lords",
    status: "retired",
    party: ["Labour"],
    ask: ["edinburgh-conference-2026"],
    answer: ["edinburgh-conference-2026.declined"],
    sort: "asks",
    dir: "asc",
    page: "2",
  };

  it("has a chip for each filter on, the ask and its answer one, and Clear filters keeping the house", async () => {
    await render(
      <PoliticianFilters
        organisation={PAUSEAI_UK_ORGANISATION}
        search={search}
        asks={exampleAsks}
        parties={["Green", "Labour"]}
      />,
    );
    const edinburgh = ask("edinburgh-conference-2026").title;
    expect(chips()).toEqual([
      `${politiciansCopy.fields.party}: Labour`,
      `${copy.status}: ${politiciansCopy.personStatuses.retired}`,
      edinburgh,
      asksCopy.statuses.declined,
    ]);
    // Everyone invited; set in under it, those who haven't replied and any reply, and under that the replies of the
    // ask's kind as staff pick from them; then those never invited. Another ask takes the answer away.
    const everyone = asksCopy.everyoneAsked.event;
    const answer = await menu(asksCopy.statuses.declined);
    expect(answer.map(([text]) => text)).toEqual([
      everyone,
      asksCopy.noReplyYet.event,
      copy.anyReply,
      ...ANSWER_CHOICES.event.map((s) => asksCopy.statuses[s]),
      asksCopy.neverAsked.event,
    ]);
    expect(answer.find(([text]) => text === copy.anyReply)![1]).toContain("answer=edinburgh-conference-2026.replied");
    const rows = [...document.querySelectorAll("#filter-answer-edinburgh-conference-2026-found li")];
    const inset = (text: string) =>
      parseFloat(getComputedStyle(rows.find((li) => li.textContent === text)!.querySelector("a")!).paddingLeft);
    expect(inset(copy.anyReply)).toBeGreaterThan(inset(everyone));
    expect(inset(asksCopy.noReplyYet.event)).toBe(inset(copy.anyReply));
    expect(inset(asksCopy.statuses.going)).toBeGreaterThan(inset(copy.anyReply));
    expect(inset(asksCopy.statuses.declined)).toBe(inset(asksCopy.statuses.going));
    expect(inset(asksCopy.neverAsked.event)).toBe(inset(everyone));
    const asks = await menu(edinburgh);
    expect(asks.find(([text]) => text === ask("frontier-ai-letter").title)![1]).toBe(
      `${staffHref.politicians}?q=blake&house=lords&status=retired&party=Labour&ask=frontier-ai-letter&answer=frontier-ai-letter.replied&sort=asks&dir=asc`,
    );
    // Status goes back to those in office by its blank choice.
    expect((await menu(`${copy.status}: ${politiciansCopy.personStatuses.retired}`))[0]).toEqual([
      politiciansCopy.personStatuses.in_office,
      `${staffHref.politicians}?q=blake&house=lords&party=Labour&ask=edinburgh-conference-2026&answer=edinburgh-conference-2026.declined&sort=asks&dir=asc`,
    ]);
    // The party can be chosen again, from those not chosen; the other filters not on are there too.
    const add = await menu(staffVocabulary.filters.add);
    expect(add.map(([text]) => text)).toEqual([
      ...Object.values(politiciansCopy.countries),
      "Green",
      ...Object.values(copy.emailStates),
      ...Object.values(staffVocabulary.politicianFlags),
      // Another ask, each but the one chosen; then those mailed about each ask.
      ...exampleAsks.filter((one) => one.title !== edinburgh).map((one) => one.title),
      ...exampleAsks.map((one) => one.title),
    ]);
    expect(add.find(([text]) => text === "Green")![1]).toBe(
      `${staffHref.politicians}?q=blake&house=lords&status=retired&party=Labour&party=Green&ask=edinburgh-conference-2026&answer=edinburgh-conference-2026.declined&sort=asks&dir=asc`,
    );
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.resetFilters }))
      .toHaveAttribute("href", `${staffHref.politicians}?house=lords`);
  });

  it("offers an answer only once there's an ask", async () => {
    await render(
      <PoliticianFilters
        organisation={PAUSEAI_UK_ORGANISATION}
        search={emptyPoliticiansSearch}
        asks={exampleAsks}
        parties={["Green"]}
      />,
    );
    const groups = () => [...document.querySelectorAll("#filter-add details > summary")].map((p) => p.textContent);
    await page.getByRole("button", { name: staffVocabulary.filters.add }).click();
    expect(groups()).toEqual([
      politiciansCopy.politician.country,
      politiciansCopy.fields.party,
      copy.status,
      politiciansCopy.fields.email,
      copy.flag,
      copy.ask,
      copy.mailed,
    ]);
    expect(page.getByRole("link", { name: staffVocabulary.resetFilters }).query()).toBeNull();
  });

  it("says a letter's invited and never in a letter's words", async () => {
    await render(
      <PoliticianFilters
        organisation={PAUSEAI_UK_ORGANISATION}
        search={{ ...emptyPoliticiansSearch, ask: ["frontier-ai-letter"], answer: ["frontier-ai-letter.never"] }}
        asks={exampleAsks}
        parties={[]}
      />,
    );
    expect(chips()).toEqual([ask("frontier-ai-letter").title, asksCopy.neverAsked.letter]);
    expect((await menu(asksCopy.neverAsked.letter)).map(([text]) => text)).toEqual(
      expect.arrayContaining([asksCopy.everyoneAsked.letter, asksCopy.noReplyYet.letter]),
    );
  });

  it("finds everyone asked until one way is chosen, and says any reply as such", async () => {
    const { rerender } = await render(
      <PoliticianFilters
        organisation={PAUSEAI_UK_ORGANISATION}
        search={{ ...emptyPoliticiansSearch, ask: ["frontier-ai-letter"] }}
        asks={exampleAsks}
        parties={[]}
      />,
    );
    expect(chips()).toEqual([ask("frontier-ai-letter").title, asksCopy.everyoneAsked.letter]);
    await rerender(
      <PoliticianFilters
        organisation={PAUSEAI_UK_ORGANISATION}
        search={{ ...emptyPoliticiansSearch, ask: ["frontier-ai-letter"], answer: ["frontier-ai-letter.replied"] }}
        asks={exampleAsks}
        parties={[]}
      />,
    );
    expect(chips()).toEqual([ask("frontier-ai-letter").title, copy.anyReply]);
  });
});

describe("PoliticianFilters, more than one ask", () => {
  const [letter, edinburgh] = [ask("frontier-ai-letter").title, ask("edinburgh-conference-2026").title];
  const search = {
    ...emptyPoliticiansSearch,
    ask: ["frontier-ai-letter", "edinburgh-conference-2026"],
    answer: ["frontier-ai-letter.signed", "!edinburgh-conference-2026.declined", "!edinburgh-conference-2026.going"],
  };
  const declinedOrGoing = staffVocabulary.filters.anyOf([asksCopy.statuses.declined, asksCopy.statuses.going]);

  it("has a chip for each ask, with what it finds of it or, dotted, leaves out", async () => {
    await render(
      <PoliticianFilters organisation={PAUSEAI_UK_ORGANISATION} search={search} asks={exampleAsks} parties={[]} />,
    );
    expect(chips()).toEqual([letter, asksCopy.statuses.signed, edinburgh, declinedOrGoing]);
    const out = [...document.querySelectorAll("button")].find((b) => b.textContent === declinedOrGoing)!;
    expect(out.className).toMatch(/not/);
    expect(getComputedStyle(out).borderStyle).toBe("dashed");
    // Except is no way to leave out an ask itself: what's left out of one is in its answer.
    await menu(new RegExp(staffVocabulary.filters.except));
    const groups = [...document.querySelectorAll("#filter-except details > summary")].map((s) => s.textContent);
    expect(groups).toContain(politiciansCopy.politicians.mailed);
    expect(groups).not.toContain(politiciansCopy.politicians.ask);
  });

  it("offers no way to turn an answer round, as its other answers say the rest", async () => {
    await render(
      <PoliticianFilters organisation={PAUSEAI_UK_ORGANISATION} search={search} asks={exampleAsks} parties={[]} />,
    );
    for (const chip of [asksCopy.statuses.signed, declinedOrGoing]) {
      const words = (await menu(chip)).map(([text]) => text);
      expect(words).not.toContain(staffVocabulary.filters.exceptThis);
      expect(words).not.toContain(staffVocabulary.filters.onlyThese);
    }
  });

  it("removes an ask with its answers, and swaps one for another not chosen", async () => {
    await render(
      <PoliticianFilters organisation={PAUSEAI_UK_ORGANISATION} search={search} asks={exampleAsks} parties={[]} />,
    );
    const chip = await menu(edinburgh);
    expect(chip.find(([text]) => text === staffVocabulary.filters.remove)![1]).toBe(
      `${staffHref.politicians}?ask=frontier-ai-letter&answer=frontier-ai-letter.signed`,
    );
    // The other ask chosen isn't offered to swap to.
    expect(chip.map(([text]) => text)).not.toContain(letter);
    const other = exampleAsks.find((one) => one.title !== letter && one.title !== edinburgh)!;
    expect(chip.find(([text]) => text === other.title)![1]).toBe(
      `${staffHref.politicians}?ask=frontier-ai-letter&ask=${other.slug}&answer=frontier-ai-letter.signed&answer=${other.slug}.replied`,
    );
    // An ask whose answers are all left out has no chip of everyone asked.
    expect(chips()).not.toContain(asksCopy.everyoneAsked.event);
  });
});

describe("PoliticianFilters, chosen more than once", () => {
  it("has one chip for the parties, which opens as boxes and removes them", async () => {
    await render(
      <PoliticianFilters
        organisation={PAUSEAI_UK_ORGANISATION}
        search={{ ...emptyPoliticiansSearch, party: ["Green", "Labour"] }}
        asks={exampleAsks}
        parties={["Green", "Labour", "Reform UK"]}
      />,
    );
    const party = politiciansCopy.fields.party;
    const both = `${party}: ${staffVocabulary.filters.anyOf(["Green", "Labour"])}`;
    expect(chips()).toEqual([both]);
    const chip = await menu(both);
    expect(chip.find(([text]) => text === staffVocabulary.filters.remove)![1]).toBe(staffHref.politicians);
    // Several are chosen, so its rows are boxes, those two ticked, and no row is a link to swap to.
    const boxes = [...document.querySelectorAll<HTMLInputElement>("[popover]:popover-open input[type=checkbox]")];
    expect(boxes.map((box) => box.checked)).toEqual([true, true, false]);
    await userEvent.keyboard("{Escape}");
    // + Filter offers the party not yet chosen.
    expect((await menu(staffVocabulary.filters.add)).map(([text]) => text)).toContain("Reform UK");
  });

  it("removes the last of a repeated filter altogether", async () => {
    await render(
      <PoliticianFilters
        organisation={PAUSEAI_UK_ORGANISATION}
        search={{ ...emptyPoliticiansSearch, flag: ["important"] }}
        asks={exampleAsks}
        parties={[]}
      />,
    );
    const chip = `${politiciansCopy.politicians.flag}: ${staffVocabulary.politicianFlags.important}`;
    expect((await menu(chip)).find(([text]) => text === staffVocabulary.filters.remove)![1]).toBe(
      staffHref.politicians,
    );
  });
});
