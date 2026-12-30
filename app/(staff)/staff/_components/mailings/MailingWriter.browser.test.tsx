import { staffHref } from "@/lib/staff-links";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { chooseDay } from "@/tests/browser/date-picker";
import { page, userEvent } from "vitest/browser";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";

const DEFAULT_SENDER = PAUSEAI_UK_ORGANISATION.email.defaultSender;
import { MAX_ATTACHMENT_BYTES } from "@/lib/mailings/attachments";
import { navigation } from "@/tests/browser/navigation";
import { UnrecognizedActionError } from "next/dist/client/components/unrecognized-action-error";
import MailingWriter, { type MailingWriterActions } from "./MailingWriter";
import {
  exampleFreshMailing,
  examplePickedList,
  exampleWriterData,
  exampleWrittenMailing,
} from "./MailingWriter.examples";
import { emailCopy } from "../email/copy";
import { mailingsCopy } from "./copy";
import { MailingWriterExample } from "./MailingWriter.gallery.client";
import { politiciansCopy } from "../politicians/copy";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { asksCopy } from "@/lib/asks/copy";

// Following a link that saves first leaves the page, which would take the test with it.
const { leavePage, toldPage } = vi.hoisted(() => ({ leavePage: vi.fn(), toldPage: vi.fn() }));
vi.mock("@/lib/leave-page.client", () => ({ leavePage }));
// What the writer says at the top of the page, which the signed-in layout shows (RefusalPlace).
vi.mock("../ui/ResultForm", async (original) => ({
  ...(await original<typeof import("../ui/ResultForm")>()),
  useTellPage: () => toldPage,
}));
// A fixed day before the examples' times, as a draft due in the past is moved on when it's opened.
beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-11-20T10:00:00Z"), toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  leavePage.mockClear();
  toldPage.mockClear();
  sessionStorage.clear();
});

/** What a Server Action throws when a deploy since the page opened has taken it away. */
const gone = () => new UnrecognizedActionError('Server Action "x" was not found on the server.');

/** What a Server Action rejects with when the server threw: a digest, so the site isn't told of it again. */
const thrown = () => Object.assign(new Error("An error occurred in the Server Components render."), { digest: "1" });

const copy = mailingsCopy.mailingPages;
const WAIT = { timeout: 3000 };
const FILE = { id: 3, filename: "a.pdf", contentType: "application/pdf", size: 1 };

/** Server Actions that answer as a draft's would, each a mock to change. */
/** A Server Action's stand-in, taking anything, answering as `answer` does. */
const action = (answer: () => unknown) => vi.fn<(...args: unknown[]) => Promise<unknown>>(async () => answer());

function fakeActions() {
  let version = 1;
  return {
    save: action(() => ({ ok: true, version: ++version })),
    attach: action(() => ({ ok: true, version: ++version, attachments: [FILE] })),
    detach: action(() => ({ ok: true, version: ++version, attachments: [] })),
    sendTest: action(() => ({ ok: true, to: "jo@pauseai.uk" })),
    schedule: action(() => ({ ok: true })),
    deleteDraft: action(() => ({ ok: true })),
    leaveOut: action(() => ({ ok: true })),
  };
}

async function renderWriter(props: Partial<Parameters<typeof MailingWriter>[0]> = {}) {
  const actions = fakeActions();
  const view = await render(
    <MailingWriter
      data={exampleWriterData}
      draft={exampleFreshMailing}
      who={<p>{"Who it's to"}</p>}
      actions={actions as unknown as MailingWriterActions}
      {...props}
    />,
  );
  return { actions, view };
}

/** A field by the start of its label: its name also holds what's in it. */
const field = (label: string) => page.getByLabelText(new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
const region = (name: string) => page.getByRole("region", { name });
const preview = () => region(copy.sections.preview);
const status = () => page.getByRole("status").first();
const subject = () => field(copy.subject);
const letter = () => page.getByRole("textbox", { name: copy.letter });
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Types at the end of the letter. */
async function write(text: string) {
  await letter().click();
  await userEvent.keyboard("{Control>}{End}{/Control}");
  await userEvent.keyboard(text);
}

describe("MailingWriter", () => {
  it("starts a draft just made with a greeting by the salutation, from the first Gmail, both saved with its first change", async () => {
    const { actions } = await renderWriter();
    await expect.element(letter()).toHaveTextContent("Dear salutation,");
    await expect.element(status()).toHaveTextContent(copy.savePill.saved);
    await expect.element(page.getByRole("heading", { level: 1 })).toHaveTextContent(politiciansCopy.choosing.newTitle);
    await expect.element(field(copy.fromLegend)).toHaveValue("al@pauseai.uk");
    await field(copy.ask).selectOptions("frontier-ai-letter");
    await expect.poll(() => actions.save.mock.calls.length, WAIT).toBe(1);
    const [id, version, first] = actions.save.mock.calls[0] as [number, number, Record<string, unknown>];
    expect([id, version]).toEqual([12, 1]);
    expect(first).toMatchObject({ ask: "frontier-ai-letter", sentFrom: "al@pauseai.uk" });
    expect(JSON.stringify(first.body)).toContain("salutation");
    await expect.element(page.getByRole("button", { name: copy.deleteDraft })).toBeVisible();
    // Each change after, a moment later, as a save of only what changed: in one save or two, as the moment falls.
    await field(copy.fromLegend).selectOptions("samuel.whitlock@pauseai.uk");
    await field(copy.ask).selectOptions("");
    const later = () => actions.save.mock.calls.slice(1).map((call) => (call as unknown[])[2] as object);
    await expect
      .poll(() => Object.assign({}, ...later()), WAIT)
      .toEqual({ sentFrom: "samuel.whitlock@pauseai.uk", ask: null });
    expect(actions.save.mock.calls[1].slice(0, 2)).toEqual([12, 2]);
  });

  it("greets by name when not everyone has a salutation, and with no field when neither is had by all", async () => {
    const lacking = (ids: string[]) =>
      exampleWriterData.fields.map((f) => ({ ...f, lacking: ids.includes(f.id) ? 1 : 0 }));
    const { view } = await renderWriter({ data: { ...exampleWriterData, fields: lacking(["salutation"]) } });
    await expect.element(letter()).toHaveTextContent("Dear name,");
    await view.unmount();
    await renderWriter({ data: { ...exampleWriterData, fields: lacking(["salutation", "name"]) } });
    await expect.element(letter()).toHaveTextContent("Dear,");
  });

  it("says when someone else saved it first, and saves nothing more", async () => {
    const { actions } = await renderWriter({ draft: exampleWrittenMailing });
    actions.save.mockResolvedValueOnce({ ok: false, reason: "conflict" });
    await expect.element(status()).toHaveTextContent(copy.savePill.saved);
    await subject().fill("Mine");
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.saveStates.conflict);
    await subject().fill("Mine again");
    await pause(1200);
    expect(actions.save).toHaveBeenCalledTimes(1);
  });

  it("stops saving when the site has changed under the page, keeps what's typed as it's left, and takes it back", async () => {
    const { actions, view } = await renderWriter({ draft: exampleWrittenMailing });
    // Leaving it before then keeps nothing.
    window.dispatchEvent(new PageTransitionEvent("pagehide"));
    expect(sessionStorage.length).toBe(0);
    actions.save.mockRejectedValue(gone());
    await subject().fill("After the deploy");
    await expect.element(status()).toHaveTextContent(copy.savePill.outdated);
    // Nothing more is tried till the page is reloaded; what's typed is kept for it as it's left.
    await subject().fill("After the deploy, more");
    await pause(1200);
    expect(actions.save).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new PageTransitionEvent("pagehide"));
    const kept = JSON.parse(sessionStorage.getItem(`draft-unsaved-${exampleWrittenMailing.id}`)!);
    expect(kept).toEqual({ version: exampleWrittenMailing.version, changes: { subject: "After the deploy, more" } });
    await view.unmount();
    // The page, opened again on the new build, saves it, once.
    const again = await renderWriter({ draft: exampleWrittenMailing });
    await expect.element(subject()).toHaveValue("After the deploy, more");
    await expect
      .poll(() => again.actions.save.mock.calls[0]?.[2], WAIT)
      .toMatchObject({ subject: "After the deploy, more" });
    expect(sessionStorage.getItem(`draft-unsaved-${exampleWrittenMailing.id}`)).toBeNull();
  });

  it("takes back a time kept over a reload as a time, and the letter's words into the editor", async () => {
    const dueAt = new Date("2030-01-07T09:30:00Z");
    const body = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Kept words" }] }] };
    sessionStorage.setItem(
      `draft-unsaved-${exampleWrittenMailing.id}`,
      JSON.stringify({ version: exampleWrittenMailing.version, changes: { dueAt, body } }),
    );
    const { actions } = await renderWriter({ draft: exampleWrittenMailing });
    await expect.element(letter()).toHaveTextContent("Kept words");
    await expect.poll(() => actions.save.mock.calls[0]?.[2], WAIT).toMatchObject({ dueAt });
  });

  it("drops what a reload kept when the draft has been saved since, or it can't be read", async () => {
    const key = `draft-unsaved-${exampleWrittenMailing.id}`;
    sessionStorage.setItem(
      key,
      JSON.stringify({ version: exampleWrittenMailing.version - 1, changes: { subject: "Old" } }),
    );
    const first = await renderWriter({ draft: exampleWrittenMailing });
    await expect.element(subject()).toHaveValue(exampleWrittenMailing.subject);
    await first.view.unmount();
    sessionStorage.setItem(key, "{");
    const { actions } = await renderWriter({ draft: exampleWrittenMailing });
    await expect.element(subject()).toHaveValue(exampleWrittenMailing.subject);
    await pause(1200);
    expect(actions.save).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(key)).toBeNull();
  });

  it("is left with nothing kept where the tab can't keep it", async () => {
    const { actions } = await renderWriter({ draft: exampleWrittenMailing });
    actions.save.mockRejectedValue(gone());
    await subject().fill("Lost");
    await expect.element(status()).toHaveTextContent(copy.savePill.outdated);
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    window.dispatchEvent(new PageTransitionEvent("pagehide"));
    expect(setItem).toHaveBeenCalled();
    setItem.mockRestore();
    expect(sessionStorage.length).toBe(0);
  });

  // A draft that can be tested and scheduled, as the scheduling test below has it.
  const ready = {
    ...exampleWrittenMailing,
    sentFrom: "samuel.whitlock@pauseai.uk",
    dueAt: new Date("2099-12-01T09:00:00Z"),
  };
  const readyData = { ...exampleWriterData, fields: [] };

  it("says the page is outdated when a test, or scheduling, finds it so", async () => {
    const { actions, view } = await renderWriter({ draft: ready, data: readyData });
    actions.sendTest.mockRejectedValueOnce(gone());
    await preview().getByRole("button", { name: copy.sendTest }).click();
    await expect.element(status()).toHaveTextContent(copy.savePill.outdated);
    await view.unmount();
    const again = await renderWriter({ draft: ready, data: readyData });
    again.actions.schedule.mockRejectedValueOnce(gone());
    const schedule = page.getByRole("button", { name: copy.schedule(2) });
    await schedule.click();
    await expect.element(status()).toHaveTextContent(copy.savePill.outdated);
    await expect.element(schedule).toBeEnabled();
  });

  it("says a test, or scheduling, didn't work when it throws, with the button back to press again", async () => {
    const { actions } = await renderWriter({ draft: ready, data: readyData });
    actions.sendTest.mockRejectedValueOnce(thrown());
    const test = preview().getByRole("button", { name: copy.sendTest });
    await test.click();
    await expect.element(preview().getByText(copy.testFailed)).toBeVisible();
    await expect.element(test).toBeEnabled();
    actions.schedule.mockRejectedValueOnce(thrown());
    const send = region(copy.sections.send);
    const schedule = send.getByRole("button", { name: copy.schedule(2) });
    await schedule.click();
    await expect.element(send.getByRole("alert")).toHaveTextContent(staffVocabulary.notDone);
    await expect.element(schedule).toBeEnabled();
    // Pressed again, it's scheduled, and no longer says so.
    await schedule.click();
    await expect.element(schedule).toHaveAttribute("aria-busy", "true");
    await expect.element(send.getByRole("alert")).not.toBeInTheDocument();
    expect(actions.schedule).toHaveBeenCalledTimes(2);
  });

  it("says when a save fails, and tries again, with what failed, at the next change", async () => {
    const { actions } = await renderWriter({ draft: exampleWrittenMailing });
    actions.save.mockRejectedValueOnce(new Error("offline"));
    await subject().fill("One");
    await expect.element(status()).toHaveTextContent(copy.savePill.failed);
    await field(copy.fromLegend).selectOptions("samuel.whitlock@pauseai.uk");
    await expect.poll(() => actions.save.mock.calls.length, WAIT).toBe(2);
    expect(actions.save.mock.calls[1][2]).toEqual({
      subject: "One",
      sentFrom: "samuel.whitlock@pauseai.uk",
    });
  });

  it("goes no further while what's typed won't save: no test, no scheduling, no one left out, no leaving", async () => {
    const { actions } = await renderWriter({ draft: { ...ready, ask: "frontier-ai-letter" }, data: readyData });
    actions.save.mockRejectedValue(new Error("offline"));
    await subject().fill("Not saved");
    await expect.element(status()).toHaveTextContent(copy.savePill.failed);
    const test = preview().getByRole("button", { name: copy.sendTest });
    await test.click();
    const schedule = page.getByRole("button", { name: copy.schedule(2) });
    await schedule.click();
    const leaveOut = page.getByRole("button", { name: copy.leaveThemOut }).first();
    await leaveOut.click();
    const who = page.getByRole("link", { name: copy.changeWho });
    await who.click();
    // Each tried the save again, and stopped when it failed, with its button back to press once it saves.
    await expect.poll(() => actions.save.mock.calls.length, WAIT).toBeGreaterThanOrEqual(5);
    await expect.element(schedule).toBeEnabled();
    await expect.element(leaveOut).toBeEnabled();
    await expect.element(who).not.toHaveAttribute("aria-busy", "true");
    expect(actions.sendTest).not.toHaveBeenCalled();
    expect(actions.schedule).not.toHaveBeenCalled();
    expect(actions.leaveOut).not.toHaveBeenCalled();
    expect(leavePage).not.toHaveBeenCalled();
    await expect.element(status()).toHaveTextContent(copy.savePill.failed);
  });

  it("still asks the server to schedule one someone else saved first, for it to refuse or find gone", async () => {
    const { actions } = await renderWriter({ draft: ready, data: readyData });
    actions.save.mockResolvedValue({ ok: false, reason: "conflict" });
    actions.schedule.mockResolvedValue({ ok: false, reason: "gone" });
    await subject().fill("Mine");
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.saveStates.conflict);
    await page.getByRole("button", { name: copy.schedule(2) }).click();
    await expect.poll(() => actions.schedule.mock.calls.length, WAIT).toBe(1);
  });

  it("waits for a save under way before the next", async () => {
    const { actions } = await renderWriter({ draft: exampleWrittenMailing });
    let finish = () => {};
    actions.save.mockImplementationOnce(
      () => new Promise((resolve) => (finish = () => resolve({ ok: true, version: 4 }))),
    );
    await subject().fill("One");
    await expect.poll(() => actions.save.mock.calls.length, WAIT).toBe(1);
    await expect.element(status()).toHaveTextContent(copy.savePill.saving);
    await field(copy.fromLegend).selectOptions("samuel.whitlock@pauseai.uk");
    await pause(1200);
    expect(actions.save).toHaveBeenCalledTimes(1);
    finish();
    await expect.poll(() => actions.save.mock.calls.length, WAIT).toBe(2);
    expect(actions.save.mock.calls[1]).toEqual([12, 4, { sentFrom: "samuel.whitlock@pauseai.uk" }]);
  });

  it("attaches files dropped or picked, and stops at one too big or saved by someone else", async () => {
    const { actions } = await renderWriter();
    const drop = new DataTransfer();
    drop.items.add(new File(["x"], "a.pdf", { type: "application/pdf" }));
    drop.items.add(new File(["y"], "b.pdf", { type: "application/pdf" }));
    await expect.element(page.getByText(copy.dropFiles)).toBeVisible();
    const box = page.getByText(copy.dropFiles).element().parentElement!;
    box.dispatchEvent(new DragEvent("dragover", { dataTransfer: drop, bubbles: true, cancelable: true }));
    box.dispatchEvent(new DragEvent("dragleave", { bubbles: true }));
    box.dispatchEvent(new DragEvent("drop", { dataTransfer: drop, bubbles: true, cancelable: true }));
    await expect.poll(() => actions.attach.mock.calls.length, WAIT).toBe(2);
    const sent = actions.attach.mock.calls.map(([form]) => {
      const data = form as FormData;
      return [data.get("id"), data.get("version"), (data.get("file") as File).name];
    });
    expect(sent).toEqual([
      ["12", "1", "a.pdf"],
      ["12", "2", "b.pdf"],
    ]);
    await expect.element(page.getByRole("button", { name: copy.removeFile("a.pdf") })).toBeVisible();

    actions.attach.mockResolvedValueOnce({ ok: false, reason: "too-big" });
    const picker = page.elementLocator(box.querySelector("input")!);
    await picker.upload([new File(["x"], "big.pdf"), new File(["x"], "next.pdf")]);
    await expect.element(page.getByText(copy.tooBig)).toBeVisible();
    expect(actions.attach).toHaveBeenCalledTimes(3);
    // What was attached before stays as it was.
    await expect.element(page.getByRole("button", { name: copy.removeFile("a.pdf") })).toBeVisible();
    actions.attach.mockResolvedValueOnce({ ok: false, reason: "conflict" });
    await picker.upload(new File(["x"], "late.pdf"));
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.saveStates.conflict);
    expect(actions.attach).toHaveBeenCalledTimes(4);
  });

  it("says a file is too big without sending it, and that one failed to send", async () => {
    const { actions } = await renderWriter({ draft: exampleWrittenMailing });
    const picker = page.elementLocator(document.querySelector<HTMLInputElement>('input[type="file"]')!);
    const big = new File([new Uint8Array(MAX_ATTACHMENT_BYTES + 1)], "big.pdf");
    await picker.upload([big, new File(["x"], "next.pdf")]);
    await expect.element(page.getByText(copy.tooBig)).toBeVisible();
    expect(actions.attach).not.toHaveBeenCalled();

    actions.attach.mockRejectedValueOnce(new Error("Body exceeded 5mb limit"));
    await picker.upload([new File(["x"], "a.pdf"), new File(["x"], "b.pdf")]);
    await expect.element(page.getByText(copy.attachFailed)).toBeVisible();
    expect(actions.attach).toHaveBeenCalledTimes(1);
  });

  it("takes a file off a draft, saying so when it couldn't, or when someone else saved first", async () => {
    const { actions } = await renderWriter({ draft: exampleWrittenMailing });
    const remove = page.getByRole("button", { name: copy.removeFile("programme.pdf") });
    // The request never arrives, or the server throws: said under the files, the file still there.
    actions.detach.mockRejectedValueOnce(thrown());
    await remove.click();
    await expect.element(page.getByText(staffVocabulary.notDone)).toBeVisible();
    await expect.element(remove).toBeEnabled();
    await remove.click();
    await expect.poll(() => actions.detach.mock.calls.at(-1), WAIT).toEqual([12, 3, 1]);
    await expect.element(remove).not.toBeInTheDocument();
    await expect.element(page.getByText(staffVocabulary.notDone)).not.toBeInTheDocument();
  });

  it("says the draft changed elsewhere when a file can't be taken off for that", async () => {
    const { actions } = await renderWriter({ draft: exampleWrittenMailing });
    actions.detach.mockResolvedValueOnce({ ok: false, reason: "conflict" });
    await page.getByRole("button", { name: copy.removeFile("programme.pdf") }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.saveStates.conflict);
    await expect.element(page.getByRole("button", { name: copy.removeFile("programme.pdf") })).toBeVisible();
  });

  it("shows who it's to, who's left out and why, and a filter the site no longer knows", async () => {
    await renderWriter({ data: { ...exampleWriterData, unknown: ["party=Gone"] } });
    await expect.element(page.getByText("Who it's to")).toBeVisible();
    await expect.element(page.getByText(copy.willGet(2))).toBeVisible();
    await expect.element(page.getByText(copy.unknownFilter("party=Gone"))).toBeVisible();
    // The left out, said in an amber strip, and named under it.
    await expect.element(page.getByText(/the filter found/)).toBeVisible();
    await page.getByRole("button", { name: copy.whoTheyAre }).first().click();
    await expect
      .element(page.getByRole("link", { name: "Ned Noaddress" }))
      .toHaveAttribute("href", staffHref.politician(9));
    await expect.element(page.getByText(copy.leftOutReasons.blocked)).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: copy.changeWho }))
      .toHaveAttribute(
        "href",
        `${staffHref.politicians}?house=commons&party=%21Labour&ask=frontier-ai-letter&mailing=12`,
      );
  });

  it("warns under Who of those who've already answered its ask, following the ask chosen, and names them with their answers", async () => {
    await renderWriter({ draft: { ...exampleWrittenMailing, ask: null } });
    const warning = () => page.getByText(/already given an answer/);
    expect(warning().query()).toBeNull();
    const letterAsk = exampleWriterData.asks.find((a) => a.slug === "frontier-ai-letter")!;
    await field(copy.ask).selectOptions(letterAsk.title);
    await expect
      .element(warning())
      .toHaveTextContent(
        copy.alreadyAnswered(1, letterAsk.title, [copy.alreadyAnsweredEach(1, asksCopy.statuses.signed)]),
      );
    await expect.element(status()).toHaveTextContent(copy.savePill.saved);
    // Its Who they are opens the list under it, the last, as it comes after those left out.
    const toggle = page.getByRole("button", { name: copy.whoTheyAre }).last();
    await expect.element(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect.element(toggle).toHaveAttribute("aria-expanded", "true");
    const polly = page.getByRole("link", { name: "Polly Placeholder" });
    await expect.element(polly).toHaveAttribute("href", staffHref.politician(7));
    // Her answer after her name.
    expect(polly.element().parentElement!.textContent).toBe(`Polly Placeholder ${asksCopy.statuses.signed}`);
    await toggle.click();
    await expect.element(polly).not.toBeInTheDocument();
  });

  it("leaves out those a warning names, saving first, then opens the draft afresh", async () => {
    const { actions } = await renderWriter({ draft: { ...exampleWrittenMailing, ask: "frontier-ai-letter" } });
    const buttons = page.getByRole("button", { name: copy.leaveThemOut });
    // Something typed, which goes first.
    await subject().fill("Reminder");
    // Those left out, then those who already answered.
    await buttons.first().click();
    await expect.poll(() => actions.leaveOut.mock.calls).toEqual([[12, [9, 10]]]);
    expect(actions.save).toHaveBeenCalled();
    await expect.poll(() => leavePage.mock.calls).toEqual([[staffHref.mailing(12)]]);
    // Both wait for the draft to come again, as either may have changed who it's to.
    await expect.element(buttons.last()).toBeDisabled();
  });

  it("leaves out those who already answered its ask", async () => {
    const { actions } = await renderWriter({ draft: { ...exampleWrittenMailing, ask: "frontier-ai-letter" } });
    await page.getByRole("button", { name: copy.leaveThemOut }).last().click();
    await expect.poll(() => actions.leaveOut.mock.calls).toEqual([[12, [7]]]);
  });

  it("says at the page's top that the draft has gone when no one can be left out of it, and stays", async () => {
    const { actions } = await renderWriter({ draft: exampleWrittenMailing });
    actions.leaveOut.mockResolvedValueOnce({ ok: false, reason: "gone" });
    const button = page.getByRole("button", { name: copy.leaveThemOut }).first();
    await button.click();
    await expect.poll(() => toldPage.mock.calls).toEqual([[politiciansCopy.choosing.gone]]);
    await expect.element(button).toBeEnabled();
    expect(leavePage).not.toHaveBeenCalled();
  });

  it("says beside Leave them out that it didn't work when it throws, and that the page is outdated when it finds it so", async () => {
    const { actions } = await renderWriter({ draft: exampleWrittenMailing });
    actions.leaveOut.mockRejectedValueOnce(thrown());
    const button = page.getByRole("button", { name: copy.leaveThemOut }).first();
    await button.click();
    const who = region(copy.sections.who);
    await expect.element(who.getByRole("alert")).toHaveTextContent(staffVocabulary.notDone);
    await expect.element(button).toBeEnabled();
    actions.leaveOut.mockRejectedValueOnce(gone());
    await button.click();
    await expect.element(status()).toHaveTextContent(copy.savePill.outdated);
    await expect.element(who.getByRole("alert")).not.toBeInTheDocument();
    await expect.element(button).toBeEnabled();
    expect(leavePage).not.toHaveBeenCalled();
    expect(toldPage).not.toHaveBeenCalled();
  });

  it("chooses who from those yet to answer its ask while no one's ticked, and from everyone with no ask", async () => {
    const none = { ...exampleWriterData, filter: { list: "politicians" as const, params: {}, picked: { ids: [] } } };
    await renderWriter({ data: none, draft: { ...exampleWrittenMailing, ask: "frontier-ai-letter" } });
    await expect
      .element(page.getByRole("link", { name: copy.chooseWho }))
      .toHaveAttribute(
        "href",
        `${staffHref.politicians}?ask=frontier-ai-letter&answer=frontier-ai-letter.invited&answer=frontier-ai-letter.never&mailing=12`,
      );
    await field(copy.ask).selectOptions(copy.noAsk);
    await expect
      .element(page.getByRole("link", { name: copy.chooseWho }))
      .toHaveAttribute("href", `${staffHref.politicians}?mailing=12`);
  });

  it("explains the ask behind its ?", async () => {
    await renderWriter();
    await page.getByRole("button", { name: copy.askHelpLabel }).click();
    await expect.element(page.getByText(copy.askHelp)).toBeVisible();
  });

  it("previews as for those who meet each part's condition, or don't, at a press, and who among them", async () => {
    await renderWriter({ draft: exampleWrittenMailing });
    const signed = preview().getByRole("button", { name: /signed/ });
    // Polly, the first, signed.
    await expect.element(signed).toHaveAttribute("aria-pressed", "true");
    await expect.element(preview().getByText("Polly Placeholder <polly@example.org>")).toBeVisible();
    await expect.element(preview().getByText("Thank you for signing the letter.")).toBeVisible();
    await signed.click();
    await expect.element(signed).toHaveAttribute("aria-pressed", "false");
    await expect.element(preview().getByText("Dora Dummy <dora@example.org>")).toBeVisible();
    await expect.element(preview().getByText("Thank you for signing the letter.")).not.toBeInTheDocument();
    await expect.element(preview().getByText("Dear Lady Dummy,")).toBeVisible();
  });

  it("says when no one gave the answers chosen, and shows no email", async () => {
    const part = (condition: string) => ({
      type: "onlyFor" as const,
      attrs: { condition },
      content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text: condition }] }],
    });
    const two = {
      ...exampleWrittenMailing,
      body: {
        type: "doc" as const,
        content: [part("frontier-ai-letter:signed"), part("!edinburgh-conference-2026:going")],
      },
    };
    await renderWriter({ draft: two });
    const going = preview().getByRole("button", { name: /going/ });
    await expect.element(going).toHaveAttribute("aria-pressed", "false");
    await going.click();
    await expect.element(preview().getByText(copy.noOneMix)).toBeVisible();
    // No email at all, rather than one made up.
    await expect.element(preview().getByText("frontier-ai-letter:signed")).not.toBeInTheDocument();
    await expect.element(preview().getByRole("button", { name: copy.sendTest })).toBeDisabled();
  });

  it("shows anyone the choice picks", async () => {
    const plain = {
      ...exampleWrittenMailing,
      body: {
        type: "doc" as const,
        content: [
          { type: "paragraph" as const, content: [{ type: "field" as const, attrs: { field: "salutation" } }] },
        ],
      },
    };
    await renderWriter({ draft: plain });
    await preview()
      .getByRole("combobox", { name: new RegExp(`^${copy.chooseRecipient}`) })
      .selectOptions("8");
    await expect.element(preview().getByText("Dora Dummy <dora@example.org>")).toBeVisible();
    await expect.element(preview().getByText("Lady Dummy")).toBeVisible();
  });

  it("shows the first recipient once the one chosen is no longer among them", async () => {
    const plain = {
      ...exampleWrittenMailing,
      body: {
        type: "doc" as const,
        content: [{ type: "paragraph" as const, content: [{ type: "field" as const, attrs: { field: "name" } }] }],
      },
    };
    const { view, actions } = await renderWriter({ draft: plain });
    await expect.element(preview().getByText("Polly Placeholder <polly@example.org>")).toBeVisible();
    await view.rerender(
      <MailingWriter
        data={{ ...exampleWriterData, recipients: exampleWriterData.recipients.slice(1) }}
        draft={plain}
        who={<p>{"Who it's to"}</p>}
        actions={actions as unknown as MailingWriterActions}
      />,
    );
    await expect.element(preview().getByText("Dora Dummy <dora@example.org>")).toBeVisible();
  });

  it("names a part for an answer no ask has any more by its ID, to find who it's for", async () => {
    const gone = {
      ...exampleWrittenMailing,
      body: {
        type: "doc" as const,
        content: [
          {
            type: "onlyFor" as const,
            attrs: { condition: "old-event:going" },
            content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text: "See you." }] }],
          },
        ],
      },
    };
    await renderWriter({ draft: gone });
    await expect.element(preview().getByRole("button", { name: "old-event:going" })).toBeVisible();
  });

  it("sends a test copy, to you unless you give another address, once there's a letter, saving the draft first, and says where, or that it couldn't", async () => {
    const { actions } = await renderWriter();
    const test = preview().getByRole("button", { name: copy.sendTest });
    const to = preview().getByLabelText(copy.sendTestTo);
    await expect.element(to).toHaveValue("jo@pauseai.uk");
    await expect.element(test).toBeDisabled();
    // What it needs first, as under Schedule: a subject, and a letter.
    await expect.element(preview().getByText(copy.problems["no-subject"])).toBeVisible();
    await expect.element(preview().getByText(copy.problems["no-letter"])).toBeVisible();
    await subject().fill("Come along");
    // It goes from the Gmail chosen, which is connected.
    await expect.element(preview().getByText(copy.testVia("al@pauseai.uk"))).toBeVisible();
    await write("Come along.");
    await test.click();
    await expect.element(preview().getByText(copy.testSent("jo@pauseai.uk"))).toBeVisible();
    // What's written is saved first, as the test is of the draft as saved.
    // (The subject may have saved itself too, if the letter took a while to type.)
    expect(JSON.stringify(actions.save.mock.calls.at(-1))).toContain("Come along.");
    expect(actions.save.mock.invocationCallOrder.at(-1)).toBeLessThan(actions.sendTest.mock.invocationCallOrder[0]);
    expect(actions.sendTest).toHaveBeenCalledWith(12, 7, "jo@pauseai.uk");
    // Another address; one that isn't one can't be sent to.
    await to.fill("not an address");
    await expect.element(test).toBeDisabled();
    await to.fill(" sam@example.org ");
    await test.click();
    await expect.poll(() => actions.sendTest.mock.calls.at(-1)).toEqual([12, 7, "sam@example.org"]);
    actions.sendTest.mockResolvedValueOnce({ ok: false, reason: "not-sent" });
    await test.click();
    await expect.element(preview().getByText(copy.testFailed)).toBeVisible();
    // Someone who's no longer a recipient: said in its place.
    actions.sendTest.mockResolvedValueOnce({ ok: false, reason: "not-recipient" });
    await test.click();
    await expect.element(preview().getByText(mailingsCopy.refusals.test["not-recipient"])).toBeVisible();
    await expect.element(preview().getByText(copy.testFailed)).not.toBeInTheDocument();
    expect(toldPage).not.toHaveBeenCalled();
    // A draft that's gone: said at the page's top, as the page catching up takes the button away.
    actions.sendTest.mockResolvedValueOnce({ ok: false, reason: "gone" });
    await test.click();
    await expect.poll(() => toldPage.mock.calls).toEqual([[mailingsCopy.refusals.test.gone]]);
  });

  it("has nothing to preview with no one to send to", async () => {
    await renderWriter({ data: { ...exampleWriterData, recipients: [] } });
    await expect.element(page.getByText(copy.noOne)).toBeVisible();
  });

  it("sets when it goes, in London's day, hour and minutes, starting today with no hour, never too soon", async () => {
    vi.useFakeTimers({ now: new Date("2026-07-01T10:30:00Z"), toFake: ["Date"] });
    try {
      const { actions } = await renderWriter({ draft: { ...exampleWrittenMailing, dueAt: null } });
      const when = region(copy.sections.when);
      const day = when.getByRole("button", { name: copy.day });
      const hour = when.getByRole("combobox", { name: copy.hour });
      const minute = when.getByRole("combobox", { name: copy.minutes });
      await expect.element(day).toHaveTextContent("Wed 1 Jul 2026");
      await expect.element(hour).toHaveValue("");
      // The minutes wait for an hour.
      await expect.element(minute).toBeDisabled();
      // It's 11:30 in London: 11:48 is the first run it can go on.
      const option = (name: string) => when.getByRole("option", { name, exact: true });
      await expect.element(option("10")).toBeDisabled();
      await expect.element(option("11")).not.toBeDisabled();
      // Another day, still with no hour, saves nothing.
      await chooseDay(day, "2026-07-03");
      await pause(1200);
      expect(actions.save).not.toHaveBeenCalled();
      await hour.selectOptions("14");
      await expect.poll(() => actions.save.mock.calls.length, WAIT).toBe(1);
      expect(actions.save.mock.calls[0][2]).toEqual({ dueAt: new Date("2026-07-03T13:03:00.000Z") });
      await expect.element(page.getByText("Fri 3 Jul at 14:03")).toBeVisible();
      await minute.selectOptions("48");
      await expect.poll(() => actions.save.mock.calls.length, WAIT).toBe(2);
      expect(actions.save.mock.calls[1][2]).toEqual({ dueAt: new Date("2026-07-03T13:48:00.000Z") });
      // Back to today, a time too soon moves on to the first it can go at; another keeps it.
      await hour.selectOptions("9");
      await expect.poll(() => actions.save.mock.calls.length, WAIT).toBe(3);
      expect(actions.save.mock.calls[2][2]).toEqual({ dueAt: new Date("2026-07-03T08:48:00.000Z") });
      await chooseDay(day, "2026-07-01");
      await expect.poll(() => actions.save.mock.calls.length, WAIT).toBe(4);
      expect(actions.save.mock.calls[3][2]).toEqual({ dueAt: new Date("2026-07-01T10:48:00.000Z") });
    } finally {
      vi.useRealTimers();
    }
  });

  it("opens a draft whose time has gone at the first run it can go on, and saves that", async () => {
    vi.useFakeTimers({ now: new Date("2026-07-01T10:30:00Z"), toFake: ["Date"] });
    try {
      const { actions } = await renderWriter({
        draft: { ...exampleWrittenMailing, dueAt: new Date("2026-06-01T09:00:00Z") },
      });
      await expect.poll(() => actions.save.mock.calls.length, WAIT).toBe(1);
      expect(actions.save.mock.calls[0][2]).toEqual({ dueAt: new Date("2026-07-01T10:48:00.000Z") });
    } finally {
      vi.useRealTimers();
    }
  });

  it("can't be scheduled while anything stops it, and says what", async () => {
    await renderWriter({
      draft: { ...exampleWrittenMailing, sentFrom: null },
      data: { ...exampleWriterData, sends: false },
    });
    const send = region(copy.sections.send);
    await expect.element(send.getByRole("button", { name: copy.schedule(2) })).toBeDisabled();
    await expect.element(send.getByText(copy.problems["no-sender"])).toBeVisible();
    await expect.element(field(copy.fromLegend)).toHaveValue("");
    await expect.element(page.getByRole("option", { name: copy.choose }).first()).toBeDisabled();
    await expect.element(send.getByText(copy.problems["field-lacking"])).toBeVisible();
    await expect.element(send.getByText(copy.cantSend)).toBeVisible();
    await expect.element(send.getByText(copy.problems["cannot-send"])).not.toBeInTheDocument();
  });

  it("counts a letter of only its greeting as no letter", async () => {
    await renderWriter();
    await expect.element(region(copy.sections.send).getByText(copy.problems["no-letter"])).toBeVisible();
  });

  it("schedules one that's ready, and shows it scheduled from the page's top; not one someone changed first", async () => {
    const ready = {
      ...exampleWrittenMailing,
      sentFrom: "samuel.whitlock@pauseai.uk",
      dueAt: new Date("2099-12-01T09:00:00Z"),
    };
    const data = { ...exampleWriterData, fields: [] };
    const { actions, view } = await renderWriter({ data, draft: ready });
    await expect.element(page.getByText(copy.cantSend)).not.toBeInTheDocument();
    const schedule = page.getByRole("button", { name: copy.schedule(2) });
    // Refused for something the page checks too, which the page, shown afresh, then says: it's pressed again.
    actions.schedule.mockResolvedValueOnce({ ok: false, reason: "problems" });
    await schedule.click();
    await expect.poll(() => actions.schedule.mock.calls.length, WAIT).toBe(1);
    await expect.element(schedule).toBeEnabled();
    expect(page.getByRole("alert").all()).toHaveLength(0);
    await schedule.click();
    await expect.poll(() => actions.schedule.mock.calls.length, WAIT).toBe(2);
    expect(actions.schedule).toHaveBeenLastCalledWith(12, 3);
    // Pending still, where it was, till the action brings the scheduled mailing's page back; it isn't fetched again.
    await expect.element(schedule).toHaveAttribute("aria-busy", "true");
    expect(window.scrollY).toBeGreaterThan(0);
    expect(navigation.refreshes).toBe(0);
    // That page takes the writer's place: from its top.
    await view.rerender(<p>Scheduled</p>);
    expect(window.scrollY).toBe(0);
  });

  it("says the draft changed elsewhere when it can't be scheduled for that, with the button back", async () => {
    const { actions } = await renderWriter({ data: readyData, draft: ready });
    actions.schedule.mockResolvedValueOnce({ ok: false, reason: "conflict" });
    const schedule = page.getByRole("button", { name: copy.schedule(2) });
    await schedule.click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.saveStates.conflict);
    await expect.element(status()).toHaveTextContent(copy.savePill.conflict);
    await expect.element(schedule).toBeEnabled();
  });

  it("schedules after a save under way, with the version it saved", async () => {
    const ready = {
      ...exampleWrittenMailing,
      sentFrom: "samuel.whitlock@pauseai.uk",
      dueAt: new Date("2099-12-01T09:00:00Z"),
    };
    const { actions } = await renderWriter({ data: { ...exampleWriterData, fields: [] }, draft: ready });
    let finish = () => {};
    actions.save.mockImplementationOnce(
      () => new Promise((resolve) => (finish = () => resolve({ ok: true, version: 9 }))),
    );
    await subject().fill("Two");
    // Its save under way, not waiting to start.
    await expect.poll(() => actions.save.mock.calls.length, WAIT).toBe(1);
    await page.getByRole("button", { name: copy.schedule(2) }).click();
    await pause(300);
    expect(actions.schedule).not.toHaveBeenCalled();
    finish();
    await expect.poll(() => actions.schedule.mock.calls.length, WAIT).toBe(1);
    expect(actions.schedule).toHaveBeenLastCalledWith(12, 9);
  });

  it("is sent from a connected Gmail, the first to start with, saying what each has left today; and the way to connect yours", async () => {
    await renderWriter();
    const from = region(copy.sections.from);
    expect(
      from
        .getByRole("option")
        .all()
        .map((option) => option.element().textContent),
    ).toEqual(
      ["al@pauseai.uk", "samuel.whitlock@pauseai.uk"].map((address) =>
        mailingsCopy.mailingPages.fromOption(address, "Gmail"),
      ),
    );
    await expect.element(field(copy.fromLegend)).toHaveValue("al@pauseai.uk");
    await expect
      .element(from.getByRole("link", { name: copy.connectOne }))
      .toHaveAttribute("href", `${staffHref.me}#gmail`);
    // The preview's From: the name the Gmail sends as, or with none, its address alone.
    const preview = region(copy.sections.preview);
    await expect.element(preview.getByText("Al Example <al@pauseai.uk>")).toBeVisible();
    await field(copy.fromLegend).selectOptions("samuel.whitlock@pauseai.uk");
    await expect.element(from.getByText(emailCopy.gmail.sentToday(120, "1,800"))).toBeVisible();
    await expect.element(preview.getByText("samuel.whitlock@pauseai.uk", { exact: true })).toBeVisible();
  });

  it("hides the way to connect yours once it's connected", async () => {
    await renderWriter({ data: { ...exampleWriterData, me: "al@pauseai.uk" } });
    await expect.element(field(copy.fromLegend)).toHaveValue("al@pauseai.uk");
    expect(region(copy.sections.from).getByRole("link").query()).toBeNull();
  });

  it("is from the Gmail's own name, filled in to edit, until another's given", async () => {
    const { actions } = await renderWriter({
      draft: { ...exampleWrittenMailing, sentFrom: "al@pauseai.uk", fromName: "" },
    });
    const name = field(copy.fromNameLabel);
    await expect.element(name).toHaveValue("Al Example");
    // Until it's edited, it follows the Gmail chosen; one with no name of its own leaves it empty.
    await field(copy.fromLegend).selectOptions("samuel.whitlock@pauseai.uk");
    await expect.element(name).toHaveValue("");
    await field(copy.fromLegend).selectOptions("al@pauseai.uk");
    await name.fill("Al for PauseAI UK");
    // A slow change of Gmail can be saved before the next: the latest save is what counts.
    await expect
      .poll(() => actions.save.mock.calls.at(-1)?.[2], WAIT)
      .toEqual({ sentFrom: "al@pauseai.uk", fromName: "Al for PauseAI UK" });
    await expect.element(preview().getByText("Al for PauseAI UK <al@pauseai.uk>")).toBeVisible();
    // Another Gmail keeps the name given.
    await field(copy.fromLegend).selectOptions("samuel.whitlock@pauseai.uk");
    await expect.element(name).toHaveValue("Al for PauseAI UK");
    await expect.element(preview().getByText("Al for PauseAI UK <samuel.whitlock@pauseai.uk>")).toBeVisible();
    // Emptied, it's the Gmail's own name again once you leave it.
    await name.clear();
    await expect.element(name).toHaveValue("");
    await expect.element(preview().getByText("samuel.whitlock@pauseai.uk", { exact: true })).toBeVisible();
    // Focused first, so leaving it is a blur of this field, whatever clearing it did to the focus.
    await name.click();
    await expect.element(name).toHaveFocus();
    await userEvent.tab();
    await field(copy.fromLegend).selectOptions("al@pauseai.uk");
    await expect.element(name).toHaveValue("Al Example");
  });

  it("starts from the policy team's Gmail when it's connected, first in the list", async () => {
    const policy = {
      email: DEFAULT_SENDER,
      name: "PauseAI Policy Team",
      connectedAt: new Date("2026-10-03T09:00:00Z"),
      sentToday: 0,
      remaining: 1800,
    };
    await renderWriter({ data: { ...exampleWriterData, senders: [...exampleWriterData.senders, policy] } });
    await expect.element(field(copy.fromLegend)).toHaveValue(DEFAULT_SENDER);
    expect(
      region(copy.sections.from)
        .getByRole("option")
        .all()
        .map((option) => option.element().textContent),
    ).toEqual(
      [DEFAULT_SENDER, "al@pauseai.uk", "samuel.whitlock@pauseai.uk"].map((address) =>
        mailingsCopy.mailingPages.fromOption(address, "Gmail"),
      ),
    );
  });

  it("with no Gmail connected, says so in place of the choice, and links to where one is connected", async () => {
    await renderWriter({ data: { ...exampleWriterData, senders: [] } });
    const from = region(copy.sections.from);
    await expect.element(from.getByText(copy.noSenders)).toBeVisible();
    // Send says no one's chosen yet, nor a time.
    const send = region(copy.sections.send);
    await expect.element(send.getByText(mailingsCopy.mailingPages.sendFacts.noSender)).toBeVisible();
    await expect.element(send.getByText(mailingsCopy.mailingPages.sendFacts.noTime)).toBeVisible();
    expect(from.getByRole("combobox").query()).toBeNull();
    await expect.element(from.getByRole("link", { name: copy.connectOne })).toBeVisible();
  });

  it("says only its owner can connect someone else's Gmail, chosen before it was disconnected", async () => {
    await renderWriter({ draft: { ...exampleWrittenMailing, sentFrom: "kim@pauseai.uk", fromName: null } });
    const from = region(copy.sections.from);
    await expect.element(from.getByText(copy.notConnected)).toBeVisible();
    await expect.element(field(copy.fromLegend)).toHaveValue("kim@pauseai.uk");
    // With no Gmail to take its name from, the name's empty.
    await expect.element(field(copy.fromNameLabel)).toHaveValue("");
    await expect.element(region(copy.sections.send).getByText(copy.problems["not-connected"])).toBeVisible();
  });

  it("saves a draft's change before Change who goes to the list", async () => {
    const { actions } = await renderWriter({ draft: exampleWrittenMailing });
    await field(copy.subject).fill("Changed at once");
    await page.getByRole("link", { name: copy.changeWho }).click();
    await expect.poll(() => leavePage.mock.calls.length, WAIT).toBe(1);
    expect(actions.save).toHaveBeenCalledTimes(1);
    expect(actions.save.mock.calls[0][2]).toEqual({ subject: "Changed at once" });
    expect(leavePage.mock.calls[0][0]).toMatch(/[?&]mailing=12$/);
  });

  it("shows Change who pending from its click, while the draft's saved and the list comes", async () => {
    const { actions } = await renderWriter({ draft: exampleWrittenMailing });
    let finish = () => {};
    actions.save.mockImplementation(async () => {
      await new Promise<void>((resolve) => (finish = resolve));
      return { ok: true, version: 2 };
    });
    await field(copy.subject).fill("Changed at once");
    const link = page.getByRole("link", { name: copy.changeWho });
    await link.click();
    await expect.element(link).toHaveAttribute("aria-busy", "true");
    finish();
    await expect.poll(() => leavePage.mock.calls.length, WAIT).toBe(1);
    // Still pending until the list's page replaces this one.
    await expect.element(link).toHaveAttribute("aria-busy", "true");
  });

  it("goes to the list's ticked tab to change who's ticked, or to choose who, with no one ticked yet", async () => {
    const { view } = await renderWriter({ data: examplePickedList });
    await expect
      .element(page.getByRole("link", { name: copy.changeWho }))
      .toHaveAttribute("href", `${staffHref.politicians}?mailing=12&tab=ticked`);
    await view.unmount();
    await renderWriter({
      data: { ...examplePickedList, filter: { list: "politicians", params: {}, picked: { ids: [] } } },
    });
    await expect.element(page.getByRole("link", { name: copy.chooseWho })).toBeVisible();
  });

  it("adds an ask on the asks page, saving first, and coming back to the draft", async () => {
    await renderWriter({ draft: exampleWrittenMailing });
    const link = page.getByRole("link", { name: copy.newAsk });
    await link.click();
    await expect.poll(() => leavePage.mock.calls.length, WAIT).toBe(1);
    // Marked for the line along the top, till the asks page comes.
    await expect.element(link).toHaveAttribute("data-pending", "true");
    expect(leavePage.mock.calls[0][0]).toMatch(
      /\/staff\/politicians\/asks\/new\?back=%2Fstaff%2Fpoliticians%2Fmailings%2F12$/,
    );
  });

  it("previews an empty letter for one it can't read, such as a part for only some in a list", async () => {
    const odd = {
      type: "doc" as const,
      content: [{ type: "bulletList", content: [{ type: "listItem", content: [{ type: "onlyFor", content: [] }] }] }],
    };
    await renderWriter({ draft: { ...exampleWrittenMailing, body: odd as never } });
    await expect.element(page.getByText(copy.problems["no-letter"]).last()).toBeVisible();
  });
});

describe("MailingWriter's examples in the gallery", () => {
  // Their Server Actions are logged, not sent: pressing each adds its line to the event log.
  const log = () => page.getByRole("list", { name: "Event log" }).getByRole("listitem");

  it("logs a draft just made's first save, with its greeting", async () => {
    await render(<MailingWriterExample draft={false} />);
    await subject().fill("Hello");
    await expect.poll(() => log().nth(0).query()?.textContent).toMatch(/^saveMailing\(12, 1, \{"body"/);
  });

  it("logs a draft's save", async () => {
    await render(<MailingWriterExample draft />);
    await subject().fill("Hello again");
    await expect.poll(() => log().last().query()?.textContent).toMatch(/^saveMailing\(/);
  });

  it("logs a file taken off a draft", async () => {
    await render(<MailingWriterExample draft />);
    await page.getByRole("button", { name: mailingsCopy.mailingPages.removeFile("programme.pdf") }).click();
    await expect.poll(() => log().last().query()?.textContent).toMatch(/^detachFromMailing\(12, /);
  });
});
