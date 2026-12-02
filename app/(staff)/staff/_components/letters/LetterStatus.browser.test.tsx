import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import LetterStatus from "./LetterStatus";
import { lettersCopy } from "./copy";

const tags = lettersCopy.copyStates.tags;
const shown = () => [...document.querySelectorAll("span > span")].map((tag) => tag.textContent);

describe("LetterStatus", () => {
  it("shows one tag, an answer in place of how it went", async () => {
    await render(<LetterStatus status="sent" answered replied />);
    await expect.element(page.getByText(tags.answered!, { exact: true })).toBeVisible();
    expect(shown()).toEqual([tags.answered]);
  });

  it("shows how one that didn't go went, and why, in its colour, though answered", async () => {
    await render(<LetterStatus status="not_sent" sentBy="gmail" answered replied={false} />);
    await expect.element(page.getByText(tags["error:gmail"]!, { exact: true })).toBeVisible();
    expect(shown()).toEqual([tags["error:gmail"]]);
  });

  it("shows a skip with why", async () => {
    await render(<LetterStatus status="skipped" skipReason="left-office" answered={false} replied />);
    expect(shown()).toEqual([tags["not-sent:left-office"]]);
  });

  it("keeps a long tag whole on one line in a staff table squeezed for room, as a short column's cells are", async () => {
    await render(
      <div data-density="compact">
        <table style={{ width: 200 }}>
          <tbody>
            <tr>
              <td>A long name that takes whatever room the table has left over</td>
              <td style={{ whiteSpace: "nowrap" }}>
                <LetterStatus status="sent" toCheck answered={false} replied />
              </td>
            </tr>
          </tbody>
        </table>
      </div>,
    );
    const tag = page.getByText(tags.look!, { exact: true }).element();
    const lineHeight = parseFloat(getComputedStyle(tag).lineHeight);
    expect(getComputedStyle(tag).whiteSpace).toBe("nowrap");
    expect(tag.getBoundingClientRect().height).toBeLessThan(lineHeight * 2);
  });
});
