import type { Editor, JSONContent } from "@tiptap/react";
import type { MailingChoice } from "@/lib/mailings/fields";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import MailingEditor from "./MailingEditor";
import { mailingsCopy } from "./copy";

const copy = mailingsCopy.mailingEditor;

const fields = [
  { id: "salutation", label: "salutation", lacking: 0 },
  { id: "name", label: "name" },
  { id: "constituency", label: "constituency", lacking: 2 },
];
const conditions = [
  {
    id: "frontier-ai-letter:signed",
    label: "signed the Frontier AI letter",
    covers: 12,
    group: "Frontier AI letter",
    option: "Signed",
  },
  { id: "edinburgh:going", label: "are going to Edinburgh", covers: 3, group: "Edinburgh", option: "Going" },
  // A second answer each, so each ask opens its answers beside the menu.
  {
    id: "frontier-ai-letter:declined",
    label: "declined the Frontier AI letter",
    covers: 4,
    group: "Frontier AI letter",
    option: "Declined",
  },
  { id: "edinburgh:not-going", label: "aren't going to Edinburgh", covers: 2, group: "Edinburgh", option: "Not going" },
];

const paragraph = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content });
const text = (value: string): JSONContent => ({ type: "text", text: value });
const field = (id: string): JSONContent => ({ type: "field", attrs: { field: id } });
/** An empty paragraph, as the editor reports it. */
const EMPTY: JSONContent = { type: "paragraph" };

async function renderEditor(
  content: JSONContent[],
  offered: {
    fields?: MailingChoice[];
    conditions: MailingChoice[];
    conditionTitles?: { only: string; except: string; none: string };
  } = { fields, conditions },
  recipients?: number,
  whatsApp = false,
) {
  const onChange = vi.fn<(doc: JSONContent) => void>();
  await render(
    <>
      <p id="label">Letter</p>
      <MailingEditor
        initial={{ type: "doc", content }}
        onChange={onChange}
        fields={offered.fields ?? fields}
        conditions={offered.conditions}
        conditionTitles={offered.conditionTitles}
        recipients={recipients}
        whatsApp={whatsApp}
        labelledBy="label"
      />
    </>,
  );
  return onChange;
}

const editor = () => page.getByRole("textbox", { name: "Letter" });

/** The last document the editor reported. */
function last(onChange: Awaited<ReturnType<typeof renderEditor>>): JSONContent {
  return onChange.mock.lastCall![0];
}

/**
 * Where the cursor is in the text `line`, or -1 where it's elsewhere, as the
 * editor has it, which is what its buttons and keys act on. The browser's own
 * selection can put the same place several ways: at the start of a line
 * after a break, in that line's text or in the paragraph before it.
 */
function caretIn(line: string): number {
  const { $head } = (editor().element() as HTMLElement & { editor: Editor }).editor.state.selection;
  const between = (from: number, to: number) =>
    $head.parent.textBetween(from, to, undefined, (leaf) => (leaf.type.name === "hardBreak" ? "\n" : " "));
  const before = between(0, $head.parentOffset).split("\n").at(-1)!;
  const after = between($head.parentOffset, $head.parent.content.size).split("\n")[0];
  return before + after === line ? before.length : -1;
}

/**
 * Puts the cursor at the start or end of a line of the letter: clicks it,
 * then presses Home or End until the cursor is there. Under load the
 * editor can take the click after a key, putting the cursor back where it
 * clicked, so one press isn't enough; another does no harm.
 */
async function cursorAt(line: string, end: "start" | "end") {
  await editor().getByText(line).click();
  await expect.element(editor()).toHaveFocus();
  await expect
    .poll(async () => {
      await userEvent.keyboard(end === "start" ? "{Home}" : "{End}");
      return caretIn(line);
    })
    .toBe(end === "start" ? 0 : line.length);
}

/**
 * Puts the cursor `steps` to the right of the letter's start, in a
 * paragraph whose lines are broken, where a line can't be clicked on its
 * own: at `offset` in the text `line`. As cursorAt(), it presses the keys
 * until the cursor is there, as the editor can take the click after them.
 */
async function cursorAfter(steps: number, line: string, offset: number) {
  await editor().click();
  await expect.element(editor()).toHaveFocus();
  await expect
    .poll(async () => {
      await userEvent.keyboard(`{Control>}{Home}{/Control}${"{ArrowRight}".repeat(steps)}`);
      return caretIn(line);
    })
    .toBe(offset);
}

/** Puts the cursor at the end of the letter. */
async function toEnd() {
  await editor().click();
  await userEvent.keyboard("{Control>}{End}{/Control}");
}

describe("MailingEditor", () => {
  it("shows a merge field as a chip by its label, and a part for only some in a box saying who", async () => {
    await renderEditor([
      paragraph(text("Dear "), field("salutation"), text(",")),
      { type: "onlyFor", attrs: { condition: conditions[0].id }, content: [paragraph(text("Thank you."))] },
    ]);
    await expect.element(editor().getByText("salutation", { exact: true })).toBeVisible();
    await expect.element(page.getByText(copy.onlyForLabel(conditions[0].label))).toBeVisible();
  });

  it("shows a field or part no longer offered by its ID", async () => {
    await renderEditor([
      paragraph(field("postcode")),
      { type: "onlyFor", attrs: { condition: "going:old-event" }, content: [paragraph(text("See you."))] },
    ]);
    await expect.element(editor().getByText("postcode", { exact: true })).toBeVisible();
    await expect.element(page.getByText(copy.onlyForLabel("going:old-event"))).toBeVisible();
  });

  it("makes text bold, italic and a bullet point", async () => {
    const onChange = await renderEditor([paragraph(text("Hello"))]);
    await editor().click();
    await userEvent.keyboard("{Control>}a{/Control}");
    for (const name of [copy.bold, copy.italic, copy.bulletList]) {
      await page.getByRole("button", { name }).click();
      await expect.element(page.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
    }
    expect(JSON.stringify(last(onChange))).toContain('"bulletList"');
  });

  it("puts a field in at the cursor from its lozenge, but not one some recipients lack", async () => {
    const onChange = await renderEditor([paragraph(text("Dear "))]);
    await toEnd();
    await page.getByRole("button", { name: "name", exact: true }).click();
    expect(last(onChange).content![0].content).toContainEqual(field("name"));
    const ghost = page.getByRole("button", { name: "constituency", exact: true });
    await expect.element(ghost).toHaveAttribute("aria-disabled", "true");
    await expect.element(ghost).toHaveAccessibleDescription(copy.lacking(2));
    await expect.element(ghost).toHaveAttribute("draggable", "false");
    (ghost.element() as HTMLElement).click();
    expect(JSON.stringify(last(onChange))).not.toContain("constituency");
    await expect
      .element(page.getByRole("button", { name: "salutation", exact: true }))
      .toHaveAccessibleDescription(copy.dragHint);
  });

  it("puts in one of a group of fields from its lozenge's menu, titled for the group", async () => {
    const links = ["Regulate AI", "Sobel bill"].map((option, i) => ({
      id: `mpLink:${i}`,
      label: `Link: ${option}`,
      lacking: 2,
      onlyInPart: true,
      group: "Link to write to MP",
      option,
    }));
    const onChange = await renderEditor([paragraph(text("Write at "))], { fields: [...fields, ...links], conditions });
    await toEnd();
    await page.getByRole("button", { name: "Link to write to MP" }).click();
    const menu = page.getByRole("menu", { name: "Link to write to MP" });
    await expect.element(menu.getByText(copy.fieldGroupIn("Link to write to MP"))).toBeVisible();
    await menu.getByRole("menuitem", { name: "Sobel bill" }).click();
    expect(document.querySelector(":popover-open")).toBeNull();
    expect(last(onChange).content![0].content).toContainEqual(field("mpLink:1"));
  });

  it("puts in a field some lack that can go in a part only for those with it, hovering as any field does", async () => {
    const mp = { id: "mpName", label: "MP's name", lacking: 2, onlyInPart: true };
    const onChange = await renderEditor([paragraph(text("Write to "))], { fields: [...fields, mp], conditions });
    await toEnd();
    const lozenge = page.getByRole("button", { name: "MP's name", exact: true });
    await expect.element(lozenge).toHaveAccessibleDescription(copy.dragHint);
    await expect.element(lozenge).toHaveAttribute("draggable", "true");
    await lozenge.click();
    expect(last(onChange).content![0].content).toContainEqual(field("mpName"));
  });

  it("makes a paragraph only for some, changes who for, then for everyone again", async () => {
    const onChange = await renderEditor([paragraph(text("Thank you."))]);
    await toEnd();
    const only = page.getByRole("group", { name: copy.onlyTitle });
    await page.getByRole("button", { name: copy.addOnlyFor }).click();
    // A group's choices open under it; another group's close them.
    await only.getByText(/^Edinburgh/).click();
    await expect.element(only.getByRole("button", { name: /Going/ })).toBeVisible();
    await only.getByText(/^Frontier AI letter/).click();
    await expect.element(only.getByRole("button", { name: /Going/ })).not.toBeInTheDocument();
    // Pressed again, a group's choices close; and again, open.
    await only.getByText(/^Frontier AI letter/).click();
    await expect.element(only.getByRole("button", { name: /Signed/ })).not.toBeInTheDocument();
    await only.getByText(/^Frontier AI letter/).click();
    const signed = only.getByRole("button", { name: /Signed/ });
    await expect.element(signed.getByText(copy.covers(12), { exact: true })).toBeVisible();
    await signed.click();
    expect(document.querySelector(":popover-open")).toBeNull();
    expect(last(onChange).content![0]).toMatchObject({ type: "onlyFor", attrs: { condition: conditions[0].id } });
    await page.getByRole("button", { name: copy.except }).click();
    const except = page.getByRole("group", { name: copy.exceptTitle });
    await except.getByText(/^Edinburgh/).click();
    await except.getByRole("button", { name: /Going/ }).click();
    expect(last(onChange).content![0]).toMatchObject({ type: "onlyFor", attrs: { condition: `!${conditions[1].id}` } });
    await page.getByRole("toolbar").getByRole("button", { name: copy.forEveryone }).click();
    expect(last(onChange).content![0]).toMatchObject({ type: "paragraph" });
  });

  it("makes a quoted list only for some, quote and all, as a quote can't hold a part", async () => {
    const quotedList: JSONContent = {
      type: "blockquote",
      content: [
        {
          type: "bulletList",
          content: [{ type: "listItem", content: [paragraph(text("First"))] }],
        },
      ],
    };
    const onChange = await renderEditor([paragraph(text("Dear all")), quotedList]);
    await cursorAt("First", "end");
    await page.getByRole("button", { name: copy.addOnlyFor }).click();
    const only = page.getByRole("group", { name: copy.onlyTitle });
    await only.getByText(/^Frontier AI letter/).click();
    await only.getByRole("button", { name: /Signed/ }).click();
    await expect
      .poll(() => onChange.mock.lastCall?.[0].content)
      .toEqual([
        paragraph(text("Dear all")),
        { type: "onlyFor", attrs: { condition: conditions[0].id }, content: [quotedList] },
      ]);
  });

  it("makes a quoted list in a part for everyone from the toolbar, quote and all", async () => {
    const quotedList: JSONContent = {
      type: "blockquote",
      content: [
        {
          type: "bulletList",
          content: [{ type: "listItem", content: [paragraph(text("First"))] }],
        },
      ],
    };
    const onChange = await renderEditor([
      paragraph(text("Dear all")),
      { type: "onlyFor", attrs: { condition: `!${conditions[0].id}` }, content: [quotedList] },
    ]);
    await cursorAt("First", "end");
    await page.getByRole("toolbar").getByRole("button", { name: copy.forEveryone }).click();
    await expect.poll(() => onChange.mock.lastCall?.[0].content).toEqual([paragraph(text("Dear all")), quotedList]);
  });

  const box = (...content: JSONContent[]): JSONContent => ({
    type: "onlyFor",
    attrs: { condition: conditions[0].id },
    content,
  });
  /** The × on the part for only some. */
  const cross = () => editor().getByRole("button", { name: copy.forEveryone });

  it("makes a whole part for everyone from its ×, keeping its words and the cursor in the letter", async () => {
    const onChange = await renderEditor([
      paragraph(text("Dear all")),
      box(paragraph(text("Thank you.")), paragraph(text("See you there."))),
    ]);
    await expect.element(cross()).toHaveAccessibleDescription(copy.forEveryone);
    // Pressed, the cursor stays where it was, not where the × is.
    await cursorAt("Dear all", "end");
    await cross().click();
    expect(last(onChange).content).toEqual([
      paragraph(text("Dear all")),
      paragraph(text("Thank you.")),
      paragraph(text("See you there.")),
    ]);
    await expect.element(editor()).toHaveFocus();
    await expect.element(cross()).not.toBeInTheDocument();
  });

  it("makes a part for everyone from its × by the keyboard too", async () => {
    const onChange = await renderEditor([box(paragraph(text("Thank you.")))]);
    (cross().element() as HTMLButtonElement).focus();
    await userEvent.keyboard("{Enter}");
    expect(last(onChange).content).toEqual([paragraph(text("Thank you."))]);
  });

  it("shows Only those pressed in the toolbar in a part, which takes the lines at the cursor out of it", async () => {
    const onChange = await renderEditor([box(paragraph(text("Thank you.")), paragraph(text("See you there.")))]);
    const toolbar = () => page.getByRole("toolbar").getByRole("button", { name: copy.forEveryone });
    await cursorAt("See you there.", "start");
    await expect.element(toolbar()).toHaveTextContent(copy.onlyThose);
    await expect.element(toolbar()).toHaveAttribute("aria-pressed", "true");
    await toolbar().click();
    expect(last(onChange).content).toEqual([box(paragraph(text("Thank you."))), paragraph(text("See you there."))]);
    await expect.element(toolbar()).not.toBeInTheDocument();
  });

  it("offers Remove except those under a whole line selected in a part all but some get, and not under less", async () => {
    const except = (...content: JSONContent[]): JSONContent => ({
      type: "onlyFor",
      attrs: { condition: `!${conditions[0].id}` },
      content,
    });
    const onChange = await renderEditor([paragraph(text("Dear all")), except(paragraph(text("See you there.")))]);
    const menu = () => page.getByRole("menuitem", { name: copy.remove.except });
    await expect
      .element(page.getByRole("toolbar").getByRole("button", { name: copy.forEveryone }))
      .not.toBeInTheDocument();
    // Less than a line: none.
    await cursorAt("See you there.", "start");
    await expect
      .element(page.getByRole("toolbar").getByRole("button", { name: copy.forEveryone }))
      .toHaveTextContent(copy.exceptThose);
    await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(document.querySelectorAll(":popover-open")).toHaveLength(0);
    // The whole line: under its end.
    await userEvent.keyboard("{Shift>}{End}{/Shift}");
    await expect.element(menu()).toBeVisible();
    const under = document.querySelector(":popover-open")!.getBoundingClientRect();
    const words = editor().getByText("See you there.").element().getBoundingClientRect();
    expect(under.top).toBeGreaterThanOrEqual(words.bottom - 1);
    await menu().click();
    expect(last(onChange).content).toEqual([paragraph(text("Dear all")), paragraph(text("See you there."))]);
    // Selected outside a part, none.
    await expect.poll(() => document.querySelectorAll(":popover-open")).toHaveLength(0);
  });

  it("offers Remove only those under a part's lines selected, and none for a whole line outside a part", async () => {
    const onChange = await renderEditor([paragraph(text("Dear all")), box(paragraph(text("Thank you.")))]);
    await cursorAt("Thank you.", "start");
    await userEvent.keyboard("{Shift>}{End}{/Shift}");
    await expect.element(page.getByRole("menuitem", { name: copy.remove.onlyFor })).toBeVisible();
    await page.getByRole("menuitem", { name: copy.remove.onlyFor }).click();
    expect(last(onChange).content).toEqual([paragraph(text("Dear all")), paragraph(text("Thank you."))]);
    await cursorAt("Dear all", "start");
    await userEvent.keyboard("{Shift>}{End}{/Shift}");
    expect(document.querySelectorAll(":popover-open")).toHaveLength(0);
  });

  it("searches a group of many, showing none till something's typed, then those with it", async () => {
    const events = ["Leeds talk", "London social", "Leeds flyering"].map((name, i) => ({
      id: `event:${i}`,
      label: `went to ${name}`,
      group: "Registered for",
      option: name,
      covers: 3,
      searchable: true,
    }));
    const onChange = await renderEditor([paragraph(text("See you there."))], { fields, conditions: events });
    await toEnd();
    const only = page.getByRole("group", { name: copy.onlyTitle });
    await page.getByRole("button", { name: copy.addOnlyFor }).click();
    await only.getByText(/^Registered for/).click();
    expect(only.getByRole("button", { name: /Leeds talk/ }).query()).toBeNull();
    await only.getByRole("searchbox", { name: staffVocabulary.filters.narrow }).fill("leeds");
    await expect.element(only.getByRole("button", { name: /Leeds talk/ })).toBeVisible();
    await expect.element(only.getByRole("button", { name: /Leeds flyering/ })).toBeVisible();
    expect(only.getByRole("button", { name: /London social/ }).query()).toBeNull();
    await only.getByRole("button", { name: /Leeds flyering/ }).click();
    expect(last(onChange).content![0]).toMatchObject({ type: "onlyFor", attrs: { condition: "event:2" } });
  });

  it("counts those an except part leaves in, out of the recipients", async () => {
    await renderEditor([paragraph(text("Thank you."))], { fields, conditions }, 20);
    await page.getByRole("button", { name: copy.except }).click();
    const except = page.getByRole("group", { name: copy.exceptTitle });
    await except.getByText(/^Frontier AI letter/).click();
    await expect
      .element(except.getByRole("button", { name: /Signed/ }).getByText(copy.covers(8), { exact: true }))
      .toBeVisible();
  });

  it("puts a field in from its lozenge by Enter or space, and not by other keys", async () => {
    const onChange = await renderEditor([paragraph(text("Dear "))]);
    await toEnd();
    const name = page.getByRole("button", { name: "name", exact: true }).element() as HTMLElement;
    name.focus();
    await userEvent.keyboard("a");
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.keyboard("{Enter}");
    expect(last(onChange).content![0].content).toEqual([text("Dear "), field("name")]);
    // Tiptap focuses the editor a frame after the field goes in, which would take a later focus back from the lozenge.
    await expect.element(editor()).toHaveFocus();
    name.focus();
    await userEvent.keyboard(" ");
    expect(last(onChange).content![0].content).toEqual([text("Dear "), field("name"), field("name")]);
  });

  it("drags a field in as the editor reads it", async () => {
    await renderEditor([paragraph(text("Dear "))]);
    const button = page.getByRole("button", { name: "name", exact: true });
    await expect.element(button).toBeVisible();
    const dragged = new DataTransfer();
    button.element().dispatchEvent(new DragEvent("dragstart", { dataTransfer: dragged, bubbles: true }));
    expect(dragged.getData("text/html")).toBe('<span data-field="name">name</span>');
    expect(dragged.getData("text/plain")).toBe("name");
  });

  it("says when there's no condition, or that no recipient answered an ask where they're all asks", async () => {
    await renderEditor([paragraph(text("Dear"))], { conditions: [], conditionTitles: copy.askedTitles });
    await expect.element(page.getByText(copy.askedTitles.none)).toBeVisible();
  });

  it("says when there's no condition, and types { when no field can be used", async () => {
    const onChange = await renderEditor([paragraph(text("Dear"))], { fields: [fields[2]], conditions: [] });
    await expect.element(page.getByText(copy.noConditions)).toBeVisible();
    await toEnd();
    await userEvent.keyboard("{{");
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
    expect(last(onChange).content![0].content).toEqual([text("Dear{")]);
  });

  it("offers the fields when { is typed, and puts the one picked where it was typed", async () => {
    const onChange = await renderEditor([paragraph(text("Dear "))]);
    await toEnd();
    await userEvent.keyboard("{{");
    const menu = page.getByRole("menu", { name: copy.pickField });
    await expect.element(menu.getByRole("menuitem", { name: "salutation" })).toHaveFocus();
    await menu.getByRole("menuitem", { name: "salutation" }).click();
    await expect.element(menu).not.toBeInTheDocument();
    expect(last(onChange).content![0].content).toEqual([text("Dear "), field("salutation")]);
  });

  it("moves through the menu of fields every recipient has with the arrow keys, round from either end", async () => {
    const onChange = await renderEditor([paragraph(text("Dear "))]);
    await toEnd();
    await userEvent.keyboard("{{");
    const menu = page.getByRole("menu", { name: copy.pickField });
    await expect.element(menu.getByRole("menuitem", { name: "salutation" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    await expect.element(menu.getByRole("menuitem", { name: "name" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    await expect.element(menu.getByRole("menuitem", { name: "salutation" })).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}");
    await expect.element(menu.getByRole("menuitem", { name: "name" })).toHaveFocus();
    await userEvent.keyboard("x");
    await expect.element(menu.getByRole("menuitem", { name: "name" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(last(onChange).content![0].content).toEqual([text("Dear "), field("name")]);
  });

  describe("Backspace and a part for only some", () => {
    const box = (condition: string, ...content: JSONContent[]): JSONContent => ({
      type: "onlyFor",
      attrs: { condition },
      content,
    });

    it("at the start of a box, takes its text out rather than into a box just before it", async () => {
      const onChange = await renderEditor([
        box(conditions[0].id, paragraph(text("Thanks."))),
        box("going:edinburgh", paragraph(text("See you there."))),
      ]);
      await cursorAt("See you there.", "start");
      await userEvent.keyboard("{Backspace}");
      expect(last(onChange).content).toEqual([
        box(conditions[0].id, paragraph(text("Thanks."))),
        paragraph(text("See you there.")),
      ]);
    });

    it("inside a box, deletes as anywhere else: a letter, a selection, or the break before a second line", async () => {
      const onChange = await renderEditor([box(conditions[0].id, paragraph(text("One")), paragraph(text("Two")))]);
      await cursorAt("Two", "end");
      await userEvent.keyboard("{Backspace}");
      expect(last(onChange).content).toEqual([box(conditions[0].id, paragraph(text("One")), paragraph(text("Tw")))]);
      await userEvent.keyboard("{Shift>}{Home}{/Shift}");
      await userEvent.keyboard("{Backspace}");
      expect(last(onChange).content).toEqual([box(conditions[0].id, paragraph(text("One")), { type: "paragraph" })]);
      await userEvent.keyboard("{Backspace}");
      expect(last(onChange).content).toEqual([box(conditions[0].id, paragraph(text("One")))]);
    });

    it("at the start of a line in no box, joins it to the line before", async () => {
      const onChange = await renderEditor([paragraph(text("One")), paragraph(text("Two"))]);
      await cursorAt("Two", "start");
      await userEvent.keyboard("{Backspace}");
      expect(last(onChange).content).toEqual([paragraph(text("OneTwo"))]);
    });
  });

  it("closes the menu of fields on Escape, typing no {", async () => {
    const onChange = await renderEditor([paragraph(text("Dear"))]);
    await toEnd();
    await userEvent.keyboard("{{");
    await userEvent.keyboard("{Escape}");
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
    await expect.element(editor()).toHaveFocus();
    await userEvent.keyboard("!");
    expect(last(onChange).content![0].content).toEqual([text("Dear!")]);
  });

  it("reads fields and parts pasted in, and copies a field as its label", async () => {
    const onChange = await renderEditor([paragraph(text("Start"))]);
    await toEnd();
    const pasted = new DataTransfer();
    pasted.setData(
      "text/html",
      '<p>Hi <span data-field="name">name</span></p><div data-condition="signed:frontier-ai-letter"><p>label</p><div data-body><p>Thanks.</p></div></div>',
    );
    editor()
      .element()
      .dispatchEvent(new ClipboardEvent("paste", { clipboardData: pasted, bubbles: true }));
    const doc = JSON.stringify(last(onChange));
    expect(doc).toContain('{"type":"field","attrs":{"field":"name"}}');
    expect(doc).toContain('"condition":"signed:frontier-ai-letter"');

    await userEvent.keyboard("{Control>}a{/Control}");
    const copied = new DataTransfer();
    editor()
      .element()
      .dispatchEvent(new ClipboardEvent("copy", { clipboardData: copied, bubbles: true }));
    expect(copied.getData("text/plain")).toContain("Hi name");
  });

  it("links text from Link or Ctrl+K, and quotes it", async () => {
    const onChange = await renderEditor([paragraph(text("Join us"))]);
    await editor().click();
    await userEvent.keyboard("{Control>}a{/Control}");
    await page.getByRole("button", { name: copy.link }).click();
    await userEvent.keyboard("pauseai.uk/join{Enter}");
    // Link again shuts the bar, as does the button pressed twice.
    await page.getByRole("button", { name: copy.link }).click();
    await expect.element(page.getByRole("textbox", { name: copy.linkBar.address })).toBeVisible();
    await page.getByRole("button", { name: copy.link }).click();
    await expect.element(page.getByRole("textbox", { name: copy.linkBar.address })).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: copy.link })).toHaveAttribute("aria-pressed", "true");
    expect(last(onChange).content![0].content![0].marks).toEqual([
      { type: "link", attrs: expect.objectContaining({ href: "https://pauseai.uk/join" }) },
    ]);
    await userEvent.keyboard("{Control>}k{/Control}");
    await expect
      .element(page.getByRole("textbox", { name: copy.linkBar.address }))
      .toHaveValue("https://pauseai.uk/join");
    await page.getByRole("button", { name: copy.linkBar.remove }).click();
    expect(last(onChange).content![0].content![0].marks).toBeUndefined();
    // Another key with Ctrl is the editor's.
    await userEvent.keyboard("{Control>}b{/Control}");
    await expect.element(page.getByRole("textbox", { name: copy.linkBar.address })).not.toBeInTheDocument();
    await page.getByRole("button", { name: copy.quote }).click();
    await expect.element(page.getByRole("button", { name: copy.quote })).toHaveAttribute("aria-pressed", "true");
    expect(last(onChange).content![0]).toMatchObject({ type: "blockquote", content: [{ type: "paragraph" }] });
  });

  it("quotes only the lines the selection is on, of a paragraph whose lines Shift+Enter broke", async () => {
    const breakLine: JSONContent = { type: "hardBreak" };
    const lines = paragraph(text("One"), breakLine, text("Two"), breakLine, text("Three"), breakLine, text("Four"));
    const onChange = await renderEditor([lines]);
    // At the end of "Two", against the break after it.
    await cursorAfter(7, "Two", 3);
    await page.getByRole("button", { name: copy.quote }).click();
    expect(last(onChange).content).toEqual([
      paragraph(text("One")),
      { type: "blockquote", content: [paragraph(text("Two"))] },
      paragraph(text("Three"), breakLine, text("Four")),
    ]);
    // Unquoted, the line stays a paragraph of its own.
    await page.getByRole("button", { name: copy.quote }).click();
    expect(last(onChange).content).toEqual([
      paragraph(text("One")),
      paragraph(text("Two")),
      paragraph(text("Three"), breakLine, text("Four")),
    ]);
    // A selection over two lines quotes both, their break kept; the first line and the last stay where they are.
    // From the end back over "Four", its break and "ee", into "Three".
    await userEvent.keyboard(`{Control>}{End}{/Control}{Shift>}${"{ArrowLeft}".repeat(7)}{/Shift}`);
    await page.getByRole("button", { name: copy.quote }).click();
    expect(last(onChange).content).toEqual([
      paragraph(text("One")),
      paragraph(text("Two")),
      { type: "blockquote", content: [paragraph(text("Three"), breakLine, text("Four"))] },
    ]);
  });

  it("keeps the focus in the letter when a toolbar button is pressed, so a key pressed straight after isn't undone", async () => {
    await renderEditor([paragraph(text("Hello"))]);
    const buttons = page.getByRole("toolbar", { name: copy.formatting }).getByRole("button").elements();
    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) {
      const press = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
      button.dispatchEvent(press);
      expect(press.defaultPrevented, button.getAttribute("aria-label")!).toBe(true);
    }
  });

  it("quotes the line a cursor starts, and a list whole, whatever line of it the cursor is on", async () => {
    const breakLine: JSONContent = { type: "hardBreak" };
    const list: JSONContent = {
      type: "bulletList",
      content: [{ type: "listItem", content: [paragraph(text("Three"), breakLine, text("Four"))] }],
    };
    const onChange = await renderEditor([paragraph(text("One"), breakLine, text("Two")), list]);
    // At the start of "Two", against the break before it.
    await cursorAfter(4, "Two", 0);
    await page.getByRole("button", { name: copy.quote }).click();
    expect(last(onChange).content).toEqual([
      paragraph(text("One")),
      { type: "blockquote", content: [paragraph(text("Two"))] },
      list,
    ]);
    await userEvent.keyboard("{Control>}{End}{/Control}");
    await page.getByRole("button", { name: copy.quote }).click();
    expect(last(onChange).content).toEqual([
      paragraph(text("One")),
      { type: "blockquote", content: [paragraph(text("Two"))] },
      { type: "blockquote", content: [list] },
    ]);
  });

  it("quotes in a part for only some, but not across one, as a quote can't hold one", async () => {
    const box: JSONContent = {
      type: "onlyFor",
      attrs: { condition: conditions[0].id },
      content: [paragraph(text("Thank you."))],
    };
    const onChange = await renderEditor([paragraph(text("Dear all")), box]);
    await cursorAt("Thank you.", "start");
    await page.getByRole("button", { name: copy.quote }).click();
    expect(last(onChange).content![1]).toEqual({
      ...box,
      content: [{ type: "blockquote", content: [paragraph(text("Thank you."))] }],
    });
    await page.getByRole("button", { name: copy.quote }).click();
    expect(last(onChange).content![1]).toEqual(box);
    const changes = onChange.mock.calls.length;
    await userEvent.keyboard("{Control>}a{/Control}");
    await page.getByRole("button", { name: copy.quote }).click();
    expect(onChange.mock.calls.length).toBe(changes);
  });

  it("makes no blank lines: Enter on an empty line, or at the start of a line after one, does nothing", async () => {
    const onChange = await renderEditor([paragraph(text("One")), EMPTY, paragraph(text("Two"))]);
    await cursorAt("One", "end");
    await userEvent.keyboard("{Enter}{Enter}x");
    expect(last(onChange).content).toEqual([
      paragraph(text("One")),
      paragraph(text("x")),
      EMPTY,
      paragraph(text("Two")),
    ]);
    await cursorAt("Two", "start");
    await userEvent.keyboard("{Enter}");
    // The first line at its start, and a line in a list, split as ever.
    await cursorAt("One", "start");
    await userEvent.keyboard("{Enter}");
    expect(last(onChange).content).toEqual([
      EMPTY,
      paragraph(text("One")),
      paragraph(text("x")),
      EMPTY,
      paragraph(text("Two")),
    ]);
    await cursorAt("x", "start");
    await userEvent.keyboard("{Enter}");
    expect(last(onChange).content).toHaveLength(6);
  });

  it("leaves a list, or a selection, to Enter as ever", async () => {
    const onChange = await renderEditor([
      { type: "bulletList", content: [{ type: "listItem", content: [paragraph(text("Item"))] }] },
      paragraph(text("After")),
    ]);
    await cursorAt("Item", "end");
    await userEvent.keyboard("{Enter}{Enter}");
    expect(last(onChange).content).toEqual([
      { type: "bulletList", content: [{ type: "listItem", content: [paragraph(text("Item"))] }] },
      EMPTY,
      paragraph(text("After")),
    ]);
    // Text selected is replaced, as ever.
    await cursorAt("After", "end");
    await userEvent.keyboard("{Shift>}{Home}{/Shift}");
    await expect.poll(() => document.getSelection()?.toString()).toBe("After");
    await userEvent.keyboard("{Enter}");
    expect(JSON.stringify(last(onChange))).not.toContain("After");
  });

  it("leaves out empty paragraphs pasted in, but not the ends of what's pasted", async () => {
    const onChange = await renderEditor([paragraph(text("Start"))]);
    await toEnd();
    const paste = (html: string) => {
      const pasted = new DataTransfer();
      pasted.setData("text/html", html);
      editor()
        .element()
        .dispatchEvent(new ClipboardEvent("paste", { clipboardData: pasted, bubbles: true }));
    };
    paste("<p>A</p><p></p><p></p><p>B</p>");
    expect(last(onChange).content).toEqual([paragraph(text("StartA")), paragraph(text("B"))]);
    paste("<ul><li><p>C</p></li></ul><p></p><ul><li><p>D</p></li></ul>");
    expect(JSON.stringify(last(onChange))).not.toContain('{"type":"paragraph"}');
  });

  it("shows where a link goes under it, and opens the link bar from there", async () => {
    const linked: JSONContent = {
      type: "text",
      text: "Join us",
      marks: [{ type: "link", attrs: { href: "https://pauseai.uk/join" } }],
    };
    await renderEditor([paragraph(linked)]);
    await editor().getByText("Join us").hover();
    await page.getByRole("button", { name: "https://pauseai.uk/join" }).click();
    await expect
      .element(page.getByRole("textbox", { name: copy.linkBar.address }))
      .toHaveValue("https://pauseai.uk/join");
  });

  it("opens WhatsApp's words with a link in them as their words alone, as a text shows them", async () => {
    const linked: JSONContent = {
      type: "text",
      text: "Join us",
      marks: [{ type: "link", attrs: { href: "https://pauseai.uk/join" } }],
    };
    await renderEditor([paragraph(text("Hello "), linked)], { fields, conditions }, undefined, true);
    await expect.element(editor()).toHaveTextContent("Hello Join us");
  });

  it("makes no links in WhatsApp's words, which have none: not from an address pasted over words, nor pasted, nor typed", async () => {
    const onChange = await renderEditor([paragraph(text("Details here"))], { fields, conditions }, undefined, true);
    await toEnd();
    // Pressed till the words are selected, as cursorAt presses its key: a press that lands before the editor has
    // its cursor selects nothing, and nothing would press it again.
    await expect
      .poll(async () => {
        await userEvent.keyboard("{Control>}{End}{/Control}{Shift>}{Home}{/Shift}");
        return document.getSelection()?.toString();
      })
      .toBe("Details here");
    const paste = (type: string, data: string) => {
      const pasted = new DataTransfer();
      pasted.setData(type, data);
      editor()
        .element()
        .dispatchEvent(new ClipboardEvent("paste", { clipboardData: pasted, bubbles: true }));
    };
    paste("text/plain", "https://pauseai.uk/march");
    expect(last(onChange).content).toEqual([paragraph(text("https://pauseai.uk/march"))]);
    paste("text/html", '<a href="https://pauseai.uk/join">Join us</a>');
    await userEvent.keyboard(" www.pauseai.uk ");
    expect(JSON.stringify(last(onChange))).not.toContain('"link"');
    expect(page.getByRole("button", { name: copy.link }).query()).toBeNull();
  });
});
