"use client";

import { staffHref } from "@/lib/staff-links";
import type { JSONContent } from "@tiptap/react";
import { useId, type ComponentProps } from "react";
import { TextInput } from "@/components/ui/Controls";
import { Field } from "@/components/ui/Field";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import type { BroadcastWriterData } from "@/lib/broadcasts/pages.server";
import type { MailingDoc } from "@/lib/mailings/doc";
import MailingEditor from "../mailings/MailingEditor";
import MailingFiles from "../mailings/MailingFiles";
import styles from "../mailings/MailingWriter.module.css";

const copy = broadcastsCopy.broadcastPages;

/** An email's Write card: its subject, its words and its files. */
export default function EmailWriter({
  id,
  subject,
  body,
  restored,
  data,
  files,
  onChange,
}: {
  id: number;
  subject: string;
  body: MailingDoc;
  /** Counts what a reload put back, as an editor reads its words once, so is made anew for it (useDraftWriter). */
  restored: number;
  data: Pick<BroadcastWriterData, "fields" | "conditions" | "count">;
  files: Pick<ComponentProps<typeof MailingFiles>, "files" | "onAdd" | "onRemove" | "problem">;
  onChange: (changes: { subject: string } | { body: MailingDoc }) => void;
}) {
  const label = useId();
  return (
    <>
      <Field label={copy.subject}>
        <TextInput value={subject} onChange={(event) => onChange({ subject: event.target.value })} />
      </Field>
      <div className={styles.letter}>
        <p id={label} className={styles.label}>
          {copy.emailLabel}
        </p>
        <MailingEditor
          key={restored}
          initial={body as JSONContent}
          onChange={(doc) => onChange({ body: doc as MailingDoc })}
          fields={data.fields}
          conditions={data.conditions}
          whatsApp={false}
          recipients={data.count}
          labelledBy={label}
        />
      </div>
      <div>
        <p className={styles.label}>{copy.files}</p>
        <MailingFiles {...files} base={staffHref.broadcastFiles(id)} />
      </div>
    </>
  );
}
