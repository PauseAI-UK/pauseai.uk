import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import type { KeyView } from "@/lib/keys/checks.server";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { keysCopy } from "./copy";
import KeyCard from "./KeyCard";
import { KeyCardExample, PasteKeyExample } from "./KeyCard.gallery.client";
import PasteKey, { type PasteKeyAction } from "./PasteKey";

const PASTED = { from: "pasted", by: "jo@pauseai.uk", at: new Date("2026-12-09T14:30:00Z") } as const;

/** Luma's card, with its API key as `luma` says and no webhook secret. */
async function card(luma: Omit<KeyView, "service">) {
  await render(
    <KeyCardExample
      views={[
        { service: "luma", ...luma },
        { service: "luma-webhook", source: { from: "none" } },
      ]}
    />,
  );
}

describe("KeyCard", () => {
  it("names the calendar Luma gives the key, linked, who pasted it, and what the keys are for", async () => {
    await card({
      source: PASTED,
      check: {
        works: true,
        said: "AI Treaty Now",
        link: "https://luma.com/aitreaty.now",
      },
    });
    await expect.element(page.getByRole("heading", { name: new RegExp(`${keysCopy.outside.luma}$`) })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "AI Treaty Now" }))
      .toHaveAttribute("href", "https://luma.com/aitreaty.now");
    await expect
      .element(page.getByRole("link", { name: keysCopy.usedBy.luma.job }))
      .toHaveAttribute("href", "/staff/admin/scheduled-jobs/luma");
    await expect.element(page.getByText("Pasted by jo@pauseai.uk, 9 Dec 2026, 14:30")).toBeVisible();
    await expect.element(page.getByText(keysCopy.source.none)).toBeVisible();
    await expect.element(page.getByRole("button", { name: keysCopy.paste.replace })).toBeVisible();
    await expect.element(page.getByRole("button", { name: keysCopy.paste.paste })).toBeVisible();
  });

  it("says a key comes from Netlify till one is pasted, and that there's no key", async () => {
    await card({
      source: { from: "environment" },
      check: {
        works: true,
        said: "PauseAI UK",
        link: "https://luma.com/pauseai",
      },
    });
    await expect.element(page.getByText(keysCopy.source.environment("LUMA_API_KEY"))).toBeVisible();
    await card({ source: { from: "none" } });
    await expect.element(page.getByText(keysCopy.stands.none)).toBeVisible();
  });

  it("says how Luma failed: refusing the key, too busy, or anything else", async () => {
    await card({ source: PASTED, check: { works: false, kind: "unauthorised" } });
    await expect.element(page.getByText(keysCopy.stands.unauthorised)).toBeVisible();
    await card({ source: PASTED, check: { works: false, kind: "rate-limited" } });
    await expect.element(page.getByText(keysCopy.stands["rate-limited"])).toBeVisible();
    await card({ source: PASTED, check: { works: false, kind: "timeout" } });
    await expect.element(page.getByText(keysCopy.stands.other)).toBeVisible();
  });

  it("draws on its own, as the page has it", async () => {
    await render(
      <KeyCard
        outside="luma"
        views={[{ service: "luma", source: { from: "none" } }]}
        organisation={PAUSEAI_UK_ORGANISATION}
        paste={async () => ({ ok: true })}
      />,
    );
    await expect.element(page.getByText(keysCopy.stands.none)).toBeVisible();
  });
});

describe("KeyCard's help", () => {
  it("opens how to get each key beside its name, the webhook's with the address to send to", async () => {
    await card({ source: { from: "none" } });
    await page.getByRole("button", { name: keysCopy.help.keys["luma-webhook"].name }).click();
    // The step and the address are one item of the list, so the step is part of its words.
    await expect.element(page.getByText(keysCopy.help.keys["luma-webhook"].step, { exact: false })).toBeVisible();
    await expect.element(page.getByText("https://pauseai.uk/api/luma/webhook")).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: keysCopy.help.find.link }).first())
      .toHaveAttribute("href", "https://luma.com/home/calendars");
    await page.getByRole("button", { name: keysCopy.help.keys.luma.name }).click();
    await expect.element(page.getByText(keysCopy.help.keys.luma.step)).toBeVisible();
  });
});

describe("PasteKey", () => {
  it("opens a bubble on the box, which takes the focus, sends the key and closes once it's saved", async () => {
    const paste = vi.fn<PasteKeyAction>(async () => ({ ok: true }));
    await render(<PasteKey service="luma" replacing={false} paste={paste} />);
    await page.getByRole("button", { name: keysCopy.paste.paste }).click();
    const box = page.getByLabelText(keysCopy.paste.label);
    await expect.element(box).toHaveFocus();
    await box.fill("the-key");
    await page.getByRole("button", { name: keysCopy.paste.save }).click();
    await vi.waitFor(() => expect(paste).toHaveBeenCalledOnce());
    expect(Object.fromEntries(paste.mock.calls[0][0])).toEqual({ service: "luma", key: "the-key" });
    await expect.element(box).not.toBeVisible();
  });

  it("says to paste a key first, keeping the bubble open, in its example", async () => {
    await render(<PasteKeyExample replacing />);
    await page.getByRole("button", { name: keysCopy.paste.replace }).click();
    await page.getByRole("button", { name: keysCopy.paste.save }).click();
    await expect
      .element(page.getByRole("list", { name: "Event log" }).getByRole("listitem"))
      .toHaveTextContent('paste({"service":"luma","key":""})');
  });

  it("says a key left blank wasn't taken", async () => {
    await render(<PasteKey service="luma" replacing paste={async () => ({ ok: false, reason: "blank" })} />);
    await page.getByRole("button", { name: keysCopy.paste.replace }).click();
    await page.getByRole("button", { name: keysCopy.paste.save }).click();
    await expect.element(page.getByText(keysCopy.refused.blank)).toBeVisible();
  });
});
