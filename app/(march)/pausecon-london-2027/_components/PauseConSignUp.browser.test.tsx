import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import type { PauseConSignupResult } from "@/lib/conferences/pausecon-london-2027";
import { ONE_OFF_URL } from "@/lib/content/donate";
import { pauseConSignupCopy as copy } from "@/lib/content/pausecon-signup";
import MarchSignupFrame from "../../_components/MarchSignupFrame";
import PauseConSignUp from "./PauseConSignUp";
import SignUpDone from "./SignUpDone";

const page_ = (answer: PauseConSignupResult) =>
  render(
    <MarchSignupFrame>
      <PauseConSignUp open signUp={async () => answer} />
    </MarchSignupFrame>,
  );

const send = () => page.getByRole("button", { name: copy.submit }).click();

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe("PauseConSignUp", () => {
  it("has the form under a link back to the conference's page, for more about it", async () => {
    await page_({ ok: false, reason: "already" });
    await expect.element(page.getByRole("heading", { level: 1, name: copy.title })).toBeVisible();
    await expect.element(page.getByRole("link", { name: copy.back })).toHaveAttribute("href", "/pausecon-london-2027");
    await expect.element(page.getByText(copy.closes, { exact: false })).toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.submit })).toBeVisible();
  });

  it("says only that sign-ups aren't open before the conference is set up", async () => {
    // With nothing given to send the form, it's the site's own route, which a page that isn't open never calls.
    await render(<PauseConSignUp open={false} />);
    await expect.element(page.getByText(copy.notOpen)).toBeVisible();
    expect(page.getByRole("button", { name: copy.submit }).query()).toBeNull();
  });

  it("puts what became of each day in the form's place once it's sent, and moves there", async () => {
    await page_({
      ok: true,
      days: [
        { day: "saturday", status: "registered", url: "https://luma.com/saturday" },
        { day: "panel", status: "pending", url: "https://luma.com/panel" },
        { day: "lobby", status: "not-registered", url: "https://luma.com/lobby" },
      ],
      bed: true,
      waiting: true,
    });
    await send();
    await expect.element(page.getByRole("heading", { name: copy.done.title })).toBeVisible();
    expect(page.getByRole("button", { name: copy.submit }).query()).toBeNull();
    // A row for each event, with what became of it at its end, under its date.
    const lines = page.getByRole("listitem").all();
    expect(lines.map((line) => line.element().textContent)).toEqual([
      `Training and canvassing10am to 5pm${copy.done.status.registered}`,
      `Headline panel6:30pm to 8:30pm${copy.done.status.pending}`,
      `Lobby of Parliament11am to 5pm${copy.done.status["not-registered"]}${copy.done.onLuma}`,
    ]);
    expect(page.getByRole("group", { name: "Sunday 28 February" }).element().textContent).toMatch(/^Sun28Feb/);
    // Under them, what each of the three means, once.
    for (const note of Object.values(copy.done.day)) await expect.element(page.getByText(note)).toBeVisible();
    // Only the day Luma didn't take links to its page there.
    const onLuma = page.getByRole("link", { name: copy.done.onLuma }).all();
    expect(onLuma).toHaveLength(1);
    await expect.element(onLuma[0]).toHaveAttribute("href", "https://luma.com/lobby");
    await expect.element(page.getByText(copy.done.bed)).toBeVisible();
    await expect.element(page.getByRole("link", { name: copy.done.donate })).toHaveAttribute("href", ONE_OFF_URL);
    await expect.element(page.getByText(copy.done.emailed)).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: copy.done.back }))
      .toHaveAttribute("href", "/pausecon-london-2027");
    // Focus is on what took the form's place, for a screen reader to read from.
    await expect.poll(() => document.activeElement?.textContent).toContain(copy.done.title);
  });

  it("says nothing of a bed or an email to someone who asked for nothing staff decide", async () => {
    await render(
      <SignUpDone
        result={{
          ok: true,
          days: [
            { day: "sunday", status: "registered", url: "https://luma.com/sunday" },
            { day: "panel", status: "registered", url: "https://luma.com/panel" },
          ],
          bed: false,
          waiting: false,
        }}
      />,
    );
    // Sunday's two share its date, and what registering means is said once for both.
    expect(page.getByRole("group").all()).toHaveLength(1);
    expect(page.getByRole("listitem").all()).toHaveLength(2);
    expect(page.getByText(copy.done.day.registered).all()).toHaveLength(1);
    expect(page.getByText(copy.done.day.pending).query()).toBeNull();
    expect(page.getByText(copy.done.day["not-registered"]).query()).toBeNull();
    expect(page.getByText(copy.done.bed).query()).toBeNull();
    expect(page.getByText(copy.done.emailed).query()).toBeNull();
    expect(page.getByRole("link", { name: copy.done.onLuma }).query()).toBeNull();
  });

  it("scrolls to what took the form's place smoothly, or at once with reduced motion", async () => {
    const scrolled = vi.spyOn(Element.prototype, "scrollIntoView");
    const first = await page_({ ok: false, reason: "already" });
    await send();
    await expect.poll(() => scrolled.mock.calls).toEqual([[{ block: "start", behavior: "smooth" }]]);
    await first.unmount();

    const real = window.matchMedia.bind(window);
    vi.spyOn(window, "matchMedia").mockImplementation((query) =>
      query === "(prefers-reduced-motion: reduce)"
        ? ({ ...real(query), matches: true } as MediaQueryList)
        : real(query),
    );
    await page_({ ok: false, reason: "already" });
    await send();
    await expect.poll(() => scrolled.mock.calls.at(-1)).toEqual([{ block: "start", behavior: "instant" }]);
  });

  it("tells someone whose email has signed up already how to change it", async () => {
    await page_({ ok: false, reason: "already" });
    await send();
    await expect.element(page.getByRole("heading", { name: copy.already.title })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: copy.already.email }))
      .toHaveAttribute("href", `mailto:${copy.already.email}`);
    expect(page.getByRole("button", { name: copy.submit }).query()).toBeNull();
  });
});
