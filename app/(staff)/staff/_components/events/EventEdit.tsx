"use client";

import { createContext, use, useId, useRef, useState, type ReactNode } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { Select, TextInput } from "@/components/ui/Controls";
import { Label } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { EventSaved } from "@/lib/events/staff-events.server";
import type { FormResult } from "@/lib/form-result";
import { GOOGLE_DOC_PATTERN } from "@/lib/staff-forms";
import Bubble from "@/components/ui/Bubble";
import ExternalLink from "../ui/ExternalLink";
import Notice from "../ui/Notice";
import { lumaEditHref } from "@/lib/events/luma-links";
import { Refusal, ResultForm } from "../ui/ResultForm";
import styles from "./EventsTable.module.css";
import { eventsCopy } from "./copy";
import { staffMemberText } from "@/lib/staff-member";

const copy = eventsCopy.events;

/** The Server Action that saves an event's owner and Google Doc, saying whom it emailed. It's never refused. */
export type SaveEvent = (form: FormData) => Promise<FormResult<never, EventSaved>>;

// Always given by EventsEditing, round the table.
const SavedContext = createContext<((saved: EventSaved) => void) | null>(null);

/**
 * The events table or an event's page (`children`); over it, a save that emailed anyone says
 * so in a Notice, till its × closes it.
 */
export function EventsEditing({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<EventSaved>();
  return (
    <SavedContext value={setSaved}>
      <span role="status" className={styles.emailed}>
        {saved?.owner && saved.emailed.length > 0 && (
          <Notice close={copy.closeEmailed} onClose={() => setSaved(undefined)}>
            {copy.emailed(saved.emailed.map(staffMemberText), staffMemberText(saved.owner))}
          </Notice>
        )}
      </span>
      {children}
    </SavedContext>
  );
}

/**
 * An event's Edit button, at its row's right in the events table or at the
 * top right of its page, which opens a bubble under it
 * (components/ui/Bubble), over what's below, so nothing moves: its owner, any staff
 * account, and the link to its Google Doc, only to Google Docs or Drive,
 * blank to clear it; Save, off till they differ from what's saved, saves
 * them together and closes it, and Cancel closes it as it was. With no owner, that's the select's first choice,
 * which can't be chosen back. A save that fails says so under the buttons, the bubble still open with
 * the link as typed.
 */
export function EventEdit({
  event,
  staff,
  save,
  where = "",
  trigger = buttonClass({ variant: "ghost", size: "small", fit: true }),
}: {
  event: { id: string; name: string; owner: string | null; doc: string | null };
  staff: readonly string[];
  save: SaveEvent;
  /** Which of the lists it's in, where an event is in several: its bubble's ID must be unique on the page. */
  where?: string;
  /** Its button's look: a small ghost button, or another, such as at the top right of the event's page. */
  trigger?: string;
}) {
  const setSaved = use(SavedContext)!;
  const form = useRef<HTMLFormElement>(null);
  const ownerId = useId();
  const docId = useId();
  // Whether the fields differ from what's saved, so Save has something to do.
  const [changed, setChanged] = useState(false);
  const differs = () => {
    const data = new FormData(form.current!);
    return (data.get("owner") ?? "") !== (event.owner ?? "") || data.get("doc") !== (event.doc ?? "");
  };
  const close = () => {
    setChanged(false);
    form.current!.closest<HTMLElement>("[popover]")!.hidePopover();
  };
  return (
    <Bubble id={`event-edit-${where}${event.id}`} trigger={trigger} label={copy.edit}>
      <ResultForm
        ref={form}
        className={styles.editor}
        aria-label={copy.editLabel(event.name)}
        onInput={() => setChanged(differs())}
        action={save}
        says={{}}
        done={(saved) => {
          setSaved(saved);
          close();
        }}
      >
        <input type="hidden" name="eventId" value={event.id} />
        <Label htmlFor={ownerId}>{copy.owner}</Label>
        <Select id={ownerId} name="owner" defaultValue={event.owner ?? ""}>
          {!event.owner && (
            <option value="" disabled>
              {copy.noOwner}
            </option>
          )}
          {staff.map((email) => (
            <option key={email} value={email}>
              {staffMemberText(email)}
            </option>
          ))}
        </Select>
        <Label htmlFor={docId}>{copy.docField}</Label>
        <TextInput
          id={docId}
          type="url"
          name="doc"
          defaultValue={event.doc ?? ""}
          pattern={GOOGLE_DOC_PATTERN}
          placeholder={copy.docPlaceholder}
        />
        <span className={styles.editorButtons}>
          <SubmitButton variant="primary" size="small" fit disabled={!changed}>
            {copy.save}
          </SubmitButton>
          <Button
            variant="ghost"
            size="small"
            fit
            type="button"
            onClick={() => {
              form.current!.reset();
              close();
            }}
          >
            {copy.cancel}
          </Button>
        </span>
        <Refusal />
        <ExternalLink href={lumaEditHref(event.id)}>{copy.editOnLuma}</ExternalLink>
      </ResultForm>
    </Bubble>
  );
}
