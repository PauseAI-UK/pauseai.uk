import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { staffTime } from "@/lib/staff-time";
import { gmailMessageLink } from "@/lib/email/gmail-links";
import { OneOffTable } from "./OneOffList";
import OneOffThreadView from "./OneOffThreadView";
import { exampleForwardThread, exampleOneOffThread, exampleOneOffs } from "./OneOffList.examples";
import { lettersCopy } from "./copy";

const link = (name: string) => page.getByRole("link", { name, exact: true });
/** Whether the page says `text`, whichever element it's in and however its line wraps. */
const says = (text: string) => expect.poll(() => document.body.textContent).toContain(text);

describe("the one-off emails", () => {
  it("on a person's page, lists each thread, whose it is and when, one with someone else in it too", async () => {
    await render(
      <OneOffTable
        organisation={PAUSEAI_UK_ORGANISATION}
        threads={[...exampleOneOffs, { ...exampleOneOffs[0], id: 3, subject: "", people: [] }]}
      />,
    );
    await says(staffTime(exampleOneOffs[0].latestAt, PAUSEAI_UK_ORGANISATION));
    await says(exampleOneOffs[0].mailboxes.join(", "));
    await says(exampleOneOffs[0].participants.join(", "));
    const answers = [...document.querySelectorAll("tbody tr")].map((row) => row.querySelectorAll("td")[3].textContent);
    expect(answers.slice(0, 2)).toEqual([lettersCopy.oneOff.answers.yes, lettersCopy.oneOff.answers.no]);
    await expect
      .element(link(exampleOneOffs[0].subject))
      .toHaveAttribute("href", "/staff/politicians/correspondence/one-off/1");
    await expect
      .element(link(exampleOneOffs[1].subject))
      .toHaveAttribute("href", "/staff/politicians/correspondence/one-off/2");
    await says(exampleOneOffs[1].participants.join(", "));
    await says(lettersCopy.oneOff.noPolitician);
    await expect.element(link(lettersCopy.oneOff.noSubject)).toBeVisible();
  });

  it("on a person's page, shows nothing with none", async () => {
    const { rerender } = await render(<OneOffTable organisation={PAUSEAI_UK_ORGANISATION} threads={[]} />);
    expect(page.getByRole("heading").query()).toBeNull();
    await rerender(<OneOffTable organisation={PAUSEAI_UK_ORGANISATION} threads={exampleOneOffs} />);
    await expect.element(page.getByRole("heading", { name: lettersCopy.oneOff.onPageTitle })).toBeVisible();
  });

  it("opens a thread's messages", async () => {
    const { rerender } = await render(
      <OneOffThreadView organisation={PAUSEAI_UK_ORGANISATION} thread={exampleOneOffThread} />,
    );
    const title = page.getByRole("heading", { level: 1 });
    const facts = () => page.getByRole("banner").element().querySelector("p")?.textContent;
    await expect.element(title).toHaveTextContent("Thread between Joseph Example and Polly Placeholder");
    // Under it, as under a letter's, the politician it's linked to, where they sit and their party.
    expect(facts()).toBe("Polly Placeholder · Exampleton · Labour");
    await expect
      .element(page.getByRole("banner").getByRole("link", { name: "Polly Placeholder" }))
      .toHaveAttribute("href", "/staff/politicians/people/1");
    // Open in Gmail opens the newest message in the mailbox it was read from.
    const newest = exampleOneOffThread.messages_.at(-1)!;
    await expect
      .element(page.getByRole("link", { name: lettersCopy.lettersInbox.openInGmail }))
      .toHaveAttribute("href", gmailMessageLink(newest.account, newest.gmailMessageId));
    await says("Could we meet?");
    await says(lettersCopy.oneOff.unreadable);
    // The out-of-office shows its first paragraph, the rest and its quote in one fold.
    await says("I'm away until Monday.");
    await expect.element(page.getByText("may be confidential", { exact: false })).not.toBeVisible();
    expect(page.getByText(lettersCopy.letterThread.quoted).query()).toBeNull();
    await page.getByText(lettersCopy.letterThread.autoInFull).click();
    await expect.element(page.getByRole("blockquote").filter({ hasText: "Could we meet?" })).toBeVisible();
    for (const name of ["Placeholder, Polly", "polly.placeholder.mp@parliament.uk"]) {
      await expect.element(link(name)).toHaveAttribute("href", "/staff/politicians/people/1");
    }
    await says("Jane Smith <jane.smith@example.com>");
    await says("someone@example.com");
    expect(link("Joseph Example").query()).toBeNull();
    // Linked to several politicians, each by name; to none, nothing.
    const two = [...exampleOneOffThread.people, { ...exampleOneOffThread.people[0], id: 2, name: "Sam Sample" }];
    await rerender(
      <OneOffThreadView organisation={PAUSEAI_UK_ORGANISATION} thread={{ ...exampleOneOffThread, people: two }} />,
    );
    expect(facts()).toBe("Polly Placeholder · Sam Sample");
    await rerender(
      <OneOffThreadView organisation={PAUSEAI_UK_ORGANISATION} thread={{ ...exampleOneOffThread, people: [] }} />,
    );
    expect(facts()).toBeUndefined();
    // Only one person wrote in it: the thread is with them.
    await rerender(
      <OneOffThreadView
        organisation={PAUSEAI_UK_ORGANISATION}
        thread={{ ...exampleOneOffThread, participants: ["Jane Smith"] }}
      />,
    );
    await expect.element(title).toHaveTextContent("Thread with Jane Smith");
    await rerender(
      <OneOffThreadView organisation={PAUSEAI_UK_ORGANISATION} thread={{ ...exampleOneOffThread, people: [] }} />,
    );
    await says(lettersCopy.oneOff.people.none);
  });

  it("rebuilds a forward's messages before it, oldest first, beside the politicians it's linked to", async () => {
    await render(<OneOffThreadView organisation={PAUSEAI_UK_ORGANISATION} thread={exampleForwardThread} />);
    const emails = page.getByRole("article").all();
    expect(emails.map((email) => email.element().getAttribute("aria-label"))).toEqual([
      "Can we meet?",
      "Re: Can we meet?",
      "Fwd: my MP's answer",
    ]);
    const text = emails.map((email) => email.element().textContent);
    expect(text[0]).toContain("15 Oct 2026, at 11:17");
    // One rebuilt from an "On … wrote:" line says nothing of whom it was to, so it has no To.
    const heads = (i: number) => [...emails[i].element().querySelectorAll("dt")].map((dt) => dt.textContent);
    expect(heads(0)).not.toContain(lettersCopy.letterThread.headers.to);
    expect(heads(1)).toContain(lettersCopy.letterThread.headers.to);
    expect(text[1]).toContain(lettersCopy.oneOff.rebuilt("Jane Smith"));
    expect(text[2]).toContain(lettersCopy.oneOff.forwardedAlone);
    await expect.element(link("pollyplaceholdermp@parliament.uk")).not.toBeInTheDocument();
    await expect.element(link("Polly Placeholder MP")).toHaveAttribute("href", "/staff/politicians/people/1");
    const people = page.getByRole("region", { name: lettersCopy.oneOff.people.title });
    await expect
      .element(people.getByRole("link", { name: "Polly Placeholder" }))
      .toHaveAttribute("href", "/staff/politicians/people/1");
  });

  it("shows a forward's note over what it carries, and a carried message copied to someone", async () => {
    const [message] = exampleForwardThread.messages_!;
    const [first, second] = message.forwarded;
    await render(
      <OneOffThreadView
        organisation={PAUSEAI_UK_ORGANISATION}
        thread={{
          ...exampleForwardThread,
          messages_: [
            {
              ...message,
              fromName: "",
              text: "See below.",
              forwarded: [{ ...first, cc: "jo@example.com" }, second],
            },
          ],
        }}
      />,
    );
    await says("See below.");
    await says("jo@example.com");
    await expect.element(page.getByText(lettersCopy.oneOff.rebuilt(message.fromAddress)).first()).toBeVisible();
  });
});
