import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { partWords, unmarked } from "@/lib/marked";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { exampleGmailAccount } from "../letters/LetterThread.examples";
import { emailCopy } from "./copy";
import MyGmail from "./MyGmail";
import { MyGmailExample } from "./MyGmail.gallery.client";
import { shellCopy } from "../shell/copy";
import { WITH_BROADCASTS } from "@/tests/organisations";

const gmail = emailCopy.gmail;

describe("MyGmail", () => {
  it("connected: saying so in its heading, since when, today's sends, and Disconnect", async () => {
    const disconnect = vi.fn(async () => ({ ok: true as const }));
    await render(
      <MyGmail
        organisation={PAUSEAI_UK_ORGANISATION}
        me="jo@pauseai.uk"
        account={exampleGmailAccount}
        outcome=""
        disconnect={disconnect}
      />,
    );
    await expect.element(page.getByRole("heading", { level: 2, name: gmail.connectedTitle })).toBeVisible();
    await expect
      .element(page.getByText(gmail.connected("1 Oct 2026"), { exact: false }))
      .toHaveTextContent(`${gmail.connected("1 Oct 2026")} ${gmail.sentToday(120, "1,800")}`);
    await page.getByRole("button", { name: gmail.disconnect }).click();
    await expect.poll(() => disconnect.mock.calls.length).toBe(1);
    await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  });

  it("says under Disconnect when it fails", async () => {
    // As the server throws: an error with a digest, which the server has kept, so the browser tells no one.
    const disconnect = vi.fn().mockRejectedValue(Object.assign(new Error("The server threw"), { digest: "1" }));
    await render(
      <MyGmail
        organisation={PAUSEAI_UK_ORGANISATION}
        me="jo@pauseai.uk"
        account={exampleGmailAccount}
        outcome=""
        disconnect={disconnect}
      />,
    );
    await page.getByRole("button", { name: gmail.disconnect }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(staffVocabulary.notDone);
  });

  it("shows nothing to someone not at the organisation's own domain, as their mailbox can't connect there", async () => {
    const { container } = await render(
      <MyGmail
        organisation={ALLIANCE_ORGANISATION}
        me="jo@pauseai.uk"
        account={undefined}
        outcome=""
        disconnect={vi.fn()}
      />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("not connected: what connecting means, and the button, coming back here", async () => {
    await render(
      <MyGmail
        organisation={PAUSEAI_UK_ORGANISATION}
        me="jo@pauseai.uk"
        account={undefined}
        outcome="failed"
        disconnect={vi.fn()}
      />,
    );
    await expect.element(page.getByRole("heading", { level: 2, name: gmail.title })).toBeVisible();
    await expect.element(page.getByRole("alert")).toHaveTextContent(gmail.outcomes.failed);
    await expect
      .element(page.getByRole("link", { name: gmail.connect }))
      .toHaveAttribute("href", "/staff/api/gmail/connect?back=%2Fstaff%2Fme");
  });

  it("the letters inbox's: headed as sending supporters' letters, connected or not, told so when it connects", async () => {
    const { rerender } = await render(
      <MyGmail
        organisation={PAUSEAI_UK_ORGANISATION}
        me="letters@pauseai.uk"
        lettersInbox
        account={undefined}
        outcome=""
        disconnect={vi.fn()}
      />,
    );
    await expect.element(page.getByRole("heading", { level: 2, name: gmail.lettersInboxTitle })).toBeVisible();
    await rerender(
      <MyGmail
        organisation={PAUSEAI_UK_ORGANISATION}
        me="letters@pauseai.uk"
        lettersInbox
        account={exampleGmailAccount}
        outcome="connected"
        disconnect={vi.fn()}
      />,
    );
    await expect.element(page.getByRole("heading", { level: 2, name: gmail.lettersInboxConnectedTitle })).toBeVisible();
    await expect.element(page.getByRole("status")).toHaveTextContent(gmail.outcomes.connectedLettersInbox);
  });
});

const link = (name: string) => page.getByRole("link", { name, exact: true });
/** Whether the page says `text`, whichever element it's in and however its line wraps. */
const says = (text: string) => expect.poll(() => document.body.textContent).toContain(text);
const NOW = "2026-11-05T09:00:00Z";
/** The pages what's kept shows under, as the sidebar names them. */
const PAGES = {
  mailings: shellCopy.nav.parts["politicians/mailings"],
  broadcasts: shellCopy.nav.parts["supporters/broadcasts"],
};

describe("MyGmail, on what's kept from your Gmail", () => {
  it("says when threads with politicians are kept from your Gmail", async () => {
    const account = { email: "jo@pauseai.uk", name: "Jo", connectedAt: new Date(NOW), sentToday: 0, remaining: 1800 };
    const props = { me: "jo@pauseai.uk", account, outcome: "", disconnect: vi.fn() };
    const { rerender } = await render(<MyGmail organisation={PAUSEAI_UK_ORGANISATION} {...props} keepsThreads />);
    await says(unmarked(emailCopy.gmail.kept));
    await expect
      .element(link(partWords(emailCopy.gmail.kept, "one-off")))
      .toHaveAttribute("href", "/staff/politicians/correspondence?type=one-off");
    await rerender(<MyGmail organisation={PAUSEAI_UK_ORGANISATION} {...props} />);
    expect(link(partWords(emailCopy.gmail.kept, "one-off")).query()).toBeNull();
    await says(unmarked(emailCopy.gmail.notKept, PAGES));
    await expect
      .element(link(shellCopy.nav.parts["politicians/mailings"]))
      .toHaveAttribute("href", "/staff/politicians/mailings");
    // hello@'s sends the broadcasts too.
    await rerender(<MyGmail organisation={PAUSEAI_UK_ORGANISATION} {...props} me="hello@pauseai.uk" sendsBroadcasts />);
    await says(unmarked(emailCopy.gmail.notKeptBroadcasts, PAGES));
    await expect
      .element(link(shellCopy.nav.parts["supporters/broadcasts"]))
      .toHaveAttribute("href", "/staff/supporters/broadcasts");
    await rerender(<MyGmail organisation={PAUSEAI_UK_ORGANISATION} {...props} lettersInbox />);
    expect(link(shellCopy.nav.parts["politicians/mailings"]).query()).toBeNull();
  });

  it("at an organisation with no mailings, says only hello@'s broadcasts' replies are kept, and nothing of another's", async () => {
    const account = {
      email: `hello@${ALLIANCE_HOST}`,
      name: "",
      connectedAt: new Date(NOW),
      sentToday: 0,
      remaining: 1800,
    };
    const props = { account, outcome: "", disconnect: vi.fn() };
    const { rerender } = await render(
      <MyGmail organisation={WITH_BROADCASTS} {...props} me={`hello@${ALLIANCE_HOST}`} sendsBroadcasts />,
    );
    await says(unmarked(emailCopy.gmail.notKeptBroadcastsAlone, PAGES));
    await expect
      .element(link(shellCopy.nav.parts["supporters/broadcasts"]))
      .toHaveAttribute("href", "/staff/supporters/broadcasts");
    expect(link(shellCopy.nav.parts["politicians/mailings"]).query()).toBeNull();
    await rerender(<MyGmail organisation={WITH_BROADCASTS} {...props} me={`jo@${ALLIANCE_HOST}`} />);
    expect(link(shellCopy.nav.parts["supporters/broadcasts"]).query()).toBeNull();
    expect(document.querySelector("em")).toBeNull();
  });
});

describe("MyGmail's example in the gallery", () => {
  it("logs Disconnect", async () => {
    await render(<MyGmailExample connected />);
    await page.getByRole("button", { name: gmail.disconnect }).click();
    await expect
      .element(page.getByRole("list", { name: "Event log" }).getByRole("listitem"))
      .toHaveTextContent("disconnect({})");
  });
});
