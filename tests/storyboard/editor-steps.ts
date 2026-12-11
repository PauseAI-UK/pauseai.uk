// Writing in the letter's editor, as a person does, for the flows that
// edit a letter (campaigns, replies, mailings).
import type { Locator, Page } from "@playwright/test";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { expect } from "./fixtures";

/** The letter's editor: the text box Tiptap draws, labelled by the form's "Message". */
export const editor = (page: Page) => page.getByRole("textbox", { name: copy.form.letterLabel, exact: true });

/** The editor's element: Tiptap puts the editor on it, and so where it has the caret. */
type TiptapElement = HTMLElement & {
  editor: {
    isFocused: boolean;
    isActive: (mark: string) => boolean;
    state: {
      doc: { content: { size: number } };
      selection: {
        empty: boolean;
        $to: {
          parentOffset: number;
          parent: { textContent: string; content: { size: number } };
          before: () => number;
          after: () => number;
        };
      };
    };
  };
};

/**
 * Waits for the editor to have the caret at the start or end of the
 * paragraph that reads `text`. It reads where the caret went a moment after
 * a click or an arrow key, and a key pressed before then lands where the
 * caret was. No person types that fast.
 */
async function caretSettled(page: Page, text: string, at?: "start" | "end") {
  await expect
    .poll(() =>
      editor(page).evaluate(
        (el, { text, at }) => {
          const { $to } = (el as TiptapElement).editor.state.selection;
          const offset = at === undefined || $to.parentOffset === (at === "start" ? 0 : $to.parent.content.size);
          return $to.parent.textContent === text && offset;
        },
        { text, at },
      ),
    )
    .toBe(true);
}

/**
 * Gives the editor focus, and waits out what ProseMirror does then: 20ms
 * later, it puts its own caret back unless it has seen where the browser's
 * went (prosemirror-view's handlers.focus). On a busy machine, a click that
 * focuses the editor can lose its caret to that, and land at the letter's
 * start. A timer due after ProseMirror's runs after it.
 */
async function focusEditor(page: Page, box = editor(page)) {
  await box.focus();
  // eslint-disable-next-line site/no-restricted-syntax -- a timer due after ProseMirror's 20ms one, which runs after it on any machine
  await box.evaluate(() => new Promise((done) => setTimeout(done, 25)));
}

/**
 * Puts the caret in `link`, a link in the Tiptap editor `box`, with a click,
 * and waits until it's there: a link's bubble (LinkPeek) shows for the
 * caret in it, and for the mouse over it, so seen while the click's caret
 * was lost (focusEditor) it would go once a frame hid what's under the
 * mouse. Clicked again until it lands. Not focusEditor first: its focus
 * scrolls the page to the editor's top.
 */
export async function caretInLink(box: Locator, link: Locator) {
  await expect(async () => {
    await link.click();
    expect(
      await box.evaluate((el) => {
        const { editor } = el as TiptapElement;
        return editor.isFocused && editor.isActive("link");
      }),
    ).toBe(true);
  }).toPass();
}

/** Puts the caret in the empty paragraph `index` (from 0) of the Tiptap editor `box`, such as a broadcast's line under its greeting. */
export async function caretInEmpty(box: Locator, index: number) {
  await focusEditor(box.page(), box);
  await box.locator("p").nth(index).click();
  await expect
    .poll(() =>
      box.evaluate((el) => {
        const { $to } = (el as TiptapElement).editor.state.selection;
        return $to.parent.content.size === 0;
      }),
    )
    .toBe(true);
}

/**
 * Puts the caret at the end of the letter in `box`, a Tiptap editor such as
 * a mailing's, to write under what's there: a caret, not a selection, as a
 * link selected at the letter's end ends there too, and a key pressed then
 * would replace it.
 */
export async function caretAtEnd(box: Locator) {
  await caretAtEdge(box, "end");
}

/** Puts the caret at the start of the letter in `box`, a Tiptap editor such as a text's, to write before what's there. */
export async function caretAtStart(box: Locator) {
  await caretAtEdge(box, "start");
}

/**
 * Puts the caret at the start or end of the letter in `box`, and waits until
 * it's there: a key pressed before then lands where the caret was.
 */
async function caretAtEdge(box: Locator, edge: "start" | "end") {
  await focusEditor(box.page(), box);
  await box.press(edge === "start" ? "Control+Home" : "Control+End");
  await expect
    .poll(() =>
      box.evaluate((el, edge) => {
        const { doc, selection } = (el as TiptapElement).editor.state;
        const { $to } = selection;
        return edge === "start"
          ? selection.empty && $to.parentOffset === 0 && $to.before() === 0
          : selection.empty && $to.parentOffset === $to.parent.content.size && $to.after() === doc.content.size;
      }, edge),
    )
    .toBe(true);
}

/**
 * Puts the caret at the start or end of the letter's paragraph that reads
 * `text`: a click in it, and once the caret is there, Home or End.
 */
export async function caretAt(page: Page, text: string, at: "start" | "end") {
  await focusEditor(page);
  await editor(page).getByText(text, { exact: true }).click();
  await caretSettled(page, text);
  await page.keyboard.press(at === "start" ? "Home" : "End");
  await caretSettled(page, text, at);
}

/** Opens a new paragraph above the sign-off, as someone adding to the letter would, with the caret in it. */
export async function newParagraphAboveSignOff(page: Page) {
  await caretAt(page, "Thank you for your consideration,", "start");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowUp");
  await caretSettled(page, "", "start");
}

/** Clicks a toolbar button, then waits for the editor to take focus back, a frame later, as Tiptap gives it. */
export async function toolbar(page: Page, name: string) {
  await page.getByRole("button", { name, exact: true }).click();
  await expect(editor(page)).toBeFocused();
}

/** Pastes `html` into the editor, as a browser does from another app's clipboard. */
export async function paste(page: Page, html: string, text: string) {
  await editor(page).evaluate(
    (el, { html, text }) => {
      const data = new DataTransfer();
      data.setData("text/html", html);
      data.setData("text/plain", text);
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    },
    { html, text },
  );
}
