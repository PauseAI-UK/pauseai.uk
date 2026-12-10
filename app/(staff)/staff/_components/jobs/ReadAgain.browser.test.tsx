import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { lettersCopy } from "@/lib/letters/copy";
import ReadAgain, { type ReadAgainAction } from "./ReadAgain";
import { ReadAgainExample } from "./ReadAgain.gallery.client";

const words = lettersCopy.lettersInbox.readAgain;

describe("ReadAgain", () => {
  it("sends which email, and says nothing once it's relayed", async () => {
    const action = vi.fn<ReadAgainAction>(async () => ({ ok: true }));
    await render(<ReadAgain message="m1" action={action} />);
    await page.getByRole("button", { name: words.button }).click();
    await vi.waitFor(() => expect(action).toHaveBeenCalledOnce());
    expect(Object.fromEntries(action.mock.calls[0][0])).toEqual({ message: "m1" });
    await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  });

  it("says beside the button what reading made of one it didn't relay, in its example", async () => {
    await render(<ReadAgainExample />);
    await page.getByRole("button", { name: words.button }).click();
    await expect.element(page.getByText(words.refusals.stranger)).toBeVisible();
    await expect
      .element(page.getByRole("list", { name: "Event log" }).getByRole("listitem"))
      .toHaveTextContent('read again({"message":"1a25add89727680a"})');
  });
});
