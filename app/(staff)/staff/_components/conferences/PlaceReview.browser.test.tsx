import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { exampleReview, exampleWaiting } from "./Conference.examples";
import { conferencesCopy } from "./copy";
import PlaceReview, { historyLine } from "./PlaceReview";

const copy = conferencesCopy.review;
const decide = async () => ({ ok: true as const });

describe("PlaceReview", () => {
  it("shows one person: where they are in the queue, their places and bed, their answers and history, and who's next", async () => {
    await render(<PlaceReview slug="pausecon-2027" review={exampleReview} decide={decide} />);
    await expect.element(page.getByText(copy.position(2, 2))).toBeVisible();
    await expect.element(page.getByRole("heading", { name: "Jane Smith" })).toBeVisible();
    expect(page.getByRole("link", { name: "Jane Smith" }).first().element().getAttribute("href")).toBe(
      "/staff/supporters/1",
    );
    await expect.element(page.getByText(copy.place("Special guest panel"))).toBeVisible();
    // A bed's buttons are there, as they will be, but can't be pressed yet.
    await expect.element(page.getByText(copy.bedLater)).toBeVisible();
    expect(page.getByRole("button", { name: copy.decide.approved }).all()).toHaveLength(2);
    await expect.element(page.getByRole("button", { name: copy.decide.approved }).nth(1)).toBeDisabled();
    await expect.element(page.getByRole("button", { name: copy.decide.declined }).nth(1)).toBeDisabled();
    await expect.element(page.getByText("Step-free access, please.")).toBeVisible();
    await expect.element(page.getByText("4 events, 2 letters to MPs")).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: copy.supporterPage }))
      .toHaveAttribute("href", "/staff/supporters/1");
    await expect
      .element(page.getByRole("link", { name: "Priya Patel" }))
      .toHaveAttribute("href", "/staff/conferences/pausecon-2027/review?who=uusr-priya");
  });

  it("shows someone who registered on Luma alone, with no supporter page, and nobody after them", async () => {
    await render(
      <PlaceReview
        slug="pausecon-2027"
        review={{ person: exampleWaiting[1], position: 1, total: 1, next: null }}
        decide={decide}
      />,
    );
    await expect.element(page.getByRole("heading", { name: "Priya Patel" })).toBeVisible();
    expect(page.getByRole("link", { name: "Priya Patel" }).query()).toBeNull();
    await expect.element(page.getByText(copy.onLumaOnly)).toBeVisible();
    expect(page.getByRole("link", { name: copy.supporterPage }).query()).toBeNull();
    expect(page.getByRole("heading", { name: copy.next }).query()).toBeNull();
  });

  it("shows nothing to decide for someone who sent the form with no answers", async () => {
    await render(
      <PlaceReview
        slug="pausecon-2027"
        review={{ person: { ...exampleWaiting[0], answers: [] }, position: 1, total: 1, next: null }}
        decide={decide}
      />,
    );
    await expect.element(page.getByRole("heading", { name: "Jane Smith" })).toBeVisible();
    expect(page.getByText(copy.onLumaOnly).query()).toBeNull();
    expect(document.querySelector("dl")).toBeNull();
  });

  it("sends Approve and Decline for a place, each its own form, with the place's guest and event", async () => {
    const sent = vi.fn<(form: FormData) => Promise<{ ok: true }>>(async () => ({ ok: true }));
    await render(<PlaceReview slug="pausecon-2027" review={exampleReview} decide={sent} />);
    await page.getByRole("button", { name: copy.decide.declined }).first().click();
    await expect.poll(() => sent.mock.calls.length).toBe(1);
    expect(Object.fromEntries(sent.mock.calls[0][0])).toEqual({
      slug: "pausecon-2027",
      guest: "gst-jane",
      event: "evt-panel",
      decision: "declined",
    });
  });

  it("says when nobody is waiting", async () => {
    await render(
      <PlaceReview slug="pausecon-2027" review={{ person: null, position: 1, total: 0, next: null }} decide={decide} />,
    );
    await expect.element(page.getByText(copy.none)).toBeVisible();
    expect(page.getByText(copy.position(1, 0)).query()).toBeNull();
  });

  it("says what someone has done with us: events, letters, both, or that they're new", () => {
    expect(historyLine({ events: 1, letters: 0 })).toBe("1 event");
    expect(historyLine({ events: 0, letters: 1 })).toBe("1 letter to an MP");
    expect(historyLine({ events: 0, letters: 0 })).toBe(copy.newToUs);
  });
});
