import { staffHref } from "@/lib/staff-links";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import ErrorSeenView, { type SetErrorDone } from "./ErrorSeenView";
import { ErrorSeenViewExample } from "./ErrorSeenView.gallery.client";
import ErrorsSeen from "./ErrorsSeen";
import { exampleErrorDone, exampleErrorsSeen } from "./ErrorsSeen.examples";
import { shellCopy } from "../shell/copy";
import { oversightCopy } from "@/lib/oversight/copy";

const copy = oversightCopy.errorsSeen;
const [inPage, problem, inBrowser] = exampleErrorsSeen;
const setDone = vi.fn();

describe("ErrorsSeen", () => {
  it("lists each error, its words leading to its own page, with where it was and how often", async () => {
    await render(
      <ErrorsSeen
        organisation={PAUSEAI_UK_ORGANISATION}
        done={false}
        errors={exampleErrorsSeen}
        total={4}
        pages={1}
        page={1}
        pageSize={100}
      />,
    );
    await expect
      .element(page.getByRole("heading", { level: 1 }))
      .toHaveTextContent(shellCopy.nav.parts["admin/errors"]);
    await expect.element(page.getByText(copy.total(4))).toBeVisible();
    await expect.element(page.getByRole("link", { name: inPage.words })).toHaveAttribute("href", staffHref.error(4));
    // A row's cells, in order: last seen, what, its kind, its page or route, first seen, how often.
    const cells = (words: string) =>
      page
        .getByRole("row")
        .filter({ hasText: words })
        .getByRole("cell")
        .elements()
        .map((cell) => cell.textContent);
    expect(cells(inPage.words)).toEqual([
      "10 Nov 2026, 16:40",
      inPage.words,
      copy.kinds.render,
      `${staffHref.politicians}/[id]`,
      "3 Nov 2026, 09:12",
      "12",
    ]);
    // A problem has no page.
    expect(cells(problem.words).slice(2, 4)).toEqual([copy.kinds.problem, ""]);
  });

  it("says so when nothing has gone wrong, in the list's frame", async () => {
    await render(
      <ErrorsSeen
        organisation={PAUSEAI_UK_ORGANISATION}
        done={false}
        errors={[]}
        total={0}
        pages={1}
        page={1}
        pageSize={100}
      />,
    );
    await expect.element(page.getByText(copy.total(0))).toBeVisible();
    await expect.element(page.getByRole("table").getByText(copy.none)).toBeVisible();
  });

  it("leads to the next page of a long list", async () => {
    await render(
      <ErrorsSeen
        organisation={PAUSEAI_UK_ORGANISATION}
        done={false}
        errors={exampleErrorsSeen}
        total={250}
        pages={3}
        page={1}
        pageSize={100}
      />,
    );
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.paging.next }))
      .toHaveAttribute("href", `${staffHref.errors}?page=2`);
  });

  it("has tabs for those to do and those done, the Done tab's pages and empty list its own", async () => {
    const { rerender } = await render(
      <ErrorsSeen
        organisation={PAUSEAI_UK_ORGANISATION}
        done={false}
        errors={exampleErrorsSeen}
        total={4}
        pages={1}
        page={1}
        pageSize={100}
      />,
    );
    const tab = (name: string) => page.getByRole("navigation", { name: copy.tabs.label }).getByRole("link", { name });
    await expect.element(tab(copy.tabs.toDo)).toHaveAttribute("aria-current", "page");
    await expect.element(tab(copy.tabs.toDo)).toHaveAttribute("href", staffHref.errors);
    await expect.element(tab(copy.tabs.done)).toHaveAttribute("href", `${staffHref.errors}?done=yes`);
    await expect.element(tab(copy.tabs.done)).not.toHaveAttribute("aria-current");

    await rerender(
      <ErrorsSeen
        organisation={PAUSEAI_UK_ORGANISATION}
        done
        errors={[exampleErrorDone]}
        total={250}
        pages={3}
        page={1}
        pageSize={100}
      />,
    );
    await expect.element(tab(copy.tabs.done)).toHaveAttribute("aria-current", "page");
    // Who marked it done, and when, after the rest.
    const cells = page
      .getByRole("row")
      .filter({ hasText: exampleErrorDone.words })
      .getByRole("cell")
      .elements()
      .map((cell) => cell.textContent);
    expect(cells.slice(-2)).toEqual(["jane.smith@pauseai.uk", "9 Nov 2026, 12:00"]);
    const heads = page
      .getByRole("row")
      .first()
      .getByRole("cell")
      .elements()
      .map((cell) => cell.textContent?.trim());
    expect(heads.slice(-2)).toEqual([copy.columns.doneBy, copy.columns.doneAt]);
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.paging.next }))
      .toHaveAttribute("href", `${staffHref.errors}?done=yes&page=2`);

    await rerender(
      <ErrorsSeen
        organisation={PAUSEAI_UK_ORGANISATION}
        done
        errors={[]}
        total={0}
        pages={1}
        page={1}
        pageSize={100}
      />,
    );
    await expect.element(page.getByText(copy.noneDone)).toBeVisible();
  });
});

describe("ErrorSeenView", () => {
  it("shows a server's error: what and where it was, its code, when, and the latest with its stack trace", async () => {
    await render(<ErrorSeenView organisation={PAUSEAI_UK_ORGANISATION} error={inPage} setDone={setDone} />);
    await expect.element(page.getByRole("heading", { level: 1 })).toHaveTextContent(inPage.words);
    const fact = (label: string) => page.getByText(label, { exact: true }).element().parentElement!.textContent;
    expect(fact(copy.one.kind)).toBe(`${copy.one.kind}${copy.kinds.render}`);
    expect(fact(copy.one.page)).toBe(`${copy.one.page}${staffHref.politicians}/[id]`);
    expect(fact(copy.one.className)).toContain("error");
    expect(fact(copy.one.code)).toContain("23505 notes_pkey");
    expect(fact(copy.one.last)).toContain("10 Nov 2026, 16:40");
    expect(fact(copy.one.first)).toContain("3 Nov 2026, 09:12");
    expect(fact(copy.one.count)).toContain("12");
    expect(page.getByText(copy.one.browser).elements()).toEqual([]);
    await expect.element(page.getByText(inPage.latestWords, { exact: true })).toBeVisible();
    await expect.element(page.getByText(/at async addNote/)).toBeVisible();
    expect(page.getByText(copy.one.noStack).elements()).toEqual([]);
  });

  it("shows a problem without a page, a class, a code or a stack trace, and a browser's with its browser", async () => {
    const { container, rerender } = await render(
      <ErrorSeenView organisation={PAUSEAI_UK_ORGANISATION} error={problem} setDone={setDone} />,
    );
    await expect.element(page.getByText(copy.one.noStack)).toBeVisible();
    expect(page.getByText(copy.one.page, { exact: true }).elements()).toEqual([]);
    expect(page.getByText(copy.one.className, { exact: true }).elements()).toEqual([]);
    expect(page.getByText(copy.one.code, { exact: true }).elements()).toEqual([]);
    // No stack trace is said in its card, where the trace would be.
    await expect.element(page.getByRole("region", { name: copy.one.stack }).getByText(copy.one.noStack)).toBeVisible();
    // The browser is the latest happening's alone, so it's in the message's card, over the message; the two
    // cards are under one heading that says they're the latest time's.
    await rerender(<ErrorSeenView organisation={PAUSEAI_UK_ORGANISATION} error={inBrowser} setDone={setDone} />);
    const message = page.getByRole("region", { name: copy.one.message });
    await expect.element(message.getByText(`${copy.one.browser}: Firefox 131`)).toBeVisible();
    await expect.element(message.getByText(inBrowser.latestWords, { exact: true })).toBeVisible();
    const underHeader = [...container.querySelectorAll("h2, h3, p")].map((element) => element.textContent);
    expect(underHeader).toEqual([
      copy.one.latest,
      copy.one.message,
      `${copy.one.browser}: Firefox 131`,
      copy.one.stack,
    ]);
  });

  it("marks an error done, and once it's done, says who and when, and makes it to do again", async () => {
    const fn = vi.fn<SetErrorDone>(async () => ({ ok: true }));
    const sent = () => fn.mock.calls.map(([form]) => Object.fromEntries(form));
    const { rerender } = await render(
      <ErrorSeenView organisation={PAUSEAI_UK_ORGANISATION} error={problem} setDone={fn} />,
    );
    await page.getByRole("button", { name: copy.one.markDone }).click();
    await expect.poll(sent).toEqual([{ id: String(problem.id), done: "yes" }]);

    await rerender(<ErrorSeenView organisation={PAUSEAI_UK_ORGANISATION} error={exampleErrorDone} setDone={fn} />);
    await expect.element(page.getByText(copy.one.doneBy("jane.smith@pauseai.uk", "9 Nov 2026, 12:00"))).toBeVisible();
    expect(page.getByRole("button", { name: copy.one.markDone }).elements()).toEqual([]);
    await page.getByRole("button", { name: copy.one.undo }).click();
    await expect.poll(sent).toEqual([
      { id: String(problem.id), done: "yes" },
      { id: String(problem.id), done: "" },
    ]);
    await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  });

  it("says under the button that marking it done failed", async () => {
    // What a Server Action rejects with when the server threw: a digest, so the site isn't told of it again.
    const fn = vi.fn<SetErrorDone>().mockRejectedValue(Object.assign(new Error("Server"), { digest: "1" }));
    await render(<ErrorSeenView organisation={PAUSEAI_UK_ORGANISATION} error={problem} setDone={fn} />);
    await page.getByRole("button", { name: copy.one.markDone }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(staffVocabulary.notDone);
  });

  it("logs marking an error done, and to do again, in its examples", async () => {
    const log = () => page.getByRole("list", { name: "Event log" }).getByRole("listitem");
    const { unmount } = await render(<ErrorSeenViewExample which={1} />);
    await page.getByRole("button", { name: copy.one.markDone }).click();
    await expect.element(log()).toHaveTextContent(`setDone({"id":"${problem.id}","done":"yes"})`);
    await unmount();
    await render(<ErrorSeenViewExample which="done" />);
    await page.getByRole("button", { name: copy.one.undo }).click();
    await expect.element(log()).toHaveTextContent(`setDone({"id":"${exampleErrorDone.id}","done":""})`);
  });
});
