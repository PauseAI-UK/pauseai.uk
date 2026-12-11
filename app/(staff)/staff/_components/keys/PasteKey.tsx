"use client";

import { useEffect, useRef } from "react";
import Bubble from "@/components/ui/Bubble";
import { buttonClass } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { FormResult } from "@/lib/form-result";
import type { KeyService } from "@/lib/organisation-keys";
import { RefusedTextInput, Refusal, ResultForm } from "../ui/ResultForm";
import { keysCopy } from "./copy";
import styles from "./Keys.module.css";

/** The action that keeps a pasted key. */
export type PasteKeyAction = (form: FormData) => Promise<FormResult<"blank">>;

/**
 * A key's button, Set key or, for one there is, Replace key, which opens a
 * bubble with the box to paste it into, which takes the focus as it opens
 * and never shows the key kept. It closes once the key is saved, and the
 * row says who pasted it.
 */
export default function PasteKey({
  service,
  replacing,
  paste,
}: {
  service: KeyService;
  replacing: boolean;
  paste: PasteKeyAction;
}) {
  const form = useRef<HTMLFormElement>(null);
  // As the bubble opens, the box takes the focus, ready for the key to be pasted.
  useEffect(() => {
    const bubble = form.current!.closest<HTMLElement>("[popover]")!;
    const opened = (event: Event) => {
      if ((event as ToggleEvent).newState === "open")
        form.current!.querySelector<HTMLInputElement>("input[name=key]")!.focus();
    };
    bubble.addEventListener("toggle", opened);
    return () => bubble.removeEventListener("toggle", opened);
  }, []);
  return (
    <Bubble
      id={`paste-${service}`}
      trigger={buttonClass({ variant: replacing ? "ghost" : "primary", size: "small", fit: true })}
      label={replacing ? keysCopy.paste.replace : keysCopy.paste.paste}
      className={styles.bubble}
    >
      <ResultForm
        ref={form}
        action={paste}
        says={keysCopy.refused}
        stack
        done={() => form.current!.closest<HTMLElement>("[popover]")!.hidePopover()}
      >
        <input type="hidden" name="service" value={service} />
        <Field label={keysCopy.paste.label}>
          <RefusedTextInput name="key" type="password" autoComplete="off" wrong={["blank"]} />
        </Field>
        <Refusal />
        <div>
          <SubmitButton variant="primary" size="small">
            {keysCopy.paste.save}
          </SubmitButton>
        </div>
      </ResultForm>
    </Bubble>
  );
}
