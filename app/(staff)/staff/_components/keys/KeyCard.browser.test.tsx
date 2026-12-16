import { unmarked } from "@/components/ui/Marked";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import type { KeyView, SetupLine } from "@/lib/keys/checks.server";
import { PAUSEAI_UK_ORGANISATION, TREATY_ORGANISATION } from "@/lib/organisations";
import { keysCopy } from "./copy";
import KeyCard from "./KeyCard";
import { KeyCardExample, PasteKeyExample } from "./KeyCard.gallery.client";
import PasteKey, { type PasteKeyAction } from "./PasteKey";

const PASTED = { from: "pasted", by: "jo@pauseai.uk", at: new Date("2026-12-09T14:30:00Z") } as const;

/** Luma's card, with its API key as `luma` says and no webhook secret. */
async function card(luma: Omit<KeyView, "service">) {
  await render(
    <KeyCardExample
      card={{
        outside: "luma",
        views: [
          { service: "luma", ...luma },
          { service: "luma-webhook", source: { from: "none" } },
        ],
        setup: [],
        made: [],
      }}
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
    await expect
      .element(page.getByRole("heading", { name: new RegExp(`${keysCopy.outside.luma.name}$`) }))
      .toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "AI Treaty Now" }))
      .toHaveAttribute("href", "https://luma.com/aitreaty.now");
    await expect
      .element(page.getByRole("link", { name: keysCopy.outside.luma.usedBy.job }))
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
    await expect.element(page.getByText(keysCopy.outside.luma.stands.none)).toBeVisible();
  });

  it("says how Luma failed: refusing the key, too busy, or anything else", async () => {
    await card({ source: PASTED, check: { works: false, kind: "unauthorised" } });
    await expect.element(page.getByText(keysCopy.outside.luma.stands.unauthorised)).toBeVisible();
    await card({ source: PASTED, check: { works: false, kind: "rate-limited" } });
    await expect.element(page.getByText(keysCopy.outside.luma.stands["rate-limited"])).toBeVisible();
    await card({ source: PASTED, check: { works: false, kind: "timeout" } });
    await expect.element(page.getByText(keysCopy.outside.luma.stands.other)).toBeVisible();
  });

  it("draws on its own, as the page has it", async () => {
    await render(
      <KeyCard
        card={{ outside: "luma", views: [{ service: "luma", source: { from: "none" } }], setup: [], made: [] }}
        organisation={PAUSEAI_UK_ORGANISATION}
        paste={async () => ({ ok: true })}
      />,
    );
    await expect.element(page.getByText(keysCopy.outside.luma.stands.none)).toBeVisible();
  });
});

describe("KeyCard's help", () => {
  it("opens how to get each key beside its name, the webhook's with the address to send to", async () => {
    await card({ source: { from: "none" } });
    await page.getByRole("button", { name: keysCopy.help.keys["luma-webhook"].name }).click();
    // The step and the address are one item of the list, so the step is part of its words.
    await expect
      .element(page.getByText(unmarked(keysCopy.help.keys["luma-webhook"].steps[0]), { exact: false }))
      .toBeVisible();
    await expect.element(page.getByText("https://pauseai.uk/api/luma/webhook")).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: keysCopy.outside.luma.find.link }).first())
      .toHaveAttribute("href", "https://luma.com/home/calendars");
    await page.getByRole("button", { name: keysCopy.help.keys.luma.name }).click();
    await expect.element(page.getByText(unmarked(keysCopy.help.keys.luma.steps[0]))).toBeVisible();
  });
});

describe("Postmark's card", () => {
  it("says in one line that a server is set up as the site needs, where every part is", async () => {
    await postmark([
      { check: "outbound", problem: null, records: [] },
      { check: "broadcast-webhook", problem: null, records: [] },
    ]);
    await expect.element(page.getByText(keysCopy.setup.allSet)).toBeVisible();
  });

  const MADE = "postmark:made-password";

  /** Postmark's card at AI Treaty Now, its token pasted and its setup as `setup` says. */
  async function postmark(setup: SetupLine[]) {
    await render(
      <KeyCardExample
        organisation={TREATY_ORGANISATION}
        card={{
          outside: "postmark",
          views: [
            {
              service: "postmark",
              source: PASTED,
              check: { works: true, said: "aitreaty.now website", link: "https://pm/2" },
            },
            { service: "postmark-webhook", source: PASTED },
          ],
          setup,
          made: [{ service: "postmark-webhook", key: MADE }],
        }}
      />,
    );
  }

  it("names the server, and says what of its setup is wrong, alone, with the records a webhook doesn't send", async () => {
    const { lines } = keysCopy.setup;
    await postmark([
      { check: "outbound", problem: null, records: [] },
      { check: "unsubscribes", problem: "not-custom", records: [] },
      { check: "outbound-webhook", problem: "records", records: ["SpamComplaint", "Delivery", "Other"] },
      { check: "broadcast-webhook", problem: "records", records: ["Delivery"] },
    ]);
    await expect
      .element(page.getByRole("link", { name: "aitreaty.now website" }))
      .toHaveAttribute("href", "https://pm/2");
    await expect.element(page.getByText(unmarked(lines.outbound.none))).not.toBeInTheDocument();
    await expect.element(page.getByText(keysCopy.setup.allSet)).not.toBeInTheDocument();
    await expect.element(page.getByText(unmarked(lines.unsubscribes["not-custom"]))).toBeVisible();
    await expect
      .element(
        page.getByText(`${lines["outbound-webhook"].records} Spam Complaint, Delivery and Other`, { exact: false }),
      )
      .toBeVisible();
    await expect
      .element(page.getByText(`${lines["broadcast-webhook"].records} Delivery`, { exact: false }))
      .toBeVisible();
    // No job uses Postmark's keys alone, so there's no link to one.
    await expect.element(page.getByText(keysCopy.outside.postmark.usedBy.before, { exact: false })).toBeVisible();
    await expect.element(page.getByRole("link", { name: keysCopy.outside.luma.usedBy.job })).not.toBeInTheDocument();
  });

  it("says the site made the webhook's password, with buttons to copy it and the webhook's URL in place of pasting one", async () => {
    await postmark([]);
    await expect
      .element(page.getByText(keysCopy.source.made("jo@pauseai.uk", "Dec 9, 2026, 6:30 AM PT")))
      .toBeVisible();
    // The server token's alone.
    await expect.element(page.getByRole("button", { name: keysCopy.paste.replace })).toBeVisible();
    await expect.element(page.getByRole("button", { name: keysCopy.help.copyPassword })).toBeVisible();
    await expect.element(page.getByRole("button", { name: keysCopy.help.copyAddress }).last()).toBeVisible();
    await page.getByRole("button", { name: keysCopy.help.keys["postmark-webhook"].name }).click();
    await expect
      .element(page.getByRole("link", { name: keysCopy.outside.postmark.find.link }).first())
      .toHaveAttribute("href", "https://account.postmarkapp.com/servers");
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
