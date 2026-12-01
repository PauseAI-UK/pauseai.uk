import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import type { FormResult } from "@/lib/form-result";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import NotificationStrips from "./NotificationStrips";
import { exampleStrips } from "./NotificationStrips.examples";
import { emailCopy } from "./copy";

const copy = emailCopy.notificationStrips;
type Action = (form: FormData) => Promise<FormResult<"gone">>;

describe("NotificationStrips", () => {
  it("shows a strip each, in its tone, whose it is, what it is, how it clears and its button; news with Dismiss", async () => {
    const dismiss = vi.fn<Action>(async () => ({ ok: true }));
    await render(<NotificationStrips strips={exampleStrips} dismiss={dismiss} />);
    const strips = page.getByRole("list", { name: copy.label }).getByRole("listitem");
    expect(strips.all()).toHaveLength(3);
    const [held, failed, news] = exampleStrips;
    await expect
      .element(strips.nth(0))
      .toHaveTextContent(`${staffVocabulary.waiting}${held.title}${held.detail}${held.action}`);
    await expect.element(strips.nth(0).getByText(staffVocabulary.waiting)).toHaveAttribute("data-tone", "orange");
    await expect.element(strips.nth(1).getByText(staffVocabulary.waiting)).toHaveAttribute("data-tone", "grey");
    await expect.element(strips.nth(1).getByRole("link", { name: failed.action })).toHaveAttribute("href", failed.href);
    expect(strips.nth(0).getByRole("button", { name: copy.dismiss }).all()).toHaveLength(0);
    expect(strips.nth(0).element().firstElementChild!.className).toMatch(/amber/);
    expect(strips.nth(1).element().firstElementChild!.className).toMatch(/red/);
    expect(strips.nth(2).element().firstElementChild!.className).toMatch(/green/);
    await strips.nth(2).getByRole("button", { name: copy.dismiss }).click();
    await vi.waitFor(() => expect(dismiss).toHaveBeenCalledOnce());
    expect(Object.fromEntries(dismiss.mock.calls[0][0])).toEqual({ id: String(news.id) });
  });

  it("shows nothing when nothing waits", async () => {
    await render(<NotificationStrips strips={[]} dismiss={async () => ({ ok: true })} />);
    await expect.element(page.getByRole("list", { name: copy.label })).not.toBeInTheDocument();
  });
});
