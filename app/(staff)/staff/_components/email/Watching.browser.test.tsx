import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { refused, type FormResult } from "@/lib/form-result";
import { RefusalPlace } from "../ui/ResultForm";
import Watching, { type Watch } from "./Watching";
import { exampleWatchers, WatchingExample } from "./Watching.gallery.client";
import { emailCopy } from "./copy";

const copy = emailCopy.watching;
type Action = (form: FormData) => Promise<FormResult<"gone">>;

/** Watching of what Jo and Sam watch, as `you` sees it. */
const watchOf = (you: string, action: Action = async () => ({ ok: true })): Watch => ({
  watchers: exampleWatchers,
  you,
  name: "id",
  value: 212,
  action,
});

/** Opens the ⋯ menu. */
const more = () => page.getByRole("button", { name: copy.more }).click();

describe("Watching", () => {
  it("says quietly that you're watching, and how many are, opening on hover a list of them by address with why", async () => {
    await render(<Watching watch={watchOf("sam@pauseai.uk")} />);
    const fact = page.getByRole("button", { name: copy.name(true, 2) });
    await expect.element(fact).toHaveTextContent(copy.youWatch(2));
    await userEvent.hover(fact);
    const rows = page.getByRole("listitem");
    await expect.element(rows.nth(0)).toHaveTextContent(`jo@pauseai.uk${copy.why.created}`);
    await expect.element(rows.nth(1)).toHaveTextContent(`sam@pauseai.uk${copy.why.scheduled}`);
    await expect.element(page.getByRole("heading", { name: copy.heading })).toBeVisible();
    // No form in it: Watch and Stop watching are in the menu.
    expect(page.getByRole("button", { name: copy.stop }).query()).toBeNull();
  });

  it("says how many are watching, to one who isn't", async () => {
    await render(<Watching watch={watchOf("lee@pauseai.uk")} />);
    await expect
      .element(page.getByRole("button", { name: copy.name(false, 2) }))
      .toHaveTextContent(copy.othersWatch(2));
  });

  it("sends Stop watching from the menu for one watching, and Watch for one who isn't, after the page's own items", async () => {
    const action = vi.fn<Action>(async () => ({ ok: true }));
    const { unmount } = await render(
      <Watching watch={watchOf("sam@pauseai.uk", action)}>
        <a href="/edit">Edit</a>
      </Watching>,
    );
    await more();
    const items = page.getByRole("link", { name: "Edit" });
    await expect.element(items).toBeVisible();
    await page.getByRole("button", { name: copy.stop }).click();
    await vi.waitFor(() => expect(action).toHaveBeenCalledOnce());
    expect(Object.fromEntries(action.mock.calls[0][0])).toEqual({ id: "212", watch: "off" });
    await unmount();
    await render(
      <Watching watch={{ watchers: [], you: "lee@pauseai.uk", name: "slug", value: "back-the-bill", action }} />,
    );
    await userEvent.hover(page.getByRole("button", { name: copy.name(false, 0) }));
    await expect.element(page.getByText(copy.nobody)).toBeVisible();
    await more();
    await page.getByRole("button", { name: copy.start }).click();
    await vi.waitFor(() => expect(action).toHaveBeenCalledTimes(2));
    expect(Object.fromEntries(action.mock.calls[1][0])).toEqual({ slug: "back-the-bill", watch: "on" });
  });

  it("says so when what it watches has been deleted since", async () => {
    await render(
      <RefusalPlace>
        <Watching watch={watchOf("lee@pauseai.uk", async () => refused("gone"))} />
      </RefusalPlace>,
    );
    await more();
    await page.getByRole("button", { name: copy.start }).click();
    await expect.element(page.getByText(copy.refusals.gone)).toBeVisible();
  });

  it("is the menu alone without watching", async () => {
    await render(
      <Watching>
        <a href="/edit">Edit</a>
      </Watching>,
    );
    expect(page.getByRole("button", { name: copy.name(false, 0) }).query()).toBeNull();
    await more();
    await expect.element(page.getByRole("link", { name: "Edit" })).toBeVisible();
  });

  it("logs a press in its example", async () => {
    await render(<WatchingExample />);
    await page.getByRole("button", { name: copy.more }).nth(1).click();
    await page.getByRole("button", { name: copy.start }).click();
    await expect
      .element(page.getByRole("list", { name: "Event log" }).getByRole("listitem"))
      .toHaveTextContent(`watch({"id":"213","watch":"on"})`);
  });
});
