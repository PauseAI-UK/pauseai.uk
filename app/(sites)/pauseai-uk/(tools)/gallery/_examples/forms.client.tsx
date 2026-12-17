"use client";

// The forms group's examples that need state or callbacks: client
// components with no props, so the server-rendered gallery can place them.
import { EditorContent, useEditor } from "@tiptap/react";
import { useState } from "react";
import { Checkbox, Radio, RadioChoice, Segmented, Toggles } from "@/components/ui/Controls";
import { Label } from "@/components/ui/Field";
import LinkBar from "@/components/ui/LinkBar";
import LinkPeek from "@/components/ui/LinkPeek";
import LinkButton from "@/components/ui/LinkButton";
import { letterExtensions } from "@/lib/letters/extensions";
import StatusMessage from "@/components/ui/StatusMessage";
import { Controlled, Logged } from "../_components/wiring";

export function CheckboxExample() {
  return (
    <Controlled initial={true}>
      {(checked, set) => (
        <div style={{ display: "grid", gap: "var(--space-3)" }}>
          <Checkbox checked={checked} onChange={set}>
            An example option
          </Checkbox>
          <Checkbox checked={!checked} onChange={(value) => set(!value)}>
            An example option with a long label, which runs on to a second line on a phone and lines up under the first.
          </Checkbox>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
            <Checkbox boxed checked={checked} onChange={set}>
              Boxed
            </Checkbox>
            <Checkbox boxed checked={!checked} onChange={(value) => set(!value)}>
              Boxed, unticked
            </Checkbox>
            <Checkbox boxed checked={false} disabled onChange={set}>
              Boxed, locked
            </Checkbox>
          </div>
        </div>
      )}
    </Controlled>
  );
}

const SIZES = [
  { value: "s", label: "Small" },
  { value: "m", label: "Medium" },
  { value: "l", label: "Large" },
];

export function SegmentedExample() {
  return (
    <Controlled initial="m">
      {(value, set) => (
        <>
          <Label>Example size</Label>
          <Segmented label="Example size" options={SIZES} value={value} onChange={set} />
        </>
      )}
    </Controlled>
  );
}

const FRUITS = [
  { value: "apples", label: "Apples" },
  { value: "pears", label: "Pears" },
  { value: "plums", label: "Plums" },
];

export function TogglesExample() {
  return (
    <Controlled initial={["apples", "plums"]}>
      {(values, set) => (
        <>
          <Label>Example fruit</Label>
          <Toggles label="Example fruit" options={FRUITS} values={values} onChange={set} joiner="or" min={1} />
        </>
      )}
    </Controlled>
  );
}

export function LinkButtonExample() {
  return (
    <Logged>
      {(log) => (
        <p>
          example-photo.jpg
          <LinkButton onClick={log("onClick")}>Remove</LinkButton>
        </p>
      )}
    </Logged>
  );
}

export function StatusMessageUndoExample() {
  return (
    <Logged>{(log) => <StatusMessage onUndo={log("onUndo")}>An example of what just happened.</StatusMessage>}</Logged>
  );
}

/** A letter editor's link bar, open on a link: as the editors show it under their toolbar. */
export function LinkBarExample() {
  // Shown once the cursor is in the link, so the bar starts with its address.
  const [ready, setReady] = useState(false);
  const editor = useEditor({
    extensions: letterExtensions,
    content: '<p>Join us at <a href="https://pauseai.uk/join">pauseai.uk/join</a>.</p>',
    immediatelyRender: false,
    onCreate: ({ editor }) => {
      editor.commands.setTextSelection(15);
      setReady(true);
    },
  });
  if (!editor || !ready) return null;
  return (
    <div style={{ border: "1px solid var(--border-strong)", borderRadius: "var(--radius-md)" }}>
      <LinkBar
        editor={editor}
        words={{
          address: "Example address",
          save: "Save",
          remove: "Remove",
          cancel: "Cancel",
          invalid: "Not an address",
          edit: "Example hint",
        }}
        onClose={() => {}}
      />
      <div style={{ padding: "var(--space-3)" }}>
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

/** A letter with a link in it, its address shown under it on hover, or with the cursor in it; pressing that is logged. */
export function LinkPeekExample() {
  const editor = useEditor({
    extensions: letterExtensions,
    content: '<p>Join us at <a href="https://pauseai.uk/join">pauseai.uk/join</a>.</p>',
    immediatelyRender: false,
  });
  if (!editor) return null;
  return (
    <Logged>
      {(log) => (
        <div style={{ padding: "var(--space-3)", border: "1px solid var(--border-strong)" }}>
          <LinkPeek
            editor={editor}
            words={{
              address: "Example address",
              save: "Save",
              remove: "Remove",
              cancel: "Cancel",
              invalid: "Not an address",
              edit: "Example hint",
            }}
            onEdit={log("onEdit")}
          />
          <EditorContent editor={editor} />
        </div>
      )}
    </Logged>
  );
}

/** Two boxed choices, one chosen. */
export function RadioChoiceExample() {
  const [twice, setTwice] = useState(true);
  return (
    <>
      <RadioChoice name="radio-choice-example" value="twice" checked={twice} onChange={() => setTwice(true)}>
        An example choice, chosen to start with
      </RadioChoice>
      <RadioChoice name="radio-choice-example" value="once" checked={!twice} onChange={() => setTwice(false)}>
        Another example choice
      </RadioChoice>
    </>
  );
}

/** Two radio buttons, each in its label. */
export function RadioExample() {
  const [chosen, setChosen] = useState("");
  return (
    <>
      {["One", "Other"].map((one) => (
        <label key={one}>
          <Radio name="radio-example" value={one} onChange={() => setChosen(one)} /> {one}
          {chosen === one && " (chosen)"}
        </label>
      ))}
    </>
  );
}
