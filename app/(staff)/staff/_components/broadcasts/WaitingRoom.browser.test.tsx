import { staffHref } from "@/lib/staff-links";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { refused } from "@/lib/form-result";
import { cameFromWords, waitingRoomCopy } from "@/lib/broadcasts/waiting-room-copy";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import { kindWords } from "@/lib/broadcasts/whatsapp-messages";
import { waitingMessageAnchor } from "@/lib/broadcasts/waiting-room";
import { staffTime } from "@/lib/staff-time";
import { mailingsCopy } from "../mailings/copy";
import { RefusalPlace } from "../ui/ResultForm";
import WaitingRoom, { CommunityLinkButton, type WaitingRoomActions } from "./WaitingRoom";
import { WaitingRoomExample } from "./WaitingRoom.gallery.client";
import {
  exampleAsked,
  exampleAskedWhy,
  exampleCounts,
  exampleDismissed,
  exampleHeld,
  exampleLetIn,
  exampleLetInByStaff,
  exampleLink,
  exampleQuestion,
  exampleStray,
  exampleStrayWaiting,
} from "./WaitingRoom.examples";

// The page's address, which the place a page says things at its top reads (RefusalPlace).
vi.mock("next/navigation", () => ({
  usePathname: () => staffHref.waitingRoom,
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({}),
}));

const copy = waitingRoomCopy.page;
const replies = broadcastsCopy.broadcastPages.replies;
const answers = mailingsCopy.answers;

/** Actions that each give `answer`, recording their forms. */
const actions = (answer: Awaited<ReturnType<WaitingRoomActions["letIn"]>> = { ok: true }) => ({
  letIn: vi.fn<WaitingRoomActions["letIn"]>(async () => answer),
  messaged: vi.fn<WaitingRoomActions["messaged"]>(async () => ({ ok: true })),
  dismiss: vi.fn<WaitingRoomActions["dismiss"]>(async () => ({ ok: true })),
  setLink: vi.fn<WaitingRoomActions["setLink"]>(async () => refused("not-a-link")),
  answer: vi.fn<WaitingRoomActions["answer"]>(async () => ({ ok: true })),
  nothing: vi.fn<WaitingRoomActions["nothing"]>(async () => ({ ok: true })),
});

describe("WaitingRoom", () => {
  it("shows the tabs, only those to check counted, and someone held, their row open: their chat, why, and the buttons, which send their id", async () => {
    const sent = actions();
    await render(
      <RefusalPlace>
        <WaitingRoom
          organisation={PAUSEAI_UK_ORGANISATION}
          viewer="jo@pauseai.uk"
          state="held"
          people={[{ ...exampleHeld, answerable: true }]}
          counts={exampleCounts}
          actions={sent}
        />
      </RefusalPlace>,
    );
    await expect.element(page.getByRole("link", { name: `${copy.tabs.held} 2` })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: copy.tabs["let-in"], exact: true }))
      .toHaveAttribute("href", `${staffHref.waitingRoom}?show=let-in`);
    await expect.element(page.getByRole("listitem", { name: "Sam" })).toBeVisible();
    await expect.element(page.getByText(`07700 900456 · ${cameFromWords("footer")}`, { exact: false })).toBeVisible();
    await expect.element(page.getByText(exampleHeld.heldWhy!, { exact: false })).toBeVisible();
    await expect.element(page.getByText(kindWords("voice")!, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: copy.letIn }).click();
    await expect.poll(() => sent.letIn.mock.calls.length).toBe(1);
    expect(sent.letIn.mock.calls[0][0].get("id")).toBe("1");
    await page.getByRole("button", { name: copy.dismiss }).click();
    await expect.poll(() => sent.dismiss.mock.calls.length).toBe(1);
  });

  it("counts those to check in orange when they're the viewer's, as the sidebar does, and grey when not", async () => {
    const { rerender } = await render(
      <WaitingRoom
        organisation={PAUSEAI_UK_ORGANISATION}
        viewer="jo@pauseai.uk"
        state="held"
        people={[exampleHeld]}
        counts={exampleCounts}
        actions={actions()}
      />,
    );
    const count = () => page.getByRole("navigation", { name: copy.tabsLabel }).getByText(String(exampleCounts.held));
    await expect.element(count()).toHaveAttribute("data-tone", "orange");
    await rerender(
      <WaitingRoom
        organisation={PAUSEAI_UK_ORGANISATION}
        viewer="jo@pauseai.uk"
        state="held"
        people={[exampleHeld]}
        counts={exampleCounts}
        waiting={{ yours: 0, others: 2 }}
        actions={actions()}
      />,
    );
    await expect.element(count()).toHaveAttribute("data-tone", "grey");
    await rerender(
      <WaitingRoom
        organisation={PAUSEAI_UK_ORGANISATION}
        viewer="jo@pauseai.uk"
        state="held"
        people={[exampleHeld]}
        counts={exampleCounts}
        waiting={{ yours: 1, others: 1 }}
        actions={actions()}
      />,
    );
    await expect.element(count()).toHaveAttribute("data-tone", "orange");
  });

  it("says WhatsApp won't take a reply to someone held who last wrote over a day ago, and offers none", async () => {
    await render(
      <WaitingRoom
        organisation={PAUSEAI_UK_ORGANISATION}
        viewer="jo@pauseai.uk"
        state="held"
        people={[exampleHeld]}
        counts={exampleCounts}
        actions={actions()}
      />,
    );
    await expect.element(page.getByText(replies.windowClosed, { exact: false })).toBeVisible();
    expect(page.getByRole("button", { name: answers.reply }).elements()).toHaveLength(0);
  });

  it("answers someone held, while WhatsApp takes it, sending their id and our words, each reply on the end of the chat", async () => {
    const sent = actions();
    const held = { ...exampleHeld, answerable: true };
    const screen = (person: typeof held) => (
      <WaitingRoom
        organisation={PAUSEAI_UK_ORGANISATION}
        viewer="jo@pauseai.uk"
        state="held"
        people={[person]}
        counts={exampleCounts}
        actions={sent}
      />
    );
    const { rerender } = await render(screen(held));
    // Reply, then, once one has gone, Follow up.
    for (const [button, words] of [
      [answers.reply, "What brings you to PauseAI?"],
      [answers.followUp, "Or just say hi again!"],
    ]) {
      await page.getByRole("button", { name: button }).click();
      await page.getByRole("textbox", { name: answers.answerLabel }).fill(words);
      await page.getByRole("button", { name: answers.send }).click();
      await expect.element(page.getByText(words, { exact: true })).toBeVisible();
    }
    // Each says who sent it, the viewer, as soon as it's on the chat.
    expect(page.getByText(answers.sentBy("jo@pauseai.uk"), { exact: false }).elements()).toHaveLength(2);
    expect(sent.answer.mock.calls[0][0]).toBe(1);
    expect(JSON.stringify(sent.answer.mock.calls[0][2])).toContain("What brings you to PauseAI?");
    // Approve and Reject stay beside Reply.
    await expect.element(page.getByRole("button", { name: copy.letIn })).toBeVisible();
    // Once the page loads the chat with them in, each is shown once.
    const kept = ["What brings you to PauseAI?", "Or just say hi again!"].map((body, i) => ({
      id: 100 + i,
      at: held.askedAt,
      ours: true,
      kind: null,
      body,
      sentBy: "jo@pauseai.uk",
      receipt: { kind: "sent" } as const,
    }));
    await rerender(screen({ ...held, messages: [...held.messages, ...kept] }));
    expect(page.getByText("Or just say hi again!", { exact: true }).elements()).toHaveLength(1);
  });

  it("offers Follow up once someone let in is answered from here, and no Nothing to do", async () => {
    await render(
      <RefusalPlace>
        <WaitingRoom
          organisation={PAUSEAI_UK_ORGANISATION}
          viewer="jo@pauseai.uk"
          state="held"
          people={[exampleQuestion]}
          counts={exampleCounts}
          actions={actions()}
        />
      </RefusalPlace>,
    );
    await page.getByRole("button", { name: answers.reply }).click();
    await page.getByRole("textbox", { name: answers.answerLabel }).fill("Yes, PauseAI Leeds meets monthly.");
    await page.getByRole("button", { name: answers.send }).click();
    await expect.element(page.getByRole("button", { name: answers.followUp })).toBeVisible();
    expect(page.getByRole("button", { name: replies.nothing }).elements()).toHaveLength(0);
  });

  it("offers someone let in whom nothing waits on Follow up alone, while WhatsApp takes it, sending their id", async () => {
    const sent = actions();
    const letIn = { ...exampleLetIn, answerable: true };
    await render(
      <WaitingRoom
        organisation={PAUSEAI_UK_ORGANISATION}
        viewer="jo@pauseai.uk"
        state="let-in"
        people={[letIn]}
        counts={exampleCounts}
        actions={sent}
      />,
    );
    await page.getByText("I'm a mum of two and AI scares me. LS6 1AA", { exact: true }).first().click();
    expect(page.getByRole("button", { name: answers.reply }).elements()).toHaveLength(0);
    expect(page.getByRole("button", { name: replies.nothing }).elements()).toHaveLength(0);
    await page.getByRole("button", { name: answers.followUp }).click();
    await page.getByRole("textbox", { name: answers.answerLabel }).fill("The Leeds group meets on Thursday.");
    await page.getByRole("button", { name: answers.send }).click();
    await expect.element(page.getByText("The Leeds group meets on Thursday.", { exact: true })).toBeVisible();
    expect(sent.answer.mock.calls[0][0]).toBe(letIn.id);
  });

  it("says WhatsApp won't take a follow-up to someone let in who last wrote over a day ago, and offers none", async () => {
    await render(
      <WaitingRoom
        organisation={PAUSEAI_UK_ORGANISATION}
        viewer="jo@pauseai.uk"
        state="let-in"
        people={[exampleLetIn]}
        counts={exampleCounts}
        actions={actions()}
      />,
    );
    await page.getByText("I'm a mum of two and AI scares me. LS6 1AA", { exact: true }).first().click();
    await expect.element(page.getByText(replies.windowClosed)).toBeVisible();
    expect(page.getByRole("button", { name: answers.followUp }).elements()).toHaveLength(0);
  });

  it("offers someone gone quiet Follow up, quiet, after Approve and Reject", async () => {
    const sent = actions();
    await render(
      <WaitingRoom
        organisation={PAUSEAI_UK_ORGANISATION}
        viewer="jo@pauseai.uk"
        state="asked"
        people={[{ ...exampleAsked, answerable: true }]}
        counts={exampleCounts}
        actions={sent}
      />,
    );
    await page.getByText(copy.noReply).click();
    await expect.element(page.getByRole("button", { name: copy.letIn })).toBeVisible();
    await page.getByRole("button", { name: answers.followUp }).click();
    await page.getByRole("textbox", { name: answers.answerLabel }).fill("Still keen to join?");
    await page.getByRole("button", { name: answers.send }).click();
    await expect.poll(() => sent.answer.mock.calls.length).toBe(1);
  });

  it("shows someone held whom staff have asked why, gone quiet: their row closed, then Follow up beside Approve", async () => {
    await render(
      <WaitingRoom
        organisation={PAUSEAI_UK_ORGANISATION}
        viewer="jo@pauseai.uk"
        state="asked"
        people={[exampleAskedWhy]}
        counts={exampleCounts}
        actions={actions()}
      />,
    );
    await expect.element(page.getByText(exampleAskedWhy.heldWhy!, { exact: false })).not.toBeVisible();
    await page.getByText("hi", { exact: true }).first().click();
    await expect.element(page.getByRole("button", { name: copy.letIn })).toBeVisible();
    await expect.element(page.getByRole("button", { name: answers.followUp })).toBeVisible();
  });

  it("says who sent each of our messages before its time, the site's as automatic, and only the time on theirs", async () => {
    const [theirs, welcome, , ours] = exampleAskedWhy.messages;
    const when = (message: { at: Date }) => staffTime(message.at, PAUSEAI_UK_ORGANISATION);
    await render(
      <WaitingRoom
        organisation={PAUSEAI_UK_ORGANISATION}
        viewer="jo@pauseai.uk"
        state="asked"
        people={[exampleAskedWhy]}
        counts={exampleCounts}
        actions={actions()}
      />,
    );
    await page.getByText("hi", { exact: true }).first().click();
    await expect.element(page.getByText(`${answers.sentBy("jo@pauseai.uk")} · ${when(ours)}`)).toBeVisible();
    await expect.element(page.getByText(`${replies.sentAutomatically} · ${when(welcome)}`)).toBeVisible();
    // Theirs: its time alone, in the chat and in the row's summary.
    expect(page.getByText(when(theirs), { exact: true }).elements()).toHaveLength(2);
  });

  it("opens the row a link asks for, each message with an anchor to link to", async () => {
    await render(
      <WaitingRoom
        organisation={PAUSEAI_UK_ORGANISATION}
        viewer="jo@pauseai.uk"
        opened={exampleAskedWhy.id}
        state="asked"
        people={[exampleAsked, exampleAskedWhy]}
        counts={exampleCounts}
        actions={actions()}
      />,
    );
    const [, , , ours] = exampleAskedWhy.messages;
    const bubble = document.getElementById(waitingMessageAnchor(ours.id));
    expect(bubble?.textContent).toContain(ours.body);
    expect(bubble?.closest("details")?.open).toBe(true);
    // Gone quiet, not linked to: closed.
    const welcome = document.getElementById(waitingMessageAnchor(exampleAsked.messages[1].id));
    expect(welcome?.closest("details")?.open).toBe(false);
  });

  it("leaves the chat as it was when a reply doesn't go", async () => {
    const sent = { ...actions(), answer: vi.fn<WaitingRoomActions["answer"]>(async () => refused("failed")) };
    await render(
      <WaitingRoom
        organisation={PAUSEAI_UK_ORGANISATION}
        viewer="jo@pauseai.uk"
        state="held"
        people={[{ ...exampleHeld, answerable: true }]}
        counts={exampleCounts}
        actions={sent}
      />,
    );
    await page.getByRole("button", { name: answers.reply }).click();
    await page.getByRole("textbox", { name: answers.answerLabel }).fill("Hello?");
    await page.getByRole("button", { name: answers.send }).click();
    await expect.element(page.getByText(answers.notSent.failed)).toBeVisible();
    // The words are in the box, still open, and nowhere in the chat.
    expect(page.getByText("Hello?", { exact: true }).elements()).toHaveLength(1);
  });

  it("shows someone let in who wrote again among those to check, their row open, with Reply and Nothing to do", async () => {
    const sent = actions();
    await render(
      <RefusalPlace>
        <WaitingRoom
          organisation={PAUSEAI_UK_ORGANISATION}
          viewer="jo@pauseai.uk"
          state="held"
          people={[exampleQuestion]}
          counts={exampleCounts}
          actions={sent}
        />
      </RefusalPlace>,
    );
    // Their row's second line is what they've said since our last message.
    await expect
      .element(page.getByText("Thanks! Is there a group that meets in Leeds?", { exact: true }).first())
      .toBeVisible();
    await expect.element(page.getByRole("button", { name: answers.reply })).toBeVisible();
    expect(page.getByRole("button", { name: copy.letIn }).elements()).toHaveLength(0);
    await page.getByRole("button", { name: replies.nothing }).click();
    await expect.poll(() => sent.nothing.mock.calls.length).toBe(1);
    expect(sent.nothing.mock.calls[0][0].get("id")).toBe("6");
  });

  it("shows a stray number on its tab by its first message, its chat, and no Approve or Reject, as it hasn't asked to join", async () => {
    await render(
      <WaitingRoom
        organisation={PAUSEAI_UK_ORGANISATION}
        viewer="jo@pauseai.uk"
        state="stray"
        people={[exampleStray]}
        counts={exampleCounts}
        actions={actions()}
      />,
    );
    await expect.element(page.getByRole("link", { name: copy.tabs.stray, exact: true })).toBeVisible();
    await expect.element(page.getByText("Is the march still on if it rains?", { exact: true }).first()).toBeVisible();
    expect(page.getByRole("button", { name: copy.letIn }).elements()).toHaveLength(0);
    expect(page.getByRole("button", { name: copy.dismiss }).elements()).toHaveLength(0);
  });

  it("shows a stray number waiting among those to check, its row open, with Reply and Nothing to do", async () => {
    const sent = actions();
    await render(
      <RefusalPlace>
        <WaitingRoom
          organisation={PAUSEAI_UK_ORGANISATION}
          viewer="jo@pauseai.uk"
          state="held"
          people={[exampleStrayWaiting]}
          counts={exampleCounts}
          actions={sent}
        />
      </RefusalPlace>,
    );
    await expect.element(page.getByRole("button", { name: answers.reply })).toBeVisible();
    await expect.element(page.getByText(copy.strayWhy)).toBeVisible();
    expect(page.getByRole("button", { name: copy.letIn }).elements()).toHaveLength(0);
    await page.getByRole("button", { name: replies.nothing }).click();
    await expect.poll(() => sent.nothing.mock.calls.length).toBe(1);
    expect(sent.nothing.mock.calls[0][0].get("id")).toBe("9");
  });

  it("says why it couldn't let someone in", async () => {
    const sent = actions(refused("no-link"));
    await render(
      <RefusalPlace>
        <WaitingRoom
          organisation={PAUSEAI_UK_ORGANISATION}
          viewer="jo@pauseai.uk"
          state="asked"
          people={[{ ...exampleAsked, answerable: true }]}
          counts={{ ...exampleCounts, held: 0 }}
          actions={sent}
        />
      </RefusalPlace>,
    );
    // Nobody held: that tab has no count. Someone who hasn't replied says so, their row closed till it's opened.
    await expect.element(page.getByRole("link", { name: copy.tabs.held, exact: true })).toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.letIn })).not.toBeInTheDocument();
    await page.getByText(copy.noReply).click();
    await page.getByRole("button", { name: copy.letIn }).click();
    await expect.element(page.getByText(copy.refused["no-link"])).toBeVisible();
  });

  it("says who let someone in, the check or a staff member, and that the link waits, with their reply and supporter page", async () => {
    await render(
      <WaitingRoom
        organisation={PAUSEAI_UK_ORGANISATION}
        viewer="jo@pauseai.uk"
        state="let-in"
        people={[exampleLetIn, exampleLetInByStaff]}
        counts={exampleCounts}
        actions={actions()}
      />,
    );
    await expect
      .element(page.getByText(copy.letInByCheck(staffTime(exampleLetIn.decidedAt!, PAUSEAI_UK_ORGANISATION))))
      .not.toBeVisible();
    // A closed row's second line is their reply, and opening it shows the rest.
    // A closed row's second line comes before the same words in its chat.
    await page.getByText("I'm a mum of two and AI scares me. LS6 1AA", { exact: true }).first().click();
    await page.getByText("Je suis inquiète.", { exact: true }).first().click();
    await expect
      .element(page.getByText(copy.letInByCheck(staffTime(exampleLetIn.decidedAt!, PAUSEAI_UK_ORGANISATION))))
      .toBeVisible();
    await expect.element(page.getByText(copy.linkNotSent)).toBeVisible();
    await expect.element(page.getByRole("listitem", { name: "06 12 34 56 78" })).not.toBeInTheDocument();
    await expect.element(page.getByRole("listitem", { name: "+33612345678" })).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Jane" })).toHaveAttribute("href", staffHref.supporter(7));
    expect(page.getByRole("button", { name: copy.letIn }).elements()).toHaveLength(0);
  });

  it("says when the check couldn't say why someone was held", async () => {
    await render(
      <WaitingRoom
        organisation={PAUSEAI_UK_ORGANISATION}
        viewer="jo@pauseai.uk"
        state="held"
        people={[{ ...exampleHeld, heldWhy: null }]}
        counts={exampleCounts}
        actions={actions()}
      />,
    );
    await expect.element(page.getByText(copy.heldUnasked, { exact: false })).toBeVisible();
  });

  it("cuts a long reply short on its row, a voice message by what it was", async () => {
    const long = `${"Worried about AI ".repeat(12)}and more`;
    await render(
      <WaitingRoom
        organisation={PAUSEAI_UK_ORGANISATION}
        viewer="jo@pauseai.uk"
        state="let-in"
        people={[
          {
            ...exampleLetIn,
            messages: [
              ...exampleLetIn.messages.slice(0, 2),
              { id: 90, at: exampleLetIn.askedAt, ours: false, kind: "voice", body: null, sentBy: null, receipt: null },
              { id: 91, at: exampleLetIn.askedAt, ours: false, kind: null, body: long, sentBy: null, receipt: null },
            ],
          },
        ]}
        counts={exampleCounts}
        actions={actions()}
      />,
    );
    await expect
      .element(page.getByText(new RegExp(`^${kindWords("voice")} (Worried about AI )+[A-Za-z ]*…$`)))
      .toBeVisible();
  });

  it("says who dismissed someone, and that there's nobody on an empty tab", async () => {
    await render(<WaitingRoomExample state="dismissed" people={[exampleDismissed]} link={exampleLink} />);
    await expect.element(page.getByText("Crypto Gains")).toBeVisible();
    await render(<WaitingRoomExample state="held" people={[]} />);
    await expect.element(page.getByText(copy.none.held)).toBeVisible();
  });
});

describe("messaging someone from a staff member's own WhatsApp, once it's over a day since they last wrote", () => {
  const typed = `?text=${encodeURIComponent(waitingRoomCopy.texts.link(exampleLink.link))}`;
  const room = (state: "held" | "let-in", person: typeof exampleHeld, link?: typeof exampleLink, sent = actions()) => (
    <WaitingRoom
      organisation={PAUSEAI_UK_ORGANISATION}
      viewer="jo@pauseai.uk"
      state={state}
      people={[person]}
      opened={person.id}
      link={link}
      counts={exampleCounts}
      actions={sent}
    />
  );
  const button = page.getByRole("link", { name: copy.message });

  it("takes Approve's place, beside Reject, opening a chat with them, the community's link typed once one is set", async () => {
    const { rerender } = await render(room("held", exampleHeld, exampleLink));
    await expect.element(button).toHaveAttribute("href", `https://wa.me/447700900456${typed}`);
    await expect.element(button).toHaveAttribute("target", "_blank");
    await expect.element(page.getByText(`${replies.windowClosed} ${copy.messageInstead}`)).toBeVisible();
    expect(page.getByRole("button", { name: copy.letIn }).elements()).toHaveLength(0);
    await expect.element(page.getByRole("button", { name: copy.dismiss })).toBeVisible();
    await rerender(room("held", exampleHeld));
    await expect.element(button).toHaveAttribute("href", "https://wa.me/447700900456");
  });

  it("sends their id as the chat opens, to approve them and record who messaged them", async () => {
    const sent = actions();
    await render(room("held", exampleHeld, exampleLink, sent));
    // The browser is kept from leaving for WhatsApp.
    const stay = (event: Event) => event.preventDefault();
    window.addEventListener("click", stay);
    await button.click();
    window.removeEventListener("click", stay);
    await expect.poll(() => sent.messaged.mock.calls.length).toBe(1);
    expect(sent.messaged.mock.calls[0][0].get("id")).toBe(String(exampleHeld.id));
    expect(sent.letIn).not.toHaveBeenCalled();
  });

  it("says who messaged someone approved, and when, in place of saying the link wasn't sent", async () => {
    const at = exampleLetInByStaff.decidedAt!;
    const { rerender } = await render(room("let-in", exampleLetInByStaff, exampleLink));
    await expect.element(page.getByText(copy.linkNotSent)).toBeVisible();
    await rerender(
      room("let-in", { ...exampleLetInByStaff, messagedBy: "jo@pauseai.uk", messagedAt: at }, exampleLink),
    );
    await expect
      .element(page.getByText(copy.messagedBy("jo@pauseai.uk", staffTime(at, PAUSEAI_UK_ORGANISATION))))
      .toBeVisible();
    expect(page.getByText(copy.linkNotSent).elements()).toHaveLength(0);
    await expect.element(button).toBeVisible();
  });

  it("is there for someone approved whom the link didn't reach, and not for one it did", async () => {
    const { rerender } = await render(room("let-in", exampleLetInByStaff, exampleLink));
    await expect.element(button).toHaveAttribute("href", `https://wa.me/33612345678${typed}`);
    await rerender(room("let-in", { ...exampleLetInByStaff, linkSentAt: exampleLetInByStaff.decidedAt }, exampleLink));
    expect(button.elements()).toHaveLength(0);
  });
});

describe("CommunityLinkButton", () => {
  it("opens on the link, without its https://, and who set it; refuses one that isn't a link, and closes once one's saved", async () => {
    const setLink = vi
      .fn<WaitingRoomActions["setLink"]>()
      .mockResolvedValueOnce(refused("not-a-link"))
      .mockResolvedValueOnce({ ok: true });
    await render(
      <RefusalPlace>
        <CommunityLinkButton organisation={PAUSEAI_UK_ORGANISATION} link={exampleLink} setLink={setLink} />
      </RefusalPlace>,
    );
    await page.getByRole("button", { name: copy.link.title }).click();
    await expect.element(page.getByText("chat.whatsapp.com/ExampleInvite", { exact: true })).toBeVisible();
    const field = page.getByRole("textbox", { name: copy.link.label });
    await field.fill("https://example.com/x");
    await page.getByRole("button", { name: copy.link.save }).click();
    await expect.element(page.getByText(copy.refused["not-a-link"])).toBeVisible();
    await field.fill("https://chat.whatsapp.com/New");
    await page.getByRole("button", { name: copy.link.save }).click();
    // Saved, the bubble closes.
    await expect.poll(() => document.querySelector("[popover]")?.matches(":popover-open")).toBe(false);
    expect(setLink.mock.calls[1][0].get("link")).toBe("https://chat.whatsapp.com/New");
  });

  it("cuts a long link short, with … that unfolds the whole of it", async () => {
    const long = "https://chat.whatsapp.com/ExampleInviteThatGoesOnAndOnPastTheBubble";
    await render(
      <CommunityLinkButton
        organisation={PAUSEAI_UK_ORGANISATION}
        link={{ ...exampleLink, link: long }}
        setLink={vi.fn()}
      />,
    );
    await page.getByRole("button", { name: copy.link.title }).click();
    const whole = page.getByText(long.replace("https://", ""), { exact: true });
    await expect.element(whole).not.toBeVisible();
    await page.getByText("…").click();
    await expect.element(whole).toBeVisible();
  });

  it("asks for a link while none is set", async () => {
    await render(<CommunityLinkButton organisation={PAUSEAI_UK_ORGANISATION} setLink={vi.fn()} />);
    await page.getByRole("button", { name: copy.link.set }).click();
    await expect.element(page.getByRole("textbox", { name: copy.link.label })).toBeVisible();
  });
});
