import { staffHref } from "@/lib/staff-links";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { PROVIDERS } from "@/lib/providers";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import type { WhatsAppTemplate, WhatsAppVariant, WrittenBroadcast } from "@/lib/broadcasts/written.server";
import { staffWhen, staffTime } from "@/lib/staff-time";
import { HAS_MP, textCost } from "@/lib/broadcasts/broadcasts";
import { SENDING_DAYS } from "@/lib/broadcasts/days";
import { GMAIL_DAILY_LIMIT } from "@/lib/email/gmail-connect";
import { chooseDay } from "@/tests/browser/date-picker";
import { addDays, shortDay, today } from "@/lib/calendar-days";
import { navigation } from "@/tests/browser/navigation";
import { EMPTY_MAILING_DOC, type MailingDoc } from "@/lib/mailings/doc";
import { TEMPLATE_FOOTER } from "@/lib/broadcasts/whatsapp-template";
import { MOST_PICTURE_BYTES } from "@/lib/broadcasts/text-parts";
import { UnrecognizedActionError } from "next/dist/client/components/unrecognized-action-error";
import BroadcastWriter from "./BroadcastWriter";
import type { BroadcastWriterActions } from "./useBroadcastDraft";
import { templateOption } from "./TemplateWriter";
import ChannelWriter from "./ChannelWriter";
import {
  exampleBroadcastData,
  exampleBroadcastEmail,
  exampleBroadcastText,
  exampleLinkCard,
  examplePictureId,
  examplePlace,
  exampleTemplate,
  exampleTemplates,
  exampleTextSender,
  exampleTextWords,
  exampleVariant,
  onTemplate,
} from "./BroadcastWriter.examples";
import { supportersCopy } from "../supporters/copy";
import { mailingsCopy } from "../mailings/copy";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import { BroadcastWriterExample } from "./BroadcastWriter.gallery.client";
import { tipped, tipOf } from "@/tests/browser/tip";

const { leavePage, toldPage } = vi.hoisted(() => ({ leavePage: vi.fn(), toldPage: vi.fn() }));
vi.mock("@/lib/leave-page.client", () => ({ leavePage }));
// What the writer says at the top of the page, which the signed-in layout shows (RefusalPlace).
vi.mock("../ui/ResultForm", async (original) => ({
  ...(await original<typeof import("../ui/ResultForm")>()),
  useTellPage: () => toldPage,
}));
afterEach(() => {
  leavePage.mockClear();
  toldPage.mockClear();
});

const copy = broadcastsCopy.broadcastPages;
const WAIT = { timeout: 3000 };

function fakeActions() {
  let version = 4;
  const action = (answer: () => unknown) => vi.fn<(...args: unknown[]) => Promise<unknown>>(async () => answer());
  return {
    save: action(() => ({ ok: true, version: ++version })),
    attach: action(() => ({ ok: true, version: ++version, attachments: [] })),
    detach: action(() => ({ ok: true, version: ++version, attachments: [] })),
    sendTest: action(() => ({ ok: true, to: "me@pauseai.uk" })),
    schedule: action(() => ({ ok: true })),
    deleteDraft: vi.fn(async () => ({ ok: true })),
    changeConsent: action(() => ({ ok: true, version: ++version })),
    create: vi.fn(async () => ({ ok: true })),
    submitTemplate: action(() => ({ ok: true })),
    withdrawTemplate: action(() => ({ ok: true })),
    deleteTemplate: action(() => ({ ok: true })),
    linkCard: vi.fn(async (url: string) => ({
      ok: true,
      card: url === "https://pauseai.uk/march" ? exampleLinkCard : null,
    })),
    findPlaces: vi.fn(async () => ({ ok: true, places: [examplePlace] })),
    uploadPicture: action(() => ({ ok: true, pictureId: examplePictureId })),
  };
}

/** What a Server Action throws when a deploy since the page opened has taken it away. */
const gone = () => new UnrecognizedActionError('Server Action "x" was not found on the server.');

/** What a Server Action rejects with when the server threw: a digest, so the site isn't told of it again. */
const thrown = () => Object.assign(new Error("An error occurred in the Server Components render."), { digest: "1" });

async function renderWriter(props: Partial<Parameters<typeof BroadcastWriter>[0]> = {}) {
  const actions = fakeActions();
  await render(
    <BroadcastWriter
      data={exampleBroadcastData}
      draft={exampleBroadcastEmail}
      who={<p>Who</p>}
      actions={actions as unknown as BroadcastWriterActions}
      {...props}
    />,
  );
  return actions;
}

const button = (name: string | RegExp) => page.getByRole("button", { name });

/**
 * Presses a button from the keyboard once it shows: focused, then Enter. A
 * pointer press goes to wherever the button was when it was aimed, so with
 * the page still moving under it, it can land on what's there instead (the
 * preview, or the page itself), which closes a menu or puts a confirming
 * button back.
 */
const pressByKey = async (target: ReturnType<typeof button>) => {
  await expect.element(target).toBeVisible();
  (target.element() as HTMLElement).focus();
  await userEvent.keyboard("{Enter}");
};

/** A text's words, plain, on one line. */
const saying = (text: string): MailingDoc => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

// A draft WhatsApp broadcast on the first approved template, as the site reads one.
const [marchTemplate] = exampleTemplates;
const onMarch = onTemplate(exampleBroadcastText, marchTemplate);
// One with new words, not sent to WhatsApp.
const newWords = { ...exampleBroadcastText, title: "Hi there", body: exampleTextWords };
// Those words sent: a template of the draft's own, whose one variant WhatsApp is reviewing.
const sentTemplate = exampleTemplate(
  8,
  "Hi there",
  {},
  { body: exampleTextWords, status: "pending", approvedAt: null },
);
const waitingDraft = onTemplate(exampleBroadcastText, sentTemplate);
// And taken back: the variant not sent, with no name at WhatsApp.
const takenBack = { ...waitingDraft, variant: { ...sentTemplate.default, status: "draft" as const, name: null } };

describe("BroadcastWriter's Consent", () => {
  const lists = supportersCopy.supporters.filters.lists;
  const going = supportersCopy.supporters.detail.permissions.going;
  const LUMA = "email:newsletter:yes email:events:yes";
  // Email or text, one of two lozenges; Said yes to, one of the channel's lists, a lozenge each.
  const group = (name: string) => page.getByRole("radiogroup", { name }).last();
  const radios = (name: string) =>
    [...group(name).element().querySelectorAll<HTMLButtonElement>("button[role=radio]")].map((one) => [
      one.textContent,
      one.getAttribute("aria-checked") === "true",
      one.disabled,
    ]);
  const choose = (within: string, name: string) => group(within).getByRole("radio", { name, exact: true }).click();

  it("asks email or text, then offers that channel's lists in a row, its own chosen, the other channel shut once it has words", async () => {
    await renderWriter();
    expect(radios(copy.consentChannel)).toEqual([
      [copy.channels.email, true, false],
      [copy.channels.text, false, true],
    ]);
    expect(radios(copy.facts.list)).toEqual([
      [lists.updates, true, false],
      [lists["updates-luma"], false, false],
      [lists.volunteering, false, false],
      // Last, under no consent: those going to events.
      [going.name, false, false],
    ]);
    // One list at a time, with what each means beside them.
    expect(page.getByRole("button", { name: staffVocabulary.filters.addChoice }).query()).toBeNull();
    await expect
      .element(
        page.getByRole("button", {
          name: supportersCopy.supporters.detail.permissions.listHelp(lists.volunteering),
        }),
      )
      .toBeVisible();
  });

  it("makes a draft an event message by the list of those going, whose ? says what it means", async () => {
    const actions = await renderWriter();
    await choose(copy.facts.list, going.name);
    await vi.waitFor(() => expect(actions.changeConsent).toHaveBeenCalledWith(3, "email:going"), WAIT);
    await page.getByRole("button", { name: supportersCopy.supporters.detail.permissions.listHelp(going.name) }).click();
    await expect.element(page.getByText(going.about)).toBeVisible();
  });

  it("counts everyone going for an event message, and those of them on none of our lists, and asks for an event while it has none", async () => {
    const toEvent = { list: "supporters" as const, params: { event: "evt-1" } };
    const draft = { ...exampleBroadcastEmail, topics: [], filter: toEvent };
    await renderWriter({ draft, data: { ...exampleBroadcastData, filter: toEvent, count: 212, offLists: 9 } });
    expect(radios(copy.facts.list).map(([, on]) => on)).toEqual([false, false, false, true]);
    await expect.element(page.getByText(copy.willGetGoing(212, 9, "email", 1))).toBeVisible();
    await expect.element(page.getByRole("link", { name: mailingsCopy.mailingPages.changeWho })).toBeVisible();
    expect(page.getByText(copy.problems["no-events"]).query()).toBeNull();
  });

  it("asks an event message with no event to choose one, by the button to the list and where it says what stops it", async () => {
    const none = { list: "supporters" as const, params: {} };
    const draft = { ...exampleBroadcastEmail, topics: [], filter: none };
    await renderWriter({ draft, data: { ...exampleBroadcastData, filter: none, count: 0, offLists: 0 } });
    await expect.element(page.getByRole("link", { name: copy.chooseEvents })).toBeVisible();
    await expect.element(page.getByText(copy.problems["no-events"])).toBeVisible();
    await expect.element(page.getByText(copy.willGetGoing(0, 0, "email", 0))).toBeVisible();
    expect(page.getByText(copy.problems["no-recipients"]).query()).toBeNull();
  });

  it("swaps its list for another, but not for the one it has", async () => {
    const actions = await renderWriter();
    await choose(copy.facts.list, lists.updates);
    await choose(copy.facts.list, lists["updates-luma"]);
    await vi.waitFor(() => expect(actions.changeConsent).toHaveBeenCalledWith(3, LUMA), WAIT);
    expect(actions.changeConsent).toHaveBeenCalledTimes(1);
  });

  it("has none chosen for topics that are no list, as from before the lists, and takes one in their place", async () => {
    const actions = await renderWriter({
      draft: {
        ...exampleBroadcastEmail,
        topics: ["newsletter", "events", "volunteering"],
        filter: {
          list: "supporters",
          params: { contact: ["email:newsletter:yes", "email:events:yes", "email:volunteering:yes"] },
        },
      },
    });
    expect(radios(copy.facts.list).map(([, on]) => on)).toEqual([false, false, false, false]);
    await choose(copy.facts.list, lists.volunteering);
    await vi.waitFor(() => expect(actions.changeConsent).toHaveBeenCalledWith(3, "email:volunteering:yes"), WAIT);
  });

  it("offers either channel to one with no words of its own, showing the other's lists without changing it", async () => {
    const actions = await renderWriter({ draft: { ...exampleBroadcastEmail, subject: "", body: EMPTY_MAILING_DOC } });
    await choose(copy.consentChannel, copy.channels.text);
    await vi.waitFor(
      () =>
        expect(radios(copy.facts.list).map(([name]) => name)).toEqual([
          lists.updates,
          lists["updates-luma"],
          lists.volunteering,
          going.name,
        ]),
      WAIT,
    );
    expect(radios(copy.facts.list).every(([, checked, disabled]) => !checked && !disabled)).toBe(true);
    expect(actions.changeConsent).not.toHaveBeenCalled();
  });

  it("changes the Consent, whose action brings the page back, so it isn't fetched again", async () => {
    const actions = await renderWriter();
    const refreshes = navigation.refreshes;
    await choose(copy.facts.list, lists["updates-luma"]);
    await vi.waitFor(() => expect(actions.changeConsent).toHaveBeenCalledWith(3, LUMA), WAIT);
    expect(actions.changeConsent).toHaveBeenCalledTimes(1);
    expect(navigation.refreshes).toBe(refreshes);
    expect(toldPage).not.toHaveBeenCalled();
  });

  it("says at the page's top that a draft has gone, or is no longer one, when its Consent can't change, and goes back to its own", async () => {
    const actions = await renderWriter();
    actions.changeConsent.mockResolvedValue({ ok: false, reason: "gone" });
    await choose(copy.facts.list, lists.volunteering);
    await expect.poll(() => toldPage.mock.calls, WAIT).toEqual([[copy.refusals.draft.gone]]);
    await vi.waitFor(
      () => expect(radios(copy.facts.list).map(([, on]) => on)).toEqual([true, false, false, false]),
      WAIT,
    );
    expect(page.getByText(mailingsCopy.mailingPages.saveStates.conflict).query()).toBeNull();
    expect(page.getByText(staffVocabulary.notDone).query()).toBeNull();
  });

  it("says a draft changed elsewhere when its Consent can't change as it has words now, as a save refused for that does", async () => {
    const actions = await renderWriter();
    actions.changeConsent.mockResolvedValue({ ok: false, reason: "conflict" });
    await choose(copy.facts.list, lists.volunteering);
    await expect.element(page.getByText(mailingsCopy.mailingPages.saveStates.conflict), WAIT).toBeVisible();
    await vi.waitFor(
      () => expect(radios(copy.facts.list).map(([, on]) => on)).toEqual([true, false, false, false]),
      WAIT,
    );
    expect(toldPage).not.toHaveBeenCalled();
  });

  it("says under the lists when a Consent's change broke, and goes back to the draft's own", async () => {
    const actions = await renderWriter();
    actions.changeConsent.mockRejectedValueOnce(thrown());
    await choose(copy.facts.list, lists.volunteering);
    await expect.element(page.getByRole("alert").filter({ hasText: staffVocabulary.notDone }), WAIT).toBeVisible();
    await vi.waitFor(
      () => expect(radios(copy.facts.list).map(([, on]) => on)).toEqual([true, false, false, false]),
      WAIT,
    );
    // The next one tried takes it away.
    await choose(copy.facts.list, lists.volunteering);
    await vi.waitFor(() => expect(actions.changeConsent).toHaveBeenCalledTimes(2), WAIT);
    await expect.element(page.getByText(staffVocabulary.notDone)).not.toBeInTheDocument();
  });

  it("saves what's typed after changing the Consent, at the version the change made", async () => {
    const actions = await renderWriter();
    // As the server does: each change makes a new version, and a save at any other is refused.
    let version = 4;
    actions.changeConsent.mockImplementation(async () => ({ ok: true, version: ++version }));
    actions.save.mockImplementation(async (_id, at) =>
      at === version ? { ok: true, version: ++version } : { ok: false, reason: "conflict" },
    );
    await choose(copy.facts.list, lists["updates-luma"]);
    await vi.waitFor(() => expect(actions.changeConsent).toHaveBeenCalled(), WAIT);
    await page.getByLabelText(copy.subject).fill("After the change");
    await expect.element(page.getByText(mailingsCopy.mailingPages.savePill.saved), WAIT).toBeInTheDocument();
    expect(page.getByText(mailingsCopy.mailingPages.saveStates.conflict).query()).toBeNull();
  });

  it("saves what's typed while the Consent changes once it has, at the version the change made", async () => {
    const actions = await renderWriter();
    // As Next and the server do: an action waits for the one before it, each change makes a new version, and a
    // save at any other is refused.
    let version = 4;
    let done = () => {};
    let before: Promise<unknown> = Promise.resolve();
    const inTurn = (run: () => unknown) => (before = before.then(run));
    actions.changeConsent.mockImplementation(() =>
      inTurn(() => new Promise((resolve) => (done = () => resolve({ ok: true, version: ++version })))),
    );
    actions.save.mockImplementation((_id, at) =>
      inTurn(() => (at === version ? { ok: true, version: ++version } : { ok: false, reason: "conflict" })),
    );
    await choose(copy.facts.list, lists["updates-luma"]);
    await vi.waitFor(() => expect(actions.changeConsent).toHaveBeenCalled(), WAIT);
    await page.getByLabelText(copy.subject).fill("While it changes");
    // Longer than a change waits to be saved.
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(actions.save).not.toHaveBeenCalled();
    done();
    await vi.waitFor(() => expect(actions.save).toHaveBeenCalledWith(3, 5, { subject: "While it changes" }), WAIT);
    await expect.element(page.getByText(mailingsCopy.mailingPages.savePill.saved), WAIT).toBeInTheDocument();
    expect(page.getByText(mailingsCopy.mailingPages.saveStates.conflict).query()).toBeNull();
  });

  it("shows the list pressed as chosen at once, and Calculating by the title, a spinner in place of the count and Schedule off, till its change is done", async () => {
    let done = () => {};
    const slow = () => new Promise((resolve) => (done = () => resolve({ ok: true, version: 5 })));
    const chosen = () =>
      radios(copy.facts.list)
        .filter(([, on]) => on)
        .map(([name]) => name);
    const calculating = () => page.getByText(mailingsCopy.mailingPages.savePill.calculating).query();
    const count = () => page.getByText(copy.willGet(412, "email")).query();
    const counting = () => page.getByText(copy.counting).query();
    const actions = await renderWriter();
    actions.changeConsent.mockImplementation(slow);
    expect(chosen()).toEqual([lists.updates]);
    expect(calculating()).toBeNull();
    expect(counting()).toBeNull();
    expect(count()).not.toBeNull();
    await expect.element(button(copy.schedule(412, "email"))).toBeEnabled();
    await choose(copy.facts.list, lists.volunteering);
    await vi.waitFor(() => expect(chosen()).toEqual([lists.volunteering]), WAIT);
    await expect.element(page.getByText(mailingsCopy.mailingPages.savePill.calculating)).toBeVisible();
    // Not the count from before, which would mislead, but that it's being worked out.
    expect(count()).toBeNull();
    expect(counting()!.closest("[aria-busy=true]")).not.toBeNull();
    await expect.element(button(copy.schedule(412, "email"))).toBeDisabled();
    // Another press waits for this one.
    await choose(copy.facts.list, lists["updates-luma"]);
    expect(actions.changeConsent).toHaveBeenCalledTimes(1);
    done();
    // The page the action brings back has the draft's new list; here it's still the old, so that shows again.
    await vi.waitFor(() => expect(calculating()).toBeNull(), WAIT);
    expect(chosen()).toEqual([lists.updates]);
    expect(counting()).toBeNull();
    expect(count()!.closest("[aria-busy]")).toBeNull();
    await expect.element(button(copy.schedule(412, "email"))).toBeEnabled();
  });

  it("on a draft, shows the other channel's form greyed till a Consent by it is chosen, which changes the draft", async () => {
    const actions = fakeActions();
    await render(
      <ChannelWriter
        data={exampleBroadcastData}
        draft={{ ...exampleBroadcastEmail, subject: "", body: EMPTY_MAILING_DOC }}
        who={<p>Who</p>}
        actions={actions as unknown as BroadcastWriterActions}
      />,
    );
    const subject = () => page.getByLabelText(copy.subject, { exact: true }).query();
    expect(subject()).not.toBeNull();
    expect(page.getByText(copy.problems["no-consent"]).query()).toBeNull();
    await choose(copy.consentChannel, copy.channels.text);
    await vi.waitFor(() => expect(subject()).toBeNull(), WAIT);
    await expect.element(page.getByText(copy.problems["no-consent"])).toBeVisible();
    expect(page.getByText("Who").element().closest("[inert]")).not.toBeNull();
    // To no one yet: the count waits for the Consent.
    expect(page.getByText(copy.willGet(412, "email")).query()).toBeNull();
    expect(page.getByText(copy.willGet(0, "text")).query()).toBeNull();
    // Back to its own channel: as it was.
    await choose(copy.consentChannel, copy.channels.email);
    await vi.waitFor(() => expect(subject()).not.toBeNull(), WAIT);
    expect(page.getByText(copy.problems["no-consent"]).query()).toBeNull();
    await choose(copy.consentChannel, copy.channels.text);
    // The list picked there is chosen at once, the form still greyed, with Calculating, and no call for a Consent.
    let done = () => {};
    actions.changeConsent.mockImplementation(
      () => new Promise((resolve) => (done = () => resolve({ ok: true, version: 5 }))),
    );
    await choose(copy.facts.list, lists["updates-luma"]);
    await vi.waitFor(
      () => expect(actions.changeConsent).toHaveBeenCalledWith(3, "text:newsletter:yes text:events:yes"),
      WAIT,
    );
    expect(radios(copy.facts.list).map(([, on]) => on)).toEqual([false, true, false, false]);
    await expect.element(page.getByText(mailingsCopy.mailingPages.savePill.calculating)).toBeVisible();
    expect(page.getByText(copy.problems["no-consent"]).query()).toBeNull();
    expect(page.getByText("Who").element().closest("[inert]")).not.toBeNull();
    done();
    await vi.waitFor(
      () => expect(page.getByText(mailingsCopy.mailingPages.savePill.calculating).query()).toBeNull(),
      WAIT,
    );
    expect(actions.create).not.toHaveBeenCalled();
  });

  it("on a text's draft, shows it as it is, by text", async () => {
    const actions = fakeActions();
    await render(
      <ChannelWriter
        data={exampleBroadcastData}
        draft={exampleBroadcastText}
        who={<p>Who</p>}
        actions={actions as unknown as BroadcastWriterActions}
      />,
    );
    expect(radios(copy.consentChannel)[1]).toEqual([copy.channels.text, true, false]);
    expect(page.getByLabelText(copy.subject, { exact: true }).query()).toBeNull();
  });

  it("on New broadcast, starts with neither channel chosen, everything after it greyed and still, and makes the draft", async () => {
    const actions = fakeActions();
    await render(
      <ChannelWriter
        fresh
        data={exampleBroadcastData}
        draft={{ ...exampleBroadcastEmail, subject: "", body: EMPTY_MAILING_DOC }}
        who={<p>Who</p>}
        actions={actions as unknown as BroadcastWriterActions}
      />,
    );
    expect(radios(copy.consentChannel).every(([, checked, disabled]) => !checked && !disabled)).toBe(true);
    expect(group(copy.facts.list).query()).toBeNull();
    expect(page.getByText("Who").element().closest("[inert]")).not.toBeNull();
    expect(
      page
        .getByRole("button", { name: copy.schedule(0, "email") })
        .element()
        .closest("[inert]"),
    ).not.toBeNull();
    expect(group(copy.consentChannel).element().closest("[inert]")).toBeNull();
    // Nothing saved, so no save state.
    expect(page.getByText(mailingsCopy.mailingPages.savePill.saved).query()).toBeNull();
    // Text: its Consents, and the writer greyed below a text's, the choice kept.
    const subject = () => page.getByLabelText(copy.subject, { exact: true }).query();
    expect(subject()).not.toBeNull();
    await choose(copy.consentChannel, copy.channels.text);
    await vi.waitFor(() => expect(subject()).toBeNull(), WAIT);
    expect(radios(copy.consentChannel)[1]).toEqual([copy.channels.text, true, false]);
    await choose(copy.facts.list, lists.volunteering);
    await vi.waitFor(() => expect(actions.create).toHaveBeenCalledWith("text:volunteering:yes"), WAIT);
    expect(actions.save).not.toHaveBeenCalled();
  });
});

describe("BroadcastWriter, by email", () => {
  it("shows the six sections, what it'll cost, and schedules", async () => {
    const actions = await renderWriter();
    await expect.element(page.getByRole("heading", { name: exampleBroadcastEmail.subject, level: 1 })).toBeVisible();
    await expect.element(page.getByText(copy.willGet(412, "email"))).toBeVisible();
    // An email's cost goes unsaid: a few pennies.
    expect(page.getByText(/About [$£]/).query()).toBeNull();
    await button(copy.schedule(412, "email")).click();
    await vi.waitFor(() => expect(actions.schedule).toHaveBeenCalledWith(3, 4), WAIT);
    // Pending till the action brings the scheduled page back.
    await expect.element(button(copy.schedule(412, "email"))).toHaveAttribute("aria-busy", "true");
  });

  it("keeps the button if scheduling is refused, as the draft changed elsewhere, and says so as a save refused for that does", async () => {
    const actions = fakeActions();
    actions.schedule.mockResolvedValue({ ok: false, reason: "conflict" });
    await render(
      <BroadcastWriter
        data={exampleBroadcastData}
        draft={exampleBroadcastEmail}
        who={null}
        actions={actions as unknown as BroadcastWriterActions}
      />,
    );
    await button(copy.schedule(412, "email")).click();
    await expect.element(button(copy.schedule(412, "email"))).toBeEnabled();
    await expect.element(page.getByText(mailingsCopy.mailingPages.saveStates.conflict)).toBeVisible();
    expect(toldPage).not.toHaveBeenCalled();
    // Nothing under the button, as the draft says it.
    expect(page.getByText(copy.submitRefused["not-ready"]).query()).toBeNull();
  });

  it("says at the page's top that a draft has gone, or is no longer one, when it can't be scheduled, and under the button what's wrong that the page hadn't caught up with", async () => {
    const actions = await renderWriter();
    for (const reason of ["gone", "not-draft"]) {
      actions.schedule.mockResolvedValueOnce({ ok: false, reason });
      await button(copy.schedule(412, "email")).click();
      await expect.poll(() => toldPage.mock.calls, WAIT).toEqual([[copy.refusals.draft.gone]]);
      await expect.element(button(copy.schedule(412, "email"))).toBeEnabled();
      toldPage.mockClear();
    }
    expect(page.getByRole("alert").query()).toBeNull();
    actions.schedule.mockResolvedValueOnce({ ok: false, reason: "not-ready" });
    await button(copy.schedule(412, "email")).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.submitRefused["not-ready"]);
    expect(toldPage).not.toHaveBeenCalled();
  });

  it("starts an empty email with a greeting, saved with its first change, and says what's missing", async () => {
    const actions = await renderWriter({
      draft: { ...exampleBroadcastEmail, subject: "", title: "", body: { type: "doc", content: [] }, dueAt: null },
    });
    await expect.element(page.getByRole("heading", { name: copy.newTitle.email, level: 1 })).toBeVisible();
    // Each once: what a test needs under Send test, and Schedule the rest, after saying to fix what's above.
    await expect.element(page.getByText(copy.problems["no-subject"])).toBeVisible();
    await expect.element(page.getByText(copy.problems["no-letter"])).toBeVisible();
    await expect.element(page.getByText(copy.problems["fix-preview"])).toBeVisible();
    await expect.element(page.getByText(copy.problems["no-time"])).toBeVisible();
    await page.getByLabelText(copy.subject).fill("Events");
    await vi.waitFor(() => expect(actions.save).toHaveBeenCalled(), WAIT);
    const saved = actions.save.mock.calls[0][2] as { subject: string; body: { content: unknown[] } };
    expect(saved.subject).toBe("Events");
    // The greeting, a line to write on, and the sign-off and the organisation's name a few lines down.
    expect(saved.body.content).toHaveLength(6);
    await expect.element(page.getByRole("heading", { name: "Events", level: 1 })).toBeVisible();
  });

  it("offers to narrow down everyone who said yes, and to change who once they're narrowed", async () => {
    await renderWriter({
      data: { ...exampleBroadcastData, filter: { list: "supporters", params: { contact: "email:newsletter:yes" } } },
    });
    await expect.element(page.getByRole("link", { name: copy.narrowDown })).toBeVisible();
    expect(page.getByRole("link", { name: mailingsCopy.mailingPages.changeWho }).query()).toBeNull();
  });

  it("goes to the list to change who, with the draft's filter and saved first", async () => {
    await renderWriter();
    await page.getByRole("link", { name: mailingsCopy.mailingPages.changeWho }).click();
    await vi.waitFor(() =>
      expect(leavePage).toHaveBeenCalledWith(
        `${staffHref.supporters}?contact=email%3Anewsletter%3Ayes&near=LS1&broadcast=3`,
      ),
    );
  });

  it("shows someone made up, any mix of fields and parts a press away, each field's fallback when they lack it", async () => {
    await renderWriter();
    const wrote = button(copy.conditions.wrote("Regulate AI"));
    const named = button(copy.previewCases["has:name"]!);
    // Never a real supporter: the made-up one, with everything to start with, so not asked to write.
    await expect.element(page.getByText("Jane Smith <jane.smith@example.com>")).toBeVisible();
    await expect.element(wrote).toHaveAttribute("aria-pressed", "true");
    const preview = page.getByRole("region", { name: copy.sections.preview });
    await expect.element(preview.getByText("Could you write to your MP?")).not.toBeInTheDocument();
    await wrote.click();
    await expect.element(wrote).toHaveAttribute("aria-pressed", "false");
    await expect.element(preview.getByText("Could you write to your MP?")).toBeVisible();
    await named.click();
    await expect.element(page.getByText(`See you soon, ${copy.fallbacks.name}.`).first()).toBeVisible();
    await named.click();
    await expect.element(page.getByText("See you soon, Jane Smith.").first()).toBeVisible();
  });

  it("sends a test copy, and says where it went, or that it couldn't", async () => {
    const actions = await renderWriter();
    await page.getByLabelText(copy.testTo).fill("me@pauseai.uk");
    await button(copy.sendTest).click();
    await expect.element(page.getByText(copy.testSent("me@pauseai.uk"))).toBeVisible();
    expect(actions.sendTest).toHaveBeenCalledWith(3, expect.any(Array), "me@pauseai.uk");
    actions.sendTest.mockResolvedValue({ ok: false, reason: "not-sent" });
    await button(copy.sendTest).click();
    await expect.element(page.getByText(copy.testFailed)).toBeVisible();
    expect(toldPage).not.toHaveBeenCalled();
    await page.getByLabelText(copy.testTo).fill("no address");
    await expect.element(button(copy.sendTest)).toBeDisabled();
  });

  it("says at the page's top that the draft has gone, when a test copy finds it has", async () => {
    const actions = await renderWriter();
    actions.sendTest.mockResolvedValue({ ok: false, reason: "gone" });
    await page.getByLabelText(copy.testTo).fill("me@pauseai.uk");
    await button(copy.sendTest).click();
    await expect.poll(() => toldPage.mock.calls, WAIT).toEqual([[copy.refusals.draft.gone]]);
    await expect.element(page.getByText(copy.testFailed)).toBeVisible();
  });

  it("says a test that broke didn't go, and stops saving when a test finds the site has changed under the page", async () => {
    const actions = await renderWriter();
    await page.getByLabelText(copy.testTo).fill("me@pauseai.uk");
    // One that goes, then one that breaks: it didn't go, whatever the one before it did.
    await button(copy.sendTest).click();
    await expect.element(page.getByText(copy.testSent("me@pauseai.uk"))).toBeVisible();
    actions.sendTest.mockRejectedValueOnce(thrown());
    await button(copy.sendTest).click();
    await expect.element(page.getByText(copy.testFailed)).toBeVisible();
    await expect.element(page.getByText(copy.testSent("me@pauseai.uk"))).not.toBeInTheDocument();
    await expect.element(button(copy.sendTest)).toBeEnabled();
    // A page the site has changed under, which can do nothing more till it's opened again.
    actions.sendTest.mockRejectedValueOnce(gone());
    await button(copy.sendTest).click();
    await expect.element(page.getByText(mailingsCopy.mailingPages.savePill.outdated)).toBeInTheDocument();
    await expect.element(page.getByText(copy.testFailed)).toBeVisible();
  });

  it("goes from hello@ by Postmark, saying it has no limit", async () => {
    await renderWriter({
      draft: { ...exampleBroadcastEmail, provider: "postmark" },
      data: {
        ...exampleBroadcastData,
        sender: { provider: "postmark" as const, ready: true, remaining: null, daily: null },
      },
    });
    await expect.element(page.getByLabelText(copy.fromAccount, { exact: false })).toHaveValue("postmark");
    await expect.element(page.getByText(copy.provider.noLimit("Postmark"))).toBeVisible();
    expect(document.body.textContent).not.toContain(PROVIDERS.gmail.words.unready("hello@pauseai.uk"));
    await expect.element(page.getByText(PROVIDERS.postmark.words.testVia("hello@pauseai.uk"))).toBeVisible();
  });

  it("goes from hello@ by its Gmail, Postmark beside it, its name fixed, and says what it can send today", async () => {
    await renderWriter();
    const account = page.getByLabelText(copy.fromAccount, { exact: false });
    await expect.element(account).toHaveValue("gmail");
    const options = [...account.element().querySelectorAll("option")].map((o) => [o.textContent, o.disabled]);
    expect(options).toEqual([
      [mailingsCopy.mailingPages.fromOption("hello@pauseai.uk", "Postmark"), false],
      [mailingsCopy.mailingPages.fromOption("hello@pauseai.uk", "Gmail"), false],
    ]);
    expect(document.body.textContent).not.toContain(copy.provider.noLimit("Gmail"));
    // The name isn't a field.
    await expect.element(page.getByRole("textbox", { name: copy.fromName })).not.toBeInTheDocument();
    // Enough left today for all it goes to.
    await expect.element(page.getByText(copy.provider.room("hello@pauseai.uk", 1788, 1))).toBeVisible();
    // The test goes the same way.
    await expect.element(page.getByText(PROVIDERS.gmail.words.testVia("hello@pauseai.uk"))).toBeVisible();
  });

  it("goes no further while what's typed won't save: no test, no other way to send it fetched, no going to the list", async () => {
    const actions = await renderWriter();
    actions.save.mockRejectedValue(new Error("offline"));
    const refreshes = navigation.refreshes;
    await page.getByLabelText(copy.subject).fill("Not saved");
    await page.getByLabelText(copy.fromAccount, { exact: false }).selectOptions("postmark");
    await page.getByLabelText(copy.testTo).fill("me@pauseai.uk");
    await button(copy.sendTest).click();
    const who = page.getByRole("link", { name: mailingsCopy.mailingPages.changeWho });
    await who.click();
    await expect.poll(() => actions.save.mock.calls.length, WAIT).toBeGreaterThanOrEqual(3);
    await expect.element(who).not.toHaveAttribute("aria-busy", "true");
    expect(actions.sendTest).not.toHaveBeenCalled();
    expect(leavePage).not.toHaveBeenCalled();
    expect(navigation.refreshes).toBe(refreshes);
  });

  it("saves another choice of what sends it at once, and asks the page for what that can send", async () => {
    const actions = await renderWriter();
    const refreshes = navigation.refreshes;
    await page.getByLabelText(copy.fromAccount, { exact: false }).selectOptions("postmark");
    await vi.waitFor(() => expect(navigation.refreshes).toBeGreaterThan(refreshes), WAIT);
    expect(actions.save.mock.calls.at(-1)?.[2]).toMatchObject({ provider: "postmark" });
  });

  it("says nothing of a Gmail just chosen till the page has checked it, nor that it stops it", async () => {
    await renderWriter({
      draft: { ...exampleBroadcastEmail, provider: "postmark" },
      data: {
        ...exampleBroadcastData,
        sender: { provider: "postmark" as const, ready: true, remaining: null, daily: null },
      },
    });
    await page.getByLabelText(copy.fromAccount, { exact: false }).selectOptions("gmail");
    await expect.element(page.getByText(copy.provider.noLimit("Postmark"))).not.toBeInTheDocument();
    const said = document.body.textContent!;
    expect(said).not.toContain(PROVIDERS.gmail.words.unready("hello@pauseai.uk"));
    expect(said).not.toContain(PROVIDERS.gmail.words.testVia("hello@pauseai.uk"));
    expect(said).not.toContain(copy.problems["not-connected"]);
  });

  it("is from PauseAI UK with no name of its own: Send has the address, the name under it, then by what", async () => {
    await renderWriter({ draft: { ...exampleBroadcastEmail, fromName: null } });
    const send = page.getByLabelText("6Send", { exact: false });
    await expect.element(send.getByText("hello@pauseai.uk", { exact: true })).toBeVisible();
    await expect.element(send.getByText("PauseAI UK", { exact: true })).toBeVisible();
    await expect.element(send.getByText("Gmail", { exact: true })).toBeVisible();
  });

  it("says how many days it takes to more than hello@ can send today, and won't schedule over its sending days", async () => {
    await renderWriter({ data: { ...exampleBroadcastData, count: 3000 } });
    await expect.element(page.getByText(copy.provider.room("hello@pauseai.uk", 1788, 2))).toBeVisible();
    expect(document.body.textContent).not.toContain(copy.problems["too-slow"]);
    const most = 1788 + (SENDING_DAYS - 1) * GMAIL_DAILY_LIMIT;
    await renderWriter({ data: { ...exampleBroadcastData, count: most } });
    expect(document.body.textContent).not.toContain(copy.problems["too-slow"]);
    await renderWriter({ data: { ...exampleBroadcastData, count: most + 1 } });
    await expect.element(page.getByText(copy.problems["too-slow"])).toBeVisible();
  });

  it("says hello@'s Gmail isn't connected, and won't schedule it", async () => {
    await renderWriter({
      data: { ...exampleBroadcastData, sender: { provider: "gmail", ready: false, remaining: 1800, daily: 1800 } },
    });
    await expect.element(page.getByText(PROVIDERS.gmail.words.unready("hello@pauseai.uk"))).toBeVisible();
    await expect.element(page.getByText(copy.problems["not-connected"])).toBeVisible();
  });

  it("says how many more people our WhatsApp number can text today, and how long a text takes, held to its days", async () => {
    const text = (count: number, sender = exampleTextSender) =>
      renderWriter({ draft: exampleBroadcastText, data: { ...exampleBroadcastData, count, sender } });
    await text(412);
    await expect.element(page.getByText(copy.textRoom(238, 2))).toBeVisible();
    await text(200);
    await expect.element(page.getByText(copy.textRoom(238, 1))).toBeVisible();
    // At the top tier, however many.
    await text(50_000, { ...exampleTextSender, remaining: null, daily: null });
    await expect.element(page.getByText(copy.textRoom(null, 1))).toBeVisible();
    expect(document.body.textContent).not.toContain(copy.problems["too-slow"]);
    const most = 238 + (SENDING_DAYS - 1) * 250;
    await text(most + 1);
    await expect.element(page.getByText(copy.problems["too-slow"])).toBeVisible();
  });

  it("says when no one's left to send to, and when the filter's values are gone", async () => {
    await renderWriter({
      data: { ...exampleBroadcastData, count: 0, unknown: ["event=gone"] },
    });
    await expect.element(page.getByText(/event=gone/)).toBeVisible();
    await expect.element(page.getByText(copy.problems["no-recipients"])).toBeVisible();
  });

  it("can't be scheduled where nothing sends it, and says someone saved it meanwhile", async () => {
    const actions = fakeActions();
    actions.save.mockResolvedValue({ ok: false, reason: "conflict" });
    await render(
      <BroadcastWriter
        data={{ ...exampleBroadcastData, sends: false }}
        draft={exampleBroadcastEmail}
        who={null}
        actions={actions as unknown as BroadcastWriterActions}
      />,
    );
    await expect.element(button(copy.schedule(412, "email"))).toBeDisabled();
    await page.getByLabelText(copy.subject).fill("Changed");
    await expect.element(page.getByText(mailingsCopy.mailingPages.saveStates.conflict)).toBeVisible();
  });

  it("saves what's written and the time chosen", async () => {
    const actions = await renderWriter();
    // Into a line of words, not onto a field's chip or a part's box, which can't be typed in.
    await page
      .getByRole("textbox", { name: copy.emailLabel })
      .getByText("Here's what's on near you this month.")
      .click();
    await userEvent.keyboard("More words");
    await vi.waitFor(() => expect(JSON.stringify(actions.save.mock.calls.at(-1)?.[2])).toContain("More words"), WAIT);
    await page.getByLabelText(mailingsCopy.mailingPages.hour, { exact: false }).selectOptions("14");
    await vi.waitFor(() => expect(actions.save.mock.calls.at(-1)?.[2]).toHaveProperty("dueAt"), WAIT);
  });

  it("says how long it keeps trying, seven days at first, until when, and saves another, which moves with its time", async () => {
    const actions = await renderWriter();
    const when = page.getByRole("region", { name: copy.sections.when });
    const until = (iso: string) =>
      when.getByText(copy.untilWhen(staffWhen(new Date(iso), PAUSEAI_UK_ORGANISATION, "short")));
    // Seven days after Thu 12 Nov 2099 at 09:18.
    await expect.element(until("2099-11-19T09:18:00Z")).toBeVisible();
    await when.getByRole("combobox", { name: copy.keepsTryingFor }).selectOptions(copy.finishChoice(720));
    await vi.waitFor(() => expect(actions.save.mock.calls.at(-1)?.[2]).toEqual({ finishMinutes: 720 }), WAIT);
    await expect.element(until("2099-11-12T21:18:00Z")).toBeVisible();
    // Its time moved, half a day after that.
    await when.getByRole("combobox", { name: mailingsCopy.mailingPages.hour }).selectOptions("10");
    await expect.element(until("2099-11-12T22:18:00Z")).toBeVisible();
  });

  it("has no time to keep trying until before it has a time", async () => {
    await renderWriter({ draft: { ...exampleBroadcastEmail, dueAt: null } });
    expect(page.getByRole("combobox", { name: copy.keepsTryingFor }).query()).toBeNull();
  });

  it("waits for an hour before it has a time", async () => {
    const actions = await renderWriter({ draft: { ...exampleBroadcastEmail, dueAt: null } });
    await expect.element(page.getByText(copy.problems["no-time"])).toBeVisible();
    const when = page.getByRole("region", { name: copy.sections.when });
    const soon = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await chooseDay(when.getByRole("button", { name: mailingsCopy.mailingPages.day }), soon);
    await expect.element(page.getByText(copy.problems["no-time"])).toBeVisible();
    expect(actions.save).not.toHaveBeenCalled();
  });

  it("says nothing of a field no one lacks, and starts afresh from what isn't a broadcast's words", async () => {
    await renderWriter({
      draft: { ...exampleBroadcastEmail, body: { type: "nonsense" } as unknown as typeof exampleBroadcastEmail.body },
    });
    await expect.element(page.getByText(copy.problems["no-letter"]).last()).toBeVisible();
  });

  it("previews a part about where their MP stands for one with an MP, Only or Except, and neither for one without", async () => {
    const part = (condition: string, text: string) => ({
      type: "onlyFor" as const,
      attrs: { condition },
      content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
    });
    const body = { type: "doc" as const, content: [part("edm:signed", "Thank you."), part("!edm:signed", "Sign it?")] };
    const signed = { id: "edm:signed", label: "have an MP who signed", covers: 1, group: "EDM", option: "Signed" };
    await renderWriter({
      draft: { ...exampleBroadcastEmail, body },
      data: { ...exampleBroadcastData, conditions: [...exampleBroadcastData.conditions, signed] },
    });
    const preview = page.getByRole("region", { name: copy.sections.preview });
    await expect.element(preview.getByText("Thank you.")).toBeVisible();
    await button(signed.label).click();
    await expect.element(preview.getByText("Sign it?")).toBeVisible();
    await expect.element(preview.getByText("Thank you.")).not.toBeInTheDocument();
    // Whether they have an MP is a button too, as neither part says anything of one without.
    await button(copy.previewCases[HAS_MP]!).click();
    await expect.element(preview.getByText("Sign it?")).not.toBeInTheDocument();
    await button(signed.label).click();
    await expect.element(preview.getByText("Thank you.")).not.toBeInTheDocument();
  });

  it("offers no reader without an MP where the filter finds only those with one", async () => {
    const body = {
      type: "doc" as const,
      content: [{ type: "paragraph" as const, content: [{ type: "field" as const, attrs: { field: "mpName" } }] }],
    };
    const filter = { ...exampleBroadcastData.filter, params: { ...exampleBroadcastData.filter.params, mp: "any" } };
    await renderWriter({ draft: { ...exampleBroadcastEmail, body }, data: { ...exampleBroadcastData, filter } });
    const preview = page.getByRole("region", { name: copy.sections.preview });
    await expect.element(preview.getByText("Sam Taylor")).toBeVisible();
    await expect.element(button(copy.previewCases[HAS_MP]!)).not.toBeInTheDocument();
    await expect.element(preview.getByText(copy.problems["mp-field-without-mp"])).not.toBeInTheDocument();
  });

  it("copes with a condition it has no words for, and a part for all but those", async () => {
    const body = {
      type: "doc" as const,
      content: [
        { type: "onlyFor" as const, attrs: { condition: "gone:yes" }, content: [{ type: "paragraph" as const }] },
      ],
    };
    await renderWriter({ draft: { ...exampleBroadcastEmail, body } });
    await expect.element(button("gone:yes")).toBeVisible();
  });
});

describe("BroadcastWriter, by text", () => {
  // The dropdown, named with the choice made, and choosing in it by a choice's name. Each choice is waited for, as
  // it changes the page beneath: a dropdown opened again before then has its list move under the press, which can
  // land outside it and close it.
  const words = () => page.getByRole("button", { name: new RegExp(`^${copy.templateLabel}: `) });
  const pick = async (name: string) => {
    await words().click();
    await pressByKey(page.getByRole("button", { name, exact: true }));
    // A template titles the page; new words open their editor, with its hint.
    const chosen =
      name === copy.newTemplate ? page.getByText(copy.newTemplateHint) : page.getByRole("heading", { name, level: 1 });
    await expect.element(chosen).toBeVisible();
  };
  const [march, manager, , , , thanks] = exampleTemplates.map((one) => one.name);

  it("starts with the templates to choose from, no preview, and greyed", async () => {
    await renderWriter({ draft: exampleBroadcastText });
    await expect.element(words()).toHaveAccessibleName(`${copy.templateLabel}: ${copy.pickTemplate}`);
    await expect.element(page.getByText(copy.willGet(412, "text"))).toBeVisible();
    await expect.element(page.getByText(copy.chooseTemplate)).toBeVisible();
    await expect.element(page.getByText(copy.problems["no-template"])).toBeVisible();
    await expect.element(button(copy.schedule(412, "text"))).toBeDisabled();
    await expect.element(page.getByLabelText(copy.subject)).not.toBeInTheDocument();
    await expect
      .element(
        page.getByLabelText("2Sent from", { exact: false }).getByText("07700 900000, by WhatsApp", { exact: true }),
      )
      .toBeVisible();
  });

  it("offers only new words when there are no approved templates", async () => {
    await renderWriter({ draft: exampleBroadcastText, data: { ...exampleBroadcastData, templates: [] } });
    await words().click();
    const menu = document.getElementById(words().element().getAttribute("popovertarget")!)!;
    expect([...menu.querySelectorAll("button")].map((o) => o.textContent)).toEqual([copy.newTemplate]);
  });

  it("chooses a template from the dropdown, naming it, its words only in the preview", async () => {
    const actions = await renderWriter({ draft: exampleBroadcastText });
    // Each with who made it, when, and what else has it, under its name; or a tag if never used.
    await words().click();
    const said = ({ tag, facts }: ReturnType<typeof templateOption>) => [tag, ...facts!].filter(Boolean).join(" ");
    await expect
      .element(page.getByRole("button", { name: march, exact: true }))
      .toHaveAccessibleDescription(
        said(templateOption(exampleTemplates[0], exampleTemplates[0].uses, PAUSEAI_UK_ORGANISATION)),
      );
    await expect
      .element(page.getByRole("button", { name: manager, exact: true }))
      .toHaveAccessibleDescription(
        said(templateOption(exampleTemplates[1], exampleTemplates[1].uses, PAUSEAI_UK_ORGANISATION)),
      );
    await page.getByRole("button", { name: march, exact: true }).click();
    await expect.element(page.getByRole("heading", { name: march, level: 1 })).toBeVisible();
    await expect.element(words()).toHaveAccessibleName(`${copy.templateLabel}: ${march}`);
    // In the dropdown's box too, as in the menu: its facts under its name.
    await expect
      .poll(() => words().element().textContent)
      .toContain(
        templateOption(exampleTemplates[0], exampleTemplates[0].uses, PAUSEAI_UK_ORGANISATION).facts!.join(" · "),
      );
    await vi.waitFor(() => expect(actions.save.mock.calls[0][2]).toMatchObject({ templateId: 1 }), WAIT);
    await pick(exampleTemplates[2].name);
    await expect.element(page.getByRole("heading", { name: "Our next event is on Saturday.", level: 1 })).toBeVisible();
  });

  it("says a template made in WhatsApp Manager was made there", async () => {
    await renderWriter({ draft: exampleBroadcastText });
    await pick(manager);
    await expect.poll(() => words().element().textContent).toContain(copy.templateMadeIn);
    // Its Unused tag beside its name, as in the menu.
    await expect.poll(() => words().element().textContent).toContain(copy.templateFacts.unused);
  });

  it("gives the chosen template's facts in the dropdown's box, counting drafts but this one", async () => {
    const one = exampleTemplates[0];
    // This draft has it saved, so it's one draft fewer.
    await renderWriter({ draft: onMarch });
    await expect
      .poll(() => words().element().textContent)
      .toContain(["jo@pauseai.uk", copy.templateFacts.used("2 Nov 2026", 318)].join(" · "));
    expect(words().element().textContent).not.toContain(copy.templateFacts.drafts(1));
    expect(one.uses.drafts).toBe(1);
  });

  it("gives each template in the dropdown its words and facts: who made it, when last sent, scheduled for or approved, and what has it", () => {
    const [used, manager] = exampleTemplates;
    // Sent, so approved before: only when it was last sent.
    expect(templateOption(used, used.uses, PAUSEAI_UK_ORGANISATION)).toEqual({
      facts: ["jo@pauseai.uk", copy.templateFacts.used("2 Nov 2026", 318), copy.templateFacts.drafts(1)],
    });
    // Never sent, but scheduled: when it's scheduled for.
    const scheduled = { ...manager, nextScheduledAt: new Date("2026-11-20T10:00:00Z") };
    expect(templateOption(scheduled, { sent: 0, scheduled: 1, drafts: 0 }, PAUSEAI_UK_ORGANISATION).facts).toEqual([
      copy.templateMadeIn,
      copy.templateFacts.scheduled("20 Nov 2026"),
    ]);
    expect(copy.templateFacts.drafts(3)).toBe("In 3 drafts");
    // Never had by anything: a tag, and no facts about its use.
    expect(templateOption(manager, manager.uses, PAUSEAI_UK_ORGANISATION)).toEqual({
      tag: copy.templateFacts.unused,
      facts: [copy.templateMadeIn, copy.templateFacts.approved("20 Oct 2026")],
    });
    // Never sent nor scheduled, but in a draft: when it was approved, and no tag.
    expect(templateOption(manager, { sent: 0, scheduled: 0, drafts: 3 }, PAUSEAI_UK_ORGANISATION).facts).toEqual([
      copy.templateMadeIn,
      copy.templateFacts.approved("20 Oct 2026"),
      copy.templateFacts.drafts(3),
    ]);
  });

  it("shows the template chosen where two have the same words", async () => {
    const twin = { ...marchTemplate, id: 9, name: "The march, again" };
    await renderWriter({
      draft: exampleBroadcastText,
      data: { ...exampleBroadcastData, templates: [...exampleTemplates, twin] },
    });
    await pick(twin.name);
    await expect.element(words()).toHaveAccessibleName(`${copy.templateLabel}: ${twin.name}`);
  });

  it("edits a template as a new one, under its name numbered, its words new only once they change", async () => {
    const templates = [...exampleTemplates, exampleTemplate(9, copy.copyName(march, 2))];
    const actions = await renderWriter({ draft: exampleBroadcastText, data: { ...exampleBroadcastData, templates } });
    const editor = () => page.getByRole("textbox", { name: copy.templateWords });
    await pick(march);
    await button(copy.editTemplate).click();
    await expect.element(page.getByLabelText(copy.templateName)).toHaveValue(copy.copyName(march, 3));
    await expect.element(editor()).toMatchTextContent(/march\s+meets/);
    await expect.element(words()).toHaveAccessibleName(`${copy.templateLabel}: ${copy.newTemplate}`);
    await vi.waitFor(
      () => expect(actions.save.mock.calls.at(-1)![2]).toMatchObject({ title: copy.copyName(march, 3) }),
      WAIT,
    );
    expect(actions.deleteTemplate).not.toHaveBeenCalled();
    // Still the template's very words, header and buttons: nothing to approve, and it can be scheduled as it is.
    expect(button(copy.submitTemplate).query()).toBeNull();
    await expect.element(button(copy.schedule(412, "text"))).toBeEnabled();
    // The same words under another kind of header would be a second template of them, which it says under Send
    // for approval, before the list at the foot.
    await page.getByRole("radio", { name: copy.textTop.place }).click();
    await expect.element(button(copy.submitTemplate)).toBeDisabled();
    const why = page.getByRole("listitem").filter({ hasText: copy.problems["same-words"] }).first();
    await expect.element(why).toBeVisible();
    expect(
      button(copy.submitTemplate).element().compareDocumentPosition(why.element()) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // With the header it had, they're the template's again: chosen, and fixed.
    await page.getByRole("radio", { name: copy.textTop.none }).click();
    await expect.element(words()).toHaveAccessibleName(`${copy.templateLabel}: ${march}`);
    expect(editor().query()).toBeNull();
    // Words of its own go for approval.
    await button(copy.editTemplate).click();
    await editor().fill("See you at the march");
    await expect.element(button(copy.submitTemplate)).toBeEnabled();
    expect(page.getByText(copy.problems["same-words"]).query()).toBeNull();
  });

  it("deletes a template nothing else has, quietly, letting this draft's choice go first", async () => {
    const actions = await renderWriter({ draft: exampleBroadcastText });
    // One other broadcasts have can't be deleted.
    await pick(march);
    expect(button(copy.deleteTemplate).query()).toBeNull();
    await pick(thanks);
    const refreshes = navigation.refreshes;
    await button(copy.deleteTemplate).click();
    expect(actions.deleteTemplate).not.toHaveBeenCalled();
    await pressByKey(button(staffVocabulary.deleteItShort));
    await vi.waitFor(() => expect(actions.deleteTemplate).toHaveBeenCalledWith(6), WAIT);
    // Saved with nothing written before it went.
    expect(actions.save.mock.calls.at(-1)![2]).toMatchObject({
      title: "",
      body: EMPTY_MAILING_DOC,
      header: null,
      buttons: [],
      textVersion: null,
    });
    expect(actions.save.mock.invocationCallOrder.at(-1)!).toBeLessThan(
      actions.deleteTemplate.mock.invocationCallOrder[0],
    );
    await vi.waitFor(() => expect(navigation.refreshes).toBeGreaterThan(refreshes), WAIT);
    await expect.element(words()).toHaveAccessibleName(`${copy.templateLabel}: ${copy.pickTemplate}`);
    expect(page.getByRole("alert").query()).toBeNull();
  });

  it("deletes no template while the draft, letting it go, won't save", async () => {
    const actions = await renderWriter({ draft: exampleBroadcastText });
    await pick(thanks);
    actions.save.mockRejectedValue(new Error("offline"));
    const refreshes = navigation.refreshes;
    await button(copy.deleteTemplate).click();
    await pressByKey(button(staffVocabulary.deleteItShort));
    await expect.poll(() => actions.save.mock.calls.at(-1)?.[2], WAIT).toMatchObject({ textVersion: null });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(actions.deleteTemplate).not.toHaveBeenCalled();
    expect(navigation.refreshes).toBe(refreshes);
  });

  it("says why a template wasn't deleted", async () => {
    const actions = await renderWriter({ draft: exampleBroadcastText });
    for (const [answer, words] of [
      ["used", copy.deleteRefused.used],
      ["gone", copy.deleteRefused.gone],
      ["failed", copy.deleteRefused.failed],
    ] as const) {
      actions.deleteTemplate.mockResolvedValueOnce({ ok: false, reason: answer });
      await pick(thanks);
      await button(copy.deleteTemplate).click();
      await pressByKey(button(staffVocabulary.deleteItShort));
      await expect.element(page.getByRole("alert")).toHaveTextContent(words);
    }
    // The action itself broke.
    actions.deleteTemplate.mockRejectedValueOnce(thrown());
    await pick(thanks);
    await button(copy.deleteTemplate).click();
    await pressByKey(button(staffVocabulary.deleteItShort));
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.deleteRefused.failed);
    // The site has changed under the page: the page says so (SiteUpdated), not here.
    actions.deleteTemplate.mockRejectedValueOnce(gone());
    await pick(thanks);
    await button(copy.deleteTemplate).click();
    await pressByKey(button(staffVocabulary.deleteItShort));
    await expect.element(page.getByText(mailingsCopy.mailingPages.savePill.outdated)).toBeInTheDocument();
    await expect.element(page.getByText(copy.deleteRefused.failed)).not.toBeInTheDocument();
  });

  it("opens the editor for new words, with a variant for some in place of parts, and WhatsApp's formatting, empty each time it's chosen", async () => {
    // A template with a map and a button, which New template leaves behind.
    const templates = exampleTemplates.map((one) =>
      one.id === 1
        ? { ...one, default: { ...one.default, header: "location" as const, buttons: [{ text: "Count me in" }] } }
        : one,
    );
    await renderWriter({ draft: exampleBroadcastText, data: { ...exampleBroadcastData, templates } });
    await pick(copy.newTemplate);
    await expect.element(page.getByText(copy.newTemplateHint)).toBeVisible();
    await expect.element(page.getByText(mailingsCopy.mailingEditor.partsHeading)).toBeVisible();
    await expect.element(page.getByRole("button", { name: mailingsCopy.mailingEditor.addOnlyFor })).toBeVisible();
    await expect.element(page.getByRole("button", { name: mailingsCopy.mailingEditor.except })).not.toBeInTheDocument();
    // Chosen again while it's empty: nothing changes.
    await pick(copy.newTemplate);
    await expect.element(page.getByLabelText(copy.templateName)).toHaveValue("");
    await page.getByLabelText(copy.templateName).fill("March day");
    await page.getByRole("textbox", { name: copy.templateWords }).fill("See you at the march");
    // WhatsApp's formatting: bold, italic, lists and quotes, but no links, by button or by key.
    const editing = mailingsCopy.mailingEditor;
    await expect.element(button(editing.bold)).toBeVisible();
    await expect.element(button(editing.quote)).toBeVisible();
    expect(button(editing.link).query()).toBeNull();
    await userEvent.keyboard("{Control>}k{/Control}");
    expect(page.getByRole("textbox", { name: editing.linkBar.address }).query()).toBeNull();
    // With anything written, the dropdown is greyed, so choosing another template can't lose it; Discard, pressed
    // twice, empties it and frees the dropdown.
    await expect.element(words()).toBeDisabled();
    await button(copy.discardTemplate).click();
    expect(page.getByLabelText(copy.templateName).query()).not.toBeNull();
    await pressByKey(button(staffVocabulary.deleteItShort));
    await expect.element(words()).toBeEnabled();
    await expect.element(words()).toHaveAccessibleName(`${copy.templateLabel}: ${copy.pickTemplate}`);
    expect(page.getByLabelText(copy.templateName).query()).toBeNull();
    expect(button(copy.discardTemplate).query()).toBeNull();
    // A template, then New template again: empty, with none of what was written, nor the template's map and button.
    await pick(march);
    await pick(copy.newTemplate);
    await expect.element(page.getByLabelText(copy.templateName)).toHaveValue("");
    await expect.element(page.getByRole("textbox", { name: copy.templateWords })).not.toHaveTextContent("See you");
    await expect.element(page.getByRole("radio", { name: copy.textTop.none })).toHaveAttribute("aria-checked", "true");
    expect(page.getByLabelText(copy.replyButtons.words).query()).toBeNull();
    await expect.element(page.getByRole("heading", { name: copy.newTitle.text, level: 1 })).toBeVisible();
  });

  it("shows the card WhatsApp makes for the words' first link, asking about each link once it's typed, and once only", async () => {
    const actions = await renderWriter({ draft: exampleBroadcastText });
    await pick(copy.newTemplate);
    const words = page.getByRole("textbox", { name: copy.templateWords });
    await words.fill("See you there https://pauseai.uk/march");
    await expect.element(page.getByText(exampleLinkCard.title)).toBeVisible();
    await words.fill("No card for https://example.org/none");
    await vi.waitFor(() => expect(actions.linkCard).toHaveBeenCalledWith("https://example.org/none"), WAIT);
    await expect.element(page.getByText(exampleLinkCard.title)).not.toBeInTheDocument();
    await words.fill("Back to https://pauseai.uk/march");
    await expect.element(page.getByText(exampleLinkCard.title)).toBeVisible();
    await words.fill("No link at all");
    await expect.element(page.getByText(exampleLinkCard.title)).not.toBeInTheDocument();
    expect(actions.linkCard).toHaveBeenCalledTimes(2);
  });

  it("shows the card for its link button's page when its words have no link, and the words' link's when they do", async () => {
    const buttons = [{ text: "Sign up", url: "https://pauseai.uk/march" }];
    const actions = await renderWriter({ draft: { ...newWords, buttons } });
    await expect.element(page.getByText(exampleLinkCard.title)).toBeVisible();
    expect(actions.linkCard).toHaveBeenCalledWith("https://pauseai.uk/march");
    await page.getByRole("textbox", { name: copy.templateWords }).fill("See https://example.org/none");
    await vi.waitFor(() => expect(actions.linkCard).toHaveBeenCalledWith("https://example.org/none"), WAIT);
    await expect.element(page.getByText(exampleLinkCard.title)).not.toBeInTheDocument();
  });

  it("warns when the words' first link is to Google Maps, and not when another link comes first", async () => {
    await renderWriter({ draft: exampleBroadcastText });
    await pick(copy.newTemplate);
    const words = page.getByRole("textbox", { name: copy.templateWords });
    await words.fill("Meet here https://maps.app.goo.gl/AbCdEfGh12345");
    await expect.element(page.getByText(copy.mapsFirst)).toBeVisible();
    await words.fill("See https://pauseai.uk/march then meet here https://maps.app.goo.gl/AbCdEfGh12345");
    await expect.element(page.getByText(copy.mapsFirst)).not.toBeInTheDocument();
  });

  it("opens on a draft's new words, titled by them, to send to WhatsApp, or schedule, which sends them too", async () => {
    const actions = await renderWriter({
      draft: { ...exampleBroadcastText, title: "Hi there", body: exampleTextWords },
    });
    await expect.element(page.getByRole("heading", { name: "Hi there", level: 1 })).toBeVisible();
    await expect.element(page.getByText(copy.schedulesForApproval(1))).toBeVisible();
    await expect.element(page.getByText(copy.testVia.textNew)).toBeVisible();
    await expect.element(button(copy.sendTest)).toBeDisabled();
    // Scheduling sends them for approval as it schedules; days off, there's time for that.
    await expect.element(button(copy.schedule(412, "text"))).toBeEnabled();
    expect(page.getByText(copy.approvalSoon).query()).toBeNull();
    // Titled for what's done there with new words.
    const preview = page.getByRole("region", { name: copy.previewNew, exact: false });
    expect(
      button(copy.submitTemplate).element().compareDocumentPosition(button(copy.sendTest).element()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await expect.element(preview.getByRole("button", { name: copy.submitTemplate })).toBeVisible();
    // Refused here: an alert says why, and the button stays, to be pressed again.
    actions.submitTemplate.mockResolvedValue({ ok: false, reason: "already" });
    await button(copy.submitTemplate).click();
    await vi.waitFor(() => expect(actions.submitTemplate).toHaveBeenCalledWith(4), WAIT);
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.submitRefused.already);
    await expect.element(button(copy.submitTemplate)).toBeEnabled();
    expect(navigation.pushed).toEqual([]);
    // WhatsApp didn't take them: its reason, or that it gave none.
    actions.submitTemplate.mockResolvedValue({ ok: false, reason: "not-taken", said: "Invalid parameter" });
    await button(copy.submitTemplate).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.submitFailed("Invalid parameter"));
    actions.submitTemplate.mockResolvedValue({ ok: false, reason: "not-taken", said: null });
    await button(copy.submitTemplate).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.submitFailed(null));
    // The action itself broke.
    actions.submitTemplate.mockRejectedValue(thrown());
    await button(copy.submitTemplate).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.submitBroke);
    await expect.element(button(copy.submitTemplate)).toBeEnabled();
    // Sent: the draft is brought back as sent, at its top, where a strip says so; it goes nowhere else.
    const refreshes = navigation.refreshes;
    window.scrollTo({ top: 400, behavior: "instant" });
    actions.submitTemplate.mockResolvedValue({ ok: true });
    await button(copy.submitTemplate).click();
    await vi.waitFor(() => expect(navigation.refreshes).toBe(refreshes + 1), WAIT);
    expect(window.scrollY).toBe(0);
    expect(navigation.pushed).toEqual([]);
    // The button stays pending till the page is back with the words waiting.
    await expect.element(button(copy.submitTemplate)).toHaveAttribute("aria-busy", "true");
    expect(page.getByRole("alert").query()).toBeNull();
  });

  describe("a rolling one", () => {
    const when = () => page.getByRole("region", { name: copy.sections.when });
    const send = () => page.getByRole("region", { name: copy.sections.send });
    const DAY = 24 * 60 * 60 * 1000;
    // Two the filter finds: one first seen weeks ago, one an hour ago, by the
    // test's clock, so worked out in the test rather than when the file loads.
    const rollingData = () => ({
      ...exampleBroadcastData,
      countedFrom: { "first-seen": [Date.now() - 30 * DAY, Date.now() - 60 * 60 * 1000] },
    });

    it("starts a day after we first see them, with no finish, says who gets it immediately and after, and goes once again", async () => {
      const actions = await renderWriter({ data: rollingData() });
      await when().getByRole("tab", { name: copy.rolling.name }).click();
      await vi.waitFor(
        () =>
          expect(actions.save.mock.calls.at(-1)?.[2]).toEqual({
            afterDays: 1,
            afterWhat: "first-seen",
            endsOn: null,
            finishMinutes: null,
          }),
        WAIT,
      );
      // Its days, what they count from and its last day, in place of a time and how long it keeps trying.
      expect(when().getByRole("combobox", { name: copy.keepsTryingFor }).query()).toBeNull();
      await expect
        .element(when().getByRole("button", { name: copy.rolling.lastDay }))
        .toHaveTextContent(copy.rolling.noLastDay);
      await expect.element(send().getByText(copy.rolling.thenWho("first-seen", 1))).toBeVisible();
      await expect.element(send().getByText(copy.rolling.untilStopped)).toBeVisible();
      await expect
        .element(send().getByText(mailingsCopy.mailingPages.sendFacts.count(1, "email"), { exact: true }))
        .toBeVisible();
      // It sends to more as people come, so has no count of everyone it finds now, there or over the list.
      expect(send().getByText(mailingsCopy.mailingPages.sendFacts.what, { exact: true }).query()).toBeNull();
      await expect.element(page.getByText(copy.willGet(1, "email", true))).toBeVisible();
      // With no last day, it can go: it goes on till it's stopped.
      await expect.element(button(copy.rolling.schedule)).toBeEnabled();
      // With no days, everyone it finds now.
      await when().getByRole("textbox", { name: copy.rolling.days }).fill("0");
      await expect
        .element(send().getByText(mailingsCopy.mailingPages.sendFacts.count(2, "email"), { exact: true }))
        .toBeVisible();
      await vi.waitFor(() => expect(actions.save.mock.calls.at(-1)?.[2]).toMatchObject({ afterDays: 0 }), WAIT);
      // A day a few weeks off, near enough that the calendar reaches it in a few steps.
      const lastDay = addDays(today("Europe/London"), 21);
      await chooseDay(when().getByRole("button", { name: copy.rolling.lastDay }), lastDay);
      await vi.waitFor(
        () =>
          expect(actions.save.mock.calls.at(-1)?.[2]).toEqual({
            afterDays: 0,
            afterWhat: "first-seen",
            endsOn: lastDay,
          }),
        WAIT,
      );
      await expect.element(send().getByText(copy.rolling.untilDay(shortDay(lastDay, "en-GB")))).toBeVisible();
      await when().getByRole("tab", { name: copy.rolling.once }).click();
      await vi.waitFor(
        () => expect(actions.save.mock.calls.at(-1)?.[2]).toEqual({ afterDays: null, afterWhat: null, endsOn: null }),
        WAIT,
      );
      await expect.element(when().getByRole("combobox", { name: copy.keepsTryingFor })).toBeVisible();
    });

    it("opens on an event message's fields, its events by name, counting none immediately from a time it hasn't", async () => {
      await renderWriter({
        data: { ...rollingData(), filter: { list: "supporters", params: { event: ["evt-3", "evt-gone"] } } },
        draft: {
          ...exampleBroadcastEmail,
          topics: [],
          filter: { list: "supporters", params: { event: ["evt-3", "evt-gone"] } },
          afterDays: 1,
          afterWhat: "event-signup",
          endsAt: new Date("2099-02-25T00:00:00Z"),
          finishMinutes: null,
        },
      });
      await expect
        .element(when().getByRole("combobox", { name: copy.rolling.what }))
        .toHaveDisplayValue(copy.rolling.after("event-signup", ["PauseAI London March"]));
      await expect
        .element(when().getByRole("button", { name: copy.rolling.lastDay }))
        .toHaveTextContent("Tue 24 Feb 2099");
      await expect
        .element(send().getByText(mailingsCopy.mailingPages.sendFacts.count(0, "email"), { exact: true }))
        .toBeVisible();
      await expect.element(button(copy.rolling.schedule)).toBeVisible();
      await expect.element(page.getByText(copy.willGetGoing(0, 0, "email", 2, true))).toBeVisible();
      // With a last day, it isn't warned of going on after its event.
      expect(page.getByText(copy.rolling.noEndForEvent).query()).toBeNull();
    });

    it("starts an event message's last day on its event's day, so it adds no one after", async () => {
      const day = addDays(today("Europe/London"), 30);
      const lobby = {
        id: "evt-lobby",
        name: "Parliament Lobby",
        startAt: new Date(`${day}T10:00:00Z`),
        timeZone: null,
      };
      const filter = { list: "supporters" as const, params: { event: lobby.id } };
      const data = rollingData();
      const actions = await renderWriter({
        data: { ...data, filter, choices: { ...data.choices, events: [...data.choices.events, lobby] } },
        draft: { ...exampleBroadcastEmail, topics: [], filter },
      });
      await when().getByRole("tab", { name: copy.rolling.name }).click();
      await vi.waitFor(
        () =>
          expect(actions.save.mock.calls.at(-1)?.[2]).toEqual({
            afterDays: 1,
            afterWhat: "event-signup",
            endsOn: day,
            finishMinutes: null,
          }),
        WAIT,
      );
      await expect
        .element(when().getByRole("button", { name: copy.rolling.lastDay }))
        .toHaveTextContent(shortDay(day, "en-GB"));
      expect(page.getByText(copy.rolling.noEndForEvent).query()).toBeNull();
    });

    it("warns an event message with no last day that it would go on after its event", async () => {
      await renderWriter({
        draft: { ...exampleBroadcastEmail, topics: [], afterDays: 1, afterWhat: "event-signup", finishMinutes: null },
      });
      await expect.element(page.getByText(copy.rolling.noEndForEvent)).toBeVisible();
    });

    it("warns that WhatsApp may not approve new words before it starts, as it starts once scheduled", async () => {
      await renderWriter({
        draft: {
          ...exampleBroadcastText,
          title: "Hi there",
          body: exampleTextWords,
          afterDays: 1,
          afterWhat: "first-seen",
        },
      });
      await expect.element(page.getByText(copy.approvalSoon)).toBeVisible();
    });
  });

  it("warns that WhatsApp may not approve new words before a time less than a day off", async () => {
    const soon = new Date(Date.now() + 6 * 60 * 60 * 1000);
    await renderWriter({ draft: { ...exampleBroadcastText, title: "Hi there", body: exampleTextWords, dueAt: soon } });
    await expect.element(page.getByText(copy.approvalSoon)).toBeVisible();
  });

  it("says why Schedule didn't, when WhatsApp didn't take the words it sent for approval", async () => {
    const actions = await renderWriter({
      draft: { ...exampleBroadcastText, title: "Hi there", body: exampleTextWords },
    });
    actions.schedule.mockResolvedValue({ ok: false, reason: "not-taken", said: "Bad" });
    await button(copy.schedule(412, "text")).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.submitFailed("Bad"));
    await expect.element(button(copy.schedule(412, "text"))).toBeEnabled();
    actions.schedule.mockResolvedValue({ ok: false, reason: "not-ready" });
    await button(copy.schedule(412, "text")).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.submitRefused["not-ready"]!);
  });

  it("says the site has changed under the page over the draft, not under Send for approval", async () => {
    const actions = await renderWriter({ draft: newWords });
    actions.submitTemplate.mockRejectedValueOnce(gone());
    await button(copy.submitTemplate).click();
    await expect.element(page.getByText(mailingsCopy.mailingPages.savePill.outdated)).toBeInTheDocument();
    await expect.element(page.getByText(copy.submitBroke)).not.toBeInTheDocument();
    await expect.element(button(copy.submitTemplate)).toBeEnabled();
  });

  it("sends no words for approval while they won't save", async () => {
    const actions = await renderWriter({ draft: newWords });
    actions.save.mockRejectedValue(new Error("offline"));
    await page.getByRole("textbox", { name: copy.templateWords }).fill("Hi again, not saved");
    await button(copy.submitTemplate).click();
    await expect.poll(() => actions.save.mock.calls.length, WAIT).toBeGreaterThanOrEqual(1);
    await expect.element(button(copy.submitTemplate)).toBeEnabled();
    expect(actions.submitTemplate).not.toHaveBeenCalled();
  });

  it("can't send words for approval before there are any, or while anything but the time stops it", async () => {
    await renderWriter({ draft: exampleBroadcastText });
    await pick(copy.newTemplate);
    await expect.element(button(copy.submitTemplate)).toBeDisabled();
  });

  it("sends words for approval with no time chosen, but not with no number to send from, or nothing to send by", async () => {
    const draft = { ...exampleBroadcastText, title: "Hi there", body: exampleTextWords, dueAt: null };
    const { unmount } = await render(
      <BroadcastWriter
        data={exampleBroadcastData}
        draft={draft}
        who={<p>Who</p>}
        actions={fakeActions() as unknown as BroadcastWriterActions}
      />,
    );
    await expect.element(button(copy.submitTemplate)).toBeEnabled();
    await unmount();
    await renderWriter({ draft, data: { ...exampleBroadcastData, textNumber: null } });
    await expect.element(button(copy.submitTemplate)).toBeDisabled();
  });

  it("sends nothing for approval where nothing can send", async () => {
    await renderWriter({
      draft: { ...exampleBroadcastText, body: exampleTextWords },
      data: { ...exampleBroadcastData, sends: false },
    });
    await expect.element(button(copy.submitTemplate)).toBeDisabled();
  });

  it("shows words WhatsApp is reviewing as they were sent, unchangeable, and takes them back", async () => {
    // Named as it was sent, which names the text too.
    const actions = await renderWriter({ draft: waitingDraft });
    // Who asked, and when, under the dropdown, as an approved template's line is; then its name and words, as sent, each under its label.
    await expect.element(page.getByText(copy.templatePending("jo@pauseai.uk", "19 Oct 2026"))).toBeVisible();
    // And at the top, in amber, as the words are locked till WhatsApp decides.
    await expect
      .element(
        page.getByText(
          copy.awaitingApproval("jo@pauseai.uk", staffTime(sentTemplate.default.requestedAt, PAUSEAI_UK_ORGANISATION)),
        ),
      )
      .toBeVisible();
    await expect.element(page.getByText(copy.templateName, { exact: true })).toBeVisible();
    await expect
      .element(
        page.getByRole("region", { name: copy.sections.write, exact: false }).getByText("Hi there", { exact: true }),
      )
      .toBeVisible();
    expect(page.getByRole("textbox", { name: copy.templateWords }).query()).toBeNull();
    expect(button(copy.submitTemplate).query()).toBeNull();
    // It can be scheduled, and isn't said to send them for approval, as WhatsApp has them.
    await expect.element(button(copy.schedule(412, "text"))).toBeEnabled();
    expect(page.getByText(copy.schedulesForApproval(1)).query()).toBeNull();
    const refreshes = navigation.refreshes;
    // Pressed once, it asks for a second press, and goes back if focus leaves it.
    await button(copy.withdrawTemplate).click();
    await expect.element(button(copy.withdrawSure)).toBeVisible();
    expect(actions.withdrawTemplate).not.toHaveBeenCalled();
    (button(copy.withdrawSure).element() as HTMLButtonElement).blur();
    await expect.element(button(copy.withdrawTemplate)).toBeVisible();
    // Or, left alone, after a few seconds.
    await button(copy.withdrawTemplate).click();
    await expect.element(button(copy.withdrawTemplate), { timeout: 6000 }).toBeVisible();
    await button(copy.withdrawTemplate).click();
    await button(copy.withdrawSure).click();
    await vi.waitFor(() => expect(actions.withdrawTemplate).toHaveBeenCalledWith(4), WAIT);
    await vi.waitFor(() => expect(navigation.refreshes).toBeGreaterThan(refreshes), WAIT);
    expect(toldPage).not.toHaveBeenCalled();
    // With none waiting to take back any more, the page's top says so, and the action has brought the page back.
    actions.withdrawTemplate.mockResolvedValue({ ok: false, reason: "gone" });
    const before = navigation.refreshes;
    await button(copy.withdrawTemplate).click();
    await button(copy.withdrawSure).click();
    await expect.poll(() => toldPage.mock.calls, WAIT).toEqual([[copy.refusals.withdraw.gone]]);
    expect(navigation.refreshes).toBe(before);
  });

  it("says under the button when taking the words back broke, and over the draft when the site has changed under the page", async () => {
    const actions = await renderWriter({ draft: waitingDraft });
    const refreshes = navigation.refreshes;
    actions.withdrawTemplate.mockRejectedValueOnce(thrown());
    await button(copy.withdrawTemplate).click();
    await button(copy.withdrawSure).click();
    await expect.element(page.getByRole("alert").filter({ hasText: staffVocabulary.notDone }), WAIT).toBeVisible();
    actions.withdrawTemplate.mockRejectedValueOnce(gone());
    // The button's as it was to begin with, to press twice again, which takes what it said away.
    await button(copy.withdrawTemplate).click();
    await button(copy.withdrawSure).click();
    await expect.element(page.getByText(mailingsCopy.mailingPages.savePill.outdated)).toBeInTheDocument();
    await expect.element(page.getByText(staffVocabulary.notDone)).not.toBeInTheDocument();
    expect(navigation.refreshes).toBe(refreshes);
    expect(toldPage).not.toHaveBeenCalled();
  });

  it("brings Write fully into view once the words are taken back", async () => {
    const actions = fakeActions();
    const writer = (draft: WrittenBroadcast) => (
      <BroadcastWriter
        data={exampleBroadcastData}
        draft={draft}
        who={<p>Who</p>}
        actions={actions as unknown as BroadcastWriterActions}
      />
    );
    const screen = await render(writer(waitingDraft));
    const scrolled = vi.spyOn(Element.prototype, "scrollIntoView");
    await button(copy.withdrawTemplate).click();
    await button(copy.withdrawSure).click();
    await vi.waitFor(() => expect(actions.withdrawTemplate).toHaveBeenCalledWith(4), WAIT);
    // Not until the page has the words back.
    expect(scrolled).not.toHaveBeenCalled();
    await screen.rerender(writer(takenBack));
    await vi.waitFor(() => expect(scrolled).toHaveBeenCalledWith({ block: "start", behavior: "instant" }), WAIT);
    expect(scrolled.mock.contexts[0]).toBe(document.querySelector('[aria-labelledby="write-title"]'));
    scrolled.mockRestore();
  });

  it("offers to send words for approval again once they're taken back, the button no longer waiting on the page", async () => {
    const actions = fakeActions();
    const writer = (draft: WrittenBroadcast) => (
      <BroadcastWriter
        data={exampleBroadcastData}
        draft={draft}
        who={<p>Who</p>}
        actions={actions as unknown as BroadcastWriterActions}
      />
    );
    const screen = await render(writer(takenBack));
    await button(copy.submitTemplate).click();
    // Pending till the page is back with them waiting.
    await expect.element(button(copy.submitTemplate)).toHaveAttribute("aria-busy", "true");
    await screen.rerender(writer(waitingDraft));
    await button(copy.withdrawTemplate).click();
    await button(copy.withdrawSure).click();
    await vi.waitFor(() => expect(actions.withdrawTemplate).toHaveBeenCalledWith(4), WAIT);
    await screen.rerender(writer(takenBack));
    await expect.element(button(copy.submitTemplate)).toBeEnabled();
    await expect.element(button(copy.submitTemplate)).not.toHaveAttribute("aria-busy", "true");
  });

  it("titles a new text as new until it has words", async () => {
    await renderWriter({ draft: exampleBroadcastText });
    await expect.element(page.getByRole("heading", { name: copy.newTitle.text, level: 1 })).toBeVisible();
  });

  it("says why WhatsApp rejected the words, as they change, till they're sent again", async () => {
    const rejected = exampleTemplate(
      8,
      "Hi there",
      {},
      {
        body: exampleTextWords,
        status: "rejected",
        approvedAt: null,
        rejectedAt: new Date("2026-11-05T14:02:00Z"),
        rejectedReason: "INVALID_FORMAT",
      },
    );
    await renderWriter({ draft: onTemplate(exampleBroadcastText, rejected) });
    // WhatsApp's code in plain words, as the email of it says it.
    const why = page.getByText(copy.rejected(broadcastsCopy.notifications.templateRejectedWhy.reasons.INVALID_FORMAT!));
    await expect.element(why).toBeVisible();
    await page.getByRole("textbox", { name: copy.templateWords }).fill("Hi again");
    await expect.element(button(copy.submitTemplate)).toBeEnabled();
    await expect.element(why).toBeVisible();
  });

  it("previews a bubble, and sends a test to a number only on an approved template", async () => {
    const actions = await renderWriter({ draft: onMarch });
    // Its footer, saying a reply of stop stops these texts.
    await expect.element(page.getByText(TEMPLATE_FOOTER, { exact: true })).toBeVisible();
    await expect.element(page.getByText(/Hi Jane, the march meets/)).toBeVisible();
    // What they'll cost, and the rate, as it may have changed.
    await expect
      .element(page.getByText(textCost(exampleBroadcastData.count, PAUSEAI_UK_ORGANISATION)!.rate))
      .toBeVisible();
    // What will go names the WhatsApp number it's from, the name under it.
    const send = page.getByLabelText("6Send", { exact: false });
    await expect.element(send.getByText("07700 900000", { exact: true })).toBeVisible();
    await expect.element(send.getByText("PauseAI UK", { exact: true })).toBeVisible();
    await expect.element(page.getByText("WhatsApp", { exact: true })).toBeVisible();
    await expect.element(button(copy.sendTest)).toBeDisabled();
    await page.getByLabelText(copy.testTo).fill("+447700900002");
    await button(copy.sendTest).click();
    await vi.waitFor(() => expect(actions.sendTest).toHaveBeenCalledWith(4, expect.any(Array), "+447700900002"), WAIT);
  });

  it("says when a text can't be tested yet, and when there's no number", async () => {
    await renderWriter({
      draft: { ...onMarch, dueAt: null },
      data: { ...exampleBroadcastData, sends: false, textNumber: null },
    });
    await expect.element(page.getByText(copy.testVia.textOff)).toBeVisible();
    await expect.element(page.getByText(copy.noNumber)).toBeVisible();
    // With no number, it's from the name alone, with no time yet.
    await expect
      .element(page.getByLabelText("6Send", { exact: false }).getByText("PauseAI UK", { exact: true }))
      .toBeVisible();
    await expect.element(page.getByText(mailingsCopy.mailingPages.sendFacts.noTime)).toBeVisible();
    // And it can't be scheduled till there's one.
    await expect.element(page.getByText(copy.problems["no-number"])).toBeVisible();
  });
});

describe("BroadcastWriter, a text's top, buttons and second version", () => {
  const top = copy.textTop;
  const places = copy.placeChooser;
  const editing = mailingsCopy.mailingEditor;
  const WROTE = "wrote:regulate-ai";
  const wrote = copy.conditions.wrote("Regulate AI");
  // A conditional variant for those who wrote, as a draft has it: its words, a map and a button, what the map
  // shows, and the variant they're kept as, which stands with WhatsApp as given.
  const version = (status: WhatsAppVariant["status"], condition = WROTE, more: Partial<WhatsAppVariant> = {}) => {
    const parts = { body: saying("Thanks for writing."), header: "location" as const, buttons: [{ text: "Yes" }] };
    const name = status === "draft" ? null : "For those who wrote";
    return {
      condition,
      ...parts,
      place: examplePlace,
      pictureId: null as string | null,
      variant: exampleVariant(7, name, { ...parts, status, footer: null, ...more }),
    };
  };
  // A template with that variant for those who meet its condition, and `own` for everyone else: the march's
  // approved variant, unless given. And a draft on it.
  const twoWaysTemplate = (theirs: ReturnType<typeof version>, own = marchTemplate.default): WhatsAppTemplate => ({
    ...exampleTemplate(12, "March, two ways", { condition: theirs.condition }),
    default: own,
    conditional: theirs.variant,
  });
  const twoWays = (theirs: ReturnType<typeof version>, own = marchTemplate.default): WrittenBroadcast => ({
    ...onTemplate(exampleBroadcastText, twoWaysTemplate(theirs, own)),
    textVersion: theirs,
  });

  const words = () => page.getByRole("button", { name: new RegExp(`^${copy.templateLabel}: `) });
  const pick = async (name: string) => {
    await words().click();
    await pressByKey(page.getByRole("button", { name, exact: true }));
  };
  const preview = () => page.getByLabelText(/^4/);
  const kind = (name: string) => page.getByRole("radio", { name });
  const tab = (count: number) => page.getByRole("tab", { name: `${wrote} · ${count}` });
  const editor = () => page.getByRole("textbox", { name: copy.templateWords });
  const saved = (actions: ReturnType<typeof fakeActions>, changes: Record<string, unknown>) =>
    vi.waitFor(
      () => expect(actions.save).toHaveBeenCalledWith(4, expect.any(Number), expect.objectContaining(changes)),
      WAIT,
    );
  // A second version for those who wrote, from the "+ Only for those who…" menu.
  const addVersion = async () => {
    await button(editing.addOnlyFor).click();
    // The one campaign's choice is in the menu itself.
    await page.getByRole("button", { name: new RegExp(`^${copy.conditions.wrote("Regulate AI")}`) }).click();
  };

  // An approved template whose words aren't the examples' own, for new words to come to.
  const seeYou = exampleTemplate(50, "See you there", {}, { body: saying("See you at the march") });
  const withSeeYou = { ...exampleBroadcastData, templates: [...exampleBroadcastData.templates, seeYou] };

  it("takes new words changed to an approved template's, its header and buttons too, as that template, not to approve again", async () => {
    const actions = await renderWriter({ draft: newWords, data: withSeeYou });
    await editor().fill("See you at the march");
    await expect.element(words()).toHaveAccessibleName(`${copy.templateLabel}: ${seeYou.name}`);
    await expect.element(page.getByRole("heading", { name: seeYou.name, level: 1 })).toBeVisible();
    // Saved as what's written, which the save finds is the template's: the page names no template.
    await saved(actions, { title: "Hi there" });
    expect(actions.save.mock.calls.some(([, , changes]) => "templateId" in (changes as object))).toBe(false);
    expect(button(copy.submitTemplate).query()).toBeNull();
    expect(page.getByText(copy.problems["same-words"]).query()).toBeNull();
  });

  it("takes new words WhatsApp approves while the page is open as approved, and as their template, fixed, once it's listed", async () => {
    const actions = fakeActions();
    const own = (status: "pending" | "approved") =>
      exampleTemplate(51, "See you there", {}, { body: saying("See you at the march"), status });
    const writer = (status: "pending" | "approved", templates: WhatsAppTemplate[]) => (
      <BroadcastWriter
        data={{ ...exampleBroadcastData, templates }}
        draft={onTemplate(exampleBroadcastText, own(status))}
        who={<p>Who</p>}
        actions={actions as unknown as BroadcastWriterActions}
      />
    );
    const screen = await render(writer("pending", exampleTemplates));
    await expect.element(button(copy.withdrawTemplate)).toBeVisible();
    // WhatsApp approves them; the draft says so before the list of approved templates has it, then the list does.
    await screen.rerender(writer("approved", exampleTemplates));
    // Approved, so nothing to send, but still a new template's, free to change, with no Edit to press.
    await expect.element(words()).toHaveAccessibleName(`${copy.templateLabel}: ${copy.newTemplate}`);
    await expect.element(editor()).toBeVisible();
    expect(button(copy.withdrawTemplate).query()).toBeNull();
    expect(button(copy.submitTemplate).query()).toBeNull();
    expect(button(copy.editTemplate).query()).toBeNull();
    await screen.rerender(writer("approved", [...exampleTemplates, own("approved")]));
    await expect.element(words()).toHaveAccessibleName(`${copy.templateLabel}: See you there`);
    await expect.element(editor()).not.toBeInTheDocument();
    // Edit as a new template, at the top right of Write.
    await expect
      .element(
        page
          .getByRole("region", { name: copy.sections.write, exact: false })
          .getByRole("button", { name: copy.editTemplate }),
      )
      .toBeVisible();
    // Worked out from what the page is given, so there's nothing to save.
    expect(actions.save).not.toHaveBeenCalled();
  });

  it("takes a conditional variant changed to an approved one's words as that variant, still free to change", async () => {
    await renderWriter({ draft: newWords, data: withSeeYou });
    await addVersion();
    await editor().fill("See you at the march");
    // Approved already, so only the default variant's words go for approval; on a new template, nothing is fixed.
    await expect.element(page.getByText(copy.textVersions.templates(1))).toBeVisible();
    await expect.element(button(copy.submitTemplate)).toBeVisible();
    await expect.element(editor()).toBeVisible();
    await expect.element(kind(top.none)).toBeEnabled();
    expect(button(copy.editTemplate).query()).toBeNull();
    // Changed, it goes for approval too.
    await editor().fill("See you all at the march");
    await expect.element(button(copy.textVersions.submit(2))).toBeVisible();
  });

  it("takes a conditional variant's words WhatsApp approves while the page is open as approved, fixed, to test", async () => {
    const actions = fakeActions();
    const writer = (status: "pending" | "approved", templates: WhatsAppTemplate[]) => (
      <BroadcastWriter
        data={{ ...exampleBroadcastData, templates }}
        draft={twoWays(version(status))}
        who={<p>Who</p>}
        actions={actions as unknown as BroadcastWriterActions}
      />
    );
    const screen = await render(writer("pending", exampleTemplates));
    await expect.element(page.getByText(copy.testVia.textNew)).toBeVisible();
    await screen.rerender(writer("approved", [...exampleTemplates, twoWaysTemplate(version("approved"))]));
    // Every variant approved: the template is one to choose, chosen, with nothing left to send for approval.
    await expect.element(page.getByText(PROVIDERS.whatsapp.words.testVia("07700 900000"))).toBeVisible();
    await expect.element(words()).toHaveAccessibleName(`${copy.templateLabel}: March, two ways`);
    expect(editor().query()).toBeNull();
    expect(button(copy.submitTemplate).query()).toBeNull();
    expect(button(copy.withdrawTemplate).query()).toBeNull();
    expect(actions.save).not.toHaveBeenCalled();
  });

  // An approved template with two variants, its conditional one for those who wrote; and another of the same two
  // variants, for those registered for an event the site no longer has.
  const flyering: WhatsAppTemplate = {
    ...exampleTemplate(60, "We are flyering", { condition: WROTE }),
    conditional: exampleVariant(61, "We are flyering, for those who wrote", {
      body: saying("Thanks for writing"),
      buttons: [{ text: "Yes" }],
    }),
  };
  const flyeringGone: WhatsAppTemplate = {
    ...flyering,
    id: 62,
    name: "Flyering for a gone event",
    condition: "event:gone",
  };
  const withFlyering = {
    ...exampleBroadcastData,
    templates: [...exampleBroadcastData.templates, flyering, flyeringGone],
  };

  it("marks a template with two variants in the dropdown with who its conditional one is for", async () => {
    await renderWriter({
      draft: exampleBroadcastText,
      data: { ...withFlyering, templates: [...withFlyering.templates, seeYou] },
    });
    await words().click();
    const choice = (name: string) => page.getByRole("button", { name, exact: true });
    // A mark saying it has two, read out after its name, with who the conditional one is for in its tip.
    const twoWords = choice(flyering.name).getByText(copy.twoVariants);
    await expect.element(twoWords).toBeVisible();
    const mark = tipped(twoWords.element());
    expect(tipOf(mark)).toBe(copy.twoVariantsFor(wrote));
    expect(choice(flyering.name).element().getAttribute("aria-describedby")!.split(" ")[0]).toBe(
      mark.parentElement!.id,
    );
    // Its condition as it's stored, where the site has no words for it.
    expect(tipOf(tipped(choice(flyeringGone.name).getByText(copy.twoVariants).element()))).toBe(
      copy.twoVariantsFor("event:gone"),
    );
    // One with a single variant has no mark.
    expect(choice(seeYou.name).getByText(copy.twoVariants).query()).toBeNull();
  });

  it("takes a template with two variants whole, each fixed, and one with a single variant as the whole text", async () => {
    const actions = await renderWriter({ draft: exampleBroadcastText, data: withFlyering });
    await pick(flyering.name);
    await saved(actions, {
      templateId: 60,
      title: flyering.name,
      textVersion: expect.objectContaining({ condition: WROTE, buttons: [{ text: "Yes" }] }),
    });
    await expect.element(words()).toHaveAccessibleName(`${copy.templateLabel}: ${flyering.name}`);
    await expect.element(tab(120)).toHaveAttribute("aria-selected", "true");
    // Both approved, as just chosen: its conditional variant can be tested, and nothing goes for approval.
    await expect.element(page.getByText(PROVIDERS.whatsapp.words.testVia("07700 900000"))).toBeVisible();
    expect(button(copy.submitTemplate).query()).toBeNull();
    expect(page.getByText(copy.schedulesForApproval(1)).query()).toBeNull();
    expect(editor().query()).toBeNull();
    // Nothing has it, so it can be deleted, as any template can.
    await expect.element(button(copy.deleteTemplate)).toBeVisible();
    // Everyone else's words are fixed too, under the same label, beside their tab.
    await tab(292).click();
    await expect.element(page.getByText(editing.exceptLabel(wrote))).toBeVisible();
    await expect.element(page.getByText(copy.templateWords, { exact: true })).toBeVisible();
    expect(editor().query()).toBeNull();
    await expect.element(preview().getByText(/We are flyering/)).toBeVisible();
    await pick(exampleTemplates[2].name);
    await saved(actions, { templateId: exampleTemplates[2].id, textVersion: null });
    // No version's tab in Write, as When has tabs of its own.
    expect(page.getByRole("region", { name: copy.sections.write }).getByRole("tab").query()).toBeNull();
  });

  it("keeps what a conditional variant's header shows when a template with two variants is chosen over it", async () => {
    const on = onTemplate(exampleBroadcastText, flyering);
    const actions = await renderWriter({
      draft: { ...on, textVersion: { ...on.textVersion!, place: examplePlace, pictureId: examplePictureId } },
      data: withFlyering,
    });
    await pick(flyeringGone.name);
    await saved(actions, {
      templateId: 62,
      textVersion: expect.objectContaining({
        condition: "event:gone",
        place: examplePlace,
        pictureId: examplePictureId,
      }),
    });
    // Of the two templates with those variants, the one for that condition.
    await expect.element(words()).toHaveAccessibleName(`${copy.templateLabel}: ${flyeringGone.name}`);
  });

  it("tops new words with a map of the place found, and gives them reply buttons, each in the preview", async () => {
    const actions = await renderWriter({ draft: newWords });
    await expect.element(kind(top.none)).toHaveAttribute("aria-checked", "true");
    await kind(top.place).click();
    await saved(actions, { header: "location" });
    await page.getByLabelText(places.find).fill("parliament square");
    await button(places.findButton).click();
    await vi.waitFor(() => expect(actions.findPlaces).toHaveBeenCalledWith("parliament square"), WAIT);
    await expect.element(preview().getByText(examplePlace.address, { exact: true })).toBeVisible();
    await saved(actions, { place: examplePlace });
    await button(copy.replyButtons.addReply).click();
    await page.getByLabelText(copy.replyButtons.words).fill("I'm coming");
    await expect.element(preview().getByRole("listitem").filter({ hasText: "I'm coming" })).toBeVisible();
    await saved(actions, { buttons: [{ text: "I'm coming" }] });
    // Back to no top: no map in the preview, though the place is kept.
    await kind(top.none).click();
    await expect.element(preview().getByText(examplePlace.address, { exact: true })).not.toBeInTheDocument();
  });

  it("finds no place on a page the site has changed under, and says it's outdated", async () => {
    const actions = await renderWriter({ draft: newWords });
    await kind(top.place).click();
    actions.findPlaces.mockRejectedValueOnce(gone());
    await page.getByLabelText(places.find).fill("parliament square");
    await button(places.findButton).click();
    await expect.element(page.getByText(mailingsCopy.mailingPages.savePill.outdated)).toBeInTheDocument();
    await expect.element(page.getByText(places.none)).toBeVisible();
  });

  it("warns of no Google Maps link first in the words when the top is a map", async () => {
    await renderWriter({
      draft: {
        ...newWords,
        body: {
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Meet https://maps.app.goo.gl/AbCdEfGh12345" }] },
          ],
        },
        header: "location",
        place: examplePlace,
      },
    });
    await expect.element(preview().getByText(examplePlace.address, { exact: true })).toBeVisible();
    expect(page.getByText(copy.mapsFirst).query()).toBeNull();
  });

  it("takes a chosen template's top and buttons, unchangeable, but its place can be found", async () => {
    const templates = exampleTemplates.map((one) =>
      one.id === 3
        ? { ...one, default: { ...one.default, header: "location" as const, buttons: [{ text: "Count me in" }] } }
        : one,
    );
    const actions = await renderWriter({ draft: exampleBroadcastText, data: { ...exampleBroadcastData, templates } });
    await pick(templates[2].name);
    await expect.element(kind(top.place)).toHaveAttribute("aria-checked", "true");
    await expect.element(kind(top.place)).toBeDisabled();
    await expect.element(page.getByLabelText(copy.replyButtons.words)).toBeDisabled();
    await expect.element(page.getByLabelText(copy.replyButtons.words)).toHaveValue("Count me in");
    expect(button(copy.replyButtons.addReply).query()).toBeNull();
    await expect.element(preview().getByRole("listitem").filter({ hasText: "Count me in" })).toBeVisible();
    await page.getByLabelText(places.find).fill("parliament square");
    await button(places.findButton).click();
    await expect.element(preview().getByText(examplePlace.address, { exact: true })).toBeVisible();
    await saved(actions, { place: examplePlace });
    // Another template, with neither, takes them away.
    await pick(templates[0].name);
    await expect.element(kind(top.none)).toHaveAttribute("aria-checked", "true");
    expect(page.getByLabelText(copy.replyButtons.words).query()).toBeNull();
  });

  it("offers the link's preview once the words have a link, for the text and its version, each by its own words", async () => {
    await renderWriter({ draft: newWords });
    await expect.element(kind(top.none)).toHaveAttribute("aria-checked", "true");
    await editor().fill("The march: https://pauseai.uk/march");
    await expect.element(kind(top.linkPreview)).toHaveAttribute("aria-checked", "true");
    // The version starts as a copy of the words, link and all; its own words without one have none.
    await addVersion();
    await expect.element(tab(120)).toHaveAttribute("aria-selected", "true");
    await expect.element(kind(top.linkPreview)).toHaveAttribute("aria-checked", "true");
    await editor().fill("Thanks for writing to your MP.");
    await expect.element(kind(top.none)).toHaveAttribute("aria-checked", "true");
    // Everyone else's still has the text's own link.
    await tab(292).click();
    await expect.element(kind(top.linkPreview)).toHaveAttribute("aria-checked", "true");
  });

  it("adds a second version beside new words, a copy of them, its tab open, and one template till it differs", async () => {
    const actions = await renderWriter({ draft: newWords });
    await addVersion();
    await expect.element(tab(120)).toHaveAttribute("aria-selected", "true");
    await expect.element(tab(292)).toHaveAttribute("aria-selected", "false");
    await expect.element(page.getByText(editing.onlyForLabel(wrote))).toBeVisible();
    await expect.element(page.getByText(copy.textVersions.templates(1))).toBeVisible();
    // A text has one at most, so nothing offers another, nor heads the side.
    expect(button(editing.addOnlyFor).query()).toBeNull();
    expect(page.getByText(editing.partsHeading).query()).toBeNull();
    await saved(actions, { title: "Hi there", textVersion: expect.objectContaining({ condition: WROTE }) });
    await expect.element(button(copy.submitTemplate)).toBeVisible();
    // The same words with a button of its own would be a second template of them, which WhatsApp rejects: said
    // under Send for approval, which waits, till its words are its own.
    await button(copy.replyButtons.addReply).click();
    await page.getByLabelText(copy.replyButtons.words).fill("Coming");
    await expect.element(page.getByText(copy.problems["versions-same-words"])).toBeVisible();
    await expect.element(button(copy.textVersions.submit(2))).toBeDisabled();
    await button(copy.replyButtons.remove).click();
    await expect.element(page.getByText(copy.problems["versions-same-words"])).not.toBeInTheDocument();
    // Its own words: two templates now, both sent for approval.
    await editor().fill("Thanks for writing to your MP.");
    await expect.element(page.getByText(copy.textVersions.templates(2))).toBeVisible();
    await expect.element(button(copy.textVersions.submit(2))).toBeVisible();
    await expect.element(page.getByText(copy.schedulesForApproval(2))).toBeVisible();
    // Its own top and buttons, each making it new words again.
    await kind(top.place).click();
    await page.getByLabelText(places.find).fill("parliament square");
    await button(places.findButton).click();
    await button(copy.replyButtons.addReply).click();
    await page.getByLabelText(copy.replyButtons.words).fill("Done it");
    await saved(actions, {
      textVersion: expect.objectContaining({
        header: "location",
        place: examplePlace,
        buttons: [{ text: "Done it" }],
      }),
    });
    // The preview is theirs, for someone who wrote; the toggle shows everyone else's.
    await expect.element(preview().getByText("Thanks for writing to your MP.")).toBeVisible();
    await expect.element(preview().getByText(examplePlace.address, { exact: true })).toBeVisible();
    await expect.element(preview().getByRole("listitem").filter({ hasText: "Done it" })).toBeVisible();
    await preview().getByRole("button", { name: wrote }).click();
    await expect.element(preview().getByText(/Look for the orange flags/)).toBeVisible();
    await expect.element(preview().getByText(examplePlace.address, { exact: true })).not.toBeInTheDocument();
    // Everyone else's tab: the text's own words, top and buttons.
    await tab(292).click();
    await expect.element(page.getByText(editing.exceptLabel(wrote))).toBeVisible();
    await expect.element(editor()).toMatchTextContent(/Look for the orange flags/);
    await expect.element(kind(top.none)).toHaveAttribute("aria-checked", "true");
  });

  it("offers a conditional variant under a chosen template's facts, which starts as the template's own, free to change", async () => {
    const actions = await renderWriter({ draft: onMarch });
    await addVersion();
    // A new template now, whose variants are both the approved one: nothing to send for approval, and ready to
    // schedule, but each free to change.
    await expect
      .element(page.getByRole("region", { name: copy.sections.write }).getByRole("tab").first())
      .toBeVisible();
    await saved(actions, { title: marchTemplate.name, textVersion: expect.objectContaining({ condition: WROTE }) });
    await expect.element(words()).toHaveAccessibleName(`${copy.templateLabel}: ${copy.newTemplate}`);
    await expect.element(editor()).toBeVisible();
    expect(button(copy.editTemplate).query()).toBeNull();
    expect(page.getByText(copy.textVersions.templates(1)).query()).toBeNull();
    expect(button(copy.submitTemplate).query()).toBeNull();
    await expect.element(button(copy.schedule(412, "text"))).toBeEnabled();
    await expect.element(page.getByText(PROVIDERS.whatsapp.words.testVia("07700 900000"))).toBeVisible();
    expect(page.getByText(copy.problems["same-words"]).query()).toBeNull();
    await editor().fill("Thanks for writing.");
    // Only the conditional variant's words go, as the default one's are approved.
    await expect.element(page.getByText(copy.textVersions.templates(1))).toBeVisible();
    await expect.element(button(copy.submitTemplate)).toBeVisible();
    // Scheduling sends them too, as Schedule says, and the preview is titled for approving them.
    await expect.element(page.getByText(copy.schedulesForApproval(1))).toBeVisible();
    await expect.element(page.getByRole("region", { name: copy.previewNew, exact: false })).toBeVisible();
    // Everyone else's are the approved variant's still, free to change too.
    await tab(292).click();
    await expect.element(editor()).toMatchTextContent(/march\s+meets/);
    await expect.element(kind(top.none)).toBeEnabled();
  });

  it("warns that WhatsApp may not approve a conditional variant's new words before a time less than a day off", async () => {
    const soon = new Date(Date.now() + 6 * 60 * 60 * 1000);
    await renderWriter({ draft: { ...onMarch, dueAt: soon } });
    expect(page.getByText(copy.approvalSoon).query()).toBeNull();
    await addVersion();
    await expect.element(editor()).toBeVisible();
    // Approved words still, till they change.
    expect(page.getByText(copy.approvalSoon).query()).toBeNull();
    await editor().fill("Thanks for writing.");
    await expect.element(page.getByText(copy.approvalSoon)).toBeVisible();
  });

  it("takes the open conditional variant away with its ×, the text's own words then for everyone", async () => {
    const actions = await renderWriter({ draft: newWords });
    await addVersion();
    await editor().fill("Thanks for writing.");
    await button(copy.textVersions.removeVariant).click();
    await expect.element(tab(120)).not.toBeInTheDocument();
    await expect.element(editor()).toMatchTextContent(/Look for the orange flags/);
    await saved(actions, { textVersion: null });
    await expect.element(button(editing.addOnlyFor)).toBeVisible();
  });

  it("makes a conditional variant on approved words the text for everyone with the × on everyone else's tab, as their template", async () => {
    const actions = await renderWriter({ draft: newWords, data: withSeeYou });
    await addVersion();
    await editor().fill("See you at the march");
    await expect.element(page.getByText(copy.textVersions.templates(1))).toBeVisible();
    await tab(292).click();
    await button(copy.textVersions.removeVariant).click();
    await expect.element(tab(292)).not.toBeInTheDocument();
    await expect.element(words()).toHaveAccessibleName(`${copy.templateLabel}: ${seeYou.name}`);
    await saved(actions, { title: "Hi there", textVersion: null });
  });

  it("makes the conditional variant the text for everyone, as new words, with the × on everyone else's tab", async () => {
    const actions = await renderWriter({ draft: onMarch });
    await addVersion();
    await editor().fill("Thanks for writing.");
    await tab(292).click();
    await button(copy.textVersions.removeVariant).click();
    await expect.element(tab(292)).not.toBeInTheDocument();
    await expect.element(words()).toHaveAccessibleName(`${copy.templateLabel}: ${copy.newTemplate}`);
    await expect.element(editor()).toHaveTextContent("Thanks for writing.");
    await saved(actions, { textVersion: null });
  });

  it("shows a version WhatsApp is reviewing as it was sent, unchangeable but for its place, and takes it back", async () => {
    const actions = await renderWriter({ draft: twoWays(version("pending")) });
    await expect.element(tab(120)).toHaveAttribute("aria-selected", "true");
    await expect.element(page.getByText("Thanks for writing.").first()).toBeVisible();
    expect(editor().query()).toBeNull();
    await expect.element(kind(top.place)).toBeDisabled();
    await expect.element(page.getByLabelText(copy.replyButtons.words)).toBeDisabled();
    expect(button(copy.textVersions.removeVariant).query()).toBeNull();
    expect(button(copy.submitTemplate).query()).toBeNull();
    // Its preview, with the footer it'll go with, can't be tested till WhatsApp approves it.
    await expect.element(preview().getByText(TEMPLATE_FOOTER, { exact: true })).toBeVisible();
    await expect.element(page.getByText(copy.testVia.textNew)).toBeVisible();
    // The top of the page says it's waiting, as for the text's own words.
    const sent = version("pending").variant;
    await expect
      .element(
        page.getByText(copy.awaitingApproval("jo@pauseai.uk", staffTime(sent.requestedAt, PAUSEAI_UK_ORGANISATION))),
      )
      .toBeVisible();
    // What its header shows is the broadcast's own: taken away, it's saved with the variant.
    await button(places.remove).click();
    await saved(actions, { textVersion: expect.objectContaining({ condition: WROTE, place: null }) });
    // Taken back from here, as the default variant's words, approved, have no button for it.
    const refreshes = navigation.refreshes;
    await button(copy.withdrawTemplate).click();
    await button(copy.withdrawSure).click();
    await vi.waitFor(() => expect(actions.withdrawTemplate).toHaveBeenCalledWith(4), WAIT);
    await vi.waitFor(() => expect(navigation.refreshes).toBe(refreshes + 1), WAIT);
  });

  it("takes back both versions' words from the text's own, where WhatsApp is reviewing both", async () => {
    await renderWriter({ draft: twoWays(version("pending"), sentTemplate.default) });
    await expect.element(tab(120)).toHaveAttribute("aria-selected", "true");
    expect(page.getByRole("button", { name: copy.withdrawTemplate }).elements()).toHaveLength(1);
  });

  it("offers no × on either tab while WhatsApp is reviewing the text's own words, though the version's are approved", async () => {
    await renderWriter({ draft: twoWays(version("approved"), sentTemplate.default) });
    await expect.element(tab(120)).toHaveAttribute("aria-selected", "true");
    expect(button(copy.textVersions.removeVariant).query()).toBeNull();
    await tab(292).click();
    await expect.element(tab(292)).toHaveAttribute("aria-selected", "true");
    expect(button(copy.textVersions.removeVariant).query()).toBeNull();
  });

  it("previews an approved version as a template, to test, and copes with a condition it has no words for", async () => {
    await renderWriter({ draft: twoWays(version("approved", "gone:yes")) });
    await expect.element(page.getByRole("tab", { name: "gone:yes · 0" })).toBeVisible();
    await expect.element(page.getByRole("tab", { name: "gone:yes · 412" })).toBeVisible();
    await expect.element(preview().getByText(examplePlace.address, { exact: true })).toBeVisible();
    await expect.element(page.getByText(PROVIDERS.whatsapp.words.testVia("07700 900000"))).toBeVisible();
  });

  it("says why WhatsApp rejected a version's words, as they change, till they're sent again", async () => {
    const rejected = version("rejected", WROTE, { rejectedReason: "INVALID_FORMAT" });
    const actions = await renderWriter({ draft: twoWays(rejected) });
    const why = page.getByText(copy.rejected(broadcastsCopy.notifications.templateRejectedWhy.reasons.INVALID_FORMAT!));
    await expect.element(why).toBeVisible();
    await editor().fill("Thanks for writing, again.");
    await saved(actions, { textVersion: expect.objectContaining({ condition: WROTE }) });
    await expect.element(why).toBeVisible();
    await expect.element(button(copy.submitTemplate)).toBeVisible();
  });

  it("previews a conditional variant before the default one has words", async () => {
    const theirs = version("draft");
    await renderWriter({
      draft: {
        ...exampleBroadcastText,
        textVersion: { ...theirs, header: null, variant: { ...theirs.variant, header: null } },
      },
    });
    expect(page.getByText(copy.chooseTemplate).query()).toBeNull();
    await expect.element(preview().getByText("Thanks for writing.")).toBeVisible();
    await expect.element(preview().getByText(TEMPLATE_FOOTER, { exact: true })).toBeVisible();
    await expect.element(preview().getByText(examplePlace.address, { exact: true })).not.toBeInTheDocument();
  });

  it("switches the preview with the version's tabs, and the tabs with the preview's toggle", async () => {
    await renderWriter({ draft: newWords });
    await addVersion();
    await editor().fill("Thanks for writing to your MP.");
    const toggle = () => preview().getByRole("button", { name: wrote });
    await expect.element(toggle()).toHaveAttribute("aria-pressed", "true");
    await expect.element(preview().getByText("Thanks for writing to your MP.")).toBeVisible();
    await tab(292).click();
    await expect.element(toggle()).toHaveAttribute("aria-pressed", "false");
    await expect.element(preview().getByText(/Look for the orange flags/)).toBeVisible();
    await toggle().click();
    await expect.element(tab(120)).toHaveAttribute("aria-selected", "true");
    await expect.element(editor()).toHaveTextContent("Thanks for writing to your MP.");
    await expect.element(preview().getByText("Thanks for writing to your MP.")).toBeVisible();
    await toggle().click();
    await expect.element(tab(292)).toHaveAttribute("aria-selected", "true");
    await expect.element(editor()).toMatchTextContent(/Look for the orange flags/);
  });

  it("keeps the preview's toggle where it was on the screen as it switches the tabs above it", async () => {
    // Room under the writer, as a page has, so it can scroll however tall Write becomes, whatever the window's size.
    document.body.style.paddingBottom = "300vh";
    onTestFinished(() => {
      document.body.style.paddingBottom = "";
    });
    await renderWriter({ draft: newWords });
    await addVersion();
    await editor().fill("Thanks.");
    const toggle = () => preview().getByRole("button", { name: wrote });
    toggle().element().scrollIntoView({ block: "center" });
    const before = toggle().element().getBoundingClientRect().top;
    // Within a few pixels: the page scrolls by whole ones, so a move of a fraction is left over now and then.
    const moved = () => Math.abs(toggle().element().getBoundingClientRect().top - before);
    // Clicked without the focus, as a busy machine can leave it, so nothing hangs on what has it.
    toggle()
      .element()
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await expect.element(tab(292)).toHaveAttribute("aria-selected", "true");
    await expect.poll(moved).toBeLessThan(4);
    // Back again, before the first has stopped holding it, and held still after both have stopped.
    toggle()
      .element()
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await expect.element(tab(120)).toHaveAttribute("aria-selected", "true");
    await new Promise((resolve) => setTimeout(resolve, 2100));
    expect(moved()).toBeLessThan(4);
  });

  // The bubble's buttons, in the list at its foot that has the link button.
  const details = () => preview().getByRole("listitem").filter({ hasText: "Details" });
  const underBubble = () => [...details().element().parentElement!.children].map((item) => item.textContent);

  it("shows a text's link buttons in the preview after its reply buttons, as WhatsApp sends them", async () => {
    const buttons = [{ text: "Details", url: "https://pauseai.uk/march" }, { text: "Yes" }, { text: "No" }];
    await renderWriter({ draft: { ...newWords, buttons } });
    await expect.element(details()).toBeVisible();
    expect(underBubble()).toEqual(["Yes", "No", "Details"]);
  });

  it("shows a version's link buttons in the preview after its reply buttons too", async () => {
    const buttons = [{ text: "Details", url: "https://pauseai.uk/march" }, { text: "Yes" }];
    await renderWriter({ draft: twoWays({ ...version("pending"), buttons }) });
    await expect.element(details()).toBeVisible();
    expect(underBubble()).toEqual(["Yes", "Details"]);
  });
});

describe("BroadcastWriter, a text's picture", () => {
  const top = copy.textTop;
  const pictures = copy.pictureChooser;
  // The first approved template with a picture for its header, in place of the one without; and a draft on it.
  const pictured = { ...marchTemplate, default: { ...marchTemplate.default, header: "image" as const } };
  const withPictured = { ...exampleBroadcastData, templates: [pictured, ...exampleTemplates.slice(1)] };
  const onPictured = onTemplate(exampleBroadcastText, pictured);
  // A conditional variant for those who wrote, a picture for its header, and a draft on a template with it.
  const theirs = (more: Partial<WhatsAppVariant> = {}) =>
    exampleVariant(70, "For those who wrote", { body: exampleTextWords, header: "image", ...more });
  const withTheirs = (variant: WhatsAppVariant): WhatsAppTemplate => ({
    ...exampleTemplate(12, "March, two ways", { condition: WROTE }),
    default: marchTemplate.default,
    conditional: variant,
  });
  const WROTE = "wrote:regulate-ai";
  const wrote = copy.conditions.wrote("Regulate AI");
  const shown = examplePictureId;

  const preview = () => page.getByLabelText(/^4/);
  const kind = (name: string) => page.getByRole("radio", { name });
  const tab = (count: number) => page.getByRole("tab", { name: `${wrote} · ${count}` });
  const saved = (actions: ReturnType<typeof fakeActions>, changes: Record<string, unknown>) =>
    vi.waitFor(
      () => expect(actions.save).toHaveBeenCalledWith(4, expect.any(Number), expect.objectContaining(changes)),
      WAIT,
    );
  /** The picture at the top of the preview's bubble, if it has one. */
  const previewPicture = () => preview().element().querySelector<HTMLImageElement>('img[src^="data:image/png"]');
  const png = (name = "march.png") => new File(["x"], name, { type: "image/png" });
  /** Chooses `file` in the picture box's file picker. */
  const choose = (file: File) => {
    const picker = document.querySelector<HTMLInputElement>('input[type=file][accept="image/jpeg,image/png"]')!;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    picker.files = transfer.files;
    picker.dispatchEvent(new Event("change", { bubbles: true }));
  };
  /** Pastes `files`, or words if there are none, on `on`; says whether the page took the paste as its own. */
  const paste = (on: Element, ...files: File[]) => {
    const data = new DataTransfer();
    if (files.length) for (const file of files) data.items.add(file);
    else data.setData("text/plain", "Some words");
    const event = new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true });
    on.dispatchEvent(event);
    return event.defaultPrevented;
  };
  /** The file each upload sent. */
  const uploaded = (actions: ReturnType<typeof fakeActions>) =>
    actions.uploadPicture.mock.calls.map(([form]) => ((form as FormData).get("file") as File).name);
  const pause = () => new Promise((resolve) => setTimeout(resolve, 100));
  const addVersion = async () => {
    await button(mailingsCopy.mailingEditor.addOnlyFor).click();
    // The one campaign's choice is in the menu itself.
    await page.getByRole("button", { name: new RegExp(`^${copy.conditions.wrote("Regulate AI")}`) }).click();
  };

  it("says a missing picture for new words once, under Send for approval, not again by Schedule", async () => {
    const missing = () => page.getByText(copy.problems["no-picture"]);
    await renderWriter({ draft: { ...newWords, header: "image" } });
    await expect.element(preview().getByText(copy.problems["no-picture"])).toBeVisible();
    expect(missing().all()).toHaveLength(1);
    // Schedule says once to fix it there.
    await expect.element(page.getByText(copy.problems["fix-preview"])).toBeVisible();
  });

  it("says a missing picture for a chosen template by Schedule, as there's nothing to send for approval", async () => {
    const missing = () => page.getByText(copy.problems["no-picture"]);
    await renderWriter({ draft: onPictured, data: withPictured });
    await expect.element(missing()).toBeVisible();
    expect(missing().all()).toHaveLength(1);
    expect(preview().getByText(copy.problems["no-picture"]).query()).toBeNull();
    expect(page.getByText(copy.problems["fix-preview"]).query()).toBeNull();
  });

  it("tops new words with a picture chosen, in the preview once it's kept", async () => {
    const actions = await renderWriter({ draft: newWords });
    await kind(top.picture).click();
    await saved(actions, { header: "image" });
    // No picture yet, so none in the preview.
    await expect.element(page.getByText(pictures.drop)).toBeVisible();
    expect(previewPicture()).toBeNull();
    choose(png());
    await saved(actions, { pictureId: examplePictureId });
    expect(uploaded(actions)).toEqual(["march.png"]);
    await expect.poll(() => previewPicture()?.getAttribute("src")).toBe(shown);
    await expect.element(page.getByRole("img", { name: pictures.shown })).toHaveAttribute("src", shown);
  });

  it("says why a picture chosen won't do, and takes none on a page the site has changed under", async () => {
    const actions = await renderWriter({ draft: { ...newWords, header: "image" } });
    actions.uploadPicture.mockResolvedValueOnce({ ok: false, reason: "too-big" });
    choose(png("huge.png"));
    await expect.element(page.getByText(pictures.refusals["too-big"])).toBeVisible();
    actions.uploadPicture.mockRejectedValueOnce(gone());
    choose(png());
    await expect.element(page.getByText(mailingsCopy.mailingPages.savePill.outdated)).toBeInTheDocument();
    expect(previewPicture()).toBeNull();
    expect(page.getByText(pictures.refusals["too-big"]).query()).toBeNull();
  });

  it("says a picture is too big before sending it, as more than a form can send never reaches the site", async () => {
    const actions = await renderWriter({ draft: { ...newWords, header: "image" } });
    choose(new File([new Uint8Array(MOST_PICTURE_BYTES + 1)], "phone.jpg", { type: "image/jpeg" }));
    await expect.element(page.getByText(pictures.refusals["too-big"])).toBeVisible();
    expect(actions.uploadPicture).not.toHaveBeenCalled();
    // One just small enough goes.
    choose(new File([new Uint8Array(MOST_PICTURE_BYTES)], "phone.jpg", { type: "image/jpeg" }));
    await vi.waitFor(() => expect(actions.uploadPicture).toHaveBeenCalledTimes(1), WAIT);
  });

  it("makes a picture pasted anywhere in Write the text's top, but leaves words and other files pasted alone", async () => {
    const actions = await renderWriter({ draft: newWords });
    const name = page.getByLabelText(copy.templateName).element();
    expect(paste(name)).toBe(false);
    expect(paste(name, new File(["x"], "notes.txt", { type: "text/plain" }))).toBe(false);
    await pause();
    expect(actions.uploadPicture).not.toHaveBeenCalled();
    expect(paste(name, new File(["x"], "notes.txt", { type: "text/plain" }), png())).toBe(true);
    await saved(actions, { header: "image", pictureId: examplePictureId });
    expect(uploaded(actions)).toEqual(["march.png"]);
    await expect.element(kind(top.picture)).toHaveAttribute("aria-checked", "true");
    await expect.poll(() => previewPicture()?.getAttribute("src")).toBe(shown);
  });

  it("says why a picture pasted won't do, as for one chosen, and keeps none on a page the site has changed under", async () => {
    const actions = await renderWriter({ draft: newWords });
    const name = page.getByLabelText(copy.templateName).element();
    actions.uploadPicture.mockResolvedValueOnce({ ok: false, reason: "not-picture" });
    paste(name, png());
    // The header is a picture, and its box says why this one isn't.
    await expect.element(page.getByText(pictures.refusals["not-picture"])).toBeVisible();
    await expect.element(kind(top.picture)).toHaveAttribute("aria-checked", "true");
    // One too big is refused before it's sent.
    paste(name, new File([new Uint8Array(MOST_PICTURE_BYTES + 1)], "phone.png", { type: "image/png" }));
    await expect.element(page.getByText(pictures.refusals["too-big"])).toBeVisible();
    expect(actions.uploadPicture).toHaveBeenCalledTimes(1);
    actions.uploadPicture.mockRejectedValueOnce(gone());
    paste(name, png());
    await expect.element(page.getByText(mailingsCopy.mailingPages.savePill.outdated)).toBeInTheDocument();
    expect(previewPicture()).toBeNull();
  });

  it("pastes no picture where a chosen template's top is another kind", async () => {
    const actions = await renderWriter({ draft: onMarch });
    expect(paste(kind(top.none).element(), png())).toBe(true);
    await pause();
    expect(actions.uploadPicture).not.toHaveBeenCalled();
  });

  it("pastes a picture where a chosen template's top is one, as each send gives it", async () => {
    const actions = await renderWriter({ draft: onPictured, data: withPictured });
    await expect.element(kind(top.picture)).toBeDisabled();
    paste(kind(top.picture).element(), png());
    await saved(actions, { pictureId: examplePictureId });
    await expect.poll(() => previewPicture()?.getAttribute("src")).toBe(shown);
  });

  it("pastes no picture where WhatsApp is reviewing new words", async () => {
    const actions = await renderWriter({ draft: waitingDraft });
    paste(kind(top.none).element(), png());
    await pause();
    expect(actions.uploadPicture).not.toHaveBeenCalled();
  });

  it("pastes a picture as the open version's top, making it new words, and on everyone else's tab as theirs", async () => {
    const actions = await renderWriter({ draft: newWords });
    await addVersion();
    await expect.element(tab(120)).toHaveAttribute("aria-selected", "true");
    paste(kind(top.none).element(), png());
    await saved(actions, {
      textVersion: expect.objectContaining({
        condition: WROTE,
        header: "image",
        pictureId: examplePictureId,
      }),
    });
    await expect.poll(() => previewPicture()?.getAttribute("src")).toBe(shown);
    await tab(292).click();
    await expect.poll(() => previewPicture()).toBeNull();
    paste(kind(top.none).element(), png("theirs.png"));
    await saved(actions, { header: "image", pictureId: examplePictureId });
    await expect.element(kind(top.picture)).toHaveAttribute("aria-checked", "true");
    expect(uploaded(actions)).toEqual(["march.png", "theirs.png"]);
  });

  it("pastes a picture on a conditional variant whose approved header is one, keeping it that variant", async () => {
    const template = withTheirs(theirs());
    const actions = await renderWriter({
      draft: onTemplate(exampleBroadcastText, template),
      data: { ...exampleBroadcastData, templates: [...exampleTemplates, template] },
    });
    await expect.element(kind(top.picture)).toBeDisabled();
    paste(kind(top.picture).element(), png());
    await saved(actions, { textVersion: expect.objectContaining({ pictureId: examplePictureId }) });
    // Its picture is the broadcast's own, so it's the approved variant still: fixed.
    await expect.element(kind(top.picture)).toBeDisabled();
    expect(button(copy.submitTemplate).query()).toBeNull();
  });

  it("pastes no picture on a conditional variant WhatsApp is reviewing", async () => {
    const draft = onTemplate(exampleBroadcastText, withTheirs(theirs({ status: "pending", approvedAt: null })));
    const actions = await renderWriter({
      draft: { ...draft, textVersion: { ...draft.textVersion!, pictureId: examplePictureId } },
    });
    await expect.poll(() => previewPicture()?.getAttribute("src")).toBe(shown);
    paste(kind(top.picture).element(), png());
    await pause();
    expect(actions.uploadPicture).not.toHaveBeenCalled();
  });

  it("previews a conditional variant's picture header only once it has a picture", async () => {
    const draft = onTemplate(
      exampleBroadcastText,
      withTheirs(theirs({ status: "draft", name: null, approvedAt: null })),
    );
    await renderWriter({ draft: { ...draft, title: "Hi there", body: exampleTextWords } });
    await expect.element(page.getByText(pictures.drop)).toBeVisible();
    expect(previewPicture()).toBeNull();
  });
});

describe("BroadcastWriter's examples in the gallery", () => {
  it("logs a draft's actions", async () => {
    await render(<BroadcastWriterExample kind="email" />);
    await page.getByLabelText(copy.subject).fill("Changed");
    await page.getByRole("button", { name: copy.sendTest }).click();
    const log = page.getByRole("list", { name: "Event log" }).getByRole("listitem");
    await expect.element(log.nth(0)).toHaveTextContent('saveBroadcast(3, 4, {"subject":"Changed"})');
    // Filled in for someone made up, meeting what the preview's buttons say.
    await expect
      .element(page.getByText(/^sendBroadcastTestNow\(3, \["has:firstName",.*"jo@pauseai\.uk"\)$/))
      .toBeVisible();
  });

  it("draws each kind of writer", async () => {
    for (const kind of ["choose", "template", "new", "rejected", "off"] as const) {
      const view = await render(<BroadcastWriterExample kind={kind} />);
      await expect.element(page.getByRole("heading", { name: copy.sections.write })).toBeVisible();
      await view.unmount();
    }
  });
});
