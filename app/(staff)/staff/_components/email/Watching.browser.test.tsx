import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { refused, type FormResult } from "@/lib/form-result";
import { RefusalPlace } from "../ui/ResultForm";
import Watching from "./Watching";
import { exampleWatchers, WatchingExample } from "./Watching.gallery.client";
import { emailCopy } from "./copy";

const copy = emailCopy.watching;
type Action = (form: FormData) => Promise<FormResult<"gone">>;

describe("Watching", () => {
  it("says you're watching, and how many are, and lists them by address with why, you too", async () => {
    await render(
      <Watching
        watchers={exampleWatchers}
        you="sam@pauseai.uk"
        name="id"
        value={212}
        action={async () => ({ ok: true })}
      />,
    );
    const button = page.getByRole("button", { name: copy.name(true, 2) });
    await expect.element(button).toHaveTextContent(`${copy.watching}2`);
    await button.click();
    const rows = page.getByRole("listitem");
    await expect.element(rows.nth(0)).toHaveTextContent(`jo@pauseai.uk${copy.why.created}`);
    await expect.element(rows.nth(1)).toHaveTextContent(`sam@pauseai.uk${copy.why.scheduled}`);
    await expect.element(page.getByRole("heading", { name: copy.heading })).toBeVisible();
  });

  it("sends Stop watching for one watching, and Watch for one who isn't, with what's watched", async () => {
    const action = vi.fn<Action>(async () => ({ ok: true }));
    const { unmount } = await render(
      <Watching watchers={exampleWatchers} you="sam@pauseai.uk" name="id" value={212} action={action} />,
    );
    await page.getByRole("button", { name: copy.name(true, 2) }).click();
    await page.getByRole("button", { name: copy.stop }).click();
    await vi.waitFor(() => expect(action).toHaveBeenCalledOnce());
    expect(Object.fromEntries(action.mock.calls[0][0])).toEqual({ id: "212", watch: "off" });
    await unmount();
    await render(<Watching watchers={[]} you="lee@pauseai.uk" name="slug" value="back-the-bill" action={action} />);
    await page.getByRole("button", { name: copy.name(false, 0) }).click();
    await expect.element(page.getByText(copy.nobody)).toBeVisible();
    await expect.element(page.getByRole("list")).not.toBeInTheDocument();
    await page.getByRole("button", { name: copy.start }).click();
    await vi.waitFor(() => expect(action).toHaveBeenCalledTimes(2));
    expect(Object.fromEntries(action.mock.calls[1][0])).toEqual({ slug: "back-the-bill", watch: "on" });
  });

  it("says so when what it watches has been deleted since", async () => {
    await render(
      <RefusalPlace>
        <Watching
          watchers={exampleWatchers}
          you="lee@pauseai.uk"
          name="id"
          value={212}
          action={async () => refused("gone")}
        />
      </RefusalPlace>,
    );
    await page.getByRole("button", { name: copy.name(false, 2) }).click();
    await page.getByRole("button", { name: copy.start }).click();
    await expect.element(page.getByText(copy.refusals.gone)).toBeVisible();
  });

  it("logs a press in its example", async () => {
    await render(<WatchingExample />);
    await page.getByRole("button", { name: copy.name(false, 2) }).click();
    await page.getByRole("button", { name: copy.start }).click();
    await expect
      .element(page.getByRole("list", { name: "Event log" }).getByRole("listitem"))
      .toHaveTextContent(`watch({"id":"213","watch":"on"})`);
  });
});
