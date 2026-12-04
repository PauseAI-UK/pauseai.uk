import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { exampleReview, exampleWaiting } from "./Conference.examples";
import { conferencesCopy } from "./copy";
import PlaceReview, { historyLines } from "./PlaceReview";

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
    // Each thing they ask for is a row: the event, and under it that it's a place there and when.
    await expect.element(page.getByText("PauseCon: special guest panel")).toBeVisible();
    await expect.element(page.getByText(copy.place("28 Feb 2027, 18:30"))).toBeVisible();
    // A bed's buttons are there, as they will be, but can't be pressed yet.
    await expect.element(page.getByText(copy.bedLater)).toBeVisible();
    expect(page.getByRole("button", { name: copy.decide.approved }).all()).toHaveLength(2);
    await expect.element(page.getByRole("button", { name: copy.decide.approved }).nth(1)).toBeDisabled();
    await expect.element(page.getByRole("button", { name: copy.decide.declined }).nth(1)).toBeDisabled();
    await expect.element(page.getByText("Step-free access, please.")).toBeVisible();
    for (const line of [copy.registered(4), copy.wrote(2), copy.member, copy.notes(1)]) {
      await expect.element(page.getByText(line)).toBeVisible();
    }
    await expect.element(page.getByText("Active 14 Mar – 28 Dec 2026, first came through Luma")).toBeVisible();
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

  it("says the form asked nothing more of someone whose answers are all ones everyone gives", async () => {
    await render(
      <PlaceReview
        slug="pausecon-2027"
        review={{ person: { ...exampleWaiting[0], answers: [] }, position: 1, total: 1, next: null }}
        decide={decide}
      />,
    );
    await expect.element(page.getByRole("heading", { name: "Jane Smith" })).toBeVisible();
    await expect.element(page.getByText(copy.noAnswers)).toBeVisible();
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

  it("says what someone has done with us, a line each of those that are so, or that they're new", () => {
    const [jane, priya, tom] = exampleWaiting;
    expect(historyLines(priya)).toEqual([copy.newToUs]);
    expect(historyLines(tom)).toEqual([
      copy.registered(1),
      "Active 2 Jan 2027, first came by signing up for PauseCon London 2027",
    ]);
    // A first source the copy has no words for says only when.
    expect(historyLines({ ...jane, events: 0, letters: 0, member: false, notes: 0, firstSource: "unknown" })).toEqual([
      "Active 14 Mar – 28 Dec 2026",
    ]);
  });
});
