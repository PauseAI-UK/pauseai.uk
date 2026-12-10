import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import AsksList from "./AsksList";
import { asksCopy } from "@/lib/asks/copy";
import { exampleAsks, exampleAsksWithCounts } from "./AsksList.examples";

describe("AsksList", () => {
  const lozenge = (status: string, n: number) => `${n} ${status.toLocaleLowerCase("en-GB")}`;

  it("picks out the ask a link led to: its row, by its slug, tinted and current", async () => {
    await render(
      <AsksList
        organisation={PAUSEAI_UK_ORGANISATION}
        now={new Date("2026-11-06T12:00:00Z")}
        asks={exampleAsksWithCounts}
        picked={exampleAsks[1].slug}
      />,
    );
    const current = document.querySelectorAll("li[aria-current=true]");
    expect([...current].map((row) => row.id)).toEqual([exampleAsks[1].slug]);
    expect(document.getElementById(exampleAsks[0].slug)!.hasAttribute("aria-current")).toBe(false);
  });

  it("lists each ask: what they were asked to do, how many replied, title linked to its page, each answer's count, and the campaigns and mailings linked", async () => {
    const copy = asksCopy.asks;
    await render(
      <AsksList
        organisation={PAUSEAI_UK_ORGANISATION}
        now={new Date("2026-11-06T12:00:00Z")}
        asks={exampleAsksWithCounts}
      />,
    );
    const row = (title: string) => page.getByRole("listitem").filter({ hasText: title }).first();
    const text = (title: string) => row(title).element().textContent;
    // Its date, what they were asked to do, those invited then its answers in the kind's order, as its page's
    // columns are, and how it stands.
    const first = text(exampleAsks[0].title);
    expect(first).toContain(`${copy.askedTo.event} · 1 Nov 2026`);
    expect(first).not.toContain(copy.askedThem("event"));
    expect(first).toContain(`20 ${copy.page.replied}`);
    expect(first).toContain(`40 ${copy.page.lettersWord(40)}`);
    expect(first).toContain(
      `${lozenge(asksCopy.invited.event, 132)}${lozenge(asksCopy.statuses.going, 3)}${lozenge(asksCopy.statuses.other, 1)}${lozenge(asksCopy.statuses.declined, 50)}`,
    );
    expect(first).toContain(`186 ${copy.page.writtenTo}`);
    // No answers, nobody written to, nor any way of asking.
    expect(text(exampleAsks[2].title)).toContain(`0 ${copy.page.replied}`);
    // Those asked who haven't answered, in its kind's words, leading to them on the politicians list, in office or not.
    expect(text(exampleAsks[2].title)).toContain(lozenge(asksCopy.invited.letter, 4));
    await expect
      .element(row(exampleAsks[2].title).getByRole("link", { name: lozenge(asksCopy.invited.letter, 4) }))
      .toHaveAttribute("href", `/staff/politicians/people?ask=${exampleAsks[2].slug}&answer=invited&status=any`);
    expect(text(exampleAsks[1].title)).toContain(`0 ${copy.page.writtenTo}`);
    expect(
      row(exampleAsks[1].title)
        .getByRole("link")
        .all()
        .map((link) => link.element().getAttribute("href")),
    ).not.toContain("/staff/supporters/campaigns/open-letter");
    // A letter, the months of its letters; each campaign and mailing that asked it leads to its own page.
    expect(text(exampleAsks[3].title)).toContain(`${copy.askedTo.letter} · Jun–Nov 2026`);
    expect(
      row(exampleAsks[3].title)
        .getByRole("link")
        .all()
        .map((link) => link.element().getAttribute("href")),
    ).toEqual(
      expect.arrayContaining([
        "/staff/supporters/campaigns/open-letter",
        "/staff/politicians/mailings/3",
        "/staff/politicians/mailings/4",
      ]),
    );
    // Each kind under its own heading, and no heading for a kind it hasn't any of.
    const ways = text(exampleAsks[3].title);
    expect(ways).toContain(`${copy.waysOf.campaign}Sign the open letter`);
    expect(ways).toContain(`${copy.waysOf.mailing}First mailing about the letter`);
    expect(text(exampleAsks[0].title)).not.toContain(copy.waysOf.campaign);
    // Each leads to its own page, and each answer to those who gave it on the politicians list.
    await expect
      .element(row(exampleAsks[0].title).getByRole("link", { name: exampleAsks[0].title }))
      .toHaveAttribute("href", `/staff/politicians/asks/${exampleAsks[0].slug}`);
    await expect
      .element(row(exampleAsks[0].title).getByRole("link", { name: lozenge(asksCopy.statuses.other, 1) }))
      .toHaveAttribute("href", `/staff/politicians/people?ask=${exampleAsks[0].slug}&answer=other&status=any`);
    // How far it has gone, a sentence after a dot.
    expect(first).toContain(`186 ${copy.page.writtenTo} · 40 ${copy.page.lettersWord(40)} · 20 ${copy.page.replied}`);
    expect(page.getByRole("status").query()).toBeNull();
  });

  it("puts events to come under a heading, and the rest under their months", async () => {
    const copy = asksCopy.asks;
    await render(
      <AsksList
        organisation={PAUSEAI_UK_ORGANISATION}
        now={new Date("2026-10-01T12:00:00Z")}
        asks={[...exampleAsksWithCounts.slice(0, 2), exampleAsksWithCounts[3]]}
      />,
    );
    await expect.element(page.getByRole("heading", { level: 2, name: copy.comingUp })).toBeVisible();
    await expect.element(page.getByRole("heading", { level: 3, name: exampleAsks[0].title })).toBeVisible();
    await expect.element(page.getByRole("heading", { level: 2, name: "November 2026" })).toBeVisible();
    // A letter says the months of its letters.
    expect(document.getElementById(exampleAsks[3].slug)!.textContent).toContain("Jun–Nov 2026");
  });

  it("says a save or delete was done, and marks the one a link picked", async () => {
    const added = { ...exampleAsksWithCounts[0], slug: "winter-reception-dec-2026", title: "Winter reception" };
    const copy = asksCopy.asks;
    const row = () => page.getByRole("listitem").filter({ hasText: "Winter reception" }).first();
    const { rerender } = await render(
      <AsksList
        organisation={PAUSEAI_UK_ORGANISATION}
        now={new Date("2026-11-06T12:00:00Z")}
        asks={[added]}
        notice="deleted"
      />,
    );
    await expect.element(page.getByRole("status")).toHaveTextContent(copy.notices.deleted);
    await expect.element(row()).not.toHaveAttribute("aria-current");
    await rerender(
      <AsksList
        organisation={PAUSEAI_UK_ORGANISATION}
        now={new Date("2026-11-06T12:00:00Z")}
        asks={[added]}
        notice="nonsense"
        picked={added.slug}
      />,
    );
    expect(page.getByRole("status").query()).toBeNull();
    await expect.element(row()).toHaveAttribute("aria-current", "true");
    await rerender(
      <AsksList
        organisation={PAUSEAI_UK_ORGANISATION}
        now={new Date("2026-11-06T12:00:00Z")}
        asks={[{ ...added, counts: {}, invited: 0 }]}
      />,
    );
    await expect.element(row().getByText(copy.noAnswers)).toBeVisible();
    await rerender(
      <AsksList organisation={PAUSEAI_UK_ORGANISATION} now={new Date("2026-11-06T12:00:00Z")} asks={[]} />,
    );
    await expect.element(page.getByText(copy.none)).toBeVisible();
  });
});
