import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import AnswerWord from "./AnswerWord";
import { asksCopy } from "@/lib/asks/copy";

describe("AnswerWord", () => {
  const mark = (name: string) => getComputedStyle(page.getByText(name).element(), "::before").content;

  it("ticks a yes, crosses a no, and marks nothing else", async () => {
    await render(
      <>
        <AnswerWord status="signed" />
        <AnswerWord status="going" />
        <AnswerWord status="declined" />
        <AnswerWord status="other" />
        <AnswerWord status="invited" kind="event" />
        <AnswerWord status={null} kind="letter" />
        <AnswerWord status="invited" kind="letter" waiting />
        <AnswerWord status={null} kind="event" waiting />
      </>,
    );
    // Waiting, they were asked as the choice beside the answers says it, the words after it on a line of their own;
    // never asked is the same either way.
    const after = page.getByText(asksCopy.noReplyYetAfter, { exact: true }).element();
    expect(after.parentElement!.textContent).toBe(asksCopy.noReplyYet.letter);
    expect(after.getBoundingClientRect().top).toBeGreaterThan(after.parentElement!.getBoundingClientRect().top);
    await expect.element(page.getByText(asksCopy.neverAsked.event, { exact: true })).toBeVisible();
    expect(mark(asksCopy.statuses.signed)).toContain("✓");
    expect(mark(asksCopy.statuses.going)).toContain("✓");
    expect(mark(asksCopy.statuses.declined)).toContain("✕");
    expect(mark(asksCopy.statuses.other)).toBe("none");
    // That they were asked, or never were, each in the words of the ask's kind.
    expect(mark(asksCopy.invited.event)).toBe("none");
    expect(mark(asksCopy.neverAsked.letter)).toBe("none");
  });
});
