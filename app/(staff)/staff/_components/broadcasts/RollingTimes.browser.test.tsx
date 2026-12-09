import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { chooseDay } from "@/tests/browser/date-picker";
import { MOST_AFTER_DAYS } from "@/lib/broadcasts/rolling";
import { DATE_PICKER_WORDS } from "@/lib/content/date-picker";
import { RollingRows } from "./RollingTimes";
import { ChangeRollingFormExample, HowItGoesExample, RollingRowsExample } from "./RollingTimes.gallery.client";
import { broadcastsCopy } from "@/lib/broadcasts/copy";

const copy = broadcastsCopy.broadcastPages.rolling;
const days = () => page.getByRole("textbox", { name: copy.days });
const what = () => page.getByRole("combobox", { name: copy.what });
const end = () => page.getByRole("button", { name: copy.lastDay });

describe("RollingTimes' examples in the gallery", () => {
  it("chooses between going once and rolling, a tab each", async () => {
    await render(<HowItGoesExample />);
    await expect.element(page.getByRole("tab", { name: copy.name })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("tab", { name: copy.once }).click();
    await expect.element(page.getByRole("tab", { name: copy.once })).toHaveAttribute("aria-selected", "true");
  });

  it("changes its days, what they count from and its last day, each as a change, and takes the day away", async () => {
    const onChange = vi.fn();
    await render(
      <RollingRows
        afterDays={1}
        afterWhat="event-signup"
        lastDay="2099-02-24"
        offered={["event-signup", "first-seen"]}
        events={["Parliament Lobby"]}
        onChange={onChange}
      />,
    );
    expect([...what().element().querySelectorAll("option")].map((one) => one.textContent)).toEqual([
      copy.after("event-signup", ["Parliament Lobby"]),
      copy.after("first-seen", []),
    ]);
    await what().selectOptions(copy.after("first-seen", []));
    expect(onChange).toHaveBeenLastCalledWith({ afterWhat: "first-seen" });
    await days().fill("3");
    expect(onChange).toHaveBeenLastCalledWith({ afterDays: 3 });
    await chooseDay(end(), "2099-02-25");
    expect(onChange).toHaveBeenLastCalledWith({ lastDay: "2099-02-25" });
    await end().click();
    await page.getByRole("button", { name: DATE_PICKER_WORDS.clear }).click();
    expect(onChange).toHaveBeenLastCalledWith({ lastDay: null });
  });

  it("takes digits alone in its days, up to the most, and an empty box gets its last number back", async () => {
    await render(<RollingRowsExample />);
    await days().fill("-3a");
    await expect.element(days()).toHaveValue("3");
    await days().fill("999");
    await expect.element(days()).toHaveValue(String(MOST_AFTER_DAYS));
    await days().fill("");
    await expect.element(days()).toHaveValue("");
    (days().element() as HTMLElement).blur();
    await expect.element(days()).toHaveValue(String(MOST_AFTER_DAYS));
  });

  it("says when it has no last day, in place of Choose", async () => {
    await render(<RollingRowsExample />);
    await expect.element(end()).toHaveTextContent(copy.noLastDay);
  });

  it("offers what it counts from, though its filters no longer do, so it shows", async () => {
    await render(<RollingRowsExample gone />);
    await expect.element(what()).toHaveValue("event-signup");
    expect([...what().element().querySelectorAll("option")].map((one) => one.textContent)).toEqual([
      copy.after("event-signup", []),
      copy.after("first-seen", []),
    ]);
  });

  it("changes the days and the last day of one rolling, and logs both", async () => {
    await render(<ChangeRollingFormExample />);
    await expect
      .element(page.getByText(copy.after("event-signup", ["Parliament Lobby"]), { exact: false }))
      .toBeVisible();
    await days().fill("2");
    await page.getByRole("button", { name: broadcastsCopy.broadcastPages.saveTimes }).click();
    await expect
      .element(page.getByText(/^rescheduleBroadcastNow\(\{"id":"5","after-days":"2","ends-on":"2027-02-24"\}/))
      .toBeVisible();
  });
});
