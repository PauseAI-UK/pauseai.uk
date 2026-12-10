import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import type { PauseConSignupResult } from "@/lib/conferences/pausecon-uk-2027";
import { PAUSECON_URL } from "@/lib/content/pauseai-uk/donate";
import { pauseConSignupCopy as copy } from "@/lib/content/pauseai-uk/pausecon-signup";
import MarchSignupFrame from "../../../../_components/MarchSignupFrame";
import PauseConSignUp from "./PauseConSignUp";
import SignUpDone from "./SignUpDone";

const { openInNewWindow } = vi.hoisted(() => ({ openInNewWindow: vi.fn() }));
vi.mock("@/lib/navigate.client", () => ({ openInNewWindow }));

const page_ = (answer: PauseConSignupResult) =>
  render(
    <MarchSignupFrame>
      <PauseConSignUp open bedsOpen signUp={async () => answer} />
    </MarchSignupFrame>,
  );

const send = () => page.getByRole("button", { name: copy.submit }).click();

/** The lobby taken, as the route answers it. */
const LOBBY_TAKEN: PauseConSignupResult = {
  ok: true,
  days: [{ day: "lobby", status: "registered", url: "https://luma.com/lobby" }],
  bed: false,
  waiting: false,
  march: false,
};

/**
 * Ticks the lobby, gives a name and email, and answers whether they live in the UK with `uk`, giving a postcode and
 * address for Yes.
 */
async function fillInLobby(uk: string) {
  const { name, when, times, what } = copy.events.day.lobby;
  await page
    .getByRole("group", { name: when })
    .getByRole("switch", { name: `${name} ${times} · ${what}` })
    .click();
  await page.getByLabelText(copy.about.name).fill("Ali Khan");
  await page.getByLabelText(copy.about.email).fill("ali@example.com");
  await page.getByRole("radiogroup", { name: copy.lobby.uk }).getByRole("radio", { name: uk }).click();
  if (uk !== copy.events.yes) return;
  await page.getByLabelText(copy.lobby.postcode).fill("SW1A 1AA");
  await page.getByLabelText(copy.lobby.address).fill("1 High Street");
}

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe("PauseConSignUp", () => {
  it("has the form under a link back to the conference's page, for more about it", async () => {
    await page_({ ok: false, reason: "already" });
    await expect.element(page.getByRole("heading", { level: 1, name: copy.title })).toBeVisible();
    await expect.element(page.getByRole("link", { name: copy.back })).toHaveAttribute("href", "/pausecon-uk-2027");
    await expect.element(page.getByText(copy.closes, { exact: false })).toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.submit })).toBeVisible();
  });

  it("says only that sign-ups aren't open before the conference is set up", async () => {
    // With nothing given to send the form, it's the site's own route, which a page that isn't open never calls.
    await render(<PauseConSignUp open={false} bedsOpen />);
    await expect.element(page.getByText(copy.notOpen)).toBeVisible();
    expect(page.getByRole("button", { name: copy.submit }).query()).toBeNull();
  });

  it("puts what became of each day in the form's place once it's sent, and moves there", async () => {
    await page_({
      ok: true,
      days: [
        { day: "saturday", status: "registered", url: "https://luma.com/saturday" },
        { day: "panel", status: "pending", url: "https://luma.com/panel" },
        { day: "monday", status: "retrying", url: "https://luma.com/monday" },
        { day: "lobby", status: "not-registered", url: "https://luma.com/lobby" },
      ],
      bed: true,
      waiting: true,
      march: true,
    });
    await send();
    await expect.element(page.getByRole("heading", { name: copy.done.title })).toBeVisible();
    expect(page.getByRole("button", { name: copy.submit }).query()).toBeNull();
    // The page's heading, which asks them to sign up, has gone, and when sign-ups close with it.
    expect(page.getByRole("heading", { name: copy.title }).query()).toBeNull();
    expect(page.getByText(copy.closes).query()).toBeNull();
    // A row for each event, with what became of it at its end, under its date, then the march they signed up for.
    const lines = page.getByRole("listitem").all();
    expect(lines.map((line) => line.element().textContent)).toEqual([
      `Training and Canvassing10am to 5pm${copy.done.status.registered}`,
      `Special Guest Panel7pm to 9pm${copy.done.status.pending}`,
      `Talks and Poster Competition10am to 5pm${copy.done.status.retrying}`,
      `Parliament Lobby11am to 5pm${copy.done.status["not-registered"]}${copy.done.onLuma}`,
      `March Against AI Extinction12pm to 3pm${copy.done.status.registered}`,
    ]);
    expect(page.getByRole("group", { name: "Saturday 10 April" }).element().textContent).toMatch(/^Sat10Apr/);
    expect(page.getByRole("group", { name: "Sunday 28 February" }).element().textContent).toMatch(/^Sun28Feb/);
    // Under them, what each of the four means, once.
    for (const note of Object.values(copy.done.day)) await expect.element(page.getByText(note)).toBeVisible();
    // Only the day Luma declined links to its page there: the site tries again for the one Luma failed.
    const onLuma = page.getByRole("link", { name: copy.done.onLuma }).all();
    expect(onLuma).toHaveLength(1);
    await expect.element(onLuma[0]).toHaveAttribute("href", "https://luma.com/lobby");
    await expect.element(page.getByText(copy.done.bed)).toBeVisible();
    // The bed asked for has a card of its own, under its own heading.
    await expect.element(page.getByRole("heading", { name: copy.done.bedTitle })).toBeVisible();
    // Focus is on what took the form's place, for a screen reader to read from.
    await expect.poll(() => document.activeElement?.textContent).toContain(copy.done.title);
    // The bed's card ends with a suggested donation, whose button opens Stripe's page in a new window.
    await page.getByRole("button", { name: copy.done.donate }).click();
    expect(openInNewWindow).toHaveBeenCalledWith(PAUSECON_URL);
  });

  it("says Luma has emailed a confirmation when only the march is registered", async () => {
    await render(
      <SignUpDone
        result={{
          ok: true,
          days: [{ day: "panel", status: "pending", url: "https://luma.com/panel" }],
          bed: false,
          waiting: true,
          march: true,
        }}
      />,
    );
    await expect.element(page.getByText(copy.done.day.registered)).toBeVisible();
    await expect.element(page.getByText(copy.done.day.pending)).toBeVisible();
  });

  it("has no card for a bed for someone who asked for none", async () => {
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
          march: false,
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
    expect(page.getByRole("link", { name: copy.done.onLuma }).query()).toBeNull();
  });

  it("asks a constituent to write to their MP, the lobby's campaign filled in with what they gave", async () => {
    await render(
      <MarchSignupFrame>
        <PauseConSignUp open bedsOpen lobbyCampaign="/campaigns/meet-your-mp" signUp={async () => LOBBY_TAKEN} />
      </MarchSignupFrame>,
    );
    await fillInLobby(copy.events.yes);
    await send();
    await expect.element(page.getByRole("heading", { name: copy.done.write.title })).toBeVisible();
    await expect.element(page.getByText(copy.done.write.body)).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: copy.done.write.button }))
      .toHaveAttribute(
        "href",
        "/campaigns/meet-your-mp#name=Ali+Khan&address=1+High+Street&postcode=SW1A+1AA&email=ali%40example.com",
      );
  });

  it("doesn't ask someone who lives outside the UK to write, having no MP to meet", async () => {
    await render(
      <MarchSignupFrame>
        <PauseConSignUp open bedsOpen lobbyCampaign="/campaigns/meet-your-mp" signUp={async () => LOBBY_TAKEN} />
      </MarchSignupFrame>,
    );
    await fillInLobby(copy.events.no);
    await send();
    await expect.element(page.getByRole("heading", { name: copy.done.title })).toBeVisible();
    expect(page.getByRole("heading", { name: copy.done.write.title }).query()).toBeNull();
  });

  it("has no card to write for a constituent before the lobby's campaign is made", async () => {
    await page_(LOBBY_TAKEN);
    await fillInLobby(copy.events.yes);
    await send();
    await expect.element(page.getByRole("heading", { name: copy.done.title })).toBeVisible();
    expect(page.getByRole("heading", { name: copy.done.write.title }).query()).toBeNull();
  });

  it("jumps to what took the form's place, as a new page would open, without a glide", async () => {
    const scrolled = vi.spyOn(Element.prototype, "scrollIntoView");
    await page_({ ok: false, reason: "already" });
    await send();
    await expect.poll(() => scrolled.mock.calls).toEqual([[{ block: "start", behavior: "instant" }]]);
  });

  it("tells someone whose email has signed up already how to change it", async () => {
    await page_({ ok: false, reason: "already" });
    await send();
    await expect.element(page.getByRole("heading", { name: copy.already.title })).toBeVisible();
    await expect.element(page.getByRole("heading", { name: copy.title })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: copy.already.email }))
      .toHaveAttribute("href", `mailto:${copy.already.email}`);
    expect(page.getByRole("button", { name: copy.submit }).query()).toBeNull();
  });
});
