import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { supportersCopy } from "@/lib/supporters/copy";
import { exampleReview, exampleWaiting } from "./Conference.examples";
import { conferencesCopy } from "./copy";
import PlaceReview from "./PlaceReview";

const copy = conferencesCopy.review;
const decide = async () => ({ ok: true as const });
const [jane, priya] = exampleWaiting;
/** The band's fact labelled `label`. */
const fact = (label: string) =>
  [...document.querySelectorAll("dt")].find((dt) => dt.textContent === label)?.nextElementSibling?.textContent;

describe("PlaceReview", () => {
  it("shows the queue, the one on show marked, each leading to them on the review", async () => {
    await render(<PlaceReview slug="pausecon-2027" review={exampleReview} decide={decide} />);
    await expect.element(page.getByRole("navigation", { name: copy.queue })).toBeInTheDocument();
    // The list is there twice, beside them on a wide page and folded on a narrow one; each the same.
    const nav = document.querySelector("nav")!;
    const links = [...nav.querySelectorAll("a")].map((a) => [
      a.getAttribute("href"),
      a.getAttribute("aria-current"),
      a.textContent,
    ]);
    const queued = [
      ["/staff/conferences/pausecon-2027/review?who=s1", "page", `Jane Smith${copy.queueLine(1, true, "28 Dec 2026")}`],
      [
        "/staff/conferences/pausecon-2027/review?who=uusr-priya",
        null,
        `Priya Patel${copy.queueLine(1, false, "30 Dec 2026")}`,
      ],
    ];
    expect(links).toEqual([...queued, ...queued]);
    expect(nav.textContent).toContain(copy.position(1, 2));
  });

  it("heads the page with their name, leading to their supporter page, the arrows through the queue beside it, and what they've done with us", async () => {
    await render(<PlaceReview slug="pausecon-2027" review={exampleReview} decide={decide} />);
    await expect
      .element(page.getByRole("heading", { level: 1, name: "Jane Smith" }).getByRole("link"))
      .toHaveAttribute("href", "/staff/supporters/1");
    await expect
      .element(page.getByRole("link", { name: copy.previous("Priya Patel") }))
      .toHaveAttribute("href", "/staff/conferences/pausecon-2027/review?who=uusr-priya");
    await expect.element(page.getByRole("link", { name: copy.next("Priya Patel") })).toBeVisible();
    expect(fact(copy.applied)).toBe("28 Dec 2026");
    expect(fact(supportersCopy.supporters.detail.active)).toBe("14 Mar – 28 Dec 2026");
    await expect.element(page.getByText("first came through Luma")).toBeVisible();
    expect(fact(copy.events)).toBe("4");
    expect(fact(copy.letters)).toBe("2");
    expect(fact(copy.member)).toBe(copy.yes);
    expect(fact(copy.notes)).toBe("1");
  });

  it("lists what they ask for, a row each, a bed's buttons there but disabled, and their answers", async () => {
    await render(<PlaceReview slug="pausecon-2027" review={exampleReview} decide={decide} />);
    await expect.element(page.getByText("PauseCon: special guest panel")).toBeVisible();
    await expect.element(page.getByText(copy.place("28 Feb 2027, 18:30"))).toBeVisible();
    await expect.element(page.getByText(copy.bedLater)).toBeVisible();
    expect(page.getByRole("button", { name: copy.decide.approved }).all()).toHaveLength(2);
    await expect.element(page.getByRole("button", { name: copy.decide.approved }).nth(1)).toBeDisabled();
    await expect.element(page.getByRole("button", { name: copy.decide.declined }).nth(1)).toBeDisabled();
    await expect.element(page.getByText("Step-free access, please.")).toBeVisible();
  });

  it("shows someone who registered on Luma alone, new to us and no supporter yet, alone in the queue with no arrows", async () => {
    await render(
      <PlaceReview
        slug="pausecon-2027"
        review={{ queue: [priya], person: priya, position: 1, previous: null, next: null }}
        decide={decide}
      />,
    );
    await expect.element(page.getByRole("heading", { level: 1, name: "Priya Patel" })).toBeVisible();
    expect(page.getByRole("heading", { level: 1 }).getByRole("link").query()).toBeNull();
    await expect.element(page.getByText(copy.onLumaOnly)).toBeVisible();
    expect(page.getByRole("link", { name: copy.next("Priya Patel") }).query()).toBeNull();
    // Nothing done with us: no facts but when they applied.
    expect(fact(copy.events)).toBeUndefined();
    expect(fact(copy.member)).toBeUndefined();
    expect(fact(supportersCopy.supporters.detail.active)).toBeUndefined();
  });

  it("says the form asked nothing more of someone whose answers are all ones everyone gives", async () => {
    await render(
      <PlaceReview
        slug="pausecon-2027"
        review={{ ...exampleReview, person: { ...jane, answers: [], firstSource: null } }}
        decide={decide}
      />,
    );
    await expect.element(page.getByText(copy.noAnswers)).toBeVisible();
    expect(page.getByText(copy.onLumaOnly).query()).toBeNull();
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

  it("says it's kept from staff who don't see supporters", async () => {
    await render(<PlaceReview slug="pausecon-2027" review={null} decide={decide} />);
    await expect.element(page.getByText(copy.withheld)).toBeVisible();
    expect(page.getByRole("navigation", { name: copy.queue }).query()).toBeNull();
  });

  it("says when nobody is waiting", async () => {
    await render(
      <PlaceReview
        slug="pausecon-2027"
        review={{ queue: [], person: null, position: 1, previous: null, next: null }}
        decide={decide}
      />,
    );
    await expect.element(page.getByText(copy.none)).toBeVisible();
    expect(page.getByRole("navigation", { name: copy.queue }).query()).toBeNull();
  });
});
