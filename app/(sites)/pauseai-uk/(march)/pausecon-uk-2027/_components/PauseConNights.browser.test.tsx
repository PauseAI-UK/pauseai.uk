import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { offeredNights, type NightsOpened, type NightsResult } from "@/lib/conferences/pausecon-nights";
import { pauseConNightsCopy as copy } from "@/lib/content/pauseai-uk/pausecon-nights";
import { takeReported } from "@/tests/browser/reported";
import MarchSignupFrame from "../../../../_components/MarchSignupFrame";
import PauseConNights from "./PauseConNights";
import { PAUSECON_URL } from "@/lib/content/pauseai-uk/donate";

const { openInNewWindow } = vi.hoisted(() => ({ openInNewWindow: vi.fn() }));
vi.mock("@/lib/navigate.client", () => ({ openInNewWindow }));

const OPENED: NightsOpened = {
  offered: offeredNights(["2027-02-26", "2027-02-27", "2027-03-02"], PAUSEAI_UK_ORGANISATION),
};

/** The page for Jane's link, `opened` as given, sending to `send`. */
const show = (send: (input: unknown) => Promise<NightsResult>, opened: NightsOpened = OPENED) =>
  render(
    <MarchSignupFrame>
      <PauseConNights token="tok" opened={opened} send={send} />
    </MarchSignupFrame>,
  );

const submit = () => page.getByRole("button", { name: copy.submit }).click();

afterEach(() => vi.restoreAllMocks());

describe("PauseConNights", () => {
  it("greets them by name over the form, each night offered a box, the first and last with their notes, and the note on donating", async () => {
    await show(async () => ({ ok: true }));
    await expect.element(page.getByRole("heading", { level: 1, name: copy.title })).toBeVisible();
    await expect.element(page.getByRole("checkbox", { name: `Friday 26 February ${copy.nights.first}` })).toBeVisible();
    await expect.element(page.getByRole("checkbox", { name: "Saturday 27 February" })).toBeVisible();
    await expect.element(page.getByRole("checkbox", { name: `Tuesday 2 March ${copy.nights.last}` })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: copy.confirm.email }))
      .toHaveAttribute("href", `mailto:${copy.confirm.email}`);
    // The note's button opens Stripe's page in a new window, without sending the form.
    await page.getByRole("button", { name: copy.donate.button }).click();
    expect(openInNewWindow).toHaveBeenCalledWith(PAUSECON_URL);
  });

  it("sends the answers with the link's token, the nights in order, then thanks them in the form's place", async () => {
    const send = vi.fn(async (): Promise<NightsResult> => ({ ok: true }));
    await show(send);
    await page.getByRole("textbox", { name: copy.emergency.label }).fill("Sam Smith, 07700 900456");
    await page.getByRole("checkbox", { name: /^Tuesday/ }).click();
    await page.getByRole("checkbox", { name: /^Friday/ }).click();
    await page.getByRole("checkbox", { name: /^Saturday/ }).click();
    // Unticked again.
    await page.getByRole("checkbox", { name: /^Saturday/ }).click();
    await page.getByRole("textbox", { name: /^Is there anyone/ }).fill("Ali Khan");
    await page.getByRole("textbox", { name: /^Do you have any accessibility/ }).fill("A ground floor room.");
    await page.getByRole("checkbox", { name: copy.confirm.label }).click();
    await submit();
    await expect.element(page.getByRole("heading", { name: copy.done })).toBeVisible();
    expect(send).toHaveBeenCalledWith({
      token: "tok",
      nights: ["2027-02-26", "2027-03-02"],
      emergency: "Sam Smith, 07700 900456",
      together: "Ali Khan",
      access: "A ground floor room.",
      confirm: true,
    });
    expect(page.getByRole("button", { name: copy.submit }).query()).toBeNull();
  });

  it("says what's wrong under each answer it can't take, and above the button", async () => {
    await show(async () => ({
      ok: false,
      reason: "invalid",
      fields: { emergency: "check", nights: "missing", together: "long", access: "long", confirm: "missing" },
    }));
    await submit();
    await expect.element(page.getByText(copy.errors.fix)).toBeVisible();
    await expect.element(page.getByText(copy.errors.nights)).toBeVisible();
    await expect.element(page.getByText(copy.errors.confirm)).toBeVisible();
    // The emergency contact, who they'd stay with and their access needs are each too long.
    expect(page.getByText(copy.errors.access).all()).toHaveLength(3);
    await expect
      .element(page.getByRole("textbox", { name: copy.emergency.label }))
      .toHaveAttribute("aria-invalid", "true");
  });

  it("says when the answers couldn't be sent at all, keeping the form", async () => {
    await show(async () => {
      throw new Error("offline");
    });
    await submit();
    await expect.element(page.getByText(copy.errors.failed)).toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.submit })).toBeVisible();
    // The site is told of what the browser threw.
    expect(takeReported()).toHaveLength(1);
  });

  it("says to email us once they've sent their nights, whether found on opening or on sending", async () => {
    await show(async () => ({ ok: false, reason: "sent" }));
    await submit();
    await expect.element(page.getByRole("heading", { name: copy.sent.title })).toBeVisible();
    await expect.element(page.getByText(copy.sent.body, { exact: false })).toBeVisible();
    await render(<PauseConNights token="tok" opened="sent" />);
    await expect.element(page.getByRole("heading", { name: copy.sent.title }).last()).toBeVisible();
  });

  it("says to check a link that's no one's, whether found on opening or on sending", async () => {
    await show(async () => ({ ok: false, reason: "gone" }));
    await submit();
    await expect.element(page.getByRole("heading", { name: copy.broken.title })).toBeVisible();
    await render(<PauseConNights token="tok" opened="broken" />);
    expect(page.getByRole("heading", { name: copy.broken.title }).all()).toHaveLength(2);
    expect(page.getByRole("button", { name: copy.submit }).query()).toBeNull();
  });
});
