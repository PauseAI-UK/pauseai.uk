import { unmarked } from "@/components/ui/Marked";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import type { KeyView, SetupLine } from "@/lib/keys/checks.server";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { keysCopy } from "./copy";
import KeyCard from "./KeyCard";
import { KeyCardExample, PasteKeyExample } from "./KeyCard.gallery.client";
import PasteKey, { type PasteKeyAction } from "./PasteKey";

const PASTED = { from: "pasted", by: "jo@pauseai.uk", at: new Date("2026-12-09T14:30:00Z") } as const;

/** Luma's card, with its API key as `luma` says, no webhook secret, and its webhook as `setup` says. */
async function card(luma: Omit<KeyView, "service">, setup: SetupLine[] = []) {
  await render(
    <KeyCardExample
      card={{
        outside: "luma",
        views: [
          { service: "luma", ...luma },
          { service: "luma-webhook", source: { from: "none" } },
        ],
        setup,
        made: [],
      }}
    />,
  );
}

/** Luma naming the key's calendar. */
const CALENDAR = { works: true, said: "PauseAI UK", link: "https://luma.com/pauseai" } as const;

describe("KeyCard", () => {
  it("names the calendar Luma gives the key, linked, who pasted it, and what the keys are for", async () => {
    await card({
      source: PASTED,
      check: {
        works: true,
        said: "Safe AI Alliance",
        link: "https://luma.com/safeaialliance",
      },
    });
    await expect
      .element(page.getByRole("heading", { name: new RegExp(`${keysCopy.outside.luma.name}$`) }))
      .toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "Safe AI Alliance" }))
      .toHaveAttribute("href", "https://luma.com/safeaialliance");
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

  it("says the calendar's webhook is set up on the line naming the calendar", async () => {
    await card({ source: PASTED, check: CALENDAR }, [{ check: "luma-webhook", problem: null, records: [] }]);
    await expect
      .element(page.getByText(`${keysCopy.outside.luma.stands.works.before}PauseAI UK${keysCopy.outside.luma.allSet}`))
      .toBeVisible();
  });

  it("says what's wrong with the calendar's webhook on a line of its own, and not that it's set up", async () => {
    await card({ source: PASTED, check: CALENDAR }, [{ check: "luma-webhook", problem: "secret", records: [] }]);
    await expect.element(page.getByText(unmarked(keysCopy.setup.lines["luma-webhook"].secret))).toBeVisible();
    await expect.element(page.getByText(keysCopy.outside.luma.allSet)).not.toBeInTheDocument();
  });

  it("names the types the calendar's webhook doesn't send as Luma does", async () => {
    await card({ source: PASTED, check: CALENDAR }, [
      { check: "luma-webhook", problem: "records", records: ["calendar.person.unsubscribed"] },
    ]);
    await expect
      .element(page.getByText(`${keysCopy.setup.lines["luma-webhook"].records} Calendar Person Unsubscribed`))
      .toBeVisible();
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
  it("opens how to get each key beside its name, a step each, and copies the webhook's URL from its row", async () => {
    await card({ source: { from: "none" } });
    await page.getByRole("button", { name: keysCopy.help.keys["luma-webhook"].name }).click();
    for (const step of keysCopy.help.keys["luma-webhook"].steps) {
      await expect.element(page.getByText(unmarked(step))).toBeVisible();
    }
    await expect.element(page.getByRole("button", { name: keysCopy.help.copyAddress })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: keysCopy.outside.luma.find.link }).first())
      .toHaveAttribute("href", "https://luma.com/home/calendars");
    await page.getByRole("button", { name: keysCopy.help.keys.luma.name }).click();
    await expect.element(page.getByText(unmarked(keysCopy.help.keys.luma.steps[0]))).toBeVisible();
  });
});

describe("Postmark's card", () => {
  it("says on the line naming the server that it's set up as the site needs, where every part is", async () => {
    await postmark([
      { check: "outbound", problem: null, records: [] },
      { check: "broadcast-webhook", problem: null, records: [] },
    ]);
    const { postmark: words } = keysCopy.outside;
    await expect
      .element(page.getByText(`${words.stands.works.before}marchtofreezeai.org website${words.allSet}`))
      .toBeVisible();
  });

  const MADE = "postmark:made-password";

  /** Postmark's card at Safe AI Alliance US, its token pasted and its setup as `setup` says. */
  async function postmark(setup: SetupLine[]) {
    await render(
      <KeyCardExample
        organisation={ALLIANCE_ORGANISATION}
        card={{
          outside: "postmark",
          views: [
            {
              service: "postmark",
              source: PASTED,
              check: { works: true, said: "marchtofreezeai.org website", link: "https://pm/2" },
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
      .element(page.getByRole("link", { name: "marchtofreezeai.org website" }))
      .toHaveAttribute("href", "https://pm/2");
    await expect.element(page.getByText(unmarked(lines.outbound.none))).not.toBeInTheDocument();
    await expect.element(page.getByText(keysCopy.outside.postmark.allSet)).not.toBeInTheDocument();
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
