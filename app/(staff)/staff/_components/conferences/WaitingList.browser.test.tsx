import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { exampleWaiting } from "./Conference.examples";
import { conferencesCopy } from "./copy";
import WaitingList, { historyLine } from "./WaitingList";

const copy = conferencesCopy.conference.waiting;

describe("WaitingList", () => {
  it("lists each person waiting, their name leading to their supporter page where they have one, with what they've done with us", async () => {
    await render(<WaitingList slug="pausecon-2027" people={exampleWaiting} decide={async () => ({ ok: true })} />);
    await expect.element(page.getByRole("link", { name: "Jane Smith" })).toHaveAttribute("href", "/staff/supporters/1");
    // Priya registered on Luma alone, and isn't a supporter yet, so her name leads nowhere.
    expect(page.getByRole("link", { name: "Priya Patel" }).query()).toBeNull();
    await expect.element(page.getByText("Priya Patel")).toBeVisible();
    await expect.element(page.getByText(copy.onLumaOnly)).toBeVisible();
    await expect.element(page.getByText("4 events, 2 letters to MPs")).toBeVisible();
    // Jane's answers, each beside its question.
    await expect.element(page.getByText("Step-free access, please.")).toBeVisible();
    // Jane and Tom wait for a bed, which can't be decided here yet.
    expect(page.getByText(copy.bedLater).all()).toHaveLength(2);
  });

  it("sends Approve and Decline for a place, each its own form, with the place's guest and event", async () => {
    const decide = vi.fn<(form: FormData) => Promise<{ ok: true }>>(async () => ({ ok: true }));
    await render(<WaitingList slug="pausecon-2027" people={exampleWaiting.slice(0, 1)} decide={decide} />);
    await expect.element(page.getByText(copy.place("Special guest panel"))).toBeVisible();
    await page.getByRole("button", { name: copy.decide.declined }).click();
    await expect.poll(() => decide.mock.calls.length).toBe(1);
    expect(Object.fromEntries(decide.mock.calls[0][0])).toEqual({
      slug: "pausecon-2027",
      guest: "gst-jane",
      event: "evt-panel",
      decision: "declined",
    });
  });

  it("says when nobody is waiting", async () => {
    await render(<WaitingList slug="pausecon-2027" people={[]} decide={async () => ({ ok: true })} />);
    await expect.element(page.getByText(copy.none)).toBeVisible();
  });

  it("says what someone has done with us: events, letters, both, or that they're new", () => {
    expect(historyLine({ events: 1, letters: 0 })).toBe("1 event");
    expect(historyLine({ events: 0, letters: 1 })).toBe("1 letter to an MP");
    expect(historyLine({ events: 0, letters: 0 })).toBe(copy.newToUs);
  });
});
