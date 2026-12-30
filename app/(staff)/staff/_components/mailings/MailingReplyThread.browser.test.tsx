import { staffHref } from "@/lib/staff-links";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { refused } from "@/lib/form-result";
import { staffTime } from "@/lib/staff-time";
import { RefusalPlace } from "../ui/ResultForm";
import MailingReplyThread from "./MailingReplyThread";
import type { AnswerAction } from "./AnswerableReply";
import {
  exampleAnsweredThread,
  exampleDealtThread,
  exampleWaitingThread,
  MailingReplyThreadExample,
} from "./MailingReplyThread.gallery.client";
import { mailingsCopy } from "./copy";
import { exampleAsks } from "../asks/AsksList.examples";
import { examplePolitician } from "../politicians/PoliticianTable.examples";
import type { SetStatus } from "../politicians/AskRow";
import { politiciansCopy } from "../politicians/copy";
import { buttonClass } from "@/components/ui/Button";
import { asksCopy } from "@/lib/asks/copy";

const copy = mailingsCopy.answers;

// The page's address, which the place a page says things at its top reads; and a router, for the thread's links.
vi.mock("next/navigation", () => ({
  usePathname: () => staffHref.mailingLetter(1, 2),
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({}),
}));

describe("MailingReplyThread", () => {
  it("puts Set answer among the reply's buttons for an ask staff record, opening its form, plainer beside Reply", async () => {
    const words = politiciansCopy.politician;
    const [byHand, , imported] = exampleAsks;
    const setStatus = vi.fn<SetStatus>(async () => ({ ok: true }));
    const props = {
      thread: exampleWaitingThread,
      waiting: { id: 1, account: "jo@pauseai.uk" },
      latest: { id: 1, account: "jo@pauseai.uk" },
      deal: () => Promise.resolve({ ok: true as const }),
      answer: () => Promise.resolve({ ok: true as const }),
    };
    const politician = { ...examplePolitician, airtableId: null };
    const { rerender } = await render(
      <MailingReplyThread {...props} canAnswer={false} asked={{ politician, ask: byHand, setStatus }} />,
    );
    const set = page.getByRole("button", { name: words.setAnswer });
    expect(set.element().className).toBe(buttonClass({ variant: "primary", size: "small", fit: true }));
    await set.click();
    await page.getByRole("radio", { name: asksCopy.statuses.declined }).click();
    await page.getByLabelText(words.note).fill("Their office said no");
    // Pressed where it is, as the bubble hangs below the test's short frame.
    (page.getByRole("button", { name: words.save }).element() as HTMLButtonElement).click();
    await expect.poll(() => setStatus.mock.calls.length).toBe(1);
    expect(Object.fromEntries(setStatus.mock.calls[0]![0])).toEqual({
      politicianId: String(politician.id),
      ask: byHand!.slug,
      status: "declined",
      note: "Their office said no",
    });
    // Beside Reply, plainer.
    await rerender(<MailingReplyThread {...props} canAnswer asked={{ politician, ask: byHand, setStatus }} />);
    expect(set.element().className).toBe(buttonClass({ variant: "ghost", size: "small", fit: true }));
    // None for an ask an import answers, a mailing with no ask, or none given.
    await rerender(<MailingReplyThread {...props} canAnswer asked={{ politician, ask: imported, setStatus }} />);
    expect(set.all()).toHaveLength(0);
    await rerender(<MailingReplyThread {...props} canAnswer asked={{ politician, ask: undefined, setStatus }} />);
    expect(set.all()).toHaveLength(0);
    await rerender(<MailingReplyThread {...props} canAnswer />);
    expect(set.all()).toHaveLength(0);
  });

  it("says at the top of the page that someone has already dealt with the reply", async () => {
    await render(
      <RefusalPlace>
        <MailingReplyThread
          thread={exampleWaitingThread}
          waiting={{ id: 1, account: "jo@pauseai.uk" }}
          latest={{ id: 1, account: "jo@pauseai.uk" }}
          canAnswer
          deal={() => Promise.resolve(refused("gone"))}
          answer={() => Promise.resolve({ ok: true })}
        />
      </RefusalPlace>,
    );
    const nothing = page.getByRole("button", { name: copy.nothing });
    await nothing.click();
    const alert = page.getByRole("alert");
    await expect.element(alert).toHaveTextContent(mailingsCopy.refusals.nothingToDo.gone);
    // Over the page, not in the form.
    expect(nothing.element().closest("form")!.contains(alert.element())).toBe(false);
  });

  it("puts Reply and Nothing to do under the reply waiting, and sends an answer to it from the page", async () => {
    const answer = vi.fn<AnswerAction>(async () => ({ ok: true }));
    const deal = vi.fn<(form: FormData) => Promise<{ ok: true }>>();
    await render(
      <MailingReplyThread
        thread={exampleWaitingThread}
        waiting={{ id: 1, account: "jo@pauseai.uk" }}
        latest={{ id: 1, account: "jo@pauseai.uk" }}
        canAnswer
        deal={deal}
        answer={answer}
      />,
    );
    await page.getByRole("button", { name: copy.reply }).click();
    // Written as it will go, after her reply: from the letter's From name at the mailbox, to Polly, "Re:" as hers.
    const draft = page.getByRole("article", { name: "Re: Edinburgh follow-up" }).last();
    const editor = draft.getByRole("textbox", { name: copy.answerLabel });
    await expect.element(editor).toBeVisible();
    expect(draft.element().textContent).toContain("FromJo Seed <jo@pauseai.uk>");
    expect(draft.element().textContent).toContain("ToPolly Placeholder <polly.placeholder.mp@parliament.uk>");
    await editor.fill("Tuesday?");
    await draft.getByRole("button", { name: copy.send }).click();
    await vi.waitFor(() => expect(answer).toHaveBeenCalledOnce());
    expect(answer.mock.calls[0][0]).toBe(1);
  });

  it("says only the owner can reply to a reply that came to their mailbox, with Nothing to do beside it", async () => {
    await render(<MailingReplyThreadExample canAnswer={false} />);
    await expect.element(page.getByText(copy.answerElsewhere("jo@pauseai.uk"))).toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.reply })).not.toBeInTheDocument();
    await page.getByRole("button", { name: copy.nothing }).click();
    await expect
      .element(page.getByRole("list", { name: "Event log" }).getByRole("listitem"))
      .toHaveTextContent('deal({"replyId":"1"})');
  });

  it("says under a reply whose answer may not have gone where to check, and still offers Reply and Nothing to do", async () => {
    const { unmount } = await render(<MailingReplyThreadExample unsure />);
    await expect
      .element(
        page.getByText(
          "Unsure if your answer sent. Check jo@pauseai.uk's Sent folder in Gmail before answering again.",
        ),
      )
      .toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.reply })).toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.nothing })).toBeVisible();
    // A reply with no such answer says nothing of one.
    await unmount();
    await render(<MailingReplyThreadExample />);
    await expect.element(page.getByRole("button", { name: copy.reply })).toBeVisible();
    await expect.element(page.getByText(/Unsure if your answer sent/)).not.toBeInTheDocument();
  });

  it("says who sent our answer from the page and who marked a reply as needing nothing, with only Reply once none waits", async () => {
    await render(<MailingReplyThreadExample dealt />);
    await expect.element(page.getByText(copy.sentBy("jo@pauseai.uk"))).toBeVisible();
    const [, , marked] = exampleDealtThread.messages;
    await expect
      .element(page.getByText(copy.nothingDone("sam@pauseai.uk", staffTime(marked.dealtAt!, PAUSEAI_UK_ORGANISATION))))
      .toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.nothing })).not.toBeInTheDocument();
    // Reply stays, under their reply, the last, though it's been dealt with.
    await page.getByRole("button", { name: copy.reply }).click();
    await expect.element(page.getByRole("textbox", { name: copy.answerLabel })).toBeVisible();
  });

  it("puts Follow up under our answer when it's last, answering their latest reply", async () => {
    await render(<MailingReplyThreadExample answered />);
    await expect.element(page.getByRole("button", { name: copy.reply })).not.toBeInTheDocument();
    await page.getByRole("button", { name: copy.followUp }).click();
    const editor = page.getByRole("textbox", { name: copy.answerLabel });
    await editor.fill("Just checking Tuesday still suits.");
    await page.getByRole("button", { name: copy.send }).click();
    // To their latest reply, Polly's, the first.
    await expect
      .poll(() => page.getByRole("list", { name: "Event log" }).element().textContent)
      .toContain("answer(1, ");
  });

  it("offers no Reply to a thread with no reply of theirs", async () => {
    await render(
      <MailingReplyThread
        thread={{ ...exampleAnsweredThread, messages: [] }}
        waiting={null}
        latest={null}
        canAnswer={false}
        deal={() => Promise.resolve({ ok: true })}
        answer={() => Promise.resolve({ ok: true })}
      />,
    );
    await expect.element(page.getByRole("button", { name: copy.reply })).not.toBeInTheDocument();
  });
});
