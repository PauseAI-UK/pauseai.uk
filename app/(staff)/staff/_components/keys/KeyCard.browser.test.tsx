import { staffHref } from "@/lib/staff-links";
import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { partWords, unmarked } from "@/lib/marked";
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

/** Luma's card, with its API key as `luma` says, its webhook as `setup` says, and its secret from `secret`, none unless given. */
async function card(
  luma: Omit<KeyView, "service">,
  setup: SetupLine[] = [],
  secret: KeyView["source"] = { from: "none" },
) {
  await render(
    <KeyCardExample
      card={{
        outside: "luma",
        views: [
          { service: "luma", ...luma },
          { service: "luma-webhook", source: secret },
        ],
        setup,
        made: [],
      }}
    />,
  );
}

/** Luma naming the key's calendar. */
const CALENDAR = { works: true, said: "PauseAI UK", link: "https://luma.com/pauseai" } as const;

/** The calendar's webhook as the site needs it. */
const SET_UP: SetupLine = { check: "luma-webhook", problem: null, records: [], setUp: null };

/** What the card says once the calendar's webhook is set up. */
const LUMA_SET = unmarked(keysCopy.outside.luma.stands.allSet, { named: "PauseAI UK" });

describe("KeyCard", () => {
  it("names the calendar Luma gives the key, linked, who pasted it, and what the keys are for", async () => {
    await card({
      source: PASTED,
      check: {
        works: true,
        said: "March to Freeze AI",
        link: "https://luma.com/marchtofreezeai",
      },
    });
    await expect
      .element(page.getByRole("heading", { name: new RegExp(`${keysCopy.outside.luma.name}$`) }))
      .toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "March to Freeze AI" }))
      .toHaveAttribute("href", "https://luma.com/marchtofreezeai");
    await expect
      .element(page.getByRole("link", { name: partWords(keysCopy.outside.luma.usedBy, "job") }))
      .toHaveAttribute("href", staffHref.scheduledJob("luma"));
    await expect.element(page.getByText("Pasted by jo@pauseai.uk, 9 Dec 2026, 14:30")).toBeVisible();
    await expect.element(page.getByText(keysCopy.source.none)).toBeVisible();
    await expect.element(page.getByRole("button", { name: keysCopy.paste.replace })).toBeVisible();
    // The webhook's secret is Luma's to give, so nobody pastes it.
    await expect.element(page.getByRole("button", { name: keysCopy.paste.paste })).not.toBeInTheDocument();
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

  it("says there's no key yet where WhatsApp has its token but not its account ID, as it can't be asked without both", async () => {
    await render(
      <KeyCardExample
        card={{
          outside: "whatsapp",
          views: [
            { service: "whatsapp", source: PASTED, check: { works: false, kind: "unauthorised" } },
            { service: "whatsapp-account", source: { from: "none" } },
          ],
          setup: [],
          made: [],
        }}
      />,
    );
    await expect.element(page.getByText(keysCopy.outside.whatsapp.stands.none)).toBeVisible();
    await expect.element(page.getByText(keysCopy.outside.whatsapp.stands.unauthorised)).not.toBeInTheDocument();
  });

  it("says how Luma failed: refusing the key, too busy, an answer the site can't read, or anything else", async () => {
    await card({ source: PASTED, check: { works: false, kind: "unauthorised" } });
    await expect.element(page.getByText(keysCopy.outside.luma.stands.unauthorised)).toBeVisible();
    await card({ source: PASTED, check: { works: false, kind: "rate-limited" } });
    await expect.element(page.getByText(keysCopy.outside.luma.stands["rate-limited"])).toBeVisible();
    await card({ source: PASTED, check: { works: false, kind: "unreadable" } });
    await expect.element(page.getByText(keysCopy.outside.luma.stands.unreadable)).toBeVisible();
    await card({ source: PASTED, check: { works: false, kind: "timeout" } });
    await expect.element(page.getByText(keysCopy.outside.luma.stands.other)).toBeVisible();
  });

  it("says the calendar's webhook is set up on the line naming the calendar", async () => {
    await card({ source: PASTED, check: CALENDAR }, [SET_UP]);
    await expect.element(page.getByText(LUMA_SET)).toBeVisible();
  });

  it("says what's wrong with the calendar's webhook on a line of its own, and not that it's set up", async () => {
    await card({ source: PASTED, check: CALENDAR }, [
      { check: "luma-webhook", problem: "secret", records: [], setUp: "luma-webhook" },
    ]);
    await expect.element(page.getByText(unmarked(keysCopy.setup.lines["luma-webhook"].secret))).toBeVisible();
    await expect.element(page.getByText(LUMA_SET)).not.toBeInTheDocument();
  });

  it("has a button that sets the webhook up where that would put it right, and says who set it up once it is", async () => {
    await card({ source: PASTED, check: CALENDAR }, [
      { check: "luma-webhook", problem: "none", records: [], setUp: "luma-webhook" },
    ]);
    await page.getByRole("button", { name: keysCopy.help.setUp }).click();
    await expect
      .element(page.getByRole("list", { name: "Event log" }).getByRole("listitem"))
      .toHaveTextContent('set up({"service":"luma-webhook"})');
    await card({ source: PASTED, check: CALENDAR }, [SET_UP], PASTED);
    await expect.element(page.getByText(keysCopy.source.given("jo@pauseai.uk", "9 Dec 2026, 14:30"))).toBeVisible();
  });

  it("has no such button where the webhook is set up, or an admin puts it right on Luma", async () => {
    await card({ source: PASTED, check: CALENDAR }, [SET_UP], PASTED);
    await expect.element(page.getByText(LUMA_SET)).toBeVisible();
    await expect.element(page.getByRole("button", { name: keysCopy.help.setUp })).not.toBeInTheDocument();
    await card({ source: PASTED, check: CALENDAR }, [
      { check: "luma-webhook", problem: "paused", records: [], setUp: null },
    ]);
    await expect.element(page.getByText(unmarked(keysCopy.setup.lines["luma-webhook"].paused))).toBeVisible();
    await expect.element(page.getByRole("button", { name: keysCopy.help.setUp })).not.toBeInTheDocument();
  });

  it("names the types the calendar's webhook doesn't send as Luma does", async () => {
    await card({ source: PASTED, check: CALENDAR }, [
      { check: "luma-webhook", problem: "records", records: ["calendar.person.unsubscribed"], setUp: null },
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
        setUp={async () => ({ ok: true })}
      />,
    );
    await expect.element(page.getByText(keysCopy.outside.luma.stands.none)).toBeVisible();
  });
});

describe("KeyCard's help", () => {
  it("opens how each key is come by beside its name, a step each, with no URL to copy for a webhook the site sets up", async () => {
    await card({ source: { from: "none" } });
    await page.getByRole("button", { name: keysCopy.help.keys["luma-webhook"].name }).click();
    for (const step of keysCopy.help.keys["luma-webhook"].steps) {
      await expect.element(page.getByText(unmarked(step))).toBeVisible();
    }
    await expect.element(page.getByRole("button", { name: keysCopy.help.copyAddress })).not.toBeInTheDocument();
    await expect
      .element(page.getByRole("link", { name: partWords(keysCopy.help.keys["luma-webhook"].find, "list") }).first())
      .toHaveAttribute("href", "https://luma.com/home/calendars");
    await page.getByRole("button", { name: keysCopy.help.keys.luma.name }).click();
    await expect.element(page.getByText(unmarked(keysCopy.help.keys.luma.steps[0]))).toBeVisible();
  });
});

describe("Postmark's card", () => {
  it("says on the line naming the server that it's set up as the site needs, where every part is", async () => {
    await postmark([
      { check: "outbound", problem: null, records: [], setUp: null },
      { check: "broadcast-webhook", problem: null, records: [], setUp: null },
    ]);
    const { postmark: words } = keysCopy.outside;
    await expect
      .element(page.getByText(unmarked(words.stands.allSet, { named: `${ALLIANCE_HOST} website` })))
      .toBeVisible();
  });

  const MADE = "postmark:made-password";

  /** Postmark's card at March to Freeze AI, its token pasted and its setup as `setup` says. */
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
              check: { works: true, said: `${ALLIANCE_HOST} website`, link: "https://pm/2" },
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
      { check: "outbound", problem: null, records: [], setUp: null },
      { check: "unsubscribes", problem: "not-custom", records: [], setUp: null },
      { check: "outbound-webhook", problem: "records", records: ["SpamComplaint", "Delivery", "Other"], setUp: null },
      { check: "broadcast-webhook", problem: "records", records: ["Delivery"], setUp: null },
    ]);
    await expect
      .element(page.getByRole("link", { name: `${ALLIANCE_HOST} website` }))
      .toHaveAttribute("href", "https://pm/2");
    await expect.element(page.getByText(unmarked(lines.outbound.none))).not.toBeInTheDocument();
    await expect
      .element(page.getByText(unmarked(keysCopy.outside.postmark.stands.allSet, { named: `${ALLIANCE_HOST} website` })))
      .not.toBeInTheDocument();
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
    await expect.element(page.getByText(keysCopy.outside.postmark.usedBy)).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: partWords(keysCopy.outside.luma.usedBy, "job") }))
      .not.toBeInTheDocument();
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
      .element(page.getByRole("link", { name: partWords(keysCopy.help.keys["postmark-webhook"].find, "list") }).first())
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
