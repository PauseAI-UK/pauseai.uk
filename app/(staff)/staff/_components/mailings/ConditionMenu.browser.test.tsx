import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import type { MailingChoice } from "@/lib/mailings/fields";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import ConditionMenu from "./ConditionMenu";
import { mailingsCopy } from "./copy";

const copy = mailingsCopy.mailingEditor;

/**
 * A group of one, with a long name; events, a group to search, one of them alone in another; an ask's levels, its
 * answers set in under any reply; and in a row of its own, as the asks about a broadcast reader's MP are, another
 * ask's one level, said only of some.
 */
const conditions: MailingChoice[] = [
  {
    id: "has:mpName",
    label: "have an MP whose constituency has a name long enough to wrap in the menu's box",
    covers: 2,
    group: "have an MP",
    option: "have an MP",
  },
  {
    id: "event:1",
    label: "registered for Leeds talk",
    covers: 4,
    group: "Registered for",
    option: "Leeds talk",
    searchable: true,
  },
  {
    id: "event:2",
    label: "registered for London social",
    covers: 5,
    group: "Registered for",
    option: "London social",
    searchable: true,
  },
  { id: "event:3", label: "came to the march", covers: 6, group: "Came to", option: "The march", searchable: true },
  {
    id: "frontier-ai-letter:replied",
    label: "replied",
    covers: 4,
    group: "Frontier AI letter",
    option: "Any reply",
  },
  {
    id: "frontier-ai-letter:signed",
    label: "signed",
    covers: 3,
    group: "Frontier AI letter",
    option: "Signed",
    under: "frontier-ai-letter:replied",
  },
  {
    id: "frontier-ai-letter:declined",
    label: "declined",
    covers: 1,
    group: "Frontier AI letter",
    option: "Declined",
    under: "frontier-ai-letter:replied",
  },
  {
    id: "edm:signed",
    label: "whose MP signed the EDM",
    covers: 3,
    among: 10,
    group: "The EDM",
    parent: "Their MP's asks",
    option: "Signed",
  },
];

const box = (element: Element) => element.getBoundingClientRect();
const settled = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));

/**
 * The menu under `above` pixels of page and over `below` more, so the page can scroll that far either way, in a
 * window of a phone's width or a desktop's; its button, and its open box.
 */
async function menuOnAPage({
  not = false,
  above = 0,
  below = 2000,
  width = 1280,
  recipients,
  choose = vi.fn(),
}: {
  not?: boolean;
  above?: number;
  below?: number;
  width?: number;
  recipients?: number;
  choose?: (condition: string) => void;
} = {}) {
  await page.viewport(width, 800);
  await render(
    <div>
      <div style={{ height: above }} />
      <ConditionMenu not={not} conditions={conditions} recipients={recipients} choose={choose} />
      <div style={{ height: below }} />
    </div>,
  );
  window.scrollTo({ top: 0, behavior: "instant" });
  const button = page.getByRole("button", { name: not ? copy.except : copy.addOnlyFor });
  const menu = page.getByRole("group", { name: not ? copy.exceptTitle : copy.onlyTitle });
  return { button, menu, choose };
}

afterEach(() => {
  vi.restoreAllMocks();
  window.scrollTo({ top: 0, behavior: "instant" });
});

describe("ConditionMenu", () => {
  it("is one box under its button: a group of one chosen from its row, the others each opening their choices under them, one at a time", async () => {
    const { button, menu, choose } = await menuOnAPage();
    await button.click();
    await expect.element(menu.getByText(copy.onlyTitle)).toBeVisible();
    // Under its button, its corner at the button's.
    expect(box(menu.element()).left).toBeCloseTo(box(button.element()).left, 0);
    expect(box(menu.element()).top).toBeGreaterThan(box(button.element()).bottom);
    // A group says how many choices it has, and a group of one how many recipients it takes in.
    await expect.element(menu.getByText(copy.choiceCount(2)).first()).toBeVisible();
    const alone = menu.getByRole("button", { name: /^have an MP/ });
    await expect.element(alone.getByText(copy.covers(2), { exact: true })).toBeVisible();
    // Its choices are hidden until its row is pressed, and another group's row closes them.
    const signed = menu.getByRole("button", { name: /^Signed/ });
    await expect.element(signed).not.toBeInTheDocument();
    await menu.getByText("Frontier AI letter").click();
    await expect.element(signed.getByText(copy.covers(3), { exact: true })).toBeVisible();
    // An answer's words are set in under any reply's, as the Ask filter sets them.
    const anyReply = menu.getByRole("button", { name: /^Any reply/ });
    const startOf = (choice: typeof signed, words: string) =>
      box(choice.getByText(words, { exact: true }).element()).left;
    expect(startOf(signed, "Signed")).toBeGreaterThan(startOf(anyReply, "Any reply"));
    await menu.getByText("Registered for").click();
    await expect.element(signed).not.toBeInTheDocument();
    await expect.element(menu.getByRole("searchbox", { name: staffVocabulary.filters.narrow })).toBeVisible();
    // Its own row closes a group.
    await menu.getByText("Registered for").click();
    await expect.element(menu.getByRole("searchbox", { name: staffVocabulary.filters.narrow })).not.toBeInTheDocument();
    // A group of one is chosen from its row, which closes the menu.
    await alone.click();
    expect(choose).toHaveBeenCalledWith("has:mpName");
    expect(document.querySelector(":popover-open")).toBeNull();
  });

  it("takes titles of its own, and opens a row of groups to them, set in under it", async () => {
    await page.viewport(1280, 800);
    const choose = vi.fn();
    const titles = { only: "Only those we asked…", except: "Everyone except those we asked…" };
    await render(<ConditionMenu not={false} conditions={conditions} titles={titles} choose={choose} />);
    await page.getByRole("button", { name: copy.addOnlyFor }).click();
    const menu = page.getByRole("group", { name: titles.only });
    await expect.element(menu.getByText(titles.only)).toBeVisible();
    const row = menu.getByText("Their MP's asks");
    const edm = menu.getByRole("button", { name: /^whose MP signed/ });
    await expect.element(edm).not.toBeInTheDocument();
    await row.click();
    await expect.element(edm).toBeVisible();
    expect(box(edm.element()).left).toBeGreaterThan(box(row.element()).left);
    await edm.click();
    expect(choose).toHaveBeenCalledWith("edm:signed");
  });

  it("chooses a group's choice, and opens the next time with no group open", async () => {
    const { button, menu, choose } = await menuOnAPage();
    await button.click();
    await menu.getByText("Frontier AI letter").click();
    await menu.getByRole("button", { name: /^Declined/ }).click();
    expect(choose).toHaveBeenCalledWith("frontier-ai-letter:declined");
    expect(document.querySelector(":popover-open")).toBeNull();
    await button.click();
    await expect.element(menu.getByText(copy.onlyTitle)).toBeVisible();
    await expect.element(menu.getByRole("button", { name: /^Declined/ })).not.toBeInTheDocument();
    expect(menu.element().querySelector("details[open]")).toBeNull();
  });

  it("searches a group of many, a lone event among them, showing none till something's typed", async () => {
    const { button, menu, choose } = await menuOnAPage();
    await button.click();
    // An event alone in its group is searched for too, not chosen from its row.
    await menu.getByText("Came to").click();
    await expect.element(menu.getByRole("searchbox", { name: staffVocabulary.filters.narrow })).toBeVisible();
    await menu.getByText("Registered for").click();
    expect(menu.getByRole("button", { name: /Leeds talk/ }).query()).toBeNull();
    await menu.getByRole("searchbox", { name: staffVocabulary.filters.narrow }).fill("leeds");
    expect(menu.getByRole("button", { name: /London social/ }).query()).toBeNull();
    await menu.getByRole("button", { name: /Leeds talk/ }).click();
    expect(choose).toHaveBeenCalledWith("event:1");
  });

  it("for except, marks the condition and counts all but each choice's, or with no count of recipients, each choice's", async () => {
    const counted = await menuOnAPage({ not: true, recipients: 20 });
    await counted.button.click();
    await expect.element(counted.menu.getByText(copy.exceptTitle)).toBeVisible();
    await expect
      .element(counted.menu.getByRole("button", { name: /^have an MP/ }).getByText(copy.covers(18), { exact: true }))
      .toBeVisible();
    await counted.menu.getByText("Frontier AI letter").click();
    const signed = counted.menu.getByRole("button", { name: /^Signed/ });
    await expect.element(signed.getByText(copy.covers(17), { exact: true })).toBeVisible();
    await signed.click();
    expect(counted.choose).toHaveBeenCalledWith("!frontier-ai-letter:signed");
    // One said only of some takes in those of them who don't meet it.
    await counted.button.click();
    await counted.menu.getByText("Their MP's asks").click();
    await expect
      .element(counted.menu.getByRole("button", { name: /^whose MP signed/ }).getByText(copy.covers(7)))
      .toBeVisible();
    document.body.replaceChildren();
    const uncounted = await menuOnAPage({ not: true });
    await uncounted.button.click();
    await expect
      .element(uncounted.menu.getByRole("button", { name: /^have an MP/ }).getByText(copy.covers(2), { exact: true }))
      .toBeVisible();
  });

  it("keeps the focus where it was, as its button, a group's row and a choice are pressed", async () => {
    const { button, menu } = await menuOnAPage();
    const elsewhere = document.createElement("input");
    document.body.append(elsewhere);
    elsewhere.focus();
    await button.click();
    await menu.getByText("Frontier AI letter").click();
    await expect.element(menu.getByRole("button", { name: /^Signed/ })).toBeVisible();
    expect(document.activeElement).toBe(elsewhere);
    await menu.getByRole("button", { name: /^Signed/ }).click();
    expect(document.activeElement).toBe(elsewhere);
    elsewhere.remove();
  });

  it("scrolls the page up as it opens low in the window, and again as a group opens, so it's never cut off", async () => {
    const { button, menu } = await menuOnAPage({ above: 780 });
    // Its button is at the window's foot, with no room under it.
    expect(box(button.element()).bottom).toBeGreaterThan(window.innerHeight - 40);
    await button.click();
    await expect.element(menu.getByText(copy.onlyTitle)).toBeVisible();
    await expect.poll(() => window.scrollY).toBeGreaterThan(0);
    await settled();
    const opened = window.scrollY;
    expect(box(menu.element()).bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(box(menu.element()).top).toBeGreaterThan(box(button.element()).bottom);
    // A group's choices need more room, which the page makes.
    await menu.getByText("Frontier AI letter").click();
    await expect.poll(() => window.scrollY).toBeGreaterThan(opened);
    await settled();
    expect(box(menu.element()).bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(menu.element().scrollHeight).toBeLessThanOrEqual(menu.element().clientHeight);
  });

  it("leaves the page where it is with room under its button", async () => {
    const { button, menu } = await menuOnAPage({ above: 100 });
    await button.click();
    await menu.getByText("Frontier AI letter").click();
    await expect.element(menu.getByRole("button", { name: /^Signed/ })).toBeVisible();
    await settled();
    expect(window.scrollY).toBe(0);
    expect(box(menu.element()).bottom).toBeLessThanOrEqual(window.innerHeight);
  });

  it("scrolls inside once its button is near the window's top and the page can make no more room", async () => {
    await page.viewport(390, 200);
    const { button, menu } = await menuOnAPage({ above: 300, width: 390 });
    await page.viewport(390, 200);
    await button.click();
    await expect.element(menu.getByText(copy.onlyTitle)).toBeVisible();
    await expect.poll(() => window.scrollY).toBeGreaterThan(0);
    await settled();
    // The page stops with the button under where a bar would be, and the menu takes the room left, scrolling.
    const top = box(button.element()).top;
    expect(top).toBeGreaterThan(40);
    expect(top).toBeLessThan(90);
    expect(box(menu.element()).bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(menu.element().scrollHeight).toBeGreaterThan(menu.element().clientHeight);
    // With its button already as near the top as it goes, a group opening scrolls the page no further.
    const before = window.scrollY;
    await menu.getByText("Frontier AI letter").click();
    await settled();
    expect(window.scrollY).toBe(before);
  });

  it("keeps to as much of the window as shows, where a phone's window is bigger than its screen", async () => {
    // As a phone has it on a page wider than its screen: the window is 1280 by 800, and 500 by 400 of it shows.
    vi.spyOn(window, "visualViewport", "get").mockReturnValue({ width: 500, height: 400 } as VisualViewport);
    const { button, menu } = await menuOnAPage({ above: 380 });
    await button.click();
    await expect.element(menu.getByText(copy.onlyTitle)).toBeVisible();
    await expect.poll(() => window.scrollY).toBeGreaterThan(0);
    await menu.getByText("Frontier AI letter").click();
    await expect.element(menu.getByRole("button", { name: /^Signed/ })).toBeVisible();
    await settled();
    expect(box(menu.element()).bottom).toBeLessThanOrEqual(400);
    expect(box(menu.element()).right).toBeLessThanOrEqual(500);
  });

  it("neither scrolls the page nor sets its height where the browser can't hang it from its button", async () => {
    vi.spyOn(CSS, "supports").mockReturnValue(false);
    // Its button is in the window, with too little room under it for the menu.
    const { button, menu } = await menuOnAPage({ above: 700 });
    await button.click();
    await expect.element(menu.getByText(copy.onlyTitle)).toBeVisible();
    await settled();
    expect(window.scrollY).toBe(0);
    expect((menu.element() as HTMLElement).style.maxHeight).toBe("");
  });

  it("is narrow enough for a phone, a long name wrapping in it", async () => {
    const { button, menu } = await menuOnAPage({ width: 390 });
    await button.click();
    await expect.element(menu.getByText(copy.onlyTitle)).toBeVisible();
    const { left, right } = box(menu.element());
    expect(left).toBeGreaterThanOrEqual(0);
    expect(right).toBeLessThanOrEqual(390);
    expect(menu.element().scrollWidth).toBeLessThanOrEqual(menu.element().clientWidth);
  });
});
