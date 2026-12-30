import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import type { FormResult } from "@/lib/form-result";
import NotificationStrips from "./NotificationStrips";
import { exampleStrips } from "./NotificationStrips.examples";
import { notificationsCopy } from "./copy";
import { shellCopy } from "../shell/copy";
import { lettersCopy } from "@/lib/letters/copy";

const copy = notificationsCopy.strips;
type Action = (form: FormData) => Promise<FormResult<"gone">>;

/** The examples' replies, yours, and their failed job as one that's nobody's. */
const yoursAndNobodys = [exampleStrips[0], { ...exampleStrips[1], people: [] }];

describe("NotificationStrips", () => {
  it("shows yours and those that are nobody's, each in its colour, with its pill, what it is, how it clears and its button", async () => {
    await render(<NotificationStrips strips={yoursAndNobodys} dismiss={async () => ({ ok: true })} />);
    const strips = page.getByRole("list", { name: copy.label }).getByRole("listitem");
    expect(strips.all()).toHaveLength(2);
    const [replies, failed] = exampleStrips;
    await expect.element(strips.nth(0)).toBeVisible();
    for (const words of [replies.title, replies.detail, replies.action]) {
      expect(strips.nth(0).element().textContent).toContain(words);
    }
    await expect.element(strips.nth(0).getByText(copy.whose.yours(2))).toHaveAttribute("data-tone", "orange");
    await expect.element(strips.nth(1).getByText("1", { exact: true })).toHaveAttribute("data-tone", "grey");
    await expect.element(strips.nth(1).getByRole("link", { name: failed.action })).toHaveAttribute("href", failed.href);
    expect(strips.nth(0).getByRole("button", { name: copy.dismiss }).all()).toHaveLength(0);
    expect(strips.nth(0).element().firstElementChild!.className).toMatch(/blue/);
    expect(strips.nth(1).element().firstElementChild!.className).toMatch(/red/);
    // No icon on any.
    expect(strips.nth(1).element().querySelector("svg")).toBeNull();
  });

  it("opens a button to another site in a new tab, with the arrow that says it leaves, and a staff page's in this one", async () => {
    const [replies] = exampleStrips;
    const away = {
      ...replies,
      id: 9,
      action: "WhatsApp Manager",
      href: "https://business.facebook.com/wa/manage/home/",
    };
    await render(<NotificationStrips strips={[replies, away]} dismiss={async () => ({ ok: true })} />);
    const out = page.getByRole("link", { name: "WhatsApp Manager" });
    await expect.element(out).toHaveAttribute("target", "_blank");
    await expect.element(out).toHaveAttribute("href", away.href);
    await expect.element(page.getByRole("link", { name: replies.action })).not.toHaveAttribute("target");
  });

  it("opens who a strip is for from its pill: each address with why, or that nobody watches it", async () => {
    await render(<NotificationStrips strips={yoursAndNobodys} dismiss={async () => ({ ok: true })} />);
    await page.getByRole("button", { name: copy.whose.name(2, true) }).click();
    const yours = page.getByRole("heading", { name: notificationsCopy.watching.heading });
    await expect.element(yours).toBeVisible();
    const list = yours.element().nextElementSibling!;
    expect(list.textContent).toBe(
      `jo@pauseai.uk${notificationsCopy.watching.why.created}sam@pauseai.uk${notificationsCopy.watching.why.scheduled}`,
    );
    await page
      .getByRole("button", { name: copy.whose.name(1, false) })
      .first()
      .click();
    await expect.element(page.getByRole("heading", { name: copy.whose.anyone })).toBeVisible();
  });

  it("has Watch or Stop watching at the foot of its pill's bubble, for a strip about something watched, by the page's action", async () => {
    const mailing = vi.fn<Action>(async () => ({ ok: true }));
    const campaign = vi.fn<Action>(async () => ({ ok: true }));
    const onCampaign = { ...exampleStrips[0], id: 9, watch: { about: { campaign: "back-the-bill" }, watching: false } };
    const { rerender } = await render(
      <NotificationStrips strips={[exampleStrips[0]]} dismiss={async () => ({ ok: true })} watch={{ mailing }} />,
    );
    await page.getByRole("button", { name: copy.whose.name(2, true) }).click();
    await page.getByRole("button", { name: notificationsCopy.watching.stop }).click();
    await vi.waitFor(() => expect(mailing).toHaveBeenCalledOnce());
    expect(Object.fromEntries(mailing.mock.calls[0][0])).toEqual({ id: "1", watch: "off" });
    await rerender(
      <NotificationStrips strips={[onCampaign]} dismiss={async () => ({ ok: true })} watch={{ campaign }} />,
    );
    await page.getByRole("button", { name: copy.whose.name(2, true) }).click();
    await page.getByRole("button", { name: notificationsCopy.watching.start }).click();
    await vi.waitFor(() => expect(campaign).toHaveBeenCalledOnce());
    expect(Object.fromEntries(campaign.mock.calls[0][0])).toEqual({ slug: "back-the-bill", watch: "on" });
    // A conference's, by its ID.
    const conference = vi.fn<Action>(async () => ({ ok: true }));
    const onConference = { ...exampleStrips[0], id: 10, watch: { about: { conference: 3 }, watching: false } };
    await rerender(
      <NotificationStrips strips={[onConference]} dismiss={async () => ({ ok: true })} watch={{ conference }} />,
    );
    await page.getByRole("button", { name: copy.whose.name(2, true) }).click();
    await page.getByRole("button", { name: notificationsCopy.watching.start }).click();
    await vi.waitFor(() => expect(conference).toHaveBeenCalledOnce());
    expect(Object.fromEntries(conference.mock.calls[0][0])).toEqual({ id: "3", watch: "on" });
    // With no action for what it's about, as on a page that isn't its own, no form.
    await rerender(
      <NotificationStrips strips={[onCampaign]} dismiss={async () => ({ ok: true })} watch={{ mailing }} />,
    );
    expect(page.getByRole("button", { name: notificationsCopy.watching.start }).query()).toBeNull();
  });

  it("folds others' under a strip of whose they are and how many, which Show opens, with Dismiss on news", async () => {
    const dismiss = vi.fn<Action>(async () => ({ ok: true }));
    await render(<NotificationStrips strips={exampleStrips} dismiss={dismiss} />);
    const news = exampleStrips[2];
    const folded = page.getByRole("group");
    await expect.element(folded).toBeInTheDocument();
    expect(folded.element().hasAttribute("open")).toBe(false);
    expect(folded.element().textContent).toContain(copy.others.summary(true, ["admin@pauseai.uk", "sam@pauseai.uk"]));
    await page.getByText(copy.others.show).click();
    const others = page.getByRole("list", { name: copy.others.label });
    await expect.element(others).toBeVisible();
    await expect.element(page.getByText(copy.others.hide)).toBeVisible();
    await others.getByRole("button", { name: copy.dismiss }).click();
    await vi.waitFor(() => expect(dismiss).toHaveBeenCalledOnce());
    expect(Object.fromEntries(dismiss.mock.calls[0][0])).toEqual({ id: String(news.id) });
  });

  it("lists the emails a strip is about, each with its link in Gmail, in place of a button", async () => {
    const emails = { ...exampleStrips[2], yours: true };
    await render(<NotificationStrips strips={[emails]} dismiss={async () => ({ ok: true })} />);
    const strip = page.getByRole("list", { name: copy.label }).getByRole("listitem").first();
    const [first, second] = emails.messages!;
    expect(strip.element().textContent).toContain(first.words);
    expect(strip.element().textContent).toContain(second.words);
    const links = strip.getByRole("link", { name: lettersCopy.lettersInbox.openInGmail });
    expect(links.all()).toHaveLength(2);
    await expect
      .element(links.first())
      .toHaveAttribute("href", "https://mail.google.com/mail/?authuser=letters%40pauseai.uk#all/1a25add89727680a");
    // Dismiss is its only button, without Read again's action.
    expect(strip.element().querySelectorAll("a[class*='button'], button[type='submit']")).toHaveLength(1);
  });

  it("puts the page's Read again after each email it can read again, and none after one it can't", async () => {
    const [first, second] = exampleStrips[2].messages!;
    const emails = { ...exampleStrips[2], yours: true, messages: [{ ...first, readAgain: true }, second] };
    const readAgain = vi.fn((m: { gmailMessageId: string }) => <button type="button">Again {m.gmailMessageId}</button>);
    await render(<NotificationStrips strips={[emails]} dismiss={async () => ({ ok: true })} readAgain={readAgain} />);
    const lines = page.getByRole("list", { name: copy.label }).getByRole("listitem").first().getByRole("listitem");
    await expect.element(lines.first().getByRole("button", { name: `Again ${first.gmailMessageId}` })).toBeVisible();
    expect(
      lines
        .nth(1)
        .getByRole("button", { name: /^Again/ })
        .all(),
    ).toHaveLength(0);
  });

  it("with only others', shows just their folded strip, saying whose they are", async () => {
    await render(<NotificationStrips strips={[exampleStrips[2]]} dismiss={async () => ({ ok: true })} />);
    await expect.element(page.getByRole("list", { name: copy.label })).not.toBeInTheDocument();
    await expect.element(page.getByRole("group")).toBeInTheDocument();
    expect(page.getByRole("group").element().textContent).toContain(copy.others.summary(false, ["sam@pauseai.uk"]));
  });

  it("says a Gmail notification is its account's for their own Gmail", async () => {
    const own = { ...exampleStrips[1], id: 4, yours: true, people: [{ email: "al@pauseai.uk", why: null }] };
    await render(<NotificationStrips strips={[own]} dismiss={async () => ({ ok: true })} />);
    await page.getByRole("button", { name: copy.whose.name(1, true) }).click();
    await expect.element(page.getByText(copy.whose.ownGmail)).toBeVisible();
  });

  it("says a notification is someone's who's notified about all of its category, naming it", async () => {
    const dealt = {
      ...exampleStrips[1],
      id: 5,
      yours: true,
      people: [{ email: "al@pauseai.uk", why: "deals with" as const, part: "admin/errors" as const }],
    };
    await render(<NotificationStrips strips={[dealt]} dismiss={async () => ({ ok: true })} />);
    await page.getByRole("button", { name: copy.whose.name(1, true) }).click();
    await expect.element(page.getByText(copy.whose.dealsWith(shellCopy.nav.parts["admin/errors"]))).toBeVisible();
  });

  it("shows nothing when nothing waits", async () => {
    const { container } = await render(<NotificationStrips strips={[]} dismiss={async () => ({ ok: true })} />);
    expect(container.textContent).toBe("");
  });
});
