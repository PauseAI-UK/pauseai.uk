import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { refused, type FormResult } from "@/lib/form-result";
import { RefusalPlace } from "../ui/ResultForm";
import Watching, { type Watch } from "./Watching";
import { exampleWatchers, WatchingExample } from "./Watching.gallery.client";
import { notificationsCopy } from "./copy";

const copy = notificationsCopy.watching;
type Action = (form: FormData) => Promise<FormResult<"gone">>;

/** Watching of what Jo and Sam watch, as `you` sees it. */
const watchOf = (you: string, action: Action = async () => ({ ok: true })): Watch => ({
  watchers: exampleWatchers,
  you,
  name: "id",
  value: 212,
  action,
});

/** Opens the bubble of who's watching, by its words, as `you` sees it with two watching. */
const bubble = (watching: boolean, count = 2) =>
  userEvent.hover(page.getByRole("button", { name: copy.name(watching, count) }));

describe("Watching", () => {
  it("says quietly how many are watching, opening on hover a list of them by address with why, and Stop watching", async () => {
    await render(<Watching watch={watchOf("sam@pauseai.uk")} />);
    const fact = page.getByRole("button", { name: copy.name(true, 2) });
    await expect.element(fact).toHaveTextContent(copy.youWatch(2));
    await userEvent.hover(fact);
    const rows = page.getByRole("listitem");
    await expect.element(rows.nth(0)).toHaveTextContent(`jo@pauseai.uk${copy.why.created}`);
    await expect.element(rows.nth(1)).toHaveTextContent(`sam@pauseai.uk${copy.why.scheduled}`);
    await expect.element(page.getByRole("heading", { name: copy.heading })).toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.stop })).toBeVisible();
  });

  it("says how many are watching in the same words to one who isn't", async () => {
    await render(<Watching watch={watchOf("lee@pauseai.uk")} />);
    await expect.element(page.getByRole("button", { name: copy.name(false, 2) })).toHaveTextContent(copy.youWatch(2));
  });

  it("sends Stop watching from its bubble for one watching, and Watch for one who isn't, its other words after it", async () => {
    const action = vi.fn<Action>(async () => ({ ok: true }));
    const { unmount } = await render(
      <Watching watch={watchOf("sam@pauseai.uk", action)}>
        <a href="/edit">Edit</a>
      </Watching>,
    );
    await expect.element(page.getByRole("link", { name: "Edit" })).toBeVisible();
    await bubble(true);
    await page.getByRole("button", { name: copy.stop }).click();
    await vi.waitFor(() => expect(action).toHaveBeenCalledOnce());
    expect(Object.fromEntries(action.mock.calls[0][0])).toEqual({ id: "212", watch: "off" });
    await unmount();
    await render(
      <Watching watch={{ watchers: [], you: "lee@pauseai.uk", name: "slug", value: "back-the-bill", action }} />,
    );
    await bubble(false, 0);
    await expect.element(page.getByText(copy.nobody)).toBeVisible();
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
    await bubble(false);
    await page.getByRole("button", { name: copy.start }).click();
    await expect.element(page.getByText(copy.refusals.gone)).toBeVisible();
  });

  it("is its other words alone without watching, a bar between each", async () => {
    const { container } = await render(
      <Watching>
        <a href="/copy">Copy</a>
        <a href="/edit">Edit</a>
      </Watching>,
    );
    expect(page.getByRole("button", { name: copy.name(false, 0) }).query()).toBeNull();
    expect(container.textContent).toBe("CopyEdit");
  });

  it("logs a press in its example", async () => {
    await render(<WatchingExample />);
    await userEvent.hover(page.getByRole("button", { name: copy.name(false, 2) }));
    await page.getByRole("button", { name: copy.start }).click();
    await expect
      .element(page.getByRole("list", { name: "Event log" }).getByRole("listitem"))
      .toHaveTextContent(`watch({"id":"213","watch":"on"})`);
  });
});
