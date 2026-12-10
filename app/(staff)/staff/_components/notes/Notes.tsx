import type { Organisation } from "@/lib/organisations";
import { Fragment } from "react";
import { Muted } from "@/components/ui/Text";
import {
  canDeleteNote,
  canEditNote,
  noteParts,
  type AddNote,
  type DeleteNote,
  type EditNote,
  type Note,
  type NoteReader,
} from "@/lib/notes/notes";
import { staffTime } from "@/lib/staff-time";
import StaffMember from "../ui/StaffMember";
import NoteChanges from "./NoteChanges";
import NotesCard from "./NotesCard";
import styles from "./Notes.module.css";
import ExternalLink from "../ui/ExternalLink";
import { notesCopy } from "./copy";

const copy = notesCopy.notes;

/** What a page's notes need: the notes, who's reading, the server's time, and the forms' actions. */
export type NotesProps = {
  notes: Note[];
  reader: NoteReader;
  /** The server's time, which says whose notes can still be changed. */
  at: string;
  add: AddNote;
  edit: EditNote;
  remove: DeleteNote;
  /** Whose pages the notes are on, for their times. */
  organisation: Organisation;
};

/** A note's text, its line breaks kept and each address in it a link, opening in a new tab. */
export function NoteText({ body, className }: { body: string; className?: string }) {
  return (
    <p className={className ?? styles.body}>
      {noteParts(body).map((part, i) =>
        part.href ? (
          <ExternalLink key={i} href={part.href}>
            {part.text}
          </ExternalLink>
        ) : (
          part.text
        ),
      )}
    </p>
  );
}

/**
 * One note: its text; under it `label` if there is one, who wrote it, when
 * (unless `dated` is false, where a history gives the time), and whether
 * it's been edited, and at the right of that line, for whoever may change
 * it, its buttons (NoteChanges), Edit putting the field in place of the
 * text.
 */
export function NoteEntry({
  note,
  reader,
  at,
  edit,
  remove,
  label,
  dated = true,
  organisation,
}: Omit<NotesProps, "notes" | "add"> & { note: Note; label?: string; dated?: boolean }) {
  const time = new Date(at);
  const editable = canEditNote(note, reader, time);
  const text = <NoteText body={note.body} />;
  const meta = (
    <Muted>
      {[
        label,
        <StaffMember key="by" email={note.writtenBy} />,
        dated && staffTime(note.createdAt, organisation),
        note.editedAt && copy.edited,
      ]
        .filter(Boolean)
        .map((part, i) => (
          <Fragment key={i}>
            {i > 0 && " · "}
            {part}
          </Fragment>
        ))}
    </Muted>
  );
  if (editable || canDeleteNote(note, reader, time)) {
    return (
      <NoteChanges
        key={String(note.editedAt)}
        note={note}
        editable={editable}
        text={text}
        meta={meta}
        edit={edit}
        remove={remove}
      />
    );
  }
  return (
    <div className={styles.note}>
      {text}
      <div className={styles.meta}>{meta}</div>
    </div>
  );
}

/**
 * A supporter's notes, a card of their page (NotesCard): newest first, each
 * a NoteEntry, or a line saying there are none, with the way to write one.
 * With `reason`, why they joined, in their own words, from their chat with
 * the WhatsApp waiting room: last, as the first thing known of them, like a
 * note but theirs, so with no way to change it.
 */
export default function Notes({
  supporterId,
  reason,
  ...props
}: NotesProps & { supporterId: number; reason?: { words: string; at: Date } }) {
  return (
    <NotesCard target={{ name: "supporterId", value: supporterId }} writer={props.reader.email} add={props.add}>
      {[
        ...props.notes.map((note) => (
          <li key={note.id}>
            <NoteEntry note={note} {...props} />
          </li>
        )),
        ...(reason
          ? [
              <li key="reason">
                <div className={styles.note}>
                  <NoteText body={reason.words} />
                  <div className={styles.meta}>
                    <Muted>{copy.joiningReason(staffTime(reason.at, props.organisation))}</Muted>
                  </div>
                </div>
              </li>,
            ]
          : []),
      ]}
    </NotesCard>
  );
}
