import { staffHref } from "@/lib/staff-links";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { refused } from "@/lib/form-result";
import { supportersCopy } from "../supporters/copy";
import { eventsCopy } from "../events/copy";
import { exampleReview, exampleWaiting } from "./Conference.examples";
import { conferencesCopy } from "./copy";
import PlaceReview from "./PlaceReview";
import { RefusalPlace } from "../ui/ResultForm";

const copy = conferencesCopy.review;
const done = async () => ({ ok: true as const });
const decide = { place: done, bed: done };
const [jane, priya, tom] = exampleWaiting;
/** The band's fact labelled `label`. */
const fact = (label: string) =>
  [...document.querySelectorAll("dt")].find((dt) => dt.textContent === label)?.nextElementSibling?.textContent;

describe("PlaceReview", () => {
  it("shows the queue, the one on show marked, each leading to them on the review", async () => {
    await render(
      <PlaceReview
        organisation={PAUSEAI_UK_ORGANISATION}
        nightsForm
        conference={{ id: 1, slug: "pausecon-2027" }}
        review={exampleReview}
        decide={decide}
      />,
    );
    await expect.element(page.getByRole("navigation", { name: copy.queue })).toBeInTheDocument();
    // The list is there twice, beside them on a wide page and folded on a narrow one; each the same.
    const nav = document.querySelector("nav")!;
    const links = [...nav.querySelectorAll("a")].map((a) => [
      a.getAttribute("href"),
      a.getAttribute("aria-current"),
      a.textContent,
    ]);
    const queued = [
      [`${staffHref.reviewConference(1)}?who=f1`, "page", `Jane Smith${copy.queueLine(1, true, "28 Dec 2026")}`],
      [
        `${staffHref.reviewConference(1)}?who=uusr-priya`,
        null,
        `Priya Patel${copy.queueLine(1, false, "30 Dec 2026")}`,
      ],
      [`${staffHref.reviewConference(1)}?who=f3`, null, `Tom Brown${copy.queueLine(0, true, "2 Jan 2027")}`],
    ];
    expect(links).toEqual([...queued, ...queued]);
    expect(nav.textContent).toContain(copy.position(1, 3));
  });

  it("heads the page with their name, leading to their supporter page, the arrows through the queue beside it, their address, and what they've done with us", async () => {
    await render(
      <PlaceReview
        organisation={PAUSEAI_UK_ORGANISATION}
        nightsForm
        conference={{ id: 1, slug: "pausecon-2027" }}
        review={exampleReview}
        decide={decide}
      />,
    );
    await expect
      .element(page.getByRole("heading", { level: 1, name: "Jane Smith" }).getByRole("link"))
      .toHaveAttribute("href", staffHref.supporter(1));
    await expect
      .element(page.getByRole("link", { name: copy.previous("Tom Brown") }))
      .toHaveAttribute("href", `${staffHref.reviewConference(1)}?who=f3`);
    await expect.element(page.getByRole("link", { name: copy.next("Priya Patel") })).toBeVisible();
    expect(fact(conferencesCopy.conference.signups.email)).toBe("jane.smith@example.com");
    expect(fact(copy.applied)).toBe("28 Dec 2026");
    expect(fact(supportersCopy.supporters.detail.active)).toBe("14 Mar – 28 Dec 2026");
    await expect.element(page.getByText("first came through Luma")).toBeVisible();
    expect(fact(copy.events)).toBe("4");
    expect(fact(copy.letters)).toBe("2");
    expect(fact(copy.member)).toBe(copy.yes);
    expect(fact(copy.notes)).toBe("1");
  });

  it("lists what they ask for, a row each with its buttons, and their answers", async () => {
    await render(
      <PlaceReview
        organisation={PAUSEAI_UK_ORGANISATION}
        nightsForm
        conference={{ id: 1, slug: "pausecon-2027" }}
        review={exampleReview}
        decide={decide}
      />,
    );
    await expect.element(page.getByText("PauseCon: special guest panel")).toBeVisible();
    await expect.element(page.getByText(copy.place("28 Feb 2027, 18:30"))).toBeVisible();
    await expect.element(page.getByText(copy.bedLine)).toBeVisible();
    expect(page.getByRole("button", { name: copy.decide.approved }).all()).toHaveLength(2);
    await expect.element(page.getByText("Step-free access, please.")).toBeVisible();
  });

  it("lists the big events to come, each leading to its page, with where they stand for it", async () => {
    await render(
      <PlaceReview
        organisation={PAUSEAI_UK_ORGANISATION}
        nightsForm
        conference={{ id: 1, slug: "pausecon-2027" }}
        review={exampleReview}
        decide={decide}
      />,
    );
    const big = page.getByRole("list", { name: copy.bigEventsTitle });
    await expect
      .element(big.getByRole("link", { name: "March Against AI Extinction" }))
      .toHaveAttribute("href", staffHref.event("evt-march"));
    await expect.element(big.getByText("10 Apr 2027, 13:00")).toBeVisible();
    await expect.element(big.getByText(eventsCopy.event.statuses.approved)).toBeVisible();
  });

  it("shows someone waiting for a bed alone, with its buttons and no place", async () => {
    await render(
      <PlaceReview
        organisation={PAUSEAI_UK_ORGANISATION}
        nightsForm
        conference={{ id: 1, slug: "pausecon-2027" }}
        review={{ ...exampleReview, person: tom, position: 3 }}
        decide={decide}
      />,
    );
    await expect.element(page.getByText(copy.bedLine)).toBeVisible();
    expect(page.getByText(copy.place("28 Feb 2027, 18:30")).query()).toBeNull();
    expect(page.getByRole("button", { name: copy.decide.approved }).all()).toHaveLength(1);
    // With no big events to come, there's no card of them.
    expect(page.getByText(copy.bigEventsTitle).query()).toBeNull();
  });

  it("shows someone who registered on Luma alone, new to us and no supporter yet, alone in the queue with no arrows", async () => {
    await render(
      <PlaceReview
        organisation={PAUSEAI_UK_ORGANISATION}
        nightsForm
        conference={{ id: 1, slug: "pausecon-2027" }}
        review={{ queue: [priya], person: priya, position: 1, previous: null, next: null }}
        decide={decide}
      />,
    );
    await expect.element(page.getByRole("heading", { level: 1, name: "Priya Patel" })).toBeVisible();
    expect(page.getByRole("heading", { level: 1 }).getByRole("link").query()).toBeNull();
    await expect.element(page.getByText(copy.onLumaOnly)).toBeVisible();
    // She isn't registered for the march.
    await expect
      .element(page.getByRole("list", { name: copy.bigEventsTitle }).getByText(copy.notRegistered))
      .toBeVisible();
    expect(page.getByRole("link", { name: copy.next("Priya Patel") }).query()).toBeNull();
    // Nothing done with us: no facts but when they applied.
    expect(fact(copy.events)).toBeUndefined();
    expect(fact(copy.member)).toBeUndefined();
    expect(fact(supportersCopy.supporters.detail.active)).toBeUndefined();
  });

  it("says the form asked nothing more of someone whose answers are all ones everyone gives", async () => {
    await render(
      <PlaceReview
        organisation={PAUSEAI_UK_ORGANISATION}
        nightsForm
        conference={{ id: 1, slug: "pausecon-2027" }}
        review={{ ...exampleReview, person: { ...jane, answers: [], firstSource: null } }}
        decide={decide}
      />,
    );
    await expect.element(page.getByText(copy.noAnswers)).toBeVisible();
    expect(page.getByText(copy.onLumaOnly).query()).toBeNull();
  });

  it("sends Approve and Decline for a place, each its own form, with the place's guest and event, then says what was decided", async () => {
    const sent = vi.fn<(form: FormData) => Promise<{ ok: true }>>(async () => ({ ok: true }));
    await render(
      <PlaceReview
        organisation={PAUSEAI_UK_ORGANISATION}
        nightsForm
        conference={{ id: 1, slug: "pausecon-2027" }}
        review={exampleReview}
        decide={{ place: sent, bed: done }}
      />,
    );
    expect(page.getByRole("status").query()).toBeNull();
    await page.getByRole("button", { name: copy.decide.declined }).first().click();
    await expect.poll(() => sent.mock.calls.length).toBe(1);
    expect(Object.fromEntries(sent.mock.calls[0][0])).toEqual({
      slug: "pausecon-2027",
      guest: "gst-jane",
      event: "evt-panel",
      decision: "declined",
    });
    await expect.element(page.getByText(copy.decided.place.declined("Jane Smith"))).toBeVisible();
  });

  it("sends Approve for a bed with its sign-up, then says we've emailed them", async () => {
    const sent = vi.fn<(form: FormData) => Promise<{ ok: true }>>(async () => ({ ok: true }));
    await render(
      <PlaceReview
        organisation={PAUSEAI_UK_ORGANISATION}
        nightsForm
        conference={{ id: 1, slug: "pausecon-2027" }}
        review={exampleReview}
        decide={{ place: done, bed: sent }}
      />,
    );
    await page.getByRole("button", { name: copy.decide.approved }).nth(1).click();
    await expect.poll(() => sent.mock.calls.length).toBe(1);
    expect(Object.fromEntries(sent.mock.calls[0][0])).toEqual({
      slug: "pausecon-2027",
      signup: "1",
      decision: "approved",
    });
    await expect.element(page.getByText(copy.decided.bed.approved("Jane Smith"))).toBeVisible();
  });

  it("says a bed someone else decided since the page loaded at the page's top, in a bed's words", async () => {
    await render(
      <RefusalPlace>
        <PlaceReview
          organisation={PAUSEAI_UK_ORGANISATION}
          nightsForm
          conference={{ id: 1, slug: "pausecon-2027" }}
          review={exampleReview}
          decide={{ place: done, bed: async () => refused("gone") }}
        />
      </RefusalPlace>,
    );
    await page.getByRole("button", { name: copy.decide.declined }).nth(1).click();
    await expect.element(page.getByText(copy.bedGone)).toBeVisible();
    expect(page.getByText(copy.decided.bed.declined("Jane Smith")).query()).toBeNull();
  });

  it("says when nobody is waiting", async () => {
    await render(
      <PlaceReview
        organisation={PAUSEAI_UK_ORGANISATION}
        nightsForm
        conference={{ id: 1, slug: "pausecon-2027" }}
        review={{ queue: [], person: null, position: 1, previous: null, next: null }}
        decide={decide}
      />,
    );
    await expect.element(page.getByText(copy.none)).toBeVisible();
    expect(page.getByRole("navigation", { name: copy.queue }).query()).toBeNull();
  });

  it("says a conference with no nights form can't approve accommodation, its Approve unpressable and Decline as ever", async () => {
    await render(
      <PlaceReview
        organisation={PAUSEAI_UK_ORGANISATION}
        nightsForm={false}
        conference={{ id: 1, slug: "pausecon-2027" }}
        review={{ ...exampleReview, person: tom }}
        decide={decide}
      />,
    );
    await expect.element(page.getByText(copy.noForm)).toBeVisible();
    expect(page.getByText(copy.bedLine).query()).toBeNull();
    await expect.element(page.getByRole("button", { name: copy.decide.approved })).toBeDisabled();
    await expect.element(page.getByRole("button", { name: copy.decide.declined })).toBeEnabled();
  });

  it("says why Approve was refused for a conference with no nights form, where it's pressed", async () => {
    await render(
      <PlaceReview
        organisation={PAUSEAI_UK_ORGANISATION}
        nightsForm
        conference={{ id: 1, slug: "pausecon-2027" }}
        review={{ ...exampleReview, person: tom }}
        decide={{ place: done, bed: async () => refused("no-form") }}
      />,
    );
    await page.getByRole("button", { name: copy.decide.approved }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.noForm);
  });
});
